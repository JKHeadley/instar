/**
 * Unit — round-6/7 helper C pieces outside the gates:
 *   - D15 model pins (models.ts + the antigravity branch of validateModelId);
 *   - D22/D54/D56 ensureAgyHomes (followMe.ts);
 *   - D52/P7 the §3.3 CLI sign-in (signInHandOff.ts);
 *   - D45 the callable CLI /usage reading (cliUsage.ts).
 * Both sides of each decision.
 */
import { describe, it, expect, afterAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  agyModelKnown,
  configureAgyModelSnapshot,
  ensureAgyModelPinnable,
  makeAgyModelProbe,
  recordAgyModelSnapshot,
  resetAgyModelSnapshotForTests,
} from '../../src/providers/adapters/antigravity-cli/models.js';
import { validateModelId } from '../../src/core/topicProfileValidation.js';
import {
  agyHomeSignInBackoffMs,
  agyInstallSupport,
  ensureAgyHomes,
  type AgyAccountRow,
  type AgyHomeSweepState,
  type EnsureAgyHomesInput,
} from '../../src/providers/adapters/antigravity-cli/followMe.js';
import {
  agyTmuxSignInPanePorts,
  classifyAgyLoginMenu,
  findAgySignInUrl,
  redactAgySignInText,
  runAgyCliSignIn,
  type AgyCliSignInPorts,
} from '../../src/providers/adapters/antigravity-cli/signInHandOff.js';
import { agyCliUsageAgrees, parseAntigravityCliUsage, readAgyCliUsage, type AgyUsagePanePorts } from '../../src/providers/adapters/antigravity-cli/cliUsage.js';
import { configureAgySpawnGates } from '../../src/providers/adapters/antigravity-cli/admission.js';
import { cleanAgyReviewRun, markAgyReviewDone, markAgyReviewLive, snapshotAgyRuntime, sweepAgyReviewOrphans, trimAgyReviewRunLog } from '../../src/providers/adapters/antigravity-cli/reviewHomeCleanup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-r7-helpers-'));
afterAll(() => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'agy-r7-helpers-cleanup' }));
afterEach(() => { resetAgyModelSnapshotForTests(); configureAgySpawnGates(null); });

describe('D15 model pins', () => {
  const NEON = { id: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)' };
  const FLASH = { id: 'gemini-4-flash', label: 'Gemini 4 Flash' };

  it('no snapshot: a shape-valid id is accepted by the sync validator (nothing to compare against)', () => {
    expect(agyModelKnown('gemini-4-neon-high')).toBeNull();
    expect(validateModelId('gemini-4-neon-high', 'antigravity-cli')).toBeNull();
  });

  it('with a snapshot: a listed id passes, an unlisted one is refused by the validator with a plain reason', () => {
    recordAgyModelSnapshot([NEON]);
    expect(validateModelId('gemini-4-neon-high', 'antigravity-cli')).toBeNull();
    const err = validateModelId('gemini-9-imaginary', 'antigravity-cli');
    expect(err).toMatchObject({ field: 'model', failure: 'off-enum' });
  });

  it('a pin missing from the snapshot gets ONE fresh probe; present then → ok', async () => {
    const probe = vi.fn(async () => [NEON, FLASH]);
    configureAgyModelSnapshot({ probe });
    recordAgyModelSnapshot([NEON]);
    expect(await ensureAgyModelPinnable('gemini-4-neon-high')).toEqual({ ok: true, fromFreshProbe: false });
    expect(probe).not.toHaveBeenCalled();
    expect(await ensureAgyModelPinnable('gemini-4-flash')).toEqual({ ok: true, fromFreshProbe: true });
    expect(probe).toHaveBeenCalledTimes(1);
    expect(agyModelKnown('gemini-4-flash')).toBe(true);
  });

  it('still missing after the fresh probe → refused, naming what Antigravity offers', async () => {
    configureAgyModelSnapshot({ probe: async () => [NEON] });
    const r = await ensureAgyModelPinnable('gemini-9-imaginary');
    expect(r).toMatchObject({ ok: false, failure: 'not-in-model-list' });
    expect(r.ok === false && r.reason).toContain('gemini-4-neon-high');
  });

  it('an unreadable list and no snapshot → refused as unreadable, never accepted blind', async () => {
    configureAgyModelSnapshot({ probe: async () => { throw new Error('agy down'); } });
    expect(await ensureAgyModelPinnable('gemini-4-neon-high')).toMatchObject({ ok: false, failure: 'model-list-unreadable' });
  });

  it('the snapshot persists 0600 and is reloaded', () => {
    const file = path.join(root, 'snap', 'agy-models.json');
    configureAgyModelSnapshot({ file });
    recordAgyModelSnapshot([NEON]);
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    configureAgyModelSnapshot({ file });
    expect(agyModelKnown('gemini-4-neon-high')).toBe(true);
  });

  it('D24: the model-list probe never runs an unverified binary (gates configured, nothing accepted)', async () => {
    configureAgySpawnGates({ agentId: 't', instarMcpServers: [], launchPath: () => '/x', machineDir: path.join(root, 'empty-machine'), repair: () => undefined });
    expect(await makeAgyModelProbe('/not/accepted/agy', path.join(root, 'h'))()).toEqual([]);
  });
});

