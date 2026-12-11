import mongoose from 'mongoose';
import { ServiceCatalog, type ServiceCatalogDocument } from './model';
import { Sale } from '../sale/model';
import {
  escapeRegExp,
  getSearchQuery,
  isValidObjectIdOrThrow,
} from '../../shared/lib/query';
import { toNumber } from '../../shared/lib/parsers';
import type { ServiceCatalogPayload } from '../shared/types';
import {
  HttpError,
  isDuplicateKeyError,
} from '../../shared/lib/errors';
import { withOptionalMongoSession } from '../../shared/lib/mongo-session';
import { mergeNotes } from '../shared/merge-notes';
import { updateSaleWithRetry } from '../sale/atomic-write';

const DUPLICATE_SERVICE_NAME_MESSAGE =
  'Service with this name already exists.';

const defaultServices: Array<{
  name: string;
  price: number;
  note: string;
}> = [
  {
    name: 'Діагностика',
    price: 250,
    note: 'Стандартна діагностика приладу',
  },
  {
    name: 'Доналаштування ОС',
    price: 1000,
    note: 'Роботи по ОС, встановлення драйверів тощо',
  },
  {
    name: 'Доналаштування андроїд ОС',
    price: 750,
    note: 'Доналаштування андроїд приладу',
  },
  {
    name: 'Очищення та заміна термопасти',
    price: 500,
    note: 'Стандарнте очищення та заміна термопасти у приладі',
  },
  {
    name: 'Очищення та заміна термопасти ноутбука',
    price: 1000,
    note: 'Обслуговування ноутбку, заміна термопасти',
  },
  {
    name: 'Заміна термопасти ноутбука (фазовий перехід)',
    price: 1000,
    note: 'Обслуговування ноутбку, заміна термопасти',
  },
];

const SEARCH_LIMIT = 20;

const normalizeName = (value: unknown) =>
  String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ');
const toNameKey = (value: string) =>
  normalizeName(value).toLowerCase();
const mapServiceCatalogWriteError = (error: unknown) => {
  if (isDuplicateKeyError(error) && error.keyPattern?.nameKey) {
    return new HttpError(409, DUPLICATE_SERVICE_NAME_MESSAGE);
  }
  return error;
};
const normalizePrice = (value: unknown) => {
  const price = toNumber(value);
  if (!Number.isFinite(price) || price < 0) {
    throw new HttpError(400, 'Service price cannot be negative.');
  }
  return price;
};
const safePrice = (value: unknown) => {
  const price = toNumber(value);
  return Number.isFinite(price) && price >= 0 ? price : 0;
};

const splitNumericList = (value: unknown) => {
  if (Array.isArray(value)) return value;
  const rawValue = String(value ?? '').trim();
  if (!rawValue) return [];
  if (rawValue.includes(';') || rawValue.includes('\n')) {
    return rawValue.split(/[;\n]/);
  }
  return rawValue.split(/,\s+/);
};

const normalizeSalePriceOptions = (value: unknown) =>
  splitNumericList(value)
    .map((item) => normalizePrice(item))
    .filter((item) => Number.isFinite(item) && item >= 0)
    .slice(0, 2);

type ServiceCatalogWritePayload = ServiceCatalogPayload & {
  costMethod?: unknown;
  fixedCost?: unknown;
  hourlyCost?: unknown;
  defaultDurationMinutes?: unknown;
};

const normalizeCostMethod = (
  value: unknown,
  fallback: 'fixed' | 'time_rate' = 'fixed',
): 'fixed' | 'time_rate' => {
  if (value === undefined) return fallback;
  const normalized = String(value ?? '').trim().toLowerCase();
  if (normalized === 'fixed' || normalized === 'time_rate') {
    return normalized;
  }
  throw new HttpError(
    400,
    'Service cost method must be "fixed" or "time_rate".',
  );
};

const normalizeOptionalNonNegativeNumber = (
  value: unknown,
  label: string,
  fallback: number | null = null,
): number | null => {
  if (value === undefined) return fallback;
  if (value === null || value === '') return null;
  const parsed = toNumber(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new HttpError(400, `${label} cannot be negative.`);
  }
  return Math.round(parsed * 100) / 100;
};

