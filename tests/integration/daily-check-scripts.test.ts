import { expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import express from 'express';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { LocalAttentionItems } from '../../src/core/LocalAttentionItems.js';
import { createRoutes } from '../../src/server/routes.js';
import { routeStateDir } from '../helpers/routeStateDir.js';

async function fixture(slug: string, exercise: (app: express.Express, run: () => Promise<string>, dir: string) => Promise<void>) {
  const file = path.resolve('src/scaffold/templates/jobs/instar/scripts', slug + '.mjs');
  expect(fs.existsSync(file)).toBe(true);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'daily-checks-'));
  const app = express();
  app.use(express.json(), (req, res, next) => {
    if (req.headers.authorization !== 'Bearer sample' || req.get('X-Instar-AgentId') !== 'example') { res.sendStatus(401); return; }
    next();
  });
  const server = createServer(app);
  try {
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;
    const run = async () => (await promisify(execFile)(process.execPath, [file], {
      cwd: dir, timeout: 6000, env: { PATH: process.env.PATH, INSTAR_AGENT_ID: 'example', INSTAR_AUTH_TOKEN: 'sample', INSTAR_PORT: String(port) },
    })).stdout.trim();
    await exercise(app, run, dir);
  } finally {
    server.close();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'daily script cleanup' });
  }
}

it('refreshes the single overdue row and closes it on a local dashboard with no Telegram', async () => {
  await fixture('evolution-overdue-check', async (app, run, dir) => {
    let count = 2;
    const localAttention = new LocalAttentionItems(dir);
    const createdAt = new Date(Date.now() - 49 * 3600000).toISOString();
    const evolution = { getOverdueActions: () => Array(count).fill({}),
      listActions: () => [{ createdAt }, { createdAt, dueBy: createdAt }, { createdAt: new Date().toISOString() }] };
    app.use(createRoutes({ config: { authToken: 'sample', stateDir: routeStateDir(), port: 0 },
      localAttention, evolution, telegram: null, meshSelfId: 'here' } as any));
    expect(await run()).toBe('JOB_RESULT ok 2 overdue, 1 pending over 48h');
    count = 1;
    await run();
    expect(localAttention.get('evolution-overdue')).toMatchObject({ sourceContext: 'evolution-overdue-check', status: 'OPEN',
      summary: '1 overdue, 1 pending over 48h', raisedCount: 2 });
    count = 0;
    await run();
    expect(localAttention.get('evolution-overdue')?.status).toBe('DONE');
  });
}, 20000);

