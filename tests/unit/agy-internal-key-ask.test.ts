/**
 * D17 (+ round-7 D31, D53, D60) — the one owner ask on an Antigravity-only
 * agent: agent-wide deduped card sent only by the lease holder, bound to
 * action + Google account + expiry, consent receipt only on the VERIFIED
 * owner's Approve, Decline and expiry recorded and re-asked only under the
 * "asking again after a no" floor; the wizard yes/no; the profile identity
 * check; the Secret-Drop receipt owner check.
 */
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  runInternalKeyAsk,
  askCardId,
  askNeeded,
  mayActOnApproval,
  reaskAllowed,
  readAskRecord,
  buildAskCard,
  workBoardAskCardPort,
  isFaceIdOwnerTap,
  readOwnerTopicAnswer,
  recordWizardAnswer,
  checkProfileIdentity,
  writeInstallConsoleBinding,
  isInstallConsolePrincipal,
  internalKeyAskKey,
  applyWizardAnswerFile,
  INTERNAL_KEY_WIZARD_ANSWER_RELATIVE,
  INTERNAL_KEY_ASK_TTL_MS,
  type AskCardPort,
  type AskCardRead,
  type InternalKeyAskRecord,
  type WorkBoardLike,
} from '../../src/providers/adapters/antigravity-cli/internalKeyAsk.js';
import { AGY_ONLY_ASK_APPROVE } from '../../src/providers/adapters/antigravity-cli/internalProviderRoutes.js';
import { sha256Hex } from '../../src/providers/gemini-internal/internalKeyRecords.js';
import type { InternalIntelligenceState } from '../../src/core/internalProviderGap.js';

const DAY = 86_400_000;
const T0 = Date.parse('2026-12-02T08:00:00Z');
const ACCOUNT = 'owner@example.com';
const OWNER = 'person:owner';
const isOwner = (p: string): boolean => p === OWNER;
const AGENT = 'agent-1';
/** Common deps: lease holder, boot card allowed (wizard skipped / existing agent). */
const base = { agentId: AGENT, isLeaseHolder: true, isVerifiedOwner: isOwner, bootCardAllowed: true };

const gapState = (): InternalIntelligenceState => ({
  available: false, source: 'none', framework: 'antigravity-cli', frameworkServesInternalCalls: false,
  nextStep: { kind: 'ask-once', route: 'gemini-api-key', tap: 'approve', ownerSentence: AGY_ONLY_ASK_APPROVE, needsProfile: false },
});

function fakePort(initial: AskCardRead = { state: 'pending' }) {
  const cards = new Map<string, AskCardRead>();
  let next = initial;
  const port: AskCardPort & { setAnswer(a: AskCardRead): void } = {
    create: vi.fn((c) => {
      if (cards.has(c.cardId)) return { ok: false as const, exists: true, error: 'card-exists' };
      cards.set(c.cardId, { state: 'pending' });
      return { ok: true as const };
    }),
    read: vi.fn((id: string) => (cards.has(id) ? next : { state: 'gone' as const })),
    setAnswer(a) { next = a; },
  };
  return port;
}

function dir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ask-')); }

describe('when the ask is needed', () => {
  it('only on an Antigravity agent with no route and an ask-once next step', () => {
    expect(askNeeded(gapState())).toBe(true);
    expect(askNeeded({ ...gapState(), available: true })).toBe(false);
    expect(askNeeded({ ...gapState(), framework: 'grok-build' })).toBe(false);
    expect(askNeeded({ ...gapState(), nextStep: { kind: 'use-silently', routes: ['codex'] } })).toBe(false);
    expect(askNeeded(null)).toBe(false);
  });

  it('not needed → no card', () => {
    const port = fakePort();
    expect(runInternalKeyAsk({ ...base, stateDir: dir(), state: { ...gapState(), available: true }, googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 })).toEqual({ kind: 'not-needed' });
    expect(port.create).not.toHaveBeenCalled();
  });
});

