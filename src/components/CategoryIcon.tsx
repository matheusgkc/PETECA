'use client';

import type { LucideIcon } from 'lucide-react';
import {
  Utensils,
  Coffee,
  ShoppingCart,
  ShoppingBag,
  Car,
  Fuel,
  Plane,
  Home,
  Zap,
  Wifi,
  Wrench,
  HeartPulse,
  Dumbbell,
  PawPrint,
  Scissors,
  BookOpen,
  Gamepad2,
  Clapperboard,
  Music,
  Gift,
  Smartphone,
  Briefcase,
  Wallet,
  PiggyBank,
  TrendingUp,
  Sprout,
  Leaf,
  Tag,
} from 'lucide-react';

export interface CategoryIconOption {
  key: string;
  label: string;
  icon: LucideIcon;
}

export const CATEGORY_ICON_OPTIONS: CategoryIconOption[] = [
  { key: 'utensils', label: 'Alimentação', icon: Utensils },
  { key: 'coffee', label: 'Café', icon: Coffee },
  { key: 'shopping-cart', label: 'Mercado', icon: ShoppingCart },
  { key: 'shopping-bag', label: 'Compras', icon: ShoppingBag },
  { key: 'car', label: 'Carro', icon: Car },
  { key: 'fuel', label: 'Combustível', icon: Fuel },
  { key: 'plane', label: 'Viagem', icon: Plane },
  { key: 'home', label: 'Moradia', icon: Home },
  { key: 'zap', label: 'Energia', icon: Zap },
  { key: 'wifi', label: 'Internet', icon: Wifi },
  { key: 'wrench', label: 'Manutenção', icon: Wrench },
  { key: 'heart-pulse', label: 'Saúde', icon: HeartPulse },
  { key: 'dumbbell', label: 'Academia', icon: Dumbbell },
  { key: 'paw-print', label: 'Pets', icon: PawPrint },
  { key: 'scissors', label: 'Cuidados', icon: Scissors },
  { key: 'book-open', label: 'Educação', icon: BookOpen },
  { key: 'gamepad-2', label: 'Lazer', icon: Gamepad2 },
  { key: 'clapperboard', label: 'Cinema', icon: Clapperboard },
  { key: 'music', label: 'Música', icon: Music },
  { key: 'gift', label: 'Presentes', icon: Gift },
  { key: 'smartphone', label: 'Assinaturas', icon: Smartphone },
  { key: 'briefcase', label: 'Trabalho', icon: Briefcase },
  { key: 'wallet', label: 'Salário', icon: Wallet },
  { key: 'piggy-bank', label: 'Reserva', icon: PiggyBank },
  { key: 'trending-up', label: 'Investimentos', icon: TrendingUp },
  { key: 'sprout', label: 'Rendimentos', icon: Sprout },
  { key: 'leaf', label: 'Natureza', icon: Leaf },
  { key: 'tag', label: 'Outros', icon: Tag },
];

const ICON_MAP: Record<string, LucideIcon> = Object.fromEntries(
  CATEGORY_ICON_OPTIONS.map((opt) => [opt.key, opt.icon])
);

export function resolveCategoryIconKey(name?: string | null): string {
  if (name && ICON_MAP[name]) return name;
  return 'tag';
}

interface CategoryIconProps {
  name?: string | null;
  size?: number;
  className?: string;
  strokeWidth?: number;
}

export default function CategoryIcon({
  name,
  size = 16,
  className = '',
  strokeWidth = 1.9,
}: CategoryIconProps) {
  const Icon = (name && ICON_MAP[name]) || Tag;
  return <Icon size={size} className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
}
