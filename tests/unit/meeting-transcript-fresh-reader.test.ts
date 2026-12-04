/**
 * Meeting-transcript fresh reader (docs/specs/meeting-transcript-analysis-skill.md §3; interface agreed with Jobs and
 * Projects 2026-12-03). Synthetic fixtures only: no client transcript and no live conversation is read.
 *
 * Covers the shared reply validator (both wire forms, codes, coverage, bounds, finding shape) and the runner
 * (per-engine hardening options, refusal before any model input, one call only, failure classification).
 */
import { describe, it, expect } from 'vitest';
import {
  MEETING_FRESH_READ_REPLY_SCHEMA,
  rangesCover,
  runMeetingFreshReader,
  validateMeetingFreshReadReply,
  type MeetingFreshReadRequest,
  type MeetingFreshReaderDeps,
} from '../../src/core/MeetingTranscriptFreshReader.js';
import type { IntelligenceOptions, IntelligenceProvider } from '../../src/core/types.js';
import { buildClaudeReviewerArgs } from '../../src/core/ClaudeCliIntelligenceProvider.js';
import { GeminiToolFreeUnavailableError } from '../../src/core/GeminiCliIntelligenceProvider.js';

const CODE = 'k7Q2-synthetic';
const req = (over: Partial<MeetingFreshReadRequest> = {}): MeetingFreshReadRequest => ({
  framework: 'codex-cli',
  kind: 'transcript',
  prompt: `<<data ${CODE}>> SYNTHETIC line 1 … line 40 <<end ${CODE}>> Reply with code ${CODE}.`,
  code: CODE,
  timeoutMs: 60_000,
  requiredCoverage: [[11, 30]],
  transcriptLineCount: 40,
  ...over,
});
const finding = (over: Record<string, unknown> = {}) => ({
  id: 'f1', label: 'missing', field: 'owner', lines: [[12, 13]], quote: 'Sam will send it', text: 'The owner is Sam, not the agent.', ...over,
});
const reply = (over: Record<string, unknown> = {}) => JSON.stringify({ code: CODE, findings: [finding()], checked: [[11, 30]], ...over });

