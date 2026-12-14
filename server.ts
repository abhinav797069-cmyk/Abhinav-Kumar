import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import dotenv from 'dotenv';
import JSZip from 'jszip';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  buildRoleScopedAiSummary,
  normalizeScannedReceipt,
  parseDataUrlImage,
} from './src/domain/aiContext.ts';
import type {
  ApprovalStatus,
  AttendanceRecord,
  AuditLogRecord,
  BackupRecord,
  BusinessSettings,
  ComplaintRecord,
  ComplaintStatus,
  DailyClosingReportRecord,
  EmployeeRecord,
  ExpenseRecord,
  FeedbackRecord,
  FuelCode,
  FuelDeliveryRecord,
  FuelManagerDatabase,
  FuelSaleRecord,
  MachineRecord,
  NotificationRecord,
  NozzleRecord,
  OfflineMutation,
  PermissionKey,
  RoleId,
  SalaryRecord,
  ShiftCode,
  ShiftHandoverRecord,
  TankRecord,
  UserAccount,
} from './src/domain/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, 'data');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const DB_FILE = path.join(DATA_DIR, 'fuel_manager_db.json');

const MANAGER_DEFAULT_PHOTO =
  '/assets/aistudio/Screenshot_2026-12-15-01-00-44-04_f9ee0578fe1cc94de7482bd41accb329_2_c3371420.jpg';

const ROLE_PERMISSIONS: Record<RoleId, PermissionKey[]> = {
  OWNER: [
    'VIEW_OWNER_DASHBOARD',
    'VIEW_MANAGER_DASHBOARD',
    'MANAGE_SALES',
    'APPROVE_SALES',
    'MANAGE_STOCK',
    'CONFIGURE_TANKS',
    'MANAGE_EMPLOYEES',
    'MANAGE_ATTENDANCE',
    'SELF_ATTENDANCE',
    'MANAGE_SHIFTS',
    'MANAGE_PAYMENTS',
    'APPROVE_RECONCILIATION',
    'SUBMIT_EXPENSE',
    'APPROVE_EXPENSE_MANAGER',
    'APPROVE_EXPENSE_OWNER',
    'MANAGE_MACHINES',
    'VIEW_PROFIT_LOSS',
    'SUBMIT_DAILY_CLOSING',
    'GENERATE_REPORTS',
    'MANAGE_CUSTOMERS_INTERNAL',
    'MANAGE_SETTINGS',
    'MANAGE_MANAGER_PHOTO',
    'MANAGE_BACKUPS',
    'VIEW_AUDIT_LOGS',
  ],
  MANAGER: [
    'VIEW_MANAGER_DASHBOARD',
    'MANAGE_SALES',
    'APPROVE_SALES',
    'MANAGE_STOCK',
    'MANAGE_EMPLOYEES',
    'MANAGE_ATTENDANCE',
    'SELF_ATTENDANCE',
    'MANAGE_SHIFTS',
    'MANAGE_PAYMENTS',
    'APPROVE_RECONCILIATION',
    'SUBMIT_EXPENSE',
    'APPROVE_EXPENSE_MANAGER',
    'MANAGE_MACHINES',
    'SUBMIT_DAILY_CLOSING',
    'GENERATE_REPORTS',
    'MANAGE_CUSTOMERS_INTERNAL',
  ],
  SUPERVISOR: [
    'MANAGE_SALES',
    'MANAGE_STOCK',
    'MANAGE_ATTENDANCE',
    'SELF_ATTENDANCE',
    'MANAGE_SHIFTS',
    'MANAGE_PAYMENTS',
    'SUBMIT_EXPENSE',
    'MANAGE_MACHINES',
  ],
  OPERATOR: ['MANAGE_SALES', 'MANAGE_PAYMENTS', 'SELF_ATTENDANCE'],
  ACCOUNTANT: [
    'MANAGE_PAYMENTS',
    'SUBMIT_EXPENSE',
    'VIEW_PROFIT_LOSS',
    'GENERATE_REPORTS',
    'SELF_ATTENDANCE',
  ],
  OTHER_STAFF: ['SELF_ATTENDANCE'],
  CUSTOMER: ['CUSTOMER_PORTAL'],
};

