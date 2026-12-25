import { z } from 'zod';
import type { Appointment } from '../types/models';

export const phoneRegex = /^[+]?[0-9\s-]{8,15}$/;

export const customerSchema = z.object({
  name: z.string().trim().min(2, 'Customer name must be at least 2 characters'),
  contact: z.string().trim().regex(phoneRegex, 'Enter a valid phone number (8–15 digits)'),
  email: z.string().trim().email('Invalid email format').optional().or(z.literal('')),
  gender: z.enum(['Female', 'Male', 'Other', 'Prefer not to say']).optional(),
  branchId: z.string().min(1, 'Select a branch'),
  preferredStylistId: z.string().optional(),
  preferences: z.string().trim().max(300).default(''),
  allergiesNote: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(500).default(''),
  loyaltyFlag: z.boolean().default(false),
  loyaltyPoints: z.number().min(0, 'Points cannot be negative').default(0),
  status: z.enum(['Active', 'VIP', 'Inactive', 'Archived']).default('Active'),
});

export const serviceSchema = z.object({
  name: z.string().trim().min(2, 'Service or package name is required'),
  category: z.enum([
    'Haircut & Styling',
    'Hair Color',
    'Hair Treatment',
    'Facial & Skin',
    'Bridal & Makeup',
    'Manicure & Pedicure',
    'Spa & Wellness',
    'Package',
  ]),
  description: z.string().trim().max(500).default(''),
  durationMinutes: z.number().min(10, 'Minimum 10 minutes').max(480, 'Maximum 480 minutes'),
  price: z.number().min(0, 'Price must be non-negative'),
  isPackage: z.boolean().default(false),
  packageVisits: z.number().min(1).max(50).optional(),
  packageValidityDays: z.number().min(7).max(730).optional(),
  requiredSkills: z.array(z.string()).default([]),
  active: z.boolean().default(true),
  status: z.enum(['Active', 'Seasonal', 'Archived']).default('Active'),
});

export const staffSchema = z.object({
  name: z.string().trim().min(2, 'Stylist name is required'),
  phone: z.string().trim().regex(phoneRegex, 'Enter a valid phone number'),
  roleTitle: z.string().trim().min(2, 'Role title is required'),
  branchId: z.string().min(1, 'Select a branch'),
  skills: z.array(z.string()).min(1, 'Select at least one skill'),
  shiftName: z.enum([
    'Morning (09:30–18:00)',
    'Mid (11:00–19:30)',
    'Evening (13:00–21:00)',
  ]),
  attendance: z.enum(['Present', 'Late', 'On Leave', 'Off Duty', 'Absent']),
  commissionMethod: z.enum(['Flat Percentage', 'Tiered Percentage', 'Service Fixed']),
  commissionRate: z.number().min(0, 'Rate must be non-negative'),
  active: z.boolean().default(true),
  status: z.enum(['Active', 'On Leave', 'Archived']).default('Active'),
  notes: z.string().trim().max(500).default(''),
});

export const stockSchema = z.object({
  sku: z.string().trim().min(2, 'SKU is required'),
  name: z.string().trim().min(2, 'Product name is required'),
  brand: z.string().trim().min(1, 'Brand is required'),
  category: z.enum([
    'Hair Care',
    'Hair Color',
    'Skin Care',
    'Styling Tools',
    'Nail Care',
    'Wellness & Oils',
    'Consumables',
  ]),
  unit: z.enum(['Bottle', 'Tube', 'Box', 'Jar', 'Kit', 'Piece', 'Pack']),
  expiryDate: z.string().optional(),
  onHand: z.number().min(0, 'On hand cannot be negative'),
  reorderLevel: z.number().min(0, 'Reorder level cannot be negative'),
  purchasePrice: z.number().min(0, 'Purchase price must be non-negative'),
  sellingPrice: z.number().min(0, 'Selling price must be non-negative'),
  branchId: z.string().min(1, 'Select a branch'),
});

export const appointmentSchema = z.object({
  branchId: z.string().min(1, 'Select a branch'),
  customerId: z.string().min(1, 'Select a customer'),
  serviceId: z.string().min(1, 'Select a service'),
  stylistId: z.string().min(1, 'Select a stylist'),
  chairId: z.string().min(1, 'Select a chair'),
  startTime: z.string().min(1, 'Start date/time is required'),
  durationMinutes: z.number().min(10, 'Minimum 10 min').max(480, 'Maximum 480 min'),
  notes: z.string().trim().max(500).default(''),
});

export const NON_BLOCKING_APPT_STATUSES = new Set(['Cancelled', 'No Show', 'Archived']);

export interface ConflictCheckResult {
  hasConflict: boolean;
  conflictType?: 'stylist' | 'chair';
  conflictingAppointment?: Appointment;
  message?: string;
}

export function checkAppointmentConflict(
  existing: Appointment[],
  candidate: {
    id?: string;
    stylistId: string;
    chairId: string;
    startTime: string;
    endTime: string;
  }
): ConflictCheckResult {
  const start = new Date(candidate.startTime).getTime();
  const end = new Date(candidate.endTime).getTime();

  for (const appt of existing) {
    if (candidate.id && appt.id === candidate.id) continue;
    if (NON_BLOCKING_APPT_STATUSES.has(appt.status)) continue;

    const aStart = new Date(appt.startTime).getTime();
    const aEnd = new Date(appt.endTime).getTime();

    const overlaps = start < aEnd && end > aStart;
    if (!overlaps) continue;

    if (appt.stylistId === candidate.stylistId) {
      return {
        hasConflict: true,
        conflictType: 'stylist',
        conflictingAppointment: appt,
        message: `Stylist is already booked in ${appt.refId} during this time slot.`,
      };
    }

    if (appt.chairId === candidate.chairId) {
      return {
        hasConflict: true,
        conflictType: 'chair',
        conflictingAppointment: appt,
        message: `Selected chair is already reserved by ${appt.refId} during this time slot.`,
      };
    }
  }

  return { hasConflict: false };
}

export const APPOINTMENT_TRANSITIONS: Record<Appointment['status'], Appointment['status'][]> = {
  Scheduled: ['Confirmed', 'Checked In', 'Cancelled', 'No Show', 'Archived'],
  Confirmed: ['Checked In', 'Cancelled', 'No Show', 'Scheduled'],
  'Checked In': ['In Progress', 'Completed', 'Cancelled', 'No Show'],
  'In Progress': ['Completed', 'Cancelled'],
  Completed: ['Archived'],
  'No Show': ['Scheduled', 'Archived'],
  Cancelled: ['Scheduled', 'Archived'],
  Archived: ['Scheduled'],
};
