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
 * What is written (Identity hold 62ae0d55): only a STATIC ROUTE TEMPLATE taken from the server's
 * own route table ("GET /sessions/:name/output"), or the redacted fallback ":unknown". A request
 * path is matched against the table segment by segment; no value from the path is ever copied
 * into the file. A path that matches no registered route (a 404, a typo, a probe) is ":unknown".
 * The query is never read. Under a capability prefix (a page whose path segment is its
 * credential, such as `/secrets/drop/`) the record writes the prefix and `:x` without matching.
 *
 * How (stall isolation): the request path never performs synchronous file I/O. One file of fixed
 * size (SLOTS lines of SLOT_BYTES each) is opened at boot with asynchronous calls. Every event is
 * one positioned asynchronous write of one line into its own slot. At most MAX_IN_FLIGHT writes are
 * outstanding at any time, so a stalled state-file write can hold at most that many libuv pool
 * threads and never the main thread; later events wait in a bounded queue (at most SLOTS lines,
 * oldest dropped and counted). A short write is continued from where it stopped; a write that
 * reports zero bytes or an error turns the record off for the rest of the process (reported once).
 * A write outstanding longer than STALL_REPORT_MS is reported once, so a stalled state disk is
 * named rather than silent. The previous process's file is kept beside it as `.prev` at boot.
 *
 * Line format (plain ASCII text, blank-padded, so `cat`/`grep` work from outside):
 *   S <event> <request> <wall-iso> <pid> <METHOD> <template|:unknown>
 *   F <event> <request> <wall-iso> <pid> <status|closed> <ms>
 * `event` rises with every line; a reader orders by it. `request` pairs an F with its S.
 */
/* state-registry: route-start-record */
import nodeFs from 'node:fs';
import path from 'node:path';

export const ROUTE_START_SLOTS = 512;
export const ROUTE_START_SLOT_BYTES = 160;
export const ROUTE_START_FILE = 'route-starts.log';
export const ROUTE_START_MAX_IN_FLIGHT = 2;
export const ROUTE_START_STALL_REPORT_MS = 5_000;
export const UNKNOWN_ROUTE = ':unknown';

// ── Route templates ────────────────────────────────────────────────────────────────────────────

interface TemplateNode {
  literal: Map<string, TemplateNode>;
  param: TemplateNode | null;
  /** A trailing `*` here: matches the rest of the path. */
  wildcard: string | null;
  /** A template that ends exactly here. */
  end: string | null;
}

const newNode = (): TemplateNode => ({ literal: new Map(), param: null, wildcard: null, end: null });
const LITERAL_SEGMENT = /^[A-Za-z0-9._~-]+$/;
const PARAM_SEGMENT = /^:[A-Za-z_$][\w$]*(?:\([^)]*\))?$/;
const MAX_SEGMENTS = 32;

/**
 * The server's registered routes as static templates. Built only from route strings in code, so
 * every string it can return is a template a developer wrote, never a value from a request.
 */
export class RouteTemplateIndex {
  private readonly root = newNode();
  private count = 0;

  get size(): number { return this.count; }

