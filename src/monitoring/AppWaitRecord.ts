/**
 * How long the apps wait for this server: an hourly sum per route and kind of caller, over the same
 * measurement the route-start record takes (AgentServer), for `/mobile/*`, `/telegram/topics*` and `/sessions*`.
 *
 * What is kept: the route TEMPLATE from the server's own route table, or "other"; the kind of caller, from what the
 * server established while it checked the request; and how many requests fell into which span of time. Never a
 * content, an address, a conversation or device id or a query. Uploads, downloads and event streams last as long as
 * they are meant to, so they are only counted, apart from the waits.
 *
 * Nothing here reads or writes a file on the request path: a note is a count in memory, and the first request of a new
 * hour hands the old hour to an asynchronous write. The hour that runs is written when the server stops; a server that
 * is killed loses that one hour. One file a day, kept for 60 days.
 */
/* state-registry: app-waits */
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { Request, Response } from 'express';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { UNKNOWN_ROUTE } from './RouteStartRecord.js';

export const APP_WAITS_DIR = 'app-waits';
export const APP_WAITS_KEEP_DAYS = 60;
export type AppWaitCaller = 'phone' | 'mac-app' | 'browser' | 'agent' | 'unknown';

const HOUR_MS = 3_600_000;
const APP_PATH = /^\/(?:mobile|sessions|telegram\/topics)(?:\/|$)/i;
const LONG_ROUTE = /\/(?:media|attachments|stream|events)(?:\/|$)/i;
/** Each span of time ends 10 % above the one before, so a middle or a twentieth is at most 10 % too high. */
const STEP = Math.log(1.1);
const spanOf = (ms: number): number => (ms <= 1 ? 0 : Math.ceil(Math.log(ms) / STEP));

export function isAppPath(reqPath: string): boolean { return APP_PATH.test(reqPath); }

/** The kind of caller as the authentication left it on the request; no header is read here. */
export function appWaitCaller(req: Request, res: Response): AppWaitCaller {
  const r = req as unknown as { instarPrincipal?: { kind: string }; instarDeviceClient?: string; instarDeviceKind?: string };
  if (r.instarPrincipal) return r.instarDeviceClient === 'browser' ? 'browser' : r.instarDeviceKind === 'computer' ? 'mac-app' : 'phone';
  const l = (res.locals ?? {}) as { dashboardScopedSession?: boolean; fullAgentKey?: boolean; memorySession?: unknown };
  if (l.dashboardScopedSession) return 'browser';
  return l.fullAgentKey || l.memorySession ? 'agent' : 'unknown';
}

/** [caller hung up before the answer was complete, longest ms, requests per span] */
type Sum = [number, number, Record<string, number>];
interface Hour { h: string; r: Record<string, Sum>; long: number }

export interface AppWaitRow {
  hour?: string; route: string; caller: string; count: number;
  medianMs: number; slowestTwentiethMs: number; longestMs: number; hungUp: number;
}

function mergeInto(to: Sum, from: Sum): void {
  to[0] += from[0];
  to[1] = Math.max(to[1], from[1]);
  for (const [span, n] of Object.entries(from[2])) to[2][span] = (to[2][span] ?? 0) + n;
}

function rowOf(key: string, [hungUp, longest, spans]: Sum): AppWaitRow {
  const sorted = Object.entries(spans).map(([s, n]) => [Number(s), n] as const).sort((a, b) => a[0] - b[0]);
  const count = sorted.reduce((sum, [, n]) => sum + n, 0);
  const at = (share: number): number => {
    let seen = 0;
    for (const [span, n] of sorted) { seen += n; if (seen >= count * share) return Math.min(longest, Math.round(Math.exp(span * STEP))); }
    return longest;
  };
  const cut = key.lastIndexOf('|');
  return { route: key.slice(0, cut), caller: key.slice(cut + 1), count, medianMs: at(0.5), slowestTwentiethMs: at(0.95), longestMs: longest, hungUp };
}

export class AppWaitRecord {
  private cur: Hour | null = null;
  private writing: Promise<void> = Promise.resolve();
  /** Hours that could not be written since the server started; the read route names them. */
  private unwritten = 0;

