/** HTTPS is mocked; every account token and response is synthetic. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import https from 'node:https';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import {
  CODEX_MEMORY_ACCOUNT_USAGE_URL, CODEX_MEMORY_PERSONAL_PLANS,
  matchesCodexMemoryPersonalUsage, verifyCodexMemoryAccountPolicy, verifyCodexMemoryAccountMetadata,
} from '../../src/core/codexMemoryAccountPolicy.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const jwt = (extra: Record<string, unknown> = {}) => [
  Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url'),
  Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600, 'https://api.openai.com/auth': {
    chatgpt_account_id: 'fixture-account', chatgpt_plan_type: 'plus',
  }, ...extra })).toString('base64url'),
  'synthetic-signature',
].join('.');
const auth = (access = jwt()) => ({
  auth_mode: 'chatgptAuthTokens', OPENAI_API_KEY: null,
  tokens: { access_token: access, id_token: access, refresh_token: '', account_id: 'fixture-account' },
});

describe('memory-only Codex account metadata verification', () => {
  let status: number;
  let usage: unknown;
  let requestSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    status = 200;
    usage = { account_id: 'fixture-account', plan_type: 'plus' };
    requestSpy = vi.spyOn(https, 'request').mockImplementation(((_url: unknown, _options: unknown, callback: (response: IncomingMessage) => void) => {
      const request = new EventEmitter() as ClientRequest;
      request.destroy = vi.fn(() => request);
      request.end = vi.fn(() => {
        queueMicrotask(() => {
          const response = new PassThrough() as unknown as IncomingMessage;
          response.statusCode = status;
          response.headers = { 'content-type': 'application/json' };
          callback(response);
          (response as unknown as PassThrough).end(JSON.stringify(usage));
        });
        return request;
      }) as ClientRequest['end'];
      return request;
    }) as typeof https.request);
  });
  afterEach(() => vi.restoreAllMocks());

  it('verifies a prepared synthetic record without reading, opening or writing an auth file', async () => {
    const selected = auth();
    Object.freeze(selected.tokens);
    Object.freeze(selected);
    const read = vi.spyOn(fs, 'readFileSync');
    const open = vi.spyOn(fs, 'openSync');
    const write = vi.spyOn(fs, 'writeFileSync');
    expect(await verifyCodexMemoryAccountMetadata(selected)).toBe(true);
    expect(read).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
    const [url, options] = requestSpy.mock.calls[0] as unknown as [string, https.RequestOptions];
    expect(url).toBe(CODEX_MEMORY_ACCOUNT_USAGE_URL);
    expect(options).toMatchObject({ method: 'GET', agent: false, rejectUnauthorized: true,
      headers: { Authorization: `Bearer ${selected.tokens.access_token}`, 'ChatGPT-Account-Id': 'fixture-account' } });
  });

  it('uses the same exact account and personal-plan binding as the private-file route', async () => {
    usage = { account_id: 'other-account', plan_type: 'plus' };
    expect(await verifyCodexMemoryAccountMetadata(auth())).toBe(false);
    usage = { account_id: 'fixture-account', plan_type: 'pro' };
    expect(await verifyCodexMemoryAccountMetadata(auth())).toBe(false);
    usage = { plan_type: 'plus' };
    expect(await verifyCodexMemoryAccountMetadata(auth())).toBe(false);
  });

  it('does not follow redirects or accept unavailable authenticated metadata', async () => {
    status = 302;
    expect(await verifyCodexMemoryAccountMetadata(auth())).toBe(false);
    expect(requestSpy).toHaveBeenCalledTimes(1);
    status = 403;
    expect(await verifyCodexMemoryAccountMetadata(auth())).toBe(false);
    expect(requestSpy).toHaveBeenCalledTimes(2);
  });

  it('refuses expired, workspace, malformed and refresh-capable source records before any request', async () => {
    const prepared = auth();
    const candidates: unknown[] = [
      null, {}, [], auth('not-a-jwt'),
      auth(jwt({ exp: Math.floor(Date.now() / 1000) - 1 })),
      auth(jwt({ 'https://api.openai.com/auth': { chatgpt_account_id: 'fixture-account', chatgpt_plan_type: 'business' } })),
      { ...prepared, auth_mode: 'chatgpt' },
      { ...prepared, tokens: { ...prepared.tokens, refresh_token: 'synthetic-source-refresh-token' } },
      { ...prepared, tokens: { ...prepared.tokens, id_token: 'synthetic-source-id-token' } },
    ];
    for (const candidate of candidates) expect(await verifyCodexMemoryAccountMetadata(candidate)).toBe(false);
    expect(requestSpy).not.toHaveBeenCalled();
  });
});

describe('Codex personal-account usage binding', () => {
  it.each(CODEX_MEMORY_PERSONAL_PLANS)('accepts only the same authenticated account and exact current personal plan: %s', (plan) => {
    expect(matchesCodexMemoryPersonalUsage({ account_id: 'fixture-account', plan_type: plan }, 'fixture-account', plan)).toBe(true);
    expect(matchesCodexMemoryPersonalUsage({ account_id: 'another-account', plan_type: plan }, 'fixture-account', plan)).toBe(false);
  });

  it('treats missing account evidence, different plans and managed workspaces as unavailable', () => {
    for (const value of [null, [], {}, { plan_type: 'plus' }, { account_id: 'fixture-account', plan_type: 'pro' }]) {
      expect(matchesCodexMemoryPersonalUsage(value, 'fixture-account', 'plus')).toBe(false);
    }
    for (const plan of ['team', 'business', 'enterprise', 'edu', 'unknown', 'PLUS']) {
      expect(matchesCodexMemoryPersonalUsage({ account_id: 'fixture-account', plan_type: plan }, 'fixture-account', plan)).toBe(false);
    }
  });
});

describe('Codex account policy before native startup', () => {
  let home: string;
  let responseStatus: number;
  let responseType: string;
  let responseText: string;
  let mutate: (() => void) | undefined;
  let failRequest: boolean;
  let requestSpy: ReturnType<typeof vi.spyOn>;
  const writeAuth = (record: unknown) => fs.writeFileSync(path.join(home, 'auth.json'), JSON.stringify(record), { mode: 0o600 });

  beforeEach(() => {
    home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'codex-account-policy-')));
    fs.chmodSync(home, 0o700);
    writeAuth(auth());
    responseStatus = 200;
    responseType = 'application/json; charset=utf-8';
    responseText = JSON.stringify({ account_id: 'fixture-account', plan_type: 'plus' });
    mutate = undefined;
    failRequest = false;
    requestSpy = vi.spyOn(https, 'request').mockImplementation(((_url: unknown, _options: unknown, callback: (response: IncomingMessage) => void) => {
      const request = new EventEmitter() as ClientRequest;
      request.destroy = vi.fn(() => request);
      request.end = vi.fn(() => {
        queueMicrotask(() => {
          if (failRequest) { request.emit('error', new Error('synthetic network failure')); return; }
          mutate?.();
          const response = new PassThrough() as unknown as IncomingMessage;
          response.statusCode = responseStatus;
          response.headers = { 'content-type': responseType };
          callback(response);
          (response as unknown as PassThrough).end(responseText);
        });
        return request;
      }) as ClientRequest['end'];
      return request;
    }) as typeof https.request);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/unit/codex-memory-account-policy.test.ts' });
  });

  it('authenticates only against the fixed official TLS endpoint with the selected external access token', async () => {
    const selected = auth();
    writeAuth(selected);
    expect(await verifyCodexMemoryAccountPolicy(home)).toBe(true);
    expect(requestSpy).toHaveBeenCalledTimes(1);
    const [url, options] = requestSpy.mock.calls[0] as unknown as [string, https.RequestOptions];
    expect(url).toBe(CODEX_MEMORY_ACCOUNT_USAGE_URL);
    expect(url).toBe('https://chatgpt.com/backend-api/wham/usage');
    expect(options).toMatchObject({ method: 'GET', agent: false, rejectUnauthorized: true,
      headers: { Authorization: `Bearer ${selected.tokens.access_token}`, 'ChatGPT-Account-Id': 'fixture-account', Accept: 'application/json' } });
    expect(Array.isArray(options.ca)).toBe(true);
    expect((options.ca as unknown[]).length).toBeGreaterThan(0);
  });

  it.each([301, 302, 401, 403, 429, 500])('does not redirect or certify unavailable HTTP status %s', async (status) => {
    responseStatus = status;
    expect(await verifyCodexMemoryAccountPolicy(home)).toBe(false);
    expect(requestSpy).toHaveBeenCalledTimes(1);
  });

  it('rejects a non-JSON response, malformed JSON or an oversized response', async () => {
    responseType = 'text/html';
    expect(await verifyCodexMemoryAccountPolicy(home)).toBe(false);
    responseType = 'application/json';
    responseText = '{ malformed';
    expect(await verifyCodexMemoryAccountPolicy(home)).toBe(false);
    responseText = 'x'.repeat(128 * 1024 + 1);
    expect(await verifyCodexMemoryAccountPolicy(home)).toBe(false);
  });

  it('rejects an authenticated response for another account or changed plan', async () => {
    responseText = JSON.stringify({ account_id: 'other-account', plan_type: 'plus' });
    expect(await verifyCodexMemoryAccountPolicy(home)).toBe(false);
    responseText = JSON.stringify({ account_id: 'fixture-account', plan_type: 'pro' });
    expect(await verifyCodexMemoryAccountPolicy(home)).toBe(false);
  });

  it('rejects missing, expired or managed-plan candidate claims before making any HTTPS request', async () => {
    const candidates = [
      jwt({ exp: Math.floor(Date.now() / 1000) - 1 }),
      jwt({ 'https://api.openai.com/auth': { chatgpt_account_id: 'fixture-account', chatgpt_plan_type: 'enterprise' } }),
      jwt({ 'https://api.openai.com/auth': { chatgpt_plan_type: 'plus' } }),
      jwt({ 'https://api.openai.com/auth': { chatgpt_account_id: 'fixture-account', chatgpt_plan_type: 'plus', chatgpt_account_is_fedramp: true } }),
    ];
    for (const candidate of candidates) {
      writeAuth(auth(candidate));
      expect(await verifyCodexMemoryAccountPolicy(home)).toBe(false);
    }
    expect(requestSpy).not.toHaveBeenCalled();
  });

  it('does not admit a source refresh-token login or API-key record instead of prepared external access', async () => {
    writeAuth({ ...auth(), auth_mode: 'chatgpt' });
    expect(await verifyCodexMemoryAccountPolicy(home)).toBe(false);
    writeAuth({ ...auth(), OPENAI_API_KEY: 'synthetic-api-key' });
    expect(await verifyCodexMemoryAccountPolicy(home)).toBe(false);
    expect(requestSpy).not.toHaveBeenCalled();
  });

  it('rejects auth that changes while the authenticated read is in flight', async () => {
    const original = auth();
    writeAuth(original);
    mutate = () => writeAuth({ ...original, unrelated: 'changed-during-check' });
    expect(await verifyCodexMemoryAccountPolicy(home)).toBe(false);
  });

  it('leaves policy unverified when the endpoint cannot be reached', async () => {
    failRequest = true;
    expect(await verifyCodexMemoryAccountPolicy(home)).toBe(false);
  });
});
