/**
 * Route-start record: which HTTP request began, and whether it finished, written where a person
 * or a watcher can read it from OUTSIDE the server, while the server is stalled and after it
 * restarts.
 *
 * Why: the M5 and the Laptop stall with a synchronous directory read on the server's main thread
 * (7 Dec 2026). The in-memory request-start trace (AgentServer, `GET /health?requestStarts=1`)
 * cannot be read while the server is stalled, covers a fixed route list, and is lost when the
 * watchdog restarts the server, so the route that began the stall was never named.
 *
 * How: one file of fixed size (SLOTS lines of SLOT_BYTES each), opened once at boot. Every event
 * (a request start or finish) is one positioned write of one line into the next slot, wrapping.
 * No folder listing, no growth, no rename on the request path. The previous process's file is
 * kept beside it as `.prev` at boot, so a restart does not erase the evidence of what it was doing.
 * A failed write turns the record off for the rest of the process (reported once); it never
 * affects the request.
 *
 * Line format (plain ASCII text, blank-padded, so `cat`/`grep` work from outside):
 *   S <event> <request> <wall-iso> <pid> <METHOD> <route>
 *   F <event> <request> <wall-iso> <pid> <status|closed> <ms>
 * `event` rises with every line; a reader orders by it. `request` pairs an F with its S.
 */
/* state-registry: route-start-record */
import fs from 'node:fs';
import path from 'node:path';

export const ROUTE_START_SLOTS = 512;
export const ROUTE_START_SLOT_BYTES = 160;
export const ROUTE_START_FILE = 'route-starts.log';

const SHORT_NAME = /^(?:v\d{1,2}|a2a|e2e|g\d)$/;
const WORD_SEGMENT = /^[._]?[a-z0-9]+(?:[-_.][a-z0-9]+)*$/;

/**
 * True when a lower-cased path segment reads as a route word ("conversation-graph", "_assets",
 * "e2e-results", "v1", "mcp"), not as an id. Each part between separators must be a known short name
 * ("v1", "a2a", "e2e", "g2") or letters only, at most 14 of them, with a vowel when over 4 letters and
 * no run of five consonants. Every literal segment of the server's routes passes; most random ids fail.
 * This is a readability rule, not the secrecy boundary: a short random value can still look like
 * words. Paths whose segment IS the credential are handled by `capabilityPrefixes` instead.
 */
function isRouteWord(seg: string): boolean {
  if (seg.length > 32 || !WORD_SEGMENT.test(seg)) return false;
  return seg.replace(/^[._]/, '').split(/[-_.]/).every((part) => SHORT_NAME.test(part)
    || (/^[a-z]{1,14}$/.test(part) && (part.length <= 4 || /[aeiouy]/.test(part)) && !/[^aeiouy]{5}/.test(part)));
}

/**
 * Names the route, never a value. The query is dropped. Under a capability prefix (a page whose path
 * segment is its credential, such as `/secrets/drop/`), everything after the prefix becomes `:x`
 * without being looked at. Elsewhere, a segment that is not a route word becomes `:n` (digits) or `:x`.
 */
export function routePattern(method: string, rawPath: string, capabilityPrefixes: readonly string[] = []): string {
  const verb = method.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 10);
  const pathOnly = (rawPath.split('?')[0] || '/').toLowerCase();
  const capability = capabilityPrefixes.find((prefix) => pathOnly.startsWith(prefix.toLowerCase()));
  if (capability) return `${verb} ${capability.replace(/\/$/, '')}/:x`.slice(0, 96);
  const segs = pathOnly.split('/').map((seg) => {
    if (!seg || isRouteWord(seg)) return seg;
    return /^\d+$/.test(seg) ? ':n' : ':x';
  });
  return `${verb} ${segs.join('/').replace(/\/$/, '') || '/'}`.slice(0, 96);
}

export interface RouteStartRecordOptions {
  /** The folder holding the file (the agent's state folder). */
  dir: string;
  slots?: number;
  slotBytes?: number;
  now?: () => number;
  pid?: number;
  /** Path prefixes whose following segment is a credential (pre-auth capability pages): never recorded. */
  capabilityPrefixes?: readonly string[];
  /** Told once if a write fails and the record turns itself off. */
  onFailure?: (error: unknown) => void;
}

export class RouteStartRecord {
  readonly filePath: string;
  private fd: number | null = null;
  private event = 0;
  private request = 0;
  private readonly slots: number;
  private readonly slotBytes: number;
  private readonly now: () => number;
  private readonly pid: number;
  private readonly onFailure?: (error: unknown) => void;
  private readonly capabilityPrefixes: readonly string[];

