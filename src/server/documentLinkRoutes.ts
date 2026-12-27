/**
 * Instar Documents — linking a person's computer from their phone, a member's or the owner's (spec §3.6a).
 *
 *   GET  /docs/_computer           (public, page)  the same page without a document: the way into the dashboard (§3.6d)
 *   POST /docs/_link/nonce         (public, page)  a single-use 10-minute nonce bound to the browser's key
 *   POST /docs/_link/status        (public, page)  waiting | linked | expired, for the nonce in the body
 *   POST /mobile/browsers/link/lookup (paired phone) who asked for this code: browser, address, age
 *   (the owner's one yes for documents, dashboard and chats: computerConsent.ts, §3.6c)
 *   POST /mobile/browsers/link     (paired phone, device-signed) link that browser to the phone's person
 *   GET  /mobile/browsers          (phone)  the person's linked computers
 *   POST /mobile/browsers/:id/forget (phone)  forget one
 *
 * A linked computer is a browser device for that person, scoped to documents (`documents-read` for a
 * guest), approved by the person's own phone (`approvedVia: 'person-phone'`), for at most 30 days.
 * Its binding (`browser-bind` in the team log) carries the phone's whole signed request, so every
 * machine re-checks phone → browser itself. Each person may hold 3 linked computers, 4 links an hour.
 *
 * The owner links the same way (§3.6a item 7): same code, same button, same answers, with no team and no
 * second step on the computer. The owner's link carries its own mark (`OWNER_LINKED`), so it stays apart
 * from team links and from browsers approved for the whole dashboard, and it opens documents only.
 *
 * Anyone who can reach the tunnel can ask for a code for their own key and send the QR to a member
 * (§3.6a item 6). So each code records who asked (the caller's address, a short browser description
 * from its User-Agent, and when), and the phone is shown that before Face ID. Purely informational:
 * none of it decides anything. Outstanding codes are capped per caller address so one caller can't
 * use up the shared pool.
 */
import crypto from 'node:crypto';
import net from 'node:net';
import { Router, type Request, type Response } from 'express';
import { deviceKeyHashOf } from '../core/AppRecordSignatures.js';
import { admittedAtComputer, canonicalString, deviceKeyOf, isStrictLowSDer, parseDevicePublicKey, type DeviceRecord } from '../core/MobileDeviceKeys.js';
import { OWNER_LINKED, type MachineEvent } from '../core/TeamAccessEvents.js';
import type { MobilePairingService } from './mobilePairingRoutes.js';
import { isDocumentsEnabled } from './documentRoutes.js';
import { DOC_PAGE_CSP, PAGE_SHELL } from './documentPageRoutes.js';
import { isLoopbackPeer } from '../core/desktopTransport.js';
import { browserLimits, hasForwardingHeaders, isLoopbackHost } from './mobileBrowserDevices.js';
import type { InstarConfig } from '../core/types.js';
import { ComputerConsents, type LinkCode } from './computerConsent.js';
import { CONSENT_PATH, consentHostIn } from '../core/computerConsentText.js';
import { computerStandingIn, computersOf, computerLimitsFor, type ComputerStanding } from '../core/TeamComputers.js';

export const LINK_NONCE_TTL_MS = 10 * 60_000;
export const LINK_MAX_DAYS = 30;
export const LINK_MAX_PER_PERSON = 3;
export const LINK_MAX_PER_HOUR = 4;
/** Outstanding (waiting) link codes one caller address may hold at once. */
export const LINK_MAX_CODES_PER_CALLER = 10;
/** Outstanding link codes across everyone. */
export const LINK_MAX_CODES = 500;

export interface DocumentLinkDeps {
  config: () => unknown;
  pairing: () => MobilePairingService | null;
  machineId: () => string | null;
  isOwnHost: (host: string) => boolean;
  now?: () => number;
  /** The owner's half-written approvals are settled from the pairing's own tick. */
  onConsents?: (c: ComputerConsents) => void;
}

interface Nonce extends LinkCode {
  /** Who asked for this code (informational, shown on the phone before Face ID). */
  client: string; issuedAt: number;
}

/** What the phone is told about who asked for a code (§3.6a item 6). Informational only. */
export interface LinkRequester { address: string; browser: string; at: string; agoSeconds: number }

/**
 * A short, fixed-vocabulary description of a browser from its User-Agent ("Chrome on macOS"). Never
 * echoes the header itself, so nothing the caller wrote reaches the phone's screen.
 */
