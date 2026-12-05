/**
 * internalKeyAsk — the ONE owner ask an Antigravity-only agent needs (Echo
 * round-6 D17, revised by round-7 D31, D53 and D60), actually delivered.
 *
 * D53: the question is first asked inside setup-wizard step 4j as a yes/no
 * with the same text, and the consent receipt is written there
 * (recordWizardAnswer). The boot card below is sent only when the wizard was
 * skipped, or for an existing agent.
 *
 * The boot card is ONE Needs-you card: a Work Board card with an Approve step
 * (`outward: true`; closing it "Not important" is the Decline), bound to the
 * action (`create-free-gemini-key`), the Google account and a 7-day expiry.
 *   - D60: the ask is keyed AGENT-WIDE (`antigravity-internal-key-ask:<agent>`),
 *     so its card id is the same on every machine; it is deduped against the
 *     replicated Needs-you list, and only the lease holder sends it.
 *   - D31: only the VERIFIED owner's approval counts (Face ID in the app, or
 *     the authenticated owner topic). A tap by anyone else is not a yes.
 *   - An approval counts only for that action and account, until the expiry.
 *   - D53: a card that expires unanswered is recorded as NO ANSWER; a later
 *     ask happens only under the existing "asking again after a no" rule
 *     (src/recommended/reoffers.ts), exactly like a Decline.
 *
 * Also here (D31/D52): the profile identity check the agent runs before it
 * creates the key, and the owner check on a Secret-Drop key's receipt.
 *
 * Pure decisions + one small state file (`state/agy-internal-key-ask.json`,
 * 0600). The card store is injected (AskCardPort).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { cooloffMs, EVENT_FRESH_MS } from '../../../recommended/reoffers.js';
import { ANTIGRAVITY_CLI_FRAMEWORK } from '../../../core/frameworkFacts.js';
import type { InternalIntelligenceState } from '../../../core/internalProviderGap.js';
import { AGY_ONLY_DECLINE_REPLY, AGY_ONLY_ASK_APPROVE } from './internalProviderRoutes.js';

import { isOwnersOwnWords, type MaybeOwnerWords } from '../../../core/ownerWords.js';
import { consentReceiptFor, type GeminiInternalConsentReceipt } from '../../gemini-internal/internalKeyRecords.js';
import { SafeFsExecutor } from '../../../core/SafeFsExecutor.js';

export const INTERNAL_KEY_ASK_ACTION = 'create-free-gemini-key' as const;
export const INTERNAL_KEY_ASK_RELATIVE = 'state/agy-internal-key-ask.json';
/** D60: the agent-wide dedupe key (Needs-you list, card id). */
export function internalKeyAskKey(agentId: string): string {
  return `antigravity-internal-key-ask:${agentId}`;
}
/** How long one card stays open before it expires unanswered. */
export const INTERNAL_KEY_ASK_TTL_MS = 7 * 24 * 60 * 60_000;

/** D76: the only tap. The Secret Drop fallback was removed (a dropped key cannot be verified). */
export type AskTap = 'approve';

export interface InternalKeyAskRecord {
  version: 1;
  action: typeof INTERNAL_KEY_ASK_ACTION;
  cardId: string;
  generation: number;
  googleAccount: string | null;
  tap: AskTap;
  /** The exact wording on the card; its sha256 goes into the consent receipt. */
  wording: string;
  askedAt: string;
  expiresAt: string;
  /** 'no-answer' = the card expired unanswered (D53); it counts like a no for asking again. */
  decision: null | { kind: 'approved' | 'declined' | 'no-answer'; principal: string; at: string };
  /** Where the question was asked: the setup wizard (step 4j) or a boot card. */
  via?: 'wizard' | 'card';
  /** Cards delivered again after a decline (drives the 90/180/360-day cool-off). */
  reasks: number;
}

export interface AskCardInput {
  cardId: string;
  title: string;
  need: string;
  recommendation: string;
  whyYou: string;
  links: Array<{ label: string; url: string }>;
}