it('delivers only the server digest to the configured test sink and stays quiet when healthy or off', async () => {
  await fixture('rope-health-digest', async (app, run, dir) => {
    let digest: string | null = 'One connection needs attention.';
    let status = 200;
    app.get('/mesh/rope-health', (req, res) => { res.status(req.query.digest === '1' ? status : 400).json({ digest, peers: [{ nickname: 'desk.local' }, { nickname: '192.0.2.9' }] }); });
    const state = path.join(dir, '.instar');
    fs.mkdirSync(path.join(state, 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(state, 'scripts/telegram-reply.sh'), 'printf "%s " "$1" >> delivery\ncat >> delivery\n');
    const config = path.join(state, 'config.json');
    const delivery = path.join(dir, 'delivery');
    fs.writeFileSync(config, '{}');
    expect(await run()).toBe('JOB_RESULT ok ' + digest);
    digest = 'The connection to desk.local needs attention.';
    expect(await run()).toBe('JOB_RESULT ok The connection to desk local needs attention.');
    digest = 'One connection needs attention.';
    expect(fs.existsSync(delivery)).toBe(false);
    fs.writeFileSync(config, JSON.stringify({ monitoring: { ropeHealth: { digestTopicId: 321 } } }));
    await run();
    const expected = '321 ' + digest;
    const relay = path.join(state, 'scripts/telegram-reply.sh');
    const delivers = fs.readFileSync(relay, 'utf8');
    fs.writeFileSync(relay, 'cat > /dev/null\nexit 2\n'); // nobody knows whether it arrived
    expect(await run()).toBe('JOB_RESULT ok The daily connection report may not have arrived. It is not sent again.');
    fs.writeFileSync(relay, delivers);
    for (const bad of ['A. B. C. D.', 'At 192.0.2.9', 'At example.invalid', 'At user@example.invalid']) {
      digest = bad;
      await expect(run()).rejects.toThrow();
    }
    digest = null;
    expect(await run()).toMatch(/^JOB_RESULT ok/);
    status = 503;
    expect(await run()).toMatch(/^JOB_RESULT skipped/);
    expect(fs.readFileSync(delivery, 'utf8')).toBe(expected);
  });
}, 30000);

it('skips unavailable and single-account forecasts before creating any state', async () => {
  await fixture('token-pacing-daily', async (app, run, dir) => {
    let status = 503;
    app.get('/quota-pacing', (_, res) => {
      res.status(status).json({ providers: [{ accounts: [{ accountId: 'fern' }] }] });
    });
    expect(await run()).toBe('JOB_RESULT skipped');
    status = 200;
    expect(await run()).toBe('JOB_RESULT skipped');
    expect(fs.readdirSync(dir)).toEqual([]);
  });
}, 20000);

it('creates one initiative, preserves it and reports only a known shortfall on the next reset', async () => {
  await fixture('token-pacing-daily', async (app, run, dir) => {
    const seen: unknown[] = [];
    const weekly = { used: 70, low: 80, central: 90, high: 94 as number | null,
      resetsAt: new Date(Date.now() + 3600000).toISOString() };
    const first = { accountId: 'fern', weekly, fresh: true };
    const later = { accountId: 'reed', fresh: true, weekly: { ...weekly, resetsAt: new Date(Date.now() + 7200000).toISOString() } };
    app.get('/quota-pacing', (_, res) => {
      res.json({ providers: [{ provider: 'anthropic', accounts: [later, first] }] });
    });
    app.get('/subscription-pool', (_, res) => { res.json({ accounts: [] }); });
    app.get('/initiatives/token-pacing', (_, res) => { res.status(seen.length ? 200 : 404).json({ title: 'Custom' }); });
    app.post('/initiatives', (req, res) => { seen.push(req.body); res.status(201).json(req.body); });
    expect(await run()).toContain('fern may leave 6 percentage points');
    weekly.high = 95;
    expect(await run()).toBe('JOB_RESULT ok');
    weekly.high = null;
    expect(await run()).toBe('JOB_RESULT ok');
    weekly.high = -1;
    expect(await run()).toBe('JOB_RESULT ok');
    first.fresh = false;
    expect(await run()).toBe('JOB_RESULT ok');
    expect(seen).toEqual([{ id: 'token-pacing', title: 'Token Pacing', description: expect.stringContaining('95 percent'),
      phases: [expect.objectContaining({ status: 'in-progress' })] }]);
    const rows = fs.readFileSync(path.join(dir, '.instar/state/token-pacing/daily.jsonl'), 'utf8')
      .trim().split('\n').map(line => JSON.parse(line));
    expect(rows.map(row => row.accounts[1].high)).toEqual([94, 95, 'unknown', 'unknown', 'unknown']);
    expect(rows[0].accounts[0].resetCredits).toBe('not read');
    expect(rows[0].notice).toContain('fern');
  });
}, 30000);

it('combines expiring credits, provider and sign-in notices without trusting stale credits', async () => {
  await fixture('token-pacing-daily', async (app, run) => {
    const measuredAt = new Date().toISOString();
    const account = { accountId: 'moss', newestMeasuredAt: measuredAt, fresh: true };
    const other = { accountId: 'pine', status: 'active' };
    const provider = { provider: 'openai', accounts: [account, other], verdict: 'tight', plain: 'Capacity will run out.' };
    let days = 8;
    app.get('/quota-pacing', (_, res) => { res.json({ providers: [provider] }); });
    app.get('/initiatives/token-pacing', (_, res) => { res.json({ title: 'Custom' }); });
    app.get('/subscription-pool', (_, res) => {
      const expiresAt = [new Date(Date.now() + days * 86400000).toISOString()];
      res.json({ accounts: [{ id: 'moss', provider: 'openai', lastQuota: { measuredAt, resetCredits: { available: 1, expiresAt } } }] });
    });
    expect(await run()).toBe('JOB_RESULT ok');
    days = 6;
    expect(await run()).toContain('moss has a free reset ending');
    provider.verdict = 'runs-dry';
    other.status = 'needs-reauth';
    expect(await run()).toMatch(/^JOB_RESULT ok Capacity will run out\. moss .*last hours.*pine needs a sign-in\.$/);
    account.fresh = false;
    expect(await run()).toBe('JOB_RESULT ok Capacity will run out. pine needs a sign-in.');
  });
}, 30000);
