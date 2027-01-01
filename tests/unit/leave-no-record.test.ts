// safe-git-allow: test file, direct fs usage is fixture setup only.
/** A call marked `leaveNoRecord` must never end up in the session files of the program that answers it. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ClaudeCliIntelligenceProvider } from '../../src/core/ClaudeCliIntelligenceProvider.js';
import { CodexCliIntelligenceProvider } from '../../src/core/CodexCliIntelligenceProvider.js';
import { GeminiCliIntelligenceProvider } from '../../src/core/GeminiCliIntelligenceProvider.js';
import { DecisionQualityRecorderImpl, installDecisionQualityRecorder } from '../../src/core/DecisionQualityRecorderImpl.js';
import { IntelligenceRouter } from '../../src/core/IntelligenceRouter.js';
import { InteractivePoolIntelligenceProvider } from '../../src/core/InteractivePoolIntelligenceProvider.js';
import { JudgmentProvenanceLog } from '../../src/core/JudgmentProvenanceLog.js';
import { PiCliIntelligenceProvider } from '../../src/core/PiCliIntelligenceProvider.js';
import { ReloginLastResortProvider } from '../../src/core/ReloginLastResortProvider.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { _resetDecisionQualityForTest } from '../../src/core/decisionQualityTypes.js';
import type { IntelligenceOptions, IntelligenceProvider } from '../../src/core/types.js';
import { getCensusEntry } from '../../src/data/provenanceCoverage.js';
import { neutralName } from '../../src/feedback-factory/agreedReports.js';
import { FEEDBACK_READINESS_DECISION_POINT, FEEDBACK_READINESS_PROMPT_ID, FEEDBACK_READINESS_SCHEMA_ID, FeedbackReadinessArbiter } from '../../src/feedback-factory/drain/FeedbackReadinessArbiter.js';
import { FEEDBACK_TRIAGE_DECISION_POINT, FEEDBACK_TRIAGE_PROMPT_ID, FEEDBACK_TRIAGE_SCHEMA_ID, FeedbackTriageArbiter } from '../../src/feedback-factory/triage/FeedbackTriageArbiter.js';
import { GeminiInternalProvider } from '../../src/providers/gemini-internal/GeminiInternalProvider.js';
import { GeminiApiProvider } from '../../src/providers/metered/gemini-api/GeminiApiProvider.js';
import { writeStandInScript } from '../helpers/standInScript.js';

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leave-no-record-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'leave-no-record-fixture:cleanup' }); });

/** Stands in for both programs: writes its arguments down and answers in the shape each caller reads. */
function standIn(answer = 'yes'): string {
  const bin = path.join(dir, 'stand-in.sh');
  fs.writeFileSync(path.join(dir, 'answer'), answer);
  writeStandInScript(bin, `#!/bin/sh
: > "${dir}/argv"
OUT=""; PREV=""
for a in "$@"; do
  printf '%s\\n' "$a" >> "${dir}/argv"
  if [ "$PREV" = "--output-last-message" ]; then OUT="$a"; fi
  PREV="$a"
done
cat > /dev/null
if [ -n "$OUT" ]; then cat "${dir}/answer" > "$OUT"; fi
echo '{"is_error":false,"result":"yes"}'
`);
  return bin;
}
const argv = () => fs.readFileSync(path.join(dir, 'argv'), 'utf8').split('\n');
const noRecord = (more: IntelligenceOptions = {}) => ({ timeoutMs: 20_000, ...more, leaveNoRecord: true }) as IntelligenceOptions;

