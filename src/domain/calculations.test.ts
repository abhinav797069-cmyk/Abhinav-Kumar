import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregatePaymentsByMethod,
  calculateCashReconciliation,
  calculateEmployeeSalary,
  calculateFuelSale,
  calculateProfitAndLoss,
  calculateTankVariance,
  formatINR,
  hasPermission,
  isTankLowStock,
  resolveShiftAndBusinessDate,
} from './calculations';
import type { ExpenseRecord, FuelSaleRecord, FuelTypeConfig, TankRecord } from './types';

test('calculateFuelSale computes quantity and rounded INR total', () => {
  const res = calculateFuelSale(10240.5, 10290.75, 96.72);
  assert.equal(res.valid, true);
  assert.equal(res.quantitySold, 50.25);
  assert.equal(res.totalAmount, 4860.18);
});

test('calculateFuelSale rejects closing meter below opening meter', () => {
  const res = calculateFuelSale(500, 490, 96);
  assert.equal(res.valid, false);
  assert.match(res.error ?? '', /less than opening/);
});

test('resolveShiftAndBusinessDate handles night shift across midnight', () => {
  const morning = resolveShiftAndBusinessDate(new Date('2026-12-15T09:30:00'));
  assert.deepEqual(morning, { shift: 'MORNING', businessDate: '2026-12-15' });

  const evening = resolveShiftAndBusinessDate(new Date('2026-12-15T17:45:00'));
  assert.deepEqual(evening, { shift: 'EVENING', businessDate: '2026-12-15' });

  const nightBeforeMidnight = resolveShiftAndBusinessDate(new Date('2026-12-15T23:15:00'));
  assert.deepEqual(nightBeforeMidnight, { shift: 'NIGHT', businessDate: '2026-12-15' });

  const nightAfterMidnight = resolveShiftAndBusinessDate(new Date('2026-12-16T02:20:00'));
  assert.deepEqual(nightAfterMidnight, { shift: 'NIGHT', businessDate: '2026-12-15' });
});

test('calculateCashReconciliation detects shortage, excess, and match', () => {
  assert.deepEqual(calculateCashReconciliation(15000, 14850), {
    variance: -150,
    status: 'SHORTAGE',
  });
  assert.deepEqual(calculateCashReconciliation(15000, 15200.5), {
    variance: 200.5,
    status: 'EXCESS',
  });
  assert.deepEqual(calculateCashReconciliation(15000, 15000), {
    variance: 0,
    status: 'MATCHED',
  });
});

test('calculateProfitAndLoss keeps sales revenue distinct from net profit', () => {
  const fuelTypes: FuelTypeConfig[] = [
    {
      code: 'PETROL',
      nameEn: 'Petrol',
      nameHi: 'पेट्रोल',
      sellingPricePerLitre: 100,
      purchaseCostPerLitre: 94,
      updatedAt: '2026-12-15T00:00:00Z',
    },
  ];
  const sales: FuelSaleRecord[] = [
    {
      id: 's1',
      clientMutationId: 'm1',
      timestamp: '2026-12-15T10:00:00Z',
      businessDate: '2026-12-15',
      fuelType: 'PETROL',
      nozzleId: 'n1',
      nozzleLabel: 'N1',
      openingMeter: 100,
      closingMeter: 200,
      quantityLitres: 100,
      pricePerLitre: 100,
      totalAmount: 10000,
      paymentMethod: 'CASH',
      operatorId: 'op1',
      operatorName: 'Op',
      shift: 'MORNING',
      approvalStatus: 'APPROVED',
      editHistory: [],
      syncState: 'SYNCED',
      updatedAt: '2026-12-15T10:00:00Z',
    },
  ];
  const expenses: ExpenseRecord[] = [
    {
      id: 'e1',
      clientMutationId: 'em1',
      date: '2026-12-15',
      category: 'ELECTRICITY_BILL',
      amount: 250,
      description: 'Meter bill',
      paymentMethod: 'UPI',
      submittedBy: 'Manager',
      approvalStatus: 'APPROVED',
      approvalLevelRequired: 'MANAGER',
      syncState: 'SYNCED',
      updatedAt: '2026-12-15T11:00:00Z',
    },
    {
      id: 'e2',
      clientMutationId: 'em2',
      date: '2026-12-15',
      category: 'OTHER',
      amount: 500,
      description: 'Pending expense should not count',
      paymentMethod: 'CASH',
      submittedBy: 'Manager',
      approvalStatus: 'PENDING',
      approvalLevelRequired: 'MANAGER',
      syncState: 'SYNCED',
      updatedAt: '2026-12-15T11:00:00Z',
    },
  ];

  const pnl = calculateProfitAndLoss(sales, fuelTypes, expenses, 100);
  assert.equal(pnl.totalSalesRevenue, 10000);
  assert.equal(pnl.fuelPurchaseCost, 9400);
  assert.equal(pnl.estimatedGrossProfit, 600);
  assert.equal(pnl.operatingExpenses, 250);
  assert.equal(pnl.otherConfiguredCosts, 100);
  assert.equal(pnl.netProfitLoss, 250);
});

