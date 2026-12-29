/**
 * The conversations in a backup and back (src/core/conversationsBackup.ts): real snapshots and the real store, in
 * made-up homes with made-up messages.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackupManager } from '../../src/core/BackupManager.js';
import { whileNobodyWrites } from '../../src/core/conversationsBackup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TopicMemory } from '../../src/memory/TopicMemory.js';

let base: string; const open: TopicMemory[] = [];
beforeEach(() => { base = fs.mkdtempSync(path.join(os.tmpdir(), 'conversations-backup-')); });
afterEach(() => { for (const m of open.splice(0)) m.close(); SafeFsExecutor.safeRmSync(base, { recursive: true, force: true, operation: 'tests/unit/conversations-backup.test.ts' }); });

/** An agent's folder without any setting for the conversation layers. */
const home = (name: string) => { const dir = path.join(base, name); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'config.json'), '{}'); return dir; };
const memory = async (dir: string) => { const m = new TopicMemory(dir); await m.open(); open.push(m); return m; };
const say = (m: TopicMemory, messageId: number, text: string, topicId = 7) => m.insertMessage({ messageId, topicId, text, fromUser: messageId % 2 === 0, timestamp: new Date(1_798_000_000_000 + messageId * 60_000).toISOString(), sessionName: null });
const bring = (from: string, id: string, to: string) => { fs.cpSync(path.join(from, 'backups', id), path.join(to, 'backups', id), { recursive: true }); return new BackupManager(to).restoreSnapshot(id); };
const said = (m: TopicMemory, topicId = 7) => m.getRecentMessages(topicId, 50).map((x) => x.messageId);

describe('the conversations in a backup', () => {
  it('an empty home gets every message and the search back, and no log beside them', async () => {
    const from = home('from'); const m = await memory(from); for (let i = 1; i <= 5; i++) say(m, i, `the green pear ${i}`);
    const { id, files } = new BackupManager(from).createSnapshot('manual');
    expect(files.filter((f) => f.startsWith('topic-memory')).sort()).toEqual(['topic-memory.db', 'topic-memory.db-wal']);
    const to = home('to'); expect(bring(from, id, to)).toEqual({});
    expect(fs.readdirSync(to).filter((f) => f.startsWith('topic-memory'))).toEqual(['topic-memory.db']);
    const back = await memory(to); expect(said(back)).toEqual([1, 2, 3, 4, 5]); expect(back.search('pear', { topicId: 7 })).toHaveLength(5);
  });

  it('a home that has talked since keeps its newer messages, after the old ones', async () => {
    const from = home('from'); const m = await memory(from); say(m, 1, 'the green pear'); say(m, 2, 'the blue plum');
    const { id } = new BackupManager(from).createSnapshot('manual');
    const to = home('to'); const since = await memory(to); say(since, 90, 'bring the pears back'); say(since, 91, 'another talk', 8);
    bring(from, id, to); since.close();
    const back = await memory(to); expect(said(back)).toEqual([1, 2, 90]); expect(said(back, 8)).toEqual([91]);
    expect(back.lastMessageIdByRow(7)).toBe(90); expect(back.search('pear', { topicId: 7 })).toHaveLength(2);
  });

  it('a fresh home does not take the name and the long summary of a conversation away', async () => {
    const from = home('from'); const m = await memory(from); for (let i = 1; i <= 5; i++) say(m, i, `the green pear ${i}`);
    m.setTopicName(7, 'Fruit garden'); m.saveTopicSummary(7, 'five messages about pears', 5, 5);
    fs.writeFileSync(path.join(from, 'topic-memory.db.old'), 'a copy somebody left there');
    const { id, files } = new BackupManager(from).createSnapshot('manual'); expect(files).not.toContain('topic-memory.db.old');
    const to = home('to'); const since = await memory(to); say(since, 90, 'hello again'); since.saveTopicSummary(7, 'a greeting', 1, 90);
    say(since, 91, 'another talk', 8); since.setTopicName(8, 'New talk'); since.saveTopicSummary(8, 'only here', 1, 91); since.close();
    bring(from, id, to); const back = await memory(to);
    expect(back.listTopics().map((t) => [t.topicId, t.topicName, t.messageCount]).sort()).toEqual([[7, 'Fruit garden', 6], [8, 'New talk', 1]]);
    expect([7, 8].map((t) => back.getTopicSummary(t)?.summary)).toEqual(['five messages about pears', 'only here']);
    // The other way round: the home knows more than an old snapshot, and its own words stay.
    back.setTopicName(7, 'Orchard'); back.saveTopicSummary(7, 'six messages', 6, 90); back.close();
    new BackupManager(to).restoreSnapshot(id); const again = await memory(to);
    expect([again.listTopics().find((t) => t.topicId === 7)?.topicName, again.getTopicSummary(7)?.summary]).toEqual(['Orchard', 'six messages']);
  });

  it('the way the server backs up, with its staged files, brings the messages that are only in the log', async () => {
    const from = home('from'); const m = await memory(from); say(m, 1, 'the green pear'); say(m, 2, 'the blue plum');
    const manager = new BackupManager(from); const staged = manager.stageSqliteFiles(); say(m, 3, 'after that moment');
    const { id } = manager.createSnapshot('manual', { stagedSources: staged.sources }); manager.removeStaging(staged.dir);
    const to = home('to'); expect(bring(from, id, to)).toEqual({}); expect(said(await memory(to))).toEqual([1, 2]);
  });

  it('a damaged database is replaced, and its leftover log is not played into the restored one', async () => {
    const from = home('from'); const m = await memory(from); say(m, 1, 'the green pear'); const { id } = new BackupManager(from).createSnapshot('manual');
    const to = home('to'); fs.writeFileSync(path.join(to, 'topic-memory.db'), 'broken'.repeat(2000)); fs.writeFileSync(path.join(to, 'topic-memory.db-wal'), 'an old log');
    bring(from, id, to); expect(said(await memory(to))).toEqual([1]);
  });

  it('a snapshot whose conversations cannot be read leaves the ones here alone and says so', async () => {
    const from = home('from'); const m = await memory(from); say(m, 1, 'the green pear'); const { id } = new BackupManager(from).createSnapshot('manual');
    for (const f of ['topic-memory.db', 'topic-memory.db-wal']) fs.writeFileSync(path.join(from, 'backups', id, f), 'x'.repeat(9000));
    const to = home('to'); const here = await memory(to); say(here, 5, 'stay');
    expect(bring(from, id, to)).toMatchObject({ notRestored: ['topic-memory.db'], warning: expect.stringContaining('left as they are') }); expect(said(here)).toEqual([5]);
  });

  it('nobody can write between the copy of the database and the copy of its log', async () => {
    const dir = home('busy'); const m = await memory(dir); say(m, 1, 'the green pear');
    const file = path.join(dir, 'topic-memory.db'); const other = new Database(file, { timeout: 0 });
    const write = () => other.exec("INSERT INTO messages (message_id, topic_id, text, timestamp) VALUES (2, 7, 'between', '2026-01-01')");
    try { whileNobodyWrites(file, () => expect(write).toThrow(/locked/)); write(); } finally { other.close(); }
    expect(said(m)).toHaveLength(2);
  });
});
