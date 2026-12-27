import { describe, it, expect, beforeEach } from 'vitest';
import { createHmac, createHash, randomBytes, randomUUID } from 'node:crypto';
// @ts-expect-error: plain .js Cloudflare Worker script without type declarations
import worker from '../../scripts/telemetry-worker/worker.js';

/**
 * Tests for the Cloudflare Worker telemetry endpoint.
 *
 * The worker only needs the web-standard Request/Response/crypto globals, which Node has, plus
 * a KV binding. So these cases drive the real `fetch` handler against an in-memory KV.
 */

// ── In-memory stand-in for the Cloudflare KV binding ─────────────────

class MemoryKV {
  readonly store = new Map<string, string>();
  async get(key: string, type?: 'json'): Promise<unknown> {
    const value = this.store.get(key);
    if (value === undefined) return null;
    return type === 'json' ? JSON.parse(value) : value;
  }
  async put(key: string, value: string): Promise<void> { this.store.set(key, value); }
  async delete(key: string): Promise<void> { this.store.delete(key); }
  async list({ prefix }: { prefix: string }): Promise<{ keys: Array<{ name: string }>; list_complete: boolean }> {
    return { keys: this.keys(prefix).map(name => ({ name })), list_complete: true };
  }
  keys(prefix: string): string[] { return [...this.store.keys()].filter(k => k.startsWith(prefix)); }
}

// ── Helpers ──────────────────────────────────────────────────────────

type Payload = Record<string, any>;
type Headers = Record<string, string>;
interface Answer { status: number; body: Record<string, any> }

let kv: MemoryKV;
beforeEach(() => { kv = new MemoryKV(); });

const nowSeconds = () => Math.floor(Date.now() / 1000);

function makeValidPayload(overrides: Payload = {}): Payload {
  const now = new Date();
  return {
    v: 1,
    installationId: randomUUID(),
    version: '0.15.0',
    windowStart: new Date(now.getTime() - 6 * 3600000).toISOString(),
    windowEnd: now.toISOString(),
    agent: {
      version: '0.15.0',
      nodeVersion: '20.0.0',
      os: 'darwin',
      arch: 'arm64',
      uptimeHours: 1.5,
      totalJobs: 10,
      enabledJobs: 8,
      disabledJobs: 2,
      features: { threadline: true, evolution: false },
      sessionsBucket: '1-5',
      gateTriggersLast24h: 3,
      blocksLast24h: 1,
    },
    jobs: {
      skips: [
        { slug: 'health-check', reason: 'quota', count: 5 },
        { slug: 'ci-monitor', reason: 'disabled', count: 12 },
      ],
      results: [
        { slug: 'health-check', success: 10, error: 1, timeout: 0 },
      ],
      durations: [
        { slug: 'health-check', meanMs: 15000, count: 11 },
      ],
      models: [
        { slug: 'health-check', model: 'haiku', runCount: 10 },
        { slug: 'health-check', model: 'sonnet', runCount: 1 },
      ],
      adherence: [
        { slug: 'health-check', expectedRuns: 12, actualRuns: 11 },
      ],
    },
    ...overrides,
  };
}

function makeValidHeaders(installationId: string, payload: string): Headers {
  const secret = randomBytes(32).toString('hex');
  const timestamp = nowSeconds().toString();
  const payloadHash = createHash('sha256').update(Buffer.from(payload)).digest('hex');
  const message = `${installationId}:${timestamp}:${payloadHash}`;
  const signature = createHmac('sha256', Buffer.from(secret, 'hex')).update(message).digest('hex');
  const fingerprint = createHash('sha256').update(`${installationId}:${secret}`).digest('hex');

  return {
    'x-instar-signature': `hmac-sha256=${signature}`,
    'x-instar-timestamp': timestamp,
    'x-instar-key-fingerprint': fingerprint,
  };
}

function without(headers: Headers, name: string): Headers {
  const copy = { ...headers };
  delete copy[name];
  return copy;
}

async function call(method: string, pathname: string, headers: Headers, body?: string): Promise<Answer> {
  const response: Response = await worker.fetch(
    new Request(`https://telemetry.test${pathname}`, { method, headers, body }),
    { TELEMETRY_KV: kv },
  );
  const text = await response.text();
  return { status: response.status, body: text.startsWith('{') ? JSON.parse(text) : {} };
}

function submit(payload: Payload, headers?: Headers): Promise<Answer> {
  const text = JSON.stringify(payload);
  return call('POST', '/v1/telemetry', headers ?? makeValidHeaders(String(payload.installationId), text), text);
}

