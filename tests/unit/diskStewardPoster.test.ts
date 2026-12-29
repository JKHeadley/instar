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
  it('reports automatic cleanup without asking the owner to repeat it', () => {
    const text = renderPost(base, NOW);
    expect(text).toContain('Mac Studio: 82 GiB free of 926 GiB (9%), down 14 GiB in the last day.');
    expect(text).toContain("I'm on it and keep clearing what is safe.");
    expect(text).not.toMatch(/at this rate|danger line/i); // forecasts stay in the record
    expect(text).toContain('I cleared 9.0 GiB just now: npm cache 9.0 GiB.');
    expect(text).not.toContain('clear disk on');
    expect(text).toContain('Finished worktrees: 1 (0.4 GiB) the worktree cleaner can remove; it is off or only in preview on Mac Studio.\n');
    expect(text).not.toMatch(/Biggest folders|\.instar|worktrees-deps/);
  });
  it('says from half a GiB what can be cleared when automatic cleanup is off or in preview, and asks for nothing', () => {
    const post = { ...base, pruneEnabled: false, cleared: [], cacheReclaimableBytes: 0.5 * GiB };
    const text = renderPost(post, NOW);
    expect(text).toContain('0.5 GiB of npm cache and Xcode build files can be cleared; automatic cleanup on Mac Studio is off or only in preview. Ask me here if you want to know more.');
    expect(text).not.toMatch(/reply|clear disk on|if you ask/i);
    const below = renderPost({ ...post, cacheReclaimableBytes: 0.5 * GiB - 1 }, NOW);
    expect(below).not.toContain('can be cleared');
    expect(below).not.toContain('from this conversation');
    expect(below).toContain('Nothing here is safe for me to clear automatically.');
  });
  it('says that cleaning is not enough, never that it is paused', () => {
    const text = renderPost({ ...base, cleanupNotHelping: true }, NOW);
    expect(text).toContain('Automatic cleanup is not freeing enough; space has to come from elsewhere.');
    expect(text).not.toContain('paused');
    expect(renderPost(base, NOW)).not.toContain('not freeing enough');
  });
  it('drops machine-supplied names it cannot trust', () => {
    expect(cleanName('a/b-c_d.e')).toBe('a/b-c_d.e');
    expect(cleanName('[click](http://x)')).toBeNull();
    expect(cleanName('../../etc')).toBeNull();
    expect(cleanName('x'.repeat(61))).toBeNull();
  });
  it('names only a cleanup that went silent, and nothing when all is well', () => {
    const whole = (cleanups: unknown) => ({ ...base, wholeDisk: { at: NOW, partial: false, usedBytes: 800 * GiB, measuredBytes: 700 * GiB, notOpenedBytes: 100 * GiB, owners: [], cleanups } } as unknown as DuePost);
    const text = renderPost(whole([
      { agent: 'example-a', cleaner: 'caches', state: 'stopped', at: 1 }, { agent: 'example-b', state: 'alive', at: NOW },
      { agent: 'example-c', state: 'off' }, { agent: 'example-d', state: 'never-seen' }, { agent: 'evil\nline', state: 'stopped' },
    ]), NOW);
    expect(text).toContain('No automatic cleanup for over two days: caches of agent example-a.');
    expect(text).not.toMatch(/example-[bcd]|evil/);
    for (const quiet of [[{ agent: 'example-b', state: 'alive' }, { agent: 'example-c', state: 'off' }], [], undefined, 'broken']) {
      expect(renderPost(whole(quiet), NOW)).not.toContain('No automatic cleanup');
    }
  });
  it('a recovery is one short line', () => {
    expect(renderPost({ ...base, kind: 'recovery', free: 200 * GiB }, NOW)).toBe("Mac Studio: enough space again for a day, 200 GiB free of 926 GiB (22%). I'm keeping an eye on the space.");
  });
  it('says that uploads are refused only while that is true, whatever an older machine marks as critical', () => {
    const roomy = renderPost({ ...base, critical: true, daysToFloor: 0.4, free: 120 * GiB, total: 460 * GiB }, NOW);
    expect(roomy).toContain('120 GiB free of 460 GiB (26%)');
    expect(roomy).not.toMatch(/refused|5%/);
    expect(renderPost({ ...base, critical: true, free: 40 * GiB }, NOW)).toContain('That is below the 5% where uploads are refused.');
  });
  it('says since when, and claims no cleaning where it is off', () => {
    expect(renderPost({ ...base, lowSince: NOW - 5 * 3_600_000 }, NOW)).toContain('This began 5 h ago.');
    expect(renderPost({ ...base, lowSince: NOW - 72 * 3_600_000 }, NOW)).toContain('This began 3 days ago.');
    expect(renderPost(base, NOW)).not.toContain('This began');
    expect(renderPost({ ...base, pruneEnabled: false }, NOW)).not.toContain("I'm on it");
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
