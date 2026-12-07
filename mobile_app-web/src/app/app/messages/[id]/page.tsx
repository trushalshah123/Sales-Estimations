'use client';

import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Languages, Loader2, Send } from 'lucide-react';
import { BackLink } from '@/components/field-b/ui';
import { ErrorNote, Loading } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { ROLE_LABEL, fmtTime, fmtDay } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { Lang, MessageDto, ThreadSummary } from '@/lib/types';
import { cn } from '@/lib/utils';

const LANGS: Lang[] = ['EN', 'DE', 'RU'];

export default function ThreadPage() {
  const { id } = useParams<{ id: string }>();
  const me = useMe();
  const leader = me.role === 'TEAM_LEADER';
  const { data, error, loading, reload } = useApi<MessageDto[]>(`/threads/${id}/messages`);
  const threads = useApi<ThreadSummary[]>('/threads');
  const { run, busy } = useAction();
  const [body, setBody] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [tr, setTr] = useState<Record<string, { target: Lang; text: string } | 'loading'>>({});
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [data?.length]);

  const thread = threads.data?.find((t) => t.id === id);

  const send = async () => {
    const msg = await run(() => api.post<MessageDto>(`/threads/${id}/messages`, { body: body.trim(), urgent: leader && urgent }));
    if (msg) {
      setBody('');
      setUrgent(false);
      await reload();
    }
  };

  const translate = async (m: MessageDto, target: Lang) => {
    setTr((t) => ({ ...t, [m.id]: 'loading' }));
    const r = await run(() => api.post<{ text: string; target: Lang }>(`/messages/${m.id}/translate`, { target }));
    setTr((t) => {
      const next = { ...t };
      if (r) next[m.id] = { target, text: r.text };
      else delete next[m.id];
      return next;
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div>
        <BackLink href="/app/messages" label="Messages" />
        <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          {thread?.team && <span className="size-3 rounded-full" style={{ background: thread.team.color }} />}
          {thread?.title ?? 'Conversation'}
        </h1>
        {thread?.project && <p className="text-xs text-muted-foreground">{thread.project.name}</p>}
      </div>

      {loading && !data ? <Loading /> : error || !data ? <ErrorNote message={error ?? 'Could not load'} onRetry={reload} /> : (
        <div className="space-y-3">
          {data.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No messages yet. Write the first one.</p>}
          {data.map((m, idx) => {
            const mine = m.sender.id === me.id;
            const day = m.createdAt.slice(0, 10);
            const sep = idx === 0 || data[idx - 1].createdAt.slice(0, 10) !== day;
            const readers = m.readBy.filter((r) => r.userId !== m.sender.id);
            const showReceipt = mine || m.sender.role === 'OFFICE_STAFF';
            const t = tr[m.id];
            return (
              <div key={m.id}>
                {sep && <p className="my-2 text-center text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{fmtDay(m.createdAt)}</p>}
                <div className={cn('flex flex-col', mine ? 'items-end' : 'items-start')}>
                  <div
                    className={cn(
                      'max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm',
                      mine ? 'rounded-br-md bg-primary text-primary-foreground' : 'rounded-bl-md border bg-card',
                      m.urgent && (mine ? 'bg-warning ring-2 ring-warning/40' : 'border-warning bg-[#fdecd9]'),
                    )}
                  >
                    {!mine && <p className="mb-0.5 text-xs font-semibold">{m.sender.name} <span className="font-normal text-muted-foreground">· {ROLE_LABEL[m.sender.role]}</span></p>}
                    {m.urgent && <p className={cn('mb-0.5 flex items-center gap-1 text-xs font-semibold', mine ? 'text-white' : 'text-[#9a4a0b]')}><AlertTriangle className="size-3.5" /> Urgent</p>}
                    <p className="whitespace-pre-wrap">{m.body}</p>
                    <p className={cn('mt-1 text-right text-[10px] tabular-nums', mine ? 'opacity-80' : 'text-muted-foreground')}>{mine ? 'You · ' : ''}{fmtTime(m.createdAt)}</p>
                  </div>
                  {t && t !== 'loading' && (
                    <div className="mt-1 max-w-[88%] rounded-xl border border-dashed bg-accent/50 px-3 py-2 text-sm">
                      <p className="mb-0.5 flex items-center gap-1 text-[11px] font-medium text-moss"><Languages className="size-3" /> Translation ({t.target})</p>
                      {t.text}
                    </div>
                  )}
                  <div className="mt-0.5 flex flex-wrap items-center gap-1">
                    {t === 'loading' ? <Loader2 className="size-3.5 animate-spin text-muted-foreground" /> : (
                      <>
                        <Languages className="size-3.5 text-muted-foreground" />
                        {LANGS.map((l) => (
                          <button key={l} type="button" onClick={() => translate(m, l)} className="min-h-8 min-w-9 rounded-md px-1.5 text-[11px] font-semibold text-moss hover:bg-muted" aria-label={`Translate to ${l}`}>{l}</button>
                        ))}
                      </>
                    )}
                    {showReceipt && (
                      <button type="button" onClick={() => setOpen(open === m.id ? null : m.id)} className="min-h-8 rounded-md px-1.5 text-[11px] text-muted-foreground hover:bg-muted">
                        Read by {readers.length}
                      </button>
                    )}
                  </div>
                  {showReceipt && open === m.id && (
                    <p className="max-w-[88%] rounded-lg bg-muted px-2.5 py-1.5 text-xs text-muted-foreground">
                      {readers.length ? readers.map((r) => `${r.name} (${fmtTime(r.readAt)})`).join(', ') : 'Not read yet'}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={end} />
        </div>
      )}

      <form
        className="sticky bottom-20 z-10 -mx-4 space-y-2 border-t bg-background/95 px-4 pb-2 pt-2 backdrop-blur"
        onSubmit={(e) => { e.preventDefault(); if (body.trim()) void send(); }}
      >
        {leader && (
          <button type="button" role="switch" aria-checked={urgent} onClick={() => setUrgent(!urgent)} className={cn('flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm font-medium', urgent ? 'border-warning bg-[#fdecd9] text-[#9a4a0b]' : 'bg-card text-muted-foreground')}>
            <AlertTriangle className="size-4" /> Urgent {urgent ? 'on' : 'off'}
          </button>
        )}
        <div className="flex items-end gap-2">
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={1} placeholder="Write a message…" className="max-h-32 min-h-12 min-w-0 flex-1 resize-none rounded-2xl border border-input bg-card px-4 py-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/40" />
          <Button type="submit" size="icon-lg" className="size-12 shrink-0 rounded-full" aria-label="Send" disabled={busy || !body.trim()}><Send className="size-5" /></Button>
        </div>
      </form>
    </div>
  );
}
