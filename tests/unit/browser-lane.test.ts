/**
 * The browser lane (tests/setup/browserLane.ts): one real-Chrome test file at a
 * time per machine. Every case uses a throwaway lock path and injected holder
 * liveness, so nothing here starts Chrome or touches the shared lane.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { acquireBrowserLane, browserLaneLockPath } from '../setup/browserLane.js';

const OP = 'tests/unit/browser-lane.test.ts';
const OTHER_PID = '999999';

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) SafeFsExecutor.safeRmSync(r, { recursive: true, force: true, operation: OP });
});

function lockPath(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-lane-'));
  roots.push(root);
  return path.join(root, 'lane', 'chrome.lock');
}

describe('browser lane', () => {
  it('takes a free lane, writes its own pid, and gives it back', async () => {
    const p = lockPath();
    const release = await acquireBrowserLane({ lockPath: p });
    expect(fs.readFileSync(p, 'utf-8')).toBe(String(process.pid));
    release();
    expect(fs.existsSync(p)).toBe(false);
  });

  it('waits while a live holder has the lane and takes it the moment it is released', async () => {
    const p = lockPath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, OTHER_PID);
    let got = false;
    const waiting = acquireBrowserLane({ lockPath: p, isAlive: () => true, pollMs: 10, waitMs: 5_000 }).then((r) => { got = true; return r; });
    await new Promise((r) => setTimeout(r, 80));
    expect(got).toBe(false);
    SafeFsExecutor.safeUnlinkSync(p, { operation: OP });
    const release = await waiting;
    expect(fs.readFileSync(p, 'utf-8')).toBe(String(process.pid));
    release();
  });

  it('fails loudly, naming the holder, when a live holder outlasts the wait', async () => {
    const p = lockPath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, OTHER_PID);
    await expect(acquireBrowserLane({ lockPath: p, isAlive: () => true, pollMs: 10, waitMs: 50 }))
      .rejects.toThrow(`held by pid ${OTHER_PID}`);
    expect(fs.readFileSync(p, 'utf-8')).toBe(OTHER_PID);
  });

  it('takes over a lane whose holder process is dead', async () => {
    const p = lockPath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, OTHER_PID);
    const release = await acquireBrowserLane({ lockPath: p, isAlive: () => false, pollMs: 10, waitMs: 50 });
    expect(fs.readFileSync(p, 'utf-8')).toBe(String(process.pid));
    release();
  });

  it('keeps a lane this process already holds (a reused worker) instead of waiting on itself', async () => {
    const p = lockPath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, String(process.pid));
    const release = await acquireBrowserLane({ lockPath: p, isAlive: () => true, pollMs: 10, waitMs: 50 });
    release();
    expect(fs.existsSync(p)).toBe(false);
  });

  it('release never removes a lane that another process now holds', async () => {
    const p = lockPath();
    const release = await acquireBrowserLane({ lockPath: p });
    fs.writeFileSync(p, OTHER_PID);
    release();
    expect(fs.readFileSync(p, 'utf-8')).toBe(OTHER_PID);
  });

  it.skipIf(process.platform === 'win32')('the shared lock path ignores TMPDIR, so separate lane processes meet on one lock', () => {
    const before = process.env.TMPDIR;
    try {
      process.env.TMPDIR = '/private/tmp/lane-a';
      const a = browserLaneLockPath();
      process.env.TMPDIR = '/private/tmp/lane-b';
      expect(browserLaneLockPath()).toBe(a);
    } finally {
      if (before === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = before;
    }
  });
});
