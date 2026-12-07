import { num, ymd } from '../core/util.js';

export type TeamLike = { id: string; name: string; code: string; color: string };
export const teamRef = (t: TeamLike) => ({ id: t.id, name: t.name, code: t.code, color: t.color });
export const ref = (r: { id: string; name: string }) => ({ id: r.id, name: r.name });

export const navigationUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

export const attachmentDto = (a: { id: string; kind: string; name: string; url: string; mime: string; createdAt: Date }) => ({
  id: a.id,
  kind: a.kind,
  name: a.name,
  url: a.url,
  mime: a.mime,
  createdAt: a.createdAt.toISOString(),
});

export const customerDto = (c: { name: string; contactName: string; phone: string; email: string }) => ({
  name: c.name,
  contactName: c.contactName,
  phone: c.phone,
  email: c.email,
});

export const materialDto = (m: { id: string; erpNo: string; name: string; unit: string; stockQty: unknown }) => ({
  id: m.id,
  erpNo: m.erpNo,
  name: m.name,
  unit: m.unit,
  stockQty: num(m.stockQty),
});

export const checklistItemDto = (i: { id: string; category: string; name: string; quantity: unknown; unit: string }) => ({
  id: i.id,
  category: i.category,
  name: i.name,
  quantity: num(i.quantity),
  unit: i.unit,
});

export const equipmentBrief = (e: { id: string; name: string; kind: string; status: string }) => ({
  id: e.id,
  name: e.name,
  kind: e.kind,
  status: e.status,
});

export const dateStr = (d: Date) => ymd(d);
