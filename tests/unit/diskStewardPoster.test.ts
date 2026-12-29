/** Disk Steward post text and envelopes (spec docs/specs/disk-steward.md §3.5). */
import { describe, it, expect } from 'vitest';
import { renderPost, cleanName, makeDiskStewardSender, OWNER_QUIET_LINE } from '../../src/monitoring/DiskStewardPoster.js';
import { notificationContext, QuietRecordedError } from '../../src/messaging/NotificationSelectivityGate.js';
import type { DuePost } from '../../src/monitoring/DiskSteward.js';

const GiB = 1024 ** 3;
const NOW = 1_800_000_000_000;
const base: DuePost = {
  postId: 'p', machineId: 'm_studio', machineName: 'Mac Studio', kind: 'alert', level: 'warn', critical: false,
  episodeStart: NOW, stage: 0, createdAt: NOW, free: 82 * GiB, total: 926 * GiB, change24h: -14 * GiB, daysToFloor: 2.6,
  cleared: [{ category: 'npm-cache', bytes: 9 * GiB }], cacheReclaimableBytes: 4 * GiB,
  worktrees: { reclaimable: 1, reclaimableBytes: 0.4 * GiB, kept: { 'in-use': 171, 'uncommitted-changes': 120 } },
  reaperArmed: false, biggest: [{ name: '.instar/lanes', bytes: 151 * GiB }, { name: '.worktrees-deps', bytes: 92 * GiB }], sizesAt: NOW - 2 * 3_600_000,
  pruneEnabled: true, cleanupNotHelping: false, failures: 0, nextAttemptAt: NOW,
};

describe('renderPost', () => {
  it('keeps cleanup details out of the decimal GB warning even when clearing is off', () => {
    const start = 'Mac Studio is getting low on space: 88 GB of 994 GB are free (9%). ';
    expect(renderPost({ ...base, critical: true })).toBe(start + "I'm already clearing what is safe to remove.");
    expect(renderPost({ ...base, cleanupNotHelping: true })).toBe(start + "Clearing alone isn't enough. I'm keeping at it, and I'll tell you when it has enough space again.");
    expect(renderPost({ ...base, pruneEnabled: false, cleanupNotHelping: true })).toBe(start + "Automatic clearing is off there, so I'm watching it and will tell you if it gets full or has enough space again.");
  });
  it('drops machine-supplied names it cannot trust', () => {
    expect(cleanName('a/b-c_d.e')).toBe('a/b-c_d.e');
    expect(cleanName('[click](http://x)')).toBeNull();
    expect(cleanName('../../etc')).toBeNull();
    expect(cleanName('x'.repeat(61))).toBeNull();
  });
  it('does not announce a shortage for a manual check on a healthy disk', () => {
    expect(renderPost({ ...base, kind: 'manual', free: 180 * GiB, cleared: [] })).toBe('Mac Studio has 193 GB free of 994 GB.');
  });
  it('a clearing somebody asked for says what it freed', () => {
    const cleared = [{ category: 'npm-cache', bytes: 8e9 }, { category: 'derived-data', bytes: 1e9 }] as DuePost['cleared'];
    expect(renderPost({ ...base, kind: 'manual', free: 180 * GiB, cleared })).toBe('Mac Studio has 193 GB free of 994 GB. The last clearing freed 9.0 GB.');
  });
  it('a recovery is one short line', () => {
    expect(renderPost({ ...base, kind: 'recovery', free: 180 * GiB })).toBe('Mac Studio has enough space again: 193 GB of 994 GB are free.');
  });
  it('reports blocked uploads from measured space even without a critical flag', () => {
    expect(renderPost({ ...base, free: 38 * GiB })).toBe("Mac Studio is almost full: 41 GB of 994 GB are free (4%). New files can't be uploaded there until there is more room. I'm clearing what is safe to remove.");
  });
});

describe('makeDiskStewardSender', () => {
  it('links to the reporting computer and still sends while its dashboard is unavailable', async () => {
    const sent: string[] = [];
    let up = false;
    const send = makeDiskStewardSender({
      resolveTopicId: async () => 7, log: () => {},
      sendToTopic: async (_id, text) => { sent.push(text); },
      operatorLinkOrigin: () => up ? { kind: 'public', origin: 'https://console.example.org' } : { kind: 'pending' },
    });
    const post = { ...base, machineId: 'peer&one' };
    expect(await send(post)).toBe('posted');
    expect(sent).toEqual([renderPost(post)]);
    up = true;
    for (const p of [post, { ...post, critical: true, free: GiB }, { ...post, kind: 'recovery' as const }]) {
      expect(await send(p)).toBe('posted');
      expect(sent.at(-1)).toBe(renderPost(p) + '\nhttps://console.example.org/dashboard/console/#/capacity/machines?m=peer%26one');
    }
    expect(sent).toHaveLength(4);
  });

  it('uses the disk-steward category for a warn, and the significant floor envelope when critical', async () => {
    const seen: Array<Record<string, unknown> | undefined> = [];
    const send = makeDiskStewardSender({ resolveTopicId: async () => 140571, sendToTopic: async () => { seen.push(notificationContext.getStore() as never); return {}; }, log: () => {} });
    expect(await send(base)).toBe('posted');
    expect(await send({ ...base, critical: true, stage: 2 })).toBe('posted');
    expect(seen[0]).toMatchObject({ category: 'disk-steward' });
    expect(seen[1]).toMatchObject({ category: 'attention-item', significantClass: 'agent-cannot-operate', sourceContext: `disk-steward:m_studio:${NOW}:2` });
  });
  it('a quiet record is NOT delivered (no-data-loss §6.2); no topic or a thrown send is a failure', async () => {
    const quiet = makeDiskStewardSender({ resolveTopicId: async () => 1, sendToTopic: async () => { throw new QuietRecordedError({ delivered: false, recorded: true, quietId: 'q1' }); }, log: () => {} });
    expect(await quiet(base)).toBe('not-delivered');
    const noTopic = makeDiskStewardSender({ resolveTopicId: async () => null, sendToTopic: async () => ({}), log: () => {} });
    expect(await noTopic(base)).toBe('failed');
    const broken = makeDiskStewardSender({ resolveTopicId: async () => 1, sendToTopic: async () => { throw new Error('down'); }, log: () => {} });
    await expect(broken(base)).rejects.toThrow('down');
  });

  it('the owner\'s explicit quiet choice is shown in the post itself (§6.2)', async () => {
    const sent: string[] = [];
    const quieted = makeDiskStewardSender({ resolveTopicId: async () => 1, sendToTopic: async (_t, text) => { sent.push(text); return {}; }, log: () => {}, ownerQuieted: () => true });
    expect(await quieted(base)).toBe('posted');
    expect(sent[0]).toContain('Disk notices are switched off, so this one waits in your Notifications feed. You can turn them back on there.');
    expect(sent[0]).not.toContain('You chose');
    const normal = makeDiskStewardSender({ resolveTopicId: async () => 1, sendToTopic: async (_t, text) => { sent.push(text); return {}; }, log: () => {} });
    await normal(base);
    expect(sent[1]).not.toContain(OWNER_QUIET_LINE);
  });
});
