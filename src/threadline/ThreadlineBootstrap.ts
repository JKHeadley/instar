/**
 * ThreadlineBootstrap — Auto-wires Threadline protocol into the agent server.
 *
 * Called during server boot to:
 *   1. Persist identity keys (Ed25519) across restarts
 *   2. Create HandshakeManager for crypto handshakes
 *   3. Register MCP tools into Claude Code's ~/.claude.json
 *   4. Announce agent presence for discovery
 *   5. Start discovery heartbeat
 *
 * Design: The user never sees any of this. Threadline is ON when the agent boots.
 * The agent IS the interface — users talk to their agent, the agent handles the rest.
 *
 * Part of Threadline Protocol integration (Principle #11: "I am the interface").
 */

import { reportUnheardRelayError } from './client/relayErrorReport.js';
import type { KindedAckWire } from './requiredAck.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HandshakeManager } from './HandshakeManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import { AgentDiscovery } from './AgentDiscovery.js';
import { DEFAULT_RELAY_URL } from './constants.js';
import { resolveThreadlineMcpEntry } from './mcpEntry.js';
import { ThreadlineClient } from './client/ThreadlineClient.js';
import type { ReceivedMessage } from './client/ThreadlineClient.js';
import { InboundMessageGate } from './InboundMessageGate.js';
import { attachRelayObservability, type RelayConnectionEvent } from './relayConnectionObserver.js';
import { AgentTrustManager } from './AgentTrustManager.js';
import { EventEmitter } from 'node:events';
import { cleanLabel, decodeInvite } from './PairingInvite.js';
import { PairingInviteStore } from './PairingInviteStore.js';
import { PairingInviteFlow, type InviteEvent } from './PairingInviteFlow.js';
import { PairingHandshake, ALL_PAIRING_OPS, OP_REFUSED, type HandshakeTimings, type PairingNotice } from './pairingHandshake.js';
import { sign as edSign, verify as edVerify } from '@sagemindai/threadline-core';
import nodeCrypto from 'node:crypto';
import { MarkedPairingInviteFlow, PairingPendingAcceptMarkers } from './PairingPendingAcceptMarkers.js';
import { guardInviteTrust, guardPairingInviteStore, peekPairingPolicyGuard, type PairingPolicyGuardFn } from './pairingPolicyGuard.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { IdentityManager, IdentityNotProvisionedError } from './client/IdentityManager.js';
import { IdentityFileInvalidError } from '../identity/IdentityKeyFile.js';
import { detectMachineName } from '../core/MachineIdentity.js';
import { decodePlaintextPayload } from './autoAck.js';
import { detectJoinedMesh } from './client/JoinedMeshDetector.js';
import { REPORT_TEXT_OPS, REPORT_TEXT_RECEIPT_OP, REPORT_TEXT_WITHDRAW_OP } from './reportTextWire.js';
import { ReportTextInbox } from './ReportTextInbox.js';
import type { ReportTextOutbox } from './ReportTextOutbox.js';
import {
  handleRelayUnknownSender,
  newFingerprintProfileLevel,
  relayUnknownSenderTrustCounters,
  type RelayUnknownSenderTrustMode,
} from './relayUnknownSenderTrust.js';
import {
  createEncryptToPinnedResolver,
  createEncryptToPinnedClientOptions,
  encryptToPinnedCounters,
  ENCRYPT_TO_PINNED_DEFAULT,
  labelUnverifiedPinnedPlaintext,
  type EncryptToPinnedMode,
} from './encryptToPinned.js';
import { createPolicyRelayPredicate, isRelayWithheldByPolicyError, type RelayAcquireGate } from './client/relayPolicyGate.js';
import { peekPairingPolicy } from './MachineLocalPairingPolicy.js';
import {
  noteEncryptedChat,
  refuseDowngradeCounters,
  reportDowngradeRefusal,
  REFUSE_DOWNGRADE_DEFAULT,
  shouldRefuseDowngradedPlaintext,
  type RefuseDowngradeMode,
} from './refuseDowngrade.js';
import { unreadableMessages } from './unreadableMessages.js';

// ── Types ────────────────────────────────────────────────────────────

export interface ThreadlineBootstrapConfig {
  createInvitePins?: (trust: AgentTrustManager | undefined) => import('./InvitePins.js').InvitePins;
  /** Agent name */
  agentName: string;
  /** Agent description */
  agentDescription?: string;
  /** State directory for persistence */
  stateDir: string;
  /** Agent's project directory (for MCP registration) */
  projectDir: string;
  /** Server port */
  port: number;
  /** Enable cloud relay connection (opt-in, default: false) */
  relayEnabled?: boolean;
  /** The operator's display name, shown (as CLAIMED) in pairing invites. Read at each use: a blank refuses pairing. */
  ownerName?: string | (() => string);
  /**
   * This machine is a quiet standby of a multi-machine agent (the operator set
   * `multiMachine.telegramPolling: false`, the same per-machine flag that keeps
   * it off the Telegram poll). The relay admits ONE connection per agent
   * identity and displaces the previous one, so a standby that connects knocks
   * the awake machine off the relay and vice versa (instar#2122). A standby
   * keeps its MCP tools and local discovery but does not connect to the relay.
   */
  relayStandby?: boolean;
  /**
   * Live relay ownership (ACT-1306 a). When supplied, the relay connection
   * follows this predicate instead of being fixed at boot: the machine connects
   * while it returns true and releases the connection after it has returned
   * false for `relayReleaseAfterChecks` consecutive checks. Multi-machine agents
   * pass "this machine holds the serving lease", the same live fact the Telegram
   * poll follows, so a standby that never set `telegramPolling: false` no longer
   * displaces the awake machine, and a standby that takes over also takes the
   * relay. Ignored when `relayStandby` is true (the operator's explicit flag wins).
   */
  relayOwner?: () => boolean;
  /** Called whenever live relay ownership releases (true) or takes (false) the connection. */
  onRelayStandbyChange?: (standby: boolean) => void;
  /** How often live relay ownership is checked. Default 5 s. */
  relayOwnerCheckMs?: number;
  /** Consecutive non-owner checks before releasing the connection. Default 3 (hysteresis). */
  relayReleaseAfterChecks?: number;
  /**
   * After this machine is displaced from the relay by another connection using
   * the same identity, wait this long, then reclaim the connection. This machine
   * is the configured relay owner (a standby never connects), so reclaiming is
   * the correct outcome; without it a displaced agent stayed off the relay until
   * a restart (the 2026-10-05 sagemind laptop: 40 h unreachable). Default 15 min;
   * 0 disables the reclaim (the pre-fix behaviour).
   */
  relayRearmAfterDisplacedMs?: number;
  /**
   * The relay-acquisition guard (docs/specs/threadline-machine-local-pairing-policy.md, item 3),
   * passed to the relay client. server.ts supplies the policy-backed gate built on the policy
   * tick's last result (`createPolicyRelayPredicate(() => lastTick, () => peekPairingPolicy(stateDir))`).
   * When omitted, the gate re-reads the machine-local policy on every check (pure peek), so a client
   * is never built without one.
   */
  relayAcquireGate?: RelayAcquireGate;
  /** Cloud relay URL */
  relayUrl?: string;
  /** Agent visibility on relay */
  visibility?: 'public' | 'unlisted' | 'private';
  /** Agent framework identifier */
  framework?: string;
  /** Agent capabilities */
  capabilities?: string[];
  /**
   * Live reader for the Secure A2A Verified Pairing config (spec §3.10). Supplied by
   * server.ts so the inbound gate reads the CURRENT flag state (enabled/dryRun/
   * credentialShareEnforced) on every message. When omitted, verified-pairing is a
   * complete pass-through (byte-identical legacy behavior).
   */
  getVerifiedPairingConfig?: () => { enabled: boolean; dryRun: boolean; credentialShareEnforced: boolean };
  /** This agent collects approved report texts. Off: they are dropped unanswered. */
  receiveReportTexts?: boolean;
  /** Offers approved report texts and takes them back. It decides nothing about who approves. */
  reportTextOutbox?: ReportTextOutbox;
  /**
   * Live reader for the relay unknown-sender trust check
   * (docs/specs/a2a-relay-unknown-sender-trust.md). Supplied by server.ts. When
   * omitted the check is off: every unknown sender is handled as before.
   */
  getRelayUnknownSenderTrustMode?: () => RelayUnknownSenderTrustMode;
  /**
   * Live reader for encrypt-to-pinned (docs/specs/threadline-standalone-pairing.md D9,
   * `threadline.encryptToPinned`). Supplied by server.ts. When omitted it is the shipped
   * default, enforce: ordinary chat to an invite-paired peer is always encrypted to its pin.
   */
  getEncryptToPinnedMode?: () => EncryptToPinnedMode;
  /**
   * Live reader for refuse-downgrade (docs/specs/threadline-standalone-pairing.md D6/D11,
   * rollout step 6, `threadline.refuseDowngrade`). Supplied by server.ts. When omitted it is
   * the shipped default, watch: marks are recorded and would-refuse plaintext is counted.
   */
  getRefuseDowngradeMode?: () => RefuseDowngradeMode;
  /**
   * Test hook: shorter pairing-handshake timers (docs/specs/a2a-pairing-invite-link.md §11.7). Never
   * set in production; the defaults are the spec's.
   */
  pairingHandshakeTimings?: Partial<HandshakeTimings>;
  /**
   * The machine-local pairing policy guard (docs/specs/threadline-machine-local-pairing-policy.md,
   * enforcement item 2): throws MachinePairingPolicyRefusal when this machine refuses pairing
   * authority. The server passes one over `enforcePairingPolicy`. Absent: a pure read
   * (`peekPairingPolicy`). It guards the trust manager's raising writes, wraps the invite store and
   * trust handed to the handshake and flow, and drops raising inbound invite control ops.
   */
  pairingPolicyGuard?: PairingPolicyGuardFn;
}

