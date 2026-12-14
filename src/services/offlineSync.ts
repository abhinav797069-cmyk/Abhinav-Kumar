import type {
  AttendanceRecord,
  CashReconciliationRecord,
  ExpenseRecord,
  FuelDeliveryRecord,
  FuelManagerDatabase,
  FuelSaleRecord,
  OfflineMutation,
  UserAccount,
} from '../domain/types';
import { calculateCashReconciliation, calculateFuelSale, roundCurrency, roundLitres } from '../domain/calculations';

const STORAGE_KEYS = {
  TOKEN: 'mpfm_auth_token_v1',
  USER: 'mpfm_auth_user_v1',
  DB: 'mpfm_cached_db_v1',
  QUEUE: 'mpfm_offline_queue_v1',
  SIM_OFFLINE: 'mpfm_sim_offline_v1',
  LANG: 'mpfm_lang_v1',
  THEME: 'mpfm_theme_v1',
};

export function loadSavedAuth(): { token: string | null; user: UserAccount | null } {
  try {
    const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
    const rawUser = localStorage.getItem(STORAGE_KEYS.USER);
    return { token, user: rawUser ? (JSON.parse(rawUser) as UserAccount) : null };
  } catch {
    return { token: null, user: null };
  }
}

export function saveAuth(token: string | null, user: UserAccount | null): void {
  if (token && user) {
    localStorage.setItem(STORAGE_KEYS.TOKEN, token);
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
  } else {
    localStorage.removeItem(STORAGE_KEYS.TOKEN);
    localStorage.removeItem(STORAGE_KEYS.USER);
  }
}

export function loadCachedDb(): FuelManagerDatabase | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DB);
    return raw ? (JSON.parse(raw) as FuelManagerDatabase) : null;
  } catch {
    return null;
  }
}

export function saveCachedDb(db: FuelManagerDatabase): void {
  try {
    localStorage.setItem(STORAGE_KEYS.DB, JSON.stringify(db));
  } catch {
    // ignore storage quota overflow
  }
}

