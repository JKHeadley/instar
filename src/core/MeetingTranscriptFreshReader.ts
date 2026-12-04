/**
 * MeetingTranscriptFreshReader — one fresh, tool-less reader call for the meeting-transcript skill
 * (docs/specs/meeting-transcript-analysis-skill.md §3, the approved #3347 fresh-read contract).
 *
 * Scope (owner split agreed 2026-12-03, .instar/state/handoffs/jobs-projects-20261124/
 * meeting-fresh-reader-interface-20261203.md): this module owns provider hardening, the single invocation and reply
 * validation. The route owns prompt assembly, admission, the on-disk record, recovery and follow-up calls.
 *
 * Guarantees:
 * - Hardened engines only, decided BEFORE any input reaches a model: Claude with reviewer hardening (resolved
 *   reviewer model, empty tools, strict MCP, JSON schema), Codex exec-json with its tool-free profile, Gemini CLI
 *   with its tool-free profile (deny-all admin policy). Anything else answers `no-hardened-reader`.
 * - Exactly one provider call per request, through `buildIntelligenceProvider` (spawn cap and breaker), never the
 *   general router. The provider's own timeout is the only timer; no retry and no second call are made here.
 * - One runtime validator for every engine. A reply is `answered`, `needs-lines` or `bad-reply`; nothing else.
 * - No logging. The raw reply is returned to the caller in memory only, for its private journal.
 */
import { buildIntelligenceProvider, type IntelligenceFramework } from './intelligenceProviderFactory.js';
import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK, GEMINI_CLI_FRAMEWORK } from './frameworkFacts.js';
import type { IntelligenceOptions, IntelligenceProvider } from './types.js';
import { resolveClaudeReviewerModel } from './crossModelReviewer.js';
import { detectClaudePath, detectGeminiPath } from './Config.js';
import { geminiSupportsToolFree } from './geminiToolFreeProfile.js';
import { execFile } from 'node:child_process';

// ── The agreed contract (interface file, 2026-12-03) ─────────────────────────────────────────────────────────────

/** Inclusive, one-based integer coordinates. No empty or reversed ranges. */
export type MeetingReadRange = readonly [from: number, to: number];

export interface MeetingFreshReadRequest {
  framework: typeof CLAUDE_CODE_FRAMEWORK | typeof CODEX_CLI_FRAMEWORK | typeof GEMINI_CLI_FRAMEWORK | 'instar-native';
  kind: 'transcript' | 'sources';
  /** Built by the route from validated files. Includes the nonce and data boundaries. */
  prompt: string;
  code: string;
  timeoutMs: number;
  /** Transcript-window lines for transcript calls, clause ordinals for sources calls. */
  requiredCoverage: readonly MeetingReadRange[];
  transcriptLineCount: number;
}

export interface MeetingFreshReadFinding {
  id: string;
  label: string;
  field: string;
  /** Transcript lines, including for a source finding when transcript evidence exists. */
  lines: MeetingReadRange[];
  quote: string;
  clause?: string;
  text: string;
}

export interface MeetingFreshReadReply {
  code: string;
  findings: MeetingFreshReadFinding[];
  checked: MeetingReadRange[];
}

export type MeetingFreshReadResult =
  | { kind: 'answered'; reply: MeetingFreshReadReply; rawReply: string; model: string }
  | { kind: 'needs-lines'; ranges: MeetingReadRange[]; rawReply: string; model: string }
  | { kind: 'bad-reply'; rawReply: string; model?: string; problem?: MeetingReplyProblem }
  | { kind: 'no-hardened-reader'; framework: MeetingFreshReadRequest['framework']; why?: string }
  | { kind: 'provider-failed'; reason: 'timeout' | 'exit' | 'error'; retryAfterMs?: number };

/** Attribution component for every reader call (spec §3 Record). */
export const MEETING_FRESH_READ_COMPONENT = 'MeetingTranscriptFreshRead';

// ── Reply schema and validation (shared by all engines) ──────────────────────────────────────────────────────────

const RANGE_SCHEMA = { type: 'array', items: { type: 'integer', minimum: 1 }, minItems: 2, maxItems: 2 };

