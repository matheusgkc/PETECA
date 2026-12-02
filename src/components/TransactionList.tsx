'use client';

import {
  formatDate,
  formatDateShort,
  formatCurrency,
} from '@/lib/utils';
import type { PaymentStatus, Transaction } from '@/lib/types';
import TransactionItem from './TransactionItem';
import LoadingSkeleton from './LoadingSkeleton';
import EmptyState from './EmptyState';

interface TransactionListProps {
  transactions?: Transaction[];
  onTransactionClick?: (transaction: Transaction) => void;
  onChangeStatus?: (transaction: Transaction, status: PaymentStatus) => void;
  sortOrder?: 'insertion' | 'flat';
  showCasalMeta?: boolean;
}

export default function TransactionList({
  transactions,
  onTransactionClick,
  onChangeStatus,
  sortOrder = 'insertion',
  showCasalMeta = false,
}: TransactionListProps) {
  if (transactions === undefined) {
    return <LoadingSkeleton variant="list" />;
  }

  if (transactions.length === 0) {
    return (
      <EmptyState
        title="Nenhuma transação"
        description="As movimentações deste período aparecerão aqui."
      />
    );
  }

  if (sortOrder === 'flat') {
    return (
      <div className="bg-cream border border-pebble rounded-2xl overflow-hidden divide-y divide-pebble">
        {transactions.map((tx) => (
          <TransactionItem
            key={tx.id}
            transaction={tx}
            onClick={() => onTransactionClick?.(tx)}
            onChangeStatus={onChangeStatus}
            showCasalMeta={showCasalMeta}
            subtitleExtra={formatDateShort(tx.date)}
          />
        ))}
      </div>
    );
  }

  // Group ONLY consecutive transactions with the same date so exact insertion order is always preserved
  const groups: { key: string; date: string; items: Transaction[] }[] = [];
  for (const tx of transactions) {
    const last = groups[groups.length - 1];
    if (last && last.date === tx.date) {
      last.items.push(tx);
    } else {
      groups.push({
        key: `${tx.date}-${groups.length}`,
        date: tx.date,
        items: [tx],
      });
    }
  }

  return (
    <div className="space-y-3">
      {groups.map((group) => {
        const dayTotal = group.items
          .filter((t) => !t.is_disabled_recurring)
          .reduce((acc, t) => acc + (t.type === 'income' ? t.amount : -t.amount), 0);
        const label = formatDate(group.date);

        return (
          <div key={group.key}>
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-stone text-xs font-medium uppercase tracking-wider first-letter:uppercase">
                {label}
              </span>
              <span
                className={`value text-xs font-medium tabular-nums ${
                  dayTotal >= 0 ? 'text-moss' : 'text-clay'
                }`}
              >
                {formatCurrency(dayTotal)}
              </span>
            </div>

            <div className="bg-cream border border-pebble rounded-2xl overflow-hidden divide-y divide-pebble">
              {group.items.map((tx) => (
                <TransactionItem
                  key={tx.id}
                  transaction={tx}
                  onClick={() => onTransactionClick?.(tx)}
                  onChangeStatus={onChangeStatus}
                  showCasalMeta={showCasalMeta}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