describe('D56 ensureAgyHomes (+ D22 follow-me, D54 platforms)', () => {
  const row = (id: string, email: string, configHome: string): AgyAccountRow => ({ id, email, framework: 'antigravity-cli', configHome });
  const base = (over: Partial<EnsureAgyHomesInput> = {}): EnsureAgyHomesInput => ({
    agentId: 'echo', localRows: [], peerRows: [], enabled: true, platform: 'darwin', homedir: '/Users/me', nowMs: 1_000_000_000,
    state: {}, isSignedIn: () => false, addFollowMeRow: (plan, peer) => ({ ...peer, configHome: plan.configHome }),
    ensureBrowserProfile: async () => true, startSignIn: async () => true, repair: () => undefined, ...over,
  });

  it('walks every slot and BOTH purposes, starting the sign-in only for a home without a login', async () => {
    const started: string[] = [];
    const r = await ensureAgyHomes(base({
      localRows: [row('a', 'a@x.com', '/s/antigravity-cli-1/toolless'), row('b', 'b@x.com', '/s/antigravity-cli-2/toolless')],
      isSignedIn: (h) => h.endsWith('toolless'),
      startSignIn: async (_r, home, purpose) => { started.push(`${purpose}:${home}`); return true; },
    }));
    expect(r.checked).toBe(4);
    expect(started).toEqual(['work:/s/antigravity-cli-1/tools', 'work:/s/antigravity-cli-2/tools']);
  });

  it('dedupes per home with a back-off of 1 h doubling to 24 h', async () => {
    expect([1, 2, 3, 5, 6, 9].map(agyHomeSignInBackoffMs)).toEqual([1, 2, 4, 16, 24, 24].map((h) => h * 3_600_000));
    const state: AgyHomeSweepState = {};
    const start = vi.fn(async () => false);
    const input = (nowMs: number) => base({ localRows: [row('a', 'a@x.com', '/s/antigravity-cli-1/toolless')], isSignedIn: (h) => h.endsWith('toolless'), startSignIn: start, state, nowMs });
    await ensureAgyHomes(input(0));
    expect(start).toHaveBeenCalledTimes(1);
    expect((await ensureAgyHomes(input(30 * 60_000))).skippedBackoff).toEqual(['/s/antigravity-cli-1/tools']);
    await ensureAgyHomes(input(61 * 60_000));
    expect(start).toHaveBeenCalledTimes(2);
    expect((await ensureAgyHomes(input(61 * 60_000 + 90 * 60_000))).skippedBackoff).toHaveLength(1); // now 2 h
    expect(state['/s/antigravity-cli-1/tools']!.failures).toBe(2);
  });

  it('D22: a peer account missing here gets a follow-me slot and is SIGNED IN (no offer); one already here is not duplicated', async () => {
    const started: string[] = [];
    const r = await ensureAgyHomes(base({
      localRows: [row('a', 'a@x.com', '/s/antigravity-cli-1/toolless')],
      peerRows: [row('a-peer', 'A@x.com', '/peer/a'), row('b', 'b@x.com', '/peer/b'), { id: 'c', email: 'c@x.com', framework: 'claude-code', configHome: '/c' }],
      isSignedIn: (h) => h.startsWith('/s/'),
      startSignIn: async (_r, home) => { started.push(home); return true; },
    }));
    expect(r.addedFollowMe).toEqual(['b']);
    expect(started).toEqual(['/Users/me/.antigravity-followme-b/toolless', '/Users/me/.antigravity-followme-b/tools']);
  });

  it('D54: the browser profile comes first; no profile yet → the agy sign-in is not started', async () => {
    const start = vi.fn(async () => true);
    await ensureAgyHomes(base({ localRows: [row('a', 'a@x.com', '/s/antigravity-cli-1/toolless')], ensureBrowserProfile: async () => false, startSignIn: start }));
    expect(start).not.toHaveBeenCalled();
  });

  it('D54: no install path on this platform → one "not installable here" repair, no owner ask, nothing started', async () => {
    expect(agyInstallSupport('darwin')).toBe('brew-cask');
    expect(agyInstallSupport('linux')).toBe('none');
    const repairs: string[] = [];
    const start = vi.fn(async () => true);
    const r = await ensureAgyHomes(base({ platform: 'win32', localRows: [row('a', 'a@x.com', '/s/antigravity-cli-1/toolless')], repair: (i) => repairs.push(i.key), startSignIn: start }));
    expect(r.notInstallable).toBe(true);
    expect(repairs).toEqual(['antigravity-not-installable:win32']);
    expect(start).not.toHaveBeenCalled();
  });

  it('D59: a machine where antigravity-cli is not enabled does nothing', async () => {
    const start = vi.fn(async () => true);
    expect((await ensureAgyHomes(base({ enabled: false, localRows: [row('a', 'a@x.com', '/s/antigravity-cli-1/toolless')], startSignIn: start }))).checked).toBe(0);
    expect(start).not.toHaveBeenCalled();
  });
});

