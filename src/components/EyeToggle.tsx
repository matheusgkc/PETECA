'use client';
import { Eye, EyeOff } from 'lucide-react';
import { usePrivacy } from '@/contexts/PrivacyContext';

interface EyeToggleProps {
  isHidden?: boolean;
  onToggle?: () => void;
}

export default function EyeToggle({ isHidden, onToggle }: EyeToggleProps) {
  const privacy = usePrivacy();
  const hidden = isHidden ?? privacy.valuesHidden;
  const handleToggle = onToggle ?? privacy.togglePrivacy;

  return (
    <button
      type="button"
      onClick={handleToggle}
      className="p-2 rounded-xl bg-sand border border-pebble text-stone hover:text-bark transition-colors"
      aria-label={hidden ? 'Mostrar valores' : 'Ocultar valores'}
      title={hidden ? 'Mostrar valores' : 'Ocultar valores'}
    >
      {hidden ? (
        <EyeOff size={18} strokeWidth={1.8} />
      ) : (
        <Eye size={18} strokeWidth={1.8} />
      )}
    </button>
  );
}
