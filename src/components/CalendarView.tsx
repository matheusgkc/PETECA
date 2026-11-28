'use client';

import { useState, useMemo } from 'react';
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isToday,
  parseISO,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { DaySummary } from '@/lib/types';
import TransactionItem from './TransactionItem';

interface CalendarViewProps {
  data?: DaySummary[];
  daySummaries?: DaySummary[];
  currentMonth: Date;
  onMonthChange?: (date: Date) => void;
  selectedDate?: string;
  onSelectDate?: (date: string) => void;
}

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function formatCompactValue(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return value.toFixed(0);
}

export default function CalendarView({
  data,
  daySummaries,
  currentMonth,
  onMonthChange,
  selectedDate: controlledSelectedDate,
  onSelectDate,
}: CalendarViewProps) {
  const [internalSelectedDate, setInternalSelectedDate] = useState<string | null>(null);
  const selectedDate = controlledSelectedDate ?? internalSelectedDate;
  const summaries = data ?? daySummaries ?? [];

  const days = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const calStart = startOfWeek(monthStart, { weekStartsOn: 0 });
    const calEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
    return eachDayOfInterval({ start: calStart, end: calEnd });
  }, [currentMonth]);

  const dataMap = useMemo(() => {
    const map: Record<string, DaySummary> = {};
    summaries.forEach((d) => {
      map[d.date] = d;
    });
    return map;
  }, [summaries]);

  const selectedDayData = selectedDate ? dataMap[selectedDate] : null;

  const prevMonth = () => {
    if (!onMonthChange) return;
    const d = new Date(currentMonth);
    d.setMonth(d.getMonth() - 1);
    onMonthChange(d);
  };

  const nextMonth = () => {
    if (!onMonthChange) return;
    const d = new Date(currentMonth);
    d.setMonth(d.getMonth() + 1);
    onMonthChange(d);
  };

  const handleDayClick = (dateStr: string) => {
    if (onSelectDate) {
      onSelectDate(dateStr);
    } else {
      setInternalSelectedDate(dateStr);
    }
  };

  return (
    <div className="bg-cream border border-pebble rounded-2xl p-4 space-y-3">
      {onMonthChange && (
        <div className="flex items-center justify-between pb-1">
          <button
            type="button"
            onClick={prevMonth}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-sand text-stone hover:text-bark transition-colors"
            aria-label="Mês anterior"
          >
            <ChevronLeft size={16} strokeWidth={2} />
          </button>
          <h2 className="text-xs font-semibold text-bark capitalize">
            {format(currentMonth, 'MMMM yyyy', { locale: ptBR })}
          </h2>
          <button
            type="button"
            onClick={nextMonth}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-sand text-stone hover:text-bark transition-colors"
            aria-label="Próximo mês"
          >
            <ChevronRight size={16} strokeWidth={2} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-7 gap-1">
        {WEEKDAYS.map((wd, i) => (
          <div
            key={`${wd}-${i}`}
            className="text-stone text-xs font-medium text-center py-1"
          >
            {wd}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const dateStr = format(day, 'yyyy-MM-dd');
          const inMonth = isSameMonth(day, currentMonth);
          const today = isToday(day);
          const selected = selectedDate === dateStr;
          const summary = dataMap[dateStr];
          const hasActivity = Boolean(
            summary && (summary.income > 0 || summary.expense > 0)
          );
          const dayBalance = summary ? summary.income - summary.expense : 0;

          return (
            <button
              key={dateStr}
              type="button"
              onClick={() => handleDayClick(dateStr)}
              className={`relative flex flex-col items-center justify-start pt-1.5 pb-2 min-h-[50px] rounded-lg text-xs transition-colors p-1 ${
                !inMonth ? 'opacity-20' : ''
              } ${
                selected
                  ? 'bg-bark text-cream rounded-lg'
                  : today
                    ? 'bg-sand ring-1 ring-bark ring-offset-1 rounded-lg'
                    : 'hover:bg-sand rounded-lg'
              }`}
            >
              <span
                className={`text-xs font-medium tabular-nums ${
                  selected
                    ? 'text-cream font-semibold'
                    : today
                      ? 'text-bark font-semibold'
                      : inMonth
                        ? 'text-bark'
                        : 'text-stone'
                }`}
              >
                {format(day, 'd')}
              </span>

              {summary && inMonth && (
                <div className="flex flex-col items-center leading-none mt-1 space-y-0.5">
                  {summary.income > 0 && (
                    <span
                      className={`value text-[9px] font-medium tabular-nums ${
                        selected ? 'text-cream' : 'text-moss'
                      }`}
                    >
                      {formatCompactValue(summary.income)}
                    </span>
                  )}
                  {summary.expense > 0 && (
                    <span
                      className={`value text-[9px] font-medium tabular-nums ${
                        selected ? 'text-sand' : 'text-clay'
                      }`}
                    >
                      {formatCompactValue(summary.expense)}
                    </span>
                  )}
                </div>
              )}

              {hasActivity && inMonth && (
                <span
                  className={`absolute bottom-1 w-1 h-1 rounded-full ${
                    selected
                      ? 'bg-cream'
                      : dayBalance >= 0
                        ? 'bg-moss'
                        : 'bg-clay'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {!onSelectDate && selectedDayData && selectedDayData.transactions.length > 0 && (
        <div className="space-y-2 pt-3 border-t border-pebble">
          <p className="text-stone text-xs font-medium px-1">
            {format(parseISO(selectedDate!), "dd 'de' MMMM", { locale: ptBR })}
          </p>
          <div className="divide-y divide-pebble">
            {selectedDayData.transactions.map((tx) => (
              <TransactionItem key={tx.id} transaction={tx} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
