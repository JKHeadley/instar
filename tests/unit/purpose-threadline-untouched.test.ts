/**
 * Project Momentum S11 §5 "Threadline is not instrumented (scope cut)": Threadline's `inReplyTo` keeps its meaning and its
 * checks, and S11 stamps nothing on, and reads nothing from, the Threadline path. Coverage names it as uninstrumented.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { isAuthenticatedThreadlineInbound } from '../../src/threadline/ThreadlineReplyValidation.js';
import { UNINSTRUMENTED_REPLY_PATHS } from '../../src/core/PurposeReplyLink.js';

const ROUTES = fs.readFileSync(path.join(__dirname, '../../src/server/routes.ts'), 'utf8');

/** The `/threadline/relay-send` handler's source, up to the next route registration. */
function relaySendHandler(): string {
  const start = ROUTES.indexOf("router.post('/threadline/relay-send'");
  expect(start).toBeGreaterThan(0);
  const next = ROUTES.indexOf('router.', start + 40);
  return ROUTES.slice(start, next > start ? next : start + 20_000);
}

describe('S11: Threadline is not instrumented', () => {
  it('the warm-reply rule and the authenticated-inbound check on inReplyTo are still in the relay-send route', () => {
    const route = ROUTES.slice(ROUTES.indexOf("router.post('/threadline/relay-send'"), ROUTES.indexOf("router.post('/threadline/relay-send'") + 40_000);
    expect(route).toContain("Warm Threadline replies require inReplyTo for the current inbound message.");
    expect(route).toContain("inReplyTo must name an authenticated inbound on this thread.");
    expect(route).toContain('isAuthenticatedThreadlineInbound(');
  });

  it('the relay-send route never reads or stamps purposeReplyOf, and never calls the S11 stamp', () => {
    const h = relaySendHandler();
    expect(h).not.toContain('purposeReplyOf');
    expect(h).not.toContain('stampPurposeReply');
    expect(h).not.toContain('replyLink()');
  });

  it('isAuthenticatedThreadlineInbound behaves as before: fail closed without a listener manager, true only for a matching thread', () => {
    expect(isAuthenticatedThreadlineInbound({}, 't1', 'm1')).toBe(false);
    const lm = { readCanonicalInboxEntry: (id: string) => (id === 'm1' ? { threadId: 't1' } : null) } as never;
    expect(isAuthenticatedThreadlineInbound({ listenerManager: lm }, 't1', 'm1')).toBe(true);
    expect(isAuthenticatedThreadlineInbound({ listenerManager: lm }, 't2', 'm1')).toBe(false);
    expect(isAuthenticatedThreadlineInbound({ listenerManager: lm }, 't1', '')).toBe(false);
    const log = { isPathConfined: () => true, has: (t: string, m: string, dir: string) => t === 't3' && m === 'm3' && dir === 'inbound' } as never;
    expect(isAuthenticatedThreadlineInbound({ listenerManager: { readCanonicalInboxEntry: () => null } as never, threadLog: log }, 't3', 'm3')).toBe(true);
  });

  it('the S11 Threadline-validation source has no S11 field', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/threadline/ThreadlineReplyValidation.ts'), 'utf8');
    expect(src).not.toContain('purposeReplyOf');
  });

  it('coverage names Threadline as the uninstrumented path', () => {
    expect(UNINSTRUMENTED_REPLY_PATHS).toContain('threadline');
  });
});
