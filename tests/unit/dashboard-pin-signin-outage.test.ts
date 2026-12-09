/**
 * One Decision Card D-089: the dashboard sign-in said "Incorrect PIN" whenever the follow-up
 * health check failed, even after the server had accepted the PIN. During an outage that made
 * a right PIN look wrong. The sign-in function is lifted out of dashboard/index.html and run
 * with stand-in fetch and page elements, so both sides of the condition are exercised.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HTML = fs.readFileSync(path.resolve(__dirname, '../../dashboard/index.html'), 'utf-8');
const start = HTML.indexOf('function authenticate()');
const end = HTML.indexOf('// Auto-login with stored token');
const SRC = HTML.slice(start, end);

type Answer = { ok: boolean; status: number; json: () => Promise<unknown> };
const answer = (status: number, body: unknown = {}): Answer => ({ ok: status >= 200 && status < 300, status, json: async () => body });

async function signIn(unlock: Answer, health: Answer): Promise<string> {
  const el = (value = '') => ({ value, textContent: '', style: { display: '' } });
  const els: Record<string, ReturnType<typeof el>> = { pinInput: el('123456'), authError: el() };
  const document = { getElementById: (id: string) => els[id] ?? el() };
  const fetch = async (url: string) => (url === '/dashboard/unlock' ? unlock : health);
  const factory = new Function('fetch', 'document', 'localStorage',
    `let token = ''; let operatorSessionToken = ''; let operatorSessionExpiresAt = ''; let sessionExpiresAt = '';\n${SRC}\nreturn authenticate;`);
  const authenticate = factory(fetch, document, { setItem: () => undefined }) as () => void;
  authenticate();
  await new Promise((r) => setTimeout(r, 10));
  return els.authError.textContent;
}

describe('D-089: dashboard sign-in names an outage, not a wrong PIN', () => {
  it('the sign-in function and its end marker are present', () => {
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
  });

  it('a PIN the server accepted, then a failed health check: says the agent cannot be reached', async () => {
    const msg = await signIn(answer(200, { token: 'session-token' }), answer(503));
    expect(msg).toBe('Cannot reach the agent. Your PIN was accepted; try again in a moment.');
    expect(msg).not.toContain('Incorrect PIN');
  });

  it('no PIN route, and the typed value fails as a token: still says Incorrect PIN', async () => {
    expect(await signIn(answer(404), answer(401))).toBe('Incorrect PIN');
  });

  it('a refused PIN keeps the server\'s refusal', async () => {
    expect(await signIn(answer(403, { error: 'Incorrect PIN' }), answer(200))).toBe('Incorrect PIN');
  });
});
