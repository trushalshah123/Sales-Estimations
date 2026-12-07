export { Section, TH, TD, TABLE_WRAP } from '../manager/common';

/** Compact JSON for diffs. */
export function short(v: unknown): string {
  if (v === null || v === undefined) return '–';
  if (typeof v === 'string') return v;
  return JSON.stringify(v);
}

/** Changed keys between before and after. */
export function diffKeys(before: unknown, after: unknown): { key: string; from: unknown; to: unknown }[] {
  const b = (before && typeof before === 'object' ? before : {}) as Record<string, unknown>;
  const a = (after && typeof after === 'object' ? after : {}) as Record<string, unknown>;
  const keys = Array.from(new Set([...Object.keys(b), ...Object.keys(a)]));
  const out = keys.filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k])).map((k) => ({ key: k, from: b[k], to: a[k] }));
  if (!out.length && (before !== null && before !== undefined) && typeof before !== 'object') return [{ key: 'value', from: before, to: after }];
  return out;
}
