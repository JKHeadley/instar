/**
 * CMT-2662: trust-journey owner notices reach the paired Instar app as well as Telegram, once per
 * channel, and a failure on one channel never stops the other or reaches the runtime.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createOwnerNoticeFanout, ownerNoticeId, buildTrustOwnerNotify, createTrustNoticePush } from '../../src/core/trustJourney/ownerNotices.js';
import { LocalAttentionItems } from '../../src/core/LocalAttentionItems.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const NOTICE = 'Your approval was not applied in time, so it is cancelled. On this machine, no card started from it. Agent cards ask again; I can send you a fresh card.';

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tj-notice-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/trust-journey-owner-notices.test.ts' }); });

/** The app leg as the server wires it without Telegram: a local attention row, then one push. */
function appLeg(items: LocalAttentionItems, push: (id: string) => void) {
  return ({ id, text }: { id: string; text: string }) => {
    if (!items.raise({ id, title: 'Trust settings notice', summary: text, description: text, category: 'trust', priority: 'NORMAL', source: 'agent', sourceContext: 'trust-journey' })) return false;
    push(id);
    return true;
  };
}

describe('trust-journey owner notices (CMT-2662)', () => {
  it('no channel at all keeps notifyOwner undefined', () => {
    expect(createOwnerNoticeFanout({})).toBeUndefined();
  });

  it('an app-only owner receives the notice: one attention row with the text, one push', async () => {
    const items = new LocalAttentionItems(dir);
    const push = vi.fn();
    const notify = createOwnerNoticeFanout({ app: appLeg(items, push) })!;
    await notify(NOTICE);
    const rows = items.list();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: ownerNoticeId(NOTICE), summary: NOTICE, status: 'OPEN', category: 'trust' });
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith(ownerNoticeId(NOTICE));
  });

  it('the same notice raised again refreshes its one row instead of adding another', async () => {
    const items = new LocalAttentionItems(dir);
    const notify = createOwnerNoticeFanout({ app: appLeg(items, () => {}) })!;
    await notify(NOTICE);
    await notify(NOTICE);
    expect(items.list()).toHaveLength(1);
    expect(items.list()[0]!.raisedCount).toBe(2);
  });

  it('Telegram and app both receive the notice exactly once each, Telegram with the exact text', async () => {
    const telegram = vi.fn(async () => ({ messageId: 7 }));
    const app = vi.fn(() => true);
    const log = vi.fn();
    await createOwnerNoticeFanout({ telegram, app, log })!(NOTICE);
    expect(telegram).toHaveBeenCalledTimes(1);
    expect(telegram).toHaveBeenCalledWith(NOTICE);
    expect(app).toHaveBeenCalledTimes(1);
    expect(app).toHaveBeenCalledWith({ id: ownerNoticeId(NOTICE), text: NOTICE });
    expect(log).not.toHaveBeenCalled();
  });

  it('a Telegram failure still delivers to the app, never rejects, and is logged', async () => {
    const items = new LocalAttentionItems(dir);
    const log = vi.fn();
    const notify = createOwnerNoticeFanout({ telegram: async () => { throw new Error('telegram down'); }, app: appLeg(items, () => {}), log })!;
    await expect(notify(NOTICE)).resolves.toBeUndefined();
    expect(items.list()).toHaveLength(1);
    expect(log).toHaveBeenCalledWith('trust-owner-notice-not-delivered', { channel: 'telegram', reason: 'telegram down' });
  });

  it('a Telegram send that did not go out (null) is logged, and the app still gets it', async () => {
    const app = vi.fn(() => true);
    const log = vi.fn();
    await createOwnerNoticeFanout({ telegram: async () => null, app, log })!(NOTICE);
    expect(app).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('trust-owner-notice-not-delivered', { channel: 'telegram' });
  });

  it('an app failure still delivers to Telegram, never rejects, and is logged', async () => {
    const telegram = vi.fn(async () => ({ messageId: 1 }));
    const log = vi.fn();
    const notify = createOwnerNoticeFanout({ telegram, app: () => { throw new Error('disk full'); }, log })!;
    await expect(notify(NOTICE)).resolves.toBeUndefined();
    expect(telegram).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('trust-owner-notice-not-delivered', { channel: 'app', reason: 'disk full' });
  });

  it('an app row that could not be stored is logged as not delivered', async () => {
    const log = vi.fn();
    await createOwnerNoticeFanout({ app: () => false, log })!(NOTICE);
    expect(log).toHaveBeenCalledWith('trust-owner-notice-not-delivered', { channel: 'app' });
  });

  // CMT-2923: the builder server.ts itself calls (no copied wiring).
  it('buildTrustOwnerNotify: app-only builds the local row + one push; app off and no Telegram means no notifyOwner', async () => {
    expect(buildTrustOwnerNotify({ telegram: null, appEnabled: false, stateDir: dir, push: () => {} })).toBeUndefined();
    const push = vi.fn();
    await buildTrustOwnerNotify({ telegram: null, appEnabled: true, stateDir: dir, push })!(NOTICE);
    expect(new LocalAttentionItems(dir).list()).toMatchObject([{ id: ownerNoticeId(NOTICE), category: 'trust', sourceContext: 'trust-journey' }]);
    expect(push).toHaveBeenCalledWith(ownerNoticeId(NOTICE));
  });

  it('buildTrustOwnerNotify with Telegram: DM with the exact text, the row upserted record-only, never the local list', async () => {
    const sendOwnerApproval = vi.fn(async () => ({ messageId: 3 }));
    const upsertAttentionItem = vi.fn(async () => ({}));
    const push = vi.fn();
    await buildTrustOwnerNotify({ telegram: { sendOwnerApproval, upsertAttentionItem }, appEnabled: true, stateDir: dir, push })!(NOTICE);
    expect(sendOwnerApproval).toHaveBeenCalledWith(NOTICE);
    expect(upsertAttentionItem).toHaveBeenCalledWith(expect.objectContaining({ id: ownerNoticeId(NOTICE), category: 'trust' }), { recordOnly: true });
    expect(new LocalAttentionItems(dir).list()).toHaveLength(0);
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('createTrustNoticePush: a push asked before bind waits and goes out once at bind; after bind it goes straight out', () => {
    const port = createTrustNoticePush();
    port.push('a'); port.push('a');
    const onHubPost = vi.fn();
    port.bind({ push: { onHubPost } });
    expect(onHubPost).toHaveBeenCalledTimes(1);
    expect(onHubPost.mock.calls[0]![0]).toMatchObject({ kind: 'item', itemId: 'a', priority: 'NORMAL' });
    port.push('b');
    expect(onHubPost).toHaveBeenCalledTimes(2);
    port.bind(null); port.push('c'); // pairing off: nothing to push through, never throws
    expect(onHubPost).toHaveBeenCalledTimes(2);
  });
});
