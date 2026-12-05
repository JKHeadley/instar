/**
 * The internal Gemini key at boot, for an Antigravity-only agent (helper A, wave 2:
 * requests-D A4, A9, A11, A12, A14, A20, A21).
 *
 *  - A12: who counts as the verified owner for the key's consent: the owner's person
 *    key (or 'owner' on a single-owner agent), or setup's bound install console.
 *  - A4 / A11: the one ask, run at boot and hourly, resolved by the app's Face ID tap
 *    or a plain yes/no typed in the owner's topic.
 *  - A14 (D78/D87): adopt the Google browser profile setup handed over.
 *  - A20 (D112) / D77: once a valid consent exists and no key is in the vault, the agent
 *    creates a key in a NEW AI Studio project with no billing, in the owner's own normal
 *    Chrome profile, through the External Operation gate. Never inside setup.
 *  - A21 (P24): the key's provenance is recorded right after it lands in the vault and
 *    before the first tier read.
 *  - A9: the AI Studio tier verifier (hourly; the lease holder reads).
 *
 * Nothing here reads, copies or reuses agy's OAuth token (Google terms clause 6). The
 * key it makes is an ordinary Gemini API key the owner approved; it is never logged.
 */
/*
 * RULE 3.1 RATIONALE (JSON.parse of the browser helper's page text while creating the internal Gemini key, and of setup's handed-over profile record):
 * - Criticality: Moderate: a wrong read could fail key creation; it cannot create a paid key, because the tier reader must verify 'Free tier' before the key runs.
 * - Frequency: boot plus hourly while consent is pending.
 * - Stability: Unstable: AI Studio's pages are a private surface.
 * - Fallback: a parse failure returns null, so no key is stored and the ask stays open.
 * - Verdict: deterministic; fails closed.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import {
  applyWizardAnswerFile,
  isInstallConsolePrincipal,
  internalKeyAskKey,
  mayActOnApproval,
  readAskRecord,
  readOwnerTopicAnswer,
  runInternalKeyAsk,
  workBoardAskCardPort,
  type AskOutcome,
  type InternalKeyAskRecord,
  type OwnerTopicAnswer,
  type WorkBoardLike,
} from './internalKeyAsk.js';
import {
  AI_STUDIO_API_KEYS_URL,
  AI_STUDIO_ORIGIN,
  AiStudioTierVerifier,
  aiStudioKeysPageReady,
  aiStudioPageSignedOut,
  parseAiStudioKeysPage,
  type AiStudioPagePort,
} from '../../gemini-internal/aiStudioTierReader.js';
import type { BrowserProfileMutex, ProfileRegistryLike } from './quotaReader.js';
import { resolveAntigravityProfile } from './quotaReader.js';
import type { InternalIntelligenceState } from '../../../core/internalProviderGap.js';
import type { MaybeOwnerWords } from '../../../core/ownerWords.js';
import { describeFailureSafely } from '../../../core/safeErrorDetail.js';

// ── A12: the verified owner ───────────────────────────────────────────────────

/**
 * D31 + P11/P12: a consent principal counts when it is the owner's person key (or
 * 'owner' when the agent has no person registry), or setup's bound install console.
 */
export function agyInternalKeyOwnerCheck(stateDir: string, ownerPersonKey: () => string | null): (principal: string) => boolean {
  return (principal) => {
    if (typeof principal !== 'string' || !principal) return false;
    if (isInstallConsolePrincipal(stateDir, principal)) return true;
    let owner: string | null = null;
    try { owner = ownerPersonKey(); } catch { owner = null; } // @silent-fallback-ok — an unreadable registry falls back to the single-owner principal
    return owner ? principal === owner : principal === 'owner';
  };
}

// ── A11: the owner-topic answer ───────────────────────────────────────────────

export type OwnerTopicRow = MaybeOwnerWords & { text?: string; timestamp?: string; topicId?: number | null };