/**
 * The structured-output schema handed to Claude (`--json-schema`). One object shape covers both wire forms; the
 * runtime validator below enforces that a reply is EITHER a verdict (`findings` + `checked`) OR a follow-up request
 * (`needLines`), never both, so the schema need not express the exclusion.
 */
export const MEETING_FRESH_READ_REPLY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['code'],
  properties: {
    code: { type: 'string' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'label', 'field', 'lines', 'quote', 'text'],
        properties: {
          id: { type: 'string' },
          label: { type: 'string' },
          field: { type: 'string' },
          lines: { type: 'array', items: RANGE_SCHEMA },
          quote: { type: 'string' },
          clause: { type: 'string' },
          text: { type: 'string' },
        },
      },
    },
    checked: { type: 'array', items: RANGE_SCHEMA },
    needLines: { type: 'array', items: RANGE_SCHEMA, minItems: 1 },
  },
} as const;

/** Why a reply was refused. Names only the defect, never reply text, so a caller may log it. */
export type MeetingReplyProblem =
  | 'not-json' | 'not-object' | 'wrong-code' | 'mixed-forms' | 'no-verdict'
  | 'bad-range' | 'out-of-bounds' | 'incomplete-coverage'
  | 'bad-finding' | 'duplicate-finding-id' | 'empty-need-lines';

export type MeetingReplyValidation =
  | { kind: 'answered'; reply: MeetingFreshReadReply }
  | { kind: 'needs-lines'; ranges: MeetingReadRange[] }
  | { kind: 'bad-reply'; problem: MeetingReplyProblem };

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** A well-formed inclusive range: two integers, from >= 1, from <= to. */
function asRange(v: unknown): MeetingReadRange | null {
  if (!Array.isArray(v) || v.length !== 2 || !isInt(v[0]) || !isInt(v[1])) return null;
  if (v[0] < 1 || v[0] > v[1]) return null;
  return [v[0], v[1]] as const;
}

/** Does the union of `have` cover every line of every range in `need`? */
export function rangesCover(have: readonly MeetingReadRange[], need: readonly MeetingReadRange[]): boolean {
  const merged = [...have].sort((a, b) => a[0] - b[0]).reduce<Array<[number, number]>>((acc, [a, b]) => {
    const last = acc[acc.length - 1];
    if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b);
    else acc.push([a, b]);
    return acc;
  }, []);
  return need.every(([a, b]) => merged.some(([x, y]) => x <= a && b <= y));
}

/**
 * Extract the JSON object from a reply. Strict JSON first; else a single fenced block (```json … ```), which Codex
 * and Gemini sometimes add around an otherwise exact object. Nothing looser: prose around the object is a bad reply.
 */
function parseReplyText(raw: string): unknown {
  const trimmed = raw.trim();
  try { return JSON.parse(trimmed); } catch { /* @silent-fallback-ok: try the single fenced form next */ }
  const fence = /^```(?:json)?\s*\n([\s\S]*?)\n```$/.exec(trimmed);
  if (!fence) throw new SyntaxError('not json');
  return JSON.parse(fence[1]);
}