const formatServiceCatalogItem = (
  service: ServiceCatalogDocument,
) => ({
  id: service._id.toString(),
  name: service.name,
  price: service.price,
  salePriceOptions: service.salePriceOptions ?? [],
  note: service.note ?? '',
  costMethod:
    service.costMethod === 'time_rate' ? 'time_rate' : ('fixed' as const),
  fixedCost:
    typeof service.fixedCost === 'number' && Number.isFinite(service.fixedCost)
      ? service.fixedCost
      : null,
  hourlyCost:
    typeof service.hourlyCost === 'number' &&
    Number.isFinite(service.hourlyCost)
      ? service.hourlyCost
      : null,
  defaultDurationMinutes:
    typeof service.defaultDurationMinutes === 'number' &&
    Number.isFinite(service.defaultDurationMinutes)
      ? service.defaultDurationMinutes
      : null,
  isActive: service.isActive ?? true,
  sortOrder: service.sortOrder ?? 0,
  createdAt: service.createdAt.toISOString(),
  updatedAt: service.updatedAt.toISOString(),
});

const ensureDefaultServices = async () => {
  if (await ServiceCatalog.exists({})) {
    return;
  }

  await ServiceCatalog.insertMany(
    defaultServices.map((service) => ({
      ...service,
      nameKey: toNameKey(service.name),
      searchText: [service.name, service.note]
        .join(' ')
        .toLowerCase(),
    })),
  );
};

let backfillPromise: Promise<void> | null = null;
let uniquenessPromise: Promise<void> | null = null;

export const resetServiceCatalogBackfillState = () => {
  backfillPromise = null;
  uniquenessPromise = null;
};

const findServiceCatalogDocumentByName = async (
  name: string,
  exceptId?: string,
) => {
  const normalized = normalizeName(name);
  if (normalized.length < 2) return null;

  const nameKey = toNameKey(normalized);
  const query: Record<string, unknown> = {
    $or: [
      { nameKey },
      {
        name: {
          $regex: `^${escapeRegExp(normalized)}$`,
          $options: 'i',
        },
      },
    ],
  };
  if (exceptId && mongoose.isValidObjectId(exceptId)) {
    query._id = { $ne: exceptId };
  }

  return ServiceCatalog.findOne(
    query,
  ).lean<ServiceCatalogDocument | null>();
};

const assertUniqueServiceName = async (
  name: string,
  exceptId?: string,
) => {
  const existing = await findServiceCatalogDocumentByName(
    name,
    exceptId,
  );
  if (existing) {
    throw new HttpError(409, DUPLICATE_SERVICE_NAME_MESSAGE);
  }
};

const pickDuplicateServiceWinner = (
  rows: ServiceCatalogDocument[],
) => {
  const activeRows = rows.filter((row) => row.isActive !== false);
  const pool = activeRows.length > 0 ? activeRows : rows;
  return pool.reduce((winner, row) => {
    if (row.createdAt < winner.createdAt) return row;
    if (
      row.createdAt.getTime() === winner.createdAt.getTime() &&
      row._id.toString() < winner._id.toString()
    ) {
      return row;
    }
    return winner;
  });
};

export const mergeDuplicateServiceCatalogItems = async () => {
  const items = await ServiceCatalog.find({})
    .sort({ createdAt: 1 })
    .lean<ServiceCatalogDocument[]>();

  const groups = new Map<string, ServiceCatalogDocument[]>();
  for (const item of items) {
    const nameKey = item.nameKey || toNameKey(item.name);
    if (!nameKey) continue;
    const group = groups.get(nameKey) ?? [];
    group.push(item);
    groups.set(nameKey, group);

    if (item.nameKey !== nameKey) {
      await ServiceCatalog.updateOne(
        { _id: item._id },
        { $set: { nameKey } },
      );
    }
  }

  for (const group of groups.values()) {
    if (group.length < 2) continue;

    const winner = pickDuplicateServiceWinner(group);
    const losers = group.filter(
      (row) => row._id.toString() !== winner._id.toString(),
    );
    const loserIds = losers.map((row) => row._id);
    if (loserIds.length === 0) continue;

    await Sale.updateMany(
      { 'lineItems.serviceId': { $in: loserIds } },
      { $set: { 'lineItems.$[line].serviceId': winner._id } },
      { arrayFilters: [{ 'line.serviceId': { $in: loserIds } }] },
    );
    await ServiceCatalog.deleteMany({ _id: { $in: loserIds } });
  }
};