/** The newest row in the topic after the ask, read as a yes/no (null when none counts). */
export function ownerTopicAnswerFrom(rows: readonly OwnerTopicRow[], rec: InternalKeyAskRecord, askTopicId: number, ownerUserId: number | undefined): OwnerTopicAnswer | null {
  const askedAt = Date.parse(rec.askedAt);
  const after = rows
    .filter((r) => r.fromUser === true && Date.parse(r.timestamp ?? '') >= askedAt)
    .sort((a, b) => Date.parse(b.timestamp ?? '') - Date.parse(a.timestamp ?? ''));
  for (const row of after) {
    const a = readOwnerTopicAnswer({ row: { ...row, topicId: row.topicId ?? undefined }, ownerUserId, askTopicId, askedAt: rec.askedAt, expiresAt: rec.expiresAt });
    if (a.kind !== 'not-an-answer') return a;
    if (a.why === 'unclear') return null; // the owner's newest words are not a yes/no: no answer yet
  }
  return null;
}

// ── A20 / D77: creating the key in AI Studio ──────────────────────────────────

type Exec = (file: string, args: string[], timeoutMs: number) => Promise<{ code: number; stdout: string; stderr: string }>;
const defaultExec: Exec = (file, args, timeoutMs) => new Promise((resolve) => {
  execFile(file, args, { timeout: timeoutMs, maxBuffer: 2 * 1024 * 1024 }, (err, stdout, stderr) => {
    const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0;
    resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
  });
});

/** A full Gemini API key as AI Studio shows it once, right after creation. */
export const AI_STUDIO_FULL_KEY_RE = /\bAIza[0-9A-Za-z_-]{35}\b/g;

/** Every full key visible in the page text (a fresh key is the one not seen before). */
export function fullKeysIn(text: string): string[] {
  return [...new Set(text.match(AI_STUDIO_FULL_KEY_RE) ?? [])];
}

/** The page's own "create a key" control, clicked by its visible text (never by position). */
export const AI_STUDIO_CLICK_CREATE_JS =
  "(()=>{const b=[...document.querySelectorAll('button,[role=button],a')].find(e=>/create api key/i.test((e.innerText||'').trim()));if(!b)return 'none';b.click();return 'clicked';})()";
/** In the create dialog: a key in a NEW project (a new project has no billing). */
export const AI_STUDIO_CLICK_NEW_PROJECT_JS =
  "(()=>{const b=[...document.querySelectorAll('button,[role=button],[role=option],li,a')].find(e=>/(in )?(a )?new project/i.test((e.innerText||'').trim()));if(!b)return 'none';b.click();return 'clicked';})()";

export type KeyCreateResult =
  | { ok: true; projectId: string | null }
  | { ok: false; reason: 'gate-refused' | 'no-profile' | 'browser-unavailable' | 'browser-failed' | 'signed-out' | 'no-create-button' | 'no-key-shown' | 'store-failed'; detail?: string };

export interface AiStudioKeyCreatorDeps {
  agentHome: string;
  /** The External Operation gate: an external WRITE on the owner's Google account. 'proceed' to go on. */
  evaluateWrite: (description: string) => Promise<'proceed' | 'refuse'>;
  /** Store the key in the vault as gemini_api_key_internal (never logged). */
  storeKey: (key: string) => void;
  exec?: Exec;
  sleep?: (ms: number) => Promise<void>;
  platform?: NodeJS.Platform;
  renderTimeoutMs?: number;
  log?: (line: string) => void;
}

/**
 * D77/D112: create a key in a new AI Studio project (no billing) in the owner's own
 * normal Chrome profile. Text-driven clicks ("Create API key", "... new project"); the
 * new key is read from the page (the one full key not shown before), stored in the
 * vault, and the project id is read back from the keys list.
 */
export class AiStudioKeyCreator {
  private readonly exec: Exec;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly dir: string;
  constructor(private readonly d: AiStudioKeyCreatorDeps) {
    this.exec = d.exec ?? defaultExec;
    this.sleep = d.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.dir = path.join(d.agentHome, '.instar', 'scripts', 'browser');
  }

