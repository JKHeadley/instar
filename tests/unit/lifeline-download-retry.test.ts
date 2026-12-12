/**
 * The lifeline tries a failed Telegram download again before giving up, and keeps the file id of
 * one that still fails (11 Dec 2026: an owner's photo was lost to one `fetch failed`).
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  downloadWithRetry, isFinalDownloadError, recordDownloadFailure, redactBotToken, DOWNLOAD_FAILURES_FILE,
} from '../../src/lifeline/telegramDownloadRetry.js';

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/lifeline-download-retry.test.ts' }); });
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-retry-')); dirs.push(d); return d; };

describe('downloadWithRetry', () => {
  it('a network failure is tried again and the second attempt succeeds', async () => {
    let calls = 0;
    const retries: number[] = [];
    const out = await downloadWithRetry(async () => {
      calls++;
      if (calls === 1) throw new TypeError('fetch failed');
      return '/state/telegram-images/photo-1-1001.jpg';
    }, { baseMs: 1, onRetry: (n) => retries.push(n) });
    expect(out).toBe('/state/telegram-images/photo-1-1001.jpg');
    expect(calls).toBe(2);
    expect(retries).toEqual([2]);
  });

  it('gives up after three attempts on repeated network failures', async () => {
    let calls = 0;
    await expect(downloadWithRetry(async () => { calls++; throw new TypeError('fetch failed'); }, { baseMs: 1 }))
      .rejects.toThrow('fetch failed');
    expect(calls).toBe(3);
  });

  it('a Telegram 429 or 5xx is tried again', async () => {
    for (const msg of ['getFile failed: 429', 'File download failed: 502']) {
      let calls = 0;
      await expect(downloadWithRetry(async () => { calls++; throw new Error(msg); }, { baseMs: 1 })).rejects.toThrow(msg);
      expect(calls).toBe(3);
    }
  });

  it('a Telegram 4xx (not 429) or a getFile with no path is final at once', async () => {
    for (const msg of ['getFile failed: 400', 'File download failed: 404', 'getFile returned no path']) {
      let calls = 0;
      await expect(downloadWithRetry(async () => { calls++; throw new Error(msg); }, { baseMs: 1 })).rejects.toThrow(msg);
      expect(calls).toBe(1);
    }
  });

  it('isFinalDownloadError on both sides of the line', () => {
    expect(isFinalDownloadError(new Error('getFile failed: 403'))).toBe(true);
    expect(isFinalDownloadError(new Error('getFile failed: 429'))).toBe(false);
    expect(isFinalDownloadError(new Error('File download failed: 500'))).toBe(false);
    expect(isFinalDownloadError(new TypeError('fetch failed'))).toBe(false);
  });
});

describe('recordDownloadFailure', () => {
  it('appends the file id, message and topic so the file can be fetched again', () => {
    const dir = tmp();
    expect(recordDownloadFailure(dir, { kind: 'photo', messageId: 1001, topicId: 2002, fileId: 'AgACAgEAAx0', error: 'TypeError: fetch failed' }, new Date('2026-12-11T23:09:54Z'))).toBe(true);
    const rows = fs.readFileSync(path.join(dir, DOWNLOAD_FAILURES_FILE), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(rows).toEqual([{ at: '2026-12-11T23:09:54.000Z', kind: 'photo', messageId: 1001, topicId: 2002, fileId: 'AgACAgEAAx0', error: 'TypeError: fetch failed' }]);
  });

  it('never writes a bot token that appears in an error text', () => {
    const dir = tmp();
    recordDownloadFailure(dir, { kind: 'document', messageId: 1, topicId: 2, fileId: 'f', error: 'failed https://api.telegram.org/file/bot123456:AAH-secret_part/x.jpg' });
    const text = fs.readFileSync(path.join(dir, DOWNLOAD_FAILURES_FILE), 'utf8');
    expect(text).not.toContain('AAH-secret_part');
    expect(text).toContain('bot<redacted>');
    expect(redactBotToken('no token here')).toBe('no token here');
  });

  it('does not throw when the ledger cannot be written', () => {
    const dir = tmp();
    const file = path.join(dir, 'not-a-dir');
    fs.writeFileSync(file, 'x');
    expect(recordDownloadFailure(file, { kind: 'photo', messageId: 1, topicId: 1, fileId: 'f', error: 'e' })).toBe(false);
  });
});

describe('wiring', () => {
  it('both lifeline downloads go through the retry and record a final failure', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/lifeline/TelegramLifeline.ts'), 'utf8');
    expect(src).toMatch(/downloadWithRetry\(\(\) => this\.downloadPhoto\(/);
    expect(src).toMatch(/downloadWithRetry\(\(\) => this\.downloadDocument\(/);
    expect(src).toMatch(/recordDownloadFailure\(this\.projectConfig\.stateDir, \{ kind: 'photo'/);
    expect(src).toMatch(/recordDownloadFailure\(this\.projectConfig\.stateDir, \{ kind: 'document'/);
  });
});