export function describeBrowser(ua: unknown): string {
  const u = typeof ua === 'string' ? ua.slice(0, 512) : '';
  const browser = /\bEdg(?:e|A|iOS)?\//.test(u) ? 'Edge'
    : /\b(?:OPR|Opera)\//.test(u) ? 'Opera'
    : /\b(?:Firefox|FxiOS)\//.test(u) ? 'Firefox'
    : /\b(?:Chrome|CriOS|Chromium)\//.test(u) ? 'Chrome'
    : /\bVersion\/[\d.]+.*\bSafari\//.test(u) ? 'Safari'
    : null;
  const os = /\b(?:iPhone|iPod)\b/.test(u) ? 'iPhone'
    : /\biPad\b/.test(u) ? 'iPad'
    : /\bAndroid\b/.test(u) ? 'Android'
    : /\bCrOS\b/.test(u) ? 'ChromeOS'
    : /\bMac OS X\b|\bMacintosh\b/.test(u) ? 'macOS'
    : /\bWindows\b/.test(u) ? 'Windows'
    : /\bLinux\b/.test(u) ? 'Linux'
    : null;
  if (browser && os) return `${browser} on ${os}`;
  if (browser) return browser;
  if (os) return `a browser on ${os}`;
  return 'an unknown browser';
}

/** An address without the IPv4-mapped prefix. */
function plainAddress(a: string | undefined): string | null {
  if (!a) return null;
  return a.startsWith('::ffff:') && net.isIPv4(a.slice(7)) ? a.slice(7) : a;
}

/**
 * The caller's address. `cf-connecting-ip` is trusted only when the request really came through
 * this agent's tunnel: cloudflared runs on this machine, so the connection is loopback and the Host
 * is one of this agent's own names. Any other request is its socket's own address (a header sent
 * straight to the port is the sender's word, never trusted).
 */
export function callerAddress(req: Request, viaOwnName: boolean): string {
  const remote = plainAddress(req.socket.remoteAddress);
  if (viaOwnName && isLoopbackPeer(req.socket.remoteAddress)) {
    const cf = String(req.headers['cf-connecting-ip'] ?? '').trim();
    if (net.isIP(cf)) return plainAddress(cf)!;
  }
  return (remote ?? 'unknown').slice(0, 64);
}

/**
 * The agent's own machine counts as an own host only for exactly `localhost:<port>` or
 * `127.0.0.1:<port>` of this server, from a loopback peer with no forwarding header, as loopback
 * browsers are bound (mobileBrowserDevices `boundSetupHost`).
 */
export function ownLoopbackHost(req: Request, host: string, port: unknown): boolean {
  if (!isLoopbackHost(host) || typeof port !== 'number') return false;
  if (host !== `localhost:${port}` && host !== `127.0.0.1:${port}`) return false;
  return isLoopbackPeer(req.socket.remoteAddress) && !hasForwardingHeaders(req.headers as Record<string, unknown>);
}

/**
 * Who a phone links computers for: the key its links are bound to, and what they may do. The owner's
 * phone links the owner's own computers; a member's or guest's phone links that person's. Null for a
 * phone with no standing here. A phone let in at the agent's own computer approves nothing yet.
 */
function linkerOf(svc: MobilePairingService, phone: DeviceRecord): { key: string; userId: string | null; scope: 'documents' | 'documents-read' } | null {
  const p = svc.personOfDevice(phone);
  if (!p.ok) return null;
  if (p.role === 'owner') return admittedAtComputer(phone) ? null : { key: OWNER_LINKED, userId: null, scope: 'documents' };
  if (p.role !== 'team' || !p.userId || !p.tier) return null;
  return { key: p.userId, userId: p.userId, scope: p.tier === 'guest' ? 'documents-read' : 'documents' };
}

/** The owner's allowance: as many computers, and as many an hour, as browsers they may approve themselves. */
function ownerComputerAllowance(svc: MobilePairingService, limits: { maxBrowsers: number; maxSetupsPerHour: number }, now: number): ReturnType<typeof computerAllowance> {
  const state = svc.teamLog()?.state();
  if (!state) return { ok: false, reason: 'too-many-requests' };
  if (linksOf(svc, OWNER_LINKED, now).live.length >= limits.maxBrowsers) return { ok: false, reason: 'browser-link-limit' };
  return computersOf(state, OWNER_LINKED, now).lastHour >= limits.maxSetupsPerHour ? { ok: false, reason: 'too-many-requests' } : { ok: true };
}

/** A person's links from the replicated team log: all of them (for the hourly count), and the live ones. */
function linksOf(svc: MobilePairingService, personKey: string, now: number) {
  const all = [...(svc.teamLog()?.state().browserLinks.values() ?? [])].filter((l) => l.boundTo === personKey);
  const live = all.filter((l) => !l.unbound && Date.parse(l.expiresAt) > now && !svc.keyLedger?.keyRevoked(l.keyHash));
  return { all, live };
}

