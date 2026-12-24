import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientDevice } from './model';
import { expectedClientDeviceSearchFields } from './search-fields';
import { rebuildClientDeviceSearchFields } from './service';

const clientId = '507f1f77bcf86cd799439011';

const row = (
  patch: Partial<{
    id: string;
    client: string;
    name: string;
    nameKey: string;
    searchText: string;
    note: string;
    serialNumber: string;
    clientName: string;
    clientPhone: string;
  }>,
) => {
  const device = {
    _id: patch.id ?? 'device',
    client: patch.client ?? clientId,
    clientName: patch.clientName ?? 'Client',
    clientPhone: patch.clientPhone ?? '+380000000000',
    name: patch.name ?? 'Device',
    serialNumber: patch.serialNumber ?? '',
    note: patch.note ?? '',
    nameKey: patch.nameKey ?? '',
    searchText: patch.searchText ?? '',
    validate: vi.fn().mockResolvedValue(undefined),
    save: vi.fn().mockResolvedValue(undefined),
  };
  return device;
};

const consistentRow = (
  patch: Parameters<typeof row>[0],
) => {
  const draft = row(patch);
  const expected = expectedClientDeviceSearchFields(draft);
  draft.name = expected.name;
  draft.nameKey = expected.nameKey;
  draft.searchText = expected.searchText;
  return draft;
};

describe('rebuildClientDeviceSearchFields', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validates and saves only rows with stale search fields', async () => {
    const stale = row({
      id: 'stale',
      name: 'New Name',
      nameKey: 'old name',
      searchText: 'old name',
    });
    const fresh = consistentRow({
      id: 'fresh',
      name: 'Fresh',
      note: 'n',
    });
    vi.spyOn(ClientDevice, 'find').mockResolvedValue([stale, fresh] as never);

    const result = await rebuildClientDeviceSearchFields();

    expect(result).toEqual({
      scanned: 2,
      updated: 1,
      alreadyConsistent: 1,
      conflicts: [],
    });
    expect(stale.validate).toHaveBeenCalled();
    expect(stale.save).toHaveBeenCalled();
    expect(fresh.validate).not.toHaveBeenCalled();
    expect(fresh.save).not.toHaveBeenCalled();
  });

  it('skips every stale row that would share a nameKey and still saves the rest', async () => {
    const magnifica = row({
      id: 'magnifica',
      name: 'Кавомашина Delonghi Magnifica',
      nameKey: 'old a',
      searchText: 'old',
    });
    const magnificaSpaced = row({
      id: 'magnifica-spaced',
      name: 'Кавомашина  Delonghi   Magnifica',
      nameKey: 'old b',
      searchText: 'old',
    });
    const phone = row({
      id: 'phone',
      name: 'Phone',
      nameKey: 'old phone',
      searchText: 'old',
    });
    vi.spyOn(ClientDevice, 'find').mockResolvedValue([
      magnifica,
      magnificaSpaced,
      phone,
    ] as never);

    const result = await rebuildClientDeviceSearchFields();

    expect(result.scanned).toBe(3);
    expect(result.updated).toBe(1);
    expect(result.alreadyConsistent).toBe(0);
    expect(result.conflicts).toEqual([
      {
        clientId,
        nameKey: 'кавомашина delonghi magnifica',
        deviceIds: ['magnifica', 'magnifica-spaced'],
      },
    ]);
    expect(magnifica.validate).not.toHaveBeenCalled();
    expect(magnificaSpaced.save).not.toHaveBeenCalled();
    expect(phone.validate).toHaveBeenCalled();
    expect(phone.save).toHaveBeenCalled();
  });
});
