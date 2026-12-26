import { hashPin, seedOwnerPin, verifyOwnerPin } from '../src/services/local/registrationService';
import { staffLogin, setStaffPin } from '../src/services/local/localDataCore';
import { kvStore } from '../src/services/offline/kvStore';
import { sha256 } from '../src/utils/ids';

jest.mock('../src/services/offline/kvStore', () => {
  const values = new Map<string, unknown>();
  return { kvStore: {
    get: jest.fn(async (key: string) => values.get(key) ?? null),
    set: jest.fn(async (key: string, value: unknown) => { values.set(key, value); }),
    remove: jest.fn(async (key: string) => { values.delete(key); }),
  } };
});

describe('local staff PIN setup', () => {
  it('does not create default PINs and allows the owner to set a staff PIN', async () => {
    await seedOwnerPin('sms', 'Owner', '8391');
    expect((await staffLogin('sms', '2001')).ok).toBe(false);
    expect((await staffLogin('sms', '8391')).ok).toBe(true);
    await setStaffPin('8391', 'CASHIER', '4817');
    expect((await staffLogin('sms', '4817')).role).toBe('CASHIER');
    expect(await kvStore.get('sms_local:sms:staff_pins')).toBeDefined();
  });

  it('replaces a legacy owner PIN without permitting legacy staff access', async () => {
    const pinKey = 'sms_local:sms:staff_pins';
    await kvStore.set('sms_registration', { shopName: 'Test Shop', ownerPinHash: hashPin('1990') });
    await kvStore.set(pinKey, [
      { id: 'owner', name: 'Owner', role: 'OWNER', hash: sha256('sms-local-v1|sms|OWNER|1990') },
      { id: 'cashier', name: 'Cashier', role: 'CASHIER', hash: sha256('sms-local-v1|sms|CASHIER|2001') },
    ]);
    await expect(staffLogin('sms', '2001')).resolves.toMatchObject({ ok: false });
    await expect(staffLogin('sms', '1990')).resolves.toMatchObject({ ok: true, requiresPinChange: true });
    await expect(setStaffPin('1990', 'CASHIER', '4817')).rejects.toThrow('Change the owner PIN first');
    await expect(setStaffPin('1990', 'OWNER', '83912')).rejects.toThrow('4 digits');
    await expect(setStaffPin('1990', 'OWNER', '1990')).rejects.toThrow('less predictable');
    await setStaffPin('1990', 'OWNER', '8391');
    await expect(staffLogin('sms', '1990')).resolves.toMatchObject({ ok: false });
    await expect(staffLogin('sms', '8391')).resolves.toMatchObject({ ok: true, role: 'OWNER', requiresPinChange: false });
    await expect(verifyOwnerPin('8391')).resolves.toBe(true);
    await setStaffPin('8391', 'CASHIER', '4817');
    await expect(staffLogin('sms', '4817')).resolves.toMatchObject({ ok: true, role: 'CASHIER' });
  });
});
