import { describe, it, expect } from 'vitest';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { resolveSessionBinding, type SessionBindingLookups } from '../../src/core/ProjectMomentumSessionBinding.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const KEY = 'telegram:150870';

// The real HMAC bind-token primitive, minted the way SessionManager mints it at spawn.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-bind-'));
const auth = createConversationBindAuth(dir);
const otherAuth = createConversationBindAuth(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-bind-other-')));
const token = auth.mint('echo-project-momentum', [150870]);

function lookups(over: Partial<SessionBindingLookups> = {}): SessionBindingLookups {
  return {
    verifyBindToken: (t) => auth.verify(t),
    runningSession: (tmux) => (tmux === 'echo-project-momentum' ? { startedAt: new Date(Date.now() - 60_000).toISOString() } : null),
    conversationKeyForId: (id) => (id > 0 ? `telegram:${id}` : null),
    bindingFor: (k) => (k === KEY ? { closed: false } : null),
    ...over,
  };
}

describe('resolveSessionBinding (bind-token identity)', () => {
  it('resolves the bound project for the session that holds its own minted token', () => {
    expect(resolveSessionBinding(token, KEY, lookups())).toEqual({ ok: true, conversationKey: KEY, tmuxSession: 'echo-project-momentum' });
  });
  it('refuses a forged token, a token signed by another secret, and a tampered payload', () => {
    expect(resolveSessionBinding('nope', KEY, lookups()).ok).toBe(false);
    expect(resolveSessionBinding(otherAuth.mint('echo-project-momentum', [150870]), KEY, lookups())).toEqual({ ok: false, reason: 'bad-token' });
    const [, sig] = token.split('.');
    const forged = `${Buffer.from(JSON.stringify({ sessionName: 'echo-project-momentum', bootstrapConversationIds: [1], mintedAt: new Date().toISOString() })).toString('base64url')}.${sig}`;
    expect(resolveSessionBinding(forged, 'telegram:1', lookups({ bindingFor: () => ({ closed: false }) }))).toEqual({ ok: false, reason: 'bad-token' });
  });
  it('refuses another project even when that project is real (not this session’s conversation)', () => {
    expect(resolveSessionBinding(token, 'telegram:1', lookups({ bindingFor: () => ({ closed: false }) }))).toEqual({ ok: false, reason: 'not-this-sessions-conversation' });
  });
  it('refuses when the token’s session is no longer running, when unbound, and when closed', () => {
    expect(resolveSessionBinding(token, KEY, lookups({ runningSession: () => null }))).toEqual({ ok: false, reason: 'session-not-running' });
    expect(resolveSessionBinding(token, KEY, lookups({ bindingFor: () => null }))).toEqual({ ok: false, reason: 'not-a-project' });
    expect(resolveSessionBinding(token, KEY, lookups({ bindingFor: () => ({ closed: true }) }))).toEqual({ ok: false, reason: 'project-closed' });
  });
  it('refuses a token minted for an earlier session that reused the tmux name', () => {
    const later = lookups({ runningSession: () => ({ startedAt: new Date(Date.now() + 10 * 60_000).toISOString() }) });
    expect(resolveSessionBinding(token, KEY, later)).toEqual({ ok: false, reason: 'token-from-earlier-session' });
  });

  it('accepts an app conversation the token names through the real registry key form (app:<uuid>)', () => {
    const appToken = auth.mint('echo-project-momentum', [-7]);
    const r = resolveSessionBinding(appToken, 'app:abc', lookups({ conversationKeyForId: (id) => (id === -7 ? 'app:abc' : null), bindingFor: () => ({ closed: false }) }));
    expect(r).toEqual({ ok: true, conversationKey: 'app:abc', tmuxSession: 'echo-project-momentum' });
  });
  it('lets an unreadable binding throw, so the route refuses rather than allows', () => {
    expect(() => resolveSessionBinding(token, KEY, lookups({ bindingFor: () => { throw new Error('union'); } }))).toThrow();
  });
  it('cleans up', () => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/ProjectMomentumSessionBinding.test.ts' }); });
});
