/**
 * Standing owner-approved Threadline sends to verified peers: eligibility, shared normalization,
 * per-peer grants, single-use admissions, the never-fall-through route disposition, and the two
 * unwired seams. Fixtures only; no live send, nothing enabled.
 */
import { describe, it, expect } from 'vitest';
import {
  authorOfLatestInbound,
  standingPeerEligibility, identityKeyDigest, normalizeStandingRequest, standingSendActionId, isStandingRequest,
  classifyStandingSender, StandingSendAdmissions, standingGateBranch, standingRelaySendBranch, ordinaryPairedSend,
  STANDING_ADMISSION_TTL_MS, STANDING_ADMISSION_MAX, type StandingDispatchDeps,
} from '../../src/threadline/StandingPeerSend.js';
import type { AgentTrustProfile } from '../../src/threadline/AgentTrustManager.js';
import type { ThreadLogEntry } from '../../src/threadline/ThreadLog.js';
import { TrustProfilesUnavailableError } from '../../src/threadline/AgentTrustManager.js';
import { computeFingerprint } from '../../src/threadline/client/MessageEncryptor.js';

const PUB = 'ab'.repeat(32);
const FP = computeFingerprint(Buffer.from(PUB, 'hex')); // the production rule
const PUB2 = 'cd'.repeat(32);
const FP2 = computeFingerprint(Buffer.from(PUB2, 'hex'));

function profile(over: Partial<AgentTrustProfile> = {}, pub = PUB): AgentTrustProfile {
  return {
    agent: 'peer', level: 'trusted', source: 'mutual-verified', pairingState: 'mutual-verified', pairingMethod: 'sas',
    peerIdentityPub: pub, pairingId: 'p1', verifiedAt: '2026-11-30T00:00:00Z',
    ...over,
  } as unknown as AgentTrustProfile;
}

describe('standing sender topology', () => {
  it('treats a configured pool with a self-only registry as pooled', () => {
    expect(classifyStandingSender(true, 'studio', ['studio'])).toBe('pool');
    expect(classifyStandingSender(false, 'studio', ['studio', 'laptop'])).toBe('pool');
  });

  it('refuses contradictory topology and admits genuinely local installs', () => {
    expect(classifyStandingSender(true, null, [])).toBe('unknown');
    expect(classifyStandingSender(false, 'studio', ['laptop'])).toBe('unknown');
    expect(classifyStandingSender(false, null, [])).toBe('standalone');
  });
});

describe('eligibility', () => {
  it('existing local SAS and invite pairings of the pinned key are eligible', () => {
    expect(standingPeerEligibility(FP, profile())).toEqual({ ok: true, fp: FP, pinnedPub: PUB, keyDigest: identityKeyDigest(PUB), pairingId: 'p1' });
    expect(standingPeerEligibility(FP, profile({ pairingMethod: 'invite' })).ok).toBe(true);
  });
  it.each([
    ['a name', 'peer', profile(), 'address-not-full-fingerprint'],
    ['a short fingerprint', FP.slice(0, 31), profile(), 'address-not-full-fingerprint'],
    ['an unknown peer', FP, undefined, 'unknown-peer'],
    ['a pending pairing', FP, profile({ pairingState: 'pending-verification' } as never), 'not-mutual-verified'],
    ['an inherited pairing', FP, profile({ pairingState: 'identity-verified' } as never), 'not-mutual-verified'],
    ['an inherited machine', FP, profile({ inheritedFromMachine: 'm_other' } as never), 'inherited'],
    ['a paused invite', FP, profile({ invitePausedReason: 'used twice' } as never), 'paused'],
    ['an automatic trust source', FP, profile({ source: 'auto' } as never), 'source-not-mutual-verified'],
    ['missing verification timestamp', FP, profile({ verifiedAt: undefined }), 'missing-verification-record'],
    ['missing pairing id', FP, profile({ pairingId: undefined }), 'missing-verification-record'],
    ['a key that does not match the address', FP2, profile(), 'key-does-not-match-address'],
  ])('refuses %s', (_l, address, p, reason) => {
    expect(standingPeerEligibility(address as string, p as AgentTrustProfile | undefined)).toEqual({ ok: false, reason });
  });
});

