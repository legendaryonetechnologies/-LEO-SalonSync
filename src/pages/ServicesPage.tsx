import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Clock, Scissors, LayoutGrid, List, Pencil, Archive, RotateCcw, Copy } from 'lucide-react';
import { useSalonStore } from '../store/useSalonStore';
import { hasPermission } from '../lib/permissions';
import { serviceSchema } from '../lib/validation';
import { formatDate, formatINR } from '../lib/utils';
import type { ServiceCategory, ServiceItem } from '../types/models';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ExportMenu } from '../components/ui/ExportMenu';

const CATEGORIES: ServiceCategory[] = [
  'Haircut & Styling',
  'Hair Color',
  'Hair Treatment',
  'Facial & Skin',
  'Bridal & Makeup',
  'Manicure & Pedicure',
  'Spa & Wellness',
  'Package',
];

const SKILL_OPTIONS = [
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

export function ServicesPage() {
  const [searchParams] = useSearchParams();
  const currentRole = useSalonStore((s) => s.currentRole);
  const services = useSalonStore((s) => s.services);
  const settings = useSalonStore((s) => s.settings);
  const addService = useSalonStore((s) => s.addService);
  const updateService = useSalonStore((s) => s.updateService);
  const archiveService = useSalonStore((s) => s.archiveService);
  const restoreService = useSalonStore((s) => s.restoreService);
  const pushToast = useSalonStore((s) => s.pushToast);

  const canCreate = hasPermission(currentRole, 'services', 'create');
  const canEdit = hasPermission(currentRole, 'services', 'edit');
  const canArchive = hasPermission(currentRole, 'services', 'archive');
  const canExport = hasPermission(currentRole, 'services', 'export');

  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'service' | 'package' | 'archived'>('all');
  const [viewMode, setViewMode] = useState<'menu' | 'table'>('menu');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceItem | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ServiceItem | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({
    name: '',
    category: 'Haircut & Styling' as ServiceCategory,
    description: '',
    durationMinutes: 45,
    price: 950,
    isPackage: false,
    packageVisits: 4,
    packageValidityDays: 180,
    requiredSkills: [] as string[],
    active: true,
    status: 'Active' as ServiceItem['status'],
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((s) => {
      if (typeFilter === 'archived') {
        if (s.status !== 'Archived') return false;
      } else {
        if (s.status === 'Archived') return false;
        if (typeFilter === 'service' && s.isPackage) return false;
        if (typeFilter === 'package' && !s.isPackage) return false;
      }
      if (categoryFilter !== 'all' && s.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.refId.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.requiredSkills.some((sk) => sk.toLowerCase().includes(q))
      );
    });
  }, [services, query, categoryFilter, typeFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      category: 'Haircut & Styling',
      description: '',
      durationMinutes: 45,
      price: 950,
      isPackage: false,
      packageVisits: 5,
      packageValidityDays: 180,
      requiredSkills: ['Precision Haircut'],
      active: true,
      status: 'Active',
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const openEdit = (s: ServiceItem) => {
    setEditing(s);
    setForm({
      name: s.name,
      category: s.category,
      description: s.description,
      durationMinutes: s.durationMinutes,
      price: s.price,
      isPackage: s.isPackage,
      packageVisits: s.packageVisits ?? 4,
      packageValidityDays: s.packageValidityDays ?? 180,
      requiredSkills: [...s.requiredSkills],
      active: s.active,
      status: s.status,
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const duplicateService = (s: ServiceItem) => {
    const res = addService({
      name: `${s.name} (Copy)`,
      category: s.category,
      description: s.description,
      durationMinutes: s.durationMinutes,
      price: s.price,
      isPackage: s.isPackage,
      packageVisits: s.packageVisits,
      packageValidityDays: s.packageValidityDays,
      requiredSkills: [...s.requiredSkills],
      active: true,
      status: 'Active',
    });
    if (res.ok) {
      pushToast({ title: 'Service duplicated', message: res.refId, variant: 'success' });
    }
  };

  const toggleSkill = (skill: string) => {
    setForm((prev) => ({
      ...prev,
      requiredSkills: prev.requiredSkills.includes(skill)
        ? prev.requiredSkills.filter((k) => k !== skill)
        : [...prev.requiredSkills, skill],
    }));
  };

  const handleSave = () => {
    const payload = {
      ...form,
      durationMinutes: Number(form.durationMinutes),
      price: Number(form.price),
      packageVisits: form.isPackage ? Number(form.packageVisits) : undefined,
      packageValidityDays: form.isPackage ? Number(form.packageValidityDays) : undefined,
      category: form.isPackage ? 'Package' : form.category,
    };
    const parsed = serviceSchema.safeParse(payload);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        errs[String(i.path[0] ?? 'general')] = i.message;
      });
      setFormErrors(errs);
      return;
    }

    const res = editing ? updateService(editing.id, parsed.data) : addService(parsed.data);
    if (!res.ok) {
      setFormErrors({ general: res.error ?? 'Could not save service.' });
      return;
    }
    pushToast({ title: editing ? 'Service updated' : 'Service added', message: parsed.data.name, variant: 'success' });
    setModalOpen(false);
  };

  const exportHeaders = ['Ref ID', 'Service / Package', 'Category', 'Duration (min)', 'Price (INR)', 'Required Skills', 'Package Visits', 'Status', 'Updated'];
  const exportRows = filtered.map((s) => [
    s.refId,
    s.name,
    s.category,
    s.durationMinutes,
    s.price,
    s.requiredSkills.join('; '),
    s.isPackage ? `${s.packageVisits} visits / ${s.packageValidityDays}d` : '—',
    s.status,
    formatDate(s.updatedAt, settings.dateFormat),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-charcoal-900 dark:text-ivory-50">Service Menu & Packages</h1>
          <p className="text-xs text-charcoal-500 dark:text-charcoal-400">
            Configure treatments, duration-based scheduling, staff skill mapping, and prepaid packages.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {canExport && (
            <ExportMenu
              filename="leo-salonsync-services"
              title="Service Menu & Packages"
              headers={exportHeaders}
              rows={exportRows}
              onPrint={() => window.print()}
            />
          )}
          {canCreate && (
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4" />
              Add Service / Package
            </button>
          )}
        </div>
      </div>

      {/* Filters & View Toggle */}
      <div className="card-surface p-3 flex flex-col md:flex-row gap-2.5 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-charcoal-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search service, ref ID, or skill..."
            className="input-field pl-9"
          />
        </div>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="input-field md:w-44">
          <option value="all">All Categories</option>
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)} className="input-field md:w-36">
          <option value="all">Active Menu</option>
          <option value="service">Services Only</option>
          <option value="package">Packages Only</option>
          <option value="archived">Archived</option>
        </select>
        <div className="inline-flex rounded-lg border border-ivory-300 dark:border-charcoal-700 p-0.5 bg-ivory-100 dark:bg-charcoal-950 shrink-0 self-start">
          <button
            type="button"
            onClick={() => setViewMode('menu')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 ${
              viewMode === 'menu' ? 'bg-white dark:bg-charcoal-800 text-rose-700 dark:text-rose-300 shadow-sm' : 'text-charcoal-500'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> Menu
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 ${
              viewMode === 'table' ? 'bg-white dark:bg-charcoal-800 text-rose-700 dark:text-rose-300 shadow-sm' : 'text-charcoal-500'
            }`}
          >
            <List className="h-3.5 w-3.5" /> Table
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card-surface">
          <EmptyState
            icon={Scissors}
            title="No services or packages found"
            description="Adjust your filters or add a new item to the salon menu."
          />
        </div>
      ) : viewMode === 'menu' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((s) => (
            <div
              key={s.id}
              className="card-surface p-4 flex flex-col justify-between hover:border-rose-300 dark:hover:border-rose-800 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-mono font-medium text-rose-700 dark:text-rose-300 uppercase">
                      {s.refId} • {s.isPackage ? 'Prepaid Package' : s.category}
                    </span>
                    <h3 className="text-sm font-semibold text-charcoal-900 dark:text-ivory-50 mt-0.5">{s.name}</h3>
                  </div>
                  <StatusBadge status={s.status} />
                </div>
                <p className="text-xs text-charcoal-600 dark:text-charcoal-300 mt-2 line-clamp-2">{s.description || 'Salon service item.'}</p>

                <div className="flex flex-wrap gap-1 mt-3">
                  {s.requiredSkills.map((sk) => (
                    <span key={sk} className="px-2 py-0.5 rounded bg-ivory-200/80 dark:bg-charcoal-800 text-[10px] text-charcoal-700 dark:text-ivory-200">
                      {sk}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-ivory-200 dark:border-charcoal-800 flex items-center justify-between gap-2">
                <div>
                  <div className="text-base font-bold text-charcoal-900 dark:text-ivory-50">{formatINR(s.price)}</div>
                  <div className="flex items-center gap-2 text-[11px] text-charcoal-500">
                    <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {s.durationMinutes} min</span>
                    {s.isPackage && <span className="text-rose-700 dark:text-rose-300 font-medium">{s.packageVisits} visits</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1 no-print">
                  {canCreate && (
                    <button type="button" onClick={() => duplicateService(s)} title="Duplicate" className="p-1.5 rounded hover:bg-ivory-200 dark:hover:bg-charcoal-800">
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {canEdit && (
                    <button type="button" onClick={() => openEdit(s)} title="Edit" className="p-1.5 rounded hover:bg-ivory-200 dark:hover:bg-charcoal-800">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {canArchive && s.status !== 'Archived' && (
                    <button type="button" onClick={() => setArchiveTarget(s)} title="Archive" className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600">
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {canArchive && s.status === 'Archived' && (
                    <button
                      type="button"
                      onClick={() => {
                        restoreService(s.id);
                        pushToast({ title: 'Service restored', message: s.name, variant: 'success' });
                      }}
                      title="Restore"
                      className="p-1.5 rounded hover:bg-emerald-50 text-emerald-600"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-ivory-200/70 dark:bg-charcoal-800/70 text-charcoal-600 dark:text-charcoal-300 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3 font-semibold">Ref ID</th>
                <th className="px-4 py-3 font-semibold">Service / Package</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Duration</th>
                <th className="px-4 py-3 font-semibold">Price</th>
                <th className="px-4 py-3 font-semibold">Staff Skills</th>
                <th className="px-4 py-3 font-semibold">Package Visits</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right no-print">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-200 dark:divide-charcoal-800">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-rose-50/40 dark:hover:bg-charcoal-800/40">
                  <td className="px-4 py-3 font-mono text-rose-700 dark:text-rose-300 whitespace-nowrap">{s.refId}</td>
                  <td className="px-4 py-3 font-semibold whitespace-nowrap">{s.name}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{s.category}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{s.durationMinutes} min</td>
                  <td className="px-4 py-3 font-semibold whitespace-nowrap">{formatINR(s.price)}</td>
                  <td className="px-4 py-3 max-w-[180px] truncate">{s.requiredSkills.join(', ') || '—'}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{s.isPackage ? `${s.packageVisits} visits (${s.packageValidityDays}d)` : '—'}</td>
                  <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={s.status} /></td>
                  <td className="px-4 py-3 text-right whitespace-nowrap no-print">
                    {canEdit && (
                      <button type="button" onClick={() => openEdit(s)} className="p-1.5 rounded hover:bg-ivory-200 dark:hover:bg-charcoal-700">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {canArchive && s.status !== 'Archived' && (
                      <button type="button" onClick={() => setArchiveTarget(s)} className="p-1.5 rounded hover:bg-red-50 text-red-600">
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit — ${editing.refId}` : 'Add Service or Package'}
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="button" onClick={handleSave} className="btn-primary">{editing ? 'Save Changes' : 'Create'}</button>
          </>
        }
      >
        <div className="space-y-3">
          {formErrors.general && <p className="text-xs text-red-600">{formErrors.general}</p>}
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={form.isPackage}
              onChange={(e) => setForm({ ...form, isPackage: e.target.checked })}
              className="rounded border-ivory-400 text-rose-600 focus:ring-rose-500"
            />
            This is a Prepaid Membership Package
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="label-text">Service / Package Name *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input-field"
              />
              {formErrors.name && <p className="text-[11px] text-red-600 mt-0.5">{formErrors.name}</p>}
            </div>
            {!form.isPackage && (
              <div>
                <label className="label-text">Category</label>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ServiceCategory })} className="input-field">
                  {CATEGORIES.filter((c) => c !== 'Package').map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="label-text">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ServiceItem['status'] })} className="input-field">
                <option value="Active">Active</option>
                <option value="Seasonal">Seasonal</option>
              </select>
            </div>
            <div>
              <label className="label-text">Duration (minutes) *</label>
              <input
                type="number"
                min={10}
                max={480}
                value={form.durationMinutes}
                onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })}
                className="input-field"
              />
              {formErrors.durationMinutes && <p className="text-[11px] text-red-600 mt-0.5">{formErrors.durationMinutes}</p>}
            </div>
            <div>
              <label className="label-text">Price (INR ₹) *</label>
              <input
                type="number"
                min={0}
                value={form.price}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                className="input-field"
              />
              {formErrors.price && <p className="text-[11px] text-red-600 mt-0.5">{formErrors.price}</p>}
            </div>
            {form.isPackage && (
              <>
                <div>
                  <label className="label-text">Package Visits</label>
                  <input
                    type="number"
                    min={1}
                    value={form.packageVisits}
                    onChange={(e) => setForm({ ...form, packageVisits: Number(e.target.value) })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="label-text">Validity (days)</label>
                  <input
                    type="number"
                    min={7}
                    value={form.packageValidityDays}
                    onChange={(e) => setForm({ ...form, packageValidityDays: Number(e.target.value) })}
                    className="input-field"
                  />
                </div>
              </>
            )}
          </div>
          <div>
            <label className="label-text">Description</label>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="input-field" />
          </div>
          <div>
            <label className="label-text mb-1.5">Required Staff Skills</label>
            <div className="flex flex-wrap gap-1.5">
              {SKILL_OPTIONS.map((sk) => {
                const selected = form.requiredSkills.includes(sk);
                return (
                  <button
                    key={sk}
                    type="button"
                    onClick={() => toggleSkill(sk)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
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
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (archiveTarget) {
            archiveService(archiveTarget.id);
            pushToast({ title: 'Service archived', message: archiveTarget.name, variant: 'info' });
          }
        }}
        title="Archive Service"
        message={`Archive "${archiveTarget?.name ?? ''}"? Past appointments preserve their price snapshots.`}
        confirmLabel="Archive"
      />
    </div>
  );
}
