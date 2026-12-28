import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ListenerSessionManager } from '../../src/threadline/ListenerSessionManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createOutboxRedeliver } from '../../src/monitoring/A2ARedeliverySentinel.js';

let dir: string, manager: ListenerSessionManager;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exact-outbox-')); manager = new ListenerSessionManager(dir, 'fictional-key'); });
afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'exact-outbox-test-cleanup' }));
const base = { from: 'sender', senderName: 'Sender', to: 'a'.repeat(32), recipientName: 'Peer', threadId: 'work', text: 'fictional answer', messageId: 'answer' };

describe('canonical exact reference versus local completion', () => {
  it('projects a new signed explicit reference for retry', () => {
    manager.appendCanonicalOutboxEntry({ ...base, inReplyTo: 'question', outcome: 'unconfirmed' });
    expect(manager.readCanonicalOutboxEntry('answer')?.inReplyTo).toBe('question');
    expect(manager.hasCanonicalReplyFor('work', 'question')).toBe(true);
  });
  it('retains the signed explicit list across an outbox restart and resend', () => {
    manager.appendCanonicalOutboxEntry({ ...base, inReplyTo: 'question', inReplyToIds: ['question', 'other-question'], outcome: 'unconfirmed' });
    manager = new ListenerSessionManager(dir, 'fictional-key');
    expect(manager.readCanonicalOutboxEntry('answer')).toMatchObject({ inReplyTo: 'question', inReplyToIds: ['question', 'other-question'] });
    expect(manager.hasCanonicalReplyFor('work', 'other-question')).toBe(true);
    expect(manager.hasCanonicalReplyFor('work', 'unnamed')).toBe(false);
    manager.appendCanonicalOutboxEntry({ ...base, messageId: 'refused', inReplyTo: 'question',
      inReplyToIds: ['question', 'unnamed'], outcome: 'relay-rejected' });
    expect(manager.hasCanonicalReplyFor('work', 'unnamed')).toBe(false);
    expect(manager.hasCanonicalReplyFor('other-work', 'other-question')).toBe(false);
    const wires: unknown[][] = [];
    const resend = createOutboxRedeliver({
      readOutboxEntry: id => manager.readCanonicalOutboxEntry(id),
      sendAuto: (...args) => { wires.push(args); return 'copy'; },
      recordRedelivery: () => {},
    });
    expect(resend({ messageId: 'answer', peerFp: base.to, threadId: 'work' } as never)).toBe(true);
    expect(wires[0]).toEqual([base.to, base.text, 'work', undefined, true, 'question', ['question', 'other-question']]);
  });
  it.each(['local-accepted', 'queued', 'unconfirmed'])('keeps inferred completion across restart without exact retry metadata (%s)', outcome => {
    manager.appendCanonicalOutboxEntry({ ...base, authorizationReplyTo: 'question', outcome });
    manager = new ListenerSessionManager(dir, 'fictional-key');
    expect(manager.hasCanonicalReplyFor('work', 'question')).toBe(true);
    expect(manager.readCanonicalOutboxEntry('answer')?.inReplyTo).toBeUndefined();
    expect(manager.hasCanonicalReplyFor('other-work', 'question')).toBe(false);
  });
  it('a rejected inferred answer remains recoverable', () => {
    manager.appendCanonicalOutboxEntry({ ...base, authorizationReplyTo: 'question', outcome: 'relay-rejected' });
    expect(manager.hasCanonicalReplyFor('work', 'question')).toBe(false);
  });
  it('retains legacy recovery but never promotes a legacy mixed reference on retry', () => {
    const row = manager.appendCanonicalOutboxEntry({ ...base, inReplyTo: 'question', outcome: 'unconfirmed' });
    const legacy = { ...row } as Record<string, unknown>;
    delete legacy.hmac; delete legacy.replyReferenceExplicit;
    legacy.hmac = (manager as unknown as { computeHMAC(data: unknown): string }).computeHMAC(legacy);
    fs.writeFileSync(manager.canonicalOutboxPath, JSON.stringify(legacy) + '\n');
    expect(manager.hasCanonicalReplyFor('work', 'question')).toBe(true);
    expect(manager.readCanonicalOutboxEntry('answer')?.inReplyTo).toBeUndefined();
  });
  it('an edited explicit marker is not evidence', () => {
    manager.appendCanonicalOutboxEntry({ ...base, authorizationReplyTo: 'question', outcome: 'unconfirmed' });
    const row = JSON.parse(fs.readFileSync(manager.canonicalOutboxPath, 'utf8'));
    row.replyReferenceExplicit = true; row.inReplyTo = 'other-question';
    fs.writeFileSync(manager.canonicalOutboxPath, JSON.stringify(row) + '\n');
    expect(manager.readCanonicalOutboxEntry('answer')?.inReplyTo).toBeUndefined();
    expect(manager.hasCanonicalReplyFor('work', 'other-question')).toBe(false);
  });
});
