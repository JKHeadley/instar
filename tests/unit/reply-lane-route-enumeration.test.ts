/**
 * host-wide-spawn-cap D2 — the reply routes and the proactive senders, enumerated.
 *
 * The lane is a property of the reply's whole mandatory chain. This test pins the enumeration the
 * build made so it cannot drift silently:
 *  - exactly which callers of the outbound gate are REPLY ROUTES (`replyRoute: …`): the Telegram
 *    reply route, the origin send-policy pass over a session's reply, the Slack reply route and the
 *    app reply route — and no other caller (the post-update route, digests, notices, WhatsApp and
 *    iMessage stay background by construction);
 *  - the MANDATORY LLM gate on the HTTP reply path is the tone gate alone, so the interactive
 *    allowlist is exactly {MessagingToneGate, MessageSentinel} (the CoherenceReviewer fan-out runs
 *    from the Stop hook, laned at that caller boundary, not on the reply route);
 *  - the in-process proactive senders either skip the gate (`isProxy: true`) or set a non-reply
 *    kind, so a burst of notices can never fill the reply reserve.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INTERACTIVE_LANE_ALLOWLIST } from '../../src/core/SpawnCapIntelligenceProvider.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf-8');

describe('D2 — reply routes and proactive senders', () => {
  const routes = read('src/server/routes.ts');

  it('exactly four gate callers are reply routes, each a server-side derivation (never the request body)', () => {
    // `replyRoute,` (shorthand), `replyRoute: <expr>,` — never the option's declaration or the const.
    const sites = [...routes.matchAll(/(?<![\w.])replyRoute(?::\s*([^,\n]+?))?,/g)].map((m) => (m[1] ?? 'replyRoute').trim());
    expect(sites.sort()).toEqual([
      'fromSession', // Slack: a session's reply (origin-bound session or /slack/session-reply)
      "record.producerKind === 'session'", // the origin send-policy pass over a session's reply
      'replyRoute', // Telegram: the route's own predicate (session producer, reply kind, not a job/script)
      'true', // app: /app/session-reply is only ever a session's reply into a live conversation
    ]);
    // None of them reads the request body for the lane.
    for (const s of sites) expect(s).not.toMatch(/req\.body|metadata/);
    const personSites = [...routes.matchAll(/recipientIsPerson: ([^,\n]+),/g)].map((m) => m[1]!.trim());
    for (const s of personSites) expect(s).not.toMatch(/req\.body|metadata\?\./);
  });

  it('the gate derives the lane from the ROUTE and the person, never from the kind alone', () => {
    expect(routes).toContain("synchronousReply: options.replyRoute === true && (options.messageKind ?? 'reply') === 'reply'");
    expect(routes).toContain('recipientIsPerson: options.recipientIsPerson === true');
  });

  it('the tone gate is the only mandatory LLM gate on the HTTP reply path, so the allowlist is exactly two components', () => {
    const gate = read('src/core/MessagingToneGate.ts');
    const components = [...gate.matchAll(/component: '([A-Za-z]+)'/g)].map((m) => m[1]);
    expect([...new Set(components)]).toEqual(['MessagingToneGate']);
    // evaluateOutbound makes no LLM call of its own: every `attribution: { component` in routes.ts
    // belongs to another route, none inside the outbound evaluator.
    const start = routes.indexOf('async function evaluateOutbound(');
    const end = routes.indexOf('async function checkOutboundMessage(');
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    expect(routes.slice(start, end)).not.toMatch(/component: '/);
    expect([...INTERACTIVE_LANE_ALLOWLIST].sort()).toEqual(['MessageSentinel', 'MessagingToneGate']);
  });

  it('the in-process proactive senders skip the gate or carry a non-reply kind', () => {
    for (const rel of ['src/monitoring/PresenceProxy.ts', 'src/monitoring/AutonomousProgressHeartbeat.ts']) {
      expect(read(rel), rel).toContain('isProxy: true');
    }
    for (const rel of ['src/commands/server.ts', 'src/commands/recoveryMainWiring.ts', 'src/monitoring/DegradationReporter.ts', 'src/server/AgentServer.ts']) {
      expect(read(rel), rel).toMatch(/messageKind: '(?:health-alert|automated)'/);
    }
  });

  it('the Slack adapter remembers the authorized sender per channel, bounded', () => {
    const slack = read('src/messaging/slack/SlackAdapter.ts');
    expect(slack).toContain('noteInboundSender(channelId, userId)');
    expect(slack).toContain('inboundSenders.size >= 2048');
  });
});
