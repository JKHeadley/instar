// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * placeCodexResumeRollout decides freshness by SIZE first (account-move
 * continuity repair, docs/specs/account-move-continuity-repair.md §2 "Target
 * placement"). Rollouts are append-only, so:
 *   - a target at least as long as the newest source is `present` (stats only,
 *     no content read);
 *   - a shorter target that is a byte-prefix of the source (a copy taken while
 *     the source was still being written) is brought up to date IN PLACE
 *     (`extended`), with no set-aside copy, however many times it runs;
 *   - a target that changes between the comparison and the swap is kept
 *     (`target-changed`);
 *   - a shorter target that diverges takes the set-aside path (`replaced`);
 *   - a larger target is kept.
 * Real files in temp homes; only the copy step is wrapped so a test can write to
 * the target mid-placement.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const hooks = vi.hoisted(() => ({
  beforeCopy: null as null | ((dest: string) => void | Promise<void>),
}));

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  const promises = {
    ...actual.promises,
    copyFile: async (src: import('node:fs').PathLike, dest: import('node:fs').PathLike, mode?: number) => {
      if (hooks.beforeCopy) await hooks.beforeCopy(String(dest));
      return actual.promises.copyFile(src, dest, mode);
    },
  };
  return { ...actual, promises, default: { ...actual, promises } };
});

import { placeCodexResumeRollout } from '../../src/core/codexResumeRollout.js';
import { resetRolloutLookupState } from '../../src/providers/adapters/openai-codex/observability/sessionPaths.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const THREAD = '01a1ec1b-9cac-7ca2-8d15-95413fc95ba0';
const REL = path.join('sessions', '2026', '11', '17', `rollout-2026-11-17T16-43-15-${THREAD}.jsonl`);

let dir: string;
const home = (name: string) => path.join(dir, name);
function write(h: string, body: string, mtimeSec: number): string {
  const f = path.join(h, REL);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, body);
  fs.utimesSync(f, mtimeSec, mtimeSec);
  return f;
}
const dayDirOf = (h: string) => path.dirname(path.join(h, REL));

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-resume-size-first-'));
  resetRolloutLookupState();
  hooks.beforeCopy = null;
});
afterEach(() => {
  hooks.beforeCopy = null;
  const t = path.join(home('target'), REL);
  try { fs.chmodSync(t, 0o600); } catch { /* not every test leaves a target */ }
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/codexResumeRollout-size-first.test.ts:cleanup' });
});

