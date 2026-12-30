/**
 * The whole way of an outage notice: the real watchdog script, run as a program, finds an agent whose
 * server does not answer; a neighbour's real POST /attention and real TelegramAdapter carry the
 * notice; the message is caught at the adapter's network call. The neighbour's tone gate refuses
 * everything it is asked, as it refuses an alert without a question.
 *
 * Nothing of this computer is touched: own launch folder, own state folder, own HOME, free ports, and
 * a stand-in for launchctl first in the PATH.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { writeStandInScript } from '../helpers/standInScript.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { TelegramOriginHoldError } from '../../src/messaging/telegram-origin/types.js';
import { NotificationSelectivityGate } from '../../src/messaging/NotificationSelectivityGate.js';
import { MessagingToneGate } from '../../src/core/MessagingToneGate.js';
import type { IntelligenceProvider } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { freePort } from '../helpers/freePort.js';

const WATCHDOG = path.resolve(__dirname, '..', '..', 'src', 'templates', 'scripts', 'instar-watchdog.sh');
// The watchdog runs under launchd; like its other shell tests this one runs on darwin.
const itDarwin = process.platform === 'darwin' ? it : it.skip;
const HUB = 5151;
// Each round starts many small programs, and a busy computer starts them slowly. The cases say nothing about
// speed, so this limit is only there to end a real hang.
const HANG_MS = 600_000;
const TIME = String.raw`\d\d:\d\d [A-Z]{2,5}`;

let tmp: string;
let closers: Array<() => Promise<unknown>>;

const at = (...parts: string[]) => path.join(tmp, ...parts);
const state = (file: string) => at('state', file);
const listen = (server: Server, port = 0) => new Promise<number>((resolve, reject) => {
  server.once('error', reject);
  server.listen(port, '127.0.0.1', () => resolve((server.address() as AddressInfo).port));
});
const close = (server: Server) => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); });

/** An agent's home and its launch file. Nothing in it can be repaired, so the watchdog's look finds nothing to do. */
function install(name: string, port: number): void {
  const home = at('agents', name, '.instar');
  fs.mkdirSync(path.join(home, 'shadow-install/node_modules/instar/dist'), { recursive: true });
  fs.writeFileSync(path.join(home, 'shadow-install/node_modules/instar/dist/cli.js'), '');
  fs.mkdirSync(path.join(home, 'bin'), { recursive: true });
  fs.symlinkSync(process.execPath, path.join(home, 'bin/node'));
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ port, projectName: name, authToken: 'fixture' }));
  fs.writeFileSync(at('LaunchAgents', `ai.instar.${name}.plist`),
    `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>WorkingDirectory</key><string>${at('agents', name)}</string></dict></plist>`);
}

/** A launcher that is no agent's own: `folder` is the agent folder it names, or null for none. */
function job(name: string, folder: string | null): void {
  const dir = folder === null ? '' : `<key>WorkingDirectory</key><string>${at('agents', folder)}</string>`;
  fs.writeFileSync(at('LaunchAgents', `ai.instar.${name}.plist`),
    `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>${dir}</dict></plist>`);
}

/** What the send store throws when a message fails, by what happened to it. */
const FAILS = {
  'the receipt is lost': () => new TelegramOriginHoldError('transport-acceptance-unknown', 'fixture', 'outcome-unknown'),
  'no connection': () => new TelegramOriginHoldError('telegram-connect-failed', 'fixture'),
  'refused for good': () => new TelegramOriginHoldError('telegram-400', 'fixture', 'known-failed'),
};

interface Neighbour { port: number; over: { telegram?: keyof typeof FAILS }; said: string[]; asked: () => number; adapter: TelegramAdapter; down: () => Promise<void> }