  async create(profileId: string, googleAccount: string): Promise<KeyCreateResult> {
    if ((this.d.platform ?? process.platform) !== 'darwin') return { ok: false, reason: 'browser-unavailable', detail: 'the normal-Chrome driver runs on macOS only' };
    const script = (n: string) => path.join(this.dir, n);
    if (!fs.existsSync(script('chrome-launch.sh')) || !fs.existsSync(script('chrome-js.sh'))) return { ok: false, reason: 'browser-unavailable', detail: 'normal-Chrome scripts are not installed' };
    const verdict = await this.d.evaluateWrite(`Create a Google AI Studio API key in a new project with no billing, on ${googleAccount} (the owner approved this once).`);
    if (verdict !== 'proceed') return { ok: false, reason: 'gate-refused' };
    const launch = await this.exec(script('chrome-launch.sh'), ['--purpose', 'create the free Gemini key', '--ttl-minutes', '10', profileId, AI_STUDIO_API_KEYS_URL], 30_000);
    if (launch.code !== 0) return { ok: false, reason: 'browser-failed', detail: 'launch failed' };
    const openedHere = !/already running/.test(launch.stdout);
    try {
      const read = async (): Promise<string | null> => {
        const r = await this.exec(script('chrome-js.sh'), [profileId, '--read-page', AI_STUDIO_ORIGIN, '0'], 20_000);
        if (r.code !== 0) return null;
        try { const p = JSON.parse(r.stdout.trim()) as { text?: unknown }; return typeof p.text === 'string' ? p.text : null; } catch { return null; } // @silent-fallback-ok — retried below
      };
      const deadline = Date.now() + (this.d.renderTimeoutMs ?? 45_000);
      let page: string | null = null;
      while (Date.now() < deadline) {
        await this.sleep(3_000);
        page = await read();
        if (page && (aiStudioKeysPageReady(page) || aiStudioPageSignedOut(page))) break;
      }
      if (!page) return { ok: false, reason: 'browser-failed', detail: 'the keys page did not render' };
      if (aiStudioPageSignedOut(page)) return { ok: false, reason: 'signed-out' };
      const before = new Set(fullKeysIn(page));
      const click = async (js: string) => (await this.exec(script('chrome-js.sh'), [profileId, js, AI_STUDIO_ORIGIN], 20_000)).stdout.trim();
      if (!/clicked/.test(await click(AI_STUDIO_CLICK_CREATE_JS))) return { ok: false, reason: 'no-create-button' };
      await this.sleep(2_000);
      await click(AI_STUDIO_CLICK_NEW_PROJECT_JS); // absent when AI Studio makes the project itself
      let key: string | null = null;
      const keyDeadline = Date.now() + 60_000;
      while (!key && Date.now() < keyDeadline) {
        await this.sleep(3_000);
        const t = await read();
        key = t ? fullKeysIn(t).find((k) => !before.has(k)) ?? null : null;
      }
      if (!key) return { ok: false, reason: 'no-key-shown' };
      try { this.d.storeKey(key); } catch (err) { return { ok: false, reason: 'store-failed', detail: describeFailureSafely(err) }; }
      // The keys list names the new key's project (masked key tail + project id).
      let projectId: string | null = null;
      for (let i = 0; i < 5 && !projectId; i++) {
        await this.sleep(3_000);
        const t = await read();
        const parsed = t ? parseAiStudioKeysPage(t, key, googleAccount) : null;
        if (parsed?.kind === 'ok') projectId = parsed.projectId;
      }
      this.d.log?.(`[agy-internal-key] created a key in AI Studio for ${googleAccount}${projectId ? ` (project ${projectId})` : ''}`);
      return { ok: true, projectId };
    } finally {
      if (openedHere && fs.existsSync(script('chrome-close.sh'))) await this.exec(script('chrome-close.sh'), [profileId], 30_000).catch(() => undefined);
    }
  }
}

// ── A14: adopt setup's Google browser profile ─────────────────────────────────

export interface ProfileAdoptRegistry {
  listProfiles(): Array<{ id: string; accounts?: Array<{ service: string; identity: string }> }>;
  createProfile(input: { id: string; description?: string }): unknown;
  assignAccount(profileId: string, input: { service: string; identity: string; owner: 'agent' | 'operator'; note?: string }): unknown;
}

export type ProfileAdoptResult =
  | { kind: 'adopted'; profileId: string; identity: string }
  | { kind: 'already'; profileId: string }
  | { kind: 'none' }
  | { kind: 'handover-failed' }
  | { kind: 'no-identity'; profileId: string };

/**
 * D78/D87: setup renamed the profile folder to `google-<agentId>` before the first boot.
 * Register it (service google, identity = the signed-in email from the ask record or
 * setup's answer), once. A failed hand-over marker means the slot needs a fresh sign-in
 * (the caller raises the slot-1 sign-in item) and nothing is adopted.
 */
