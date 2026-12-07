'use client';

import Link from 'next/link';
import { AlertTriangle, ChevronRight, MessageSquare } from 'lucide-react';
import { EmptyState, ErrorNote, Loading, PageHeader } from '@/components/shared';
import { fmtAgo } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import type { ThreadSummary } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function MessagesPage() {
  const { data, error, loading, reload } = useApi<ThreadSummary[]>('/threads');
  return (
    <div className="space-y-3">
      <PageHeader title="Messages" subtitle="Team and project conversations" className="mb-1" />
      {loading && !data ? <Loading /> : error || !data ? <ErrorNote message={error ?? 'Could not load'} onRetry={reload} /> : !data.length ? (
        <EmptyState icon={<MessageSquare className="size-6" />} title="No conversations yet" hint="Messages from your team and the office appear here." />
      ) : (
        data.map((t) => {
          const urgent = !!t.lastMessage?.urgent;
          return (
            <Link key={t.id} href={`/app/messages/${t.id}`} className={cn('flex min-h-16 items-center gap-3 rounded-2xl border bg-card p-3.5 shadow-xs active:scale-[0.99]', urgent && t.unread > 0 && 'border-warning/70 bg-[#fff8ef]')}>
              <span className="size-3 shrink-0 rounded-full" style={{ background: t.team?.color ?? '#9aa39e' }} aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className={cn('truncate text-sm', t.unread > 0 ? 'font-semibold' : 'font-medium')}>{t.title}</p>
                  {t.lastMessage && <span className="shrink-0 text-[11px] text-muted-foreground">{fmtAgo(t.lastMessage.createdAt)}</span>}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {t.project?.name ?? t.team?.name ?? 'Direct'}
                </p>
                {t.lastMessage && (
                  <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-muted-foreground">
                    {urgent && <AlertTriangle className="size-3.5 shrink-0 text-warning" />}
                    <span className="truncate"><span className="font-medium text-foreground/80">{t.lastMessage.senderName}:</span> {t.lastMessage.body}</span>
                  </p>
                )}
              </div>
              {t.unread > 0 && <span className={cn('grid min-w-6 place-items-center rounded-full px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums', urgent ? 'bg-warning' : 'bg-primary')}>{t.unread}</span>}
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          );
        })
      )}
    </div>
  );
}
