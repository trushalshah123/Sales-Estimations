import { isoDay } from '@/lib/format';

/** Monday of the week containing `d` (local). */
export function mondayOf(d: Date = new Date()): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  const dow = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - dow);
  return x;
}
export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
export const weekDays = (monday: Date) => Array.from({ length: 7 }, (_, i) => isoDay(addDays(monday, i)));
export const timeOfDay = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
/** Combine a local "YYYY-MM-DD" and "HH:mm" into an ISO string. */
export const toIso = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00`).toISOString();
export const dayOfIso = (iso: string) => isoDay(new Date(iso));
