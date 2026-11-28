'use client';

import { Smartphone, Repeat } from 'lucide-react';
import { formatCurrency, formatTime } from '@/lib/utils';
import type { Transaction } from '@/lib/types';
import CategoryIcon from './CategoryIcon';

interface TransactionItemProps {
  transaction: Transaction;
  onClick?: () => void;
}

export default function TransactionItem({ transaction, onClick }: TransactionItemProps) {
  const isIncome = transaction.type === 'income';
  const categoryColor = transaction.category?.color ?? '#9C8B7A';

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center justify-between w-full px-4 py-3.5 hover:bg-sand/40 transition-colors text-left"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span
          className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-white"
          style={{ backgroundColor: categoryColor }}
        >
          <CategoryIcon name={transaction.category?.icon} size={16} strokeWidth={1.9} />
        </span>

        <div className="min-w-0">
          <p className="text-bark font-medium text-sm truncate">
            {transaction.description}
          </p>
          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-stone">
            {transaction.category?.name && (
              <span className="truncate">{transaction.category.name}</span>
            )}
            {transaction.source === 'apple_pay' && (
              <>
                {transaction.category?.name && <span>•</span>}
                <span className="inline-flex items-center gap-1">
                  <Smartphone size={10} strokeWidth={2} />
                  Apple Pay
                </span>
              </>
            )}
            {transaction.is_recurring && (
              <>
                {(transaction.category?.name || transaction.source === 'apple_pay') && <span>•</span>}
                <Repeat size={10} className="text-stone" strokeWidth={1.8} />
              </>
            )}
          </div>
        </div>
      </div>

      <div className="text-right shrink-0 pl-3">
        <p
          className={`value text-sm font-semibold tracking-tight tabular-nums ${
            isIncome ? 'text-moss' : 'text-bark'
          }`}
        >
          {isIncome ? '+' : '-'}
          {formatCurrency(transaction.amount, true)}
        </p>
        {transaction.time && (
          <p className="text-[11px] text-stone mt-0.5 tabular-nums">
            {formatTime(transaction.time)}
          </p>
        )}
      </div>
    </button>
  );
}
