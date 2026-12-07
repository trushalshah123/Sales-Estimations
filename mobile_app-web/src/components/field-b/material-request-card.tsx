'use client';

import { Pill, toneOf } from '@/components/shared';
import { MATERIAL_STATUS_LABEL, fmtDateTime, fmtQty } from '@/lib/format';
import type { MaterialRequestDto } from '@/lib/types';

export function MaterialRequestCard({ r }: { r: MaterialRequestDto }) {
  return (
    <div className={`rounded-2xl border bg-card p-4 shadow-xs ${r.urgent ? 'border-warning/60' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold tabular-nums">{r.number}</p>
          <p className="text-xs text-muted-foreground">{r.project.name} · {fmtDateTime(r.createdAt)}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Pill tone={toneOf(r.status)}>{MATERIAL_STATUS_LABEL[r.status]}</Pill>
          {r.urgent && <Pill tone="orange">Urgent</Pill>}
          {r.isAdditional && <Pill tone="moss">Additional material</Pill>}
        </div>
      </div>
      <ul className="mt-2 space-y-0.5 text-sm">
        {r.items.map((i) => <li key={i.id} className="flex justify-between gap-2"><span>{i.material.name}</span><span className="tabular-nums text-muted-foreground">{fmtQty(i.quantity, i.material.unit)}</span></li>)}
      </ul>
      {r.note && <p className="mt-2 text-xs text-muted-foreground">Note: {r.note}</p>}
      {r.erpPurchaseRef && <p className="mt-1 text-xs font-medium text-moss">GrünERP purchase request {r.erpPurchaseRef}</p>}
    </div>
  );
}

