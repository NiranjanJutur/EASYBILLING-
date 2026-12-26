jest.unmock('../src/services/firebase/firestoreService');
import { createSale } from '../src/services/firebase/firestoreService';
import { kvStore } from '../src/services/offline/kvStore';

jest.mock('../src/config/env', () => ({ ENV: { DATA_MODE: 'LOCAL' } }));
jest.mock('../src/services/offline/offlineData', () => ({}));
jest.mock('../src/services/activeStoreId', () => ({ getActiveStoreId: () => 'sms' }));
jest.mock('../src/services/offline/kvStore', () => {
  const values = new Map<string, unknown>();
  return { kvStore: {
    get: jest.fn(async (key: string) => values.get(key) ?? null),
    set: jest.fn(async (key: string, value: unknown) => { values.set(key, value); }),
    remove: jest.fn(async (key: string) => { values.delete(key); }),
  } };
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
  expect(stock?.[0].currentStock).toBe(8.75);
  expect(customers?.[0].totalOutstanding).toBe(50);
});
