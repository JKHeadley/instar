/**
 * A revoked Antigravity account takes BOTH of its homes with it: the slot folder
 * (`<slot>/toolless` + `<slot>/tools`), whichever of them the pool row recorded.
 */
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { buildCooperativeWipe, isProtectedConfigHome, slotDeletionTarget } from '../../src/core/accountFollowMeCooperativeWipe.js';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ANTIGRAVITY_CLI_FRAMEWORK, CLAUDE_CODE_FRAMEWORK } from '../../src/core/frameworkFacts.js';

const slot = path.join(os.homedir(), '.instar', 'agents', 'a', '.instar', 'antigravity', '.antigravity-followme-acct1');

describe('slotDeletionTarget', () => {
  it('an Antigravity row that recorded the toolless home deletes the whole slot', () => {
    expect(slotDeletionTarget(path.join(slot, 'toolless'), ANTIGRAVITY_CLI_FRAMEWORK)).toBe(slot);
  });

  it('a row that recorded the work home or the slot itself also deletes the slot', () => {
    expect(slotDeletionTarget(path.join(slot, 'tools'), ANTIGRAVITY_CLI_FRAMEWORK)).toBe(slot);
    expect(slotDeletionTarget(slot, ANTIGRAVITY_CLI_FRAMEWORK)).toBe(slot);
  });

  it('an unrecognised Antigravity path is deleted exactly as recorded', () => {
    const odd = path.join(os.homedir(), 'custom-agy-home');
    expect(slotDeletionTarget(odd, ANTIGRAVITY_CLI_FRAMEWORK)).toBe(odd);
  });

  it('a home-named folder whose parent is not a slot is deleted as recorded, never its parent', () => {
    for (const p of [path.join(os.homedir(), 'projects', 'tools'), path.join(os.homedir(), 'work', 'toolless')]) {
      expect(slotDeletionTarget(p, ANTIGRAVITY_CLI_FRAMEWORK)).toBe(p);
    }
    const nested = path.join(slot, 'tools', 'tools');
    expect(slotDeletionTarget(nested, ANTIGRAVITY_CLI_FRAMEWORK)).toBe(nested);
  });

  it('a numbered slot folder is recognised too', () => {
    const numbered = path.join(os.homedir(), '.instar', 'antigravity-cli-2');
    expect(slotDeletionTarget(path.join(numbered, 'tools'), ANTIGRAVITY_CLI_FRAMEWORK)).toBe(numbered);
  });

  it('other frameworks are unchanged, even for a path that looks like a slot home', () => {
    const p = path.join(slot, 'toolless');
    expect(slotDeletionTarget(p, CLAUDE_CODE_FRAMEWORK)).toBe(p);
    expect(slotDeletionTarget('~/.claude-adriana', CLAUDE_CODE_FRAMEWORK)).toBe(path.join(os.homedir(), '.claude-adriana'));
  });

  it('a bare `toolless` under $HOME never widens to $HOME', () => {
    const p = path.join(os.homedir(), 'toolless');
    expect(slotDeletionTarget(p, ANTIGRAVITY_CLI_FRAMEWORK)).toBe(p);
    expect(isProtectedConfigHome(os.homedir())).toBe(true);
  });
});

describe('buildCooperativeWipe on a slot another account also uses', () => {
  let dir = '';
  afterEach(() => { if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-cleanup' }); });

  function setup(rows: Array<{ id: string; home: string; framework?: string; provider?: string }>) {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'afm-agy-slot-'));
    const pool = new SubscriptionPool({ stateDir: dir });
    for (const r of rows) {
      pool.addFixture({ id: r.id, nickname: r.id, email: `${r.id}@example.com`, provider: r.provider ?? 'google', framework: r.framework ?? ANTIGRAVITY_CLI_FRAMEWORK, configHome: r.home } as never);
    }
    const calls: Array<{ configHome: string; narrow?: boolean }> = [];
    const logs: string[] = [];
    const wipe = buildCooperativeWipe({
      pool, frameworkLogout: () => false, log: (m) => logs.push(m),
      deleteSlot: (a) => { calls.push({ configHome: a.configHome, narrow: a.narrow }); return true; },
    });
    const req = (id: string) => ({ accountId: id, accountEmail: `${id}@example.com`, targetMachineId: 'm', targetMachineNickname: 'm', provider: 'google', mandateId: 'MND-1' }) as never;
    return { wipe, calls, logs, req };
  }

  it('a slot only this account uses is widened (narrow not set)', () => {
    const { wipe, calls, req } = setup([{ id: 'a', home: path.join(slot, 'toolless') }]);
    wipe(req('a'));
    expect(calls).toEqual([{ configHome: path.join(slot, 'toolless'), narrow: undefined }]);
  });

  it('a slot another row also records is narrowed to the recorded home, and says so', () => {
    const { wipe, calls, logs, req } = setup([
      { id: 'a', home: path.join(slot, 'toolless') },
      { id: 'b', home: path.join(slot, 'tools') },
    ]);
    wipe(req('a'));
    expect(calls).toEqual([{ configHome: path.join(slot, 'toolless'), narrow: true }]);
    expect(logs.some((l) => l.includes('also holds account b'))).toBe(true);
  });

  it('a row of another framework whose home sits inside the slot also narrows it', () => {
    const { wipe, calls, req } = setup([
      { id: 'a', home: path.join(slot, 'toolless') },
      { id: 'c', home: path.join(slot, 'tools', 'nested-home'), framework: CLAUDE_CODE_FRAMEWORK, provider: 'anthropic' },
    ]);
    wipe(req('a'));
    expect(calls[0].narrow).toBe(true);
  });
});
