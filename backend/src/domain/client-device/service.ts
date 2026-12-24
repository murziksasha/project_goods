import type { ClientDevicePayload } from '../shared/types';
import { formatClientDevice } from '../../shared/lib/formatters';
import { toNonEmptyString } from '../../shared/lib/parsers';
import {
  getSearchQuery,
  isValidObjectIdOrThrow,
} from '../../shared/lib/query';
import { ClientDevice, type ClientDeviceDocument } from './model';
import { Sale } from '../sale/model';
import { assertNotStale } from '../../shared/lib/errors';
import { HttpError } from '../../shared/lib/errors';
import { withOptionalMongoSession } from '../../shared/lib/mongo-session';
import { mergeNotes } from '../shared/merge-notes';
import { updateSaleWithRetry } from '../sale/atomic-write';
import {
  buildClientDeviceNameKey,
  buildClientDeviceSearchText,
  classifyClientDeviceSearchFields,
} from './search-fields';

const normalizeClientDevicePayload = (
  payload: ClientDevicePayload,
) => ({
  clientId: toNonEmptyString(payload.clientId),
  clientName: toNonEmptyString(payload.clientName),
  clientPhone: toNonEmptyString(payload.clientPhone),
  name: toNonEmptyString(payload.name).replace(/\s+/g, ' '),
  serialNumber: '',
  note: toNonEmptyString(payload.note),
  source:
    toNonEmptyString(payload.source) === 'clientCard'
      ? 'clientCard'
      : 'repairOrder',
  isActive:
    payload.isActive === undefined
      ? true
      : payload.isActive === true ||
        String(payload.isActive).toLowerCase() === 'true',
});
const toNameKey = buildClientDeviceNameKey;

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const normalizeDeviceName = (value: string) =>
  value.trim().replace(/\s+/g, ' ');

const buildSnapshotNamePattern = (name: string) =>
  `^${escapeRegExp(normalizeDeviceName(name)).replace(/\s+/g, '\\s+')}$`;

const buildLineItemNamePattern = (name: string) =>
  `^${escapeRegExp(normalizeDeviceName(name)).replace(/\s+/g, '\\s+')}(?:\\s*\\(.*\\))?$`;

const matchesSnapshotDeviceName = (
  snapshotName: string,
  previousName: string,
) =>
  new RegExp(buildSnapshotNamePattern(previousName), 'i').test(
    normalizeDeviceName(snapshotName),
  );

const matchesLineItemDeviceName = (
  lineItemName: string,
  previousName: string,
) =>
  new RegExp(buildLineItemNamePattern(previousName), 'i').test(
    lineItemName,
  );

const buildLinkedRepairSalesQuery = (
  clientId: ClientDeviceDocument['client'],
  previousName: string,
  previousSerial: string,
  options: { includeName: boolean; includeSerial: boolean },
) => {
  const orConditions: Array<Record<string, unknown>> = [];

  if (options.includeName && previousName) {
    orConditions.push({
      'productSnapshot.name': {
        $regex: buildSnapshotNamePattern(previousName),
        $options: 'i',
      },
    });
    orConditions.push({
      'lineItems.name': {
        $regex: buildLineItemNamePattern(previousName),
        $options: 'i',
      },
    });
  }
  if (options.includeSerial && previousSerial) {
    orConditions.push({
      'productSnapshot.serialNumber': previousSerial,
    });
  }

  if (orConditions.length === 0) {
    return null;
  }

  return {
    client: clientId,
    kind: 'repair',
    $or: orConditions,
  };
};

