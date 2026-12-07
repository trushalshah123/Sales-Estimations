'use client';

import { AlertTriangle, ArrowLeft, CheckCheck, Languages, MessageSquare, Plus, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { EmptyState, ErrorNote, Field, Loading, NativeSelect, PageHeader, Pill } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { fmtAgo, fmtDateTime, fmtTime } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { AdminTeam, Lang, MessageDto, ProjectSummary, ThreadKind, ThreadSummary } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function MessagesPage() {
  const threads = useApi<ThreadSummary[]>('/threads');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const active = threads.data?.find((t) => t.id === activeId) ?? null;

  return (
    <div className="space-y-4">
      <PageHeader title="Messages" subtitle="Team and project conversations with read confirmations." actions={<Button className="h-10" onClick={() => setNewOpen(true)}><Plus /> New message</Button>} />
      {threads.error && <ErrorNote message={threads.error} onRetry={threads.reload} />}
      <div className="grid min-h-[32rem] overflow-hidden rounded-xl border bg-card shadow-xs md:grid-cols-[20rem_1fr] md:h-[calc(100vh-13rem)]">
        <div className={cn('flex min-h-0 flex-col overflow-y-auto border-r', active && 'hidden md:flex')}>
          {threads.loading && !threads.data && <Loading />}
          {threads.data && !threads.data.length && <div className="p-4"><EmptyState icon={<MessageSquare className="size-6" />} title="No conversations yet" /></div>}
          {threads.data?.map((t) => (
            <button key={t.id} onClick={() => setActiveId(t.id)} className={cn('flex w-full flex-col gap-0.5 border-b px-4 py-3 text-left hover:bg-muted/60', t.id === activeId && 'bg-accent/60')}>
              <span className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  {t.team && <span className="size-2.5 shrink-0 rounded-full" style={{ background: t.team.color }} />}
                  <span className="truncate font-medium">{t.title}</span>
                </span>
                {t.unread > 0 && <span className="rounded-full bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">{t.unread}</span>}
              </span>
              <span className="text-xs text-muted-foreground">{t.kind === 'TEAM' ? `Team ${t.team?.name ?? ''}` : t.kind === 'PROJECT' ? t.project?.name : 'Direct'}</span>
              {t.lastMessage && (
                <span className="flex items-center gap-1 truncate text-sm text-muted-foreground">
                  {t.lastMessage.urgent && <AlertTriangle className="size-3.5 shrink-0 text-warning" />}
                  <span className="truncate">{t.lastMessage.senderName}: {t.lastMessage.body}</span>
                </span>
              )}
              {t.lastMessage && <span className="text-xs text-muted-foreground">{fmtAgo(t.lastMessage.createdAt)}</span>}
            </button>
          ))}
        </div>
        <div className={cn('min-h-0', !active && 'hidden md:block')}>
          {active ? <Conversation key={active.id} thread={active} onBack={() => setActiveId(null)} onRead={threads.reload} /> : (
            <div className="grid h-full place-items-center p-6 text-sm text-muted-foreground">Select a conversation</div>
          )}
        </div>
      </div>
      <NewThreadDialog open={newOpen} onOpenChange={setNewOpen} onCreated={(t) => { void threads.reload(); setActiveId(t.id); }} />
    </div>
  );
}

function Conversation({ thread, onBack, onRead }: { thread: ThreadSummary; onBack: () => void; onRead: () => void }) {
  const { data, error, loading, reload } = useApi<MessageDto[]>(`/threads/${thread.id}/messages`);
  const [body, setBody] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [target, setTarget] = useState<Lang>('EN');
  const [tr, setTr] = useState<Record<string, string>>({});
  const { run, busy } = useAction();
  const end = useRef<HTMLDivElement>(null);
  const markedRead = useRef(false);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [data?.length]);
  useEffect(() => {
    if (data && !markedRead.current) {
      markedRead.current = true;
      if (thread.unread > 0) onRead();
    }
  }, [data, thread.unread, onRead]);

  const send = async () => {
    const r = await run(() => api.post(`/threads/${thread.id}/messages`, { body: body.trim(), urgent }));
    if (r) {
      setBody('');
      setUrgent(false);
      void reload();
      onRead();
    }
  };
  const translate = async (m: MessageDto) => {
    const r = await run(() => api.post<{ text: string; target: Lang }>(`/messages/${m.id}/translate`, { target }));
    if (r) setTr((p) => ({ ...p, [m.id]: r.text }));
  };

  return (
    <div className="flex h-full min-h-[32rem] flex-col">
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <Button variant="ghost" className="size-9 md:hidden" onClick={onBack} aria-label="Back"><ArrowLeft /></Button>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{thread.title}</div>
          <div className="text-xs text-muted-foreground">{thread.kind === 'TEAM' ? `Team ${thread.team?.name ?? ''}` : thread.project?.name}</div>
        </div>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Languages className="size-4" />
          <NativeSelect className="h-8 w-20" value={target} onChange={(e) => setTarget(e.target.value as Lang)} aria-label="Translate to">
            <option value="EN">EN</option>
            <option value="DE">DE</option>
            <option value="RU">RU</option>
          </NativeSelect>
        </label>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-background/50 p-4">
        {error && <ErrorNote message={error} onRetry={reload} />}
        {loading && !data && <Loading />}
        {data && !data.length && <p className="text-center text-sm text-muted-foreground">No messages yet.</p>}
        {data?.map((m) => (
          <div key={m.id} className={cn('max-w-[85%] rounded-xl border bg-card p-3 text-sm shadow-xs', m.urgent && 'border-warning/60')}>
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span className="font-semibold">{m.sender.name}</span>
              <span className="text-xs text-muted-foreground">{fmtDateTime(m.createdAt)} · {m.language}</span>
              {m.urgent && <Pill tone="orange"><AlertTriangle className="size-3" /> Urgent</Pill>}
            </div>
            <p className="whitespace-pre-wrap">{m.body}</p>
            {tr[m.id] && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-accent/60 p-2 text-sm"><span className="mr-1 text-xs font-medium text-muted-foreground">{target}:</span>{tr[m.id]}</p>}
            <div className="mt-2 flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-1 text-xs text-muted-foreground">
                <CheckCheck className={cn('mt-0.5 size-3.5 shrink-0', m.readBy.length && 'text-success')} />
                <span>{m.readBy.length ? `Read by ${m.readBy.map((r) => `${r.name} ${fmtTime(r.readAt)}`).join(', ')}` : 'Not yet read'}</span>
              </div>
              <button disabled={busy} onClick={() => translate(m)} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"><Languages className="size-3.5" /> Translate</button>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="space-y-2 border-t p-3">
        <Textarea rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a message" />
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-sm"><Switch checked={urgent} onCheckedChange={setUrgent} /> Urgent</label>
          <Button className="h-10" disabled={busy || !body.trim()} onClick={send}><Send /> Send</Button>
        </div>
      </div>
    </div>
  );
}

function NewThreadDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (t: ThreadSummary) => void }) {
  const teams = useApi<AdminTeam[]>(open ? '/admin/teams' : null);
  const projects = useApi<ProjectSummary[]>(open ? '/projects' : null);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<Extract<ThreadKind, 'TEAM' | 'PROJECT'>>('TEAM');
  const [teamId, setTeamId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [body, setBody] = useState('');
  const [urgent, setUrgent] = useState(false);
  const { run, busy } = useAction();
  const target = kind === 'TEAM' ? teamId : projectId;
  const valid = title.trim() && body.trim() && target;

  const submit = async () => {
    const t = await run(
      () => api.post<ThreadSummary>('/threads', { title: title.trim(), kind, body: body.trim(), urgent, ...(kind === 'TEAM' ? { teamId } : { projectId }) }),
      'Message sent',
    );
    if (t) {
      setTitle(''); setBody(''); setUrgent(false); setTeamId(''); setProjectId('');
      onOpenChange(false);
      onCreated(t);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New message</DialogTitle>
          <DialogDescription>Starts a conversation with a team or everyone working on a project.</DialogDescription>
        </DialogHeader>
        <Field label="Title"><Input className="h-10" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Send to">
          <NativeSelect value={kind} onChange={(e) => setKind(e.target.value as 'TEAM' | 'PROJECT')}>
            <option value="TEAM">Team</option>
            <option value="PROJECT">Project</option>
          </NativeSelect>
        </Field>
        {kind === 'TEAM' ? (
          <Field label="Team">
            <NativeSelect value={teamId} onChange={(e) => setTeamId(e.target.value)}>
              <option value="">Select a team</option>
              {teams.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </NativeSelect>
          </Field>
        ) : (
          <Field label="Project">
            <NativeSelect value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">Select a project</option>
              {projects.data?.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.erpNumber})</option>)}
            </NativeSelect>
          </Field>
        )}
        <Field label="Message"><Textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
        <label className="flex items-center gap-2 text-sm"><Switch checked={urgent} onCheckedChange={setUrgent} /> Urgent (sends an urgent notification)</label>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={busy || !valid} onClick={submit}><Send /> Send</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
