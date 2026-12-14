export type RoleId =
  | 'OWNER'
  | 'MANAGER'
  | 'SUPERVISOR'
  | 'OPERATOR'
  | 'ACCOUNTANT'
  | 'OTHER_STAFF'
  | 'CUSTOMER';

export type PermissionKey =
  | 'VIEW_OWNER_DASHBOARD'
  | 'VIEW_MANAGER_DASHBOARD'
  | 'MANAGE_SALES'
  | 'APPROVE_SALES'
  | 'MANAGE_STOCK'
  | 'CONFIGURE_TANKS'
  | 'MANAGE_EMPLOYEES'
  | 'MANAGE_ATTENDANCE'
  | 'SELF_ATTENDANCE'
  | 'MANAGE_SHIFTS'
  | 'MANAGE_PAYMENTS'
  | 'APPROVE_RECONCILIATION'
  | 'SUBMIT_EXPENSE'
  | 'APPROVE_EXPENSE_MANAGER'
  | 'APPROVE_EXPENSE_OWNER'
  | 'MANAGE_MACHINES'
  | 'VIEW_PROFIT_LOSS'
  | 'SUBMIT_DAILY_CLOSING'
  | 'GENERATE_REPORTS'
  | 'MANAGE_CUSTOMERS_INTERNAL'
  | 'CUSTOMER_PORTAL'
  | 'MANAGE_SETTINGS'
  | 'MANAGE_MANAGER_PHOTO'
  | 'MANAGE_BACKUPS'
  | 'VIEW_AUDIT_LOGS';

export type FuelCode = 'PETROL' | 'DIESEL' | 'POWER_PETROL';
export type PaymentMethod = 'CASH' | 'UPI' | 'DEBIT_CARD' | 'CREDIT_CARD';
export type ShiftCode = 'MORNING' | 'EVENING' | 'NIGHT';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type MachineStatus = 'ACTIVE' | 'INACTIVE' | 'UNDER_MAINTENANCE';
export type ComplaintStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'CLOSED';
export type SyncState = 'SYNCED' | 'PENDING_SYNC' | 'CONFLICT';

export interface RoleDefinition {
  id: RoleId;
  nameEn: string;
  nameHi: string;
  descriptionEn: string;
  permissions: PermissionKey[];
}

export interface UserAccount {
  id: string;
  name: string;
  mobile: string;
  role: RoleId;
  passwordHash?: string; // Server-side scrypt hash, never returned to client
  pinHash?: string;      // Server-side scrypt hash
  active: boolean;
  employeeId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeRecord {
  id: string;
  employeeCode: string;
  name: string;
  mobile: string;
  address: string;
  designation: string;
  role: RoleId;
  joiningDate: string;
  payType: 'MONTHLY' | 'DAILY';
  monthlySalary: number;
  dailyWage: number;
  dutyShift: ShiftCode;
  emergencyContact: string;
  photoUrl?: string;
  active: boolean;
  advanceBalance: number;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string; // YYYY-MM-DD
  shift: ShiftCode;
  checkInTime: string;
  checkOutTime?: string;
  status: 'PRESENT' | 'HALF_DAY' | 'ABSENT' | 'LEAVE';
  markedBy: string;
  correctionNote?: string;
  syncState: SyncState;
  updatedAt: string;
}

export interface LeaveRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  fromDate: string;
  toDate: string;
  reason: string;
  status: ApprovalStatus;
  approvedBy?: string;
  createdAt: string;
}

export interface SalaryRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  month: string; // YYYY-MM
  daysWorked: number;
  grossPay: number;
  advanceDeducted: number;
  netPayable: number;
  paidAmount: number;
  pendingAmount: number;
  paidAt?: string;
  paymentMethod?: PaymentMethod;
  note?: string;
}

export interface ShiftConfig {
  code: ShiftCode;
  nameEn: string;
  nameHi: string;
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  crossesMidnight: boolean;
}

export interface ShiftHandoverRecord {
  id: string;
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
  confirmedBy?: string;
  status: ApprovalStatus;
  createdAt: string;
  syncState: SyncState;
}

export interface FuelTypeConfig {
  code: FuelCode;
  nameEn: string;
  nameHi: string;
  sellingPricePerLitre: number;
  purchaseCostPerLitre: number;
  updatedAt: string;
}

