'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Check,
  Clock,
  Wallet as WalletIcon,
  Calendar,
  CalendarClock,
  Users,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Leaf,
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

const SWIPE_THRESHOLD = 85;

function LeafVeinsOverlay({ tint }: { tint: 'neutral' | 'moss' | 'clay' }) {
  const stroke =
    tint === 'moss' ? '#5F7A3A' : tint === 'clay' ? '#A06030' : '#D4C4B0';
  const opacity = tint === 'neutral' ? 0.35 : 0.25;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 300"
      className="absolute inset-0 w-full h-full pointer-events-none"
      preserveAspectRatio="none"
    >
      {/* Diagonal organic midrib from top-left stem corner to bottom-right tip */}
      <path
        d="M 18 18 Q 145 135 302 282"
        fill="none"
        stroke={stroke}
        strokeWidth="1.6"
        strokeOpacity={opacity}
        strokeLinecap="round"
      />
      {/* Delicate lateral leaf veins */}
      <path
        d="M 80 74 Q 140 52 215 62"
        fill="none"
        stroke={stroke}
        strokeWidth="1.1"
        strokeOpacity={opacity * 0.85}
        strokeLinecap="round"
      />
      <path
        d="M 80 74 Q 58 140 66 205"
        fill="none"
        stroke={stroke}
        strokeWidth="1.1"
        strokeOpacity={opacity * 0.85}
        strokeLinecap="round"
      />
      <path
        d="M 155 144 Q 212 122 272 135"
        fill="none"
        stroke={stroke}
        strokeWidth="1.1"
        strokeOpacity={opacity * 0.85}
        strokeLinecap="round"
      />
      <path
        d="M 155 144 Q 130 205 142 260"
        fill="none"
        stroke={stroke}
        strokeWidth="1.1"
        strokeOpacity={opacity * 0.85}
        strokeLinecap="round"
      />
      <path
        d="M 225 210 Q 260 198 292 208"
        fill="none"
        stroke={stroke}
        strokeWidth="1"
        strokeOpacity={opacity * 0.75}
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function BalanceCheckModal({
  isOpen,
  onClose,
  transactions,
  onChangeStatus,
}: BalanceCheckModalProps) {
  const todayStr = getTodayLocalDate();

  const pendingList = useMemo(
    () =>
      transactions.filter(
        (t) =>
          !t.is_disabled_recurring && getPaymentStatus(t, todayStr) !== 'paid'
      ),
    [transactions, todayStr]
  );

  const [deck, setDeck] = useState<Transaction[]>([]);
  const [cursor, setCursor] = useState(0);
  const [paidCount, setPaidCount] = useState(0);
  const [pendingKeptCount, setPendingKeptCount] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [exitDirection, setExitDirection] = useState<'left' | 'right' | null>(null);

  const startXRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const animTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDeck(pendingList);
    setCursor(0);
    setPaidCount(0);
    setPendingKeptCount(0);
    setDragX(0);
    setExitDirection(null);
    setIsDragging(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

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

  const frontTx = deck[cursor];
  const visibleCards = deck.slice(cursor, cursor + 3);
  const isFinished = cursor >= deck.length;

  const resolvePendingStatus = (tx: Transaction): PaymentStatus => {
    if (tx.type === 'income') return 'upcoming';
    const refDate = tx.due_date || tx.date;
    return refDate < todayStr ? 'overdue' : 'upcoming';
  };

  const commitAction = (direction: 'right' | 'left') => {
    if (!frontTx || exitDirection) return;

    const nextStatus: PaymentStatus =
      direction === 'right' ? 'paid' : resolvePendingStatus(frontTx);

    setIsDragging(false);
    setExitDirection(direction);
    animTimerRef.current = setTimeout(() => {
      onChangeStatus(frontTx, nextStatus);
      if (direction === 'right') {
        setPaidCount((c) => c + 1);
      } else {
        setPendingKeptCount((c) => c + 1);
      }
      setExitDirection(null);
      setDragX(0);
      setCursor((c) => c + 1);
    }, 180);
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
      commitAction('right');
    } else if (dragX < -SWIPE_THRESHOLD) {
      commitAction('left');
    } else {
      setDragX(0);
    }
  };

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
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-tl-xl rounded-br-xl rounded-tr-sm rounded-bl-sm bg-moss/15 text-moss flex items-center justify-center shrink-0">
              <Leaf size={16} strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-bark text-lg font-semibold leading-tight">
                Balanço de contas
              </h2>
              <p className="text-[11px] text-stone">
                Deslize a folha para a direita (pago) ou esquerda (pendente)
              </p>
            </div>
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

        {/* Simple Counter + Bar */}
        {deck.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex justify-end text-[11px] text-stone tabular-nums">
              <span>
                {Math.min(cursor + (isFinished ? 0 : 1), deck.length)} de {deck.length}
              </span>
            </div>
            <div className="w-full h-1.5 bg-pebble/70 rounded-full overflow-hidden">
              <div
                className="h-full bg-moss rounded-full transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Stacked Botanical Leaf Deck */}
        {deck.length === 0 ? (
          <div className="bg-cream border border-pebble rounded-tl-[56px] rounded-br-[56px] rounded-tr-2xl rounded-bl-2xl p-8 text-center space-y-3 relative overflow-hidden">
            <LeafVeinsOverlay tint="moss" />
            <div className="relative z-10 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-moss/12 text-moss flex items-center justify-center mx-auto">
                <CheckCircle2 size={24} />
              </div>
              <p className="text-sm font-semibold text-bark">
                Nenhuma conta pendente neste período
              </p>
              <p className="text-xs text-stone">
                Tudo já está marcado como pago ou recebido.
              </p>
            </div>
          </div>
        ) : isFinished ? (
          <div className="bg-cream border border-pebble rounded-tl-[64px] rounded-br-[64px] rounded-tr-2xl rounded-bl-2xl p-7 text-center space-y-4 relative overflow-hidden">
            <LeafVeinsOverlay tint="moss" />
            <div className="relative z-10 space-y-4">
              <div className="w-14 h-14 rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md bg-moss/15 text-moss flex items-center justify-center mx-auto">
                <CheckCircle2 size={28} strokeWidth={1.8} />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-bark text-xl font-semibold">
                  Balanço concluído!
                </h3>
                <p className="text-xs text-stone">
                  Você conferiu {deck.length}{' '}
                  {deck.length === 1 ? 'folha pendente' : 'folhas pendentes'}.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div className="bg-moss/10 border border-moss/25 rounded-xl p-3">
                  <p className="text-[11px] text-moss font-medium">Pagos</p>
                  <p className="text-lg font-semibold text-moss tabular-nums">{paidCount}</p>
                </div>
                <div className="bg-clay/10 border border-clay/25 rounded-xl p-3">
                  <p className="text-[11px] text-clay font-medium">Pendentes</p>
                  <p className="text-lg font-semibold text-clay tabular-nums">{pendingKeptCount}</p>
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
          </div>
        ) : (
          <>
            <div className="relative h-[320px] w-full pt-2">
              {visibleCards
                .slice()
                .reverse()
                .map((tx, revIdx) => {
                  const stackIdx = visibleCards.length - 1 - revIdx;
                  const isFront = stackIdx === 0;
                  const isIncome = tx.type === 'income';
                  const currentStatus = getPaymentStatus(tx, todayStr);
                  const statusText = isIncome
                    ? 'A receber'
                    : currentStatus === 'overdue'
                      ? 'Vencida'
                      : 'A vencer';

                  let transformStyle = '';
                  if (isFront) {
                    if (exitDirection === 'right') {
                      transformStyle = 'translate3d(420px, -24px, 0) rotate(20deg)';
                    } else if (exitDirection === 'left') {
                      transformStyle = 'translate3d(-420px, -24px, 0) rotate(-20deg)';
                    } else {
                      transformStyle = `translate3d(${dragX}px, ${
                        Math.abs(dragX) * -0.05
                      }px, 0) rotate(${dragX * 0.048}deg)`;
                    }
                  } else if (stackIdx === 1) {
                    transformStyle = 'translate3d(-4px, 10px, 0) rotate(-2.5deg) scale(0.95)';
                  } else {
                    transformStyle = 'translate3d(4px, 20px, 0) rotate(2.5deg) scale(0.91)';
                  }

                  const leafTint: 'neutral' | 'moss' | 'clay' =
                    isFront && rightOpacity > 0.25
                      ? 'moss'
                      : isFront && leftOpacity > 0.25
                        ? 'clay'
                        : 'neutral';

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
                            ? 0.9
                            : 0.68,
                      }}
                      className={`absolute inset-x-1 top-2 bottom-4 bg-cream border-2 overflow-hidden shadow-md flex flex-col justify-between p-6 rounded-tl-[72px] rounded-br-[72px] rounded-tr-[22px] rounded-bl-[22px] ${
                        leafTint === 'moss'
                          ? 'border-moss bg-gradient-to-br from-cream to-moss/10'
                          : leafTint === 'clay'
                            ? 'border-clay bg-gradient-to-br from-cream to-clay/10'
                            : 'border-pebble bg-gradient-to-br from-cream via-cream to-sand/70'
                      } ${
                        isFront
                          ? `touch-none select-none cursor-grab active:cursor-grabbing ${
                              isDragging ? '' : 'transition-all duration-200 ease-out'
                            }`
                          : 'pointer-events-none transition-all duration-200 ease-out'
                      }`}
                    >
                      {/* Botanical veins inside leaf */}
                      <LeafVeinsOverlay tint={leafTint} />

                      {/* Swipe Stamps */}
                      {isFront && rightOpacity > 0 && (
                        <div
                          style={{ opacity: rightOpacity }}
                          className="absolute top-6 right-5 px-3 py-1 rounded-tl-xl rounded-br-xl rounded-tr-sm rounded-bl-sm border-2 border-moss bg-moss/15 text-moss text-xs font-bold tracking-wider uppercase rotate-6 pointer-events-none z-20 inline-flex items-center gap-1"
                        >
                          <Leaf size={12} />
                          Pago
                        </div>
                      )}
                      {isFront && leftOpacity > 0 && (
                        <div
                          style={{ opacity: leftOpacity }}
                          className="absolute top-6 left-7 px-3 py-1 rounded-tl-xl rounded-br-xl rounded-tr-sm rounded-bl-sm border-2 border-clay bg-clay/15 text-clay text-xs font-bold tracking-wider uppercase -rotate-6 pointer-events-none z-20"
                        >
                          Pendente
                        </div>
                      )}

                      {/* Top Card Row */}
                      <div className="relative z-10 flex items-center justify-between gap-2 pl-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-8 h-8 rounded-tl-xl rounded-br-xl rounded-tr-md rounded-bl-md shrink-0 flex items-center justify-center text-white"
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
                            currentStatus === 'overdue'
                              ? 'bg-clay/15 text-clay'
                              : 'bg-[#D4A359]/18 text-[#8B5E18]'
                          }`}
                        >
                          {statusText}
                        </span>
                      </div>

                      {/* Center Value & Description */}
                      <div className="relative z-10 text-center space-y-1.5 my-auto py-2">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-stone">
                          {isIncome ? 'Entrada prevista' : 'Conta a pagar'}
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
                      <div className="relative z-10 pt-3 border-t border-pebble/80 flex items-center justify-between gap-2 text-[11px] text-stone flex-wrap pr-2">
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
                          <span className="inline-flex items-center gap-1 truncate max-w-[125px]">
                            <WalletIcon size={12} />
                            <span className="truncate">{tx.wallet.name}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>

            {/* Strictly Pago & Pendente Buttons */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => commitAction('left')}
                disabled={Boolean(exitDirection)}
                className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-clay/12 hover:bg-clay/20 border border-clay/30 text-clay text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <ArrowLeft size={14} strokeWidth={2.2} />
                <Clock size={13} strokeWidth={2.2} />
                <span>Pendente</span>
              </button>

              <button
                type="button"
                onClick={() => commitAction('right')}
                disabled={Boolean(exitDirection)}
                className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-moss hover:bg-bark text-white text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <Check size={14} strokeWidth={2.3} />
                <span>Pago</span>
                <ArrowRight size={14} strokeWidth={2.2} />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