const propagateDeviceChangesToRepairSales = async (
  existingDevice: ClientDeviceDocument,
  updatedDevice: ClientDeviceDocument,
) => {
  const previousName = normalizeDeviceName(existingDevice.name);
  const nextName = normalizeDeviceName(updatedDevice.name);
  const previousSerial = existingDevice.serialNumber.trim();
  const nextSerial = updatedDevice.serialNumber.trim();
  const nameChanged = previousName !== nextName;
  const serialChanged = previousSerial !== nextSerial;

  if (!nameChanged && !serialChanged) {
    return;
  }

  const clientId = updatedDevice.client ?? existingDevice.client;
  if (!clientId) {
    return;
  }

  const salesQuery = buildLinkedRepairSalesQuery(
    clientId,
    previousName,
    previousSerial,
    {
      includeName: nameChanged,
      includeSerial: serialChanged,
    },
  );
  if (!salesQuery) {
    return;
  }

  const linkedSales = await Sale.find(salesQuery).lean();

  await Promise.all(
    linkedSales.map(async (listedSale) => {
      await updateSaleWithRetry({
        saleId: String(listedSale._id),
        snapshot: listedSale,
        build: (sale) => {
      const snapshotName = sale.productSnapshot?.name ?? '';
      const snapshotSerial = sale.productSnapshot?.serialNumber ?? '';
      const nextSnapshotName =
        nameChanged &&
        previousName &&
        matchesSnapshotDeviceName(snapshotName, previousName)
          ? nextName
          : snapshotName;
      const nextSnapshotSerial =
        serialChanged &&
        previousSerial &&
        snapshotSerial === previousSerial
          ? nextSerial
          : snapshotSerial;
      const nextLineItems = (sale.lineItems ?? []).map((item) => {
        if (item.kind !== 'product') {
          return item;
        }
        if (
          !nameChanged ||
          !previousName ||
          !matchesLineItemDeviceName(item.name, previousName)
        ) {
          return item;
        }
        return {
          ...item,
          name: nextName,
        };
      });

      return {
        productSnapshot: {
          article: sale.productSnapshot?.article ?? '',
          name: nextSnapshotName,
          serialNumber: nextSnapshotSerial,
        },
        lineItems: nextLineItems,
      };
        },
      });
    }),
  );
};

type SaleDeviceUsageFields = {
  client?: { toString: () => string } | string | null;
  productSnapshot?: {
    name?: string | null;
    serialNumber?: string | null;
  } | null;
  lineItems?: Array<{ name?: string | null }> | null;
  note?: string | null;
};

const loadSalesForDeviceUsage = () =>
  Sale.find(
    {},
    { client: 1, productSnapshot: 1, lineItems: 1, note: 1 },
  ).lean<SaleDeviceUsageFields[]>();

const countDeviceUsageInSales = (
  device: ClientDeviceDocument,
  sales: SaleDeviceUsageFields[],
) => {
  const normalizedName = device.name.trim().replace(/\s+/g, ' ');
  const normalizedSerial = device.serialNumber.trim();
  const clientId = device.client?.toString() ?? '';

  const namePattern = normalizedName
    ? escapeRegExp(normalizedName).replace(/\s+/g, '\\s+')
    : '';
  const snapshotRe = namePattern
    ? new RegExp(`^${namePattern}$`, 'i')
    : null;
  const lineItemRe = namePattern
    ? new RegExp(`^${namePattern}(?:\\s*\\(.*\\))?$`, 'i')
    : null;
  const nameNoteRe = namePattern
    ? new RegExp(escapeRegExp(normalizedName), 'i')
    : null;
  const serialNoteRe = normalizedSerial
    ? new RegExp(escapeRegExp(normalizedSerial), 'i')
    : null;

  return sales.reduce((count, sale) => {
    if ((sale.client?.toString() ?? '') !== clientId) {
      return count;
    }

    const snapshotName = String(sale.productSnapshot?.name ?? '');
    const snapshotSerial = String(
      sale.productSnapshot?.serialNumber ?? '',
    );
    const note = String(sale.note ?? '');

    if (snapshotRe?.test(snapshotName)) return count + 1;
    if (
      (sale.lineItems ?? []).some((line) =>
        lineItemRe?.test(String(line.name ?? '')),
      )
    ) {
      return count + 1;
    }
    if (nameNoteRe?.test(note)) return count + 1;
    if (normalizedSerial && snapshotSerial === normalizedSerial)
      return count + 1;
    if (serialNoteRe?.test(note)) return count + 1;
    return count;
  }, 0);
};