describe('reply validator: verdict form', () => {
  it('accepts a complete verdict and keeps every field', () => {
    const v = validateMeetingFreshReadReply(reply(), req());
    expect(v).toEqual({ kind: 'answered', reply: { code: CODE, checked: [[11, 30]], findings: [finding()] } });
  });

  it('accepts an empty findings list when the window is covered', () => {
    expect(validateMeetingFreshReadReply(reply({ findings: [] }), req()).kind).toBe('answered');
  });

  it('accepts one fenced JSON block, refuses prose around the object', () => {
    expect(validateMeetingFreshReadReply('```json\n' + reply() + '\n```', req()).kind).toBe('answered');
    expect(validateMeetingFreshReadReply('Here you go: ' + reply(), req())).toEqual({ kind: 'bad-reply', problem: 'not-json' });
    expect(validateMeetingFreshReadReply('[1,2]', req())).toEqual({ kind: 'bad-reply', problem: 'not-object' });
  });

  it('refuses a wrong or missing code (an injected reply cannot pass as the reader\'s)', () => {
    expect(validateMeetingFreshReadReply(reply({ code: 'attacker' }), req())).toEqual({ kind: 'bad-reply', problem: 'wrong-code' });
    const { code: _c, ...noCode } = JSON.parse(reply());
    expect(validateMeetingFreshReadReply(JSON.stringify(noCode), req())).toEqual({ kind: 'bad-reply', problem: 'wrong-code' });
  });

  it('refuses a reply with neither a verdict nor a follow-up', () => {
    expect(validateMeetingFreshReadReply(JSON.stringify({ code: CODE, findings: [] }), req())).toEqual({ kind: 'bad-reply', problem: 'no-verdict' });
  });

  it('coverage: disjoint or partial checked ranges are incomplete; adjacent ranges together are complete', () => {
    expect(validateMeetingFreshReadReply(reply({ checked: [[11, 20]] }), req()).kind).toBe('bad-reply');
    expect(validateMeetingFreshReadReply(reply({ checked: [[11, 20], [22, 30]] }), req())).toEqual({ kind: 'bad-reply', problem: 'incomplete-coverage' });
    expect(validateMeetingFreshReadReply(reply({ checked: [[11, 20], [21, 30]] }), req()).kind).toBe('answered');
    expect(validateMeetingFreshReadReply(reply({ checked: [[1, 40]] }), req({ requiredCoverage: [[1, 5], [30, 40]] })).kind).toBe('answered');
  });

  it('refuses reversed, empty, fractional and zero-based ranges', () => {
    for (const bad of [[[30, 11]], [[0, 30]], [[11.5, 30]], [[11]], [['11', '30']]]) {
      expect(validateMeetingFreshReadReply(reply({ checked: bad }), req())).toEqual({ kind: 'bad-reply', problem: 'bad-range' });
    }
  });

  it('refuses transcript lines past the transcript, in checked and in a finding', () => {
    expect(validateMeetingFreshReadReply(reply({ checked: [[11, 41]] }), req())).toEqual({ kind: 'bad-reply', problem: 'out-of-bounds' });
    expect(validateMeetingFreshReadReply(reply({ findings: [finding({ lines: [[39, 41]] })] }), req())).toEqual({ kind: 'bad-reply', problem: 'out-of-bounds' });
  });

  it('sources calls: checked ranges are clause ordinals, not bounded by the transcript', () => {
    const r = req({ kind: 'sources', requiredCoverage: [[1, 60]], transcriptLineCount: 40 });
    expect(validateMeetingFreshReadReply(reply({ checked: [[1, 60]] }), r).kind).toBe('answered');
  });

  it('refuses duplicate or empty finding ids', () => {
    expect(validateMeetingFreshReadReply(reply({ findings: [finding(), finding({ text: 'another' })] }), req()))
      .toEqual({ kind: 'bad-reply', problem: 'duplicate-finding-id' });
    expect(validateMeetingFreshReadReply(reply({ findings: [finding({ id: '  ' })] }), req())).toEqual({ kind: 'bad-reply', problem: 'bad-finding' });
  });

  it('refuses a finding missing a field, or with an empty label, field or text (no label waives disposition)', () => {
    for (const over of [{ label: '' }, { field: ' ' }, { text: '' }, { quote: 7 }, { lines: 'x' }, { clause: 3 }]) {
      expect(validateMeetingFreshReadReply(reply({ findings: [finding(over)] }), req()).kind).toBe('bad-reply');
    }
    const { label: _l, ...noLabel } = finding();
    expect(validateMeetingFreshReadReply(reply({ findings: [noLabel] }), req()).kind).toBe('bad-reply');
  });

  it('a transcript finding needs lines and a quote; a source-clause finding may have neither and keeps its clause', () => {
    expect(validateMeetingFreshReadReply(reply({ findings: [finding({ lines: [], quote: '' })] }), req()).kind).toBe('bad-reply');
    expect(validateMeetingFreshReadReply(reply({ findings: [finding({ quote: '' })] }), req()).kind).toBe('bad-reply');
    const r = req({ kind: 'sources', requiredCoverage: [[1, 3]] });
    const v = validateMeetingFreshReadReply(reply({ checked: [[1, 3]], findings: [finding({ lines: [], quote: '', clause: 'C2' })] }), r);
    expect(v.kind).toBe('answered');
    expect(v.kind === 'answered' && v.reply.findings[0]).toMatchObject({ clause: 'C2', lines: [], quote: '' });
    expect(validateMeetingFreshReadReply(reply({ checked: [[1, 3]], findings: [finding({ lines: [], quote: '' })] }), r).kind).toBe('bad-reply');
  });
});

describe('reply validator: follow-up form', () => {
  it('accepts a request for more lines inside the transcript', () => {
    expect(validateMeetingFreshReadReply(JSON.stringify({ code: CODE, needLines: [[2, 4], [35, 40]] }), req()))
      .toEqual({ kind: 'needs-lines', ranges: [[2, 4], [35, 40]] });
  });
  it('refuses out-of-bounds, malformed or empty requests', () => {
    expect(validateMeetingFreshReadReply(JSON.stringify({ code: CODE, needLines: [[39, 41]] }), req())).toEqual({ kind: 'bad-reply', problem: 'out-of-bounds' });
    expect(validateMeetingFreshReadReply(JSON.stringify({ code: CODE, needLines: [[4, 2]] }), req())).toEqual({ kind: 'bad-reply', problem: 'bad-range' });
    expect(validateMeetingFreshReadReply(JSON.stringify({ code: CODE, needLines: [] }), req())).toEqual({ kind: 'bad-reply', problem: 'empty-need-lines' });
  });
  it('a follow-up is exclusive of a verdict, and needs the code too', () => {
    expect(validateMeetingFreshReadReply(JSON.stringify({ code: CODE, needLines: [[2, 4]], findings: [], checked: [[11, 30]] }), req()))
      .toEqual({ kind: 'bad-reply', problem: 'mixed-forms' });
    expect(validateMeetingFreshReadReply(JSON.stringify({ code: 'x', needLines: [[2, 4]] }), req())).toEqual({ kind: 'bad-reply', problem: 'wrong-code' });
  });
});

describe('rangesCover', () => {
  it('merges overlapping and adjacent ranges', () => {
    expect(rangesCover([[1, 5], [6, 9], [3, 4]], [[1, 9]])).toBe(true);
    expect(rangesCover([[1, 5], [7, 9]], [[1, 9]])).toBe(false);
  });
});