describe('one deduped card', () => {
  it('creates exactly one card across repeated boots', () => {
    const stateDir = dir();
    const port = fakePort();
    const deps = { ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 };
    const first = runInternalKeyAsk(deps);
    expect(first.kind).toBe('asked');
    expect(runInternalKeyAsk(deps).kind).toBe('already-asked');
    expect(runInternalKeyAsk(deps).kind).toBe('already-asked');
    expect(port.create).toHaveBeenCalledTimes(1);
  });

  it('a second machine lands on the same agent-wide card id (card-exists = already asked)', () => {
    const port = fakePort();
    runInternalKeyAsk({ ...base, stateDir: dir(), state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 });
    const other = runInternalKeyAsk({ ...base, stateDir: dir(), state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 });
    expect(other.kind).toBe('already-asked');
  });

  it('the card id is keyed agent-wide (D60) plus generation', () => {
    expect(internalKeyAskKey(AGENT)).toBe('antigravity-internal-key-ask:agent-1');
    expect(askCardId(AGENT, 0)).toMatch(/^wc_[0-9a-f]{16}$/);
    expect(askCardId(AGENT, 0)).toBe(askCardId(AGENT, 0));
    expect(askCardId(AGENT, 0)).not.toBe(askCardId('agent-2', 0));
    expect(askCardId(AGENT, 0)).not.toBe(askCardId(AGENT, 1));
  });

  it('D60: only the lease holder sends the card', () => {
    const port = fakePort();
    expect(runInternalKeyAsk({ ...base, isLeaseHolder: false, stateDir: dir(), state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 })).toEqual({ kind: 'not-lease-holder' });
    expect(port.create).not.toHaveBeenCalled();
    expect(runInternalKeyAsk({ ...base, stateDir: dir(), state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 }).kind).toBe('asked');
  });

  it('D60: an item already on the replicated Needs-you list is not sent again', () => {
    const port = fakePort();
    const needsYouHas = vi.fn((k: string) => k === internalKeyAskKey(AGENT));
    expect(runInternalKeyAsk({ ...base, needsYouHas, stateDir: dir(), state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 }).kind).toBe('already-asked');
    expect(port.create).not.toHaveBeenCalled();
    expect(runInternalKeyAsk({ ...base, needsYouHas: () => false, stateDir: dir(), state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 }).kind).toBe('asked');
  });

  it('D53: no boot card while the setup wizard will ask; a card when the wizard was skipped or for an existing agent', () => {
    const port = fakePort();
    expect(runInternalKeyAsk({ ...base, bootCardAllowed: false, stateDir: dir(), state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 })).toEqual({ kind: 'wizard-pending' });
    expect(port.create).not.toHaveBeenCalled();
    expect(runInternalKeyAsk({ ...base, bootCardAllowed: true, stateDir: dir(), state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 }).kind).toBe('asked');
  });

  it('the card carries the exact wording and no Secret Drop link (D76)', () => {
    const exp = new Date(T0 + INTERNAL_KEY_ASK_TTL_MS).toISOString();
    const card = buildAskCard('wc_0000000000000000', 'approve', ACCOUNT, exp);
    expect(card.need).toBe(AGY_ONLY_ASK_APPROVE);
    expect(card.links).toEqual([]);
  });

  it('a store failure is reported, not recorded as asked', () => {
    const port: AskCardPort = { create: () => ({ ok: false, exists: false, error: 'daily-card-ceiling' }), read: () => ({ state: 'gone' }) };
    const stateDir = dir();
    expect(runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 })).toEqual({ kind: 'create-failed', error: 'daily-card-ceiling' });
    expect(readAskRecord(stateDir)).toBeNull();
  });
});

