import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, ArrowDownUp, Pencil, Archive, RotateCcw, Package } from 'lucide-react';
import { useSalonStore } from '../store/useSalonStore';
import { hasPermission } from '../lib/permissions';
import { stockSchema } from '../lib/validation';
import { formatDate, formatDateTime, formatINR } from '../lib/utils';
import type { StockCategory, StockItem, StockMovementType } from '../types/models';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ExportMenu } from '../components/ui/ExportMenu';

const CATEGORIES: StockCategory[] = [
  'Hair Care',
  'Hair Color',
  'Skin Care',
  'Styling Tools',
  'Nail Care',
  'Wellness & Oils',
  'Consumables',
];

export function StockPage() {
  const [searchParams] = useSearchParams();
  const currentRole = useSalonStore((s) => s.currentRole);
  const stock = useSalonStore((s) => s.stock);
  const stockMovements = useSalonStore((s) => s.stockMovements);
  const branches = useSalonStore((s) => s.branches);
  const settings = useSalonStore((s) => s.settings);
  const addStockItem = useSalonStore((s) => s.addStockItem);
  const updateStockItem = useSalonStore((s) => s.updateStockItem);
  const archiveStockItem = useSalonStore((s) => s.archiveStockItem);
  const restoreStockItem = useSalonStore((s) => s.restoreStockItem);
  const recordStockMovement = useSalonStore((s) => s.recordStockMovement);
  const pushToast = useSalonStore((s) => s.pushToast);

  const canCreate = hasPermission(currentRole, 'stock', 'create');
  const canEdit = hasPermission(currentRole, 'stock', 'edit');
  const canArchive = hasPermission(currentRole, 'stock', 'archive');
  const canExport = hasPermission(currentRole, 'stock', 'export');

  const [tab, setTab] = useState<'inventory' | 'ledger'>('inventory');
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StockItem | null>(null);
  const [moveTarget, setMoveTarget] = useState<StockItem | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<StockItem | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    sku: '',
    name: '',
    brand: '',
    category: 'Hair Care' as StockCategory,
    unit: 'Bottle' as StockItem['unit'],
    expiryDate: '',
    onHand: 10,
    reorderLevel: 5,
    purchasePrice: 500,
    sellingPrice: 850,
    branchId: settings.selectedBranchId !== 'all' ? settings.selectedBranchId : branches[0]?.id ?? '',
  });

  const [moveForm, setMoveForm] = useState({
    type: 'Receipt' as StockMovementType,
    quantity: 5,
    reason: '',
  });

  const stockMap = useMemo(() => new Map(stock.map((s) => [s.id, s])), [stock]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stock.filter((item) => {
      if (settings.selectedBranchId !== 'all' && item.branchId !== settings.selectedBranchId) return false;
      if (statusFilter === 'all' && item.status === 'Archived') return false;
      if (statusFilter === 'alerts') {
        if (!['Low Stock', 'Out of Stock', 'Expiring Soon'].includes(item.status)) return false;
      } else if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.sku.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q) ||
        item.refId.toLowerCase().includes(q)
      );
    });
  }, [stock, query, statusFilter, settings.selectedBranchId]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      sku: '',
      name: '',
      brand: '',
      category: 'Hair Care',
      unit: 'Bottle',
      expiryDate: '',
      onHand: 10,
      reorderLevel: 5,
      purchasePrice: 500,
      sellingPrice: 850,
      branchId: settings.selectedBranchId !== 'all' ? settings.selectedBranchId : branches[0]?.id ?? '',
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const openEdit = (item: StockItem) => {
    setEditing(item);
    setForm({
      sku: item.sku,
      name: item.name,
      brand: item.brand,
      category: item.category,
      unit: item.unit,
      expiryDate: item.expiryDate ?? '',
      onHand: item.onHand,
      reorderLevel: item.reorderLevel,
      purchasePrice: item.purchasePrice,
      sellingPrice: item.sellingPrice,
      branchId: item.branchId,
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const handleSave = () => {
    const parsed = stockSchema.safeParse({
      ...form,
      onHand: Number(form.onHand),
      reorderLevel: Number(form.reorderLevel),
      purchasePrice: Number(form.purchasePrice),
      sellingPrice: Number(form.sellingPrice),
      expiryDate: form.expiryDate || undefined,
    });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        errs[String(i.path[0] ?? 'general')] = i.message;
      });
      setFormErrors(errs);
      return;
    }
    const res = editing ? updateStockItem(editing.id, parsed.data) : addStockItem(parsed.data);
    if (!res.ok) {
      setFormErrors({ general: res.error ?? 'Failed to save SKU.' });
      return;
    }
    pushToast({ title: editing ? 'SKU updated' : 'SKU added', message: parsed.data.sku, variant: 'success' });
    setModalOpen(false);
  };

  const handleMovementSubmit = () => {
    if (!moveTarget) return;
    const res = recordStockMovement({
      stockItemId: moveTarget.id,
      type: moveForm.type,
      quantity: Number(moveForm.quantity),
      reason: moveForm.reason,
    });
    if (!res.ok) {
      pushToast({ title: 'Movement blocked', message: res.error, variant: 'error' });
      return;
    }
    pushToast({ title: `${moveForm.type} logged`, message: `${moveTarget.sku} • ${res.refId}`, variant: 'success' });
    setMoveTarget(null);
  };

  const exportHeaders = ['Ref ID', 'SKU', 'Product Name', 'Category', 'Unit', 'Expiry', 'On Hand', 'Purchase Price', 'Selling Price', 'Status'];
  const exportRows = filtered.map((i) => [
    i.refId,
    i.sku,
    i.name,
    i.category,
    i.unit,
    i.expiryDate ? formatDate(i.expiryDate, settings.dateFormat) : '—',
    i.onHand,
    i.purchasePrice,
    i.sellingPrice,
    i.status,
  ]);

  if (!hasPermission(currentRole, 'stock', 'view')) {
    return (
      <div className="card-surface p-8 text-center">
        <h2 className="text-base font-semibold">Access Restricted (Demo Role)</h2>
        <p className="text-xs text-charcoal-500 mt-1">Switch role to view Retail Stock.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-charcoal-900 dark:text-ivory-50">Retail Stock</h1>
          <p className="text-xs text-charcoal-500 dark:text-charcoal-400">
            Goods receipt, stock adjustments, expiry alerts, and append-only movement ledger.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {canExport && (
            <ExportMenu
              filename="leo-salonsync-retail-stock"
              title="Retail Stock Inventory"
              headers={exportHeaders}
              rows={exportRows}
              onPrint={() => window.print()}
            />
          )}
          {canCreate && (
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4" />
              Add SKU
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-ivory-300 dark:border-charcoal-800">
        <button
          type="button"
          onClick={() => setTab('inventory')}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
            tab === 'inventory'
              ? 'border-rose-600 text-rose-700 dark:text-rose-300'
              : 'border-transparent text-charcoal-500 hover:text-charcoal-800'
          }`}
        >
          Inventory SKUs ({filtered.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('ledger')}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
            tab === 'ledger'
              ? 'border-rose-600 text-rose-700 dark:text-rose-300'
              : 'border-transparent text-charcoal-500 hover:text-charcoal-800'
          }`}
        >
          Movement Ledger ({stockMovements.length})
        </button>
      </div>

      {tab === 'inventory' ? (
        <>
          <div className="card-surface p-3 flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-charcoal-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search SKU, product, or brand..."
                className="input-field pl-9"
              />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field sm:w-44">
              <option value="all">All Active Stock</option>
              <option value="alerts">Low / Out / Expiring</option>
              <option value="In Stock">In Stock</option>
              <option value="Low Stock">Low Stock</option>
              <option value="Out of Stock">Out of Stock</option>
              <option value="Expiring Soon">Expiring Soon</option>
              <option value="Archived">Archived</option>
            </select>
          </div>

          <div className="card-surface overflow-x-auto">
            {filtered.length === 0 ? (
              <EmptyState icon={Package} title="No stock items found" description="Try clearing filters or add a new retail SKU." />
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-ivory-200/70 dark:bg-charcoal-800/70 text-charcoal-600 dark:text-charcoal-300 uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Ref ID</th>
                    <th className="px-4 py-3 font-semibold">SKU / Product</th>
                    <th className="px-4 py-3 font-semibold">Category</th>
                    <th className="px-4 py-3 font-semibold">Unit</th>
                    <th className="px-4 py-3 font-semibold">Expiry</th>
                    <th className="px-4 py-3 font-semibold">On Hand</th>
                    <th className="px-4 py-3 font-semibold">Buy / Sell</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right no-print">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ivory-200 dark:divide-charcoal-800">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-rose-50/40 dark:hover:bg-charcoal-800/40">
                      <td className="px-4 py-3 font-mono text-rose-700 dark:text-rose-300 whitespace-nowrap">{item.refId}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-charcoal-900 dark:text-ivory-100">{item.name}</div>
                        <div className="text-[11px] text-charcoal-500 font-mono">{item.sku} • {item.brand}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{item.category}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{item.unit}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{item.expiryDate ? formatDate(item.expiryDate, settings.dateFormat) : '—'}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-bold">{item.onHand}</span>
                        <span className="text-[10px] text-charcoal-400"> / min {item.reorderLevel}</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div>{formatINR(item.purchasePrice)}</div>
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                          {item.sellingPrice > 0 ? `MRP ${formatINR(item.sellingPrice)}` : 'Backbar use'}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={item.status} /></td>
                      <td className="px-4 py-3 text-right whitespace-nowrap no-print">
                        <div className="inline-flex items-center gap-1">
                          {canEdit && item.status !== 'Archived' && (
                            <button
                              type="button"
                              onClick={() => {
                                setMoveTarget(item);
                                setMoveForm({ type: 'Receipt', quantity: 5, reason: '' });
                              }}
                              title="Log Stock Movement"
                              className="btn-secondary py-1 px-2 text-[11px]"
                            >
                              <ArrowDownUp className="h-3 w-3" /> Move
                            </button>
                          )}
                          {canEdit && (
                            <button type="button" onClick={() => openEdit(item)} className="p-1.5 rounded hover:bg-ivory-200 dark:hover:bg-charcoal-700">
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canArchive && item.status !== 'Archived' && (
                            <button type="button" onClick={() => setArchiveTarget(item)} className="p-1.5 rounded hover:bg-red-50 text-red-600">
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canArchive && item.status === 'Archived' && (
                            <button
                              type="button"
                              onClick={() => {
                                restoreStockItem(item.id);
                                pushToast({ title: 'SKU restored', message: item.sku, variant: 'success' });
                              }}
                              className="p-1.5 rounded hover:bg-emerald-50 text-emerald-600"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-ivory-200/70 dark:bg-charcoal-800/70 text-charcoal-600 dark:text-charcoal-300 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3 font-semibold">Ref ID</th>
                <th className="px-4 py-3 font-semibold">Date & Time</th>
                <th className="px-4 py-3 font-semibold">SKU / Product</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold">Delta</th>
                <th className="px-4 py-3 font-semibold">Balance</th>
                <th className="px-4 py-3 font-semibold">Reason / Ref</th>
                <th className="px-4 py-3 font-semibold">By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-200 dark:divide-charcoal-800">
              {stockMovements.map((m) => {
                const stk = stockMap.get(m.stockItemId);
                return (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 font-mono text-rose-700 dark:text-rose-300 whitespace-nowrap">{m.refId}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-charcoal-500">{formatDateTime(m.createdAt, settings.dateFormat)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="font-medium">{stk?.name ?? 'Item'}</div>
                      <div className="text-[10px] font-mono text-charcoal-400">{stk?.sku ?? ''}</div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap"><StatusBadge status={m.type} /></td>
                    <td className={`px-4 py-2.5 font-bold whitespace-nowrap ${m.quantityDelta > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="px-4 py-2.5 font-semibold whitespace-nowrap">{m.balanceAfter}</td>
                    <td className="px-4 py-2.5 max-w-[220px] truncate">{m.reason}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-charcoal-500">{m.actorName}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create/Edit SKU Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit SKU — ${editing.sku}` : 'Add Retail SKU'}
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="button" onClick={handleSave} className="btn-primary">{editing ? 'Save Changes' : 'Add SKU'}</button>
          </>
        }
      >
        <div className="space-y-3">
          {formErrors.general && <p className="text-xs text-red-600">{formErrors.general}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label-text">SKU Code *</label>
              <input type="text" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="input-field" placeholder="e.g., LOR-SHP-300" />
              {formErrors.sku && <p className="text-[11px] text-red-600 mt-0.5">{formErrors.sku}</p>}
            </div>
            <div>
              <label className="label-text">Brand *</label>
              <input type="text" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} className="input-field" />
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Product Name *</label>
              <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input-field" />
              {formErrors.name && <p className="text-[11px] text-red-600 mt-0.5">{formErrors.name}</p>}
            </div>
            <div>
              <label className="label-text">Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as StockCategory })} className="input-field">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="label-text">Unit</label>
              <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value as StockItem['unit'] })} className="input-field">
                {['Bottle', 'Tube', 'Box', 'Jar', 'Kit', 'Piece', 'Pack'].map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            <div>
              <label className="label-text">On Hand {editing ? '(use Move to adjust)' : '*'}</label>
              <input type="number" min={0} disabled={Boolean(editing)} value={form.onHand} onChange={(e) => setForm({ ...form, onHand: Number(e.target.value) })} className="input-field disabled:opacity-60" />
            </div>
            <div>
              <label className="label-text">Reorder Level</label>
              <input type="number" min={0} value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: Number(e.target.value) })} className="input-field" />
            </div>
            <div>
              <label className="label-text">Purchase Price (₹)</label>
              <input type="number" min={0} value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: Number(e.target.value) })} className="input-field" />
            </div>
            <div>
              <label className="label-text">Selling Price (₹)</label>
              <input type="number" min={0} value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: Number(e.target.value) })} className="input-field" />
            </div>
            <div>
              <label className="label-text">Expiry Date</label>
              <input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="label-text">Branch</label>
              <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className="input-field">
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
          </div>
        </div>
      </Modal>

      {/* Stock Movement Modal */}
      <Modal
        open={Boolean(moveTarget)}
        onClose={() => setMoveTarget(null)}
        title={`Stock Movement — ${moveTarget?.sku ?? ''}`}
        subtitle={moveTarget ? `${moveTarget.name} • Current balance: ${moveTarget.onHand} ${moveTarget.unit}(s)` : ''}
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setMoveTarget(null)} className="btn-secondary">Cancel</button>
            <button type="button" onClick={handleMovementSubmit} className="btn-primary">Record Movement</button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="label-text">Movement Type</label>
            <select value={moveForm.type} onChange={(e) => setMoveForm({ ...moveForm, type: e.target.value as StockMovementType })} className="input-field">
              <option value="Receipt">Goods Receipt (+)</option>
              <option value="Return">Customer / Supplier Return (+)</option>
              <option value="Adjustment">Positive Adjustment (+)</option>
              <option value="Salon Use">Salon Backbar Use (−)</option>
              <option value="Retail Sale">Retail Sale (−)</option>
              <option value="Damage">Damage / Expiry Write-off (−)</option>
            </select>
          </div>
          <div>
            <label className="label-text">Quantity *</label>
            <input type="number" min={1} value={moveForm.quantity} onChange={(e) => setMoveForm({ ...moveForm, quantity: Number(e.target.value) })} className="input-field" />
          </div>
          <div>
            <label className="label-text">Reason / Reference</label>
            <input type="text" value={moveForm.reason} onChange={(e) => setMoveForm({ ...moveForm, reason: e.target.value })} className="input-field" placeholder="e.g., PO-2026-114 or backbar refill" />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (archiveTarget) {
            archiveStockItem(archiveTarget.id);
            pushToast({ title: 'SKU archived', message: archiveTarget.sku, variant: 'info' });
          }
        }}
        title="Archive SKU"
        message={`Archive ${archiveTarget?.name ?? ''}? All movement ledger entries remain preserved.`}
        confirmLabel="Archive"
      />
    </div>
  );
}
