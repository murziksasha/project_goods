import { describe, expect, it } from 'vitest';
import { ClientDevice } from './model';
import {
  buildClientDeviceNameKey,
  buildClientDeviceSearchText,
} from './search-fields';

describe('client device search fields', () => {
  it('matches the validate hook for spaced names, an empty note, and a serial', async () => {
    const doc = new ClientDevice({
      clientName: 'Петр Делонжи',
      clientPhone: '+380974548557',
      name: '  Кавомашина   Delonghi  ',
      serialNumber: 'sn-1',
      note: '',
    });

    await doc.validate();

    expect(doc.name).toBe('Кавомашина Delonghi');
    expect(doc.nameKey).toBe(buildClientDeviceNameKey(doc.name));
    expect(doc.searchText).toBe(
      buildClientDeviceSearchText({
        clientName: doc.clientName,
        clientPhone: doc.clientPhone,
        name: doc.name,
        serialNumber: doc.serialNumber,
        note: doc.note,
      }),
    );
    expect(doc.searchText).toContain('кавомашина delonghi');
    expect(doc.searchText).toContain('sn-1');
    expect(doc.searchText).toBe(
      'петр делонжи +380974548557 кавомашина delonghi sn-1',
    );
  });
});
