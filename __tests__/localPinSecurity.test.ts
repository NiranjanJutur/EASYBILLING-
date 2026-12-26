import { seedOwnerPin } from '../src/services/local/registrationService';
import { staffLogin, setStaffPin } from '../src/services/local/localDataCore';
import { kvStore } from '../src/services/offline/kvStore';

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
});
