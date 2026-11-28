'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { format, subDays } from 'date-fns';
import { Settings, User } from 'lucide-react';
import PeriodSelector from '@/components/PeriodSelector';
import BalanceCard from '@/components/BalanceCard';
import QuickActions from '@/components/QuickActions';
import TransactionList from '@/components/TransactionList';
import TrendLineChart from '@/components/TrendLineChart';
import TransactionModal from '@/components/TransactionModal';
import EyeToggle from '@/components/EyeToggle';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import GrowingTreeBanner from '@/components/GrowingTreeBanner';
import { Transaction, PeriodFilter } from '@/lib/types';
import { getPeriodDates } from '@/lib/utils';

export default function Dashboard() {
  const [period, setPeriod] = useState<PeriodFilter>({
    type: 'month',
    ...getPeriodDates('month'),
  });
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [trendData, setTrendData] = useState<{ date: string; balance: number }[]>([]);
  const [overallBalance, setOverallBalance] = useState<number>(0);
  const [treeGoal, setTreeGoal] = useState<number>(15000);
  const [currentUserName, setCurrentUserName] = useState<string>('');
  const [treeLoading, setTreeLoading] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [transactionType, setTransactionType] = useState<'income' | 'expense'>('expense');
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | undefined>(undefined);

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/transactions?startDate=${period.startDate}&endDate=${period.endDate}`
      );
      if (res.ok) {
        const data = await res.json();
        const list: Transaction[] = Array.isArray(data)
          ? data
          : data.transactions || [];
        setTransactions(list.map((t) => ({ ...t, amount: Number(t.amount) })));
      }
    } catch (err) {
      console.error('Erro ao buscar transações:', err);
    } finally {
      setLoading(false);
    }
  }, [period.startDate, period.endDate]);

  const fetchOverallBalance = useCallback(async () => {
    try {
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      const res = await fetch(`/api/transactions?endDate=${todayStr}`);
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.summary?.balance === 'number') {
          setOverallBalance(data.summary.balance);
        } else {
          const list: Transaction[] = Array.isArray(data)
            ? data
            : data.transactions || [];
          const total = list.reduce(
            (acc, t) => acc + (t.type === 'income' ? Number(t.amount) : -Number(t.amount)),
            0
          );
          setOverallBalance(total);
        }
      }
    } catch (err) {
      console.error('Erro ao buscar saldo acumulado:', err);
    } finally {
      setTreeLoading(false);
    }
  }, []);

  const fetchTrendData = useCallback(async () => {
    try {
      const end = new Date();
      const start = subDays(end, 30);
      const res = await fetch(
        `/api/transactions?startDate=${format(start, 'yyyy-MM-dd')}&endDate=${format(end, 'yyyy-MM-dd')}`
      );
      if (res.ok) {
        const json = await res.json();
        const data: Transaction[] = (
          Array.isArray(json) ? json : json.transactions || []
        ).map((t: Transaction) => ({ ...t, amount: Number(t.amount) }));

        const dailyMap: Record<string, number> = {};
        for (let i = 0; i <= 30; i++) {
          const d = format(subDays(end, 30 - i), 'yyyy-MM-dd');
          dailyMap[d] = 0;
        }
        data.forEach((t) => {
          const d = t.date;
          if (dailyMap[d] !== undefined) {
            dailyMap[d] += t.type === 'income' ? t.amount : -t.amount;
          }
        });

        let acc = 0;
        const trend = Object.entries(dailyMap)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([date, val]) => {
            acc += val;
            return { date, balance: acc };
          });
        setTrendData(trend);
      }
    } catch (err) {
      console.error('Erro ao buscar tendência:', err);
    }
  }, []);

  const fetchTreeGoal = useCallback(async () => {
    try {
      const res = await fetch('/api/settings/goal');
      if (res.ok) {
        const data = await res.json();
        const serverGoal = Number(data?.goal);
        if (Number.isFinite(serverGoal) && serverGoal > 0) {
          setTreeGoal(serverGoal);
        }
      }
    } catch (err) {
      console.error('Erro ao buscar meta:', err);
    }
  }, []);

  const fetchCurrentUser = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        if (data?.user?.displayName) {
          setCurrentUserName(data.user.displayName);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  useEffect(() => {
    fetchTrendData();
  }, [fetchTrendData]);

  useEffect(() => {
    fetchOverallBalance();
  }, [fetchOverallBalance]);

  useEffect(() => {
    fetchTreeGoal();
  }, [fetchTreeGoal]);

  useEffect(() => {
    fetchCurrentUser();
  }, [fetchCurrentUser]);

  const handlePeriodChange = (newPeriod: PeriodFilter) => {
    setPeriod(newPeriod);
  };

  const handleNewTransaction = (type: 'income' | 'expense') => {
    setSelectedTransaction(undefined);
    setTransactionType(type);
    setIsModalOpen(true);
  };

  const handleEditTransaction = (tx: Transaction) => {
    setSelectedTransaction(tx);
    setTransactionType(tx.type);
    setIsModalOpen(true);
  };

  const handleTransactionSaved = () => {
    setIsModalOpen(false);
    setSelectedTransaction(undefined);
    fetchTransactions();
    fetchTrendData();
    fetchOverallBalance();
  };

  const totals = transactions.reduce(
    (acc, t) => {
      if (t.type === 'income') acc.income += Number(t.amount);
      else acc.expense += Number(t.amount);
      return acc;
    },
    { income: 0, expense: 0 }
  );

  return (
    <div className="space-y-5 py-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center">
          <img
            src="/logos/logoaplicativo.png?v=4"
            alt="PETECA"
            width={40}
            height={40}
            className="w-10 h-10 object-contain block"
          />
          <h1 className="sr-only">PETECA</h1>
        </div>
        <div className="flex items-center gap-2">
          {currentUserName && (
            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-cream border border-pebble text-xs font-medium text-bark hover:bg-sand/50 transition-colors"
              title="Conta conectada"
            >
              <User size={14} className="text-moss" strokeWidth={1.9} />
              <span>{currentUserName}</span>
            </Link>
          )}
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

      {/* Growing Tree */}
      <GrowingTreeBanner balance={overallBalance} goal={treeGoal} loading={treeLoading} />

      {/* Period Selector */}
      <PeriodSelector period={period} onChange={handlePeriodChange} />

      {/* Balance Card */}
      {loading ? (
        <LoadingSkeleton type="card" />
      ) : (
        <BalanceCard
          income={totals.income}
          expense={totals.expense}
          balance={totals.income - totals.expense}
          showToggle={false}
        />
      )}

      {/* Quick Actions */}
      <QuickActions onNewTransaction={handleNewTransaction} />

      {/* Trend Chart */}
      {trendData.length > 0 && <TrendLineChart data={trendData} />}

      {/* Latest Transactions */}
      <div>
        <div className="flex justify-between items-center mb-2.5">
          <p className="text-stone text-xs font-medium uppercase tracking-wider">Últimas transações</p>
          <Link
            href="/transactions"
            className="text-moss text-xs font-medium hover:text-bark transition-colors"
          >
            Ver todas
          </Link>
        </div>
        {loading ? (
          <LoadingSkeleton type="list" count={5} />
        ) : (
          <TransactionList
            transactions={transactions.slice(0, 10)}
            onTransactionClick={handleEditTransaction}
          />
        )}
      </div>

      {/* Transaction Modal */}
      <TransactionModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedTransaction(undefined);
        }}
        transaction={selectedTransaction}
        type={transactionType}
        onSaved={handleTransactionSaved}
      />
    </div>
  );
}
