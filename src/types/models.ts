export type RoleId = 'owner' | 'receptionist' | 'stylist' | 'cashier' | 'stock_clerk';

export type PermissionAction = 'view' | 'create' | 'edit' | 'approve' | 'archive' | 'export';

export type ModuleKey =
  | 'dashboard'
  | 'customers'
  | 'services'
  | 'appointments'
  | 'staff'
  | 'stock'
  | 'billing'
  | 'reports'
  | 'settings';

export type Branch = {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  openTime: string;
  closeTime: string;
  active: boolean;
};

export type Chair = {
  id: string;
  code: string;
  name: string;
  branchId: string;
  zone: 'Hair Studio' | 'Color Bar' | 'Spa Room' | 'Bridal Suite' | 'Nail Bar';
  active: boolean;
};

export type CustomerStatus = 'Active' | 'VIP' | 'Inactive' | 'Archived';

export interface Customer {
  id: string;
  refId: string;
  name: string;
  contact: string;
  email?: string;
  gender?: 'Female' | 'Male' | 'Other' | 'Prefer not to say';
  branchId: string;
  preferredStylistId?: string;
  preferences: string;
  allergiesNote?: string;
  notes: string;
  loyaltyFlag: boolean;
  loyaltyPoints: number;
  status: CustomerStatus;
  createdAt: string;
  updatedAt: string;
}

export type ServiceCategory =
  | 'Haircut & Styling'
  | 'Hair Color'
  | 'Hair Treatment'
  | 'Facial & Skin'
  | 'Bridal & Makeup'
  | 'Manicure & Pedicure'
  | 'Spa & Wellness'
  | 'Package';

export interface ServiceItem {
  id: string;
  refId: string;
  name: string;
  category: ServiceCategory;
  description: string;
  durationMinutes: number;
  price: number;
  isPackage: boolean;
  packageVisits?: number;
  packageValidityDays?: number;
  includedServiceIds?: string[];
  requiredSkills: string[];
  active: boolean;
  status: 'Active' | 'Seasonal' | 'Archived';
  createdAt: string;
  updatedAt: string;
}

export type AppointmentStatus =
  | 'Scheduled'
  | 'Confirmed'
  | 'Checked In'
  | 'In Progress'
  | 'Completed'
  | 'No Show'
  | 'Cancelled'
  | 'Archived';

export interface Appointment {
  id: string;
  refId: string;
  branchId: string;
  customerId: string;
  serviceId: string;
  serviceSnapshotName: string;
  serviceSnapshotPrice: number;
  stylistId: string;
  chairId: string;
  startTime: string; // ISO string
  endTime: string; // ISO string
  durationMinutes: number;
  status: AppointmentStatus;
  notes: string;
  completionChecklist: {
    consultationDone: boolean;
    productUsedLogged: boolean;
    aftercareShared: boolean;
  };
  exceptionNote?: string;
  invoiceId?: string;
  createdAt: string;
  updatedAt: string;
}

export type AttendanceStatus = 'Present' | 'Late' | 'On Leave' | 'Off Duty' | 'Absent';
export type CommissionMethod = 'Flat Percentage' | 'Tiered Percentage' | 'Service Fixed';

