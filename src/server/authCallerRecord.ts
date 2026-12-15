/**
 * Caller record for the agent's bearer token: who presented it, to which kind of route, and
 * with what outcome. It is a bounded, hourly-aggregated, machine-local JSONL file, so that a
 * credential exposure can be checked ("was it used, and from where?").
 *
 * What a row never holds: the token or any prefix or hash of it, the query string, bodies,
 * other headers, or any path segment that is not the literal first segment of a route this
 * server registered. An unmatched path is recorded as `other`, never copied.
 *
 * Only `accepted` establishes credential use. `wrong-token` and `agent-id-mismatch` are
 * attempts. Forwarding headers are recorded only as an UNVERIFIED claim with their source:
 * any local client can set them, so the socket peer is the only verified address here.
 *
 * Recording never changes or delays an auth outcome: `note` is an O(1) in-memory count,
 * and file writes happen on a timer, off the request path.
 */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { Application, Request } from 'express';

/** Size of a regular file at `p` (not following a link), null if absent; throws for a link or any other kind. */
function regularSizeOrNull(p: string): number | null {
  let st: fs.Stats;
  try { st = fs.lstatSync(p); } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
  if (!st.isFile()) throw new Error(`caller record refuses ${st.isSymbolicLink() ? 'a link' : 'a non-regular file'} at its path`);
  return st.size;
}

/**
 * Opens `p` without following a final link and without blocking (a FIFO with no reader fails
 * with ENXIO instead of hanging the server), then refuses anything that is not a regular file.
 */
function openRegularNoFollow(p: string, flags: number): number {
  const fd = fs.openSync(p, flags | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0), 0o600);
  try {
    if (!fs.fstatSync(fd).isFile()) throw new Error('caller record refuses a non-regular file at its path');
    return fd;
  } catch (err) { fs.closeSync(fd); throw err; }
}

/** Writes every byte or throws; a short write is never counted as a flush. */
export function writeAll(fd: number, bytes: Buffer, write: (fd: number, b: Buffer, off: number, len: number) => number = fs.writeSync): void {
  let off = 0;
  while (off < bytes.length) {
    const n = write(fd, bytes, off, bytes.length - off);
    if (!(n > 0)) throw new Error(`caller record write stopped after ${off} of ${bytes.length} bytes`);
    off += n;
  }
}

export type AuthCallerOutcome = 'accepted' | 'wrong-token' | 'agent-id-mismatch';

const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);
const HEAD_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;

/** The literal first segment of a registered route path, or null for parameters and patterns. */
function headOfRoutePath(p: unknown): string | null {
  if (typeof p !== 'string') return null;
  const seg = p.split('/')[1] ?? '';
  return HEAD_RE.test(seg) ? seg : null;
}

interface Layer {
  route?: { path?: unknown };
  name?: string;
  regexp?: RegExp & { fast_slash?: boolean };
  handle?: { stack?: Layer[] };
}

function collectFrom(stack: Layer[] | undefined, out: Set<string>, depth: number): void {
  if (!Array.isArray(stack) || depth > 4) return;
  for (const layer of stack) {
    if (layer.route) {
      const paths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
      for (const p of paths) { const h = headOfRoutePath(p); if (h) out.add(h); }
      continue;
    }
    if (layer.name !== 'router' || !layer.handle?.stack) continue;
    if (layer.regexp?.fast_slash) { collectFrom(layer.handle.stack, out, depth + 1); continue; }
    // A router mounted at a literal prefix: express 4 compiles '/x' to ^\/x\/?(?=\/|$)
    const m = /^\^\\\/([a-z0-9][a-z0-9._-]{0,63})\\\/\?\(\?=\\\/\|\$\)/i.exec(layer.regexp?.source ?? '');
    if (m && HEAD_RE.test(m[1])) out.add(m[1]);
  }
}

/** The set of literal first segments of every route registered on this app (express 4). */
export function collectRouteHeads(app: Application): Set<string> {
  const out = new Set<string>();
  const router = (app as unknown as { _router?: { stack?: Layer[] } })._router;
  collectFrom(router?.stack, out, 0);
  return out;
}