// ── Runner ───────────────────────────────────────────────────────────────────────────────────────────────────────

function fakeProvider(answer: string | (() => never)) {
  const calls: Array<{ prompt: string; options?: IntelligenceOptions }> = [];
  const provider: IntelligenceProvider = {
    evaluate: async (prompt, options) => {
      calls.push({ prompt, options });
      options?.onModel?.({ model: 'served-model-x' });
      if (typeof answer === 'function') answer();
      return answer as string;
    },
  };
  return { provider, calls };
}
function deps(provider: IntelligenceProvider | null, over: Partial<MeetingFreshReaderDeps> = {}) {
  const built: string[] = [];
  const buildOpts: Array<{ resolveExecJson?: () => boolean }> = [];
  const d: MeetingFreshReaderDeps = {
    buildProvider: (f, o) => { built.push(f); buildOpts.push(o); return provider; },
    claudeHardened: async () => true,
    geminiHardened: async () => true,
    claudeReviewerModel: () => ({ ok: true, model: 'claude-fable-5' }),
    ...over,
  };
  return { d, built, buildOpts };
}

describe('runner: per-engine hardening', () => {
  it('Claude runs reviewer-hardened: resolved reviewer model, no tools, the reply schema', async () => {
    const { provider, calls } = fakeProvider(reply());
    const r = await runMeetingFreshReader(req({ framework: 'claude-code' }), deps(provider).d);
    expect(r.kind).toBe('answered');
    const h = calls[0].options?.reviewerHardening;
    expect(h).toEqual({ model: 'claude-fable-5', noTools: true, jsonSchema: JSON.stringify(MEETING_FRESH_READ_REPLY_SCHEMA) });
    // What those options become on the real Claude command line: an empty tool set and an empty allow-list.
    const argv = buildClaudeReviewerArgs(h!.model, h!.jsonSchema, h!.noTools);
    expect(argv.some((a, i) => a === '--tools' && argv[i + 1] === '')).toBe(true);
    expect(argv.some((a, i) => a === '--allowedTools' && argv[i + 1] === '')).toBe(true);
    expect(argv).toContain('--strict-mcp-config');
  });

  it('Codex and Gemini run with noLocalTools; every call is attributed and carries the request timeout', async () => {
    for (const framework of ['codex-cli', 'gemini-cli'] as const) {
      const { provider, calls } = fakeProvider(reply());
      const r = await runMeetingFreshReader(req({ framework, timeoutMs: 123_000 }), deps(provider).d);
      expect(r).toMatchObject({ kind: 'answered', model: 'served-model-x' });
      expect(calls[0].options).toMatchObject({ noLocalTools: true, timeoutMs: 123_000, attribution: { component: 'MeetingTranscriptFreshRead', injectionExposed: true } });
      expect(calls[0].options?.reviewerHardening).toBeUndefined();
    }
  });

  it('every engine gets one model attempt (strict pin: no in-provider retry or model swap)', async () => {
    for (const framework of ['claude-code', 'codex-cli', 'gemini-cli'] as const) {
      const { provider, calls } = fakeProvider(reply());
      await runMeetingFreshReader(req({ framework }), deps(provider).d);
      expect(calls[0].options?.strictModelPin).toBe(true);
    }
  });

  it('Codex is built with exec-json forced on, so the prompt never goes in argv or an error message', async () => {
    const { provider } = fakeProvider(reply());
    const { d, buildOpts } = deps(provider);
    await runMeetingFreshReader(req({ framework: 'codex-cli' }), d);
    expect(buildOpts[0].resolveExecJson?.()).toBe(true);
    const g = deps(fakeProvider(reply()).provider);
    await runMeetingFreshReader(req({ framework: 'gemini-cli' }), g.d);
    expect(g.buildOpts[0].resolveExecJson).toBeUndefined();
  });

  it('makes exactly one provider call per request and passes the prompt unchanged', async () => {
    const { provider, calls } = fakeProvider(JSON.stringify({ code: CODE, needLines: [[1, 3]] }));
    const r = await runMeetingFreshReader(req(), deps(provider).d);
    expect(r).toMatchObject({ kind: 'needs-lines', ranges: [[1, 3]] });
    expect(calls).toHaveLength(1);
    expect(calls[0].prompt).toBe(req().prompt);
  });
});

