import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, parseISO, isValid } from 'date-fns';
import type { BusinessSettings, InvoiceLineItem, StockItem } from '../types/models';

export const LOGO_URL = 'https://www.legendaryone.in/logo.png';
export const COMPANY_URL = 'https://www.legendaryone.in';
export const PRODUCT_NAME = 'LEO SalonSync';
export const COMPANY_NAME = 'Legendary One';
export const TAGLINE = 'Where Innovation Meets Excellence';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatINR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 2,
  }).format(safe);
}

export function formatDate(isoOrDate?: string, dateFormat: BusinessSettings['dateFormat'] = 'DD MMM YYYY'): string {
  if (!isoOrDate) return '—';
  const d = parseISO(isoOrDate);
  if (!isValid(d)) return isoOrDate;
  if (dateFormat === 'DD/MM/YYYY') return format(d, 'dd/MM/yyyy');
  if (dateFormat === 'YYYY-MM-DD') return format(d, 'yyyy-MM-dd');
  return format(d, 'dd MMM yyyy');
}

export function formatDateTime(iso?: string, dateFormat: BusinessSettings['dateFormat'] = 'DD MMM YYYY'): string {
  if (!iso) return '—';
  const d = parseISO(iso);
  if (!isValid(d)) return iso;
  return `${formatDate(iso, dateFormat)}, ${format(d, 'hh:mm a')}`;
}

export function formatTime(iso?: string): string {
  if (!iso) return '—';
  const d = parseISO(iso);
  if (!isValid(d)) return iso;
  return format(d, 'hh:mm a');
}

export function toLocalDateInput(iso?: string): string {
  if (!iso) return '';
  const d = parseISO(iso);
  if (!isValid(d)) return '';
  return format(d, 'yyyy-MM-dd');
}

export function toLocalTimeInput(iso?: string): string {
  if (!iso) return '';
  const d = parseISO(iso);
  if (!isValid(d)) return '';
  return format(d, 'HH:mm');
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function formatRefCode(prefix: string, seq: number, pad = 4): string {
  return `${prefix}-${String(seq).padStart(pad, '0')}`;
}

export function calculateInvoiceTotals(params: {
  items: InvoiceLineItem[];
  discountType: 'flat' | 'percent';
  discountValue: number;
  taxRate: number;
  membershipCreditAmount?: number;
  paidAmount?: number;
}) {
  const subtotal = roundMoney(
    params.items.reduce((sum, item) => sum + roundMoney(item.quantity * item.rate), 0)
  );
  const rawDiscount =
    params.discountType === 'percent'
      ? subtotal * (Math.max(0, Math.min(100, params.discountValue)) / 100)
      : Math.max(0, params.discountValue);
  const discountAmount = roundMoney(Math.min(subtotal, rawDiscount));
  const taxableAmount = roundMoney(Math.max(0, subtotal - discountAmount));
  const taxAmount = roundMoney(taxableAmount * (Math.max(0, params.taxRate) / 100));
  const grossPayable = roundMoney(taxableAmount + taxAmount);
  const membershipCreditAmount = roundMoney(
    Math.min(grossPayable, Math.max(0, params.membershipCreditAmount ?? 0))
  );
  const totalPayable = roundMoney(Math.max(0, grossPayable - membershipCreditAmount));
  const paidAmount = roundMoney(Math.max(0, params.paidAmount ?? 0));
  const balanceAmount = roundMoney(Math.max(0, totalPayable - paidAmount));

  return {
    subtotal,
    discountAmount,
    taxableAmount,
    taxAmount,
    grossPayable,
    membershipCreditAmount,
    totalPayable,
    paidAmount,
    balanceAmount,
  };
}

export function deriveStockStatus(item: Pick<StockItem, 'onHand' | 'reorderLevel' | 'expiryDate' | 'status'>): StockItem['status'] {
  if (item.status === 'Archived') return 'Archived';
  if (item.onHand <= 0) return 'Out of Stock';
  if (item.expiryDate) {
    const exp = parseISO(item.expiryDate);
    if (isValid(exp)) {
      const daysUntil = Math.ceil((exp.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      if (daysUntil <= 45) return 'Expiring Soon';
    }
  }
  if (item.onHand <= item.reorderLevel) return 'Low Stock';
  return 'In Stock';
}

export function calculateCommission(
  salesAmount: number,
  method: 'Flat Percentage' | 'Tiered Percentage' | 'Service Fixed',
  rate: number,
  completedCount: number
): number {
  if (salesAmount <= 0 && completedCount <= 0) return 0;
  if (method === 'Service Fixed') {
    return roundMoney(completedCount * Math.max(0, rate));
  }
  if (method === 'Tiered Percentage') {
    // Tiered demo rule: base rate up to ₹25,000, +4% bonus above ₹25,000
    const base = Math.min(salesAmount, 25000);
    const excess = Math.max(0, salesAmount - 25000);
    return roundMoney(base * (rate / 100) + excess * ((rate + 4) / 100));
  }
  return roundMoney(salesAmount * (Math.max(0, rate) / 100));
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
