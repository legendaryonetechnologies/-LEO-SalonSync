import { create } from 'zustand';
import { addDays, format } from 'date-fns';
import type {
  ActivityLog,
  AppDataSnapshot,
  Appointment,
  AppointmentStatus,
  Branch,
  BusinessSettings,
  Chair,
  Customer,
  Invoice,
  InvoiceLineItem,
  Membership,
  ModuleKey,
  NotificationItem,
  PaymentMethod,
  RoleId,
  ServiceItem,
  StaffMember,
  StockItem,
  StockMovement,
  StockMovementType,
} from '../types/models';
import { createSeedData, SCHEMA_VERSION } from '../data/seedData';
import { ROLE_DEFINITIONS } from '../lib/permissions';
import {
  calculateInvoiceTotals,
  deriveStockStatus,
  formatRefCode,
  generateId,
  roundMoney,
} from '../lib/utils';
import { checkAppointmentConflict } from '../lib/validation';

const STORAGE_KEY = 'leo-salonsync-state-v1';
const ROLE_STORAGE_KEY = 'leo-salonsync-role-v1';

export interface ActionResult {
  ok: boolean;
  error?: string;
  id?: string;
  refId?: string;
}

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  variant: 'success' | 'error' | 'info' | 'warning';
}

function loadInitialData(): AppDataSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppDataSnapshot;
      if (parsed && parsed.schemaVersion === SCHEMA_VERSION && Array.isArray(parsed.customers)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to seed data if storage is corrupted
  }
  const seed = createSeedData();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  } catch {
    // Ignore storage quota errors
  }
  return seed;
}

function loadInitialRole(): RoleId {
  try {
    const saved = localStorage.getItem(ROLE_STORAGE_KEY) as RoleId | null;
    if (saved && saved in ROLE_DEFINITIONS) return saved;
  } catch {
    // Ignore
  }
  return 'owner';
}

function persistSnapshot(data: AppDataSnapshot) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors in demo mode
  }
}

function nextCounter(counters: Record<string, number>, key: string): { seq: number; next: Record<string, number> } {
  const seq = (counters[key] ?? 0) + 1;
  return { seq, next: { ...counters, [key]: seq } };
}

function makeActivity(
  role: RoleId,
  module: ModuleKey,
  action: string,
  entityRef: string,
  description: string
): ActivityLog {
  return {
    id: generateId('act'),
    timestamp: new Date().toISOString(),
    module,
    action,
    entityRef,
    description,
    actorName: ROLE_DEFINITIONS[role].actorName,
    actorRole: role,
  };
}