const getDeviceUsageCount = async (device: ClientDeviceDocument) => {
  const sales = await loadSalesForDeviceUsage();
  return countDeviceUsageInSales(device, sales);
};

export const listClientDevices = async (queryValue: unknown) => {
  const searchQuery = getSearchQuery(queryValue);
  const hasQuery =
    typeof queryValue === 'string' && queryValue.trim().length > 0;
  const dbQuery = hasQuery
    ? { $and: [searchQuery, { isActive: { $ne: false } }] }
    : searchQuery;
  const [devices, sales] = await Promise.all([
    ClientDevice.find(dbQuery)
      .sort({ createdAt: -1 })
      .lean<ClientDeviceDocument[]>(),
    loadSalesForDeviceUsage(),
  ]);
  const deduped = new Map<string, ClientDeviceDocument>();
  devices.forEach((device) => {
    const clientKey = device.client
      ? device.client.toString()
      : 'no-client';
    const key = `${clientKey}::${toNameKey(device.name)}`;
    if (!deduped.has(key)) {
      deduped.set(key, device);
    }
  });
  const uniqueDevices = Array.from(deduped.values());

  return uniqueDevices.map((device) =>
    formatClientDevice(
      device,
      countDeviceUsageInSales(device, sales),
    ),
  );
};

export const createClientDevice = async (
  payload: ClientDevicePayload,
) => {
  const normalized = normalizeClientDevicePayload(payload);
  const normalizedClientId = normalized.clientId || null;
  if (normalizedClientId) {
    isValidObjectIdOrThrow(normalizedClientId, 'clientId');
  }
  const normalizedNameKey = toNameKey(normalized.name);
  const duplicateByName = await ClientDevice.exists({
    client: normalizedClientId,
    nameKey: normalizedNameKey,
  });
  if (duplicateByName) {
    const existingDevice = await ClientDevice.findOne({
      client: normalizedClientId,
      nameKey: normalizedNameKey,
    }).lean<ClientDeviceDocument | null>();
    if (existingDevice) {
      const usageCount = await getDeviceUsageCount(existingDevice);
      return formatClientDevice(existingDevice, usageCount);
    }
    throw new HttpError(
      409,
      'Device name already exists for this client.',
    );
  }

  const device = new ClientDevice({
    client: normalizedClientId,
    clientName: normalized.clientName,
    clientPhone: normalized.clientPhone,
    name: normalized.name,
    serialNumber: normalized.serialNumber,
    note: normalized.note,
    source: normalized.source,
    isActive: normalized.isActive,
  });

  await device.validate();
  await device.save();

  return formatClientDevice(
    device.toObject<ClientDeviceDocument>(),
    0,
  );
};

export const updateClientDevice = async (
  deviceId: string,
  payload: ClientDevicePayload,
) => {
  isValidObjectIdOrThrow(deviceId, 'deviceId');
  const normalized = normalizeClientDevicePayload(payload);
  const normalizedClientId = normalized.clientId || null;
  if (normalizedClientId) {
    isValidObjectIdOrThrow(normalizedClientId, 'clientId');
  }
  const normalizedNameKey = toNameKey(normalized.name);
  const existingDevice = await ClientDevice.findById(
    deviceId,
  ).lean<ClientDeviceDocument | null>();
  if (!existingDevice)
    throw new HttpError(404, 'Client device not found.');
  assertNotStale(
    payload.expectedUpdatedAt,
    existingDevice.updatedAt,
    'Client device',
  );
  const duplicateByName = await ClientDevice.exists({
    _id: { $ne: deviceId },
    client: normalizedClientId,
    nameKey: normalizedNameKey,
  });
  if (duplicateByName) {
    throw new HttpError(
      409,
      'Device name already exists for this client.',
    );
  }

  const device = await ClientDevice.findByIdAndUpdate(
    deviceId,
    {
      client: normalizedClientId,
      clientName: normalized.clientName,
      clientPhone: normalized.clientPhone,
      name: normalized.name,
      nameKey: buildClientDeviceNameKey(normalized.name),
      serialNumber: normalized.serialNumber,
      note: normalized.note,
      searchText: buildClientDeviceSearchText({
        clientName: normalized.clientName,
        clientPhone: normalized.clientPhone,
        name: normalized.name,
        serialNumber: normalized.serialNumber,
        note: normalized.note,
      }),
      source: normalized.source,
      isActive: normalized.isActive,
    },
    { returnDocument: 'after', runValidators: true },
  ).lean<ClientDeviceDocument | null>();

  if (!device) throw new HttpError(404, 'Client device not found.');
  await propagateDeviceChangesToRepairSales(existingDevice, device);
  const usageCount = await getDeviceUsageCount(device);
  return formatClientDevice(device, usageCount);
};

