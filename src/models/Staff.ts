export type StaffRole = 'OWNER' | 'CASHIER' | 'STOCK_MANAGER' | 'ACCOUNTANT';

export const isStaffPin = (pin: string) => /^[0-9]{4}$/.test(pin);

/** Used only to retire PINs shipped by older versions. */
export const RETIRED_DEFAULT_PINS = ['1990', '2001', '1985', '1995'];
export const isLegacyDefaultPin = (pin: string) => RETIRED_DEFAULT_PINS.includes(pin);

/** The person currently logged in on this device. */
export interface StaffSession {
  id: string;
  name: string;
  role: StaffRole;
  storeId: string;
  loginAt: number;
  /** True only for the developer shortcut in debug builds. */
  dev?: boolean;
}

export const ROLE_LABELS: Record<StaffRole, string> = {
  OWNER: 'Owner',
  CASHIER: 'Cashier',
  STOCK_MANAGER: 'Stock Manager',
  ACCOUNTANT: 'Accountant / CA',
};

/** Roles that may record purchases and pay suppliers. */
export const PURCHASE_ROLES: StaffRole[] = ['OWNER', 'STOCK_MANAGER'];