  constructor(opts: RouteStartRecordOptions) {
    this.slots = opts.slots ?? ROUTE_START_SLOTS;
    this.slotBytes = opts.slotBytes ?? ROUTE_START_SLOT_BYTES;
    this.now = opts.now ?? Date.now;
    this.pid = opts.pid ?? process.pid;
    this.onFailure = opts.onFailure;
    this.capabilityPrefixes = opts.capabilityPrefixes ?? [];
    this.filePath = path.join(opts.dir, ROUTE_START_FILE);
    try {
      fs.mkdirSync(opts.dir, { recursive: true });
      // Keep the last process's record: it is the evidence of what a stalled server was doing.
      if (fs.existsSync(this.filePath)) fs.renameSync(this.filePath, `${this.filePath}.prev`);
      this.fd = fs.openSync(this.filePath, 'w', 0o600);
      // Pre-fill every slot with a blank line (not NUL bytes, which make grep call the file binary),
      // so every later write is in place and the size never changes.
      const blank = Buffer.alloc(this.slotBytes, 0x20);
      blank[this.slotBytes - 1] = 0x0a;
      const all = Buffer.alloc(this.slots * this.slotBytes);
      for (let i = 0; i < this.slots; i++) blank.copy(all, i * this.slotBytes);
      fs.writeSync(this.fd, all, 0, all.length, 0);
    } catch (error) {
      // @silent-fallback-ok: not silent — disable() turns the record off and hands the error to onFailure, which the server wires to DegradationReporter.report.
      this.disable(error);
    }
  }

  /** Records a request start; returns its request number (0 when the record is off). */
  start(method: string, rawPath: string): number {
    if (this.fd === null) return 0;
    const id = ++this.request;
    this.write(`S ${this.event + 1} ${id} ${new Date(this.now()).toISOString()} ${this.pid} ${routePattern(method, rawPath, this.capabilityPrefixes)}`);
    return id;
  }

  /** Records a request's end: its status, or 'closed' when the client went away first. */
  finish(id: number, outcome: number | 'closed', elapsedMs: number): void {
    if (this.fd === null || id === 0) return;
    this.write(`F ${this.event + 1} ${id} ${new Date(this.now()).toISOString()} ${this.pid} ${outcome} ${Math.max(0, Math.round(elapsedMs))}`);
  }

  get enabled(): boolean { return this.fd !== null; }

  close(): void {
    if (this.fd === null) return;
    try { fs.closeSync(this.fd); } catch { /* @silent-fallback-ok: closing at shutdown; nothing left to record */ }
    this.fd = null;
  }

  private write(line: string): void {
    const slot = this.event % this.slots;
    // Exactly one slot: ASCII only, cut to fit, always ending in a newline.
    const buf = Buffer.alloc(this.slotBytes, 0x20);
    buf.write(line.replace(/[^\x20-\x7e]/g, '?'), 0, this.slotBytes - 1, 'ascii');
    buf[this.slotBytes - 1] = 0x0a;
    try {
      fs.writeSync(this.fd!, buf, 0, buf.length, slot * this.slotBytes);
      this.event++;
    } catch (error) {
      // @silent-fallback-ok: not silent — disable() turns the record off and hands the error to onFailure, which the server wires to DegradationReporter.report.
      this.disable(error);
    }
  }

  private disable(error: unknown): void {
    if (this.fd !== null) { try { fs.closeSync(this.fd); } catch { /* @silent-fallback-ok: already failing */ } }
    this.fd = null;
    // Called from a response listener: a throwing reporter must not become an uncaught exception.
    try { this.onFailure?.(error); } catch { /* @silent-fallback-ok: the record is already off; nothing else to tell */ }
  }
}

export interface RouteStartEvent {
  kind: 'S' | 'F';
  event: number;
  request: number;
  at: string;
  pid: number;
  /** S: the route pattern. F: the status or 'closed', then the elapsed ms. */
  detail: string;
}

/** Reads a record file's text: events in order, and requests that started but never finished. */
export function parseRouteStartRecord(text: string): { events: RouteStartEvent[]; unfinished: RouteStartEvent[] } {
  const events: RouteStartEvent[] = [];
  for (const raw of text.split('\n')) {
    const m = /^([SF]) (\d+) (\d+) (\S+) (\d+) (.+?)\s*$/.exec(raw);
    if (m) events.push({ kind: m[1] as 'S' | 'F', event: Number(m[2]), request: Number(m[3]), at: m[4], pid: Number(m[5]), detail: m[6] });
  }
  events.sort((a, b) => a.event - b.event);
  const finished = new Set(events.filter((e) => e.kind === 'F').map((e) => `${e.pid}:${e.request}`));
  const unfinished = events.filter((e) => e.kind === 'S' && !finished.has(`${e.pid}:${e.request}`));
  return { events, unfinished };
}
