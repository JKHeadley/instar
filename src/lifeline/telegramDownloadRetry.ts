/**
 * Retry for the lifeline's Telegram file downloads, and a record of the ones that still fail.
 *
 * On 11 Dec 2026 an owner photo sent to the agent was lost: one `fetch failed`
 * on the lifeline's download, no second try, and nothing kept that could fetch the file later, so
 * the only recovery was forwarding the message to get a fresh file id. Two fixes:
 *  - a network failure or a Telegram 429/5xx is tried again (3 attempts, 1 s then 2 s apart);
 *    a 4xx other than 429, or a getFile with no path, is final at once.
 *  - when every attempt fails, the Telegram file id is appended to
 *    `<stateDir>/telegram-download-failures.jsonl` with the message and topic, so the file can be
 *    fetched again with getFile (a bot's file id stays valid) without forwarding anything.
 * A file id is not a credential: it is useless without the bot token, which is never written here.
 */
import fs from 'node:fs';
import path from 'node:path';
import { retryWithBackoff } from './retryWithBackoff.js';

export const DOWNLOAD_ATTEMPTS = 3;
export const DOWNLOAD_BASE_MS = 1000;
export const DOWNLOAD_FAILURES_FILE = 'telegram-download-failures.jsonl';

/** True when trying again cannot help: a Telegram 4xx other than 429, or a getFile without a path. */
export function isFinalDownloadError(err: Error): boolean {
  const m = /(?:getFile failed|File download failed): (\d{3})/.exec(err.message);
  if (m) {
    const status = Number(m[1]);
    return status >= 400 && status < 500 && status !== 429;
  }
  return err.message === 'getFile returned no path';
}

export async function downloadWithRetry<T>(
  fn: () => Promise<T>,
  opts: { attempts?: number; baseMs?: number; onRetry?: (attempt: number, err: Error) => void } = {},
): Promise<T> {
  return retryWithBackoff(fn, {
    attempts: opts.attempts ?? DOWNLOAD_ATTEMPTS,
    baseMs: opts.baseMs ?? DOWNLOAD_BASE_MS,
    isTerminal: isFinalDownloadError,
    onAttempt: (n, last) => { if (n > 1 && last) opts.onRetry?.(n, last); },
  });
}

export interface DownloadFailure {
  kind: 'photo' | 'document';
  messageId: number;
  topicId: number;
  fileId: string;
  fileName?: string;
  error: string;
}

/** An error text can carry a request URL; the bot token in it is never written. */
export function redactBotToken(text: string): string {
  return text.replace(/bot\d+:[A-Za-z0-9_-]+/g, 'bot<redacted>');
}

/** Append one failed download to the ledger. Never throws: losing the ledger line must not lose the message. */
export function recordDownloadFailure(stateDir: string, f: DownloadFailure, now: Date = new Date()): boolean {
  try {
    fs.mkdirSync(stateDir, { recursive: true });
    const line = JSON.stringify({ at: now.toISOString(), ...f, error: redactBotToken(f.error).slice(0, 300) });
    fs.appendFileSync(path.join(stateDir, DOWNLOAD_FAILURES_FILE), `${line}\n`, { mode: 0o600 });
    return true;
  } catch (err) {
    // @silent-fallback-ok: the ledger is a recovery aid; failing to write it must never lose the message, and the error is logged.
    console.error(`[lifeline] could not record the failed download of message ${f.messageId}: ${err}`);
    return false;
  }
}