  /**
   * Adds one template such as `/sessions/:name/output`, `/files/*` or `/dashboard/*`. A template
   * that uses any other path syntax (regular expressions, optional or mid-segment parameters) is
   * skipped: requests to it record as `:unknown`, which is the safe direction.
   */
  add(template: string): boolean {
    if (typeof template !== 'string' || !template.startsWith('/')) return false;
    const segs = template.split('/').filter(Boolean);
    if (segs.length > MAX_SEGMENTS) return false;
    let node = this.root;
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      if (seg === '*') {
        if (i !== segs.length - 1) return false;
        node.wildcard ??= template;
        this.count++;
        return true;
      }
      if (PARAM_SEGMENT.test(seg)) {
        node.param ??= newNode();
        node = node.param;
      } else if (LITERAL_SEGMENT.test(seg)) {
        const key = seg.toLowerCase();
        let next = node.literal.get(key);
        if (!next) { next = newNode(); node.literal.set(key, next); }
        node = next;
      } else {
        return false;
      }
    }
    node.end ??= template;
    this.count++;
    return true;
  }

  /** The registered template this path would reach, or null. Literal beats parameter beats wildcard. */
  match(rawPath: string): string | null {
    const segs = (rawPath.split('?')[0] || '/').split('/').filter(Boolean).map((s) => s.toLowerCase());
    if (segs.length > MAX_SEGMENTS) return null;
    return this.walk(this.root, segs, 0);
  }

  private walk(node: TemplateNode, segs: string[], i: number): string | null {
    if (i === segs.length) return node.end ?? node.wildcard;
    const lit = node.literal.get(segs[i]);
    if (lit) { const hit = this.walk(lit, segs, i + 1); if (hit) return hit; }
    if (node.param) { const hit = this.walk(node.param, segs, i + 1); if (hit) return hit; }
    return node.wildcard;
  }
}

interface ExpressLayerLike {
  name?: string;
  route?: { path?: unknown };
  regexp?: RegExp & { fast_slash?: boolean };
  keys?: unknown[];
  handle?: { stack?: ExpressLayerLike[] };
}

/** The literal mount path of an Express 4 `app.use(path, ...)` layer, '' for root, null when not plain. */
function mountPathOf(layer: ExpressLayerLike): string | null {
  const re = layer.regexp;
  if (!re) return null;
  if (re.fast_slash) return '';
  if (Array.isArray(layer.keys) && layer.keys.length > 0) return null;
  const m = /^\^((?:\\\/[A-Za-z0-9._~-]+)+)\\\/\?\(\?=\\\/\|\$\)$/.exec(re.source);
  return m ? m[1].replace(/\\\//g, '/') : null;
}

/**
 * Builds the index from an Express 4 app's router stack: every route's path strings, every nested
 * router under a plain mount path, and a `<mount>/*` template for each plainly mounted middleware
 * (static files, body parsers). Anything it cannot read as plain text is left out.
 */
export function buildRouteTemplateIndex(app: { _router?: { stack?: ExpressLayerLike[] } }): RouteTemplateIndex {
  const index = new RouteTemplateIndex();
  const visit = (stack: ExpressLayerLike[] | undefined, prefix: string, depth: number) => {
    if (!Array.isArray(stack) || depth > 8) return;
    for (const layer of stack) {
      if (layer.route) {
        const paths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
        for (const p of paths) if (typeof p === 'string') index.add(`${prefix}${p === '/' && prefix ? '' : p}` || '/');
        continue;
      }
      const mount = mountPathOf(layer);
      if (mount === null) continue;
      if (layer.name === 'router' && layer.handle?.stack) visit(layer.handle.stack, `${prefix}${mount}`, depth + 1);
      else if (mount) index.add(`${prefix}${mount}/*`);
    }
  };
  visit(app._router?.stack, '', 0);
  return index;
}

/**
 * Names the route, never a value. Returns `<METHOD> <template>` for a registered route,
 * `<METHOD> <prefix>/:x` under a capability prefix, and `<METHOD> :unknown` otherwise.
 */
export function routePattern(
  method: string,
  rawPath: string,
  capabilityPrefixes: readonly string[] = [],
  index: RouteTemplateIndex | null = null,
): string {
  const verb = method.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 10) || 'X';
  const pathOnly = (rawPath.split('?')[0] || '/').toLowerCase();
  const capability = capabilityPrefixes.find((prefix) => pathOnly.startsWith(prefix.toLowerCase()));
  if (capability) return `${verb} ${capability.toLowerCase().replace(/\/$/, '')}/:x`.slice(0, 96);
  const template = index?.match(pathOnly) ?? null;
  return `${verb} ${template ?? UNKNOWN_ROUTE}`.slice(0, 96);
}

// ── The record ─────────────────────────────────────────────────────────────────────────────────

