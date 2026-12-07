'use client';

import { Pill } from '@/components/shared';
import { fmtDateTime, fmtTime, TIME_TYPE_LABEL } from '@/lib/format';
import type { AuditLogDto, TimeType } from '@/lib/types';

function summarize(v: unknown): string {
  if (v == null) return '-';
  if (typeof v !== 'object') return String(v);
  const o = v as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof o.start === 'string') parts.push(`${fmtTime(o.start)} - ${typeof o.end === 'string' ? fmtTime(o.end) : 'open'}`);
  if (typeof o.type === 'string') parts.push(TIME_TYPE_LABEL[o.type as TimeType] ?? o.type);
  if (typeof o.status === 'string') parts.push(o.status.toLowerCase().replace(/_/g, ' '));
  return parts.length ? parts.join(' · ') : JSON.stringify(o);
}

const SOURCE_LABEL = { USER: 'User', AI: 'Assistant', SYSTEM: 'System' } as const;

export const auditBeforeAfter = (a: AuditLogDto) => `${summarize(a.before)} → ${summarize(a.after)}`;

export function AuditSourcePill({ source }: { source: AuditLogDto['source'] }) {
  return <Pill tone={source === 'AI' ? 'moss' : source === 'SYSTEM' ? 'blue' : 'neutral'}>{SOURCE_LABEL[source]}</Pill>;
}

/** Compact audit trail list for one entity. */
export function AuditTrail({ items }: { items: AuditLogDto[] }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">No audit entries.</p>;
  return (
    <ul className="space-y-1.5 text-sm">
      {items.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="tabular-nums text-muted-foreground">{fmtDateTime(a.createdAt)}</span>
          <span className="font-medium">{a.actor?.name ?? 'System'}</span>
          <span className="text-muted-foreground">{a.action.toLowerCase().replace(/_/g, ' ')}</span>
          <span className="tabular-nums">{auditBeforeAfter(a)}</span>
          <AuditSourcePill source={a.source} />
        </li>
      ))}
    </ul>
  );
}