export const ensureServiceCatalogNameUniqueness = async () => {
  await mergeDuplicateServiceCatalogItems();
  try {
    await ServiceCatalog.collection.createIndex(
      { nameKey: 1 },
      { unique: true, name: 'nameKey_1' },
    );
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      console.error(
        'Service catalog nameKey unique index not applied; duplicate names remain.',
        error,
      );
      return;
    }
    throw error;
  }
};

const ensureMergedServiceNames = async () => {
  if (!uniquenessPromise) {
    uniquenessPromise = mergeDuplicateServiceCatalogItems().catch(
      (error) => {
        uniquenessPromise = null;
        console.error(
          'Failed to merge duplicate service catalog names',
          error,
        );
      },
    );
  }

  await uniquenessPromise;
};

export const findServiceCatalogByName = async (name: string) => {
  const service = await findServiceCatalogDocumentByName(name);
  return service ? formatServiceCatalogItem(service) : null;
};

export const upsertServiceCatalogItem = async ({
  name,
  price,
  serviceId,
}: {
  name: unknown;
  price?: unknown;
  serviceId?: unknown;
}) => {
  const normalized = normalizeName(name);
  if (normalized.length < 2) return null;

  const existingId = String(serviceId ?? '').trim();
  if (existingId && mongoose.isValidObjectId(existingId)) {
    const byId = await ServiceCatalog.findById(
      existingId,
    ).lean<ServiceCatalogDocument | null>();
    if (byId) return formatServiceCatalogItem(byId);
  }

  const byName = await findServiceCatalogByName(normalized);
  if (byName) return byName;

  try {
    return await createServiceCatalogItem({
      name: normalized,
      price: safePrice(price),
    });
  } catch (error) {
    if (error instanceof HttpError && error.statusCode === 409) {
      const existing = await findServiceCatalogByName(normalized);
      if (existing) return existing;
    }
    throw error;
  }
};

export const attachServiceCatalogIds = async <
  T extends {
    kind: string;
    name: string;
    price: number;
    serviceId?: string | mongoose.Types.ObjectId | null;
  },
>(
  lineItems: T[],
): Promise<T[]> => {
  const resolved: T[] = [];

  for (const item of lineItems) {
    if (item.kind !== 'service') {
      resolved.push(item);
      continue;
    }

    const upserted = await upsertServiceCatalogItem({
      name: item.name,
      price: item.price,
      serviceId: item.serviceId,
    });
    if (!upserted) {
      resolved.push(item);
      continue;
    }

    resolved.push({ ...item, serviceId: upserted.id });
  }

  return resolved;
};

export const backfillMissingServicesFromSales = async () => {
  const rows = await Sale.aggregate<{ name: string; price: number }>([
    { $unwind: '$lineItems' },
    { $match: { 'lineItems.kind': 'service' } },
    {
      $group: {
        _id: {
          $toLower: {
            $trim: { input: { $ifNull: ['$lineItems.name', ''] } },
          },
        },
        name: { $first: '$lineItems.name' },
        price: { $first: '$lineItems.price' },
      },
    },
  ]);

  for (const row of rows) {
    await upsertServiceCatalogItem({
      name: row.name,
      price: row.price,
    });
  }
};

const ensureServicesFromSales = async () => {
  if (!backfillPromise) {
    backfillPromise = backfillMissingServicesFromSales().catch(
      (error) => {
        backfillPromise = null;
        console.error(
          'Failed to backfill service catalog from sales',
          error,
        );
      },
    );
  }

  await backfillPromise;
};

export const listServiceCatalogItems = async (
  queryValue: unknown,
) => {
  await ensureDefaultServices();
  await ensureMergedServiceNames();
  await ensureServicesFromSales();

  const query =
    typeof queryValue === 'string' ? queryValue.trim() : '';
  const searchQuery = getSearchQuery(queryValue);
  const dbQuery = query
    ? { $and: [searchQuery, { isActive: { $ne: false } }] }
    : searchQuery;
  const finder = ServiceCatalog.find(dbQuery).sort({
    sortOrder: 1,
    createdAt: -1,
  });
  if (query) {
    finder.limit(SEARCH_LIMIT);
  }

  const services = await finder.lean<ServiceCatalogDocument[]>();
  const formatted = services.map(formatServiceCatalogItem);

  if (query) {
    const exact = await findServiceCatalogByName(query);
    if (
      exact &&
      exact.isActive !== false &&
      !formatted.some((item) => item.id === exact.id)
    ) {
      return [exact, ...formatted].slice(0, SEARCH_LIMIT);
    }
  }

  return formatted;
};

