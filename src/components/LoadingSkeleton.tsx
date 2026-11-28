'use client';

import type { CSSProperties } from 'react';

type SkeletonVariant = 'card' | 'list' | 'chart';

interface LoadingSkeletonProps {
  variant?: SkeletonVariant;
  type?: SkeletonVariant;
  count?: number;
}

function SkeletonPulse({
  className = '',
  style,
}: {
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      className={`bg-sand animate-pulse rounded-xl ${className}`}
      style={style}
    />
  );
}

function CardSkeleton() {
  return (
    <div className="bg-cream border border-pebble rounded-2xl p-5 space-y-5">
      <SkeletonPulse className="h-3.5 w-24 mx-auto" />
      <SkeletonPulse className="h-8 w-40 mx-auto" />
      <div className="grid grid-cols-2 gap-6 pt-4 border-t border-pebble">
        <SkeletonPulse className="h-10 rounded-xl" />
        <SkeletonPulse className="h-10 rounded-xl" />
      </div>
    </div>
  );
}

function ListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-3">
      <SkeletonPulse className="h-3.5 w-20" />
      <div className="bg-cream border border-pebble rounded-2xl divide-y divide-pebble overflow-hidden">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="px-4 py-3.5 flex items-center gap-3">
            <SkeletonPulse className="w-9 h-9 rounded-full shrink-0" />
            <div className="flex-1 space-y-2">
              <SkeletonPulse className="h-3.5 w-36" />
              <SkeletonPulse className="h-2.5 w-20" />
            </div>
            <SkeletonPulse className="h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}

function ChartSkeleton() {
  return (
    <div className="bg-cream border border-pebble rounded-2xl p-5 space-y-4">
      <SkeletonPulse className="h-3.5 w-32" />
      <div className="flex items-end gap-2 h-36">
        {[40, 65, 50, 80, 55, 70, 45].map((h, i) => (
          <SkeletonPulse key={i} className="flex-1" style={{ height: `${h}%` }} />
        ))}
      </div>
    </div>
  );
}

export default function LoadingSkeleton({
  variant,
  type,
  count = 5,
}: LoadingSkeletonProps) {
  const resolved = variant ?? type ?? 'list';

  switch (resolved) {
    case 'card':
      return <CardSkeleton />;
    case 'chart':
      return <ChartSkeleton />;
    case 'list':
    default:
      return <ListSkeleton count={count} />;
  }
}
