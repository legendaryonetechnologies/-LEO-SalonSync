import { useState } from 'react';
import { Save, Download, Upload, RotateCcw, Plus, ShieldCheck, Calendar } from 'lucide-react';
import { useSalonStore } from '../store/useSalonStore';
import { hasPermission, ROLE_LIST } from '../lib/permissions';
import { downloadTextFile, formatDateTime } from '../lib/utils';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

export function SettingsPage() {
  const currentRole = useSalonStore((s) => s.currentRole);
  const settings = useSalonStore((s) => s.settings);
  const branches = useSalonStore((s) => s.branches);
  const chairs = useSalonStore((s) => s.chairs);
  const activityLog = useSalonStore((s) => s.activityLog);

  const updateSettings = useSalonStore((s) => s.updateSettings);
  const addBranch = useSalonStore((s) => s.addBranch);
  const addChair = useSalonStore((s) => s.addChair);
  const toggleHoliday = useSalonStore((s) => s.toggleHoliday);
  const exportSnapshotJSON = useSalonStore((s) => s.exportSnapshotJSON);
  const restoreSnapshotJSON = useSalonStore((s) => s.restoreSnapshotJSON);
  const resetDemoData = useSalonStore((s) => s.resetDemoData);
  const pushToast = useSalonStore((s) => s.pushToast);

  const [tab, setTab] = useState<'profile' | 'branches' | 'roles' | 'data'>('profile');
  const [form, setForm] = useState({ ...settings });
  const [newHoliday, setNewHoliday] = useState('');
  const [resetOpen, setResetOpen] = useState(false);

  const [branchForm, setBranchForm] = useState({ code: '', name: '', city: '', address: '', phone: '' });
  const [chairForm, setChairForm] = useState({ code: '', name: '', branchId: branches[0]?.id ?? '', zone: 'Hair Studio' as const });

  if (!hasPermission(currentRole, 'settings', 'view')) {
    return (
      <div className="card-surface p-8 text-center">
        <h2 className="text-base font-semibold">Settings Access Restricted (Demo Role)</h2>
        <p className="text-xs text-charcoal-500 mt-1">Switch to <strong>Salon Owner</strong> in the header to edit business configuration, backups, and reset demo data.</p>
      </div>
    );
  }

  const handleSaveProfile = () => {
    updateSettings({
      businessName: form.businessName,
      phone: form.phone,
      email: form.email,
      gstNumber: form.gstNumber,
      address: form.address,
      city: form.city,
      state: form.state,
      dateFormat: form.dateFormat,
      defaultTaxRate: Number(form.defaultTaxRate) || 0,
      defaultCommissionRate: Number(form.defaultCommissionRate) || 0,
      loyaltyPointsPer100: Number(form.loyaltyPointsPer100) || 0,
      lowStockAlertEnabled: form.lowStockAlertEnabled,
      language: form.language,
      refFormats: form.refFormats,
    });
    pushToast({ title: 'Settings saved', message: 'Changes applied to receipts, forms, and formatting.', variant: 'success' });
  };

  const handleBackupDownload = () => {
    const snap = exportSnapshotJSON();
    downloadTextFile(`leo-salonsync-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(snap, null, 2), 'application/json');
    pushToast({ title: 'Backup downloaded', message: 'Full JSON snapshot saved locally.', variant: 'success' });
  };

  const handleRestoreFile = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? ''));
        const res = restoreSnapshotJSON(parsed);
        if (res.ok) {
          pushToast({ title: 'Backup restored', message: 'Workspace reloaded from JSON snapshot.', variant: 'success' });
        } else {
          pushToast({ title: 'Restore failed', message: res.error, variant: 'error' });
        }
      } catch {
        pushToast({ title: 'Invalid JSON file', message: 'Could not parse backup file.', variant: 'error' });
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl text-charcoal-900 dark:text-ivory-50">Settings</h1>
        <p className="text-xs text-charcoal-500 dark:text-charcoal-400">
          Business profile, branches, simulated role permissions, holidays, backups, and demo data reset.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-ivory-300 dark:border-charcoal-800 pb-2">
        {(
          [
            ['profile', 'Business & Policies'],
            ['branches', 'Branches & Chairs'],
            ['roles', 'Roles Matrix (Demo)'],
            ['data', 'Backup, Logs & Reset'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
              tab === key
                ? 'bg-rose-600 text-white'
                : 'bg-ivory-50 dark:bg-charcoal-900 border border-ivory-300 dark:border-charcoal-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="card-surface p-5 lg:col-span-2 space-y-4">
            <h2 className="text-sm font-semibold">Business Profile & Print Header</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label-text">Studio Name</label>
                <input type="text" value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="label-text">GSTIN (Demo Label)</label>
                <input type="text" value={form.gstNumber} onChange={(e) => setForm({ ...form, gstNumber: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="label-text">Phone</label>
                <input type="text" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="label-text">Email</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-field" />
              </div>
              <div className="sm:col-span-2">
                <label className="label-text">Street Address</label>
                <input type="text" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="label-text">City</label>
                <input type="text" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="label-text">State</label>
                <input type="text" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="input-field" />
              </div>
            </div>

            <h2 className="text-sm font-semibold pt-2 border-t border-ivory-200 dark:border-charcoal-800">Rates, Formatting & Policies</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="label-text">Default Tax % (Demo)</label>
                <input type="number" min={0} max={28} value={form.defaultTaxRate} onChange={(e) => setForm({ ...form, defaultTaxRate: Number(e.target.value) })} className="input-field" />
              </div>
              <div>
                <label className="label-text">Default Commission %</label>
                <input type="number" min={0} max={80} value={form.defaultCommissionRate} onChange={(e) => setForm({ ...form, defaultCommissionRate: Number(e.target.value) })} className="input-field" />
              </div>
              <div>
                <label className="label-text">Loyalty Pts / ₹100</label>
                <input type="number" min={0} value={form.loyaltyPointsPer100} onChange={(e) => setForm({ ...form, loyaltyPointsPer100: Number(e.target.value) })} className="input-field" />
              </div>
              <div>
                <label className="label-text">Date Display Format</label>
                <select value={form.dateFormat} onChange={(e) => setForm({ ...form, dateFormat: e.target.value as typeof form.dateFormat })} className="input-field">
                  <option value="DD MMM YYYY">25 Dec 2026</option>
                  <option value="DD/MM/YYYY">25/12/2026</option>
                  <option value="YYYY-MM-DD">2026-12-25</option>
                </select>
              </div>
              <div>
                <label className="label-text">Theme</label>
                <select
                  value={settings.theme}
                  onChange={(e) => updateSettings({ theme: e.target.value as 'light' | 'dark' })}
                  className="input-field"
                >
                  <option value="light">Light (Ivory & Rose)</option>
                  <option value="dark">Dark (Charcoal & Rose)</option>
                </select>
              </div>
              <div>
                <label className="label-text">Locale Preference</label>
                <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value as 'en-IN' | 'ta-IN' })} className="input-field">
                  <option value="en-IN">English (India)</option>
                  <option value="ta-IN">Tamil (Display Preference)</option>
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.lowStockAlertEnabled}
                onChange={(e) => setForm({ ...form, lowStockAlertEnabled: e.target.checked })}
                className="rounded border-ivory-400 text-rose-600 focus:ring-rose-500"
              />
              Generate low-stock notifications automatically on stock deductions
            </label>

            <div className="pt-2">
              <button type="button" onClick={handleSaveProfile} className="btn-primary">
                <Save className="h-4 w-4" /> Save Settings
              </button>
            </div>
          </div>

          <div className="card-surface p-5 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-rose-600" /> Salon Holidays
            </h2>
            <div className="flex gap-2">
              <input type="date" value={newHoliday} onChange={(e) => setNewHoliday(e.target.value)} className="input-field" />
              <button
                type="button"
                onClick={() => {
                  if (!newHoliday) return;
                  toggleHoliday(newHoliday);
                  setNewHoliday('');
                }}
                className="btn-secondary"
              >
                Add
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {settings.holidays.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggleHoliday(d)}
                  title="Click to remove"
                  className="px-2 py-1 rounded-full bg-ivory-200 dark:bg-charcoal-800 text-[11px] hover:bg-red-100 hover:text-red-700"
                >
                  {d} ×
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'branches' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card-surface p-4 space-y-3">
            <h2 className="text-sm font-semibold">Branches ({branches.length})</h2>
            <div className="space-y-2">
              {branches.map((b) => (
                <div key={b.id} className="p-3 rounded-lg border border-ivory-300 dark:border-charcoal-700 text-xs">
                  <div className="font-semibold">{b.name} ({b.code})</div>
                  <div className="text-charcoal-500">{b.address} • {b.phone}</div>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-ivory-200 dark:border-charcoal-800 grid grid-cols-2 gap-2">
              <input placeholder="Code (e.g. MAD)" value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })} className="input-field" />
              <input placeholder="City" value={branchForm.city} onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })} className="input-field" />
              <input placeholder="Branch Name" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} className="input-field col-span-2" />
              <button
                type="button"
                onClick={() => {
                  if (!branchForm.name || !branchForm.code) return;
                  addBranch({
                    ...branchForm,
                    address: branchForm.address || `${branchForm.city}, Tamil Nadu`,
                    phone: branchForm.phone || '+91 44 0000 0000',
                    openTime: '09:30',
                    closeTime: '21:00',
                    active: true,
                  });
                  setBranchForm({ code: '', name: '', city: '', address: '', phone: '' });
                  pushToast({ title: 'Branch added', variant: 'success' });
                }}
                className="btn-primary col-span-2"
              >
                <Plus className="h-4 w-4" /> Add Branch
              </button>
            </div>
          </div>

          <div className="card-surface p-4 space-y-3">
            <h2 className="text-sm font-semibold">Chairs & Suites ({chairs.length})</h2>
            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              {chairs.map((c) => (
                <div key={c.id} className="p-2.5 rounded-lg border border-ivory-300 dark:border-charcoal-700 text-xs flex justify-between">
                  <span className="font-medium">{c.name} ({c.code})</span>
                  <span className="text-charcoal-500">{c.zone}</span>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-ivory-200 dark:border-charcoal-800 grid grid-cols-2 gap-2">
              <input placeholder="Code (e.g. C-07)" value={chairForm.code} onChange={(e) => setChairForm({ ...chairForm, code: e.target.value })} className="input-field" />
              <input placeholder="Chair Name" value={chairForm.name} onChange={(e) => setChairForm({ ...chairForm, name: e.target.value })} className="input-field" />
              <select value={chairForm.branchId} onChange={(e) => setChairForm({ ...chairForm, branchId: e.target.value })} className="input-field">
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!chairForm.code || !chairForm.name) return;
                  addChair({ ...chairForm, active: true });
                  setChairForm({ ...chairForm, code: '', name: '' });
                  pushToast({ title: 'Chair added', variant: 'success' });
                }}
                className="btn-primary"
              >
                <Plus className="h-4 w-4" /> Add Chair
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'roles' && (
        <div className="card-surface p-4 space-y-3 overflow-x-auto">
          <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              <strong>Frontend Demo Permissions Only:</strong> Role visibility and action locks are simulated client-side for demonstration and are not production security controls.
            </span>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-ivory-200/70 dark:bg-charcoal-800/70 text-[10px] uppercase">
              <tr>
                <th className="px-3 py-2">Role</th>
                <th className="px-3 py-2">Customers</th>
                <th className="px-3 py-2">Appointments</th>
                <th className="px-3 py-2">Staff</th>
                <th className="px-3 py-2">Stock</th>
                <th className="px-3 py-2">Billing</th>
                <th className="px-3 py-2">Reports</th>
                <th className="px-3 py-2">Settings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-200 dark:divide-charcoal-800">
              {ROLE_LIST.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2.5 font-semibold whitespace-nowrap">{r.label}<div className="text-[10px] font-normal text-charcoal-500">{r.actorName}</div></td>
                  {(['customers', 'appointments', 'staff', 'stock', 'billing', 'reports', 'settings'] as const).map((m) => (
                    <td key={m} className="px-3 py-2.5 text-[11px] text-charcoal-600 dark:text-charcoal-300">
                      {r.permissions[m].length > 0 ? r.permissions[m].join(', ') : '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card-surface p-5 space-y-4">
            <h2 className="text-sm font-semibold">JSON Backup, Restore & Reset</h2>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleBackupDownload} className="btn-secondary">
                <Download className="h-4 w-4" /> Download JSON Backup
              </button>
              <label className="btn-secondary cursor-pointer">
                <Upload className="h-4 w-4" /> Restore Backup JSON
                <input type="file" accept="application/json,.json" className="hidden" onChange={(e) => handleRestoreFile(e.target.files?.[0] ?? null)} />
              </label>
            </div>
            <div className="pt-3 border-t border-ivory-200 dark:border-charcoal-800">
              <p className="text-xs text-charcoal-500 mb-2">
                Reset restores the initial fictional Tamil Nadu salon seed data and clears any custom entries.
              </p>
              <button type="button" onClick={() => setResetOpen(true)} className="btn-danger">
                <RotateCcw className="h-4 w-4" /> Reset Demo Data
              </button>
            </div>
          </div>

          <div className="card-surface p-5 space-y-3">
            <h2 className="text-sm font-semibold">Activity Log ({activityLog.length})</h2>
            <div className="max-h-72 overflow-y-auto divide-y divide-ivory-200 dark:divide-charcoal-800 text-xs">
              {activityLog.slice(0, 30).map((a) => (
                <div key={a.id} className="py-2">
                  <div className="flex justify-between">
                    <span className="font-semibold">{a.action} • {a.entityRef}</span>
                    <span className="text-[10px] text-charcoal-400">{a.actorName}</span>
                  </div>
                  <div className="text-[11px] text-charcoal-600 dark:text-charcoal-300">{a.description}</div>
                  <div className="text-[10px] text-charcoal-400">{formatDateTime(a.timestamp, settings.dateFormat)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={() => {
          resetDemoData();
          pushToast({ title: 'Demo data reset', message: 'Fresh seed dataset restored.', variant: 'info' });
        }}
        title="Reset Demo Data"
        message="This will permanently clear all local edits and restore the original LEO SalonSync demo records. Continue?"
        confirmLabel="Reset Everything"
      />
    </div>
  );
}
