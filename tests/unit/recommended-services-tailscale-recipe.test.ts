/**
 * The Tailscale setup recipe (docs/specs/recommended-services.md, First recipes: Tailscale).
 *
 * The person's only part is one tap on Tailscale's sign-in link. The check passes only when this
 * machine is signed in and online, and its words never carry an address, device or account name.
 */
import { describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RECOMMENDED_SERVICE_CATALOG } from '../../src/recommended/catalog.js';
import {
  SETUP_RECIPES,
  catalogWithProving,
  judgeTailscaleStatus,
  readTailscaleStatus,
  recipeFor,
  type TailscaleStatusRead,
} from '../../src/recommended/recipes.js';
import { loadCapturedFixture } from '../helpers/loadCapturedFixture.js';
import { currentTestTimeoutMs, WAIT_SHARE_OF_TEST_TIMEOUT } from '../helpers/loadScale.js';

const recipe = SETUP_RECIPES.find((r) => r.id === 'tailscale-v1')!;
const signedIn = loadCapturedFixture('tailscale-status', 'status-full');
const signedOut = loadCapturedFixture('tailscale-status', 'status-needslogin');
const verifyWith = (read: TailscaleStatusRead) => recipe.verify({ readSecret: () => null, tailscaleStatus: async () => read });

describe('Tailscale recipe: the check', () => {
  it('passes on the REAL captured status of a signed-in machine, and says nothing identifying', () => {
    const out = judgeTailscaleStatus(signedIn);
    expect(out.result).toBe('pass');
    // The fixture keeps address-, tailnet- and host-shaped placeholders; none may reach the words.
    expect(out.detail).not.toMatch(/100\.|fd7a|ts\.net|xxxx|@/);
  });

  it('fails on the REAL captured status of a never-signed-in machine, and says nothing of Tailscale is here', () => {
    const out = judgeTailscaleStatus(signedOut);
    expect(out).toEqual({ result: 'fail', absent: true, detail: 'This machine is not signed in to Tailscale yet.' });
    // Signed in but stopped or offline: something is here, so a later pass is not setup's own sign-in.
    expect(judgeTailscaleStatus(JSON.stringify({ BackendState: 'Stopped' })).absent).toBeUndefined();
    expect(judgeTailscaleStatus(JSON.stringify({ BackendState: 'Running', Self: { Online: false, TailscaleIPs: ['x'] } })).absent).toBeUndefined();
  });

  it('fails every other state that is not a working connection', () => {
    expect(judgeTailscaleStatus(JSON.stringify({ BackendState: 'NeedsMachineAuth' })).detail).toContain('administrator');
    expect(judgeTailscaleStatus(JSON.stringify({ BackendState: 'Stopped' })).detail).toContain('switched off');
    expect(judgeTailscaleStatus(JSON.stringify({ BackendState: 'Starting' })).result).toBe('fail');
    expect(judgeTailscaleStatus(JSON.stringify({ BackendState: 'Running', Self: { TailscaleIPs: [] } })).result).toBe('fail');
    expect(judgeTailscaleStatus(JSON.stringify({ BackendState: 'Running', Self: { Online: false, TailscaleIPs: ['100.1.2.3'] } })).result).toBe('fail');
  });

  it('never passes an answer it cannot read', () => {
    expect(judgeTailscaleStatus('not json').result).toBe('unknown');
    expect(judgeTailscaleStatus('{"Self":{}}').result).toBe('unknown');
    expect(judgeTailscaleStatus('null').result).toBe('unknown');
  });

  it('a missing or stopped program is a fail, so setup starts; a hung one is unknown, so nothing starts', async () => {
    expect((await verifyWith({ kind: 'missing' })).result).toBe('fail');
    expect((await verifyWith({ kind: 'failed' })).result).toBe('fail');
    expect((await verifyWith({ kind: 'timeout' })).result).toBe('unknown');
    expect((await verifyWith({ kind: 'ok', stdout: signedIn })).result).toBe('pass');
    expect((await verifyWith({ kind: 'ok', stdout: signedOut })).result).toBe('fail');
  });
});

