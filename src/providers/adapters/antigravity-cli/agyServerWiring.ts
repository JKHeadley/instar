/**
 * The server-side wiring of the Antigravity spawn gates and their repairs (requests-C §3, §4),
 * kept out of server.ts so it can be tested with real implementations behind seams.
 *
 * What it builds:
 *  - `buildAgySpawnGatesConfig`: the AgySpawnGatesConfig server.ts installs at boot with
 *    `configureAgySpawnGates` (without it the gates admit everything);
 *  - D64 credit-drop attribution for helper C's `noteAgyCredits`: `creditDropOverlap`
 *    (local + peer run intervals, D81/D98) and `bookOwnerCreditUse`;
 *  - the repair actions: sign back in as the RECORDED identity (D52), the upgrade step then
 *    the canary, a config rewrite then a manifest re-record, the credit-closure verification;
 *  - D45/D63: the CLI /usage cross-check (only the elected reader calls it), whose
 *    identity-stamped snapshot is kept here and published on the quota route;
 *  - P14: the background identity refresh for accounts used in the last 24 h, paced, with
 *    the shed calls counted per day for the weekly line.
 *
 * Holds: agy's OAuth token is never read or copied (existence checks only, clause 6); agy is
 * never an internal LLM; the read-only `--mode plan --sandbox` mode is never used here.
 */
/*
 * RULE 3.1 RATIONALE (tmux send-keys/capture of agy's /usage pane (the D45/D63 cross-check) and JSON.parse of agy's MCP config):
 * - Criticality: Minor: the /usage reading only cross-checks the usage page reader, which is the authority for quota.
 * - Frequency: per elected-reader cadence (about hourly).
 * - Stability: Unstable: agy's TUI is a private surface.
 * - Fallback: a reading that does not parse is 'unknown' and never overrides the page reader; an unreadable MCP config is treated as absent.
 * - Verdict: deterministic + fixtures; signal only, never authority.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AccountQuotaSnapshot, SubscriptionAccount } from '../../../core/SubscriptionPool.js';
import type { AgyRepairEvent, AgySpawnGatesConfig, AgySpawnRefusal } from './admission.js';
import { AGY_POOL_FRAMEWORK, type AntigravityQuotaGate } from './quotaFailover.js';
import { agyHomeForPurpose, agySlotFolderOf } from './config.js';
import type { AgyUsagePanePorts, AgyCliUsageReading } from './cliUsage.js';
import type { AgyTmuxExec } from './signInHandOff.js';
import { buildLiteralSendArgs, chunkLiteralForTmux } from '../../../core/tmuxLiteralSend.js';
import type { AgyConversationTarget } from '../../../core/AgyTopicSessions.js';
import { derivedEventId } from '../../../core/appConversationText.js';

/** The synthetic gate id of the default home (no pool row); see placement.ts. */
const DEFAULT_HOME_GATE_ID = 'antigravity-cli:default-home';

// ── the CLI /usage snapshots (D45/D63) ───────────────────────────────────────

let cliSnapshots: Map<string, AccountQuotaSnapshot> | null = null;

/** The CLI /usage readings this machine took, by account id (served on the quota route). */
export function activeAgyCliSnapshots(): Map<string, AccountQuotaSnapshot> | null {
  return cliSnapshots;
}

export function setActiveAgyCliSnapshots(m: Map<string, AccountQuotaSnapshot> | null): void {
  cliSnapshots = m;
}

// ── D64: credit-drop attribution ─────────────────────────────────────────────

/** The pool row whose slot holds `home` (either purpose), or null. */
export function agyAccountForHome(accounts: readonly SubscriptionAccount[], home: string): SubscriptionAccount | null {
  const slot = agySlotFolderOf(home) ?? home;
  return accounts.find((a) => a.framework === AGY_POOL_FRAMEWORK && typeof a.configHome === 'string'
    && (agySlotFolderOf(a.configHome) ?? a.configHome) === slot) ?? null;
}

function accountFor(accounts: readonly SubscriptionAccount[], accountId: string | null, home: string): SubscriptionAccount {
  const byId = accountId ? accounts.find((a) => a.id === accountId) : null;
  const row = byId ?? agyAccountForHome(accounts, home);
  if (row) return row;
  // The default home (no pool row) books under the synthetic gate id.
  return { id: DEFAULT_HOME_GATE_ID, email: '', framework: AGY_POOL_FRAMEWORK, configHome: home } as unknown as SubscriptionAccount;
}

/**
 * D64/D81/D98: did an agent run on this account — on any machine — overlap the gap? Local
 * reservations are complete; a peer counts only for the span its served history covers,
 * and a peer view older than two pulls (or not covering the gap) counts AS overlap.
 */