export type AskCardRead =
  | { state: 'pending' }
  | { state: 'approved'; principal: string; at: string }
  | { state: 'declined'; principal: string; at: string }
  | { state: 'gone' };

export interface AskCardPort {
  create(card: AskCardInput): { ok: true } | { ok: false; exists: boolean; error: string };
  read(cardId: string): AskCardRead;
}

export function internalKeyAskPath(stateDir: string): string {
  return path.join(stateDir, ...INTERNAL_KEY_ASK_RELATIVE.split('/'));
}

/** Deterministic Work Board card id (`wc_` + 16 hex), agent-wide (D60): agent + generation. */
export function askCardId(agentId: string, generation: number): string {
  const h = crypto.createHash('sha256').update(`${internalKeyAskKey(agentId)}|${generation}`).digest('hex');
  return `wc_${h.slice(0, 16)}`;
}

/** True when the boot state calls for the one ask. */
export function askNeeded(state: InternalIntelligenceState | null): boolean {
  return !!state && !state.available && state.framework === ANTIGRAVITY_CLI_FRAMEWORK
    && state.nextStep?.kind === 'ask-once';
}

/** The approval may be acted on: same action and account, approved, and not past the expiry. */
export function mayActOnApproval(rec: InternalKeyAskRecord | null, googleAccount: string | null, nowMs: number): boolean {
  if (!rec || rec.decision?.kind !== 'approved') return false;
  if (rec.action !== INTERNAL_KEY_ASK_ACTION) return false;
  if ((rec.googleAccount ?? '').toLowerCase() !== (googleAccount ?? '').toLowerCase()) return false;
  const exp = Date.parse(rec.expiresAt);
  return Number.isFinite(exp) && nowMs <= exp && Date.parse(rec.decision.at) <= exp;
}

/** The "asking again after a no" floor: a fresh problem after the no, then the cool-off. */
export function reaskAllowed(rec: InternalKeyAskRecord, problemAtMs: number | null, nowMs: number): boolean {
  if (rec.decision?.kind !== 'declined' && rec.decision?.kind !== 'no-answer') return false;
  if (problemAtMs === null) return false;
  const declinedAt = Date.parse(rec.decision.at);
  if (!(problemAtMs > declinedAt) || nowMs - problemAtMs > EVENT_FRESH_MS) return false;
  return nowMs - Date.parse(rec.askedAt) >= cooloffMs(rec.reasks + 1);
}

export function readAskRecord(stateDir: string): InternalKeyAskRecord | null {
  try {
    const v = JSON.parse(fs.readFileSync(internalKeyAskPath(stateDir), 'utf8')) as InternalKeyAskRecord;
    return v && v.version === 1 && v.action === INTERNAL_KEY_ASK_ACTION && typeof v.cardId === 'string' ? v : null;
  } catch {
    return null; // @silent-fallback-ok — no record yet (first ask)
  }
}

function writeAskRecord(stateDir: string, rec: InternalKeyAskRecord): void {
  const f = internalKeyAskPath(stateDir);
  fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(rec, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, f);
}

/** The card's text. `need` is exactly the D17 wording (hashed into the receipt). */
export function buildAskCard(cardId: string, tap: AskTap, googleAccount: string | null, expiresAt: string): AskCardInput {
  void tap;
  const wording = AGY_ONLY_ASK_APPROVE;
  const account = googleAccount ? ` on ${googleAccount}` : '';
  return {
    cardId,
    title: 'Approve a free Gemini key',
    need: wording,
    recommendation: `Approve: your agent then creates the key itself${account}. This request expires ${expiresAt.slice(0, 10)}.`,
    whyYou: 'It accepts Google AI Studio\'s terms on your Google account, so only you can say yes.',
    links: [],
  };
}

