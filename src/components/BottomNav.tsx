'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Sprout, ReceiptText, CalendarDays, BarChart2 } from 'lucide-react';

const tabs = [
  { href: '/', icon: Sprout, label: 'Início' },
  { href: '/transactions', icon: ReceiptText, label: 'Extrato' },
  { href: '/calendar', icon: CalendarDays, label: 'Calendário' },
  { href: '/reports', icon: BarChart2, label: 'Relatórios' },
];

export default function BottomNav() {
  const pathname = usePathname();
  if (pathname === '/login') return null;

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30 bg-dark-bark border-t border-bark/40 pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-lg mx-auto flex items-center justify-around px-2 py-2.5">
        {tabs.map(({ href, icon: Icon, label }) => {
          const active = pathname === href;
          return (
            <Link key={href} href={href} className="flex flex-col items-center gap-1 px-4 py-1">
              <Icon
                size={21}
                className={active ? 'text-cream' : 'text-cream/50'}
                strokeWidth={active ? 2.1 : 1.7}
              />
              <span
                className={`text-[10px] font-medium tracking-wide ${active ? 'text-cream' : 'text-cream/50'}`}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
