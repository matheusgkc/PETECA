'use client';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts';
import { EyeOff } from 'lucide-react';
import { formatCurrency } from '@/lib/utils';
import { usePrivacy } from '@/contexts/PrivacyContext';
import type { CategorySummary } from '@/lib/types';
import BranchIcon from './BranchIcon';
import CategoryIcon from './CategoryIcon';

export interface IncomeExpenseDatum {
  name?: string;
  label?: string;
  income: number;
  expense: number;
}

interface IncomeExpenseChartProps {
  data: IncomeExpenseDatum[];
  title?: string;
}

interface TooltipPayloadItem {
  dataKey?: string;
  color?: string;
  value?: number;
}

interface BranchBarShapeProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  kind: 'income' | 'expense';
}

function BranchBarShape({ x, y, width, height, kind }: BranchBarShapeProps) {
  if (
    x === undefined ||
    y === undefined ||
    width === undefined ||
    height === undefined ||
    height <= 0
  ) {
    return null;
  }

  const bottomY = y + height;
  const h = Math.max(height, 4);
  const topY = bottomY - h;
  const cx = x + width / 2;
  const color = kind === 'income' ? '#5F7A3A' : '#A06030';
  const strokeW = Math.min(4.2, Math.max(2.2, width * 0.22));
  const sway = kind === 'income' ? -Math.min(1.8, width * 0.1) : Math.min(1.8, width * 0.1);

  const stemPath = `M ${cx} ${bottomY} Q ${cx + sway} ${bottomY - h * 0.5}, ${cx} ${topY}`;

  if (kind === 'income') {
    const leafSpread = Math.min(7.5, Math.max(3.5, width * 0.42));
    return (
      <g>
        <path
          d={stemPath}
          stroke={color}
          strokeWidth={strokeW}
          strokeLinecap="round"
          fill="none"
        />
        {/* Crown sprout */}
        {h >= 8 && (
          <path
            d={`M ${cx} ${topY + 2} C ${cx - 3.2} ${topY - 2.5}, ${cx + 1.5} ${topY - 6}, ${cx + 3.2} ${topY - 1} C ${cx + 2.4} ${topY + 1.8}, ${cx + 0.8} ${topY + 2.5}, ${cx} ${topY + 2} Z`}
            fill={color}
          />
        )}
        {/* Upper-right leaf */}
        {h >= 24 && (
          <path
            d={`M ${cx} ${topY + h * 0.28} C ${cx + leafSpread} ${topY + h * 0.22}, ${cx + leafSpread + 0.5} ${topY + h * 0.12}, ${cx + 1.2} ${topY + h * 0.14} Z`}
            fill="#6F8C46"
          />
        )}
        {/* Middle-left leaf */}
        {h >= 40 && (
          <path
            d={`M ${cx - 0.5} ${topY + h * 0.52} C ${cx - leafSpread} ${topY + h * 0.46}, ${cx - leafSpread - 0.5} ${topY + h * 0.36}, ${cx - 1.2} ${topY + h * 0.38} Z`}
            fill={color}
          />
        )}
        {/* Lower-right leaf */}
        {h >= 72 && (
          <path
            d={`M ${cx - 0.4} ${topY + h * 0.74} C ${cx + leafSpread * 0.88} ${topY + h * 0.69}, ${cx + leafSpread * 0.92} ${topY + h * 0.6}, ${cx + 0.9} ${topY + h * 0.62} Z`}
            fill="#7A9A4E"
          />
        )}
      </g>
    );
  }

  // Expense: bare woody branch with forked twigs
  const twigSpread = Math.min(6.5, Math.max(3, width * 0.38));
  return (
    <g>
      <path
        d={stemPath}
        stroke={color}
        strokeWidth={strokeW}
        strokeLinecap="round"
        fill="none"
      />
      {h >= 12 && (
        <path
          d={`M ${cx} ${topY + 5} L ${cx - twigSpread * 0.7} ${topY}`}
          stroke={color}
          strokeWidth={Math.max(1.8, strokeW * 0.65)}
          strokeLinecap="round"
        />
      )}
      {h >= 28 && (
        <path
          d={`M ${cx + 0.5} ${topY + h * 0.36} L ${cx + twigSpread} ${topY + h * 0.24}`}
          stroke="#B8703C"
          strokeWidth={Math.max(1.6, strokeW * 0.6)}
          strokeLinecap="round"
        />
      )}
      {h >= 48 && (
        <path
          d={`M ${cx + 0.6} ${topY + h * 0.62} L ${cx - twigSpread} ${topY + h * 0.5}`}
          stroke={color}
          strokeWidth={Math.max(1.6, strokeW * 0.6)}
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

function BranchChartLegend() {
  return (
    <div className="flex items-center justify-center gap-5 pt-2 text-xs font-medium text-bark">
      <div className="inline-flex items-center gap-1.5">
        <BranchIcon type="income" size={16} className="text-moss" />
        <span>Entradas</span>
      </div>
      <div className="inline-flex items-center gap-1.5">
        <BranchIcon type="expense" size={16} className="text-clay" />
        <span>Saídas</span>
      </div>
    </div>
  );
}

function CustomBarTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-cream border border-pebble rounded-xl px-3 py-2 text-xs shadow-sm">
      <p className="text-stone mb-1 font-medium">{label}</p>
      {payload.map((p) => (
        <p
          key={p.dataKey}
          style={{ color: p.dataKey === 'income' ? '#5F7A3A' : '#A06030' }}
          className="font-semibold tabular-nums"
        >
          {p.dataKey === 'income' ? 'Entradas' : 'Saídas'}:{' '}
          {formatCurrency(Number(p.value ?? 0), true)}
        </p>
      ))}
    </div>
  );
}

export function IncomeExpenseChart({
  data,
  title = 'Entradas e saídas',
}: IncomeExpenseChartProps) {
  const { valuesHidden } = usePrivacy();
  const normalizedData = data.map((d) => ({
    name: d.name ?? d.label ?? '',
    income: d.income,
    expense: d.expense,
  }));

  return (
    <div className="bg-cream border border-pebble rounded-2xl p-5">
      <h3 className="text-stone text-xs font-medium uppercase tracking-wider mb-4">
        {title}
      </h3>
      {valuesHidden ? (
        <div className="h-[210px] rounded-xl bg-sand/70 border border-pebble/80 flex flex-col items-center justify-center gap-2 text-stone">
          <EyeOff size={22} strokeWidth={1.7} />
          <p className="text-xs font-medium">Gráfico oculto no modo privacidade</p>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={210}>
          <BarChart data={normalizedData} barGap={6}>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="#D4C4B0"
              strokeOpacity={0.5}
              vertical={false}
            />
            <XAxis
              dataKey="name"
              tick={{ fill: '#9C8B7A', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: '#9C8B7A', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={52}
              tickFormatter={(v: number) =>
                v >= 1000 ? `R$${(v / 1000).toFixed(0)}k` : `R$${v}`
              }
            />
            <Tooltip
              content={<CustomBarTooltip />}
              cursor={{ fill: 'rgba(92, 61, 30, 0.06)' }}
            />
            <Legend content={<BranchChartLegend />} />
            <Bar
              dataKey="income"
              fill="#5F7A3A"
              maxBarSize={28}
              isAnimationActive={false}
              shape={<BranchBarShape kind="income" />}
            />
            <Bar
              dataKey="expense"
              fill="#A06030"
              maxBarSize={28}
              isAnimationActive={false}
              shape={<BranchBarShape kind="expense" />}
            />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

export interface CategoryPieDatum {
  name: string;
  value: number;
  color: string;
  icon?: string;
}

interface CategoryPieChartProps {
  data?: CategoryPieDatum[];
  categories?: CategorySummary[];
}

export function CategoryPieChart({ data, categories }: CategoryPieChartProps) {
  const { valuesHidden } = usePrivacy();
  const chartData: CategoryPieDatum[] =
    data ??
    (categories ?? []).map((cs) => ({
      name: cs.category.name,
      value: cs.total,
      color: cs.category.color,
      icon: cs.category.icon,
    }));

  const total = chartData.reduce((s, d) => s + d.value, 0);

  if (chartData.length === 0) {
    return (
      <div className="bg-cream border border-pebble rounded-2xl p-6 text-center text-xs text-stone">
        Sem dados de categorias para exibir
      </div>
    );
  }

  return (
    <div className="bg-cream border border-pebble rounded-2xl p-5">
      <h3 className="text-stone text-xs font-medium uppercase tracking-wider mb-2">
        Gastos por categoria
      </h3>
      {valuesHidden ? (
        <div className="h-[190px] rounded-xl bg-sand/70 border border-pebble/80 flex flex-col items-center justify-center gap-2 text-stone">
          <EyeOff size={22} strokeWidth={1.7} />
          <p className="text-xs font-medium">Gráfico oculto no modo privacidade</p>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={190}>
          <PieChart>
            <Pie
              data={chartData}
              cx="50%"
              cy="50%"
              innerRadius={56}
              outerRadius={78}
              paddingAngle={2}
              cornerRadius={4}
              dataKey="value"
              stroke="#FBF6F0"
              strokeWidth={2}
            >
              {chartData.map((entry, i) => (
                <Cell key={`${entry.name}-${i}`} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: number) => formatCurrency(value, true)}
              contentStyle={{
                backgroundColor: '#FBF6F0',
                border: '1px solid #D4C4B0',
                borderRadius: 12,
                fontSize: 12,
                color: '#5C3D1E',
              }}
              itemStyle={{ color: '#5C3D1E', fontWeight: 600 }}
            />
          </PieChart>
        </ResponsiveContainer>
      )}

      <div className="space-y-3 mt-4">
        {chartData.map((item) => {
          const pct = total > 0 ? (item.value / total) * 100 : 0;
          return (
            <div key={item.name} className="space-y-1.5">
              <div className="flex items-center gap-2.5 text-xs">
                <span
                  className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-white"
                  style={{ backgroundColor: item.color }}
                >
                  <CategoryIcon name={item.icon} size={12} strokeWidth={2} />
                </span>
                <span className="text-bark flex-1 truncate font-medium">{item.name}</span>
                <span className="value text-bark font-semibold tabular-nums">
                  {valuesHidden ? '••••' : formatCurrency(item.value, true)}
                </span>
                <span className="text-stone w-9 text-right tabular-nums">
                  {valuesHidden ? '••' : `${pct.toFixed(0)}%`}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-sand overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${valuesHidden ? 0 : pct}%`, backgroundColor: item.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface TrendLineChartProps {
  data: { date: string; balance: number }[];
}

export function TrendLineChart({ data }: TrendLineChartProps) {
  const { valuesHidden } = usePrivacy();

  return (
    <div className="bg-cream border border-pebble rounded-2xl p-5">
      <h3 className="text-stone text-xs font-medium uppercase tracking-wider mb-4">
        Evolução do saldo
      </h3>
      {valuesHidden ? (
        <div className="h-[165px] rounded-xl bg-sand/70 border border-pebble/80 flex flex-col items-center justify-center gap-2 text-stone">
          <EyeOff size={22} strokeWidth={1.7} />
          <p className="text-xs font-medium">Gráfico oculto no modo privacidade</p>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={165}>
        <AreaChart data={data}>
          <defs>
            <linearGradient id="balanceGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5C3D1E" stopOpacity={0.18} />
              <stop offset="100%" stopColor="#5C3D1E" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="#D4C4B0"
            strokeOpacity={0.45}
            vertical={false}
          />
          <XAxis
            dataKey="date"
            tick={{ fill: '#9C8B7A', fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(val: string) =>
              val.length >= 10 ? val.slice(8, 10) + '/' + val.slice(5, 7) : val
            }
          />
          <YAxis
            tick={{ fill: '#9C8B7A', fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            width={48}
            tickFormatter={(v: number) =>
              Math.abs(v) >= 1000 ? `R$${(v / 1000).toFixed(0)}k` : `R$${v}`
            }
          />
          <Tooltip
            formatter={(value: number) => formatCurrency(value, true)}
            labelFormatter={(val: string) =>
              val.length >= 10 ? val.slice(8, 10) + '/' + val.slice(5, 7) : val
            }
            labelStyle={{ color: '#9C8B7A', fontSize: 11 }}
            contentStyle={{
              backgroundColor: '#FBF6F0',
              border: '1px solid #D4C4B0',
              borderRadius: 12,
              fontSize: 12,
            }}
            itemStyle={{ color: '#5C3D1E', fontWeight: 600 }}
          />
          <Area
            type="monotone"
            dataKey="balance"
            name="Saldo"
            stroke="#5C3D1E"
            strokeWidth={2}
            fill="url(#balanceGradient)"
          />
        </AreaChart>
      </ResponsiveContainer>
      )}
    </div>
  );
}