describe('§3.3 CLI sign-in (D52 recorded identity, P7 pane cleared + killed, code never logged)', () => {
  const URL = 'https://accounts.google.com/o/oauth2/auth?client_id=1&state=abcSTATE123&code_challenge=xyz';
  const CODE = '4/0AeanS0aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789';

  function ports(over: Partial<AgyCliSignInPorts> = {}): AgyCliSignInPorts & { logs: string[]; events: string[]; owner: unknown[]; repairs: unknown[] } {
    let signedIn = false;
    const logs: string[] = [];
    const events: string[] = [];
    const owner: unknown[] = [];
    const repairs: unknown[] = [];
    let t = 0;
    return {
      logs, events, owner, repairs,
      startPane: async (name, argv, env) => { events.push(`start:${name}:${argv.join(' ')}:${env.HOME}`); },
      capture: async () => `Sign in with Google:\n${URL.slice(0, 40)}\n${URL.slice(40)}\nPaste the code:`,
      typeSecret: async (_n, text) => { events.push(`type:${text === CODE ? 'CODE' : text}`); signedIn = true; },
      pressEnter: async (name) => { events.push(`enter:${name}`); },
      clearAndKill: async (name) => { events.push(`clear-kill:${name}`); },
      obtainCode: async () => ({ kind: 'code', code: CODE }),
      verifyIdentity: async () => 'match',
      isSignedIn: () => signedIn,
      raiseOwnerItem: (i) => owner.push(i),
      repair: (i) => repairs.push(i),
      onSignedIn: (h) => events.push(`manifest:${h}`),
      log: (l) => logs.push(l),
      sleep: async () => undefined,
      now: () => (t += 1_000),
      ...over,
    };
  }
  const input = (p: AgyCliSignInPorts) => ({ bin: '/agy', home: '/s/antigravity-cli-1/tools', accountId: 'a1', recordedEmail: 'owner@x.com', cwd: '/s/signin', ports: p, baseEnv: { PATH: '/bin', SECRET_KEY: 'AIza-should-not-pass' } });

  it('signs in as the recorded account, types the code, then clears and kills the pane before verifying', async () => {
    const p = ports();
    expect(await runAgyCliSignIn(input(p))).toEqual({ ok: true });
    expect(p.events[0]).toMatch(/^start:agy-signin-a1:\/agy --settings \{"useG1Credits":false\}:\/s\/antigravity-cli-1\/tools$/);
    expect(p.events).toEqual([p.events[0], 'type:CODE', 'clear-kill:agy-signin-a1', 'manifest:/s/antigravity-cli-1/tools']);
    expect(p.logs.join('\n')).not.toContain(CODE);
    expect(p.logs.join('\n')).not.toContain('abcSTATE123');
  });

  it('a physical step raises ONE owner item with one action, and still clears and kills the pane', async () => {
    const p = ports({ obtainCode: async () => ({ kind: 'physical-step', action: 'Tap "Yes" on your phone', url: 'https://example.com/approve' }) });
    expect(await runAgyCliSignIn(input(p))).toMatchObject({ ok: false, step: 'physical-step' });
    expect(p.owner).toEqual([{ key: 'antigravity-signin:a1', title: 'Antigravity sign-in for owner@x.com needs you', action: 'Tap "Yes" on your phone', url: 'https://example.com/approve' }]);
    expect(p.events).toContain('clear-kill:agy-signin-a1');
    expect(p.repairs).toEqual([]);
  });

  it('agent-fixable failures go to the repair queue, never the owner, with no secret in the detail', async () => {
    const p = ports({ obtainCode: async () => ({ kind: 'failed', detail: `page returned ${CODE}` }) });
    const r = await runAgyCliSignIn(input(p));
    expect(r).toMatchObject({ ok: false, step: 'code' });
    expect(JSON.stringify(p.repairs)).not.toContain(CODE);
    expect(JSON.stringify(r)).not.toContain(CODE);
    expect(p.owner).toEqual([]);
  });

  it('a home that signs in as another account is refused (D52) after the pane is cleared', async () => {
    const p = ports({ verifyIdentity: async () => 'mismatch' });
    expect(await runAgyCliSignIn(input(p))).toMatchObject({ ok: false, step: 'identity' });
    expect(p.events).toContain('clear-kill:agy-signin-a1');
    expect(p.events.some((e) => e.startsWith('manifest:'))).toBe(false);
  });

  it('no sign-in link before the deadline → repair, pane still killed', async () => {
    const p = ports({ capture: async () => 'loading…' });
    expect(await runAgyCliSignIn({ ...input(p), timeoutMs: 5_000 })).toMatchObject({ ok: false, step: 'no-url' });
    expect(p.events).toContain('clear-kill:agy-signin-a1');
  });

  // Captured live from agy 1.5.21 in a fresh, signed-out home (2026-12-02, no OAuth; redacted shape).
  const LOGIN_MENU = [
    '     ▄▀▀▄',
    ' Welcome to the Antigravity CLI. You are currently not signed in.',
    ' Select login method:',
    ' > 1. Google OAuth',
    '   2. Use a Google Cloud project',
    '   ↑/↓ Navigate · enter Select',
  ].join('\n');

  it('classifies agy\'s login-method menu: Google OAuth highlighted, anything else fails closed, no menu = null', () => {
    expect(classifyAgyLoginMenu(LOGIN_MENU)).toBe('google-oauth-selected');
    expect(classifyAgyLoginMenu(LOGIN_MENU.replace(' > 1. Google OAuth', '   1. Google OAuth').replace('   2. Use', ' > 2. Use'))).toBe('other-selected');
    expect(classifyAgyLoginMenu(LOGIN_MENU.replace(' > 1. Google OAuth', '   1. Google OAuth'))).toBe('other-selected');
    expect(classifyAgyLoginMenu(LOGIN_MENU.replace('Google OAuth', 'Google OAuth (beta)'))).toBe('other-selected');
    // Identity 741c4a91: ambiguous screens never authorise the Enter.
    expect(classifyAgyLoginMenu(LOGIN_MENU.replace('   2. Use', ' > 2. Use'))).toBe('other-selected'); // both highlighted
    expect(classifyAgyLoginMenu(`${LOGIN_MENU.replace(' > 1. Google OAuth', '   1. Google OAuth')}\n > 1. Google OAuth`)).toBe('other-selected'); // OAuth highlight outside the block
    expect(classifyAgyLoginMenu(`${LOGIN_MENU}\n > 1. Google OAuth`)).toBe('other-selected'); // extra highlight outside the block
    expect(classifyAgyLoginMenu(` > 1. Google OAuth\n${LOGIN_MENU}`)).toBe('other-selected'); // highlight ABOVE the header
    // Identity 1eec04e3: only the full observed two-row block counts.
    expect(classifyAgyLoginMenu(' Select login method:\n > 1. Google OAuth')).toBe('other-selected'); // one-row partial frame
    expect(classifyAgyLoginMenu(LOGIN_MENU.replace('   2. Use a Google Cloud project', '   2. Use a Google Cloud project\n   3. Use an API key'))).toBe('other-selected'); // unexpected third row
    expect(classifyAgyLoginMenu(LOGIN_MENU.replace('   2. Use a Google Cloud project', '   2. Something else'))).toBe('other-selected'); // changed second row
    expect(classifyAgyLoginMenu(`${LOGIN_MENU}\n${LOGIN_MENU}`)).toBe('other-selected'); // two menu blocks
    expect(classifyAgyLoginMenu(' Select login method:\n something else')).toBe('other-selected'); // header with no option rows
    expect(classifyAgyLoginMenu('loading…')).toBeNull();
    expect(classifyAgyLoginMenu(`Sign in with Google:\n${URL}`)).toBeNull();
  });

  it('answers the login-method menu with ONE Enter, then signs in through the link it shows', async () => {
    let entered = false;
    const p = ports({ capture: async () => (entered ? `Sign in with Google:\n${URL}\nPaste the code:` : LOGIN_MENU) });
    const base = p.pressEnter;
    p.pressEnter = async (n) => { entered = true; await base(n); };
    expect(await runAgyCliSignIn(input(p))).toEqual({ ok: true });
    expect(p.events.filter((e) => e.startsWith('enter:'))).toEqual(['enter:agy-signin-a1']);
    expect(p.events.indexOf('enter:agy-signin-a1')).toBeLessThan(p.events.indexOf('type:CODE'));
  });

  it('a menu still showing after the one Enter is never answered again (bounded by the deadline → no-url)', async () => {
    const p = ports({ capture: async () => LOGIN_MENU });
    expect(await runAgyCliSignIn({ ...input(p), timeoutMs: 5_000 })).toMatchObject({ ok: false, step: 'no-url' });
    expect(p.events.filter((e) => e.startsWith('enter:'))).toHaveLength(1);
    expect(p.events).toContain('clear-kill:agy-signin-a1');
  });

  it('a menu with another choice highlighted fails closed (login-menu): no Enter, no code, pane killed', async () => {
    const p = ports({ capture: async () => LOGIN_MENU.replace(' > 1. Google OAuth', '   1. Google OAuth').replace('   2. Use', ' > 2. Use') });
    expect(await runAgyCliSignIn(input(p))).toMatchObject({ ok: false, step: 'login-menu' });
    expect(p.events.some((e) => e.startsWith('enter:') || e.startsWith('type:'))).toBe(false);
    expect(p.events).toContain('clear-kill:agy-signin-a1');
  });

  it('an unknown login menu (unrecognised item highlighted, or no highlight) fails closed: no Enter, no code', async () => {
    for (const screen of [
      LOGIN_MENU.replace(' > 1. Google OAuth', ' > 1. Sign in with an API key'),
      LOGIN_MENU.replace(' > 1. Google OAuth', '   1. Google OAuth'),
    ]) {
      const p = ports({ capture: async () => screen });
      expect(await runAgyCliSignIn(input(p))).toMatchObject({ ok: false, step: 'login-menu' });
      expect(p.events.some((e) => e.startsWith('enter:') || e.startsWith('type:'))).toBe(false);
      expect(p.events).toContain('clear-kill:agy-signin-a1');
    }
  });

  it('after the one Enter, a no-highlight transition frame does not fail a good choice', async () => {
    let entered = false; let frame = 0;
    const p = ports({ capture: async () => {
      if (!entered) return LOGIN_MENU;
      frame += 1;
      return frame === 1 ? LOGIN_MENU.replace(' > 1. Google OAuth', '   1. Google OAuth') : `Sign in with Google:\n${URL}\nPaste the code:`;
    } });
    const base = p.pressEnter;
    p.pressEnter = async (n) => { entered = true; await base(n); };
    expect(await runAgyCliSignIn(input(p))).toEqual({ ok: true });
    expect(p.events.filter((e) => e.startsWith('enter:'))).toHaveLength(1);
  });

  it('a single partly drawn frame (header, no highlight yet) is not a verdict; the next full frame is answered', async () => {
    let frame = 0; let entered = false;
    const p = ports({ capture: async () => {
      if (entered) return `Sign in with Google:\n${URL}\nPaste the code:`;
      frame += 1;
      return frame === 1 ? ' Welcome to the Antigravity CLI. You are currently not signed in.\n Select login method:' : LOGIN_MENU;
    } });
    const base = p.pressEnter;
    p.pressEnter = async (n) => { entered = true; await base(n); };
    expect(await runAgyCliSignIn(input(p))).toEqual({ ok: true });
    expect(p.events.filter((e) => e.startsWith('enter:'))).toEqual(['enter:agy-signin-a1']);
  });

  it('a frame with BOTH options highlighted never gets an Enter (login-menu after two frames)', async () => {
    const p = ports({ capture: async () => LOGIN_MENU.replace('   2. Use', ' > 2. Use') });
    expect(await runAgyCliSignIn(input(p))).toMatchObject({ ok: false, step: 'login-menu' });
    expect(p.events.some((e) => e.startsWith('enter:') || e.startsWith('type:'))).toBe(false);
  });

  it('a Google OAuth highlight outside a VALID menu block never gets an Enter (only the outside-block rule can reject it)', async () => {
    const p = ports({ capture: async () => `${LOGIN_MENU}\n > 1. Google OAuth` });
    expect(await runAgyCliSignIn(input(p))).toMatchObject({ ok: false, step: 'login-menu' });
    expect(p.events.some((e) => e.startsWith('enter:') || e.startsWith('type:'))).toBe(false);
  });

  it('a one-row partial frame (only "> 1. Google OAuth" drawn) gets no Enter; the next full frame does', async () => {
    let frame = 0; let entered = false;
    const p = ports({ capture: async () => {
      if (entered) return `Sign in with Google:\n${URL}\nPaste the code:`;
      frame += 1;
      return frame === 1 ? ' Select login method:\n > 1. Google OAuth' : LOGIN_MENU;
    } });
    const base = p.pressEnter;
    p.pressEnter = async (n) => { expect(frame).toBe(2); entered = true; await base(n); };
    expect(await runAgyCliSignIn(input(p))).toEqual({ ok: true });
    expect(p.events.filter((e) => e.startsWith('enter:'))).toHaveLength(1);
  });

  it('a menu with an unexpected third option never gets an Enter', async () => {
    const p = ports({ capture: async () => LOGIN_MENU.replace('   2. Use a Google Cloud project', '   2. Use a Google Cloud project\n   3. Use an API key') });
    expect(await runAgyCliSignIn(input(p))).toMatchObject({ ok: false, step: 'login-menu' });
    expect(p.events.some((e) => e.startsWith('enter:') || e.startsWith('type:'))).toBe(false);
  });

  it('the pane env is the D25 allowlist (a stray key never reaches agy)', async () => {
    let seen: NodeJS.ProcessEnv = {};
    const p = ports({ startPane: async (_n, _a, env) => { seen = env; } });
    await runAgyCliSignIn(input(p));
    expect(seen.SECRET_KEY).toBeUndefined();
    expect(seen.HOME).toBe('/s/antigravity-cli-1/tools');
  });

  it('P11 tmux ports: the code travels on load-buffer STDIN only, the pane runs agy through env -i with no INSTAR_*', async () => {
    const calls: Array<{ args: readonly string[]; stdin?: string }> = [];
    const ports = agyTmuxSignInPanePorts({ exec: async (args, stdin) => { calls.push({ args, stdin }); return ''; } });
    await ports.startPane('agy-signin-a1', ['/agy', '--settings', '{"useG1Credits":false}'], { PATH: '/bin', HOME: '/h', INSTAR_AUTH_TOKEN: 'tok-secret', RANDOM_KEY: 'AIza' }, '/cwd');
    await ports.typeSecret('agy-signin-a1', CODE);
    await ports.pressEnter('agy-signin-a1');
    await ports.clearAndKill('agy-signin-a1');
    const argvText = calls.map((c) => c.args.join(' ')).join('\n');
    expect(argvText).not.toContain(CODE);
    expect(argvText).not.toContain('tok-secret');
    expect(argvText).not.toContain('AIza');
    expect(argvText).not.toMatch(/INSTAR_/);
    const start = calls[0]!.args;
    expect(start.slice(0, 4)).toEqual(['new-session', '-d', '-s', 'agy-signin-a1']);
    expect(start).toContain('HOME=/h');
    expect(start[start.length - 1]).toContain('exec /usr/bin/env -i');
    expect(calls.map((c) => c.args[0])).toEqual(['new-session', 'load-buffer', 'paste-buffer', 'send-keys', 'send-keys', 'clear-history', 'kill-session']);
    expect(calls[4]).toEqual({ args: ['send-keys', '-t', '=agy-signin-a1:', 'Enter'], stdin: undefined });
    expect(calls[1]).toEqual({ args: ['load-buffer', '-b', 'agy-signin-agy-signin-a1', '-'], stdin: CODE });
    expect(calls[2]!.args).toContain('-d');
    expect(calls.find((c) => c.args[0] === 'send-keys')!.args).toEqual(['send-keys', '-t', '=agy-signin-a1:', 'Enter']);
  });

  it('redaction and link finding', () => {
    expect(redactAgySignInText(`code ${CODE} and ${URL}`)).not.toMatch(/4\/0Aean|abcSTATE123|xyz$/);
    expect(findAgySignInUrl(`x\n${URL.slice(0, 30)}\n${URL.slice(30)}\ny`)).toBe(URL);
    expect(findAgySignInUrl('nothing')).toBeNull();
  });
});

