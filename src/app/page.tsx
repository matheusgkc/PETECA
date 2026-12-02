'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  format,
  parseISO,
  startOfMonth,
  endOfMonth,
  subMonths,
  addMonths,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Settings,
  User,
  Smartphone,
  CreditCard,
  Wallet as WalletIcon,
  Plus,
  Trash2,
  AlertTriangle,
  CalendarClock,
  ArrowDownLeft,
  ChevronRight,
  Leaf,
  Sprout,
} from 'lucide-react';
import PeriodSelector from '@/components/PeriodSelector';
import BalanceCard from '@/components/BalanceCard';
import QuickActions from '@/components/QuickActions';
import TransactionList from '@/components/TransactionList';
import MonthlyPulseChart from '@/components/MonthlyPulseChart';
import TransactionModal from '@/components/TransactionModal';
import BalanceCheckModal from '@/components/BalanceCheckModal';
import PendingDetailsModal, { PendingModalKind } from '@/components/PendingDetailsModal';
import EyeToggle from '@/components/EyeToggle';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import GrowingTreeBanner, { getStageForBalance } from '@/components/GrowingTreeBanner';
import { usePrivacy } from '@/contexts/PrivacyContext';
import { Transaction, PeriodFilter, Wallet, SavingsGoal, PaymentStatus } from '@/lib/types';
import { getPeriodDates, formatCurrency, getPaymentStatus } from '@/lib/utils';

