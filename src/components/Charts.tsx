import React from 'react';
import { formatINR, formatLitres } from '../domain/calculations';
import type { FuelCode, PaymentMethod, TankRecord } from '../domain/types';

interface FuelBarDatum {
  fuelType: FuelCode;
  label: string;
  litres: number;
  amount: number;
}

export const FuelSalesChart: React.FC<{ data: FuelBarDatum[] }> = ({ data }) => {
  const maxAmount = Math.max(1, ...data.map((d) => d.amount));
  const colorMap: Record<FuelCode, string> = {
    PETROL: 'bg-blue-600 dark:bg-blue-500',
    DIESEL: 'bg-sky-500 dark:bg-sky-400',
    POWER_PETROL: 'bg-indigo-600 dark:bg-indigo-400',
  };

  return (
    <div className="space-y-3.5">
      {data.map((item) => {
        const pct = Math.max(4, Math.round((item.amount / maxAmount) * 100));
        return (
          <div key={item.fuelType} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-800 dark:text-slate-200">{item.label}</span>
              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {formatLitres(item.litres)} · <strong className="text-slate-900 dark:text-white">{formatINR(item.amount)}</strong>
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${colorMap[item.fuelType]}`}
                style={{ width: `${item.amount === 0 ? 0 : pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const PaymentMixChart: React.FC<{
  totals: Record<PaymentMethod, number>;
  labels: Record<PaymentMethod, string>;
}> = ({ totals, labels }) => {
  const grandTotal = Math.max(
    1,
    totals.CASH + totals.UPI + totals.DEBIT_CARD + totals.CREDIT_CARD
  );
  const items: { key: PaymentMethod; color: string }[] = [
    { key: 'CASH', color: 'bg-blue-700' },
    { key: 'UPI', color: 'bg-sky-500' },
    { key: 'DEBIT_CARD', color: 'bg-indigo-500' },
    { key: 'CREDIT_CARD', color: 'bg-slate-500' },
  ];

  return (
    <div className="space-y-4">
      <div className="h-3.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
        {items.map((item) => {
          const pct = (totals[item.key] / grandTotal) * 100;
          if (pct <= 0) return null;
          return <div key={item.key} className={item.color} style={{ width: `${pct}%` }} />;
        })}
      </div>
      <div className="grid grid-cols-2 gap-3 text-xs">
        {items.map((item) => (
          <div key={item.key} className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
            <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <span className={`w-2.5 h-2.5 rounded-sm ${item.color}`} />
              {labels[item.key]}
            </span>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
              {formatINR(totals[item.key])}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const TankGaugeCard: React.FC<{ tank: TankRecord; lowLabel: string }> = ({ tank, lowLabel }) => {
  const cap = tank.capacityLitres > 0 ? tank.capacityLitres : Math.max(10000, tank.estimatedStockLitres * 1.4);
  const pct = Math.min(100, Math.max(0, Math.round((tank.estimatedStockLitres / cap) * 100)));
  const isLow = tank.lowStockThresholdLitres > 0 && tank.estimatedStockLitres <= tank.lowStockThresholdLitres;
  const variance =
    tank.physicalMeasuredLitres !== null
      ? Math.round((tank.physicalMeasuredLitres - tank.estimatedStockLitres) * 100) / 100
      : null;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{tank.name}</h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Capacity: {tank.capacityLitres > 0 ? formatLitres(tank.capacityLitres) : 'Not Configured'} · Alert &le; {formatLitres(tank.lowStockThresholdLitres)}
          </p>
        </div>
        {isLow && (
          <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
            {lowLabel}
          </span>
        )}
      </div>

      <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full ${isLow ? 'bg-rose-600' : 'bg-blue-600'}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
        <div>
          <div className="text-slate-500 dark:text-slate-400">Estimated Stock</div>
          <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
            {formatLitres(tank.estimatedStockLitres)}
          </div>
        </div>
        <div>
          <div className="text-slate-500 dark:text-slate-400">Physical Dip</div>
          <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
            {tank.physicalMeasuredLitres !== null ? formatLitres(tank.physicalMeasuredLitres) : 'Not Recorded'}
          </div>
        </div>
        <div>
          <div className="text-slate-500 dark:text-slate-400">Dip Variance</div>
          <div
            className={`font-mono tabular-nums font-semibold ${
              variance === null
                ? 'text-slate-400'
                : Math.abs(variance) > 50
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {variance === null ? '—' : `${variance >= 0 ? '+' : ''}${variance} L`}
          </div>
        </div>
      </div>
    </div>
  );
};