export type AskOutcome =
  | { kind: 'not-needed' }
  | { kind: 'asked'; cardId: string; generation: number }
  | { kind: 'already-asked'; cardId: string }
  | { kind: 'approved'; cardId: string; receipt: GeminiInternalConsentReceipt | null }
  /** P17: `reply` is the one line the owner hears (AGY_ONLY_DECLINE_REPLY), sent once on the decline. */
  | { kind: 'declined'; cardId: string; reply?: string }
  | { kind: 'no-answer'; cardId: string }
  | { kind: 'not-lease-holder' }
  | { kind: 'wizard-pending' }
  | { kind: 'create-failed'; error: string };

export interface InternalKeyAskDeps {
  stateDir: string;
  state: InternalIntelligenceState | null;
  /** The owner's Google account the key would be created on (null when not known yet). */
  googleAccount: string | null;
  port: AskCardPort;
  /** Store the receipt (GeminiInternalKeyRecords.writeConsent). */
  writeConsent: (r: GeminiInternalConsentReceipt) => void;
  /** D60: this agent's id (the ask is keyed agent-wide). */
  agentId: string;
  /** D60: only the lease holder sends the card. */
  isLeaseHolder: boolean;
  /** D60: the replicated Needs-you list already carries an item with this key (another machine sent it). */
  needsYouHas?: (askKey: string) => boolean;
  /** D31: is this principal the verified owner? Anyone else's tap is not a yes. */
  isVerifiedOwner: (principal: string) => boolean;
  /** D53: the boot card is sent only when the wizard was skipped, or for an existing agent. */
  bootCardAllowed: boolean;
  /**
   * D31: the owner's answer typed in the authenticated owner topic, read with
   * readOwnerTopicAnswer against the open ask (null = none yet). Counts like a tap.
   */
  ownerTopicAnswer?: (rec: InternalKeyAskRecord) => OwnerTopicAnswer | null;
  /** The verified owner's principal, written into a receipt from an owner-topic answer. */
  ownerPrincipal?: string;
  now?: () => number;
}

/**
 * Run once at boot (and safe to run again): resolve an open card's answer,
 * or create the one card when one is needed. Never creates a second card for
 * the same generation; never re-asks a no outside the re-offer floor.
 */
