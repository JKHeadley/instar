import fs from 'node:fs';
import path from 'node:path';

// One allowance shared by all cases, including both opens in a portability case.
// openPipe awaits this command before navigation. Its nested session attach is
// caught by onAttached. Do not wrap the test body or any credential operation.
export function passkeyOpener<T extends { open(url: string): Promise<void> }>(
  make: () => T,
  closeFailed: (browser: T) => Promise<void>,
  report: (elapsedOpenMs: number) => void,
  now: () => number = () => performance.now(),
) {
  let used = false;
  return async (url: string): Promise<T> => {
    const browser = make();
    const start = now();
    try {
      await browser.open(url);
      return browser;
    } catch (error) {
      if (used || !(error instanceof Error) || error.message !== 'cdp-timeout:Target.setAutoAttach') throw error;
      const elapsed = Math.round(now() - start);
      used = true;
      await closeFailed(browser);
      report(elapsed);
      const fresh = make();
      await fresh.open(url);
      return fresh;
    }
  };
}

const CLEAR_CACHE_TIMEOUT = 'cdp-timeout:Network.clearBrowserCache';

// The same for a whole cold proof: one fresh proof per file, only when Chrome did not answer the
// clearing of its cache, before the sign-in page or at sign-out. Every other result is returned as it is.
export function passkeyProver<R extends { transportDetail?: string; teardown: { error?: string } }>(
  report: (elapsedMs: number) => void,
  now: () => number = () => performance.now(),
) {
  let used = false;
  return async (proof: () => Promise<R>): Promise<R> => {
    const start = now();
    const first = await proof();
    const unanswered = first.transportDetail === CLEAR_CACHE_TIMEOUT || first.teardown.error === `signout:Error:${CLEAR_CACHE_TIMEOUT}`;
    if (used || !unanswered) return first;
    used = true;
    report(Math.round(now() - start));
    return proof();
  };
}

// Passing verifier runs discard their output. Keep one small row per file
// invocation alongside our test lock. Never record profile paths or URLs.
export function recordPasskeyStarts(lock: string, elapsedOpenMs: number | null, cause?: 'clear-cache'): void {
  const row = JSON.stringify({ at: new Date().toISOString(), retries: elapsedOpenMs === null ? 0 : 1, elapsedOpenMs, cause });
  console.info('[passkey-starts]', row);
  if (!process.getuid) return;
  try {
    const dir = path.dirname(lock);
    const owner = fs.lstatSync(dir);
    if (!owner.isDirectory() || owner.uid !== process.getuid() || (owner.mode & 0o022)) throw new Error('unsafe directory');
    if (fs.readFileSync(lock, 'utf8') !== String(process.pid)) throw new Error('lane not held');
    const { O_WRONLY, O_APPEND, O_CREAT, O_NONBLOCK, O_NOFOLLOW } = fs.constants;
    const fd = fs.openSync(path.join(dir, 'passkey-starts.jsonl'), O_WRONLY | O_APPEND | O_CREAT | O_NONBLOCK | O_NOFOLLOW, 0o600);
    try {
      const st = fs.fstatSync(fd);
      if (!st.isFile() || st.uid !== process.getuid() || st.nlink !== 1) throw new Error('unsafe receipt');
      fs.writeSync(fd, row + '\n');
    } finally { fs.closeSync(fd); }
  } catch {
    console.warn('[passkey-starts] Receipt unavailable. The count is in the test output.');
  }
}
