import type { ModuleKey, PermissionAction, RoleId } from '../types/models';

export interface RoleDefinition {
  id: RoleId;
  label: string;
  actorName: string;
  description: string;
  permissions: Record<ModuleKey, PermissionAction[]>;
}

const ALL_ACTIONS: PermissionAction[] = ['view', 'create', 'edit', 'approve', 'archive', 'export'];

export const ROLE_DEFINITIONS: Record<RoleId, RoleDefinition> = {
  owner: {
    id: 'owner',
    label: 'Salon Owner',
    actorName: 'Priya Sundaram',
    description: 'Full access to operations, finance, commissions, settings, and exports.',
    permissions: {
      dashboard: ['view', 'export'],
      customers: ALL_ACTIONS,
      services: ALL_ACTIONS,
      appointments: ALL_ACTIONS,
      staff: ALL_ACTIONS,
      stock: ALL_ACTIONS,
      billing: ALL_ACTIONS,
      reports: ['view', 'export'],
      settings: ['view', 'edit', 'approve', 'export'],
    },
  },
  receptionist: {
    id: 'receptionist',
    label: 'Receptionist',
    actorName: 'Divya Krishnan',
    description: 'Front-desk scheduling, customer check-in, and appointment management.',
    permissions: {
      dashboard: ['view'],
      customers: ['view', 'create', 'edit', 'export'],
      services: ['view'],
      appointments: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
      staff: ['view'],
      stock: ['view'],
      billing: ['view', 'create'],
      reports: ['view'],
      settings: [],
    },
  },
  stylist: {
    id: 'stylist',
    label: 'Stylist',
    actorName: 'Karthik Narayanan',
    description: 'View assigned appointments, update completion checklists, and check stock.',
    permissions: {
      dashboard: ['view'],
      customers: ['view'],
      services: ['view'],
      appointments: ['view', 'edit'],
      staff: ['view'],
      stock: ['view'],
      billing: [],
      reports: [],
      settings: [],
    },
  },
  cashier: {
    id: 'cashier',
    label: 'Cashier',
    actorName: 'Meena Rajendran',
    description: 'Billing, invoices, payments, memberships, and retail checkout.',
    permissions: {
      dashboard: ['view'],
      customers: ['view', 'create', 'edit'],
      services: ['view'],
      appointments: ['view'],
      staff: ['view'],
      stock: ['view'],
      billing: ['view', 'create', 'edit', 'approve', 'export'],
      reports: ['view', 'export'],
      settings: [],
    },
  },
  stock_clerk: {
    id: 'stock_clerk',
    label: 'Stock Clerk',
    actorName: 'Senthil Kumar',
    description: 'Inventory receipts, stock adjustments, expiry monitoring, and stock reports.',
    permissions: {
      dashboard: ['view'],
      customers: [],
      services: ['view'],
      appointments: [],
      staff: [],
      stock: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
      billing: ['view'],
      reports: ['view', 'export'],
      settings: [],
    },
  },
};

export function hasPermission(role: RoleId, module: ModuleKey, action: PermissionAction = 'view'): boolean {
  const def = ROLE_DEFINITIONS[role];
  if (!def) return false;
  return def.permissions[module]?.includes(action) ?? false;
}

export const ROLE_LIST: RoleDefinition[] = Object.values(ROLE_DEFINITIONS);
