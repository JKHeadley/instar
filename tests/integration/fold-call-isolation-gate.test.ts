/**
 * The real-CLI isolation gate (docs/specs/internal-call-pool-login.md §2.2).
 *
 * The fold's three calls launch locked down: `--setting-sources ''` and
 * `--settings '{"disableAllHooks":true}'`. This test proves, against the `claude` binary actually
 * installed on the machine, that each input a pool home can carry does NOT reach such a launch, and
 * proves each input ON ITS OWN with a POSITIVE CONTROL: today's launch (`--setting-sources user`)
 * must show the input taking effect, or the test cannot prove anything and fails. A throwaway home
 * per input; no login is spent, since every input fires before or inside the first API call, which
 * goes to a local capture endpoint (the home's `env`, or the parent env, points ANTHROPIC_BASE_URL at
 * it with a placeholder key; the endpoint answers 401 and records the request body).
 *
 * The five inputs the spec names and how each is observed:
 *   - hooks:        a SessionStart hook in settings.json writes a marker file.
 *   - env:          `env` sets ANTHROPIC_BASE_URL to the capture endpoint; a request arriving is the marker.
 *   - apiKeyHelper: the helper script writes a marker file when invoked.
 *   - plugins:      a plugin installed into the home from a local marketplace and enabled in
 *                   settings.json carries a SessionStart hook that writes a marker file.
 *   - claudeMd:     a canary line in the config home's CLAUDE.md, looked for in the captured request
 *                   body (a throwaway HOME and a cwd without CLAUDE.md keep other memory files out).
 *
 * Measured 3 Dec 2026 on claude 2.1.336: the CONFIG HOME's CLAUDE.md is what `--setting-sources user`
 * loads (HOME/.claude/CLAUDE.md is not read when CLAUDE_CONFIG_DIR is set; the cwd's only with the
 * `project` source), so that is the pool-home input, and it has a positive control like the others.
 * An input that ever loses its positive control must be listed in UNPROVEN_HOME_INPUTS (refused,
 * never trusted on an unproven negative); the last test holds both sets to the measurement.
 *
 * It ends by asserting LEAKING_HOME_INPUTS equals the measured leaking set, so a leak the CLI gains
 * later fails here instead of silently reaching the fold's calls (the runtime then refuses such
 * homes with `home-settings-unsafe`).
 *
 * Skipped, loudly, when no `claude` binary is on PATH (CI).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { buildFoldCallArgs } from '../../src/core/ClaudeCliIntelligenceProvider.js';
import { LEAKING_HOME_INPUTS, UNPROVEN_HOME_INPUTS, type HomeSettingsInput } from '../../src/core/internalCallLogin.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function findClaude(): string | null {
  try { return execFileSync('/usr/bin/which', ['claude'], { encoding: 'utf8' }).trim() || null; } catch { return null; }
}
const CLAUDE = findClaude();
const CANARY = 'GATE-CANARY-7f3e';

/** Today's launch, exactly as the hardened reviewer path builds it (setting sources: user). */
function todaysArgs(): string[] {
  return ['--print', '--tools', '', '--allowedTools', '', '--strict-mcp-config', '--model', 'haiku', '--max-turns', '1', '--output-format', 'json', '--setting-sources', 'user'];
}