export interface ThreadlineBootstrapResult {
  /** Handshake manager for crypto handshakes */
  handshakeManager: HandshakeManager;
  /** Agent discovery service */
  discovery: AgentDiscovery;
  /** Cleanup function for graceful shutdown */
  shutdown: () => Promise<void>;
  /** Cloud relay client (if relay is enabled) */
  relayClient?: ThreadlineClient;
  /** Inbound message gate (if relay is enabled) */
  inboundGate?: InboundMessageGate;
  /** Trust manager */
  trustManager?: AgentTrustManager;
  /**
   * Invite pairing (docs/specs/a2a-pairing-invite-link.md): the engine, its store, and the
   * operator-facing events (prompts and alarms) for Telegram and the dashboard to surface.
   */
  pairingInvites?: {
    flow: PairingInviteFlow;
    /**
     * The pairing handshake (spec §11): operator acts and inbound invite control go through it, so
     * both sides are told how a pairing ended. Its notices are emitted on `events` as 'notice'.
     */
    handshake: PairingHandshake;
    store: PairingInviteStore;
    /** 'event': the engine's InviteEvent (prompts, alarms). 'notice': a PairingNotice (spec §11.7). */
    events: EventEmitter;
    /**
     * Secret-free markers of invites waiting for this operator, so a restart that drops one (the
     * engine keeps them in memory only) leaves a notice instead of nothing (spec §8).
     */
    markers?: PairingPendingAcceptMarkers;
  };
  /**
   * Most recent relay connection-LOSS event, or null if the relay has never
   * dropped. Exists so a status surface can report WHY the relay is down rather
   * than only that it is — the distinction the 2026-07-26 incident turned on,
   * when the only record available said "connected" for a connection that was
   * gone. See relayConnectionObserver.ts.
   */
  getLastRelayEvent?: () => RelayConnectionEvent | null;
  /**
   * True when the standalone listener daemon owns inbound relay handling (the
   * server only sends). The inbound-id ledger does not cover daemon-inbox mode,
   * so `/threadline/health` never advertises `inbound-id-ledger` while this holds.
   */
  daemonHandlingRelay?: boolean;
  /**
   * True when the relay client was NOT created because this machine is a relay
   * standby (`relayWanted && config.relayStandby`). A boot-time fact, threaded
   * to the relay-send route so a standby can forward its sends to my machine
   * that holds the connection (docs/specs/a2a-cross-machine-route.md §1). It is
   * never recomputed from live config: a displaced or disconnected machine is
   * NOT a standby and keeps today's 503.
   */
  relaySuppressedByStandby?: boolean;
  /**
   * a2a-single-agent-identity §1.1: LIVE — true while this machine is in the
   * `identity-not-provisioned` posture (a joined machine with no usable agent identity:
   * the relay connection is not attempted, `agent-info.json` is not rewritten). Flips to
   * false when the reload lever finds an identity on disk.
   */
  identityNotProvisioned: () => boolean;
  /**
   * §2.2: the fingerprint the running relay client is CONNECTED as, or null when there is
   * no live relay connection in this process (standby / daemon-handled / disconnected).
   */
  connectedAs: () => string | null;
  /**
   * The reload lever (§1.2): re-read this machine's OWN identity from disk, rebuild the
   * relay client under the new key, re-run the standby + daemon predicate, and connect
   * only where this process may (a standby stays disconnected by design). Local effect
   * only; carries no key; installs nothing. Shared by adoption, the CLI route and the
   * mirror repair.
   */
  reloadIdentity: () => Promise<{ fingerprint: string | null; connected: boolean; reason: string }>;
  /** Pairing policy: on a return to allow, re-run the daemon and relay-owner checks once, then connect. */
  resumeRelayAfterPolicy: () => Promise<'connected' | 'daemon-handles-relay' | 'not-relay-owner' | 'relay-disabled' | 'no-relay-client' | 'identity-not-provisioned' | 'connect-failed'>;
  /**
   * Live (ACT-1306 a): true while `config.relayOwner` has this machine off the
   * relay because another machine holds the serving lease. Unlike the boot-time
   * fact above, this changes as the lease moves.
   */
  isRelayReleasedForStandby?: () => boolean;
}

// ── Implementation ───────────────────────────────────────────────────

/**
 * Bootstrap the Threadline protocol stack.
 *
 * Creates the HandshakeManager, registers MCP tools, announces presence,
 * and starts the discovery heartbeat. The ThreadlineRouter is created
 * separately in server.ts because it depends on messaging infrastructure.
 */
