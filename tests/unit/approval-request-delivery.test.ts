import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { deriveEffect } from '../../src/data/effect-kinds.js';
import { AccountPathService, MAX_OPEN_REQUESTS } from '../../src/core/trustJourney/AccountPathService.js';
import { LocalFileTrustSink, TrustJourneyStore } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { approvalPresentation, isActionableApproval, traceApprovalRefusal, REFUSAL_TRACE_MAX_BYTES } from '../../src/core/trustJourney/approvalPresentation.js';
import { acceptanceStatement } from '../../src/core/trustJourney/accountPath.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { bindPrDescriptionTuning } from '../../src/core/trustJourney/prDescriptionTuning.js';
const dirs: string[] = [];
afterEach(() => { vi.restoreAllMocks(); for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/approval-request-delivery.test.ts' }); });
function rig(opts: { noAdapter?: boolean } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'approval-local-')); dirs.push(dir);
  const store = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust.jsonl')));
  let owner = '123';
  const sent: string[] = [];
  const send = vi.fn(async (_to: string, text: string) => { expect(store.openRequests().length).toBeGreaterThan(0); sent.push(text); return { chatId: owner, messageId: String(sent.length) }; });
  const reply = vi.fn(async () => true);
  const svc = new AccountPathService({ store, adapters: opts.noAdapter ? {} : { telegram: { sendDirect: send, replyTo: reply } }, ownerPlatformId: () => owner, installationId: 'test', words: () => ({ act: 'change one thing' }), raisesOf: () => ['raise'], summarize: () => ['One exact change'], apply: async () => ({ ok: true }), cardTtlDays: () => 7 });
  const change = { kind: 'trust-grant' as const, service: 'mail', operation: 'write', level: 'autonomous' };
  const accept = async () => svc.onReceipt({ receiptId: 'r-'+owner, uniqueKey: 'r-'+owner, adapter: 'telegram', senderId: owner, chatId: owner, chatType: 'private', messageId: '80', text: acceptanceStatement({ adapter: 'telegram', accountId: owner, installationId: 'test' }), senderIsBot: false, forwarded: false, receivedAt: new Date().toISOString(), receivedBy: 'local' });
  return { dir, store, svc, change, send, sent, reply, accept, owner: (v: string) => { owner = v; } };
}
describe('local approval evidence', () => {
  it('the observed connector read stays a read under main\'s verb rules (#3700); look-alike mutations stay governed', () => {
    expect(deriveEffect('mcp__codex_apps__github__fetch_pr', { repository: 'public' })?.operation).toBe('read');
    expect(deriveEffect('mcp__codex_apps__github_fetch_pr', {})?.operation).toBe('read');
    for (const name of ['mcp__codex_apps__github__fetch__pr', 'mcp__codex_apps__github__create_pr', 'mcp__codex_apps__github__delete_pr', 'mcp__codex_apps__github__fetch_pr_delete']) expect(deriveEffect(name, {})?.operation).not.toBe('read');
    expect(deriveEffect('mcp__playwright__browser_type', { element: 'Password' })?.operation).toBe('sign-in');
  });
  it('records before accepted-chat delivery and returns a real anchored wait', async () => {
    const r = rig(); await r.accept();
    const ask = await r.svc.proposeForAdmission(r.change);
    expect(ask.status).toBe('sent');
    expect(r.store.openRequests()[0].cardMessageId).toBe('1');
    const wire = approvalPresentation(ask);
    expect(wire.action).toBe('ask'); expect(isActionableApproval(wire.approval)).toBe(true);
    expect(JSON.stringify(wire)).not.toContain(r.store.openRequests()[0].code);
    expect(JSON.stringify(wire)).not.toContain(r.store.openRequests()[0].requestId);
  });
  it('withdrawal during asynchronous device lookup never returns a stale wait', async () => {
    const r = rig(); await r.accept(); await r.svc.proposeForAdmission(r.change);
    const id = r.store.openRequests()[0].requestId;
    let lookups = 0;
    vi.spyOn(r.svc as never, 'approvingDevices' as never).mockImplementation(async () => {
      if (++lookups === 1) await r.store.write('request-status', { requestId: id, status: 'withdrawn' });
      return [];
    });
    expect(approvalPresentation(await r.svc.proposeForAdmission(r.change)).action).toBe('block');
  });
  it('initial persistence failure asks nobody and never reports waiting', async () => {
    const r = rig(); await r.accept(); vi.spyOn(r.store, 'write').mockResolvedValue({ ok: false } as never);
    const ask = await r.svc.proposeForAdmission(r.change); expect(ask.status).toBe('not-recorded'); expect(r.send).not.toHaveBeenCalled(); expect(approvalPresentation(ask).action).toBe('block');
  });
  it('a physical card acknowledgement with failed anchor persistence remains unconfirmed and never resends', async () => {
    const r = rig(); await r.accept();
    const original = r.store.write.bind(r.store);
    vi.spyOn(r.store, 'write').mockImplementation((type, fields, key) => key?.endsWith(':card')
      ? Promise.resolve({ ok: false, recordKey: key }) : original(type, fields, key));
    const first = approvalPresentation(await r.svc.proposeForAdmission(r.change));
    expect(first.action).toBe('block'); expect(first.approval.status).toBe('unconfirmed');
    expect(r.store.openRequests()).toHaveLength(1); expect(r.store.openRequests()[0].cardMessageId).toBe('');
    expect(approvalPresentation(await r.svc.proposeForAdmission(r.change)).action).toBe('block'); expect(r.send).toHaveBeenCalledTimes(1);
  });
  it('a throwing sender and its anchorless duplicate stay unconfirmed without a resend', async () => {
    const r = rig(); await r.accept(); r.send.mockRejectedValue(new Error('network lost'));
    expect(approvalPresentation(await r.svc.proposeForAdmission(r.change)).action).toBe('block');
    expect(approvalPresentation(await r.svc.proposeForAdmission(r.change)).approval.status).toBe('unconfirmed'); expect(r.send).toHaveBeenCalledTimes(1);
  });
  it('an unbound legacy prerequisite marker never makes an undelivered duplicate actionable', async () => {
    const r = rig(); r.send.mockRejectedValue(new Error('lost'));
    await r.svc.propose(r.change); // owner-raised: a tool call alone no longer opens a request here (SEC-229)
    expect(r.store.openRequests()).toHaveLength(1);
    await r.store.write('acceptance-sent', { principal: 'owner', adapter: 'telegram', statementMessageId: 'old' });
    expect(approvalPresentation(await r.svc.proposeForAdmission(r.change)).action).toBe('block');
  });
  it('actual current-owner acceptance replaces a former account record', async () => {
    const r = rig(); await r.accept(); r.owner('456');
    expect(await r.accept()).toBe('acceptance-recorded'); expect(r.store.acceptance('owner', 'telegram')?.accountId).toBe('456');
    expect((await r.svc.proposeForAdmission(r.change)).status).toBe('sent');
  });
  it('failed acceptance persistence does not acknowledge success', async () => {
    const r = rig(); vi.spyOn(r.store, 'write').mockResolvedValue({ ok: false } as never);
    expect(await r.accept()).not.toBe('acceptance-recorded'); expect(r.reply.mock.calls.flat().join(' ')).not.toContain('Recorded.');
  });
  it('missing or withdrawn acceptance cannot make an old card an actionable wait', async () => {
    const r = rig(); await r.accept(); await r.svc.proposeForAdmission(r.change); await r.svc.withdrawAcceptance('owner', 'telegram');
    expect(approvalPresentation(await r.svc.proposeForAdmission(r.change)).action).toBe('block');
  });
  it.each([undefined, {}, { version: 0, status: 'sent', surface: 'direct-chat' }, { version: 1, status: 'sent', surface: 'accepted-device' }, { version: 1, status: 'unconfirmed', surface: 'direct-chat' }])('unsupported evidence refuses: %j', (a) => expect(isActionableApproval(a)).toBe(false));
  it('writes actual local refusal evidence and reports storage failure', () => {
    const r = rig(); expect(traceApprovalRefusal(r.dir, { status: 'not-opened', machine: 'test', disposition: 'local' })).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(r.dir, 'logs/approval-refusals.jsonl'), 'utf8')).status).toBe('not-opened');
    const bad = path.join(r.dir, 'file'); fs.writeFileSync(bad, 'x'); expect(traceApprovalRefusal(bad, { status: 'unconfirmed', machine: 'test', disposition: 'local' })).toBe(false);
  });

  it('the refusal trace is bounded: past the limit the file moves to .1 and a new one starts', () => {
    const r = rig(); const file = path.join(r.dir, 'logs/approval-refusals.jsonl');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'x'.repeat(REFUSAL_TRACE_MAX_BYTES));
    expect(traceApprovalRefusal(r.dir, { status: 'not-opened', machine: 'test', disposition: 'local' })).toBe(true);
    expect(fs.statSync(file + '.1').size).toBe(REFUSAL_TRACE_MAX_BYTES);
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).status).toBe('not-opened');
  });
  it('a device request no accepted device can show neither counts toward nor holds an open place (Chief 97f33cbd addition 1)', async () => {
    const r = rig();
    // A paired phone that has not turned approvals on: app delivery is in "setup", so requests go to the device route.
    const phone = { deviceId: 'phone', name: 'phone', active: true, keyFingerprint: 'PHON-0000-0000-0000', presenceKeyHash: 'h', deviceKind: 'phone', localInstall: true, firstPairing: true };
    r.svc.bindDevices({ get: (id: string) => (id === 'phone' ? phone : null), list: () => [phone], enabled: () => true } as never);
    for (let i = 0; i < MAX_OPEN_REQUESTS; i++) {
      const ask = await r.svc.propose({ ...r.change, service: `setup${i}` });
      expect(ask).toMatchObject({ status: 'awaiting-acceptance', via: 'device' });
    }
    expect(r.store.openRequests()).toHaveLength(MAX_OPEN_REQUESTS);
    // They have their own bound, so setup-state requests are never unlimited.
    expect((await r.svc.propose({ ...r.change, service: 'setup-over' })).status).toBe('too-many-undelivered');
    expect(r.store.openRequests()).toHaveLength(MAX_OPEN_REQUESTS);
    // At the gate a setup-state request is not a wait: nothing can approve it yet.
    const gate = await r.svc.proposeForAdmission({ ...r.change, service: 'setup0' });
    expect(approvalPresentation(gate).action).toBe('block');
  });
  it('Bug B: during app-approval setup with no owner chat adapter, a gate (tool-call) request is refused at once and stores nothing, so it cannot fill the shared cap', async () => {
    const r = rig({ noAdapter: true });
    const phone = { deviceId: 'phone', name: 'phone', active: true, keyFingerprint: 'PHON-0000-0000-0000', presenceKeyHash: 'h', deviceKind: 'phone', localInstall: true, firstPairing: true };
    r.svc.bindDevices({ get: (id: string) => (id === 'phone' ? phone : null), list: () => [phone], enabled: () => true } as never);
    for (let i = 0; i < MAX_OPEN_REQUESTS + 2; i++) {
      const gate = await r.svc.proposeForAdmission({ ...r.change, service: `tool${i}` }, 'owner', { raisedBy: `session-${i}` });
      expect(gate.status).toBe('no-approver');
      expect(approvalPresentation(gate).action).toBe('block');
    }
    expect(r.store.allRequests()).toHaveLength(0);
    // An owner-raised proposal still waits through setup, so turning approvals on can show it.
    expect(await r.svc.propose({ ...r.change, service: 'owner-raised' })).toMatchObject({ status: 'awaiting-acceptance', via: 'device' });
    expect(r.store.openRequests()).toHaveLength(1);
  });
  it('Bug B race (Identity hold b276a66c): the setup refusal uses the same delivery read that chooses storage, so a state change cannot slip a setup-state request in', async () => {
    for (const sequence of [['accepted', 'setup'], ['none', 'setup'], ['setup', 'accepted']] as const) {
      // No owner chat adapter: with one, Change A sends a setup-state gate request to the chat instead.
      const r = rig({ noAdapter: true });
      const phone = { deviceId: 'phone', name: 'phone', active: true, keyFingerprint: 'PHON-0000-0000-0000', presenceKeyHash: 'h', deviceKind: 'phone', localInstall: true, firstPairing: true };
      r.svc.bindDevices({ get: (id: string) => (id === 'phone' ? phone : null), list: () => [phone], enabled: () => true } as never);
      let reads = 0; let lastRead = '';
      vi.spyOn(r.svc, 'approvalDelivery').mockImplementation(async () => {
        lastRead = sequence[Math.min(reads++, sequence.length - 1)];
        return { state: lastRead as 'accepted' | 'setup' | 'none', message: `state ${lastRead}` };
      });
      const original = r.store.write.bind(r.store);
      const requestWrites: string[] = [];
      vi.spyOn(r.store, 'write').mockImplementation((type, fields, key) => {
        if (type === 'request') requestWrites.push(lastRead);
        return original(type, fields, key);
      });
      const gate = await r.svc.proposeForAdmission({ ...r.change, service: `race-${sequence.join('-')}` });
      // Exactly one delivery read decides the ask; a request is never written on a setup read.
      expect(reads).toBe(1);
      expect(requestWrites).not.toContain('setup');
      if (sequence[0] === 'setup') {
        expect(gate.status).toBe('no-approver');
        expect(r.store.allRequests()).toHaveLength(0);
      }
      vi.restoreAllMocks();
    }
  });
  it('Bug B, other side: outside app-approval setup (an accepted approval chat), a gate request is still saved and delivered (unchanged)', async () => {
    const r = rig(); await r.accept();
    const gate = await r.svc.proposeForAdmission({ ...r.change, service: 'after-accept' });
    expect(gate.status).toBe('sent');
    expect(r.store.openRequests()).toHaveLength(1);
  });
  it('the open-request cap is a tunable default: a raised cap admits a fourth, the default refuses it, and a large value is taken as configured (round 7: no ceiling)', async () => {
    const phone = { deviceId: 'phone', name: 'phone', active: true, keyFingerprint: 'PHON-0000-0000-0000', presenceKeyHash: 'h', deviceKind: 'phone', localInstall: true, firstPairing: true };
    const fill = async (n: number) => {
      const r = rig();
      r.svc.bindDevices({ get: (id: string) => (id === 'phone' ? phone : null), list: () => [phone], enabled: () => true } as never);
      const out: string[] = [];
      for (let i = 0; i < n; i++) out.push((await r.svc.propose({ ...r.change, service: `cap${i}` })).status);
      return out;
    };
    try {
      bindPrDescriptionTuning(null);
      expect((await fill(4))[3]).toBe('too-many-undelivered');
      bindPrDescriptionTuning(() => ({ trustJourney: { prDescription: { tuning: { openRequestCap: 4 } } } }));
      const four = await fill(5);
      expect(four[3]).toBe('awaiting-acceptance');
      expect(four[4]).toBe('too-many-undelivered');
      // Round 7 (Judgment Within Floors): only readbackMaxConcurrent keeps a ceiling; this cap is taken as configured.
      bindPrDescriptionTuning(() => ({ trustJourney: { prDescription: { tuning: { openRequestCap: 12 } } } }));
      const twelve = await fill(13);
      expect(twelve[11]).toBe('awaiting-acceptance');
      expect(twelve[12]).toBe('too-many-undelivered');
    } finally { bindPrDescriptionTuning(null); }
  });
  it('records the raising session as its own record, never as a request field; the first raiser stands (Chief 97f33cbd addition 2)', async () => {
    const r = rig(); await r.accept();
    const ask = await r.svc.proposeForAdmission(r.change, 'owner', { raisedBy: 'test-session-one' });
    expect(ask.status).toBe('sent');
    const id = r.store.openRequests()[0].requestId;
    expect(r.store.requestOrigin(id)?.raisedBy).toBe('test-session-one');
    const lines = fs.readFileSync(path.join(r.dir, 'trust.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    const rows = lines.map((l) => l.data ?? l);
    expect(rows.filter((x) => x.recordType === 'request').every((x) => !('raisedBy' in x))).toBe(true);
    expect(rows.filter((x) => x.recordType === 'request-origin')).toHaveLength(1);
    await r.svc.proposeForAdmission(r.change, 'owner', { raisedBy: 'test-session-two' });
    expect(r.store.requestOrigin(id)?.raisedBy).toBe('test-session-one');
  });
  it('a failed origin write changes nothing about the request or its delivery', async () => {
    const r = rig(); await r.accept();
    const original = r.store.write.bind(r.store);
    vi.spyOn(r.store, 'write').mockImplementation((type, fields, key) => type === 'request-origin' ? Promise.resolve({ ok: false, recordKey: key }) : original(type, fields, key));
    const ask = await r.svc.proposeForAdmission(r.change, 'owner', { raisedBy: 'test-session-one' });
    expect(ask.status).toBe('sent'); expect(approvalPresentation(ask).action).toBe('ask');
    expect(r.store.requestOrigin(r.store.openRequests()[0].requestId)).toBeNull();
  });
});
