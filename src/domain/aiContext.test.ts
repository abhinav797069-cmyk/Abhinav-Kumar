import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRoleScopedAiSummary,
  normalizeScannedReceipt,
  parseDataUrlImage,
} from './aiContext';
import { createDemoSeedDatabase } from './demoSeed';

test('Customer AI summary strictly excludes internal financials, tanks, and salaries', () => {
  const db = createDemoSeedDatabase();
  const customer = db.users.find((u) => u.role === 'CUSTOMER')!;
  const redactedForCustomer = {
    ...db,
    employees: [],
    salaries: [],
    sales: [],
    tanks: [],
    expenses: [],
    dailyClosings: [],
    auditLogs: [],
    fuelTypes: db.fuelTypes.map((f) => ({ ...f, purchaseCostPerLitre: 0 })),
  };

  const summary = buildRoleScopedAiSummary(redactedForCustomer, customer);
  assert.equal(summary.role, 'CUSTOMER');
  assert.equal('todayProfitAndLoss' in summary, false);
  assert.equal('salariesSummary' in summary, false);
  assert.equal('tanks' in summary, false);
  assert.equal('todaySalesSummary' in summary, false);
  assert.ok(Array.isArray(summary.fuelRates));
  assert.ok(Array.isArray(summary.myReceipts));
});

test('Operator AI summary excludes Profit & Loss and salary payroll details', () => {
  const db = createDemoSeedDatabase();
  const operator = db.users.find((u) => u.role === 'OPERATOR')!;
  const summary = buildRoleScopedAiSummary(db, operator);

  assert.equal(summary.role, 'OPERATOR');
  assert.equal('todayProfitAndLoss' in summary, false);
  assert.equal('salariesSummary' in summary, false);
  assert.equal('expensesSummary' in summary, false);
  assert.ok('todaySalesSummary' in summary);
});

test('Owner AI summary includes sales, tank alerts, P&L, and salary summary', () => {
  const db = createDemoSeedDatabase();
  const owner = db.users.find((u) => u.role === 'OWNER')!;
  const summary = buildRoleScopedAiSummary(db, owner);

  assert.equal(summary.role, 'OWNER');
  assert.ok('todayProfitAndLoss' in summary);
  assert.ok('salariesSummary' in summary);
  assert.ok('tanks' in summary);
  assert.ok('todaySalesSummary' in summary);
});

test('parseDataUrlImage validates image MIME types and normalizes image/jpg', () => {
  const valid = parseDataUrlImage('data:image/jpg;base64,aGVsbG8=');
  assert.deepEqual(valid, { mimeType: 'image/jpeg', base64Data: 'aGVsbG8=' });

  const invalid = parseDataUrlImage('data:text/plain;base64,aGVsbG8=');
  assert.equal(invalid, null);
});

test('normalizeScannedReceipt coerces unknown category and payment method safely', () => {
  const normalized = normalizeScannedReceipt({
    amount: 1450.555,
    category: 'UNKNOWN_CAT',
    description: '  Pump nozzle cleaning bill  ',
    paymentMethod: 'UPI',
    date: '2026-12-14',
  });

  assert.equal(normalized.amount, 1450.56);
  assert.equal(normalized.category, 'OTHER');
  assert.equal(normalized.paymentMethod, 'UPI');
  assert.equal(normalized.description, 'Pump nozzle cleaning bill');
  assert.equal(normalized.date, '2026-12-14');
});