export const deleteClientDevice = async (deviceId: string) => {
  isValidObjectIdOrThrow(deviceId, 'deviceId');
  const existing = await ClientDevice.findById(
    deviceId,
  ).lean<ClientDeviceDocument | null>();
  if (!existing) throw new HttpError(404, 'Client device not found.');

  const usageCount = await getDeviceUsageCount(existing);
  if (usageCount > 0) {
    throw new HttpError(
      400,
      'This device is used in orders or sales and cannot be removed.',
    );
  }

  const deleted = await ClientDevice.findByIdAndDelete(
    deviceId,
  ).lean<ClientDeviceDocument | null>();
  if (!deleted) throw new HttpError(404, 'Client device not found.');
  return { id: deviceId };
};

export const mergeClientDevices = async (
  targetDeviceIdInput: unknown,
  sourceDeviceIdInput: unknown,
  draftNoteInput?: unknown,
) => {
  const targetDeviceId =
    typeof targetDeviceIdInput === 'string'
      ? targetDeviceIdInput.trim()
      : '';
  const sourceDeviceId =
    typeof sourceDeviceIdInput === 'string'
      ? sourceDeviceIdInput.trim()
      : '';
  const draftNote =
    typeof draftNoteInput === 'string' ? draftNoteInput.trim() : '';

  if (!targetDeviceId || !sourceDeviceId) {
    throw new HttpError(
      400,
      'Both targetDeviceId and sourceDeviceId are required.',
    );
  }
  if (targetDeviceId === sourceDeviceId) {
    throw new HttpError(400, 'Select two different client devices.');
  }

  isValidObjectIdOrThrow(targetDeviceId, 'targetDeviceId');
  isValidObjectIdOrThrow(sourceDeviceId, 'sourceDeviceId');

  return withOptionalMongoSession(async (session) => {
    const [targetDevice, sourceDevice] = await Promise.all([
      ClientDevice.findById(targetDeviceId, null, {
        session: session ?? undefined,
      }).lean<ClientDeviceDocument | null>(),
      ClientDevice.findById(sourceDeviceId, null, {
        session: session ?? undefined,
      }).lean<ClientDeviceDocument | null>(),
    ]);

    if (!targetDevice)
      throw new HttpError(404, 'Target client device not found.');
    if (!sourceDevice)
      throw new HttpError(404, 'Source client device not found.');

    const targetClientId = targetDevice.client
      ? targetDevice.client.toString()
      : '';
    const sourceClientId = sourceDevice.client
      ? sourceDevice.client.toString()
      : '';

    const mergedNote = mergeNotes(
      targetDevice.note,
      sourceDevice.note,
      draftNote,
    );

    const clientIdsToRelink = [
      targetDevice.client,
      sourceDevice.client,
    ].filter(Boolean);

    const clientCondition =
      sourceDevice.client == null
        ? {}
        : clientIdsToRelink.length === 1
          ? { client: clientIdsToRelink[0] }
          : { client: { $in: clientIdsToRelink } };

    const salesQuery: Record<string, unknown> = {
      ...clientCondition,
      kind: 'repair',
      $or: [
        {
          'productSnapshot.name': {
            $regex: buildSnapshotNamePattern(sourceDevice.name),
            $options: 'i',
          },
        },
        {
          'lineItems.name': {
            $regex: buildLineItemNamePattern(sourceDevice.name),
            $options: 'i',
          },
        },
      ],
    };

    const matchingSales = await Sale.find(
      salesQuery as unknown as Parameters<typeof Sale.find>[0],
      null,
      {
        session: session ?? undefined,
      },
    ).lean();

    for (const listedSale of matchingSales) {
      await updateSaleWithRetry({
        saleId: String(listedSale._id),
        snapshot: listedSale,
        session: session ?? null,
        build: (sale) => {
      const snapshotName = sale.productSnapshot?.name ?? '';
      const nextSnapshotName = matchesSnapshotDeviceName(
        snapshotName,
        sourceDevice.name,
      )
        ? targetDevice.name
        : snapshotName;

      const nextLineItems = (sale.lineItems ?? []).map((item) => {
        if (item.kind !== 'product') return item;
        if (!matchesLineItemDeviceName(item.name, sourceDevice.name))
          return item;
        return {
          ...item,
          name: targetDevice.name,
        };
      });

      return {
          productSnapshot: {
            article: sale.productSnapshot?.article ?? '',
            name: nextSnapshotName,
            serialNumber: sale.productSnapshot?.serialNumber ?? '',
          },
          lineItems: nextLineItems,
        };
        },
      });
    }
    const relinkedSalesCount = matchingSales.length;

    if (sourceDevice.client && sourceClientId !== targetClientId) {
      const targetNameKey = toNameKey(targetDevice.name);
      const sourceClientHasTarget = await ClientDevice.exists({
        client: sourceDevice.client,
        nameKey: targetNameKey,
      });
      if (!sourceClientHasTarget) {
        const newDeviceForSourceClient = new ClientDevice({
          client: sourceDevice.client,
          clientName: sourceDevice.clientName,
          clientPhone: sourceDevice.clientPhone,
          name: targetDevice.name,
          serialNumber:
            sourceDevice.serialNumber ||
            targetDevice.serialNumber ||
            '',
          note: sourceDevice.note,
          source: sourceDevice.source,
          isActive: sourceDevice.isActive,
        });
        await newDeviceForSourceClient.save({
          session: session ?? undefined,
        });
      }
    }

    const updatedTarget = await ClientDevice.findByIdAndUpdate(
      targetDeviceId,
      {
        note: mergedNote,
        searchText: buildClientDeviceSearchText({
          clientName: targetDevice.clientName,
          clientPhone: targetDevice.clientPhone,
          name: targetDevice.name,
          serialNumber: targetDevice.serialNumber,
          note: mergedNote,
        }),
      },
      {
        session: session ?? undefined,
        returnDocument: 'after',
        runValidators: true,
      },
    ).lean<ClientDeviceDocument | null>();

    if (!updatedTarget) {
      throw new HttpError(
        500,
        'Failed to update target client device.',
      );
    }

    const deletedSource = await ClientDevice.findByIdAndDelete(
      sourceDeviceId,
      {
        session: session ?? undefined,
      },
    ).lean<ClientDeviceDocument | null>();

    if (!deletedSource) {
      throw new HttpError(
        500,
        'Failed to delete source client device.',
      );
    }

    const usageCount = await getDeviceUsageCount(updatedTarget);

    return {
      device: formatClientDevice(updatedTarget, usageCount),
      removedDeviceId: sourceDeviceId,
      relinkedSalesCount,
      movedSalesCount: relinkedSalesCount,
    };
  });
};

/** Recompute name, nameKey, and searchText. Skips same-client nameKey collisions. */
export const rebuildClientDeviceSearchFields = async () => {
  const items = await ClientDevice.find({});
  const classified = classifyClientDeviceSearchFields(items);
  for (const item of classified.stale) {
    await item.validate();
    await item.save();
  }
  return {
    scanned: items.length,
    updated: classified.stale.length,
    alreadyConsistent: classified.consistent.length,
    conflicts: classified.conflicts,
  };
};
