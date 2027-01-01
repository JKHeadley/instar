import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from '../core/frameworkFacts.js';
import type { RouteContext } from './routes.js';

export type Working = { working?: { v: 1; freshForMs: number } };
type Context = Pick<RouteContext, 'state' | 'sessionManager' | 'hookEventReceiver'>;

// Always the same number. A remaining time would change the answer's tag at every look,
// and a phone would load the whole page again while the agent works.
const WORKING: Working = { working: { v: 1, freshForMs: 10_000 } };

export function workingField(value: unknown): Working {
  const w = value as Working['working'];
  return w?.v === 1 && Number.isInteger(w.freshForMs) && w.freshForMs > 0 && w.freshForMs <= 10_000
    ? { working: { v: 1, freshForMs: w.freshForMs } } : {};
}

// Only an open chat can request this fallback. Share an in-flight read across tabs.
type Sample = { at: number; answer: Promise<boolean> };
const samples = new WeakMap<Context['sessionManager'], Map<string, Sample>>();

export async function chatWorking(ctx: Context, binding: () => string | null | undefined): Promise<Working> {
  try {
    const name = binding();
    const s = name && ctx.state.findSessionByTmux?.(name);
    if (!name || !s || !s.id || s.status !== 'running' || s.endedAt || s.openQuestion || s.jobSlug ||
        (s.framework !== CLAUDE_CODE_FRAMEWORK && s.framework !== CODEX_CLI_FRAMEWORK)) return {};
    const turn = () => ctx.hookEventReceiver?.latestTurn?.(s.id);
    const edge = turn();
    const age = edge ? Date.now() - edge.at : Infinity;
    if (edge && age >= 0 && age < 10_000) {
      return edge.active ? WORKING : {};
    }
    const manager = ctx.sessionManager;
    const cache = samples.get(manager) ?? new Map<string, Sample>();
    samples.set(manager, cache);
    const at = performance.now();
    for (const [id, item] of cache) if (at - item.at >= 5000) cache.delete(id);
    let sample = cache.get(s.id);
    if (!sample) {
      const answer = manager.checkSessionWorkState(name, { turnOnly: true }).then(state => state === 'working');
      cache.set(s.id, sample = { at, answer });
    }
    const active = await sample.answer;
    const current = ctx.state.findSessionByTmux(name);
    if (!active || binding() !== name || !current || current.id !== s.id || current.status !== 'running' ||
        current.endedAt || current.openQuestion || turn() !== edge) return {};
    return WORKING;
  } catch {
    // @silent-fallback-ok — unknown activity must leave the authorized history readable.
    return {};
  }
}
