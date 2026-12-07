import { expect, it, vi } from 'vitest';
import { codexFollowupFixture } from '../helpers/codexFollowupFixture.js';
import { CODEX_NEVER_STARTED_GRACE_MS, wireCodexNeverStartedRestart } from '../../src/core/codexNeverStartedPolicy.js';

// CMT-2795 end to end through the production pieces: a real SessionManager over a
// real state dir and SQLite ledger refuses an agent message to a never-started
// Codex session, the production wiring asks the refresher to restart it, and once
// the restarted session reports a conversation id the next message is typed.
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  const { withCodexFollowupTerminal } = await import('../helpers/codexFollowupTerminal.js');
  return withCodexFollowupTerminal(actual);
});

it('a refused message to a never-started session restarts it, and the next message reaches it', async () => {
  const f = codexFollowupFixture();
  try {
    const session = { ...f.session, claudeSessionId: undefined, startedAt: new Date(Date.now() - CODEX_NEVER_STARTED_GRACE_MS - 60_000).toISOString() };
    f.project.state.saveSession(session);
    const { manager, paste } = f.boot();
    const refreshSession = vi.fn(async ({ sessionName }: { sessionName: string }) => {
      // The refresh starts a new session under the same name, and its hook reports a conversation id.
      f.project.state.saveSession({ ...session, status: 'completed' as const });
      f.project.state.saveSession({ ...session, id: 'restarted-id', startedAt: new Date().toISOString() });
      manager.setClaudeSessionId('restarted-id', 'native-rollout');
      return { ok: true as const, newSessionName: sessionName };
    });
    wireCodexNeverStartedRestart(manager, () => ({ refreshSession }), { log: () => {}, warn: () => {} });

    expect(manager.sendInput('pooled-session', 'agent message before the restart')).toBe(false);
    await new Promise((r) => setImmediate(r));
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(refreshSession.mock.calls[0][0].sessionName).toBe('pooled-session');

    expect(manager.sendInput('pooled-session', 'agent message after the restart')).toBe(true);
    expect(paste).toHaveBeenCalledTimes(1);
    expect(paste.mock.calls[0][1]).toContain('agent message after the restart');
  } finally {
    vi.restoreAllMocks();
    f.cleanup();
  }
});