export interface FuelSaleRecord {
  id: string;
  clientMutationId: string;
  timestamp: string;
  businessDate: string;
  fuelType: FuelCode;
  nozzleId: string;
  nozzleLabel: string;
  openingMeter: number;
  closingMeter: number;
  quantityLitres: number;
  pricePerLitre: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  operatorId: string;
  operatorName: string;
  shift: ShiftCode;
  approvalStatus: ApprovalStatus;
  approvedBy?: string;
  editHistory: { editedAt: string; editedBy: string; note: string }[];
  syncState: SyncState;
  updatedAt: string;
}

export interface MeterReadingRecord {
  id: string;
  timestamp: string;
  shift: ShiftCode;
  nozzleId: string;
  nozzleLabel: string;
  fuelType: FuelCode;
  openingReading: number;
  closingReading: number;
  recordedBy: string;
  syncState: SyncState;
}

export interface TankRecord {
  id: string;
  name: string;
  fuelType: FuelCode;
  capacityLitres: number; // 0 if not yet configured by Owner
  lowStockThresholdLitres: number;
  openingStockLitres: number;
  estimatedStockLitres: number;
  physicalMeasuredLitres: number | null;
  physicalMeasuredAt: string | null;
  physicalMeasuredBy?: string;
  updatedAt: string;
}

export interface StockTransactionRecord {
  id: string;
  timestamp: string;
  tankId: string;
  fuelType: FuelCode;
  type: 'DELIVERY' | 'SALES_DEDUCTION' | 'ADJUSTMENT' | 'PHYSICAL_DIP';
  litresDelta: number;
  balanceAfterLitres: number;
  referenceId?: string;
  note: string;
  recordedBy: string;
  syncState: SyncState;
}

export interface FuelDeliveryRecord {
  id: string;
  timestamp: string;
  tankId: string;
  fuelType: FuelCode;
  invoiceNumber: string;
  supplierName: string;
  quantityLitres: number;
  purchaseRatePerLitre: number;
  totalCost: number;
  recordedBy: string;
  syncState: SyncState;
}

export interface MachineRecord {
  id: string;
  code: string;
  name: string;
  status: MachineStatus;
  lastMaintenanceDate?: string;
  nextMaintenanceDue?: string;
  maintenanceNotes: string;
  repairExpenseTotal: number;
}

export interface NozzleRecord {
  id: string;
  machineId: string;
  nozzleNumber: string;
  fuelType: FuelCode;
  currentMeterReading: number;
  active: boolean;
}

export type ExpenseCategory =
  | 'ELECTRICITY_BILL'
  | 'STAFF_SALARY'
  | 'MACHINE_REPAIR'
  | 'GENERATOR'
  | 'CLEANING'
  | 'OFFICE'
  | 'INTERNET_MOBILE'
  | 'MAINTENANCE'
  | 'WATER'
  | 'OTHER';

export interface ExpenseRecord {
  id: string;
  clientMutationId: string;
  date: string;
  category: ExpenseCategory;
  amount: number;
  description: string;
  paymentMethod: PaymentMethod;
  receiptPhotoUrl?: string;
  submittedBy: string;
  approvalStatus: ApprovalStatus;
  approvedBy?: string;
  approvalLevelRequired: 'MANAGER' | 'OWNER';
  syncState: SyncState;
  updatedAt: string;
}

export interface CashReconciliationRecord {
  id: string;
  date: string;
  shift: ShiftCode | 'ALL_DAY';
  expectedCash: number;
  actualCash: number;
  variance: number; // actual - expected (+ excess, - shortage)
  upiTotal: number;
  debitCardTotal: number;
  creditCardTotal: number;
  submittedBy: string;
  approvalStatus: ApprovalStatus;
  approvedBy?: string;
  note?: string;
  createdAt: string;
  syncState: SyncState;
}

export interface CustomerRecord {
  id: string;
  name: string;
  mobile: string;
  vehicleNumber?: string;
  email?: string;
  registeredAt: string;
}

export interface DigitalReceiptRecord {
  id: string;
  receiptNumber: string;
  customerId?: string;
  customerMobile?: string;
  vehicleNumber?: string;
  timestamp: string;
  fuelType: FuelCode;
  quantityLitres: number;
  pricePerLitre: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  nozzleLabel: string;
}

