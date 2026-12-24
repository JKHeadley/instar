import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { passkeyOpener, passkeyProver, recordPasskeyStarts } from '../helpers/passkeyStart.js';

const timeout = new Error('cdp-timeout:Target.setAutoAttach');

function trial(errors: Array<Error | null>, closeError?: Error, now?: () => number) {
  const events: string[] = [];
  let count = 0;
  const open = passkeyOpener(() => {
    const id = ++count;
    return { id, async open(url: string) {
      events.push(`open ${id} ${url}`);
      const error = errors.shift();
      if (error) throw error;
    } };
  }, async b => {
    events.push(`close ${b.id}`);
    if (closeError) throw closeError;
  }, ms => events.push(`retry ${ms}`), now);
  return { open, events };
}

it('starts only one browser on success', async () => {
  const t = trial([null]);
  expect((await t.open('holder')).id).toBe(1);
  expect(t.events).toEqual(['open 1 holder']);
});

it('closes before a fresh launch and measures only the first open', async () => {
  const times = [100, 30_127];
  const t = trial([timeout, null], undefined, () => times.shift()!);
  expect((await t.open('holder')).id).toBe(2);
  expect(t.events).toEqual(['open 1 holder', 'close 1', 'retry 30027', 'open 2 holder']);
});

it.each(['cdp-timeout:Page.navigate', 'cdp-timeout:Target.setAutoAttach extra', 'chrome-launch-timeout', 'cdp-not-connected'])(
  'propagates %s without another launch', async message => {
    const error = new Error(message);
    const t = trial([error]);
    await expect(t.open('holder')).rejects.toBe(error);
    expect(t.events).toEqual(['open 1 holder']);
  },
);

it('fails on a second handshake timeout', async () => {
  const second = new Error(timeout.message);
  const t = trial([timeout, second]);
  await expect(t.open('holder')).rejects.toBe(second);
  expect(t.events).toHaveLength(4);
});

it('shares a single allowance between mint and later opens', async () => {
  const t = trial([timeout, null, timeout]);
  await t.open('mint');
  await expect(t.open('popup')).rejects.toBe(timeout);
  expect(t.events.slice(3)).toEqual(['open 2 mint', 'open 3 popup']);
});

it('refuses a new launch when cleanup cannot confirm exit', async () => {
  const error = new Error('exit unconfirmed');
  const t = trial([timeout], error);
  await expect(t.open('holder')).rejects.toBe(error);
  expect(t.events).toEqual(['open 1 holder', 'close 1']);
});

const unanswered = 'cdp-timeout:Network.clearBrowserCache';
type Proof = { transportDetail?: string; teardown: { error?: string } };

function proofs(results: Proof[]) {
  const reported: number[] = [];
  let runs = 0;
  const times = [100, 60_150];
  const prove = passkeyProver<Proof>(ms => reported.push(ms), () => times.shift() ?? 0);
  return { prove: () => prove(async () => results[runs++]!), reported, runs: () => runs };
}

it.each<Proof>([{ transportDetail: unanswered, teardown: {} }, { teardown: { error: `signout:Error:${unanswered}` } }])(
  'proves once more when Chrome left the clearing of its cache unanswered: %j', async first => {
    const good = { teardown: {} };
    const t = proofs([first, good]);
    expect(await t.prove()).toBe(good);
    expect(t.reported).toEqual([60_050]);
  },
);

it.each<Proof>([
  { teardown: {} },
  { transportDetail: 'cdp-timeout:Page.navigate', teardown: {} },
  { transportDetail: 'cdp-timeout:Network.clearBrowserCookies', teardown: {} },
  { teardown: { error: `remove:Error:${unanswered}` } },
])('returns every other result at once: %j', async first => {
  const t = proofs([first]);
  expect(await t.prove()).toBe(first);
  expect([t.runs(), t.reported]).toEqual([1, []]);
});

it('proves again only once per file and returns a second miss as it is', async () => {
  const miss = () => ({ transportDetail: unanswered, teardown: {} });
  const [a, b, c] = [miss(), miss(), miss()];
  const t = proofs([a, b, c]);
  expect(await t.prove()).toBe(b);
  expect(await t.prove()).toBe(c);
  expect(t.runs()).toBe(3);
});

it.skipIf(!process.getuid)('reports zero and one without storing browser data', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pk-start-count-'));
  try {
    const lock = path.join(root, 'chrome.lock');
    fs.writeFileSync(lock, String(process.pid));
    recordPasskeyStarts(lock, null);
    recordPasskeyStarts(lock, 30_027);
    recordPasskeyStarts(lock, 60_050, 'clear-cache');
    const rows = fs.readFileSync(path.join(root, 'passkey-starts.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
    expect(rows).toEqual([
      { at: expect.any(String), retries: 0, elapsedOpenMs: null },
      { at: expect.any(String), retries: 1, elapsedOpenMs: 30_027 },
      { at: expect.any(String), retries: 1, elapsedOpenMs: 60_050, cause: 'clear-cache' },
    ]);
  } finally {
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/passkey-start.test.ts:cleanup' });
  }
});