/** A healthy agent: real route, real adapter, a tone gate that refuses, and only chosen notices are sent. */
async function neighbour(name: string, over: { port?: number; upMs?: number; telegram?: keyof typeof FAILS } = {}): Promise<Neighbour> {
  const said: string[] = [];
  let asked = 0;
  const dir = at('neighbour', name);
  fs.mkdirSync(dir, { recursive: true });
  const adapter = new TelegramAdapter({ token: 'fixture', chatId: '-100', pollIntervalMs: 100, getAttentionHubTopicId: () => HUB }, dir);
  vi.spyOn(adapter as unknown as { apiCall: (m: string, p: Record<string, unknown>) => Promise<unknown> }, 'apiCall')
    .mockImplementation(async (method, params) => {
      if (method === 'sendMessage') {
        const text = String(params.text).replace(/<[^>]+>/g, '').replace(/&#39;/g, "'");
        // As the send store does: a text whose receipt is missing is not sent a second time.
        if (over.telegram === 'the receipt is lost' && said.includes(text)) throw new TelegramOriginHoldError('duplicate-content', 'fixture', 'suppressed');
        if (!over.telegram || over.telegram === 'the receipt is lost') said.push(text);
        if (over.telegram) throw FAILS[over.telegram]();
      }
      return { ok: true, message_id: said.length + 1, message_thread_id: HUB };
    });
  const gate = new NotificationSelectivityGate(dir, `m-${name}`, () => ({ enabled: true, dryRun: false }));
  adapter.selectivity = gate;
  const provider = { evaluate: async () => { asked++; return JSON.stringify({ pass: false, rule: 'B14_HEALTH_ALERT_NO_CTA', issue: 'no question', suggestion: '' }); } };
  const app = express();
  app.use(express.json());
  const started = Date.now() - (over.upMs ?? 3_600_000);
  app.get('/health', (_req, res) => { res.json({ status: 'ok', uptime: Date.now() - started, project: name }); });
  app.use('/', createRoutes({
    config: { projectName: name, projectDir: dir, stateDir: path.join(dir, '.instar'), port: 0, authToken: 'fixture' },
    telegram: adapter, messagingToneGate: new MessagingToneGate(provider as unknown as IntelligenceProvider),
    state: { getJobState: () => null, getSession: () => null, listSessions: () => [] },
    startTime: new Date(), currentInboundByTopic: new Map(),
  } as unknown as RouteContext));
  const server = createServer(app);
  const port = await listen(server, over.port);
  if (!over.port) install(name, port);
  const down = () => close(server);
  closers.push(down, () => adapter.stop(), async () => { await gate.close?.(); });
  return { port, over, said, asked: () => asked, adapter, down };
}

/** An agent whose server is down, and a way to bring it up again on the same port. */
async function deadAgent(name: string): Promise<{ up: (answer?: () => number, as?: string) => Promise<() => Promise<void>> }> {
  const port = await freePort();
  install(name, port);
  return {
    up: async (answer = () => 200, as = name) => {
      const server = createServer((_req, res) => { res.statusCode = answer(); res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ project: as })); });
      await listen(server, port);
      const down = () => close(server);
      closers.push(down);
      return down;
    },
  };
}

/** One run of the watchdog, half an hour after the one before. */
async function round(times = 1, advance = true, dryRun = false): Promise<void> {
  for (let i = 0; i < times; i++) {
    for (const file of fs.readdirSync(at('state'))) if (advance && file.endsWith('.last-heal')) fs.writeFileSync(state(file), '0');
    const env: NodeJS.ProcessEnv = {
      ...process.env, HOME: tmp, PATH: `${at('bin')}:${process.env.PATH}`,
      INSTAR_WATCHDOG_LAUNCH_AGENTS_DIR: at('LaunchAgents'), INSTAR_WATCHDOG_STATE_DIR: at('state'),
      INSTAR_WATCHDOG_LOG_FILE: at('watchdog.log'), INSTAR_WATCHDOG_NODE_BIN: process.execPath,
      INSTAR_ALWAYS_AVAILABLE_DIR: at('none'),
    };
    delete env.INSTAR_AUTH_TOKEN;
    const code = await new Promise((resolve, reject) => {
      const child = spawn('/bin/bash', dryRun ? [WATCHDOG, '--dry-run'] : [WATCHDOG], { env, stdio: 'ignore' });
      child.on('error', reject);
      child.on('close', resolve);
    });
    expect(code).toBe(0);
  }
}

