import type { ReactElement } from 'react';

interface StatusBadgeProps {
  readonly status: string;
}

const STATUS_STYLE_MAP: Record<string, string> = {
  APPROVED: 'border-emerald-600/35 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200',
  ACTIVE: 'border-emerald-600/35 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200',
  SUBMITTED: 'border-amber-600/35 bg-amber-400/20',
  PENDING: 'border-amber-600/35 bg-amber-400/20',
  DRAFT: 'border-stone-500/35 bg-stone-500/10',
  REJECTED: 'border-red-600/35 bg-red-500/15 text-red-900 dark:text-red-200',
  SUSPENDED: 'border-red-600/35 bg-red-500/15 text-red-900 dark:text-red-200',
  REVOKED: 'border-red-600/35 bg-red-500/15 text-red-900 dark:text-red-200',
  INACTIVE: 'border-stone-500/35 bg-stone-500/15',
};

export function StatusBadge({ status }: StatusBadgeProps): ReactElement {
  const tone = STATUS_STYLE_MAP[status] ?? 'border-black/15 bg-white/30';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${tone}`}
    >
      {status}
    </span>
  );
}