export function runInternalKeyAsk(d: InternalKeyAskDeps): AskOutcome {
  const now = (d.now ?? Date.now)();
  const rec = readAskRecord(d.stateDir);

  // 1) Resolve an open card first — an answer arriving after the gap closed is still recorded.
  if (rec && rec.decision === null && rec.via !== 'wizard') {
    let typed: OwnerTopicAnswer | null = null;
    try { typed = d.ownerTopicAnswer?.(rec) ?? null; } catch { typed = null; } // @silent-fallback-ok — no typed answer read; the card still answers
    if (typed && typed.kind !== 'not-an-answer' && d.ownerPrincipal && d.isVerifiedOwner(d.ownerPrincipal) && now <= Date.parse(rec.expiresAt)) {
      const at = new Date(now).toISOString();
      if (typed.kind === 'yes') {
        const receipt = consentReceiptFor(d.ownerPrincipal, rec.wording, new Date(now));
        d.writeConsent(receipt);
        writeAskRecord(d.stateDir, { ...rec, decision: { kind: 'approved', principal: d.ownerPrincipal, at } });
        return { kind: 'approved', cardId: rec.cardId, receipt };
      }
      writeAskRecord(d.stateDir, { ...rec, decision: { kind: 'declined', principal: d.ownerPrincipal, at } });
      return { kind: 'declined', cardId: rec.cardId, reply: AGY_ONLY_DECLINE_REPLY };
    }
    const r = d.port.read(rec.cardId);
    if (r.state === 'approved' && Date.parse(r.at) <= Date.parse(rec.expiresAt) && d.isVerifiedOwner(r.principal)) {
      const receipt = consentReceiptFor(r.principal, rec.wording, new Date(r.at));
      try { d.writeConsent(receipt); } catch (err) {
        // @silent-fallback-ok (logged): the decision is kept; the receipt is retried at the next run.
        console.warn(`[agy-internal-key-ask] consent receipt not stored: ${err instanceof Error ? err.message : String(err)}`);
        return { kind: 'approved', cardId: rec.cardId, receipt: null };
      }
      writeAskRecord(d.stateDir, { ...rec, decision: { kind: 'approved', principal: r.principal, at: r.at } });
      return { kind: 'approved', cardId: rec.cardId, receipt };
    }
    if (r.state === 'declined' && d.isVerifiedOwner(r.principal)) {
      writeAskRecord(d.stateDir, { ...rec, decision: { kind: 'declined', principal: r.principal, at: r.at } });
      return { kind: 'declined', cardId: rec.cardId, reply: AGY_ONLY_DECLINE_REPLY };
    }
    if (r.state !== 'gone' && now <= Date.parse(rec.expiresAt)) {
      // Pending — or answered by someone who is not the verified owner (D31), which is not an answer.
      return { kind: 'already-asked', cardId: rec.cardId };
    }
    if (now > Date.parse(rec.expiresAt)) {
      // D53: expired unanswered = recorded as no answer; a later ask only under the re-ask rule.
      writeAskRecord(d.stateDir, { ...rec, decision: { kind: 'no-answer', principal: 'nobody', at: rec.expiresAt } });
      return { kind: 'no-answer', cardId: rec.cardId };
    }
    // The card is gone before its expiry (withdrawn/removed): not an answer — one fresh card below.
  }

  if (!askNeeded(d.state)) return { kind: 'not-needed' };
  if (!d.bootCardAllowed && !rec) return { kind: 'wizard-pending' };
  if (!d.isLeaseHolder) return { kind: 'not-lease-holder' };
  const plan = d.state!.nextStep!;
  if (plan.kind !== 'ask-once') return { kind: 'not-needed' };

  if (rec?.decision?.kind === 'approved') {
    // Approved for this account: the agent acts on it; a different account needs its own yes.
    if ((rec.googleAccount ?? '').toLowerCase() === (d.googleAccount ?? '').toLowerCase()) {
      return { kind: 'approved', cardId: rec.cardId, receipt: null };
    }
  }
  let reasks = rec?.reasks ?? 0;
  if (rec?.decision?.kind === 'declined' || rec?.decision?.kind === 'no-answer') {
    // This boot found the gap again: that is the real problem the no left in place.
    if (!reaskAllowed(rec, now, now)) return { kind: rec.decision.kind === 'declined' ? 'declined' : 'no-answer', cardId: rec.cardId };
    reasks += 1;
  }

  const generation = (rec?.generation ?? 0) + (rec ? 1 : 0);
  const cardId = askCardId(d.agentId, generation);
  if (d.needsYouHas?.(internalKeyAskKey(d.agentId))) return { kind: 'already-asked', cardId };
  const expiresAt = new Date(now + INTERNAL_KEY_ASK_TTL_MS).toISOString();
  const tap: AskTap = plan.tap;
  const card = buildAskCard(cardId, tap, d.googleAccount, expiresAt);
  const created = d.port.create(card);
  if (!created.ok && !created.exists) return { kind: 'create-failed', error: created.error };
  writeAskRecord(d.stateDir, {
    version: 1, action: INTERNAL_KEY_ASK_ACTION, cardId, generation, googleAccount: d.googleAccount, tap,
    wording: card.need, askedAt: new Date(now).toISOString(), expiresAt, decision: null, reasks, via: 'card',
  });
  return created.ok ? { kind: 'asked', cardId, generation } : { kind: 'already-asked', cardId };
}

/**
 * D53: the setup wizard's step 4j asked the same question as a yes/no. Record
 * the answer and, on a yes from the verified owner, write the consent receipt
 * there. A yes from anyone else is refused (D31).
 */