describe('answers', () => {
  it('D31: an Approve tap by anyone but the verified owner is not a yes', () => {
    const stateDir = dir();
    const port = fakePort();
    const writeConsent = vi.fn();
    runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent, now: () => T0 });
    port.setAnswer({ state: 'approved', principal: 'person:member', at: new Date(T0 + DAY).toISOString() });
    expect(runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent, now: () => T0 + DAY }).kind).toBe('already-asked');
    expect(writeConsent).not.toHaveBeenCalled();
    expect(readAskRecord(stateDir)?.decision).toBeNull();
  });

  it('D31: a Decline by anyone but the verified owner is not a no', () => {
    const stateDir = dir();
    const port = fakePort();
    runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 });
    port.setAnswer({ state: 'declined', principal: 'person:member', at: new Date(T0 + DAY).toISOString() });
    expect(runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 + DAY }).kind).toBe('already-asked');
    expect(readAskRecord(stateDir)?.decision).toBeNull();
  });

  it('Approve writes the consent receipt with the wording hash and records the decision', () => {
    const stateDir = dir();
    const port = fakePort();
    const writeConsent = vi.fn();
    runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent, now: () => T0 });
    port.setAnswer({ state: 'approved', principal: OWNER, at: new Date(T0 + DAY).toISOString() });
    const out = runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent, now: () => T0 + DAY });
    expect(out.kind).toBe('approved');
    expect(writeConsent).toHaveBeenCalledWith({ principal: OWNER, wordingSha256: sha256Hex(AGY_ONLY_ASK_APPROVE), timestamp: new Date(T0 + DAY).toISOString() });
    expect(readAskRecord(stateDir)?.decision?.kind).toBe('approved');
    expect(mayActOnApproval(readAskRecord(stateDir), ACCOUNT, T0 + DAY)).toBe(true);
  });

  it('an approval is bound to the account and the expiry', () => {
    const rec: InternalKeyAskRecord = {
      version: 1, action: 'create-free-gemini-key', cardId: 'wc_0000000000000000', generation: 0, googleAccount: ACCOUNT, tap: 'approve',
      wording: AGY_ONLY_ASK_APPROVE, askedAt: new Date(T0).toISOString(), expiresAt: new Date(T0 + 7 * DAY).toISOString(),
      decision: { kind: 'approved', principal: 'o', at: new Date(T0 + DAY).toISOString() }, reasks: 0,
    };
    expect(mayActOnApproval(rec, ACCOUNT, T0 + 2 * DAY)).toBe(true);
    expect(mayActOnApproval(rec, 'other@example.com', T0 + 2 * DAY)).toBe(false);
    expect(mayActOnApproval(rec, ACCOUNT, T0 + 8 * DAY)).toBe(false);
    expect(mayActOnApproval({ ...rec, decision: { kind: 'declined', principal: 'o', at: rec.askedAt } }, ACCOUNT, T0 + DAY)).toBe(false);
    expect(mayActOnApproval(null, ACCOUNT, T0)).toBe(false);
  });

  it('an approval tapped after the expiry does not count', () => {
    const stateDir = dir();
    const port = fakePort();
    const writeConsent = vi.fn();
    runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent, now: () => T0 });
    port.setAnswer({ state: 'approved', principal: 'o', at: new Date(T0 + 8 * DAY).toISOString() });
    const out = runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent, now: () => T0 + 8 * DAY });
    expect(writeConsent).not.toHaveBeenCalled();
    // D53: a card that expired unanswered is recorded as no answer; a new card comes
    // only under the re-ask rule (a real problem after the no), never automatically.
    expect(out.kind).toBe('no-answer');
    expect(readAskRecord(stateDir)?.decision).toMatchObject({ kind: 'no-answer', principal: 'nobody' });
  });

  it('Decline is recorded and stands: no new card inside the cool-off', () => {
    const stateDir = dir();
    const port = fakePort();
    runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 });
    port.setAnswer({ state: 'declined', principal: OWNER, at: new Date(T0 + DAY).toISOString() });
    const declined = runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 + DAY });
    expect(declined).toMatchObject({ kind: 'declined', reply: expect.stringMatching(/quick checks stay on simple built-in rules/) }); // P17
    expect(readAskRecord(stateDir)?.decision?.kind).toBe('declined');
    expect(runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 + 30 * DAY }).kind).toBe('declined');
    expect(port.create).toHaveBeenCalledTimes(1);
  });

  it('after the 90-day cool-off a still-open gap re-asks once, with a new card', () => {
    const stateDir = dir();
    const port = fakePort();
    runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 });
    port.setAnswer({ state: 'declined', principal: OWNER, at: new Date(T0 + DAY).toISOString() });
    runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 + DAY });
    const out = runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent: vi.fn(), now: () => T0 + 91 * DAY });
    expect(out).toMatchObject({ kind: 'asked', generation: 1 });
    expect(readAskRecord(stateDir)?.reasks).toBe(1);
  });

  it('reaskAllowed: needs a problem after the no, and the cool-off', () => {
    const rec = {
      version: 1 as const, action: 'create-free-gemini-key' as const, cardId: 'x', generation: 0, googleAccount: ACCOUNT, tap: 'approve' as const,
      wording: 'w', askedAt: new Date(T0).toISOString(), expiresAt: new Date(T0 + 7 * DAY).toISOString(),
      decision: { kind: 'declined' as const, principal: 'o', at: new Date(T0 + DAY).toISOString() }, reasks: 0,
    };
    expect(reaskAllowed(rec, T0 + 91 * DAY, T0 + 91 * DAY)).toBe(true);
    expect(reaskAllowed(rec, T0 + 89 * DAY, T0 + 89 * DAY)).toBe(false);
    expect(reaskAllowed(rec, T0, T0 + 91 * DAY)).toBe(false); // problem before the no
    expect(reaskAllowed(rec, null, T0 + 91 * DAY)).toBe(false);
    expect(reaskAllowed({ ...rec, reasks: 1 }, T0 + 120 * DAY, T0 + 120 * DAY)).toBe(false); // second re-ask waits 180 days
  });
});

