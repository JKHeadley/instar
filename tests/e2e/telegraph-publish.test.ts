/**
 * E2E test — Telegraph publishing flow.
 *
 * Makes REAL API calls to telegra.ph to verify the full pipeline:
 *   markdown → Node conversion → publish → verify URL → edit → verify
 *
 * These tests create real pages on Telegraph. Telegraph pages are
 * free, have no rate limits, and don't expire — so this is safe to run.
 *
 * Skip with: SKIP_E2E=1 npx vitest run --config vitest.e2e.config.ts
 */

import { describe, it, expect, beforeAll, afterAll, type TestContext } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { TelegraphService } from '../../src/publishing/TelegraphService.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { isConfirmedExternalOutage } from '../helpers/externalOutage.js';

const SKIP = process.env.SKIP_E2E === '1';

/**
 * Telegraph's public API occasionally returns transient errors (PAGE_SAVE_FAILED,
 * network blips, 5xx, rate-limit) that are no fault of ours. Those must NOT fail
 * the build on unrelated PRs — a transient external hiccup once failed CI on a
 * Gemini quota change that touches zero Telegraph code. Retry a few times with
 * backoff. If the last error is a CONFIRMED Telegraph outage (network failure,
 * 5xx/429 from the Telegraph host, or the API's own PAGE_SAVE_FAILED answer; see
 * tests/helpers/externalOutage.ts) the test
 * SKIPS with a logged reason, and so do the later tests that depend on it.
 * Anything else (a 4xx our request caused, any other API error code, a malformed response, a bug in our
 * code, an assertion) throws so it still fails the run.
 */
const API_HOST = 'api.telegra.ph';
let outageReason: string | null = null;

function skipOnOutage(ctx: TestContext): void {
  if (outageReason) {
    console.warn(`[telegraph-e2e] skipped: ${outageReason}`);
    ctx.skip();
  }
}

/**
 * Fetch a published page, tagging failures so they classify: an HTTP answer with
 * the host that actually answered (after redirects), a network failure with the
 * request host.
 */
async function fetchPublished(url: string): Promise<Response> {
  const host = new URL(url).host;
  let response: Response;
  try {
    response = await fetch(url);
  } catch (err) {
    throw Object.assign(new Error(err instanceof Error ? err.message : String(err), { cause: err }), { host });
  }
  if (response.status === 429 || response.status >= 500) {
    const answeredHost = response.url ? new URL(response.url).host : host;
    throw Object.assign(new Error(`Telegraph page fetch: ${response.status}`), { status: response.status, host: answeredHost });
  }
  return response;
}
const TRANSIENT_API_ERROR =
  /PAGE_SAVE_FAILED|FLOOD_WAIT|ENOTFOUND|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|socket hang up|network|fetch failed|\b5\d\d\b|\b429\b/i;

async function withTransientRetry<T>(
  ctx: TestContext,
  label: string,
  fn: () => Promise<T>,
  host = API_HOST,
  attempts = 4,
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!TRANSIENT_API_ERROR.test(msg) && !isConfirmedExternalOutage(err, host)) throw err; // real failure — surface immediately
      if (attempt < attempts) await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
  if (isConfirmedExternalOutage(lastErr, host)) {
    outageReason = `Telegraph ${label} outage on ${host} after ${attempts} attempts: ` +
      `${lastErr instanceof Error ? lastErr.message : String(lastErr)}`;
    skipOnOutage(ctx);
  }
  throw new Error(
    `Telegraph ${label} failed after ${attempts} attempts (not a confirmed outage): ` +
      `${lastErr instanceof Error ? lastErr.message : String(lastErr)}`,
  );
}

