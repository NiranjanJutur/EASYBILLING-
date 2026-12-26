/**
 * firestoreService.ts  (Data-access barrel)
 * ──────────────────────────────────────────
 * Central hub that every screen imports from.
 * Routes to the active backend based on DATA_MODE (.env):
 *   LOCAL    — on-device data, including purchases and PIN login (default)
 *   SUPABASE — optional cloud database with offline support
 */

import * as OfflineData from '../offline/offlineData';
import * as LocalService from '../local/localDataService';
import { ENV } from '../../config/env';
import { getCurrentStaff } from '../../context/SessionContext';
import { getActiveStoreId } from '../activeStoreId';
import { PURCHASE_ROLES } from '../../models/Staff';
import type { SaleInput, SaleResult, PurchaseFilter } from '../database/supabaseDataService';
import type { StaffRole } from '../../models/Staff';

// ─── Resolve active backend ──────────────────────────────────────────────────
export type DataMode = 'SUPABASE' | 'LOCAL';

export const DATA_MODE: DataMode =
  ENV.DATA_MODE === 'SUPABASE' ? 'SUPABASE' : 'LOCAL';

/** Local storage service used when cloud sync is disabled. */
const FallbackService = LocalService;
const backend = DATA_MODE === 'SUPABASE' ? OfflineData : LocalService;
const billingRoles: StaffRole[] = ['OWNER', 'CASHIER'];
const ownerOnly: StaffRole[] = ['OWNER'];

function requireRole(roles: StaffRole[]) {
  const staff = getCurrentStaff();
  if (!staff || staff.storeId !== getActiveStoreId() || !roles.includes(staff.role)) {
    throw new Error('Your role cannot perform this action for this store');
  }
  return staff;
}

function restricted<Args extends unknown[], Result>(roles: StaffRole[], action: (...args: Args) => Promise<Result>) {
  return async (...args: Args) => {
    requireRole(roles);
    return action(...args);
  };
}

const needsSupabase = (feature: string) => async (..._args: any[]): Promise<never> => {
  throw new Error(`${feature} needs the Supabase database (DATA_MODE=SUPABASE).`);
};

// ─── Products ────────────────────────────────────────────────────────────────
export const getProducts = DATA_MODE === 'SUPABASE' ? OfflineData.getProducts : FallbackService.getProducts;
export const getProduct  = DATA_MODE === 'SUPABASE'
  ? OfflineData.getProduct
  : (FallbackService as any).getProduct
    ?? (async (id: string) => {
      const all = await FallbackService.getProducts();
      return all.find((p: any) => p.id === id) ?? null;
    });
export const addProduct = restricted(PURCHASE_ROLES, backend.addProduct);
export const updateProduct = restricted(PURCHASE_ROLES, backend.updateProduct);
export const deleteProduct = restricted(PURCHASE_ROLES, backend.deleteProduct);

// ─── Stock ───────────────────────────────────────────────────────────────────
export const updateStock = async (productId: string, newStock: number): Promise<void> => {
  await updateProduct(productId, { currentStock: newStock } as any);
};
export const decrementStock = restricted(PURCHASE_ROLES, DATA_MODE === 'SUPABASE'
  ? OfflineData.decrementStock
  : ((FallbackService as any).decrementStock ?? (async (productId: string, qty: number) => {
    const all = await FallbackService.getProducts();
    const p = all.find((prod: any) => prod.id === productId);
    if (p) await FallbackService.updateProduct(productId, { currentStock: Math.max(0, (p as any).currentStock - qty) } as any);
  })));

// ─── Customers ───────────────────────────────────────────────────────────────
export const getCustomers          = DATA_MODE === 'SUPABASE' ? OfflineData.getCustomers          : FallbackService.getCustomers;
export const getCustomer           = DATA_MODE === 'SUPABASE' ? OfflineData.getCustomer           : FallbackService.getCustomer;
export const addCustomer = restricted(billingRoles, backend.addCustomer);
export const updateCustomer = restricted(billingRoles, backend.updateCustomer);
export const updateCustomerBalance = restricted(billingRoles, backend.updateCustomerBalance);
export const recordCustomerRepayment = restricted(billingRoles, backend.recordCustomerRepayment);

