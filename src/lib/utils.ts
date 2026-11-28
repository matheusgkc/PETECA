import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear, parseISO, isToday, isYesterday } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export function formatCurrency(value: number, absolute: boolean = false): string {
  const num = absolute ? Math.abs(value) : value;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(num);
}

export function formatDate(date: string): string {
  const parsed = parseISO(date);
  if (isToday(parsed)) return 'Hoje';
  if (isYesterday(parsed)) return 'Ontem';
  return format(parsed, "dd 'de' MMMM", { locale: ptBR });
}

export function formatDateShort(date: string): string {
  return format(parseISO(date), 'dd/MM/yyyy');
}

export function formatTime(time: string | null): string {
  if (!time) return '';
  return time.substring(0, 5);
}

export function getPeriodDates(type: string, referenceDate?: Date): { startDate: string; endDate: string } {
  const ref = referenceDate || new Date();
  switch (type) {
    case 'day':
      return { startDate: format(ref, 'yyyy-MM-dd'), endDate: format(ref, 'yyyy-MM-dd') };
    case 'week':
      return { startDate: format(startOfWeek(ref, { weekStartsOn: 0 }), 'yyyy-MM-dd'), endDate: format(endOfWeek(ref, { weekStartsOn: 0 }), 'yyyy-MM-dd') };
    case 'month':
      return { startDate: format(startOfMonth(ref), 'yyyy-MM-dd'), endDate: format(endOfMonth(ref), 'yyyy-MM-dd') };
    case 'year':
      return { startDate: format(startOfYear(ref), 'yyyy-MM-dd'), endDate: format(endOfYear(ref), 'yyyy-MM-dd') };
    default:
      return { startDate: format(startOfMonth(ref), 'yyyy-MM-dd'), endDate: format(endOfMonth(ref), 'yyyy-MM-dd') };
  }
}

export function getPercentageChange(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
}

export function classNames(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(' ');
}

export function groupTransactionsByDate(transactions: any[]): Record<string, any[]> {
  return transactions.reduce((groups: Record<string, any[]>, t: any) => {
    const date = t.date;
    if (!groups[date]) groups[date] = [];
    groups[date].push(t);
    return groups;
  }, {});
}