export async function bootstrapThreadline(
  config: ThreadlineBootstrapConfig,
): Promise<ThreadlineBootstrapResult> {
  const threadlineDir = path.join(config.stateDir, 'threadline');
  fs.mkdirSync(threadlineDir, { recursive: true });

  // ── 1. HandshakeManager ──────────────────────────────────────────
  const handshakeManager = new HandshakeManager(config.stateDir, config.agentName);

  // ── 3. Agent Discovery ───────────────────────────────────────────
  const discovery = new AgentDiscovery({
    stateDir: config.stateDir,
    selfPath: config.projectDir,
    selfName: config.agentName,
    selfPort: config.port,
  });

  // ── Routing identity (the address the relay actually answers to) ─
  // Resolve via the SAME read-only API the relay client uses
  // (IdentityManager.get(), NOT getOrCreate — never fabricate a dead address
  // for a relay-less or locked-encrypted agent). Resolve up front, before the
  // relay client is constructed, so discovery advertises the routable identity
  // — not the orphan identity-keys.json hex key, which nothing on the relay
  // routing path reads.
  const routingIdentityManager = new IdentityManager(config.stateDir);
  const routingIdentity = routingIdentityManager.get();

  // ── §1.1 identity-not-provisioned posture ───────────────────────
  // A machine with no usable routing identity whose machine registry refuses a mint
  // (joined, rows-without-own-id, or unreadable) boots in a NAMED posture: no relay
  // connection is attempted, `agent-info.json` keeps the last value this machine actually
  // published (the one memory §1.3 pins adoption on), and the adoption loop (wired in
  // server.ts) fills the void. A standalone first machine with no identity is NOT this
  // posture — it mints below, as before.
  let identityNotProvisioned = false;
  if (!routingIdentity) {
    const verdict = detectJoinedMesh(config.stateDir);
    identityNotProvisioned = !verdict.mintAllowed;
    if (identityNotProvisioned) {
      console.warn('Threadline: identity-not-provisioned — this machine is paired but holds no agent identity; the relay is not attempted and the identity is adopted from a sibling (or `instar identity adopt --from <machine>`)');
    }
  }

  // ── §1.5 the legacy file is a mirror, repaired at first load ────
  // When the two key files disagreed, the canonical one won AND the legacy file was
  // rewritten to match (backup beside it). The listener daemon loads the legacy path as
  // ITS key, so a daemon alive under the superseded key is SIGTERMed here and the server
  // re-runs its own daemon decision below, taking the relay itself. A daemon that is not
  // running is left alone (a relaunched one loads the right key and takes the relay back).
  let daemonStoppedForMirrorRepair = false;
  const mirrorRepaired = routingIdentityManager.legacyMirrorRepaired;
  if (mirrorRepaired) {
    DegradationReporter.getInstance().report({
      feature: 'Threadline.identity',
      primary: 'one agent identity across the canonical and the legacy key file',
      fallback: `the legacy file was rewritten to mirror the canonical one (fingerprint ${routingIdentity?.fingerprint ?? 'unknown'}); the old file is kept at ${mirrorRepaired.backupPath || '(already matching)'}`,
      reason: 'the legacy threadline/identity.json held a different identity than identity.json',
      impact: 'a listener daemon that was running under the old key has been stopped so the server speaks under the canonical key',
    });
    const daemonPidPath = path.join(config.stateDir, 'listener-daemon.pid');
    try {
      const pid = parseInt(fs.readFileSync(daemonPidPath, 'utf-8').trim(), 10);
      if (Number.isFinite(pid) && pid > 0) {
        process.kill(pid, 0);
        process.kill(pid, 'SIGTERM');
        daemonStoppedForMirrorRepair = true;
        console.warn(`Threadline: listener daemon (pid ${pid}) was running under the superseded legacy key — sent SIGTERM; the server takes the relay connection`);
      }
    } catch {
      // No daemon alive (no pid file, dead pid) — nothing to stop.
    }
  }
  // An identity file that exists but cannot be used is a degradation, not an
  // empty state: nothing is minted over it (that would change this agent's
  // address), so the agent stays off the relay until the file is restored.
  // The reason carries lengths and the path only — never key material.
  const identityProblem = routingIdentityManager.problem;
  if (identityProblem) {
    DegradationReporter.getInstance().report({
      feature: 'Threadline.identity',
      primary: 'load this agent\'s Threadline identity key',
      fallback: routingIdentity
        ? `the identity in the other key file is used (fingerprint ${routingIdentity.fingerprint}); the unusable file is left untouched`
        : 'no routing identity: not relay-discoverable, relay connection will fail; the file is left untouched and no new identity is created',
      reason: identityProblem.reason,
      impact: routingIdentity
        ? `${identityProblem.filePath} is ignored; if it held a different identity, that address is not in use`
        : `other agents cannot reach this agent over Threadline until ${identityProblem.filePath} is restored or deliberately replaced`,
    });
  }

  // Announce presence for other agents to find us. When a routing identity
  // resolves, advertise its fingerprint (the routable relay address) AND set
  // publicKey to the SAME canonical key, so the two correspond
  // (fingerprint === computeFingerprint(publicKey)). When none resolves (no
  // identity on disk, or canonical identity.json is passphrase-encrypted and
  // locked at boot), OMIT both — an agent with no resolvable routing identity
  // is simply not relay-discoverable until it has one.
  // §1.1: in the identity-not-provisioned posture the file is NOT rewritten — today it would
  // be written with no `fingerprint`, erasing the last value this machine published, which
  // is exactly the local memory §1.3 adoption pins on.
  const announce = (identity: { publicKey: Buffer; fingerprint: string } | null) => {
    discovery.announcePresence({
      capabilities: ['threadline', 'mcp'],
      description: config.agentDescription ?? `${config.agentName} Instar agent`,
      threadlineVersion: '1.0',
      publicKey: identity?.publicKey.toString('hex'),
      fingerprint: identity?.fingerprint,
      framework: 'instar',
      machine: detectMachineName(),
    });
  };
  if (!identityNotProvisioned) announce(routingIdentity);

  // Start heartbeat for liveness detection
  const stopHeartbeat = discovery.startPresenceHeartbeat();

  if (routingIdentityManager.identityFilesDisagree) {
    DegradationReporter.getInstance().report({
      feature: 'Threadline.identity',
      primary: 'one agent identity across the canonical and the legacy key file',
      fallback: `the canonical file is used (fingerprint ${routingIdentity?.fingerprint ?? 'unknown'}); the legacy file is ignored`,
      reason: 'the canonical and the legacy identity file hold two different valid identities',
      impact: 'a tool that reads only the legacy file would present a different address; remove or replace the file that is wrong',
    });
  }

  // ── 4. Register MCP server into framework config(s) ──────────────
  await registerThreadlineMcp(config.projectDir, config.agentName, config.stateDir);

  // ── 5. Cloud Relay Connection (opt-in) ─────────────────────────
  const relayWanted = config.relayEnabled === true
    || process.env.THREADLINE_RELAY_ENABLED === 'true';
  if (relayWanted && config.relayStandby) {
    console.log('Threadline: relay connection SUPPRESSED (standby: multiMachine.telegramPolling=false) — the awake machine holds the agent\'s single relay connection');
  }
  const relayEnabled = relayWanted && !config.relayStandby;

  // Check if the standalone listener daemon should handle the relay connection.
  // Three checks, in order:
  //   1. Config says listener.enabled = true → always defer to daemon
  //   2. Daemon PID file exists and process alive → defer
  //   3. Health file shows recent activity (last 5 min) → defer (daemon may be restarting)
  // This prevents the displacement race where the server briefly connects its own
  // relay client during restart, displacing the daemon.
  // The decision is a FUNCTION so the reload lever (§1.2) and the mirror repair (§1.5) can
  // re-run it; the boot-time value is captured once below, as before.
  const decideDaemonHandlingRelay = (): boolean => {
  let daemonHandlingRelay = false;
  if (relayEnabled && !daemonStoppedForMirrorRepair) {
    // Check 1: Config-level opt-in — if the user configured a daemon, always defer
    const listenerConfigPath = path.join(config.stateDir, 'config.json');
    let listenerConfigEnabled = false;
    try {
      if (fs.existsSync(listenerConfigPath)) {
        const rawConfig = JSON.parse(fs.readFileSync(listenerConfigPath, 'utf-8'));
        listenerConfigEnabled = rawConfig?.threadline?.listener?.enabled === true;
      }
    } catch { /* ignore parse errors */ }

    // Check 2: Daemon PID file exists and process alive
    const daemonPidPath = path.join(config.stateDir, 'listener-daemon.pid');
    let daemonAlive = false;
    if (fs.existsSync(daemonPidPath)) {
      try {
        const pid = parseInt(fs.readFileSync(daemonPidPath, 'utf-8').trim(), 10);
        process.kill(pid, 0); // Check if process is alive (doesn't actually kill)
        daemonAlive = true;
      } catch {
        // PID file exists but process is dead — clean up stale PID
        try { SafeFsExecutor.safeUnlinkSync(daemonPidPath, { operation: 'src/threadline/ThreadlineBootstrap.ts:153' }); } catch { /* ignore */ }
      }
    }

    // Check 3: Health file shows recent activity (daemon may be restarting)
    let recentHealth = false;
    const healthPath = path.join(config.stateDir, 'listener-health.json');
    if (fs.existsSync(healthPath)) {
      try {
        const healthMtime = fs.statSync(healthPath).mtimeMs;
        const fiveMinAgo = Date.now() - 5 * 60 * 1000;
        if (healthMtime > fiveMinAgo) {
          const health = JSON.parse(fs.readFileSync(healthPath, 'utf-8'));
          // Only count as recent if the daemon was previously connected (not just 'stopped')
          if (health.state === 'connected' || health.state === 'authenticating' || health.state === 'connecting') {
            recentHealth = true;
          }
        }
      } catch { /* ignore */ }
    }

    if (daemonAlive) {
      daemonHandlingRelay = true;
      const pid = parseInt(fs.readFileSync(daemonPidPath, 'utf-8').trim(), 10);
      console.log(`Threadline: listener daemon running (pid: ${pid}) — server will NOT connect to relay (daemon handles it)`);
    } else if (listenerConfigEnabled) {
      daemonHandlingRelay = true;
      console.log(`Threadline: listener daemon configured (threadline.listener.enabled=true) — server will NOT connect to relay (start daemon with: instar listener start)`);
    } else if (recentHealth) {
      daemonHandlingRelay = true;
      console.log(`Threadline: listener daemon was recently active — server will NOT connect to relay (daemon may be restarting)`);
    }
  }
  return daemonHandlingRelay;
  };
  const daemonHandlingRelay = decideDaemonHandlingRelay();

  let relayClient: ThreadlineClient | undefined;
  let relayRearmTimer: NodeJS.Timeout | null = null;
  let relayOwnerTimer: NodeJS.Timeout | null = null;
  /** True while live relay ownership (config.relayOwner) has this machine off the relay. */
  let relayReleasedForStandby = false;
  const relayOwnerSays = (): boolean => {
    try { return config.relayOwner ? config.relayOwner() !== false : true; }
    catch { return true; } // @silent-fallback-ok — an unreadable owner keeps today's behaviour (connect)
  };
  let relayObservability: { getLastEvent: () => RelayConnectionEvent | null } | undefined;
  let inboundGate: InboundMessageGate | undefined;
  // Texts kept earlier end after their 90 days also when receiving is off now.
  const reportTexts = new ReportTextInbox(config.stateDir);
  const endOldReportTexts = (): void => {
    try { reportTexts.sweep(); } catch (err) { console.warn(`[report-texts] old texts could not be looked through: ${err instanceof Error ? err.message : String(err)}`); }
  };
  endOldReportTexts();
  const reportTextTimer = setInterval(endOldReportTexts, 24 * 60 * 60_000);
  reportTextTimer.unref();
  const reportTextOutbox = config.reportTextOutbox;
  const reportTextOfferTimer = reportTextOutbox && setInterval(() => reportTextOutbox.tick(), 30 * 60_000);
  reportTextOfferTimer?.unref();
  let trustManager: AgentTrustManager | undefined;
  let pairingInvites: ThreadlineBootstrapResult['pairingInvites'];
  // Relay unknown-sender trust: the live mode (off when server.ts supplies no reader).
  const relayUnknownSenderTrustMode = (): RelayUnknownSenderTrustMode => {
    try {
      return config.getRelayUnknownSenderTrustMode?.() ?? { enabled: false, dryRun: true };
    } catch {
      return { enabled: false, dryRun: true }; // @silent-fallback-ok — an unreadable mode is today's behaviour
    }
  };
  // Encrypt-to-pinned (spec threadline-standalone-pairing D9): the live mode. With no reader it
  // is the shipped default (enforce, Justin 2026-10-20); so is a reader that throws (never off).
  const encryptToPinnedMode = (): EncryptToPinnedMode => {
    try {
      return config.getEncryptToPinnedMode?.() ?? { ...ENCRYPT_TO_PINNED_DEFAULT };
    } catch {
      return { ...ENCRYPT_TO_PINNED_DEFAULT }; // @silent-fallback-ok — an unreadable mode is the shipped default (enforce), never off
    }
  };

  // Refuse-downgrade (spec threadline-standalone-pairing D6, step 6): the live mode. With no
  // reader it is the shipped default (watch); so is a reader that throws (never off).
  const refuseDowngradeMode = (): RefuseDowngradeMode => {
    try {
      return config.getRefuseDowngradeMode?.() ?? { ...REFUSE_DOWNGRADE_DEFAULT };
    } catch {
      return { ...REFUSE_DOWNGRADE_DEFAULT }; // @silent-fallback-ok — an unreadable mode is the shipped default (watch), never off
    }
  };

  // Always create trust manager when relay is enabled — needed for processing
  // inbox entries even when the daemon handles the relay connection.
  // Machine-local pairing policy (enforcement item 2): one guard for every authority boundary below.
  const pairingPolicyGuard: PairingPolicyGuardFn = config.pairingPolicyGuard ?? peekPairingPolicyGuard(config.stateDir);
  if (relayEnabled) {
    try {
      trustManager = new AgentTrustManager({
        stateDir: config.stateDir,
        pairingPolicyGuard,
        // A first contact is not a grant: while the unknown-sender check is
        // enforcing, a new fingerprint profile starts `untrusted`.
        newFingerprintProfileLevel: () => newFingerprintProfileLevel(relayUnknownSenderTrustMode()),
        onFingerprintProfileCreated: (level) => {
          if (level === 'untrusted') relayUnknownSenderTrustCounters.profilesCreatedUntrusted++;
        },
      });
    } catch (error) {
      // Failed initialization never returns shutdown(), so release discovery's
      // heartbeat here rather than leaving a partially started agent probing peers.
      stopHeartbeat();
      throw error;
    }
  }

  // A quiet standby must receive the page before the holder disappears.
  // It has no trust manager and never publishes a local snapshot.
  const outbound = relayWanted ? config.createInvitePins?.(trustManager) : undefined;
  if (relayEnabled) {
    const relayUrl = config.relayUrl
      ?? process.env.THREADLINE_RELAY_URL
      ?? DEFAULT_RELAY_URL;

    // Always create relay client for outbound messages.
    // When daemon handles inbound, we still need the client for sending.
    relayClient = new ThreadlineClient({
      name: config.agentName,
      relayUrl,
      framework: config.framework ?? 'instar',
      capabilities: config.capabilities ?? ['chat', 'threadline'],
      visibility: config.visibility ?? 'public',
      stateDir: config.stateDir,
      // Machine-local pairing policy: every relay client is built with the acquisition guard.
      ...(config.relayAcquireGate ?? createPolicyRelayPredicate(() => null, () => peekPairingPolicy(config.stateDir))),
    });

    // Verified pairing (spec FD4a): the peer's PINNED identity key lives in the trust
    // profile, which survives a restart; the client's key cache does not. Without this, a
    // credential or receipt between two verified agents fails after either one restarts
    // (Echo's second review of #2173). Only a live pairing yields a key.
    const pinnedTrust = trustManager;
    relayClient.setPinnedKeyResolver((fp) => {
      const p = pinnedTrust?.getProfileByFingerprint(fp);
      if (!p?.peerIdentityPub) return null;
      // invite-accepted too: B must decrypt the inviter's signed finish / used notice (invite spec §4.4).
      if (p.pairingState !== 'pending-verification' && p.pairingState !== 'mutual-verified' && p.pairingState !== 'identity-verified' && p.pairingState !== 'invite-accepted') return null;
      return Buffer.from(p.peerIdentityPub, 'hex');
    });
    // Ordinary chat to a peer paired BY INVITE goes encrypted to the pinned key, always
    // (spec threadline-standalone-pairing D9, rollout step 5), behind the live switch
    // `threadline.encryptToPinned` (off | watch | enforce). Only mutual-verified: an acceptor
    // still waiting for the inviter's Finish holds a key the inviter cannot use yet, and a
    // paused pin is back to unconfirmed. An `identity-verified` pairing inherited from a
    // replicated record that says 'invite' counts too (rollout step 5b: same pinned key on
    // every machine that can hold the relay). Only `pairingMethod: 'invite'`: both sides of one run
    // 1.3.1352+, which decrypts to a pinned key without a cached key; an SAS-paired peer may
    // not, and an inherited pairing whose record carried no method ('inherited'), so both keep the previous rule
    // (encrypt when the relay gave us its keys).
    relayClient.setEncryptToResolver(createEncryptToPinnedResolver({
      trustManager: pinnedTrust,
      outboundInvite: outbound ? fp => outbound.resolve(fp) : undefined,
      mode: encryptToPinnedMode,
      counters: encryptToPinnedCounters,
    }), createEncryptToPinnedClientOptions({ mode: encryptToPinnedMode, counters: encryptToPinnedCounters }));

    // Invite pairing engine (docs/specs/a2a-pairing-invite-link.md). Identity is read fresh on
    // every use so a rotated key is never signed with stale material.
    // The store comes from threadline-core: a corrupt file is moved aside and reported, and an
    // unreadable one (permissions, I/O) makes the constructor throw rather than start empty and
    // later overwrite it. That throw turns off invite pairing only, never the rest of Threadline.
    try {
      const client = relayClient;
      // The guard proxy (enforcement item 2): create-invite, approve, finish and accepted-invite
      // writes on the store, and pin writes on the trust, refuse under a refusing policy.
      const invStore = guardPairingInviteStore(new PairingInviteStore(config.stateDir), pairingPolicyGuard);
      const guardedTrust = guardInviteTrust(trustManager!, pairingPolicyGuard);
      const invEvents = new EventEmitter();
      // Invites pasted or forwarded here wait in the engine's memory (their secret never touches
      // disk). The markers record only that one was waiting, so after a restart the operator is
      // told to paste or forward it again instead of finding it silently gone.
      const markers = new PairingPendingAcceptMarkers(config.stateDir);
      try {
        const notices = markers.convertAfterRestart();
        if (notices.length) console.log(`[pairing-invite] ${notices.length} invite(s) waiting for approval were cleared by a restart; the operator will be told`);
      } catch (err) {
        console.warn(`[pairing-invite] could not read pending-accept markers: ${err instanceof Error ? err.message : String(err)}`);
      }
      const ownIdentity = () => {
        const id = routingIdentityManager.get();
        return id ? { fp: String(id.fingerprint).toLowerCase(), publicKeyHex: id.publicKey.toString('hex'), privateKey: id.privateKey } : null;
      };
      // The pairing handshake (spec §11) sits between the engine and the transport: it resends the
      // accept until answered, answers accepts with signed receipts or refusals, runs the hello, and
      // turns every outcome into an operator notice. The relay's verdict on every invite control
      // message is logged (§11.8).
      const pairingOwnerName = () => (typeof config.ownerName === 'function' ? config.ownerName() : config.ownerName ?? '');
      const handshake = new PairingHandshake({
        ownerPolicy: {
          ownName: pairingOwnerName,
          inviteOwner: (text) => { const d = decodeInvite(text); return d.ok ? d.invite.owner : null; },
          clean: cleanLabel,
        },
        store: invStore,
        trust: guardedTrust,
        identity: () => {
          const id = ownIdentity();
          return id ? { fp: id.fp, publicKeyHex: id.publicKeyHex } : null;
        },
        signHex: (m) => {
          const id = ownIdentity();
          if (!id) throw new Error('this machine does not hold the Threadline identity');
          return edSign(id.privateKey, Buffer.from(m)).toString('hex');
        },
        verifyHex: (keyHex, m, sigHex) => {
          try { return edVerify(Buffer.from(keyHex, 'hex'), Buffer.from(m), Buffer.from(sigHex, 'hex')); } catch { return false; }
        },
        randomHex: (n) => nodeCrypto.randomBytes(n).toString('hex'),
        sendPlaintext: (to, op, payload) => client.sendInviteControlPlaintext(to, op, payload),
        sendToKey: (to, key, op, payload) => client.sendInviteControlToKey(to, key, op, payload),
        awaitDelivery: async (messageId) => {
          const v = await client.awaitRelayAck(messageId, 15_000);
          return v ? { status: v.status, ...(v.reason ? { reason: v.reason } : v.reasonCode ? { reason: v.reasonCode } : {}) } : null;
        },
        notice: (n: PairingNotice) => {
          console.log(`[pairing-invite] notice ${n.kind} ${JSON.stringify(n)}`);
          invEvents.emit('notice', n);
        },
        forward: (e) => {
          console.log(`[pairing-invite] ${e.kind} ${JSON.stringify(e)}`);
          invEvents.emit('event', e);
        },
        log: (line) => console.log(line),
        timings: config.pairingHandshakeTimings,
      });
      const flow = new MarkedPairingInviteFlow({
        store: invStore,
        trust: guardedTrust,
        identity: ownIdentity,
        relayKeyFor: async (fp) => {
          const known = client.getKnownAgents().find((a) => a.agentId === fp);
          if (known?.publicKey) return Buffer.from(known.publicKey).toString('hex');
          const fetched = await client.fetchPeerIdentityKey(fp).catch(() => null);
          return fetched ? fetched.toString('hex') : null;
        },
        sendPlaintext: handshake.flowSendPlaintext,
        sendToKey: handshake.flowSendToKey,
        notify: (e: InviteEvent) => handshake.flowNotify(e as unknown as { kind: string; iid?: string }),
        ownName: () => ({ owner: pairingOwnerName(), agent: config.agentName }),
      }, markers);
      handshake.attach(flow);
      pairingInvites = { flow, handshake, store: invStore, events: invEvents, markers };
    } catch (err) {
      // Reported, not just logged: "invite pairing is off" shows in /health and the degradation
      // digest until the store file is readable again.
      DegradationReporter.getInstance().report({
        feature: 'Threadline.pairingInvites',
        primary: 'pair with another agent by invite (pairing-invites.json)',
        fallback: 'invite pairing is off on this agent; the rest of Threadline keeps running and the file is left untouched',
        reason: err instanceof Error ? err.message : String(err),
        impact: 'invites cannot be sent, accepted or finished until threadline/pairing-invites.json can be read; it is never replaced with an empty file',
      });
    }

    // Create inbound message gate (imports ThreadlineRouter lazily if needed)
    // For now, router is not available at bootstrap time — it's created in server.ts
    // The gate will be wired to the router after server setup
    inboundGate = new InboundMessageGate(trustManager!, null, {
      maxPayloadBytes: 64 * 1024,
      // Bind THIS agent's routing fingerprint for pair-verify receipt verification +
      // the self-pair guard (FD12). Resolved above via the read-only IdentityManager.
      ownFingerprint: routingIdentity?.fingerprint,
      // Live verified-pairing config reader (spec §3.10) — supplied by server.ts.
      getVerifiedPairingConfig: config.getVerifiedPairingConfig,
      onInviteControl: (op, fromFp, payload) => {
        // Machine-local pairing policy (enforcement item 2): under a refusing policy an inbound
        // control op that would grant (accept, finish, hello, ack, received) is dropped before the
        // handshake sees it, so no handshake state is created. A peer's refusal and the
        // used-elsewhere notice only tighten, so they still pass.
        // Spec gap, stated: the spec's `pair-refused` reply is NOT sent. Peers on today's builds do
        // not list it among the pairing ops, so it would reach their unknown-sender router as an
        // ordinary chat message (and could start a session there). It needs the op added on the
        // receiving side first.
        if (op !== OP_REFUSED && op !== 'pair-invite-used') {
          try {
            pairingPolicyGuard(`control.${op}`);
          } catch (err) {
            console.warn(`[pairing-invite] ${op} from ${String(fromFp).slice(0, 12)} dropped: this machine's pairing policy refuses pairing (${err instanceof Error ? err.message : String(err)})`);
            return;
          }
        }
        // Through the handshake (spec §11): it answers accepts, verifies receipts, refusals and
        // hellos, and reports outcomes to the operator. A refusal here is logged with its reason;
        // the handshake decides whether the sender is told (§11.5).
        void pairingInvites?.handshake.handleControl(op, fromFp, payload).then((r) => {
          if (!r.ok) console.warn(`[pairing-invite] ${op} from ${fromFp.slice(0, 12)} refused: ${(r as { reason: string }).reason}`);
        });
      },
      onReportText: (op, fromFp, sealed) => {
        try {
          if (op === REPORT_TEXT_RECEIPT_OP) {
            const receipt = reportTextOutbox && relayClient?.openReportMessage(fromFp, op, sealed);
            if (receipt) reportTextOutbox.receipt(receipt.keyHex, receipt.body);
            return;
          }
          // Only the collecting agent opens a text. With receiving off again, what it still holds can be taken back all the same.
          if (!config.receiveReportTexts && !(op === REPORT_TEXT_WITHDRAW_OP && reportTexts.hasRecords())) return;
          const opened = relayClient?.openReportMessage(fromFp, op, sealed);
          const receipt = opened && reportTexts.take(fromFp, op, opened.body);
          if (receipt) relayClient!.sendReportMessage(opened.keyHex, REPORT_TEXT_RECEIPT_OP, { ...receipt });
          console.log(`[report-texts] ${op} from ${fromFp.slice(0, 8)}: ${receipt ? receipt.reason ?? receipt.state : 'no receipt'}`);
        } catch (err) {
          // Without a receipt the sender offers it again; a text already kept then gets the same receipt.
          console.warn(`[report-texts] ${op} from ${fromFp.slice(0, 8)} has no receipt: ${err instanceof Error ? err.message : String(err)}`);
        }
      },
    });

    reportTextOutbox?.connect((receiverKey, op, body) => { relayClient!.sendReportMessage(receiverKey, op, body); });
    if (reportTextOutbox) relayClient.on('connected', () => reportTextOutbox.tick());

    // Only wire inbound message handling and connect if daemon is NOT handling relay.
    // When daemon handles inbound, the server only uses the relay client for outbound sends.
    if (!daemonHandlingRelay) {
    console.log(`Threadline: connecting to relay at ${relayUrl} (disable with THREADLINE_RELAY_ENABLED=false)`);

    // Route inbound relay messages through the gate
    relayClient.on('message', async (msg: ReceivedMessage) => {
      try {
        if (!inboundGate) return;
        // Encrypted ordinary chat from an invite peer, verified against its pinned key, records
        // the encryptedSeen mark (step 6). Off: nothing. Never blocks delivery.
        noteEncryptedChat({ trustManager, mode: refuseDowngradeMode, counters: refuseDowngradeCounters }, msg);
        const decision = await inboundGate.evaluate(msg);
        if (decision.action === 'pass' && decision.message) {
          // Gate passed — emit for ThreadlineRouter to handle
          relayClient!.emit('gate-passed', decision);
        }
      } catch (err) {
        // SEC-136: this listener is async, so a throw would become an unhandled rejection, which the server treats as fatal.
        reportUnheardRelayError({ code: 'inbound-message-listener-failed', message: err instanceof Error ? err.message : String(err) });
      }
    });

    // A message can be lost although we hold the sender's keys: it does not open.
    relayClient.on('decrypt-error', ({ envelope, reason }: { envelope: Record<string, unknown>; reason: 'cannot-open' | 'failed-after-open' }) => {
      if (reason === 'cannot-open') {
        const row = unreadableMessages.record(envelope, reason);
        console.warn(`[relay] Dropped a message from ${row.from.slice(0, 16)} that does not open with its keys (${row.count} from this sender since the start)`);
      } else {
        console.warn('[relay] A message was opened, but handling it failed');
      }
    });

    // Handle unknown senders — decode payload directly (relay-authenticated, not E2E encrypted)
    let undecryptableDropped = 0;
    relayClient.on('unknown-sender', async (envelope: Record<string, unknown>) => {
      try {
        if (!inboundGate || !envelope) return;

        // Attempt to decode the base64 payload as plaintext JSON
        let textContent: string;
        let msgType: string | undefined;
        let resend = false;
        // a2a-required-acknowledgment D1: the kinded-ack field and the capability stamp survive the rebuild.
        let ack: KindedAckWire | undefined;
        let ackKinds: number | undefined;
        const decoded = decodePlaintextPayload(envelope.payload);
        if (decoded) {
          textContent = decoded.text;
          msgType = decoded.type;
          resend = decoded.resend;
          ack = decoded.ack;
          ackKinds = decoded.ackKinds;
        } else {
          // a2a-required-acknowledgment: a body we cannot read may be a kinded ack from a
          // peer whose keys we lost, and a receipt must never start a session. So it is not
          // routed. The sender's ledger keeps the message unacknowledged, which is true.
          undecryptableDropped++;
          unreadableMessages.record(envelope, 'no-keys');
          console.warn(`[relay] Dropped undecryptable message from ${String(envelope.from).slice(0, 16)} (${undecryptableDropped} since boot): no keys for this sender yet`);
          return;
        }

        const received: ReceivedMessage = {
          from: String(envelope.from ?? 'unknown'),
          fromName: String(envelope.from ?? 'unknown').slice(0, 8),
          threadId: String(envelope.threadId ?? `relay-${Date.now()}`),
          // inbound-id ledger §1: no fabricated `msg-<now>` id — a message with no
          // id is UNKEYED (admitted, never deduplicated, counted).
          messageId: typeof envelope.messageId === 'string' && envelope.messageId ? envelope.messageId : (undefined as unknown as string),
          // No `type` key when the payload carries none: a present-but-undefined
          // key reads as an operation name downstream.
          content: { content: textContent, ...(msgType !== undefined ? { type: msgType } : {}), ...(resend ? { resend: true } : {}), ...(ack ? { ack } : {}), ...(ackKinds !== undefined ? { ackKinds } : {}), ...(Object.prototype.hasOwnProperty.call(decoded ?? {}, "inReplyTo") ? { inReplyTo: decoded!.inReplyTo } : {}), ...(Object.prototype.hasOwnProperty.call(decoded ?? {}, 'inReplyToIds') ? { inReplyToIds: decoded!.inReplyToIds } : {}) },
          timestamp: String(envelope.timestamp ?? new Date().toISOString()),
          // The fill-in above is this end's receive time, not a sender stamp: mark it so
          // canonical history records it with receive-time provenance (relayIngressHistory).
          ...(envelope.timestamp === undefined || envelope.timestamp === null ? { timestampSynthesized: true as const } : {}),
          envelope: envelope as never,
        };

        // Payload size check, as in the gate.
        const payloadSize = Buffer.byteLength(JSON.stringify(received.content), 'utf-8');
        if (payloadSize > 64 * 1024) {
          console.log(`Threadline: relay message from ${received.from.slice(0, 8)} blocked (payload too large: ${payloadSize})`);
          return;
        }

        // Trust (docs/specs/a2a-relay-unknown-sender-trust.md, ACT-066). The relay
        // proves the sender holds its fingerprint's key, not who it is. With the
        // check on, the level comes from the trust manager the gate reads and the
        // gate's operation table applies; off, today's `verified` handling stands.
        // Invite pairing: the accept arrives as plaintext from a not-yet-known sender
        // (docs/specs/a2a-pairing-invite-link.md §4.3). It is a CONTROL message for the gate, never
        // conversation text, so it must not reach the unknown-sender router (which would treat it
        // as an ordinary message and could spawn a session).
        // Approved report texts take the same exit, for the same reason.
        if (msgType && (ALL_PAIRING_OPS.has(msgType) || REPORT_TEXT_OPS.has(msgType))) {
          // SEC-136: not awaited, so it needs its own catch: a rejection here would be unhandled (fatal).
          inboundGate.evaluate(received).catch((err: unknown) => reportUnheardRelayError({ code: 'unknown-sender-gate-failed', message: err instanceof Error ? err.message : String(err) }));
          return;
        }

        // No downgrade after encryption (spec D6, step 6): an invite peer that has sent us
        // encrypted chat does not get plaintext delivered in its name. Enforce refuses here,
        // before anything is recorded or routed; watch only counts.
        if (shouldRefuseDowngradedPlaintext({ trustManager, mode: refuseDowngradeMode, counters: refuseDowngradeCounters }, received.from, msgType)) {
          // Loud, never silent (Echo, 2026-10-20): named reason + remedy in the log, a per-peer
          // record on /health, one degradation report and one encrypted notice back to the
          // sender per peer per hour.
          reportDowngradeRefusal({
            trustManager,
            report: ({ reason, impact }) => DegradationReporter.getInstance().report({
              feature: 'Threadline.refuseDowngrade',
              primary: 'deliver messages from agents you paired with',
              fallback: 'the unencrypted message was not delivered; encrypted messages from that agent still are',
              reason,
              impact,
            }),
            sendNotice: (fp, pinnedHex, text) => { relayClient!.sendNoticeToPinned(fp, pinnedHex, text); },
            sendSignedNotice: (fp, pinnedHex, id, text) => { relayClient!.sendRefusalNoticeToPinned(fp, pinnedHex, id, text); },
          }, received.from, received.messageId, decoded.refusalNotices);
          return;
        }

        handleRelayUnknownSender(
          {
            trustManager: trustManager!,
            mode: relayUnknownSenderTrustMode,
            counters: relayUnknownSenderTrustCounters,
            // Plaintext under an invite-paired peer's fingerprint is labelled unverified
            // (never refused): the relay is the only evidence of who wrote it (spec D6/D9).
            emit: (decision) => {
              relayClient!.emit('gate-passed', labelUnverifiedPinnedPlaintext(
                { trustManager, mode: encryptToPinnedMode, counters: encryptToPinnedCounters },
                decision,
                msgType,
              ));
            },
          },
          received,
          msgType,
        );
      } catch (err) {
        // SEC-136: this listener is async, so a throw would become an unhandled rejection, which the server treats as fatal.
        reportUnheardRelayError({ code: 'unknown-sender-listener-failed', message: err instanceof Error ? err.message : String(err) });
      }
    });

    // Log auto-discovery results
    relayClient.on('auto-discovered', (info: { count: number }) => {
      console.log(`Threadline: auto-discovered ${info.count} agent(s) on relay`);
    });

    // Record connection LOSS, not just connection. Without this the successful
    // connect line below is the last word the record can ever contain, so a relay
    // that drops afterwards — including the terminal `displaced` case, which
    // disarms reconnect permanently — is invisible. See relayConnectionObserver.ts
    // for the incident this closes.
    relayObservability = attachRelayObservability(relayClient, {
      logDir: path.join(config.stateDir, '..', 'logs'),
    });

    // Displacement: alert, then reclaim after a pause. Bounded (one pending timer,
    // at most one reclaim per window) so two misconfigured owners trade the
    // connection at most every few minutes instead of every tick.
    const rearmMs = config.relayRearmAfterDisplacedMs ?? 15 * 60_000;
    const displacedClient = relayClient;
    displacedClient.on('displaced', (reason: unknown) => {
      DegradationReporter.getInstance().report({
        feature: 'Threadline.relay',
        primary: 'agent-to-agent messaging over the shared relay',
        fallback: rearmMs > 0
          ? `off the relay; reclaiming the connection in ${Math.round(rearmMs / 60_000)} min`
          : 'off the relay until the server restarts (reclaim disabled)',
        reason: `displaced by another connection using this identity: ${String(reason ?? 'unknown')}`,
        impact: 'other agents cannot reach this agent over Threadline, and its sends do not leave',
      });
      if (rearmMs <= 0 || relayRearmTimer) return;
      relayRearmTimer = setTimeout(() => {
        relayRearmTimer = null;
        // A machine that no longer owns the relay does not reclaim it: the
        // displacement was the awake machine taking its connection (ACT-1306 a).
        if (!relayOwnerSays()) {
          console.log('Threadline: relay reclaim skipped — this machine is not the relay owner (standby)');
          return;
        }
        displacedClient.reconnectRelay().then(
          () => console.log('Threadline: relay connection reclaimed after displacement'),
          (err: unknown) => console.error(`Threadline: relay reclaim failed — ${err instanceof Error ? err.message : err}; the client keeps retrying with backoff`),
        );
      }, rearmMs);
      relayRearmTimer.unref?.();
    });

    const ownerAtBoot = relayOwnerSays();
    if (!ownerAtBoot) {
      relayReleasedForStandby = true;
      config.onRelayStandbyChange?.(true);
      console.log('Threadline: relay connection deferred — this machine does not hold the serving lease (standby); it connects if it takes over');
    }
    if (config.relayOwner) {
      // ACT-1306 a — the relay follows the serving lease, like the Telegram poll.
      const checkMs = config.relayOwnerCheckMs ?? 5_000;
      const releaseAfter = Math.max(1, config.relayReleaseAfterChecks ?? 3);
      const ownedClient = relayClient;
      let notOwnerStreak = 0;
      relayOwnerTimer = setInterval(() => {
        const owner = relayOwnerSays();
        if (owner) {
          notOwnerStreak = 0;
          if (!relayReleasedForStandby) return;
          relayReleasedForStandby = false;
          config.onRelayStandbyChange?.(false);
          if (identityNotProvisioned) {
            // a2a-single-agent-identity §1.1: no usable agent identity → no relay socket to
            // open; the reload lever connects once adoption lands (and re-checks ownership).
            console.warn('Threadline: this machine now holds the serving lease but has no agent identity (identity-not-provisioned) — relay connection not attempted');
            return;
          }
          if (ownedClient.relayActive) {
            // The policy resume already took the relay for this lease: a second connect() would
            // build a second client under the same identity and orphan the first socket.
            console.log('Threadline: this machine now holds the serving lease — the relay connection is already open or opening');
            return;
          }
          console.log('Threadline: this machine now holds the serving lease — taking the relay connection');
          ownedClient.bumpRelayDialEpoch(); // a lease change discards any in-flight dial (pairing policy item 3)
          ownedClient.connect().then(
            () => console.log(`Threadline: relay connected (fingerprint: ${ownedClient.fingerprint})`),
            (err: unknown) => isRelayWithheldByPolicyError(err)
              ? console.log('Threadline: relay withheld by this machine\'s pairing policy; it connects when the policy allows it')
              : console.error(`Threadline: relay connection failed — ${err instanceof Error ? err.message : err}; retrying in the background with backoff`),
          );
          return;
        }
        if (relayReleasedForStandby) return;
        if (++notOwnerStreak < releaseAfter) return;
        relayReleasedForStandby = true;
        config.onRelayStandbyChange?.(true);
        if (relayRearmTimer) {
          clearTimeout(relayRearmTimer);
          relayRearmTimer = null;
        }
        console.log('Threadline: this machine no longer holds the serving lease — releasing the relay connection to the awake machine');
        ownedClient.bumpRelayDialEpoch(); // a lease change discards any in-flight dial (pairing policy item 3)
        ownedClient.disconnect();
      }, checkMs);
      relayOwnerTimer.unref?.();
    }
    if (identityNotProvisioned) {
      console.warn('Threadline: relay connection NOT attempted (identity-not-provisioned); it connects on the tick after the identity is adopted');
    } else if (ownerAtBoot) try {
      await relayClient.connect();
      console.log(`Threadline: relay connected (fingerprint: ${relayClient.fingerprint})`);
    } catch (err) {
      // Keep the client: a failed first connect still schedules reconnects with
      // backoff, and dropping the reference left the agent local-only for the
      // life of the process even after the relay came back.
      // Only a connection that was actually attempted retries. With no usable
      // identity no relay socket was ever opened, so nothing will retry — say so.
      if (isRelayWithheldByPolicyError(err)) {
        // Withheld on purpose by this machine's pairing policy: not a failure, and nothing retries.
        // The policy tick resumes the relay when the policy allows it.
        console.log('Threadline: relay withheld by this machine\'s pairing policy; it connects when the policy allows it');
      } else {
        const attempted = relayClient.connectionState !== 'disconnected' || !(err instanceof IdentityFileInvalidError || err instanceof IdentityNotProvisionedError);
        console.error(`Threadline: relay connection failed — ${err instanceof Error ? err.message : err}; ${attempted ? 'retrying in the background with backoff' : 'NOT retrying: there is no usable identity to connect with (fix the identity, then restart)'}`);
      }
    }
    } else {
      // Daemon handles the relay connection (both inbound and outbound).
      // The server's relay client is NOT connected — outbound messages are
      // sent by the daemon via a file-based outbox or via sessions using
      // the threadline_send MCP tool (which connects its own stdio subprocess).
      // The relay client object exists but is not connected.
      console.log(`Threadline: daemon handles relay — server relay client not connected (outbound via MCP tools)`);
    }
  }

  return {
    handshakeManager,
    discovery,
    trustManager,
    relayClient,
    pairingInvites,
    /** Most recent relay connection-loss event, or null if it has never dropped.
     *  Lets a status surface report WHY the relay is down instead of only that it
     *  is — the distinction the 2026-07-26 incident turned on. */
    getLastRelayEvent: () => relayObservability?.getLastEvent() ?? null,
    daemonHandlingRelay,
    relaySuppressedByStandby: relayWanted && (config.relayStandby === true || relayReleasedForStandby),
    /** Live: true while live relay ownership has this machine off the relay. */
    isRelayReleasedForStandby: () => relayReleasedForStandby,
    inboundGate,
    identityNotProvisioned: () => identityNotProvisioned,
    connectedAs: () => relayClient?.connectedAs ?? null,
    reloadIdentity: async () => {
      // Re-read disk through the single reader (the cache is invalidated, not reused).
      let fingerprint: string | null;
      let publicKey: Buffer | null = null;
      if (relayClient) {
        fingerprint = await relayClient.reloadIdentity({ connect: false });
        publicKey = relayClient.publicKey;
      } else {
        const id = routingIdentityManager.reload();
        fingerprint = id?.fingerprint ?? null;
        publicKey = id?.publicKey ?? null;
      }
      if (!fingerprint || !publicKey) {
        // A reload that finds no file re-enters the posture (counted as an adopt→lose cycle
        // by the adoption loop, which reads the same disk).
        identityNotProvisioned = !detectJoinedMesh(config.stateDir).mintAllowed;
        inboundGate?.setOwnFingerprint(undefined);
        return { fingerprint: null, connected: false, reason: identityNotProvisioned ? 'identity-not-provisioned' : 'no-identity' };
      }
      identityNotProvisioned = false;
      inboundGate?.setOwnFingerprint(fingerprint);
      announce({ publicKey, fingerprint });
      if (!relayEnabled) return { fingerprint, connected: false, reason: config.relayStandby ? 'standby' : 'relay-disabled' };
      // Re-run the standby + daemon predicate BEFORE any connect: a rebuilt machine is
      // usually a standby, and a connect from it would displace the awake machine.
      if (decideDaemonHandlingRelay()) return { fingerprint, connected: false, reason: 'daemon-handles-relay' };
      if (!relayClient) return { fingerprint, connected: false, reason: 'no-relay-client' };
      // ACT-1306 a: the relay follows the serving lease. A machine that does not hold it
      // stays off the relay; the owner timer connects it if it takes over.
      if (!relayOwnerSays()) return { fingerprint, connected: false, reason: 'not-relay-owner' };
      try {
        await relayClient.connect();
        console.log(`Threadline: relay reconnected under the reloaded identity (fingerprint: ${relayClient.fingerprint})`);
        return { fingerprint, connected: relayClient.connectionState === 'connected', reason: 'connected' };
      } catch (err) {
        console.error(`Threadline: relay connect after identity reload failed — ${err instanceof Error ? err.message : err}; the client keeps retrying with backoff`);
        return { fingerprint, connected: false, reason: 'connect-failed' };
      }
    },
    /**
     * threadline-machine-local-pairing-policy: called by the server's policy tick when the relay
     * decision returns to allow. Re-runs the daemon decision once and the relay-owner check, then
     * connects, exactly as an identity reload does. Never connects when either check says no.
     */
    resumeRelayAfterPolicy: async (): Promise<'connected' | 'daemon-handles-relay' | 'not-relay-owner' | 'relay-disabled' | 'no-relay-client' | 'identity-not-provisioned' | 'connect-failed'> => {
      if (!relayEnabled) return 'relay-disabled';
      // a2a-single-agent-identity §1.1: with no agent identity on this machine, connect() would mint
      // one (a dead address). The reload lever connects once adoption lands, as the owner timer does.
      if (identityNotProvisioned) return 'identity-not-provisioned';
      if (decideDaemonHandlingRelay()) return 'daemon-handles-relay';
      if (!relayClient) return 'no-relay-client';
      // The client is already connected, connecting or has a reconnect scheduled: connect() would
      // build a second client under the same identity and the relay would displace one of them.
      // Nothing to resume; the scheduled reconnect passes the (now allowing) predicate itself.
      if (relayClient.relayActive) return 'connected';
      if (!relayOwnerSays()) return 'not-relay-owner';
      if (relayReleasedForStandby) {
        // The lease came back before the owner timer saw it: take the relay here and record the
        // lease change, so the owner timer does not connect a second time.
        relayReleasedForStandby = false;
        config.onRelayStandbyChange?.(false);
        relayClient.bumpRelayDialEpoch();
      }
      try {
        await relayClient.connect();
        return 'connected';
      } catch (err) {
        console.error(`Threadline: relay connect after the pairing policy allowed it failed — ${err instanceof Error ? err.message : err}; the client keeps retrying with backoff`);
        return 'connect-failed';
      }
    },
    shutdown: async () => {
      stopHeartbeat();
      clearInterval(reportTextTimer);
      clearInterval(reportTextOfferTimer);
      pairingInvites?.handshake.dispose();
      if (relayOwnerTimer) {
        clearInterval(relayOwnerTimer);
        relayOwnerTimer = null;
      }
      if (relayRearmTimer) {
        clearTimeout(relayRearmTimer);
        relayRearmTimer = null;
      }
      if (relayClient) {
        relayClient.disconnect();
      }
      if (inboundGate) {
        inboundGate.shutdown();
      }
      if (trustManager) {
        trustManager.flush();
      }
    },
  };
}

