import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Pencil, Archive, RotateCcw, Award } from 'lucide-react';
import { useSalonStore } from '../store/useSalonStore';
import { getStaffPerformance } from '../store/selectors';
import { hasPermission } from '../lib/permissions';
import { staffSchema } from '../lib/validation';
import { formatINR } from '../lib/utils';
import type { AttendanceStatus, CommissionMethod, StaffMember } from '../types/models';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ExportMenu } from '../components/ui/ExportMenu';

const ALL_SKILLS = [
  'Precision Haircut',
  'Beard Sculpting',
  'Balayage & Color',
  'Keratin',
  'Hair Spa',
  'Scalp Therapy',
  'Facial & Skin',
  'Detan & Peel',
  'Bridal Makeup',
  'Bridal Styling',
  'Manicure & Pedicure',
  'Nail Art',
];

export function StaffPage() {
  const [searchParams] = useSearchParams();
  const currentRole = useSalonStore((s) => s.currentRole);
  const staff = useSalonStore((s) => s.staff);
  const branches = useSalonStore((s) => s.branches);
  const appointments = useSalonStore((s) => s.appointments);
  const invoices = useSalonStore((s) => s.invoices);
  const settings = useSalonStore((s) => s.settings);
  const addStaff = useSalonStore((s) => s.addStaff);
  const updateStaff = useSalonStore((s) => s.updateStaff);
  const archiveStaff = useSalonStore((s) => s.archiveStaff);
  const restoreStaff = useSalonStore((s) => s.restoreStaff);
  const pushToast = useSalonStore((s) => s.pushToast);

  const canCreate = hasPermission(currentRole, 'staff', 'create');
  const canEdit = hasPermission(currentRole, 'staff', 'edit');
  const canArchive = hasPermission(currentRole, 'staff', 'archive');
  const canExport = hasPermission(currentRole, 'staff', 'export');

  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [attendanceFilter, setAttendanceFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<StaffMember | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    name: '',
    phone: '',
    roleTitle: 'Stylist',
    branchId: branches[0]?.id ?? '',
    skills: ['Precision Haircut'],
    shiftName: 'Morning (09:30–18:00)' as StaffMember['shiftName'],
    attendance: 'Present' as AttendanceStatus,
    commissionMethod: 'Flat Percentage' as CommissionMethod,
    commissionRate: settings.defaultCommissionRate,
    active: true,
    status: 'Active' as StaffMember['status'],
    notes: '',
  });

  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches]);

  const enriched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return staff
      .filter((st) => {
        if (settings.selectedBranchId !== 'all' && st.branchId !== settings.selectedBranchId) return false;
        if (attendanceFilter !== 'all' && st.attendance !== attendanceFilter) return false;
        if (!q) return true;
        return (
          st.name.toLowerCase().includes(q) ||
          st.refId.toLowerCase().includes(q) ||
          st.roleTitle.toLowerCase().includes(q) ||
          st.skills.some((sk) => sk.toLowerCase().includes(q))
        );
      })
      .map((st) => ({
        member: st,
        perf: getStaffPerformance(st, appointments, invoices),
      }));
  }, [staff, appointments, invoices, settings.selectedBranchId, query, attendanceFilter]);

  const totalSales = enriched.reduce((s, r) => s + r.perf.recordedSales, 0);
  const totalCommission = enriched.reduce((s, r) => s + r.perf.estimatedCommission, 0);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      phone: '',
      roleTitle: 'Senior Stylist',
      branchId: settings.selectedBranchId !== 'all' ? settings.selectedBranchId : branches[0]?.id ?? '',
      skills: ['Precision Haircut'],
      shiftName: 'Morning (09:30–18:00)',
      attendance: 'Present',
      commissionMethod: 'Flat Percentage',
      commissionRate: settings.defaultCommissionRate,
      active: true,
      status: 'Active',
      notes: '',
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const openEdit = (st: StaffMember) => {
    setEditing(st);
    setForm({
      name: st.name,
      phone: st.phone,
      roleTitle: st.roleTitle,
      branchId: st.branchId,
      skills: [...st.skills],
      shiftName: st.shiftName,
      attendance: st.attendance,
      commissionMethod: st.commissionMethod,
      commissionRate: st.commissionRate,
      active: st.active,
      status: st.status,
      notes: st.notes,
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const handleSave = () => {
    const parsed = staffSchema.safeParse({ ...form, commissionRate: Number(form.commissionRate) });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        errs[String(i.path[0] ?? 'general')] = i.message;
      });
      setFormErrors(errs);
      return;
    }
    const res = editing ? updateStaff(editing.id, parsed.data) : addStaff(parsed.data);
    if (!res.ok) {
      setFormErrors({ general: res.error ?? 'Failed to save staff record.' });
      return;
    }
    pushToast({ title: editing ? 'Staff updated' : 'Staff added', message: parsed.data.name, variant: 'success' });
    setModalOpen(false);
  };

  const exportHeaders = ['Ref ID', 'Stylist', 'Role', 'Branch', 'Shift', 'Attendance', 'Commission Method', 'Rate', 'Completed Jobs', 'Recorded Sales', 'Est. Commission'];
  const exportRows = enriched.map(({ member: st, perf }) => [
    st.refId,
    st.name,
    st.roleTitle,
    branchMap.get(st.branchId) ?? '',
    st.shiftName,
    st.attendance,
    st.commissionMethod,
    st.commissionMethod === 'Service Fixed' ? `₹${st.commissionRate}/svc` : `${st.commissionRate}%`,
    perf.completedCount,
    perf.recordedSales,
    perf.estimatedCommission,
  ]);

  if (!hasPermission(currentRole, 'staff', 'view')) {
    return (
      <div className="card-surface p-8 text-center">
        <h2 className="text-base font-semibold">Access Restricted (Demo Role)</h2>
        <p className="text-xs text-charcoal-500 mt-1">Switch role to view Staff & Commission.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-charcoal-900 dark:text-ivory-50">Staff & Commission</h1>
          <p className="text-xs text-charcoal-500 dark:text-charcoal-400">
            Demo commissions computed from completed appointments and manual stylist rates (record-only, not payroll advice).
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {canExport && (
            <ExportMenu
              filename="leo-salonsync-staff-commission"
              title="Staff & Commission Summary"
              subtitle={`Recorded Sales: ${formatINR(totalSales)} • Est. Commission: ${formatINR(totalCommission)}`}
              headers={exportHeaders}
              rows={exportRows}
              onPrint={() => window.print()}
            />
          )}
          {canCreate && (
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4" />
              Add Stylist
            </button>
          )}
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="card-surface p-4">
          <div className="text-[11px] uppercase text-charcoal-500 font-medium">Active Team</div>
          <div className="text-2xl font-bold mt-1">{enriched.filter((r) => r.member.status !== 'Archived').length}</div>
          <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-0.5">
            {enriched.filter((r) => r.member.attendance === 'Present').length} present today
          </div>
        </div>
        <div className="card-surface p-4">
          <div className="text-[11px] uppercase text-charcoal-500 font-medium">Completed Service Sales</div>
          <div className="text-2xl font-bold mt-1">{formatINR(totalSales)}</div>
          <div className="text-xs text-charcoal-500 mt-0.5">Linked to completed appointments</div>
        </div>
        <div className="card-surface p-4">
          <div className="text-[11px] uppercase text-charcoal-500 font-medium flex items-center gap-1">
            <Award className="h-3.5 w-3.5 text-rose-600" /> Estimated Demo Commission
          </div>
          <div className="text-2xl font-bold text-rose-700 dark:text-rose-300 mt-1">{formatINR(totalCommission)}</div>
          <div className="text-xs text-charcoal-500 mt-0.5">Tiered adds +4% above ₹25,000</div>
        </div>
      </div>

      {/* Filters */}
      <div className="card-surface p-3 flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-charcoal-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search stylist, ref ID, role, or skill..."
            className="input-field pl-9"
          />
        </div>
        <select value={attendanceFilter} onChange={(e) => setAttendanceFilter(e.target.value)} className="input-field sm:w-44">
          <option value="all">All Attendance</option>
          <option value="Present">Present</option>
          <option value="Late">Late</option>
          <option value="On Leave">On Leave</option>
          <option value="Off Duty">Off Duty</option>
          <option value="Absent">Absent</option>
        </select>
      </div>

      <div className="card-surface overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-ivory-200/70 dark:bg-charcoal-800/70 text-charcoal-600 dark:text-charcoal-300 uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3 font-semibold">Ref ID</th>
              <th className="px-4 py-3 font-semibold">Stylist</th>
              <th className="px-4 py-3 font-semibold">Skills</th>
              <th className="px-4 py-3 font-semibold">Shift</th>
              <th className="px-4 py-3 font-semibold">Attendance</th>
              <th className="px-4 py-3 font-semibold">Commission Rule</th>
              <th className="px-4 py-3 font-semibold">Recorded Sales</th>
              <th className="px-4 py-3 font-semibold">Est. Commission</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold text-right no-print">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ivory-200 dark:divide-charcoal-800">
            {enriched.map(({ member: st, perf }) => (
              <tr key={st.id} className="hover:bg-rose-50/40 dark:hover:bg-charcoal-800/40">
                <td className="px-4 py-3 font-mono text-rose-700 dark:text-rose-300 whitespace-nowrap">{st.refId}</td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <div className="font-semibold text-charcoal-900 dark:text-ivory-100">{st.name}</div>
                  <div className="text-[11px] text-charcoal-500">{st.roleTitle} • {branchMap.get(st.branchId) ?? ''}</div>
                </td>
                <td className="px-4 py-3 max-w-[180px] truncate" title={st.skills.join(', ')}>{st.skills.join(', ')}</td>
                <td className="px-4 py-3 whitespace-nowrap">{st.shiftName}</td>
                <td className="px-4 py-3 whitespace-nowrap">
                  {canEdit ? (
                    <select
                      aria-label={`Attendance for ${st.name}`}
                      value={st.attendance}
                      onChange={(e) => {
                        updateStaff(st.id, { attendance: e.target.value as AttendanceStatus });
                        pushToast({ title: 'Attendance updated', message: `${st.name}: ${e.target.value}`, variant: 'info' });
                      }}
                      className="text-xs rounded border border-ivory-300 dark:border-charcoal-700 bg-white dark:bg-charcoal-950 px-2 py-1"
                    >
                      <option value="Present">Present</option>
                      <option value="Late">Late</option>
                      <option value="On Leave">On Leave</option>
                      <option value="Off Duty">Off Duty</option>
                      <option value="Absent">Absent</option>
                    </select>
                  ) : (
                    <StatusBadge status={st.attendance} />
                  )}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <div>{st.commissionMethod}</div>
                  <div className="text-[11px] text-charcoal-500">
                    {st.commissionMethod === 'Service Fixed' ? `${formatINR(st.commissionRate)} / service` : `${st.commissionRate}%`}
                  </div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <div className="font-semibold">{formatINR(perf.recordedSales)}</div>
                  <div className="text-[11px] text-charcoal-500">{perf.completedCount} completed</div>
                </td>
                <td className="px-4 py-3 font-semibold text-rose-700 dark:text-rose-300 whitespace-nowrap">
                  {formatINR(perf.estimatedCommission)}
                </td>
                <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={st.status} /></td>
                <td className="px-4 py-3 text-right whitespace-nowrap no-print">
                  {canEdit && (
                    <button type="button" onClick={() => openEdit(st)} className="p-1.5 rounded hover:bg-ivory-200 dark:hover:bg-charcoal-700">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {canArchive && st.status !== 'Archived' && (
                    <button type="button" onClick={() => setArchiveTarget(st)} className="p-1.5 rounded hover:bg-red-50 text-red-600">
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {canArchive && st.status === 'Archived' && (
                    <button
                      type="button"
                      onClick={() => {
                        restoreStaff(st.id);
                        pushToast({ title: 'Staff restored', message: st.name, variant: 'success' });
                      }}
                      className="p-1.5 rounded hover:bg-emerald-50 text-emerald-600"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Staff — ${editing.refId}` : 'Add Staff Member'}
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="button" onClick={handleSave} className="btn-primary">{editing ? 'Save Changes' : 'Add Stylist'}</button>
          </>
        }
      >
        <div className="space-y-3">
          {formErrors.general && <p className="text-xs text-red-600">{formErrors.general}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label-text">Name *</label>
              <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input-field" />
              {formErrors.name && <p className="text-[11px] text-red-600 mt-0.5">{formErrors.name}</p>}
            </div>
            <div>
              <label className="label-text">Phone *</label>
              <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input-field" />
              {formErrors.phone && <p className="text-[11px] text-red-600 mt-0.5">{formErrors.phone}</p>}
            </div>
            <div>
              <label className="label-text">Role Title *</label>
              <input type="text" value={form.roleTitle} onChange={(e) => setForm({ ...form, roleTitle: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="label-text">Branch *</label>
              <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className="input-field">
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label-text">Shift</label>
              <select value={form.shiftName} onChange={(e) => setForm({ ...form, shiftName: e.target.value as StaffMember['shiftName'] })} className="input-field">
                <option value="Morning (09:30–18:00)">Morning (09:30–18:00)</option>
                <option value="Mid (11:00–19:30)">Mid (11:00–19:30)</option>
                <option value="Evening (13:00–21:00)">Evening (13:00–21:00)</option>
              </select>
            </div>
            <div>
              <label className="label-text">Attendance</label>
              <select value={form.attendance} onChange={(e) => setForm({ ...form, attendance: e.target.value as AttendanceStatus })} className="input-field">
                <option value="Present">Present</option>
                <option value="Late">Late</option>
                <option value="On Leave">On Leave</option>
                <option value="Off Duty">Off Duty</option>
                <option value="Absent">Absent</option>
              </select>
            </div>
            <div>
              <label className="label-text">Commission Method</label>
              <select value={form.commissionMethod} onChange={(e) => setForm({ ...form, commissionMethod: e.target.value as CommissionMethod })} className="input-field">
                <option value="Flat Percentage">Flat Percentage</option>
                <option value="Tiered Percentage">Tiered Percentage</option>
                <option value="Service Fixed">Service Fixed (INR/svc)</option>
              </select>
            </div>
            <div>
              <label className="label-text">
                {form.commissionMethod === 'Service Fixed' ? 'Fixed Amount (₹ / service)' : 'Rate (%)'}
              </label>
              <input
                type="number"
                min={0}
                value={form.commissionRate}
                onChange={(e) => setForm({ ...form, commissionRate: Number(e.target.value) })}
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="label-text mb-1.5">Skills *</label>
            <div className="flex flex-wrap gap-1.5">
              {ALL_SKILLS.map((sk) => {
                const selected = form.skills.includes(sk);
                return (
                  <button
                    key={sk}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        skills: selected ? prev.skills.filter((k) => k !== sk) : [...prev.skills, sk],
                      }))
                    }
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                      selected
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-ivory-100 dark:bg-charcoal-800 text-charcoal-700 dark:text-ivory-200 border-ivory-300 dark:border-charcoal-700'
                    }`}
                  >
                    {sk}
                  </button>
                );
              })}
            </div>
            {formErrors.skills && <p className="text-[11px] text-red-600 mt-0.5">{formErrors.skills}</p>}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (archiveTarget) {
            archiveStaff(archiveTarget.id);
            pushToast({ title: 'Staff archived', message: archiveTarget.name, variant: 'info' });
          }
        }}
        title="Archive Staff Member"
        message={`Archive ${archiveTarget?.name ?? ''}? Past appointment assignments remain intact.`}
        confirmLabel="Archive"
      />
    </div>
  );
}
