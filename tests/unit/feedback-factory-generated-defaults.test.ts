import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { initSelfActionGovernor } from '../../src/monitoring/selfaction/governor.js';
import { SqliteSelfHealEpisodeStore } from '../../src/core/SelfHealGate.js';
import { ensureFeedbackFactoryGeneratedDefaults, inspectFeedbackFactoryGeneratedDefaults } from '../../src/feedback-factory/drain/FeedbackFactoryGeneratedDefaults.js';
import { runFeedbackFactoryDefaultsSelfHeal } from '../../src/feedback-factory/drain/FeedbackFactoryDefaultsSelfHeal.js';

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'feedback-factory-generated-defaults.test.ts' }); });

describe('Feedback Factory generated defaults self-heal', () => {
  it('writes only the schema and two machine-owned booleans on a development agent', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-defaults-')); dirs.push(dir);
    const result = ensureFeedbackFactoryGeneratedDefaults(dir, true);
    expect(result).toMatchObject({ posture: 'repaired', changed: true });
    expect(JSON.parse(fs.readFileSync(result.path, 'utf8'))).toEqual({
      schemaVersion: 1, feedbackFactory: { processing: { enabled: true }, drain: { enabled: true } },
    });
    expect(ensureFeedbackFactoryGeneratedDefaults(dir, true)).toMatchObject({ posture: 'healthy', changed: false, diff: {} });
  });

  it('never writes generated live defaults on fleet', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-defaults-')); dirs.push(dir);
    const result = ensureFeedbackFactoryGeneratedDefaults(dir, false);
    expect(result).toMatchObject({ posture: 'fleet-dark', changed: false });
    expect(fs.existsSync(result.path)).toBe(false);
  });

  it('classifies malformed JSON as unsafe and refuses overwrite', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-defaults-')); dirs.push(dir);
    const target = path.join(dir, 'state', 'generated-feature-defaults.json'); fs.mkdirSync(path.dirname(target)); fs.writeFileSync(target, '{broken');
    expect(inspectFeedbackFactoryGeneratedDefaults(dir, true)).toEqual({ posture: 'unsafe', reason: 'malformed-json' });
    expect(() => ensureFeedbackFactoryGeneratedDefaults(dir, true)).toThrow('refused');
    expect(fs.readFileSync(target, 'utf8')).toBe('{broken');
  });

  it('refuses a symlink destination', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-defaults-')); dirs.push(dir);
    const state = path.join(dir, 'state'); fs.mkdirSync(state); const outside = path.join(dir, 'outside.json'); fs.writeFileSync(outside, 'sentinel');
    fs.symlinkSync(outside, path.join(state, 'generated-feature-defaults.json'));
    expect(inspectFeedbackFactoryGeneratedDefaults(dir, true)).toEqual({ posture: 'unsafe', reason: 'symlink-refused' });
    expect(() => ensureFeedbackFactoryGeneratedDefaults(dir, true)).toThrow('refused');
    expect(fs.readFileSync(outside, 'utf8')).toBe('sentinel');
  });


  it('forgets an exhausted episode after a day so a later fault is repaired again', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-defaults-')); dirs.push(dir);
    const state = path.join(dir, 'state'); fs.mkdirSync(state);
    fs.writeFileSync(path.join(state, 'generated-feature-defaults.json'), JSON.stringify({ schemaVersion: 1 }));
    const store = new SqliteSelfHealEpisodeStore(path.join(state, 'self-heal-gate.db'));
    const old = Date.now() - 2 * 24 * 60 * 60_000;
    store.create({
      schemaVersion: 1,
      key: 'feedback-factory-generated-defaults-heal:generated-defaults',
      revision: 0,
      status: 'exhausted',
      startedAt: old,
      attempts: 3,
      nextEligibleAt: 0,
      latch: { schemaVersion: 1, failingSince: null, failures: 0, signaledFor: null },
      notices: { 'max-attempts': { state: 'enqueued', id: 'old-notice' } },
      recoveries: [],
      restart: null,
      updatedAt: old,
    });
    store.close();
    initSelfActionGovernor({ stateDir: dir, readEmergencyDisable: () => false, readClassesConfig: () => ({}), now: () => Date.now(), flushIntervalMs: 60_000 });
    const notify = vi.fn();
    const result = await runFeedbackFactoryDefaultsSelfHeal({ stateDir: dir, developmentAgent: true, bootId: 'boot-later', currentFence: () => 'owner:1', notify });
    expect(inspectFeedbackFactoryGeneratedDefaults(dir, true).posture).toBe('healthy');
    expect(result).toEqual({ attempted: true, outcome: 'attempted' });
    expect(notify).not.toHaveBeenCalled();
  });

  it('keeps a recent exhausted episode and does not notify again', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-defaults-')); dirs.push(dir);
    const state = path.join(dir, 'state'); fs.mkdirSync(state);
    const store = new SqliteSelfHealEpisodeStore(path.join(state, 'self-heal-gate.db'));
    const recent = Date.now() - 60 * 60_000;
    store.create({
      schemaVersion: 1, key: 'feedback-factory-generated-defaults-heal:generated-defaults', revision: 0,
      status: 'exhausted', startedAt: recent, attempts: 3, nextEligibleAt: 0,
      latch: { schemaVersion: 1, failingSince: null, failures: 0, signaledFor: null },
      notices: { 'max-attempts': { state: 'enqueued', id: 'recent-notice' } }, recoveries: [], restart: null, updatedAt: recent,
    });
    store.close();
    const notify = vi.fn();
    fs.writeFileSync(path.join(state, 'generated-feature-defaults.json'), JSON.stringify({ schemaVersion: 1 }));
    const result = await runFeedbackFactoryDefaultsSelfHeal({ stateDir: dir, developmentAgent: true, bootId: 'boot-recent', currentFence: () => 'owner:1', notify });
    expect(result).toEqual({ attempted: true, outcome: 'exhausted' });
    expect(notify).not.toHaveBeenCalled();
  });

  it('retains flap history so repeated repairs still reach the flap limit', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-defaults-')); dirs.push(dir);
    const state = path.join(dir, 'state'); fs.mkdirSync(state);
    const store = new SqliteSelfHealEpisodeStore(path.join(state, 'self-heal-gate.db'));
    const now = Date.now();
    store.create({
      schemaVersion: 1, key: 'feedback-factory-generated-defaults-heal:generated-defaults', revision: 0,
      status: 'recovered', startedAt: now - 3_000, attempts: 0, nextEligibleAt: 0,
      latch: { schemaVersion: 1, failingSince: null, failures: 0, signaledFor: null },
      notices: {}, recoveries: [now - 3_000, now - 2_000, now - 1_000], restart: null, updatedAt: now - 500,
    });
    store.close();
    const notify = vi.fn();
    const result = await runFeedbackFactoryDefaultsSelfHeal({ stateDir: dir, developmentAgent: true, bootId: 'boot-flap', currentFence: () => 'owner:1', notify });
    expect(result).toEqual({ attempted: true, outcome: 'exhausted' });
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ reason: 'flap', priority: 'HIGH' }));
  });

  it('emits a bounded HIGH notice when the durable store cannot be opened', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-defaults-')); dirs.push(dir);
    const state = path.join(dir, 'state'); fs.mkdirSync(state); fs.writeFileSync(path.join(state, 'self-heal-gate.db'), 'not sqlite');
    const notify = vi.fn();
    const result = await runFeedbackFactoryDefaultsSelfHeal({ stateDir: dir, developmentAgent: true, bootId: 'boot-corrupt', currentFence: () => 'owner:1', notify });
    expect(result).toEqual({ attempted: false, outcome: 'state-failure' });
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ reason: 'state-failure', priority: 'HIGH' }));
  });
});
