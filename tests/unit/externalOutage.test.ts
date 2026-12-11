import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isConfirmedExternalOutage } from '../helpers/externalOutage.js';
import { TelegraphService } from '../../src/publishing/TelegraphService.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const HOST = 'api.telegra.ph';
const tagged = (props: Record<string, unknown>, cause?: unknown) =>
  Object.assign(new Error('Telegraph API error', { cause }), { host: HOST, ...props });

describe('isConfirmedExternalOutage', () => {
  describe('outage: skip', () => {
    it('503 from the host', () => expect(isConfirmedExternalOutage(tagged({ status: 503 }), HOST)).toBe(true));
    it('429 from the host', () => expect(isConfirmedExternalOutage(tagged({ status: 429 }), HOST)).toBe(true));
    it('undici fetch failed with ECONNREFUSED', () => {
      const undici = new TypeError('fetch failed', { cause: Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }) });
      expect(isConfirmedExternalOutage(tagged({}, undici), HOST)).toBe(true);
    });
    it('PAGE_SAVE_FAILED from the Telegraph API', () => {
      expect(isConfirmedExternalOutage(tagged({ telegraphError: 'PAGE_SAVE_FAILED' }), HOST)).toBe(true);
    });
    it('DNS failure ENOTFOUND', () => {
      expect(isConfirmedExternalOutage(tagged({}, Object.assign(new Error('dns'), { code: 'ENOTFOUND' })), HOST)).toBe(true);
    });
  });

  describe('regression: fail', () => {
    it('400 our payload caused', () => expect(isConfirmedExternalOutage(tagged({ status: 400 }), HOST)).toBe(false));
    it('another Telegraph API error code', () => {
      expect(isConfirmedExternalOutage(tagged({ telegraphError: 'CONTENT_TOO_BIG' }), HOST)).toBe(false);
      expect(isConfirmedExternalOutage(tagged({ telegraphError: 'ACCESS_TOKEN_INVALID' }), HOST)).toBe(false);
    });
    it('PAGE_SAVE_FAILED only in an untagged message', () => {
      expect(isConfirmedExternalOutage(new Error('Telegraph API error: PAGE_SAVE_FAILED'), HOST)).toBe(false);
    });
    it('404', () => expect(isConfirmedExternalOutage(tagged({ status: 404 }), HOST)).toBe(false));
    it('an assertion error', () => {
      let caught: unknown;
      try { expect(1).toBe(2); } catch (err) { caught = err; }
      expect(isConfirmedExternalOutage(caught, HOST)).toBe(false);
    });
    it('a TypeError in our code', () => {
      expect(isConfirmedExternalOutage(new TypeError("Cannot read properties of undefined (reading 'path')"), HOST)).toBe(false);
    });
    it('an untagged error whose message merely looks like an outage', () => {
      expect(isConfirmedExternalOutage(new Error('Telegraph API error: 503 fetch failed ECONNREFUSED'), HOST)).toBe(false);
    });
    it('a 5xx from a different host', () => {
      expect(isConfirmedExternalOutage(Object.assign(new Error('503'), { host: 'example.com', status: 503 }), HOST)).toBe(false);
    });
    it('a tagged error with an unrelated cause code', () => {
      expect(isConfirmedExternalOutage(tagged({}, Object.assign(new Error('x'), { code: 'ERR_INVALID_ARG_TYPE' })), HOST)).toBe(false);
    });
    it('non-objects', () => {
      expect(isConfirmedExternalOutage(undefined, HOST)).toBe(false);
      expect(isConfirmedExternalOutage('503', HOST)).toBe(false);
    });
  });

  describe('wired to TelegraphService errors (mocked fetch)', () => {
    let stateDir: string;
    afterEach(() => {
      vi.restoreAllMocks();
      if (stateDir) SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/externalOutage.test.ts' });
    });
    const service = () => {
      stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-outage-'));
      return new TelegraphService({ stateDir, shortName: 'outage-test' });
    };

    it('a 503 response is classified as an outage', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 503, statusText: 'Service Unavailable' }));
      const err = await service().ensureAccount().catch((e: unknown) => e);
      expect(isConfirmedExternalOutage(err, HOST)).toBe(true);
    });

    it('a network failure is classified as an outage', async () => {
      vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(
        new TypeError('fetch failed', { cause: Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }) }),
      );
      const err = await service().ensureAccount().catch((e: unknown) => e);
      expect(isConfirmedExternalOutage(err, HOST)).toBe(true);
    });

    it('an ok:false PAGE_SAVE_FAILED answer is classified as an outage', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false, error: 'PAGE_SAVE_FAILED' }), { status: 200 }),
      );
      const err = await service().ensureAccount().catch((e: unknown) => e);
      expect(isConfirmedExternalOutage(err, HOST)).toBe(true);
    });

    it('a 503 answered by api.telegra.ph itself (final url) is an outage', async () => {
      const res = new Response('', { status: 503, statusText: 'Service Unavailable' });
      Object.defineProperty(res, 'url', { value: 'https://api.telegra.ph/createAccount' });
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(res);
      const err = await service().ensureAccount().catch((e: unknown) => e);
      expect(isConfirmedExternalOutage(err, HOST)).toBe(true);
    });

    it('a 503 from another host after a redirect is not an outage', async () => {
      const res = new Response('', { status: 503, statusText: 'Service Unavailable' });
      Object.defineProperty(res, 'url', { value: 'https://elsewhere.example/createAccount' });
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(res);
      const err = await service().ensureAccount().catch((e: unknown) => e);
      expect(isConfirmedExternalOutage(err, HOST)).toBe(false);
    });

    it('the token-bearing API call refuses redirects, and a refused redirect is not an outage', async () => {
      const spy = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(
        new TypeError('fetch failed', { cause: new Error('unexpected redirect') }),
      );
      const err = await service().ensureAccount().catch((e: unknown) => e);
      expect((spy.mock.calls[0]?.[1] as RequestInit | undefined)?.redirect).toBe('error');
      expect(isConfirmedExternalOutage(err, HOST)).toBe(false);
    });

    it('a 400 response is not an outage', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 400, statusText: 'Bad Request' }));
      const err = await service().ensureAccount().catch((e: unknown) => e);
      expect(isConfirmedExternalOutage(err, HOST)).toBe(false);
    });

    it('an ok:false API error is not an outage', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false, error: 'SHORT_NAME_REQUIRED' }), { status: 200 }),
      );
      const err = await service().ensureAccount().catch((e: unknown) => e);
      expect(isConfirmedExternalOutage(err, HOST)).toBe(false);
    });

    it('a malformed body is not an outage', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('<html>not json', { status: 200 }));
      const err = await service().ensureAccount().catch((e: unknown) => e);
      expect(isConfirmedExternalOutage(err, HOST)).toBe(false);
    });
  });
});
