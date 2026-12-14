import type {
  ExpenseCategory,
  FuelManagerDatabase,
  PaymentMethod,
  UserAccount,
} from './types.ts';
import {
  aggregatePaymentsByMethod,
  calculateProfitAndLoss,
  isTankLowStock,
  roundCurrency,
} from './calculations.ts';

export interface ScannedReceiptData {
  amount: number | null;
  category: ExpenseCategory;
  description: string;
  paymentMethod: PaymentMethod;
  date?: string;
}

const VALID_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'ELECTRICITY_BILL',
  'STAFF_SALARY',
  'MACHINE_REPAIR',
  'GENERATOR',
  'CLEANING',
  'OFFICE',
  'INTERNET_MOBILE',
  'MAINTENANCE',
  'WATER',
  'OTHER',
];

const VALID_PAYMENT_METHODS: PaymentMethod[] = [
  'CASH',
  'UPI',
  'DEBIT_CARD',
  'CREDIT_CARD',
];

export function parseDataUrlImage(dataUrl: string): { mimeType: string; base64Data: string } | null {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    String(dataUrl || '').trim()
  );
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const base64Data = match[2].replace(/\s+/g, '');
  if (!base64Data) return null;
  return { mimeType, base64Data };
}

export function normalizeScannedReceipt(raw: unknown): ScannedReceiptData {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawAmount = Number(obj.amount);
  const amount = Number.isFinite(rawAmount) && rawAmount > 0 ? roundCurrency(rawAmount) : null;

  const rawCategory = String(obj.category || 'OTHER').toUpperCase() as ExpenseCategory;
  const category: ExpenseCategory = VALID_EXPENSE_CATEGORIES.includes(rawCategory)
    ? rawCategory
    : 'OTHER';

  const rawMethod = String(obj.paymentMethod || 'CASH').toUpperCase() as PaymentMethod;
  const paymentMethod: PaymentMethod = VALID_PAYMENT_METHODS.includes(rawMethod)
    ? rawMethod
    : 'CASH';

  const description = String(obj.description || '').trim().slice(0, 200);
  const rawDate = typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date.trim())
    ? obj.date.trim()
    : undefined;

  return {
    amount,
    category,
    description,
    paymentMethod,
    date: rawDate,
  };
}

/**
 * Builds a strictly role-scoped snapshot from an already-redacted database
 * so the Gemini AI model only sees records permitted for the authenticated role.
 */
