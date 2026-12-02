'use client';

import {
  groupTransactionsByDate,
  formatDate,
  formatDateShort,
  formatCurrency,
} from '@/lib/utils';
import type { Transaction } from '@/lib/types';
import TransactionItem from './TransactionItem';
import LoadingSkeleton from './LoadingSkeleton';
import EmptyState from './EmptyState';

interface TransactionListProps {
  transactions?: Transaction[];
  onTransactionClick?: (transaction: Transaction) => void;
  onTogglePaid?: (transaction: Transaction) => void;
  sortOrder?: 'date_desc' | 'date_asc' | 'flat';
  showCasalMeta?: boolean;
}

export default function TransactionList({
  transactions,
  onTransactionClick,
  onTogglePaid,
  sortOrder = 'date_desc',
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
            onTogglePaid={onTogglePaid}
            showCasalMeta={showCasalMeta}
            subtitleExtra={formatDateShort(tx.date)}
          />
        ))}
      </div>
    );
  }

  const groups = groupTransactionsByDate(transactions);
  const sortedDates = Object.keys(groups).sort((a, b) => {
    if (a === b) return 0;
    if (sortOrder === 'date_asc') {
      return a < b ? -1 : 1;
    }
    return a < b ? 1 : -1;
  });

  return (
    <div className="space-y-3">
      {sortedDates.map((date) => {
        const txs = [...groups[date]].sort((a, b) =>
          (b.time || '').localeCompare(a.time || '')
        );
        const dayTotal = txs.reduce((acc, t) => {
          return acc + (t.type === 'income' ? t.amount : -t.amount);
        }, 0);
        const label = formatDate(date);

        return (
          <div key={date}>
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
              {txs.map((tx) => (
                <TransactionItem
                  key={tx.id}
                  transaction={tx}
                  onClick={() => onTransactionClick?.(tx)}
                  onTogglePaid={onTogglePaid}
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
