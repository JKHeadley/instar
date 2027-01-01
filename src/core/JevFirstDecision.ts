/**
 * One shared, reversible Jev-first route for bounded yes/no decision points.
 * The caller's incumbent remains the authority whenever Jev cannot settle the
 * complete question. No caller may use this route without an auditable context.
 */
import { createHash } from 'node:crypto';
import { scrubForStore } from './durableSecretScrub.js';
import type { DecisionRowInput } from './JudgmentProvenanceLog.js';

export type JevStage = 'off' | 'shadow' | 'live';
export interface JevBand { noMax: number; yesMin: number }
export interface JevPoint {
  id: string;
  promptId: string;
  question: string;
  stage: JevStage;
  band: JevBand;
  model: string;
  timeoutMs: number;
  maxStateBytes: number;
  auditRate: number;
  /** A positive may need structured details from the incumbent; only settle the safe direction. */
  settleOnly?: 'yes' | 'no';
  /** Exact task-matched benchmark id, if one exists for this prompt. */
  benchmarkTaskId?: string;
  /** Describes why this incumbent was selected; recorded for every call. */
  fallbackSelection: 'benchmark' | 'incumbent-no-benchmark';
  /** Why rows from this point cannot yet be graded against an outcome. */
  gradingGap?: string;
  /**
   * Ask a choice question instead of a yes/no one. The point's probability is
   * the summed probability of `yesChoices`; the full distribution is recorded.
   */
  choice?: JevChoiceQuestion;
  /** A second yes/no question in the same call: yes only when both reach their bar, every other answer is a no. */
  and?: { ids: [string, string]; question: string; yesMin: number };
}
export interface JevChoiceQuestion {
  /** Label → plain criterion, sent to Jev verbatim. */
  criteria: Record<string, string>;
  /** Labels whose summed probability is the point's "yes" probability. */
  yesChoices: string[];
  /**
   * Ask twice, with the criteria forward and reversed, and settle only when
   * both orders settle on the same side. Both answers are recorded. Option
   * order alone flipped 9.3% of stop-check labels on replay (2026-12-03).
   */
  bothOrders?: boolean;
  /** Single-order watchdog replay. Only the input score limits a positive choice. */
  watchdog?: { blocked: string; input: string; inputMax: number };
}
/** One order's answer on a both-orders point (null when that call failed). */
export interface JevOrderRecord { order: 'forward' | 'reversed'; probability: number | null; choice: JevChoiceAnswer | null; tokensIn: number | null }

/** The same choice question with its criteria listed in reverse order. */
export function reversedChoice(c: JevChoiceQuestion): JevChoiceQuestion {
  const criteria: Record<string, string> = {};
  for (const label of Object.keys(c.criteria).reverse()) criteria[label] = c.criteria[label];
  return { ...c, criteria };
}

/**
 * Fold one or more order answers into the row's single Jev answer. One answer
 * passes through unchanged. For two, the recorded probability is the lower
 * one (the yes-probability both orders reach), time is the slower call,
 * tokens add up, and the label is the forward order's.
 */
function combineOrders(answers: JevAnswer[]): JevAnswer {
  if (answers.length === 1) return answers[0];
  const mismatch = answers.find((a) => a.model !== answers[0].model);
  const tokens = answers.every((a) => typeof a.tokensIn === 'number') ? answers.reduce((s, a) => s + (a.tokensIn as number), 0) : undefined;
  const probs = answers.map((a) => a.probability);
  return {
    model: mismatch ? mismatch.model : answers[0].model,
    probability: probs.some((p) => !Number.isFinite(p)) ? NaN : Math.min(...probs),
    ms: Math.max(...answers.map((a) => a.ms)),
    ...(tokens !== undefined ? { tokensIn: tokens } : {}),
    ...(answers[0].choice ? { choice: answers[0].choice } : {}),
  };
}