/** `/<head>` when the first segment is a registered literal head, else `other`. Never copies anything else. */
export function routeClassOf(reqPath: string, heads: ReadonlySet<string>): string {
  const seg = (reqPath.split('/')[1] ?? '').toLowerCase();
  return seg && heads.has(seg) ? `/${seg}` : 'other';
}

export function plainAddress(raw: string | undefined): string {
  const a = (raw ?? '').replace(/^::ffff:/, '');
  return net.isIP(a) ? a : 'invalid';
}

export type ForwardedClaim =
  | { claim: 'none' }
  | { claim: 'ambiguous' | 'malformed'; source: string }
  | { claim: 'unverified'; source: 'cf-connecting-ip' | 'x-forwarded-for'; addr: string };

/** A forwarding header is a claim, never a verified caller. Ambiguous or malformed values are not recorded. */
export function forwardedClaimOf(headers: Request['headers']): ForwardedClaim {
  const cf = headers['cf-connecting-ip'];
  const xff = headers['x-forwarded-for'];
  if (cf === undefined && xff === undefined) return { claim: 'none' };
  if (Array.isArray(cf) || Array.isArray(xff)) return { claim: 'ambiguous', source: 'repeated-header' };
  const xffParts = xff === undefined ? [] : xff.split(',').map((s) => s.trim());
  if (xffParts.length > 1) return { claim: 'ambiguous', source: 'x-forwarded-for' };
  const cfAddr = cf === undefined ? null : cf.trim();
  const xffAddr = xffParts.length === 1 ? xffParts[0] : null;
  if (cfAddr !== null && xffAddr !== null && cfAddr !== xffAddr) return { claim: 'ambiguous', source: 'both' };
  const source = cfAddr !== null ? 'cf-connecting-ip' : 'x-forwarded-for';
  const addr = (cfAddr ?? xffAddr ?? '');
  if (addr.length > 45 || !net.isIP(addr)) return { claim: 'malformed', source };
  return { claim: 'unverified', source, addr };
}

interface Row {
  hour: string; credential: 'agent-token'; outcome: AuthCallerOutcome | 'overflow-accepted' | 'overflow-rejected';
  method: string; routeClass: string; socketAddr: string;
  forwardedClaim: string; forwardedSource: string | null; forwardedAddr: string | null;
  agentIdHeader: 'present' | 'absent'; count: number;
}

export interface AuthCallerRecordOptions {
  file: string;
  routeHeads: () => ReadonlySet<string>;
  now?: () => number;
  maxBytes?: number;
  keep?: number;
  acceptedKeysPerHour?: number;
  rejectedKeysPerHour?: number;
  flushMs?: number;
  /** Told at most once an hour when a flush could not be written (the rows are dropped). */
  onWriteFailure?: (reason: string) => void;
}

export class AuthCallerRecord {
  private readonly o: Required<Omit<AuthCallerRecordOptions, 'onWriteFailure'>> & Pick<AuthCallerRecordOptions, 'onWriteFailure'>;
  private pending = new Map<string, Row>();
  private hour = '';
  /** Distinct keys admitted this hour, kept across flushes so the cap holds for the whole hour. */
  private acceptedKeys = new Set<string>();
  private rejectedKeys = new Set<string>();
  private lastFailureHour = '';
  private timer: NodeJS.Timeout | null = null;
  /** Write failures since start (for tests and diagnostics). */
  writeFailures = 0;

  constructor(opts: AuthCallerRecordOptions) {
    this.o = {
      now: Date.now, maxBytes: 5 * 1024 * 1024, keep: 2, acceptedKeysPerHour: 1500,
      rejectedKeysPerHour: 500, flushMs: 5 * 60_000, ...opts,
    };
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.flush(), this.o.flushMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.flush();
  }