const submissions = () => kv.keys('bl:sub:');

async function expectAccepted(payload: Payload, headers?: Headers): Promise<void> {
  const answer = await submit(payload, headers);
  expect(answer).toMatchObject({ status: 200, body: { accepted: true } });
  expect(submissions()).toHaveLength(1);
}

async function expectRefused(answer: Promise<Answer>, status: number, error: string, detail?: string): Promise<void> {
  const { status: actual, body } = await answer;
  expect({ status: actual, accepted: body.accepted, error: body.error }).toEqual({ status, accepted: false, error });
  if (detail === undefined) expect(body.detail).toBeUndefined();
  else expect(body.detail).toContain(detail);
  expect(submissions()).toHaveLength(0);
}

// ── Tests ────────────────────────────────────────────────────────────

describe('Worker: Top-Level Validation', () => {
  it('should accept a well-formed payload and store it unchanged', async () => {
    const payload = makeValidPayload();
    await expectAccepted(payload);
    expect(JSON.parse(kv.store.get(submissions()[0])!)).toEqual(payload);
  });

  it('should reject version != 1', async () => {
    await expectRefused(submit(makeValidPayload({ v: 2 })), 422, 'schema_version_unsupported');
  });

  const hoursAgo = (h: number) => new Date(Date.now() - h * 3600000).toISOString();
  it.each<[string, () => Payload]>([
    ['missing required fields', () => ({ windowStart: undefined })],
    ['non-UUID installation IDs', () => ({ installationId: 'not-a-uuid' })],
    ['uppercase UUID characters', () => ({ installationId: 'ABCDEF01-2345-6789-ABCD-EF0123456789' })],
    ['windowStart >= windowEnd', () => ({ windowStart: hoursAgo(1), windowEnd: hoursAgo(2) })],
    ['window > 24h', () => ({ windowStart: hoursAgo(48), windowEnd: hoursAgo(0) })],
    ['windows older than 30 days', () => ({ windowStart: hoursAgo(35 * 24), windowEnd: hoursAgo(35 * 24 - 6) })],
  ])('should reject %s', async (_name, overrides) => {
    await expectRefused(submit(makeValidPayload(overrides())), 400, 'malformed');
  });

  it('should accept window exactly 24h', async () => {
    const now = Date.now();
    await expectAccepted(makeValidPayload({
      windowStart: new Date(now - 24 * 3600000).toISOString(),
      windowEnd: new Date(now).toISOString(),
    }));
  });
});

