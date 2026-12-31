import { describe, it, expect, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { BackupManager } from '../../src/core/BackupManager.js';
import { GitSyncManager, type GitSyncConfig } from '../../src/core/GitSync.js';
import { MessagingToneGate, renderToneGatePrompt, resolveToneGateOperatorConfig } from '../../src/core/MessagingToneGate.js';
import { buildStructuredSha256Identity, CONTENT_FULL_KEY, JudgmentProvenanceLog } from '../../src/core/JudgmentProvenanceLog.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

const BODY_MARKER = 'SAMPLE_DRAFT';
const TURN_MARKER = 'SAMPLE_MIXED_CONVERSATION';

describe('local tone replay boundaries', () => {
  it('rebuilds all rendered inputs from disk after the clock changes, without wider source records', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tone-rebuild-'));
    const log = new JudgmentProvenanceLog({ dir });
    const now = Date.UTC(2026, 1, 2, 12);
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      const seen: { prompt?: string; context?: Record<string, unknown> } = {};
      const provider: IntelligenceProvider = {
        async evaluate(prompt, options) {
          seen.prompt = prompt;
          seen.context = options?.provenance?.context;
          return JSON.stringify({ pass: true, rule: '', issue: '', suggestion: '' });
        },
      };
      const gate = new MessagingToneGate(provider, resolveToneGateOperatorConfig({ developmentAgent: true }));
      gate.setSignalShadow({
        observe() {},
        liveSignals: async () => ({
          jevUsed: true,
          signals: [{ kind: 'file-path', detected: true, source: 'jev', normalizedValue: 'sample-path', modelProbability: 0.93 }],
        }),
      });
      // Older inputs can still carry peer data. Only local reach belongs in a new capture.
      const legacyReach = {
        browserAccounts: [], omittedAccounts: 0, keyReads: ['sample-local'],
        otherMachines: [{ machineId: 'pine', nickname: 'SamplePeer', browser: {
          ageMinutes: 3, omitted: 0, accounts: [{ service: 'sample-service', identity: 'sample-account',
            owner: 'agent', lastVerifiedAt: new Date(now - 420000).toISOString() }],
        } }],
      };
      await gate.review('> quoted draft ' + BODY_MARKER, {
        channel: 'telegram', messageKind: 'reply', liveArtefactSignals: true,
        turnOutsideContent: 'present',
        recentMessages: ['NOT_RENDERED', 'one', 'two', 'three', 'four', 'five', TURN_MARKER]
          .map(text => ({ role: 'user' as const, text })),
        targetStyle: 'sample-style',
        signals: { surfaceReferral: { hasLink: true, hasOnScreenWords: true, renderConfirmed: false, phrase: 'sample-screen' } },
        agentState: { sessionElapsedMs: 12345, sessionRemainingMs: null, isTimeBoxed: false },
        agentReach: legacyReach,
        specConstitutionChecks: [{ slug: 'sample-spec', checkedAt: new Date(now).toISOString(),
          standardsChecked: 1, degraded: false, findingsCount: 0, atRisk: [] }],
        waitingAsk: {
          linked: [{ topicId: 8, messageId: 9, found: true, sentBy: 'person', text: 'sample-linked' }],
          cards: [{ cardId: 'c1', found: true, ownConsole: true, title: 'sample-card', waitingOn: 'owner' }],
        },
      });
      for (const marker of [BODY_MARKER, TURN_MARKER, 'Channel: telegram', 'sample-style', 'sample-screen',
        'B22_SURFACE_REFERRAL', '12345', 'sample-local', 'sample-spec', 'sample-linked', 'sample-card', 'sample-path', 'source=jev',
        'HISTORICAL EVIDENCE SCOPE']) expect(seen.prompt).toContain(marker);
      await log.recordDecisionFlushed({
        component: 'MessagingToneGate', decisionPoint: 'messaging-tone-gate', context: seen.context!,
        optionsPresented: ['PASS', 'BLOCK'], decision: 'PASS', reason: 'test', floor: 'test', fallbackRung: 'llm',
      });
      clock.mockReturnValue(now + 3600000);
      const raw = fs.readFileSync(path.join(dir, fs.readdirSync(dir).find(f => f.endsWith('.jsonl'))!), 'utf8');
      expect(raw).not.toContain('NOT_RENDERED');
      const row = JSON.parse(raw);
      expect(row.contextFull.promptSha256).toBe(buildStructuredSha256Identity(seen.prompt!));
      const parts = row.contextFull[CONTENT_FULL_KEY].replayParts;
      const rebuilt = renderToneGatePrompt(parts);
      expect(rebuilt).toBe(seen.prompt);
      for (const marker of ['SamplePeer', 'sample-account', 'last verified 7 min ago']) {
        expect(rebuilt).not.toContain(marker);
      }
      expect(buildStructuredSha256Identity(rebuilt)).toBe(row.contextFull.replayPromptSha256);
    } finally {
      clock.mockRestore();
      await log.close();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/tone-gate-replay-boundaries.test.ts:cleanup' });
    }
  });

  it('excludes the private rows from backup and sync even when Git reports a tracked change', () => {
    const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tone-export-'));
    try {
      const stateDir = path.join(projectDir, '.instar');
      const local = 'state/judgment-provenance';
      fs.mkdirSync(path.join(stateDir, local), { recursive: true });
      fs.writeFileSync(path.join(stateDir, local, 'sample.jsonl'), JSON.stringify({ _contentFull: { replayParts: BODY_MARKER } }));
      fs.writeFileSync(path.join(stateDir, 'example.md'), 'public');
      const backups = new BackupManager(stateDir, { includeFiles: [local + '/', 'example.md'] });
      const snap = backups.createSnapshot('manual');
      expect(snap.files).toContain('example.md');
      expect(fs.existsSync(path.join(backups.getSnapshotPath(snap.id), local))).toBe(false);
      const sync = new GitSyncManager({ projectDir, stateDir, machineId: 'sample', autoPush: false,
        identityManager: {} as GitSyncConfig['identityManager'], securityLog: {} as GitSyncConfig['securityLog'] });
      const selector = sync as unknown as { gitExecRaw(): string; syncEligibleDirtyPaths(paths: string[]): { filesToAdd: string[]; selected: string[]; stagedConflict: boolean } };
      selector.gitExecRaw = () => [' M .instar/' + local + '/sample.jsonl', '?? .instar/' + local + '/', ' M .instar/example.md', ''].join('\0');
      expect(selector.syncEligibleDirtyPaths([stateDir])).toEqual({
        filesToAdd: ['.instar/example.md'],
        selected: ['.instar/example.md'],
        stagedConflict: false,
      });
    } finally {
      SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/tone-gate-replay-boundaries.test.ts:cleanup' });
    }
  });
});