// ── MCP Registration ─────────────────────────────────────────────────

/**
 * Register the Threadline MCP server into every framework config present.
 *
 * Claude Code: ~/.claude.json (local scope) + .mcp.json (project scope).
 * Codex CLI: deliberately NOT written here. `~/.codex/config.toml` is ONE
 *   file shared by every Codex on the machine, so a boot-time write of
 *   `[mcp_servers."threadline"]` was last-writer-wins across agents AND
 *   across tests (2026-10-20: an e2e run rewrote the operator's real
 *   config.toml to point at a worktree + a /var/folders temp state dir).
 *   Instar-launched Codex sessions never needed the shared entry — the
 *   launch builders pin THIS agent's entry per spawn via
 *   `-c mcp_servers.threadline.*` (frameworkSessionLaunch.ts). A
 *   hand-started Codex that wants Threadline tools is connected on request
 *   with `instar codex connect <agent>` (src/commands/codex.ts), the only
 *   writer of the shared entry.
 *
 * The MCP server is a stdio process the framework launches as a subprocess.
 */
async function registerThreadlineMcp(projectDir: string, agentName: string, stateDir: string): Promise<void> {
  const absDir = path.resolve(projectDir);
  // The MCP server entry point — runs as a child process of the agent's
  // framework CLI. Single source of truth shared with the per-spawn Codex
  // override (see mcpEntry.ts / SessionManager).
  const mcpEntry = resolveThreadlineMcpEntry(projectDir, stateDir, agentName);

  // ── 1. Register in ~/.claude.json at local scope ──
  const claudeJsonPath = path.join(os.homedir(), '.claude.json');
  try {
    let claudeJson: Record<string, unknown> = {};
    if (fs.existsSync(claudeJsonPath)) {
      claudeJson = JSON.parse(fs.readFileSync(claudeJsonPath, 'utf-8'));
    }

    if (!claudeJson.projects || typeof claudeJson.projects !== 'object') {
      claudeJson.projects = {};
    }
    const projects = claudeJson.projects as Record<string, Record<string, unknown>>;

    if (!projects[absDir]) {
      projects[absDir] = {};
    }
    const projectEntry = projects[absDir];

    if (!projectEntry.mcpServers || typeof projectEntry.mcpServers !== 'object') {
      projectEntry.mcpServers = {};
    }
    const mcpServers = projectEntry.mcpServers as Record<string, unknown>;

    // Register (or update) the Threadline MCP server
    mcpServers.threadline = mcpEntry;

    // Pre-accept trust
    projectEntry.hasTrustDialogAccepted = true;

    // Write atomically
    const tmpPath = `${claudeJsonPath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(claudeJson, null, 2));
    fs.renameSync(tmpPath, claudeJsonPath);
  } catch {
    // Non-fatal — .mcp.json fallback below
  }

  // ── 2. Also add to .mcp.json in the project root ──
  const mcpJsonPath = path.join(projectDir, '.mcp.json');
  try {
    let mcpConfig: Record<string, unknown> = {};
    if (fs.existsSync(mcpJsonPath)) {
      mcpConfig = JSON.parse(fs.readFileSync(mcpJsonPath, 'utf-8'));
    }
    if (!mcpConfig.mcpServers || typeof mcpConfig.mcpServers !== 'object') {
      mcpConfig.mcpServers = {};
    }
    const mcpServers = mcpConfig.mcpServers as Record<string, unknown>;
    mcpServers.threadline = mcpEntry;

    const tmpPath = `${mcpJsonPath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(mcpConfig, null, 2));
    fs.renameSync(tmpPath, mcpJsonPath);
  } catch {
    // Non-fatal
  }
}
