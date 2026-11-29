/**
 * Operator replies must claim the interactive spawn reserve.
 *
 * The host spawn cap reserves slots for a lane the tone gate is explicitly named
 * for — a synchronous, user-blocking review. The gate claims that reserve only
 * when its caller says BOTH that the recipient is the operator AND that a human
 * is waiting on THIS message.
 *
 * It always received the first. Nothing ever sent the second, so the lane was
 * permanently background and the reserved slots were never claimed: operator
 * replies queued behind background work and were held closed under load.
 * Observed, not theorised — 12 refusals in ~15 minutes during a live demo, with
 * the limiter reporting liveInteractive: 0 the whole time.
 *
 * This is the integration tier deliberately, because the unit tier cannot see the
 * defect: the gate's lane logic was already correct and already tested. What was
 * broken was the WIRING, and only driving the real route through the real gate
 * shows whether the flag arrives.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { MessagingToneGate } from '../../src/core/MessagingToneGate.js';
import type { IntelligenceProvider, IntelligenceOptions } from '../../src/core/types.js';

interface TestServer {
  port: number;
  close: () => Promise<void>;
}

async function listen(app: express.Express): Promise<TestServer> {
  return await new Promise<TestServer>((resolve) => {
    const srv = app.listen(0, () => {
      const port = (srv.address() as AddressInfo).port;
      resolve({ port, close: () => new Promise<void>((r) => srv.close(() => r())) });
    });
  });
}

/** Captures the attribution every review call carries — the thing under test. */
function capturingProvider(seen: IntelligenceOptions['attribution'][]): IntelligenceProvider {
  return {
    evaluate: async (_prompt: string, options?: IntelligenceOptions) => {
      seen.push(options?.attribution);
      return JSON.stringify({ pass: true, rule: '', issue: '', suggestion: '' });
    },
  };
}

/** A topic whose verified operator is a single known uid → recipientClass 'operator'. */
function operatorStore(uid = 'uid-operator'): unknown {
  return {
    asVerifiedOperator: () => ({ uid, displayName: 'Justin' }),
    all: () => ({ 29723: { uid, displayName: 'Justin' } }),
  };
}

function buildApp(opts: {
  toneGate: MessagingToneGate | null;
  sent: Array<{ topicId: number; text: string }>;
  topicOperatorStore?: unknown;
  /** D2: topic history rows the person-binding reads (newest last), and the owner id they are matched against. */
  history?: Array<Record<string, unknown>>;
  ownerUserId?: number;
  slack?: Record<string, unknown>;
  /** Marks every request as origin-bound to this session (what the session bearer middleware does in production). */
  originBoundSession?: string;
}): express.Express {
  const app = express();
  app.use(express.json());
  if (opts.originBoundSession) app.use((_req, res, next) => { res.locals.originBoundSession = opts.originBoundSession; next(); });
  const ctx: any = {
    config: {
      authToken: 'test',
      stateDir: fs.mkdtempSync(path.join(os.tmpdir(), 'interactive-lane-')),
      port: 0,
      projectName: 'echo',
    },
    messagingToneGate: opts.toneGate,
    topicOperatorStore: opts.topicOperatorStore ?? operatorStore(),
    telegram: {
      sendToTopic: async (topicId: number, text: string) => {
        opts.sent.push({ topicId, text });
       return { messageId: 1, topicId: Number(topicId) }; },
      ...(opts.history ? { getTopicHistory: () => opts.history } : {}),
      ...(opts.ownerUserId !== undefined ? { getOwnerUserId: () => opts.ownerUserId } : {}),
    },
    ...(opts.slack ? { slack: opts.slack } : {}),
    // The Agent Updates route reads its topic from state; the reply route asks for a producer's session.
    state: { get: () => 29723, getSession: () => undefined },
    sessionManager: { clearInjectionTracker: () => {} },
  };
  app.use(createRoutes(ctx));
  return app;
}

