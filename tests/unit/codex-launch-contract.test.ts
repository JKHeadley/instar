/**
 * Codex launch contract: Instar's real Codex launch arguments, run through a REAL Codex binary.
 *
 * Why (2026-12-11): Codex CLI 0.177.3 refused the `-c mcp_servers.threadline.kind` override that every
 * Instar launch passed ("unknown configuration field"), so every new Codex session died at once. Unit
 * tests that only inspect argv passed throughout; only the real binary's config parser tells.
 *
 * Offline: the binary runs with an empty CODEX_HOME (no sign-in, no shared config). Codex parses its
 * config and the -c overrides first, then stops: headless at "Not logged in", interactive at "stdin is
 * not a terminal". A config error comes before either, so each case must END at its marker: that marker
 * is the proof the parser was reached AND accepted the arguments (an empty or crashed run fails).
 *
 * Which binary: CODEX_CONTRACT_BIN. Unset, the cases are skipped, and a skip proves nothing. A screen
 * meant to prove a Codex tool update sets CODEX_CONTRACT_REQUIRED=1 as well; then an unset or unusable
 * binary FAILS instead of skipping. Provision the new version side by side outside the test (tests never
 * touch the network), e.g. npm install --prefix <scratch> @openai/codex@<version>.
 *
 * Hand checks before this test was written (empty CODEX_HOME):
 *   0.177.3 with the kind override:    "unknown configuration field `mcp_servers.*.kind` ..." (both modes)
 *   0.177.3 without it:                "Not logged in" (headless), "stdin is not a terminal" (interactive)
 *   0.172.0 with or without it:        no config error; headless prints thread.started, then (signed out) tries
 *                                      its service, which the dead proxy stops; interactive as 0.177.3
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { buildHeadlessLaunch, buildInteractiveLaunch } from '../../src/core/frameworkSessionLaunch.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const BIN = process.env.CODEX_CONTRACT_BIN;
const REQUIRED = process.env.CODEX_CONTRACT_REQUIRED === '1';
const CONFIG_REFUSAL = /unknown configuration field|Error loading config|invalid configuration/i;
const HEADLESS_REACHED = /Not logged in|"type":"thread\.started"/i;
const INTERACTIVE_REACHED = /stdin is not a terminal/i;
const mcp = { command: 'node', args: ['/nonexistent/mcp-stdio-entry.js', '--agent-name', 'contract'] };
const homes: string[] = [];

const DEAD_PROXY = 'http://127.0.0.1:9';
const ANY_MARKER = /unknown configuration field|Error loading config|invalid configuration|Not logged in|stdin is not a terminal|"type":"thread\.started"/i;

/**
 * Run with an empty Codex home and every proxy variable pointed at a dead local port, so no request can
 * leave the machine (an older Codex, 0.172.0, goes on to call its service when signed out; it then only
 * retries the dead proxy). Output is read as it arrives and the process is stopped at the first marker,
 * which every version prints only after its config parser has run.
 */
async function runOffline(argv: string[]): Promise<string> {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-contract-home-'));
  homes.push(home);
  const env: NodeJS.ProcessEnv = { ...process.env, CODEX_HOME: home, OPENAI_API_KEY: '', CODEX_API_KEY: '', NO_PROXY: '', no_proxy: '' };
  for (const k of ['HTTPS_PROXY', 'HTTP_PROXY', 'ALL_PROXY', 'https_proxy', 'http_proxy', 'all_proxy']) env[k] = DEAD_PROXY;
  return await new Promise<string>((resolve, reject) => {
    let out = '';
    let settled = false;
    // Own process group, killed whole: a launcher that spawns the native binary as a child cannot orphan it.
    const child = spawn(argv[0], argv.slice(1), { env, stdio: ['pipe', 'pipe', 'pipe'], detached: true });
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { if (child.pid) process.kill(-child.pid, 'SIGKILL'); } catch { /* @silent-fallback-ok: the group already exited */ }
      if (err) reject(err); else resolve(out);
    };
    const timer = setTimeout(() => finish(new Error(`no marker within 30 s; output so far: ${out.slice(0, 400)}`)), 30_000);
    const onData = (b: Buffer) => { out += b.toString('utf8'); if (ANY_MARKER.test(out)) finish(); };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    // A binary that never ran proves nothing.
    child.on('error', (e) => finish(new Error(`spawn failed: ${String(e)}`)));
    child.on('close', () => { if (ANY_MARKER.test(out)) finish(); else finish(new Error(`exited without a marker: ${out.slice(0, 400)}`)); });
    child.stdin.end('');
  });
}