describe('Tailscale recipe: reading the program', () => {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'ts-read-'));
  const program = (name: string, body: string) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
    return file;
  };

  it('no program anywhere reads as missing', async () => {
    expect(await readTailscaleStatus([path.join(dir, 'absent-1'), path.join(dir, 'absent-2')])).toEqual({ kind: 'missing' });
  });

  /** Optional warming runs only when the test timeout is finite and at least the 120 s unit default.
   *  Its shared cap is that default's wait share less room for the product read (up to two candidates at its own 10 s each). */
  const WARM_TEST_TIMEOUT_MS = 120_000;
  const WARM_BUDGET_MS = WARM_TEST_TIMEOUT_MS * WAIT_SHARE_OF_TEST_TIMEOUT - 2 * 10_000; // 76 000
  /** Runs a fixture program once, killed with SIGKILL when the shared setup budget ends, and returns
   *  its exit and output so the warm-up is checked. */
  const warm = (file: string, budgetMs: number) => new Promise<{ error: (Error & { killed?: boolean }) | null; stdout: string }>((resolve) => {
    execFile(file, ['status', '--json'], { timeout: budgetMs, killSignal: 'SIGKILL' }, (error, stdout) => resolve({ error, stdout: String(stdout) }));
  });

  it('the first program that answers wins, so the one on PATH beats the app', async () => {
    const first = program('first', `echo '{"BackendState":"NeedsLogin"}'`);
    const second = program('second', `echo '{"BackendState":"Running"}'`);
    // Only when the test timeout is finite and at least 120 s (the unit default), each fixture program runs once before the product's
    // timed read, and must answer as written: a newly written program can pay a host first-run cost
    // on its first exec, while the product's real tailscale has run before. Both warm-ups share one
    // 76 s cap. Under any other timeout (shorter, such as the 10 s push config, or missing or not
    // finite) no warm-up runs and the case reads the programs exactly as on main. The product read,
    // its own 10 s limit and both assertions always run unchanged. (72e8179e, 16 Dec: this read
    // returned 'timeout' under the 120 s default, meaning one candidate exec was killed at 10 s;
    // which one and how long it ran were not recorded. A first-run cost is the likely, unproven cause.)
    const testTimeout = currentTestTimeoutMs();
    const warmUp = typeof testTimeout === 'number' && Number.isFinite(testTimeout) && testTimeout >= WARM_TEST_TIMEOUT_MS;
    const setupEnd = performance.now() + WARM_BUDGET_MS;
    for (const [file, state] of warmUp ? [[first, 'NeedsLogin'], [second, 'Running']] as const : []) {
      const remaining = Math.floor(setupEnd - performance.now());
      expect(remaining, 'fixture warm-up cap exhausted').toBeGreaterThan(0);
      const w = await warm(file, remaining);
      expect(w.error).toBeNull();
      expect(JSON.parse(w.stdout).BackendState).toBe(state);
    }
    const out = await readTailscaleStatus([path.join(dir, 'absent'), first, second]);
    expect(out.kind).toBe('ok');
    expect(out.kind === 'ok' && JSON.parse(out.stdout).BackendState).toBe('NeedsLogin');
  });

  it('a state printed with a non-zero exit is still read', async () => {
    const out = await readTailscaleStatus([program('stopped', `echo '{"BackendState":"Stopped"}'; exit 1`)]);
    expect(out.kind === 'ok' && judgeTailscaleStatus(out.stdout).result).toBe('fail');
  });

  it('a program that only errors, such as with no daemon running, reads as failed', async () => {
    expect(await readTailscaleStatus([program('nodaemon', `echo 'failed to connect to local tailscaled' >&2; exit 1`)])).toEqual({ kind: 'failed' });
  });
});

describe('Tailscale recipe: the brief', () => {
  const brief = recipe.brief({ port: 4321 });

  it('is the Tailscale row\'s proven recipe on every agent, and stores no secret', () => {
    expect(recipe.service).toBe('tailscale');
    expect(recipe.secretName).toBeNull();
    const row = catalogWithProving(['tailscale-v1'], () => true).find((r) => r.id === 'tailscale')!;
    expect(recipeFor(row)?.id).toBe('tailscale-v1');
    // Proven live 2026-11-07, so the catalog itself carries it: a fleet agent with no proving list has it too.
    expect(RECOMMENDED_SERVICE_CATALOG.find((r) => r.id === 'tailscale')!.setupRecipe).toBe('tailscale-v1');
    expect(catalogWithProving(undefined, () => false).find((r) => r.id === 'tailscale')!.setupRecipe).toBe('tailscale-v1');
  });

  it('covers the install check, the sign-in link, the status check and the Linux operator step', () => {
    expect(brief).toContain('tailscale status --json');
    expect(brief).toContain('If Tailscale isn\'t installed, install it yourself');
    expect(brief).toContain('https://login.tailscale.com/');
    expect(brief).toContain('sudo tailscale set --operator=<user>');
    expect(brief).toContain('http://localhost:4321/recommended-services/tailscale/verify');
  });

  it('keeps the person to one tap, and never signs in for them', () => {
    expect(brief).toContain('it is the one thing only they can do');
    expect(brief).toContain('Never sign in with an auth key, a stored credential, or a browser login you already hold');
    expect(brief).not.toMatch(/recommended-services\/tailscale\/key/);
  });

  it('never disturbs a machine that is already on a tailnet', () => {
    expect(brief).toContain('Never sign this machine out, switch it to another tailnet');
    expect(brief).toContain('call the check below and change nothing');
  });

  it('names the backup that needs no Tailscale', () => {
    expect(brief).toContain('Cloudflare, the local network, or messaging, which needs no address');
  });

  it('carries the shared rules exactly once', () => {
    expect(brief.match(/Rules that apply whatever you find:/g)).toHaveLength(1);
    expect(brief).toContain('/recommended-services/tailscale/hold');
  });

  it('never hands the person a step to follow', () => {
    expect(brief).not.toMatch(/ask (the person|them) to (run|install|open|type|visit|download)/i);
  });
});