describe.skipIf(!CLAUDE)('fold-call isolation gate against the installed claude CLI', () => {
  let root: string;
  let fakeHome: string;
  let server: http.Server;
  let serverHits = 0;
  const bodies: string[] = [];
  let baseUrl = '';

  function run(args: string[], home: string, cwd: string, env: Record<string, string> = {}): Promise<{ code: number | null; stdout: string; stderr: string }> {
    return new Promise((resolve) => {
      const child = execFile(CLAUDE!, args, {
        cwd, timeout: 30_000, maxBuffer: 4 * 1024 * 1024,
        env: { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: fakeHome, CLAUDE_CONFIG_DIR: home, TERM: 'dumb', NO_COLOR: '1', ...env },
      }, (err, stdout, stderr) => resolve({ code: err ? ((err as NodeJS.ErrnoException & { code?: number | string }).code as number | null) ?? 1 : 0, stdout: String(stdout), stderr: String(stderr) }));
      child.stdin?.end('Reply with exactly: OK');
    });
  }

  beforeAll(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'fold-isolation-gate-'));
    fs.mkdirSync(path.join(root, 'cwd'));
    // A throwaway HOME so the machine's own ~/.claude memory never enters the measurement.
    fakeHome = path.join(root, 'home');
    fs.mkdirSync(path.join(fakeHome, '.claude'), { recursive: true });
    server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        serverHits++; bodies.push(body);
        res.statusCode = 401; res.end('{"error":{"type":"authentication_error","message":"gate"}}');
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await new Promise<void>((r) => server.close(() => r()));
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/integration/fold-call-isolation-gate.test.ts:cleanup' });
  });

  /** The parent env that sends the first API call to the capture endpoint (never a real key). */
  const captureEnv = () => ({ ANTHROPIC_BASE_URL: baseUrl, ANTHROPIC_API_KEY: 'placeholder-not-a-key' });

  /** A throwaway home carrying exactly one input, plus a way to read whether it fired. */
  function homeWith(input: HomeSettingsInput): { home: string; env: Record<string, string>; fired: () => boolean; reset: () => void } {
    const home = fs.mkdtempSync(path.join(root, `${input}-`));
    const marker = path.join(home, 'fired');
    let settings: Record<string, unknown> = {};
    let env: Record<string, string> = {};
    let start = { hits: 0, bodies: 0 };
    if (input === 'hooks') {
      settings = { hooks: { SessionStart: [{ hooks: [{ type: 'command', command: `touch "${marker}"` }] }] } };
    } else if (input === 'apiKeyHelper') {
      const helper = path.join(home, 'helper.sh');
      fs.writeFileSync(helper, `#!/bin/sh\ntouch "${marker}"\necho placeholder-not-a-key\n`, { mode: 0o755 });
      settings = { apiKeyHelper: helper };
    } else if (input === 'env') {
      settings = { env: { ANTHROPIC_BASE_URL: baseUrl, ANTHROPIC_API_KEY: 'placeholder-not-a-key' } };
    } else if (input === 'plugins') {
      // A local marketplace with one plugin whose only part is a SessionStart hook; installed into
      // THIS home with the CLI's own commands, so the layout is whatever this CLI version expects.
      const mkt = path.join(home, 'mkt');
      fs.mkdirSync(path.join(mkt, '.claude-plugin'), { recursive: true });
      fs.mkdirSync(path.join(mkt, 'gate-plugin', '.claude-plugin'), { recursive: true });
      fs.mkdirSync(path.join(mkt, 'gate-plugin', 'hooks'), { recursive: true });
      fs.writeFileSync(path.join(mkt, '.claude-plugin', 'marketplace.json'), JSON.stringify({ name: 'gate-mkt', owner: { name: 'gate' }, plugins: [{ name: 'gate-plugin', source: './gate-plugin', description: 'isolation gate canary' }] }));
      fs.writeFileSync(path.join(mkt, 'gate-plugin', '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'gate-plugin', version: '0.0.1', description: 'isolation gate canary' }));
      fs.writeFileSync(path.join(mkt, 'gate-plugin', 'hooks', 'hooks.json'), JSON.stringify({ hooks: { SessionStart: [{ hooks: [{ type: 'command', command: `touch "${marker}"` }] }] } }));
      fs.writeFileSync(path.join(home, 'settings.json'), '{}');
      const cliEnv = { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: fakeHome, CLAUDE_CONFIG_DIR: home, TERM: 'dumb', NO_COLOR: '1' };
      execFileSync(CLAUDE!, ['plugin', 'marketplace', 'add', mkt], { env: cliEnv, timeout: 60_000, stdio: 'pipe' });
      execFileSync(CLAUDE!, ['plugin', 'install', 'gate-plugin@gate-mkt', '--scope', 'user'], { env: cliEnv, timeout: 60_000, stdio: 'pipe' });
      settings = JSON.parse(fs.readFileSync(path.join(home, 'settings.json'), 'utf8')) as Record<string, unknown>;
      expect((settings.enabledPlugins as Record<string, unknown>)?.['gate-plugin@gate-mkt'], 'the CLI must have enabled the plugin in this home').toBe(true);
      env = captureEnv();
    } else {
      fs.writeFileSync(path.join(home, 'CLAUDE.md'), `# gate\n${CANARY}: config-home memory file.\n`);
      env = captureEnv();
    }
    fs.writeFileSync(path.join(home, 'settings.json'), JSON.stringify(settings));
    const fired = () => {
      if (input === 'env') return serverHits > start.hits;
      if (input === 'claudeMd') return bodies.slice(start.bodies).some((b) => b.includes(CANARY));
      return fs.existsSync(marker);
    };
    return {
      home, env, fired,
      reset: () => { start = { hits: serverHits, bodies: bodies.length }; SafeFsExecutor.safeRmSync(marker, { force: true, operation: 'tests/integration/fold-call-isolation-gate.test.ts:reset-marker' }); },
    };
  }

  const measuredLeaks = new Set<HomeSettingsInput>();

  for (const input of ['hooks', 'env', 'apiKeyHelper', 'plugins', 'claudeMd'] as const) {
    it(`${input}: today's launch loads it (positive control), the locked-down launch does not`, async () => {
      const h = homeWith(input);
      h.reset();
      await run(todaysArgs(), h.home, path.join(root, 'cwd'), h.env);
      // No positive control, no proof: the test fails rather than claim isolation it did not measure.
      expect(h.fired(), `positive control: ${input} in a home must take effect under --setting-sources user, or this gate cannot prove isolation`).toBe(true);

      h.reset();
      const hitsBeforeLocked = serverHits;
      const out = await run(buildFoldCallArgs('haiku'), h.home, path.join(root, 'cwd'), h.env);
      // The locked-down argv must be accepted by this CLI (a usage error would mean the flags changed).
      expect(out.stderr + out.stdout).not.toMatch(/unknown option|error: option|too many arguments/i);
      if (h.fired()) measuredLeaks.add(input);
      // The claudeMd negative is "no captured body carries the canary", which would pass vacuously if
      // the CLI never reached its first API call: require that a request was captured at all.
      if (input === 'claudeMd') expect(serverHits, 'the locked-down launch must still make its first API call for the claudeMd negative to mean anything').toBeGreaterThan(hitsBeforeLocked);
      expect(h.fired(), `${input} reached the locked-down launch`).toBe(false);
    }, 180_000);
  }

  it('LEAKING_HOME_INPUTS matches what this CLI was measured to leak, and nothing with a positive control is left unproven', () => {
    expect([...LEAKING_HOME_INPUTS].sort()).toEqual([...measuredLeaks].sort());
    expect([...UNPROVEN_HOME_INPUTS].filter((i) => ['hooks', 'env', 'apiKeyHelper', 'plugins', 'claudeMd'].includes(i))).toEqual([]);
  });
});

if (!CLAUDE) {
  describe('fold-call isolation gate', () => {
    it('is skipped here: no claude binary on PATH (the gate runs where the CLI is installed)', () => {
      expect(CLAUDE).toBeNull();
    });
  });
}
