'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { format, subMonths, addMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  ChevronLeft,
  ChevronRight,
  Users,
  CheckCircle2,
  RotateCcw,
  Check,
  AlertCircle,
  Clock,
} from 'lucide-react';
import EyeToggle from '@/components/EyeToggle';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import TransactionList from '@/components/TransactionList';
import EmptyState from '@/components/EmptyState';
import { usePrivacy } from '@/contexts/PrivacyContext';
import { formatCurrency, getPaymentStatus, getTodayLocalDate } from '@/lib/utils';
import type { PaymentStatus, SharedSettlement, Transaction } from '@/lib/types';

interface StatusBucket {
  count: number;
  total: number;
}

interface SharedResponse {
  month: string;
  totalShared: number;
  matheusPaid: number;
  juliaPaid: number;
  fromUser: 'matheus' | 'julia' | null;
  toUser: 'matheus' | 'julia' | null;
  transferAmount: number;
  settlement: SharedSettlement | null;
  statusSummary?: {
    paid: StatusBucket;
    overdue: StatusBucket;
    upcoming: StatusBucket;
  };
  transactions: Transaction[];
}

export default function SharedPage() {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [data, setData] = useState<SharedResponse | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [loading, setLoading] = useState(true);
  const [savingSettlement, setSavingSettlement] = useState(false);
  const { valuesHidden } = usePrivacy();

  const monthStr = format(currentMonth, 'yyyy-MM');
  const todayStr = getTodayLocalDate();

  const fetchShared = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/shared?month=${monthStr}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error('Erro ao buscar despesas compartilhadas:', err);
    } finally {
      setLoading(false);
    }
  }, [monthStr]);

  useEffect(() => {
    fetchShared();
  }, [fetchShared]);

  const handleSettle = async () => {
    if (!data?.fromUser || !data?.toUser || data.transferAmount <= 0) return;
    setSavingSettlement(true);
    try {
      const res = await fetch('/api/shared', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month: monthStr,
          from_user: data.fromUser,
          to_user: data.toUser,
          amount: data.transferAmount,
        }),
      });
      if (res.ok) {
        await fetchShared();
      }
    } finally {
      setSavingSettlement(false);
    }
  };

  const handleUndoSettle = async () => {
    setSavingSettlement(true);
    try {
      const res = await fetch(`/api/shared?month=${monthStr}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await fetchShared();
      }
    } finally {
      setSavingSettlement(false);
    }
  };

  const handleTogglePaid = async (tx: Transaction) => {
    const nextPaid = !(tx.is_paid !== false);
    await fetch('/api/shared', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: tx.id,
        shared_group_id: tx.shared_group_id || null,
        is_paid: nextPaid,
      }),
    });
    fetchShared();
  };

  const filteredTransactions = useMemo(() => {
    const list = data?.transactions || [];
    if (statusFilter === 'all') return list;
    return list.filter((t) => getPaymentStatus(t, todayStr) === statusFilter);
  }, [data?.transactions, statusFilter, todayStr]);

  const statusSummary = data?.statusSummary || {
    paid: { count: 0, total: 0 },
    overdue: { count: 0, total: 0 },
    upcoming: { count: 0, total: 0 },
  };

  const userLabel = (uid: 'matheus' | 'julia' | null) =>
    uid === 'matheus' ? 'Matheus' : uid === 'julia' ? 'Julia' : '';

  return (
    <div className="space-y-5 py-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-bark text-2xl font-medium tracking-tight">
            Casal
          </h1>
          <p className="text-xs text-stone">
            Total das compras divididas (cada conta vê metade no extrato)
          </p>
        </div>
        <EyeToggle />
      </div>

      {/* Month Selector */}
      <div className="flex justify-between items-center">
        <button
          type="button"
          onClick={() => setCurrentMonth((prev) => subMonths(prev, 1))}
          className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
          aria-label="Mês anterior"
        >
          <ChevronLeft className="w-4 h-4" strokeWidth={2} />
        </button>
        <h2 className="text-bark font-semibold capitalize">
          {format(currentMonth, 'MMMM yyyy', { locale: ptBR })}
        </h2>
        <button
          type="button"
          onClick={() => setCurrentMonth((prev) => addMonths(prev, 1))}
          className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
          aria-label="Próximo mês"
        >
          <ChevronRight className="w-4 h-4" strokeWidth={2} />
        </button>
      </div>

      {loading ? (
        <LoadingSkeleton type="card" />
      ) : data ? (
        <>
          {/* Summary Card */}
          <div className="bg-cream border border-pebble rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-stone text-xs font-medium uppercase tracking-wider">
                  Total compartilhado
                </p>
                <p className="font-display text-bark text-3xl font-semibold mt-1 tabular-nums">
                  {valuesHidden ? '••••••' : formatCurrency(data.totalShared)}
                </p>
              </div>
              <div className="w-10 h-10 rounded-full bg-moss/10 flex items-center justify-center">
                <Users className="w-5 h-5 text-moss" strokeWidth={1.8} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-pebble">
              <div className="bg-sand border border-pebble rounded-xl p-3">
                <p className="text-[11px] text-stone">Matheus pagou</p>
                <p className="text-sm font-semibold text-bark mt-0.5 tabular-nums">
                  {valuesHidden ? '••••' : formatCurrency(data.matheusPaid)}
                </p>
              </div>
              <div className="bg-sand border border-pebble rounded-xl p-3">
                <p className="text-[11px] text-stone">Julia pagou</p>
                <p className="text-sm font-semibold text-bark mt-0.5 tabular-nums">
                  {valuesHidden ? '••••' : formatCurrency(data.juliaPaid)}
                </p>
              </div>
            </div>

            {/* Settlement banner */}
            <div className="bg-sand border border-pebble rounded-xl p-3.5 space-y-2.5">
              {data.settlement ? (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 size={16} className="text-moss shrink-0" />
                    <p className="text-xs font-medium text-bark">
                      Mês acertado ({userLabel(data.settlement.from_user)} →{' '}
                      {userLabel(data.settlement.to_user)}:{' '}
                      <span className="tabular-nums">
                        {valuesHidden ? '••••' : formatCurrency(data.settlement.amount)}
                      </span>
                      )
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleUndoSettle}
                    disabled={savingSettlement}
                    className="inline-flex items-center gap-1 text-[11px] text-stone hover:text-bark shrink-0"
                  >
                    <RotateCcw size={12} />
                    <span>Desfazer</span>
                  </button>
                </div>
              ) : data.fromUser && data.toUser && data.transferAmount > 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-bark">
                      {userLabel(data.fromUser)} deve{' '}
                      <span className="text-clay tabular-nums">
                        {valuesHidden ? '••••' : formatCurrency(data.transferAmount)}
                      </span>{' '}
                      para {userLabel(data.toUser)}
                    </p>
                    <p className="text-[11px] text-stone mt-0.5">
                      Divisão 50/50 das despesas marcadas como compartilhadas
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSettle}
                    disabled={savingSettlement}
                    className="px-3.5 py-2 rounded-xl bg-moss hover:bg-bark text-white text-xs font-medium transition-colors shrink-0 disabled:opacity-50"
                  >
                    {savingSettlement ? 'Salvando...' : 'Acertar'}
                  </button>
                </div>
              ) : (
                <p className="text-xs text-stone text-center">
                  Tudo equilibrado entre Matheus e Julia neste mês.
                </p>
              )}
            </div>
          </div>

          {/* Payment Status Strip */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setStatusFilter((s) => (s === 'paid' ? 'all' : 'paid'))}
              className={`rounded-xl p-2.5 border text-left transition-colors ${
                statusFilter === 'paid'
                  ? 'bg-moss text-white border-moss'
                  : 'bg-cream border-pebble text-bark hover:bg-sand/40'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] mb-0.5">
                <span className="inline-flex items-center gap-1 font-medium">
                  <Check size={11} strokeWidth={2.3} />
                  Pagos
                </span>
                <span className="tabular-nums opacity-80">{statusSummary.paid.count}</span>
              </div>
              <p className="value text-xs font-semibold tabular-nums truncate">
                {valuesHidden ? '••••' : formatCurrency(statusSummary.paid.total, true)}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter((s) => (s === 'overdue' ? 'all' : 'overdue'))}
              className={`rounded-xl p-2.5 border text-left transition-colors ${
                statusFilter === 'overdue'
                  ? 'bg-clay text-white border-clay'
                  : statusSummary.overdue.count > 0
                    ? 'bg-clay/10 border-clay/35 text-clay'
                    : 'bg-cream border-pebble text-stone'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] mb-0.5">
                <span className="inline-flex items-center gap-1 font-medium">
                  <AlertCircle size={11} strokeWidth={2.2} />
                  Vencidos
                </span>
                <span className="tabular-nums opacity-80">{statusSummary.overdue.count}</span>
              </div>
              <p className="value text-xs font-semibold tabular-nums truncate">
                {valuesHidden ? '••••' : formatCurrency(statusSummary.overdue.total, true)}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter((s) => (s === 'upcoming' ? 'all' : 'upcoming'))}
              className={`rounded-xl p-2.5 border text-left transition-colors ${
                statusFilter === 'upcoming'
                  ? 'bg-bark text-cream border-bark'
                  : 'bg-cream border-pebble text-bark hover:bg-sand/40'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] mb-0.5">
                <span className="inline-flex items-center gap-1 font-medium">
                  <Clock size={11} strokeWidth={2} />
                  A vencer
                </span>
                <span className="tabular-nums opacity-80">{statusSummary.upcoming.count}</span>
              </div>
              <p className="value text-xs font-semibold tabular-nums truncate">
                {valuesHidden ? '••••' : formatCurrency(statusSummary.upcoming.total, true)}
              </p>
            </button>
          </div>

          {/* List */}
          <div>
            <p className="text-stone text-xs font-medium uppercase tracking-wider mb-3 px-1">
              Lançamentos compartilhados ({filteredTransactions.length})
            </p>
            {filteredTransactions.length === 0 ? (
              <EmptyState
                title="Nenhuma despesa encontrada"
                description={
                  statusFilter !== 'all'
                    ? 'Nenhuma despesa compartilhada neste status.'
                    : 'Ative a opção Dividir 50/50 ao criar ou editar um gasto.'
                }
              />
            ) : (
              <TransactionList
                transactions={filteredTransactions}
                showCasalMeta
                onTogglePaid={handleTogglePaid}
              />
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