describe('Worker: Payload Schema Validation', () => {
  const watchdog = { interventions: 5, byLevel: { 'ctrl-c': 3, sigterm: 2 }, recoveries: 4, deaths: 1, llmGateOverrides: 7 };
  const slug = 'test-job';

  it.each<[string, (p: Payload) => void, string]>([
    ['an agent that is no object', p => { p.agent = 'text'; }, 'missing agent object'],
    ['non-string version', p => { p.agent.version = 123; }, 'invalid agent.version'],
    ['invalid session bucket', p => { p.agent.sessionsBucket = '50-100'; }, 'invalid agent.sessionsBucket'],
    ['negative gate triggers', p => { p.agent.gateTriggersLast24h = -1; }, 'gateTriggersLast24h out of bounds'],
    ['gate triggers > 10000', p => { p.agent.gateTriggersLast24h = 10001; }, 'gateTriggersLast24h out of bounds'],
    ['negative totalJobs', p => { p.agent.totalJobs = -1; }, 'totalJobs out of bounds'],
    ['watchdog interventions > 10000', p => { p.agent.watchdog = { ...watchdog, interventions: 10001 }; }, 'watchdog.interventions out of bounds'],
    ['null watchdog', p => { p.agent.watchdog = null; }, 'invalid agent.watchdog'],
    ['invalid skip reason', p => { p.jobs.skips = [{ slug, reason: 'unknown', count: 1 }]; }, 'invalid skip reason'],
    ['skip count > 10000', p => { p.jobs.skips = [{ slug, reason: 'quota', count: 10001 }]; }, 'skip count out of bounds'],
    ['negative skip count', p => { p.jobs.skips = [{ slug, reason: 'quota', count: -1 }]; }, 'skip count out of bounds'],
    ['success > 10000', p => { p.jobs.results = [{ slug, success: 10001, error: 0, timeout: 0 }]; }, 'success out of bounds'],
    ['negative error', p => { p.jobs.results = [{ slug, success: 0, error: -1, timeout: 0 }]; }, 'error out of bounds'],
    ['non-number timeout', p => { p.jobs.results = [{ slug, success: 0, error: 0, timeout: 'none' }]; }, 'timeout out of bounds'],
    ['negative meanMs', p => { p.jobs.durations = [{ slug, meanMs: -100, count: 1 }]; }, 'invalid meanMs'],
    ['duration count > 10000', p => { p.jobs.durations = [{ slug, meanMs: 100, count: 10001 }]; }, 'duration count out of bounds'],
    ['runCount > 10000', p => { p.jobs.models = [{ slug, model: 'haiku', runCount: 10001 }]; }, 'runCount out of bounds'],
    ['expectedRuns > 10000', p => { p.jobs.adherence = [{ slug, expectedRuns: 10001, actualRuns: 0 }]; }, 'expectedRuns out of bounds'],
  ])('should reject %s', async (_name, change, detail) => {
    const payload = makeValidPayload();
    change(payload);
    await expectRefused(submit(payload), 400, 'malformed', detail);
  });

  it.each<[string, (p: Payload) => void]>([
    ['gate triggers at exactly 10000', p => { p.agent.gateTriggersLast24h = 10000; }],
    ['valid watchdog metrics', p => { p.agent.watchdog = watchdog; }],
    ['all valid skip reasons', p => {
      p.jobs.skips = ['quota', 'priority', 'cooldown', 'disabled', 'error', 'stale-handoff'].map(reason => ({ slug, reason, count: 1 }));
    }],
    ['zero meanMs', p => { p.jobs.durations = [{ slug, meanMs: 0, count: 1 }]; }],
    ['zero expected and actual runs', p => { p.jobs.adherence = [{ slug, expectedRuns: 0, actualRuns: 0 }]; }],
    ['valid slugs', p => {
      p.jobs.skips = ['a', 'health-check', 'ci-monitor-v2', 'a1b2c3', 'a'.repeat(64)].map(s => ({ slug: s, reason: 'quota', count: 1 }));
    }],
  ])('should accept %s', async (_name, change) => {
    const payload = makeValidPayload();
    change(payload);
    await expectAccepted(payload);
  });

  it.each(['', '1invalid', 'UPPERCASE', 'has spaces', 'has.dots', '../traversal', 'a'.repeat(65)])(
    'should reject invalid slug: "%s"', async (bad) => {
      const payload = makeValidPayload();
      payload.jobs.skips = [{ slug: bad, reason: 'quota', count: 1 }];
      await expectRefused(submit(payload), 400, 'malformed', 'invalid slug');
    },
  );
});

describe('Worker: Signature Validation', () => {
  const SIGNATURE = 'x-instar-signature';
  const TIMESTAMP = 'x-instar-timestamp';
  const FINGERPRINT = 'x-instar-key-fingerprint';

  it.each<[string, (h: Headers) => Headers, string]>([
    ['missing signature header', h => without(h, SIGNATURE), 'signature_invalid'],
    ['missing timestamp header', h => without(h, TIMESTAMP), 'signature_invalid'],
    ['non-numeric timestamp', h => ({ ...h, [TIMESTAMP]: 'not-a-number' }), 'timestamp_expired'],
    ['timestamp older than 5 minutes', h => ({ ...h, [TIMESTAMP]: String(nowSeconds() - 400) }), 'timestamp_expired'],
    ['future timestamp beyond 5 minutes', h => ({ ...h, [TIMESTAMP]: String(nowSeconds() + 400) }), 'timestamp_expired'],
    ['signature without hmac-sha256= prefix', h => ({ ...h, [SIGNATURE]: 'a'.repeat(64) }), 'signature_invalid'],
    ['missing key fingerprint', h => without(h, FINGERPRINT), 'signature_invalid'],
    ['key fingerprint with wrong length', h => ({ ...h, [FINGERPRINT]: 'a'.repeat(32) }), 'signature_invalid'],
  ])('should reject %s', async (_name, change, error) => {
    const payload = makeValidPayload();
    const headers = change(makeValidHeaders(payload.installationId, JSON.stringify(payload)));
    await expectRefused(submit(payload, headers), 401, error);
  });

  it('should accept timestamp within 5 minute window', async () => {
    const payload = makeValidPayload();
    const headers = makeValidHeaders(payload.installationId, JSON.stringify(payload));
    await expectAccepted(payload, { ...headers, [TIMESTAMP]: String(nowSeconds() - 200) });
  });
});

