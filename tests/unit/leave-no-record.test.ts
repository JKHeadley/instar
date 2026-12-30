// safe-git-allow: test file, direct fs usage is fixture setup only.
/** A call marked `leaveNoRecord` must never end up in the session files of the program that answers it. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ClaudeCliIntelligenceProvider } from '../../src/core/ClaudeCliIntelligenceProvider.js';
import { CodexCliIntelligenceProvider } from '../../src/core/CodexCliIntelligenceProvider.js';
import { GeminiCliIntelligenceProvider } from '../../src/core/GeminiCliIntelligenceProvider.js';
import { IntelligenceRouter } from '../../src/core/IntelligenceRouter.js';
import { InteractivePoolIntelligenceProvider } from '../../src/core/InteractivePoolIntelligenceProvider.js';
import { PiCliIntelligenceProvider } from '../../src/core/PiCliIntelligenceProvider.js';
import { ReloginLastResortProvider } from '../../src/core/ReloginLastResortProvider.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { IntelligenceOptions } from '../../src/core/types.js';
import { neutralName } from '../../src/feedback-factory/agreedReports.js';
import { FEEDBACK_READINESS_DECISION_POINT, FEEDBACK_READINESS_PROMPT_ID, FEEDBACK_READINESS_SCHEMA_ID, FeedbackReadinessArbiter } from '../../src/feedback-factory/drain/FeedbackReadinessArbiter.js';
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