describe('ordinary chat with a verified agent', () => {
  const send = 'mcp__threadline__threadline_send';
  const message = { agentId: FP, message: 'Can you review this change?' };
  const deps = {
    profileOf: (fp: string) => fp === FP ? profile() : null,
    threadPeer: (id: string) => id === 'other' ? FP2 : id === 'known' ? FP : null,
    resolveName: (name: string) => name === 'peer' ? FP : null,
  };

  it.each([send, 'threadline_send'])('allows a message and a reply through %s', (tool) => {
    expect(ordinaryPairedSend(tool, message, deps)).toBe('ordinary');
    expect(ordinaryPairedSend(tool, { ...message, threadId: 'known', inReplyTo: 'm1' }, deps)).toBe('ordinary');
    expect(ordinaryPairedSend(tool, { ...message, threadId: 'known', inReplyTo: 'm1', inReplyToIds: ['m1', 'm2'] }, deps)).toBe('ordinary');
  });

  it.each([null, ['m2']])('keeps a malformed or anchorless reply list governed (%j)', references => {
    expect(ordinaryPairedSend(send, { ...message, threadId: 'known', inReplyTo: 'm1', inReplyToIds: references }, deps)).toBe('governed');
  });

  it('allows prior verified relay conversation only for ordinary messages', () => {
    const contact = {
      agent: FP, fingerprint: FP, level: 'verified', source: 'setup-default', relayFirstContact: true,
      history: { messagesReceived: 1 }, allowedOperations: ['ping', 'health', 'message', 'query'], blockedOperations: [],
    } as unknown as AgentTrustProfile;
    const decide = (change: Partial<AgentTrustProfile>) => ordinaryPairedSend(send, message, {
      ...deps, profileOf: () => ({ ...contact, ...change }),
    });
    expect(decide({})).toBe('ordinary');
    expect(decide({ relayFirstContact: undefined })).toBe('ordinary');
    const local = { ...contact, relayFirstContact: undefined, history: { ...contact.history, messagesReceived: 0 } };
    expect(ordinaryPairedSend(send, message, { ...deps, profileOf: () => local, knownLocal: fp => fp === FP })).toBe('ordinary');
    expect(ordinaryPairedSend(send, message, { ...deps, profileOf: () => null, knownLocal: () => true })).toBe('governed');
    for (const source of ['user-granted', 'agent-proposal'] as const) {
      expect(decide({ ...local, source, level: 'trusted' })).toBe('governed');
      expect(decide({ source, level: 'trusted' })).toBe('ordinary');
      expect(decide({ source, blockedOperations: ['message'] })).toBe('governed');
    }
    expect(standingPeerEligibility(FP, contact).ok).toBe(false);
    expect(decide({ history: { ...contact.history, messagesReceived: 0 } })).toBe('governed');
    expect(decide({ level: 'untrusted' })).toBe('governed');
    expect(decide({ pairingState: 'verification-failed' })).toBe('governed');
    expect(decide({ pairingState: 'pending-verification' })).toBe('governed');
    expect(decide({ allowedOperations: ['ping'] })).toBe('governed');
    expect(decide({ blockedOperations: ['message'] })).toBe('governed');
  });

  it('checks the resolved name against the invite pairing even without a recorded thread peer', () => {
    expect(ordinaryPairedSend(send, { ...message, agentId: 'peer', threadId: 'fresh' }, {
      ...deps, profileOf: fp => fp === FP ? profile({ pairingMethod: 'invite' }) : null,
    })).toBe('ordinary');
  });

  it('judges the agent behind a short address by its full fingerprint, and leaves the reply rule alone', () => {
    const short = FP.slice(0, 8);
    const seen: string[] = [];
    const resolved = { ...deps, resolveShortAddress: (address: string) => (address === short ? FP : address === '0123abcd' ? null : undefined),
      profileOf: (fp: string) => { seen.push(fp); return deps.profileOf(fp); } };
    expect(ordinaryPairedSend(send, { ...message, agentId: short }, resolved)).toBe('ordinary');
    expect(ordinaryPairedSend(send, { ...message, agentId: short, threadId: 'known' }, resolved)).toBe('ordinary');
    expect(ordinaryPairedSend(send, { ...message, agentId: short, threadId: 'other' }, resolved)).toBe('mismatch');
    expect(new Set(seen)).toEqual(new Set([FP]));
    expect(ordinaryPairedSend(send, { ...message, agentId: '0123abcd' }, resolved)).toBe('governed');
    const named = { ...resolved, resolveName: () => FP };
    expect(ordinaryPairedSend(send, { ...message, agentId: '0123abcd' }, named)).toBe('governed'); // no name is tried instead
    const contact = { agent: FP, fingerprint: FP, level: 'verified', source: 'setup-default', allowedOperations: ['message'],
      history: { messagesReceived: 1 } } as unknown as AgentTrustProfile;
    const met = { ...resolved, profileOf: () => contact };
    expect(ordinaryPairedSend(send, message, met)).toBe('ordinary');
    expect(ordinaryPairedSend(send, { ...message, agentId: short }, met)).toBe('governed'); // met before, never paired
    const unpaired = { ...resolved, profileOf: () => null, latestInboundPeer: () => FP };
    expect(ordinaryPairedSend(send, { ...message, agentId: short, threadId: 'known', inReplyTo: 'm1' }, unpaired)).toBe('governed');
  });

  it.each([FP, 'peer'])('detects a reply addressed to %s on a different peer’s thread', (agentId) => {
    expect(ordinaryPairedSend(send, { ...message, agentId, threadId: 'other', inReplyTo: 'm2' }, deps)).toBe('mismatch');
  });

  it.each([
    { dispatch: 'standing', threadId: 'known' }, { unknownOption: true }, { credentialShare: true },
    { agentId: 'unresolved' }, { agentId: FP.slice(0, 31) }, { agentId: FP2 },
  ])('leaves %o to the existing policy', (fields) => {
    expect(ordinaryPairedSend(send, { ...message, ...fields }, deps)).toBe('governed');
  });

  it.each([
    profile({ pairingState: undefined }), profile({ pairingMethod: 'invite', invitePausedReason: 'duplicate' }),
    profile({ blockedOperations: ['message'] }), profile({}, PUB2),
  ])('requires an active pairing with a matching key', (peer) => {
    expect(ordinaryPairedSend(send, message, { ...deps, profileOf: () => peer })).toBe('governed');
  });

  describe('a reply to the agent that wrote last on the thread, with no pairing', () => {
    const reply = { agentId: 'neighbour', message: 'Thanks, noted.', threadId: 't1', inReplyTo: 'm9' };
    const unpaired = { ...deps, profileOf: () => null, latestInboundPeer: (t: string, m: string) => t === 't1' && m === 'm9' ? 'neighbour' : null };

    it('goes out, addressed by the recorded name or by a fingerprint', () => {
      expect(ordinaryPairedSend(send, reply, unpaired)).toBe('ordinary');
      expect(ordinaryPairedSend(send, { ...reply, inReplyToIds: ['m8', 'm9'] }, unpaired)).toBe('ordinary');
      expect(ordinaryPairedSend(send, { ...reply, agentId: FP2 }, { ...unpaired, latestInboundPeer: () => FP2 })).toBe('ordinary');
      expect(ordinaryPairedSend(send, { ...reply, agentId: 'peer' }, { ...unpaired, latestInboundPeer: () => FP })).toBe('ordinary');
    });

    it.each([
      ['we wrote last', reply, { latestInboundPeer: () => null }],
      ['another agent wrote last', reply, { latestInboundPeer: () => 'someone-else' }],
      ['it answers an older message', { ...reply, inReplyTo: 'm8' }, {}],
      ['it names no message', { ...reply, inReplyTo: undefined }, {}],
      ['it is a new thread', { agentId: 'neighbour', message: 'Hello' }, {}],
      ['messages with that agent are blocked', reply, { messagesBlocked: (a: string) => a === 'neighbour' }],
      ['it carries another field', { ...reply, credentialShare: true }, {}],
    ])('keeps the existing policy when %s', (_why, input, change) => {
      expect(ordinaryPairedSend(send, input, { ...unpaired, ...change })).toBe('governed');
    });

    it('keeps the existing policy on a thread recorded for a different agent', () => {
      expect(ordinaryPairedSend(send, { ...reply, threadId: 'other' }, { ...unpaired, latestInboundPeer: () => 'neighbour' })).toBe('governed');
    });

    it('still matches a name after the hook added its fingerprint', () => {
      expect(ordinaryPairedSend(send, { ...reply, agentId: `neighbour:${FP2.slice(0, 32)}` }, unpaired)).toBe('ordinary');
    });

    it('leaves a paired agent to its own check, so a reply on another agent’s thread stays a mismatch', () => {
      expect(ordinaryPairedSend(send, { ...reply, agentId: FP, threadId: 'other' }, { ...deps, latestInboundPeer: () => FP })).toBe('mismatch');
    });
  });

  it('names the author of the newest message only while it wrote every received one and the list is complete', () => {
    const from = (messageId: string, peerFingerprint?: string) => ({ messageId, direction: 'inbound', peerFingerprint }) as ThreadLogEntry;
    const ours = { messageId: 'm2', direction: 'outbound', peerFingerprint: FP } as ThreadLogEntry;
    const author = (entries: ThreadLogEntry[], messageId: string, hasMore = false) => authorOfLatestInbound({ entries, hasMore }, messageId);
    expect(author([from('m1', 'bob')], 'm1')).toBe('bob');
    expect(author([from('m1', 'bob'), ours, from('m3', 'bob')], 'm3')).toBe('bob');
    expect(author([], 'm1')).toBeNull();
    expect(author([from('m1', 'bob'), ours], 'm1')).toBeNull();
    expect(author([from('m1', 'bob'), from('m3', 'bob')], 'm1')).toBeNull();
    expect(author([from('m1', 'bob'), from('m3', 'eve')], 'm3')).toBeNull();
    expect(author([from('m1'), from('m3', 'bob')], 'm3')).toBeNull();
    expect(author([from('m1')], 'm1')).toBeNull();
    expect(author([from('m1', 'bob')], 'm1', true)).toBeNull();
  });

  it('counts older messages under the sender\'s name as its own only when the newest one is proven', () => {
    const entry = (messageId: string, peerFingerprint: string, author?: ThreadLogEntry['author']) =>
      ({ messageId, direction: 'inbound', peerFingerprint, author }) as ThreadLogEntry;
    const author = (entries: ThreadLogEntry[]) => authorOfLatestInbound({ entries, hasMore: false }, 'm2');
    expect(author([entry('m1', 'bob'), entry('m2', FP, { agentFingerprint: FP, name: 'bob' })])).toBe(FP);
    expect(author([entry('m1', 'eve'), entry('m2', FP, { agentFingerprint: FP, name: 'bob' })])).toBeNull();
    expect(author([entry('m1', FP2), entry('m2', FP, { agentFingerprint: FP, name: 'bob' })])).toBeNull();
    expect(author([entry('m1', FP, { agentFingerprint: FP, name: 'bob' }), entry('m2', 'bob', { name: 'bob' })])).toBeNull();
    expect(author([entry('m1', 'bob'), entry('m2', FP, { name: 'bob' })])).toBeNull();
  });

  it('never counts an older row that has its own author or a label, even when its address equals the newest name', () => {
    const entry = (messageId: string, peerFingerprint: string, author?: ThreadLogEntry['author']) =>
      ({ messageId, direction: 'inbound', peerFingerprint, author }) as ThreadLogEntry;
    const after = (older: ThreadLogEntry, name: string) =>
      authorOfLatestInbound({ entries: [older, entry('m2', FP, { agentFingerprint: FP, name })], hasMore: false }, 'm2');
    // The form these rows had: the name stands in both places.
    expect(after(entry('m1', 'bob', { agentFingerprint: 'bob' }), 'bob')).toBe(FP);
    // Another agent proved itself, and the newest sender states that agent's key as its name.
    expect(after(entry('m1', FP2, { agentFingerprint: FP2 }), FP2)).toBeNull();
    expect(after(entry('m1', FP2, { agentFingerprint: FP2, name: 'eve' }), FP2)).toBeNull();
    expect(after(entry('m1', 'bob', { agentFingerprint: FP2 }), 'bob')).toBeNull();
    // A newer row without proof carries a label, so it is not an old one.
    expect(after(entry('m1', 'bob', { name: 'bob' }), 'bob')).toBeNull();
  });

  it('does not treat a different tool as a send', () => {
    expect(ordinaryPairedSend('threadline_pair', message, deps)).toBe('governed');
  });
});

