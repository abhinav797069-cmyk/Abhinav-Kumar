import React, { useState } from 'react';
import { Download, Eye, FileText, MessageSquareWarning, ShieldCheck, Star } from 'lucide-react';
import type { ComplaintStatus, FuelManagerDatabase, UserAccount } from '../../domain/types';
import {
  aggregatePaymentsByMethod,
  calculateProfitAndLoss,
  formatINR,
  formatIndianDate,
  formatIndianDateTime,
  formatLitres,
  hasPermission,
} from '../../domain/calculations';
import { downloadRealPdfReport, type PdfReportPayload } from '../../services/pdfReport';
import { t, type Language } from '../../i18n/translations';

interface ReportsCustomersViewProps {
  lang: Language;
  user: UserAccount;
  db: FuelManagerDatabase;
  initialSubTab?: 'reports' | 'customers' | 'audit';
  onUpdateComplaint: (id: string, status: ComplaintStatus, resolutionNote: string) => Promise<void>;
}

type ReportTypeKey =
  | 'DAILY_SALES'
  | 'MONTHLY_SALES'
  | 'FUEL_STOCK'
  | 'TANK_STOCK'
  | 'EXPENSES'
  | 'CASH_COLLECTION'
  | 'DIGITAL_COLLECTION'
  | 'ATTENDANCE'
  | 'SALARY'
  | 'SHIFT'
  | 'PROFIT_LOSS'
  | 'DAILY_CLOSING'
  | 'MANAGER_PERF'
  | 'COMPLAINTS';

const REPORT_TYPES: { key: ReportTypeKey; title: string; subtitle: string }[] = [
  { key: 'DAILY_SALES', title: 'Daily Sales Report', subtitle: 'Nozzle-wise fuel sales & payment modes' },
  { key: 'MONTHLY_SALES', title: 'Monthly Sales Report', subtitle: 'Current month volume and INR summary' },
  { key: 'FUEL_STOCK', title: 'Fuel Stock Report', subtitle: 'Opening, deliveries, and estimated balance' },
  { key: 'TANK_STOCK', title: 'Tank Stock & Physical Dip', subtitle: 'Estimated vs physically measured dip variance' },
  { key: 'EXPENSES', title: 'Expenses Report', subtitle: 'Approved & pending operational expenses' },
  { key: 'CASH_COLLECTION', title: 'Cash Collection & Reconciliation', subtitle: 'Expected vs actual cash variance' },
  { key: 'DIGITAL_COLLECTION', title: 'UPI & Card Collection', subtitle: 'UPI, Debit Card, and Credit Card breakdown' },
  { key: 'ATTENDANCE', title: 'Staff Attendance Report', subtitle: 'Check-in/out & shift attendance log' },
  { key: 'SALARY', title: 'Salary & Payroll Report', subtitle: 'Monthly & daily wage payouts and pending' },
  { key: 'SHIFT', title: 'Shift Handover Reports', subtitle: 'Morning, Evening, and Midnight-crossing Night shift' },
  { key: 'PROFIT_LOSS', title: 'Profit & Loss Statement', subtitle: 'Sales, fuel purchase cost, expenses, net P&L' },
  { key: 'DAILY_CLOSING', title: 'Daily Closing Report', subtitle: 'Consolidated station closing summary' },
  { key: 'MANAGER_PERF', title: 'Manager Performance Report', subtitle: 'Approvals, closings & compliance summary' },
  { key: 'COMPLAINTS', title: 'Customer Complaints Report', subtitle: 'Tickets, status tracking & resolutions' },
];

