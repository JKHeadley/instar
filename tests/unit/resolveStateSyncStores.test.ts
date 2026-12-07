/**
 * Pins resolveFinalStateSyncStores (src/core/resolveStateSyncStores.ts), the body of the
 * IIFE that used to build `_stateSyncStoresResolved` inline in src/commands/server.ts.
 * The move is a pure refactor, so these outputs are what the inline IIFE returned.
 */
import { describe, it, expect } from 'vitest';
import { resolveFinalStateSyncStores, type FinalStateSyncStoresInput } from '../../src/core/resolveStateSyncStores.js';

type Config = FinalStateSyncStoresInput['config'];

/** Everything off: no journal, no flags, failure callouts switched off, not a dev agent. */
function allOff(over: Partial<FinalStateSyncStoresInput> = {}): FinalStateSyncStoresInput {
  return {
    _stateSyncStoresBase: undefined,
    coherenceJournal: null,
    config: { monitoring: { failureCallouts: { enabled: false } } } as unknown as Config,
    _appNativeOn: false,
    _appUnreadOn: false,
    _accountFollowMeEnabled: false,
    _pinReplicateEnabled: false,
    _staleOwnerReleaseResolved: false,
    _chiefOfStaffStoreOn: false,
    _workBoardOn: false,
    _projectAppsOn: false,
    _projectAppsCustomOn: false,
    _suggestionDecisionsOn: false,
    _ownedRepoOn: false,
    _telegramTopicNamesOn: false,
    ...over,
  };
}

const OFF_CALLOUT = { failureCallout: { enabled: false } };

describe('resolveFinalStateSyncStores — everything off', () => {
  it('returns undefined when there is no base map and nothing forces a store on', () => {
    expect(resolveFinalStateSyncStores(allOff())).toBeUndefined();
  });

  it('with no journal, failure callouts stay off even when the monitoring switch is on', () => {
    expect(resolveFinalStateSyncStores(allOff({ config: { monitoring: {} } as unknown as Config }))).toBeUndefined();
  });

  it('a non-empty base is truthy, so the resolver returns its own map (base entries kept, failureCallout added, base untouched)', () => {
    const base = { preferences: { enabled: true } };
    const out = resolveFinalStateSyncStores(allOff({ _stateSyncStoresBase: base }));
    expect(out).not.toBe(base);
    expect(out).toEqual({ preferences: { enabled: true }, ...OFF_CALLOUT });
    expect(base).toEqual({ preferences: { enabled: true } });
  });

  it('an empty base object is truthy, so a new map comes back carrying the failureCallout entry', () => {
    const base = {};
    const out = resolveFinalStateSyncStores(allOff({ _stateSyncStoresBase: base }));
    expect(out).not.toBe(base);
    expect(out).toEqual(OFF_CALLOUT);
  });
});

describe('resolveFinalStateSyncStores — each flag on by itself', () => {
  const single: Array<[string, Partial<FinalStateSyncStoresInput>, Record<string, { enabled: boolean }>]> = [
    ['_appNativeOn', { _appNativeOn: true }, { appConversations: { enabled: true }, mobileDeviceKeyLedger: { enabled: true }, listPins: { enabled: true }, level1Endorsement: { enabled: true } }],
    ['_appNativeOn + _appUnreadOn', { _appNativeOn: true, _appUnreadOn: true }, { appConversations: { enabled: true }, mobileDeviceKeyLedger: { enabled: true }, readMarkers: { enabled: true }, listPins: { enabled: true }, level1Endorsement: { enabled: true } }],
    ['_accountFollowMeEnabled', { _accountFollowMeEnabled: true }, { subscriptionAccountMeta: { enabled: true } }],
    ['_pinReplicateEnabled', { _pinReplicateEnabled: true }, { topicPins: { enabled: true } }],
    ['_staleOwnerReleaseResolved', { _staleOwnerReleaseResolved: true }, { topicClaimAnnotations: { enabled: true } }],
    ['_chiefOfStaffStoreOn', { _chiefOfStaffStoreOn: true }, { chiefOfStaff: { enabled: true } }],
    ['_workBoardOn', { _workBoardOn: true }, { workBoard: { enabled: true } }],
    ['_projectAppsOn', { _projectAppsOn: true }, { projectApps: { enabled: true } }],
    ['_suggestionDecisionsOn', { _suggestionDecisionsOn: true }, { conversationGraphSuggestions: { enabled: true } }],
    ['_ownedRepoOn', { _ownedRepoOn: true }, { ownedRepo: { enabled: true } }],
    ['_telegramTopicNamesOn', { _telegramTopicNamesOn: true }, { telegramTopicNames: { enabled: true } }],
  ];
  for (const [name, over, extra] of single) {
    it(`${name} adds only its own store(s)`, () => {
      expect(resolveFinalStateSyncStores(allOff(over))).toEqual({ ...OFF_CALLOUT, ...extra });
    });
  }

  it('_projectAppsCustomOn alone adds projectAppBlobs but is not in the return guard (no base ⇒ undefined)', () => {
    expect(resolveFinalStateSyncStores(allOff({ _projectAppsCustomOn: true }))).toBeUndefined();
    const out = resolveFinalStateSyncStores(allOff({ _projectAppsCustomOn: true, _stateSyncStoresBase: {} }));
    expect(out).toEqual({ ...OFF_CALLOUT, projectAppBlobs: { enabled: true } });
  });

  it('_appUnreadOn without _appNativeOn adds nothing', () => {
    expect(resolveFinalStateSyncStores(allOff({ _appUnreadOn: true }))).toBeUndefined();
  });

  it('the ecosystemIdeas gate (explicit enabled) adds the store but is not in the return guard', () => {
    const config = { monitoring: { failureCallouts: { enabled: false } }, ecosystemIdeas: { enabled: true } } as unknown as Config;
    expect(resolveFinalStateSyncStores(allOff({ config }))).toBeUndefined();
    expect(resolveFinalStateSyncStores(allOff({ config, _stateSyncStoresBase: {} }))).toEqual({ ...OFF_CALLOUT, ecosystemIdeas: { enabled: true } });
  });

  it('a development agent turns ecosystemIdeas on through the gate when it is not set explicitly', () => {
    const config = { monitoring: { failureCallouts: { enabled: false } }, developmentAgent: true } as unknown as Config;
    expect(resolveFinalStateSyncStores(allOff({ config, _stateSyncStoresBase: {} }))).toEqual({ ...OFF_CALLOUT, ecosystemIdeas: { enabled: true } });
  });

  it('the journal alone turns on failure callouts, recommended services, the email outbox and the trust journey', () => {
    const out = resolveFinalStateSyncStores(allOff({ coherenceJournal: {}, config: { monitoring: {} } as unknown as Config }));
    expect(out).toEqual({
      failureCallout: { enabled: true },
      recommendedServices: { enabled: true },
      emailOutbox: { enabled: true },
      trustJourney: { enabled: true },
      trustJourneyOutcomes: { enabled: true },
    });
  });
});

