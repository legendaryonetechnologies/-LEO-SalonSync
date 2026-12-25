import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { exportToCSV, exportToExcel, exportToPDF } from '../../lib/exportUtils';
import { useSalonStore } from '../../store/useSalonStore';

interface ExportMenuProps {
  filename: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number | boolean | null | undefined)[][];
  summaryLines?: string[];
  onPrint?: () => void;
}

export function ExportMenu({ filename, title, subtitle, headers, rows, summaryLines, onPrint }: ExportMenuProps) {
  const businessName = useSalonStore((s) => s.settings.businessName);
  const pushToast = useSalonStore((s) => s.pushToast);

  return (
    <div className="inline-flex items-center gap-1 flex-wrap no-print">
      <button
        type="button"
        className="btn-secondary py-1.5 px-2.5 text-xs"
        onClick={() => {
          exportToCSV(filename, headers, rows);
          pushToast({ title: 'CSV exported', message: `${rows.length} rows downloaded.`, variant: 'success' });
        }}
      >
        <Download className="h-3.5 w-3.5" />
        CSV
      </button>
      <button
        type="button"
        className="btn-secondary py-1.5 px-2.5 text-xs"
        onClick={() => {
          exportToExcel(filename, title, headers, rows);
          pushToast({ title: 'Excel exported', message: `${rows.length} rows downloaded.`, variant: 'success' });
        }}
      >
        <FileSpreadsheet className="h-3.5 w-3.5" />
        Excel
      </button>
      <button
        type="button"
        className="btn-secondary py-1.5 px-2.5 text-xs"
        onClick={() => {
          exportToPDF({ filename, title, subtitle, businessName, headers, rows, summaryLines });
          pushToast({ title: 'PDF exported', message: `${title} downloaded.`, variant: 'success' });
        }}
      >
        <FileText className="h-3.5 w-3.5" />
        PDF
      </button>
      {onPrint && (
        <button type="button" className="btn-secondary py-1.5 px-2.5 text-xs" onClick={onPrint}>
          <Printer className="h-3.5 w-3.5" />
          Print
        </button>
      )}
    </div>
  );
}
