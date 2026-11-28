'use client';

import { ReceiptText, Plus } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export default function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="bg-cream border border-pebble rounded-2xl flex flex-col items-center justify-center py-10 px-6 text-center">
      <div className="w-14 h-14 rounded-2xl bg-sand flex items-center justify-center mb-4">
        <ReceiptText className="text-stone" size={24} strokeWidth={1.6} />
      </div>
      <h3 className="text-bark font-semibold text-base mb-1">{title}</h3>
      {description && (
        <p className="text-stone text-sm mb-6 leading-relaxed max-w-xs">{description}</p>
      )}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center gap-1.5 bg-bark text-cream rounded-xl px-6 py-3 text-sm font-medium hover:bg-soil transition-colors active:scale-[0.98]"
        >
          <Plus size={16} strokeWidth={2} />
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  );
}