async function postReply(
  port: number,
  topicId: number,
  body: Record<string, unknown>,
): Promise<{ status: number; body: string }> {
  // The topic is a PATH parameter on this route, not a body field.
  const res = await fetch(`http://127.0.0.1:${port}/telegram/reply/${topicId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test' },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.text() };
}

describe('POST /telegram/reply — interactive spawn reserve', () => {
  let server: TestServer;
  let seen: IntelligenceOptions['attribution'][];
  let sent: Array<{ topicId: number; text: string }>;

  beforeEach(() => {
    seen = [];
    sent = [];
  });

  afterEach(async () => {
    await server?.close();
  });

  it('THE FIX: an operator reply is marked as the interactive lane', async () => {
    const app = buildApp({ toneGate: new MessagingToneGate(capturingProvider(seen)), sent });
    server = await listen(app);

    const r = await postReply(server.port, 29723, { text: 'a normal conversational reply to your message' });
    expect(r.status, r.body).toBe(200);

    expect(seen.length).toBeGreaterThan(0);
    const attr = seen[0]!;
    expect(attr?.component).toBe('MessagingToneGate');
    // The load-bearing assertion: without this the reserved slots are never
    // claimed and the reply competes with background work for the same cap.
    expect((attr as { lane?: string })?.lane).toBe('interactive');
  });

  it('CONTROL: an AUTOMATED send stays on the background lane', async () => {
    // Proactive cadence sends have nobody blocked on them. If this also claimed
    // the reserve, the reserve would be meaningless — so this control is what
    // makes the test above mean something narrower than "everything is interactive".
    const app = buildApp({ toneGate: new MessagingToneGate(capturingProvider(seen)), sent });
    server = await listen(app);

    await postReply(server.port, 29723, {
      text: 'a scheduled cadence update nobody is waiting on',
      metadata: { messageKind: 'automated' },
    });

    expect(seen.length).toBeGreaterThan(0);
    expect((seen[0] as { lane?: string })?.lane).not.toBe('interactive');
  });

  it('CONTROL: a NON-operator recipient never claims the reserve, even for a reply', async () => {
    // The reserve exists for the operator-facing path. A topic with no verified
    // operator resolves 'external' and must stay on the background lane, so a
    // stray external conversation cannot eat the operator's protected capacity.
    const app = buildApp({
      toneGate: new MessagingToneGate(capturingProvider(seen)),
      sent,
      topicOperatorStore: { asVerifiedOperator: () => null, all: () => ({}) },
    });
    server = await listen(app);

    await postReply(server.port, 29723, { text: 'a reply to someone who is not the operator' });

    expect(seen.length).toBeGreaterThan(0);
    expect((seen[0] as { lane?: string })?.lane).not.toBe('interactive');
  });

  it('the message still sends — the lane is capacity routing, not a verdict', async () => {
    const app = buildApp({ toneGate: new MessagingToneGate(capturingProvider(seen)), sent });
    server = await listen(app);

    await postReply(server.port, 29723, { text: 'a normal conversational reply' });

    expect(sent).toHaveLength(1);
    expect(sent[0]?.topicId).toBe(29723);
  });
});

/** A topic with TWO operators: `recipientClass` resolves 'external' (fail-closed, by design). */
function multiOperatorStore(): unknown {
  return {
    asVerifiedOperator: () => ({ uid: 'uid-a', displayName: 'A' }),
    all: () => ({ 29723: { uid: 'uid-a', displayName: 'A' }, 29724: { uid: 'uid-b', displayName: 'B' } }),
  };
}

describe('POST /telegram/reply — D2 lane rule: a reply to a person (host-wide-spawn-cap)', () => {
  let server: TestServer;
  let seen: IntelligenceOptions['attribution'][];
  let sent: Array<{ topicId: number; text: string }>;
  beforeEach(() => { seen = []; sent = []; });
  afterEach(async () => { await server?.close(); });
  const lane = () => (seen[0] as { lane?: string } | undefined)?.lane;

  it('THE INCIDENT: a reply on a MULTI-operator agent is interactive — the verified operator is a person whatever the count', async () => {
    server = await listen(buildApp({ toneGate: new MessagingToneGate(capturingProvider(seen)), sent, topicOperatorStore: multiOperatorStore() }));
    const r = await postReply(server.port, 29723, { text: 'a normal conversational reply to your message' });
    expect(r.status, r.body).toBe(200);
    expect(lane()).toBe('interactive');
  });

  it('a TEAM MEMBER\'s topic (no verified operator) is interactive when the newest person-authored inbound is theirs', async () => {
    server = await listen(buildApp({
      toneGate: new MessagingToneGate(capturingProvider(seen)), sent,
      topicOperatorStore: { asVerifiedOperator: () => null, all: () => ({}) },
      ownerUserId: 777,
      history: [
        { messageId: 1, fromUser: true, telegramUserId: 777, forwarded: false, text: 'can you check the deploy?', timestamp: 't', sessionName: null, provenance: 'user' },
        { messageId: 2, fromUser: false, text: 'on it', timestamp: 't', sessionName: 's', provenance: 'agent' },
      ],
    }));
    await postReply(server.port, 29723, { text: 'the deploy finished and everything is healthy' });
    expect(lane()).toBe('interactive');
  });

  it('CONTROL: a FORWARDED inbound is not the person\'s words — no person bound, background', async () => {
    server = await listen(buildApp({
      toneGate: new MessagingToneGate(capturingProvider(seen)), sent,
      topicOperatorStore: { asVerifiedOperator: () => null, all: () => ({}) },
      ownerUserId: 777,
      history: [{ messageId: 1, fromUser: true, telegramUserId: 777, forwarded: true, text: 'fwd', timestamp: 't', sessionName: null, provenance: 'user' }],
    }));
    await postReply(server.port, 29723, { text: 'a reply with nobody verified behind the topic' });
    expect(lane()).not.toBe('interactive');
  });

  it('CONTROL: a reply kind through the Agent Updates route (not a reply route) stays background', async () => {
    // The post-update route serves ship narration: nobody is blocked on it, so even a reply kind
    // there must not claim the reserve — the ROUTE is the first lane input.
    const app = buildApp({ toneGate: new MessagingToneGate(capturingProvider(seen)), sent });
    server = await listen(app);
    const res = await fetch(`http://127.0.0.1:${server.port}/telegram/post-update`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test' },
      body: JSON.stringify({ text: 'shipped the change, all green', metadata: { messageKind: 'reply' } }),
    });
    await res.text();
    expect(seen.length, 'the gate ran for the update').toBeGreaterThan(0);
    expect(lane()).not.toBe('interactive');
  });

  it('a Slack reply from a session answering an authorized person is interactive; a system post is not', async () => {
    const slack = {
      inboundThreadFor: () => undefined,
      inboundSenderFor: (channel: string) => (channel === 'C1' ? 'U_PERSON' : undefined),
      isAuthorized: (u: string) => u === 'U_PERSON',
      sendToChannel: async () => '1.1',
      logMessage: () => {},
    };
    const post = async (port: number) => fetch(`http://127.0.0.1:${port}/slack/reply/C1`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test' },
      body: JSON.stringify({ text: 'the report is ready and I have sent it to you' }),
    }).then((r) => r.text());
    // A session's reply: the request is origin-bound to the session (the bearer middleware's mark).
    server = await listen(buildApp({ toneGate: new MessagingToneGate(capturingProvider(seen)), sent, slack, originBoundSession: 'echo-slack-C1' }));
    await post(server.port);
    expect(seen.length, 'the gate ran for the session reply').toBeGreaterThan(0);
    expect(lane()).toBe('interactive');
    await server.close();
    seen.length = 0;
    // A system sender posting where it says: not a reply route, so no reserve.
    server = await listen(buildApp({ toneGate: new MessagingToneGate(capturingProvider(seen)), sent, slack }));
    await post(server.port);
    expect(seen.length, 'the gate ran for the system post').toBeGreaterThan(0);
    expect(lane()).not.toBe('interactive');
  });

  it('a capacity shed on a reply answers 422 with the hold distinguishable from a content block', async () => {
    const { LlmCapacityUnavailableError } = await import('../../src/core/SpawnCapIntelligenceProvider.js');
    const shedding = { evaluate: async () => { throw new LlmCapacityUnavailableError('acquire-timeout', 5028, { lane: 'interactive', refusal: 'cap-full', liveBackground: 12, liveInteractive: 2, effectiveCap: 14, effectiveCapSource: 'declarations' }); } };
    // A multi-operator store: tiered delivery does not apply ('external'), so the shed HOLDS.
    server = await listen(buildApp({
      toneGate: new MessagingToneGate(shedding as never), sent, topicOperatorStore: multiOperatorStore(),
      history: [{ messageId: 151020, fromUser: true, telegramUserId: 1, forwarded: false, text: 'please check', timestamp: 't', sessionName: null, provenance: 'user' }],
    }));
    const r = await postReply(server.port, 29723, { text: 'a reply that meets a saturated host' });
    expect(r.status, r.body).toBe(422);
    const body = JSON.parse(r.body);
    expect(body.error).toBe('tone-gate-blocked');
    expect(body.capacityUnavailable).toBe(true);
    expect(body.capacityReason).toBe('cap-full');
    expect(body.held).toBe(14);
    expect(body.cap).toBe(14);
    expect(body.lane).toBe('interactive');
    // D2: the reply itself was never sent, but the person was TOLD, in the fixed template, through the
    // deterministic system path — anchored to their own newest inbound. A retried send does not tell twice.
    await new Promise((r) => setTimeout(r, 20));
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toMatch(/^Your message reached me\. The check I run before answering is waiting for a free slot \(cap-full, 14 of 14 held\)\./);
    const again = await postReply(server.port, 29723, { text: 'a reply that meets a saturated host' });
    expect(again.status).toBe(422);
    await new Promise((r) => setTimeout(r, 20));
    expect(sent).toHaveLength(1);
  });

  it('a Slack capacity hold on a session reply to a person posts the notice into the thread, once', async () => {
    const { LlmCapacityUnavailableError } = await import('../../src/core/SpawnCapIntelligenceProvider.js');
    const shedding = { evaluate: async () => { throw new LlmCapacityUnavailableError('acquire-timeout', 5028, { lane: 'interactive', refusal: 'cap-full', liveBackground: 12, liveInteractive: 2, effectiveCap: 14, effectiveCapSource: 'declarations' }); } };
    const posts: Array<[string, string, unknown]> = [];
    const slack = {
      inboundThreadFor: () => '17.1', inboundSenderFor: (c: string) => (c === 'C1' ? 'U_PERSON' : undefined), isAuthorized: (u: string) => u === 'U_PERSON',
      sendToChannel: async (c: string, t: string, o?: unknown) => { posts.push([c, t, o]); return '1.1'; }, logMessage: () => {},
    };
    server = await listen(buildApp({ toneGate: new MessagingToneGate(shedding as never), sent, slack, originBoundSession: 'echo-slack-C1' }));
    const post = () => fetch(`http://127.0.0.1:${server.port}/slack/reply/C1`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test' },
      body: JSON.stringify({ text: 'the report is ready and I have sent it to you' }),
    });
    const r = await post();
    expect(r.status).toBe(422);
    expect(await r.json()).toMatchObject({ error: 'tone-gate-blocked', capacityUnavailable: true, capacityReason: 'cap-full' });
    await new Promise((res) => setTimeout(res, 20));
    expect(posts).toHaveLength(1);
    expect(posts[0]![0]).toBe('C1');
    expect(posts[0]![1]).toMatch(/^Your message reached me\. The check I run before answering is waiting for a free slot \(cap-full, 14 of 14 held\)\./);
    expect(posts[0]![2]).toEqual({ thread_ts: '17.1' });
    await post(); // the same person, same thread: told once
    await new Promise((res) => setTimeout(res, 20));
    expect(posts).toHaveLength(1);
  });

  it('CONTROL: a capacity shed on a send to NO person sends no notice', async () => {
    const { LlmCapacityUnavailableError } = await import('../../src/core/SpawnCapIntelligenceProvider.js');
    const shedding = { evaluate: async () => { throw new LlmCapacityUnavailableError('acquire-timeout', 5028); } };
    server = await listen(buildApp({ toneGate: new MessagingToneGate(shedding as never), sent, topicOperatorStore: { asVerifiedOperator: () => null, all: () => ({}) } }));
    const r = await postReply(server.port, 29723, { text: 'a reply into a topic with nobody verified behind it' });
    expect(r.status).toBe(422);
    await new Promise((r) => setTimeout(r, 20));
    expect(sent).toHaveLength(0);
  });
});
