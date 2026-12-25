import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { format, isSameDay, parseISO, addDays, subDays } from 'date-fns';
import {
  Plus,
  Search,
  Calendar as CalendarIcon,
  List,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  ReceiptIndianRupee,
  AlertTriangle,
  Eye,
  Clock,
} from 'lucide-react';
import { useSalonStore } from '../store/useSalonStore';
import { hasPermission } from '../lib/permissions';
import { APPOINTMENT_TRANSITIONS, appointmentSchema } from '../lib/validation';
import { formatDate, formatINR, formatTime, toLocalDateInput, toLocalTimeInput } from '../lib/utils';
import type { Appointment, AppointmentStatus } from '../types/models';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { Drawer } from '../components/ui/Drawer';
import { EmptyState } from '../components/ui/EmptyState';
import { ExportMenu } from '../components/ui/ExportMenu';

const HOURS = Array.from({ length: 12 }, (_, i) => 9 + i); // 09:00 to 20:00

export function AppointmentsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const currentRole = useSalonStore((s) => s.currentRole);
  const appointments = useSalonStore((s) => s.appointments);
  const customers = useSalonStore((s) => s.customers);
  const services = useSalonStore((s) => s.services);
  const staff = useSalonStore((s) => s.staff);
  const chairs = useSalonStore((s) => s.chairs);
  const branches = useSalonStore((s) => s.branches);
  const settings = useSalonStore((s) => s.settings);

  const bookAppointment = useSalonStore((s) => s.bookAppointment);
  const updateAppointment = useSalonStore((s) => s.updateAppointment);
  const transitionAppointmentStatus = useSalonStore((s) => s.transitionAppointmentStatus);
  const toggleAppointmentChecklist = useSalonStore((s) => s.toggleAppointmentChecklist);
  const pushToast = useSalonStore((s) => s.pushToast);

  const canCreate = hasPermission(currentRole, 'appointments', 'create');
  const canEdit = hasPermission(currentRole, 'appointments', 'edit');
  const canExport = hasPermission(currentRole, 'appointments', 'export');

  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [exceptionNote, setExceptionNote] = useState('');
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    branchId: settings.selectedBranchId !== 'all' ? settings.selectedBranchId : branches[0]?.id ?? '',
    customerId: '',
    serviceId: '',
    stylistId: '',
    chairId: '',
    date: format(new Date(), 'yyyy-MM-dd'),
    time: '11:00',
    durationMinutes: 45,
    notes: '',
  });

  // Allow quick-booking from URL params (?new=1&customerId=...)
  useEffect(() => {
    if (searchParams.get('new') === '1' && canCreate) {
      const custId = searchParams.get('customerId') ?? '';
      const defService = services.find((s) => !s.isPackage && s.status !== 'Archived');
      const defBranch = settings.selectedBranchId !== 'all' ? settings.selectedBranchId : branches[0]?.id ?? '';
      const defChair = chairs.find((c) => c.branchId === defBranch);
      const defStylist = staff.find((st) => st.branchId === defBranch && st.status !== 'Archived');
      setEditing(null);
      setForm({
        branchId: defBranch,
        customerId: custId,
        serviceId: defService?.id ?? '',
        stylistId: defStylist?.id ?? '',
        chairId: defChair?.id ?? '',
        date: format(new Date(), 'yyyy-MM-dd'),
        time: '15:00',
        durationMinutes: defService?.durationMinutes ?? 45,
        notes: '',
      });
      setFormError('');
      setModalOpen(true);
      setSearchParams({});
    }
  }, [searchParams, canCreate, services, settings.selectedBranchId, branches, chairs, staff, setSearchParams]);

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);
  const staffMap = useMemo(() => new Map(staff.map((s) => [s.id, s.name])), [staff]);
  const chairMap = useMemo(() => new Map(chairs.map((c) => [c.id, c])), [chairs]);

  const branchChairs = useMemo(
    () => chairs.filter((c) => c.active && (settings.selectedBranchId === 'all' || c.branchId === settings.selectedBranchId)),
    [chairs, settings.selectedBranchId]
  );

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return appointments
      .filter((a) => {
        if (settings.selectedBranchId !== 'all' && a.branchId !== settings.selectedBranchId) return false;
        if (statusFilter === 'all' && a.status === 'Archived') return false;
        if (statusFilter !== 'all' && a.status !== statusFilter) return false;
        if (!q) return true;
        return (
          a.refId.toLowerCase().includes(q) ||
          a.serviceSnapshotName.toLowerCase().includes(q) ||
          (customerMap.get(a.customerId) ?? '').toLowerCase().includes(q) ||
          (staffMap.get(a.stylistId) ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
  }, [appointments, settings.selectedBranchId, statusFilter, query, customerMap, staffMap]);

  const dayAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (settings.selectedBranchId !== 'all' && a.branchId !== settings.selectedBranchId) return false;
      if (a.status === 'Archived') return false;
      return isSameDay(parseISO(a.startTime), selectedDate);
    });
  }, [appointments, selectedDate, settings.selectedBranchId]);

  const viewing = useMemo(
    () => appointments.find((a) => a.id === viewingId) ?? null,
    [appointments, viewingId]
  );

  const openCreate = (presetChairId?: string, presetHour?: number) => {
    const defBranch = settings.selectedBranchId !== 'all' ? settings.selectedBranchId : branches[0]?.id ?? '';
    const defService = services.find((s) => !s.isPackage && s.status !== 'Archived');
    const chair = presetChairId ? chairs.find((c) => c.id === presetChairId) : chairs.find((c) => c.branchId === defBranch);
    const branchId = chair?.branchId ?? defBranch;
    const defStylist = staff.find((st) => st.branchId === branchId && st.status === 'Active');

    setEditing(null);
    setForm({
      branchId,
      customerId: customers.find((c) => c.status !== 'Archived')?.id ?? '',
      serviceId: defService?.id ?? '',
      stylistId: defStylist?.id ?? '',
      chairId: chair?.id ?? '',
      date: format(selectedDate, 'yyyy-MM-dd'),
      time: presetHour !== undefined ? `${String(presetHour).padStart(2, '0')}:00` : '14:00',
      durationMinutes: defService?.durationMinutes ?? 45,
      notes: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (a: Appointment) => {
    setEditing(a);
    setForm({
      branchId: a.branchId,
      customerId: a.customerId,
      serviceId: a.serviceId,
      stylistId: a.stylistId,
      chairId: a.chairId,
      date: toLocalDateInput(a.startTime),
      time: toLocalTimeInput(a.startTime),
      durationMinutes: a.durationMinutes,
      notes: a.notes,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = () => {
    const startIso = `${form.date}T${form.time}:00`;
    const parsed = appointmentSchema.safeParse({
      branchId: form.branchId,
      customerId: form.customerId,
      serviceId: form.serviceId,
      stylistId: form.stylistId,
      chairId: form.chairId,
      startTime: startIso,
      durationMinutes: Number(form.durationMinutes),
      notes: form.notes,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please check all required fields.');
      return;
    }

    const res = editing
      ? updateAppointment(editing.id, parsed.data)
      : bookAppointment(parsed.data);

    if (!res.ok) {
      setFormError(res.error ?? 'Could not schedule appointment.');
      return;
    }
    pushToast({
      title: editing ? 'Appointment updated' : 'Appointment booked',
      message: `${res.refId} scheduled without conflicts.`,
      variant: 'success',
    });
    setModalOpen(false);
  };

  const handleStatusChange = (appt: Appointment, nextStatus: AppointmentStatus) => {
    const res = transitionAppointmentStatus(
      appt.id,
      nextStatus,
      nextStatus === 'Cancelled' || nextStatus === 'No Show' ? exceptionNote : undefined
    );
    if (!res.ok) {
      pushToast({ title: 'Transition blocked', message: res.error, variant: 'error' });
      return;
    }
    setExceptionNote('');
    pushToast({ title: `Marked as ${nextStatus}`, message: appt.refId, variant: 'success' });
  };

  const exportHeaders = ['Ref ID', 'Customer', 'Service', 'Stylist', 'Chair', 'Date', 'Time', 'Duration (min)', 'Status'];
  const exportRows = filteredList.map((a) => [
    a.refId,
    customerMap.get(a.customerId) ?? '—',
    a.serviceSnapshotName,
    staffMap.get(a.stylistId) ?? '—',
    chairMap.get(a.chairId)?.name ?? '—',
    formatDate(a.startTime, settings.dateFormat),
    formatTime(a.startTime),
    a.durationMinutes,
    a.status,
  ]);

  if (!hasPermission(currentRole, 'appointments', 'view')) {
    return (
      <div className="card-surface p-8 text-center">
        <h2 className="text-base font-semibold">Access Restricted (Demo Role)</h2>
        <p className="text-xs text-charcoal-500 mt-1">Switch role to view Appointments & Chairs.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-charcoal-900 dark:text-ivory-50">Appointments & Chairs</h1>
          <p className="text-xs text-charcoal-500 dark:text-charcoal-400">
            Overlap-checked chair calendar, check-ins, completion checklists, and one-click invoice handoff.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {canExport && (
            <ExportMenu
              filename="leo-salonsync-appointments"
              title="Appointments Schedule"
              subtitle={`Total: ${filteredList.length} records`}
              headers={exportHeaders}
              rows={exportRows}
              onPrint={() => window.print()}
            />
          )}
          {canCreate && (
            <button type="button" onClick={() => openCreate()} className="btn-primary">
              <Plus className="h-4 w-4" />
              Book Appointment
            </button>
          )}
        </div>
      </div>

      {/* Controls Bar */}
      <div className="card-surface p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-lg border border-ivory-300 dark:border-charcoal-700 p-0.5 bg-ivory-100 dark:bg-charcoal-950">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
                viewMode === 'calendar' ? 'bg-white dark:bg-charcoal-800 text-rose-700 dark:text-rose-300 shadow-sm' : 'text-charcoal-500'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" /> Chair Calendar
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
                viewMode === 'list' ? 'bg-white dark:bg-charcoal-800 text-rose-700 dark:text-rose-300 shadow-sm' : 'text-charcoal-500'
              }`}
            >
              <List className="h-3.5 w-3.5" /> List View
            </button>
          </div>

          {viewMode === 'calendar' && (
            <div className="inline-flex items-center gap-1">
              <button type="button" onClick={() => setSelectedDate((d) => subDays(d, 1))} className="btn-secondary p-1.5" aria-label="Previous day">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => setSelectedDate(new Date())} className="btn-secondary py-1.5 px-2.5 text-xs">
                Today
              </button>
              <span className="px-2 text-xs font-semibold min-w-[110px] text-center">
                {format(selectedDate, 'dd MMM yyyy')}
              </span>
              <button type="button" onClick={() => setSelectedDate((d) => addDays(d, 1))} className="btn-secondary p-1.5" aria-label="Next day">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {viewMode === 'list' && (
          <div className="flex flex-col sm:flex-row gap-2 flex-1 max-w-xl">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-charcoal-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search ref, customer, service, stylist..."
                className="input-field pl-9"
              />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field sm:w-40">
              <option value="all">All Active</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Checked In">Checked In</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="No Show">No Show</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Archived">Archived</option>
            </select>
          </div>
        )}
      </div>

      {/* Chair Calendar View */}
      {viewMode === 'calendar' ? (
        <div className="card-surface overflow-x-auto">
          <div className="min-w-[820px]">
            <div
              className="grid border-b border-ivory-300 dark:border-charcoal-800 bg-ivory-200/70 dark:bg-charcoal-800/70"
              style={{ gridTemplateColumns: `72px repeat(${Math.max(1, branchChairs.length)}, minmax(130px, 1fr))` }}
            >
              <div className="px-2 py-2.5 text-[10px] font-semibold uppercase text-charcoal-500 text-center">Time</div>
              {branchChairs.map((ch) => (
                <div key={ch.id} className="px-2.5 py-2 border-l border-ivory-300 dark:border-charcoal-700">
                  <div className="text-xs font-semibold truncate">{ch.name}</div>
                  <div className="text-[10px] text-charcoal-500 truncate">{ch.zone} • {ch.code}</div>
                </div>
              ))}
            </div>

            {HOURS.map((hour) => (
              <div
                key={hour}
                className="grid border-b border-ivory-200 dark:border-charcoal-800/80 min-h-[58px]"
                style={{ gridTemplateColumns: `72px repeat(${Math.max(1, branchChairs.length)}, minmax(130px, 1fr))` }}
              >
                <div className="px-2 py-2 text-[11px] font-medium text-charcoal-500 text-center border-r border-ivory-200 dark:border-charcoal-800">
                  {format(new Date(2026, 0, 1, hour, 0), 'hh a')}
                </div>
                {branchChairs.map((ch) => {
                  const slotAppts = dayAppointments.filter((a) => {
                    if (a.chairId !== ch.id) return false;
                    const h = parseISO(a.startTime).getHours();
                    return h === hour;
                  });
                  return (
                    <div
                      key={ch.id}
                      onClick={() => {
                        if (slotAppts.length === 0 && canCreate) openCreate(ch.id, hour);
                      }}
                      className={`p-1 border-l border-ivory-200 dark:border-charcoal-800/80 space-y-1 transition-colors ${
                        slotAppts.length === 0 && canCreate ? 'hover:bg-rose-50/40 dark:hover:bg-rose-950/20 cursor-pointer' : ''
                      }`}
                    >
                      {slotAppts.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setViewingId(a.id);
                          }}
                          className={`w-full text-left p-1.5 rounded-lg border text-[11px] transition-shadow hover:shadow-md ${
                            a.status === 'Completed'
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800'
                              : a.status === 'In Progress' || a.status === 'Checked In'
                              ? 'bg-rose-100/90 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800'
                              : a.status === 'Cancelled' || a.status === 'No Show'
                              ? 'bg-charcoal-100 dark:bg-charcoal-800 border-charcoal-300 dark:border-charcoal-700 opacity-70'
                              : 'bg-white dark:bg-charcoal-800 border-ivory-300 dark:border-charcoal-700'
                          }`}
                        >
                          <div className="font-semibold text-charcoal-900 dark:text-ivory-100 truncate">
                            {customerMap.get(a.customerId) ?? 'Guest'}
                          </div>
                          <div className="text-[10px] text-charcoal-600 dark:text-charcoal-300 truncate">
                            {a.serviceSnapshotName}
                          </div>
                          <div className="flex items-center justify-between mt-1 text-[10px] text-charcoal-500">
                            <span>{formatTime(a.startTime)}</span>
                            <span className="font-medium text-rose-700 dark:text-rose-300">{a.status}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          {dayAppointments.length === 0 && (
            <div className="p-4 text-center text-xs text-charcoal-500">
              No appointments booked for {format(selectedDate, 'dd MMM yyyy')}. Click any chair slot above to book.
            </div>
          )}
        </div>
      ) : (
        /* List View */
        <div className="card-surface overflow-x-auto">
          {filteredList.length === 0 ? (
            <EmptyState
              icon={CalendarIcon}
              title="No appointments found"
              description="Adjust your search/status filters or book a new appointment."
            />
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-ivory-200/70 dark:bg-charcoal-800/70 text-charcoal-600 dark:text-charcoal-300 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Ref ID</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Service</th>
                  <th className="px-4 py-3 font-semibold">Stylist</th>
                  <th className="px-4 py-3 font-semibold">Chair</th>
                  <th className="px-4 py-3 font-semibold">Date / Time</th>
                  <th className="px-4 py-3 font-semibold">Duration</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-200 dark:divide-charcoal-800">
                {filteredList.map((a) => (
                  <tr key={a.id} className="hover:bg-rose-50/40 dark:hover:bg-charcoal-800/40">
                    <td className="px-4 py-3 font-mono text-rose-700 dark:text-rose-300 whitespace-nowrap">{a.refId}</td>
                    <td className="px-4 py-3 font-semibold whitespace-nowrap">{customerMap.get(a.customerId) ?? '—'}</td>
                    <td className="px-4 py-3 max-w-[180px] truncate">{a.serviceSnapshotName}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{staffMap.get(a.stylistId) ?? '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{chairMap.get(a.chairId)?.code ?? '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatDate(a.startTime, settings.dateFormat)} • {formatTime(a.startTime)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{a.durationMinutes} min</td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={a.status} /></td>
                    <td className="px-4 py-3 text-right whitespace-nowrap no-print">
                      <button type="button" onClick={() => setViewingId(a.id)} className="p-1.5 rounded hover:bg-ivory-200 dark:hover:bg-charcoal-700">
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Book / Reschedule Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Reschedule — ${editing.refId}` : 'Book Appointment'}
        subtitle="Real-time stylist and chair overlap conflict validation enabled."
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="button" onClick={handleSave} className="btn-primary">
              {editing ? 'Update Booking' : 'Confirm Booking'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {formError && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label-text">Branch *</label>
              <select
                value={form.branchId}
                onChange={(e) => {
                  const brId = e.target.value;
                  const firstChair = chairs.find((c) => c.branchId === brId);
                  setForm({ ...form, branchId: brId, chairId: firstChair?.id ?? '' });
                }}
                className="input-field"
              >
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label-text">Customer *</label>
              <select value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })} className="input-field">
                <option value="">Select customer...</option>
                {customers.filter((c) => c.status !== 'Archived').map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.refId})</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Service *</label>
              <select
                value={form.serviceId}
                onChange={(e) => {
                  const svc = services.find((s) => s.id === e.target.value);
                  setForm({
                    ...form,
                    serviceId: e.target.value,
                    durationMinutes: svc?.durationMinutes ?? form.durationMinutes,
                  });
                }}
                className="input-field"
              >
                <option value="">Select service...</option>
                {services.filter((s) => !s.isPackage && s.status !== 'Archived').map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {formatINR(s.price)} ({s.durationMinutes} min)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Stylist *</label>
              <select value={form.stylistId} onChange={(e) => setForm({ ...form, stylistId: e.target.value })} className="input-field">
                <option value="">Select stylist...</option>
                {staff.filter((s) => s.status !== 'Archived').map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.attendance})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Chair / Room *</label>
              <select value={form.chairId} onChange={(e) => setForm({ ...form, chairId: e.target.value })} className="input-field">
                <option value="">Select chair...</option>
                {chairs.filter((c) => c.branchId === form.branchId && c.active).map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.zone})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Date *</label>
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="input-field" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label-text">Start Time *</label>
                <input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="label-text">Duration (min)</label>
                <input
                  type="number"
                  min={10}
                  max={480}
                  value={form.durationMinutes}
                  onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })}
                  className="input-field"
                />
              </div>
            </div>
          </div>
          <div>
            <label className="label-text">Notes</label>
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="input-field" placeholder="Stylist brief, guest preferences..." />
          </div>
        </div>
      </Modal>

      {/* Appointment Detail & Workflow Drawer */}
      <Drawer
        open={Boolean(viewing)}
        onClose={() => setViewingId(null)}
        title={viewing ? `${viewing.refId} — ${customerMap.get(viewing.customerId) ?? ''}` : ''}
        subtitle={viewing ? viewing.serviceSnapshotName : ''}
        footer={
          viewing ? (
            <div className="flex items-center gap-2 w-full justify-between">
              {canEdit && !viewing.invoiceId && (
                <button
                  type="button"
                  onClick={() => {
                    const target = viewing;
                    setViewingId(null);
                    openEdit(target);
                  }}
                  className="btn-secondary"
                >
                  Reschedule
                </button>
              )}
              {!viewing.invoiceId && viewing.status !== 'Cancelled' && viewing.status !== 'No Show' && hasPermission(currentRole, 'billing', 'create') && (
                <button
                  type="button"
                  onClick={() => {
                    navigate(`/billing?new=1&appointmentId=${viewing.id}`);
                  }}
                  className="btn-primary ml-auto"
                >
                  <ReceiptIndianRupee className="h-4 w-4" />
                  Create Invoice
                </button>
              )}
            </div>
          ) : undefined
        }
      >
        {viewing && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <StatusBadge status={viewing.status} />
              <span className="font-semibold text-base text-rose-700 dark:text-rose-300">
                {formatINR(viewing.serviceSnapshotPrice)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-ivory-100 dark:bg-charcoal-800/60">
              <div>
                <div className="text-[10px] uppercase text-charcoal-500">Date & Time</div>
                <div className="font-medium mt-0.5 flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-rose-600" />
                  {formatDate(viewing.startTime, settings.dateFormat)}
                </div>
                <div className="text-[11px] text-charcoal-500">
                  {formatTime(viewing.startTime)} – {formatTime(viewing.endTime)} ({viewing.durationMinutes} min)
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-charcoal-500">Assigned</div>
                <div className="font-medium mt-0.5">{staffMap.get(viewing.stylistId) ?? '—'}</div>
                <div className="text-[11px] text-charcoal-500">{chairMap.get(viewing.chairId)?.name ?? '—'}</div>
              </div>
            </div>

            {/* Completion Checklist */}
            <div className="p-3 rounded-lg border border-ivory-300 dark:border-charcoal-700 space-y-2">
              <div className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Completion Checklist
              </div>
              {(
                [
                  ['consultationDone', 'Client consultation completed'],
                  ['productUsedLogged', 'Backbar / product usage logged'],
                  ['aftercareShared', 'Aftercare guidance shared'],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={viewing.completionChecklist[field]}
                    onChange={() => toggleAppointmentChecklist(viewing.id, field)}
                    className="rounded border-ivory-400 text-rose-600 focus:ring-rose-500"
                  />
                  <span className={viewing.completionChecklist[field] ? 'line-through text-charcoal-400' : ''}>
                    {label}
                  </span>
                </label>
              ))}
            </div>

            {/* Status Transitions */}
            {canEdit && (
              <div className="space-y-2">
                <div className="font-semibold">Workflow Actions</div>
                <input
                  type="text"
                  value={exceptionNote}
                  onChange={(e) => setExceptionNote(e.target.value)}
                  placeholder="Optional note for Cancel / No Show..."
                  className="input-field"
                />
                <div className="flex flex-wrap gap-1.5">
                  {APPOINTMENT_TRANSITIONS[viewing.status].map((nextStatus) => (
                    <button
                      key={nextStatus}
                      type="button"
                      onClick={() => handleStatusChange(viewing, nextStatus)}
                      className={
                        nextStatus === 'Completed' || nextStatus === 'Checked In'
                          ? 'btn-primary py-1.5 px-3 text-xs'
                          : nextStatus === 'Cancelled' || nextStatus === 'No Show'
                          ? 'btn-danger py-1.5 px-3 text-xs'
                          : 'btn-secondary py-1.5 px-3 text-xs'
                      }
                    >
                      Mark {nextStatus}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {viewing.exceptionNote && (
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200">
                <strong>Exception Note:</strong> {viewing.exceptionNote}
              </div>
            )}
            {viewing.notes && (
              <div>
                <div className="font-semibold mb-1">Booking Notes</div>
                <p className="text-charcoal-600 dark:text-charcoal-300">{viewing.notes}</p>
              </div>
            )}
            {viewing.invoiceId && (
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
                <span>Invoice linked to this appointment</span>
                <button
                  type="button"
                  onClick={() => navigate('/billing')}
                  className="text-emerald-700 dark:text-emerald-300 font-semibold hover:underline"
                >
                  View Billing →
                </button>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
