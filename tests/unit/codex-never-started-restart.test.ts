import { afterEach, expect, it, vi } from 'vitest';
import { codexFollowupFixture } from '../helpers/codexFollowupFixture.js';
import { CODEX_NEVER_STARTED_GRACE_MS, CODEX_NEVER_STARTED_REFLAG_MS } from '../../src/core/SessionManager.js';
import type { PendingInjectStore } from '../../src/core/PendingInjectStore.js';

// A Codex session whose first message was never submitted has no rollout id and
// refuses every later message (seen live 5 Dec 2026). SessionManager flags it
// once so the server can restart it; agent-message delivery cannot.
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  const { withCodexFollowupTerminal } = await import('../helpers/codexFollowupTerminal.js');
  return withCodexFollowupTerminal(actual);
});

let fixture: ReturnType<typeof codexFollowupFixture> | undefined;
afterEach(() => { vi.restoreAllMocks(); fixture?.cleanup(); fixture = undefined; });

function neverStarted(ageMs: number) {
  fixture = codexFollowupFixture();
  const session = { ...fixture.session, claudeSessionId: undefined, startedAt: new Date(Date.now() - ageMs).toISOString() };
  fixture.project.state.saveSession(session);
  const booted = fixture.boot();
  const events: Array<{ tmuxSession: string }> = [];
  booted.manager.on('codexIncarnationNeverStarted', (e: { tmuxSession: string }) => events.push(e));
  return { ...booted, session, events };
}

it('flags a never-started Codex session once when a message is refused', () => {
  const { manager, paste, events } = neverStarted(CODEX_NEVER_STARTED_GRACE_MS + 60_000);
  expect(manager.injectTelegramMessage('pooled-session', 42, 'Are you there?', 'Fixture', 'Owner', 123, 1)).toBe(false);
  expect(paste).not.toHaveBeenCalled();
  expect(events).toEqual([expect.objectContaining({ tmuxSession: 'pooled-session' })]);
  // A second refusal of the same incarnation does not ask for a second restart.
  expect(manager.injectTelegramMessage('pooled-session', 42, 'Still there?', 'Fixture', 'Owner', 123, 2)).toBe(false);
  expect(events).toHaveLength(1);
});

it('leaves a just-started session alone while its first message may still land', () => {
  const { manager, events } = neverStarted(CODEX_NEVER_STARTED_GRACE_MS - 30_000);
  expect(manager.injectTelegramMessage('pooled-session', 42, 'Are you there?', 'Fixture', 'Owner', 123, 1)).toBe(false);
  expect(events).toEqual([]);
});

it('leaves a session alone while its first message is still pending', () => {
  const { manager, events, session } = neverStarted(CODEX_NEVER_STARTED_GRACE_MS + 60_000);
  const pending = (manager as unknown as { pendingInjects: PendingInjectStore }).pendingInjects;
  pending.record({ tmuxSession: session.tmuxSession, initialMessage: 'bootstrap text' });
  expect(manager.noteCodexNeverStarted(session)).toBe(false);
  expect(events).toEqual([]);
});

it('never flags a session that has a rollout id or is not Codex', () => {
  const { manager, events, session } = neverStarted(CODEX_NEVER_STARTED_GRACE_MS + 60_000);
  expect(manager.noteCodexNeverStarted({ ...session, claudeSessionId: 'native-rollout' })).toBe(false);
  expect(manager.noteCodexNeverStarted({ ...session, framework: 'claude-code' })).toBe(false);
  expect(events).toEqual([]);
});

it('asks again for the same session name only after the re-flag window', () => {
  const { manager, events, session } = neverStarted(CODEX_NEVER_STARTED_GRACE_MS + 60_000);
  const now = Date.now();
  expect(manager.noteCodexNeverStarted(session, now)).toBe(true);
  // The restarted incarnation has a new id but the same name: no restart loop.
  const next = { ...session, id: 'next-incarnation', startedAt: new Date(now - CODEX_NEVER_STARTED_GRACE_MS - 1).toISOString() };
  expect(manager.noteCodexNeverStarted(next, now + 60_000)).toBe(false);
  expect(manager.noteCodexNeverStarted(next, now + CODEX_NEVER_STARTED_REFLAG_MS + 1)).toBe(true);
  expect(events).toHaveLength(2);
});

it('stops after three restarts of a session that never starts, and reports once', async () => {
  const { DegradationReporter } = await import('../../src/monitoring/DegradationReporter.js');
  const report = vi.spyOn(DegradationReporter.getInstance(), 'report');
  const { manager, events, session } = neverStarted(CODEX_NEVER_STARTED_GRACE_MS + 60_000);
  let now = Date.now();
  for (let i = 0; i < 3; i++) {
    expect(manager.noteCodexNeverStarted(session, now)).toBe(true);
    now += CODEX_NEVER_STARTED_REFLAG_MS + 1;
  }
  expect(manager.noteCodexNeverStarted(session, now)).toBe(false);
  expect(manager.noteCodexNeverStarted(session, now + CODEX_NEVER_STARTED_REFLAG_MS + 1)).toBe(false);
  expect(events).toHaveLength(3);
  expect(report.mock.calls.filter(([r]) => (r as { feature: string }).feature === 'SessionManager.codexNeverStarted')).toHaveLength(1);
});
