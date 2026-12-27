import { isSale, salePaymentShare, Transaction } from '../src/models/Transaction';
import { generateTallyXML } from '../src/services/billing/TallyIntegrationService';

const sale: Transaction = {
  id: 'sale', billNo: 'TEST-1', cashierId: 'test', isReturn: false,
  timestamp: '2026-10-01T13:45:00.000Z', subtotal: 125.4, totalGST: 5.97, grandTotal: 125,
  paymentType: 'SPLIT', paymentSplit: { cash: 75, upi: 0, card: 0, udhaar: 50 },
  items: [{ productId: 'rice', name: 'Rice', qty: 1.254, unit: 'kg', gst: 5, gstAmount: 5.97, price: 100, total: 125.4 }],
};

it('keeps repayments in the customer ledger but exports only the sale and its settled total', () => {
  const repayment = { ...sale, billNo: 'PAY_TEST-2', grandTotal: 20 };
  const oldRepayment = { ...repayment, billNo: 'TEST-3', items: [{ ...sale.items[0], productId: 'PAYMENT' }] };
  expect([sale, repayment, oldRepayment].filter(isSale)).toEqual([sale]);
  expect(salePaymentShare(sale, 'cash')).toBe(75);
  expect(salePaymentShare(sale, 'udhaar')).toBe(50);
  const xml = generateTallyXML([sale, repayment, oldRepayment], 'Test & Co');
  expect(xml).toContain('Test &amp; Co');
  expect(xml).not.toContain('PAY_TEST-2');
  expect(xml).not.toContain('TEST-3');
  const amounts = Array.from(xml.matchAll(/<AMOUNT>(-?[\d.]+)<\/AMOUNT>/g), match => Math.round(Number(match[1]) * 100));
  expect(amounts).toEqual([12500, -11943, -597, 40]);
  expect(amounts.reduce((total, amount) => total + amount, 0)).toBe(0);
});
