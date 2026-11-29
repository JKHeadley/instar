import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach } from 'vitest';
import { runRecreate, RUN_FILE, type RecreateRunDeps } from '../../src/server/GraphOwnerRecreateRun.js';
import type { GraphDefaultOwnerAdmission } from '../../src/server/ConversationGraphDefault.js';
import type { RecreateManifest } from '../../src/core/GraphOwnerRecreateManifest.js';
import { HASH, manifest as baseManifest, setup } from './helpers/recreateApprovalFixture.js';

const CHAT = '-1003742343280';
const entry = { oldGroupId: 'g1', title: 'Group 1', conversation: { platform: 'telegram' as const, chatId: CHAT, topicId: 101, name: 'Topic 101' } };
const manifest: RecreateManifest = { ...baseManifest, entries: [entry] };
const planBytes = Buffer.from(JSON.stringify(manifest.entries));

function fakeChanges() {
  const kinds = new Map<string, string>(), submitted: string[] = [];
  let heads: string[] = [], seq = 0;
  const changes = {
    recreateObserved: () => true,
    recreatePlacementHeads: () => heads,
    recreateRefreshReadiness: async () => true,
    async submitForRecreateRun(a: { requestId: string; change: { kind: string }; recreateApprovalId: string }) { kinds.set(a.requestId, a.change.kind); submitted.push(`${a.change.kind}:${a.recreateApprovalId}`); },
    async recreateStepStatus(_p: string, requestId: string) {
      const kind = kinds.get(requestId);
      if (kind === 'create-effort') return { state: 'committed' as const, createdEffortId: 'effort-1' };
      if (kind === 'set-primary-placement') { const ev = `place-${++seq}`; heads = [ev]; return { state: 'committed' as const, placementEventId: ev }; }
      return { state: 'committed' as const };
    },
  };
  return { changes, submitted };
}

