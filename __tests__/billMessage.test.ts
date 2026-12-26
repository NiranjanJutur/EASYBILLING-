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
