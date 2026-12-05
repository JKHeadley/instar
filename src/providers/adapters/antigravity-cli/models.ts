/**
 * The agy model snapshot behind Antigravity model pins (round-6 decision D15,
 * pin-time part).
 *
 * agy names its models by id in `agy models` (`<id>\t<label>`, e.g.
 * `gemini-4-neon-high\tGemini 4 Neon (High)`). A topic or job pin is validated
 * against the last snapshot of that list. A pin that is NOT in the snapshot gets
 * ONE fresh `agy models` probe (a model-list call: no inference, no quota) before
 * anything is refused; it is refused only when the fresh list still lacks it, with
 * a plain reason. The spawn-time part (a model withdrawn after it was pinned → the
 * default model + one notice) lives with the launch builders.
 *
 * State: one in-process snapshot, persisted to a machine-local JSON file when the
 * server configures one (`configureAgyModelSnapshot`). Validation reads memory
 * only, so `validateModelId` stays synchronous; the async re-probe runs on the pin
 * WRITE path (TopicProfileWriteSurface.applyWrite) before validation.
 */
import fs from 'node:fs';
import path from 'node:path';

export interface AgyModelSnapshot {
  ids: string[];
  labels: Record<string, string>;
  takenAt: string;
}

export type AgyModelProbe = () => Promise<Array<{ id: string; label: string }>>;

let snapshot: AgyModelSnapshot | null = null;
let snapshotFile: string | null = null;
let probe: AgyModelProbe | null = null;
let inFlight: Promise<AgyModelSnapshot | null> | null = null;

/** Server boot: where the snapshot persists and how to take a fresh one. */
export function configureAgyModelSnapshot(opts: { file?: string | null; probe?: AgyModelProbe | null } | null): void {
  snapshot = null;
  inFlight = null;
  snapshotFile = opts?.file ?? null;
  probe = opts?.probe ?? null;
  if (snapshotFile) {
    try {
      const v = JSON.parse(fs.readFileSync(snapshotFile, 'utf8')) as AgyModelSnapshot;
      if (v && Array.isArray(v.ids) && v.ids.every((x) => typeof x === 'string')) snapshot = v;
    } catch {
      // @silent-fallback-ok — no snapshot yet; the first pin (or boot warm-up) takes one.
    }
  }
}

/** The current snapshot, or null when none was ever taken on this machine. */
export function agyModelSnapshot(): AgyModelSnapshot | null {
  return snapshot;
}

/** Replace the snapshot with a fresh model list (an empty list is ignored: agy printed nothing). */
export function recordAgyModelSnapshot(models: ReadonlyArray<{ id: string; label: string }>, nowMs: number = Date.now()): AgyModelSnapshot | null {
  if (models.length === 0) return snapshot;
  const next: AgyModelSnapshot = {
    ids: [...new Set(models.map((m) => m.id))].sort(),
    labels: Object.fromEntries(models.map((m) => [m.id, m.label])),
    takenAt: new Date(nowMs).toISOString(),
  };
  snapshot = next;
  if (snapshotFile) {
    const prev = process.umask(0o077);
    try {
      fs.mkdirSync(path.dirname(snapshotFile), { recursive: true, mode: 0o700 });
      const tmp = `${snapshotFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 });
      fs.renameSync(tmp, snapshotFile);
    } catch {
      // @silent-fallback-ok — the in-memory snapshot still serves; the next probe rewrites the file.
    } finally {
      process.umask(prev);
    }
  }
  return next;
}

/** Sync membership: true / false against the snapshot, null when there is no snapshot. */
export function agyModelKnown(id: string): boolean | null {
  if (!snapshot) return null;
  return snapshot.ids.includes(id);
}

/** One fresh `agy models` probe (concurrent callers share it). Null when no probe is configured or it failed. */
export async function refreshAgyModelSnapshot(nowMs: () => number = Date.now): Promise<AgyModelSnapshot | null> {
  if (!probe) return null;
  if (!inFlight) {
    const run = probe;
    inFlight = (async () => {
      try {
        const models = await run();
        return models.length > 0 ? recordAgyModelSnapshot(models, nowMs()) : null;
      } catch {
        return null; // @silent-fallback-ok — the caller turns "could not read the list" into a plain refusal
      } finally {
        inFlight = null;
      }
    })();
  }
  return inFlight;
}

export type AgyPinCheck =
  | { ok: true; fromFreshProbe: boolean }
  | { ok: false; reason: string; failure: 'not-in-model-list' | 'model-list-unreadable' };

/**
 * D15: is `id` pinnable for antigravity-cli? In the snapshot → yes. Missing →
 * ONE fresh probe; still missing → refused with a plain reason.
 */
export async function ensureAgyModelPinnable(id: string): Promise<AgyPinCheck> {
  if (agyModelKnown(id) === true) return { ok: true, fromFreshProbe: false };
  const fresh = await refreshAgyModelSnapshot();
  if (fresh && fresh.ids.includes(id)) return { ok: true, fromFreshProbe: true };
  if (!fresh && !snapshot) {
    return {
      ok: false,
      failure: 'model-list-unreadable',
      reason: `I couldn't read Antigravity's model list just now, so I can't confirm '${id.slice(0, 64)}' exists; try again in a minute`,
    };
  }
  const listed = (fresh ?? snapshot)!.ids;
  return {
    ok: false,
    failure: 'not-in-model-list',
    reason: `Antigravity doesn't offer a model called '${id.slice(0, 64)}' right now (it offers ${listed.slice(0, 8).join(', ')}${listed.length > 8 ? ', …' : ''})`,
  };
}

/** A prober that runs `agy models` in the given home (the review home: no MCP servers). */
export function makeAgyModelProbe(bin: string, home: string): AgyModelProbe {
  return async () => {
    // D24: no account-touching invocation of a binary not yet verified.
    const { agyBinaryVerifiedForAccountUse } = await import('./admission.js');
    if (!agyBinaryVerifiedForAccountUse(bin)) return [];
    const { probeAgy } = await import('./policy.js');
    return (await probeAgy(bin, home)).models;
  };
}

/** Test seam. */
export function resetAgyModelSnapshotForTests(): void {
  configureAgyModelSnapshot(null);
}
