import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Star,
  Archive,
  RotateCcw,
  Pencil,
  Eye,
  Upload,
  Users,
  CalendarPlus,
} from 'lucide-react';
import { useSalonStore } from '../store/useSalonStore';
import { hasPermission } from '../lib/permissions';
import { customerSchema } from '../lib/validation';
import { formatDate, formatINR } from '../lib/utils';
import { parseCSVText } from '../lib/exportUtils';
import type { Customer, CustomerStatus } from '../types/models';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { Drawer } from '../components/ui/Drawer';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ExportMenu } from '../components/ui/ExportMenu';

const PAGE_SIZE = 10;

export function CustomersPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialQ = searchParams.get('q') ?? '';

  const currentRole = useSalonStore((s) => s.currentRole);
  const customers = useSalonStore((s) => s.customers);
  const staff = useSalonStore((s) => s.staff);
  const branches = useSalonStore((s) => s.branches);
  const appointments = useSalonStore((s) => s.appointments);
  const memberships = useSalonStore((s) => s.memberships);
  const invoices = useSalonStore((s) => s.invoices);
  const settings = useSalonStore((s) => s.settings);
  const addCustomer = useSalonStore((s) => s.addCustomer);
  const updateCustomer = useSalonStore((s) => s.updateCustomer);
  const archiveCustomer = useSalonStore((s) => s.archiveCustomer);
  const restoreCustomer = useSalonStore((s) => s.restoreCustomer);
  const importCustomers = useSalonStore((s) => s.importCustomers);
  const pushToast = useSalonStore((s) => s.pushToast);

  const canCreate = hasPermission(currentRole, 'customers', 'create');
  const canEdit = hasPermission(currentRole, 'customers', 'edit');
  const canArchive = hasPermission(currentRole, 'customers', 'archive');
  const canExport = hasPermission(currentRole, 'customers', 'export');

  const [query, setQuery] = useState(initialQ);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [loyaltyFilter, setLoyaltyFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [viewing, setViewing] = useState<Customer | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Customer | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<{ name: string; contact: string; email?: string; preferences: string; valid: boolean; error?: string }[]>([]);

  const [form, setForm] = useState({
    name: '',
    contact: '',
    email: '',
    gender: 'Female' as Customer['gender'],
    branchId: branches[0]?.id ?? '',
    preferredStylistId: '',
    preferences: '',
    allergiesNote: '',
    notes: '',
    loyaltyFlag: false,
    loyaltyPoints: 0,
    status: 'Active' as CustomerStatus,
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const staffMap = useMemo(() => new Map(staff.map((s) => [s.id, s.name])), [staff]);
  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches]);

  const visitCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of appointments) {
      if (a.status === 'Cancelled' || a.status === 'Archived') continue;
      map.set(a.customerId, (map.get(a.customerId) ?? 0) + 1);
    }
    return map;
  }, [appointments]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (settings.selectedBranchId !== 'all' && c.branchId !== settings.selectedBranchId) return false;
      if (statusFilter === 'all' && c.status === 'Archived') return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (loyaltyFilter === 'yes' && !c.loyaltyFlag) return false;
      if (loyaltyFilter === 'no' && c.loyaltyFlag) return false;
      if (loyaltyFilter === 'repeat' && (visitCountMap.get(c.id) ?? 0) < 2) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.refId.toLowerCase().includes(q) ||
        c.contact.toLowerCase().includes(q) ||
        c.preferences.toLowerCase().includes(q)
      );
    });
  }, [customers, query, statusFilter, loyaltyFilter, settings.selectedBranchId, visitCountMap]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      contact: '',
      email: '',
      gender: 'Female',
      branchId: settings.selectedBranchId !== 'all' ? settings.selectedBranchId : branches[0]?.id ?? '',
      preferredStylistId: '',
      preferences: '',
      allergiesNote: '',
      notes: '',
      loyaltyFlag: false,
      loyaltyPoints: 0,
      status: 'Active',
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setForm({
      name: c.name,
      contact: c.contact,
      email: c.email ?? '',
      gender: c.gender ?? 'Female',
      branchId: c.branchId,
      preferredStylistId: c.preferredStylistId ?? '',
      preferences: c.preferences,
      allergiesNote: c.allergiesNote ?? '',
      notes: c.notes,
      loyaltyFlag: c.loyaltyFlag,
      loyaltyPoints: c.loyaltyPoints,
      status: c.status,
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const handleSave = () => {
    const parsed = customerSchema.safeParse({
      ...form,
      loyaltyPoints: Number(form.loyaltyPoints) || 0,
      preferredStylistId: form.preferredStylistId || undefined,
    });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        const key = String(i.path[0] ?? 'general');
        errs[key] = i.message;
      });
      setFormErrors(errs);
      return;
    }

    const res = editing
      ? updateCustomer(editing.id, parsed.data)
      : addCustomer(parsed.data);

    if (!res.ok) {
      setFormErrors({ general: res.error ?? 'Could not save customer.' });
      return;
    }
    pushToast({
      title: editing ? 'Customer updated' : 'Customer created',
      message: `${res.refId} — ${parsed.data.name}`,
      variant: 'success',
    });
    setModalOpen(false);
  };

  const handleCSVFile = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const { headers, rows } = parseCSVText(text);
      const nameIdx = headers.findIndex((h) => h.toLowerCase().includes('name'));
      const contactIdx = headers.findIndex((h) => h.toLowerCase().includes('phone') || h.toLowerCase().includes('contact'));
      const emailIdx = headers.findIndex((h) => h.toLowerCase().includes('email'));
      const prefIdx = headers.findIndex((h) => h.toLowerCase().includes('pref'));

      if (nameIdx < 0 || contactIdx < 0) {
        pushToast({
          title: 'CSV format error',
          message: 'Include at least "name" and "contact" columns.',
          variant: 'error',
        });
        return;
      }

      const preview = rows.map((r) => {
        const name = r[nameIdx] ?? '';
        const contact = r[contactIdx] ?? '';
        const email = emailIdx >= 0 ? r[emailIdx] : '';
        const preferences = prefIdx >= 0 ? r[prefIdx] : '';
        const check = customerSchema.safeParse({
          name,
          contact,
          email,
          branchId: branches[0]?.id ?? 'br-adyar',
          preferences,
          notes: 'Imported via CSV demo',
          loyaltyFlag: false,
          loyaltyPoints: 0,
          status: 'Active',
        });
        return {
          name,
          contact,
          email,
          preferences,
          valid: check.success,
          error: check.success ? undefined : check.error.issues[0]?.message,
        };
      });
      setImportPreview(preview);
    };
    reader.readAsText(file);
  };

  const confirmImport = () => {
    const validRows = importPreview
      .filter((r) => r.valid)
      .map((r) => ({
        name: r.name,
        contact: r.contact,
        email: r.email,
        branchId: settings.selectedBranchId !== 'all' ? settings.selectedBranchId : branches[0]?.id ?? 'br-adyar',
        preferences: r.preferences,
        notes: 'Imported via CSV',
        loyaltyFlag: false,
        loyaltyPoints: 0,
        status: 'Active' as const,
      }));
    const res = importCustomers(validRows);
    if (!res.ok) {
      pushToast({ title: 'Import failed', message: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: 'Customers imported', message: `Added ${res.refId} new customer(s).`, variant: 'success' });
    setImportPreview([]);
    setImportOpen(false);
  };

  const exportHeaders = ['Ref ID', 'Name', 'Contact', 'Preferred Stylist', 'Visits', 'Preferences', 'Loyalty', 'Status', 'Last Updated'];
  const exportRows = filtered.map((c) => [
    c.refId,
    c.name,
    c.contact,
    c.preferredStylistId ? staffMap.get(c.preferredStylistId) ?? '—' : '—',
    visitCountMap.get(c.id) ?? 0,
    c.preferences,
    c.loyaltyFlag ? `Yes (${c.loyaltyPoints} pts)` : 'No',
    c.status,
    formatDate(c.updatedAt, settings.dateFormat),
  ]);

  if (!hasPermission(currentRole, 'customers', 'view')) {
    return (
      <div className="card-surface p-8 text-center">
        <h2 className="text-base font-semibold">Access Restricted (Demo Role)</h2>
        <p className="text-xs text-charcoal-500 mt-1">Switch to Salon Owner, Receptionist, Stylist, or Cashier to view Customers.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-charcoal-900 dark:text-ivory-50">Customers</h1>
          <p className="text-xs text-charcoal-500 dark:text-charcoal-400">
            Repeat visit history, stylist preferences, and loyalty profiles (fictional demo records).
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {canExport && (
            <ExportMenu
              filename="leo-salonsync-customers"
              title="Customers Directory"
              subtitle={`Total: ${filtered.length} records`}
              headers={exportHeaders}
              rows={exportRows}
              onPrint={() => window.print()}
            />
          )}
          {canCreate && (
            <>
              <button type="button" onClick={() => setImportOpen(true)} className="btn-secondary">
                <Upload className="h-4 w-4" />
                Import CSV
              </button>
              <button type="button" onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                Add Customer
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="card-surface p-3 flex flex-col md:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-charcoal-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by ref ID, name, phone, or preference..."
            className="input-field pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter customer status"
          className="input-field md:w-40"
        >
          <option value="all">Active & VIP</option>
          <option value="VIP">VIP Only</option>
          <option value="Active">Active Only</option>
          <option value="Inactive">Inactive</option>
          <option value="Archived">Archived</option>
        </select>
        <select
          value={loyaltyFilter}
          onChange={(e) => {
            setLoyaltyFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter loyalty"
          className="input-field md:w-44"
        >
          <option value="all">All Guests</option>
          <option value="yes">Loyalty Members</option>
          <option value="repeat">Repeat Visitors (2+)</option>
          <option value="no">Non-Loyalty</option>
        </select>
      </div>

      {/* Table */}
      <div className="card-surface overflow-hidden">
        {paged.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No customers match these filters"
            description="Try clearing your search query or add a new customer profile."
            action={
              canCreate ? (
                <button type="button" onClick={openCreate} className="btn-primary">
                  <Plus className="h-4 w-4" />
                  Add Customer
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-ivory-200/70 dark:bg-charcoal-800/70 text-charcoal-600 dark:text-charcoal-300 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Ref ID</th>
                  <th className="px-4 py-3 font-semibold">Name</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Preferred Stylist</th>
                  <th className="px-4 py-3 font-semibold">Visits</th>
                  <th className="px-4 py-3 font-semibold">Preferences</th>
                  <th className="px-4 py-3 font-semibold">Loyalty</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Updated</th>
                  <th className="px-4 py-3 font-semibold text-right no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-200 dark:divide-charcoal-800">
                {paged.map((c) => {
                  const visits = visitCountMap.get(c.id) ?? 0;
                  return (
                    <tr key={c.id} className="hover:bg-rose-50/40 dark:hover:bg-charcoal-800/40 transition-colors">
                      <td className="px-4 py-3 font-mono font-medium text-rose-700 dark:text-rose-300 whitespace-nowrap">
                        {c.refId}
                      </td>
                      <td className="px-4 py-3 font-semibold text-charcoal-900 dark:text-ivory-100 whitespace-nowrap">
                        <button type="button" onClick={() => setViewing(c)} className="hover:underline text-left">
                          {c.name}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-charcoal-700 dark:text-charcoal-200 whitespace-nowrap">{c.contact}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {c.preferredStylistId ? staffMap.get(c.preferredStylistId) ?? '—' : '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`font-medium ${visits >= 2 ? 'text-rose-700 dark:text-rose-300' : ''}`}>
                          {visits} {visits === 1 ? 'visit' : 'visits'}
                        </span>
                      </td>
                      <td className="px-4 py-3 max-w-[200px] truncate text-charcoal-600 dark:text-charcoal-300" title={c.preferences}>
                        {c.preferences || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {c.loyaltyFlag ? (
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-medium">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                            {c.loyaltyPoints} pts
                          </span>
                        ) : (
                          <span className="text-charcoal-400">No</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="px-4 py-3 text-charcoal-500 whitespace-nowrap">
                        {formatDate(c.updatedAt, settings.dateFormat)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right no-print">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewing(c)}
                            aria-label={`View ${c.name}`}
                            className="p-1.5 rounded hover:bg-ivory-200 dark:hover:bg-charcoal-700"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEdit(c)}
                              aria-label={`Edit ${c.name}`}
                              className="p-1.5 rounded hover:bg-ivory-200 dark:hover:bg-charcoal-700"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canArchive && c.status !== 'Archived' && (
                            <button
                              type="button"
                              onClick={() => setArchiveTarget(c)}
                              aria-label={`Archive ${c.name}`}
                              className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canArchive && c.status === 'Archived' && (
                            <button
                              type="button"
                              onClick={() => {
                                restoreCustomer(c.id);
                                pushToast({ title: 'Customer restored', message: c.name, variant: 'success' });
                              }}
                              aria-label={`Restore ${c.name}`}
                              className="p-1.5 rounded hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-600"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-2.5 border-t border-ivory-200 dark:border-charcoal-800 text-xs">
            <span className="text-charcoal-500">
              Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="btn-secondary py-1 px-2.5 text-xs"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="btn-secondary py-1 px-2.5 text-xs"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Customer — ${editing.refId}` : 'Add New Customer'}
        subtitle="Record-only fictional customer profile stored locally."
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="button" onClick={handleSave} className="btn-primary">
              {editing ? 'Save Changes' : 'Create Customer'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {formErrors.general && (
            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
              {formErrors.general}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label-text">Full Name *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input-field"
                placeholder="e.g., Janani Sundaram"
              />
              {formErrors.name && <p className="text-[11px] text-red-600 mt-0.5">{formErrors.name}</p>}
            </div>
            <div>
              <label className="label-text">Contact Phone *</label>
              <input
                type="tel"
                value={form.contact}
                onChange={(e) => setForm({ ...form, contact: e.target.value })}
                className="input-field"
                placeholder="+91 98400 00000"
              />
              {formErrors.contact && <p className="text-[11px] text-red-600 mt-0.5">{formErrors.contact}</p>}
            </div>
            <div>
              <label className="label-text">Email (Optional)</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="input-field"
                placeholder="guest@example.in"
              />
              {formErrors.email && <p className="text-[11px] text-red-600 mt-0.5">{formErrors.email}</p>}
            </div>
            <div>
              <label className="label-text">Branch *</label>
              <select
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                className="input-field"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Preferred Stylist</label>
              <select
                value={form.preferredStylistId}
                onChange={(e) => setForm({ ...form, preferredStylistId: e.target.value })}
                className="input-field"
              >
                <option value="">No preference</option>
                {staff.filter((s) => s.status !== 'Archived').map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.roleTitle})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as CustomerStatus })}
                className="input-field"
              >
                <option value="Active">Active</option>
                <option value="VIP">VIP</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="label-text">Service Preferences</label>
            <input
              type="text"
              value={form.preferences}
              onChange={(e) => setForm({ ...form, preferences: e.target.value })}
              className="input-field"
              placeholder="e.g., Ammonia-free gloss, morning slots, herbal tea"
            />
          </div>
          <div>
            <label className="label-text">Sensitivity / Allergy Notes (Record-only)</label>
            <input
              type="text"
              value={form.allergiesNote}
              onChange={(e) => setForm({ ...form, allergiesNote: e.target.value })}
              className="input-field"
              placeholder="Optional non-medical preference note"
            />
          </div>
          <div>
            <label className="label-text">General Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="flex items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.loyaltyFlag}
                onChange={(e) => setForm({ ...form, loyaltyFlag: e.target.checked })}
                className="rounded border-ivory-400 text-rose-600 focus:ring-rose-500"
              />
              Enroll in Loyalty Program
            </label>
            {form.loyaltyFlag && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-charcoal-500">Points:</span>
                <input
                  type="number"
                  min={0}
                  value={form.loyaltyPoints}
                  onChange={(e) => setForm({ ...form, loyaltyPoints: Number(e.target.value) })}
                  className="input-field w-24 py-1"
                />
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => {
          setImportOpen(false);
          setImportPreview([]);
        }}
        title="Import Customers (CSV)"
        subtitle="Upload a CSV with columns: name, contact, email (optional), preferences (optional)."
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setImportOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button
              type="button"
              disabled={importPreview.filter((p) => p.valid).length === 0}
              onClick={confirmImport}
              className="btn-primary"
            >
              Import {importPreview.filter((p) => p.valid).length} Valid Row(s)
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => handleCSVFile(e.target.files?.[0] ?? null)}
            className="input-field"
          />
          {importPreview.length > 0 && (
            <div className="border border-ivory-300 dark:border-charcoal-700 rounded-lg overflow-hidden max-h-64 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-ivory-200 dark:bg-charcoal-800">
                  <tr>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Contact</th>
                    <th className="px-3 py-2">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ivory-200 dark:divide-charcoal-800">
                  {importPreview.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-1.5">{row.name}</td>
                      <td className="px-3 py-1.5">{row.contact}</td>
                      <td className="px-3 py-1.5">
                        {row.valid ? (
                          <span className="text-emerald-600 font-medium">Ready</span>
                        ) : (
                          <span className="text-red-600">{row.error}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>

      {/* Detail Drawer */}
      <Drawer
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.name ?? ''}
        subtitle={viewing ? `${viewing.refId} • ${branchMap.get(viewing.branchId) ?? ''}` : ''}
        footer={
          viewing ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setViewing(null);
                navigate(`/appointments?customerId=${viewing.id}&new=1`);
              }}
            >
              <CalendarPlus className="h-4 w-4" />
              Book Appointment
            </button>
          ) : undefined
        }
      >
        {viewing && (() => {
          const custAppts = appointments.filter((a) => a.customerId === viewing.id);
          const custMemberships = memberships.filter((m) => m.customerId === viewing.id);
          const custInvoices = invoices.filter((i) => i.customerId === viewing.id && i.status !== 'Voided');
          const totalSpend = custInvoices.reduce((s, i) => s + i.totalPayable, 0);

          return (
            <div className="space-y-4 text-xs">
              <div className="flex items-center gap-2">
                <StatusBadge status={viewing.status} />
                {viewing.loyaltyFlag && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-medium">
                    <Star className="h-3 w-3 fill-amber-400" /> {viewing.loyaltyPoints} Loyalty Pts
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-ivory-100 dark:bg-charcoal-800/60">
                <div>
                  <div className="text-[10px] uppercase text-charcoal-500">Contact</div>
                  <div className="font-medium mt-0.5">{viewing.contact}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-charcoal-500">Preferred Stylist</div>
                  <div className="font-medium mt-0.5">{viewing.preferredStylistId ? staffMap.get(viewing.preferredStylistId) ?? '—' : '—'}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-charcoal-500">Lifetime Spend</div>
                  <div className="font-semibold text-rose-700 dark:text-rose-300 mt-0.5">{formatINR(totalSpend)}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-charcoal-500">Total Visits</div>
                  <div className="font-medium mt-0.5">{custAppts.length}</div>
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-charcoal-900 dark:text-ivory-100 mb-1">Preferences & Notes</h3>
                <p className="text-charcoal-600 dark:text-charcoal-300">{viewing.preferences || 'No preferences recorded.'}</p>
                {viewing.allergiesNote && (
                  <p className="mt-1.5 p-2 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200">
                    Note: {viewing.allergiesNote}
                  </p>
                )}
              </div>

              <div>
                <h3 className="font-semibold mb-2">Active Memberships ({custMemberships.length})</h3>
                {custMemberships.length === 0 ? (
                  <p className="text-charcoal-500">No prepaid memberships linked.</p>
                ) : (
                  <div className="space-y-2">
                    {custMemberships.map((m) => (
                      <div key={m.id} className="p-2.5 rounded-lg border border-ivory-300 dark:border-charcoal-700 flex justify-between items-center">
                        <div>
                          <div className="font-medium">{m.packageName}</div>
                          <div className="text-[11px] text-charcoal-500">{m.refId} • Exp {formatDate(m.expiryDate, settings.dateFormat)}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold text-rose-700 dark:text-rose-300">{m.remainingVisits}/{m.totalVisits} left</div>
                          <StatusBadge status={m.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="font-semibold mb-2">Appointment History ({custAppts.length})</h3>
                {custAppts.length === 0 ? (
                  <p className="text-charcoal-500">No visits yet.</p>
                ) : (
                  <div className="space-y-2">
                    {custAppts.slice(0, 6).map((a) => (
                      <div key={a.id} className="p-2.5 rounded-lg border border-ivory-300 dark:border-charcoal-700 flex justify-between items-center">
                        <div>
                          <div className="font-medium">{a.serviceSnapshotName}</div>
                          <div className="text-[11px] text-charcoal-500">
                            {a.refId} • {formatDate(a.startTime, settings.dateFormat)} • {staffMap.get(a.stylistId) ?? '—'}
                          </div>
                        </div>
                        <StatusBadge status={a.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </Drawer>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (archiveTarget) {
            archiveCustomer(archiveTarget.id);
            pushToast({ title: 'Customer archived', message: `${archiveTarget.name} moved to archive.`, variant: 'info' });
          }
        }}
        title="Archive Customer"
        message={`Archive ${archiveTarget?.name ?? ''}? Historical appointments and invoices will be preserved, and you can restore this profile anytime.`}
        confirmLabel="Archive"
      />
    </div>
  );
}