export default function Dashboard() {
  const [period, setPeriod] = useState<PeriodFilter>({
    type: 'month',
    ...getPeriodDates('month'),
  });
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [reviewQueue, setReviewQueue] = useState<Transaction[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [monthlyChartData, setMonthlyChartData] = useState<
    { label: string; income: number; expense: number }[]
  >([]);
  const [overallBalance, setOverallBalance] = useState<number>(0);
  const [treeGoal, setTreeGoal] = useState<number>(15000);
  const [currentUserName, setCurrentUserName] = useState<string>('');
  const [treeLoading, setTreeLoading] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBalanceCheckOpen, setIsBalanceCheckOpen] = useState(false);
  const [pendingModalKind, setPendingModalKind] = useState<PendingModalKind | null>(null);
  const [selectedTreeGoalId, setSelectedTreeGoalId] = useState<string>('all');
  const [transactionType, setTransactionType] = useState<'income' | 'expense'>('expense');
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | undefined>(undefined);

  // Caixinhas UI states
  const [showNewGoalForm, setShowNewGoalForm] = useState(false);
  const [newGoalName, setNewGoalName] = useState('');
  const [newGoalTarget, setNewGoalTarget] = useState('');
  const [newGoalInitial, setNewGoalInitial] = useState('');
  const [activeGoalAdjustId, setActiveGoalAdjustId] = useState<string | null>(null);
  const [goalAdjustAmount, setGoalAdjustAmount] = useState('');
  const [savingGoalOp, setSavingGoalOp] = useState(false);

  const { valuesHidden } = usePrivacy();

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

  const fetchReviewQueue = useCallback(async () => {
    try {
      const res = await fetch('/api/transactions?needs_review=true');
      if (res.ok) {
        const data = await res.json();
        const list: Transaction[] = Array.isArray(data)
          ? data
          : data.transactions || [];
        setReviewQueue(list.map((t) => ({ ...t, amount: Number(t.amount) })));
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchWallets = useCallback(async () => {
    try {
      const res = await fetch('/api/wallets');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setWallets(data);
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchGoals = useCallback(async () => {
    try {
      const res = await fetch('/api/goals');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setGoals(data);
      }
    } catch {
      // ignore
    }
  }, []);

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
          const total = list
            .filter((t) => !t.is_disabled_recurring)
            .reduce(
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

  const fetchMonthlyChartData = useCallback(async () => {
    try {
      const anchor = parseISO(period.startDate);
      const months = [-3, -2, -1, 0, 1].map((offset) => {
        const dt = offset < 0 ? subMonths(anchor, -offset) : addMonths(anchor, offset);
        return {
          key: format(dt, 'yyyy-MM'),
          label: format(dt, 'MMM', { locale: ptBR }).replace('.', ''),
        };
      });
      const rangeStart = format(startOfMonth(subMonths(anchor, 3)), 'yyyy-MM-dd');
      const rangeEnd = format(endOfMonth(addMonths(anchor, 1)), 'yyyy-MM-dd');

      const res = await fetch(
        `/api/transactions?startDate=${rangeStart}&endDate=${rangeEnd}`
      );
      if (res.ok) {
        const json = await res.json();
        const data: Transaction[] = (
          Array.isArray(json) ? json : json.transactions || []
        ).map((t: Transaction) => ({ ...t, amount: Number(t.amount) }));

        const buckets: Record<string, { income: number; expense: number }> = {};
        for (const m of months) {
          buckets[m.key] = { income: 0, expense: 0 };
        }
        data
          .filter((t) => !t.is_disabled_recurring)
          .forEach((t) => {
            const monthKey = t.date.slice(0, 7);
            if (!buckets[monthKey]) return;
            if (t.type === 'income') buckets[monthKey].income += t.amount;
            else buckets[monthKey].expense += t.amount;
          });

        setMonthlyChartData(
          months.map((m) => ({
            label: m.label.charAt(0).toUpperCase() + m.label.slice(1),
            income: Math.round(buckets[m.key].income * 100) / 100,
            expense: Math.round(buckets[m.key].expense * 100) / 100,
          }))
        );
      }
    } catch (err) {
      console.error('Erro ao buscar comparativo mensal:', err);
    }
  }, [period.startDate]);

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
    fetchMonthlyChartData();
  }, [fetchMonthlyChartData]);

  useEffect(() => {
    fetchOverallBalance();
    fetchTreeGoal();
    fetchCurrentUser();
    fetchReviewQueue();
    fetchWallets();
    fetchGoals();
  }, [
    fetchOverallBalance,
    fetchTreeGoal,
    fetchCurrentUser,
    fetchReviewQueue,
    fetchWallets,
    fetchGoals,
  ]);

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
    fetchMonthlyChartData();
    fetchOverallBalance();
    fetchReviewQueue();
    fetchWallets();
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(newGoalTarget.replace(',', '.'));
    const initial = parseFloat(newGoalInitial.replace(',', '.') || '0') || 0;
    if (!newGoalName.trim() || !Number.isFinite(target) || target <= 0) return;

    setSavingGoalOp(true);
    try {
      const res = await fetch('/api/goals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newGoalName.trim(),
          target_amount: target,
          current_amount: initial,
        }),
      });
      if (res.ok) {
        setNewGoalName('');
        setNewGoalTarget('');
        setNewGoalInitial('');
        setShowNewGoalForm(false);
        fetchGoals();
      }
    } finally {
      setSavingGoalOp(false);
    }
  };

  const handleAdjustGoal = async (goalId: string, sign: 1 | -1) => {
    const val = parseFloat(goalAdjustAmount.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) return;

    setSavingGoalOp(true);
    try {
      const res = await fetch(`/api/goals/${goalId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delta: sign * val }),
      });
      if (res.ok) {
        setGoalAdjustAmount('');
        setActiveGoalAdjustId(null);
        fetchGoals();
      }
    } finally {
      setSavingGoalOp(false);
    }
  };

  const handleDeleteGoal = async (goalId: string) => {
    setSavingGoalOp(true);
    try {
      const res = await fetch(`/api/goals/${goalId}`, { method: 'DELETE' });
      if (res.ok) {
        if (selectedTreeGoalId === goalId) setSelectedTreeGoalId('all');
        fetchGoals();
      }
    } finally {
      setSavingGoalOp(false);
    }
  };

  const todayStr = format(new Date(), 'yyyy-MM-dd');

  const fullTotals = useMemo(() => {
    const countable = transactions.filter((t) => !t.is_disabled_recurring);
    return countable.reduce(
      (acc, t) => {
        if (t.type === 'income') acc.income += Number(t.amount);
        else acc.expense += Number(t.amount);
        return acc;
      },
      { income: 0, expense: 0 }
    );
  }, [transactions]);

  const activeWallets = useMemo(
    () => wallets.filter((w) => w.is_active !== false),
    [wallets]
  );

  const dueSummary = useMemo(() => {
    let overdueCount = 0;
    let overdueTotal = 0;
    let upcomingCount = 0;
    let upcomingTotal = 0;
    let receivableCount = 0;
    let receivableTotal = 0;
    for (const t of transactions) {
      if (t.is_disabled_recurring) continue;
      const st = getPaymentStatus(t, todayStr);
      const amt = Number(t.amount);
      if (t.type === 'income') {
        if (st !== 'paid') {
          receivableCount++;
          receivableTotal += amt;
        }
      } else {
        if (st === 'overdue') {
          overdueCount++;
          overdueTotal += amt;
        } else if (st === 'upcoming') {
          upcomingCount++;
          upcomingTotal += amt;
        }
      }
    }
    return {
      overdueCount,
      overdueTotal,
      upcomingCount,
      upcomingTotal,
      receivableCount,
      receivableTotal,
    };
  }, [transactions, todayStr]);

  const handleChangeStatus = async (tx: Transaction, nextStatus: PaymentStatus) => {
    if (tx.id.startsWith('projected:')) {
      await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: tx.type,
          amount: tx.amount,
          description: tx.description,
          category_id: tx.category_id,
          wallet_id: tx.wallet_id || null,
          date: tx.date,
          due_date: tx.due_date || null,
          is_fixed: tx.is_fixed,
          is_recurring: true,
          recurrence_interval: tx.recurrence_interval || 'monthly',
          skip_template_sync: true,
          is_paid: nextStatus === 'paid',
          payment_status: nextStatus,
          source: 'recurring',
          notes: tx.notes,
        }),
      });
      handleTransactionSaved();
      return;
    }

    await fetch('/api/transactions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: tx.id,
        is_paid: nextStatus === 'paid',
        payment_status: nextStatus,
      }),
    });
    handleTransactionSaved();
  };

  return (
    <div className="space-y-5 py-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center">
          <img
            src="/logos/logoaplicativo.png?v=5"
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

      {/* Apple Pay Review Banner */}
      {reviewQueue.length > 0 && (
        <button
          type="button"
          onClick={() => handleEditTransaction(reviewQueue[0])}
          className="w-full bg-cream border border-[#D4A359]/60 rounded-2xl p-3.5 flex items-center justify-between gap-3 text-left hover:bg-sand/40 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#D4A359]/20 text-bark flex items-center justify-center shrink-0">
              <Smartphone size={16} strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-bark">
                {reviewQueue.length === 1
                  ? '1 compra do Apple Pay para revisar'
                  : `${reviewQueue.length} compras do Apple Pay para revisar`}
              </p>
              <p className="text-[11px] text-stone truncate">
                Toque para confirmar a categoria de {reviewQueue[0].description}
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-bark text-cream text-[11px] font-medium shrink-0">
            Revisar
          </span>
        </button>
      )}

      {/* Growing Tree (combinado com as Caixinhas como sementes) */}
      <GrowingTreeBanner
        balance={overallBalance}
        goal={treeGoal}
        goals={goals}
        selectedGoalId={selectedTreeGoalId}
        onSelectGoal={setSelectedTreeGoalId}
        onPlantSeed={() => setShowNewGoalForm(true)}
        loading={treeLoading}
      />

      {/* Period Selector */}
      <PeriodSelector period={period} onChange={handlePeriodChange} />

      {/* Balance Card */}
      {loading ? (
        <LoadingSkeleton type="card" />
      ) : (
        <BalanceCard
          income={fullTotals.income}
          expense={fullTotals.expense}
          balance={fullTotals.income - fullTotals.expense}
          showToggle={false}
        />
      )}

      {/* Quick Actions */}
      <QuickActions onNewTransaction={handleNewTransaction} />

      {/* Pendências (Vencidas, A vencer, A receber + Balanço em formato folha) */}
      {!loading &&
        dueSummary.overdueCount + dueSummary.upcomingCount + dueSummary.receivableCount >
          0 && (
        <div className="space-y-2.5">
          <p className="text-stone text-xs font-medium uppercase tracking-wider px-0.5">
            Pendências
          </p>

          {/* Balanço de contas (fundo limpo sem degradê) */}
          <button
            type="button"
            onClick={() => setIsBalanceCheckOpen(true)}
            className="w-full bg-cream border border-pebble rounded-2xl p-4 shadow-sm hover:bg-sand/40 transition-colors text-left group"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md bg-moss text-white flex items-center justify-center shrink-0">
                  <Leaf size={19} strokeWidth={1.9} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-bark">
                    Balanço de contas
                  </p>
                  <p className="text-[11px] text-stone truncate">
                    Deslize para marcar pago ou pendente
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-bark group-hover:bg-soil text-cream text-xs font-medium shrink-0 transition-colors tabular-nums">
                <span>
                  {dueSummary.overdueCount + dueSummary.upcomingCount + dueSummary.receivableCount}
                </span>
                <ChevronRight size={14} strokeWidth={2.2} />
              </span>
            </div>
          </button>

          {/* Pendências Summary Tiles (abrem modal direto na Tela Inicial) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {dueSummary.overdueCount > 0 && (
              <button
                type="button"
                onClick={() => setPendingModalKind('overdue')}
                className="bg-clay/10 border border-clay/30 hover:bg-clay/15 rounded-2xl p-3.5 flex sm:flex-col items-center sm:items-start justify-between gap-2 transition-colors text-left"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-clay/15 text-clay flex items-center justify-center shrink-0">
                    <AlertTriangle size={15} strokeWidth={2} />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-bark">Contas vencidas</p>
                    <p className="text-[10px] text-clay">
                      {dueSummary.overdueCount}{' '}
                      {dueSummary.overdueCount === 1 ? 'conta' : 'contas'}
                    </p>
                  </div>
                </div>
                <p className="value text-sm sm:text-base font-semibold text-clay tabular-nums">
                  {valuesHidden ? '••••' : formatCurrency(dueSummary.overdueTotal, true)}
                </p>
              </button>
            )}

            {dueSummary.upcomingCount > 0 && (
              <button
                type="button"
                onClick={() => setPendingModalKind('upcoming')}
                className="bg-[#D4A359]/12 border border-[#D4A359]/35 hover:bg-[#D4A359]/18 rounded-2xl p-3.5 flex sm:flex-col items-center sm:items-start justify-between gap-2 transition-colors text-left"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#D4A359]/20 text-[#9A6B20] flex items-center justify-center shrink-0">
                    <CalendarClock size={15} strokeWidth={2} />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-bark">Contas a vencer</p>
                    <p className="text-[10px] text-stone">
                      {dueSummary.upcomingCount}{' '}
                      {dueSummary.upcomingCount === 1 ? 'conta' : 'contas'}
                    </p>
                  </div>
                </div>
                <p className="value text-sm sm:text-base font-semibold text-[#9A6B20] tabular-nums">
                  {valuesHidden ? '••••' : formatCurrency(dueSummary.upcomingTotal, true)}
                </p>
              </button>
            )}

            {dueSummary.receivableTotal > 0 && (
              <button
                type="button"
                onClick={() => setPendingModalKind('receivable')}
                className="bg-moss/10 border border-moss/30 hover:bg-moss/15 rounded-2xl p-3.5 flex sm:flex-col items-center sm:items-start justify-between gap-2 transition-colors text-left"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-moss/15 text-moss flex items-center justify-center shrink-0">
                    <ArrowDownLeft size={15} strokeWidth={2} />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-bark">Entradas a receber</p>
                    <p className="text-[10px] text-stone">
                      {dueSummary.receivableCount}{' '}
                      {dueSummary.receivableCount === 1 ? 'prevista' : 'previstas'}
                    </p>
                  </div>
                </div>
                <p className="value text-sm sm:text-base font-semibold text-moss tabular-nums">
                  {valuesHidden ? '••••' : `+${formatCurrency(dueSummary.receivableTotal, true)}`}
                </p>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Wallets Strip */}
      {activeWallets.length > 0 && (
        <div>
          <div className="flex justify-between items-center mb-2.5">
            <p className="text-stone text-xs font-medium uppercase tracking-wider">
              Contas e cartões
            </p>
            <Link
              href="/settings#wallets"
              className="text-moss text-xs font-medium hover:text-bark transition-colors"
            >
              Gerenciar
            </Link>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {activeWallets.map((w) => {
              const isCard = w.kind === 'credit_card';
              const displayValue = isCard
                ? w.current_invoice ?? 0
                : w.current_balance ?? w.initial_balance;
              return (
                <div
                  key={w.id}
                  className="min-w-[155px] bg-cream border border-pebble rounded-2xl p-3.5 shrink-0"
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: w.color }}
                    >
                      {isCard ? (
                        <CreditCard size={12} strokeWidth={2} />
                      ) : (
                        <WalletIcon size={12} strokeWidth={2} />
                      )}
                    </span>
                    <span className="text-xs font-medium text-bark truncate">
                      {w.name}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone">
                    {isCard ? 'Fatura atual' : 'Saldo'}
                  </p>
                  <p
                    className={`value text-sm font-semibold tabular-nums ${
                      isCard
                        ? 'text-clay'
                        : displayValue >= 0
                          ? 'text-bark'
                          : 'text-clay'
                    }`}
                  >
                    {valuesHidden ? '••••' : formatCurrency(displayValue, true)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Caixinhas / Sub-metas */}
      <div className="space-y-2.5">
        <div className="flex justify-between items-center">
          <p className="text-stone text-xs font-medium uppercase tracking-wider">
            Caixinhas
          </p>
          <button
            type="button"
            onClick={() => setShowNewGoalForm((v) => !v)}
            className="inline-flex items-center gap-1 text-moss text-xs font-medium hover:text-bark transition-colors"
          >
            <Plus size={13} strokeWidth={2.2} />
            <span>{showNewGoalForm ? 'Fechar' : 'Nova caixinha'}</span>
          </button>
        </div>

        {showNewGoalForm && (
          <form
            onSubmit={handleCreateGoal}
            className="bg-cream border border-pebble rounded-2xl p-4 space-y-2.5"
          >
            <input
              type="text"
              placeholder="Nome (ex.: Viagem, Reserva)"
              value={newGoalName}
              onChange={(e) => setNewGoalName(e.target.value)}
              required
              className="w-full bg-sand border border-pebble rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="1"
                placeholder="Meta (R$)"
                value={newGoalTarget}
                onChange={(e) => setNewGoalTarget(e.target.value)}
                required
                className="w-full min-w-0 bg-sand border border-pebble rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark tabular-nums"
              />
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="Guardado (R$)"
                value={newGoalInitial}
                onChange={(e) => setNewGoalInitial(e.target.value)}
                className="w-full min-w-0 bg-sand border border-pebble rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={savingGoalOp}
              className="w-full py-2.5 rounded-xl bg-moss hover:bg-bark text-white text-xs font-medium transition-colors disabled:opacity-50"
            >
              {savingGoalOp ? 'Salvando...' : 'Criar caixinha'}
            </button>
          </form>
        )}

        {goals.length === 0 && !showNewGoalForm ? (
          <div className="bg-cream border border-pebble rounded-2xl p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-sand flex items-center justify-center text-moss">
                <Sprout size={16} strokeWidth={1.9} />
              </span>
              <p className="text-xs text-stone">
                Cada caixinha é uma semente que faz sua árvore crescer acima.
              </p>
            </div>
          </div>
        ) : (
          goals.length > 0 && (
            <div className="bg-cream border border-pebble rounded-2xl divide-y divide-pebble overflow-hidden">
              {goals.map((g) => {
                const pct =
                  g.target_amount > 0
                    ? Math.min(100, (g.current_amount / g.target_amount) * 100)
                    : 0;
                const { stage: goalStage } = getStageForBalance(
                  g.current_amount,
                  g.target_amount
                );
                const isSelectedOnTree = selectedTreeGoalId === g.id;
                const isAdjusting = activeGoalAdjustId === g.id;
                return (
                  <div
                    key={g.id}
                    className={`p-4 space-y-2 transition-colors ${
                      isSelectedOnTree ? 'bg-moss/5' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedTreeGoalId(isSelectedOnTree ? 'all' : g.id)
                        }
                        className="min-w-0 text-left group"
                        title="Visualizar esta semente na árvore"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-medium text-bark group-hover:text-moss truncate transition-colors">
                            {g.name}
                          </p>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-moss/12 text-moss text-[10px] font-medium shrink-0">
                            <Sprout size={10} strokeWidth={2} />
                            {goalStage.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone tabular-nums mt-0.5">
                          {valuesHidden
                            ? '•••• / ••••'
                            : `${formatCurrency(g.current_amount, true)} de ${formatCurrency(g.target_amount, true)}`}{' '}
                          ({pct.toFixed(0)}%)
                        </p>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveGoalAdjustId(isAdjusting ? null : g.id);
                            setGoalAdjustAmount('');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-sand border border-pebble text-[11px] font-medium text-bark hover:bg-pebble/40"
                        >
                          {isAdjusting ? 'Fechar' : 'Movimentar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteGoal(g.id)}
                          className="p-1.5 rounded-lg text-stone hover:text-clay"
                          aria-label={`Excluir ${g.name}`}
                        >
                          <Trash2 size={13} strokeWidth={1.8} />
                        </button>
                      </div>
                    </div>

                    <div className="w-full h-2 rounded-full bg-sand overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${pct}%`, backgroundColor: g.color || '#5F7A3A' }}
                      />
                    </div>

                    {isAdjusting && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0.01"
                          placeholder="Valor (R$)"
                          value={goalAdjustAmount}
                          onChange={(e) => setGoalAdjustAmount(e.target.value)}
                          className="flex-1 min-w-0 bg-sand border border-pebble rounded-xl px-3 py-2 text-base sm:text-xs text-bark focus:outline-none focus:border-bark tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={savingGoalOp}
                          onClick={() => handleAdjustGoal(g.id, 1)}
                          className="px-3 py-2 rounded-xl bg-moss text-white text-xs font-medium shrink-0"
                        >
                          + Guardar
                        </button>
                        <button
                          type="button"
                          disabled={savingGoalOp}
                          onClick={() => handleAdjustGoal(g.id, -1)}
                          className="px-3 py-2 rounded-xl bg-sand border border-pebble text-clay text-xs font-medium shrink-0"
                        >
                          - Retirar
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        )}
      </div>

      {/* Monthly Pulse Wave Chart */}
      {monthlyChartData.length > 0 && (
        <MonthlyPulseChart data={monthlyChartData} />
      )}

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
            onChangeStatus={handleChangeStatus}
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
        wallets={wallets}
        type={transactionType}
        onSaved={handleTransactionSaved}
      />

      {/* Balance Check Swipe Modal */}
      <BalanceCheckModal
        isOpen={isBalanceCheckOpen}
        onClose={() => setIsBalanceCheckOpen(false)}
        transactions={transactions}
        onChangeStatus={handleChangeStatus}
      />

      {/* Pending Details Modal (Vencidas / A vencer / A receber) */}
      <PendingDetailsModal
        isOpen={pendingModalKind !== null}
        kind={pendingModalKind || 'overdue'}
        onSelectKind={(k) => setPendingModalKind(k)}
        onClose={() => setPendingModalKind(null)}
        transactions={transactions}
        onChangeStatus={handleChangeStatus}
        onEditTransaction={handleEditTransaction}
      />
    </div>
  );
}