function orderRecords(asked: PromiseSettledResult<JevAnswer>[]): JevOrderRecord[] {
  return asked.map((a, i) => {
    const v = a.status === 'fulfilled' && a.value && typeof a.value === 'object' ? a.value : null;
    return {
      order: i === 0 ? 'forward' : 'reversed',
      probability: v && Number.isFinite(v.probability) ? v.probability : null,
      choice: v?.choice ?? null,
      tokensIn: typeof v?.tokensIn === 'number' ? v.tokensIn : null,
    };
  });
}
export interface JevChoiceAnswer { label: string | null; probabilities: Record<string, number> }
export interface JevAnswer { model: string; probability: number; ms: number; tokensIn?: number; choice?: JevChoiceAnswer; second?: number }
/** `detail` is a small structured label kept in the row for later grading (never free text). */
export interface FallbackAnswer { answer: boolean; model: string; ms?: number; tokensIn?: number; tokensOut?: number; detail?: Record<string, string | number | boolean | null> }
export interface JevDecisionResult {
  answer: boolean;
  source: 'jev' | 'incumbent';
  reason: 'confident' | 'requires-detail' | 'audit' | 'shadow' | 'off' | 'no-key' | 'oversize' | 'scrub-error' | 'jev-error' | 'wrong-model' | 'invalid-answer' | 'uncertain' | 'record-error';
  probability?: number;
  fallback?: FallbackAnswer;
  recordId?: string;
}
/** Fixed, content-free classes for a failed Jev call (never the error text). */
export type JevFailureKind = 'timeout' | 'http' | 'invalid-body' | 'transport';

/** Classify a thrown askJev error into a fixed code; the message text is never kept. */
export function classifyJevFailure(err: unknown): { kind: JevFailureKind; httpStatus: number | null } {
  const e = err as { name?: unknown; message?: unknown } | null;
  const name = e && typeof e === 'object' && typeof e.name === 'string' ? e.name : '';
  const message = e && typeof e === 'object' && typeof e.message === 'string' ? e.message : '';
  if (name === 'AbortError' || name === 'TimeoutError') return { kind: 'timeout', httpStatus: null };
  const http = /^Jev HTTP (\d+)$/.exec(message);
  if (http) return { kind: 'http', httpStatus: Number(http[1]) };
  if (err instanceof SyntaxError) return { kind: 'invalid-body', httpStatus: null };
  return { kind: 'transport', httpStatus: null };
}

export interface JevFirstDeps {
  readKey: () => string | null;
  askJev: (input: { key: string; state: string; question: string; model: string; timeoutMs: number; choice?: JevChoiceQuestion; and?: JevPoint['and'] }) => Promise<JevAnswer>;
  recordDecision: (row: DecisionRowInput) => string | null | Promise<string | null>;
  random?: () => number;
  now?: () => number;
  onJevCall?: (pointId: string, answer: JevAnswer | null) => void;
  onOutcome?: (pointId: string, reason: JevDecisionResult['reason'], source: JevDecisionResult['source'], auditDisagree: boolean | null) => void;
  /**
   * Optional producer-side provenance context check (CMT-2880; only the stop
   * check sets it). Returns the context to record, or null when it does not
   * match the producer's closed shape; the row is then written with the fixed
   * fallback context. Never changes the decision, the answer or any metric.
   */
  prepareProvenanceContext?: (context: Record<string, unknown>) => Record<string, unknown> | null;
}

function validPoint(p: JevPoint): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(p.id)
    && /^[A-Za-z0-9_-]{1,64}$/.test(p.promptId)
    && p.question.trim().length > 0 && p.question.length <= 2_000
    && Number.isFinite(p.band.noMax) && Number.isFinite(p.band.yesMin)
    && p.band.noMax >= 0 && p.band.noMax < p.band.yesMin && p.band.yesMin <= 1
    && p.timeoutMs >= 100 && p.timeoutMs <= 10_000
    && p.maxStateBytes > 0 && p.maxStateBytes <= 32_000
    && (p.settleOnly === undefined || p.settleOnly === 'yes' || p.settleOnly === 'no')
    && p.auditRate >= 0 && p.auditRate <= 1
    && (p.and === undefined || (p.choice === undefined && p.and.question.trim().length > 0 && p.and.question.length <= 2_000
      && p.and.yesMin > 0 && p.and.yesMin <= 1))
    && (!p.choice?.watchdog || p.settleOnly === 'yes')
    && (p.choice === undefined || validChoice(p.choice));
}

