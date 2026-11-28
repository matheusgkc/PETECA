'use client';

import { useEffect, useRef } from 'react';
import { Smartphone, X } from 'lucide-react';
import { formatCurrency } from '@/lib/utils';

interface ApplePayToastProps {
  amount: number;
  merchant: string;
  category?: string;
  onDismiss: () => void;
}

export default function ApplePayToast({ amount, merchant, category, onDismiss }: ApplePayToastProps) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    timerRef.current = setTimeout(() => {
      onDismiss();
    }, 4500);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [onDismiss]);

  return (
    <div
      className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[92vw] max-w-md"
      style={{ animation: 'slideDown 0.3s ease forwards' }}
    >
      <style>{`
        @keyframes slideDown {
          from { opacity: 0; transform: translateX(-50%) translateY(-100%); }
          to   { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
      `}</style>

      <div className="bg-cream border border-pebble rounded-2xl shadow-md p-4 flex items-start gap-3">
        <div className="bg-sand w-10 h-10 rounded-xl flex items-center justify-center shrink-0">
          <Smartphone size={18} className="text-amber" strokeWidth={1.8} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span className="text-amber text-xs font-semibold uppercase tracking-wider">Apple Pay</span>
            {category && (
              <span className="bg-sand text-stone text-xs rounded-lg px-2 py-0.5 truncate">
                {category}
              </span>
            )}
          </div>
          <p className="text-bark font-medium text-sm truncate">{merchant}</p>
          <p className="text-bark font-semibold text-base tabular-nums">
            {formatCurrency(amount, true)}
          </p>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="text-stone hover:text-bark transition-colors shrink-0"
          aria-label="Dispensar"
        >
          <X size={16} strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}