describe('Work Board adapter', () => {
  function svc(view: ReturnType<WorkBoardLike['view']>, create: ReturnType<WorkBoardLike['createCard']> = { ok: true }) {
    return { createCard: vi.fn(() => create), view: vi.fn(() => view) };
  }
  const baseCard = { approvedBy: null, approvalValid: false, closeout: null, withdrawn: false };

  it('creates an outward card carried by the owner, with the server card id', () => {
    const s = svc(null);
    const port = workBoardAskCardPort(s);
    expect(port.create(buildAskCard('wc_0123456789abcdef', 'approve', ACCOUNT, new Date(T0).toISOString()))).toEqual({ ok: true });
    expect(s.createCard).toHaveBeenCalledWith({ kind: 'agent' }, expect.objectContaining({ outward: true, carrier: 'owner', need: AGY_ONLY_ASK_APPROVE }), { cardId: 'wc_0123456789abcdef' });
  });

  it('card-exists maps to exists; other refusals do not', () => {
    expect(workBoardAskCardPort(svc(null, { ok: false, status: 409, error: 'card-exists' })).create(buildAskCard('wc_0123456789abcdef', 'approve', null, 'x'))).toEqual({ ok: false, exists: true, error: 'card-exists' });
    expect(workBoardAskCardPort(svc(null, { ok: false, status: 429, error: 'daily-card-ceiling' })).create(buildAskCard('wc_0123456789abcdef', 'approve', null, 'x'))).toMatchObject({ exists: false });
  });

  it('reads a person\'s Approve tap, a Not-important close as Decline, and pending otherwise', () => {
    expect(workBoardAskCardPort(svc({ status: 'needs-approval', card: { ...baseCard, approvedBy: { by: { kind: 'person', personKey: 'p1', proof: 'presence', isOwner: true }, at: 'a', source: 'tap' }, approvalValid: true } })).read('x')).toEqual({ state: 'approved', principal: 'p1', at: 'a' });
    expect(workBoardAskCardPort(svc({ status: 'archived', card: { ...baseCard, closeout: { as: 'not-important', by: { kind: 'person', personKey: 'p1' }, at: 'b' } } })).read('x')).toEqual({ state: 'declined', principal: 'p1', at: 'b' });
    expect(workBoardAskCardPort(svc({ status: 'needs-approval', card: baseCard })).read('x')).toEqual({ state: 'pending' });
    expect(workBoardAskCardPort(svc(null)).read('x')).toEqual({ state: 'gone' });
    // An agent's own "approval" is never the owner's yes.
    expect(workBoardAskCardPort(svc({ status: 'x', card: { ...baseCard, approvedBy: { by: { kind: 'agent' }, at: 'a', source: 'tap' }, approvalValid: true } })).read('x')).toEqual({ state: 'pending' });
  });
});

describe('D53 — the wizard yes/no', () => {
  it('the owner\'s yes writes the receipt for the same wording and counts as the approval', () => {
    const stateDir = dir();
    const writeConsent = vi.fn();
    const r = recordWizardAnswer({ stateDir, answer: 'yes', principal: OWNER, isVerifiedOwner: isOwner, googleAccount: ACCOUNT, tap: 'approve', agentId: AGENT, writeConsent, now: () => T0 });
    expect(r).toMatchObject({ ok: true });
    expect(writeConsent).toHaveBeenCalledWith({ principal: OWNER, wordingSha256: sha256Hex(AGY_ONLY_ASK_APPROVE), timestamp: new Date(T0).toISOString() });
    expect(readAskRecord(stateDir)).toMatchObject({ via: 'wizard', decision: { kind: 'approved' } });
    // No boot card afterwards.
    const port = fakePort();
    expect(runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent, now: () => T0 + DAY }).kind).toBe('approved');
    expect(port.create).not.toHaveBeenCalled();
  });

  it('a no writes no receipt and stands like a Decline', () => {
    const stateDir = dir();
    const writeConsent = vi.fn();
    recordWizardAnswer({ stateDir, answer: 'no', principal: OWNER, isVerifiedOwner: isOwner, googleAccount: ACCOUNT, tap: 'approve', agentId: AGENT, writeConsent, now: () => T0 });
    expect(writeConsent).not.toHaveBeenCalled();
    const port = fakePort();
    expect(runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent, now: () => T0 + 10 * DAY }).kind).toBe('declined');
    expect(port.create).not.toHaveBeenCalled();
  });

  it('a yes from anyone but the verified owner is refused (D31)', () => {
    const stateDir = dir();
    const writeConsent = vi.fn();
    expect(recordWizardAnswer({ stateDir, answer: 'yes', principal: 'person:member', isVerifiedOwner: isOwner, googleAccount: ACCOUNT, tap: 'approve', agentId: AGENT, writeConsent })).toEqual({ ok: false, reason: 'not-owner' });
    expect(writeConsent).not.toHaveBeenCalled();
    expect(readAskRecord(stateDir)).toBeNull();
  });
});

