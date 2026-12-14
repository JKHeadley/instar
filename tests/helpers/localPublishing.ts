import { expect, inject, vi } from 'vitest';
import type { TunnelProvider } from '../../src/tunnel/TunnelProvider.js';

declare module 'vitest' {
  interface ProvidedContext {
    publishPublicPagesAndOpenTunnel?: boolean;
  }
}

// Only the separately invoked live configuration provides this value.
// An inherited network permission never selects the live clients.
export const livePublishing = inject('publishPublicPagesAndOpenTunnel') === true;

export function localTelegraph() {
  const token = 'fixture-only';
  const pages = new Map<string, { path: string; url: string; title: string; content: string }>();
  const requests: string[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    requests.push(url.href);
    if (url.origin === 'https://telegra.ph' && !init?.method) {
      const page = pages.get(url.pathname.slice(1));
      if (!page) throw new Error('Unknown fixture page');
      expect(page.content).toContain('Hello from Instar!');
      return new Response(page.content);
    }
    expect(url.origin).toBe('https://api.telegra.ph');
    expect(init?.method).toBe('POST');
    expect(init?.redirect).toBe('error');
    const body = JSON.parse(String(init?.body));
    const reply = (result: unknown) => Response.json({ ok: true, result });
    if (url.pathname === '/createAccount') {
      expect(body).toEqual({ short_name: 'instar-test', author_name: 'Instar E2E Test' });
      return reply({ ...body, access_token: token });
    }
    if (url.pathname === '/getViews') {
      expect(pages.has(body.path)).toBe(true);
      return reply({ views: 3 });
    }
    expect(['/createPage', '/editPage']).toContain(url.pathname);
    expect(body.access_token).toBe(token);
    expect(body.author_name).toBe('Instar E2E Test');
    expect(JSON.parse(body.content).length).toBeGreaterThan(0);
    const path = url.pathname === '/createPage' ? 'page-' + (pages.size + 1) : body.path;
    if (url.pathname === '/editPage') {
      expect(pages.get(path)?.title).toBe('Edit Test');
      expect(body.content).toContain('This content has been updated');
    }
    const page = { path, url: 'https://telegra.ph/' + path, title: body.title, content: body.content };
    pages.set(path, page);
    return reply(page);
  };
  return {
    fetch,
    verify() {
      // Named reruns can select a single case. Check every call that ran.
      for (const url of requests) {
        expect(url).toMatch(/^https:\/\/(api\.telegra\.ph\/(createAccount|createPage|editPage|getViews)|telegra\.ph\/page-\d+)$/);
      }
      expect(requests.filter(url => url.endsWith('/createPage'))).toHaveLength(pages.size);
    },
  };
}

export function localTunnel() {
  const origin = 'https://viewer.invalid';
  const transport = globalThis.fetch;
  const stop = vi.fn(async () => {});
  let port = 0;
  const provider: TunnelProvider = {
    name: 'cloudflare-quick',
    tier: 1,
    async isAvailable() { return true; },
    async start(localPort) {
      expect(localPort).toBeGreaterThan(0);
      port = localPort;
      return { url: origin, stop };
    },
  };
  const targets: string[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    expect(url.origin).toBe(origin);
    expect(url.pathname).toMatch(/^\/(health|view\/[a-f0-9-]+)$/);
    // The authority is always our own bound listener. Never follow redirects.
    const target = new URL('http://127.0.0.1:' + port);
    target.pathname = url.pathname;
    target.search = url.search;
    targets.push(target.href);
    return transport(target, { ...init, redirect: 'error' });
  };
  return {
    provider, fetch,
    verify() {
      expect(stop).toHaveBeenCalledTimes(1);
      expect(targets[0]).toBe('http://127.0.0.1:' + port + '/health');
      for (const target of targets) expect(new URL(target).origin).toBe('http://127.0.0.1:' + port);
    },
  };
}