function roundCurrency(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

function roundLitres(val: number): number {
  return Math.round((val + Number.EPSILON) * 1000) / 1000;
}

function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecret(secret: string, storedHash?: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derived = crypto.scryptSync(secret, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

interface StoredDatabase extends FuelManagerDatabase {
  processedMutationIds: string[];
}

function createInitialDatabase(): StoredDatabase {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const ymd = (offsetDays = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const today = ymd(0);
  const yesterday = ymd(-1);
  const twoDaysAgo = ymd(-2);
  const isoNow = now.toISOString();

  // Demo credential hashes (never stored in plain text)
  const demoPasswordHash = hashSecret('Fuel@2026');
  const demoPinHash = hashSecret('1234');

  return {
    processedMutationIds: [],
    settings: {
      appName: 'Manish Paswan Fuel Manager',
      businessName: 'Manish Paswan Petrol Pump',
      dealerAuthorizationNote: 'IndianOil-Authorized Fuel Station · Independent Operations App',
      address: 'DEMO DATA · Configure Station Address in Settings',
      contactNumber: 'DEMO DATA · Configure Phone in Settings',
      gstNumber: 'DEMO DATA · Configure GSTIN in Settings',
      mapsQuery: 'Manish Paswan Petrol Pump',
      managerName: 'Manish Paswan',
      managerDesignation: 'Station Manager',
      managerPhotoUrl: MANAGER_DEFAULT_PHOTO,
      useManagerPhotoInIcon: true,
      managerExpenseApprovalLimit: 5000,
      otherConfiguredDailyCost: 450,
      autoLogoutMinutes: 30,
      autoBackupFrequency: 'DAILY',
      isDemoData: true,
    },
    roles: [
      { id: 'OWNER', nameEn: 'Owner', nameHi: 'मालिक', descriptionEn: 'Full authorized business access.', permissions: ROLE_PERMISSIONS.OWNER },
      { id: 'MANAGER', nameEn: 'Manager', nameHi: 'प्रबंधक', descriptionEn: 'Daily operations, stock, shifts, and approvals.', permissions: ROLE_PERMISSIONS.MANAGER },
      { id: 'SUPERVISOR', nameEn: 'Supervisor', nameHi: 'सुपरवाइजर', descriptionEn: 'Assigned shifts and operational records.', permissions: ROLE_PERMISSIONS.SUPERVISOR },
      { id: 'OPERATOR', nameEn: 'Fuel Pump Operator', nameHi: 'पंप ऑपरेटर', descriptionEn: 'Sales entry, meter readings, and attendance.', permissions: ROLE_PERMISSIONS.OPERATOR },
      { id: 'ACCOUNTANT', nameEn: 'Accountant', nameHi: 'लेखाकार', descriptionEn: 'Authorized financial records and PDF reports.', permissions: ROLE_PERMISSIONS.ACCOUNTANT },
      { id: 'OTHER_STAFF', nameEn: 'Other Staff', nameHi: 'अन्य स्टाफ', descriptionEn: 'Self-attendance and profile.', permissions: ROLE_PERMISSIONS.OTHER_STAFF },
      { id: 'CUSTOMER', nameEn: 'Customer', nameHi: 'ग्राहक', descriptionEn: 'Digital receipts, complaints, feedback.', permissions: ROLE_PERMISSIONS.CUSTOMER },
    ],
    users: [
      { id: 'usr-owner', name: 'Rajesh Paswan (Owner)', mobile: '9000000001', role: 'OWNER', passwordHash: demoPasswordHash, pinHash: demoPinHash, active: true, employeeId: 'emp-owner', createdAt: isoNow, updatedAt: isoNow },
      { id: 'usr-manager', name: 'Manish Paswan', mobile: '9000000002', role: 'MANAGER', passwordHash: demoPasswordHash, pinHash: demoPinHash, active: true, employeeId: 'emp-manager', createdAt: isoNow, updatedAt: isoNow },
      { id: 'usr-supervisor', name: 'Amit Kumar', mobile: '9000000003', role: 'SUPERVISOR', passwordHash: demoPasswordHash, pinHash: demoPinHash, active: true, employeeId: 'emp-sup', createdAt: isoNow, updatedAt: isoNow },
      { id: 'usr-operator', name: 'Suresh Yadav', mobile: '9000000004', role: 'OPERATOR', passwordHash: demoPasswordHash, pinHash: demoPinHash, active: true, employeeId: 'emp-op1', createdAt: isoNow, updatedAt: isoNow },
      { id: 'usr-accountant', name: 'Priya Verma', mobile: '9000000005', role: 'ACCOUNTANT', passwordHash: demoPasswordHash, pinHash: demoPinHash, active: true, employeeId: 'emp-acc', createdAt: isoNow, updatedAt: isoNow },
      { id: 'usr-staff', name: 'Ramesh Prasad', mobile: '9000000006', role: 'OTHER_STAFF', passwordHash: demoPasswordHash, pinHash: demoPinHash, active: true, employeeId: 'emp-staff', createdAt: isoNow, updatedAt: isoNow },
      { id: 'usr-customer', name: 'Vikas Singh', mobile: '9000000007', role: 'CUSTOMER', active: true, createdAt: isoNow, updatedAt: isoNow },
    ],
    employees: [
      { id: 'emp-manager', employeeCode: 'MP-001', name: 'Manish Paswan', mobile: '9000000002', address: 'DEMO DATA · Local Residence', designation: 'Station Manager', role: 'MANAGER', joiningDate: '2024-01-15', payType: 'MONTHLY', monthlySalary: 32000, dailyWage: 0, dutyShift: 'MORNING', emergencyContact: '9000000001', photoUrl: MANAGER_DEFAULT_PHOTO, active: true, advanceBalance: 0, updatedAt: isoNow },
      { id: 'emp-sup', employeeCode: 'MP-002', name: 'Amit Kumar', mobile: '9000000003', address: 'DEMO DATA · Local Residence', designation: 'Shift Supervisor', role: 'SUPERVISOR', joiningDate: '2024-03-01', payType: 'MONTHLY', monthlySalary: 20000, dailyWage: 0, dutyShift: 'EVENING', emergencyContact: '9000000099', active: true, advanceBalance: 1500, updatedAt: isoNow },
      { id: 'emp-op1', employeeCode: 'MP-003', name: 'Suresh Yadav', mobile: '9000000004', address: 'DEMO DATA · Local Residence', designation: 'Fuel Pump Operator', role: 'OPERATOR', joiningDate: '2024-05-10', payType: 'DAILY', monthlySalary: 0, dailyWage: 550, dutyShift: 'MORNING', emergencyContact: '9000000088', active: true, advanceBalance: 500, updatedAt: isoNow },
      { id: 'emp-acc', employeeCode: 'MP-004', name: 'Priya Verma', mobile: '9000000005', address: 'DEMO DATA · Local Residence', designation: 'Station Accountant', role: 'ACCOUNTANT', joiningDate: '2024-02-12', payType: 'MONTHLY', monthlySalary: 22000, dailyWage: 0, dutyShift: 'MORNING', emergencyContact: '9000000077', active: true, advanceBalance: 0, updatedAt: isoNow },
      { id: 'emp-staff', employeeCode: 'MP-005', name: 'Ramesh Prasad', mobile: '9000000006', address: 'DEMO DATA · Local Residence', designation: 'Forecourt Attendant', role: 'OTHER_STAFF', joiningDate: '2024-07-01', payType: 'DAILY', monthlySalary: 0, dailyWage: 480, dutyShift: 'NIGHT', emergencyContact: '9000000066', active: true, advanceBalance: 0, updatedAt: isoNow },
    ],
    attendance: [
      { id: 'att-1', employeeId: 'emp-manager', employeeName: 'Manish Paswan', date: today, shift: 'MORNING', checkInTime: '06:02', status: 'PRESENT', markedBy: 'Manish Paswan', syncState: 'SYNCED', updatedAt: isoNow },
      { id: 'att-2', employeeId: 'emp-op1', employeeName: 'Suresh Yadav', date: today, shift: 'MORNING', checkInTime: '05:58', status: 'PRESENT', markedBy: 'Suresh Yadav', syncState: 'SYNCED', updatedAt: isoNow },
      { id: 'att-3', employeeId: 'emp-sup', employeeName: 'Amit Kumar', date: today, shift: 'EVENING', checkInTime: '13:55', status: 'PRESENT', markedBy: 'Manish Paswan', syncState: 'SYNCED', updatedAt: isoNow },
    ],
    leaves: [
      { id: 'lv-1', employeeId: 'emp-staff', employeeName: 'Ramesh Prasad', fromDate: yesterday, toDate: yesterday, reason: 'DEMO DATA · Family medical visit', status: 'APPROVED', approvedBy: 'Manish Paswan', createdAt: isoNow },
    ],
    salaries: [
      { id: 'sal-1', employeeId: 'emp-manager', employeeName: 'Manish Paswan', month: today.slice(0, 7), daysWorked: 28, grossPay: 29866.67, advanceDeducted: 0, netPayable: 29866.67, paidAmount: 29866.67, pendingAmount: 0, paidAt: yesterday, paymentMethod: 'UPI', note: 'DEMO DATA · Settled' },
      { id: 'sal-2', employeeId: 'emp-op1', employeeName: 'Suresh Yadav', month: today.slice(0, 7), daysWorked: 24, grossPay: 13200, advanceDeducted: 500, netPayable: 12700, paidAmount: 8000, pendingAmount: 4700, note: 'DEMO DATA · Partial payout' },
    ],
    shifts: [
      { code: 'MORNING', nameEn: 'Morning Shift', nameHi: 'सुबह की शिफ्ट', startTime: '06:00', endTime: '14:00', crossesMidnight: false },
      { code: 'EVENING', nameEn: 'Evening Shift', nameHi: 'शाम की शिफ्ट', startTime: '14:00', endTime: '22:00', crossesMidnight: false },
      { code: 'NIGHT', nameEn: 'Night Shift', nameHi: 'रात्रि शिफ्ट', startTime: '22:00', endTime: '06:00', crossesMidnight: true },
    ],
    shiftHandovers: [
      { id: 'sh-1', shiftDate: yesterday, shift: 'NIGHT', outgoingSupervisor: 'Ramesh Prasad', incomingSupervisor: 'Manish Paswan', totalSalesAmount: 46840, cashCollected: 18400, upiCollected: 21440, cardCollected: 7000, petrolClosingStock: 6420, dieselClosingStock: 8910, powerClosingStock: 1940, staffOnDuty: ['Ramesh Prasad', 'Amit Kumar'], pendingIssues: 'DEMO DATA · Nozzle N3 printer roll replaced.', confirmedBy: 'Manish Paswan', status: 'APPROVED', createdAt: isoNow, syncState: 'SYNCED' },
    ],
    fuelTypes: [
      { code: 'PETROL', nameEn: 'Petrol', nameHi: 'पेट्रोल', sellingPricePerLitre: 96.72, purchaseCostPerLitre: 91.85, updatedAt: isoNow },
      { code: 'DIESEL', nameEn: 'Diesel', nameHi: 'डीजल', sellingPricePerLitre: 89.62, purchaseCostPerLitre: 85.1, updatedAt: isoNow },
      { code: 'POWER_PETROL', nameEn: 'Power Petrol', nameHi: 'पावर पेट्रोल', sellingPricePerLitre: 104.2, purchaseCostPerLitre: 98.4, updatedAt: isoNow },
    ],
    sales: [
      { id: 'sale-1', clientMutationId: 'seed-sale-1', timestamp: `${today}T08:15:00.000Z`, businessDate: today, fuelType: 'PETROL', nozzleId: 'noz-1', nozzleLabel: 'M1-N1 (Petrol)', openingMeter: 41250, closingMeter: 41890, quantityLitres: 640, pricePerLitre: 96.72, totalAmount: 61900.8, paymentMethod: 'UPI', operatorId: 'emp-op1', operatorName: 'Suresh Yadav', shift: 'MORNING', approvalStatus: 'APPROVED', approvedBy: 'Manish Paswan', editHistory: [], syncState: 'SYNCED', updatedAt: isoNow },
      { id: 'sale-2', clientMutationId: 'seed-sale-2', timestamp: `${today}T10:30:00.000Z`, businessDate: today, fuelType: 'DIESEL', nozzleId: 'noz-2', nozzleLabel: 'M1-N2 (Diesel)', openingMeter: 68110, closingMeter: 68960, quantityLitres: 850, pricePerLitre: 89.62, totalAmount: 76177, paymentMethod: 'CASH', operatorId: 'emp-op1', operatorName: 'Suresh Yadav', shift: 'MORNING', approvalStatus: 'APPROVED', approvedBy: 'Manish Paswan', editHistory: [], syncState: 'SYNCED', updatedAt: isoNow },
      { id: 'sale-3', clientMutationId: 'seed-sale-3', timestamp: `${today}T12:10:00.000Z`, businessDate: today, fuelType: 'POWER_PETROL', nozzleId: 'noz-3', nozzleLabel: 'M2-N1 (Power)', openingMeter: 15220, closingMeter: 15410, quantityLitres: 190, pricePerLitre: 104.2, totalAmount: 19798, paymentMethod: 'DEBIT_CARD', operatorId: 'emp-op1', operatorName: 'Suresh Yadav', shift: 'MORNING', approvalStatus: 'PENDING', editHistory: [], syncState: 'SYNCED', updatedAt: isoNow },
      { id: 'sale-4', clientMutationId: 'seed-sale-4', timestamp: `${yesterday}T18:45:00.000Z`, businessDate: yesterday, fuelType: 'PETROL', nozzleId: 'noz-1', nozzleLabel: 'M1-N1 (Petrol)', openingMeter: 40520, closingMeter: 41250, quantityLitres: 730, pricePerLitre: 96.72, totalAmount: 70605.6, paymentMethod: 'CREDIT_CARD', operatorId: 'emp-op1', operatorName: 'Suresh Yadav', shift: 'EVENING', approvalStatus: 'APPROVED', approvedBy: 'Manish Paswan', editHistory: [], syncState: 'SYNCED', updatedAt: isoNow },
      { id: 'sale-5', clientMutationId: 'seed-sale-5', timestamp: `${twoDaysAgo}T16:20:00.000Z`, businessDate: twoDaysAgo, fuelType: 'DIESEL', nozzleId: 'noz-2', nozzleLabel: 'M1-N2 (Diesel)', openingMeter: 67200, closingMeter: 68110, quantityLitres: 910, pricePerLitre: 89.62, totalAmount: 81554.2, paymentMethod: 'CASH', operatorId: 'emp-op1', operatorName: 'Suresh Yadav', shift: 'EVENING', approvalStatus: 'APPROVED', approvedBy: 'Manish Paswan', editHistory: [], syncState: 'SYNCED', updatedAt: isoNow },
    ],
    meterReadings: [
      { id: 'mr-1', timestamp: `${today}T08:15:00.000Z`, shift: 'MORNING', nozzleId: 'noz-1', nozzleLabel: 'M1-N1 (Petrol)', fuelType: 'PETROL', openingReading: 41250, closingReading: 41890, recordedBy: 'Suresh Yadav', syncState: 'SYNCED' },
    ],
    tanks: [
      { id: 'tank-petrol', name: 'Tank 1 · Petrol (DEMO)', fuelType: 'PETROL', capacityLitres: 0, lowStockThresholdLitres: 2500, openingStockLitres: 6420, estimatedStockLitres: 5780, physicalMeasuredLitres: 5762, physicalMeasuredAt: `${today}T06:30:00.000Z`, physicalMeasuredBy: 'Manish Paswan', updatedAt: isoNow },
      { id: 'tank-diesel', name: 'Tank 2 · Diesel (DEMO)', fuelType: 'DIESEL', capacityLitres: 0, lowStockThresholdLitres: 3000, openingStockLitres: 8910, estimatedStockLitres: 8060, physicalMeasuredLitres: 8045, physicalMeasuredAt: `${today}T06:30:00.000Z`, physicalMeasuredBy: 'Manish Paswan', updatedAt: isoNow },
      { id: 'tank-power', name: 'Tank 3 · Power Petrol (DEMO)', fuelType: 'POWER_PETROL', capacityLitres: 0, lowStockThresholdLitres: 2000, openingStockLitres: 1940, estimatedStockLitres: 1750, physicalMeasuredLitres: null, physicalMeasuredAt: null, updatedAt: isoNow },
    ],
    stockTransactions: [
      { id: 'st-1', timestamp: `${today}T08:15:00.000Z`, tankId: 'tank-petrol', fuelType: 'PETROL', type: 'SALES_DEDUCTION', litresDelta: -640, balanceAfterLitres: 5780, referenceId: 'sale-1', note: 'Morning shift approved sales deduction', recordedBy: 'Manish Paswan', syncState: 'SYNCED' },
    ],
    deliveries: [
      { id: 'del-1', timestamp: `${yesterday}T11:00:00.000Z`, tankId: 'tank-diesel', fuelType: 'DIESEL', invoiceNumber: 'DEMO-INV-4092', supplierName: 'IndianOil Depot (DEMO)', quantityLitres: 6000, purchaseRatePerLitre: 85.1, totalCost: 510600, recordedBy: 'Manish Paswan', syncState: 'SYNCED' },
    ],
    machines: [
      { id: 'mac-1', code: 'DU-01', name: 'Dispenser Unit 01 (Dual)', status: 'ACTIVE', lastMaintenanceDate: twoDaysAgo, nextMaintenanceDue: ymd(28), maintenanceNotes: 'Calibration seal verified (DEMO)', repairExpenseTotal: 0 },
      { id: 'mac-2', code: 'DU-02', name: 'Dispenser Unit 02 (High Flow)', status: 'UNDER_MAINTENANCE', lastMaintenanceDate: yesterday, nextMaintenanceDue: today, maintenanceNotes: 'Nozzle valve filter inspection scheduled (DEMO)', repairExpenseTotal: 1450 },
    ],
    nozzles: [
      { id: 'noz-1', machineId: 'mac-1', nozzleNumber: 'M1-N1', fuelType: 'PETROL', currentMeterReading: 41890, active: true },
      { id: 'noz-2', machineId: 'mac-1', nozzleNumber: 'M1-N2', fuelType: 'DIESEL', currentMeterReading: 68960, active: true },
      { id: 'noz-3', machineId: 'mac-2', nozzleNumber: 'M2-N1', fuelType: 'POWER_PETROL', currentMeterReading: 15410, active: true },
    ],
    expenses: [
      { id: 'exp-1', clientMutationId: 'seed-exp-1', date: today, category: 'CLEANING', amount: 650, description: 'DEMO DATA · Forecourt cleaning supplies', paymentMethod: 'CASH', submittedBy: 'Amit Kumar', approvalStatus: 'APPROVED', approvedBy: 'Manish Paswan', approvalLevelRequired: 'MANAGER', syncState: 'SYNCED', updatedAt: isoNow },
      { id: 'exp-2', clientMutationId: 'seed-exp-2', date: today, category: 'MACHINE_REPAIR', amount: 6200, description: 'DEMO DATA · DU-02 solenoid valve replacement', paymentMethod: 'UPI', submittedBy: 'Manish Paswan', approvalStatus: 'PENDING', approvalLevelRequired: 'OWNER', syncState: 'SYNCED', updatedAt: isoNow },
    ],
    reconciliations: [
      { id: 'rec-1', date: yesterday, shift: 'ALL_DAY', expectedCash: 42800, actualCash: 42750, variance: -50, upiTotal: 38200, debitCardTotal: 12400, creditCardTotal: 9600, submittedBy: 'Suresh Yadav', approvalStatus: 'APPROVED', approvedBy: 'Manish Paswan', note: 'DEMO DATA · ₹50 minor coin variance noted', createdAt: isoNow, syncState: 'SYNCED' },
    ],
    customers: [
      { id: 'usr-customer', name: 'Vikas Singh', mobile: '9000000007', vehicleNumber: 'BR-01-DEMO-1122', registeredAt: twoDaysAgo },
    ],
    receipts: [
      { id: 'rcpt-1', receiptNumber: 'MP-2026-1001', customerId: 'usr-customer', customerMobile: '9000000007', vehicleNumber: 'BR-01-DEMO-1122', timestamp: `${today}T09:15:00.000Z`, fuelType: 'PETROL', quantityLitres: 15.5, pricePerLitre: 96.72, totalAmount: 1499.16, paymentMethod: 'UPI', nozzleLabel: 'M1-N1 (Petrol)' },
      { id: 'rcpt-2', receiptNumber: 'MP-2026-0988', customerId: 'usr-customer', customerMobile: '9000000007', vehicleNumber: 'BR-01-DEMO-1122', timestamp: `${yesterday}T19:05:00.000Z`, fuelType: 'POWER_PETROL', quantityLitres: 10.0, pricePerLitre: 104.2, totalAmount: 1042.0, paymentMethod: 'DEBIT_CARD', nozzleLabel: 'M2-N1 (Power)' },
    ],
    complaints: [
      { id: 'cmp-1', ticketNumber: 'TKT-104', customerId: 'usr-customer', customerName: 'Vikas Singh', customerMobile: '9000000007', subject: 'DEMO DATA · Air pump gauge check', description: 'Tyre inflation digital meter was resetting slowly near Bay 2.', status: 'IN_PROGRESS', resolutionNote: 'Technician checking air compressor pressure valve.', createdAt: yesterday, updatedAt: isoNow },
    ],
    feedbacks: [
      { id: 'fb-1', customerId: 'usr-customer', customerName: 'Vikas Singh', rating: 5, comment: 'DEMO DATA · Fast UPI billing and polite staff.', createdAt: yesterday },
    ],
    notifications: [
      { id: 'notif-1', type: 'LOW_STOCK', titleEn: 'Low Stock Alert: Power Petrol', titleHi: 'कम स्टॉक चेतावनी: पावर पेट्रोल', messageEn: 'Tank 3 Power Petrol estimated stock (1,750 L) is below threshold (2,000 L).', messageHi: 'टैंक 3 पावर पेट्रोल स्टॉक (1,750 ली) न्यूनतम सीमा (2,000 ली) से कम है।', severity: 'CRITICAL', targetRoles: ['OWNER', 'MANAGER', 'SUPERVISOR'], read: false, createdAt: isoNow },
      { id: 'notif-2', type: 'PENDING_EXPENSE', titleEn: 'Owner Approval Required: ₹6,200 Repair', titleHi: 'मालिक की स्वीकृति आवश्यक: ₹6,200 मरम्मत', messageEn: 'DU-02 solenoid valve repair exceeds Manager limit (₹5,000).', messageHi: 'DU-02 वाल्व मरम्मत प्रबंधक सीमा (₹5,000) से अधिक है।', severity: 'WARNING', targetRoles: ['OWNER'], read: false, createdAt: isoNow },
      { id: 'notif-3', type: 'PENDING_SALE', titleEn: 'Pending Sale Verification (190 L Power Petrol)', titleHi: 'बिक्री सत्यापन लंबित (190 ली पावर पेट्रोल)', messageEn: 'Morning shift entry from Suresh Yadav awaits Manager approval.', messageHi: 'सुरेश यादव की सुबह की शिफ्ट प्रविष्टि प्रबंधक अनुमोदन की प्रतीक्षा में है।', severity: 'INFO', targetRoles: ['OWNER', 'MANAGER'], read: false, createdAt: isoNow },
    ],
    dailyClosings: [
      { id: 'dc-1', date: yesterday, petrolSalesLitres: 730, petrolSalesAmount: 70605.6, dieselSalesLitres: 0, dieselSalesAmount: 0, powerSalesLitres: 0, powerSalesAmount: 0, totalLitresSold: 730, cashCollection: 0, upiCollection: 0, debitCardCollection: 0, creditCardCollection: 70605.6, totalExpenses: 0, openingStockTotal: 17270, deliveriesTotal: 6000, closingEstimatedStockTotal: 16540, physicalStockSummary: 'Petrol: 6,420 L · Diesel: 8,910 L', attendancePresentCount: 4, shiftSummary: 'Morning, Evening, and Night shifts closed smoothly.', pendingIssues: 'DU-02 scheduled for inspection.', submittedByManager: 'Manish Paswan', submittedAt: isoNow, status: 'ACKNOWLEDGED', ownerAcknowledgedBy: 'Rajesh Paswan (Owner)' },
    ],
    auditLogs: [
      { id: 'aud-1', timestamp: isoNow, actorId: 'usr-manager', actorName: 'Manish Paswan', actorRole: 'MANAGER', action: 'APPROVE_SALE', entityType: 'FUEL_SALE', entityId: 'sale-1', details: 'Approved M1-N1 Petrol sale of 640.00 L (₹61,900.80)' },
    ],
    backups: [
      { id: 'bkp-1', createdAt: isoNow, type: 'DAILY_AUTO', createdBy: 'Automated Scheduler', recordCount: 24, sizeBytes: 18432, status: 'COMPLETED' },
    ],
  };
}

function ensureStorage(): StoredDatabase {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const seed = createInitialDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf8');
    fs.writeFileSync(path.join(BACKUPS_DIR, `${seed.backups[0].id}.json`), JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  return JSON.parse(raw) as StoredDatabase;
}

let db: StoredDatabase = ensureStorage();

function persistDb(): void {
  const tempFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempFile, DB_FILE);
}

function sanitizeUser(u: UserAccount): UserAccount {
  return {
    id: u.id,
    name: u.name,
    mobile: u.mobile,
    role: u.role,
    active: u.active,
    employeeId: u.employeeId,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

function appendAudit(user: UserAccount, action: string, entityType: string, entityId: string, details: string): void {
  const entry: AuditLogRecord = {
    id: makeId('aud'),
    timestamp: new Date().toISOString(),
    actorId: user.id,
    actorName: user.name,
    actorRole: user.role,
    action,
    entityType,
    entityId,
    details,
  };
  db.auditLogs.unshift(entry);
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
}

function refreshLowStockNotifications(tank: TankRecord): void {
  if (tank.lowStockThresholdLitres > 0 && tank.estimatedStockLitres <= tank.lowStockThresholdLitres) {
    const notif: NotificationRecord = {
      id: makeId('notif'),
      type: 'LOW_STOCK',
      titleEn: `Low Stock Alert: ${tank.name}`,
      titleHi: `कम स्टॉक चेतावनी: ${tank.name}`,
      messageEn: `Estimated stock (${tank.estimatedStockLitres.toFixed(1)} L) is at or below threshold (${tank.lowStockThresholdLitres} L).`,
      messageHi: `अनुमानित स्टॉक (${tank.estimatedStockLitres.toFixed(1)} ली) न्यूनतम सीमा (${tank.lowStockThresholdLitres} ली) से कम है।`,
      severity: 'CRITICAL',
      targetRoles: ['OWNER', 'MANAGER', 'SUPERVISOR'],
      read: false,
      createdAt: new Date().toISOString(),
    };
    db.notifications.unshift(notif);
  }
}

interface SessionRecord {
  token: string;
  userId: string;
  lastActiveAt: number;
}

const sessions = new Map<string, SessionRecord>();
const otpStore = new Map<string, { code: string; expiresAt: number }>();

interface AuthedRequest extends Request {
  authUser?: UserAccount;
  authToken?: string;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const session = sessions.get(token);
  if (!session) {
    res.status(401).json({ error: 'Session expired or invalid' });
    return;
  }
  const timeoutMs = Math.max(5, db.settings.autoLogoutMinutes || 30) * 60 * 1000;
  if (Date.now() - session.lastActiveAt > timeoutMs) {
    sessions.delete(token);
    res.status(401).json({ error: 'Session timed out due to inactivity' });
    return;
  }
  const user = db.users.find((u) => u.id === session.userId && u.active);
  if (!user) {
    sessions.delete(token);
    res.status(401).json({ error: 'User account inactive or missing' });
    return;
  }
  session.lastActiveAt = Date.now();
  req.authUser = user;
  req.authToken = token;
  next();
}

function requirePermission(perm: PermissionKey) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!ROLE_PERMISSIONS[user.role]?.includes(perm)) {
      res.status(403).json({ error: `Role ${user.role} lacks permission ${perm}` });
      return;
    }
    next();
  };
}

function redactDatabaseForUser(user: UserAccount): FuelManagerDatabase {
  if (user.role === 'CUSTOMER') {
    const customerReceipts = db.receipts.filter(
      (r) => r.customerId === user.id || r.customerMobile === user.mobile
    );
    const customerComplaints = db.complaints.filter(
      (c) => c.customerId === user.id || c.customerMobile === user.mobile
    );
    const customerNotifications = db.notifications.filter((n) => n.targetRoles.includes('CUSTOMER'));
    return {
      settings: {
        ...db.settings,
        managerExpenseApprovalLimit: 0,
        otherConfiguredDailyCost: 0,
      },
      roles: db.roles.filter((r) => r.id === 'CUSTOMER'),
      users: [sanitizeUser(user)],
      employees: [],
      attendance: [],
      leaves: [],
      salaries: [],
      shifts: db.shifts,
      shiftHandovers: [],
      fuelTypes: db.fuelTypes.map((f) => ({ ...f, purchaseCostPerLitre: 0 })),
      sales: [],
      meterReadings: [],
      tanks: [],
      stockTransactions: [],
      deliveries: [],
      machines: [],
      nozzles: [],
      expenses: [],
      reconciliations: [],
      customers: db.customers.filter((c) => c.id === user.id || c.mobile === user.mobile),
      receipts: customerReceipts,
      complaints: customerComplaints,
      feedbacks: db.feedbacks,
      notifications: customerNotifications,
      dailyClosings: [],
      auditLogs: [],
      backups: [],
    };
  }

  const canSeeSalaries = user.role === 'OWNER' || user.role === 'MANAGER' || user.role === 'ACCOUNTANT';
  const canSeePnL = user.role === 'OWNER' || user.role === 'ACCOUNTANT';

  return {
    ...db,
    users: db.users.map(sanitizeUser),
    salaries: canSeeSalaries ? db.salaries : [],
    fuelTypes: canSeePnL
      ? db.fuelTypes
      : db.fuelTypes.map((f) => ({ ...f, purchaseCostPerLitre: 0 })),
    auditLogs: user.role === 'OWNER' || user.role === 'MANAGER' ? db.auditLogs : [],
    backups: user.role === 'OWNER' ? db.backups : [],
    notifications: db.notifications.filter((n) => n.targetRoles.includes(user.role)),
  };
}

function applyOfflineMutation(user: UserAccount, mutation: OfflineMutation): { applied: boolean; duplicate: boolean } {
  if (!mutation.clientMutationId) {
    throw new Error('Missing clientMutationId');
  }
  if (db.processedMutationIds.includes(mutation.clientMutationId)) {
    return { applied: false, duplicate: true };
  }

  const payload = mutation.payload as Record<string, unknown>;
  const nowIso = new Date().toISOString();

  if (mutation.entityType === 'SALE') {
    const nozzle = db.nozzles.find((n) => n.id === payload.nozzleId);
    const fuelConfig = db.fuelTypes.find((f) => f.code === payload.fuelType);
    const openingMeter = Number(payload.openingMeter);
    const closingMeter = Number(payload.closingMeter);
    const pricePerLitre = Number(payload.pricePerLitre || fuelConfig?.sellingPricePerLitre || 0);
    if (closingMeter < openingMeter || pricePerLitre <= 0) {
      throw new Error('Invalid meter readings or fuel rate');
    }
    const quantityLitres = roundLitres(closingMeter - openingMeter);
    const totalAmount = roundCurrency(quantityLitres * pricePerLitre);
    const sale: FuelSaleRecord = {
      id: makeId('sale'),
      clientMutationId: mutation.clientMutationId,
      timestamp: String(payload.timestamp || nowIso),
      businessDate: String(payload.businessDate || nowIso.slice(0, 10)),
      fuelType: payload.fuelType as FuelCode,
      nozzleId: String(payload.nozzleId),
      nozzleLabel: String(payload.nozzleLabel || nozzle?.nozzleNumber || 'Nozzle'),
      openingMeter,
      closingMeter,
      quantityLitres,
      pricePerLitre,
      totalAmount,
      paymentMethod: payload.paymentMethod as FuelSaleRecord['paymentMethod'],
      operatorId: user.employeeId || user.id,
      operatorName: String(payload.operatorName || user.name),
      shift: (payload.shift as ShiftCode) || 'MORNING',
      approvalStatus: 'PENDING',
      editHistory: [],
      syncState: 'SYNCED',
      updatedAt: nowIso,
    };
    db.sales.unshift(sale);
    if (nozzle && closingMeter > nozzle.currentMeterReading) {
      nozzle.currentMeterReading = closingMeter;
    }
    db.meterReadings.unshift({
      id: makeId('mr'),
      timestamp: sale.timestamp,
      shift: sale.shift,
      nozzleId: sale.nozzleId,
      nozzleLabel: sale.nozzleLabel,
      fuelType: sale.fuelType,
      openingReading: openingMeter,
      closingReading: closingMeter,
      recordedBy: sale.operatorName,
      syncState: 'SYNCED',
    });
    db.notifications.unshift({
      id: makeId('notif'),
      type: 'PENDING_SALE',
      titleEn: `New Sale Entry (${quantityLitres.toFixed(1)} L ${sale.fuelType})`,
      titleHi: `नई बिक्री प्रविष्टि (${quantityLitres.toFixed(1)} ली)`,
      messageEn: `${sale.operatorName} logged ₹${totalAmount.toFixed(2)} for Manager approval.`,
      messageHi: `${sale.operatorName} ने ₹${totalAmount.toFixed(2)} की प्रविष्टि दर्ज की।`,
      severity: 'INFO',
      targetRoles: ['OWNER', 'MANAGER'],
      read: false,
      createdAt: nowIso,
    });
    appendAudit(user, 'CREATE_SALE', 'FUEL_SALE', sale.id, `Logged ${quantityLitres} L (${totalAmount})`);
  } else if (mutation.entityType === 'EXPENSE') {
    const amount = roundCurrency(Number(payload.amount));
    if (amount <= 0) throw new Error('Expense amount must be positive');
    const limit = db.settings.managerExpenseApprovalLimit || 5000;
    const needsOwner = amount > limit;
    const expense: ExpenseRecord = {
      id: makeId('exp'),
      clientMutationId: mutation.clientMutationId,
      date: String(payload.date || nowIso.slice(0, 10)),
      category: payload.category as ExpenseRecord['category'],
      amount,
      description: String(payload.description || ''),
      paymentMethod: payload.paymentMethod as ExpenseRecord['paymentMethod'],
      receiptPhotoUrl: payload.receiptPhotoUrl ? String(payload.receiptPhotoUrl) : undefined,
      submittedBy: user.name,
      approvalStatus: 'PENDING',
      approvalLevelRequired: needsOwner ? 'OWNER' : 'MANAGER',
      syncState: 'SYNCED',
      updatedAt: nowIso,
    };
    db.expenses.unshift(expense);
    db.notifications.unshift({
      id: makeId('notif'),
      type: 'PENDING_EXPENSE',
      titleEn: `Expense Approval: ₹${amount.toFixed(2)}`,
      titleHi: `व्यय अनुमोदन: ₹${amount.toFixed(2)}`,
      messageEn: `${expense.category} submitted by ${user.name} (${needsOwner ? 'Owner required' : 'Manager/Owner'}).`,
      messageHi: `${user.name} द्वारा ${expense.category} व्यय प्रस्तुत किया गया।`,
      severity: needsOwner ? 'WARNING' : 'INFO',
      targetRoles: needsOwner ? ['OWNER'] : ['OWNER', 'MANAGER'],
      read: false,
      createdAt: nowIso,
    });
    appendAudit(user, 'SUBMIT_EXPENSE', 'EXPENSE', expense.id, `Amount ₹${amount}`);
  } else if (mutation.entityType === 'ATTENDANCE') {
    const record: AttendanceRecord = {
      id: makeId('att'),
      employeeId: String(payload.employeeId || user.employeeId || user.id),
      employeeName: String(payload.employeeName || user.name),
      date: String(payload.date || nowIso.slice(0, 10)),
      shift: (payload.shift as ShiftCode) || 'MORNING',
      checkInTime: String(payload.checkInTime || nowIso.slice(11, 16)),
      checkOutTime: payload.checkOutTime ? String(payload.checkOutTime) : undefined,
      status: (payload.status as AttendanceRecord['status']) || 'PRESENT',
      markedBy: user.name,
      correctionNote: payload.correctionNote ? String(payload.correctionNote) : undefined,
      syncState: 'SYNCED',
      updatedAt: nowIso,
    };
    db.attendance.unshift(record);
    appendAudit(user, 'MARK_ATTENDANCE', 'ATTENDANCE', record.id, `${record.employeeName} · ${record.status}`);
  } else if (mutation.entityType === 'DELIVERY') {
    const tank = db.tanks.find((t) => t.id === payload.tankId);
    if (!tank) throw new Error('Tank not found');
    const qty = roundLitres(Number(payload.quantityLitres));
    const rate = roundCurrency(Number(payload.purchaseRatePerLitre));
    const delivery: FuelDeliveryRecord = {
      id: makeId('del'),
      timestamp: nowIso,
      tankId: tank.id,
      fuelType: tank.fuelType,
      invoiceNumber: String(payload.invoiceNumber || ''),
      supplierName: String(payload.supplierName || ''),
      quantityLitres: qty,
      purchaseRatePerLitre: rate,
      totalCost: roundCurrency(qty * rate),
      recordedBy: user.name,
      syncState: 'SYNCED',
    };
    db.deliveries.unshift(delivery);
    tank.estimatedStockLitres = roundLitres(tank.estimatedStockLitres + qty);
    tank.updatedAt = nowIso;
    db.stockTransactions.unshift({
      id: makeId('st'),
      timestamp: nowIso,
      tankId: tank.id,
      fuelType: tank.fuelType,
      type: 'DELIVERY',
      litresDelta: qty,
      balanceAfterLitres: tank.estimatedStockLitres,
      referenceId: delivery.id,
      note: `Delivery ${delivery.invoiceNumber}`,
      recordedBy: user.name,
      syncState: 'SYNCED',
    });
    appendAudit(user, 'FUEL_DELIVERY', 'TANK', tank.id, `+${qty} L (${delivery.invoiceNumber})`);
  } else if (mutation.entityType === 'PHYSICAL_DIP') {
    const tank = db.tanks.find((t) => t.id === payload.tankId);
    if (!tank) throw new Error('Tank not found');
    const measured = roundLitres(Number(payload.physicalMeasuredLitres));
    tank.physicalMeasuredLitres = measured;
    tank.physicalMeasuredAt = nowIso;
    tank.physicalMeasuredBy = user.name;
    tank.updatedAt = nowIso;
    db.stockTransactions.unshift({
      id: makeId('st'),
      timestamp: nowIso,
      tankId: tank.id,
      fuelType: tank.fuelType,
      type: 'PHYSICAL_DIP',
      litresDelta: roundLitres(measured - tank.estimatedStockLitres),
      balanceAfterLitres: tank.estimatedStockLitres,
      note: `Physical Dip Measurement: ${measured} L (Est: ${tank.estimatedStockLitres} L)`,
      recordedBy: user.name,
      syncState: 'SYNCED',
    });
    appendAudit(user, 'PHYSICAL_DIP', 'TANK', tank.id, `Measured ${measured} L vs Est ${tank.estimatedStockLitres} L`);
  } else if (mutation.entityType === 'RECONCILIATION') {
    const expectedCash = roundCurrency(Number(payload.expectedCash));
    const actualCash = roundCurrency(Number(payload.actualCash));
    const rec = {
      id: makeId('rec'),
      date: String(payload.date || nowIso.slice(0, 10)),
      shift: (payload.shift as ShiftCode | 'ALL_DAY') || 'ALL_DAY',
      expectedCash,
      actualCash,
      variance: roundCurrency(actualCash - expectedCash),
      upiTotal: roundCurrency(Number(payload.upiTotal || 0)),
      debitCardTotal: roundCurrency(Number(payload.debitCardTotal || 0)),
      creditCardTotal: roundCurrency(Number(payload.creditCardTotal || 0)),
      submittedBy: user.name,
      approvalStatus: 'PENDING' as ApprovalStatus,
      note: payload.note ? String(payload.note) : undefined,
      createdAt: nowIso,
      syncState: 'SYNCED' as const,
    };
    db.reconciliations.unshift(rec);
    appendAudit(user, 'SUBMIT_RECONCILIATION', 'RECONCILIATION', rec.id, `Expected ₹${expectedCash}, Actual ₹${actualCash}`);
  }

  db.processedMutationIds.push(mutation.clientMutationId);
  if (db.processedMutationIds.length > 2000) {
    db.processedMutationIds = db.processedMutationIds.slice(-2000);
  }
  return { applied: true, duplicate: false };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Staff Login (Mobile + Password + PIN)
  app.post('/api/auth/login', (req, res) => {
    const { mobile, password, pin } = req.body as { mobile?: string; password?: string; pin?: string };
    const cleanMobile = String(mobile || '').trim();
    const user = db.users.find((u) => u.mobile === cleanMobile && u.active);
    if (!user || user.role === 'CUSTOMER') {
      res.status(401).json({ error: 'Invalid staff mobile number or role' });
      return;
    }
    if (!password || !verifySecret(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid password' });
      return;
    }
    if (!pin || !verifySecret(pin, user.pinHash)) {
      res.status(401).json({ error: 'Invalid 4-digit App PIN' });
      return;
    }
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { token, userId: user.id, lastActiveAt: Date.now() });
    appendAudit(user, 'STAFF_LOGIN', 'SESSION', user.id, 'Authenticated with password and PIN');
    persistDb();
    res.json({ token, user: sanitizeUser(user) });
  });

  // Demo quick login (explicitly gated behind isDemoData for evaluation/demo testing)
  app.post('/api/auth/demo-login', (req, res) => {
    if (!db.settings.isDemoData) {
      res.status(403).json({ error: 'Demo quick login disabled in production mode' });
      return;
    }
    const { role } = req.body as { role?: RoleId };
    const user = db.users.find((u) => u.role === role && u.active);
    if (!user) {
      res.status(404).json({ error: 'Demo account not found' });
      return;
    }
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { token, userId: user.id, lastActiveAt: Date.now() });
    res.json({ token, user: sanitizeUser(user) });
  });

  // Customer Mobile OTP Request
  app.post('/api/auth/otp/request', (req, res) => {
    const mobile = String((req.body as { mobile?: string }).mobile || '').trim();
    if (!/^\d{10}$/.test(mobile)) {
      res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
      return;
    }
    const code = String(crypto.randomInt(100000, 999999));
    otpStore.set(mobile, { code, expiresAt: Date.now() + 5 * 60 * 1000 });
    res.json({
      sent: true,
      mobile,
      demoOtpCode: code, // Exposed only because SMS gateway credentials are not configured
      notice: 'DEMO OTP MODE: Configure an external SMS gateway (MSG91/Twilio/Firebase Phone Auth) in production.',
    });
  });

  // Customer Mobile OTP Verify (registers customer if new)
  app.post('/api/auth/otp/verify', (req, res) => {
    const { mobile, otp, name, vehicleNumber } = req.body as {
      mobile?: string;
      otp?: string;
      name?: string;
      vehicleNumber?: string;
    };
    const cleanMobile = String(mobile || '').trim();
    const record = otpStore.get(cleanMobile);
    if (!record || record.expiresAt < Date.now() || record.code !== String(otp || '').trim()) {
      res.status(401).json({ error: 'Invalid or expired OTP' });
      return;
    }
    otpStore.delete(cleanMobile);

    let user = db.users.find((u) => u.mobile === cleanMobile && u.role === 'CUSTOMER');
    const nowIso = new Date().toISOString();
    if (!user) {
      const custId = makeId('usr-cust');
      const custName = String(name || '').trim() || `Customer ${cleanMobile.slice(-4)}`;
      user = {
        id: custId,
        name: custName,
        mobile: cleanMobile,
        role: 'CUSTOMER',
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.users.push(user);
      db.customers.push({
        id: custId,
        name: custName,
        mobile: cleanMobile,
        vehicleNumber: vehicleNumber?.trim() || undefined,
        registeredAt: nowIso.slice(0, 10),
      });
      persistDb();
    }

    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { token, userId: user.id, lastActiveAt: Date.now() });
    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/verify-pin', requireAuth, (req: AuthedRequest, res) => {
    const { pin } = req.body as { pin?: string };
    if (!req.authUser || !pin || !verifySecret(pin, req.authUser.pinHash)) {
      res.status(401).json({ error: 'Incorrect App PIN' });
      return;
    }
    res.json({ unlocked: true });
  });

  app.post('/api/auth/reset-credentials', requireAuth, (req: AuthedRequest, res) => {
    const { userId, newPassword, newPin } = req.body as {
      userId?: string;
      newPassword?: string;
      newPin?: string;
    };
    const actor = req.authUser!;
    const targetId = userId && actor.role === 'OWNER' ? userId : actor.id;
    const target = db.users.find((u) => u.id === targetId);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    if (newPassword && newPassword.length >= 6) {
      target.passwordHash = hashSecret(newPassword);
    }
    if (newPin && /^\d{4,6}$/.test(newPin)) {
      target.pinHash = hashSecret(newPin);
    }
    target.updatedAt = new Date().toISOString();
    appendAudit(actor, 'RESET_CREDENTIALS', 'USER', target.id, `Updated credentials for ${target.name}`);
    persistDb();
    res.json({ updated: true });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.authToken) sessions.delete(req.authToken);
    res.json({ ok: true });
  });

  // Bootstrap / Redacted State Fetch
  app.get('/api/state', requireAuth, (req: AuthedRequest, res) => {
    res.json({
      user: sanitizeUser(req.authUser!),
      database: redactDatabaseForUser(req.authUser!),
      serverTime: new Date().toISOString(),
    });
  });

  // Idempotent Offline Queue Sync
  app.post('/api/sync', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (actor.role === 'CUSTOMER') {
      res.status(403).json({ error: 'Customers cannot sync internal operational mutations' });
      return;
    }
    const { mutations } = req.body as { mutations?: OfflineMutation[] };
    if (!Array.isArray(mutations)) {
      res.status(400).json({ error: 'mutations array required' });
      return;
    }
    const results: { clientMutationId: string; status: 'APPLIED' | 'DUPLICATE' | 'ERROR'; error?: string }[] = [];
    for (const m of mutations) {
      try {
        const r = applyOfflineMutation(actor, m);
        results.push({ clientMutationId: m.clientMutationId, status: r.duplicate ? 'DUPLICATE' : 'APPLIED' });
      } catch (err) {
        results.push({
          clientMutationId: m.clientMutationId,
          status: 'ERROR',
          error: err instanceof Error ? err.message : 'Sync failed',
        });
      }
    }
    persistDb();
    res.json({ results, database: redactDatabaseForUser(actor) });
  });

  // Sales Approval & Edit with Audit Trail
  app.post('/api/sales/:id/approve', requireAuth, requirePermission('APPROVE_SALES'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const sale = db.sales.find((s) => s.id === req.params.id);
    if (!sale) {
      res.status(404).json({ error: 'Sale not found' });
      return;
    }
    const { status } = req.body as { status?: ApprovalStatus };
    const nextStatus: ApprovalStatus = status === 'REJECTED' ? 'REJECTED' : 'APPROVED';
    const wasApproved = sale.approvalStatus === 'APPROVED';
    sale.approvalStatus = nextStatus;
    sale.approvedBy = actor.name;
    sale.updatedAt = new Date().toISOString();

    if (nextStatus === 'APPROVED' && !wasApproved) {
      const tank = db.tanks.find((t) => t.fuelType === sale.fuelType);
      if (tank) {
        tank.estimatedStockLitres = roundLitres(Math.max(0, tank.estimatedStockLitres - sale.quantityLitres));
        tank.updatedAt = sale.updatedAt;
        db.stockTransactions.unshift({
          id: makeId('st'),
          timestamp: sale.updatedAt,
          tankId: tank.id,
          fuelType: tank.fuelType,
          type: 'SALES_DEDUCTION',
          litresDelta: -sale.quantityLitres,
          balanceAfterLitres: tank.estimatedStockLitres,
          referenceId: sale.id,
          note: `Approved sale ${sale.nozzleLabel}`,
          recordedBy: actor.name,
          syncState: 'SYNCED',
        });
        refreshLowStockNotifications(tank);
      }
    }

    appendAudit(actor, `SALE_${nextStatus}`, 'FUEL_SALE', sale.id, `${sale.nozzleLabel} · ${sale.quantityLitres} L`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  app.patch('/api/sales/:id', requireAuth, requirePermission('APPROVE_SALES'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const sale = db.sales.find((s) => s.id === req.params.id);
    if (!sale) {
      res.status(404).json({ error: 'Sale not found' });
      return;
    }
    const { openingMeter, closingMeter, paymentMethod, note } = req.body as {
      openingMeter?: number;
      closingMeter?: number;
      paymentMethod?: FuelSaleRecord['paymentMethod'];
      note?: string;
    };
    const nextOpen = openingMeter !== undefined ? Number(openingMeter) : sale.openingMeter;
    const nextClose = closingMeter !== undefined ? Number(closingMeter) : sale.closingMeter;
    if (nextClose < nextOpen) {
      res.status(400).json({ error: 'Closing meter cannot be less than opening meter' });
      return;
    }
    const prevQty = sale.quantityLitres;
    sale.openingMeter = nextOpen;
    sale.closingMeter = nextClose;
    sale.quantityLitres = roundLitres(nextClose - nextOpen);
    sale.totalAmount = roundCurrency(sale.quantityLitres * sale.pricePerLitre);
    if (paymentMethod) sale.paymentMethod = paymentMethod;
    const nowIso = new Date().toISOString();
    sale.updatedAt = nowIso;
    sale.editHistory.push({
      editedAt: nowIso,
      editedBy: actor.name,
      note: note || `Updated qty ${prevQty} L -> ${sale.quantityLitres} L`,
    });
    appendAudit(actor, 'EDIT_SALE', 'FUEL_SALE', sale.id, note || `Updated qty to ${sale.quantityLitres} L`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  // Tank Configuration & Stock Adjustment
  app.patch('/api/tanks/:id', requireAuth, requirePermission('CONFIGURE_TANKS'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const tank = db.tanks.find((t) => t.id === req.params.id);
    if (!tank) {
      res.status(404).json({ error: 'Tank not found' });
      return;
    }
    const { name, capacityLitres, lowStockThresholdLitres, adjustmentDelta, adjustmentNote } = req.body as {
      name?: string;
      capacityLitres?: number;
      lowStockThresholdLitres?: number;
      adjustmentDelta?: number;
      adjustmentNote?: string;
    };
    const nowIso = new Date().toISOString();
    if (name) tank.name = name;
    if (capacityLitres !== undefined) tank.capacityLitres = Math.max(0, Number(capacityLitres));
    if (lowStockThresholdLitres !== undefined) tank.lowStockThresholdLitres = Math.max(0, Number(lowStockThresholdLitres));
    if (adjustmentDelta !== undefined && Number(adjustmentDelta) !== 0) {
      const delta = roundLitres(Number(adjustmentDelta));
      tank.estimatedStockLitres = roundLitres(Math.max(0, tank.estimatedStockLitres + delta));
      db.stockTransactions.unshift({
        id: makeId('st'),
        timestamp: nowIso,
        tankId: tank.id,
        fuelType: tank.fuelType,
        type: 'ADJUSTMENT',
        litresDelta: delta,
        balanceAfterLitres: tank.estimatedStockLitres,
        note: adjustmentNote || 'Manual stock adjustment',
        recordedBy: actor.name,
        syncState: 'SYNCED',
      });
    }
    tank.updatedAt = nowIso;
    refreshLowStockNotifications(tank);
    appendAudit(actor, 'UPDATE_TANK', 'TANK', tank.id, `Updated ${tank.name}`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  // Employees & Payroll
  app.post('/api/employees', requireAuth, requirePermission('MANAGE_EMPLOYEES'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const body = req.body as Partial<EmployeeRecord>;
    if (!body.name || !body.mobile) {
      res.status(400).json({ error: 'Employee name and mobile are required' });
      return;
    }
    const nowIso = new Date().toISOString();
    const emp: EmployeeRecord = {
      id: makeId('emp'),
      employeeCode: body.employeeCode || `MP-${String(db.employees.length + 1).padStart(3, '0')}`,
      name: body.name,
      mobile: body.mobile,
      address: body.address || '',
      designation: body.designation || 'Staff',
      role: body.role || 'OPERATOR',
      joiningDate: body.joiningDate || nowIso.slice(0, 10),
      payType: body.payType || 'MONTHLY',
      monthlySalary: Number(body.monthlySalary || 0),
      dailyWage: Number(body.dailyWage || 0),
      dutyShift: body.dutyShift || 'MORNING',
      emergencyContact: body.emergencyContact || '',
      active: true,
      advanceBalance: 0,
      updatedAt: nowIso,
    };
    db.employees.push(emp);
    appendAudit(actor, 'ADD_EMPLOYEE', 'EMPLOYEE', emp.id, `${emp.name} (${emp.role})`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  app.patch('/api/employees/:id', requireAuth, requirePermission('MANAGE_EMPLOYEES'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const emp = db.employees.find((e) => e.id === req.params.id);
    if (!emp) {
      res.status(404).json({ error: 'Employee not found' });
      return;
    }
    const body = req.body as Partial<EmployeeRecord> & { addAdvance?: number };
    if (body.name !== undefined) emp.name = body.name;
    if (body.mobile !== undefined) emp.mobile = body.mobile;
    if (body.address !== undefined) emp.address = body.address;
    if (body.designation !== undefined) emp.designation = body.designation;
    if (body.payType !== undefined) emp.payType = body.payType;
    if (body.monthlySalary !== undefined) emp.monthlySalary = Number(body.monthlySalary);
    if (body.dailyWage !== undefined) emp.dailyWage = Number(body.dailyWage);
    if (body.dutyShift !== undefined) emp.dutyShift = body.dutyShift;
    if (body.active !== undefined) emp.active = Boolean(body.active);
    if (body.addAdvance && Number(body.addAdvance) > 0) {
      emp.advanceBalance = roundCurrency(emp.advanceBalance + Number(body.addAdvance));
    }
    emp.updatedAt = new Date().toISOString();
    appendAudit(actor, 'UPDATE_EMPLOYEE', 'EMPLOYEE', emp.id, `Updated ${emp.name} (active=${emp.active})`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  app.post('/api/attendance/checkout', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const { attendanceId, checkOutTime } = req.body as { attendanceId?: string; checkOutTime?: string };
    const att = db.attendance.find((a) => a.id === attendanceId);
    if (!att) {
      res.status(404).json({ error: 'Attendance record not found' });
      return;
    }
    att.checkOutTime = checkOutTime || new Date().toISOString().slice(11, 16);
    att.updatedAt = new Date().toISOString();
    appendAudit(actor, 'CHECK_OUT', 'ATTENDANCE', att.id, `${att.employeeName} checked out at ${att.checkOutTime}`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  app.post('/api/salaries/pay', requireAuth, requirePermission('MANAGE_EMPLOYEES'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const { employeeId, month, daysWorked, advanceDeducted, paidAmount, paymentMethod, note } = req.body as {
      employeeId: string;
      month: string;
      daysWorked: number;
      advanceDeducted: number;
      paidAmount: number;
      paymentMethod: SalaryRecord['paymentMethod'];
      note?: string;
    };
    const emp = db.employees.find((e) => e.id === employeeId);
    if (!emp) {
      res.status(404).json({ error: 'Employee not found' });
      return;
    }
    const grossPay =
      emp.payType === 'MONTHLY'
        ? roundCurrency((emp.monthlySalary / 30) * Math.max(0, daysWorked))
        : roundCurrency(emp.dailyWage * Math.max(0, daysWorked));
    const deducted = Math.min(emp.advanceBalance, Math.max(0, Number(advanceDeducted || 0)));
    const netPayable = roundCurrency(Math.max(0, grossPay - deducted));
    const paid = roundCurrency(Math.min(netPayable, Math.max(0, Number(paidAmount || 0))));
    const pendingAmount = roundCurrency(Math.max(0, netPayable - paid));
    emp.advanceBalance = roundCurrency(Math.max(0, emp.advanceBalance - deducted));

    const sal: SalaryRecord = {
      id: makeId('sal'),
      employeeId: emp.id,
      employeeName: emp.name,
      month,
      daysWorked,
      grossPay,
      advanceDeducted: deducted,
      netPayable,
      paidAmount: paid,
      pendingAmount,
      paidAt: new Date().toISOString().slice(0, 10),
      paymentMethod,
      note,
    };
    db.salaries.unshift(sal);
    appendAudit(actor, 'PAY_SALARY', 'SALARY', sal.id, `Paid ₹${paid} to ${emp.name}`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  // Shift Handover
  app.post('/api/shifts/handover', requireAuth, requirePermission('MANAGE_SHIFTS'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const body = req.body as Partial<ShiftHandoverRecord>;
    const nowIso = new Date().toISOString();
    const record: ShiftHandoverRecord = {
      id: makeId('sh'),
      shiftDate: body.shiftDate || nowIso.slice(0, 10),
      shift: body.shift || 'MORNING',
      outgoingSupervisor: body.outgoingSupervisor || actor.name,
      incomingSupervisor: body.incomingSupervisor || '',
      totalSalesAmount: roundCurrency(Number(body.totalSalesAmount || 0)),
      cashCollected: roundCurrency(Number(body.cashCollected || 0)),
      upiCollected: roundCurrency(Number(body.upiCollected || 0)),
      cardCollected: roundCurrency(Number(body.cardCollected || 0)),
      petrolClosingStock: roundLitres(Number(body.petrolClosingStock || 0)),
      dieselClosingStock: roundLitres(Number(body.dieselClosingStock || 0)),
      powerClosingStock: roundLitres(Number(body.powerClosingStock || 0)),
      staffOnDuty: Array.isArray(body.staffOnDuty) ? body.staffOnDuty : [],
      pendingIssues: body.pendingIssues || '',
      status: 'PENDING',
      createdAt: nowIso,
      syncState: 'SYNCED',
    };
    db.shiftHandovers.unshift(record);
    db.notifications.unshift({
      id: makeId('notif'),
      type: 'SHIFT_HANDOVER',
      titleEn: `Shift Handover Submitted (${record.shift})`,
      titleHi: `शिफ्ट हैंडओवर प्रस्तुत (${record.shift})`,
      messageEn: `${record.outgoingSupervisor} submitted handover for ${record.shiftDate}.`,
      messageHi: `${record.outgoingSupervisor} ने ${record.shiftDate} का हैंडओवर प्रस्तुत किया।`,
      severity: 'INFO',
      targetRoles: ['OWNER', 'MANAGER'],
      read: false,
      createdAt: nowIso,
    });
    appendAudit(actor, 'SHIFT_HANDOVER', 'SHIFT_HANDOVER', record.id, `${record.shift} (${record.shiftDate})`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  app.post('/api/shifts/handover/:id/confirm', requireAuth, requirePermission('APPROVE_SALES'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const item = db.shiftHandovers.find((s) => s.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Shift handover not found' });
      return;
    }
    item.status = 'APPROVED';
    item.confirmedBy = actor.name;
    appendAudit(actor, 'CONFIRM_SHIFT_HANDOVER', 'SHIFT_HANDOVER', item.id, `Confirmed ${item.shift} (${item.shiftDate})`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  // Cash Reconciliation Approval
  app.post('/api/reconciliations/:id/approve', requireAuth, requirePermission('APPROVE_RECONCILIATION'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const rec = db.reconciliations.find((r) => r.id === req.params.id);
    if (!rec) {
      res.status(404).json({ error: 'Reconciliation not found' });
      return;
    }
    const { status } = req.body as { status?: ApprovalStatus };
    rec.approvalStatus = status === 'REJECTED' ? 'REJECTED' : 'APPROVED';
    rec.approvedBy = actor.name;
    appendAudit(actor, `RECONCILIATION_${rec.approvalStatus}`, 'RECONCILIATION', rec.id, `Variance ₹${rec.variance}`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  // Expense Approval (enforcing Manager Limit vs Owner)
  app.post('/api/expenses/:id/approve', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const exp = db.expenses.find((e) => e.id === req.params.id);
    if (!exp) {
      res.status(404).json({ error: 'Expense not found' });
      return;
    }
    const needsOwner = exp.amount > (db.settings.managerExpenseApprovalLimit || 5000);
    if (needsOwner && !ROLE_PERMISSIONS[actor.role]?.includes('APPROVE_EXPENSE_OWNER')) {
      res.status(403).json({ error: 'Amount exceeds Manager approval limit; Owner approval required' });
      return;
    }
    if (!needsOwner && !ROLE_PERMISSIONS[actor.role]?.includes('APPROVE_EXPENSE_MANAGER') && !ROLE_PERMISSIONS[actor.role]?.includes('APPROVE_EXPENSE_OWNER')) {
      res.status(403).json({ error: 'Not authorized to approve expenses' });
      return;
    }
    const { status } = req.body as { status?: ApprovalStatus };
    exp.approvalStatus = status === 'REJECTED' ? 'REJECTED' : 'APPROVED';
    exp.approvedBy = actor.name;
    exp.updatedAt = new Date().toISOString();
    appendAudit(actor, `EXPENSE_${exp.approvalStatus}`, 'EXPENSE', exp.id, `${exp.category} ₹${exp.amount}`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  // Machines & Nozzles
  app.post('/api/machines', requireAuth, requirePermission('MANAGE_MACHINES'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const { code, name, nozzleNumber, fuelType, initialMeter } = req.body as {
      code?: string;
      name?: string;
      nozzleNumber?: string;
      fuelType?: FuelCode;
      initialMeter?: number;
    };
    if (code && name) {
      const mac: MachineRecord = {
        id: makeId('mac'),
        code,
        name,
        status: 'ACTIVE',
        maintenanceNotes: '',
        repairExpenseTotal: 0,
      };
      db.machines.push(mac);
      if (nozzleNumber && fuelType) {
        const noz: NozzleRecord = {
          id: makeId('noz'),
          machineId: mac.id,
          nozzleNumber,
          fuelType,
          currentMeterReading: Number(initialMeter || 0),
          active: true,
        };
        db.nozzles.push(noz);
      }
      appendAudit(actor, 'ADD_MACHINE', 'MACHINE', mac.id, `${mac.code} - ${mac.name}`);
      persistDb();
    }
    res.json({ database: redactDatabaseForUser(actor) });
  });

  app.post('/api/nozzles', requireAuth, requirePermission('MANAGE_MACHINES'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const { machineId, nozzleNumber, fuelType, currentMeterReading } = req.body as Partial<NozzleRecord>;
    if (!machineId || !nozzleNumber || !fuelType) {
      res.status(400).json({ error: 'Machine, nozzle number, and fuel type required' });
      return;
    }
    const noz: NozzleRecord = {
      id: makeId('noz'),
      machineId,
      nozzleNumber,
      fuelType,
      currentMeterReading: Number(currentMeterReading || 0),
      active: true,
    };
    db.nozzles.push(noz);
    appendAudit(actor, 'ADD_NOZZLE', 'NOZZLE', noz.id, `${noz.nozzleNumber} (${noz.fuelType})`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  app.patch('/api/machines/:id', requireAuth, requirePermission('MANAGE_MACHINES'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const mac = db.machines.find((m) => m.id === req.params.id);
    if (!mac) {
      res.status(404).json({ error: 'Machine not found' });
      return;
    }
    const { status, maintenanceNotes, addRepairCost } = req.body as {
      status?: MachineRecord['status'];
      maintenanceNotes?: string;
      addRepairCost?: number;
    };
    if (status) mac.status = status;
    if (maintenanceNotes !== undefined) mac.maintenanceNotes = maintenanceNotes;
    if (addRepairCost && Number(addRepairCost) > 0) {
      mac.repairExpenseTotal = roundCurrency(mac.repairExpenseTotal + Number(addRepairCost));
      mac.lastMaintenanceDate = new Date().toISOString().slice(0, 10);
    }
    appendAudit(actor, 'UPDATE_MACHINE', 'MACHINE', mac.id, `Status=${mac.status}`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  // Daily Closing Report
  app.post('/api/daily-closings', requireAuth, requirePermission('SUBMIT_DAILY_CLOSING'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const body = req.body as Partial<DailyClosingReportRecord>;
    const nowIso = new Date().toISOString();
    const report: DailyClosingReportRecord = {
      id: makeId('dc'),
      date: body.date || nowIso.slice(0, 10),
      petrolSalesLitres: roundLitres(Number(body.petrolSalesLitres || 0)),
      petrolSalesAmount: roundCurrency(Number(body.petrolSalesAmount || 0)),
      dieselSalesLitres: roundLitres(Number(body.dieselSalesLitres || 0)),
      dieselSalesAmount: roundCurrency(Number(body.dieselSalesAmount || 0)),
      powerSalesLitres: roundLitres(Number(body.powerSalesLitres || 0)),
      powerSalesAmount: roundCurrency(Number(body.powerSalesAmount || 0)),
      totalLitresSold: roundLitres(Number(body.totalLitresSold || 0)),
      cashCollection: roundCurrency(Number(body.cashCollection || 0)),
      upiCollection: roundCurrency(Number(body.upiCollection || 0)),
      debitCardCollection: roundCurrency(Number(body.debitCardCollection || 0)),
      creditCardCollection: roundCurrency(Number(body.creditCardCollection || 0)),
      totalExpenses: roundCurrency(Number(body.totalExpenses || 0)),
      openingStockTotal: roundLitres(Number(body.openingStockTotal || 0)),
      deliveriesTotal: roundLitres(Number(body.deliveriesTotal || 0)),
      closingEstimatedStockTotal: roundLitres(Number(body.closingEstimatedStockTotal || 0)),
      physicalStockSummary: body.physicalStockSummary || 'Not recorded',
      attendancePresentCount: Number(body.attendancePresentCount || 0),
      shiftSummary: body.shiftSummary || '',
      pendingIssues: body.pendingIssues || '',
      submittedByManager: actor.name,
      submittedAt: nowIso,
      status: 'SUBMITTED',
    };
    db.dailyClosings.unshift(report);
    db.notifications.unshift({
      id: makeId('notif'),
      type: 'DAILY_CLOSING',
      titleEn: `Daily Closing Report (${report.date})`,
      titleHi: `दैनिक क्लोजिंग रिपोर्ट (${report.date})`,
      messageEn: `${actor.name} submitted daily closing report (${report.totalLitresSold.toFixed(1)} L).`,
      messageHi: `${actor.name} ने दैनिक क्लोजिंग रिपोर्ट प्रस्तुत की।`,
      severity: 'INFO',
      targetRoles: ['OWNER'],
      read: false,
      createdAt: nowIso,
    });
    appendAudit(actor, 'SUBMIT_DAILY_CLOSING', 'DAILY_CLOSING', report.id, `Date ${report.date}`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  app.post('/api/daily-closings/:id/ack', requireAuth, requirePermission('VIEW_OWNER_DASHBOARD'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const dc = db.dailyClosings.find((d) => d.id === req.params.id);
    if (!dc) {
      res.status(404).json({ error: 'Closing report not found' });
      return;
    }
    dc.status = 'ACKNOWLEDGED';
    dc.ownerAcknowledgedBy = actor.name;
    appendAudit(actor, 'ACK_DAILY_CLOSING', 'DAILY_CLOSING', dc.id, `Acknowledged ${dc.date}`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  // Customer Complaints & Feedback
  app.post('/api/complaints', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const { subject, description, photoUrl } = req.body as {
      subject?: string;
      description?: string;
      photoUrl?: string;
    };
    if (!subject || !description) {
      res.status(400).json({ error: 'Subject and description are required' });
      return;
    }
    const nowIso = new Date().toISOString();
    const complaint: ComplaintRecord = {
      id: makeId('cmp'),
      ticketNumber: `TKT-${Math.floor(100 + Math.random() * 900)}`,
      customerId: actor.id,
      customerName: actor.name,
      customerMobile: actor.mobile,
      subject: subject.trim(),
      description: description.trim(),
      photoUrl: photoUrl && photoUrl.startsWith('data:image/') ? photoUrl : undefined,
      status: 'SUBMITTED',
      createdAt: nowIso.slice(0, 10),
      updatedAt: nowIso,
    };
    db.complaints.unshift(complaint);
    db.notifications.unshift({
      id: makeId('notif'),
      type: 'COMPLAINT',
      titleEn: `New Customer Complaint ${complaint.ticketNumber}`,
      titleHi: `नई ग्राहक शिकायत ${complaint.ticketNumber}`,
      messageEn: `${complaint.customerName}: ${complaint.subject}`,
      messageHi: `${complaint.customerName}: ${complaint.subject}`,
      severity: 'WARNING',
      targetRoles: ['OWNER', 'MANAGER'],
      read: false,
      createdAt: nowIso,
    });
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  app.patch('/api/complaints/:id', requireAuth, requirePermission('MANAGE_CUSTOMERS_INTERNAL'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const cmp = db.complaints.find((c) => c.id === req.params.id);
    if (!cmp) {
      res.status(404).json({ error: 'Complaint not found' });
      return;
    }
    const { status, resolutionNote } = req.body as { status?: ComplaintStatus; resolutionNote?: string };
    if (status) cmp.status = status;
    if (resolutionNote !== undefined) cmp.resolutionNote = resolutionNote;
    cmp.updatedAt = new Date().toISOString();
    appendAudit(actor, 'UPDATE_COMPLAINT', 'COMPLAINT', cmp.id, `${cmp.ticketNumber} -> ${cmp.status}`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  app.post('/api/feedback', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const { rating, comment } = req.body as { rating?: number; comment?: string };
    const safeRating = Math.min(5, Math.max(1, Number(rating || 5)));
    const fb: FeedbackRecord = {
      id: makeId('fb'),
      customerId: actor.id,
      customerName: actor.name,
      rating: safeRating,
      comment: String(comment || '').trim(),
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.feedbacks.unshift(fb);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  // Settings, Fuel Rates, Manager Photo & User Management
  app.patch('/api/settings', requireAuth, requirePermission('MANAGE_SETTINGS'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const { settings, fuelTypes } = req.body as {
      settings?: Partial<BusinessSettings>;
      fuelTypes?: { code: FuelCode; sellingPricePerLitre: number; purchaseCostPerLitre: number }[];
    };
    if (settings) {
      db.settings = {
        ...db.settings,
        ...settings,
        isDemoData: settings.isDemoData !== undefined ? settings.isDemoData : db.settings.isDemoData,
      };
    }
    if (Array.isArray(fuelTypes)) {
      const nowIso = new Date().toISOString();
      for (const ft of fuelTypes) {
        const target = db.fuelTypes.find((f) => f.code === ft.code);
        if (target) {
          target.sellingPricePerLitre = roundCurrency(Number(ft.sellingPricePerLitre));
          target.purchaseCostPerLitre = roundCurrency(Number(ft.purchaseCostPerLitre));
          target.updatedAt = nowIso;
        }
      }
    }
    appendAudit(actor, 'UPDATE_SETTINGS', 'SETTINGS', 'global', 'Updated station settings / fuel rates');
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  app.post('/api/settings/manager-photo', requireAuth, requirePermission('MANAGE_MANAGER_PHOTO'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const { photoDataUrl, useInIcon } = req.body as { photoDataUrl?: string | null; useInIcon?: boolean };
    if (photoDataUrl !== undefined) {
      if (photoDataUrl !== null && !photoDataUrl.startsWith('data:image/') && !photoDataUrl.startsWith('/assets/')) {
        res.status(400).json({ error: 'Invalid image format' });
        return;
      }
      db.settings.managerPhotoUrl = photoDataUrl;
      const mgrEmp = db.employees.find((e) => e.role === 'MANAGER');
      if (mgrEmp) mgrEmp.photoUrl = photoDataUrl || undefined;
    }
    if (useInIcon !== undefined) {
      db.settings.useManagerPhotoInIcon = Boolean(useInIcon);
    }
    appendAudit(actor, 'UPDATE_MANAGER_PHOTO', 'SETTINGS', 'manager-photo', 'Updated Manager profile photo / icon setting');
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  app.post('/api/users', requireAuth, requirePermission('MANAGE_SETTINGS'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const { name, mobile, role, password, pin } = req.body as {
      name?: string;
      mobile?: string;
      role?: RoleId;
      password?: string;
      pin?: string;
    };
    if (!name || !mobile || !role || !password || !pin) {
      res.status(400).json({ error: 'Name, mobile, role, password, and PIN are required' });
      return;
    }
    if (db.users.some((u) => u.mobile === mobile)) {
      res.status(409).json({ error: 'Mobile number already registered' });
      return;
    }
    const nowIso = new Date().toISOString();
    const newUser: UserAccount = {
      id: makeId('usr'),
      name,
      mobile,
      role,
      passwordHash: hashSecret(password),
      pinHash: hashSecret(pin),
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.users.push(newUser);
    appendAudit(actor, 'CREATE_USER', 'USER', newUser.id, `Created ${role} user ${name}`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    for (const n of db.notifications) {
      if (n.targetRoles.includes(actor.role)) n.read = true;
    }
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  // Backups & Restoration
  app.post('/api/backups', requireAuth, requirePermission('MANAGE_BACKUPS'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const { type } = req.body as { type?: BackupRecord['type'] };
    const id = makeId('bkp');
    const serialized = JSON.stringify(db, null, 2);
    fs.writeFileSync(path.join(BACKUPS_DIR, `${id}.json`), serialized, 'utf8');
    const record: BackupRecord = {
      id,
      createdAt: new Date().toISOString(),
      type: type || 'MANUAL',
      createdBy: actor.name,
      recordCount: db.sales.length + db.expenses.length + db.employees.length + db.tanks.length,
      sizeBytes: Buffer.byteLength(serialized, 'utf8'),
      status: 'COMPLETED',
    };
    db.backups.unshift(record);
    db.notifications.unshift({
      id: makeId('notif'),
      type: 'BACKUP',
      titleEn: `Backup Completed (${record.id})`,
      titleHi: `बैकअप पूर्ण (${record.id})`,
      messageEn: `${record.recordCount} records archived (${(record.sizeBytes / 1024).toFixed(1)} KB).`,
      messageHi: `${record.recordCount} रिकॉर्ड सुरक्षित किए गए।`,
      severity: 'INFO',
      targetRoles: ['OWNER'],
      read: false,
      createdAt: record.createdAt,
    });
    appendAudit(actor, 'CREATE_BACKUP', 'BACKUP', id, `${record.type} backup created`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  app.post('/api/backups/:id/restore', requireAuth, requirePermission('MANAGE_BACKUPS'), (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const targetFile = path.join(BACKUPS_DIR, `${path.basename(req.params.id)}.json`);
    if (!fs.existsSync(targetFile)) {
      res.status(404).json({ error: 'Backup snapshot file not found' });
      return;
    }
    const restored = JSON.parse(fs.readFileSync(targetFile, 'utf8')) as StoredDatabase;
    const prevBackups = db.backups;
    db = restored;
    db.backups = prevBackups.map((b) => (b.id === req.params.id ? { ...b, status: 'RESTORED' } : b));
    appendAudit(actor, 'RESTORE_BACKUP', 'BACKUP', req.params.id, `Restored snapshot ${req.params.id}`);
    persistDb();
    res.json({ database: redactDatabaseForUser(actor) });
  });

  // Server-side Gemini AI Assistant & Receipt Scanner (@google/genai)
  class GeminiConfigError extends Error {
    statusCode: number;
    constructor(message: string, statusCode = 503) {
      super(message);
      this.statusCode = statusCode;
    }
  }

  function getGeminiClient(): GoogleGenAI {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      throw new GeminiConfigError(
        'GEMINI_API_KEY is not configured. Check your API key in the Settings > Secrets panel.',
        503
      );
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  async function withGeminiRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
    let lastErr: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const status = (err as { status?: number })?.status;
        const isTransient = status === 500 || status === 503 || /ECONNRESET|ETIMEDOUT|503|500|UNAVAILABLE/i.test(msg);
        if (!isTransient || attempt === maxAttempts) break;
        await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt - 1)));
      }
    }
    throw lastErr;
  }

  function sendGeminiError(res: Response, err: unknown): void {
    if (err instanceof GeminiConfigError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    const status = Number((err as { status?: number })?.status || 502);
    const rawMsg = err instanceof Error ? err.message : 'Gemini AI request failed';
    if (status === 403 || status === 400 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(rawMsg)) {
      res.status(status === 403 ? 403 : 400).json({
        error: `Gemini API key error (${rawMsg}). Please verify GEMINI_API_KEY in the Settings > Secrets panel.`,
      });
      return;
    }
    if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMsg)) {
      res.status(429).json({
        error: 'Gemini API quota or rate limit reached. Please try again shortly or check billing in Settings > Secrets.',
      });
      return;
    }
    res.status(status >= 400 && status < 600 ? status : 502).json({ error: rawMsg });
  }

  app.post('/api/ai/assistant', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const { prompt, history, lang } = req.body as {
      prompt?: string;
      history?: { role?: string; text?: string }[];
      lang?: 'en' | 'hi';
    };
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) {
      res.status(400).json({ error: 'Please enter a question or prompt.' });
      return;
    }
    if (cleanPrompt.length > 2000) {
      res.status(400).json({ error: 'Prompt must be 2000 characters or fewer.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const redactedDb = redactDatabaseForUser(actor);
      const stationSummary = buildRoleScopedAiSummary(redactedDb, actor);
      const preferredLang = lang === 'hi' ? 'Hindi (Devanagari)' : 'English (or Hindi if the user writes in Hindi)';

      const systemInstruction = [
        'You are the dedicated Operations & Service AI Assistant for Manish Paswan Petrol Pump (an IndianOil-authorized fuel station managed via Manish Paswan Fuel Manager).',
        'Never present this app or yourself as an official IndianOil corporate system.',
        `Respond in ${preferredLang}. Use Indian Rupee (₹) formatting and Litres (L) for fuel volumes.`,
        `The authenticated user is "${actor.name}" with role "${actor.role}". Answer strictly using the STATION_CONTEXT JSON below and general petrol pump management best practices.`,
        'Never invent figures, sales, tank levels, receipts, or financial metrics that are not present in STATION_CONTEXT. If information is outside the user role scope, state that clearly.',
        'Keep answers concise, structured with clear bullet points, and actionable (around 150-250 words unless a fuller breakdown is requested).',
        '',
        `STATION_CONTEXT (${db.settings.isDemoData ? 'DEMO DATA ACTIVE' : 'LIVE DATA'}):`,
        JSON.stringify(stationSummary),
      ].join('\n');

      const safeHistory = Array.isArray(history)
        ? history
            .slice(-8)
            .filter(
              (h) =>
                (h?.role === 'user' || h?.role === 'model') &&
                typeof h?.text === 'string' &&
                h.text.trim().length > 0
            )
            .map((h) => ({
              role: h.role as 'user' | 'model',
              parts: [{ text: String(h.text).trim().slice(0, 2000) }],
            }))
        : [];

      const contents = [
        ...safeHistory,
        { role: 'user' as const, parts: [{ text: cleanPrompt }] },
      ];

      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try rephrasing your question.' });
        return;
      }

      if (actor.role !== 'CUSTOMER') {
        appendAudit(actor, 'AI_ASSISTANT_QUERY', 'AI', actor.id, cleanPrompt.slice(0, 120));
        persistDb();
      }
      res.json({ reply, model: 'gemini-4-hydrogen' });
    } catch (err) {
      sendGeminiError(res, err);
    }
  });

  app.post('/api/ai/scan-receipt', requireAuth, requirePermission('SUBMIT_EXPENSE'), async (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const { imageDataUrl } = req.body as { imageDataUrl?: string };
    const parsedImg = parseDataUrlImage(imageDataUrl || '');
    if (!parsedImg) {
      res.status(400).json({ error: 'Valid PNG, JPEG, or WebP receipt image is required.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: parsedImg.mimeType,
                  data: parsedImg.base64Data,
                },
              },
              {
                text: 'Extract expense details from this petrol pump expense receipt or bill image. Choose category from: ELECTRICITY_BILL, STAFF_SALARY, MACHINE_REPAIR, GENERATOR, CLEANING, OFFICE, INTERNET_MOBILE, MAINTENANCE, WATER, OTHER. Choose paymentMethod from: CASH, UPI, DEBIT_CARD, CREDIT_CARD. Return total amount in INR, a concise description, and YYYY-MM-DD date if visible.',
              },
            ],
          },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                amount: {
                  type: Type.NUMBER,
                  description: 'Total bill or receipt amount in INR',
                },
                category: {
                  type: Type.STRING,
                  description: 'Matching ExpenseCategory enum value',
                },
                description: {
                  type: Type.STRING,
                  description: 'Concise vendor/item description for the station expense log',
                },
                paymentMethod: {
                  type: Type.STRING,
                  description: 'CASH, UPI, DEBIT_CARD, or CREDIT_CARD',
                },
                date: {
                  type: Type.STRING,
                  description: 'YYYY-MM-DD invoice date if visible, else empty string',
                },
              },
            },
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson) as unknown;
      const extracted = normalizeScannedReceipt(parsed);
      appendAudit(actor, 'AI_SCAN_RECEIPT', 'EXPENSE', actor.id, `Extracted category=${extracted.category}`);
      persistDb();
      res.json({ extracted });
    } catch (err) {
      sendGeminiError(res, err);
    }
  });

  // Download Native Android Kotlin / Compose Project as .zip
  app.get('/api/android/download-zip', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (actor.role === 'CUSTOMER') {
      res.status(403).json({ error: 'Only staff accounts can download the Android project package.' });
      return;
    }
    const androidDir = path.resolve(__dirname, 'android');
    if (!fs.existsSync(androidDir)) {
      res.status(404).json({ error: 'Android source directory not found.' });
      return;
    }

    try {
      const zip = new JSZip();
      const rootFolder = zip.folder('ManishPaswanFuelManager')!;

      const addDirToZip = (dirPath: string, zipFolder: JSZip) => {
        const entries = fs.readdirSync(dirPath, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dirPath, entry.name);
          if (entry.isDirectory()) {
            addDirToZip(fullPath, zipFolder.folder(entry.name)!);
          } else if (entry.isFile()) {
            zipFolder.file(entry.name, fs.readFileSync(fullPath));
          }
        }
      };

      addDirToZip(androidDir, rootFolder);

      // Include current Manager photo inside res/drawable if available
      const photoUrl = db.settings.managerPhotoUrl;
      if (photoUrl) {
        if (photoUrl.startsWith('/assets/')) {
          const publicAssetPath = path.join(__dirname, 'public', photoUrl.replace(/^\/+/, ''));
          if (fs.existsSync(publicAssetPath)) {
            rootFolder.file('app/src/main/res/drawable/manager_photo.jpg', fs.readFileSync(publicAssetPath));
          }
        } else {
          const parsed = parseDataUrlImage(photoUrl);
          if (parsed) {
            const ext = parsed.mimeType === 'image/png' ? 'png' : 'jpg';
            rootFolder.file(
              `app/src/main/res/drawable/manager_photo.${ext}`,
              Buffer.from(parsed.base64Data, 'base64')
            );
          }
        }
      }

      // Include GitHub Actions APK workflow inside the ZIP for cloud APK compilation
      rootFolder.file(
        '.github/workflows/build-apk.yml',
        `name: Build Android Debug APK
on:
  workflow_dispatch:
  push:
    branches: [ main ]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '17'
      - uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.9'
      - name: Build Debug APK
        run: gradle assembleDebug --no-daemon
      - uses: actions/upload-artifact@v4
        with:
          name: manish-paswan-fuel-manager-debug-apk
          path: app/build/outputs/apk/debug/*.apk
`
      );

      const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="manish-paswan-fuel-manager-android.zip"');
      res.send(buffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to build Android ZIP package.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Manish Paswan Fuel Manager listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