/** What two failed looks leave behind. The case about the whole way of an outage holds it against the real marks. */
const twoLooks = (since = Math.floor(Date.now() / 1000)) => ({ outage: `${since} 1 no 0 -\n`, 'consecutive-heal-fails': '2\n' });

/** Down until the third look, the one that tells. The two before it are laid down as marks: each saves a whole round. */
async function thirdLook(name = 'blue-lamp'): Promise<void> {
  for (const [mark, text] of Object.entries(twoLooks())) fs.writeFileSync(state(`ai.instar.${name}.${mark}`), text, { flag: 'wx' }); // a mark left from an earlier outage is a fault
  await round();
}

/** Pause an agent's recovery rule, as a planned restart or an owned repair does, or end the pause. */
function pause(name: string, on = true): void {
  const dir = at('agents', name, '.instar', 'recovery');
  const digest = (file: string) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const plist = at('LaunchAgents', `ai.instar.${name}.plist`);
  const hold = path.join(dir, 'watchdog-hold.json');
  const label = `ai.instar.${name}`;
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(at('entry.mjs'), "console.log(JSON.stringify({ admitted: true, guarded: false }));\n", { mode: 0o600 });
  fs.writeFileSync(path.join(dir, 'host.json'), JSON.stringify({ agentId: name, serviceLabel: label, watchdog: {
    kind: 'agent-rule', label: 'ai.instar.watchdog', targetLabel: label, script: WATCHDOG, scriptDigest: digest(WATCHDOG),
    plist, ownershipDigest: digest(plist), holdFile: hold, eventsFile: path.join(dir, 'watchdog-events.jsonl'), entrypoint: at('entry.mjs'),
  } }), { mode: 0o600 });
  const left = on ? 55_000 : -1;
  fs.writeFileSync(hold, JSON.stringify({
    version: 1, label, scriptDigest: digest(WATCHDOG), plistDigest: digest(plist), deadline: Date.now() + left,
    monotonicDeadline: Number(process.hrtime.bigint() / 1_000_000n) + left,
    bootId: execFileSync('/usr/sbin/sysctl', ['-n', 'kern.bootsessionuuid'], { encoding: 'utf8' }).trim(),
  }), { mode: 0o600 });
}

/** Move a recorded moment of a mark back by some seconds. */
function age(file: string, field: number, seconds: number): void {
  const fields = fs.readFileSync(state(file), 'utf-8').trim().split(' ');
  fields[field] = String(Number(fields[field]) - seconds);
  fs.writeFileSync(state(file), fields.join(' ') + '\n');
}

