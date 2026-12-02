'use client';

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { formatCurrency } from '@/lib/utils';
import { usePrivacy } from '@/contexts/PrivacyContext';
import BranchIcon from './BranchIcon';

export interface MonthlyPulseDatum {
  label: string;
  income: number;
  expense: number;
}

interface MonthlyPulseChartProps {
  data: MonthlyPulseDatum[];
}

interface TooltipItem {
  dataKey?: string;
  value?: number;
}

function PulseTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipItem[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const inc = Number(payload.find((p) => p.dataKey === 'income')?.value ?? 0);
  const exp = Number(payload.find((p) => p.dataKey === 'expense')?.value ?? 0);
  const net = inc - exp;

  return (
    <div className="bg-cream border border-pebble rounded-xl px-3 py-2 text-xs shadow-sm space-y-0.5">
      <p className="text-bark font-semibold capitalize">{label}</p>
      <p className="text-moss font-medium tabular-nums">
        Entradas: {formatCurrency(inc, true)}
      </p>
      <p className="text-clay font-medium tabular-nums">
        Saídas: {formatCurrency(exp, true)}
      </p>
      <p
        className={`pt-0.5 border-t border-pebble/70 font-semibold tabular-nums ${
          net >= 0 ? 'text-moss' : 'text-clay'
        }`}
      >
        Saldo: {formatCurrency(net)}
      </p>
    </div>
  );
}

export default function MonthlyPulseChart({ data }: MonthlyPulseChartProps) {
  const { valuesHidden } = usePrivacy();

  const positiveMonths = data.filter((d) => d.income - d.expense >= 0).length;

  return (
    <div className="bg-cream border border-pebble rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-stone text-xs font-medium uppercase tracking-wider">
            Fluxo mês a mês
          </h3>
          <p className="text-[11px] text-stone mt-0.5">
            Comparativo contínuo entre entradas e saídas
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1 text-moss">
            <BranchIcon type="income" size={14} className="text-moss" />
            Entradas
          </span>
          <span className="inline-flex items-center gap-1 text-clay">
            <BranchIcon type="expense" size={14} className="text-clay" />
            Saídas
          </span>
        </div>
      </div>

      <ResponsiveContainer width="100%" height={185}>
        <AreaChart data={data} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="petecaIncomeWave" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#5F7A3A" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#5F7A3A" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="petecaExpenseWave" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#A06030" stopOpacity={0.24} />
              <stop offset="95%" stopColor="#A06030" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="#D4C4B0"
            strokeOpacity={0.45}
            vertical={false}
          />
          <XAxis
            dataKey="label"
            tick={{ fill: '#9C8B7A', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: '#9C8B7A', fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            width={48}
            tickFormatter={(v: number) =>
              v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`
            }
          />
          <Tooltip content={<PulseTooltip />} />
          <Area
            type="monotone"
            dataKey="income"
            stroke="#5F7A3A"
            strokeWidth={2.2}
            fill="url(#petecaIncomeWave)"
            isAnimationActive={false}
            dot={{ r: 3, fill: '#5F7A3A', strokeWidth: 0 }}
            activeDot={{ r: 5, fill: '#5F7A3A' }}
          />
          <Area
            type="monotone"
            dataKey="expense"
            stroke="#A06030"
            strokeWidth={2.2}
            fill="url(#petecaExpenseWave)"
            isAnimationActive={false}
            dot={{ r: 3, fill: '#A06030', strokeWidth: 0 }}
            activeDot={{ r: 5, fill: '#A06030' }}
          />
        </AreaChart>
      </ResponsiveContainer>

      {/* Net Balance Strip per Month */}
      <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-pebble/80">
        {data.map((m) => {
          const net = m.income - m.expense;
          const isNeg = net < 0;
          return (
            <div
              key={m.label}
              className="rounded-xl bg-sand/80 border border-pebble/80 px-1.5 py-2 text-center min-w-0"
            >
              <p className="text-[10px] font-medium text-stone truncate">{m.label}</p>
              <p
                className={`text-[11px] font-semibold tabular-nums truncate mt-0.5 ${
                  net === 0 ? 'text-stone' : isNeg ? 'text-clay' : 'text-moss'
                }`}
              >
                {valuesHidden
                  ? '•••'
                  : net === 0
                    ? 'R$ 0'
                    : `${net > 0 ? '+' : '-'}${Math.abs(net) >= 1000 ? `${(Math.abs(net) / 1000).toFixed(1)}k` : Math.round(Math.abs(net))}`}
              </p>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-stone text-center">
        {positiveMonths} de {data.length} meses com saldo positivo
      </p>
    </div>
  );
}
