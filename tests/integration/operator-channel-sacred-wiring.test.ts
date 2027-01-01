/**
 * Operator-channel-sacred WIRING — both inbound consume paths route their decision
 * through the single `decideInboundDisposition` helper (so the policy can't diverge),
 * and the old "classify → consume on any pause" pattern is gone from the consume paths.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(__dirname, '../../src');
const routes = fs.readFileSync(path.join(SRC, 'server/routes.ts'), 'utf8');
const server = fs.readFileSync(path.join(SRC, 'commands/server.ts'), 'utf8');

describe('operator-channel-sacred wiring — both consume sites use the disposition helper', () => {
  it('routes.ts /internal/telegram-forward decides via decideInboundDisposition', () => {
    // One verdict per message: the forward passes the Telegram message key, so a
    // lifeline re-send of the same message reuses the first decision.
    expect(routes).toContain('ctx.sentinel?.decideInboundDisposition(stopText, Number(topicId),');
    expect(routes).toContain('telegramStopKey(sourceChatId, Number(topicId), Number(messageId))');
    expect(routes).toContain("decision?.disposition === 'kill' || decision?.disposition === 'pause'");
    // the old "consume on ANY classify pause" gate is gone from the forward path
    expect(routes).not.toContain("classification.category === 'emergency-stop' || classification.category === 'pause'");
  });

  it('Slack onMessage uses the same disposition helper and routes uncertain pauses through', () => {
    expect(server).toContain('sentinel.decideInboundDisposition(message.content, undefined, key, true,');
    expect(server).toContain("decision.disposition === 'pause'");
    expect(server).not.toContain('const classification = await sentinel.classify(message.content);');
  });

  it('marks a degraded judgment and interrupts the live target before the ordinary submit', () => {
    expect(server.includes("if (decision.degraded && decision.method !== 'default') return maybeStop(")).toBe(true);
    const start = server.indexOf('telegram.onTopicMessage = async');
    const route = server.indexOf('text = maybeStopText(msg, text)', start);
    const escape = server.indexOf('await interruptMaybeStop(msg, targetSession, sessionManager)', start);
    expect(route).toBeGreaterThan(start);
    expect(route).toBeLessThan(server.indexOf('_inboundQueue.enqueueLive(', start));
    expect(escape).toBeGreaterThan(route);
    expect(escape).toBeLessThan(server.indexOf('sessionManager.injectTelegramMessage(', start));
  });

  it('server.ts onSentinelIntercept decides via decideInboundDisposition and routes-through (returns null) otherwise', () => {
    expect(server).toContain('sentinel.decideInboundDisposition(text, topicId, messageKey, true)');
    // The polling path keys a message the same way as the forward route, so both
    // Telegram paths share one verdict for one message.
    const adapter = fs.readFileSync(path.join(SRC, 'messaging/TelegramAdapter.ts'), 'utf8');
    expect(adapter).toContain('this.onSentinelIntercept?.(commandText, numericTopicId, key)');
    expect(server).toContain("decision.disposition === 'pause'");
    expect(server).toMatch(/decision\.disposition === 'pause'[\s\S]{0,220}return null;/);
    expect(server).not.toContain('const classification = await sentinel.classify(text);');
  });

  it('both Telegram roads ask first whether the owner pauses a project, before a stop is judged', () => {
    for (const road of [server, routes]) expect(road).toMatch(/hiefOfStaffLoop\?\.ownerOrder\(|_cosLoop\?\.ownerOrder\(/);
    expect(server).toContain('ownerOrderBeforeStop(order, () => sentinel.decideInboundDisposition(');
    expect(routes).toContain('await ownerOrderBeforeStop(order, async () => existing ? null');
    expect(server).toContain('if (possibleStop) return possibleStop;');
  });

  it('the disposition helper + hasStopToken are exported (single source of the standard)', () => {
    const ms = fs.readFileSync(path.join(SRC, 'core/MessageSentinel.ts'), 'utf8');
    expect(ms).toContain('async decideInboundDisposition(');
    expect(ms).toContain('export function hasStopToken(');
    expect(ms).toContain('dispositionStats'); // observability counters
  });
});