function validChoice(c: JevChoiceQuestion): boolean {
  const labels = Object.keys(c.criteria ?? {});
  return labels.length >= 2 && labels.length <= 8
    && labels.every((l) => /^[a-z][a-z0-9_]{0,31}$/.test(l) && typeof c.criteria[l] === 'string'
      && c.criteria[l].trim().length > 0 && c.criteria[l].length <= 600)
    && Array.isArray(c.yesChoices) && c.yesChoices.length >= 1 && c.yesChoices.length < labels.length
    && new Set(c.yesChoices).size === c.yesChoices.length
    && c.yesChoices.every((l) => labels.includes(l))
    && (!c.watchdog || (!c.bothOrders && c.watchdog.blocked.trim().length > 0
      && c.watchdog.input.trim().length > 0 && c.watchdog.inputMax >= 0 && c.watchdog.inputMax <= 1))
    && (c.bothOrders === undefined || typeof c.bothOrders === 'boolean');
}

/** Pure threshold decision. Missing/invalid probabilities are uncertain. */
export function settleJevProbability(probability: unknown, band: JevBand): boolean | null {
  if (typeof probability !== 'number' || !Number.isFinite(probability) || probability < 0 || probability > 1) return null;
  if (probability <= band.noMax) return false;
  if (probability >= band.yesMin) return true;
  return null;
}

export class JevFirstDecision {
  constructor(private readonly deps: JevFirstDeps) {}