test('tank variance and low stock alerts behave accurately', () => {
  const tank: TankRecord = {
    id: 't1',
    name: 'Tank 1 Petrol',
    fuelType: 'PETROL',
    capacityLitres: 15000,
    lowStockThresholdLitres: 2500,
    openingStockLitres: 3000,
    estimatedStockLitres: 2400,
    physicalMeasuredLitres: 2385,
    physicalMeasuredAt: '2026-12-15T12:00:00Z',
    updatedAt: '2026-12-15T12:00:00Z',
  };
  assert.equal(calculateTankVariance(tank), -15);
  assert.equal(isTankLowStock(tank), true);
});

test('salary calculation handles monthly and daily wage with advance deduction', () => {
  const monthly = calculateEmployeeSalary('MONTHLY', 18000, 0, 25, 30, 1000);
  assert.equal(monthly.grossPay, 15000);
  assert.equal(monthly.netPayable, 14000);

  const daily = calculateEmployeeSalary('DAILY', 0, 550, 20, 30, 500);
  assert.equal(daily.grossPay, 11000);
  assert.equal(daily.netPayable, 10500);
});

test('RBAC isolates Customer from internal financial and employee access', () => {
  assert.equal(hasPermission('CUSTOMER', 'CUSTOMER_PORTAL'), true);
  assert.equal(hasPermission('CUSTOMER', 'VIEW_PROFIT_LOSS'), false);
  assert.equal(hasPermission('CUSTOMER', 'MANAGE_EMPLOYEES'), false);
  assert.equal(hasPermission('OWNER', 'APPROVE_EXPENSE_OWNER'), true);
  assert.equal(hasPermission('OPERATOR', 'APPROVE_SALES'), false);
});

test('aggregatePaymentsByMethod sums non-rejected sales', () => {
  const base: Omit<FuelSaleRecord, 'id' | 'paymentMethod' | 'totalAmount' | 'approvalStatus'> = {
    clientMutationId: 'c1',
    timestamp: '2026-12-15T10:00:00Z',
    businessDate: '2026-12-15',
    fuelType: 'PETROL',
    nozzleId: 'n1',
    nozzleLabel: 'N1',
    openingMeter: 0,
    closingMeter: 10,
    quantityLitres: 10,
    pricePerLitre: 100,
    operatorId: 'op1',
    operatorName: 'Op',
    shift: 'MORNING',
    editHistory: [],
    syncState: 'SYNCED',
    updatedAt: '2026-12-15T10:00:00Z',
  };
  const totals = aggregatePaymentsByMethod([
    { ...base, id: '1', paymentMethod: 'CASH', totalAmount: 1200, approvalStatus: 'APPROVED' },
    { ...base, id: '2', paymentMethod: 'UPI', totalAmount: 800, approvalStatus: 'PENDING' },
    { ...base, id: '3', paymentMethod: 'CASH', totalAmount: 500, approvalStatus: 'REJECTED' },
  ]);
  assert.equal(totals.CASH, 1200);
  assert.equal(totals.UPI, 800);
  assert.equal(totals.DEBIT_CARD, 0);
  assert.equal(totals.CREDIT_CARD, 0);
});

test('formatINR formats Indian Rupee grouping', () => {
  assert.match(formatINR(125450.5), /1,25,450\.50/);
});