describe('graph-owner-groups-recreate run orchestrator', () => {
  let stateDir: string;
  beforeEach(() => { stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recreate-run-')); });

  function deps(over: Partial<RecreateRunDeps> & { installOnGenesis?: boolean } = {}) {
    let installed: { publicationHash: string; runId: string | null } | null = null;
    const genesis: GraphDefaultOwnerAdmission[] = [];
    const fc = fakeChanges();
    const d: RecreateRunDeps = {
      ...setup(), stateDir, agentId: manifest.agentId, prepPhase: () => 'configured', membersReady: async () => ({ ok: true }), machineId: manifest.creatorMachineId, holdsLease: () => true, changes: fc.changes as never,
      async ensureOwner(owner) { genesis.push(owner); if (over.installOnGenesis !== false) installed = { publicationHash: 'pub-1', runId: owner.recreateApproval?.runId ?? null }; },
      installedPublication: () => installed, sleep: async () => {}, ...over,
    };
    return { d, genesis, fc, setInstalled: (v: typeof installed) => { installed = v; } };
  }

  it('starts the fresh group under the approval, re-creates the group, and closes', async () => {
    const t = deps();
    const report = await runRecreate(manifest, HASH, planBytes, t.d);
    expect(report).toMatchObject({ recreated: 1, skipped: [] });
    expect(t.genesis).toHaveLength(1);
    expect(t.genesis[0]).toMatchObject({ principalKey: `owner:${manifest.agentId}`, authenticationMethod: 'owner-device', recreateApproval: { manifestHash: HASH, verified: true, runId: report.runId } });
    // every change carries the stored approval's id
    expect(t.fc.submitted).toEqual(['create-effort:c1', 'set-effort-title:c1', 'set-primary-placement:c1', 'set-front-door:c1']);
    const run = JSON.parse(fs.readFileSync(path.join(stateDir, RUN_FILE), 'utf8'));
    expect(run).toMatchObject({ state: 'closed', publicationHash: 'pub-1', manifestHash: HASH });
    expect(Object.keys(run.committed)).toHaveLength(4);
  });

  it('a resume adopts its own publication without a second genesis, and never re-submits committed steps', async () => {
    const t = deps();
    const first = await runRecreate(manifest, HASH, planBytes, t.d);
    const run = JSON.parse(fs.readFileSync(path.join(stateDir, RUN_FILE), 'utf8'));
    fs.writeFileSync(path.join(stateDir, RUN_FILE), JSON.stringify({ ...run, state: 'replaying' }));
    t.fc.submitted.length = 0;
    const again = await runRecreate(manifest, HASH, planBytes, t.d);
    expect(again.runId).toBe(first.runId);
    expect(t.genesis).toHaveLength(1);
    expect(t.fc.submitted).toEqual([]);
  });

  it.each([
    ['another machine than the creator', { machineId: 'm_' + 'd'.repeat(32) }, 'graph-owner-recreate-not-creator'],
    ['a lost lease', { holdsLease: () => false }, 'graph-owner-recreate-lease-lost'],
  ])('refuses on %s, before any genesis', async (_l, over, reason) => {
    const t = deps(over as Partial<RecreateRunDeps>);
    await expect(runRecreate(manifest, HASH, planBytes, t.d)).rejects.toThrow(reason);
    expect(t.genesis).toHaveLength(0);
  });

  it('refuses a manifest for another agent, before any genesis', async () => {
    const t = deps({ agentId: 'other-agent' });
    await expect(runRecreate(manifest, HASH, planBytes, t.d)).rejects.toThrow('graph-owner-recreate-other-agent');
    expect(t.genesis).toHaveLength(0);
  });

  it('refuses unless this machine\'s preparation is configured (never after an undo), before any genesis', async () => {
    for (const phase of [null, 'set-aside', 'undone']) {
      const t = deps({ prepPhase: () => phase });
      await expect(runRecreate(manifest, HASH, planBytes, t.d)).rejects.toThrow('graph-owner-recreate-prep-not-configured');
      expect(t.genesis).toHaveLength(0);
    }
  });

  it('never starts the fresh group while any member is not ready (configured + forward + not undone)', async () => {
    const t = deps({ membersReady: async () => ({ ok: false, reason: 'graph-owner-recreate-member-not-forward:m_x' }) });
    await expect(runRecreate(manifest, HASH, planBytes, t.d)).rejects.toThrow('graph-owner-recreate-member-not-forward:m_x');
    expect(t.genesis).toHaveLength(0);
  });

  it('refuses plan bytes that do not hash to the signed plan', async () => {
    const t = deps();
    await expect(runRecreate(manifest, HASH, Buffer.from(JSON.stringify([{ ...entry, title: 'Changed' }])), t.d)).rejects.toThrow('graph-owner-recreate-plan-hash-mismatch');
    expect(t.genesis).toHaveLength(0);
  });

  it('refuses to adopt a publication another run (or no run) created', async () => {
    const t = deps();
    t.setInstalled({ publicationHash: 'pub-x', runId: null });
    await expect(runRecreate(manifest, HASH, planBytes, t.d)).rejects.toThrow('graph-owner-recreate-foreign-publication');
    expect(t.genesis).toHaveLength(0);
  });

  it('stops when genesis did not install this run\'s publication', async () => {
    const t = deps({ installOnGenesis: false });
    await expect(runRecreate(manifest, HASH, planBytes, t.d)).rejects.toThrow('graph-owner-recreate-genesis-unconfirmed');
  });

  it('refuses while another manifest\'s run is recorded', async () => {
    fs.mkdirSync(path.dirname(path.join(stateDir, RUN_FILE)), { recursive: true });
    fs.writeFileSync(path.join(stateDir, RUN_FILE), JSON.stringify({ v: 1, runId: 'recreate-old', manifestHash: 'f'.repeat(64), state: 'replaying', committed: {} }));
    await expect(runRecreate(manifest, HASH, planBytes, deps().d)).rejects.toThrow('graph-owner-recreate-other-run-present');
  });

  it('refuses a group change once the publication changed under the run', async () => {
    const t = deps();
    const origSubmit = t.fc.changes.submitForRecreateRun;
    let calls = 0;
    t.fc.changes.submitForRecreateRun = async (a) => { if (++calls === 1) t.setInstalled({ publicationHash: 'pub-2', runId: 'someone-else' }); return origSubmit(a); };
    const report = await runRecreate(manifest, HASH, planBytes, t.d);
    expect(report.skipped).toEqual([expect.objectContaining({ oldGroupId: 'g1', reason: 'graph-owner-recreate-publication-changed', transient: false })]);
  });
});