export const createServiceCatalogItem = async (
  payload: ServiceCatalogWritePayload,
) => {
  const name = normalizeName(payload.name);
  await assertUniqueServiceName(name);

  const service = new ServiceCatalog({
    name,
    price: normalizePrice(payload.price),
    salePriceOptions: normalizeSalePriceOptions(
      payload.salePriceOptions,
    ),
    note: String(payload.note ?? '').trim(),
    costMethod: normalizeCostMethod(payload.costMethod, 'fixed'),
    fixedCost: normalizeOptionalNonNegativeNumber(
      payload.fixedCost,
      'Service fixed cost',
      null,
    ),
    hourlyCost: normalizeOptionalNonNegativeNumber(
      payload.hourlyCost,
      'Service hourly cost',
      null,
    ),
    defaultDurationMinutes: normalizeOptionalNonNegativeNumber(
      payload.defaultDurationMinutes,
      'Service default duration minutes',
      null,
    ),
  });

  await service.validate();
  try {
    await service.save();
  } catch (error) {
    throw mapServiceCatalogWriteError(error);
  }

  return formatServiceCatalogItem(
    service.toObject<ServiceCatalogDocument>(),
  );
};

export const updateServiceCatalogItem = async (
  serviceId: string,
  payload: ServiceCatalogWritePayload,
) => {
  const service = await ServiceCatalog.findById(serviceId);
  if (!service) {
    throw new HttpError(404, 'Service not found.');
  }

  const name = normalizeName(payload.name);
  await assertUniqueServiceName(name, serviceId);

  service.name = name;
  service.price = normalizePrice(payload.price);
  service.salePriceOptions = normalizeSalePriceOptions(
    payload.salePriceOptions,
  );
  service.note = String(payload.note ?? '').trim();
  service.costMethod = normalizeCostMethod(
    payload.costMethod,
    service.costMethod === 'time_rate' ? 'time_rate' : 'fixed',
  );
  service.fixedCost = normalizeOptionalNonNegativeNumber(
    payload.fixedCost,
    'Service fixed cost',
    service.fixedCost ?? null,
  );
  service.hourlyCost = normalizeOptionalNonNegativeNumber(
    payload.hourlyCost,
    'Service hourly cost',
    service.hourlyCost ?? null,
  );
  service.defaultDurationMinutes = normalizeOptionalNonNegativeNumber(
    payload.defaultDurationMinutes,
    'Service default duration minutes',
    service.defaultDurationMinutes ?? null,
  );
  if (payload.isActive !== undefined) {
    service.isActive =
      payload.isActive === true ||
      String(payload.isActive).toLowerCase() === 'true';
  }

  await service.validate();
  try {
    await service.save();
  } catch (error) {
    throw mapServiceCatalogWriteError(error);
  }

  return formatServiceCatalogItem(
    service.toObject<ServiceCatalogDocument>(),
  );
};

export const deleteServiceCatalogItem = async (serviceId: string) => {
  const service = await ServiceCatalog.findByIdAndDelete(
    serviceId,
  ).lean<ServiceCatalogDocument | null>();
  if (!service) {
    throw new HttpError(404, 'Service not found.');
  }

  return { id: serviceId };
};

export const archiveServiceCatalogItem = async (
  serviceId: string,
) => {
  const service = await ServiceCatalog.findById(
    serviceId,
  ).lean<ServiceCatalogDocument | null>();
  if (!service) {
    throw new HttpError(404, 'Service not found.');
  }

  const wasUsed = await Sale.exists({
    lineItems: {
      $elemMatch: {
        kind: 'service',
        name: service.name,
      },
    },
  });

  if (!wasUsed) {
    await ServiceCatalog.findByIdAndDelete(serviceId);
    return { id: serviceId, action: 'deleted' as const };
  }

  const updatedService = await ServiceCatalog.findByIdAndUpdate(
    serviceId,
    { isActive: false },
    { returnDocument: 'after', runValidators: true },
  ).lean<ServiceCatalogDocument | null>();

  if (!updatedService) {
    throw new HttpError(404, 'Service not found.');
  }

  return {
    action: 'deactivated' as const,
    service: formatServiceCatalogItem(updatedService),
  };
};

