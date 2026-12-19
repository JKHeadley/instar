/**
 * Governed by: Signal vs. Authority; Framework-Agnostic — and Framework-Optimizing.
 *
 * Signals for the engine pre-tool guards (docs/specs/engine-guard-hooks-agy-gemini.md §2.7):
 *
 *  - the server reads the adapter's metadata-only log (`.instar/logs/engine-pretool-adapter.jsonl`)
 *    from its last offset — at boot, at each guarded spawn, and on its own unref'd 10-minute timer —
 *    one reader at a time, asynchronously, in 1 MB chunks with a yield between them, at most 16 MB
 *    per pass, advancing the offset only to the last complete line it read; it rotates the file at
 *    5 MB keeping two generations;
 *  - it counts adapter errors, deadline blocks and unknown tool names per key (engine, version,
 *    kind, tool name) in a small persisted map and raises a degradation only the first time a key
 *    is seen (DegradationReporter does not deduplicate);
 *  - the engine-version canary: a guarded spawn on a version the live proof has not proven raises
 *    one "not yet proven" degradation per version. Nothing is blocked by any of this.
 *
 * The log sits in a folder sessions can write, so everything here is a signal that can be forged,
 * never proof that the guards ran. A log that cannot be read is reported as "unknown", never as
 * "no errors". State is per machine: `.instar/state/engine-pretool-adapter/<machine id>.json`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DegradationReporter } from './DegradationReporter.js';
import { enginePretoolAdapterLogPath } from '../core/engineGuardHooks.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';

export const ENGINE_GUARD_LOG_CHUNK_BYTES = 1024 * 1024;
export const ENGINE_GUARD_LOG_PASS_BYTES = 16 * 1024 * 1024;
export const ENGINE_GUARD_LOG_ROTATE_BYTES = 5 * 1024 * 1024;
export const ENGINE_GUARD_LOG_INTERVAL_MS = 10 * 60 * 1000;
export const ENGINE_GUARD_UNKNOWN_NAMES_PER_VERSION = 20;
export const ENGINE_GUARD_READ_FAILURES_BEFORE_UNKNOWN = 3;

export interface EngineGuardSignalReport {
  feature: string;
  primary: string;
  fallback: string;
  reason: string;
  impact: string;
}

interface SignalState {
  version: 1;
  offset: number;
  /** Count per signal key; a key is reported the first time it is seen. */
  counts: Record<string, number>;
  /** Distinct unknown tool names seen per `engine|version`. */
  unknownNames: Record<string, string[]>;
  readFailures: number;
}

function emptyState(): SignalState {
  return { version: 1, offset: 0, counts: {}, unknownNames: {}, readFailures: 0 };
}

const NAME_RE = /[^A-Za-z0-9_.:-]/g;
const clean = (s: unknown, max = 64): string => String(s ?? '').replace(NAME_RE, '_').slice(0, max) || 'unknown';

export class EngineGuardSignals {
  private readonly statePath: string;
  private readonly logPath: string;
  private readonly report: (r: EngineGuardSignalReport) => void;
  private readonly chunkBytes: number;
  private readonly passBytes: number;
  private readonly rotateBytes: number;
  private running: Promise<void> | null = null;
  private timer: NodeJS.Timeout | null = null;

  constructor(opts: {
    agentHome: string;
    machineId: string;
    report?: (r: EngineGuardSignalReport) => void;
    chunkBytes?: number;
    passBytes?: number;
    rotateBytes?: number;
  }) {
    this.statePath = path.join(opts.agentHome, '.instar', 'state', 'engine-pretool-adapter', `${opts.machineId}.json`);
    this.logPath = enginePretoolAdapterLogPath(opts.agentHome);
    this.report = opts.report ?? ((r) => DegradationReporter.getInstance().report(r));
    this.chunkBytes = opts.chunkBytes ?? ENGINE_GUARD_LOG_CHUNK_BYTES;
    this.passBytes = opts.passBytes ?? ENGINE_GUARD_LOG_PASS_BYTES;
    this.rotateBytes = opts.rotateBytes ?? ENGINE_GUARD_LOG_ROTATE_BYTES;
  }

