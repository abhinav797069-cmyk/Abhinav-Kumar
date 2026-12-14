import React, { useMemo, useState } from 'react';
import { Check, Edit3, Fuel, Gauge, History, Plus, X } from 'lucide-react';
import type {
  FuelCode,
  FuelManagerDatabase,
  FuelSaleRecord,
  PaymentMethod,
  ShiftCode,
  UserAccount,
} from '../../domain/types';
import {
  calculateFuelSale,
  formatINR,
  formatIndianDateTime,
  formatLitres,
  hasPermission,
  resolveShiftAndBusinessDate,
} from '../../domain/calculations';
import { TankGaugeCard } from '../Charts';
import { t, type Language } from '../../i18n/translations';

interface SalesStockViewProps {
  lang: Language;
  user: UserAccount;
  db: FuelManagerDatabase;
  initialSubTab?: 'sales' | 'stock';
  onCreateSale: (payload: {
    fuelType: FuelCode;
    nozzleId: string;
    nozzleLabel: string;
    openingMeter: number;
    closingMeter: number;
    pricePerLitre: number;
    paymentMethod: PaymentMethod;
    shift: ShiftCode;
    businessDate: string;
  }) => Promise<void>;
  onApproveSale: (id: string, status: 'APPROVED' | 'REJECTED') => Promise<void>;
  onEditSale: (
    id: string,
    payload: { openingMeter: number; closingMeter: number; paymentMethod: PaymentMethod; note: string }
  ) => Promise<void>;
  onRecordDelivery: (payload: {
    tankId: string;
    invoiceNumber: string;
    supplierName: string;
    quantityLitres: number;
    purchaseRatePerLitre: number;
  }) => Promise<void>;
  onRecordPhysicalDip: (tankId: string, physicalMeasuredLitres: number) => Promise<void>;
  onConfigureTank: (
    tankId: string,
    payload: { capacityLitres: number; lowStockThresholdLitres: number; adjustmentDelta?: number; adjustmentNote?: string }
  ) => Promise<void>;
}

