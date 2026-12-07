'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Bot, Check, ExternalLink, Loader2, Mic, Send, Sparkles, X } from 'lucide-react';
import { ErrorNote } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import type { AssistantHistoryItem, AssistantReply } from '@/lib/types';
import { cn } from '@/lib/utils';

const INTRO = "I'm the GrünERP Assistant. I answer from your jobs, checklists and project data — I never invent hours, quantities or approvals.";
const SUGGESTIONS = [
  'What is my next assignment?',
  'What tools do we need today?',
  'Which materials are required for this project?',
  'Translate these customer instructions into Russian: "Please close the gate, the dog must not leave the garden."',
  'Create a work report from my voice recording.',
  'Report that we need additional materials.',
  'Inform the office that the planned working time is insufficient.',
  'Show me the construction instructions.',
  'Prepare a request for additional work.',
  'Document the work we completed today.',
  'Report a problem with our machinery.',
  'Show me the relevant construction drawings.',
  'Tell me which tasks are still unfinished.',
];

type Msg =
  | { id: string; role: 'user'; text: string; voice?: boolean }
  | { id: string; role: 'bot'; text: string; reply?: AssistantReply; actionState?: 'PROPOSED' | 'CONFIRMED' | 'CANCELLED'; result?: { result: string; link?: string } };

let n = 0;
const uid = () => `m${++n}`;