describe('an agent\'s server is down: one notice, and one when it is back', () => {
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'watchdog-outage-'));
    closers = [];
    for (const dir of ['bin', 'state', 'LaunchAgents']) fs.mkdirSync(at(dir));
    // The watchdog waits one second before each reload. Here the wait is written down, not waited for.
    writeStandInScript(at('bin/sleep'), '#!/bin/bash\necho "$1" >> "$HOME/waits"\n');
    writeStandInScript(at('bin/launchctl'), `#!/bin/bash
if [ "$1" = list ]; then
  if [[ "$2" = *.fails ]] || { [ "$2" = ai.instar.blue-lamp ] && [ -f "$HOME/crashing" ]; }; then
    echo '"LastExitStatus" = 1;'
  else
    echo '"PID" = 4242;'
  fi
elif [ "$1" = bootstrap ]; then
  echo "$3" >> "$HOME/reloads"
fi
exit 0
`);
  });
  afterEach(async () => {
    for (const fn of closers) await fn();
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/e2e/fleet-watchdog-outage-notice.test.ts:cleanup' });
  });

  const count = () => state('ai.instar.blue-lamp.consecutive-heal-fails');
  const last = 'ai.instar.blue-lamp.last-heal';
  const conflict = () => state('ai.instar.blue-lamp.bind-fail-conflict');
  function staleLock() {
    const lock = at('agents', 'blue-lamp', '.instar', 'lifeline.lock');
    fs.writeFileSync(lock, '');
    fs.utimesSync(lock, 1, 1);
  }

  for (const failure of ['crash loop', 'port conflict']) {
    itDarwin(failure + ': counts accepted reloads and tells once on a later failed check before another repair is due', async () => {
      const helper = await neighbour('helper');
      const dead = await deadAgent('blue-lamp');
      if (failure === 'crash loop') fs.writeFileSync(at('crashing'), '');
      else await dead.up(() => 200, 'other');
      for (let n = 1; n <= 3; n++) {
        staleLock();
        await round();
        expect(fs.readFileSync(count(), 'utf8').trim()).toBe(String(n));
        expect(helper.said).toEqual([]);
      }
      if (failure === 'port conflict') expect(fs.readFileSync(conflict(), 'utf8').trim()).toBe('other');
      age(last, 0, 45);
      await round(1, false);
      expect(helper.said).toEqual([]);
      age(last, 0, 255);
      await round(1, false);
      expect(helper.said).toHaveLength(1);
      expect(helper.said[0]).toContain('I looked 3 times');
      if (failure === 'port conflict') expect(helper.said[0]).toContain('other is using its port');
      expect(fs.existsSync(count())).toBe(false);
      await round(2, false);
      expect(helper.said).toHaveLength(1);
      expect(fs.readFileSync(at('reloads'), 'utf8').trim().split('\n')).toHaveLength(3);
      expect(fs.readFileSync(at('waits'), 'utf8')).toBe('1\n1\n1\n');
    }, HANG_MS);
  }

  itDarwin('a refused outage waits half an hour across probes and keeps the pending receipt', async () => {
    let posts = 0;
    const app = express();
    app.get('/health', (_req, res) => { res.json({ status: 'ok', project: 'older' }); });
    app.post('/attention', (_req, res) => { posts++; res.status(422).json({ error: 'tone-gate-blocked' }); });
    const server = createServer(app);
    install('older', await listen(server));
    closers.push(() => close(server));
    await deadAgent('blue-lamp');
    const outage = 'ai.instar.blue-lamp.outage';
    const earlier = Math.floor(Date.now() / 1000) - 300;
    const pending = `${earlier} 1 pending ${earlier} ai.instar.older`;
    fs.writeFileSync(state(outage), pending + '\n');
    fs.writeFileSync(count(), '3');
    fs.writeFileSync(state(last), String(earlier));
    await round(1, false);
    expect(posts).toBe(3); // One attempt tries each of the three supported wordings.
    await round(2, false);
    expect(posts).toBe(3);
    const fields = fs.readFileSync(state(outage), 'utf8').trim().split(' ');
    expect(fields.slice(0, 5).join(' ')).toBe(pending);
    expect(Number(fields[5]) - Math.floor(Date.now() / 1000)).toBeGreaterThan(1650);
    age(outage, 5, 1801);
    age(last, 0, 1801);
    await round(1, false);
    expect(posts).toBe(6);
  }, HANG_MS);

  itDarwin('an earlier port conflict is absent from a later crash notice', async () => {
    const helper = await neighbour('helper');
    const dead = await deadAgent('blue-lamp');
    const stop = await dead.up(() => 200, 'other');
    staleLock();
    await round();
    expect(fs.readFileSync(conflict(), 'utf8').trim()).toBe('other');
    await stop();
    fs.writeFileSync(at('crashing'), '');
    for (let n = 0; n < 2; n++) {
      staleLock();
      await round();
      expect(fs.existsSync(conflict())).toBe(false);
    }
    expect(helper.said).toEqual([]);
    age(last, 0, 300);
    await round(1, false);
    expect(helper.said).toHaveLength(1);
    expect(helper.said[0]).not.toContain('is using its port');
  }, HANG_MS);

  itDarwin('a third accepted reload that recovers after 45 seconds clears its history without any notice', async () => {
    const helper = await neighbour('helper');
    const dead = await deadAgent('blue-lamp');
    fs.writeFileSync(count(), '2');
    staleLock();
    await round();
    expect(fs.readFileSync(count(), 'utf8').trim()).toBe('3');
    expect(fs.existsSync(conflict())).toBe(false);
    age(last, 0, 45);
    await dead.up();
    await round(1, false);
    for (const file of [count(), conflict(), state('ai.instar.blue-lamp.outage')]) expect(fs.existsSync(file)).toBe(false);
    expect(helper.said).toEqual([]);
  }, HANG_MS);

  itDarwin('a simulated repair, a planned restart and a paused rule do not announce a failed reload', async () => {
    const helper = await neighbour('helper');
    await deadAgent('blue-lamp');
    fs.writeFileSync(count(), '2');
    staleLock();
    await round(1, false, true);
    expect(fs.readFileSync(count(), 'utf8').trim()).toBe('2');
    fs.writeFileSync(count(), '3');
    fs.writeFileSync(state(last), String(Math.floor(Date.now() / 1000) - 60));
    await round(1, false);
    expect(helper.said).toEqual([]);
    age(last, 0, 300);
    pause('blue-lamp');
    await round(1, false);
    expect(fs.readFileSync(count(), 'utf8').trim()).toBe('3');
    expect(fs.existsSync(at('reloads'))).toBe(false);
    expect(helper.said).toEqual([]);
  }, HANG_MS);

  itDarwin('a helper reloaded repeatedly in a healthy server folder never earns a server notice or count', async () => {
    const helper = await neighbour('helper');
    const agent = await deadAgent('blue-lamp');
    await agent.up();
    job('blue-lamp.fails', 'blue-lamp');
    for (let n = 0; n < 3; n++) {
      staleLock();
      await round();
    }
    expect(fs.readFileSync(at('reloads'), 'utf8').trim().split('\n')).toHaveLength(3);
    expect(fs.existsSync(state('ai.instar.blue-lamp.fails.consecutive-heal-fails'))).toBe(false);
    expect(helper.said).toEqual([]);
  }, HANG_MS);

  itDarwin('sends what stopped and since when, once, however long it lasts, and once that it is back', async () => {
    const helper = await neighbour('helper');
    const dead = await deadAgent('blue-lamp');
    await round(2);
    expect(helper.said).toEqual([]);
    const since = Number(fs.readFileSync(state('ai.instar.blue-lamp.outage'), 'utf8').split(' ')[0]);
    for (const [mark, text] of Object.entries(twoLooks(since))) expect(fs.readFileSync(state(`ai.instar.blue-lamp.${mark}`), 'utf8')).toBe(text);
    // It began yesterday. Set before the notice: the start is part of the notice's id and never changes later.
    age('ai.instar.blue-lamp.outage', 0, 90_000);
    await round();
    expect(helper.said).toHaveLength(1);
    expect(helper.said[0]).toMatch(new RegExp(`blue-lamp's server is down\\. I first detected the outage at ${TIME} on \\d+ [A-Z][a-z]+\\. It does not answer messages until it is back\\.`));
    expect(helper.said[0]).toContain('I looked 3 times for something I could repair and did not get it running. I keep trying and will tell you when it is back.');
    expect(helper.said[0]).not.toContain('?');
    expect(helper.asked()).toBe(0); // fixed words: no model is asked

    // A day and more later, after as many rounds as led to the first notice: nothing more.
    age('ai.instar.blue-lamp.outage', 3, 90_000);
    await round(4);
    expect(helper.said).toHaveLength(1);

    await dead.up();
    await round(2);
    expect(helper.said).toHaveLength(2);
    expect(helper.said[1]).toMatch(new RegExp(`blue-lamp's server is running again\\. I confirmed the recovery at ${TIME}\\. I first detected the outage at ${TIME} on \\d+ [A-Z][a-z]+\\.`));
    expect(fs.readdirSync(at('state')).filter((f) => f.startsWith('ai.instar.blue-lamp'))).toEqual(['ai.instar.blue-lamp.last-good-node']);
    expect(helper.adapter.getAttentionItems('OPEN')).toEqual([]);
  }, HANG_MS);

  itDarwin('a server that comes back before the third look is never mentioned', async () => {
    const helper = await neighbour('helper');
    const dead = await deadAgent('blue-lamp');
    await round(2);
    await dead.up();
    await round(2);
    expect(helper.said).toEqual([]);
  }, HANG_MS);

  itDarwin('a server that answers at the last look before sending is not reported', async () => {
    const helper = await neighbour('helper');
    const dead = await deadAgent('blue-lamp');
    await round(2);
    let looks = 0;
    await dead.up(() => (++looks === 1 ? 503 : 200));
    await round();
    expect(looks).toBe(2);
    expect(helper.said).toEqual([]);
  }, HANG_MS);

  itDarwin('a server that was paused on purpose is not counted and not told, also when another one uses its port', async () => {
    const helper = await neighbour('helper');
    await deadAgent('blue-lamp');
    await (await deadAgent('red-lamp')).up(() => 200, 'green-lamp');
    await round(2);
    const paused = ['blue-lamp', 'red-lamp'];
    for (let i = 0; i < 2; i++) { paused.forEach((name) => pause(name)); await round(); }
    expect(helper.said).toEqual([]);
    for (const name of paused) expect(fs.readFileSync(state(`ai.instar.${name}.consecutive-heal-fails`), 'utf-8').trim()).toBe('2');
    paused.forEach((name) => pause(name, false));
    await round();
    expect(helper.said).toHaveLength(2);
    const told = helper.said.join('\n');
    expect(told).toContain("blue-lamp's server is down. I first detected");
    expect(told).toContain("red-lamp's server is down. green-lamp is using its port. I first detected");
  }, HANG_MS);

  itDarwin('the same server down again is told again', async () => {
    const helper = await neighbour('helper');
    const dead = await deadAgent('blue-lamp');
    await thirdLook();
    const down = await dead.up();
    await round();
    await down();
    await thirdLook();
    expect(helper.said.map((t) => /server is (down|running again)/.exec(t)?.[1])).toEqual(['down', 'running again', 'down']);
    expect(helper.said[2]).toMatch(new RegExp(`I first detected the outage at ${TIME}\\. It does not answer`)); // today: no date
  }, HANG_MS);

  itDarwin('two servers down at once are two notices', async () => {
    const helper = await neighbour('helper');
    await deadAgent('blue-lamp');
    await deadAgent('red-lamp');
    await round(3);
    expect(helper.said.map((t) => /(\S+)'s server is down/.exec(t)?.[1]).sort()).toEqual(['blue-lamp', 'red-lamp']);
  }, HANG_MS);

  itDarwin('helper jobs that name the agent\'s folder, or none, are not servers: one outage stays one notice and one "back"', async () => {
    const helper = await neighbour('helper');
    const dead = await deadAgent('blue-lamp');
    job('blue-lamp.link-watch', 'blue-lamp');
    job('blue-lamp.fails', 'blue-lamp');
    job('cleaning.fails', null);
    await round(4);
    expect(helper.said).toHaveLength(1);
    expect(helper.said[0]).toContain("blue-lamp's server is down");
    await dead.up();
    await round(3);
    expect(helper.said).toHaveLength(2);
    expect(helper.said[1]).toContain("blue-lamp's server is running again");
    expect(fs.readdirSync(at('state')).filter((f) => /\.(outage|recovery-owed)$/.test(f))).toEqual([]);
    expect(fs.readFileSync(at('watchdog.log'), 'utf-8')).toContain('CRASH-LOOP: ai.instar.cleaning.fails'); // still looked after
  }, HANG_MS);

  itDarwin('an agent whose launcher does not carry its name is still told, if no other launcher runs its folder', async () => {
    const helper = await neighbour('helper');
    for (const name of ['blue-lamp', 'moved', 'copied']) await deadAgent(name);
    const rename = (agent: string, projectName: string) => {
      const file = at('agents', agent, '.instar', 'config.json');
      fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf-8')), projectName }));
    };
    rename('moved', 'no-launcher-of-this-name');
    rename('copied', 'blue-lamp'); // the name of another agent, in a folder of its own
    await round(3);
    expect(helper.said.map((t) => /(\S+)'s server is down/.exec(t)?.[1]).sort()).toEqual(['blue-lamp', 'copied', 'moved']);
  }, HANG_MS);

  itDarwin('failing that began before the start was recorded: says so instead of guessing', async () => {
    const helper = await neighbour('helper');
    await deadAgent('blue-lamp');
    fs.writeFileSync(state('ai.instar.blue-lamp.consecutive-heal-fails'), '2\n');
    await round();
    expect(helper.said).toHaveLength(1);
    expect(helper.said[0]).toContain("blue-lamp's server is down. I do not know since when. It does not answer messages");
  }, HANG_MS);

  itDarwin('a name that does not fit the fixed form is left out, and the substitute goes out', async () => {
    const helper = await neighbour('helper');
    await deadAgent('blue lamp');
    await thirdLook('blue lamp');
    expect(helper.asked()).toBe(0);
    expect(helper.said).toHaveLength(1);
    expect(helper.said[0]).toContain('The server of one of the agents on this computer stopped working, and I have not been able to repair it.');
    expect(helper.said[0]).not.toContain('blue lamp');
  }, HANG_MS);

  itDarwin('the receipt of the outage was lost and the neighbour has restarted since: "back" is still said', async () => {
    const first = await neighbour('helper', { telegram: 'the receipt is lost' });
    const dead = await deadAgent('blue-lamp');
    await thirdLook();
    expect(first.said).toHaveLength(1);
    expect(fs.readFileSync(state('ai.instar.blue-lamp.outage'), 'utf8')).toContain(' pending ');
    await first.down();
    await first.adapter.stop();
    const again = await neighbour('helper', { port: first.port, upMs: 0 });
    await dead.up();
    await round(2);
    expect(again.said).toHaveLength(1);
    expect(again.said[0]).toContain("blue-lamp's server is running again");
  }, HANG_MS);

  itDarwin.each([['the receipt is lost', 1], ['no connection', 0]] as const)('the outage may have arrived, or may still (%s): "back" is said as soon as it can be', async (telegram, arrived) => {
    const helper = await neighbour('helper', { telegram });
    const dead = await deadAgent('blue-lamp');
    await thirdLook();
    expect(helper.said).toHaveLength(arrived);
    helper.over.telegram = undefined;
    await dead.up();
    await round(2);
    expect(helper.said).toHaveLength(arrived + 1);
    expect(helper.said[arrived]).toContain("blue-lamp's server is running again");
  }, HANG_MS);

  itDarwin('Telegram refused the outage for good: no "back" is said', async () => {
    const helper = await neighbour('helper', { telegram: 'refused for good' });
    const dead = await deadAgent('blue-lamp');
    await thirdLook();
    expect(fs.readFileSync(state('ai.instar.blue-lamp.outage'), 'utf8')).toContain(' pending ');
    helper.over.telegram = undefined;
    await dead.up();
    await round();
    expect(helper.said).toEqual([]);
    expect(fs.existsSync(state('ai.instar.blue-lamp.recovery-owed'))).toBe(false);
  }, HANG_MS);

  itDarwin('the neighbour that told it is gone: another one says that it is back; an outage nobody heard of has no "back"', async () => {
    const first = await neighbour('a-helper');
    const dead = await deadAgent('blue-lamp');
    await thirdLook();
    expect(first.said).toHaveLength(1);
    const second = await neighbour('b-helper');
    await first.down();
    const down = await dead.up();
    await round();
    expect(second.said).toEqual([]); // for one hour the first one is waited for
    age('ai.instar.blue-lamp.recovery-owed', 3, 3700);
    await round();
    expect(second.said).toHaveLength(1);
    expect(second.said[0]).toContain("blue-lamp's server is running again");
    // Now nobody can be reached, so the next outage is told to no one, and neither is its end.
    await down();
    await second.down();
    SafeFsExecutor.safeRmSync(at('LaunchAgents', 'ai.instar.a-helper.plist'), { force: true, operation: 'test' });
    await thirdLook();
    await dead.up();
    await round();
    expect(fs.existsSync(state('ai.instar.blue-lamp.recovery-owed'))).toBe(false);
  }, HANG_MS);

  itDarwin('a neighbour on the version before this one refuses the new words: it takes the old ones, and "back" waits until it is updated', async () => {
    const posts: Array<Record<string, string>> = [];
    let updated = false;
    const app = express();
    app.use(express.json());
    app.get('/health', (_req, res) => { res.json({ status: 'ok', project: 'older' }); });
    app.post('/attention', (req, res) => {
      posts.push(req.body);
      // Before this change every alert had to end in a question.
      const taken = updated || /\?$/.test(req.body.description || req.body.summary);
      res.status(taken ? 201 : 422).json(taken ? { id: req.body.id, status: 'OPEN' } : { error: 'tone-gate-blocked' });
    });
    app.use((_req, res) => { res.json({}); });
    const server = createServer(app);
    install('older', await listen(server));
    closers.push(() => close(server));
    const dead = await deadAgent('blue-lamp');
    await thirdLook();
    expect(posts).toHaveLength(3);
    expect(posts[2]).toMatchObject({
      title: 'Something stopped working', priority: 'HIGH', description: 'Want me to dig in?',
      summary: "Something on my end stopped working and I haven't been able to fix it on my own.",
    });
    expect(posts[2]).not.toHaveProperty('sourceContext');
    const { isFixedHealthAlert } = await import('../../src/messaging/fixedHealthAlerts.js');
    expect(isFixedHealthAlert(posts[2] as never)).toBe(true); // an updated neighbour knows these words too
    await round(4);
    expect(posts).toHaveLength(3); // told once

    await dead.up();
    await round(3);
    expect(posts.slice(3).map((p) => p.title)).toEqual(["blue-lamp's server is back", "The agent's server is back"]); // one try in half an hour
    updated = true;
    age('ai.instar.blue-lamp.recovery-owed', 5, 1900);
    await round(2);
    expect(posts).toHaveLength(6);
    expect(posts[5].title).toBe("blue-lamp's server is back");
    expect(fs.existsSync(state('ai.instar.blue-lamp.recovery-owed'))).toBe(false);
  }, HANG_MS);

  itDarwin('settings that cannot be read are no answer: the outage stands until the server answers', async () => {
    const helper = await neighbour('helper');
    const dead = await deadAgent('blue-lamp');
    await thirdLook();
    expect(helper.said).toHaveLength(1);
    const file = at('agents', 'blue-lamp', '.instar', 'config.json');
    const settings = fs.readFileSync(file, 'utf-8');
    fs.writeFileSync(file, '{ "port": ');
    await round(2);
    expect(helper.said).toHaveLength(1);
    expect(fs.existsSync(state('ai.instar.blue-lamp.outage'))).toBe(true);
    fs.writeFileSync(file, settings);
    await dead.up();
    await round();
    expect(helper.said).toHaveLength(2);
    expect(helper.said[1]).toContain("blue-lamp's server is running again");
  }, HANG_MS);

  itDarwin('an agent that was uninstalled while its outage stood is forgotten without a word', async () => {
    const helper = await neighbour('helper');
    await deadAgent('blue-lamp');
    await thirdLook();
    expect(fs.existsSync(state('ai.instar.blue-lamp.outage'))).toBe(true);
    SafeFsExecutor.safeRmSync(at('LaunchAgents', 'ai.instar.blue-lamp.plist'), { force: true, operation: 'test' });
    await round();
    expect(fs.existsSync(state('ai.instar.blue-lamp.outage'))).toBe(false);
    expect(helper.said).toHaveLength(1);
  }, HANG_MS);
});