export const ReportsCustomersView: React.FC<ReportsCustomersViewProps> = ({
  lang,
  user,
  db,
  initialSubTab = 'reports',
  onUpdateComplaint,
}) => {
  const canGenerateReports = hasPermission(user.role, 'GENERATE_REPORTS');
  const canManageCustomers = hasPermission(user.role, 'MANAGE_CUSTOMERS_INTERNAL');
  const canViewAudit = hasPermission(user.role, 'VIEW_AUDIT_LOGS');

  const [subTab, setSubTab] = useState<'reports' | 'customers' | 'audit'>(initialSubTab);
  const [previewPayload, setPreviewPayload] = useState<PdfReportPayload | null>(null);
  const [previewFilename, setPreviewFilename] = useState('report.pdf');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const buildReportPayload = (key: ReportTypeKey): PdfReportPayload => {
    const today = new Date().toISOString().slice(0, 10);
    const todaySales = db.sales.filter((s) => s.businessDate === today && s.approvalStatus !== 'REJECTED');
    const monthSales = db.sales.filter((s) => s.businessDate.startsWith(today.slice(0, 7)) && s.approvalStatus !== 'REJECTED');
    const payToday = aggregatePaymentsByMethod(todaySales);
    const pnl = calculateProfitAndLoss(
      monthSales,
      db.fuelTypes,
      db.expenses,
      db.settings.otherConfiguredDailyCost * 30
    );

    const base = {
      businessName: db.settings.businessName,
      generatedBy: user.name,
    };

    switch (key) {
      case 'DAILY_SALES':
        return {
          ...base,
          title: 'Daily Sales Report',
          subtitle: formatIndianDate(today),
          sections: [
            {
              heading: 'Summary',
              rows: [
                { label: 'Total Litres Sold', value: formatLitres(todaySales.reduce((a, b) => a + b.quantityLitres, 0)) },
                { label: 'Total Sales Revenue', value: formatINR(todaySales.reduce((a, b) => a + b.totalAmount, 0)) },
              ],
            },
          ],
          table: {
            headers: ['Nozzle', 'Shift', 'Litres', 'Amount', 'Method', 'Status'],
            rows: todaySales.map((s) => [
              s.nozzleLabel,
              s.shift,
              s.quantityLitres.toFixed(2),
              formatINR(s.totalAmount),
              s.paymentMethod,
              s.approvalStatus,
            ]),
          },
        };
      case 'MONTHLY_SALES':
        return {
          ...base,
          title: 'Monthly Sales Report',
          subtitle: today.slice(0, 7),
          sections: [
            {
              heading: 'Monthly Totals',
              rows: [
                { label: 'Total Entries', value: String(monthSales.length) },
                { label: 'Total Volume', value: formatLitres(monthSales.reduce((a, b) => a + b.quantityLitres, 0)) },
                { label: 'Total Revenue', value: formatINR(monthSales.reduce((a, b) => a + b.totalAmount, 0)) },
              ],
            },
          ],
          table: {
            headers: ['Date', 'Fuel', 'Litres', 'Amount', 'Payment'],
            rows: monthSales.map((s) => [
              formatIndianDate(s.businessDate),
              s.fuelType,
              s.quantityLitres.toFixed(2),
              formatINR(s.totalAmount),
              s.paymentMethod,
            ]),
          },
        };
      case 'FUEL_STOCK':
      case 'TANK_STOCK':
        return {
          ...base,
          title: key === 'TANK_STOCK' ? 'Tank Stock & Physical Dip Report' : 'Fuel Stock Report',
          subtitle: formatIndianDate(today),
          sections: db.tanks.map((tk) => ({
            heading: tk.name,
            rows: [
              { label: 'Estimated Book Stock', value: formatLitres(tk.estimatedStockLitres) },
              {
                label: 'Physical Measured Stock',
                value: tk.physicalMeasuredLitres !== null ? formatLitres(tk.physicalMeasuredLitres) : 'Not Recorded',
              },
              { label: 'Low Stock Alert Threshold', value: formatLitres(tk.lowStockThresholdLitres) },
            ],
          })),
        };
      case 'EXPENSES':
        return {
          ...base,
          title: 'Station Expenses Report',
          subtitle: formatIndianDate(today),
          sections: [
            {
              heading: 'Expense Summary',
              rows: [
                { label: 'Approved Total', value: formatINR(db.expenses.filter((e) => e.approvalStatus === 'APPROVED').reduce((a, b) => a + b.amount, 0)) },
                { label: 'Pending Count', value: String(db.expenses.filter((e) => e.approvalStatus === 'PENDING').length) },
              ],
            },
          ],
          table: {
            headers: ['Date', 'Category', 'Amount', 'Submitted By', 'Status'],
            rows: db.expenses.map((e) => [
              formatIndianDate(e.date),
              e.category,
              formatINR(e.amount),
              e.submittedBy,
              e.approvalStatus,
            ]),
          },
        };
      case 'CASH_COLLECTION':
      case 'DIGITAL_COLLECTION':
        return {
          ...base,
          title: key === 'CASH_COLLECTION' ? 'Cash Collection & Reconciliation' : 'UPI & Card Collection Report',
          subtitle: formatIndianDate(today),
          sections: [
            {
              heading: 'Collection Breakdown',
              rows: [
                { label: 'Cash', value: formatINR(payToday.CASH) },
                { label: 'UPI', value: formatINR(payToday.UPI) },
                { label: 'Debit Card', value: formatINR(payToday.DEBIT_CARD) },
                { label: 'Credit Card', value: formatINR(payToday.CREDIT_CARD) },
              ],
            },
          ],
          table: {
            headers: ['Date', 'Expected Cash', 'Actual Cash', 'Variance', 'Status'],
            rows: db.reconciliations.map((r) => [
              formatIndianDate(r.date),
              formatINR(r.expectedCash),
              formatINR(r.actualCash),
              formatINR(r.variance),
              r.approvalStatus,
            ]),
          },
        };
      case 'ATTENDANCE':
        return {
          ...base,
          title: 'Staff Attendance Report',
          subtitle: formatIndianDate(today),
          sections: [],
          table: {
            headers: ['Employee', 'Date', 'Shift', 'In', 'Out', 'Status'],
            rows: db.attendance.map((a) => [
              a.employeeName,
              formatIndianDate(a.date),
              a.shift,
              a.checkInTime,
              a.checkOutTime || 'Active',
              a.status,
            ]),
          },
        };
      case 'SALARY':
        return {
          ...base,
          title: 'Staff Salary Report',
          subtitle: today.slice(0, 7),
          sections: [],
          table: {
            headers: ['Employee', 'Month', 'Days', 'Gross', 'Paid', 'Pending'],
            rows: db.salaries.map((s) => [
              s.employeeName,
              s.month,
              String(s.daysWorked),
              formatINR(s.grossPay),
              formatINR(s.paidAmount),
              formatINR(s.pendingAmount),
            ]),
          },
        };
      case 'SHIFT':
        return {
          ...base,
          title: 'Shift Handover Report',
          subtitle: formatIndianDate(today),
          sections: [],
          table: {
            headers: ['Date', 'Shift', 'Outgoing', 'Incoming', 'Total Sales', 'Status'],
            rows: db.shiftHandovers.map((s) => [
              formatIndianDate(s.shiftDate),
              s.shift,
              s.outgoingSupervisor,
              s.incomingSupervisor,
              formatINR(s.totalSalesAmount),
              s.status,
            ]),
          },
        };
      case 'PROFIT_LOSS':
        return {
          ...base,
          title: 'Profit & Loss Statement',
          subtitle: `Monthly (${today.slice(0, 7)})`,
          sections: [
            {
              heading: 'Financial Statement',
              rows: [
                { label: 'Total Sales Revenue', value: formatINR(pnl.totalSalesRevenue) },
                { label: 'Fuel Purchase Cost', value: formatINR(pnl.fuelPurchaseCost) },
                { label: 'Estimated Gross Profit', value: formatINR(pnl.estimatedGrossProfit) },
                { label: 'Operating Expenses', value: formatINR(pnl.operatingExpenses) },
                { label: 'Other Configured Costs', value: formatINR(pnl.otherConfiguredCosts) },
                { label: 'Net Profit / Loss', value: formatINR(pnl.netProfitLoss) },
              ],
            },
          ],
        };
      case 'DAILY_CLOSING': {
        const latest = db.dailyClosings[0];
        return {
          ...base,
          title: 'Daily Closing Report',
          subtitle: latest ? formatIndianDate(latest.date) : formatIndianDate(today),
          sections: latest
            ? [
                {
                  heading: `Closing Summary (${latest.status})`,
                  rows: [
                    { label: 'Total Litres Sold', value: formatLitres(latest.totalLitresSold) },
                    { label: 'Cash Collection', value: formatINR(latest.cashCollection) },
                    { label: 'UPI Collection', value: formatINR(latest.upiCollection) },
                    { label: 'Card Collection', value: formatINR(latest.debitCardCollection + latest.creditCardCollection) },
                    { label: 'Total Expenses', value: formatINR(latest.totalExpenses) },
                    { label: 'Closing Estimated Stock', value: formatLitres(latest.closingEstimatedStockTotal) },
                    { label: 'Manager', value: latest.submittedByManager },
                  ],
                },
              ]
            : [{ heading: 'No Closing Recorded', rows: [] }],
        };
      }
      case 'MANAGER_PERF':
        return {
          ...base,
          title: 'Manager Performance Report',
          subtitle: db.settings.managerName,
          sections: [
            {
              heading: 'Operational Metrics',
              rows: [
                { label: 'Manager', value: `${db.settings.managerName} (${db.settings.managerDesignation})` },
                { label: 'Approved Sales Records', value: String(db.sales.filter((s) => s.approvalStatus === 'APPROVED').length) },
                { label: 'Daily Closings Submitted', value: String(db.dailyClosings.length) },
                { label: 'Shift Handovers Confirmed', value: String(db.shiftHandovers.filter((h) => h.status === 'APPROVED').length) },
              ],
            },
          ],
        };
      case 'COMPLAINTS':
        return {
          ...base,
          title: 'Customer Complaints Report',
          subtitle: formatIndianDate(today),
          sections: [],
          table: {
            headers: ['Ticket', 'Customer', 'Subject', 'Status', 'Created'],
            rows: db.complaints.map((c) => [
              c.ticketNumber,
              c.customerName,
              c.subject,
              c.status,
              formatIndianDate(c.createdAt),
            ]),
          },
        };
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit">
        {canGenerateReports && (
          <button
            type="button"
            onClick={() => setSubTab('reports')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'reports'
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t(lang, 'navReports')}
          </button>
        )}
        {canManageCustomers && (
          <button
            type="button"
            onClick={() => setSubTab('customers')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'customers'
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t(lang, 'navCustomers')} &amp; {t(lang, 'navComplaints')}
          </button>
        )}
        {canViewAudit && (
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'audit'
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t(lang, 'auditTrail')}
          </button>
        )}
      </div>

      {subTab === 'reports' && canGenerateReports && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {REPORT_TYPES.map((rep) => (
            <div key={rep.key} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <FileText className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
                  {rep.title}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{rep.subtitle}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewPayload(buildReportPayload(rep.key));
                    setPreviewFilename(`${rep.key.toLowerCase()}_report.pdf`);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  {t(lang, 'previewReport')}
                </button>
                <button
                  type="button"
                  onClick={() => downloadRealPdfReport(buildReportPayload(rep.key), `${rep.key.toLowerCase()}_report.pdf`)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  PDF
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'customers' && canManageCustomers && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <MessageSquareWarning className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Customer Complaints Tracking</h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {db.complaints.map((cmp) => (
                <div key={cmp.id} className="p-4 space-y-3 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">{cmp.ticketNumber}</span> ·{' '}
                      <strong className="text-slate-900 dark:text-white">{cmp.subject}</strong>
                      <div className="text-slate-500 mt-0.5">
                        {cmp.customerName} ({cmp.customerMobile}) · {formatIndianDate(cmp.createdAt)}
                      </div>
                    </div>
                    <select
                      value={cmp.status}
                      onChange={(e) =>
                        onUpdateComplaint(
                          cmp.id,
                          e.target.value as ComplaintStatus,
                          noteDrafts[cmp.id] ?? cmp.resolutionNote ?? ''
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
                    >
                      <option value="SUBMITTED">Submitted</option>
                      <option value="UNDER_REVIEW">Under Review</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="RESOLVED">Resolved</option>
                      <option value="CLOSED">Closed</option>
                    </select>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{cmp.description}</p>
                  {cmp.photoUrl && (
                    <img src={cmp.photoUrl} alt="Complaint evidence" className="w-36 h-24 object-cover rounded-lg border border-slate-200 dark:border-slate-700" />
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Add resolution note..."
                      value={noteDrafts[cmp.id] ?? cmp.resolutionNote ?? ''}
                      onChange={(e) => setNoteDrafts({ ...noteDrafts, [cmp.id]: e.target.value })}
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateComplaint(cmp.id, cmp.status, noteDrafts[cmp.id] ?? cmp.resolutionNote ?? '')
                      }
                      className="px-3 py-1.5 rounded-lg bg-blue-700 text-white font-semibold cursor-pointer"
                    >
                      Save Note
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-500" aria-hidden="true" />
              Customer Feedback &amp; Registered Profiles ({db.customers.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {db.feedbacks.map((fb) => (
                <div key={fb.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{fb.customerName} · {fb.rating}/5 ★</div>
                    <div className="text-slate-600 dark:text-slate-300">{fb.comment}</div>
                  </div>
                  <span className="text-slate-400">{formatIndianDate(fb.createdAt)}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {subTab === 'audit' && canViewAudit && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Security &amp; Action Audit Logs</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                  <th className="px-4 py-2.5 font-semibold">Actor</th>
                  <th className="px-4 py-2.5 font-semibold">Action</th>
                  <th className="px-4 py-2.5 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {db.auditLogs.slice(0, 40).map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 font-mono text-slate-500">{formatIndianDateTime(log.timestamp)}</td>
                    <td className="px-4 py-2.5 font-medium">{log.actorName} ({log.actorRole})</td>
                    <td className="px-4 py-2.5 font-mono text-blue-700 dark:text-blue-400">{log.action}</td>
                    <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* PDF Report Preview Modal */}
      {previewPayload && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="text-xs font-semibold text-blue-700 dark:text-blue-400">{previewPayload.businessName}</div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">{previewPayload.title}</h3>
                <p className="text-xs text-slate-500">{previewPayload.subtitle} · Prepared by {previewPayload.generatedBy}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadRealPdfReport(previewPayload, previewFilename)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t(lang, 'downloadPdf')}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPayload(null)}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            {previewPayload.sections.map((sec, idx) => (
              <div key={idx} className="space-y-2">
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded">
                  {sec.heading}
                </h4>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sec.rows.map((r, i) => (
                    <div key={i} className="py-1.5 px-2 flex justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-400">{r.label}</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">{r.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {previewPayload.table && previewPayload.table.rows.length > 0 && (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-blue-700 text-white">
                    <tr>
                      {previewPayload.table.headers.map((h, i) => (
                        <th key={i} className="px-3 py-2 font-semibold">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {previewPayload.table.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-3 py-2 font-mono">{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
