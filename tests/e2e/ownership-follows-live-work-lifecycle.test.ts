// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier 3 (E2E "feature is alive") — Ownership Follows Live Work
 * (docs/specs/ownership-follows-live-work.md).
 *
 * This feature adds NO HTTP routes — it is internal ownership-lifecycle wiring
 * gated by the dev-agent dark flag `multiMachine.ownershipFollowsLiveWork`. The
 * "alive vs inert" boundary is therefore proven two ways against PRODUCTION code:
 *
 *  1. FLAG RESOLUTION (alive-on-dev / dark-on-fleet) through the REAL ConfigDefaults
 *     (`applyDefaults` — which must NOT inject the flag) + the REAL resolveDevAgentGate
 *     funnel server.ts uses at every wiring site. A dev config → LIVE; a fleet config
 *     → DARK; an explicit config value always wins.
 *
 *  2. LIFECYCLE REGRESSION (the PR #1258 stale-record scenario, fixed at the source):
 *     a topic transferred here and then completed has its record advanced to
 *     `released` (flag ON) so a peer's reaper closeout reads `topicOwnerElsewhere ===
 *     null` and never even considers a kill — versus (flag OFF) the record stays
 *     `active` (the stale label PR #1258 had to defend against). Driven through the
 *     REAL SessionOwnershipRegistry + the SAME sharedTopicOwnerElsewhere shape the
 *     reaper consumes.
 */
import { describe, it, expect } from 'vitest';
import { applyDefaults, getMigrationDefaults } from '../../src/config/ConfigDefaults.js';
import { resolveDevAgentGate } from '../../src/core/devAgentGate.js';
import {
  SessionOwnershipRegistry,
  InMemorySessionOwnershipStore,
} from '../../src/core/SessionOwnershipRegistry.js';
import {
  shouldReleaseOnComplete,
  ownershipNonce,
  createClaimOwnershipOnSpawn,
} from '../../src/core/ownershipFollowsLiveWork.js';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createRoutes } from '../../src/server/routes.js';
import { createSpawnForTopic } from '../../src/core/dashboardTopicProfile.js';
import { SpawningTopicsRegistry } from '../../src/core/SpawningTopicsRegistry.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { DEV_GATED_FEATURES } from '../../src/core/devGatedFeatures.js';

const SELF = 'm_self';
const PEER = 'm_peer';

// The EXACT resolution expression server.ts uses at every wiring site.
function resolveFlag(config: { developmentAgent?: boolean; multiMachine?: { ownershipFollowsLiveWork?: boolean } }): boolean {
  return resolveDevAgentGate(
    (config.multiMachine as { ownershipFollowsLiveWork?: boolean } | undefined)?.ownershipFollowsLiveWork,
    config,
  );
}

/** Build a config a real agent would run with: REAL defaults applied in place. */
function buildAgentConfig(extra: Record<string, unknown>): Record<string, unknown> {
  const cfg: Record<string, unknown> = { projectName: 't', projectDir: '/tmp/ofw-e2e', stateDir: '/tmp/ofw-e2e', port: 0, authToken: 'x', ...extra };
  applyDefaults(cfg, getMigrationDefaults('standalone'));
  return cfg;
}

describe('E2E: ownership-follows-live-work flag resolution (alive-on-dev / dark-on-fleet)', () => {
  it('ConfigDefaults OMITS the flag (the dev-gate decides at runtime — a literal false would force-dark dev)', () => {
    const defaulted = buildAgentConfig({}) as { multiMachine?: { ownershipFollowsLiveWork?: boolean } };
    expect(defaulted.multiMachine?.ownershipFollowsLiveWork).toBeUndefined();
  });

  it('a developmentAgent:true config resolves the flag LIVE', () => {
    const config = buildAgentConfig({ developmentAgent: true });
    expect(resolveFlag(config as never)).toBe(true);
  });

  it('a fleet config (developmentAgent absent/false) resolves the flag DARK', () => {
    const config = buildAgentConfig({});
    expect(resolveFlag(config as never)).toBe(false);
  });

  it('an explicit config value always WINS (false force-darks even a dev agent)', () => {
    expect(resolveFlag({ developmentAgent: true, multiMachine: { ownershipFollowsLiveWork: false } })).toBe(false);
    expect(resolveFlag({ developmentAgent: false, multiMachine: { ownershipFollowsLiveWork: true } })).toBe(true);
  });

  it('registered in DEV_GATED_FEATURES (rides the gate; NOT a DARK_GATE_EXCLUSION)', () => {
    const entry = DEV_GATED_FEATURES.find((f) => f.name === 'ownershipFollowsLiveWork');
    expect(entry).toBeDefined();
    expect(entry!.configPath).toBe('multiMachine.ownershipFollowsLiveWork');
    expect(entry!.justification.length).toBeGreaterThan(12);
  });
});

describe('E2E: lifecycle regression — release-on-complete removes the stale record at the source', () => {
  function makeRegistry() {
    const seen = new Set<string>();
    return new SessionOwnershipRegistry({
      store: new InMemorySessionOwnershipStore(),
      seenNonce: (k) => seen.has(k),
      recordNonce: (k) => seen.add(k),
    });
  }

  // The SAME shape the reaper consumes (sharedTopicOwnerElsewhere, server.ts):
  // owner && owner !== self.
  function topicOwnerElsewhere(reg: SessionOwnershipRegistry, sk: string, self: string): boolean {
    const owner = reg.ownerOf(sk);
    return !!owner && owner !== self;
  }

  it('flag ON: a transferred-here topic that COMPLETES becomes released → ownerOf null → reaper sees no elsewhere-owner', () => {
    const reg = makeRegistry();
    // Topic transferred to THIS machine (SELF) and active here.
    reg.cas({ type: 'place', machineId: PEER }, { sessionKey: '900', sender: PEER, nonce: ownershipNonce(PEER, 'place', '900') });
    reg.cas({ type: 'claim', machineId: PEER }, { sessionKey: '900', sender: PEER, nonce: ownershipNonce(PEER, 'claim', '900') });
    reg.cas({ type: 'transfer', to: SELF }, { sessionKey: '900', sender: PEER, nonce: ownershipNonce(PEER, 'transfer', '900') });
    reg.cas({ type: 'claim', machineId: SELF }, { sessionKey: '900', sender: SELF, nonce: ownershipNonce(SELF, 'claim', '900') });
    expect(reg.ownerOf('900')).toBe(SELF);

    // The session COMPLETES. The flag-ON release-on-complete (single-sourced helper)
    // decides to release, the wiring performs the CAS.
    const rec = reg.read('900');
    expect(shouldReleaseOnComplete({ enabled: true, selfMachineId: SELF, record: rec, completingStartedAt: 's', liveStartedAt: null })).toBe(true);
    const r = reg.cas({ type: 'release', machineId: SELF }, { sessionKey: '900', sender: SELF, nonce: ownershipNonce(SELF, 'rel-complete', '900') });
    expect(r.ok).toBe(true);

    // The record is now released → no stale `active`. From a PEER's reaper viewpoint
    // (self = PEER), topicOwnerElsewhere is null/false → no kill ever considered.
    expect(reg.ownerOf('900')).toBeNull();
    expect(topicOwnerElsewhere(reg, '900', PEER)).toBe(false);
  });

  it('flag OFF: the record stays active(SELF) (the stale label PR #1258 had to defend against)', () => {
    const reg = makeRegistry();
    reg.cas({ type: 'place', machineId: SELF }, { sessionKey: '901', sender: SELF, nonce: ownershipNonce(SELF, 'place', '901') });
    reg.cas({ type: 'claim', machineId: SELF }, { sessionKey: '901', sender: SELF, nonce: ownershipNonce(SELF, 'claim', '901') });

    // flag OFF → the gate withholds the release entirely (no CAS performed).
    const rec = reg.read('901');
    expect(shouldReleaseOnComplete({ enabled: false, selfMachineId: SELF, record: rec, completingStartedAt: 's', liveStartedAt: null })).toBe(false);
    // The record is unchanged: still active(SELF) — the stale-`active`-after-complete
    // state. A PEER's reaper still sees an elsewhere-owner (the compensated-for hazard).
    expect(reg.ownerOf('901')).toBe(SELF);
    expect(topicOwnerElsewhere(reg, '901', PEER)).toBe(true);
  });
});

describe('E2E: a topic-bound POST /sessions/spawn is visible to the pool as owned (topic 10000001485)', () => {
  // The 2026-11-03 incident: a direct topic-bound spawn left the record absent,
  // so a peer's router (which reads ownerOf) saw "unowned" and started a second
  // copy. Drive the REAL route with the claim built exactly as server.ts builds
  // it (resolved flag + createClaimOwnershipOnSpawn + real registry).
  function spawnApp(config: Record<string, unknown>, ownReg: SessionOwnershipRegistry, stateDir: string, extra: Record<string, unknown> = {}) {
    const app = express();
    app.use(express.json());
    const ctx: any = {
      config: { ...config, stateDir, authToken: 'x', port: 0 },
      sessionManager: createMockSessionManager(),
      startTime: new Date(),
      claimTopicOwnershipOnSpawn: (topicId: number) => createClaimOwnershipOnSpawn({
        enabled: resolveFlag(config as never),
        selfMachineId: SELF,
        ownReg,
        emitPlacement: () => {},
      })(topicId),
      ...extra,
    };
    app.use(createRoutes(ctx));
    return app;
  }
  function freshRegistry(): SessionOwnershipRegistry {
    const seen = new Set<string>();
    return new SessionOwnershipRegistry({ store: new InMemorySessionOwnershipStore(), seenNonce: (k) => seen.has(k), recordNonce: (k) => seen.add(k) });
  }

  it('dev agent: after the spawn a peer reading ownerOf sees THIS machine, not null', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ofw-spawn-e2e-'));
    try {
      const ownReg = freshRegistry();
      const app = spawnApp(buildAgentConfig({ developmentAgent: true }), ownReg, dir);
      expect(ownReg.ownerOf('136774')).toBeNull();
      const res = await request(app).post('/sessions/spawn').set('Authorization', 'Bearer x')
        .send({ name: 'echo-app-people-roles', prompt: 'build', topicId: 136774, requireTopicBinding: true });
      expect(res.status).toBe(201);
      expect(res.body.ownership).toBe('claimed');
      expect(ownReg.ownerOf('136774')).toBe(SELF);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/ownership-follows-live-work-lifecycle.test.ts' });
    }
  });

  it('a pickup reads the routing owner even when the numeric stop alias has no owner', () => {
    const ownReg = freshRegistry();
    const claim = (selfMachineId: string) => createClaimOwnershipOnSpawn({
      enabled: true, selfMachineId, ownReg, emitPlacement: () => {},
    });
    for (const key of ['app:abcdabcd-abcd-4abc-8abc-abcdabcdabcd', 'CDEMO']) {
      expect(claim(SELF)(-4, key)).toBe('claimed');
      expect(ownReg.ownerOf(key)).toBe(SELF);
      expect(claim(PEER)(-5, key)).toBe('owned-elsewhere');
      expect(ownReg.ownerOf('-4')).toBeNull();
    }
  });

  it('an existing conversation created again is owned again, after its last session released it', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ofw-spawn-e2e-'));
    try {
      const ownReg = freshRegistry();
      const claim = createClaimOwnershipOnSpawn({ enabled: true, selfMachineId: SELF, ownReg, emitPlacement: () => {} });
      expect(claim(5151)).toBe('claimed');
      expect(ownReg.cas({ type: 'release', machineId: SELF }, { sessionKey: '5151', sender: SELF, nonce: ownershipNonce(SELF, 'rel', '5151') }).ok).toBe(true);
      const telegram = {
        findOrCreateForumTopic: async (name: string) => ({ topicId: 5151, name, reused: true }),
        getSessionForTopic: () => null,
        registerTopicSession: () => {},
      };
      const guard = new SpawningTopicsRegistry();
      const app = spawnApp(buildAgentConfig({ developmentAgent: true }), ownReg, dir, {
        telegram,
        topicProfile: {
          resolver: { resolve: () => ({ framework: 'claude-code', model: null, sources: {}, notices: [] }) },
          spawnForTopic: createSpawnForTopic({ guard: () => guard, telegram: () => telegram, spawn: async () => 'tmux-again' }),
        },
      });
      const res = await request(app).post('/sessions/create').set('Authorization', 'Bearer x').send({ name: 'garden plan', platform: 'telegram' });
      expect(res.status).toBe(201);
      expect(res.body.reused).toBe(true);
      expect(ownReg.ownerOf('5151')).toBe(SELF);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/ownership-follows-live-work-lifecycle.test.ts' });
    }
  });

  it('fleet agent (flag dark): spawn behaves as before and writes nothing', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ofw-spawn-e2e-'));
    try {
      const ownReg = freshRegistry();
      const app = spawnApp(buildAgentConfig({}), ownReg, dir);
      const res = await request(app).post('/sessions/spawn').set('Authorization', 'Bearer x')
        .send({ name: 'fleet-spawn', prompt: 'go', topicId: 4242 });
      expect(res.status).toBe(201);
      expect(res.body.ownership).toBe('dark');
      expect(ownReg.read('4242')).toBeNull();
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/ownership-follows-live-work-lifecycle.test.ts' });
    }
  });
});
