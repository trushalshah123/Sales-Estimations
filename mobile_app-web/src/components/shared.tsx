'use client';

import { Leaf, Loader2, Paperclip, FileText, Upload, Eraser } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { api, fileUrl } from '@/lib/api';
import type { Attachment } from '@/lib/types';

/** Brand wordmark (no client logo in the brief). */
export function Wordmark({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-semibold tracking-tight', className)}>
      <span className={cn('grid size-8 place-items-center rounded-lg', inverted ? 'bg-sidebar-primary text-sidebar-primary-foreground' : 'bg-primary text-primary-foreground')}>
        <Leaf className="size-4" />
      </span>
      <span>
        GrünERP <span className={inverted ? 'text-sidebar-primary' : 'text-moss'}>Field</span>
      </span>
    </span>
  );
}

export function PageHeader({ title, subtitle, actions, className }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-4 flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export type Tone = 'neutral' | 'green' | 'moss' | 'orange' | 'red' | 'blue';
const TONES: Record<Tone, string> = {
  neutral: 'bg-muted text-muted-foreground ring-border',
  green: 'bg-[#e3f1e8] text-[#1f6b43] ring-[#b9dcc6]',
  moss: 'bg-accent text-accent-foreground ring-[#cddbb6]',
  orange: 'bg-[#fdecd9] text-[#9a4a0b] ring-[#f6c99b]',
  red: 'bg-[#fde4e1] text-[#a1241b] ring-[#f3b8b1]',
  blue: 'bg-[#e4ecf7] text-[#24497a] ring-[#bfd0ea]',
};
/** Small status pill. Use `toneOf(status)` for common enum values. */
export function Pill({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap', TONES[tone], className)}>{children}</span>;
}
export function toneOf(status: string): Tone {
  if (['APPROVED', 'CONFIRMED', 'DONE', 'AVAILABLE', 'CUSTOMER_APPROVED', 'DELIVERED', 'RESOLVED', 'OK', 'COMPLETED'].includes(status)) return 'green';
  if (['SUBMITTED', 'REQUESTED', 'REQUEST_PREPARED', 'SENT_TO_CUSTOMER', 'ORDERED', 'IN_PROGRESS', 'IN_REPAIR', 'CORRECTION_PENDING', 'LIKELY', 'PENDING'].includes(status)) return 'orange';
  if (['RETURNED', 'REJECTED', 'MISSING', 'DEFECTIVE', 'EXCEEDED', 'OPEN'].includes(status)) return 'red';
  if (['DRAFT', 'SCHEDULED', 'REPORTED', 'RECORDED', 'ACTIVE'].includes(status)) return 'blue';
  return 'neutral';
}

export function EmptyState({ icon, title, hint, action }: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-card/60 px-6 py-10 text-center">
      {icon && <div className="text-muted-foreground">{icon}</div>}
      <p className="font-medium">{title}</p>
      {hint && <p className="max-w-sm text-sm text-muted-foreground">{hint}</p>}
      {action}
    </div>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" /> {label}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
      {message}
      {onRetry && (
        <button className="ml-2 underline" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

/** Label + control wrapper for forms. */
export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('flex flex-col gap-1.5 text-sm', className)}>
      <span className="font-medium text-foreground">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

/** Styled native <select> (simpler than the Base UI Select for forms). */
export function NativeSelect({ className, children, ...props }: React.ComponentProps<'select'>) {
  return (
    <select
      className={cn('h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40', className)}
      {...props}
    >
      {children}
    </select>
  );
}

export function StatCard({ label, value, hint, tone = 'neutral', icon, href }: { label: string; value: ReactNode; hint?: ReactNode; tone?: Tone; icon?: ReactNode; href?: string }) {
  const accent = { neutral: 'border-l-border', green: 'border-l-success', moss: 'border-l-moss', orange: 'border-l-warning', red: 'border-l-destructive', blue: 'border-l-[#24497a]' }[tone];
  const body = (
    <div className={cn('rounded-xl border border-l-4 bg-card p-4 shadow-xs transition', accent, href && 'hover:shadow-md')}>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{label}</span>
        {icon}
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
  return href ? <a href={href}>{body}</a> : body;
}

/** Drawn customer signature → PNG data URL via `onChange` (null when cleared). */
export function SignaturePad({ onChange, height = 160 }: { onChange: (dataUrl: string | null) => void; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const c = ref.current!;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio;
    c.height = height * ratio;
    const ctx = c.getContext('2d')!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1e2421';
  }, [height]);

  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e: React.PointerEvent) => {
    drawing.current = true;
    const ctx = ref.current!.getContext('2d')!;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ref.current!.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const ctx = ref.current!.getContext('2d')!;
    const p = pos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    setEmpty(false);
    onChange(ref.current!.toDataURL('image/png'));
  };
  const clear = () => {
    const c = ref.current!;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    setEmpty(true);
    onChange(null);
  };

  return (
    <div className="space-y-1.5">
      <div className="relative rounded-lg border-2 border-dashed border-input bg-white">
        <canvas
          ref={ref}
          data-testid="signature-pad"
          style={{ height, width: '100%', touchAction: 'none' }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerLeave={up}
        />
        {empty && <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted-foreground">Customer signs here</span>}
      </div>
      <button type="button" onClick={clear} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <Eraser className="size-3" /> Clear signature
      </button>
    </div>
  );
}

/** Upload button: uploads chosen files to /files and returns `{url,name,mime}` for each. */
export function UploadButton({
  onUploaded,
  accept = 'image/*,video/*,audio/*,application/pdf',
  label = 'Add files',
  multiple = true,
  className,
}: {
  onUploaded: (files: { url: string; name: string; mime: string }[]) => void;
  accept?: string;
  label?: string;
  multiple?: boolean;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          if (!files.length) return;
          setBusy(true);
          try {
            onUploaded(await Promise.all(files.map((f) => api.upload(f))));
          } finally {
            setBusy(false);
            e.target.value = '';
          }
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={cn('inline-flex h-10 items-center gap-2 rounded-lg border border-input bg-card px-3 text-sm font-medium hover:bg-muted', className)}
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} {label}
      </button>
    </>
  );
}

/** Thumbnails for images, file chips for everything else. */
export function AttachmentGrid({ items, className }: { items: Pick<Attachment, 'id' | 'name' | 'url' | 'mime' | 'kind'>[]; className?: string }) {
  if (!items.length) return null;
  return (
    <div className={cn('grid grid-cols-3 gap-2 sm:grid-cols-4', className)}>
      {items.map((a) =>
        a.mime.startsWith('image/') ? (
          <a key={a.id} href={fileUrl(a.url)} target="_blank" rel="noreferrer" className="group relative aspect-square overflow-hidden rounded-lg border bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={fileUrl(a.url)} alt={a.name} className="size-full object-cover transition group-hover:scale-105" />
            <span className="absolute inset-x-0 bottom-0 truncate bg-black/50 px-1.5 py-0.5 text-[10px] text-white">{a.name}</span>
          </a>
        ) : (
          <a key={a.id} href={fileUrl(a.url)} target="_blank" rel="noreferrer" className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border bg-card p-2 text-center text-xs hover:bg-muted">
            {a.mime === 'application/pdf' ? <FileText className="size-6 text-primary" /> : <Paperclip className="size-6 text-primary" />}
            <span className="line-clamp-2 break-all">{a.name}</span>
          </a>
        ),
      )}
    </div>
  );
}
