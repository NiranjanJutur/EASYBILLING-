import { recordCustomerRepayment, getTransactions } from '../src/services/local/localDataCore';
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

const txn = { billNo: 'PAY_TEST', items: [], subtotal: 40, totalGST: 0, grandTotal: 40,
  paymentType: 'CASH' as const, customerId: 'customer', cashierId: 'repayment', timestamp: '2026-01-01T00:00:00Z', isReturn: false };

beforeEach(async () => {
  await kvStore.set('sms_local:sms:seeded', true);
  await kvStore.set('sms_local:sms:customers', [{ id: 'customer', name: 'Test', totalOutstanding: 100 }]);
  await kvStore.set('sms_local:sms:transactions', []);
});

it.each(['customers', 'transactions'])('recovers a repayment after a failed %s write', async name => {
  const realSet = jest.mocked(kvStore.set).getMockImplementation()!;
  let failOnce = true;
  jest.mocked(kvStore.set).mockImplementation(async (key, value) => {
    if (key === `sms_local:sms:${name}` && failOnce) { failOnce = false; throw new Error('injected failure'); }
    return realSet(key, value);
  });
  await expect(recordCustomerRepayment(txn)).rejects.toThrow('recovery is pending');
  jest.mocked(kvStore.set).mockImplementation(realSet);
  expect(await getTransactions()).toHaveLength(1);
  expect((await kvStore.get<any[]>('sms_local:sms:customers'))?.[0].totalOutstanding).toBe(60);
});

it('rejects an overpayment without changing balance or history', async () => {
  await expect(recordCustomerRepayment({ ...txn, grandTotal: 101 })).rejects.toThrow('exceeds');
  expect(await getTransactions()).toHaveLength(0);
  expect((await kvStore.get<any[]>('sms_local:sms:customers'))?.[0].totalOutstanding).toBe(100);
});