export function adoptSetupGoogleProfile(d: { stateDir: string; agentId: string; registry: ProfileAdoptRegistry; identity: string | null }): ProfileAdoptResult {
  if (fs.existsSync(path.join(d.stateDir, 'state', 'agy-slot-handover-failed'))) return { kind: 'handover-failed' };
  const profileId = `google-${d.agentId}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 64);
  const dir = path.join(d.stateDir, 'state', 'playwright-profiles', profileId);
  if (!fs.existsSync(dir)) return { kind: 'none' };
  const existing = d.registry.listProfiles().find((p) => p.id === profileId);
  if (existing && (existing.accounts ?? []).some((a) => a.service === 'google')) return { kind: 'already', profileId };
  if (!d.identity) return { kind: 'no-identity', profileId };
  if (!existing) d.registry.createProfile({ id: profileId, description: "The owner's Google account (set up during install)" });
  // The owner's own Google account, operated by the agent with the owner's consent.
  d.registry.assignAccount(profileId, { service: 'google', identity: d.identity, owner: 'operator', note: 'adopted from setup (D78)' });
  return { kind: 'adopted', profileId, identity: d.identity };
}

/** The signed-in Google account setup recorded (ask record, else the applied wizard answer). */
export function setupGoogleAccount(stateDir: string): string | null {
  const rec = readAskRecord(stateDir);
  if (rec?.googleAccount) return rec.googleAccount;
  for (const f of ['agy-internal-key-wizard-answer.json.applied', 'agy-internal-key-wizard-answer.json']) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(stateDir, 'state', f), 'utf8')) as { googleAccount?: unknown };
      if (typeof raw.googleAccount === 'string' && raw.googleAccount.includes('@')) return raw.googleAccount;
    } catch { /* @silent-fallback-ok — no answer file */ }
  }
  return null;
}

// ── the boot runner ───────────────────────────────────────────────────────────

export interface InternalKeyBootDeps {
  stateDir: string;
  agentId: string;
  agentHome: string;
  records: {
    readConsent(): unknown;
    writeConsent(r: never): unknown;
    readVerification(): ReturnType<ConstructorParameters<typeof AiStudioTierVerifier>[0]['records']['readVerification']>;
    recordVerification(input: { key: string; projectId: string; tier: 'free' | 'paid' | 'unknown'; googleAccount: string | null }): unknown;
    recordProvenance(input: { key: string; projectId: string; googleAccount: string | null }): unknown;
  };
  readKey: () => string | null;
  writeKey: (key: string) => void;
  state: () => InternalIntelligenceState | null;
  workBoard: () => WorkBoardLike | null;
  isLeaseHolder: () => boolean;
  needsYouHas?: (askKey: string) => boolean;
  ownerPersonKey: () => string | null;
  ownerUserId: () => number | undefined;
  askTopicId: () => number | null;
  topicRows: (topicId: number) => readonly OwnerTopicRow[];
  registry: ProfileRegistryLike & ProfileAdoptRegistry;
  pages: AiStudioPagePort;
  profileMutex?: BrowserProfileMutex;
  evaluateWrite: (description: string) => Promise<'proceed' | 'refuse'>;
  /** D53: the boot card only when setup's wizard was skipped or for an existing agent. */
  bootCardAllowed: boolean;
  /** One owner line (the decline reply, P17), deduped by key. */
  ownerLine?: (text: string, key: string) => void;
  /** D77 still-paid / D52 wrong identity: the repair record (signal; never a Needs-you item). */
  repair: (kind: 'still-paid' | 'wrong-identity' | 'key-create-failed' | 'slot-signin', detail: string) => void;
  /** D77: the /capabilities note (AGY_ONLY_PAID_TIER_CAPABILITY_NOTE). */
  setPaidTierNote?: (on: boolean) => void;
  creator?: AiStudioKeyCreator;
  now?: () => number;
  log?: (line: string) => void;
}

export class AgyInternalKeyBoot {
  readonly verifier: AiStudioTierVerifier;
  readonly isVerifiedOwner: (principal: string) => boolean;
  private readonly creator: AiStudioKeyCreator;
  private timer: NodeJS.Timeout | null = null;
  private creating: Promise<KeyCreateResult> | null = null;
  private lastAsk: AskOutcome | null = null;
  private declineSent = new Set<string>();

  constructor(private readonly d: InternalKeyBootDeps) {
    this.isVerifiedOwner = agyInternalKeyOwnerCheck(d.stateDir, d.ownerPersonKey);
    this.creator = d.creator ?? new AiStudioKeyCreator({
      agentHome: d.agentHome,
      evaluateWrite: d.evaluateWrite,
      storeKey: d.writeKey,
      ...(d.log ? { log: d.log } : {}),
    });
    this.verifier = new AiStudioTierVerifier({
      readKey: d.readKey,
      records: d.records as never,
      googleAccount: () => this.googleAccount(),
      registry: d.registry,
      pages: d.pages,
      ...(d.profileMutex ? { profileMutex: d.profileMutex } : {}),
      stateDir: d.stateDir,
      isLeaseHolder: d.isLeaseHolder,
      // D77: one retry in a fresh no-billing project (the new key gets its own provenance).
      createFreshProject: async () => {
        const r = await this.createKey('d77-retry');
        return r.ok ? { ok: true } : { ok: false, reason: r.reason };
      },
      onStillPaid: (info) => {
        d.setPaidTierNote?.(true);
        d.repair('still-paid', `the internal Gemini key's project ${info.projectId} is on a paid tier even after a fresh project`);
      },
      onWrongIdentity: (info) => d.repair('wrong-identity', `the AI Studio page shows ${info.found.join(', ')}, expected ${info.expected ?? 'the recorded account'}`),
      logger: { log: (m) => d.log?.(m), warn: (m) => d.log?.(m) },
    });
  }

  googleAccount(): string | null {
    return readAskRecord(this.d.stateDir)?.googleAccount ?? setupGoogleAccount(this.d.stateDir);
  }

  /** Boot: profile adoption, setup's consent, the ask, key creation, the hourly tick. */
  async start(): Promise<void> {
    try {
      const adopt = adoptSetupGoogleProfile({ stateDir: this.d.stateDir, agentId: this.d.agentId, registry: this.d.registry, identity: this.googleAccount() });
      if (adopt.kind === 'handover-failed') this.d.repair('slot-signin', 'setup could not hand the Antigravity slot over; slot 1 needs a fresh sign-in');
      else if (adopt.kind === 'adopted') this.d.log?.(`[agy-internal-key] adopted setup's Google browser profile ${adopt.profileId}`);
    } catch (err) {
      this.d.log?.(`[agy-internal-key] profile adoption skipped: ${err instanceof Error ? err.message : String(err)}`);
    }
    try {
      applyWizardAnswerFile({ stateDir: this.d.stateDir, googleAccount: this.googleAccount(), agentId: this.d.agentId, writeConsent: (r) => { this.d.records.writeConsent(r as never); } });
    } catch (err) {
      this.d.log?.(`[agy-internal-key] setup answer not applied: ${err instanceof Error ? err.message : String(err)}`);
    }
    await this.tick();
    this.verifier.start();
    this.timer = setInterval(() => { void this.tick().catch(() => undefined); }, 60 * 60_000);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.verifier.stop();
  }

  last(): AskOutcome | null { return this.lastAsk; }

  /** One pass: resolve or send the ask; with a valid consent and no key, create the key. */
  async tick(): Promise<AskOutcome | null> {
    const board = this.d.workBoard();
    if (board) {
      const askTopic = this.d.askTopicId();
      try {
        this.lastAsk = runInternalKeyAsk({
          stateDir: this.d.stateDir,
          state: this.d.state(),
          googleAccount: this.googleAccount(),
          port: workBoardAskCardPort(board),
          writeConsent: (r) => { this.d.records.writeConsent(r as never); },
          agentId: this.d.agentId,
          isLeaseHolder: this.d.isLeaseHolder(),
          ...(this.d.needsYouHas ? { needsYouHas: this.d.needsYouHas } : {}),
          isVerifiedOwner: this.isVerifiedOwner,
          bootCardAllowed: this.d.bootCardAllowed,
          ...(askTopic !== null ? {
            ownerTopicAnswer: (rec: InternalKeyAskRecord) => ownerTopicAnswerFrom(this.d.topicRows(askTopic), rec, askTopic, this.d.ownerUserId()),
          } : {}),
          ...(this.d.ownerPersonKey() ? { ownerPrincipal: this.d.ownerPersonKey()! } : { ownerPrincipal: 'owner' }),
          ...(this.d.now ? { now: this.d.now } : {}),
        });
        if (this.lastAsk.kind === 'declined' && this.lastAsk.reply && !this.declineSent.has(this.lastAsk.cardId)) {
          this.declineSent.add(this.lastAsk.cardId);
          this.d.ownerLine?.(this.lastAsk.reply, `agy-internal-key-declined:${this.lastAsk.cardId}`);
        }
      } catch (err) {
        this.d.log?.(`[agy-internal-key] ask pass failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (this.consentHeld() && !this.keyPresent() && this.d.isLeaseHolder()) {
      await this.createKey('first-boot');
    }
    return this.lastAsk;
  }

  private keyPresent(): boolean {
    try { return !!this.d.readKey(); } catch { return false; } // @silent-fallback-ok — unreadable vault: treat as no key (creation re-checks)
  }

  /** A consent receipt exists AND (for a card) the approval may still be acted on. */
  private consentHeld(): boolean {
    let consent: unknown = null;
    try { consent = this.d.records.readConsent(); } catch { consent = null; } // @silent-fallback-ok — no consent read: nothing is created
    if (!consent) return false;
    const rec = readAskRecord(this.d.stateDir);
    if (rec && rec.via !== 'wizard' && rec.decision?.kind === 'approved') return mayActOnApproval(rec, this.googleAccount(), (this.d.now ?? Date.now)());
    return true; // setup's console consent (P24 phase 1) — acted on at the first boot
  }

  /** A20/D77: make the key once at a time; record its provenance; then read its tier. */
  createKey(why: 'first-boot' | 'd77-retry'): Promise<KeyCreateResult> {
    if (this.creating) return this.creating;
    const run = (async (): Promise<KeyCreateResult> => {
      const account = this.googleAccount();
      if (!account) return { ok: false, reason: 'no-profile', detail: 'no Google account recorded' };
      const prof = resolveAntigravityProfile(this.d.registry, account);
      if ('error' in prof) { this.d.repair('key-create-failed', `no browser profile for ${account} (${prof.error})`); return { ok: false, reason: 'no-profile', detail: prof.error }; }
      const release = this.d.profileMutex ? this.d.profileMutex.tryAcquire(prof.profileId, 'create the free Gemini key') : () => undefined;
      if (!release) return { ok: false, reason: 'browser-failed', detail: 'the browser profile is busy' };
      let r: KeyCreateResult;
      try { r = await this.creator.create(prof.profileId, account); } finally { release(); }
      if (!r.ok) {
        this.d.repair('key-create-failed', `creating the free Gemini key (${why}) failed: ${r.reason}${r.detail ? ` (${r.detail})` : ''}`);
        return r;
      }
      // A21 (P24 phase 2): provenance right after the key lands, before the first tier read.
      const key = this.d.readKey();
      if (key && r.projectId) {
        try { this.d.records.recordProvenance({ key, projectId: r.projectId, googleAccount: account }); }
        catch (err) { this.d.log?.(`[agy-internal-key] provenance not recorded: ${err instanceof Error ? err.message : String(err)}`); }
      } else if (key) {
        this.d.repair('key-create-failed', 'the new key was stored but its project was not read; its provenance is recorded at the next tier read');
      }
      if (why === 'first-boot') void this.verifier.verify('dropped-key').then((v) => {
        if (v.ok && key && !r.projectId) {
          try { this.d.records.recordProvenance({ key, projectId: v.projectId, googleAccount: account }); } catch { /* @silent-fallback-ok — logged by the next call refusing no-provenance */ }
        }
      }).catch(() => undefined);
      return r;
    })();
    this.creating = run;
    return run.finally(() => { if (this.creating === run) this.creating = null; });
  }
}

/** The dedupe key the Needs-you list carries for this agent's ask. */
export const agyInternalKeyAskKey = internalKeyAskKey;

/** Short stable id for logs (never the key). */
export function keyTail(key: string | null): string {
  return key ? `…${key.slice(-4)} (${crypto.createHash('sha256').update(key).digest('hex').slice(0, 8)})` : 'none';
}
