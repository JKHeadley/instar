import { createHash, randomUUID } from 'node:crypto';
import { constants, lstatSync, type Stats } from 'node:fs';
import { mkdir, open, readFile, writeFile, type FileHandle } from 'node:fs/promises';
import path from 'node:path';

const MAX_WINDOW_MS = 20 * 60_000;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_QUEUED = 128;
const PRIVATE_FLAGS = constants.O_NOFOLLOW;

const directoryClass = {
  'delivery-ingress': 'none',
  'delivery-admission': 'none',
  'delivery-effect': 'none',
  'tmux-foreground': 'none',
  'tmux-session-alive': 'none',
  'tmux-session-id': 'none',
  'tmux-output-lines': 'none',
  'tmux-paste-open': 'none',
  'tmux-literal': 'none',
  'tmux-paste-close': 'none',
  'tmux-enter': 'none',
  'message-outbox': 'message-store',
  'message-stats': 'message-store',
  'run-log-sweep': 'run-records',
  'worktree-reconcile': 'worktrees',
} as const;

type CallSite = keyof typeof directoryClass;
type Outcome = 'ok' | 'error' | 'deferred';
type Fields = { characters?: number; multiline?: boolean; queueDepth?: number };
type FieldSource = Fields | (() => Fields);
type Span = { sequence: number; site: CallSite; start: number; fields: Fields };
type Arm = { boot: string; pid: number; build: string; expiresAt: number };

function privateRegular(stat: Stats): boolean {
  return stat.isFile() && stat.uid === process.getuid?.() && (stat.mode & 0o777) === 0o600 && stat.nlink === 1;
}

function sameMarker(a: Stats, b: Stats): boolean {
  return a.dev === b.dev && a.ino === b.ino && a.size === b.size
    && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs && privateRegular(b);
}

function count(value: number | undefined): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

export class StudioServingTrace {
  private marker?: Stats;
  private file?: FileHandle;
  private expiry = 0;
  private monotonicExpiry = 0;
  private state: 'waiting' | 'active' | 'stopped' = 'waiting';
  private poll?: NodeJS.Timeout;
  private polling = false;
  private writing = false;
  private readonly queue: string[] = [];
  private bytes = 0;
  private dropped = 0;
  private sequence = 0;

  private constructor(
    private readonly markerFile: string,
    private readonly outputFile: string,
    private readonly usedFile: string,
    private readonly identity: Omit<Arm, 'expiresAt'>,
  ) {}

  static async start(stateDir: string, build: string): Promise<StudioServingTrace> {
    if (!/^[0-9a-f]{64}$/.test(build) || process.getuid?.() === undefined) throw new Error('invalid trace build context');
    const logs = path.join(stateDir, 'logs');
    await mkdir(logs, { recursive: true, mode: 0o700 });
    const directory = lstatSync(logs);
    if (!directory.isDirectory() || directory.uid !== process.getuid() || (directory.mode & 0o022) !== 0) {
      throw new Error('unsafe trace directory');
    }
    const identity = { boot: randomUUID(), pid: process.pid, build };
    const prefix = path.join(logs, 'studio-serving-trace');
    // A per-boot challenge is never reused. Existing arm files cannot authorize a restart.
    await writeFile(`${prefix}.boot-${identity.boot}.json`, JSON.stringify(identity) + '\n', {
      flag: 'wx', mode: 0o600,
    });
    const trace = new StudioServingTrace(
      `${prefix}.arm.json`, `${prefix}.jsonl`, `${prefix}.used-${build}`, identity,
    );
    trace.poll = setInterval(() => { void trace.checkArm(); }, 500).unref();
    return trace;
  }

  private async checkArm(): Promise<void> {
    if (this.state === 'active') {
      this.armed();
      return;
    }
    if (this.state !== 'waiting' || this.polling) return;
    this.polling = true;
    let markerHandle: FileHandle | undefined;
    try {
      markerHandle = await open(this.markerFile, constants.O_RDONLY | PRIVATE_FLAGS | constants.O_NONBLOCK);
      const before = await markerHandle.stat();
      if (!privateRegular(before) || before.size > 512) return;
      const bytes = Buffer.alloc(513);
      const { bytesRead } = await markerHandle.read(bytes, 0, bytes.length, 0);
      if (bytesRead !== before.size || !sameMarker(before, await markerHandle.stat())) return;
      const arm = JSON.parse(bytes.toString('utf8', 0, bytesRead)) as Partial<Arm>;
      const duration = (arm.expiresAt ?? 0) - Date.now();
      if (arm.boot !== this.identity.boot || arm.pid !== this.identity.pid || arm.build !== this.identity.build
        || !Number.isSafeInteger(arm.expiresAt) || duration <= 0 || duration > MAX_WINDOW_MS) return;
      this.expiry = arm.expiresAt!;
      this.monotonicExpiry = performance.now() + duration;
      this.marker = before;
      // Persist the consumed claim before opening the capture. Even a crash
      // between these steps cannot permit a second window for this build.
      await writeFile(this.usedFile, '', { flag: 'wx', mode: 0o600 });
      // Exclusive creation also prevents truncating or appending to a prior boot's evidence.
      this.file = await open(this.outputFile, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | PRIVATE_FLAGS, 0o600);
      this.state = 'active';
      this.armed();
    } catch {
      // @silent-fallback-ok — An absent marker is normal; failure after claiming an arm stops collection.
      if (this.marker) this.stop();
    } finally {
      await markerHandle?.close().catch(() => {
        // @silent-fallback-ok — Closing the read handle cannot change the arm decision.
      });
      this.polling = false;
    }
  }