  /** Start the unref'd 10-minute reader and run one pass now (boot). */
  start(intervalMs: number = ENGINE_GUARD_LOG_INTERVAL_MS): void {
    if (this.timer) return;
    void this.readPass();
    this.timer = setInterval(() => { void this.readPass(); }, intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /**
   * Every change to the persisted state (the canary and a read pass) runs behind this one lock,
   * so a canary update and a read pass never load, change and save the map over each other.
   */
  private lock: Promise<void> = Promise.resolve();

  private serialized(fn: () => void | Promise<void>): Promise<void> {
    const next = this.lock.then(fn, fn);
    this.lock = next.catch(() => { /* @silent-fallback-ok — each step logs its own failure */ });
    return next;
  }

  /**
   * The engine-version canary (spec §2.7 B), at boot and at each guarded spawn: a version the live
   * proof has not proven raises one degradation per version. Blocks nothing.
   */
  checkVersion(e: { framework: string; label: string; version: string; provenVersions: readonly string[] }): Promise<void> {
    if (e.provenVersions.includes(e.version)) return Promise.resolve();
    const version = clean(e.version);
    return this.serialized(() => {
      const state = this.loadState();
      if (this.bump(state, `canary|${clean(e.framework)}|${version}`)) {
        this.report({
          feature: 'engineGuards.versionCanary',
          primary: `Pre-tool guards proven on this ${e.label} version`,
          fallback: 'The guards stay installed and run; their loading on this version is unproven',
          reason: `Why: pre-tool guards are not yet proven on ${e.label} ${version}`,
          impact: `Re-run the throwaway-agent live proof on ${e.label} ${version} and record it in the proven-version table`,
        });
      }
      this.saveState(state);
    });
  }

  /** A guarded spawn: the version canary, and a log read that the spawn never awaits. */
  noteSpawn(e: { framework: string; label: string; version: string; provenVersions: readonly string[] }): Promise<void> {
    const canary = this.checkVersion(e);
    const pass = this.readPass();
    return Promise.all([canary, pass]).then(() => undefined);
  }

  /** One read of the adapter log from the stored offset (single-flight, behind the state lock). */
  readPass(): Promise<void> {
    if (this.running) return this.running;
    this.running = this.serialized(() => this.doPass()).finally(() => { this.running = null; });
    return this.running;
  }

  private loadState(): SignalState {
    try {
      const p = JSON.parse(fs.readFileSync(this.statePath, 'utf8')) as Partial<SignalState>;
      return {
        version: 1,
        offset: typeof p.offset === 'number' && p.offset >= 0 ? p.offset : 0,
        counts: p.counts && typeof p.counts === 'object' ? p.counts as Record<string, number> : {},
        unknownNames: p.unknownNames && typeof p.unknownNames === 'object' ? p.unknownNames as Record<string, string[]> : {},
        readFailures: typeof p.readFailures === 'number' ? p.readFailures : 0,
      };
    } catch {
      // @silent-fallback-ok — no state yet: read from the start.
      return emptyState();
    }
  }

  private saveState(state: SignalState): void {
    try {
      SafeFsExecutor.atomicWriteFileSync(this.statePath, `${JSON.stringify(state)}\n`, { operation: 'EngineGuardSignals.saveState', mode: 0o600 });
    } catch (err) {
      // @silent-fallback-ok — the next pass recounts from the stored offset; logged.
      console.warn(`[EngineGuardSignals] state not saved: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** Count a key; true when this is the first time it is seen (report once). */
  private bump(state: SignalState, key: string): boolean {
    const n = (state.counts[key] ?? 0) + 1;
    state.counts[key] = n;
    return n === 1;
  }

  /** Running count for a key (the map is the readable record of how often a signal recurred). */
  countFor(key: string): number {
    return this.loadState().counts[key] ?? 0;
  }

  private handleLine(state: SignalState, line: string): void {
    let rec: Record<string, unknown>;
    try { rec = JSON.parse(line) as Record<string, unknown>; } catch { /* @silent-fallback-ok — a forged or torn line is skipped */ return; }
    const engine = clean(rec.engine, 16);
    const version = clean(rec.version);
    const reason = typeof rec.reason === 'string' ? rec.reason : '';
    if (reason.startsWith('adapter-error:') || reason.startsWith('deadline:')) {
      const key = `${engine}|${version}|${clean(reason, 80)}`;
      if (this.bump(state, key)) {
        this.report({
          feature: 'engineGuards.adapter',
          primary: 'The pre-tool guards reach a verdict for every shell and outside-operation call',
          fallback: 'The call was blocked (fail closed)',
          reason: `Why: ${engine} ${version}: ${clean(reason, 80)}`,
          impact: 'A blocked tool call the agent may need to retry; repeated, it points at a broken guard on this machine',
        });
      }
      return;
    }
    if (reason === 'not-covered' && typeof rec.tool === 'string') {
      const ev = `${engine}|${version}`;
      const seen = state.unknownNames[ev] ?? [];
      let name = clean(rec.tool);
      if (!seen.includes(name)) {
        if (seen.length >= ENGINE_GUARD_UNKNOWN_NAMES_PER_VERSION) name = '(other)';
        else state.unknownNames[ev] = [...seen, name];
      }
      if (this.bump(state, `${ev}|unknown-tool|${name}`)) {
        this.report({
          feature: 'engineGuards.unknownTool',
          primary: 'Every tool an engine runs is classified for the pre-tool guards',
          fallback: 'The tool ran without either guard, as such a tool does on Claude and Codex',
          reason: `Why: ${engine} ${version} ran a tool not in the adapter's table: ${name}`,
          impact: 'Classify the tool in the per-engine table if it is a shell or outside-operation tool',
        });
      }
    }
  }