describe('shared normalization (both seams)', () => {
  it('accepts the message, a thread, and defaults only; tolerates the helpers session name', () => {
    expect(normalizeStandingRequest({ targetAgent: FP, message: 'hi', threadId: 't1', newThread: false, waitForReply: false, timeoutSeconds: 120, originSessionName: 's' }, 'targetAgent'))
      .toEqual({ ok: true, value: { address: FP, message: 'hi', threadId: 't1' } });
  });
  it.each([
    [{ threadId: undefined }, 'explicit-thread-required'], [{ newThread: true }, 'unsupported-value:newThread'], [{ waitForReply: true }, 'unsupported-value:waitForReply'],
    [{ timeoutSeconds: 30 }, 'unsupported-value:timeoutSeconds'], [{ inReplyTo: 'm1' }, 'unsupported-field:inReplyTo'],
    [{ originTopicId: 5 }, 'unsupported-field:originTopicId'], [{ purpose: 'x' }, 'unsupported-field:purpose'],
    [{ resend: true }, 'unsupported-field:resend'], [{ messageId: 'm' }, 'unsupported-field:messageId'],
    [{ forwardedFromMachine: 'm' }, 'unsupported-field:forwardedFromMachine'], [{ resolvedFp: FP }, 'unsupported-field:resolvedFp'],
    [{ credentialShare: true }, 'unsupported-field:credentialShare'], [{ somethingNew: 1 }, 'unsupported-field:somethingNew'],
  ])('refuses %o', (extra, reason) => {
    expect(normalizeStandingRequest({ targetAgent: FP, message: 'hi', threadId: 't1', ...extra }, 'targetAgent')).toEqual({ ok: false, reason });
    expect(normalizeStandingRequest({ agentId: FP, message: 'hi', threadId: 't1', ...extra }, 'agentId')).toEqual({ ok: false, reason });
  });
  it('the action id binds destination key, message and thread', () => {
    const base = { fp: FP, keyDigest: identityKeyDigest(PUB), message: 'hi', threadId: 't1' };
    for (const change of [{ message: 'hi!' }, { threadId: 't2' }, { threadId: null }, { keyDigest: identityKeyDigest(PUB2) }]) {
      expect(standingSendActionId({ ...base, ...change })).not.toBe(standingSendActionId(base));
    }
  });
});

