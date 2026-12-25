import { useState } from 'react';
import { LOGO_URL, PRODUCT_NAME } from '../../lib/utils';

interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

export function BrandLogo({ compact = false, className = '' }: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div className={`flex items-center gap-2.5 min-w-0 ${className}`}>
      {!failed ? (
        <img
          src={LOGO_URL}
          alt="Legendary One logo"
          onError={() => setFailed(true)}
          className="h-8 w-8 rounded-lg object-contain bg-white border border-ivory-300 dark:border-charcoal-700 p-0.5 shrink-0"
        />
      ) : (
        <div className="h-8 w-8 rounded-lg bg-rose-600 text-white font-display text-sm flex items-center justify-center shrink-0">
          L1
        </div>
      )}
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="font-display text-base tracking-tight text-charcoal-900 dark:text-ivory-50 truncate">
            {PRODUCT_NAME}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-rose-700 dark:text-rose-300 font-medium truncate">
            Salon Operations OS
          </div>
        </div>
      )}
    </div>
  );
}
