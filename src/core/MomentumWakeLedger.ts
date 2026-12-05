/**
 * Project Momentum receiver-side wake dedupe (docs/specs/project-momentum-registry-additions.md §5.3 "Exactly one
 * wake"). Machine-local on the machine that delivers the wake into the session: a wake carries
 * `[momentum-episode <key>]` and, from Momentum, `[momentum-wake <id>]`. A wake is dropped when its wake id was
 * already delivered, or when another wake for the same episode was delivered in the last few minutes (the stopgap
 * and Momentum racing on one stall). A wake is recorded only once it is DELIVERED: a refused or deferred claim is
 * retried under the same id and must still get through.
 */
import fs from 'node:fs';
import path from 'node:path';

export const EPISODE_WINDOW_MS = 5 * 60_000;
const KEEP_MS = 7 * 24 * 3_600_000;
const MAX_LINES = 5_000;

export function wakeMarkers(text: string): { episodeKey: string | null; wakeId: string | null } {
  const ep = /\[momentum-episode ([^\]\s]{1,200})\]/.exec(text);
  const w = /\[momentum-wake ([0-9a-f]{8,64})\]/.exec(text);
  return { episodeKey: ep ? ep[1] : null, wakeId: w ? w[1] : null };
}

interface Row { at: number; episodeKey: string | null; wakeId: string | null }

export class MomentumWakeLedger {
  private readonly file: string;
  constructor(stateDir: string, private readonly now: () => number = Date.now) {
    const dir = path.join(stateDir, 'project-momentum');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.file = path.join(dir, 'delivered-wakes.jsonl');
  }

  private rows(): Row[] {
    let text = '';
    try { text = fs.readFileSync(this.file, 'utf8'); } catch { return []; } // @silent-fallback-ok: no ledger yet means nothing delivered
    const out: Row[] = [];
    for (const line of text.split('\n')) { if (!line) continue; try { out.push(JSON.parse(line) as Row); } catch { /* @silent-fallback-ok: a corrupt line is skipped */ } }
    return out;
  }

  /** Should this wake be dropped? Text with no Momentum markers is never dropped. */
  check(text: string): { drop: boolean; why: 'duplicate-wake' | 'episode-recently-woken' | null } {
    const m = wakeMarkers(text);
    if (!m.episodeKey && !m.wakeId) return { drop: false, why: null };
    const now = this.now();
    for (const r of this.rows()) {
      if (m.wakeId && r.wakeId === m.wakeId) return { drop: true, why: 'duplicate-wake' };
      if (m.episodeKey && r.episodeKey === m.episodeKey && now - r.at < EPISODE_WINDOW_MS) return { drop: true, why: 'episode-recently-woken' };
    }
    return { drop: false, why: null };
  }

  /** Record a delivered wake. Never throws (a lost record only weakens the dedupe, never blocks a wake). */
  recordDelivered(text: string): void {
    const m = wakeMarkers(text);
    if (!m.episodeKey && !m.wakeId) return;
    try {
      const now = this.now();
      fs.appendFileSync(this.file, JSON.stringify({ at: now, episodeKey: m.episodeKey, wakeId: m.wakeId }) + '\n', { mode: 0o600 });
      const rows = this.rows();
      if (rows.length > MAX_LINES) {
        const keep = rows.filter((r) => now - r.at < KEEP_MS).slice(-MAX_LINES);
        const tmp = `${this.file}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, keep.map((r) => JSON.stringify(r)).join('\n') + '\n', { mode: 0o600 });
        fs.renameSync(tmp, this.file);
      }
    } catch { /* @silent-fallback-ok: see above */ }
  }
}

/** Is this injected text a Project Momentum wake (it carries `[momentum-wake <id>]`, the same form `wakeMarkers` reads)? */
export function isMomentumWake(text: string): boolean { return /\[momentum-wake [0-9a-f]{8,64}\]/.test(text); }

/**
 * §5.3 receiving-side check: a Momentum wake for a session whose new turn has already started is dropped (its
 * check-back settles it as turn-started). Only a definite `working` drops; idle or indeterminate delivers.
 */
export function dropForRunningTurn(workState: 'working' | 'idle' | 'indeterminate'): boolean { return workState === 'working'; }

/**
 * The Chief of Staff inject executor's Momentum gate, run before a text is injected into a session (§5.3):
 * a wake id already delivered, or a second wake for the same stop episode within minutes, is dropped; a Momentum
 * wake for a session definitely mid-turn is dropped; otherwise the text is injected and recorded as delivered.
 * A drop still counts as delivered for the caller (the session has, or is about to finish, a turn).
 */
export async function gateInject(o: {
  text: string;
  ledger: Pick<MomentumWakeLedger, 'check' | 'recordDelivered'>;
  workState: () => Promise<'working' | 'idle' | 'indeterminate'>;
  beforeInject?: () => boolean;
  inject: () => void;
}): Promise<{ delivered: boolean; dropped: string | null }> {
  const dup = o.ledger.check(o.text);
  if (dup.drop) return { delivered: false, dropped: dup.why ?? 'duplicate' };
  if (isMomentumWake(o.text)) {
    let ws: 'working' | 'idle' | 'indeterminate' = 'indeterminate';
    try { ws = await o.workState(); } catch { ws = 'indeterminate'; } // @silent-fallback-ok: unknown state delivers, the pre-existing behaviour
    if (dropForRunningTurn(ws)) return { delivered: false, dropped: 'turn-running' };
  }
  if (o.beforeInject && !o.beforeInject()) return { delivered: false, dropped: 'momentum-observation-changed' };
  o.inject();
  o.ledger.recordDelivered(o.text);
  return { delivered: true, dropped: null };
}
