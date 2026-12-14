import React, { useState } from 'react';
import { AlertCircle, Banknote, Check, Loader2, Plus, Receipt, Sparkles, Wrench, X } from 'lucide-react';
import type { ScannedReceiptData } from '../../domain/aiContext';
import type {
  ExpenseCategory,
  FuelCode,
  FuelManagerDatabase,
  MachineRecord,
  PaymentMethod,
  ShiftCode,
  UserAccount,
} from '../../domain/types';
import {
  aggregatePaymentsByMethod,
  calculateCashReconciliation,
  calculateProfitAndLoss,
  formatINR,
  formatIndianDate,
  hasPermission,
} from '../../domain/calculations';
import { t, type Language } from '../../i18n/translations';

interface FinanceMachinesViewProps {
  lang: Language;
  user: UserAccount;
  db: FuelManagerDatabase;
  initialSubTab?: 'finance' | 'expenses' | 'machines';
  onSubmitReconciliation: (payload: {
    date: string;
    shift: ShiftCode | 'ALL_DAY';
    expectedCash: number;
    actualCash: number;
    upiTotal: number;
    debitCardTotal: number;
    creditCardTotal: number;
    note?: string;
  }) => Promise<void>;
  onApproveReconciliation: (id: string, status: 'APPROVED' | 'REJECTED') => Promise<void>;
  onSubmitExpense: (payload: {
    date: string;
    category: ExpenseCategory;
    amount: number;
    description: string;
    paymentMethod: PaymentMethod;
    receiptPhotoUrl?: string;
  }) => Promise<void>;
  onApproveExpense: (id: string, status: 'APPROVED' | 'REJECTED') => Promise<void>;
  onAddMachine: (payload: {
    code: string;
    name: string;
    nozzleNumber: string;
    fuelType: FuelCode;
    initialMeter: number;
  }) => Promise<void>;
  onUpdateMachine: (
    id: string,
    payload: { status: MachineRecord['status']; maintenanceNotes: string; addRepairCost?: number }
  ) => Promise<void>;
  onScanReceipt?: (imageDataUrl: string) => Promise<ScannedReceiptData>;
}

const EXPENSE_CATEGORIES: { value: ExpenseCategory; label: string }[] = [
  { value: 'ELECTRICITY_BILL', label: 'Electricity Bill' },
  { value: 'STAFF_SALARY', label: 'Staff Salary' },
  { value: 'MACHINE_REPAIR', label: 'Machine Repair' },
  { value: 'GENERATOR', label: 'Generator Expenses' },
  { value: 'CLEANING', label: 'Cleaning Expenses' },
  { value: 'OFFICE', label: 'Office Expenses' },
  { value: 'INTERNET_MOBILE', label: 'Internet / Mobile Recharge' },
  { value: 'MAINTENANCE', label: 'Maintenance Expenses' },
  { value: 'WATER', label: 'Water Expenses' },
  { value: 'OTHER', label: 'Other Expenses' },
];