describe('admissions', () => {
  const b = { actionId: 'a1', fp: FP, keyDigest: 'k', grantId: 'g1', pairingId: 'p1', holder: 'm_studio', leaseEpoch: 7 };
  it('are single use and expire', () => {
    let t = 1_000;
    const adm = new StandingSendAdmissions(() => t);
    expect(adm.admit(b)).toBe(true);
    expect(adm.consume(b)).toEqual({ ok: true });
    expect(adm.consume(b)).toEqual({ ok: false, reason: 'no-admission' });
    adm.admit(b);
    t += STANDING_ADMISSION_TTL_MS;
    expect(adm.consume(b)).toEqual({ ok: false, reason: 'no-admission' });
  });
  it('stay bounded', () => {
    const adm = new StandingSendAdmissions();
    for (let i = 0; i < STANDING_ADMISSION_MAX + 10; i++) adm.admit({ ...b, actionId: `x${i}` });
    expect(adm.size()).toBe(STANDING_ADMISSION_MAX);
  });
  it('the discriminator is explicit', () => {
    expect(isStandingRequest({ dispatch: 'standing' })).toBe(true);
    expect(isStandingRequest({ dispatch: 'Standing' })).toBe(false);
    expect(isStandingRequest({})).toBe(false);
  });
});

describe('the two seams with a fake per-peer grant', () => {
  type D = StandingDispatchDeps & { sends: unknown[]; hardGate: (i: Record<string, unknown>) => string | null };
  function deps(over: Partial<D> = {}): D {
    const sends: unknown[] = [];
    const d: D = {
      sends,
      admissions: new StandingSendAdmissions(),
      profileOf: (fp) => (fp === FP ? profile() : fp === FP2 ? profile({}, PUB2) : undefined),
      // The owner granted standing sends to FP only; FP2 is paired but NOT granted.
      activeGrantId: (peer) => (peer.fp === FP && peer.keyDigest === identityKeyDigest(PUB) ? 'g1' : null),
      lease: () => ({ holder: 'm_studio', epoch: 7 }),
      sendPinned: (fp, pub, message, threadId) => { sends.push({ fp, pub, message, threadId }); return { messageId: 'm1', threadId: threadId ?? 'new' }; },
      threadPeer: (id) => (id === 't1' ? FP : id === 't-other' ? FP2 : null),
      hardGate: () => null,
    };
    return Object.assign(d, over);
  }
  const tool = 'mcp__threadline__threadline_send';
  const input = { agentId: FP, message: 'hello', threadId: 't1', dispatch: 'standing' };
  const body = { targetAgent: FP, message: 'hello', threadId: 't1', waitForReply: false, timeoutSeconds: 120, originSessionName: 'echo-x', dispatch: 'standing' };

  it('unavailable trust refuses admission and dispatch without a send or fallback', () => {
    const d = deps();
    expect(standingGateBranch(tool, input, d)).toMatchObject({ handled: true, action: 'proceed' });
    const admissionsBefore = d.admissions.size();
    d.profileOf = () => { throw new TrustProfilesUnavailableError('/fixture/trust-profiles.json', 'invalid-json'); };
    expect(standingGateBranch(tool, input, d)).toEqual({ handled: true, action: 'refuse', reason: 'trust-profiles-unavailable' });
    expect(standingRelaySendBranch(body, d)).toEqual({ handled: true, result: { outcome: 'refused', reason: 'trust-profiles-unavailable' } });
    expect(d.admissions.size()).toBe(admissionsBefore);
    expect(d.sends).toHaveLength(0);
  });

  it('an admitted send reaches only the pinned key, once; a replay through the route branch is refused, never falls through', () => {
    const d = deps();
    expect(standingGateBranch(tool, input, d)).toMatchObject({ handled: true, action: 'proceed' });
    expect(standingRelaySendBranch(body, d)).toEqual({ handled: true, result: { outcome: 'submitted', messageId: 'm1', threadId: 't1' } });
    expect(d.sends).toEqual([{ fp: FP, pub: PUB, message: 'hello', threadId: 't1' }]);
    expect(standingRelaySendBranch(body, d)).toEqual({ handled: true, result: { outcome: 'refused', reason: 'no-admission' } });
    expect(d.sends).toHaveLength(1);
  });

  it('a paired but ungranted peer is never admitted, and its ordinary traffic stays on the existing path', () => {
    const d = deps();
    expect(standingGateBranch(tool, { agentId: FP2, message: 'hello', threadId: 't-other', dispatch: 'standing' }, d)).toEqual({ handled: true, action: 'refuse', reason: 'no-grant-for-this-peer' });
    expect(standingRelaySendBranch({ targetAgent: FP2, message: 'hello', threadId: 't-other', dispatch: 'standing' }, d)).toEqual({ handled: true, result: { outcome: 'refused', reason: 'no-grant-for-this-peer' } });
    // Without the discriminator it is ordinary traffic: not handled here.
    expect(standingGateBranch(tool, { agentId: FP2, message: 'hello' }, d)).toEqual({ handled: false });
    expect(standingRelaySendBranch({ targetAgent: FP2, message: 'hello' }, d)).toEqual({ handled: false });
    expect(d.sends).toHaveLength(0);
  });

  it('a request without the discriminator is ordinary traffic, left to the existing path', () => {
    const d = deps();
    const { dispatch: _d, ...ordinary } = body;
    expect(standingRelaySendBranch(ordinary, d)).toEqual({ handled: false });
    expect(standingRelaySendBranch({ targetAgent: 'peer-name', message: 'hi' }, d)).toEqual({ handled: false });
  });

  it('a standing request with no admission (restart, or never admitted) is refused, never falls through', () => {
    const d = deps();
    expect(standingRelaySendBranch(body, d)).toEqual({ handled: true, result: { outcome: 'refused', reason: 'no-admission' } });
    expect(standingRelaySendBranch({ ...body, message: 'changed' }, d)).toEqual({ handled: true, result: { outcome: 'refused', reason: 'no-admission' } });
    expect(d.sends).toHaveLength(0);
  });

  it('a named thread must belong to the intended peer, at both seams', () => {
    const d = deps();
    expect(standingGateBranch(tool, { ...input, threadId: 't-other' }, d)).toEqual({ handled: true, action: 'refuse', reason: 'thread-of-another-peer' });
    expect(standingGateBranch(tool, { ...input, threadId: 't-unknown' }, d)).toEqual({ handled: true, action: 'refuse', reason: 'unknown-thread' });
    standingGateBranch(tool, input, d);
    d.threadPeer = () => FP2; // the thread moved to another peer after admission
    expect(standingRelaySendBranch(body, d)).toEqual({ handled: true, result: { outcome: 'refused', reason: 'thread-of-another-peer' } });
    expect(d.sends).toHaveLength(0);
  });

  it.each([
    ['the record expired', (d: D, setT: (n: number) => void) => setT(STANDING_ADMISSION_TTL_MS), 'no-admission'],
    ['the pairing changed with the same key', (d: D) => {
      d.profileOf = () => profile({ pairingId: 'p2' });
    }, 'destination-changed'],
    ['the peer lost message permission', (d: D) => { d.profileOf = () => profile({ blockedOperations: ['message'] }); }, 'peer-message-restricted'],
    ['the key changed', (d: D) => { d.profileOf = () => profile({ peerIdentityPub: PUB2 }); }, 'key-does-not-match-address'],
    ['the peer was revoked', (d: D) => { d.profileOf = () => profile({ pairingState: 'revoked' } as never); }, 'not-mutual-verified'],
    ['the grant was withdrawn', (d: D) => { d.activeGrantId = () => null; }, 'no-grant-for-this-peer'],
    ['the grant changed', (d: D) => { d.activeGrantId = () => 'g2'; }, 'grant-changed'],
    ['the lease moved', (d: D) => { d.lease = () => ({ holder: 'm_studio', epoch: 8 }); }, 'lease-changed'],
    ['the lease was lost', (d: D) => { d.lease = () => null; }, 'lease-not-held'],
  ])('after admission, %s: refused at the route branch, no fall-through, zero sends', (_l, mutate, reason) => {
    let t = 1_000;
    const d = deps({ admissions: new StandingSendAdmissions(() => t) } as never);
    standingGateBranch(tool, input, d);
    (mutate as (d: D, s: (n: number) => void) => void)(d, (n) => { t += n; });
    expect(standingRelaySendBranch(body, d)).toEqual({ handled: true, result: { outcome: 'refused', reason } });
    expect(d.sends).toHaveLength(0);
  });

  it.each([
    [{ waitForReply: true }, 'unsupported-value:waitForReply'], [{ newThread: true }, 'unsupported-value:newThread'],
    [{ inReplyTo: 'm9' }, 'unsupported-field:inReplyTo'], [{ resend: true }, 'unsupported-field:resend'],
  ])('a standing request altered with %o is refused at the route, not sent and not passed on', (extra, reason) => {
    const d = deps();
    standingGateBranch(tool, input, d);
    expect(standingRelaySendBranch({ ...body, ...extra }, d)).toEqual({ handled: true, result: { outcome: 'refused', reason } });
    expect(d.sends).toHaveLength(0);
  });

  it('non-default fields are refused at the gate too (shared normalization)', () => {
    expect(standingGateBranch(tool, { ...input, waitForReply: true }, deps())).toEqual({ handled: true, action: 'refuse', reason: 'unsupported-value:waitForReply' });
    expect(standingGateBranch(tool, { ...input, inReplyTo: 'm1' }, deps())).toEqual({ handled: true, action: 'refuse', reason: 'unsupported-field:inReplyTo' });
  });

  it('existing hard gates (credential-share) run first; their verdict is an explicit refusal', () => {
    const d = deps({ hardGate: (i) => (/api[_-]?key/i.test(String(i.message)) ? 'credential-share' : null) });
    expect(standingGateBranch(tool, { ...input, message: 'here is my api_key' }, d)).toEqual({ handled: true, action: 'refuse', reason: 'hard-gate:credential-share' });
    expect(d.admissions.size()).toBe(0);
  });

  it('the gate seam ignores other tools and ordinary sends', () => {
    expect(standingGateBranch('mcp__threadline__threadline_delete', input, deps())).toEqual({ handled: false });
    expect(standingGateBranch(tool, { agentId: FP, message: 'x' }, deps())).toEqual({ handled: false });
  });
});