interface SalonStoreState extends AppDataSnapshot {
  currentRole: RoleId;
  toasts: ToastItem[];
  setRole: (role: RoleId) => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Customers
  addCustomer: (input: Omit<Customer, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateCustomer: (id: string, patch: Partial<Customer>) => ActionResult;
  archiveCustomer: (id: string) => ActionResult;
  restoreCustomer: (id: string) => ActionResult;
  importCustomers: (rows: Omit<Customer, 'id' | 'refId' | 'createdAt' | 'updatedAt'>[]) => ActionResult;

  // Services
  addService: (input: Omit<ServiceItem, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateService: (id: string, patch: Partial<ServiceItem>) => ActionResult;
  archiveService: (id: string) => ActionResult;
  restoreService: (id: string) => ActionResult;

  // Appointments
  bookAppointment: (input: {
    branchId: string;
    customerId: string;
    serviceId: string;
    stylistId: string;
    chairId: string;
    startTime: string;
    durationMinutes: number;
    notes: string;
    status?: AppointmentStatus;
  }) => ActionResult;
  updateAppointment: (
    id: string,
    patch: Partial<Pick<Appointment, 'branchId' | 'customerId' | 'serviceId' | 'stylistId' | 'chairId' | 'startTime' | 'durationMinutes' | 'notes' | 'exceptionNote'>>
  ) => ActionResult;
  transitionAppointmentStatus: (id: string, status: AppointmentStatus, exceptionNote?: string) => ActionResult;
  toggleAppointmentChecklist: (
    id: string,
    field: keyof Appointment['completionChecklist']
  ) => ActionResult;

  // Staff
  addStaff: (input: Omit<StaffMember, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateStaff: (id: string, patch: Partial<StaffMember>) => ActionResult;
  archiveStaff: (id: string) => ActionResult;
  restoreStaff: (id: string) => ActionResult;

  // Stock
  addStockItem: (input: Omit<StockItem, 'id' | 'refId' | 'status' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateStockItem: (id: string, patch: Partial<StockItem>) => ActionResult;
  archiveStockItem: (id: string) => ActionResult;
  restoreStockItem: (id: string) => ActionResult;
  recordStockMovement: (input: {
    stockItemId: string;
    type: StockMovementType;
    quantity: number; // positive quantity magnitude
    reason: string;
    unitCost?: number;
  }) => ActionResult;

  // Billing & Memberships
  createInvoice: (input: {
    branchId: string;
    customerId: string;
    appointmentId?: string;
    items: Omit<InvoiceLineItem, 'id' | 'amount'>[];
    discountType: 'flat' | 'percent';
    discountValue: number;
    taxRate: number;
    membershipUsedId?: string;
    membershipCreditAmount?: number;
    initialPaymentAmount?: number;
    initialPaymentMethod?: PaymentMethod;
    initialPaymentNote?: string;
    asDraft?: boolean;
    notes: string;
  }) => ActionResult;
  postDraftInvoice: (id: string) => ActionResult;
  recordPayment: (input: {
    invoiceId: string;
    amount: number;
    method: PaymentMethod;
    note: string;
  }) => ActionResult;
  voidInvoice: (id: string, reason: string) => ActionResult;

  // Settings & Branch helpers
  updateSettings: (patch: Partial<BusinessSettings>) => void;
  addBranch: (input: Omit<Branch, 'id'>) => ActionResult;
  addChair: (input: Omit<Chair, 'id'>) => ActionResult;
  toggleHoliday: (dateStr: string) => void;

  // Backup / Restore / Reset
  exportSnapshotJSON: () => AppDataSnapshot;
  restoreSnapshotJSON: (snapshot: unknown) => ActionResult;
  resetDemoData: () => void;
}

const initialData = loadInitialData();

function extractSnapshot(state: SalonStoreState): AppDataSnapshot {
  return {
    schemaVersion: state.schemaVersion,
    seededAt: state.seededAt,
    branches: state.branches,
    chairs: state.chairs,
    customers: state.customers,
    services: state.services,
    appointments: state.appointments,
    staff: state.staff,
    stock: state.stock,
    stockMovements: state.stockMovements,
    memberships: state.memberships,
    invoices: state.invoices,
    activityLog: state.activityLog,
    notifications: state.notifications,
    settings: state.settings,
    counters: state.counters,
  };
}

export const useSalonStore = create<SalonStoreState>((set, get) => {
  const commit = (updater: (prev: SalonStoreState) => Partial<SalonStoreState>) => {
    set((prev) => {
      const partial = updater(prev);
      const merged = { ...prev, ...partial };
      persistSnapshot(extractSnapshot(merged));
      return partial;
    });
  };

  return {
    ...initialData,
    currentRole: loadInitialRole(),
    toasts: [],

    setRole: (role) => {
      try {
        localStorage.setItem(ROLE_STORAGE_KEY, role);
      } catch {
        // ignore
      }
      set({ currentRole: role });
      get().pushToast({
        title: `Switched to ${ROLE_DEFINITIONS[role].label}`,
        message: 'Simulated frontend role permissions updated.',
        variant: 'info',
      });
    },

    pushToast: (toast) => {
      const id = generateId('toast');
      set((s) => ({ toasts: [...s.toasts.slice(-4), { ...toast, id }] }));
      setTimeout(() => {
        get().dismissToast(id);
      }, 4200);
    },

    dismissToast: (id) => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    },

    markNotificationRead: (id) => {
      commit((s) => ({
        notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      }));
    },

    markAllNotificationsRead: () => {
      commit((s) => ({
        notifications: s.notifications.map((n) => ({ ...n, read: true })),
      }));
    },

    // ================= CUSTOMERS =================
    addCustomer: (input) => {
      const s = get();
      const duplicate = s.customers.find(
        (c) => c.contact.replace(/\D/g, '') === input.contact.replace(/\D/g, '') && c.status !== 'Archived'
      );
      if (duplicate) {
        return { ok: false, error: `A customer with this phone already exists (${duplicate.refId} — ${duplicate.name}).` };
      }
      const { seq, next } = nextCounter(s.counters, 'customer');
      const refId = formatRefCode(s.settings.refFormats.customerPrefix, seq);
      const now = new Date().toISOString();
      const record: Customer = {
        ...input,
        id: generateId('cust'),
        refId,
        createdAt: now,
        updatedAt: now,
      };
      commit((prev) => ({
        counters: next,
        customers: [record, ...prev.customers],
        activityLog: [
          makeActivity(prev.currentRole, 'customers', 'Created Customer', refId, `Added ${record.name} (${record.contact}).`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id: record.id, refId };
    },

    updateCustomer: (id, patch) => {
      const s = get();
      const existing = s.customers.find((c) => c.id === id);
      if (!existing) return { ok: false, error: 'Customer not found.' };
      if (patch.contact) {
        const dup = s.customers.find(
          (c) => c.id !== id && c.contact.replace(/\D/g, '') === patch.contact!.replace(/\D/g, '') && c.status !== 'Archived'
        );
        if (dup) {
          return { ok: false, error: `Phone number already belongs to ${dup.refId} (${dup.name}).` };
        }
      }
      const now = new Date().toISOString();
      commit((prev) => ({
        customers: prev.customers.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: now } : c)),
        activityLog: [
          makeActivity(prev.currentRole, 'customers', 'Updated Customer', existing.refId, `Updated profile for ${patch.name ?? existing.name}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id, refId: existing.refId };
    },

    archiveCustomer: (id) => {
      const s = get();
      const existing = s.customers.find((c) => c.id === id);
      if (!existing) return { ok: false, error: 'Customer not found.' };
      const now = new Date().toISOString();
      commit((prev) => ({
        customers: prev.customers.map((c) => (c.id === id ? { ...c, status: 'Archived', updatedAt: now } : c)),
        activityLog: [
          makeActivity(prev.currentRole, 'customers', 'Archived Customer', existing.refId, `Archived ${existing.name}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id };
    },

    restoreCustomer: (id) => {
      const s = get();
      const existing = s.customers.find((c) => c.id === id);
      if (!existing) return { ok: false, error: 'Customer not found.' };
      const now = new Date().toISOString();
      commit((prev) => ({
        customers: prev.customers.map((c) => (c.id === id ? { ...c, status: 'Active', updatedAt: now } : c)),
        activityLog: [
          makeActivity(prev.currentRole, 'customers', 'Restored Customer', existing.refId, `Restored ${existing.name}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id };
    },

    importCustomers: (rows) => {
      if (rows.length === 0) return { ok: false, error: 'No valid rows to import.' };
      const s = get();
      let counters = { ...s.counters };
      const existingPhones = new Set(s.customers.map((c) => c.contact.replace(/\D/g, '')));
      const created: Customer[] = [];
      const now = new Date().toISOString();

      for (const row of rows) {
        const cleanPhone = row.contact.replace(/\D/g, '');
        if (!cleanPhone || existingPhones.has(cleanPhone)) continue;
        existingPhones.add(cleanPhone);
        const step = nextCounter(counters, 'customer');
        counters = step.next;
        created.push({
          ...row,
          id: generateId('cust'),
          refId: formatRefCode(s.settings.refFormats.customerPrefix, step.seq),
          createdAt: now,
          updatedAt: now,
        });
      }

      if (created.length === 0) {
        return { ok: false, error: 'All rows were skipped as duplicate contacts.' };
      }
      commit((prev) => ({
        counters,
        customers: [...created, ...prev.customers],
        activityLog: [
          makeActivity(prev.currentRole, 'customers', 'CSV Import', `${created.length} records`, `Imported ${created.length} new customer records.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, refId: String(created.length) };
    },

    // ================= SERVICES =================
    addService: (input) => {
      const s = get();
      const { seq, next } = nextCounter(s.counters, 'service');
      const prefix = input.isPackage ? 'PKG' : s.settings.refFormats.servicePrefix;
      const refId = formatRefCode(prefix, seq);
      const now = new Date().toISOString();
      const record: ServiceItem = {
        ...input,
        id: generateId('srv'),
        refId,
        createdAt: now,
        updatedAt: now,
      };
      commit((prev) => ({
        counters: next,
        services: [record, ...prev.services],
        activityLog: [
          makeActivity(prev.currentRole, 'services', input.isPackage ? 'Created Package' : 'Created Service', refId, `Added ${record.name} at ₹${record.price}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id: record.id, refId };
    },

    updateService: (id, patch) => {
      const s = get();
      const existing = s.services.find((x) => x.id === id);
      if (!existing) return { ok: false, error: 'Service not found.' };
      const now = new Date().toISOString();
      commit((prev) => ({
        services: prev.services.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: now } : x)),
        activityLog: [
          makeActivity(prev.currentRole, 'services', 'Updated Service', existing.refId, `Updated ${patch.name ?? existing.name}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id };
    },

    archiveService: (id) => {
      const s = get();
      const existing = s.services.find((x) => x.id === id);
      if (!existing) return { ok: false, error: 'Service not found.' };
      const now = new Date().toISOString();
      commit((prev) => ({
        services: prev.services.map((x) => (x.id === id ? { ...x, active: false, status: 'Archived', updatedAt: now } : x)),
        activityLog: [
          makeActivity(prev.currentRole, 'services', 'Archived Service', existing.refId, `Archived ${existing.name}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id };
    },

    restoreService: (id) => {
      const s = get();
      const existing = s.services.find((x) => x.id === id);
      if (!existing) return { ok: false, error: 'Service not found.' };
      const now = new Date().toISOString();
      commit((prev) => ({
        services: prev.services.map((x) => (x.id === id ? { ...x, active: true, status: 'Active', updatedAt: now } : x)),
        activityLog: [
          makeActivity(prev.currentRole, 'services', 'Restored Service', existing.refId, `Restored ${existing.name}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id };
    },

    // ================= APPOINTMENTS =================
    bookAppointment: (input) => {
      const s = get();
      const service = s.services.find((x) => x.id === input.serviceId);
      const customer = s.customers.find((x) => x.id === input.customerId);
      const stylist = s.staff.find((x) => x.id === input.stylistId);
      const chair = s.chairs.find((x) => x.id === input.chairId);

      if (!service) return { ok: false, error: 'Selected service does not exist.' };
      if (!customer) return { ok: false, error: 'Selected customer does not exist.' };
      if (!stylist) return { ok: false, error: 'Selected stylist does not exist.' };
      if (!chair) return { ok: false, error: 'Selected chair does not exist.' };

      const startDate = new Date(input.startTime);
      if (Number.isNaN(startDate.getTime())) return { ok: false, error: 'Invalid start date/time.' };
      const endDate = new Date(startDate.getTime() + input.durationMinutes * 60000);
      const startIso = startDate.toISOString();
      const endIso = endDate.toISOString();

      const conflict = checkAppointmentConflict(s.appointments, {
        stylistId: input.stylistId,
        chairId: input.chairId,
        startTime: startIso,
        endTime: endIso,
      });
      if (conflict.hasConflict) {
        return { ok: false, error: conflict.message };
      }

      const { seq, next } = nextCounter(s.counters, 'appointment');
      const refId = formatRefCode(s.settings.refFormats.appointmentPrefix, seq);
      const now = new Date().toISOString();
      const record: Appointment = {
        id: generateId('apt'),
        refId,
        branchId: input.branchId,
        customerId: input.customerId,
        serviceId: input.serviceId,
        serviceSnapshotName: service.name,
        serviceSnapshotPrice: service.price,
        stylistId: input.stylistId,
        chairId: input.chairId,
        startTime: startIso,
        endTime: endIso,
        durationMinutes: input.durationMinutes,
        status: input.status ?? 'Scheduled',
        notes: input.notes,
        completionChecklist: {
          consultationDone: false,
          productUsedLogged: false,
          aftercareShared: false,
        },
        createdAt: now,
        updatedAt: now,
      };
      commit((prev) => ({
        counters: next,
        appointments: [record, ...prev.appointments],
        activityLog: [
          makeActivity(prev.currentRole, 'appointments', 'Booked Appointment', refId, `Booked ${customer.name} for ${service.name} with ${stylist.name}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id: record.id, refId };
    },

    updateAppointment: (id, patch) => {
      const s = get();
      const existing = s.appointments.find((a) => a.id === id);
      if (!existing) return { ok: false, error: 'Appointment not found.' };
      if (existing.status === 'Completed' && existing.invoiceId) {
        return { ok: false, error: 'Completed and invoiced appointments cannot be rescheduled.' };
      }

      const startIso = patch.startTime ? new Date(patch.startTime).toISOString() : existing.startTime;
      const duration = patch.durationMinutes ?? existing.durationMinutes;
      const endIso = new Date(new Date(startIso).getTime() + duration * 60000).toISOString();
      const stylistId = patch.stylistId ?? existing.stylistId;
      const chairId = patch.chairId ?? existing.chairId;

      const conflict = checkAppointmentConflict(s.appointments, {
        id,
        stylistId,
        chairId,
        startTime: startIso,
        endTime: endIso,
      });
      if (conflict.hasConflict) {
        return { ok: false, error: conflict.message };
      }

      const svc = patch.serviceId ? s.services.find((x) => x.id === patch.serviceId) : undefined;
      const now = new Date().toISOString();
      commit((prev) => ({
        appointments: prev.appointments.map((a) =>
          a.id === id
            ? {
                ...a,
                ...patch,
                startTime: startIso,
                endTime: endIso,
                durationMinutes: duration,
                serviceSnapshotName: svc ? svc.name : a.serviceSnapshotName,
                serviceSnapshotPrice: svc ? svc.price : a.serviceSnapshotPrice,
                updatedAt: now,
              }
            : a
        ),
        activityLog: [
          makeActivity(prev.currentRole, 'appointments', 'Updated Appointment', existing.refId, `Updated schedule or details for ${existing.refId}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id, refId: existing.refId };
    },

    transitionAppointmentStatus: (id, status, exceptionNote) => {
      const s = get();
      const existing = s.appointments.find((a) => a.id === id);
      if (!existing) return { ok: false, error: 'Appointment not found.' };
      if (existing.status === 'Completed' && status === 'Cancelled' && existing.invoiceId) {
        return { ok: false, error: 'Cannot cancel an appointment that already has a linked invoice. Void the invoice first.' };
      }
      const now = new Date().toISOString();
      commit((prev) => ({
        appointments: prev.appointments.map((a) =>
          a.id === id
            ? {
                ...a,
                status,
                exceptionNote: exceptionNote ?? a.exceptionNote,
                updatedAt: now,
              }
            : a
        ),
        activityLog: [
          makeActivity(
            prev.currentRole,
            'appointments',
            `Status: ${status}`,
            existing.refId,
            `${existing.refId} moved from ${existing.status} to ${status}${exceptionNote ? ` (${exceptionNote})` : ''}.`
          ),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id };
    },

    toggleAppointmentChecklist: (id, field) => {
      const s = get();
      const existing = s.appointments.find((a) => a.id === id);
      if (!existing) return { ok: false, error: 'Appointment not found.' };
      const now = new Date().toISOString();
      commit((prev) => ({
        appointments: prev.appointments.map((a) =>
          a.id === id
            ? {
                ...a,
                completionChecklist: {
                  ...a.completionChecklist,
                  [field]: !a.completionChecklist[field],
                },
                updatedAt: now,
              }
            : a
        ),
      }));
      return { ok: true, id };
    },

    // ================= STAFF =================
    addStaff: (input) => {
      const s = get();
      const { seq, next } = nextCounter(s.counters, 'staff');
      const refId = formatRefCode(s.settings.refFormats.staffPrefix, seq);
      const now = new Date().toISOString();
      const record: StaffMember = {
        ...input,
        id: generateId('st'),
        refId,
        createdAt: now,
        updatedAt: now,
      };
      commit((prev) => ({
        counters: next,
        staff: [record, ...prev.staff],
        activityLog: [
          makeActivity(prev.currentRole, 'staff', 'Added Staff', refId, `Added ${record.name} (${record.roleTitle}).`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id: record.id, refId };
    },

    updateStaff: (id, patch) => {
      const s = get();
      const existing = s.staff.find((x) => x.id === id);
      if (!existing) return { ok: false, error: 'Staff member not found.' };
      const now = new Date().toISOString();
      commit((prev) => ({
        staff: prev.staff.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: now } : x)),
        activityLog: [
          makeActivity(prev.currentRole, 'staff', 'Updated Staff', existing.refId, `Updated ${patch.name ?? existing.name}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id };
    },

    archiveStaff: (id) => {
      const s = get();
      const existing = s.staff.find((x) => x.id === id);
      if (!existing) return { ok: false, error: 'Staff member not found.' };
      const now = new Date().toISOString();
      commit((prev) => ({
        staff: prev.staff.map((x) => (x.id === id ? { ...x, active: false, status: 'Archived', updatedAt: now } : x)),
        activityLog: [
          makeActivity(prev.currentRole, 'staff', 'Archived Staff', existing.refId, `Archived ${existing.name}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id };
    },

    restoreStaff: (id) => {
      const s = get();
      const existing = s.staff.find((x) => x.id === id);
      if (!existing) return { ok: false, error: 'Staff member not found.' };
      const now = new Date().toISOString();
      commit((prev) => ({
        staff: prev.staff.map((x) => (x.id === id ? { ...x, active: true, status: 'Active', updatedAt: now } : x)),
        activityLog: [
          makeActivity(prev.currentRole, 'staff', 'Restored Staff', existing.refId, `Restored ${existing.name}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id };
    },

    // ================= RETAIL STOCK =================
    addStockItem: (input) => {
      const s = get();
      const dup = s.stock.find((x) => x.sku.toLowerCase() === input.sku.toLowerCase() && x.status !== 'Archived');
      if (dup) return { ok: false, error: `SKU ${input.sku} already exists (${dup.refId}).` };
      const { seq, next } = nextCounter(s.counters, 'stock');
      const refId = formatRefCode(s.settings.refFormats.stockPrefix, seq);
      const now = new Date().toISOString();
      const record: StockItem = {
        ...input,
        id: generateId('stk'),
        refId,
        status: deriveStockStatus({ ...input, status: 'In Stock' }),
        createdAt: now,
        updatedAt: now,
      };
      let nextCounters = next;
      const movements: StockMovement[] = [];
      if (record.onHand > 0) {
        const movStep = nextCounter(nextCounters, 'movement');
        nextCounters = movStep.next;
        movements.push({
          id: generateId('mov'),
          refId: formatRefCode(s.settings.refFormats.movementPrefix, movStep.seq),
          stockItemId: record.id,
          type: 'Receipt',
          quantityDelta: record.onHand,
          unitCost: record.purchasePrice,
          balanceAfter: record.onHand,
          reason: 'Opening balance on item creation',
          actorName: ROLE_DEFINITIONS[s.currentRole].actorName,
          createdAt: now,
        });
      }
      commit((prev) => ({
        counters: nextCounters,
        stock: [record, ...prev.stock],
        stockMovements: [...movements, ...prev.stockMovements],
        activityLog: [
          makeActivity(prev.currentRole, 'stock', 'Added SKU', refId, `Created ${record.sku} (${record.name}) with ${record.onHand} on hand.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id: record.id, refId };
    },

    updateStockItem: (id, patch) => {
      const s = get();
      const existing = s.stock.find((x) => x.id === id);
      if (!existing) return { ok: false, error: 'Stock item not found.' };
      const now = new Date().toISOString();
      const merged = { ...existing, ...patch };
      const newStatus = deriveStockStatus(merged);
      commit((prev) => ({
        stock: prev.stock.map((x) => (x.id === id ? { ...merged, status: newStatus, updatedAt: now } : x)),
        activityLog: [
          makeActivity(prev.currentRole, 'stock', 'Updated SKU', existing.refId, `Updated details for ${merged.sku}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id };
    },

    archiveStockItem: (id) => {
      const s = get();
      const existing = s.stock.find((x) => x.id === id);
      if (!existing) return { ok: false, error: 'Stock item not found.' };
      const now = new Date().toISOString();
      commit((prev) => ({
        stock: prev.stock.map((x) => (x.id === id ? { ...x, status: 'Archived', updatedAt: now } : x)),
        activityLog: [
          makeActivity(prev.currentRole, 'stock', 'Archived SKU', existing.refId, `Archived ${existing.sku}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id };
    },

    restoreStockItem: (id) => {
      const s = get();
      const existing = s.stock.find((x) => x.id === id);
      if (!existing) return { ok: false, error: 'Stock item not found.' };
      const now = new Date().toISOString();
      const status = deriveStockStatus({ ...existing, status: 'In Stock' });
      commit((prev) => ({
        stock: prev.stock.map((x) => (x.id === id ? { ...x, status, updatedAt: now } : x)),
        activityLog: [
          makeActivity(prev.currentRole, 'stock', 'Restored SKU', existing.refId, `Restored ${existing.sku}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id };
    },

    recordStockMovement: ({ stockItemId, type, quantity, reason, unitCost }) => {
      const s = get();
      const item = s.stock.find((x) => x.id === stockItemId);
      if (!item) return { ok: false, error: 'Stock item not found.' };
      if (!Number.isFinite(quantity) || quantity <= 0) {
        return { ok: false, error: 'Quantity must be greater than zero.' };
      }
      const isOutflow = type === 'Retail Sale' || type === 'Salon Use' || type === 'Damage';
      const delta = type === 'Adjustment' ? quantity : isOutflow ? -Math.abs(quantity) : Math.abs(quantity);
      const nextBalance = item.onHand + delta;
      if (nextBalance < 0) {
        return { ok: false, error: `Insufficient stock: only ${item.onHand} ${item.unit}(s) available.` };
      }
      const { seq, next } = nextCounter(s.counters, 'movement');
      const refId = formatRefCode(s.settings.refFormats.movementPrefix, seq);
      const now = new Date().toISOString();
      const movement: StockMovement = {
        id: generateId('mov'),
        refId,
        stockItemId,
        type,
        quantityDelta: delta,
        unitCost: unitCost ?? (type === 'Retail Sale' ? item.sellingPrice : item.purchasePrice),
        balanceAfter: nextBalance,
        reason: reason.trim() || `${type} movement`,
        actorName: ROLE_DEFINITIONS[s.currentRole].actorName,
        createdAt: now,
      };
      const updatedItem: StockItem = {
        ...item,
        onHand: nextBalance,
        updatedAt: now,
        status: deriveStockStatus({ ...item, onHand: nextBalance, status: item.status === 'Archived' ? 'In Stock' : item.status }),
      };

      const alerts: NotificationItem[] = [];
      if (nextBalance <= item.reorderLevel && s.settings.lowStockAlertEnabled) {
        alerts.push({
          id: generateId('not'),
          title: nextBalance === 0 ? 'Out of Stock Alert' : 'Low Stock Alert',
          message: `${item.name} (${item.sku}) now has ${nextBalance} ${item.unit}(s) on hand.`,
          severity: nextBalance === 0 ? 'error' : 'warning',
          module: 'stock',
          targetPath: '/stock',
          read: false,
          createdAt: now,
        });
      }

      commit((prev) => ({
        counters: next,
        stock: prev.stock.map((x) => (x.id === stockItemId ? updatedItem : x)),
        stockMovements: [movement, ...prev.stockMovements],
        notifications: [...alerts, ...prev.notifications].slice(0, 30),
        activityLog: [
          makeActivity(prev.currentRole, 'stock', type, item.sku, `${delta > 0 ? `+${delta}` : delta} ${item.unit}(s). New balance: ${nextBalance}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id: movement.id, refId };
    },

    // ================= BILLING & MEMBERSHIPS =================
    createInvoice: (input) => {
      const s = get();
      const customer = s.customers.find((c) => c.id === input.customerId);
      if (!customer) return { ok: false, error: 'Select a valid customer.' };
      if (input.items.length === 0) return { ok: false, error: 'Add at least one line item.' };

      // Validate stock if posting immediately
      if (!input.asDraft) {
        for (const li of input.items) {
          if (li.kind === 'retail') {
            const stk = s.stock.find((x) => x.id === li.refEntityId);
            if (!stk) return { ok: false, error: `Retail item not found: ${li.name}` };
            if (stk.onHand < li.quantity) {
              return { ok: false, error: `Insufficient stock for ${stk.name}: ${stk.onHand} available, ${li.quantity} requested.` };
            }
          }
        }
      }

      const fullItems: InvoiceLineItem[] = input.items.map((li) => ({
        ...li,
        id: generateId('li'),
        amount: roundMoney(li.quantity * li.rate),
      }));

      let membershipCredit = input.membershipCreditAmount ?? 0;
      let targetMembership: Membership | undefined;
      if (input.membershipUsedId) {
        targetMembership = s.memberships.find((m) => m.id === input.membershipUsedId);
        if (!targetMembership || targetMembership.status !== 'Active' || targetMembership.remainingVisits <= 0) {
          return { ok: false, error: 'Selected membership is inactive or has no remaining visits.' };
        }
        if (membershipCredit <= 0) {
          // Default credit = first service item price
          const firstService = fullItems.find((li) => li.kind === 'service');
          membershipCredit = firstService ? firstService.rate : 0;
        }
      }

      const initialPay = Math.max(0, input.initialPaymentAmount ?? 0);
      const totals = calculateInvoiceTotals({
        items: fullItems,
        discountType: input.discountType,
        discountValue: input.discountValue,
        taxRate: input.taxRate,
        membershipCreditAmount: membershipCredit,
        paidAmount: input.asDraft ? 0 : initialPay,
      });

      let counters = { ...s.counters };
      const invStep = nextCounter(counters, 'invoice');
      counters = invStep.next;
      const refId = formatRefCode(s.settings.refFormats.invoicePrefix, invStep.seq);
      const now = new Date().toISOString();

      const payments: Invoice['payments'] = [];
      if (!input.asDraft && initialPay > 0) {
        const payStep = nextCounter(counters, 'payment');
        counters = payStep.next;
        payments.push({
          id: generateId('pay'),
          refId: formatRefCode('PAY', payStep.seq),
          date: now,
          amount: roundMoney(Math.min(initialPay, totals.totalPayable)),
          method: input.initialPaymentMethod ?? 'UPI',
          note: input.initialPaymentNote?.trim() || 'Recorded at billing (demo)',
        });
      }

      const paidAmount = roundMoney(payments.reduce((sum, p) => sum + p.amount, 0));
      const balanceAmount = roundMoney(Math.max(0, totals.totalPayable - paidAmount));

      let status: Invoice['status'] = 'Draft';
      if (!input.asDraft) {
        if (balanceAmount <= 0.01) status = 'Paid';
        else if (paidAmount > 0) status = 'Partially Paid';
        else status = 'Posted';
      }

      const invoice: Invoice = {
        id: generateId('inv'),
        refId,
        branchId: input.branchId,
        customerId: input.customerId,
        appointmentId: input.appointmentId,
        items: fullItems,
        subtotal: totals.subtotal,
        discountType: input.discountType,
        discountValue: input.discountValue,
        discountAmount: totals.discountAmount,
        taxRate: input.taxRate,
        taxAmount: totals.taxAmount,
        totalPayable: totals.totalPayable,
        membershipUsedId: input.membershipUsedId,
        membershipCreditAmount: totals.membershipCreditAmount,
        payments,
        paidAmount,
        balanceAmount,
        status,
        issuedAt: now,
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
      };

      // Atomic side effects when posted (not Draft)
      let nextStock = [...s.stock];
      const newMovements: StockMovement[] = [];
      let nextMemberships = [...s.memberships];
      let nextAppointments = [...s.appointments];
      let nextCustomers = [...s.customers];

      if (!input.asDraft) {
        // 1. Deduct retail stock
        for (const li of fullItems) {
          if (li.kind === 'retail') {
            const idx = nextStock.findIndex((x) => x.id === li.refEntityId);
            if (idx >= 0) {
              const curr = nextStock[idx];
              const bal = curr.onHand - li.quantity;
              nextStock[idx] = {
                ...curr,
                onHand: bal,
                updatedAt: now,
                status: deriveStockStatus({ ...curr, onHand: bal, status: curr.status }),
              };
              const movStep = nextCounter(counters, 'movement');
              counters = movStep.next;
              newMovements.push({
                id: generateId('mov'),
                refId: formatRefCode(s.settings.refFormats.movementPrefix, movStep.seq),
                stockItemId: curr.id,
                type: 'Retail Sale',
                quantityDelta: -li.quantity,
                unitCost: li.rate,
                balanceAfter: bal,
                referenceDocId: refId,
                reason: `Sold via ${refId}`,
                actorName: ROLE_DEFINITIONS[s.currentRole].actorName,
                createdAt: now,
              });
            }
          } else if (li.kind === 'membership') {
            // 2. Issue prepaid membership package
            const pkg = s.services.find((srv) => srv.id === li.refEntityId);
            if (pkg && pkg.isPackage) {
              const memStep = nextCounter(counters, 'membership');
              counters = memStep.next;
              const memRef = formatRefCode(s.settings.refFormats.membershipPrefix, memStep.seq);
              const totalVisits = pkg.packageVisits ?? 4;
              const validityDays = pkg.packageValidityDays ?? 180;
              nextMemberships.unshift({
                id: generateId('mem'),
                refId: memRef,
                customerId: input.customerId,
                servicePackageId: pkg.id,
                packageName: pkg.name,
                totalVisits,
                usedVisits: 0,
                remainingVisits: totalVisits,
                purchasePrice: li.amount,
                purchaseDate: format(new Date(), 'yyyy-MM-dd'),
                expiryDate: format(addDays(new Date(), validityDays), 'yyyy-MM-dd'),
                status: 'Active',
                createdAt: now,
                updatedAt: now,
              });
            }
          }
        }

        // 3. Redeem membership visit if used
        if (targetMembership) {
          const used = targetMembership.usedVisits + 1;
          const remaining = Math.max(0, targetMembership.totalVisits - used);
          nextMemberships = nextMemberships.map((m) =>
            m.id === targetMembership!.id
              ? {
                  ...m,
                  usedVisits: used,
                  remainingVisits: remaining,
                  status: remaining === 0 ? 'Exhausted' : 'Active',
                  updatedAt: now,
                }
              : m
          );
        }

        // 4. Link invoice to appointment and mark completed
        if (input.appointmentId) {
          nextAppointments = nextAppointments.map((a) =>
            a.id === input.appointmentId ? { ...a, invoiceId: invoice.id, status: 'Completed', updatedAt: now } : a
          );
        }

        // 5. Award loyalty points
        const earnedPoints = Math.floor((totals.totalPayable / 100) * s.settings.loyaltyPointsPer100);
        if (earnedPoints > 0) {
          nextCustomers = nextCustomers.map((c) =>
            c.id === input.customerId
              ? { ...c, loyaltyPoints: c.loyaltyPoints + earnedPoints, updatedAt: now }
              : c
          );
        }
      }

      commit((prev) => ({
        counters,
        invoices: [invoice, ...prev.invoices],
        stock: nextStock,
        stockMovements: [...newMovements, ...prev.stockMovements],
        memberships: nextMemberships,
        appointments: nextAppointments,
        customers: nextCustomers,
        activityLog: [
          makeActivity(
            prev.currentRole,
            'billing',
            input.asDraft ? 'Created Draft Invoice' : `Created Invoice (${status})`,
            refId,
            `${customer.name} • Payable ₹${invoice.totalPayable}${targetMembership ? ` • Redeemed ${targetMembership.refId}` : ''}.`
          ),
          ...prev.activityLog,
        ].slice(0, 200),
      }));

      return { ok: true, id: invoice.id, refId };
    },

    postDraftInvoice: (id) => {
      const s = get();
      const inv = s.invoices.find((i) => i.id === id);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (inv.status !== 'Draft') return { ok: false, error: 'Only draft invoices can be posted.' };

      // Check stock
      for (const li of inv.items) {
        if (li.kind === 'retail') {
          const stk = s.stock.find((x) => x.id === li.refEntityId);
          if (!stk || stk.onHand < li.quantity) {
            return { ok: false, error: `Insufficient stock for ${li.name}.` };
          }
        }
      }

      let counters = { ...s.counters };
      const now = new Date().toISOString();
      const nextStock = [...s.stock];
      const newMovements: StockMovement[] = [];

      for (const li of inv.items) {
        if (li.kind === 'retail') {
          const idx = nextStock.findIndex((x) => x.id === li.refEntityId);
          if (idx >= 0) {
            const curr = nextStock[idx];
            const bal = curr.onHand - li.quantity;
            nextStock[idx] = { ...curr, onHand: bal, status: deriveStockStatus({ ...curr, onHand: bal, status: curr.status }), updatedAt: now };
            const movStep = nextCounter(counters, 'movement');
            counters = movStep.next;
            newMovements.push({
              id: generateId('mov'),
              refId: formatRefCode(s.settings.refFormats.movementPrefix, movStep.seq),
              stockItemId: curr.id,
              type: 'Retail Sale',
              quantityDelta: -li.quantity,
              unitCost: li.rate,
              balanceAfter: bal,
              referenceDocId: inv.refId,
              reason: `Posted invoice ${inv.refId}`,
              actorName: ROLE_DEFINITIONS[s.currentRole].actorName,
              createdAt: now,
            });
          }
        }
      }

      commit((prev) => ({
        counters,
        invoices: prev.invoices.map((x) => (x.id === id ? { ...x, status: x.balanceAmount <= 0 ? 'Paid' : 'Posted', updatedAt: now } : x)),
        stock: nextStock,
        stockMovements: [...newMovements, ...prev.stockMovements],
        activityLog: [
          makeActivity(prev.currentRole, 'billing', 'Posted Draft', inv.refId, `Posted draft invoice ${inv.refId}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id };
    },

    recordPayment: ({ invoiceId, amount, method, note }) => {
      const s = get();
      const inv = s.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (inv.status === 'Voided' || inv.status === 'Draft') {
        return { ok: false, error: `Cannot collect payment on a ${inv.status} invoice.` };
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        return { ok: false, error: 'Payment amount must be greater than zero.' };
      }
      if (amount > inv.balanceAmount + 0.01) {
        return { ok: false, error: `Amount exceeds remaining balance (₹${inv.balanceAmount}).` };
      }
      const { seq, next } = nextCounter(s.counters, 'payment');
      const payRef = formatRefCode('PAY', seq);
      const now = new Date().toISOString();
      const payEntry = {
        id: generateId('pay'),
        refId: payRef,
        date: now,
        amount: roundMoney(amount),
        method,
        note: note.trim() || 'Demo payment recorded',
      };
      const newPaid = roundMoney(inv.paidAmount + payEntry.amount);
      const newBal = roundMoney(Math.max(0, inv.totalPayable - newPaid));
      const newStatus: Invoice['status'] = newBal <= 0.01 ? 'Paid' : 'Partially Paid';

      commit((prev) => ({
        counters: next,
        invoices: prev.invoices.map((x) =>
          x.id === invoiceId
            ? {
                ...x,
                payments: [...x.payments, payEntry],
                paidAmount: newPaid,
                balanceAmount: newBal,
                status: newStatus,
                updatedAt: now,
              }
            : x
        ),
        activityLog: [
          makeActivity(prev.currentRole, 'billing', 'Recorded Payment', inv.refId, `Collected ₹${payEntry.amount} via ${method} (${payRef}).`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id: payEntry.id, refId: payRef };
    },

    voidInvoice: (id, reason) => {
      const s = get();
      const inv = s.invoices.find((i) => i.id === id);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (inv.status === 'Voided') return { ok: false, error: 'Invoice is already voided.' };

      const now = new Date().toISOString();
      let counters = { ...s.counters };
      const nextStock = [...s.stock];
      const newMovements: StockMovement[] = [];
      let nextMemberships = [...s.memberships];

      // Reverse stock deductions if invoice was posted/paid
      if (inv.status !== 'Draft') {
        for (const li of inv.items) {
          if (li.kind === 'retail') {
            const idx = nextStock.findIndex((x) => x.id === li.refEntityId);
            if (idx >= 0) {
              const curr = nextStock[idx];
              const bal = curr.onHand + li.quantity;
              nextStock[idx] = { ...curr, onHand: bal, status: deriveStockStatus({ ...curr, onHand: bal, status: curr.status }), updatedAt: now };
              const movStep = nextCounter(counters, 'movement');
              counters = movStep.next;
              newMovements.push({
                id: generateId('mov'),
                refId: formatRefCode(s.settings.refFormats.movementPrefix, movStep.seq),
                stockItemId: curr.id,
                type: 'Return',
                quantityDelta: li.quantity,
                unitCost: li.rate,
                balanceAfter: bal,
                referenceDocId: inv.refId,
                reason: `Reversal from voided ${inv.refId}: ${reason}`,
                actorName: ROLE_DEFINITIONS[s.currentRole].actorName,
                createdAt: now,
              });
            }
          }
        }
        // Reverse membership redemption
        if (inv.membershipUsedId) {
          nextMemberships = nextMemberships.map((m) =>
            m.id === inv.membershipUsedId
              ? {
                  ...m,
                  usedVisits: Math.max(0, m.usedVisits - 1),
                  remainingVisits: Math.min(m.totalVisits, m.remainingVisits + 1),
                  status: 'Active',
                  updatedAt: now,
                }
              : m
          );
        }
      }

      commit((prev) => ({
        counters,
        invoices: prev.invoices.map((x) =>
          x.id === id ? { ...x, status: 'Voided', balanceAmount: 0, voidReason: reason.trim() || 'Voided by user', updatedAt: now } : x
        ),
        stock: nextStock,
        stockMovements: [...newMovements, ...prev.stockMovements],
        memberships: nextMemberships,
        appointments: inv.appointmentId
          ? prev.appointments.map((a) => (a.id === inv.appointmentId ? { ...a, invoiceId: undefined, updatedAt: now } : a))
          : prev.appointments,
        activityLog: [
          makeActivity(prev.currentRole, 'billing', 'Voided Invoice', inv.refId, `Voided ${inv.refId}. Reason: ${reason || 'N/A'}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id };
    },

    // ================= SETTINGS =================
    updateSettings: (patch) => {
      commit((prev) => ({
        settings: { ...prev.settings, ...patch },
        activityLog: [
          makeActivity(prev.currentRole, 'settings', 'Updated Settings', 'CONFIG', 'Business or display preferences saved.'),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
    },

    addBranch: (input) => {
      const record: Branch = { ...input, id: generateId('br') };
      commit((prev) => ({
        branches: [...prev.branches, record],
        activityLog: [
          makeActivity(prev.currentRole, 'settings', 'Added Branch', record.code, `Created branch ${record.name} (${record.city}).`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id: record.id };
    },

    addChair: (input) => {
      const record: Chair = { ...input, id: generateId('ch') };
      commit((prev) => ({
        chairs: [...prev.chairs, record],
        activityLog: [
          makeActivity(prev.currentRole, 'settings', 'Added Chair', record.code, `Added ${record.name} in ${record.zone}.`),
          ...prev.activityLog,
        ].slice(0, 200),
      }));
      return { ok: true, id: record.id };
    },

    toggleHoliday: (dateStr) => {
      commit((prev) => {
        const exists = prev.settings.holidays.includes(dateStr);
        const nextHolidays = exists
          ? prev.settings.holidays.filter((d) => d !== dateStr)
          : [...prev.settings.holidays, dateStr].sort();
        return {
          settings: { ...prev.settings, holidays: nextHolidays },
        };
      });
    },

    // ================= BACKUP / RESTORE / RESET =================
    exportSnapshotJSON: () => extractSnapshot(get()),

    restoreSnapshotJSON: (snapshot) => {
      if (!snapshot || typeof snapshot !== 'object') {
        return { ok: false, error: 'Invalid backup file format.' };
      }
      const data = snapshot as Partial<AppDataSnapshot>;
      if (
        typeof data.schemaVersion !== 'number' ||
        !Array.isArray(data.customers) ||
        !Array.isArray(data.services) ||
        !Array.isArray(data.appointments) ||
        !Array.isArray(data.invoices) ||
        !data.settings
      ) {
        return { ok: false, error: 'Backup JSON is missing required LEO SalonSync collections.' };
      }
      const restored = data as AppDataSnapshot;
      persistSnapshot(restored);
      set({ ...restored });
      return { ok: true };
    },

    resetDemoData: () => {
      const fresh = createSeedData();
      persistSnapshot(fresh);
      set({ ...fresh });
    },
  };
});
