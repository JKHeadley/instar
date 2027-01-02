import { unixSocketPath } from '../../core/unixSocketPath.js';
import { inboundTopicId } from '../telegramTopicSpace.js';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { MachineIdentityManager } from '../../core/MachineIdentity.js';
import { IdentityStore } from '../../core/IdentityStore.js';
import { resolveFrameworkBinaryPath } from '../../core/frameworkSessionLaunch.js';
import { resolveIdentityOriginKey } from './OriginIdentityKeys.js';
import { verifyOriginAttestation } from './OriginAttestation.js';
import type { InstarConfig } from '../../core/types.js';
import type { OriginSessionBinding, OriginSessionLifecycle } from './OriginSessionRegistry.js';
import { TelegramOriginRuntime } from './TelegramOriginRuntime.js';
import { resolveOriginDisplay, publicMachineName as publicMachineNameFor } from './OriginPresentation.js';
import type { OriginDisplaySettings } from './types.js';
import type { OutageNoticeState } from './TelegramOriginOutageNotifier.js';
import { validateProfileFields } from '../../core/topicProfileValidation.js';
import { PlaywrightProfileRegistry } from '../../core/PlaywrightProfileRegistry.js';
import { TelegramWebKDriver } from './TelegramWebKDriver.js';
import { OriginBrowserExecutor } from './OriginBrowserExecutor.js';
import { signMessage } from '../../core/agentSignatureProvenance.js';
import { inspectOriginInstallation } from './OriginInstallation.js';
import type { OriginActivationObservation } from './OriginActivation.js';
import { OriginProductionEnrollment } from './OriginProductionEnrollment.js';
import { OriginConfigReader, isOriginConfigReadTimeout } from './OriginConfigReader.js';
import { OriginNoticePolicyObserver } from './OriginNoticePolicyObserver.js';
import { projectOriginNoticePolicy } from './OriginNoticePolicy.js';
import type { OriginNoticeDestinationPolicy } from './OriginNoticePolicy.js';
import { OriginDetectorCanary } from './OriginDetectorCanary.js';
import { TelegramTestGroups, readTestGroupGrant, type TestGroupGrant } from './TelegramTestGroups.js';
import { browserSendAllowanceMatches, originDetectorCanaryInterval, readBrowserSendAllowance, type BrowserSendAllowance } from './OriginConfig.js';
import { toWireParams, isIssuesTopicId, ISSUES_TOPIC_OFFSET } from '../telegramTopicSpace.js';
import { OriginConfigUnavailableError } from './types.js';
import { OriginNativeCanaryLane, type OriginNativeCanary } from './OriginNativeCanaryLane.js';
import { resolveCodexNativeCanaryBinary, runCodexNativeModelCanary } from './OriginCodexModelCanary.js';

/** A config observation that was read but cannot be used; its code is the reason. */
class OriginSnapshotRefusal extends Error {}
/** A bounded, secret-free reason for a failed snapshot refresh. Parse errors can
 * quote file bytes (and so a token), so only fixed codes are ever surfaced. */
export function originSnapshotFailureReason(error: unknown): string {
  if (error instanceof OriginSnapshotRefusal) return error.message;
  const message = error instanceof Error ? error.message : '';
  if (/^origin-config-[a-z-]+$/.test(message)) return message;
  if (error instanceof SyntaxError) return 'origin-config-unparseable';
  const code = (error as NodeJS.ErrnoException | null)?.code;
  if (typeof code === 'string' && /^[A-Z_]{2,32}$/.test(code)) return `origin-config-fs-${code}`;
  return 'origin-config-read-failed';
}

/** Production authorities are read independently of the origin/outbox workers.
 * A failed refresh invalidates the policy immediately; reads of the cached
 * snapshot never extend its validity. No fire-time origin database lookup.
 */
