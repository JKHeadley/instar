// safe-fs-allow: test file — tmpdir cleanup only.
/**
 * E2E — the WHOLE generated session-start and compaction-recovery hooks still
 * print their context injections after the move to ir_curl.
 *
 * Other e2e tests run one block cut out of a hook. This one runs the complete
 * generated hook under /bin/bash with the real curl, against a stand-in agent
 * server on localhost, and checks the hook output itself:
 *   - session-start prints the <auto-learned-preference> and <topic-operator> blocks;
 *   - compaction-recovery prints the <topic-operator> block.
 * The stand-in answers with a block only when the request carries the bearer
 * token in its Authorization header, so a pass also shows the token still
 * reaches the server by the header path.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import express from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { PreferencesManager } from '../../src/core/PreferencesManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

// Dummy token: distinctive, never a real value.
const TOKEN = 'full-hook-e2e-token';
const TOPIC = '4242';
let prefBlock = '<auto-learned-preference src=\'correction-loop\'>Lead with the action.</auto-learned-preference>';
const TOPIC_OP_BLOCK = '<topic-operator>The verified operator of this topic is the test operator.</topic-operator>';
const PYTHON_DIR = path.dirname(execFileSync('/bin/sh', ['-c', 'command -v python3']).toString().trim());

/** Another answer for one case, by what the script says about its session. */
let answerFor: ((scope: string) => string) | null = null;
/** The agent's own routes for the wishes. `late`: they answer only when no script is running any more, so never in time. */
let real: { app: express.Express; late?: boolean } | null = null;
let running = 0;
const whenOver: Array<() => void> = [];
/** Questions about the wishes that the routes have not answered yet, also when the script no longer waits for them. */
let unanswered = 0;
const allAnswered = () => vi.waitFor(() => expect(unanswered).toBe(0), { timeout: 15_000 });
let server: http.Server;
let port = 0;
let tmpDir = '';
const authedPaths: string[] = [];
/** The conversations the scripts named when they asked for the wishes. */
const askedFor: string[] = [];

function generate(name: 'session-start' | 'compaction-recovery'): string {
  const migrator = new PostUpdateMigrator({
    projectDir: tmpDir,
    stateDir: path.join(tmpDir, '.instar'),
    port,
    hasTelegram: true,
    projectName: 'full-hook-e2e',
  });
  return migrator.getHookContent(name);
}

function runHook(name: 'session-start' | 'compaction-recovery', input: string, file: string = name, scope?: string, topic: string = TOPIC, engine?: string): Promise<{ stdout: string; code: number | null }> {
  const hookPath = path.join(tmpDir, `${file}.sh`);
  fs.writeFileSync(hookPath, generate(name), { mode: 0o755 });
  const home = path.join(tmpDir, 'home');
  fs.mkdirSync(home, { recursive: true });
  const env: Record<string, string> = {
    PATH: `${path.dirname(process.execPath)}:${PYTHON_DIR}:/usr/bin:/bin:/usr/sbin:/sbin`,
    HOME: home,
    TMPDIR: tmpDir,
    LANG: 'C',
    CLAUDE_PROJECT_DIR: tmpDir,
    INSTAR_AUTH_TOKEN: TOKEN,
    INSTAR_AGENT_ID: 'full-hook-e2e',
    INSTAR_PORT: String(port),
    INSTAR_TELEGRAM_TOPIC: topic,
    INSTAR_BIND_TOKEN: 'start-proof',
    ...(scope ? { INSTAR_MEMORY_SCOPE: scope } : {}),
    ...(engine ? { INSTAR_FRAMEWORK: engine } : {}),
  };
  running++;
  return new Promise<{ stdout: string; code: number | null }>((resolve, reject) => {
    // /bin/bash on purpose: installed hooks run under it (bash 3.2 on macOS).
    const child = spawn('/bin/bash', [hookPath], { cwd: tmpDir, env });
    let stdout = '';
    child.stdout.on('data', (c) => { stdout += c.toString(); });
    child.stderr.on('data', () => {});
    child.stdin.on('error', () => {});
    child.on('error', reject);
    child.on('close', (code) => resolve({ stdout, code }));
    child.stdin.end(input);
  }).finally(() => {
    if (--running === 0) for (const answer of whenOver.splice(0)) answer();
  });
}

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'full-hook-e2e-'));
  server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const authed = req.headers.authorization === `Bearer ${TOKEN}`;
    if (authed) authedPaths.push(url.pathname);
    res.setHeader('Content-Type', 'application/json');
    if (url.pathname === '/health') { res.end('{"status":"ok"}'); return; }
    if (authed && url.pathname === '/preferences/session-context') {
      askedFor.push(String(req.headers['x-instar-topic'] ?? ''));
      if (real) {
        const { app, late } = real;
        unanswered++;
        const end = res.end.bind(res) as (...a: unknown[]) => http.ServerResponse;
        res.end = ((...a: unknown[]) => { unanswered--; return end(...a); }) as typeof res.end;
        if (late && running > 0) whenOver.push(() => app(req, res)); // its script can be over already when this program itself stood still
        else app(req, res);
        return;
      }
      res.end(JSON.stringify({ present: true, block: answerFor?.(String(req.headers['x-instar-memory-scope'] ?? '')) ?? prefBlock }));
      return;
    }
    if (authed && url.pathname === '/topic-operator/session-context' && url.searchParams.get('topicId') === TOPIC) {
      res.end(JSON.stringify({ present: true, block: TOPIC_OP_BLOCK }));
      return;
    }
    res.end('{}');
  });
  // No host: listens on both IPv4 and IPv6, so "localhost" reaches it either way.
  await new Promise<void>((resolve) => server.listen(0, () => resolve()));
  port = (server.address() as AddressInfo).port;
  const stateDir = path.join(tmpDir, '.instar');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port, projectName: 'full-hook-e2e' }));
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'session-hooks-full-run-injections:cleanup' });
});