export interface StaffMember {
  id: string;
  refId: string;
  name: string;
  phone: string;
  roleTitle: string;
  branchId: string;
  skills: string[];
  shiftName: 'Morning (09:30–18:00)' | 'Mid (11:00–19:30)' | 'Evening (13:00–21:00)';
  attendance: AttendanceStatus;
  commissionMethod: CommissionMethod;
  commissionRate: number; // percentage (e.g., 15) or fixed INR amount
  active: boolean;
  status: 'Active' | 'On Leave' | 'Archived';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type StockCategory =
  | 'Hair Care'
  | 'Hair Color'
  | 'Skin Care'
  | 'Styling Tools'
  | 'Nail Care'
  | 'Wellness & Oils'
  | 'Consumables';

export type StockMovementType = 'Receipt' | 'Retail Sale' | 'Salon Use' | 'Adjustment' | 'Return' | 'Damage';

export interface StockItem {
  id: string;
  refId: string;
  sku: string;
  name: string;
  brand: string;
  category: StockCategory;
  unit: 'Bottle' | 'Tube' | 'Box' | 'Jar' | 'Kit' | 'Piece' | 'Pack';
  expiryDate?: string; // YYYY-MM-DD
  onHand: number;
  reorderLevel: number;
  purchasePrice: number;
  sellingPrice: number;
  branchId: string;
  status: 'In Stock' | 'Low Stock' | 'Out of Stock' | 'Expiring Soon' | 'Archived';
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  refId: string;
  stockItemId: string;
  type: StockMovementType;
  quantityDelta: number; // positive for receipt/return, negative for sale/use/damage
  unitCost: number;
  balanceAfter: number;
  referenceDocId?: string;
  reason: string;
  actorName: string;
  createdAt: string;
}

export interface Membership {
  id: string;
  refId: string;
  customerId: string;
  servicePackageId: string;
  packageName: string;
  totalVisits: number;
  usedVisits: number;
  remainingVisits: number;
  purchasePrice: number;
  purchaseDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  status: 'Active' | 'Exhausted' | 'Expired' | 'Cancelled';
  createdAt: string;
  updatedAt: string;
}

export type InvoiceLineKind = 'service' | 'retail' | 'membership';

export interface InvoiceLineItem {
  id: string;
  kind: InvoiceLineKind;
  refEntityId: string;
  name: string;
  quantity: number;
  rate: number;
  amount: number;
}

export type PaymentMethod = 'UPI' | 'Card' | 'Cash' | 'Bank Transfer' | 'Membership Redemption';

export interface PaymentEntry {
  id: string;
  refId: string;
  date: string;
  amount: number;
  method: PaymentMethod;
  note: string;
}

export type InvoiceStatus = 'Draft' | 'Posted' | 'Partially Paid' | 'Paid' | 'Voided';

export interface Invoice {
  id: string;
  refId: string;
  branchId: string;
  customerId: string;
  appointmentId?: string;
  items: InvoiceLineItem[];
  subtotal: number;
  discountType: 'flat' | 'percent';
  discountValue: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  totalPayable: number;
  membershipUsedId?: string;
  membershipCreditAmount: number;
  payments: PaymentEntry[];
  paidAmount: number;
  balanceAmount: number;
  status: InvoiceStatus;
  issuedAt: string;
  notes: string;
  voidReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  module: ModuleKey;
  action: string;
  entityRef: string;
  description: string;
  actorName: string;
  actorRole: RoleId;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'success' | 'error';
  module: ModuleKey;
  targetPath: string;
  read: boolean;
  createdAt: string;
}

export interface RefFormatSettings {
  customerPrefix: string;
  servicePrefix: string;
  appointmentPrefix: string;
  staffPrefix: string;
  stockPrefix: string;
  invoicePrefix: string;
  membershipPrefix: string;
  movementPrefix: string;
}

export interface BusinessSettings {
  businessName: string;
  tagline: string;
  gstNumber: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  currency: 'INR';
  dateFormat: 'DD/MM/YYYY' | 'DD MMM YYYY' | 'YYYY-MM-DD';
  defaultTaxRate: number;
  defaultCommissionRate: number;
  loyaltyPointsPer100: number;
  lowStockAlertEnabled: boolean;
  appointmentReminderHours: number;
  holidays: string[]; // YYYY-MM-DD
  refFormats: RefFormatSettings;
  theme: 'light' | 'dark';
  language: 'en-IN' | 'ta-IN';
  selectedBranchId: string; // 'all' or branch.id
}

export interface AppDataSnapshot {
  schemaVersion: number;
  seededAt: string;
  branches: Branch[];
  chairs: Chair[];
  customers: Customer[];
  services: ServiceItem[];
  appointments: Appointment[];
  staff: StaffMember[];
  stock: StockItem[];
  stockMovements: StockMovement[];
  memberships: Membership[];
  invoices: Invoice[];
  activityLog: ActivityLog[];
  notifications: NotificationItem[];
  settings: BusinessSettings;
  counters: Record<string, number>;
}
