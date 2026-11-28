'use client';

import { groupTransactionsByDate, formatDate, formatCurrency } from '@/lib/utils';
import type { Transaction } from '@/lib/types';
import TransactionItem from './TransactionItem';
import LoadingSkeleton from './LoadingSkeleton';
import EmptyState from './EmptyState';

interface TransactionListProps {
  transactions?: Transaction[];
  onTransactionClick?: (transaction: Transaction) => void;
}

export default function TransactionList({
  transactions,
  onTransactionClick,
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

  const groups = groupTransactionsByDate(transactions) as Record<string, Transaction[]>;
  const sortedDates = Object.keys(groups).sort((a, b) => b.localeCompare(a));

  return (
    <div className="space-y-3">
      {sortedDates.map((date) => {
        const txs = groups[date];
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
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
