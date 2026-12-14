import React, { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Clock, UserPlus, Wallet } from 'lucide-react';
import type {
  EmployeeRecord,
  FuelManagerDatabase,
  PaymentMethod,
  RoleId,
  ShiftCode,
  UserAccount,
} from '../../domain/types';
import {
  aggregatePaymentsByMethod,
  calculateEmployeeSalary,
  formatINR,
  formatIndianDate,
  hasPermission,
  resolveShiftAndBusinessDate,
} from '../../domain/calculations';
import { t, type Language } from '../../i18n/translations';

interface StaffShiftsViewProps {
  lang: Language;
  user: UserAccount;
  db: FuelManagerDatabase;
  initialSubTab?: 'employees' | 'attendance' | 'shifts';
  onAddEmployee: (payload: Partial<EmployeeRecord>) => Promise<void>;
  onToggleEmployeeActive: (id: string, active: boolean) => Promise<void>;
  onPaySalary: (payload: {
    employeeId: string;
    month: string;
    daysWorked: number;
    advanceDeducted: number;
    paidAmount: number;
    paymentMethod: PaymentMethod;
  }) => Promise<void>;
  onMarkAttendance: (payload: {
    employeeId: string;
    employeeName: string;
    date: string;
    shift: ShiftCode;
    checkInTime: string;
    status: 'PRESENT' | 'HALF_DAY' | 'ABSENT' | 'LEAVE';
    correctionNote?: string;
  }) => Promise<void>;
  onCheckOut: (attendanceId: string) => Promise<void>;
  onSubmitHandover: (payload: {
    shiftDate: string;
    shift: ShiftCode;
    outgoingSupervisor: string;
    incomingSupervisor: string;
    totalSalesAmount: number;
    cashCollected: number;
    upiCollected: number;
    cardCollected: number;
    petrolClosingStock: number;
    dieselClosingStock: number;
    powerClosingStock: number;
    staffOnDuty: string[];
    pendingIssues: string;
  }) => Promise<void>;
  onConfirmHandover: (id: string) => Promise<void>;
}

