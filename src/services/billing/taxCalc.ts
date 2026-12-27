/**
 * taxCalc.ts — Single source of truth for GST arithmetic.
 *
 * Rules implemented:
 *  1. Discount is applied BEFORE tax (GST is on taxable value).
 *  2. Items are grouped by GST rate → one CGST+SGST (or IGST) row per slab.
 *  3. IGST is used when the first two digits of customer GSTIN ≠ store GSTIN.
 *  4. Round-off is the difference between the mathematical total and the
 *     nearest rupee (or paisa, configurable).
 *  5. Amount-in-words follows Indian numbering (lakhs, crores).
 *
 * This module has zero React / RN imports — it is safe to test with plain Jest.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TaxLineItem {
  productId: string;
  name: string;
  qty: number;
  unit: string;
  /** Rate per unit BEFORE any line-level discount */
  price: number;
  /** GST rate % — must be one of 0 | 5 | 12 | 18 | 28 */
  gst: number;
  /** HSN/SAC code — optional, printed on invoice */
  hsn?: string;
}

export interface TaxSlabRow {
  rate: number;        // e.g. 18
  taxableValue: number;
  cgst: number;        // 0 when isIgst === true
  sgst: number;        // 0 when isIgst === true
  igst: number;        // 0 when isIgst === false
}

export interface ComputedLineItem {
  productId: string;
  name: string;
  qty: number;
  unit: string;
  price: number;
  gst: number;
  hsn: string;
  taxableAmount: number; // price * qty * proportionalDiscountFactor
  gstAmount: number;     // taxableAmount * gst / 100
  total: number;         // taxableAmount + gstAmount
}

export interface TaxBreakdown {
  /** Per-line detail with discount already applied */
  lines: ComputedLineItem[];
  /** Per-GST-rate summary rows */
  slabs: TaxSlabRow[];
  subtotalBeforeDiscount: number;
  discountAmount: number;
  taxableValue: number;    // subtotal after discount
  totalCGST: number;
  totalSGST: number;
  totalIGST: number;
  totalTax: number;
  grandTotalExact: number; // before round-off
  roundOff: number;        // ± difference to nearest rupee
  grandTotal: number;      // rounded
  isIgst: boolean;
  amountInWords: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const r2 = (n: number) => Math.round(n * 100) / 100;
// Offset tiny binary floating-point error at exact half-rupee boundaries.
const r0 = (n: number) => Math.round(n + Number.EPSILON * Math.max(1, Math.abs(n)) * 4);

export function inclusiveLineAmounts(price: number, qty: number, gst: number, discountFactor = 1) {
  const total = price * qty * discountFactor;
  const taxableAmount = total / (1 + gst / 100);
  return { total, taxableAmount, gstAmount: total - taxableAmount };
}

/** Extract the 2-digit state code from a 15-char GSTIN */
export const gstinStateCode = (gstin: string | null | undefined): string =>
  (gstin ?? '').replace(/\s/g, '').slice(0, 2).toUpperCase();

/**
 * Returns true when customer and store GSTINs belong to different states,
 * which requires IGST instead of CGST+SGST.
 */
export const isInterState = (
  storeGstin: string | null | undefined,
  customerGstin: string | null | undefined,
): boolean => {
  const sc = gstinStateCode(storeGstin);
  const cc = gstinStateCode(customerGstin);
  if (!sc || !cc) return false; // cannot determine → default intra-state
  return sc !== cc;
};

// ─── Amount in Words (Indian numbering) ──────────────────────────────────────

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function belowHundred(n: number): string {
  if (n < 20) return ONES[n];
  return (TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '')).trim();
}

function belowThousand(n: number): string {
  if (n < 100) return belowHundred(n);
  return `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ' ' + belowHundred(n % 100) : ''}`;
}

export function amountInWords(amount: number): string {
  const rupees = Math.floor(amount);
  const paise = Math.round((amount - rupees) * 100);

  if (rupees === 0 && paise === 0) return 'Zero Rupees Only';

  const parts: string[] = [];
  let n = rupees;

  const crore = Math.floor(n / 10_000_000); n %= 10_000_000;
  const lakh  = Math.floor(n / 100_000);    n %= 100_000;
  const thou  = Math.floor(n / 1_000);      n %= 1_000;
  const rest  = n;

  if (crore) parts.push(`${belowThousand(crore)} Crore`);
  if (lakh)  parts.push(`${belowHundred(lakh)} Lakh`);
  if (thou)  parts.push(`${belowThousand(thou)} Thousand`);
  if (rest)  parts.push(belowThousand(rest));

  let result = parts.join(' ') + ' Rupees';
  if (paise) result += ` and ${belowHundred(paise)} Paise`;
  return result + ' Only';
}

// ─── Core Calculation ─────────────────────────────────────────────────────────

export interface TaxCalcOptions {
  /** Flat rupee discount applied proportionally across all items */
  discountRupees?: number;
  /** Percentage discount (0–100) — ignored if discountRupees is provided */
  discountPercent?: number;
  /** Store GSTIN — used to determine IGST vs CGST/SGST */
  storeGstin?: string;
  /** Customer GSTIN — used to determine IGST vs CGST/SGST */
  customerGstin?: string;
}

