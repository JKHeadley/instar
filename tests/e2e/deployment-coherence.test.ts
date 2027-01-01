import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { refreshHooksAndSettings } from '../../src/commands/init.js';
import { PostUpdateMigrator, type MigrationResult } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DEPLOYMENT_COHERENCE_GUARD } from '../../src/core/deploymentCoherenceGuard.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';

const root = path.resolve(__dirname, '../..');
const TEMPLATE = path.join(root, 'src/templates/hooks/dangerous-command-guard.sh');
const proceed = JSON.stringify({ recommendation: 'proceed', passed: true });
const warning = JSON.stringify({ recommendation: 'warn', passed: false });
/** In place of a status: the server takes the request and drops the line. */
const HANG_UP = 0;
/** In place of a status: the answer begins with this text, as it stands on the line, and is never finished. */
const BREAKS_OFF = 1;
const recorded: { url?: string; authorization?: string; method?: string; body: string }[] = [];
let replies: [number, string, number?][] = [];
const server = createServer((req, res) => {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
    recorded.push({ url: req.url, authorization: req.headers.authorization, method: req.method, body });
    const [code, content, latency] = replies.shift() ?? [500, 'unexpected request'];
    if (code === HANG_UP) { req.socket.resetAndDestroy(); return; }
    if (code === BREAKS_OFF) { req.socket.write(content); return; }
    res.writeHead(code, { 'Content-Type': 'application/json' });
    if (latency) setTimeout(() => res.end(content), latency);
    else res.end(content);
  });
});
let home: string;
let stateDir: string;
let port: number;
let hook: string;

beforeAll(async () => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'deployment-check-'));
  stateDir = path.join(home, '.instar');
  hook = path.join(stateDir, 'hooks/instar/dangerous-command-guard.sh');
  fs.mkdirSync(stateDir, { recursive: true });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing fixture port');
  port = address.port;
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'fixture', port, authToken: 'configured' }));
  refreshHooksAndSettings(home, stateDir);
  fs.mkdirSync(path.join(stateDir, 'scripts'), { recursive: true });
  installStore();
});

function installStore() {
  fs.writeFileSync(path.join(stateDir, 'scripts/secret-get.mjs'), [
    "import fs from 'node:fs';",
    "if (process.argv.slice(2).join(' ') !== 'authToken --pipe-fd3') process.exit(1);",
    "fs.writeFileSync(3, 'rotated');",
  ].join('\n'));
}

afterAll(() => {
  server.close();
  if (home) SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'deployment check fixture cleanup' });
});

/**
 * The deployment check gives its request and its credential read 3.2 s together, right for a real hook. In a case about
 * what the hook DECIDES that budget only measures how busy the machine is (22 Dec 2026: "expected 2 to be 0").
 * Returns the same script with both numbers raised. The two deadline cases run the shipped text.
 */
function withoutCheckBudget(script: string): string {
  const raised = [
    ['const deadline = performance.now() + 3200;', 'const deadline = performance.now() + 10_000;'],
    ['timeout: Math.min(3000, remaining())', 'timeout: Math.min(10_000, remaining())'],
  ];
  for (const [shipped, longer] of raised) {
    if (script.split(shipped).length !== 2) throw new Error(`expected exactly one "${shipped}" in the hook`);
    script = script.replace(shipped, longer);
  }
  return script;
}

/** Raise the budget in the installed hook, after a case has checked the shipped text. */
function raiseInstalledBudget() {
  fs.writeFileSync(hook, withoutCheckBudget(fs.readFileSync(hook, 'utf8')));
}

/** A copy of the setup template with the budget raised. The source file is never written. */
function templateWithoutBudget(): string {
  const copy = path.join(home, 'template-without-budget.sh');
  fs.writeFileSync(copy, withoutCheckBudget(fs.readFileSync(TEMPLATE, 'utf8')));
  return copy;
}

