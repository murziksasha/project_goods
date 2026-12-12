export const normalizeClientDeviceName = (name: string) =>
  String(name ?? '')
    .trim()
    .replace(/\s+/g, ' ');

export const buildClientDeviceNameKey = (name: string) =>
  normalizeClientDeviceName(name).toLowerCase();

export const buildClientDeviceSearchText = (fields: {
  clientName?: string | null;
  clientPhone?: string | null;
  name?: string | null;
  serialNumber?: string | null;
  note?: string | null;
}) => {
  const name = normalizeClientDeviceName(String(fields.name ?? ''));
  return [fields.clientName, fields.clientPhone, name, fields.serialNumber, fields.note]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
};

export type ClientDeviceSearchSource = {
  _id?: unknown;
  client?: unknown;
  clientName?: string | null;
  clientPhone?: string | null;
  name?: string | null;
  serialNumber?: string | null;
  note?: string | null;
  nameKey?: string | null;
  searchText?: string | null;
};

export type ClientDeviceSearchConflict = {
  clientId: string | null;
  nameKey: string;
  deviceIds: string[];
};

export const expectedClientDeviceSearchFields = (
  device: ClientDeviceSearchSource,
) => {
  const name = normalizeClientDeviceName(String(device.name ?? ''));
  return {
    name,
    nameKey: buildClientDeviceNameKey(name),
    searchText: buildClientDeviceSearchText({
      clientName: device.clientName,
      clientPhone: device.clientPhone,
      name,
      serialNumber: device.serialNumber,
      note: device.note,
    }),
  };
};

const clientIdentity = (client: unknown): string | null => {
  if (client == null || client === '') return null;
  return String(client);
};

const deviceIdOf = (device: ClientDeviceSearchSource) =>
  device._id == null ? '' : String(device._id);

const isSearchFieldsStale = (device: ClientDeviceSearchSource) => {
  const expected = expectedClientDeviceSearchFields(device);
  return (
    String(device.name ?? '') !== expected.name ||
    String(device.nameKey ?? '') !== expected.nameKey ||
    String(device.searchText ?? '') !== expected.searchText
  );
};

/**
 * Split devices into rows that already match the hook, rows safe to rewrite,
 * and nameKey collisions for the same client. A collision skips every row
 * that does not already own that nameKey. When nobody owns it, every row in
 * the group is skipped so the unique index is not the thing that stops the run.
 */
export const classifyClientDeviceSearchFields = <
  T extends ClientDeviceSearchSource,
>(
  devices: T[],
) => {
  const groups = new Map<string, T[]>();
  devices.forEach((device) => {
    const expected = expectedClientDeviceSearchFields(device);
    const clientId = clientIdentity(device.client);
    const groupKey = `${clientId ?? 'null'}\0${expected.nameKey}`;
    const group = groups.get(groupKey);
    if (group) group.push(device);
    else groups.set(groupKey, [device]);
  });

  const skipped = new Set<T>();
  const conflicts: ClientDeviceSearchConflict[] = [];

  groups.forEach((group) => {
    if (group.length < 2) return;
    const expected = expectedClientDeviceSearchFields(group[0]!);
    const holders = group.filter(
      (device) => String(device.nameKey ?? '') === expected.nameKey,
    );
    const conflicting =
      holders.length === 1
        ? group.filter((device) => device !== holders[0])
        : group;
    conflicting.forEach((device) => skipped.add(device));
    conflicts.push({
      clientId: clientIdentity(group[0]?.client),
      nameKey: expected.nameKey,
      deviceIds: conflicting.map(deviceIdOf),
    });
  });

  const stale: T[] = [];
  const consistent: T[] = [];
  devices.forEach((device) => {
    if (skipped.has(device)) return;
    if (isSearchFieldsStale(device)) stale.push(device);
    else consistent.push(device);
  });

  return { stale, consistent, conflicts };
};
