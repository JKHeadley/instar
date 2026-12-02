/**
 * The switched-off set step (docs/specs/fix-classification.md §4).
 *
 * Local Verify measures `maturationUniverse()` on two trees: current main (its own extracted
 * tree with its own install, never the PR's) and the run worktree (the PR merged onto that main).
 * The difference is recorded as `switchedOff: { added, left, status }`. Any failure is
 * `unmeasurable`; this module never throws, and never changes the run's outcome.
 *
 * The step's I/O is injected so it can be tested without installs; orchestrator.ts supplies the
 * real seams (git archive from the bare clone, npm ci, vite-node with a 60-second deadline).
 */

import { describeFailureSafely } from '../core/safeErrorDetail.js';

export interface SwitchedOff {
  status: 'measured' | 'unmeasurable';
  added: string[];
  left: string[];
  /** Why it is unmeasurable, for the run log (never shown as a decision). */
  reason?: string;
}

export type EvalResult = { ok: true; keys: string[] } | { ok: false; reason: string; retryable: boolean };

export interface SwitchedOffDeps {
  /** Evaluate maturationUniverse() in the run worktree with the run's install. */
  evaluateHead(): Promise<EvalResult>;
  /** Extract main's tree into a registered temp dir, install it from main's own lockfile, evaluate it. */
  evaluateMain(): Promise<EvalResult>;
  /** Main's result, cached per main SHA and verifier version, only on success. */
  cache: { get(): string[] | null; set(keys: string[]): void };
  log?(event: Record<string, unknown>): void;
}

/** One evaluation, re-measured once on a timeout or loader failure (§4). */
async function withOneRetry(fn: () => Promise<EvalResult>, side: string, log?: SwitchedOffDeps['log']): Promise<EvalResult> {
  let r: EvalResult;
  try { r = await fn(); } catch (e) { r = { ok: false, reason: `threw: ${describeFailureSafely(e)}`.slice(0, 200), retryable: true }; }
  if (r.ok || !r.retryable) return r;
  log?.({ event: 'switched-off-remeasure', side, reason: r.reason });
  try { return await fn(); } catch (e) { return { ok: false, reason: `threw: ${describeFailureSafely(e)}`.slice(0, 200), retryable: false }; }
}

/** The keys a maturationUniverse() evaluation printed: one JSON array of strings on the last line. */
export function parseUniverseOutput(stdout: string): string[] | null {
  const lines = String(stdout ?? '').trim().split('\n');
  const last = lines[lines.length - 1] ?? '';
  try {
    const v = JSON.parse(last);
    if (!Array.isArray(v) || !v.every((k) => typeof k === 'string')) return null;
    return [...new Set(v)].sort();
  } catch { /* @silent-fallback-ok: unparseable output is an unmeasurable set, the safe direction */
    return null;
  }
}

export function diffSets(main: string[], head: string[]): { added: string[]; left: string[] } {
  const m = new Set(main);
  const h = new Set(head);
  return { added: head.filter((k) => !m.has(k)).sort(), left: main.filter((k) => !h.has(k)).sort() };
}

/** §4: measure the switched-off set for this run. Never throws. */
export async function measureSwitchedOff(deps: SwitchedOffDeps): Promise<SwitchedOff> {
  const unmeasurable = (reason: string): SwitchedOff => ({ status: 'unmeasurable', added: [], left: [], reason });
  try {
    const head = await withOneRetry(() => deps.evaluateHead(), 'head', deps.log);
    if (!head.ok) return unmeasurable(`head: ${head.reason}`);
    let mainKeys = deps.cache.get();
    if (!mainKeys) {
      const main = await withOneRetry(() => deps.evaluateMain(), 'main', deps.log);
      if (!main.ok) return unmeasurable(`main: ${main.reason}`);
      mainKeys = main.keys;
      try { deps.cache.set(mainKeys); } catch { /* @silent-fallback-ok: a cache write failure only costs a re-evaluation */ }
    }
    return { status: 'measured', ...diffSets(mainKeys, head.keys) };
  } catch (e) {
    return unmeasurable(`step failed: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200));
  }
}

/** The script vite-node runs in a tree: print the universe's paths as one JSON line. */
export function universeScript(treeDir: string): string {
  const mod = JSON.stringify(`${treeDir.replace(/\/+$/, '')}/src/monitoring/maturationUniverse.ts`);
  return `import { maturationUniverse } from ${mod};\nprocess.stdout.write('\\n' + JSON.stringify(maturationUniverse().map((m) => m.path)) + '\\n');\n`;
}
