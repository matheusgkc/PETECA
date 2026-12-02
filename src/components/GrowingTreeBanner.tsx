'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Sprout, Settings2, Plus, Minus } from 'lucide-react';
import { usePrivacy } from '@/contexts/PrivacyContext';
import { formatCurrency } from '@/lib/utils';
import type { SavingsGoal } from '@/lib/types';

export interface TreeStage {
  level: number;
  name: string;
}

const TREE_STAGES: TreeStage[] = [
  { level: 1, name: 'Semente' },
  { level: 2, name: 'Broto' },
  { level: 3, name: 'Muda' },
  { level: 4, name: 'Árvore Jovem' },
  { level: 5, name: 'Árvore Frondosa' },
  { level: 6, name: 'Árvore Plena' },
];

type DayPhase = 'morning' | 'afternoon' | 'dusk' | 'night';

function getDayPhase(hourDecimal: number): DayPhase {
  if (hourDecimal >= 6 && hourDecimal < 12) return 'morning';
  if (hourDecimal >= 12 && hourDecimal < 17.5) return 'afternoon';
  if (hourDecimal >= 17.5 && hourDecimal < 19) return 'dusk';
  return 'night';
}

export function getStageForBalance(
  balance: number,
  goal: number
): {
  stage: TreeStage;
  progress: number;
  goalReached: boolean;
} {
  const safeGoal = goal > 0 ? goal : 15000;
  if (balance <= 0) {
    return { stage: TREE_STAGES[0], progress: 0, goalReached: false };
  }

  const ratio = balance / safeGoal;
  const rawPct = Math.min(100, ratio * 100);
  const progress = Math.max(4, rawPct);

  let stage = TREE_STAGES[0];
  if (ratio >= 1) stage = TREE_STAGES[5];
  else if (ratio >= 0.75) stage = TREE_STAGES[4];
  else if (ratio >= 0.5) stage = TREE_STAGES[3];
  else if (ratio >= 0.25) stage = TREE_STAGES[2];
  else if (ratio >= 0.1) stage = TREE_STAGES[1];

  return { stage, progress, goalReached: ratio >= 1 };
}

