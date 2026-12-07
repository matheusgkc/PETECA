'use client';

import {
  format,
  parseISO,
  addDays,
  subDays,
  addWeeks,
  subWeeks,
  addMonths,
  subMonths,
  addYears,
  subYears,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PeriodFilter } from '@/lib/types';
import { getPeriodDates } from '@/lib/utils';

type PeriodType = PeriodFilter['type'];

interface PeriodSelectorProps {
  currentPeriod?: PeriodType;
  onPeriodChange?: (period: PeriodType) => void;
  onNavigate?: (direction: 'prev' | 'next') => void;
  periodLabel?: string;
  customStartDate?: string;
  customEndDate?: string;
  onCustomDateChange?: (start: string, end: string) => void;
  period?: PeriodFilter;
  onChange?: (period: PeriodFilter) => void;
}

const periods: { value: PeriodType; label: string }[] = [
  { value: 'day', label: 'Dia' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mês' },
  { value: 'year', label: 'Ano' },
  { value: 'custom', label: 'Período' },
];

function computePeriodLabel(period: PeriodFilter): string {
  const start = parseISO(period.startDate);
  const end = parseISO(period.endDate);

  switch (period.type) {
    case 'day':
      return format(start, "dd 'de' MMMM yyyy", { locale: ptBR });
    case 'week':
      return `${format(start, 'dd MMM', { locale: ptBR })} – ${format(end, 'dd MMM', { locale: ptBR })}`;
    case 'month':
      return format(start, 'MMMM yyyy', { locale: ptBR });
    case 'year':
      return format(start, 'yyyy');
    default:
      return `${format(start, 'dd/MM/yy')} a ${format(end, 'dd/MM/yy')}`;
  }
}

export default function PeriodSelector({
  currentPeriod,
  onPeriodChange,
  onNavigate,
  periodLabel,
  customStartDate,
  customEndDate,
  onCustomDateChange,
  period,
  onChange,
}: PeriodSelectorProps) {
  const activeType: PeriodType = period?.type ?? currentPeriod ?? 'month';
  const activeLabel = periodLabel ?? (period ? computePeriodLabel(period) : '');
  const startVal = customStartDate ?? period?.startDate ?? '';
  const endVal = customEndDate ?? period?.endDate ?? '';
  const currentBounds = getPeriodDates(activeType);
  const isCurrentPeriod = period
    ? period.startDate <= currentBounds.endDate && period.endDate >= currentBounds.startDate
    : true;

  const handleTabClick = (nextType: PeriodType) => {
    if (onPeriodChange) {
      onPeriodChange(nextType);
    }
    if (onChange) {
      if (nextType === 'custom' && period) {
        onChange({ ...period, type: 'custom' });
      } else {
        onChange({ type: nextType, ...getPeriodDates(nextType) });
      }
    }
  };

  const handleNavigate = (direction: 'prev' | 'next') => {
    if (onNavigate) {
      onNavigate(direction);
      return;
    }
    if (!onChange || !period) return;

    const ref = parseISO(period.startDate);
    let nextRef = ref;

    switch (period.type) {
      case 'day':
        nextRef = direction === 'prev' ? subDays(ref, 1) : addDays(ref, 1);
        break;
      case 'week':
        nextRef = direction === 'prev' ? subWeeks(ref, 1) : addWeeks(ref, 1);
        break;
      case 'month':
        nextRef = direction === 'prev' ? subMonths(ref, 1) : addMonths(ref, 1);
        break;
      case 'year':
        nextRef = direction === 'prev' ? subYears(ref, 1) : addYears(ref, 1);
        break;
      default:
        break;
    }

    onChange({
      type: period.type,
      ...getPeriodDates(period.type, nextRef),
    });
  };

  const handleCustomDates = (start: string, end: string) => {
    if (onCustomDateChange) {
      onCustomDateChange(start, end);
    }
    if (onChange) {
      onChange({
        type: 'custom',
        startDate: start,
        endDate: end,
      });
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="bg-sand rounded-xl p-1 flex gap-1">
        {periods.map((p) => (
          <button
            key={p.value}
            type="button"
            onClick={() => handleTabClick(p.value)}
            className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
              activeType === p.value
                ? 'bg-bark text-cream'
                : 'text-stone hover:text-bark'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {activeType !== 'custom' ? (
        <div className="flex justify-between items-center">
          <button
            type="button"
            onClick={() => handleNavigate('prev')}
            className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
            aria-label="Período anterior"
          >
            <ChevronLeft className="w-4 h-4" strokeWidth={2} />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <p className="text-bark font-semibold capitalize truncate">{activeLabel}</p>
            {!isCurrentPeriod && onChange && (
              <button
                type="button"
                onClick={() =>
                  onChange({ type: activeType, ...getPeriodDates(activeType) })
                }
                className="px-2 py-0.5 rounded-lg bg-moss/12 text-moss hover:bg-moss hover:text-white text-[10px] font-semibold transition-colors shrink-0"
              >
                {activeType === 'day' ? 'Hoje' : 'Atual'}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleNavigate('next')}
            className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
            aria-label="Próximo período"
          >
            <ChevronRight className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 min-w-0 w-full">
          <div className="min-w-0 overflow-hidden">
            <label className="text-[11px] font-medium text-stone mb-1 block">Início</label>
            <input
              type="date"
              value={startVal}
              onChange={(e) => handleCustomDates(e.target.value, endVal)}
              className="w-full min-w-0 max-w-full h-[42px] appearance-none bg-sand border border-pebble rounded-xl px-2.5 py-2 text-base sm:text-sm text-bark focus:outline-none focus:border-bark"
            />
          </div>
          <div className="min-w-0 overflow-hidden">
            <label className="text-[11px] font-medium text-stone mb-1 block">Fim</label>
            <input
              type="date"
              value={endVal}
              onChange={(e) => handleCustomDates(startVal, e.target.value)}
              className="w-full min-w-0 max-w-full h-[42px] appearance-none bg-sand border border-pebble rounded-xl px-2.5 py-2 text-base sm:text-sm text-bark focus:outline-none focus:border-bark"
            />
          </div>
        </div>
      )}
    </div>
  );
}
