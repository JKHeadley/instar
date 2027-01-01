/**
 * pool-route-get allowlist (src/core/poolRouteGet.ts): every path a pool caller sends is allowed, a
 * managed route with any other query is refused (never sent by bearer instead), an unrelated route is
 * left alone; and the answering side's redaction and byte bounds.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  classifyPoolRouteGet, poolRouteGetAllowed, poolRouteMayKeep, createPoolRouteGetHandler, redactPoolRouteBody, POOL_ROUTE_GET_MAX_BYTES,
} from '../../src/core/poolRouteGet.js';
import { installPoolRouteGet, KEPT_TOTAL_BYTES, keptPoolAnswers, signedPoolRouteGet } from '../../src/server/poolPeerFetch.js';
import { redactForDevice } from '../../src/server/mobileSessionTerminalRoutes.js';

// Built the way each caller builds it (Stewardship's list on cdc9d4bd, plus both /jobs readers).
const DISPLAY_PATHS = [
  '/guards', '/self-action-governor', '/benchmark-divergence',
  '/jobs/cost?sinceDays=90&scope=local', '/jobs/triage?sinceHours=1.25&limit=500',
  '/blocker-lifecycle/summary?sinceHours=168&feature=sample-view&scope=local',
  '/blocker-lifecycle/trend?windowDays=7&scope=local',
];

it('admits only bounded local display queries and leaves scheduler triage unmanaged', () => {
  expect(DISPLAY_PATHS.filter(p => !poolRouteGetAllowed(p))).toEqual([]);
  for (const target of [
    ...DISPLAY_PATHS.flatMap(p => ['scope=pool', 'waiting=1', 'extra=1'].map(q => p + (p.includes('?') ? '&' : '?') + q)),
    '/guards?', '/self-action-governor?scope=local', '/jobs/triage?', '/jobs/triage?limit=1',
    '/jobs/triage?sinceHours=336&limit=501', '/jobs/triage?sinceHours=337&limit=1',
    '/jobs/triage?sinceHours=1&limit=1.0', '/jobs/triage?sinceHours=1&limit=1&limit=2',
    '/jobs/cost?sinceDays=0&scope=local', '/jobs/cost?sinceDays=91&scope=local',
    '/jobs/cost?sinceDays=2.5&scope=local', '/jobs/cost?sinceDays=2', '/jobs/cost?sinceDays=2&scope=pool',
    '/blocker-lifecycle/summary?sinceHours=169&scope=local', '/blocker-lifecycle/summary?sinceHours=01&scope=local',
    '/blocker-lifecycle/summary?sinceHours=2&feature=-bad&scope=local',
    '/blocker-lifecycle/summary?sinceHours=2&feature=' + 'a'.repeat(64) + '&scope=local',
    '/blocker-lifecycle/trend?windowDays=6&scope=local', '/blocker-lifecycle/trend?windowDays=91&scope=local',
    '/blocker-lifecycle/trend?windowDays=7.5&scope=local',
  ]) expect(classifyPoolRouteGet(target), target).toBe('managed-refused');
  expect(classifyPoolRouteGet('/jobs/triage')).toBe('unmanaged');
  expect(classifyPoolRouteGet('/api/identity/projections?nonce=' + 'a'.repeat(64))).toBe('unmanaged');
});

const CALLER_PATHS = [
  '/notifications/quiet?limit=1',
  '/notifications/quiet?limit=200&unread=false&category=job-report&topicId=-22&before=2026-01-02T12%3A00%3A00.000Z%7C01234567-1234-4321-8123-123456789abc',
  '/messages/aaaaaaaa-0000-4000-8000-000000000001?part=delivery',
  '/mobile/conversations?limit=200&reader=owner',
  '/mobile/conversations?limit=1&cursor=%7Cslack%3A-9&reader=msp%3Am2%3Atest',
  '/mobile/conversations?limit=50&cursor=2026-01-01T11%3A22%3A33.000Z%7Capp%3A12345678-abcd-4abc-8abc-123456789abc',
  '/mobile/conversations/search?mode=keyword&limit=1&q=rain%20cloud&ref=telegram%3A12',
  '/mobile/conversations/search?mode=meaning&limit=50&q=rain&ref=slack%3Am2%3A-7',
  `/mobile/conversations/search?mode=keyword&limit=10&q=${'z'.repeat(200)}&ref=app%3A12345678-abcd-4abc-8abc-123456789abc`,
  '/mobile/chat/app/12345678-abcd-4abc-8abc-123456789abc/messages?limit=100&before=2026-01-01T11%3A22%3A33.000Z%2Cmsg-1',
  '/orders?scope=local&after=',
  '/orders?scope=local&after=ord_0123456789abcdef0123&ref=PR%2012',
  '/follow-through/sent?scope=local',
  '/jobs',
  `/jobs/coverage-snapshot?nonce=${'0a'.repeat(32)}`,
  '/provenance',
  '/mobile/devices',
  '/corrections?limit=1000&severity=failure-callout&unresolved=true&investigable=true',
  '/corrections?limit=100&before=2026-12-24T01%3A00%3A00%2B01%3A00&kind=&status=open',
  '/corrections/CORR-machine-lan-12',
  '/corrections/CORR-machine-lan-12/failure-episodes?limit=3&beforeVersion=4',
  '/playwright-profiles?view=accounts',
  '/maturation/board?part=measurement&subject=build-skill&windowDays=90',
  '/maturation/board?part=measurement&subject=build-skill&windowDays=7',
  '/maturation/board?part=coverage',
  '/maturation/board?scope=local&part=owners',
  '/maturation/board?scope=local&part=review',
  '/usage/rollup?after=0',
  '/usage/rollup?after=1010203',
  '/telegram/topics',
  '/telegram/topics/154261/messages?limit=50',
  '/telegram/topics/-1001234/messages?limit=50&before=1765800000000&beforeMessageId=77&includeOrigin=1',
  '/attention',
  '/attention?status=open',
  // What attentionPoolMerge actually sends: GET /attention uppercases the filter first.
  '/attention?status=OPEN',
  '/attention?status=IN_PROGRESS',
  '/attention?status=WONT_DO',
  '/subscription-pool/pending-logins',
  '/subscription-pool/follow-me/enroll/a1/completion',
  '/subscription-pool/follow-me/enroll/a%201/completion',
  '/repos',
  '/disk-steward',
  '/spec/constitution-checks',
  '/subscription-relogin',
  '/subscription-relogin?state=waiting-operator&accountId=acct-1&limit=20',
  '/subscription-relogin/rl-20261215-abc/events',
  '/subscription-relogin/rl.2026.12.15.abc/events',
  `/subscription-relogin/${'a'.repeat(128)}/events`,
  '/evolution/archive?offset=0&limit=50',
  '/decision-quality',
  '/decision-quality?sinceHours=24',
  '/decision-quality?sinceHours=0.5',
  '/judgment-provenance?limit=100',
  '/judgment-provenance?limit=1000&sinceHours=24',
  '/threadline/pairing',
  '/standdown',
  '/autonomous/sessions',
  '/completion-claim/audit?limit=100&projection=pool',
  '/sessions/reaper',
  '/sessions/reap-log?limit=200&includePage=1',
  '/sessions/reaper/audit?limit=200&includePage=1',
  '/subscription-pool/internal-login',
  '/agent-identity/audit?limit=200',
  '/agent-identity/audit?limit=200&since=2026-12-01T00%3A00%3A00.000Z',
  '/machine-maintenance',
  '/machine-maintenance/lock-state',
  '/threadline/peers/health',
  '/threadline/peers/health?staleAfterMs=60000',
  '/threadline/peers/0a1b2c/health?staleAfterMs=60000',
  '/a2a/inbound-ids?id=msg-1&sender=echo%20one',
  '/projects/roster-inventory?scope=local',
  '/projects/roster-inventory/history?scope=local',
  '/evolution/retention?scope=local',
  // As attribution/peerFanout.ts, orderWiring.ts, quotaPacingRoutes.ts and the app pages build them.
  '/attribution/resolve?scope=local&channel=telegram&conversation=12&message=34&date=2026-12-25',
  '/attribution/find?scope=local&person=Ann&claim=keep+it+simple&date=2026-12-25&topicId=-100123',
  '/attribution/find?scope=local&person=Ann&claim=x&before=2026-12-25T10%3A00%3A00Z&phrase0=short+and+plain&phrase4=no+frills',
  '/attribution/find?scope=local&person=Ann&claim=x&automatic=1',
  '/attribution/trace?scope=local&q=keep+it+simple&archives=1',
  '/attribution/trace?scope=local&claim=clm_1',
  '/attribution/trace?scope=local&channel=telegram&conversation=12&message=34&date=2026-12-25',
  '/quota-pacing?scope=local',
  '/quota-pacing/account-choice?scope=local-summary',
  '/quota-pacing/account-choice?scope=local',
  '/quota-pacing/account-choice?scope=local&since=2026-12-24T00%3A00%3A00.000Z&limit=50&cursor=abc',
  '/subscription-pool',
  '/passkeys/pool-state',
  '/mobile/resources?scope=local', '/mobile/messages?scope=local', '/mobile/insights?scope=local', '/mobile/proposals?scope=local',
  '/mobile/inside?scope=local', '/mobile/permissions/slips?scope=local', '/mobile/permissions/features?scope=local',
  '/mobile/health-issues/choices?scope=local',
  '/mobile/conversations/read-markers?limit=500',
  `/mobile/conversations/read-markers?limit=500&cursor=${'0a'.repeat(32)}`,
];

// Managed routes with a query no caller sends: refused on both sides, never by bearer.
const MANAGED_REFUSED: Array<[string, string]> = [
  ['quiet notices require a limit', '/notifications/quiet'],
  ['quiet notices reject zero', '/notifications/quiet?limit=0'],
  ['quiet notices reject oversized pages', '/notifications/quiet?limit=201'],
  ['quiet notices reject recursive reads', '/notifications/quiet?limit=5&scope=pool'],
  ['quiet notices reject duplicate filters', '/notifications/quiet?limit=5&unread=true&unread=false'],
  ['quiet notices reject extra filters', '/notifications/quiet?limit=5&extra=1'],
  ['quiet notices reject invalid cursors', '/notifications/quiet?limit=5&before=bad'],
  ['the whole order list at once', '/orders?scope=local'],
  ['the orders of every machine', '/orders?scope=pool&after='],
  ['a page that starts after something else', '/orders?scope=local&after=ord_1'],
  ['the reminders of every machine', '/follow-through/sent'],
  ['list without limit', '/mobile/conversations'],
  ['oversized list', '/mobile/conversations?limit=201'],
  ['unknown reader', '/mobile/conversations?limit=1&reader=other'],
  ['a whole message, with its text', '/messages/aaaaaaaa-0000-4000-8000-000000000001'],
  ['another part of a message', '/messages/aaaaaaaa-0000-4000-8000-000000000001?part=message'],
  ['malformed list cursor', '/mobile/conversations?limit=1&cursor=other'],
  ['recursive list', '/mobile/conversations?limit=50&scope=pool'],
  ['search without mode', '/mobile/conversations/search?limit=1&q=rain'],
  ['search without text', '/mobile/conversations/search?mode=keyword&limit=1'],
  ['search without limit', '/mobile/conversations/search?mode=keyword&q=rain'],
  ['unrecognized mode', '/mobile/conversations/search?mode=other&limit=1&q=rain'],
  ['oversized search', '/mobile/conversations/search?mode=keyword&limit=51&q=rain'],
  ['search control', '/mobile/conversations/search?mode=keyword&limit=1&q=a%0Ab'],
  ['untrimmed search', '/mobile/conversations/search?mode=meaning&limit=1&q=%20rain'],
  ['long search', `/mobile/conversations/search?mode=meaning&limit=1&q=${'z'.repeat(201)}`],
  ['noncanonical ref', '/mobile/conversations/search?mode=keyword&limit=1&q=rain&ref=telegram:001'],
  ['invalid conversation key', '/mobile/chat/app/other/messages?limit=1'],
  ['zero message limit', '/mobile/chat/app/12345678-abcd-4abc-8abc-123456789abc/messages?limit=0'],
  ['oversized message limit', '/mobile/chat/app/12345678-abcd-4abc-8abc-123456789abc/messages?limit=101'],
  ['invalid message cursor', '/mobile/chat/app/12345678-abcd-4abc-8abc-123456789abc/messages?limit=1&before=other'],
  ['the full profile listing (can seed the registry)', '/playwright-profiles'],
  ['an empty query', '/playwright-profiles?'],
  ['an empty view', '/playwright-profiles?view='],
  ['another view', '/playwright-profiles?view=full'],
  ['the whole board', '/maturation/board'],
  ['a board query with an empty part', '/maturation/board?part='],
  ['measurement without its fields', '/maturation/board?part=measurement'],
  ['measurement without windowDays', '/maturation/board?part=measurement&subject=a'],
  ['windowDays under 7', '/maturation/board?part=measurement&subject=a&windowDays=6'],
  ['windowDays over 90', '/maturation/board?part=measurement&subject=a&windowDays=91'],
  ['a hop to another machine', '/maturation/board?part=measurement&subject=a&windowDays=90&machine=m_other'],
  ['owners without scope=local', '/maturation/board?part=owners'],
  ['scope other than local', '/maturation/board?scope=pool&part=owners'],
  ['coverage with a scope', '/maturation/board?scope=local&part=coverage'],
  ['an unknown board part', '/maturation/board?part=board'],
  ['scope=pool (no recursion)', '/jobs?scope=pool'],
  ['a query on a no-query route', '/jobs?x=1'],
  ['a pooled disk read (no recursion)', '/disk-steward?scope=pool'],
  ['a trailing ? on a no-query route', '/jobs?'],
  ['a job list snapshot without its nonce', '/jobs/coverage-snapshot'],
  ['a job list snapshot with a short nonce', '/jobs/coverage-snapshot?nonce=abc'],
  ['a job list snapshot with a second key', `/jobs/coverage-snapshot?nonce=${'a'.repeat(64)}&scope=pool`],
  ['a pooled read of waiting sign-ins (no recursion)', '/subscription-pool/pending-logins?scope=pool'],
  ['a completion read with a query', '/subscription-pool/follow-me/enroll/a1/completion?x=1'],
  ['a completion read of a double-dot id', '/subscription-pool/follow-me/enroll/../completion'],
  ['messages without limit', '/telegram/topics/1/messages'],
  ['an empty limit', '/telegram/topics/1/messages?limit='],
  ['a value of the wrong shape', '/telegram/topics/1/messages?limit=abc'],
  ['an empty status', '/attention?status='],
  ['a repeated key', '/attention?status=open&status=done'],
  ['a key without a value', '/attention?status'],
  ['a malformed encoding', '/attention?status=%E0%A4%A'],
  ['an archive page of another size', '/evolution/archive?offset=0&limit=5000'],
  ['an archive page without offset', '/evolution/archive?limit=50'],
  ['a pooled quality read (no recursion)', '/decision-quality?scope=pool'],
  ['hours that are no number', '/decision-quality?sinceHours=1e9'],
  ['decision records without a limit', '/judgment-provenance'],
  ['a pooled record read (no recursion)', '/judgment-provenance?limit=100&scope=pool'],
  ['a pooled pairing read (no recursion)', '/threadline/pairing?scope=pool'],
  ['a pooled stand-down read (no recursion)', '/standdown?scope=pool'],
  ['the full claim audit, not its pool projection', '/completion-claim/audit?limit=100'],
  ['a pooled claim audit (no recursion)', '/completion-claim/audit?limit=100&scope=pool'],
  ['a pooled reaper read (no recursion)', '/sessions/reaper?scope=pool'],
  ['a reap log without its page', '/sessions/reap-log?limit=200'],
  ['a pooled account read (no recursion)', '/subscription-pool/internal-login?scope=pool'],
  ['a pooled identity log (no recursion)', '/agent-identity/audit?limit=200&scope=pool'],
  ['a pooled maintenance read (no recursion)', '/machine-maintenance?scope=pool'],
  ['a pooled delivery read (no recursion)', '/threadline/peers/health?scope=pool'],
  ['a peer id outside its shape', '/threadline/peers/fp1/health'],
  ['a project history that would ask on (no recursion)', '/projects/roster-inventory/history'],
  ['a retention report that would ask on (no recursion)', '/evolution/retention'],
  ['an attribution search that would ask on (no recursion)', '/attribution/find?person=Ann&claim=x'],
  ['an attribution search without its claim', '/attribution/find?scope=local&person=Ann'],
  ['an attribution search with a sixth rewording', '/attribution/find?scope=local&person=Ann&claim=x&phrase5=y'],
  ['an attribution search before no real time', '/attribution/find?scope=local&person=Ann&claim=x&before=yesterday'],
  ['one account\'s quota history', '/quota-pacing?account=a1'],
  ['a pooled quota read (no recursion)', '/quota-pacing?scope=pool'],
  ['an account choice for a named machine (no second hop)', '/quota-pacing/account-choice?machine=m_other'],
  ['a pooled account list (no recursion)', '/subscription-pool?scope=pool'],
  ['a passkey state read with a query', '/passkeys/pool-state?machine=m_other'],
  ['an app page that would ask on (no recursion)', '/mobile/resources'],
  ['read marks with a cursor outside its shape', '/mobile/conversations/read-markers?limit=500&cursor=abc'],
  ['daily counts over every machine (no recursion)', '/pool?legacyDays=1&scope=pool'],
  ['daily counts asked twice', '/pool?legacyDays=1&legacyDays=1'],
  ['daily counts with another value', '/pool?legacyDays=true'],
  ['daily counts with a broken encoding', '/pool?legacyDays=%'],
  ['daily counts with a fragment', '/pool?legacyDays=1#x'],
  ['the machine view with a query', '/pool?scope=pool'],
  ['the machine view with an empty query', '/pool?'],
  ['a fragment', '/attention?status=open#x'],
  ['too long', `/attention?status=${'a'.repeat(3000)}`],
  // Noncanonical paths: URL normalization could reach a handler off the list.
  ['a single-dot episode segment', '/subscription-relogin/./events'],
  ['a double-dot episode segment', '/subscription-relogin/../events'],
  ['an encoded double-dot episode segment', '/subscription-relogin/%2e%2e/events'],
  ['an encoded single-dot segment, upper case', '/subscription-relogin/%2E/events'],
  ['an encoded slash in a segment', '/subscription-relogin/a%2Fb/events'],
  ['a double-dot walk out of a managed route', '/jobs/../config'],
  ['an encoded double-dot topic', '/telegram/topics/%2e%2e/messages'],
  ['a scheme-relative path', '//evil.example/jobs'],
  ['an empty segment', '/telegram//topics'],
  ['a trailing slash', '/jobs/'],
  // The same id routes with an id outside its shape (the repair cell encodes any operator-typed id).
  ['an episode id with an encoded space', '/subscription-relogin/a%20b/events'],
  ['an episode id with other encoded characters', `/subscription-relogin/${encodeURIComponent('rl 1/é?x')}/events`],
  ['an overlong episode id', `/subscription-relogin/${'a'.repeat(129)}/events`],
  ['a non-numeric topic', '/telegram/topics/abc/messages'],
  ['an overlong topic id', `/telegram/topics/${'1'.repeat(21)}/messages`],
];

// Not routes this verb covers: the caller's old read is unchanged.
const UNMANAGED: unknown[] = [
  // The machine view: read with the token as before, and never answered on the signed way.
  '/pool',
  // No job file, approval, start or switch by a signed read.
  '/jobs/portable-bundle', '/jobs/portable/export/a', '/jobs/portable/import/m_a/a', '/jobs/portable/import/m_a/a/approve', '/jobs/portable/rearm',
  '/jobs/a/trigger', '/jobs/a/run', '/jobs/a/enable', '/jobs/a/history', '/jobs/coverage-snapshot/a',
  '/sessions/reaper/run', '/team/people', '/machine-maintenance/skip', '/passkeys', '/passkeys/pool-state/tick', '/orders/ord_1', '/follow-through/digest', '/subscription-pool/a1', '/mobile/secrets?scope=local', '/mobile/conversations/read', '/mobile/media/abc', '/threadline/pairing/abc', '/standdown/evaluate', '/completion-claim/failures', '/config', '/sessions', '/subscription-relogin/a/b/events', '/telegram/topics/1/other', '/sessions/a%20b', 'http://127.0.0.1:4042/jobs', '', 42];

describe('the paths the pool callers send are allowed', () => {
  for (const p of CALLER_PATHS) it(p, () => expect(classifyPoolRouteGet(p)).toBe('allowed'));
});

describe('a managed route with any other query is refused', () => {
  for (const [why, p] of MANAGED_REFUSED) it(why, () => expect(classifyPoolRouteGet(p)).toBe('managed-refused'));
});

describe('an unrelated route is left alone', () => {
  for (const p of UNMANAGED) it(String(p).slice(0, 60) || '(empty)', () => {
    expect(classifyPoolRouteGet(p)).toBe('unmanaged');
    expect(poolRouteGetAllowed(p)).toBe(false);
  });
});

// Reads of another machine that still go the old way, each with its reason. A new one is added to the signed list
// (src/core/poolRouteGet.ts) or named here. Only paths written out at the call are seen; one built elsewhere is not.
const LEFT_OUT: ReadonlyArray<[path: string, why: string]> = [
  ['/sessions', 'its rows are acted on over the bearer route'],
  ['/topic-profile/options', 'its choice is then written over the bearer route'],
  ['/routing-spend/caps', 'not seen refused'],
  ['/updates/running-version', 'belongs to an update sent over the bearer route'],
  ['/attention/', 'one item, then acted on over the bearer route'],
];

describe('every read of another machine is signed or named', () => {
  it('finds no other path at the calls in src', () => {
    const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(path.join(dir, e.name)) : e.name.endsWith('.ts') ? [path.join(dir, e.name)] : []);
    const signed = [...CALLER_PATHS, ...DISPLAY_PATHS].map((p) => p.split('?')[0]);
    const unnamed: string[] = [];
    const displaySites: string[] = [];
    let seen = 0;
    for (const file of files(path.join(process.cwd(), 'src'))) {
      const text = fs.readFileSync(file, 'utf8');
      // Dynamic paths and injected dials do not appear as literal poolPeerFetch arguments.
      // Record each call separately so a second caller of a reviewed route also needs review.
      const name = path.basename(file);
      if (name !== 'poolPeerFetch.ts') {
        for (const call of text.matchAll(/\breadPoolDisplay\s*\(\s*[^,]+,\s*([^,]+)/g)) {
          displaySites.push(name + ' ' + call[1].trim());
        }
      }
      if (['routes.ts', 'jobCostRoutes.ts', 'jobTriageRoutes.ts'].includes(name) && path.dirname(file) === path.join(process.cwd(), 'src', 'server')) {
        for (const call of text.matchAll(/\b(requestPeer|dial|fetchPool|isPeerUrlAllowedForCredentials)\s*\(/g)) {
          displaySites.push(name + ' ' + call[1]);
        }
      }
      for (const call of text.matchAll(/\bpoolPeerFetch\(/g)) {
        const from = call.index + call[0].length;
        const args = /^[^`';{]*[`'](\/[^`']*)[`']([\s\S]{0,160})/.exec(text.slice(from, from + 700));
        if (!args || /method:\s*'(?:POST|PATCH|PUT|DELETE)'/.test(args[2]) || /^,\s*init\b/.test(args[2])) continue;
        seen++;
        const p = args[1].split(/[?$]/)[0];
        if (signed.some((s) => s === p || (p.endsWith('/') && s.startsWith(p)))) continue;
        if (LEFT_OUT.some(([left]) => p === left || p.startsWith(left.endsWith('/') ? left : `${left}/`))) continue;
        unnamed.push(`${path.relative(process.cwd(), file)}: ${args[1]}`);
      }
    }
    expect(seen).toBeGreaterThan(20);
    expect(unnamed).toEqual([]);
    expect(displaySites.sort()).toEqual([
      "routes.ts '/guards'", "routes.ts '/self-action-governor'", "routes.ts '/benchmark-divergence'",
      'routes.ts target', // both blocker views share one loader
      'jobCostRoutes.ts target', 'jobTriageRoutes.ts pathWithQuery',
      'jobCostRoutes.ts dial', 'jobTriageRoutes.ts dial',
      'jobTriageRoutes.ts fetchPool', 'jobTriageRoutes.ts fetchPool', // cooldown and display
      'jobTriageRoutes.ts isPeerUrlAllowedForCredentials', // scheduler only
      ...Array(10).fill('routes.ts isPeerUrlAllowedForCredentials'), // surface a new token preflight
      ...Array(7).fill('routes.ts requestPeer'), // three writes, two protections, passkeys and corrections
    ].sort());
  });
});

describe('the asking side', () => {
  it('a managed route with a bad query throws without a mesh call, so it can never go by bearer', async () => {
    let calls = 0;
    installPoolRouteGet(async () => { calls++; return { ok: true, status: 200, result: { ok: true, status: 200, body: '{}' } }; });
    try {
      for (const [, p] of MANAGED_REFUSED) await expect(signedPoolRouteGet('m_peer', p)).rejects.toThrow(/query shape not allowed/);
      expect(calls).toBe(0);
      expect(await signedPoolRouteGet('m_peer', '/config')).toBeNull();
      expect(calls).toBe(0);
    } finally { installPoolRouteGet(null); }
  });

  it('refuses an answer over the byte bound, counted in UTF-8 bytes', async () => {
    const body = 'é'.repeat(POOL_ROUTE_GET_MAX_BYTES / 2 + 1); // fewer characters than the bound, more bytes
    installPoolRouteGet(async () => ({ ok: true, status: 200, result: { ok: true, status: 200, body } }));
    try {
      await expect(signedPoolRouteGet('m_peer', '/jobs')).rejects.toThrow(/too large/);
    } finally { installPoolRouteGet(null); }
  });
});

function recordingFetch(respond: () => Response) {
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => { calls.push({ url, init }); return respond(); }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

describe('the answering handler', () => {
  it('reads an allowed route as a GET with its own token, refusing redirects, and redacts the body', async () => {
    const f = recordingFetch(() => new Response(JSON.stringify({ jobs: [{ slug: 'a', note: 'own-secret' }] }), { status: 200 }));
    const handle = createPoolRouteGetHandler({ baseUrl: 'http://127.0.0.1:1', token: 'own-secret', clean: (t) => t.split('own-secret').join('[gone]'), fetchImpl: f.fetchImpl });
    const answer = await handle('/jobs');
    expect(answer).toEqual({ ok: true, status: 200, body: JSON.stringify({ jobs: [{ slug: 'a', note: '[gone]' }] }) });
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].url).toBe('http://127.0.0.1:1/jobs');
    expect(f.calls[0].init?.method).toBe('GET');
    expect(f.calls[0].init?.redirect).toBe('error');
    expect((f.calls[0].init?.headers as Record<string, string>).Authorization).toBe('Bearer own-secret');
  });

  it('refuses missing, empty and off-shape queries, and anything off the list, with zero local calls', async () => {
    const f = recordingFetch(() => new Response('{}'));
    const handle = createPoolRouteGetHandler({ baseUrl: 'http://127.0.0.1:1', token: 't', clean: (t) => t, fetchImpl: f.fetchImpl });
    for (const [, p] of MANAGED_REFUSED) expect(await handle(p)).toEqual({ ok: false, reason: 'path-not-allowed' });
    for (const p of UNMANAGED) expect(await handle(p)).toEqual({ ok: false, reason: 'path-not-allowed' });
    expect(await handle({ path: '/jobs' })).toEqual({ ok: false, reason: 'path-not-allowed' });
    expect(f.calls).toHaveLength(0);
  });

  it('tells the passkey route the verified sender, tells no other route, and refuses it without one', async () => {
    const f = recordingFetch(() => new Response('{}'));
    const handle = createPoolRouteGetHandler({ baseUrl: 'http://127.0.0.1:1', token: 't', clean: (t) => t, fetchImpl: f.fetchImpl });
    expect(await handle('/passkeys/pool-state')).toEqual({ ok: false, reason: 'sender-unknown' });
    expect(f.calls).toHaveLength(0);
    await handle('/passkeys/pool-state', 'm_asker');
    await handle('/quota-pacing?scope=local', 'm_asker');
    expect(f.calls.map((c) => (c.init?.headers as Record<string, string>)['X-Instar-Machine-Id'])).toEqual(['m_asker', undefined]);
  });

  it('answers a failed local read as this machine\'s failure', async () => {
    const handle = createPoolRouteGetHandler({ baseUrl: 'http://127.0.0.1:1', token: 't', clean: (t) => t, fetchImpl: (async () => { throw new TypeError('redirect'); }) as unknown as typeof fetch });
    expect(await handle('/jobs')).toEqual({ ok: false, reason: 'local-read-failed' });
  });
});

describe('redaction works on the parsed JSON', () => {
  const PIN = '123456';
  const TOKEN = 'server-token-secret';
  const clean = (t: string) => redactForDevice(t, [TOKEN, PIN]);

  it('a PIN inside a number keeps the JSON valid and the number unchanged', () => {
    const raw = JSON.stringify({ at: 1712345678, error: `refused, pin ${PIN}` });
    const out = redactPoolRouteBody(raw, clean);
    const parsed = JSON.parse(out);
    expect(parsed.at).toBe(1712345678);
    expect(parsed.error).toBe('refused, pin [redacted]');
    // Cleaning the serialized text instead would have broken the number.
    expect(() => JSON.parse(clean(raw))).toThrow();
  });

  it('a secret written with JSON escapes is still found, in values and keys', () => {
    const raw = '{"note":"has \\u0073erver-token-secret inside","\\u0073erver-token-secret":"k"}';
    expect(raw).not.toContain(TOKEN);
    const out = redactPoolRouteBody(raw, clean);
    expect(out).not.toContain(TOKEN);
    expect(JSON.parse(out)).toEqual({ note: 'has [redacted] inside', '[redacted]': 'k' });
  });

  it('a body that is not JSON is cleaned as text', () => {
    expect(redactPoolRouteBody(`plain ${TOKEN}`, clean)).toBe('plain [redacted]');
  });
});

describe('the byte bounds', () => {
  const handlerFor = (respond: () => Response, maxBytes?: number, clean: (t: string) => string = (t) => t) =>
    createPoolRouteGetHandler({ baseUrl: 'http://127.0.0.1:1', token: 't', clean, fetchImpl: recordingFetch(respond).fetchImpl, maxBytes });

  it('an oversized body is refused', async () => {
    const big = JSON.stringify({ a: 'x'.repeat(POOL_ROUTE_GET_MAX_BYTES) });
    expect(await handlerFor(() => new Response(big))('/jobs')).toEqual({ ok: false, reason: 'too-large' });
  });

  it('a multibyte body under the bound in characters but over it in bytes is refused', async () => {
    const body = JSON.stringify({ a: 'é'.repeat(POOL_ROUTE_GET_MAX_BYTES / 2 + 8) });
    expect(body.length).toBeLessThan(POOL_ROUTE_GET_MAX_BYTES);
    expect(await handlerFor(() => new Response(body))('/jobs')).toEqual({ ok: false, reason: 'too-large' });
  });

  it('the stream is cut at the bound, not read to its end', async () => {
    let pulled = 0;
    let cancelled = false;
    const endless = new ReadableStream<Uint8Array>({
      pull(c) { pulled++; c.enqueue(new Uint8Array(64 * 1024).fill(97)); },
      cancel() { cancelled = true; },
    });
    expect(await handlerFor(() => new Response(endless), 256 * 1024)('/jobs')).toEqual({ ok: false, reason: 'too-large' });
    expect(cancelled).toBe(true);
    expect(pulled).toBeLessThan(10);
  });

  it('the final encoded body is bounded too, after redaction grows it', async () => {
    const body = JSON.stringify({ a: 'abcd'.repeat(20_000) }); // ~80 KB in, ~200 KB out
    const answer = await handlerFor(() => new Response(body), 100 * 1024, (t) => t.split('abcd').join('[redacted]'))('/jobs');
    expect(answer).toEqual({ ok: false, reason: 'too-large' });
  });
});

/**
 * 28 December 2026: one machine sent another the same list of topics about 290 times an hour, whole each time.
 * The asker now names the answer it holds, and an unchanged answer is one short line.
 */
