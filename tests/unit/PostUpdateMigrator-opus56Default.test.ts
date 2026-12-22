import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator, migrateConfigOpus56Default } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { validateModelId } from '../../src/core/topicProfileValidation.js';
import { paneConfirmsModel } from '../../src/core/ModelSwapService.js';

const withDefault = (model: string) => ({
  sessions: { frameworkDefaultModels: { 'claude-code': model, 'codex-cli': 'gpt-6.2-sol' } },
  models: { tierEscalation: { enabled: true, frameworks: { 'claude-code': { default: model, escalated: model } } } },
  specConverge: { reviewers: { anthropic: { enabled: true, model } } },
});

describe('migrateConfigOpus56Default', () => {
  it('moves every saved default that holds exactly Opus 5.5', () => {
    const config: Record<string, unknown> = withDefault('claude-opus-5-5');
    expect(migrateConfigOpus56Default(config)).toEqual([
      'sessions.frameworkDefaultModels.claude-code',
      'models.tierEscalation.frameworks.claude-code.default',
      'models.tierEscalation.frameworks.claude-code.escalated',
      'specConverge.reviewers.anthropic.model',
    ]);
    expect(config).toMatchObject(withDefault('claude-opus-5-6'));
  });

  it.each(['opus', 'claude-opus-4-8', 'claude-fable-5-2', 'claude-opus-5-5[1m]', 'claude-sonnet-5-5'])('leaves another choice alone (%s)', (model) => {
    const config: Record<string, unknown> = withDefault(model);
    expect(migrateConfigOpus56Default(config)).toEqual([]);
    expect(config).toMatchObject(withDefault(model));
  });

  it('runs once: an operator who goes back to Opus 5.5 later keeps it', () => {
    const config: Record<string, unknown> = withDefault('claude-opus-5-5');
    migrateConfigOpus56Default(config);
    Object.assign(config, withDefault('claude-opus-5-5'));
    expect(migrateConfigOpus56Default(config)).toBe('already');
    expect(config).toMatchObject(withDefault('claude-opus-5-5'));
  });

  it('adds no setting to a config that has none, and tolerates odd shapes', () => {
    const empty: Record<string, unknown> = {};
    expect(migrateConfigOpus56Default(empty)).toEqual([]);
    expect(Object.keys(empty)).toEqual(['_instar_migrations']);
    expect(migrateConfigOpus56Default({ sessions: [], models: null, specConverge: 'x' })).toEqual([]);
  });

  it('moves to an id that a topic pin and a mid-session swap both accept', () => {
    expect(validateModelId('claude-opus-5-6', 'claude-code')).toBeNull();
    expect(paneConfirmsModel('Set model to Opus 5.6 for this session', 'claude-opus-5-6')).toBe(true);
    expect(paneConfirmsModel('Set model to Opus 5.6 for this session', 'claude-opus-5-5')).toBe(false);
  });
});

describe('PostUpdateMigrator Opus 5.6 step', () => {
  let dir = '';
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opus56-')); fs.mkdirSync(path.join(dir, '.instar')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-opus56Default.test.ts' }); });
  const file = () => path.join(dir, '.instar', 'config.json');
  const run = () => {
    const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
    const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
    (migrator as unknown as { migrateOpus56Default(r: typeof result): void }).migrateOpus56Default(result);
    return result;
  };

  it('writes the moved default to disk once', () => {
    fs.writeFileSync(file(), JSON.stringify(withDefault('claude-opus-5-5')));
    expect(run().upgraded).toHaveLength(1);
    const first = fs.readFileSync(file(), 'utf8');
    expect(JSON.parse(first).sessions.frameworkDefaultModels).toEqual({ 'claude-code': 'claude-opus-5-6', 'codex-cli': 'gpt-6.2-sol' });
    expect(run().skipped).toEqual(['opus-5-6-default: already migrated']);
    expect(fs.readFileSync(file(), 'utf8')).toBe(first);
  });

  it('is part of the update path', () => {
    const src = fs.readFileSync('src/core/PostUpdateMigrator.ts', 'utf8');
    expect(src.match(/this\.migrateOpus56Default\(result\);/g)).toHaveLength(1);
  });
});