/** A person's joined computers (member-browser-any-computer §3.4): every one, and the ones that still count. */
export function joinedOf(svc: MobilePairingService, personKey: string, now: number) {
  const all = [...(svc.teamLog()?.state().computerLinks?.values() ?? [])].filter((l) => l.boundTo === personKey);
  const live = all.filter((l) => !!joinedComputerStanding(svc, l.keyHash, now));
  return { all, live };
}

/**
 * The computer allowance for a person, both kinds together (§3.5): whether one more may be admitted
 * now, from the replicated rows and the limits in force. Pending computers never count.
 */
export function computerAllowance(svc: MobilePairingService, personKey: string, now: number): { ok: true } | { ok: false; reason: 'browser-link-limit' | 'too-many-requests' } {
  const state = svc.teamLog()?.state();
  if (!state) return { ok: false, reason: 'too-many-requests' };
  const limits = computerLimitsFor(state, personKey);
  const counts = computersOf(state, personKey, now);
  // Phone-linked computers also need their key not revoked in the ledger to count as live.
  const linkedLive = linksOf(svc, personKey, now).live.length;
  const joinedLive = joinedOf(svc, personKey, now).live.length;
  if (linkedLive + joinedLive >= limits.maxPerPerson) return { ok: false, reason: 'browser-link-limit' };
  if (counts.lastHour >= limits.maxNewPerHour) return { ok: false, reason: 'too-many-requests' };
  return { ok: true };
}

/** A link's signed request body, parsed once (null when unreadable). */
function linkBodyOf(l: Extract<MachineEvent, { type: 'browser-bind' }>): { browserPublicKey?: unknown; host?: unknown } | null {
  try {
    const v = JSON.parse(Buffer.from(l.signed.bodyB64, 'base64url').toString('utf8')) as { version?: unknown; browserPublicKey?: unknown; host?: unknown } | null;
    if (!v || typeof v !== 'object') return null;
    return v.version === 2 ? { browserPublicKey: v.browserPublicKey, host: consentHostIn(v, l) } : v;
  } catch { return null; } // @silent-fallback-ok — unreadable names nothing
}

/** The browser key a link's signed request names. */
function linkedKeyOf(l: Extract<MachineEvent, { type: 'browser-bind' }>): string | null {
  const k = linkBodyOf(l)?.browserPublicKey;
  return typeof k === 'string' ? k : null;
}

/** The fingerprint people compare (the page shows the same): first 16 hex of the key hash, grouped. */
export function linkFingerprint(publicKey: string): string {
  return deviceKeyHashOf(publicKey).slice(0, 16).toUpperCase().match(/.{4}/g)!.join('-');
}

/**
 * A linked computer as another machine sees it: its binding carries the phone's whole signed link
 * request. Valid only when the phone key the binding names (`linkedByKeyHash`, from the replicated
 * ledger) signed it, that key is bound to the same person and not revoked, the request names this key
 * and expiry, and it has not expired. For the owner's computer that phone must be bound as the owner's.
 */
export function verifyBrowserLink(
  link: Extract<MachineEvent, { type: 'browser-bind' }>,
  phone: { keyHash: string; publicKey: string } | null,
  phoneBoundTo: string | null,
  phoneRevoked: boolean,
  now: number,
): boolean {
  if ((link as { unbound?: true }).unbound || !phone || phoneRevoked || phoneBoundTo !== (link.boundTo === OWNER_LINKED ? 'owner' : link.boundTo) || Date.parse(link.expiresAt) <= now) return false;
  // Exactly the phone key that signed the link: never a newer (or other) key of that phone.
  if (phone.keyHash !== link.linkedByKeyHash || deviceKeyHashOf(phone.publicKey) !== link.linkedByKeyHash) return false;
  const raw = Buffer.from(link.signed.bodyB64, 'base64url');
  let body: { version?: unknown; statement?: unknown; browserPublicKey?: unknown; expiresAt?: unknown };
  try { body = JSON.parse(raw.toString('utf8')); } catch { return false; } // @silent-fallback-ok — an unreadable request links nothing
  if (typeof body.browserPublicKey !== 'string' || deviceKeyHashOf(body.browserPublicKey) !== link.keyHash) return false;
  // The same moment, not the same spelling: the iPhone app signs an expiry without milliseconds, and rows
  // written before this version hold it with them.
  if (typeof body.expiresAt !== 'string' || Date.parse(body.expiresAt) !== Date.parse(link.expiresAt)) return false;
  const key = parseDevicePublicKey(phone.publicKey);
  if (!key) return false;
  let sig: Buffer;
  try { sig = Buffer.from(link.signed.sig, 'base64url'); } catch { return false; } // @silent-fallback-ok — malformed is invalid
  if (!isStrictLowSDer(sig)) return false;
  // One yes for documents, dashboard and chats was signed for its own address and names its own terms.
  const together = body.version === 2;
  if (together && (link.boundTo !== OWNER_LINKED || link.scope !== 'documents' || !consentHostIn(body, link))) return false;
  const message = canonicalString(link.linkedByDeviceId, link.signed.host, 'POST', together ? CONSENT_PATH : '/mobile/browsers/link', link.signed.timeMs, raw);
  try { return crypto.verify('sha256', Buffer.from(message), { key, dsaEncoding: 'der' }, sig); } catch { return false; } // @silent-fallback-ok — malformed is invalid
}

