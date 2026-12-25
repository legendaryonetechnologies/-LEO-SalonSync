import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { isSameDay, parseISO } from 'date-fns';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  CalendarClock,
  Armchair,
  IndianRupee,
  Repeat2,
  Package,
  Ticket,
  Plus,
  ReceiptIndianRupee,
  UserPlus,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';
import { useSalonStore } from '../store/useSalonStore';
import { getDashboardMetrics } from '../store/selectors';
import { formatDateTime, formatINR, formatTime } from '../lib/utils';
import { hasPermission, ROLE_DEFINITIONS } from '../lib/permissions';
import { StatusBadge } from '../components/ui/StatusBadge';

const PIE_COLORS = ['#9e5258', '#cf8f93', '#5b5654', '#c3b096', '#3d7a5a', '#b56e35', '#8c8582'];

export function DashboardPage() {
  const navigate = useNavigate();
  const currentRole = useSalonStore((s) => s.currentRole);
  const appointments = useSalonStore((s) => s.appointments);
  const invoices = useSalonStore((s) => s.invoices);
  const customers = useSalonStore((s) => s.customers);
  const stock = useSalonStore((s) => s.stock);
  const chairs = useSalonStore((s) => s.chairs);
  const staff = useSalonStore((s) => s.staff);
  const memberships = useSalonStore((s) => s.memberships);
  const activityLog = useSalonStore((s) => s.activityLog);
  const settings = useSalonStore((s) => s.settings);

  const activeChairCount = useMemo(
    () => chairs.filter((c) => c.active && (settings.selectedBranchId === 'all' || c.branchId === settings.selectedBranchId)).length,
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
        chairCount: activeChairCount,
        branchId: settings.selectedBranchId,
      }),
    [appointments, invoices, customers, stock, memberships, activeChairCount, settings.selectedBranchId]
  );

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);
  const staffMap = useMemo(() => new Map(staff.map((s) => [s.id, s.name])), [staff]);

  const todaySchedule = useMemo(() => {
    const today = new Date();
    return appointments
      .filter(
        (a) =>
          (settings.selectedBranchId === 'all' || a.branchId === settings.selectedBranchId) &&
          isSameDay(parseISO(a.startTime), today) &&
          a.status !== 'Archived'
      )
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [appointments, settings.selectedBranchId]);

  const alertStock = useMemo(
    () =>
      stock
        .filter(
          (s) =>
            (settings.selectedBranchId === 'all' || s.branchId === settings.selectedBranchId) &&
            ['Out of Stock', 'Low Stock', 'Expiring Soon'].includes(s.status)
        )
        .slice(0, 5),
    [stock, settings.selectedBranchId]
  );

  const kpis = [
    {
      label: 'Today’s Bookings',
      value: String(metrics.todayBookingsCount),
      sub: `${metrics.completedToday} completed • ${metrics.totalBookings} total`,
      icon: CalendarClock,
      to: '/appointments',
      tone: 'text-rose-700 dark:text-rose-300 bg-rose-100/70 dark:bg-rose-950/50',
    },
    {
      label: 'Chair Utilisation',
      value: `${metrics.chairUtilisationPct}%`,
      sub: `${Math.round(metrics.bookedMinutesToday / 60 * 10) / 10} hrs across ${activeChairCount} chairs`,
      icon: Armchair,
      to: '/appointments',
      tone: 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50',
    },
    {
      label: 'Recorded Sales',
      value: formatINR(metrics.totalSales),
      sub: `Bal ${formatINR(metrics.outstandingBalance)} pending`,
      icon: IndianRupee,
      to: '/billing',
      tone: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50',
    },
    {
      label: 'Repeat Customers',
      value: `${metrics.repeatRatePct}%`,
      sub: `${metrics.repeatCustomersCount} of ${metrics.totalCustomers} guests`,
      icon: Repeat2,
      to: '/customers',
      tone: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50',
    },
    {
      label: 'Stock Alerts',
      value: String(metrics.lowOrOutStockCount),
      sub: `${metrics.totalSkus} SKUs • ${formatINR(metrics.stockValuation)} value`,
      icon: Package,
      to: '/stock',
      tone: metrics.lowOrOutStockCount > 0 ? 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50' : 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Active Memberships',
      value: String(metrics.activeMembershipsCount),
      sub: `${metrics.remainingMembershipVisits} prepaid visits remaining`,
      icon: Ticket,
      to: '/billing',
      tone: 'text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header + Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl lg:text-3xl text-charcoal-900 dark:text-ivory-50">
            Studio Overview
          </h1>
          <p className="text-xs text-charcoal-500 dark:text-charcoal-400 mt-0.5">
            Signed in as <strong className="text-rose-700 dark:text-rose-300">{ROLE_DEFINITIONS[currentRole].actorName}</strong> ({ROLE_DEFINITIONS[currentRole].label}) • All metrics computed live from local store.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {hasPermission(currentRole, 'appointments', 'create') && (
            <button type="button" onClick={() => navigate('/appointments?new=1')} className="btn-primary">
              <Plus className="h-4 w-4" /> Book Appointment
            </button>
          )}
          {hasPermission(currentRole, 'billing', 'create') && (
            <button type="button" onClick={() => navigate('/billing?new=1')} className="btn-secondary">
              <ReceiptIndianRupee className="h-4 w-4" /> New Invoice
            </button>
          )}
          {hasPermission(currentRole, 'customers', 'create') && (
            <button type="button" onClick={() => navigate('/customers')} className="btn-secondary">
              <UserPlus className="h-4 w-4" /> Customers
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.label}
              type="button"
              onClick={() => navigate(k.to)}
              className="card-surface p-4 text-left hover:border-rose-300 dark:hover:border-rose-800 transition-all group"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-charcoal-500 dark:text-charcoal-400">
                    {k.label}
                  </div>
                  <div className="text-2xl font-bold text-charcoal-900 dark:text-ivory-50 mt-1">{k.value}</div>
                </div>
                <div className={`p-2 rounded-lg shrink-0 ${k.tone}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-center justify-between mt-2 text-[11px] text-charcoal-500 dark:text-charcoal-400">
                <span>{k.sub}</span>
                <ArrowRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-rose-600" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card-surface p-4 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold">7-Day Sales Trend (INR)</h2>
              <p className="text-[11px] text-charcoal-500">Computed from posted & paid invoices</p>
            </div>
            <button type="button" onClick={() => navigate('/reports')} className="text-xs font-medium text-rose-700 dark:text-rose-300 hover:underline">
              Full Reports →
            </button>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={metrics.last7Days} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="roseGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#9e5258" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#9e5258" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e8dfd0" opacity={0.5} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#8c8582" />
                <YAxis tick={{ fontSize: 11 }} stroke="#8c8582" tickFormatter={(v) => `₹${v >= 1000 ? `${v / 1000}k` : v}`} />
                <Tooltip
                  formatter={(value: number) => [formatINR(value), 'Sales']}
                  contentStyle={{ borderRadius: 8, borderColor: '#e8dfd0', fontSize: 12 }}
                />
                <Area type="monotone" dataKey="sales" stroke="#9e5258" strokeWidth={2.5} fill="url(#roseGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-4">
          <h2 className="text-sm font-semibold">Appointment Mix</h2>
          <p className="text-[11px] text-charcoal-500 mb-2">Current status distribution</p>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={metrics.appointmentStatusData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={42}
                  outerRadius={70}
                  paddingAngle={2}
                >
                  {metrics.appointmentStatusData.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
            {metrics.appointmentStatusData.map((d, idx) => (
              <span key={d.name} className="inline-flex items-center gap-1 text-[11px] text-charcoal-600 dark:text-charcoal-300">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                {d.name} ({d.value})
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Operational Widgets Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Today's Schedule */}
        <div className="card-surface p-4 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Today’s Chair Schedule ({todaySchedule.length})</h2>
            <button type="button" onClick={() => navigate('/appointments')} className="text-xs font-medium text-rose-700 dark:text-rose-300 hover:underline">
              Open Calendar →
            </button>
          </div>
          {todaySchedule.length === 0 ? (
            <p className="text-xs text-charcoal-500 py-6 text-center">No appointments scheduled for today.</p>
          ) : (
            <div className="divide-y divide-ivory-200 dark:divide-charcoal-800">
              {todaySchedule.slice(0, 6).map((a) => (
                <div key={a.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-charcoal-900 dark:text-ivory-100 truncate">
                      {customerMap.get(a.customerId) ?? 'Guest'} — {a.serviceSnapshotName}
                    </div>
                    <div className="text-[11px] text-charcoal-500">
                      {a.refId} • {formatTime(a.startTime)}–{formatTime(a.endTime)} • {staffMap.get(a.stylistId) ?? '—'}
                    </div>
                  </div>
                  <StatusBadge status={a.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Alerts & Activity */}
        <div className="space-y-4">
          <div className="card-surface p-4">
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="text-sm font-semibold flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-600" /> Stock Reminders
              </h2>
              <button type="button" onClick={() => navigate('/stock')} className="text-[11px] font-medium text-rose-700 dark:text-rose-300 hover:underline">
                Manage
              </button>
            </div>
            {alertStock.length === 0 ? (
              <p className="text-xs text-charcoal-500">All retail stock levels are healthy.</p>
            ) : (
              <div className="space-y-2">
                {alertStock.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{s.name}</div>
                      <div className="text-[10px] text-charcoal-500 font-mono">{s.sku} • {s.onHand} left</div>
                    </div>
                    <StatusBadge status={s.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card-surface p-4">
            <h2 className="text-sm font-semibold mb-2.5">Recent Activity</h2>
            <div className="space-y-2.5">
              {activityLog.slice(0, 4).map((act) => (
                <div key={act.id} className="text-xs border-l-2 border-rose-300 dark:border-rose-800 pl-2.5">
                  <div className="font-medium text-charcoal-900 dark:text-ivory-100">{act.action} • {act.entityRef}</div>
                  <div className="text-[11px] text-charcoal-500 line-clamp-1">{act.description}</div>
                  <div className="text-[10px] text-charcoal-400">{formatDateTime(act.timestamp, settings.dateFormat)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
