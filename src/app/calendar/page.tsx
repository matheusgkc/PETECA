'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { format, startOfMonth, endOfMonth, addMonths, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, Plus, Settings } from 'lucide-react';
import CalendarView from '@/components/CalendarView';
import TransactionItem from '@/components/TransactionItem';
import TransactionModal from '@/components/TransactionModal';
import { IncomeExpenseChart } from '@/components/Charts';
import EyeToggle from '@/components/EyeToggle';
import BranchIcon from '@/components/BranchIcon';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import { Transaction, DaySummary } from '@/lib/types';
import { formatCurrency } from '@/lib/utils';
import {
  getCached,
  setCached,
  recordCategorySuggestions,
} from '@/lib/client-cache';

export default function CalendarPage() {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | undefined>(undefined);

  const isCurrentMonth =
    format(currentMonth, 'yyyy-MM') === format(new Date(), 'yyyy-MM');

  const fetchTransactions = useCallback(async () => {
    const start = format(startOfMonth(currentMonth), 'yyyy-MM-dd');
    const end = format(endOfMonth(currentMonth), 'yyyy-MM-dd');
    const cacheKey = `cal:${start}:${end}`;
    const cached = getCached<Transaction[]>(cacheKey);
    if (cached) {
      setTransactions(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    try {
      const res = await fetch(`/api/transactions?startDate=${start}&endDate=${end}`);
      if (res.ok) {
        const data = await res.json();
        const rawList: Transaction[] = Array.isArray(data)
          ? data
          : data.transactions || [];
        const list = rawList.map((t) => ({ ...t, amount: Number(t.amount) }));
        setTransactions(list);
        setCached(cacheKey, list);
        recordCategorySuggestions(list);
      }
    } catch (err) {
      console.error('Erro ao buscar transações:', err);
    } finally {
      setLoading(false);
    }
  }, [currentMonth]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const daySummaries = useMemo<DaySummary[]>(() => {
    const map: Record<string, DaySummary> = {};
    transactions.forEach((t) => {
      if (!map[t.date]) {
        map[t.date] = { date: t.date, income: 0, expense: 0, transactions: [] };
      }
      if (!t.is_disabled_recurring) {
        if (t.type === 'income') map[t.date].income += t.amount;
        else map[t.date].expense += t.amount;
      }
      map[t.date].transactions.push(t);
    });
    return Object.values(map).sort((a, b) => a.date.localeCompare(b.date));
  }, [transactions]);

  const selectedDayTransactions = useMemo(() => {
    return transactions.filter((t) => t.date === selectedDate);
  }, [transactions, selectedDate]);

  const monthTotals = useMemo(() => {
    const countable = transactions.filter((t) => !t.is_disabled_recurring);
    const income = countable
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);
    const expense = countable
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);
    return { income, expense, balance: income - expense };
  }, [transactions]);

  const chartData = useMemo(() => {
    return daySummaries.map((ds) => ({
      label: format(new Date(ds.date + 'T00:00:00'), 'dd'),
      income: ds.income,
      expense: ds.expense,
    }));
  }, [daySummaries]);

  const dayIncome = selectedDayTransactions
    .filter((t) => !t.is_disabled_recurring && t.type === 'income')
    .reduce((s, t) => s + t.amount, 0);
  const dayExpense = selectedDayTransactions
    .filter((t) => !t.is_disabled_recurring && t.type === 'expense')
    .reduce((s, t) => s + t.amount, 0);

  return (
    <div className="space-y-5 py-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="font-display text-bark text-2xl font-medium tracking-tight">Calendário</h1>
        <div className="flex items-center gap-1.5">
          <EyeToggle />
          <Link
            href="/settings"
            className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
            aria-label="Configurações"
            title="Configurações"
          >
            <Settings size={18} strokeWidth={1.8} />
          </Link>
        </div>
      </div>

      {/* Month Navigation */}
      <div className="flex justify-between items-center">
        <button
          type="button"
          onClick={() => setCurrentMonth((prev) => subMonths(prev, 1))}
          className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
          aria-label="Mês anterior"
        >
          <ChevronLeft className="w-4 h-4" strokeWidth={2} />
        </button>
        <div className="flex items-center gap-2">
          <h2 className="text-bark font-semibold capitalize">
            {format(currentMonth, 'MMMM yyyy', { locale: ptBR })}
          </h2>
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCurrentMonth(now);
                setSelectedDate(format(now, 'yyyy-MM-dd'));
              }}
              className="px-2 py-0.5 rounded-lg bg-moss/12 text-moss hover:bg-moss hover:text-white text-[10px] font-semibold transition-colors"
            >
              Atual
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setCurrentMonth((prev) => addMonths(prev, 1))}
          className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
          aria-label="Próximo mês"
        >
          <ChevronRight className="w-4 h-4" strokeWidth={2} />
        </button>
      </div>

      {/* Summary Strip */}
      <div className="bg-cream border border-pebble rounded-2xl grid grid-cols-3 divide-x divide-pebble overflow-hidden">
        <div className="px-3 py-3 text-center">
          <p className="text-stone text-xs mb-0.5 inline-flex items-center justify-center gap-1">
            <BranchIcon type="income" size={13} className="text-moss" />
            <span>Entradas</span>
          </p>
          <p className="value text-moss font-semibold text-sm tabular-nums truncate">
            {formatCurrency(monthTotals.income, true)}
          </p>
        </div>
        <div className="px-3 py-3 text-center">
          <p className="text-stone text-xs mb-0.5 inline-flex items-center justify-center gap-1">
            <BranchIcon type="expense" size={13} className="text-clay" />
            <span>Saídas</span>
          </p>
          <p className="value text-clay font-semibold text-sm tabular-nums truncate">
            {formatCurrency(monthTotals.expense, true)}
          </p>
        </div>
        <div className="px-3 py-3 text-center">
          <p className="text-stone text-xs mb-0.5">Saldo</p>
          <p
            className={`value font-semibold text-sm tabular-nums truncate ${
              monthTotals.balance >= 0 ? 'text-moss' : 'text-clay'
            }`}
          >
            {formatCurrency(monthTotals.balance)}
          </p>
        </div>
      </div>

      {/* Calendar View */}
      {loading ? (
        <LoadingSkeleton type="card" />
      ) : (
        <CalendarView
          currentMonth={currentMonth}
          daySummaries={daySummaries}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
        />
      )}

      {/* Selected Day Transactions */}
      <div className="bg-cream border border-pebble rounded-2xl overflow-hidden">
        <div className="px-4 pt-4 pb-3 border-b border-pebble">
          <div className="flex items-center justify-between gap-2">
            <p className="text-bark font-medium text-sm">
              {format(new Date(selectedDate + 'T00:00:00'), "dd 'de' MMMM", { locale: ptBR })}
            </p>
            <div className="flex items-center gap-2.5 text-xs">
              <span className="value text-moss font-medium tabular-nums">
                +{formatCurrency(dayIncome, true)}
              </span>
              <span className="value text-clay font-medium tabular-nums">
                -{formatCurrency(dayExpense, true)}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedTransaction(undefined);
                  setIsModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-bark hover:bg-soil text-cream text-[11px] font-medium transition-colors"
                title="Lançar nesta data"
              >
                <Plus size={12} strokeWidth={2.2} />
                <span>Lançar</span>
              </button>
            </div>
          </div>
        </div>
        {selectedDayTransactions.length === 0 ? (
          <div className="p-6 text-center">
            <p className="text-stone text-xs">Nenhuma transação neste dia</p>
          </div>
        ) : (
          <div className="divide-y divide-pebble">
            {selectedDayTransactions.map((tx) => (
              <TransactionItem
                key={tx.id}
                transaction={tx}
                onClick={() => {
                  setSelectedTransaction(tx);
                  setIsModalOpen(true);
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Income vs Expense Chart */}
      {chartData.length > 0 && <IncomeExpenseChart data={chartData} />}

      {/* Transaction Modal */}
      <TransactionModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedTransaction(undefined);
        }}
        transaction={selectedTransaction}
        defaultDate={selectedDate}
        onSaved={() => {
          setIsModalOpen(false);
          setSelectedTransaction(undefined);
          fetchTransactions();
        }}
      />
    </div>
  );
}
