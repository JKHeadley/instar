/**
 * The final stateSync stores map — the gate-resolved per-store flags every emitter,
 * receive advert and union reader consults.
 *
 * Moved verbatim out of an inline IIFE in src/commands/server.ts, which sat at
 * TypeScript's TS2563 control-flow-analysis limit (one more condition there and tsc
 * failed). The body below is the IIFE's body unchanged; every value it used to read
 * from the enclosing scope now arrives on `input` under the same name, so the
 * expressions, their order and their short-circuits are identical. Pure: no I/O, and
 * the two helpers it calls (resolveCorrectionLearningMode, resolveDevAgentGate) are
 * pure reads of `config`.
 *
 * Not to be confused with `resolveStateSyncStores` in ./devAgentGate.ts, which builds
 * the BASE map (`_stateSyncStoresBase`) this function starts from.
 */
import type { InstarConfig } from './types.js';
import type { StateSyncStores } from './ReplicatedRecordEnvelope.js';
import { resolveCorrectionLearningMode } from './correctionLearningMode.js';
import { resolveDevAgentGate } from './devAgentGate.js';

export interface FinalStateSyncStoresInput {
  /** The dev-gate-resolved base map (devAgentGate.resolveStateSyncStores). Returned AS-IS (same object) when nothing forces a store on. */
  _stateSyncStoresBase: StateSyncStores | undefined;
  /** The coherence journal, or a falsy value when it is not running. Only its truthiness is read. */
  coherenceJournal: unknown;
  /** The agent config: read for failure callouts, the failureCallout kill switch and the ecosystemIdeas gate. */
  config: Pick<InstarConfig, 'monitoring' | 'multiMachine' | 'ecosystemIdeas' | 'developmentAgent'>;
  _appNativeOn: boolean;
  _appUnreadOn: boolean;
  _accountFollowMeEnabled: boolean;
  _pinReplicateEnabled: boolean;
  _staleOwnerReleaseResolved: boolean;
  _chiefOfStaffStoreOn: boolean;
  _workBoardOn: boolean;
  _projectAppsOn: boolean;
  _projectAppsCustomOn: boolean;
  _suggestionDecisionsOn: boolean;
  _ownedRepoOn: boolean;
  _telegramTopicNamesOn: boolean;
  /** D114: the agent-wide Antigravity settings follow the antigravity-cli framework switch
   *  (with the journal live); `antigravitySettings.enabled: false` is the kill switch. */
  _antigravitySettingsOn?: boolean;
}

