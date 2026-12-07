'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastTone = 'default' | 'success' | 'error';

export interface ToastOptions {
  message: string;
  tone?: ToastTone;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  durationMs?: number;
}

interface ActiveToast extends ToastOptions {
  id: number;
}

interface ToastContextValue {
  showToast: (opts: ToastOptions) => void;
  dismissToast: () => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  dismissToast: () => {},
});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const dismissToast = useCallback(() => {
    clearTimer();
    setToast(null);
    setBusyAction(false);
  }, []);

  const showToast = useCallback((opts: ToastOptions) => {
    clearTimer();
    const id = Date.now();
    setBusyAction(false);
    setToast({
      id,
      tone: 'default',
      durationMs: 4200,
      ...opts,
    });
    timerRef.current = setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, opts.durationMs ?? 4200);
  }, []);

  useEffect(() => () => clearTimer(), []);

  const value = useMemo(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast]
  );

  const handleAction = async () => {
    if (!toast?.onAction || busyAction) return;
    setBusyAction(true);
    try {
      await toast.onAction();
    } finally {
      dismissToast();
    }
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[80] w-[calc(100%-2rem)] max-w-md pointer-events-none"
        >
          <div className="pointer-events-auto bg-dark-bark text-cream border border-bark/60 rounded-2xl shadow-xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {toast.tone === 'success' ? (
                <CheckCircle2 size={16} className="text-[#8AB15B] shrink-0" />
              ) : toast.tone === 'error' ? (
                <AlertCircle size={16} className="text-[#E07A5F] shrink-0" />
              ) : (
                <Info size={16} className="text-[#D4A359] shrink-0" />
              )}
              <p className="text-xs font-medium text-cream truncate">
                {toast.message}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handleAction}
                  className="px-2.5 py-1 rounded-lg bg-cream text-bark hover:bg-sand text-[11px] font-semibold transition-colors disabled:opacity-50"
                >
                  {busyAction ? '...' : toast.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={dismissToast}
                className="p-1 rounded-lg text-cream/60 hover:text-cream transition-colors"
                aria-label="Fechar aviso"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
