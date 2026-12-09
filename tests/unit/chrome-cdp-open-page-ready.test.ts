import { describe, expect, it } from 'vitest';
import { ChromeCdpReloginBrowser } from '../../src/core/ChromeCdpReloginBrowser.js';

// open() used to sleep a fixed 500 ms after starting the navigation and then hand the page to
// the relogin driver. On a loaded machine the page was not ready yet, so the driver acted on an
// unloaded (or still about:blank) page. open() and navigateTo() now share one readiness wait
// (waitForMainPageReady) bounded by operationTimeoutMs. These tests drive that wait against a
// scripted page (no Chrome): the expression the browser sends is evaluated against a fake
// document/location whose state changes over time.

interface FakePage { readyState: 'loading' | 'interactive' | 'complete'; href: string; throwing: boolean }

function scripted(page: FakePage): { browser: ChromeCdpReloginBrowser; ready: (notBlank: boolean) => Promise<void>; evaluations: () => number } {
  const browser = new ChromeCdpReloginBrowser({ userDataDir: '/tmp/unused', chromePath: '/bin/true', operationTimeoutMs: 1_000 });
  let evaluations = 0;
  const evaluate = async (expression: string): Promise<unknown> => {
    evaluations += 1;
    if (page.throwing) throw new Error('browser-evaluation-failed');
    return new Function('document', 'location', `return (${expression});`)({ readyState: page.readyState }, { href: page.href });
  };
  (browser as unknown as { evaluate: typeof evaluate }).evaluate = evaluate;
  const priv = browser as unknown as { waitForMainPageReady: (notBlank: boolean) => Promise<void> };
  return { browser, ready: (notBlank) => priv.waitForMainPageReady(notBlank), evaluations: () => evaluations };
}

const later = (ms: number, fn: () => void) => setTimeout(fn, ms);

describe('ChromeCdpReloginBrowser — open() waits for the page, not a fixed 500 ms', () => {
  it('returns once the page becomes ready even when that takes longer than 500 ms', async () => {
    const page: FakePage = { readyState: 'loading', href: 'https://accounts.example/signin', throwing: false };
    const s = scripted(page);
    later(800, () => { page.readyState = 'complete'; });
    const started = Date.now();
    await s.ready(true);
    expect(Date.now() - started).toBeGreaterThanOrEqual(700);
    expect(s.evaluations()).toBeGreaterThan(1);
  });

  it('returns at once when the page is already interactive', async () => {
    const s = scripted({ readyState: 'interactive', href: 'https://accounts.example/signin', throwing: false });
    await s.ready(true);
    expect(s.evaluations()).toBe(1);
  });

  it('fails clearly at the deadline when the page never becomes ready', async () => {
    const s = scripted({ readyState: 'loading', href: 'https://accounts.example/signin', throwing: false });
    const started = Date.now();
    await expect(s.ready(true)).rejects.toThrow('browser-navigation-timeout');
    expect(Date.now() - started).toBeGreaterThanOrEqual(1_000);
  });

  it('keeps polling through evaluation errors while the page context is being replaced', async () => {
    const page: FakePage = { readyState: 'loading', href: 'https://accounts.example/signin', throwing: true };
    const s = scripted(page);
    later(300, () => { page.throwing = false; page.readyState = 'complete'; });
    await s.ready(true);
  });

  it('does not treat the initial about:blank document as the loaded target page', async () => {
    const page: FakePage = { readyState: 'complete', href: 'about:blank', throwing: false };
    const s = scripted(page);
    later(600, () => { page.href = 'https://accounts.example/signin'; page.readyState = 'interactive'; });
    const started = Date.now();
    await s.ready(true);
    expect(Date.now() - started).toBeGreaterThanOrEqual(500);
  });

  it('accepts about:blank when about:blank is the page asked for', async () => {
    const s = scripted({ readyState: 'complete', href: 'about:blank', throwing: false });
    await s.ready(false);
    expect(s.evaluations()).toBe(1);
  });

  it('a page stuck on about:blank times out when a real page was asked for', async () => {
    const s = scripted({ readyState: 'complete', href: 'about:blank', throwing: false });
    await expect(s.ready(true)).rejects.toThrow('browser-navigation-timeout');
  });
});