/**
 * A documents-scoped computer's one send: exactly the Send template, naming one document, sent to
 * the chat route of a conversation. Returns the document id and the route's conversation, or null.
 */
export function scopedSendTarget(text: unknown, routePath: string): { docId: string; conversation: string } | null {
  if (typeof text !== 'string') return null;
  const m = /^I left (\d{1,4}) comments? on "([^\n]{0,200})" \(version (\d{1,6})\): https:\/\/[A-Za-z0-9.-]+(?::\d+)?\/docs\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.exec(text);
  if (!m) return null;
  const tg = /^\/mobile\/chat\/(\d{1,16})$/.exec(routePath);
  const app = /^\/mobile\/chat\/app\/([0-9a-f-]{36})$/.exec(routePath);
  const conversation = tg ? `telegram:${tg[1]}` : app ? `app:${app[1]}` : null;
  return conversation ? { docId: m[4], conversation } : null;
}

/**
 * A joined computer as every machine sees it (member-browser-any-computer §3.4): standing in the
 * replicated team log (not unbound, person on the team, before its end) and its key not revoked in
 * the key ledger. Null when it doesn't count.
 */
export function joinedComputerStanding(svc: MobilePairingService, keyHash: string, now: number): ComputerStanding | null {
  const state = svc.teamLog()?.state();
  if (!state) return null;
  const st = computerStandingIn(state, keyHash, now);
  if (!st || svc.keyLedger?.keyRevoked(keyHash) || svc.keyLedger?.isRevoked(keyHash, st.deviceId)) return null;
  return st;
}

/** Is this linked computer still in force? Expiry, and the linking phone still active and unrevoked. */
export function linkStillValid(d: DeviceRecord, svc: MobilePairingService, now: number): boolean {
  // A computer that joined from a team invite has no linking phone: its standing is the replicated one.
  if (d.joinedVia === 'team-invite') {
    if (d.status !== 'active' || !d.browserPublicKey) return false;
    const st = joinedComputerStanding(svc, deviceKeyHashOf(d.browserPublicKey), now);
    return !!st && st.deviceId === d.id && st.personKey === d.userId;
  }
  if (d.status !== 'active' || !d.linkExpiresAt || Date.parse(d.linkExpiresAt) <= now) return false;
  const phone = d.linkedByDeviceId ? svc.devices.get(d.linkedByDeviceId) : null;
  if (!phone || phone.status !== 'active' || !phone.publicKey) return false;
  // The key that signed the link (a later rotation of the phone's key does not end it), and the phone's current one.
  if (svc.keyLedger?.isRevoked(d.linkedByKeyHash ?? deviceKeyHashOf(phone.publicKey), phone.id)) return false;
  if (svc.keyLedger?.isRevoked(deviceKeyHashOf(phone.publicKey), phone.id)) return false;
  // The owner's computer: its phone must still be the owner's (§3.6a item 7).
  if (d.role === 'owner') return linkerOf(svc, phone)?.key === OWNER_LINKED;
  return phone.userId === d.userId;
}

/** Revoke one linked computer everywhere: the ledger row first (replicated), the registry, the team binding. */
export function forgetLinkedBrowser(svc: MobilePairingService, d: Pick<DeviceRecord, 'id' | 'browserPublicKey'>, at: string): void {
  const key = d.browserPublicKey;
  // Every step runs even when an earlier one throws (a failed ledger write never keeps the computer
  // active here); the first failure is rethrown for the caller to report.
  let first: unknown = null;
  const step = (fn: () => void): void => { try { fn(); } catch (err) { first ??= err; } };
  if (key) step(() => { svc.keyLedger?.recordRevocation({ id: d.id, client: 'browser', browserPublicKey: key }, at); });
  step(() => { if (svc.devices.get(d.id)) svc.devices.revoke(d.id, at); });
  if (key) step(() => { svc.teamLog()?.appendMachineEvents([{ type: 'browser-unbind', keyHash: deviceKeyHashOf(key), deviceId: d.id }]); });
  if (first) throw first;
}

/**
 * The sweep (every minute): expired links, links whose phone was revoked or left, and people the
 * log says were removed. Never on an unreadable or still-loading log: a missing row is not a removal.
 */
