/**
 * Project Momentum turn-end capture and stall-wake wiring (docs/specs/project-momentum-registry-additions.md §6, §5.3).
 *
 * - The Stop hook event (HookEventReceiver 'Stop') is appended to the durable turn-end queue on this machine,
 *   mapped to the session's conversation (the running session's Telegram topic). Only bound Telegram topics
 *   are captured; app conversations and sessions with no topic are not.
 * - The queue is drained every 30 seconds, after the hook has returned.
 * - Fingerprints of linked sources are read with the same deterministic readers the wait checks use, so any
 *   machine can assess a turn against the replicated freshness record.
 * - Wakes run on the lease holder through the Chief of Staff attempt path, once per wait-check interval.
 *
 * E2E-PAIRING: EXEMPT — this slice adds no HTTP route; the capture and wake wiring is exercised by
 * tests/unit/projectMomentumCaptureRuntime.test.ts. The Tier-3 alive test for Momentum's routes is on the S9 task.
 *
 * Codex sessions report no Stop hook to the server, so their turn ends are not captured here (a gap stated in
 * the spec's As-built block). Their projects are still covered by the stopgap and the Chief of Staff's own
 * checks.
 */
import path from 'node:path';
import { MomentumTurnEndQueue } from '../core/MomentumTurnEndQueue.js';
import { MomentumCaptureService, MomentumWakeService, latestFreshness, type CaptureRecord } from '../core/MomentumCaptureService.js';
import type { MomentumUnionRead } from '../core/ProjectMomentumUnion.js';
import type { SourceReading } from '../core/MomentumWaitCheck.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';

export interface CaptureRuntimeDeps {
  stateDir: string;
  enabled: () => boolean;
  holdsLease: () => boolean;
  union: () => MomentumUnionRead;
  write: (r: CaptureRecord) => { outcome: string };
  /** Subscribe to native Stop hook events; returns an unsubscribe, or null when there is no receiver. */
  subscribeStop: ((cb: (payload: Record<string, unknown>) => void) => void) | null;
  runningSessions: () => Array<{ id?: string; tmuxSession: string; telegramTopicId?: number; framework?: string; startedAt: string }>;
  /** Deterministic readers by evidence type (S3). */
  readers: Partial<Record<string, (ref: string) => Promise<SourceReading>>>;
  scrub: (text: string) => { text: string; error?: unknown; truncated?: unknown };
  checkpointRef: (claudeSessionId: string | null) => Record<string, unknown> | null;
  cosClaim: ((input: { conversationKey: string; action: 'restart-inject'; payload: { text: string } }) => Promise<{ outcome: string; reason?: string; result?: unknown }>) | null;
  isOwnerPaused: (conversationKey: string) => boolean;
  isParked: (conversationKey: string) => boolean;
  nextActionAllowedAt?: (conversationKey: string) => number | null;
  intervalMs: number;
}

function report(what: string, reason: string, impact: string): void {
  try { DegradationReporter.getInstance().report({ feature: 'ProjectMomentum.capture', primary: 'Turn-end capture and stall wakes', fallback: what, reason: reason.slice(0, 300), impact }); } catch { /* @silent-fallback-ok: reporting must never break the timer */ }
}

export function buildCaptureRuntime(d: CaptureRuntimeDeps): { capture: MomentumCaptureService; wake: MomentumWakeService; queue: MomentumTurnEndQueue; freshAt: (key: string) => number | null; stop: () => void } {
  const queue = new MomentumTurnEndQueue(path.join(d.stateDir, 'project-momentum', 'turn-ends'));
  if (d.subscribeStop) {
    d.subscribeStop((payload) => {
      try {
        if (!d.enabled()) return;
        const tmux = typeof payload.instar_session === 'string' ? payload.instar_session : null;
        if (!tmux) return;
        const sid = typeof payload.instar_session_id === 'string' ? payload.instar_session_id : '';
        const s = d.runningSessions().find((x) => x.tmuxSession === tmux);
        // The event must come from the name's CURRENT incarnation (a delayed event from an earlier session reusing the name is dropped).
        if (!s || !sid || s.id !== sid || typeof s.telegramTopicId !== 'number' || s.telegramTopicId <= 0) return;
        queue.append({
          conversationKey: `telegram:${s.telegramTopicId}`, tmuxSession: tmux, framework: s.framework ?? 'unknown', at: Date.now(),
          lastMessage: typeof payload.last_assistant_message === 'string' ? payload.last_assistant_message : null,
          claudeSessionId: typeof payload.session_id === 'string' ? payload.session_id : null,
        });
      } catch { /* @silent-fallback-ok: a missed turn end is picked up by the next one or the stopgap; the hook path must never throw */ }
    });
  }
  const capture = new MomentumCaptureService({
    enabled: d.enabled,
    readUnion: d.union,
    write: d.write,
    readFingerprints: async (ids) => {
      const out = new Map<string, string | null>();
      for (const id of ids.slice(0, 100)) {
        const i = id.indexOf(':');
        const reader = i > 0 ? d.readers[id.slice(0, i)] : undefined;
        if (!reader) { out.set(id, null); continue; }
        try { const r = await reader(id.slice(i + 1)); out.set(id, r.ok ? r.fingerprint : null); } catch { out.set(id, null); }
      }
      return out;
    },
    scrub: d.scrub,
    checkpointRef: d.checkpointRef,
    onSkipped: (e, n) => report('turn-end skipped', `a turn end for ${e.conversationKey} could not be recorded after ${n} tries`, 'This project is assessed at its next turn end or re-assessment instead.'),
    intervalMs: d.intervalMs,
  }, queue);
  const wake = new MomentumWakeService({
    enabled: d.enabled,
    holdsLease: d.holdsLease,
    readUnion: d.union,
    write: d.write,
    claim: d.cosClaim ?? (async () => ({ outcome: 'disabled', reason: 'chief-of-staff-unavailable' })),
    isOwnerPaused: d.isOwnerPaused,
    isParked: d.isParked,
    reassess: (k) => capture.reassess(k),
    nextActionAllowedAt: d.nextActionAllowedAt,
    intervalMs: d.intervalMs,
  });
  const drainTimer = setInterval(() => { capture.drain().catch((err) => report('drain failed', String((err as Error)?.message ?? err), 'Turn ends wait in the queue for the next drain.')); }, 30_000);
  drainTimer.unref?.();
  // The lease holder's due-assessment pass (§6): projects whose next assessment is due get re-assessed, then the wakes run.
  const wakeTimer = setInterval(() => {
    void (async () => {
      if (d.enabled() && d.holdsLease()) for (const k of capture.dueKeys().slice(0, 50)) await capture.reassess(k);
      await wake.tick();
    })().catch((err) => report('wake pass failed', String((err as Error)?.message ?? err), 'Stall wakes resume at the next pass.'));
  }, d.intervalMs);
  wakeTimer.unref?.();
  const freshAt = (key: string): number | null => {
    if (!d.enabled()) return null; // with Momentum off, its records never loosen the Chief of Staff gate
    const r = d.union();
    if (!r.complete) return null;
    const f = latestFreshness(r.entries, key);
    return typeof f?.at === 'number' ? f.at : null;
  };
  return { capture, wake, queue, freshAt, stop: () => { clearInterval(drainTimer); clearInterval(wakeTimer); } };
}