// The command is an argument to the guard. No deployment tool is invoked.
function run(rows: [number, string, number?][], token?: string, command = 'vercel deploy', script = hook, cwd = home, agentHome?: string) {
  recorded.length = 0;
  replies = rows;
  const env: NodeJS.ProcessEnv = {
    PATH: path.dirname(process.execPath) + path.delimiter + process.env.PATH,
    HOME: home, CLAUDE_PROJECT_DIR: cwd, INSTAR_AGENT_HOME: agentHome, INSTAR_TELEGRAM_TOPIC: '73',
  };
  if (token !== undefined) env.INSTAR_AUTH_TOKEN = token;
  return new Promise<{ code: number | string | null; stdout: string; stderr: string }>(resolve => {
    execFile('bash', [script, command], { cwd, env, encoding: 'utf8', timeout: waitDeadlineMs(20_000) }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code ?? null : 0, stdout, stderr });
    });
  });
}

/** The command goes on, the model is told to look for itself, and the record names the form but not the command. */
function wentOnUnchecked(result: { code: number | string | null; stdout: string }, silence: 'offline' | 'timeout') {
  expect(result.code).toBe(0);
  expect(JSON.parse(result.stdout).hookSpecificOutput.additionalContext).toContain('did not run, because the local server did not answer. Verify the project and destination');
  const last = fs.readFileSync(path.join(stateDir, 'logs/dangerous-command-passes.jsonl'), 'utf8').trim().split('\n').at(-1) ?? '';
  expect(JSON.parse(last).rule).toBe(`deployment check: server ${silence}`);
  expect(last).not.toContain('vercel');
}