  private async doPass(): Promise<void> {
    const state = this.loadState();
    let fh: fs.promises.FileHandle | null = null;
    try {
      let st: fs.Stats;
      try {
        st = await fs.promises.stat(this.logPath);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') { state.readFailures = 0; state.offset = 0; this.saveState(state); return; }
        throw err;
      }
      if (st.size < state.offset) state.offset = 0; // rotated or truncated: read from the start
      fh = await fs.promises.open(this.logPath, 'r');
      let readThisPass = 0;
      let carry = '';
      let pos = state.offset;
      while (pos < st.size && readThisPass < this.passBytes) {
        const want = Math.min(this.chunkBytes, st.size - pos, this.passBytes - readThisPass);
        const buf = Buffer.alloc(want);
        const { bytesRead } = await fh.read(buf, 0, want, pos);
        if (bytesRead <= 0) break;
        pos += bytesRead;
        readThisPass += bytesRead;
        const text = carry + buf.subarray(0, bytesRead).toString('utf8');
        const lastNl = text.lastIndexOf('\n');
        if (lastNl >= 0) {
          for (const line of text.slice(0, lastNl).split('\n')) if (line.trim()) this.handleLine(state, line);
          carry = text.slice(lastNl + 1);
          state.offset = pos - Buffer.byteLength(carry, 'utf8');
        } else {
          carry = text;
        }
        await new Promise<void>((r) => setImmediate(r));
      }
      await fh.close();
      fh = null;
      state.readFailures = 0;
      if (st.size >= this.rotateBytes) {
        try {
          // Rename first, then measure the rotated generation: anything appended up to the
          // rename went with it and is counted; anything after lands in the new file.
          fs.renameSync(this.logPath, `${this.logPath}.1`); // two generations: current + .1
          let rotatedSize = st.size;
          try { rotatedSize = fs.statSync(`${this.logPath}.1`).size; } catch { /* @silent-fallback-ok — the earlier size stands */ }
          const unread = Math.max(0, rotatedSize - state.offset);
          state.offset = 0;
          if (unread > 0 && this.bump(state, 'log-overflow')) {
            this.report({
              feature: 'engineGuards.logOverflow',
              primary: 'Every pre-tool adapter log line is read',
              fallback: 'A rotation dropped lines that were not read',
              reason: `Why: ${unread} bytes of the adapter log were rotated away unread`,
              impact: 'Some adapter errors or unknown tools may not have been signalled',
            });
          }
        } catch (err) {
          // @silent-fallback-ok — rotation is retried at the next pass; logged.
          console.warn(`[EngineGuardSignals] rotation failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      this.saveState(state);
    } catch (err) {
      if (fh) { try { await fh.close(); } catch { /* @silent-fallback-ok — closing after a failed read */ } }
      state.readFailures += 1;
      if (state.readFailures === ENGINE_GUARD_READ_FAILURES_BEFORE_UNKNOWN) {
        this.report({
          feature: 'engineGuards.logUnreadable',
          primary: 'Read the pre-tool adapter log',
          fallback: 'Adapter errors and unknown tools are unknown (not "none")',
          reason: `Why: three reads in a row failed: ${err instanceof Error ? err.message : String(err)}`,
          impact: 'Guard failures on this machine would not be signalled until the log can be read',
        });
      }
      this.saveState(state);
    }
  }
}

/** True when any engine with a guard entry is configured for this agent. */
export function engineGuardsConfigured(frameworks: readonly (string | undefined)[], guardEngines: readonly string[]): boolean {
  return frameworks.some((f) => !!f && guardEngines.includes(f));
}