export const mergeServices = async (
  targetServiceIdInput: unknown,
  sourceServiceIdInput: unknown,
  draftNoteInput?: unknown,
) => {
  const targetServiceId =
    typeof targetServiceIdInput === 'string'
      ? targetServiceIdInput.trim()
      : '';
  const sourceServiceId =
    typeof sourceServiceIdInput === 'string'
      ? sourceServiceIdInput.trim()
      : '';
  const draftNote =
    typeof draftNoteInput === 'string' ? draftNoteInput.trim() : '';

  if (!targetServiceId || !sourceServiceId) {
    throw new HttpError(
      400,
      'Both targetServiceId and sourceServiceId are required.',
    );
  }
  if (targetServiceId === sourceServiceId) {
    throw new HttpError(400, 'Select two different services.');
  }

  isValidObjectIdOrThrow(targetServiceId, 'targetServiceId');
  isValidObjectIdOrThrow(sourceServiceId, 'sourceServiceId');

  return withOptionalMongoSession(async (session) => {
    const [targetService, sourceService] = await Promise.all([
      ServiceCatalog.findById(targetServiceId, null, {
        session: session ?? undefined,
      }),
      ServiceCatalog.findById(sourceServiceId, null, {
        session: session ?? undefined,
      }),
    ]);

    if (!targetService)
      throw new HttpError(404, 'Target service not found.');
    if (!sourceService)
      throw new HttpError(404, 'Source service not found.');

    const sourceName = sourceService.name;
    const targetName = targetService.name;
    const sourceObjectId = sourceService._id;
    const targetObjectId = targetService._id;

    const mergedNote = mergeNotes(
      targetService.note,
      sourceService.note,
      draftNote,
    );

    const matchingSales = await Sale.find(
      {
        $or: [
          { 'lineItems.serviceId': sourceObjectId },
          {
            lineItems: {
              $elemMatch: {
                kind: 'service',
                name: sourceName,
              },
            },
          },
        ],
      },
      null,
      { session: session ?? undefined },
    ).lean();

    for (const listedSale of matchingSales) {
      await updateSaleWithRetry({
        saleId: String(listedSale._id),
        snapshot: listedSale,
        session: session ?? null,
        build: (sale) => {
      const nextLineItems = (sale.lineItems ?? []).map((item) => {
        if (item.kind !== 'service') return item;
        const matchesById =
          item.serviceId?.toString() === sourceServiceId;
        const matchesByName = item.name === sourceName;
        if (!matchesById && !matchesByName) return item;

        return {
          ...item,
          serviceId: targetObjectId,
          name: targetName,
        };
      });

      return { lineItems: nextLineItems };
        },
      });
    }

    targetService.note = mergedNote;
    await targetService.validate();
    await targetService.save({ session: session ?? undefined });

    const deletedSource = await ServiceCatalog.findByIdAndDelete(
      sourceServiceId,
      {
        session: session ?? undefined,
      },
    ).lean<ServiceCatalogDocument | null>();

    if (!deletedSource) {
      throw new HttpError(500, 'Failed to delete source service.');
    }

    return {
      service: formatServiceCatalogItem(
        targetService.toObject<ServiceCatalogDocument>(),
      ),
      removedServiceId: sourceServiceId,
      relinkedSalesCount: matchingSales.length,
    };
  });
};

export const reorderServiceCatalogItems = async (
  items: Array<{ id: string; sortOrder: number }>,
) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, 'Invalid items array.');
  }

  const bulkOps = items
    .filter(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        item.id.trim().length > 0 &&
        Number.isFinite(item.sortOrder),
    )
    .map((item) => ({
      updateOne: {
        filter: { _id: item.id.trim() },
        update: { $set: { sortOrder: item.sortOrder } },
      },
    }));

  if (bulkOps.length > 0) {
    await ServiceCatalog.bulkWrite(bulkOps);
  }

  return { success: true, updatedCount: bulkOps.length };
};