describe('a call that must leave no record', () => {
  it.each<[string, IntelligenceOptions]>([
    ['an ordinary call', {}],
    ['a locked-down reviewer call', { reviewerHardening: { model: 'claude-opus-4-8' } }],
    ['a single-subscription call', { singleSubscription: true }],
  ])('Claude starts without saving the session: %s', async (_name, form) => {
    const claude = new ClaudeCliIntelligenceProvider(standIn());
    await claude.evaluate('kept as before', { timeoutMs: 20_000, ...form });
    expect(argv()).not.toContain('--no-session-persistence');
    await claude.evaluate('words that can be taken back', noRecord(form));
    expect(argv()).toContain('--no-session-persistence');
  });

  it.each([true, false])('Codex starts without saving the session on a login of its own too (json output: %s)', async (json) => {
    const codex = new CodexCliIntelligenceProvider({ codexPath: standIn(), resolveExecJson: () => json });
    await codex.evaluate('kept as before', { timeoutMs: 20_000 });
    expect(argv()).not.toContain('--ephemeral');
    await codex.evaluate('words that can be taken back', noRecord());
    expect(argv()).toContain('--ephemeral');
  });

  it('the readiness reviewer works through the real Codex program with no account chosen', async () => {
    const answer = JSON.stringify({ decisions: [{ clusterId: neutralName('invented'), outcome: 'ready', confidence: 0.9, reasonCodes: ['coherent-recurrence'], evidenceIds: ['feedback:1'] }] });
    const codex = new CodexCliIntelligenceProvider({ codexPath: standIn(answer), resolveExecJson: () => true });
    const router = new IntelligenceRouter({ defaultProvider: codex, defaultFramework: 'codex-cli', resolveConfig: () => undefined, buildProvider: () => null });
    const decisions = await new FeedbackReadinessArbiter(router).decideBatch({
      authorityId: 'invented', agentId: 'invented', ownerMachineId: 'invented', ownerEpoch: 1, provider: 'codex-cli', modelFamily: 'gpt-6-astra',
      promptVersion: FEEDBACK_READINESS_PROMPT_ID, schemaVersion: FEEDBACK_READINESS_SCHEMA_ID, decisionPointId: FEEDBACK_READINESS_DECISION_POINT,
      maxBatch: 50, maxTokens: 500, maxDailySpendUsd: 1, generation: 1, revoked: false,
    }, [{ clusterId: 'invented', title: 'Invented fault', type: 'bug', reportCount: 1, firstSeenAt: 1, lastSeenAt: 2, evidenceIds: ['feedback:1'] }]);
    expect(decisions).toMatchObject([{ clusterId: 'invented', outcome: 'ready' }]);
    expect(argv()).toEqual(expect.arrayContaining(['gpt-6-astra', '--ephemeral']));
  });

  it.each([
    GeminiCliIntelligenceProvider, PiCliIntelligenceProvider, InteractivePoolIntelligenceProvider,
    ReloginLastResortProvider, GeminiInternalProvider, GeminiApiProvider,
  ])('an engine that cannot promise it refuses before it does anything: %o', async (engine) => {
    // An empty `this`: whatever the engine touched before refusing would fail with another message.
    await expect(engine.prototype.evaluate.call({} as never, 'words that can be taken back', noRecord()))
      .rejects.toThrow('without keeping a record');
  });

  it('every engine in the source either honours the mark or only hands the call on', () => {
    const handsOn = ['AnthropicSubscriptionRouter', 'CircuitBreakingIntelligenceProvider', 'IntelligenceRouter', 'SingleFlightProvider', 'SpawnCapIntelligenceProvider'];
    const src = path.resolve(__dirname, '../../src');
    const silent = (fs.readdirSync(src, { recursive: true }) as string[])
      .filter((f) => f.endsWith('.ts') && !handsOn.includes(path.basename(f, '.ts')))
      .filter((f) => {
        const text = fs.readFileSync(path.join(src, f), 'utf8');
        return /class \w+[^{]* implements [^{]*\bIntelligenceProvider\b/.test(text) && !/leaveNoRecord|refuseLeaveNoRecord/.test(text);
      });
    expect(silent).toEqual([]);
  });
});

/** The local record of decisions keeps the beginning of an answer it cannot name, and for some checks the whole answer. */
describe('the local record of decisions keeps nothing of the answer to such a call', () => {
  const answering = (answer: string): IntelligenceProvider => ({
    frameworkId: 'codex-cli',
    evaluate: async (_prompt: string, o?: IntelligenceOptions) => { o?.onModel?.({ model: 'gpt-6-astra', framework: 'codex-cli' }); return answer; },
  } as IntelligenceProvider);
  const routerFor = (answer: string) => new IntelligenceRouter({ defaultProvider: answering(answer), defaultFramework: 'codex-cli', resolveConfig: () => undefined, buildProvider: () => null });

  /** Runs one call with the real recorder and gives back what lies in the file afterwards. */
  async function written(call: () => Promise<unknown>): Promise<{ file: string; row: Record<string, any> }> {
    const folder = fs.mkdtempSync(path.join(dir, 'record-'));
    const log = new JudgmentProvenanceLog({ dir: folder, log: () => {} });
    _resetDecisionQualityForTest();
    installDecisionQualityRecorder(new DecisionQualityRecorderImpl({
      ledger: null, judgmentProvenance: log, census: { getCensusEntry, getVolumeClass: () => 'full' },
      config: { developmentAgent: true, provenance: { uniformSeam: { enabled: true, dryRun: false } } },
    }));
    try { await call(); await log.flush(); } finally { installDecisionQualityRecorder(null); _resetDecisionQualityForTest(); await log.close(); }
    const file = fs.readdirSync(folder).filter((f) => f.endsWith('.jsonl')).map((f) => fs.readFileSync(path.join(folder, f), 'utf8')).join('');
    return { file, row: JSON.parse(file.trim().split('\n').pop()!) };
  }

  it.each<[string, IntelligenceOptions, Record<string, unknown>]>([
    ['an answer nobody can name', {}, {}],
    ['a check whose naming of the answer fails', { classifyVerdict: () => { throw new Error('cannot name it'); } }, {}],
    ['a check that keeps its input with the whole answer', {}, { _contentFull: { judged: { input: { asked: 'an invented question' } } } }],
    ['a reference read out of the answer', { classifyVerdict: (answer: string) => ({ acted: true, verdictId: answer.slice(0, 13) }) }, {}],
  ])('%s', async (_name, form, context) => {
    const answer = 'violet kettle, said the invented report';
    const ask = (more: IntelligenceOptions) => routerFor(answer).evaluate('an invented question', {
      ...form, ...more, provenance: { decisionPoint: 'stop-gate-invented', context: { size: 7, ...context }, optionsPresented: ['yes', 'no'], promptId: 'invented-v1' },
    });
    expect((await written(() => ask({}))).file).toContain('violet kettle');
    const { file, row } = await written(async () => expect(await ask({ leaveNoRecord: true })).toBe(answer));
    expect(file).not.toContain('kettle');
    expect(row).toMatchObject({ kind: 'decision', decisionPoint: 'stop-gate-invented', model: 'gpt-6-astra', contextFull: { size: 7 } });
  });

  it('sorting an agreed report leaves its result, and no word of the summary', async () => {
    const answer = JSON.stringify({ decisions: [{
      summary: 'The violet kettle whistles twice.', clusterId: neutralName('invented'), disposition: 'work', reason: 'actionable', duplicateOf: null, fixedBy: null,
      severity: 'low', effort: 's', needsSpec: false, userFacing: true, priority: 10, confidence: 0.9, brief: { component: 'kettle', symptom: '', expected: '', reproduction: '' },
    }] });
    const { file, row } = await written(async () => {
      const { rows } = await new FeedbackTriageArbiter(routerFor(answer)).decideBatch({
        authorityId: 'invented', agentId: 'invented', ownerMachineId: 'invented', ownerEpoch: 1, provider: 'codex-cli', modelFamily: 'gpt-6-astra',
        promptVersion: FEEDBACK_TRIAGE_PROMPT_ID, schemaVersion: FEEDBACK_TRIAGE_SCHEMA_ID, decisionPointId: FEEDBACK_TRIAGE_DECISION_POINT,
        maxBatch: 50, maxTokens: 500, maxDailySpendUsd: 1, generation: 1, revoked: false,
      }, [{
        clusterId: 'invented', title: 'Invented fault', type: 'bug', reportCount: 1, firstSeenAt: '2026-01-01T00:00:00.000Z', lastSeenAt: '2026-01-01T00:00:00.000Z',
        recurrenceCount: 0, reports: [], truncation: null, neighbours: [], mergedPrs: [],
      }]);
      expect(rows).toMatchObject([{ clusterId: 'invented', disposition: 'work', summary: 'The violet kettle whistles twice.' }]);
    });
    expect(file).not.toContain('kettle');
    expect(row).toMatchObject({ kind: 'decision', decisionPoint: 'feedback-triage', model: 'gpt-6-astra' });
  });
});