describe('D31/D52 — profile identity; D76 — no dropped-key receipts', () => {
  it('the profile\'s signed-in identity must equal the bound account (case-insensitive)', () => {
    expect(checkProfileIdentity('Owner@Example.com', ACCOUNT)).toEqual({ ok: true });
    expect(checkProfileIdentity('someone@example.com', ACCOUNT)).toEqual({ ok: false, repair: { kind: 'resign-profile-as-recorded', expected: ACCOUNT, found: 'someone@example.com' } });
    expect(checkProfileIdentity(null, ACCOUNT)).toMatchObject({ ok: false });
    expect(checkProfileIdentity(ACCOUNT, null)).toMatchObject({ ok: false });
  });

  it('D76: there is no way to make a receipt for a hand-dropped key', async () => {
    const mod = await import('../../src/providers/adapters/antigravity-cli/internalKeyAsk.js');
    expect((mod as Record<string, unknown>).droppedKeyReceipt).toBeUndefined();
  });
});

describe('D53 — the wizard answer hand-off file', () => {
  /** D85: setup's binding holds only the nonce; setup's answer carries the one-time token. */
  const writeAnswer = (stateDir: string, body: Record<string, unknown>, opts: { bind?: boolean; token?: string } = {}) => {
    fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
    const bound = opts.bind === false ? null : writeInstallConsoleBinding(stateDir);
    fs.writeFileSync(path.join(stateDir, ...INTERNAL_KEY_WIZARD_ANSWER_RELATIVE.split('/')), JSON.stringify({ ...body, consoleToken: opts.token ?? bound?.token }));
    return bound;
  };

  it('a yes with the exact wording hash becomes the owner\'s receipt, once', () => {
    const stateDir = dir();
    const bound = writeAnswer(stateDir, { answer: 'yes', tap: 'approve', wordingSha256: sha256Hex(AGY_ONLY_ASK_APPROVE), googleAccount: ACCOUNT })!;
    const writeConsent = vi.fn();
    expect(applyWizardAnswerFile({ stateDir, googleAccount: null, agentId: AGENT, writeConsent, now: () => T0 })).toEqual({ applied: true, answer: 'yes' });
    // P11/P12: the principal is the install-time console bound to the setup process = the owner.
    expect(writeConsent).toHaveBeenCalledWith(expect.objectContaining({ principal: bound.principal, wordingSha256: sha256Hex(AGY_ONLY_ASK_APPROVE) }));
    expect(isInstallConsolePrincipal(stateDir, bound.principal)).toBe(true);
    expect(readAskRecord(stateDir)).toMatchObject({ via: 'wizard', googleAccount: ACCOUNT, decision: { kind: 'approved' } });
    expect(applyWizardAnswerFile({ stateDir, ownerPrincipal: OWNER, googleAccount: null, agentId: AGENT, writeConsent })).toEqual({ applied: false, reason: 'none' });
    expect(writeConsent).toHaveBeenCalledTimes(1);
  });

  it('a wording hash that is not the current question is ignored (the owner did not see it)', () => {
    const stateDir = dir();
    writeAnswer(stateDir, { answer: 'yes', tap: 'approve', wordingSha256: sha256Hex('an older question') });
    const writeConsent = vi.fn();
    expect(applyWizardAnswerFile({ stateDir, ownerPrincipal: OWNER, googleAccount: ACCOUNT, agentId: AGENT, writeConsent })).toEqual({ applied: false, reason: 'wording-mismatch' });
    expect(writeConsent).not.toHaveBeenCalled();
  });

  it('an answer with no setup binding, or a wrong token, is not the owner\'s (not-bound)', () => {
    const writeConsent = vi.fn();
    const a = dir();
    writeAnswer(a, { answer: 'yes', tap: 'approve', wordingSha256: sha256Hex(AGY_ONLY_ASK_APPROVE) }, { bind: false, token: 'f'.repeat(64) });
    expect(applyWizardAnswerFile({ stateDir: a, googleAccount: ACCOUNT, agentId: AGENT, writeConsent })).toEqual({ applied: false, reason: 'not-bound' });
    const b = dir();
    writeAnswer(b, { answer: 'yes', tap: 'approve', wordingSha256: sha256Hex(AGY_ONLY_ASK_APPROVE) }, { token: '0'.repeat(64) });
    expect(applyWizardAnswerFile({ stateDir: b, googleAccount: ACCOUNT, agentId: AGENT, writeConsent })).toEqual({ applied: false, reason: 'not-bound' });
    expect(writeConsent).not.toHaveBeenCalled();
    expect(isInstallConsolePrincipal(b, 'install-console:' + '0'.repeat(32))).toBe(false);
    expect(isInstallConsolePrincipal(b, OWNER)).toBe(false);
  });

  it('a no is recorded without a receipt; a garbled file is malformed', () => {
    const stateDir = dir();
    writeAnswer(stateDir, { answer: 'no', tap: 'approve', wordingSha256: sha256Hex(AGY_ONLY_ASK_APPROVE) });
    const writeConsent = vi.fn();
    expect(applyWizardAnswerFile({ stateDir, ownerPrincipal: OWNER, googleAccount: ACCOUNT, agentId: AGENT, writeConsent })).toEqual({ applied: true, answer: 'no' });
    expect(writeConsent).not.toHaveBeenCalled();
    expect(readAskRecord(stateDir)?.decision?.kind).toBe('declined');
    const bad = dir();
    writeAnswer(bad, { answer: 'maybe' });
    expect(applyWizardAnswerFile({ stateDir: bad, ownerPrincipal: OWNER, googleAccount: ACCOUNT, agentId: AGENT, writeConsent })).toEqual({ applied: false, reason: 'malformed' });
  });

  it('D85: a record the WIZARD writes (bound nonce copied, no token) is refused; the provider gets no receipt', () => {
    const stateDir = dir();
    const bound = writeInstallConsoleBinding(stateDir);
    fs.writeFileSync(path.join(stateDir, ...INTERNAL_KEY_WIZARD_ANSWER_RELATIVE.split('/')), JSON.stringify({ answer: 'yes', tap: 'approve', wordingSha256: sha256Hex(AGY_ONLY_ASK_APPROVE), consoleNonce: bound.nonce }));
    const writeConsent = vi.fn();
    expect(applyWizardAnswerFile({ stateDir, googleAccount: ACCOUNT, agentId: AGENT, writeConsent })).toEqual({ applied: false, reason: 'not-bound' });
    expect(writeConsent).not.toHaveBeenCalled();
  });

  it('P19: setup\'s terminal capture keeps the token in memory, flushes typeahead first, and writes the consent itself (no answer file)', async () => {
    const { captureInstallConsent } = await import('../../src/providers/adapters/antigravity-cli/internalKeyAsk.js');
    const stateDir = dir();
    // a file the wizard left behind is discarded, never applied
    writeAnswer(stateDir, { answer: 'yes', tap: 'approve', wordingSha256: sha256Hex(AGY_ONLY_ASK_APPROVE) }, { token: 'a'.repeat(64) });
    const order: string[] = [];
    const beforeAsk = vi.fn(async () => { order.push('flush'); });
    const ask = vi.fn(async () => { order.push('ask'); return 'yes' as const; });
    const writeConsent = vi.fn();
    const out = await captureInstallConsent({ stateDir, googleAccount: ACCOUNT, agentId: AGENT, ask, beforeAsk, writeConsent });
    expect(order).toEqual(['flush', 'ask']);
    expect(ask).toHaveBeenCalledWith(AGY_ONLY_ASK_APPROVE);
    expect(writeConsent).toHaveBeenCalledWith(expect.objectContaining({ principal: out.principal }));
    expect(out.principal).toMatch(/^install-console:[0-9a-f]{32}$/);
    expect(isInstallConsolePrincipal(stateDir, out.principal)).toBe(true);
    expect(readAskRecord(stateDir)?.decision).toMatchObject({ kind: 'approved', principal: out.principal });
    // nothing on disk holds the token: no answer file, and the binding holds only its hash
    const f = path.join(stateDir, ...INTERNAL_KEY_WIZARD_ANSWER_RELATIVE.split('/'));
    expect(fs.existsSync(f)).toBe(false);
    const binding = fs.readFileSync(path.join(stateDir, 'state', 'agy-install-console.json'), 'utf8');
    expect(binding).not.toMatch(/[0-9a-f]{64}/);
    expect(applyWizardAnswerFile({ stateDir, googleAccount: null, agentId: AGENT, writeConsent: vi.fn() })).toEqual({ applied: false, reason: 'none' });
  });

  it('P19: a no records the decline and writes no consent', async () => {
    const { captureInstallConsent } = await import('../../src/providers/adapters/antigravity-cli/internalKeyAsk.js');
    const stateDir = dir();
    const writeConsent = vi.fn();
    const out = await captureInstallConsent({ stateDir, googleAccount: ACCOUNT, agentId: AGENT, ask: async () => 'no', writeConsent });
    expect(out).toMatchObject({ answer: 'no', receipt: null });
    expect(writeConsent).not.toHaveBeenCalled();
    expect(readAskRecord(stateDir)?.decision?.kind).toBe('declined');
  });

  it('the setup wizard skill does not ask or record the consent itself (D85)', () => {
    const skill = fs.readFileSync(path.join(process.cwd(), '.claude/skills/setup-wizard/SKILL.md'), 'utf8');
    expect(skill).not.toContain(AGY_ONLY_ASK_APPROVE);
    expect(skill).not.toMatch(/Secret Drop/i); // D76
    expect(skill).toMatch(/do not write any answer or consent file/);
  });

  it('the agy driver passes the Antigravity-only branch to the wizard only when it applies', async () => {
    const { agyOnlyStep4jContext } = await import('../../src/commands/setup-wizard/agy-driver.js');
    expect(agyOnlyStep4jContext(true)).toMatch(/Antigravity-only/);
    expect(agyOnlyStep4jContext(false)).toBe('');
    const setup = fs.readFileSync(path.join(process.cwd(), 'src/commands/setup.ts'), 'utf8');
    expect(setup).toContain('agyOnly: agyOnlyMachine');
  });
});

