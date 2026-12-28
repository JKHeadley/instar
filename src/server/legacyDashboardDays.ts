import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';

type Days = Record<string, number | null>;
const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);

// Keep the original partial day as the lower bound, plus today and 14 whole UTC days.
// A machine that slept could not serve a page. A failed write is explicitly unknown.
export function legacyDashboardDays(stateDir: string, now = () => Date.now()) {
  const file = path.join(stateDir, 'local', 'legacy-dashboard-days.json');
  const read = () => {
    const days: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!validLegacyDays(days)) throw Error('invalid daily counts');
    return days;
  };
  let observed = '';
  const failed = new Set<string>();
  const observe = (opening: boolean) => {
    const time = now();
    const day = utcDay(time);
    if (!opening && observed === day && !failed.size) return;
    try {
      const days: Days = fs.existsSync(file) ? read() : {};
      for (const lost of failed) days[lost] = null;
      if (days[day] !== null) days[day] = (days[day] ?? 0) + Number(opening);
      const first = Object.keys(days).sort()[0];
      const keep: Days = { [first]: days[first] };
      for (let i = 14; i >= 0; i--) {
        const key = utcDay(time - i * 86_400_000);
        if (key > first) keep[key] = Object.hasOwn(days, key) ? days[key] : 0;
      }
      SafeFsExecutor.atomicWriteJsonSync(file, keep, { operation: 'legacyDashboardDays', mode: 0o600 });
      observed = day;
      failed.clear();
    } catch {
      // @silent-fallback-ok — a metric must never interrupt the session list.
      if (!failed.has(day)) console.warn('[dashboard] The daily opening count could not be saved.');
      failed.add(day);
    }
  };
  observe(false);
  function completed() {
    observe(false);
    try {
      const days = read();
      const today = utcDay(now());
      const full = Object.keys(days).sort().slice(1).filter(d => d < today);
      return Object.fromEntries(full.map(day => [day, failed.has(day) ? null : days[day]]));
    } catch {
      // @silent-fallback-ok — report the failed read and return an unavailable metric so the pool cannot publish a partial count.
      console.warn('[dashboard] Daily totals are unavailable.');
      return null;
    }
  }
  return { observe, completed };
}

export function validLegacyDays(data: unknown): data is Days {
  return !!data && typeof data === 'object' && !Array.isArray(data) &&
    Object.entries(data).every(([day, count]) =>
      /^\d{4}-\d{2}-\d{2}$/.test(day) && (count === null || (Number.isSafeInteger(count) && count >= 0)));
}

/** Never substitute a partial sum when one server lacks a complete reading. */
export function combinedLegacyDays(records: unknown[]): Record<string, number> | null {
  if (!records.length || !records.every(validLegacyDays)) return null;
  const result: Record<string, number> = {};
  for (const day of Object.keys(records[0])) {
    const counts = records.map(r => r[day]);
    if (!counts.every((n): n is number => typeof n === 'number')) continue;
    const count = counts.reduce((n, value) => n + value, 0);
    if (!Number.isSafeInteger(count)) return null;
    result[day] = count;
  }
  return result;
}
