/**
 * Wiring — the antigravity-cli headless JOB lane end to end at the seams:
 *
 *   1. `buildHeadlessLaunch('antigravity-cli', …)` (the HEADLESS_BUILDERS row)
 *      produces the measured job shape: prompt on stdin via the /bin/sh
 *      wrapper, accept-edits + skip-permissions, HOME from `configHome`, every
 *      metered key cleared.
 *   2. SessionManager's headless spawn refuses an unsigned home BEFORE the
 *      build (agy would otherwise sit 60 s on a paste-the-code prompt) and
 *      passes the signed-in home as `configHome`. SessionManager's spawn path
 *      needs tmux, so this half is a source-order check, the same technique
 *      the grok-headless-source-tree gate is pinned with.
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { buildHeadlessLaunch } from '../../src/core/frameworkSessionLaunch.js';
import { AGY_FORBIDDEN_ENV_VARS } from '../../src/providers/adapters/antigravity-cli/policy.js';
import { agyIsolatedJobWrapperScript } from '../../src/providers/adapters/antigravity-cli/transport/agyHeadless.js';

describe('buildHeadlessLaunch(antigravity-cli)', () => {
  const spec = buildHeadlessLaunch('antigravity-cli', {
    binaryPath: '/opt/homebrew/bin/agy',
    prompt: 'run the nightly digest for topic 44867',
    configHome: '/Users/x/.instar/accounts/echo/antigravity-cli-1/toolless',
  } as Parameters<typeof buildHeadlessLaunch>[1]);

  it('feeds the prompt on stdin through the wrapper — never on argv', () => {
    // D25: the wrapper runs agy through `env -i` with only the allowlisted variables.
    expect(spec.argv.slice(0, 3)).toEqual(['/bin/sh', '-c', agyIsolatedJobWrapperScript()]);
    expect(spec.argv[2]).toContain('/usr/bin/env -i "$@"');
    expect(spec.argv[4]).toBe('/opt/homebrew/bin/agy');
    expect(spec.argv.join(' ')).not.toContain('nightly digest');
    expect(spec.argv).toContain('--input-format');
    expect(spec.argv[spec.argv.length - 1]).toBe('-p=');
  });

  it('can actually do work: accept-edits AND skip-permissions (accept-edits alone auto-denies commands)', () => {
    expect(spec.argv[spec.argv.indexOf('--mode') + 1]).toBe('accept-edits');
    expect(spec.argv).toContain('--dangerously-skip-permissions');
    expect(spec.argv).not.toContain('--sandbox');
  });

  it('never spends paid AI credits after the plan quota runs out', () => {
    expect(spec.argv[spec.argv.indexOf('--settings') + 1]).toBe('{"useG1Credits":false}');
  });

  it('HOME = the signed-in home; metered keys cleared; auto-update off', () => {
    expect(spec.envOverrides.HOME).toBe('/Users/x/.instar/accounts/echo/antigravity-cli-1/toolless');
    expect(spec.envOverrides.AGY_CLI_DISABLE_AUTO_UPDATE).toBe('true');
    for (const key of AGY_FORBIDDEN_ENV_VARS) expect(spec.envOverrides[key]).toBe('');
  });
});

describe('SessionManager headless spawn wiring for antigravity-cli', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../src/core/SessionManager.ts'), 'utf8');

  it('refuses an unsigned home by name, before the launch is built', () => {
    const guard = src.indexOf('agy-not-signed-in');
    const build = src.indexOf('const headlessSpec = buildHeadlessLaunch(headlessFramework');
    expect(guard).toBeGreaterThan(0);
    expect(build).toBeGreaterThan(guard);
    expect(src).toMatch(/agyJobHome && !agyHomeIsSignedIn\(agyJobHome\)/);
  });

  it('passes the signed-in home as configHome to the headless builder', () => {
    const build = src.indexOf('const headlessSpec = buildHeadlessLaunch(headlessFramework');
    const close = src.indexOf('});', build);
    expect(src.slice(build, close)).toContain('configHome: agyJobHome');
  });
});

describe('SessionManager antigravity placement (Helper 4 API, lane "job")', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../src/core/SessionManager.ts'), 'utf8');
  const server = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf8')
    + fs.readFileSync(path.join(__dirname, '../../src/commands/antigravityWiring.ts'), 'utf8');

  it('places before the framework is fixed, and fails over to the placed fallback framework', () => {
    const place = src.indexOf("this.antigravityPlacementResolver('job'");
    const fixed = src.indexOf('const headlessFramework = agyPlacement?.kind === \'fallback\'');
    expect(place).toBeGreaterThan(0);
    expect(fixed).toBeGreaterThan(place);
    // The walled-job refusal moved to agyCapacityWait.ts (AgyJobWalledError carries the
    // 'antigravity-accounts-walled' code); SessionManager throws it.
    expect(src).toContain('throw new AgyJobWalledError(agyPlacement.reasons, retryAtMs);');
    const err = fs.readFileSync(path.join(__dirname, '../../src/core/agyCapacityWait.ts'), 'utf8');
    expect(err).toContain("readonly code = 'antigravity-accounts-walled' as const;");
  });

  it('HOME = the placed account\'s configHome, else the default signed-in home', () => {
    // D1: jobs run in the slot's WORK home.
    expect(src).toMatch(/agyPlacement\?\.kind === 'antigravity' && agyPlacement\.configHome\s*\? agyHomeForPurpose\(agyPlacement\.configHome, 'work'\)\s*: resolveAgyHome\(this\.config\.projectName, 1, 'work'\)\)/);
  });

  it('a finished job that hit the quota wall walls the account it ran on', () => {
    expect(src).toContain("this.on('sessionComplete', (session: Session) => { this.onAgyJobComplete(session); });");
    const fn = src.slice(src.indexOf('private onAgyJobComplete'), src.indexOf('setCodexAccountHomesResolver(resolver'));
    expect(fn).toContain('classifyAgyJobOutput');
    expect(fn).toMatch(/kind === 'quota-exhausted'[\s\S]*wallAgyAccount\(antigravityQuotaGate\(\), run\.accountId/);
    expect(fn).toContain('SafeFsExecutor.safeRmSync');
    expect(fn).toContain('finishAgyPlacement(antigravityQuotaGate(), run.accountId, run.reservationId');
  });

  it('server wires the resolver to the live pool and the process-wide gate', () => {
    // requests-C §2: the decision runs inside the chosen-candidate identity loop.
    expect(server).toContain('sessionManager.setAntigravityPlacementResolver((lane, run) => confirmAgyChosenPlacement({');
    expect(server).toMatch(/place: \(exclude, excludeDefaultHome\) => \{[\s\S]{0,4000}decideAgyPlacement\(\{/);
    expect(server).toMatch(/accounts: subscriptionPool\.list\(\),[\s\S]{0,400}gate: antigravityQuotaGate\(\)/);
  });
});