describe('an answer that did not change is not sent again', () => {
  const LIST = (name: string) => JSON.stringify({ topics: Array.from({ length: 60 }, (_, i) => ({ id: i, name: `${name} ${i}` })) });
  /** The mark as the change describes it: SHA-256 of the text that was sent. */
  const mark = (body: string) => createHash('sha256').update(body, 'utf8').digest('hex');
  type Asked = { path: string; have?: string };
  /** One answering machine that runs the real handler; `old` = a version that does not know the mark. */
  const machine = (body: (path: string) => Response, o: { old?: boolean; clean?: (t: string) => string } = {}) => {
    const asked: Asked[] = []; const sent: number[] = [];
    const handle = createPoolRouteGetHandler({ baseUrl: 'http://127.0.0.1:1', token: 't', clean: o.clean ?? ((t) => t),
      fetchImpl: (async (url: string) => body(url.slice('http://127.0.0.1:1'.length))) as unknown as typeof fetch });
    installPoolRouteGet(async (_id, path, _ms, have) => {
      asked.push(have === undefined ? { path } : { path, have });
      const result = o.old ? await handle(path, 'm_asker') : await handle(path, 'm_asker', have);
      sent.push(JSON.stringify(result).length);
      return { ok: true, status: 200, result };
    });
    return { asked, sent };
  };
  const read = async (path = '/telegram/topics', id = 'm_peer') => (await signedPoolRouteGet(id, path))!.text();

  it('the second reading is short, and the caller gets the same list', async () => {
    const m = machine(() => new Response(LIST('garden')));
    try {
      expect(await read()).toBe(LIST('garden'));
      expect(await read()).toBe(LIST('garden'));
      expect(m.asked).toEqual([{ path: '/telegram/topics' }, { path: '/telegram/topics', have: mark(LIST('garden')) }]);
      expect(m.sent[0]).toBeGreaterThan(1500);
      expect(m.sent[1]).toBeLessThan(120);
    } finally { installPoolRouteGet(null); }
  });

  it('a changed list comes whole, and is the one compared from then on', async () => {
    let name = 'garden';
    const m = machine(() => new Response(LIST(name)));
    try {
      await read(); name = 'orchard';
      expect(await read()).toBe(LIST('orchard'));
      expect(await read()).toBe(LIST('orchard'));
      expect(m.sent[1]).toBeGreaterThan(1500);
      expect(m.sent[2]).toBeLessThan(120);
    } finally { installPoolRouteGet(null); }
  });

  it('an older machine on the other side answers whole every time', async () => {
    const m = machine(() => new Response(LIST('garden')), { old: true });
    try {
      await read();
      expect(await read()).toBe(LIST('garden'));
      expect(m.sent[1]).toBe(m.sent[0]);
    } finally { installPoolRouteGet(null); }
  });

  it('a silent machine stays a failure, and the held list is never given in its place', async () => {
    let down = false;
    const m = machine(() => { if (down) throw new TypeError('closed'); return new Response(LIST('garden')); });
    try {
      await read(); down = true;
      await expect(signedPoolRouteGet('m_peer', '/telegram/topics')).rejects.toThrow('local-read-failed');
      installPoolRouteGet(async () => { throw new Error('no answer'); });
      await expect(signedPoolRouteGet('m_peer', '/telegram/topics')).rejects.toThrow('no answer');
      expect(m.asked).toHaveLength(2);
    } finally { installPoolRouteGet(null); }
  });

  it('two readers and two machines never share a held answer', async () => {
    const m = machine((p) => new Response(LIST(p.includes('ann') ? 'ann' : 'ben')));
    const of = (who: string) => `/mobile/conversations?limit=50&reader=team%3Ainvented-${who}`;
    try {
      expect(poolRouteGetAllowed(of('ann'))).toBe(true);
      expect(await read(of('ann'))).toBe(LIST('ann'));
      expect(await read(of('ben'))).toBe(LIST('ben'));
      await read(of('ann'), 'm_other');
      expect(m.asked.map((a) => a.have)).toEqual([undefined, undefined, undefined]);
      expect(await read(of('ann'))).toBe(LIST('ann'));
      expect(m.asked[3].have).toBe(mark(LIST('ann')));
    } finally { installPoolRouteGet(null); }
  });

  it('a mark that is wrong, broken or answered for another list never brings the held list back', async () => {
    const f = recordingFetch(() => new Response(LIST('garden')));
    const handle = createPoolRouteGetHandler({ baseUrl: 'http://127.0.0.1:1', token: 't', clean: (t) => t, fetchImpl: f.fetchImpl });
    for (const have of ['', 'x', 7, null, {}, mark('other')]) {
      expect(await handle('/telegram/topics', 'm_asker', have)).toEqual({ ok: true, status: 200, body: LIST('garden') });
    }
    expect(keptPoolAnswers).toBeTypeOf('function');
    let same: unknown = null;
    installPoolRouteGet(async () => ({ ok: true, status: 200, result: same === null ? { ok: true, status: 200, body: LIST('garden') } : { ok: true, status: 200, same } }));
    try {
      same = mark('never asked');
      await expect(signedPoolRouteGet('m_peer', '/telegram/topics')).rejects.toThrow('malformed answer'); // nothing held yet
      same = null; await read();
      same = mark('other');
      await expect(signedPoolRouteGet('m_peer', '/telegram/topics')).rejects.toThrow('malformed answer');
      expect(keptPoolAnswers().count).toBe(0);
    } finally { installPoolRouteGet(null); }
  });

  it('an answer with both the mark and a text is refused, with a right mark, a wrong one, and nothing held', async () => {
    expect(keptPoolAnswers).toBeTypeOf('function');
    let both: string | null = mark(LIST('garden'));
    installPoolRouteGet(async () => ({ ok: true, status: 200, result: { ok: true, status: 200, body: LIST(both === null ? 'garden' : 'orchard'), ...(both === null ? {} : { same: both }) } }));
    const refused = () => expect(signedPoolRouteGet('m_peer', '/telegram/topics')).rejects.toThrow('malformed answer');
    try {
      await refused(); // nothing held
      for (const m of [mark(LIST('garden')), mark('other')]) {
        both = null;
        expect(await read()).toBe(LIST('garden'));
        both = m;
        await refused();
        expect(keptPoolAnswers().count).toBe(0);
      }
    } finally { installPoolRouteGet(null); }
  });

  it('the mark is made over what the asker gets, so something removed from it does not show', async () => {
    let hidden = 'alpha';
    const m = machine(() => new Response(JSON.stringify({ note: `secret-${hidden}`, rest: LIST('garden') })), { clean: (t) => t.replace(/secret-\w+/g, '[gone]') });
    try {
      const first = await read(); hidden = 'omega';
      expect(await read()).toBe(first);
      expect(m.sent[1]).toBeLessThan(120);
    } finally { installPoolRouteGet(null); }
  });

  it('an error answer, a small one, a one-time read and the passkey read are not held', async () => {
    expect(poolRouteMayKeep).toBeTypeOf('function');
    const nonce = `/jobs/coverage-snapshot?nonce=${'a'.repeat(64)}`;
    const m = machine((p) => p === '/jobs' ? new Response(LIST('garden'), { status: 503 }) : p === '/repos' ? new Response('{"repos":[]}') : new Response(LIST('garden')));
    try {
      for (const p of ['/jobs', '/repos', nonce, '/passkeys/pool-state']) { await read(p); await read(p); }
      expect(m.asked).toHaveLength(8);
      expect(m.asked.every((a) => a.have === undefined)).toBe(true);
      expect(poolRouteMayKeep(nonce)).toBe(false);
      expect(poolRouteMayKeep('/passkeys/pool-state')).toBe(false);
      expect(keptPoolAnswers()).toEqual({ count: 0, bytes: 0 });
    } finally { installPoolRouteGet(null); }
  });

  it('what is held stays bounded: the answer used longest ago goes first', async () => {
    expect(keptPoolAnswers).toBeTypeOf('function');
    const big = 'x'.repeat(1_900_000);
    machine((p) => new Response(JSON.stringify({ p, big })));
    try {
      for (let i = 0; i < 20; i++) { await read(`/telegram/topics/${i}/messages?limit=20`); await read('/telegram/topics'); }
      const now = keptPoolAnswers();
      expect(now.bytes).toBeLessThanOrEqual(KEPT_TOTAL_BYTES);
      expect(now.count).toBe(17);
    } finally { installPoolRouteGet(null); }
  });

  it('one round of the archive, the topics and the attention list of three machines fits, so the next round sends none again', async () => {
    const paths = [...Array.from({ length: 60 }, (_, i) => `/evolution/archive?offset=${i * 50}&limit=50`), '/telegram/topics', '/attention'];
    const size = (p: string) => p === '/attention' ? 3_900_000 : p === '/telegram/topics' ? 65_000 : 50_000;
    const m = machine((p) => new Response(JSON.stringify({ p, big: 'x'.repeat(size(p)) })));
    try {
      for (let round = 0; round < 2; round++) {
        for (const id of ['machine-a', 'machine-b', 'machine-c']) for (const p of paths) await (await signedPoolRouteGet(id, p))!.text();
      }
      const second = m.asked.slice(3 * paths.length);
      expect(second).toHaveLength(3 * paths.length);
      expect(second.filter((a) => a.have === undefined)).toEqual([]);
      expect(Math.max(...m.sent.slice(3 * paths.length))).toBeLessThan(120);
    } finally { installPoolRouteGet(null); }
  });
});
