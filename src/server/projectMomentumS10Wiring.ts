/**
 * Project Momentum S10: the server handles the S10 runtime reads the session layer through
 * (docs/specs/project-momentum-s10-continuation.md §2, §4.1, §5, §6). Kept here so server.ts main() carries one call and
 * no condition for it. Building the handles has no side effect: each is a closure that runs only when the S10 runtime
 * (built only while `projectMomentum.enabled` is on) calls it, and the runtime acts only while the S10 gate is open.
 */
import os from 'node:os';
import path from 'node:path';
import type { S10RuntimeDeps } from './projectMomentumS10Runtime.js';

type Handles = NonNullable<import('./projectMomentumRuntime.js').ProjectMomentumRuntimeDeps['s10Server']>;

export interface S10ServerInputs {
  sessionManager: {
    listRunningSessions(): Array<{ tmuxSession: string; claudeSessionId?: string; subscriptionAccountId?: string; cwd?: string }>;
    captureCodexComposerFrame(tmux: string): import('../core/CodexComposerAdapter.js').CodexComposerFrame | null;
    captureOutput(tmux: string, lines?: number): string | null;
    captureOutputAnsi?(tmux: string, lines?: number): string | null;
    sendKey(tmux: string, key: string): boolean;
    submitMomentumWake(tmux: string, topicId: number, text: string, recheck?: () => boolean): Promise<boolean>;
  };
  telegram?: { getOwnerUserId?(): number | null } | null;
  subscriptionPool?: { get(id: string): { configHome?: string } | null | undefined } | null;
  subagentTracker?: { getActiveSubagents(sessionId: string): Array<{ agentId: string; startedAt: string }> } | null;
  messageRouter?: { send(from: { agent: string; session: string; machine: string }, to: { agent: string; session: string; machine: string }, type: 'handoff', priority: 'high', subject: string, body: string): Promise<unknown> } | null;
  stuckInputSentinel?: { escalationFinished?(tmux: string): boolean } | null;
  projectName: string;
  selfMachineId: string;
  projectDir?: string;
  sessionRefresh: () => { refreshSession(o: { sessionName: string; reason: string }): Promise<{ ok: boolean }> } | null;
  inboundQueue: () => { enqueueLive(msg: { sessionKey: string; messageId: string; payload: string }, reason: string): { result: string } } | null;
  ownerOf: (key: string) => string | null;
  /** Duplicate-session stand-down (StandDownRegistry): an enforcing entry for the session refuses every inject. */
  standDownRegistry?: () => { getBySession(name: string): unknown; isEnforcing(entry: never): boolean } | null;
  leaseHolder: () => string | null;
  meshSend: (machineId: string, command: Record<string, unknown>) => Promise<unknown>;
}

/** The account config home a Claude session writes its transcript under (the default home when it has no account). */
function configHomeFor(i: S10ServerInputs, accountId: string | undefined): string {
  const fromPool = accountId ? i.subscriptionPool?.get(accountId)?.configHome : undefined;
  return fromPool || process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
}

export function buildS10ServerHandles(i: S10ServerInputs): Handles {
  const sm = i.sessionManager;
  const handles: Partial<S10RuntimeDeps> = {
    claudeRecord: (tmux) => {
      const s = sm.listRunningSessions().find((x) => x.tmuxSession === tmux);
      if (!s) return null;
      return { claudeSessionId: s.claudeSessionId ?? null, configHome: configHomeFor(i, s.subscriptionAccountId), cwd: s.cwd ?? i.projectDir ?? null };
    },
    captureCodexFrame: (tmux) => sm.captureCodexComposerFrame(tmux),
    capturePane: (tmux) => sm.captureOutput(tmux, 40),
    capturePaneAnsi: (tmux) => (sm.captureOutputAnsi ? sm.captureOutputAnsi(tmux, 40) : null),
    sendKey: (tmux, key) => sm.sendKey(tmux, key),
    typeInto: (tmux, topicId, text, recheck) => sm.submitMomentumWake(tmux, topicId, text, recheck),
    respawn: async (tmux) => {
      const sr = i.sessionRefresh();
      if (!sr) return { ok: false };
      const r = await sr.refreshSession({ sessionName: tmux, reason: 'project-momentum-delivery-repair' });
      return { ok: r.ok === true };
    },
    requeue: () => {
      const q = i.inboundQueue();
      if (!q) return null;
      return (topicId, messageId, payload) => {
        const r = q.enqueueLive({ sessionKey: topicId, messageId, payload }, 'project-momentum-respawn-requeue');
        return r.result === 'queued' || r.result === 'already-queued';
      };
    },
    escalationFinished: (tmux) => i.stuckInputSentinel?.escalationFinished?.(tmux) === true,
    ownerUserId: () => i.telegram?.getOwnerUserId?.() ?? null,
    ownerOf: i.ownerOf,
    // Internal P1: this machine's fencing epoch is stale once the conversation's ownership names another machine.
    fencingStale: (key) => { const o = i.ownerOf(key); return o !== null && o !== i.selfMachineId; },
    standDown: (tmux) => { const r = i.standDownRegistry?.() ?? null; if (!r) return false; const e = r.getBySession(tmux); return !!e && r.isEnforcing(e as never); },
    leaseHolder: i.leaseHolder,
    meshSend: i.meshSend,
    routerSend: i.messageRouter ? async (toSession, toMachine, subject, body) => {
      const r = await i.messageRouter!.send({ agent: i.projectName, session: 'echo-project-alignment', machine: 'local' }, { agent: i.projectName, session: toSession, machine: toMachine }, 'handoff', 'high', subject, body) as { phase?: string } | null;
      return !!r && r.phase !== 'failed';
    } : undefined,
    liveSubagents: (claudeSessionId) => (i.subagentTracker?.getActiveSubagents(claudeSessionId) ?? []).map((r) => ({ agentId: r.agentId, startedAt: Date.parse(r.startedAt) })).filter((r) => Number.isFinite(r.startedAt)),
  };
  return handles as Handles;
}