/** The asynchronous file calls the record uses; injectable so tests can stall or shorten writes. */
export interface RouteStartFs {
  mkdir: typeof nodeFs.mkdir;
  rename: typeof nodeFs.rename;
  open: typeof nodeFs.open;
  write: (fd: number, buf: Buffer, offset: number, length: number, position: number,
    cb: (err: NodeJS.ErrnoException | null, written: number) => void) => void;
  close: typeof nodeFs.close;
}

const realFs: RouteStartFs = {
  mkdir: nodeFs.mkdir,
  rename: nodeFs.rename,
  open: nodeFs.open,
  write: (fd, buf, offset, length, position, cb) => nodeFs.write(fd, buf, offset, length, position, cb),
  close: nodeFs.close,
};

export interface RouteStartRecordOptions {
  /** The folder holding the file (the agent's state folder). */
  dir: string;
  slots?: number;
  slotBytes?: number;
  maxInFlight?: number;
  stallReportMs?: number;
  now?: () => number;
  /** Monotonic clock for the stall report (defaults to performance.now). */
  monotonic?: () => number;
  pid?: number;
  /** Path prefixes whose following segment is a credential (pre-auth capability pages): never recorded. */
  capabilityPrefixes?: readonly string[];
  /** The current route table; called per request, so the caller caches it. Null means every route is :unknown. */
  routeIndex?: () => RouteTemplateIndex | null;
  /** Told once if a write fails and the record turns itself off. */
  onFailure?: (error: unknown) => void;
  /** Told once if a write has been outstanding longer than stallReportMs. */
  onStall?: (info: { outstandingMs: number; inFlight: number; queued: number }) => void;
  fs?: RouteStartFs;
}

interface PendingWrite { buf: Buffer; position: number }

export class RouteStartRecord {
  readonly filePath: string;
  private fd: number | null = null;
  private state: 'opening' | 'ready' | 'off' = 'opening';
  private closing = false;
  private event = 0;
  private request = 0;
  private inFlight = 0;
  /** Issue time of each write now outstanding; the stall clock reads the oldest. */
  private issuedAt: number[] = [];
  /** True while the boot pre-fill is on its way: no line is issued beside it, so it cannot blank one. */
  private prefilling = false;
  /** A descriptor the record stopped using while a write was still out; closed when that write returns. */
  private orphanFd: number | null = null;
  private stallReported = false;
  private droppedCount = 0;
  private readonly queue: PendingWrite[] = [];
  private readonly idleWaiters: Array<() => void> = [];
  private readonly slots: number;
  private readonly slotBytes: number;
  private readonly maxInFlight: number;
  private readonly stallReportMs: number;
  private readonly now: () => number;
  private readonly monotonic: () => number;
  private readonly pid: number;
  private readonly capabilityPrefixes: readonly string[];
  private readonly routeIndex: () => RouteTemplateIndex | null;
  private readonly onFailure?: (error: unknown) => void;
  private readonly onStall?: RouteStartRecordOptions['onStall'];
  private readonly fs: RouteStartFs;

  constructor(opts: RouteStartRecordOptions) {
    this.slots = opts.slots ?? ROUTE_START_SLOTS;
    this.slotBytes = opts.slotBytes ?? ROUTE_START_SLOT_BYTES;
    this.maxInFlight = Math.max(1, opts.maxInFlight ?? ROUTE_START_MAX_IN_FLIGHT);
    this.stallReportMs = opts.stallReportMs ?? ROUTE_START_STALL_REPORT_MS;
    this.now = opts.now ?? Date.now;
    this.monotonic = opts.monotonic ?? (() => performance.now());
    this.pid = opts.pid ?? process.pid;
    this.capabilityPrefixes = opts.capabilityPrefixes ?? [];
    this.routeIndex = opts.routeIndex ?? (() => null);
    this.onFailure = opts.onFailure;
    this.onStall = opts.onStall;
    this.fs = opts.fs ?? realFs;
    this.filePath = path.join(opts.dir, ROUTE_START_FILE);
    this.openAsync(opts.dir);
  }

