import {
  format,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,
  parseISO,
  isToday,
  isYesterday,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { PaymentStatus, Transaction } from './types';

export function formatCurrency(value: number, absolute: boolean = false): string {
  const num = absolute ? Math.abs(value) : value;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(num);
}

export function formatDate(date: string): string {
  const parsed = parseISO(date);
  const formatted = format(parsed, "dd 'de' MMMM", { locale: ptBR });
  if (isToday(parsed)) return `Hoje • ${formatted}`;
  if (isYesterday(parsed)) return `Ontem • ${formatted}`;
  return formatted;
}

export function formatDateShort(date: string): string {
  return format(parseISO(date), 'dd/MM/yyyy');
}

export function formatTime(time: string | null): string {
  if (!time) return '';
  return time.substring(0, 5);
}

export function getTodayLocalDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
  }).format(new Date());
}

export function getPaymentStatus(
  tx: Pick<Transaction, 'id' | 'date' | 'due_date' | 'is_paid' | 'payment_status' | 'type'>,
  todayStr: string = getTodayLocalDate()
): PaymentStatus {
  if (tx.type === 'income') {
    if (
      tx.id?.startsWith('projected:') ||
      tx.is_paid === false ||
      tx.payment_status === 'upcoming' ||
      tx.payment_status === 'overdue'
    ) {
      return 'upcoming';
    }
    return 'paid';
  }
  if (
    tx.payment_status === 'paid' ||
    tx.payment_status === 'overdue' ||
    tx.payment_status === 'upcoming'
  ) {
    return tx.payment_status;
  }
  if (tx.id?.startsWith('projected:')) {
    return 'upcoming';
  }
  if (tx.is_paid === false) {
    const dueRef = tx.due_date || tx.date;
    return dueRef < todayStr ? 'overdue' : 'upcoming';
  }
  return 'paid';
}

export function getPeriodDates(
  type: string,
  referenceDate?: Date
): { startDate: string; endDate: string } {
  const ref = referenceDate || new Date();
  switch (type) {
    case 'day':
      return {
        startDate: format(ref, 'yyyy-MM-dd'),
        endDate: format(ref, 'yyyy-MM-dd'),
      };
    case 'week':
      return {
        startDate: format(startOfWeek(ref, { weekStartsOn: 0 }), 'yyyy-MM-dd'),
        endDate: format(endOfWeek(ref, { weekStartsOn: 0 }), 'yyyy-MM-dd'),
      };
    case 'month':
      return {
        startDate: format(startOfMonth(ref), 'yyyy-MM-dd'),
        endDate: format(endOfMonth(ref), 'yyyy-MM-dd'),
      };
    case 'year':
      return {
        startDate: format(startOfYear(ref), 'yyyy-MM-dd'),
        endDate: format(endOfYear(ref), 'yyyy-MM-dd'),
      };
    default:
      return {
        startDate: format(startOfMonth(ref), 'yyyy-MM-dd'),
        endDate: format(endOfMonth(ref), 'yyyy-MM-dd'),
      };
  }
}

export function getPercentageChange(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
}

export function classNames(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(' ');
}

export function groupTransactionsByDate<T extends { date: string }>(
  transactions: T[]
): Record<string, T[]> {
  return transactions.reduce((groups: Record<string, T[]>, t) => {
    const date = t.date;
    if (!groups[date]) groups[date] = [];
    groups[date].push(t);
    return groups;
  }, {});
}
