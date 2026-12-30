/** TelegramAdapter.readForStandingRule: one read through the whole log, and an honest answer about what it can prove. */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('readForStandingRule', () => {
  let dir: string; let adapter: TelegramAdapter;
  afterEach(async () => { await adapter?.stop(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'standing-rule-log test cleanup' }); });
  const row = (topicId: number, messageId: number, fromUser = false) => JSON.stringify({ messageId, topicId, text: `row ${messageId}`, timestamp: '2026-01-02T00:00:00.000Z', fromUser, sessionName: null });
  function read(lines: string[] | null) {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-standing-rule-'));
    adapter = new TelegramAdapter({ token: 't', chatId: '-100123', pollIntervalMs: 100 }, dir);
    const log = (adapter as unknown as { messageLogPath: string }).messageLogPath;
    fs.mkdirSync(path.dirname(log), { recursive: true });
    if (lines) fs.writeFileSync(log, lines.join('\n') + '\n');
    return adapter.readForStandingRule(50, { topicId: 5, messageId: 7 });
  }

  it('finds the message, counts the rows, and an older row before the first one proves the start is there', async () => {
    const r = await read([row(5, 7, true), row(50, 51), row(6, 52, true), row(50, 53)]);
    expect(r).toMatchObject({ instruction: { messageId: 7, topicId: 5 }, rows: 2, others: 0, reachesBack: true });
  });

  it('counts a row that is not the agent\'s own', async () => {
    expect(await read([row(5, 7, true), row(50, 51), row(50, 52, true)])).toMatchObject({ rows: 2, others: 1 });
  });

  it('tells whether the agent itself wrote after the last person: a notice of the server is no answer', async () => {
    const by = (messageId: number, over: object) => JSON.stringify({ ...JSON.parse(row(50, messageId)), ...over });
    const asked = [row(5, 7, true), by(51, { provenance: 'agent' }), row(50, 52, true), by(53, { provenance: 'automation', sessionName: 's' }), by(54, {})];
    expect(await read(asked)).toMatchObject({ people: [{ messageId: 52 }], answered: false });
    await adapter.stop(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'standing-rule-log test cleanup' });
    expect(await read([...asked, by(55, { sessionName: 's' })])).toMatchObject({ answered: true });
  });

  it('a trimmed start is not complete, also when an older row was added later', async () => {
    expect(await read([row(50, 60), row(5, 7, true)])).toMatchObject({ rows: 1, reachesBack: false });
  });

  it('a conversation without a row is complete only when the log begins before it', async () => {
    expect(await read([row(5, 7, true), row(6, 60)])).toMatchObject({ rows: 0, others: 0, reachesBack: true });
    await adapter.stop(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'standing-rule-log test cleanup' });
    expect(await read([row(6, 60), row(5, 7, true)])).toMatchObject({ rows: 0, reachesBack: false });
  });

  it('the number in another conversation is not the message', async () => {
    expect((await read([row(6, 7, true), row(50, 51)])).instruction).toBeNull();
  });

  it('an unreadable row that contains the conversation\'s number is an error and never an answer', async () => {
    await expect(read([row(5, 7, true), '{"topicId":50,"mess'])).rejects.toThrow('unreadable');
  });

  it('an unreadable row without that number is passed over', async () => {
    expect(await read([row(5, 7, true), '{"topicId":6,"mess', row(50, 51)])).toMatchObject({ rows: 1, reachesBack: true });
  });

  it('no log at all is an error', async () => {
    await expect(read(null)).rejects.toThrow();
  });
});