function MinimalTreeScene({
  level,
  phase,
}: {
  level: number;
  phase: DayPhase;
}) {
  const isNight = phase === 'night';
  const isDusk = phase === 'dusk';

  const skyTop = isNight
    ? '#351F12'
    : isDusk
      ? '#F4E1D2'
      : '#FBF6F0';

  const skyBottom = isNight
    ? '#4D301E'
    : isDusk
      ? '#E7C8B0'
      : '#EFE3D4';

  const distantHill = isNight
    ? '#422819'
    : isDusk
      ? '#DFC0AA'
      : '#E5D5C3';

  const groundHill = isNight
    ? '#2E3B1F'
    : isDusk
      ? '#C3A88B'
      : '#D4C2AA';

  const trunkColor = isNight ? '#261409' : '#5C3D1E';
  const canopyBase = isNight ? '#4A632C' : '#5F7A3A';
  const canopyLight = isNight ? '#5C7A39' : '#739148';

  const sunX = phase === 'morning' ? 314 : phase === 'afternoon' ? 290 : 326;
  const sunY = phase === 'morning' ? 38 : phase === 'afternoon' ? 28 : 66;

  return (
    <svg
      viewBox="0 0 400 138"
      className="w-full h-[132px] block select-none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`Árvore minimalista nível ${level}`}
    >
      <defs>
        <linearGradient id="minimalSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={skyTop} />
          <stop offset="100%" stopColor={skyBottom} />
        </linearGradient>
        <mask id="crescentMask">
          <rect width="400" height="138" fill="white" />
          <circle cx="323" cy="30" r="11" fill="black" />
        </mask>
      </defs>

      {/* Sky backdrop */}
      <rect width="400" height="138" fill="url(#minimalSky)" />

      {/* Celestial body: Sun (day/dusk) or Crescent Moon + stars (night) */}
      {isNight ? (
        <g>
          {/* Quiet stars */}
          <circle cx="64" cy="28" r="1.1" fill="#FBF6F0" fillOpacity="0.6" />
          <circle cx="118" cy="42" r="0.9" fill="#FBF6F0" fillOpacity="0.45" />
          <circle cx="156" cy="22" r="1.2" fill="#FBF6F0" fillOpacity="0.55" />
          <circle cx="256" cy="24" r="1" fill="#FBF6F0" fillOpacity="0.5" />
          <circle cx="284" cy="48" r="0.9" fill="#FBF6F0" fillOpacity="0.4" />
          {/* Crescent moon */}
          <circle
            cx="316"
            cy="35"
            r="14"
            fill="#FBF6F0"
            fillOpacity="0.12"
          />
          <circle
            cx="316"
            cy="35"
            r="11.5"
            fill="#FBF6F0"
            mask="url(#crescentMask)"
          />
        </g>
      ) : (
        <g>
          <circle
            cx={sunX}
            cy={sunY}
            r="20"
            fill={isDusk ? '#D48C54' : '#E8CA9C'}
            fillOpacity="0.28"
          />
          <circle
            cx={sunX}
            cy={sunY}
            r="12"
            fill={isDusk ? '#C47A35' : '#DFB980'}
            fillOpacity="0.9"
          />
        </g>
      )}

      {/* Single soft distant horizon line */}
      <path
        d="M0 108 Q115 88 235 104 T400 98 L400 138 L0 138 Z"
        fill={distantHill}
      />

      {/* Minimal foreground ground */}
      <path
        d="M0 118 Q200 106 400 118 L400 138 L0 138 Z"
        fill={groundHill}
      />

      {/* Subtle shadow at tree base */}
      <ellipse
        cx="200"
        cy="115"
        rx={level <= 2 ? 14 : level === 3 ? 20 : 28}
        ry="3"
        fill={trunkColor}
        fillOpacity="0.16"
      />

      {/* LEVEL 1: Minimal Seed */}
      {level === 1 && (
        <g>
          <path
            d="M200 100 C194.5 103.5 194.5 112.5 200 114.5 C205.5 112.5 205.5 103.5 200 100 Z"
            fill="#7B4A2D"
          />
          <path
            d="M200 100 C200.5 94 205 91.5 207.5 94 C205.5 98 202.5 100 200 100 Z"
            fill={canopyBase}
          />
        </g>
      )}

      {/* LEVEL 2: Minimal Sprout */}
      {level === 2 && (
        <g>
          <path
            d="M200 114 L200 84"
            stroke={canopyBase}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M200 99 C188 98 182 90 185 84 C193 84 199 91 200 99 Z"
            fill={canopyBase}
          />
          <path
            d="M200 91 C212 90 218 82 215 76 C207 76 201 83 200 91 Z"
            fill={canopyLight}
          />
        </g>
      )}

      {/* LEVEL 3: Minimal Young Sapling */}
      {level === 3 && (
        <g>
          <path
            d="M198 115 L198.8 74 L201.2 74 L202 115 Z"
            fill={trunkColor}
          />
          <path
            d="M200 38 C184 40 176 56 180 71 C184 82 192 84 200 84 C208 84 216 82 220 71 C224 56 216 40 200 38 Z"
            fill={canopyBase}
          />
          <path
            d="M200 38 C189 41 182 54 185 68 C191 63 197 56 200 38 Z"
            fill={canopyLight}
            fillOpacity="0.45"
          />
        </g>
      )}

      {/* LEVEL 4: Minimal Young Tree */}
      {level === 4 && (
        <g>
          <path
            d="M194 115 C197 104 197.5 92 197.5 72 L202.5 72 C202.5 92 203 104 206 115 Z"
            fill={trunkColor}
          />
          <path
            d="M199 88 L185 75 M201 84 L214 72"
            stroke={trunkColor}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M174 78 C165 72 166 56 176 51 C179 38 190 31 200 32 C210 31 221 38 224 51 C234 56 235 72 226 78 C217 83 206 81 200 80 C194 81 183 83 174 78 Z"
            fill={canopyBase}
          />
          <path
            d="M178 52 C181 40 191 34 200 35 C208 34 218 40 221 50 C208 55 190 57 178 52 Z"
            fill={canopyLight}
            fillOpacity="0.5"
          />
        </g>
      )}

      {/* LEVEL 5: Minimal Mature Tree */}
      {level === 5 && (
        <g>
          <path
            d="M190 115 C195 102 196 86 196 66 L204 66 C204 86 205 102 210 115 Z"
            fill={trunkColor}
          />
          <path
            d="M197 86 L176 68 M203 82 L224 65"
            stroke={trunkColor}
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <path
            d="M161 77 C150 70 152 52 164 46 C167 31 182 23 200 24 C218 23 233 31 236 46 C248 52 250 70 239 77 C227 83 212 80 200 79 C188 80 173 83 161 77 Z"
            fill={canopyBase}
          />
          <path
            d="M167 47 C171 33 185 26 200 27 C215 26 228 33 232 45 C215 51 184 53 167 47 Z"
            fill={canopyLight}
            fillOpacity="0.5"
          />
        </g>
      )}

      {/* LEVEL 6: Minimal Blossoming Tree */}
      {level >= 6 && (
        <g>
          <path
            d="M187 115 C193 101 195 84 195 63 L205 63 C205 84 207 101 213 115 Z"
            fill={trunkColor}
          />
          <path
            d="M196 85 L170 66 M204 81 L230 63"
            stroke={trunkColor}
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          <path
            d="M150 76 C138 69 140 50 154 43 C158 27 177 19 200 20 C223 19 242 27 246 43 C260 50 262 69 250 76 C237 83 216 80 200 78 C184 80 163 83 150 76 Z"
            fill={canopyBase}
          />
          <path
            d="M158 44 C163 30 180 22 200 23 C220 22 236 30 241 42 C220 49 180 51 158 44 Z"
            fill={canopyLight}
            fillOpacity="0.5"
          />
          {/* Minimal golden dots */}
          <circle cx="170" cy="54" r="2.6" fill="#D4A359" />
          <circle cx="200" cy="34" r="2.8" fill="#D4A359" />
          <circle cx="230" cy="52" r="2.6" fill="#D4A359" />
          <circle cx="187" cy="63" r="2.2" fill="#C47A35" />
          <circle cx="215" cy="64" r="2.2" fill="#C47A35" />
        </g>
      )}
    </svg>
  );
}