  private armed(): boolean {
    if (this.state !== 'active') return false;
    try {
      if (Date.now() < this.expiry && performance.now() < this.monotonicExpiry
        && sameMarker(this.marker!, lstatSync(this.markerFile))) return true;
    } catch { /* @silent-fallback-ok — A missing or unreadable marker disarms the window. */ }
    this.stop();
    return false;
  }

  begin(site: CallSite, source: FieldSource = {}): Span | undefined {
    if (!this.armed()) return undefined;
    const fields = typeof source === 'function' ? source() : source;
    const span = {
      site, sequence: ++this.sequence, start: performance.now(),
      fields: {
        characters: count(fields.characters),
        multiline: typeof fields.multiline === 'boolean' ? fields.multiline : undefined,
        queueDepth: count(fields.queueDepth),
      },
    };
    return this.record(span, 'start') ? span : undefined;
  }

  end(span: Span | undefined, outcome: Outcome, queueDepth?: number): void {
    if (span && this.armed()) {
      const observedDepth = count(queueDepth);
      if (observedDepth !== undefined) span.fields.queueDepth = observedDepth;
      this.record(span, 'end', outcome);
    }
  }

  runSync<T>(site: CallSite, effect: () => T): T {
    let span: Span | undefined;
    try { span = this.begin(site); } catch { /* @silent-fallback-ok — Observation cannot block the effect. */ }
    let outcome: Outcome = 'error';
    try {
      const result = effect();
      outcome = 'ok';
      return result;
    } finally {
      try { this.end(span, outcome); } catch { /* @silent-fallback-ok — Preserve the original result. */ }
    }
  }

  private record(span: Span, phase: 'start' | 'end', outcome?: Outcome): boolean {
    if (this.queue.length >= MAX_QUEUED) {
      this.dropped++;
      return false;
    }
    const line = JSON.stringify({
      site: span.site, directory: directoryClass[span.site], phase,
      utc: new Date().toISOString(), pid: this.identity.pid, sequence: span.sequence,
      durationMs: phase === 'end' ? performance.now() - span.start : undefined,
      outcome, ...span.fields, dropped: this.dropped,
    }) + '\n';
    const size = Buffer.byteLength(line);
    if (this.bytes + size > MAX_BYTES) {
      this.stop();
      return false;
    }
    this.bytes += size;
    this.queue.push(line);
    if (!this.writing) void this.drain();
    return true;
  }

  private async drain(): Promise<void> {
    this.writing = true;
    try {
      while (this.queue.length && this.armed()) {
        const batch = this.queue.splice(0, this.queue.length).join('');
        const data = Buffer.from(batch);
        const { bytesWritten } = await this.file!.write(data);
        if (bytesWritten !== data.length) this.stop();
      }
    } catch {
      // @silent-fallback-ok — A write fault stops collection and discards unpersisted rows.
      this.stop();
    } finally {
      this.writing = false;
      if (this.state === 'stopped') this.closeFile();
    }
  }

  private stop(): void {
    this.state = 'stopped';
    clearInterval(this.poll);
    // Discard the bounded queue at cutoff. An already submitted write can finish.
    this.queue.length = 0;
    if (!this.writing) this.closeFile();
  }

  private closeFile(): void {
    const file = this.file;
    this.file = undefined;
    void file?.close().catch(() => {
      // @silent-fallback-ok — Capture has stopped and cannot resume after a close fault.
    });
  }
}

let trace: StudioServingTrace | undefined;
let installing = false;

export function installStudioServingTrace(stateDir: string, build: string | undefined, moduleHash: string | undefined): void {
  if (!build || !moduleHash || installing) return;
  installing = true;
  void (async () => {
    if (!/^[0-9a-f]{64}$/.test(moduleHash)) throw new Error('invalid compiled trace digest');
    const bytes = await readFile(new URL(import.meta.url));
    if (createHash('sha256').update(bytes).digest('hex') !== moduleHash) throw new Error('compiled trace digest mismatch');
    return StudioServingTrace.start(stateDir, build);
  })().then(
    (installed) => { trace = installed; },
    () => { console.warn('[StudioServingTrace] disabled: initialization failed'); },
  );
}

export function studioTraceBegin(site: CallSite, fields?: FieldSource): Span | undefined {
  try { return trace?.begin(site, fields); }
  catch { /* @silent-fallback-ok — Observation cannot interrupt delivery or verification. */ return undefined; }
}

export function studioTraceEnd(span: Span | undefined, outcome: Outcome, queueDepth?: number): void {
  try { trace?.end(span, outcome, queueDepth); }
  catch { /* @silent-fallback-ok — Observation cannot replace the operation's outcome. */ }
}

export function traceStudioSync<T>(site: CallSite, effect: () => T): T {
  return trace ? trace.runSync(site, effect) : effect();
}
