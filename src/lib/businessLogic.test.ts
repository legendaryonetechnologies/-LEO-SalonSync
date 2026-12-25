import { describe, it, expect } from 'vitest';
import { calculateCommission, calculateInvoiceTotals, deriveStockStatus } from './utils';
import { checkAppointmentConflict } from './validation';
import type { Appointment } from '../types/models';

describe('LEO SalonSync business logic', () => {
  it('calculates invoice totals with discount, tax, membership credit, and balance', () => {
    const res = calculateInvoiceTotals({
      items: [
        { id: '1', kind: 'service', refEntityId: 'srv-1', name: 'Keratin', quantity: 1, rate: 5000, amount: 5000 },
        { id: '2', kind: 'retail', refEntityId: 'stk-1', name: 'Serum', quantity: 2, rate: 1000, amount: 2000 },
      ],
      discountType: 'percent',
      discountValue: 10,
      taxRate: 18,
      membershipCreditAmount: 1000,
      paidAmount: 4000,
    });

    expect(res.subtotal).toBe(7000);
    expect(res.discountAmount).toBe(700);
    expect(res.taxableAmount).toBe(6300);
    expect(res.taxAmount).toBe(1134);
    expect(res.grossPayable).toBe(7434);
    expect(res.totalPayable).toBe(6434);
    expect(res.balanceAmount).toBe(2434);
  });

  it('detects stylist and chair overlap conflicts while ignoring cancelled slots', () => {
    const base: Appointment = {
      id: 'a-1',
      refId: 'APT-0001',
      branchId: 'br-1',
      customerId: 'c-1',
      serviceId: 's-1',
      serviceSnapshotName: 'Haircut',
      serviceSnapshotPrice: 950,
      stylistId: 'st-1',
      chairId: 'ch-1',
      startTime: '2026-12-25T10:00:00.000Z',
      endTime: '2026-12-25T11:00:00.000Z',
      durationMinutes: 60,
      status: 'Confirmed',
      notes: '',
      completionChecklist: { consultationDone: false, productUsedLogged: false, aftercareShared: false },
      createdAt: '2026-12-25T08:00:00.000Z',
      updatedAt: '2026-12-25T08:00:00.000Z',
    };

    const stylistClash = checkAppointmentConflict([base], {
      stylistId: 'st-1',
      chairId: 'ch-2',
      startTime: '2026-12-25T10:30:00.000Z',
      endTime: '2026-12-25T11:30:00.000Z',
    });
    expect(stylistClash.hasConflict).toBe(true);
    expect(stylistClash.conflictType).toBe('stylist');

    const chairClash = checkAppointmentConflict([base], {
      stylistId: 'st-2',
      chairId: 'ch-1',
      startTime: '2026-12-25T10:15:00.000Z',
      endTime: '2026-12-25T10:45:00.000Z',
    });
    expect(chairClash.hasConflict).toBe(true);
    expect(chairClash.conflictType).toBe('chair');

    const cancelledOk = checkAppointmentConflict([{ ...base, status: 'Cancelled' }], {
      stylistId: 'st-1',
      chairId: 'ch-1',
      startTime: '2026-12-25T10:00:00.000Z',
      endTime: '2026-12-25T11:00:00.000Z',
    });
    expect(cancelledOk.hasConflict).toBe(false);
  });

  it('computes flat, tiered, and fixed commissions accurately', () => {
    expect(calculateCommission(10000, 'Flat Percentage', 15, 2)).toBe(1500);
    // Tiered: 25,000 * 10% = 2,500 + 5,000 * 14% = 700 -> 3,200
    expect(calculateCommission(30000, 'Tiered Percentage', 10, 4)).toBe(3200);
    expect(calculateCommission(8000, 'Service Fixed', 200, 3)).toBe(600);
  });

  it('derives retail stock status accurately', () => {
    expect(deriveStockStatus({ onHand: 0, reorderLevel: 5, status: 'In Stock' })).toBe('Out of Stock');
    expect(deriveStockStatus({ onHand: 3, reorderLevel: 5, status: 'In Stock' })).toBe('Low Stock');
    expect(deriveStockStatus({ onHand: 12, reorderLevel: 5, status: 'In Stock' })).toBe('In Stock');
    expect(deriveStockStatus({ onHand: 12, reorderLevel: 5, status: 'Archived' })).toBe('Archived');
  });
});
