'use client';

import { useState, useRef, useEffect } from 'react';
import { Smartphone, Repeat, Users, Check, Clock, AlertCircle, CalendarClock } from 'lucide-react';
import { formatCurrency, formatDateShort, formatTime, getPaymentStatus } from '@/lib/utils';
import type { PaymentStatus, Transaction } from '@/lib/types';
import CategoryIcon from './CategoryIcon';

interface TransactionItemProps {
  transaction: Transaction;
  onClick?: () => void;
  onChangeStatus?: (transaction: Transaction, status: PaymentStatus) => void;
  showCasalMeta?: boolean;
  subtitleExtra?: string;
}

export default function TransactionItem({
  transaction,
  onClick,
  onChangeStatus,
  showCasalMeta = false,
  subtitleExtra,
}: TransactionItemProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressedRef = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isIncome = transaction.type === 'income';
  const categoryColor = transaction.category?.color ?? '#9C8B7A';
  const hasInstallment =
    transaction.installment_total && transaction.installment_total > 1;
  const status = getPaymentStatus(transaction);
  const isDisabledRec = Boolean(transaction.is_disabled_recurring);

  const paidByLabel =
    transaction.shared_paid_by === 'julia'
      ? 'Julia'
      : transaction.shared_paid_by === 'matheus'
        ? 'Matheus'
        : null;

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const clearHold = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => () => clearHold(), []);

  const startHold = () => {
    if (!onChangeStatus || isDisabledRec) return;
    clearHold();
    longPressedRef.current = false;
    holdTimerRef.current = setTimeout(() => {
      longPressedRef.current = true;
      setMenuOpen(true);
    }, 420);
  };

  const handleClick = () => {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    onClick?.();
  };

  const handleSelectStatus = (nextStatus: PaymentStatus) => {
    setMenuOpen(false);
    onChangeStatus?.(transaction, nextStatus);
  };

  return (
    <div ref={containerRef} className="relative">
      <div
        onClick={handleClick}
        onMouseDown={(e) => {
          if (e.button === 0) startHold();
        }}
        onMouseUp={clearHold}
        onMouseLeave={clearHold}
        onTouchStart={startHold}
        onTouchEnd={clearHold}
        onTouchMove={clearHold}
        onContextMenu={(e) => {
          if (!onChangeStatus || isDisabledRec) return;
          e.preventDefault();
          setMenuOpen((prev) => !prev);
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick?.();
          }
        }}
        className={`flex items-center justify-between w-full px-4 py-3.5 transition-colors text-left cursor-pointer select-none ${
          isDisabledRec
            ? 'bg-sand/45 opacity-60'
            : 'hover:bg-sand/40'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-white relative ${
              isDisabledRec ? 'grayscale' : ''
            }`}
            style={{ backgroundColor: categoryColor }}
          >
            <CategoryIcon name={transaction.category?.icon} size={16} strokeWidth={1.9} />
            {transaction.needs_review && !isDisabledRec && (
              <span
                className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#D4A359] ring-2 ring-cream"
                title="Revisar categoria"
              />
            )}
          </span>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <p
                className={`text-sm font-medium truncate ${
                  isDisabledRec ? 'text-stone line-through' : 'text-bark'
                }`}
              >
                {transaction.description}
              </p>
              {hasInstallment && (
                <span className="px-1.5 py-0.5 rounded-md bg-sand border border-pebble text-[10px] font-medium text-soil shrink-0 tabular-nums">
                  {transaction.installment_number}/{transaction.installment_total}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-stone flex-wrap">
              {subtitleExtra && (
                <>
                  <span className="tabular-nums">{subtitleExtra}</span>
                  <span>•</span>
                </>
              )}
              {isDisabledRec ? (
                <span className="text-stone italic">
                  Recorrência pausada • não entra nas contas
                </span>
              ) : (
                <>
                  {transaction.category?.name && (
                    <span className="truncate">{transaction.category.name}</span>
                  )}
                  {transaction.wallet?.name && !showCasalMeta && (
                    <>
                      {transaction.category?.name && <span>•</span>}
                      <span className="truncate">{transaction.wallet.name}</span>
                    </>
                  )}
                  {transaction.source === 'apple_pay' && (
                    <>
                      {(transaction.category?.name || transaction.wallet?.name) && <span>•</span>}
                      <span className="inline-flex items-center gap-1">
                        <Smartphone size={10} strokeWidth={2} />
                        Apple Pay
                      </span>
                    </>
                  )}
                  {transaction.is_recurring && (
                    <>
                      {(transaction.category?.name ||
                        transaction.wallet?.name ||
                        transaction.source === 'apple_pay') && <span>•</span>}
                      <Repeat size={10} className="text-stone" strokeWidth={1.8} />
                    </>
                  )}
                  {transaction.is_shared && (
                    <>
                      <span>•</span>
                      <span className="value inline-flex items-center gap-0.5 text-moss tabular-nums">
                        <Users size={10} strokeWidth={2} />
                        {showCasalMeta
                          ? `${paidByLabel ? `Pago por ${paidByLabel} • ` : ''}${formatCurrency(transaction.amount / 2, true)} cada`
                          : transaction.shared_total_amount
                            ? `Casal (${formatCurrency(transaction.shared_total_amount, true)})`
                            : '50/50'}
                      </span>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <div className="text-right shrink-0 pl-3 flex flex-col items-end gap-0.5">
          <p
            className={`value text-sm font-semibold tracking-tight tabular-nums ${
              isDisabledRec
                ? 'text-stone line-through'
                : isIncome
                  ? 'text-moss'
                  : 'text-bark'
            }`}
          >
            {isIncome ? '+' : '-'}
            {formatCurrency(transaction.amount, true)}
          </p>
          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            {!isDisabledRec && transaction.due_date && transaction.due_date !== transaction.date && status !== 'paid' && (
              <span className="text-[10px] text-stone tabular-nums">
                {isIncome ? 'Prev.' : 'Venc.'} {formatDateShort(transaction.due_date).slice(0, 5)}
              </span>
            )}
            {!isDisabledRec && isIncome && status !== 'paid' && (
              <button
                type="button"
                onClick={(e) => {
                  if (!onChangeStatus) return;
                  e.stopPropagation();
                  setMenuOpen((prev) => !prev);
                }}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-moss/12 text-[10px] font-medium text-moss hover:bg-moss/20 transition-colors"
                title="Toque para alterar status"
              >
                <Clock size={10} strokeWidth={2} />
                A receber
              </button>
            )}
            {!isDisabledRec && !isIncome && status === 'overdue' && (
              <button
                type="button"
                onClick={(e) => {
                  if (!onChangeStatus) return;
                  e.stopPropagation();
                  setMenuOpen((prev) => !prev);
                }}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-clay/12 text-[10px] font-medium text-clay hover:bg-clay/20 transition-colors"
                title="Toque para marcar como pago"
              >
                <AlertCircle size={10} strokeWidth={2} />
                {transaction.carried_overdue ? 'Vencida (mês anterior)' : 'Vencida'}
              </button>
            )}
            {!isDisabledRec && !isIncome && status === 'upcoming' && (
              <button
                type="button"
                onClick={(e) => {
                  if (!onChangeStatus) return;
                  e.stopPropagation();
                  setMenuOpen((prev) => !prev);
                }}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#D4A359]/18 text-[10px] font-medium text-[#9A6B20] hover:bg-[#D4A359]/28 transition-colors"
                title="Toque para alterar status"
              >
                <CalendarClock size={10} strokeWidth={2} />
                A vencer
              </button>
            )}
            {transaction.time && (
              <span className="text-[11px] text-stone tabular-nums">
                {formatTime(transaction.time)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Hold / Right-click Status Selector Popover */}
      {menuOpen && onChangeStatus && (
        <div className="px-4 pb-3 pt-1 bg-sand/70 border-t border-pebble/80 flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-stone">Status:</span>
          {isIncome ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSelectStatus('paid')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                  status === 'paid'
                    ? 'bg-moss text-white'
                    : 'bg-cream border border-pebble text-bark hover:bg-sand'
                }`}
              >
                <Check size={12} strokeWidth={2.2} />
                <span>Recebido</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectStatus('upcoming')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                  status !== 'paid'
                    ? 'bg-bark text-cream'
                    : 'bg-cream border border-pebble text-bark hover:bg-sand'
                }`}
              >
                <Clock size={12} strokeWidth={2} />
                <span>A receber</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSelectStatus('paid')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                  status === 'paid'
                    ? 'bg-moss text-white'
                    : 'bg-cream border border-pebble text-bark hover:bg-sand'
                }`}
              >
                <Check size={12} strokeWidth={2.2} />
                <span>Pago</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectStatus('upcoming')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                  status === 'upcoming'
                    ? 'bg-[#D4A359] text-white'
                    : 'bg-cream border border-pebble text-bark hover:bg-sand'
                }`}
              >
                <Clock size={12} strokeWidth={2} />
                <span>A vencer</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectStatus('overdue')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                  status === 'overdue'
                    ? 'bg-clay text-white'
                    : 'bg-cream border border-pebble text-bark hover:bg-sand'
                }`}
              >
                <AlertCircle size={12} strokeWidth={2} />
                <span>Vencida</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
