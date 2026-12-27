/**
 * Trust journey, decision 5 amendment, Change A:
 *  (1) a tool's request while app approvals are in setup reaches the owner's configured private chat as today's
 *      typed-reply card once the owner has accepted that chat (SEC-229: before that, and with no adapter, the call is
 *      refused as "no-approver"; the board-policy-bound floor stays; a repeat ask stays on the chat carrier);
 *  (2) the one-action card says the action in one plain sentence naming effect and target, never the raw input,
 *      while the exact input and its hash stay on the request record, so an approval still binds the exact action.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AccountPathService, proofSubject } from '../../src/core/trustJourney/AccountPathService.js';
import { LocalFileTrustSink, TrustJourneyStore, type TrustChange } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { acceptanceStatement, type Receipt } from '../../src/core/trustJourney/accountPath.js';
import { approvalPresentation } from '../../src/core/trustJourney/approvalPresentation.js';
import { oneActionSentence, summarizeChange, escapeForCard } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { proposalHashOf } from '../../src/core/TrustRaiseGuard.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { buildTrustRequests } from '../../dashboard/console/allowed-model.js';

const OWNER = '123';
const FP_LUNA = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const FP_NOVA = 'ffee0011223344556677889900aabbcc';
const profiles: Record<string, { displayName: string | null; fingerprint: string | null }> = {
  [FP_LUNA]: { displayName: "Luna's agent", fingerprint: FP_LUNA },
  "Luna's agent": { displayName: "Luna's agent", fingerprint: FP_LUNA },
  [FP_NOVA]: { displayName: FP_NOVA, fingerprint: FP_NOVA }, // a profile with no display name of its own
};
const peerProfile = (ref: string) => profiles[ref] ?? null;

const dirs: string[] = [];
afterEach(() => { vi.restoreAllMocks(); for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/trust-journey-change-a.test.ts' }); });

const phone = { deviceId: 'phone', name: 'phone', active: true, keyFingerprint: 'PHON-0000-0000-0000', presenceKeyHash: 'h', deviceKind: 'phone', localInstall: true, firstPairing: true };

function rig(opts: { noAdapter?: boolean; setup?: boolean; realSummary?: boolean } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tj-change-a-')); dirs.push(dir);
  const store = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust.jsonl')));
  const sent: { text: string; args: number; messageId: string }[] = [];
  const send = vi.fn(async (...args: unknown[]) => { const messageId = String(100 + sent.length); sent.push({ text: String(args[1]), args: args.length, messageId }); return { chatId: OWNER, messageId }; });
  const reply = vi.fn(async () => true);
  const applied: TrustChange[] = [];
  const svc = new AccountPathService({
    store, adapters: opts.noAdapter ? {} : { telegram: { sendDirect: send as never, replyTo: reply } }, ownerPlatformId: () => OWNER, installationId: 'test',
    raisesOf: () => ['raise'],
    summarize: opts.realSummary ? (c, surface) => summarizeChange(c, [], surface === 'chat' ? { peerProfile } : undefined) : () => ['One exact change'],
    apply: async (c) => { applied.push(c); return { ok: true }; }, cardTtlDays: () => 7,
  });
  // A paired phone that has not turned approvals on: app delivery is in "setup".
  if (opts.setup !== false) svc.bindDevices({ get: (id: string) => (id === 'phone' ? phone : null), list: () => [phone], enabled: () => true } as never);
  let n = 0;
  const receipt = (text: string, replyTo?: string): Receipt => ({ receiptId: `r${++n}`, uniqueKey: `tg-update:${n}`, adapter: 'telegram', senderId: OWNER, chatId: OWNER, chatType: 'private', messageId: String(900 + n),
    ...(replyTo ? { replyToMessageId: replyTo } : {}), text, senderIsBot: false, forwarded: false, receivedAt: new Date().toISOString(), receivedBy: 'local' });
  const accept = () => svc.onReceipt(receipt(acceptanceStatement({ adapter: 'telegram', accountId: OWNER, installationId: 'test' })));
  return { store, svc, send, sent, reply, applied, receipt, accept };
}

const grant = (service: string): TrustChange => ({ kind: 'trust-grant', service, operation: 'write', level: 'autonomous' } as TrustChange);
const oneAction = (toolName: string, effectKind: string, input: unknown): TrustChange =>
  ({ kind: 'one-action', actionIdentity: `id-${JSON.stringify(input)}`, toolName, effectKind, input: escapeForCard(JSON.stringify(input)) } as TrustChange);
const send = (agentId: string, message: string) => oneAction('mcp__threadline__threadline_send', 'threadline.modify', { agentId, message });

describe('Change A (1): setup-state tool requests reach the owner chat', () => {
  it.each([true, false])('SEC-229: without a chat acceptance a tool call is refused to its session; no request, no message (phone in setup: %s)', async (setup) => {
    const r = rig({ setup });
    // Three observed calls that are still held: the trust tool, a label and the job list of a workflow run.
    for (const [tool, kind] of [['mcp__threadline__threadline_trust', 'threadline.modify'], ['mcp__codex_apps__github__add_issue_labels', 'codex_apps.modify'], ['mcp__codex_apps__github__fetch_workflow_run_jobs', 'codex_apps.modify']]) {
      const ask = await r.svc.proposeForAdmission(oneAction(tool, kind, { id: '1' }), 'owner', { raisedBy: 'sid:one' });
      expect(ask.status).toBe('no-approver');
      const shown = approvalPresentation(ask);
      expect(shown).toMatchObject({ action: 'block', approval: { status: 'not-opened', surface: 'none' } });
      expect(shown.reason).toContain('the owner was not contacted');
    }
    expect(r.store.allRequests()).toHaveLength(0);
    expect(r.store.acceptanceStatementSent('owner', 'telegram')).toBeNull();
    expect(r.send).not.toHaveBeenCalled();
  });

  it('SEC-229: a withdrawn acceptance refuses the next new tool call the same way', async () => {
    const r = rig(); await r.accept(); await r.svc.withdrawAcceptance('owner', 'telegram');
    const before = r.send.mock.calls.length;
    expect((await r.svc.proposeForAdmission(grant('mail'))).status).toBe('no-approver');
    expect(r.store.allRequests()).toHaveLength(0);
    expect(r.send.mock.calls.length).toBe(before);
  });

  it('SEC-229: a request the owner raised still asks for the acceptance in the chat', async () => {
    const r = rig({ setup: false });
    expect(await r.svc.propose(grant('mail'))).toMatchObject({ status: 'awaiting-acceptance', via: 'chat' });
    expect(r.sent).toHaveLength(1);
    expect(r.sent[0].text).toContain(acceptanceStatement({ adapter: 'telegram', accountId: OWNER, installationId: 'test' }));
  });

  it('setup + owner chat adapter, acceptance current: the typed-reply card is sent to the chat with no button', async () => {
    const r = rig(); await r.accept();
    const ask = await r.svc.proposeForAdmission(grant('mail'));
    expect(ask).toMatchObject({ status: 'sent', via: 'chat' });
    const card = r.sent.at(-1)!;
    expect(card.text).toMatch(/reply to this message with: approve [0-9A-Z]{6}/);
    // Plain sendDirect(user, text): no third argument carrying buttons.
    expect(card.args).toBe(2);
    expect(r.store.openRequests()[0].cardMessageId).toBe(card.messageId);
  });

  it('setup with no owner chat adapter: still "no-approver", nothing stored', async () => {
    const r = rig({ noAdapter: true });
    const ask = await r.svc.proposeForAdmission(grant('mail'));
    expect(ask.status).toBe('no-approver');
    expect(r.store.allRequests()).toHaveLength(0);
  });

  it('a board-policy-bound change keeps its device-only floor in setup, even with a chat adapter', async () => {
    const r = rig(); await r.accept();
    const ask = await r.svc.proposeForAdmission({ kind: 'board-policy-bound', cardText: 'Start the waiting cards.' } as unknown as TrustChange);
    expect(ask.status).toBe('no-approver');
    expect(r.store.allRequests()).toHaveLength(0);
    expect(r.sent.filter((m) => m.text.includes('approve '))).toHaveLength(0);
  });

  it('an accepted device still takes the request on the device, not the chat', async () => {
    const r = rig(); await r.accept();
    vi.spyOn(r.svc as never, 'approvingDevices' as never).mockResolvedValue([phone] as never);
    const before = r.send.mock.calls.length;
    const ask = await r.svc.proposeForAdmission(grant('mail'));
    expect(ask).toMatchObject({ status: 'sent', via: 'device' });
    expect(r.store.openRequests()[0].adapter).toBe('device');
    expect(r.send.mock.calls.length).toBe(before);
  });

  it('an owner-raised request (not a tool\'s) keeps the device carrier through setup', async () => {
    const r = rig();
    expect(await r.svc.propose(grant('owner-raised'))).toMatchObject({ status: 'awaiting-acceptance', via: 'device' });
    expect(r.send).not.toHaveBeenCalled();
  });

  it('correction 3: a repeat ask in setup stays on the chat carrier (no device rewrite)', async () => {
    const r = rig(); await r.accept();
    const first = await r.svc.proposeForAdmission(grant('mail'));
    expect(first).toMatchObject({ status: 'sent', via: 'chat' });
    const id = r.store.openRequests()[0].requestId;
    const again = await r.svc.proposeForAdmission(grant('mail'));
    expect(again).toMatchObject({ via: 'chat' });
    expect(again.status).not.toBe('no-approver');
    expect(r.store.request(id)?.adapter).toBe('telegram');
    expect(r.store.openRequests()).toHaveLength(1);
  });

  it('the fallback card approves only on a typed approve reply with its own code', async () => {
    const r = rig(); await r.accept();
    await r.svc.proposeForAdmission(grant('mail'));
    const req = r.store.openRequests()[0];
    expect(await r.svc.onReceipt(r.receipt('yes please', req.cardMessageId))).not.toBe('approved');
    expect(r.store.request(req.requestId)?.status).toBe('open');
    expect(await r.svc.onReceipt(r.receipt(`approve ${req.code}`, req.cardMessageId))).toBe('approved');
    expect(r.applied).toHaveLength(1);
  });
});

describe('Change A (2): the one-action card says the action in plain words', () => {
  it('threadline_send names the peer by its trust-profile display name, with no raw JSON', () => {
    const lines = summarizeChange(send(FP_LUNA, 'hello {"x":1}'), [], { peerProfile });
    expect(lines).toEqual(["Send a message to Luna's agent."]);
    const text = lines.join('\n');
    expect(text).not.toContain('with exactly');
    expect(text).not.toContain('{');
    expect(text).not.toContain('hello');
  });

  it('falls back to the short fingerprint when the profile has no display name, or there is no profile', () => {
    expect(oneActionSentence(send(FP_NOVA, 'hi') as never, { peerProfile })).toBe('Send a message to the agent with fingerprint ffee0011.');
    expect(oneActionSentence(send('0123456789abcdef0123', 'hi') as never, { peerProfile })).toBe('Send a message to the agent with fingerprint 01234567.');
    expect(oneActionSentence(send('0123456789abcdef0123', 'hi') as never)).toBe('Send a message to the agent with fingerprint 01234567.');
  });

  it('two similar actions to different targets read differently', () => {
    expect(oneActionSentence(send(FP_LUNA, 'hi') as never, { peerProfile })).not.toBe(oneActionSentence(send(FP_NOVA, 'hi') as never, { peerProfile }));
    const pr = (repo: string) => oneActionSentence(oneAction('mcp__codex_apps__github_create_pull_request', 'codex_apps.write', { repository_full_name: repo, title: 't', body: 'b' }) as never);
    expect(pr('JKHeadley/instar')).toBe('Open a pull request on JKHeadley/instar.');
    expect(pr('JKHeadley/other')).toBe('Open a pull request on JKHeadley/other.');
    expect(pr('JKHeadley/instar')).not.toBe(pr('JKHeadley/other'));
  });

  describe('a Threadline action says what it does, and with whom', () => {
    const say = (tool: string, input: unknown, lookups: Parameters<typeof oneActionSentence>[1] = { peerProfile }) =>
      oneActionSentence(oneAction(`mcp__threadline__threadline_${tool}`, 'threadline.modify', input) as never, lookups);

    it('a receipt names its one sender, and nobody when the sender is mixed, unknown or cannot be read', () => {
      const refs = { ackRefs: ['ack-1'], threadId: 'thread-1' };
      expect(say('ack', refs, { ackPeerProfile: () => ({ displayName: 'Paired Peer', fingerprint: FP_LUNA }) })).toBe('Tell Paired Peer that its message has arrived.');
      expect(say('ack', refs, { ackPeerProfile: () => ({ fingerprint: FP_LUNA }) })).toBe('Tell the agent with fingerprint a1b2c3d4 that its message has arrived.');
      expect(say('ack', refs, { ackPeerProfile: () => null })).toBe('Tell another agent that its message has arrived.');
      expect(say('ack', refs, { ackPeerProfile: () => { throw new Error('unavailable'); } })).toBe('Tell another agent that its message has arrived.');
      // A name in the call itself is never believed.
      expect(say('ack', { ...refs, agent: "Luna's agent" })).toBe('Tell another agent that its message has arrived.');
    });

    it('a deletion and a link for a secret; the description of the secret is not shown', () => {
      expect(say('delete', { threadId: 'thread-1' })).toBe('Delete a conversation with another agent for good.');
      expect(say('request_secret', { label: 'Mail key', description: 'hidden' })).toBe('Make a one-time link for receiving a secret, titled "Mail key".');
    });

    it('a trust change by fingerprint names the agent that carries it, whatever name the call adds', () => {
      expect(say('trust', { action: 'grant', fingerprint: FP_LUNA, level: 'trusted' })).toBe("Set the trust level of Luna's agent (fingerprint a1b2c3d4e5f60718) to \"trusted\".");
      expect(say('trust', { action: 'revoke', fingerprint: FP_LUNA })).toBe("Take back the trust given to Luna's agent.");
      expect(say('trust', { action: 'grant', agent: "Luna's agent", fingerprint: FP_NOVA, level: 'trusted' })).toBe('Set the trust level of the agent with fingerprint ffee001122334455 to "trusted".');
      expect(say('trust', { action: 'revoke', agent: "Luna's agent", fingerprint: FP_NOVA })).toBe('Take back the trust given to the agent with fingerprint ffee0011.');
    });

    it('a trust change by name only names the entry, without a fingerprint it would not act on', () => {
      expect(say('trust', { action: 'grant', agent: "Luna's agent", level: 'trusted' })).toBe('Set the trust level of the agent entry named "Luna\'s agent" to "trusted".');
      expect(say('trust', { action: 'revoke', agent: 'No\u0000va' })).toBe('Take back the trust given to the agent entry named "No va".');
    });

    it('an entry that only has the fingerprint as its name does not lend its own name or fingerprint', () => {
      const wrong = { peerProfile: () => ({ displayName: "Luna's agent", fingerprint: FP_LUNA }) };
      expect(say('trust', { action: 'revoke', fingerprint: FP_NOVA }, wrong)).toBe('Take back the trust given to the agent with fingerprint ffee0011.');
      expect(oneActionSentence(send(FP_NOVA, 'hi') as never, wrong)).toBe('Send a message to the agent with fingerprint ffee0011.');
    });

    it('pairing names the agent only by its fingerprint', () => {
      expect(say('pair', { action: 'invite', fingerprint: FP_LUNA })).toBe("Make a pairing invite for Luna's agent (fingerprint a1b2c3d4e5f60718).");
      expect(say('pair', { action: 'invite', agent: "Luna's agent" })).toBe('Make a pairing invite for another agent.');
      expect(say('pair', { action: 'start', fingerprint: FP_LUNA })).toBe("Start pairing with Luna's agent (fingerprint a1b2c3d4e5f60718).");
      expect(say('pair', { action: 'deny', fingerprint: FP_LUNA })).toBe("Show how to refuse the pairing with Luna's agent.");
    });

    it('a missing or odd field gives the general sentence with the action word', () => {
      expect(say('trust', { action: 'grant', agent: "Luna's agent" })).toBe('Use threadline to do "trust grant" (details in the record).');
      for (const fingerprint of [' odd ', FP_LUNA.slice(0, 16), `${FP_LUNA}a`, false, 0, '']) {
        expect(say('trust', { action: 'revoke', agent: "Luna's agent", fingerprint })).toBe('Use threadline to do "trust revoke" (details in the record).');
        expect(say('pair', { action: 'invite', fingerprint })).toBe('Use threadline to do "pair invite" (details in the record).');
      }
      expect(say('trust', { action: 'list' })).toBe('Use threadline to do "trust list" (details in the record).');
      expect(say('pair', { action: 'verify', fingerprint: FP_LUNA })).toBe('Use threadline to do "pair verify" (details in the record).');
      expect(say('pair', { action: 'start' })).toBe('Use threadline to do "pair start" (details in the record).');
      expect(say('unknown', {})).toBe('Use threadline to do "unknown" (details in the record).');
    });
  });

  it('GitHub pull-request effects name the verb and the repository', () => {
    expect(oneActionSentence(oneAction('mcp__codex_apps__github_update_pull_request', 'codex_apps.modify', { repository_full_name: 'JKHeadley/instar', pr_number: 12, body: 'x' }) as never))
      .toBe('Update pull request #12 on JKHeadley/instar.');
    expect(oneActionSentence(oneAction('mcp__codex_apps__github_merge_pull_request', 'codex_apps.modify', { repository_full_name: 'JKHeadley/instar', pr_number: 7 }) as never))
      .toBe('Merge pull request #7 on JKHeadley/instar.');
  });

  it('a tool with no template gets the fallback sentence; a hidden-text peer name is cleaned', () => {
    expect(oneActionSentence(oneAction('mcp__newsvc__send_note', 'newsvc.write', { to: 'a', body: 'hi' }) as never)).toBe('Use newsvc to do "send note" (details in the record).');
    expect(oneActionSentence(oneAction('mcp__newsvc__drop_note', 'newsvc.write', { to: 'a' }) as never)).toBe('Use newsvc to do "drop note" (details in the record).');
    // A GitHub-looking tool with no valid repository is not guessed at.
    expect(oneActionSentence(oneAction('mcp__codex_apps__github_create_pull_request', 'codex_apps.write', { repository_full_name: 'not a repo' }) as never)).toBe('Use codex_apps to do "github create pull request" (details in the record).');
    const sneaky = oneActionSentence(send('x', 'hi') as never, { peerProfile: () => ({ displayName: 'Lu\u202ena\u0000', fingerprint: FP_LUNA }) });
    expect(sneaky).toBe('Send a message to Lu na.');
  });

  it('measures the full escaped input before rendering a short private card', async () => {
    const r = rig({ realSummary: true }); await r.accept();
    const change = send(FP_LUNA, '\u200b'.repeat(510));
    expect(summarizeChange(change).join('\n').length).toBeGreaterThan(3000);
    expect((await r.svc.proposeForAdmission(change)).status).toBe('too-large');
    expect(r.store.openRequests()).toHaveLength(0);
  });

  it('the card carries the plain sentence; the record keeps the exact input and its hash; a different input is a different request', async () => {
    const r = rig({ realSummary: true }); await r.accept();
    const a = send(FP_LUNA, 'first message');
    const b = send(FP_LUNA, 'second message');
    await r.svc.proposeForAdmission(a);
    await r.svc.proposeForAdmission(b);
    const cards = r.sent.filter((m) => m.text.includes('approve '));
    expect(cards).toHaveLength(2);
    for (const c of cards) {
      expect(c.text).toContain("Send a message to Luna's agent.");
      expect(c.text).not.toContain('first message');
      expect(c.text).not.toContain('second message');
      expect(c.text).not.toContain('{');
    }
    const reqA = r.store.openRequests().find((x) => (x.change as { input?: string }).input === (a as { input: string }).input)!;
    const reqB = r.store.openRequests().find((x) => (x.change as { input?: string }).input === (b as { input: string }).input)!;
    expect(reqA.change).toEqual(a);
    expect(reqA.proposalHash).toBe(proposalHashOf(proofSubject(a)));
    expect(reqB.proposalHash).toBe(proposalHashOf(proofSubject(b)));
    expect(reqA.proposalHash).not.toBe(reqB.proposalHash);
    expect(reqA.code).not.toBe(reqB.code);
    // Even chat-originated requests appear in the native listing with their full disclosure.
    const device = r.svc.deviceListing();
    for (const [req, message] of [[reqA, 'first message'], [reqB, 'second message']] as const) {
      const lines = device.find(row => row.requestId === req.requestId)!.summary;
      expect(lines).toEqual(summarizeChange(req.change!));
      expect(lines.join('')).toContain(message);
    }
    // Approving A's code on B's card does not apply anything; both stay open.
    expect(await r.svc.onReceipt(r.receipt(`approve ${reqA.code}`, reqB.cardMessageId))).not.toBe('approved');
    expect(r.applied).toHaveLength(0);
    expect(r.store.request(reqA.requestId)?.status).toBe('open');
    expect(r.store.request(reqB.requestId)?.status).toBe('open');
    // Approving A on A's card applies exactly A, never B.
    expect(await r.svc.onReceipt(r.receipt(`approve ${reqA.code}`, reqA.cardMessageId))).toBe('approved');
    expect(r.applied).toEqual([a]);
    expect(r.store.request(reqB.requestId)?.status).toBe('open');
  });
});

describe('Change A: the dashboard request record', () => {
  const NOW = Date.parse('2026-12-21T12:00:00Z');
  const row = (over: Record<string, unknown> = {}) => ({ requestId: 'tr-1', changeKind: 'one-action', status: 'open', adapter: 'telegram', delivered: true,
    summary: ["Send a message to Luna's agent."], expiresAt: '2026-12-22T12:00:00Z', exactRequest: 'mcp__threadline__threadline_send {"agentId":"x","message":"hi"}', ...over });
  const answer = (requests: unknown[]) => ({ ok: true, data: { requests, approvalDelivery: { state: 'none', message: null } } });
  it('keeps the exact request for the "Show the exact request" line; a row without one shows none', () => {
    expect(buildTrustRequests(answer([row()]), NOW).rows[0].exactRequest).toContain('"message":"hi"');
    expect(buildTrustRequests(answer([row({ exactRequest: undefined })]), NOW).rows[0].exactRequest).toBeNull();
  });
});
