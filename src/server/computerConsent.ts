/**
 * One yes for documents, dashboard and chats on a computer (docs/specs/instar-document-viewer.md §3.6c).
 *
 *   POST /docs/_link/v2/keys              (page)  the computer's second key, for its conversations, proven with the first
 *   POST /mobile/browsers/link/v2/approve (owner phone, Face ID) all three rights, or nothing
 *   POST /mobile/browsers/link/v2/status  (the same phone) what became of its request
 *
 * The offer itself is one more field in the answer to today's lookup (documentLinkRoutes.ts), given only
 * to a phone that says it can show it. Documents only stays on its own route and uses the same code, so
 * exactly one of the two gets it.
 *
 * All or nothing: the whole intention is written down first, then the key ledger, then the three rights
 * in one write, then the row the other machines check. If the agent stops in between, `settle` finishes
 * all of it or takes all of it back; a removal or a changed PIN in the meantime takes it back.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, Router } from 'express';
import { deviceKeyHashOf } from '../core/AppRecordSignatures.js';
import { comparisonKeyOf, consentStatement, CONSENT_SCOPE, linkKeysText, wholeSeconds, type ConsentTerms } from '../core/computerConsentText.js';
import { arrivedOverLocalTls } from '../core/desktopTransport.js';
import { deviceFingerprint, deviceKeyOf, parseDevicePublicKey, type DeviceRecord } from '../core/MobileDeviceKeys.js';
import { normalizeRequestHost } from '../core/MobileOwnNames.js';
import { OWNER_LINKED, type MachineEvent } from '../core/TeamAccessEvents.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';
import { APPROVER_REQUIRED, mayApprove, verifyApproverPresence } from './mobileApprover.js';
import { verifyP256 } from './mobileBrowserDevices.js';
import { signedHost } from './mobileConsoleTicket.js';
import type { MobilePairingService } from './mobilePairingRoutes.js';

export const CONSENT_ANSWER_MS = 5 * 60_000;
/** Finished requests stay readable this long, so a phone that lost the answer can still ask. */
const KEEP_MS = 7 * 86_400_000;

/** What the link code of today gains (documentLinkRoutes.ts keeps the codes). */
export interface LinkCode {
  key: string; host: string; expiresAt: number; state: 'waiting' | 'linked'; deviceId?: string; browser: string;
  chatKey?: string;
  /** A phone has scanned it and asked who wants the link. */
  looked?: boolean;
  /** The one offer this code ever makes. */
  consent?: ConsentOffer;
}
export interface ConsentOffer { terms: ConsentTerms; answerBy: string; pinMark: string; refused?: string }

/** One yes, from the moment before anything was opened. `writing` and `undoing` are finished by `settle`. */
interface ConsentRecord {
  requestId: string; phoneId: string; statement: string; phase: 'writing' | 'undoing' | 'approved' | 'refused';
  at: string; expiresAt: string; pinMark: string;
  /** The code the yes was given for, and until when the page showing it may still ask. */
  nonce: string; codeUntil: number;
  computer: DeviceRecord; chat: DeviceRecord; events: MachineEvent[];
}

export interface ComputerConsentDeps {
  /** Documents are on. */
  enabled: () => boolean;
  pairing: () => MobilePairingService | null;
  machineId: () => string | null;
  codes: Map<string, LinkCode>;
  /** May the owner add one more computer now? */
  allowance: (svc: MobilePairingService, now: number) => { ok: true } | { ok: false; reason: string };
  limits: () => { maxBrowsers: number; maxSetupsPerHour: number };
  forget: (svc: MobilePairingService, d: Pick<DeviceRecord, 'id' | 'browserPublicKey'>, at: string) => void;
  now: () => number;
}

const REFUSED: Record<string, string> = {
  'too-many-browsers': 'This machine has too many browsers set up. Remove one in the app first.',
  'browser-link-limit': 'You already have as many linked computers as allowed. Forget one in the app first.',
  'too-many-requests': 'Too many computers were linked in the last hour. Try again later.',
  'pin-changed': 'Your PIN was changed in the meantime. Show a new code on the computer.',
};

export class ComputerConsents {
  constructor(private readonly deps: ComputerConsentDeps) {}