export const StaffShiftsView: React.FC<StaffShiftsViewProps> = ({
  lang,
  user,
  db,
  initialSubTab = 'attendance',
  onAddEmployee,
  onToggleEmployeeActive,
  onPaySalary,
  onMarkAttendance,
  onCheckOut,
  onSubmitHandover,
  onConfirmHandover,
}) => {
  const canManageEmp = hasPermission(user.role, 'MANAGE_EMPLOYEES');
  const canManageAtt = hasPermission(user.role, 'MANAGE_ATTENDANCE');
  const canManageShifts = hasPermission(user.role, 'MANAGE_SHIFTS');
  const canApprove = hasPermission(user.role, 'APPROVE_SALES');

  const [subTab, setSubTab] = useState<'employees' | 'attendance' | 'shifts'>(
    initialSubTab === 'employees' && !canManageEmp ? 'attendance' : initialSubTab
  );

  // Add Employee form
  const [empName, setEmpName] = useState('');
  const [empMobile, setEmpMobile] = useState('');
  const [empDesignation, setEmpDesignation] = useState('Fuel Pump Operator');
  const [empRole, setEmpRole] = useState<RoleId>('OPERATOR');
  const [empPayType, setEmpPayType] = useState<'MONTHLY' | 'DAILY'>('DAILY');
  const [empMonthly, setEmpMonthly] = useState('15000');
  const [empDaily, setEmpDaily] = useState('550');
  const [empShift, setEmpShift] = useState<ShiftCode>('MORNING');

  // Salary calculation form
  const [salEmpId, setSalEmpId] = useState(db.employees[0]?.id || '');
  const [salDays, setSalDays] = useState('26');
  const [salAdv, setSalAdv] = useState('0');
  const [salPaid, setSalPaid] = useState('');
  const [salMethod, setSalMethod] = useState<PaymentMethod>('UPI');

  // Attendance form
  const nowShift = useMemo(() => resolveShiftAndBusinessDate(new Date()), []);
  const [attEmpId, setAttEmpId] = useState(db.employees[0]?.id || '');
  const [attStatus, setAttStatus] = useState<'PRESENT' | 'HALF_DAY' | 'ABSENT' | 'LEAVE'>('PRESENT');
  const [attNote, setAttNote] = useState('');

  // Shift Handover form
  const [shShift, setShShift] = useState<ShiftCode>(nowShift.shift);
  const [shDate, setShDate] = useState(nowShift.businessDate);
  const [shIncoming, setShIncoming] = useState(db.settings.managerName);
  const [shIssues, setShIssues] = useState('');

  const shiftSales = db.sales.filter(
    (s) => s.businessDate === shDate && s.shift === shShift && s.approvalStatus !== 'REJECTED'
  );
  const shiftPay = aggregatePaymentsByMethod(shiftSales);
  const shiftTotal = shiftSales.reduce((a, b) => a + b.totalAmount, 0);

  const selectedSalEmp = db.employees.find((e) => e.id === salEmpId) || db.employees[0];
  const salPreview = selectedSalEmp
    ? calculateEmployeeSalary(
        selectedSalEmp.payType,
        selectedSalEmp.monthlySalary,
        selectedSalEmp.dailyWage,
        Number(salDays),
        30,
        Number(salAdv)
      )
    : { grossPay: 0, netPayable: 0 };

  const today = new Date().toISOString().slice(0, 10);
  const myTodayAttendance = db.attendance.find(
    (a) => (a.employeeId === user.employeeId || a.employeeName === user.name) && a.date === today
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit">
        {canManageEmp && (
          <button
            type="button"
            onClick={() => setSubTab('employees')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'employees'
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t(lang, 'navEmployees')} &amp; Salary
          </button>
        )}
        <button
          type="button"
          onClick={() => setSubTab('attendance')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            subTab === 'attendance'
              ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {t(lang, 'navAttendance')}
        </button>
        {canManageShifts && (
          <button
            type="button"
            onClick={() => setSubTab('shifts')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'shifts'
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t(lang, 'navShifts')} &amp; Handover
          </button>
        )}
      </div>

      {subTab === 'employees' && canManageEmp && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Add Employee */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-blue-600" aria-hidden="true" />
                Add Staff Employee
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onAddEmployee({
                    name: empName,
                    mobile: empMobile,
                    designation: empDesignation,
                    role: empRole,
                    payType: empPayType,
                    monthlySalary: Number(empMonthly),
                    dailyWage: Number(empDaily),
                    dutyShift: empShift,
                  });
                  setEmpName('');
                  setEmpMobile('');
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <input
                  type="text"
                  required
                  placeholder="Full Name"
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="tel"
                  required
                  placeholder="Mobile Number"
                  value={empMobile}
                  onChange={(e) => setEmpMobile(e.target.value)}
                  className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  required
                  placeholder="Designation"
                  value={empDesignation}
                  onChange={(e) => setEmpDesignation(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <select
                  value={empShift}
                  onChange={(e) => setEmpShift(e.target.value as ShiftCode)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="MORNING">Morning Shift</option>
                  <option value="EVENING">Evening Shift</option>
                  <option value="NIGHT">Night Shift</option>
                </select>
                <select
                  value={empPayType}
                  onChange={(e) => setEmpPayType(e.target.value as 'MONTHLY' | 'DAILY')}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="MONTHLY">Monthly Salary</option>
                  <option value="DAILY">Daily Wage</option>
                </select>
                <input
                  type="number"
                  required
                  placeholder={empPayType === 'MONTHLY' ? 'Monthly Salary (₹)' : 'Daily Wage (₹)'}
                  value={empPayType === 'MONTHLY' ? empMonthly : empDaily}
                  onChange={(e) =>
                    empPayType === 'MONTHLY' ? setEmpMonthly(e.target.value) : setEmpDaily(e.target.value)
                  }
                  className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <select
                  value={empRole}
                  onChange={(e) => setEmpRole(e.target.value as RoleId)}
                  className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="OPERATOR">Fuel Pump Operator</option>
                  <option value="SUPERVISOR">Supervisor</option>
                  <option value="ACCOUNTANT">Accountant</option>
                  <option value="OTHER_STAFF">Other Staff</option>
                </select>
                <button
                  type="submit"
                  className="sm:col-span-2 py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Add Employee
                </button>
              </form>
            </section>

            {/* Salary Calculator & Payout */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Wallet className="w-4 h-4 text-blue-600" aria-hidden="true" />
                Salary Calculation &amp; Payout
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onPaySalary({
                    employeeId: salEmpId,
                    month: today.slice(0, 7),
                    daysWorked: Number(salDays),
                    advanceDeducted: Number(salAdv),
                    paidAmount: Number(salPaid || salPreview.netPayable),
                    paymentMethod: salMethod,
                  });
                  setSalPaid('');
                }}
                className="space-y-3"
              >
                <select
                  value={salEmpId}
                  onChange={(e) => setSalEmpId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {db.employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.payType === 'MONTHLY' ? `${formatINR(e.monthlySalary)}/mo` : `${formatINR(e.dailyWage)}/day`})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Days Worked</label>
                    <input
                      type="number"
                      value={salDays}
                      onChange={(e) => setSalDays(e.target.value)}
                      className="w-full px-2.5 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Deduct Adv (₹)</label>
                    <input
                      type="number"
                      value={salAdv}
                      onChange={(e) => setSalAdv(e.target.value)}
                      className="w-full px-2.5 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Pay Now (₹)</label>
                    <input
                      type="number"
                      placeholder={String(salPreview.netPayable)}
                      value={salPaid}
                      onChange={(e) => setSalPaid(e.target.value)}
                      className="w-full px-2.5 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-blue-50 dark:bg-blue-950/30 px-3 py-2 text-xs">
                  <span>
                    Gross: <strong className="font-mono">{formatINR(salPreview.grossPay)}</strong> · Net Payable:{' '}
                    <strong className="font-mono text-blue-700 dark:text-blue-400">{formatINR(salPreview.netPayable)}</strong>
                  </span>
                  <select
                    value={salMethod}
                    onChange={(e) => setSalMethod(e.target.value as PaymentMethod)}
                    className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Record Salary Payment
                </button>
              </form>
            </section>
          </div>

          {/* Employee Directory */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Employee Roster &amp; Salary History</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Code &amp; Name</th>
                    <th className="px-4 py-3 font-semibold">Designation &amp; Shift</th>
                    <th className="px-4 py-3 font-semibold text-right">Wage / Salary</th>
                    <th className="px-4 py-3 font-semibold text-right">Advance</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {db.employees.map((emp) => (
                    <tr key={emp.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{emp.name}</div>
                        <div className="text-[11px] font-mono text-slate-500">{emp.employeeCode} · {emp.mobile}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{emp.designation}</div>
                        <div className="text-[11px] text-slate-500">{emp.dutyShift}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {emp.payType === 'MONTHLY' ? `${formatINR(emp.monthlySalary)}/mo` : `${formatINR(emp.dailyWage)}/day`}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{formatINR(emp.advanceBalance)}</td>
                      <td className="px-4 py-3 font-medium">
                        {emp.active ? (
                          <span className="text-emerald-700 dark:text-emerald-400">Active</span>
                        ) : (
                          <span className="text-slate-400">Inactive</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onToggleEmployeeActive(emp.id, !emp.active)}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {emp.active ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {subTab === 'attendance' && (
        <div className="space-y-6">
          {/* Self Check-in / Check-out */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600" aria-hidden="true" />
                My Duty Attendance ({formatIndianDate(today)})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Active Shift: {nowShift.shift} · {myTodayAttendance ? `Checked in at ${myTodayAttendance.checkInTime}` : 'Not checked in yet'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!myTodayAttendance ? (
                <button
                  type="button"
                  onClick={() =>
                    onMarkAttendance({
                      employeeId: user.employeeId || user.id,
                      employeeName: user.name,
                      date: today,
                      shift: nowShift.shift,
                      checkInTime: new Date().toTimeString().slice(0, 5),
                      status: 'PRESENT',
                    })
                  }
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
                >
                  Self Check-In Now
                </button>
              ) : !myTodayAttendance.checkOutTime ? (
                <button
                  type="button"
                  onClick={() => onCheckOut(myTodayAttendance.id)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-700 text-white cursor-pointer"
                >
                  Self Check-Out Now
                </button>
              ) : (
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Checked Out ({myTodayAttendance.checkOutTime})
                </span>
              )}
            </div>
          </section>

          {canManageAtt && (
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Manager / Supervisor Attendance Entry &amp; Correction
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const emp = db.employees.find((x) => x.id === attEmpId);
                  if (!emp) return;
                  await onMarkAttendance({
                    employeeId: emp.id,
                    employeeName: emp.name,
                    date: today,
                    shift: emp.dutyShift,
                    checkInTime: new Date().toTimeString().slice(0, 5),
                    status: attStatus,
                    correctionNote: attNote || undefined,
                  });
                  setAttNote('');
                }}
                className="grid grid-cols-1 sm:grid-cols-4 gap-3"
              >
                <select
                  value={attEmpId}
                  onChange={(e) => setAttEmpId(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {db.employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </select>
                <select
                  value={attStatus}
                  onChange={(e) => setAttStatus(e.target.value as 'PRESENT' | 'HALF_DAY' | 'ABSENT' | 'LEAVE')}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="PRESENT">Present</option>
                  <option value="HALF_DAY">Half Day</option>
                  <option value="ABSENT">Absent</option>
                  <option value="LEAVE">Leave</option>
                </select>
                <input
                  type="text"
                  placeholder="Correction note (optional)"
                  value={attNote}
                  onChange={(e) => setAttNote(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  className="py-2 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Mark Attendance
                </button>
              </form>
            </section>
          )}

          {/* Attendance Log */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Attendance &amp; Correction History</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Employee</th>
                    <th className="px-4 py-2.5 font-semibold">Date &amp; Shift</th>
                    <th className="px-4 py-2.5 font-semibold">In / Out</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold">Marked By / Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {db.attendance.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">{a.employeeName}</td>
                      <td className="px-4 py-2.5">{formatIndianDate(a.date)} · {a.shift}</td>
                      <td className="px-4 py-2.5 font-mono">{a.checkInTime} – {a.checkOutTime || 'On Duty'}</td>
                      <td className="px-4 py-2.5 font-semibold text-blue-700 dark:text-blue-400">{a.status}</td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                        {a.markedBy}{a.correctionNote ? ` · ${a.correctionNote}` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {subTab === 'shifts' && canManageShifts && (
        <div className="space-y-6">
          {/* Shift Schedule Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {db.shifts.map((sh) => (
              <div key={sh.code} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {lang === 'hi' ? sh.nameHi : sh.nameEn}
                  </span>
                  {nowShift.shift === sh.code && (
                    <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">Active Now</span>
                  )}
                </div>
                <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
                  {sh.startTime} – {sh.endTime} {sh.crossesMidnight ? '(Crosses Midnight)' : ''}
                </div>
              </div>
            ))}
          </div>

          {/* Submit Shift Handover */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-blue-600" aria-hidden="true" />
              Create Shift Handover Report
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const petrol = db.tanks.find((x) => x.fuelType === 'PETROL')?.estimatedStockLitres ?? 0;
                const diesel = db.tanks.find((x) => x.fuelType === 'DIESEL')?.estimatedStockLitres ?? 0;
                const power = db.tanks.find((x) => x.fuelType === 'POWER_PETROL')?.estimatedStockLitres ?? 0;
                await onSubmitHandover({
                  shiftDate: shDate,
                  shift: shShift,
                  outgoingSupervisor: user.name,
                  incomingSupervisor: shIncoming,
                  totalSalesAmount: shiftTotal,
                  cashCollected: shiftPay.CASH,
                  upiCollected: shiftPay.UPI,
                  cardCollected: shiftPay.DEBIT_CARD + shiftPay.CREDIT_CARD,
                  petrolClosingStock: petrol,
                  dieselClosingStock: diesel,
                  powerClosingStock: power,
                  staffOnDuty: db.attendance.filter((a) => a.date === shDate && a.shift === shShift).map((a) => a.employeeName),
                  pendingIssues: shIssues,
                });
                setShIssues('');
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              <input
                type="date"
                value={shDate}
                onChange={(e) => setShDate(e.target.value)}
                className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <select
                value={shShift}
                onChange={(e) => setShShift(e.target.value as ShiftCode)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="MORNING">Morning (06:00–14:00)</option>
                <option value="EVENING">Evening (14:00–22:00)</option>
                <option value="NIGHT">Night (22:00–06:00)</option>
              </select>
              <input
                type="text"
                required
                placeholder="Incoming Supervisor / Manager"
                value={shIncoming}
                onChange={(e) => setShIncoming(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <div className="sm:col-span-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs flex flex-wrap gap-4">
                <span>Shift Sales: <strong className="font-mono">{formatINR(shiftTotal)}</strong></span>
                <span>Cash: <strong className="font-mono">{formatINR(shiftPay.CASH)}</strong></span>
                <span>UPI: <strong className="font-mono">{formatINR(shiftPay.UPI)}</strong></span>
                <span>Cards: <strong className="font-mono">{formatINR(shiftPay.DEBIT_CARD + shiftPay.CREDIT_CARD)}</strong></span>
              </div>
              <input
                type="text"
                placeholder="Pending operational issues or notes"
                value={shIssues}
                onChange={(e) => setShIssues(e.target.value)}
                className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                className="py-2 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
              >
                Submit Handover Report
              </button>
            </form>
          </section>

          {/* Handover History */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Shift Handover Log</h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {db.shiftHandovers.map((sh) => (
                <div key={sh.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {formatIndianDate(sh.shiftDate)} · {sh.shift} · {formatINR(sh.totalSalesAmount)}
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      {sh.outgoingSupervisor} → {sh.incomingSupervisor} · Cash {formatINR(sh.cashCollected)} · UPI {formatINR(sh.upiCollected)}
                    </div>
                    {sh.pendingIssues && (
                      <div className="text-slate-500 dark:text-slate-400">Note: {sh.pendingIssues}</div>
                    )}
                  </div>
                  {canApprove && sh.status === 'PENDING' ? (
                    <button
                      type="button"
                      onClick={() => onConfirmHandover(sh.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer shrink-0"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Confirm Handover
                    </button>
                  ) : (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {sh.status} {sh.confirmedBy ? `· ${sh.confirmedBy}` : ''}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
