/**
 * Disk notices reach a person (docs/specs/no-data-loss-on-machine-death.md §6.2, D13).
 * On 2026-11-19 the Studio's disk warnings were held quiet by default and counted as delivered.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NotificationSelectivityGate, categoryPushes, ownerQuietedCategory, DEFAULT_PUSH_CATEGORIES, type SelectivityConfig } from '../../src/messaging/NotificationSelectivityGate.js';
import { categoryForProducer } from '../../src/messaging/notificationCategories.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const cleanup: Array<() => Promise<void>> = [];
afterEach(async () => { for (const c of cleanup.splice(0)) await c(); });

function setup(config: SelectivityConfig) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'disk-push-'));
  const gate = new NotificationSelectivityGate(root, 'test-machine', () => config);
  const summaries: string[] = [];
  gate.onSummary = async (text) => { summaries.push(text); };
  cleanup.push(async () => { await gate.close(); SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/notification-disk-push-default.test.ts' }); });
  return { gate, summaries, root };
}
const disk = { origin: 'automated' as const, category: 'disk-steward' as const, sourceContext: 'src/monitoring/DiskStewardPoster.ts' };

describe('interrupted work reaches its own conversation', () => {
  const cut = { origin: 'automated' as const, category: 'interrupted-work' as const, sourceContext: 'src/commands/server.ts#reap-notifier' };
  it('is delivered with no owner choice, and never moved to another conversation', () => {
    const { gate } = setup({ enabled: true, dryRun: false });
    gate.pushDestination = () => ({ chatId: '-1001', topicId: 5 });
    expect(gate.decide(42, cut).decision).toBe('deliver-push');
    expect(gate.destination(cut, 42)).toBeNull();
    expect(gate.destination(disk, 42)).toEqual({ chatId: '-1001', topicId: 5 });
  });
  it.each(['interrupted-work', 'reap-notice'] as const)('an owner who switched off %s keeps it off', (category) => {
    const { gate } = setup({ enabled: true, dryRun: false, push: { categories: { [category]: false } } });
    expect(gate.decide(42, cut)).toMatchObject({ decision: 'record', reason: 'quiet-default' });
  });
  it('the message that an autonomous run stopped is heard, and an owner who switched it off keeps it off', () => {
    const stopped = { origin: 'automated' as const, category: categoryForProducer('autonomous-heartbeat'), sourceContext: 'autonomous-heartbeat' };
    expect(setup({ enabled: true, dryRun: false }).gate.decide(42, stopped).decision).toBe('deliver-push');
    expect(setup({ enabled: true, dryRun: false, push: { categories: { 'interrupted-work': false } } }).gate.decide(42, stopped).decision).toBe('record');
  });
  it('the other notices about sessions stay quiet', () => {
    const { gate } = setup({ enabled: true, dryRun: false });
    expect(gate.decide(42, { ...cut, category: 'reap-notice' })).toMatchObject({ decision: 'record', reason: 'quiet-default' });
  });
});

describe('disk notices push by default', () => {
  it('only disk space and interrupted work are default-push', () => {
    expect([...DEFAULT_PUSH_CATEGORIES]).toEqual(['disk-steward', 'interrupted-work']);
    expect(categoryPushes({}, 'disk-steward')).toBe(true);
    expect(categoryPushes({}, 'job-status')).toBe(false);
  });

  it('a disk post with no owner choice is pushed, not held quiet', () => {
    const { gate } = setup({ enabled: true, dryRun: false });
    const d = gate.decide(7, disk);
    expect(d.decision).toBe('deliver-push');
    expect(gate.categoryPushEnabled('disk-steward')).toBe(true);
    expect(gate.holdsCategory('disk-steward')).toBe(false);
  });

  it('an explicit owner choice to quiet disk notices still stands, and is visible as that choice', () => {
    const cfg: SelectivityConfig = { enabled: true, dryRun: false, push: { categories: { 'disk-steward': false } } };
    const { gate } = setup(cfg);
    expect(gate.decide(7, disk)).toMatchObject({ decision: 'record', reason: 'quiet-default' });
    expect(ownerQuietedCategory(cfg, 'disk-steward')).toBe(true);
    expect(gate.ownerQuieted('disk-steward')).toBe(true);
    expect(ownerQuietedCategory({ enabled: true }, 'disk-steward')).toBe(false);
  });

  it('other routine categories stay quiet by default (the boundary)', () => {
    const { gate } = setup({ enabled: true, dryRun: false });
    expect(gate.decide(7, { origin: 'automated', category: 'job-status', sourceContext: 'x' }).decision).toBe('record');
  });

  it('links the disk warning to the Notifications feed when available', async () => {
    const { gate, summaries } = setup({ enabled: true, dryRun: false, push: { categories: { 'disk-steward': false } } });
    gate.dashboardLink = () => 'https://example.invalid/notifications';
    await gate.route(7, 'A disk warning.', disk);
    await gate.tickDigest();
    expect(summaries).toEqual(['There was a disk space warning today. These notices are switched off, so please look in your Notifications feed. https://example.invalid/notifications']);
  });

  it('the daily summary runs, digest off, on a day a disk post was held quiet', async () => {
    const { gate, summaries } = setup({ enabled: true, dryRun: false, push: { categories: { 'disk-steward': false } } });
    await gate.route(7, 'Mac Studio: 40 GiB free of 926 GiB (4%).', disk);
    await gate.tickDigest();
    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toBe('There was a disk space warning today. These notices are switched off, so please look in your Notifications feed.');
    expect(summaries[0]).not.toMatch(/quiet notices|job-status|number/i);
  });

  it('digest off with disk and other quiet notices sends only the fixed disk sentence', async () => {
    const { gate, summaries } = setup({ enabled: true, dryRun: false, push: { categories: { 'disk-steward': false } } });
    await gate.route(7, 'A quiet job.', { origin: 'automated', category: 'job-status', sourceContext: 'x' });
    await gate.route(7, 'Mac Studio disk warning.', disk);
    await gate.tickDigest();
    expect(summaries).toEqual(['There was a disk space warning today. These notices are switched off, so please look in your Notifications feed.']);
  });

  it('the note stays once a day across a restart', async () => {
    const config: SelectivityConfig = { enabled: true, dryRun: false, push: { categories: { 'disk-steward': false } } };
    const { gate, summaries, root } = setup(config);
    await gate.route(7, 'Mac Studio disk warning.', disk);
    await gate.tickDigest();
    expect(summaries).toHaveLength(1);
    await gate.close();
    const restarted = new NotificationSelectivityGate(root, 'test-machine', () => config);
    restarted.onSummary = async (text) => { summaries.push(text); };
    try {
      await restarted.route(7, 'Mac Studio disk warning again.', disk);
      await restarted.tickDigest();
      expect(summaries).toHaveLength(1);
    } finally { await restarted.close(); }
  });

  it('disk notices switched on: neither delivered ones nor one held by the short-term limit bring the note', async () => {
    const { gate, summaries } = setup({ enabled: true, dryRun: false });
    for (let i = 0; i < 4; i++) await gate.route(7, `Mac Studio disk warning ${i}.`, disk);
    expect(gate.store.summarySince(0)['disk-steward']).toBe(4); // the store counts delivered notices as well; the fourth was held
    await gate.tickDigest();
    expect(summaries).toEqual([]);
  });

  it('with the digest off and no quiet disk post, no summary is sent', async () => {
    const { gate, summaries } = setup({ enabled: true, dryRun: false });
    await gate.route(7, 'A routine job finished.', { origin: 'automated', category: 'job-status', sourceContext: 'x' });
    await gate.tickDigest();
    expect(summaries).toEqual([]);
  });
});
