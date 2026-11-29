import { describe, it, expect } from 'vitest';
import { createEvidenceReaders, type EvidenceReaderSeams } from '../../src/core/MomentumEvidenceReaders.js';

const NOW = Date.parse('2026-11-29T00:30:00Z');
function seams(over: Partial<EvidenceReaderSeams> = {}): EvidenceReaderSeams {
  return {
    repo: 'JKHeadley/instar',
    gh: async (args) => {
      if (args[0] === 'pr') return { code: 0, stdout: JSON.stringify({ state: 'OPEN', mergedAt: null, headRefOid: 'abc' }), stderr: '' };
      if (args[0] === 'api') return { code: 0, stdout: JSON.stringify({ status: 'completed', conclusion: 'success' }), stderr: '' };
      return { code: 1, stdout: '', stderr: 'x' };
    },
    localVerify: { isVerifying: (pr) => pr === 2, queuedPrs: () => [{ pr: 3, headSha: 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeef' }], recordFor: (pr) => (pr === 4 ? { verdict: 'pass' } : null) },
    quotaAccount: (id) => (id === 'acct-a' ? { room: true, measuredAt: new Date(NOW - 60_000).toISOString(), nextResetAt: null } : id === 'acct-old' ? { room: true, measuredAt: new Date(NOW - 3_600_000).toISOString(), nextResetAt: '2026-11-29T05:00:00Z' } : null),
    commitment: (id) => (id === 'CMT-7' ? { status: 'delivered' } : null),
    now: () => NOW,
    ...over,
  };
}

describe('createEvidenceReaders', () => {
  it('reads a PR state with a STATE:HEAD fingerprint (unchanged format)', async () => {
    const r = createEvidenceReaders(seams());
    expect(await r.pr!('4078')).toMatchObject({ ok: true, state: 'open', fingerprint: 'OPEN:abc', terminal: false });
    expect((await r.pr!('not-a-number')).ok).toBe(false);
  });

  it('reports the head commit’s author beside the fingerprint, and the fingerprint moves on a new head', async () => {
    let head = 'def';
    const r = createEvidenceReaders({ ...seams(), gh: async () => ({ code: 0, stdout: JSON.stringify({ state: 'OPEN', headRefOid: head, commits: [{ oid: 'abc', authors: [{ login: 'someone' }] }, { oid: 'def', authors: [{ login: 'echo-agent' }] }] }), stderr: '' }) });
    expect(await r.pr!('4078')).toMatchObject({ fingerprint: 'OPEN:def', headAuthor: 'echo-agent' });
    head = 'fed';
    expect(await r.pr!('4078')).toMatchObject({ fingerprint: 'OPEN:fed', headAuthor: '' }); // the new head isn't in the list: no author, never guessed
  });

  it('an agent commit whose email no GitHub account links reports the email (the head has no login)', async () => {
    const r = createEvidenceReaders({ ...seams(), gh: async () => ({ code: 0, stdout: JSON.stringify({ state: 'OPEN', headRefOid: 'aa1', commits: [{ oid: 'aa1', authors: [{ login: '', email: 'Echo@Instar.Local', name: 'Instar Agent (echo)' }] }] }), stderr: '' }) });
    expect(await r.pr!('4106')).toMatchObject({ fingerprint: 'OPEN:aa1', headAuthor: 'echo@instar.local' });
  });
  it('a failing or slow gh is a failed read, never a state', async () => {
    expect(await createEvidenceReaders(seams({ gh: async () => ({ code: 1, stdout: '', stderr: 'auth' }) })).pr!('1')).toEqual({ ok: false, reason: 'gh-failed' });
    expect(await createEvidenceReaders(seams({ gh: () => new Promise(() => {}), timeoutMs: 10 })).pr!('1')).toEqual({ ok: false, reason: 'timeout' });
    expect(await createEvidenceReaders(seams({ gh: null })).pr!('1')).toEqual({ ok: false, reason: 'no-github-runner' });
  });
  it('reads a CI run by id', async () => {
    expect(await createEvidenceReaders(seams())['ci-run']!('123456')).toEqual({ ok: true, state: 'completed:success', fingerprint: 'completed:success', terminal: true });
  });
  it('reads a Local Verify entry by pr@headSha: running, queued, done or absent', async () => {
    const r = createEvidenceReaders(seams());
    expect((await r['queue-booking']!('2@deadbeefdeadbeefdeadbeefdeadbeefdeadbeef')).state).toBe('running');
    expect((await r['test-slot']!('3@deadbeefdeadbeefdeadbeefdeadbeefdeadbeef')).state).toBe('queued');
    expect((await r['test-slot']!('4@deadbeefdeadbeefdeadbeefdeadbeefdeadbeef')).state).toBe('done:pass');
    expect((await r['test-slot']!('9@deadbeefdeadbeefdeadbeefdeadbeefdeadbeef')).state).toBe('absent');
    expect((await r['test-slot']!('9-deadbeef')).ok).toBe(false);
    expect((await r['test-slot']!('3@deadbeef')).ok).toBe(false); // a short SHA is refused: lookups match exactly
  });
  it('treats a quota reading as usable only when it is fresh and carries a figure', async () => {
    const r = createEvidenceReaders(seams());
    expect(await r['quota-reading']!('acct-a')).toMatchObject({ ok: true, quotaUsable: true });
    expect(await r['quota-reading']!('acct-old')).toEqual({ ok: false, reason: 'stale-reading' }); // no retry time: a stale cache is not a stated retry
    expect(await r['quota-reading']!('nobody')).toEqual({ ok: false, reason: 'unknown-account' });
    expect(await createEvidenceReaders(seams({ quotaAccount: () => ({ room: null, measuredAt: new Date(NOW).toISOString(), nextResetAt: null }) }))['quota-reading']!('acct-a')).toEqual({ ok: false, reason: 'no-utilisation-figure' });
  });
  it('reads a commitment status', async () => {
    const r = createEvidenceReaders(seams());
    expect(await r.commitment!('CMT-7')).toEqual({ ok: true, state: 'delivered', fingerprint: 'delivered', terminal: true });
    expect((await r.commitment!('CMT-8')).ok).toBe(false);
  });
});
