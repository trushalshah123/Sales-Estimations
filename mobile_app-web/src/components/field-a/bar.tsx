import { cn } from '@/lib/utils';

export function Bar({ value, max, tone = 'primary', className }: { value: number; max: number; tone?: 'primary' | 'warning' | 'destructive'; className?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const color = { primary: 'bg-primary', warning: 'bg-warning', destructive: 'bg-destructive' }[tone];
  return (
    <div className={cn('h-2.5 w-full overflow-hidden rounded-full bg-muted', className)} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn('h-full rounded-full transition-all', color)} style={{ width: `${pct}%` }} />
    </div>
  );
}
