jest.unmock('../src/services/firebase/firestoreService');
import { addProduct, createSale, getTransactions, setStaffPin } from '../src/services/firebase/firestoreService';
import { kvStore } from '../src/services/offline/kvStore';
import { getCurrentStaff } from '../src/context/SessionContext';
import type { StaffSession } from '../src/models/Staff';

jest.mock('../src/config/env', () => ({ ENV: { DATA_MODE: 'LOCAL' } }));
jest.mock('../src/services/offline/offlineData', () => ({}));
jest.mock('../src/services/activeStoreId', () => ({ getActiveStoreId: () => 'sms' }));
jest.mock('../src/context/SessionContext', () => ({ getCurrentStaff: jest.fn() }));
jest.mock('../src/services/offline/kvStore', () => {
  const values = new Map<string, unknown>();
  return { kvStore: {
    get: jest.fn(async (key: string) => values.has(key) ? JSON.parse(JSON.stringify(values.get(key))) : null),
    set: jest.fn(async (key: string, value: unknown) => { values.set(key, JSON.parse(JSON.stringify(value))); }),
    remove: jest.fn(async (key: string) => { values.delete(key); }),
  } };
});

const owner: StaffSession = { id: 'owner', name: 'Test owner', role: 'OWNER', storeId: 'sms', loginAt: 0 };
beforeEach(() => jest.mocked(getCurrentStaff).mockReturnValue(owner));

it.each([
  null,
  { ...owner, role: 'ACCOUNTANT' as const },
  { ...owner, role: 'CASHIER' as const },
  { ...owner, storeId: 'another-store' },
])('blocks inventory and PIN writes without an owner for this store', async staff => {
  jest.mocked(getCurrentStaff).mockReturnValue(staff);
  await expect(addProduct({} as Parameters<typeof addProduct>[0])).rejects.toThrow('Your role');
  await expect(setStaffPin('8391', 'CASHIER', '4817')).rejects.toThrow('Your role');
});

it('saves a fractional MRP sale with the same total and split credit', async () => {
  await kvStore.set('sms_local:sms:seeded', true);
  await kvStore.set('sms_local:sms:products', [{ id: 'rice', name: 'Rice', price: 100, currentStock: 10, unit: 'kg', gstPercent: 5 }]);
  await kvStore.set('sms_local:sms:customers', [{ id: 'customer', name: 'Test', totalOutstanding: 0 }]);
  const result = await createSale({
    items: [{ productId: 'rice', name: 'Rice', qty: 1.25, unit: 'kg', price: 100, gst: 5 }],
    paymentType: 'SPLIT', paymentSplit: { cash: 75, upi: 0, card: 0, udhaar: 50 },
    customerId: 'customer', cashierId: 'test', cashierName: 'Test',
  });
  expect(result.grandTotal).toBe(125);
  expect(result.totalGST).toBeCloseTo(125 - 125 / 1.05);
  const saved = await kvStore.get<any[]>('sms_local:sms:transactions');
  const stock = await kvStore.get<any[]>('sms_local:sms:products');
  const customers = await kvStore.get<any[]>('sms_local:sms:customers');
  expect(saved?.[0].grandTotal).toBe(result.grandTotal);
  expect(saved?.[0].cashierId).toBe(owner.id);
  expect(stock?.[0].currentStock).toBe(8.75);
  expect(customers?.[0].totalOutstanding).toBe(50);
});

it.each(['transactions', 'products', 'customers'])('recovers sale data after a failed %s write', async failedName => {
  await kvStore.set('sms_local:sms:seeded', true);
  await kvStore.set('sms_local:sms:products', [{ id: 'rice', name: 'Rice', price: 100, currentStock: 10, unit: 'kg', gstPercent: 5 }]);
  await kvStore.set('sms_local:sms:customers', [{ id: 'customer', name: 'Test', totalOutstanding: 0 }]);
  await kvStore.set('sms_local:sms:transactions', []);
  const realSet = jest.mocked(kvStore.set).getMockImplementation()!;
  let failOnce = true;
  jest.mocked(kvStore.set).mockImplementation(async (key, value) => {
    if (key === `sms_local:sms:${failedName}` && failOnce) { failOnce = false; throw new Error('injected storage failure'); }
    return realSet(key, value);
  });
  await expect(createSale({
    items: [{ productId: 'rice', name: 'Rice', qty: 1.25, unit: 'kg', price: 100, gst: 5 }],
    paymentType: 'SPLIT', paymentSplit: { cash: 75, upi: 0, card: 0, udhaar: 50 },
    customerId: 'customer', cashierId: 'test', cashierName: 'Test',
  })).rejects.toThrow('recovery is pending');
  jest.mocked(kvStore.set).mockImplementation(realSet);
  const saved = await getTransactions();
  const stock = await kvStore.get<any[]>('sms_local:sms:products');
  const customers = await kvStore.get<any[]>('sms_local:sms:customers');
  expect(saved).toHaveLength(1);
  expect(saved[0].grandTotal).toBe(125);
  expect(stock?.[0].currentStock).toBe(8.75);
  expect(customers?.[0].totalOutstanding).toBe(50);
});
