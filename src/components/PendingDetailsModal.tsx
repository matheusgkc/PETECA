'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Check,
  AlertTriangle,
  CalendarClock,
  ArrowDownLeft,
  CheckCircle2,
  Calendar,
  Wallet as WalletIcon,
} from 'lucide-react';
import type { PaymentStatus, Transaction } from '@/lib/types';
import {
  formatCurrency,
  formatDateShort,
  getPaymentStatus,
  getTodayLocalDate,
} from '@/lib/utils';
import CategoryIcon from './CategoryIcon';

export type PendingModalKind = 'overdue' | 'upcoming' | 'receivable';

interface PendingDetailsModalProps {
  isOpen: boolean;
  kind: PendingModalKind;
  onSelectKind: (kind: PendingModalKind) => void;
  onClose: () => void;
  transactions: Transaction[];
  onChangeStatus: (tx: Transaction, nextStatus: PaymentStatus) => Promise<void> | void;
  onEditTransaction: (tx: Transaction) => void;
}

export default function PendingDetailsModal({
  isOpen,
  kind,
  onSelectKind,
  onClose,
  transactions,
  onChangeStatus,
  onEditTransaction,
}: PendingDetailsModalProps) {
  const todayStr = getTodayLocalDate();
  const [sheetDragY, setSheetDragY] = useState(0);
  const sheetStartYRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSheetDragY(0);
    const scrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
      window.scrollTo(0, scrollY);
    };
  }, [isOpen]);

  const { overdueList, upcomingList, receivableList } = useMemo(() => {
    const overdue: Transaction[] = [];
    const upcoming: Transaction[] = [];
    const receivable: Transaction[] = [];

    for (const t of transactions) {
      if (t.is_disabled_recurring) continue;
      const st = getPaymentStatus(t, todayStr);
      if (t.type === 'income') {
        if (st !== 'paid') receivable.push(t);
      } else {
        if (st === 'overdue') overdue.push(t);
        else if (st === 'upcoming') upcoming.push(t);
      }
    }

    return {
      overdueList: overdue,
      upcomingList: upcoming,
      receivableList: receivable,
    };
  }, [transactions, todayStr]);

  if (!isOpen) return null;

  const activeList =
    kind === 'overdue'
      ? overdueList
      : kind === 'upcoming'
        ? upcomingList
        : receivableList;

  const activeTotal = activeList.reduce((sum, t) => sum + Number(t.amount), 0);

  const meta =
    kind === 'overdue'
      ? {
          title: 'Contas vencidas',
          totalCls: 'text-clay',
          actionLabel: 'Pago',
          emptyText: 'Nenhuma conta vencida neste período.',
        }
      : kind === 'upcoming'
        ? {
            title: 'Contas a vencer',
            totalCls: 'text-[#9A6B20]',
            actionLabel: 'Pago',
            emptyText: 'Nenhuma conta a vencer neste período.',
          }
        : {
            title: 'Entradas a receber',
            totalCls: 'text-moss',
            actionLabel: 'Recebido',
            emptyText: 'Nenhuma entrada pendente de recebimento.',
          };

  return (
    <div className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center overflow-hidden">
      <div
        className="fixed inset-0 bg-dark-bark/80 backdrop-blur-md touch-none"
        onClick={onClose}
      />

      <div
        className="relative w-full max-w-lg bg-cream border-t sm:border border-pebble rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[85dvh] flex flex-col overflow-hidden transition-transform duration-150"
        style={{
          transform: sheetDragY > 0 ? `translateY(${sheetDragY}px)` : undefined,
        }}
      >
        <div
          onPointerDown={(e) => {
            sheetStartYRef.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (sheetStartYRef.current === null) return;
            setSheetDragY(Math.max(0, e.clientY - sheetStartYRef.current));
          }}
          onPointerUp={() => {
            if (sheetStartYRef.current === null) return;
            sheetStartYRef.current = null;
            if (sheetDragY > 85) {
              setSheetDragY(0);
              onClose();
            } else {
              setSheetDragY(0);
            }
          }}
          onPointerCancel={() => {
            sheetStartYRef.current = null;
            setSheetDragY(0);
          }}
          className="touch-none select-none cursor-grab active:cursor-grabbing shrink-0"
        >
          {/* Handle (mobile) */}
          <div className="flex justify-center pt-3 pb-1 sm:hidden">
            <div className="w-10 h-1 bg-pebble rounded-full" />
          </div>

          {/* Header */}
          <div className="px-5 py-3.5 border-b border-pebble flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-bark text-lg font-semibold leading-tight">
                {meta.title}
              </h2>
              <p className={`text-xs font-semibold tabular-nums mt-0.5 ${meta.totalCls}`}>
                Total: {kind === 'receivable' ? '+' : ''}
                {formatCurrency(activeTotal, true)}
              </p>
            </div>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-sand border border-pebble text-stone hover:text-bark flex items-center justify-center shrink-0"
              aria-label="Fechar"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Quick Category Switcher */}
        <div className="px-5 pt-3 pb-2">
          <div className="bg-sand border border-pebble rounded-xl p-1 grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => onSelectKind('overdue')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors ${
                kind === 'overdue'
                  ? 'bg-clay text-white'
                  : 'text-stone hover:text-bark'
              }`}
            >
              <AlertTriangle size={12} />
              <span>Vencidas ({overdueList.length})</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectKind('upcoming')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors ${
                kind === 'upcoming'
                  ? 'bg-[#D4A359] text-white'
                  : 'text-stone hover:text-bark'
              }`}
            >
              <CalendarClock size={12} />
              <span>A vencer ({upcomingList.length})</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectKind('receivable')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors ${
                kind === 'receivable'
                  ? 'bg-moss text-white'
                  : 'text-stone hover:text-bark'
              }`}
            >
              <ArrowDownLeft size={12} />
              <span>A receber ({receivableList.length})</span>
            </button>
          </div>
        </div>

        {/* Scrollable List */}
        <div className="px-5 py-3 overflow-y-auto space-y-2.5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {activeList.length === 0 ? (
            <div className="bg-sand border border-pebble rounded-2xl p-8 text-center space-y-2">
              <div className="w-10 h-10 rounded-full bg-moss/12 text-moss flex items-center justify-center mx-auto">
                <CheckCircle2 size={20} />
              </div>
              <p className="text-sm font-medium text-bark">Tudo em dia!</p>
              <p className="text-xs text-stone">{meta.emptyText}</p>
            </div>
          ) : (
            <div className="bg-sand/65 border border-pebble rounded-2xl divide-y divide-pebble overflow-hidden">
              {activeList.map((tx) => {
                const isIncome = tx.type === 'income';
                const dueRef = tx.due_date || tx.date;
                return (
                  <div
                    key={tx.id}
                    className="p-3.5 flex items-center justify-between gap-3 bg-cream/70 hover:bg-cream transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onEditTransaction(tx);
                      }}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <span
                        className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-white"
                        style={{ backgroundColor: tx.category?.color || '#9C8B7A' }}
                      >
                        <CategoryIcon
                          name={tx.category?.icon}
                          size={15}
                          strokeWidth={1.9}
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-bark truncate">
                          {tx.description}
                        </p>
                        <div className="flex items-center gap-2 text-[11px] text-stone flex-wrap mt-0.5">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Calendar size={10} />
                            {formatDateShort(dueRef)}
                          </span>
                          {tx.carried_overdue && (
                            <span className="px-1.5 py-0.5 rounded bg-clay/12 text-clay text-[10px] font-medium">
                              Mês anterior
                            </span>
                          )}
                          {tx.wallet?.name && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <WalletIcon size={10} />
                              <span className="truncate">{tx.wallet.name}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`value text-sm font-semibold tabular-nums ${
                          isIncome ? 'text-moss' : 'text-bark'
                        }`}
                      >
                        {isIncome ? '+' : ''}
                        {formatCurrency(tx.amount, true)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onChangeStatus(tx, 'paid')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-moss hover:bg-bark text-white text-[11px] font-medium transition-colors"
                        title={`Marcar como ${meta.actionLabel}`}
                      >
                        <Check size={12} strokeWidth={2.3} />
                        <span>{meta.actionLabel}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