export function recordWizardAnswer(d: {
  stateDir: string;
  answer: 'yes' | 'no';
  principal: string;
  isVerifiedOwner: (principal: string) => boolean;
  googleAccount: string | null;
  tap: AskTap;
  agentId: string;
  writeConsent: (r: GeminiInternalConsentReceipt) => void;
  now?: () => number;
}): { ok: true; receipt: GeminiInternalConsentReceipt | null } | { ok: false; reason: 'not-owner' } {
  if (!d.isVerifiedOwner(d.principal)) return { ok: false, reason: 'not-owner' };
  const now = (d.now ?? Date.now)();
  const at = new Date(now).toISOString();
  const wording = AGY_ONLY_ASK_APPROVE;
  let receipt: GeminiInternalConsentReceipt | null = null;
  if (d.answer === 'yes') {
    receipt = consentReceiptFor(d.principal, wording, new Date(now));
    d.writeConsent(receipt);
  }
  writeAskRecord(d.stateDir, {
    version: 1, action: INTERNAL_KEY_ASK_ACTION, cardId: askCardId(d.agentId, 0), generation: 0,
    googleAccount: d.googleAccount, tap: d.tap, wording, askedAt: at,
    expiresAt: new Date(now + INTERNAL_KEY_ASK_TTL_MS).toISOString(),
    decision: { kind: d.answer === 'yes' ? 'approved' : 'declined', principal: d.principal, at }, reasks: 0, via: 'wizard',
  });
  return { ok: true, receipt };
}

/**
 * The wizard's hand-off file (D53). Setup step 4j runs inside the engine
 * session before the server exists, so it writes the person's yes/no here
 * with the sha256 of the exact text it showed; the server applies it once at
 * boot (applyWizardAnswerFile). The person at setup is the owner by
 * construction (they are creating the agent), so the server applies it with
 * the owner principal; a file whose wording hash does not match the current
 * ask text is ignored (the person did not see this question).
 */
export const INTERNAL_KEY_WIZARD_ANSWER_RELATIVE = 'state/agy-internal-key-wizard-answer.json';

/**
 * Round 8 (P11/P12) as hardened by round-9 D85: the install-time console is a
 * consent principal, and the consent is captured by DETERMINISTIC CODE in
 * setup.ts — a terminal yes/no AFTER the wizard session has exited
 * (captureInstallConsent), never by the wizard. setup.ts then:
 *   1. deletes any answer/binding file already present (a wizard could have
 *      written one);
 *   2. makes a one-time TOKEN held only in its own memory, and writes the
 *      binding with only nonce = sha256(token)[0..32];
 *   3. writes the answer with the token and the sha256 of the exact wording.
 * applyWizardAnswerFile accepts only an answer whose token hashes to the bound
 * nonce. A wizard-written answer (no token, or the old `consoleNonce` field) is
 * refused (`not-bound`), so no receipt exists and the provider does not run.
 * The applied file is kept without the token.
 */
export const INSTALL_CONSOLE_BINDING_RELATIVE = 'state/agy-install-console.json';
export const INSTALL_CONSOLE_PRINCIPAL_PREFIX = 'install-console:';

export function installConsoleNonceOf(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex').slice(0, 32);
}

export function writeInstallConsoleBinding(stateDir: string, opts: { pid?: number; now?: () => number; token?: string } = {}): { nonce: string; principal: string; token: string } {
  const token = opts.token ?? crypto.randomBytes(32).toString('hex');
  const nonce = installConsoleNonceOf(token);
  const f = path.join(stateDir, ...INSTALL_CONSOLE_BINDING_RELATIVE.split('/'));
  fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ nonce, pid: opts.pid ?? process.pid, startedAt: new Date((opts.now ?? Date.now)()).toISOString() }, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, f);
  return { nonce, principal: `${INSTALL_CONSOLE_PRINCIPAL_PREFIX}${nonce}`, token };
}