function binaryVersion(): [number, number, number] {
  const r = spawnSync(BIN!, ['--version'], { encoding: 'utf8', timeout: 20_000 });
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(r.stdout ?? '');
  expect(m, `CODEX_CONTRACT_BIN gave no version: ${(r.stdout ?? '') + (r.stderr ?? '')}`).not.toBeNull();
  return [Number(m![1]), Number(m![2]), Number(m![3])];
}

afterAll(() => {
  for (const h of homes) SafeFsExecutor.safeRmSync(h, { recursive: true, force: true, operation: 'tests/unit/codex-launch-contract.test.ts cleanup' });
});

describe.runIf(REQUIRED)('Codex launch contract is required on this screen', () => {
  it('names a real Codex binary in CODEX_CONTRACT_BIN', () => {
    expect(BIN, 'CODEX_CONTRACT_REQUIRED=1 but CODEX_CONTRACT_BIN is unset').toBeTruthy();
    expect(fs.existsSync(BIN!), `CODEX_CONTRACT_BIN does not exist: ${BIN}`).toBe(true);
  });
});

describe.skipIf(!BIN)('Codex launch contract against a real Codex binary (CODEX_CONTRACT_BIN)', () => {
  it('the headless launch arguments, threadline overrides included, are accepted by the real config parser', async () => {
    const spec = buildHeadlessLaunch('codex-cli', { binaryPath: BIN!, prompt: 'contract check', codexThreadlineMcp: mcp });
    expect(spec.argv.join(' ')).toContain('mcp_servers.threadline.command');
    expect(spec.argv.join(' ')).toContain('notice.hide_rate_limit_model_nudge=true'); // the real parser must accept it too
    expect(spec.argv.join(' ')).toContain('shell_environment_policy.set.TMUX=');
    const out = await runOffline(spec.argv);
    expect(out, out.slice(0, 600)).not.toMatch(CONFIG_REFUSAL);
    expect(out, out.slice(0, 600)).toMatch(HEADLESS_REACHED);
  }, 60_000);

  it('the interactive launch arguments are accepted by the real config parser', async () => {
    const spec = buildInteractiveLaunch('codex-cli', { binaryPath: BIN!, codexThreadlineMcp: mcp });
    expect(spec.argv.join(' ')).toContain('mcp_servers.threadline.command');
    expect(spec.argv.join(' ')).toContain('notice.hide_rate_limit_model_nudge=true'); // the real parser must accept it too
    expect(spec.argv.join(' ')).toContain('shell_environment_policy.set.TMUX=');
    const out = await runOffline(spec.argv);
    expect(out, out.slice(0, 600)).not.toMatch(CONFIG_REFUSAL);
    expect(out, out.slice(0, 600)).toMatch(INTERACTIVE_REACHED);
  }, 60_000);

  it('the check can fail: on 0.177 or later the refused kind override is caught by the real parser', async () => {
    // Guards the test itself: if this ever stops failing on a current Codex, the parser is not being reached.
    const [major, minor] = binaryVersion();
    if (major === 0 && minor < 177) return; // older tools accepted the override; the markers above still apply
    const out = await runOffline([BIN!, '-c', 'mcp_servers.threadline.command="node"', '-c', 'mcp_servers.threadline.kind="stdio"',
      'exec', '--skip-git-repo-check', 'contract check']);
    expect(out, out.slice(0, 600)).toMatch(/unknown configuration field/);
  }, 60_000);
});