function Bubble({ m, onAction, busy }: { m: Msg; onAction: (m: Msg & { role: 'bot' }, confirm: boolean) => void; busy: boolean }) {
  if (m.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2.5 text-sm text-primary-foreground">
          {m.voice && <span className="mb-0.5 flex items-center gap-1 text-[11px] opacity-80"><Mic className="size-3" /> Voice</span>}
          {m.text}
        </div>
      </div>
    );
  }
  const action = m.reply?.action;
  return (
    <div className="flex items-start gap-2">
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-accent text-moss"><Bot className="size-4" /></span>
      <div className="min-w-0 max-w-[88%] space-y-2">
        <div className="whitespace-pre-line rounded-2xl rounded-tl-md border bg-card px-3.5 py-2.5 text-sm shadow-xs">{m.text}</div>
        {m.reply?.cards?.map((c, i) => (
          <div key={i} className="rounded-xl border bg-card p-3 text-sm shadow-xs">
            <p className="font-semibold">{c.title}</p>
            <ul className="mt-1 space-y-0.5 text-muted-foreground">{c.lines.map((l, j) => <li key={j}>{l}</li>)}</ul>
            {c.link && <Link href={c.link} className="mt-2 inline-flex min-h-9 items-center gap-1 font-medium text-primary underline"><ExternalLink className="size-3.5" /> Open</Link>}
          </div>
        ))}
        {action && (
          <div className={cn('rounded-xl border-2 p-3 text-sm', m.actionState === 'CONFIRMED' ? 'border-success/50 bg-[#e3f1e8]' : m.actionState === 'CANCELLED' ? 'border-border bg-muted' : 'border-warning bg-[#fff3e3]')}>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#9a4a0b]"><Sparkles className="size-3.5" /> Proposed action — needs your confirmation</p>
            <p className="mt-1 font-medium">{action.summary}</p>
            {m.actionState === 'PROPOSED' && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button className="h-11" disabled={busy} onClick={() => onAction(m, true)}><Check className="size-4" /> Confirm</Button>
                <Button variant="outline" className="h-11" disabled={busy} onClick={() => onAction(m, false)}><X className="size-4" /> Cancel</Button>
              </div>
            )}
            {m.actionState === 'CANCELLED' && <p className="mt-2 text-muted-foreground">Cancelled — nothing was changed.</p>}
            {m.actionState === 'CONFIRMED' && (
              <p className="mt-2 text-[#1f6b43]">
                {m.result?.result ?? 'Done.'}{' '}
                {m.result?.link && <Link href={m.result.link} className="font-medium underline">Open</Link>}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function AssistantPage() {
  const hist = useApi<AssistantHistoryItem[]>('/assistant/history');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [seeded, setSeeded] = useState(false);
  const [text, setText] = useState('');
  const [thinking, setThinking] = useState(false);
  const [listening, setListening] = useState(false);
  const { run, busy } = useAction();
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (seeded || !hist.data) return;
    const items = [...hist.data].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    setMsgs(items.flatMap<Msg>((h) => [
      { id: `u${h.id}`, role: 'user', text: h.input, voice: h.inputMode === 'VOICE' },
      { id: `b${h.id}`, role: 'bot', text: h.reply, actionState: undefined },
    ]));
    setSeeded(true);
  }, [hist.data, seeded]);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs, thinking, listening]);

  const ask = async (q: string, mode: 'TEXT' | 'VOICE') => {
    const t = q.trim();
    if (!t || thinking) return;
    setMsgs((m) => [...m, { id: uid(), role: 'user', text: t, voice: mode === 'VOICE' }]);
    setText('');
    setThinking(true);
    const r = await run(() => api.post<AssistantReply>('/assistant/ask', { text: t, mode }));
    setThinking(false);
    if (r) setMsgs((m) => [...m, { id: uid(), role: 'bot', text: r.reply, reply: r, actionState: r.action ? 'PROPOSED' : undefined }]);
  };

  const mic = async () => {
    if (listening || thinking) return;
    setListening(true);
    const [tr] = await Promise.all([run(() => api.post<{ transcript: string }>('/assistant/transcribe', {})), new Promise((res) => setTimeout(res, 1500))]);
    setListening(false);
    if (tr?.transcript) await ask(tr.transcript, 'VOICE');
  };

  const onAction = async (m: Msg & { role: 'bot' }, confirm: boolean) => {
    const id = m.reply?.interactionId;
    if (!id) return;
    if (confirm) {
      const r = await run(() => api.post<{ result: string; link?: string }>(`/assistant/actions/${id}/confirm`));
      if (r) setMsgs((all) => all.map((x) => (x.id === m.id && x.role === 'bot' ? { ...x, actionState: 'CONFIRMED', result: r } : x)));
    } else {
      const r = await run(() => api.post(`/assistant/actions/${id}/cancel`), 'Action cancelled');
      if (r) setMsgs((all) => all.map((x) => (x.id === m.id && x.role === 'bot' ? { ...x, actionState: 'CANCELLED' } : x)));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Assistant</h1>
        <p className="text-sm text-muted-foreground">Ask by text or voice</p>
      </div>
      {hist.error && <ErrorNote message={hist.error} onRetry={hist.reload} />}
      <div className="space-y-3">
        <Bubble m={{ id: 'intro', role: 'bot', text: INTRO }} onAction={onAction} busy={busy} />
        {hist.loading && !seeded && <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-3 animate-spin" /> Loading previous conversation…</p>}
        {msgs.map((m) => <Bubble key={m.id} m={m} onAction={onAction} busy={busy} />)}
        {listening && (
          <div className="flex justify-end">
            <div className="flex items-center gap-2 rounded-2xl bg-warning px-3.5 py-2.5 text-sm font-medium text-white"><Mic className="size-4 animate-pulse" /> Listening…</div>
          </div>
        )}
        {thinking && <p className="flex items-center gap-2 pl-9 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Thinking…</p>}
        <div ref={end} />
      </div>

      <div className="sticky bottom-20 z-10 -mx-4 space-y-2 border-t bg-background/95 px-4 pb-2 pt-2 backdrop-blur">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" disabled={thinking || listening} onClick={() => ask(s, 'TEXT')} className="min-h-11 max-w-[16rem] shrink-0 rounded-full border bg-card px-3.5 py-1.5 text-left text-xs font-medium leading-tight text-foreground shadow-xs disabled:opacity-50">
              <span className="line-clamp-2">{s}</span>
            </button>
          ))}
        </div>
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void ask(text, 'TEXT'); }}>
          <button type="button" aria-label="Speak" onClick={mic} disabled={thinking || listening} className={cn('grid size-12 shrink-0 place-items-center rounded-full border bg-card disabled:opacity-50', listening && 'border-warning text-warning')}>
            <Mic className="size-5" />
          </button>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask the Assistant…" className="h-12 min-w-0 flex-1 rounded-full border border-input bg-card px-4 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/40" />
          <Button type="submit" size="icon-lg" className="size-12 shrink-0 rounded-full" aria-label="Send" disabled={!text.trim() || thinking || listening}><Send className="size-5" /></Button>
        </form>
      </div>
    </div>
  );
}
