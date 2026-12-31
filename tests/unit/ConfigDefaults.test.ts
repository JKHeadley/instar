/**
 * Tests for the unified ConfigDefaults system.
 *
 * These tests structurally enforce that init and migration stay in sync.
 * If a test here fails, it means a new config field was added to one path
 * but not the other — exactly the bug this system prevents.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { getInitDefaults, getMigrationDefaults, applyDefaults } from '../../src/config/ConfigDefaults.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('ConfigDefaults', () => {
  it('enables local completion counts and preserves ledger choices across two updates', () => {
    for (const agentType of ['managed-project', 'standalone'] as const) {
      expect(getInitDefaults(agentType).monitoring).toMatchObject({ blockerLifecycleLedger: { enabled: true } });
      for (const developmentAgent of [false, true]) {
        for (const enabled of [undefined, false, true]) {
          const ledger = enabled === undefined ? { dryRun: true } : { enabled };
          const config = { developmentAgent, monitoring: { blockerLifecycleLedger: ledger } };
          for (let pass = 0; pass < 2; pass++) {
            applyDefaults(config, getMigrationDefaults(agentType));
            expect(config.monitoring.blockerLifecycleLedger).toMatchObject({ enabled: enabled ?? true });
          }
        }
      }
    }
  });

  describe('getInitDefaults', () => {
    it('enables the names-only boot context for new and updated ordinary agents', () => {
      for (const kind of ['managed-project', 'standalone'] as const) {
        expect((getInitDefaults(kind).selfKnowledge as any).sessionContext.enabled).toBe(true);
        expect((getMigrationDefaults(kind).selfKnowledge as any).sessionContext.enabled).toBe(true);
      }
    });

    it('preserves an explicit boot-context off setting and facts across two real updates', () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'boot-default-update-'));
      try {
        const stateDir = path.join(dir, '.instar');
        fs.mkdirSync(stateDir);
        const file = path.join(stateDir, 'config.json');
        fs.writeFileSync(file, JSON.stringify({ projectName: 'fixture', selfKnowledge: {
          sessionContext: { enabled: false, maxInjectedBytes: 321 }, operationalFacts: ['fixture fact'],
        } }));
        const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir, port: 4042, hasTelegram: false, projectName: 'fixture' });
        (migrator as any).migrateConfig({ upgraded: [], skipped: [], errors: [] });
        const first = fs.readFileSync(file, 'utf8');
        expect(JSON.parse(first).selfKnowledge).toEqual({ sessionContext: { enabled: false, maxInjectedBytes: 321 }, operationalFacts: ['fixture fact'] });
        (migrator as any).migrateConfig({ upgraded: [], skipped: [], errors: [] });
        expect(fs.readFileSync(file, 'utf8')).toBe(first);
      } finally {
        SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'boot-default-update-test' });
      }
    });

    it('backfills an unset boot-context flag once without replacing the existing size limit', () => {
      const existing: any = { selfKnowledge: { sessionContext: { maxInjectedBytes: 321 }, operationalFacts: ['fixture fact'] } };
      applyDefaults(existing, getMigrationDefaults('standalone'));
      expect(existing.selfKnowledge.sessionContext).toEqual({ enabled: true, maxInjectedBytes: 321 });
      const first = JSON.stringify(existing);
      expect(applyDefaults(existing, getMigrationDefaults('standalone')).patched).toBe(false);
      expect(JSON.stringify(existing)).toBe(first);
    });

    it('returns defaults for managed-project', () => {
      const defaults = getInitDefaults('managed-project');
      expect(defaults.monitoring).toBeDefined();
      expect((defaults.monitoring as any).promptGate.enabled).toBe(true);
      expect((defaults.monitoring as any).quotaTracking).toBe(false);
    });

    it('default-enables the session watchdog (compaction-idle detection requires it)', () => {
      // The compaction-resume infra is load-bearing on the watchdog poller.
      // If this regresses, sessions that compact via Telegram/Slack go silent.
      for (const t of ['managed-project', 'standalone'] as const) {
        const defaults = getInitDefaults(t);
        expect((defaults.monitoring as any).watchdog?.enabled).toBe(true);
      }
      const mig = getMigrationDefaults('managed-project');
      expect((mig.monitoring as any).watchdog?.enabled).toBe(true);
    });

    it('returns defaults for standalone', () => {
      const defaults = getInitDefaults('standalone');
      expect((defaults.monitoring as any).quotaTracking).toBe(true);
    });

    it('starts the script rollout with deterministic grading and preserves operator overrides', () => {
      const initial = (getInitDefaults('managed-project').jobs as any).scriptRunners.disabledSlugs as string[];
      expect(initial).not.toContain('llm-decision-grading');
      expect(initial).toContain('correction-class-review-backstop');
      expect(initial).not.toContain('health-check');
      expect(initial).not.toContain('feedback-factory-process');
      const existing: any = { jobs: { scriptRunners: { disabledSlugs: ['custom-job'] } } };
      applyDefaults(existing, getMigrationDefaults('managed-project'));
      expect(existing.jobs.scriptRunners.disabledSlugs).toEqual(['custom-job']);
    });

    it('an update takes health-check and the feedback drain out of the saved list once, and keeps the rest and a later choice', () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'health-check-script-'));
      try {
        const stateDir = path.join(dir, '.instar');
        const file = path.join(stateDir, 'config.json');
        fs.mkdirSync(stateDir);
        const update = (disabledSlugs: string[], base: Record<string, unknown> = {}) => {
          fs.writeFileSync(file, JSON.stringify({ ...base, projectName: 'a', jobs: { scriptRunners: { disabledSlugs } } }));
          const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir, port: 4042, hasTelegram: false, projectName: 'a' });
          (migrator as any).migrateConfig({ upgraded: [], skipped: [], errors: [] });
          return JSON.parse(fs.readFileSync(file, 'utf-8'));
        };
        const after = update(['feedback-factory-process', 'health-check', 'custom-job']);
        expect(after.jobs.scriptRunners.disabledSlugs).toEqual(['custom-job']);
        expect(update(['health-check'], after).jobs.scriptRunners.disabledSlugs).toEqual(['health-check']);
      } finally {
        SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/ConfigDefaults.test.ts' });
      }
    });

    it('ships Codex continuation on, its pre-admission carrier dark, and backfills both without clobbering overrides', () => {
      for (const t of ['managed-project', 'standalone'] as const) {
        const continuation = (getInitDefaults(t).autonomousSessions as any).codexTaskContinuation;
        expect(continuation.enabled).toBe(true);
        expect(continuation.preparationCarrierEnabled).toBe(false);
      }
      const existing: any = {
        autonomousSessions: { codexTaskContinuation: { enabled: true, preparationCarrierEnabled: true } },
      };
      applyDefaults(existing, getMigrationDefaults('managed-project'));
      expect(existing.autonomousSessions.codexTaskContinuation.enabled).toBe(true);
      expect(existing.autonomousSessions.codexTaskContinuation.preparationCarrierEnabled).toBe(true);
      expect(existing.autonomousSessions.codexTaskContinuation.maxDurationSeconds).toBe(14400);
    });

    it('seeds the non-gating swap timeout default on init and migration without overwriting overrides', () => {
      for (const t of ['managed-project', 'standalone'] as const) {
        expect((getInitDefaults(t).intelligence as any).nonGatingSwapTimeoutMs).toBe(15000);
        expect((getMigrationDefaults(t).intelligence as any).nonGatingSwapTimeoutMs).toBe(15000);
      }

      const missing: any = { intelligence: {} };
      const { patched, changes } = applyDefaults(missing, getMigrationDefaults('managed-project'));
      expect(patched).toBe(true);
      expect(missing.intelligence.nonGatingSwapTimeoutMs).toBe(15000);
      expect(changes.some((c: string) => c.includes('intelligence.nonGatingSwapTimeoutMs'))).toBe(true);

      const tuned: any = { intelligence: { nonGatingSwapTimeoutMs: 22000 } };
      applyDefaults(tuned, getMigrationDefaults('managed-project'));
      expect(tuned.intelligence.nonGatingSwapTimeoutMs).toBe(22000);
    });

    it('ships SessionReaper OFF + dry-run by default (the only kill-on-heuristic monitor)', () => {
      for (const t of ['managed-project', 'standalone'] as const) {
        const sr = (getInitDefaults(t).monitoring as any).sessionReaper;
        expect(sr).toBeDefined();
        expect(sr.enabled).toBe(false);
        expect(sr.dryRun).toBe(true);
        expect(sr.normalTierReaps).toBe(false);
        expect(sr.protectOpenCommitments).toBe(true);
        // The closeout liveness gate only withholds kills, so it is on for everyone.
        expect(sr.closeoutLivenessGate).toBe(true);
      }
      // Migration parity: existing agents receive the (off) block on update.
      const mig = getMigrationDefaults('managed-project');
      expect((mig.monitoring as any).sessionReaper?.enabled).toBe(false);
      expect((mig.monitoring as any).sessionReaper?.closeoutLivenessGate).toBe(true);
    });

    it('migrates the sessionReaper block into a config that lacks it (existence-checked)', () => {
      const config: any = { monitoring: { watchdog: { enabled: true } } };
      const { patched, changes } = applyDefaults(config, getMigrationDefaults('managed-project'));
      expect(patched).toBe(true);
      expect(config.monitoring.sessionReaper.enabled).toBe(false);
      expect(changes.some((c: string) => c.includes('sessionReaper'))).toBe(true);
    });

    it('does NOT overwrite an operator-enabled sessionReaper on migration', () => {
      const config: any = { monitoring: { sessionReaper: { enabled: true, dryRun: false } } };
      applyDefaults(config, getMigrationDefaults('managed-project'));
      expect(config.monitoring.sessionReaper.enabled).toBe(true);
      expect(config.monitoring.sessionReaper.dryRun).toBe(false);
    });

    it('ships apprenticeshipCycleSla OFF by default and migrates it add-missing', () => {
      for (const t of ['managed-project', 'standalone'] as const) {
        const sla = (getInitDefaults(t).monitoring as any).apprenticeshipCycleSla;
        expect(sla).toBeDefined();
        expect(sla.enabled).toBe(false);
        expect(sla.overdueAfterMinutes).toBe(120);
      }

      const config: any = { monitoring: {} };
      const { patched, changes } = applyDefaults(config, getMigrationDefaults('managed-project'));
      expect(patched).toBe(true);
      expect(config.monitoring.apprenticeshipCycleSla.enabled).toBe(false);
      expect(config.monitoring.apprenticeshipCycleSla.overdueAfterMinutes).toBe(120);
      expect(changes.some((c: string) => c.includes('apprenticeshipCycleSla'))).toBe(true);

      const enabled: any = {
        monitoring: { apprenticeshipCycleSla: { enabled: true, overdueAfterMinutes: 30 } },
      };
      applyDefaults(enabled, getMigrationDefaults('managed-project'));
      expect(enabled.monitoring.apprenticeshipCycleSla.enabled).toBe(true);
      expect(enabled.monitoring.apprenticeshipCycleSla.overdueAfterMinutes).toBe(30);
    });

    // ── Warm-Session A2A defaults (dark-ship via developmentAgent gate) ──
    it('ships threadline.warmSessionA2A with caps but NO `enabled` (resolves via dev-gate)', () => {
      for (const t of ['managed-project', 'standalone'] as const) {
        const warm = (getInitDefaults(t).threadline as any).warmSessionA2A;
        expect(warm).toBeDefined();
        // `enabled` MUST be omitted so the server resolves it via
        // `enabled ?? !!config.developmentAgent` — the dark-ship invariant.
        expect('enabled' in warm).toBe(false);
        expect(warm.globalCap).toBe(3);
        expect(warm.perPeerCap).toBe(1);
        expect(warm.ttlMs).toBe(600000);
        expect(warm.trustFloor).toBe('verified');
      }
      const mig = (getMigrationDefaults('managed-project').threadline as any).warmSessionA2A;
      expect(mig).toBeDefined();
      expect('enabled' in mig).toBe(false);
    });

    it('migration deep-merges warmSessionA2A into an existing threadline block (parity)', () => {
      // Existing agent already has a threadline block (relayEnabled) but no warm block.
      const config: any = { threadline: { relayEnabled: true, visibility: 'public' } };
      const { patched, changes } = applyDefaults(config, getMigrationDefaults('managed-project'));
      expect(patched).toBe(true);
      // The nested block backfilled WITHOUT touching the existing fields.
      expect(config.threadline.relayEnabled).toBe(true);
      expect(config.threadline.warmSessionA2A).toBeDefined();
      expect(config.threadline.warmSessionA2A.globalCap).toBe(3);
      expect(config.threadline.warmSessionA2A.trustFloor).toBe('verified');
      expect('enabled' in config.threadline.warmSessionA2A).toBe(false);
      expect(changes.some((c: string) => c.includes('warmSessionA2A'))).toBe(true);
    });

    it('migration does NOT overwrite an operator-set warm enabled/caps', () => {
      const config: any = {
        threadline: { warmSessionA2A: { enabled: true, globalCap: 9 } },
      };
      applyDefaults(config, getMigrationDefaults('managed-project'));
      // Operator's explicit values survive; only missing fields are backfilled.
      expect(config.threadline.warmSessionA2A.enabled).toBe(true);
      expect(config.threadline.warmSessionA2A.globalCap).toBe(9);
      expect(config.threadline.warmSessionA2A.perPeerCap).toBe(1); // backfilled
      expect(config.threadline.warmSessionA2A.ttlMs).toBe(600000); // backfilled
    });

    it('the dev-gate resolution: enabled ?? !!developmentAgent (both sides)', () => {
      // Models the exact server-side resolution. Config block lacks `enabled`.
      const resolve = (warm: any, developmentAgent: boolean) =>
        warm?.enabled ?? !!developmentAgent;
      const warm = (getInitDefaults('managed-project').threadline as any).warmSessionA2A;
      // developmentAgent agent (Echo) → ON.
      expect(resolve(warm, true)).toBe(true);
      // fleet agent (no dev flag) → dark.
      expect(resolve(warm, false)).toBe(false);
      // explicit enabled wins regardless of dev flag.
      expect(resolve({ ...warm, enabled: false }, true)).toBe(false);
      expect(resolve({ ...warm, enabled: true }, false)).toBe(true);
    });

    // ── Multi-Machine Session Pool dark defaults (Track A — migration parity) ──
    it('ships multiMachine.sessionPool DARK by default (enabled:false, stage:dark, dryRun:true)', () => {
      for (const t of ['managed-project', 'standalone'] as const) {
        const sp = ((getInitDefaults(t).multiMachine as any) ?? {}).sessionPool;
        expect(sp).toBeDefined();
        expect(sp.enabled).toBe(false);
        expect(sp.stage).toBe('dark');
        expect(sp.dryRun).toBe(true);
        expect(sp.promotionModel).toBe('off');
        expect(sp.promotionCeiling).toBe('dark');
        expect(sp.promotionTickMs).toBe(60000);
        // Clock-skew knobs present + honor the §L2 startup invariant.
        expect(sp.clockSkewToleranceMs).toBe(300000);
        expect(sp.maxExpectedNtpDriftMs).toBe(250);
        expect(sp.clockSkewToleranceMs).toBeGreaterThanOrEqual(sp.maxExpectedNtpDriftMs * 2);
      }
      const mig = (getMigrationDefaults('managed-project').multiMachine as any).sessionPool;
      expect(mig.enabled).toBe(false);
      expect(mig.stage).toBe('dark');
      expect(mig.promotionModel).toBe('off');
      expect(mig.promotionCeiling).toBe('dark');
    });

    it('ships threadline.a2aCheckIn (A2A Coherence Layer 4) DARK by default + migrates it', () => {
      for (const t of ['managed-project', 'standalone'] as const) {
        const c = ((getInitDefaults(t).threadline as any) ?? {}).a2aCheckIn;
        expect(c).toBeDefined();
        expect(c.enabled).toBe(false);
        expect(c.heartbeatEnabled).toBe(false);
        expect(c.heartbeatIntervalMs).toBe(420000);
      }
      // Migration backfills it on existing agents (Migration Parity).
      const mig = (getMigrationDefaults('managed-project').threadline as any).a2aCheckIn;
      expect(mig.enabled).toBe(false);
      expect(mig.heartbeatIntervalMs).toBe(420000);
    });

    it('NEVER sets multiMachine.enabled — the sessionPool block must not switch multi-machine on', () => {
      for (const t of ['managed-project', 'standalone'] as const) {
        const mm = getInitDefaults(t).multiMachine as any;
        // sessionPool exists, but enabled is not asserted by the defaults block.
        expect(mm.sessionPool).toBeDefined();
        expect(mm.enabled).toBeUndefined();
      }
    });

    it('migrates sessionPool into an EXISTING multiMachine block without clobbering its fields', () => {
      const config: any = { multiMachine: { enabled: true, leaseTtlMs: 60000 } };
      const { patched, changes } = applyDefaults(config, getMigrationDefaults('managed-project'));
      expect(patched).toBe(true);
      // Existing multiMachine fields are preserved...
      expect(config.multiMachine.enabled).toBe(true);
      expect(config.multiMachine.leaseTtlMs).toBe(60000);
      // ...and the dark sessionPool sub-block is added.
      expect(config.multiMachine.sessionPool.enabled).toBe(false);
      expect(config.multiMachine.sessionPool.stage).toBe('dark');
      expect(changes.some((c: string) => c.includes('sessionPool'))).toBe(true);
    });

    it('migrates mentor.autonomousFix (dark) into an EXISTING mentor block on update (parity)', () => {
      // An agent that already had the mentor block (pre-autonomous-fix) must
      // receive the new dark autonomousFix sub-block on update — so the "just be
      // Echo" loop is discoverable + opt-in, never silently absent.
      const config: any = { mentor: { enabled: false, mode: 'off', menteeFramework: 'codex-cli' } };
      const { patched } = applyDefaults(config, getMigrationDefaults('managed-project'));
      expect(patched).toBe(true);
      expect(config.mentor.menteeFramework).toBe('codex-cli'); // existing field preserved
      expect(config.mentor.autonomousFix.enabled).toBe(false); // ships dark
      expect(config.mentor.autonomousFix.model).toBe('opus'); // Justin's constraint
    });

    it('does NOT overwrite an operator-enabled mentor.autonomousFix on re-migration (idempotent)', () => {
      const config: any = { mentor: { enabled: true, autonomousFix: { enabled: true, model: 'opus' } } };
      const { changes } = applyDefaults(config, getMigrationDefaults('managed-project'));
      expect(config.mentor.autonomousFix.enabled).toBe(true); // operator choice kept
      expect(changes.some((c: string) => c.includes('autonomousFix.enabled'))).toBe(false);
    });

    it('migrates an inert multiMachine:{sessionPool} into a config with NO multiMachine block (does not enable it)', () => {
      const config: any = { monitoring: {} };
      applyDefaults(config, getMigrationDefaults('managed-project'));
      expect(config.multiMachine.sessionPool.stage).toBe('dark');
      expect(config.multiMachine.enabled).toBeUndefined(); // not switched on
    });

    it('is idempotent + does NOT overwrite an operator-advanced sessionPool stage', () => {
      const config: any = { multiMachine: { sessionPool: { enabled: true, stage: 'shadow', dryRun: false } } };
      const { changes } = applyDefaults(config, getMigrationDefaults('managed-project'));
      expect(config.multiMachine.sessionPool.enabled).toBe(true);
      expect(config.multiMachine.sessionPool.stage).toBe('shadow');
      expect(config.multiMachine.sessionPool.dryRun).toBe(false);
      expect(changes.some((c: string) => c.includes('sessionPool.stage'))).toBe(false);
    });

    it('backfills the Track-E deliverMessage/placement tunables into a partial sessionPool block (add-missing)', () => {
      const config: any = { multiMachine: { sessionPool: { enabled: true, stage: 'shadow' } } };
      applyDefaults(config, getMigrationDefaults('managed-project'));
      // Operator fields preserved...
      expect(config.multiMachine.sessionPool.stage).toBe('shadow');
      // ...and the new §L4 tunables are added with their safe defaults.
      expect(config.multiMachine.sessionPool.deliverMessageTimeoutMs).toBe(5000);
      expect(config.multiMachine.sessionPool.deliverMessageMaxRetries).toBe(3);
      expect(config.multiMachine.sessionPool.placementHysteresisDelta).toBe(0.15);
      expect(config.multiMachine.sessionPool.ownershipCasMaxRetries).toBe(5);
      // §L5 transfer tunables also backfill.
      expect(config.multiMachine.sessionPool.transferDrainTimeoutMs).toBe(30000);
      expect(config.multiMachine.sessionPool.transferOutputCutoffMs).toBe(1000);
      expect(config.multiMachine.sessionPool.placementCooldownMs).toBe(300000);
      expect(config.multiMachine.sessionPool.topicPlacementUpdateMinIntervalMs).toBe(10000);
    });

    it('includes externalOperations', () => {
      const defaults = getInitDefaults('managed-project');
      expect(defaults.externalOperations).toBeDefined();
      expect((defaults.externalOperations as any).trust.floor).toBe('collaborative');
    });

    it('includes threadline', () => {
      const defaults = getInitDefaults('managed-project');
      expect(defaults.threadline).toBeDefined();
      expect((defaults.threadline as any).relayEnabled).toBe(false);
    });

    it('default-enables the scheduler for new agents (autonomy continuity)', () => {
      // Regression for codex-instar audit Item 5: agents shipping without
      // an explicit scheduler.enabled lost org-intent drift audits,
      // threadline sync, post-update self-healing — anything that runs on
      // the scheduler. New agents must get enabled:true by default.
      for (const t of ['managed-project', 'standalone'] as const) {
        const defaults = getInitDefaults(t);
        expect((defaults.scheduler as any)?.enabled).toBe(true);
      }
      const mig = getMigrationDefaults('managed-project');
      expect((mig.scheduler as any)?.enabled).toBe(true);
    });

    it('backfills scheduler.enabled into existing scheduler blocks that lack it', () => {
      const config: Record<string, unknown> = {
        scheduler: { maxParallelJobs: 4, jobsFile: '/some/path/jobs.json' },
      };
      const defaults = getMigrationDefaults('managed-project');
      const { patched, changes } = applyDefaults(config, defaults);

      expect(patched).toBe(true);
      expect((config.scheduler as any).enabled).toBe(true);
      expect((config.scheduler as any).maxParallelJobs).toBe(4);
      expect((config.scheduler as any).jobsFile).toBe('/some/path/jobs.json');
      expect(changes.some(c => c === 'scheduler.enabled (added)')).toBe(true);
    });

    it('does NOT override an explicit scheduler.enabled=false (operator choice wins)', () => {
      // An operator who explicitly disabled the scheduler must keep their
      // setting on update. applyDefaults only adds MISSING keys; never
      // overrides. Tests this contract for the scheduler field specifically
      // because the audit explicitly raised it.
      const config: Record<string, unknown> = {
        scheduler: { enabled: false, maxParallelJobs: 2 },
      };
      const defaults = getMigrationDefaults('managed-project');
      applyDefaults(config, defaults);

      expect((config.scheduler as any).enabled).toBe(false);
      expect((config.scheduler as any).maxParallelJobs).toBe(2);
    });
  });

  describe('getMigrationDefaults', () => {
    it('uses conservative trust settings', () => {
      const defaults = getMigrationDefaults('managed-project');
      expect((defaults.externalOperations as any).trust.floor).toBe('supervised');
      expect((defaults.externalOperations as any).trust.autoElevateEnabled).toBe(false);
    });

    it('still includes promptGate', () => {
      const defaults = getMigrationDefaults('managed-project');
      expect((defaults.monitoring as any).promptGate.enabled).toBe(true);
    });
  });

  describe('applyDefaults', () => {
    it('adds missing keys', () => {
      const config: Record<string, unknown> = {};
      const defaults = getInitDefaults('managed-project');
      const { patched, changes } = applyDefaults(config, defaults);

      expect(patched).toBe(true);
      expect(changes.length).toBeGreaterThan(0);
      expect((config.monitoring as any).promptGate.enabled).toBe(true);
    });

    it('never overwrites existing values', () => {
      const config: Record<string, unknown> = {
        monitoring: { promptGate: { enabled: false } },
      };
      const defaults = getInitDefaults('managed-project');
      applyDefaults(config, defaults);

      expect((config.monitoring as any).promptGate.enabled).toBe(false);
    });

    it('is idempotent', () => {
      const config: Record<string, unknown> = {};
      const defaults = getInitDefaults('standalone');
      const first = applyDefaults(config, defaults);
      const second = applyDefaults(config, defaults);

      expect(first.patched).toBe(true);
      expect(second.patched).toBe(false);
      expect(second.changes).toHaveLength(0);
    });

    it('respects _instar_noMigrate for top-level keys', () => {
      const config: Record<string, unknown> = {
        _instar_noMigrate: ['externalOperations', 'threadline'],
      };
      const defaults = getInitDefaults('managed-project');
      const { skipped } = applyDefaults(config, defaults);

      // externalOperations and threadline should be skipped
      expect(skipped.some(s => s.includes('externalOperations'))).toBe(true);
      expect(skipped.some(s => s.includes('threadline'))).toBe(true);
      // But monitoring should still be added
      expect(config.monitoring).toBeDefined();
      expect((config.monitoring as any).promptGate.enabled).toBe(true);
    });

    it('treats arrays as opaque leaves', () => {
      const config: Record<string, unknown> = {
        threadline: { capabilities: ['chat', 'voice'] },
      };
      const defaults = getInitDefaults('managed-project');
      applyDefaults(config, defaults);

      // Should NOT merge/concatenate — should leave existing array alone
      expect((config.threadline as any).capabilities).toEqual(['chat', 'voice']);
    });

    it('handles type mismatches gracefully', () => {
      const config: Record<string, unknown> = {
        monitoring: true, // boolean instead of object — should not crash
      };
      const defaults = getInitDefaults('managed-project');

      // Should not throw
      expect(() => applyDefaults(config, defaults)).not.toThrow();
      // Should not overwrite the boolean
      expect(config.monitoring).toBe(true);
    });

    it('adds nested keys to existing objects', () => {
      const config: Record<string, unknown> = {
        monitoring: { quotaTracking: true },
      };
      const defaults = getInitDefaults('managed-project');
      applyDefaults(config, defaults);

      // Should add promptGate inside existing monitoring object
      expect((config.monitoring as any).promptGate).toBeDefined();
      expect((config.monitoring as any).promptGate.enabled).toBe(true);
      // Should NOT overwrite existing quotaTracking
      expect((config.monitoring as any).quotaTracking).toBe(true);
    });
  });

  describe('init/migration equivalence', () => {
    it('migration defaults cover all init default keys', () => {
      const initDefaults = getInitDefaults('managed-project');
      const migrationDefaults = getMigrationDefaults('managed-project');

      // Every top-level key in init should exist in migration
      for (const key of Object.keys(initDefaults)) {
        expect(migrationDefaults).toHaveProperty(key);
      }
    });

    it('migration defaults cover standalone init keys', () => {
      const initDefaults = getInitDefaults('standalone');
      const migrationDefaults = getMigrationDefaults('standalone');

      for (const key of Object.keys(initDefaults)) {
        expect(migrationDefaults).toHaveProperty(key);
      }
    });
  });
});