export function buildRoleScopedAiSummary(
  redactedDb: FuelManagerDatabase,
  user: UserAccount,
  referenceDateIso?: string
): Record<string, unknown> {
  const today = (referenceDateIso || new Date().toISOString()).slice(0, 10);
  const currentMonth = today.slice(0, 7);

  if (user.role === 'CUSTOMER') {
    const myReceipts = redactedDb.receipts.filter(
      (r) => r.customerId === user.id || r.customerMobile === user.mobile
    );
    const myComplaints = redactedDb.complaints.filter(
      (c) => c.customerId === user.id || c.customerMobile === user.mobile
    );
    return {
      role: 'CUSTOMER',
      businessName: redactedDb.settings.businessName,
      dealerNote: redactedDb.settings.dealerAuthorizationNote,
      address: redactedDb.settings.address,
      contactNumber: redactedDb.settings.contactNumber,
      fuelRates: redactedDb.fuelTypes.map((f) => ({
        fuel: f.nameEn,
        sellingPricePerLitreINR: f.sellingPricePerLitre,
      })),
      myReceipts: myReceipts.slice(0, 10).map((r) => ({
        receiptNumber: r.receiptNumber,
        timestamp: r.timestamp,
        fuelType: r.fuelType,
        quantityLitres: r.quantityLitres,
        totalAmountINR: r.totalAmount,
        paymentMethod: r.paymentMethod,
      })),
      myComplaints: myComplaints.slice(0, 10).map((c) => ({
        ticketNumber: c.ticketNumber,
        subject: c.subject,
        status: c.status,
        resolutionNote: c.resolutionNote || null,
      })),
    };
  }

  const todaySales = redactedDb.sales.filter(
    (s) => s.businessDate === today && s.approvalStatus !== 'REJECTED'
  );
  const monthSales = redactedDb.sales.filter(
    (s) => s.businessDate.startsWith(currentMonth) && s.approvalStatus !== 'REJECTED'
  );
  const paymentMixToday = aggregatePaymentsByMethod(todaySales);

  const canSeePnL = user.role === 'OWNER' || user.role === 'ACCOUNTANT';
  const canSeeSalaries =
    user.role === 'OWNER' || user.role === 'MANAGER' || user.role === 'ACCOUNTANT';

  const summary: Record<string, unknown> = {
    role: user.role,
    userName: user.name,
    today,
    businessName: redactedDb.settings.businessName,
    dealerNote: redactedDb.settings.dealerAuthorizationNote,
    managerName: redactedDb.settings.managerName,
    fuelRates: redactedDb.fuelTypes.map((f) => ({
      code: f.code,
      sellingPricePerLitreINR: f.sellingPricePerLitre,
      ...(canSeePnL ? { purchaseCostPerLitreINR: f.purchaseCostPerLitre } : {}),
    })),
    todaySalesSummary: {
      totalAmountINR: roundCurrency(todaySales.reduce((a, b) => a + b.totalAmount, 0)),
      totalLitres: Number(todaySales.reduce((a, b) => a + b.quantityLitres, 0).toFixed(2)),
      entryCount: todaySales.length,
      pendingApprovalCount: redactedDb.sales.filter((s) => s.approvalStatus === 'PENDING').length,
      paymentMixINR: paymentMixToday,
    },
    monthSalesSummary: {
      totalAmountINR: roundCurrency(monthSales.reduce((a, b) => a + b.totalAmount, 0)),
      totalLitres: Number(monthSales.reduce((a, b) => a + b.quantityLitres, 0).toFixed(2)),
      entryCount: monthSales.length,
    },
    tanks: redactedDb.tanks.map((t) => ({
      name: t.name,
      fuelType: t.fuelType,
      estimatedStockLitres: t.estimatedStockLitres,
      physicalMeasuredLitres: t.physicalMeasuredLitres,
      lowStockThresholdLitres: t.lowStockThresholdLitres,
      isLowStock: isTankLowStock(t),
    })),
    machines: redactedDb.machines.map((m) => ({
      code: m.code,
      name: m.name,
      status: m.status,
      maintenanceNotes: m.maintenanceNotes,
    })),
    attendanceTodayPresent: redactedDb.attendance.filter(
      (a) => a.date === today && a.status === 'PRESENT'
    ).length,
    activeEmployeesCount: redactedDb.employees.filter((e) => e.active).length,
    pendingExpensesCount: redactedDb.expenses.filter((e) => e.approvalStatus === 'PENDING').length,
    openComplaintsCount: redactedDb.complaints.filter(
      (c) => c.status !== 'RESOLVED' && c.status !== 'CLOSED'
    ).length,
    recentShiftHandovers: redactedDb.shiftHandovers.slice(0, 3).map((sh) => ({
      shiftDate: sh.shiftDate,
      shift: sh.shift,
      status: sh.status,
      totalSalesAmountINR: sh.totalSalesAmount,
      pendingIssues: sh.pendingIssues,
    })),
    recentDailyClosings: redactedDb.dailyClosings.slice(0, 3).map((dc) => ({
      date: dc.date,
      totalLitresSold: dc.totalLitresSold,
      status: dc.status,
      pendingIssues: dc.pendingIssues,
    })),
  };

  if (canSeePnL) {
    const todayApprovedExpenses = redactedDb.expenses.filter(
      (e) => e.date === today && e.approvalStatus === 'APPROVED'
    );
    summary.todayProfitAndLoss = calculateProfitAndLoss(
      todaySales,
      redactedDb.fuelTypes,
      todayApprovedExpenses,
      redactedDb.settings.otherConfiguredDailyCost
    );
    summary.expensesSummary = {
      approvedTotalINR: roundCurrency(
        redactedDb.expenses
          .filter((e) => e.approvalStatus === 'APPROVED')
          .reduce((a, b) => a + b.amount, 0)
      ),
      pendingExpenses: redactedDb.expenses
        .filter((e) => e.approvalStatus === 'PENDING')
        .slice(0, 5)
        .map((e) => ({
          category: e.category,
          amountINR: e.amount,
          description: e.description,
          approvalLevelRequired: e.approvalLevelRequired,
        })),
    };
  }

  if (canSeeSalaries) {
    summary.salariesSummary = {
      totalPaidINR: roundCurrency(redactedDb.salaries.reduce((a, b) => a + b.paidAmount, 0)),
      totalPendingINR: roundCurrency(redactedDb.salaries.reduce((a, b) => a + b.pendingAmount, 0)),
    };
  }

  return summary;
}