  /** O(1), never throws, never touches the file. */
  note(req: Request, outcome: AuthCallerOutcome): void {
    try {
      const hour = new Date(this.o.now()).toISOString().slice(0, 13) + ':00Z';
      // Rows carry their hour in the key, so the previous hour's rows wait for the timer's flush:
      // no file write ever happens on the request path.
      if (hour !== this.hour) { this.hour = hour; this.acceptedKeys.clear(); this.rejectedKeys.clear(); }
      const method = METHODS.has(req.method) ? req.method : 'OTHER';
      const fwd = forwardedClaimOf(req.headers);
      const base = {
        hour, credential: 'agent-token' as const, method,
        routeClass: routeClassOf(req.path, this.o.routeHeads()),
        socketAddr: plainAddress(req.socket?.remoteAddress),
        forwardedClaim: fwd.claim,
        forwardedSource: fwd.claim === 'none' ? null : fwd.source,
        forwardedAddr: fwd.claim === 'unverified' ? fwd.addr : null,
        agentIdHeader: req.headers['x-instar-agentid'] === undefined ? 'absent' as const : 'present' as const,
      };
      let row: Omit<Row, 'count'> = { ...base, outcome };
      let key = JSON.stringify(row);
      const accepted = outcome === 'accepted';
      const seen = accepted ? this.acceptedKeys : this.rejectedKeys;
      const cap = accepted ? this.o.acceptedKeysPerHour : this.o.rejectedKeysPerHour;
      if (!seen.has(key)) {
        if (seen.size >= cap) {
          row = { hour, credential: 'agent-token', outcome: accepted ? 'overflow-accepted' : 'overflow-rejected',
            method: 'OTHER', routeClass: 'other', socketAddr: 'overflow', forwardedClaim: 'none',
            forwardedSource: null, forwardedAddr: null, agentIdHeader: 'absent' };
          key = JSON.stringify(row);
        } else {
          seen.add(key);
        }
      }
      const cur = this.pending.get(key);
      if (cur) cur.count++; else this.pending.set(key, { ...row, count: 1 });
    } catch { /* @silent-fallback-ok: recording never changes an auth outcome */ }
  }

  /** Writes pending rows. On failure the rows are dropped and the failure is reported at most once an hour. */
  flush(): void {
    if (this.pending.size === 0) return;
    const rows = [...this.pending.values()];
    this.pending = new Map();
    const text = rows.map((r) => JSON.stringify(r)).join('\n') + '\n';
    try {
      fs.mkdirSync(path.dirname(this.o.file), { recursive: true });
      const bytes = Buffer.from(text, 'utf8');
      this.rotateIfNeeded(bytes.length);
      const fd = openRegularNoFollow(this.o.file, fs.constants.O_WRONLY | fs.constants.O_APPEND | fs.constants.O_CREAT);
      try { fs.fchmodSync(fd, 0o600); writeAll(fd, bytes); } finally { fs.closeSync(fd); }
    } catch (err) {
      this.writeFailures++;
      const hour = new Date(this.o.now()).toISOString().slice(0, 13);
      if (hour !== this.lastFailureHour) {
        this.lastFailureHour = hour;
        try { this.o.onWriteFailure?.(err instanceof Error ? err.message : String(err)); } catch { /* @silent-fallback-ok: a failing reporter must not break the server */ }
      }
    }
  }

  private rotateIfNeeded(incoming: number): void {
    const size = regularSizeOrNull(this.o.file);
    if (size === null || size + incoming <= this.o.maxBytes) return;
    // Every file the shift touches must be a regular file, never a link or a special file;
    // otherwise the whole rotation is refused before anything moves.
    for (let i = 1; i <= this.o.keep; i++) regularSizeOrNull(`${this.o.file}.${i}`);
    // Shift file.(n-1) -> file.n; renaming over the oldest drops it.
    for (let i = this.o.keep; i >= 1; i--) {
      const from = i === 1 ? this.o.file : `${this.o.file}.${i - 1}`;
      if (regularSizeOrNull(from) !== null) {
        const to = `${this.o.file}.${i}`;
        fs.renameSync(from, to);
        const fd = openRegularNoFollow(to, fs.constants.O_RDONLY);
        try { fs.fchmodSync(fd, 0o600); } finally { fs.closeSync(fd); }
      }
    }
  }
}
