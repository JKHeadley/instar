import { CODEX_CLI_FRAMEWORK } from '../core/frameworkFacts.js';
import { PR_DESCRIPTION_SPLIT_MAX_BODY_BYTES } from '../core/trustJourney/prDescriptionTuning.js';
import { performance } from 'node:perf_hooks';
import { timedTick, spanMiddleware } from '../core/eventLoopSpans.js';
import { purposeReviewHub } from './purposeReviewRuntime.js';
import { RingBuffer } from '../messaging/slack/RingBuffer.js';
import { publishRestartRequestUnderLock, readRestartRequestFile, withRestartRequestFileAsync } from '../core/restartRequestFile.js';
import { workBoardEnabled } from '../core/WorkCardStore.js';
import { agentArchivePeersFrom } from '../core/WorkBoardService.js';
// Governed by (docs/STANDARDS-REGISTRY.md cites this file as enforcement of):
//   *Live-User-Channel Proof Before Done*

import { CredentialSweepRunner } from '../core/credentialSweepRunner.js';
import { credentialScrubModeReader } from '../core/outputCredentialScrub.js';
import { OwnCredentialMatcher } from '../messaging/outbound-credential-guard.js';
import { DURABLE_SECRET_PATTERNS } from '../core/durableSecretScrub.js';
import { getActiveWorkAdmission } from '../core/workAdmission.js';
import type { LoadVerdict } from '../core/machineLoadReport.js';
import { codexHomeFromConfig } from '../providers/adapters/openai-codex/observability/sessionPaths.js';
import { credentialScrubEnabledReader } from '../core/outputCredentialScrub.js';
import { instarMachineMarker } from '../core/HttpLeaseTransport.js';
import { mayBeLocalArrival } from '../core/requestArrival.js';
import { INSTAR_MACHINE_HEADER } from '../core/BootClaimHold.js';
import { orgDecisionJournal } from '../core/OrgActionCheck.js';
import { isApproverRevokeNonce, takeApproverRevokeTap } from './mobileApproverRevoke.js';
import { setOwnerRecordApproverHooks } from '../core/ownerRecordWiring.js';
import { approverClaimLive, declineApproverClaimTap, isApproverClaimNonce, unvouchedOwnerDevices } from './mobileApproverClaim.js';
import { approverPresenceKey, ensureApproverMigration, setKeptDevicesNotice, mayApprove, readApproverState, tightenApproverCutoff, verifyApproverPresence } from './mobileApprover.js';
import { bootReadiness } from './BootReadiness.js';
import { ownerTreeProjectMembership } from '../core/ownerTreeProjectMembership.js';
import { cardPlacementsFromBoard, openAfterClosing, projectParentChats, registryTopicId, projectSuggestionSources } from '../core/workFrontDoorsGraph.js';
import { topicsKeptOpen } from './quietAgentChats.js';
import { isOpenAttentionStatus } from '../core/AttentionLifecycle.js';
import { machinesWithoutPlacements, ownerChoices, ownerPlacedInTree } from './chatPlacementServer.js';
import { ChatMovePlaces } from './chatMovePlaces.js';
import { readRegistryTopics } from './workProjectsRoutes.js';
import { createPairingOutcomeNotice } from './pairingOutcomeNotice.js';
import {GraphSourceInventoryBinding} from './GraphSourceInventoryBinding.js';
import { stopSlackConversation } from '../core/slackConversationStop.js';
import { commandsLeftSentence } from '../core/stoppedCommands.js';
import { notificationStamper, withNotificationEnvelope } from '../messaging/notificationStampers.js';
const stampNotification = notificationStamper('src/server/AgentServer.ts');
const stampSpendNotification = notificationStamper('src/server/AgentServer.ts', 'spend-alert-dispatcher');
import { TeamConfinement } from '../users/TeamConfinement.js';
import { requireTelegramDelivery } from '../messaging/NotificationSelectivityGate.js';
import { decisionQualityMachineSegment } from '../core/decisionQualityTypes.js';
import { readMeasurementTargets } from './measurementCoverageRead.js';
/**
 * Agent Server — HTTP server wrapping Express.
 *
 * Provides health checks, session management, job triggering,
 * and event querying over a simple REST API.
 *
 * Also serves the dashboard UI at /dashboard and handles
 * WebSocket connections for real-time terminal streaming.
 */

import { computeOwnLastingEndpoints } from '../core/MeshUrlAdvertiser.js';
import { currentAgentDisplay } from '../messaging/messageOrigin.js';
import { resolveSessionPlatform } from './sessionPlatform.js';
import express, { type Express, type Request, type Response } from 'express';
import { createPageGate } from './everydayPages.js';
import { installAsyncRouteErrorForwarding } from './asyncRouteErrors.js';
import {createConversationGraphSurface,createConversationGraphOffRouter} from './ConversationGraphSurface.js';
import {createConversationGraphDefaultSurface} from './ConversationGraphDefaultSurface.js';
import { setMoveAftercare } from '../core/OverloadShedPlanner.js';
import { setAutonomousRunProbe } from '../core/appConversationMove.js';
import { getAspClassifierRef } from '../core/aspClassifierRef.js';
import type { Server } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createHash, createHmac, timingSafeEqual, createPrivateKey, createPublicKey, randomBytes, randomUUID } from 'node:crypto';
import { ApprovalLedger } from '../core/ApprovalLedger.js';
import { resolveMeshBindHost } from '../core/MeshUrlAdvertiser.js';
import { resolveDevAgentGate } from '../core/devAgentGate.js';
import { ConversationGraphCosTreeImporter } from './ConversationGraphCosTreeImporter.js';
import { resolveCorrectionLearningMode } from '../core/correctionLearningMode.js';
import { JobCostReport } from '../scheduler/JobCostReport.js';
import { mountJobCostRoutes } from './jobCostRoutes.js';
import { JobTriageStateStore } from '../scheduler/JobTriageStateStore.js';
import { JobResultTriage, buildScriptTriageConfigGetter, buildTriageProviders, evaluateFloor } from '../scheduler/JobResultTriage.js';
import { JOB_COST_AUDIT_READY } from '../scheduler/JobCostAuditReadiness.js';
import { jobSupervisionRolloutState } from '../scheduler/JobSupervisionRollout.js';
import { supervisionMembershipStatus } from '../scheduler/JobSupervisionStore.js';
import { JobSupervisionWorker } from '../scheduler/JobSupervisionWorker.js';
import { JobTriageBackupCheck } from '../scheduler/JobTriageBackupCheck.js';
import { ScriptCanaryRunner } from '../scheduler/ScriptCanaryRunner.js';
import { verifyJobAnomalyEpisodes } from '../scheduler/JobCanaryEpisodeHarness.js';
import { createJobTriagePoolFetcher, mountJobTriageRoutes, poolHasRecentTriageSession } from './jobTriageRoutes.js';
import { getFeatureMetricsRecorder } from '../core/CircuitBreakingIntelligenceProvider.js';
import { ScriptJobSupervisor, SUPERVISION_CONDITION_PREFIX, type PoolJobsView } from '../scheduler/ScriptJobSupervisor.js';
import { mountScriptSupervisionRoutes } from './scriptSupervisionRoutes.js';
import { JobAnomalyEpisodeStore } from '../scheduler/JobAnomalyEpisodeStore.js';
import { JobAnomalyNarrator } from '../scheduler/JobAnomalyNarrator.js';
import { JobAnomalyPusher, type JobAnomalyPusherDeps } from '../scheduler/JobAnomalyPusher.js';
import { BoundedJsonlAudit } from '../core/BoundedJsonlAudit.js';
import { buildViewTunnelUrl } from './viewTunnelUrl.js';
import { DynamicMcpService } from '../core/DynamicMcpService.js';
import { MachineSshIdentity } from '../core/MachineSshIdentity.js';
import { activeAutonomousJobs } from '../core/AutonomousSessions.js';
import { captureHeavyMcpPidsForSession, MCP_SERVER_NAME_TO_SIGNATURE } from '../core/mcpPidCapture.js';
import { makeMcpProcessReaperDeps } from '../monitoring/mcpProcessReaperDeps.js';
import { looksActivelyWorking } from '../monitoring/sentinelWiring.js';
import { resolveOwningSession } from '../monitoring/McpProcessReaper.js';
import { isHeavyMcpSignature } from '../monitoring/mcpIdleLiveOffload.js';
import { McpIdleOffloadSweep, type HeavyLiveMcpProc } from '../monitoring/McpIdleOffloadSweep.js';
import { TopicOperatorStore } from '../users/TopicOperatorStore.js';
import { AutonomousRunStore } from '../core/AutonomousRunStore.js';
import { PreparingRunWatchdog, telegramTopicNotifier } from '../core/AutonomousStartAdmission.js';
import { parseContinuationTasks } from '../core/CodexTaskContinuationStore.js';
import { EchoWindowLedgerStore } from '../core/WindowLifecycleObligationLedger.js';
import { WindowRunLivenessAuthority, WindowRunLivenessStore, resolveWindowRunSampleLifecycle, windowRunRecoveryResultFromRefresh } from '../core/WindowRunLivenessAuthority.js';
import { lifelinePollIsReachable as telegramLifelinePollIsReachable } from '../lifeline/TelegramPollOwnerLease.js';
import { WindowRunCadenceExecutor, WindowRunCadenceStore, cadenceReportProducerPayload, signCadenceReportProducer } from '../core/WindowRunCadenceExecutor.js';
import { verify as verifyEd25519 } from '../threadline/ThreadlineCrypto.js';
import { resolveFrameworkTranscriptPath } from '../core/FrameworkSessionStore.js';
import { ConversationRegistry } from '../core/ConversationRegistry.js';
import { createConversationBindAuth } from '../core/conversationBindToken.js';
import { MandateStore } from '../coordination/MandateStore.js';
import { AuthorizationRequestStore } from '../core/AuthorizationRequestStore.js';
import { DashboardOperatorSessionStore } from './DashboardOperatorSessionStore.js';
import { DashboardSessionStore } from './DashboardSessionStore.js';
import { UserManager } from '../users/UserManager.js';
import { MandateGate } from '../coordination/MandateGate.js';
import { MandateAudit } from '../coordination/MandateAudit.js';
import { ConditionsRegistry } from '../coordination/conditions.js';
import { ReviewExchangeEngine } from '../coordination/ReviewExchange.js';
import { DeliveredMandateStore } from '../coordination/DeliveredMandateStore.js';
import { packageMandateForDelivery, acceptDeliveredMandate } from '../coordination/AccountFollowMeMandateBridge.js';
import { readFollowMeBounds, acceptMandateDelivery } from '../coordination/AccountFollowMeMandateDelivery.js';
import {
  FollowMeConsumerBackoffStore,
  classifyFollowMeFailure,
  followMeBackoffKey,
} from '../coordination/FollowMeConsumerBackoffStore.js';
import { CutoverReadiness } from '../feedback-factory/cutoverReadiness.js';
import { readAgreedTexts } from '../feedback-factory/agreedReports.js';
import { InboxDrainer } from '../feedback-factory/inbox/InboxDrainer.js';
import { resolveInboxBlobToken, DEFAULT_INBOX_BLOB_TOKEN_ENV, DEFAULT_INBOX_BLOB_TOKEN_VAULT_KEY } from '../feedback-factory/inbox/resolveInboxBlobToken.js';
import { BlobInboxClient } from '../feedback-factory/inbox/BlobInboxClient.js';
import { JsonlFeedbackStore } from '../feedback-factory/store/JsonlFeedbackStore.js';
import { FeedbackProcessingService, resolveCanonicalStoreDir } from '../feedback-factory/processing/FeedbackProcessingService.js';
import { FeedbackDrainStore } from '../feedback-factory/drain/FeedbackDrainStore.js';
import { FeedbackInitiativeConsumer } from '../feedback-factory/drain/FeedbackInitiativeConsumer.js';
import { FeedbackReadinessArbiter } from '../feedback-factory/drain/FeedbackReadinessArbiter.js';
import { FeedbackDrainService } from '../feedback-factory/drain/FeedbackDrainService.js';
import { FeedbackDrainTickProxy, resolveFeedbackDrainOwnerMachineId, type DrainTickGatewayResult } from '../feedback-factory/drain/FeedbackDrainTickProxy.js';
import { runFeedbackFactoryDefaultsSelfHeal } from '../feedback-factory/drain/FeedbackFactoryDefaultsSelfHeal.js';
import { FeedbackConsumerPromotionStore } from '../feedback-factory/drain/FeedbackConsumerPromotionStore.js';
import { deriveConsumerPromotionProposal, effectiveClaimsPerRun, promotionRecordMarker, type PromotionProposal } from '../feedback-factory/drain/consumerPromotionProposal.js';
import { resolveFeedbackDrainPosture, type FeedbackDrainPosture } from '../feedback-factory/drain/FeedbackDrainPosture.js';
import { FeedbackDrainBackupCadence } from '../feedback-factory/drain/FeedbackDrainBackupCadence.js';
import { createBackupSnapshotInWorker } from '../core/backupSnapshotJob.js';
import { createUsageLedgerTick } from '../monitoring/usageLedgerTick.js';
import { buildFeedbackTriage } from '../feedback-factory/triage/buildFeedbackTriage.js';
import { buildEcosystemIdeas } from '../ecosystem/buildEcosystemIdeas.js';
import { buildFeedbackExecutor, disarmExecutorPrsWithoutExecutor, executorUpdatePending, isInstarSourceCheckout } from '../feedback-factory/execute/buildFeedbackExecutor.js';
import { resolveExecuteConfig } from '../feedback-factory/execute/executePolicy.js';
import { BackupManager } from '../core/BackupManager.js';
import { DurableParityMonitor, JsonlPassPersistence } from '../feedback-factory/monitor/parityMonitorStore.js';
import { HttpParitySource } from '../feedback-factory/dryrun/HttpParitySource.js';
import { runDryRunCompare } from '../feedback-factory/dryrun/dryRunCompare.js';
import { InMemoryImportTarget, runImport, type ImportRunResult } from '../feedback-factory/migration/importRunner.js';
import { SecretStore } from '../core/SecretStore.js';
import { ConversationGraphOwnerGrantStore } from './ConversationGraphOwnerGrant.js';
import { readDashboardPinGenerationHead } from '../core/DashboardPinGeneration.js';
import {readConversationGraphOwnerCredential,readConversationGraphOwnerPolicy,initializeConversationGraphOwnerPolicy} from '../core/ConversationGraphOwnerPolicy.js';
import {LiveConfig} from '../config/LiveConfig.js';
import crypto from 'node:crypto';
import { payloadHash } from '../core/MobileChatRequests.js';
import { chatRecordDelivered } from '../documents/decisions.js';
import { OwnerRelease } from '../core/ownerRelease.js';
import { ownerMessageReader } from '../core/ownerReleaseMessage.js';
import { ChannelReaders } from '../core/attribution/channelReaders.js';
import { secretKeyPaths } from '../core/SecretSync.js';
import { fileURLToPath } from 'node:url';
import type { SessionManager, SessionTerminateAuthority } from '../core/SessionManager.js';
import type { StateManager } from '../core/StateManager.js';
import type { JobScheduler } from '../scheduler/JobScheduler.js';
import type { TelegramAdapter } from '../messaging/TelegramAdapter.js';
import { telegramTopicKnown } from '../messaging/telegramTopicKnown.js';
import type { MessageRouter } from '../messaging/MessageRouter.js';
import type { InstarConfig } from '../core/types.js';
import type { RelationshipManager } from '../core/RelationshipManager.js';
import type { FeedbackManager } from '../core/FeedbackManager.js';
import type { DispatchManager } from '../core/DispatchManager.js';
import type { UpdateChecker } from '../core/UpdateChecker.js';
import type { AutoUpdater } from '../core/AutoUpdater.js';
import type { AutoDispatcher } from '../core/AutoDispatcher.js';
import type { QuotaTracker } from '../monitoring/QuotaTracker.js';
import type { TelegraphService } from '../publishing/TelegraphService.js';
import type { PrivateViewer } from '../publishing/PrivateViewer.js';
import type { TunnelManager } from '../tunnel/TunnelManager.js';
import type { EvolutionManager } from '../core/EvolutionManager.js';
import { UndatedActionResurfacer, resolveUndatedActionStateAuthority } from '../monitoring/UndatedActionResurfacer.js';
import type { SessionWatchdog } from '../monitoring/SessionWatchdog.js';
import type { StallTriageNurse } from '../monitoring/StallTriageNurse.js';
import type { MultiMachineCoordinator } from '../core/MultiMachineCoordinator.js';
import type { TopicMemory } from '../memory/TopicMemory.js';
import type { FeedbackAnomalyDetector } from '../monitoring/FeedbackAnomalyDetector.js';
import { createRoutes } from './routes.js';
import { getSelfActionGovernor } from '../monitoring/selfaction/governor.js';
import { createFileRoutes } from './fileRoutes.js';
import { mountWhatsAppWebhooks } from '../messaging/backends/WhatsAppWebhookRoutes.js';
import { createMachineRoutes, type MachineRouteContext } from './machineRoutes.js';
import { createWorktreeRoutes, createOidcWorktreeRoutes } from './worktreeRoutes.js';
import { registerRemediationProposalsRoutes } from './routes/remediation-proposals.js';
import { registerProvenanceRoutes } from './routes/provenance.js';
import { CanonicalIdentityManager } from '../identity/IdentityManager.js';
import { IdentityManager as ThreadlineIdentityManager } from '../threadline/client/IdentityManager.js';
import { FileSeenNonceStore } from '../core/aspNonceStore.js';
import { AspKeyDirectory } from '../core/AspKeyDirectory.js';
import { TrustElevationSource } from '../remediation/TrustElevationSource.js';
import { createTopicIntentRoutes, serveTopicIntentBriefing } from './topicIntentRoutes.js';
import { createPromptContextRoutes } from './promptContextRoutes.js';
import { computeOverallRework } from '../monitoring/contextBudgetMetrics.js';
import { SeedFetchLog, reworkBaselineOf, type ReworkBaseline } from '../monitoring/contextLayers/promptContext.js';
import { FailureLedger } from '../monitoring/FailureLedger.js';
import { FailureAttributionEngine } from '../monitoring/FailureAttributionEngine.js';
import { CiFailurePoller } from '../monitoring/CiFailurePoller.js';
import { RevertDetector } from '../monitoring/RevertDetector.js';
import { LandedFixRecorder } from '../monitoring/LandedFixRecorder.js';
import { CorrectionLedger, resolveFailureInvestigationNotice, type CorrectionRecord } from '../monitoring/CorrectionLedger.js';
import { ClassReviewStore } from '../monitoring/ClassReviewStore.js';
import { CorrectionClassReview } from '../monitoring/CorrectionClassReview.js';
import { CompletionClaimVerifier, buildCompletionClaimFrameworkResolver } from '../monitoring/CompletionClaimVerifier.js';
import { LlmQueue } from '../monitoring/LlmQueue.js';
import { ClaimObservationHousekeeper, ClaimObservationRecorder } from '../monitoring/ClaimObservation.js';
import { ClaimObservationAdmissionQueue } from '../monitoring/ClaimObservationAdmissionQueue.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { announceRestartRequested } from '../core/restartRequestSignal.js';
import { runTurnEvidenceBootCanary } from '../monitoring/TurnEvidence.js';
import { BlockerLedger } from '../monitoring/BlockerLedger.js';
import { buildB17SettleAuthority } from '../monitoring/blockerSettleAuthority.js';
import { SelfUnblockRunStore, SelfUnblockChecklist } from '../monitoring/SelfUnblockChecklist.js';
import { DurableVaultSession } from '../monitoring/DurableVaultSession.js';
import { buildProductionProbeProviders, deriveBitwardenSession } from '../monitoring/SelfUnblockProbeProviders.js';
import { BitwardenProvider } from '../core/BitwardenProvider.js';
import { GrowthMilestoneAnalyst, resolveGrowthSettings } from '../monitoring/GrowthMilestoneAnalyst.js';
import { DashboardInsightEngine } from '../monitoring/DashboardInsightEngine.js';
import { buildBuiltinInsightPages } from '../monitoring/dashboardInsightCollectors.js';
import { GrowthDigestPublisher, createGrowthDigestAuditSink, createGrowthDigestDeferralStore } from '../monitoring/GrowthDigestPublisher.js';
import { ApprenticeshipProgram } from '../core/ApprenticeshipProgram.js';
import { ApprenticeshipStallGate } from '../core/ApprenticeshipStallGate.js';
import { MatrixAcceptanceStore } from '../core/ApprenticeshipMatrixAcceptance.js';
import { ApprenticeshipCycleStore } from '../monitoring/ApprenticeshipCycleStore.js';
import { readApprenticeshipPeerCycles } from '../monitoring/ApprenticeshipPeerCycleReader.js';
import { ApprenticeshipCycleSlaMonitor } from '../monitoring/ApprenticeshipCycleSlaMonitor.js';
import { listAgents } from '../core/AgentRegistry.js';
import { getAgentToken } from '../messaging/AgentTokenManager.js';
import { GeminiCapacityEscalationMonitor } from '../monitoring/GeminiCapacityEscalationMonitor.js';
import { SafeGitExecutor, auditBootCredentialCoherence } from '../core/SafeGitExecutor.js';
import { resolveStandardsRegistry } from '../core/standardsRegistryPath.js';
import { parseStandardsRegistry } from '../core/StandardsRegistryParser.js';
import { createSpecReviewRoutes } from './specReviewRoutes.js';
import { createUsherRoutes } from './usherRoutes.js';
import { createHandoffInitiateRoutes } from './handoffInitiateRoutes.js';
import { createThroughputRoutes } from './throughputRoutes.js';
import { getMigrationDefaults } from '../config/ConfigDefaults.js';
import { createMaturationLadderRoutes, isMaturationLadderEnabled } from './maturationLadderRoutes.js';
import { createNeverSilentRoutes } from './neverSilentRoutes.js';
import { MaturationLadderService, readShippedRegistry, type MetricsSummaryRow } from '../monitoring/MaturationLadderService.js';
import { FeatureEvidenceLog, featureEvidence, setFeatureEvidenceLog } from '../monitoring/FeatureEvidenceLog.js';
import { COHERENCE_CRITICAL_FLAGS } from '../core/machineCoherenceManifest.js';
import { createMaturationBoardRoutes, maturationBoardConfig, readReviewDir, resolveReviewsDir } from './maturationBoardRoutes.js';
import { createDocumentRoutes, isDocumentsEnabled, renderSessionContext } from './documentRoutes.js';
import { documentsReplaceViews, publishAsDocument, safeVerdict, systemDocumentLink, type ReadablePageDeps } from '../documents/readablePages.js';
import { createDocumentPageRoutes, notADocumentDevice, notADocumentDeviceRow } from './documentPageRoutes.js';
import { setUpStanding } from './mobileBrowserDevices.js';
import { documentDecisionRootOf } from './documentDecisionRoot.js';
import { stableOrigin as configuredStableOrigin } from '../core/MobilePairing.js';
import { checkRowOrigin, deviceStoodAt, type DeviceKeyLookup } from '../documents/originCheck.js';
import { deviceKeyOf, isBrowserDevice } from '../core/MobileDeviceKeys.js';
import { createAgentLinkRoutes } from './agentLinkRoutes.js';
import { buildGeminiPaygLane, type GeminiPaygLane } from './geminiPaygWiring.js';
import { buildGeminiPaygGoLive, type GeminiPaygGoLive } from './geminiPaygGoLiveWiring.js';
import type { MeteredLaneRuntime } from './meteredLaneRuntime.js';
import { createDocumentLinkRoutes, joinedComputerStanding, linkStillValid, scopedSendTarget, sweepLinkedBrowsers, verifyBrowserLink, callerAddress, ownLoopbackHost } from './documentLinkRoutes.js';
import { computerStandingIn, computerHomeAt, renewDue } from '../core/TeamComputers.js';
import { OWNER_LINKED } from '../core/TeamAccessEvents.js';
import { createDocumentJoinRoutes, joinedEndsAt, reconcileJoinedComputers } from './documentJoinRoutes.js';
import { PinThrottle, normalizePinSource, UNATTRIBUTED_PIN_SOURCE } from '../core/PinThrottle.js';
import { PIN_MARKER_COOKIE, issuePinMarker, verifyPinMarker, pinMarkerCookieOptions } from './pinUnlockMarker.js';
import { LinkedDashboard } from './linkedDashboard.js';
import { setDashboardSessionFamilyLookup } from './ownerPinSource.js';
import { setDocumentScopedSend, deviceRouteTakesBody } from './mobilePairingRoutes.js';
import { DocumentPuller, applySyncPage, buildSyncPage, recheckInTurns } from '../documents/sync.js';
import { beforeBackup, documentsWanted, restoreDocumentsIfAsked, setDocumentsServer } from '../documents/backup.js';
import { DocumentStore } from '../documents/store.js';
import { DocumentService } from '../documents/service.js';
import type { OwnerCommentRow } from '../core/cosOwnerPauseSource.js';
import { resolveAudience, standingCheck, teamStateAt, teamView, type Audience, type AudienceFacts, type TeamDeps } from '../documents/teamAdapter.js';
import { tierOfRole } from '../permissions/TeamAccess.js';
import { createQueuePaceRoutes } from './queuePaceRoutes.js';
import { createQuotaPacingRoutes } from './quotaPacingRoutes.js';
import { QuotaHistoryLedger, buildLocalSummaries, isQuotaPacingEnabled } from '../monitoring/QuotaHistoryLedger.js';
import { mergeLogins as mergeQuotaLogins, assembleProviders as assembleQuotaProviders } from '../monitoring/quotaPacing.js';
import { createSkillLearningRoutes } from './skillLearningRoutes.js';
import type { SkillLearningSentinelLike } from '../monitoring/skillLearning/types.js';
import { recordPlatformMedia, deviceTextForRow, slackConversationHeldLocally, slackMediaConversationKey, slackPlatformMessageId } from '../core/appPlatformMedia.js';
import { mountConsoleTicketRedeemRoute } from './mobileConsoleTicket.js';
import { SameNetworkListener } from './sameNetworkListener.js';
import { sameNetworkGate, homeAddressInUse } from './phoneSetupRoutes.js';
import { ThrowawayOwnerChat, standInEverUsed } from './throwawayOwnerChat.js';
import { mountThrowawayOwnerChatRoutes } from './throwawayOwnerChatRoutes.js';
import type { OwnerChatSurface } from '../messaging/ownerChatTap.js';
import { MobilePairingService, mountPublicMobilePairingRoutes, createMobilePairingRouter, deviceAuthenticator, DEVICE_ALLOWLIST, isMobileNativeEnabled, isMobileMediaEnabled, isMobileUnreadEnabled, personOfReaderKey, readerRemovedHere, fanOutPushTrigger, isMobilePushEnabled, APPROVE_REFUSAL, principalOf } from './mobilePairingRoutes.js';
import { createOrgPackRouter, mountPublicOrgPackRoutes } from './orgPackRoutes.js';
import { ConversationUnreadService, type TelegramRowLike } from '../core/ConversationUnreadService.js';
import { ConversationReadMarkerStore, readerKeyFor } from '../core/ConversationReadMarkers.js';
import { ConversationListPinStore, isConversationListPinsEnabled } from '../core/ConversationListPins.js';
import { isAppConversationKey } from '../core/appConversationText.js';
import { HistoryAcquisitionChat } from './historyAcquisitionRoutes.js';
import { HistoryAcquisitionWorker, type AcquisitionConnection } from '../import/HistoryAcquisitionWorker.js';
import { createMobileConversationRouter, appOwnerName, conversationSortKey, listCursorFor, localConversationListPage } from './mobileConversationRoutes.js';
import { createMobilePinRouter, recordTelegramPin } from './mobilePinRoutes.js';
import { createConversationSearchRouter, isMeaningSearchEnabled, type ConversationSearchRouteDeps } from './mobileConversationSearchRoutes.js';
import { createWorkDiscoveryRouter } from './workDiscoveryRoutes.js';
import { ChiefOfStaffPrSearch } from '../core/ChiefOfStaffPrSearch.js';
import { resolveGitHubToken } from '../core/githubRuntime.js';
import { EarlierBackupCheck } from '../core/earlierBackup.js';
import { repoVisibility } from '../recommended/githubBackup.js';
import { conversationIndexSources } from './conversationMeaningSearch.js';
import { ConversationEmbeddingFeeder, ConversationEmbeddingIndex, type Embedder } from '../memory/ConversationEmbeddingIndex.js';
import { telegramRowId } from '../core/ConversationReadMarkers.js';
import { confinedEntryFor, createTeamRouter } from './teamRoutes.js';
import { TEAM_ACCESS_DIR } from '../core/TeamAccessLog.js';
import { PULL_INTERVAL_MS, PeerHasNoLog, ROWS_PER_CALL, TEAM_ENFORCEMENT_VERSION, TeamAccessPuller, type PeerRows } from '../core/TeamAccessSync.js';
import { PeerLacksSwitchRoute, PeerRefusedSwitch, PeerSwitchFailed, TeamSwitchApplier, type LocalApply, type SwitchPeer, type TeamSwitchSetting } from '../core/TeamSwitches.js';
import type { TeamAccessRow } from '../core/TeamAccessLog.js';
import { deriveRole } from '../permissions/SlackPrincipalResolver.js';
import { chatWorking } from './chatWorking.js';
import { buildMobileSlackBridge, createMobileSlackRouter, slackListRows, slackOwnerUserId, slackUnreadSource } from './mobileSlackRoutes.js';
import { buildSlackHolderRead } from './mobileSlackHolderProxy.js';
import { buildMediaHolderStream, holderBearerOk } from './mobileMediaHolderProxy.js';
import { mobileOwnerDeviceAdmission } from './mobileOwnerDeviceAdmission.js';
import { createMobileMediaRouter } from './mobileMediaRoutes.js';
import { findRemoteSession, createMobileSessionRouter } from './mobileSessionRoutes.js';
import { createMobileSessionTerminalRouter, peerRowsMatch, PEER_LOOKUP_MAX, PEER_LOOKUP_TIMEOUT_MS, type PeerLookup } from './mobileSessionTerminalRoutes.js';
import { peerReadAllowed, poolPeerFetch, signedPoolRouteGet } from './poolPeerFetch.js';
import { AttributionRuntime, type AttributionConfig } from '../core/attribution/attributionRuntime.js';
import { AppConversationService, VOICE_TRANSCRIBE_PROVIDER_TIMEOUT_MS } from '../core/AppConversationService.js';
import { transcribeAudioFileDetailed, configuredVoiceProvider, describeVoiceTranscription } from '../core/VoiceTranscription.js';
import { deviceKeyHashOf, identityKeyLookup, loadMachineSigner, machineStandingIn } from '../core/AppRecordSignatures.js';
import { MobileDeviceKeyLedger } from '../core/MobileDeviceKeyLedger.js';
import { stopAutonomousTopic } from '../core/AutonomousSessions.js';
import { createAppFollowUpInjector, createAppInboundDispatch, type AppInboundDispatch } from '../core/appInboundDispatch.js';
import { appReplyRelayReadiness, ensureAppReplyRelay, packagedAppReplyRelayTemplate } from '../core/AppReplyRelayInstaller.js';
import { defaultTailscaleExec } from '../core/MobileOwnNames.js';
import { MobilePushService } from '../core/MobilePush.js';
import { LocalAttentionItems } from '../core/LocalAttentionItems.js';
import { QueuePaceLedger, QueuePaceTickLog, isQueuePaceEnabled } from '../monitoring/QueuePaceLedger.js';
import { QueuePaceTuner } from '../monitoring/QueuePaceTuner.js';
import { commitmentsAdapter, evolutionAdapter, feedbackFixAdapter, feedbackTriageAdapter, maturationAdapter, readExecutorFacts } from '../monitoring/QueuePaceAdapters.js';
import { dateMs as maturationDateMs, historySeries as maturationHistorySeries } from '../monitoring/MaturationBoard.js';
import type { QueueAdapter } from '../monitoring/QueuePaceLedger.js';
import type { TopicIntentStore } from '../core/TopicIntent.js';
import { WorkQueueRegistry } from '../core/WorkQueue.js';
import type { WorktreeManager } from '../core/WorktreeManager.js';
import { NativeHookEventIngest } from '../monitoring/NativeHookEvents.js';
import { NATIVE_HOOK_EVENTS_PATH } from '../data/http-hook-templates.js';
import { resolveKnownOrigin as resolveProjectAppOrigin, hostOf as projectAppHostOf, type OriginDeps as ProjectAppOriginDeps } from './ProjectAppSandbox.js';
import { boundedBody, closeUnreadBodyOnError, credentialAwareJsonParser, type BodyBudgetDeps } from './bodyBudget.js';
import { packedJsonAnswers } from './packedJsonAnswers.js';
import { corsMiddleware, authMiddleware, requestTimeout, buildRequestTimeoutOverrides, errorHandler, dashboardSecurityHeaders, dashboardCacheControl, DASHBOARD_STATIC_OPTIONS, duplicateResponseGuard, PRE_AUTH_PAGE_PREFIXES } from './middleware.js';
import { WebSocketManager } from './WebSocketManager.js';
import { DesktopStreamManager } from './DesktopStreamManager.js';
import { DirectDesktopAccess } from '../core/DirectDesktopAccess.js';
import { desktopProbeUnavailableReason, DESKTOP_CHECK_FAILED_REASON, DESKTOP_PEER_REASON_MAX } from '../core/DesktopProbeReadiness.js';
import { DesktopHelperRetention } from '../core/DesktopHelperRetention.js';
import { getInstarVersion } from '../core/Config.js';
import { DesktopHelperPermissionNotice } from '../core/DesktopHelperPermissionNotice.js';
import { GLOBAL_PIN_KEY, GLOBAL_PIN_MAX_ATTEMPTS } from '../core/PinAttemptStore.js';
import { dashboardUnlockRefused, isLoopbackPeer, wslWindowsHostAddress } from '../core/desktopTransport.js';
import { mountDashboardEntryRoutes, mountPairPage, resolvePairDir } from './dashboardEntry.js';
import { mountDashboardPreview } from './dashboardPreview.js';
import { execFile } from 'node:child_process';
import { DEFAULT_MAC_DESKTOP_HELPER, MacDesktopHost, macDesktopHelperPath } from '../core/MacDesktopHost.js';
import { DesktopLockedController, type DesktopLockedSettings } from '../core/DesktopLockedController.js';
import { parseScreenLockPolicy } from '../core/DesktopLockState.js';
import { verifyDesktopLockedAssertion, type DesktopLockedAssertion } from '../core/DesktopOperatorAssertion.js';
import { DesktopSetupTarget } from '../core/DesktopSetupTarget.js';
import { isWslHost } from '../core/wslPlatform.js';
import { LinuxAutoDesktopHost } from '../core/HyprlandDesktopHost.js';
import { WindowsDesktopHost, resolveWindowsDesktopVideo } from '../core/WindowsDesktopHost.js';
import { windowsDesktopLocalSend } from '../core/WindowsDesktopLocalTransport.js';
import { discoverWindowsDesktopCompanion } from '../core/WindowsDesktopCompanionDiscovery.js';
import { readWindowsDesktopBootstrapStatus } from '../core/WindowsDesktopBootstrapStatus.js';
import { desktopPeerRopes, signedDesktopPeerFetch, desktopOwnCheckReason, DESKTOP_CHECK_FAILURE_RE } from './desktopPeerRopeFetch.js';
import { desktopRouteAccess } from './desktopRouteContext.js';
import { parsePeerDesktopSetup, readBoundedText } from './desktopSetupRoutes.js';
import type { DesktopHost } from '../core/DesktopHost.js';
import { FileRemoteStepUpLockouts } from '../core/RemoteStepUpLockouts.js';
import { DesktopAccessAudit } from '../core/DesktopAccessAudit.js';
import { assertSqliteAvailable, PendingRelayStore } from '../messaging/pending-relay-store.js';
import { getOrCreateBootId } from './boot-id.js';
import { DeliveryFailureSentinel } from '../monitoring/delivery-failure-sentinel.js';
import os from 'node:os';
import { TokenLedger } from '../monitoring/TokenLedger.js';
import { UsageLedger } from '../monitoring/UsageLedger.js';
import { ServedAccountResolver, type ServedLedgerView } from '../monitoring/servedAccount.js';
import { IdentityCheckLog } from '../monitoring/IdentityCheckLog.js';
import { ServedSwitchHistory } from '../monitoring/servedAccountReport.js';
import { UsagePoolPuller } from '../monitoring/UsagePoolPuller.js';
import { setUsageInvocationSink } from '../core/CircuitBreakingIntelligenceProvider.js';
import { agentRegistryPath } from '../core/AgentRegistryPaths.js';
import { claudeTranscriptRoots } from '../monitoring/claudeTranscriptRoots.js';
import { buildCodexLiveUsageReader } from '../providers/adapters/openai-codex/observability/codexLiveRateLimitReader.js';
import { buildReadinessAccountAdmission, resolveReadinessAccountConfig } from '../feedback-factory/drain/readinessAccountAdmission.js';
import { FeedbackTriageAccountSelector } from '../feedback-factory/triage/FeedbackTriageAccountSelector.js';
import { createPlacementExclusionGate } from '../core/accountPlacementExclusions.js';
import { BurnAlertDelivery } from '../monitoring/BurnAlertDelivery.js';
import { FeatureMetricsLedger } from '../monitoring/FeatureMetricsLedger.js';
import { BlockerLifecycleLedger } from '../monitoring/BlockerLifecycleLedger.js';
import { BlockerLifecycleService } from '../monitoring/BlockerLifecycleService.js';
import { BenchmarkDivergenceAnalyzer } from '../monitoring/BenchmarkDivergenceAnalyzer.js';
import { isPeerUrlAllowedForCredentials , type PeerEndpointKind } from './peerUrlGuard.js';
import { RoutingPriceAuthority } from '../core/routingPriceAuthority.js';
import { MeteredSpendLedger, setActiveMeteredSpendLedger } from '../core/MeteredSpendLedger.js';
import { RoutingSpendCapsStore } from '../core/RoutingSpendCapsStore.js';
import { MeteredSpendGate } from '../core/MeteredSpendGate.js';
import { RenderedPlanStore } from '../core/RenderedPlanStore.js';
import { MoneyLayerEnableStore } from '../core/MoneyLayerEnableStore.js';
import {
  readEffectiveProcessCeiling,
  evaluateProcessCeiling,
  processCeilingNotice,
  readLaunchdPlistCeilingsForSelf,
  launchdPlistExistsForSelf,
} from '../core/ProcessCeilingCheck.js';
import { IdentityCoherenceDetector } from '../core/AgentIdentityCoherence.js';
import { IdentityAttentionItems } from '../core/AgentIdentityItems.js';
import { AgentIdentityAudit } from '../core/AgentIdentityAudit.js';
import { readAgentIdentityOnDisk } from '../core/AgentIdentityAdoption.js';
import type { AgentIdentityRuntime, AgentIdentityRuntimeDeps } from '../core/AgentIdentityRuntime.js';
import { MoneyLayerAuditLog } from '../core/MoneyLayerAuditLog.js';
import { MoneyLayerEnableSurface } from '../core/MoneyLayerEnableSurface.js';
import { PROBE_DOOR, PROBE_KEY_REF } from '../core/moneyLayerProbe.js';
import { moneyLayerShouldConstruct } from '../core/moneyLayerEnable.js';
import { PinAttemptStore } from '../core/PinAttemptStore.js';
import { PUBLIC_PIN_REQUEST_MAX, type PublicPinHook, type PublicPinPath, type PublicPinVerdict } from './publicPinHook.js';
import { SpendAlertResolver, buildStalePriceAlert } from '../core/SpendAlertResolver.js';
import { SpendAlertDispatcher } from '../core/SpendAlertDispatcher.js';
import { TelegramSpendTopicChannel, spendAlertDeliveryId } from '../core/TelegramSpendTopicChannel.js';
import { SpendAlertEmitters } from '../core/SpendAlertEmitters.js';
import { isRegistryEntryActive, MachineIdentityManager, sign as signMachinePayload, verify as verifyMachinePayload } from '../core/MachineIdentity.js';
import { DesktopDelegatedSessionStore } from '../core/DesktopDelegatedSessionStore.js';
import { activeOwnerPhone, isConsoleTicketEnabled, signedHost } from './mobileConsoleTicket.js';
import { isOwnerPresenceEnabled } from './mobileOwnerPresenceRoutes.js';
import { PhoneDesktopSessionStore } from './PhoneDesktopSessionStore.js';
import { OwnerApprovedActionStore } from './OwnerApprovedActionStore.js';
import { PendingApprovalRegistry } from './PendingApprovalRegistry.js';
import { DesktopAssertionReplayStore } from '../core/DesktopAssertionReplayStore.js';
import { verifyDesktopOperatorAssertion, type DesktopOperatorAssertion } from '../core/DesktopOperatorAssertion.js';
import { signedMachineFetch, configureMachineAuthRetryRecorder, peerKeyOrEmpty } from './machineAuth.js';
import { verifiedEntityName } from '../messaging/shared/channelIdentity.js';
import { DesktopMeshBroker } from './DesktopMeshBroker.js';
import { PendingRelayStore as SpendAlertRelayStore } from '../messaging/pending-relay-store.js';
import { ProviderCostReportStore } from '../monitoring/ProviderCostReportStore.js';
import { ProviderReconciliationSweep } from '../monitoring/ProviderReconciliationSweep.js';
import { meteredKeyDoors, knownMeteredKeyRefs } from '../core/routingSpendView.js';
import { DEFAULT_FRESHNESS_SLA_DAYS } from '../core/routingPriceAuthority.js';
import { METERED_ROUTING_DOORS } from '../data/llmBenchCoverage.js';
import { A2ADeliveryTracker } from '../threadline/A2ADeliveryTracker.js';
import { buildInboundIdLedgerController } from '../threadline/InboundIdLedger.js';
import { wireRefusalNotices } from '../threadline/refusalNotice.js';
import { setFeatureMetricsRecorder } from '../core/CircuitBreakingIntelligenceProvider.js';
import { DecisionQualityRecorderImpl, installDecisionQualityRecorder } from '../core/DecisionQualityRecorderImpl.js';
import { setDecisionQualityMachineId } from '../core/decisionQualityTypes.js';
import { TokenLedgerPoller } from '../monitoring/TokenLedgerPoller.js';
import { ResourceLedger } from '../monitoring/ResourceLedger.js';
import { ResourceLedgerPoller } from '../monitoring/ResourceLedgerPoller.js';
import { ParallelActivityIndex, runningTopicIds } from '../core/ParallelActivityIndex.js';
import { TopicActionNoteStore } from '../core/TopicActionNoteStore.js';
import { ParallelWorkSentinel } from '../monitoring/ParallelWorkSentinel.js';
import { ResourceSampler } from '../monitoring/ResourceSampler.js';
import { getLlmCircuitBreaker } from '../core/LlmCircuitBreaker.js';
import { FrameworkIssueLedger } from '../monitoring/FrameworkIssueLedger.js';
import { MentorOnboardingRunner, DEFAULT_MENTOR_CONFIG, resolveMentorDeliveryTopic, type MentorConfig } from '../scheduler/MentorOnboardingRunner.js';
import { buildAutoloopGoal } from '../scheduler/MentorAutonomousGuardian.js';
import {
  STAGE_A_ALLOWED_TOOLS,
  buildConversationSurface,
  parseMenteeReplies,
  parseMentorSent,
  type MenteeReplyLine,
  type MentorSentLine,
} from '../monitoring/MentorStageA.js';
import { analyzeForensics } from '../scheduler/MentorStageBForensics.js';
import { TelegramAdapter as MentorTelegramAdapter } from '../messaging/TelegramAdapter.js';
import { A2A_VERSION, type RecipientConfig } from '../messaging/AgentTelegramComms.js';
import { AgentTelegramLedger, defaultLedgerPaths as defaultA2aLedgerPaths } from '../messaging/AgentTelegramLedger.js';
import { DEFAULT_MENTEE_CONFIG, type MenteeConfig } from '../messaging/MenteeReceiverConfig.js';
import { ProcessedIdStore } from '../messaging/ProcessedIdStore.js';
import { buildAgentMessageHook, type RoleHandler } from '../messaging/installAgentMessageHook.js';
import { OutstandingPromptTracker } from '../scheduler/OutstandingPromptTracker.js';
import { parseCodexRollout } from '../monitoring/CodexRolloutParser.js';
import { extractCodexFinalMessage, extractClaudeFinalMessage, findClaudeTranscriptShallow } from '../monitoring/SessionReplyExtractor.js';
import type { ForensicFinding } from '../monitoring/FrameworkIssueLedger.js';
import { BurnDetector, type BurnDetectionConfig } from '../monitoring/BurnDetector.js';
import { EscalationGovernor } from '../core/EscalationGovernor.js';
import { ModelSwapService } from '../core/ModelSwapService.js';
import { EscalationHintStore } from '../core/EscalationHintStore.js';
import { UltraSessionCapMonitor, startOfUtcDayMs } from '../monitoring/UltraSessionCapMonitor.js';
import { escalatedModelIds, normalizeTierEscalationConfig } from '../core/ModelTierEscalation.js';
import { BurnThrottleRunbook, type BurnThrottleConfig } from '../monitoring/BurnThrottleRunbook.js';
import { BurnVerifier } from '../monitoring/BurnVerifier.js';
import { LlmRateGate } from '../monitoring/LlmRateGate.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { AuthCallerRecord, collectRouteHeads } from './authCallerRecord.js';
import { RouteStartRecord, RouteTemplateIndex, buildRouteTemplateIndex, routePattern } from '../monitoring/RouteStartRecord.js';
import { MobilePerformance } from '../monitoring/MobilePerformance.js';
import { APP_WAITS_DIR, AppWaitRecord, appWaitCaller, isAppPath } from '../monitoring/AppWaitRecord.js';
import { PlatformMediaForSession, getPlatformMediaForSession, setPlatformMediaForSession } from '../core/platformMediaForSession.js';
import { telegramDownloadDirs } from './forwardedInboundMedia.js';
import { CapabilityRegistryReceiver, setActiveCapabilityRegistryReceiver } from '../core/CapabilityRegistry.js';
import { sendMentorVisibleEcho, type MentorVisibleEchoOptions } from '../core/MentorVisibleEcho.js';
import { registerBurnDetectionSubscriber } from '../monitoring/BurnDetectionSubscriber.js';
import { NativeModuleHealer } from '../memory/NativeModuleHealer.js';
import { bridgeNativeHealToDegradation } from '../monitoring/NativeHealDegradationBridge.js';
import { failureReplicationEmitter, type FailureReplicaReader } from '../core/FailureCalloutReplicatedStore.js';
import { CLASS_REVIEW_STORE_KEY, buildClassReviewRecordData } from '../core/ClassReviewReplicatedStore.js';
import { mergeDefaults } from '../core/mergeDefaults.js';
import { DarkFlagMaturationRegistry } from '../monitoring/DarkFlagMaturationRegistry.js';
import { buildGuardInventory } from '../monitoring/guardPostureView.js';
import {
  readGuardPostureBootSnapshot,
  resolveGuardConfigSnapshot,
} from '../monitoring/guardPosture.js';
import { readAcceptedFallbacks, scopeAcceptedFallbacks } from '../monitoring/guardAcceptedFallbacks.js';
import { GuardRegistry } from '../monitoring/GuardRegistry.js';
import { DEV_GATED_FEATURES } from '../core/devGatedFeatures.js';
import { topicRef } from '../messaging/shared/topicRef.js';
import { buildStopCheckJevFirst } from '../core/JevFirstStopCheck.js';

export function readMentorConfigFromDisk(
  stateDir: string | undefined,
  fallback: MentorConfig,
): MentorConfig {
  if (!stateDir) return fallback;
  try {
    const raw = fs.readFileSync(path.join(stateDir, 'config.json'), 'utf-8');
    const parsed = JSON.parse(raw) as { mentor?: unknown };
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return fallback;
    }
    if (parsed.mentor === undefined) {
      return { ...DEFAULT_MENTOR_CONFIG };
    }
    if (!parsed.mentor || typeof parsed.mentor !== 'object' || Array.isArray(parsed.mentor)) {
      return fallback;
    }
    return mergeDefaults(DEFAULT_MENTOR_CONFIG, (parsed.mentor as Partial<MentorConfig>));
  } catch {
    return fallback;
  }
}

/** Select a live task for a W32 receipt or recovery, without inventing checklist work. */
export function selectWindowWorkTask(content: string, runId: string, used: ReadonlySet<string>): string | null {
  if (!content.startsWith('---\n')) throw new Error('window-run-liveness-task-ledger-frontmatter-missing');
  const frontmatterEnd = content.indexOf('\n---', 4);
  if (frontmatterEnd < 0) throw new Error('window-run-liveness-task-ledger-frontmatter-unclosed');
  const frontmatter = content.slice(0, frontmatterEnd);
  const runMatch = frontmatter.match(/^run_id:\s*["']?([^"'\s]+)["']?\s*$/m);
  if (!runMatch || runMatch[1] !== runId) throw new Error('window-run-liveness-task-ledger-run-mismatch');
  const tasks = parseContinuationTasks(content.slice(frontmatterEnd + 4));
  let firstOpen: string | null = null;
  for (let index = 0; index < tasks.length; index++) {
    if (!tasks[index].open) continue;
    const taskRef = `autonomous:${runId}:${index + 1}`;
    firstOpen ??= taskRef;
    if (!used.has(taskRef)) return taskRef;
  }
  // A long task may advance in several cadence intervals. Work receipts may
  // reuse its task ref only after every open task has already received one;
  // the authority still requires the artifact content to change each time.
  return firstOpen;
}

/**
 * The request-time wiring for the live-test capstone runner (§6/§7.5). The route
 * builds a RealChannelDriver from whatever demo creds exist and calls `makeRunner`
 * to get a LiveTestRunner whose harness wraps that driver — sharing `artifactStore`
 * with the LiveTestGate so a run's artifact is exactly the artifact the gate verifies.
 */
export interface LiveTestRunnerWiring {
  artifactStore: import('../core/LiveTestArtifactStore.js').LiveTestArtifactStore;
  runnerFingerprint: string;
  /** Build a LiveTestRunner whose harness wraps the request-built driver (seat-move-first orchestration). */
  makeRunner: (
    driver: import('../core/LiveTestHarness.js').ChannelDriver,
  ) => import('../core/LiveTestRunner.js').LiveTestRunner;
  /** Build the harness directly (for running the richer §7.5 matrix after the seat-move gate). */
  makeHarness: (
    driver: import('../core/LiveTestHarness.js').ChannelDriver,
  ) => import('../core/LiveTestHarness.js').LiveTestHarness;
  /**
   * Optional injection seam: when present, the route uses THIS to build the request's
   * ChannelDriver instead of constructing the real Telegram/Slack senders from config.
   * Production leaves it undefined (the route builds the real, fail-closed driver);
   * tests provide a fake driver so a wired run can be exercised with no live network.
   */
  driverForRequest?: () => import('../core/LiveTestHarness.js').ChannelDriver;
  /**
   * Optional injection seam for the seat-move action. Production leaves it undefined
   * (the route POSTs the local /pool/transfer and reads the honest seatMoved signal);
   * tests inject a deterministic transfer so the capstone can be exercised end-to-end
   * without a live multi-machine pool.
   */
  transferForRequest?: (topicId: string, toMachine: string) => Promise<{ seatMoved: boolean; detail?: string }>;
}

export class AgentServer {
  /** stop() force-closes lingering keep-alive connections after this long; tests bound stop() by it. */
  static readonly STOP_FORCE_CLOSE_MS = 5_000;
  private readonly graphSourceInventory=new GraphSourceInventoryBinding<import('./ConversationGraphReplicationRuntime.js').ConversationGraphReplicationRuntime,import('./ConversationGraphSourceInventoryRuntime.js').ConversationGraphSourceInventoryRuntime>();
  private app: Express;
  /** Project apps part 2: the known-address inputs for the frame/wrapper origin (project-apps-sandbox §3.6). */
  private projectAppOriginDeps: ProjectAppOriginDeps = { knownHttpsHosts: () => [] };
  private server: Server | null = null;
  private routeStartRecord: RouteStartRecord | null = null;
  private performanceExpiry?: NodeJS.Timeout;
  private appWaits: AppWaitRecord | null = null;
  private wsManager: WebSocketManager | null = null;
  private config: InstarConfig;
  /** Mobile pairing links (docs/specs/mobile-pairing-link.md). */
  private teamPullTimer: ReturnType<typeof setInterval> | null = null;
  /** The owner's one tap that turns a team setting on for every machine (team-switches-agent-wide). */
  teamSwitchApplier: TeamSwitchApplier | null = null;
  /** Each dialable peer, as the switch applier reaches it; set when the team exchange starts. */
  private teamSwitchPeers: () => SwitchPeer[] = () => [];
  private teamConversationChange: (<T>(ref: string, change: () => Promise<T> | T) => Promise<T>) | null = null;
  mobilePairing: MobilePairingService | null = null;
  /** The stand-in owner chat for a throwaway agent with no owner (docs/specs/throwaway-owner-chat.md); null on every other agent. */
  throwawayOwnerChat: ThrowawayOwnerChat | null = null;
  /** "Make this group a project" phone confirm, filled by the conversation graph surface once it opens (conversation-groups-phone §3). */
  readonly groupProjectConfirm: import('./ConversationGroupProjectDrafts.js').GroupProjectConfirmHolder = { confirm: null };
  /** Native app conversations (docs/specs/mobile-native-conversations.md); null when off at boot. */
  private historyAcquisitionWorker: HistoryAcquisitionWorker | null = null;
  appConversations: AppConversationService | null = null;
  private conversationListPins: ConversationListPinStore | null = null;
  /** native-conversation-base §3c: Telegram files resolved on the serving machine. */
  platformMedia: PlatformMediaForSession | null = null;
  /** Unread counts and read markers (docs/specs/mobile-unread-messages.md); null when native chat or unread is off. */
  conversationUnread: ConversationUnreadService | null = null;
  /** Meaning search over conversations (conversation-search §4): the index and its background feeder, when the model is here. */
  conversationEmbeddings: { index: ConversationEmbeddingIndex; feeder: ConversationEmbeddingFeeder } | null = null;
  private attribution: AttributionRuntime | null = null;
  /** For machine care: the owner's messages behind a standing yes, and the app's own conversations. */
  getAttribution(): AttributionRuntime | null { return this.attribution; }
  /** Opens the owner's own saved sign-ins on their message (ownerRelease.ts). */
  readonly ownerRelease: OwnerRelease;
  getAppConversationStore() { return this.appConversations?.store ?? null; }
  private readonly dashboardOperatorSessions: DashboardOperatorSessionStore;
  /** SEC-002b: the scoped dashboard session (dst_) token store — the browser's primary bearer in
   *  place of the master token. Ships DARK (opt-in) until the full live dashboard proof passes.
   *  Initialized in the constructor (needs this.config). */
  private dashboardSessionStore!: DashboardSessionStore;
  /** SEC-002b: the short-lived fresh-PIN STEP-UP proof store for credential operations (distinct
   *  from the unlock-time operator session; minted only by POST /dashboard/session/step-up). */
  private readonly dashboardStepUpSessions = new DashboardOperatorSessionStore({ ttlMs: 5 * 60_000 });
  private readonly desktopDelegatedSessions = new DesktopDelegatedSessionStore();
  /** Desktop-only sessions the owner's phone mints with Face ID (docs/specs/mobile-owner-presence-pin.md §2.1). */
  private readonly phoneDesktopSessions = new PhoneDesktopSessionStore();
  /** What a console sign-in from the owner's phone proves for everyday work cards, and only there. The phone is checked at every use. */
  private readonly everydayCardProofs: PhoneDesktopSessionStore;
  /** SEC-018: owner-approved sensitive actions (docs/specs/owner-approved-sensitive-action.md).
   *  One shared instance each — the phone's approval routes write, the MCP handler reads. Provided
   *  by server.ts (the same instances it hands the MCP http service) so both sides share state;
   *  falls back to fresh instances for callers/tests that don't supply them. */
  private readonly ownerApprovedActionStore: OwnerApprovedActionStore;
  private readonly ownerApprovedActionPending: PendingApprovalRegistry;
  /** Who presented the agent token, hourly and bounded (authCallerRecord.ts). Machine-local. */
  readonly authCallerRecord: AuthCallerRecord;
  private desktopAssertionReplay: DesktopAssertionReplayStore | null = null;
  private dashboardPinVersion: string | null = null;

  /** The conversations this person muted; none while the choice is switched off. */
  private mutedRefsOf(readerKey: string): string[] {
    return isConversationListPinsEnabled(this.config) ? this.conversationListPins?.mutedFor(readerKey) ?? [] : [];
  }

  private usesDurableGraphOwnerPolicy(): boolean {
    return this.config.multiMachine?.conversationGraph?.readEnabled===true
      || fs.existsSync(path.join(this.config.stateDir,'conversation-graph','owner-intent-policy.json'))
      || fs.existsSync(path.join(this.config.stateDir,'conversation-graph-owner-policy-head.json'));
  }

  private syncDashboardPinVersion(): boolean {
    let version=createHash('sha256').update(this.config.dashboardPin??'').digest('hex'),available=true;
    if(this.usesDurableGraphOwnerPolicy()){
      try{
        const policy=readConversationGraphOwnerPolicy({stateDir:this.config.stateDir,forceFileKey:this.config.secrets?.forceFileKey});
        this.config.dashboardPin=policy?.pin??readConversationGraphOwnerCredential({stateDir:this.config.stateDir,forceFileKey:this.config.secrets?.forceFileKey})??undefined;
        this.config.dashboardPinGeneration=policy?.generation;
        version=policy?createHash('sha256').update(JSON.stringify(policy)).digest('hex'):'graph-owner-policy-uninitialized';
        available=policy!==null;
      }catch{
        this.dashboardOperatorSessions?.clear();
        this.everydayCardProofs?.clear();
        this.dashboardPinVersion = null;
        return false;
      }
    }
    if (this.dashboardPinVersion !== version && fs.existsSync(path.join(this.config.stateDir, 'conversation-graph', 'owner-intent-policy.json'))) {
      try {
        new ConversationGraphOwnerGrantStore({stateDir:this.config.stateDir,
          agentId:this.config.multiMachine?.conversationGraph?.agentId??this.config.projectName,
          secrets:new SecretStore({stateDir:this.config.stateDir,forceFileKey:this.config.secrets?.forceFileKey}),
          dashboardPolicy:()=>readConversationGraphOwnerPolicy({stateDir:this.config.stateDir,forceFileKey:this.config.secrets?.forceFileKey})}).observePolicy();
      } catch {
        DegradationReporter.getInstance().report({feature:'Conversations.owner-policy',primary:'Advance durable owner policy generation',
          fallback:'Leave queued promotion unavailable until policy is verified',reason:'owner-policy-generation-unavailable',
          impact:'A queued edit may still require authorization recovery',internalOnly:true});
      }
    }
    if (this.dashboardPinVersion !== null && this.dashboardPinVersion !== version) {
      this.dashboardOperatorSessions?.clear();
      // A new PIN ends every "a human is here" proof, the phone's desktop sessions included.
      this.phoneDesktopSessions.clear();
      this.everydayCardProofs?.clear();
      // SEC-044: a new PIN must also end every live scoped dashboard session (dst_). `revokeAll`
      // fires each family's onFamilyInvalidated listeners (closing open WS/SSE streams) and clears
      // the token/family/tombstone maps — a stolen dst_ does not survive a PIN rotation.
      this.dashboardSessionStore.revokeAll();
    }
    this.dashboardPinVersion = version;
    return available;
  }

  /** The setting that gives a browser a session of its own after the PIN, instead of the shared credential. */
  private dashboardSessionsOn(): boolean {
    return (this.config as { security?: { dashboardScopedToken?: { enabled?: boolean } } }).security?.dashboardScopedToken?.enabled === true;
  }

  /** A session of a linked computer counts with that setting off too: the owner approved exactly that computer. */
  private knowsDashboardSession(token: string | undefined): token is string {
    return typeof token === 'string' && token.startsWith('dst_') && (this.dashboardSessionsOn() || this.dashboardSessionStore.boundToComputer(token));
  }

  /** The ONE answer to "may this dashboard session be used": every route, stream and socket asks here. */
  private acceptsDashboardSession(token: string | undefined): token is string {
    return this.knowsDashboardSession(token) && this.dashboardSessionStore.verify(token);
  }

  /**
   * A keyed mark of the PIN in force, for approvals that end with it; null = it cannot be read now. It holds
   * the generation every PIN change publishes, so an old PIN that is set again never brings an approval back.
   */
  private dashboardPinMark(): string | null {
    return this.syncDashboardPinVersion() ? this.currentDashboardPinMark() : null;
  }

  private currentDashboardPinMark(): string | null {
    if (this.dashboardPinVersion === 'graph-owner-policy-uninitialized' || !this.config.dashboardPin || !this.config.authToken || typeof this.config.authToken !== 'string' || !this.dashboardPinVersion) return null;
    let generation: string;
    try { generation = readDashboardPinGenerationHead(this.config.stateDir) ?? 'first'; } catch { return null; } // @silent-fallback-ok — unreadable refuses this use; nothing ends
    return createHmac('sha256', this.config.authToken).update(`dashboard-pin\n${this.dashboardPinVersion}\n${generation}`).digest('base64url');
  }

  private verifyDashboardOperatorSession(token: string | undefined): boolean {
    return this.syncDashboardPinVersion()&&this.dashboardOperatorSessions.verify(token);
  }

  /** The work board's check for a console sign-in from the owner's phone: still that sign-in, still an approving owner phone. */
  private verifyEverydayCardProof(token: string, bearer: string): boolean {
    const svc = this.mobilePairing;
    if (!svc || !isConsoleTicketEnabled(this.config) || !this.syncDashboardPinVersion()) return false;
    return this.everydayCardProofs.verify(token, (deviceId) => mayApprove(svc, deviceId), bearer) !== null;
  }

  /**
   * The desktop routes' check, and ONLY theirs (mobile-owner-presence-pin §2.1): a dashboard operator
   * session, or a live phone desktop session whose phone is still an active owner phone right now.
   */
  private verifyDesktopOperatorSession(token: string | undefined): boolean {
    if (this.verifyDashboardOperatorSession(token)) return true;
    const svc = this.mobilePairing;
    // Turning the switch off ends phone sessions at once, not after their 15 minutes.
    if (!svc || !isOwnerPresenceEnabled(this.config)) return false;
    return this.phoneDesktopSessions.verify(token, (deviceId) => activeOwnerPhone(svc, deviceId)) !== null;
  }
  /** multi-transport-mesh-comms (Layer 0.5) — see the bind site in start(). */
  private meshBindActive: boolean;
  private startTime: Date;
  private sessionManager: SessionManager;
  private state: StateManager;
  private hookEventReceiver?: import('../monitoring/HookEventReceiver.js').HookEventReceiver;
  /** Native hook events ingest (docs/specs/native-hook-events.md D1). Always
   *  constructed: the route exists regardless of the flag (a settings file
   *  carrying native entries must never see hook errors), and costs nothing
   *  when no native hook posts to it. */
  readonly nativeHookIngest: NativeHookEventIngest;
  private streamTicketStore?: import('./StreamTicketStore.js').StreamTicketStore;
  private poolStreamAllowRemoteInput = false;
  private poolStreamConnector?: import('./WebSocketManager.js').PoolStreamConnector;
  private desktopStreamManager: DesktopStreamManager | null = null;
  private directDesktopAccess: DirectDesktopAccess | null = null;
  private desktopLockedController: DesktopLockedController | null = null;
  /** Attention list for an agent with no Telegram adapter (security items only today). */
  private localAttention: LocalAttentionItems | null = null;

  /**
   * The locked-screen security item ("a Mac may still be unlocked", "turned off").
   * With Telegram it is an attention topic; without, it is stored on the local
   * attention list and pushed to paired phones. Returns true only when the owner
   * can now see it, so the controller retries otherwise.
   */
  /**
   * The second-person notice (team-roles-and-access §3.10): at boot, hourly, and on a new sender,
   * on the lease holder only. At most one pass a minute, however many senders arrive.
   */
  /** Rows arrived from a peer: end what they changed here, and re-check this machine's phones. */
  private async afterTeamRows(touched: string[]): Promise<void> {
    for (const ref of touched) {
      try {
        await this.teamConversationChange?.(ref, () => undefined);
        this.mobilePairing?.teamLog()?.releaseAccess(ref);
      } catch (err) {
        // @silent-fallback-ok — reported; the spawn check reads the same confined list either way.
        this.mobilePairing?.reportTeamFault('TeamAccess.endSession', err);
      }
    }
    this.mobilePairing?.reconcileTeamPhones();
  }

  /**
   * Turn one team setting on here, from the owner's tap on any machine of this agent. Only ever on.
   * Restarts this machine (a supervised, planned restart) when what is running is not yet on.
   */
  private async applyTeamSwitchHere(setting: TeamSwitchSetting, options: {
    config: InstarConfig;
    liveConfig?: { set(path: string, value: unknown): void; get?<T>(path: string, def: T): T };
    sessionManager: { memoryPrivacyStatus?(): { enabled?: boolean } | null | undefined };
  }, by: string): Promise<LocalApply> {
    const live = options.liveConfig;
    if (!live?.get) throw new Error('team-switch-no-live-config');
    let changed = false;
    const ensure = (dotPath: string, on: boolean): void => {
      if (on) return;
      live.set(dotPath, true);
      changed = true;
    };
    let running: boolean;
    if (setting === 'memory-privacy') {
      ensure('memoryPrivacy.enabled', live.get<unknown>('memoryPrivacy.enabled', undefined) === true);
      running = options.sessionManager.memoryPrivacyStatus?.()?.enabled === true;
    } else {
      // App conversations need phone pairing on too; both are read as the gate reads them.
      ensure('mobilePairing.enabled', resolveDevAgentGate(live.get<boolean | undefined>('mobilePairing.enabled', undefined), options.config));
      ensure('mobilePairing.native.enabled', resolveDevAgentGate(live.get<boolean | undefined>('mobilePairing.native.enabled', undefined), options.config));
      running = isMobileNativeEnabled(options.config);
      if (setting === 'files') {
        // Files in app conversations ride on app conversations; the media gate is read at boot.
        ensure('mobilePairing.native.media.enabled', resolveDevAgentGate(live.get<boolean | undefined>('mobilePairing.native.media.enabled', undefined), options.config));
        running = isMobileMediaEnabled(options.config);
      }
    }
    console.log(`[team-access] ${setting} turned on for the whole agent (asked by ${by}); ${changed ? 'set here' : 'already set here'}`);
    if (running && !changed) return { changed: false, restarting: false };
    if (!(await this.requestSupervisedRestart(`${setting} turned on for the whole agent`, `team-switch-${setting}`))) throw new Error('team-switch-restart-unavailable');
    return { changed, restarting: true };
  }

  /**
   * One signed POST to a pool peer through poolPeerFetch, retried once on a verified signed
   * sequence refusal (anti-replay-sender-retry §2.5 rows 8 and 9). The peer key comes from the
   * identity manager's registry; without it a refusal is not retried and the caller's existing
   * failure path runs.
   */
  private async signedPoolPeerCall(
    options: { recordRopeResult?: import('./poolPeerFetch.js').RopeResultRecorder; coordinator?: { managers?: { identityManager?: { loadSigningKey(): string; getSigningPublicKeyPem?(machineId: string): string | null } } } | null },
    self: string,
    peer: { machineId: string; url: string; kind: PeerEndpointKind },
    route: string,
    body: unknown,
  ): Promise<globalThis.Response> {
    const idm = options.coordinator!.managers!.identityManager!;
    const { response } = await signedMachineFetch({
      url: `${peer.url.replace(/\/$/, '')}${route}`,
      selfMachineId: self, signingKeyPem: idm.loadSigningKey(),
      expectedPeer: { machineId: peer.machineId, publicKeyPem: peerKeyOrEmpty(() => idm.getSigningPublicKeyPem?.(peer.machineId)) },
      build: () => ({ body }),
      attemptTimeoutMs: 15_000,
      fetchImpl: (_url, init) => poolPeerFetch(options.recordRopeResult, peer, route, init),
    });
    return response;
  }

  /**
   * Instar Documents sync (instar-document-viewer §5.1): pull pages of rows and blobs from every peer
   * every PULL_INTERVAL_MS. Independent of team access, so owner-only documents replicate too.
   */
  private startDocumentPuller(options: Parameters<AgentServer['startTeamPuller']>[0]): void {
    if (this.documentPuller) return;
    const self = options.coordinator?.identity?.machineId;
    if (!self || !options.resolvePeerUrls) return;
    const call = (peer: { machineId: string; url: string; kind: PeerEndpointKind }, route: string, body: unknown): Promise<globalThis.Response> =>
      this.signedPoolPeerCall(options, self, peer, route, body);
    this.documentPuller = new DocumentPuller(
      () => (isDocumentsEnabled(options.config) ? this.openDocuments(options.config.stateDir)?.store ?? null : null),
      () => (options.resolvePeerUrls?.() ?? []).map((peer) => ({
        machineId: peer.machineId,
        fetchPage: async (have: Record<string, number>) => {
          const r = await call(peer, '/api/documents/rows', { have });
          if (!r.ok) throw new Error(`documents-rows-${r.status}`);
          return await r.json();
        },
      })),
    );
    if (!(options.mobileRoutes?.start ?? !process.env.VITEST)) return;
    this.documentPullTimer = setInterval(timedTick('AgentServer:documentPullTimer', () => { void this.documentPuller?.tick(); }), PULL_INTERVAL_MS);
    this.documentPullTimer.unref();
  }

  /** The regular exchange of access rows. Silent with no peers, so a one-machine agent sees nothing. */
  private startTeamPuller(options: {
    config: InstarConfig;
    coordinator?: { enabled?: boolean; leaseObservedAt?(machineId: string): number | null; setLeaseHold?(hold: () => boolean): void; identity?: { machineId: string } | null; managers?: { identityManager?: { loadSigningKey(): string; getSigningPublicKeyPem?(machineId: string): string | null } } } | null;
    resolvePeerUrls?: () => Array<{ machineId: string; url: string; kind: PeerEndpointKind }>;
    recordRopeResult?: import('./poolPeerFetch.js').RopeResultRecorder;
    sleepWakeDetector?: import('../core/SleepWakeDetector.js').SleepWakeDetector;
    sessionManager: { applyConversationChange?<T>(ref: string, change: () => Promise<T> | T): Promise<T> };
    mobileRoutes?: { start?: boolean };
  }): void {
    const svc = this.mobilePairing;
    const self = options.coordinator?.identity?.machineId;
    if (!svc || svc.teamPuller || !self || !options.resolvePeerUrls) return;
    fs.mkdirSync(path.join(options.config.stateDir, TEAM_ACCESS_DIR), { recursive: true, mode: 0o700 });
    this.teamConversationChange = (ref, change) => options.sessionManager.applyConversationChange!(ref, change);
    const call = (peer: { machineId: string; url: string; kind: PeerEndpointKind }, route: string, body: unknown): Promise<globalThis.Response> =>
      this.signedPoolPeerCall(options, self, peer, route, body);
    this.teamSwitchPeers = () => (options.resolvePeerUrls?.() ?? []).map((peer) => ({
      machineId: peer.machineId,
      turnOn: async (setting: TeamSwitchSetting, requestedBy?: string | null): Promise<LocalApply> => {
        const r = await call(peer, '/api/team-access/switch-on', { setting, ...(requestedBy ? { requestedBy } : {}) });
        if (r.status === 404) throw new PeerLacksSwitchRoute(peer.machineId);
        if (r.status === 400) throw new PeerRefusedSwitch(peer.machineId);
        if (r.status === 500) throw new PeerSwitchFailed(`${peer.machineId} could not apply it`);
        if (!r.ok) throw new Error(`team-switch-on-${r.status}`);
        const body = await r.json() as { changed?: unknown; restarting?: unknown };
        return { changed: body.changed === true, restarting: body.restarting === true };
      },
    }));
    svc.teamPuller = new TeamAccessPuller({
      log: () => svc.teamLog(),
      peers: () => (options.resolvePeerUrls?.() ?? []).map((peer) => ({
        machineId: peer.machineId,
        fetchRows: async (have, heads) => {
          const r = await call(peer, '/api/team-access/rows', { have, heads });
          if (r.status === 404) throw new PeerHasNoLog(peer.machineId);
          if (!r.ok) throw new Error(`team-access-rows-${r.status}`);
          return await r.json() as PeerRows;
        },
        pushRows: async (rows) => { await call(peer, '/api/team-access/push', { rows }); },
      })),
      leaseEvidenceAt: (id) => options.coordinator?.leaseObservedAt?.(id) ?? null,
      afterIngest: (touched) => this.afterTeamRows(touched),
      strictStaleness: () => options.config.mobilePairing?.team?.strictStaleness === true,
      standingFile: path.join(options.config.stateDir, TEAM_ACCESS_DIR, 'peers.json'),
      reportError: (err) => svc.reportTeamFault('TeamAccess.pull', err),
    });
    options.sleepWakeDetector?.on('wake', () => svc.teamPuller?.noteWake());
    // With a team on, native off is below the floor, and a machine behind a reachable peer waits to catch up.
    options.coordinator?.setLeaseHold?.(() => (svc.teamOn() || (svc.teamLog()?.mayHaveTeam() ?? false)) && (!isMobileNativeEnabled(options.config) || (svc.teamPuller?.behind() ?? false)));
    if (!(options.mobileRoutes?.start ?? !process.env.VITEST)) return;
    void svc.teamPuller.tick();
    // Requests a machine missed (asleep, no address, an older build) are tried again on the same tick.
    this.teamPullTimer = setInterval(timedTick('AgentServer:teamPullTimer', () => { void svc.teamPuller?.tick(); void this.teamSwitchApplier?.retryPending(); }), PULL_INTERVAL_MS);
    this.teamPullTimer.unref();
  }

  private startReachNotices(options: { config: InstarConfig; reachablePeople?: import('../users/ReachablePeople.js').ReachablePeople; coordinator?: MultiMachineCoordinator; resolvePeerUrls?: () => Array<{ machineId: string; url: string; kind: import('./peerUrlGuard.js').PeerEndpointKind }>; meshSelfId?: string | null }): void {
    const people = options.reachablePeople;
    if (!people) return;
    const earlierBackup = new EarlierBackupCheck({
      stateDir: options.config.stateDir,
      branch: (options.config as { git?: { branch?: string } }).git?.branch,
      visibility: (repo) => repoVisibility(repo),
      raise: (n) => this.raiseReachNotice(n),
    });
    let last = 0;
    const pass = (): void => {
      const now = Date.now();
      if (now - last < 60_000) return;
      last = now;
      void import('./teamPeople.js').then(async ({ runReachNotices, peerHolds }) => {
        let holds: Array<Record<string, unknown>> | undefined;
        const deps = {
          people, selfMachineId: options.meshSelfId ?? options.coordinator?.identity?.machineId ?? null,
          authToken: () => options.config.authToken, peers: () => options.resolvePeerUrls?.() ?? [],
          peerUrlAllowlist: () => (options.config.multiMachine as { peerUrlAllowlist?: string[] } | undefined)?.peerUrlAllowlist,
          holdsLease: () => (options.coordinator?.enabled ? options.coordinator.holdsLease() : true),
          raise: (n: { conditionKey: string; title: string; text: string }) => this.raiseReachNotice(n),
          onHolds: (h: Array<Record<string, unknown>>) => { holds = h; },
        };
        await runReachNotices(deps);
        await earlierBackup.pass(deps.holdsLease, async () => holds ?? peerHolds(deps));
      });
    };
    people.onNewSender = pass;
    const boot = setTimeout(timedTick('AgentServer:reachNoticePass(first)', pass), 3 * 60_000); boot.unref();
    const hourly = setInterval(timedTick('AgentServer:reachNoticePass', pass), 60 * 60_000); hourly.unref();
  }

  /** With Telegram, an attention item keyed by condition; without, the local list and a push. */
  private async raiseReachNotice(n: { conditionKey: string; title: string; text: string; once?: boolean; urgent?: boolean }): Promise<boolean> {
    const id = `agent:${n.conditionKey}`;
    const priority = n.urgent ? 'URGENT' : 'NORMAL';
    // Told once for good: an item that is there was stored before its mark was. It is not raised again, only its post is made sure of.
    const there = n.once === true && (this.telegramAdapter ? this.telegramAdapter.getAttentionItem(id) : this.localAttention?.get(id)) !== undefined;
    if (!this.telegramAdapter) {
      const stored = there || (this.localAttention?.raise({ id, title: n.title, summary: n.text, description: n.text, priority, category: 'privacy', source: 'agent', sourceContext: 'team-people' }) ?? false);
      if (stored) {
        try {
          this.mobilePairing?.push?.onHubPost({ kind: 'item', itemId: id, dedupeKey: `local-attention:${id}${n.once ? '' : `:${Date.now()}`}`, priority });
        } catch { /* @silent-fallback-ok — the item is stored; the push is best-effort and reports its own degradation */ }
      }
      return stored;
    }
    try {
      if (!there) await this.telegramAdapter.createAttentionItem({ id, conditionKey: n.conditionKey, title: n.title, summary: n.text, description: n.text, priority, category: 'privacy', sourceContext: 'team-people', ...(n.once ? { needsUser: true } : {}) });
      return n.once !== true || await this.telegramAdapter.ensureAttentionPosted(id);
    } catch (err) {
      console.warn(`[team-people] notice not raised, the next pass retries: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }

  private async raiseLockedSecurityItem(item: { key: string; title: string; body: string }): Promise<boolean> {
    if (!this.telegramAdapter) {
      // No Telegram: the item goes to the local attention list (GET /attention, the app)
      // and buzzes paired phones. True only once the row is on disk, so a failed write
      // is retried by the next sweep instead of being marked reported.
      const id = `agent:${item.key}`;
      const stored = this.localAttention?.raise({ id, title: item.title, summary: item.body,
        description: item.body, priority: 'HIGH', category: 'security', source: 'agent',
        sourceContext: 'desktop-locked' }) ?? false;
      if (!stored) {
        console.warn('[instar] locked-screen security item could not be stored; the next sweep tries again');
        DegradationReporter.getInstance().report({ feature: 'DesktopLocked.securityItem',
          primary: 'Locked-screen security item on the local attention list', fallback: 'Retried by the next locked-screen sweep',
          reason: 'local attention list write failed', impact: 'The owner is not yet told about a locked-screen security event.' });
        return false;
      }
      try {
        this.mobilePairing?.push?.onHubPost({ kind: 'item', itemId: id, dedupeKey: `local-attention:${id}:${Date.now()}`, priority: 'HIGH' });
      } catch { /* @silent-fallback-ok — the item is stored; the push is best-effort and reports its own degradation */ }
      return true;
    }
    try {
      await this.telegramAdapter.createAttentionItem({ id: `agent:${item.key}`, conditionKey: item.key,
        title: item.title, summary: item.body, description: item.body, priority: 'HIGH', source: 'agent',
        category: 'security', sourceContext: 'desktop-locked' } as never);
      return true;
    } catch (error) {
      console.warn('[instar] locked-screen security item could not be raised; the next sweep tries again');
      DegradationReporter.getInstance().report({ feature: 'DesktopLocked.securityItem',
        primary: 'Locked-screen security item on the attention surface', fallback: 'Retried by the next locked-screen sweep',
        reason: `attention item failed: ${error instanceof Error ? error.message : String(error)}`,
        impact: 'The owner is not yet told about a locked-screen security event.' });
      return false;
    }
  }

  /**
   * The owner's security notice for a new browser device (dashboard-conversations-browser-device
   * §4.2 step 10), built like raiseLockedSecurityItem: a Telegram attention item when Telegram is
   * configured, else the local attention list plus one push to owner phones. `localOnly` forces the
   * local item and its push (the one-time fallback after 24 failed Telegram attempts). Raised at
   * once: this is a security event for the owner, not an internal fault (Self-Heal Before Notify
   * does not apply). True once raised; the caller retries otherwise and never drops it.
   */
  private async raiseBrowserNotice(item: { key: string; title: string; body: string }, opts: { localOnly: boolean }): Promise<boolean> {
    const id = `agent:${item.key}`;
    if (!this.telegramAdapter || opts.localOnly) {
      const stored = this.localAttention?.raise({ id, title: item.title, summary: item.body,
        description: item.body, priority: 'HIGH', category: 'security', source: 'agent',
        sourceContext: 'browser-device' }) ?? false;
      if (!stored) return false;
      try {
        this.mobilePairing?.push?.onHubPost({ kind: 'item', itemId: id, dedupeKey: `local-attention:${id}:${Date.now()}`, priority: 'HIGH' });
      } catch { /* @silent-fallback-ok — the item is stored; the push is best-effort and reports its own degradation */ }
      return true;
    }
    try {
      await this.telegramAdapter.createAttentionItem({ id, conditionKey: item.key,
        title: item.title, summary: item.body, description: item.body, priority: 'HIGH', source: 'agent',
        category: 'security', sourceContext: 'browser-device' } as never);
      return true;
    } catch (error) {
      // @silent-fallback-ok — not dropped: the caller (BrowserDeviceController.runEffects) retries with backoff and reports through DegradationReporter after 24 attempts
      console.warn(`[instar] browser-device security notice could not be raised (${error instanceof Error ? error.message : String(error)}); it is retried`);
      return false;
    }
  }

  private desktopLockedOsMajor: number | undefined;
  /** Removes the tunnel lifecycle listener that refreshes open desktop viewers. */
  private desktopTunnelListenerOff: (() => void) | null = null;
  private desktopHelperNotice: DesktopHelperPermissionNotice | null = null;
  private macDesktopHost: MacDesktopHost | null = null;
  private desktopMeshBroker: DesktopMeshBroker | null = null;
  private desktopSetupTarget: DesktopSetupTarget | null = null;
  private poolLink?: import('./routes.js').RouteContext['poolLink'];
  private poolPollCache?: import('./PoolPollCache.js').PoolPollCache | null;
  private meshSelfId?: string;
  /** sibling-machine-reach: stops the holdings cache's refresh timers on shutdown. */
  private siblingHoldingsStop: (() => void) | null = null;
  /** The pool registry, for the document-decisions peer gate (document-decisions §6). */
  private docPoolRegistry: import('../core/MachinePoolRegistry.js').MachinePoolRegistry | null = null;
  /** work-front-doors §3.1: brings Chief of Staff tree placements into the conversation graph (import tier). Null without a Chief of Staff or a graph. */
  readonly conversationGraphCosTreeImport: import('./ConversationGraphCosTreeImporter.js').ConversationGraphCosTreeImporter | null = null;
  private deliverA2aToMachine?: (input: {
    machineId: string;
    targetAgent: string;
    text: string;
    topicId: number;
    senderAgent: string;
    senderBotId: string;
  }) => Promise<{ ok: boolean; agentMessage?: boolean; reason?: string }>;
  private routeContext: {
    commitmentReplicaStore?: import('./routes.js').RouteContext['commitmentReplicaStore'];
    orderRuntime?: { ticker: { close(): Promise<void> } } | null;
    jobCoverageStop?: (() => void) | null;
    telegramOrigin?: import('../messaging/telegram-origin/TelegramOriginRuntime.js').TelegramOriginRuntime | null;
    wsManager: import('./WebSocketManager.js').WebSocketManager | null;
    directDesktopAccess?: DirectDesktopAccess | null;
    workQueue?: WorkQueueRegistry | null;
    pendingRelayLookup?: (deliveryId: string) => boolean;
    subscriptionLoginLedger?: import('../core/SubscriptionLoginLedger.js').SubscriptionLoginLedger | null;
    subscriptionRelogin?: import('./routes.js').RouteContext['subscriptionRelogin'];
    autonomousLivenessReconciler?:
      | import('../monitoring/AutonomousLivenessReconciler.js').AutonomousLivenessReconciler
      | null;
    /** D3: late-bound reconciler (built at the queue's first successful acquire). Wins over the value above. */
    getAutonomousLivenessReconciler?: () =>
      | import('../monitoring/AutonomousLivenessReconciler.js').AutonomousLivenessReconciler
      | null;
    autonomousThroughputFloor?: import('../monitoring/AutonomousThroughputFloor.js').AutonomousThroughputFloor | null;
    /** Chief of Staff (docs/specs/chief-of-staff-topic.md §5): the check-in loop + action protocol, null where the dev-gated feature is off. */
    chiefOfStaffLoop?: import('../core/ChiefOfStaffLoop.js').ChiefOfStaffLoop | null;
    chiefOfStaffProtocol?: import('../core/ChiefOfStaffActionProtocol.js').ChiefOfStaffActionProtocol | null;
    /** Project apps (docs/specs/project-apps.md): late-bound runtime, null where the feature is off. */
    projectAppsRuntime?: () => import('./ProjectAppsRuntime.js').ProjectAppsRuntime | null;
    /** Project apps part 2 serving (docs/specs/project-apps-sandbox.md §3.6-3.7): late-bound, null until storage provides a source. */
    projectAppSandbox?: () => import('./ProjectAppSandbox.js').ProjectAppSandbox | null;
    /** Project apps part 2 storage + approvals (docs/specs/project-apps-sandbox.md §3.2-3.4): late-bound, null where custom apps are off. */
    projectAppCustom?: () => import('./ProjectAppCustomSource.js').ProjectAppCustomSource | null;
    windowLifecycleTick?: (() => void) | null;
    passkeyHealthDigestTick?: (() => Promise<unknown>) | null;
    identityStore?: import('../core/IdentityStore.js').IdentityStore | null;
    identityReannounce?: import('../core/IdentityReannounce.js').IdentityReannounceService | null;
    identityRecoveryPrivateKeyAvailable?: (machineId: string) => boolean;
    identityRecoveryEstablish?: import('./routes.js').RouteContext['identityRecoveryEstablish'];
    identityRecoveryRotate?: import('./routes.js').RouteContext['identityRecoveryRotate'];
    identityRotationAcknowledge?: import('./routes.js').RouteContext['identityRotationAcknowledge'];
    identityChangesPoolReader?: () => Promise<unknown[]>;
    identityReannounceClaimantStatus?: () => unknown;
    observedEndpointTracker?: import('../core/ObservedEndpointTracker.js').ObservedEndpointTracker | null;
  } | null = null;
  private machineRouteContext: MachineRouteContext | null = null;
  private deliverySentinel: DeliveryFailureSentinel | null = null;
  private deliveryStore: PendingRelayStore | null = null;
  private subscriptionLoginLedger: import('../core/SubscriptionLoginLedger.js').SubscriptionLoginLedger | null = null;
  private toneGate: import('../core/MessagingToneGate.js').MessagingToneGate | null = null;
  private threadlineMcpHttp: import('../threadline/ThreadlineMcpHttpService.js').ThreadlineMcpHttpService | null = null;
  private tokenLedger: TokenLedger | null = null;
  /** SEC-164 part 1d: the session-record and log sweeper (machine-local). */
  private credentialSweeper: CredentialSweepRunner | null = null;
  /** The token ledger (read-only), for in-process consumers built after the server (the context budget's shadow runner). */
  getTokenLedger(): TokenLedger | null { return this.tokenLedger; }
  /** SEC-164 part 1d: the credential sweeper, for the lifecycle test and the status route. */
  getCredentialSweeper(): CredentialSweepRunner | null { return this.credentialSweeper; }
  private usageLedger: UsageLedger | null = null;
  private usageLedgerTimer: ReturnType<typeof setInterval> | null = null;
  private identityCheckLog: IdentityCheckLog | null = null;
  private usagePuller: import('../monitoring/UsagePoolPuller.js').UsagePoolPuller | null = null;
  private usageRouteDeps: import('./usageRoutes.js').UsageRouteDeps | null = null;
  private featureMetricsLedger: FeatureMetricsLedger | null = null;
  private undatedActionResurfacer: UndatedActionResurfacer | null = null;
  private blockerLifecycleService: BlockerLifecycleService | null = null;
  /** Benchmark-Divergence Detector analyzer (benchmark-divergence-detector FD8) — null when the ledger failed. */
  private benchmarkDivergenceAnalyzer: BenchmarkDivergenceAnalyzer | null = null;
  private routingPriceAuthority: RoutingPriceAuthority | null = null;
  /**
   * The money-layer operator enable surface. Constructed UNCONDITIONALLY — its
   * routes are the pre-gate door to turning the money layer on
   * (docs/specs/money-layer-operator-enable-surface.md).
   */
  private moneyLayerEnableSurface: MoneyLayerEnableSurface | null = null;
  /** gemini-payg-metered-lane: the lane's server pieces (built on every machine; dark until go-live). */
  private geminiPaygLane: GeminiPaygLane | null = null;
  /** gemini-payg §6: the lane runtime the mesh handlers and secret sync read. */
  meteredLaneRuntime: MeteredLaneRuntime | null = null;
  /** gemini-payg §8: the go-live, release gate and reduce-only routes (built on every machine). */
  geminiPaygGoLive: GeminiPaygGoLive | null = null;
  private geminiPaygTimer: ReturnType<typeof setInterval> | null = null;
  private moneyLayerAudit: MoneyLayerAuditLog | null = null;
  /** Read EARLY — the operator flag is half of MLE-1 and decides whether the money layer constructs at all. */
  private moneyLayerEnableStore: MoneyLayerEnableStore | null = null;
  /** Set when money-layer construction was ATTEMPTED and FAILED — distinguishes `construction-failed` from `enable-pending-restart`. */
  private moneyConstructionFailure: string | null = null;
  /** When THIS process's config snapshot was taken, so a config-derived claim is never shown without its age (MLE-1). */
  private readonly configSnapshotAt: string = new Date().toISOString();

  /** Increment B money layer — all null unless routingSpend.money.enabled === true (FD-16). */
  private meteredSpendLedger: MeteredSpendLedger | null = null;
  private routingSpendCapsStore: RoutingSpendCapsStore | null = null;
  private meteredSpendGate: MeteredSpendGate | null = null;
  private spendPlanStore: RenderedPlanStore | null = null;
  private pinAttemptStore: PinAttemptStore | null = null;
  private pinShare: import('../core/PinShare.js').PinShareProvider | null = null;
  /** SEC-135: sign-in's public PIN limits, handed to routes as ctx.publicPin. Set in the constructor. */
  private publicPinHook: PublicPinHook | null = null;
  private meteredSweepTimer: ReturnType<typeof setInterval> | null = null;
  private spendAlertResolver: SpendAlertResolver | null = null;
  private spendAlertTimer: ReturnType<typeof setInterval> | null = null;
  /** Increment C alert layer (dryRun-first live-on-dev — FD-16). */
  private spendAlertDispatcher: SpendAlertDispatcher | null = null;
  private spendAlertEmitters: SpendAlertEmitters | null = null;
  /** Lazily-opened durable relay handle for money-critical alert delivery. */
  private spendAlertRelayStore: SpendAlertRelayStore | null = null;
  /** Layer 1c provider-report store + reconciliation sweep (reporting-only; FD-21). */
  private providerCostReportStore: ProviderCostReportStore | null = null;
  private reconSweepTimer: ReturnType<typeof setInterval> | null = null;
  private featureMetricsPruneTimer: ReturnType<typeof setInterval> | null = null;
  /** SEC-045: scheduled deadline enforcement for dst_ families — closes a past-deadline family's
   *  streams without waiting for the next unlock. */
  private dashboardSessionPruneTimer: ReturnType<typeof setInterval> | null = null;
  /** Feedback executor stop path while the executor is not built (triage dark): disarm open executor PRs. */
  private feedbackExecuteDisarmTimer: ReturnType<typeof setInterval> | null = null;
  /** Queue pace (docs/specs/queue-pace.md): tick-row sink, ledger, tuner and their timers. */
  private ecosystemIdeas: import('../ecosystem/buildEcosystemIdeas.js').EcosystemRouteContext | { unavailable: 'no-source' } | null = null;
  private ecosystemTimers: Array<ReturnType<typeof setInterval>> = [];
  private queuePaceTicks: QueuePaceTickLog | null = null;
  private queuePaceLedger: QueuePaceLedger | null = null;
  private queuePaceTuner: QueuePaceTuner | null = null;
  private queuePaceTimers: Array<ReturnType<typeof setInterval>> = [];
  /** Quota pacing (docs/specs/quota-pacing-forecast.md): the reading history, attached to the poller. */
  private quotaPacingLedger: QuotaHistoryLedger | null = null;
  private quotaPacingPoller: import('../core/QuotaPoller.js').QuotaPoller | null = null;
  /** Skill Learning Sentinel (skill-learning-sentinel §3.10): bound by server.ts via setSkillLearningSentinel(); the routes read it through a getter, so a late bind is live at once. */
  private skillLearningSentinel: SkillLearningSentinelLike | null = null;
  /** The feedback drain's own "may run feedback ticks" predicate (operated host ∧ lease ∧ not restore-pending). */
  private feedbackOwnerServing: (() => boolean) | null = null;
  private feedbackDrainDb: (() => import('better-sqlite3').Database | null) | null = null;
  private claimObservationHousekeeperTimer: ReturnType<typeof setInterval> | null = null;
  private windowLifecycleTimer: ReturnType<typeof setInterval> | null = null;
  private windowRunLivenessTimer: ReturnType<typeof setInterval> | null = null;
  private preparingRunWatchdogTimer: ReturnType<typeof setInterval> | null = null;
  /** Exposed for wiring-integrity tests. */
  preparingRunWatchdog: PreparingRunWatchdog | null = null;
  private jobTriageBackupTimer: ReturnType<typeof setInterval> | null = null;
  private jobAnomalyTimer: ReturnType<typeof setInterval> | null = null;
  private checkInReminderTimer: ReturnType<typeof setInterval> | null = null;
  private followThroughTimer: ReturnType<typeof setInterval> | null = null;
  private scriptCanaryTimer: ReturnType<typeof setInterval> | null = null;
  private jobSupervisionReconcileTimer: ReturnType<typeof setInterval> | null = null;
  private jobSupervisionWorkerTimer: ReturnType<typeof setInterval> | null = null;
  private a2aDeliveryTracker: import('../threadline/A2ADeliveryTracker.js').A2ADeliveryTracker | null = null;
  private relayVerdictCounters: (() => Record<string, number>) | null = null;
  /** A2A inbound message-id ledger controller (docs/specs/a2a-inbound-id-ledger.md). */
  private inboundIdLedger: import('../threadline/InboundIdLedger.js').InboundIdLedgerController | null = null;
  private ownsInboundIdLedger = false;
  private tokenLedgerPoller: TokenLedgerPoller | null = null;
  private resourceLedger: ResourceLedger | null = null;
  private resourceLedgerPoller: ResourceLedgerPoller | null = null;
  /** Approval-as-Data ledger (spec Part B, Phase 2). Read-only observability over
   *  operator approval decisions. Null when stateDir is unavailable. */
  private approvalLedger: ApprovalLedger | null = null;
  /** Verified per-topic operator binding (Know Your Principal #898, increment 2).
   *  The principal whose decisions the agent enacts in a topic, established ONLY
   *  from the authenticated sender uid. Null when stateDir is unavailable. */
  private topicOperatorStore: TopicOperatorStore | null = null;
  /** Coordination Mandate enforcement (spec §4): deny-by-default gate + signed
   *  store + hash-chained audit. Null when stateDir is unavailable. */
  private coordination: { store: MandateStore; gate: MandateGate; audit: MandateAudit; conditions: ConditionsRegistry; reviews: ReviewExchangeEngine } | null = null;
  /** WS5.2 R4a — durable store of cross-machine-DELIVERED account-follow-me mandates (target side).
   *  Null when coordination/stateDir is unavailable. */
  private deliveredMandateStore: import('../coordination/DeliveredMandateStore.js').DeliveredMandateStore | null = null;
  /** Operator Authorization Request (agent proposes → operator approves one-tap). Null
   *  when coordination/stateDir is unavailable. `enabled` is the resolved dev-gate. */
  private authorizationRequests: {
    store: import('../core/AuthorizationRequestStore.js').AuthorizationRequestStore;
    enabled: boolean;
    machineId: string;
    ownerDisplay: string;
    carrierSelfFp: string;
    resolvePrincipal: (slackUserId: string) => { name: string; registered: boolean } | null;
  } | null = null;
  private cutoverReadiness: CutoverReadiness | null = null;
  /** Option-B receiving end (feedback-factory-migration Q2b): drains the cloud
   *  Blob inbox into the durable canonical JsonlFeedbackStore. Null when dark
   *  (feedbackFactory.receiverPersistence.enabled !== true) → route 503s. */
  private inboxDrainer: InboxDrainer | null = null;
  /** Feedback-factory processing trigger (feedback-factory-migration §191): backs
   *  GET /feedback-factory/stats + POST /feedback-factory/process. Dev-gated —
   *  constructed only when resolveDevAgentGate(feedbackFactory.processing.enabled)
   *  is live; null on the fleet → both routes 503. */
  private feedbackProcessing: FeedbackProcessingService | null = null;
  private feedbackDrain: {
    service: FeedbackDrainService;
    store: FeedbackDrainStore;
    promotion: FeedbackConsumerPromotionStore;
    /** The current consumer-promotion proposal (state + hashed batch), derived fresh on every call. */
    promotionProposal: () => PromotionProposal;
    tickProxy: FeedbackDrainTickProxy;
    checkpointBackup: (trigger: 'promotion' | 'failover') => void;
    finalizeFailoverRestore: (input: { restoredOwnerAuthorityEpoch: number; operatorDecisionRef: string; snapshotId: string; manifestChecksum: string;
      oldOwnerQuiesced?: boolean; splitBrainRecoveryPacket?: { incidentId: string; oldOwnerStatus: 'unreachable-or-fenced'; operatorDecisionRef: string } }) => {
      ownerAuthorityEpoch: number; invalidatedClaims: number; abandonedRuns: number;
      reconciliation: ReturnType<FeedbackDrainStore['reconcileInitiativeLinks']>;
  };

    isRestorePending: () => boolean;
    authorityBinding: () => { ownerMachineId: string | null; ownerEpoch: number };
  } | null = null;
  /** Feedback triage (docs/specs/feedback-triage-and-execution.md). Null when dark → routes 503. */
  private feedbackTriage: import('../feedback-factory/triage/buildFeedbackTriage.js').FeedbackTriageRouteContext | null = null;
  /** Feedback executor (docs/specs/feedback-triage-and-execution.md §4). Null when triage is dark → execute routes 503. */
  private feedbackExecute: import('../feedback-factory/execute/buildFeedbackExecutor.js').FeedbackExecuteRouteContext | null = null;
  private feedbackDrainBackupTimer: ReturnType<typeof setInterval> | null = null;
  private feedbackDrainPosture: FeedbackDrainPosture = { state: 'unavailable', reason: 'initialization-failure' };
  private feedbackDefaultsSelfHealEvidence = { successful: 0, samples: 0 };
  private parallelActivityIndex: ParallelActivityIndex | null = null;
  private topicActionNotes: TopicActionNoteStore | null = null;
  private parallelWorkSentinel: ParallelWorkSentinel | null = null;
  private parallelWorkSentinelTimer: ReturnType<typeof setInterval> | null = null;
  private parallelWorkSentinelInitialTimer: ReturnType<typeof setTimeout> | null = null;

  /** Attach late-bound advisory work intake after the large server bootstrap. */
  setWorkQueue(workQueue: WorkQueueRegistry): void {
    if (this.routeContext) this.routeContext.workQueue = workQueue;
  }
  // WS5.2 Account Follow-Me — delivered-mandate consumer (seam #1): drives enroll-start for
  // operator-approved+delivered mandates so a tapped Approve actually produces a login.
  private followMeConsumerTimer: ReturnType<typeof setInterval> | null = null;
  /** Dynamic MCP idle-offload sweep timer (dark + dryRun-first; cleared on stop). */
  private mcpIdleOffloadSweepTimer: ReturnType<typeof setInterval> | null = null;
  private followMeConsumerRunning = false;
  private followMeConsumerBackoff: FollowMeConsumerBackoffStore | null = null;
  private subscriptionEmailBarrier: import('../core/SubscriptionPool.js').SubscriptionEmailReconciliationBarrier | null = null;
  private resourceSampler: ResourceSampler | null = null;
  private frameworkIssueLedger: FrameworkIssueLedger | null = null;
  private mentorRunner: MentorOnboardingRunner | null = null;
  /** Wall-clock of the last mentor tick that ran, for the min-interval floor. */
  private mentorLastTickAt = 0;
  /** UTC day + run count for the per-day mentor cap (resets across days). */
  private mentorDayKey = '';
  private mentorRunsToday = 0;
  /** Lazily-constructed second TelegramAdapter for the mentor bot (gated on
   *  mentor.botToken). Per-token-cached so config reloads with the same token reuse the
   *  same adapter (avoids leaking a new bot poll loop on every send). Spec §Fix 2b. */
  private mentorBotAdapter: MentorTelegramAdapter | null = null;
  private mentorBotAdapterToken: string | null = null;
  /** Lazily-constructed a2a audit ledger (shared across mentor sends/recvs). */
  private a2aLedger: AgentTelegramLedger | null = null;
  /** Lazily-constructed processed-id store (idempotency for inbound mentor-reply). */
  private a2aProcessedIds: ProcessedIdStore | null = null;
  /** Lazily-constructed outstanding-prompt tracker (anti-ping-pong). */
  private mentorOutstanding: OutstandingPromptTracker | null = null;
  /** Reply-jsonl path (Codey's reply persisted here for Stage-B forensics). */
  private mentorReplyJsonlPath: string | null = null;
  /** Sent-jsonl path (mentor prompts persisted here for Stage-A surface). */
  private mentorSentJsonlPath: string | null = null;
  private failureLedger: FailureLedger | null = null;
  private failureAttributionEngine: FailureAttributionEngine | null = null;
  private ciFailurePoller: CiFailurePoller | null = null;
  private revertDetector: RevertDetector | null = null;
  private landedFixRecorder: LandedFixRecorder | null = null;
  private correctionLedger: CorrectionLedger | null = null;
  private classReviewStore: ClassReviewStore | null = null;
  private correctionClassReview: CorrectionClassReview | null = null;
  private completionClaimVerifier: CompletionClaimVerifier | null = null;
  private blockerLedger: BlockerLedger | null = null;
  /** Self-Unblock checklist run store (the read surface + the store BlockerLedger verifies). */
  private selfUnblockRunStore: SelfUnblockRunStore | null = null;
  /**
   * The PRODUCTION Self-Unblock checklist — wired with real probe providers and the
   * durable run store. The PRODUCER half: routes RUN this to produce a verified
   * run (the gap that made settling a credential-blocker impossible until now).
   * Null when the self-unblock sub-feature is dark.
   */
  private selfUnblockChecklist: SelfUnblockChecklist | null = null;
  private growthMilestoneAnalyst: GrowthMilestoneAnalyst | null = null;
  /** The analyst's dark-flag registry, hoisted for the read-only maturation board (null when the analyst is off). */
  private darkFlagRegistry: DarkFlagMaturationRegistry | null = null;
  private maturationLadder: MaturationLadderService | null = null;
  /** Instar Documents (docs/specs/instar-document-viewer.md): opened on first use while the switch is on. */
  private documents: { store: DocumentStore; service: DocumentService } | null = null;
  private documentPuller: DocumentPuller | null = null;
  private documentRecheckTimer: ReturnType<typeof setInterval> | null = null;
  private documentPullTimer: NodeJS.Timeout | null = null;
  private maturationLadderOn: (() => boolean) | null = null;
  private featureEvidenceLog: FeatureEvidenceLog | null = null;
  private growthDigestPublisher: GrowthDigestPublisher | null = null;
  /** Dashboard Live-LLM-Insights engine (docs/specs/dashboard-live-insights.md).
   *  Null when the feature is dark (dashboard.liveInsights.enabled resolves false
   *  via the developmentAgent gate) → /insights* 503s. */
  private dashboardInsightEngine: DashboardInsightEngine | null = null;
  private apprenticeshipProgram: ApprenticeshipProgram | null = null;
  private apprenticeshipMatrixAcceptance: MatrixAcceptanceStore | null = null;
  private apprenticeshipCycleStore: ApprenticeshipCycleStore | null = null;
  private apprenticeshipCycleSlaMonitor: ApprenticeshipCycleSlaMonitor | null = null;
  /** native-conversation-any-machine-access §3f: the source's transcript copy pass (null: dark). */
  private transcriptCheckpointTick: (() => Promise<void>) | null = null;
  private transcriptCheckpointTimer: ReturnType<typeof setInterval> | null = null;
  private geminiCapacityEscalationMonitor: GeminiCapacityEscalationMonitor | null = null;
  // Burn-detection-and-self-heal system (six-phase umbrella spec at
  // docs/specs/token-burn-detection-and-self-heal.md). Lazy-initialised
  // after the TokenLedger comes up — burn detection without a ledger is
  // a no-op.
  private burnDetector: BurnDetector | null = null;
  private burnThrottleRunbook: BurnThrottleRunbook | null = null;
  private burnVerifier: BurnVerifier | null = null;
  // Model-Tier Escalation (FABLE-MODEL-ESCALATION-SPEC): the §5.3 swap
  // engine (behind POST /sessions/:name/model-swap) and the §8 mid-run
  // ultra-cap monitor (rides BurnDetector's tick — no own poller).
  private modelTierSwap: ModelSwapService | null = null;
  private ultraCapMonitor: UltraSessionCapMonitor | null = null;
  // TOPIC-PROFILE-SPEC §8/§9 — retained so the orchestrator's escalation port
  // (wired late in server.ts via getEscalationGovernor()) can release a
  // profile-killed session's ultra lease. Nothing else reads it post-init.
  private escalationGovernorRef: EscalationGovernor | null = null;
  // WS5.3 (escalation-rides-topic) — the ephemeral per-topic escalation-hint
  // carrier. Always constructed (cheap, file-backed, inert while the WS5.3
  // sub-flag is off) so the /pool/transfer source-capture + destination
  // re-admit are ALIVE on the production init path; the feature gates itself
  // via config (tierEscalation.ridesTopic), never via missing wiring.
  private escalationHints: EscalationHintStore | null = null;
  // Stored from constructor options for use in start()'s listen callback.
  // The burn-detection system needs this to route alerts; no other
  // AgentServer code reads it (the route handlers go through routeCtx).
  private telegramAdapter: TelegramAdapter | null = null;
  private slackAdapter: import('../messaging/slack/SlackAdapter.js').SlackAdapter | null = null;
  /** a2a-single-agent-identity: the agent-identity runtime (detector + audit + lever). */
  private agentIdentityRuntime: AgentIdentityRuntime | null = null;

  /** Bind (or unbind) the running Skill Learning Sentinel; `/skills/learned*` answers 503 `skill-learning-disabled` until one is set. */
  setSkillLearningSentinel(sentinel: SkillLearningSentinelLike | null): void {
    this.skillLearningSentinel = sentinel;
  }

  /** Late-bound after the peer-stream reader exists. The ClassReviewStore folds
   * local + peer lifecycle rows at its lowest read primitive. */
  setFailureReplicaReader(reader: FailureReplicaReader | null): void { this.correctionLedger?.setFailureReplicaReader(reader); }

  /** Corrections captured from the owner's own messages; the one review wiring lives here. */
  recordOperatorCorrection(record: CorrectionRecord): void {
    // The correction is already in its ledger; a review that cannot be opened must stop neither the start nor the capture.
    try { this.correctionClassReview?.record(record, 'operator-attributed'); } catch (err) { console.warn(`[correction-class-review] a review could not be opened: ${err instanceof Error ? err.message : err}`); }
  }

  setClassReviewRemoteReader(reader: import('../monitoring/ClassReviewStore.js').ClassReviewRemoteReader | null): void {
    this.classReviewStore?.setRemoteReader(reader);
  }

  /** Bind the production ledger before listen() exposes the route context. */
  setSubscriptionLoginLedger(
    ledger: import('../core/SubscriptionLoginLedger.js').SubscriptionLoginLedger | null,
  ): void {
    if (this.server) throw new Error('subscription login ledger must be bound before server start');
    if (!this.routeContext) throw new Error('route context is not initialized');
    this.subscriptionLoginLedger = ledger;
    this.routeContext.subscriptionLoginLedger = ledger;
  }

  /**
   * One passkey health-digest pass (spec agent-held-google-passkey §5.2), late-bound by createRoutes.
   * The server timer calls this every 5 minutes; before the routes are built (or when the feature is
   * dark) it is a no-op that says so.
   */
  async runPasskeyHealthDigestTick(): Promise<unknown> {
    const tick = this.routeContext?.passkeyHealthDigestTick;
    if (!tick) return { skipped: 'routes-not-bound' };
    return tick();
  }

  /** Bind the fully composed repair runtime before listen() exposes its routes. */
  setSubscriptionRelogin(runtime: import('./routes.js').RouteContext['subscriptionRelogin']): void {
    if (this.server) throw new Error('subscription re-login must be bound before server start');
    if (!this.routeContext) throw new Error('route context is not initialized');
    this.routeContext.subscriptionRelogin = runtime;
  }

  /** Late-bind the identity-recovery runtime. Route closures retain these
   * mutable context objects, so binding before start activates both the
   * pre-bearer machine router and the ordinary authenticated read/operator routes. */
  setIdentityRecoveryRuntime(runtime: {
    identityStore?: import('../core/IdentityStore.js').IdentityStore;
    identityReannounce?: import('../core/IdentityReannounce.js').IdentityReannounceService;
    identityRecoveryPrivateKeyAvailable?: (machineId: string) => boolean;
    identityRecoveryEstablish?: import('./routes.js').RouteContext['identityRecoveryEstablish'];
    identityRecoveryRotate?: import('./routes.js').RouteContext['identityRecoveryRotate'];
    establishPeerRecoveryRoot?: MachineRouteContext['establishPeerRecoveryRoot'];
    identityRotationAcknowledge?: import('./routes.js').RouteContext['identityRotationAcknowledge'];
    acknowledgePeerIdentityRotation?: MachineRouteContext['acknowledgePeerIdentityRotation'];
    identityChangesPoolReader?: () => Promise<unknown[]>;
    identityReannounceClaimantStatus?: () => unknown;
    observedEndpointTracker?: import('../core/ObservedEndpointTracker.js').ObservedEndpointTracker;
    resolveIdentityReannounceContext?: MachineRouteContext['resolveIdentityReannounceContext'];
    onMachineAuthSignatureInvalid?: (machineId: string) => void;
    onMachineAuthVerified?: (machineId: string, req: import('express').Request) => void;
  }): void {
    // Unlike dependency graphs that allocate listeners, these are mutable route
    // closures. Late binding is required when a staggered rolling upgrade
    // establishes the encrypted recovery channel after this server has begun
    // listening; no route is re-registered and no second writer is created.
    if (this.routeContext) {
      this.routeContext.identityStore = runtime.identityStore ?? null;
      this.routeContext.identityReannounce = runtime.identityReannounce ?? null;
      this.routeContext.identityRecoveryPrivateKeyAvailable = runtime.identityRecoveryPrivateKeyAvailable;
      this.routeContext.identityRecoveryEstablish = runtime.identityRecoveryEstablish;
      this.routeContext.identityRecoveryRotate = runtime.identityRecoveryRotate;
      this.routeContext.identityRotationAcknowledge = runtime.identityRotationAcknowledge;
      this.routeContext.identityChangesPoolReader = runtime.identityChangesPoolReader;
      this.routeContext.identityReannounceClaimantStatus = runtime.identityReannounceClaimantStatus;
      this.routeContext.observedEndpointTracker = runtime.observedEndpointTracker ?? null;
    }
    if (this.machineRouteContext) {
      this.machineRouteContext.identityReannounce = runtime.identityReannounce;
      this.machineRouteContext.establishPeerRecoveryRoot = runtime.establishPeerRecoveryRoot;
      this.machineRouteContext.acknowledgePeerIdentityRotation = runtime.acknowledgePeerIdentityRotation;
      this.machineRouteContext.resolveIdentityReannounceContext = runtime.resolveIdentityReannounceContext;
      this.machineRouteContext.authDeps.onSignatureInvalid = runtime.onMachineAuthSignatureInvalid;
      this.machineRouteContext.authDeps.onVerified = runtime.onMachineAuthVerified;
    }
  }


  /** The target's three levers. Null where the feature cannot exist. */
  private desktopLockedLevers(): NonNullable<import('./routes.js').RouteContext['desktopLocked']> | null {
    const controller = this.desktopLockedController;
    const access = this.directDesktopAccess;
    const machineId = this.meshSelfId;
    if (!controller || !access || !machineId) return null;
    const osMajor = async () => {
      this.desktopLockedOsMajor ??= (await access.probe()).osMajor;
      return this.desktopLockedOsMajor;
    };
    return {
      machineId,
      status: async () => {
        // The newest probe if recent, else one shared fresh probe; a failed
        // probe leaves readiness as "helper-unprobed", never ready.
        const probe = await access.readinessProbe();
        if (probe?.osMajor !== undefined) this.desktopLockedOsMajor ??= probe.osMajor;
        return controller.status(await osMajor(), probe);
      },
      settings: async patch => {
        if (patch.enabled === true) {
          const refusal = controller.enableRefusal(await osMajor());
          if (refusal) throw new Error(refusal);
        }
        return { ...await controller.applySettings(patch) };
      },
      disable: async () => {
        await controller.disable(() => access.endLockedGrants());
      },
    };
  }

  constructor(options: {
    plannedRestartLeaseAdmission?: import('./routes.js').RouteContext['plannedRestartLeaseAdmission'];
    config: InstarConfig;
    sessionManager: SessionManager;
    /** SEC-170: this machine's share of the agent's unknown-browser PIN budget. Absent = 20 per machine (today). */
    pinShare?: import('../core/PinShare.js').PinShareProvider | null;
    terminateSessionAuthority?: SessionTerminateAuthority;
    /** Override the same-host apprenticeship peer read (tests/custom embeddings). */
    apprenticeshipPeerCycleReader?: (instanceId: string) => Promise<import('../monitoring/ApprenticeshipPeerCycleReader.js').ApprenticeshipPeerCycleRead>;
    state: StateManager;
    scheduler?: JobScheduler;
    currentPolling?: import('./routes.js').RouteContext['currentPolling'];
    telegram?: TelegramAdapter;
    telegramOrigin?: import('../messaging/telegram-origin/TelegramOriginRuntime.js').TelegramOriginRuntime;
    relationships?: RelationshipManager;
    feedback?: FeedbackManager;
    dispatches?: DispatchManager;
    updateChecker?: UpdateChecker;
    autoUpdater?: AutoUpdater;
    autoDispatcher?: AutoDispatcher;
    quotaTracker?: QuotaTracker;
    publisher?: TelegraphService;
    viewer?: PrivateViewer;
    jobAnomalySendAutomationReply?: JobAnomalyPusherDeps['sendAutomationReply'];
    /** Pairing outcome notice (docs/specs/mobile-pairing-outcome-notice.md §3.4): posts one automation reply as the pairing-outcome producer. */
    mobilePairingAutomationReply?: import('./pairingOutcomeNotice.js').AutomationPost;
    tunnel?: TunnelManager;
    /**
     * Multi-route own names (docs/specs/mobile-multi-route.md): inject the Tailscale CLI and the
     * self-probe fetch, and whether to start the probe loop. Under a test run the real CLI is
     * never used and the loop is not started unless a test injects these.
     */
    mobileRoutes?: { tailscaleExec?: import('../core/MobileOwnNames.js').TailscaleExec | null; fetchFn?: typeof fetch; start?: boolean };
    /** Same-network listener overrides for tests (identity A4): network observer, port, bind address, WSL. */
    sameNetwork?: Pick<import('./sameNetworkListener.js').SameNetworkListenerDeps, 'observe' | 'port' | 'bindHost' | 'wsl' | 'announce' | 'machineName'>;
    evolution?: EvolutionManager;
    watchdog?: SessionWatchdog;
    triageNurse?: StallTriageNurse;
    topicMemory?: TopicMemory;
    feedbackAnomalyDetector?: FeedbackAnomalyDetector;
    projectMapper?: import('../core/ProjectMapper.js').ProjectMapper;
    cartographerRoots?: import('../core/CartographerRootRegistry.js').CartographerRootRegistry;
    /** @deprecated Isolated test compatibility; production uses cartographerRoots. */
    cartographer?: import('../core/CartographerTree.js').CartographerTree;
    coherenceGate?: import('../core/ScopeVerifier.js').ScopeVerifier;
    contextHierarchy?: import('../core/ContextHierarchy.js').ContextHierarchy;
    canonicalState?: import('../core/CanonicalState.js').CanonicalState;
    operationGate?: import('../core/ExternalOperationGate.js').ExternalOperationGate;
    sentinel?: import('../core/MessageSentinel.js').MessageSentinel;
    adaptiveTrust?: import('../core/AdaptiveTrust.js').AdaptiveTrust;
    trustAccountPath?: import('../core/trustJourney/TrustJourneyRuntime.js').TrustAccountPathRuntime;
    standingPeerSend?: import('../threadline/StandingPeerSend.js').StandingPeerSendContext;
    memoryMonitor?: import('../monitoring/MemoryPressureMonitor.js').MemoryPressureMonitor;
    orphanReaper?: import('../monitoring/OrphanProcessReaper.js').OrphanProcessReaper;
    coherenceMonitor?: import('../monitoring/CoherenceMonitor.js').CoherenceMonitor;
    commitmentTracker?: import('../monitoring/CommitmentTracker.js').CommitmentTracker;
    /** Test-only deterministic clock for the Echo W28 lifecycle. */
    windowLifecycleNow?: () => string;
    /** Test override for W32's production-path run-liveness authority. */
    windowRunLivenessAuthority?: import('../core/WindowRunLivenessAuthority.js').WindowRunLivenessAuthority;
    /** Test override for W32's durable cadence executor. */
    windowRunCadenceExecutor?: import('../core/WindowRunCadenceExecutor.js').WindowRunCadenceExecutor;
    /** Test-only path seam; production resolves the framework-owned transcript. */
    windowRunLivenessTranscriptPath?: (session: import('../core/types.js').Session) => string | null;
    workQueue?: WorkQueueRegistry;
    prHandLease?: import('../core/PrHandLease.js').PrHandLease;
    /** Duplicate-session stand-down registry (docs/specs/duplicate-session-standdown.md).
     *  Absent ⇒ the feature is dark on this agent ⇒ every /standdown route 503s. */
    standDownRegistry?: import('../core/StandDownRegistry.js').StandDownRegistry;
    /** context-budget-layered-summaries §10: the egress fold hold (outbound chokepoints refuse `fold-hold`). */
    foldHolds?: import('../monitoring/FoldHoldStore.js').FoldHoldStore;
    /** context-budget-layered-summaries §7.8: the ContextBudgetSentinel (null ⇒ GET /context-budget/sentinel is 503). */
    contextBudgetSentinel?: import('../monitoring/ContextBudgetSentinel.js').ContextBudgetSentinel;
    /** Context budget layer store + archive (§9.7); absent when `contextBudget.enabled` is off. */
    contextLayers?: import('../monitoring/contextLayers/contextLayersBoot.js').ContextLayers;
    chunkBuilder?: import('../monitoring/contextLayers/chunkBuilder.js').ChunkBuilder;
    inboxCatchUp?: import('../monitoring/contextLayers/inboxCatchUp.js').InboxCatchUp;
    h3Builder?: import('../monitoring/contextLayers/h3Builder.js').H3Builder;
    standDownAudit?: import('../core/StandDownAudit.js').StandDownAudit;
    leftoverPractice?: import('./routes.js').RouteContext['leftoverPractice'];
    subscriptionPool?: import('../core/SubscriptionPool.js').SubscriptionPool;
    subscriptionLoginLedger?: import('../core/SubscriptionLoginLedger.js').SubscriptionLoginLedger | null;
    subscriptionRelogin?: import('./routes.js').RouteContext['subscriptionRelogin'];
    subscriptionIdentityOracle?: import('../core/CredentialLocationLedger.js').IdentityOracle;
    subscriptionEmailBinding?: import('../core/SubscriptionPool.js').SubscriptionEmailBindingAuthority;
    subscriptionEmailBarrier?: import('../core/SubscriptionPool.js').SubscriptionEmailReconciliationBarrier;
    accountFollowMePeerViews?: import('./routes.js').RouteContext['accountFollowMePeerViews'];
    quotaPoller?: import('../core/QuotaPoller.js').QuotaPoller;
    quotaAwareScheduler?: import('../core/QuotaAwareScheduler.js').QuotaAwareScheduler;
    proactiveSwapMonitor?: import('../core/ProactiveSwapMonitor.js').ProactiveSwapMonitor;
    usageWallRescue?: import('../core/UsageWallRescue.js').UsageWallRescue;
    internalCallLogin?: import('./routes.js').RouteContext['internalCallLogin'];
    inUseAccountResolver?: import('../core/InUseAccountResolver.js').InUseAccountResolver;
    enrollmentWizard?: import('../core/EnrollmentWizard.js').EnrollmentWizard;
    accountFollowMeRevocation?: import('../core/AccountFollowMeRevocation.js').AccountFollowMeRevocation;
    credentialRepointing?: import('./routes.js').RouteContext['credentialRepointing'];
    semanticMemory?: import('../memory/SemanticMemory.js').SemanticMemory;
    /** Meaning search over conversations: the embedding model (default: SemanticMemory's shared provider). Tests inject a fake. */
    conversationEmbedder?: Embedder;
    activitySentinel?: import('../monitoring/SessionActivitySentinel.js').SessionActivitySentinel;
    rateLimitSentinel?: import('../monitoring/RateLimitSentinel.js').RateLimitSentinel;
    releaseReadinessSentinel?: import('../monitoring/ReleaseReadinessSentinel.js').ReleaseReadinessSentinel;
    greenPrAutoMerger?: import('../monitoring/GreenPrAutoMerger.js').GreenPrAutoMerger;
    localVerify?: import('../localVerify/LocalVerifyService.js').LocalVerifyService;
    /** Line Steward routes (test-machine-version-self-heal A5); absent ⇒ every steward route 503s. */
    lineSteward?: import('../localVerify/lineSteward/lineStewardRoutes.js').LineStewardRouteDeps;
    localVerifyStatus?: import('../localVerify/StatusReconciler.js').StatusReconciler;
    localVerifyHelper?: import('../localVerify/helper/helperWiring.js').HelperRuntime;
    guardLatchStore?: import('../monitoring/GuardLatchStore.js').GuardLatchStore;
    agentStopSurfacer?: import('../monitoring/agentStopRelease.js').AgentStopSurfacer;
    workingMemory?: import('../memory/WorkingMemoryAssembler.js').WorkingMemoryAssembler;
    quotaManager?: import('../monitoring/QuotaManager.js').QuotaManager;
    messageRouter?: MessageRouter;
    summarySentinel?: import('../messaging/SessionSummarySentinel.js').SessionSummarySentinel;
    spawnManager?: import('../messaging/SpawnRequestManager.js').SpawnRequestManager;
    systemReviewer?: import('../monitoring/SystemReviewer.js').SystemReviewer;
    capabilityMapper?: import('../core/CapabilityMapper.js').CapabilityMapper;
    selfKnowledgeTree?: import('../knowledge/SelfKnowledgeTree.js').SelfKnowledgeTree;
    coverageAuditor?: import('../knowledge/CoverageAuditor.js').CoverageAuditor;
    topicResumeMap?: import('../core/TopicResumeMap.js').TopicResumeMap;
    /** Topic Profile (TOPIC-PROFILE-SPEC) — store + resolver + write surface
     *  + shared confirm slots, constructed in server.ts. Backs the §9
     *  model-swap pin consult and the /topic-profile routes. */
    topicProfile?: {
      store: import('../core/TopicProfileStore.js').TopicProfileStore;
      resolver: import('../core/TopicProfileResolver.js').TopicProfileResolver;
      surface: import('../core/topicProfileWriteSurface.js').TopicProfileWriteSurface;
      confirmSlots: import('../core/topicProfileIngress.js').ProfileConfirmSlots;
      /** §8 orchestrator — model-swap route runExclusive wrap + ingress
       *  confirm surfaces. Null until the server wiring constructs it. */
      orchestrator?: import('../core/TopicProfileOrchestrator.js').TopicProfileOrchestrator | null;
      /** §5.3 transfer carrier — pendingTransferPull staleness on the read
       *  surface + the /pool/transfer acquire seam. Null on single-machine. */
      carrier?: import('../core/TopicProfileTransferCarrier.js').TopicProfileTransferCarrier | null;
    } | null;
    sessionRefresh?: import('../core/SessionRefresh.js').SessionRefresh;
    autonomyManager?: import('../core/AutonomyProfileManager.js').AutonomyProfileManager;
    trustElevationTracker?: import('../core/TrustElevationTracker.js').TrustElevationTracker;
    autonomousEvolution?: import('../core/AutonomousEvolution.js').AutonomousEvolution;
    coordinator?: MultiMachineCoordinator;
    /**
     * multi-transport-mesh-comms (Layer 0.5) — TRUE when this agent is genuinely
     * multi-machine (has a machine identity) AND the mesh transport is enabled, so
     * the server binds 0.0.0.0 (reachable on the advertised Tailscale/LAN endpoints)
     * instead of loopback. Computed in server.ts from `identityManager.hasIdentity()`
     * — NOT `config.multiMachine.enabled` (a near-dead field a real multi-machine
     * agent never sets; that wrong predicate shipped the bind inert in 1.3.630).
     */
    meshBindActive?: boolean;
    /** Multi-Machine Session Pool registry (§L2) — live MachineCapacity view behind GET /pool. */
    machinePoolRegistry?: import('../core/MachinePoolRegistry.js').MachinePoolRegistry;
    mutualSshHealth?: (() => unknown) | null;
    /** Durable Inbound Message Queue engine getter (late-bound; null = dark). */
    getInboundQueue?: () => import('../core/QueueDrainLoop.js').QueueDrainLoop | null;
    getMachineCoherence?: () => import('../monitoring/MachineCoherenceSentinel.js').MachineCoherenceSentinel | null;
    getSingleMachineFailoverGap?: () => import('../monitoring/SingleMachineFailoverGapDetector.js').SingleMachineFailoverGapDetector | null;
    getMissingLoginSession?: () => import('../monitoring/MissingLoginSessionDetector.js').MissingLoginSessionDetector | null;
    /** SessionPoolFailoverRunner status getter (§Rollout, Track H) — read behind
     *  GET /session-pool/failover-runner; null = dark (dev-gated, route 503s). */
    getSessionPoolFailoverRunner?: () => import('../core/sessionPoolFailoverRunnerConfig.js').SessionPoolFailoverRunnerStatus | null;
    /** Session-pool promotion activation. Null while promotionModel is off. */
    sessionPoolPromotionActivation?: import('../core/sessionPoolPromotionActivation.js').SessionPoolPromotionActivation | null;
    /** MeshRpc dispatcher (§L0) — receive side behind POST /mesh/rpc. */
    meshRpcDispatcher?: import('../core/MeshRpc.js').MeshRpcDispatcher;
    identityStore?: import('../core/IdentityStore.js').IdentityStore;
    identityReannounce?: import('../core/IdentityReannounce.js').IdentityReannounceService;
    identityRecoveryPrivateKeyAvailable?: (machineId: string) => boolean;
    identityChangesPoolReader?: () => Promise<unknown[]>;
    observedEndpointTracker?: import('../core/ObservedEndpointTracker.js').ObservedEndpointTracker;
    resolveIdentityReannounceContext?: (
      proposed: import('../core/types.js').MachineIdentity,
      req: import('express').Request,
    ) => import('../core/IdentityReannounce.js').ReannounceEvaluationContext | Promise<import('../core/IdentityReannounce.js').ReannounceEvaluationContext>;
    /** Signed cross-machine carrier into the recipient's existing A2A inbox. */
    deliverA2aToMachine?: AgentServer['deliverA2aToMachine'];
    /** Working-set pull coordinator (WORKING-SET-HANDOFF §3.3) — behind
     *  POST /coherence/fetch-working-set. Absent while the layer is dark. */
    workingSetPullCoordinator?: import('../core/WorkingSetPullCoordinator.js').WorkingSetPullCoordinator;
    workingSetArtifactManager?: import('../core/WorkingSetArtifactManager.js').WorkingSetArtifactManager;
    orchestratorPoller?: import('../monitoring/OrchestratorPoller.js').OrchestratorPoller | null;
    /** Commitments-coherence replica store (COMMITMENTS-COHERENCE §3.2) —
     *  merged GET /commitments?scope=mesh. Absent while dark. */
    commitmentReplicaStore?: import('../core/CommitmentsSync.js').CommitmentReplicaStore;
    /** Preferences-pool replica store (MULTI-MACHINE-SEAMLESSNESS §WS2.1) —
     *  union read folds these into GET /preferences/session-context. Absent while dark. */
    preferenceReplicaStore?: import('../core/PreferencesSync.js').PreferenceReplicaStore;
    /** WS2.1 SEND-SIDE: the journal-backed replicated-record emitter, forwarded to the
     *  RouteContext so the correction-loop's PreferencesManager can attach + emit. Absent while dark. */
    replicatedRecordEmitter?: import('../core/ReplicatedRecordEmitter.js').ReplicatedRecordEmitter;
    replicatedStoreReconciler?: import('../core/ReplicatedStoreReconciler.js').ReplicatedStoreReconciler;
    /** Replicated-store conflict ledger (replicated-store-foundation §7.2/§7.3).
     *  Backs GET /state/conflicts + POST /state/resolve-conflict. Absent while dark. */
    conflictStore?: import('../core/ConflictStore.js').ConflictStore;
    /** Rollback-unmerge engine (§7.4). Absent while dark. */
    rollbackUnmerge?: import('../core/RollbackUnmerge.js').RollbackUnmerge;
    /** Durable un-merged-origins registry (§7.4). Absent while dark. */
    droppedOriginRegistry?: import('../core/RollbackUnmerge.js').DroppedOriginRegistry;
    /** WS2.1 union reader for the `preferences` store (§7.2). The bypass-proof
     *  funnel GET /preferences/session-context reads the no-clobber union through
     *  when stateSync.preferences.enabled. Absent while dark. */
    preferencesUnionReader?: import('../core/ReplicatedStoreReader.js').ReplicatedStoreReader;
    /** Whom another machine recorded for a conversation, as quoted context (PeerMemoryReads). Never a verified operator. */
    peerOperatorContext?: (topicId: string) => string | null;
    otherMachines?: import('./routes.js').OtherMachinesOf;
    /** Jev memory picker (docs/specs/jev-memory-picker.md). Absent ⇒ its route 503s. */
    jevMemoryPicker?: import('../core/JevMemoryPicker.js').JevMemoryPicker;
    /** Orders come back: late-bound mesh sender, topic start path and handler slot. */
    ordersBridge?: import('../orders/orderBridge.js').OrdersBridge;
    /** P1.5b owner-routed mutation forward (§3.4). Absent while dark. */
    forwardCommitmentMutate?: (ownerMachineId: string, payload: import('../core/CommitmentMutation.js').CommitmentMutatePayload) => Promise<
      { kind: 'verdict'; outcome: import('../core/CommitmentMutation.js').MutateOutcome } | { kind: 'queued'; reason: string }
    >;
    /** Per-session ownership registry (§L3). */
    sessionOwnershipRegistry?: import('../core/SessionOwnershipRegistry.js').SessionOwnershipRegistry;
    /** Topic placement pin store (§L4) — backs GET /pool/placement + POST /pool/transfer. */
    topicPinStore?: import('../core/TopicPlacementPinStore.js').TopicPlacementPinStore;
    /** Durable conversation identity (durable-conversation-identity §8) — backs
     *  the read-only GET /conversations* surface. Always-on foundation. */
    conversationRegistry?: import('../core/ConversationRegistry.js').ConversationRegistry;
    /** durable-conversation-identity §7 bind-time authority (increment 2) —
     *  the stateless bind-token verifier. Default-constructed below so the bind
     *  gate is alive on every init path. */
    conversationBindAuth?: import('../core/conversationBindToken.js').ConversationBindAuth;
    /** §6.1 dark-window honesty (increment 2) — the live followThrough gate. */
    conversationFollowThrough?: () => { enabled: boolean; dryRun: boolean };
    /** U4.1 §2C — sticky skew-quarantine set (GET /pool/pin-quarantine + re-admit). */
    topicPinSkewQuarantine?: import('../core/TopicPinSkewQuarantine.js').TopicPinSkewQuarantine;
    /** U4.1 §2C — the answer-complete pin fold view (status + re-admit refold). */
    topicPinFoldView?: import('../core/TopicPinFoldView.js').TopicPinFoldView;
    /** Fix #3 observability: the WS1.3 OwnershipReconciler (for the /pool/reconciler readout). */
    ownershipReconciler?: import('../core/OwnershipReconciler.js').OwnershipReconciler;
    /** U4.2 — the stale-owner release engine (GET /pool/stale-owner-release; 503 when dark). */
    staleOwnerEngine?: import('../core/StaleOwnerReleaseEngine.js').StaleOwnerReleaseEngine;
    /** ownership-gated-spawn §3.8 — the unified watcher status surface + §3.5 provenance read. */
    duplicateReconciler?: import('../monitoring/DuplicateSessionReconciler.js').DuplicateSessionReconciler;
    ownerDarkLadder?: import('../core/OwnerDarkLadder.js').OwnerDarkLadder;
    spawnAdmission?: import('../core/SpawnAdmission.js').SpawnAdmission;
    /** Native app conversations: the bootstrap-wired service (server.ts). Absent ⇒ default-constructed when the gate is on. */
    appConversations?: AppConversationService;
    /** Trusted pilot bootstrap after the local provider and delivery connection have been proven. */
    historyAcquisitionConnection?: AcquisitionConnection;
    conversationGraphReplicationRuntime?: import('./ConversationGraphReplicationRuntime.js').ConversationGraphReplicationRuntime;
    conversationGraphDefault?: import('./ConversationGraphDefault.js').ConversationGraphDefault;
    conversationGraphDelegationRuntime?: import('./ConversationGraphDelegationRuntime.js').ConversationGraphDelegationRuntime;
    conversationGraphDelegationRemoteRuntime?: import('./ConversationGraphDelegationRemoteRuntime.js').ConversationGraphDelegationRemoteRuntime;
    getConversationGraphDelegation?: import('./ConversationGraphDelegationManager.js').ConversationGraphDelegationGetter;
    /** The read-marker store (mobile-unread-messages §3.3), built by server.ts on the replication path. */
    readMarkers?: ConversationReadMarkerStore | null;
    /** The machine's hybrid logical clock in ms, for a baseline that never runs behind a peer's time (§3.2). */
    readMarkersHlcNowMs?: () => number;
    /** Conversation-list pins (docs/specs/conversation-list-pins.md), built by server.ts on the replication path. Absent ⇒ a local store is built here. */
    conversationListPins?: ConversationListPinStore | null;
    /** The owner's Conversations suggestion decisions on every machine (docs/specs/conversation-graph-suggestions-replicated-decisions.md), built by server.ts on the replication path. Absent ⇒ decisions stay on this machine. */
    conversationGraphSuggestionDecisions?: import('../core/ConversationGraphSuggestionDecisions.js').SuggestionDecisionStore | null;
    /** The bootstrap-built idea ledger (server.ts), already hooked to replication. Absent ⇒ built here. */
    ecosystemLedger?: import('../ecosystem/EcosystemLedger.js').EcosystemLedger;
    /** docs/specs/recommended-services.md: the bootstrap-built choice ledger. Absent means the routes answer 503. */
    recommendedServicesLedger?: import('../recommended/RecommendedServicesLedger.js').RecommendedServicesLedger;
    /** Who can reach the agent (team-roles-and-access §3.10). */
    reachablePeople?: import('../users/ReachablePeople.js').ReachablePeople;
    /** Test seams for the idea pipeline: external I/O only. */
    ecosystemDeps?: import('../ecosystem/buildEcosystemIdeas.js').BuildEcosystemInput['overrides'];
    judgmentProvenance?: import('../core/JudgmentProvenanceLog.js').JudgmentProvenanceLog;
    /** U4.4 — the lease hand-back reconciler + the operator-flip latch levers. */
    leaseHandback?: {
      status(): import('../core/LeaseHandbackReconciler.js').LeaseHandbackStatus;
      latchWrite(reason?: string): import('../core/handbackLatch.js').HandbackLatchRecord;
      latchRecord(): import('../core/handbackLatch.js').HandbackLatchRecord | null;
    };
    /** Pool Dashboard Streaming (§2.3) — shared single-use ticket store the
     *  WebSocketManager's /pool-stream upgrade consumes. */
    streamTicketStore?: import('./StreamTicketStore.js').StreamTicketStore;
    /** Pool Dashboard Streaming (§2.3) — may a PEER send input to a local
     *  session over /pool-stream? Default false (keystroke-forwarding is a
     *  lateral-movement vector). */
    poolStreamAllowRemoteInput?: boolean;
    /** Pool Dashboard Streaming requesting side (§2.2) — opens upstream
     *  /pool-stream links to peers so a remote-session subscribe streams. */
    poolStreamConnector?: import('./WebSocketManager.js').PoolStreamConnector;
    /** Cross-machine secret-sync (spec Phase 4) — backs GET /secrets/sync-status + POST /secrets/sync-now. */
    secretSync?: import('../core/SecretSync.js').SecretSyncHandle;
    singleEntryProvision?: import('../core/SingleEntryProvision.js').SingleEntryProvision;
    /** U4.5 rope-health alerts monitor — backs GET /mesh/rope-health (null = dark → 503). */
    ropeHealthMonitor?: import('../monitoring/RopeHealthMonitor.js').RopeHealthMonitor | null;
    /** Standby-write reconciliation — ownership-scoped write admission + typed
     *  refusal (backs GET /write-admission; null = dark → 503). */
    writeAdmission?: import('../core/WriteAdmission.js').WriteAdmission | null;
    /** This machine's mesh id. */
    meshSelfId?: string;
    /** Resolve the lease-holder's base URL when this machine is not the holder (else null). */
    resolveRouterUrl?: () => string | null;
    /** WS1.2 sender leg: order the topic's owner (local or remote) to drain for a transfer. */
    sendDrain?: (ownerMachineId: string, sessionKey: string, target: string, ownershipEpoch: number) => Promise<{ ok: boolean; status?: string; reason?: string; noHandler?: boolean; runSuspended?: boolean; claimLanded?: boolean }>;
    /** WS1.4 consent preflight against the machine that owns the run registry. */
    autonomousRunOnMachine?: import('../core/ownerRun.js').OwnerRunProbe;
    /** Kick the working-set carrier on the machine that just acquired a topic. */
    kickWorkingSetOnMachine?: (machineId: string, topic: number | string) => void;
    /** Unroutable-owner release: the recorded owner can never be routed to (revoked / unregistered + silent). */
    isOwnerUnroutable?: (machineId: string) => boolean;
    /** Ownership Follows Live Work Part B for POST /sessions/spawn: record THIS
     *  machine as the topic's owner when a topic-bound session is started here,
     *  so a peer's router never treats the topic as unowned and starts a second
     *  copy. Never force-claims a peer-owned topic. */
    claimTopicOwnershipOnSpawn?: (topicId: number) => import('../core/ownershipFollowsLiveWork.js').ClaimOnSpawnOutcome;
    /** Every other active machine with a known URL — backs GET /sessions?scope=pool. */
    resolvePeerUrls?: () => Array<{
      machineId: string;
      url: string;
      kind: PeerEndpointKind;
      ropeRefusals?: Array<{ url: string; kind: PeerEndpointKind; reason?: string }>;
      /** Every rope this peer advertises, in priority order (remote-desktop fallback). */
      ropes?: Array<{ url: string; kind: PeerEndpointKind }>;
    }>;
    /** Rope-health feedback for pool dials — see RouteContext.recordRopeResult. */
    recordRopeResult?: import('./poolPeerFetch.js').RopeResultRecorder;
    /** native-conversation-any-machine-access §3d: one signed read of a peer — see RouteContext.meshSignedRead. */
    meshSignedRead?: (machineId: string, command: import('../core/MeshRpc.js').MeshCommand, timeoutMs: number) => Promise<import('../core/MeshRpcClient.js').MeshRpcClientResult>;
    /** native-conversation-any-machine-access §3f: transcript copies — see RouteContext.transcriptCopies. */
    transcriptCopies?: import('./routes.js').RouteContext['transcriptCopies'];
    /** §3f: the source's copy pass, run on the token-ledger poller's cadence. */
    transcriptCheckpointTick?: () => Promise<void>;
    /**
     * a2a-single-agent-identity §1–§2: the multi-machine deps for the agent-identity runtime
     * (coherence detector, posture, reload lever, adoption status). Absent on a single
     * machine — the runtime is still constructed from this machine's own disk.
     */
    agentIdentity?: AgentIdentityRuntimeDeps;
    /** Guard runtime registry (GUARD-POSTURE-ENDPOINT-SPEC §2.1) — behind GET /guards. */
    guardRegistry?: import('../monitoring/GuardRegistry.js').GuardRegistry;
    /**
     * The boot-acquired single-instance lock. The money surfaces REVALIDATE it
     * against disk on every paid call and before every authority write or audit
     * append (money-layer-operator-enable-surface MLE-2) — §7's single-writer
     * audit discipline depends on there being one process, and several money
     * routes are pre-gate and reachable even when the layer is off, so a process
     * that LOST the lock could otherwise still write. Absent ⇒ fails closed.
     */
    singleInstanceLock?: import('../core/SingleInstanceLock.js').SingleInstanceLock;
    /** EVERY registered, non-revoked machine (URL or not) — the /guards?scope=pool accounting boundary. */
    listPoolMachines?: () => Array<{ machineId: string; nickname?: string; lastKnownUrl?: string | null }>;
    /** Canonical browser/profile registry factory used by route-level send guards. */
    playwrightRegistry?: () => import('../core/PlaywrightProfileRegistry.js').PlaywrightProfileRegistry;
    /** Agent-held passkeys: the server-owned, timer-driven revoke outbox + the peer-online observation (spec agent-held-google-passkey §3.2). */
    passkeyRevokeOutbox?: () => import('../core/PasskeyRevokeOutbox.js').PasskeyRevokeOutbox;
    passkeyPeerOnline?: (machineId: string) => boolean;
    passkeyPoolReader?: () => import('../core/PasskeyPoolState.js').PasskeyPoolReader;
    passkeyProofBrowser?: (profileDir: string) => import('../core/PasskeyColdProof.js').ProofBrowser | Promise<import('../core/PasskeyColdProof.js').ProofBrowser>;
    /** WS4.4 "links that survive machine boundaries" — fronting proxy + holder verification handle (MULTI-MACHINE-SEAMLESSNESS-SPEC §WS4.4). */
    poolLink?: import('./routes.js').RouteContext['poolLink'];
    /** WS4.4(f) global pool-cache unification — the ONE shared per-peer poll cache pool-scope surfaces fan out through (MULTI-MACHINE-SEAMLESSNESS-SPEC §WS4.4 clause (f)). */
    poolPollCache?: import('./PoolPollCache.js').PoolPollCache | null;
    /** Signed rollout-stage E2E result store (§Rollout). */
    sessionPoolE2EResultStore?: import('../core/SessionPoolE2EResultStore.js').SessionPoolE2EResultStore;
    localSigningKeyPem?: string;
    /** WS5.2 R4a — operator/issuer side: deliver an R4a-signed account-follow-me mandate to a REMOTE
     *  target over the signed mesh. Injected from server.ts (where the mesh client + peer-URL
     *  resolution live). Absent ⇒ this machine cannot deliver (single-machine / no mesh). */
    deliverMandateToMachine?: (args: {
      targetMachineId: string;
      portable: import('../coordination/AccountFollowMeMandateBridge.js').PortableMandate;
    }) => Promise<{ ok: boolean; status: number; reason?: string }>;
    /** Lease wire transport — receives peer lease broadcasts at /api/lease (spec §6). */
    leaseTransport?: { recordObserved: (lease: any) => void };
    /**
     * mesh-endpoint-http-propagation — records a peer's advertised mesh endpoints
     * (carried in the signed lease RPC body) into this machine's registry, bound to
     * the authenticated sender. Wired into the /api/lease + /api/lease/pull receivers.
     */
    peerEndpointRecorder?: import('../core/PeerEndpointRecorder.js').PeerEndpointRecorder;
    /**
     * mesh-endpoint-http-propagation — this machine's own validated self-endpoints,
     * served in the /api/lease/pull RESPONSE so a pulling peer learns our fast ropes.
     */
    getSelfMeshEndpoints?: () => import('../core/types.js').MeshEndpoint[] | undefined;
    /**
     * Serve this machine's current effective-view signed lease for an active PULL
     * (POST /api/lease/pull, Cross-Machine Coherence). Returns the signed lease (may
     * name a third machine — re-served) or null. Wired to LeaseCoordinator.currentLease().
     */
    onLeasePullRequest?: () => unknown | null;
    /**
     * Handoff wire transport — the point-to-point ack/yield channel for the
     * planned handoff (spec §8 G3d/G3e). The /api/handoff/ack route delivers the
     * incoming machine's verified echo via recordAck (resolves the outgoing's
     * awaitAck); /api/handoff/yield delivers the explicit yield via recordYield
     * (fires the incoming's registered yield handler → lease CAS). Absent → both
     * routes 503 (honest not-wired), never a silent ok.
     */
    handoffWireTransport?: { recordAck: (ack: any) => void; recordYield: () => void };
    /**
     * Incoming-side begin handler — invoked when a peer POSTs /api/handoff/begin
     * with its flush manifest (spec §8 G3d). server.ts binds this to store the
     * manifest and drive the HandoffReceiver's onBeginHandoff (build + send ack).
     * Absent → the begin route 503s.
     */
    onHandoffBegin?: (manifest: unknown, fromMachineId: string) => void;
    /**
     * Outgoing-side planned-handoff trigger (spec §8 G3e). server.ts binds this
     * to handoffSentinelWiring.initiate — the operator/test "hand off now" entry
     * point behind POST /handoff/initiate. Absent → the route 503s (not wired).
     */
    onHandoffInitiate?: () => Promise<'handed-off' | 'aborted-stay-awake' | 'failed'>;
    /**
     * Race-guard read for the planned handoff (HandoffSentinel.inProgress). The
     * reaper/scheduler can consult it so they do not act mid-handoff; also
     * surfaced at GET /handoff/status.
     */
    handoffInProgress?: () => boolean;
    /**
     * Exactly-once ingress ledger (spec §8 G3a) — present ONLY when
     * multiMachine.exactlyOnceIngress is enabled (server.ts constructs it).
     * Absent → the inbound/outbound message path behaves exactly as before.
     */
    messageLedger?: import('../messaging/MessageProcessingLedger.js').MessageProcessingLedger;
    /** Per-topic current-inbound dedupeKey map; paired with messageLedger. */
    currentInboundByTopic?: Map<string, string>;
    /**
     * Cross-machine reply-marker propagation (spec §8 G3a). The outbound reply
     * path broadcasts a marker to standby peers when a reply commits; present only
     * when the exactly-once ledger is wired. Absent → no cross-machine propagation.
     */
    replyMarkerTransport?: import('../core/ReplyMarkerTransport.js').ReplyMarkerTransport;
    /** Apply a peer's reply marker (→ machineRoutes /api/message-marker → ledger.applyRemoteReplyMarker). */
    onReplyMarker?: (marker: unknown, fromMachineId: string) => void;
    /**
     * Live-tail receiver — decrypts + applies a peer's encrypted live-tail flush
     * received at /api/live-tail (spec §8 G3b/c). Throws on decrypt/verify failure.
     */
    liveTailReceiver?: (
      flush: { topic: string; seq: number; enc: unknown; redactionVersion?: number },
      fromMachineId: string,
    ) => { applied: boolean; reason: string } | void;
    whatsapp?: import('../messaging/WhatsAppAdapter.js').WhatsAppAdapter;
    slack?: import('../messaging/slack/SlackAdapter.js').SlackAdapter;
    /**
     * The Slack inbound dispatch (set when Slack starts), so a message sent from the Instar app
     * into a Slack conversation takes the same path a Slack message does
     * (mobile-native-conversations §4.9). A getter: it is assigned after the server is built.
     */
    slackInboundDispatch?: () => import('./mobileSlackRoutes.js').SlackInboundDispatchFn | null;
    /** Drops the messages of one conversation that wait in the inbound queue (a stop). */
    dropWaitingMessages?: (sessionKey: string) => void;
    imessage?: import('../messaging/imessage/IMessageAdapter.js').IMessageAdapter;
    whatsappBusinessBackend?: import('../messaging/backends/BusinessApiBackend.js').BusinessApiBackend;
    messageBridge?: import('../messaging/shared/MessageBridge.js').MessageBridge;
    hookEventReceiver?: import('../monitoring/HookEventReceiver.js').HookEventReceiver;
    worktreeMonitor?: import('../monitoring/WorktreeMonitor.js').WorktreeMonitor;
    subagentTracker?: import('../monitoring/SubagentTracker.js').SubagentTracker;
    instructionsVerifier?: import('../monitoring/InstructionsVerifier.js').InstructionsVerifier;
    threadlineRouter?: import('../threadline/ThreadlineRouter.js').ThreadlineRouter;
    /** Threadline Phase 1 keystone — Conversation store + warrants-a-reply gate,
     *  so the local co-located inbound path gates like the relay funnel. */
    conversationStore?: import('../threadline/ConversationStore.js').ConversationStore;
    /** Robustness Phase 2 (D-A/D-B) — the canonical per-thread log + append funnel. */
    threadLog?: import('../threadline/ThreadLog.js').ThreadLog;
    threadMessageRecorder?: import('../threadline/recordThreadMessage.js').ThreadMessageRecorder;
    warrantsReplyGate?: import('../threadline/WarrantsReplyGate.js').WarrantsReplyGate;
    collaborationSurfacer?: import('../threadline/CollaborationSurfacer.js').CollaborationSurfacer; // CMT-509
    peerHomebaseRelay?: import('../threadline/peerHomebaseRelay.js').PeerHomebaseRelay; // peer-homebase §2.6
    /** ThreadResumeMap — for topic-linkage outbound capture on /threadline/relay-send.
     *  Per THREAD-TOPIC-LINKAGE-SPEC.md. */
    threadResumeMap?: import('../threadline/ThreadResumeMap.js').ThreadResumeMap;
    /** Topic-linkage handler that ties threadline sends to Telegram topic sessions. */
    topicLinkageHandler?: import('../threadline/TopicLinkageHandler.js').TopicLinkageHandler;
    handshakeManager?: import('../threadline/HandshakeManager.js').HandshakeManager;
    threadlineRelayClient?: import('../threadline/client/ThreadlineClient.js').ThreadlineClient;
    reportTextOutbox?: import('../threadline/ReportTextOutbox.js').ReportTextOutbox;
    /** Pairing by invite (a2a-pairing-invite-link), from bootstrapThreadline. */
    pairingInvites?: import('../threadline/ThreadlineBootstrap.js').ThreadlineBootstrapResult['pairingInvites'];
    /** Relay connection-LOSS reader from bootstrapThreadline. Lets /threadline/health
     *  report WHY the relay is down (and whether it can self-heal) instead of a
     *  literal 'ok'. Undefined when no relay client exists in this process. */
    getLastRelayEvent?: () => import('../threadline/relayConnectionObserver.js').RelayConnectionEvent | null;
    /** A2A cross-machine route (docs/specs/a2a-cross-machine-route.md): the
     *  shared forward context — boot secret, standby fact, forwarder, counters.
     *  Absent ⇒ relay-send behaves exactly as before. */
    a2aRelayForward?: NonNullable<import('./routes.js').RouteContext['a2aRelayForward']>;
    threadlineReplyWaiters?: Map<string, { resolve: (reply: string) => void; threadId: string; senderAgent: string; timer: ReturnType<typeof setTimeout>; recipientFp?: string | null; routedFp?: string | null }>;
    /** Threadline MCP over local HTTP (docs/specs/threadline-mcp-local-http.md): the
     *  service behind POST /mcp/threadline. Mounted whenever Threadline runs. */
    threadlineMcpHttp?: import('../threadline/ThreadlineMcpHttpService.js').ThreadlineMcpHttpService;
    /** SEC-018: the shared owner-approval store/registry (same instances the MCP http service gets). */
    ownerApprovedActionStore?: OwnerApprovedActionStore;
    ownerApprovedActionPending?: PendingApprovalRegistry;
    /** Memory privacy: resolves session tokens at the auth layer. */
    memoryPrivacy?: import('../users/MemoryPrivacy.js').MemoryPrivacy;
    listenerManager?: import('../threadline/ListenerSessionManager.js').ListenerSessionManager;
    a2aDeliveryTracker?: import('../threadline/A2ADeliveryTracker.js').A2ADeliveryTracker;
    requiredAck?: import('../threadline/requiredAckService.js').RequiredAckService;
    /** Honest-delivery verdict counters (spec §1) for the authed branch of /health. */
    relayVerdictCounters?: () => Record<string, number>;
    /** A2A inbound message-id ledger controller, shared with the relay consumer (server.ts). */
    inboundIdLedger?: import('../threadline/InboundIdLedger.js').InboundIdLedgerController;
    /** True while the listener daemon owns inbound relay handling. */
    inboundIdLedgerDaemonDeferred?: () => boolean;
    responseReviewGate?: import('../core/CoherenceGate.js').CoherenceGate;
    /** §D9.4b canary-battery driver (context-aware-outbound-review) — wired
     *  by server.ts alongside the response-review gate; the trigger route
     *  503s when absent or when the feature is dark. */
    reviewCanaryBattery?: import('../monitoring/ReviewCanaryBattery.js').ReviewCanaryBattery;
    messagingToneGate?: import('../core/MessagingToneGate.js').MessagingToneGate;
    outboundDedupGate?: import('../core/OutboundDedupGate.js').OutboundDedupGate;
    telemetryHeartbeat?: import('../monitoring/TelemetryHeartbeat.js').TelemetryHeartbeat;
    pasteManager?: import('../paste/PasteManager.js').PasteManager;
    featureRegistry?: import('../core/FeatureRegistry.js').FeatureRegistry;
    discoveryEvaluator?: import('../core/DiscoveryEvaluator.js').DiscoveryEvaluator;
    completionEvaluator?: import('../core/CompletionEvaluator.js').CompletionEvaluator;
    /** Live-user-channel-proof completion gate (§4) — refuses "done" without a verified artifact. */
    liveTestGate?: import('../core/LiveTestGate.js').LiveTestGate;
    liveTestGateMode?: import('../core/LiveTestGate.js').LiveTestGateMode;
    /** Live-user-channel-proof CAPSTONE runner wiring (§6/§7.5) — dev-gated + dark.
     *  A factory (not a pre-bound runner) so the route can wrap the request-built
     *  RealChannelDriver, sharing the gate's artifact store. Undefined when dark/unwired. */
    liveTestRunnerCtx?: LiveTestRunnerWiring;
    /** Skill Learning Sentinel (skill-learning-sentinel §3.10) — server.ts binds it via `setSkillLearningSentinel()` right after construction (off the constructor line); the option remains for tests and embedders. */
    skillLearningSentinel?: SkillLearningSentinelLike | null;
    unifiedTrust?: import('../threadline/UnifiedTrustWiring.js').UnifiedTrustSystem;
    liveConfig?: { set(path: string, value: unknown): void; get?<T>(path: string, def: T): T };
    /** Shared proxy coordinator (PresenceProxy ↔ PromiseBeacon ↔ /build heartbeat). */
    proxyCoordinator?: import('../monitoring/ProxyCoordinator.js').ProxyCoordinator;
    /** Integrated-Being shared-state ledger (v1). Null/undefined when disabled. */
    sharedStateLedger?: import('../core/SharedStateLedger.js').SharedStateLedger;
    /** Integrated-Being LedgerSessionRegistry (v2). Null/undefined when v2Enabled=false. */
    ledgerSessionRegistry?: import('../core/LedgerSessionRegistry.js').LedgerSessionRegistry;
    /** Worktree manager — parallel-dev isolation (PARALLEL-DEV-ISOLATION-SPEC.md). */
    worktreeManager?: WorktreeManager;
    /** Layer 1 of the Topic Intent Layer — per-topic confidence tracker. Null/undefined when disabled. */
    topicIntentStore?: TopicIntentStore;
    /** Layer 3 of the Topic Intent Layer — pre-send classifier. Same instance is used
     *  by the HTTP route AND the in-process outbound-gate caller in routes.ts. */
    topicIntentArcCheck?: import('../core/TopicIntentArcCheck.js').ArcCheck | null;
    /** Shared intelligence provider (subscription/REPL-pool) for the standards-conformance gate. */
    intelligence?: import('../core/types.js').IntelligenceProvider | null;
    llmQueue?: import('../monitoring/LlmQueue.js').LlmQueue;
    /** Usher signal store (rung 4) — the read-only pull surface for re-surface signals. */
    usherSignalStore?: import('../core/UsherSignalStore.js').UsherSignalStore | null;
    /** OIDC verification function for the GH-check endpoint (injected for testability). */
    oidcVerify?: (token: string) => Promise<{ repository: string; workflow_ref: string; ref: string }>;
    /** Enrolled GitHub repos allowed to call the GH-check endpoint. */
    oidcEnrolledRepos?: Array<{ owner: string; repo: string }>;
    /** UnjustifiedStopGate authority (PR3 — context-death spec). */
    unjustifiedStopGate?: import('../core/UnjustifiedStopGate.js').UnjustifiedStopGate;
    stopCheckShadowDraw?: () => boolean;
    /** CMT-2538 Jev-first stop-check shadow (dev-gated; never changes a stop decision). */
    stopCheckJevFirst?: { gateway: import('../core/JevFirstDecision.js').JevFirstDecision; getPoint: () => import('../core/JevFirstDecision.js').JevPoint };
    /** Stop-gate SQLite persistence (PR3). */
    stopGateDb?: import('../core/StopGateDb.js').StopGateDb;
    /** notify-on-stop Layer B — surfaces genuinely-stuck unattended stops. */
    stopNotifier?: import('../monitoring/StopNotifier.js').StopNotifier | null;
    /** Initiative tracker — persisted record of multi-phase long-running work. */
    initiativeTracker?: import('../core/InitiativeTracker.js').InitiativeTracker;
    /** Project-scope round runner (Phase 1b PR 3). */
    projectRoundRunner?: import('../core/ProjectRoundRunner.js').ProjectRoundRunner;
    /** Test/composition override for the zero-spend live codex quota reader.
     *  undefined → built from config (production); null → rollout-only. Tests
     *  inject a fake so no real `codex` subprocess ever spawns in a suite. */
    codexLiveUsageReader?: ((opts?: { codexHome?: string }) => Promise<
      import('../providers/adapters/openai-codex/observability/codexRateLimitReader.js').CodexUsageSnapshot | null
    >) | null;
    /** Test seams for feedback triage (docs/specs/feedback-triage-and-execution.md); production leaves undefined. */
    feedbackTriageDeps?: Partial<Pick<import('../feedback-factory/triage/FeedbackTriageService.js').FeedbackTriageServiceOptions,
      'secondOpinion' | 'quotaUsedPercent' | 'listMergedPrs' | 'sendToTopic' | 'raiseAttention' | 'clock'>>;
    /** Test seams for the feedback executor's external boundaries (git, GitHub, sandbox runtime, sessions); production leaves undefined. */
    feedbackExecuteDeps?: Partial<Pick<import('../feedback-factory/execute/FeedbackExecutorService.js').FeedbackExecutorServiceOptions,
      'git' | 'github' | 'runner' | 'deps' | 'sessions' | 'admission' | 'identityFacts' | 'commitIdentity' | 'clock' | 'sleep' | 'sessionWaitMs'>> & { homeDir?: string };
    /** Test seam for canonical stage-evidence resolution; production leaves undefined. */
    stageTransitionContextDependencies?: import('../core/StageTransitionContext.js').ProductionStageTransitionContextDependencies;
    /** Project drift checker (Phase 1b connect-the-dots). Optional —
     *  when omitted, POST /projects/:id/drift-check returns 503. */
    projectDriftChecker?: import('../core/ProjectDriftChecker.js').ProjectDriftChecker;
    /** Multi-machine heartbeat + claim-ownership support (Phase 1b PR 4). */
    machineHeartbeat?: {
      api: import('../core/MachineHeartbeat.js').MachineHeartbeat;
      config: { machineId: string };
    };
    /** SessionReaper — pressure-aware idle-session reaper (off/dry-run by
     *  default). Powers GET /sessions/reaper. */
    sessionReaper?: import('../monitoring/SessionReaper.js').SessionReaper;
    /** AgentWorktreeReaper — reclaims stale CLI worktrees. Powers
     *  GET /worktrees/agent-reaper. */
    agentWorktreeReaper?: import('../monitoring/AgentWorktreeReaper.js').AgentWorktreeReaper;
    diskSteward?: () => import('./diskStewardRoutes.js').DiskStewardRouteDeps | null;
    heldCopy?: () => import('./heldCopyRoutes.js').HeldCopyRouteDeps | null;
    /** Owned-repository registry (docs/specs/no-data-loss-on-machine-death.md §1.7): GET /repos. */
    ownedRepos?: () => import('./ownedRepoRoutes.js').OwnedRepoRouteDeps | null;
    /** Project Momentum complete union read (docs/specs/project-momentum-registry-additions.md §1); absent ⇒ the read route answers incomplete. */
    projectMomentumUnion?: () => import('../core/ProjectMomentumUnion.js').MomentumUnionRead;
    /** Project Momentum wait-check service (spec §4.2); absent while the feature is off. */
    projectMomentumWaitCheck?: import('../core/MomentumWaitCheckService.js').MomentumWaitCheckService;
    /** Project Momentum judge (spec §5); absent while the feature is off. */
    projectMomentumJudge?: import('../core/MomentumJudgeService.js').MomentumJudgeService;
    /** Project Momentum typed checks (spec §5.2); absent while the feature is off. */
    projectMomentumChecks?: import('../core/MomentumCheckService.js').MomentumCheckService;
    projectMomentumApplyWake?: (key: string, plan: import('../core/MomentumStopgapBridge.js').WakeRequestPlan) => { outcome: string };
    /** Project Momentum S12b's owner-wait and agent-fixable pass (acknowledgement routes); absent unless built. */
    projectMomentumOwnerFix?: import('../core/MomentumOwnerFixService.js').MomentumOwnerFixService;
    /** Project Momentum S12b version gate (every pool machine on the S12b build); absent: closed. */
    projectMomentumS12bGateOpen?: () => boolean;
    /** identity-security piece 2b: the owner record on this machine (GET /owner-record). */
    ownerRecord?: () => import('./ownerRecordRoutes.js').OwnerRecordRouteDeps | null;
    /** Work Board (docs/specs/work-board-asks.md): the runtime (null while off) and the seams it reads late. */
    workBoard?: () => import('../core/WorkBoardRuntime.js').WorkBoardRuntime | null;
    workBoardLate?: { ledgerNote: ((cardId: string, causeId: string) => void) | null; ownerPersonKey: (() => string | null) | null; displayName: ((personKey: string) => string) | null };
    /** ExternalHogSentinel — the external-hog zombie auto-kill sentinel (CMT-1901). Powers
     *  GET /external-hog + the PIN-gated arm/disarm routes. */
    externalHogSentinel?: import('../monitoring/ExternalHogSentinel.js').ExternalHogSentinel;
    /** OrphanedWorkSentinel — the silent-uncommitted-death backstop. Powers
     *  GET /orphaned-work. */
    orphanedWorkSentinel?: import('../monitoring/OrphanedWorkSentinel.js').OrphanedWorkSentinel;
    /** McpProcessReaper — reclaims leaked MCP-server children of dead/stale
     *  sessions. Powers GET /processes/mcp-reaper. */
    mcpProcessReaper?: import('../monitoring/McpProcessReaper.js').McpProcessReaper;
    /** CodexArmSessionSweeper — closes orphaned `instar-codex-arm-*` tmux
     *  sessions. Powers GET /codex-arm-sweeper. */
    codexArmSessionSweeper?: import('../monitoring/CodexArmSessionSweeper.js').CodexArmSessionSweeper;
    /** GeminiLoopRunner — multi-turn gemini loop-driver (need-gem-002). Powers
     *  POST + GET /gemini-loop/runs. */
    geminiLoopRunner?: import('../monitoring/GeminiLoopRunner.js').GeminiLoopRunner | null;
    /** SleepController — agent hard-sleep decision (Stage B). Powers GET /sleep. */
    sleepController?: import('../monitoring/SleepController.js').SleepController;
    /** AgentActivityState — shared idle signal bumped at the inbound chokepoint. */
    agentActivityState?: import('../monitoring/AgentActivityState.js').AgentActivityState;
    /** ReapLog — durable audit of every reap + skipped-reap (UNIFIED-SESSION-LIFECYCLE
     *  §P4). Powers GET /sessions/reap-log. */
    reapLog?: import('../monitoring/ReapLog.js').ReapLog;
    /** ResumeQueue + drainer (reap-notify spec R2.10) — /sessions/resume-queue*. */
    resumeQueue?: import('../monitoring/ResumeQueue.js').ResumeQueue | null;
    resumeDrainer?: import('../monitoring/ResumeQueueDrainer.js').ResumeQueueDrainer | null;
    autonomousLivenessReconciler?:
      | import('../monitoring/AutonomousLivenessReconciler.js').AutonomousLivenessReconciler
      | null;
    /** D3: late-bound reconciler (built at the queue's first successful acquire). Wins over the value above. */
    getAutonomousLivenessReconciler?: () =>
      | import('../monitoring/AutonomousLivenessReconciler.js').AutonomousLivenessReconciler
      | null;
    autonomousThroughputFloor?: import('../monitoring/AutonomousThroughputFloor.js').AutonomousThroughputFloor | null;
    /** Chief of Staff (docs/specs/chief-of-staff-topic.md §5): the check-in loop + action protocol, null where the dev-gated feature is off. */
    ownerNeedsCandidate?: import('./needsRoutes.js').NeedsDeps['ownerCardCandidate'];
    ownerNeedsWithdrawalJournalFor?: import('./needsRoutes.js').NeedsDeps['withdrawalJournalFor'];
    chiefOfStaffLoop?: import('../core/ChiefOfStaffLoop.js').ChiefOfStaffLoop | null;
    chiefOfStaffProtocol?: import('../core/ChiefOfStaffActionProtocol.js').ChiefOfStaffActionProtocol | null;
    /** Project apps (docs/specs/project-apps.md): late-bound runtime, null where the feature is off. */
    projectAppsRuntime?: () => import('./ProjectAppsRuntime.js').ProjectAppsRuntime | null;
    /** Project apps part 2 serving (docs/specs/project-apps-sandbox.md §3.6-3.7): late-bound, null until storage provides a source. */
    projectAppSandbox?: () => import('./ProjectAppSandbox.js').ProjectAppSandbox | null;
    /** Project apps part 2 storage + approvals (docs/specs/project-apps-sandbox.md §3.2-3.4): late-bound, null where custom apps are off. */
    projectAppCustom?: () => import('./ProjectAppCustomSource.js').ProjectAppCustomSource | null;
    /** F2 enforced-termination watchdog status getter (spec: enforced-termination-watchdog.md).
     *  Powers GET /autonomous/enforced-termination. Function-typed to avoid a class import. */
    enforcedTerminationStatus?: (() => unknown) | null;
    promiseStopHolds?: (topicId: number, createdAt: string) => boolean;
    /** Records operator stop instructions for the drainer's R2.6 validation. */
    operatorStopRecorder?: (topicId: number | null) => void;
    /** Records the time of an `/autonomous/stop-all` in memory (D1.3: the reconciler's future-run stop check). */
    stopAllRecorder?: () => void;
    /** SleepWakeDetector — timer-drift sleep detection with CPU-starvation guard.
     *  Powers GET /monitoring/sleep-wake (wake + suppression telemetry). */
    sleepWakeDetector?: import('../core/SleepWakeDetector.js').SleepWakeDetector;
    /** Threadline → Telegram bridge config — toggles + allow/deny list. */
    telegramBridgeConfig?: import('../threadline/TelegramBridgeConfig.js').TelegramBridgeConfig;
    /** Threadline → Telegram bridge — relay-only mirror of threadline messages. */
    telegramBridge?: import('../threadline/TelegramBridge.js').TelegramBridge;
    /** Threadline observability — read-only views over inbox/outbox/bindings. */
    threadlineObservability?: import('../threadline/ThreadlineObservability.js').ThreadlineObservability;
    /** CMT-567: shared deps for the "open this" LLM topic-name + summary brief. */
    briefDeps?: import('../threadline/openConversationBrief.js').BriefDeps;
    /** TaskFlow registry — durable multi-step job records (OpenClaw import). */
    taskFlowRegistry?: import('../tasks/TaskFlowRegistry.js').TaskFlowRegistry;
    /** ThreadlineFlowBridge — resumes flows on cross-agent-callback inbound. */
    threadlineFlowBridge?: import('../tasks/ThreadlineFlowBridge.js').ThreadlineFlowBridge;
  }) {
    this.config = options.config;
    this.dashboardSessionStore = new DashboardSessionStore(
      (this.config as { security?: { dashboardScopedToken?: Record<string, number> } }).security?.dashboardScopedToken,
    );
    setDashboardSessionFamilyLookup((token) => this.dashboardSessionStore.familyIdForToken(token));
    // SEC-045: scheduled sweep so a dst_ family's streams close at its absolute deadline without
    // waiting for the next unlock to run prune(). Cheap no-op on an empty store; unref'd so it never
    // holds the event loop open.
    this.dashboardSessionPruneTimer = setInterval(timedTick('AgentServer:dashboardSessionPruneTimer', () => {
      try { this.dashboardSessionStore.prune(); } catch { /* @silent-fallback-ok: housekeeping sweep is best-effort */ }
    }), 60_000);
    this.dashboardSessionPruneTimer.unref?.();
    this.transcriptCheckpointTick = options.transcriptCheckpointTick ?? null;
    // Read both snapshots only after the current PIN policy and its generation are known.
    const persistence = {
      stateDir: options.config.stateDir,
      machine: options.meshSelfId ?? options.coordinator?.identity?.machineId ?? os.hostname(),
      pinMark: () => this.currentDashboardPinMark(),
    };
    this.syncDashboardPinVersion();
    this.dashboardOperatorSessions = new DashboardOperatorSessionStore({ persistence });
    this.everydayCardProofs = new PhoneDesktopSessionStore(Date.now, 15 * 60_000, 32, 0, persistence);
    this.subscriptionLoginLedger = options.subscriptionLoginLedger ?? null;
    this.subscriptionEmailBarrier = options.subscriptionEmailBarrier ?? null;
    this.meshBindActive = options.meshBindActive ?? false;
    this.telegramAdapter = options.telegram ?? null;
    this.skillLearningSentinel = options.skillLearningSentinel ?? null;
    this.localAttention = this.telegramAdapter ? null : new LocalAttentionItems(options.config.stateDir);
    this.slackAdapter = options.slack ?? null;
    this.startTime = new Date();
    this.sessionManager = options.sessionManager;
    if (options.topicProfile) {
      const { resolver } = options.topicProfile;
      this.sessionManager.setCodexRunningModelProfile?.(session => {
        const slack = session.slackChannelId ?? options.slack?.getChannelForSession?.(session.tmuxSession);
        let topicKey = session.telegramTopicId ?? (slack ? `slack:${slack}` : undefined)
          ?? options.telegram?.getTopicForSession?.(session.tmuxSession);
        if (topicKey == null) {
          const app = this.appConversations ?? options.appConversations;
          const alias = app?.channels.getChannelForSession(session.tmuxSession);
          const conversation = alias && /^-?\d+$/.test(alias) ? app?.deps.registry.resolve(Number(alias)) : null;
          if (conversation?.platform === 'app') topicKey = `app:${conversation.conversationKey}`;
        }
        if (topicKey == null) return undefined;
        const profile = resolver.preview(topicKey);
        return profile.framework === CODEX_CLI_FRAMEWORK ? profile.model : undefined;
      });
    }
    this.streamTicketStore = options.streamTicketStore;
    this.poolStreamAllowRemoteInput = options.poolStreamAllowRemoteInput ?? false;
    this.poolStreamConnector = options.poolStreamConnector;
    this.poolLink = options.poolLink ?? undefined;
    this.poolPollCache = options.poolPollCache ?? undefined;
    this.meshSelfId = options.meshSelfId ?? undefined;
    {
      const self = () => options.meshSelfId ?? options.coordinator?.identity?.machineId ?? 'this-machine';
      const lead = options.coordinator?.enabled ? options.coordinator : null;
      const readers = new ChannelReaders({ stateDir: options.config.stateDir, appStore: () => this.getAppConversationStore() });
      this.ownerRelease = new OwnerRelease({
        stateDir: options.config.stateDir, self,
        readMessage: ownerMessageReader({ readLocal: readers.readLocal, ownerId: () => options.telegram?.getLearningOwner() }),
        holder: () => {
          if (!lead || lead.holdsLease()) return self();
          const holder = lead.getSyncStatus().leaseHolder ?? null;
          return holder === self() ? null : holder; // named in the lease and not holding it now: decides nothing
        },
        decidesSinceMs: () => (lead ? lead.leaseAcquiredAtMs() ?? Date.now() : null),
        askHolder: options.meshSignedRead ? async (machineId, request, session) => {
          const answer = await options.meshSignedRead!(machineId, { type: 'owner-release', request, session }, 10_000);
          return answer.ok ? answer.result : undefined;
        } : null,
      });
    }
    this.docPoolRegistry = options.machinePoolRegistry ?? null;
    this.deliverA2aToMachine = options.deliverA2aToMachine;
    this.state = options.state;
    this.hookEventReceiver = options.hookEventReceiver ?? undefined;
    this.toneGate = options.messagingToneGate ?? null;
    // A rejected async route handler answers 500 through errorHandler instead of
    // reaching the process-level crash policy (2026-11-29 Studio crash, asyncRouteErrors.ts).
    installAsyncRouteErrorForwarding();
    this.app = express();
    // SEC-118-R1: an error answer to a request whose body was never read closes the connection
    // instead of draining the rest (mounted first so every refusal is covered).
    this.app.use(closeUnreadBodyOnError());
    // Before everything that answers, so that it is the last to touch the finished bytes.
    this.app.use(packedJsonAnswers);
    // Route-start record (CMT-2919): every request's start and finish, one positioned write each into a
    // fixed-size file readable from outside while the server is stalled and after a restart. Mounted
    // second, before auth, body parsing and every route, so a stall anywhere after it names its request.
    // It writes only static route templates from this app's own route table, or ':unknown' (Identity
    // hold 62ae0d55), and never does synchronous file I/O on the request path (at most two positioned
    // writes outstanding). On unless monitoring.routeStartRecord is false; a failed write turns it off
    // for this process, reported once, and a write stuck past five seconds is reported once.
    if ((options.config as { monitoring?: { routeStartRecord?: boolean } }).monitoring?.routeStartRecord !== false) {
      // The route table, built once from the app's router stack and rebuilt only if the number of
      // top-level layers changes (a route mounted after the first request).
      let routeIndex: RouteTemplateIndex | null = null;
      let routeIndexLayers = -1;
      const currentRouteIndex = (): RouteTemplateIndex | null => {
        const stack = (this.app as unknown as { _router?: { stack?: unknown[] } })._router?.stack;
        const layers = Array.isArray(stack) ? stack.length : 0;
        if (layers !== routeIndexLayers) {
          routeIndex = buildRouteTemplateIndex(this.app as unknown as Parameters<typeof buildRouteTemplateIndex>[0]);
          routeIndexLayers = layers;
        }
        return routeIndex;
      };
      // In memory only (Identity hold 8c3aa6b8): these run on the request path or in a write
      // callback while the state disk may be the thing stalled, so they must do no synchronous
      // file I/O. report() writes degradations.json and a console line synchronously.
      const report = (reason: string) => DegradationReporter.getInstance().noteInMemory({
        feature: 'RouteStartRecord',
        primary: 'Record each request start and finish in state/route-starts.log',
        fallback: 'No route-start record until the next restart; the in-memory request trace still runs',
        reason,
        impact: 'A stall on this machine cannot be matched to the route that began it from outside the server',
      });
      // Pages whose path segment is the credential: nothing after the prefix is ever written.
      const capabilityPrefixes = [...PRE_AUTH_PAGE_PREFIXES, '/view/'];
      const record = new RouteStartRecord({
        dir: path.join(options.config.stateDir, 'state'),
        capabilityPrefixes,
        routeIndex: currentRouteIndex,
        onFailure: (error) => report(error instanceof Error ? error.message : String(error)),
        onStall: (info) => report(`a write to state/route-starts.log has been outstanding ${Math.round(info.outstandingMs)} ms (${info.inFlight} in flight, ${info.queued} queued); the state disk may be stalled`),
      });
      this.routeStartRecord = record;
      // The same measurement, summed by the hour for the routes the apps use (AppWaitRecord.ts).
      const appWaits = this.appWaits = new AppWaitRecord(path.join(options.config.stateDir, 'state', APP_WAITS_DIR));
      this.app.use((req, res, next) => {
        const started = performance.now();
        // req.path: the parsed path that auth and the router use (an absolute-form URL keeps its host in req.url).
        const id = record.start(req.method, req.path);
        const appPath = isAppPath(req.path) ? req.path : null; // read now: a nested router shortens req.path
        if (id || appPath) {
          let done = false;
          const end = (detail: number | 'closed') => {
            if (done) return;
            done = true;
            const ms = performance.now() - started;
            if (id) record.finish(id, detail, ms);
            if (appPath) appWaits.note({ pattern: routePattern(req.method, appPath, capabilityPrefixes, currentRouteIndex()), caller: appWaitCaller(req, res), ms, hungUp: detail === 'closed', contentType: res.getHeader('content-type') });
          };
          res.once('finish', () => end(res.statusCode));
          res.once('close', () => end('closed'));
        }
        next();
      });
    }
    // takeover-ready-pool R1 (boot claim safety): Instar's response marker on EVERY response,
    // errors included, so a peer probing this machine can tell "this machine's Instar answered"
    // from a tunnel edge or any other server. A fingerprint bound to the machine id, not the id.
    {
      let marker: string | null | undefined;
      const markerFor = (): string | null => {
        if (marker !== undefined && marker !== null) return marker;
        const id = options.meshSelfId ?? options.coordinator?.identity?.machineId ?? null;
        marker = id ? instarMachineMarker(id) : null;
        return marker;
      };
      this.app.use((_req, res, next) => {
        const m = markerFor();
        if (m) res.setHeader(INSTAR_MACHINE_HEADER, m);
        next();
      });
    }

    // Middleware
    // Claim observation has a much smaller privacy/cost boundary than the
    // general API. Parse it under 96 KiB before the broad server parser.
    // Mobile device keys sign the exact request bytes: every JSON parser keeps them (req.rawBody).
    const keepRawBody = (req: unknown, _res: unknown, buf: Buffer) => { (req as { rawBody?: Buffer }).rawBody = buf; };
    // SEC-103: one credential check (before any body is read) for every parser above 64 KB.
    const bodyBudgetDeps: BodyBudgetDeps = {
      authToken: () => this.config.authToken,
      dashboardSessionValid: (token) => this.acceptsDashboardSession(token),
      memorySessionValid: options.memoryPrivacy ? (token) => options.memoryPrivacy!.sessionForToken(token) !== null : undefined,
      activeDevice: (id) => this.mobilePairing?.enabled() === true && this.mobilePairing.devices.get(id)?.status === 'active',
      // SEC-118: a device id unlocks the large budget only on a device route that takes a body.
      deviceRouteTakesBody: (method, reqPath) => deviceRouteTakesBody(method, reqPath),
      activeMachine: (id) => this.machineRouteContext?.authDeps.identityManager.loadRegistry().machines[id]?.status === 'active',
      selfMachineId: () => options.meshSelfId ?? options.coordinator?.identity?.machineId ?? null,
      verify: keepRawBody,
    };
    this.app.use('/completion-claim/observe', boundedBody(96 * 1024, express.json({ limit: '96kb', verify: keepRawBody })));
    // Keep the privacy header even when authentication or JSON parsing refuses the request.
    this.app.use('/work/discover', (_req, res, next) => {
      res.set('Cache-Control', 'no-store');
      next();
    });
    this.app.use('/work/discover', boundedBody(4 * 1024, express.json({ limit: '4kb', verify: keepRawBody })));
    // Threadline MCP over local HTTP (threadline-mcp-local-http D1): its own
    // small parser, before the broad 12 MB one.
    this.app.use('/mcp/threadline', boundedBody(256 * 1024, express.json({ limit: '256kb' })));
    // PostCompact record route (context-budget-layered-summaries §14 body cap):
    // the hook reads at most 2 MiB of stdin; the store keeps at most 512 KiB.
    this.app.use('/hooks/post-compact', credentialAwareJsonParser({ ...bodyBudgetDeps, verify: undefined }, 2 * 1024 * 1024));
    // Native hook events: admission (loopback, no forwarding headers, bearer,
    // Content-Length ≤ 4 MB) runs BEFORE any body is read, then the route's own
    // 4 MB parser — both ahead of the global parser, which runs before
    // authMiddleware and would otherwise parse a large unauthenticated body.
    // The handler itself stays in the normal routes (after auth/timeout/CORS).
    this.nativeHookIngest = new NativeHookEventIngest({ getAuthToken: () => this.config.authToken });
    this.app.use(NATIVE_HOOK_EVENTS_PATH, this.nativeHookIngest.admissionGuard(), this.nativeHookIngest.bodyParser());
    // Public pairing redeem (docs/specs/mobile-pairing-link.md): a tiny body, parsed first.
    this.app.use('/mobile/pairing-codes/redeem', boundedBody(4 * 1024, express.json({ limit: '4kb', verify: keepRawBody })));
    // The Mac app's first owner device (docs/specs/mac-app-creates-agent.md §A): public, so a tiny body.
    this.app.use('/mobile/local-owner-device', boundedBody(4 * 1024, express.json({ limit: '4kb' })));
    // Public organization routes (org-members-and-keepers §A, §D): small bodies only.
    this.app.use('/org/checkin', boundedBody(4 * 1024, express.json({ limit: '4kb' })));
    this.app.use('/org/pack/propose', boundedBody(80 * 1024, express.json({ limit: '80kb' })));
    // Round 10, Bounded Blast Radius: the description split route's body is capped before it is read or parsed. A split
    // must fit one journal record anyway (splitRecordFits), and JSON escapes its parts the same way in the request as in the
    // journal line, so the journal entry limit plus 4 KB of envelope bounds every acceptable request.
    this.app.use('/github/pr-description/split', boundedBody(PR_DESCRIPTION_SPLIT_MAX_BODY_BYTES, express.json({ limit: PR_DESCRIPTION_SPLIT_MAX_BODY_BYTES })));
    // A recovery copy at its limit (org-recovery-copy §A); raw body kept for the device signature.
    this.app.use('/mobile/org/recover', credentialAwareJsonParser(bodyBudgetDeps, 32 * 1024 * 1024));
    // Media chunks (mobile-native-chat-media §4.10): the signature covers the raw chunk bytes.
    this.app.use('/mobile/media/uploads', boundedBody(1024 * 1024, express.raw({ type: 'application/octet-stream', limit: '1mb', verify: keepRawBody }), 'application/octet-stream'));
    // A setup session's key: plain text, so a JSON slip can't put part of it in a parse-error log.
    this.app.post(/^\/recommended-services\/[a-z][a-z0-9-]{0,63}\/key$/, boundedBody(8 * 1024, express.text({ type: 'text/plain', limit: '8kb' }), 'text/plain'));
    // Graph peer storage ingress has independent vault credentials and member
    // signatures, admitted before reading a separately bounded transport body.
    if (options.conversationGraphReplicationRuntime) this.app.use('/internal/conversation-graph',
      options.conversationGraphReplicationRuntime.admissionGuard(), express.json({limit:'4mb'}), options.conversationGraphReplicationRuntime.router);
    if(options.conversationGraphDefault){
      const owned=options.conversationGraphDefault;
      this.app.use('/internal/conversation-graph-bootstrap',owned.admissionGuard(),express.json({limit:'256kb'}));this.app.use(owned.router);
      if(!options.conversationGraphReplicationRuntime)this.app.use('/internal/conversation-graph',(req,res,next)=>{
        const runtime=owned.runtime;if(!runtime)return void res.status(503).json({code:'graph-peer-initialization-pending'});
        runtime.admissionGuard()(req,res,()=>express.json({limit:'4mb'})(req,res,()=>runtime.router(req,res,next)));
      });
    }
    // SEC-103: the general parser reads 12 MB only for a caller with a credential it can check
    // before the body; a public peer route gets 2 MB, anyone else 64 KB (src/server/bodyBudget.ts).
    this.app.use(credentialAwareJsonParser(bodyBudgetDeps));
    this.app.locals.stateDir = options.config.stateDir;
    this.app.use(duplicateResponseGuard);
    this.app.use(corsMiddleware);

    // Project app wrapper + frame (project-apps-sandbox §3.6): the request's own origin, only when it is
    // one of this agent's known addresses (its own port locally, the tunnel, the named tunnel host,
    // own Tailscale/Cloudflare names). dashboardSecurityHeaders reads it from app.locals.
    this.projectAppOriginDeps = {
      knownHttpsHosts: () => [projectAppHostOf(options.tunnel?.url ?? null), options.config.tunnel?.hostname ?? null],
      acceptsOwnName: (host: string) => this.mobilePairing?.ownNames?.accepts(host) === true,
    };
    this.app.locals.projectAppOrigin = (req: Request) => resolveProjectAppOrigin(req, this.projectAppOriginDeps);
    // Dashboard security headers — set before static serving so they apply to all dashboard responses
    this.app.use(dashboardSecurityHeaders);

    // PIN-only desktop access requires a durable guess budget. Construct it
    // before any dashboard unlock can mint an operator session.
    this.pinShare = options.pinShare ?? null;
    try {
      const pinShareRef = this.pinShare;
      this.pinAttemptStore = new PinAttemptStore({ stateDir: options.config.stateDir, strictGlobal: () => pinShareRef?.state().enabled === true });
    } catch (err) {
      // @silent-fallback-ok — the warning is visible and desktop admission stays dark without a durable PIN budget.
      console.warn('[instar] PIN attempt store unavailable; remote desktop stays dark:', err);
      this.pinAttemptStore = null;
    }

    // Dashboard static files — served BEFORE auth middleware so the page loads
    // without a token. Auth happens via WebSocket/API calls from the page itself.
    const dashboardDir = this.resolveDashboardDir();
    // #1441 — dashboard statics must revalidate every load so a deploy can't pair a
    // fresh index.html with a stale glance.js. Header logic lives in
    // dashboardCacheControl / DASHBOARD_STATIC_OPTIONS (middleware.ts), exercised by
    // the same object in the integration test (no wiring drift).
    // /dashboard opens the console; the legacy page lives at /dashboard/legacy, and any
    // /dashboard?… deep link opens there (docs/specs/dashboard-console-default-and-pair-page.md).
    mountDashboardEntryRoutes(this.app, { dashboardDir });
    // The pairing code page: its own strict policy, files outside the static mount (§3.2, §3.5).
    mountPairPage(this.app, { pairDir: resolvePairDir() });
    this.app.get('/dashboard/desktop.html', (_req, res) => {
      dashboardCacheControl(res);
      const label = this.directDesktopAccess?.targetInfo().label ?? 'this machine';
      const escaped = label.replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
      })[character] ?? character);
      const html = fs.readFileSync(path.join(dashboardDir, 'desktop.html'), 'utf8')
        .replace('__INSTAR_DESKTOP_TARGET_NAME__', escaped)
        .replaceAll('__INSTAR_DESKTOP_ASSET_VERSION__',
          createHash('sha256')
            .update(fs.readFileSync(path.join(dashboardDir, 'desktop.js')))
            .update(fs.readFileSync(path.join(dashboardDir, 'desktop-setup.js')))
            .update(fs.readFileSync(path.join(dashboardDir, 'desktop.css')))
            .digest('hex').slice(0, 16));
      res.setHeader('Cache-Control', 'no-store');
      res.type('html').send(html);
    });
    this.app.get('/dashboard/desktop.js', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(path.join(dashboardDir, 'desktop.js'), { cacheControl: false });
    });
    this.app.get('/dashboard/desktop-setup.js', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(path.join(dashboardDir, 'desktop-setup.js'), { cacheControl: false });
    });
    this.app.get('/dashboard/desktop.css', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(path.join(dashboardDir, 'desktop.css'), { cacheControl: false });
    });
    // The preview console (work in progress, published without a merge) mounts
    // before the packaged dashboard so its fixed address is never shadowed.
    mountDashboardPreview(this.app, options.config.stateDir);
    this.app.use('/dashboard', express.static(dashboardDir, DASHBOARD_STATIC_OPTIONS));

    // PIN-based dashboard unlock — exchanges a short PIN for the auth token.
    // Placed before auth middleware so the dashboard can call it without a token.
    // Route is registered unconditionally so it works even when dashboardPin is
    // generated after AgentServer construction (first-boot timing issue).
    // Config values are checked at request time via this.config which may be
    // updated by LiveConfig/PostUpdateMigrator after construction.
    // SEC-170: the unknown-browser cap is this machine's share of the agent's 20 (20 when the switch is off).
    const globalPinCap = (): number => this.pinShare?.share() ?? GLOBAL_PIN_MAX_ATTEMPTS;
    const configRef = this.config;

    // SEC-002: per-client throttle + known-browser (cookie) bypass + hard cap + owner alert.
    // Ships ON; `security.pinThrottle.enabled: false` restores the legacy limiter exactly.
    const pinThrottleCfg = configRef.security?.pinThrottle;
    // identity-security-piece1c: the throttle is always on. The old off switch is ignored (nothing
    // sets it) and reported once, so a stale setting can never weaken PIN protection.
    const pinThrottle: PinThrottle = new PinThrottle(pinThrottleCfg);
    if (pinThrottleCfg?.enabled === false) {
      DegradationReporter.getInstance().report({ feature: 'DashboardPin.throttleSetting',
        primary: 'PIN guessing limits as configured', fallback: 'security.pinThrottle.enabled: false is ignored; the limits stay on',
        reason: 'the legacy off switch was found in this agent\'s config', impact: 'None: PIN guessing limits stay on.', internalOnly: true });
    }
    const markerTtlMs = pinThrottleCfg?.markerTtlMs ?? 30 * 24 * 60 * 60 * 1000;
    const tunnelHostForPin = (): string | null => {
      try { return options.tunnel?.url ? new URL(options.tunnel.url).host : null; } catch { return null; } // @silent-fallback-ok — an unparseable tunnel URL means there is no own-name tunnel host
    };
    const viaOwnNameForPin = (host: string): boolean => {
      if (this.mobilePairing?.ownNames?.accepts(host)) return true;
      const th = tunnelHostForPin();
      return !!th && host === th;
    };
    const readPinMarker = (req: Request): string | null => {
      if (!pinThrottle || !configRef.authToken) return null;
      const raw = String(req.headers.cookie ?? '');
      const hit = raw.split(';').map((c) => c.trim()).find((c) => c.startsWith(PIN_MARKER_COOKIE + '='));
      if (!hit) return null;
      // decodeURIComponent throws URIError on a malformed %-escape; a crafted cookie must never 500
      // the unlock route. Treat any unparseable cookie as no marker (unmarked).
      let value: string;
      try { value = decodeURIComponent(hit.slice(PIN_MARKER_COOKIE.length + 1)); } catch { return null; } // @silent-fallback-ok — a malformed cookie is treated as no marker, never a 500
      return verifyPinMarker(configRef.authToken, value, Date.now());
    };

    // identity-security-piece1c: the public PIN budget, shared by sign-in and step-up (both are
    // reachable without a bearer). Synchronous: admission, compare and charge happen with no await
    // between them. One context per request; the route compares the PIN itself.
    type PublicPinCtx = { ip: string; markerId: string | null; isLocalDirect: boolean; localUnmarked: boolean };
    // Checked on the raw address, before normalizePinSource (which turns ::1 into a /64 key).
    const isLoopbackSource = (a: string): boolean => a === '::1' || a.startsWith('127.') || a.startsWith('::ffff:127.') || a === 'v6/0:0:0:0';
    const publicPinContext = (req: Request): PublicPinCtx => {
      const host = String(req.headers.host ?? '');
      const isLocalDirect = ownLoopbackHost(req, host, configRef.port);
      const raw = callerAddress(req, viaOwnNameForPin(host));
      // A loopback request that is not the machine itself and carries no own-tunnel client header is
      // unattributable (localtunnel, relays): charged to the global budget only, never to a shared key.
      // A same-network arrival (identity A4) is never loopback; its address is already rewritten to sn:<addr>.
      const ip = mayBeLocalArrival(req) && !isLocalDirect && isLoopbackSource(raw) ? UNATTRIBUTED_PIN_SOURCE : normalizePinSource(raw);
      const markerId = readPinMarker(req);
      return { ip, markerId, isLocalDirect, localUnmarked: isLocalDirect && !markerId };
    };
    // SEC-135: admission, failure and success are decided here once and shared by sign-in, step-up
    // and the confirm-page verifier (ctx.publicPin.verify), so the limits cannot drift apart.
    // Sign-in and step-up render their own answers (publicPinAdmit); the confirm route renders its own.
    type PublicPinAdmission = { ok: true } | { ok: false; limit: 'local' | 'throttle' | 'durable'; retryAfterSeconds: number };
    const publicPinAdmission = (c: PublicPinCtx, now: number): PublicPinAdmission => {
      if (c.localUnmarked && localPinBlocked(now)) return { ok: false, limit: 'local', retryAfterSeconds: Math.ceil(LOCAL_PIN_WINDOW_MS / 1000) };
      if (c.isLocalDirect && !c.markerId) return { ok: true };
      const decision = pinThrottle.consult(c.ip, c.markerId, now);
      if (!decision.allow) return { ok: false, limit: 'throttle', retryAfterSeconds: decision.retryAfterSeconds as number };
      if (!c.isLocalDirect && !c.markerId) {
        // Durable cross-restart backstops, never applied to a known browser: the real client's own
        // budget, and the shared unmarked budget (a restart no longer resets it).
        if ((c.ip && this.pinAttemptStore?.blocked(c.ip)) || this.pinAttemptStore?.blocked(GLOBAL_PIN_KEY, globalPinCap())) {
          return { ok: false, limit: 'durable', retryAfterSeconds: this.pinAttemptStore?.windowSeconds ?? 300 };
        }
      }
      return { ok: true };
    };
    // SEC-170 §5: with a small share a few typos can spend it, so a spent share alone is not called an
    // attack. It alerts when the share was spent by more than one source, or spent in two windows in a row.
    const SHARE_WINDOW_MS = 5 * 60 * 1000;
    let shareWindowStart = 0;
    let shareSources = new Set<string>();
    let lastShareSpentWindow = -1;
    let lastShareAlertAt = -Infinity;
    const noteShareSource = (ip: string, now: number): void => {
      if (now - shareWindowStart >= SHARE_WINDOW_MS) { shareWindowStart = now; shareSources = new Set(); }
      if (shareSources.size < 64) shareSources.add(ip || 'unattributed');
    };
    const shareSpentIsAttack = (ip: string, now: number): boolean => {
      noteShareSource(ip, now);
      const window = Math.floor(now / SHARE_WINDOW_MS);
      const twoInARow = lastShareSpentWindow === window - 1;
      lastShareSpentWindow = window;
      return shareSources.size > 1 || twoInARow;
    };
    /** True when the attempt may reach the compare; otherwise the 429 is already sent. */
    const publicPinAdmit = (c: PublicPinCtx, res: Response, now: number): boolean => {
      const admission = publicPinAdmission(c, now);
      if (admission.ok) return true;
      if (admission.limit === 'local') {
        res.status(429).json({
          error: 'Too many wrong PINs from this machine. Use a browser you have unlocked before or the paired phone app, or try again in a few minutes.',
          retryAfterSeconds: admission.retryAfterSeconds,
        });
      } else if (admission.limit === 'throttle') {
        res.status(429).json({ error: 'Too many PIN attempts. Try again later.', retryAfterSeconds: admission.retryAfterSeconds });
      } else {
        res.status(429).json({ error: this.pinAttemptStore?.pausedAfterCorruptLoad
          ? 'PIN sign-in is paused for a few minutes. Use a browser you have signed in with before, your phone, or this computer.'
          : 'Too many attempts. Try again later.', code: this.pinAttemptStore?.pausedAfterCorruptLoad ? 'pin-paused' : undefined });
      }
      return false;
    };
    /**
     * Charge one wrong PIN. Every durable key it counts against (the caller's class budget plus any
     * `extra` key, e.g. an approval link's per-request key) is written in ONE store write. Returns
     * each charged key's attempts remaining (empty when there is no store).
     */
    const publicPinFailure = (c: PublicPinCtx, now: number, extra: ReadonlyArray<{ key: string; max?: number }> = []): Map<string, number> => {
      const keys: Array<{ key: string; max?: number }> = [];
      let bruteForceAlert = false;
      if (!c.isLocalDirect || c.markerId) {
        bruteForceAlert = !!pinThrottle.recordFailure(c.ip, c.markerId, now).alert;
        if (!c.isLocalDirect && !c.markerId) {
          if (c.ip) keys.push({ key: c.ip });
          noteShareSource(c.ip, now);
          keys.push({ key: GLOBAL_PIN_KEY, max: globalPinCap() });
        }
      }
      if (c.localUnmarked && this.pinAttemptStore) keys.push({ key: LOCAL_PIN_KEY, max: LOCAL_PIN_MAX_FAILURES });
      keys.push(...extra);
      const remaining = this.pinAttemptStore ? this.pinAttemptStore.recordFailures(keys) : new Map<string, number>();
      const shareAlert = remaining.get(GLOBAL_PIN_KEY) === 0
        && this.pinShare?.state().enabled
        && shareSpentIsAttack(c.ip, now)
        && now - lastShareAlertAt >= 30 * 60 * 1000;
      if (shareAlert) lastShareAlertAt = now;
      if (bruteForceAlert || shareAlert) {
        // Plain-words owner alert, downstream of the self-healing cap (Self-Heal Before Notify).
        DegradationReporter.getInstance().report({
          feature: 'DashboardPin.bruteForce',
          primary: 'An attack on the dashboard PIN is under way',
          fallback: 'Unknown browsers are being refused by the hard cap; a known browser or the paired phone app still works',
          reason: 'Sustained wrong-PIN guessing drained the unknown-source cap',
          impact: 'To unlock, use a browser you have unlocked before, or the paired phone app.',
        });
      }
      const localCapReached = c.localUnmarked && (this.pinAttemptStore ? (remaining.get(LOCAL_PIN_KEY) ?? 1) <= 0 : recordLocalPinFailureInMemory(now));
      if (localCapReached && now - lastLocalPinAlertAt >= LOCAL_PIN_ALERT_COOLDOWN_MS) {
        lastLocalPinAlertAt = now;
        DegradationReporter.getInstance().report({
          feature: 'DashboardPin.localGuessing',
          primary: 'Repeated wrong PINs are being entered from this machine itself',
          fallback: 'PIN entry from this machine is paused for a few minutes; a browser you have unlocked before still works',
          reason: `${LOCAL_PIN_MAX_FAILURES} wrong PINs from an unknown local caller within the window`,
          impact: 'If this was not you, a program on this machine may be trying to guess your PIN. Your PIN was not accepted.',
        });
      }
      return remaining;
    };
    /** A correct PIN clears only this source's own counters, never a shared budget. */
    const publicPinSuccess = (c: PublicPinCtx): void => {
      pinThrottle.recordSuccess(c.ip, c.markerId);
      if (c.ip) this.pinAttemptStore?.recordSuccess(c.ip);
    };
    /**
     * The PIN sign-in compares against, read the way sign-in reads it (the durable owner credential
     * when that policy is in use, else the config). 'unreadable' when the credential read failed.
     */
    const readCurrentPin = (): string | null | 'unreadable' => {
      if (this.usesDurableGraphOwnerPolicy()) {
        try { configRef.dashboardPin = readConversationGraphOwnerCredential({ stateDir: this.config.stateDir, forceFileKey: this.config.secrets?.forceFileKey }) ?? undefined; }
        catch { return 'unreadable'; } // @silent-fallback-ok — the caller answers 503; nothing is compared
      }
      return configRef.dashboardPin || null;
    };

    // One rule for whether this connection may unlock, shared by the unlock route
    // and the check the console makes BEFORE it shows a PIN box (a box the server
    // will refuse is never shown; the console offers the secure address instead).
    const unlockRefusedHere = (req: Request): boolean =>
      dashboardUnlockRefused(Boolean(this.directDesktopAccess), req.secure, req.socket.remoteAddress, req.headers['x-forwarded-proto']);
    this.app.get('/dashboard/unlock-check', (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      if (!unlockRefusedHere(req)) { res.json({ accepted: true }); return; }
      // The tunnel address only gives a way back to this same PIN-gated page.
      res.json({
        accepted: false,
        reason: 'Your PIN can only be typed over a secure connection, and this address is not one.',
        secureUrl: options.tunnel?.url ?? null,
      });
    });

    // SEC-070 local-guess budget: durable when the attempt store is available, else in memory.
    const LOCAL_PIN_KEY = 'local-direct-unmarked';
    const LOCAL_PIN_MAX_FAILURES = 10;
    const LOCAL_PIN_WINDOW_MS = 5 * 60 * 1000;
    let localPinMem = { count: 0, resetAt: 0 };
    const localPinBlocked = (now: number): boolean => {
      if (this.pinAttemptStore) return this.pinAttemptStore.blocked(LOCAL_PIN_KEY, LOCAL_PIN_MAX_FAILURES);
      return now <= localPinMem.resetAt && localPinMem.count >= LOCAL_PIN_MAX_FAILURES;
    };
    /** Records one local failure when there is no durable store; true when it reached the cap (alert once). */
    const recordLocalPinFailureInMemory = (now: number): boolean => {
      if (now > localPinMem.resetAt) localPinMem = { count: 0, resetAt: now + LOCAL_PIN_WINDOW_MS };
      localPinMem.count++;
      return localPinMem.count === LOCAL_PIN_MAX_FAILURES;
    };
    const LOCAL_PIN_ALERT_COOLDOWN_MS = 30 * 60 * 1000;
    let lastLocalPinAlertAt = -Infinity;

    // SEC-135 (docs/specs/sec135-approval-link-guess-bound.md §1-2): one synchronous verifier for the
    // recommended-services confirm page, on sign-in's own limits. No await anywhere in it, so parallel
    // requests (sign-in or confirm) cannot pass a limit together.
    const requestKeyMem = new Map<string, { count: number; resetAt: number }>();
    const memRequestBlocked = (key: string, now: number): boolean => {
      const e = requestKeyMem.get(key);
      if (e && now > e.resetAt) { requestKeyMem.delete(key); return false; }
      return !!e && e.count >= PUBLIC_PIN_REQUEST_MAX;
    };
    const memRequestCharge = (key: string, now: number): void => {
      let e = requestKeyMem.get(key);
      if (!e || now > e.resetAt) { e = { count: 0, resetAt: now + LOCAL_PIN_WINDOW_MS }; requestKeyMem.set(key, e); }
      e.count++;
      if (requestKeyMem.size > 4096) { const oldest = requestKeyMem.keys().next().value; if (oldest !== undefined) requestKeyMem.delete(oldest); }
    };
    /** Whether the strangers' shared aggregate is used up right now (read-only). */
    const publicAggregateFull = (now: number): boolean =>
      pinThrottle.consult(UNATTRIBUTED_PIN_SOURCE, null, now).reason === 'global-cap'
      || this.pinAttemptStore?.blocked(GLOBAL_PIN_KEY, globalPinCap()) === true;
    const publicPinVerify = (req: Request, candidate: unknown, opts: { requestKey: string; alertKey?: string }): PublicPinVerdict => {
      if (unlockRefusedHere(req)) return { ok: false, reason: 'insecure-connection' };
      const current = readCurrentPin();
      if (current === 'unreadable' || !current) return { ok: false, reason: 'unavailable' };
      const now = Date.now();
      const c = publicPinContext(req);
      const path: PublicPinPath = c.isLocalDirect && !c.markerId ? 'local' : c.markerId ? 'marker' : 'public';
      const store = this.pinAttemptStore;
      const admission = publicPinAdmission(c, now);
      if (!admission.ok) return { ok: false, reason: 'paused', path, retryAfterSeconds: admission.retryAfterSeconds, aggregateFull: publicAggregateFull(now) };
      // The per-request key is enforced on all three paths, durable when the store is there, else in memory.
      if (store ? store.blocked(opts.requestKey, PUBLIC_PIN_REQUEST_MAX) : memRequestBlocked(opts.requestKey, now)) {
        return { ok: false, reason: 'paused', path, retryAfterSeconds: store?.windowSeconds ?? Math.ceil(LOCAL_PIN_WINDOW_MS / 1000), aggregateFull: publicAggregateFull(now) };
      }
      if (typeof candidate !== 'string' || !candidate) return { ok: false, reason: 'missing', path };
      const ha = createHash('sha256').update(candidate).digest();
      const hb = createHash('sha256').update(current).digest();
      if (!timingSafeEqual(ha, hb)) {
        const extra: Array<{ key: string; max?: number }> = [{ key: opts.requestKey, max: PUBLIC_PIN_REQUEST_MAX }];
        // Stranger guesses feed the throttle's brute-force alert; marked and local ones feed the alert-only count.
        const countAlert = path !== 'public' && !!opts.alertKey && !!store && !store.blocked(opts.alertKey, GLOBAL_PIN_MAX_ATTEMPTS);
        if (countAlert) extra.push({ key: opts.alertKey as string, max: GLOBAL_PIN_MAX_ATTEMPTS });
        const remaining = publicPinFailure(c, now, store ? extra : []);
        if (!store) memRequestCharge(opts.requestKey, now);
        if (countAlert && remaining.get(opts.alertKey as string) === 0) {
          DegradationReporter.getInstance().report({ feature: 'DashboardPin.approvalLinkGuessing',
            primary: 'Wrong PINs are being entered on approval links', fallback: 'Each approval link allows only a few wrong PINs',
            reason: `${GLOBAL_PIN_MAX_ATTEMPTS} wrong PINs on approval links within the window`,
            impact: 'If this was not you, someone may be trying to guess your PIN through an approval link.' });
        }
        return { ok: false, reason: 'wrong-pin', path, retryAfterSeconds: 0, aggregateFull: publicAggregateFull(now) };
      }
      const aggregateFull = publicAggregateFull(now);
      publicPinSuccess(c);
      return { ok: true, path, aggregateFull };
    };
    this.publicPinHook = { context: publicPinContext, verify: publicPinVerify };

    this.app.post('/dashboard/unlock', (req: Request, res: Response) => {
      if (unlockRefusedHere(req)) {
        res.status(403).json({ error: 'Open this dashboard through its HTTPS tunnel or from the machine itself.' });
        return;
      }
      if (readCurrentPin() === 'unreadable') return void res.status(503).json({error:'PIN authentication is temporarily unavailable.'});
      if (!configRef.dashboardPin || !configRef.authToken) {
        res.status(503).json({ error: 'PIN authentication not yet available. Try again shortly.' });
        return;
      }

      const now = Date.now();
      // identity-security-piece1c: the public PIN budget (shared with step-up). Admission first, so
      // a refused attempt is never compared.
      const pinCtx = publicPinContext(req);
      if (!publicPinAdmit(pinCtx, res, now)) return;

      const { pin } = req.body;
      if (!pin || typeof pin !== 'string') {
        res.status(400).json({ error: 'Missing PIN' });
        return;
      }

      const ha = createHash('sha256').update(pin).digest();
      const hb = createHash('sha256').update(configRef.dashboardPin).digest();
      if (!timingSafeEqual(ha, hb)) {
        publicPinFailure(pinCtx, now);
        res.status(403).json({ error: 'Incorrect PIN' });
        return;
      }

      if(this.usesDurableGraphOwnerPolicy()){
        try{
          const policy=initializeConversationGraphOwnerPolicy({stateDir:this.config.stateDir,
            liveConfig:options.liveConfig instanceof LiveConfig?options.liveConfig:new LiveConfig(this.config.stateDir),forceFileKey:this.config.secrets?.forceFileKey});
          if(!policy||!timingSafeEqual(createHash('sha256').update(pin).digest(),createHash('sha256').update(policy.pin).digest())){
            this.dashboardOperatorSessions.clear();return void res.status(403).json({error:'PIN authorization changed. Please unlock again.'});
          }
          configRef.dashboardPin=policy.pin;configRef.dashboardPinGeneration=policy.generation;
        }catch{this.dashboardOperatorSessions.clear();return void res.status(503).json({error:'PIN authorization could not be saved. Please try again.'});}
      }
      // The local count and the global budget are NOT reset by a success: an owner's unlock must not
      // hand a guessing program a fresh budget.
      publicPinSuccess(pinCtx);
      // Set the prior-unlock marker so this browser is a known browser next time (bypasses the
      // stranger cap). Signed, httpOnly, Secure, SameSite=Strict, agent-bound, expiring.
      if (configRef.authToken) {
        const marker = issuePinMarker(configRef.authToken, now, markerTtlMs);
        res.cookie?.(PIN_MARKER_COOKIE, marker, pinMarkerCookieOptions(markerTtlMs));
      }
      // The ordinary API token is also available to agents, so it cannot prove
      // that a human unlocked the dashboard. Issue a separate short-lived proof
      // for explicitly operator-gated actions.
      if(!this.syncDashboardPinVersion())return void res.status(503).json({error:'PIN authorization is temporarily unavailable.'});
      const operatorSession = this.dashboardOperatorSessions.issue();
      // SEC-002b: when the scoped-token feature is on, hand the browser a short-lived, revocable
      // SESSION token (dst_) instead of the permanent master token. Dark by default → returns the
      // master exactly as before (the single-switch rollback and back-compat).
      const scoped = this.dashboardSessionsOn() ? this.dashboardSessionStore.issue() : null;
      res.json({
        token: scoped ? scoped.token : configRef.authToken,
        sessionExpiresAt: scoped?.expiresAt,
        sessionFamilyExpiresAt: scoped?.familyExpiresAt,
        operatorSessionToken: operatorSession.token,
        operatorSessionExpiresAt: operatorSession.expiresAt,
      });
    });

    // SEC-002b dashboard session lifecycle (docs/specs/dashboard-scoped-session-token.md §4). All
    // three are GATED behind the enabled flag so the feature adds NO surface when it ships dark
    // (a true single-switch no-op). When enabled they self-auth: the caller's own dst_ token for
    // refresh/revoke, and a live-PIN check (through the SAME brute-force limiter as /dashboard/unlock)
    // for step-up.
    // A session of a linked computer (linkedDashboard.ts) exists with the switch off too, and only its
    // own bearer opens these routes then.
    const scopedTokenOn = (req: Request): boolean => this.dashboardSessionsOn()
      || this.knowsDashboardSession(String(req.headers.authorization ?? '').replace(/^Bearer /, ''));
    this.app.post('/dashboard/session/refresh', (req: Request, res: Response) => {
      if (!scopedTokenOn(req)) { res.status(404).json({ error: 'Not found' }); return; }
      const header = String(req.headers.authorization ?? '');
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      const next = token.startsWith('dst_') ? this.dashboardSessionStore.refresh(token) : null;
      if (!next) { res.status(401).json({ error: 'Session expired. Unlock again with your PIN.' }); return; }
      res.json({ token: next.token, sessionExpiresAt: next.expiresAt, sessionFamilyExpiresAt: next.familyExpiresAt });
    });
    this.app.post('/dashboard/session/revoke', (req: Request, res: Response) => {
      if (!scopedTokenOn(req)) { res.status(404).json({ error: 'Not found' }); return; }
      const header = String(req.headers.authorization ?? '');
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      if (token.startsWith('dst_')) this.dashboardSessionStore.revokeFamily(token);
      res.json({ revoked: true });
    });
    // SEC-045: explicit owner "sign out all dashboard sessions on THIS agent" control. Scope is this
    // agent-server only (not a fleet-wide "everywhere" — PIN rotation is the fleet-wide path). Gated
    // identically to the credential/step-up surface: the MASTER token, OR a dst_ session that has
    // proven a FRESH PIN step-up — so a plain stolen dst_ cannot sign everyone out. Dark-gated (404
    // when the feature is off), like the sibling session endpoints.
    this.app.post('/dashboard/session/revoke-all', (req: Request, res: Response) => {
      if (!scopedTokenOn(req)) { res.status(404).json({ error: 'Not found' }); return; }
      const header = String(req.headers.authorization ?? '');
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      let masterOk = false;
      if (configRef.authToken && token.length === configRef.authToken.length && token.length > 0) {
        try {
          masterOk = timingSafeEqual(
            createHash('sha256').update(token).digest(),
            createHash('sha256').update(configRef.authToken).digest(),
          );
        } catch { masterOk = false; }
      }
      const stepUpOk = this.acceptsDashboardSession(token)
        && this.dashboardStepUpSessions.verify(req.get('X-Instar-Step-Up') ?? undefined);
      if (!masterOk && !stepUpOk) {
        res.status(403).json({ error: 'step-up-required', reason: 'Re-enter your PIN to sign out all dashboard sessions on this agent.' });
        return;
      }
      this.dashboardSessionStore.revokeAll();
      res.json({ revoked: true, scope: 'this-agent' });
    });
    // Fresh-PIN step-up for credential operations. It verifies the LIVE PIN, so it MUST share the
    // unlock route's brute-force limiter — otherwise it is an unthrottled PIN oracle. It uses the
    // SAME public budget helpers as /dashboard/unlock (identity-security-piece1c), and is gated
    // behind the enabled flag.
    this.app.post('/dashboard/session/step-up', (req: Request, res: Response) => {
      if (!scopedTokenOn(req)) { res.status(404).json({ error: 'Not found' }); return; }
      if (unlockRefusedHere(req)) { res.status(403).json({ error: 'Open this dashboard through its HTTPS tunnel or from the machine itself.' }); return; }
      if (!configRef.dashboardPin) { res.status(503).json({ error: 'PIN authentication not yet available.' }); return; }
      // identity-security-piece1c: step-up is reachable without a bearer (the dashboard calls it with
      // its cookie only), so it is on the public budget, exactly as sign-in: the owner's browser is
      // judged on its own remembered-browser cookie and strangers cannot drain it.
      const now = Date.now();
      const pinCtx = publicPinContext(req);
      if (!publicPinAdmit(pinCtx, res, now)) return;
      const { pin } = req.body ?? {};
      if (!pin || typeof pin !== 'string') { res.status(400).json({ error: 'Missing PIN' }); return; }
      const ha = createHash('sha256').update(pin).digest();
      const hb = createHash('sha256').update(configRef.dashboardPin).digest();
      if (!timingSafeEqual(ha, hb)) {
        publicPinFailure(pinCtx, now);
        res.status(403).json({ error: 'Incorrect PIN' });
        return;
      }
      publicPinSuccess(pinCtx);
      const proof = this.dashboardStepUpSessions.issue();
      res.json({ stepUpToken: proof.token, stepUpExpiresAt: proof.expiresAt });
    });

    // The stand-in owner chat (docs/specs/throwaway-owner-chat.md): built only for a home that asked
    // for it or ran it before; live only while its four conditions hold. Never assigned to options.telegram.
    const standIn = this.config.stateDir && this.config.projectDir ? ThrowawayOwnerChat.forBoot({
      projectDir: this.config.projectDir,
      stateDir: this.config.stateDir,
      adapterStarted: () => !!(options.telegram || options.slack || options.whatsapp || options.imessage),
      log: (line) => console.log(line),
    }) : null;
    this.throwawayOwnerChat = standIn;
    // The owner's private chat the approval flows use: Telegram when configured, else a live stand-in.
    const ownerChat = (): OwnerChatSurface | null => options.telegram ?? (standIn && !standIn.isOff() ? standIn : null);
    // Mobile pairing links (docs/specs/mobile-pairing-link.md): the public redeem + ping are
    // registered here, before the bearer gate; mint + devices mount on the authed router below.
    this.mobilePairing = new MobilePairingService({
      // Team phones need the sandbox on (§3.6).
      teamGate: () => {
        const status = options.sessionManager.memoryPrivacyStatus?.();
        if (!status?.enabled || !status.sandboxReady) return 'memory-privacy-required';
        return 'ok';
      },
      config: this.config,
      stateDir: options.config.stateDir,
      tunnel: () => options.tunnel,
      selfMachineId: options.coordinator?.identity?.machineId ?? null,
      siblings: () => {
        const im = options.coordinator?.managers.identityManager;
        if (!im) return [];
        try {
          return Object.entries(im.loadRegistry().machines ?? {}).map(([machineId, m]) => ({
            machineId, name: m.name, status: m.status, lastKnownUrl: m.lastKnownUrl,
          }));
        } catch { return []; } // @silent-fallback-ok — an unreadable registry falls back to the self-probes
      },
      reportDegradation: (what, err) => DegradationReporter.getInstance().report(what === 'MobileChat.mirror'
        ? {
          feature: what, primary: 'copy the message sent from the Instar app into its Telegram topic',
          fallback: 'the message reached the agent; only the Telegram copy is missing',
          reason: err instanceof Error ? err.message : String(err), impact: 'The Telegram topic does not show a message the operator sent from the app.',
        }
        : {
          feature: what, primary: 'record the phone device state', fallback: 'the request was refused or a pending pairing was cancelled',
          reason: err instanceof Error ? err.message : String(err), impact: 'A phone pairing step failed and must be retried.',
        }),
      // A new browser's owner notice (dashboard-conversations-browser-device §4.2 step 10).
      raiseBrowserNotice: (item, opts) => this.raiseBrowserNotice(item, opts),
      ownerDM: async (text, declineData, approveData) => {
        const chat = ownerChat();
        if (!chat) return null;
        return chat.sendOwnerDMWithButton(text, [
          ...(approveData ? [{ text: 'Approve', data: approveData }] : []),
          ...(declineData ? [{ text: 'Decline', data: declineData }] : []),
        ], { reportHeld: true });
      },
      // Without a Telegram owner, pairing codes are confirmed on the dashboard (mobile-native-conversations §4.4).
      // The throwaway stand-in counts as an owner chat while live; it has no owner user id (telegramOwnerId stays Telegram's).
      telegramOwnerPresent: () => (options.telegram ? !!options.telegram.getOwnerUserId?.() : standIn?.ownerChatPresent() === true),
      // mobile-pairing-introducer §3.2: this agent's own identity, read fresh per signing.
      readIdentity: () => { const id = new ThreadlineIdentityManager(options.config.stateDir).get(); return id ? { publicKey: id.publicKey, privateKey: id.privateKey } : null; },
      // Permanent agent links (docs/specs/permanent-agent-links.md): off unless `agentLinks.enabled` is true, read live.
      agentLinksEnabled: () => (options.liveConfig?.get
        ? options.liveConfig.get<unknown>('agentLinks.enabled', false)
        : (options.config as { agentLinks?: { enabled?: unknown } }).agentLinks?.enabled) === true,
      // People and roles: the Telegram owner id decides which registry profile is the owner.
      telegramOwnerId: () => { const id = options.telegram?.getOwnerUserId?.(); return typeof id === 'number' ? id : null; },
      // The same namespace the app conversation store stamps (people and roles §5).
      peopleMachineId: () => options.meshSelfId ?? options.coordinator?.identity?.machineId ?? 'local',
      holdsLease: () => (options.coordinator?.enabled ? options.coordinator.holdsLease() : true),
      leaseFreshness: () => options.coordinator?.enabled ? options.coordinator.leaseFreshness() : null,
      anotherChatHolder: () => {
        const coordinator = options.coordinator;
        if (!coordinator?.enabled) return false;
        const holder = coordinator.currentLeaseHolder();
        const self = options.meshSelfId ?? coordinator.identity?.machineId;
        return !!holder && holder !== self && coordinator.isLeaseHolderLive(holder) === true;
      },
      // Multi-route: the real Tailscale CLI only outside a test run (a test injects its own).
      tailscaleExec: options.mobileRoutes && 'tailscaleExec' in options.mobileRoutes
        ? options.mobileRoutes.tailscaleExec ?? null
        : (process.env.VITEST ? null : defaultTailscaleExec(wslWindowsHostAddress() !== null)),
      isWsl: wslWindowsHostAddress() !== null,
      ...(options.mobileRoutes?.fetchFn ? { fetchFn: options.mobileRoutes.fetchFn } : {}),
      // Pairing outcome notice (docs/specs/mobile-pairing-outcome-notice.md): a line in the topic that asked for the link.
      ...(options.mobilePairingAutomationReply ? { outcomeNotice: createPairingOutcomeNotice({
        post: options.mobilePairingAutomationReply,
        port: options.config.port,
        authToken: options.config.authToken ?? '',
        available: () => !!options.telegram && !!options.telegramOrigin?.service,
        recentOperatorInbound: (topicId, withinMs) => options.telegram?.selectivity?.recentOperatorInbound(topicId, withinMs) ?? null,
        upsertAttention: async (item) => {
          if (!options.telegram) throw new Error('Telegram not configured');
          return options.telegram.upsertAttentionItem({
            id: item.id, title: item.title, summary: item.summary, description: item.summary, priority: 'NORMAL',
            category: 'mobile-pairing', sourceContext: 'mobile-pairing-outcome', contextTopicIds: [item.topicId],
          } as Parameters<NonNullable<typeof options.telegram>['upsertAttentionItem']>[0]);
        },
      }) } : {}),
      raiseAttention: (title, body) => {
        void options.telegram?.createAttentionItem({
          id: 'mobile-pairing:paused', title, summary: body, description: body, priority: 'HIGH', category: 'security', sourceContext: 'mobile-pairing',
        } as Parameters<NonNullable<typeof options.telegram>['createAttentionItem']>[0]).catch(() => {
          // @silent-fallback-ok — the pause itself is enforced and the app sees 429; the notice is best-effort
        });
      },
    });
    mountPublicMobilePairingRoutes(this.app, this.mobilePairing);
    // The same-network listener for a first phone at home (identity A4): built here, closed until
    // the owner asks at the computer; `mobilePairing.sameNetwork.enabled: false` is its kill switch.
    if ((this.config.mobilePairing as { sameNetwork?: { enabled?: unknown } } | undefined)?.sameNetwork?.enabled !== false && this.config.stateDir) {
      const svc = this.mobilePairing;
      const listener: SameNetworkListener = new SameNetworkListener({
        stateDir: this.config.stateDir,
        agentName: String(this.config.projectName ?? 'agent'),
        mainPort: this.config.port,
        app: this.app,
        gate: sameNetworkGate({
          device: (id) => svc.devices.get(id),
          deviceRoute: (method, pathNorm) => DEVICE_ALLOWLIST.some((r) => r.method === method && r.re.test(pathNorm)),
          ownHost: () => (listener.listening() ? listener.host() : null),
        }),
        inUse: () => homeAddressInUse(svc),
        ...(options.sameNetwork ?? {}),
        reportDegradation: (what, err) => DegradationReporter.getInstance().report({
          feature: what, primary: 'serve the agent\'s home address for a phone on the same network',
          fallback: 'the home address stays closed', reason: err instanceof Error ? err.message : String(err),
          impact: 'A phone added at home cannot reach the agent until the address opens again.',
        }),
      });
      svc.sameNetwork = listener;
    }
    // identity-security piece 3a §5 and §3: keep the devices that approve today (mobile-approver-mark §3.6, once),
    // and tell the owner-record sync about unvouched devices and a live first-approver claim.
    {
      const mp = this.mobilePairing;
      try {
        setKeptDevicesNotice((svc, kept) => {
          const names = kept.map((id) => { const d = svc.devices.get(id); return `${d?.label ?? d?.deviceName ?? 'A device'} (${d?.fingerprint ?? id})`; }).join(', ');
          const text = `These devices could approve changes before this update and still can: ${names}. If you don't recognise one, remove it from your devices.`;
          void options.telegram?.createAttentionItem({ id: 'approver:kept-devices', title: 'Devices that can approve changes', summary: text, description: text, priority: 'NORMAL', category: 'security', sourceContext: 'mobile-approver' } as Parameters<NonNullable<typeof options.telegram>['createAttentionItem']>[0]).catch(() => {
            // @silent-fallback-ok — the list is also on the devices page; the migration itself is done
          });
        });
        ensureApproverMigration(mp);
      } catch (err) {
        DegradationReporter.getInstance().report({ feature: 'MobileApprover.migration', primary: 'keep the devices that approved before this update', fallback: 'no kept devices on this computer until the next start', reason: err instanceof Error ? err.message : String(err), impact: 'A device that approved before may be refused until the next restart.' });
      }
      setOwnerRecordApproverHooks({
        approverFacts: () => ({ unvouched: unvouchedOwnerDevices(mp).length, migratedAt: readApproverState(mp.deps.stateDir).migration?.at ?? null }),
        claimLive: () => approverClaimLive(),
        peerMigrations: (earliest, allAnswered) => {
          const { dropped } = tightenApproverCutoff(mp, earliest, allAnswered);
          if (dropped.length === 0) return;
          // mobile-approver-mark §3.6: a mark removed by an earlier cutoff is announced (it only ever shrinks, so this is bounded).
          const names = dropped.map((id) => { const d = mp.devices.get(id); return `${d?.label ?? d?.deviceName ?? 'A device'} (${d?.fingerprint ?? id})`; }).join(', ');
          const text = `These devices can no longer approve changes, because they were set up after another of your computers updated: ${names}. Set them up again with a device that can approve.`;
          void options.telegram?.createAttentionItem({ id: `approver:kept-dropped:${dropped.sort().join(',').slice(0, 80)}`, title: 'Devices that can no longer approve', summary: text, description: text, priority: 'NORMAL', category: 'security', sourceContext: 'mobile-approver' } as Parameters<NonNullable<typeof options.telegram>['createAttentionItem']>[0]).catch(() => {
            // @silent-fallback-ok — the devices page shows who can approve; the removal itself is done
          });
        },
      });
    }
    // The published organization pack, read by joined agents' update checks (org-pack-and-join §B).
    mountPublicOrgPackRoutes(this.app, options.config.stateDir);
    // Console sign-in from an owner phone: the public, single-use ticket redeem (mobile-console-device-signin §3.3).
    mountConsoleTicketRedeemRoute(this.app, this.mobilePairing, () => configRef.authToken,
      // SEC-046: when the dashboard scoped-session feature is on, the console redeem mints a scoped
      // dst_ token (not the master), so this owner-phone sign-in path stays inside the scoped model.
      () => (this.dashboardSessionsOn()
        ? this.dashboardSessionStore.issue() : null),
      // The PIN's version is noted first, so a PIN changed later ends this proof too.
      (deviceId, bearer) => (this.syncDashboardPinVersion() ? this.everydayCardProofs.issue(deviceId, bearer) : null));
    // Multi-route own names: the tailscale-serve boot step + the bounded probe loop (§4.1).
    if (this.mobilePairing.ownNames && (options.mobileRoutes?.start ?? !process.env.VITEST)) this.mobilePairing.ownNames.start();
    {
      const mp = this.mobilePairing;
      // Mobile push (docs/specs/mobile-push.md): APNs key from the vault, read before each send.
      // Built on every agent, Telegram or not: the status route and the machine-to-machine trigger
      // need it, and an agent with no Telegram can still have a paired phone. Only the hub-post
      // hook below needs Telegram.
      const pushKeys = new SecretStore({ stateDir: options.config.stateDir, forceFileKey: options.config.secrets?.forceFileKey });
      // Runs on every agent now, so a config with no project name must not stop the server starting.
      const agentId = options.config.projectName ?? 'agent';
      mp.push = new MobilePushService({
        stateDir: options.config.stateDir,
        registry: mp.devices,
        agentId,
        agentName: agentId.charAt(0).toUpperCase() + agentId.slice(1),
        machineId: options.coordinator?.identity?.machineId ?? 'local',
        enabled: () => isMobilePushEnabled(this.config),
        // People and roles: a reply push goes only to phones that may use that conversation.
        mayNotify: (deviceId, conversationKey, messageId) => mp.deviceMayUseConversation(deviceId, conversationKey) && mp.deviceMayReadMessage(deviceId, conversationKey, messageId),
        mutedFor: (deviceId, conversationKey) => {
          const d = mp.devices.get(deviceId);
          const person = d ? mp.personOfDevice(d) : null;
          const key = person?.ok ? readerKeyFor(person, mp.machineId()) : null;
          return !!key && this.mutedRefsOf(key).includes(`app:${conversationKey.toLowerCase()}`);
        },
        mayNotifyDocument: (deviceId, docId, commentKey) => this.documentPushAllowed(deviceId, docId, commentKey),
        mayDecideDocument: (deviceId, docId) => this.documentDecidePushAllowed(deviceId, docId),
        receivesNotices: (deviceId) => mp.devices.get(deviceId)?.role !== 'team',
        // Unread (mobile-unread-messages §3.6): the phone's app-conversation unread as the badge; app conversations only.
        badgeFor: (deviceId, conversationKey, messageId) => {
          const u = this.conversationUnread;
          if (!u || !u.enabled() || !isAppConversationKey(conversationKey)) return null;
          const d = mp.devices.get(deviceId);
          const person = d ? mp.personOfDevice(d) : null;
          if (!person || !person.ok) return null;
          const reader = u.resolveReader({ person, viaDevice: true });
          return reader ? u.badgeFor(reader, messageId ? { conversationKey, messageId } : undefined, this.mutedRefsOf(reader.key)) : null;
        },
        phoneStillCounts: (deviceId) => {
          const d = mp.devices.get(deviceId);
          return !!d && mp.personOfDevice(d).ok;
        },
        credentials: () => {
          const keyPem = pushKeys.get('apns_key_p8');
          const keyId = pushKeys.get('apns_key_id');
          const teamId = this.config.mobilePairing?.push?.teamId;
          return typeof keyPem === 'string' && typeof keyId === 'string' && typeof teamId === 'string' && teamId ? { keyPem, keyId, teamId } : null;
        },
        // Android (docs/specs/mobile-android-app.md §2.3): the Firebase service-account key, read before each send.
        fcmKey: () => pushKeys.get('fcm_service_account_json'),
        // An approval notice reaches an Android phone only when it can approve: active owner phone with a presence key.
        canApprove: (deviceId) => mayApprove(mp, deviceId), // identity-security piece 3a: the one approver reader
        fanOut: (t) => fanOutPushTrigger(mp.pushPoolCtx, t),
        // Counted fan-out for an information push (never-silent-notice-delivery §2.3): peers whose POST came back ok.
        fanOutCounted: (t) => new Promise<number>((resolve) => {
          const peers = (mp.pushPoolCtx?.resolvePeerUrls?.() ?? []).slice(0, 16).length;
          if (!mp.pushPoolCtx || peers === 0) { resolve(0); return; }
          let ok = 0; let left = peers; let done = false;
          const finish = () => { if (!done) { done = true; resolve(ok); } };
          const timer = setTimeout(finish, 15_000); timer.unref?.();
          fanOutPushTrigger(mp.pushPoolCtx, t, (_m, good) => { if (good) ok++; left--; if (left <= 0) { clearTimeout(timer); finish(); } });
        }),
        reportDegradation: (what, err) => DegradationReporter.getInstance().report({
          feature: what, primary: 'send a push notification to a paired phone', fallback: "no push for this event; the item is still in the app and the agent's other channels",
          reason: err instanceof Error ? err.message : String(err), impact: 'A phone notification was not sent.',
        }),
      });
      mp.push.start();
      // Every owner-chat surface present gets the same Approve/Decline handlers: the adapter, and the
      // throwaway stand-in whether live or shut off (its shut-off sweep presses Decline through them).
      for (const chat of [options.telegram, standIn].filter((c): c is NonNullable<typeof c> => !!c) as OwnerChatSurface[]) {
        // The tap's wording follows the device's kind (dashboard-conversations-browser-device §4.7),
        // read before the nonce is consumed.
        chat.mobileDeclineHandler = (nonce) => {
          // identity-security piece 3a §3: "This wasn't me" on a first-approver code ends that claim.
          if (isApproverClaimNonce(nonce)) return { result: 'declined' as const, text: declineApproverClaimTap(nonce).text };
          // identity-security piece 3a §6: Decline on "remove an approving device" keeps it.
          if (isApproverRevokeNonce(nonce)) { const t = takeApproverRevokeTap(mp, nonce, false, () => false); return { result: 'declined' as const, text: t.text }; }
          const client = mp.nonceClient(nonce);
          return { result: mp.declineByNonce(nonce), client };
        };
        chat.mobileApproveHandler = (nonce) => {
          // identity-security piece 3a §6: Approve on "remove an approving device" removes it (ledger row first).
          if (isApproverRevokeNonce(nonce)) {
            const t = takeApproverRevokeTap(mp, nonce, true, (id, localOnly = false) => {
              const at = new Date().toISOString();
              const d = mp.devices.get(id);
              if (!localOnly && d && d.status !== 'revoked') { try { mp.keyLedger?.recordRevocation(d, at); } catch (err) { DegradationReporter.getInstance().report({ feature: 'MobilePairing.keyLedger', primary: 'record the revocation for every machine', fallback: 'boot reconciliation backfills it', reason: err instanceof Error ? err.message : String(err), impact: 'Other computers learn of the removal at their next start.' }); } }
              return mp.devices.revoke(id, at);
            });
            return { outcome: 'other' as const, text: t.text };
          }
          const client = mp.nonceClient(nonce);
          const outcome = mp.approveByNonce(nonce);
          return outcome === 'approved' ? { outcome, text: '', client }
            : { outcome: outcome === 'ended' ? 'ended' : 'other', text: outcome === 'ended' ? (client === 'browser' ? 'This browser setup has already ended.' : 'This pairing has already ended.') : APPROVE_REFUSAL[outcome].detail, client };
        };
      }
      if (options.telegram) {
        options.telegram.mobileInboundScan = (text) => mp.scanInbound(text);
        options.telegram.onHubPost = (t) => mp.push?.onHubPost(t);
      }
      // A stand-in that is off (refused at boot after an earlier build, or shut off) ends what it carried, now that its handlers are wired.
      standIn?.finishShutOff();
    }

    // Machine-to-machine routes — mounted BEFORE auth middleware because they use
    // their own machineAuth scheme (Ed25519 signatures, not bearer tokens).
    if (options.coordinator?.enabled) {
      const coord = options.coordinator;
      // anti-replay-sender-retry §2.7: per-machine retry and signed-refusal records.
      const retryLogPath = path.join(options.config.projectDir, 'logs', 'machine-auth-retries.jsonl');
      configureMachineAuthRetryRecorder((row) => {
        try { fs.mkdirSync(path.dirname(retryLogPath), { recursive: true }); fs.appendFileSync(retryLogPath, JSON.stringify(row) + '\n'); }
        catch { /* @silent-fallback-ok: the retry record is evidence only; a failed append never changes a send or a refusal */ }
      });
      const machineRouteContext: MachineRouteContext = {
        identityManager: coord.managers.identityManager,
        heartbeatManager: coord.managers.heartbeatManager,
        securityLog: coord.managers.securityLog,
        authDeps: {
          identityManager: coord.managers.identityManager,
          nonceStore: coord.managers.nonceStore,
          securityLog: coord.managers.securityLog,
          localMachineId: coord.identity!.machineId,
          localSigningKeyPem: options.localSigningKeyPem || undefined,
        },
        localMachineId: coord.identity!.machineId,
        localSigningKeyPem: options.localSigningKeyPem ?? '',
        onDesktopAvailability: async () => {
          if (!this.directDesktopAccess) throw new Error('desktop-target-unavailable');
          const target = this.directDesktopAccess.targetInfo();
          let probe: Awaited<ReturnType<DirectDesktopAccess['probe']>>;
          const checkStarted = Date.now();
          try {
            probe = await this.directDesktopAccess.probe();
          } catch (error) {
            // A fixed word for the asking front's log, and the same line here.
            const checkFailure = desktopOwnCheckReason(error);
            console.warn(`[desktop] could not check this machine's desktop for a peer: ${checkFailure} after ${Date.now() - checkStarted} ms`);
            return { ...target, ready: false,
              unavailableReason: DESKTOP_CHECK_FAILED_REASON, checkFailure };
          }
          const reason = desktopProbeUnavailableReason(probe);
          return { ...target, ready: probe.ready,
            ...(!probe.ready ? { unavailableReason: reason } : {}) };
        },
        onDesktopSetup: async (untrustedBody, senderId) => {
          if (!this.desktopSetupTarget) throw new Error('desktop-setup-unavailable');
          const request = parsePeerDesktopSetup(untrustedBody, senderId);
          if (!request) throw Object.assign(new Error('desktop-setup-invalid'), { httpStatus: 400 });
          return this.desktopSetupTarget.run(request, senderId);
        },
        onDesktopOperatorBegin: async (untrustedBody, frontId) => {
          // Turn off takes effect here at once; the restart may be deferred.
          if (options.config.remoteDesktop?.enabled !== true) throw new Error('desktop access unavailable');
          if (!this.directDesktopAccess || !this.meshSelfId) throw new Error('desktop-target-unavailable');
          const body = untrustedBody as Record<string, unknown> | null;
          const assertion = body?.assertion as DesktopOperatorAssertion | undefined;
          if (options.config.remoteDesktop?.frontMachineId !== frontId) {
            throw new Error('desktop pool front not authorized');
          }
          const browserPublicKey = typeof body?.browserPublicKey === 'string' ? body.browserPublicKey : '';
          const browserNonce = typeof body?.browserNonce === 'string' ? body.browserNonce : '';
          const nowMs = Date.now();
          this.desktopAssertionReplay ??= new DesktopAssertionReplayStore(
            path.join(options.config.stateDir, 'state', 'desktop-operator-replay.json'));
          const verdict = verifyDesktopOperatorAssertion({
            assertion: assertion!, expectedTargetMachineId: this.meshSelfId,
            expectedIssuerMachineId: frontId, browserPublicKey, browserNonce, nowMs,
            resolveIssuerKey: machineId => coord.managers.identityManager.getSigningPublicKeyPem(machineId),
            verifySignature: (canonical, signature, publicKey) => verifyMachinePayload(canonical, signature, publicKey),
            seenJti: jti => this.desktopAssertionReplay!.seen(jti),
          });
          if (!verdict.ok) throw new Error(`desktop-operator-${verdict.reason}`);
          this.desktopAssertionReplay.record(verdict.jti, assertion!.expiresAtMs);
          const delegated = this.desktopDelegatedSessions.issue(frontId, browserPublicKey);
          try {
            const result = await this.directDesktopAccess.begin({
              machineId: this.meshSelfId, topicId: 0, operatorUid: 'dashboard-pin',
              operatorSessionToken: delegated.token, browserPublicKey,
              browserEcdhPublicKey: typeof body?.browserEcdhPublicKey === 'string' ? body.browserEcdhPublicKey : '',
              browserNonce, videoCodec: body?.videoCodec === 'h264' ? 'h264' : 'jpeg',
              scopeConfirmed: true, client: body?.client === 'app' ? 'app' : 'browser',
              controlRecords: body?.controlRecords === true,
            });
            return { ...result, targetSessionToken: delegated.token };
          } catch (error) {
            this.desktopDelegatedSessions.revoke(delegated.token);
            throw error;
          }
        },
        onDesktopOperatorLocked: async (untrustedBody, frontId) => {
          const levers = this.desktopLockedLevers();
          if (!levers || !this.meshSelfId || options.config.remoteDesktop?.frontMachineId !== frontId) {
            throw new Error('desktop pool front not authorized');
          }
          const body = untrustedBody as Record<string, unknown> | null;
          if (body?.status === true) return levers.status();
          const assertion = body?.assertion as DesktopLockedAssertion | undefined;
          const settings = (body?.settings ?? {}) as Record<string, unknown>;
          this.desktopAssertionReplay ??= new DesktopAssertionReplayStore(
            path.join(options.config.stateDir, 'state', 'desktop-operator-replay.json'));
          const verdict = verifyDesktopLockedAssertion({
            assertion: assertion!, expectedTargetMachineId: this.meshSelfId, expectedIssuerMachineId: frontId,
            settings, nowMs: Date.now(),
            resolveIssuerKey: machineId => coord.managers.identityManager.getSigningPublicKeyPem(machineId),
            verifySignature: (canonical, signature, publicKey) => verifyMachinePayload(canonical, signature, publicKey),
            seenJti: jti => this.desktopAssertionReplay!.seen(jti),
          });
          if (!verdict.ok) throw new Error(`desktop-operator-${verdict.reason}`);
          this.desktopAssertionReplay.record(verdict.jti, assertion!.expiresAtMs);
          if (assertion!.operation === 'locked-disable') { await levers.disable(); return { disabled: true }; }
          return levers.settings(settings);
        },
        onDesktopOperatorKeepAlive: (untrustedBody, frontId) => {
          const body = untrustedBody as Record<string, unknown> | null;
          return typeof body?.targetSessionToken === 'string'
            && this.desktopDelegatedSessions.keepAlive(body.targetSessionToken, frontId);
        },
        onDesktopOperatorCommand: async (untrustedBody, frontId) => {
          const body = untrustedBody as Record<string, unknown> | null;
          const token = typeof body?.targetSessionToken === 'string' ? body.targetSessionToken : '';
          const requestId = typeof body?.requestId === 'string' ? body.requestId : '';
          if (!this.directDesktopAccess || !this.desktopDelegatedSessions.keepAlive(token, frontId)
            || !this.desktopDelegatedSessions.belongsTo(token, frontId)
            || !/^[a-f0-9-]{36}$/i.test(requestId)) throw new Error('desktop-request-unavailable');
          const payload = body?.payload as Record<string, unknown> | null;
          switch (body?.operation) {
            case 'status': return this.directDesktopAccess.status(requestId, token);
            case 'cursor': return this.directDesktopAccess.cursor(requestId, token);
            case 'displays': return this.directDesktopAccess.displays(requestId, token) as unknown as Promise<Record<string, unknown>>;
            case 'ticket': return { ...this.directDesktopAccess.targetInfo(),
              ticket: this.directDesktopAccess.ticket(requestId, token,
                typeof payload?.connectionNonce === 'string' ? payload.connectionNonce : '',
                typeof payload?.signature === 'string' ? payload.signature : '') };
            case 'resume': {
              const nextKey = typeof payload?.browserPublicKey === 'string' ? payload.browserPublicKey : '';
              if (!this.desktopDelegatedSessions.allowResumeKey(token, frontId, nextKey)) {
                throw new Error('desktop-resume-key-unavailable');
              }
              return this.directDesktopAccess.resume(requestId, token, {
                browserPublicKey: nextKey,
                browserEcdhPublicKey: typeof payload?.browserEcdhPublicKey === 'string' ? payload.browserEcdhPublicKey : '',
                browserNonce: typeof payload?.browserNonce === 'string' ? payload.browserNonce : '',
                videoCodec: payload?.videoCodec === 'h264' ? 'h264' : 'jpeg',
                previousVideoCodec: payload?.previousVideoCodec === 'h264' ? 'h264' : 'jpeg',
              }, typeof payload?.attemptId === 'string' ? payload.attemptId : '',
              typeof payload?.previousConnectionNonce === 'string' ? payload.previousConnectionNonce : '',
              typeof payload?.previousSignature === 'string' ? payload.previousSignature : '');
            }
            case 'revoke':
              this.directDesktopAccess.revoke(requestId, token);
              this.desktopDelegatedSessions.revoke(token);
              return { revoked: true };
            default: throw new Error('desktop-operation-unknown');
          }
        },
        // Agent-identity handover on pairing (agent-identity-continuity-on-expansion §1) —
        // without these the pair route hands over nothing and a joiner fails loudly.
        stateDir: options.config.stateDir,
        agentName: options.config.projectName,
        onDemote: () => coord.demoteToStandby('Remote heartbeat: another machine took over'),
        onPromote: () => coord.promoteToAwake('Remote handoff: awake machine handed off to us'),
        onHandoffRequest: async () => ({
          ready: true,
          state: { jobs: [], sessions: [] },
        }),
        messageRouter: options.messageRouter ?? null,
        onLeaseReceived: options.leaseTransport
          ? (lease: unknown) => options.leaseTransport!.recordObserved(lease as any)
          : undefined, // returns the resulting observed epoch → accept-ack (Decision 9)
        currentLeaseHolder: () => (options.coordinator?.enabled ? options.coordinator.getSyncStatus().leaseHolder ?? null : null),
        onLeasePullRequest: () => {
          options.coordinator?.noteLeasePeerPull();
          return options.onLeasePullRequest?.() ?? null;
        },
        onLiveTailReceived: options.liveTailReceiver,
        onHandoffAck: options.handoffWireTransport
          ? (ack: unknown) => options.handoffWireTransport!.recordAck(ack)
          : undefined,
        onHandoffYield: options.handoffWireTransport
          ? () => options.handoffWireTransport!.recordYield()
          : undefined,
        onHandoffBegin: options.onHandoffBegin,
        onReplyMarker: options.onReplyMarker,
        peerEndpointRecorder: options.peerEndpointRecorder,
        getSelfMeshEndpoints: options.getSelfMeshEndpoints,
        getFreshLastingEndpoints: () => computeOwnLastingEndpoints(options.config),
        identityReannounce: options.identityReannounce,
        getTelegramHandoverSource: () => {
          const entry = options.config.messaging?.find((m) => m.type === 'telegram' && m.enabled !== false);
          const { token, chatId, authorizedUserIds, ownerUserId, promptGate } = (entry?.config ?? {}) as {
            token?: unknown; chatId?: unknown; authorizedUserIds?: Array<number | string>; ownerUserId?: number | string;
            promptGate?: { ownerId?: number | string };
          };
          return typeof token === 'string' && token && chatId !== undefined && chatId !== null
            ? { botToken: token, chatId: String(chatId), authorizedUserIds, ownerUserId: ownerUserId ?? promptGate?.ownerId }
            : null;
        },
        getIdentityRecoveryBearerToken: () => resolveDevAgentGate(options.config.multiMachine?.identityReannounce?.enabled, options.config)
          ? options.config.multiMachine?.identityReannounce?.sharedBearerToken
          : undefined,
        resolveIdentityReannounceContext: options.resolveIdentityReannounceContext,
      };
      // A throwaway home that ran the stand-in owner chat is never paired with another machine (throwaway-owner-chat §2.4).
      machineRouteContext.pairBlocked = () => ((this.config.stateDir && standInEverUsed(this.config.stateDir)) || (this.throwawayOwnerChat && !this.throwawayOwnerChat.isOff()) ? 'stand-in-owner-chat-used' : null);
      machineRouteContext.teamJoinBlocked = (enforcement) => {
        if (enforcement >= TEAM_ENFORCEMENT_VERSION) return false;
        if (this.mobilePairing) return this.mobilePairing.teamJoinBlocked();
        const entries = new TeamConfinement(options.config.stateDir).entries();
        return entries === null || entries.size > 0;
      };
      machineRouteContext.teamAccessRows = (have, heads, senderId) => {
        const log = this.mobilePairing?.teamLog() ?? null;
        const missing = log?.rowsBeyond(have, heads) ?? [];
        // A peer that already holds everything here has nothing to push, and that counts as answering.
        this.mobilePairing?.teamPuller?.noteInbound(senderId, missing.length === 0);
        const privacy = options.sessionManager.memoryPrivacyStatus?.();
        return {
          rows: missing.slice(0, ROWS_PER_CALL), vector: log?.vector() ?? {}, starts: log?.starts() ?? {},
          standing: { enforcement: TEAM_ENFORCEMENT_VERSION, native: isMobileNativeEnabled(options.config), privacy: !!privacy?.enabled && !!privacy.sandboxReady },
        };
      };
      machineRouteContext.teamSwitchOn = (setting, senderId, requestedBy) => this.applyTeamSwitchHere(setting, options, `machine ${senderId}${requestedBy ? ` for ${requestedBy}` : ''}`);
      machineRouteContext.teamAccessPush = async (rows, senderId) => {
        const log = this.mobilePairing?.teamLog() ?? null;
        if (!log) throw new Error('team-access-unavailable');
        const { added, refused, touched } = log.ingest(rows as TeamAccessRow[]);
        this.mobilePairing?.teamPuller?.noteInbound(senderId, true);
        if (added > 0) await this.afterTeamRows(touched);
        return { added, refused };
      };
      // Instar Documents (instar-document-viewer §5.1): pages of rows and blobs, verified by the receiver.
      machineRouteContext.documentsPage = (have) => {
        if (!isDocumentsEnabled(options.config)) return { rows: [], blobs: [], purged: [], pruned: {}, vector: {} };
        const docs = this.openDocuments(options.config.stateDir);
        return docs ? buildSyncPage(docs.store, have) : { rows: [], blobs: [], purged: [], pruned: {}, vector: {} };
      };
      machineRouteContext.documentsPush = async (page) => {
        const docs = isDocumentsEnabled(options.config) ? this.openDocuments(options.config.stateDir) : null;
        if (!docs) throw new Error('documents-unavailable');
        return applySyncPage(docs.store, page);
      };
      this.machineRouteContext = machineRouteContext;
      const machineRoutes = createMachineRoutes(machineRouteContext);
      this.app.use(machineRoutes);
    }

    // Worktree GH-check endpoint — mounted BEFORE auth middleware because it uses
    // GitHub OIDC tokens, not bearer tokens. Authority for the parallel-dev isolation
    // push gate (PARALLEL-DEV-ISOLATION-SPEC.md, "Authoritative push gate" section).
    if (options.worktreeManager && options.oidcVerify) {
      const oidcRoutes = createOidcWorktreeRoutes({
        worktreeManager: options.worktreeManager,
        oidc: {
          enrolledRepos: options.oidcEnrolledRepos ?? [],
          verifyOidcToken: options.oidcVerify,
        },
      });
      this.app.use(oidcRoutes);
    }

    // WhatsApp Business API webhook routes — mounted BEFORE auth middleware because
    // Meta's webhook verification sends GET requests without Bearer tokens.
    if (options.whatsappBusinessBackend) {
      // Import is at top of file — mountWhatsAppWebhooks is synchronous
      mountWhatsAppWebhooks({
        app: this.app,
        backend: options.whatsappBusinessBackend,
      });
    }

    // Agent-id binding (spec telegram-delivery-robustness § Layer 1b):
    // pass projectName as the agent identity so the auth middleware can
    // structurally reject tokens sent to the wrong agent's server BEFORE
    // any token comparison runs. This closes the cross-tenant misroute
    // class proven by the Inspec/cheryl 2026-04-27 incident.
    // Resolve the token live (via a getter over the shared config object)
    // so tunnel credential rotation (Part 6 of the tunnel-failure-resilience
    // spec) takes effect on the running server — rotating authToken
    // immediately invalidates old bearer tokens AND old HMAC-signed view
    // URLs without a restart.
    this.threadlineMcpHttp = options.threadlineMcpHttp ?? null;
    // SEC-018: share the owner-approval store/registry with the MCP http service (server.ts
    // supplies the same instances it hands the MCP server), else fresh (callers/tests).
    this.ownerApprovedActionStore = options.ownerApprovedActionStore ?? new OwnerApprovedActionStore();
    this.ownerApprovedActionPending = options.ownerApprovedActionPending ?? new PendingApprovalRegistry();
    // The caller record: which kind of route, from which socket, with which outcome. The route
    // heads are read from this app's own registered routes, so an unmatched path is never copied.
    let routeHeads: { size: number; heads: ReadonlySet<string> } | null = null;
    this.authCallerRecord = new AuthCallerRecord({
      file: path.join(options.config.stateDir, 'logs', 'auth-callers.jsonl'),
      routeHeads: () => {
        const stackSize = (this.app as unknown as { _router?: { stack?: unknown[] } })._router?.stack?.length ?? 0;
        if (!routeHeads || routeHeads.size !== stackSize) routeHeads = { size: stackSize, heads: collectRouteHeads(this.app) };
        return routeHeads.heads;
      },
      onWriteFailure: (reason) => DegradationReporter.getInstance().report({
        feature: 'AuthCallerRecord', primary: 'Hourly record of agent-token callers',
        fallback: 'This flush of caller rows is dropped', reason: `auth-caller-record-write-failed: ${reason}`,
        impact: 'Some agent-token use in this hour is not recorded', internalOnly: true,
      }),
    });
    this.authCallerRecord.start();
    this.app.use(authMiddleware(
      () => this.config.authToken,
      options.config.projectName,
      // /mcp/threadline: the local secret, by one exact-path rule placed first.
      (req, res) => {
        if (this.threadlineMcpHttp) return this.threadlineMcpHttp.admit(req, res);
        res.status(401).json({ error: 'threadline-mcp-local-secret-required' });
        return false;
      },
      this.mobilePairing ? deviceAuthenticator(this.mobilePairing) : undefined,
      options.memoryPrivacy ? (token) => options.memoryPrivacy!.sessionForToken(token) : undefined,
      options.memoryPrivacy ? (session) => options.memoryPrivacy!.noteSessionReply(session.sessionId) : undefined,
      // SEC-002b: a dst_ scoped session token is accepted ONLY when the feature is enabled (dark by
      // default until the full live dashboard proof); read per-request so LiveConfig takes effect.
      (token: string) => this.acceptsDashboardSession(token),
      // SEC-002b: a credential route with a dst_ token needs a fresh live-PIN step-up proof (distinct
      // token type, minted only by POST /dashboard/session/step-up).
      (req: Request) => this.dashboardStepUpSessions.verify(req.get('X-Instar-Step-Up') ?? undefined),
      (req, outcome) => this.authCallerRecord.note(req, outcome),
    ));
    // Capture the routes under investigation before their first filesystem call.
    // Fixed route keys keep request data, path parameters and credentials out.
    const stallRoutes = new Set([
      'GET /sessions', 'GET /chief-of-staff', 'GET /needs', 'GET /mobile/needs', 'GET /docs',
      'GET /messages/inbox', 'GET /messages/dead-letter', 'GET /conversations',
      'POST /review/evaluate',
    ]);
    // Per-server markers travel only over this server's loopback. The diagnostic
    // reports only the fixed route name and never uses the marker for authorization.
    const needsOriginTokens = { needs: randomUUID(), 'mobile-needs': randomUUID() };
    const needsOriginHeader = 'X-Instar-Internal-Needs-Origin';
    const chiefOfStaffOrigin = (req: Request): keyof typeof needsOriginTokens | 'unattributed' => {
      if (!mayBeLocalArrival(req) || !isLoopbackPeer(req.socket.remoteAddress)) return 'unattributed';
      const marker = req.get(needsOriginHeader);
      if (marker === needsOriginTokens.needs) return 'needs';
      return marker === needsOriginTokens['mobile-needs'] ? 'mobile-needs' : 'unattributed';
    };
    type RequestTiming = {
      id: number; route: string; startedMs: number; pool: boolean;
      finishedMs?: number; outcome?: 'finished' | 'closed'; status?: number;
      origin?: ReturnType<typeof chiefOfStaffOrigin>;
    };
    const requestStarts = new RingBuffer<RequestTiming>(128);
    let requestSequence = 0;
    this.app.use((req, res, next) => {
      const route = `${req.method} ${req.path.toLowerCase().replace(/\/$/, '')}`;
      if (stallRoutes.has(route)) {
        const entry: RequestTiming = {
          id: ++requestSequence,
          route,
          startedMs: performance.now(),
          pool: route === 'GET /sessions' && req.query.scope === 'pool',
          ...(route === 'GET /chief-of-staff' ? { origin: chiefOfStaffOrigin(req) } : {}),
        };
        requestStarts.push(entry);
        res.once('finish', () => {
          entry.finishedMs = performance.now();
          entry.outcome = 'finished';
          entry.status = res.statusCode;
        });
        res.once('close', () => {
          if (entry.finishedMs !== undefined) return;
          entry.finishedMs = performance.now();
          entry.outcome = 'closed';
        });
      }
      next();
    });
    // Per-path request-timeout overrides for LLM-backed / third-party routes
    // (outbound messaging + the standards-conformance gate). The map and its
    // matching logic are the single source of truth in middleware.ts so a
    // wiring-integrity test asserts the exact production config. See
    // buildRequestTimeoutOverrides() for the per-route rationale.
    //
    // E2E-PAIRING: EXEMPT — tunes the request-timeout BUDGET of an existing
    // route (/spec/conformance-check), not a new route or feature. The route's
    // "feature is alive" lifecycle is already covered by
    // tests/e2e/standards-conformance-gate-lifecycle.test.ts; the budget itself
    // is verified at the unit level (AgentServer-outbound-timeout.test.ts via the
    // extracted production map/matcher). A 150s/180s budget is not E2E-observable.
    // The parity-pass/import-dryrun route budgets derive from the configured
    // live-source TOTAL fetch budget (feedbackMigration.paritySource.totalTimeoutMs)
    // so widening the source budget for a degraded source widens the response
    // window with it — see buildRequestTimeoutOverrides() for the live incident.
    const paritySourceTotalTimeoutMs = (options.config as { feedbackMigration?: { paritySource?: { totalTimeoutMs?: number } } })
      .feedbackMigration?.paritySource?.totalTimeoutMs;
    // The account-follow-me cross-machine sign-in chain derives its four nested
    // budgets from this one operator knob — widening the remote scrape budget
    // must widen every budget above it, or the chain silently re-inverts and the
    // operator gets a bare 408 instead of the handler's classified outcome.
    const followMeRemoteScrapeTimeoutMs = (options.config as {
      multiMachine?: { accountFollowMe?: { remoteScrapeTimeoutMs?: number } };
    }).multiMachine?.accountFollowMe?.remoteScrapeTimeoutMs;
    this.app.use(requestTimeout(
      options.config.requestTimeoutMs,
      buildRequestTimeoutOverrides({ paritySourceTotalTimeoutMs, followMeRemoteScrapeTimeoutMs, defaultTimeoutMs: options.config.requestTimeoutMs }),
    ));
    // Freeze attribution: the last middleware before the routes, so the synchronous part of
    // every handler mounted below is attributed to its method and route pattern (observation only).
    this.app.use(spanMiddleware());

    // ── Token Ledger ──────────────────────────────────────────────────
    // Read-only token-usage observability. Reads Claude Code's per-session
    // JSONL transcripts and rolls up into SQLite. Never mutates source files.
    try {
      if (options.config.stateDir) {
        const serverDataDir = path.join(options.config.stateDir, 'server-data');
        fs.mkdirSync(serverDataDir, { recursive: true });
        // Configure the native-module healer so any rebuild events land in
        // the agent's state directory rather than the system tmp fallback.
        // TokenLedger constructor uses NativeModuleHealer.openWithHealSync
        // for its better-sqlite3 open call — without this stateDir wiring,
        // a NODE_MODULE_VERSION mismatch would still get healed but its
        // observability log would be hard to find.
        NativeModuleHealer.configure({ stateDir: options.config.stateDir });
        // Surface heal failures on the DegradationReporter alert path so a
        // failed better-sqlite3 rebuild produces a Telegram alert instead of
        // silently leaving SemanticMemory / TopicMemory / MemoryIndex /
        // TokenLedger unavailable.
        bridgeNativeHealToDegradation();
        const dbPath = path.join(serverDataDir, 'token-ledger.db');
        const claudeProjectsDir = path.join(os.homedir(), '.claude', 'projects');
        // Every config home a session can be routed to (fb-7e0b2088-ae5): the
        // process default, every ~/.claude* login on the host, and every
        // claude-code account in the subscription pool. Re-read each scan, so a
        // login enrolled after boot is picked up; de-duplicated by real path.
        const subscriptionPoolForRoots = options.subscriptionPool ?? null;
        const claudeProjectsDirs = () => claudeTranscriptRoots({ pool: subscriptionPoolForRoots });
        // Bound the first-boot scan: with deep history (eg one local agent
        // had 119k JSONLs / 12GB of transcripts), an unbounded synchronous
        // scan blocks the event loop for minutes. We cap per-tick work and
        // skip files older than the backfill window — the source JSONLs
        // remain authoritative if the operator wants to widen the window.
        this.tokenLedger = new TokenLedger({
          dbPath,
          claudeProjectsDir,
          claudeProjectsDirs,
          maxFileAgeMs: 30 * 24 * 60 * 60 * 1000, // 30 days
          maxFilesPerScan: 500,
          yieldEveryNFiles: 25,
          // Bounded Accumulation (Increment 2): per-store retention, dark by default.
          // The poller drives pruneToRetention on a sub-cadence; a no-op while disabled.
          retention: options.config.storage?.retention?.tokenLedger,
        });
      }
    } catch (err) {
      // @silent-fallback-ok: the token ledger is optional; init failure leaves it null and the server runs
      console.warn('[instar] token-ledger init failed (non-fatal):', err);
      this.tokenLedger = null;
    }

    options.scheduler?.setTokenLedger?.(this.tokenLedger);
    const bindJobTranscript = (session: import('../core/types.js').Session, nativeId: string) =>
      options.scheduler?.bindTokenLedgerJobSession?.(session, nativeId);
    if (this.tokenLedger && options.scheduler) options.sessionManager.setClaudeSessionBoundSink?.(bindJobTranscript);

    // ── SEC-164 part 1d: the credential sweeper (docs/specs/credential-scrub-at-rest.md §4) ──
    // Masks live keys in this agent's session records and logs where they sit. Off unless
    // security.credentialScrub.enabled (dev-gated); in dry run until inPlace is on. Never throws.
    try {
      const projectDir = options.config.projectDir;
      const subscriptionPoolForSweep = options.subscriptionPool ?? null;
      const ownSweepKeys = (): string[] => {
        const tg = options.config.messaging?.find((m) => m.type === 'telegram')?.config as { token?: string } | undefined;
        const sl = options.config.messaging?.find((m) => m.type === 'slack')?.config as { botToken?: string; appToken?: string } | undefined;
        return [options.config.authToken, tg?.token, sl?.botToken, sl?.appToken, (options.config.tunnel as { token?: string } | undefined)?.token]
          .filter((v): v is string => typeof v === 'string' && v.length > 0 && !/^[-+]?\d+$/.test(v));
      };
      let ownMatcher: { at: number; m: OwnCredentialMatcher } | null = null;
      this.credentialSweeper = new CredentialSweepRunner({
        projectDir, stateDir: options.config.stateDir,
        mode: credentialScrubModeReader(projectDir),
        intervalSeconds: () => {
          const v = (options.config as { security?: { credentialScrub?: { sweepIntervalSeconds?: unknown } } }).security?.credentialScrub?.sweepIntervalSeconds;
          return typeof v === 'number' && v > 0 ? v : 15;
        },
        loadVerdict: () => ((getActiveWorkAdmission()?.status() as { lastVerdict?: LoadVerdict } | undefined)?.lastVerdict ?? 'unknown'),
        configHomes: () => [...new Set(claudeTranscriptRoots({ pool: subscriptionPoolForSweep }).map((d) => path.dirname(d)))],
        codexHome: () => { try { return codexHomeFromConfig(); } catch { return null; } }, // @silent-fallback-ok — no Codex home, no Codex root
        ownCredentials: () => {
          const now = Date.now();
          if (!ownMatcher || now - ownMatcher.at > 60_000) ownMatcher = { at: now, m: new OwnCredentialMatcher(ownSweepKeys()) };
          return ownMatcher.m;
        },
        shortCredentialCount: () => ownSweepKeys().filter((v) => v.length < 12).length,
        patternsSource: DURABLE_SECRET_PATTERNS.map((p) => `${p.kind}:${p.regex.source}`).join('|'),
        report: (reason) => DegradationReporter.getInstance().report({
          feature: 'credentialScrub.sweeper', primary: 'Mask live keys in session records and logs where they sit',
          fallback: 'The sweeper waits and retries; new messages and logs are still masked as they are written',
          reason, impact: 'A key already in a session record or log may stay there until the sweeper runs again',
        }),
        evidence: (kind, reason, context) => { featureEvidence.record('credentialScrub', { kind, reason, context }); },
      });
      this.credentialSweeper.start();
    } catch (err) {
      console.warn('[instar] credential sweeper init failed (non-fatal):', err instanceof Error ? err.message : err);
      this.credentialSweeper = null;
    }

    // ── Unified Usage Ledger (docs/specs/unified-usage-ledger.md) ─────
    // Dev-gated (live on a development agent, dark on the fleet). Read-only against
    // source transcripts; writes only server-data/usage-ledger.db (git-sync excluded).
    // Separate from TokenLedger by design: nothing the old ledger, its routes or the
    // burn alerts see changes.
    try {
      if (options.config.stateDir && resolveDevAgentGate(options.config.usage?.ledger?.enabled, options.config)) {
        const projectDir = options.config.projectDir ?? process.cwd();
        const homes = [...new Set([path.resolve(projectDir), path.resolve(process.cwd())])];
        let otherHomes: string[] = [];
        try {
          const reg = JSON.parse(fs.readFileSync(agentRegistryPath(), 'utf-8')) as { agents?: Array<{ path?: string }> } | Array<{ path?: string }>;
          const list = Array.isArray(reg) ? reg : reg.agents ?? [];
          otherHomes = list.map(a => a.path).filter((p): p is string => typeof p === 'string' && !homes.includes(path.resolve(p)));
        } catch { /* @silent-fallback-ok: no registry means no other agents to exclude; membership still requires a spawn record or a cwd under this agent's own home. */ }
        const subscriptionPool = options.subscriptionPool;
        // quota-pacing step 3 (docs/specs/quota-pacing-spend-by-account.md): which account served each
        // row. Dev-gated separately; the column migration runs regardless (additive, idempotent).
        const servedStateDir = options.config.stateDir;
        const servedEnabled = () => resolveDevAgentGate(options.config.usage?.ledger?.servedAccount, options.config);
        const servedSwitch = new ServedSwitchHistory(servedStateDir);
        servedSwitch.note(servedEnabled());
        const identityChecks = new IdentityCheckLog({ stateDir: servedStateDir });
        options.quotaPoller?.setIdentityCheckLog?.(identityChecks);
        this.identityCheckLog = identityChecks;
        const credLedger = options.subscriptionEmailBinding as unknown as ServedLedgerView | undefined;
        const servedPoolAccounts = () => (subscriptionPool?.list() ?? []).map(a => ({
          id: a.id, framework: a.framework, configHome: a.configHome, provider: a.provider, email: a.email ?? null,
        }));
        const servedResolver = new ServedAccountResolver({
          pool: servedPoolAccounts,
          ledger: () => (credLedger && typeof credLedger.getAssignment === 'function' ? credLedger : null),
          checks: identityChecks,
          pollIntervalMs: 15 * 60_000,
        });
        const ledger = new UsageLedger({
          servedAccount: { enabled: () => { const on = servedEnabled(); servedSwitch.note(on); return on; }, resolver: servedResolver },
          dbPath: path.join(options.config.stateDir, 'server-data', 'usage-ledger.db'),
          machineId: options.meshSelfId ?? options.coordinator?.identity?.machineId ?? 'local',
          agentId: options.config.projectName ?? path.basename(projectDir),
          agentHomes: homes,
          otherAgentHomes: otherHomes,
          poolHomes: subscriptionPool ? () => subscriptionPool.transcriptHomes() : undefined,
        });
        if (process.env.CLAUDE_CONFIG_DIR) ledger.addClaudeRoot(process.env.CLAUDE_CONFIG_DIR, 'server-env');
        ledger.addClaudeRoot(path.join(os.homedir(), '.claude'), 'default');
        const sm = options.sessionManager as SessionManager;
        sm.setClaudeSessionBoundSink?.((session, claudeSessionId) => {
          bindJobTranscript(session, claudeSessionId);
          const configHome = typeof sm.configHomeForSession === 'function' ? sm.configHomeForSession(session.tmuxSession) : null;
          if (configHome) ledger.addClaudeRoot(configHome, 'session');
          ledger.recordBinding({
            sessionId: claudeSessionId,
            framework: 'claude-code',
            sessionKind: session.jobSlug ? 'job' : 'interactive',
            cwd: session.cwd ?? projectDir,
            topicId: session.telegramTopicId != null ? String(session.telegramTopicId) : null,
            jobSlug: session.jobSlug ?? null,
            runId: session.jobSlug ? session.id : null,
            accountId: session.subscriptionAccountId ?? null,
            validFrom: Date.now(),
          });
        });
        // Slice 2: Codex rollouts and every funnel one-shot (bounded, non-blocking queue).
        if (process.env.CODEX_HOME) ledger.addCodexRoot(process.env.CODEX_HOME, 'server-env');
        ledger.addCodexRoot(path.join(os.homedir(), '.codex'), 'default');
        setUsageInvocationSink((rec) => ledger.enqueueInvocation(rec));
        this.usageLedger = ledger;
        // Slice 4: the backed-up snapshot. Imported only when the live database is empty;
        // written hourly (never while empty) for BackupManager to copy.
        const snapshotPath = path.join(options.config.stateDir, 'server-data', 'usage-ledger.snapshot.db');
        try {
          const livePeers = new Set((options.resolvePeerUrls?.() ?? []).map(p => p.machineId));
          const imp = ledger.importSnapshotIfEmpty(snapshotPath, { isLivePoolMember: (id) => livePeers.has(id) });
          if (imp.outcome !== 'none') console.log(`[instar] usage-ledger snapshot: ${imp.outcome}${imp.fromMachine ? ` (from ${imp.fromMachine})` : ''}`);
        } catch (err) { /* @silent-fallback-ok: a snapshot that cannot be read leaves the live ledger to rebuild from source files; the outcome is in coverage */
          console.warn('[instar] usage-ledger snapshot import failed (non-fatal):', err);
        }
        // Equivalent-cost prices come from the manifest that ships INSIDE the instar package
        // (its scripts/ folder is published), not the agent's project dir — an agent install
        // has no source checkout, so the project dir has no manifest. Canonical points only.
        const usageThisDir = path.dirname(fileURLToPath(import.meta.url));
        const usagePkgRoot = [path.resolve(usageThisDir, '..', '..'), path.resolve(usageThisDir, '..', '..', '..')]
          .find(d => fs.existsSync(path.join(d, 'scripts', 'routing-prices.manifest.json'))) ?? projectDir;
        const usagePrices = new RoutingPriceAuthority({ projectDir: usagePkgRoot, stateDir: options.config.stateDir });
        const isUsageHolder = (): boolean => {
          try { return options.coordinator?.enabled ? options.coordinator.getSyncStatus().holdsLease : true; } catch { return false; }
        };
        const peerTarget = (machineId: string) => (options.resolvePeerUrls?.() ?? []).find(p => p.machineId === machineId) ?? null;
        const peerGet = async (machineId: string, route: string): Promise<{ status: number; body: unknown } | null> => {
          const peer = peerTarget(machineId);
          if (!peer) return null;
          const r = await poolPeerFetch(options.recordRopeResult, peer, route, {
            headers: { Authorization: `Bearer ${options.config.authToken}`, 'x-usage-proxied': '1' },
            signal: AbortSignal.timeout(8_000),
          });
          return { status: r.status, body: await r.json().catch(() => null) };
        };
        this.usagePuller = new UsagePoolPuller({
          ledger,
          peers: () => (options.resolvePeerUrls?.() ?? []).map(p => ({ machineId: p.machineId })),
          fetchPeer: async (machineId, route) => {
            const r = await peerGet(machineId, route);
            if (!r) throw new Error('no known address for that machine');
            if (r.status !== 200) throw new Error(`the machine answered HTTP ${r.status}`);
            return r.body;
          },
          isHolder: isUsageHolder,
        });
        this.usagePuller.start();
        // First pull a minute after boot (not at boot): keeps startup light and gives
        // the lease a moment to settle before the holder decides to pull.
        const firstPull = setTimeout(timedTick('AgentServer:usagePuller(first)', () => { void this.usagePuller?.pullAll(); }), 60_000);
        if (typeof firstPull.unref === 'function') firstPull.unref();
        this.usageRouteDeps = {
          ledger,
          prices: usagePrices,
          puller: this.usagePuller,
          isHolder: isUsageHolder,
          fromHolder: async (route) => {
            const holder = options.coordinator?.enabled ? options.coordinator.getSyncStatus().leaseHolder ?? null : null;
            if (!holder) return null;
            return peerGet(holder, route).catch(() => null);
          },
          fromPeer: (machineId, route) => peerGet(machineId, route),
          bearerOk: () => true,
          servedAccount: {
            enabled: servedEnabled,
            switchHistory: servedSwitch,
            fanOut: { config: options.config, resolvePeerUrls: options.resolvePeerUrls, recordRopeResult: options.recordRopeResult } as import('./poolFanOut.js').FanOutCtx,
            history: () => this.quotaPacingLedger ?? null,
            poolAccounts: servedPoolAccounts,
          },
        } as import('./usageRoutes.js').UsageRouteDeps;
        // The listing of every transcript file runs off the event loop (scanTickAsync):
        // done synchronously here it held the main thread for over a minute on a
        // contended disk and the supervisor killed the server (2026-11-13). The tick's
        // rules (one at a time, a stuck listing is reported) are in usageLedgerTick.ts.
        const usageTick = createUsageLedgerTick({
          getLedger: () => this.usageLedger,
          snapshotPath,
          // Ladder evidence (feature-ladders.json → usage.ledger): one "fired" an hour while ingest runs.
          onTick: (rep, tickMs) => {
            if (tickMs > 60_000) console.warn(`[instar] usage-ledger tick took ${Math.round(tickMs / 1000)} s (files read ${rep.filesRead}, pending ${rep.pending})`);
            featureEvidence.recordAtMostEvery('usage.ledger', 'tick', 60 * 60 * 1000, { kind: 'fired', reason: 'ingest-tick', context: { filesRead: rep.filesRead, rowsCounted: rep.rowsCounted, pending: rep.pending, tickMs } });
            // Ladder evidence (feature-ladders.json → usage.ledger.servedAccount): attribution ran this hour.
            if (servedEnabled()) featureEvidence.recordAtMostEvery('usage.ledger.servedAccount', 'tick', 60 * 60 * 1000, { kind: 'fired', reason: 'served-attribution-tick', context: { rowsCounted: rep.rowsCounted } });
          },
          onError: (err) => { /* @silent-fallback-ok: usage recording is observational; the next tick retries from the same checkpoints. */
            console.warn('[instar] usage-ledger tick failed (non-fatal):', err);
            featureEvidence.recordAtMostEvery('usage.ledger', 'tick-error', 60 * 60 * 1000, { kind: 'error', reason: 'ingest-tick-failed', context: { errorName: err instanceof Error ? err.name : 'unknown' } });
            if (servedEnabled()) featureEvidence.recordAtMostEvery('usage.ledger.servedAccount', 'tick-error', 60 * 60 * 1000, { kind: 'error', reason: 'ingest-tick-failed', context: { errorName: err instanceof Error ? err.name : 'unknown' } });
          },
          onStuck: (skipped, runningMs) => {
            console.warn(`[instar] usage-ledger tick has been running ${Math.round(runningMs / 60000)} min; ${skipped} ticks skipped behind it`);
            featureEvidence.recordAtMostEvery('usage.ledger', 'tick-stuck', 60 * 60 * 1000, { kind: 'error', reason: 'ingest-tick-stuck', context: { skipped, runningMs } });
          },
        });
        this.usageLedgerTimer = setInterval(timedTick('AgentServer:usageLedgerTimer', () => { void usageTick(); }), 60_000);
        if (typeof this.usageLedgerTimer.unref === 'function') this.usageLedgerTimer.unref();
      }
    } catch (err) { /* @silent-fallback-ok: a dev-gated observational store; the server runs fully without it. */
      console.warn('[instar] usage-ledger init failed (non-fatal):', err);
      this.usageLedger = null;
    }

    // Framework-Onboarding Mentor System issue ledger — read-only observability,
    // signal-only (never gates). Its two tables auto-create on first boot (spec
    // §14.3 — no schema migration needed). DELIBERATELY in its OWN try/catch,
    // independent of TokenLedger: a TokenLedger init failure (e.g. a stale
    // token-ledger.db schema on an existing agent) must NOT cascade and take the
    // mentor ledger + runner down with it. (Found in production: an agent whose
    // TokenLedger threw `no such column: attribution_key` had the mentor routes
    // 503 purely because the two were sequenced in one try block.)
    if (options.config.stateDir) {
      try {
        const serverDataDir = path.join(options.config.stateDir, 'server-data');
        fs.mkdirSync(serverDataDir, { recursive: true });
        this.frameworkIssueLedger = new FrameworkIssueLedger({
          dbPath: path.join(serverDataDir, 'framework-issue-ledger.db'),
        });
        this.mentorRunner = this.buildMentorRunner(this.frameworkIssueLedger, options, serverDataDir);
      } catch (err) { // @silent-fallback-ok — warning plus explicit unavailable subsystem state
        console.warn('[instar] framework-issue-ledger init failed (non-fatal):', err);
        this.frameworkIssueLedger = null;
        this.mentorRunner = null;
      }
    }

    // Parallel-Work Awareness, Phase A (docs/specs/parallel-activity-coherence.md):
    // a thin CROSS-topic read index over the EXISTING Topic-Intent layer. No new
    // store; reads {stateDir}/topic-intent/*.json. Own try/catch (cascade isolation).
    // `running` is enriched from the live session list (which topics have a session now).
    if (options.config.stateDir) {
      try {
        const runningTopics = (): Set<number> => {
          // A Session carries no topic field — the topic<->session link lives in
          // the messaging adapter's registry, keyed on the tmux session name.
          // This is the SAME resolution GET /sessions uses to attach platformId.
          // Reading `s.topicId` here (behind a cast asserting a field the type
          // does not declare) made this set permanently empty, so `running` was
          // false for every topic since it shipped. See runningTopicIds().
          try {
            const resolve = (name: string): number | null | undefined =>
              options.telegram?.getTopicForSession?.(name);
            return runningTopicIds(options.sessionManager.listRunningSessions(), resolve);
          } catch { /* best-effort */ }
          return new Set<number>();
        };
        // CMT-810: the ACTION-derived write path. Notes are written by the
        // action-claim observe route the moment a turn claims an action or asks the
        // operator to approve one; the index reads them so a topic's focus is current
        // even while its conversational intent refs lag (the 2026-10-14 incident:
        // a 14:34 restart request behind a 14:13 goal, for two hours).
        const notesCfg = (options.config as { parallelWork?: { actionNotes?: { windowHours?: number } } })
          .parallelWork?.actionNotes;
        const windowHours = typeof notesCfg?.windowHours === 'number' && notesCfg.windowHours > 0 ? notesCfg.windowHours : 24;
        this.topicActionNotes = new TopicActionNoteStore({ stateDir: options.config.stateDir });
        this.parallelActivityIndex = new ParallelActivityIndex({
          stateDir: options.config.stateDir,
          isRunning: (topicId) => runningTopics().has(topicId),
          actionNotes: this.topicActionNotes,
          actionNoteWindowMs: windowHours * 60 * 60 * 1000,
        });
      } catch (err) {
        console.warn('[instar] parallel-activity-index init failed (non-fatal):', err);
        this.parallelActivityIndex = null;
        this.topicActionNotes = null;
      }
    }

    // Parallel-Work Awareness, Phase B — the proactive overlap councilor sentinel.
    // DEV-GATED (CMT-1438): `enabled` is OMITTED from the ConfigDefaults block so the
    // developmentAgent gate decides — LIVE on a dev agent (the dogfooding ground),
    // DARK on the fleet. When on, it ticks on a cadence over the index, detects
    // cross-topic overlap, and emits ONE in-process nudge event (no listener wired).
    // Signal-only. Own try/catch (cascade isolation). Every transition is audited to
    // logs/sentinel-events.jsonl (house pattern). D4-verified observe-only.
    const pwsEnabled = resolveDevAgentGate(options.config.monitoring?.parallelWorkSentinel?.enabled, options.config);
    if (pwsEnabled && this.parallelActivityIndex && options.config.stateDir) {
      try {
        const index = this.parallelActivityIndex;
        const auditPath = path.join(options.config.stateDir, 'logs', 'sentinel-events.jsonl');
        this.parallelWorkSentinel = new ParallelWorkSentinel({
          getActivities: (nowMs) => index.activities(nowMs),
          audit: (ev) => {
            try {
              fs.appendFileSync(
                auditPath,
                JSON.stringify({ ts: new Date(ev.atMs).toISOString(), kind: `parallel-work:${ev.kind}`, pair: ev.pair }) + '\n',
              );
            } catch { /* best-effort audit; never break the tick */ }
          },
        });
        // Cadence (default 15 min). Lease-gating for multi-machine is a refinement;
        // shipping dark + single-machine common, so the tick runs when enabled.
        const cadenceMs = (options.config.monitoring?.parallelWorkSentinel?.cadenceMinutes ?? 15) * 60 * 1000;
        this.parallelWorkSentinelTimer = setInterval(timedTick('AgentServer:parallelWorkSentinelTimer', () => {
          try { this.parallelWorkSentinel?.tick(Date.now()); } catch { /* never throw from the cadence */ }
        }), cadenceMs);
        if (typeof this.parallelWorkSentinelTimer.unref === 'function') this.parallelWorkSentinelTimer.unref();
        // CMT-810 (Defect 2): make the sentinel VERIFIABLE. Register its runtime
        // getter so GET /guards grades it on-confirmed from a real lastTickAt instead
        // of on-unverified/not-instrumented forever — and run an early first tick so
        // the row does not read on-stale for a whole cadence after every boot.
        options.guardRegistry?.register('monitoring.parallelWorkSentinel.enabled', () =>
          this.parallelWorkSentinel?.guardStatus() ?? { enabled: false });
        const initialDelaySec = options.config.monitoring?.parallelWorkSentinel?.initialTickDelaySeconds ?? 30;
        if (initialDelaySec > 0) {
          const first = setTimeout(timedTick('AgentServer:parallelWorkSentinel(first)', () => {
            try { this.parallelWorkSentinel?.tick(Date.now()); } catch { /* never throw from the cadence */ }
          }), initialDelaySec * 1000);
          if (typeof first.unref === 'function') first.unref();
          this.parallelWorkSentinelInitialTimer = first;
        }
      } catch (err) {
        console.warn('[instar] parallel-work-sentinel init failed (non-fatal):', err);
        this.parallelWorkSentinel = null;
      }
    }

    // Per-feature LLM metrics ledger — read-only observability for every gate/
    // sentinel's cost + hit-rate (docs/specs/llm-feature-metrics-spec.md). Own
    // try/catch, independent of the other ledgers (same cascade-isolation as
    // FrameworkIssueLedger). Phase 1a: this store + the /metrics/features route.
    // Phase 1b: the funnel tap — setFeatureMetricsRecorder() registers this
    // ledger as the module-level recorder every CircuitBreakingIntelligenceProvider
    // reads, so the single funnel writes per-feature metrics for ALL LLM systems.
    if (options.config.stateDir) {
      try {
        const serverDataDir = path.join(options.config.stateDir, 'server-data');
        fs.mkdirSync(serverDataDir, { recursive: true });
        // routing-control-room-spend Increment A: the daily spend rollup is maintained
        // only where the read-only spend view is live (dev agents; dark on the fleet).
        // The `door` column + batched prune are always active (additive/safe); this flag
        // bounds fleet blast radius to just the (tiny) daily-aggregate writes.
        const routingSpendCfg = (options.config as {
          routingSpend?: { enabled?: boolean; tokenRollupRetentionDays?: number };
        }).routingSpend;
        const routingSpendOn = resolveDevAgentGate(routingSpendCfg?.enabled, options.config);
        // The operator's RAW decision-row retention — threaded into the ledger
        // as the by_model reconcile's freeze-don't-zero floor
        // (benchmark-divergence-detector §Durable schema): the reconcile must
        // never zero a by_model day whose raw truth the prune already removed.
        const rawQualityRetentionDays =
          (options.config as { provenance?: { quality?: { decisionRetentionDays?: number } } }).provenance?.quality
            ?.decisionRetentionDays ?? 90;
        this.featureMetricsLedger = new FeatureMetricsLedger({
          dbPath: path.join(serverDataDir, 'feature-metrics.db'),
          maintainSpendRollup: routingSpendOn,
          rawRetentionDays: rawQualityRetentionDays,
        });
        // Phase 1b: wire the funnel → ledger. One injection point covers every
        // wrapped provider (current and future). Null-safe; no-op if it failed above.
        setFeatureMetricsRecorder(this.featureMetricsLedger);

        // LLM-Decision Quality Meter (llm-decision-quality-meter §5.5/§5.7):
        // the settlement recorder + annotate chokepoint, injected beside the
        // metrics recorder (the same module-singleton pattern — a constructor
        // option would reach only the one shared router; the singleton reaches
        // any instance). Gate resolution lives inside the recorder
        // (resolveDevAgentGate on provenance.uniformSeam.enabled; dryRun
        // default TRUE). machineId8 = the pool/mesh self id's first 8 chars
        // (§5.1.1 — the FD10 id segment); absent on single-machine installs.
        // Own try/catch: a recorder failure must never break the ledger block.
        try {
          installDecisionQualityRecorder(
            new DecisionQualityRecorderImpl({
              ledger: this.featureMetricsLedger,
              judgmentProvenance: options.judgmentProvenance ?? null,
              config: options.config,
              log: (m) => console.log(m),
            }),
          );
          setDecisionQualityMachineId(options.meshSelfId ?? null);
        } catch (err) {
          // @silent-fallback-ok: loud warn + the seam degrades to the null-recorder
          // no-op (the router's settlement write is a clean no-op without it) —
          // observability init must never break the ledger block or the server.
          console.warn('[instar] decision-quality recorder init failed (non-fatal — settlement seam stays no-op):', err);
        }

        // Benchmark-Divergence Detector (docs/specs/benchmark-divergence-detector.md
        // FD8/FD13): the stage-3 ANALYZE engine. Constructed whenever the ledger
        // exists — the dev-agent gate + dryRun are resolved INSIDE the analyzer at
        // call time, so a dark agent carries an inert instance and the routes 503.
        try {
          const peerExtraAllowlist = (options.config.multiMachine as { peerUrlAllowlist?: string[] } | undefined)
            ?.peerUrlAllowlist;
          this.benchmarkDivergenceAnalyzer = new BenchmarkDivergenceAnalyzer({
            ledger: this.featureMetricsLedger,
            config: options.config,
            machineId: options.meshSelfId ?? 'local',
            // Single-machine (no coordinator) counts as holder (FD8).
            isHolder: () => (options.coordinator?.enabled ? options.coordinator.getSyncStatus().holdsLease : true),
            holderMachineId: () =>
              options.coordinator?.enabled ? options.coordinator.getSyncStatus().leaseHolder ?? null : options.meshSelfId ?? 'local',
            resolvePeerUrls: options.resolvePeerUrls ?? null,
            // Only a URL is known at this injected boundary, so the kind is the explicit
      // `last-known-url` value rather than an absent argument.
      isPeerUrlAllowed: (url) => isPeerUrlAllowedForCredentials({ url, kind: 'last-known-url' }, peerExtraAllowlist).ok,
            authToken: options.config.authToken,
          });
        } catch (err) {
          // @silent-fallback-ok: the detector is observe-only — a failed init
          // leaves the routes answering 503, never breaks the ledger block.
          console.warn('[instar] benchmark-divergence analyzer init failed (non-fatal):', err);
          this.benchmarkDivergenceAnalyzer = null;
        }

        // The reporting price authority (Layer 1) — reviewed manifest + machine-local
        // observed/overlay/credits. Read-only; constructed only when the view is live.
        if (routingSpendOn) {
          try {
            this.routingPriceAuthority = new RoutingPriceAuthority({
              projectDir: options.config.projectDir,
              stateDir: options.config.stateDir,
            });
          } catch (err) {
            // @silent-fallback-ok — this read-only price view reports its startup failure and stays unavailable.
            console.warn('[instar] routing-price-authority init failed (non-fatal):', err);
            this.routingPriceAuthority = null;
          }
        }

        // ── Layer 1c provider-report store + reconciliation sweep (FD-21 —
        // REPORTING-only; rides the same dev-gated view flag as the summary;
        // structurally excluded from the money gate, which imports nothing here).
        if (routingSpendOn) {
          try {
            const rsCfg = (options.config as {
              routingSpend?: { providerReportRetentionDays?: number; reconciliation?: { sweepIntervalHours?: number; driftAlertPct?: number } };
            }).routingSpend;
            this.providerCostReportStore = new ProviderCostReportStore({
              dbPath: path.join(options.config.stateDir, 'server-data', 'provider-cost-reports.db'),
              retentionDays: rsCfg?.providerReportRetentionDays ?? 400,
            });
            this.providerCostReportStore.prune(); // boot prune (batched — scal-F4)
            // gemini-payg §2: metered keys come from the caps store + defaults, never
            // the routing chains (which no longer carry a metered gemini position).
            const doorToKey = new Map(
              meteredKeyDoors().filter((m) => !m.retired).map((m) => [m.door, m.keyRef]),
            );
            const sweep = new ProviderReconciliationSweep({
              store: this.providerCostReportStore,
              // Internal-derived per (keyRef, door): the metered doors' daily token
              // buckets × the as-of reviewed price (the same reporting math the
              // summary uses) — reporting-side reads only, never the money mutex.
              internalDerivedUsd: (sinceMs, untilMs) => {
                const ledger = this.featureMetricsLedger;
                const prices = this.routingPriceAuthority;
                if (!ledger || !prices) return [];
                prices.reloadIfChanged();
                const sinceDays = Math.max(1, Math.ceil((untilMs - sinceMs) / 86_400_000) + 1);
                const buckets = ledger.spendTokenRollupDaily({ sinceDays });
                const agg = new Map<string, { keyRef: string; door: string; internalUsd: number }>();
                for (const b of buckets) {
                  const keyRef = doorToKey.get(b.door);
                  if (!keyRef) continue; // metered doors only
                  if (b.bucketStartMs < sinceMs - 86_400_000 || b.bucketStartMs > untilMs) continue;
                  const res = prices.resolve(b.door, b.modelId, b.bucketStartMs);
                  const cost = prices.reportingCost(res, b.tokensIn, b.tokensOut, b.tokensCached);
                  const e = agg.get(`${keyRef} ${b.door}`) ?? { keyRef, door: b.door, internalUsd: 0 };
                  e.internalUsd += cost.grossUsd;
                  agg.set(`${keyRef} ${b.door}`, e);
                }
                return [...agg.values()];
              },
              committedUsd: (keyRef) => {
                try {
                  return this.meteredSpendLedger?.committed(keyRef).committedLifetimeUsd ?? null;
                } catch {
                  // @silent-fallback-ok: committed is holder-known enrichment; a
                  // read failure records the comparison provider-vs-internal only.
                  return null;
                }
              },
              // The Increment-C emit surface (late-bound; dispatcher dryRun-soaked).
              onDrift: (keyRef, door, driftPct) => this.spendAlertEmitters?.onReconciliationDrift(keyRef, door, driftPct),
              driftAlertPct: rsCfg?.reconciliation?.driftAlertPct ?? 10,
            });
            const sweepMs = Math.max(1, rsCfg?.reconciliation?.sweepIntervalHours ?? 6) * 60 * 60 * 1000;
            this.reconSweepTimer = setInterval(timedTick('AgentServer:reconSweepTimer', () => void sweep.run()), sweepMs);
            this.reconSweepTimer.unref?.();
          } catch (err) {
            // @silent-fallback-ok: loud warn — a broken provider-report layer
            // degrades every row to internal-derived (labeled); it never touches
            // money admission or the router path.
            console.warn('[instar] provider-cost report layer init failed (non-fatal — internal-derived reporting remains):', err);
            this.providerCostReportStore = null;
          }
        }

        // ── Increment B MONEY layer (routing-control-room-spend §Layer 3 / Surface 2).
        // EXPLICIT enable only (`routingSpend.money.enabled === true`) — a documented
        // DARK_GATE_EXCLUSIONS action-bearing case (FD-16): NEVER resolveDevAgentGate.
        // Even enabled, every door stays deny-by-default until a per-door PIN go-live.
        const moneyCfg = (options.config as {
          routingSpend?: { money?: { enabled?: boolean; reserveTtlMs?: number } };
        }).routingSpend?.money;
        // MLE-1: intent is an OR over TWO sources — the config key AND the
        // operator's durable flag. Constructing on the config key alone would
        // make the whole enable surface inert: the operator's PIN-committed
        // enable would persist, promise "the layer comes up on the next server
        // restart", and then the restart would construct nothing, leaving the
        // state stuck at `enable-pending-restart` forever. That defect was found
        // by running the flow against a real server, not by reading the spec.
        this.moneyLayerEnableStore = new MoneyLayerEnableStore({ stateDir: options.config.stateDir });
        const moneyIntentEnabled = moneyLayerShouldConstruct({
          configEnabled: moneyCfg?.enabled === true,
          operatorEnabled: this.moneyLayerEnableStore.operatorEnabled(),
        });
        if (moneyIntentEnabled) {
          try {
            this.meteredSpendLedger = new MeteredSpendLedger({
              stateDir: options.config.stateDir,
              reserveTtlMs: moneyCfg?.reserveTtlMs,
              // The current period zone per key comes from the PIN caps store
              // (gemini-payg §5); rows keep the period they were charged to.
              zoneForKey: (keyRef) => {
                try {
                  return this.routingSpendCapsStore?.read().caps[keyRef]?.periodTimeZone;
                } catch {
                  // @silent-fallback-ok: an unreadable store makes the gate fail closed
                  // on its own read; here it only picks which period the totals view rolls to.
                  return undefined;
                }
              },
            });
            setActiveMeteredSpendLedger(this.meteredSpendLedger);
            this.routingSpendCapsStore = new RoutingSpendCapsStore({
              stateDir: options.config.stateDir,
              // The RESERVED cap-gate probe door is a known keyRef/door so the
              // schema validator accepts it. It is deliberately NOT added to
              // METERED_ROUTING_DOORS / DEFAULT_METERED_CAPS: those drive the
              // operator's arming UI, the spend summaries and the bench coverage
              // map, and the probe door must appear in none of them (T41).
              // Retired keyRefs (metered_gemini_bench) stay known so an existing
              // caps file holding one loads unchanged (gemini-payg §10).
              knownKeyRefs: new Set([...knownMeteredKeyRefs(), PROBE_KEY_REF]),
              knownDoors: new Set([...METERED_ROUTING_DOORS, PROBE_DOOR] as string[]),
            });
            this.spendPlanStore = new RenderedPlanStore();
            // gemini-payg §6: the money layer's machine id is the MESH id. `config.machineId`
            // is unset on most agents, so the old fallback made every machine of a pool call
            // itself 'single-machine' — and pass the designation check together.
            const machineId = this.meshSelfId ?? (options.config as { machineId?: string }).machineId ?? 'single-machine';
            // The reserved cap-gate probe door, installed idempotently so the
            // readiness probe has an ordinary live door to be refused by.
            this.routingSpendCapsStore.ensureProbeDoor(machineId);
            const poolOn = (options.config as {
              multiMachine?: { sessionPool?: { enabled?: boolean; stage?: string } };
            }).multiMachine?.sessionPool?.enabled === true;
            this.meteredSpendGate = this.routingPriceAuthority
              ? new MeteredSpendGate({
                  ledger: this.meteredSpendLedger,
                  prices: this.routingPriceAuthority,
                  capsStore: this.routingSpendCapsStore,
                  machineId,
                  // Increment C observer (signal-only, late-bound — the alert layer
                  // constructs after this block; null while dark).
                  onGateEvent: (ev) => this.spendAlertEmitters?.onGateEvent(ev),
                  // Single-machine trivially self-confirms (it IS the pool). On a
                  // multi-machine pool the REAL designation re-confirmation plumbing
                  // lands with the metered dispatch seam — until then the gate
                  // SELF-FENCES (fails closed) there, the safe direction, matching
                  // the spec's own "paid routing is single-machine until D".
                  // gemini-payg §6: on a pool, the holder's active designation echo
                  // (MeteredLaneRuntime) is the positive confirmation; absent or unknown
                  // ⇒ null, which still self-fences.
                  leaseConfirmedAgoMs: () => (poolOn ? (this.meteredLaneRuntime?.leaseConfirmedAgoMs() ?? null) : 0),
                })
              : null;
            // Reserve-expiry sweep: at boot + cadence (money-side; takes the per-key mutex).
            // @silent-fallback-ok: a failed sweep pass retries on the next cadence tick;
            // un-expired reserves only ever OVER-count committed (the safe direction).
            const sweep = () => void this.meteredSpendLedger?.sweepExpired().catch(() => {});
            sweep();
            this.meteredSweepTimer = setInterval(timedTick('AgentServer:meteredSpendSweep', sweep), 5 * 60 * 1000);
            this.meteredSweepTimer.unref?.();

            // Stale-price / observed-drift alerts ride Increment B (C5-5: stale pricing
            // changes money ADMISSION behavior, so its alarm belongs to the money
            // increment) on the minimal resolver foundation — ladder + lifeline fallback.
            const alertsCfg = (options.config as {
              routingSpend?: { alerts?: { telegramTopicId?: number | null }; money?: { priceStaleCheckIntervalHours?: number } };
            }).routingSpend;
            const tg = this.telegramAdapter;
            if (tg) {
              this.spendAlertResolver ??= this.buildSpendAlertResolver(tg, options.config, poolOn);
              const staleCheck = () => {
                try {
                  const prices = this.routingPriceAuthority;
                  const caps = this.routingSpendCapsStore;
                  const resolver = this.spendAlertResolver;
                  if (!prices || !caps || !resolver) return;
                  prices.reloadIfChanged();
                  const store = caps.read();
                  for (const [door, g] of Object.entries(store.goLive)) {
                    if (!g.enabled) continue; // staleness only alarms where money can move
                    const res = prices.resolve(door, '__staleness-probe__', Date.now());
                    if (res.priceStale && res.newestPointAgeDays !== null) {
                      const meta = prices.doorMetaFor(door);
                      const alert = buildStalePriceAlert(door, res.newestPointAgeDays, meta?.freshnessSlaDays ?? DEFAULT_FRESHNESS_SLA_DAYS);
                      // Increment C: prefer the dispatcher (lane dedup + coalescing +
                      // dryRun soak); the B resolver-direct path remains the fallback
                      // when the alert layer is dark (byte-identical B behavior).
                      const dispatcher = this.spendAlertDispatcher;
                      if (dispatcher) void dispatcher.dispatch(alert);
                      else void resolver.emit(alert);
                    }
                  }
                } catch {
                  // @silent-fallback-ok: the alert cadence is observability — a failed
                  // pass retries next tick; it must never disturb the server loop.
                }
              };
              const staleIntervalMs = Math.max(1, alertsCfg?.money?.priceStaleCheckIntervalHours ?? 6) * 60 * 60 * 1000;
              staleCheck();
              this.spendAlertTimer = setInterval(timedTick('AgentServer:spendAlertStaleCheck', staleCheck), staleIntervalMs);
              this.spendAlertTimer.unref?.();
            }
          } catch (err) {
            // @silent-fallback-ok: NOT a silent fallback — fail CLOSED, loudly: a
            // money-layer init failure leaves every component null, the routes 503,
            // and no metered admission is possible anywhere.
            console.error('[instar] routing-spend MONEY layer init FAILED (fail-closed — money routes 503):', err);
            this.meteredSpendLedger = null;
            setActiveMeteredSpendLedger(null);
            this.routingSpendCapsStore = null;
            this.meteredSpendGate = null;
            this.spendPlanStore = null;
            // The enable surface must know construction was ATTEMPTED and FAILED,
            // so it reports `construction-failed` with a component rather than the
            // clean-looking `enable-pending-restart` (§3).
            this.moneyConstructionFailure = String(err);
          }
          // Construction can also fail WITHOUT throwing: the gate is only built
          // when the Increment-A price authority exists, and that rides its own
          // dev gate. Left unrecorded, the surface would report
          // `enable-pending-restart` — telling the operator a restart will fix
          // something a restart cannot fix, because the missing dependency will
          // still be missing. Naming the component is the honest answer, and
          // this case was found by driving the flow on a real server where the
          // price authority happened to be dark.
          if (!this.moneyConstructionFailure && this.meteredSpendGate === null) {
            this.moneyConstructionFailure = this.routingPriceAuthority === null
              ? 'routing-price-authority-absent (the Increment-A spend view is dark on this agent, so the cap gate cannot be built)'
              : 'metered-spend-gate-absent';
          }
        }


        // ── Increment C alert layer (routing-control-room-spend §Surface 2 Alerts).
        // dryRun-FIRST live-on-dev (FD-16): `routingSpend.alerts.enabled` rides the
        // dev-agent gate; `alerts.dryRun` defaults TRUE so a dev agent soaks the
        // dispatch decisions in logs/routing-spend-alerts.jsonl before anything is
        // delivered. Independent of the money layer — door-dark/fallback alerts can
        // flow with no door ever armed (that is WHY the SERVING lease owns creation).
        try {
          const alertsCfgC = (options.config as {
            routingSpend?: { alerts?: { enabled?: boolean; dryRun?: boolean } };
          }).routingSpend?.alerts;
          const alertsOn = resolveDevAgentGate(alertsCfgC?.enabled, options.config);
          const tgC = this.telegramAdapter;
          if (alertsOn && tgC) {
            const poolOnC = (options.config as {
              multiMachine?: { sessionPool?: { enabled?: boolean } };
            }).multiMachine?.sessionPool?.enabled === true;
            this.spendAlertResolver ??= this.buildSpendAlertResolver(tgC, options.config, poolOnC);
            const auditPath = path.join(options.config.projectDir, 'logs', 'routing-spend-alerts.jsonl');
            const auditSink = (entry: Record<string, unknown>) => {
              try {
                fs.mkdirSync(path.dirname(auditPath), { recursive: true });
                fs.appendFileSync(auditPath, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n', { mode: 0o600 });
              } catch {
                // @silent-fallback-ok: the audit line is observability — never blocks dispatch.
              }
            };
            const channel = new TelegramSpendTopicChannel({
              resolver: this.spendAlertResolver,
              sendToTopic: async (topicId, text) => {
                const result = await withNotificationEnvelope(stampSpendNotification(), async () => (tgC)!.sendToTopic(topicId, text));
                return 'recorded' in result && result.recorded ? result : true;
              },
              lifelineTopicId: () => tgC.getLifelineTopicId(),
              // Money-critical kinds ride the durable relay when the store opens
              // (retry-until-delivered — delivery-robustness Layers 2/3; the
              // DeliveryFailureSentinel drains this store). Opened lazily,
              // per-agent-id isolated, degrade-to-direct-send on ANY failure.
              enqueueDurable: (topicId, text) => {
                // The mandatory origin outbox owns durable gated delivery; preserve its typed receipt.
                if (tgC.selectivity?.isEnforcing()) return false;
                try {
                  this.spendAlertRelayStore ??= SpendAlertRelayStore.open(options.config.projectName, options.config.stateDir);
                  const store = this.spendAlertRelayStore;
                  const id = spendAlertDeliveryId(topicId, text);
                  return store.enqueue({
                    delivery_id: id,
                    topic_id: topicId,
                    text_hash: id,
                    message_metadata: JSON.stringify({ messageKind: 'automated', senderClass: 'script' }),
                    text,
                    http_code: 0,
                    attempted_port: options.config.port ?? 0,
                    next_attempt_at: new Date().toISOString(),
                  });
                } catch {
                  // @silent-fallback-ok: no sqlite / store unavailable — the channel
                  // degrades to the direct send + lifeline ladder (delivery degrades,
                  // never dies; the dispatcher's latch still requires a confirmed leg).
                  return false;
                }
              },
              audit: auditSink,
            });
            this.spendAlertDispatcher = new SpendAlertDispatcher({
              channels: [channel],
              dryRun: alertsCfgC?.dryRun !== false, // FD-16 dryRun-first
              auditPath,
            });
            const machineIdC = (options.config as { machineId?: string }).machineId ?? 'single-machine';
            this.spendAlertEmitters = new SpendAlertEmitters({
              dispatcher: this.spendAlertDispatcher,
              machineId: machineIdC,
            });
          }
        } catch (err) {
          // @silent-fallback-ok: loud warn — a broken alert layer degrades to the
          // Increment-B behavior (resolver-direct stale-price emission); it never
          // touches money admission or the router path.
          console.warn('[instar] routing-spend alert layer init failed (non-fatal — B-level alerts remain):', err);
          this.spendAlertDispatcher = null;
          this.spendAlertEmitters = null;
        }

        // Observable Intelligence × Responsible Resource: the audit trail is kept
        // long enough to see behaviour/performance trends, then aged out — never
        // hoarded forever. Default 30d; tune via monitoring.featureMetrics.retentionDays
        // (0/negative disables pruning). Prune once at boot + every 6h thereafter.
        const fmCfg = (options.config as {
          monitoring?: { featureMetrics?: { retentionDays?: number } };
        }).monitoring?.featureMetrics;
        const retentionDays = fmCfg?.retentionDays ?? 30;
        // The daily spend rollup has its OWN (longer) horizon, decoupled from the 30d raw
        // rows (routing-control-room-spend scal-F3) — default 400 days.
        const rollupRetentionDays = routingSpendCfg?.tokenRollupRetentionDays ?? 400;
        // Decision-quality substrate retention (llm-decision-quality-meter §5.5):
        // the four quality tables carry their OWN 90d horizon, decoupled from both
        // the 30d raw rows and the spend rollup. The quality arm on the condition
        // below keeps this timer constructed even when featureMetrics retention is
        // 0 and routing-spend is dark — without it the quality tables would never
        // prune and the periodic reconcile would never run (INT/LES r3).
        const qualityCfg = (options.config as {
          provenance?: { quality?: { decisionRetentionDays?: number; rollupRetentionDays?: number } };
        }).provenance?.quality;
        const qualityDecisionRetentionDays = qualityCfg?.decisionRetentionDays ?? 90;
        const qualityRollupRetentionDays = qualityCfg?.rollupRetentionDays ?? 90;
        const qualityPruneOn = qualityDecisionRetentionDays > 0 || qualityRollupRetentionDays > 0;
        if (retentionDays > 0 || routingSpendOn || qualityPruneOn) {
          const retentionMs = retentionDays * 24 * 60 * 60 * 1000;
          const prune = () => {
            try { if (retentionDays > 0) this.featureMetricsLedger?.pruneOlderThan(Date.now() - retentionMs); } catch { /* @silent-fallback-ok: retention prune is best-effort housekeeping — a failed prune just leaves old rows for the next tick */ }
            try { if (routingSpendOn && rollupRetentionDays > 0) this.featureMetricsLedger?.pruneSpendRollup(rollupRetentionDays); } catch { /* @silent-fallback-ok: rollup prune is best-effort housekeeping */ }
            // Quality-substrate housekeeping (§5.5): per-table prunes + the PERIODIC
            // arm of the bounded rollup reconcile (window 30d, mirroring spend; the
            // boot arm runs in the ledger constructor — the fold is idempotent).
            // Grading cursors: never pruned while their decision point is registered
            // — the census wiring (§5.6) threads the registered ids here when it
            // lands; until then only ≥horizon-stale cursors (abandoned points whose
            // grading job hasn't re-stamped them in 90d) are eligible.
            try {
              if (qualityDecisionRetentionDays > 0) {
                this.featureMetricsLedger?.pruneDecisionQuality(qualityDecisionRetentionDays);
                this.featureMetricsLedger?.pruneDecisionOutcomes(qualityDecisionRetentionDays);
                this.featureMetricsLedger?.pruneGradingCursors(qualityDecisionRetentionDays);
              }
              if (qualityRollupRetentionDays > 0) this.featureMetricsLedger?.pruneQualityRollup(qualityRollupRetentionDays);
              // benchmark-divergence-detector §Durable schema: the by_model
              // rollup + analysis watermark carry their OWN retention knob
              // (byModelRetentionDays, default 180 — P19 bounded), decoupled
              // from the meter's clocks; the reconcile carries the operator's
              // raw retention as its freeze-don't-zero floor.
              const bdRetentionDays = (options.config as {
                benchmarkDivergence?: { byModelRetentionDays?: number };
              }).benchmarkDivergence?.byModelRetentionDays ?? 180;
              if (bdRetentionDays > 0) {
                this.featureMetricsLedger?.pruneQualityRollupByModel(bdRetentionDays);
                this.featureMetricsLedger?.pruneBenchmarkWatermarks(bdRetentionDays);
              }
              this.featureMetricsLedger?.reconcileQualityRollup(30, { rawRetentionDays: qualityDecisionRetentionDays });
            } catch { /* @silent-fallback-ok: quality housekeeping is best-effort — a failed pass leaves rows for the next tick */ }
          };
          // First pass a minute after start, not in the constructor: it held the main
          // thread before listen, repeating the fold the ledger constructor just ran.
          setTimeout(timedTick('AgentServer:featureMetricsPrune(first)', prune), 60_000).unref?.();
          this.featureMetricsPruneTimer = setInterval(timedTick('AgentServer:featureMetricsPrune', prune), 6 * 60 * 60 * 1000);
          // Don't keep the event loop alive solely for retention housekeeping.
          this.featureMetricsPruneTimer.unref?.();
        }
      } catch (err) {
        console.warn('[instar] feature-metrics-ledger init failed (non-fatal):', err);
        this.featureMetricsLedger = null;
      }
    }

    // NOTE ON PLACEMENT — this block is deliberately OUTSIDE the feature-metrics
    // try/catch above. It used to sit inside it, which meant an unrelated
    // FeatureMetricsLedger failure jumped straight to that catch and left the
    // enable surface null — the money layer's only door silently missing
    // because an observability ledger failed. Found by the second-pass
    // reviewer. Its own try/catch below is the ONLY thing that may disable it.
    // ── The money-layer OPERATOR ENABLE SURFACE
    // (docs/specs/money-layer-operator-enable-surface.md, Phase 1).
    //
    // CONSTRUCTED UNCONDITIONALLY, unlike the layer it governs. Its six
    // routes are PRE-GATE: they must work while the money layer is off,
    // because they are the door to turning it on. A surface built only when
    // the thing it enables is already enabled would be a switch inside the
    // locked room — which is exactly the gap this feature closes.
    try {
      const enableStore = this.moneyLayerEnableStore ?? new MoneyLayerEnableStore({ stateDir: options.config.stateDir });
      this.moneyLayerEnableStore = enableStore;
      const enableAudit = new MoneyLayerAuditLog({ stateDir: options.config.stateDir });
      const surfaceMachineId = this.meshSelfId ?? (options.config as { machineId?: string }).machineId ?? 'single-machine';
      this.moneyLayerAudit = enableAudit;
      this.moneyLayerEnableSurface = new MoneyLayerEnableSurface({
        store: enableStore,
        audit: enableAudit,
        machineId: surfaceMachineId,
        machineNickname: (options.config as { machineNickname?: string }).machineNickname ?? null,
        configEnabled: () => (options.config as { routingSpend?: { money?: { enabled?: boolean } } }).routingSpend?.money?.enabled === true,
        configSnapshotAt: () => this.configSnapshotAt,
        componentsConstructed: () => this.meteredSpendGate !== null && this.meteredSpendLedger !== null,
        gate: () => this.meteredSpendGate,
        capsSnapshot: () => {
          try {
            return this.routingSpendCapsStore?.read() ?? null;
          } catch (err) {
            // @silent-fallback-ok: NULL is the HONEST value here, not a guess —
            // the probe's precondition check turns it into an explicit
            // `caps-store-unreadable` failure rather than a pass (P20). Logged
            // so an unreadable money store is never invisible.
            console.error(`[instar] money-layer caps snapshot unreadable — the readiness probe will report caps-store-unreadable: ${String(err)}`);
            return null;
          }
        },
        // Revalidated against DISK, never a remembered boolean: a successor
        // that reclaimed the lock does not update our in-memory belief.
        lockHeld: () => options.singleInstanceLock?.revalidate() ?? false,
        settlingCount: () => this.meteredSpendLedger?.outstandingReserveCount() ?? 0,
        limits: (options.config as { routingSpend?: { money?: { limits?: Record<string, number> } } }).routingSpend?.money?.limits,
        // gemini-payg §8: late-bound — the go-live is built after the lane, below.
        geminiPayg: () => this.geminiPaygGoLive?.port ?? null,
      });
      if (this.moneyConstructionFailure) {
        enableStore.recordFailure('construction-failed', `money-layer-init:${this.moneyConstructionFailure.slice(0, 200)}`);
      }
      // Boot reconciliation: derive the honest state, probe if the components
      // are up, and audit the transition. Never blocks startup.
      void this.moneyLayerEnableSurface.onBoot().catch((err) => {
        console.error('[instar] money-layer enable surface boot reconciliation failed:', err);
      });
    } catch (err) {
      // @silent-fallback-ok: NOT silent — it logs loudly, and the null is
      // surfaced to the operator as an explicit 503 naming
      // `money-layer-surface-unavailable` rather than a quiet absence. Boot
      // must not die because one surface failed to construct.
      console.error('[instar] money-layer enable surface init FAILED (its routes will 503):', err);
      this.moneyLayerEnableSurface = null;
    }

    // gemini-payg-metered-lane: build the lane on EVERY machine. A non-holder needs it to
    // forward reviews and second opinions whatever its own money state (§6); every read is
    // a late-bound closure, so nothing here captures freeze/serving/designation at boot.
    try {
      const laneSelf = this.meshSelfId ?? (options.config as { machineId?: string }).machineId ?? 'single-machine';
      this.geminiPaygLane = buildGeminiPaygLane({
        stateDir: options.config.stateDir,
        selfMachineId: laneSelf,
        capsStore: () => this.routingSpendCapsStore,
        gate: () => this.meteredSpendGate,
        ledger: () => this.meteredSpendLedger,
        servingReady: () => this.moneyLayerEnableSurface?.servingReady() ?? false,
        peers: () => {
          const lanePool = (options.config as { multiMachine?: { sessionPool?: { enabled?: boolean } } }).multiMachine?.sessionPool?.enabled === true;
          const mgr = options.coordinator?.managers?.identityManager;
          // A pool agent with no readable registry is UNKNOWN (null), which fences — never "single machine".
          if (!mgr) return lanePool ? null : [];
          try {
            return mgr.getActiveMachines().map((m) => m.machineId).filter((id) => id !== laneSelf);
          } catch { return null; } // @silent-fallback-ok — unreadable registry is unknown, which fences
        },
        isLiveSession: (name) => {
          try { return options.sessionManager.listRunningSessions().some((x) => x.tmuxSession === name || x.name === name); } catch { return false; } /* @silent-fallback-ok: an unverifiable session is recorded as self-reported, never trusted */
        },
        reviewRoots: () => [path.dirname(options.config.stateDir)],
        // §5/§9: every lane notice goes to the spend-alert voice through the go-live's
        // notices (late-bound: the go-live is built just below). Logged as well.
        notify: (kind, message, meta) => {
          console.error(`[instar] gemini-payg ${kind}: ${message}`);
          this.geminiPaygGoLive?.laneNotify(kind, message, meta);
        },
        onRefusal: (err) => this.geminiPaygGoLive?.onRefusal(err),
        releaseProof: async (origin, payload) => this.geminiPaygGoLive
          ? this.geminiPaygGoLive.releaseProofForwarded(origin, payload)
          : { status: 503, body: { status: 'unavailable', reason: 'release-recorder-unavailable' } },
        renderSetup: async (requestedBy) => {
          if (!this.geminiPaygGoLive) throw new Error('gemini-payg go-live unavailable');
          return this.geminiPaygGoLive.renderForPeer(requestedBy);
        },
      });
      this.meteredLaneRuntime = this.geminiPaygLane.runtime;
      this.meteredLaneRuntime.resumePendingStops();
      const lanePoolOn = (options.config as { multiMachine?: { sessionPool?: { enabled?: boolean } } }).multiMachine?.sessionPool?.enabled === true;
      if (lanePoolOn) this.meteredLaneRuntime.startEcho();

      // gemini-payg §8: the go-live (setup plan port, pending-intent apply, release gate,
      // reduce-only routes, the lane's notices). Built on every machine; dark until the
      // operator's one PIN commit.
      const lane = this.geminiPaygLane;
      const lanePeers = () => {
        const mgr = options.coordinator?.managers?.identityManager;
        if (!mgr) return [] as string[];
        try { return mgr.getActiveMachines().map((m) => m.machineId).filter((id) => id !== laneSelf); } catch { return [] as string[]; } // @silent-fallback-ok — used only for "is this a multi-machine agent"; unknown peers keep (b)/(e) required below
      };
      this.geminiPaygGoLive = buildGeminiPaygGoLive({
        stateDir: options.config.stateDir,
        selfMachineId: laneSelf,
        selfMachineName: (options.config as { machineNickname?: string }).machineNickname ?? null,
        lane,
        capsStore: () => this.routingSpendCapsStore,
        ledger: () => this.meteredSpendLedger,
        prices: () => this.routingPriceAuthority,
        servingReady: () => this.moneyLayerEnableSurface?.servingReady() ?? false,
        moneyAudit: () => this.moneyLayerAudit,
        failoverThresholdMs: () => ((options.config as { multiMachine?: { failoverTimeoutMinutes?: number } }).multiMachine?.failoverTimeoutMinutes ?? 15) * 60_000,
        // A pool agent counts as multi-machine even when its registry is momentarily empty,
        // so checks (b) and (e) can never be skipped by an unreadable registry.
        multiMachine: () => lanePoolOn || lanePeers().length > 0,
        isLiveSession: (name) => {
          try { return options.sessionManager.listRunningSessions().some((x) => x.tmuxSession === name || x.name === name); } catch { return false; }
        },
        deliverNotice: (n) => this.deliverGeminiPaygNotice(n),
        openCard: (c) => {
          try {
            const rt = options.workBoard?.();
            if (!rt) return false;
            const r = rt.svc.createCard({ kind: 'agent' }, {
              title: c.title,
              need: c.need,
              recommendation: c.recommendation,
              whyYou: c.whyYou,
              doneWhen: c.doneWhen,
              ...(c.link && c.link.startsWith('https://') ? { links: [{ url: c.link, label: 'The prefilled plan on the Spend tab' }] } : {}),
            });
            return r.ok === true;
          } catch (err) { // @silent-fallback-ok: logged; the caller reports the card as not opened
            console.error(`[instar] gemini-payg: the Work Board card could not be opened: ${String(err)}`);
            return false;
          }
        },
        spendTabLink: () => {
          const base = options.tunnel?.url ?? null;
          return base ? `${base.replace(/\/$/, '')}/dashboard?tab=spend` : null;
        },
        verifyLiveTest: options.liveTestRunnerCtx
          ? (ref) => {
              const v = options.liveTestRunnerCtx!.artifactStore.verifyEntry(ref.featureId, ref.runId);
              if (!v.ok) return { ok: false, reason: v.reason };
              const allPass = (v.artifact?.scenarios ?? []).length > 0 && v.artifact!.scenarios.every((sc) => sc.verdict === 'PASS');
              return allPass ? { ok: true } : { ok: false, reason: 'not every scenario passed' };
            }
          : null,
      });
      this.geminiPaygGoLive.setRenderer(() => {
        const surface = this.moneyLayerEnableSurface;
        if (!surface) throw new Error('money-layer enable surface unavailable');
        return surface.renderPlanAsync('gemini-payg-setup');
      });
      // §8 "Apply": the pending intent is applied by the money layer itself, before this
      // server serves. A failed apply freezes the door and notices once — never a crash.
      if (this.routingSpendCapsStore) {
        const applied = this.geminiPaygGoLive.applyPending(this.routingSpendCapsStore);
        if (applied.kind !== 'none') console.log(`[instar] gemini-payg go-live intent: ${applied.kind}${applied.kind === 'failed' ? ` (${applied.reason})` : ''}`);
      }
      this.geminiPaygGoLive.notices.start();
      const goLive = this.geminiPaygGoLive;
      this.geminiPaygTimer = setInterval(timedTick('AgentServer:geminiPaygTimer', () => { void goLive.checkMonth().catch(() => undefined); } /* @silent-fallback-ok: retried every 5 minutes */), 5 * 60_000);
      this.geminiPaygTimer.unref?.();
    } catch (err) {
      // @silent-fallback-ok: NOT silent — logged; the lane's routes are then absent and
      // nothing can spend (the gate still requires the runtime's lease confirmation).
      console.error('[instar] gemini-payg lane init FAILED (lane unavailable):', err);
      this.geminiPaygLane = null;
      this.meteredLaneRuntime = null;
    }

    // Close-the-Loop action reach: the dated overdue checker cannot see pending
    // high/critical actions without dueBy. Construct the complementary bounded
    // resurfacer against the REAL EvolutionManager + Attention queue after the
    // metrics ledger, so even the immediate dry-run pass is observable. The
    // development agent is the soak surface; fleet agents stay dark.
    const undatedCfg = options.config.evolutionActions?.undatedResurfacer;
    if (
      options.evolution &&
      options.telegram &&
      options.config.stateDir &&
      resolveDevAgentGate(undatedCfg?.enabled, options.config)
    ) {
      try {
        this.undatedActionResurfacer = new UndatedActionResurfacer(
          {
            enabled: true,
            dryRun: undatedCfg?.dryRun !== false,
            runIntervalMs: undatedCfg?.runIntervalMs,
            cooldownMs: undatedCfg?.cooldownMs,
            maxHighAgeMs: undatedCfg?.maxHighAgeMs,
            maxRaises: undatedCfg?.maxRaises,
            dispositionThreshold: undatedCfg?.dispositionThreshold,
            maxLedgerBytes: undatedCfg?.maxLedgerBytes,
          },
          {
            stateDir: options.config.stateDir,
            listActions: () => options.evolution!.listActions(),
            emitAttention: (item) => options.telegram!.createAttentionItem(item),
            holdsLease: () => options.coordinator?.enabled ? options.coordinator.holdsLease() : true,
            stateAuthority: () => {
              if (!options.coordinator?.enabled) {
                return {
                  mode: 'single-machine' as const,
                  selfMachineId: options.meshSelfId ?? 'single-machine',
                  ownerMachineId: options.meshSelfId ?? 'single-machine',
                  ownsState: true,
                  agreement: 'single-machine' as const,
                };
              }
              const selfMachineId = options.meshSelfId ?? 'unknown';
              const pool = options.machinePoolRegistry?.getCapacities() ?? [];
              return resolveUndatedActionStateAuthority(
                selfMachineId,
                undatedCfg?.stateOwnerMachineId,
                pool.map((machine) => ({
                  machineId: machine.machineId,
                  online: machine.online,
                  proposedOwnerMachineId: machine.seamlessnessFlags?.undatedActionStateOwnerMachineId,
                })),
              );
            },
            recordMetric: (outcome, verdictId) => this.featureMetricsLedger?.recordEvent('undated-action-resurfacer', outcome, verdictId),
          },
        );
        this.undatedActionResurfacer.start();
      } catch (err) { // @silent-fallback-ok: warning + null make the authenticated status route return an honest unavailable posture.
        console.warn('[instar] undated-action-resurfacer init failed (non-fatal):', err);
        this.undatedActionResurfacer = null;
      }
    }

    // The tracker owns state. This service only observes acknowledged post-commit events.
    const ledgerEnabled = options.config.monitoring?.blockerLifecycleLedger?.enabled ?? true;
    if (options.commitmentTracker && options.config.stateDir && ledgerEnabled) {
      try {
        const ledger = new BlockerLifecycleLedger({
          dbPath: path.join(options.config.stateDir, 'server-data', 'blocker-lifecycle.db'),
        });
        this.blockerLifecycleService = new BlockerLifecycleService(
          options.commitmentTracker,
          ledger,
          options.meshSelfId ?? options.config.projectName,
          undefined,
          options.initiativeTracker,
        );
        options.guardRegistry?.register('monitoring.blockerLifecycleLedger.enabled', () =>
          this.blockerLifecycleService?.guardStatus() as { enabled: boolean });
      } catch (err) {
        console.warn('[instar] blocker-lifecycle-ledger init failed (non-fatal):', err);
        this.blockerLifecycleService = null;
      }
    }

    // A2A delivery tracker (A2A-DURABLE-DELIVERY-SPEC.md) — durable per-peer
    // delivery lifecycle + peer-health. Production (commands/server.ts) injects
    // its instance via options; when not injected (e.g. an AgentServer booted
    // directly, as in e2e) we build it here from stateDir so the peer-health
    // routes are ALIVE on every entry path, not a 503-stub. Own try/catch
    // (cascade-isolation). Recording-only — never gates a send.
    this.relayVerdictCounters = options.relayVerdictCounters ?? null;
    if (!options.a2aDeliveryTracker && options.config.stateDir) {
      try {
        this.a2aDeliveryTracker = A2ADeliveryTracker.open(options.config.projectName, options.config.stateDir);
      } catch (err) {
        // @silent-fallback-ok: cascade-isolation — a tracker init failure must never 503
        // the server (mirrors the FeatureMetricsLedger block above). Logged; routes 503 cleanly.
        console.warn('[instar] a2a-delivery-tracker init failed (non-fatal):', err);
        this.a2aDeliveryTracker = null;
      }
    }
    // A peer's proven notice that it refused one of our messages: recorded for display only.
    if (options.threadlineRelayClient) {
      wireRefusalNotices(options.threadlineRelayClient, options.unifiedTrust?.trustManager, () => options.a2aDeliveryTracker ?? this.a2aDeliveryTracker);
    }
    // Inbound-id ledger: production injects the controller it shares with the
    // relay consumer; an AgentServer booted directly (e2e) builds its own so the
    // HTTP ingress, read route and capability are ALIVE on every entry path.
    if (options.inboundIdLedger) {
      this.inboundIdLedger = options.inboundIdLedger;
    } else if (options.config.stateDir) {
      try {
        const lc = options.liveConfig;
        this.inboundIdLedger = buildInboundIdLedgerController({
          stateDir: options.config.stateDir,
          agentId: options.config.projectName,
          developmentAgent: (options.config as { developmentAgent?: boolean }).developmentAgent,
          readBlock: () => {
            const live = typeof lc?.get === 'function' ? lc.get<Record<string, unknown> | undefined>('threadline', undefined) : undefined;
            const block = (live as { inboundIdLedger?: unknown } | undefined)?.inboundIdLedger
              ?? (options.config as { threadline?: { inboundIdLedger?: unknown } }).threadline?.inboundIdLedger;
            return block as import('../threadline/InboundIdLedger.js').InboundIdLedgerConfigBlock | undefined;
          },
        });
        this.ownsInboundIdLedger = true;
      } catch (err) {
        // @silent-fallback-ok: cascade-isolation — the ledger stays dark (today's behaviour).
        console.warn('[instar] inbound-id ledger init failed (non-fatal):', err);
        this.inboundIdLedger = null;
      }
    }

    // Per-agent ResourceLedger (Phase A: durable rate-limit-event capture). Its
    // OWN try/catch, independent of the other ledgers (cascade-isolation — a
    // chained init failure must not 503 the others). Read-only observability;
    // never gates. The poller subscribes to the global LlmCircuitBreaker's
    // trip/recover observer so breaker trips survive restart. Ships ON
    // (negligible, event-driven cost); opt out with
    // monitoring.resourceLedger.enabled:false. (Phase B = CPU/mem sampling,
    // gated separately below by the developmentAgent standard.)
    const rlCfg = (options.config as {
      monitoring?: {
        resourceLedger?: {
          enabled?: boolean;
          sampleIntervalMs?: number;
          idleSampleIntervalMs?: number;
          retentionDays?: number;
        };
      };
    }).monitoring?.resourceLedger;
    if (options.config.stateDir && rlCfg?.enabled !== false) {
      try {
        const serverDataDir = path.join(options.config.stateDir, 'server-data');
        fs.mkdirSync(serverDataDir, { recursive: true });
        this.resourceLedger = new ResourceLedger({
          dbPath: path.join(serverDataDir, 'resource-ledger.db'),
        });
        this.resourceLedgerPoller = new ResourceLedgerPoller({
          ledger: this.resourceLedger,
          breaker: getLlmCircuitBreaker(),
        });
        this.resourceLedgerPoller.start();

        // Phase B: continuous CPU% + RSS sampling of the agent's own server
        // process and its spawned sessions. Rides the developmentAgent dark-
        // feature gate (standard_development_agent_dark_feature_gate): when the
        // sampling switch is unset it resolves to ON for dev agents (echo) and
        // OFF on the fleet, so this dogfoods on echo before fleet rollout. This
        // is read-only observability — the sampler only reads ps/process.* and
        // writes the ledger; it never gates, throttles, or mutates anything.
        const samplingEnabled = resolveDevAgentGate(rlCfg?.enabled, options.config);
        if (samplingEnabled) {
          const sessionManager = options.sessionManager;
          this.resourceSampler = new ResourceSampler({
            ledger: this.resourceLedger,
            getSessionPids: () => {
              try {
                return sessionManager.getRunningSessionPanePids();
              } catch {
                return [];
              }
            },
            intervalMs: rlCfg?.sampleIntervalMs,
            idleIntervalMs: rlCfg?.idleSampleIntervalMs,
            retentionMs:
              rlCfg?.retentionDays && rlCfg.retentionDays > 0
                ? rlCfg.retentionDays * 24 * 60 * 60 * 1000
                : undefined,
          });
          this.resourceSampler.start();
        }
      } catch (err) {
        console.warn('[instar] resource-ledger init failed (non-fatal):', err);
        try { this.resourceSampler?.stop(); } catch { /* best-effort */ }
        this.resourceLedger = null;
        this.resourceLedgerPoller = null;
        this.resourceSampler = null;
      }
    }

    // Approval-as-Data ledger (docs/specs/AUTONOMOUS-OPERATION-JUDGMENT-AND-APPROVAL-AS-DATA-SPEC.md,
    // Part B / Phase 2). Durable, signed, append-only record of operator approval
    // decisions + per-class agreement ratios. Always constructed when stateDir is
    // available (read-only, low-cost; an empty ledger does nothing). The signer is
    // HMAC over the state secret (authToken) — integrity only; correctness is the
    // operator-authoritative-source rule documented on ApprovalLedger. Own try/catch
    // so it can never cascade into the other ledgers' init.
    try {
      if (options.config.stateDir) {
        const signKey = this.config.authToken || 'approval-ledger-unsigned-dev-key';
        const sign = (canonical: string) => createHmac('sha256', signKey).update(canonical).digest('hex');
        const verifySig = (canonical: string, signature: string) => {
          const expected = sign(canonical);
          try {
            return expected.length === signature.length
              && timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
          } catch { /* @silent-fallback-ok — a malformed signature must verify FALSE (deny-safe), never throw */ return false; }
        };
        this.approvalLedger = new ApprovalLedger({
          filePath: path.join(options.config.stateDir, 'state', 'approval-ledger.jsonl'),
          sign,
          verifySig,
        });
      }
    } catch (err) {
      // @silent-fallback-ok — reported via console.warn; a ledger init failure must never block server boot.
      console.warn('[instar] approval-ledger init failed (non-fatal):', err);
      this.approvalLedger = null;
    }

    // Verified per-topic operator binding (Know Your Principal #898, increment 2).
    // The store's VERIFIED readers are the authoritative answer to "who is this
    // topic's operator?" — only path-evidenced authenticated bindings pass; manual
    // assertions and legacy evidence-less rows fail closed. Own try/catch so it can never cascade into
    // server boot; an empty store is fail-safe (the guard then treats every
    // attribution as unverifiable).
    try {
      if (options.config.stateDir) {
        this.topicOperatorStore = new TopicOperatorStore(path.join(options.config.stateDir, 'state'));
      }
    } catch (err) {
      // @silent-fallback-ok — reported via console.warn; an operator-store init failure must never block server boot.
      console.warn('[instar] topic-operator-store init failed (non-fatal):', err);
      this.topicOperatorStore = null;
    }

    // Guided setup exists while desktop is off: it is how desktop comes on.
    const desktopConfiguredAtBoot = options.config.remoteDesktop?.enabled === true;
    // Every host remains dark without explicit opt-in. WSL delegates to the
    // separately installed interactive Windows companion; it never captures
    // the Linux guest display as a substitute for the Windows desktop. Native
    // Linux captures its own X11 session through LinuxDesktopHost.
    if (options.config.remoteDesktop?.enabled === true
      && (process.platform === 'darwin' || process.platform === 'linux')
      && this.meshSelfId && this.pinAttemptStore) {
      const label = options.listPoolMachines?.().find(peer => peer.machineId === this.meshSelfId)?.nickname;
      if (label) {
        try {
          const machineIdentity = new MachineIdentityManager(options.config.stateDir);
          const identity = machineIdentity.loadIdentity();
          if (identity.machineId !== this.meshSelfId) throw new Error('machine identity mismatch');
          const privateKey = machineIdentity.loadSigningKey();
          const publicKeyPem = machineIdentity.getSigningPublicKeyPem(this.meshSelfId);
          const proof = Buffer.from('instar-desktop-key-check-v1');
          if (!publicKeyPem || !verifyMachinePayload(proof, signMachinePayload(proof, privateKey), publicKeyPem)) {
            throw new Error('machine signing key mismatch');
          }
          const helperRetention = process.platform === 'darwin'
            ? new DesktopHelperRetention({
              packagedBinary: DEFAULT_MAC_DESKTOP_HELPER, packageVersion: getInstarVersion(),
              // Only a real install takes the Mac's one kept copy by default: a
              // source checkout or a test must never replace what is granted.
              enabled: options.config.remoteDesktop?.retainedHelper
                ?? (!process.env.VITEST && DEFAULT_MAC_DESKTOP_HELPER.includes(`${path.sep}node_modules${path.sep}instar${path.sep}`)),
            }) : null;
          this.macDesktopHost = process.platform === 'darwin' ? new MacDesktopHost(undefined, helperRetention) : null;
          const macHost = this.macDesktopHost;
          const lockedSettings = (): DesktopLockedSettings => {
            const stored = (typeof options.liveConfig?.get === 'function'
              ? options.liveConfig.get<DesktopLockedSettings | undefined>('remoteDesktop.lockedScreen', undefined)
              : undefined) ?? options.config.remoteDesktop?.lockedScreen;
            return { enabled: stored?.enabled === true, browserBox: stored?.browserBox === true, chime: stored?.chime !== false };
          };
          this.desktopLockedController = macHost ? new DesktopLockedController({
            host: macHost, agentId: options.config.projectName ?? 'agent', settings: lockedSettings,
            saveSettings: next => {
              options.liveConfig?.set('remoteDesktop.lockedScreen', next);
              if (options.config.remoteDesktop) options.config.remoteDesktop.lockedScreen = next;
            },
            readPolicy: () => new Promise((resolve, reject) => {
              execFile('/usr/sbin/sysadminctl', ['-screenLock', 'status'], { timeout: 3_000 }, (error: Error | null, stdout: string, stderr: string) => {
                if (error) reject(error);
                else resolve(parseScreenLockPolicy(`${stdout}${stderr}`));
              });
            }),
            tunnelFirstTierActive: () => {
              const lifecycle = options.tunnel?.lifecycleState;
              return lifecycle?.lastState === 'active' && String(lifecycle.activeProvider).startsWith('cloudflare');
            },
            tunnelActive: () => {
              const state = options.tunnel?.lifecycleState?.lastState;
              return state === 'active' || state === 'relay-active';
            },
            raiseSecurity: item => this.raiseLockedSecurityItem(item),
          }) : null;
          if (macHost && this.desktopLockedController) macHost.setLockedRoot(this.desktopLockedController.root);
          const host: DesktopHost = macHost
            // Native Linux (not WSL) captures its own X11 or Hyprland session; a
            // server with neither reports an inactive session and admission refuses it.
            ?? (process.platform === 'linux' && !isWslHost()
              ? new LinuxAutoDesktopHost({ display: options.config.remoteDesktop?.linuxDisplay ?? null })
              : null)
            ?? (() => {
                const companion = discoverWindowsDesktopCompanion();
                // PowerShell interop can reach the Windows-local companion even
                // when WSL's TCP path to the host is filtered by Windows.
                return new WindowsDesktopHost(companion.endpoint, companion.secret,
                  windowsDesktopLocalSend(companion.endpoint, companion.localTransportScript), 5_000,
                  { video: resolveWindowsDesktopVideo(options.config) });
              })();
          const desktopAudit = new DesktopAccessAudit(options.config.stateDir);
          this.directDesktopAccess = new DirectDesktopAccess(
          this.meshSelfId, label, host, new FileRemoteStepUpLockouts(options.config.stateDir),
          { publicKey: Buffer.from(identity.signingPublicKey, 'base64'),
            sign: payload => Buffer.from(signMachinePayload(payload, privateKey), 'base64') },
          (topicId, uid) => this.topicOperatorStore?.getOperator(topicId)?.uid === uid,
          (token, browserPublicKey) => this.verifyDesktopOperatorSession(token)
            || this.desktopDelegatedSessions.verify(token, browserPublicKey),
          async (topicId, text) => {
            const uid = this.topicOperatorStore?.getOperator(topicId)?.uid;
            if (!uid || String(this.telegramAdapter!.getOwnerUserId() ?? '') !== uid) {
              throw new Error('verified owner Telegram DM unavailable');
            }
            // sendToTopic persists outbound text in the ordinary message log.
            // The challenge code is therefore sent only through the unlogged
            // owner DM path; the authenticated reply is consumed before logging.
            const sent = await this.telegramAdapter!.sendToOwnerDM(text);
            if (!sent) throw new Error('verified owner Telegram DM unavailable');
          },
          grantId => this.desktopStreamManager?.closeGrant(grantId),
          Date.now,
          desktopAudit,
          'pin',
          (token, machineId) => this.desktopDelegatedSessions.belongsTo(token, machineId),
          this.desktopLockedController,
        );
        void this.desktopLockedController?.sweep(true).catch(() => { console.warn('[instar] locked-screen boot sweep failed'); });
        // The browser box needs the first-tier tunnel; tell open viewers when it changes.
        if (this.desktopLockedController) {
          if (typeof options.tunnel?.on === 'function') {
            const tunnel = options.tunnel;
            const refresh = () => this.directDesktopAccess?.refreshLockedState();
            tunnel.on('lifecycle', refresh);
            this.desktopTunnelListenerOff = () => tunnel.off('lifecycle', refresh);
          }
        }
        this.desktopStreamManager = new DesktopStreamManager(request => this.directDesktopAccess!.admit(request));
        if (helperRetention) {
          const access = this.directDesktopAccess;
          const telegram = options.telegram;
          this.desktopHelperNotice = new DesktopHelperPermissionNotice({
            machineLabel: label, machineId: this.meshSelfId,
            probe: () => access.probe(),
            sourceHash: () => helperRetention.currentSourceHash(),
            recentlyUsed: () => desktopAudit.hasStartWithin(30 * 24 * 60 * 60_000),
            // An agent that cannot post must leave the notice for one that can.
            claim: () => !!telegram && helperRetention.claimNotice(),
            release: () => helperRetention.releaseNotice(),
            raise: item => telegram!.createAttentionItem({
              id: item.id, conditionKey: item.conditionKey, title: item.title, summary: item.body, description: item.body,
              priority: 'HIGH', category: 'desktop', source: 'agent', needsUser: true, sourceContext: 'desktop-helper-permission',
            } as Parameters<NonNullable<typeof telegram>['createAttentionItem']>[0]),
            clear: (conditionKey, resolution) => { telegram?.clearAttentionCondition({ conditionKey }, resolution); },
          });
          if (!process.env.VITEST) this.desktopHelperNotice.start();
        }
        } catch (error) {
          // @silent-fallback-ok — warn and leave desktop admission dark when target identity cannot be proven.
          console.warn('[instar] remote desktop target identity unavailable; access stays dark:', error instanceof Error ? error.message : String(error));
          this.directDesktopAccess = null;
          this.desktopStreamManager = null;
        }
      }
    }

    if (options.config.remoteDesktop?.enabled === true
      && options.config.remoteDesktop.frontMachineId === this.meshSelfId && this.meshSelfId
      && options.coordinator?.enabled && options.resolvePeerUrls) {
      try {
        this.desktopMeshBroker = new DesktopMeshBroker({
          selfMachineId: this.meshSelfId,
          signingKeyPem: options.localSigningKeyPem || options.coordinator.managers.identityManager.loadSigningKey(),
          peerSigningKey: machineId => peerKeyOrEmpty(() => options.coordinator?.managers.identityManager.getSigningPublicKeyPem(machineId)) || null,
          peers: options.resolvePeerUrls,
          recordRopeResult: options.recordRopeResult,
          verifyFrontSession: token => this.verifyDesktopOperatorSession(token),
          onForget: requestId => this.wsManager?.closeDesktopMeshRequest(requestId),
        });
      } catch (error) {
        console.warn('[instar] remote desktop mesh front unavailable:', error instanceof Error ? error.message : String(error));
      }
    }

    // Coordination Mandate enforcement (docs/specs/coordination-mandate.md §4).
    // Deny-by-default: with NO valid mandate issued, the gate denies every
    // autonomous A2A action — the system is inert until the operator authors a
    // mandate through the PIN-gated issuance route. The issuance proof is an HMAC
    // over the server's issuance secret (authToken): the proof stops a forged or
    // edited AUTHORED mandate (T1/T2); local-file tamper by an attacker with disk
    // access is the same trust root as today (T12, out of scope, stated in-spec).
    // Conditions resolve from REAL state; unwired conditions evaluate false
    // (deny-safe) — the future execute-cutover authority wires real resolvers.
    // Own try/catch so a failure here can never cascade into the other inits.
    try {
      if (options.config.stateDir) {
        const issuanceKey = this.config.authToken || 'mandate-issuance-unsigned-dev-key';
        const mSign = (canonical: string) => createHmac('sha256', issuanceKey).update(canonical).digest('hex');
        const mVerify = (canonical: string, proof: string) => {
          const expected = mSign(canonical);
          try {
            return expected.length === proof.length
              && timingSafeEqual(Buffer.from(expected), Buffer.from(proof));
          } catch { /* @silent-fallback-ok — a malformed proof must verify FALSE (deny-safe), never throw */ return false; }
        };
        const store = new MandateStore({
          filePath: path.join(options.config.stateDir, 'state', 'coordination-mandates.json'),
          sign: mSign,
          verifySig: mVerify,
        });
        const audit = new MandateAudit({
          filePath: path.join(options.config.stateDir, 'state', 'mandate-audit.jsonl'),
        });
        const conditions = new ConditionsRegistry();
        // Cutover-READINESS (spec §7 G2.4, scoped by decision 1A: everything UP TO
        // the door — the flip itself stays the operator's manual click). The two
        // objective conditions resolve from REAL durable state (T7): the persisted
        // import IntegrityReport and the durable zero-divergence parity window.
        // An agent can TRIGGER a server-side parity pass; it can never assert one.
        const parityMonitor = new DurableParityMonitor(
          new JsonlPassPersistence(path.join(options.config.stateDir, 'state', 'feedback-parity-passes.jsonl')),
        );
        const migrationCfg = (this.config as { feedbackMigration?: { paritySource?: { baseUrl?: string; secretKey?: string; pageSize?: number; status?: string; pageTimeoutMs?: number; totalTimeoutMs?: number } } }).feedbackMigration;
        const paritySourceCfg = migrationCfg?.paritySource;
        const runParityCheck = paritySourceCfg?.baseUrl
          ? async () => {
            const token = String(new SecretStore({ stateDir: options.config.stateDir }).get(paritySourceCfg.secretKey ?? 'portal.instarReadToken') ?? '');
            if (!token) throw new Error(`parity source token "${paritySourceCfg.secretKey ?? 'portal.instarReadToken'}" not found in the SecretStore`);
            const source = new HttpParitySource({
              baseUrl: paritySourceCfg.baseUrl!,
              token,
              // Parity-pass needs ONLY the clusters (invariant-1 fingerprint) and
              // Portal returns the full cluster set on every page — so stop after
              // page 0 instead of grinding all ~146 feedback pages. Without this
              // the contended server can't finish inside the single-flight
              // max-hold budget and the parity window goes permanently stale (#948).
              clustersOnly: true,
              ...(paritySourceCfg.pageSize ? { pageSize: paritySourceCfg.pageSize } : {}),
              ...(paritySourceCfg.status ? { status: paritySourceCfg.status } : {}),
              ...(paritySourceCfg.pageTimeoutMs ? { pageTimeoutMs: paritySourceCfg.pageTimeoutMs } : {}),
              ...(paritySourceCfg.totalTimeoutMs ? { totalTimeoutMs: paritySourceCfg.totalTimeoutMs } : {}),
            });
            await source.prepare();
            return runDryRunCompare(source);
          }
          : null;
        // Import REHEARSAL (dry-run): live source fetch with raw capture → AS-IS
        // import into an in-memory target → integrity gate over the readback.
        // Zero durable data writes; the envelope lands at the SEPARATE dry-run
        // path below, never the canonical integrity report (readiness honesty).
        const runImportDryRunCheck = paritySourceCfg?.baseUrl
          ? async () => {
            const token = String(new SecretStore({ stateDir: options.config.stateDir }).get(paritySourceCfg.secretKey ?? 'portal.instarReadToken') ?? '');
            if (!token) throw new Error(`parity source token "${paritySourceCfg.secretKey ?? 'portal.instarReadToken'}" not found in the SecretStore`);
            const source = new HttpParitySource({
              baseUrl: paritySourceCfg.baseUrl!,
              token,
              captureRaw: true,
              ...(paritySourceCfg.pageSize ? { pageSize: paritySourceCfg.pageSize } : {}),
              ...(paritySourceCfg.status ? { status: paritySourceCfg.status } : {}),
              ...(paritySourceCfg.pageTimeoutMs ? { pageTimeoutMs: paritySourceCfg.pageTimeoutMs } : {}),
              ...(paritySourceCfg.totalTimeoutMs ? { totalTimeoutMs: paritySourceCfg.totalTimeoutMs } : {}),
            });
            await source.prepare();
            return runImport(
              { clusters: source.readRawClusters(), feedback: source.readRawFeedback() },
              new InMemoryImportTarget(),
            );
          }
          : null;
        // REAL pre-click integrity pass: spawn the import-integrity runner as a CHILD
        // process so the full-corpus captureRaw fetch + AS-IS import into a persisted
        // shadow runs OFF the server event loop. The in-process import-dryrun closure
        // above CANNOT settle the 145K-row fetch inside the single-flight budget (#948);
        // a child process has no event-loop contention (measured ~2.7min). The child
        // prints the verdict JSON to stdout; we parse it into an ImportRunResult for
        // CutoverReadiness.runIntegrityPass() to record to the canonical integrity path.
        const runIntegrityImport = paritySourceCfg?.baseUrl
          ? async (): Promise<ImportRunResult> => {
            const token = String(new SecretStore({ stateDir: options.config.stateDir }).get(paritySourceCfg.secretKey ?? 'portal.instarReadToken') ?? '');
            if (!token) throw new Error(`parity source token "${paritySourceCfg.secretKey ?? 'portal.instarReadToken'}" not found in the SecretStore`);
            const runnerPath = fileURLToPath(new URL('../feedback-factory/migration/integrityPassRunner.js', import.meta.url));
            const shadowDir = path.join(options.config.stateDir, 'state', 'cutover-integrity-shadow');
            const { execFile } = await import('node:child_process');
            const { promisify } = await import('node:util');
            const execFileAsync = promisify(execFile);
            let stdout: string;
            try {
              ({ stdout } = await execFileAsync(
                process.execPath,
                ['--max-old-space-size=4096', runnerPath],
                {
                  env: { ...process.env, TOKEN: token, BASE_URL: paritySourceCfg.baseUrl!, SHADOW_DIR: shadowDir },
                  maxBuffer: 16 * 1024 * 1024,
                  timeout: 11 * 60 * 1000, // child wall-clock cap, under CutoverReadiness's 12min max-hold
                },
              ));
            } catch (err) {
              // Exit code 1 = ran-but-failed/aborted — the runner STILL printed a valid
              // verdict on stdout (a failing integrity report we must record to flip the
              // door closed). Only a no-verdict crash (exit 2 / killed) is a real error.
              const e = err as { stdout?: string; stderr?: string; code?: number; message?: string };
              if (e && typeof e.stdout === 'string' && e.stdout.trim()) {
                stdout = e.stdout;
              } else {
                throw new Error(`integrity-pass runner failed (code ${e?.code ?? '?'}): ${e?.stderr || e?.message || String(err)}`);
              }
            }
            const lastLine = stdout.trim().split('\n').filter(Boolean).pop() ?? '';
            let verdict: { passed: boolean; imported: ImportRunResult['imported']; abortedPreImport: ImportRunResult['abortedPreImport']; report: ImportRunResult['report'] };
            try {
              verdict = JSON.parse(lastLine);
            } catch {
              throw new Error(`integrity-pass runner produced no parseable verdict (stdout tail: ${lastLine.slice(0, 200)})`);
            }
            return { passed: verdict.passed, imported: verdict.imported, abortedPreImport: verdict.abortedPreImport, report: verdict.report };
          }
          : null;
        const readiness = new CutoverReadiness({
          parityMonitor,
          integrityReportPath: path.join(options.config.stateDir, 'state', 'feedback-integrity-report.json'),
          runParityCheck,
          importDryRunReportPath: path.join(options.config.stateDir, 'state', 'feedback-import-dryrun.json'),
          runImportDryRun: runImportDryRunCheck,
          runIntegrityImport,
        });
        // The REAL resolvers (replacing the former deny-safe stubs): both read
        // durable server-side state; both stay false until that state genuinely
        // clears. The first mandate has no conditioned authority, so behavior is
        // unchanged until an execute-cutover authority is ever issued.
        conditions.register('integrity-gate-pass', () => readiness.integrityStatus().passed);
        conditions.register('parity-zero-divergence', () => {
          const p = readiness.parityStatus();
          return p.cleared && !p.stale;
        });
        this.cutoverReadiness = readiness;
        const gate = new MandateGate({ store, conditions, audit });
        // ReviewExchange (spec §7 G2.3): mutual code-review sign-offs, every
        // signature evaluated through the SAME gate (same audit chain).
        const reviews = new ReviewExchangeEngine({
          filePath: path.join(options.config.stateDir, 'state', 'review-exchanges.json'),
          gate,
        });
        this.coordination = { store, gate, audit, conditions, reviews };

        // WS5.2 R4a — ONE-DASHBOARD cross-machine mandate delivery: the durable store of mandates
        // delivered+verified to THIS machine from the operator machine. Built on the SAME stateDir
        // as the mandate store; it retains the full R4a-signed PortableMandate so the enroll-start
        // route re-verifies at point-of-use. No new authority path — a delivered mandate is trusted
        // ONLY via the R4a asymmetric signature (verified by the mesh handler), never local authorship.
        try {
          this.deliveredMandateStore = new DeliveredMandateStore({
            filePath: path.join(options.config.stateDir, 'state', 'delivered-mandates.json'),
          });
        } catch (dmErr) {
          // @silent-fallback-ok — null leaves the delivered-mandate path inert (enroll-start falls
          // back to deny-by-default), never blocks boot.
          console.warn('[instar] delivered-mandate store init failed (non-fatal):', dmErr);
          this.deliveredMandateStore = null;
        }

        // Operator Authorization Request — agent proposes → operator approves one-tap.
        // Built on the SAME stateDir; the approve route issues grants via `store` above
        // (the existing signed MandateStore), so no new authority path is introduced.
        // `enabled` is dev-gated (enabled-on-dev / dark-on-fleet); routes 503 when off.
        try {
          const arUsers = new UserManager(options.config.stateDir, options.config.users);
          const arStore = new AuthorizationRequestStore({
            filePath: path.join(options.config.stateDir, 'state', 'authorization-requests.json'),
            pendingCapPerAgent: options.config.monitoring?.authorizationRequests?.pendingCapPerAgent,
          });
          const arMachineId = os.hostname();
          this.authorizationRequests = {
            store: arStore,
            enabled: resolveDevAgentGate(options.config.monitoring?.authorizationRequests?.enabled, options.config),
            machineId: arMachineId,
            ownerDisplay: 'operator',
            carrierSelfFp: arMachineId,
            resolvePrincipal: (slackUserId: string) => {
              const u = arUsers.resolveFromSlackUserId(slackUserId);
              return u ? { name: u.name || slackUserId, registered: true } : null;
            },
          };
        } catch (arErr) {
          // @silent-fallback-ok — non-fatal; null leaves the routes 503 (feature-off), never blocks boot.
          console.warn('[instar] authorization-request init failed (non-fatal):', arErr);
          this.authorizationRequests = null;
        }
      }
    } catch (err) {
      // @silent-fallback-ok — reported via console.warn; init failure leaves the engine null → routes 503 (deny-safe), never blocks boot.
      console.warn('[instar] coordination-mandate init failed (non-fatal):', err);
      this.coordination = null;
    }

    // Feedback-inbox drainer (feedback-factory-migration Q2b, Option-B receiving
    // end): the cloud Blob inbox → durable canonical JsonlFeedbackStore mover.
    // Ships DARK — constructed only when feedbackFactory.receiverPersistence is
    // explicitly enabled AND a Blob token resolves (env var first, else the
    // agent's encrypted vault — the tmux-spawned server never sees lifeline env);
    // otherwise the /feedback-inbox/status route 503s. Own try/catch: an init failure here can
    // never block boot (deny-safe null → 503).
    try {
      const rp = options.config.feedbackFactory?.receiverPersistence;
      // Single owner: the vault (and often config) syncs to every machine of the
      // agent, and the drainer deletes each blob after its LOCAL commit — two
      // drainers would scatter reports across machines. Same owner resolution as
      // the operated drain below; absence in a mesh is not permission to self-elect.
      const inboxSelfMachineId = options.meshSelfId ?? options.config.projectName;
      const inboxOwner = resolveFeedbackDrainOwnerMachineId(
        options.config.feedbackFactory?.operatedHostMachineId, inboxSelfMachineId, options.coordinator?.enabled === true);
      if (rp?.enabled === true && options.config.stateDir && inboxOwner !== inboxSelfMachineId) {
        console.warn(`[feedback-inbox] receiverPersistence enabled but ${inboxOwner === null ? 'the drain owner is unresolved' : 'this machine is not the operated host'} — drainer stays dark`);
      } else if (rp?.enabled === true && options.config.stateDir) {
        const tokenEnv = rp.blobTokenEnv ?? DEFAULT_INBOX_BLOB_TOKEN_ENV;
        const vaultKey = rp.blobTokenVaultKey ?? DEFAULT_INBOX_BLOB_TOKEN_VAULT_KEY;
        const { token, source, vaultError } = resolveInboxBlobToken({
          env: process.env,
          envName: tokenEnv,
          stateDir: options.config.stateDir,
          vaultKey,
          forceFileKey: options.config.secrets?.forceFileKey,
        });
        if (!token) {
          console.warn(
            `[feedback-inbox] receiverPersistence enabled but no Blob token (env ${tokenEnv} unset; ` +
            `vault key ${vaultKey} ${vaultError ? 'unreadable' : 'absent'}) — drainer stays dark`,
          );
          // This machine IS the owner and receiving is switched on, so a dark
          // drainer is a real outage, not a posture — say so beyond one log line.
          DegradationReporter.getInstance().report({
            feature: 'FeedbackInbox.blobToken',
            primary: 'Drain the cloud feedback inbox into the canonical store on the operated host',
            fallback: 'Drainer stays dark; fleet reports wait in the cloud inbox',
            reason: vaultError ? `vault key ${vaultKey} unreadable and env ${tokenEnv} unset` : `no Blob token: env ${tokenEnv} unset and vault key ${vaultKey} absent`,
            impact: 'No fleet feedback reaches this machine until the token is stored and the server restarts.',
          });
        } else {
          console.log(`[feedback-inbox] Blob token source: ${source}`);
          const dataDir = rp.dataDir ?? path.join(options.config.stateDir, 'state', 'feedback-factory', 'store');
          const store = new JsonlFeedbackStore(dataDir);
          const client = new BlobInboxClient({ token, apiBase: rp.blobApiBase });
          this.inboxDrainer = new InboxDrainer({
            client,
            store,
            pollIntervalMs: rp.pollIntervalMs,
            log: (msg) => console.log(msg),
          });
          this.inboxDrainer.start();
          console.log(`[feedback-inbox] drainer started (store: ${dataDir})`);
        }
      }
    } catch (err) {
      // @silent-fallback-ok — reported via console.warn; init failure leaves the drainer null → route 503s (deny-safe), never blocks boot.
      console.warn('[feedback-inbox] drainer init failed (non-fatal):', err);
      this.inboxDrainer = null;
    }

    // Feedback-factory PROCESSING trigger (feedback-factory-migration §191: "the
    // processor job is actually constructed and scheduled, not dead code"). Wires
    // the already-parity'd processUnprocessed pass into a real triggerable
    // capability: GET /feedback-factory/stats + POST /feedback-factory/process,
    // driven on a cadence by the feedback-factory-process built-in job. DEV-GATED:
    // `enabled` is OMITTED in ConfigDefaults so resolveDevAgentGate decides — LIVE
    // on a development agent, DARK on the fleet (both routes 503 + the job exits
    // silently when null). Resolves the SAME canonical store dir the InboxDrainer
    // fills. Own try/catch so an init failure can never block boot (deny-safe
    // null → 503).
    try {
      if (resolveDevAgentGate(options.config.feedbackFactory?.processing?.enabled, options.config)) {
        const dataDir = resolveCanonicalStoreDir(options.config);
        if (!dataDir) {
          console.warn('[feedback-factory] processing gate live but no stateDir/dataDir — trigger stays dark');
        } else {
          this.feedbackProcessing = new FeedbackProcessingService({ dataDir });
          console.log(`[feedback-factory] processing trigger live (store: ${dataDir})`);
        }
      }
    } catch (err) {
      // @silent-fallback-ok — reported via console.warn; init failure leaves the service null → routes 503 (deny-safe), never blocks boot.
      console.warn('[feedback-factory] processing trigger init failed (non-fatal):', err);
      this.feedbackProcessing = null;
    }

    // Feedback Factory operated drain. The clustering service is the ingress
    // projection; this layer adds registered agent readiness, durable outbox,
    // and exact-key Initiative handoff. Dev-live/fleet-dark, consumer dry-run
    // until a durable PIN-approved promotion record exists.
    try {
      const drainEnabled = resolveDevAgentGate(options.config.feedbackFactory?.drain?.enabled, options.config);
      const consumerEnabled = resolveDevAgentGate(options.config.feedbackFactory?.consumer?.enabled, options.config);
      const dataDir = resolveCanonicalStoreDir(options.config);
      let sourceCheckout = false;
      try {
        const pkg = JSON.parse(fs.readFileSync(path.join(options.config.projectDir, 'package.json'), 'utf8')) as { name?: string };
        sourceCheckout = pkg.name === 'instar' && fs.existsSync(path.join(options.config.projectDir, '.git'));
      } catch { /* @silent-fallback-ok: package discovery is posture-only; an unreadable/non-source install must remain fleet-dark */ }
      this.feedbackDrainPosture = resolveFeedbackDrainPosture({ drainEnabled, developmentAgent: options.config.developmentAgent === true,
        sourceCheckout, hasCanonicalDataDir: Boolean(dataDir), dependenciesReady: Boolean(this.feedbackProcessing && options.initiativeTracker), initialized: false,
        processingDeliberatelyOff: options.config.feedbackFactory?.processing?.enabled === false });
      if (drainEnabled && dataDir && this.feedbackProcessing && options.initiativeTracker) {
        const dbPath = options.config.feedbackFactory?.drain?.dbPath ?? path.join(dataDir, 'feedback-drain.db');
        const tokenKey = createHash('sha256').update(options.config.authToken ?? `feedback-drain:${options.config.projectName}`).digest();
        const store = new FeedbackDrainStore({ dbPath, tokenHmacKey: tokenKey });
        if (!store.integrityCheck()) throw new Error('feedback drain critical integrity_check corruption');
        const promotion = new FeedbackConsumerPromotionStore(path.join(path.dirname(dbPath), 'consumer-live.json'));
        const agentId = options.config.projectName;
        const selfMachineId = options.meshSelfId ?? agentId;
        const multiMachineMode = options.coordinator?.enabled === true;
        // In a real mesh, absence is not permission to self-elect. Single-machine
        // installs retain the local fallback because there is no competing owner.
        const ownerHost = resolveFeedbackDrainOwnerMachineId(options.config.feedbackFactory?.operatedHostMachineId, selfMachineId, multiMachineMode);
        const serviceOwnerHost = ownerHost ?? `unconfigured:${selfMachineId}`;
        // Single-machine owner epoch resumes from the store (a restore bump or a past coordinator
        // lease epoch), so a restart never presents an epoch older than the recorded one.
        let localOwnerEpoch = store.ownerAuthorityEpoch() ?? 1;
        let restorePending = store.restorePending();
        const holdsCanonicalLease = () => ownerHost !== null && selfMachineId === ownerHost && (options.coordinator?.enabled ? options.coordinator.holdsLease() : true);
        const isCanonicalOwner = () => !restorePending && holdsCanonicalLease();
        this.feedbackOwnerServing = isCanonicalOwner;
        // Queue pace measures the feedback queues only on their configured operated host.
        if (ownerHost !== null && selfMachineId === ownerHost) this.feedbackDrainDb = () => store.sharedDatabase();
        const arbiter = options.intelligence ? new FeedbackReadinessArbiter(options.intelligence) : null;
        // Readiness reuses the triage account selector (same pool, same live quota reader), read
        // live per call: a pin or triage.accountSelectionMode set later takes effect without a restart.
        const readinessUsageReader = options.codexLiveUsageReader !== undefined ? options.codexLiveUsageReader : buildCodexLiveUsageReader(options.config.subscriptionPool);
        const readinessAccount = buildReadinessAccountAdmission({
          config: () => resolveReadinessAccountConfig(options.config.feedbackFactory),
          selector: options.subscriptionPool && readinessUsageReader
            ? new FeedbackTriageAccountSelector(options.subscriptionPool, (opts) => readinessUsageReader(opts), Date.now,
              createPlacementExclusionGate(options.config.stateDir, { accounts: () => options.subscriptionPool!.list() }))
            : null,
          pool: options.subscriptionPool ?? null,
        });
        let service!: FeedbackDrainService;
        service = new FeedbackDrainService({
          store,
          processing: this.feedbackProcessing,
          agreedTexts: () => readAgreedTexts(options.config.stateDir),
          consumer: new FeedbackInitiativeConsumer(options.initiativeTracker),
          arbiter,
          authorityId: 'feedback-readiness-default',
          ownerHost: serviceOwnerHost,
          ownerEpoch: () => options.coordinator?.enabled ? options.coordinator.getLeaseEpoch() : localOwnerEpoch,
          isCanonicalOwner,
          isConsumerLive: () => consumerEnabled && options.config.feedbackFactory?.consumer?.dryRun === false && promotion.isLive(),
          consumerBatchBound: () => promotion.read()?.approvedBatchBound ?? 0,
          consumerApprovedWorkIds: () => promotion.approvedWorkIds(),
          maxReadyScansPerTick: options.config.feedbackFactory?.drain?.maxReadyScansPerTick,
          maxClaimsPerTick: options.config.feedbackFactory?.consumer?.maxClaimsPerTick,
          maxWallClockMs: options.config.feedbackFactory?.drain?.maxWallClockMs,
          readinessChunkSize: options.config.feedbackFactory?.drain?.readinessChunkSize,
          readinessAccount,
          raiseAttention: async (item) => {
            const enqueue = this.telegramAdapter?.createAttentionItem;
            if (!enqueue) throw new Error('durable attention enqueue unavailable');
            await enqueue.call(this.telegramAdapter, item);
          },
        });
        const tickProxy = new FeedbackDrainTickProxy({
          selfMachineId,
          ownerMachineId: () => ownerHost,
          isCanonicalOwner,
          service,
          store,
          signingKey: tokenKey,
          signEnvelope: multiMachineMode ? (data) => signMachinePayload(data, options.localSigningKeyPem || options.coordinator!.managers.identityManager.loadSigningKey()) : undefined,
          verifyEnvelope: multiMachineMode ? (sender, data, signature) => {
            const publicKey = options.coordinator!.managers.identityManager.getSigningPublicKeyPem(sender);
            return Boolean(publicKey && verifyMachinePayload(data, signature, publicKey));
          } : undefined,
          transport: options.resolvePeerUrls ? async (targetMachineId, envelope) => {
            const peer = options.resolvePeerUrls!().find((candidate) => candidate.machineId === targetMachineId);
            if (!peer) throw new Error('feedback-drain-owner-url-unavailable');
            const response = await fetch(`${peer.url}/feedback-factory/drain/tick`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${options.config.authToken ?? ''}`,
                'Content-Type': 'application/json',
                'X-Instar-Request': '1',
                'X-Instar-AgentId': selfMachineId,
              },
              body: JSON.stringify({ proxyEnvelope: envelope }),
              signal: AbortSignal.timeout(5_000),
            });
            const body = await response.json() as DrainTickGatewayResult['body'];
            return { status: response.status as DrainTickGatewayResult['status'], body };
          } : undefined,
        });
        const backupCadence = new FeedbackDrainBackupCadence(new BackupManager(options.config.stateDir, options.config.backup));
        const checkpointBackup = (trigger: 'promotion' | 'failover') => {
          if (!isCanonicalOwner()) throw new Error('feedback drain backup requires the canonical owner');
          store.checkpointForBackup(options.coordinator?.enabled ? options.coordinator.getLeaseEpoch() : localOwnerEpoch);
          if (trigger === 'promotion') backupCadence.afterPromotion(); else backupCadence.afterFailover();
        };
        const finalizeFailoverRestore = (input: { restoredOwnerAuthorityEpoch: number; operatorDecisionRef: string; snapshotId: string; manifestChecksum: string;
          oldOwnerQuiesced?: boolean; splitBrainRecoveryPacket?: { incidentId: string; oldOwnerStatus: 'unreachable-or-fenced'; operatorDecisionRef: string } }) => {
          if (!restorePending) throw new Error('feedback drain has no pending restored checkpoint');
          if (!holdsCanonicalLease()) throw new Error('feedback drain failover finalization requires the canonical owner');
          if (!/^[-A-Za-z0-9._:]{8,200}$/.test(input.operatorDecisionRef)) throw new Error('bounded operator decision reference required');
          const nextEpoch = input.restoredOwnerAuthorityEpoch + 1;
          if (options.coordinator?.enabled && options.coordinator.getLeaseEpoch() !== nextEpoch) {
            throw new Error('live coordinator epoch must equal the restored epoch successor');
          }
          const finalized = store.finalizeRestore(input);
          if (!options.coordinator?.enabled) localOwnerEpoch = finalized.ownerAuthorityEpoch;
          const reconciliation = store.reconcileInitiativeLinks({
            lookupByFeedbackWorkKey: (feedbackWorkKey) => (options.initiativeTracker?.list({ kind: 'task' }) ?? [])
              .filter((initiative) => initiative.feedbackWorkKey === feedbackWorkKey)
              .map((initiative) => ({ feedbackWorkKey, artifactId: initiative.id, artifactKind: 'initiative', readable: Boolean(options.initiativeTracker?.get(initiative.id)) })),
          });
          store.checkpointForBackup(finalized.ownerAuthorityEpoch);
          backupCadence.afterFailover();
          restorePending = false;
          return { ...finalized, reconciliation };
        };
        // The exact batch the operator approves on consumer promotion (proposal-set bound):
        // re-derived on every read and again immediately before the promote write.
        const promotionProposal = (): PromotionProposal => {
          const claimsPerRun = effectiveClaimsPerRun(options.config.feedbackFactory?.consumer?.maxClaimsPerTick);
          const currentRecord = promotion.read();
          return deriveConsumerPromotionProposal({
            available: true,
            restorePending,
            isCanonicalOwner: holdsCanonicalLease(),
            consumerEnabled,
            configuredDryRun: options.config.feedbackFactory?.consumer?.dryRun,
            promotionRecord: currentRecord ? { approvedBatchBound: currentRecord.approvedBatchBound, revokedAt: currentRecord.revokedAt, proposalBound: FeedbackConsumerPromotionStore.isProposalBound(currentRecord) } : null,
            priorRecordMarker: promotionRecordMarker(currentRecord),
            claimsPerRun,
            claimable: store.claimableWork(claimsPerRun),
          });
        };
        this.feedbackDrain = { service, store, promotion, promotionProposal, tickProxy, checkpointBackup, finalizeFailoverRestore, isRestorePending: () => restorePending,
          // The exact owner binding canAgentMutateReadiness compares, for the operator's authority proposal.
          authorityBinding: () => ({ ownerMachineId: ownerHost, ownerEpoch: options.coordinator?.enabled ? options.coordinator.getLeaseEpoch() : localOwnerEpoch }) };
        // Feedback triage (docs/specs/feedback-triage-and-execution.md, Phase 1). Same owner
        // fence, same drain database; dev-gated (live on a development agent, dark on the fleet).
        if (resolveDevAgentGate(options.config.feedbackFactory?.triage?.enabled, options.config)) {
          try {
            this.feedbackTriage = buildFeedbackTriage({
              config: options.config,
              drainStore: store,
              processing: this.feedbackProcessing,
              initiativeTracker: options.initiativeTracker,
              intelligence: options.intelligence ?? null,
              dataDir,
              tokenKey,
              ownerHost: serviceOwnerHost,
              ownerMachineId: () => ownerHost,
              ownerEpoch: () => options.coordinator?.enabled ? options.coordinator.getLeaseEpoch() : localOwnerEpoch,
              isCanonicalOwner,
              resolvePeerUrls: options.resolvePeerUrls,
              codexLiveUsageReader: options.codexLiveUsageReader !== undefined ? options.codexLiveUsageReader : buildCodexLiveUsageReader(options.config.subscriptionPool),
              subscriptionPool: options.subscriptionPool ?? null,
              telegram: options.telegram ?? null,
              raiseAttention: async (item) => {
                const enqueue = this.telegramAdapter?.createAttentionItem;
                if (!enqueue) throw new Error('durable attention enqueue unavailable');
                return enqueue.call(this.telegramAdapter, item);
              },
              tunnelUrl: () => options.tunnel?.url ?? null,
              tunnelConfigured: () => !!options.tunnel,
              paceTicks: this.queuePaceTickLog(options.config),
              overrides: options.feedbackTriageDeps,
            });
            console.log('[feedback-factory] triage live (awaiting operator approval until the triage authority is registered)');
          } catch (error) { /* @silent-fallback-ok: logged; triage stays null so its routes answer 503 and the drain is unaffected */
            console.warn('[feedback-factory] triage init failed (non-fatal):', error);
            this.feedbackTriage = null;
          }
          // Feedback executor (§4): built beside triage so the `enabled: false` stop path can still
          // disarm armed PRs; `feedbackFactory.execute.enabled` is read live through the dev gate.
          if (this.feedbackTriage) {
            try {
              const triageCtx = this.feedbackTriage;
              this.feedbackExecute = buildFeedbackExecutor({
                config: options.config,
                drainStore: store,
                triage: triageCtx,
                processing: this.feedbackProcessing,
                initiativeTracker: options.initiativeTracker,
                sessionManager: options.sessionManager ?? null,
                selfMachineId,
                ownerMachineId: () => ownerHost,
                ownerEpoch: () => options.coordinator?.enabled ? options.coordinator.getLeaseEpoch() : localOwnerEpoch,
                isCanonicalOwner,
                enabled: () => resolveDevAgentGate(options.config.feedbackFactory?.execute?.enabled, options.config),
                quotaShedding: () => {
                  try { return options.quotaTracker ? !options.quotaTracker.shouldSpawnSession('low').allowed : false; } catch { return true; } // @silent-fallback-ok: an unreadable quota brake refuses admission (safe side)
                },
                updatePending: () => {
                  try { return executorUpdatePending(options.autoUpdater?.getStatus()); } catch { return true; } // @silent-fallback-ok: an unreadable updater refuses admission (safe side)
                },
                // The attempt hold yields to a restart Local Verify's queued work is waiting for.
                localVerifyNeedsRestart: () => options.localVerify?.restartNeededForQueuedWork() === true,
                raiseAttention: async (item) => {
                  const enqueue = this.telegramAdapter?.createAttentionItem;
                  if (!enqueue) throw new Error('durable attention enqueue unavailable');
                  await enqueue.call(this.telegramAdapter, item);
                },
                tunnelUrl: () => options.tunnel?.url ?? null,
                tunnelConfigured: () => !!options.tunnel,
                paceTicks: this.queuePaceTickLog(options.config),
                overrides: options.feedbackExecuteDeps,
              });
              const executor = this.feedbackExecute.service;
              options.autoUpdater?.setRestartHold('feedback-executor', () => executor.restartHolds());
              triageCtx.service.attachExecutor({
                status: () => executor.status(),
                executionStateFor: (id) => executor.executionStateFor(id),
                actionItems: () => executor.actionItems(),
                holdsItem: (id) => executor.holdsItem(id),
              });
              console.log('[feedback-factory] executor built (dev-gated; dry-run until feedbackFactory.execute.dryRun is false)');
            } catch (error) { /* @silent-fallback-ok: logged; the executor stays null so its routes answer 503 and triage is unaffected */
              console.warn('[feedback-factory] executor init failed (non-fatal):', error);
              this.feedbackExecute = null;
            }
          }
        }
        // The executor's stop path must not depend on triage being on: when the executor is not
        // built (triage dark, or either failed to start), open executor PRs still get GitHub
        // auto-merge turned off — once shortly after boot, then hourly — on the canonical owner.
        if (!this.feedbackExecute) {
          const sourceRepoPath = resolveExecuteConfig(options.config.feedbackFactory?.execute as Record<string, unknown> | undefined, options.config.projectDir, isInstarSourceCheckout).sourceRepoPath;
          const sweep = () => {
            if (!isCanonicalOwner()) return;
            void disarmExecutorPrsWithoutExecutor({
              drainStore: store, sourceRepoPath, stateDir: options.config.stateDir,
              raiseAttention: async (item) => {
                const enqueue = this.telegramAdapter?.createAttentionItem;
                if (!enqueue) throw new Error('durable attention enqueue unavailable');
                await enqueue.call(this.telegramAdapter, item);
              },
            }).then((r) => { if (r.checked > 0) console.log(`[feedback-factory] executor not built: disarm sweep checked=${r.checked} disarmed=${r.disarmed} failed=${r.failed}`); })
              .catch((error) => console.warn('[feedback-factory] executor disarm sweep failed (retried hourly):', error instanceof Error ? error.message : error)); // @silent-fallback-ok: logged; retried hourly, and a PR it cannot disarm raises its own HIGH Attention line
          };
          setTimeout(timedTick('AgentServer:feedbackExecuteDisarm(first)', sweep), 60_000).unref?.();
          this.feedbackExecuteDisarmTimer = setInterval(timedTick('AgentServer:feedbackExecuteDisarmTimer', sweep), 60 * 60_000);
          this.feedbackExecuteDisarmTimer.unref?.();
        }
        if (options.config.stateDir && sourceCheckout) {
          const selfHealBootId = randomUUID();
          void runFeedbackFactoryDefaultsSelfHeal({
            stateDir: options.config.stateDir,
            developmentAgent: options.config.developmentAgent === true,
            bootId: selfHealBootId,
            currentFence: () => isCanonicalOwner() ? `${selfMachineId}:${options.coordinator?.enabled ? options.coordinator.getLeaseEpoch() : localOwnerEpoch}` : null,
            notify: async (notice) => {
              const enqueue = this.telegramAdapter?.createAttentionItem;
              if (!enqueue) throw new Error('durable attention enqueue unavailable');
              await enqueue.call(this.telegramAdapter, {
                id: notice.id,
                title: 'Feedback defaults self-heal needs attention',
                description: `The bounded feedback-defaults repair reported ${notice.reason}.`,
                summary: `Feedback-defaults self-heal: ${notice.reason}`,
                priority: notice.priority,
                category: 'monitoring',
                sourceContext: 'self-heal-gate:feedback-defaults',
              });
            },
            audit: (event) => console.log(`[self-heal-gate] feedback-defaults ${event.event}${event.reason ? ` (${event.reason})` : ''}`),
          }).then(result => {
            this.feedbackDefaultsSelfHealEvidence.samples++;
            if (result.outcome === 'healed' || result.outcome === 'healthy') this.feedbackDefaultsSelfHealEvidence.successful++;
          }).catch((error) => {
            this.feedbackDefaultsSelfHealEvidence.samples++;
            console.warn('[self-heal-gate] feedback-defaults attempt failed safely:', error instanceof Error ? error.message : 'unknown');
          });
        }
        if (options.config.developmentAgent === true && sourceCheckout) {
          const backupTick = () => {
            if (!isCanonicalOwner()) return;
            // The bulk copy runs in a worker thread: on a disk busy with a test run the
            // synchronous copy held the event loop for over a minute and the supervisor
            // killed the server (2026-11-13). The checkpoint and the staging of the
            // database files stay here, back to back, on this thread.
            const tick = backupCadence.maybeHourlyOffThread(
              (trigger) => createBackupSnapshotInWorker({ stateDir: options.config.stateDir, config: options.config.backup, trigger }),
              () => store.checkpointForBackup(options.coordinator?.enabled ? options.coordinator.getLeaseEpoch() : localOwnerEpoch),
            );
            if (tick.started) {
              tick.done.catch((error) => { /* @silent-fallback-ok: loud checkpoint warning; the next bounded cadence retries */ console.warn('[feedback-factory] hourly checkpoint failed:', error); });
            } else if (tick.reason === 'in-flight' && tick.runningMs >= 30 * 60 * 1000) {
              console.warn(`[feedback-factory] hourly checkpoint has been copying for ${Math.round(tick.runningMs / 60000)} minutes; no new one starts until it ends`);
            }
          };
          setImmediate(() => { try { backupTick(); } catch (error) { /* @silent-fallback-ok: loud checkpoint warning; the next bounded cadence retries */ console.warn('[feedback-factory] hourly checkpoint failed:', error); } });
          this.feedbackDrainBackupTimer = setInterval(timedTick('AgentServer:feedbackDrainBackupTimer', () => {
            try { backupTick(); } catch (error) { /* @silent-fallback-ok: loud checkpoint warning; the next bounded cadence retries */ console.warn('[feedback-factory] hourly checkpoint failed:', error); }
          }), 15 * 60 * 1000);
          this.feedbackDrainBackupTimer.unref?.();
        }
        this.feedbackDrainPosture = resolveFeedbackDrainPosture({ drainEnabled: true, developmentAgent: options.config.developmentAgent === true,
          sourceCheckout, hasCanonicalDataDir: true, dependenciesReady: true, initialized: true, ownerConfigured: ownerHost !== null });
        console.log(`[feedback-factory] operated drain live (consumer: ${service.stats().consumerLive ? 'live' : 'simulation'})`);
      }
    } catch (err) { /* @silent-fallback-ok: failure is logged and exposed as unavailable posture; integrity failures also raise an urgent operator item */
      console.warn('[feedback-factory] operated drain init failed (non-fatal):', err);
      this.feedbackDrain = null;
      this.feedbackDrainPosture = { state: 'unavailable', reason: 'initialization-failure' };
      const errorText = err instanceof Error ? err.message : String(err);
      if (options.config.stateDir && /(corrupt|malformed|integrity|database disk image|wal)/i.test(errorText)) {
        this.raiseNotice('feedback-drain', {
          id: `feedback-drain-critical:${createHash('sha256').update(errorText).digest('hex').slice(0, 16)}`,
          title: 'Feedback drain integrity failure',
          description: 'The operated feedback drain stopped before making further changes because its durable state failed an integrity check. Operator repair or restore is required.',
          summary: 'Feedback drain stopped on a critical integrity failure; no automatic repair was attempted.',
          priority: 'URGENT',
          category: 'monitoring',
          sourceContext: 'feedback-drain:integrity',
        });
      }
    }
    // A development agent's drain posture is an exact value the server computed;
    // report it here instead of relying only on the cadenced job's model to notice
    // (spec feedback-inbox-vault-token §C2 — it read `unavailable` for weeks while
    // every job run recorded success). Signal only; nothing is blocked.
    if (options.config.developmentAgent === true && this.feedbackDrainPosture.state === 'unavailable') {
      DegradationReporter.getInstance().report({
        feature: 'FeedbackFactory.drainPosture',
        primary: 'Run the operated feedback drain on this development agent',
        fallback: 'Drain stays unavailable; fleet reports wait in the cloud inbox',
        reason: `drain posture unavailable: ${this.feedbackDrainPosture.reason}`,
        impact: 'Fleet feedback is not clustered or turned into tasks until the cause is fixed and the server restarts.',
      });
    }

    // Process-ceiling state check (docs/specs/launchd-process-ceiling-floor.md §3).
    // "Verify the State, Not Its Symbol": migrateLaunchdProcessCeiling raises the value in
    // the launchd plist, but launchd applies it only to what it starts NEXT — so a migrated
    // machine keeps running the OLD ceiling until it restarts, and under that ceiling
    // fork() is refused, commands come back empty, and this server can die outright
    // (2026-08-19). Reading the plist would re-read the symbol; this reads the LIVE process.
    //
    // SIGNAL ONLY: it raises one deduped attention item and does nothing else — no restart,
    // no launchctl, no gating. Silence is the conservative default on every uncertain branch.
    try {
      const ceilingVerdict = evaluateProcessCeiling({
        platform: process.platform,
        effective: readEffectiveProcessCeiling(),
        plistCeilings: readLaunchdPlistCeilingsForSelf(options.config.projectName),
        plistPresent: launchdPlistExistsForSelf(options.config.projectName),
        machineId: (options.config as { machineId?: string }).machineId ?? 'single-machine',
        hostFingerprint: os.hostname(),
      });
      if (
        ceilingVerdict.state === 'raise' ||
        ceilingVerdict.state === 'repair' ||
        ceilingVerdict.state === 'future-repair'
      ) {
        const machineName =
          (options.config as { machineNickname?: string }).machineNickname ?? 'This machine';
        const notice = processCeilingNotice(ceilingVerdict, machineName);
        const why =
          ceilingVerdict.state === 'raise'
            ? 'restart required to apply'
            : ceilingVerdict.state === 'repair'
              ? 'plist NOT corrected; a restart would not help'
              : 'running safely, but the plist would drop it back at the next restart';
        console.warn(
          `[process-ceiling] effective ${ceilingVerdict.effective} vs floor ${ceilingVerdict.floor} — ${why}`,
        );
        this.raiseNotice('process-ceiling', {
          id: ceilingVerdict.dedupeKey,
          title: notice.title,
          description: notice.body,
          summary: notice.title,
          // future-repair is not yet a live fault, so it must not carry the same urgency as
          // a machine that is currently crashing on it.
          priority: ceilingVerdict.state === 'future-repair' ? 'NORMAL' : 'HIGH',
          category: 'monitoring',
          sourceContext: `process-ceiling:${ceilingVerdict.state}`,
        });
      } else if (ceilingVerdict.state === 'unknown' && process.platform === 'darwin') {
        // The Attention surface stays SILENT here on purpose (a guess in either direction is
        // worse than none) — but silence with no trace would mean that if the reader ever
        // broke on darwin, this whole check would disappear fleet-wide while still
        // "satisfying" its no-item contract. So the unmeasurable branch is logged, always,
        // on the platform where it is supposed to work.
        // Two very different silences, and conflating them in the log is how a broken reader
        // gets mistaken for an unmanaged machine.
        console.warn(
          ceilingVerdict.reason === 'effective-unreadable'
            ? '[process-ceiling] UNMEASURABLE on darwin — the live process limit could not be ' +
              'read, so no claim was made. A persistent reading here means the check is blind.'
            : '[process-ceiling] not applicable — this agent home is not launchd-managed, so ' +
              'there is no managed ceiling to report on.',
        );
      }
    } catch (err) {
      // @silent-fallback-ok: this check exists to REPORT a limit, never to enforce one. A
      // failure here must not take a boot path down — the worst outcome of staying quiet is
      // the pre-change behaviour (the operator is not told), which is strictly better than
      // a boot that fails because a notice could not be composed. It is LOGGED, so a broken
      // check is visible rather than an invisible fleet-wide gap.
      console.warn('[process-ceiling] check skipped (non-fatal):', err);
    }

    // Agent-identity coherence (docs/specs/a2a-single-agent-identity.md §2.2) — the
    // continuous cross-machine identity check. ALWAYS ON, every machine, no flag (a dark
    // identity check checks nothing). It replaces the parent's one-shot boot task, which
    // compared two different fingerprint formulas and so fired identically on healthy and
    // broken fleets. ONE formula (the routing fingerprint); SELF contributes the on-disk
    // value AND the fingerprint the running relay client is connected as; every 5 min with an
    // in-flight guard; an offline-by-presence peer is `unobserved`; the item is raised and
    // resolved by the lease holder only. Deliberately DELAYED and fire-and-forget: it reaches
    // peers over the network, and a boot path must never block on that. SIGNAL ONLY — it
    // raises one item per episode and repairs nothing (repair is §1.4's CLI after a yes).
    {
      const stateDir = options.config.stateDir;
      const deps = options.agentIdentity;
      const agentName = options.config.projectName;
      const audit = new AgentIdentityAudit(stateDir);
      const peerFetch = async (sibling: { machineId: string }): Promise<string | null> => {
        const peers = options.resolvePeerUrls?.() ?? [];
        const p = peers.find((x) => x.machineId === sibling.machineId);
        if (!p) return null;
        // pool-route-get: signed when the mesh is wired (machine tokens are not shared).
        const r = (await signedPoolRouteGet(p.machineId, '/provenance')) ?? await fetch(`${p.url.replace(/\/+$/, '')}/provenance`, {
          headers: { Authorization: `Bearer ${options.config.authToken ?? ''}`, 'X-Instar-AgentId': agentName },
          signal: AbortSignal.timeout(8000),
        });
        const j = (await r.json()) as { fingerprint?: unknown };
        return typeof j?.fingerprint === 'string' ? j.fingerprint : null;
      };
      // Single-machine fallback store (no mesh deps): the same episode-aware raise/resolve the
      // multi-machine wiring uses, over this server's own attention store.
      const localItems = new IdentityAttentionItems({
        list: () => (this.telegramAdapter?.getAttentionItems?.() ?? []).map((i) => ({ id: i.id, status: i.status, description: i.summary })),
        create: (i) => {
          this.raiseNotice('agent-identity', {
            id: i.id,
            title: i.title,
            // The whole text rides `summary`: the hub truncates `description` at 500 chars.
            summary: i.body,
            priority: i.priority === 'high' ? 'HIGH' : 'NORMAL',
            category: 'monitoring',
            sourceContext: 'agent-identity:split',
          });
        },
        resolve: (id) => { void this.telegramAdapter?.updateAttentionStatus?.(id, 'DONE', { silent: true }); },
      });
      const coherence = new IdentityCoherenceDetector({
        agentName,
        selfMachineId: deps?.selfMachineId() ?? 'self',
        selfNickname: deps?.selfNickname() ?? ((options.config as { machineNickname?: string }).machineNickname ?? 'this machine'),
        // The on-disk value through the single reader — never the in-process cache.
        readSelfDisk: () => readAgentIdentityOnDisk(stateDir)?.fingerprint ?? null,
        connectedAs: () => deps?.connectedAs() ?? options.threadlineRelayClient?.connectedAs ?? null,
        listActiveSiblings: () => deps?.listActiveSiblings() ?? (options.resolvePeerUrls?.() ?? []).map((p) => ({ machineId: p.machineId, nickname: p.machineId })),
        listRevokedSiblings: () => deps?.listRevokedSiblings() ?? [],
        isMachineActive: (id) => deps?.isMachineActive(id) ?? (options.resolvePeerUrls?.() ?? []).some((p) => p.machineId === id),
        isOnline: (id) => deps?.isOnline(id) ?? null,
        fetchPeerFingerprint: peerFetch,
        refreshPresence: deps?.refreshPresence,
        holdsLease: () => deps?.holdsLease() ?? true,
        raiseItem: (item) => {
          if (deps) return deps.raiseItem(item);
          localItems.raise({ id: item.id, title: item.title, body: item.body, priority: item.priority });
        },
        resolveItem: (id) => {
          if (deps) return deps.resolveItem(id);
          localItems.resolve(id);
        },
        openItemIds: (prefix) => deps?.openItemIds?.(prefix) ?? localItems.openBaseIds(prefix),
        reportDegradation: (row) => DegradationReporter.getInstance().report(row),
        audit,
      });
      this.agentIdentityRuntime = {
        coherence,
        audit,
        notProvisioned: () => deps?.notProvisioned() ?? false,
        reload: async () => {
          if (deps) {
            const r = await deps.reload();
            coherence.noteLocalRepair();
            return r;
          }
          // Single machine, no relay bootstrap handed in: re-read disk, report the value.
          const fp = readAgentIdentityOnDisk(stateDir)?.fingerprint ?? null;
          coherence.noteLocalRepair();
          return { fingerprint: fp, connected: false, reason: fp ? 'reloaded' : 'no-identity' };
        },
        adoptionStatus: () => deps?.adoptionStatus() ?? null,
        resolvePeerUrls: () => options.resolvePeerUrls?.() ?? [],
        selfMachineId: deps?.selfMachineId() ?? null,
      };
      coherence.start(90_000);
    }

    // Failure-Learning Loop (docs/specs/FAILURE-LEARNING-LOOP-SPEC.md) — instar
    // self-hosting dev-process forensics. DEV-GATED (CMT-1438): `enabled` is OMITTED
    // from the ConfigDefaults block so the developmentAgent gate decides — LIVE on a
    // dev agent, DARK on the fleet (the inline /failures routes 503-stub via the null
    // ledger when off). D4-verified observe-only at default sub-flags: append-only
    // ledger, ingestion sources all off by default, no auto-send. Toolchain
    // attribution is instar-repo-local (§3 scope). Own try/catch so a failure here
    // can never cascade into the other ledgers' init.
    try {
      if (resolveDevAgentGate(options.config.monitoring?.failureLearning?.enabled, options.config) && options.config.stateDir) {
        this.failureLedger = new FailureLedger({
          dbPath: path.join(options.config.stateDir, 'failure-ledger.db'),
        });
        const tracker = options.initiativeTracker ?? null;
        const projectDir = options.config.projectDir;
        this.failureAttributionEngine = new FailureAttributionEngine({
          getInitiative: (id) => {
            const i = tracker?.get(id);
            if (!i) return null;
            return {
              id: i.id,
              parentProjectId: i.parentProjectId ?? undefined,
              specPath: i.specPath ?? undefined,
              mergeCommitOid: i.mergeCommitOid ?? undefined,
              // coveredFiles (bugfix-commit cross-check) joins from the trace
              // when that ingestion source is wired (later rollout slice).
            };
          },
          commitTouchedFiles: (oid) => {
            try {
              // Read-only git via the SafeGitExecutor funnel (lint-no-direct-destructive).
              // sourceTreeReadOk: this attribution read legitimately runs against
              // the instar source tree on dogfooding agents (Echo). `show` is in
              // SOURCE_TREE_READ_TIER_VERBS — without the flag, SourceTreeGuard
              // silently blocked every attribution lookup on Echo.
              const out = SafeGitExecutor.readSync(['show', '--name-only', '--pretty=format:', oid], {
                cwd: projectDir,
                operation: 'failure-learning:commit-touched-files',
                sourceTreeReadOk: true,
              });
              return out.split('\n').map((s) => s.trim()).filter(Boolean);
            } catch { /* @silent-fallback-ok — missing registry yields no proposed standards, never invented authority */ return []; }
          },
        });

        // Ingestion source: `ci` (spec §3.1). Constructed gated on
        // sources.ci; started in the post-listen callback, stopped on shutdown.
        const sources = options.config.monitoring?.failureLearning?.sources;
        if (sources?.ci === true && this.failureLedger) {
          this.ciFailurePoller = new CiFailurePoller({
            ledger: this.failureLedger,
            stateDir: options.config.stateDir,
            resolveByMergeCommit: (oid) => {
              const i = tracker?.findByMergeCommit(oid);
              // `origin` (loop self-exclusion, §4.3) lands with slice 2's origin
              // threading onto Initiative; until then there are no loop-origin
              // initiatives, so the exclusion is correctly inert.
              return i ? { id: i.id, projectId: i.parentProjectId ?? undefined, specPath: i.specPath ?? undefined } : undefined;
            },
            resolveRepo: () => {
              try {
                // sourceTreeReadOk: this resolver legitimately reads the agent's
                // own remote URL on dogfooding agents whose checkout IS the
                // instar source. `remote` is in SOURCE_TREE_READ_TIER_VERBS;
                // without the flag, SourceTreeGuard silently blocked the
                // resolver on Echo and the CI poller never knew which repo to
                // poll.
                const url = SafeGitExecutor.readSync(['remote', 'get-url', 'origin'], {
                  cwd: projectDir,
                  operation: 'failure-learning:ci-resolve-repo',
                  sourceTreeReadOk: true,
                }).trim();
                const m = url.match(/github\.com[:/](.+?)(?:\.git)?$/);
                return m ? m[1] : null; // validated by REPO_RE inside the poller
              } catch { return null; }
            },
            intervalMs: sources.ciPollMinutes && sources.ciPollMinutes > 0 ? sources.ciPollMinutes * 60_000 : undefined,
            maxRunsPerTick: sources.ciMaxRunsPerTick,
          });
        }

        // Ingestion source: `revert` (spec §3.2). Gated on sources.revert;
        // started post-listen, stopped on shutdown.
        if (sources?.revert === true && this.failureLedger) {
          this.revertDetector = new RevertDetector({
            ledger: this.failureLedger,
            cwd: projectDir,
            resolveByCommit: (oid) => {
              const i = tracker?.findByMergeCommit(oid);
              // `origin` (loop self-exclusion §4.3) arrives with slice 2; inert until then.
              return i ? { id: i.id, projectId: i.parentProjectId ?? undefined, specPath: i.specPath ?? undefined } : undefined;
            },
          });
        }

        // Ingestion source: a record for every landed fix. On wherever the
        // failure ledger is on (sources.landedFix: false switches it off):
        // read-only git, opens resolved records only, started post-listen,
        // stopped on shutdown.
        if (sources?.landedFix !== false && this.failureLedger && projectDir) {
          this.landedFixRecorder = new LandedFixRecorder({
            ledger: this.failureLedger,
            cwd: projectDir,
          });
        }

        // Sources whose CONFIG FLAGS exist but whose IMPLEMENTATIONS have not
        // shipped yet are silent no-ops — turning them on creates a false sense
        // of coverage. Surface that boundary loudly at boot so the operator
        // (and any tier-1 supervisor) sees the gap instead of trusting an
        // invisible-and-broken pipeline. Per the 2026-05-29 pipeline post-mortem:
        // "specced but not wired" was a recurring class behind shipped bugs.
        const unimplementedActive: string[] = [];
        if (sources?.regression === true) unimplementedActive.push('regression');
        if (Array.isArray(sources?.degradation) && sources.degradation.length > 0) unimplementedActive.push('degradation');
        if (unimplementedActive.length > 0) {
          console.warn(
            `[instar] failure-learning: source(s) [${unimplementedActive.join(', ')}] are configured ON ` +
            `but have no implementation yet — they are silent no-ops. ` +
            `Set them back to off (regression: false, degradation: []) until the source impl ships, ` +
            `or you'll have a flag that lies about coverage.`,
          );
        }
      }
    } catch (err) {
      console.warn('[instar] failure-learning init failed (non-fatal):', err);
      this.failureLedger = null;
      this.failureAttributionEngine = null;
      this.ciFailurePoller = null;
      this.revertDetector = null;
      this.landedFixRecorder = null;
    }

    // Shared correction ledger: serious-failure forensics are default-on;
    // preference learning/promotion remains separately opt-in. Turning off
    // both leaves /corrections unavailable. SIGNAL-ONLY: never blocks messages.
    try {
      if (options.config.stateDir && (resolveCorrectionLearningMode(options.config).captureEnabled || fs.existsSync(path.join(options.config.stateDir, 'correction-ledger.db')))) {
        this.correctionLedger = new CorrectionLedger({
          dbPath: path.join(options.config.stateDir, 'correction-ledger.db'),
        });
        if (options.replicatedRecordEmitter) this.correctionLedger.setFailureReplicationEmitter(failureReplicationEmitter(options.replicatedRecordEmitter));
        const cases = this.correctionLedger;
        options.telegram?.registerAttentionConditionResolver?.('failure-investigation', (item) => resolveFailureInvestigationNotice(item, (id) => cases.get(id)));
      }
    } catch (err) {
      console.warn('[instar] correction-learning ledger init failed (non-fatal):', err);
      this.correctionLedger = null;
    }

    // Drive 7 WS1 — every captured correction receives a record-time class
    // review and an async standards/process proposal; a named reader decides.
    // Live only on development agents, dry-run until switched on.
    try {
      const classReviewEnabled = resolveDevAgentGate(
        options.config.monitoring?.correctionClassReview?.enabled,
        options.config,
      );
      if (classReviewEnabled && options.config.stateDir) {
        const cfg = options.config.monitoring?.correctionClassReview ?? {};
        this.classReviewStore = new ClassReviewStore({
          dbPath: path.join(options.config.stateDir, 'class-reviews.db'),
          machineId: options.meshSelfId ?? options.config.projectName,
        });
        if (options.replicatedRecordEmitter) {
          const emitter = options.replicatedRecordEmitter;
          this.classReviewStore.setReplicationEmitter({
            emitPut: (record) => emitter.emit(
              CLASS_REVIEW_STORE_KEY,
              record.dedupeKey,
              (hlc, origin, observed) => buildClassReviewRecordData({ record, hlc, op: 'put', origin, observed }),
            ),
          });
        }
        this.correctionClassReview = new CorrectionClassReview({
          store: this.classReviewStore,
          intelligence: options.intelligence,
          dryRun: cfg.dryRun !== false,
          maxAttempts: cfg.maxAttempts,
          maxReviewsPerTick: cfg.maxReviewsPerTick,
          readerSession: () => options.liveConfig?.get ? options.liveConfig.get<string | undefined>('monitoring.correctionClassReview.readerSession', undefined) : cfg.readerSession,
          sendToReader: options.messageRouter ? async (session, subject, body) => {
            const sent = await options.messageRouter!.send(
              { agent: options.config.projectName, session: 'server', machine: options.meshSelfId ?? 'local' },
              { agent: options.config.projectName, session, machine: 'local' }, 'handoff', 'medium', subject, body);
            // `queued` for a session that is not running may never be read, so it does not count.
            return sent.phase === 'delivered' || sent.phase === 'read';
          } : undefined,
          standardTitles: () => {
            // Was: read `<projectDir>/docs/STANDARDS-REGISTRY.md` with its own
            // `^###` regex and `catch { return [] }`. On a deployed agent that file
            // is a May-24 snapshot at best and absent at worst, so this silently
            // returned an EMPTY list of standards and nothing anywhere said so —
            // the same absence-reads-as-presence failure as the coverage audit.
            // Now it reads the packed asset through the resolver and the SHARED
            // parser; an unusable install still yields [], but that is a genuinely
            // broken install rather than the everyday case.
            const resolution = resolveStandardsRegistry();
            if (!resolution.usable) {
              // NOT silent (cross-model round 3, finding 4): an empty standards list
              // is indistinguishable from legitimate emptiness at the callsite, which
              // is the exact shape this whole change removes. Say so once, loudly.
              console.warn(
                `[standards] standardTitles() returning [] — the packed constitution is unusable ` +
                `(${resolution.reason}: ${resolution.detail}). This is a BROKEN INSTALL, not an ` +
                'empty constitution. Reinstall or rebuild.',
              );
              return [];
            }
            // Parse the bytes the resolution CARRIES. Re-opening `path` here meant
            // the integrity check and the parse applied to different reads, and the
            // trailing `catch { return [] }` then swallowed a read failure into a
            // silent empty constitution — the same absence-reads-as-presence shape
            // the branch above was fixed to make loud, still live one line below it.
            // With the bytes in hand there is nothing left to throw, so the catch is
            // deleted rather than kept as decoration.
            return parseStandardsRegistry(resolution.markdown).map((a) => a.name).slice(0, 100);
          },
          audit: (event) => {
            try {
              const audit = path.join(options.config.stateDir!, 'logs', 'correction-class-review.jsonl');
              fs.mkdirSync(path.dirname(audit), { recursive: true });
              fs.appendFileSync(audit, `${JSON.stringify({ ts: new Date().toISOString(), ...event })}\n`, { mode: 0o600 });
            } catch { /* @silent-fallback-ok — authoritative class-review state remains in SQLite; mirror audit is best-effort */ }
          },
        });
      }
      const completionEnabled = resolveDevAgentGate(
        options.config.monitoring?.completionClaimVerification?.enabled,
        options.config,
      );
      if (completionEnabled && options.config.stateDir) {
        const cfg = options.config.monitoring?.completionClaimVerification ?? {};
        // Its own queue, on purpose. On the shared queue this verifier's per-call estimate
        // used up the background share of PromiseBeacon's spend cap by about 06:00 UTC. Every
        // later turn was then refused before any model ran, recorded as "invalid output"
        // (the 41% of CMT-1131), and the other background callers were starved with it.
        // enqueueMetered's component budget below is the bound that applies to this feature.
        const claimQueue = options.llmQueue
          ? new LlmQueue({ maxConcurrent: cfg.maxConcurrent ?? 4, interactiveReservePct: 0, maxDailyCents: 500 })
          : null;
        const claimIntelligence = options.intelligence && claimQueue ? {
          evaluate: (prompt: string, intelligenceOptions: import('../core/types.js').IntelligenceOptions = {}) => claimQueue.enqueueMetered({
            component: 'claim-verification', estimatedInputTokens: Math.ceil(Buffer.byteLength(prompt, 'utf8') / 4),
            maxOutputTokens: intelligenceOptions.maxTokens ?? 1_800, estimatedCostCents: 0.25,
            hourly: { requests: 300 }, daily: { requests: 2_000, inputTokens: 10_000_000, outputTokens: 4_000_000, costCents: 500 },
            run: async (signal, reportUsage) => options.intelligence!.evaluate(prompt, { ...intelligenceOptions, signal,
              attribution: intelligenceOptions.attribution ?? { component: 'completion-claim-verify' },
              onUsage: (usage) => { reportUsage({ inputTokens: usage.inputTokens, outputTokens: usage.outputTokens });
                intelligenceOptions.onUsage?.(usage); } }),
          }),
        } : null;
        const secretStore = new SecretStore({ stateDir: options.config.stateDir, forceFileKey: options.config.secrets?.forceFileKey });
        const keyName = 'claimVerification.pseudonymKeyV1';
        let encodedKey = secretStore.get(keyName);
        if (typeof encodedKey !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(encodedKey)) {
          const lockPath = path.join(options.config.stateDir, 'machine', 'claim-pseudonym-key.lock');
          fs.mkdirSync(path.dirname(lockPath), { recursive: true });
          let lockFd: number | undefined;
          try {
            lockFd = fs.openSync(lockPath, 'wx', 0o600);
            encodedKey = secretStore.get(keyName);
            if (typeof encodedKey !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(encodedKey)) {
              encodedKey = randomBytes(32).toString('base64');
              secretStore.set(keyName, encodedKey);
              encodedKey = secretStore.get(keyName);
            }
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
            encodedKey = secretStore.get(keyName);
          } finally {
            if (lockFd !== undefined) {
              fs.closeSync(lockFd);
              try { SafeFsExecutor.safeUnlinkSync(lockPath, { operation: 'claim-identity-lock-release' }); }
              catch { /* @silent-fallback-ok — stale lock disables only a future initialization attempt */ }
            }
          }
        }
        if (typeof encodedKey !== 'string' || Buffer.from(encodedKey, 'base64').length !== 32) throw new Error('claim observation identity key unavailable');
        const recorder = new ClaimObservationRecorder({ stateDir: options.config.stateDir,
          pseudonymKey: Buffer.from(encodedKey, 'base64'), maxAuditBytes: cfg.maxAuditBytes,
          maxCorpusBytes: cfg.maxCorpusBytes });
        const housekeeper = new ClaimObservationHousekeeper({ stateDir: options.config.stateDir });
        const admissionQueue = new ClaimObservationAdmissionQueue({ maxQueued: cfg.maxQueued,
          maxQueuedPerTopic: cfg.maxQueuedPerTopic, maxConcurrent: cfg.maxConcurrent, queueTtlMs: cfg.queueTtlMs });
        this.completionClaimVerifier = new CompletionClaimVerifier({
          intelligence: claimIntelligence,
          // Resolve against the REAL router, not `claimIntelligence` — that is a metering
          // wrapper with no routing surface, so resolving from it would silently disable the
          // general-envelope gate in production while unit tests still passed.
          resolveFramework: buildCompletionClaimFrameworkResolver(options.intelligence),
          // CMT-1679: exact replay input on the provenance row, live on dev agents and
          // dark on the fleet (byte-identical rows there). Machine-local, never served.
          recordReplayInput: resolveDevAgentGate(cfg.recordReplayInput, options.config),
          stateDir: options.config.stateDir,
          enabled: true,
          dryRun: cfg.dryRun !== false,
          maxAuditBytes: cfg.maxAuditBytes,
          maxQueued: cfg.maxQueued,
          maxQueuedPerTopic: cfg.maxQueuedPerTopic,
          maxConcurrent: cfg.maxConcurrent,
          queueTtlMs: cfg.queueTtlMs,
          generalObservation: cfg.generalObservation !== false,
          // CMT-2205: while the check blocks nothing, observe a deterministic quarter of
          // turns instead of every one (it was ~155M input tokens a week in dry run).
          generalObservationSampleRate: typeof cfg.generalObservationSampleRate === 'number' ? cfg.generalObservationSampleRate : 0.25,
          recorder,
          admissionQueue,
          bootId: randomUUID(),
        });
        this.completionClaimVerifier.recordRetentionFailures(housekeeper.sweep().failures);
        this.claimObservationHousekeeperTimer = setInterval(timedTick('AgentServer:claimObservationHousekeeperTimer', () => {
          this.completionClaimVerifier?.recordRetentionFailures(housekeeper.sweep().failures);
        }), 6 * 60 * 60 * 1000);
        this.claimObservationHousekeeperTimer.unref?.();
        const completionVerifier = this.completionClaimVerifier;
        runTurnEvidenceBootCanary((reason) => {
          completionVerifier.recordCanaryDrift();
          try {
            const audit = path.join(options.config.stateDir!, 'logs', 'completion-claim-audit.jsonl');
            fs.mkdirSync(path.dirname(audit), { recursive: true });
            fs.appendFileSync(audit, `${JSON.stringify({ ts: new Date().toISOString(), evaluated: false,
              flagged: false, event: 'turn-evidence-canary-drift', reason })}\n`, { mode: 0o600 });
          } catch { /* @silent-fallback-ok — in-memory canary metric still records drift; mirror append cannot break boot */ }
        });
      }
    } catch (err) {
      console.warn('[instar] correction-class-review init failed (non-fatal):', err);
      this.classReviewStore = null;
      this.correctionClassReview = null;
      this.completionClaimVerifier = null;
    }

    // BlockerLedger (docs/specs/AUTONOMY-PRINCIPLES-ENFORCEMENT-SPEC.md, Piece 1)
    // — the resolution-workflow + memory layer completing Principle 1 ("almost
    // every blocker is a false blocker — work it through"). Dev-gated dark feature
    // (DEV_GATED_FEATURES): `enabled` resolves via resolveDevAgentGate — LIVE on a
    // development agent (dogfood), DARK on the fleet (the /blockers routes
    // 503-stub via the null ledger). The `true-blocker` settle judgment routes
    // through the injected Tier-1 B17 authority, built from the shared intelligence
    // provider (fails CLOSED when no provider is available). Own try/catch so an
    // init failure can never cascade into other init.
    try {
      const blockerLedgerEnabled = resolveDevAgentGate(
        options.config.monitoring?.blockerLedger?.enabled,
        options.config,
      );
      if (blockerLedgerEnabled && options.config.stateDir) {
        // The gate can resolve true on a dev agent with no config block at all.
        const bl = options.config.monitoring?.blockerLedger ?? ({} as NonNullable<NonNullable<typeof options.config.monitoring>['blockerLedger']>);
        // "Self-Unblock Before Escalating" (docs/specs/self-unblock-before-escalating.md,
        // §5.1) EXTENDS the ledger (no parallel gate). Its OWN dev-gate resolves
        // independently — when ON, we inject the durable run store so the true-blocker
        // settle DERIVES the failed attempt from a VERIFIED persisted checklist run
        // (a caller-embedded failedAttempt with no run is HARD-rejected). When OFF
        // (the dark default), the store is not injected and BlockerLedger's existing
        // caller-supplied path is unchanged.
        const selfUnblockEnabled = resolveDevAgentGate(
          bl.selfUnblockChecklist?.enabled,
          options.config,
        );
        this.selfUnblockRunStore = selfUnblockEnabled
          ? new SelfUnblockRunStore({ stateDir: options.config.stateDir })
          : null;
        this.blockerLedger = new BlockerLedger({
          stateDir: options.config.stateDir,
          settleAuthority: buildB17SettleAuthority(options.intelligence ?? null),
          selfUnblockRunStore: this.selfUnblockRunStore ?? undefined,
          archiveAfterDays: bl.archiveAfterDays,
          recheckAfterDays: bl.recheckAfterDays,
          maxNoEvidenceResettles: bl.maxNoEvidenceResettles,
          maxFreeTextChars: bl.maxFreeTextChars,
        });

        // The PRODUCER half (docs/specs/self-unblock-before-escalating.md §5):
        // when the self-unblock sub-feature is ON, build the PRODUCTION checklist
        // wired with REAL probe providers + the durable run store. Without this,
        // nothing could PRODUCE a verified run, so settling a credential-blocker
        // was impossible (the gate demands a run that could not be made). The
        // DurableVaultSession is built only when its OWN sub-gate is on (mirrors how
        // the run store is gated) — its deriveSession unlocks the org Bitwarden vault
        // via the existing BitwardenProvider path, reading the master password from
        // the agent's own vault key `bw-master-password` (NO new on-disk secret; if
        // the master pw isn't available, deriveSession returns null and the org-vault
        // probe reports unreachable).
        if (selfUnblockEnabled && this.selfUnblockRunStore) {
          const stateDir = options.config.stateDir;
          const agentName = options.config.projectName;
          const credentialScopeTags = bl.selfUnblockChecklist?.credentialScopeTags;

          // DurableVaultSession is gated on its OWN sub-flag (the §5.3 standing-
          // privilege tradeoff). resolveDevAgentGate so it is LIVE on a dev agent,
          // DARK on the fleet — exactly like the run store.
          const durableVaultEnabled = resolveDevAgentGate(
            bl.durableVaultSession?.enabled,
            options.config,
          );
          let durableVaultSession: DurableVaultSession | undefined;
          if (durableVaultEnabled) {
            const bw = new BitwardenProvider({ agentName });
            durableVaultSession = new DurableVaultSession({
              ttlMs: bl.durableVaultSession?.ttlMs,
              idleMs: bl.durableVaultSession?.idleMs,
              // Derive a fresh org-vault session via the testable helper: read the
              // operator-held master password from the agent's own vault (existing
              // key — no new secret), unlock via BitwardenProvider, and return the
              // live session from getSessionKey() (NOT process.env — unlock() stores
              // it in a private field). Used in-process only; never logged.
              deriveSession: (): string | null =>
                deriveBitwardenSession({
                  getMasterPassword: (): string | null => {
                    const v = new SecretStore({ stateDir }).get('bw-master-password');
                    return typeof v === 'string' && v.length > 0 ? v : null;
                  },
                  bw,
                }),
            });
          }

          // Build the production providers. Vault-key listing is NAMES ONLY (never
          // values); the cloudflare token getter reads an existing vault key. All
          // external access is injected so the checklist stays test-isolated.
          const providers = buildProductionProbeProviders({
            credentialScopeTags,
            durableVaultSession,
            getVaultKeys: (): string[] => {
              try {
                return secretKeyPaths(new SecretStore({ stateDir }).read());
              } catch {
                // @silent-fallback-ok — locked/decrypt-failed vault → no keys (probe unreachable).
                return [];
              }
            },
            getCloudflareToken: (): string | null => {
              try {
                const v = new SecretStore({ stateDir }).get('cloudflare-token');
                return typeof v === 'string' && v.length > 0 ? v : null;
              } catch {
                // @silent-fallback-ok — no token available → cloudflare probe unreachable.
                return null;
              }
            },
            // Owned-identities registry (correction-derived-hardening spec):
            // identities the agent itself provisioned. stateDir IS the .instar dir,
            // so the registry lives at .instar/owned-identities.json.
            ownedIdentitiesPath: path.join(stateDir, 'owned-identities.json'),
          });
          this.selfUnblockChecklist = new SelfUnblockChecklist({
            providers,
            store: this.selfUnblockRunStore,
          });
        }
      }
    } catch (err) {
      // @silent-fallback-ok — reported via console.warn; a blocker-ledger init
      // failure must never block server boot. Leaves the ledger null → /blockers
      // routes 503 (deny-safe), exactly as if the feature were dark.
      console.warn('[instar] blocker-ledger init failed (non-fatal):', err);
      this.blockerLedger = null;
    }

    // GrowthMilestoneAnalyst (docs/specs/PROACTIVE-GROWTH-MILESTONE-ANALYST-SPEC.md)
    // — the proactive growth & milestone analyst. Resolved through the standard
    // developmentAgent dark-feature gate (standard_development_agent_dark_feature_gate):
    // `enabled ?? !!developmentAgent` → LIVE on the dev agent (the dogfooding
    // ground), DARK fleet-wide. An explicit `enabled` in config always wins (set
    // false to force-dark a dev agent, true for the live-fleet flip). When the
    // gate resolves false the analyst stays null and /growth/* routes 503-stub
    // (the "off → 503" contract). Composes the InitiativeTracker (rollout stages
    // + staleness), ApprovalLedger (approve-vs-change), and CorrectionLedger
    // (recurrence) — all read-only. Own try/catch so a failure here can never
    // cascade into other init.
    const growthAnalystEnabled =
      resolveDevAgentGate(options.config.monitoring?.growthAnalyst?.enabled, options.config);
    try {
      if (growthAnalystEnabled && options.config.stateDir && options.initiativeTracker) {
        this.growthMilestoneAnalyst = new GrowthMilestoneAnalyst({
          stateDir: options.config.stateDir,
          // Feed the gate-resolved enabled into settings so GET /growth/status
          // honestly reports `enabled: true` on a dev agent (config omits the
          // flag → resolveGrowthSettings would otherwise read false while the
          // routes are live). Optional-chained: the gate can be true with no
          // monitoring.growthAnalyst block present (dev agent, defaults only).
          settings: resolveGrowthSettings({
            ...(options.config.monitoring?.growthAnalyst ?? {}),
            enabled: growthAnalystEnabled,
            // Standards A/B ride the dev-agent gate exactly like the analyst
            // itself: `enabled` is omitted from the shipped defaults, so the
            // gate decides (LIVE on a dev agent, DARK on the fleet) and the
            // resolved value is fed in so GET /growth/status reports honestly
            // rather than reading a `false` the config never set.
            darkFlagInventory: {
              ...(options.config.monitoring?.growthAnalyst?.darkFlagInventory ?? {}),
              enabled: resolveDevAgentGate(
                options.config.monitoring?.growthAnalyst?.darkFlagInventory?.enabled,
                options.config,
              ),
            },
          }),
          tracker: options.initiativeTracker,
          approvalLedger: this.approvalLedger,
          correctionLedger: this.correctionLedger,
          // evidenceCounter intentionally unwired in this slice → proof:'unknown'
          // (honest: a feature with no evidence source cannot be promotion-ready).
          // R6 dev-gate conformance: feed the live config so the analyst can flag
          // a registered dev-gated feature observed DARK on this dev agent.
          liveConfig: options.config,
          // ── Standards A + B (maturation-followthrough-fix) ──
          // The code-derived dark-flag source. Built through the SAME pure
          // funnel `/guards` uses (buildGuardInventory), so the engine and the
          // operator's read surface can never disagree about what is dark.
          // Reads config/boot/accept state per call — this runs on the analyst's
          // cadence, not per request, and a read failure degrades to null
          // (R7 skipped) rather than a wrong classification.
          darkFlagInventory: () => {
            const projectDir = path.dirname(options.config.stateDir!);
            const snapshot = resolveGuardConfigSnapshot(projectDir);
            // A config-read failure must NOT become a truthful-looking empty
            // inventory: an empty list would read as "nothing is dark" and
            // could graduate the whole registry to tombstones. Skip instead.
            if (snapshot.readError) {
              console.warn(`[GrowthMilestoneAnalyst] guard snapshot read failed: ${snapshot.readError}`);
              return null;
            }
            const selfMachineId = options.meshSelfId ?? null;
            return buildGuardInventory({
              snapshot,
              bootSnapshot: readGuardPostureBootSnapshot(options.config.stateDir!),
              registry: options.guardRegistry ?? new GuardRegistry(),
              now: Date.now(),
              acceptedFallbacks: scopeAcceptedFallbacks(
                readAcceptedFallbacks(options.config.stateDir!),
                selfMachineId,
              ),
            }).guards;
          },
          // Hoisted (maturation-board spec §6) so the read-only board route can
          // load() the same instance; the analyst still owns every write.
          darkFlagRegistry: (this.darkFlagRegistry = new DarkFlagMaturationRegistry({
            stateDir: options.config.stateDir,
            // Machine-local BY DESIGN: a guard's effective state is a fact about
            // the machine it runs on, so this registry grades THIS machine only.
            machineId: options.meshSelfId ?? 'single-machine',
            onError: (where, err) =>
              console.warn(`[DarkFlagMaturationRegistry] ${where}:`, err),
          })),
          // Owner derivation from a REAL code source only. A dev-gated feature
          // runs live on this agent under the dev gate, so the agent owns
          // graduating or killing it. Everything else stays un-owned, which is
          // itself a surfaced finding — we never invent an owner to make the
          // registry look complete.
          darkFlagOwnerFor: (row) =>
            DEV_GATED_FEATURES.some((f) => f.configPath === row.key) ? 'agent' : null,
          onError: (where, err) => console.warn(`[GrowthMilestoneAnalyst] ${where}:`, err),
        });
      }
    } catch (err) {
      console.warn('[instar] growth-milestone-analyst init failed (non-fatal):', err);
      this.growthMilestoneAnalyst = null;
    }

    // Dashboard Live-LLM-Insights (docs/specs/dashboard-live-insights.md) — the
    // per-page Insight Strip. Dev-gated dark: `dashboard.liveInsights.enabled` is
    // OMITTED so resolveDevAgentGate resolves it (LIVE on a dev agent, DARK on the
    // fleet; /insights* 503 when null). `dryRun:true` (dev default) is the spend
    // canary — the deterministic floor renders live, the LLM layer is inert until a
    // deliberate dryRun:false. Own try/catch so init can never cascade.
    const liveInsightsEnabled = resolveDevAgentGate(
      options.config.dashboard?.liveInsights?.enabled,
      options.config,
    );
    try {
      if (liveInsightsEnabled) {
        const li = options.config.dashboard?.liveInsights ?? {};
        const pages = buildBuiltinInsightPages({ featureMetricsLedger: this.featureMetricsLedger });
        this.dashboardInsightEngine = new DashboardInsightEngine({
          pages,
          intelligence: options.intelligence ?? null,
          enabled: liveInsightsEnabled,
          dryRun: li.dryRun ?? true,
          ttlMs: (li.ttlSeconds ?? 300) * 1000,
          maxLines: li.maxLines ?? 3,
          llmTimeoutMs: li.llmTimeoutMs ?? 12000,
          recordEvent: (outcome, page) =>
            this.featureMetricsLedger?.record({ feature: 'dashboard-insights', kind: 'event', outcome, verdictId: page }),
          logger: (line) => console.log(line),
        });
      }
    } catch (err) {
      console.warn('[instar] dashboard-insight-engine init failed (non-fatal):', err);
      this.dashboardInsightEngine = null;
    }

    // GrowthDigestPublisher (Slice 2 — docs/specs/PROACTIVE-GROWTH-DIGEST-PUBLISHER-SLICE2-SPEC.md)
    // — the cadence + delivery VOICE for the analyst above. Constructed ONLY when
    // the analyst exists AND digestDelivery !== 'off' (the default 'off' means
    // merging the code sends nothing). Lease-gated so only the awake machine sends
    // (an in-process cron runs on BOTH the awake and standby machine — §3.7). The
    // guarded sender (postToUpdatesTopic) is attached later at route registration,
    // so the publisher can never reach sendToTopic without the shared
    // evaluateOutbound funnel. Own try/catch so an init failure can never cascade.
    const digestDelivery = options.config.monitoring?.growthAnalyst?.digestDelivery ?? 'off';
    try {
      if (this.growthMilestoneAnalyst && digestDelivery !== 'off' && options.config.stateDir) {
        const analyst = this.growthMilestoneAnalyst;
        const stateRoot = options.config.stateDir;
        const auditSink = createGrowthDigestAuditSink(stateRoot);
        // C1 (maturation-followthrough-fix Standard C): the durable delivery-attempt
        // ledger for the un-droppable-delivery contract. Machine-local BY DESIGN
        // (only the awake machine emits the digest, so its retry state is a fact
        // about this machine — never merged from a peer).
        const deferralStore = createGrowthDigestDeferralStore(stateRoot);
        const supersededJobPath = path.join(stateRoot, 'jobs', 'schedule', 'initiative-digest-review.json');
        this.growthDigestPublisher = new GrowthDigestPublisher({
          buildDigest: (now) => analyst.buildDigest(now),
          cron: options.config.monitoring?.growthAnalyst?.digestCron ?? '0 11 * * 1',
          timezone: options.config.monitoring?.growthAnalyst?.digestTimezone,
          mode: digestDelivery,
          sendOnCalmWeeks: options.config.monitoring?.growthAnalyst?.digestSendOnCalmWeeks === true,
          // Multi-machine lease gate. MultiMachineCoordinator.isAwake is a GETTER
          // (not a method); the single-machine no-op keys on `.enabled`, matching
          // the server.ts scheduler / ActivitySentinel precedents.
          isAwake: () => (options.coordinator?.enabled ? options.coordinator.isAwake : true),
          audit: auditSink.write,
          recordedWindows: auditSink.recordedWindows,
          // C1: un-droppable delivery. Dev-gated dark — `enabled` OMITTED resolves
          // live-on-dev / dark-fleet (read live per cycle so a rollback needs no
          // restart). OFF ⇒ legacy consume-and-drop. The attention raiser is
          // attached at route registration (it needs ctx.telegram).
          deferrals: deferralStore,
          blockedDigestEscalationEnabled: () =>
            resolveDevAgentGate(
              options.config.monitoring?.growthAnalyst?.blockedDigestEscalation?.enabled,
              options.config,
            ),
          machineId: () =>
            options.coordinator?.enabled ? options.coordinator.identity!.machineId : 'single',
          // §3.5 belt: a SIGNAL (never a mutation) on a live send while the
          // superseded initiative-digest-review job is still enabled. The durable
          // supersede flips the SOURCE template at the live-flip (a later change);
          // this read is the awareness backstop. Enabled flag lives in the
          // schedule manifest (the update-preserved one), not the .md template.
          supersededJobStillEnabled: () => {
            try {
              const m = JSON.parse(fs.readFileSync(supersededJobPath, 'utf-8')) as { enabled?: boolean };
              return m.enabled === true;
            } catch {
              // @silent-fallback-ok — a missing/unreadable supersede manifest is an
              // expected state (no job installed); not-conflicting is the correct
              // read, not a degradation. The belt is a one-time awareness signal only.
              return false;
            }
          },
          onError: (where, err) => console.warn(`[GrowthDigestPublisher] ${where}:`, err),
        });
        this.growthDigestPublisher.start(); // sender attached at route registration
      }
    } catch (err) {
      // @silent-fallback-ok — mirrors the sibling component-init guards above; the
      // publisher is a non-critical observe-only-derived component, so nulling it on
      // an init failure (logged here) is the safe direction, never a degradation.
      console.warn('[instar] growth-digest-publisher init failed (non-fatal):', err);
      this.growthDigestPublisher = null;
    }

    // Apprenticeship Program (Step 1) — the instance-as-project registry + the
    // retro-gate (pending→active) and doc-as-required-artifact gate
    // (active→complete). Ships ON (additive, passive registry; no config flag —
    // spec §6). Own try/catch so a failure here can never cascade into other
    // init. The live ledger-count dep is instance-scoped: it counts framework
    // issues whose relatedSpec/dedupKey references THIS instance (never merely
    // any framework entry), so unrelated history can't satisfy the doc-gate.
    try {
      if (options.config.stateDir) {
        const frameworkLedger = this.frameworkIssueLedger;
        // PR-B (framework-stall-coverage-matrix §2.3/§2.2): the stall-coverage
        // matrix gate + the acceptance machinery. Loopback carries the resolved
        // auth token so the gate's non-hermetic checks (commitments liveness,
        // /guards posture) reach the local server (Frontloaded Decision 17).
        this.apprenticeshipMatrixAcceptance = new MatrixAcceptanceStore({
          stateDir: options.config.stateDir,
        });
        const stallGate = new ApprenticeshipStallGate({
          projectDir: options.config.projectDir,
          stateDir: options.config.stateDir,
          loopback: { port: options.config.port, authToken: options.config.authToken },
          acceptance: this.apprenticeshipMatrixAcceptance,
        });
        this.apprenticeshipProgram = new ApprenticeshipProgram({
          stateDir: options.config.stateDir,
          projectDir: options.config.projectDir,
          stallGate,
          deps: {
            countInstanceLedgerEntries: (instance) => {
              if (!frameworkLedger) return 0;
              try {
                const rows = frameworkLedger.listIssues({ framework: instance.framework });
                return rows.filter(
                  (r) =>
                    (r.relatedSpec && r.relatedSpec.includes(instance.id)) ||
                    (r.dedupKey && r.dedupKey.includes(instance.id)),
                ).length;
              } catch {
                return 0;
              }
            },
            detectorAuditExists: (instance) => {
              // The instance-scoped detector-audit artifact (need-003). Run in
              // Step 2/3; the gate checks for its presence on disk.
              try {
                const auditPath = path.join(
                  options.config.stateDir!,
                  'apprenticeship',
                  'detector-audits',
                  `${instance.id}.json`,
                );
                return fs.existsSync(auditPath);
              } catch {
                return false;
              }
            },
          },
        });
      }
    } catch (err) {
      console.warn('[instar] apprenticeship program init failed (non-fatal):', err);
      this.apprenticeshipProgram = null;
    }

    // Apprenticeship differential-cycle capture — durable, queryable records for
    // mentee output → mentor flags → overseer differential → coaching. Ships ON
    // whenever stateDir exists; route layer returns 503 if this store fails.
    try {
      if (options.config.stateDir) {
        const serverDataDir = path.join(options.config.stateDir, 'server-data');
        fs.mkdirSync(serverDataDir, { recursive: true });
        this.apprenticeshipCycleStore = new ApprenticeshipCycleStore({
          dbPath: path.join(serverDataDir, 'apprenticeship-cycles.db'),
        });
      }
    } catch (err) {
      console.warn('[instar] apprenticeship cycle store init failed (non-fatal):', err);
      this.apprenticeshipCycleStore = null;
    }

    // Apprenticeship overdue-cycle SLA signal — observe-only and ships OFF.
    // When enabled, it rides TokenLedgerPoller's existing cadence via afterTick;
    // it never owns a timer and never mutates the cycle store.
    try {
      const cfg = options.config.monitoring?.apprenticeshipCycleSla;
      if (cfg?.enabled === true && this.apprenticeshipCycleStore) {
        const telegram = this.telegramAdapter;
        this.apprenticeshipCycleSlaMonitor = new ApprenticeshipCycleSlaMonitor({
          store: this.apprenticeshipCycleStore,
          config: cfg,
          raiseAttention: telegram
            ? (item) => telegram.createAttentionItem(item)
            : undefined,
        });
      }
    } catch (err) {
      console.warn('[instar] apprenticeship cycle SLA monitor init failed (non-fatal):', err);
      this.apprenticeshipCycleSlaMonitor = null;
    }

    // Gemini long-capacity-block escalation — observe-only, ships OFF. Reads the
    // capacity gate module-global; rides the same afterTick cadence below; never
    // mutates the gate or blocks a call.
    try {
      const cfg = options.config.monitoring?.geminiCapacityEscalation;
      if (cfg?.enabled === true) {
        // No raiseAttention: the monitor's default reports to the agent, not the owner.
        this.geminiCapacityEscalationMonitor = new GeminiCapacityEscalationMonitor({ config: cfg });
      }
    } catch (err) {
      console.warn('[instar] gemini capacity escalation monitor init failed (non-fatal):', err);
      this.geminiCapacityEscalationMonitor = null;
    }

    // ── Model-Tier Escalation (FABLE-MODEL-ESCALATION-SPEC §5.3/§7/§8) ──
    // Always constructed (cheap, file-backed, inert while enabled:false) so
    // the swap route is ALIVE on the production init path — the feature
    // gates itself via config, never via missing wiring. Worst-case failure
    // of any piece here = sessions stay on their default model (§3.5).
    try {
      const teConfig = () =>
        normalizeTierEscalationConfig(
          (options.config as { models?: { tierEscalation?: unknown } }).models?.tierEscalation,
        );
      const escalationGovernor = new EscalationGovernor({
        stateDir: options.config.stateDir,
        getConfig: teConfig,
        // CACHED quota snapshot only (§7 — never a live poll). For a session
        // pinned to a pool account, that account's snapshot; otherwise the
        // freshest cached snapshot in the pool. No pool / no snapshot ⇒ null
        // ⇒ fail closed when requireQuotaHeadroom.
        quotaSnapshot: (accountId) => {
          const pool = options.subscriptionPool ?? null;
          if (!pool) return null;
          if (accountId !== 'default') return pool.get(accountId)?.lastQuota ?? null;
          const snapshots = pool
            .list()
            .map((a) => a.lastQuota)
            .filter((q): q is NonNullable<typeof q> => q != null);
          if (snapshots.length === 0) return null;
          snapshots.sort((a, b) => (b.measuredAt ?? '').localeCompare(a.measuredAt ?? ''));
          return snapshots[0];
        },
        // §8 daily-cap admission input: today's (UTC) ultra-model spend from
        // the read-only token ledger. Ledger absent ⇒ null ⇒ fail closed
        // when a cap is configured.
        ultraTokensTodayUtc: () => {
          const ledger = this.tokenLedger;
          if (!ledger) return null;
          const ultraIds = [...escalatedModelIds(teConfig())];
          if (ultraIds.length === 0) return 0;
          try {
            return ledger.tokensByModelSince(ultraIds, startOfUtcDayMs(Date.now()));
          } catch {
            // @silent-fallback-ok: a ledger read error ⇒ null ⇒ the §8 daily-cap
            // admission fails CLOSED (conservative — denies escalation when a cap
            // is configured), exactly as a missing ledger does. Never crashes init.
            return null;
          }
        },
        // Lease reclaim probe: the holder's session record must still be
        // running. Unknown id ⇒ not live ⇒ reclaimable (TTL also bounds it).
        isHolderLive: (instanceId) => {
          try {
            return options.sessionManager
              .listRunningSessions()
              .some((s) => s.id === instanceId);
          } catch {
            // @silent-fallback-ok: a liveness-probe error ⇒ keep the lease
            // (conservative — never reclaims on a transient error); the lease's
            // TTL still bounds it, so a genuinely dead holder is reclaimed anyway.
            return true;
          }
        },
      });
      // TOPIC-PROFILE-SPEC §9: expose the governor so the orchestrator's
      // escalation port (server.ts wiring) can release a profile-killed
      // session's lease BEFORE expected-live is computed.
      this.escalationGovernorRef = escalationGovernor;
      // WS5.3 — the ephemeral hint carrier, file-backed alongside the governor
      // state. Inert until tierEscalation.ridesTopic is on (the route + resume
      // seams gate on the live config); constructing it unconditionally keeps
      // the wiring present so the feature is config-gated, not wiring-gated.
      this.escalationHints = new EscalationHintStore({
        filePath: path.join(options.config.stateDir, 'state', 'model-tier-escalation', 'rides-topic-hints.json'),
      });
      // §7: release the lease on the SAME close event that retires the
      // session (the reap-log emit) — crash-safe alongside TTL + liveness.
      options.sessionManager.on(
        'sessionReaped',
        (e: { session: { id: string } }) => {
          try {
            escalationGovernor.releaseLease(e.session.id);
          } catch { /* @silent-fallback-ok: a release error is non-fatal — the lease is lazy-reclaimable via TTL + liveness probe, so the next escalation reclaims it regardless. */ }
        },
      );
      const telegramForSwap = this.telegramAdapter;
      // swap-unconfirmed routes to the maturation-track audit breadcrumb, not
      // Attention (TOPIC-PROFILE-SPEC §11/§14 — maturing-feature-health-no-alerts).
      this.modelTierSwap = new ModelSwapService({
        stateDir: options.config.stateDir,
        sessions: options.sessionManager,
        saveSession: (s) => options.state.saveSession(s),
        protectedSessions: () => options.sessionManager.getProtectedSessions(),
        getConfig: teConfig,
        governor: escalationGovernor,
        // TOPIC-PROFILE-SPEC §9 — the server-side pin consult (in-memory,
        // O(1)). NOT gated by topicProfiles.enabled: honor-on-read covers the
        // escalation arm (§5.2(c) — disabling the feature must not silently
        // flip a "never escalate this topic" into 2x-cost escalation).
        topicProfileConsult: (session) => {
          const tp = options.topicProfile;
          const tg = telegramForSwap;
          if (!tp || !tg) return null;
          const topicId = tg.getTopicForSession(session.tmuxSession);
          if (topicId == null) return null;
          const resolved = tp.resolver.resolve(topicId);
          // Only a PIN counts as the topic baseline (§9 round-4): a model
          // sourced from config defaults is not operator intent — tier:
          // 'default' then falls to FABLE's global default as today.
          const pinned =
            resolved.sources.model === 'profile-pin' || resolved.sources.model === 'profile-tier-pin';
          return {
            suppressEscalation: resolved.escalationOverride === 'suppress',
            baselineModel: pinned ? resolved.model ?? null : null,
          };
        },
        // swap-continuity-antithrash §4.2/Q5 — the model-swap SUBAGENT idle
        // leg. Only consulted when `subagentIdleLeg` is true (concrete default
        // false — dark; graduates on its own rung, spec §10 rung 3a). A
        // missing claudeSessionId is 'absent' (R5-M1: behaves like a failed
        // probe — refuse, never a blind swap under live background subagents).
        subagentLegProbe: (session) => {
          const tracker = options.subagentTracker;
          if (!tracker) return 'indeterminate';
          const id = session.claudeSessionId ?? null;
          if (!id) return 'absent';
          try {
            return tracker.hasActiveSubagents(id) ? 'active' : 'idle';
          } catch {
            return 'indeterminate';
          }
        },
      });
      // §8 mid-run cap monitor — rides BurnDetector's tick (constructed in
      // setupTokenLedgerObservability; the field is read there).
      this.ultraCapMonitor = new UltraSessionCapMonitor({
        ledger: this.tokenLedger,
        listRunningSessions: () => options.sessionManager.listRunningSessions(),
        getConfig: teConfig,
        attention: telegramForSwap
          ? (item) => telegramForSwap.createAttentionItem(item)
          : undefined,
      });
    } catch (err) {
      // @silent-fallback-ok: cascade-isolation — a model-tier init failure must never 503 the server; the feature degrades to no-escalation (default model) and re-attempts on the next boot.
      console.warn('[instar] model-tier escalation init failed (non-fatal):', err);
      this.modelTierSwap = null;
      this.ultraCapMonitor = null;
      this.escalationGovernorRef = null;
      this.escalationHints = null;
    }

    // Dynamic MCP Lifecycle (DYNAMIC-MCP-LIFECYCLE-SPEC) — build the composition
    // service with the host's REAL primitives. Dark by default (the explicit
    // sessions.dynamicMcp.enabled flag; flips to the dev-gate once the full
    // load-on-demand + offload path is complete + the live-as-operator proof
    // passes). Fail-safe: a construction error ⇒ null ⇒ the /mcp/* routes 503.
    // The FULL lifecycle is wired: load (restart via SessionRefresh, isPreapproved
    // via the autonomous registry) AND offload (real heavy-child PID capture via the
    // reaper deps + reap-after-restart; mid-tool-use via the live pane frame).
    const dynamicMcpService = ((): import('../core/DynamicMcpService.js').DynamicMcpService | null => {
      try {
        const tg = options.telegram ?? null;
        const sr = options.sessionRefresh ?? null;
        const stateDir = options.config.stateDir;
        const sm = options.sessionManager;
        const framework = options.config.sessions?.framework ?? 'claude-code';
        // Reaper deps (real ps-based MCP-process listing + tmux pane map + kill),
        // built once and reused for the offload capture-then-reap (C1).
        const reaperDeps = makeMcpProcessReaperDeps({
          sessionManager: sm,
          tmuxPath: options.config.sessions?.tmuxPath ?? 'tmux',
          auditPath: stateDir ? path.join(stateDir, '..', 'logs', 'mcp-reaper-audit.jsonl') : '/dev/null',
        });
        const MAX_HOPS = 12;
        return new DynamicMcpService({
          projectDir: options.config.projectDir,
          enabled: () => options.config.sessions?.dynamicMcp?.enabled === true,
          config: () => options.config.sessions?.dynamicMcp,
          restart: async (topicId: number) => {
            const sessionName = tg?.getSessionForTopic(topicId) ?? null;
            if (!sessionName || !sr) return { ok: false, code: 'not_telegram_bound' };
            const r = await sr.refreshSession({ sessionName, reason: 'dynamic-mcp change' });
            return r.ok ? { ok: true } : { ok: false, code: r.code };
          },
          isPreapproved: (topicId: number) => {
            try { return !!stateDir && activeAutonomousJobs(stateDir).some((j) => String(j.topic) === String(topicId)); }
            catch { return false; } // fail-closed
          },
          captureHeavyPids: (topicId: number, server: string) => {
            try {
              const sessionName = tg?.getSessionForTopic(topicId) ?? null;
              if (!sessionName) return [];
              return captureHeavyMcpPidsForSession({
                sessionName, server,
                procs: reaperDeps.listMcpProcesses(),
                tree: reaperDeps.getProcessTree(),
                paneMap: reaperDeps.getTmuxPaneMap(),
                maxHops: MAX_HOPS,
              });
            } catch { return []; } // fail-safe: capture nothing rather than risk a wrong kill
          },
          reapPids: (pids: number[]) => {
            for (const pid of pids) { try { reaperDeps.killProcess(pid); } catch { /* best-effort reclaim */ } }
          },
          isMidToolUse: (topicId: number) => {
            try {
              const sessionName = tg?.getSessionForTopic(topicId) ?? null;
              if (!sessionName) return null;            // can't resolve ⇒ null ⇒ offload aborts (fail-closed)
              const frame = sm.captureOutput(sessionName, 40);
              if (frame == null) return null;           // can't capture ⇒ fail-closed
              return looksActivelyWorking(frame, framework);
            } catch { return null; }
          },
        });
      } catch { return null; }
    })();

    // Dynamic MCP idle-offload sweep — the automatic "offload a heavy server once
    // it's been idle a while" trigger. Dark + dryRun-first: it only runs when BOTH
    // sessions.dynamicMcp.enabled AND .sweep.enabled, and dryRun defaults true (logs
    // "would offload" without acting). Fail-safe: any construction error ⇒ no sweep.
    try {
      const sweepCfg = options.config.sessions?.dynamicMcp?.sweep;
      const featureEnabled = options.config.sessions?.dynamicMcp?.enabled === true;
      if (dynamicMcpService && featureEnabled && sweepCfg?.enabled === true) {
        const tg = options.telegram ?? null;
        const sm = options.sessionManager;
        const stateDir = options.config.stateDir;
        const framework = options.config.sessions?.framework ?? 'claude-code';
        const keepWarm = new Set(options.config.sessions?.dynamicMcp?.keepWarm ?? []);
        const sweepDeps = makeMcpProcessReaperDeps({
          sessionManager: sm,
          tmuxPath: options.config.sessions?.tmuxPath ?? 'tmux',
          auditPath: stateDir ? path.join(stateDir, '..', 'logs', 'mcp-reaper-audit.jsonl') : '/dev/null',
        });
        const sigToServer = new Map(Object.entries(MCP_SERVER_NAME_TO_SIGNATURE).map(([name, sig]) => [sig, name]));
        const MAX_HOPS = 12;
        const sweep = new McpIdleOffloadSweep(
          {
            listHeavyLiveMcpProcs: (): HeavyLiveMcpProc[] => {
              const procs = sweepDeps.listMcpProcesses();
              const tree = sweepDeps.getProcessTree();
              const paneMap = sweepDeps.getTmuxPaneMap();
              const out: HeavyLiveMcpProc[] = [];
              for (const p of procs) {
                if (!isHeavyMcpSignature(p.signatureId)) continue;
                const sessionName = resolveOwningSession(p.pid, tree, paneMap, MAX_HOPS);
                if (sessionName) out.push({ pid: p.pid, signatureId: p.signatureId, sessionName });
              }
              return out;
            },
            sessionToTopic: (sessionName) => tg?.getTopicForSession(sessionName) ?? null,
            signatureToServer: (sig) => sigToServer.get(sig) ?? null,
            isMidToolUse: (sessionName) => {
              try { const f = sm.captureOutput(sessionName, 40); return f == null ? null : looksActivelyWorking(f, framework); }
              catch { return null; }
            },
            isKeepWarm: (server) => keepWarm.has(server),
            requestOffload: (topicId, server) => dynamicMcpService.requestOffload(topicId, server, { kind: 'agent' }),
            now: () => Date.now(),
            log: (msg) => console.log(msg),
          },
          {
            enabled: true,
            idleOffloadMs: sweepCfg.idleOffloadMs ?? 30 * 60 * 1000,
            dryRun: sweepCfg.dryRun !== false, // default true
          },
        );
        const intervalMs = sweepCfg.intervalMs ?? 5 * 60 * 1000;
        this.mcpIdleOffloadSweepTimer = setInterval(timedTick('AgentServer:mcpIdleOffloadSweepTimer', () => { void sweep.tick().catch(() => undefined); }), intervalMs);
        if (typeof this.mcpIdleOffloadSweepTimer.unref === 'function') this.mcpIdleOffloadSweepTimer.unref();
      }
    } catch { /* sweep is best-effort; a wiring fault never breaks boot */ }

    // Routes
    const autonomousRunOnMachine = options.autonomousRunOnMachine ?? (options.resolvePeerUrls
      ? async (machineId: string, topic: string, timeoutMs = 5_000) => {
          const peer = options.resolvePeerUrls!().find((p) => p.machineId === machineId);
          if (!peer || !peerReadAllowed(peer, '/autonomous/sessions')) throw new Error('no-peer-url');
          const authToken = process.env.INSTAR_AUTH_TOKEN || options.config.authToken || '';
          // Each machine has its own token, so this goes signed between paired machines (poolRouteGet.ts).
          const response = await poolPeerFetch(options.recordRopeResult, peer, '/autonomous/sessions', {
            headers: { Authorization: `Bearer ${authToken}` },
            signal: AbortSignal.timeout(timeoutMs),
          });
          if (!response.ok) throw new Error(`owner-run-probe-${response.status}`);
          const body = await response.json() as { sessions?: Array<{ topic?: string; active?: boolean; paused?: boolean; goal?: string | null; startedAt?: string | null; durationSeconds?: number | null }> };
          if (!Array.isArray(body.sessions)) throw new Error('owner-run-probe-no-list');
          const running = body.sessions.filter((j) => j.active === true && j.paused !== true);
          const job = running.find((j) => String(j.topic) === topic);
          // The signed answer is cleaned of secrets on its way, also inside a number: such a row could be this conversation's.
          if (!job && running.some((j) => String(j.topic).includes('[redacted]'))) throw new Error('owner-run-probe-unreadable-topic');
          if (!job) return null;
          const endMs = job.startedAt && job.durationSeconds != null ? Date.parse(job.startedAt) + job.durationSeconds * 1000 : NaN;
          const remainingMinutes = Number.isFinite(endMs) ? Math.max(0, Math.round((endMs - Date.now()) / 60_000)) : null;
          return { goal: job.goal ?? null, remainingMinutes, runKey: job.startedAt ?? null };
        }
      : null);
    const kickWorkingSetOnMachine = options.kickWorkingSetOnMachine ?? ((machineId: string, topicRef: number | string) => {
      // An app conversation's key resolves to this machine's alias here, and to the target's own on arrival.
      if (machineId === options.meshSelfId) {
        const topic = typeof topicRef === 'number' ? topicRef : options.conversationRegistry?.appAliasFor(topicRef.replace(/^app:/, '')) ?? null;
        if (topic === null) return;
        const coordinator = options.workingSetPullCoordinator;
        if (!coordinator) return;
        void (async () => {
          // Ownership arrives through the replicated journal and can legitimately
          // trail the fenced drain response by more than one heartbeat/cadence.
          // Keep this fire-and-forget retry window long enough to cross that
          // convergence boundary; `not-owner` does not consume the coordinator's
          // reflex rate limit, and every attempt still rechecks ownership before
          // applying bytes.
          for (const delayMs of [250, 750, 1_500, 3_000, 5_000, 10_000, 15_000, 30_000]) {
            await new Promise((resolve) => setTimeout(resolve, delayMs));
            try {
              const result = await coordinator.fetchWorkingSet(topic);
              if (result.scheduled === true || result.skipReason !== 'not-owner') return;
            } catch { /* @silent-fallback-ok — bounded retry continues; the explicit fetch reflex remains available */ }
          }
        })();
        return;
      }
      const peer = options.resolvePeerUrls?.().find((p) => p.machineId === machineId);
      if (!peer) return;
      const authToken = process.env.INSTAR_AUTH_TOKEN || options.config.authToken || '';
      void (async () => {
        for (const delayMs of [250, 750, 1_500, 3_000, 5_000, 10_000, 15_000, 30_000]) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          try {
            const response = await fetch(`${peer.url}/coherence/fetch-working-set`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ topic: topicRef }),
              signal: AbortSignal.timeout(5_000),
            });
            if (!response.ok) continue;
            const result = await response.json() as { scheduled?: boolean; skipReason?: string };
            if (result.scheduled === true || result.skipReason !== 'not-owner') return;
          } catch { /* @silent-fallback-ok — bounded retry continues; final failure leaves the explicit fetch reflex available */ }
        }
      })();
    });
    setMoveAftercare(kickWorkingSetOnMachine);
    setAutonomousRunProbe(autonomousRunOnMachine);
    const resolveWindowFirstUnreceiptedTask = (state: Readonly<import('../core/WindowRunLivenessAuthority.js').WindowRunLivenessDocument>): string | null => {
      const localPath = path.join(options.config.stateDir, 'autonomous', `${state.topicId}.local.md`);
      const content = fs.readFileSync(localPath, 'utf8');
      const used = new Set(state.audit.entries
        .filter(entry => entry.kind === 'work-receipt' && entry.workReceipt)
        .map(entry => entry.workReceipt!.taskRef));
      return selectWindowWorkTask(content, state.autonomousRunId, used);
    };
    const windowRunLivenessAuthority = options.windowRunLivenessAuthority ?? (() => {
      const raw = options.config.monitoring?.windowRunLiveness;
      if (options.config.projectName !== 'echo' || !resolveDevAgentGate(raw?.enabled, options.config)) return null;
      const runStore = new AutonomousRunStore(options.config.stateDir);
      const lifecycleStore = new EchoWindowLedgerStore(options.config.stateDir);
      const telegramConfig = options.config.messaging?.find(entry => entry.type === 'telegram' && entry.enabled);
      const rawTelegramToken = telegramConfig ? (telegramConfig.config as { token?: unknown }).token : undefined;
      const telegramBotToken = typeof rawTelegramToken === 'string' && rawTelegramToken ? rawTelegramToken : null;
      const projectLegacyStatus = (state: Readonly<import('../core/WindowRunLivenessAuthority.js').WindowRunLivenessDocument>, status: import('../core/WindowRunLivenessAuthority.js').WindowRunLivenessStatus, executorId = state.executorId): string => {
        const runStatus = status === 'active' ? 'active' : status === 'preparing' ? 'preparing' : status === 'at-risk' ? 'at-risk' : 'failed';
        const localPath = path.join(options.config.stateDir, 'autonomous', `${state.topicId}.local.md`);
        const currentLocal = fs.readFileSync(localPath, 'utf8');
        if (!currentLocal.startsWith('---\n')) throw new Error('window-run-liveness-local-frontmatter-missing');
        const frontmatterEnd = currentLocal.indexOf('\n---', 4);
        if (frontmatterEnd < 0) throw new Error('window-run-liveness-local-frontmatter-unclosed');
        const currentFrontmatter = currentLocal.slice(0, frontmatterEnd);
        const localBody = currentLocal.slice(frontmatterEnd);
        const replaceLocalField = (content: string, key: string, value: string): string => {
          const expression = new RegExp(`^${key}:.*$`, 'gm');
          const matches = content.match(expression) ?? [];
          if (matches.length > 1) throw new Error(`window-run-liveness-local-${key}-ambiguous`);
          if (matches.length === 1) return content.replace(expression, `${key}: ${value}`);
          const lines = content.split('\n');
          const insertAt = lines[0]?.trim() === '---' ? 1 : 0;
          lines.splice(insertAt, 0, `${key}: ${value}`);
          return lines.join('\n');
        };
        const renderLocal = (active: boolean, projectedStatus: string): string => {
          let nextFrontmatter = replaceLocalField(currentFrontmatter, 'active', active ? 'true' : 'false');
          nextFrontmatter = replaceLocalField(nextFrontmatter, 'session_id', `"${executorId}"`);
          nextFrontmatter = replaceLocalField(nextFrontmatter, 'status', projectedStatus);
          if ((nextFrontmatter.match(/^active:\s*true\s*$/gm) ?? []).length !== (active ? 1 : 0)) throw new Error('window-run-liveness-local-active-verification-failed');
          return nextFrontmatter + localBody;
        };
        const nextLocal = renderLocal(status === 'active', runStatus);
        const inactiveLocal = renderLocal(false, status === 'active' ? 'at-risk' : runStatus);
        const localBytes = Buffer.from(nextLocal, 'utf8');
        const localDigest = createHash('sha256').update(localBytes).digest('hex');
        const markerPath = path.join(options.config.stateDir, 'autonomous', `active-${state.topicId}.json`);
        const markerExists = fs.existsSync(markerPath);
        // For active promotion, validate every target before mutating one. A
        // malformed adapter must leave all compatibility surfaces inactive.
        let currentMarker: Record<string, unknown> | null = null;
        if (markerExists) {
          try {
            currentMarker = JSON.parse(fs.readFileSync(markerPath, 'utf8')) as Record<string, unknown>;
          } catch (error) {
            // Promotion cannot begin with an unreadable target. Demotion may
            // replace malformed JSON with a minimal inactive marker so the
            // canonical local.md revocation is never held hostage by it.
            if (status === 'active') throw error;
            currentMarker = {};
          }
        }
        const renderMarker = (active: boolean, projectedStatus: string): string | null => currentMarker
          ? `${JSON.stringify({ ...currentMarker, active, status: active ? 'running' : projectedStatus, runId: state.autonomousRunId, sessionId: executorId }, null, 2)}\n`
          : null;
        const markerBytes = renderMarker(status === 'active', runStatus);
        const inactiveMarkerBytes = renderMarker(false, status === 'active' ? 'at-risk' : runStatus);
        const writeAtomic = (target: string, bytes: string | Buffer): void => {
          const tmp = `${target}.${process.pid}.${randomUUID()}.tmp`;
          try {
            const fd = fs.openSync(tmp, 'w', 0o600);
            try {
              fs.writeFileSync(fd, bytes);
              fs.fsyncSync(fd);
            } finally {
              fs.closeSync(fd);
            }
            fs.renameSync(tmp, target);
          } finally {
            try { if (fs.existsSync(tmp)) SafeFsExecutor.safeUnlinkSync(tmp, { operation: 'window-run-liveness-projection-atomic-cleanup' }); } catch { /* best-effort temp cleanup */ }
          }
        };

        let run: ReturnType<AutonomousRunStore['projectLiveness']>;
        try {
          if (status === 'active') {
            // The authority has already durably committed green. Compatibility
            // promotion is idempotent and rolls back to inactive on any throw.
            run = runStore.projectLiveness(String(state.topicId), state.autonomousRunId, runStatus, executorId);
            writeAtomic(localPath, localBytes);
            if (markerBytes !== null) writeAtomic(markerPath, markerBytes);
          } else {
            // Revocation order is the inverse: silence the canonical Stop-hook
            // driver and legacy marker before finalizing the run-store status.
            writeAtomic(localPath, localBytes);
            if (markerBytes !== null) writeAtomic(markerPath, markerBytes);
            run = runStore.projectLiveness(String(state.topicId), state.autonomousRunId, runStatus, executorId);
          }
        } catch (error) {
          // Best-effort is insufficient for promotion: explicitly force every
          // writable compatibility surface inactive, then surface the failure
          // so the authority leaves legacyProjection unacknowledged and retries.
          const rollbackErrors: string[] = [];
          try { writeAtomic(localPath, inactiveLocal); } catch (rollback) { rollbackErrors.push(`local:${String(rollback)}`); }
          try { if (inactiveMarkerBytes !== null) writeAtomic(markerPath, inactiveMarkerBytes); } catch (rollback) { rollbackErrors.push(`marker:${String(rollback)}`); }
          try { runStore.projectLiveness(String(state.topicId), state.autonomousRunId, status === 'preparing' ? 'preparing' : 'at-risk', executorId); } catch (rollback) { rollbackErrors.push(`run:${String(rollback)}`); }
          if (rollbackErrors.length > 0) throw new Error(`window-run-liveness-projection-failed:${String(error)};rollback-failed:${rollbackErrors.join('|')}`);
          throw error;
        }
        const markerDigest = markerBytes === null ? null : createHash('sha256').update(markerBytes).digest('hex');
        return createHash('sha256').update(JSON.stringify({ runId: run.runId, status: run.status, executorId: run.sessionId, localDigest, markerDigest })).digest('hex');
      };
      return new WindowRunLivenessAuthority(
        new WindowRunLivenessStore(options.config.stateDir),
        {
          now: () => options.windowLifecycleNow?.() ?? new Date().toISOString(),
          sample: (state) => {
            const now = options.windowLifecycleNow?.() ?? new Date().toISOString();
            const run = runStore.getByPair(String(state.topicId), state.autonomousRunId);
            const ledger = lifecycleStore.load('echo', 'echo-window-lifecycle');
            const boundSession = options.telegram?.getSessionForTopic(state.topicId) ?? null;
            const session = options.sessionManager.listRunningSessions().find(item => item.tmuxSession === state.executorId);
            const sessionBoundToRun = !!session && (run?.sessionId === session.id || run?.sessionId === session.tmuxSession);
            const running = boundSession === state.executorId && sessionBoundToRun && options.sessionManager.isSessionAlive(state.executorId);
            let heartbeatAt: string | null = null;
            if (sessionBoundToRun && session?.claudeSessionId && session.framework) {
              // A pool-routed claude-code executor writes its transcript under its
              // live CLAUDE_CONFIG_DIR, so the heartbeat must be read from THAT home;
              // the default ~/.claude path would report a fresh session as missing.
              const configHome = session.framework === 'claude-code' && typeof options.sessionManager.configHomeForSession === 'function'
                ? options.sessionManager.configHomeForSession(session.tmuxSession)
                : undefined;
              const transcript = options.windowRunLivenessTranscriptPath?.(session) ?? resolveFrameworkTranscriptPath({ framework: session.framework, sessionId: session.claudeSessionId, projectDir: session.cwd ?? options.config.projectDir, ...(configHome ? { configHome } : {}) });
              try {
                if (transcript) heartbeatAt = fs.statSync(transcript).mtime.toISOString();
              } catch { /* absent/unreadable transcript is an honestly missing heartbeat */ }
            }
            const telegramStatus = options.telegram?.getStatus();
            const sampledAtMs = Date.parse(now);
            const adapterDeliveryReachable = !!telegramStatus?.started
              && telegramStatus.fatalReason === null
              && telegramStatus.lastError === null
              && telegramStatus.consecutivePollErrors === 0;
            const lifelineDeliveryReachable = telegramBotToken !== null
              && Number.isFinite(sampledAtMs)
              && telegramLifelinePollIsReachable(options.config.stateDir, telegramBotToken, sampledAtMs);
            const ordinaryRunLifecycle = (typeof options.liveConfig?.get === 'function'
              ? options.liveConfig.get('monitoring.windowRunLiveness.ordinaryRunLifecycle', false)
              : options.config.monitoring?.windowRunLiveness?.ordinaryRunLifecycle) === true;
            return {
              sampledAt: now,
              executor: { id: boundSession, running, heartbeatAt },
              deliveryReachable: adapterDeliveryReachable || lifelineDeliveryReachable,
              work: state.lastWorkReceipt ?? null,
              lifecycle: resolveWindowRunSampleLifecycle({
                state,
                ledger,
                run: run ?? null,
                runIsOpen: !!run && Number.isFinite(sampledAtMs) && runStore.isOpen(run, sampledAtMs),
                ordinaryRunLifecycle,
              }),
            };
          },
          verifyWorkArtifact: (state, request) => {
            const run = runStore.getByPair(String(state.topicId), state.autonomousRunId);
            const authoritativeNow = Date.parse(request.observedAt);
            const runCeiling = run ? Date.parse(run.endAt) : Number.NaN;
            const openBeforeCeiling = !!run
              && Number.isFinite(authoritativeNow)
              && Number.isFinite(runCeiling)
              && authoritativeNow < runCeiling
              && runStore.isOpen(run, authoritativeNow);
            if (!openBeforeCeiling || !run || run.sessionId === undefined) {
              throw new Error('window-run-liveness-run-authority-missing');
            }
            const session = options.sessionManager.listRunningSessions().find(item => item.tmuxSession === state.executorId);
            if (!session || (run.sessionId !== session.id && run.sessionId !== session.tmuxSession)) throw new Error('window-run-liveness-run-executor-mismatch');
            const allowedRoot = fs.realpathSync(run.workDir);
            const projectRoot = fs.realpathSync(options.config.projectDir);
            if (allowedRoot !== projectRoot && !allowedRoot.startsWith(`${projectRoot}${path.sep}`)) throw new Error('window-run-liveness-run-root-not-allowed');
            const requested = path.resolve(allowedRoot, request.artifactRef);
            const resolved = fs.realpathSync(requested);
            if (resolved !== allowedRoot && !resolved.startsWith(`${allowedRoot}${path.sep}`)) throw new Error('window-run-liveness-artifact-outside-run');
            const stat = fs.statSync(resolved);
            if (!stat.isFile() || stat.size > 16 * 1024 * 1024) throw new Error('window-run-liveness-artifact-invalid');
            const taskRef = resolveWindowFirstUnreceiptedTask(state);
            if (!taskRef) throw new Error('window-run-liveness-no-open-unreceipted-task');
            return {
              artifact: path.relative(allowedRoot, resolved) || path.basename(resolved),
              digest: createHash('sha256').update(fs.readFileSync(resolved)).digest('hex'),
              taskRef,
            };
          },
          resolveRecoveryTask: (state) => resolveWindowFirstUnreceiptedTask(state),
          projectStatus: (state, status) => projectLegacyStatus(state, status),
          rebindExecutor: (state, replacementExecutorId) => projectLegacyStatus(state, state.status, replacementExecutorId),
          recover: async ({ attemptId, state, taskRef }) => {
            if (!options.sessionRefresh) return { succeeded: false, detail: 'session-refresh-unavailable', receipt: `unavailable:${attemptId}` };
            const result = await options.sessionRefresh.refreshSession({
              sessionName: state.executorId,
              reason: `window-run-liveness:${attemptId}`,
              followUpPrompt: `Resume Window ${state.windowId} exactly once at server-bound task ${taskRef}. Do not skip or substitute another task.`,
            });
            return windowRunRecoveryResultFromRefresh(attemptId, taskRef, result);
          },
          notifyFailure: async (state, message) => {
            if (!options.telegram) return false;
            const sent = await withNotificationEnvelope(stampNotification(), async () => (options.telegram)!.sendToTopic(state.topicId, message, { provenance: 'automation' }));
            return 'recorded' in sent && sent.recorded ? sent : true;
          },
          notificationAlreadyDelivered: (state, marker) => {
            if (!options.telegram) return false;
            return options.telegram.getTopicHistory(state.topicId, 1_000).some(row => row.fromUser === false && row.text.includes(`[${marker}]`));
          },
        },
        { ...raw, enabled: true },
      );
    })();
    const cadenceRaw = options.config.monitoring?.windowRunLiveness?.cadenceExecutor;
    const windowRunCadenceExecutor = options.windowRunCadenceExecutor ?? (windowRunLivenessAuthority && cadenceRaw?.enabled === true
      ? new WindowRunCadenceExecutor(
        new WindowRunCadenceStore(options.config.stateDir),
        {
          now: () => options.windowLifecycleNow?.() ?? new Date().toISOString(),
          getLiveness: () => windowRunLivenessAuthority.status().state,
          getLivenessAll: () => windowRunLivenessAuthority.status().states,
          canAct: (state) => {
            const registry = options.sessionOwnershipRegistry;
            if (!registry) return options.coordinator?.enabled !== true;
            if (!options.meshSelfId) return false;
            const owner = registry.read(String(state.topicId));
            return owner?.status === 'active' && owner.ownerMachineId === options.meshSelfId;
          },
          resolveFirstUnreceiptedTask: resolveWindowFirstUnreceiptedTask,
          requestCheckpoint: async ({ state, dueAt, taskRef }) => {
            const prompt = `W32 cadence checkpoint is due at ${dueAt}. Continue exactly at server-bound task ${taskRef}; save substantive artifact progress, then submit it to POST /window-run-liveness/work-advance. Narration does not count as a receipt.`;
            const delivered = options.sessionManager.sendInput(state.executorId, prompt);
            return { delivered, receipt: createHash('sha256').update(JSON.stringify({ executorId: state.executorId, dueAt, taskRef, delivered })).digest('hex') };
          },
          signSynthesis: ({ state, reportId, dueAt, bodyHash }) => {
            const identity = JSON.parse(fs.readFileSync(path.join(options.config.stateDir, 'identity.json'), 'utf8')) as { privateKey?: unknown; publicKey?: unknown };
            if (typeof identity.privateKey !== 'string' || typeof identity.publicKey !== 'string') throw new Error('window-run-cadence-signing-key-unavailable');
            return signCadenceReportProducer(cadenceReportProducerPayload({
              windowId: state.windowId, topicId: state.topicId, autonomousRunId: state.autonomousRunId,
              lifecycleRunId: state.lifecycleRunId, reportId, dueAt, bodyHash,
            }), Buffer.from(identity.privateKey, 'base64'), Buffer.from(identity.publicKey, 'base64'));
          },
          findDeliveredSynthesis: ({ topicId, report, expectedText }) => {
            const state = windowRunLivenessAuthority.status(topicId).state;
            if (!state || !report.bodyHash || !report.producerSignature) return null;
            let publicKey: Buffer;
            try {
              const identity = JSON.parse(fs.readFileSync(path.join(options.config.stateDir, 'identity.json'), 'utf8')) as { publicKey?: unknown };
              if (typeof identity.publicKey !== 'string') return null;
              publicKey = Buffer.from(identity.publicKey, 'base64');
            } catch { return null; }
            if (publicKey.length !== 32 || !verifyEd25519(publicKey, cadenceReportProducerPayload({
              windowId: state.windowId, topicId, autonomousRunId: state.autonomousRunId,
              lifecycleRunId: state.lifecycleRunId, reportId: report.reportId, dueAt: report.dueAt, bodyHash: report.bodyHash,
            }), Buffer.from(report.producerSignature, 'base64url'))) return null;
            const row = options.telegram?.getTopicHistory(topicId, 1_000).find(item => item.messageId > 0
              && !item.fromUser && item.forwarded === false && item.provenance === 'automation'
              && item.authorship === 'agent-outbound' && item.text === expectedText);
            return row ? { messageId: row.messageId } : null;
          },
          deliverSynthesis: async ({ state, text, reportId, dueAt }) => {
            if (!options.telegram) throw new Error('window-run-cadence-telegram-unavailable');
            const result = await withNotificationEnvelope(stampNotification(), async () => (options.telegram)!.sendToTopic(state.topicId, text, { provenance: 'automation' }));
            return 'recorded' in result && result.recorded ? result : { messageId: requireTelegramDelivery(result).messageId };
          },
          notifyFailure: async (state, message) => {
            if (!options.telegram) throw new Error('window-run-cadence-telegram-unavailable');
            const result = await withNotificationEnvelope(stampNotification(), async () => (options.telegram)!.sendToTopic(state.topicId, message, { provenance: 'automation' }));
            return 'recorded' in result && result.recorded ? result : { messageId: requireTelegramDelivery(result).messageId };
          },
          findDeliveredFailureNotification: (topicId, notificationId) => {
            const marker = `W32 cadence failure receipt: ${notificationId}`;
            const row = options.telegram?.getTopicHistory(topicId, 1_000).find(item => !item.fromUser
              && item.forwarded === false && item.provenance === 'automation'
              && item.authorship === 'agent-outbound' && item.text.endsWith(marker));
            return row?.messageId ?? null;
          },
        },
        { ...cadenceRaw, enabled: true },
      ) : null);
    const performanceReports = new MobilePerformance(options.config.stateDir);
    const expireReports = () => {
      void performanceReports.expire().catch(() => DegradationReporter.getInstance().noteInMemory({
        feature: 'MobilePerformance', primary: 'Remove app timing reports after thirty days',
        fallback: 'Retry at the next hourly cleanup', reason: 'Could not clean the timing folder',
        impact: 'Older app timing files may remain on disk',
      }));
    };
    expireReports();
    this.performanceExpiry = setInterval(expireReports, 3600000);
    this.performanceExpiry.unref();
    const routeCtx: import('./routes.js').RouteContext = {
      needsChiefOfStaffHeaders: (origin) => ({ [needsOriginHeader]: needsOriginTokens[origin] }),
      currentPolling: options.currentPolling,
      requestStartSnapshot: () => ({ timeOriginMs: performance.timeOrigin, entries: requestStarts.toArray() }),
      plannedRestartLeaseAdmission: options.plannedRestartLeaseAdmission,
      windowLifecycleNow: options.windowLifecycleNow,
      windowRunLivenessAuthority,
      windowRunCadenceExecutor,
      capabilityRegistry: (() => { const r = new CapabilityRegistryReceiver(); setActiveCapabilityRegistryReceiver(r); return r; })(),
      config: options.config,
      sessionManager: options.sessionManager,
      terminateSessionAuthority: options.terminateSessionAuthority,
      state: options.state,
      scheduler: options.scheduler ?? null,
      dynamicMcpService,
      // SelfActionGovernor (unified-self-action-backpressure Increment B):
      // the module-level core — process-global anchored, so this is the SAME
      // instance server boot initialized (or an uninitialized core reporting
      // `initialized: false` honestly on a build that never wired it).
      selfActionGovernor: getSelfActionGovernor(),
      telegram: options.telegram ?? null,
      localAttention: this.localAttention,
      telegramOrigin: options.telegramOrigin ?? null,
      relationships: options.relationships ?? null,
      feedback: options.feedback ?? null,
      dispatches: options.dispatches ?? null,
      updateChecker: options.updateChecker ?? null,
      autoUpdater: options.autoUpdater ?? null,
      autoDispatcher: options.autoDispatcher ?? null,
      quotaTracker: options.quotaTracker ?? null,
      publisher: options.publisher ?? null,
      viewer: options.viewer ?? null,
      documentsReplaceViews: () => this.documentsReplaceViews(),
      publishSystemDocument: (title: string, markdown: string, preferred?: string | null) => this.publishSystemDocument(title, markdown, preferred),
      systemDocumentLink: (id: string) => this.systemDocumentLink(id),
      tunnel: options.tunnel ?? null,
      evolution: options.evolution ?? null,
      undatedActionResurfacer: this.undatedActionResurfacer,
      watchdog: options.watchdog ?? null,
      triageNurse: options.triageNurse ?? null,
      topicMemory: options.topicMemory ?? null,
      feedbackAnomalyDetector: options.feedbackAnomalyDetector ?? null,
      projectMapper: options.projectMapper ?? null,
      cartographerRoots: options.cartographerRoots ?? null,
      cartographer: options.cartographer ?? null,
      coherenceGate: options.coherenceGate ?? null,
      contextHierarchy: options.contextHierarchy ?? null,
      canonicalState: options.canonicalState ?? null,
      operationGate: options.operationGate ?? null,
      sentinel: options.sentinel ?? null,
      adaptiveTrust: options.adaptiveTrust ?? null,
      trustAccountPath: options.trustAccountPath ?? null,
      standingPeerSend: options.standingPeerSend ?? null,
      memoryMonitor: options.memoryMonitor ?? null,
      orphanReaper: options.orphanReaper ?? null,
      coherenceMonitor: options.coherenceMonitor ?? null,
      commitmentTracker: options.commitmentTracker ?? null,
      workQueue: options.workQueue ?? null,
      prHandLease: options.prHandLease ?? null,
      standDownRegistry: options.standDownRegistry ?? null,
      foldHolds: options.foldHolds ?? null,
      contextBudgetSentinel: options.contextBudgetSentinel ?? null,
      contextLayers: options.contextLayers ?? null,
      chunkBuilder: options.chunkBuilder ?? null,
      inboxCatchUp: options.inboxCatchUp ?? null,
      h3Builder: options.h3Builder ?? null,
      standDownAudit: options.standDownAudit ?? null,
      leftoverPractice: options.leftoverPractice ?? null,
      subscriptionPool: options.subscriptionPool ?? null,
      subscriptionLoginLedger: options.subscriptionLoginLedger ?? null,
      subscriptionRelogin: options.subscriptionRelogin ?? null,
      verifyDashboardOperatorSession: (token: string | undefined) => this.verifyDashboardOperatorSession(token),
      verifyEverydayCardProof: (token: string, bearer: string) => this.verifyEverydayCardProof(token, bearer),
      // SEC-002b: scoped dashboard session verify + stream-invalidation registration for SSE/WS.
      dashboardScopedSessionVerify: (token: string | undefined) => this.acceptsDashboardSession(token),
      // SEC-045: FAMILY-liveness for the per-delivery stream re-check (does not over-close on rotation).
      dashboardScopedSessionFamilyLive: (token: string | undefined) =>
        this.knowsDashboardSession(token) && this.dashboardSessionStore.familyLiveForToken(token),
      dashboardScopedSessionOnInvalidated: (token: string, cb: () => void) => this.dashboardSessionStore.onFamilyInvalidated(token, cb),
      conversationGraphDelegationRuntime: options.conversationGraphDelegationRuntime,
      conversationGraphDelegationRemoteRuntime: options.conversationGraphDelegationRemoteRuntime,
      getConversationGraphDelegation: options.getConversationGraphDelegation,
      verifyDesktopOperatorSession: (token: string | undefined) => this.verifyDesktopOperatorSession(token),
      phoneDesktopSessions: this.phoneDesktopSessions,
      ownerApprovedActionStore: this.ownerApprovedActionStore,
      ownerApprovedActionPending: this.ownerApprovedActionPending,
      subscriptionIdentityOracle: options.subscriptionIdentityOracle,
      subscriptionEmailBinding: options.subscriptionEmailBinding,
      subscriptionEmailBarrier: options.subscriptionEmailBarrier,
      accountFollowMePeerViews: options.accountFollowMePeerViews,
      quotaPoller: options.quotaPoller ?? null,
      quotaAwareScheduler: options.quotaAwareScheduler ?? null,
      manualBalanceForecasts: async () => {
        if (!this.quotaPacingLedger || !options.subscriptionPool || !isQuotaPacingEnabled(options.config)) return null;
        const local = await buildLocalSummaries(this.quotaPacingLedger, options.subscriptionPool,
          { machineId: this.meshSelfId ?? 'local', pollIntervalMs: 15 * 60_000, now: Date.now() });
        return local.summaries;
      },
      proactiveSwapMonitor: options.proactiveSwapMonitor,
      usageWallRescue: options.usageWallRescue,
      internalCallLogin: options.internalCallLogin,
      inUseAccountResolver: options.inUseAccountResolver,
      enrollmentWizard: options.enrollmentWizard ?? null,
      accountFollowMeRevocation: options.accountFollowMeRevocation ?? null,
      credentialRepointing: options.credentialRepointing ?? null,
      semanticMemory: options.semanticMemory ?? null,
      activitySentinel: options.activitySentinel ?? null,
      rateLimitSentinel: options.rateLimitSentinel ?? null,
      releaseReadinessSentinel: options.releaseReadinessSentinel ?? null,
      greenPrAutoMerger: options.greenPrAutoMerger ?? null,
      localVerify: options.localVerify ?? null,
      lineSteward: options.lineSteward ?? null,
      localVerifyStatus: options.localVerifyStatus ?? null,
      localVerifyHelper: options.localVerifyHelper ?? null,
      guardLatchStore: options.guardLatchStore ?? null,
      agentStopSurfacer: options.agentStopSurfacer ?? null,
      workingMemory: options.workingMemory ?? null,
      quotaManager: options.quotaManager ?? null,
      messageRouter: options.messageRouter ?? null,
      summarySentinel: options.summarySentinel ?? null,
      spawnManager: options.spawnManager ?? null,
      systemReviewer: options.systemReviewer ?? null,
      capabilityMapper: options.capabilityMapper ?? null,
      selfKnowledgeTree: options.selfKnowledgeTree ?? null,
      coverageAuditor: options.coverageAuditor ?? null,
      topicResumeMap: options.topicResumeMap ?? null,
      topicProfile: options.topicProfile ?? null,
      sessionRefresh: options.sessionRefresh ?? null,
      modelTierSwap: this.modelTierSwap,
      escalationHints: this.escalationHints,
      autonomyManager: options.autonomyManager ?? null,
      trustElevationTracker: options.trustElevationTracker ?? null,
      autonomousEvolution: options.autonomousEvolution ?? null,
      whatsapp: options.whatsapp ?? null,
      slack: options.slack ?? null,
      imessage: options.imessage ?? null,
      messageBridge: options.messageBridge ?? null,
      hookEventReceiver: options.hookEventReceiver ?? null,
      nativeHookIngest: this.nativeHookIngest,
      mobileOwnNames: this.mobilePairing?.ownNames ?? null,
      mobilePairingService: this.mobilePairing,
      worktreeMonitor: options.worktreeMonitor ?? null,
      subagentTracker: options.subagentTracker ?? null,
      instructionsVerifier: options.instructionsVerifier ?? null,
      threadlineRouter: options.threadlineRouter ?? null,
      conversationStore: options.conversationStore,
      threadLog: options.threadLog,
      threadMessageRecorder: options.threadMessageRecorder,
      warrantsReplyGate: options.warrantsReplyGate,
      collaborationSurfacer: options.collaborationSurfacer,
      peerHomebaseRelay: options.peerHomebaseRelay,
      threadResumeMap: options.threadResumeMap ?? null,
      topicLinkageHandler: options.topicLinkageHandler ?? null,
      handshakeManager: options.handshakeManager ?? null,
      threadlineRelayClient: options.threadlineRelayClient ?? null,
      reportTextOutbox: options.reportTextOutbox,
      pairingInvites: options.pairingInvites ?? null,
      agentIdentity: this.agentIdentityRuntime,
      getLastRelayEvent: options.getLastRelayEvent ?? null,
      a2aRelayForward: options.a2aRelayForward ?? null,
      listenerManager: options.listenerManager ?? null,
      a2aDeliveryTracker: options.a2aDeliveryTracker ?? this.a2aDeliveryTracker,
      requiredAck: options.requiredAck ?? null,
      relayVerdictCounters: this.relayVerdictCounters,
      inboundIdLedger: this.inboundIdLedger,
      inboundIdLedgerDaemonDeferred: options.inboundIdLedgerDaemonDeferred ?? null,
      responseReviewGate: options.responseReviewGate ?? null,
      reviewCanaryBattery: options.reviewCanaryBattery ?? null,
      messagingToneGate: options.messagingToneGate ?? null,
      // Live-config READ handle — routes that must honor config flips without
      // a restart (outbound-advisory rollback contract, spec
      // outbound-jargon-filepath-gap §5) read through this. Absent on older
      // callers/tests → consumers fall back to code defaults (feature on).
      liveConfig:
        typeof options.liveConfig?.get === 'function'
          ? { get: options.liveConfig.get.bind(options.liveConfig) }
          : null,
      topicIntentArcCheck: options.topicIntentArcCheck ?? null,
      topicIntentStore: options.topicIntentStore ?? null,
      usherSignalStore: options.usherSignalStore ?? null,
      outboundDedupGate: options.outboundDedupGate ?? null,
      telemetryHeartbeat: options.telemetryHeartbeat ?? null,
      pasteManager: options.pasteManager ?? null,
      wsManager: null, // Set after WebSocket manager is initialized
      featureRegistry: options.featureRegistry ?? null,
      discoveryEvaluator: options.discoveryEvaluator ?? null,
      completionEvaluator: options.completionEvaluator ?? null,
      liveTestGate: options.liveTestGate ?? null,
      liveTestGateMode: options.liveTestGateMode ?? 'dry-run',
      liveTestRunnerCtx: options.liveTestRunnerCtx ?? null,
      unifiedTrust: options.unifiedTrust ?? null,
      threadlineReplyWaiters: options.threadlineReplyWaiters ?? new Map(),
      threadlineMcpHttp: options.threadlineMcpHttp ?? null,
      proxyCoordinator: options.proxyCoordinator ?? null,
      sharedStateLedger: options.sharedStateLedger ?? null,
      ledgerSessionRegistry: options.ledgerSessionRegistry ?? null,
      unjustifiedStopGate: options.unjustifiedStopGate ?? null,
      stopCheckShadowDraw: options.stopCheckShadowDraw,
      // CMT-2538: built here, not in startServer (which sits at tsc's TS2563 limit).
      stopCheckJevFirst: options.stopCheckJevFirst ?? (options.unjustifiedStopGate ? stopCheckJevFirstFor(options) : null),
      stopGateDb: options.stopGateDb ?? null,
      stopNotifier: options.stopNotifier ?? null,
      initiativeTracker: options.initiativeTracker ?? null,
      projectRoundRunner: options.projectRoundRunner ?? null,
      stageTransitionContextDependencies: options.stageTransitionContextDependencies,
      projectDriftChecker: options.projectDriftChecker ?? null,
      machineHeartbeat: options.machineHeartbeat ?? null,
      tokenLedger: this.tokenLedger,
      credentialSweeper: this.credentialSweeper,
      usageRouteDeps: () => this.usageRouteDeps,
      // Zero-spend live codex quota (app-server) for GET /codex/usage. Wired
      // here — the composition root — so tests that build routes with a bare
      // ctx stay rollout-only and never spawn a real `codex` subprocess.
      codexLiveUsageReader: options.codexLiveUsageReader !== undefined
        ? options.codexLiveUsageReader
        : buildCodexLiveUsageReader(this.config.subscriptionPool),
      featureMetricsLedger: this.featureMetricsLedger,
      mobilePerformance: performanceReports,
      appWaits: this.appWaits,
      blockerLifecycleService: this.blockerLifecycleService,
      benchmarkDivergenceAnalyzer: this.benchmarkDivergenceAnalyzer,
      routingPriceAuthority: this.routingPriceAuthority,
      meteredSpendLedger: this.meteredSpendLedger,
      routingSpendCapsStore: this.routingSpendCapsStore,
      meteredSpendGate: this.meteredSpendGate,
      spendPlanStore: this.spendPlanStore,
      moneyLayerEnableSurface: this.moneyLayerEnableSurface,
      moneyLayerAudit: this.moneyLayerAudit,
      geminiPaygGoLive: this.geminiPaygGoLive,
      meteredLaneRuntime: this.meteredLaneRuntime,
      requestSupervisedRestart: (reason: string, requestedBy?: string) => this.requestSupervisedRestart(reason, requestedBy),
      pinAttemptStore: this.pinAttemptStore,
      pinShare: this.pinShare,
      publicPin: this.publicPinHook,
      pinEntryRefusedHere: (req) => dashboardUnlockRefused(Boolean(this.directDesktopAccess), req.secure, req.socket.remoteAddress, req.headers['x-forwarded-proto']),
      providerCostReportStore: this.providerCostReportStore,
      resourceLedger: this.resourceLedger,
      approvalLedger: this.approvalLedger,
      topicOperatorStore: this.topicOperatorStore,
      getAspClassifier: getAspClassifierRef,
      coordination: this.coordination,
      deliveredMandateStore: this.deliveredMandateStore,
      // WS5.2 R4a — operator side: package an issued mandate with the asymmetric issuance signature
      // using THIS machine's Ed25519 identity key + fingerprint (meshSelfId). Null when no mesh
      // identity (single-machine) — the issue-for-machine route then 503s on a remote target.
      packageMandateForDelivery: (() => {
        const pem = options.localSigningKeyPem;
        const selfId = options.meshSelfId;
        if (!pem || !selfId) return null;
        return (mandate: import('../coordination/types.js').CoordinationMandate) => {
          const priv = createPrivateKey(pem);
          return packageMandateForDelivery(mandate, selfId, priv);
        };
      })(),
      deliverMandateToMachine: options.deliverMandateToMachine ?? null,
      // WS5.2 R4a — target side: re-verify a DELIVERED mandate AT POINT OF USE against the operator
      // key recorded at delivery (defense-in-depth; never trust a stored flag). Returns the verified
      // account-follow-me bounds, or null on any failure (fail-closed).
      verifyDeliveredMandate: this.deliveredMandateStore
        ? (mandateId: string) => {
            const record = this.deliveredMandateStore!.get(mandateId);
            if (!record) return null;
            const accept = acceptDeliveredMandate({
              portable: record.portable,
              operatorEd25519PublicKey: record.operatorPublicKeyPem,
              expectedOperatorMachineFingerprint: record.deliveredBy,
            });
            if (!accept.accepted) return null;
            if (accept.mandate.revoked || Date.now() > Date.parse(accept.mandate.expiresAt)) return null;
            const bounds = readFollowMeBounds(accept.mandate);
            if (!bounds) return null;
            return bounds;
          }
        : null,
      consumeDeliveredMandate: this.deliveredMandateStore
        ? (mandateId: string) => !!this.deliveredMandateStore!.consume(mandateId)
        : null,
      authorizationRequests: this.authorizationRequests,
      cutoverReadiness: this.cutoverReadiness,
      inboxDrainer: this.inboxDrainer,
      feedbackProcessing: this.feedbackProcessing,
      feedbackDrain: this.feedbackDrain,
      feedbackDrainPosture: this.feedbackDrainPosture,
      feedbackTriage: this.feedbackTriage,
      feedbackExecute: this.feedbackExecute,
      parallelActivityIndex: this.parallelActivityIndex,
      topicActionNotes: this.topicActionNotes,
      parallelWorkSentinel: this.parallelWorkSentinel,
      frameworkIssueLedger: this.frameworkIssueLedger,
      mentorRunner: this.mentorRunner,
      dashboardInsightEngine: this.dashboardInsightEngine,
      failureLedger: this.failureLedger,
      failureAttributionEngine: this.failureAttributionEngine,
      correctionLedger: this.correctionLedger,
      classReviewStore: this.classReviewStore,
      correctionClassReview: this.correctionClassReview,
      completionClaimVerifier: this.completionClaimVerifier,
      blockerLedger: this.blockerLedger,
      ...desktopRouteAccess(this.directDesktopAccess, options.config.remoteDesktop?.frontMachineId, this.meshSelfId),
      desktopLocked: this.desktopLockedLevers(),
      desktopTargets: () => (options.resolvePeerUrls?.() ?? []).map(peer => peer.machineId),
      desktopLocalDiagnostics: async () => {
        const configured = options.config.remoteDesktop?.enabled === true;
        if (!configured || !this.directDesktopAccess) {
          const bootstrap = process.platform === 'linux'
            ? readWindowsDesktopBootstrapStatus(options.config.stateDir) : null;
          return { configured, targetConstructed: !!this.directDesktopAccess,
            status: configured ? 'target-unavailable' : 'off',
            ...(bootstrap?.state === 'install-failed'
              ? { bootstrapFailure: { phase: bootstrap.phase, code: bootstrap.code } } : {}) };
        }
        try {
          const probe = await this.directDesktopAccess.probe();
          return { configured, targetConstructed: true, status: probe.ready ? 'ready' : 'not-ready',
            screenPermission: probe.screenPermission, inputPermission: probe.inputPermission,
            displayCount: probe.displayCount, sessionActive: probe.sessionActive,
            ...(probe.screenGrant ? { screenGrant: probe.screenGrant, inputGrant: probe.inputGrant } : {}),
            ...(probe.helperSource ? { helperSource: probe.helperSource } : {}),
            ...(probe.helperFallback ? { helperFallback: probe.helperFallback } : {}),
            ...(probe.helperChange ? { helperChange: probe.helperChange,
              permissionStep: desktopProbeUnavailableReason(probe) } : {}),
            // A Windows companion reports its lock under `windows`; the guide reads screenLocked.
            ...(probe.windows?.locked === true ? { screenLocked: true } : {}),
            ...(['consoleSessionPresent', 'onConsole', 'loginDone', 'screenLocked'] as const)
              .reduce((details, key) => {
                if (typeof probe[key] === 'boolean') details[key] = probe[key];
                return details;
              }, {} as Record<string, boolean>) };
        } catch (error) {
          // @silent-fallback-ok — the authenticated diagnostic reports a sanitized probe-error;
          // the target stays unavailable and no grant or frame is emitted.
          const message = error instanceof Error ? error.message : '';
          const safeCode = /^(?:mac|windows)-desktop-[a-z-]+$/.test(message) ? message : 'probe-failed';
          const cause = error instanceof Error ? (error as Error & { cause?: { code?: unknown } }).cause : null;
          const networkCode = typeof cause?.code === 'string'
            && /^(?:ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH)$/.test(cause.code)
            ? cause.code : undefined;
          return { configured, targetConstructed: true, status: 'probe-error', code: safeCode,
            ...(networkCode ? { networkCode } : {}) };
        }
      },
      desktopMeshBroker: this.desktopMeshBroker,
      desktopSetupPeerCall: async (machineId, body) => {
        const peer = options.resolvePeerUrls?.().find(candidate => candidate.machineId === machineId);
        if (!peer || !this.meshSelfId || !options.coordinator?.enabled) {
          throw new Error('desktop-peer-unreachable');
        }
        const key = options.localSigningKeyPem || options.coordinator.managers.identityManager.loadSigningKey();
        // Every rope in order: a dead first rope (e.g. a WSL-internal LAN
        // address) no longer hides a live Tailscale rope. Signed once — a rope
        // is only skipped when the request provably never reached a server.
        const { response } = await signedDesktopPeerFetch({
          machineId, ropes: desktopPeerRopes(peer), path: '/api/desktop/setup',
          selfMachineId: this.meshSelfId, signingKeyPem: key,
          peerPublicKeyPem: peerKeyOrEmpty(() => options.coordinator?.managers.identityManager.getSigningPublicKeyPem(machineId)), body,
          budgetMs: 8_000, connectCheckCapMs: 2_000, record: options.recordRopeResult,
        });
        const raw = await readBoundedText(response, 8_192);
        let parsed: unknown = null;
        try { parsed = JSON.parse(raw); } catch { /* @silent-fallback-ok — handled as an invalid reply just below. */ }
        const reply = (parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}) as Record<string, unknown>;
        if (!response.ok) {
          throw Object.assign(new Error('desktop-setup-refused'), { status: response.status,
            code: typeof reply.code === 'string' && /^[a-z-]{1,32}$/.test(reply.code) ? reply.code : undefined });
        }
        return reply;
      },
      desktopTargetSigningKey: machineId => {
        if (this.directDesktopAccess?.targetInfo().machineId === machineId) {
          return this.directDesktopAccess.targetSigningPublicKey();
        }
        const pem = options.coordinator?.managers.identityManager.getSigningPublicKeyPem(machineId);
        if (!pem) return null;
        try { return createPublicKey(pem).export({ format: 'der', type: 'spki' }).toString('base64'); }
        catch { return null; }
      },
      desktopProbePeer: async machineId => {
        const peer = options.resolvePeerUrls?.().find(candidate => candidate.machineId === machineId);
        if (!peer || !this.meshSelfId || !options.coordinator?.enabled) {
          throw new Error('desktop-peer-unreachable');
        }
        const key = options.localSigningKeyPem || options.coordinator.managers.identityManager.loadSigningKey();
        const body = {};
        const { response } = await signedDesktopPeerFetch({
          machineId, ropes: desktopPeerRopes(peer), path: '/api/desktop/availability',
          selfMachineId: this.meshSelfId, signingKeyPem: key,
          peerPublicKeyPem: peerKeyOrEmpty(() => options.coordinator?.managers.identityManager.getSigningPublicKeyPem(machineId)), body,
          budgetMs: 3_000, connectCheckCapMs: 1_000, record: options.recordRopeResult,
        });
        // The status rides along so the front's log can say why (desktopPeerCheckReason).
        if (!response.ok) throw Object.assign(new Error('desktop-peer-unavailable'), { status: response.status });
        const reader = response.body?.getReader();
        if (!reader) throw new Error('desktop-peer-response-empty');
        const chunks: Uint8Array[] = [];
        let bytes = 0;
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          bytes += value.byteLength;
          // Room for a full readiness reason (DESKTOP_PEER_REASON_MAX characters, some multi-byte).
          if (bytes > 4_096) {
            await reader.cancel();
            throw new Error('desktop-peer-response-bound');
          }
          chunks.push(value);
        }
        const raw = Buffer.concat(chunks.map(chunk => Buffer.from(chunk)), bytes).toString('utf8');
        const result = JSON.parse(raw) as { machineId?: unknown; label?: unknown; ready?: unknown; unavailableReason?: unknown; checkFailure?: unknown };
        if (result.machineId !== machineId || typeof result.label !== 'string' || typeof result.ready !== 'boolean') {
          throw new Error('desktop-peer-identity-mismatch');
        }
        return { machineId, label: result.label.slice(0, 80), ready: result.ready,
          ...(typeof result.unavailableReason === 'string' ? { unavailableReason: result.unavailableReason.slice(0, DESKTOP_PEER_REASON_MAX) } : {}),
          ...(typeof result.checkFailure === 'string' && DESKTOP_CHECK_FAILURE_RE.test(result.checkFailure) ? { checkFailure: result.checkFailure } : {}) };
      },
      selfUnblockRunStore: this.selfUnblockRunStore,
      selfUnblockChecklist: this.selfUnblockChecklist,
      growthMilestoneAnalyst: this.growthMilestoneAnalyst,
      growthDigestPublisher: this.growthDigestPublisher,
      apprenticeshipProgram: this.apprenticeshipProgram,
      apprenticeshipMatrixAcceptance: this.apprenticeshipMatrixAcceptance,
      apprenticeshipCycleStore: this.apprenticeshipCycleStore,
      apprenticeshipPeerCycleReader: options.apprenticeshipPeerCycleReader ?? ((instanceId: string) =>
        readApprenticeshipPeerCycles(instanceId, {
          selfAgent: options.config.projectName,
          listAgents,
          getAgentToken,
        })),
      apprenticeshipCycleSlaMonitor: this.apprenticeshipCycleSlaMonitor,
      geminiCapacityEscalationMonitor: this.geminiCapacityEscalationMonitor,
      sessionReaper: options.sessionReaper ?? null,
      agentWorktreeReaper: options.agentWorktreeReaper ?? null,
      diskSteward: options.diskSteward ?? null,
      heldCopy: options.heldCopy ?? null,
      ownedRepos: options.ownedRepos ?? null,
      projectMomentumUnion: options.projectMomentumUnion ?? null,
      projectMomentumWaitCheck: options.projectMomentumWaitCheck ?? null,
      projectMomentumJudge: options.projectMomentumJudge ?? null,
      projectMomentumChecks: options.projectMomentumChecks ?? null,
      projectMomentumApplyWake: options.projectMomentumApplyWake ?? null,
      projectMomentumOwnerFix: options.projectMomentumOwnerFix ?? null,
      projectMomentumS12bGateOpen: options.projectMomentumS12bGateOpen ?? null,
      ownerRecord: options.ownerRecord ?? null,
      workBoard: options.workBoard ?? null,
      workBoardLate: options.workBoardLate ?? null,
      externalHogSentinel: options.externalHogSentinel ?? null,
      orphanedWorkSentinel: options.orphanedWorkSentinel ?? null,
      mcpProcessReaper: options.mcpProcessReaper ?? null,
      codexArmSessionSweeper: options.codexArmSessionSweeper ?? null,
      geminiLoopRunner: options.geminiLoopRunner ?? null,
      sleepController: options.sleepController ?? null,
      agentActivityState: options.agentActivityState ?? null,
      reapLog: options.reapLog ?? null,
      resumeQueue: options.resumeQueue ?? null,
      resumeDrainer: options.resumeDrainer ?? null,
      // D3 (reaper-open-work-revival-cmt2813): a getter, because a queue that
      // initializes after boot builds the reconciler late; GET
      // /autonomous/liveness and shutdown then see it once it exists.
      get autonomousLivenessReconciler() {
        return options.getAutonomousLivenessReconciler?.() ?? options.autonomousLivenessReconciler ?? null;
      },
      inboxMarkers: options.readMarkers === undefined ? new ConversationReadMarkerStore({ stateDir: this.config.stateDir }) : options.readMarkers,
      ownerNeedsCandidate: options.ownerNeedsCandidate,
      ownerNeedsWithdrawalJournalFor: options.ownerNeedsWithdrawalJournalFor,
      chiefOfStaffLoop: options.chiefOfStaffLoop ?? null,
      groupProjectConfirm: this.groupProjectConfirm,
      projectAppsRuntime: options.projectAppsRuntime,
      projectAppSandbox: options.projectAppSandbox,
      projectAppCustom: options.projectAppCustom,
      projectAppOrigin: this.projectAppOriginDeps,
      chiefOfStaffProtocol: options.chiefOfStaffProtocol ?? null,
      autonomousThroughputFloor: options.autonomousThroughputFloor ?? (globalThis as { __instarAutonomousThroughputFloor?: import('../monitoring/AutonomousThroughputFloor.js').AutonomousThroughputFloor }).__instarAutonomousThroughputFloor ?? null,
      enforcedTerminationStatus: options.enforcedTerminationStatus ?? null,
      promiseStopHolds: options.promiseStopHolds,
      operatorStopRecorder: options.operatorStopRecorder ?? null,
      dropWaitingMessages: options.dropWaitingMessages ?? null,
      stopAllRecorder: options.stopAllRecorder ?? null,
      sleepWakeDetector: options.sleepWakeDetector ?? null,
      telegramBridgeConfig: options.telegramBridgeConfig ?? null,
      telegramBridge: options.telegramBridge ?? null,
      threadlineObservability: options.threadlineObservability ?? null,
      briefDeps: options.briefDeps ?? null,
      taskFlowRegistry: options.taskFlowRegistry ?? null,
      threadlineFlowBridge: options.threadlineFlowBridge ?? null,
      coordinator: options.coordinator ?? null,
      machinePoolRegistry: options.machinePoolRegistry ?? null,
      meshSignedRead: options.meshSignedRead ?? null,
      transcriptCopies: options.transcriptCopies ?? null,
      mutualSshHealth: options.mutualSshHealth ?? (() => {
        if (!resolveDevAgentGate(options.config.multiMachine?.mutualSsh?.enabled, options.config)) return null;
        const live = (globalThis as { __instarMutualSshRuntime?: import('../core/MutualSshRuntime.js').MutualSshRuntime }).__instarMutualSshRuntime;
        if (live) return () => live.status();
        const machineId = options.coordinator?.managers?.identityManager?.hasIdentity()
          ? options.coordinator.managers.identityManager.loadIdentity().machineId
          : `${options.config.projectName}-local`;
        const identity = new MachineSshIdentity(options.config.stateDir, options.config.projectName, machineId).ensure();
        return () => ({
          enabled: true,
          dryRun: options.config.multiMachine?.mutualSsh?.dryRun !== false,
          readinessRequired: options.config.multiMachine?.mutualSsh?.requiredForEmployeeRole === true,
          ready: true,
          enrollmentState: 'ready',
          blockedReasons: [],
          local: { machineId, state: 'identity-ready', clientGeneration: identity.clientGeneration, hostGeneration: identity.hostGeneration },
          pairs: [],
        });
      })(),
      getInboundQueue: options.getInboundQueue ?? null,
      getMachineCoherence: options.getMachineCoherence ?? null,
      getSingleMachineFailoverGap: options.getSingleMachineFailoverGap ?? null,
      getMissingLoginSession: options.getMissingLoginSession ?? null,
      getSessionPoolFailoverRunner: options.getSessionPoolFailoverRunner ?? null,
      sessionPoolPromotionActivation: options.sessionPoolPromotionActivation ?? null,
      meshRpcDispatcher: options.meshRpcDispatcher ?? null,
      identityStore: options.identityStore ?? null,
      identityReannounce: options.identityReannounce ?? null,
      identityRecoveryPrivateKeyAvailable: options.identityRecoveryPrivateKeyAvailable,
      identityChangesPoolReader: options.identityChangesPoolReader,
      observedEndpointTracker: options.observedEndpointTracker ?? null,
      workingSetPullCoordinator: options.workingSetPullCoordinator ?? null,
      workingSetArtifactManager: options.workingSetArtifactManager ?? null,
      orchestratorPoller: options.orchestratorPoller ?? null,
      commitmentReplicaStore: options.commitmentReplicaStore ?? null,
      preferenceReplicaStore: options.preferenceReplicaStore ?? null,
      replicatedRecordEmitter: options.replicatedRecordEmitter ?? null,
      replicatedStoreReconciler: options.replicatedStoreReconciler ?? null,
      conflictStore: options.conflictStore ?? null,
      rollbackUnmerge: options.rollbackUnmerge ?? null,
      droppedOriginRegistry: options.droppedOriginRegistry ?? null,
      preferencesUnionReader: options.preferencesUnionReader ?? null,
      peerOperatorContext: options.peerOperatorContext ?? null,
      otherMachines: options.otherMachines ?? null,
      jevMemoryPicker: options.jevMemoryPicker ?? null,
      forwardCommitmentMutate: options.forwardCommitmentMutate ?? null,
      ordersBridge: options.ordersBridge ?? null,
      sessionOwnershipRegistry: options.sessionOwnershipRegistry ?? null,
      topicPinStore: options.topicPinStore ?? null,
      // Durable conversation identity: the bootstrap's fully-wired instance
      // (workspace source, attention, live kill-switch) takes precedence; the
      // fallback keeps the READ surface alive on any init path that predates
      // the bootstrap wiring (routes are read-only, so a fallback instance can
      // never become a second journal WRITER — eager mint uses the bootstrap
      // instance only). GET /conversations/health must answer 200, not 503.
      conversationRegistry:
        options.conversationRegistry ??
        new ConversationRegistry({
          stateDir: options.config.stateDir,
          machineId: () => 'agent-server',
        }),
      // durable-conversation-identity §7: default-construct the bind-token
      // verifier so the POST /commitments bind gate is alive on EVERY init
      // path — a minted-id bind is fail-closed from day one (the read-only-
      // fallback precedent above). The bootstrap-wired instance takes
      // precedence when present.
      conversationBindAuth:
        options.conversationBindAuth ?? createConversationBindAuth(options.config.stateDir),
      conversationFollowThrough: options.conversationFollowThrough,
      topicPinSkewQuarantine: options.topicPinSkewQuarantine ?? null,
      topicPinFoldView: options.topicPinFoldView ?? null,
      ownershipReconciler: options.ownershipReconciler ?? null,
      staleOwnerEngine: options.staleOwnerEngine ?? null,
      duplicateReconciler: options.duplicateReconciler ?? null,
      ownerDarkLadder: options.ownerDarkLadder ?? null,
      spawnAdmission: options.spawnAdmission ?? null,
      judgmentProvenance: options.judgmentProvenance ?? null,
      leaseHandback: options.leaseHandback ?? null,
      secretSync: options.secretSync ?? null,
      singleEntryProvision: options.singleEntryProvision ?? null,
      ownerRelease: this.ownerRelease,
      ropeHealthMonitor: options.ropeHealthMonitor ?? null,
      writeAdmission: options.writeAdmission ?? null,
      meshSelfId: options.meshSelfId ?? null,
      resolveRouterUrl: options.resolveRouterUrl ?? null,
      sendDrain: options.sendDrain ?? null,
      autonomousRunOnMachine,
      kickWorkingSetOnMachine,
      isOwnerUnroutable: options.isOwnerUnroutable ?? null,
      claimTopicOwnershipOnSpawn: options.claimTopicOwnershipOnSpawn ?? null,
      resolvePeerUrls: options.resolvePeerUrls ?? null,
      guardRegistry: options.guardRegistry ?? null,
      listPoolMachines: options.listPoolMachines ?? null,
      playwrightRegistry: options.playwrightRegistry,
      passkeyRevokeOutbox: options.passkeyRevokeOutbox ?? null,
      passkeyPeerOnline: options.passkeyPeerOnline ?? null,
      passkeyPoolReader: options.passkeyPoolReader ?? null,
      passkeyProofBrowser: options.passkeyProofBrowser ?? null,
      poolLink: options.poolLink ?? null,
      poolPollCache: options.poolPollCache ?? null,
      recordRopeResult: options.recordRopeResult ?? null,
      sessionPoolE2EResultStore: options.sessionPoolE2EResultStore ?? null,
      messageLedger: options.messageLedger ?? null,
      currentInboundByTopic: options.currentInboundByTopic ?? null,
      replyMarkerTransport: options.replyMarkerTransport ?? null,
      // The shared intelligence provider (an IntelligenceRouter when per-component
      // framework routing is wired) — backs GET /intelligence/routing.
      intelligence: options.intelligence ?? null,
      startTime: this.startTime,
    };
    this.routeContext = routeCtx;
    routeCtx.blockerLifecycleService?.setMeasurementReaders({
      targets:()=>readMeasurementTargets(routeCtx),
      decisionCohorts:requests=>this.featureMetricsLedger?.decisionMeasurementCohorts(requests.map(r=>({...r,machineSegment:decisionQualityMachineSegment(this.meshSelfId)})))??null,
    });
    if (this.blockerLifecycleService) {
      this.blockerLifecycleService.registerMaturationProjection('feedback-factory.completed-runs', () => {
        const run = this.feedbackDrain?.service.stats().lastRun;
        if (!run) return null;
        return { value: run.state === 'succeeded' || run.state === 'no-op' ? 1 : 0, samples: 1 };
      });
      // The fleet bar for the drain: the share of finished drain runs in the last 7 days that
      // succeeded, read from the durable run table so it survives restarts (CMT-1613).
      // `ran` is the count of finished runs; the share is a quality bar, so a real 0% reads as a
      // hold rather than as no data.
      this.blockerLifecycleService.registerMaturationProjection('feedback-factory.finished-runs-7d', () => {
        const store = this.feedbackDrain?.store;
        if (!store) return null;
        const { finished } = store.runOutcomes(Date.now() - 7 * 86_400_000);
        return { value: finished, samples: finished };
      });
      this.blockerLifecycleService.registerMaturationProjection('feedback-factory.run-success-share-7d', () => {
        const store = this.feedbackDrain?.store;
        if (!store) return null;
        const { succeeded, finished } = store.runOutcomes(Date.now() - 7 * 86_400_000);
        if (finished === 0) return null;
        return { value: succeeded / finished, samples: finished };
      });
      this.blockerLifecycleService.registerMaturationProjection('autonomous-throughput.observed-runs', () => {
        const runs = routeCtx.autonomousThroughputFloor?.status().runs.length ?? 0;
        return { value: runs, samples: runs };
      });
      this.blockerLifecycleService.registerMaturationProjection('claim-verification.classified-claims', () => {
        const stats = this.completionClaimVerifier?.stats();
        if (!stats) return null;
        return { value: stats.classifiedTurns, samples: stats.candidateTurns };
      });
      this.blockerLifecycleService.registerMaturationProjection('mutual-ssh.ready-peers', () => {
        const status = routeCtx.mutualSshHealth?.() as { pairs?: Array<{ mutual?: boolean }> } | null;
        if (!status?.pairs) return null;
        return { value: status.pairs.filter(pair => pair.mutual === true).length, samples: status.pairs.length };
      });
      this.blockerLifecycleService.registerMaturationProjection('slack-decision-gate.considered-acknowledgments', () => {
        const stats = options.slack?.getAmbientStats();
        if (!stats) return null;
        const channels = stats.channels;
        const reacted = channels.reduce((sum, channel) => sum + (channel.silentByReason.react ?? 0), 0);
        const evaluated = channels.reduce((sum, channel) => sum + channel.evaluated, 0);
        return { value: reacted, samples: evaluated };
      });
      this.blockerLifecycleService.registerMaturationProjection('context-recovery.successful-recoveries', () => {
        const eventPath = path.join(options.config.projectDir, '.instar', 'recovery-events.jsonl');
        let fd: number | null = null;
        try {
          const size = fs.statSync(eventPath).size;
          const length = Math.min(size, 64 * 1024);
          const buffer = Buffer.alloc(length);
          fd = fs.openSync(eventPath, 'r');
          fs.readSync(fd, buffer, 0, length, size - length);
          const rows = buffer.toString('utf8').split('\n').slice(length === size ? 0 : 1).filter(Boolean);
          let samples = 0; let successful = 0;
          for (const line of rows) {
            const row = JSON.parse(line) as { failureType?: string; recovered?: boolean };
            if (row.failureType !== 'context_exhaustion') continue;
            samples++;
            if (row.recovered === true) successful++;
          }
          return { value: successful, samples };
        } catch (error) {
          DegradationReporter.getInstance().report({
            feature: 'blocker-lifecycle.context-recovery-projection',
            primary: 'read the bounded local recovery event tail',
            fallback: 'return no observation so maturation remains HOLD',
            reason: error instanceof Error ? error.message : 'recovery event-log read failed',
            impact: 'context-recovery evidence remains unavailable until a later successful read',
          });
          return null;
        } finally {
          if (fd !== null) try { fs.closeSync(fd); } catch { /* @silent-fallback-ok — read-only descriptor cleanup */ }
        }
      });
      this.blockerLifecycleService.registerMaturationProjection('self-heal-gate.successful-repairs', () => ({
        value: this.feedbackDefaultsSelfHealEvidence.successful, samples: this.feedbackDefaultsSelfHealEvidence.samples,
      }));
    }
    // Native app conversations (docs/specs/mobile-native-conversations.md, increment 1). The gate
    // is read ONCE here, at boot. The bootstrap-wired service (server.ts) takes precedence; on any
    // other init path it is default-constructed over the same registry and request store.
    // With native off this machine still keeps the access log and the locks, because a team may exist on its peers.
    if (this.mobilePairing && !isMobileNativeEnabled(options.config) && options.coordinator?.identity) {
      const signer = loadMachineSigner(options.config.stateDir);
      if (signer) {
        this.mobilePairing.keyLedger = new MobileDeviceKeyLedger({ stateDir: options.config.stateDir, signer, keyLookup: identityKeyLookup(options.config.stateDir) });
        this.startTeamPuller(options);
        this.startDocumentPuller(options);
        options.sessionManager.refuseConfinedSpawns?.();
      }
    }
    if (this.mobilePairing && isMobileNativeEnabled(options.config)) {
      this.mobilePairing.nativeOn = true;
      try {
        let svc = options.appConversations ?? null;
        if (svc) {
          this.mobilePairing.useChatRequests(svc.deps.requests);
        } else {
          const requests = this.mobilePairing.chatRequests();
          if (!requests) throw new Error('the app request record could not be read');
          let dispatch: AppInboundDispatch | null = null;
          const sm = options.sessionManager;
          // The reply relay must be on disk before any app session spawns (boot-time install).
          const relayTemplate = packagedAppReplyRelayTemplate();
          if (relayTemplate) ensureAppReplyRelay({ projectDir: options.config.projectDir, stateDir: options.config.stateDir, template: relayTemplate, claudeCompatibility: fs.existsSync(path.join(options.config.projectDir, '.claude')) });
          // Signed records (§4.6): identity signer, signing-key history lookup, device-key ledger.
          const signer = loadMachineSigner(options.config.stateDir);
          const keyLookup = identityKeyLookup(options.config.stateDir);
          const keyLedger = signer ? new MobileDeviceKeyLedger({ stateDir: options.config.stateDir, signer, keyLookup }) : null;
          svc = new AppConversationService({
            signer, keyLookup, keyLedger,
            // SEC-164 §3.5: a server transcript has its live keys masked before it is stored.
            credentialScrubEnabled: credentialScrubEnabledReader(options.config.projectDir),
            confineStranded: () => { throw new Error('pairing-not-ready'); },
            documentNotes: (key: string) => this.documentNotesFor(`app:${key}`),
            stateDir: options.config.stateDir,
            machineId: () => options.meshSelfId ?? options.coordinator?.identity?.machineId ?? 'local',
            // Refusals name the machine ("Mac Studio is nearly out of disk space"), never "this machine".
            machineName: () => (options.meshSelfId ? verifiedEntityName(options.meshSelfId, options.machinePoolRegistry?.getCapacity(options.meshSelfId)?.nickname) : null),
            registry: routeCtx.conversationRegistry!,
            requests,
            holdsLease: () => (options.coordinator?.enabled ? options.coordinator.holdsLease() : true),
            ownerName: () => appOwnerName(options.config),
            dispatch: () => dispatch,
            killSession: (name) => sm?.killSessionByTmuxName?.(name, { endCommands: true }) === true,
            commandsAfterStop: async (name) => (await sm?.commandsAfterStop?.(name)) ?? null,
            pauseSession: (name) => { sm?.sendKey?.(name, 'Escape'); },
            // A stop ends exactly one conversation: never a queue-wide pause (reaper-open-work-revival D1.1).
            onEmergencyStop: (alias, _scope) => {
              try { options.resumeQueue?.cancelByTopic(alias); } catch { /* @silent-fallback-ok — the stop itself already ran */ }
              try { stopAutonomousTopic(options.config.stateDir, String(alias)); } catch { /* @silent-fallback-ok — best-effort, as on the Telegram path */ }
              try { options.operatorStopRecorder?.(alias); } catch { /* @silent-fallback-ok — the stop record is observability */ }
            },
            mediaMaxStoreBytes: () => options.config.mobilePairing?.native?.media?.maxStoreBytes,
            mediaKeepStoredFiles: () => options.config.mobilePairing?.native?.media?.keepStoredFiles === true,
            attachmentBrowseEnabled: () => options.config.mobilePairing?.native?.attachmentBrowse?.enabled === true,
            // §4.5.1: voice notes the phone did not transcribe use Telegram's transcriber (same provider).
            // The dispatch waits 60 s; the provider call itself may run longer (a late transcript).
            transcribeVoice: (filePath, mediaType, timeoutMs) => transcribeAudioFileDetailed(filePath, { explicit: configuredVoiceProvider(options.config), channel: 'app', mediaType, timeoutMs: timeoutMs ?? VOICE_TRANSCRIBE_PROVIDER_TIMEOUT_MS }),
            voiceProviderName: () => describeVoiceTranscription({ explicit: configuredVoiceProvider(options.config), cachedOnly: true }).active ?? undefined,
            raiseAttention: (item) => { void options.telegram?.createAttentionItem({ id: item.conditionKey, conditionKey: item.conditionKey, title: item.title, summary: item.body, category: 'general', priority: 'NORMAL', sourceContext: 'app-media' }); },
            clearAttention: (conditionKey) => { options.telegram?.clearAttentionCondition({ conditionKey }, 'cleared: the app media store has room again'); },
            reportDegradation: (what, detail) => DegradationReporter.getInstance().report({
              feature: what, primary: 'record and deliver native app conversations', fallback: 'the request was refused or reported outcome-unknown',
              reason: detail, impact: 'An app conversation step needs attention.',
            }),
          });
          const created = svc;
          dispatch = createAppInboundDispatch({
            heldFromAReader: (key, message) => (this.mobilePairing?.heldFrom(key, message).length ?? 0) > 0,
            sessions: sm as unknown as Parameters<typeof createAppInboundDispatch>[0]['sessions'],
            channels: created.channels, store: created.store, stateDir: options.config.stateDir,
            spawnAdmission: () => options.spawnAdmission ?? null,
            relayReady: () => {
              const t = packagedAppReplyRelayTemplate();
              return t ? appReplyRelayReadiness(options.config.stateDir, t) : { ready: false, reason: 'packaged app reply relay template is unavailable' };
            },
            log: (line) => console.log(line),
          });
        }
        // The device-key ledger (§4.6): activation/revocation write it first; at every boot it is
        // reconciled against the device registry in both directions (a crash between the writes).
        const keyLedger = svc.deps.keyLedger ?? null;
        this.mobilePairing.keyLedger = keyLedger;
        this.startTeamPuller(options);
        this.startDocumentPuller(options);
        const teamSvc = this.mobilePairing;
        // The registry, not the dialable list: a peer with no usable address still counts.
        const severalMachines = (): boolean => {
          try { return (options.coordinator?.managers?.identityManager?.getActiveMachines().length ?? 0) > 1 || (options.resolvePeerUrls?.() ?? []).length > 0; } catch { return true; } // @silent-fallback-ok — an unreadable registry stamps, the safe direction
        };
        svc.store.useAccessStamps({
          // Stamped once there could be a reader, and on any agent with peers: a cut-off machine cannot know of a first invite.
          stamp: (ev) => (teamSvc.teamOn() || severalMachines() ? teamSvc.teamLog()?.stampMessage(ev.conversationKey, ev.role) ?? null : null),
          saw: (stamp) => teamSvc.teamLog()?.noteMessage(stamp),
        });
        // People and roles §3.4: who owns each app conversation (undefined ⇒ no such conversation).
        this.mobilePairing.useAppConversationStore(svc.store);
        // Set here on every path: production builds the service before this server exists.
        const pairingForRecovery = this.mobilePairing;
        svc.deps.confineStranded = (key, personKey, deviceId) => {
          if (pairingForRecovery.devices.get(deviceId)?.role === 'team') pairingForRecovery.confineOwnConversation(key, personKey);
        };
        if (keyLedger) {
          try {
            const rec = keyLedger.reconcile(this.mobilePairing.devices);
            if (rec.backfilledActivations + rec.backfilledRevocations + rec.completedRevocations > 0) {
              console.log(`  [device-key-ledger] reconciled: ${rec.backfilledActivations} activation(s), ${rec.backfilledRevocations} revocation(s) backfilled; ${rec.completedRevocations} revocation(s) completed`);
            }
          } catch (err) {
            DegradationReporter.getInstance().report({
              feature: 'MobileDeviceKeyLedger', primary: 'reconcile the device-key ledger with the device registry at boot', fallback: 'the next boot retries',
              reason: err instanceof Error ? err.message : String(err), impact: 'Some signed app messages may read "couldn\'t check" until it is repaired.',
            });
          }
          // Browser devices (dashboard-conversations-browser-device §4.2 step 10): finish or expire
          // approvals a crash interrupted, and resume their effects, now that the ledger is attached.
          try { this.mobilePairing.browser.recoverOnLedgerAttach(); } catch (err) {
            DegradationReporter.getInstance().report({
              feature: 'MobilePairing.browserRecovery', primary: 'finish browser approvals interrupted by a restart', fallback: 'retried from the pairing service tick',
              reason: err instanceof Error ? err.message : String(err), impact: 'A browser approval or its owner notice may finish late.',
            });
          }
        } else {
          DegradationReporter.getInstance().report({
            feature: 'MobileDeviceKeyLedger', primary: 'sign app message receipts and keep the device-key ledger', fallback: 'messages are stored and delivered without a machine receipt',
            reason: 'this machine has no identity key', impact: 'Signed app messages read "couldn\'t check" on this machine.',
          });
        }
        // The "now available" follow-up line of media copied after dispatch (media spec §4.12):
        // typed into the conversation's live session only, never a spawn.
        if (options.sessionManager) {
          svc.setFollowUp(createAppFollowUpInjector({ sessions: options.sessionManager as unknown as Parameters<typeof createAppFollowUpInjector>[0]['sessions'], channels: svc.channels }));
        }
        // Push without Telegram (§4.7): every agent reply appended to an app conversation sends one
        // push through the push service's budgets, folding and dedupe (fanned out to peers).
        const pairing = this.mobilePairing;
        svc.pushHook = (conversationKey, messageId) => { pairing.push?.onAppReply(conversationKey, messageId, svc.replyAsksNothing(conversationKey, messageId)); };
        // Server voice transcripts get the phone transcript's scan (§4.5.1): a dictated pending
        // pairing code declines that pairing, exactly as in a caption or a phone transcript.
        svc.setInboundScan((text) => pairing.scanInbound(text));
        svc.start();
        this.appConversations = svc;
        routeCtx.appConversations = svc;
        if (options.workBoard) {
          // Late-bound real board classification also covers replicas and already-created empty card chats.
          // Built once per event-loop turn: the list route asks once per row, and each ask looped every card.
          let hiddenThisTurn: Set<string> | null = null;
          svc.store.hiddenConversationKeys = () => {
            const board = options.workBoard?.();
            if (!board) {
              if (!workBoardEnabled(options.config)) return new Set<string>();
              throw new Error('work-card-visibility-unavailable');
            }
            if (!hiddenThisTurn) {
              hiddenThisTurn = board.hiddenConversationKeys();
              setImmediate(() => { hiddenThisTurn = null; });
            }
            return hiddenThisTurn;
          };
        }
      } catch (err) {
        DegradationReporter.getInstance().report({
          feature: 'AppConversations', primary: 'native app conversations', fallback: 'the app conversation routes answer 503',
          reason: err instanceof Error ? err.message : String(err), impact: 'The app cannot start or use its own conversations on this machine.',
        });
      }
    }
    routeCtx.recommendedServicesLedger = options.recommendedServicesLedger ?? null;
    routeCtx.reachablePeople = options.reachablePeople ?? null;
    this.startEmail(options, routeCtx);
    this.startReachNotices(options);
    this.startEcosystemIdeas(options, routeCtx);
    this.desktopSetupTarget = new DesktopSetupTarget({
      peerClaimAllowed: resolveDevAgentGate(options.config.remoteDesktop?.guidedSetup?.enabled, options.config),
      stateDir: options.config.stateDir, platform: process.platform, wsl: isWslHost(),
      config: options.config, configuredAtBoot: desktopConfiguredAtBoot,
      diagnostics: () => routeCtx.desktopLocalDiagnostics!(),
      requestPermission: routeCtx.desktopRequestPermission ?? null,
      requestRestart: () => this.requestSupervisedRestart('remote desktop guided setup', 'remote-desktop-setup'),
      // The setup fallback must name the copy a permission request targets, which
      // is the one this host serves right now, kept or installed.
      helperPath: () => (process.platform === 'darwin' ? this.macDesktopHost?.setupHelperPath() ?? macDesktopHelperPath() : null),
      endLiveAccess: () => this.directDesktopAccess?.killSwitch(),
      onPeerEnable: async senderId => {
        const name = verifiedEntityName(senderId, options.listPoolMachines?.().find(peer => peer.machineId === senderId)?.nickname) ?? 'Another paired machine';
        const self = verifiedEntityName(this.meshSelfId ?? '', options.listPoolMachines?.().find(peer => peer.machineId === this.meshSelfId)?.nickname) ?? 'This machine';
        const body = `${name} turned on Remote Desktop for ${self}, after a PIN on its dashboard. If that was not you, turn it off from the Desktop page.`;
        if (!options.telegram) throw new Error('desktop-setup-no-notice-channel');
        await options.telegram.createAttentionItem({
          // One per claim: an open row with the same id would swallow a repeat.
          id: `desktop-setup:peer-enabled:${senderId}:${Date.now()}`, title: `Remote Desktop turned on for ${self}`,
          summary: body, description: body, priority: 'HIGH', category: 'security', sourceContext: 'desktop-setup', source: 'agent',
        } as Parameters<NonNullable<typeof options.telegram>['createAttentionItem']>[0]);
      },
    });
    routeCtx.desktopSetupTarget = this.desktopSetupTarget;
    this.attribution = this.createAttribution(options, routeCtx);
    routeCtx.attribution = this.attribution;
    // Chief of Staff owner pause asks (spec cos-owner-pause-record §3.2): the source floor reads the attribution
    // resolver and the same verified-owner principal the `cos:` button check uses. Bound here because the loop
    // is built before attribution exists; unbound, asks answer `attribution-unavailable`.
    {
      const attribution = this.attribution;
      const cosLoop = options.chiefOfStaffLoop;
      // A stand-in loop (tests) may lack the binder; unbound, pause asks refuse 503 attribution-unavailable.
      if (cosLoop && attribution?.enabled && typeof cosLoop.bindPauseSourceCheck === 'function') {
        cosLoop.bindPauseSourceCheck(async (marker) => {
          const { checkOwnerPauseSource, checkOwnerCommentSource, isCommentMarker } = await import('../core/cosOwnerPauseSource.js');
          if (isCommentMarker(marker)) return checkOwnerCommentSource({ comments: (docId) => this.ownerDocumentComments(docId) }, marker);
          return checkOwnerPauseSource({ resolve: (ref) => attribution.resolve(ref), ownerUid: () => options.telegram?.getVerifiedOwner() ?? null, identity: attribution.identity.map }, marker);
        }, async (conversationKey, since, except) => {
          const topic = /^telegram:(\d+)$/.exec(conversationKey)?.[1];
          const owner = options.telegram?.getVerifiedOwner() ?? null;
          return topic && owner ? attribution.readers.ownerTextsSince(topic, since, String(owner), except) : null;
        });
      }
    }
    const workDiscoveryPrSearch = new ChiefOfStaffPrSearch({
      readToken: () => resolveGitHubToken({ stateDir: this.config.stateDir }),
    });
    routeCtx.chiefOfStaffPrSearch = workDiscoveryPrSearch;
    let workDiscoveryConversationSource: ConversationSearchRouteDeps | null = null;
    this.app.use(createWorkDiscoveryRouter({
      enabled: () => this.config.developmentAgent === true,
      mayReadPrivateWork: (req, res) => {
        if (res.locals.dashboardScopedSession !== true) return false;
        const bearer = req.get('Authorization');
        return !!bearer?.startsWith('Bearer ') && this.acceptsDashboardSession(bearer.slice(7));
      },
      conversationSource: () => workDiscoveryConversationSource,
      configuredMessaging: platform => this.config.messaging.some(adapter => adapter.enabled && adapter.type === platform),
      pullRequestSource: workDiscoveryPrSearch,
    }));
    const routes = createRoutes(routeCtx);
    this.attachWorkBoardRequestGate(options);
    this.attachIntentAlignment(options);
    // sibling-machine-reach: the background holdings cache's timers stop with the server.
    this.siblingHoldingsStop = () => (routes as unknown as { siblingHoldings?: { stop(): void } }).siblingHoldings?.stop();
    this.attribution?.start();
    // Runs the LLM-free check-in reminder pass with no session. The first tick
    // waits one interval: Telegram may not be up yet at this point in boot.
    const checkInReminderTicker = routeCtx.checkInReminderTicker;
    if (checkInReminderTicker) {
      this.checkInReminderTimer = setInterval(timedTick('AgentServer:checkInReminderTimer', () => { void checkInReminderTicker.tick(); }), checkInReminderTicker.status().intervalMs);
      this.checkInReminderTimer.unref?.();
      checkInReminderTicker.setArmed(true);
    }
    // Orders come back: the order pass runs on the server timer, with no session.
    // Each tick re-reads followThrough.enabled; only the lease holder sends.
    const followThroughTicker = routeCtx.orderRuntime?.ticker;
    if (followThroughTicker) {
      this.followThroughTimer = setInterval(timedTick('AgentServer:followThroughTimer', () => { void followThroughTicker.tick(); }), followThroughTicker.status().intervalMs);
      this.followThroughTimer.unref?.();
      followThroughTicker.setArmed(true);
    }
    // The native session screen (docs/specs/mobile-native-session-screen.md): owner-phone requests
    // for GET /sessions/:name/output and POST /sessions/:name/input. Mounted BEFORE the main routes;
    // every non-device request passes straight on to the Bearer handlers there, unchanged.
    if (this.mobilePairing) {
      const pairingForTerminal = this.mobilePairing;
      this.app.use(createMobileSessionTerminalRouter({
        pairing: pairingForTerminal,
        listSessions: () => options.state.listSessions(),
        captureOutputAsync: (tmux, lines) => options.sessionManager.captureOutputAsync(tmux, lines),
        sendInput: (tmux, text) => options.sessionManager.sendInput(tmux, text, undefined, true),
        sendKey: (tmux, key) => options.sessionManager.sendKey(tmux, key),
        allowRemoteInput: () => this.poolStreamAllowRemoteInput,
        // The hop to another machine (docs/specs/mobile-native-session-controls.md). Only a listed peer, with the pool token.
        relayToPeer: async (machineId, method, path, body) => {
          const peer = (routeCtx.resolvePeerUrls?.() ?? []).find((p) => p.machineId === machineId);
          if (!peer) return null;
          try {
            const r = await poolPeerFetch(routeCtx.recordRopeResult ?? undefined, peer, path, {
              method,
              headers: { Authorization: `Bearer ${options.config.authToken}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
              ...(body === undefined ? {} : { body: JSON.stringify(body) }),
              signal: AbortSignal.timeout(method === 'GET' ? 8000 : 30_000),
            });
            return { status: r.status, body: await r.json().catch(() => null) }; // @silent-fallback-ok — an unreadable body is what an older machine's unknown route gives, handled by the caller
          } catch { return null; } // @silent-fallback-ok — not answering is the caller's plain reason
        },
        lookupPeers: async (name) => {
          const peers = routeCtx.resolvePeerUrls?.() ?? [];
          const asked = peers.slice(0, PEER_LOOKUP_MAX);
          const answers: PeerLookup[] = await Promise.all(asked.map(async (p): Promise<PeerLookup> => {
            try {
              const r = await poolPeerFetch(routeCtx.recordRopeResult ?? undefined, p, '/sessions', {
                headers: { Authorization: `Bearer ${options.config.authToken}` },
                signal: AbortSignal.timeout(PEER_LOOKUP_TIMEOUT_MS),
              });
              if (!r.ok) return { machineId: p.machineId, failed: true };
              return { machineId: p.machineId, found: peerRowsMatch(await r.json(), name) };
            } catch { return { machineId: p.machineId, failed: true }; } // @silent-fallback-ok — an unanswered peer makes the location unknown
          }));
          // Peers beyond the ones asked count as unanswered: absence is then never claimed.
          if (peers.length > asked.length) answers.push({ machineId: 'not-asked', failed: true });
          return answers;
        },
        nicknameOf: (id) => routeCtx.machinePoolRegistry?.getCapacity(id)?.nickname ?? null,
        selfNickname: () => {
          const id = routeCtx.meshSelfId ?? this.meshSelfId ?? null;
          return id ? verifiedEntityName(id, routeCtx.machinePoolRegistry?.getCapacity(id)?.nickname) ?? null : null;
        },
        selfMachineId: () => routeCtx.meshSelfId ?? this.meshSelfId ?? null,
        secrets: () => [options.config.authToken, options.config.dashboardPin],
        stateDir: options.config.stateDir,
      }));
    }
    // The per-prompt hook's single request and the delta shadow (context-budget
    // §7.7, Phase 1 S15). Mounted BEFORE the main routes so its history-read
    // observer (candidate re-fetches after an omission) sees /topic/context and
    // /telegram/topics/:id/messages; it only observes and passes them through.
    const promptSeedFetches = new SeedFetchLog();
    const promptLayerFreshness = options.contextLayers && options.topicMemory
      ? (topicId: number) => options.contextLayers!.h1Freshness(topicId, options.topicMemory!)
      : null;
    let reworkMemo: { at: number; value: ReworkBaseline | null } | null = null;
    this.app.use(createPromptContextRoutes({
      stateDir: options.config.stateDir,
      shadowOn: () => !!options.contextLayers,
      deltaSwitchOn: () => options.liveConfig?.get?.<boolean>('contextBudget.deltaHook.enabled', false) === true,
      canary: () => (options.contextBudgetSentinel ? { report: options.contextBudgetSentinel.status().canary } : undefined),
      briefing: (topicId) => {
        if (!options.topicIntentStore) return '';
        // Not recorded as a seed fetch: only the briefing route's own fetches can be the seed's.
        return serveTopicIntentBriefing(options.topicIntentStore, topicId, promptLayerFreshness);
      },
      messages: (topicId, limit) => (options.telegram ? options.telegram.getTopicHistory(topicId, limit) as unknown as Array<Record<string, unknown>> : null),
      seedFetches: promptSeedFetches,
      // The measurement backend's rework rate (S13) is the delta comparison's baseline;
      // synchronous SQLite reads, so one result is reused for 5 minutes.
      rework: () => {
        const at = Date.now();
        if (reworkMemo && at - reworkMemo.at < 300_000) return reworkMemo.value;
        const m = computeOverallRework(this.tokenLedger);
        const value = m ? reworkBaselineOf(m) : null;
        reworkMemo = { at, value };
        return value;
      },
    }));
    this.app.use(routes);
    // The cost surface reads the same live ledgers and scheduler as production
    // routes. A missing ledger is reported in the response, not replaced with
    // synthetic zero usage.
    const jobCostReport = new JobCostReport({
      stateDir: options.config.stateDir,
      machineId: () => this.meshSelfId ?? null,
      runHistory: options.scheduler?.getRunHistory() ?? null,
      tokenLedger: this.tokenLedger,
      featureMetrics: this.featureMetricsLedger,
      jobBodies: () => new Map((options.scheduler?.getJobs() ?? []).map(job => [job.slug, job.body ?? job.execute.value ?? ''])),
    });
    mountJobCostRoutes(this.app, {
      report: jobCostReport,
      resolvePeerUrls: options.resolvePeerUrls,
      authToken: options.config.authToken,
      recordRopeResult: options.recordRopeResult,
    });
    const triageState = options.scheduler
      ? new JobTriageStateStore({ file: path.join(options.config.stateDir, 'state', 'job-triage-state.json') })
      : null;
    const anomalyStore = options.scheduler
      ? new JobAnomalyEpisodeStore({ filePath: JobAnomalyEpisodeStore.defaultPath(options.config.stateDir) })
      : null;
    const triageAuditPath = path.join(options.config.projectDir ?? path.dirname(options.config.stateDir), 'logs', 'job-triage.jsonl');
    const bootJobsConfig = (options.config as typeof options.config & { jobs?: unknown }).jobs;
    const getTriageConfig = buildScriptTriageConfigGetter({
      readLiveJobs: () => routeCtx.liveConfig?.get('jobs', bootJobsConfig) ?? bootJobsConfig,
      developmentAgent: (options.config as { developmentAgent?: boolean }).developmentAgent,
    });
    const fetchTriagePool = options.resolvePeerUrls
      ? createJobTriagePoolFetcher({
          resolvePeerUrls: options.resolvePeerUrls,
          authToken: options.config.authToken,
          recordRopeResult: options.recordRopeResult,
        })
      : undefined;
    let triage: JobResultTriage | null = null;
    if (options.scheduler && triageState) {
      const triageKeyStore = new SecretStore({
        stateDir: options.config.stateDir,
        forceFileKey: options.config.secrets?.forceFileKey,
      });
      triage = new JobResultTriage({
        getConfig: getTriageConfig,
        scheduler: options.scheduler,
        state: triageState,
        machineId: this.meshSelfId ?? null,
        isSingleMachine: () => !options.resolvePeerUrls?.().length,
        readKey: () => {
          const key = triageKeyStore.get('typesafe_api_key');
          return typeof key === 'string' ? key : null;
        },
        auditPath: triageAuditPath,
        anthropicApiKeyPresent: () => !!process.env.ANTHROPIC_API_KEY,
        admissionCheck: () => {
          if (options.state?.readOnly) return 'read-only';
          const decision = options.scheduler!.canRunJob?.('low');
          return decision && decision !== true && !decision.allowed ? (decision.reason ?? 'job-admission') : null;
        },
        poolCooldownCheck: (conditionKey, sinceMs) => poolHasRecentTriageSession(fetchTriagePool, conditionKey, sinceMs),
        raiseAttention: item => {
          void options.telegram?.createAttentionItem({
            id: item.id, conditionKey: item.conditionKey, title: item.title,
            summary: item.body, description: item.body, priority: 'LOW',
            category: 'job', sourceContext: item.source,
          });
        },
        metrics: { record: row => getFeatureMetricsRecorder()?.record(row as never) },
        episodeIdFor: ctx => anomalyStore?.listOpen(ctx.job.slug)
          .find(ep => ctx.parsed.anomalies.some(a => a.kind === ep.reasonId))?.id,
      });
      const activeTriage = triage;
      const backupProvider = buildTriageProviders({ defaultProvider: options.intelligence }).backup;
      const backup = new JobTriageBackupCheck({
        getConfig: getTriageConfig,
        jevAvailable: () => activeTriage.isJevAvailable(),
        tryAcquireBackup: () => activeTriage.tryAcquireBackup(),
        releaseBackup: () => activeTriage.releaseBackup(),
        state: triageState,
        provider: backupProvider,
        listTriageJobs: () => options.scheduler!.listScriptJobs(),
        machineId: this.meshSelfId ?? null,
        requestSession: (job, entry) => activeTriage.spawnForBackupEntry(job, entry),
        raiseAttention: item => {
          void options.telegram?.createAttentionItem({
            id: item.id, conditionKey: item.conditionKey, title: item.title,
            summary: item.body, description: item.body, priority: 'LOW',
            category: 'job', sourceContext: item.source,
          });
        },
        auditPath: triageAuditPath,
      });
      this.jobTriageBackupTimer = setInterval(timedTick('AgentServer:jobTriageBackupTimer', () => {
        void backup.tick().catch(error => console.error('[job-triage-backup] tick failed:', error));
      }), 60_000);
      this.jobTriageBackupTimer.unref?.();
    }
    if (options.scheduler && anomalyStore && options.telegram && options.jobAnomalySendAutomationReply) {
      const telegram = options.telegram;
      const scheduler = options.scheduler;
      const anomalyAudit = new BoundedJsonlAudit({
        file: path.join(options.config.projectDir, 'logs', 'job-anomaly.jsonl'),
      });
      const anomalyPusher = new JobAnomalyPusher({
        store: anomalyStore,
        narrator: new JobAnomalyNarrator({ intelligence: JOB_COST_AUDIT_READY.anomalyNarration ? options.intelligence ?? null : null, audit: anomalyAudit }),
        machineId: this.meshSelfId ?? 'local',
        raiseAttention: item => telegram.createAttentionItem(item),
        clearAttention: (conditionKey, resolution) => telegram.clearAttentionCondition({ conditionKey }, resolution),
        sendAutomationReply: options.jobAnomalySendAutomationReply,
        sendDeterministicTopic: (topicId, message) => withNotificationEnvelope(stampNotification(), async () => (telegram)!.sendToTopic(topicId, message, { provenance: 'automation' })),
        // Old-link guarantee (§3.9b): a job report is a document in the job's own topic while documents replace pages.
        // The link is posted in the job's topic, so the document must live there: when that topic is
        // shared (the agent can't place a document in it) no link is made and the sentence points at the Jobs tab.
        createPrivateView: options.viewer ? (title, markdown, topicId) => {
          if (!this.documentsReplaceViews()) return { id: options.viewer!.create(title, markdown).id };
          if (typeof topicId !== 'number' || !this.documentDepsMemo) return null;
          const doc = publishAsDocument(this.documentDepsMemo, title, markdown, `telegram:${topicId}`, { onlyPreferred: true });
          return doc ? { id: doc.id, url: doc.url } : null;
        } : undefined,
        viewTunnelUrl: viewId => buildViewTunnelUrl(options.tunnel, options.config.authToken, viewId),
        ensureJobTopic: job => scheduler.ensureJobTopic(job),
        requestHealAttempt: ep => triage?.requestHealAttempt({
          episodeId: ep.id, slug: ep.slug, reasons: [ep.reasonId], critical: ep.class === 'critical',
        }) ?? Promise.resolve('disabled'),
        readHealOutcome: episodeId => triage?.settledHealOutcome(episodeId) ?? null,
        triageEnabled: () => getTriageConfig().enabled !== false,
        jobBySlug: slug => scheduler.getJobs().find(job => job.slug === slug),
        audit: anomalyAudit,
      });
      scheduler.addScriptRunObserver({
        onScriptRunCompleted: async ctx => {
          // Episode observation is synchronous. Start triage while narration and
          // Telegram delivery run, with the episode id captured for this run.
          const delivery = anomalyPusher.onScriptRunCompleted(ctx);
          triage?.onScriptRunCompleted(ctx);
          await delivery;
        },
      });
      this.jobAnomalyTimer = setInterval(timedTick('AgentServer:jobAnomalyTimer', () => {
        void anomalyPusher.tick().catch(error => console.error('[job-anomaly] tick failed:', error));
      }), 60_000);
      this.jobAnomalyTimer.unref?.();
    } else if (options.scheduler && triage) {
      options.scheduler.addScriptRunObserver(triage);
    }
    if (options.scheduler && options.telegram) {
      const scheduler = options.scheduler;
      const telegram = options.telegram;
      const canaryMachineId = this.meshSelfId ?? 'local';
      const canaryRunner = new ScriptCanaryRunner({
        scheduler,
        history: scheduler.getRunHistory(),
        machineId: canaryMachineId,
        stateDir: options.config.stateDir,
        logsDir: path.join(options.config.projectDir, 'logs'),
        raiseAttention: item => telegram.createAttentionItem({
          id: item.id, conditionKey: item.conditionKey, title: item.title,
          summary: item.summary, description: item.summary,
          priority: item.priority, sourceContext: item.source, category: item.category,
        }),
        clearAttention: (conditionKey, resolution) => {
          telegram.clearAttentionCondition({ conditionKey }, resolution);
        },
        episodeHarness: (runId, reasons, clock) => {
          const healthJob = scheduler.getJobs().find(job => job.slug === 'health-check');
          if (!healthJob) return { ok: false, failures: ['health-check job is unavailable'] };
          return verifyJobAnomalyEpisodes(healthJob, runId, reasons, clock);
        },
        floorFn: ({ runId, parsed, consecutiveFailures }) => {
          const previous = Array.from({ length: consecutiveFailures }, (_, i) => ({
            runId: `${runId}:prior:${i}`, machineId: canaryMachineId, result: 'failure',
          })) as import('../scheduler/JobRunHistory.js').JobRun[];
          const verdict = evaluateFloor(
            { runId, machineId: canaryMachineId, parsed }, previous, { singleMachine: true },
          );
          return verdict.needsSession ? 'needs_session' : 'routine';
        },
      });
      this.scriptCanaryTimer = setInterval(timedTick('AgentServer:scriptCanaryTimer', () => {
        if (!scheduler.listScriptJobs().some(job => scheduler.scriptRunnersActiveFor(job.slug))) return;
        void canaryRunner.tick().catch(error => {
          // @silent-fallback-ok — this timer logs the failure; the next tick retries the independent canary.
          console.error('[script-canary] tick failed:', error);
        });
      }), 60_000);
      this.scriptCanaryTimer.unref?.();
    }
    mountJobTriageRoutes(this.app, {
      state: () => triageState,
      auditPath: triageAuditPath,
      machineId: this.meshSelfId ?? null,
      enabled: () => jobSupervisionRolloutState(options.config).active,
      fetchPool: fetchTriagePool,
      supervision: () => options.scheduler && !options.scheduler.isReadOnlyStandby()
        ? options.scheduler.getJobSupervisionStore() : null,
      runHistory: () => options.scheduler?.getRunHistory() ?? null,
      supervisionRollout: () => jobSupervisionRolloutState(options.config),
      isScriptRunLive: runId => options.scheduler?.isScriptRunLive(runId) ?? false,
      expectedMachineIds: () => {
        if (!options.scheduler || options.scheduler.isReadOnlyStandby()) return null;
        try {
          const remembered = options.scheduler.getJobSupervisionStore().expectedMachineIds();
          if (remembered === null) return null;
          if (!options.coordinator?.enabled) {
            return Array.from(new Set([...remembered, ...(this.meshSelfId ? [this.meshSelfId] : [])])).sort();
          }
          const registry = options.coordinator.managers.identityManager.loadRegistry();
          const membership = Object.entries(registry.machines).map(([machineId, machine]) =>
            ({ machineId, status: supervisionMembershipStatus(machine) }));
          const current = membership.filter(entry => entry.status === 'active').map(entry => entry.machineId);
          return Array.from(new Set([...remembered, ...current, ...(this.meshSelfId ? [this.meshSelfId] : [])])).sort();
        } catch {
          // @silent-fallback-ok — unknown membership makes pool accuracy unavailable, never complete.
          return null;
        }
      },
    });
    if (options.scheduler) {
      const reconcileSupervision = () => {
        if (options.scheduler!.isReadOnlyStandby()) return;
        try {
          const store = options.scheduler!.getJobSupervisionStore();
          const history = options.scheduler!.getRunHistory().query({ sinceHours: 24, limit: 5000, excludeSideRuns: true });
          store.reconcileHistory(history.runs, Date.now(), runId => options.scheduler!.isScriptRunLive(runId));
          if (options.coordinator?.enabled) {
            try {
              const registry = options.coordinator.managers.identityManager.loadRegistry();
              store.observeMachineMembership(Object.entries(registry.machines)
                .map(([machineId, machine]) => ({ machineId, status: supervisionMembershipStatus(machine) })));
            } catch (error) {
              console.error('[job-supervision] expected-machine roster refresh failed:', error);
            }
          }
          store.expireLeases();
          store.expireRetries();
          if (history.total > history.runs.length) {
            console.error('[job-supervision] census exceeded the bounded reconciliation page');
          }
        } catch (error) {
          console.error('[job-supervision] reconciliation failed:', error);
        }
      };
      reconcileSupervision();
      this.jobSupervisionReconcileTimer = setInterval(timedTick('AgentServer:reconcileSupervision', reconcileSupervision), 30_000);
      this.jobSupervisionReconcileTimer.unref?.();
    }
    if (options.scheduler && !options.scheduler.isReadOnlyStandby()
      && jobSupervisionRolloutState(options.config).active) {
      const keyStore = new SecretStore({ stateDir: options.config.stateDir,
        forceFileKey: options.config.secrets?.forceFileKey });
      const worker = new JobSupervisionWorker({
        store: options.scheduler.getJobSupervisionStore(),
        readJevKey: () => {
          const key = keyStore.get('typesafe_api_key');
          return typeof key === 'string' ? key : null;
        },
        auditReady: () => jobSupervisionRolloutState(options.config).active,
        onAttention: (attemptId, reason) => {
          void options.telegram?.createAttentionItem({
            id: `job-supervision:${attemptId}`, conditionKey: `job-supervision:${attemptId}`,
            title: 'A script result still needs checking',
            summary: `Result ${attemptId} remains open: ${reason}`,
            description: `Result ${attemptId} remains open: ${reason}`,
            priority: 'HIGH', category: 'job', sourceContext: 'job-supervision',
          });
        },
      });
      this.jobSupervisionWorkerTimer = setInterval(timedTick('AgentServer:jobSupervisionWorkerTimer', () => {
        void worker.drain().catch(error => console.error('[job-supervision] worker failed:', error));
      }), 5000);
      this.jobSupervisionWorkerTimer.unref?.();
    }
    const scriptSupervisor = JOB_COST_AUDIT_READY.dailySupervision && options.scheduler && options.intelligence && options.telegram
      ? new ScriptJobSupervisor({
          fetchPoolJobs: async () => {
            const response = await fetch(`http://127.0.0.1:${options.config.port}/jobs?scope=pool`, {
              headers: { Authorization: `Bearer ${options.config.authToken ?? ''}` },
              signal: AbortSignal.timeout(30_000),
            });
            if (!response.ok) throw new Error(`jobs route returned ${response.status}`);
            return await response.json() as PoolJobsView;
          },
          intelligence: options.intelligence,
          machineId: this.meshSelfId ?? 'local',
          logsDir: path.join(options.config.projectDir, 'logs'),
          raiseAttention: item => options.telegram!.createAttentionItem({
            id: item.id, conditionKey: item.conditionKey, title: item.title,
            summary: item.summary, description: item.summary, priority: item.priority,
            category: item.category, sourceContext: item.source,
          }),
          clearAttention: (conditionKey, resolution) => {
            options.telegram!.clearAttentionCondition({ conditionKey }, resolution);
          },
          listOpenConditionKeys: () => options.telegram!.getAttentionItems('OPEN')
            .map(item => item.conditionKey ?? '')
            .filter(key => key.startsWith(SUPERVISION_CONDITION_PREFIX)),
        })
      : null;
    mountScriptSupervisionRoutes(this.app, {
      supervisor: scriptSupervisor,
      enabled: () => {
        const scheduled = options.scheduler?.getJobs().find(job => job.slug === 'script-job-supervisor');
        return !!scheduled?.enabled && !!options.scheduler?.isScriptRunnerJob(scheduled)
          && !!options.scheduler?.scriptRunnersActiveFor(scheduled.slug);
      },
    });
    if (options.config.projectName === 'echo' && routeCtx.windowLifecycleTick) {
      try { routeCtx.windowLifecycleTick(); } catch (error) { /* @silent-fallback-ok — failure is surfaced loudly and the periodic retry remains armed */ console.warn('[window-lifecycle] initial tick failed:', error); }
      this.windowLifecycleTimer = setInterval(timedTick('AgentServer:windowLifecycleTimer', () => { try { routeCtx.windowLifecycleTick?.(); } catch (error) { /* @silent-fallback-ok — failure is surfaced loudly and retried on the next tick */ console.warn('[window-lifecycle] periodic tick failed:', error); } }), 60_000);
      this.windowLifecycleTimer.unref?.();
    }
    if (windowRunLivenessAuthority) {
      const tickWindowRun = async (phase: 'initial' | 'periodic'): Promise<void> => {
        try { await windowRunLivenessAuthority.tick(); } catch (error) { console.warn(`[window-run-liveness] ${phase} tick failed:`, error); }
        try { await windowRunCadenceExecutor?.tick(); } catch (error) { console.warn(`[window-run-cadence] ${phase} tick failed:`, error); }
      };
      void tickWindowRun('initial');
      this.windowRunLivenessTimer = setInterval(timedTick('AgentServer:windowRunLivenessTimer', () => {
        void tickWindowRun('periodic');
      }), 60_000);
      this.windowRunLivenessTimer.unref?.();
    }
    if (options.telegram && options.config.autonomousSessions?.preparingWatchdog?.enabled !== false) {
      const telegram = options.telegram;
      const watchdog = new PreparingRunWatchdog({
        store: new AutonomousRunStore(options.config.stateDir),
        notify: telegramTopicNotifier((topic, text) => withNotificationEnvelope(stampNotification(), async () => (telegram)!.sendToTopic(topic, text, { provenance: 'automation' }))),
        boundRuns: () => (windowRunLivenessAuthority?.status().states ?? [])
          .filter(state => !['stalled', 'failed', 'closed'].includes(state.status))
          .map(state => ({ topicId: String(state.topicId), runId: state.autonomousRunId, boundAt: state.registeredAt })),
      });
      this.preparingRunWatchdog = watchdog;
      this.preparingRunWatchdogTimer = setInterval(timedTick('AgentServer:preparingRunWatchdogTimer', () => {
        void watchdog.tick().catch((error) => console.warn('[preparing-run-watchdog] tick failed:', error));
      }), 60_000);
      this.preparingRunWatchdogTimer.unref?.();
    }
    this.app.use(createThroughputRoutes({ stateDir: options.config.stateDir }));
    // Maturation board (docs/specs/maturation-board.md): read-only, dev-gated; 503 when off.
    this.startMaturationLadder(options, routeCtx);
    this.app.use(createMaturationBoardRoutes({ ...routeCtx, darkFlagRegistry: this.darkFlagRegistry, maturationLadder: () => this.maturationLadder }));
    // Never-Silent Conversation (docs/specs/never-silent-conversation.md §4): 503 while off.
    this.app.use(createNeverSilentRoutes());
    // Instar Documents (docs/specs/instar-document-viewer.md): dev-gated, 503 `documents-off` when off.
    this.app.use(createDocumentRoutes(this.documentRouteDeps(options)));
    // Old-link guarantee backstop (§3.9b): the viewer itself refuses new pages while documents replace them.
    options.viewer?.setNewViewGuard?.(() => this.documentsReplaceViews());
    // Permanent agent links: the agent-facing link builder (docs/specs/permanent-agent-links.md §2b; Bearer).
    this.app.use(createAgentLinkRoutes({
      stateDir: options.config.stateDir,
      enabled: () => (options.liveConfig?.get
        ? options.liveConfig.get<unknown>('agentLinks.enabled', false)
        : (options.config as { agentLinks?: { enabled?: unknown } }).agentLinks?.enabled) === true,
      splitMachines: () => {
        const h = this.agentIdentityRuntime?.coherence.health();
        if (!h || !h.selfDisk) return [];
        return Object.values(h.siblingsPublish)
          .filter((s) => s.status === 'observed' && s.fingerprint !== null && s.fingerprint !== h.selfDisk)
          .map((s) => s.nickname);
      },
    }));
    {
      // The whole dashboard on a computer the owner has linked, after one more yes on the phone (§3.6b).
      // Before the document page, whose /docs/:id/session would take its address.
      const dashboard = new LinkedDashboard({
        pairing: () => this.mobilePairing ?? null, sessions: this.dashboardSessionStore,
        enabled: () => isDocumentsEnabled(options.config) && this.mobilePairing?.browserOn() === true,
        pinMark: () => this.dashboardPinMark(),
      });
      this.app.use(dashboard.routes());
      if (this.mobilePairing) {
        this.mobilePairing.dashboard = dashboard;
        this.mobilePairing.devices.onRevoked = () => { this.dashboardSessionStore.endLostComputers(); dashboard.endLostBrowsers(); };
      }
    }
    // The document page and its device-signed writes (own auth; exempt from the bearer gate in middleware.ts).
    this.app.use(createDocumentPageRoutes(this.documentPageDeps(options)));
    // gemini-payg-metered-lane: POST /intelligence/gemini, /intelligence/gemini/review,
    // GET /intelligence/gemini/status (behind the Bearer middleware; loopback-only inside).
    if (this.geminiPaygLane) this.app.use(this.geminiPaygLane.router);
    // gemini-payg §4/§8/§9: key handoff, proposal, release proof, reduce-only stops, reconciliation.
    if (this.geminiPaygGoLive) this.app.use(this.geminiPaygGoLive.router);
    // Linking a member's computer from their own phone (§3.6a), and that computer's one allowed send.
    {
      const pageDeps = this.documentPageDeps(options);
      this.app.use(createDocumentLinkRoutes({
        config: () => options.config, pairing: () => this.mobilePairing ?? null,
        machineId: () => this.meshSelfId ?? (options as { coordinator?: { identity?: { machineId?: string } | null } }).coordinator?.identity?.machineId ?? null,
        isOwnHost: pageDeps.isOwnHost,
        onConsents: (c) => { if (this.mobilePairing?.dashboard) this.mobilePairing.dashboard.settleApprovals = () => c.sweep(); },
      }));
      setDocumentScopedSend((device, routePath, rawBody) => this.documentScopedSendOk(device, routePath, rawBody));
      // A member's computer joining from the owner's team invite (docs/specs/member-browser-any-computer.md).
      const joinDeps = {
        config: () => options.config, pairing: () => this.mobilePairing ?? null,
        machineId: () => this.meshSelfId ?? (options as { coordinator?: { identity?: { machineId?: string } | null } }).coordinator?.identity?.machineId ?? null,
        writesBlockedBy: () => this.computerWritesBlockedBy(),
        ownerName: () => String((options.config as { threadline?: { ownerName?: string } }).threadline?.ownerName ?? '').trim(),
        notice: {
          raise: (key: string, title: string, text: string) => { void this.raiseReachNotice({ conditionKey: key, title, text }); },
          close: (key: string) => { this.closeAgentNotice(key); },
        },
        addresses: () => this.computerAddresses(),
      };
      this.app.use(createDocumentJoinRoutes(joinDeps));
      // The linked-computer expiry sweep also runs whenever team phones are reconciled (§3.6a item 3).
      if (this.mobilePairing) {
        const svc = this.mobilePairing;
        // The pair page offers "Use this computer instead" only when computers can join here (§3.1 step 2).
        svc.computersCanJoin = () => isDocumentsEnabled(options.config) && svc.browserOn();
        svc.linkedBrowserSweep = () => {
          if (!isDocumentsEnabled(options.config)) return;
          sweepLinkedBrowsers(svc, Date.now());
          // A joined computer's admission finished after a crash, and computers bound to this
          // machine's own address taken over after a rebuild (§3.3.2, §3.5).
          try { reconcileJoinedComputers(svc, joinDeps, Date.now()); } catch (err) { svc.reportTeamFault('Documents.joinReconcile', err); } // @silent-fallback-ok — reported; the next pass retries
          try { this.adoptJoinedComputers(); } catch (err) { svc.reportTeamFault('Documents.joinAdopt', err); } // @silent-fallback-ok — reported; the next pass retries
        };
      }
    }
    // Sync documents between machines whether or not phones are paired (owner-only documents replicate too).
    this.startDocumentPuller(options);
    // Documents that a restored backup brought wait for the first minute of the store, so it opens now.
    if (documentsWanted(options.config.stateDir) && isDocumentsEnabled(options.config)) this.openDocuments(options.config.stateDir);
    this.app.use(createMaturationLadderRoutes({
      enabled: () => (this.maturationLadderOn ? this.maturationLadderOn() : isMaturationLadderEnabled(options.config)),
      ladder: () => this.maturationLadder,
      evidence: () => this.featureEvidenceLog,
    }));
    // Queue pace (docs/specs/queue-pace.md): measure-only ledger + route (on by default, switch
    // read each tick) and the bounded triage tuner (its own explicit flag, dry-run by default).
    this.startQueuePace(options);
    this.app.use(createQueuePaceRoutes({ ...routeCtx, queuePace: () => this.queuePaceLedger }));
    // Skill learning (docs/specs/skill-learning-sentinel.md §3.10): reads for this machine, PIN-gated
    // proposal taps forwarded to the lease holder; 503 until the flag is on AND server.ts binds the sentinel.
    this.app.use(createSkillLearningRoutes({ ...routeCtx, skillLearningSentinel: () => this.skillLearningSentinel }));
    // Quota pacing (docs/specs/quota-pacing-forecast.md): reading history + read-only forecast
    // (dev-gated through subscriptionPool.pacing.enabled; 503 quota-pacing-off when it resolves off).
    this.startQuotaPacing(options);
    this.app.use(createQuotaPacingRoutes({ ...routeCtx, quotaPacing: () => this.quotaPacingLedger }));
    // Slack from the app (§4.9): built only when Slack and the conversation registry exist here.
    const slackBridge = this.mobilePairing && options.slack && routeCtx.conversationRegistry
      ? buildMobileSlackBridge({
        adapter: options.slack,
        registry: routeCtx.conversationRegistry,
        dispatch: () => options.slackInboundDispatch?.() ?? null,
        stopConversation: (routingKey) => {
          const { session, stopped } = stopSlackConversation(routingKey, {
            stateDir: options.config.stateDir,
            sessionFor: (key) => options.slack!.getSessionForChannel(key),
            isAlive: (name) => options.sessionManager.isSessionAlive(name),
            killSession: (name) => options.sessionManager.killSessionByTmuxName(name, { endCommands: true }),
            recordStop: (topicId) => options.operatorStopRecorder?.(topicId),
            dropWaiting: (key) => options.dropWaitingMessages?.(key),
          });
          // The phone has its answer at once; the conversation says so when a command goes on.
          if (session && stopped) {
            const [channel, thread] = routingKey.split(':');
            void Promise.resolve(options.sessionManager.commandsAfterStop?.(session)).then((commands) => {
              const text = commandsLeftSentence(commands);
              return text ? options.slack!.sendToChannel(channel, text, thread ? { thread_ts: thread } : undefined) : undefined;
            }).catch((err) => console.error(`[slack-stop] what still runs could not be said: ${err instanceof Error ? err.message : String(err)}`)); // @silent-fallback-ok — logged; the stop itself is done and answered
          }
          return stopped;
        },
        sendEscape: (session) => { options.sessionManager.sendKey(session, 'Escape'); },
        holdsLease: () => (options.coordinator?.enabled ? options.coordinator.holdsLease() : true),
      })
      : null;
    let ownerPlacedChats:(()=>Promise<ReadonlySet<string>|null>)|null=null;
    let listedChats:(()=>Array<{key:string;title:string|null;lastActivity:string|null}>)|null=null;
    let startOwnedGraphInventory:((runtime:import('./ConversationGraphReplicationRuntime.js').ConversationGraphReplicationRuntime,identity:import('../core/MachineIdentity.js').MachineIdentityManager)=>void)|null=null;
    // Unread (docs/specs/mobile-unread-messages.md): the service over the replicated marker store and the
    // three message sources the list already loads. Built only when server.ts built the store (native
    // chat on and the flag on); `enabled()` is read live so the flag can switch unread off alone.
    if (this.mobilePairing && this.appConversations && options.readMarkers) {
      const mp = this.mobilePairing;
      const appSvc = this.appConversations;
      const telegram = options.telegram;
      this.conversationUnread = new ConversationUnreadService({
        store: options.readMarkers,
        enabled: () => mp.nativeOn && isMobileUnreadEnabled(this.config),
        machineId: () => appSvc.deps.machineId(),
        app: appSvc.store,
        telegram: telegram ? {
          history: (topicId, limit) => telegram.getTopicHistory(topicId, limit) as unknown as TelegramRowLike[],
          version: (topicId) => telegram.getTopicContentVersion(topicId),
          exists: (topicId) => telegramTopicKnown(telegram, topicId),
          newest: typeof telegram.latestTopicEntries === 'function' ? (topicId) => telegram.latestTopicEntries([topicId]).get(topicId) as TelegramRowLike | null | undefined : undefined,
        } : null,
        slack: slackBridge ? slackUnreadSource(() => slackBridge) : null,
        ownerIdentity: () => mp.ownerIdentity(),
        personOfReaderKey: (key) => personOfReaderKey(mp, key),
        readerRemoved: (key) => readerRemovedHere(mp, key),
        mayUse: (person, ref, op) => mp.mayUse(person, ref, op ?? 'read'),
        mayReadMessage: (person, key, m) => mp.mayReadStored(person, key, m),
        peers: () => routeCtx.resolvePeerUrls?.() ?? [],
        peerAllowlist: () => (options.config.multiMachine as { peerUrlAllowlist?: string[] } | undefined)?.peerUrlAllowlist,
        authToken: () => this.config.authToken ?? '',
        recordRope: routeCtx.recordRopeResult ?? undefined,
        hlcNowMs: options.readMarkersHlcNowMs,
        report: (what, detail) => DegradationReporter.getInstance().report({
          feature: what, primary: 'unread counts and read markers for app conversations',
          fallback: 'a count reads unknown or a marker is shared later', reason: detail, impact: 'An unread count in the app may lag.',
        }),
      });
      routeCtx.conversationUnread = this.conversationUnread;
    }
    if (this.mobilePairing) {
      this.app.use(createMobileSlackRouter({
        working: conv => chatWorking(routeCtx, () => options.slack?.getSessionForChannel(
          conv.threadTs ? `${conv.channelId}:${conv.threadTs}` : conv.channelId)),
        unread: this.conversationUnread,
        config: options.config, pairing: this.mobilePairing, service: this.appConversations,
        slack: slackBridge ? () => slackBridge : null, sentinel: options.sentinel ?? null,
        // The same machine id the conversation list puts on its rows.
        machineId: () => this.appConversations?.deps.machineId() ?? 'local',
        holderRead: buildSlackHolderRead({
          peers: () => routeCtx.resolvePeerUrls?.() ?? [],
          allowlist: () => (options.config.multiMachine as { peerUrlAllowlist?: string[] } | undefined)?.peerUrlAllowlist,
          token: () => options.config.authToken,
          selfMachineId: () => this.appConversations?.deps.machineId() ?? 'local',
          record: routeCtx.recordRopeResult ?? undefined,
        }),
        originDisplay: () => currentAgentDisplay({ liveConfig: routeCtx.liveConfig, config: options.config as unknown as Record<string, unknown> }),
      }));
      const connection = this.appConversations ? options.historyAcquisitionConnection : undefined;
      let historyAcquisition: HistoryAcquisitionChat;
      try {
        const previous = path.join(options.config.stateDir, 'history-acquisition', 'jobs.sqlite');
        if (connection || fs.lstatSync(previous, {throwIfNoEntry:false})) {
          // A withdrawn connection still gets local expiry and deletion. Its worker cannot
          // perform browser/mail actions or publish notices, or accept a new chat action.
          this.historyAcquisitionWorker = new HistoryAcquisitionWorker({
            stateDir:options.config.stateDir,
            connection:connection ?? {available:() => [], accounts:() => [], delivery:() => undefined},
            authorized:chat => !!connection && historyAcquisition.authorized(chat),
          });
        }
      } catch {
        DegradationReporter.getInstance().report({feature:'HistoryAcquisition.worker',primary:'Open the history acquisition worker',
          fallback:'Keep the existing-file import available',reason:'acquisition-worker-unavailable',
          impact:'Automatic history acquisition stays unavailable on this machine',internalOnly:true});
      }
      historyAcquisition = new HistoryAcquisitionChat(this.mobilePairing, this.appConversations, connection ? this.historyAcquisitionWorker : null);
      this.app.use(historyAcquisition.router());
      this.historyAcquisitionWorker?.startPolling(notice => historyAcquisition.publish(notice), !connection);
      this.conversationListPins = options.conversationListPins !== undefined ? options.conversationListPins
        : (this.appConversations ? new ConversationListPinStore({ stateDir: options.config.stateDir }) : null);
      const conversationFlatDeps: import('./mobileConversationRoutes.js').MobileConversationRouteDeps = {
        working: key => chatWorking(routeCtx, () => this.appConversations?.serves(key) ? this.appConversations.sessionFor(key) : null),
        workingPeer: key => this.appConversations?.serves(key) ? null :
          routeCtx.sessionOwnershipRegistry?.ownerOf(`app:${key}`) ?? routeCtx.coordinator?.getSyncStatus().leaseHolder ?? null,
        historyAcquisition,
        catchUp: () => options.inboxCatchUp?.available() === true,
        unread: this.conversationUnread,
        projectRowsBeside: () => options.liveConfig?.get?.<unknown>('mobilePairing.native.projectRows.enabled', true) !== false,
        foldedTopics: () => options.liveConfig?.get?.<unknown>('mobilePairing.native.foldedTopics.enabled', true) !== false,
        foldedTopicsReader: (read) => { routeCtx.foldedTopics = read; },
        topicsKeptOpen: options.telegram ? async () => {
          const board = options.workBoard?.();
          return topicsKeptOpen({
            notices: options.telegram!.getAttentionItems().map((n) => ({ open: isOpenAttentionStatus(n.status), topicId: n.topicId, contextTopicIds: n.contextTopicIds })),
            promises: options.commitmentTracker?.getActive() ?? [],
            cards: board ? board.svc.cardIds().flatMap((id) => { const v = board.svc.view(id); return v ? [{ status: v.status, conversationKey: v.card.source?.conversationKey ?? null }] : []; })
              : options.workBoard && workBoardEnabled(options.config) ? null : [],
            placedByOwner: await ownerPlacedChats?.() ?? null,
          });
        } : undefined,
        // Conversation-list pins: server.ts builds it replicated; a server built without it keeps pins on this machine only.
        listPins: this.conversationListPins,
        slackConversations: slackBridge ? () => (slackOwnerUserId(options.config) ? slackListRows(slackBridge) : null) : undefined,
        config: options.config, pairing: this.mobilePairing, service: this.appConversations,
        // SEC-164 §4.5: the removed-key notice, built by createRoutes (it holds Secret Drop).
        credentialNotice: (input) => routeCtx.appCredentialNotice?.(input),
        mediaEnabled: isMobileMediaEnabled(options.config),
        machineId: () => this.appConversations?.deps.machineId() ?? 'local',
        sentinel: options.sentinel ?? null,
        // `?scope=pool` on the list and browse reads (§4.8): the same peer fan-out other pool reads use.
        pool: routeCtx,
        originDisplay: () => currentAgentDisplay({ liveConfig: routeCtx.liveConfig, config: options.config as unknown as Record<string, unknown> }),
        creationHierarchySource: () => {
          const snapshot = options.chiefOfStaffLoop?.creationPlacementSnapshot();
          const evidence = options.workBoard?.()?.creationEvidenceSnapshot();
          const registry = options.conversationRegistry;
          const telegramTopicIds = new Set(options.telegram?.getAllTopicMappings().map(m => m.topicId) ?? []);
          const slackVisibleIds = new Set(slackBridge && slackOwnerUserId(options.config) ? slackListRows(slackBridge).map(row => row.id) : []);
          return {
            version: JSON.stringify([[...telegramTopicIds].sort((a, b) => a - b), [...slackVisibleIds].sort((a, b) => a - b), snapshot?.version ?? 'unavailable', evidence?.version ?? 'unavailable', evidence?.complete === true, registry?.creationIdentityVersion() ?? 'unavailable']),
            complete: snapshot?.complete === true,
            parents: snapshot?.parents ?? new Map<string, string | null>(),
            confirmedProjects: snapshot?.confirmedProjects ?? new Set<string>(),
            cardEvidence: evidence?.complete ? evidence.items : [],
            resolveRef: (raw: string, originMachineId?: string): string | null => {
              const app = /^(?:app:)?([0-9a-f]{8}-[0-9a-f-]{27})$/i.exec(raw);
              if (app) return this.appConversations?.liveConversation(app[1].toLowerCase()) ? `app:${app[1].toLowerCase()}` : null;
              const topic = /^telegram:([1-9]\d*)$/.exec(raw);
              if (topic) return telegramTopicIds.has(Number(topic[1])) ? raw : null;
              const alias = /^slack:([^:]+):(-\d+)$/.exec(raw);
              if (alias) {
                if (!originMachineId || alias[1] !== originMachineId || alias[1] !== this.appConversations?.deps.machineId()) return null;
                const resolved = registry?.resolve(Number(alias[2]));
                return resolved?.platform === 'slack' && slackVisibleIds.has(resolved.id) ? resolved.key : null;
              }
              const resolved = registry?.resolveByKey(raw);
              return resolved?.platform === 'slack' && slackVisibleIds.has(resolved.id) ? resolved.key : null;
            },
          };
        },
        // Chief of Staff §1.4: the pinned conversation + tree for owner-role callers; absent where the feature is off.
        chiefOfStaffCheckIn: options.chiefOfStaffLoop ? (principal: string) => options.chiefOfStaffLoop!.checkIn({ renewedVia: 'app', principal }) : undefined,
        chiefOfStaff: options.chiefOfStaffLoop ? () => {
          const loop = options.chiefOfStaffLoop!;
          const t = this.state.get<number>('chief-of-staff-topic');
          const parents = new Map<string, string | null>();
          const importKinds = new Map<string, unknown>(), noPersonFound = new Map<string, string>();
          for (const [k, n] of loop.tree()) {
            parents.set(k, n.parentConversationKey);
            if (n.importKind !== undefined) importKinds.set(k, n.importKind);
            if (n.noPersonFound) noPersonFound.set(k, n.noPersonFound.checkedAt);
          }
          return { pinnedKey: typeof t === 'number' && t > 1 ? `telegram:${t}` : null, parents, importKinds, noPersonFound };
        } : undefined,
        // The projects the Work page takes from the project records, paused ones too, for the row's project.
        recordedProjects: () => {
          const chief = this.state.get<number>('chief-of-staff-topic');
          const records = readRegistryTopics({ tracker: options.initiativeTracker ?? null, topicName: () => null, otherMachine: () => false,
            chiefOfStaffTopicId: typeof chief === 'number' ? chief : null,
            closedProjects: () => options.chiefOfStaffLoop?.closedProjectTimes?.() ?? new Map() });
          return records.couldNotCheck.length ? null : { keys: new Set(records.topics.map(row => row.conversationKey)), partOf: records.partOf ?? new Map() };
        },
        attentionTopics: options.telegram ? () => ({
          current: this.state.get<number>('agent-attention-topic'),
          earlier: this.state.get<unknown>('agent-attention-history'),
        }) : undefined,
        telegramLeader: () => this.mobilePairing?.holdsLease() === true,
        telegramHumanHistory: options.telegram?.humanTopicHistory,
        telegramHuman: (id) => options.telegram?.topicHasHuman?.(id) === true,
        telegramHistoryScan: () => options.telegram?.topicHistoryScan?.() ?? null,
        // The chats a session here works in now, and this machine's own Lifeline chat; null when that cannot be read.
        telegramInUse: options.telegram ? () => {
          const tg = options.telegram!, lifeline = tg.getLifelineTopicId?.();
          try {
            const sessions = this.state.listSessions({ status: 'running' }); // the record alone: no question to tmux per list
            const used = runningTopicIds(sessions, name => tg.getTopicForSession?.(name));
            for (const s of sessions) if (s.telegramTopicId !== undefined) used.add(s.telegramTopicId);
            if (lifeline !== undefined) used.add(lifeline);
            return used;
          } catch { return null; } // @silent-fallback-ok: without the list nothing is folded.
        } : undefined,
        // Topics with a fixed duty and the projects of the Work registry are never agent work. Read once per list.
        telegramFixedTopic: options.telegram ? () => {
          try {
            const chief = this.state.get<number>('chief-of-staff-topic');
            const reserved = new Set([chief, this.state.get<number>('agent-attention-topic'),
              this.state.get<number>('agent-updates-topic'), options.telegram!.getLifelineTopicId?.()]);
            const earlier = this.state.get<unknown>('agent-attention-history');
            if (earlier != null && !Array.isArray(earlier)) return null;
            if (Array.isArray(earlier)) for (const item of earlier) {
              if (!Number.isSafeInteger(item?.topicId)) return null;
              reserved.add(item.topicId);
            }
            const registry = readRegistryTopics({ tracker: options.initiativeTracker ?? null,
              topicName: () => null, otherMachine: () => false,
              chiefOfStaffTopicId: typeof chief === 'number' ? chief : null, closedProjects: () => new Map() });
            if (registry.couldNotCheck.length) return null;
            const projects = new Set(registry.topics.map(row => row.conversationKey));
            return (id) => reserved.has(id) || projects.has(`telegram:${id}`);
          } catch {
            // @silent-fallback-ok: an unavailable list keeps all Telegram chats visible.
            return null;
          }
        } : undefined,
        telegramAgentWork: options.telegram ? () => {
          const tg = options.telegram!;
          const fixed = typeof tg.topicWorkEvidence === 'function' ? conversationFlatDeps.telegramFixedTopic!() : null;
          return fixed && ((id, at) => id > 1 && !fixed(id) && tg.topicWorkEvidence(id, at));
        } : undefined,
        telegramTopics: options.telegram ? () => {
          const mappings = options.telegram!.getAllTopicMappings();
          // Previews read only the tail cache or the background index, never the log itself: a
          // per-topic getTopicHistory here scanned the whole log once per cold topic on the
          // request path (2026-11-27 Laptop stall). A topic not indexed yet shows no preview.
          const tg = options.telegram!;
          const latest = typeof tg.latestTopicEntries === 'function' ? tg.latestTopicEntries(mappings.map((m) => m.topicId)) : null;
          const rows = mappings.map((m) => {
          // An adapter without the index (test doubles) keeps the old per-topic read.
          const last = latest ? latest.get(m.topicId) ?? undefined : tg.getTopicHistory(m.topicId, 1)[0];
          return { topicId: m.topicId, topicName: verifiedEntityName(m.topicId, m.topicName), lastActivity: last?.timestamp ?? null, lastPreview: typeof last?.text === 'string' ? deviceTextForRow(last.text).slice(0, 140) : null };
          });
          const unknown = latest ? [...latest.values()].some((v) => v === undefined) : false;
          return unknown ? Object.assign(rows, { partial: true as const }) : rows;
        } : undefined,
      };
      this.app.use(createMobileConversationRouter(conversationFlatDeps));
      listedChats = () => {
        const chats: Array<{ key: string; title: string | null; lastActivity: string | null }> = [];
        for (let cursor: string | null = null; ;) {
          const page = localConversationListPage(conversationFlatDeps, 500, cursor);
          for (const row of page.rows) chats.push({ key: conversationSortKey(row), title: row.title, lastActivity: row.lastActivity });
          const last = page.rows[page.rows.length - 1];
          if (!page.more || !last) return chats;
          cursor = listCursorFor(last);
        }
      };
      // Keyword and meaning search over conversations (docs/specs/conversation-search.md): the same callers and visibility as the list.
      const searchDeps: ConversationSearchRouteDeps = {
        config: options.config, pairing: this.mobilePairing, service: this.appConversations,
        machineId: conversationFlatDeps.machineId,
        topicMemory: () => options.topicMemory ?? null,
        telegramTopics: options.telegram ? () => options.telegram!.getAllTopicMappings().map((m) => ({ topicId: m.topicId, topicName: verifiedEntityName(m.topicId, m.topicName) })) : undefined,
        telegramHistoryId: options.telegram ? (topicId, nativeId, fromUser) => {
          const row = options.telegram!.getTopicHistory(topicId, 500).find((r) => r.messageId === nativeId && !!r.fromUser === fromUser);
          return row ? telegramRowId(row) : null;
        } : undefined,
        slack: slackBridge ? () => (slackOwnerUserId(options.config) ? {
          conversations: () => slackListRows(slackBridge).map((c) => ({ id: c.id, title: c.title })),
          history: (id, limit) => { const conv = slackBridge.resolve(id); return conv ? slackBridge.history(conv, limit) : []; },
        } : null) : undefined,
        pool: routeCtx,
      };
      // Meaning search (§4): a machine-local message embedding index fed in the background with the
      // shared local model (the one SemanticMemory loads at boot); off with search.meaning.enabled: false.
      const embedder = options.conversationEmbedder ?? options.semanticMemory?.getEmbeddingProvider() ?? null;
      if (this.appConversations && embedder) {
        const index = new ConversationEmbeddingIndex({ dbPath: path.join(options.config.stateDir, 'state', 'conversation-embeddings.db'), dimensions: embedder.dimensions });
        try {
          index.open(embedder);
          const feeder = new ConversationEmbeddingFeeder({
            index, embedder: () => embedder, sources: () => conversationIndexSources(searchDeps),
            enabled: () => !!this.mobilePairing?.enabled() && isMeaningSearchEnabled(options.config),
            report: (what, detail) => DegradationReporter.getInstance().report({
              feature: what, primary: 'meaning search over conversations (background message embedding)',
              fallback: 'the next tick tries again; keyword search is unaffected', reason: detail, impact: 'Newer messages may not be found by meaning yet.',
            }),
          });
          this.conversationEmbeddings = { index, feeder };
          searchDeps.meaning = () => ({ index, embedder, coverage: () => feeder.coverage() });
          routeCtx.conversationMeaning = { index, embedder };
          feeder.start();
        } catch (err) {
          // @silent-fallback-ok — reported; meaning answers 503 meaning-unavailable and keyword search is unaffected
          index.close();
          DegradationReporter.getInstance().report({
            feature: 'ConversationEmbeddings.open', primary: 'meaning search over conversations',
            fallback: 'meaning search answers 503 meaning-unavailable; keyword search works', reason: err instanceof Error ? err.message : String(err),
            impact: 'Searching by meaning is unavailable on this machine.',
          });
        }
      }
      workDiscoveryConversationSource = searchDeps;
      this.app.use(createConversationSearchRouter(searchDeps));
      if(routeCtx.conversationRegistry){
        startOwnedGraphInventory=(runtime,identity)=>{this.graphSourceInventory.use(runtime,async active=>{const {ConversationGraphSourceInventoryRuntime}=await import('./ConversationGraphSourceInventoryRuntime.js');
          // Without a paired phone the flat layer still calls this machine 'local'; the producer check compares real ids, so name it here. A different real id stays refused.
          return new ConversationGraphSourceInventoryRuntime({flatDeps:{...conversationFlatDeps,machineId:()=>{const flat=conversationFlatDeps.machineId();return flat==='local'?identity.loadIdentity().machineId:flat;}},conversations:routeCtx.conversationRegistry!,runtime:active,identity,membership:()=>active.installedMembership,ownerPublicKey:active.ownerPublicKey,
            telegramChatId:String((options.config.messaging.find(row=>row.type==='telegram'&&row.enabled)?.config as {chatId?:unknown}|undefined)?.chatId??'')||null});
        },()=>{/* @silent-fallback-ok: reported below; coverage stays partial and no certified rows are inferred */console.warn('Conversations source inventory is unavailable; no certified rows are inferred.');DegradationReporter.getInstance().report({feature:'Conversations.sourceInventory',primary:'Record which conversations this machine has',fallback:'Keep coverage marked partial',reason:'graph-source-inventory-unavailable',impact:'Conversations shows that some history could not be checked'});});};
        const existing=options.conversationGraphReplicationRuntime??options.conversationGraphDefault?.runtime,identity=options.conversationGraphDefault?.identity??options.coordinator?.managers?.identityManager;
        if(existing&&identity)startOwnedGraphInventory(existing,identity);
      }
      // Pinned messages (docs/specs/conversation-pinned-messages.md): pins live in the app conversation
      // store; Telegram pins are also made in Telegram by the machine serving it, Slack pins in Slack.
      const pinTelegram = options.telegram ? {
        exists: (topicId: number) => telegramTopicKnown(options.telegram!, topicId),
        serving: () => this.mobilePairing!.holdsLease(),
        textOf: (topicId: number, messageId: string) => {
          const row = options.telegram!.getTopicHistory(topicId, 500).find((m) => String(m.messageId) === messageId);
          return row && typeof row.text === 'string' ? deviceTextForRow(row.text) : null;
        },
        pin: (topicId: number, messageId: number, pinned: boolean) => options.telegram!.setTopicMessagePin(topicId, messageId, pinned),
      } : null;
      this.app.use(createMobilePinRouter({
        config: options.config, pairing: this.mobilePairing, service: this.appConversations,
        machineId: () => this.appConversations?.deps.machineId() ?? 'local',
        telegram: pinTelegram ? () => pinTelegram : null,
        slack: slackBridge ? () => slackBridge : null,
      }));
      // A pin someone makes inside Telegram is recorded here (only the polling machine receives it; the event replicates).
      if (options.telegram && this.appConversations) {
        const app = this.appConversations;
        options.telegram.onTopicMessagePinned = (p) => {
          recordTelegramPin({ config: options.config, service: app, textOf: pinTelegram?.textOf, report: (d) => app.deps.reportDegradation?.('AppConversations.telegramPin', d) }, p);
        };
      }
      const slackRegistry = options.slack ? routeCtx.conversationRegistry ?? null : null;
      this.app.use(createMobileMediaRouter({
        pairing: this.mobilePairing, service: this.appConversations, mediaEnabled: isMobileMediaEnabled(options.config),
        machineId: () => this.appConversations?.deps.machineId() ?? 'local',
        // The owner's phone opens a Slack file from the machine that holds it (mobile-remote-media).
        ownerAdmission: (req) => mobileOwnerDeviceAdmission(this.mobilePairing!, req),
        bearerOk: (req) => holderBearerOk(req, options.config.authToken),
        holderMedia: buildMediaHolderStream({
          peers: () => routeCtx.resolvePeerUrls?.() ?? [],
          allowlist: () => (options.config.multiMachine as { peerUrlAllowlist?: string[] } | undefined)?.peerUrlAllowlist,
          token: () => options.config.authToken,
          selfMachineId: () => this.appConversations?.deps.machineId() ?? 'local',
          record: routeCtx.recordRopeResult ?? undefined,
        }),
        // A Slack file downloads only through the machine whose registry minted the conversation (§4.9).
        // Same gate as the Slack history route: nothing is served until the owner's Slack id is set.
        ...(slackRegistry ? { slackHeld: (key: string) => slackOwnerUserId(options.config) !== null && slackConversationHeldLocally(slackRegistry, key) } : {}),
        // Files sent from the app into a Telegram topic upload under `telegram:<topicId>` (§4.9).
        ...(options.telegram ? { telegramTopicExists: (topicId: number) => telegramTopicKnown(options.telegram!, topicId) } : {}),
      }));
      // "Open session" (GET /mobile/conversations/session): the session driving a conversation on
      // this machine and a dashboard link focused on it. The same "held here" checks as media.
      const appSvcForSession = this.appConversations;
      const leaseHolderNow = (): string | null => (options.coordinator?.enabled ? options.coordinator.getSyncStatus().leaseHolder ?? null : null);
      const selfIdNow = (): string | null => routeCtx.meshSelfId ?? this.meshSelfId ?? appSvcForSession?.deps.machineId() ?? null;
      this.app.use(createMobileSessionRouter({
        pairing: this.mobilePairing,
        conversationKnown: (ref) => {
          if (ref.kind === 'app') return !!appSvcForSession?.liveConversation(ref.key);
          if (ref.kind === 'telegram') return !!options.telegram && telegramTopicKnown(options.telegram, ref.topicId);
          return !!slackRegistry && slackOwnerUserId(options.config) !== null && slackConversationHeldLocally(slackRegistry, ref.ref);
        },
        sessionNameFor: (ref) => {
          if (ref.kind === 'app') return appSvcForSession?.sessionFor(ref.key) ?? null;
          if (ref.kind === 'telegram') return options.telegram?.getSessionForTopic(ref.topicId) ?? null;
          const conv = slackRegistry?.resolveByKey(ref.ref);
          if (!conv || conv.platform !== 'slack' || !options.slack) return null;
          const routingKey = conv.threadTs ? `${conv.channelId}:${conv.threadTs}` : conv.channelId;
          return options.slack.getSessionForChannel(routingKey) ?? options.slack.getSessionForChannel(conv.channelId);
        },
        runningSession: (name) => {
          const s = options.sessionManager.listRunningSessions().find((x) => x.tmuxSession === name);
          return s ? { startedAt: s.startedAt ?? null, framework: s.framework ?? null } : null;
        },
        ownerMachineFor: (ref) => {
          // A Slack conversation is held by the machine whose registry minted it (checked above).
          if (ref.kind === 'slack') return null;
          if (ref.kind === 'app') {
            if (appSvcForSession?.serves(ref.key)) return null;
            // A moved conversation lives where its record says (app-conversations-in-the-pool §2.1).
            return routeCtx.sessionOwnershipRegistry?.ownerOf(`app:${ref.key}`) ?? leaseHolderNow();
          }
          return routeCtx.sessionOwnershipRegistry?.ownerOf(String(ref.topicId)) ?? leaseHolderNow();
        },
        selfMachineId: selfIdNow,
        nicknameOf: (id) => routeCtx.machinePoolRegistry?.getCapacity(id)?.nickname ?? null,
        // Open session on any machine: the owner machine's session, from the same pool listing the
        // dashboard reads (each peer's rows carry its conversationRef), over this server's loopback.
        remoteSession: async (ref, ownerMachineId) => {
          const r = await fetch(`http://127.0.0.1:${options.config.port}/sessions?scope=pool`, {
            headers: { Authorization: `Bearer ${options.config.authToken}` },
            signal: AbortSignal.timeout(10_000),
          });
          if (!r.ok) return { state: 'unreachable' };
          return findRemoteSession(await r.json(), ref, ownerMachineId);
        },
      }));
      // Telegram media in the app's history (media spec §4.9): each file a Telegram topic receives is
      // also copied into the blob store as a replicated `platform-media` event. Media on only.
      const appSvc = this.appConversations;
      if (appSvc && options.telegram && isMobileMediaEnabled(options.config) && typeof options.telegram.setInboundMediaHook === 'function') {
        options.telegram.setInboundMediaHook(async (info) => {
          const r = await recordPlatformMedia(appSvc, {
            conversationKey: `telegram:${info.topicId}`, platformMessageId: String(info.platformMessageId), filePath: info.filePath,
            declaredKind: info.declaredKind, filename: info.filename, declaredType: info.declaredType, at: info.at,
            durationMs: info.durationMs, width: info.width, height: info.height,
          });
          if (!r.recorded && r.reason !== 'duplicate') {
            appSvc.deps.reportDegradation?.('AppMedia.telegramInbound', `a Telegram file (${topicRef(info.topicId)}, message ${info.platformMessageId}) was not kept for the app: ${r.reason}${'detail' in r ? ` (${r.detail})` : ''}. A session on this machine can still read it; a session on another machine is told it has not arrived there.`);
          }
        });
      }
      // native-conversation-base §3c items 4 to 7: a Telegram file is readable on the machine that runs
      // the session. File lines are built from `media[]` on the serving machine; a file that has not
      // arrived yet gets a durable waiter that the append listener, the start-up sweep and the
      // periodic sweep reconcile. With native media off here, sessions are told the file is on another
      // machine (or given this machine's own download).
      if (options.telegram) {
        const tg = options.telegram;
        const sm = options.sessionManager;
        const pm = new PlatformMediaForSession({
          service: () => (isMobileMediaEnabled(options.config) ? this.appConversations ?? null : null),
          downloadDirs: () => telegramDownloadDirs(options.config.stateDir),
          injectToTopic: (topicId, line) => {
            const name = tg.getSessionForTopic(topicId);
            if (!name || !sm.isSessionAlive(name)) return false;
            return sm.injectMessage(name, `[telegram:${topicId}] ${line}`, { firstParty: { source: 'platform-media' } }) !== false;
          },
          report: (what, err) => DegradationReporter.getInstance().report({
            feature: 'PlatformMediaForSession', primary: 'give the session a Telegram file on its own machine',
            fallback: 'the session is told the file is still copying or on another machine',
            reason: `${what}: ${err instanceof Error ? err.message : String(err)}`, impact: 'A file line may arrive late.',
          }),
        });
        setPlatformMediaForSession(pm);
        this.platformMedia = pm;
        routeCtx.platformMedia = pm;
        pm.start();
      }
      // Slack media in the app's history (media spec §4.9, the Slack half): each file the Slack
      // adapter downloads for an inbound message is also copied in, under the conversation's
      // canonical key (the registry mint the Slack dispatch performs for its routing key).
      const slackAdapter = options.slack;
      if (appSvc && slackAdapter && slackRegistry && isMobileMediaEnabled(options.config) && typeof slackAdapter.setInboundMediaHook === 'function') {
        slackAdapter.setInboundMediaHook(async (info) => {
          const routingKey = slackAdapter.resolveRoutingKey(info.channelId, info.threadTs ?? undefined, info.platformMessageId);
          const conversationKey = slackMediaConversationKey(slackRegistry, routingKey);
          const r = conversationKey
            ? await recordPlatformMedia(appSvc, {
              conversationKey, platformMessageId: slackPlatformMessageId(info.platformMessageId, info.fileIndex), filePath: info.filePath,
              declaredKind: info.declaredKind, filename: info.filename, declaredType: info.declaredType, at: info.at,
              durationMs: info.durationMs, width: info.width, height: info.height,
            })
            : { recorded: false as const, reason: 'no-conversation', detail: 'the conversation registry has no durable id for it' };
          if (!r.recorded && r.reason !== 'duplicate') {
            appSvc.deps.reportDegradation?.('AppMedia.slackInbound', `a Slack file (channel ${info.channelId}, message ${info.platformMessageId}, file ${info.fileIndex}) was not kept for the app: ${r.reason}${'detail' in r ? ` (${r.detail})` : ''}. The session still received it.`);
          }
        });
      }
      this.mobilePairing.pushPoolCtx = routeCtx;
      this.app.use(createMobilePairingRouter(this.mobilePairing, this.mobilePairing.deps, routeCtx));
      // The stand-in owner chat's test routes: mounted only when it passed its conditions at this boot.
      if (this.throwawayOwnerChat?.builtLive) mountThrowawayOwnerChatRoutes(this.app, this.throwawayOwnerChat, { authToken: () => configRef.authToken, port: () => this.config.port });
      // Organization pack (docs/specs/org-pack-and-join.md): bearer preparation, owner-device acts.
      {
        const pairing = this.mobilePairing;
        const autonomy = options.autonomyManager ?? null;
        this.app.use(createOrgPackRouter({
          stateDir: options.config.stateDir,
          machineId: this.meshSelfId ?? options.coordinator?.identity?.machineId ?? 'single-machine',
          updateOrigin: () => pairing.origin(),
          ownerName: () => String((options.config as { threadline?: { ownerName?: string } }).threadline?.ownerName ?? options.config.projectName ?? 'the owner'),
          agentName: () => String(options.config.projectName ?? ''),
          principalKind: (req) => principalOf(req).kind,
          intelligence: () => options.intelligence ?? null,
          config: () => options.config,
          journal: orgDecisionJournal(options.config.stateDir),
          effects: () => ({
            currentProfile: autonomy ? () => autonomy.getProfile() : undefined,
            currentSettings: autonomy ? () => autonomy.authoritySettings() : undefined,
            lowerProfile: autonomy ? (cap, orgName) => autonomy.lowerForOrgPolicy(cap, orgName) : undefined,
            restoreProfile: autonomy ? (prev, cap) => { autonomy.restoreAfterOrgPolicy(prev, cap); } : undefined,
            clampSettings: autonomy ? (cap) => autonomy.clampForOrgPolicy(cap) : undefined,
            restoreSettings: autonomy ? (prev, cap) => autonomy.restoreClampedSettings(prev, cap) : undefined,
          }),
        }));
      }
      const pairingSvc = this.mobilePairing;
      const appStore = this.appConversations?.store ?? null;
      const topicNumber = (key: string) => options.state.get<number>(key) ?? null;
      const isSystemTopicHere = (id: number) => id === topicNumber('agent-attention-topic') || id === topicNumber('agent-updates-topic') || id === options.telegram?.getLifelineTopicId();
      const isJobTopicHere = (id: number) => Object.values(options.state.get<Record<string, number>>('job-topic-mappings') ?? {}).includes(id);
      const teamSelfId = (): string | null => options.coordinator?.identity?.machineId ?? options.meshSelfId ?? null;
      const peerStanding = (machineId: string) => pairingSvc.teamPuller?.standings().find((p) => p.machineId === machineId)?.standing ?? null;
      const teamSwitches = new TeamSwitchApplier({
        selfMachineId: teamSelfId,
        peers: () => this.teamSwitchPeers(),
        knownMachines: () => {
          try {
            return (options.coordinator?.managers?.identityManager?.getActiveMachines().map((m) => m.machineId) ?? []).filter((id) => !(pairingSvc.teamLog()?.isGone(id) ?? false));
          } catch { return []; } // @silent-fallback-ok — the dialable peers are still reached; an unreadable registry only loses the no-address listing
        },
        applyLocal: (setting) => this.applyTeamSwitchHere(setting, options, 'the owner\'s phone'),
        reportsOn: (setting, machineId) => {
          const s = peerStanding(machineId);
          // A machine's standing carries no files flag, so a files request is settled only by the peer's own answer.
          if (setting === 'files') return false;
          return !!s && (setting === 'memory-privacy' ? s.privacy : s.native);
        },
        file: path.join(options.config.stateDir, TEAM_ACCESS_DIR, 'switch-requests.json'),
        reportError: (err) => pairingSvc.reportTeamFault('TeamAccess.switch', err),
      });
      this.teamSwitchApplier = teamSwitches;
      // standby-durable-forward-without-token §9: a machine the owner recorded as gone closes its
      // held-reply debt as a LOSS (one attention item each), never by silent deletion. Wired once here.
      void import('../messaging/telegram-origin/TokenlessHeldDebt.js').then(m => m.setHeldDebtGoneCheck(
        id => pairingSvc.teamLog()?.isGone(id) ?? false,
        entry => {
          /* @self-action-controller: held-debt-loss-notice */
          void options.telegram?.createAttentionItem({ id: `telegram-origin-held-lost:${entry.originMachineId}:${entry.rootOperationId}`,
            category: 'telegram-origin', priority: 'HIGH', title: 'A reply was lost with a removed machine',
            summary: `A reply${entry.topicId == null ? '' : ` to ${topicRef(entry.topicId)}`} was waiting on machine ${entry.originMachineId}, which the owner marked as gone. It may not have reached you; check the conversation before asking for it again.`,
            sourceContext: 'telegram-origin-held-debt' }, { hubOnly: true }).catch(() => undefined); // @silent-fallback-ok — the loss is also visible in the held-debt status
        })).catch(() => undefined); // @silent-fallback-ok — closure then waits for the next status read wiring
      this.app.use(createTeamRouter(pairingSvc, {
        signer: () => loadMachineSigner(options.config.stateDir),
        applyConversationChange: (ref, change) => options.sessionManager.applyConversationChange(ref, change),
        isSystemTopic: isSystemTopicHere,
        isJobTopic: isJobTopicHere,
        isUnconfinableTopic: (id) => {
          const framework = options.topicProfile?.store.resolve(id)?.framework;
          return !!framework && framework !== 'claude-code';
        },
        ownerProfile: () => {
          const users = new UserManager(options.config.stateDir, options.config.users).listUsers();
          const owners = users.filter((u) => deriveRole(u.permissions ?? [], u.orgRole) === 'owner');
          const id = options.sessionManager.memoryPrivacyStatus?.().ownerUserId ?? owners[0]?.id ?? null;
          const owner = users.find((u) => u.id === id);
          return { userId: id, several: owners.length > 1, links: (owner?.telegramUserId ? { telegram: owner.telegramUserId } : {}) as Record<string, string | number> };
        },
        logsDir: path.join(options.config.stateDir, 'logs'),
        stateDir: options.config.stateDir,
        conversationTitle: (refOrPlace) => {
          const topic = /^telegram:(?:topic:)?(\d+)$/.exec(refOrPlace);
          if (topic) return options.telegram?.getAllTopicMappings().find((m) => m.topicId === Number(topic[1]))?.topicName ?? null;
          return appStore?.getConversation(refOrPlace.replace(/^app:/, ''))?.title ?? null;
        },
        restoreRefs: () => {
          const keys = appStore?.liveConversationKeys() ?? [];
          const teamDevices = new Set(pairingSvc.devices.list().filter((d) => d.role === 'team').map((d) => d.id));
          const holdsTeamWords = (key: string): boolean => {
            let cursor: string | null = null;
            for (;;) {
              const page = appStore!.syncEvents(key, cursor, 500);
              if (page.events.some((e) => 'origin' in e && teamDevices.has((e as { origin?: { deviceId?: string } }).origin?.deviceId ?? ''))) return true;
              if (page.events.length === 0 || page.cursor === cursor) return false;
              cursor = page.cursor;
            }
          };
          return {
            teamRefs: keys.filter(holdsTeamWords).map(confinedEntryFor),
            // System and job topics are never shared, so a sweep leaves them alone (§3.3).
            allRefs: () => [...keys, ...(options.telegram?.getAllTopicMappings() ?? []).filter((m) => !isSystemTopicHere(m.topicId) && !isJobTopicHere(m.topicId)).map((m) => `telegram:${m.topicId}`)].map(confinedEntryFor),
          };
        },
        requireMemoryPrivacy: () => {
          options.liveConfig?.set('memoryPrivacy.enabled', true);
          return this.requestSupervisedRestart('memory privacy turned on for team members', 'team-memory-privacy');
        },
        turnOnEverywhere: (setting, requestedBy) => teamSwitches.turnOn(setting, `owner-device-${requestedBy}`.slice(0, 128).replace(/[^A-Za-z0-9_-]/g, '-')),
        selfStanding: () => {
          const privacy = options.sessionManager.memoryPrivacyStatus?.();
          return {
            machineId: teamSelfId() ?? 'this-machine',
            standing: { enforcement: TEAM_ENFORCEMENT_VERSION, native: isMobileNativeEnabled(options.config), privacy: !!privacy?.enabled && !!privacy.sandboxReady },
          };
        },
        switchRequests: () => teamSwitches.requested(),
        // On: the live status. Off: what turning it on for team members would give (several people).
        agentSessionsWhenOn: () => {
          const status = options.sessionManager.memoryPrivacyStatus?.();
          if (status?.enabled) return status.agentSessions;
          const refuse = options.liveConfig?.get ? options.liveConfig.get<unknown>('memoryPrivacy.refuseAgentSessions', false) : (options.config as { memoryPrivacy?: { refuseAgentSessions?: unknown } }).memoryPrivacy?.refuseAgentSessions;
          return refuse === true ? 'refused' : 'own-place';
        },
      }));
    }

    // Explicit release switches only. Storage and catch-up do not opt an
    // installation into exposing the graph; every enabled read still checks
    // actual runtime readiness and current owner admission.
    const graphSurfaceConfig=options.config.multiMachine?.conversationGraph;
    let graphSurfaceMounted=false;
    // Conversations suggestion step + Chief of Staff root (docs/specs/conversation-graph-suggestions.md).
    const graphChiefOfStaffTopicId=():number|null=>{
      if(!options.chiefOfStaffLoop)return null;
      const t=this.state.get<number>('chief-of-staff-topic');
      return typeof t==='number'&&Number.isSafeInteger(t)&&t>1?t:null;
    };
    // work-front-doors stage 2b (spec §3.2): each open card's conversation and its project's conversation, so a
    // project's page shows the card as proposed until the card-record graph authority exists. Read-only.
    // work-front-doors stage 2b (spec §3.2): each open card's conversation and its project's conversation, so a
    // project's page shows the card as proposed until the card-record graph authority exists. Read-only.
    const graphTelegramChatId=():string=>String((options.config.messaging.find(row=>row.type==='telegram'&&row.enabled)?.config as {chatId?:unknown}|undefined)?.chatId??'');
    // The projects registry places a project's own Telegram topic in the tree (read-only; no Chief of Staff tracking).
    // A project the Chief of Staff has closed stays out, also while its registry record still says active.
    const graphRegistryProjects = () => {
      const rows = options.initiativeTracker?.list({ kind: 'project' }) ?? [];
      return rows.filter(openAfterClosing(rows, options.chiefOfStaffLoop?.closedProjects?.() ?? new Map()));
    };
    // Membership takes the registry keys from the same project list the tree places (one registry read a response).
    const graphProjectMembership = (refs: readonly import('../core/conversationGraph.js').ConversationRef[], registryProjects?: ReadonlySet<string>) =>
      ownerTreeProjectMembership(refs, options.chiefOfStaffLoop?.creationPlacementSnapshot() ?? null, registryProjects ?? new Set());
    const graphMayPresent=(ref:import('../core/conversationGraph.js').NodeRef)=>{
      if(ref.kind!=='conversation'||ref.platform!=='app')return true;
      if(options.workBoard){const board=options.workBoard();if(!board){if(!workBoardEnabled(options.config))return true;throw new Error('work-card-visibility-unavailable');}return !board.hiddenConversationKeys().has(ref.conversationKey);}
      return !this.appConversations?.store.isHiddenConversation(ref.conversationKey);
    };
    const graphCardPlacements=()=>{const board=options.workBoard?.();if(!board)return [];const hidden=board.hiddenConversationKeys();return cardPlacementsFromBoard(board.svc,graphTelegramChatId(),ck=>!hidden.has(ck));};
    const graphSuggestions={intelligence:options.intelligence??null,evidence:(ref:import('../core/conversationGraph.js').ConversationRef)=>{
      if(ref.platform!=='telegram')return{project:null,text:''};
      const id=ref.topicId;
      const binding=options.coherenceGate?.currentTopicBindings?.()[String(id)];
      const summary=options.topicMemory?.getTopicSummary(id)??null;
      const goals=Object.values(options.topicIntentStore?.read(id)?.refs??{})
        .filter(r=>r.status==='live'&&r.kind==='goal').slice(-2).map(r=>r.text.slice(0,200));
      const text=[summary?.purpose??'',goals.join(' / '),summary?.summary??''].filter(part=>part.trim()).join(' — ').slice(0,600);
      return{project:binding?.projectName??null,text};
    },
    // work-front-doors stage 2b: each Chief of Staff bound project is offered as a ready-made suggestion; the
    // owner's Accept makes it an effort with its conversation as the front door (projects become efforts only
    // by the owner's accept). Members: the project conversation and its Chief of Staff tree children.
    projects:()=>options.chiefOfStaffLoop?projectSuggestionSources(options.chiefOfStaffLoop,graphTelegramChatId()):[],
    // conversation-graph-suggestions-replicated-decisions: the owner's decisions shared with the agent's other machines.
    decisions:options.conversationGraphSuggestionDecisions??null};
    // "Make this group a project" (docs/specs/conversation-groups-phone.md §3): the draft route needs the bound keys.
    const graphGroupProjects={chiefOfStaffOn:()=>Boolean(options.chiefOfStaffLoop),boundProjects:()=>options.chiefOfStaffLoop?options.chiefOfStaffLoop.boundProjectContents():null,
      bindProject:(input:Parameters<NonNullable<typeof options.chiefOfStaffLoop>['bindProject']>[0])=>options.chiefOfStaffLoop?options.chiefOfStaffLoop.bindProject(input):{ok:false as const,reason:'write-refused' as const},confirmHolder:this.groupProjectConfirm};
    // A sign-in from the owner's phone shows his own conversations; changing them keeps the PIN sign-in.
    const pageGate=createPageGate({verifyDashboardOperatorSession:token=>this.verifyDashboardOperatorSession(token),verifyEverydayCardProof:(token,bearer)=>this.verifyEverydayCardProof(token,bearer)});
    const dashboardLook=(req:Request)=>{const isCurrent=()=>pageGate.signedIn(req,'conversations.look');return isCurrent()?{token:String(req.get('X-Instar-Everyday-Proof')??''),isCurrent}:null;};
    const placementRuntime=()=>options.conversationGraphReplicationRuntime??options.conversationGraphDefault?.runtime??null;
    const ownerPlaced=ownerPlacedInTree({placements:()=>options.chiefOfStaffLoop?.placements??null,runtime:placementRuntime,telegramChatId:graphTelegramChatId,mayPresent:graphMayPresent});
    const openRegistryProjects=()=>new Set(graphRegistryProjects().filter(row=>row.status==='active'||row.status==='paused').flatMap(row=>{const id=registryTopicId(row.telegramTopicId);return id===null?[]:[`telegram:${id}`];}));
    const chatPlaces=options.chiefOfStaffLoop?new ChatMovePlaces({telegramChatId:graphTelegramChatId,rests:()=>options.conversationGraphDefault?.resting===true,holdsRecord:()=>options.conversationGraphDefault?.holdsRecord!==false,chats:()=>listedChats?.()??null,tree:()=>{
      const now=options.chiefOfStaffLoop!.placementsNow?.()??null,root=graphChiefOfStaffTopicId();if(!now||now==='off')return now;
      return{groups:now.groups,parents:now.parents,projects:new Set([...now.confirmedProjects,...(options.initiativeTracker?openRegistryProjects():[])]),root:root===null?null:`telegram:${root}`};
    }}):undefined;
    ownerPlacedChats=()=>ownerChoices(placementRuntime(),options.conversationGraphDefault?()=>options.conversationGraphDefault!.waitingOwnerQueue():null,options.config.stateDir,graphTelegramChatId());
    options.chiefOfStaffLoop?.placements?.connect({
      mayShow:chat=>!chat.startsWith('app:')||graphMayPresent({kind:'conversation',platform:'app',conversationKey:chat.slice(4)}),
      ownerChoices:ownerPlacedChats,
      machinesWithout:()=>{try{return machinesWithoutPlacements(this.docPoolRegistry?.getCapacities()??null,this.meshSelfId??null);}catch{return null;}}, // @silent-fallback-ok: an unreadable machine list holds the batch
      registryProjects:()=>{
        if(!options.initiativeTracker)return new Set();
        try{return openRegistryProjects();}
        catch{return null;} // @silent-fallback-ok: the batch is refused with projects-unreadable
      },
      projectParents:()=>{
        if(!options.initiativeTracker)return new Map();
        try{return projectParentChats(graphRegistryProjects());}
        catch{return null;} // @silent-fallback-ok: the batch is refused with projects-unreadable
      },
    });
    if(graphSurfaceConfig?.readEnabled===true&&options.conversationGraphReplicationRuntime&&options.coordinator?.managers?.identityManager){
      graphSurfaceMounted=true;
      this.app.use(createConversationGraphSurface({stateDir:options.config.stateDir,agentId:options.conversationGraphReplicationRuntime.agentId,
        runtime:options.conversationGraphReplicationRuntime,readEnabled:true,correctionsEnabled:graphSurfaceConfig.correctionsEnabled,ownerPlaced,chatPlaces,
        identity:options.coordinator.managers.identityManager,scope:options.coherenceGate??null,
        chiefOfStaffTopicId:graphChiefOfStaffTopicId,suggestions:graphSuggestions,groupProjects:graphGroupProjects,cardPlacements:graphCardPlacements,treeProjectMembership:graphProjectMembership,registryProjects:graphRegistryProjects,mayPresent:graphMayPresent,
        telegramChatId:String((options.config.messaging.find(row=>row.type==='telegram'&&row.enabled)?.config as {chatId?:unknown}|undefined)?.chatId??''),
        pairing:this.mobilePairing,verifyDashboardOwner:token=>this.verifyDashboardOperatorSession(token),dashboardLook,dashboardPolicy:()=>readConversationGraphOwnerPolicy({stateDir:options.config.stateDir,forceFileKey:options.config.secrets?.forceFileKey}),initializeDashboardPolicy:()=>{if(options.liveConfig instanceof LiveConfig)initializeConversationGraphOwnerPolicy({stateDir:options.config.stateDir,forceFileKey:options.config.secrets?.forceFileKey,liveConfig:options.liveConfig});},forceFileKey:options.config.secrets?.forceFileKey,
        ...(options.config.authToken?{history:{selfMachineId:options.conversationGraphReplicationRuntime.machineId,
          localBaseUrl:()=>`http://127.0.0.1:${options.config.port}`,peers:()=>options.resolvePeerUrls?.()??[],
          authToken:()=>options.config.authToken!,agentId:options.conversationGraphReplicationRuntime.agentId,recordRopeResult:options.recordRopeResult}}:{})}));
    }
    else if(graphSurfaceConfig?.readEnabled===true&&!options.conversationGraphReplicationRuntime&&options.conversationGraphDefault){
      graphSurfaceMounted=true;
      const owned=options.conversationGraphDefault;
      this.app.use(createConversationGraphDefaultSurface({manager:owned,stateDir:options.config.stateDir,readEnabled:true,correctionsEnabled:graphSurfaceConfig.correctionsEnabled,ownerPlaced,chatPlaces,placements:()=>options.chiefOfStaffLoop?.placements??null,
        chiefOfStaffTopicId:graphChiefOfStaffTopicId,suggestions:graphSuggestions,groupProjects:graphGroupProjects,cardPlacements:graphCardPlacements,treeProjectMembership:graphProjectMembership,registryProjects:graphRegistryProjects,mayPresent:graphMayPresent,
        scope:options.coherenceGate??null,telegramChatId:String((options.config.messaging.find(row=>row.type==='telegram'&&row.enabled)?.config as {chatId?:unknown}|undefined)?.chatId??''),pairing:this.mobilePairing,
        verifyDashboardOwner:token=>this.verifyDashboardOperatorSession(token),dashboardLook,dashboardPolicy:()=>readConversationGraphOwnerPolicy({stateDir:options.config.stateDir,forceFileKey:options.config.secrets?.forceFileKey}),initializeDashboardPolicy:()=>{if(options.liveConfig instanceof LiveConfig)initializeConversationGraphOwnerPolicy({stateDir:options.config.stateDir,forceFileKey:options.config.secrets?.forceFileKey,liveConfig:options.liveConfig});},forceFileKey:options.config.secrets?.forceFileKey,
        onRuntime:runtime=>{if(this.mobilePairing&&this.appConversations){try{const ledger=this.appConversations.initializeNativeSigning(this.mobilePairing.devices);if(ledger)this.mobilePairing.keyLedger=ledger;}catch{console.warn('Phone signing is unavailable after local identity setup; existing authentication remains unchanged.');}}if(owned.identity)startOwnedGraphInventory?.(runtime,owned.identity);},
        ...(options.config.authToken?{history:{selfMachineId:'pending-owned-runtime',localBaseUrl:()=>`http://127.0.0.1:${options.config.port}`,peers:()=>options.resolvePeerUrls?.()??[],authToken:()=>options.config.authToken!,agentId:owned.agentId,recordRopeResult:options.recordRopeResult}}:{})}));
    }
    // Configured off (or nothing to serve it): every graph route answers one
    // 503 `conversation-graph-off` instead of Express's HTML "Cannot GET".
    // Mounted at the end of route setup, just before the error handler, so it
    // only ever answers a graph request nothing else handled.
    // work-front-doors §3.1 / §7 stage 2: import the Chief of Staff tree into the graph (import tier, never displacing a
    // placement). Dev-gated switch, and it waits until every graph member advertises a build that verifies import receipts.
    // The Chief of Staff tree writes continue unchanged (stopping them is tracked as CMT-2074).
    if(options.chiefOfStaffLoop&&(options.conversationGraphReplicationRuntime||options.conversationGraphDefault)){
      const loop=options.chiefOfStaffLoop as unknown as {treeRecords?:()=>import('../core/ConversationGraphCosTreeImport.js').CosTreeRecordInput[]|null};
      (this as {conversationGraphCosTreeImport:unknown}).conversationGraphCosTreeImport=new ConversationGraphCosTreeImporter({
        runtime:()=>options.conversationGraphReplicationRuntime??options.conversationGraphDefault?.runtime??null,
        identity:()=>options.conversationGraphDefault?.identity??options.coordinator?.managers?.identityManager??null,
        tree:()=>typeof loop.treeRecords==='function'?loop.treeRecords():null,
        enabled:()=>{
          const live=typeof options.liveConfig?.get==='function'?options.liveConfig.get<boolean|undefined>('multiMachine.conversationGraph.cosTreeImport',undefined):undefined;
          return resolveDevAgentGate(live??options.config.multiMachine?.conversationGraph?.cosTreeImport,options.config);
        },
        // The latest heartbeat that carried flags; no registry or no row = unknown, which keeps the import shut.
        advertises:(machineId)=>{
          const reg=this.docPoolRegistry;if(!reg)return null;
          try{const cap=reg.getCapacities().find(c=>c.machineId===machineId);return cap?.seamlessnessFlags?cap.seamlessnessFlags.conversationGraphImportAuthority===true:null;}
          catch{return null;} // @silent-fallback-ok — an unreadable machine list keeps the import shut (unknown)
        },
        telegramChatId:graphTelegramChatId,
        rootConversation:()=>{const t=graphChiefOfStaffTopicId();const chat=graphTelegramChatId();return t!==null&&chat?{kind:'conversation',platform:'telegram',chatId:chat,topicId:t}:null;},
        projectOf:ref=>{if(ref.platform!=='telegram'||ref.chatId!==graphTelegramChatId())return undefined;return options.coherenceGate?.currentTopicBindings?.()[String(ref.topicId)]?.projectName??null;},
      });
      this.conversationGraphCosTreeImport!.start();
    }
    const graphOff=!graphSurfaceMounted;
    // No graph surface here: a phone project confirm answers a lasting refusal, never "try again" forever.
    if(graphOff)this.groupProjectConfirm.off=true;

    // File viewer routes (after auth middleware)
    const fileRoutes = createFileRoutes({ config: options.config, liveConfig: options.liveConfig });
    this.app.use(fileRoutes);

    // Worktree manager (auth-required) routes — bindings, locks, preflight, sign-trailer.
    if (options.worktreeManager) {
      const worktreeRoutes = createWorktreeRoutes({
        worktreeManager: options.worktreeManager,
        projectDir: options.config.projectDir,
      });
      this.app.use(worktreeRoutes);
    }

    // Remediation Proposals routes (Tier-3 S-2 of self-healing remediator v2).
    // Mounted unconditionally — proposal files only exist once S-1 (the
    // NovelFailureReviewer) has emitted them, and the list endpoint returns
    // [] gracefully when no proposals-<machineId>/ directory is present.
    // Trust source uses the agent's configured `autonomyProfile`; no
    // approval channels are wired here since dismiss only consults
    // `hasCollaborativeTrust()` per §A26.
    try {
      const profile = (options.config as { autonomyProfile?: import('../core/types.js').AutonomyProfileLevel }).autonomyProfile ?? 'supervised';
      const trustSource = new TrustElevationSource({ profile, channels: [] });
      registerRemediationProposalsRoutes({
        app: this.app,
        stateDir: options.config.stateDir,
        trustSource,
      });
    } catch (err) {
      // Non-fatal: a wiring error must not prevent the rest of the server
      // from starting (matches the burn-detection-system convention).
      // eslint-disable-next-line no-console
      console.warn('[agent-server] failed to register remediation-proposals routes:', err);
    }

    // Agent-Signature Provenance (ASP v1) — spec: docs/specs/agent-signature-provenance.md
    //
    // Mounted unconditionally so the surface always exists for capability
    // probing; `GET /provenance` reports `enabled: false` when this agent has
    // no canonical identity on disk rather than 404-ing.
    //
    // Only the PUBLIC key is loaded (`readRaw()`), never the private key —
    // these routes verify, they never sign. That is deliberate: a
    // sign-on-demand endpoint would let anyone holding the bearer token mint
    // messages attributed to this agent, which is the exact forgery the
    // mechanism exists to prevent. It also means an encrypted identity needs
    // no passphrase here.
    try {
      const identityDir = options.config.stateDir;
      // Read on EVERY request, never captured at boot (a2a-single-agent-identity §1.2/§2.2):
      // a machine that adopts its identity after boot, or has it replaced by `instar identity
      // adopt` on a running server, must publish the new value at once. A boot-captured key
      // would leave siblings reading a healthy adopted machine as `cannot-tell` (it would keep
      // answering "no fingerprint") and would keep a repaired split item open until a restart.
      const aspPublicKey = (): Buffer | null => {
        try {
          const rawIdentity = new CanonicalIdentityManager(identityDir).readRaw();
          if (rawIdentity?.publicKey) {
            const decoded = Buffer.from(rawIdentity.publicKey, 'base64');
            if (decoded.length === 32) return decoded;
          }
        } catch {
          /* @silent-fallback-ok: an agent with no canonical identity is a legitimate state, not an
             error. Null means the feature reports `enabled: false` at 200 — honestly OFF rather than
             absent — and every signature then classifies `unknown-agent`, i.e. rejected. */
        }
        return null;
      };

      // Replay defence is durable or it is not wired at all. A store that
      // failed to open must NOT silently degrade to "no replay defence while
      // still reporting healthy" — the route reports `unavailable` instead.
      let aspNonces: FileSeenNonceStore | undefined;
      try {
        aspNonces = new FileSeenNonceStore({
          filePath: path.join(identityDir, 'asp-nonces.json'),
        });
      } catch (err) {
        // eslint-disable-next-line no-console
        /* @silent-fallback-ok: LOUD, not silent — logged here AND surfaced to every caller as
           replayDefence:'unavailable' on GET /provenance. The store throws on damage by design;
           this converts that into an honest degradation instead of a dead server. */
        console.warn('[agent-server] ASP nonce store unavailable (replay defence off):', err);
        aspNonces = undefined;
      }

      registerProvenanceRoutes({
        app: this.app,
        agentId: options.config.projectName,
        publicKey: aspPublicKey,
        // Self-only for now. A peer public-key directory is a named gap in the
        // spec; resolving an unknown id MUST return null so an unrecognised
        // agent is `rejected` rather than trusted.
        // Peers resolve through the key directory (self stays authoritative);
        // an unknown id MUST return null so an unrecognised signer is
        // `rejected` rather than trusted.
        resolvePublicKey: new AspKeyDirectory({
          stateDir: identityDir,
          selfAgentId: options.config.projectName,
        }).resolver(),
        seenNonces: aspNonces,
        nonceCount: aspNonces ? () => aspNonces!.size() : undefined,
      });
    } catch (err) {
      // Non-fatal, matching the convention above.
      // eslint-disable-next-line no-console
      /* @silent-fallback-ok: a provenance-wiring error must not prevent the rest of the server
         from starting (matches the burn-detection-system convention above). Logged loudly; the
         routes then 404, which a probe distinguishes from the 200-with-enabled:false state. */
      console.warn('[agent-server] failed to register provenance routes:', err);
    }

    // Topic Intent Layer (Layer 1) diagnostics + read-only routes.
    // Framework-agnostic: works under Claude Code AND Codex sessions; the
    // store itself is file-based with no framework-specific dependencies.
    // Mounted unconditionally — if the store is disabled, the route module
    // returns a 503 stub so the surface always exists for capability probing.
    const topicIntentRoutes = createTopicIntentRoutes({
      topicIntentStore: options.topicIntentStore ?? null,
      arcCheck: options.topicIntentArcCheck ?? null,
      layerFreshness: options.contextLayers && options.topicMemory
        ? (topicId: number) => options.contextLayers!.h1Freshness(topicId, options.topicMemory!)
        : null,
      onBriefingServed: (topicId: number, text: string) => promptSeedFetches.noteBriefing(topicId, text),
    });
    this.app.use(topicIntentRoutes);

    // Standards-conformance gate (rung-3 normative slice): the spec-review gate
    // reads docs/STANDARDS-REGISTRY.md and signals possible standard violations.
    // Mounted unconditionally; 503-stubs when disabled or the constitution is
    // unreadable (e.g. a deployed agent without the repo's docs/). Signal-only.
    // Spec: docs/specs/standards-conformance-gate.md.
    try {
      const projectDir = options.config.projectDir;
      this.app.use(createSpecReviewRoutes({
        intelligence: options.intelligence ?? null,
        // Resolved, never constructed — see src/core/standardsRegistryPath.ts. An
        // unusable install yields `null` here and the route reports it honestly
        // rather than silently grading against a stale agent-home snapshot.
        registryResolution: resolveStandardsRegistry(),
        specsDir: path.join(projectDir, 'docs', 'specs'),
        stateDir: options.config.stateDir,
        enabled: options.config.specReview?.conformance?.enabled !== false,
      }));
    } catch (err) {
      console.warn('[agent-server] failed to register spec-review routes:', err);
    }

    // Usher (rung 4) — read-only pull surface for mid-task re-surface signals.
    // Mounted unconditionally; 503-stubs when the store is absent. Signal-only.
    // Spec: docs/specs/cwa-usher.md.
    this.app.use(createUsherRoutes({ signalStore: options.usherSignalStore ?? null }));

    // Planned-handoff operator/test trigger (spec §8 G3e). Bearer-authed (mounted
    // after the global auth middleware). server.ts supplies onHandoffInitiate +
    // handoffInProgress from the outgoing-side handoffSentinelWiring; absent →
    // the /handoff surface 503s honestly.
    this.app.use(createHandoffInitiateRoutes({
      onInitiate: options.onHandoffInitiate ?? null,
      inProgress: options.handoffInProgress ?? null,
    }));

    // Conversations off or unavailable: the graph fallback (see above). Last
    // before the error handler, and it steps aside for anything added later.
    if (graphOff) this.app.use(createConversationGraphOffRouter());

    // Error handler (must be last)
    this.app.use(errorHandler);
  }

  /**
   * Resolve the dashboard directory.
   * In dev: ../../../dashboard (relative to src/server/)
   * In dist (published): ../../dashboard (relative to dist/server/)
   */
  private resolveDashboardDir(): string {
    const thisDir = path.dirname(fileURLToPath(import.meta.url));
    // Try dist layout first (package root/dashboard)
    const fromDist = path.resolve(thisDir, '..', '..', 'dashboard');
    // Try dev layout (src/server -> project root/dashboard)
    const fromSrc = path.resolve(thisDir, '..', '..', '..', 'dashboard');
    if (fs.existsSync(fromDist)) return fromDist;
    if (fs.existsSync(fromSrc)) return fromSrc;
    return fromDist;
  }

  /**
   * Wire the mentor-onboarding runner (§19.4) from real services. Ships DORMANT:
   * the config defaults to mentor.enabled=false / mode='off', so tick() returns
   * {ran:false, reason:'disabled'} in production until a human flips it via the
   * graduated-rollout track. The live spawn/forensics paths are real code, gated
   * behind that flag and validated via test-as-self before promotion.
   */
  /** Find the N most recently-modified rollout .jsonl files under a codex sessions
   *  dir (nested year/month/day). Best-effort; returns [] on any error. */
  private findRecentRolloutFiles(sessionsDir: string, n: number): string[] {
    const found: Array<{ path: string; mtime: number }> = [];
    const walk = (dir: string, depth: number): void => {
      if (depth > 5) return;
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full, depth + 1);
        else if (e.name.endsWith('.jsonl')) {
          try {
            found.push({ path: full, mtime: fs.statSync(full).mtimeMs });
          } catch {
            /* ignore */
          }
        }
      }
    };
    walk(sessionsDir, 0);
    return found.sort((a, b) => b.mtime - a.mtime).slice(0, n).map((f) => f.path);
  }

  /**
   * Extract a completed mentee session's FINAL assistant message from its
   * persisted transcript (clean prose), rather than the racy tmux-pane read.
   * Returns null when no transcript reply is found — the caller then keeps the
   * tmux-capture fallback.
   *
   * - Codex sessions: the newest rollout JSONL under $CODEX_HOME/sessions that
   *   was written at/after the spawn → `task_complete.last_agent_message`.
   * - Claude sessions: the session's JSONL transcript (by claudeSessionId) →
   *   the last assistant text block.
   */
  private async extractMenteeReplyFromTranscript(
    session: { id: string; claudeSessionId?: string; framework?: string },
    spawnTs: number,
  ): Promise<string | null> {
    try {
      const framework = String(session.framework ?? '');
      // ── Codex path ──
      if (framework.startsWith('codex')) {
        const sessionsDir = path.join(os.homedir(), '.codex', 'sessions');
        // The mentee rollout is the newest rollout written since the spawn
        // (allow a small skew for the rollout file's first write lag).
        const candidates = this.findRecentRolloutFiles(sessionsDir, 5);
        for (const f of candidates) {
          try {
            if (fs.statSync(f).mtimeMs < spawnTs - 5_000) continue;
            const text = extractCodexFinalMessage(fs.readFileSync(f, 'utf-8'));
            if (text && text.trim()) return text;
          } catch { /* try next candidate */ }
        }
        return null;
      }
      // ── Claude path ──
      // Two async lags after the session leaves the running list: (1)
      // claudeSessionId is flushed to the session record by a hook, and (2)
      // the transcript JSONL's FINAL assistant message is written progressively
      // (the last block lands after the session exits). So poll the WHOLE
      // resolve-id → read-transcript → extract chain until it yields content,
      // not just until the id exists. Use the exact <claudeSessionId>.jsonl —
      // never newest-by-mtime, since many Claude sessions run concurrently and
      // mtime would grab an unrelated one.
      const projectsDir = path.join(os.homedir(), '.claude', 'projects');
      // Claude Code writes transcripts at projectsDir/<encoded-cwd>/<claudeId>.jsonl
      // — i.e. DEPTH 1. findClaudeTranscriptShallow scans only the immediate
      // children (NOT a recursive walk): ~/.claude/projects can hold >10k nested
      // dirs on a busy agent, so a guarded depth-first walk exhausts its budget
      // deep in an unrelated subtree before reaching ours — the exact bug that
      // made Stage-A capture silently return empty.
      // Poll up to ~240s: the spawned session's listRunningSessions
      // registration can lag (so the caller's completion-wait may exit at
      // iteration 0, before the session even started), and claudeSessionId is
      // only flushed to the session record when the session COMPLETES — which,
      // under heavy concurrent load on this machine, can be 2+ minutes for a
      // Stage-A haiku session. claudeSessionId appearing IS the completion
      // signal; the transcript's final assistant block lands with it. Poll long
      // enough to cover the session's own maxDuration (5 min) rather than race
      // it. The mentor tick is async fire-and-forget, so the wait is fine.
      for (let i = 0; i < 240; i++) {
        let claudeId = session.claudeSessionId;
        if (!claudeId) {
          try { claudeId = this.state.getSession(session.id)?.claudeSessionId ?? undefined; } catch { /* best-effort */ }
        }
        if (claudeId) {
          const tf = findClaudeTranscriptShallow(projectsDir, claudeId);
          if (tf) {
            try {
              const text = extractClaudeFinalMessage(fs.readFileSync(tf, 'utf-8'));
              if (text && text.trim()) return text;
            } catch { /* transcript mid-write; retry */ }
          }
        }
        await new Promise((r) => setTimeout(r, 1000));
      }
      return null;
    } catch (err) {
      console.warn(`[mentee] transcript extraction failed (falling back to tmux capture): ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  }

  /**
   * Lazily construct + cache the mentor-bot TelegramAdapter for the given token. Uses
   * PR 2a's multi-instance support (subDir + suppressLifelineAutoCreate) so the second
   * bot can't clobber the primary bot's state files OR auto-create a second Lifeline
   * topic. Reconfiguration (token change) tears down the old adapter first.
   * Returns null on construction failure (logged) — caller treats as "no delivery."
   */
  private getOrCreateMentorBot(botToken: string, menteeChatId: string): MentorTelegramAdapter | null {
    if (this.mentorBotAdapter && this.mentorBotAdapterToken === botToken) {
      return this.mentorBotAdapter;
    }
    if (this.mentorBotAdapter && this.mentorBotAdapterToken !== botToken) {
      this.mentorBotAdapter.stop().catch(() => {});
      this.mentorBotAdapter = null;
      this.mentorBotAdapterToken = null;
    }
    try {
      this.mentorBotAdapter = new MentorTelegramAdapter(
        { token: botToken, chatId: menteeChatId },
        this.config.stateDir,
        { subDir: 'agent-telegram/mentor-bot', suppressLifelineAutoCreate: true },
      );
      this.mentorBotAdapterToken = botToken;
      // Install the mentor-reply recipient hook now that the adapter is up. The handler
      // clears the outstanding-prompt by corr + persists the reply for Stage-B.
      const mentorBotId = botToken.split(':')[0];
      this.installMentorReceiverHook(this.mentorBotAdapter, mentorBotId);
      return this.mentorBotAdapter;
    } catch (err) {
      console.warn('[mentor] mentor-bot adapter construction failed (non-fatal):', err instanceof Error ? err.message : String(err));
      this.mentorBotAdapter = null;
      this.mentorBotAdapterToken = null;
      return null;
    }
  }

  /** Lazily construct + cache the a2a audit ledger. Paths default under stateDir. */
  private getOrCreateA2aLedger(): AgentTelegramLedger {
    if (!this.a2aLedger) {
      this.a2aLedger = new AgentTelegramLedger(defaultA2aLedgerPaths(this.config.stateDir));
    }
    return this.a2aLedger;
  }

  /** Lazily construct + cache the processed-id store (idempotency for inbound replies). */
  private getOrCreateA2aProcessedIds(): ProcessedIdStore {
    if (!this.a2aProcessedIds) {
      this.a2aProcessedIds = new ProcessedIdStore({
        filePath: path.join(this.config.stateDir, 'a2a-processed-ids.json'),
      });
    }
    return this.a2aProcessedIds;
  }

  /** Lazily construct + cache the outstanding-prompt tracker (anti-ping-pong). */
  private getOrCreateMentorOutstanding(): OutstandingPromptTracker {
    if (!this.mentorOutstanding) {
      this.mentorOutstanding = new OutstandingPromptTracker({
        filePath: path.join(this.config.stateDir, 'mentor-outstanding-prompts.json'),
      });
    }
    return this.mentorOutstanding;
  }

  /**
   * Install the mentor-reply recipient hook on the mentor-bot adapter. Called from
   * getOrCreateMentorBot once the adapter is up. The hook routes role=`mentor-reply`
   * from Codey to a handler that (1) clears the outstanding-prompt entry by `corr`
   * (so the next mentor tick can send again), and (2) persists the reply to a
   * jsonl file Stage-B forensics reads. This is the capability-handle invariant from
   * the spec: the reply-ingestion path CANNOT call spawnStageA / deliverToMentee /
   * scheduler / Threadline — it only writes the reply + clears tracking.
   */
  private installMentorReceiverHook(bot: MentorTelegramAdapter, mentorBotId: string): void {
    const cfg = this.getMentorConfigSnapshot();
    if (!cfg.menteeBotId) return;
    const menteeAgent = cfg.menteeAgentName || `instar-${cfg.menteeFramework}`;
    const recipientCfg: RecipientConfig = {
      localAgent: 'echo',
      knownAgents: { [menteeAgent]: { botId: String(cfg.menteeBotId) } },
      acceptRoles: { [menteeAgent]: ['mentor-reply'] },
      skewWindowMs: 24 * 60 * 60 * 1000,
      maxVersion: A2A_VERSION,
    };
    const outstanding = this.getOrCreateMentorOutstanding();
    const replyJsonl = path.join(this.config.stateDir, 'mentor-replies.jsonl');
    this.mentorReplyJsonlPath = replyJsonl;

    const mentorReplyHandler: RoleHandler = async (msg, ctx) => {
      // (1) Clear the outstanding-prompt by corr (the next tick can send again).
      const had = outstanding.clearByCorr(msg.corr);
      if (!had) {
        // Spurious / late reply (no outstanding match). Still persist it for forensics.
        console.warn(`[mentor] mentor-reply for unknown corr=${msg.corr} (late after orphan-sweep?); persisting anyway`);
      }
      // (2) Persist the reply for Stage-B (append-only JSONL). Capability-handle
      // invariant: this is the ONLY outbound effect; no spawn/deliver/schedule.
      try {
        fs.mkdirSync(path.dirname(replyJsonl), { recursive: true });
        const row = {
          ts: Date.now(),
          fromAgent: msg.from,
          corr: msg.corr,
          replyId: msg.id,
          topicId: ctx.topicId,
          message: msg.body,
        };
        fs.appendFileSync(replyJsonl, JSON.stringify(row) + '\n', 'utf-8');
      } catch (err) {
        console.warn('[mentor] mentor-reply persist failed (non-fatal):', err instanceof Error ? err.message : String(err));
      }
    };

    const hook = buildAgentMessageHook({
      config: recipientCfg,
      ledger: this.getOrCreateA2aLedger(),
      processedIds: this.getOrCreateA2aProcessedIds(),
      roleHandlers: new Map<string, RoleHandler>([['mentor-reply', mentorReplyHandler]]),
    });
    bot.setAgentMessageHook(hook);
  }

  /**
   * Install the agent-message hook on the PRIMARY TelegramAdapter for mentee
   * agents. Mirror of `installMentorReceiverHook` (which runs on the mentor BOT
   * adapter to catch mentor-REPLIES); this runs on the primary adapter where
   * the agent normally polls for user messages, and catches inbound
   * mentor PROMPTS from allowlisted mentor agents
   * (MENTOR-LIVE-READINESS-SPEC §Recipient side).
   *
   * Hook is installed iff `config.mentee.enabled === true` AND all of
   * `localAgentName`, `knownMentors`, `replyChatId`, `replyTopicId` are set.
   * Each missing piece logs a one-line skip and bails — no partial wiring.
   * The wiring stays dark by default (`enabled: false`).
   *
   * The role-handler:
   *   1. Spawns a mentee session with `msg.body` as the prompt (the agent's
   *      default tool grant — not the Stage-A empty-tools constraint).
   *   2. Bounded-waits up to `sessionTimeoutMs` (default 5 min). On timeout
   *      the session is killed and an empty reply is logged — no partial
   *      transcript is sent.
   *   3. Captures the tmux pane transcript as the reply.
   *   4. Sends the reply back through the canonical A2A delivery seam with
   *      `role='mentor-reply'` and `corr=msg.corr || msg.id` so the
   *      mentor's `OutstandingPromptTracker` can clear by correlation.
   *
   * Reply-out happens in the handler's orchestrator section (NOT through a
   * capability passed to the handler) per the spec's capability-handle
   * anti-loop discipline: handlers are capture-only, and the only outbound
   * role they may emit is `mentor-reply` (declared in `allowedRoles`).
   */
  private installMentorMessageHook(): void {
    const adapter = this.telegramAdapter;
    if (!adapter) return;

    const self = this;
    const ledger = this.getOrCreateA2aLedger();
    const localAgent = this.config.projectName;

    // The primary adapter's hook carries ALL a2a roles this agent accepts —
    // both as-mentee (`mentor`) and as-mentor (`mentor-reply`). Same-machine
    // a2a (Telegram blocks bot-to-bot) routes through /a2a/inbox → this hook.
    const knownAgents: Record<string, { botId: string }> = {};
    const acceptRoles: Record<string, string[]> = {};
    const roleHandlers = new Map<string, RoleHandler>();

    // ── Mentee side: accept `mentor` from configured known-mentors ──
    const menteeCfg = this.getMenteeConfigSnapshot();
    const menteeReady =
      menteeCfg.enabled &&
      !!menteeCfg.localAgentName &&
      Object.keys(menteeCfg.knownMentors).length > 0 &&
      !!menteeCfg.replyChatId &&
      !!menteeCfg.replyTopicId;
    if (menteeCfg.enabled && !menteeReady) {
      console.warn(
        '[mentee] receiver wiring skipped — mentee.enabled but missing localAgentName / knownMentors / replyChatId / replyTopicId',
      );
    }
    if (menteeReady) {
      for (const [mentorName, info] of Object.entries(menteeCfg.knownMentors)) {
        // Coerce botId to string (config may store it as a JSON number; the
        // marker senderBotId is always a string + the allowlist uses ===).
        knownAgents[mentorName] = { botId: String(info.botId) };
        acceptRoles[mentorName] = [...(acceptRoles[mentorName] ?? []), 'mentor'];
      }
      const sessionTimeoutMs = menteeCfg.sessionTimeoutMs;
      const mentorMessageHandler: RoleHandler = async (msg, _ctx) => {
        // Spawn a mentee session, bounded-wait, capture the reply. Capture the
        // last non-empty pane snapshot WHILE the session is alive — the post-
        // completion capture races the reaper (the session's tmux pane is gone
        // by the time we detect completion, so captureOutput returns empty).
        let reply = '';
        let sessionId = '';
        let menteeTimedOut = false;
        const spawnTs = Date.now();
        try {
          const session = await self.sessionManager.spawnSession({
            name: `mentee-handle-${Date.now()}`,
            prompt: msg.body,
            maxDurationMinutes: Math.max(1, Math.ceil(sessionTimeoutMs / 60_000)),
          });
          sessionId = session.id;
          const tmux = session.tmuxSession;
          const pollIntervalMs = 2_000;
          const pollIterations = Math.max(1, Math.ceil(sessionTimeoutMs / pollIntervalMs));
          let finished = false;
          for (let i = 0; i < pollIterations; i++) {
            const stillRunning = self.sessionManager
              .listRunningSessions()
              .some((s) => s.id === session.id);
            // Capture-while-alive: keep the last non-empty snapshot so a
            // completed-then-reaped session still yields its output.
            const snapshot = self.sessionManager.captureOutput(tmux, 200) ?? '';
            if (snapshot.trim()) reply = snapshot;
            if (!stillRunning) { finished = true; break; }
            await new Promise((r) => setTimeout(r, pollIntervalMs));
          }
          if (!finished) {
            menteeTimedOut = true;
            try { self.sessionManager.killSession(session.id); } catch { /* best-effort */ }
            console.warn(
              `[mentee] session ${session.id} timed out at ${sessionTimeoutMs}ms (corr=${msg.corr}); sending best-effort partial reply`,
            );
          }
          // Robust capture: prefer the session's persisted transcript (clean
          // assistant prose) over the racy tmux-pane read. The pane read is
          // only a fallback for when no transcript is found.
          const fromTranscript = await self.extractMenteeReplyFromTranscript(session, spawnTs);
          if (fromTranscript && fromTranscript.trim()) reply = fromTranscript;
        } catch (err) {
          console.warn(
            `[mentee] mentor-message handler spawn failed (corr=${msg.corr}, sessionId=${sessionId}):`,
            err instanceof Error ? err.message : String(err),
          );
          featureEvidence.record('mentee', { kind: 'error', reason: sessionId ? 'mentor message handling failed' : 'session spawn failed', context: { from: msg.from, corr: msg.corr, sessionId, durationMs: Date.now() - spawnTs, errorName: err instanceof Error ? err.name : 'unknown' } });
          return;
        }

        if (!reply.trim()) {
          console.warn(
            `[mentee] mentee session produced empty reply for corr=${msg.corr}; skipping reply-out`,
          );
          featureEvidence.record('mentee', { kind: 'error', reason: 'empty reply: nothing sent back', context: { from: msg.from, corr: msg.corr, sessionId, timedOut: menteeTimedOut, durationMs: Date.now() - spawnTs } });
          return;
        }

        // Reply OUT via the a2a transport (same-machine /a2a/inbox when the
        // mentor is a local peer; Telegram fallback otherwise). The handler
        // stays capture-only — deliverA2aMessage is an orchestrator method,
        // not a capability handed into the handler.
        const menteeEvidence = { from: msg.from, corr: msg.corr, sessionId, timedOut: menteeTimedOut, durationMs: Date.now() - spawnTs, replyChars: reply.length };
        let replyDelivered: boolean;
        try {
          replyDelivered = await self.deliverA2aMessage({
            fromAgent: localAgent,
            toAgent: msg.from,
            role: 'mentor-reply',
            corr: msg.corr || msg.id,
            body: reply,
            allowedRoles: new Set(['mentor-reply']),
            telegramTopicId: menteeCfg.replyTopicId,
            // fromBotId = THIS agent's own bot id, so the mentor's allowlist
            // (knownAgents[instar-codey].botId === senderBotId) passes.
            fromBotId: self.ownPrimaryBotId(),
            toBotId: menteeCfg.knownMentors[msg.from]?.botId,
            targetMachineId: menteeCfg.knownMentors[msg.from]?.machineId,
          });
        } catch (err) {
          featureEvidence.record('mentee', { kind: 'error', reason: 'reply delivery threw', context: menteeEvidence });
          throw err;
        }
        featureEvidence.record('mentee', { kind: replyDelivered ? 'fired' : 'error', reason: replyDelivered ? 'mentor message handled: reply delivered' : 'reply not delivered', context: menteeEvidence });
      };
      roleHandlers.set('mentor', mentorMessageHandler);
    }

    // ── Mentor side: accept `mentor-reply` from the configured mentee ──
    // So a mentee's reply arriving via /a2a/inbox reaches the same
    // finding-emission-only handler that installMentorReceiverHook uses on
    // the mentor-BOT adapter (spec §250 — capability-handle, capture-only).
    const mentorCfg = this.getMentorConfigSnapshot();
    if (mentorCfg.menteeBotId) {
      const menteeAgent = mentorCfg.menteeAgentName || `instar-${mentorCfg.menteeFramework}`;
      // Coerce to string — config may store the bot id as a JSON number, but
      // the a2a marker's senderBotId is always a string; the allowlist compares
      // with === so a number/string mismatch silently drops every reply.
      knownAgents[menteeAgent] = { botId: String(mentorCfg.menteeBotId) };
      acceptRoles[menteeAgent] = [...(acceptRoles[menteeAgent] ?? []), 'mentor-reply'];
      const outstanding = this.getOrCreateMentorOutstanding();
      const replyJsonl = path.join(this.config.stateDir, 'mentor-replies.jsonl');
      this.mentorReplyJsonlPath = replyJsonl;
      const mentorReplyHandler: RoleHandler = async (msg, ctx) => {
        const had = outstanding.clearByCorr(msg.corr);
        if (!had) {
          console.warn(`[mentor] mentor-reply for unknown corr=${msg.corr} (late after orphan-sweep?); persisting anyway`);
        }
        try {
          fs.mkdirSync(path.dirname(replyJsonl), { recursive: true });
          const row = {
            ts: Date.now(),
            fromAgent: msg.from,
            corr: msg.corr,
            replyId: msg.id,
            topicId: ctx.topicId,
            message: msg.body,
            transport: 'a2a-inbox-local',
          };
          fs.appendFileSync(replyJsonl, JSON.stringify(row) + '\n', 'utf-8');
          console.log(`[mentor] mentor-reply persisted (corr=${msg.corr}, from=${msg.from}) → mentor-replies.jsonl`);
        } catch (err) {
          console.warn('[mentor] mentor-reply persist failed (non-fatal):', err instanceof Error ? err.message : String(err));
        }
      };
      roleHandlers.set('mentor-reply', mentorReplyHandler);
    }

    if (roleHandlers.size === 0) {
      // Neither side configured — nothing to install. /a2a/inbox will return
      // agentMessage:false until a role-handler exists.
      return;
    }

    const recipientCfg: RecipientConfig = {
      localAgent,
      knownAgents,
      acceptRoles,
      skewWindowMs: 24 * 60 * 60 * 1000,
      maxVersion: A2A_VERSION,
    };
    const hook = buildAgentMessageHook({
      config: recipientCfg,
      ledger,
      processedIds: this.getOrCreateA2aProcessedIds(),
      roleHandlers,
    });
    adapter.setAgentMessageHook(hook);
    console.log(
      `[a2a] primary-adapter hook installed — localAgent=${localAgent}, roles=[${[...roleHandlers.keys()].join(',')}], knownAgents=[${Object.keys(knownAgents).join(',')}]`,
    );
  }

  /**
   * Deliver an a2a message to another agent. Same-machine peers (registered in
   * AgentRegistry) receive it via HTTP POST to their `/a2a/inbox` endpoint —
   * the canonical transport because Telegram structurally blocks bot-to-bot
   * delivery. Cross-machine peers fall back to the Telegram bot path (preserved
   * but currently unreachable due to the same block; tracked follow-up).
   *
   * Used by BOTH directions: the mentor's `deliverToMentee` (role=mentor) and
   * the mentee's reply (role=mentor-reply). Returns true iff delivered.
   */
  private async deliverA2aMessage(opts: {
    fromAgent: string;
    toAgent: string;
    role: string;
    corr: string;
    body: string;
    allowedRoles: ReadonlySet<string>;
    telegramTopicId?: number;
    targetMachineId?: string;
    /** The recipient's bot id — used ONLY by the Telegram fallback's toBotId. */
    toBotId?: string;
    /** The SENDER's own bot id — sent as the inbox `senderBotId` so the
     *  recipient's allowlist check (knownAgents[from].botId === senderBotId)
     *  passes. Must be the from-agent's bot id, NOT the recipient's. */
    fromBotId?: string;
    /** Telegram fallback bits (mentor→mentee only). */
    telegramBot?: { sendToTopic: (topicId: number, text: string) => Promise<{ messageId: number }> };
    botToken?: string;
    /** Observability mirror only — never participates in delivery authority. */
    visibleEcho?: MentorVisibleEchoOptions;
  }): Promise<boolean> {
    const ledger = this.getOrCreateA2aLedger();
    const id = `a2a-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    // ── Same-machine: POST to peer's /a2a/inbox ──
    try {
      const { listAgents } = await import('../core/AgentRegistry.js');
      const { getAgentToken } = await import('../messaging/AgentTokenManager.js');
      const peers = listAgents();
      const localPeer = peers.find(
        (a) => a.name === opts.toAgent && a.name !== this.config.projectName,
      );
      if (localPeer?.port) {
        const peerToken = getAgentToken(localPeer.name);
        if (peerToken) {
          const tsNow = Date.now();
          const marker = `[a2a:from=${opts.fromAgent} to=${opts.toAgent} role=${opts.role} id=${id} corr=${opts.corr} ts=${tsNow} v=${A2A_VERSION}]`;
          const fullText = `${marker}\n\n${opts.body}`;
          const resp = await fetch(`http://localhost:${localPeer.port}/a2a/inbox`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${peerToken}` },
            body: JSON.stringify({
              text: fullText,
              topicId: opts.telegramTopicId ?? 0,
              senderAgent: opts.fromAgent,
              senderIsBot: true,
              senderBotId: opts.fromBotId ?? `${opts.fromAgent}-local`,
            }),
            signal: AbortSignal.timeout(10_000),
          });
          if (resp.ok) {
            const result = (await resp.json().catch(() => ({}))) as { agentMessage?: boolean; reason?: string };
            if (result.agentMessage === true) {
              try {
                ledger.appendSent({
                  ts: tsNow, from: opts.fromAgent, to: opts.toAgent, role: opts.role,
                  id, corr: opts.corr, result: 'sent', transport: 'a2a-inbox-local',
                } as never);
              } catch { /* best-effort */ }
              console.log(`[a2a] delivered → ${opts.toAgent} via local /a2a/inbox (role=${opts.role}, corr=${opts.corr})`);
              if (opts.visibleEcho) {
                // Observability only: never delay or alter the canonical delivery
                // return/ledger/outstanding state while Telegram is slow or down.
                void sendMentorVisibleEcho(opts.body, opts.visibleEcho).catch((err) => {
                  console.warn(`[mentor-echo] unexpected failure after delivery: ${err instanceof Error ? err.message : String(err)}`);
                });
              }
              return true;
            }
            console.warn(`[a2a] local /a2a/inbox refused (to=${opts.toAgent}, role=${opts.role}, reason=${result.reason ?? 'unknown'})`);
          } else {
            console.warn(`[a2a] local /a2a/inbox HTTP ${resp.status} (to=${opts.toAgent}, role=${opts.role})`);
          }
        } else {
          console.warn(`[a2a] no token for local peer ${localPeer.name}; cannot deliver ${opts.role}`);
        }
      }
    } catch (err) {
      console.warn(`[a2a] local-inbox delivery attempt failed (to=${opts.toAgent}): ${err instanceof Error ? err.message : String(err)}`);
    }

    // ── Cross-machine: signed MeshRpc → recipient's EXISTING inbox hook ──
    // Telegram remains a visible mirror only. It can never make this branch
    // successful because Telegram bots do not receive other bots' messages.
    if (opts.targetMachineId && this.deliverA2aToMachine && opts.telegramTopicId !== undefined) {
      const tsNow = Date.now();
      const marker = `[a2a:from=${opts.fromAgent} to=${opts.toAgent} role=${opts.role} id=${id} corr=${opts.corr} ts=${tsNow} v=${A2A_VERSION}]`;
      const result: { ok: boolean; agentMessage?: boolean; reason?: string } = await this.deliverA2aToMachine({
        machineId: opts.targetMachineId,
        targetAgent: opts.toAgent,
        text: `${marker}\n\n${opts.body}`,
        topicId: opts.telegramTopicId,
        senderAgent: opts.fromAgent,
        senderBotId: opts.fromBotId ?? `${opts.fromAgent}-mesh`,
      }).catch((err) => ({ ok: false, reason: err instanceof Error ? err.message : String(err) }));
      if (result.ok && result.agentMessage === true) {
        try {
          ledger.appendSent({
            ts: tsNow, from: opts.fromAgent, to: opts.toAgent, role: opts.role,
            id, corr: opts.corr, result: 'sent', transport: 'a2a-inbox-mesh',
          } as never);
        } catch { /* best-effort */ }
        console.log(`[a2a] delivered → ${opts.toAgent} via signed mesh inbox (machine=${opts.targetMachineId}, role=${opts.role}, corr=${opts.corr})`);
        if (opts.visibleEcho) {
          void sendMentorVisibleEcho(opts.body, opts.visibleEcho).catch((err) => {
            console.warn(`[mentor-echo] unexpected failure after mesh delivery: ${err instanceof Error ? err.message : String(err)}`);
          });
        }
        return true;
      }
      console.warn(`[a2a] signed mesh inbox refused (machine=${opts.targetMachineId}, to=${opts.toAgent}, role=${opts.role}, reason=${result.reason ?? 'not-routed'})`);
      return false;
    }

    // Telegram bot-to-bot sends are never a delivery authority: bots do not
    // receive other bots' messages. A visible mirror is emitted only above,
    // after the local or signed-mesh inbox explicitly accepts the envelope.
    return false;
  }

  /** Snapshot of mentee config for the receiver-wiring installer. */
  private getMenteeConfigSnapshot(): MenteeConfig {
    return mergeDefaults(DEFAULT_MENTEE_CONFIG, ((this.config as unknown as { mentee?: Partial<MenteeConfig> }).mentee ?? {}));
  }

  /**
   * This agent's own primary Telegram bot id (the numeric prefix of its
   * messaging bot token), or undefined if no Telegram messaging is configured.
   * Used as the a2a `senderBotId` so a recipient's allowlist check
   * (knownAgents[from].botId === senderBotId) passes — the sender must
   * identify with its OWN bot id.
   */
  private ownPrimaryBotId(): string | undefined {
    const tg = (this.config.messaging ?? []).find(
      (m) => m.type === 'telegram' && m.enabled,
    ) as { config?: { token?: string } } | undefined;
    const token = tg?.config?.token;
    return token ? token.split(':')[0] : undefined;
  }

  /** Snapshot of mentor config for use outside the runner's getConfig closure. */
  private getMentorConfigSnapshot(): MentorConfig {
    return mergeDefaults(DEFAULT_MENTOR_CONFIG, ((this.config as unknown as { mentor?: Partial<MentorConfig> }).mentor ?? {}));
  }

  /**
   * Read the mentee's recent replies from `<stateDir>/mentor-replies.jsonl` for
   * the Stage-A conversation surface. Best-effort: a missing/garbled file yields
   * an empty list (the surface degrades to "(no prior conversation)" — never
   * throws into the tick). Only the mentee's own replies are user-visible
   * conversation, so this is two-hats-safe. `ts` is coerced from string|number.
   */
  private readRecentMenteeReplies(stateDir: string | undefined, menteeAgent: string): MenteeReplyLine[] {
    if (!stateDir) return [];
    try {
      const raw = fs.readFileSync(path.join(stateDir, 'mentor-replies.jsonl'), 'utf-8');
      return parseMenteeReplies(raw, menteeAgent);
    } catch {
      return []; // no replies yet (or unreadable) — surface shows no prior conversation
    }
  }

  /**
   * Read the mentor's own sent prompts from `<stateDir>/mentor-sent.jsonl` for
   * the Stage-A conversation surface. Best-effort like replies: missing or
   * garbled logs degrade to no mentor-side history rather than breaking ticks.
   */
  private readRecentMentorSent(stateDir: string | undefined, menteeAgent: string): MentorSentLine[] {
    if (!stateDir) return [];
    try {
      const raw = fs.readFileSync(path.join(stateDir, 'mentor-sent.jsonl'), 'utf-8');
      return parseMentorSent(raw, menteeAgent);
    } catch {
      return [];
    }
  }

  private appendMentorSent(stateDir: string | undefined, row: {
    ts: number;
    fromAgent: string;
    toAgent: string;
    corr: string;
    topicId?: number;
    message: string;
  }): void {
    if (!stateDir) return;
    const sentJsonl = path.join(stateDir, 'mentor-sent.jsonl');
    this.mentorSentJsonlPath = sentJsonl;
    try {
      fs.mkdirSync(path.dirname(sentJsonl), { recursive: true });
      fs.appendFileSync(sentJsonl, JSON.stringify(row) + '\n', 'utf-8');
    } catch (err) {
      console.warn('[mentor] mentor-sent persist failed (non-fatal):', err instanceof Error ? err.message : String(err));
    }
  }

  private buildMentorRunner(
    ledger: FrameworkIssueLedger,
    options: { config: { stateDir?: string }; intelligence?: import('../core/types.js').IntelligenceProvider | null },
    serverDataDir: string,
  ): MentorOnboardingRunner {
    const startupMentorConfig: MentorConfig = mergeDefaults(DEFAULT_MENTOR_CONFIG, ((options.config as unknown as { mentor?: Partial<MentorConfig> }).mentor ?? {}));
    const getConfig = (): MentorConfig => readMentorConfigFromDisk(options.config.stateDir, startupMentorConfig);
    const intelligence = options.intelligence ?? null;
    const self = this;
    // Durable lastResult: persist the loop's last outcome to the state dir so a
    // server restart doesn't erase it. On a frequent-release day restart cadence
    // matched the 15-min tick cadence, so GET /mentor/status.lastResult read
    // null essentially always — the loop was undiagnosable from its own status
    // route. Absent stateDir ⇒ in-memory only (old behavior).
    const lastResultPath = options.config.stateDir
      ? path.join(options.config.stateDir, 'mentor-last-result.json')
      : null;
    const sweepMentorOrphans = (): void => {
      const outstanding = self.getOrCreateMentorOutstanding();
      const orphans = outstanding.sweepExpired();
      for (const orphan of orphans) {
        if (!outstanding.recordOrphanNotified(orphan.corr)) continue;
        console.warn(`[mentor] orphaned prompt — no reply within ${orphan.ageMs}ms (corr=${orphan.corr}, mentee=${orphan.mentee})`);
        try {
          DegradationReporter.getInstance().report({
            feature: 'mentor.reply-orphaned',
            primary: 'mentor receives a correlated mentee reply within replyTimeoutMs',
            fallback: 'the content-key retry brake accounts for the attempt before any later send',
            reason: `outstanding prompt corr=${orphan.corr} aged ${orphan.ageMs}ms without a mentor-reply`,
            impact: 'the attempt is classified as unconfirmed delivery; identical content remains subject to its bounded retry budget',
          });
        } catch { /* best-effort */ }
      }
    };
    const escalateMentorDeliveryExhaustion = (
      contentKey: string,
      attempts: number,
      reason: string,
    ): void => {
      const outstanding = self.getOrCreateMentorOutstanding();
      if (!outstanding.recordRetryExhaustionEscalated(contentKey)) return;
      try {
        DegradationReporter.getInstance().report({
          feature: 'mentor.delivery-unconfirmed-retry-exhausted',
          primary: 'a mentor prompt produces a correlated mentee reply',
          fallback: 'the durable content-key breaker suppresses further identical sends',
          reason,
          impact: `that agenda item is paused as a transport/delivery failure after ${attempts} attempts; a genuinely new agenda item remains eligible`,
        });
      } catch { /* best-effort */ }
    };
    return new MentorOnboardingRunner(
      {
        capture: (input) => ledger.captureRun(input),
        loadLastResult: lastResultPath
          ? () => {
              try {
                const raw = fs.readFileSync(lastResultPath, 'utf-8');
                const parsed = JSON.parse(raw) as { ran?: unknown; at?: unknown };
                // Minimal shape check — a corrupt/foreign file hydrates as null.
                if (typeof parsed?.at === 'number' && typeof parsed?.ran === 'boolean') {
                  return parsed as import('../scheduler/MentorOnboardingRunner.js').MentorRunResult & { at: number };
                }
              } catch { /* @silent-fallback-ok — missing/corrupt file ⇒ null (old in-memory start) */ }
              return null;
            }
          : undefined,
        saveLastResult: lastResultPath
          ? (r) => {
              try {
                fs.mkdirSync(path.dirname(lastResultPath), { recursive: true });
                const tmp = `${lastResultPath}.tmp`;
                fs.writeFileSync(tmp, JSON.stringify(r, null, 2), 'utf-8');
                fs.renameSync(tmp, lastResultPath);
              } catch (err) {
                console.warn('[mentor] lastResult persist failed (non-fatal):', err instanceof Error ? err.message : String(err));
              }
            }
          : undefined,
        // Record a keystone `mentor-mentee-differential` CYCLE per tick — the
        // structural version of the manual differential-oversight loop. No-ops
        // unless `mentor.apprenticeshipInstanceId` is set AND the cycle store is
        // wired. Reads `self.apprenticeshipCycleStore` LAZILY (at tick time, not
        // construction time) because buildMentorRunner runs before the store is
        // constructed during boot.
        recordCycle: (input) => {
          const instanceId = getConfig().apprenticeshipInstanceId;
          const store = self.apprenticeshipCycleStore;
          if (!instanceId || !store) return;
          try {
            const existing = store.list({ instanceId });
            const cycleNumber = existing.length
              ? Math.max(...existing.map((c) => c.cycleNumber)) + 1
              : 1;
            store.record({
              instanceId,
              cycleNumber,
              task: input.task,
              menteeOutput: input.menteeOutput,
              overseerDifferential: input.differential,
              kind: 'mentor-mentee-differential',
            });
          } catch (err) {
            // @silent-fallback-ok — cycle capture is observability; a record
            // failure must never crash a mentor tick. Logged, not swallowed.
            console.warn('[mentor] recordCycle failed (non-fatal):', err instanceof Error ? err.message : String(err));
          }
        },
        // Stage A spawns with the EMPTY tool grant (structural two-hats boundary,
        // §4); we bounded-wait for it to finish, then capture its transcript.
        spawnStageA: async (prompt: string): Promise<string> => {
          const spawnTs = Date.now();
          const spawnOnce = () =>
            self.sessionManager.spawnSession({
              name: `mentor-stage-a-${Date.now()}`,
              prompt,
              model: 'haiku',
              allowedTools: [...STAGE_A_ALLOWED_TOOLS], // empty → no tools
              maxDurationMinutes: 5,
            });
          // E2E-PAIRING: EXEMPT — hardens an existing internal closure (the
          // Stage-A compose-session spawn: retry + clear error surfacing). Adds
          // no API route; covered by MentorOnboardingRunner.test.ts.
          // Robustness: a Stage-A compose-session spawn can fail transiently on a
          // busy box (session-cap pressure / load). Retry once with a brief
          // backoff; on a persistent failure throw a CLEAR, specific error
          // (surfaced in GET /mentor/status.lastResult.error) instead of an
          // opaque throw that collapses to 'stage-a-failed' with no cause.
          const session = await spawnOnce().catch(async () => {
            await new Promise((r) => setTimeout(r, 3000));
            return spawnOnce().catch((err) => {
              const why = err instanceof Error ? err.message : String(err);
              throw new Error(
                `stage-a-spawn-failed: could not spawn the Stage-A compose session after 2 attempts — ${why}`,
              );
            });
          });
          const tmux = session.tmuxSession;
          let finished = false;
          let lastSnapshot = '';
          for (let i = 0; i < 90; i++) {
            const stillRunning = self.sessionManager.listRunningSessions().some((s) => s.id === session.id);
            // Capture-while-alive: keep the last non-empty pane snapshot so a
            // completed-then-reaped session still yields SOMETHING (tmux
            // fallback). The Stage-A session produces its prompt ~8-10s in then
            // completes + is reaped within ~2s, so a post-loop pane read races
            // the reaper and returns empty.
            const snap = self.sessionManager.captureOutput(tmux, 200) ?? '';
            if (snap.trim()) lastSnapshot = snap;
            if (!stillRunning) { finished = true; break; }
            await new Promise((r) => setTimeout(r, 2000));
          }
          if (!finished) {
            // Poll exhausted (~180s) and the session is still running: KILL it (no
            // orphaned tmux pane) and throw, so the tick captures a clean
            // stage-a-failed finding rather than reading a partial transcript.
            try { self.sessionManager.killSession(session.id); } catch { /* best-effort */ }
            throw new Error('stage-a-timeout: Stage-A session did not complete within the poll window');
          }
          // Prefer the persisted transcript (clean prose, robust to the reap
          // race) — Stage A is a Claude session; the helper re-fetches its
          // claudeSessionId post-completion and reads that exact JSONL. Fall
          // back to the captured pane snapshot only if no transcript is found.
          console.log(`[stage-a-diag] session ${session.id} finished=${finished} framework=${session.framework} spawnClaudeId=${session.claudeSessionId} lastSnapshotLen=${lastSnapshot.length}`);
          const fromTranscript = await self.extractMenteeReplyFromTranscript(
            { id: session.id, claudeSessionId: session.claudeSessionId, framework: session.framework },
            spawnTs,
          );
          console.log(`[stage-a-diag] transcript extract → ${fromTranscript ? `${fromTranscript.length} chars` : 'NULL'}`);
          return (fromTranscript && fromTranscript.trim())
            ? fromTranscript
            : (lastSnapshot || (self.sessionManager.captureOutput(tmux, 200) ?? ''));
        },
        // Stage-B deep forensics (§3.2): assemble the mentee's real signals
        // (recent server-log errors/sentinel lines + a codex-rollout usage digest)
        // and classify them into bucketed findings via the LLM. Returns [] when no
        // intelligence provider or no signals (so the funnel still logs the run).
        // The pure prompt/parse logic lives in MentorStageBForensics (tested);
        // this closure only does the I/O (read logs/rollouts).
        runStageBForensics: async (framework: string): Promise<ForensicFinding[]> => {
          if (!intelligence) return [];
          let signals = '';
          try {
            const logPath = path.join(options.config.stateDir!, 'logs', 'server.log');
            if (fs.existsSync(logPath)) {
              const buf = fs.readFileSync(logPath, 'utf-8');
              const errLines = buf
                .split('\n')
                .filter((l) => /error|sentinel|delivery|fail|timeout|degrad/i.test(l))
                .slice(-40);
              if (errLines.length) signals += `## Recent server-log signals\n${errLines.join('\n')}\n\n`;
            }
            // Codex-rollout usage digest (rate-limit pressure / token burn) for codex frameworks.
            if (framework.startsWith('codex')) {
              const sessionsDir = path.join(os.homedir(), '.codex', 'sessions');
              const recent = self.findRecentRolloutFiles(sessionsDir, 3);
              for (const f of recent) {
                const parsed = parseCodexRollout(fs.readFileSync(f, 'utf-8'));
                if (parsed) {
                  signals += `## Codex session ${parsed.sessionId.slice(0, 8)} (model ${parsed.model ?? '?'})\n` +
                    `tokens=${parsed.totalTokens} primaryRateLimit=${parsed.primaryUsedPercent ?? '?'}% ` +
                    `secondaryRateLimit=${parsed.secondaryUsedPercent ?? '?'}% turns=${parsed.tokenCountEvents}\n\n`;
                }
              }
            }
          } catch (err) {
            console.warn('[mentor] Stage-B signal gathering failed (non-fatal):', err);
          }
          return analyzeForensics({
            framework,
            signals,
            evaluate: (prompt, provenance) => intelligence.evaluate(prompt, {
              model: 'capable',
              maxTokens: 1500,
              attribution: { component: 'mentor-stage-b' },
              provenance,
            }),
          });
        },
        // Safe-window: the mentee is "busy" iff there is an OUTSTANDING mentor
        // prompt already in-flight to it (the OutstandingPromptTracker is the
        // honest per-mentee busy signal — a prompt sent + not yet replied).
        // The mentee is REMOTE (a separate agent/process), so Echo's own
        // local session count says nothing about whether the mentee is free;
        // the prior code (listRunningSessions().length > 0) wrongly blocked
        // every tick because Echo always has sessions running. Gating on the
        // outstanding-prompt tracker means: don't send a new prompt while the
        // last one is unanswered — exactly the anti-ping-pong invariant.
        isMenteeBusy: () => {
          const cfg = getConfig();
          const menteeAgent = cfg.menteeAgentName || `instar-${cfg.menteeFramework}`;
          // Sweep + classify expired correlations BEFORE asking the busy gate.
          // canSendTo also sweeps defensively, but doing it here preserves the
          // orphan evidence instead of deleting it before the distinct delivery
          // signal can be emitted.
          sweepMentorOrphans();
          return !self.getOrCreateMentorOutstanding().canSendTo(menteeAgent).ok;
        },
        minIntervalElapsed: () => {
          const cfg = getConfig();
          return Date.now() - self.mentorLastTickAt >= cfg.minIntervalMs;
        },
        budgetOk: () => {
          const cfg = getConfig();
          const day = new Date().toISOString().slice(0, 10);
          if (self.mentorDayKey !== day) {
            self.mentorDayKey = day;
            self.mentorRunsToday = 0;
          }
          return self.mentorRunsToday < cfg.maxRoundsPerDay;
        },
        getSurface: (framework: string) => {
          const cfg = getConfig();
          const menteeAgent = cfg.menteeAgentName || `instar-${framework}`;
          // Real surface: the mentor's own agenda (its plan) + the mentee's recent
          // replies (what a user would see). Replaces the old empty-surface stub
          // that left Stage A blind → always observe-only / generic check-ins.
          return buildConversationSurface({
            framework,
            onboardingAgenda: cfg.onboardingAgenda,
            mentorSent: self.readRecentMentorSent(options.config.stateDir, menteeAgent),
            menteeReplies: self.readRecentMenteeReplies(options.config.stateDir, menteeAgent),
            nowMs: Date.now(),
          });
        },
        // Live delivery via the agent-to-agent Telegram comms primitive (spec
        // MENTOR-LIVE-READINESS §Fix 2b — Justin's substrate correction replaced the
        // earlier file-outbox design). Echo's mentor-bot (a second TelegramAdapter, gated
        // on mentor.botToken being set) sends a tagged [a2a:…] message to the mentee's
        // bot in a dedicated mentor topic. The anti-spawn-loop discipline lives in the
        // primitive (one outbound producer per role, no auto-reply, audit ledger). If
        // the bot isn't configured yet, this no-ops with a log — the dark default.
        deliverToMentee: async (framework: string, message: string) => {
          const cfg = getConfig();
          // Prefer the explicit registry name; fall back to the framework-derived
          // name (back-compat). framework=codex-cli but the agent registers as
          // instar-codey — using the derived name silently broke peer lookup.
          const menteeAgent = cfg.menteeAgentName || `instar-${framework}`;
          const corr = `mp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

          // Anti-ping-pong + content-key retry breaker. Reserve the attempt in
          // durable state BEFORE calling any transport. A failed reservation is
          // a hard refusal: acting without the restart-proof ledger would turn a
          // storage problem back into an unbounded self-action loop.
          const outstanding = self.getOrCreateMentorOutstanding();
          const reservation = outstanding.reserveSend(corr, menteeAgent, message);
          if (!reservation.ok) {
            if (reservation.reason === 'prior-prompt-in-flight') {
              console.warn(`[mentor] deliverToMentee deferred — prior-prompt-in-flight (corr=${reservation.outstandingCorr}, sentAt=${reservation.sentAt})`);
              return { delivered: false, reason: reservation.reason };
            }
            if (reservation.reason === 'identical-content-retry-exhausted') {
              console.warn(`[mentor] deliverToMentee suppressed — identical-content-retry-exhausted (attempts=${reservation.attempts}, key=${reservation.contentKey.slice(0, 12)})`);
              escalateMentorDeliveryExhaustion(
                reservation.contentKey,
                reservation.attempts,
                `${reservation.attempts} attempts for the same normalized mentor content ended without a confirmed reply`,
              );
              return { delivered: false, reason: reservation.reason };
            }
            console.warn(`[mentor] deliverToMentee refused — ${reservation.reason}`);
            return { delivered: false, reason: reservation.reason };
          }

          // Deliver via the unified a2a transport: same-machine /a2a/inbox
          // when the mentee is a local peer (Telegram blocks bot-to-bot, so
          // this is the canonical path), else the Telegram bot fallback
          // (cross-machine; currently unreachable, tracked follow-up).
          const telegramBot =
            cfg.botToken && cfg.menteeChatId
              ? self.getOrCreateMentorBot(cfg.botToken, cfg.menteeChatId) ?? undefined
              : undefined;
          let delivered = false;
          try {
            delivered = await self.deliverA2aMessage({
              fromAgent: 'echo',
              toAgent: menteeAgent,
              role: 'mentor',
              corr,
              body: message,
              allowedRoles: new Set(['mentor']),
              // Route the mentor exchange to a DEDICATED mentor topic when one is
              // configured, so mentor a2a stays off the human conversation.
              telegramTopicId: resolveMentorDeliveryTopic(cfg),
              targetMachineId: cfg.menteeMachineId,
              fromBotId: cfg.botToken ? cfg.botToken.split(':')[0] : undefined,
              toBotId: cfg.menteeBotId,
              telegramBot: telegramBot
                ? { sendToTopic: async (t, txt) => requireTelegramDelivery(await withNotificationEnvelope(stampNotification(), async () => (telegramBot)!.sendToTopic(t, txt))) }
                : undefined,
              botToken: cfg.botToken,
              visibleEcho: {
                enabled: cfg.visibleEcho !== false,
                bot: telegramBot
                  ? { sendToTopic: async (t, txt) => withNotificationEnvelope(stampNotification(), async () => (telegramBot)!.sendToTopic(t, txt)) }
                  : undefined,
                topicId: resolveMentorDeliveryTopic(cfg),
                roleTag: '[mentor]',
                reportFailure: (reason) => {
                  DegradationReporter.getInstance().report({
                    feature: 'mentor.visible-echo',
                    primary: 'successful inbox-local mentor delivery is mirrored visibly in Telegram',
                    fallback: 'canonical /a2a/inbox delivery remains successful; operator may see a phantom prompt',
                    reason,
                    impact: 'mentor exchange was delivered but its visible chat mirror is partial or absent',
                  });
                },
              },
            });
          } catch (err) {
            outstanding.markDeliveryFailed(corr);
            console.warn(`[mentor] deliverToMentee transport failed (corr=${corr}, mentee=${menteeAgent}):`, err instanceof Error ? err.message : String(err));
            if (reservation.exhausted) {
              escalateMentorDeliveryExhaustion(
                reservation.contentKey,
                reservation.attempt,
                `${reservation.attempt} transport attempts for the same normalized mentor content threw before delivery confirmation`,
              );
            }
            return { delivered: false, reason: 'transport-failed' as const };
          }
          if (delivered) {
            self.appendMentorSent(options.config.stateDir, {
              ts: Date.now(),
              fromAgent: self.config.projectName,
              toAgent: menteeAgent,
              corr,
              topicId: resolveMentorDeliveryTopic(cfg),
              message,
            });
            return { delivered: true };
          } else {
            outstanding.markDeliveryFailed(corr);
            console.warn(`[mentor] deliverToMentee did not deliver (corr=${corr}, mentee=${menteeAgent}) — no local peer + telegram fallback unavailable/blocked`);
            // The attempt remains in the content ledger. On the final allowed
            // attempt, emit the distinct delivery failure immediately instead
            // of waiting for another tick merely to discover the open breaker.
            if (reservation.exhausted) {
              escalateMentorDeliveryExhaustion(
                reservation.contentKey,
                reservation.attempt,
                `${reservation.attempt} transport attempts for the same normalized mentor content were refused`,
              );
            }
            return { delivered: false, reason: 'transport-unavailable' as const };
          }
        },
        onTickRan: () => {
          self.mentorLastTickAt = Date.now();
          self.mentorRunsToday += 1;
        },
        // --- Autonomous-fix loop ("just be Echo") services (MENTOR-AUTONOMOUS-
        //     FIX-LOOP-SPEC). Only consulted when mentor.autonomousFix.enabled.
        //     E2E-PAIRING: EXEMPT — these are internal closures wired into the
        //     existing /mentor/tick + /mentor/status routes (no new API surface);
        //     covered by MentorAutonomousGuardian.test.ts (unit) + the mentor
        //     integration/E2E suites. ---
        loopSessionAlive: (): boolean => {
          const cfg = getConfig();
          const prefix = cfg.autonomousFix?.sessionNamePrefix || 'mentor-autoloop';
          // Single-instance: a loop session is any running session whose name
          // carries the prefix. A cycle outlives many heartbeats, so this is the
          // gate that prevents spawn-storming expensive Opus sessions.
          return self.sessionManager.listRunningSessions().some((s) => s.name?.startsWith(prefix));
        },
        buildAutoloopGoal: (framework: string): string =>
          buildAutoloopGoal({
            menteeAgentName: getConfig().menteeAgentName || `instar-${framework}`,
            menteeFramework: framework,
            // Report into the human's topic (autonomousFix.reportTopicId), else
            // the resolved mentor/mentee delivery topic.
            reportTopicId: getConfig().autonomousFix?.reportTopicId ?? resolveMentorDeliveryTopic(getConfig()),
            menteeTopicId: getConfig().menteeTopicId,
          }),
        spawnLoopSession: async (goal: string, model: string): Promise<{ sessionName: string }> => {
          const cfg = getConfig();
          const prefix = cfg.autonomousFix?.sessionNamePrefix || 'mentor-autoloop';
          const name = `${prefix}-${Date.now()}`;
          const maxCycleMinutes = cfg.autonomousFix?.maxCycleMinutes ?? 120;
          // Full-tool grant: omit allowedTools so the loop session gets Echo's
          // default toolset (bash/edit/git/gh) — it must actually be able to
          // ship fixes. Opus by config (Justin's constraint: all fixing on Opus).
          // spawnSession resolves once the session has STARTED (not completed),
          // so the guardian returns 'spawned' immediately while the cycle runs.
          // disableProjectMcp: a headless one-shot session that inherits the
          // project .mcp.json HANGS on boot (the auth-required remote MCP servers
          // can't OAuth headless). The loop uses built-in tools + bash + curl, not
          // MCP — so spawn with NO project MCP servers (verified: 4.5-min stall →
          // ~9s boot). Found by the live dogfood of the autonomous-fix loop.
          await self.sessionManager.spawnSession({
            name,
            prompt: goal,
            model: model || 'opus',
            maxDurationMinutes: Math.max(5, maxCycleMinutes),
            disableProjectMcp: true,
          });
          return { sessionName: name };
        },
        now: () => Date.now(),
      },
      getConfig,
    );
  }

  /**
   * agent-work-cards-default §3: the request-to-card gate joins the Work Board runtime to the commitments, the durable
   * message rows (Telegram log, app conversation events), the device registry and the team record. Every input the gate
   * reads is a recorded fact on THIS machine; absent pieces leave the gate inert (a commitment then reads
   * `cardPending` with a retryable reason, never a silent nothing).
   */
  /**
   * User Intent Alignment (docs/specs/user-intent-alignment.md): on for an agent with an owner channel through the
   * development-agent gate. Builds the runtime from this server's pieces; the routes read it from its module holder.
   */
  private attachIntentAlignment(options: ConstructorParameters<typeof AgentServer>[0]): void {
    void (async () => {
      const rt = await import('../intentAlignment/runtime.js');
      if (rt.getIntentAlignmentRuntime()) return;
      const cfg = this.config as unknown as Parameters<typeof rt.hasOwnerChannel>[0] & { userIntentAlignment?: { enabled?: boolean }; developmentAgent?: boolean };
      if (!rt.hasOwnerChannel(cfg)) return;
      const pairing = this.mobilePairing;
      const telegram = options.telegram ?? null;
      const appStore = options.appConversations?.store ?? null;
      const teamPeople = () => pairing?.teamLog()?.state().people ?? new Map<string, { personKey: string; links: Record<string, string | number> }>();
      const live = options.liveConfig?.get ? { get: <T,>(k: string, d: T) => options.liveConfig!.get!<T>(k, d) } : undefined;
      const selfId = options.meshSelfId ?? 'local';
      const ownerCaller = () => ({ principal: { kind: 'bearer' as const }, actor: { type: 'agent' as const, placeKey: 'owner-reach' }, access: pairing?.teamLog()?.vector() ?? {}, reader: { kind: 'owner' as const } });
      const docLink = (id: string): string | null => { const o = pairing?.pairingOrigin()?.origin; return o ? `${o}/docs/${id}` : null; };
      const cosTopic = (): number | null => { try { const n = Number(options.state.get<number | string>('chief-of-staff-topic')); return Number.isSafeInteger(n) && n > 1 ? n : null; } catch { return null; /* @silent-fallback-ok — no Chief of Staff topic yet */ } };
      const sessions = () => options.sessionManager.listRunningSessions() as never;
      const sessionForKey = (ck: string): string | null => {
        const tg = /^telegram:(-?\d+)$/.exec(ck);
        const hit = (options.sessionManager.listRunningSessions() as Array<{ tmuxSession: string; telegramTopicId?: number }>).find((x) => tg && x.telegramTopicId === Number(tg[1]));
        return hit?.tmuxSession ?? null;
      };
      const ghExec = (await import('../core/githubRuntime.js')).createAuthenticatedGhExec({ stateDir: this.config.stateDir });
      rt.startUserIntentAlignment({
        config: cfg as never, liveConfig: live, machineId: selfId,
        // GitHub's answer as it stands: a run without an answer throws, which the review counts as not read.
        gh: async (args) => JSON.parse((await ghExec(args)).stdout) as unknown,
        // The update check this server already makes; no question of its own.
        latestRelease: options.updateChecker ? async () => options.updateChecker!.getLastCheck()?.latestVersion ?? null : undefined,
        telegram: telegram as never,
        telegramLogPath: () => telegram?.getLogPath() ?? null,
        slack: (options.slack ?? null) as never,
        appStore: appStore as never,
        clearJudgedText: () => options.judgmentProvenance?.clearJudgedText(),
        identity: {
          machineId: selfId,
          // With no team record, the same owner the Work Board uses (routes.ts workBoardOwnerKey): the registry's owner, else
          // `owner`. Without this every owner message was 'no-requester' on an agent that never set up a team.
          ownerPersonKey: () => pairing?.teamLog()?.state().ownerPersonKey ?? options.sessionManager.memoryPrivacyStatus?.()?.ownerUserId ?? 'owner',
          deviceRecord: (deviceId) => { const d = pairing?.devices.get(deviceId); return d ? { status: String(d.status), ...(d.revokedAt ? { revokedAt: d.revokedAt } : {}), ...(d.userId ? { userId: d.userId } : {}), ...(d.role ? { role: d.role } : {}) } : null; },
          telegramOwnerId: () => pairing?.ownerIdentity().telegramOwnerId ?? telegram?.getOwnerUserId() ?? null,
          teamPersonForTelegramId: (id) => { for (const p of teamPeople().values()) for (const [k, v] of Object.entries(p.links ?? {})) if (/telegram/i.test(k) && String(v) === String(id)) return p.personKey; return null; },
          slackOwnerId: () => pairing?.ownerIdentity().slackOwnerUserId ?? null,
          teamPersonForSlackId: (id) => { for (const p of teamPeople().values()) for (const [k, v] of Object.entries(p.links ?? {})) if (/slack/i.test(k) && String(v) === id) return p.personKey; return null; },
        },
        isConfined: (ck) => pairing?.teamLog()?.isConfined(ck.startsWith('app:') ? ck.slice(4) : ck) ?? false,
        intelligence: options.intelligence ?? null,
        sendMessage: options.messageRouter ? async (to, subject, body, episodeId) => {
          const r = await options.messageRouter!.send({ agent: this.config.projectName, session: 'server', machine: selfId }, { agent: this.config.projectName, session: to, machine: 'local' }, 'handoff', 'medium', subject, `${body}\n\n(episode ${episodeId})`);
          return r.phase !== 'failed';
        } : undefined,
        upsertDocument: async (docId, title, markdown) => {
          const docs = this.openDocuments(this.config.stateDir); if (!docs) return null;
          const caller = ownerCaller() as never;
          try {
            if (docId) { docs.service.revise(docId, caller, { markdown }); return { id: docId, url: docLink(docId) }; }
            const t = telegram?.getLifelineTopicId?.();
            const primary = typeof t === 'number' && t > 0 ? `telegram:${t}` : null;
            if (!primary) return null;
            const r = docs.service.create(caller, { title, markdown, primary });
            return { id: r.id, url: docLink(r.id) };
          } catch (e) { console.warn(`[intent] summary document not written: ${e instanceof Error ? e.message : String(e)}`); return null; }
        },
        documentsIn: (ck, since) => {
          const docs = this.openDocuments(this.config.stateDir); if (!docs) throw new Error('documents-off');
          return rt.documentsSince(this.config.stateDir, docs.service.listForConversation(ck, ownerCaller() as never, { primaryOnly: true }), ck, since);
        },
        documentTitle: (id) => {
          try { return this.openDocuments(this.config.stateDir)?.service.metadata(id, ownerCaller() as never).title ?? null; }
          catch { return null; /* @silent-fallback-ok — a link that leads to no document of this agent is no delivery */ }
        },
        devicesOf: (personKey) => (pairing?.devices.list() ?? []).filter((d) => d.status === 'active' && (d.userId ?? 'owner') === personKey).map((d) => ({ deviceId: d.id, appBuild: (d as { appBuild?: string }).appBuild ?? null })),
        sessions,
        chiefOfStaffSession: () => { const t = cosTopic(); return t ? sessionForKey(`telegram:${t}`) : null; },
        chiefOfStaffChat: () => { const t = cosTopic(); return t ? `telegram:${t}` : null; },
      });
    })().catch((e) => console.warn(`[intent] User Intent Alignment not started: ${e instanceof Error ? e.message : String(e)}`));
  }

  private attachWorkBoardRequestGate(options: ConstructorParameters<typeof AgentServer>[0]): void {
    const runtime = options.workBoard?.() ?? null;
    const tracker = options.commitmentTracker ?? null;
    const pairing = this.mobilePairing;
    if (!runtime || !tracker || !pairing) return;
    if (runtime.gate) return; // already attached (a test rig, or an earlier wiring): never overwrite its seams
    const selfId = options.meshSelfId ?? 'local';
    const telegram = options.telegram ?? null;
    const appStore = options.appConversations?.store ?? null;
    const cos = options.chiefOfStaffLoop ?? null;
    const projectKeyFor = (candidates: string[]): string | null => {
      let rows: Array<{ conversationKey: string }> = [];
      try { rows = cos?.projectsSummary() ?? []; } catch { /* @silent-fallback-ok: an unreadable project list puts the card in General, which the agent can move */ rows = []; }
      // The same join as the Work page: a project of the registry that nobody tracks is a project too.
      const cosTopic = this.state.get<number>('chief-of-staff-topic');
      const registry = readRegistryTopics({ tracker: options.initiativeTracker ?? null, topicName: () => null, otherMachine: () => false,
        chiefOfStaffTopicId: typeof cosTopic === 'number' ? cosTopic : null, closedProjects: () => cos?.closedProjects?.() ?? new Map() }).topics;
      const keys = new Set([...rows, ...registry].map((r) => r.conversationKey));
      return candidates.find((k) => keys.has(k)) ?? null;
    };
    const teamPeople = () => pairing.teamLog()?.state().people ?? new Map<string, { personKey: string; links: Record<string, string | number> }>();
    runtime.attachRequestGate({
      operatorConversation: (conversationKey) => {
        const tg = /^telegram:(-?\d+)$/.exec(conversationKey);
        if (tg) return telegram ? { ok: true, projectKey: projectKeyFor([conversationKey]) } : { ok: false };
        if (conversationKey.startsWith('slack:')) return options.slack ? { ok: true, projectKey: projectKeyFor([conversationKey]) } : { ok: false };
        // An app conversation that exists here (a card's own conversation links to its card inside the gate).
        if (!appStore || !appStore.getConversation(conversationKey)) return { ok: false };
        return { ok: true, projectKey: projectKeyFor([`app:${conversationKey}`, conversationKey]) };
      },
      telegramRow: telegram ? (topicId, messageId) => {
        const r = telegram.findTopicMessage(topicId, messageId, Date.now() - 30 * 86_400_000);
        return { entry: r.entry as never, ...(r.unreadable ? { unreadable: true } : {}), ...(r.budgetExceeded ? { budgetExceeded: true } : {}) };
      } : undefined,
      appRow: appStore ? (conversationKey, messageId) => {
        const ev = appStore.getMessageEvent(conversationKey, messageId) as { kind?: string; role?: 'operator' | 'agent'; text?: string; origin?: { deviceId?: string }; senderRole?: 'owner' | 'msp' | 'team'; senderPerson?: { machineId: string; userId: string } } | null;
        if (!ev || (ev.kind !== 'message' && ev.kind !== 'media-message') || !ev.role || typeof ev.text !== 'string') return null;
        return { role: ev.role, text: ev.text, deviceId: ev.origin?.deviceId ?? null, senderRole: ev.senderRole, senderPerson: ev.senderPerson };
      } : undefined,
      newestMessages: (conversationKey) => {
        const tg = /^telegram:(-?\d+)$/.exec(conversationKey);
        const rows = tg
          ? (telegram?.getTopicHistory(Number(tg[1]), 50) ?? []).filter((r) => r.fromUser).map((r) => ({ messageId: String(r.messageId), at: r.timestamp }))
          : (appStore?.getConversation(conversationKey) ? appStore.browseMessages(conversationKey, null, 50).messages : []).filter((m) => m.role === 'operator').map((m) => ({ messageId: m.messageId, at: m.at }));
        return rows.reverse();
      },
      deviceRecord: (deviceId) => {
        const d = pairing.devices.get(deviceId);
        return d ? { status: String(d.status), ...(d.revokedAt ? { revokedAt: d.revokedAt } : {}), ...(d.userId ? { userId: d.userId } : {}), ...(d.role ? { role: d.role } : {}) } : null;
      },
      telegramOwnerId: () => pairing.ownerIdentity().telegramOwnerId ?? telegram?.getOwnerUserId() ?? null,
      teamPersonForTelegramId: (id) => {
        for (const p of teamPeople().values()) for (const [k, v] of Object.entries(p.links ?? {})) if (/telegram/i.test(k) && String(v) === String(id)) return p.personKey;
        return null;
      },
      slackOwnerId: () => pairing.ownerIdentity().slackOwnerUserId ?? null,
      teamPersonForSlackId: (id) => {
        for (const p of teamPeople().values()) for (const [k, v] of Object.entries(p.links ?? {})) if (/slack/i.test(k) && String(v) === id) return p.personKey;
        return null;
      },
      commitments: {
        list: () => {
          const own = tracker.getAll().map((c) => ({ ...c, originMachineId: c.originMachineId ?? selfId }));
          const replicas = (options.commitmentReplicaStore?.allReplicas() ?? []).flatMap((r) => r.records.map((c) => ({ ...c, originMachineId: c.originMachineId ?? r.ownerMachineId })));
          return [...own, ...replicas] as never;
        },
        annotate: (id, patch) => { tracker.annotateCard(id, patch); },
        supersedeSentinels: (conversationKey, userRequest, agentResponse, byId) => tracker.supersedeSentinelsFor(conversationKey, userRequest, agentResponse, byId),
      },
      teamKey: () => pairing.teamLog()?.state().ownerPersonKey ?? 'owner',
      agentArchivePeers: () => agentArchivePeersFrom(options.machinePoolRegistry, options.meshSelfId ?? null, Date.now()),
      log: (event, detail) => {
        console.log(`  [work-board] ${event} ${JSON.stringify(detail)}`);
        // Maturation evidence (workBoard.agentWorkCards ladder): one `fired` per card the gate wrote, one `error` per refusal.
        if (event === 'work-board-request-card-written') featureEvidence.record('workBoard.agentWorkCards', { kind: 'fired', reason: detail.backfill ? 'backfill' : 'gate' });
        else if (event === 'work-board-request-card-refused') featureEvidence.record('workBoard.agentWorkCards', { kind: 'error', reason: String(detail.error ?? 'refused') });
      },
    });
  }

  /**
   * Initiate the server's EXISTING supervised restart — the same
   * `state/restart-requested.json` flag the auto-updater writes, which the
   * supervisor (launchd keepalive) and the ForegroundRestartWatcher already act
   * on. Deliberately NO new restart machinery
   * (docs/specs/money-layer-operator-enable-surface.md §4).
   *
   * Returns FALSE when the request could not be written, so the caller answers
   * `503` naming the reason and leaves the state unchanged rather than
   * reporting a restart that will never happen.
   */
  private async requestSupervisedRestart(reason: string, requestedBy = 'money-layer-enable'): Promise<boolean> {
    const requestedAt = new Date().toISOString();
    // planned-restart-keeps-lead §1 step 1: the lease holder extends its lease over the coming boot
    // before the request is visible. Never throws; resolves at once when there is nothing to extend.
    await announceRestartRequested({ requestedBy, reason, requestedAt });
    try {
      const flagPath = path.join(this.config.stateDir, 'state', 'restart-requested.json');
      fs.mkdirSync(path.dirname(flagPath), { recursive: true });
      const data = {
        requestedAt,
        requestedBy,
        reason,
        plannedRestart: true, // maintenance, not a crash — the supervisor reads this
        expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        pid: process.pid,
      };
      const { published } = await withRestartRequestFileAsync(flagPath, () => (
        publishRestartRequestUnderLock(flagPath, JSON.stringify(data, null, 2), readRestartRequestFile(flagPath))
      ));
      if (!published) return true;
      console.log(`[instar] supervised restart requested by ${requestedBy} (${reason})`);
      return true;
    } catch (err) {
      // @silent-fallback-ok: the error is logged and false tells the caller the restart request failed.
      console.error(`[instar] supervised restart request could not be written: ${String(err)}`);
      return false;
    }
  }

  /** Sends off a notice nobody waits for. One that cannot be written must never end the server: it leaves a line in the log. */
  private raiseNotice(kind: string, item: Parameters<NonNullable<AgentServer['telegramAdapter']>['createAttentionItem']>[0]): void {
    void Promise.resolve(this.telegramAdapter?.createAttentionItem?.(item)).catch((err: unknown) => {
      console.warn(`[attention] the ${kind} notice could not be written:`, err instanceof Error ? err.message : String(err));
    });
  }

  /**
   * Start the HTTP server.
   */
  async start(): Promise<void> {
    // Shadow observation is independent of whether overload admission is active.
    if (this.config.developmentAgent === true && process.env.INSTAR_RESOURCE_ADMISSION_SHADOW === '1') {
      try {
        const { ResourceAdmissionShadowReport } = await import('../monitoring/ResourceAdmissionShadow.js');
        const { readCachedHostPressureInputs, MIN_SAMPLE_WINDOW_MS } = await import('../monitoring/HostPressureSampler.js');
        this.sessionManager.setShadowAdmissionReport(new ResourceAdmissionShadowReport(os.hostname(), () => {
          const reading = readCachedHostPressureInputs();
          const level = reading?.kernelMemoryPressureLevel;
          const pressure = level === 1 ? 'normal' : level === 2 ? 'warning' : level === 4 ? 'critical' : undefined;
          return {
            nowMs: Date.now(),
            maxSampleAgeMs: MIN_SAMPLE_WINDOW_MS,
            sample: pressure && reading?.sampledAt !== undefined
              ? {
                  capturedAtMs: reading.sampledAt,
                  nativePressure: pressure,
                  availableBytes: reading.nativeAvailableBytes,
                  cpuUtilization: reading.cpuBusyPct ?? undefined,
                }
              : undefined,
          };
        }));
      } catch (error) {
        // @silent-fallback-ok (logged): shadow diagnostics must not block startup.
        console.warn('[ResourceAdmissionShadow] Observation unavailable:', error);
      }
    }

    // Layer 2 boot self-check (spec § 2a "Runtime dependency"). Probes the
    // sqlite3 CLI + better-sqlite3 in-process driver and emits degradation
    // events on missing/broken substrate. Never throws — Layer 2 is best-
    // effort signal infrastructure, not a critical-path dependency.
    try {
      assertSqliteAvailable();
    } catch (err) {
      // Defensive: assertSqliteAvailable is documented as non-throwing,
      // but a malformed DegradationReporter could still raise. Log and
      // continue.
      console.warn('[instar] sqlite boot self-check raised:', err);
    }

    // Layer 3 spec §3b: create boot.id SYNCHRONOUSLY before binding the
    // listener. The sentinel reads this at start() to disambiguate stale
    // leases from prior boots (PID reuse). Any I/O failure here is
    // non-fatal — boot id is best-effort infrastructure for the sentinel,
    // which is itself feature-flagged default-off.
    try {
      if (this.config.stateDir) {
        getOrCreateBootId(this.config.stateDir, this.config.version);
      }
    } catch (err) {
      console.warn('[instar] boot.id creation raised (sentinel will fail to start):', err);
    }

    // Inc-P3d boot credential-coherence sample (Caroline-class observability).
    // Signal-only: compares the agent's repo-local identity against the
    // machine's other identity surfaces (inherited env, global gitconfig) and
    // records one boot-coherence line in credential-resolution.jsonl. Pure fs
    // reads; never throws; never blocks boot.
    try {
      // stateDir is <projectDir>/.instar — the repo whose local identity is
      // the agent's expected identity is its PARENT.
      const agentRepoDir = this.config.stateDir ? path.dirname(this.config.stateDir) : process.cwd();
      const coherence = auditBootCredentialCoherence(agentRepoDir);
      if (coherence && coherence.divergences.length > 0) {
        console.warn(
          `[instar] credential-coherence: ${coherence.divergences.length} identity surface(s) diverge from the agent's repo-local identity (see .instar/audit/credential-resolution.jsonl)`,
        );
      }
    } catch (err) {
      console.warn('[instar] boot credential-coherence sample raised:', err);
    }

    return new Promise((resolve, reject) => {
      // multi-transport-mesh-comms (Layer 0.5) — when this agent is MULTI-MACHINE
      // and the mesh transport is enabled, the server listens on the Tailscale/LAN
      // interfaces (not just localhost) so peers can reach it on the advertised
      // endpoints. `meshBindActive` is computed in server.ts from the CANONICAL
      // multi-machine signal `identityManager.hasIdentity()` — NOT the near-dead
      // `config.multiMachine.enabled` field a real multi-machine agent never sets
      // (that wrong predicate shipped the bind inert in 1.3.630; caught in
      // live-verify). A SINGLE-machine agent (no identity) keeps its 127.0.0.1 bind
      // (no peers ⇒ no benefit, and we must not newly expose it on the LAN). For a
      // multi-machine agent this is strictly LESS exposure than the always-on public
      // Cloudflare tunnel it already runs (every /api/* route keeps machine-auth, the
      // dashboard its PIN, the rest the Bearer token). Reversible:
      // meshTransport.enabled:false → back to 127.0.0.1. (Decision 17.)
      const meshTransport = this.config.multiMachine?.meshTransport;
      const host = resolveMeshBindHost({
        configHost: this.config.host,
        meshBindActive: this.meshBindActive,
        meshBindHostOverride: meshTransport?.bindHost,
      });
      this.server = this.app.listen(this.config.port, host, () => {
        console.log(`[instar] Server listening on ${host}:${this.config.port}`);
        // bootReadiness.state becomes "ready" (GET /health): the real server is serving.
        bootReadiness().markReady();
        // Identity A4: reopen the home address only if the owner had asked and the network is an allowed one.
        void this.mobilePairing?.sameNetwork?.start().catch((err) => console.warn('[instar] same-network listener start failed:', err));
        // Threadline MCP over local HTTP: the boot readiness probe (D4) runs now
        // that the listener is up, against the URL built from the ACTUAL address.
        try {
          const addr = this.server?.address();
          const port = addr && typeof addr === 'object' ? addr.port : this.config.port;
          this.threadlineMcpHttp?.onListening(host, port);
        } catch (err) {
          console.warn('[instar] threadline MCP readiness probe failed to start:', err);
        }
        console.log(`[instar] Dashboard: http://${host}:${this.config.port}/dashboard`);

        // Initialize WebSocket manager after server is listening
        this.wsManager = new WebSocketManager({
          server: this.server!,
          sessionManager: this.sessionManager,
          state: this.state,
          authToken: this.config.authToken,
          // SEC-002b: accept a dst_ scoped session token on /ws (dark by default) and close the
          // stream when its session family is revoked.
          scopedSessionVerify: (token: string) => this.acceptsDashboardSession(token),
          scopedSessionOnInvalidated: (token: string, cb: () => void) => this.dashboardSessionStore.onFamilyInvalidated(token, cb),
          instarDir: this.config.stateDir,
          hookEventReceiver: this.hookEventReceiver,
          streamTicketStore: this.streamTicketStore,
          desktopStreamManager: this.desktopStreamManager ?? undefined,
          desktopMeshBroker: this.desktopMeshBroker,
          desktopMeshSigningKeyPem: this.desktopMeshBroker?.signingKeyPem(),
          desktopPeerAuth: this.machineRouteContext?.authDeps,
          poolStreamAllowRemoteInput: this.poolStreamAllowRemoteInput,
          poolStreamConnector: this.poolStreamConnector,
          selfMachineId: this.meshSelfId,
          sessionPresentationSources: () => ({ ...this.routeContext!, stateDir: this.config.stateDir }),
          resolveSessionPlatform: (tmuxSession) =>
            resolveSessionPlatform(tmuxSession, this.telegramAdapter, this.slackAdapter),
        });

        // Update route context with WebSocket manager (deferred — created after routes)
        if (this.routeContext) {
          this.routeContext.wsManager = this.wsManager;
        }

        // ── Account Follow-Me delivered-mandate consumer (WS5.2 seam #1) ──
        // A boot-sweep + periodic tick that turns an operator-approved+delivered
        // mandate into an actual login on this target machine. Idempotent (skips
        // already-pending/enrolled accounts) and authority-free (it nudges the real
        // enroll-start route, which enforces the dev-gate + deny-by-default + the
        // point-of-use mandate re-verify). Inert when there's no delivered-mandate
        // store. Boot-sweep is delayed a few seconds so routes are fully wired.
        if (this.deliveredMandateStore) {
          // .unref() both timers so they NEVER keep the event loop alive — otherwise a
          // test (or any short-lived boot) that constructs AgentServer hangs waiting for
          // these handles to drain (the CI shard-4/4 hang). Matches the sibling pollers.
          const bootSweep = setTimeout(timedTick('AgentServer:followMeConsumer(first)', () => { void this.driveDeliveredFollowMeEnrollments(); }), 8_000);
          if (typeof bootSweep.unref === 'function') bootSweep.unref();
          this.followMeConsumerTimer = setInterval(timedTick('AgentServer:followMeConsumerTimer', () => {
            void this.driveDeliveredFollowMeEnrollments();
          }), 60_000);
          if (typeof this.followMeConsumerTimer.unref === 'function') this.followMeConsumerTimer.unref();
        }

        // ── Token Ledger Poller ─────────────────────────────────────────
        // 60s tick scans `~/.claude/projects/*/*.jsonl` and rolls up into
        // the token_events table. Strictly read-only against source files.
        // On Codex-engine hosts it ALSO scans this agent's Codex rollouts
        // (`$CODEX_HOME/sessions`, attributed by cwd) into the separate
        // codex_token_sessions table — closing the "ledger blind to Codex"
        // gap. process.cwd() is the agent's project dir (launchd sets the
        // server's working directory to it), matching session_meta.cwd.

        // §3f: with no token-ledger poller to ride, the copy pass keeps the same 60 s cadence itself.
        if (this.transcriptCheckpointTick && !this.tokenLedger) {
          const tick = this.transcriptCheckpointTick;
          this.transcriptCheckpointTimer = setInterval(timedTick('AgentServer:transcriptCheckpointTimer', () => { void tick().catch(() => { /* @silent-fallback-ok — the pass records its own errors as evidence */ }); }), 60_000);
          if (typeof this.transcriptCheckpointTimer.unref === 'function') this.transcriptCheckpointTimer.unref();
        }
        if (this.tokenLedger) {
          try {
            this.tokenLedgerPoller = new TokenLedgerPoller({
              ledger: this.tokenLedger,
              codexProjectDir: process.cwd(),
              // Idle-aware cadence (Responsible Resource Usage): back off the
              // JSONL scan while no sessions are running — there are no new
              // tokens to attribute, so the full-cadence scan is wasted.
              isIdle: () => this.sessionManager.listRunningSessions().length === 0,
              afterTick: async () => {
                await this.apprenticeshipCycleSlaMonitor?.tick();
                await this.geminiCapacityEscalationMonitor?.tick();
                // §3f: copy new transcript rows on the same cadence that sees them grow.
                await this.transcriptCheckpointTick?.();
              },
            });
            this.tokenLedgerPoller.start();
          } catch (err) {
            console.warn('[instar] token-ledger poller start failed:', err);
            // §3f: the copy pass must not stop with the poller; it keeps the same cadence itself.
            if (this.transcriptCheckpointTick && !this.transcriptCheckpointTimer) {
              const tick = this.transcriptCheckpointTick;
              this.transcriptCheckpointTimer = setInterval(timedTick('AgentServer:transcriptCheckpointTimer(retimed)', () => { void tick().catch(() => { /* @silent-fallback-ok — the pass records its own errors as evidence */ }); }), 60_000);
              if (typeof this.transcriptCheckpointTimer.unref === 'function') this.transcriptCheckpointTimer.unref();
            }
          }

          // ── Burn-detection auto-heal system ──────────────────────────
          // Wires the six phases together. Detector polls the ledger,
          // emits degradation events; runbook subscribes via the existing
          // DegradationReporter healer surface; verifier schedules the
          // post-throttle re-sample. The full pipeline is signal-only on
          // observation paths and Tier-2 Remediator authority on decision
          // paths — see docs/specs/token-burn-detection-and-self-heal.md.
          //
          // Operator control: `monitoring.burnDetection.*` (all optional;
          // absence preserves the shipped defaults). `enabled: false` is the
          // master kill-switch — the whole system stays down. The other knobs
          // (absoluteShareThreshold, absoluteShareActivityFloorTokens,
          // alertTopicId, autoThrottle, autoThrottleOnUnknown) tune behaviour
          // without code changes. The activity floor is the 2026-06-03 fix that
          // stops a finished heavy session re-alarming for a full 24h.
          const burnCfg = this.config.monitoring?.burnDetection;
          if (burnCfg?.enabled === false) {
            console.log('[instar] burn-detection disabled via monitoring.burnDetection.enabled=false');
          } else {
            try {
              const ledger = this.tokenLedger;
              const reporter = DegradationReporter.getInstance();
              const gate = LlmRateGate.instance();
              const telegram = this.telegramAdapter;
              // notify:false keeps detection and the automatic slowdown but sends no
              // Telegram alert (a message to a person that is not his to act on).
              const burnAlertDelivery = burnCfg?.notify !== false && telegram && typeof (telegram as { sendToTopic?: unknown }).sendToTopic === 'function'
                && typeof (telegram as { createAttentionItem?: unknown }).createAttentionItem === 'function'
                ? new BurnAlertDelivery({
                    sendToTopic: (topicId, text) => withNotificationEnvelope(stampSpendNotification(), async () => (telegram)!.sendToTopic(topicId, text)),
                    raiseAttention: (item) => telegram.createAttentionItem(item),
                    hasAttentionItem: (id) => telegram.getAttentionItem(id) !== undefined,
                    stateFile: this.config.stateDir
                      ? path.join(this.config.stateDir, 'state', 'burn-alert-delivery.json')
                      : undefined,
                  })
                : undefined;
              if (burnAlertDelivery) {
                void burnAlertDelivery.recoverPending().catch((err: unknown) => {
                  console.error(`[burn-detection] pending terminal notice recovery failed: ${(err as Error)?.message ?? err}`);
                });
              }
              const sendTelegram = burnAlertDelivery
                ? (topicId: number, text: string) => burnAlertDelivery.deliver(topicId, text)
                : undefined;

              // Build partial configs WITHOUT undefined keys — a `{ x: undefined }`
              // override would clobber the constructor's default for x.
              const runbookConfig: Partial<BurnThrottleConfig> = {};
              if (burnCfg?.autoThrottle !== undefined) runbookConfig.autoThrottle = burnCfg.autoThrottle;
              if (burnCfg?.autoThrottleOnUnknown !== undefined) runbookConfig.autoThrottleOnUnknown = burnCfg.autoThrottleOnUnknown;

              const detectorConfig: Partial<BurnDetectionConfig> = {};
              if (burnCfg?.absoluteShareThreshold !== undefined) detectorConfig.absoluteShareThreshold = burnCfg.absoluteShareThreshold;
              if (burnCfg?.absoluteShareActivityFloorTokens !== undefined) detectorConfig.absoluteShareActivityFloorTokens = burnCfg.absoluteShareActivityFloorTokens;

              this.burnThrottleRunbook = new BurnThrottleRunbook({
                gate,
                sendTelegram,
                alertTopicId: burnCfg?.alertTopicId,
                config: runbookConfig,
              });
              this.burnVerifier = new BurnVerifier({ ledger, sendTelegram, alertTopicId: burnCfg?.alertTopicId });
              registerBurnDetectionSubscriber(reporter, this.burnThrottleRunbook, (outcome, event) => {
                this.burnVerifier!.scheduleVerification(outcome, event);
              });
              this.burnDetector = new BurnDetector({
                ledger,
                reporter,
                config: detectorConfig,
                // §8 ultra-cap monitor rides this tick (no new poller —
                // FABLE-MODEL-ESCALATION-SPEC round-3 Integration-NEW-2).
                ...(this.ultraCapMonitor ? { ultraCapMonitor: this.ultraCapMonitor } : {}),
              });
              this.burnDetector.start();
              console.log('[instar] burn-detection auto-heal system started');
            } catch (err) {
              console.warn('[instar] burn-detection start failed (non-fatal):', err);
            }
          }
        }

        // ── Mentee receiver wiring (MENTOR-LIVE-READINESS-SPEC §Recipient side) ──
        // Installs the agent-message hook on the PRIMARY TelegramAdapter so
        // inbound mentor PROMPTS from allowlisted mentor agents are routed
        // to a mentee role-handler (spawn session → bounded-wait →
        // mentor-reply). Ships dormant: `mentee.enabled` defaults false.
        // No-ops cleanly when `telegramAdapter === null` (agents without
        // Telegram) or when the config block is incomplete (each missing
        // piece logs one line and bails — no partial wiring).
        try {
          this.installMentorMessageHook();
        } catch (err) {
          console.warn('[mentee] receiver wiring raised (non-fatal):', err);
        }

        // ── Layer 3 DeliveryFailureSentinel — recovery is the safe default ──
        // Spec § 3j: `monitoring.deliveryFailureSentinel.enabled` defaults
        // false. The sentinel only spins up when an operator explicitly
        // opts in. Layer 1 + Layer 2 ship unconditionally; Layer 3 is the
        // opt-in upgrade for general delivery resilience.
        const monitoringCfg = (this.config as { monitoring?: { deliveryFailureSentinel?: { enabled?: boolean } } }).monitoring;
        // A durable accepted outbound row must always have a running owner.
        // Preserve an explicit legacy `enabled:false` opt-out, but omitted
        // configuration resolves to recovery mode for existing agents.
        const sentinelEnabled = monitoringCfg?.deliveryFailureSentinel?.enabled !== false;
        if (sentinelEnabled && this.config.stateDir) {
          try {
            this.startDeliverySentinel().catch((err) => {
              console.warn('[instar] delivery-failure-sentinel start failed:', err);
            });
          } catch (err) {
            console.warn('[instar] delivery-failure-sentinel start raised:', err);
          }
        }

        // Ingestion source `ci` (spec §3.1) — start the poller (constructed
        // gated on sources.ci) after listen, like the token-ledger poller.
        if (this.ciFailurePoller) {
          try {
            this.ciFailurePoller.start();
          } catch (err) {
            console.warn('[instar] ci-failure poller start failed:', err);
          }
        }
        // Ingestion source `revert` (spec §3.2).
        if (this.revertDetector) {
          try {
            this.revertDetector.start();
          } catch (err) {
            console.warn('[instar] revert-detector start failed:', err);
          }
        }
        // Ingestion source: a record for every landed fix.
        if (this.landedFixRecorder) {
          try {
            this.landedFixRecorder.start();
          } catch (err) {
            console.warn('[instar] landed-fix-recorder start failed:', err);
          }
        }

        resolve();
      });
      this.server.on('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE') {
          reject(new Error(`Port ${this.config.port} is already in use. Is another instar server running?`));
        } else {
          reject(err);
        }
      });
    });
  }

  /**
   * Spin up the Layer 3 DeliveryFailureSentinel. Opens the per-agent
   * pending-relay SQLite store (creating it lazily if needed), wires
   * the sentinel into the WebSocket event stream so `delivery_failed`
   * events drive recovery in <1s, and arms the watchdog tick.
   *
   * Failures here are isolated — the sentinel is opt-in default-OFF
   * infrastructure, not a critical-path dependency. Any error here is
   * logged and the rest of the server continues running.
   */
  /**
   * WS5.2 Account Follow-Me — the DELIVERED-MANDATE CONSUMER (seam #1 of the live-proof fix).
   *
   * After the operator taps Approve on their dashboard, the mandate is issued + delivered to THIS
   * (target) machine's DeliveredMandateStore — but nothing turned that into an actual login, so the
   * proof stalled with "machine logging in now" then silence (2026-06-18, topic 13481). This sweep is
   * the missing caller: it walks the delivered-mandate store and drives the enroll-start for each
   * account-follow-me mandate that hasn't already produced a pending login or an enrolled account.
   *
   * Idempotent + re-mint-safe by construction (no separate single-flight store needed): it SKIPS any
   * account that already has a pending login (in-flight) or is already in the pool (done), so a fresh
   * tick never re-drives a login that's underway or complete. It reuses the REAL enroll-start route
   * (self-POST to localhost) so all auth/gate/email-resolution/device-code logic stays in one place —
   * including the point-of-use mandate re-verify and the seam #2 peer-view email resolution. The route
   * enforces the dev-gate (503 when off) + deny-by-default, so this consumer carries NO authority of
   * its own; it only nudges the route for mandates the operator already approved + delivered.
   */
  /* @self-action-controller: follow-me-enrollment-consumer */
  private async driveDeliveredFollowMeEnrollments(): Promise<void> {
    if (this.followMeConsumerRunning) return; // re-entrancy guard (a slow tick must not overlap)
    if (!this.deliveredMandateStore) return;
    if (this.subscriptionEmailBarrier?.isBlocking()) return;
    this.followMeConsumerRunning = true;
    try {
      const now = Date.now();
      const delivered = this.deliveredMandateStore.list().filter((r) => {
        const m = r.portable?.mandate;
        if (!m || m.revoked) return false;
        if (m.expiresAt && Date.parse(m.expiresAt) <= now) return false;
        return (m.authorities ?? []).some((a) => a.action === 'account-follow-me' && (a.bounds ?? {}).accountId);
      });
      if (delivered.length === 0) return;

      const host = this.config.host || '127.0.0.1';
      const base = `http://${host}:${this.config.port}`;
      const authHeader = { Authorization: `Bearer ${this.config.authToken ?? ''}` };
      this.followMeConsumerBackoff ??= new FollowMeConsumerBackoffStore(this.config.stateDir);
      const targetMachineId =
        (this.config as InstarConfig & { machineId?: string }).machineId ?? 'local';

      // Build the set of accounts already handled (pending login in flight, or already enrolled) so a
      // tick never re-drives — the durable idempotency (pending logins + pool both persist on disk).
      const handled = new Set<string>();
      try {
        const [pl, sp, poolScope] = await Promise.all([
          fetch(`${base}/subscription-pool/pending-logins`, { headers: authHeader, signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch(`${base}/subscription-pool`, { headers: authHeader, signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch(`${base}/subscription-pool?scope=pool`, { headers: authHeader, signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]) as [
          { logins?: Array<{ id?: string }> } | null,
          { accounts?: Array<{ id?: string }> } | null,
          { accounts?: Array<{ id?: string; email?: string }>; emailGaps?: Array<{ accountId?: string }> } | null,
        ];
        for (const l of pl?.logins ?? []) if (l?.id) handled.add(l.id);
        for (const a of sp?.accounts ?? []) if (a?.id) handled.add(a.id);
        const evidenceFor = (accountId: string, mandateIds: string[]) => {
          const holderEmails = (poolScope?.accounts ?? [])
            .filter((account) => account.id === accountId && typeof account.email === 'string')
            .map((account) => account.email!.trim().toLowerCase())
            .sort();
          const gaps = (poolScope?.emailGaps ?? []).filter((gap) => gap.accountId === accountId).length;
          return {
            identityEvidenceKey: JSON.stringify({ holderEmails, gaps }),
            identityResolved: gaps === 0 && new Set(holderEmails).size === 1,
            authoritySetKey: JSON.stringify([...mandateIds].sort()),
          };
        };

      const seenPairs = new Set<string>();
      for (const rec of delivered) {
        const m = rec.portable.mandate;
        const accountId = ((m.authorities ?? []).find((a) => a.action === 'account-follow-me')?.bounds ?? {}).accountId as string | undefined;
        if (!accountId || handled.has(accountId)) continue; // already pending or enrolled — never re-drive
        const backoffKey = followMeBackoffKey(accountId, targetMachineId);
        if (seenPairs.has(backoffKey)) continue;
        seenPairs.add(backoffKey);
        const mandateIds = delivered
          .filter((candidate) => (candidate.portable.mandate.authorities ?? []).some(
            (authority) => authority.action === 'account-follow-me' &&
              (authority.bounds ?? {}).accountId === accountId,
          ))
          .map((candidate) => candidate.id);
        const evidence = evidenceFor(accountId, mandateIds);
        if (!this.followMeConsumerBackoff.shouldAttempt(backoffKey, now, evidence)) continue;
        try {
          const resp = await fetch(`${base}/subscription-pool/follow-me/enroll/start`, {
            method: 'POST',
            headers: { ...authHeader, 'Content-Type': 'application/json' },
            body: JSON.stringify({ mandateId: rec.id, accountId }),
            // Generous bound (the device-code drive legitimately runs up to ~180s) but never
            // unbounded — so a wedged drive can't hang the loop / a test process.
            signal: AbortSignal.timeout(200_000),
          });
          const ok = resp.ok;
          let code: string | undefined;
          if (!ok) {
            const body = await resp.json().catch(() => null) as { code?: unknown } | null;
            if (typeof body?.code === 'string') code = body.code;
          }
          if (ok) {
            handled.add(accountId);
            this.followMeConsumerBackoff.clear(backoffKey);
          } else {
            const state = this.followMeConsumerBackoff.recordFailure(
              backoffKey,
              classifyFollowMeFailure(resp.status, code),
              now,
              evidence,
              code,
            );
            console.log(
              `[follow-me-consumer] enroll-start ${accountId} → ${resp.status}/${code ?? 'unclassified'}; ` +
              `${state.parkedAt ? 'parked' : `attempt ${state.attempts}/4`}`,
            );
          }
        } catch (err) {
          this.followMeConsumerBackoff.recordFailure(backoffKey, 'other', now, evidence);
          console.warn(`[follow-me-consumer] enroll-start self-call failed for ${accountId} (mandate ${rec.id}):`, err);
        }
      }
      } catch { /* best-effort — a read failure just means the next tick retries the read */ }
    } catch (err) {
      console.warn('[follow-me-consumer] sweep failed (non-fatal):', err);
    } finally {
      this.followMeConsumerRunning = false;
    }
  }

  private async startDeliverySentinel(): Promise<void> {
    const stateDir = this.config.stateDir;
    const agentId = this.config.projectName;
    if (!stateDir || !agentId) return;

    let store: PendingRelayStore;
    try {
      store = PendingRelayStore.open(agentId, stateDir);
    } catch (err) {
      console.warn('[delivery-sentinel] pending-relay-store open failed; sentinel disabled:', err);
      return;
    }
    this.deliveryStore = store;
    // §2.1 redrive exemption (outbound-jargon-filepath-gap): let the reply
    // route validate an X-Instar-DeliveryId against an ACTUAL queue row so a
    // legacy kindless redrive is exempt from the bypass breadcrumb while a
    // fabricated header is not. Read-only, best-effort.
    if (this.routeContext) {
      this.routeContext.pendingRelayLookup = (deliveryId: string) => {
        try {
          return store.findByDeliveryId(deliveryId) !== null;
        } catch {
          /* @silent-fallback-ok — observe-only breadcrumb exemption: a store read failure means no exemption (false), never an error surface */
          return false;
        }
      };
    }

    const bootId = (await import('./boot-id.js')).getCurrentBootId();
    if (!bootId) {
      console.warn('[delivery-sentinel] bootId not initialized; sentinel cannot start');
      return;
    }

    const configPath = path.join(stateDir, 'config.json');

    // L0 zombie-free delivery invariant (drive12 UX-first spec, Increment 1):
    // fleet DEFAULT-ON since v1.3.953 (operator go-fleet 2026-07-24 after
    // test+dev soak) — absence of the top-level `outboundQueueExpiry` block
    // arms the guard; an explicit `enabled: false` keeps an install dark.
    // Per-queue-class max age comes from the shipped data file (0 ⇒ no expiry,
    // the data-edit rollback sentinel). Resolution failures fail SAFE: guard
    // stays dark, sentinel unaffected.
    let l0AgeGuard: { enabled: boolean; maxAgeMs: number } | undefined;
    try {
      const armed =
        (this.config as unknown as { outboundQueueExpiry?: { enabled?: boolean } }).outboundQueueExpiry?.enabled !== false;
      if (armed) {
        // Packaging convention for runtime-read shipped JSON is <pkg>/src/data/
        // (cf. DEFAULT_MIRROR_PATH) — plain tsc emits no JSON into dist/, so a
        // dist-relative '../data/...' would ENOENT on every deployed install.
        // '../../src/data/...' resolves correctly from BOTH layouts
        // (dist/server/ and src/server/); wiring-integrity test pins this.
        const dataUrl = new URL('../../src/data/outbound-queue-expiry.json', import.meta.url);
        const parsed = JSON.parse(await fs.promises.readFile(dataUrl, 'utf-8')) as {
          queues?: Record<string, { maxAgeHours?: number }>;
        };
        const hours = parsed.queues?.['delivery-recovery']?.maxAgeHours ?? 0;
        l0AgeGuard = { enabled: true, maxAgeMs: Math.max(0, hours) * 60 * 60 * 1000 };
      }
    } catch (err) {
      console.warn('[delivery-sentinel] L0 age-guard policy resolution failed; guard stays dark:', err);
    }

    const sentinel = new DeliveryFailureSentinel(
      {
        store,
        configPath,
        readConfig: () => ({
          port: this.config.port,
          authToken: this.config.authToken ?? '',
          agentId,
        }),
        bootId,
        toneGate: this.toneGate,
        recoverOrigin: this.routeContext?.telegramOrigin ? () => this.routeContext!.telegramOrigin!.recoverHeld() : undefined,
        subscribeFailureEvents: this.wsManager
          ? (listener) => {
              const handler = (event: Record<string, unknown>) => {
                if (event.type === 'delivery_failed' && event.agentId === agentId) {
                  listener(event as unknown as { delivery_id: string; topic_id: number; agentId: string });
                }
              };
              return this.wsManager!.subscribeEvents(handler);
            }
          : undefined,
      },
      l0AgeGuard ? { l0AgeGuard } : {},
    );
    this.deliverySentinel = sentinel;
    await sentinel.start();
    console.log(
      `[instar] delivery-failure-sentinel started (Layer 3 recovery active${l0AgeGuard ? `; L0 age-guard armed at ${Math.round(l0AgeGuard.maxAgeMs / 3_600_000)}h` : ''})`,
    );
  }

  /**
   * Stop the HTTP server gracefully.
   * Closes keep-alive connections after a timeout to prevent hanging.
   */
  async stopGraphSourceInventory():Promise<void>{await this.graphSourceInventory.close();}
  /** Attribution paper trail: built only when the dev-agent gate resolves it on. Null means every route 503s. */
  private createAttribution(options: ConstructorParameters<typeof AgentServer>[0], routeCtx: import('./routes.js').RouteContext): AttributionRuntime | null {
    const config = options.config;
    if (!config.stateDir || !resolveDevAgentGate(config.attribution?.enabled, config)) return null;
    const readLive = (): AttributionConfig | undefined => options.liveConfig?.get?.<AttributionConfig | undefined>('attribution', undefined) ?? config.attribution;
    let users: UserManager | null = null;
    return new AttributionRuntime({
      stateDir: config.stateDir,
      projectDir: config.projectDir,
      machineId: options.meshSelfId ?? 'local',
      machineName: options.meshSelfId ?? 'local',
      intelligence: options.intelligence,
      config: readLive,
      isEnabled: () => resolveDevAgentGate(readLive()?.enabled, config),
      users: () => {
        try { return users ??= new UserManager(config.stateDir, config.users); } catch { /* @silent-fallback-ok — no users file names nobody, which reads identity-unverified */ return null; }
      },
      topicMemory: () => routeCtx.topicMemory ?? null,
      threadLog: () => routeCtx.threadLog ?? null,
      appStore: () => routeCtx.appConversations?.store ?? null,
      configuredOwnerUid: () => routeCtx.telegram?.getOwnerUserId?.() ?? config.monitoring?.promptGate?.ownerId,
      slackOwnerUserId: () => config.mobilePairing?.slackOwnerUserId ?? null,
      peers: () => (options.resolvePeerUrls?.() ?? []).filter((peer) => !!peer.url),
      registeredMachines: () => {
        try {
          const identity = new MachineIdentityManager(config.stateDir);
          const self = identity.loadIdentity().machineId;
          return Object.entries(identity.loadRegistry().machines ?? {})
            .filter(([id, entry]) => id !== self && isRegistryEntryActive(entry))
            .map(([id]) => id);
        } catch {
          // @silent-fallback-ok — a machine with no identity has no registered siblings to ask.
          return [];
        }
      },
      authToken: () => config.authToken,
      recordRope: options.recordRopeResult,
      holdsLease: () => { try { return options.coordinator?.enabled ? options.coordinator.holdsLease() : true; } catch { /* @silent-fallback-ok — unsure of the lease means the audit waits for the next look */ return false; } },
    });
  }

  /**
   * Unread (mobile-unread-messages §3.3): start the retry and gc timers and the boot catch-up from any
   * reachable peer, after the pool registry has had a moment to name them. Phones get no baseline
   * until it settles. Returns the service for the boot's late-bound references, or null when off.
   */
  startConversationUnread(delayMs = process.env.VITEST ? 0 : 15_000): ConversationUnreadService | null {
    const svc = this.conversationUnread;
    if (!svc) return null;
    svc.start();
    const t = setTimeout(timedTick('AgentServer:conversationUnreadCatchUp', () => { void svc.catchUp().catch(() => { /* @silent-fallback-ok — the 5-minute retry resumes it */ }); }), delayMs);
    t.unref?.();
    return svc;
  }

  async stop(): Promise<void> {
    this.routeContext?.commitmentReplicaStore?.stop();
    try { this.authCallerRecord?.stop(); } catch { /* @silent-fallback-ok: a last flush never blocks shutdown */ }
    clearInterval(this.performanceExpiry);
    this.routeStartRecord?.close();
    this.routeStartRecord = null;
    await this.appWaits?.close();
    this.conversationGraphCosTreeImport?.stop();
    (await import('../intentAlignment/runtime.js')).getIntentAlignmentRuntime()?.stop();
    await this.historyAcquisitionWorker?.close();
    await this.stopGraphSourceInventory();
    this.siblingHoldingsStop?.();
    if (this.teamPullTimer) clearInterval(this.teamPullTimer);
    if (this.dashboardSessionPruneTimer) { clearInterval(this.dashboardSessionPruneTimer); this.dashboardSessionPruneTimer = null; }
    if (this.documentPullTimer) clearInterval(this.documentPullTimer);
    if (this.documentRecheckTimer) { clearInterval(this.documentRecheckTimer); this.documentRecheckTimer = null; setDocumentsServer(null); }
    this.attribution?.stop();
    this.routeContext?.jobCoverageStop?.();
    this.mobilePairing?.push?.stop();
    await this.mobilePairing?.sameNetwork?.stop().catch(() => { /* @silent-fallback-ok — closing a listener that is already gone */ });
    this.mobilePairing?.stop();
    this.conversationUnread?.stop();
    this.conversationEmbeddings?.feeder.stop();
    this.conversationEmbeddings?.index.close();
    this.appConversations?.stop();
    if (this.platformMedia) {
      this.platformMedia.stop();
      if (getPlatformMediaForSession() === this.platformMedia) setPlatformMediaForSession(null);
    }
    this.desktopMeshBroker?.close();
    this.directDesktopAccess?.killSwitch();
    this.desktopStreamManager?.closeAll();
    this.desktopHelperNotice?.stop();
    this.desktopTunnelListenerOff?.();
    this.desktopTunnelListenerOff = null;
    try { this.routeContext?.subscriptionRelogin?.close?.(); }
    catch (error) { console.warn('[subscription-relogin] clean stop failed:', error); }
    try { this.agentIdentityRuntime?.coherence.stop(); } catch { /* best-effort teardown */ }
    try { this.threadlineMcpHttp?.stop(); } catch { /* @silent-fallback-ok — best-effort teardown of the MCP readiness timers */ }
    if (this.windowLifecycleTimer) {
      clearInterval(this.windowLifecycleTimer);
      this.windowLifecycleTimer = null;
    }
    if (this.windowRunLivenessTimer) {
      clearInterval(this.windowRunLivenessTimer);
      this.windowRunLivenessTimer = null;
    }
    if (this.preparingRunWatchdogTimer) {
      clearInterval(this.preparingRunWatchdogTimer);
      this.preparingRunWatchdogTimer = null;
    }
    if (this.jobTriageBackupTimer) {
      clearInterval(this.jobTriageBackupTimer);
      this.jobTriageBackupTimer = null;
    }
    if (this.jobAnomalyTimer) {
      clearInterval(this.jobAnomalyTimer);
      this.jobAnomalyTimer = null;
    }
    if (this.checkInReminderTimer) {
      clearInterval(this.checkInReminderTimer);
      this.checkInReminderTimer = null;
    }
    if (this.followThroughTimer) {
      clearInterval(this.followThroughTimer);
      this.followThroughTimer = null;
    }
    // A pass requested after an order was recorded must not run after the server stopped.
    try { await this.routeContext?.orderRuntime?.ticker.close(); } catch { /* @silent-fallback-ok — shutdown continues */ }
    if (this.scriptCanaryTimer) {
      clearInterval(this.scriptCanaryTimer);
      this.scriptCanaryTimer = null;
    }
    if (this.jobSupervisionReconcileTimer) {
      clearInterval(this.jobSupervisionReconcileTimer);
      this.jobSupervisionReconcileTimer = null;
    }
    if (this.jobSupervisionWorkerTimer) {
      clearInterval(this.jobSupervisionWorkerTimer);
      this.jobSupervisionWorkerTimer = null;
    }
    if (this.subscriptionLoginLedger) {
      try { this.subscriptionLoginLedger.close(); }
      catch (error) { console.warn('[subscription-login-ledger] clean stop failed:', error); }
      this.subscriptionLoginLedger = null;
    }
    try { this.undatedActionResurfacer?.stop(); } catch { /* @silent-fallback-ok: shutdown continues after a timer-cleanup fault */ }
    this.undatedActionResurfacer = null;
    if (this.claimObservationHousekeeperTimer) {
      clearInterval(this.claimObservationHousekeeperTimer);
      this.claimObservationHousekeeperTimer = null;
    }
    this.blockerLifecycleService?.close();
    this.blockerLifecycleService = null;
    // Inbound-id ledger: close only the instance this server built (production
    // owns its shared controller and closes it via the SqliteRegistry on exit).
    if (this.ownsInboundIdLedger) { try { this.inboundIdLedger?.close(); } catch { /* @silent-fallback-ok — best-effort close at shutdown */ } }
    // Stop the feedback-inbox drainer's poll loop (pure timer; store appends are
    // synchronous so there is no in-flight write to wait on).
    if (this.inboxDrainer) {
      try {
        this.inboxDrainer.stop();
      } catch {
        // best-effort
      }
      this.inboxDrainer = null;
    }
    // Stop the mentor bot adapter first (it has its own poll loop + state files
    // under the subDir; clean shutdown avoids stranded background work).
    if (this.mentorBotAdapter) {
      try {
        await this.mentorBotAdapter.stop();
      } catch (err) {
        console.warn('[mentor] mentor-bot adapter stop raised:', err);
      }
      this.mentorBotAdapter = null;
      this.mentorBotAdapterToken = null;
    }
    // Stop the Layer 3 sentinel BEFORE the WebSocket manager — the
    // sentinel's SSE subscription needs an alive wsManager to clean up
    // its listener. Order: sentinel → wsManager → server.
    if (this.deliverySentinel) {
      try {
        await this.deliverySentinel.stop();
      } catch (err) {
        console.warn('[instar] delivery-failure-sentinel stop raised:', err);
      }
      this.deliverySentinel = null;
    }
    if (this.deliveryStore) {
      try {
        this.deliveryStore.close();
      } catch {
        // best-effort
      }
      this.deliveryStore = null;
    }

    // Stop the burn-detector before the ledger closes — the detector's tick
    // would otherwise hit a closed DB handle.
    if (this.burnDetector) {
      try {
        this.burnDetector.stop();
      } catch {
        // best-effort
      }
      this.burnDetector = null;
    }
    // Drop references so any pending verifier timers can no-op gracefully.
    this.burnThrottleRunbook = null;
    this.burnVerifier = null;

    // Stop the CI-failure poller (ingestion source §3.1).
    if (this.ciFailurePoller) {
      try {
        this.ciFailurePoller.stop();
      } catch {
        // best-effort
      }
      this.ciFailurePoller = null;
    }
    // Stop the revert detector (ingestion source §3.2).
    if (this.revertDetector) {
      try {
        this.revertDetector.stop();
      } catch {
        // best-effort
      }
      this.revertDetector = null;
    }
    // Stop the landed-fix recorder.
    if (this.landedFixRecorder) {
      try {
        this.landedFixRecorder.stop();
      } catch { // @silent-fallback-ok: best-effort stop at shutdown; the timer is unref'd and the process is exiting
      }
      this.landedFixRecorder = null;
    }
    if (this.usageLedgerTimer) { clearInterval(this.usageLedgerTimer); this.usageLedgerTimer = null; }
    try { this.identityCheckLog?.flushAll(); } catch { /* @silent-fallback-ok: at worst the last 15 minutes of confirmations read as unconfirmed */ }
    this.usagePuller?.stop(); this.usagePuller = null;
    if (this.usageLedger) { try { this.usageLedger.close(); } catch { /* @silent-fallback-ok: shutdown close is best-effort; WAL recovers on next open. */ } this.usageLedger = null; }
    try { this.credentialSweeper?.stop(); } catch { /* @silent-fallback-ok — shutdown stop is best-effort */ }
    this.credentialSweeper = null;
    // Stop the token-ledger poller and close its DB.
    if (this.tokenLedgerPoller) {
      try {
        this.tokenLedgerPoller.stop();
      } catch {
        // best-effort
      }
      this.tokenLedgerPoller = null;
    }
    // Stop the resource-ledger poller (unsubscribes the breaker observer) + the
    // Phase-B CPU/mem sampler + close the ledger.
    if (this.resourceSampler) {
      try { this.resourceSampler.stop(); } catch { /* best-effort */ }
      this.resourceSampler = null;
    }
    if (this.resourceLedgerPoller) {
      try { this.resourceLedgerPoller.stop(); } catch { /* best-effort */ }
      this.resourceLedgerPoller = null;
    }
    // Stop the AutonomousLivenessReconciler tick loop (clears its unref'd timer).
    try { this.routeContext?.autonomousLivenessReconciler?.stop(); } catch { /* best-effort */ }
    try { this.routeContext?.autonomousThroughputFloor?.stop(); } catch { /* best-effort */ }
    if (this.parallelWorkSentinelInitialTimer) {
      try { clearTimeout(this.parallelWorkSentinelInitialTimer); } catch { /* best-effort */ }
      this.parallelWorkSentinelInitialTimer = null;
    }
    if (this.parallelWorkSentinelTimer) {
      try { clearInterval(this.parallelWorkSentinelTimer); } catch { /* best-effort */ }
      this.parallelWorkSentinelTimer = null;
    }
    if (this.feedbackExecuteDisarmTimer) {
      clearInterval(this.feedbackExecuteDisarmTimer); // clearInterval cannot throw
      this.feedbackExecuteDisarmTimer = null;
    }
    for (const t of this.ecosystemTimers) clearInterval(t); // clearInterval cannot throw
    this.ecosystemTimers = [];
    if (this.ecosystemIdeas && 'stop' in this.ecosystemIdeas) {
      try { this.ecosystemIdeas.stop(); } catch { /* @silent-fallback-ok: closing a derived search index at shutdown */ }
    }
    for (const t of this.queuePaceTimers) clearInterval(t); // clearInterval cannot throw
    this.queuePaceTimers = [];
    if (this.quotaPacingLedger) {
      try { this.quotaPacingPoller?.setHistoryLedger(null); } catch { /* @silent-fallback-ok: detaching a sink at shutdown */ }
      try { await this.quotaPacingLedger.stop(); } catch { /* @silent-fallback-ok: shutdown flush of observational history; a lost tail row is one 5-minute reading */ }
      this.quotaPacingLedger = null;
    }
    if (this.followMeConsumerTimer) {
      try { clearInterval(this.followMeConsumerTimer); } catch { /* best-effort */ }
      try { if (this.mcpIdleOffloadSweepTimer) clearInterval(this.mcpIdleOffloadSweepTimer); } catch { /* best-effort */ }
      this.followMeConsumerTimer = null;
    }
    try { if (this.feedbackDrainBackupTimer) clearInterval(this.feedbackDrainBackupTimer); } catch { /* @silent-fallback-ok: timer teardown is best-effort cleanup at shutdown */ }
    this.feedbackDrainBackupTimer = null;
    // Stop the growth-digest publisher's cron + pending catch-up timer.
    if (this.growthDigestPublisher) {
      try { this.growthDigestPublisher.stop(); } catch { /* @silent-fallback-ok — best-effort teardown at shutdown */ }
      this.growthDigestPublisher = null;
    }
    this.parallelWorkSentinel = null;
    if (this.resourceLedger) {
      try { this.resourceLedger.close(); } catch { /* best-effort */ }
      this.resourceLedger = null;
    }
    try { this.benchmarkDivergenceAnalyzer?.stop(); } catch { /* @silent-fallback-ok: pending-jitter teardown is best-effort cleanup at shutdown */ }
    if (this.featureMetricsPruneTimer) {
      try { clearInterval(this.featureMetricsPruneTimer); } catch { /* @silent-fallback-ok: timer teardown is best-effort cleanup at shutdown */ }
      try { if (this.meteredSweepTimer) clearInterval(this.meteredSweepTimer); } catch { /* @silent-fallback-ok: timer teardown is best-effort cleanup at shutdown */ }
      try { if (this.geminiPaygTimer) clearInterval(this.geminiPaygTimer); this.geminiPaygGoLive?.notices.stop(); this.meteredLaneRuntime?.stopEcho(); } catch { /* @silent-fallback-ok: timer teardown is best-effort cleanup at shutdown */ }
      try { if (this.spendAlertTimer) clearInterval(this.spendAlertTimer); } catch { /* @silent-fallback-ok: timer teardown is best-effort cleanup at shutdown */ }
      try { await this.spendAlertDispatcher?.flushDigest(); } catch { /* @silent-fallback-ok: a failed final digest flush loses only a coalesced NOTICE at shutdown */ }
      try { if (this.reconSweepTimer) clearInterval(this.reconSweepTimer); } catch { /* @silent-fallback-ok: timer teardown is best-effort cleanup at shutdown */ }
      this.featureMetricsPruneTimer = null;
    }
    if (this.transcriptCheckpointTimer) { clearInterval(this.transcriptCheckpointTimer); this.transcriptCheckpointTimer = null; }
    if (this.tokenLedger) {
      try {
        this.tokenLedger.close();
      } catch {
        // @silent-fallback-ok: shutdown cleanup is best-effort; no runtime fallback follows.
      }
      this.tokenLedger = null;
    }
    if (this.apprenticeshipCycleStore) {
      try {
        this.apprenticeshipCycleStore.close();
      } catch {
        // @silent-fallback-ok: shutdown cleanup is best-effort; no runtime fallback follows.
      }
      this.apprenticeshipCycleStore = null;
    }
    this.apprenticeshipCycleSlaMonitor = null;
    this.geminiCapacityEscalationMonitor = null;

    // Shutdown WebSocket manager first
    if (this.wsManager) {
      this.wsManager.shutdown();
      this.wsManager = null;
    }

    return new Promise((resolve) => {
      if (!this.server) {
        resolve();
        return;
      }

      let resolved = false;
      const done = () => {
        if (resolved) return;
        resolved = true;
        clearTimeout(forceTimer);
        this.server = null;
        resolve();
      };

      // Force-close after STOP_FORCE_CLOSE_MS if graceful close hangs (keep-alive connections)
      const forceTimer = setTimeout(() => {
        console.log('[instar] Force-closing server (keep-alive timeout)');
        this.server?.closeAllConnections?.();
        done();
      }, AgentServer.STOP_FORCE_CLOSE_MS);
      forceTimer.unref(); // Don't prevent process exit during shutdown

      this.server.close(() => done());
    });
  }

  /**
   * Expose the Express app for testing with supertest.
   */
  /** The shared queue-pace tick-row sink; writes only while queuePace resolves enabled (read per row). */
  private queuePaceTickLog(config: InstarConfig): QueuePaceTickLog {
    if (!this.queuePaceTicks) {
      this.queuePaceTicks = new QueuePaceTickLog(path.join(config.stateDir, 'logs', 'queue-pace-ticks.jsonl'), () => isQueuePaceEnabled(config));
    }
    return this.queuePaceTicks;
  }

  /** Build the queue-pace ledger + tuner over the owners this machine actually runs. */
  /** docs/specs/ecosystem-idea-pipeline.md: dev-gated server service; reviews run on the lease holder only. */
  /** docs/specs/backup-email-sending.md: the email sender. Null until built; its routes answer 503 then. */
  emailService: import('../email/EmailService.js').EmailService | null = null;
  emailOutbox: import('../email/EmailOutbox.js').EmailOutbox | null = null;
  /** Set by the server once the mesh is up: a standby's one-off or fired report travels to the holder. */
  emailForwardToHolder: ((input: { id: string; kind: 'report' | 'one-off'; subject: string; text: string; topicText: string; fallbackTopicId: number | null; jobSlug?: string }) => Promise<{ ok: true; id: string } | { ok: false; reason: string }>) | null = null;

  /** The mesh sender for a standby's email (email-send-forward). */
  setEmailForwarder(fn: NonNullable<AgentServer['emailForwardToHolder']>): void {
    this.emailForwardToHolder = fn;
    if (this.emailRouteCtx) this.emailRouteCtx.emailForwardToHolder = (input) => fn({ ...input, kind: 'one-off', topicText: input.text });
  }
  private emailRouteCtx: import('./routes.js').RouteContext | null = null;

  /**
   * Builds the email sender. Inert until the owner's yes and the recipe's proof: with no grant every report goes to
   * Telegram exactly as before, and jobs without `deliver` never touch it.
   */
  private startEmail(options: ConstructorParameters<typeof AgentServer>[0], routeCtx: import('./routes.js').RouteContext): void {
    const config = options.config;
    if (!config.stateDir) return;
    this.emailRouteCtx = routeCtx;
    if (this.emailForwardToHolder) this.setEmailForwarder(this.emailForwardToHolder);
    void (async () => {
      const { buildEmailService, emailRowIdForExecution } = await import('../email/wireEmail.js');
      const { detectOutboundCredential } = await import('../messaging/outbound-credential-guard.js');
      const { loadMachineSigner } = await import('../core/AppRecordSignatures.js');
      const { EMAIL_OUTBOX_STORE_KEY } = await import('../email/EmailOutbox.js');
      const { buildEmailOutboxRecordData } = await import('../email/EmailOutboxReplicatedStore.js');
      const { EMAIL_FORWARD_UNKNOWN, fallbackLine } = await import('../email/emailCore.js');
      const signer = loadMachineSigner(config.stateDir);
      // The recipient hash is keyed with this machine's identity key (a deterministic signature over a fixed label).
      const recipientKey = signer ? crypto.createHash('sha256').update(signer.sign('instar-email-recipient-hash-key-v1').sig).digest() : crypto.createHash('sha256').update(`email-recipient:${config.authToken ?? config.projectName}`).digest();
      const machineId = signer?.machineId() ?? this.meshSelfId ?? config.projectName;
      const coordinator = options.coordinator;
      const holdsLease = (): boolean => { try { return coordinator?.enabled ? coordinator.holdsLease() : true; } catch { return false; } }; // @silent-fallback-ok — an unreadable lease reads as not held
      const readSecret = (name: string): string | null => {
        try { const v = new SecretStore({ stateDir: config.stateDir, forceFileKey: config.secrets?.forceFileKey }).get(name); return typeof v === 'string' && v ? v : null; } catch { return null; } // @silent-fallback-ok — an unreadable vault reads as not set up; every report falls back
      };
      const acked = (r: unknown): { ok: boolean; messageId?: string | number } => {
        const m = r as { messageId?: unknown; quietId?: unknown } | null;
        if (m && (typeof m.messageId === 'number' || typeof m.messageId === 'string')) return { ok: true, messageId: m.messageId as number | string };
        if (m && typeof m.quietId === 'string') return { ok: true, messageId: `quiet:${m.quietId}` };
        return { ok: false };
      };
      const emitter = options.replicatedRecordEmitter;
      const built = buildEmailService({
        stateDir: config.stateDir,
        agentName: config.projectName ?? 'Your agent',
        machineId,
        recipientKey,
        ledger: () => routeCtx.recommendedServicesLedger ?? null,
        readSecret,
        holdsLease,
        detectCredential: (text) => detectOutboundCredential(text).detected,
        config: () => (options.liveConfig?.get?.<typeof config.email>('email', config.email) ?? config.email),
        jobs: () => options.scheduler?.getJobs?.() ?? [],
        deliverJobReport: options.scheduler ? (job, text) => options.scheduler!.deliverJobReport(job, text) : undefined,
        // The send itself lives in routes.ts (a reviewed notification seam with its own stamper).
        deliverToSessionTopic: async (topicId, text) => {
          const send = routeCtx.emailTopicSend;
          if (!send) return { ok: false };
          try { return acked(await send(topicId, text)); } catch { return { ok: false }; } // @silent-fallback-ok — the row stays falling-back and retries
        },
        relayEnqueue: (deliveryId, topicId, text) => {
          if (!this.deliveryStore || !this.deliverySentinel) throw new Error('relay queue unavailable');
          return this.deliveryStore.enqueue({ delivery_id: deliveryId, topic_id: topicId, text_hash: crypto.createHash('sha256').update(text).digest('hex'), text });
        },
        emit: emitter ? (rec) => emitter.emit(EMAIL_OUTBOX_STORE_KEY, rec.recordKey, buildEmailOutboxRecordData(rec)).outcome === 'emitted' : undefined,
        onCredentialRefused: () => routeCtx.recommendedServicesRecheck?.('email'),
        report: (what, detail) => DegradationReporter.getInstance().report({ feature: what, primary: 'Send a report to the owner by email', fallback: 'The report goes to its conversation instead.', reason: detail, impact: 'An email may not have gone out; the conversation copy covers it.' }),
      });
      this.emailService = built.service;
      this.emailOutbox = built.outbox;
      routeCtx.emailService = built.service;
      const service = built.service;
      // Reports: the holder writes the row; a standby forwards to the holder, and if the holder can't be reached
      // the report goes to the job's topic with the not-set-up-here line. Nothing is dropped.
      if (options.scheduler) {
        options.scheduler.emailReports = {
          submitReport: ({ executionId, job, subject, ownerText, topicText, reconcile }) => {
            const id = emailRowIdForExecution(executionId);
            if (holdsLease()) {
              const out = service.submit({ id, kind: 'report', subject, ownerText, topicText, fallbackTopicId: job.topicId ?? null, jobSlug: job.slug, forceFallback: reconcile });
              return out.ok ? out.id : null;
            }
            const forward = this.emailForwardToHolder;
            void (async () => {
              const fwd = forward ? await forward({ id, kind: 'report', subject, text: ownerText, topicText, fallbackTopicId: job.topicId ?? null, jobSlug: job.slug }).catch(() => ({ ok: false as const, reason: EMAIL_FORWARD_UNKNOWN })) : { ok: false as const, reason: 'holder-unreachable' };
              if (fwd.ok) return;
              // The holder can't be reached, or nobody knows whether it sent the email: the copy goes to the job's topic from here, and if Telegram refuses
              // (a standby's send waits for the lease), it waits in this machine's relay queue. Never dropped.
              const text = `${topicText}\n\n${fallbackLine(fwd.reason === EMAIL_FORWARD_UNKNOWN ? 'unknown' : 'not-set-up-here')}`;
              const sent = await options.scheduler!.deliverJobReport(job, text);
              if (!sent.ok && job.topicId && this.deliveryStore) {
                this.deliveryStore.enqueue({ delivery_id: id, topic_id: job.topicId, text_hash: crypto.createHash('sha256').update(text).digest('hex'), text });
              }
            })().catch(() => { /* @silent-fallback-ok — reported by the scheduler's own send path */ });
            return id;
          },
        };
      }
      // Resume events for rows waiting on Telegram: its reconnect, and the relay sentinel delivering a queued copy.
      this.telegramAdapter?.onReconnect?.(() => service.resume());
      const sentinel = this.deliverySentinel as unknown as { on?: (e: string, l: (p: { delivery_id: string }) => void) => void } | null;
      const hookSentinel = (): void => {
        const s = this.deliverySentinel as unknown as { on?: (e: string, l: (p: { delivery_id: string }) => void) => void } | null;
        s?.on?.('sentinel:recovered', ({ delivery_id }) => { service.relayDelivered(delivery_id); service.resume(); });
        // A queued copy the sentinel gave up on never reached the person: the row goes back to falling-back.
        s?.on?.('sentinel:escalated', ({ delivery_id }) => service.relayFailed(delivery_id));
        s?.on?.('sentinel:tone-gated', ({ delivery_id }) => service.relayFailed(delivery_id));
        (s as unknown as { on?: (e: string, l: (p: { topicIds: number[] }) => void) => void } | null)?.on?.('sentinel:stale-retired', ({ topicIds }) => service.relayRetiredForTopics(topicIds));
      };
      if (sentinel) hookSentinel(); else setTimeout(timedTick('AgentServer:emailReportHookSentinel', hookSentinel), 30_000).unref?.();
      // Boot: recover live rows and reconcile unmarked runs, then the hourly sweep (checkpoint, tombstones, reconcile).
      // The reconciliation floor is when email delivery was first wired on this machine, kept on disk, so a run that
      // finished just before a restart is still found.
      const wiredAt = service.wiredSince();
      setTimeout(timedTick('AgentServer:emailReportRecover', () => {
        try {
          service.recover();
          if (holdsLease()) options.scheduler?.reconcileEmailReports(wiredAt);
        } catch (err) { DegradationReporter.getInstance().report({ feature: 'Email.recover', primary: 'Recover email rows at boot', fallback: 'The hourly sweep tries again.', reason: err instanceof Error ? err.message : String(err), impact: 'A report may wait an hour.' }); }
      }), 5_000).unref?.();
      setInterval(timedTick('AgentServer:emailReportHourly', () => {
        try {
          service.hourly();
          if (holdsLease()) options.scheduler?.reconcileEmailReports(wiredAt);
        } catch (err) {
          DegradationReporter.getInstance().report({ feature: 'Email.hourly', primary: 'Checkpoint the email outbox', fallback: 'The next hour tries again.', reason: err instanceof Error ? err.message : String(err), impact: 'A live email row may not reach another machine until then.' });
        }
      }), 60 * 60_000).unref?.();
    })().catch((err) => {
      DegradationReporter.getInstance().report({ feature: 'Email', primary: 'Build the email sender', fallback: 'Every report goes to its conversation; the email routes answer 503.', reason: err instanceof Error ? err.message : String(err), impact: 'Email cannot be used on this machine.' });
    });
  }

  private startEcosystemIdeas(options: ConstructorParameters<typeof AgentServer>[0], routeCtx: import('./routes.js').RouteContext): void {
    const config = options.config;
    if (!config.stateDir || !resolveDevAgentGate(config.ecosystemIdeas?.enabled, config)) return;
    try {
      const coordinator = options.coordinator;
      const isHolder = () => { try { return coordinator?.enabled ? coordinator.holdsLease() : true; } catch { return false; } };
      const built = buildEcosystemIdeas({
        config,
        ledger: options.ecosystemLedger,
        machineId: () => this.meshSelfId ?? config.projectName,
        isHolder,
        holderName: () => { try { return coordinator?.enabled ? coordinator.getSyncStatus().leaseHolder ?? null : (this.meshSelfId ?? config.projectName); } catch { return null; } },
        epoch: () => (coordinator?.enabled ? coordinator.getLeaseEpoch() : 0),
        raiseAttention: async (notice) => {
          const enqueue = this.telegramAdapter?.createAttentionItem;
          if (!enqueue) throw new Error('durable attention enqueue unavailable');
          await enqueue.call(this.telegramAdapter, notice);
        },
        closeAttention: async (conditionKey, resolution) => { this.telegramAdapter?.clearAttentionCondition({ conditionKey }, resolution); },
        startSession: async (name, brief) => { await options.sessionManager.spawnSession({ name, prompt: brief }); },
        sessionExists: async (name) => options.sessionManager.listRunningSessions().some((s) => s.name === name || s.tmuxSession === name),
        overrides: options.ecosystemDeps,
      });
      this.ecosystemIdeas = built;
      routeCtx.ecosystemIdeas = () => this.ecosystemIdeas;
      if ('service' in built) {
        const service = built.service;
        const tick = () => { void service.tick(); };
        const first = setTimeout(timedTick('AgentServer:ecosystemIdeas(first)', tick), 5 * 60_000);
        first.unref?.();
        const hourly = setInterval(timedTick('AgentServer:ecosystemIdeas', tick), 60 * 60_000);
        hourly.unref?.();
        this.ecosystemTimers.push(hourly, first as unknown as ReturnType<typeof setInterval>);
      }
    } catch (error) { /* @silent-fallback-ok: logged; the routes answer 503 and nothing else depends on this */
      console.warn(`[ecosystem-ideas] not started: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** The team facts documents read, from the pairing service's live team log (or "no team" without it). */
  private documentTeamDeps(): TeamDeps {
    const teamRef = (ref: string): string => (ref.startsWith('app:') ? ref.slice(4) : ref);
    const svc = () => this.mobilePairing;
    const audience = (ref: string): Audience => {
      const facts = this.documentAudienceFacts(ref);
      const answer = resolveAudience(facts);
      if (answer === 'unknown') {
        try { this.mobilePairing?.teamPuller?.noteAudienceUnknown(); }
        catch { /* @silent-fallback-ok — naming the machine in the log is extra; the audience stays unknown either way */ }
      }
      return answer;
    };
    return {
      rows: () => svc()?.teamLog()?.allRows() ?? null,
      verify: (row) => {
        const log = svc()?.teamLog();
        return log ? (log.allRows().includes(row) ? 'verified' : 'unknown') : 'unknown';
      },
      personMay: (personKey, ref, op) => {
        const p = svc();
        if (!p) return false;
        const standing = p.teamStanding(personKey);
        if (!standing) return false;
        return p.mayUse({ ok: true, role: 'team', userId: personKey, name: standing.name, telegramUserId: null, tier: standing.tier }, ref, op);
      },
      isConfined: (ref) => svc()?.teamLog()?.isConfined(teamRef(ref)) ?? false,
      teamOn: () => svc()?.teamOn() ?? false,
      teamRefusal: () => svc()?.teamRefusal() ?? null,
      ownsConversation: (personKey, ref) => {
        const p = svc();
        if (!p) return false;
        if (p.teamLog()?.ownerOf(teamRef(ref)) === personKey) return true;
        const own = p.appConversationOwner?.(teamRef(ref));
        return !!own && own.userId === personKey;
      },
      // Owner-only only on proof (CMT-2752): a missing, unhealthy, gapped or unreadable team log while the
      // team is in use answers 'unknown', which every documents decision treats as not owner-only.
      ownerOnly: (ref) => audience(ref) === 'owner-only',
      audience: (ref) => audience(ref),
    };
  }

  /** The facts resolveAudience() decides a document conversation's audience from (CMT-2752). */
  private documentAudienceFacts(ref: string): AudienceFacts {
    const p = this.mobilePairing;
    const r = ref.startsWith('app:') ? ref.slice(4) : ref;
    const none: AudienceFacts = { teamOn: false, logOpen: false, health: 'absent', gaps: 0, pullerRefusing: false, ownedByPerson: false, confined: false, appOwned: false };
    // No pairing service: no team can exist on this agent.
    if (!p) return none;
    let teamOn: boolean | 'error';
    try { teamOn = p.teamOn(); } catch { teamOn = 'error'; }
    if (teamOn === 'error') return { ...none, teamOn };
    // The same reads whether the team is on or off: with the team off, a log that is open still holds
    // sharing history (confined.json and the owned map survive team-off), and a gapped or unhealthy one
    // cannot prove that history absent, so resolveAudience answers unknown for it.
    const facts: AudienceFacts = { ...none, teamOn };
    try {
      const log = p.teamLog();
      facts.appOwned = !!p.appConversationOwner?.(r);
      facts.pullerRefusing = p.teamPuller?.refusing() === true;
      if (!log) {
        // No log can open: confined.json is still read on its own (it survives team-off and a lost log).
        // null (unreadable, or missing where there are signs of team use) proves nothing: unknown.
        const entries = new TeamConfinement(this.config.stateDir).entries();
        facts.confined = entries === null ? null : entries.has(r);
        return facts;
      }
      facts.logOpen = true;
      facts.health = log.healthState();
      facts.gaps = log.gaps().length;
      facts.ownedByPerson = !!log.ownerOf(r);
      facts.confined = log.isConfined(r);
    } catch {
      // @silent-fallback-ok — not a fallback to a weaker answer: a read that throws proves nothing, so the
      // audience becomes 'unknown', which every documents decision refuses (CMT-2752).
      return { ...facts, teamOn: 'error', logOpen: false, health: 'unreadable', confined: null };
    }
    return facts;
  }

  /** A document's comments as the owner reads them, or null when this machine does not hold it. */
  private ownerDocumentComments(docId: string): OwnerCommentRow[] | null {
    const service = isDocumentsEnabled(this.config) ? this.openDocuments(this.config.stateDir)?.service : null;
    if (!service) return null;
    try {
      return service.comments(docId, { principal: { kind: 'bearer' }, actor: { type: 'agent', placeKey: 'owner-reach' }, access: this.mobilePairing?.teamLog()?.vector() ?? {}, reader: { kind: 'owner' } }, 'all');
    } catch { return null; /* @silent-fallback-ok: a document that cannot be read proves nothing; the ask is refused as not found */ }
  }

  publishedProjectDocument(key: string, id: string, minimum: number): string | null {
    if (!isDocumentsEnabled(this.config)) return null;
    return this.openDocuments(this.config.stateDir)?.service.publishedVersion(key, id, minimum) ?? null;
  }

  private openDocuments(stateDir: string): { store: DocumentStore; service: DocumentService } | null {
    if (this.documents) return this.documents;
    const signer = loadMachineSigner(stateDir);
    if (!signer) return null;
    const deps = this.documentTeamDeps();
    let store: DocumentStore | null = null;
    store = new DocumentStore(stateDir, {
      signer, keyLookup: identityKeyLookup(stateDir),
      machines: { agent: this.config.projectName, standing: machineStandingIn(stateDir) },
      standing: standingCheck(deps, (docId) => store?.rowsOf(docId) ?? []),
      // Every person or owner row is re-checked against its device's own signature (§3.6), using the
      // replicated device-key ledger and team bindings, so it holds on every machine.
      origin: (row, used) => checkRowOrigin(row, (deviceId, keyHash, at) => this.documentDeviceKey(deviceId, keyHash, at), used, (docId, hash) => {
        const b = store?.getBlob(docId, hash);
        if (!b) return null;
        try { const v = JSON.parse(b.text) as unknown; return Array.isArray(v) && v.every((x) => typeof x === 'string') ? v as string[] : null; } catch { return null; } // @silent-fallback-ok — an unreadable list keeps the row hidden
      }),
      // Document decisions (§3.5): whichever machine runs the conversation's session tells it.
      onApplied: (row) => { if (row.eventKind === 'decision') this.documentDecisionApplied(row); },
    });
    this.documents = { store, service: new DocumentService(store, teamView(deps)) };
    // Project Momentum S11 §10: the daily purpose review's owner and shadow documents go through this same service, as
    // the bearer (owner reach) would create them, into the owner's own conversation. Informational only, never an ask.
    {
      const docs = this.documents;
      purposeReviewHub.register({ publishDoc: (input) => {
        const caller = { principal: { kind: 'bearer' as const }, actor: { type: 'agent' as const, placeKey: 'owner-reach' }, access: this.mobilePairing?.teamLog()?.vector() ?? {}, reader: { kind: 'owner' as const } };
        const r = docs.service.create(caller as never, { title: input.title, markdown: input.markdown, primary: input.primary });
        return { ok: true, id: r.id };
      } });
    }
    // Rows waiting for a device binding or a team row are re-checked on a timer, so this works on a
    // one-machine agent too (the puller re-checks after each page on a pool).
    if (!this.documentRecheckTimer) {
      setDocumentsServer({ stateDir, side: () => (this.documents ? {
        store: this.documents.store, places: (id) => this.documents!.service.places(id), audience: (ref) => deps.audience!(ref),
        machineKey: identityKeyLookup(stateDir), device: (deviceId, keyHash, at) => this.documentDeviceKey(deviceId, keyHash, at),
      } : null) });
      this.documentRecheckTimer = setInterval(timedTick('AgentServer:documentRecheckTimer', () => { void this.documentMinute(stateDir); }), 60_000);
      this.documentRecheckTimer.unref();
    }
    return this.documents;
  }

  private documentMinutes = 0;
  /** Once a minute while documents are open. */
  private async documentMinute(stateDir: string): Promise<void> {
    // Bind any newly active device (whatever path approved it), then re-check waiting rows.
    try { this.mobilePairing?.bindTeamPhones(); } catch { /* @silent-fallback-ok — bound on the next tick */ }
    try { if (this.mobilePairing) sweepLinkedBrowsers(this.mobilePairing, Date.now()); } catch { /* @silent-fallback-ok — swept on the next tick */ }
    try { if (this.documents) await recheckInTurns(this.documents.store); } catch { /* @silent-fallback-ok — retried next tick; GET /docs/health shows what is waiting */ }
    // The owner restored a backup before this start.
    await restoreDocumentsIfAsked(stateDir);
    // Once an hour, for a backup made from the command line; every other backup asks for it itself.
    if (this.documentMinutes++ % 60 === 0) await beforeBackup(stateDir);
  }

  /** A device key for re-checking a document row: the replicated ledger first, then the local registry. */
  /**
   * A documents-scoped computer's one send (§3.6a): exactly the Send template, for a document this
   * person may read, into that document's own conversation (the route's).
   */
  private documentScopedSendOk(device: import('../core/MobileDeviceKeys.js').DeviceRecord, routePath: string, rawBody: Buffer | undefined): boolean {
    const docs = this.documents;
    const ownerComputer = device.role === 'owner';
    if (!docs || !rawBody || (!device.userId && !ownerComputer)) return false;
    const svc = this.mobilePairing;
    if (!svc || !svc.browserOn() || !linkStillValid(device, svc, Date.now())) return false;
    let body: Record<string, unknown>;
    try { body = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>; } catch { return false; } // @silent-fallback-ok — not JSON, not the template
    // Only the message text and its request id: nothing else rides along.
    if (!body || typeof body !== 'object' || Object.keys(body).some((k) => k !== 'text' && k !== 'requestId')) return false;
    const t = scopedSendTarget(body.text, routePath);
    if (!t) return false;
    const facts = docs.service.facts(t.docId);
    if (!facts || facts.primary !== t.conversation || this.documentConversationRemoved(facts.primary)) return false;
    // Exactly the template the server would write: this document's real title, a real version,
    // this agent's own document link, and a count no larger than the person's open comments. All
    // read as this person (a shared document is not readable by an owner-reach caller).
    const k = ownerComputer ? 'owner' : device.userId!;
    const standing = ownerComputer ? null : this.mobilePairing?.teamStanding(k);
    if (!ownerComputer && !standing) return false;
    const principal = standing
      ? { kind: 'person' as const, personKey: k, tier: standing.tier, client: 'browser' as const }
      : { kind: 'owner-device' as const, client: 'browser' as const, approvedVia: device.approvedVia ?? 'person-phone' };
    // Read with this person's real standing on the conversation, exactly as the page reads for them
    // (their own conversation, else their grant rows on it); with no grants the read sees nothing.
    const reader = ownerComputer ? { kind: 'owner' as const } : this.documentTeamDeps().ownsConversation(k, facts.primary)
      ? { kind: 'own-conversation' as const, personKey: k }
      : { kind: 'person' as const, personKey: k, grants: this.documentPersonGrants(k, facts.primary) };
    const caller = { principal, actor: { type: 'machine' as const }, access: {}, reader };
    // The same origin the server writes into document links (the pairing origin, else the configured named tunnel).
    const origin = this.mobilePairing?.pairingOrigin()?.origin ?? configuredStableOrigin((this.config as { tunnel?: { type?: string; hostname?: string } } | undefined)?.tunnel) ?? null;
    const m = /^I left (\d{1,4}) comments? on "([\s\S]*)" \(version (\d{1,6})\): (\S+)$/.exec(String(body.text));
    if (!m || !origin) return false;
    let read: ReturnType<typeof docs.service.read>;
    try { read = docs.service.read(t.docId, caller); } catch { return false; } // @silent-fallback-ok — a document this person can't read gets no send
    const labels = new Set([...read.state.versions.values()].map((v) => String(v.label)));
    const mine = [...read.state.comments.values()].filter((c) => c.author === k && !c.resolved).length;
    const n = Number(m[1]);
    const expected = `I left ${n} ${n === 1 ? 'comment' : 'comments'} on "${read.title ?? ''}" (version ${m[3]}): ${origin}/docs/${t.docId}`;
    if (String(body.text) !== expected || !labels.has(m[3]) || n < 1 || n > mine) return false;
    return docs.service.can(t.docId, caller, 'send');
  }

  /** A person's reader grant rows on a conversation (the page routes' `grantsOf`). */
  private documentPersonGrants(personKey: string, ref: string): Array<{ stream: string; seq: number; grantRowKey: string }> {
    const log = this.mobilePairing?.teamLog();
    if (!log) return [];
    const teamRef = ref.startsWith('app:') ? ref.slice(4) : ref;
    return log.readerGrantsOf(personKey, teamRef).map((g) => ({ stream: g.stream, seq: g.seq, grantRowKey: `${g.stream}#${g.seq}` }));
  }

  /**
   * Was a document's primary conversation removed (§3.7, §10: Send disabled with its reason)? Only
   * an app conversation this machine holds as deleted counts; one not arrived yet, or a Telegram
   * topic, is never reported removed.
   */
  private documentConversationRemoved(ref: string): boolean {
    if (!ref.startsWith('app:')) return false;
    const c = this.appConversations?.store.getConversation(ref.slice(4));
    return !!c && !!c.tombstoned;
  }

  /**
   * A member's linked computer as another machine sees it (§3.6a): its binding carries the phone's
   * whole signed link request; trusted only when the phone key it names (`linkedByKeyHash`, from the
   * replicated ledger) signed it, that key is bound to the same person and not revoked, the request
   * names this key, and the link has not expired.
   */
  private documentBrowserLinkValid(keyHash: string): { personKey: string; scope: 'documents' | 'documents-read' } | null {
    const svc = this.mobilePairing;
    const link = svc?.teamLog()?.state().browserLinks.get(keyHash);
    if (!svc || !link || Date.parse(link.expiresAt) <= Date.now()) return null;
    // Exactly the phone key that signed the link (named in the row), revoked or not, so a revoked
    // signer is refused as revoked and a later key rotation on that phone does not break the link.
    const phone = this.documentLedgerActivation(link.linkedByDeviceId, link.linkedByKeyHash);
    const phoneRevoked = !!svc.keyLedger?.isRevoked(link.linkedByKeyHash, link.linkedByDeviceId) || !!svc.keyLedger?.keyRevoked(link.linkedByKeyHash);
    const ok = verifyBrowserLink(link, phone, phone ? svc.teamLog()?.state().bindings.get(phone.keyHash) ?? null : null, phoneRevoked, Date.now());
    return ok ? { personKey: link.boundTo, scope: link.scope } : null;
  }

  /** A device's activation from the replicated key ledger: the one for this key, else its newest live key. */
  private documentLedgerActivation(deviceId: string, keyHash?: string): { keyHash: string; publicKey: string; approvedVia: string; host?: string; client?: 'browser' } | null {
    const ledger = this.mobilePairing?.keyLedger;
    if (!ledger) return null;
    let best: { keyHash: string; publicKey: string; approvedVia: string; activatedAt: string; host?: string; client?: 'browser' } | null = null;
    for (const r of ledger.rows()) {
      if (r.type !== 'activation' || r.deviceId !== deviceId) continue;
      if (keyHash ? r.keyHash !== keyHash : ledger.isRevoked(r.keyHash, deviceId)) continue;
      if (!best || r.activatedAt > best.activatedAt) best = r;
    }
    return best;
  }

  /**
   * A device key for re-checking a document row. Live standing first; a device revoked since then
   * still stands for a row accepted under a team-log position where it stood, when a later team row
   * (the person's removal, or the computer's `browser-unbind`) witnesses the revocation (§3.4,
   * originCheck.ts `deviceStoodAt`). Without `at` (page reads and writes) only live standing counts.
   */
  private documentDeviceKey(deviceId: string, keyHash: string, at?: { access: Record<string, number>; personKey: string | null }): ReturnType<DeviceKeyLookup> {
    const live = this.documentDeviceKeyNow(deviceId, keyHash);
    if (live.status !== 'revoked' || !at) return live;
    // A row of the owner names no person: of the owner's devices only a linked computer can have stood (§3.6a item 7).
    const personKey = at.personKey ?? (this.mobilePairing?.teamLog()?.state().browserLinks.get(keyHash)?.boundTo === OWNER_LINKED ? OWNER_LINKED : null);
    return personKey ? this.documentDeviceKeyAt(deviceId, keyHash, at.access, personKey) ?? live : live;
  }

  /** The device as it stood under the team-log prefix a row's `access` names, or null (refused as revoked). */
  private documentDeviceKeyAt(deviceId: string, keyHash: string, access: Record<string, number>, personKey: string): ReturnType<DeviceKeyLookup> | null {
    const svc = this.mobilePairing;
    const log = svc?.teamLog();
    if (!svc || !log) return null;
    const deps = this.documentTeamDeps();
    const rows = deps.rows();
    if (!rows) return null;
    const prefix = teamStateAt(rows, access, deps.verify);
    if (prefix === 'pending') return { status: 'unknown' };
    const local = svc.devices.get(deviceId);
    const localKey = local ? deviceKeyOf(local) : undefined;
    const act = this.documentLedgerActivation(deviceId, keyHash);
    const publicKey = localKey && deviceKeyHashOf(localKey) === keyHash ? localKey : act && act.keyHash === keyHash ? act.publicKey : null;
    if (!publicKey) return null;
    const link = prefix.browserLinks.get(keyHash);
    const joined = prefix.computerLinks.get(keyHash);
    const client: 'phone' | 'browser' = link || joined || (local ? isBrowserDevice(local) : act?.client === 'browser') ? 'browser' : 'phone';
    const stood = deviceStoodAt(prefix, log.state(), { keyHash, deviceId, personKey, client }, (l) => {
      // The phone's signature over the link, checked as of the link (expiry was decided by the
      // machine that accepted the row; a revoked linking phone is ordered by the team rows above).
      const phone = this.documentLedgerActivation(l.linkedByDeviceId, l.linkedByKeyHash);
      return verifyBrowserLink(l, phone, phone ? prefix.bindings.get(phone.keyHash) ?? null : null, false, Date.parse(l.linkedAt));
    }, (kh) => computerStandingIn(log.state(), kh, Date.now()) === null);
    if (!stood) return null;
    if (personKey === OWNER_LINKED) return { status: 'ok', publicKey, role: 'owner', personKey: null, client, mayWrite: true, approvedVia: 'person-phone' };
    const role = prefix.people.get(personKey)?.role;
    const guest = !!role && tierOfRole(role as never) === 'guest';
    const mayWrite = !guest && link?.scope !== 'documents-read' && joined?.scope !== 'documents-read';
    return { status: 'ok', publicKey, role: 'person', personKey, client, mayWrite };
  }

  private documentDeviceKeyNow(deviceId: string, keyHash: string): ReturnType<DeviceKeyLookup> {
    const svc = this.mobilePairing;
    if (!svc) return { status: 'unknown' };
    if (svc.keyLedger?.isRevoked(keyHash, deviceId)) return { status: 'revoked' };
    const local = svc.devices.get(deviceId);
    const localKey = local ? deviceKeyOf(local) : undefined;
    const act = this.documentLedgerActivation(deviceId, keyHash);
    const publicKey = localKey && deviceKeyHashOf(localKey) === keyHash ? localKey : act && act.keyHash === keyHash ? act.publicKey : null;
    if (!publicKey) return { status: 'unknown' };
    if (local && local.status === 'revoked') return { status: 'revoked' };
    const client: 'phone' | 'browser' = (local ? isBrowserDevice(local) : act?.client === 'browser') ? 'browser' : 'phone';
    // A local record with no approvedVia predates the field: it was approved in Telegram (MobileDeviceKeys).
    const approvedVia = local ? (local.approvedVia ?? (isBrowserDevice(local) ? null : 'telegram-dm')) : act?.approvedVia ?? null;
    // Whose device: this machine's own record, else the replicated team binding (owner phones are
    // bound to 'owner' there too). Never inferred from a missing binding: unknown waits for it.
    const person = local ? svc.personOfDevice(local) : null;
    const bound = svc.teamLog()?.state().bindings.get(keyHash) ?? null;
    let role: 'owner' | 'person' | 'unknown' = 'unknown';
    let personKey: string | null = null;
    if (person && person.ok && person.role === 'owner') role = 'owner';
    else if (person && person.ok && person.role === 'team' && person.userId) { role = 'person'; personKey = person.userId; }
    else if (svc.teamLog()?.state().browserLinks.get(keyHash)?.boundTo === OWNER_LINKED) {
      // The owner's own linked computer (§3.6a item 7), on a machine that holds no record of it: only as
      // strong as the owner phone that linked it, re-checked here before any owner binding is believed.
      const linkRow = svc.teamLog()!.state().browserLinks.get(keyHash)!;
      if (!this.documentBrowserLinkValid(keyHash) || linkRow.deviceId !== deviceId || svc.keyLedger?.keyRevoked(keyHash) || !svc.browserOn()) return { status: 'revoked' };
      role = 'owner';
    } else if (bound === 'owner' || bound === 'owner-browser') role = 'owner';
    else if (bound && svc.teamLog()?.state().computerLinks.has(keyHash)) {
      // A member's computer that joined from the owner's team invite (member-browser-any-computer §3.4):
      // standing from the replicated rows and the key ledger, only while the browser switch is on.
      const st = joinedComputerStanding(svc, keyHash, Date.now());
      if (!st || st.deviceId !== deviceId || !svc.browserOn()) return { status: 'revoked' };
      role = 'person'; personKey = st.personKey;
    } else if (bound && svc.teamLog()?.state().browserLinks.has(keyHash)) {
      // A linked computer: only as strong as the phone that linked it, checked here (§3.6a), and
      // only while the browser switch is on.
      const linkRow = svc.teamLog()!.state().browserLinks.get(keyHash)!;
      const link = this.documentBrowserLinkValid(keyHash);
      if (!link || linkRow.deviceId !== deviceId || svc.keyLedger?.keyRevoked(keyHash) || !svc.browserOn()) return { status: 'revoked' };
      role = 'person'; personKey = link.personKey;
    } else if (bound) { role = 'person'; personKey = bound; }
    // A browser approved only with the dashboard PIN can read but never write (§3.6); a guest's linked browser reads only.
    if (local?.scope && (!linkStillValid(local, svc, Date.now()) || !svc.browserOn())) return { status: 'revoked' };
    // A browser set up for conversations on a linked computer ends with it, for document writes too.
    if (local && setUpStanding(svc, local) !== 'ok') return { status: 'revoked' };
    const scope = local?.scope ?? svc.teamLog()?.state().browserLinks.get(keyHash)?.scope ?? svc.teamLog()?.state().computerLinks.get(keyHash)?.scope;
    // A guest's computer reads only. Decided from the person's current tier as well as the row, so
    // no machine can widen a guest's computer by rewriting its scope.
    const guest = scope !== undefined && !!personKey && svc.teamStanding(personKey)?.tier === 'guest';
    const mayWrite = !(client === 'browser' && approvedVia === 'dashboard-pin') && scope !== 'documents-read' && !guest;
    // SEC-088 interim: only this machine's own, matching, active owner-phone enrollment yields the
    // Face ID key a decision row is re-checked with; replicated activation never does.
    const approverKey = local && localKey && deviceKeyHashOf(localKey) === keyHash ? approverPresenceKey(svc, deviceId) : null; // piece 3a
    const localPresenceKey = approverKey ?? undefined;
    return { status: 'ok', publicKey, role, personKey, client, mayWrite, approvedVia, ...(localPresenceKey ? { localPresenceKey } : {}) };
  }


  /** The document route deps once built: the old-link guarantee reads the same facts (§3.9b). */
  private documentDepsMemo: ReadablePageDeps | null = null;

  /** True while documents replace new read-only pages on this agent (§3.9b). False before the routes are built. */
  documentsReplaceViews(): boolean {
    return this.documentDepsMemo ? documentsReplaceViews(this.documentDepsMemo) : false;
  }

  /** A document for something the system itself writes, or null when documents do not replace pages (§3.9b). */
  publishSystemDocument(title: string, markdown: string, preferred?: string | null): { id: string; url: string; primary: string } | null {
    return this.documentDepsMemo ? publishAsDocument(this.documentDepsMemo, title, markdown, preferred ?? null) : null;
  }

  /** The current link to a system document that still exists, or null (§3.9b). */
  systemDocumentLink(id: string): string | null {
    return this.documentDepsMemo ? systemDocumentLink(this.documentDepsMemo, id) : null;
  }

  private documentRouteDeps(options: { config: { stateDir: string }; telegram?: { getLifelineTopicId?: () => number | null | undefined } | null }) {
    const built = this.buildDocumentRouteDeps(options);
    this.documentDepsMemo = built;
    return built;
  }

  private buildDocumentRouteDeps(options: { config: { stateDir: string }; telegram?: { getLifelineTopicId?: () => number | null | undefined } | null }) {
    const stateDir = options.config.stateDir;
    const deps = this.documentTeamDeps();
    return {
      config: () => options.config,
      service: () => this.openDocuments(stateDir)?.service ?? null,
      store: () => this.openDocuments(stateDir)?.store ?? null,
      teamVector: () => this.mobilePairing?.teamLog()?.vector() ?? {},
      grantsOf: (personKey: string, ref: string) => this.documentPersonGrants(personKey, ref),
      conversationName: (ref: string) => {
        if (ref.startsWith('telegram:')) return this.telegramAdapter?.getTopicName(Number(ref.slice(9))) ?? null;
        if (ref.startsWith('app:')) return this.appConversations?.store.getConversation(ref.slice(4))?.title ?? null;
        return null;
      },
      telegramChats: () => {
        const cfg = this.config.messaging?.find(m => m.type === 'telegram' && m.enabled !== false)?.config;
        return { chatId: cfg?.chatId, issuesChatId: cfg?.issuesChatId };
      },
      conversationRemoved: (ref: string) => this.documentConversationRemoved(ref),
      sessionAccessFor: (ref: string) => {
        const log = this.mobilePairing?.teamLog();
        return log ? log.sessionAccessFor(ref.startsWith('app:') ? ref.slice(4) : ref) : null;
      },
      ownsConversation: deps.ownsConversation,
      ownerConversation: () => {
        const id = options.telegram?.getLifelineTopicId?.();
        return typeof id === 'number' && id > 0 ? `telegram:${id}` : null;
      },
      // A phone record with no approvedVia predates the field and was approved in Telegram (MobileDeviceKeys);
      // a browser with none stays unknown, which the caller treats as PIN-approved (fail closed).
      deviceApprovedVia: (deviceId: string) => { const d = this.mobilePairing?.devices.get(deviceId); return d ? d.approvedVia ?? (isBrowserDevice(d) ? null : 'telegram-dm') : null; },
      decisionWritesBlockedBy: () => this.documentDecisionWritesBlockedBy(),
      notifyDecisionAsk: (docId: string, askId: string, versionId?: string) => { void this.documentDecisionPush(docId, `doc-decide:${docId}:${askId}:${versionId ?? ''}`); },
      linkOrigin: () => this.mobilePairing?.pairingOrigin()?.origin
        ?? configuredStableOrigin((options.config as { tunnel?: { type?: string; hostname?: string } }).tunnel)
        // Test-only (documents.loopbackOrigin): a development agent with no tunnel links to its own loopback address.
        ?? ((): string | null => {
          const c = options.config as unknown as { documents?: { loopbackOrigin?: unknown }; port?: unknown };
          return c.documents?.loopbackOrigin === true && typeof c.port === 'number' ? `http://127.0.0.1:${c.port}` : null;
        })(),
      oldLinkVerdict: () => (this.documentDepsMemo ? safeVerdict(this.documentDepsMemo) : 'documents-off'),
      viewSource: (viewId: string) => {
        const v = (options as { viewer?: PrivateViewer | null }).viewer?.get(viewId);
        return v ? { title: v.title, markdown: v.markdown, pinProtected: !!v.pinHash } : null;
      },
      notifyDocumentAnswer: (docId: string, commentKey: string) => {
        this.mobilePairing?.push?.onHubPost({ kind: 'document', itemId: docId, commentKey, dedupeKey: `doc-answer:${docId}:${commentKey}:${Math.floor(Date.now() / 65_536)}` });
      },
    };
  }

  /** Last documents block sent per conversation, so it is re-sent only when the list changes (§3.7). */
  private documentNotesSent = new Map<string, string>();
  private documentNotesFor(ref: string): string[] | null {
    if (!isDocumentsEnabled(this.config)) return null;
    const docs = this.documents;
    if (!docs) return null;
    // Exactly what this conversation's own (confined) session may see of its documents.
    const place = { principal: { kind: 'agent' as const, placeKey: ref, ownerReach: false }, actor: { type: 'agent' as const, placeKey: ref }, access: {}, reader: { kind: 'place' as const } };
    const { text } = renderSessionContext(ref, docs.service.listForConversation(ref as never, place));
    const last = this.documentNotesSent.get(ref) ?? '';
    if (text === last) return null;
    this.documentNotesSent.set(ref, text);
    return text ? text.split('\n') : null;
  }

  // ── Document decisions (docs/specs/document-decisions.md) ───────────────────────────────

  /**
   * The approval root an owner device decides on (§3.2): follow `approvedBy` through this machine's
   * own device records to the first device not approved by another phone. Refused (null) when any
   * device on the way is a computer, a browser or missing, or the root is an agent-introduced or
   * local-install approval, or a PIN approval on an agent that has a Telegram owner.
   */
  documentDecisionRoot(deviceId: string): 'telegram' | 'pin' | null {
    const svc = this.mobilePairing;
    if (!svc) return null;
    return documentDecisionRootOf({
      device: (id) => svc.devices.get(id),
      // piece 3a: only an approving device decides on a document.
      activeOwnerPhone: (id) => activeOwnerPhone(svc, id) && mayApprove(svc, id),
      agentHasTelegramOwner: () => this.documentAgentHasTelegramOwner(),
    }, deviceId);
  }

  private documentAgentHasTelegramOwner(): boolean {
    const tg = this.telegramAdapter as unknown as { getOwnerUserId?: () => unknown; getVerifiedOwner?: () => unknown } | null | undefined;
    return !!(tg?.getVerifiedOwner?.() ?? tg?.getOwnerUserId?.());
  }

  /** A peer heard from in the last 7 days that does not read decision rows yet, by name (§6). */
  /**
   * The machine that holds back every computer-* team-log row (member-browser-any-computer §5): one
   * whose last heartbeat in the last week does not say it reads them. A machine silent for longer
   * counts as retired; an unreadable machine list fails closed. Null when every machine reads them.
   */
  computerWritesBlockedBy(): string | null {
    const reg = this.docPoolRegistry;
    if (!reg) return null;
    const now = Date.now();
    let caps: ReturnType<typeof reg.getCapacities>;
    try { caps = reg.getCapacities(); } catch { return 'the machine list (could not be read)'; } // @silent-fallback-ok — fails closed: computer rows wait until the machine list reads
    for (const c of caps) {
      if (c.machineId === this.meshSelfId) continue;
      const heardAt = Date.parse(c.seamlessnessFlagsReceivedAt ?? c.routerReceivedAt ?? '');
      if (!Number.isFinite(heardAt) || now - heardAt > 7 * 24 * 60 * 60_000) continue;
      if (c.seamlessnessFlags?.teamLogComputerRows !== true) return c.nickname || c.machineId;
    }
    return null;
  }

  /** The agent's own document addresses, this machine's first (display only, §3.6). */
  computerAddresses(): string[] {
    const out = new Set<string>();
    const own = this.mobilePairing?.pairingOrigin()?.origin;
    if (own) out.add(own.toLowerCase());
    const reg = this.docPoolRegistry;
    try {
      for (const c of reg?.getCapacities() ?? []) {
        const o = c.seamlessnessFlags?.documentsOrigin;
        if (typeof o === 'string' && /^https:\/\/[a-z0-9.-]{1,253}(?::\d{1,5})?$/.test(o)) out.add(o);
      }
    } catch { /* @silent-fallback-ok — display only: the list is just shorter */ }
    return [...out];
  }

  /** Close an attention item this server raised with raiseReachNotice (member-browser-any-computer §3.3.4). */
  private closeAgentNotice(conditionKey: string): void {
    const id = `agent:${conditionKey}`;
    try {
      if (this.telegramAdapter) void this.telegramAdapter.updateAttentionStatus(id, 'DONE', { silent: true, closedBy: 'cause-cleared' });
      else this.localAttention?.setStatus(id, 'DONE');
    } catch { /* @silent-fallback-ok — best-effort; an open item says only that someone was waiting */ }
  }

  /**
   * A joined computer's signed page request verified here (§3.5): this machine is its home, so it moves
   * the computer's end forward once a quarter of the idle window has passed, and keeps its own record's
   * end in step with the replicated rows. Nothing is written while the pool write gate is closed.
   */
  private joinedComputerUsed(deviceId: string): void {
    const svc = this.mobilePairing;
    const log = svc?.teamLog();
    const d = svc?.devices.get(deviceId);
    if (!svc || !log || !d || d.joinedVia !== 'team-invite' || d.status !== 'active' || !d.browserPublicKey) return;
    const kh = deviceKeyHashOf(d.browserPublicKey);
    const now = Date.now();
    const due = renewDue(log.state(), kh, now);
    if (due?.due && this.meshSelfId && computerHomeAt(log.state(), kh) === this.meshSelfId && !this.computerWritesBlockedBy()) {
      log.appendMachineEvents([{ type: 'computer-renew', keyHash: kh, expiresAt: due.expiresAt }]);
    }
    const ends = joinedEndsAt(svc, d, now);
    if (ends) svc.devices.setLinkExpiry(d.id, ends);
  }

  /**
   * Take over joined computers bound to this machine's own address that it holds no record for, e.g.
   * after a rebuild with a new machine identity (§3.5). Writes one computer-adopt per computer.
   */
  private adoptJoinedComputers(): void {
    const svc = this.mobilePairing;
    const log = svc?.teamLog();
    if (!svc || !log || log.healthState() !== 'ok' || !this.meshSelfId || this.computerWritesBlockedBy()) return;
    const now = Date.now();
    for (const link of log.state().computerLinks.values()) {
      if (link.unbound || !svc.redeemHostEligible(link.host)) continue;
      if (svc.devices.get(link.deviceId) || svc.devices.list().some((d) => d.browserPublicKey === link.browserPublicKey)) continue;
      const st = joinedComputerStanding(svc, link.keyHash, now);
      if (!st) continue;
      const rec = svc.devices.adoptJoinedComputer({ deviceId: link.deviceId, browserPublicKey: link.browserPublicKey, host: link.host, userId: link.boundTo, scope: link.scope, linkedAt: link.linkedAt, linkExpiresAt: new Date(st.expiresAt).toISOString(), idleDays: link.idleDays, endsBy: link.endsBy });
      if (rec && computerHomeAt(log.state(), link.keyHash) !== this.meshSelfId) log.appendMachineEvents([{ type: 'computer-adopt', keyHash: link.keyHash, host: link.host }]);
    }
  }

  documentDecisionWritesBlockedBy(): string | null {
    const reg = this.docPoolRegistry;
    if (!reg) return null;
    const now = Date.now();
    let caps: ReturnType<typeof reg.getCapacities>;
    // An unreadable pool is treated as "not sure every machine has the update": refuse with a reason.
    try { caps = reg.getCapacities(); } catch { return 'the machine list (could not be read)'; } // @silent-fallback-ok — fails closed: decision writes refuse until the machine list reads
    for (const c of caps) {
      if (c.machineId === this.meshSelfId) continue;
      const heardAt = Date.parse(c.seamlessnessFlagsReceivedAt ?? c.routerReceivedAt ?? '');
      if (!Number.isFinite(heardAt) || now - heardAt > 7 * 24 * 60 * 60_000) continue;
      if (c.seamlessnessFlags?.documentsDecisionRows !== true) return c.nickname || c.machineId;
    }
    return null;
  }

  /** Ask the owner's deciding phones (§3.7). The push service's own answer, in words for the page. */
  async documentDecisionPush(docId: string, dedupeKey: string, verdict?: 'approve' | 'decline'): Promise<'sent' | 'deduped' | 'unavailable' | 'no-phone'> {
    const push = this.mobilePairing?.push;
    if (!push) return 'unavailable';
    // No owner phone here that may decide: say so (the page shows how to pair one), never a silent "sent".
    const svc = this.mobilePairing;
    if (svc && ![...svc.devices.list()].some((d) => this.documentDecisionRoot(d.id) !== null)) return 'no-phone';
    try {
      const r = await push.receive({ kind: 'document', itemId: docId, decide: verdict ?? true, dedupeKey, sourceMachine: this.meshSelfId ?? 'self' }, false);
      return r === 'accepted' ? 'sent' : r === 'deduped' ? 'deduped' : 'unavailable';
    } catch { return 'unavailable'; } // @silent-fallback-ok — the page offers opening the document in the app
  }

  /** May this phone be asked to decide on this document? Owner phones that may decide and can read it. */
  private documentDecidePushAllowed(deviceId: string, docId: string): boolean {
    const docs = this.documents;
    if (!docs || !this.documentDecisionRoot(deviceId)) return false;
    return !!docs.service.facts(docId);
  }

  /** Did this device's chat message finish delivered on this machine (§3.4)? From the chat request record. */
  documentChatDelivered(deviceId: string, requestId: string, sendPath: string, text: string): boolean {
    const store = this.mobilePairing?.chatRequests();
    if (!store) return false;
    const t = text.trim();
    const topic = /^\/mobile\/chat\/(\d+)$/.exec(sendPath);
    const app = /^\/mobile\/chat\/app\/([0-9a-f-]{36})$/.exec(sendPath);
    const hash = topic ? payloadHash(Number(topic[1]), t) : app ? crypto.createHash('sha256').update(['app-send', app[1], t].join('\n')).digest('hex') : null;
    if (!hash) return false;
    const l = store.lookup(deviceId, requestId, hash);
    return l.kind === 'done' && chatRecordDelivered(l.status, l.body);
  }

  private documentDecisionNoticed = new Set<string>();
  /**
   * A verified decision row became readable here (written here or synced in, §3.5): if this machine
   * runs a live session for the document's conversation, give it one fixed line, once per row.
   */
  private documentDecisionApplied(row: import('../documents/rows.js').DocRow): void {
    if (row.eventKind !== 'decision') return;
    const key = `${row.origin}/${row.incarnation}#${row.seq}`;
    if (this.documentDecisionNoticed.has(key)) return;
    // Only fresh decisions: a restart or a late catch-up never replays old notices.
    const at = Date.parse(row.receivedAt);
    if (!Number.isFinite(at) || Date.now() - at > 30 * 60_000) return;
    this.documentDecisionNoticed.add(key);
    if (this.documentDecisionNoticed.size > 2000) this.documentDecisionNoticed.clear();
    setImmediate(() => {
      try {
        const docs = this.documents;
        const f = docs?.service.facts(row.docId);
        if (!docs || !f) return;
        const d = docs.service.decision(row.docId, { principal: { kind: 'bearer' }, actor: { type: 'machine' }, access: {}, reader: { kind: 'owner' } });
        if (!d.current || d.current.rowKey !== key) return;
        const words = row.verdict === 'approve' ? 'Approved' : 'Declined';
        this.documentNotifySession(f.primary, `[document decision] ${words} version ${d.current.versionLabel ?? '?'} of doc ${row.docId} by the owner's phone; confirm with GET /docs/${row.docId}/decision`, this.sessionManager as never);
      } catch { /* @silent-fallback-ok — the owner's message and the documents block also carry it */ }
    });
  }

  /** One fixed system line to a live Telegram-topic session for this conversation on this machine (§3.5). */
  documentNotifySession(primary: string, line: string, sm: { isSessionAlive(n: string): boolean; injectMessage(n: string, t: string, o?: { firstParty?: { source: string } }): unknown } | null): boolean {
    if (!sm || !primary.startsWith('telegram:')) return false;
    const topicId = Number(primary.slice(9));
    const name = (this.telegramAdapter as unknown as { getSessionForTopic?: (id: number) => string | null } | null)?.getSessionForTopic?.(topicId) ?? null;
    if (!name || !sm.isSessionAlive(name)) return false;
    return sm.injectMessage(name, `[system:document-decision telegram:${topicId}] ${line}`, { firstParty: { source: 'document-decision' } }) !== false;
  }

  /** May this phone get a push about an answer to this comment? Only its author's phones that can read the document. */
  private documentPushAllowed(deviceId: string, docId: string, commentKey: string): boolean {
    const svc = this.mobilePairing;
    const docs = this.documents;
    const d = svc?.devices.get(deviceId);
    if (!svc || !docs || !d) return false;
    const person = svc.personOfDevice(d);
    if (!person.ok) return false;
    const authorKey = person.role === 'owner' ? 'owner' : person.userId;
    if (!authorKey || !commentKey.startsWith(`${authorKey}:`)) return false;
    const facts = docs.service.facts(docId);
    if (!facts) return false;
    const principal = person.role === 'owner'
      ? { kind: 'owner-device' as const, client: 'phone' as const, approvedVia: d.approvedVia ?? 'phone' }
      : person.role === 'team' && person.tier ? { kind: 'person' as const, personKey: person.userId!, tier: person.tier, client: 'phone' as const } : null;
    if (!principal) return false;
    const reader = principal.kind === 'owner-device' ? { kind: 'owner' as const } : { kind: 'person' as const, personKey: principal.personKey, grants: [] };
    return docs.service.can(docId, { principal, actor: { type: 'machine' }, access: {}, reader }, 'read');
  }

  /** The page's deps: devices from the pairing registry, this machine's own names, its stable link origin. */
  private documentPageDeps(options: { config: InstarConfig; telegram?: { getLifelineTopicId?: () => number | null | undefined } | null }) {
    return {
      ...this.documentRouteDeps(options),
      // Document decisions (docs/specs/document-decisions.md).
      decisionRoot: (deviceId: string) => this.documentDecisionRoot(deviceId),
      chatDelivered: (deviceId: string, requestId: string, sendPath: string, text: string) => this.documentChatDelivered(deviceId, requestId, sendPath, text),
      notifyDecisionPhone: (docId: string, dedupeKey: string, verdict?: 'approve' | 'decline') => this.documentDecisionPush(docId, dedupeKey, verdict),
      notifySession: (primary: string, line: string) => this.documentNotifySession(primary, line, this.sessionManager as never),
      machineCaller: () => ({ principal: { kind: 'bearer' as const }, actor: { type: 'machine' as const }, access: this.mobilePairing?.teamLog()?.vector() ?? {}, reader: { kind: 'owner' as const } }),
      device: (deviceId: string) => {
        const svc = this.mobilePairing;
        if (!svc) return null;
        const d = svc.devices.get(deviceId);
        if (d) {
          if (d.status !== 'active') return null;
          // Identity A4: a phone paired on the home address works only on that listener (no document
          // page there), and a phone let in at the computer has no approval power until piece 3b (a
          // document decision is one). Neither is a document device.
          if (notADocumentDevice(d)) return null;
          if (setUpStanding(svc, d) !== 'ok') return null;
          // A member's linked computer is valid only while its link is (expiry, the linking phone).
          if (d.scope && (!linkStillValid(d, svc, Date.now()) || !svc.browserOn())) return null;
          const key = deviceKeyOf(d) ?? null;
          if (key && svc.keyLedger?.isRevoked(deviceKeyHashOf(key), d.id)) return null;
          const p = svc.personOfDevice(d);
          const person = p.ok ? { role: p.role, userId: p.userId, name: p.name, tier: p.tier } : null;
          return { person: person as never, client: isBrowserDevice(d) ? 'browser' as const : 'phone' as const, publicKey: key, approvedVia: d.approvedVia ?? null, scope: d.scope ?? null };
        }
        // A device paired on another machine: its replicated ledger activation and team binding (§3.6:
        // reads and writes work on any awake machine, nothing needs re-approval after a lease move).
        const act = this.documentLedgerActivation(deviceId);
        if (!act) return null;
        // The same rule from the replicated row: let in at the computer, or paired on a home address
        // (`<name>.local:<port>`, the only hosts that end that way).
        if (notADocumentDeviceRow(act)) return null;
        const k = this.documentDeviceKey(deviceId, act.keyHash);
        if (k.status !== 'ok' || k.role === 'unknown') return null;
        const standing = k.role === 'person' && k.personKey ? svc.teamStanding(k.personKey) : null;
        if (k.role === 'person' && !standing) return null;
        const person = k.role === 'owner'
          ? { ok: true, role: 'owner', userId: null, name: 'Owner', telegramUserId: null }
          : { ok: true, role: 'team', userId: k.personKey, name: standing!.name, telegramUserId: null, tier: standing!.tier };
        return { person: person as never, client: k.client, publicKey: k.publicKey, approvedVia: act.approvedVia ?? null, scope: svc.teamLog()?.state().browserLinks.get(act.keyHash)?.scope ?? null };
      },
      // member-browser-any-computer §3.5: a joined computer in use here is renewed by its home.
      deviceUsed: (deviceId: string) => this.joinedComputerUsed(deviceId),
      computerEndsAt: (deviceId: string) => {
        const svc = this.mobilePairing;
        const d = svc?.devices.get(deviceId);
        return svc && d ? joinedEndsAt(svc, d, Date.now()) : null;
      },
      isOwnHost: (host: string) => {
        const svc = this.mobilePairing;
        if (!svc) return false;
        if (svc.ownNames?.accepts(host)) return true;
        const o = svc.pairingOrigin();
        return !!o && o.host.toLowerCase() === host.toLowerCase();
      },
      stableOrigin: () => this.mobilePairing?.pairingOrigin()?.origin ?? configuredStableOrigin((options.config as { tunnel?: { type?: string; hostname?: string } }).tunnel) ?? null,
      ownerPresence: (req: import('express').Request, deviceId: string) => {
        const svc = this.mobilePairing;
        if (!svc || !approverPresenceKey(svc, deviceId)) return null; // piece 3a
        return { host: signedHost(req, svc, deviceId), verify: (message: string, sig: unknown) => verifyApproverPresence(svc, deviceId, message, sig) };
      },
      assetsDir: path.join(this.resolveDashboardDir(), 'docs'),
      personName: (personKey: string) => this.mobilePairing?.teamLog()?.state().people.get(personKey)?.name ?? null,
      agentName: () => options.config.projectName ? options.config.projectName.charAt(0).toUpperCase() + options.config.projectName.slice(1) : 'your agent',
      // Who can see it, in words, from the conversation's real readers (§3.6), with Telegram's own boundary.
      audienceWords: (ref: string, viewerIsOwner: boolean) => {
        const log = this.mobilePairing?.teamLog();
        const teamRef = ref.startsWith('app:') ? ref.slice(4) : ref;
        const tg = ref.startsWith('telegram:') ? '; anyone else in your Telegram group can also see messages about it' : '';
        // Others never learn who else has access (team policy: "Only the owner can see that").
        if (!viewerIsOwner) {
          const name = ref.startsWith('telegram:') ? this.telegramAdapter?.getTopicName(Number(ref.slice(9))) : this.appConversations?.store.getConversation(teamRef)?.title;
          return name ? `Everyone in "${name}"` : 'Everyone in this conversation';
        }
        const keys = new Set<string>();
        if (log) {
          for (const [k] of log.state().people) if (log.readerGrantsOf(k, teamRef).length > 0) keys.add(k);
          const owner = log.state().owned.get(teamRef);
          if (owner) keys.add(owner);
        }
        const names = [...keys].map((k) => log?.state().people.get(k)?.name ?? k);
        const base = names.length === 0 ? 'Only you' : names.length === 1 ? `You and ${names[0]}` : `You, ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
        return base + tg;
      },
    };
  }

  /** The measured path to default-on (docs/specs/feature-maturation-ladder.md). Dev-gated; never moves a feature. */
  private startMaturationLadder(
    options: { config: InstarConfig; liveConfig?: { set(path: string, value: unknown): void }; commitmentTracker?: import('../monitoring/CommitmentTracker.js').CommitmentTracker; coordinator?: import('../core/MultiMachineCoordinator.js').MultiMachineCoordinator | null },
    routeCtx: { guardRegistry?: GuardRegistry | null },
  ): void {
    const config = options.config;
    if (!config.stateDir || !isMaturationLadderEnabled(config)) return;
    try {
      const projectDir = config.projectDir;
      const machine = this.meshSelfId ?? config.projectName;
      const configPath = path.join(config.stateDir, 'config.json');
      this.featureEvidenceLog = new FeatureEvidenceLog({ projectDir, machine, instarVersion: config.version ?? '0.0.0' });
      setFeatureEvidenceLog(this.featureEvidenceLog);
      const d7 = this.blockerLifecycleService;
      const shipped = getMigrationDefaults('standalone');
      const coherenceCritical = new Set(COHERENCE_CRITICAL_FLAGS.map(f => f.configPath));
      const ladder = new MaturationLadderService({
        projectDir,
        machine,
        readRegistry: readShippedRegistry,
        readLiveConfig: () => {
          try {
            const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as Record<string, unknown>;
            return { developmentAgent: config.developmentAgent, ...raw };
          } catch { return null; } // @silent-fallback-ok — an unreadable config reads as nothing running; rungs fall to dark and moves refuse
        },
        shippedDefaults: () => shipped,
        d7: d7 ? {
          registerMaturationProjection: (ref, read) => d7.registerMaturationProjection(ref, read),
          readMaturationProjection: ref => d7.readMaturationProjection(ref),
          maturationContractHash: c => d7.maturationContractHash(c),
          evaluations: since => d7.maturationEvaluationRows(since),
        } : null,
        featureMetrics: this.featureMetricsLedger
          ? async hours => (await this.featureMetricsLedger!.summaryAsync({ sinceHours: hours })).features as unknown as MetricsSummaryRow[]
          : null,
        guardEffective: () => {
          const snapshot = resolveGuardConfigSnapshot(projectDir);
          const inventory = buildGuardInventory({
            snapshot,
            bootSnapshot: readGuardPostureBootSnapshot(config.stateDir),
            registry: routeCtx.guardRegistry ?? new GuardRegistry(),
            now: Date.now(),
            acceptedFallbacks: scopeAcceptedFallbacks(readAcceptedFallbacks(config.stateDir), this.meshSelfId ?? null),
          });
          return new Map(inventory.guards.map(g => [g.key, g.effective as string]));
        },
        commitments: options.commitmentTracker
          ? {
            record: input => options.commitmentTracker!.record(input as unknown as Parameters<import('../monitoring/CommitmentTracker.js').CommitmentTracker['record']>[0]),
            getActive: () => options.commitmentTracker!.getActive(),
          }
          : null,
        holdsLease: () => options.coordinator ? options.coordinator.holdsLease() : true,
        reviewTopic: () => {
          try {
            const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as { maturation?: { ladder?: { reviewTopic?: unknown } } };
            const t = raw.maturation?.ladder?.reviewTopic;
            return typeof t === 'number' && Number.isInteger(t) ? t : null;
          } catch { return null; } // @silent-fallback-ok — no readable topic means nothing is raised, the safe side
        },
        isCoherenceCritical: p => coherenceCritical.has(p),
        setConfig: (dotPath, value) => {
          if (!options.liveConfig) throw new Error('live config unavailable');
          options.liveConfig.set(dotPath, value);
        },
        isDevelopmentAgent: () => config.developmentAgent === true,
      });
      this.maturationLadder = ladder;
      // Re-read each time, so switching it off takes effect without a restart.
      const on = (): boolean => {
        try {
          const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as { maturation?: { ladder?: { enabled?: boolean } } };
          return resolveDevAgentGate(raw.maturation?.ladder?.enabled, config);
        } catch { return isMaturationLadderEnabled(config); } // @silent-fallback-ok — an unreadable config falls back to how this server booted
      };
      this.maturationLadderOn = on;
      d7?.setMaturationHooks({
        prepare: async () => { if (on()) await ladder.refresh(); },
        subjects: initiatives => (on() ? ladder.subjects(initiatives) : initiatives),
        after: () => { if (on()) ladder.raise(); },
      });
      // A pass can be up to six hours away; the numbers should not read empty until then.
      // Skipped when the scorer's own first pass (10s after boot) already read them: a second
      // read five seconds later held the starting server about 3s more for the same numbers.
      setTimeout(timedTick('AgentServer:maturationLadderFirstRefresh', () => { if (!ladder.hasRefreshed) void ladder.refresh().catch(() => { /* @silent-fallback-ok — the next pass reads again */ }); }), 15_000).unref?.();
    } catch (err) { // @silent-fallback-ok: logged; the ladder stays null and its route reports it unavailable
      console.warn('[maturation-ladder] init failed (non-fatal):', err);
      this.maturationLadder = null;
    }
  }

  /**
   * Build the quota-history ledger (docs/specs/quota-pacing-forecast.md) when the switch resolves
   * on and this machine has a subscription pool, attach it to the quota poller, and start its
   * unref'd maintenance timer (bucket flush, hourly compaction + tick row, daily retire sweep).
   */
  private startQuotaPacing(options: { config: InstarConfig; subscriptionPool?: import('../core/SubscriptionPool.js').SubscriptionPool; quotaPoller?: import('../core/QuotaPoller.js').QuotaPoller }): void {
    const config = options.config;
    if (!config.stateDir || !options.subscriptionPool || !isQuotaPacingEnabled(config)) return;
    try {
      const pool = options.subscriptionPool;
      const machineId = this.meshSelfId ?? 'local';
      const ledger = new QuotaHistoryLedger({
        stateDir: config.stateDir,
        logsDir: path.join(config.stateDir, '..', 'logs'),
        machineId,
        pool,
        enabled: () => isQuotaPacingEnabled(config),
      });
      ledger.setTickSource(async () => {
        const now = Date.now();
        const { summaries } = await buildLocalSummaries(ledger, pool, { machineId, pollIntervalMs: 15 * 60_000, now });
        const stale: Record<string, number> = {};
        const verdicts: Record<string, number> = {};
        for (const s of summaries) if (!s.fresh && s.staleReason) stale[s.staleReason] = (stale[s.staleReason] ?? 0) + 1;
        for (const p of assembleQuotaProviders(mergeQuotaLogins(summaries, now).logins, now, { localOnly: false })) {
          for (const a of p.accounts) if (a.weekly) verdicts[a.weekly.verdict] = (verdicts[a.weekly.verdict] ?? 0) + 1;
        }
        return { accounts: summaries.length, withHistory: summaries.filter((s) => s.newestPolledAt !== null).length, stale, verdicts };
      });
      options.quotaPoller?.setHistoryLedger(ledger);
      ledger.start();
      this.quotaPacingLedger = ledger;
      this.quotaPacingPoller = options.quotaPoller ?? null;
    } catch (error) { // @silent-fallback-ok: logged; the ledger stays null so GET /quota-pacing answers 503 and the poller is untouched
      console.warn('[quota-pacing] init failed (non-fatal):', error instanceof Error ? error.message : error);
      this.quotaPacingLedger = null;
    }
  }

  private startQueuePace(options: { config: InstarConfig; commitmentTracker?: import('../monitoring/CommitmentTracker.js').CommitmentTracker; evolution?: EvolutionManager }): void {
    const config = options.config;
    if (!config.stateDir) return;
    try {
      const machineId = this.meshSelfId ?? config.projectName;
      const ticks = this.queuePaceTickLog(config);
      const adapters: QueueAdapter[] = [];
      const ownerServing = () => { try { return this.feedbackOwnerServing?.() ?? false; } catch { return false; } }; // @silent-fallback-ok: an unreadable predicate is "not serving"
      if (this.feedbackDrainDb) {
        const db = this.feedbackDrainDb;
        adapters.push(feedbackTriageAdapter({ db, ownerServing }), feedbackFixAdapter({ db, ownerServing }));
      }
      const projectDir = path.dirname(config.stateDir);
      adapters.push(maturationAdapter(async () => {
        const { dir, error } = resolveReviewsDir(projectDir, maturationBoardConfig(config).reviewsDir);
        if (!dir) return error === 'no-reviews-dir' ? null : { error: error ?? 'reviews-dir-unreadable' };
        const rv = await readReviewDir(dir, Date.now(), machineId);
        if (rv.dirError) return { error: rv.dirError };
        return maturationHistorySeries(rv.reviews).map((r) => ({ date: r.date, at: maturationDateMs(r.date), rows: r.rows.map((x) => ({ id: x.id, verdict: x.verdict })) }));
      }));
      if (options.commitmentTracker) adapters.push(commitmentsAdapter(options.commitmentTracker, this.meshSelfId ?? null));
      if (options.evolution) adapters.push(evolutionAdapter(options.evolution));
      const triagePort = () => this.feedbackTriage?.service ?? null;
      let tuner: QueuePaceTuner | null = null;
      const ledger = new QueuePaceLedger({
        stateDir: config.stateDir, machineId, config: () => config, adapters, ticks,
        executorFacts: () => (this.feedbackDrainDb ? readExecutorFacts(this.feedbackDrainDb(), () => this.feedbackExecute?.service.status().reason === 'approver-not-independent', () => this.feedbackExecute?.service.repoSlug() ?? null) : null),
        triageCalls: () => { const t = triagePort(); return t ? { callsUsedToday: t.callsUsedToday(), maxCallsPerDay: t.maxCallsPerDay() } : null; },
        extraTicksAllowed: () => tuner?.extraTicksAllowed() ?? 0,
        tunerView: () => tuner?.view() ?? null,
        attention: {
          raise: async (item) => {
            if (!this.telegramAdapter) throw new Error('durable attention enqueue unavailable');
            await this.telegramAdapter.createAttentionItem(item);
          },
          clear: (key, resolution) => { this.telegramAdapter?.clearAttentionCondition({ conditionKey: key }, resolution); },
        },
        feedbackReportsPerDay: () => {
          if (!this.feedbackProcessing) return null;
          const since = Date.now() - 24 * 3_600_000;
          let n = 0;
          for (const items of this.feedbackProcessing.feedbackByCluster().values()) for (const f of items) { const t = f.receivedAt ? Date.parse(f.receivedAt) : NaN; if (t >= since) n++; }
          return n;
        },
      });
      tuner = new QueuePaceTuner({ stateDir: config.stateDir, config: () => config, ledger, ticks, triage: triagePort, ownerServing });
      this.queuePaceLedger = ledger;
      this.queuePaceTuner = tuner;
      const runLedger = () => { void ledger.tick().catch((e) => console.warn('[queue-pace] tick failed:', e instanceof Error ? e.message : e)); };
      const first = setTimeout(timedTick('AgentServer:queuePaceLedger(first)', runLedger), 60_000); first.unref?.();
      this.queuePaceTimers.push(first as unknown as ReturnType<typeof setInterval>);
      const every = setInterval(timedTick('AgentServer:queuePaceLedger', runLedger), 5 * 60_000); every.unref?.();
      this.queuePaceTimers.push(every);
      const pump = setInterval(timedTick('AgentServer:queuePaceTunerPump', () => { void tuner!.pump(); }), 60_000); pump.unref?.();
      this.queuePaceTimers.push(pump);
    } catch (error) { // @silent-fallback-ok: logged; the ledger stays null so GET /queue-pace answers 503 and nothing else is affected
      console.warn('[queue-pace] init failed (non-fatal):', error instanceof Error ? error.message : error);
      this.queuePaceLedger = null;
      this.queuePaceTuner = null;
    }
  }

  getApp(): Express {
    return this.app;
  }

  /**
   * The port the server actually holds, read from the bound socket (so a server
   * started with port 0 reports the port the OS gave it); undefined before
   * start() binds and after stop(). Read-only: config.port is not changed.
   */
  get boundPort(): number | undefined {
    const addr = this.server?.address();
    return addr && typeof addr === 'object' ? addr.port : undefined;
  }

  /**
   * WS5.2 R4a — TARGET-side acceptance of a cross-machine-delivered account-follow-me mandate (the
   * brains behind the `account-follow-me-mandate-deliver` mesh handler, which is wired in server.ts
   * where the peer-key resolver lives). `sender` MUST be the mesh-AUTHENTICATED envelope sender;
   * `operatorPublicKeyPem` is that sender's REGISTERED Ed25519 key (resolved by the caller from the
   * same registered-identity store verifyEnvelope used) — never a key from the payload. FAIL CLOSED:
   * feature dark / no store / signature-or-bounds failure → refuse + persist nothing.
   */
  acceptDeliveredMandateCommand(
    sender: string,
    portable: import('../coordination/AccountFollowMeMandateBridge.js').PortableMandate | undefined | null,
    operatorPublicKeyPem: string | null,
  ): { accepted: boolean; reason?: string; mandateId?: string } {
    if (!this.deliveredMandateStore) return { accepted: false, reason: 'delivered-mandate-store-unavailable' };
    const enabled = resolveDevAgentGate(
      (this.config as unknown as { multiMachine?: { accountFollowMe?: { enabled?: boolean } } })
        .multiMachine?.accountFollowMe?.enabled,
      this.config,
    );
    const reloginEnabled = this.config.subscriptionPool?.assistedRelogin?.enabled === true
      && this.config.subscriptionPool.assistedRelogin.dryRun !== true;
    const result = acceptMandateDelivery(
      {
        enabled: () => enabled,
        reloginEnabled: () => reloginEnabled,
        selfMachineId: () => this.meshSelfId ?? (this.config as { machineId?: string }).machineId ?? 'local',
        operatorMachinePublicKey: () => operatorPublicKeyPem,
        store: this.deliveredMandateStore,
        log: (m) => console.log(m),
      },
      sender,
      portable,
    );
    return result.accepted
      ? { accepted: true, mandateId: result.mandateId }
      : { accepted: false, reason: result.reason };
  }

  /** Wiring-integrity accessor: the ParallelWorkSentinel when constructed (enabled), else null. */
  getParallelWorkSentinel(): ParallelWorkSentinel | null {
    return this.parallelWorkSentinel;
  }

  /** Wiring-integrity accessor: the action-derived activity note store (CMT-810), else null. */
  getTopicActionNoteStore(): TopicActionNoteStore | null {
    return this.topicActionNotes;
  }

  /**
   * Wiring-integrity accessor: the PRODUCTION Self-Unblock checklist (real probe
   * providers + durable run store) when the self-unblock sub-feature is on, else
   * null. The PRODUCER surface POST /blockers/self-unblock-run runs this.
   */
  getSelfUnblockChecklist(): SelfUnblockChecklist | null {
    return this.selfUnblockChecklist;
  }

  /**
   * The topic-operator store (Know Your Principal #898). Exposed so the inbound
   * routing seam (`wireTelegramRouting`, increment 2e) binds the operator on the
   * POLLING ingress path with the SAME instance the routes use — the store caches
   * its map in memory, so constructing a second instance on the same file would
   * lose updates between the two caches.
   */
  /** Increment C — the router fan-out + gate observer reach the emitters here (late-bound; null while dark). */
  getSpendAlertEmitters(): SpendAlertEmitters | null {
    return this.spendAlertEmitters;
  }

  /**
   * Shared builder for the "💰 Routing & Spend Alerts" topic resolver — used by
   * BOTH the Increment-B money block (stale-price cadence) and the Increment-C
   * alert layer, whichever constructs first. Rung 2 carries both halves: the
   * machine-local persisted record AND the pool-published registry field
   * (FD-6 — a future serving-lease holder inherits the id, never re-creates).
   */
  /**
   * gemini-payg §5 notices → the approved "💰 Routing & Spend Alerts" voice: the
   * Increment-C dispatcher when it is up (its lanes, dedupe and dryRun soak), else the
   * Increment-B resolver. Security-class and money-critical notices ride the money lane.
   */
  private async deliverGeminiPaygNotice(n: { kind: string; dedupeKey: string; text: string; urgent: boolean }): Promise<boolean> {
    const kind = n.kind === 'month-full' ? 'cap-hit' : n.kind === 'invoice-drift' ? 'recon-drift' : n.urgent ? 'holder-dead' : 'door-dark';
    try {
      if (this.spendAlertDispatcher) {
        const r = await this.spendAlertDispatcher.dispatch({ kind, dedupeKey: n.dedupeKey, text: n.text } as Parameters<SpendAlertDispatcher['dispatch']>[0]);
        return r.decision === 'sent' || r.decision === 'sent-lifeline' || r.decision === 'queued-durable' || r.decision === 'quiet-recorded';
      }
      if (this.spendAlertResolver) {
        const r = await this.spendAlertResolver.emit({ kind: 'observed-drift', dedupeKey: n.dedupeKey, text: n.text });
        return r === 'sent' || r === 'sent-lifeline' || r === 'quiet-recorded';
      }
    } catch (err) { // @silent-fallback-ok: logged; the notice layer keeps it held for retry
      console.error(`[instar] gemini-payg notice could not be delivered (${n.kind}): ${String(err)}`);
      return false;
    }
    console.error(`[instar] gemini-payg notice (${n.kind}, no spend-alert channel on this machine): ` + n.text);
    return false;
  }

  private buildSpendAlertResolver(
    tg: TelegramAdapter,
    config: { stateDir: string; machineId?: string; routingSpend?: { alerts?: { telegramTopicId?: number | null } } },
    poolOn: boolean,
  ): SpendAlertResolver {
    const persistPath = path.join(config.stateDir, 'state', 'routing-spend-alert-topic.json');
    const machineId = (config as { machineId?: string }).machineId;
    const registry = new MachineIdentityManager(config.stateDir);
    return new SpendAlertResolver({
      configuredTopicId: () => {
        const id = config.routingSpend?.alerts?.telegramTopicId;
        return typeof id === 'number' && Number.isFinite(id) ? id : undefined;
      },
      readPersistedTopicId: () => {
        try {
          const raw = JSON.parse(fs.readFileSync(persistPath, 'utf-8')) as { topicId?: number };
          return typeof raw.topicId === 'number' ? raw.topicId : undefined;
        } catch {
          // @silent-fallback-ok: no persisted record yet — rung 2 simply misses.
          return undefined;
        }
      },
      persistTopicId: (topicId) => {
        try {
          const tmp = persistPath + '.tmp';
          fs.writeFileSync(tmp, JSON.stringify({ topicId }), { mode: 0o600 });
          fs.renameSync(tmp, persistPath);
        } catch {
          // @silent-fallback-ok: a failed persist means the next resolve re-runs
          // the ladder; creation stays fenced, so no duplicate can result.
        }
      },
      // FD-6 rung 2, pool half: the replicated machine-registry field.
      readPoolPublishedTopicId: () => registry.readAnyRoutingSpendAlertTopic(),
      publishTopicId: (topicId) => {
        if (!machineId) return; // single-machine installs: the local record suffices
        registry.updateRoutingSpendAlertTopic(machineId, topicId);
      },
      // Single machine trivially self-confirms (it IS the serving lease); on a
      // multi-machine pool the confirmed-lease plumbing is a tracked follow-up —
      // until then this machine does NOT create (fail toward the lifeline)
      // <!-- tracked: CMT-1929 -->.
      servingLeaseConfirmedAgoMs: () => (poolOn ? null : 0),
      createTopic: async () => {
        const t = await tg.createForumTopic('💰 Routing & Spend Alerts', undefined, {
          origin: 'system',
          bounded: true,
          label: 'routing-spend-alerts',
        });
        return t.topicId;
      },
      sendToTopic: async (topicId, text) => {
        const sent = await withNotificationEnvelope(stampSpendNotification(), async () => (tg)!.sendToTopic(topicId, text));
        return 'recorded' in sent && sent.recorded ? sent : true;
      },
      lifelineTopicId: () => tg.getLifelineTopicId(),
    });
  }

  /** The maturation ladder service (constructed late in boot); null until then or when disabled. */
  getMaturationLadder(): MaturationLadderService | null {
    return this.maturationLadder;
  }

  getTopicOperatorStore(): TopicOperatorStore | null {
    return this.topicOperatorStore;
  }

  /**
   * TOPIC-PROFILE-SPEC §9 — the escalation governor, exposed for the
   * orchestrator's escalation port (server.ts wiring late-binds through the
   * AgentServer ref so a profile-triggered kill releases the topic's ultra
   * lease). Null when model-tier escalation failed to initialize.
   */
  getEscalationGovernor(): EscalationGovernor | null {
    return this.escalationGovernorRef;
  }

  /**
   * WS5.3 (escalation-rides-topic) — the ephemeral per-topic escalation-hint
   * carrier, exposed so the server.ts wiring can (a) let the topic-profile
   * pull serve-handler PEEK the hint to carry it across the acquire pull, and
   * (b) drive the destination CONSUME + re-admit when the resumed session
   * spawns. Null when model-tier escalation failed to initialize.
   */
  getEscalationHintStore(): EscalationHintStore | null {
    return this.escalationHints;
  }

  /**
   * TOPIC-PROFILE-SPEC §7 — the FABLE in-flight swap engine, exposed for the
   * orchestrator's inFlightSwap port (the §7 in-flight row delegates to the
   * SAME ModelSwapService the /sessions/:name/model-swap route uses, so the
   * §10.2 closed-enum + cost-guard + idle disciplines apply identically).
   */
  getModelTierSwap(): ModelSwapService | null {
    return this.modelTierSwap;
  }
}

/**
 * CMT-2538 — the production Jev-first stop-check shadow, from the options the
 * server already holds (config, live config, provenance log). Dev-gated and
 * clamped to shadow inside the factory; the stop route never awaits it.
 */
function stopCheckJevFirstFor(options: {
  config: { stateDir: string; developmentAgent?: boolean; secrets?: { forceFileKey?: boolean } };
  liveConfig?: { get?<T>(path: string, def: T): T };
  judgmentProvenance?: import('../core/JudgmentProvenanceLog.js').JudgmentProvenanceLog;
}): ReturnType<typeof buildStopCheckJevFirst> {
  return buildStopCheckJevFirst({
    stateDir: options.config.stateDir,
    forceFileKey: options.config.secrets?.forceFileKey,
    developmentAgent: options.config.developmentAgent,
    readConfig: () => options.liveConfig?.get?.('intelligence.jevFirstStopCheck', undefined as never)
      ?? (options.config as { intelligence?: { jevFirstStopCheck?: { enabled?: boolean; stage?: 'off' | 'shadow' | 'live' } } }).intelligence?.jevFirstStopCheck,
    provenance: () => options.judgmentProvenance ?? null,
  });
}