// ─── Transactions ────────────────────────────────────────────────────────────
export const addTransaction = restricted(billingRoles, backend.addTransaction);
export const updateTransaction = restricted(billingRoles, DATA_MODE === 'SUPABASE'
  ? OfflineData.updateTransaction : needsSupabase('Online invoice updates'));
export const getTransactions         = DATA_MODE === 'SUPABASE' ? OfflineData.getTransactions         : FallbackService.getTransactions;
export const getCustomerTransactions = DATA_MODE === 'SUPABASE' ? OfflineData.getCustomerTransactions : FallbackService.getCustomerTransactions;

// ─── Sale checkout ───────────────────────────────────────────────────────────
// Supabase: atomic cloud call or offline queue with provisional bill number.
// LOCAL: best-effort steps on the device.
export const createSale = async (input: SaleInput): Promise<SaleResult> => {
  const staff = requireRole(billingRoles);
  return backend.createSale({ ...input, cashierId: staff.id, cashierName: staff.name });
};

// Re-export types so screens don't need to know about the offline layer.
export type { SaleInput, SaleResult, PurchaseFilter };

// ─── Staff login ─────────────────────────────────────────────────────────────
export const staffLogin = backend.staffLogin;
export const setStaffPin = restricted(ownerOnly, backend.setStaffPin);
export const replaceDefaultOwnerPin = async (storeId: string, oldPin: string, newPin: string) => {
  const result = await backend.staffLogin(storeId, oldPin);
  if (!result.ok || result.role !== 'OWNER' || !result.requiresPinChange || storeId !== getActiveStoreId()) {
    throw new Error('Sign in again with the old owner PIN');
  }
  await backend.setStaffPin(oldPin, 'OWNER', newPin);
};

// ─── Suppliers & purchases ───────────────────────────────────────────────────
const S = DATA_MODE === 'SUPABASE';
const L = DATA_MODE === 'LOCAL';
export const getSuppliers          = S ? OfflineData.getSuppliers          : L ? LocalService.getSuppliers : async () => [];
export const getSupplier           = S ? OfflineData.getSupplier           : L ? LocalService.getSupplier : async (_id: string) => null;
export const addSupplier = restricted(PURCHASE_ROLES, backend.addSupplier);
export const updateSupplier = restricted(PURCHASE_ROLES, backend.updateSupplier);
export const archiveSupplier = restricted(PURCHASE_ROLES, backend.archiveSupplier);
export const getPurchases          = S ? OfflineData.getPurchases          : L ? LocalService.getPurchases : async (_f?: PurchaseFilter) => [];
export const getPurchase           = S ? OfflineData.getPurchase           : L ? LocalService.getPurchase : async (_id: string) => null;
export const createPurchase = async (input: Parameters<typeof backend.createPurchase>[0], _createdBy?: string) => {
  const staff = requireRole(PURCHASE_ROLES);
  return backend.createPurchase(input, staff.id);
};
export const deletePurchase = restricted(PURCHASE_ROLES, backend.deletePurchase);
export const getSupplierPayments   = S ? OfflineData.getSupplierPayments   : L ? LocalService.getSupplierPayments : async (_o: { supplierId?: string; purchaseId?: string; limit?: number }) => [];
export const recordSupplierPayment = restricted(PURCHASE_ROLES, backend.recordSupplierPayment);

// ─── Analytics (graceful fallback) ───────────────────────────────────────────
export const getDailySalesSummary = DATA_MODE === 'SUPABASE'
  ? OfflineData.getDailySalesSummary
  : DATA_MODE === 'LOCAL' ? LocalService.getDailySalesSummary : async (_date?: string) => ({
      total_transactions: 0, total_revenue: 0, total_gst: 0,
      cash_sales: 0, upi_sales: 0, card_sales: 0, udhaar_sales: 0,
      e_invoice_count: 0, permit_count: 0,
    });

export const getLowStockProducts = DATA_MODE === 'SUPABASE'
  ? OfflineData.getLowStockProducts
  : async () => {
      const all = await FallbackService.getProducts();
      return all.filter((p: any) => p.currentStock <= p.minThreshold);
    };
