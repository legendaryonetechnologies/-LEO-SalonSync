import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  ReceiptIndianRupee,
  Printer,
  Trash2,
  CreditCard,
  Ban,
  Send,
  Ticket,
} from 'lucide-react';
import { useSalonStore } from '../store/useSalonStore';
import { hasPermission } from '../lib/permissions';
import { calculateInvoiceTotals, COMPANY_NAME, formatDate, formatDateTime, formatINR, PRODUCT_NAME } from '../lib/utils';
import type { Invoice, InvoiceLineKind, PaymentMethod } from '../types/models';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { ExportMenu } from '../components/ui/ExportMenu';
import { BrandLogo } from '../components/ui/BrandLogo';

interface DraftLine {
  kind: InvoiceLineKind;
  refEntityId: string;
  name: string;
  quantity: number;
  rate: number;
}

export function BillingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentRole = useSalonStore((s) => s.currentRole);
  const invoices = useSalonStore((s) => s.invoices);
  const memberships = useSalonStore((s) => s.memberships);
  const customers = useSalonStore((s) => s.customers);
  const appointments = useSalonStore((s) => s.appointments);
  const services = useSalonStore((s) => s.services);
  const stock = useSalonStore((s) => s.stock);
  const branches = useSalonStore((s) => s.branches);
  const settings = useSalonStore((s) => s.settings);

  const createInvoice = useSalonStore((s) => s.createInvoice);
  const postDraftInvoice = useSalonStore((s) => s.postDraftInvoice);
  const recordPayment = useSalonStore((s) => s.recordPayment);
  const voidInvoice = useSalonStore((s) => s.voidInvoice);
  const pushToast = useSalonStore((s) => s.pushToast);

  const canCreate = hasPermission(currentRole, 'billing', 'create');
  const canApprove = hasPermission(currentRole, 'billing', 'approve');
  const canExport = hasPermission(currentRole, 'billing', 'export');

  const [tab, setTab] = useState<'invoices' | 'memberships'>('invoices');
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState('all');

  const [builderOpen, setBuilderOpen] = useState(false);
  const [receiptTarget, setReceiptTarget] = useState<Invoice | null>(null);
  const [payTarget, setPayTarget] = useState<Invoice | null>(null);
  const [voidTarget, setVoidTarget] = useState<Invoice | null>(null);

  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('UPI');
  const [payNote, setPayNote] = useState('');
  const [voidReason, setVoidReason] = useState('');

  // Invoice builder state
  const [bBranchId, setBBranchId] = useState(branches[0]?.id ?? '');
  const [bCustomerId, setBCustomerId] = useState('');
  const [bAppointmentId, setBAppointmentId] = useState('');
  const [bLines, setBLines] = useState<DraftLine[]>([]);
  const [bDiscountType, setBDiscountType] = useState<'flat' | 'percent'>('flat');
  const [bDiscountValue, setBDiscountValue] = useState(0);
  const [bTaxRate, setBTaxRate] = useState(settings.defaultTaxRate);
  const [bMembershipId, setBMembershipId] = useState('');
  const [bInitialPaid, setBInitialPaid] = useState(0);
  const [bPayMethod, setBPayMethod] = useState<PaymentMethod>('UPI');
  const [bNotes, setBNotes] = useState('');
  const [bError, setBError] = useState('');

  const [addKind, setAddKind] = useState<InvoiceLineKind>('service');
  const [addEntityId, setAddEntityId] = useState('');
  const [addQty, setAddQty] = useState(1);

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const apptMap = useMemo(() => new Map(appointments.map((a) => [a.id, a])), [appointments]);

  // Quick handoff from Appointments -> Create Invoice
  useEffect(() => {
    if (searchParams.get('new') === '1' && canCreate) {
      const apptId = searchParams.get('appointmentId') ?? '';
      const appt = appointments.find((a) => a.id === apptId);
      setBBranchId(appt?.branchId ?? branches[0]?.id ?? '');
      setBCustomerId(appt?.customerId ?? '');
      setBAppointmentId(appt?.id ?? '');
      setBLines(
        appt
          ? [{ kind: 'service', refEntityId: appt.serviceId, name: appt.serviceSnapshotName, quantity: 1, rate: appt.serviceSnapshotPrice }]
          : []
      );
      setBDiscountType('flat');
      setBDiscountValue(0);
      setBTaxRate(settings.defaultTaxRate);
      setBMembershipId('');
      setBInitialPaid(0);
      setBError('');
      setBuilderOpen(true);
      setSearchParams({});
    }
  }, [searchParams, canCreate, appointments, branches, settings.defaultTaxRate, setSearchParams]);

  const customerMemberships = useMemo(
    () => memberships.filter((m) => m.customerId === bCustomerId && m.status === 'Active' && m.remainingVisits > 0),
    [memberships, bCustomerId]
  );

  const draftMembershipCredit = useMemo(() => {
    if (!bMembershipId) return 0;
    const svc = bLines.find((l) => l.kind === 'service');
    return svc ? svc.rate : 0;
  }, [bMembershipId, bLines]);

  const draftTotals = useMemo(
    () =>
      calculateInvoiceTotals({
        items: bLines.map((l, i) => ({ ...l, id: String(i), amount: l.quantity * l.rate })),
        discountType: bDiscountType,
        discountValue: Number(bDiscountValue) || 0,
        taxRate: Number(bTaxRate) || 0,
        membershipCreditAmount: draftMembershipCredit,
        paidAmount: Number(bInitialPaid) || 0,
      }),
    [bLines, bDiscountType, bDiscountValue, bTaxRate, draftMembershipCredit, bInitialPaid]
  );

  const filteredInvoices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return invoices.filter((i) => {
      if (settings.selectedBranchId !== 'all' && i.branchId !== settings.selectedBranchId) return false;
      if (statusFilter !== 'all' && i.status !== statusFilter) return false;
      if (!q) return true;
      return (
        i.refId.toLowerCase().includes(q) ||
        (customerMap.get(i.customerId)?.name ?? '').toLowerCase().includes(q)
      );
    });
  }, [invoices, settings.selectedBranchId, statusFilter, query, customerMap]);

  const openNewBuilder = () => {
    const defCust = customers.find((c) => c.status !== 'Archived');
    setBBranchId(settings.selectedBranchId !== 'all' ? settings.selectedBranchId : branches[0]?.id ?? '');
    setBCustomerId(defCust?.id ?? '');
    setBAppointmentId('');
    setBLines([]);
    setBDiscountType('flat');
    setBDiscountValue(0);
    setBTaxRate(settings.defaultTaxRate);
    setBMembershipId('');
    setBInitialPaid(0);
    setBPayMethod('UPI');
    setBNotes('');
    setBError('');
    setBuilderOpen(true);
  };

  const handleAddLine = () => {
    if (!addEntityId) return;
    if (addKind === 'service') {
      const svc = services.find((s) => s.id === addEntityId && !s.isPackage);
      if (!svc) return;
      setBLines((prev) => [...prev, { kind: 'service', refEntityId: svc.id, name: svc.name, quantity: Math.max(1, addQty), rate: svc.price }]);
    } else if (addKind === 'membership') {
      const pkg = services.find((s) => s.id === addEntityId && s.isPackage);
      if (!pkg) return;
      setBLines((prev) => [...prev, { kind: 'membership', refEntityId: pkg.id, name: pkg.name, quantity: Math.max(1, addQty), rate: pkg.price }]);
    } else {
      const stk = stock.find((s) => s.id === addEntityId);
      if (!stk) return;
      setBLines((prev) => [...prev, { kind: 'retail', refEntityId: stk.id, name: stk.name, quantity: Math.max(1, addQty), rate: stk.sellingPrice }]);
    }
    setAddEntityId('');
    setAddQty(1);
  };

  const submitInvoice = (asDraft: boolean) => {
    setBError('');
    const res = createInvoice({
      branchId: bBranchId,
      customerId: bCustomerId,
      appointmentId: bAppointmentId || undefined,
      items: bLines,
      discountType: bDiscountType,
      discountValue: Number(bDiscountValue) || 0,
      taxRate: Number(bTaxRate) || 0,
      membershipUsedId: bMembershipId || undefined,
      membershipCreditAmount: draftMembershipCredit,
      initialPaymentAmount: asDraft ? 0 : Number(bInitialPaid) || 0,
      initialPaymentMethod: bPayMethod,
      asDraft,
      notes: bNotes,
    });
    if (!res.ok) {
      setBError(res.error ?? 'Could not create invoice.');
      return;
    }
    pushToast({
      title: asDraft ? 'Draft invoice saved' : 'Invoice created',
      message: `${res.refId} • Linked stock/membership updated.`,
      variant: 'success',
    });
    setBuilderOpen(false);
  };

  const exportHeaders = ['Ref ID', 'Customer', 'Appointment', 'Subtotal', 'Discount', 'Tax', 'Membership Credit', 'Payable', 'Paid', 'Balance', 'Status'];
  const exportRows = filteredInvoices.map((i) => [
    i.refId,
    customerMap.get(i.customerId)?.name ?? '—',
    i.appointmentId ? apptMap.get(i.appointmentId)?.refId ?? '—' : '—',
    i.subtotal,
    i.discountAmount,
    i.taxAmount,
    i.membershipCreditAmount,
    i.totalPayable,
    i.paidAmount,
    i.balanceAmount,
    i.status,
  ]);

  if (!hasPermission(currentRole, 'billing', 'view')) {
    return (
      <div className="card-surface p-8 text-center">
        <h2 className="text-base font-semibold">Access Restricted (Demo Role)</h2>
        <p className="text-xs text-charcoal-500 mt-1">Switch role to view Billing & Memberships.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-charcoal-900 dark:text-ivory-50">Billing & Memberships</h1>
          <p className="text-xs text-charcoal-500 dark:text-charcoal-400">
            Invoices, simulated INR payments, prepaid package visits, and printable receipts (demo records only).
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {canExport && (
            <ExportMenu
              filename="leo-salonsync-invoices"
              title="Invoices Ledger"
              headers={exportHeaders}
              rows={exportRows}
              onPrint={() => window.print()}
            />
          )}
          {canCreate && (
            <button type="button" onClick={openNewBuilder} className="btn-primary">
              <Plus className="h-4 w-4" />
              New Invoice
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-ivory-300 dark:border-charcoal-800">
        <button
          type="button"
          onClick={() => setTab('invoices')}
          className={`px-4 py-2 text-xs font-semibold border-b-2 ${
            tab === 'invoices' ? 'border-rose-600 text-rose-700 dark:text-rose-300' : 'border-transparent text-charcoal-500'
          }`}
        >
          Invoices ({filteredInvoices.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('memberships')}
          className={`px-4 py-2 text-xs font-semibold border-b-2 ${
            tab === 'memberships' ? 'border-rose-600 text-rose-700 dark:text-rose-300' : 'border-transparent text-charcoal-500'
          }`}
        >
          Prepaid Memberships ({memberships.length})
        </button>
      </div>

      {tab === 'invoices' ? (
        <>
          <div className="card-surface p-3 flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-charcoal-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search invoice ref or customer..."
                className="input-field pl-9"
              />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field sm:w-44">
              <option value="all">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Posted">Posted</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Paid">Paid</option>
              <option value="Voided">Voided</option>
            </select>
          </div>

          <div className="card-surface overflow-x-auto">
            {filteredInvoices.length === 0 ? (
              <EmptyState icon={ReceiptIndianRupee} title="No invoices found" description="Create a new invoice to bill services, retail, or packages." />
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-ivory-200/70 dark:bg-charcoal-800/70 text-charcoal-600 dark:text-charcoal-300 uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Ref ID</th>
                    <th className="px-4 py-3 font-semibold">Customer</th>
                    <th className="px-4 py-3 font-semibold">Items</th>
                    <th className="px-4 py-3 font-semibold">Discount</th>
                    <th className="px-4 py-3 font-semibold">Payable</th>
                    <th className="px-4 py-3 font-semibold">Paid / Bal</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Issued</th>
                    <th className="px-4 py-3 font-semibold text-right no-print">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ivory-200 dark:divide-charcoal-800">
                  {filteredInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-rose-50/40 dark:hover:bg-charcoal-800/40">
                      <td className="px-4 py-3 font-mono font-medium text-rose-700 dark:text-rose-300 whitespace-nowrap">
                        {inv.refId}
                        {inv.appointmentId && (
                          <div className="text-[10px] text-charcoal-400">{apptMap.get(inv.appointmentId)?.refId}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold whitespace-nowrap">{customerMap.get(inv.customerId)?.name ?? '—'}</td>
                      <td className="px-4 py-3 max-w-[200px] truncate">{inv.items.map((l) => l.name).join(', ')}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{inv.discountAmount > 0 ? formatINR(inv.discountAmount) : '—'}</td>
                      <td className="px-4 py-3 font-bold whitespace-nowrap">{formatINR(inv.totalPayable, true)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-emerald-700 dark:text-emerald-400 font-medium">Paid {formatINR(inv.paidAmount, true)}</div>
                        {inv.balanceAmount > 0 && (
                          <div className="text-[11px] text-amber-700 dark:text-amber-300">Bal {formatINR(inv.balanceAmount, true)}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={inv.status} /></td>
                      <td className="px-4 py-3 whitespace-nowrap text-charcoal-500">{formatDate(inv.issuedAt, settings.dateFormat)}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap no-print">
                        <div className="inline-flex items-center gap-1">
                          <button type="button" onClick={() => setReceiptTarget(inv)} title="View Receipt" className="p-1.5 rounded hover:bg-ivory-200 dark:hover:bg-charcoal-700">
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          {canApprove && inv.status === 'Draft' && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = postDraftInvoice(inv.id);
                                if (res.ok) pushToast({ title: 'Invoice posted', message: inv.refId, variant: 'success' });
                                else pushToast({ title: 'Cannot post', message: res.error, variant: 'error' });
                              }}
                              title="Post Draft"
                              className="p-1.5 rounded hover:bg-sky-50 text-sky-700"
                            >
                              <Send className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canApprove && (inv.status === 'Posted' || inv.status === 'Partially Paid') && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayTarget(inv);
                                setPayAmount(inv.balanceAmount);
                                setPayMethod('UPI');
                                setPayNote('');
                              }}
                              title="Collect Payment"
                              className="p-1.5 rounded hover:bg-emerald-50 text-emerald-700"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canApprove && inv.status !== 'Voided' && (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidTarget(inv);
                                setVoidReason('');
                              }}
                              title="Void Invoice"
                              className="p-1.5 rounded hover:bg-red-50 text-red-600"
                            >
                              <Ban className="h-3.5 w-3.5" />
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
          {memberships.length === 0 ? (
            <EmptyState icon={Ticket} title="No memberships issued" description="Sell a Package line item on an invoice to activate a prepaid membership." />
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-ivory-200/70 dark:bg-charcoal-800/70 text-charcoal-600 dark:text-charcoal-300 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Ref ID</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Package</th>
                  <th className="px-4 py-3 font-semibold">Visits Used / Total</th>
                  <th className="px-4 py-3 font-semibold">Remaining</th>
                  <th className="px-4 py-3 font-semibold">Purchase Price</th>
                  <th className="px-4 py-3 font-semibold">Expiry Date</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-200 dark:divide-charcoal-800">
                {memberships.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-mono text-rose-700 dark:text-rose-300 whitespace-nowrap">{m.refId}</td>
                    <td className="px-4 py-3 font-semibold whitespace-nowrap">{customerMap.get(m.customerId)?.name ?? '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{m.packageName}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{m.usedVisits} / {m.totalVisits}</td>
                    <td className="px-4 py-3 font-bold text-rose-700 dark:text-rose-300 whitespace-nowrap">{m.remainingVisits} left</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatINR(m.purchasePrice)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDate(m.expiryDate, settings.dateFormat)}</td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={m.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Invoice Builder Modal */}
      <Modal
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        title="Create New Invoice"
        subtitle="Posting atomically deducts retail stock, redeems membership visits, issues packages, and updates loyalty points."
        size="xl"
        footer={
          <>
            <button type="button" onClick={() => setBuilderOpen(false)} className="btn-secondary">Cancel</button>
            <button type="button" onClick={() => submitInvoice(true)} className="btn-secondary">Save Draft</button>
            <button type="button" onClick={() => submitInvoice(false)} className="btn-primary">Post Invoice</button>
          </>
        }
      >
        <div className="space-y-4">
          {bError && (
            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
              {bError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="label-text">Customer *</label>
              <select value={bCustomerId} onChange={(e) => { setBCustomerId(e.target.value); setBMembershipId(''); }} className="input-field">
                <option value="">Select customer...</option>
                {customers.filter((c) => c.status !== 'Archived').map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.refId})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Branch</label>
              <select value={bBranchId} onChange={(e) => setBBranchId(e.target.value)} className="input-field">
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label-text">Linked Appointment (Optional)</label>
              <select value={bAppointmentId} onChange={(e) => setBAppointmentId(e.target.value)} className="input-field">
                <option value="">Walk-in / Standalone</option>
                {appointments
                  .filter((a) => (!bCustomerId || a.customerId === bCustomerId) && !a.invoiceId && a.status !== 'Cancelled')
                  .map((a) => (
                    <option key={a.id} value={a.id}>{a.refId} — {a.serviceSnapshotName}</option>
                  ))}
              </select>
            </div>
          </div>

          {/* Add Line Item Bar */}
          <div className="p-3 rounded-lg bg-ivory-100 dark:bg-charcoal-800/60 flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
            <div className="sm:w-36">
              <label className="label-text">Item Type</label>
              <select value={addKind} onChange={(e) => { setAddKind(e.target.value as InvoiceLineKind); setAddEntityId(''); }} className="input-field">
                <option value="service">Service</option>
                <option value="retail">Retail Product</option>
                <option value="membership">Membership Pkg</option>
              </select>
            </div>
            <div className="flex-1">
              <label className="label-text">Select Item</label>
              <select value={addEntityId} onChange={(e) => setAddEntityId(e.target.value)} className="input-field">
                <option value="">Choose item...</option>
                {addKind === 'service' &&
                  services.filter((s) => !s.isPackage && s.status !== 'Archived').map((s) => (
                    <option key={s.id} value={s.id}>{s.name} — {formatINR(s.price)}</option>
                  ))}
                {addKind === 'membership' &&
                  services.filter((s) => s.isPackage && s.status !== 'Archived').map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.packageVisits} visits) — {formatINR(s.price)}</option>
                  ))}
                {addKind === 'retail' &&
                  stock.filter((s) => s.sellingPrice > 0 && s.status !== 'Archived').map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.onHand} left) — {formatINR(s.sellingPrice)}</option>
                  ))}
              </select>
            </div>
            <div className="sm:w-20">
              <label className="label-text">Qty</label>
              <input type="number" min={1} value={addQty} onChange={(e) => setAddQty(Number(e.target.value))} className="input-field" />
            </div>
            <button type="button" onClick={handleAddLine} className="btn-secondary">Add</button>
          </div>

          {/* Line Items Table */}
          {bLines.length > 0 && (
            <div className="border border-ivory-300 dark:border-charcoal-700 rounded-lg overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead className="bg-ivory-200/70 dark:bg-charcoal-800/70">
                  <tr>
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Rate</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="px-3 py-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ivory-200 dark:divide-charcoal-800">
                  {bLines.map((l, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-medium">{l.name}</td>
                      <td className="px-3 py-2 capitalize text-charcoal-500">{l.kind}</td>
                      <td className="px-3 py-2 text-right">{l.quantity}</td>
                      <td className="px-3 py-2 text-right">{formatINR(l.rate)}</td>
                      <td className="px-3 py-2 text-right font-semibold">{formatINR(l.quantity * l.rate)}</td>
                      <td className="px-3 py-2 text-right">
                        <button type="button" onClick={() => setBLines((prev) => prev.filter((_, i) => i !== idx))} className="text-red-500 hover:text-red-700">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Adjustments & Totals */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              {customerMemberships.length > 0 && (
                <div>
                  <label className="label-text">Redeem Prepaid Membership</label>
                  <select value={bMembershipId} onChange={(e) => setBMembershipId(e.target.value)} className="input-field">
                    <option value="">Do not redeem</option>
                    {customerMemberships.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.refId} — {m.packageName} ({m.remainingVisits} visits left)
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="label-text">Discount</label>
                  <select value={bDiscountType} onChange={(e) => setBDiscountType(e.target.value as 'flat' | 'percent')} className="input-field">
                    <option value="flat">Flat (₹)</option>
                    <option value="percent">Percent (%)</option>
                  </select>
                </div>
                <div>
                  <label className="label-text">Value</label>
                  <input type="number" min={0} value={bDiscountValue} onChange={(e) => setBDiscountValue(Number(e.target.value))} className="input-field" />
                </div>
                <div>
                  <label className="label-text">GST % (Demo)</label>
                  <input type="number" min={0} max={28} value={bTaxRate} onChange={(e) => setBTaxRate(Number(e.target.value))} className="input-field" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label-text">Collect Now (₹)</label>
                  <input type="number" min={0} value={bInitialPaid} onChange={(e) => setBInitialPaid(Number(e.target.value))} className="input-field" />
                </div>
                <div>
                  <label className="label-text">Payment Method</label>
                  <select value={bPayMethod} onChange={(e) => setBPayMethod(e.target.value as PaymentMethod)} className="input-field">
                    <option value="UPI">UPI (Simulated)</option>
                    <option value="Card">Card (Simulated)</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBInitialPaid(draftTotals.totalPayable)}
                className="text-[11px] font-medium text-rose-700 dark:text-rose-300 hover:underline"
              >
                Fill exact payable amount ({formatINR(draftTotals.totalPayable, true)})
              </button>
            </div>

            <div className="p-3.5 rounded-lg bg-ivory-100 dark:bg-charcoal-800/70 space-y-1.5 text-xs">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(draftTotals.subtotal, true)}</span></div>
              <div className="flex justify-between text-charcoal-500"><span>Discount</span><span>− {formatINR(draftTotals.discountAmount, true)}</span></div>
              <div className="flex justify-between text-charcoal-500"><span>Demo Tax ({bTaxRate}%)</span><span>+ {formatINR(draftTotals.taxAmount, true)}</span></div>
              {draftTotals.membershipCreditAmount > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Membership Credit</span>
                  <span>− {formatINR(draftTotals.membershipCreditAmount, true)}</span>
                </div>
              )}
              <div className="border-t border-ivory-300 dark:border-charcoal-700 pt-1.5 flex justify-between font-bold text-sm">
                <span>Total Payable</span>
                <span className="text-rose-700 dark:text-rose-300">{formatINR(draftTotals.totalPayable, true)}</span>
              </div>
              <div className="flex justify-between text-charcoal-500 pt-1">
                <span>Balance After Payment</span>
                <span>{formatINR(draftTotals.balanceAmount, true)}</span>
              </div>
            </div>
          </div>
        </div>
      </Modal>

      {/* Collect Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Record Payment — ${payTarget?.refId ?? ''}`}
        subtitle={payTarget ? `Remaining balance: ${formatINR(payTarget.balanceAmount, true)} (Simulated local entry)` : ''}
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setPayTarget(null)} className="btn-secondary">Cancel</button>
            <button
              type="button"
              onClick={() => {
                if (!payTarget) return;
                const res = recordPayment({ invoiceId: payTarget.id, amount: Number(payAmount), method: payMethod, note: payNote });
                if (!res.ok) {
                  pushToast({ title: 'Payment error', message: res.error, variant: 'error' });
                  return;
                }
                pushToast({ title: 'Payment recorded (demo)', message: `${res.refId} • ${formatINR(payAmount, true)}`, variant: 'success' });
                setPayTarget(null);
              }}
              className="btn-primary"
            >
              Record Payment
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="label-text">Amount (INR ₹)</label>
            <input type="number" min={1} value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} className="input-field" />
          </div>
          <div>
            <label className="label-text">Payment Method</label>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)} className="input-field">
              <option value="UPI">UPI (Simulated)</option>
              <option value="Card">Card (Simulated)</option>
              <option value="Cash">Cash</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </select>
          </div>
          <div>
            <label className="label-text">Reference Note</label>
            <input type="text" value={payNote} onChange={(e) => setPayNote(e.target.value)} className="input-field" placeholder="Demo receipt note..." />
          </div>
        </div>
      </Modal>

      {/* Void Invoice Modal */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={`Void Invoice — ${voidTarget?.refId ?? ''}`}
        subtitle="Voiding preserves the invoice history and reverses linked stock deductions and membership redemptions."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setVoidTarget(null)} className="btn-secondary">Cancel</button>
            <button
              type="button"
              onClick={() => {
                if (!voidTarget) return;
                const res = voidInvoice(voidTarget.id, voidReason);
                if (res.ok) {
                  pushToast({ title: 'Invoice voided', message: `${voidTarget.refId} reversed cleanly.`, variant: 'info' });
                  setVoidTarget(null);
                } else {
                  pushToast({ title: 'Void failed', message: res.error, variant: 'error' });
                }
              }}
              className="btn-danger"
            >
              Void Invoice
            </button>
          </>
        }
      >
        <div>
          <label className="label-text">Reason for voiding *</label>
          <textarea rows={2} value={voidReason} onChange={(e) => setVoidReason(e.target.value)} className="input-field" placeholder="e.g., Duplicate billing entry" />
        </div>
      </Modal>

      {/* Printable Receipt Modal */}
      <Modal
        open={Boolean(receiptTarget)}
        onClose={() => setReceiptTarget(null)}
        title={`Receipt Preview — ${receiptTarget?.refId ?? ''}`}
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setReceiptTarget(null)} className="btn-secondary">Close</button>
            <button type="button" onClick={() => window.print()} className="btn-primary">
              <Printer className="h-4 w-4" /> Print Receipt
            </button>
          </>
        }
      >
        {receiptTarget && (
          <div className="print-container p-4 rounded-lg border border-ivory-300 dark:border-charcoal-700 bg-white dark:bg-charcoal-950 text-xs space-y-4">
            <div className="flex items-start justify-between border-b border-ivory-200 dark:border-charcoal-800 pb-3">
              <div>
                <BrandLogo />
                <div className="text-[11px] text-charcoal-500 mt-1.5">{settings.address}, {settings.city}</div>
                <div className="text-[11px] text-charcoal-500">{settings.phone} • GSTIN: {settings.gstNumber}</div>
              </div>
              <div className="text-right">
                <div className="font-mono font-bold text-sm text-rose-700">{receiptTarget.refId}</div>
                <div className="text-[11px] text-charcoal-500">{formatDateTime(receiptTarget.issuedAt, settings.dateFormat)}</div>
                <div className="mt-1"><StatusBadge status={receiptTarget.status} /></div>
              </div>
            </div>

            <div className="flex justify-between">
              <div>
                <span className="text-[10px] uppercase text-charcoal-400">Billed To</span>
                <div className="font-semibold text-sm">{customerMap.get(receiptTarget.customerId)?.name ?? 'Guest'}</div>
                <div className="text-[11px] text-charcoal-500">{customerMap.get(receiptTarget.customerId)?.contact ?? ''}</div>
              </div>
            </div>

            <table className="w-full text-left border-t border-b border-ivory-200 dark:border-charcoal-800">
              <thead>
                <tr className="text-[10px] uppercase text-charcoal-500">
                  <th className="py-2">Description</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Rate</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-100 dark:divide-charcoal-800">
                {receiptTarget.items.map((li) => (
                  <tr key={li.id}>
                    <td className="py-2">{li.name}</td>
                    <td className="py-2 text-right">{li.quantity}</td>
                    <td className="py-2 text-right">{formatINR(li.rate)}</td>
                    <td className="py-2 text-right font-medium">{formatINR(li.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="space-y-1 max-w-xs ml-auto">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(receiptTarget.subtotal, true)}</span></div>
              <div className="flex justify-between text-charcoal-500"><span>Discount</span><span>− {formatINR(receiptTarget.discountAmount, true)}</span></div>
              <div className="flex justify-between text-charcoal-500"><span>Tax ({receiptTarget.taxRate}% demo)</span><span>+ {formatINR(receiptTarget.taxAmount, true)}</span></div>
              {receiptTarget.membershipCreditAmount > 0 && (
                <div className="flex justify-between text-emerald-700"><span>Membership Credit</span><span>− {formatINR(receiptTarget.membershipCreditAmount, true)}</span></div>
              )}
              <div className="flex justify-between font-bold text-sm border-t border-ivory-300 dark:border-charcoal-700 pt-1">
                <span>Payable</span>
                <span>{formatINR(receiptTarget.totalPayable, true)}</span>
              </div>
              <div className="flex justify-between text-emerald-700"><span>Paid</span><span>{formatINR(receiptTarget.paidAmount, true)}</span></div>
              <div className="flex justify-between font-semibold"><span>Balance</span><span>{formatINR(receiptTarget.balanceAmount, true)}</span></div>
            </div>

            <div className="text-center text-[10px] text-charcoal-400 pt-2 border-t border-ivory-200 dark:border-charcoal-800">
              DEMO RECEIPT — {PRODUCT_NAME} • Powered by {COMPANY_NAME}. Not a legal tax invoice.
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