export function makeAgyCreditDropOverlap(deps: {
  gate: () => AntigravityQuotaGate;
  listAccounts: () => readonly SubscriptionAccount[];
  now?: () => number;
  log?: (line: string) => void;
}): NonNullable<AgySpawnGatesConfig['creditDropOverlap']> {
  return ({ accountId, home, fromMs, toMs }) => {
    const nowMs = (deps.now ?? Date.now)();
    const account = accountFor(deps.listAccounts(), accountId, home);
    const hits = deps.gate().runsOverlapping(account, fromMs, toMs, nowMs);
    if (hits.length) {
      try { deps.log?.(`[antigravity-credits] ${account.id}: credit drop overlapped agent work (${hits.join(', ')}): precautionary pause`); } catch { /* @silent-fallback-ok — log only */ }
    }
    return hits.length > 0;
  };
}

/** D64: a drop no run overlapped is booked as unattributed account activity; no pause. */
export function makeAgyBookOwnerCreditUse(deps: {
  gate: () => AntigravityQuotaGate;
  listAccounts: () => readonly SubscriptionAccount[];
  now?: () => number;
  log?: (line: string) => void;
}): NonNullable<AgySpawnGatesConfig['bookOwnerCreditUse']> {
  return (e) => {
    const nowMs = (deps.now ?? Date.now)();
    const account = accountFor(deps.listAccounts(), e.accountId, e.home);
    deps.gate().bookUnattributedCreditUse(account.id, { fromMs: e.fromMs, toMs: e.toMs, detail: e.detail }, nowMs);
    try { deps.log?.(`[antigravity-credits] ${account.id}: unattributed account activity (no agent run overlapped); the account stays open. ${e.detail}`); } catch { /* @silent-fallback-ok — log only */ }
  };
}

// ── the tmux pane ports for CLI /usage ───────────────────────────────────────

