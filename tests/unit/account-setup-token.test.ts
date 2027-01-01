// safe-fs-allow: test file — temp dirs via mkdtemp, removed through SafeFsExecutor.
/**
 * The level of an account read with its own long-lived token. A stand-in for Claude Code runs as a real
 * process and writes down what it was given. The two limit messages have the real form (Claude Code
 * 2.1.358) with invented levels; every token is invented.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildSetupTokenReader, readSetupTokenOutput, setupTokenNameFor } from '../../src/core/accountSetupToken.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const [HAIKU, FABLE] = fs.readFileSync(new URL('../fixtures/setup-token-level/events.jsonl', import.meta.url), 'utf8').trim().split('\n');
const NOW = '2029-12-30T00:00:00.000Z';
const RESET = '2030-01-01T09:00:00.000Z';
const answer = (over: Record<string, unknown> = {}) => JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'OK', ...over });
const DENIED = answer({ is_error: true, api_error_status: 401, result: 'Failed to authenticate. API Error: 401 OAuth access token is invalid.' });

describe('which token an account may use', () => {
  const garden = { accountId: 'garden-one', vaultName: 'claude_oauth_token_garden_one', createdOn: '2029-12-01' };
  const pond = { accountId: 'pond', vaultName: 'claude_oauth_token_pond' };
  it('only its own written pair; any other row names nothing', () => {
    expect(setupTokenNameFor([garden, pond], 'garden-one')).toBe('claude_oauth_token_garden_one');
    expect(setupTokenNameFor([garden], 'pond')).toBeNull();
    expect(setupTokenNameFor([{ accountId: 'pond', vaultName: garden.vaultName }], 'pond')).toBeNull();
    expect(setupTokenNameFor([{ accountId: 'pond', vaultName: 'claude_oauth_token_pond.key' }], 'pond')).toBeNull();
    expect(setupTokenNameFor([{ accountId: 'pond', vaultName: 'mail_password' }], 'pond')).toBeNull();
    expect(setupTokenNameFor([pond, pond], 'pond')).toBeNull();
    // Two ids that would share one entry: neither uses it.
    expect(setupTokenNameFor([garden, { accountId: 'garden_one', vaultName: garden.vaultName }], 'garden-one')).toBeNull();
    for (const none of [undefined, null, {}, 'claude_oauth_token_pond', [null]]) expect(setupTokenNameFor(none, 'pond')).toBeNull();
  });
});

describe('what the answer says', () => {
  const week = { utilizationPct: 37, resetsAt: RESET };
  it('reads the week and Fable from both forms, and a zero as a zero', () => {
    expect(readSetupTokenOutput(`${HAIKU}\n${answer()}\n`, NOW)).toEqual({ kind: 'level', snap: { source: 'claude-code-usage-screen', measuredAt: NOW, sevenDay: week, fable: { utilizationPct: 0, resetsAt: RESET } } });
    expect(readSetupTokenOutput(`${FABLE}\n${answer()}\n`, NOW)).toMatchObject({ kind: 'level', snap: { sevenDay: week, fable: { utilizationPct: 58, resetsAt: RESET } } });
  });
  it('no limit message is no level, never an empty account; a used-up week is full, a used-up session is not; only a 401 is a refusal', () => {
    expect(readSetupTokenOutput(answer(), NOW)).toEqual({ kind: 'no-level', reason: 'no-limit-message' });
    expect(readSetupTokenOutput('', NOW)).toEqual({ kind: 'no-level', reason: 'no-answer' });
    expect(readSetupTokenOutput(answer({ is_error: true, result: 'You’ve hit your weekly limit · resets 9am' }), NOW)).toMatchObject({ kind: 'level', snap: { sevenDay: { utilizationPct: 100, resetsAt: '' } } });
    for (const other of ['session', 'opus']) expect(readSetupTokenOutput(answer({ is_error: true, result: `You’ve hit your ${other} limit · resets 3pm` }), NOW)).toEqual({ kind: 'no-level', reason: 'another-limit' });
    expect(readSetupTokenOutput(DENIED, NOW)).toEqual({ kind: 'refused' });
    expect(readSetupTokenOutput(answer({ is_error: true, api_error_status: 403, result: 'API Error: 403' }), NOW).kind).toBe('no-level');
  });
});

describe('the call itself', () => {
  let dir: string; let log: string[]; let vault: Record<string, string>; let pairs: unknown;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'setup-token-')); log = [];
    vault = { claude_oauth_token_garden: 'made-up-garden-token', claude_oauth_token_pond: 'made-up-pond-token' };
    pairs = ['garden', 'pond'].map((accountId) => ({ accountId, vaultName: `claude_oauth_token_${accountId}` }));
  });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'account-setup-token.test cleanup' }); });
  /** Writes one line for each start (its arguments and sign-in variables), then prints `out`. */
  const reader = (out: string, binding?: () => string) => {
    const bin = path.join(dir, 'claude');
    fs.writeFileSync(path.join(dir, 'out'), out);
    fs.writeFileSync(bin, `#!/bin/sh\nprintf '%s|%s|%s|%s\\n' "$CLAUDE_CODE_OAUTH_TOKEN" "$ANTHROPIC_API_KEY" "$CLAUDE_CONFIG_DIR" "$*" >> "${dir}/calls"\ncat "${dir}/out"\n`);
    fs.chmodSync(bin, 0o755);
    return buildSetupTokenReader({
      run: { claudePath: () => bin, cwd: path.join(dir, 'empty'), env: () => ({ PATH: process.env.PATH, ANTHROPIC_API_KEY: 'made-up-paid-key', CLAUDE_CODE_OAUTH_TOKEN: 'made-up-global-token', CLAUDE_CONFIG_DIR: '/stored/login' }) },
      binding, pairs: () => pairs, readSecret: (name) => vault[name], admit: (work) => work(), wait: async () => {}, log: (m) => log.push(m),
    });
  };
  const calls = () => (fs.existsSync(path.join(dir, 'calls')) ? fs.readFileSync(path.join(dir, 'calls'), 'utf8').trim().split('\n').map((l) => l.split('|')) : []);

  it('two accounts at once each use their own token and nothing else; nothing stays behind for the next', async () => {
    const read = reader(`${HAIKU}\n${answer()}\n`);
    const both = await Promise.all([read('garden'), read('pond')]);
    expect(both.map((r) => r?.kind)).toEqual(['level', 'level']);
    expect(calls().map((c) => c[0]).sort()).toEqual(['made-up-garden-token', 'made-up-pond-token']);
    for (const [, paid, home, args] of calls()) { expect([paid, home]).toEqual(['', path.join(dir, 'empty')]); expect(args).not.toContain('made-up'); }
    expect(await read('meadow')).toBeNull();
    delete vault.claude_oauth_token_pond;
    expect(await read('pond')).toBeNull();
    expect(calls()).toHaveLength(2);
    expect(process.env.CLAUDE_CODE_OAUTH_TOKEN ?? '').not.toContain('made-up');
    expect(log.join('\n')).not.toContain('made-up');
  });

  it('a refused token is asked twice, then not again until the vault holds another one; a named account starts with a good one', async () => {
    let slot = 'orchard';
    const read = reader(DENIED, () => slot);
    expect(read.forSession('garden')).toBeNull();
    pairs = (pairs as object[]).map((row) => ({ ...row, startsSessions: true }));
    expect(read.forSession('garden')).toEqual({ token: 'made-up-garden-token', answered: false });
    expect(read.forSession('meadow')).toBeNull();
    expect(await read('garden')).toEqual({ kind: 'refused' });
    expect(await read('garden')).toEqual({ kind: 'refused' });
    expect(calls()).toHaveLength(2);
    expect(log).toHaveLength(1);
    expect(read.forSession('garden')).toEqual({ token: null, answered: false });
    expect(read.latestRefusalAt?.('garden')).toEqual(expect.any(Number));
    slot = 'vineyard';
    expect(read.latestRefusalAt?.('garden')).toBeNull();
    slot = 'orchard';
    expect(read.forSession('pond')).toEqual({ token: 'made-up-pond-token', answered: false });
    delete vault.claude_oauth_token_pond;
    expect(read.forSession('pond')).toEqual({ token: null, answered: false });
    vault.claude_oauth_token_garden = 'made-up-new-token';
    expect(read.latestRefusalAt?.('garden')).toBeNull();
    fs.writeFileSync(path.join(dir, 'out'), `${HAIKU}\n${answer()}\n`);
    expect((await read('garden'))?.kind).toBe('level');
    expect(read.forSession('garden')).toEqual({ token: 'made-up-new-token', answered: true });
    expect(read.latestAnswerAt?.('garden')).toEqual(expect.any(Number));
    vault.claude_oauth_token_garden = 'replacement';
    expect(read.latestAnswerAt?.('garden')).toBeNull();
    expect(calls().map((c) => c[0])).toEqual(['made-up-garden-token', 'made-up-garden-token', 'made-up-new-token']);
  });
});
