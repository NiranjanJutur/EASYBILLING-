import { exportShopBackup, previewShopBackup, restoreShopBackup } from '../src/services/local/shopBackup';
import { getCurrentStaff } from '../src/context/SessionContext';
import { getActiveStoreId } from '../src/services/activeStoreId';
import { kvStore } from '../src/services/offline/kvStore';
import type { StaffRole } from '../src/models/Staff';

jest.mock('../src/config/env', () => ({ ENV: { DATA_MODE: 'LOCAL' } }));
jest.mock('../src/context/SessionContext', () => ({ getCurrentStaff: jest.fn() }));
jest.mock('../src/services/activeStoreId', () => ({ getActiveStoreId: jest.fn() }));
jest.mock('../src/services/offline/kvStore', () => {
  const stored = new Map<string, string>();
  return { kvStore: {
    get: jest.fn(async (key: string) => JSON.parse(stored.get(key) ?? 'null')),
    set: jest.fn(async (key: string, value: unknown) => { stored.set(key, JSON.stringify(value)); }),
    remove: jest.fn(async (key: string) => { stored.delete(key); }),
  } };
});

const product = { id: 'rice', name: 'Rice', unit: 'kg', price: 100, currentStock: 10.25, gstPercent: 5 };

function signIn(role: StaffRole, storeId: string) {
  jest.mocked(getActiveStoreId).mockReturnValue(storeId);
  jest.mocked(getCurrentStaff).mockReturnValue({ id: 'test', name: 'Test', loginAt: 0, role, storeId });
}

it('restores to an empty store with no PIN records in the backup and refuses a second restore', async () => {
  signIn('OWNER', 'old-device');
  await kvStore.set('sms_local:old-device:products', [product]);
  await kvStore.set('sms_local:old-device:staff_pins', [{ hash: 'private-pin-hash' }]);
  const raw = await exportShopBackup('old-device', 'Test shop');
  expect(raw).not.toContain('private-pin-hash');
  expect(previewShopBackup(raw, 'Test shop').records).toBe(1);
  expect(() => previewShopBackup(raw, 'Other shop')).toThrow('store named in the backup');
  signIn('OWNER', 'empty-device');
  await restoreShopBackup('empty-device', 'Test shop', raw);
  await expect(kvStore.get('sms_local:empty-device:products')).resolves.toEqual([product]);
  await expect(restoreShopBackup('empty-device', 'Test shop', raw)).rejects.toThrow('empty store');
  await expect(kvStore.get('sms_local:empty-device:products')).resolves.toEqual([product]);
});

it('rejects different roles and malformed stock values', async () => {
  signIn('CASHIER', 'old-device');
  await expect(exportShopBackup('old-device', 'Test shop')).rejects.toThrow('owner');
  signIn('OWNER', 'old-device');
  const raw = await exportShopBackup('old-device', 'Test shop');
  const malformed = JSON.parse(raw);
  malformed.tables.products = [{ ...product, currentStock: 'lots' }];
  expect(() => previewShopBackup(JSON.stringify(malformed), 'Test shop')).toThrow('Invalid products');
});