export function sweepLinkedBrowsers(svc: MobilePairingService, now: number): number {
  const log = svc.teamLog();
  if (!log || log.healthState() !== 'ok') return 0;
  let n = 0;
  for (const d of svc.devices.list()) {
    if (!d.scope || d.status !== 'active') continue;
    const removed = !!d.userId && log.wasRemoved(d.userId) && !svc.teamStanding(d.userId);
    // A joined computer whose end passed writes nothing (member-browser-any-computer §3.5): every
    // machine judges expiry from the folded rows, and a later renew could still arrive. Only removal
    // (or Forget, or the owner's removal through the agent) revokes it for good.
    if (d.joinedVia === 'team-invite' && !removed) continue;
    if (linkStillValid(d, svc, now) && !removed) continue;
    try { forgetLinkedBrowser(svc, d, new Date(now).toISOString()); } catch (err) { svc.reportTeamFault('Documents.linkSweep', err); } // @silent-fallback-ok — reported; the registry revoke still ran, and the next sweep retries the rest
    n++;
  }
  return n;
}

export function createDocumentLinkRoutes(deps: DocumentLinkDeps): Router {
  const router = Router();
  const now = deps.now ?? (() => Date.now());
  const nonces = new Map<string, Nonce>();
  const mints: Array<{ at: number; client: string }> = [];
  const prune = (): void => { const t = now(); for (const [k, v] of nonces) if (v.expiresAt + 60_000 <= t) nonces.delete(k); };
  const requesterOf = (n: Nonce): LinkRequester => ({ address: n.client, browser: n.browser, at: new Date(n.issuedAt).toISOString(), agoSeconds: Math.max(0, Math.floor((now() - n.issuedAt) / 1000)) });
  const off = (res: Response): boolean => {
    if (isDocumentsEnabled(deps.config())) return false;
    res.status(503).json({ error: 'documents-off' });
    return true;
  };
  const consents = new ComputerConsents({
    enabled: () => isDocumentsEnabled(deps.config()), pairing: deps.pairing, machineId: deps.machineId, codes: nonces, now, forget: forgetLinkedBrowser,
    limits: () => browserLimits(deps.config() as InstarConfig),
    allowance: (svc, t) => ownerComputerAllowance(svc, browserLimits(deps.config() as InstarConfig), t),
  });
  consents.mount(router);
  deps.onConsents?.(consents);
  const phoneOf = (req: Request): string | null => (req as Request & { instarPrincipal?: { kind: string; deviceId?: string } }).instarPrincipal?.deviceId ?? null;

  // ── The page side (public: the computer has no credential yet) ──────────────────────
  router.post('/docs/_link/nonce', (req, res) => {
    if (off(res)) return;
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers['x-instar-request'] !== '1') { res.status(403).json({ error: 'missing-request-header' }); return; }
    const host = String(req.headers.host ?? '').toLowerCase();
    const machineId = deps.machineId();
    if (!deps.pairing()?.browserOn()) { res.status(503).json({ error: 'browser-devices-off', detail: 'Linking a computer is turned off on this agent.' }); return; }
    const loopbackOk = ownLoopbackHost(req, host, (deps.config() as { port?: unknown }).port);
    if (!machineId || !(deps.isOwnHost(host) || loopbackOk)) { res.status(409).json({ error: 'documents-need-a-named-tunnel' }); return; }
    const key = (req.body ?? {}).browserPublicKey;
    if (typeof key !== 'string' || !parseDevicePublicKey(key)) { res.status(400).json({ error: 'bad-key' }); return; }
    const t = now();
    // Per caller and overall, so one caller can't use up linking for everyone. The caller is the
    // tunnel's client address only when the request really came through the tunnel.
    const client = callerAddress(req, deps.isOwnHost(host));
    while (mints.length && t - mints[0].at > 60_000) mints.shift();
    if (mints.length >= 120 || mints.filter((m) => m.client === client).length >= 6) { res.status(429).json({ error: 'too-many-requests' }); return; }
    mints.push({ at: t, client });
    prune();
    // A new code for the same key replaces that caller's earlier one (a reloaded page never locks itself out).
    for (const [k, v] of nonces) if (v.state === 'waiting' && v.key === key && v.client === client) nonces.delete(k);
    const waiting = [...nonces.values()].filter((v) => v.state === 'waiting' && v.expiresAt > t);
    if (waiting.filter((v) => v.client === client).length >= LINK_MAX_CODES_PER_CALLER) { res.status(429).json({ error: 'too-many-codes', detail: 'Too many link codes are waiting from this network. Wait a few minutes and try again.' }); return; }
    if (nonces.size >= LINK_MAX_CODES) { res.status(429).json({ error: 'too-many-requests' }); return; }
    const nonce = crypto.randomBytes(24).toString('base64url');
    nonces.set(nonce, { key, host, expiresAt: t + LINK_NONCE_TTL_MS, state: 'waiting', client, browser: describeBrowser(req.headers['user-agent']), issuedAt: t });
    res.json({ nonce, machineId, host, expiresAt: new Date(t + LINK_NONCE_TTL_MS).toISOString() });
  });

  // The dashboard sends a computer that is not linked here. The fixed shell only, for every caller alike: it does not
  // say whether a phone is paired. The header tells the dashboard that this page, and not some other answer, is here.
  router.get('/docs/_computer', (req, res) => {
    if (off(res)) return;
    const host = String(req.headers.host ?? '').toLowerCase();
    if (!deps.machineId() || !deps.pairing()?.browserOn() || !(deps.isOwnHost(host) || ownLoopbackHost(req, host, (deps.config() as { port?: unknown }).port))) { res.status(404).json({ error: 'no-computer-link-here' }); return; }
    res.setHeader('Content-Security-Policy', DOC_PAGE_CSP);
    res.setHeader('Cache-Control', 'no-store, no-transform');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Instar-Computer-Link', '1');
    res.type('html').send(PAGE_SHELL.replace('Opening the document…', 'Preparing the code…').replace('<title>Document<', '<title>Open the dashboard<'));
  });

  // POST with the nonce in the body, so the code never sits in a URL (logs, history, referrers).
  router.post('/docs/_link/status', (req, res) => {
    if (off(res)) return;
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers['x-instar-request'] !== '1') { res.status(403).json({ error: 'missing-request-header' }); return; }
    const raw = (req.body ?? {}).nonce;
    const asked = typeof raw === 'string' && raw.length <= 64 ? raw : null;
    const n = asked ? nonces.get(asked) : undefined;
    if (n?.state === 'linked' && n.deviceId) { res.json({ state: 'linked', deviceId: n.deviceId, ...(n.consent ? { consent: 2 } : {}) }); return; } // `consent`: the phone could choose all three and took documents only
    // One yes for all three answers from its own record: this list of codes is empty after a restart.
    const yes = asked && (!n || n.state === 'linked') ? consents.forPage(asked) : null;
    if (yes || !n) { res.json(yes ?? { state: 'expired' }); return; }
    // `looked`: a phone has scanned it, so the page may show the code to compare.
    // `consent: 2`: a phone that shows all three asked and may still answer, so the page shows the key for the two keys too.
    const open = n.consent && !n.consent.refused && Date.parse(n.consent.answerBy) > now();
    res.json({ state: n.expiresAt > now() ? 'waiting' : 'expired', ...(open ? { consent: 2 } : n.looked ? { looked: true } : {}) });
  });

  // ── The phone side (device-signed through DEVICE_ALLOWLIST) ────────────────────────

  // Before Face ID the phone asks who wanted this code (§3.6a item 6): the computer's browser, the
  // address it asked from, and how long ago. Shown to the member; it decides nothing here.
  router.post('/mobile/browsers/link/lookup', (req, res) => {
    if (off(res)) return;
    res.setHeader('Cache-Control', 'no-store');
    const svc = deps.pairing();
    const phoneId = phoneOf(req);
    const phone = svc && phoneId ? svc.devices.get(phoneId) : null;
    if (!svc || !phone) { res.status(503).json({ error: 'pairing-unavailable' }); return; }
    if (!svc.browserOn()) { res.status(503).json({ error: 'browser-devices-off', detail: 'Linking a computer is turned off on this agent.' }); return; }
    if (!linkerOf(svc, phone)) { res.status(403).json({ error: 'member-phone-required' }); return; }
    const b = (req.body ?? {}) as { nonce?: unknown; browserPublicKey?: unknown; consent?: unknown };
    const n = typeof b.nonce === 'string' ? nonces.get(b.nonce) : undefined;
    if (!n || n.state !== 'waiting' || n.expiresAt <= now() || n.key !== b.browserPublicKey) { res.status(410).json({ error: 'link-code-expired', detail: 'This code has expired. Show a new code on the computer.' }); return; }
    const consent = consents.offer(svc, phone.id, b.nonce as string, n, b.consent, req);
    if (consent === 'changed') { res.status(409).json({ error: 'consent-changed', detail: 'This approval was started by another version of the app. Show a new code on the computer.' }); return; }
    n.looked = true; // the computer may show its code now: this phone has scanned it
    res.json({ state: 'waiting', fingerprint: linkFingerprint(n.key), host: n.host, expiresAt: new Date(n.expiresAt).toISOString(), requester: requesterOf(n), ...(consent ? { consent } : {}) });
  });

  router.post('/mobile/browsers/link', (req, res) => {
    if (off(res)) return;
    res.setHeader('Cache-Control', 'no-store');
    const svc = deps.pairing();
    const phoneId = phoneOf(req);
    const phone = svc && phoneId ? svc.devices.get(phoneId) : null;
    if (!svc || !phone) { res.status(503).json({ error: 'pairing-unavailable' }); return; }
    if (!svc.browserOn()) { res.status(503).json({ error: 'browser-devices-off', detail: 'Linking a computer is turned off on this agent.' }); return; }
    const log = svc.teamLog();
    if (!log || !svc.keyLedger) { res.status(503).json({ error: 'pairing-unavailable' }); return; }
    const linker = linkerOf(svc, phone);
    const ownerLinks = linker?.key === OWNER_LINKED;
    // An owner who never shared anything has no log yet: the link writes its first rows. An unreadable one is never written to.
    if (log.healthState() !== 'ok' && !(ownerLinks && log.healthState() === 'absent')) {
      res.status(503).json(ownerLinks ? { error: 'link-not-recorded', detail: 'The agent can\'t save a linked computer right now. Try again in a minute.' } : { error: 'team-log-unavailable', detail: 'Try again in a minute.' });
      return;
    }
    if (!linker) { res.status(403).json({ error: 'member-phone-required' }); return; }
    if (linker.userId !== null && !svc.teamStanding(linker.userId)) { res.status(403).json({ error: 'person-unknown' }); return; }
    const b = (req.body ?? {}) as { browserPublicKey?: unknown; nonce?: unknown; machineId?: unknown; host?: unknown; expiresAt?: unknown };
    const t = now();
    const n = typeof b.nonce === 'string' ? nonces.get(b.nonce) : undefined;
    if (!n || n.state !== 'waiting' || n.expiresAt <= t || n.key !== b.browserPublicKey) { res.status(410).json({ error: 'link-code-expired', detail: 'This code has expired. Show a new code on the computer.' }); return; }
    // The host the computer is on is exactly the one this machine answered its nonce on.
    if (b.machineId !== deps.machineId() || typeof b.host !== 'string' || n.host !== b.host.toLowerCase()) { res.status(409).json({ error: 'wrong-machine' }); return; }
    const exp = typeof b.expiresAt === 'string' ? Date.parse(b.expiresAt) : NaN;
    // One minute more than the 30 days: the phone reckons from its own clock.
    if (!Number.isFinite(exp) || exp <= t || exp > t + LINK_MAX_DAYS * 86_400_000 + 60_000) { res.status(400).json({ error: 'bad-expiry' }); return; }
    // The row keeps the expiry as the phone signed it, so machines without this version accept the link too.
    const signedExpiry = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/.test(b.expiresAt as string) ? b.expiresAt as string : new Date(exp).toISOString();
    const key = n.key;
    const keyHash = deviceKeyHashOf(key);
    // A key already bound anywhere (a phone, or a computer linked on another machine) is never re-linked.
    if (log.state().bindings.has(keyHash) || log.state().browserLinks.has(keyHash)) { res.status(409).json({ error: 'already-linked' }); return; }
    // Allowance, counted from the replicated links (forgotten ones still count for the hour).
    // Both kinds of computer count together, against the replicated limits (member-browser-any-computer §3.5).
    const own = browserLimits(deps.config() as InstarConfig);
    const allowance = ownerLinks ? ownerComputerAllowance(svc, own, t) : computerAllowance(svc, linker.key, t);
    if (!allowance.ok && allowance.reason === 'browser-link-limit') { res.status(409).json({ error: 'browser-link-limit', detail: ownerLinks ? `You already have ${own.maxBrowsers} linked computers. Forget one in the app first.` : 'You already use as many computers as your team allows. Forget one in the app first.' }); return; }
    if (!allowance.ok) { res.status(429).json({ error: 'too-many-requests' }); return; }
    const raw = (req as Request & { rawBody?: Buffer }).rawBody;
    const signedHost = String((req as Request & { instarDeviceHost?: string }).instarDeviceHost ?? phone.host ?? '').toLowerCase();
    const timeMs = String(req.headers['x-instar-device-time'] ?? '');
    const sig = String(req.headers['x-instar-device-sig'] ?? '');
    if (!raw || raw.length > 1500 || !sig || !timeMs) { res.status(400).json({ error: 'bad-request' }); return; }
    const at = new Date(t).toISOString();
    const scope = linker.scope;
    const phoneKey = deviceKeyOf(phone);
    if (!phoneKey) { res.status(503).json({ error: 'pairing-unavailable' }); return; }
    const linkedByKeyHash = deviceKeyHashOf(phoneKey);
    const created = svc.devices.createLinkedBrowser({ browserPublicKey: key, host: b.host.toLowerCase(), userId: linker.userId, scope, linkedByDeviceId: phone.id, linkedByKeyHash, linkExpiresAt: new Date(exp).toISOString(), approvedAt: at });
    if (!created.ok) { res.status(409).json({ error: 'already-linked' }); return; }
    // The ledger activation (the replicated proof of the key), then the binding with the phone's
    // request. If either write fails, the computer is revoked again: never active without both.
    try {
      if (!svc.keyLedger.recordActivation(created.device, 'person-phone', at)) throw new Error('activation-not-written');
      if (ownerLinks) log.ensureConfinedFile(); // the first row of a new log: an empty list, never a missing one
      // Every machine must know the signing phone is the owner's before it can trust the link.
      const phoneRow = ownerLinks && log.state().bindings.get(linkedByKeyHash) !== 'owner' ? [{ type: 'phone-bind' as const, keyHash: linkedByKeyHash, deviceId: phone.id, boundTo: 'owner' }] : [];
      log.appendMachineEvents([...phoneRow, { type: 'browser-bind', keyHash, deviceId: created.device.id, boundTo: linker.key, linkedByDeviceId: phone.id, linkedByKeyHash, linkedAt: at, expiresAt: signedExpiry, scope, signed: { host: signedHost, timeMs, sig, bodyB64: raw.toString('base64url') } }]);
    } catch (err) {
      svc.reportTeamFault('Documents.linkRecord', err);
      // Undo in its own try: a failure here is reported, never a 500 (the registry revoke runs regardless).
      try { forgetLinkedBrowser(svc, created.device, at); } catch (undoErr) { svc.reportTeamFault('Documents.linkUndo', undoErr); } // @silent-fallback-ok — reported; the sweep retries the unbind
      res.status(503).json({ error: 'link-not-recorded', detail: 'The link could not be saved. Show a new code and try again.' });
      return;
    }
    n.state = 'linked';
    n.deviceId = created.device.id;
    res.status(201).json({ id: created.device.id, host: created.device.host, scope, expiresAt: new Date(exp).toISOString(), requester: requesterOf(n) });
  });

  router.get('/mobile/browsers', (req, res) => {
    if (off(res)) return;
    const svc = deps.pairing();
    const phone = svc && phoneOf(req) ? svc.devices.get(phoneOf(req)!) : null;
    if (!svc || !phone) { res.status(503).json({ error: 'pairing-unavailable' }); return; }
    const key = linkerOf(svc, phone)?.key;
    if (!key) { res.json({ browsers: [] }); return; }
    // From the replicated links, so a computer linked on a machine that is asleep is still listed.
    const { live } = linksOf(svc, key, now());
    const joined = joinedOf(svc, key, now()).live.map((l) => {
      const st = joinedComputerStanding(svc, l.keyHash, now());
      return { id: l.deviceId, host: l.host, fingerprint: linkFingerprint(l.browserPublicKey), linkedAt: l.linkedAt, expiresAt: st ? new Date(st.expiresAt).toISOString() : l.expiresAt, via: 'team-invite' as const };
    });
    res.json({ browsers: [...live.map((l) => { const body = linkBodyOf(l); const k = typeof body?.browserPublicKey === 'string' ? body.browserPublicKey : null; return { id: l.deviceId, host: typeof body?.host === 'string' ? body.host : null, fingerprint: k ? linkFingerprint(k) : null, linkedAt: l.linkedAt, expiresAt: l.expiresAt, via: 'person-phone' as const }; }), ...joined] });
  });

  router.post('/mobile/browsers/:id/forget', (req, res) => {
    if (off(res)) return;
    const svc = deps.pairing();
    const phone = svc && phoneOf(req) ? svc.devices.get(phoneOf(req)!) : null;
    if (!svc || !phone) { res.status(503).json({ error: 'pairing-unavailable' }); return; }
    const mine = linkerOf(svc, phone)?.key;
    // Only that person's own linked computer, found in the replicated links on any machine; else 404.
    const link = mine ? linksOf(svc, mine, now()).all.find((l) => l.deviceId === req.params.id && !l.unbound) : undefined;
    const joined = !link && mine ? joinedOf(svc, mine, now()).all.find((l) => l.deviceId === req.params.id && !l.unbound) : undefined;
    const key = link ? linkedKeyOf(link) : joined ? joined.browserPublicKey : null;
    if ((!link && !joined) || !key) { res.status(404).json({ error: 'unknown-computer' }); return; }
    forgetLinkedBrowser(svc, { id: (link ?? joined)!.deviceId, browserPublicKey: key }, new Date(now()).toISOString());
    res.json({ ok: true });
  });

  return router;
}
