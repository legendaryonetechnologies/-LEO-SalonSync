import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function Drawer({ open, onClose, title, subtitle, children, footer }: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-charcoal-950/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg h-full flex flex-col bg-ivory-50 dark:bg-charcoal-900 border-l border-ivory-300 dark:border-charcoal-700 shadow-2xl">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-ivory-300 dark:border-charcoal-800">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-charcoal-900 dark:text-ivory-50 truncate">{title}</h2>
            {subtitle && (
              <p className="text-xs text-charcoal-500 dark:text-charcoal-400 mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-lg text-charcoal-500 hover:bg-ivory-200 dark:hover:bg-charcoal-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-ivory-300 dark:border-charcoal-800 bg-ivory-100/70 dark:bg-charcoal-950/50">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