/**
 * D85 + round-10 P19 + D112: the terminal capture, run by setup.ts after the
 * wizard exits. `beforeAsk` flushes any typeahead from the terminal (so a
 * keystroke queued during the wizard cannot answer); `ask` shows the exact
 * wording and returns the person's yes/no.
 *
 * The one-time token is held IN MEMORY ONLY: only its hash (the nonce) is
 * written, to the binding file, and this process applies the answer itself:
 * a yes writes the consent receipt (principal `install-console:<nonce>`, the
 * wording's hash inside) through `writeConsent` (production: the vault record
 * beside the key) and the ask record. Nothing else is done at setup (D112):
 * the AI Studio key is created at the server's first boot, once the server,
 * the External Operation gate and the browser profile registry are running.
 * No answer file is written, so there is nothing on disk to forge or replay.
 */
export async function captureInstallConsent(d: {
  stateDir: string;
  googleAccount: string | null;
  agentId: string;
  ask: (question: string) => Promise<'yes' | 'no'>;
  writeConsent: (r: GeminiInternalConsentReceipt) => void;
  beforeAsk?: () => Promise<void> | void;
  now?: () => number;
}): Promise<{ answer: 'yes' | 'no'; principal: string; receipt: GeminiInternalConsentReceipt | null }> {
  const answerFile = path.join(d.stateDir, ...INTERNAL_KEY_WIZARD_ANSWER_RELATIVE.split('/'));
  const bindingFile = path.join(d.stateDir, ...INSTALL_CONSOLE_BINDING_RELATIVE.split('/'));
  for (const f of [answerFile, bindingFile]) { try { SafeFsExecutor.safeUnlinkSync(f, { operation: 'antigravity-cli/internalKeyAsk:captureInstallConsent:clear-stale' }); } catch { /* @silent-fallback-ok — nothing there */ } }
  await d.beforeAsk?.();
  const answer = await d.ask(AGY_ONLY_ASK_APPROVE);
  const token = crypto.randomBytes(32).toString('hex'); // memory only
  const bound = writeInstallConsoleBinding(d.stateDir, { token, ...(d.now ? { now: d.now } : {}) });
  const out = recordWizardAnswer({
    stateDir: d.stateDir, answer, principal: bound.principal,
    // This process holds the token: the principal is verified against it, not against a file.
    isVerifiedOwner: (p) => p === `${INSTALL_CONSOLE_PRINCIPAL_PREFIX}${installConsoleNonceOf(token)}` && isInstallConsolePrincipal(d.stateDir, p),
    googleAccount: d.googleAccount, tap: 'approve', agentId: d.agentId, writeConsent: d.writeConsent,
    ...(d.now ? { now: d.now } : {}),
  });
  if (!out.ok) throw new Error('the install console could not be verified, so no answer was recorded');
  return { answer, principal: bound.principal, receipt: out.receipt };
}

function readInstallConsoleNonce(stateDir: string): string | null {
  try {
    const r = JSON.parse(fs.readFileSync(path.join(stateDir, ...INSTALL_CONSOLE_BINDING_RELATIVE.split('/')), 'utf8')) as { nonce?: unknown };
    return typeof r.nonce === 'string' && /^[0-9a-f]{32}$/.test(r.nonce) ? r.nonce : null;
  } catch { return null; } // @silent-fallback-ok — no binding: no install-console principal
}

/** True when `principal` is the install-time console bound by this agent's setup (the owner). */
export function isInstallConsolePrincipal(stateDir: string, principal: string): boolean {
  if (!principal.startsWith(INSTALL_CONSOLE_PRINCIPAL_PREFIX)) return false;
  const nonce = readInstallConsoleNonce(stateDir);
  return nonce !== null && principal === `${INSTALL_CONSOLE_PRINCIPAL_PREFIX}${nonce}`;
}