export async function bootTelegramOrigin(options: {
  config: InstarConfig;
  notificationGate?: import('./TelegramOriginService.js').TelegramOriginService['notificationGate'];
  /** Compiled worker seam for production-factory lifecycle tests. */
  workerUrl?: URL;
  configWorkerUrl?: URL;
  detectorCanaryWorkerUrl?: URL;
  /** Only a verified isolated native adapter may enroll; no provider fallback. */
  nativeModelCanary?: OriginNativeCanary;
  /** Test-only: shorter first-probe wait for both canaries (1..60000). Production never sets it; the 60s floor stays. */
  canaryStartupDelayMs?: number;
  /** Test-only: shorter pause between two reads of configuration and notice destination. Production never sets it: 5 s. */
  sourceReadIntervalMs?: number;
  token?: string;
  noticeOwner: boolean;
  /** The server runs store retention; a second process doing it only collides with
   * sends. This process still expires due operations, so a server outage cannot pin them. */
  skipRetention?: boolean;
  holdsLease: () => boolean;
  /** lease-freshness-lapse-retry — the lease coordinator's one-snapshot verdict and renewal gap (server only). */
  leaseFreshness?: import('./TelegramOriginRuntime.js').TelegramOriginRuntimeOptions['leaseFreshness'];
  isSessionLive?: (binding: OriginSessionBinding) => boolean;
  attachSessionLifecycle?: (lifecycle: OriginSessionLifecycle) => void;
  diagnoseUnknown: NonNullable<import('./TelegramOriginService.js').OriginServiceOptions['diagnoseUnknown']>;
  diagnosticMode?: 'local' | 'delegate';
  reviewLegacyRecovery?: (text: string) => Promise<boolean>;
  authorizeOrigin?: import('./TelegramOriginService.js').OriginServiceOptions['authorizeOrigin'];
  onNoticeState: (state: OutageNoticeState) => void;
  onRecoveredMessage?: import('./TelegramOriginRuntime.js').TelegramOriginRuntimeOptions['onRecoveredMessage'];
  onSessionDeliveryHeld?: import('./TelegramOriginRuntime.js').TelegramOriginRuntimeOptions['onSessionDeliveryHeld'];
  onBrowserRecoveryAttention?: (input: { id: string; profileId: string; publicTransportAlternative: boolean }) => Promise<void>;
  /** Test seam for the Web K page layer (telegram-test-groups). Defaults to the real driver. */
  webKDriverFactory?: (options: import('./TelegramWebKDriver.js').TelegramWebKOptions) => TelegramWebKDriver;
  listLiveSessions?: () => Array<{ sessionId: string; harnessId: string | null }>;
  enrollmentObservations?: () => OriginActivationObservation[];
  /** Internal packaged-build fixture seam, never read from agent config or HTTP. */
  enrollmentPackageRoot?: string;
  /** Optional trusted application authority; production defaults to the independent
   * configured-hub observer. Fire-time access must be synchronous and memory-only. */
  readAlertDestinationPolicy?: (destination: OriginNoticeDestinationPolicy['destination']) => OriginNoticeDestinationPolicy | null;
}): Promise<{ runtime: TelegramOriginRuntime; close: () => Promise<void> }> {
  const { config } = options;
  const originConfig = (config.messaging?.find(entry => entry.type === 'telegram')?.config as { messageOrigin?: unknown } | undefined)?.messageOrigin;
  const canaryIntervalMs = originDetectorCanaryInterval(originConfig);
  const identities = new MachineIdentityManager(config.stateDir);
  if (!identities.hasIdentity()) await identities.generateIdentity({ name: 'Local machine' });
  const identity = identities.loadIdentity();
  const originIdentityStore = new IdentityStore({ stateDir: config.stateDir });
  const resolveOriginKey = (machineId: string, epoch?: number) => resolveIdentityOriginKey(originIdentityStore, machineId, config.projectName, epoch);
  const ownEntry = identities.loadRegistry().machines[identity.machineId];
  const publicMachineName = publicMachineNameFor({ machineId: identity.machineId, nickname: ownEntry?.nickname, registryName: ownEntry?.name, identityName: identity.name });
  const demo = (config as InstarConfig & { liveTest?: { demo?: { telegramBotToken?: string; telegramChatId?: string | number } } }).liveTest?.demo;
  const additionalBots = demo?.telegramBotToken && demo.telegramChatId != null
    ? [{ token: demo.telegramBotToken, accountId: demo.telegramBotToken.split(':')[0], producerId: 'telegram-demo' }] : [];
  const SNAPSHOT_FRESH_MS = 30_000;
  const configReader = new OriginConfigReader(config.stateDir, options.configWorkerUrl);
  let snapshot: { observedAt: number; configRevision: number; chatId: string; issuesChatId: string | null; ownerIds: string[]; hub: string | null;
    display: Partial<OriginDisplaySettings>; enabled: boolean; demoChatId: string | null;
    browserSendAllowance: BrowserSendAllowance | null;
    testGroupGrant: TestGroupGrant | null;
    conversationDisplays: Record<string, Partial<OriginDisplaySettings>> } | null = null;
  let closed = false, timer: ReturnType<typeof setTimeout> | undefined, configTimer: ReturnType<typeof setTimeout> | undefined;
  // Why the last refresh failed (null after a good read). A failed read means the
  // config state is UNKNOWN; it must never surface as "config has no issues group".
  let snapshotFailure: string | null = 'origin-config-not-yet-read';
  const refresh = async () => {
    try {
      const observation = await configReader.read();
      const current = observation.config;
      const telegram = current.messaging?.find((m: { type?: string }) => m.type === 'telegram');
      if (!telegram || typeof telegram.config?.chatId !== 'string') throw new OriginSnapshotRefusal('telegram-config-missing');
      if (options.token && (typeof telegram.config.token !== 'string' || telegram.config.token !== options.token)) {
        throw new OriginSnapshotRefusal(typeof telegram.config.token === 'string' ? 'telegram-token-changed-since-boot' : 'telegram-token-unresolved');
      }
      let hub: string | null = null;
      try {
        // Two tiny local files, read synchronously: each async read was four event-loop hops,
        // and under a busy loop every hop delays the fresh snapshot replies wait on.
        const value = JSON.parse(readFileSync(path.join(config.stateDir, 'state', 'agent-attention-topic.json'), 'utf8'));
        if (Number.isSafeInteger(value) && value > 0) hub = String(value);
      } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new OriginSnapshotRefusal('origin-attention-topic-unreadable'); }
      const display = resolveOriginDisplay(telegram.config.messageOrigin?.display);
      const conversationDisplays: Record<string, Partial<OriginDisplaySettings>> = {};
      try {
        const profiles = JSON.parse(readFileSync(path.join(config.stateDir, 'state', 'topic-profiles.json'), 'utf8'));
        for (const [topic, entry] of Object.entries(profiles.topics ?? {})) {
          const raw = (entry as { current?: { messageOriginDisplay?: Partial<OriginDisplaySettings> } })?.current?.messageOriginDisplay;
          if (raw == null) continue;
          const validated = validateProfileFields({ messageOriginDisplay: raw }, 'claude-code');
          if (!validated.ok) throw new OriginSnapshotRefusal('origin-conversation-display-invalid');
          conversationDisplays[topic] = validated.patch.messageOriginDisplay!;
        }
      } catch (error) {
        if (error instanceof OriginSnapshotRefusal) throw error;
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new OriginSnapshotRefusal('origin-topic-profiles-unreadable');
      }
      snapshot = { observedAt: observation.observedAt, configRevision: observation.revision, chatId: telegram.config.chatId,
        browserSendAllowance: readBrowserSendAllowance(telegram.config.messageOrigin),
        testGroupGrant: readTestGroupGrant(telegram.config.messageOrigin, Date.now()),
        issuesChatId: telegram.config.issuesChatId == null || telegram.config.issuesChatId === '' ? null : String(telegram.config.issuesChatId),
        demoChatId: current.liveTest?.demo?.telegramChatId == null ? null : String(current.liveTest.demo.telegramChatId),
        ownerIds: [telegram.config.ownerUserId, telegram.config.promptGate?.ownerId, ...(telegram.config.authorizedUserIds ?? [])]
          .filter((id: unknown) => Number.isSafeInteger(id) && Number(id) > 0).map(String),
        hub, display, conversationDisplays, enabled: telegram.enabled === true };
      if (snapshotFailure !== null && snapshotFailure !== 'origin-config-not-yet-read') {
        console.warn(`[telegram-origin] config snapshot recovered after: ${snapshotFailure}`);
      }
      snapshotFailure = null;
    } catch (error) {
      // A read that ran out of time observed nothing, so the last snapshot keeps
      // its ordinary 30 s bound. Every other failure revokes it now.
      if (!isOriginConfigReadTimeout(error) || !snapshot || Date.now() - snapshot.observedAt > SNAPSHOT_FRESH_MS) snapshot = null;
      // Record WHY, once per change: the reason was previously discarded, which
      // left "config missing" refusals undiagnosable on standbys.
      const reason = originSnapshotFailureReason(error);
      if (reason !== snapshotFailure) console.warn(`[telegram-origin] config snapshot unavailable: ${reason}`);
      snapshotFailure = reason;
    }
  };
  await refresh();
  const healthy = () => !closed && snapshot !== null && snapshot.configRevision === configReader.revision && Date.now() - snapshot.observedAt <= SNAPSHOT_FRESH_MS;
  const unhealthyReason = (): string => closed ? 'origin-closed' : snapshot === null ? (snapshotFailure ?? 'origin-config-unavailable')
    : snapshot.configRevision !== configReader.revision ? 'origin-config-changed-not-yet-reread' : 'origin-config-snapshot-stale';
  const currentChatId = () => snapshot?.chatId;
  const conversationChatId = (chatId: string | null): string | null => {
    if (chatId?.startsWith('channel:')) return `-100${chatId.slice(8)}`;
    if (chatId?.startsWith('chat:')) return `-${chatId.slice(5)}`;
    if (chatId?.startsWith('user:')) return chatId.slice(5);
    return chatId;
  };
  const noticePolicyObserver = options.readAlertDestinationPolicy ? null : await OriginNoticePolicyObserver.open({
    stateDir: config.stateDir, accountId: options.token?.split(':')[0] ?? 'unresolved-tokenless-source', token: options.token, configReader, readIntervalMs: options.sourceReadIntervalMs });
  const detectorCanary = new OriginDetectorCanary({ intervalMs: canaryIntervalMs, workerUrl: options.detectorCanaryWorkerUrl, configWorkerUrl: options.configWorkerUrl, startupDelayMs: options.canaryStartupDelayMs });
  const codexPath = resolveFrameworkBinaryPath({ framework: 'codex-cli', frameworkBinaryPaths: config.sessions?.frameworkBinaryPaths });
  const nativeModelCanary: OriginNativeCanary | undefined = options.nativeModelCanary ?? (codexPath ? async input => {
    const cliPath = await resolveCodexNativeCanaryBinary(codexPath);
    if (!cliPath || input.signal.aborted) return { state: 'unavailable', cleanupVerified: true };
    return runCodexNativeModelCanary({ ...input, cliPath, scratchParent: os.tmpdir() });
  } : undefined);
  const nativeCanary = new OriginNativeCanaryLane(canaryIntervalMs, nativeModelCanary, options.canaryStartupDelayMs);
  const runtime = await TelegramOriginRuntime.open({ storage: { stateDir: config.stateDir, agentId: config.projectName, auditRetentionDays: (originConfig as { auditRetentionDays?: number } | undefined)?.auditRetentionDays }, workerUrl: options.workerUrl,
    identity: { agentId: config.projectName, agentName: config.projectName, originMachineId: identity.machineId, originMachineName: publicMachineName },
    onRecoveredMessage: options.onRecoveredMessage,
    onSessionDeliveryHeld: options.onSessionDeliveryHeld,
    signingKey: { keyId: `${identity.machineId}:${identity.keyEpoch ?? 0}`, keyEpoch: identity.keyEpoch ?? 0, privateKey: identities.loadSigningKey() },
    bot: { token: options.token, accountId: options.token?.split(':')[0] ?? 'unresolved-tokenless-source', chatId: currentChatId() },
    additionalBots,
    isSessionLive: options.isSessionLive, attachSessionLifecycle: options.attachSessionLifecycle,
    display: destination => { if (!healthy()) throw new OriginConfigUnavailableError(unhealthyReason());
      const chat = conversationChatId(destination.chatId);
      // Issues-group sends carry the real thread id; per-conversation settings are keyed
      // by the internal id (docs/specs/telegram-issues-group.md).
      const conversationKey = chat === snapshot!.chatId ? destination.topicId
        : snapshot!.issuesChatId !== null && chat === snapshot!.issuesChatId
          ? String(ISSUES_TOPIC_OFFSET + Number(destination.topicId ?? 1)) : null;
      return { agent: snapshot!.display, conversation: conversationKey ? snapshot!.conversationDisplays[conversationKey] : undefined }; },
    // No snapshot = config state unknown, not "no issues group": refuse with the
    // honest, retryable reason before anything is admitted or sent.
    wireParams: params => {
      if (!snapshot && isIssuesTopicId(params.message_thread_id as number)) throw new OriginConfigUnavailableError(unhealthyReason());
      return toWireParams(params, { mainChatId: snapshot?.chatId, issuesChatId: snapshot?.issuesChatId });
    },
    authorize: request => healthy() && snapshot!.enabled && options.holdsLease() &&
      (additionalBots.some(bot => bot.accountId === request.accountId)
        ? request.destination.chatId === snapshot!.demoChatId
        : request.destination.chatId === snapshot!.chatId
          || (snapshot!.issuesChatId !== null && request.destination.chatId === snapshot!.issuesChatId)
          || snapshot!.ownerIds.includes(request.destination.chatId ?? '')),
    diagnoseUnknown: options.diagnoseUnknown,
    diagnosticMode: options.diagnosticMode,
    reviewLegacyRecovery: options.reviewLegacyRecovery,
    resolveOriginKey,
    authorizeOrigin: options.authorizeOrigin ?? (record => {
      try {
        const machineId = record.producerKind === 'imported-legacy' ? record.importedByMachineId : record.originMachineId;
        if (!machineId) return false;
        if (machineId === identity.machineId && (!identities.hasIdentity() || identities.loadIdentity().machineId !== machineId)) return false;
        const entry = identities.loadRegistry().machines[machineId];
        if (machineId !== identity.machineId && (!entry || entry.status !== 'active' || entry.revokedAt)) return false;
        if (entry?.status === 'revoked' || entry?.revokedAt) return false;
        const key = resolveOriginKey(machineId);
        return !!key && verifyOriginAttestation(record, key, { machineId, agentId: config.projectName }).valid;
      } catch { return false; }
    }),
    alertDestinations: () => healthy() && snapshot!.enabled && snapshot!.hub
      ? [{ id: 'operator-attention-hub', chatId: snapshot!.chatId, topicId: snapshot!.hub }] : [],
    getAlertPolicy: id => {
      if (!healthy() || !snapshot!.hub || id !== 'operator-attention-hub') return null;
      const destination = { accountId: options.token?.split(':')[0] ?? 'unresolved-tokenless-source', chatId: snapshot!.chatId, topicId: snapshot!.hub };
      let source: OriginNoticeDestinationPolicy | null = null;
      try { source = options.readAlertDestinationPolicy ? options.readAlertDestinationPolicy(destination) : noticePolicyObserver!.read(destination); } catch { return null; }
      return projectOriginNoticePolicy({ id, destination, source, configObservedAt: snapshot!.observedAt,
        enabled: snapshot!.enabled, ownershipValid: options.holdsLease(),
        display: resolveOriginDisplay(snapshot!.display, snapshot!.conversationDisplays[snapshot!.hub]) });
    },
    onNoticeState: options.onNoticeState,
    ownsCapacityLease: options.holdsLease,
    leaseFreshness: options.leaseFreshness,
    holdsLease: options.holdsLease,
    noticeProcess: { role: options.noticeOwner ? 'owner' : 'client', socketPath: unixSocketPath(config.stateDir, 'origin-notice.sock') },
  }).catch(error => { noticePolicyObserver?.close(); configReader.close(); throw error; });
  runtime.service.notificationGate = options.notificationGate ?? null;
  runtime.service.notificationTopicId = (chatId, topicId) => inboundTopicId(conversationChatId(chatId), topicId === null ? 1 : Number(topicId), { mainChatId: snapshot?.chatId, issuesChatId: snapshot?.issuesChatId });

  const close = async () => { closed = true; if (timer) clearTimeout(timer); if (configTimer) clearTimeout(configTimer);
    noticePolicyObserver?.close(); configReader.close();
    await Promise.all([detectorCanary.close(), nativeCanary.close()]); await runtime.close(); };
  try {
  runtime.options.readDetectorHealth = () => ({ sources: { config: configReader.getHealth(),
    noticePolicy: noticePolicyObserver?.getHealth() ?? { state: 'unavailable', reason: 'external-policy-observer-health-not-attached' },
    nativeObservations: runtime.observer.getHealth() },
    canaries: { ownedContracts: detectorCanary.getHealth(), nativeModels: nativeCanary.getHealth() } });
  if (options.attachSessionLifecycle) {
    const registry = new PlaywrightProfileRegistry({ stateDir: config.stateDir, projectDir: config.projectDir, listVaultNames: () => null });
    for (const profile of registry.listProfiles()) {
      if (profile.executionOwner !== 'telegram-origin-broker' || !profile.telegramBroker?.exclusiveEnrollment || !profile.userDataDir) continue;
      const enrollment = profile.telegramBroker;
      let driver: TelegramWebKDriver | undefined;
      // Each driver process pins the enrollment that is live when it starts, so a
      // reviewed re-enrollment (`instar telegram-origin enroll-browser`) applies at the
      // next driver start without a server restart. The account and directory stay
      // boot-pinned: changing either still needs a restart.
      let driverProof: string | undefined;
      const liveEnrollment = () => {
        const live = registry.requireTelegramBrokerProfile(profile.id);
        const current = live.telegramBroker;
        return live.userDataDir === profile.userDataDir && current?.accountId === enrollment.accountId && current.exclusiveEnrollment
          ? { live, current, proof: current.exclusiveEnrollment.proofDigest } : null;
      };
      const getDriver = () => {
        if (driver) return driver;
        const found = liveEnrollment();
        if (!found) throw new Error('browser-profile-unavailable');
        driverProof = found.proof;
        const driverOptions = { ...found.current, expectedAccountId: found.current.accountId, userDataDir: found.live.userDataDir! };
        return driver = options.webKDriverFactory ? options.webKDriverFactory(driverOptions) : new TelegramWebKDriver(driverOptions);
      };
      let signing: { privateKey: Buffer; publicKey: Buffer } | null = null;
      try {
        const identity = JSON.parse(await readFile(path.join(config.stateDir, 'identity.json'), 'utf8'));
        if (typeof identity.privateKey === 'string' && typeof identity.publicKey === 'string' &&
          (!identity.privateKeyEncryption || identity.privateKeyEncryption === 'none')) {
          const privateKey = Buffer.from(identity.privateKey, 'base64'), publicKey = Buffer.from(identity.publicKey, 'base64');
          if (privateKey.length === 32 && publicKey.length === 32) signing = { privateKey, publicKey };
        }
      } catch { /* Missing signing enrollment is a write hold; no unsigned browser fallback. */ }
      const executor = new OriginBrowserExecutor({ service: runtime.service, store: () => runtime.store,
        accountId: enrollment.accountId, transport: 'telegram-web',
        recovery: async action => {
          const result = await runtime.store.browserRecovery({ profileId: profile.id, action });
          if (result.state.attentionId && !result.state.attentionAccepted && options.onBrowserRecoveryAttention) {
            try {
              await options.onBrowserRecoveryAttention({ id: `${profile.id}:${result.state.attentionId}`,
                profileId: profile.id, publicTransportAlternative: result.state.failedBuilds.length >= 2 });
              await runtime.store.browserRecovery({ profileId: profile.id, action: { kind: 'attention-accepted', fence: result.state.fence } });
            } catch { /* Durable pending attention stays visible and is retried by the next bounded recovery action. */ }
          }
          return result;
        },
        signBody: (body, topicId, timestamp) => {
          if (!signing) throw new Error('browser-signing-unavailable');
          return signMessage({ agentId: config.projectName, body, topicId, timestamp, privateKey: signing.privateKey }).text;
        },
        authorize: destination => {
          if (!healthy() || !snapshot!.enabled || !options.holdsLease()) return false;
          const ownDestination = conversationChatId(destination.chatId) === snapshot!.chatId ||
            snapshot!.ownerIds.includes(conversationChatId(destination.chatId) ?? '');
          const grant = snapshot!.browserSendAllowance;
          // Justin's 2026-10-30 user-seat decision is recorded in the local
          // operator config. It grants one enrolled browser profile and exact
          // destination; it cannot widen this agent's Bot API destinations.
          // The existing origin store still decides receipt and retry outcome.
          const grantedDestination = browserSendAllowanceMatches(grant, profile.id, enrollment.accountId, destination);
          return ownDestination || grantedDestination;
        },
        driverFactory: async () => {
          const current = getDriver();
          return { canary: (deadlineMs?: number) => current.canary(deadlineMs), readSnapshot: () => current.readSnapshot(), resolvePeer: destination => current.resolvePeer(destination), invoke: child => current.invoke(child),
            // telegram-test-groups: the broker only sees what this wrapper forwards.
            listTestGroups: input => current.listTestGroups(input), createTestGroup: input => current.createTestGroup(input),
            deleteTestGroup: input => current.deleteTestGroup(input),
            close: async () => { try { await current.close(); } finally { if (driver === current) driver = undefined; } } };
        },
        resolveAgentPublicKey: agentId => agentId === config.projectName ? signing?.publicKey : null,
        isProfileExclusivelyOwned: () => {
          try {
            const found = liveEnrollment();
            // A running driver is bound to the proof it started under; a re-enrollment
            // retires it (the next start picks up the new proof and builds).
            return !!found && (!driver || found.proof === driverProof);
          }
          catch { return false; }
        },
        // Signer and Web worker are on this same host; no remote clock inferred.
        clockSkewMs: () => 0,
      });
      const testGroups = new TelegramTestGroups({ profileId: profile.id, stateDir: config.stateDir, accountId: enrollment.accountId,
        broker: executor.broker, executorBusy: () => executor.busy,
        authority: () => ({ healthy: healthy(), enabled: !!snapshot?.enabled, holdsLease: options.holdsLease(), grant: snapshot?.testGroupGrant ?? null }) });
      runtime.browsers.set(profile.id, { executor, resolvePeer: destination => executor.broker.resolvePeer(destination), testGroups });
    }
  }
  const productionEnrollment = new OriginProductionEnrollment({ selfMachineId: identity.machineId,
    packageRoot: options.enrollmentPackageRoot,
    accountId: runtime.options.bot.token ? runtime.options.bot.accountId : null,
    activePeerIds: () => identities.getActiveMachines().map(peer => peer.machineId),
    producerIds: () => runtime.service.listAutomationProducerIds(), peerTransport: () => runtime.enrollmentPeerTransport });
  const inspectEnrollment = async (storageHealthy: boolean) => {
    try {
      runtime.enrollment = await inspectOriginInstallation({ runtime, projectDir: config.projectDir, stateDir: config.stateDir,
        automationOnly: !options.attachSessionLifecycle, sessions: options.listLiveSessions?.(), storageHealthy,
        additionalObservations: [...await productionEnrollment.inspect(), ...(options.enrollmentObservations?.() ?? [])] });
    } catch { runtime.enrollment = null; }
  };
  let initialStorageHealthy = false;
  try { await runtime.confirmRecordingHealthy(); initialStorageHealthy = true; } catch { /* Never certify a failed boot transaction. */ }
  await inspectEnrollment(initialStorageHealthy);
  // Configuration/display freshness must not wait behind origin worker health,
  // retention, or enrollment probes. The destination observer has its own loop.
  const refreshConfig = async () => {
    await refresh();
    if (!closed) { configTimer = setTimeout(() => void refreshConfig(), options.sourceReadIntervalMs ?? 5000); configTimer.unref(); }
  };
  configTimer = setTimeout(() => void refreshConfig(), options.sourceReadIntervalMs ?? 5000); configTimer.unref();
  const tick = async () => {
    // Reserve a hub that appeared after boot, and re-arm only after a real
    // durable health transaction. This never reopens workers or redelivers work.
    let storageHealthy = false;
    try { await runtime.confirmRecordingHealthy(); storageHealthy = true; }
    catch { /* Origin health/status remains unavailable; no notice permit is granted. */ }
    await inspectEnrollment(storageHealthy);
    await runtime.maintainRetention(undefined, options.skipRetention ? 'expiry-only' : 'all');
    // §4.2 — keep `/health → telegramOrigin.heldForward` current and report a
    // held forward's expiry once; bounded to one store read per 30 s.
    if (storageHealthy) { await runtime.runForwardLadder(); await runtime.tendResting(); await runtime.refreshHeldForward(); }
    if (!closed) { timer = setTimeout(() => void tick(), 5000); timer.unref(); }
  };
  timer = setTimeout(() => void tick(), 5000); timer.unref();
  detectorCanary.start(); nativeCanary.start();
  return { runtime, close };
  } catch (error) { await close(); throw error; }
}
