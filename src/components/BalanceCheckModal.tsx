'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Check,
  Clock,
  RotateCcw,
  Wallet as WalletIcon,
  Calendar,
  CalendarClock,
  Users,
  CheckCircle2,
  SkipForward,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import type { PaymentStatus, Transaction } from '@/lib/types';
import {
  formatCurrency,
  formatDateShort,
  getPaymentStatus,
  getTodayLocalDate,
} from '@/lib/utils';
import CategoryIcon from './CategoryIcon';

interface BalanceCheckModalProps {
  isOpen: boolean;
  onClose: () => void;
  transactions: Transaction[];
  onChangeStatus: (transaction: Transaction, nextStatus: PaymentStatus) => Promise<void> | void;
}

type DeckFilter = 'pending' | 'all';

interface HistoryEntry {
  index: number;
  tx: Transaction;
  action: 'paid' | 'pending' | 'skipped';
  prevStatus: PaymentStatus;
}

const SWIPE_THRESHOLD = 85;

export default function BalanceCheckModal({
  isOpen,
  onClose,
  transactions,
  onChangeStatus,
}: BalanceCheckModalProps) {
  const todayStr = getTodayLocalDate();

  const eligibleTransactions = useMemo(
    () => transactions.filter((t) => !t.is_disabled_recurring),
    [transactions]
  );

  const pendingList = useMemo(
    () =>
      eligibleTransactions.filter(
        (t) => getPaymentStatus(t, todayStr) !== 'paid'
      ),
    [eligibleTransactions, todayStr]
  );

  const [filterMode, setFilterMode] = useState<DeckFilter>('pending');
  const [deck, setDeck] = useState<Transaction[]>([]);
  const [cursor, setCursor] = useState(0);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [exitDirection, setExitDirection] = useState<'left' | 'right' | null>(null);

  const startXRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const animTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Initialize deck cleanly when opening or switching mode
  useEffect(() => {
    if (!isOpen) return;
    const initialMode: DeckFilter = pendingList.length > 0 ? 'pending' : 'all';
    setFilterMode(initialMode);
    const list = initialMode === 'pending' ? pendingList : eligibleTransactions;
    setDeck(list);
    setCursor(0);
    setHistory([]);
    setDragX(0);
    setExitDirection(null);
    setIsDragging(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Body scroll lock while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const scrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
      window.scrollTo(0, scrollY);
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSwitchMode = (mode: DeckFilter) => {
    if (mode === filterMode) return;
    setFilterMode(mode);
    const nextList = mode === 'pending' ? pendingList : eligibleTransactions;
    setDeck(nextList);
    setCursor(0);
    setHistory([]);
    setDragX(0);
    setExitDirection(null);
    setIsDragging(false);
  };

  const frontTx = deck[cursor];
  const visibleCards = deck.slice(cursor, cursor + 3);
  const isFinished = cursor >= deck.length;

  const resolvePendingStatus = (tx: Transaction): PaymentStatus => {
    if (tx.type === 'income') return 'upcoming';
    const refDate = tx.due_date || tx.date;
    return refDate < todayStr ? 'overdue' : 'upcoming';
  };

  const commitAction = (
    direction: 'right' | 'left' | 'skip',
    animateSwipe: boolean
  ) => {
    if (!frontTx || exitDirection) return;
    const prevStatus = getPaymentStatus(frontTx, todayStr);

    if (direction === 'skip') {
      setHistory((h) => [
        ...h,
        { index: cursor, tx: frontTx, action: 'skipped', prevStatus },
      ]);
      setDragX(0);
      setIsDragging(false);
      setCursor((c) => c + 1);
      return;
    }

    const nextStatus: PaymentStatus =
      direction === 'right' ? 'paid' : resolvePendingStatus(frontTx);

    const applyMove = () => {
      onChangeStatus(frontTx, nextStatus);
      setHistory((h) => [
        ...h,
        {
          index: cursor,
          tx: frontTx,
          action: direction === 'right' ? 'paid' : 'pending',
          prevStatus,
        },
      ]);
      setExitDirection(null);
      setDragX(0);
      setIsDragging(false);
      setCursor((c) => c + 1);
    };

    if (animateSwipe) {
      setIsDragging(false);
      setExitDirection(direction);
      animTimerRef.current = setTimeout(applyMove, 180);
    } else {
      applyMove();
    }
  };

  const handleUndo = () => {
    if (history.length === 0 || exitDirection) return;
    const last = history[history.length - 1];
    if (last.action !== 'skipped') {
      onChangeStatus(last.tx, last.prevStatus);
    }
    setHistory((h) => h.slice(0, -1));
    setCursor(last.index);
    setDragX(0);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (exitDirection || !frontTx) return;
    activePointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || startXRef.current === null || activePointerIdRef.current !== e.pointerId) {
      return;
    }
    setDragX(e.clientX - startXRef.current);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    startXRef.current = null;
    setIsDragging(false);

    if (dragX > SWIPE_THRESHOLD) {
      commitAction('right', true);
    } else if (dragX < -SWIPE_THRESHOLD) {
      commitAction('left', true);
    } else {
      setDragX(0);
    }
  };

  const paidCount = history.filter((h) => h.action === 'paid').length;
  const pendingCount = history.filter((h) => h.action === 'pending').length;
  const progressPct =
    deck.length > 0 ? Math.min(100, Math.round((cursor / deck.length) * 100)) : 100;

  const rightOpacity = Math.min(1, Math.max(0, (dragX - 18) / 70));
  const leftOpacity = Math.min(1, Math.max(0, (-dragX - 18) / 70));

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 overflow-hidden">
      <div
        className="fixed inset-0 bg-dark-bark/85 backdrop-blur-md touch-none"
        onClick={onClose}
      />

      <div className="relative w-full max-w-md bg-sand border border-pebble rounded-3xl shadow-2xl p-5 space-y-4 overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-bark text-lg font-semibold leading-tight">
              Balanço de contas
            </h2>
            <p className="text-[11px] text-stone">
              Arraste para direita (pago) ou esquerda (pendente)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-cream border border-pebble text-stone hover:text-bark flex items-center justify-center shrink-0"
            aria-label="Fechar balanço"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scope Selector + Undo */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex bg-cream border border-pebble rounded-xl p-1 gap-1">
            <button
              type="button"
              onClick={() => handleSwitchMode('pending')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                filterMode === 'pending'
                  ? 'bg-bark text-cream'
                  : 'text-stone hover:text-bark'
              }`}
            >
              Pendentes ({pendingList.length})
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                filterMode === 'all'
                  ? 'bg-bark text-cream'
                  : 'text-stone hover:text-bark'
              }`}
            >
              Todas ({eligibleTransactions.length})
            </button>
          </div>

          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0 || Boolean(exitDirection)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-cream border border-pebble text-[11px] font-medium text-bark hover:bg-pebble/40 transition-colors disabled:opacity-40"
          >
            <RotateCcw size={12} />
            <span>Desfazer</span>
          </button>
        </div>

        {/* Progress Bar */}
        {deck.length > 0 && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-stone tabular-nums">
              <span>
                {Math.min(cursor + (isFinished ? 0 : 1), deck.length)} de {deck.length}
              </span>
              <span>{progressPct}% concluído</span>
            </div>
            <div className="w-full h-1.5 bg-pebble/70 rounded-full overflow-hidden">
              <div
                className="h-full bg-moss rounded-full transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Stacked Swipe Deck */}
        {deck.length === 0 ? (
          <div className="bg-cream border border-pebble rounded-2xl p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-moss/12 text-moss flex items-center justify-center mx-auto">
              <CheckCircle2 size={24} />
            </div>
            <p className="text-sm font-semibold text-bark">
              Nenhuma conta pendente neste filtro
            </p>
            <p className="text-xs text-stone">
              Alterne para Todas acima se quiser revisar os lançamentos já pagos.
            </p>
          </div>
        ) : isFinished ? (
          <div className="bg-cream border border-pebble rounded-2xl p-7 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-moss/15 text-moss flex items-center justify-center mx-auto">
              <CheckCircle2 size={28} strokeWidth={1.8} />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-bark text-xl font-semibold">
                Balanço concluído!
              </h3>
              <p className="text-xs text-stone">
                Você revisou {deck.length}{' '}
                {deck.length === 1 ? 'lançamento' : 'lançamentos'} do período.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="bg-moss/10 border border-moss/25 rounded-xl p-3">
                <p className="text-[11px] text-moss font-medium">Pagos / Recebidos</p>
                <p className="text-lg font-semibold text-moss tabular-nums">{paidCount}</p>
              </div>
              <div className="bg-clay/10 border border-clay/25 rounded-xl p-3">
                <p className="text-[11px] text-clay font-medium">Pendentes</p>
                <p className="text-lg font-semibold text-clay tabular-nums">{pendingCount}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 rounded-xl bg-bark hover:bg-soil text-cream text-xs font-medium transition-colors"
            >
              Concluir
            </button>
          </div>
        ) : (
          <>
            <div className="relative h-[300px] w-full">
              {visibleCards
                .slice()
                .reverse()
                .map((tx, revIdx) => {
                  const stackIdx = visibleCards.length - 1 - revIdx;
                  const isFront = stackIdx === 0;
                  const isIncome = tx.type === 'income';
                  const currentStatus = getPaymentStatus(tx, todayStr);
                  const statusText = isIncome
                    ? currentStatus === 'paid'
                      ? 'Recebido'
                      : 'A receber'
                    : currentStatus === 'paid'
                      ? 'Pago'
                      : currentStatus === 'overdue'
                        ? 'Vencida'
                        : 'A vencer';

                  let transformStyle = '';
                  if (isFront) {
                    if (exitDirection === 'right') {
                      transformStyle = 'translate3d(420px, -24px, 0) rotate(18deg)';
                    } else if (exitDirection === 'left') {
                      transformStyle = 'translate3d(-420px, -24px, 0) rotate(-18deg)';
                    } else {
                      transformStyle = `translate3d(${dragX}px, ${
                        Math.abs(dragX) * -0.05
                      }px, 0) rotate(${dragX * 0.045}deg)`;
                    }
                  } else if (stackIdx === 1) {
                    transformStyle = 'translate3d(0, 10px, 0) scale(0.95)';
                  } else {
                    transformStyle = 'translate3d(0, 20px, 0) scale(0.90)';
                  }

                  return (
                    <div
                      key={`${tx.id}-${cursor + stackIdx}`}
                      onPointerDown={isFront ? handlePointerDown : undefined}
                      onPointerMove={isFront ? handlePointerMove : undefined}
                      onPointerUp={isFront ? handlePointerEnd : undefined}
                      onPointerCancel={isFront ? handlePointerEnd : undefined}
                      style={{
                        transform: transformStyle,
                        zIndex: 10 - stackIdx,
                        opacity: isFront
                          ? exitDirection
                            ? 0
                            : 1
                          : stackIdx === 1
                            ? 0.88
                            : 0.65,
                      }}
                      className={`absolute inset-x-0 top-0 bottom-4 bg-cream border border-pebble rounded-2xl p-5 shadow-md flex flex-col justify-between ${
                        isFront
                          ? `touch-none select-none cursor-grab active:cursor-grabbing ${
                              isDragging ? '' : 'transition-all duration-200 ease-out'
                            }`
                          : 'pointer-events-none transition-all duration-200 ease-out'
                      }`}
                    >
                      {/* Swipe Stamps */}
                      {isFront && rightOpacity > 0 && (
                        <div
                          style={{ opacity: rightOpacity }}
                          className="absolute top-4 right-4 px-3 py-1 rounded-xl border-2 border-moss bg-moss/15 text-moss text-xs font-bold tracking-wider uppercase rotate-6 pointer-events-none"
                        >
                          {isIncome ? 'Recebido' : 'Pago'}
                        </div>
                      )}
                      {isFront && leftOpacity > 0 && (
                        <div
                          style={{ opacity: leftOpacity }}
                          className="absolute top-4 left-4 px-3 py-1 rounded-xl border-2 border-clay bg-clay/15 text-clay text-xs font-bold tracking-wider uppercase -rotate-6 pointer-events-none"
                        >
                          {isIncome ? 'A receber' : 'Pendente'}
                        </div>
                      )}

                      {/* Top Card Row */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-white"
                            style={{ backgroundColor: tx.category?.color || '#9C8B7A' }}
                          >
                            <CategoryIcon
                              name={tx.category?.icon}
                              size={15}
                              strokeWidth={1.9}
                            />
                          </span>
                          <span className="text-xs font-medium text-stone truncate">
                            {tx.category?.name || (isIncome ? 'Entrada' : 'Despesa')}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${
                            currentStatus === 'paid'
                              ? 'bg-moss/15 text-moss'
                              : currentStatus === 'overdue'
                                ? 'bg-clay/15 text-clay'
                                : 'bg-[#D4A359]/18 text-[#8B5E18]'
                          }`}
                        >
                          {statusText}
                        </span>
                      </div>

                      {/* Center Value & Description */}
                      <div className="text-center space-y-1.5 my-auto py-2">
                        <p className="text-xs font-medium uppercase tracking-wider text-stone">
                          {isIncome ? 'Entrada' : 'Conta a pagar'}
                        </p>
                        <p
                          className={`font-display text-3xl font-semibold tabular-nums tracking-tight ${
                            isIncome ? 'text-moss' : 'text-bark'
                          }`}
                        >
                          {isIncome ? '+' : '-'}
                          {formatCurrency(tx.amount, true)}
                        </p>
                        <p className="text-sm font-semibold text-bark line-clamp-2 px-2">
                          {tx.description}
                        </p>
                        {tx.is_shared && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-moss/10 text-moss text-[10px] font-medium">
                            <Users size={11} />
                            Casal 50/50
                          </span>
                        )}
                      </div>

                      {/* Footer Metadata */}
                      <div className="pt-3 border-t border-pebble/80 flex items-center justify-between gap-2 text-[11px] text-stone flex-wrap">
                        <span className="inline-flex items-center gap-1">
                          <Calendar size={12} />
                          {formatDateShort(tx.date)}
                        </span>
                        {tx.due_date && tx.due_date !== tx.date && (
                          <span className="inline-flex items-center gap-1 text-[#9A6B20] font-medium">
                            <CalendarClock size={12} />
                            {isIncome ? 'Prev.' : 'Venc.'} {formatDateShort(tx.due_date)}
                          </span>
                        )}
                        {tx.wallet?.name && (
                          <span className="inline-flex items-center gap-1 truncate max-w-[130px]">
                            <WalletIcon size={12} />
                            <span className="truncate">{tx.wallet.name}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>

            {/* Bottom Swipe Fallback Buttons */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => commitAction('left', true)}
                disabled={Boolean(exitDirection)}
                className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-clay/12 hover:bg-clay/20 border border-clay/30 text-clay text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <ArrowLeft size={14} strokeWidth={2.2} />
                <Clock size={13} strokeWidth={2.2} />
                <span>{frontTx?.type === 'income' ? 'A receber' : 'Pendente'}</span>
              </button>

              <button
                type="button"
                onClick={() => commitAction('skip', false)}
                disabled={Boolean(exitDirection)}
                className="flex items-center justify-center gap-1 py-3 rounded-xl bg-cream hover:bg-pebble/40 border border-pebble text-stone hover:text-bark text-xs font-medium transition-colors disabled:opacity-50"
              >
                <SkipForward size={14} strokeWidth={2} />
                <span>Pular</span>
              </button>

              <button
                type="button"
                onClick={() => commitAction('right', true)}
                disabled={Boolean(exitDirection)}
                className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-moss hover:bg-bark text-white text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <Check size={14} strokeWidth={2.3} />
                <span>{frontTx?.type === 'income' ? 'Recebido' : 'Pago'}</span>
                <ArrowRight size={14} strokeWidth={2.2} />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
