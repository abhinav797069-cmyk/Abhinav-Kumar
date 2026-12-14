import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Fuel,
  Sparkles,
  TrendingUp,
  Users,
  Wrench,
} from 'lucide-react';
import type { FuelManagerDatabase, RoleId, UserAccount } from '../../domain/types';
import {
  aggregatePaymentsByMethod,
  calculateProfitAndLoss,
  formatINR,
  formatIndianDate,
  formatLitres,
  isTankLowStock,
} from '../../domain/calculations';
import { ManagerAvatar } from '../BrandingAssets';
import { FuelSalesChart, PaymentMixChart, TankGaugeCard } from '../Charts';
import { t, type Language } from '../../i18n/translations';

interface DashboardsViewProps {
  lang: Language;
  user: UserAccount;
  db: FuelManagerDatabase;
  onNavigate: (tab: string) => void;
  onApproveSale: (id: string, status: 'APPROVED' | 'REJECTED') => Promise<void>;
  onApproveExpense: (id: string, status: 'APPROVED' | 'REJECTED') => Promise<void>;
  onAckClosing: (id: string) => Promise<void>;
  onSubmitClosingToday: () => Promise<void>;
}

export const DashboardsView: React.FC<DashboardsViewProps> = ({
  lang,
  user,
  db,
  onNavigate,
  onApproveSale,
  onApproveExpense,
  onAckClosing,
  onSubmitClosingToday,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);

  const todaySales = db.sales.filter((s) => s.businessDate === today && s.approvalStatus !== 'REJECTED');
  const monthSales = db.sales.filter((s) => s.businessDate.startsWith(currentMonth) && s.approvalStatus !== 'REJECTED');
  const approvedExpenses = db.expenses.filter((e) => e.approvalStatus === 'APPROVED');
  const todayExpenses = approvedExpenses.filter((e) => e.date === today);

  const todaySalesTotal = todaySales.reduce((a, b) => a + b.totalAmount, 0);
  const monthSalesTotal = monthSales.reduce((a, b) => a + b.totalAmount, 0);
  const totalExpensesVal = approvedExpenses.reduce((a, b) => a + b.amount, 0);

  const paymentTotals = aggregatePaymentsByMethod(todaySales);
  const dailyPnl = calculateProfitAndLoss(
    todaySales,
    db.fuelTypes,
    todayExpenses,
    db.settings.otherConfiguredDailyCost
  );

  const fuelChartData = (['PETROL', 'DIESEL', 'POWER_PETROL'] as const).map((code) => {
    const matching = monthSales.filter((s) => s.fuelType === code);
    return {
      fuelType: code,
      label: t(lang, code),
      litres: matching.reduce((a, b) => a + b.quantityLitres, 0),
      amount: matching.reduce((a, b) => a + b.totalAmount, 0),
    };
  });

  const lowStockTanks = db.tanks.filter(isTankLowStock);
  const pendingSales = db.sales.filter((s) => s.approvalStatus === 'PENDING');
  const pendingExpenses = db.expenses.filter((e) => e.approvalStatus === 'PENDING');
  const openComplaints = db.complaints.filter((c) => c.status !== 'RESOLVED' && c.status !== 'CLOSED');
  const maintenanceMachines = db.machines.filter((m) => m.status === 'UNDER_MAINTENANCE');

  const todayPresent = db.attendance.filter((a) => a.date === today && a.status === 'PRESENT').length;
  const totalPendingSalary = db.salaries.reduce((a, b) => a + b.pendingAmount, 0);
  const totalPaidSalary = db.salaries.reduce((a, b) => a + b.paidAmount, 0);

  const isOwner = user.role === 'OWNER';
  const isManager = user.role === 'MANAGER';

  return (
    <div className="space-y-6">
      {/* Manager Profile Hero Card (prominent on Manager Dashboard and visible in Owner Manager Performance) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <ManagerAvatar photoUrl={db.settings.managerPhotoUrl} name={db.settings.managerName} size="lg" />
          <div>
            <div className="text-xs font-medium text-blue-700 dark:text-blue-400">
              {isOwner ? t(lang, 'ownerDashboard') : isManager ? t(lang, 'managerDashboard') : `${user.role} Workspace`}
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {db.settings.managerName} · {db.settings.managerDesignation}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {db.settings.businessName} · {formatIndianDate(today)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('sales')}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            + Log Fuel Sale
          </button>
          {(isManager || isOwner) && (
            <button
              type="button"
              onClick={onSubmitClosingToday}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t(lang, 'dailyClosingReport')}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t(lang, 'navReports')}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            {t(lang, 'navAiAssistant')}
          </button>
        </div>
      </section>

      {/* Low Stock & Pending Alerts Strip */}
      {(lowStockTanks.length > 0 || pendingSales.length > 0 || pendingExpenses.length > 0) && (
        <section className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs space-y-1">
              <div className="font-semibold text-slate-900 dark:text-white">
                Operational Alerts ({lowStockTanks.length} Low Stock · {pendingSales.length} Pending Sales · {pendingExpenses.length} Pending Expenses)
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                {lowStockTanks.map((tk) => `${tk.name}: ${formatLitres(tk.estimatedStockLitres)}`).join(' · ') || 'All tank levels nominal.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(lowStockTanks.length > 0 ? 'stock' : 'approvals')}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Review Now
          </button>
        </section>
      )}

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{t(lang, 'todaySales')}</div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {formatINR(todaySalesTotal)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {formatLitres(todaySales.reduce((a, b) => a + b.quantityLitres, 0))} · {todaySales.length} entries
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{t(lang, 'monthlySales')}</div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {formatINR(monthSalesTotal)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {formatLitres(monthSales.reduce((a, b) => a + b.quantityLitres, 0))} sold this month
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{t(lang, 'totalExpenses')}</div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {formatINR(totalExpensesVal)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {pendingExpenses.length} awaiting approval
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isOwner || user.role === 'ACCOUNTANT' ? t(lang, 'netProfitLoss') : 'Staff Present Today'}
          </div>
          <div
            className={`mt-1 font-mono tabular-nums text-2xl font-bold ${
              isOwner || user.role === 'ACCOUNTANT'
                ? dailyPnl.netProfitLoss >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-700 dark:text-rose-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {isOwner || user.role === 'ACCOUNTANT'
              ? formatINR(dailyPnl.netProfitLoss)
              : `${todayPresent} / ${db.employees.filter((e) => e.active).length}`}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {isOwner || user.role === 'ACCOUNTANT'
              ? `Gross Profit ${formatINR(dailyPnl.estimatedGrossProfit)}`
              : 'Active duty roster'}
          </div>
        </div>
      </section>

      {/* Collection Mix & Fuel Sales Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-600" aria-hidden="true" />
              Monthly Fuel Volume &amp; Sales
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              View Ledger
            </button>
          </div>
          <FuelSalesChart data={fuelChartData} />
        </div>

        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Today Payment Collection Mix (Cash · UPI · Debit · Credit)
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Reconcile
            </button>
          </div>
          <PaymentMixChart
            totals={paymentTotals}
            labels={{
              CASH: t(lang, 'CASH'),
              UPI: t(lang, 'UPI'),
              DEBIT_CARD: t(lang, 'DEBIT_CARD'),
              CREDIT_CARD: t(lang, 'CREDIT_CARD'),
            }}
          />
        </div>
      </section>

      {/* Tank Stock Snapshot */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Fuel className="w-4 h-4 text-blue-600" aria-hidden="true" />
            Current Petrol, Diesel &amp; Power Petrol Stock
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('stock')}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Manage Tanks &amp; Dip
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {db.tanks.map((tank) => (
            <TankGaugeCard key={tank.id} tank={tank} lowLabel={t(lang, 'lowStockAlert')} />
          ))}
        </div>
      </section>

      {/* Operational Summaries: Attendance, Salary, Manager Performance, Shifts, Complaints, Machines */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-600" aria-hidden="true" />
              Staff Attendance &amp; Salaries
            </h4>
            <button
              type="button"
              onClick={() => onNavigate('employees')}
              className="text-xs text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Open
            </button>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <div className="flex justify-between">
              <span>Present Today</span>
              <span className="font-mono font-semibold">{todayPresent} / {db.employees.filter((e) => e.active).length}</span>
            </div>
            <div className="flex justify-between">
              <span>Salaries Paid</span>
              <span className="font-mono font-semibold">{formatINR(totalPaidSalary)}</span>
            </div>
            <div className="flex justify-between">
              <span>Pending Salary</span>
              <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">{formatINR(totalPendingSalary)}</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-blue-600" aria-hidden="true" />
              Manager Performance &amp; Shifts
            </h4>
            <button
              type="button"
              onClick={() => onNavigate('shifts')}
              className="text-xs text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Shifts
            </button>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <div className="flex justify-between">
              <span>Station Manager</span>
              <span className="font-semibold">{db.settings.managerName}</span>
            </div>
            <div className="flex justify-between">
              <span>Shift Handovers Logged</span>
              <span className="font-mono font-semibold">{db.shiftHandovers.length}</span>
            </div>
            <div className="flex justify-between">
              <span>Daily Closing Reports</span>
              <span className="font-mono font-semibold">{db.dailyClosings.length}</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Wrench className="w-4 h-4 text-blue-600" aria-hidden="true" />
              Machines &amp; Customer Complaints
            </h4>
            <button
              type="button"
              onClick={() => onNavigate('machines')}
              className="text-xs text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Inspect
            </button>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <div className="flex justify-between">
              <span>Under Maintenance</span>
              <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">{maintenanceMachines.length} units</span>
            </div>
            <div className="flex justify-between">
              <span>Open Complaints</span>
              <span className="font-mono font-semibold">{openComplaints.length}</span>
            </div>
            <div className="flex justify-between">
              <span>Customer Avg Rating</span>
              <span className="font-mono font-semibold">
                {db.feedbacks.length > 0
                  ? `${(db.feedbacks.reduce((a, b) => a + b.rating, 0) / db.feedbacks.length).toFixed(1)} / 5`
                  : '—'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Pending Approvals & Recent Daily Closing Reports */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Action Queue · Pending Approvals
          </h3>
          {pendingSales.length === 0 && pendingExpenses.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              All fuel sales and expenses are approved.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {pendingSales.slice(0, 4).map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      Sale · {s.nozzleLabel} · {formatLitres(s.quantityLitres)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {s.operatorName} · {formatINR(s.totalAmount)} · {s.paymentMethod}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onApproveSale(s.id, 'APPROVED')}
                      className="px-2.5 py-1 text-xs font-medium rounded-md bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                    >
                      {t(lang, 'approve')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onApproveSale(s.id, 'REJECTED')}
                      className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {t(lang, 'reject')}
                    </button>
                  </div>
                </div>
              ))}
              {pendingExpenses.slice(0, 4).map((e) => (
                <div key={e.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      Expense · {e.category} · {formatINR(e.amount)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {e.description} · Requires {e.approvalLevelRequired}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(e.approvalLevelRequired !== 'OWNER' || isOwner) ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onApproveExpense(e.id, 'APPROVED')}
                          className="px-2.5 py-1 text-xs font-medium rounded-md bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                        >
                          {t(lang, 'approve')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onApproveExpense(e.id, 'REJECTED')}
                          className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          {t(lang, 'reject')}
                        </button>
                      </>
                    ) : (
                      <span className="text-[11px] font-medium text-amber-600">Owner Only</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" aria-hidden="true" />
              Daily Closing Reports
            </h3>
            <button
              type="button"
              onClick={onSubmitClosingToday}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Generate Today&apos;s Closing
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {db.dailyClosings.slice(0, 4).map((dc) => (
              <div key={dc.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {formatIndianDate(dc.date)} · {formatLitres(dc.totalLitresSold)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    By {dc.submittedByManager} · {dc.status}
                  </div>
                </div>
                {isOwner && dc.status === 'SUBMITTED' ? (
                  <button
                    type="button"
                    onClick={() => onAckClosing(dc.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-blue-700 text-white cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    {t(lang, 'acknowledge')}
                  </button>
                ) : (
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    {dc.status}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