describe.sequential('deployment check in a disposable installation', () => {
  it('authenticates a new installation and forwards the action and topic', async () => {
    expect(fs.readFileSync(hook, 'utf8')).toContain(DEPLOYMENT_COHERENCE_GUARD);
    raiseInstalledBudget();
    expect((await run([[200, proceed]])).code).toBe(0);
    expect(recorded).toEqual([{ url: '/coherence/check', method: 'POST', authorization: 'Bearer configured',
      body: JSON.stringify({ action: 'deploy', context: { topicId: 73 } }) }]);
  });

  it('replaces an old hook on update and refuses a repeated authentication failure', async () => {
    fs.writeFileSync(hook, '#!/bin/bash\nexit 0\n');
    const migrator = new PostUpdateMigrator({ stateDir, projectDir: home, port, sessions: { claudePath: 'claude' } } as never);
    const result = { upgraded: [], skipped: [], errors: [] } as unknown as MigrationResult;
    (migrator as unknown as { migrateHooks(r: MigrationResult): void }).migrateHooks(result);
    installStore();
    expect(fs.readFileSync(hook, 'utf8')).toContain(DEPLOYMENT_COHERENCE_GUARD);
    raiseInstalledBudget();
    const r = await run([[401, proceed], [401, proceed]], 'outdated', 'git push origin topic');
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('could not run');
    expect(r.stdout + r.stderr).not.toMatch(/outdated|rotated/);
    expect(recorded.map(row => row.authorization)).toEqual(['Bearer outdated', 'Bearer rotated']);
    expect(JSON.parse(recorded[1].body).action).toBe('git-push');
  });

  it('refreshes a stale session once and accepts the new answer', async () => {
    const r = await run([[403, ''], [200, proceed]], 'outdated', 'npm publish');
    expect(r.code).toBe(0);
    expect(recorded.map(row => row.authorization)).toEqual(['Bearer outdated', 'Bearer rotated']);
  });

  it.each([
    [200, 'unreadable'], [200, '{}'], [200, '{"recommendation":"proceed","passed":false}'],
    [200, '{"recommendation":"other","passed":true}'], [302, proceed], [501, proceed], [503, proceed],
  ] as const)('refuses status %i and body %s', async (status, body) => {
    const r = await run([[status, body]]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('could not run');
    expect(recorded).toHaveLength(1);
  });

  it('waits for a busy server without sending a duplicate request', async () => {
    const r = await run([[200, proceed, 2000]]);
    expect(r.code).toBe(0);
    expect(recorded).toHaveLength(1);
  }, 60_000);

  it('checks a deployment beside a message while leaving quoted deployment examples alone', async () => {
    const example = 'git commit --message="describe fly deploy"';
    for (const command of [example, "printf '%s' 'fly deploy'", JSON.stringify({ command: example })]) {
      expect((await run([], undefined, command)).code).toBe(0);
      expect(recorded).toHaveLength(0);
    }
    const blocked = JSON.stringify({ recommendation: 'block', passed: false });
    for (const command of [example + '; fly deploy', JSON.stringify({ command: example, tool_input: { cmd: 'fly deploy' } })]) {
      const result = await run([[200, blocked]], undefined, command);
      expect(result.code).toBe(2);
      expect(result.stderr).toContain('project check refused');
      expect(recorded).toHaveLength(1);
    }
  });

  it('stops on a project refusal before a description lookup can delay it', async () => {
    const helper = path.join(stateDir, 'shadow-install/node_modules/instar/dist/core/prDescriptionGuardCli.js');
    const marker = path.join(home, 'lookup-started');
    fs.mkdirSync(path.dirname(helper), { recursive: true });
    fs.writeFileSync(helper, "require('node:fs').writeFileSync('lookup-started', 'yes')");
    const lookup = 'curl https://example.invalid/edit';
    const refusal = JSON.stringify({ recommendation: 'block', passed: false });
    const denied = await run([[200, refusal]], undefined, 'fly deploy; ' + lookup);
    expect(denied.code).toBe(2);
    expect(denied.stderr).toContain('project check refused');
    expect(fs.existsSync(marker)).toBe(false);
    expect((await run([], undefined, lookup)).code).toBe(0);
    expect(fs.existsSync(marker)).toBe(true);
  });

  it('distinguishes a project refusal from a failed request', async () => {
    const r = await run([[200, JSON.stringify({ recommendation: 'block', passed: false })]]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('project check refused');
  });

  it('returns a single model-visible warning from the setup template', async () => {
    expect(fs.readFileSync(TEMPLATE, 'utf8')).toContain(DEPLOYMENT_COHERENCE_GUARD);
    const template = templateWithoutBudget();
    const r = await run([[200, warning]], undefined, 'fly deploy', template);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).hookSpecificOutput).toMatchObject({
      hookEventName: 'PreToolUse', additionalContext: expect.stringContaining('Verify the project'),
    });
  });

  it('keeps a later refusal silent on stdout and gives combined notices one JSON envelope', async () => {
    const fixture = path.join(home, 'notice.sh');
    const prefix = 'INSTAR_DIR="$CLAUDE_PROJECT_DIR/.instar"\nINPUT="$1"\n' + withoutCheckBudget(DEPLOYMENT_COHERENCE_GUARD);
    fs.writeFileSync(fixture, prefix + 'exit 2\n');
    const denied = await run([[200, warning]], undefined, 'fly deploy', fixture);
    expect(denied.code).toBe(2);
    expect(recorded).toHaveLength(1);
    expect(denied.stdout).toBe('');
    fs.writeFileSync(fixture, prefix + 'echo "test identity" | coherence_self_check "fixture"\n');
    const combined = await run([[200, warning]], undefined, 'fly deploy', fixture);
    expect(combined.code).toBe(0);
    const notice = JSON.parse(combined.stdout);
    expect(notice.additionalContext).toContain('test identity');
    expect(notice.hookSpecificOutput.additionalContext).toContain('Verify the project');
  });

  it('does not acquire agent authority when the session is deliberately restricted', async () => {
    expect((await run([], '')).code).toBe(2);
    expect(recorded).toHaveLength(0);
  });

  it('uses the installed agent from an unrelated checkout with or without a home hint', async () => {
    const cwd = fs.mkdtempSync(path.join(home, 'checkout-'));
    const template = templateWithoutBudget();
    for (const [script, agent] of [[hook, undefined], [template, home]] as const) {
      expect((await run([[200, proceed]], undefined, 'fly deploy', script, cwd, agent)).code).toBe(0);
      expect(recorded.map(row => row.authorization)).toEqual(['Bearer configured']);
      expect((await run([[503, proceed]], undefined, 'fly deploy', script, cwd, agent)).code).toBe(2);
    }
  }, 90_000);

  it('refuses an incomplete or oversized decision', async () => {
    for (const body of [proceed.slice(0, -1), ' '.repeat(65537) + proceed]) {
      expect((await run([[200, body]])).code).toBe(2);
    }
  });

  it('goes on with a notice when no answer comes inside the hook deadline, without retrying', async () => {
    wentOnUnchecked(await run([[200, proceed, 4000]], undefined, 'vercel deploy', TEMPLATE, home, home), 'timeout');
    expect(recorded).toHaveLength(1);
  }, 30_000);

  it.each([
    ['half a body', 'HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 45\r\n\r\n{"recommendation":'],
    ['no body', 'HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 45\r\n\r\n'],
    ['half a head', 'HTTP/1.1 200 OK\r\nContent-'],
  ])('refuses an answer that begins with %s and is not finished inside the hook deadline', async (_name, begun) => {
    const result = await run([[BREAKS_OFF, begun]], undefined, 'vercel deploy', TEMPLATE, home, home);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('could not run');
    expect(recorded).toHaveLength(1);
  }, 30_000);

  it('stays with the refusal of a key when the fresh key gets no answer', async () => {
    for (const silence of [[200, proceed, 4000], [HANG_UP, '']] as [number, string, number?][]) {
      const result = await run([[401, ''], silence], 'old', 'vercel deploy', TEMPLATE, home, home);
      expect(result.code).toBe(2);
      expect(recorded.map(row => row.authorization)).toEqual(['Bearer old', 'Bearer rotated']);
    }
  }, 30_000);

  it('refuses when the server drops the line twice, because then it is not away', async () => {
    const result = await run([[HANG_UP, ''], [HANG_UP, '']]);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('could not run');
    expect(recorded).toHaveLength(2);
  });

  it('bounds a stalled refresh and never repeats the stale credential', async () => {
    fs.writeFileSync(path.join(stateDir, 'scripts/secret-get.mjs'), 'setInterval(() => {}, 1000)');
    try {
      expect((await run([[401, proceed]], 'old', 'vercel deploy', TEMPLATE, home, home)).code).toBe(2);
      expect(recorded.map(row => row.authorization)).toEqual(['Bearer old']);
    } finally {
      installStore();
    }
  }, 30_000);

  it('refuses malformed configuration even without a home hint', async () => {
    const file = path.join(stateDir, 'config.json');
    const saved = fs.readFileSync(file);
    fs.writeFileSync(file, '{');
    try {
      expect((await run([])).code).toBe(2);
    } finally {
      fs.writeFileSync(file, saved);
    }
  });

  it('goes on with a notice when the server is stopped, but not for a restricted session or with a broken setup', async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
    wentOnUnchecked(await run([]), 'offline');
    expect((await run([], '')).code).toBe(2);
    expect((await run([], 'mps_narrow')).code).toBe(2);
    fs.renameSync(path.join(stateDir, 'config.json'), path.join(stateDir, 'config.saved'));
    expect((await run([], undefined, 'fly deploy', hook, home, home)).code).toBe(2);
    for (const copy of [hook, templateWithoutBudget()]) {
      const clone = await run([], undefined, 'fly deploy', copy);
      expect(clone.code).toBe(0);
      expect(JSON.parse(clone.stdout).hookSpecificOutput.additionalContext).toContain('No agent is set up');
    }
  });
});