  constructor(private readonly dir: string, private readonly now: () => number = Date.now) {}

  /** Counts one ended request. `pattern` is `<METHOD> <template>` of the route-start record. */
  note(w: { pattern: string; caller: AppWaitCaller; ms: number; hungUp: boolean; contentType?: unknown }): void {
    const h = new Date(this.now()).toISOString().slice(0, 13);
    if (this.cur && this.cur.h !== h) this.handOver();
    const cur = (this.cur ??= { h, r: {}, long: 0 });
    if (LONG_ROUTE.test(w.pattern) || String(w.contentType ?? '').startsWith('text/event-stream')) { cur.long++; return; }
    const key = `${w.pattern.replace(UNKNOWN_ROUTE, 'other')}|${w.caller}`;
    mergeInto(cur.r[key] ??= [0, 0, {}], [w.hungUp ? 1 : 0, Math.round(w.ms), { [spanOf(w.ms)]: 1 }]);
  }

  private handOver(): void {
    const hour = this.cur;
    this.cur = null;
    if (hour) this.writing = this.writing.then(() => this.write(hour)).catch(() => { this.unwritten++; });
  }

  private async write(hour: Hour): Promise<void> {
    await fsp.mkdir(this.dir, { recursive: true });
    await fsp.appendFile(path.join(this.dir, `${hour.h.slice(0, 10)}.app-waits.jsonl`), `${JSON.stringify(hour)}\n`, { mode: 0o600 });
    const oldest = new Date(this.now() - APP_WAITS_KEEP_DAYS * 24 * HOUR_MS).toISOString().slice(0, 10);
    for (const f of await fsp.readdir(this.dir)) {
      if (/^\d{4}-\d\d-\d\d\.app-waits\.jsonl$/.test(f) && f.slice(0, 10) < oldest) await SafeFsExecutor.safeUnlink(path.join(this.dir, f), { operation: 'AppWaitRecord.keep60days' });
    }
  }

  /** Writes the hour that runs; called when the server stops. */
  async close(): Promise<void> { this.handOver(); await this.writing; }

  /** The last `hours` hours, the running one included, slowest first; `byHour` keeps the hours apart. */
  async read(hours: number, byHour = false): Promise<{ since: string; waits: AppWaitRow[]; longConnections: number; unreadableLines: number; unwrittenHours: number }> {
    await this.writing;
    const now = this.now();
    const since = new Date(now - (hours - 1) * HOUR_MS).toISOString().slice(0, 13);
    const sums = new Map<string, Sum>();
    let longConnections = 0;
    const add = (hour: Hour) => {
      if (hour.h < since) return;
      longConnections += hour.long;
      for (const [key, sum] of Object.entries(hour.r)) {
        const k = byHour ? `${hour.h} ${key}` : key;
        let to = sums.get(k);
        if (!to) sums.set(k, to = [0, 0, {}]);
        mergeInto(to, sum);
      }
    };
    if (this.cur) add(this.cur);
    let unreadableLines = 0;
    for (const f of (await fsp.readdir(this.dir).catch((err: NodeJS.ErrnoException) => { if (err.code === 'ENOENT') return [] as string[]; throw err; })).sort()) {
      if (!/^\d{4}-\d\d-\d\d\.app-waits\.jsonl$/.test(f) || f.slice(0, 10) < since.slice(0, 10)) continue;
      const file = await fsp.open(path.join(this.dir, f), 'r');
      try {
        for await (const line of file.readLines()) {
          if (!line) continue;
          let hour: Hour;
          try { hour = JSON.parse(line) as Hour; } catch { unreadableLines++; continue; }
          add(hour);
        }
      } finally { await file.close(); }
    }
    const waits = [...sums].map(([k, sum]) => (byHour ? { hour: `${k.slice(0, 13)}:00Z`, ...rowOf(k.slice(14), sum) } : rowOf(k, sum)))
      .sort((a, b) => (a.hour ?? '').localeCompare(b.hour ?? '') || b.slowestTwentiethMs - a.slowestTwentiethMs || b.count - a.count);
    return { since: `${since}:00Z`, waits, longConnections, unreadableLines, unwrittenHours: this.unwritten };
  }
}
