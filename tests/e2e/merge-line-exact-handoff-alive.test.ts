// safe-fs-allow: test file — temporary cleanup uses SafeFsExecutor.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import request from 'supertest'; import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { isAnalyzableGreenPrRepo } from '../../src/monitoring/greenPrAutomergeWiring.js';
import { exactHandoffFixture } from '../helpers/merge-line-exact-handoff-fixture.js';
const clean: Array<() => void> = []; afterEach(() => { for (const fn of clean.splice(0)) fn(); });
it('production watcher start and rebuilt disk state retain exact lookup wiring and refuse a moved verified head', async () => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'exact-handoff-alive-'))), f = exactHandoffFixture(home);
  clean.push(() => { f.watcher.stop(); SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'exact-handoff-alive' }); });
  f.watcher.start(); expect(f.watcher.configurationView().ok).toBe(true);
  expect((await request(f.app).post('/green-pr-automerge/tick')).status).toBe(200);
  expect(await f.watcher.tick({ handoff: { pr: 3714, head: 'a'.repeat(40) } })).toEqual({ acted: true, reason: 'merged' });
  f.watcher.stop(); const restored = exactHandoffFixture(home); restored.watcher.start(); clean.push(() => restored.watcher.stop());
  restored.move();
  expect(await restored.watcher.tick({ handoff: { pr: 3714, head: 'a'.repeat(40) } })).toEqual({ acted: false, reason: 'handoff-not-eligible:head-moved' });
  expect(restored.lookupCount()).toBe(1); expect(restored.attempts).toEqual([]);
  expect((await request(restored.app).get('/green-pr-automerge')).status).toBe(200);
});

// A reserve machine has no source checkout. It gets a merge watcher because it led at server start;
// what it may land is decided by the lead it holds NOW, asked before the round and again before the merge.
describe('a machine without a source checkout that led at server start', () => {
  const LEAD = { leading: true, peers: [{ machineId: 'm_tester', url: 'http://127.0.0.1:1' }] };
  const HANDOFF = { handoff: { pr: 3714, head: 'a'.repeat(40) } };
  async function build() {
    const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lead-lost-')));
    const safeMerge = path.join(home, 'safe-merge.mjs');
    fs.writeFileSync(safeMerge, '// stand-in\n');
    expect(fs.existsSync(path.join(home, '.git'))).toBe(false);
    expect(isAnalyzableGreenPrRepo(home, safeMerge, { ...LEAD, leading: false })).toBe(false); // the helper gets no watcher
    expect(isAnalyzableGreenPrRepo(home, safeMerge, LEAD)).toBe(true);
    const lead = { holds: () => true };
    const f = exactHandoffFixture(home, { holds: () => lead.holds() });
    clean.push(() => { f.watcher.stop(); SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'lead-lost' }); });
    // The first round of a new lead only observes; from the second on it lands.
    expect((await request(f.app).post('/green-pr-automerge/tick')).body.reason).toBe('warm-up');
    f.calls.length = 0;
    return { f, lead };
  }

  it('lands a finished change while it holds the lead', async () => {
    const { f } = await build();
    expect(await f.watcher.tick(HANDOFF)).toEqual({ acted: true, reason: 'merged' });
    expect(f.attempts).toHaveLength(1);
  });

  it('lands nothing once the lead is lost, neither handed over nor in its own round', async () => {
    const { f, lead } = await build();
    lead.holds = () => false;
    expect(await f.watcher.tick(HANDOFF)).toEqual({ acted: false, reason: 'not-lease-holder' });
    expect((await request(f.app).post('/green-pr-automerge/tick')).body).toMatchObject({ acted: false, reason: 'not-lease-holder' });
    expect(f.attempts).toEqual([]);
    expect(f.calls).toEqual([]); // not even a read on GitHub
  });

  it('lands nothing when the lead is lost between the start of the round and the merge', async () => {
    const { f, lead } = await build();
    let asked = 0;
    lead.holds = () => ++asked === 1;
    expect((await f.watcher.tick(HANDOFF)).acted).toBe(false);
    expect(asked).toBeGreaterThan(1);
    expect(f.attempts).toEqual([]);
  });
});
