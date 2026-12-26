import { getCurrentStaff } from '../../context/SessionContext';
import { ENV } from '../../config/env';
import { getActiveStoreId } from '../activeStoreId';
import { commitLocalBatch, readLocalBatch } from './atomicBatch';
import { seedDataIfNeeded } from './localDataCore';

const fields = {
  products: { strings: ['name', 'unit'], amounts: ['price', 'currentStock', 'gstPercent'] },
  customers: { strings: ['name', 'phone', 'type'], amounts: ['totalOutstanding', 'creditLimit'] },
  transactions: { strings: ['billNo', 'timestamp', 'paymentType'], amounts: ['subtotal', 'totalGST', 'grandTotal'] },
  suppliers: { strings: ['name', 'paymentTerms'], amounts: ['totalDue', 'creditDays'] },
  purchases: { strings: ['purchaseNo', 'supplierId', 'invoiceDate', 'paymentStatus'], amounts: ['subtotal', 'totalGst', 'grandTotal', 'amountPaid'] },
  supplier_payments: { strings: ['supplierId', 'paidAt', 'mode'], amounts: ['amount'] },
} as const;
type Table = keyof typeof fields;
const tables = Object.keys(fields) as Table[];
type Row = Record<string, unknown>;
type Backup = {
  format: 'easybilling-shop';
  version: 1;
  shop: string;
  exportedAt: string;
  tables: Record<Table, Row[]>;
};

function requireLocalOwner(storeId: string) {
  const staff = getCurrentStaff();
  if (ENV.DATA_MODE === 'SUPABASE') throw new Error('This backup is for shops using on-device storage');
  if (staff?.role !== 'OWNER' || staff.storeId !== storeId || getActiveStoreId() !== storeId) {
    throw new Error('Sign in as the owner of this store');
  }
}

const isObject = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const textFields = (row: Row, keys: readonly string[]) => keys.every(key => typeof row[key] === 'string');
const numberFields = (row: Row, keys: readonly string[]) => keys.every(key => finite(row[key]));
const dateKeys: Partial<Record<Table, string>> = { transactions: 'timestamp', purchases: 'invoiceDate', supplier_payments: 'paidAt' };

function validLines(table: Table, row: Row) {
  if (table !== 'transactions' && table !== 'purchases') return true;
  const moneyFields = table === 'transactions' ? ['price', 'gst', 'total'] : ['costPrice', 'gstPercent', 'gstAmount', 'total'];
  return Array.isArray(row.items) && row.items.every(item => isObject(item)
    && textFields(item, ['productId', 'name', 'unit'])
    && numberFields(item, [...moneyFields, 'qty']));
}

function validateRows(table: Table, rows: unknown): rows is Row[] {
  if (!Array.isArray(rows)) return false;
  const ids = new Set<string>();
  return rows.every(row => {
    if (!isObject(row) || typeof row.id !== 'string' || !row.id || ids.has(row.id)) return false;
    if (!textFields(row, fields[table].strings) || !numberFields(row, fields[table].amounts) || !validLines(table, row)) return false;
    const dateKey = dateKeys[table];
    if (dateKey && !Number.isFinite(Date.parse(String(row[dateKey])))) return false;
    ids.add(row.id);
    return true;
  });
}

function parseBackup(raw: string, shop: string): Backup {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error('Choose an EasyBilling JSON backup file'); }
  if (!isObject(parsed) || parsed.format !== 'easybilling-shop' || parsed.version !== 1 || !isObject(parsed.tables)
    || typeof parsed.exportedAt !== 'string' || !Number.isFinite(Date.parse(parsed.exportedAt))) {
    throw new Error('Unrecognized EasyBilling backup');
  }
  if (parsed.shop !== shop) throw new Error('Register and sign in to the store named in the backup');
  for (const table of tables) {
    if (!validateRows(table, parsed.tables[table])) throw new Error(`Invalid ${table.replace(/_/g, ' ')} in the backup`);
  }
  return parsed as Backup;
}

export function previewShopBackup(raw: string, shop: string) {
  const backup = parseBackup(raw, shop);
  return { exportedAt: backup.exportedAt, records: tables.reduce((sum, table) => sum + backup.tables[table].length, 0) };
}

export async function exportShopBackup(storeId: string, shop: string): Promise<string> {
  requireLocalOwner(storeId);
  await seedDataIfNeeded(storeId);
  const values = await readLocalBatch(storeId, tables.map(table => `sms_local:${storeId}:${table}`));
  requireLocalOwner(storeId);
  const backup: Backup = {
    format: 'easybilling-shop', version: 1, shop, exportedAt: new Date().toISOString(),
    tables: Object.fromEntries(tables.map((table, index) => [table, values[index] ?? []])) as Backup['tables'],
  };
  const raw = JSON.stringify(backup);
  parseBackup(raw, shop);
  return raw;
}

export async function restoreShopBackup(storeId: string, shop: string, raw: string): Promise<void> {
  requireLocalOwner(storeId);
  const backup = parseBackup(raw, shop);
  await seedDataIfNeeded(storeId);
  const keys = tables.map(table => `sms_local:${storeId}:${table}`);
  const current = await readLocalBatch(storeId, keys);
  if (current.some(value => value !== null && (!Array.isArray(value) || value.length > 0))) {
    throw new Error('Restore needs an empty store. Existing records are still in place.');
  }
  requireLocalOwner(storeId);
  await commitLocalBatch(storeId, tables.map((table, index) => ({
    key: keys[index], before: current[index], after: backup.tables[table],
  })));
}
