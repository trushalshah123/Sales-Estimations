import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { map, type Observable } from 'rxjs';

/** Serialise Prisma Decimal values as plain numbers everywhere. */
function convert(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(convert);
  if (value instanceof Date) return value;
  if (typeof value === 'object') {
    const v = value as Record<string, unknown> & { toNumber?: () => number; constructor?: { name?: string } };
    if (typeof v.toNumber === 'function' && (v.constructor?.name === 'Decimal' || 'd' in v)) return v.toNumber();
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) out[k] = convert(val);
    return out;
  }
  return value;
}

@Injectable()
export class DecimalInterceptor implements NestInterceptor {
  intercept(_: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map(convert));
  }
}

/** Number from Decimal | number | null. */
export const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
export const round2 = (n: number) => Math.round(n * 100) / 100;

// ───────────── dates (server local time; date-only columns are stored as UTC midnight)
/** Today as a UTC-midnight Date, matching Prisma @db.Date values. */
export function today(): Date {
  return toDateOnly(new Date());
}
/** Local calendar day → UTC midnight Date. Accepts Date or "YYYY-MM-DD". */
export function toDateOnly(d: Date | string): Date {
  if (typeof d === 'string') return new Date(`${d.slice(0, 10)}T00:00:00.000Z`);
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}
/** "YYYY-MM-DD" of a date-only value. */
export function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setUTCDate(r.getUTCDate() + days);
  return r;
}
/** Local-time [start, end) of a calendar day given as date-only value or "YYYY-MM-DD". */
export function dayRange(d: Date | string): { gte: Date; lt: Date } {
  const s = typeof d === 'string' ? d.slice(0, 10) : ymd(d);
  const [y, m, day] = s.split('-').map(Number);
  const gte = new Date(y, m - 1, day);
  const lt = new Date(y, m - 1, day + 1);
  return { gte, lt };
}
/** Monday (date-only) of the week containing d. */
export function mondayOf(d: Date = today()): Date {
  const dow = (d.getUTCDay() + 6) % 7;
  return addDays(toDateOnly(d), -dow);
}
export function minutesBetween(start: Date, end: Date | null): number {
  return Math.max(0, Math.round(((end ?? new Date()).getTime() - start.getTime()) / 60000));
}