interface GrowingTreeBannerProps {
  balance: number;
  goal?: number;
  goals?: SavingsGoal[];
  selectedGoalId?: string;
  onSelectGoal?: (id: string) => void;
  onPlantSeed?: () => void;
  onAdjustGoal?: (goalId: string, delta: number) => Promise<void>;
  loading?: boolean;
}

export default function GrowingTreeBanner({
  balance,
  goal = 15000,
  goals = [],
  selectedGoalId = 'all',
  onSelectGoal,
  onPlantSeed,
  onAdjustGoal,
  loading = false,
}: GrowingTreeBannerProps) {
  const { valuesHidden } = usePrivacy();
  const [phase, setPhase] = useState<DayPhase>('afternoon');
  const [showAdjust, setShowAdjust] = useState(false);
  const [adjustValue, setAdjustValue] = useState('');
  const [adjustBusy, setAdjustBusy] = useState(false);

  const handleAdjust = async (sign: 1 | -1) => {
    if (!activeSingleGoal || !onAdjustGoal) return;
    const val = parseFloat(adjustValue.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) return;
    setAdjustBusy(true);
    try {
      await onAdjustGoal(activeSingleGoal.id, sign * val);
      setAdjustValue('');
      setShowAdjust(false);
    } finally {
      setAdjustBusy(false);
    }
  };

  useEffect(() => {
    const updatePhase = () => {
      const now = new Date();
      const dec = now.getHours() + now.getMinutes() / 60;
      setPhase(getDayPhase(dec));
    };
    updatePhase();
    const timer = setInterval(updatePhase, 60_000);
    return () => clearInterval(timer);
  }, []);

  const activeSingleGoal =
    selectedGoalId !== 'all' ? goals.find((g) => g.id === selectedGoalId) : undefined;

  const hasGoals = goals.length > 0;
  const effectiveBalance = activeSingleGoal
    ? Number(activeSingleGoal.current_amount || 0)
    : hasGoals
      ? goals.reduce((s, g) => s + Number(g.current_amount || 0), 0)
      : balance;

  const effectiveGoal = activeSingleGoal
    ? Number(activeSingleGoal.target_amount || 0)
    : hasGoals
      ? goals.reduce((s, g) => s + Number(g.target_amount || 0), 0)
      : goal;

  const safeGoal = effectiveGoal > 0 ? effectiveGoal : 15000;
  const { stage, progress, goalReached } = getStageForBalance(
    effectiveBalance,
    safeGoal
  );

  if (loading) {
    return (
      <div className="bg-cream border border-pebble rounded-2xl overflow-hidden">
        <div className="h-[132px] bg-sand animate-pulse" />
        <div className="px-4 py-3 space-y-2">
          <div className="h-3.5 w-32 bg-sand animate-pulse rounded-lg" />
          <div className="h-1 w-full bg-sand animate-pulse rounded-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-cream border border-pebble rounded-2xl overflow-hidden shadow-sm">
      <MinimalTreeScene level={stage.level} phase={phase} />

      <div className="px-4 py-3 border-t border-pebble space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="font-display text-sm font-medium text-bark truncate">
              {activeSingleGoal
                ? `${activeSingleGoal.name} • ${stage.name}`
                : hasGoals
                  ? `Jardim das caixinhas • ${stage.name}`
                  : stage.name}
            </span>
            <span className="text-[11px] text-stone shrink-0">
              Nível {stage.level}/6
            </span>
          </div>

          {valuesHidden ? (
            <span className="text-[11px] font-medium text-stone tabular-nums shrink-0">
              ••••
            </span>
          ) : goalReached ? (
            <span className="text-[11px] font-medium text-moss shrink-0">
              Meta atingida
            </span>
          ) : (
            <span className="text-[11px] text-stone shrink-0">
              {hasGoals ? (
                <>
                  <strong className="value text-bark font-semibold tabular-nums">
                    {formatCurrency(effectiveBalance, true)}
                  </strong>{' '}
                  de{' '}
                  <strong className="value text-bark font-semibold tabular-nums">
                    {formatCurrency(safeGoal, true)}
                  </strong>
                </>
              ) : (
                <>
                  Meta{' '}
                  <strong className="value text-bark font-semibold tabular-nums">
                    {formatCurrency(safeGoal, true)}
                  </strong>
                </>
              )}
            </span>
          )}
        </div>

        <div className="w-full h-1.5 rounded-full bg-sand overflow-hidden">
          <div
            className="h-full rounded-full bg-moss transition-all duration-700"
            style={{ width: `${valuesHidden ? 0 : progress}%` }}
          />
        </div>

        {hasGoals ? (
          <div className="space-y-2 pt-0.5">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => {
                  setShowAdjust(false);
                  onSelectGoal?.('all');
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 transition-colors ${
                  selectedGoalId === 'all'
                    ? 'bg-bark text-cream'
                    : 'bg-sand border border-pebble text-stone hover:text-bark'
                }`}
              >
                <Sprout size={11} strokeWidth={2} />
                <span>Todas</span>
              </button>
              {goals.map((g) => {
                const selected = selectedGoalId === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setShowAdjust(false);
                      onSelectGoal?.(g.id);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 transition-colors ${
                      selected
                        ? 'bg-moss text-white'
                        : 'bg-sand border border-pebble text-stone hover:text-bark'
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: selected ? '#FFFFFF' : g.color || '#5F7A3A' }}
                    />
                    <span>{g.name}</span>
                  </button>
                );
              })}
              <Link
                href="/settings#caixinhas"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sand/70 border border-pebble text-[11px] font-medium text-stone hover:text-bark shrink-0 transition-colors ml-auto"
                title="Criar ou editar caixinhas"
              >
                <Settings2 size={11} strokeWidth={2} />
                <span>Gerenciar</span>
              </Link>
            </div>

            {activeSingleGoal && onAdjustGoal && (
              <div className="pt-0.5">
                {!showAdjust ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-stone tabular-nums">
                      {valuesHidden
                        ? '•••• guardado'
                        : `${Math.min(100, (Number(activeSingleGoal.current_amount || 0) / Math.max(1, Number(activeSingleGoal.target_amount || 1))) * 100).toFixed(0)}% da semente`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAdjust(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-moss/15 text-moss hover:bg-moss hover:text-white text-[11px] font-medium transition-colors"
                    >
                      <Plus size={11} strokeWidth={2.2} />
                      <span>Guardar / Retirar</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0.01"
                      placeholder="Valor (R$)"
                      value={adjustValue}
                      onChange={(e) => setAdjustValue(e.target.value)}
                      className="flex-1 min-w-0 bg-sand border border-pebble rounded-lg px-2.5 py-1.5 text-base sm:text-xs text-bark focus:outline-none focus:border-bark tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={adjustBusy}
                      onClick={() => handleAdjust(1)}
                      className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-lg bg-moss text-white text-[11px] font-medium shrink-0 disabled:opacity-50"
                    >
                      <Plus size={11} strokeWidth={2.2} />
                      <span>Guardar</span>
                    </button>
                    <button
                      type="button"
                      disabled={adjustBusy}
                      onClick={() => handleAdjust(-1)}
                      className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-lg bg-sand border border-pebble text-clay text-[11px] font-medium shrink-0 disabled:opacity-50"
                    >
                      <Minus size={11} strokeWidth={2.2} />
                      <span>Retirar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAdjust(false);
                        setAdjustValue('');
                      }}
                      className="px-2 py-1.5 text-[11px] text-stone hover:text-bark shrink-0"
                    >
                      Fechar
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <p className="text-[11px] text-stone">
              Crie suas caixinhas nas configurações para cultivar esta árvore.
            </p>
            {onPlantSeed ? (
              <button
                type="button"
                onClick={onPlantSeed}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-moss/15 text-moss hover:bg-moss hover:text-white text-[11px] font-medium shrink-0 transition-colors"
              >
                <Sprout size={11} strokeWidth={2} />
                <span>Criar caixinha</span>
              </button>
            ) : (
              <Link
                href="/settings#caixinhas"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-moss/15 text-moss hover:bg-moss hover:text-white text-[11px] font-medium shrink-0 transition-colors"
              >
                <Sprout size={11} strokeWidth={2} />
                <span>Criar caixinha</span>
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
