import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { useSalonStore } from '../../store/useSalonStore';

export function ToastContainer() {
  const toasts = useSalonStore((s) => s.toasts);
  const dismissToast = useSalonStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-full max-w-sm px-4 sm:px-0 no-print"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const Icon =
          t.variant === 'success'
            ? CheckCircle2
            : t.variant === 'error'
            ? AlertCircle
            : t.variant === 'warning'
            ? AlertTriangle
            : Info;
        const accent =
          t.variant === 'success'
            ? 'border-l-emerald-500 text-emerald-600 dark:text-emerald-400'
            : t.variant === 'error'
            ? 'border-l-red-500 text-red-600 dark:text-red-400'
            : t.variant === 'warning'
            ? 'border-l-amber-500 text-amber-600 dark:text-amber-400'
            : 'border-l-rose-500 text-rose-600 dark:text-rose-400';

        return (
          <div
            key={t.id}
            className={`flex items-start gap-2.5 p-3 rounded-lg bg-white dark:bg-charcoal-900 border border-ivory-300 dark:border-charcoal-700 border-l-4 ${accent} shadow-lg`}
          >
            <Icon className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-charcoal-900 dark:text-ivory-100">{t.title}</div>
              {t.message && (
                <div className="text-xs text-charcoal-600 dark:text-charcoal-300 mt-0.5">{t.message}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="text-charcoal-400 hover:text-charcoal-700 dark:hover:text-ivory-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