/** Do not charge a customer when the invoice and checkout totals differ. */
export function invoiceMatchesCharge(invoiceTotal: number, chargeTotal: number): boolean {
  return Number.isFinite(invoiceTotal) && Number.isFinite(chargeTotal) && Math.abs(invoiceTotal - chargeTotal) < 0.001;
}

export function validateSplitPayment(total: number, split: { cash: number; upi: number; card: number; udhaar: number }): void {
  const amounts = [split.cash, split.upi, split.card, split.udhaar];
  if (amounts.some(amount => !Number.isFinite(amount) || amount < 0)) throw new Error('Payment amounts must be non-negative');
  if (Math.abs(r2(amounts.reduce((sum, value) => sum + value, 0)) - total) > 0.001) throw new Error('Split amounts must equal the bill total');
}

/** Unversioned queued bills were created with the previous tax-exclusive formula. */
export function queuedSaleCalculationVersion(payload: { calculation?: string }): 'legacy' | 'mrp' {
  return payload.calculation === 'mrp' ? 'mrp' : 'legacy';
}

export function computeTax(
  items: TaxLineItem[],
  opts: TaxCalcOptions = {},
): TaxBreakdown {
  if (!items.length) {
    return {
      lines: [], slabs: [],
      subtotalBeforeDiscount: 0, discountAmount: 0, taxableValue: 0,
      totalCGST: 0, totalSGST: 0, totalIGST: 0, totalTax: 0,
      grandTotalExact: 0, roundOff: 0, grandTotal: 0,
      isIgst: false, amountInWords: 'Zero Rupees Only',
    };
  }

  for (const item of items) {
    if (!Number.isFinite(item.qty) || item.qty <= 0) throw new Error('Quantity must be more than 0');
    if (Math.abs(item.qty * 1000 - Math.round(item.qty * 1000)) > 0.0000001) throw new Error('Quantity supports up to 3 decimal places');
    if (!Number.isFinite(item.price) || item.price < 0) throw new Error('Price cannot be negative');
    if (!Number.isFinite(item.gst) || ![0, 3, 5, 12, 18, 28].includes(item.gst)) throw new Error('Invalid GST rate');
  }
  // Prices include GST; calculate the gross amount before discounts.
  const subtotalBeforeDiscount = items.reduce((s, i) => s + i.price * i.qty, 0);

  // 2. Discount amount
  let discountAmount = 0;
  if (opts.discountRupees && opts.discountRupees > 0) {
    discountAmount = Math.min(subtotalBeforeDiscount, opts.discountRupees);
  } else if (opts.discountPercent && opts.discountPercent > 0) {
    discountAmount = subtotalBeforeDiscount * Math.min(opts.discountPercent, 100) / 100;
  }

  // 3. Proportional discount factor (applied per line)
  const discountFactor = subtotalBeforeDiscount > 0
    ? (subtotalBeforeDiscount - discountAmount) / subtotalBeforeDiscount
    : 1;

  // 4. IGST determination
  const igstMode = isInterState(opts.storeGstin, opts.customerGstin);

  // 5. Compute per-line values (discount applied before tax)
  const lines: ComputedLineItem[] = items.map(item => {
    const { total, taxableAmount, gstAmount } = inclusiveLineAmounts(item.price, item.qty, item.gst, discountFactor);
    return {
      productId: item.productId,
      name: item.name,
      qty: item.qty,
      unit: item.unit,
      price: item.price,
      gst: item.gst,
      hsn: item.hsn ?? '',
      taxableAmount,
      gstAmount,
      total,
    };
  });

  // 6. Group lines by GST rate → slab rows
  const slabMap = new Map<number, { taxable: number; tax: number }>();
  for (const line of lines) {
    const existing = slabMap.get(line.gst) ?? { taxable: 0, tax: 0 };
    slabMap.set(line.gst, {
      taxable: existing.taxable + line.taxableAmount,
      tax:     existing.tax + line.gstAmount,
    });
  }

  const slabs: TaxSlabRow[] = [...slabMap.entries()]
    .sort(([a], [b]) => a - b)
    .map(([rate, { taxable, tax }]) => {
      const cgst = igstMode ? 0 : tax / 2;
      const sgst = igstMode ? 0 : tax / 2;
      return {
        rate,
        taxableValue: taxable,
        cgst,
        sgst,
        igst: igstMode ? tax : 0,
      };
    });

  // 7. Totals
  const taxableValue = lines.reduce((s, l) => s + l.taxableAmount, 0);
  const totalTax     = lines.reduce((s, l) => s + l.gstAmount, 0);
  const totalCGST    = igstMode ? 0 : totalTax / 2;
  const totalSGST    = igstMode ? 0 : totalTax / 2;
  const totalIGST    = igstMode ? totalTax : 0;

  const grandTotalExact = subtotalBeforeDiscount - discountAmount;
  const grandTotal      = r0(grandTotalExact);
  const roundOff        = grandTotal - grandTotalExact;

  return {
    lines,
    slabs,
    subtotalBeforeDiscount,
    discountAmount,
    taxableValue,
    totalCGST,
    totalSGST,
    totalIGST,
    totalTax,
    grandTotalExact,
    roundOff,
    grandTotal,
    isIgst: igstMode,
    amountInWords: amountInWords(grandTotal),
  };
}