  /** Records a request start; returns its request number (0 when the record is off). Never blocks. */
  start(method: string, rawPath: string): number {
    if (this.state === 'off' || this.closing) return 0;
    const id = ++this.request;
    let pattern: string;
    try {
      pattern = routePattern(method, rawPath, this.capabilityPrefixes, this.routeIndex());
    } catch {
      // @silent-fallback-ok: a route table that cannot be read gives the redacted fallback, never a value
      pattern = `${method.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 10) || 'X'} ${UNKNOWN_ROUTE}`;
    }
    this.enqueue(`S ${this.event + 1} ${id} ${new Date(this.now()).toISOString()} ${this.pid} ${pattern}`);
    return id;
  }

  /** Records a request's end: its status, or 'closed' when the client went away first. Never blocks. */
  finish(id: number, outcome: number | 'closed', elapsedMs: number): void {
    if (this.state === 'off' || this.closing || id === 0) return;
    this.enqueue(`F ${this.event + 1} ${id} ${new Date(this.now()).toISOString()} ${this.pid} ${outcome} ${Math.max(0, Math.round(elapsedMs))}`);
  }

  get enabled(): boolean { return this.state !== 'off' && !this.closing; }

  /** Counters for tests and diagnostics. */
  get stats(): { inFlight: number; queued: number; dropped: number; state: string } {
    return { inFlight: this.inFlight, queued: this.queue.length, dropped: this.droppedCount, state: this.state };
  }

  /** Resolves when every queued line has been written (or the record turned off). */
  idle(): Promise<void> {
    if (this.isIdle()) return Promise.resolve();
    return new Promise((resolve) => this.idleWaiters.push(resolve));
  }

  close(): void {
    if (this.closing) return;
    this.closing = true;
    this.queue.length = 0;
    this.maybeFinishClose();
  }

  private isIdle(): boolean {
    return this.state === 'off' || (this.state === 'ready' && this.inFlight === 0 && this.queue.length === 0)
      || (this.closing && this.inFlight === 0 && this.state !== 'opening');
  }

  private enqueue(line: string): void {
    const slot = this.event % this.slots;
    this.event++;
    const buf = Buffer.alloc(this.slotBytes, 0x20);
    buf.write(line.replace(/[^\x20-\x7e]/g, '?'), 0, this.slotBytes - 1, 'ascii');
    buf[this.slotBytes - 1] = 0x0a;
    this.queue.push({ buf, position: slot * this.slotBytes });
    // Bounded: more than one ring's worth of waiting lines would overwrite each other anyway.
    while (this.queue.length > this.slots) { this.queue.shift(); this.droppedCount++; }
    this.checkStall();
    this.pump();
  }

  private checkStall(): void {
    if (this.stallReported || this.issuedAt.length === 0) return;
    const outstandingMs = this.monotonic() - Math.min(...this.issuedAt);
    if (outstandingMs < this.stallReportMs) return;
    this.stallReported = true;
    try { this.onStall?.({ outstandingMs, inFlight: this.inFlight, queued: this.queue.length }); } catch { /* @silent-fallback-ok: the stall report is diagnostic only */ }
  }

  private pump(): void {
    while (this.state === 'ready' && !this.closing && !this.prefilling && this.inFlight < this.maxInFlight && this.queue.length > 0) {
      const next = this.queue.shift()!;
      this.issue(next.buf, 0, next.position);
    }
    if (this.isIdle()) this.releaseIdle();
  }

