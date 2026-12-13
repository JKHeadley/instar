import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Session } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CODEX_MODEL_TAIL_BYTES, CodexRunningModel, readCodexRunningModel } from '../../src/monitoring/CodexRunningModel.js';

const launchModel = 'gpt-6.2-sol';
const smallerModel = 'gpt-6-luna';
const turn = (model: string) => JSON.stringify({ type: 'turn_context', payload: { model } });
const settings = (model: string) => JSON.stringify({
  type: 'event_msg', payload: { type: 'thread_settings_applied', thread_settings: { model } },
});
const session: Session = {
  id: 'session', name: 'test', tmuxSession: 'test', status: 'running', startedAt: new Date(0).toISOString(),
  framework: 'codex-cli', claudeSessionId: 'native-session', model: launchModel,
};

describe('Codex running model', () => {
  let dir: string;
  let rollout: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-running-model-'));
    rollout = path.join(dir, 'rollout.jsonl');
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-cleanup' });
  });

  it('reads the newest turn or settings model through malformed and truncated records', () => {
    fs.writeFileSync(rollout, [
      turn('outside-window'), 'x'.repeat(CODEX_MODEL_TAIL_BYTES), turn(launchModel),
      'garbage', settings(smallerModel), '{"type":', '',
    ].join('\n'));
    expect(readCodexRunningModel(rollout)).toBe(smallerModel);
    fs.appendFileSync(rollout, turn(launchModel) + '\n');
    expect(readCodexRunningModel(rollout)).toBe(launchModel);
    fs.appendFileSync(rollout, 'x'.repeat(CODEX_MODEL_TAIL_BYTES));
    expect(readCodexRunningModel(rollout)).toBeNull();
  });

  it('reports each mismatched model pair once per session', () => {
    fs.writeFileSync(rollout, turn(smallerModel) + '\n');
    const report = vi.fn();
    const check = new CodexRunningModel(() => rollout, report);
    check.sampleNext([session], () => launchModel, 0);
    check.sampleNext([session], () => launchModel, 60_000);
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith(expect.objectContaining({
      feature: 'CodexRunningModel',
      impact: expect.stringContaining(`running ${smallerModel}. It was started on ${launchModel}.`),
    }));
    expect(report.mock.calls[0][0].impact).toContain('Codex switching models near an account');
    check.sampleNext([session], () => 'gpt-6-sol', 120_000);
    check.sampleNext([session], () => 'gpt-6-sol', 180_000);
    expect(report).toHaveBeenCalledTimes(2);
    check.sampleNext([{ ...session, id: 'other-session' }], () => launchModel, 240_000);
    expect(report).toHaveBeenCalledTimes(3);
  });

  it('keeps a match quiet and reports a profile-only mismatch', () => {
    fs.writeFileSync(rollout, turn(launchModel) + '\n');
    const report = vi.fn();
    const check = new CodexRunningModel(() => rollout, report);
    check.sampleNext([session], () => launchModel, 0);
    expect(check.get(session)).toBe(launchModel);
    expect(report).not.toHaveBeenCalled();
    check.sampleNext([session], () => smallerModel, 60_000);
    expect(report).toHaveBeenCalledOnce();
    // Profile-only: the session still runs its launch model, so the cause named is the profile change.
    expect(report.mock.calls[0][0].impact).toContain('The topic profile changed after the session started.');
    expect(report.mock.calls[0][0].impact).not.toContain('usage limit');
  });

  it('treats missing and unreadable rollouts as unknown without reporting', () => {
    const report = vi.fn();
    const check = new CodexRunningModel(() => rollout, report);
    check.sampleNext([session], () => launchModel, 0);
    expect(check.get(session)).toBeNull();
    fs.mkdirSync(rollout);
    check.sampleNext([session], () => launchModel, 60_000);
    expect(check.get(session)).toBeNull();
    expect(report).not.toHaveBeenCalled();
  });
});
