/**
 * E2E — the PermissionPromptAutoResolver is an ALWAYS-ON floor.
 *
 * Spec: docs/specs/framework-permission-prompt-robustness.md
 *
 * "Feature is alive" assertion for an always-on SAFETY FLOOR that has NO API route
 * and NO persisted `enabled` flag (so a full server-boot 200-vs-503 e2e does not
 * apply — there is nothing to 503). The aliveness contract here is: with a default
 * (empty) config the floor reads ON in two independent surfaces —
 *   1. the guard-posture map (`GET /guards` reads this) computes the key TRUE;
 *   2. a constructed resolver's `guardStatus()` reports `enabled: true`.
 * Only an explicit `emergencyDisable:true` turns it off — there is no stale-flag
 * trap that could leave a deployed agent silently unprotected.
 */

import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { makeTmuxTrustDriver } from '../../src/core/codexHookArm.js';
import { extractGuardPosture } from '../../src/monitoring/guardPosture.js';
import { PermissionPromptAutoResolver } from '../../src/monitoring/PermissionPromptAutoResolver.js';

// Run the standalone startup driver without creating a session or invoking a real CLI.
vi.mock('node:child_process', async (importOriginal) => ({
  ...await importOriginal<typeof import('node:child_process')>(),
  execFileSync: (_command: string, args: string[]) => args[0] === 'capture-pane'
    ? 'Hooks need review\n1. Review hooks\n2. Trust all and continue\n3. Continue without' : '',
}));

const KEY = 'monitoring.permissionPromptAutoResolver.enabled';

function noopDeps(emergencyDisabled = false) {
  return {
    sendKey: () => true,
    reCaptureTail: async () => null,
    isGenerating: () => false,
    appendAudit: () => {},
    earlierRows: () => [],
    now: () => Date.now(),
    emergencyDisabled: () => emergencyDisabled,
  };
}

describe('E2E — permission-prompt floor is alive by default', () => {
  it('guard posture computes the floor ON for a default config', () => {
    // A realistic config always has a `monitoring` block; the floor reads ON from
    // it with NO persisted `enabled` field (the no-stale-trap design).
    expect(extractGuardPosture({ monitoring: {} })[KEY]).toBe(true);
    // A bare `{}` has no monitoring block at all — the degenerate case — so it
    // adds no spurious floor key (consistent with the GuardPostureTripwire
    // "empty/garbage config ⇒ empty posture" robustness invariant).
    expect(extractGuardPosture({})[KEY]).toBeUndefined();
  });

  it('a constructed resolver reports guardStatus().enabled === true by default', () => {
    const resolver = new PermissionPromptAutoResolver(noopDeps());
    expect(resolver.guardStatus().enabled).toBe(true);
  });

  it('both surfaces agree the floor is OFF only on an explicit emergencyDisable', () => {
    expect(
      extractGuardPosture({
        monitoring: { permissionPromptAutoResolver: { emergencyDisable: true } },
      })[KEY],
    ).toBe(false);
    const resolver = new PermissionPromptAutoResolver(noopDeps(true));
    expect(resolver.guardStatus().enabled).toBe(false);
  });

  it('writes startup answers to the private project log and leaves the watcher log unchanged', () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'start-record-'));
    try {
      const watcher = path.join(home, 'logs', 'permission-prompt-resolver.jsonl');
      fs.mkdirSync(path.dirname(watcher));
      const previous = '{"outcome":"menu-gone"}\n';
      fs.writeFileSync(watcher, previous);
      makeTmuxTrustDriver({ tmuxPath: '/fixture/tmux', codexBinary: 'fixture' })({
        projectDir: home, codexHome: home, hooksJsonPath: path.join(home, 'hooks.json'),
      });
      const log = path.join(home, '.instar', 'logs', 'startup-answers.jsonl');
      const rows = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map(l => JSON.parse(l)) : [];
      expect(rows.map(r => [r.step, r.keySent, r.choice])).toEqual([
        ['start', 'Down', 'Trust all and continue'],
        ['start', 'Enter', 'Trust all and continue'],
      ]);
      expect(fs.readFileSync(watcher, 'utf8')).toBe(previous);
    } finally {
      SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/e2e/permission-prompt-floor-alive.test.ts:cleanup' });
    }
  });
});