export function resolveFinalStateSyncStores(input: FinalStateSyncStoresInput): StateSyncStores | undefined {
  const {
    _stateSyncStoresBase, coherenceJournal, config,
    _appNativeOn, _appUnreadOn, _accountFollowMeEnabled, _pinReplicateEnabled, _staleOwnerReleaseResolved,
    _chiefOfStaffStoreOn, _workBoardOn, _projectAppsOn, _projectAppsCustomOn, _suggestionDecisionsOn,
    _ownedRepoOn, _telegramTopicNamesOn,
  } = input;
  const _antigravitySettingsOn = input._antigravitySettingsOn === true && !!coherenceJournal && _stateSyncStoresBase?.antigravitySettings?.enabled !== false;
  let s = _stateSyncStoresBase ?? {};
  s = { ...s, failureCallout: { enabled: !!coherenceJournal && resolveCorrectionLearningMode(config).failureCalloutsEnabled && (config.multiMachine?.stateSync?.failureCallout as { enabled?: boolean } | undefined)?.enabled !== false } };
  // On wherever the journal is live: a yes or no belongs to the person, not one machine
  // (docs/specs/recommended-services.md). Without the journal there is no applier, so it isn't advertised.
  const _recommendedServicesOn = !!coherenceJournal && _stateSyncStoresBase?.recommendedServices?.enabled !== false;
  if (_recommendedServicesOn) s = { ...s, recommendedServices: { enabled: true } };
  // The email outbox rides the same condition: a live row must reach a successor (backup-email-sending).
  if (_recommendedServicesOn && _stateSyncStoresBase?.emailOutbox?.enabled !== false) s = { ...s, emailOutbox: { enabled: true } };
  if (_appNativeOn) s = { ...s, appConversations: { enabled: true }, mobileDeviceKeyLedger: { enabled: true }, ...(_appUnreadOn ? { readMarkers: { enabled: true } } : {}), listPins: { enabled: true } };
  // Level 1 endorsements (docs/specs/level1-everyday-answers.md §1): a reader verifies each one against the device-key
  // ledger, so the store rides with the ledger; `level1Endorsement.enabled: false` is the kill switch. Nothing writes it yet.
  if (_appNativeOn) s = { ...s, level1Endorsement: { enabled: _stateSyncStoresBase?.level1Endorsement?.enabled !== false } };
  if (resolveDevAgentGate(config.ecosystemIdeas?.enabled, config)) s = { ...s, ecosystemIdeas: { enabled: true } };
  if (_accountFollowMeEnabled) s = { ...s, subscriptionAccountMeta: { enabled: true } };
  if (_pinReplicateEnabled) s = { ...s, topicPins: { enabled: true } };
  if (_staleOwnerReleaseResolved) s = { ...s, topicClaimAnnotations: { enabled: true } };
  // Chief of Staff (docs/specs/chief-of-staff-topic.md §1.2): its records — check-ins, notes,
  // bindings, last-tick — must be agent-wide, never machine-local. The store follows the feature
  // switch; without it every record was refused 'disabled' and a check-in never counted anywhere.
  if (_chiefOfStaffStoreOn) s = { ...s, chiefOfStaff: { enabled: true } };
  // Work Board (docs/specs/work-board-asks.md, Multi-machine posture): cards are the agent's, never
  // one machine's, so the store is forced on with the feature.
  if (_workBoardOn) s = { ...s, workBoard: { enabled: true } };
  // Trust journey: authority replication is part of stage 0 and forced on wherever the journal
  // runs, never behind a flag (trust-journey spec 6a "Backup, config, rollback").
  const _trustJourneyStoreOn = !!coherenceJournal;
  if (_trustJourneyStoreOn) s = { ...s, trustJourney: { enabled: true }, trustJourneyOutcomes: { enabled: true } };
  // Project apps (docs/specs/project-apps.md §5): offers and the owner's answers are the agent's.
  if (_projectAppsOn) s = { ...s, projectApps: { enabled: true } };
  // Project apps part 2 (docs/specs/project-apps-sandbox.md §3.2): the custom apps' code and data are
  // the agent's, so their own kind is forced on with `projectApps.custom.enabled`.
  if (_projectAppsCustomOn) s = { ...s, projectAppBlobs: { enabled: true } };
  // Conversations suggestions (docs/specs/conversation-graph-suggestions-replicated-decisions.md): the owner's
  // decisions are the agent's, so the store is on wherever the journal runs; `enabled: false` is the kill switch.
  if (_suggestionDecisionsOn) s = { ...s, conversationGraphSuggestions: { enabled: true } };
  // Owned-repository registry (docs/specs/no-data-loss-on-machine-death.md §1.8): the records follow
  // `noDataLoss.repos.enabled` (development-agent gate); `ownedRepo.enabled: false` is the kill switch.
  if (_ownedRepoOn) s = { ...s, ownedRepo: { enabled: true } };
  if (_telegramTopicNamesOn) s = { ...s, telegramTopicNames: { enabled: true } };
  if (_antigravitySettingsOn) s = { ...s, antigravitySettings: { enabled: true } };
  return _antigravitySettingsOn || _ownedRepoOn || s.failureCallout?.enabled || _recommendedServicesOn || _appNativeOn || _accountFollowMeEnabled || _pinReplicateEnabled || _workBoardOn || _projectAppsOn || _trustJourneyStoreOn || _suggestionDecisionsOn || _telegramTopicNamesOn || _staleOwnerReleaseResolved || _chiefOfStaffStoreOn || _stateSyncStoresBase ? s : _stateSyncStoresBase;
}