/** AgyUsagePanePorts over tmux: the sign-in pane's isolated start/capture/kill plus send-keys. */
export async function makeAgyUsagePanePorts(opts: { exec?: AgyTmuxExec; tmuxPath?: string } = {}): Promise<AgyUsagePanePorts> {
  const { agyTmuxSignInPanePorts } = await import('./signInHandOff.js');
  const { execFile } = await import('node:child_process');
  const tmux: AgyTmuxExec = opts.exec ?? ((args) => new Promise((resolve, reject) => {
    execFile(opts.tmuxPath ?? 'tmux', [...args], { timeout: 15_000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => (err ? reject(err) : resolve(String(stdout))));
  }));
  const pane = agyTmuxSignInPanePorts({ exec: tmux });
  return {
    start: (name, argv, env, cwd) => pane.startPane(name, argv, env, cwd),
    // Each key is its own send-keys argument (`/usage` typed literally, then Enter).
    // Literal text goes through the shared funnel (buildLiteralSendArgs + chunkLiteralForTmux).
    sendKeys: async (name, keys) => {
      for (const k of keys) {
        if (k === 'Enter') { await tmux(['send-keys', '-t', `=${name}:`, 'Enter']); continue; }
        for (const chunk of chunkLiteralForTmux(k)) await tmux(buildLiteralSendArgs(`=${name}:`, chunk));
      }
    },
    capture: (name) => pane.capture(name),
    kill: (name) => pane.clearAndKill(name),
  };
}

// ── D45/D63: the CLI /usage cross-check ──────────────────────────────────────

export interface AgyCliUsageCheckDeps {
  listAccounts: () => readonly SubscriptionAccount[];
  launchPath: () => string | null;
  snapshots: Map<string, AccountQuotaSnapshot>;
  /** Seams (tests): the reader, the pane ports, the binary check. */
  read?: (input: Parameters<typeof import('./cliUsage.js').readAgyCliUsage>[0]) => Promise<AgyCliUsageReading>;
  ports?: () => Promise<AgyUsagePanePorts>;
  binaryVerified?: (bin: string) => boolean;
  log?: (line: string) => void;
  warn?: (line: string) => void;
}

/**
 * One CLI /usage reading for an account in its REVIEW (toolless) home, review-purpose env,
 * 45 s cap, pane always killed (helper C's readAgyCliUsage). A good reading is stamped with
 * the identity its own check confirmed (P10) and kept for the gate and the quota route.
 */
export function makeAgyCliUsageCheck(deps: AgyCliUsageCheckDeps): (accountId: string) => Promise<void> {
  const inFlight = new Map<string, Promise<void>>();
  return (accountId) => {
    const running = inFlight.get(accountId);
    if (running) return running;
    const p = (async () => {
      const account = deps.listAccounts().find((a) => a.id === accountId && a.framework === AGY_POOL_FRAMEWORK);
      if (!account || typeof account.configHome !== 'string' || !account.configHome || !account.email) {
        deps.warn?.(`[antigravity-quota] ${accountId}: no Antigravity row with a home and an email here; no CLI /usage check`);
        return;
      }
      const bin = deps.launchPath();
      if (!bin) { deps.warn?.(`[antigravity-quota] ${accountId}: agy is not installed here; no CLI /usage check`); return; }
      const home = agyHomeForPurpose(account.configHome, 'review');
      const slotDir = agySlotFolderOf(home) ?? path.dirname(home);
      const admission = await import('./admission.js');
      const read = deps.read ?? (await import('./cliUsage.js')).readAgyCliUsage;
      const ports = deps.ports ? await deps.ports() : await makeAgyUsagePanePorts();
      const r = await read({
        bin, home, slotDir, accountId, expectedEmail: account.email,
        binaryVerified: (deps.binaryVerified ?? admission.agyBinaryVerifiedForAccountUse)(bin),
        ports,
      });
      if (!r.ok) {
        deps.warn?.(`[antigravity-quota] ${accountId}: CLI /usage check did not read (${r.reason}); the suspect reading holds until its reset`);
        return;
      }
      // P10: the identity readAgyCliUsage confirmed (a wrong identity never returns ok).
      deps.snapshots.set(accountId, { ...r.snapshot, identity: account.email } as AccountQuotaSnapshot);
      deps.log?.(`[antigravity-quota] ${accountId}: CLI /usage read for the suspect-reading cross-check`);
    })().finally(() => inFlight.delete(accountId));
    inFlight.set(accountId, p);
    return p;
  };
}

// ── review-home config rewrite (D44) ─────────────────────────────────────────

/**
 * Put Instar's toolless config back in a REVIEW home: no MCP server, every plugin disabled
 * (agy's default config enables `swarm`). Other keys are kept. Returns whether it wrote.
 */
export function rewriteAgyReviewHomeConfig(home: string): boolean {
  let wrote = false;
  const writeJson = (file: string, value: unknown) => {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, file);
    wrote = true;
  };
  const mcp = path.join(home, '.gemini', 'config', 'mcp_config.json');
  let mcpObj: Record<string, unknown> | null = null;
  try { const v = JSON.parse(fs.readFileSync(mcp, 'utf8')); mcpObj = v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { mcpObj = fs.existsSync(mcp) ? null : {}; /* @silent-fallback-ok — absent = none; unparseable is rewritten */ }
  const servers = mcpObj && typeof mcpObj.mcpServers === 'object' && mcpObj.mcpServers ? Object.keys(mcpObj.mcpServers as object) : [];
  if (mcpObj === null || servers.length > 0) writeJson(mcp, { ...(mcpObj ?? {}), mcpServers: {} });
  const cfg = path.join(home, '.gemini', 'config', 'config.json');
  let cfgObj: Record<string, unknown> | null = null;
  try { const v = JSON.parse(fs.readFileSync(cfg, 'utf8')); cfgObj = v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { cfgObj = fs.existsSync(cfg) ? null : {}; /* @silent-fallback-ok — absent = no plugins */ }
  const plugins = cfgObj && cfgObj.plugins && typeof cfgObj.plugins === 'object' ? cfgObj.plugins as Record<string, unknown> : {};
  const enabled = Object.entries(plugins).filter(([, v]) => !(v && typeof v === 'object' && (v as { enabled?: unknown }).enabled === false));
  if (cfgObj === null || enabled.length > 0) {
    const off = Object.fromEntries(Object.entries(plugins).map(([k, v]) => [k, { ...(v && typeof v === 'object' ? v as object : {}), enabled: false }]));
    writeJson(cfg, { ...(cfgObj ?? {}), plugins: off });
  }
  return wrote;
}

// ── the repair actions (requests-C §4) ───────────────────────────────────────

export interface AgyRepairDeps {
  /** Sign a home back in as the account's RECORDED identity (D52). */
  signIn: (e: AgyRepairEvent) => Promise<void>;
  /** The §3.4 upgrade step, then the review canary. */
  upgradeThenCanary: () => Promise<void>;
  /** Rewrite Instar's config in a home, then re-record its manifest (review homes). */
  rewriteConfig: (home: string) => Promise<void>;
  /** D64: the credit-closure verification (one minimal run, before/after reads, one more read). */
  verifyCreditClosure: (e: AgyRepairEvent) => Promise<void>;
  warn?: (line: string) => void;
}

/**
 * The repair actions by refusal. Each (action, home) runs at most once at a time (the gates
 * already dedupe the events per 30 min). A failure is logged; the next spawn re-emits.
 */
export function makeAgyRepairActions(deps: AgyRepairDeps): Partial<Record<AgySpawnRefusal, (e: AgyRepairEvent) => Promise<void>>> {
  const running = new Set<string>();
  const once = (kind: string, fn: (e: AgyRepairEvent) => Promise<void>) => async (e: AgyRepairEvent): Promise<void> => {
    const key = `${kind}|${kind === 'upgrade' ? '*' : e.home}`;
    if (running.has(key)) return;
    running.add(key);
    try { await fn(e); } catch (err) {
      deps.warn?.(`[antigravity-repair] ${kind} for ${e.accountId ?? 'default home'} failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally { running.delete(key); }
  };
  const signIn = once('sign-in', deps.signIn);
  const config = once('config', (e) => deps.rewriteConfig(e.home));
  return {
    'antigravity-identity-mismatch': signIn,
    'antigravity-not-signed-in': signIn,
    'antigravity-work-home-not-signed-in': signIn,
    'antigravity-version-drift': once('upgrade', () => deps.upgradeThenCanary()),
    'antigravity-config-drift': config,
    'antigravity-home-integrity': config,
    'antigravity-credit-overflow': once('credits', deps.verifyCreditClosure),
  };
}

// ── P14: background identity refresh for accounts used in the last 24 h ─────

export const AGY_IDENTITY_REFRESH_WINDOW_MS = 24 * 60 * 60_000;
/** Pacer: at most this many background identity probes per 10-minute tick. */
export const AGY_BACKGROUND_PROBES_PER_TICK = 2;

export interface AgyBackgroundShedCounts { [day: string]: number }

/**
 * Keeps the identity verification of every account used in the last 24 h fresh (P14),
 * paced to AGY_BACKGROUND_PROBES_PER_TICK per tick. Calls the pacer sheds are counted per
 * day (persisted) for the weekly line (`agyBackgroundShedLine`).
 */
export class AgyIdentityRefresher {
  private readonly file: string | null;
  private timer: NodeJS.Timeout | null = null;
  private readonly inFlight = new Set<string>();

  constructor(private readonly deps: {
    listAccounts: () => readonly SubscriptionAccount[];
    gate: () => AntigravityQuotaGate;
    /** True when the home's verification is missing, expired or due for refresh. */
    refreshDue: (home: string, email: string | null, nowMs: number) => boolean;
    revalidate: (home: string, email: string | null) => Promise<void>;
    stateDir?: string;
    now?: () => number;
    perTick?: number;
  }) {
    this.file = deps.stateDir ? path.join(deps.stateDir, 'state', 'antigravity-background-shed.json') : null;
  }

  /** One pass; returns what it started and what the pacer shed. */
  tick(): { started: string[]; shed: string[] } {
    const nowMs = (this.deps.now ?? Date.now)();
    const due: Array<{ home: string; email: string | null }> = [];
    for (const a of this.deps.listAccounts()) {
      if (a.framework !== AGY_POOL_FRAMEWORK || typeof a.configHome !== 'string' || !a.configHome) continue;
      if (!this.deps.gate().usedWithin(a.id, AGY_IDENTITY_REFRESH_WINDOW_MS, nowMs)) continue;
      for (const purpose of ['work', 'review'] as const) {
        const home = agyHomeForPurpose(a.configHome, purpose);
        if (this.inFlight.has(home)) continue;
        if (this.deps.refreshDue(home, a.email ?? null, nowMs)) due.push({ home, email: a.email ?? null });
      }
    }
    const cap = this.deps.perTick ?? AGY_BACKGROUND_PROBES_PER_TICK;
    const start = due.slice(0, cap);
    const shed = due.slice(cap).map((d) => d.home);
    for (const d of start) {
      this.inFlight.add(d.home);
      void this.deps.revalidate(d.home, d.email).catch(() => undefined).finally(() => this.inFlight.delete(d.home));
    }
    if (shed.length) this.bookShed(shed.length, nowMs);
    return { started: start.map((d) => d.home), shed };
  }

  /** Calls shed per day (Pacific-agnostic: UTC date), newest 14 days. */
  shedCounts(): AgyBackgroundShedCounts {
    if (!this.file) return { ...this.memory };
    try {
      const v = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return v && typeof v === 'object' ? v as AgyBackgroundShedCounts : {};
    } catch { return {}; /* @silent-fallback-ok — none recorded yet */ }
  }

  private memory: AgyBackgroundShedCounts = {};
  private bookShed(n: number, nowMs: number): void {
    const day = new Date(nowMs).toISOString().slice(0, 10);
    const counts = this.shedCounts();
    counts[day] = (counts[day] ?? 0) + n;
    const keep = Object.keys(counts).sort().slice(-14);
    const next = Object.fromEntries(keep.map((k) => [k, counts[k]!]));
    if (!this.file) { this.memory = next; return; }
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
      const tmp = `${this.file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(next) + '\n', { mode: 0o600 });
      fs.renameSync(tmp, this.file);
    } catch { this.memory = next; /* @silent-fallback-ok — counted in memory */ }
  }

  start(intervalMs = 10 * 60_000): void {
    if (this.timer) return;
    this.timer = setInterval(() => { try { this.tick(); } catch { /* @silent-fallback-ok — next tick */ } }, intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

/** P14: the weekly line's count of background calls the pacer shed (last 7 days). */
export function agyBackgroundShedLine(counts: AgyBackgroundShedCounts, nowMs: number): string | null {
  const days = Array.from({ length: 7 }, (_, i) => new Date(nowMs - i * 86_400_000).toISOString().slice(0, 10));
  const per = days.map((d) => counts[d] ?? 0);
  const total = per.reduce((a, b) => a + b, 0);
  if (total === 0) return null;
  return `Antigravity background checks postponed to keep usage low: ${total} this week (most in one day: ${Math.max(...per)}).`;
}

// ── the spawn-gates config ───────────────────────────────────────────────────

export interface AgySpawnGatesWiringDeps {
  agentId: string;
  machineDir: string;
  launchPath: () => string | null;
  gate: () => AntigravityQuotaGate;
  listAccounts: () => readonly SubscriptionAccount[];
  repairActions: Partial<Record<AgySpawnRefusal, (e: AgyRepairEvent) => Promise<void>>>;
  /** Seam: the identity probe (default: policy.verifyAgyHomeIdentity with the 15 s chosen-candidate budget). */
  verifyIdentity?: (bin: string, home: string, email: string | null, timeoutMs: number) => Promise<'match' | 'mismatch' | 'unverified'>;
  instarMcpServers?: readonly string[];
  /** D118/D120: the owner-only credit-override refusal (creditVerification.ts's coordinator). */
  ownerCreditVerificationNeeded?: AgySpawnGatesConfig['ownerCreditVerificationNeeded'];
  log?: (line: string) => void;
}

export async function buildAgySpawnGatesConfig(deps: AgySpawnGatesWiringDeps): Promise<AgySpawnGatesConfig> {
  const { AGY_CHOSEN_PROBE_TIMEOUT_MS } = await import('./admission.js');
  const { AGY_INSTAR_MCP_SERVER_NAMES } = await import('./workHomeMcp.js');
  const verify = deps.verifyIdentity ?? (async (bin: string, home: string, email: string | null, timeoutMs: number) => {
    const { verifyAgyHomeIdentity } = await import('./policy.js');
    return (await verifyAgyHomeIdentity(bin, home, email, undefined, Date.now, timeoutMs)).verdict;
  });
  const revalidating = new Set<string>();
  return {
    agentId: deps.agentId,
    instarMcpServers: deps.instarMcpServers ?? AGY_INSTAR_MCP_SERVER_NAMES,
    launchPath: deps.launchPath,
    machineDir: deps.machineDir,
    // repair: the default sink (DegradationReporter, internalOnly — never Needs-you).
    repairActions: deps.repairActions,
    probeIdentity: (bin, home, email) => verify(bin, home, email, AGY_CHOSEN_PROBE_TIMEOUT_MS),
    revalidate: (home, email) => {
      const bin = deps.launchPath();
      if (!bin || revalidating.has(home)) return;
      revalidating.add(home);
      void verify(bin, home, email, AGY_CHOSEN_PROBE_TIMEOUT_MS).catch(() => 'unverified').finally(() => revalidating.delete(home));
    },
    creditDropOverlap: makeAgyCreditDropOverlap({ gate: deps.gate, listAccounts: deps.listAccounts, ...(deps.log ? { log: deps.log } : {}) }),
    bookOwnerCreditUse: makeAgyBookOwnerCreditUse({ gate: deps.gate, listAccounts: deps.listAccounts, ...(deps.log ? { log: deps.log } : {}) }),
    ...(deps.ownerCreditVerificationNeeded ? { ownerCreditVerificationNeeded: deps.ownerCreditVerificationNeeded } : {}),
  };
}

/** A fresh, empty scratch folder for a minimal verification run (never a repo or a home). */
export function agyScratchCwd(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'agy-scratch-verify-'));
}

/**
 * D92/§19: SessionManager already HELD this conversation's message (durably, replayed when
 * the wall lifts) and sent the one capacity-wait notice. Inbound callers must not hold,
 * retry or explain the same message a second time: treat it as taken into custody.
 */
export function agyConversationHeldBySessionManager(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { agyAccountsWalled?: unknown }).agyAccountsWalled === true;
}

// ── D94: the capacity-wait / group-switch / lost-resume notices, deterministic + retried ──

export type AgyNoticeTarget = AgyConversationTarget;

/** The slice of AppConversationService an Antigravity notice into an app conversation needs. */
export interface AgyAppNoticeSink {
  liveConversation(conversationKey: string): unknown;
  store: {
    hasEvent(conversationKey: string, eventId: string): boolean;
    append(ev: { eventId: string; conversationKey: string; messageId: string; role: 'agent'; text: string; at: string; machineId: string; kind: 'message' }): void;
  };
  deps: { machineId(): string };
  /** The push trigger, as every server-written agent message calls it. */
  onAgentReplyAppended(conversationKey: string, messageId: string): void;
}

/**
 * Wave 3: an Antigravity notice (capacity wait, group switch, lost resume, withdrawn model)
 * into an APP conversation, written as a server agent message there (the same shape as the
 * app's credential notice) with its push. The event id derives from the notice key, so a
 * retried send appends nothing twice. Throws when the conversation is not here (the outbox
 * keeps it queued and retries). This is a notice, never an answer: it does not call
 * noteAgyConversationAnswered.
 */
export function sendAgyAppNotice(sink: AgyAppNoticeSink | null, conversationKey: string, text: string, noticeKey: string, nowMs: number = Date.now()): void {
  if (!sink) throw new Error('app conversations are not running');
  if (!sink.liveConversation(conversationKey)) throw new Error('the app conversation is not live on this machine');
  const eventId = derivedEventId('ag', conversationKey, `agy-notice:${noticeKey}`);
  if (sink.store.hasEvent(conversationKey, eventId)) return;
  const messageId = derivedEventId('am', conversationKey, `agy-notice:${noticeKey}`);
  sink.store.append({ eventId, conversationKey, messageId, role: 'agent', text, at: new Date(nowMs).toISOString(), machineId: sink.deps.machineId(), kind: 'message' });
  try { sink.onAgentReplyAppended(conversationKey, messageId); } catch { /* @silent-fallback-ok — the notice is stored; the push is best-effort */ }
}

interface AgyQueuedNotice { key: string; target: AgyNoticeTarget; text: string; attempts: number; nextAtMs: number; firstAtMs: number }

/** Retry spacing after a failed send; the last one repeats until the notice expires. */
export const AGY_NOTICE_RETRY_MS: readonly number[] = Object.freeze([30_000, 2 * 60_000, 10 * 60_000, 30 * 60_000]);
/** A notice nobody could deliver for this long is dropped (and logged): the wait itself is over or moot. */
export const AGY_NOTICE_TTL_MS = 24 * 60 * 60_000;

/**
 * D94: SessionManager's Antigravity notices go through Instar's deterministic notice path
 * (never the LLM tone gate, which can fail closed under load), with retries. A failed send
 * STAYS QUEUED (0600 JSON, survives a restart) and is retried; a notice key already queued
 * or delivered in this episode is not sent twice.
 */
export class AgyNoticeOutbox {
  private timer: NodeJS.Timeout | null = null;
  private draining = false;
  private readonly sent = new Map<string, number>();

  constructor(private readonly deps: {
    file: string | null;
    /** The deterministic send; throws (or rejects) when not delivered. */
    send: (target: AgyNoticeTarget, text: string, key: string) => Promise<void>;
    /** Called once a notice is delivered (D113: covers the conversation's waiting messages). */
    onSent?: (target: AgyNoticeTarget, key: string) => void;
    now?: () => number;
    warn?: (line: string) => void;
  }) {}

  private nowMs(): number { return (this.deps.now ?? Date.now)(); }

  private memory: AgyQueuedNotice[] = [];
  list(): AgyQueuedNotice[] {
    if (!this.deps.file) return [...this.memory];
    try {
      const v = JSON.parse(fs.readFileSync(this.deps.file, 'utf8'));
      return Array.isArray(v) ? v.filter((r) => r && typeof r.key === 'string' && typeof r.text === 'string') : [];
    } catch { return []; /* @silent-fallback-ok — nothing queued */ }
  }

  private write(rows: AgyQueuedNotice[]): void {
    if (!this.deps.file) { this.memory = rows; return; }
    try {
      fs.mkdirSync(path.dirname(this.deps.file), { recursive: true, mode: 0o700 });
      const tmp = `${this.deps.file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(rows) + '\n', { mode: 0o600 });
      fs.renameSync(tmp, this.deps.file);
    } catch (err) {
      this.memory = rows;
      this.deps.warn?.(`[antigravity-notice] outbox write failed (kept in memory): ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** Queue a notice and try it now. Same key ⇒ one notice. */
  enqueue(target: AgyNoticeTarget, text: string, key: string): Promise<void> {
    const now = this.nowMs();
    const sentAt = this.sent.get(key);
    if (sentAt !== undefined && now - sentAt < AGY_NOTICE_TTL_MS) return Promise.resolve();
    const rows = this.list();
    if (!rows.some((r) => r.key === key)) {
      rows.push({ key, target, text, attempts: 0, nextAtMs: now, firstAtMs: now });
      this.write(rows);
    }
    return this.drain();
  }

  /** Send every due notice; a failure stays queued with the next retry time. */
  async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    try {
      const now = this.nowMs();
      const rows = this.list();
      const keep: AgyQueuedNotice[] = [];
      for (const r of rows) {
        if (now - r.firstAtMs > AGY_NOTICE_TTL_MS) {
          this.deps.warn?.(`[antigravity-notice] ${r.key}: not delivered after ${r.attempts} tries in 24 h; dropped`);
          continue;
        }
        if (r.nextAtMs > now) { keep.push(r); continue; }
        try {
          await this.deps.send(r.target, r.text, r.key);
          this.sent.set(r.key, now);
          try { this.deps.onSent?.(r.target, r.key); } catch { /* @silent-fallback-ok — the notice itself was delivered */ }
        } catch (err) {
          const attempts = r.attempts + 1;
          const wait = AGY_NOTICE_RETRY_MS[Math.min(attempts - 1, AGY_NOTICE_RETRY_MS.length - 1)]!;
          keep.push({ ...r, attempts, nextAtMs: now + wait });
          this.deps.warn?.(`[antigravity-notice] ${r.key}: send failed (try ${attempts}); kept, retry in ${Math.round(wait / 1000)} s: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      // Rows enqueued while we were sending are kept too.
      const after = this.list().filter((r) => !rows.some((o) => o.key === r.key));
      this.write([...keep, ...after]);
    } finally { this.draining = false; }
  }

  start(intervalMs = 30_000): void {
    if (this.timer) return;
    this.timer = setInterval(() => { void this.drain().catch(() => undefined); }, intervalMs);
    this.timer.unref?.();
  }

  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null; }
}

// ── D105: when this machine last read an account's credit balance ────────────

let balanceReadAt: ((account: SubscriptionAccount) => number | null) | null = null;

/** Installed by server.ts (helper C's credit cache); null source ⇒ unknown. */
export function setAgyBalanceReadTimeSource(fn: ((account: SubscriptionAccount) => number | null) | null): void {
  balanceReadAt = fn;
}

export function agyLocalBalanceReadAtMs(account: SubscriptionAccount): number | null {
  try { return balanceReadAt?.(account) ?? null; } catch { return null; /* @silent-fallback-ok — unknown */ }
}

/**
 * D105: the OLDEST last balance read among the holders (this machine + each peer that
 * published one). Any holder with no read ⇒ null (unknown ⇒ the gate keeps 7 days).
 */
export function agyOldestBalanceReadMs(local: number | null, peers: ReadonlyArray<{ lastBalanceReadAtMs?: number | null }>): number | null {
  const all = [local, ...peers.map((p) => p.lastBalanceReadAtMs ?? null)];
  if (all.some((t) => t === null || !Number.isFinite(t as number))) return null;
  return Math.min(...(all as number[]));
}

// ── requests-C §4: sign a home back in as the RECORDED identity (D52) ────────

export interface AgyRecordedSignInDeps {
  launchPath: () => string | null;
  /** The account's own Google browser profile (Playwright Profile Registry), or null. */
  profileFor: (email: string) => { profileId: string; userDataDir: string | null } | null;
  /** `<stateDir>/scripts/browser` (chrome-js.sh lives there). */
  browserScriptsDir: string;
  listAccounts: () => readonly SubscriptionAccount[];
  /** An owner item for a PHYSICAL step only (phone tap, passkey, CAPTCHA), one action (D52). */
  raiseOwnerItem: (item: { key: string; title: string; action: string; url?: string }) => void;
  /** Agent repair queue (never Needs-you). */
  repair: (item: { home: string; accountId: string; detail: string }) => void;
  log?: (line: string) => void;
  /** Seams (tests). */
  exec?: (cmd: string, args: readonly string[], timeoutMs: number) => Promise<{ code: number; stdout: string }>;
  run?: typeof import('./signInHandOff.js').runAgyCliSignIn;
  sleep?: (ms: number) => Promise<void>;
  /** Monotonic clock seam (tests); production uses performance.now. */
  now?: () => number;
}

/**
 * The sign-in repair for a not-signed-in / wrong-identity home: helper C's runAgyCliSignIn in
 * an isolated tmux pane, the code read from the sign-in page in the account's OWN browser
 * profile (never another account's), signed in only as the recorded email. A review home
 * gets its integrity manifest re-recorded after a good sign-in (D28).
 */
export function makeAgyRecordedIdentitySignIn(deps: AgyRecordedSignInDeps): (e: AgyRepairEvent) => Promise<void> {
  const exec = deps.exec ?? (async (cmd: string, args: readonly string[], timeoutMs: number) => {
    const { execFile } = await import('node:child_process');
    return new Promise<{ code: number; stdout: string }>((resolve) => {
      execFile(cmd, [...args], { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
        resolve({ code: err ? (typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0, stdout: String(stdout ?? '') });
      });
    });
  });
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => { const t = setTimeout(r, ms); t.unref?.(); }));
  return async (e) => {
    const bin = deps.launchPath();
    const row = e.accountId ? deps.listAccounts().find((a) => a.id === e.accountId) : null;
    const email = row?.email ?? e.expectedEmail ?? null;
    if (!bin || !email || !e.accountId) {
      deps.repair({ home: e.home, accountId: e.accountId ?? 'default-home', detail: `sign-in not started: ${!bin ? 'agy not installed' : 'no recorded email for this home'}` });
      return;
    }
    const profile = deps.profileFor(email);
    if (!profile || !profile.userDataDir) {
      deps.repair({ home: e.home, accountId: e.accountId, detail: `sign-in not started: no Google browser profile for ${email} (the agent creates one with /subscription-signin)` });
      return;
    }
    const { agyTmuxSignInPanePorts, runAgyCliSignIn } = await import('./signInHandOff.js');
    const { agyHomeIsSignedIn } = await import('./config.js');
    const pane = agyTmuxSignInPanePorts();
    const readPage = async (origin: string, timeoutMs = 20_000): Promise<string> => {
      const r = await exec(path.join(deps.browserScriptsDir, 'chrome-js.sh'), [profile.profileId, '--read-page', origin, '0'], timeoutMs);
      if (r.code !== 0) return '';
      try { const p = JSON.parse(r.stdout.trim()) as { text?: unknown }; return typeof p.text === 'string' ? p.text : ''; } catch { return ''; /* @silent-fallback-ok — unread page = retry */ }
    };
    const runPageJs = async (js: string, origin: string, timeoutMs: number): Promise<string> => {
      const r = await exec(path.join(deps.browserScriptsDir, 'chrome-js.sh'), [profile.profileId, js, origin], timeoutMs);
      return r.code === 0 ? r.stdout.trim() : '';
    };
    const isReview = typeof row?.configHome === 'string' && row.configHome
      ? agyHomeForPurpose(row.configHome, 'review') === e.home
      : path.basename(e.home) === 'toolless';
    const run = deps.run ?? runAgyCliSignIn;
    const r = await run({
      bin, home: e.home, accountId: e.accountId, recordedEmail: email, cwd: agyScratchCwd(),
      ports: {
        ...pane,
        obtainCode: async ({ url }) => {
          const { obtainAgyCodeViaChrome } = await import('./googleCodeFlow.js');
          return obtainAgyCodeViaChrome({
            open: async (u, ms) => { await exec('/usr/bin/open', ['-na', 'Google Chrome', '--args', `--user-data-dir=${profile.userDataDir}`, u], ms); },
            readPage: (origin, ms) => readPage(origin, ms),
            runJs: (js, origin, ms) => runPageJs(js, origin, ms),
            sleep,
            now: deps.now ?? (() => performance.now()),
          }, { url, email, physicalAction: `Approve the Google sign-in for ${email} on your phone` });
        },
        verifyIdentity: async (h, expected) => {
          const { verifyAgyHomeIdentity } = await import('./policy.js');
          return (await verifyAgyHomeIdentity(bin, h, expected)).verdict;
        },
        isSignedIn: (h) => agyHomeIsSignedIn(h),
        raiseOwnerItem: deps.raiseOwnerItem,
        repair: deps.repair,
        onSignedIn: (h) => {
          if (!isReview) return;
          void import('./admission.js').then((m) => m.recordAgyHomeManifest(h, 'sign-in')).catch(() => undefined);
        },
        ...(deps.log ? { log: deps.log } : {}),
      },
    });
    deps.log?.(`[antigravity-repair] ${e.accountId}: sign-in ${r.ok ? 'finished' : `did not finish (${r.step})`}`);
  };
}