  // ── the offer ──────────────────────────────────────────────────────────────

  /** Why this phone gets no offer now, or null when it may have one. The same questions are asked again at the yes. */
  private shut(svc: MobilePairingService, phoneId: string, code: LinkCode, req: Request): boolean {
    return !this.deps.enabled() || !svc.browserOn() || !svc.dashboard || !svc.keyLedger || !code.chatKey || normalizeRequestHost(code.host) !== code.host
      || !code.host.includes('.') || !arrivedOverLocalTls(req.secure, req.socket.remoteAddress, req.headers['x-forwarded-proto']) || !mayApprove(svc, phoneId);
  }

  /** The `consent` field of a lookup, `changed` when this phone asks with another build, or null: documents only. */
  offer(svc: MobilePairingService, phoneId: string, nonce: string, code: LinkCode, asked: unknown, req: Request): Record<string, unknown> | 'changed' | null {
    const a = asked as { version?: unknown; appBuild?: unknown } | null | undefined;
    if (!a || typeof a !== 'object' || a.version !== 2 || typeof a.appBuild !== 'string' || !/^\d{1,10}$/.test(a.appBuild) || this.shut(svc, phoneId, code, req)) return null;
    const t = this.deps.now();
    if (!code.consent) {
      const machineId = this.deps.machineId();
      const pinMark = svc.dashboard!.mark();
      if (!machineId || !pinMark) return null;
      const computerKeyDigest = deviceKeyHashOf(code.key);
      const chatKeyDigest = deviceKeyHashOf(code.chatKey!);
      code.consent = {
        terms: { requestId: crypto.randomUUID(), linkId: crypto.randomUUID(), chatDeviceId: crypto.randomUUID(), computerKeyDigest, chatKeyDigest,
          comparisonKey: comparisonKeyOf(computerKeyDigest, chatKeyDigest), machineId, approverId: phoneId, host: code.host, nonce,
          expiresAt: wholeSeconds(t + 30 * 86_400_000), appBuild: a.appBuild },
        answerBy: wholeSeconds(Math.min(t + CONSENT_ANSWER_MS, code.expiresAt)), pinMark,
      };
    }
    const { terms, answerBy, refused } = code.consent;
    if (terms.approverId !== phoneId || refused || Date.parse(answerBy) <= t) return null;
    if (terms.appBuild !== a.appBuild) return 'changed';
    return { version: 2, scope: CONSENT_SCOPE, ...terms, answerBy, computerName: code.browser };
  }

  // ── the record of each yes ─────────────────────────────────────────────────

  private file(svc: MobilePairingService): string { return path.join(svc.deps.stateDir, 'state', 'computer-consents.json'); }