describe('D45 callable CLI /usage reading', () => {
  const PANEL = [
    'owner@x.com (Google AI Pro)',
    '└ Models & Quota',
    '  Account: owner@x.com',
    'GEMINI MODELS',
    '  Weekly Limit Remaining',
    '    [██████░] 80.00%',
    '    Refreshes in 6d 22h 44m',
    '  Five Hour Limit Remaining',
    '    [██████░] 55.50%',
    '    Refreshes in 3h 44m',
  ].join('\n');

  function pane(text: string | (() => string)): AgyUsagePanePorts & { calls: string[] } {
    const calls: string[] = [];
    return {
      calls,
      start: async (name, argv, env, cwd) => { calls.push(`start:${argv.join(' ')}:${env.HOME}:${path.basename(cwd)}`); },
      sendKeys: async (_n, keys) => { calls.push(`keys:${keys.join(',')}`); },
      capture: async () => (typeof text === 'function' ? text() : text),
      kill: async () => { calls.push('kill'); },
      sleep: async () => undefined,
    };
  }
  let t = 0;
  const now = () => (t += 1_000);
  const slotDir = path.join(root, 'usage-slot');

  it('reads the panel for the recorded account, with useG1Credits off, and always kills the pane', async () => {
    const p = pane(PANEL);
    const r = await readAgyCliUsage({ bin: '/agy', home: path.join(slotDir, 'toolless'), slotDir, accountId: 'a1', expectedEmail: 'owner@x.com', binaryVerified: true, ports: p, baseEnv: { PATH: '/bin', X_KEY: 'AIza' }, now });
    expect(r.ok).toBe(true);
    expect(r.ok && r.reading.groups.gemini?.weekly?.remainingPct).toBe(80);
    expect(r.ok && r.snapshot.source).toBe('antigravity-cli-usage');
    expect(p.calls[0]).toContain('"useG1Credits":false');
    expect(p.calls[0]).toContain(':usage-cwd');
    expect(p.calls).toContain('keys:/usage,Enter');
    expect(p.calls[p.calls.length - 1]).toBe('kill');
  });

  it('refuses an unverified binary without launching anything (D24)', async () => {
    const p = pane(PANEL);
    expect(await readAgyCliUsage({ bin: '/agy', home: '/h', slotDir, accountId: 'a1', expectedEmail: 'owner@x.com', binaryVerified: false, ports: p })).toEqual({ ok: false, reason: 'binary-unverified' });
    expect(p.calls).toEqual([]);
  });

  it('another account in the panel, a signed-out pane, or no panel before the deadline are refusals', async () => {
    const common = { bin: '/agy', home: '/h', slotDir, accountId: 'a1', binaryVerified: true, now, timeoutMs: 5_000 };
    expect(await readAgyCliUsage({ ...common, expectedEmail: 'other@x.com', ports: pane(PANEL) })).toMatchObject({ ok: false, reason: 'wrong-identity' });
    expect(await readAgyCliUsage({ ...common, expectedEmail: 'owner@x.com', ports: pane('Please sign in at accounts.google.com') })).toMatchObject({ ok: false, reason: 'signed-out' });
    const p = pane('agy is starting…');
    expect(await readAgyCliUsage({ ...common, expectedEmail: 'owner@x.com', ports: p })).toMatchObject({ ok: false });
    expect(p.calls[p.calls.length - 1]).toBe('kill');
  });

  it('agyCliUsageAgrees: within 1 point on every shared window agrees; more, or nothing shared, does not', () => {
    const page = parseAntigravityCliUsage(PANEL, 'owner@x.com');
    const near = parseAntigravityCliUsage(PANEL.replace('80.00%', '79.20%'), 'owner@x.com');
    const far = parseAntigravityCliUsage(PANEL.replace('55.50%', '53.00%'), 'owner@x.com');
    if (!page.ok || !near.ok || !far.ok) throw new Error('fixture did not parse');
    expect(agyCliUsageAgrees(page, near)).toBe(true);
    expect(agyCliUsageAgrees(page, far)).toBe(false);
    expect(agyCliUsageAgrees(page, near, 'claude-gpt')).toBe(false);
  });
});