describe('whole generated session hooks print their injections (ir_curl)', () => {
  it('session-start prints the <auto-learned-preference> and <topic-operator> blocks', async () => {
    const { stdout, code } = await runHook('session-start', '{"source":"startup"}');
    expect(code).toBe(0);
    expect(stdout).toContain('=== SESSION START ===');
    expect(stdout).toContain(prefBlock);
    expect(stdout).toContain(TOPIC_OP_BLOCK);
    expect(authedPaths).toContain('/preferences/session-context');
    expect(askedFor).toEqual([TOPIC]);
    expect(authedPaths).toContain('/topic-operator/session-context');
  }, 60_000);

  it('compaction-recovery prints the <topic-operator> block', async () => {
    authedPaths.length = 0;
    askedFor.length = 0;
    const { stdout, code } = await runHook('compaction-recovery', '{"source":"compact"}');
    expect(code).toBe(0);
    expect(stdout).toContain(TOPIC_OP_BLOCK);
    expect(authedPaths).toContain('/topic-operator/session-context');
    expect(askedFor).toEqual([TOPIC]);
  }, 60_000);

  it.each(['startup', 'compact'])('%s: a shortened output takes the lists from the answer of the server, never from a quotation, and leaves no file behind', async (source) => {
    const dir = path.join(tmpDir, '.instar', 'hooks', 'instar');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'compaction-recovery.sh'), generate('compaction-recovery'), { mode: 0o755 });
    fs.writeFileSync(path.join(dir, 'fit-recovery-output.mjs'), PostUpdateMigrator.getFitRecoveryOutput(), { mode: 0o755 });
    const list = (word: string, n: number) => ['<operator-own-sentences>', 'The operator wrote these.', '', ...Array.from({ length: n }, (_, i) => `  - "${word} ${i}: you may sort the seed box when it is untidy."`), '</operator-own-sentences>'].join('\n');
    fs.writeFileSync(path.join(tmpDir, '.instar', 'AGENT.md'), `# Fern\nI am Fern.\n${'word '.repeat(4000)}`);
    fs.writeFileSync(path.join(tmpDir, '.instar', 'MEMORY.md'), `# Notes\n${list('QUOTED', 2)}\n${'more '.repeat(400)}`);
    const learned = prefBlock;
    const files = () => fs.readdirSync(tmpDir).filter((f) => f.startsWith('tmp.'));
    const before = files();
    try {
      prefBlock = `${list('Real', 90)}\n<auto-learned-preference src='correction-loop'>\nLearned.\n\n${Array.from({ length: 120 }, (_, i) => `  - Wish ${i}: label every bag in the shed. (confidence 0.90, seen 1×)`).join('\n')}\n</auto-learned-preference>`;
      const { stdout, code } = await runHook('session-start', JSON.stringify({ source, session_id: 'fern' }));
      expect(code).toBe(0);
      expect(stdout).toContain('CONDENSED');
      expect(stdout).toContain('Real 0');
      expect(stdout).toMatch(/^  - \(\d+ more\)$/m);
      expect(stdout).toMatch(/^  - \(\d+ more: GET \/preferences\)$/m);
      expect(stdout).not.toContain('QUOTED');
      expect(files()).toEqual(before);

      // Two at the same time get different answers; one right after them gets none. Each shows only its own.
      const learnedHead = "<auto-learned-preference src='correction-loop'>\n  - x\n</auto-learned-preference>";
      answerFor = (scope) => (scope === 'none' ? '' : `${list(scope === 'owner' ? 'First' : 'Second', 5)}\n${learnedHead}`);
      const input = JSON.stringify({ source, session_id: 'fern' });
      const [a, b] = await Promise.all([runHook('session-start', input, 'one', 'owner'), runHook('session-start', input, 'two', 'system')]);
      expect([a.stdout.includes('First 0'), a.stdout.includes('Second 0')]).toEqual([true, false]);
      expect([b.stdout.includes('First 0'), b.stdout.includes('Second 0')]).toEqual([false, true]);
      const none = (await runHook('session-start', input, 'three', 'none')).stdout;
      expect(none).not.toMatch(/First 0|Second 0|QUOTED/);
      expect(files()).toEqual(before);
    } finally { prefBlock = learned; answerFor = null; }
  }, 60_000);

  it('Codex gets who the agent is, the own sentences and the wishes within the 10,000 bytes it passes on; other engines get what they got', async () => {
    const instar = path.join(tmpDir, '.instar');
    const hooks = path.join(instar, 'hooks', 'instar');
    const guide = path.join(instar, 'state', 'pending-upgrade-guide.md');
    fs.mkdirSync(hooks, { recursive: true });
    fs.mkdirSync(path.dirname(guide), { recursive: true });
    fs.writeFileSync(path.join(hooks, 'fit-recovery-output.mjs'), PostUpdateMigrator.getFitRecoveryOutput(), { mode: 0o755 });
    fs.writeFileSync(path.join(instar, 'AGENT.md'), `# Fern\nI look after the seeds of the garden club.\n${'word '.repeat(400)}`);
    fs.writeFileSync(guide, `${'Label the new shelf. '.repeat(1100)}LAST-LINE-OF-THE-GUIDE`);
    const learned = prefBlock;
    const start = async (engine: string) => (await runHook('session-start', '{"source":"compact","session_id":"fern"}', `start-${engine}`, undefined, TOPIC, engine)).stdout;
    try {
      // Three bytes a letter: a text under 10,000 characters can still be over 10,000 bytes.
      prefBlock = ['<operator-own-sentences>', 'The operator wrote these.', '', ...Array.from({ length: 40 }, (_, i) => `  - "Own ${i}: 種の箱が散らかっていたら片付けてよい。"`), '</operator-own-sentences>',
        "<auto-learned-preference src='correction-loop'>", 'Learned.', '', ...Array.from({ length: 90 }, (_, i) => `  - Wish ${i}: 納屋のすべての袋に名札を付ける。`), '</auto-learned-preference>'].join('\n');
      const codex = await start('codex-cli');
      expect(Buffer.byteLength(codex)).toBeLessThan(10_000);
      expect(codex).toContain('I look after the seeds of the garden club.');
      expect(codex).toContain('Own 0: 種の箱');
      expect(codex).toContain('Wish 0: 納屋');
      expect(codex).toContain(TOPIC_OP_BLOCK);
      // What it is told about the rest is true for Codex, and the rest is there.
      expect(codex).toContain('over the size Codex passes to you');
      expect(codex).not.toContain('Read tool');
      const whole = fs.readFileSync(/with the shell \(sed -n\) before your first task: (\S+)/.exec(codex)![1], 'utf-8');
      expect(whole).toContain('LAST-LINE-OF-THE-GUIDE');

      const other = await start('gemini-cli');
      expect(other).toContain('LAST-LINE-OF-THE-GUIDE');
      expect(other).not.toContain('CONDENSED');
    } finally {
      prefBlock = learned;
      SafeFsExecutor.safeRmSync(guide, { force: true, operation: 'session-hooks-full-run-injections:guide' });
    }
  }, 60_000);

  it.each(['session-start', 'compaction-recovery'] as const)('%s: a server that answers too late costs the operator no wish, nobody else gets them, and a wish taken back stays away', async (name) => {
    const stateDir = path.join(tmpDir, '.instar');
    const prefs = path.join(stateDir, 'preferences.json');
    const ask = (scope: string, topic: string = TOPIC) => runHook(name, '{"source":"startup"}', `${name}-${scope}-${topic}`, scope, topic).then((r) => r.stdout);
    const missing = 'The wishes of the operator could not be loaded';
    new PreferencesManager(stateDir).recordPreference({ learning: 'Label every bag.', ownWords: '"Please label each one." (7)', dedupeKey: 'user-preference:label', confidence: 0.9 });
    const app = express();
    const proofs = new Set<string | undefined>();
    app.use('/preferences/session-context', (req, _res, next) => { proofs.add(req.get('X-Instar-Bind-Token')); next(); });
    app.use('/', createRoutes({
      config: { projectName: 'full-hook-e2e', projectDir: tmpDir, stateDir, port, authToken: TOKEN, monitoring: { correctionLearning: { enabled: true } }, sessions: {}, scheduler: {} },
      sessionManager: { listRunningSessions: () => [], memoryPrivacyStatus: () => ({ enabled: true, multiPerson: true }) },
      state: { getJobState: () => null, getSession: () => null, get: () => null },
      telegram: { getLearningOwner: () => 42 },
      startTime: new Date(),
    } as unknown as RouteContext));
    try {
      real = { app };
      const inTime = await ask('owner');
      expect(inTime).toContain('Label every bag.');
      expect(inTime).not.toContain('did not answer in time');
      expect([...proofs]).toEqual(['start-proof']); // the start proves whose session it is

      expect(inTime).toContain('are left out here');

      real.late = true;
      const [owner, person, elsewhere] = await Promise.all([ask('owner'), ask('person-fern'), ask('owner', '4343')]);
      expect(owner).toContain('Label every bag.');
      expect(owner).toContain('are left out here');
      for (const text of [inTime, owner]) expect(text).not.toContain('Please label each one');
      expect(owner).toMatch(/did not answer in time\. This is the list as it stood on \d{4}-\d\d-\d\d at \d\d:\d\d\./);
      for (const other of [person, elsewhere]) {
        expect(other).toContain(missing);
        expect(other).not.toContain('Label every bag.');
      }

      // A server that is still starting answers 503 at once. That is no answer about the wishes; "switched off" is one.
      const working = real.app;
      const says = (body: object) => { const small = express(); small.use((_req, res) => { res.status(503).json(body); }); return small; };
      real = { app: says({ status: 'starting' }) };
      expect(await ask('owner')).toContain('Label every bag.');
      // A session without a label gets the kept answer only while one person is proven to reach the agent.
      await allAnswered(); // an answer that comes late clears kept answers, so it must be out before one is laid there
      const kept = path.join(stateDir, 'state', 'last-wishes');
      // Right after an update the copy can still be one from before, with exact words: it is not used.
      const copy = path.join(kept, `owner-${TOPIC}.json`);
      const marked = fs.readFileSync(copy, 'utf8');
      fs.writeFileSync(copy, JSON.stringify({ ...JSON.parse(marked), reworded: undefined, block: '<x>\nPlease label each one.\n</x>' }));
      const updated = await ask('owner');
      expect(updated).toContain(missing);
      expect(updated).not.toContain('Please label each one');
      fs.writeFileSync(copy, marked);
      const config = path.join(stateDir, 'config.json');
      const plain = fs.readFileSync(config, 'utf8');
      fs.copyFileSync(path.join(kept, `owner-${TOPIC}.json`), path.join(kept, `open-${TOPIC}.json`));
      fs.writeFileSync(config, JSON.stringify({ ...JSON.parse(plain), memoryPrivacy: { enabled: true } }));
      const one = { multiPerson: false, baselineDone: true, baselineSingle: true };
      for (const people of [one, { ...one, multiPerson: true }, { ...one, baselineSingle: false }]) {
        fs.writeFileSync(path.join(stateDir, 'state', 'memory-privacy.json'), JSON.stringify(people));
        const unlabelled = await ask('');
        expect(unlabelled.includes('Label every bag.'), JSON.stringify(people)).toBe(people === one);
        expect(unlabelled.includes(missing)).toBe(people !== one);
      }
      // Privacy switched off since: the copy still holds no exact words.
      fs.writeFileSync(config, JSON.stringify({ ...JSON.parse(plain), memoryPrivacy: { enabled: false } }));
      expect(await ask('')).not.toContain('Please label each one');
      fs.writeFileSync(config, plain);
      real = { app: says({ error: 'correction-learning disabled' }) };
      const off = await ask('owner');
      expect(off).not.toContain('Label every bag.');
      expect(off).not.toContain(missing);
      real = { app: working, late: true };

      // Taken back while the server is slow: the kept answer is older than the list.
      await allAnswered(); // an answer that comes late is still kept, so it must be out before the wish is taken back
      fs.writeFileSync(prefs, JSON.stringify({ ...JSON.parse(fs.readFileSync(prefs, 'utf8')), preferences: [] }));
      const after = await ask('owner');
      expect(after).toContain(missing);
      expect(after).not.toContain('Label every bag.');
    } finally {
      real = null;
      await allAnswered();
      SafeFsExecutor.safeRmSync(prefs, { force: true, operation: 'session-hooks-full-run-injections:wishes' });
    }
  }, 600_000); // about twelve whole starts; ends only a real hang
});