describe('Telegraph E2E publish flow', () => {
  let stateDir: string;
  let service: TelegraphService;

  // A deliberate live test: it publishes to the real Telegraph, so it opts out of the
  // loopback-only fetch guard in tests/vitest-setup.ts for its own duration.
  let priorAllow: string | undefined;
  beforeAll(() => {
    if (SKIP) return;
    priorAllow = process.env.INSTAR_TEST_ALLOW_NETWORK;
    process.env.INSTAR_TEST_ALLOW_NETWORK = '1';
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-telegraph-e2e-'));
    service = new TelegraphService({
      stateDir,
      shortName: 'instar-test',
      authorName: 'Instar E2E Test',
    });
  });

  afterAll(() => {
    if (SKIP) return;
    if (priorAllow === undefined) delete process.env.INSTAR_TEST_ALLOW_NETWORK; else process.env.INSTAR_TEST_ALLOW_NETWORK = priorAllow;
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/e2e/telegraph-publish.test.ts:38' });
  });

  it.skipIf(SKIP)('creates a Telegraph account', async (ctx) => {
    skipOnOutage(ctx);
    const token = await withTransientRetry(ctx, 'ensureAccount', () => service.ensureAccount());
    expect(token).toBeTruthy();
    expect(typeof token).toBe('string');

    // Subsequent calls return the same token
    const token2 = await withTransientRetry(ctx, 'ensureAccount', () => service.ensureAccount());
    expect(token2).toBe(token);
  });

  it.skipIf(SKIP)('publishes a markdown page', async (ctx) => {
    skipOnOutage(ctx);
    const markdown = [
      '# E2E Test Page',
      '',
      'This page was automatically created by the Instar E2E test suite.',
      '',
      '## Features Tested',
      '',
      '- **Bold text** formatting',
      '- *Italic text* formatting',
      '- `Inline code` formatting',
      '- [Links](https://instar.sh) work correctly',
      '',
      '### Code Block',
      '',
      '```',
      'const greeting = "Hello from Instar!";',
      'console.log(greeting);',
      '```',
      '',
      '> This is a blockquote demonstrating all formatting options.',
      '',
      '---',
      '',
      '1. First ordered item',
      '2. Second ordered item',
      '3. Third ordered item',
      '',
      'Final paragraph with ~~strikethrough~~ text.',
    ].join('\n');

    const page = await withTransientRetry(ctx, 'publishPage', () => service.publishPage('Instar E2E Test', markdown));

    expect(page.url).toMatch(/^https:\/\/telegra\.ph\//);
    expect(page.path).toBeTruthy();
    expect(page.title).toBe('Instar E2E Test');

    // Verify the page is accessible
    const response = await withTransientRetry(ctx, 'fetchPage', () => fetchPublished(page.url), new URL(page.url).host);
    expect(response.ok).toBe(true);

    // Verify local tracking
    const pages = service.listPages();
    expect(pages.length).toBeGreaterThanOrEqual(1);
    const tracked = pages.find(p => p.path === page.path);
    expect(tracked).toBeDefined();
    expect(tracked!.title).toBe('Instar E2E Test');
  });

  it.skipIf(SKIP)('edits a published page', async (ctx) => {
    skipOnOutage(ctx);
    // Publish first
    const original = await withTransientRetry(ctx, 'publishPage', () => service.publishPage('Edit Test', '# Original\n\nOriginal content.'));

    // Edit it
    const updated = await withTransientRetry(ctx, 'editPage', () => service.editPage(
      original.path,
      'Edit Test (Updated)',
      '# Updated\n\nThis content has been updated by the E2E test.',
    ));

    expect(updated.url).toMatch(/^https:\/\/telegra\.ph\//);
    expect(updated.title).toBe('Edit Test (Updated)');

    // Verify the edit was tracked
    const pages = service.listPages();
    const tracked = pages.find(p => p.path === original.path);
    expect(tracked).toBeDefined();
    expect(tracked!.title).toBe('Edit Test (Updated)');
    expect(tracked!.updatedAt).toBeTruthy();
  });

  it.skipIf(SKIP)('gets page views', async (ctx) => {
    skipOnOutage(ctx);
    // Use a page we just created
    const pages = service.listPages();
    expect(pages.length).toBeGreaterThan(0);

    const views = await withTransientRetry(ctx, 'getPageViews', () => service.getPageViews(pages[0].path));
    expect(typeof views).toBe('number');
    expect(views).toBeGreaterThanOrEqual(0);
  });

  it.skipIf(SKIP)('persists state across service instances', async (ctx) => {
    skipOnOutage(ctx);
    const pages1 = service.listPages();
    expect(pages1.length).toBeGreaterThan(0);

    // Create a new service instance pointing to same state
    const service2 = new TelegraphService({
      stateDir,
      shortName: 'instar-test',
    });

    const pages2 = service2.listPages();
    expect(pages2.length).toBe(pages1.length);
    expect(pages2[0].path).toBe(pages1[0].path);

    // Token should be reused
    const state = service2.getState();
    expect(state.accessToken).toBeTruthy();
  });
});