describe('D73: a review leaves no payload text in the toolless home', () => {
  const PAYLOAD = 'PAYLOAD-MARKER-7c1e spec text that must not persist';
  function home(): { home: string; st: string; ws: string } {
    const h = path.join(root, `cleanup-${Math.random().toString(16).slice(2)}`, 'toolless');
    const st = path.join(h, '.gemini', 'antigravity-cli');
    for (const d of ['conversations', 'brain/old', 'implicit', 'annotations', 'presence']) fs.mkdirSync(path.join(st, d), { recursive: true });
    fs.writeFileSync(path.join(st, 'antigravity-oauth-token'), '');
    fs.writeFileSync(path.join(st, 'conversations', 'old.db'), 'earlier conversation');
    fs.writeFileSync(path.join(st, 'implicit', 'old.pb'), 'earlier');
    fs.writeFileSync(path.join(st, 'history.jsonl'), '{"display":"earlier","timestamp":1,"workspace":"/elsewhere"}\n');
    const ws = path.join(path.dirname(h), 'review-work', 'pass-1');
    fs.mkdirSync(ws, { recursive: true });
    return { home: h, st, ws };
  }
  function fakeRun(st: string, ws: string, id: string): void {
    fs.writeFileSync(path.join(st, 'conversations', `${id}.db`), PAYLOAD);
    fs.writeFileSync(path.join(st, 'conversations', `${id}.db-wal`), PAYLOAD);
    fs.mkdirSync(path.join(st, 'brain', id), { recursive: true });
    fs.writeFileSync(path.join(st, 'brain', id, 'task.md'), PAYLOAD);
    fs.writeFileSync(path.join(st, 'implicit', 'new-entry.pb'), PAYLOAD);
    fs.writeFileSync(path.join(st, 'annotations', `${id}.pbtxt`), PAYLOAD);
    fs.writeFileSync(path.join(st, 'presence', `${id}.lock`), '');
    fs.appendFileSync(path.join(st, 'history.jsonl'), `${JSON.stringify({ display: PAYLOAD, timestamp: 2, workspace: ws })}\n`);
  }
  const grepHome = (dir: string): string[] => {
    const hits: string[] = [];
    const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name !== 'antigravity-oauth-token' && fs.readFileSync(p, 'utf8').includes('PAYLOAD-MARKER')) hits.push(p); } };
    walk(dir);
    return hits;
  };

  it('with the reported conversation id: that conversation, its new implicit entries and its history lines go; earlier state stays', () => {
    const { home: h, st, ws } = home();
    const snap = snapshotAgyRuntime(h);
    fakeRun(st, ws, 'conv-1');
    const r = cleanAgyReviewRun({ home: h, snapshot: snap, conversationId: 'conv-1', workspace: ws });
    expect(grepHome(h)).toEqual([]);
    expect(r.historyLinesTrimmed).toBe(1);
    expect(fs.existsSync(path.join(st, 'conversations', 'old.db'))).toBe(true);
    expect(fs.existsSync(path.join(st, 'implicit', 'old.pb'))).toBe(true);
    expect(fs.readFileSync(path.join(st, 'history.jsonl'), 'utf8')).toContain('/elsewhere');
    expect(fs.existsSync(path.join(st, 'antigravity-oauth-token'))).toBe(true);
  });

  it('without an id (a failed run): what appeared since the snapshot goes', () => {
    const { home: h, st, ws } = home();
    const snap = snapshotAgyRuntime(h);
    fakeRun(st, ws, 'conv-2');
    cleanAgyReviewRun({ home: h, snapshot: snap, conversationId: null, workspace: ws });
    expect(grepHome(h)).toEqual([]);
    expect(fs.existsSync(path.join(st, 'brain', 'old'))).toBe(true);
  });

  it('an unsafe conversation id is never used as a path', () => {
    const { home: h, st, ws } = home();
    const snap = snapshotAgyRuntime(h);
    fakeRun(st, ws, 'conv-3');
    cleanAgyReviewRun({ home: h, snapshot: snap, conversationId: '../../etc', workspace: ws });
    expect(grepHome(h)).toEqual([]); // falls back to the snapshot diff
  });
});

