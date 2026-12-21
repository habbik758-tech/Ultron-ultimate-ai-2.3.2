import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';

/**
 * Returns crisp dark ink (#09090B) on bright accents (e.g. #FFB938 Amber Gold,
 * #3ee6ff Cyan, #3dffa8 Emerald) and pure white on darker accents so primary
 * buttons always meet WCAG AA contrast across every accent theme.
 */
export function getAccentInk(hex: string): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return '#09090B';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.48 ? '#09090B' : '#FFFFFF';
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function M3Card({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-3xl border border-white/[0.06] bg-[#191920] shadow-[0_1px_0_0_rgba(255,255,255,0.03)_inset] ${className}`}
    >
      {children}
    </div>
  );
}

export function M3Surface({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-2xl border border-white/[0.06] bg-[#141419] ${className}`}>
      {children}
    </div>
  );
}

export function M3SectionLabel({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 px-1">
      <h2 className="text-[13px] font-display font-semibold tracking-wide text-[#A1A1AA]">
        {children}
      </h2>
      {action}
    </div>
  );
}

interface M3ListRowProps {
  icon: ReactNode;
  iconBg?: string;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  active?: boolean;
  accentColor?: string;
  onClick: () => void;
}

export function M3ListRow({
  icon,
  iconBg = 'rgba(255,255,255,0.05)',
  title,
  subtitle,
  trailing,
  active = false,
  accentColor = '#FFB938',
  onClick,
}: M3ListRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-[64px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors duration-150 cursor-pointer active:bg-white/[0.06] ${
        active ? 'bg-white/[0.05]' : 'hover:bg-white/[0.03]'
      }`}
    >
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
        style={{ backgroundColor: iconBg }}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p
          className="text-sm font-medium leading-tight truncate"
          style={{ color: active ? accentColor : '#FFFFFF' }}
        >
          {title}
        </p>
        {subtitle && (
          <p className="mt-0.5 text-xs text-[#A1A1AA] truncate">{subtitle}</p>
        )}
      </div>
      {trailing ?? <ChevronRight className="h-4 w-4 shrink-0 text-[#71717A]" />}
    </button>
  );
}
