import type {
  ExpenseRecord,
  FuelCode,
  FuelSaleRecord,
  FuelTypeConfig,
  PaymentMethod,
  PermissionKey,
  RoleId,
  ShiftCode,
  TankRecord,
} from './types';

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundLitres(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export function formatINR(amount: number): string {
  const safe = roundCurrency(amount);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatLitres(litres: number): string {
  const safe = roundLitres(litres);
  return `${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe)} L`;
}

export function formatIndianDate(isoOrDate: string): string {
  if (!isoOrDate) return '—';
  const d = new Date(isoOrDate.length === 10 ? `${isoOrDate}T00:00:00` : isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function formatIndianDateTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export interface SaleCalculationResult {
  valid: boolean;
  error?: string;
  quantitySold: number;
  totalAmount: number;
}

export function calculateFuelSale(
  openingMeter: number,
  closingMeter: number,
  pricePerLitre: number
): SaleCalculationResult {
  if (!Number.isFinite(openingMeter) || !Number.isFinite(closingMeter) || !Number.isFinite(pricePerLitre)) {
    return { valid: false, error: 'Invalid numeric values', quantitySold: 0, totalAmount: 0 };
  }
  if (openingMeter < 0 || closingMeter < 0 || pricePerLitre <= 0) {
    return { valid: false, error: 'Readings must be non-negative and price must be positive', quantitySold: 0, totalAmount: 0 };
  }
  if (closingMeter < openingMeter) {
    return { valid: false, error: 'Closing meter cannot be less than opening meter', quantitySold: 0, totalAmount: 0 };
  }
  const quantitySold = roundLitres(closingMeter - openingMeter);
  const totalAmount = roundCurrency(quantitySold * pricePerLitre);
  return { valid: true, quantitySold, totalAmount };
}

/**
 * Determines active shift and business date, handling Night Shift (22:00 - 06:00)
 * crossing midnight accurately.
 * Example: 2026-12-15 01:30 AM belongs to NIGHT shift of business date 2026-12-14.
 */
export function resolveShiftAndBusinessDate(dateObj: Date): {
  shift: ShiftCode;
  businessDate: string;
} {
  const hours = dateObj.getHours();
  const pad = (n: number) => String(n).padStart(2, '0');
  const toYMD = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  if (hours >= 6 && hours < 14) {
    return { shift: 'MORNING', businessDate: toYMD(dateObj) };
  }
  if (hours >= 14 && hours < 22) {
    return { shift: 'EVENING', businessDate: toYMD(dateObj) };
  }
  if (hours >= 22) {
    return { shift: 'NIGHT', businessDate: toYMD(dateObj) };
  }
  // 00:00 to 05:59 belongs to the previous day's NIGHT shift
  const prev = new Date(dateObj);
  prev.setDate(prev.getDate() - 1);
  return { shift: 'NIGHT', businessDate: toYMD(prev) };
}

export function calculateCashReconciliation(expectedCash: number, actualCash: number): {
  variance: number;
  status: 'MATCHED' | 'EXCESS' | 'SHORTAGE';
} {
  const variance = roundCurrency(actualCash - expectedCash);
  if (Math.abs(variance) < 0.01) {
    return { variance: 0, status: 'MATCHED' };
  }
  return {
    variance,
    status: variance > 0 ? 'EXCESS' : 'SHORTAGE',
  };
}

export interface ProfitAndLossSummary {
  totalSalesRevenue: number;
  fuelPurchaseCost: number;
  operatingExpenses: number;
  otherConfiguredCosts: number;
  estimatedGrossProfit: number;
  netProfitLoss: number;
  totalLitresSold: number;
}

export function calculateProfitAndLoss(
  sales: FuelSaleRecord[],
  fuelTypes: FuelTypeConfig[],
  expenses: ExpenseRecord[],
  otherConfiguredCosts = 0
): ProfitAndLossSummary {
  const approvedSales = sales.filter((s) => s.approvalStatus !== 'REJECTED');
  const approvedExpenses = expenses.filter((e) => e.approvalStatus === 'APPROVED');

  const rateMap = new Map<FuelCode, number>();
  for (const ft of fuelTypes) {
    rateMap.set(ft.code, ft.purchaseCostPerLitre);
  }

  let totalSalesRevenue = 0;
  let fuelPurchaseCost = 0;
  let totalLitresSold = 0;

  for (const s of approvedSales) {
    totalSalesRevenue = roundCurrency(totalSalesRevenue + s.totalAmount);
    totalLitresSold = roundLitres(totalLitresSold + s.quantityLitres);
    const costPerLitre = rateMap.get(s.fuelType) ?? 0;
    fuelPurchaseCost = roundCurrency(fuelPurchaseCost + s.quantityLitres * costPerLitre);
  }

  const operatingExpenses = roundCurrency(
    approvedExpenses.reduce((acc, e) => acc + e.amount, 0)
  );
  const configuredCosts = roundCurrency(otherConfiguredCosts);
  const estimatedGrossProfit = roundCurrency(totalSalesRevenue - fuelPurchaseCost);
  const netProfitLoss = roundCurrency(estimatedGrossProfit - operatingExpenses - configuredCosts);

  return {
    totalSalesRevenue,
    fuelPurchaseCost,
    operatingExpenses,
    otherConfiguredCosts: configuredCosts,
    estimatedGrossProfit,
    netProfitLoss,
    totalLitresSold,
  };
}

export function calculateTankVariance(tank: TankRecord): number | null {
  if (tank.physicalMeasuredLitres === null || tank.physicalMeasuredLitres === undefined) {
    return null;
  }
  return roundLitres(tank.physicalMeasuredLitres - tank.estimatedStockLitres);
}

export function isTankLowStock(tank: TankRecord): boolean {
  if (tank.lowStockThresholdLitres <= 0) return false;
  return tank.estimatedStockLitres <= tank.lowStockThresholdLitres;
}

export function aggregatePaymentsByMethod(sales: FuelSaleRecord[]): Record<PaymentMethod, number> {
  const totals: Record<PaymentMethod, number> = {
    CASH: 0,
    UPI: 0,
    DEBIT_CARD: 0,
    CREDIT_CARD: 0,
  };
  for (const s of sales) {
    if (s.approvalStatus === 'REJECTED') continue;
    totals[s.paymentMethod] = roundCurrency(totals[s.paymentMethod] + s.totalAmount);
  }
  return totals;
}

export function calculateEmployeeSalary(
  payType: 'MONTHLY' | 'DAILY',
  monthlySalary: number,
  dailyWage: number,
  daysWorked: number,
  daysInMonth: number,
  advanceToDeduct: number
): { grossPay: number; netPayable: number } {
  const safeDays = Math.max(0, daysWorked);
  const grossPay =
    payType === 'MONTHLY'
      ? roundCurrency((monthlySalary / Math.max(1, daysInMonth)) * safeDays)
      : roundCurrency(dailyWage * safeDays);
  const deduction = Math.min(grossPay, Math.max(0, advanceToDeduct));
  const netPayable = roundCurrency(grossPay - deduction);
  return { grossPay, netPayable };
}

export const ROLE_PERMISSIONS_MAP: Record<RoleId, PermissionKey[]> = {
  OWNER: [
    'VIEW_OWNER_DASHBOARD',
    'VIEW_MANAGER_DASHBOARD',
    'MANAGE_SALES',
    'APPROVE_SALES',
    'MANAGE_STOCK',
    'CONFIGURE_TANKS',
    'MANAGE_EMPLOYEES',
    'MANAGE_ATTENDANCE',
    'SELF_ATTENDANCE',
    'MANAGE_SHIFTS',
    'MANAGE_PAYMENTS',
    'APPROVE_RECONCILIATION',
    'SUBMIT_EXPENSE',
    'APPROVE_EXPENSE_MANAGER',
    'APPROVE_EXPENSE_OWNER',
    'MANAGE_MACHINES',
    'VIEW_PROFIT_LOSS',
    'SUBMIT_DAILY_CLOSING',
    'GENERATE_REPORTS',
    'MANAGE_CUSTOMERS_INTERNAL',
    'MANAGE_SETTINGS',
    'MANAGE_MANAGER_PHOTO',
    'MANAGE_BACKUPS',
    'VIEW_AUDIT_LOGS',
  ],
  MANAGER: [
    'VIEW_MANAGER_DASHBOARD',
    'MANAGE_SALES',
    'APPROVE_SALES',
    'MANAGE_STOCK',
    'MANAGE_EMPLOYEES',
    'MANAGE_ATTENDANCE',
    'SELF_ATTENDANCE',
    'MANAGE_SHIFTS',
    'MANAGE_PAYMENTS',
    'APPROVE_RECONCILIATION',
    'SUBMIT_EXPENSE',
    'APPROVE_EXPENSE_MANAGER',
    'MANAGE_MACHINES',
    'SUBMIT_DAILY_CLOSING',
    'GENERATE_REPORTS',
    'MANAGE_CUSTOMERS_INTERNAL',
  ],
  SUPERVISOR: [
    'MANAGE_SALES',
    'MANAGE_STOCK',
    'MANAGE_ATTENDANCE',
    'SELF_ATTENDANCE',
    'MANAGE_SHIFTS',
    'MANAGE_PAYMENTS',
    'SUBMIT_EXPENSE',
    'MANAGE_MACHINES',
  ],
  OPERATOR: [
    'MANAGE_SALES',
    'MANAGE_PAYMENTS',
    'SELF_ATTENDANCE',
  ],
  ACCOUNTANT: [
    'MANAGE_PAYMENTS',
    'SUBMIT_EXPENSE',
    'VIEW_PROFIT_LOSS',
    'GENERATE_REPORTS',
    'SELF_ATTENDANCE',
  ],
  OTHER_STAFF: ['SELF_ATTENDANCE'],
  CUSTOMER: ['CUSTOMER_PORTAL'],
};

export function hasPermission(role: RoleId, perm: PermissionKey): boolean {
  return ROLE_PERMISSIONS_MAP[role]?.includes(perm) ?? false;
}
