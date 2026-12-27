import { createPurchase, getPurchases, recordSupplierPayment } from '../src/services/local/localDataCore';
import { kvStore } from '../src/services/offline/kvStore';

jest.mock('../src/services/activeStoreId', () => ({ getActiveStoreId: () => 'sms' }));
jest.mock('../src/services/offline/kvStore', () => {
  const values = new Map<string, unknown>();
  return { kvStore: {
    get: jest.fn(async (key: string) => values.has(key) ? JSON.parse(JSON.stringify(values.get(key))) : null),
    set: jest.fn(async (key: string, value: unknown) => { values.set(key, JSON.parse(JSON.stringify(value))); }),
    remove: jest.fn(async (key: string) => { values.delete(key); }),
  } };
});

const product = { id: 'rice', name: 'Rice', currentStock: 10, price: 100, gstPercent: 0, unit: 'kg' };
const supplier = { id: 'supplier', name: 'Test supplier', phone: '', totalDue: 0, isActive: true };
const purchase = { supplierId: 'supplier', invoiceNo: 'TEST-1', amountPaid: 20, items: [{ productId: 'rice', name: 'Rice', qty: 1.25, unit: 'kg', costPrice: 100, gstPercent: 0 }] };

beforeEach(async () => {
  await kvStore.set('sms_local:sms:seeded', true);
  await kvStore.set('sms_local:sms:products', [product]);
  await kvStore.set('sms_local:sms:suppliers', [supplier]);
  await kvStore.set('sms_local:sms:purchases', []);
  await kvStore.set('sms_local:sms:supplier_payments', []);
});

it.each(['products', 'suppliers', 'purchases', 'supplier_payments'])('recovers a purchase after a failed %s write', async failedName => {
  const realSet = jest.mocked(kvStore.set).getMockImplementation()!;
  let failOnce = true;
  jest.mocked(kvStore.set).mockImplementation(async (key, value) => {
    if (key === `sms_local:sms:${failedName}` && failOnce) { failOnce = false; throw new Error('injected failure'); }
    return realSet(key, value);
  });
  await expect(createPurchase(purchase, 'test')).rejects.toThrow('recovery is pending');
  jest.mocked(kvStore.set).mockImplementation(realSet);
  const saved = await getPurchases();
  expect(saved).toHaveLength(1);
  expect((await kvStore.get<any[]>('sms_local:sms:products'))?.[0].currentStock).toBe(11.25);
  expect((await kvStore.get<any[]>('sms_local:sms:suppliers'))?.[0].totalDue).toBe(105);
  expect(await kvStore.get<any[]>('sms_local:sms:supplier_payments')).toHaveLength(1);
});

it('rejects purchase and supplier overpayments', async () => {
  await expect(createPurchase({ ...purchase, amountPaid: 126 }, 'test')).rejects.toThrow('Amount paid');
  const result = await createPurchase(purchase, 'test');
  await expect(recordSupplierPayment({ supplierId: 'supplier', purchaseId: result.id, amount: 106, mode: 'CASH', paidBy: 'test' })).rejects.toThrow('Only');
});

it.each(['purchases', 'suppliers', 'supplier_payments'])('recovers a supplier payment after a failed %s write', async failedName => {
  const result = await createPurchase(purchase, 'test');
  const realSet = jest.mocked(kvStore.set).getMockImplementation()!;
  let failOnce = true;
  jest.mocked(kvStore.set).mockImplementation(async (key, value) => {
    if (key === `sms_local:sms:${failedName}` && failOnce) { failOnce = false; throw new Error('injected failure'); }
    return realSet(key, value);
  });
  await expect(recordSupplierPayment({ supplierId: 'supplier', purchaseId: result.id, amount: 40, mode: 'CASH', paidBy: 'test' })).rejects.toThrow('recovery is pending');
  jest.mocked(kvStore.set).mockImplementation(realSet);
  const saved = await getPurchases();
  expect(saved[0].amountPaid).toBe(60);
  expect((await kvStore.get<any[]>('sms_local:sms:suppliers'))?.[0].totalDue).toBe(65);
  expect(await kvStore.get<any[]>('sms_local:sms:supplier_payments')).toHaveLength(2);
});