export const SalesStockView: React.FC<SalesStockViewProps> = ({
  lang,
  user,
  db,
  initialSubTab = 'sales',
  onCreateSale,
  onApproveSale,
  onEditSale,
  onRecordDelivery,
  onRecordPhysicalDip,
  onConfigureTank,
}) => {
  const [subTab, setSubTab] = useState<'sales' | 'stock'>(initialSubTab);

  // Sales entry state
  const defaultNozzle = db.nozzles[0];
  const shiftInfo = useMemo(() => resolveShiftAndBusinessDate(new Date()), []);
  const [nozzleId, setNozzleId] = useState(defaultNozzle?.id || '');
  const selectedNozzle = db.nozzles.find((n) => n.id === nozzleId) || defaultNozzle;
  const fuelType: FuelCode = selectedNozzle?.fuelType || 'PETROL';
  const defaultRate =
    db.fuelTypes.find((f) => f.code === fuelType)?.sellingPricePerLitre ?? 96.72;

  const [openingMeter, setOpeningMeter] = useState(String(selectedNozzle?.currentMeterReading ?? 0));
  const [closingMeter, setClosingMeter] = useState(String((selectedNozzle?.currentMeterReading ?? 0) + 125));
  const [pricePerLitre, setPricePerLitre] = useState(String(defaultRate));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [shift, setShift] = useState<ShiftCode>(shiftInfo.shift);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [saleBusy, setSaleBusy] = useState(false);

  // Edit sale modal
  const [editingSale, setEditingSale] = useState<FuelSaleRecord | null>(null);
  const [editOpen, setEditOpen] = useState('');
  const [editClose, setEditClose] = useState('');
  const [editPay, setEditPay] = useState<PaymentMethod>('CASH');
  const [editNote, setEditNote] = useState('');

  // Stock & Tank states
  const [delTankId, setDelTankId] = useState(db.tanks[0]?.id || '');
  const [delInvoice, setDelInvoice] = useState('');
  const [delSupplier, setDelSupplier] = useState('');
  const [delQty, setDelQty] = useState('');
  const [delRate, setDelRate] = useState('91.85');

  const [dipTankId, setDipTankId] = useState(db.tanks[0]?.id || '');
  const [dipVal, setDipVal] = useState('');

  const [cfgTankId, setCfgTankId] = useState(db.tanks[0]?.id || '');
  const [cfgCap, setCfgCap] = useState(String(db.tanks[0]?.capacityLitres ?? 0));
  const [cfgThresh, setCfgThresh] = useState(String(db.tanks[0]?.lowStockThresholdLitres ?? 2000));
  const [cfgAdj, setCfgAdj] = useState('0');
  const [cfgNote, setCfgNote] = useState('');

  const canManageStock = hasPermission(user.role, 'MANAGE_STOCK');
  const canConfigureTanks = hasPermission(user.role, 'CONFIGURE_TANKS');
  const canApproveSales = hasPermission(user.role, 'APPROVE_SALES');

  const calc = calculateFuelSale(Number(openingMeter), Number(closingMeter), Number(pricePerLitre));

  const handleNozzleChange = (nextId: string) => {
    setNozzleId(nextId);
    const noz = db.nozzles.find((n) => n.id === nextId);
    if (noz) {
      setOpeningMeter(String(noz.currentMeterReading));
      setClosingMeter(String(noz.currentMeterReading + 100));
      const rate = db.fuelTypes.find((f) => f.code === noz.fuelType)?.sellingPricePerLitre;
      if (rate) setPricePerLitre(String(rate));
    }
  };

  const handleSaleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaleError(null);
    if (!calc.valid) {
      setSaleError(calc.error || 'Invalid readings');
      return;
    }
    setSaleBusy(true);
    try {
      await onCreateSale({
        fuelType,
        nozzleId: selectedNozzle?.id || 'noz-1',
        nozzleLabel: `${selectedNozzle?.nozzleNumber || 'N1'} (${t(lang, fuelType)})`,
        openingMeter: Number(openingMeter),
        closingMeter: Number(closingMeter),
        pricePerLitre: Number(pricePerLitre),
        paymentMethod,
        shift,
        businessDate: shiftInfo.businessDate,
      });
      setOpeningMeter(closingMeter);
      setClosingMeter(String(Number(closingMeter) + 50));
    } catch (err) {
      setSaleError(err instanceof Error ? err.message : 'Failed to log sale');
    } finally {
      setSaleBusy(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSale) return;
    await onEditSale(editingSale.id, {
      openingMeter: Number(editOpen),
      closingMeter: Number(editClose),
      paymentMethod: editPay,
      note: editNote || 'Corrected reading',
    });
    setEditingSale(null);
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation switcher */}
      {canManageStock && (
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setSubTab('sales')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'sales'
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t(lang, 'navSales')}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('stock')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'stock'
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t(lang, 'navStock')}
          </button>
        </div>
      )}

      {subTab === 'sales' || !canManageStock ? (
        <div className="space-y-6">
          {/* New Sale Entry Form */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Gauge className="w-4 h-4 text-blue-600" aria-hidden="true" />
                Fuel Sale &amp; Nozzle Meter Reading Entry
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Manual meter entry · Requires Manager verification
              </span>
            </div>

            {saleError && (
              <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {saleError}
              </div>
            )}

            <form onSubmit={handleSaleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="sale-nozzle" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nozzle &amp; Fuel Type
                </label>
                <select
                  id="sale-nozzle"
                  value={nozzleId}
                  onChange={(e) => handleNozzleChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {db.nozzles.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.nozzleNumber} · {t(lang, n.fuelType)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="sale-shift" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Shift
                </label>
                <select
                  id="sale-shift"
                  value={shift}
                  onChange={(e) => setShift(e.target.value as ShiftCode)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="MORNING">{t(lang, 'MORNING')}</option>
                  <option value="EVENING">{t(lang, 'EVENING')}</option>
                  <option value="NIGHT">{t(lang, 'NIGHT')}</option>
                </select>
              </div>

              <div>
                <label htmlFor="sale-open" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Opening Meter (L)
                </label>
                <input
                  id="sale-open"
                  type="number"
                  step="0.01"
                  required
                  value={openingMeter}
                  onChange={(e) => setOpeningMeter(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="sale-close" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Closing Meter (L)
                </label>
                <input
                  id="sale-close"
                  type="number"
                  step="0.01"
                  required
                  value={closingMeter}
                  onChange={(e) => setClosingMeter(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="sale-rate" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Price / Litre (₹)
                </label>
                <input
                  id="sale-rate"
                  type="number"
                  step="0.01"
                  required
                  value={pricePerLitre}
                  onChange={(e) => setPricePerLitre(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="sale-pay" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Payment Method
                </label>
                <select
                  id="sale-pay"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="CASH">{t(lang, 'CASH')}</option>
                  <option value="UPI">{t(lang, 'UPI')}</option>
                  <option value="DEBIT_CARD">{t(lang, 'DEBIT_CARD')}</option>
                  <option value="CREDIT_CARD">{t(lang, 'CREDIT_CARD')}</option>
                </select>
              </div>

              {/* Automatic Calculation Readout */}
              <div className="sm:col-span-2 flex items-center justify-between rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 px-4 py-2">
                <div>
                  <div className="text-[11px] text-blue-700 dark:text-blue-300">Auto-Calculated</div>
                  <div className="text-sm font-mono font-bold text-slate-900 dark:text-white">
                    {calc.valid ? `${formatLitres(calc.quantitySold)} · ${formatINR(calc.totalAmount)}` : 'Invalid range'}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={saleBusy || !calc.valid}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  {saleBusy ? 'Saving...' : 'Submit Sale'}
                </button>
              </div>
            </form>
          </section>

          {/* Sales Ledger Table */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Sales Ledger &amp; Approval Audit Trail
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {db.sales.length} records
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Date &amp; Shift</th>
                    <th className="px-4 py-3 font-semibold">Nozzle</th>
                    <th className="px-4 py-3 font-semibold text-right">Meters</th>
                    <th className="px-4 py-3 font-semibold text-right">Qty (L)</th>
                    <th className="px-4 py-3 font-semibold text-right">Amount (₹)</th>
                    <th className="px-4 py-3 font-semibold">Payment</th>
                    <th className="px-4 py-3 font-semibold">Status &amp; Sync</th>
                    {canApproveSales && <th className="px-4 py-3 font-semibold text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {db.sales.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-white">{formatIndianDateTime(s.timestamp)}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{s.shift} · {s.operatorName}</div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">{s.nozzleLabel}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {s.openingMeter} → {s.closingMeter}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {s.quantityLitres.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {formatINR(s.totalAmount)}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{t(lang, s.paymentMethod)}</td>
                      <td className="px-4 py-3">
                        <div
                          className={`font-semibold ${
                            s.approvalStatus === 'APPROVED'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : s.approvalStatus === 'REJECTED'
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {s.approvalStatus}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {s.syncState === 'PENDING_SYNC' ? 'Queued Offline' : 'Synced'}
                          {s.editHistory.length > 0 ? ` · Edited (${s.editHistory.length})` : ''}
                        </div>
                      </td>
                      {canApproveSales && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {s.approvalStatus === 'PENDING' && s.syncState !== 'PENDING_SYNC' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onApproveSale(s.id, 'APPROVED')}
                                  className="p-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                                  aria-label={`Approve sale ${s.id}`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onApproveSale(s.id, 'REJECTED')}
                                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-rose-600 cursor-pointer"
                                  aria-label={`Reject sale ${s.id}`}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {s.syncState !== 'PENDING_SYNC' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSale(s);
                                  setEditOpen(String(s.openingMeter));
                                  setEditClose(String(s.closingMeter));
                                  setEditPay(s.paymentMethod);
                                  setEditNote('');
                                }}
                                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                aria-label={`Edit sale ${s.id}`}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        /* STOCK & TANKS TAB */
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {db.tanks.map((tank) => (
              <TankGaugeCard key={tank.id} tank={tank} lowLabel={t(lang, 'lowStockAlert')} />
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Fuel Delivery Entry */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Fuel className="w-4 h-4 text-blue-600" aria-hidden="true" />
                Record Fuel Tanker Delivery
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onRecordDelivery({
                    tankId: delTankId,
                    invoiceNumber: delInvoice,
                    supplierName: delSupplier,
                    quantityLitres: Number(delQty),
                    purchaseRatePerLitre: Number(delRate),
                  });
                  setDelInvoice('');
                  setDelQty('');
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Target Tank</label>
                  <select
                    value={delTankId}
                    onChange={(e) => setDelTankId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {db.tanks.map((tk) => (
                      <option key={tk.id} value={tk.id}>{tk.name}</option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Invoice Number"
                  value={delInvoice}
                  onChange={(e) => setDelInvoice(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  required
                  placeholder="Supplier / Depot"
                  value={delSupplier}
                  onChange={(e) => setDelSupplier(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Quantity (Litres)"
                  value={delQty}
                  onChange={(e) => setDelQty(e.target.value)}
                  className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Purchase Rate (₹/L)"
                  value={delRate}
                  onChange={(e) => setDelRate(e.target.value)}
                  className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Add Fuel Delivery to Estimated Stock
                </button>
              </form>
            </section>

            {/* Physical Stock Dip Measurement (Distinct from Estimated) */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Physical Dip Measurement (Separate from Estimated Book Stock)
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onRecordPhysicalDip(dipTankId, Number(dipVal));
                  setDipVal('');
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={dipTankId}
                    onChange={(e) => setDipTankId(e.target.value)}
                    className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {db.tanks.map((tk) => (
                      <option key={tk.id} value={tk.id}>{tk.name}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="Measured Dip Stock (L)"
                    value={dipVal}
                    onChange={(e) => setDipVal(e.target.value)}
                    className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 px-4 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 text-xs font-semibold cursor-pointer"
                >
                  Record Physical Dip Reading
                </button>
              </form>

              {canConfigureTanks && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await onConfigureTank(cfgTankId, {
                      capacityLitres: Number(cfgCap),
                      lowStockThresholdLitres: Number(cfgThresh),
                      adjustmentDelta: Number(cfgAdj),
                      adjustmentNote: cfgNote,
                    });
                    setCfgAdj('0');
                    setCfgNote('');
                  }}
                  className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5"
                >
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Owner Tank Capacity, Alert Threshold &amp; Stock Adjustment
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <select
                      value={cfgTankId}
                      onChange={(e) => {
                        const tk = db.tanks.find((x) => x.id === e.target.value);
                        setCfgTankId(e.target.value);
                        if (tk) {
                          setCfgCap(String(tk.capacityLitres));
                          setCfgThresh(String(tk.lowStockThresholdLitres));
                        }
                      }}
                      className="px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {db.tanks.map((tk) => (
                        <option key={tk.id} value={tk.id}>{tk.fuelType}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      placeholder="Capacity (L)"
                      value={cfgCap}
                      onChange={(e) => setCfgCap(e.target.value)}
                      className="px-2 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      type="number"
                      placeholder="Alert Limit (L)"
                      value={cfgThresh}
                      onChange={(e) => setCfgThresh(e.target.value)}
                      className="px-2 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      type="number"
                      placeholder="Adj +/- (L)"
                      value={cfgAdj}
                      onChange={(e) => setCfgAdj(e.target.value)}
                      className="px-2 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Adjustment reason (optional)"
                      value={cfgNote}
                      onChange={(e) => setCfgNote(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Update Tank
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>

          {/* Stock History */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <History className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Stock Transaction History</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                    <th className="px-4 py-2.5 font-semibold">Fuel</th>
                    <th className="px-4 py-2.5 font-semibold">Type</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Delta (L)</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Balance (L)</th>
                    <th className="px-4 py-2.5 font-semibold">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {db.stockTransactions.slice(0, 15).map((st) => (
                    <tr key={st.id}>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{formatIndianDateTime(st.timestamp)}</td>
                      <td className="px-4 py-2.5 font-medium">{st.fuelType}</td>
                      <td className="px-4 py-2.5">{st.type}</td>
                      <td className={`px-4 py-2.5 text-right font-mono font-semibold ${st.litresDelta >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                        {st.litresDelta >= 0 ? `+${st.litresDelta}` : st.litresDelta}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">{st.balanceAfterLitres}</td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{st.note} · {st.recordedBy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Edit Sale Modal (with mandatory Audit Note) */}
      {editingSale && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleSaveEdit} className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Edit Sale Record ({editingSale.nozzleLabel})
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Opening Meter</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={editOpen}
                  onChange={(e) => setEditOpen(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Closing Meter</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={editClose}
                  onChange={(e) => setEditClose(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Payment Method</label>
              <select
                value={editPay}
                onChange={(e) => setEditPay(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="DEBIT_CARD">Debit Card</option>
                <option value="CREDIT_CARD">Credit Card</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Audit Reason</label>
              <input
                type="text"
                required
                placeholder="Reason for modifying reading"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingSale(null)} className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
                {t(lang, 'cancel')}
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white cursor-pointer">
                {t(lang, 'save')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