  /** Throws when the file is there and cannot be read: a lost record is never taken for "no record". */
  private records(svc: MobilePairingService): ConsentRecord[] {
    let text: string;
    try { text = fs.readFileSync(this.file(svc), 'utf8'); } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return []; // @silent-fallback-ok — no yes was ever given here
      throw err;
    }
    const rows = (JSON.parse(text) as { consents?: unknown }).consents;
    if (!Array.isArray(rows)) throw new Error('computer-consents.json is damaged');
    return rows as ConsentRecord[];
  }

  private save(svc: MobilePairingService, rec: ConsentRecord): void {
    const t = this.deps.now();
    const keep = this.records(svc).filter((r) => r.requestId !== rec.requestId && (r.phase === 'writing' || r.phase === 'undoing' || t - Date.parse(r.at) < KEEP_MS));
    const file = this.file(svc);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ consents: [...keep, rec] }, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, file);
  }

  /** Does everything the yes rested on still stand? Asked before a half-written yes is finished. */
  private stands(svc: MobilePairingService, rec: ConsentRecord): boolean {
    const link = svc.teamLog()!.state().browserLinks.get(deviceKeyHashOf(rec.computer.browserPublicKey!));
    if (link && !this.bound(svc, rec)) return false; // forgotten, perhaps on another machine, before the ledger's row arrived
    const gone = [rec.computer, rec.chat].some((d) => svc.keyLedger!.keyRevoked(deviceKeyHashOf(d.browserPublicKey!)) || svc.devices.get(d.id)?.status === 'revoked');
    return !gone && this.deps.enabled() && svc.browserOn() && Date.parse(rec.expiresAt) > this.deps.now() && mayApprove(svc, rec.phoneId) && svc.dashboard?.mark() === rec.pinMark;
  }

  /** The team log names exactly this link, and nobody has taken it back. */
  private bound(svc: MobilePairingService, rec: ConsentRecord): boolean {
    const l = svc.teamLog()!.state().browserLinks.get(deviceKeyHashOf(rec.computer.browserPublicKey!)) as { deviceId: string; linkedByKeyHash: string; unbound?: true } | undefined;
    return !!l && !l.unbound && l.deviceId === rec.computer.id && l.linkedByKeyHash === rec.computer.linkedByKeyHash;
  }

  /**
   * What the page showing this code may know of a yes that was written down. It comes from the record, so a restart
   * or a yes finished later still reaches the page. Null: no yes was written for this code.
   */
  forPage(nonce: string): Record<string, unknown> | null {
    const svc = this.deps.pairing();
    if (!svc) return null;
    let rec: ConsentRecord | undefined;
    try { rec = this.records(svc).find((r) => r.nonce === nonce && this.deps.now() < r.codeUntil); } catch { return { state: 'waiting' }; } // @silent-fallback-ok — it cannot be told now; the page asks again until its code ends, and the phone's own question reports the fault
    if (!rec) return null;
    if (rec.phase === 'approved') return { state: 'linked', deviceId: rec.computer.id, chatDeviceId: rec.chat.id };
    return rec.phase === 'refused' ? { state: 'expired' } : { state: 'waiting', consent: 2 };
  }

  /** Finish a yes that was written down, or take all of it back. Every step may run again. */
  private settle(svc: MobilePairingService, rec: ConsentRecord): void {
    const ledger = svc.keyLedger;
    const log = svc.teamLog();
    if (!ledger || !log) return;
    if (rec.phase === 'writing') {
      try {
        if (!this.stands(svc, rec)) throw new Error('it no longer stands');
        ledger.recordActivation(rec.computer, 'person-phone', rec.at);
        ledger.recordActivation(rec.chat, 'owner-phone', rec.at);
        if (!ledger.hasActivation(rec.computer) || !ledger.hasActivation(rec.chat)) throw new Error('the key ledger took no row');
        if (!svc.devices.addApprovedTogether([rec.computer, rec.chat], `consent:${rec.requestId}`)) throw new Error('one of the keys is already in use');
        log.ensureConfinedFile(); // the first row of a new log: an empty list, never a missing one
        if (!log.state().browserLinks.has(deviceKeyHashOf(rec.computer.browserPublicKey!))) log.appendMachineEvents(rec.events);
        if (!this.bound(svc, rec)) throw new Error('the team log does not hold this link');
        this.save(svc, { ...rec, phase: 'approved' });
        rec.phase = 'approved';
      } catch (err) {
        svc.reportTeamFault('Documents.computerConsent', err);
        this.save(svc, { ...rec, phase: 'undoing' }); // when even this fails the record stays `writing`: the next pass decides
        rec.phase = 'undoing';
      }
    }
    if (rec.phase === 'undoing') {
      const at = new Date(this.deps.now()).toISOString();
      this.deps.forget(svc, rec.computer, at);
      ledger.recordRevocation(rec.chat, at);
      if (svc.devices.get(rec.chat.id)) svc.devices.revoke(rec.chat.id, at);
      this.save(svc, { ...rec, phase: 'refused' });
      rec.phase = 'refused';
    }
    if (rec.phase === 'approved') {
      svc.browser.noteWork(); // the owner's notice about the new browser goes out with the pairing's next tick
      svc.afterActivation(rec.chat.id);
      featureEvidence.record('mobilePairing.dashboard', { kind: 'fired', reason: 'owner approved documents, dashboard and chats with one yes', context: { approver: rec.phoneId, deviceId: rec.computer.id } });
    }
  }

  /** From the pairing's own tick: whatever a stop left half done. */
  sweep(): void {
    const svc = this.deps.pairing();
    if (!svc?.keyLedger) return;
    for (const rec of this.records(svc)) if (rec.phase === 'writing' || rec.phase === 'undoing') this.settle(svc, rec);
  }

  // ── the routes ─────────────────────────────────────────────────────────────

  private open(res: Response): MobilePairingService | null {
    res.setHeader('Cache-Control', 'no-store');
    const svc = this.deps.pairing();
    if (!this.deps.enabled()) { res.status(503).json({ error: 'documents-off' }); return null; }
    if (!svc?.keyLedger || !svc.teamLog()) { res.status(503).json({ error: 'pairing-unavailable' }); return null; }
    if (!svc.browserOn()) { res.status(503).json({ error: 'browser-devices-off', detail: 'Linking a computer is turned off on this agent.' }); return null; }
    return svc;
  }

  /** Is this key held, linked or taken away anywhere this agent knows of? */
  private known(svc: MobilePairingService, key: string): boolean {
    const hash = deviceKeyHashOf(key);
    const s = svc.teamLog()!.state();
    return svc.devices.holdsKey(key) || s.bindings.has(hash) || s.browserLinks.has(hash) || s.computerLinks.has(hash) || svc.keyLedger!.rows().some((r) => r.keyHash === hash);
  }

  mount(router: Router): void {
    router.post('/docs/_link/v2/keys', (req, res) => {
      const svc = this.open(res);
      if (!svc) return;
      if (req.headers['x-instar-request'] !== '1') { res.status(403).json({ error: 'missing-request-header' }); return; }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const code = typeof b.nonce === 'string' ? this.deps.codes.get(b.nonce) : undefined;
      if (!code || code.state !== 'waiting' || code.expiresAt <= this.deps.now()) { res.status(410).json({ error: 'link-code-expired' }); return; }
      if (String(req.headers.host ?? '').toLowerCase() !== code.host) { res.status(409).json({ error: 'wrong-machine' }); return; }
      const chat = b.chatPublicKey;
      if (typeof chat !== 'string' || !parseDevicePublicKey(chat) || chat === code.key) { res.status(400).json({ error: 'bad-key' }); return; }
      const text = linkKeysText(code.host, this.deps.machineId() ?? '', b.nonce as string, deviceKeyHashOf(code.key), deviceKeyHashOf(chat));
      if (!text || !verifyP256(code.key, text, b.proofComputer) || !verifyP256(chat, text, b.proofChat)) { res.status(401).json({ error: 'bad-signature' }); return; }
      if (code.chatKey ? code.chatKey !== chat : this.known(svc, chat) || this.known(svc, code.key)) { res.status(409).json({ error: 'key-in-use' }); return; }
      code.chatKey = chat;
      // The machine id under which the console keeps its conversations key.
      res.json({ state: 'ready', machineId: svc.deps.selfMachineId ?? this.deps.machineId() });
    });

    router.post('/mobile/browsers/link/v2/approve', (req, res) => this.approve(req, res));

    router.post('/mobile/browsers/link/v2/status', (req, res) => {
      const svc = this.open(res);
      const phoneId = phoneOf(req);
      if (!svc) return;
      const requestId = (req.body as { requestId?: unknown } | undefined)?.requestId;
      const rec = this.recordFor(svc, res, requestId, phoneId);
      if (rec === 'answered') return;
      if (rec) { res.json(rec.phase === 'approved' ? { state: 'approved', ...result(rec) } : { state: 'refused', requestId, reason: 'not-recorded' }); return; }
      const code = this.codeOf(requestId, phoneId);
      if (!code) { res.status(404).json({ error: 'unknown-request' }); return; }
      const { answerBy, refused } = code.consent!;
      res.json(refused ? { state: 'refused', requestId, reason: refused }
        : code.state === 'linked' ? { state: 'ended', requestId, reason: 'documents-only' }
          : Date.parse(answerBy) <= this.deps.now() ? { state: 'ended', requestId, reason: 'expired' }
            : { state: 'waiting', requestId, answerBy });
    });
  }

  private codeOf(requestId: unknown, phoneId: string | null): LinkCode | null {
    for (const c of this.deps.codes.values()) if (c.consent && c.consent.terms.requestId === requestId && c.consent.terms.approverId === phoneId) return c;
    return null;
  }

  /** The settled record of a yes, null when none was written, or `answered` when it cannot be told now. */
  private recordFor(svc: MobilePairingService, res: Response, requestId: unknown, phoneId: string | null): ConsentRecord | null | 'answered' {
    try {
      const rec = this.records(svc).find((r) => r.requestId === requestId && r.phoneId === phoneId) ?? null;
      if (rec && (rec.phase === 'writing' || rec.phase === 'undoing')) this.settle(svc, rec);
      if (!rec || rec.phase === 'approved' || rec.phase === 'refused') return rec;
    } catch (err) { svc.reportTeamFault('Documents.computerConsent', err); } // @silent-fallback-ok — reported; the phone is told that it cannot be told now
    res.status(503).json({ error: 'try-again', detail: 'Your agent cannot tell yet what became of this approval. Ask again in a minute.' });
    return 'answered';
  }

  private approve(req: Request, res: Response): void {
    const svc = this.open(res);
    if (!svc) return;
    const phoneId = phoneOf(req);
    const phone = phoneId ? svc.devices.get(phoneId) : null;
    const phoneKey = phone && deviceKeyOf(phone);
    if (!phone || !phoneKey) { res.status(503).json({ error: 'pairing-unavailable' }); return; }
    if (!mayApprove(svc, phone.id)) { res.status(403).json(APPROVER_REQUIRED); return; }
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (b.version !== 2 || ['appBuild', 'requestId', 'browserPublicKey', 'expiresAt', 'statement', 'presenceSig'].some((k) => typeof b[k] !== 'string')) { res.status(400).json({ error: 'bad-request' }); return; }
    // The same yes again gets the first answer; it approves nothing a second time.
    const before = this.recordFor(svc, res, b.requestId, phone.id);
    if (before === 'answered') return;
    if (before) {
      if (before.phase === 'approved' && before.statement === b.statement) res.status(201).json(result(before));
      else res.status(409).json({ error: 'request-over', reason: before.phase === 'approved' ? 'already-approved' : 'not-recorded' });
      return;
    }
    const code = this.codeOf(b.requestId, phone.id);
    if (!code) { res.status(404).json({ error: 'unknown-request' }); return; }
    const { terms, answerBy, pinMark, refused } = code.consent!;
    const t = this.deps.now();
    if (refused || code.state !== 'waiting' || Date.parse(answerBy) <= t) { res.status(410).json({ error: 'request-over', reason: refused ?? (code.state === 'waiting' ? 'expired' : 'documents-only') }); return; }
    const log = svc.teamLog()!;
    const mark = svc.dashboard?.mark();
    // Passing trouble decides nothing: the request stays open and the phone may send the same yes again.
    if (!mark || (log.healthState() !== 'ok' && log.healthState() !== 'absent')) { res.status(503).json({ error: 'try-again', detail: 'Your agent cannot save this right now. Try again in a minute.' }); return; }
    const refuse = (reason: string, status = 409): void => {
      code.consent!.refused = reason;
      featureEvidence.record('mobilePairing.dashboard', { kind: 'held', reason: `one yes refused: ${reason}`, context: { approver: phone.id } });
      res.status(status).json({ error: 'consent-refused', reason, ...(REFUSED[reason] ? { detail: REFUSED[reason] } : {}) });
    };
    if (this.shut(svc, phone.id, code, req)) { refuse('switched-off'); return; }
    const statement = consentStatement(terms);
    if (!statement || b.statement !== statement || b.appBuild !== terms.appBuild || b.expiresAt !== terms.expiresAt || b.browserPublicKey !== code.key) { refuse('terms-changed'); return; }
    if (mark !== pinMark) { refuse('pin-changed'); return; }
    if (this.known(svc, code.key) || this.known(svc, code.chatKey!)) { refuse('key-in-use'); return; }
    const room = this.deps.allowance(svc, t);
    if (!room.ok) { refuse(room.reason); return; }
    const limits = this.deps.limits();
    if (svc.devices.ownerBrowserCount(svc.keyLedger!.revokedKeyHashes()) + 2 > limits.maxBrowsers) { refuse('too-many-browsers'); return; }
    if (svc.devices.browserSetupWindow().count >= limits.maxSetupsPerHour) { refuse('too-many-requests'); return; }
    const raw = (req as Request & { rawBody?: Buffer }).rawBody;
    const timeMs = String(req.headers['x-instar-device-time'] ?? '');
    const sig = String(req.headers['x-instar-device-sig'] ?? '');
    if (!raw || raw.length > 1500 || !sig || !timeMs) { res.status(400).json({ error: 'bad-request' }); return; }
    const presence = verifyApproverPresence(svc, phone.id, statement, b.presenceSig);
    if (presence === 'unrecorded') { res.status(503).json({ error: 'try-again', detail: 'Your agent cannot save this right now. Try again in a minute.' }); return; }
    if (presence !== 'ok') { refuse('presence-invalid', 401); return; }

    const at = new Date(t).toISOString();
    const linkedByKeyHash = deviceKeyHashOf(phoneKey);
    const grantId = crypto.randomUUID();
    const browser = (id: string, key: string) => ({ id, label: null, pairedAt: at, status: 'active' as const, client: 'browser' as const, browserPublicKey: key,
      fingerprint: deviceFingerprint(key), host: terms.host, approvedAt: at, approvedBy: phone.id });
    const rec: ConsentRecord = {
      requestId: terms.requestId, phoneId: phone.id, statement, phase: 'writing', at, expiresAt: terms.expiresAt, pinMark: mark, nonce: terms.nonce, codeUntil: code.expiresAt + 60_000,
      computer: { ...browser(terms.linkId, code.key), deviceName: 'Linked computer', approvedVia: 'person-phone', role: 'owner', scope: 'documents',
        linkedByDeviceId: phone.id, linkedByKeyHash, linkExpiresAt: terms.expiresAt,
        dashboardGrant: { id: grantId, approvedAt: at, approvedBy: phone.id, until: terms.expiresAt, keyHash: terms.computerKeyDigest, host: terms.host, machineId: svc.machineId(), pinMark: mark } },
      chat: { ...browser(terms.chatDeviceId, code.chatKey!), deviceName: code.browser, approvedVia: 'owner-phone',
        setUpUnder: { computerId: terms.linkId, grantId }, effects: [{ kind: 'notice', attempts: 0, nextAt: at }] },
      events: [
        // Every machine must know the signing phone is the owner's before it can trust the link.
        ...(log.state().bindings.get(linkedByKeyHash) !== 'owner' ? [{ type: 'phone-bind' as const, keyHash: linkedByKeyHash, deviceId: phone.id, boundTo: 'owner' }] : []),
        { type: 'browser-bind', keyHash: terms.computerKeyDigest, deviceId: terms.linkId, boundTo: OWNER_LINKED, linkedByDeviceId: phone.id, linkedByKeyHash, linkedAt: at, expiresAt: terms.expiresAt,
          scope: 'documents', signed: { host: signedHost(req, svc, phone.id), timeMs, sig, bodyB64: raw.toString('base64url') } },
      ],
    };
    try { this.save(svc, rec); } catch (err) {
      svc.reportTeamFault('Documents.computerConsent', err);
      res.status(503).json({ error: 'try-again', detail: 'Your agent cannot save this right now. Try again in a minute.' });
      return;
    }
    // From here the code belongs to this yes, whatever happens to it.
    code.state = 'linked';
    try { this.settle(svc, rec); } catch (err) { svc.reportTeamFault('Documents.computerConsent', err); } // @silent-fallback-ok — reported; the record says what is left and the next tick settles it
    if (rec.phase === 'approved') { res.status(201).json(result(rec)); return; }
    if (rec.phase === 'refused') { res.status(503).json({ error: 'consent-refused', reason: 'not-recorded', detail: 'The approval could not be saved, so nothing was opened. Show a new code and try again.' }); return; }
    res.status(503).json({ error: 'try-again', detail: 'Your agent cannot tell yet what became of this approval. Ask again in a minute.' });
  }
}

function phoneOf(req: Request): string | null {
  return (req as Request & { instarPrincipal?: { deviceId?: string } }).instarPrincipal?.deviceId ?? null;
}

/** The six fields of a finished yes, the same in the first answer and in every later one. */
function result(rec: ConsentRecord): Record<string, unknown> {
  return { version: 2, requestId: rec.requestId, linkId: rec.computer.id, chatDeviceId: rec.chat.id, scope: CONSENT_SCOPE, expiresAt: rec.expiresAt };
}