export function applyWizardAnswerFile(d: {
  stateDir: string;
  /** Unused since round 8: the principal is the bound install console. Kept so callers need not change. */
  ownerPrincipal?: string;
  googleAccount: string | null;
  agentId: string;
  writeConsent: (r: GeminiInternalConsentReceipt) => void;
  now?: () => number;
}): { applied: false; reason: 'none' | 'malformed' | 'wording-mismatch' | 'not-bound' } | { applied: true; answer: 'yes' | 'no' } {
  const f = path.join(d.stateDir, ...INTERNAL_KEY_WIZARD_ANSWER_RELATIVE.split('/'));
  let raw: unknown;
  try { raw = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (err) {
    return { applied: false, reason: (err as NodeJS.ErrnoException)?.code === 'ENOENT' ? 'none' : 'malformed' }; // @silent-fallback-ok — no wizard answer
  }
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const answer = r.answer === 'yes' || r.answer === 'no' ? r.answer : null;
  const tap: AskTap = 'approve';
  if (!answer || typeof r.wordingSha256 !== 'string') return { applied: false, reason: 'malformed' };
  const wording = AGY_ONLY_ASK_APPROVE;
  if (r.wordingSha256 !== crypto.createHash('sha256').update(wording, 'utf8').digest('hex')) return { applied: false, reason: 'wording-mismatch' };
  // D85: only setup's token proves the console; a nonce alone (readable by anything) does not.
  const nonce = readInstallConsoleNonce(d.stateDir);
  if (!nonce || typeof r.consoleToken !== 'string' || installConsoleNonceOf(r.consoleToken) !== nonce) return { applied: false, reason: 'not-bound' };
  const principal = `${INSTALL_CONSOLE_PRINCIPAL_PREFIX}${nonce}`;
  const out = recordWizardAnswer({
    stateDir: d.stateDir, answer, principal, isVerifiedOwner: (p) => isInstallConsolePrincipal(d.stateDir, p),
    googleAccount: typeof r.googleAccount === 'string' ? r.googleAccount : d.googleAccount, tap, agentId: d.agentId,
    writeConsent: d.writeConsent, ...(d.now ? { now: d.now } : {}),
  });
  if (!out.ok) return { applied: false, reason: 'malformed' };
  const { consoleToken: _token, ...kept } = r;
  void _token;
  fs.writeFileSync(`${f}.applied`, JSON.stringify(kept, null, 2) + '\n', { mode: 0o600 });
  SafeFsExecutor.safeUnlinkSync(f, { operation: 'antigravity-cli/internalKeyAsk:apply-answer:consume' });
  return { applied: true, answer };
}

/**
 * D31/D52: before creating the key, the browser profile's signed-in Google
 * identity must equal the account the approval is bound to. A mismatch is
 * refused and goes to the repair queue: the agent re-signs the profile in as
 * the RECORDED identity (self-heal); the owner hears only of a physical step.
 */
export type ProfileIdentityCheck =
  | { ok: true }
  | { ok: false; repair: { kind: 'resign-profile-as-recorded'; expected: string; found: string | null } };
export function checkProfileIdentity(signedInAccount: string | null | undefined, boundAccount: string | null | undefined): ProfileIdentityCheck {
  const norm = (v: string | null | undefined): string => (v ?? '').trim().toLowerCase();
  if (!norm(boundAccount)) return { ok: false, repair: { kind: 'resign-profile-as-recorded', expected: '', found: signedInAccount ?? null } };
  if (norm(signedInAccount) === norm(boundAccount)) return { ok: true };
  return { ok: false, repair: { kind: 'resign-profile-as-recorded', expected: boundAccount!.trim(), found: signedInAccount ?? null } };
}


/** The slice of WorkBoardService this port uses. */
export interface WorkBoardLike {
  createCard(
    p: { kind: 'agent'; server?: true },
    input: Record<string, unknown>,
    serverCard?: { cardId: string; counted?: boolean },
  ): { ok: true } | { ok: false; status: number; error: string };
  view(cardId: string): {
    status: string;
    card: {
      approvedBy: { by: { kind: string; personKey?: string; proof?: string; isOwner?: boolean }; at: string; source: string } | null;
      approvalValid: boolean;
      closeout: { as: string; by: { kind: string; personKey?: string; proof?: string; isOwner?: boolean }; at: string } | null;
      withdrawn: boolean;
    };
  } | null;
}

/** True for the Face ID approval record (D31). */
export function isFaceIdOwnerTap(a: { by: { kind: string; proof?: string; isOwner?: boolean }; source: string }): boolean {
  return a.source === 'tap' && a.by.kind === 'person' && a.by.proof === 'presence' && a.by.isOwner !== false;
}

/**
 * D31: the yes/no answered in the AUTHENTICATED OWNER TOPIC. Counts only when the
 * stored message row is the owner's own words (isOwnersOwnWords: never forwarded,
 * never a team member, the verified owner's Telegram id or the owner's app), it
 * arrived in the topic where the ask was posted, after the ask, and before the
 * expiry; and its text is a plain yes or no. Anything else is not an answer.
 */
export type OwnerTopicAnswer = { kind: 'yes' | 'no' } | { kind: 'not-an-answer'; why: 'not-owner' | 'other-topic' | 'outside-window' | 'unclear' };
export function readOwnerTopicAnswer(input: {
  row: MaybeOwnerWords & { text?: string; timestamp?: string; topicId?: number };
  ownerUserId: number | undefined;
  askTopicId: number;
  askedAt: string;
  expiresAt: string;
}): OwnerTopicAnswer {
  const r = input.row;
  if (!isOwnersOwnWords(r, input.ownerUserId)) return { kind: 'not-an-answer', why: 'not-owner' };
  if (r.topicId !== input.askTopicId) return { kind: 'not-an-answer', why: 'other-topic' };
  const at = Date.parse(r.timestamp ?? '');
  if (!Number.isFinite(at) || at < Date.parse(input.askedAt) || at > Date.parse(input.expiresAt)) return { kind: 'not-an-answer', why: 'outside-window' };
  const t = (r.text ?? '').trim().toLowerCase().replace(/[.!\s]+$/, '');
  if (/^(yes|y|approve|approved|ok|okay|1)$/.test(t)) return { kind: 'yes' };
  if (/^(no|n|decline|declined|not now|2)$/.test(t)) return { kind: 'no' };
  return { kind: 'not-an-answer', why: 'unclear' };
}

/** Adapt the in-process Work Board (`_workBoardRuntime.svc`) to the ask port. */
export function workBoardAskCardPort(svc: WorkBoardLike): AskCardPort {
  return {
    create(card) {
      const r = svc.createCard({ kind: 'agent' }, {
        title: card.title,
        need: card.need,
        recommendation: card.recommendation,
        whyYou: card.whyYou,
        doneWhen: [{ id: 'd1', text: 'The owner approved or declined' }],
        carrier: 'owner',
        // Accepts outside terms on the owner's account: keeps the Approve step.
        outward: true,
        ...(card.links.length > 0 ? { links: card.links } : {}),
      }, { cardId: card.cardId });
      if (r.ok) return { ok: true };
      return { ok: false, exists: r.error === 'card-exists', error: r.error };
    },
    read(cardId) {
      const v = svc.view(cardId);
      if (!v) return { state: 'gone' };
      const c = v.card;
      // D31: exactly the record the app's Face ID approval writes (WorkCardStore By, routes.ts
      // workCardTap / phoneWorkCards OWNER_BY_PHONE): source 'tap', a person, proof 'presence',
      // stamped isOwner by the server. A console PIN tap ('pin') and the owner's own request
      // ('requester-message', inward cards only) are not this card's yes.
      if (c.approvedBy && c.approvalValid && isFaceIdOwnerTap(c.approvedBy)) {
        return { state: 'approved', principal: c.approvedBy.by.personKey ?? 'owner', at: c.approvedBy.at };
      }
      if (c.closeout && c.closeout.as === 'not-important' && c.closeout.by.kind === 'person') {
        return { state: 'declined', principal: c.closeout.by.personKey ?? 'owner', at: c.closeout.at };
      }
      if (c.withdrawn || v.status === 'removed') return { state: 'gone' };
      return { state: 'pending' };
    },
  };
}