  async decide(input: {
    point: JevPoint;
    state: string;
    fallback: () => Promise<FallbackAnswer>;
    /**
     * Optional join identity read when the row is written (after the
     * incumbent has run): the producer's router-minted correlation id and the
     * session it judged (CMT-1677 — inherit the seam identity, never mint a
     * parallel one). Absent → the row is byte-identical to before.
     */
    link?: () => { producerCorrelationId: string | null; sessionName: string | null; stopGateEventId?: unknown };
  }): Promise<JevDecisionResult> {
    const { point, state, fallback } = input;
    if (!validPoint(point)) throw new Error(`invalid Jev decision point: ${point.id}`);
    const now = this.deps.now ?? Date.now;
    const stateHash = createHash('sha256').update(state).digest('hex');
    const bytes = Buffer.byteLength(state, 'utf8');
    const scrub = bytes <= point.maxStateBytes ? scrubForStore(state, { maxBytes: point.maxStateBytes }) : null;
    let reason: JevDecisionResult['reason'] = 'off';
    let jev: JevAnswer | undefined;
    let selected: boolean | null = null;
    let key: string | null = null;
    let jevElapsedMs: number | null = null;
    let failure: ReturnType<typeof classifyJevFailure> | null = null;
    let jevOrders: JevOrderRecord[] | null = null;
    if (point.stage !== 'off') {
      if (bytes > point.maxStateBytes) reason = 'oversize';
      else if (!scrub || scrub.error || scrub.truncated) reason = 'scrub-error';
      else {
        try { key = this.deps.readKey(); } catch {
          // @silent-fallback-ok — no key is an allowed one-provider state;
          // reason=no-key is recorded and the incumbent handles the decision.
          key = null;
        }
        if (!key) reason = 'no-key';
        else {
          // A both-orders choice point asks the same question twice, once with
          // the criteria in each order, concurrently; one order alone may not settle.
          const variants: Array<JevChoiceQuestion | undefined> = point.choice?.bothOrders
            ? [point.choice, reversedChoice(point.choice)] : [point.choice];
          const askStart = now();
          const asked = await Promise.allSettled(variants.map((c) => this.deps.askJev({
            key: key as string, state: scrub.text, question: point.question, model: point.model, timeoutMs: point.timeoutMs, ...(c ? { choice: c } : {}), ...(point.and ? { and: point.and } : {}),
          })));
          jevElapsedMs = Math.max(0, now() - askStart);
          for (const a of asked) {
            try { this.deps.onJevCall?.(point.id, a.status === 'fulfilled' ? a.value : null); } catch {
              /* @silent-fallback-ok — a metrics write cannot change the decision */
            }
          }
          const rejected = asked.find((a): a is PromiseRejectedResult => a.status === 'rejected');
          if (rejected) {
            failure = classifyJevFailure(rejected.reason);
            reason = 'jev-error';
            if (variants.length > 1) jevOrders = orderRecords(asked);
          } else {
            try {
              if (variants.length > 1) jevOrders = orderRecords(asked);
              const answers = asked.map((a) => (a as PromiseFulfilledResult<JevAnswer>).value);
              jev = combineOrders(answers);
              if (answers.some((a) => a.model !== point.model)) reason = 'wrong-model';
              else {
                const settles = answers.map((a) => {
                  const first = settleJevProbability(a.probability, point.band);
                  const guard = point.choice?.watchdog;
                  if (guard) {
                    if (typeof a.second !== 'number' || !Number.isFinite(a.second) || a.second < 0 || a.second > 1) return null;
                    return first === true && a.second <= guard.inputMax
                      && point.choice?.yesChoices.includes(a.choice?.label ?? '') ? true : null;
                  }
                  return point.and && Number.isFinite(a.probability) ? first === true && (a.second ?? 0) >= point.and.yesMin : first;
                });
                // Settle only when every order settles, and on the same side.
                selected = settles.every((s) => s !== null && s === settles[0]) ? settles[0] : null;
                reason = selected !== null ? 'confident'
                  : answers.every((a) => Number.isFinite(a.probability) && a.probability >= 0 && a.probability <= 1) ? 'uncertain' : 'invalid-answer';
                if (selected !== null && point.settleOnly && (selected ? 'yes' : 'no') !== point.settleOnly) {
                  selected = null;
                  reason = 'requires-detail';
                }
              }
            } catch {
              // askJev returned, but its answer object could not be read.
              jev = undefined;
              selected = null;
              failure = { kind: 'invalid-body', httpStatus: null };
              reason = 'jev-error';
              try { this.deps.onJevCall?.(point.id, null); } catch {
                /* @silent-fallback-ok — the Jev failure already routes to the incumbent */
              }
            }
          }
        }
      }
    }
    if (point.stage === 'shadow' && selected !== null) reason = 'shadow';
    const audit = point.stage === 'live' && selected !== null && reason === 'confident'
      && (this.deps.random ?? Math.random)() < point.auditRate;
    if (audit) reason = 'audit';
    let incumbent: FallbackAnswer | undefined;
    if (point.stage !== 'live' || selected === null || audit) incumbent = await fallback();
    const answer = incumbent?.answer ?? selected;
    if (answer === null) throw new Error('Jev decision has neither Jev nor incumbent answer');
    const source: JevDecisionResult['source'] = incumbent ? 'incumbent' : 'jev';
    const auditDisagree = incumbent && selected !== null ? incumbent.answer !== selected : null;
    let linkFields: { producerCorrelationId: string | null; sessionName: string | null; stopGateEventId?: unknown } | null = null;
    if (input.link) {
      try {
        const l = input.link();
        linkFields = {
          producerCorrelationId: typeof l?.producerCorrelationId === 'string' && l.producerCorrelationId ? l.producerCorrelationId.slice(0, 128) : null,
          sessionName: typeof l?.sessionName === 'string' && l.sessionName ? l.sessionName.slice(0, 128) : null,
          // Forwarded RAW: the writer validates the original value, never a truncated or coerced one.
          ...(l && 'stopGateEventId' in l ? { stopGateEventId: l.stopGateEventId } : {}),
        };
      } catch {
        // @silent-fallback-ok — a missing join key is recorded as null (unjoinable), never invented.
        linkFields = { producerCorrelationId: null, sessionName: null };
      }
    }
    const row: DecisionRowInput = {
      component: 'JevFirstDecision', decisionPoint: point.id, promptId: point.promptId,
      context: {
        stateSha256: stateHash, stateBytes: bytes, stage: point.stage, band: point.band,
        promptVersion: point.promptId, gradingGap: point.gradingGap ?? 'no-linked-outcome-for-commitment-prefilter',
        jevModel: point.model, jevServedModel: point.choice ? (jev ? servedModelLabel(jev.model, point.model) : null) : jev?.model ?? null, jevProbability: jev?.probability ?? null, jevMs: jev?.ms ?? null,
        jevTokensIn: jev?.tokensIn ?? null, fallbackModel: incumbent?.model ?? null,
        fallbackSelection: point.fallbackSelection, benchmarkTaskId: point.benchmarkTaskId ?? null,
        ...(point.choice ? { jevChoice: jev?.choice ?? null, jevYesChoices: point.choice.yesChoices } : {}),
        ...(point.choice?.bothOrders ? { jevOrders } : {}),
        ...(point.and || point.choice?.watchdog ? { jevSecond: jev?.second ?? null } : {}),
        ...(incumbent?.detail ? { fallbackDetail: incumbent.detail } : {}),
        handoffReason: reason, jevFailureKind: failure?.kind ?? null,
        jevHttpStatus: failure?.httpStatus ?? null, jevElapsedMs, auditDisagree,
        ...(linkFields ? { sessionName: linkFields.sessionName } : {}),
        _contentFull: {
          question: point.choice?.watchdog
            ? [point.question, point.choice.watchdog.blocked, point.choice.watchdog.input].join('\n')
            : point.and ? `${point.question}\n${point.and.question}` : point.question,
          state: scrub && !scrub.error && !scrub.truncated ? scrub.text : '[withheld: context unavailable]',
        },
      },
      optionsPresented: ['yes', 'no'], decision: answer ? 'yes' : 'no', reason,
      floor: point.choice?.watchdog ? `yes>=${point.band.yesMin}&input<=${point.choice.watchdog.inputMax}`
        : point.and ? `yes>=${point.band.yesMin}&second>=${point.and.yesMin}` : `no<=${point.band.noMax};yes>=${point.band.yesMin}`,
      fallbackRung: source, arbiter: true, model: incumbent?.model ?? jev?.model,
      tokensIn: incumbent?.tokensIn ?? jev?.tokensIn,
      tokensOut: incumbent?.tokensOut, latencyMs: incumbent?.ms ?? jev?.ms,
      // Top-level so the served row stays joinable (the context scrub masks ids).
      ...(linkFields?.producerCorrelationId ? { producerCorrelationId: linkFields.producerCorrelationId } : {}),
      // Typed producer input only; the writer keeps it machine-local (never top-level on the row).
      ...(linkFields && linkFields.stopGateEventId !== undefined ? { stopGateEventId: linkFields.stopGateEventId } : {}),
    };
    if (this.deps.prepareProvenanceContext) {
      let prepared: Record<string, unknown> | null = null;
      try { prepared = this.deps.prepareProvenanceContext(row.context); } catch {
        // @silent-fallback-ok — a failed check records the fixed fallback context (counted by the writer).
        prepared = null;
      }
      if (prepared) row.context = prepared;
      else row.contextShapeRejected = true;
    }
    let recordId: string | null = null;
    try { recordId = await this.deps.recordDecision(row); } catch {
      /* @silent-fallback-ok — record-error routes a Jev settlement to the incumbent below */
    }
    if (!recordId && source === 'jev') {
      const recovered = await fallback();
      reason = 'record-error';
      try { this.deps.onOutcome?.(point.id, reason, 'incumbent', null); } catch {
        /* @silent-fallback-ok — a metrics write cannot change the incumbent result */
      }
      return { answer: recovered.answer, source: 'incumbent', reason, probability: jev?.probability, fallback: recovered };
    }
    try { this.deps.onOutcome?.(point.id, reason, source, auditDisagree); } catch {
      /* @silent-fallback-ok — a metrics write cannot change the settled result */
    }
    return { answer, source, reason, ...(jev ? { probability: jev.probability } : {}), ...(incumbent ? { fallback: incumbent } : {}), ...(recordId ? { recordId } : {}) };
  }
}