describe('placeCodexResumeRollout — size-first freshness', () => {
  it('answers present from stats alone when the target is at least as long as the source (no content read)', async () => {
    // Same length, different bytes, OLDER target: only a size check can call this present.
    write(home('source'), 'line-b\n', 2_000);
    const t = write(home('target'), 'line-a\n', 1_000);
    // An unreadable target proves the content check did not run: opening it would throw.
    fs.chmodSync(t, 0o000);
    let copies = 0;
    hooks.beforeCopy = () => { copies++; };
    const r = await placeCodexResumeRollout(THREAD, home('target'), [home('source')]);
    expect(r).toEqual({ outcome: 'present' });
    expect(copies).toBe(0);
    fs.chmodSync(t, 0o600);
    expect(fs.readFileSync(t, 'utf8')).toBe('line-a\n');
    expect(fs.readdirSync(dayDirOf(home('target')))).toHaveLength(1);
  });

  it('brings up to date in place a copy taken while the source grew (smaller target, newer mtime)', async () => {
    write(home('source'), 'turn-1\nturn-2\nturn-3\n', 2_000);
    const t = write(home('target'), 'turn-1\n', 3_000); // newer mtime: the old rule called this present
    const r = await placeCodexResumeRollout(THREAD, home('target'), [home('source')]);
    expect(r).toEqual({ outcome: 'extended', from: home('source') });
    expect(fs.readFileSync(t, 'utf8')).toBe('turn-1\nturn-2\nturn-3\n');
    expect(fs.readdirSync(dayDirOf(home('target')))).toEqual([path.basename(t)]);
  });

  it('extends a byte-prefix target in place across three repeated calls, leaving exactly one file and no set-aside', async () => {
    let body = 'turn-1\n';
    const t = write(home('target'), body, 1_000);
    for (let i = 2; i <= 4; i++) {
      body += `turn-${i}\n`;
      write(home('source'), body, 1_000 + i * 100);
      const r = await placeCodexResumeRollout(THREAD, home('target'), [home('source')]);
      expect(r.outcome).toBe('extended');
      expect(fs.readFileSync(t, 'utf8')).toBe(body);
    }
    const names = fs.readdirSync(dayDirOf(home('target')));
    expect(names).toEqual([path.basename(t)]);
    expect(names.some((n) => n.includes('.set-aside-') || n.includes('.partial-'))).toBe(false);
    // A fourth call with nothing new is present.
    expect((await placeCodexResumeRollout(THREAD, home('target'), [home('source')])).outcome).toBe('present');
  });

  it('does not overwrite a target that changed between the comparison and the swap', async () => {
    write(home('source'), 'turn-1\nturn-2\n', 2_000);
    const t = write(home('target'), 'turn-1\n', 1_000);
    hooks.beforeCopy = (dest) => {
      if (dest.includes('.partial-')) fs.appendFileSync(t, 'written-meanwhile\n');
    };
    const r = await placeCodexResumeRollout(THREAD, home('target'), [home('source')]);
    expect(r.outcome).toBe('target-changed');
    expect(fs.readFileSync(t, 'utf8')).toBe('turn-1\nwritten-meanwhile\n');
    const names = fs.readdirSync(dayDirOf(home('target')));
    expect(names.some((n) => n.includes('.set-aside-'))).toBe(false);
    expect(names.some((n) => n.includes('.partial-'))).toBe(false);
  });

  it('sets aside a shorter target that diverges from the source, then copies the source in', async () => {
    write(home('source'), 'turn-1\nturn-2\n', 2_000);
    const t = write(home('target'), 'other\n', 1_000);
    const r = await placeCodexResumeRollout(THREAD, home('target'), [home('source')]);
    expect(r).toEqual({ outcome: 'replaced', from: home('source') });
    expect(fs.readFileSync(t, 'utf8')).toBe('turn-1\nturn-2\n');
    const aside = fs.readdirSync(dayDirOf(home('target'))).filter((n) => n.includes('.set-aside-'));
    expect(aside).toHaveLength(1);
    expect(fs.readFileSync(path.join(dayDirOf(home('target')), aside[0]), 'utf8')).toBe('other\n');
  });

  it('keeps a larger target, newer or older than the source', async () => {
    write(home('source'), 'turn-1\n', 2_000);
    const t = write(home('target'), 'turn-1\nturn-2\nturn-3\n', 3_000);
    expect((await placeCodexResumeRollout(THREAD, home('target'), [home('source')])).outcome).toBe('present');
    fs.utimesSync(t, 1_000, 1_000); // now older than the source, still longer
    expect((await placeCodexResumeRollout(THREAD, home('target'), [home('source')])).outcome).toBe('present');
    expect(fs.readFileSync(t, 'utf8')).toBe('turn-1\nturn-2\nturn-3\n');
    expect(fs.readdirSync(dayDirOf(home('target')))).toEqual([path.basename(t)]);
  });

  it('still copies into a target that lacks the conversation', async () => {
    write(home('source'), 'turn-1\n', 2_000);
    const r = await placeCodexResumeRollout(THREAD, home('target'), [home('source')]);
    expect(r).toEqual({ outcome: 'copied', from: home('source') });
    expect(fs.readFileSync(path.join(home('target'), REL), 'utf8')).toBe('turn-1\n');
  });
});
