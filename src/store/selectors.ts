import { isSameDay, subDays, format, parseISO } from 'date-fns';
import type { Appointment, Customer, Invoice, Membership, StaffMember, StockItem } from '../types/models';
import { calculateCommission, roundMoney } from '../lib/utils';

export function filterByBranch<T extends { branchId?: string }>(items: T[], branchId: string): T[] {
  if (!branchId || branchId === 'all') return items;
  return items.filter((item) => item.branchId === branchId);
}

export function getStaffPerformance(staffMember: StaffMember, appointments: Appointment[], invoices: Invoice[]) {
  const completedAppts = appointments.filter(
    (a) => a.stylistId === staffMember.id && a.status === 'Completed'
  );
  const completedCount = completedAppts.length;
  // Derive sales from linked invoice service subtotal if available, else service snapshot price
  let recordedSales = 0;
  for (const appt of completedAppts) {
    if (appt.invoiceId) {
      const inv = invoices.find((i) => i.id === appt.invoiceId && i.status !== 'Voided');
      if (inv) {
        const svcTotal = inv.items
          .filter((li) => li.kind === 'service')
          .reduce((s, li) => s + li.amount, 0);
        recordedSales += svcTotal > 0 ? svcTotal : appt.serviceSnapshotPrice;
        continue;
      }
    }
    recordedSales += appt.serviceSnapshotPrice;
  }
  recordedSales = roundMoney(recordedSales);
  const estimatedCommission = calculateCommission(
    recordedSales,
    staffMember.commissionMethod,
    staffMember.commissionRate,
    completedCount
  );
  return {
    completedCount,
    recordedSales,
    estimatedCommission,
  };
}

export function getDashboardMetrics(params: {
  appointments: Appointment[];
  invoices: Invoice[];
  customers: Customer[];
  stock: StockItem[];
  memberships: Membership[];
  chairCount: number;
  branchId: string;
}) {
  const appts = filterByBranch(params.appointments, params.branchId).filter((a) => a.status !== 'Archived');
  const invs = filterByBranch(params.invoices, params.branchId).filter((i) => i.status !== 'Voided' && i.status !== 'Draft');
  const custs = filterByBranch(params.customers, params.branchId).filter((c) => c.status !== 'Archived');
  const stocks = filterByBranch(params.stock, params.branchId).filter((s) => s.status !== 'Archived');

  const today = new Date();
  const todayAppts = appts.filter((a) => isSameDay(parseISO(a.startTime), today) && a.status !== 'Cancelled');
  const completedToday = todayAppts.filter((a) => a.status === 'Completed').length;

  // Chair utilisation today: total booked minutes / (active chairs * 10 operating hours * 60)
  const bookedMinutesToday = todayAppts
    .filter((a) => a.status !== 'No Show')
    .reduce((sum, a) => sum + a.durationMinutes, 0);
  const capacityMinutes = Math.max(1, params.chairCount) * 600; // 10 hours per chair
  const chairUtilisationPct = Math.min(100, Math.round((bookedMinutesToday / capacityMinutes) * 100));

  const totalSales = roundMoney(invs.reduce((sum, i) => sum + i.totalPayable, 0));
  const collectedSales = roundMoney(invs.reduce((sum, i) => sum + i.paidAmount, 0));
  const outstandingBalance = roundMoney(invs.reduce((sum, i) => sum + i.balanceAmount, 0));

  // Repeat customers (2+ non-cancelled appointments)
  const visitCounts = new Map<string, number>();
  for (const a of appts) {
    if (a.status === 'Cancelled') continue;
    visitCounts.set(a.customerId, (visitCounts.get(a.customerId) ?? 0) + 1);
  }
  const repeatCustomersCount = custs.filter((c) => (visitCounts.get(c.id) ?? 0) >= 2).length;
  const repeatRatePct = custs.length > 0 ? Math.round((repeatCustomersCount / custs.length) * 100) : 0;

  const lowOrOutStockCount = stocks.filter(
    (s) => s.status === 'Low Stock' || s.status === 'Out of Stock' || s.status === 'Expiring Soon'
  ).length;
  const stockValuation = roundMoney(stocks.reduce((sum, s) => sum + s.onHand * s.purchasePrice, 0));

  const activeMemberships = params.memberships.filter((m) => m.status === 'Active');
  const remainingMembershipVisits = activeMemberships.reduce((sum, m) => sum + m.remainingVisits, 0);

  // 7-day trend
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = subDays(today, 6 - i);
    const dayAppts = appts.filter((a) => isSameDay(parseISO(a.startTime), d) && a.status !== 'Cancelled');
    const daySales = invs
      .filter((inv) => isSameDay(parseISO(inv.issuedAt), d))
      .reduce((s, inv) => s + inv.totalPayable, 0);
    return {
      label: format(d, 'dd MMM'),
      bookings: dayAppts.length,
      sales: roundMoney(daySales),
    };
  });

  // Status distribution
  const statusMap = new Map<string, number>();
  for (const a of appts) {
    statusMap.set(a.status, (statusMap.get(a.status) ?? 0) + 1);
  }
  const appointmentStatusData = Array.from(statusMap.entries()).map(([name, value]) => ({ name, value }));

  return {
    totalBookings: appts.length,
    todayBookingsCount: todayAppts.length,
    completedToday,
    chairUtilisationPct,
    bookedMinutesToday,
    totalSales,
    collectedSales,
    outstandingBalance,
    totalCustomers: custs.length,
    repeatCustomersCount,
    repeatRatePct,
    lowOrOutStockCount,
    totalSkus: stocks.length,
    stockValuation,
    activeMembershipsCount: activeMemberships.length,
    remainingMembershipVisits,
    last7Days,
    appointmentStatusData,
  };
}
