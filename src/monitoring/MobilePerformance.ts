/* state-registry: mobile-performance */
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';

const HOUR = 3600000;
const moments = new Set(['launchFreshList', 'launchSavedList', 'openChat', 'switchChat', 'editFrame', 'sendBubble']);
const platforms = new Set(['ios', 'macos', 'android', 'windows', 'web']);
type Sample = { moment: string; count: number; p50Ms: number; p95Ms: number; maxMs: number };
type Release = { platform: string; version: string; build: string };
type Report = Release & { hour: number; samples: Sample[] };
type Row = Release & Sample;
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const duration = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 600000;
const label = (v: unknown): v is string => typeof v === 'string' && v.length <= 32 && /^\d+(?:\.\d+){0,3}$/.test(v);

export function parsePerformance(input: unknown, now = Date.now()): Report | null {
  if (!object(input)) return null;
  const { platform, version, hour, samples } = input;
  const build = Number.isSafeInteger(input.build) ? String(input.build) : input.build;
  if (typeof platform !== 'string' || !platforms.has(platform) || !label(version) || !label(build)
    || typeof hour !== 'string' || !Array.isArray(samples) || samples.length > 64) return null;
  const time = Date.parse(hour);
  if (!Number.isFinite(time) || time % HOUR || time > now || time <= now - 48 * HOUR
    || ![new Date(time).toISOString(), new Date(time).toISOString().replace('.000Z', 'Z')].includes(hour)) return null;
  const known = new Map<string, Sample>();
  for (const s of samples) {
    if (!object(s) || typeof s.moment !== 'string') return null;
    const { moment, count, p50Ms, p95Ms, maxMs } = s;
    if (!moments.has(moment)) continue;
    if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 1
      || !duration(p50Ms) || !duration(p95Ms) || !duration(maxMs) || p50Ms > p95Ms || p95Ms > maxMs) return null;
    known.set(moment, { moment, count, p50Ms, p95Ms, maxMs });
  }
  return { platform, version, build, hour: time / HOUR, samples: [...known.values()] };
}

// One writer per AgentServer. Readers see either complete revision of each hour.
export class MobilePerformance {
  private readonly dir: string;
  private tail = Promise.resolve();
  constructor(stateDir: string, private now = Date.now) {
    this.dir = path.join(stateDir, 'state', 'mobile-performance');
  }

  private async files(): Promise<number[]> {
    const current = Math.floor(this.now() / HOUR);
    const hours: number[] = [];
    let files: string[];
    try { files = await fs.readdir(this.dir); }
    catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []; throw e; }
    for (const name of files) {
      const match = /^(\d+)\.json(\.tmp)?$/.exec(name);
      if (!match) continue;
      const hour = Number(match[1]);
      if (hour <= current - 720) {
        await SafeFsExecutor.safeUnlink(path.join(this.dir, name), { operation: 'MobilePerformance.expire' });
      } else if (!match[2] && hour <= current) hours.push(hour);
    }
    return hours;
  }

  private async load(hour: number): Promise<Record<string, Row>> {
    const file = path.join(this.dir, hour + '.json');
    try { return JSON.parse(await fs.readFile(file, 'utf8')); }
    catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return {}; throw e; }
  }

  private serial<T>(work: () => Promise<T>): Promise<T> {
    const result = this.tail.then(work);
    this.tail = result.then(() => undefined, () => undefined);
    return result;
  }

  expire() { return this.serial(() => this.files()); }

  save(device: string, report: Report) {
    return this.serial(async () => {
      const { hour, platform, version, build, samples } = report;
      if (!samples.length) return 0;
      await fs.mkdir(this.dir, { recursive: true, mode: 0o700 });
      const rows = await this.load(hour);
      for (const sample of samples) {
        // The replacement key is different for every hour, release and moment.
        const key = createHash('sha256').update(JSON.stringify([device, hour, platform, version, build, sample.moment])).digest('hex');
        rows[key] = { platform, version, build, ...sample };
      }
      if (Object.keys(rows).length > 4096) throw new Error('Hourly report capacity reached');
      const file = path.join(this.dir, hour + '.json');
      await fs.writeFile(file + '.tmp', JSON.stringify(rows), { mode: 0o600 });
      await fs.rename(file + '.tmp', file);
      return samples.length;
    });
  }

  async read(hours: number) {
    const since = Math.floor(this.now() / HOUR) - hours;
    const groups = new Map<string, Row>();
    const unreadable: string[] = [];
    for (const hour of await this.expire()) {
      if (hour <= since) continue;
      let rows: Row[];
      try {
        rows = Object.values(await this.load(hour));
      } catch {
        unreadable.push(new Date(hour * HOUR).toISOString());
        continue;
      }
      for (const row of rows) {
        const { platform, version, build, moment, count, p50Ms, p95Ms, maxMs } = row;
        const key = JSON.stringify([platform, version, build, moment]);
        const sum = groups.get(key) ?? { platform, version, build, moment, count: 0, p50Ms: 0, p95Ms: 0, maxMs: 0 };
        sum.count += count;
        sum.p50Ms += count * p50Ms;
        sum.p95Ms += count * p95Ms;
        sum.maxMs = Math.max(sum.maxMs, maxMs);
        groups.set(key, sum);
      }
    }
    const rows = [...groups.values()].map(row => ({ ...row, p50Ms: row.p50Ms / row.count, p95Ms: row.p95Ms / row.count }));
    return { rows, unreadable: unreadable.sort() };
  }
}