export interface ComplaintRecord {
  id: string;
  ticketNumber: string;
  customerId: string;
  customerName: string;
  customerMobile: string;
  subject: string;
  description: string;
  photoUrl?: string;
  status: ComplaintStatus;
  resolutionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FeedbackRecord {
  id: string;
  customerId: string;
  customerName: string;
  rating: number; // 1..5
  comment: string;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  type:
    | 'LOW_STOCK'
    | 'PENDING_SALE'
    | 'PENDING_EXPENSE'
    | 'ATTENDANCE'
    | 'SHIFT_HANDOVER'
    | 'DAILY_CLOSING'
    | 'MAINTENANCE'
    | 'COMPLAINT'
    | 'BACKUP'
    | 'SYNC_FAILURE';
  titleEn: string;
  titleHi: string;
  messageEn: string;
  messageHi: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  targetRoles: RoleId[];
  read: boolean;
  createdAt: string;
}

export interface DailyClosingReportRecord {
  id: string;
  date: string;
  petrolSalesLitres: number;
  petrolSalesAmount: number;
  dieselSalesLitres: number;
  dieselSalesAmount: number;
  powerSalesLitres: number;
  powerSalesAmount: number;
  totalLitresSold: number;
  cashCollection: number;
  upiCollection: number;
  debitCardCollection: number;
  creditCardCollection: number;
  totalExpenses: number;
  openingStockTotal: number;
  deliveriesTotal: number;
  closingEstimatedStockTotal: number;
  physicalStockSummary: string;
  attendancePresentCount: number;
  shiftSummary: string;
  pendingIssues: string;
  submittedByManager: string;
  submittedAt: string;
  ownerAcknowledgedBy?: string;
  status: 'SUBMITTED' | 'ACKNOWLEDGED';
}

export interface AuditLogRecord {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: RoleId;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
}

export interface BackupRecord {
  id: string;
  createdAt: string;
  type: 'DAILY_AUTO' | 'WEEKLY_AUTO' | 'MANUAL';
  createdBy: string;
  recordCount: number;
  sizeBytes: number;
  status: 'COMPLETED' | 'RESTORED';
}

export interface BusinessSettings {
  appName: string;
  businessName: string;
  dealerAuthorizationNote: string;
  address: string;
  contactNumber: string;
  gstNumber: string;
  mapsQuery: string;
  managerName: string;
  managerDesignation: string;
  managerPhotoUrl: string | null;
  useManagerPhotoInIcon: boolean;
  managerExpenseApprovalLimit: number;
  otherConfiguredDailyCost: number;
  autoLogoutMinutes: number;
  autoBackupFrequency: 'DAILY' | 'WEEKLY';
  isDemoData: boolean;
}

export interface OfflineMutation {
  clientMutationId: string;
  entityType: 'SALE' | 'EXPENSE' | 'ATTENDANCE' | 'DELIVERY' | 'PHYSICAL_DIP' | 'RECONCILIATION';
  payload: unknown;
  createdAt: string;
  retryCount: number;
  lastError?: string;
}

export interface FuelManagerDatabase {
  settings: BusinessSettings;
  roles: RoleDefinition[];
  users: UserAccount[];
  employees: EmployeeRecord[];
  attendance: AttendanceRecord[];
  leaves: LeaveRecord[];
  salaries: SalaryRecord[];
  shifts: ShiftConfig[];
  shiftHandovers: ShiftHandoverRecord[];
  fuelTypes: FuelTypeConfig[];
  sales: FuelSaleRecord[];
  meterReadings: MeterReadingRecord[];
  tanks: TankRecord[];
  stockTransactions: StockTransactionRecord[];
  deliveries: FuelDeliveryRecord[];
  machines: MachineRecord[];
  nozzles: NozzleRecord[];
  expenses: ExpenseRecord[];
  reconciliations: CashReconciliationRecord[];
  customers: CustomerRecord[];
  receipts: DigitalReceiptRecord[];
  complaints: ComplaintRecord[];
  feedbacks: FeedbackRecord[];
  notifications: NotificationRecord[];
  dailyClosings: DailyClosingReportRecord[];
  auditLogs: AuditLogRecord[];
  backups: BackupRecord[];
}
