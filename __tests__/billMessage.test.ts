import { buildBillMessage } from '../src/services/whatsapp/billMessage';

it('preserves a historic tax-exclusive bill instead of recalculating its total', () => {
  const message = buildBillMessage({
    billNo: 'OLD-1', customerName: 'Test', paymentType: 'CASH',
    items: [{ name: 'Item', qty: 1, unit: 'pcs', price: 100, gst: 5, total: 105 }],
    subtotal: 100, totalGST: 5, grandTotal: 105,
  });
  expect(message).toContain('Total: ₹105.00');
  expect(message).toContain('values shown as saved');
});

it('shares the registered seller and uses only its configured UPI address', () => {
  const bill = {
    billNo: 'TEST-1', customerName: 'Test', paymentType: 'UPI',
    items: [{ name: 'Rice', qty: 1, unit: 'kg', price: 100, gst: 0, total: 100 }],
    subtotal: 100, totalGST: 0, grandTotal: 100,
    storeInfo: { name: 'Test Grocery', gstin: '', phone: '', email: '', address: 'Dummy Road' },
  };
  expect(buildBillMessage(bill)).toContain('TEST GROCERY');
  expect(buildBillMessage(bill)).not.toContain('upi://');
  expect(buildBillMessage({ ...bill, storeInfo: { ...bill.storeInfo, upiId: 'test@upi' } })).toContain('pa=test%40upi');
});
