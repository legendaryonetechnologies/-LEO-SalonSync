import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { COMPANY_NAME, PRODUCT_NAME, downloadTextFile } from './utils';

export function exportToCSV(filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]) {
  const escapeCell = (val: string | number | boolean | null | undefined) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes('"') || str.includes(',') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  downloadTextFile(filename.endsWith('.csv') ? filename : `${filename}.csv`, csv, 'text/csv;charset=utf-8');
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
) {
  const data = [headers, ...rows.map((r) => r.map((c) => (c === null || c === undefined ? '' : c)))];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = headers.map((h) => ({ wch: Math.max(12, Math.min(32, h.length + 6)) }));
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportToPDF(params: {
  filename: string;
  title: string;
  subtitle?: string;
  businessName: string;
  headers: string[];
  rows: (string | number | boolean | null | undefined)[][];
  summaryLines?: string[];
}) {
  const doc = new jsPDF({ orientation: params.headers.length > 6 ? 'landscape' : 'portrait' });
  doc.setFontSize(16);
  doc.setTextColor(158, 82, 88);
  doc.text(PRODUCT_NAME, 14, 16);

  doc.setFontSize(10);
  doc.setTextColor(90, 86, 84);
  doc.text(`${params.businessName} • Powered by ${COMPANY_NAME}`, 14, 22);

  doc.setFontSize(13);
  doc.setTextColor(45, 43, 42);
  doc.text(params.title, 14, 32);

  if (params.subtitle) {
    doc.setFontSize(9);
    doc.setTextColor(105, 100, 96);
    doc.text(params.subtitle, 14, 38);
  }

  autoTable(doc, {
    startY: params.subtitle ? 44 : 38,
    head: [params.headers],
    body: params.rows.map((r) => r.map((c) => (c === null || c === undefined ? '' : String(c)))),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [158, 82, 88], textColor: 255 },
    alternateRowStyles: { fillColor: [250, 247, 242] },
  });

  if (params.summaryLines && params.summaryLines.length > 0) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 60;
    doc.setFontSize(9);
    doc.setTextColor(45, 43, 42);
    params.summaryLines.forEach((line, idx) => {
      doc.text(line, 14, finalY + 8 + idx * 5);
    });
  }

  doc.save(params.filename.endsWith('.pdf') ? params.filename : `${params.filename}.pdf`);
}

export function parseCSVText(text: string): { headers: string[]; rows: string[][] } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };

  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = parseLine(lines[0]);
  const rows = lines.slice(1).map(parseLine);
  return { headers, rows };
}
