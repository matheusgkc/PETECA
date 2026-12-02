'use client';

import { Smartphone, Repeat, Users, Check, Clock, AlertCircle } from 'lucide-react';
import { formatCurrency, formatTime, getPaymentStatus } from '@/lib/utils';
import type { Transaction } from '@/lib/types';
import CategoryIcon from './CategoryIcon';

interface TransactionItemProps {
  transaction: Transaction;
  onClick?: () => void;
  onTogglePaid?: (transaction: Transaction) => void;
  showCasalMeta?: boolean;
  subtitleExtra?: string;
}

export default function TransactionItem({
  transaction,
  onClick,
  onTogglePaid,
  showCasalMeta = false,
  subtitleExtra,
}: TransactionItemProps) {
  const isIncome = transaction.type === 'income';
  const categoryColor = transaction.category?.color ?? '#9C8B7A';
  const hasInstallment =
    transaction.installment_total && transaction.installment_total > 1;
  const status = getPaymentStatus(transaction);

  const paidByLabel =
    transaction.shared_paid_by === 'julia'
      ? 'Julia'
      : transaction.shared_paid_by === 'matheus'
        ? 'Matheus'
        : null;

  const statusConfig =
    status === 'overdue'
      ? {
          label: 'Vencido',
          classes: 'bg-clay/15 text-clay border-clay/30',
          Icon: AlertCircle,
        }
      : status === 'upcoming'
        ? {
            label: 'A vencer',
            classes: 'bg-[#D4A359]/15 text-[#9A6B20] border-[#D4A359]/40',
            Icon: Clock,
          }
        : {
            label: isIncome ? 'Recebido' : 'Pago',
            classes: 'bg-moss/10 text-moss border-moss/25',
            Icon: Check,
          };

  const StatusIcon = statusConfig.Icon;

  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      className="flex items-center justify-between w-full px-4 py-3.5 hover:bg-sand/40 transition-colors text-left cursor-pointer"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span
          className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-white relative"
          style={{ backgroundColor: categoryColor }}
        >
          <CategoryIcon name={transaction.category?.icon} size={16} strokeWidth={1.9} />
          {transaction.needs_review && (
            <span
              className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#D4A359] ring-2 ring-cream"
              title="Revisar categoria"
            />
          )}
        </span>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <p className="text-bark font-medium text-sm truncate">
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
                <span className="inline-flex items-center gap-0.5 text-moss tabular-nums">
                  <Users size={10} strokeWidth={2} />
                  {showCasalMeta
                    ? `${paidByLabel ? `Pago por ${paidByLabel} • ` : ''}${formatCurrency(transaction.amount / 2, true)} cada`
                    : transaction.shared_total_amount
                      ? `Casal (${formatCurrency(transaction.shared_total_amount, true)})`
                      : '50/50'}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="text-right shrink-0 pl-3 flex flex-col items-end gap-1">
        <p
          className={`value text-sm font-semibold tracking-tight tabular-nums ${
            isIncome ? 'text-moss' : 'text-bark'
          }`}
        >
          {isIncome ? '+' : '-'}
          {formatCurrency(transaction.amount, true)}
        </p>
        <div className="flex items-center gap-1.5">
          {onTogglePaid ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePaid(transaction);
              }}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium transition-opacity hover:opacity-80 ${statusConfig.classes}`}
              title="Toque para alternar pago / pendente"
            >
              <StatusIcon size={9} strokeWidth={2.3} />
              <span>{statusConfig.label}</span>
            </button>
          ) : (
            status !== 'paid' && (
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium ${statusConfig.classes}`}
              >
                <StatusIcon size={9} strokeWidth={2.3} />
                <span>{statusConfig.label}</span>
              </span>
            )
          )}
          {transaction.time && (
            <span className="text-[11px] text-stone tabular-nums">
              {formatTime(transaction.time)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