describe('resolveFinalStateSyncStores — kill switches with the journal on', () => {
  it('config failureCallout.enabled:false, base recommendedServices/emailOutbox false', () => {
    const base = { recommendedServices: { enabled: false }, emailOutbox: { enabled: false } };
    const config = { monitoring: {}, multiMachine: { stateSync: { failureCallout: { enabled: false } } } } as unknown as Config;
    expect(resolveFinalStateSyncStores(allOff({ coherenceJournal: {}, config, _stateSyncStoresBase: base }))).toEqual({
      recommendedServices: { enabled: false },
      emailOutbox: { enabled: false },
      failureCallout: { enabled: false },
      trustJourney: { enabled: true },
      trustJourneyOutcomes: { enabled: true },
    });
  });

  it('emailOutbox false alone keeps recommendedServices on but not the outbox', () => {
    const out = resolveFinalStateSyncStores(allOff({ coherenceJournal: {}, config: { monitoring: {} } as unknown as Config, _stateSyncStoresBase: { emailOutbox: { enabled: false } } }));
    expect(out?.recommendedServices).toEqual({ enabled: true });
    expect(out?.emailOutbox).toEqual({ enabled: false });
  });
});

describe('resolveFinalStateSyncStores — mixed case', () => {
  it('level1Endorsement: rides with the device-key ledger; explicit false in the base is the kill switch', () => {
    const killed = resolveFinalStateSyncStores(allOff({ _appNativeOn: true, _stateSyncStoresBase: { level1Endorsement: { enabled: false } } }));
    expect(killed?.level1Endorsement).toEqual({ enabled: false });
    expect(killed?.mobileDeviceKeyLedger).toEqual({ enabled: true });
    expect(resolveFinalStateSyncStores(allOff({ _workBoardOn: true }))?.level1Endorsement).toBeUndefined();
  });

  it('keeps base entries, overrides forced ones, and never mutates the base', () => {
    const base = { preferences: { enabled: true, dryRun: true }, workBoard: { enabled: false }, telegramTopicNames: { enabled: true } };
    const snapshot = JSON.parse(JSON.stringify(base));
    const out = resolveFinalStateSyncStores(allOff({
      _stateSyncStoresBase: base,
      coherenceJournal: {},
      config: { monitoring: {} } as unknown as Config,
      _appNativeOn: true,
      _appUnreadOn: false,
      _workBoardOn: true,
      _pinReplicateEnabled: true,
      _projectAppsOn: true,
      _projectAppsCustomOn: true,
      _ownedRepoOn: true,
    }));
    expect(out).toEqual({
      preferences: { enabled: true, dryRun: true },
      workBoard: { enabled: true },
      telegramTopicNames: { enabled: true },
      failureCallout: { enabled: true },
      recommendedServices: { enabled: true },
      emailOutbox: { enabled: true },
      appConversations: { enabled: true },
      mobileDeviceKeyLedger: { enabled: true },
      listPins: { enabled: true },
      level1Endorsement: { enabled: true },
      topicPins: { enabled: true },
      trustJourney: { enabled: true },
      trustJourneyOutcomes: { enabled: true },
      projectApps: { enabled: true },
      projectAppBlobs: { enabled: true },
      ownedRepo: { enabled: true },
    });
    expect(out).not.toBe(base);
    expect(base).toEqual(snapshot);
  });
});