export function loadOfflineQueue(): OfflineMutation[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.QUEUE);
    return raw ? (JSON.parse(raw) as OfflineMutation[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(queue: OfflineMutation[]): void {
  localStorage.setItem(STORAGE_KEYS.QUEUE, JSON.stringify(queue));
}

export function loadPreferences(): {
  lang: 'en' | 'hi';
  theme: 'light' | 'dark';
  simOffline: boolean;
} {
  const lang = localStorage.getItem(STORAGE_KEYS.LANG) === 'hi' ? 'hi' : 'en';
  const theme = localStorage.getItem(STORAGE_KEYS.THEME) === 'dark' ? 'dark' : 'light';
  const simOffline = localStorage.getItem(STORAGE_KEYS.SIM_OFFLINE) === '1';
  return { lang, theme, simOffline };
}

export function savePreferences(prefs: {
  lang?: 'en' | 'hi';
  theme?: 'light' | 'dark';
  simOffline?: boolean;
}): void {
  if (prefs.lang) localStorage.setItem(STORAGE_KEYS.LANG, prefs.lang);
  if (prefs.theme) localStorage.setItem(STORAGE_KEYS.THEME, prefs.theme);
  if (prefs.simOffline !== undefined) {
    localStorage.setItem(STORAGE_KEYS.SIM_OFFLINE, prefs.simOffline ? '1' : '0');
  }
}

export function applyOptimisticMutation(
  db: FuelManagerDatabase,
  mutation: OfflineMutation,
  user: UserAccount
): FuelManagerDatabase {
  const next = structuredClone(db);
  const p = mutation.payload as Record<string, unknown>;
  const nowIso = new Date().toISOString();

  if (mutation.entityType === 'SALE') {
    const opening = Number(p.openingMeter);
    const closing = Number(p.closingMeter);
    const price = Number(p.pricePerLitre);
    const calc = calculateFuelSale(opening, closing, price);
    if (calc.valid) {
      const sale: FuelSaleRecord = {
        id: `local-${mutation.clientMutationId}`,
        clientMutationId: mutation.clientMutationId,
        timestamp: String(p.timestamp || nowIso),
        businessDate: String(p.businessDate || nowIso.slice(0, 10)),
        fuelType: p.fuelType as FuelSaleRecord['fuelType'],
        nozzleId: String(p.nozzleId),
        nozzleLabel: String(p.nozzleLabel || 'Nozzle'),
        openingMeter: opening,
        closingMeter: closing,
        quantityLitres: calc.quantitySold,
        pricePerLitre: price,
        totalAmount: calc.totalAmount,
        paymentMethod: p.paymentMethod as FuelSaleRecord['paymentMethod'],
        operatorId: user.employeeId || user.id,
        operatorName: String(p.operatorName || user.name),
        shift: (p.shift as FuelSaleRecord['shift']) || 'MORNING',
        approvalStatus: 'PENDING',
        editHistory: [],
        syncState: 'PENDING_SYNC',
        updatedAt: nowIso,
      };
      next.sales.unshift(sale);
    }
  } else if (mutation.entityType === 'EXPENSE') {
    const amount = roundCurrency(Number(p.amount));
    const limit = next.settings.managerExpenseApprovalLimit || 5000;
    const exp: ExpenseRecord = {
      id: `local-${mutation.clientMutationId}`,
      clientMutationId: mutation.clientMutationId,
      date: String(p.date || nowIso.slice(0, 10)),
      category: p.category as ExpenseRecord['category'],
      amount,
      description: String(p.description || ''),
      paymentMethod: p.paymentMethod as ExpenseRecord['paymentMethod'],
      receiptPhotoUrl: p.receiptPhotoUrl ? String(p.receiptPhotoUrl) : undefined,
      submittedBy: user.name,
      approvalStatus: 'PENDING',
      approvalLevelRequired: amount > limit ? 'OWNER' : 'MANAGER',
      syncState: 'PENDING_SYNC',
      updatedAt: nowIso,
    };
    next.expenses.unshift(exp);
  } else if (mutation.entityType === 'ATTENDANCE') {
    const att: AttendanceRecord = {
      id: `local-${mutation.clientMutationId}`,
      employeeId: String(p.employeeId || user.employeeId || user.id),
      employeeName: String(p.employeeName || user.name),
      date: String(p.date || nowIso.slice(0, 10)),
      shift: (p.shift as AttendanceRecord['shift']) || 'MORNING',
      checkInTime: String(p.checkInTime || nowIso.slice(11, 16)),
      checkOutTime: p.checkOutTime ? String(p.checkOutTime) : undefined,
      status: (p.status as AttendanceRecord['status']) || 'PRESENT',
      markedBy: user.name,
      correctionNote: p.correctionNote ? String(p.correctionNote) : undefined,
      syncState: 'PENDING_SYNC',
      updatedAt: nowIso,
    };
    next.attendance.unshift(att);
  } else if (mutation.entityType === 'DELIVERY') {
    const tank = next.tanks.find((t) => t.id === p.tankId);
    if (tank) {
      const qty = roundLitres(Number(p.quantityLitres));
      const rate = roundCurrency(Number(p.purchaseRatePerLitre));
      const del: FuelDeliveryRecord = {
        id: `local-${mutation.clientMutationId}`,
        timestamp: nowIso,
        tankId: tank.id,
        fuelType: tank.fuelType,
        invoiceNumber: String(p.invoiceNumber || ''),
        supplierName: String(p.supplierName || ''),
        quantityLitres: qty,
        purchaseRatePerLitre: rate,
        totalCost: roundCurrency(qty * rate),
        recordedBy: user.name,
        syncState: 'PENDING_SYNC',
      };
      next.deliveries.unshift(del);
      tank.estimatedStockLitres = roundLitres(tank.estimatedStockLitres + qty);
    }
  } else if (mutation.entityType === 'PHYSICAL_DIP') {
    const tank = next.tanks.find((t) => t.id === p.tankId);
    if (tank) {
      tank.physicalMeasuredLitres = roundLitres(Number(p.physicalMeasuredLitres));
      tank.physicalMeasuredAt = nowIso;
      tank.physicalMeasuredBy = user.name;
    }
  } else if (mutation.entityType === 'RECONCILIATION') {
    const expectedCash = roundCurrency(Number(p.expectedCash));
    const actualCash = roundCurrency(Number(p.actualCash));
    const calc = calculateCashReconciliation(expectedCash, actualCash);
    const rec: CashReconciliationRecord = {
      id: `local-${mutation.clientMutationId}`,
      date: String(p.date || nowIso.slice(0, 10)),
      shift: (p.shift as CashReconciliationRecord['shift']) || 'ALL_DAY',
      expectedCash,
      actualCash,
      variance: calc.variance,
      upiTotal: roundCurrency(Number(p.upiTotal || 0)),
      debitCardTotal: roundCurrency(Number(p.debitCardTotal || 0)),
      creditCardTotal: roundCurrency(Number(p.creditCardTotal || 0)),
      submittedBy: user.name,
      approvalStatus: 'PENDING',
      note: p.note ? String(p.note) : undefined,
      createdAt: nowIso,
      syncState: 'PENDING_SYNC',
    };
    next.reconciliations.unshift(rec);
  }

  return next;
}