describe('Worker: Payload Size Enforcement', () => {
  it('should refuse a payload exceeding 100KB', async () => {
    const payload = makeValidPayload();
    payload.jobs.skips = Array.from({ length: 2000 }, (_, i) => ({
      slug: `job-${i}-with-a-longer-name-for-size`,
      reason: 'quota',
      count: 999,
    }));
    await expectRefused(submit(payload), 413, 'payload_too_large');
  });
});

describe('Worker: DELETE Endpoint Validation', () => {
  let installationId: string;
  let headers: Headers;
  const remove = (h: Headers, id = installationId) => call('DELETE', `/v1/telemetry/${id}`, h);

  beforeEach(async () => {
    const payload = makeValidPayload();
    installationId = payload.installationId;
    headers = makeValidHeaders(installationId, JSON.stringify(payload));
    await expectAccepted(payload, headers);
  });

  it('should not route an invalid UUID in the deletion path', async () => {
    for (const id of ['not-a-uuid', 'ABCDEF01-2345-6789-ABCD-EF0123456789', '']) {
      expect((await remove(headers, id)).status).toBe(404);
    }
    expect(submissions()).toHaveLength(1);
  });

  it('a signed delete erases this installation and leaves another one alone', async () => {
    const other = makeValidPayload();
    expect((await submit(other)).status).toBe(200);

    expect(await remove(headers)).toEqual({ status: 200, body: { deleted: true } });

    expect([...kv.store.keys()].filter(k => k.includes(installationId))).toEqual([]);
    expect(submissions()).toHaveLength(1);
    expect(submissions()[0]).toContain(other.installationId);
    expect(kv.store.has(`bl:meta:${other.installationId}`)).toBe(true);
  });

  it.each<[string, (h: Headers) => Headers]>([
    ['no fingerprint', h => without(h, 'x-instar-key-fingerprint')],
    ['a fingerprint of another secret', h => ({ ...h, 'x-instar-key-fingerprint': 'a'.repeat(64) })],
    ['no timestamp', h => without(h, 'x-instar-timestamp')],
    ['a stale timestamp', h => ({ ...h, 'x-instar-timestamp': String(nowSeconds() - 400) })],
    ['a malformed signature', h => ({ ...h, 'x-instar-signature': 'hmac-sha256=' + 'a'.repeat(32) })],
    ['a signature that is not hex', h => ({ ...h, 'x-instar-signature': 'hmac-sha256=' + 'g'.repeat(64) })],
    ['neither signature nor purge reason', () => ({})],
  ])('a delete with %s is refused and erases nothing', async (_name, change) => {
    expect((await remove(change(headers))).status).toBe(401);
    expect(submissions()).toHaveLength(1);
    expect(await kv.get(`bl:meta:${installationId}`, 'json')).not.toHaveProperty('pendingDeletion');
  });

  it('an unsigned delete with X-Instar-Purge-Reason: secret-lost only starts the grace period', async () => {
    const answer = await remove({ 'x-instar-purge-reason': 'secret-lost' });
    expect(answer).toMatchObject({ status: 202, body: { deleted: false, pending: true, gracePeriodHours: 72 } });
    expect(submissions()).toHaveLength(1);
    expect(await kv.get(`bl:meta:${installationId}`, 'json')).toMatchObject({
      pendingDeletion: { expiresAt: answer.body.expiresAt },
    });
  });
});

describe('Worker: Aggregate Update Logic', () => {
  it('merges durations, skips by reason and contributors per slug across installations', async () => {
    const windows = { windowStart: new Date(Date.now() - 3600000).toISOString(), windowEnd: new Date().toISOString() };
    const jobs = [
      { skips: [{ slug: 'health-check', reason: 'quota', count: 5 }], durations: [{ slug: 'health-check', meanMs: 10000, count: 3 }] },
      { skips: [{ slug: 'health-check', reason: 'quota', count: 3 }], durations: [{ slug: 'health-check', meanMs: 20000, count: 7 }] },
      { skips: [{ slug: 'health-check', reason: 'disabled', count: 2 }] },
    ];
    for (const j of jobs) expect((await submit(makeValidPayload({ ...windows, jobs: j }))).status).toBe(200);

    const agg = await kv.get(`bl:agg:health-check:${windows.windowStart.slice(0, 10)}`, 'json') as Payload;
    expect(agg.skips).toEqual({ quota: 8, disabled: 2 });
    expect(agg.contributors).toBe(3);
    // Fleet mean: (3*10000 + 7*20000) / (3+7)
    expect(agg.durationSum / agg.durationCount).toBe(17000);
  });
});
