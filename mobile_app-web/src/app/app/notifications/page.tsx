'use client';

import { useRouter } from 'next/navigation';
import { AlertTriangle, Bell, CheckCheck } from 'lucide-react';
import { EmptyState, ErrorNote, Loading, PageHeader } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { fmtAgo } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { NotificationDto } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function NotificationsPage() {
  const router = useRouter();
  const { data, error, loading, reload, setData } = useApi<NotificationDto[]>('/notifications');
  const { run, busy } = useAction();
  const unread = data?.filter((n) => !n.readAt).length ?? 0;

  const open = async (n: NotificationDto) => {
    if (!n.readAt) {
      const r = await run(() => api.post(`/notifications/${n.id}/read`));
      if (r) setData((d) => d && d.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
    }
    if (n.link) router.push(n.link);
  };
  const readAll = async () => {
    const r = await run(() => api.post('/notifications/read-all'), 'All notifications marked as read');
    if (r) setData((d) => d && d.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })));
  };

  return (
    <div className="space-y-3">
      <PageHeader
        title="Notifications"
        subtitle={unread ? `${unread} unread` : 'All caught up'}
        className="mb-1"
        actions={unread > 0 ? <Button variant="outline" className="h-11" disabled={busy} onClick={readAll}><CheckCheck className="size-4" /> Mark all as read</Button> : undefined}
      />
      {loading && !data ? <Loading /> : error || !data ? <ErrorNote message={error ?? 'Could not load'} onRetry={reload} /> : !data.length ? (
        <EmptyState icon={<Bell className="size-6" />} title="No notifications" />
      ) : (
        data.map((n) => (
          <button key={n.id} type="button" onClick={() => open(n)} className={cn('flex min-h-16 w-full items-start gap-3 rounded-2xl border p-3.5 text-left shadow-xs active:scale-[0.99]', n.readAt ? 'bg-card' : n.urgent ? 'border-warning bg-[#fdecd9]' : 'border-primary/40 bg-accent/60', n.readAt && n.urgent && 'border-warning/40')}>
            <span className={cn('mt-0.5 grid size-8 shrink-0 place-items-center rounded-full', n.urgent ? 'bg-warning text-white' : 'bg-primary text-primary-foreground', n.readAt && 'opacity-50')}>
              {n.urgent ? <AlertTriangle className="size-4" /> : <Bell className="size-4" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-start justify-between gap-2">
                <span className={cn('text-sm', !n.readAt ? 'font-semibold' : 'font-medium')}>{n.title}</span>
                <span className="shrink-0 text-[11px] text-muted-foreground">{fmtAgo(n.createdAt)}</span>
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{n.body}</span>
            </span>
            {!n.readAt && <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
          </button>
        ))
      )}
    </div>
  );
}
