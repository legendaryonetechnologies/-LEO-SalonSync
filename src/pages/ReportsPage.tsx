import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useSalonStore } from '../store/useSalonStore';
import { getDashboardMetrics, getStaffPerformance } from '../store/selectors';
import { hasPermission } from '../lib/permissions';
import { formatDate, formatINR } from '../lib/utils';
import { ExportMenu } from '../components/ui/ExportMenu';

type ReportTab = 'sales' | 'bookings' | 'staff' | 'stock' | 'memberships';

export function ReportsPage() {
  const currentRole = useSalonStore((s) => s.currentRole);
  const appointments = useSalonStore((s) => s.appointments);
  const invoices = useSalonStore((s) => s.invoices);
  const customers = useSalonStore((s) => s.customers);
  const stock = useSalonStore((s) => s.stock);
  const staff = useSalonStore((s) => s.staff);
  const chairs = useSalonStore((s) => s.chairs);
  const memberships = useSalonStore((s) => s.memberships);
  const settings = useSalonStore((s) => s.settings);

  const [tab, setTab] = useState<ReportTab>('sales');

  const branchChairs = useMemo(
    () => chairs.filter((c) => c.active && (settings.selectedBranchId === 'all' || c.branchId === settings.selectedBranchId)),
    [chairs, settings.selectedBranchId]
  );

  const metrics = useMemo(
    () =>
      getDashboardMetrics({
        appointments,
        invoices,
        customers,
        stock,
        memberships,
        chairCount: branchChairs.length,
        branchId: settings.selectedBranchId,
      }),
    [appointments, invoices, customers, stock, memberships, branchChairs.length, settings.selectedBranchId]
  );

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);

  const filteredInvoices = useMemo(
    () =>
      invoices.filter(
        (i) =>
          (settings.selectedBranchId === 'all' || i.branchId === settings.selectedBranchId) &&
          i.status !== 'Voided' &&
          i.status !== 'Draft'
      ),
    [invoices, settings.selectedBranchId]
  );

  const staffPerfRows = useMemo(
    () =>
      staff
        .filter((st) => st.status !== 'Archived' && (settings.selectedBranchId === 'all' || st.branchId === settings.selectedBranchId))
        .map((st) => ({ member: st, ...getStaffPerformance(st, appointments, invoices) })),
    [staff, appointments, invoices, settings.selectedBranchId]
  );

  const filteredStock = useMemo(
    () =>
      stock.filter(
        (s) => s.status !== 'Archived' && (settings.selectedBranchId === 'all' || s.branchId === settings.selectedBranchId)
      ),
    [stock, settings.selectedBranchId]
  );

  if (!hasPermission(currentRole, 'reports', 'view')) {
    return (
      <div className="card-surface p-8 text-center">
        <h2 className="text-base font-semibold">Access Restricted (Demo Role)</h2>
        <p className="text-xs text-charcoal-500 mt-1">Switch role to view Reports & Analytics.</p>
      </div>
    );
  }

  let exportHeaders: string[] = [];
  let exportRows: (string | number)[][] = [];
  let reportTitle = 'Sales Report';

  if (tab === 'sales') {
    reportTitle = 'Sales & Collection Report';
    exportHeaders = ['Invoice', 'Date', 'Customer', 'Subtotal', 'Discount', 'Tax', 'Payable', 'Paid', 'Balance', 'Status'];
    exportRows = filteredInvoices.map((i) => [
      i.refId,
      formatDate(i.issuedAt, settings.dateFormat),
      customerMap.get(i.customerId) ?? '—',
      i.subtotal,
      i.discountAmount,
      i.taxAmount,
      i.totalPayable,
      i.paidAmount,
      i.balanceAmount,
      i.status,
    ]);
  } else if (tab === 'bookings') {
    reportTitle = 'Bookings & Chair Utilisation';
    exportHeaders = ['Date', 'Bookings', 'Sales (INR)'];
    exportRows = metrics.last7Days.map((d) => [d.label, d.bookings, d.sales]);
  } else if (tab === 'staff') {
    reportTitle = 'Staff Sales & Commission Report';
    exportHeaders = ['Ref ID', 'Stylist', 'Completed Jobs', 'Recorded Sales', 'Method', 'Est. Commission'];
    exportRows = staffPerfRows.map((r) => [
      r.member.refId,
      r.member.name,
      r.completedCount,
      r.recordedSales,
      r.member.commissionMethod,
      r.estimatedCommission,
    ]);
  } else if (tab === 'stock') {
    reportTitle = 'Retail Stock Valuation Report';
    exportHeaders = ['SKU', 'Product', 'Category', 'On Hand', 'Purchase Price', 'Valuation (INR)', 'Status'];
    exportRows = filteredStock.map((s) => [s.sku, s.name, s.category, s.onHand, s.purchasePrice, s.onHand * s.purchasePrice, s.status]);
  } else {
    reportTitle = 'Prepaid Memberships Report';
    exportHeaders = ['Ref ID', 'Customer', 'Package', 'Used', 'Remaining', 'Price', 'Expiry', 'Status'];
    exportRows = memberships.map((m) => [
      m.refId,
      customerMap.get(m.customerId) ?? '—',
      m.packageName,
      m.usedVisits,
      m.remainingVisits,
      m.purchasePrice,
      formatDate(m.expiryDate, settings.dateFormat),
      m.status,
    ]);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-charcoal-900 dark:text-ivory-50">Reports & Analytics</h1>
          <p className="text-xs text-charcoal-500 dark:text-charcoal-400">
            All charts, totals, and exports use the exact filtered branch dataset (demo config, not legal tax advice).
          </p>
        </div>
        <ExportMenu
          filename={`leo-salonsync-${tab}-report`}
          title={reportTitle}
          headers={exportHeaders}
          rows={exportRows}
          onPrint={() => window.print()}
        />
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-ivory-300 dark:border-charcoal-800 pb-2">
        {(
          [
            ['sales', 'Sales & Payments'],
            ['bookings', 'Bookings & Utilisation'],
            ['staff', 'Staff Performance'],
            ['stock', 'Stock Valuation'],
            ['memberships', 'Memberships'],
          ] as [ReportTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              tab === key
                ? 'bg-rose-600 text-white'
                : 'bg-ivory-50 dark:bg-charcoal-900 border border-ivory-300 dark:border-charcoal-700 text-charcoal-700 dark:text-ivory-200 hover:bg-ivory-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card-surface p-3.5">
          <div className="text-[10px] uppercase text-charcoal-500 font-semibold">Total Sales</div>
          <div className="text-lg font-bold mt-0.5">{formatINR(metrics.totalSales)}</div>
        </div>
        <div className="card-surface p-3.5">
          <div className="text-[10px] uppercase text-charcoal-500 font-semibold">Collected</div>
          <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">{formatINR(metrics.collectedSales)}</div>
        </div>
        <div className="card-surface p-3.5">
          <div className="text-[10px] uppercase text-charcoal-500 font-semibold">Chair Utilisation</div>
          <div className="text-lg font-bold text-rose-700 dark:text-rose-300 mt-0.5">{metrics.chairUtilisationPct}%</div>
        </div>
        <div className="card-surface p-3.5">
          <div className="text-[10px] uppercase text-charcoal-500 font-semibold">Stock Valuation</div>
          <div className="text-lg font-bold mt-0.5">{formatINR(metrics.stockValuation)}</div>
        </div>
      </div>

      {/* Visualization */}
      {tab === 'bookings' || tab === 'sales' ? (
        <div className="card-surface p-4">
          <h2 className="text-sm font-semibold mb-3">{tab === 'sales' ? '7-Day Sales (INR)' : '7-Day Booking Volume'}</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.last7Days}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e8dfd0" opacity={0.5} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey={tab === 'sales' ? 'sales' : 'bookings'} fill="#9e5258" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : tab === 'staff' ? (
        <div className="card-surface p-4">
          <h2 className="text-sm font-semibold mb-3">Stylist Recorded Sales vs Commission</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={staffPerfRows.map((r) => ({ name: r.member.name.split(' ')[0], sales: r.recordedSales, commission: r.estimatedCommission }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e8dfd0" opacity={0.5} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="sales" name="Sales" fill="#9e5258" radius={[4, 4, 0, 0]} />
                <Bar dataKey="commission" name="Commission" fill="#c3b096" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : null}

      {/* Data Table */}
      <div className="card-surface overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-ivory-200/70 dark:bg-charcoal-800/70 text-[10px] uppercase text-charcoal-600 dark:text-charcoal-300">
            <tr>
              {exportHeaders.map((h) => (
                <th key={h} className="px-4 py-3 font-semibold whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ivory-200 dark:divide-charcoal-800">
            {exportRows.map((row, idx) => (
              <tr key={idx}>
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="px-4 py-2.5 whitespace-nowrap">
                    {typeof cell === 'number' && /Sales|Payable|Paid|Balance|Price|Tax|Discount|Subtotal|Commission|Valuation/i.test(exportHeaders[cIdx] ?? '')
                      ? formatINR(cell, true)
                      : String(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