/** Strict TypeSafe System One transport; inject `fetchImpl` in tests. */
export function createJevAsk(fetchImpl: typeof fetch = fetch): JevFirstDeps['askJev'] {
  return async ({ key, state, question, model, timeoutMs, choice, and }) => {
    const t0 = Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const response = await fetchImpl('https://api.typesafe.ai/v1/systemone', {
        method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ state, model, questions: choice?.watchdog ? {
          v: { type: 'choice', instructions: question, criteria: choice.criteria },
          blocked: { type: 'noul', instructions: choice.watchdog.blocked },
          input: { type: 'noul', instructions: choice.watchdog.input },
        } : and ? { [and.ids[0]]: { type: 'noul', instructions: question }, [and.ids[1]]: { type: 'noul', instructions: and.question } } : { decision: choice
          ? { type: 'choice', instructions: question, criteria: choice.criteria }
          : { type: 'noul', instructions: question } } }),
        signal: ctrl.signal,
        // A choice point carries a conversation; never let a redirect resend it elsewhere.
        ...(choice ? { redirect: 'error' as const } : {}),
      });
      if (!response.ok) throw new Error(`Jev HTTP ${response.status}`);
      const body = await response.json() as { model?: unknown; answers?: Record<string, { noul?: unknown; choice?: unknown; probabilities?: unknown } | undefined>; usage?: { input_tokens?: unknown } };
      const first = body.answers?.[and?.ids[0] ?? 'decision']?.noul;
      const second = and && body.answers?.[and.ids[1]]?.noul;
      const bothValid = [first, second].every((n) => typeof n === 'number' && n >= 0 && n <= 1);
      const input = choice?.watchdog ? body.answers?.input?.noul : undefined;
      const parsedChoice = choice ? readChoiceAnswer(body.answers?.[choice.watchdog ? 'v' : 'decision'], choice) : null;
      return {
        model: typeof body.model === 'string' ? body.model : '',
        probability: choice
          ? parsedChoice?.probability ?? NaN
          // Half an answer to two questions is no answer: the caller's backup decides.
          : typeof first === 'number' && (!and || bothValid) ? first : NaN,
        ms: Date.now() - t0,
        ...(typeof body.usage?.input_tokens === 'number' ? { tokensIn: body.usage.input_tokens } : {}),
        ...(parsedChoice ? { choice: parsedChoice.answer } : {}),
        ...(choice?.watchdog && typeof input === 'number' && input >= 0 && input <= 1 ? { second: input } : {}),
        ...(and && bothValid ? { second: second as number } : {}),
      };
    } finally { clearTimeout(timer); }
  };
}