export const FinanceMachinesView: React.FC<FinanceMachinesViewProps> = ({
  lang,
  user,
  db,
  initialSubTab = 'finance',
  onSubmitReconciliation,
  onApproveReconciliation,
  onSubmitExpense,
  onApproveExpense,
  onAddMachine,
  onUpdateMachine,
  onScanReceipt,
}) => {
  const canViewPnL = hasPermission(user.role, 'VIEW_PROFIT_LOSS');
  const canSubmitExpense = hasPermission(user.role, 'SUBMIT_EXPENSE');
  const canApproveMgr = hasPermission(user.role, 'APPROVE_EXPENSE_MANAGER');
  const canApproveOwner = hasPermission(user.role, 'APPROVE_EXPENSE_OWNER');
  const canApproveRecon = hasPermission(user.role, 'APPROVE_RECONCILIATION');
  const canManageMachines = hasPermission(user.role, 'MANAGE_MACHINES');

  const [subTab, setSubTab] = useState<'finance' | 'expenses' | 'machines'>(initialSubTab);

  // P&L Period Filter
  const [pnlPeriod, setPnlPeriod] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('DAILY');
  const today = new Date().toISOString().slice(0, 10);

  const filteredSalesForPnL = db.sales.filter((s) => {
    if (pnlPeriod === 'DAILY') return s.businessDate === today;
    if (pnlPeriod === 'WEEKLY') {
      const diff = (new Date(today).getTime() - new Date(s.businessDate).getTime()) / 86400000;
      return diff >= 0 && diff <= 7;
    }
    return s.businessDate.startsWith(today.slice(0, 7));
  });
  const filteredExpensesForPnL = db.expenses.filter((e) => {
    if (pnlPeriod === 'DAILY') return e.date === today;
    if (pnlPeriod === 'WEEKLY') {
      const diff = (new Date(today).getTime() - new Date(e.date).getTime()) / 86400000;
      return diff >= 0 && diff <= 7;
    }
    return e.date.startsWith(today.slice(0, 7));
  });
  const pnlDays = pnlPeriod === 'DAILY' ? 1 : pnlPeriod === 'WEEKLY' ? 7 : 30;
  const pnl = calculateProfitAndLoss(
    filteredSalesForPnL,
    db.fuelTypes,
    filteredExpensesForPnL,
    db.settings.otherConfiguredDailyCost * pnlDays
  );

  // Cash Reconciliation state
  const todaySales = db.sales.filter((s) => s.businessDate === today && s.approvalStatus !== 'REJECTED');
  const todayPay = aggregatePaymentsByMethod(todaySales);
  const [actualCash, setActualCash] = useState(String(todayPay.CASH));
  const [recNote, setRecNote] = useState('');
  const recCalc = calculateCashReconciliation(todayPay.CASH, Number(actualCash || 0));

  // Expense form state
  const [expCat, setExpCat] = useState<ExpenseCategory>('ELECTRICITY_BILL');
  const [expAmount, setExpAmount] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expMethod, setExpMethod] = useState<PaymentMethod>('CASH');
  const [expPhoto, setExpPhoto] = useState<string | undefined>(undefined);
  const [aiScanning, setAiScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  // Machine form state
  const [macCode, setMacCode] = useState('');
  const [macName, setMacName] = useState('');
  const [nozNum, setNozNum] = useState('');
  const [nozFuel, setNozFuel] = useState<FuelCode>('PETROL');
  const [nozMeter, setNozMeter] = useState('0');

  const handleReceiptPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setExpPhoto(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleScanReceipt = async () => {
    if (!expPhoto || !onScanReceipt || aiScanning) return;
    setAiScanning(true);
    setScanError(null);
    try {
      const extracted = await onScanReceipt(expPhoto);
      if (extracted.amount !== null) setExpAmount(String(extracted.amount));
      if (extracted.category) setExpCat(extracted.category);
      if (extracted.description) setExpDesc(extracted.description);
      if (extracted.paymentMethod) setExpMethod(extracted.paymentMethod);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to scan receipt with AI.');
    } finally {
      setAiScanning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setSubTab('finance')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            subTab === 'finance'
              ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Payments &amp; {canViewPnL ? 'P&L' : 'Cash'}
        </button>
        {canSubmitExpense && (
          <button
            type="button"
            onClick={() => setSubTab('expenses')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'expenses'
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t(lang, 'navExpenses')}
          </button>
        )}
        {canManageMachines && (
          <button
            type="button"
            onClick={() => setSubTab('machines')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'machines'
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t(lang, 'navMachines')}
          </button>
        )}
      </div>

      {subTab === 'finance' && (
        <div className="space-y-6">
          {/* Profit & Loss (Owner / Accountant only) */}
          {canViewPnL && (
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Profit &amp; Loss Statement (Revenue Separated from Net Profit)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Uses recorded fuel purchase costs, approved operating expenses, and configured daily overhead.
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
                  {(['DAILY', 'WEEKLY', 'MONTHLY'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPnlPeriod(p)}
                      className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                        pnlPeriod === p
                          ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="rounded-lg border border-slate-100 dark:border-slate-800 p-3">
                  <div className="text-[11px] text-slate-500">Total Sales</div>
                  <div className="font-mono tabular-nums text-sm font-bold mt-1">{formatINR(pnl.totalSalesRevenue)}</div>
                </div>
                <div className="rounded-lg border border-slate-100 dark:border-slate-800 p-3">
                  <div className="text-[11px] text-slate-500">Fuel Purchase Cost</div>
                  <div className="font-mono tabular-nums text-sm font-bold mt-1">{formatINR(pnl.fuelPurchaseCost)}</div>
                </div>
                <div className="rounded-lg border border-slate-100 dark:border-slate-800 p-3">
                  <div className="text-[11px] text-slate-500">Est. Gross Profit</div>
                  <div className="font-mono tabular-nums text-sm font-bold text-blue-700 dark:text-blue-400 mt-1">
                    {formatINR(pnl.estimatedGrossProfit)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 dark:border-slate-800 p-3">
                  <div className="text-[11px] text-slate-500">Operating Expenses</div>
                  <div className="font-mono tabular-nums text-sm font-bold mt-1">{formatINR(pnl.operatingExpenses)}</div>
                </div>
                <div className="rounded-lg border border-slate-100 dark:border-slate-800 p-3">
                  <div className="text-[11px] text-slate-500">Configured Costs</div>
                  <div className="font-mono tabular-nums text-sm font-bold mt-1">{formatINR(pnl.otherConfiguredCosts)}</div>
                </div>
                <div className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 p-3">
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">Net Profit / Loss</div>
                  <div
                    className={`font-mono tabular-nums text-sm font-bold mt-1 ${
                      pnl.netProfitLoss >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {formatINR(pnl.netProfitLoss)}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Cash Reconciliation Entry */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Banknote className="w-4 h-4 text-blue-600" aria-hidden="true" />
              Daily Cash &amp; Digital Payment Reconciliation
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onSubmitReconciliation({
                  date: today,
                  shift: 'ALL_DAY',
                  expectedCash: todayPay.CASH,
                  actualCash: Number(actualCash),
                  upiTotal: todayPay.UPI,
                  debitCardTotal: todayPay.DEBIT_CARD,
                  creditCardTotal: todayPay.CREDIT_CARD,
                  note: recNote,
                });
                setRecNote('');
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <div>
                <div className="text-xs text-slate-500 mb-1">Expected Cash (from sales)</div>
                <div className="px-3 py-2 text-sm font-mono font-semibold rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {formatINR(todayPay.CASH)}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Actual Counted Cash (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={actualCash}
                  onChange={(e) => setActualCash(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <div className="text-xs text-slate-500 mb-1">Cash {recCalc.status}</div>
                <div
                  className={`px-3 py-2 text-sm font-mono font-bold rounded-lg border ${
                    recCalc.status === 'MATCHED'
                      ? 'border-emerald-200 text-emerald-700 dark:text-emerald-400'
                      : recCalc.status === 'EXCESS'
                        ? 'border-blue-200 text-blue-700 dark:text-blue-400'
                        : 'border-rose-200 text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {recCalc.variance >= 0 ? `+${formatINR(recCalc.variance)}` : formatINR(recCalc.variance)}
                </div>
              </div>
              <button
                type="submit"
                className="py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
              >
                Submit Reconciliation
              </button>
              <input
                type="text"
                placeholder="Reconciliation note (e.g. coin box variance)"
                value={recNote}
                onChange={(e) => setRecNote(e.target.value)}
                className="sm:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </form>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-2">
              {db.reconciliations.map((rec) => (
                <div key={rec.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold">{formatIndianDate(rec.date)}</span> · Expected{' '}
                    <span className="font-mono">{formatINR(rec.expectedCash)}</span> · Actual{' '}
                    <span className="font-mono">{formatINR(rec.actualCash)}</span> · Variance{' '}
                    <span className="font-mono font-semibold">{formatINR(rec.variance)}</span>
                    {rec.note && <div className="text-slate-500">{rec.note}</div>}
                  </div>
                  {canApproveRecon && rec.approvalStatus === 'PENDING' ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onApproveReconciliation(rec.id, 'APPROVED')}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => onApproveReconciliation(rec.id, 'REJECTED')}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {rec.approvalStatus}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {subTab === 'expenses' && canSubmitExpense && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-blue-600" aria-hidden="true" />
                Submit Station Expense
              </h3>
              <span className="text-xs text-slate-500">
                Manager Limit: {formatINR(db.settings.managerExpenseApprovalLimit)} (Above requires Owner)
              </span>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onSubmitExpense({
                  date: today,
                  category: expCat,
                  amount: Number(expAmount),
                  description: expDesc,
                  paymentMethod: expMethod,
                  receiptPhotoUrl: expPhoto,
                });
                setExpAmount('');
                setExpDesc('');
                setExpPhoto(undefined);
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              <select
                value={expCat}
                onChange={(e) => setExpCat(e.target.value as ExpenseCategory)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
              <input
                type="number"
                step="0.01"
                required
                placeholder="Amount (₹)"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <select
                value={expMethod}
                onChange={(e) => setExpMethod(e.target.value as PaymentMethod)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="DEBIT_CARD">Debit Card</option>
                <option value="CREDIT_CARD">Credit Card</option>
              </select>
              <input
                type="text"
                required
                placeholder="Expense description"
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <label className="px-3 py-2 text-xs font-medium rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                <input type="file" accept="image/*" onChange={handleReceiptPhoto} className="hidden" />
                {expPhoto ? 'Receipt Attached' : 'Attach Receipt Photo'}
              </label>
              {expPhoto && onScanReceipt && (
                <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/30 px-3 py-2">
                  <span className="text-xs text-slate-700 dark:text-slate-300">
                    Receipt photo attached. Extract amount, category, and description automatically with Gemini AI.
                  </span>
                  <button
                    type="button"
                    onClick={handleScanReceipt}
                    disabled={aiScanning}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {aiScanning ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {aiScanning ? t(lang, 'aiScanningReceipt') : t(lang, 'aiScanReceiptBtn')}
                  </button>
                </div>
              )}
              {scanError && (
                <div
                  role="alert"
                  className="sm:col-span-3 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{scanError}</span>
                </div>
              )}
              <button
                type="submit"
                className="sm:col-span-3 py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
              >
                Submit Expense for Approval
              </button>
            </form>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Expense Records</h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {db.expenses.map((ex) => {
                const canAct =
                  ex.approvalStatus === 'PENDING' &&
                  ex.syncState !== 'PENDING_SYNC' &&
                  (ex.approvalLevelRequired === 'OWNER' ? canApproveOwner : canApproveMgr || canApproveOwner);
                return (
                  <div key={ex.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {ex.category} · <span className="font-mono">{formatINR(ex.amount)}</span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        {ex.description} · {formatIndianDate(ex.date)} · By {ex.submittedBy}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Requires {ex.approvalLevelRequired} · {ex.approvalStatus}
                      </div>
                    </div>
                    {canAct && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onApproveExpense(ex.id, 'APPROVED')}
                          className="p-1.5 rounded bg-emerald-600 text-white cursor-pointer"
                          aria-label={`Approve expense ${ex.id}`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onApproveExpense(ex.id, 'REJECTED')}
                          className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-rose-600 cursor-pointer"
                          aria-label={`Reject expense ${ex.id}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {subTab === 'machines' && canManageMachines && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Wrench className="w-4 h-4 text-blue-600" aria-hidden="true" />
                Add Dispenser Machine &amp; Nozzle
              </h3>
              <span className="text-[11px] text-slate-500">
                Note: Live hardware telemetry integration requires authorized OEM dispenser hardware/API.
              </span>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onAddMachine({
                  code: macCode,
                  name: macName,
                  nozzleNumber: nozNum,
                  fuelType: nozFuel,
                  initialMeter: Number(nozMeter),
                });
                setMacCode('');
                setMacName('');
                setNozNum('');
              }}
              className="grid grid-cols-1 sm:grid-cols-5 gap-3"
            >
              <input
                type="text"
                required
                placeholder="Code (e.g. DU-03)"
                value={macCode}
                onChange={(e) => setMacCode(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                required
                placeholder="Machine Name"
                value={macName}
                onChange={(e) => setMacName(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                required
                placeholder="Nozzle (e.g. M3-N1)"
                value={nozNum}
                onChange={(e) => setNozNum(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <select
                value={nozFuel}
                onChange={(e) => setNozFuel(e.target.value as FuelCode)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="PETROL">Petrol</option>
                <option value="DIESEL">Diesel</option>
                <option value="POWER_PETROL">Power Petrol</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add Unit
              </button>
            </form>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {db.machines.map((mac) => {
              const unitNozzles = db.nozzles.filter((n) => n.machineId === mac.id);
              return (
                <div key={mac.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {mac.code} · {mac.name}
                      </h4>
                      <p className="text-xs text-slate-500">
                        Repair Expenses: <span className="font-mono font-semibold">{formatINR(mac.repairExpenseTotal)}</span>
                      </p>
                    </div>
                    <select
                      value={mac.status}
                      onChange={(e) =>
                        onUpdateMachine(mac.id, {
                          status: e.target.value as MachineRecord['status'],
                          maintenanceNotes: mac.maintenanceNotes,
                        })
                      }
                      className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="ACTIVE">Active</option>
                      <option value="INACTIVE">Inactive</option>
                      <option value="UNDER_MAINTENANCE">Under Maintenance</option>
                    </select>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Notes: {mac.maintenanceNotes || 'No maintenance issues logged.'}
                  </div>

                  <div className="border-t border-slate-100 dark:border-slate-800 pt-2.5 space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-500">Assigned Nozzles</div>
                    {unitNozzles.map((n) => (
                      <div key={n.id} className="flex items-center justify-between text-xs">
                        <span>{n.nozzleNumber} · {t(lang, n.fuelType)}</span>
                        <span className="font-mono">Meter: {n.currentMeterReading}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