/** Validate one raw reply against the request. Pure; exported for the route's tests and for replayed journals. */
export function validateMeetingFreshReadReply(raw: string, request: MeetingFreshReadRequest): MeetingReplyValidation {
  let parsed: unknown;
  try { parsed = parseReplyText(raw); } catch { return { kind: 'bad-reply', problem: 'not-json' }; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { kind: 'bad-reply', problem: 'not-object' };
  const obj = parsed as Record<string, unknown>;
  if (obj.code !== request.code) return { kind: 'bad-reply', problem: 'wrong-code' };

  const lineInBounds = (r: MeetingReadRange) => r[1] <= request.transcriptLineCount;
  const hasVerdictKeys = 'findings' in obj || 'checked' in obj;

  if ('needLines' in obj) {
    if (hasVerdictKeys) return { kind: 'bad-reply', problem: 'mixed-forms' };
    if (!Array.isArray(obj.needLines) || obj.needLines.length === 0) return { kind: 'bad-reply', problem: 'empty-need-lines' };
    const ranges: MeetingReadRange[] = [];
    for (const v of obj.needLines) {
      const r = asRange(v);
      if (!r) return { kind: 'bad-reply', problem: 'bad-range' };
      if (!lineInBounds(r)) return { kind: 'bad-reply', problem: 'out-of-bounds' };
      ranges.push(r);
    }
    return { kind: 'needs-lines', ranges };
  }

  if (!Array.isArray(obj.findings) || !Array.isArray(obj.checked)) return { kind: 'bad-reply', problem: 'no-verdict' };

  const checked: MeetingReadRange[] = [];
  for (const v of obj.checked) {
    const r = asRange(v);
    if (!r) return { kind: 'bad-reply', problem: 'bad-range' };
    // `checked` is in the request's coordinate system: transcript lines are bounded by the transcript; clause
    // ordinals have no transcript bound (coverage of the required ordinals is what matters for them).
    if (request.kind === 'transcript' && !lineInBounds(r)) return { kind: 'bad-reply', problem: 'out-of-bounds' };
    checked.push(r);
  }
  if (!rangesCover(checked, request.requiredCoverage)) return { kind: 'bad-reply', problem: 'incomplete-coverage' };

  const findings: MeetingFreshReadFinding[] = [];
  const ids = new Set<string>();
  for (const f of obj.findings) {
    if (!f || typeof f !== 'object' || Array.isArray(f)) return { kind: 'bad-reply', problem: 'bad-finding' };
    const g = f as Record<string, unknown>;
    const str = (k: string) => typeof g[k] === 'string';
    if (!str('id') || !str('label') || !str('field') || !str('quote') || !str('text') || !Array.isArray(g.lines)) {
      return { kind: 'bad-reply', problem: 'bad-finding' };
    }
    if (g.clause !== undefined && typeof g.clause !== 'string') return { kind: 'bad-reply', problem: 'bad-finding' };
    const id = (g.id as string).trim();
    if (!id || !(g.label as string).trim() || !(g.field as string).trim() || !(g.text as string).trim()) {
      return { kind: 'bad-reply', problem: 'bad-finding' };
    }
    if (ids.has(id)) return { kind: 'bad-reply', problem: 'duplicate-finding-id' };
    ids.add(id);
    const lines: MeetingReadRange[] = [];
    for (const v of g.lines as unknown[]) {
      const r = asRange(v);
      if (!r) return { kind: 'bad-reply', problem: 'bad-range' };
      if (!lineInBounds(r)) return { kind: 'bad-reply', problem: 'out-of-bounds' };
      lines.push(r);
    }
    const clause = typeof g.clause === 'string' && g.clause.trim() ? g.clause : undefined;
    // Transcript evidence (lines and a quote) is required, except for a source-clause finding that has none:
    // that one keeps its clause and leaves adjudication to the route.
    const evidenceFree = lines.length === 0 && (g.quote as string).trim() === '';
    if (evidenceFree ? !(request.kind === 'sources' && clause) : (lines.length === 0 || !(g.quote as string).trim())) {
      return { kind: 'bad-reply', problem: 'bad-finding' };
    }
    findings.push({
      id, label: g.label as string, field: g.field as string, lines, quote: g.quote as string, text: g.text as string,
      ...(clause ? { clause } : {}),
    });
  }
  return { kind: 'answered', reply: { code: request.code, findings, checked } };
}

// ── Request sanity (programmer errors from the route, not reader outcomes) ────────────────────────────────────────

function assertRequest(r: MeetingFreshReadRequest): void {
  const bad = (why: string) => { throw new TypeError(`MeetingFreshReadRequest: ${why}`); };
  if (typeof r.prompt !== 'string' || !r.prompt) bad('prompt is empty');
  if (typeof r.code !== 'string' || !r.code.trim()) bad('code is empty');
  if (!r.prompt.includes(r.code)) bad('prompt does not carry the per-call code');
  if (!Number.isFinite(r.timeoutMs) || r.timeoutMs <= 0) bad('timeoutMs must be positive');
  if (!isInt(r.transcriptLineCount) || r.transcriptLineCount < 1) bad('transcriptLineCount must be a positive integer');
  if (!Array.isArray(r.requiredCoverage) || r.requiredCoverage.length === 0) bad('requiredCoverage is empty');
  for (const c of r.requiredCoverage) {
    const range = asRange(c);
    if (!range) bad('requiredCoverage holds a malformed range');
    if (r.kind === 'transcript' && range && range[1] > r.transcriptLineCount) bad('requiredCoverage exceeds the transcript');
  }
}

// ── Hardening support (decided before any input reaches a model) ─────────────────────────────────────────────────

export interface MeetingFreshReaderDeps {
  /**
   * Builds the provider (default `buildIntelligenceProvider`). Null = engine not installed. For Codex the reader
   * forces exec-json (`resolveExecJson: () => true`): the plain mode puts the prompt in argv and in its errors.
   */
  buildProvider?: (framework: IntelligenceFramework, opts: { resolveExecJson?: () => boolean }) => IntelligenceProvider | null;
  /** Can this machine's Claude CLI run reviewer-hardened with a JSON schema? */
  claudeHardened?: () => Promise<boolean>;
  /** Can this machine's Gemini CLI run tool-free? */
  geminiHardened?: () => Promise<boolean>;
  /** The concrete Claude reviewer model (default: resolveClaudeReviewerModel()). */
  claudeReviewerModel?: () => { ok: true; model: string } | { ok: false; reason: string };
}

/** Flags the Claude reader needs. Async, cached: the probe must not block the server's event loop. */
const CLAUDE_READER_FLAGS = ['--allowedTools', '--strict-mcp-config', '--json-schema', '--tools'] as const;
let claudeProbe: Promise<boolean> | null = null;
function defaultClaudeHardened(): Promise<boolean> {
  if (!claudeProbe) {
    claudeProbe = new Promise<boolean>((resolve) => {
      const bin = detectClaudePath();
      if (!bin) { resolve(false); return; }
      execFile(bin, ['--help'], { encoding: 'utf-8', timeout: 15_000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
        // @silent-fallback-ok: an inconclusive probe is UNSUPPORTED (fail closed), never an unhardened call.
        resolve(!err && CLAUDE_READER_FLAGS.every((f) => String(stdout).includes(f)));
      });
    });
  }
  return claudeProbe;
}
async function defaultGeminiHardened(): Promise<boolean> {
  const bin = detectGeminiPath();
  return bin ? (await geminiSupportsToolFree(bin)).ok : false;
}

/** Test helper. */
export function __resetMeetingFreshReaderProbes(): void {
  claudeProbe = null;
}

// ── Provider failure classification ──────────────────────────────────────────────────────────────────────────────

function classifyFailure(err: unknown): { reason: 'timeout' | 'exit' | 'error'; retryAfterMs?: number } {
  const e = err as { message?: unknown; killed?: unknown; signal?: unknown; code?: unknown; retryAfterMs?: unknown; name?: unknown; capacityUnavailable?: unknown } | null;
  // Only the provider's own words decide the class, never the stderr it appends after " — " (that is engine output,
  // and a word like "timeout" in it says nothing about how this call ended).
  const full = typeof e?.message === 'string' ? e.message : '';
  const msg = full.split(' — ')[0];
  let retryAfterMs: number | undefined;
  if (typeof e?.retryAfterMs === 'number' && Number.isFinite(e.retryAfterMs) && e.retryAfterMs > 0) retryAfterMs = e.retryAfterMs;
  const hint = /retry after (\d+(?:\.\d+)?)\s*(ms|s)\b/i.exec(full);
  if (retryAfterMs === undefined && hint) retryAfterMs = Math.round(Number(hint[1]) * (hint[2].toLowerCase() === 's' ? 1000 : 1));
  const extra = retryAfterMs !== undefined ? { retryAfterMs } : {};
  // A host spawn-cap refusal ran no model at all: an error, never a timeout of the reader.
  if (e?.capacityUnavailable === true || e?.name === 'LlmCapacityUnavailableError') return { reason: 'error', ...extra };
  // A provider timeout: the spawn helpers' "timed out", or the child killed by the timeout's SIGTERM
  // (Claude reports it as "Command failed (signal SIGTERM, killed)").
  if (/timed? ?out|ETIMEDOUT|signal SIGTERM|\bkilled\b/i.test(msg) || e?.killed === true) return { reason: 'timeout', ...extra };
  if (/exited|exit code|exit status|\bexit \d|Command failed/i.test(msg) || isInt(e?.code)) return { reason: 'exit', ...extra };
  return { reason: 'error', ...extra };
}

// ── The call ─────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Run one fresh read. Never throws for a reader outcome: unavailable hardening, provider failure, a malformed reply
 * and a request for more lines are each a result kind. Throws TypeError only for a malformed request (a route bug).
 */
export async function runMeetingFreshReader(
  request: MeetingFreshReadRequest,
  deps: MeetingFreshReaderDeps = {},
): Promise<MeetingFreshReadResult> {
  assertRequest(request);
  const framework = request.framework;
  const noReader = (why: string): MeetingFreshReadResult => ({ kind: 'no-hardened-reader', framework, why });

  // instar-native has no IntelligenceProvider in this codebase yet, so it has no enforceable no-tools path.
  if (framework === 'instar-native') return noReader('engine-not-present');

  let model: string | undefined;
  const options: IntelligenceOptions = {
    timeoutMs: request.timeoutMs,
    // One model attempt per request: no model swap and no capacity retry inside the provider (spec §3: a call
    // ends once, the route decides any retry from the recorded outcome).
    strictModelPin: true,
    attribution: { component: 'MeetingTranscriptFreshRead', category: 'reflector', injectionExposed: true },
    onModel: (info) => { model = info.model; },
    onServedModel: (info) => { model = info.model; },
  };

  if (framework === CLAUDE_CODE_FRAMEWORK) {
    if (!(await (deps.claudeHardened ?? defaultClaudeHardened)())) return noReader('hardening-unsupported');
    const pin = (deps.claudeReviewerModel ?? (() => resolveClaudeReviewerModel()))();
    if (!pin.ok) return noReader(`reviewer-model-${pin.reason}`);
    options.reviewerHardening = { model: pin.model, noTools: true, jsonSchema: JSON.stringify(MEETING_FRESH_READ_REPLY_SCHEMA) };
    model = pin.model;
  } else if (framework === CODEX_CLI_FRAMEWORK) {
    options.noLocalTools = true;
  } else if (framework === GEMINI_CLI_FRAMEWORK) {
    if (!(await (deps.geminiHardened ?? defaultGeminiHardened)())) return noReader('hardening-unsupported');
    options.noLocalTools = true;
  } else {
    return noReader('unknown-engine');
  }

  let provider: IntelligenceProvider | null;
  try {
    const build = deps.buildProvider ?? ((f, o) => buildIntelligenceProvider({ framework: f, ...o }));
    provider = build(framework, framework === CODEX_CLI_FRAMEWORK ? { resolveExecJson: () => true } : {});
  } catch (err) {
    // e.g. ClaudeForbiddenError on an agent where Claude may not run: no reader here, never a thrown outcome.
    return noReader((err as { name?: unknown })?.name === 'ClaudeForbiddenError' ? 'engine-forbidden' : 'engine-unavailable');
  }
  if (!provider) return noReader('engine-not-installed');

  let raw: string;
  try {
    raw = await provider.evaluate(request.prompt, options);
  } catch (err) {
    // A Gemini that turns out unable to enforce tool-free mode refuses before spawning: that is unavailable
    // hardening, not a provider failure.
    if ((err as { name?: unknown })?.name === 'GeminiToolFreeUnavailableError') return noReader('hardening-unsupported');
    return { kind: 'provider-failed', ...classifyFailure(err) };
  }

  const v = validateMeetingFreshReadReply(raw, request);
  if (v.kind === 'bad-reply') return { kind: 'bad-reply', rawReply: raw, problem: v.problem, ...(model ? { model } : {}) };
  const servedModel = model ?? framework;
  if (v.kind === 'needs-lines') return { kind: 'needs-lines', ranges: v.ranges, rawReply: raw, model: servedModel };
  return { kind: 'answered', reply: v.reply, rawReply: raw, model: servedModel };
}