describe('D31 — exactly the approval records Face ID and the owner topic write', () => {
  const baseCard = { approvedBy: null, approvalValid: false, closeout: null, withdrawn: false };
  const read = (approvedBy: unknown) => workBoardAskCardPort({ createCard: vi.fn(), view: () => ({ status: 'needs-approval', card: { ...baseCard, approvedBy, approvalValid: true } }) } as never).read('x');

  it('the app\'s Face ID tap (source tap, proof presence, owner) is the yes', () => {
    expect(isFaceIdOwnerTap({ by: { kind: 'person', proof: 'presence', isOwner: true }, source: 'tap' })).toBe(true);
    expect(read({ by: { kind: 'person', personKey: 'p1', proof: 'presence', isOwner: true }, at: 'a', source: 'tap' })).toEqual({ state: 'approved', principal: 'p1', at: 'a' });
  });

  it('a console PIN tap, a non-owner tap, the owner\'s inward request, or an agent is not', () => {
    expect(read({ by: { kind: 'person', personKey: 'p1', proof: 'pin', isOwner: true }, at: 'a', source: 'tap' })).toEqual({ state: 'pending' });
    expect(read({ by: { kind: 'person', personKey: 'p2', proof: 'presence', isOwner: false }, at: 'a', source: 'tap' })).toEqual({ state: 'pending' });
    expect(read({ by: { kind: 'person', personKey: 'p1', proof: 'message' }, at: 'a', source: 'requester-message' })).toEqual({ state: 'pending' });
    expect(read({ by: { kind: 'agent' }, at: 'a', source: 'tap' })).toEqual({ state: 'pending' });
  });

  it('the source values match what the app and the console actually write', () => {
    const routesSrc = fs.readFileSync(path.join(process.cwd(), 'src/server/routes.ts'), 'utf8');
    // The routes hand on the proof of the tap; the phone's own check calls it 'presence' only after the Face ID signature.
    expect(routesSrc).toMatch(/workCardTap: async \(cardId, tap, proof, evidence\) =>[\s\S]{0,600}personKey: owner, proof, isOwner: true/);
    const phoneSrc = fs.readFileSync(path.join(process.cwd(), 'src/server/mobilePermissionsRoutes.ts'), 'utf8');
    expect(phoneSrc).toMatch(/verifyApproverPresence\([^\n]*b\.presenceSig[\s\S]{0,1400}return \{ \.\.\.c, by: 'presence' \};/);
    expect(phoneSrc).toContain('deps.workCardTap(a.target, a.tap, proof.by, evidence)');
    const store = fs.readFileSync(path.join(process.cwd(), 'src/core/WorkCardStore.ts'), 'utf8');
    expect(store).toMatch(/source: 'tap' \| 'requester-message'/);
    expect(store).toMatch(/proof: 'pin' \| 'presence'/);
  });

  const OWNER_ID = 4242;
  const ask = { askTopicId: 77, askedAt: new Date(T0).toISOString(), expiresAt: new Date(T0 + 7 * DAY).toISOString(), ownerUserId: OWNER_ID };
  const row = (over: Record<string, unknown> = {}) => ({ fromUser: true, forwarded: false, telegramUserId: OWNER_ID, topicId: 77, timestamp: new Date(T0 + DAY).toISOString(), text: 'Yes', ...over });

  it('owner topic: the verified owner\'s plain yes or no in the ask\'s topic, inside the window', () => {
    expect(readOwnerTopicAnswer({ ...ask, row: row() })).toEqual({ kind: 'yes' });
    expect(readOwnerTopicAnswer({ ...ask, row: row({ text: 'no.' }) })).toEqual({ kind: 'no' });
  });

  it('owner topic: a member, a forwarded message, another topic, outside the window, or unclear text is not an answer', () => {
    expect(readOwnerTopicAnswer({ ...ask, row: row({ telegramUserId: 999 }) })).toEqual({ kind: 'not-an-answer', why: 'not-owner' });
    expect(readOwnerTopicAnswer({ ...ask, row: row({ forwarded: true }) })).toEqual({ kind: 'not-an-answer', why: 'not-owner' });
    expect(readOwnerTopicAnswer({ ...ask, row: row({ teamPhone: true }) })).toEqual({ kind: 'not-an-answer', why: 'not-owner' });
    expect(readOwnerTopicAnswer({ ...ask, row: row({ topicId: 78 }) })).toEqual({ kind: 'not-an-answer', why: 'other-topic' });
    expect(readOwnerTopicAnswer({ ...ask, row: row({ timestamp: new Date(T0 - 1).toISOString() }) })).toEqual({ kind: 'not-an-answer', why: 'outside-window' });
    expect(readOwnerTopicAnswer({ ...ask, row: row({ timestamp: new Date(T0 + 8 * DAY).toISOString() }) })).toEqual({ kind: 'not-an-answer', why: 'outside-window' });
    expect(readOwnerTopicAnswer({ ...ask, row: row({ text: 'yes but use my other account' }) })).toEqual({ kind: 'not-an-answer', why: 'unclear' });
  });

  it('owner topic: a typed yes writes the receipt and closes the ask; not-an-answer leaves it open', () => {
    const stateDir = dir();
    const port = fakePort();
    const writeConsent = vi.fn();
    runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent, now: () => T0 });
    const open = runInternalKeyAsk({ ...base, ownerPrincipal: OWNER, ownerTopicAnswer: () => ({ kind: 'not-an-answer', why: 'not-owner' }), stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent, now: () => T0 + DAY });
    expect(open.kind).toBe('already-asked');
    expect(writeConsent).not.toHaveBeenCalled();
    const yes = runInternalKeyAsk({ ...base, ownerPrincipal: OWNER, ownerTopicAnswer: () => ({ kind: 'yes' }), stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent, now: () => T0 + DAY });
    expect(yes.kind).toBe('approved');
    expect(writeConsent).toHaveBeenCalledWith(expect.objectContaining({ principal: OWNER, wordingSha256: sha256Hex(AGY_ONLY_ASK_APPROVE) }));
  });

  it('owner topic: an owner principal that is not verified does not count', () => {
    const stateDir = dir();
    const port = fakePort();
    const writeConsent = vi.fn();
    runInternalKeyAsk({ ...base, stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent, now: () => T0 });
    const out = runInternalKeyAsk({ ...base, ownerPrincipal: 'person:member', ownerTopicAnswer: () => ({ kind: 'yes' }), stateDir, state: gapState(), googleAccount: ACCOUNT, port, writeConsent, now: () => T0 + DAY });
    expect(out.kind).toBe('already-asked');
    expect(writeConsent).not.toHaveBeenCalled();
  });
});