/**
 * Read a choice answer. The "yes" probability is the sum over `yesChoices`
 * (unique labels), clamped to [0, 1]. A distribution with a missing or extra
 * label, a non-finite or out-of-range value, values whose two-decimal rounding
 * intervals cannot sum to 1, or an unasked chosen label is invalid (NaN → the
 * incumbent decides).
 */
export function readChoiceAnswer(raw: unknown, choice: JevChoiceQuestion): { probability: number; answer: JevChoiceAnswer } | null {
  const r = raw as { choice?: unknown; probabilities?: unknown } | null | undefined;
  const probs = r && typeof r === 'object' ? r.probabilities : null;
  if (!probs || typeof probs !== 'object') return null;
  const labels = Object.keys(choice.criteria);
  const out: Record<string, number> = {};
  let total = 0;
  // Exactly the asked labels: an extra or missing key is a malformed answer.
  if (Object.keys(probs).length !== labels.length) return { probability: NaN, answer: { label: null, probabilities: {} } };
  for (const label of labels) {
    const v = (probs as Record<string, unknown>)[label];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1) return { probability: NaN, answer: { label: null, probabilities: {} } };
    out[label] = v;
    total += v;
  }
  // The vendor rounds each label to two decimals: the distribution is possible only
  // if 1 lies between the sums of each value's rounding interval.
  const lo = labels.reduce((sum, l) => sum + Math.max(0, out[l] - 0.005), 0);
  const hi = labels.reduce((sum, l) => sum + Math.min(1, out[l] + 0.005), 0);
  if (lo > 1 + 1e-9 || hi < 1 - 1e-9) return { probability: NaN, answer: { label: null, probabilities: out } };
  // The chosen label must be one that was asked.
  if (typeof r?.choice !== 'string' || !labels.includes(r.choice)) return { probability: NaN, answer: { label: null, probabilities: out } };
  // Rounded so a float sum such as 0.989999… settles the same as the 0.99 it stands for.
  const yes = Math.min(1, Math.max(0, Math.round(choice.yesChoices.reduce((sum, l) => sum + out[l], 0) * 1e6) / 1e6));
  return { probability: yes, answer: { label: r.choice, probabilities: out } };
}

/** The vendor's model string is untrusted: record only the pinned id or a fixed mismatch label. */
export function servedModelLabel(served: unknown, pinned: string): string {
  return served === pinned ? pinned : 'mismatch';
}