describe('D86 orphan sweep (a killed pass) and P15 run-log trim', () => {
  const slotOf = () => {
    const slotDir = path.join(root, `sweep-${Math.random().toString(16).slice(2)}`);
    const st = path.join(slotDir, 'toolless', '.gemini', 'antigravity-cli');
    fs.mkdirSync(path.join(st, 'conversations'), { recursive: true });
    fs.writeFileSync(path.join(st, 'antigravity-oauth-token'), '');
    fs.writeFileSync(path.join(st, 'settings.json'), '{}');
    return { slotDir, st };
  };
  const NOW = Date.now() + 2 * 3_600_000;

  it('a killed pass (dead marker) is swept: workspace, tmp and the home\'s conversation data; login and settings stay', () => {
    const { slotDir, st } = slotOf();
    fs.mkdirSync(path.join(slotDir, 'review-work', 'p1'), { recursive: true });
    fs.mkdirSync(path.join(slotDir, 'review-tmp', 'p1'), { recursive: true });
    fs.mkdirSync(path.join(slotDir, 'review-live'), { recursive: true });
    fs.writeFileSync(path.join(slotDir, 'review-live', 'p1.json'), JSON.stringify({ pid: 999_999_999 }));
    fs.writeFileSync(path.join(st, 'conversations', 'x.db'), 'PAYLOAD');
    fs.writeFileSync(path.join(st, 'history.jsonl'), '{"display":"PAYLOAD"}\n');
    const r = sweepAgyReviewOrphans({ slotDir, nowMs: NOW });
    expect(r.removedPasses.sort()).toEqual(['review-tmp/p1', 'review-work/p1']);
    expect(r.removedConversationEntries).toEqual(['antigravity-cli/conversations/x.db']);
    expect(r.historyCleared).toBe(true);
    expect(fs.readFileSync(path.join(st, 'history.jsonl'), 'utf8')).toBe('');
    expect(fs.existsSync(path.join(st, 'antigravity-oauth-token'))).toBe(true);
    expect(fs.existsSync(path.join(st, 'settings.json'))).toBe(true);
    expect(fs.readdirSync(path.join(slotDir, 'review-live'))).toEqual([]);
  });

  it('a live pass is left alone, and conversation data is kept while any pass is live; fresh data waits for the minimum age', () => {
    const { slotDir, st } = slotOf();
    fs.mkdirSync(path.join(slotDir, 'review-work', 'live1'), { recursive: true });
    markAgyReviewLive(slotDir, 'live1');
    fs.writeFileSync(path.join(st, 'conversations', 'y.db'), 'x');
    const r = sweepAgyReviewOrphans({ slotDir, nowMs: NOW });
    expect(r.skippedLive).toBe(true);
    expect(fs.existsSync(path.join(slotDir, 'review-work', 'live1'))).toBe(true);
    expect(fs.existsSync(path.join(st, 'conversations', 'y.db'))).toBe(true);
    markAgyReviewDone(slotDir, 'live1');
    expect(sweepAgyReviewOrphans({ slotDir }).removedConversationEntries).toEqual([]); // y.db is younger than 30 min
  });

  it('P15: the review run log keeps agy\'s own records only; prompt text and content records go', async () => {
    const f = path.join(root, `trim-${Date.now()}.log`);
    const P = 'I1201 21:32:10.334784 1 server.go:3962] ';
    fs.writeFileSync(f, [
      `${P}applyAuthResult: email=o@x.com, authMethod=consumer`,
      `${P}HandleUserInput called with text "You are reviewing a design spec. SECRET-SPEC-TEXT`,
      'SECRET-SPEC-TEXT continuation line',
      `${P}Propagating selected model override to backend: label="Gemini 4 Neon (High)"`,
    ].join('\n'));
    expect(await trimAgyReviewRunLog(f)).toBe(2);
    const out = fs.readFileSync(f, 'utf8');
    expect(out).not.toContain('SECRET-SPEC-TEXT');
    expect(out).toContain('applyAuthResult');
    expect(out).toContain('Propagating selected model');
  });
});