  /** One positioned write, continued after a short write until the whole slot is on disk. */
  private issue(buf: Buffer, offset: number, position: number, issuedAt?: number): void {
    let at = issuedAt;
    if (offset === 0) {
      if (this.fd === null) return;
      this.inFlight++;
      at = this.monotonic();
      this.issuedAt.push(at);
    } else if (this.fd === null) {
      // The record turned off between the pieces of a short write: this write is over.
      return this.writeDone(null, at!);
    }
    const length = buf.length - offset;
    try {
      this.fs.write(this.fd!, buf, offset, length, position + offset, (err, written) => {
        if (err) return this.writeDone(err, at!);
        if (!(written > 0)) return this.writeDone(new Error('route-start record: write reported zero bytes'), at!);
        if (written < length) return this.issue(buf, offset + written, position, at);
        this.writeDone(null, at!);
      });
    } catch (error) {
      this.writeDone(error, at!);
    }
  }

  private writeDone(error: unknown, issuedAt: number): void {
    this.inFlight = Math.max(0, this.inFlight - 1);
    const i = this.issuedAt.indexOf(issuedAt);
    if (i >= 0) this.issuedAt.splice(i, 1);
    this.prefilling = false; // the pre-fill is always alone, so any completion ends it
    if (this.inFlight === 0 && this.orphanFd !== null) {
      const fd = this.orphanFd;
      this.orphanFd = null;
      try { this.fs.close(fd, () => undefined); } catch { /* @silent-fallback-ok: the record is already off */ }
    }
    if (error) { this.disable(error); return; }
    if (this.closing) { this.maybeFinishClose(); return; }
    this.pump();
  }

  private openAsync(dir: string): void {
    const fail = (error: unknown) => this.disable(error);
    try {
      this.fs.mkdir(dir, { recursive: true }, (mkErr) => {
        if (mkErr) return fail(mkErr);
        // Keep the last process's record: it is the evidence of what a stalled server was doing.
        this.fs.rename(this.filePath, `${this.filePath}.prev`, (rnErr) => {
          if (rnErr && rnErr.code !== 'ENOENT') return fail(rnErr);
          this.fs.open(this.filePath, 'w', 0o600, (opErr, fd) => {
            if (opErr) return fail(opErr);
            this.fd = fd;
            if (this.closing) { this.maybeFinishClose(); return; }
            // Pre-fill every slot with a blank line (not NUL bytes, which make grep call the file
            // binary), so every later write is in place and the size never changes.
            const blank = Buffer.alloc(this.slotBytes, 0x20);
            blank[this.slotBytes - 1] = 0x0a;
            const all = Buffer.alloc(this.slots * this.slotBytes);
            for (let i = 0; i < this.slots; i++) blank.copy(all, i * this.slotBytes);
            this.state = 'ready';
            // The pre-fill goes alone: a line written beside it could land first and be blanked
            // by it. Queued lines are issued when it completes (writeDone -> pump).
            this.prefilling = true;
            this.issue(all, 0, 0);
          });
        });
      });
    } catch (error) {
      fail(error);
    }
  }

  private maybeFinishClose(): void {
    if (this.inFlight > 0 || this.state === 'opening' && this.fd === null) return;
    const fd = this.fd;
    this.fd = null;
    if (this.state !== 'off') this.state = 'off';
    if (fd !== null) { try { this.fs.close(fd, () => undefined); } catch { /* @silent-fallback-ok: closing at shutdown; nothing left to record */ } }
    this.releaseIdle();
  }

  private disable(error: unknown): void {
    const wasOff = this.state === 'off';
    this.state = 'off';
    this.queue.length = 0;
    const fd = this.fd;
    this.fd = null;
    if (fd !== null && this.inFlight === 0) { try { this.fs.close(fd, () => undefined); } catch { /* @silent-fallback-ok: already failing */ } }
    else if (fd !== null) this.orphanFd = fd; // closed by writeDone when the last outstanding write returns
    this.releaseIdle();
    if (wasOff || this.closing) return;
    // Called from a write callback: a throwing reporter must not become an uncaught exception.
    try { this.onFailure?.(error); } catch { /* @silent-fallback-ok: the record is already off; nothing else to tell */ }
  }

  private releaseIdle(): void {
    if (!this.isIdle()) return;
    for (const resolve of this.idleWaiters.splice(0)) resolve();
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