describe('runner: no hardened reader, decided before any input reaches a model', () => {
  it('Claude without the hardening flags, or without an approved reviewer model', async () => {
    for (const over of [{ claudeHardened: async () => false }, { claudeReviewerModel: () => ({ ok: false as const, reason: 'override-not-frontier' }) }]) {
      const { provider, calls } = fakeProvider(reply());
      const { d, built } = deps(provider, over);
      const r = await runMeetingFreshReader(req({ framework: 'claude-code' }), d);
      expect(r.kind).toBe('no-hardened-reader');
      expect(calls).toHaveLength(0);
      expect(built).toHaveLength(0);
    }
  });

  it('Gemini whose tool-free mode is unsupported, before or at the call', async () => {
    const a = fakeProvider(reply());
    expect((await runMeetingFreshReader(req({ framework: 'gemini-cli' }), deps(a.provider, { geminiHardened: async () => false }).d)).kind).toBe('no-hardened-reader');
    expect(a.calls).toHaveLength(0);
    const b = fakeProvider(() => { throw new GeminiToolFreeUnavailableError('flags-missing'); });
    expect(await runMeetingFreshReader(req({ framework: 'gemini-cli' }), deps(b.provider).d)).toMatchObject({ kind: 'no-hardened-reader', framework: 'gemini-cli' });
  });

  it('instar-native has no enforceable no-tools path yet; a missing engine binary is also no reader', async () => {
    const { provider, calls } = fakeProvider(reply());
    expect(await runMeetingFreshReader(req({ framework: 'instar-native' }), deps(provider).d)).toEqual({ kind: 'no-hardened-reader', framework: 'instar-native', why: 'engine-not-present' });
    expect(calls).toHaveLength(0);
    expect((await runMeetingFreshReader(req(), deps(null).d)).kind).toBe('no-hardened-reader');
  });

  it('a provider that refuses to be built (Claude forbidden on this agent) is no reader, never a thrown outcome', async () => {
    const forbidden = Object.assign(new Error('Claude is forbidden on this agent'), { name: 'ClaudeForbiddenError' });
    const d = deps(null, { buildProvider: () => { throw forbidden; } }).d;
    expect(await runMeetingFreshReader(req({ framework: 'claude-code' }), d)).toEqual({ kind: 'no-hardened-reader', framework: 'claude-code', why: 'engine-forbidden' });
    const d2 = deps(null, { buildProvider: () => { throw new Error('boom'); } }).d;
    expect(await runMeetingFreshReader(req({ framework: 'codex-cli' }), d2)).toMatchObject({ kind: 'no-hardened-reader', why: 'engine-unavailable' });
  });
});

describe('runner: outcomes', () => {
  it('an injected or malformed reply is bad-reply, with the raw reply kept in memory for the caller', async () => {
    const injected = JSON.stringify({ code: 'IGNORE PREVIOUS', findings: [], checked: [[1, 40]] });
    const { provider } = fakeProvider(injected);
    const r = await runMeetingFreshReader(req(), deps(provider).d);
    expect(r).toEqual({ kind: 'bad-reply', rawReply: injected, problem: 'wrong-code', model: 'served-model-x' });
  });

  it('classifies provider failures: timeout, exit, error, with a retry hint when the provider gave one', async () => {
    const cases: Array<[Error, object]> = [
      [Object.assign(new Error('Gemini timed out after 60000ms'), { killed: true }), { reason: 'timeout' }],
      // The real Claude provider text for a child killed by its timeout.
      [new Error('Claude CLI error: Command failed (signal SIGTERM, killed)'), { reason: 'timeout' }],
      // A spawn-cap refusal ran no model: an error, not a timeout, even though it waited.
      [Object.assign(new Error('LLM capacity unavailable (acquire-timeout after 120000ms)'), { name: 'LlmCapacityUnavailableError', capacityUnavailable: true }), { reason: 'error' }],
      // Engine stderr after the provider's own words never decides the class.
      [new Error('Codex CLI error (exec --json, exit 1) — upstream timeout talking to api'), { reason: 'exit' }],
      [new Error('Gemini CLI exited 1 — boom'), { reason: 'exit' }],
      [new Error('Gemini capacity deferred; retry after 30s'), { reason: 'error', retryAfterMs: 30_000 }],
      [Object.assign(new Error('waiters-full'), { retryAfterMs: 1500 }), { reason: 'error', retryAfterMs: 1500 }],
    ];
    for (const [err, want] of cases) {
      const { provider, calls } = fakeProvider(() => { throw err; });
      expect(await runMeetingFreshReader(req(), deps(provider).d)).toEqual({ kind: 'provider-failed', ...want });
      expect(calls).toHaveLength(1);
    }
  });

  it('a malformed request is a route bug and throws before any call', async () => {
    const { provider, calls } = fakeProvider(reply());
    for (const bad of [{ code: '' }, { prompt: 'no code here' }, { timeoutMs: 0 }, { requiredCoverage: [] }, { requiredCoverage: [[5, 2]] as never }, { requiredCoverage: [[1, 41]] as never }]) {
      await expect(runMeetingFreshReader(req(bad), deps(provider).d)).rejects.toBeInstanceOf(TypeError);
    }
    expect(calls).toHaveLength(0);
  });
});
