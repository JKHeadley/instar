/**
 * CMT-2880 — the closed shape of the stop-check provenance context.
 *
 * The stop-check shadow row now carries the stop-gate event id as a private,
 * machine-local join key (JudgmentProvenanceLog writes it at
 * `contextFull._contentFull.stopGateEventId`). The writer copies the context
 * through a bounded inert walker. This guard bounds that walker's
 * `Reflect.ownKeys` allocations (one per nested object; the guard itself
 * makes the same allocation on each object it checks, and the producer's
 * context is a fixed, narrow shape) by admitting
 * only the context the stop-check producer itself builds
 * (JevFirstDecision's row literal), checked by known keys and own data
 * descriptors only — never a getter, never a hook, never a Proxy trap.
 *
 * Signal only: a context that fails is recorded with the fixed fallback
 * context and no link (counted by the writer). The stop decision, the Jev
 * answer and every metric are untouched.
 */

import { types as utilTypes } from 'node:util';
import { isAllowRule, isContinueRule, isEscalateRule } from './UnjustifiedStopGate.js';

const MAX_SHORT_STRING = 256;
const FAILURE_KIND_RE = /^[A-Za-z]{1,32}$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
const INCUMBENT_DECISIONS: ReadonlySet<string> = new Set(['continue', 'allow', 'escalate']);
const ORDER_NAMES: ReadonlySet<string> = new Set(['forward', 'reversed']);
/** The state cap enforced upstream (JevFirstDecision validPoint maxStateBytes <= 32_000). */
const MAX_STATE_CHARS = 32_000 + 64;

/** Keys the stop-check row literal always writes (JevFirstDecision.decide). */
const REQUIRED_KEYS: readonly string[] = [
  'stateSha256', 'stateBytes', 'stage', 'band', 'promptVersion', 'gradingGap',
  'jevModel', 'jevServedModel', 'jevProbability', 'jevMs', 'jevTokensIn', 'fallbackModel',
  'fallbackSelection', 'benchmarkTaskId', 'handoffReason', 'jevFailureKind', 'jevHttpStatus',
  'jevElapsedMs', 'auditDisagree', '_contentFull',
];
/** Keys the literal writes conditionally (choice point, both orders, incumbent detail, link). */
const OPTIONAL_KEYS: readonly string[] = ['jevChoice', 'jevYesChoices', 'jevOrders', 'fallbackDetail', 'sessionName'];

/** Own data value of a known key, or a sentinel when absent or an accessor. */
const ABSENT = Symbol('absent');
const ACCESSOR = Symbol('accessor');
function ownData(o: object, key: string): unknown {
  const d = Object.getOwnPropertyDescriptor(o, key);
  if (!d) return ABSENT;
  if (!('value' in d)) return ACCESSOR;
  return d.value;
}

/** A plain, non-Proxy object (prototype Object.prototype or null), not an array. */
function isPlainObject(v: unknown): v is object {
  if (v === null || typeof v !== 'object') return false;
  if (utilTypes.isProxy(v)) return false;
  if (Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

/** A plain, non-Proxy array of at most `max` own data entries and no holes. */
function plainArrayItems(v: unknown, max: number): unknown[] | null {
  if (v === null || typeof v !== 'object' || utilTypes.isProxy(v) || !Array.isArray(v)) return null;
  if (Object.getPrototypeOf(v) !== Array.prototype) return null;
  const len = ownData(v, 'length');
  if (typeof len !== 'number' || !Number.isSafeInteger(len) || len < 0 || len > max) return null;
  // No extra own keys beyond the indices and length.
  if (Reflect.ownKeys(v).length !== len + 1) return null;
  const items: unknown[] = [];
  for (let i = 0; i < len; i++) {
    const item = ownData(v, String(i));
    if (item === ABSENT || item === ACCESSOR) return null;
    items.push(item);
  }
  return items;
}

/** Own string keys of a plain object, refusing symbols, non-enumerables and accessors. */
function exactKeys(o: object, allowed: readonly string[], required: readonly string[]): boolean {
  const keys = Reflect.ownKeys(o);
  if (keys.length > allowed.length) return false;
  for (const k of keys) {
    if (typeof k !== 'string' || !allowed.includes(k)) return false;
    const d = Object.getOwnPropertyDescriptor(o, k);
    if (!d || !d.enumerable || !('value' in d)) return false;
  }
  return required.every((k) => keys.includes(k));
}

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isUnit = (v: unknown): boolean => isFiniteNumber(v) && v >= 0 && v <= 1;
const isNullOr = (v: unknown, test: (x: unknown) => boolean): boolean => v === null || test(v);
const isShortString = (v: unknown): boolean => typeof v === 'string' && v.length <= MAX_SHORT_STRING;
const isCount = (v: unknown): boolean => isFiniteNumber(v) && v >= 0;

/**
 * A Jev choice answer as `readChoiceAnswer` produces it: null (no answer),
 * `{label: null, probabilities: {}}` (malformed), `{label: null, probabilities: <all labels>}`
 * (impossible sum or un-asked choice) or `{label: <label>, probabilities: <all labels>}`.
 */
export function isStopChoice(v: unknown, labels: readonly string[]): boolean {
  if (v === null) return true;
  if (!isPlainObject(v) || !exactKeys(v, ['label', 'probabilities'], ['label', 'probabilities'])) return false;
  const label = ownData(v, 'label');
  const probabilities = ownData(v, 'probabilities');
  if (label !== null && (typeof label !== 'string' || !labels.includes(label))) return false;
  if (!isPlainObject(probabilities)) return false;
  const count = Reflect.ownKeys(probabilities).length;
  if (count === 0) return label === null;
  if (count !== labels.length || !exactKeys(probabilities, labels, labels)) return false;
  return labels.every((l) => isUnit(ownData(probabilities, l)));
}

function isBand(v: unknown): boolean {
  if (!isPlainObject(v) || !exactKeys(v, ['noMax', 'yesMin'], ['noMax', 'yesMin'])) return false;
  const noMax = ownData(v, 'noMax');
  const yesMin = ownData(v, 'yesMin');
  return isUnit(noMax) && isUnit(yesMin) && (noMax as number) <= (yesMin as number);
}

/** stopCheckFallbackAnswer's two closed detail shapes (JevFirstStopCheck). */
function isFallbackDetail(v: unknown): boolean {
  if (!isPlainObject(v)) return false;
  const incumbent = ownData(v, 'incumbent');
  if (incumbent === 'failed') {
    if (!exactKeys(v, ['incumbent', 'failure'], ['incumbent', 'failure'])) return false;
    const failure = ownData(v, 'failure');
    return typeof failure === 'string' && FAILURE_KIND_RE.test(failure);
  }
  if (!exactKeys(v, ['incumbent', 'rule'], ['incumbent', 'rule'])) return false;
  if (typeof incumbent !== 'string' || !INCUMBENT_DECISIONS.has(incumbent)) return false;
  const rule = ownData(v, 'rule');
  return typeof rule === 'string' && (isContinueRule(rule) || isAllowRule(rule) || isEscalateRule(rule));
}

function isOrderRecord(v: unknown, labels: readonly string[]): boolean {
  const keys = ['order', 'probability', 'choice', 'tokensIn'];
  if (!isPlainObject(v) || !exactKeys(v, keys, keys)) return false;
  const order = ownData(v, 'order');
  return typeof order === 'string' && ORDER_NAMES.has(order)
    && isNullOr(ownData(v, 'probability'), isUnit)
    && isNullOr(ownData(v, 'tokensIn'), isCount)
    && isStopChoice(ownData(v, 'choice'), labels);
}

/** True when `context` is exactly the stop-check producer's provenance context. */
export function isStopCheckProvenanceContext(
  context: unknown,
  labels: readonly string[],
  opts: { nonFiniteProbability?: boolean } = {},
): boolean {
  if (!isPlainObject(context)) return false;
  if (!exactKeys(context, [...REQUIRED_KEYS, ...OPTIONAL_KEYS], REQUIRED_KEYS)) return false;
  const get = (k: string): unknown => ownData(context, k);
  const has = (k: string): boolean => get(k) !== ABSENT;

  const sha = get('stateSha256');
  if (typeof sha !== 'string' || !SHA256_HEX_RE.test(sha)) return false;
  if (!isCount(get('stateBytes'))) return false;
  for (const k of ['stage', 'promptVersion', 'gradingGap', 'jevModel', 'fallbackSelection', 'handoffReason']) {
    if (!isShortString(get(k))) return false;
  }
  for (const k of ['jevServedModel', 'fallbackModel', 'benchmarkTaskId', 'jevFailureKind']) {
    if (!isNullOr(get(k), isShortString)) return false;
  }
  if (!isBand(get('band'))) return false;
  const probability = get('jevProbability');
  const nonFinite = typeof probability === 'number' && !Number.isFinite(probability);
  if (!(nonFinite && opts.nonFiniteProbability) && !isNullOr(probability, isUnit)) return false;
  for (const k of ['jevMs', 'jevTokensIn', 'jevHttpStatus', 'jevElapsedMs']) {
    if (!isNullOr(get(k), isCount)) return false;
  }
  const audit = get('auditDisagree');
  if (audit !== null && typeof audit !== 'boolean') return false;

  if (has('jevChoice') && !isStopChoice(get('jevChoice'), labels)) return false;
  if (has('jevYesChoices')) {
    const yes = plainArrayItems(get('jevYesChoices'), labels.length);
    if (!yes || !yes.every((l) => typeof l === 'string' && labels.includes(l))) return false;
  }
  if (has('jevOrders')) {
    const orders = get('jevOrders');
    if (orders !== null) {
      const items = plainArrayItems(orders, 2);
      if (!items || !items.every((o) => isOrderRecord(o, labels))) return false;
    }
  }
  if (has('fallbackDetail') && !isFallbackDetail(get('fallbackDetail'))) return false;
  if (has('sessionName') && !isNullOr(get('sessionName'), isShortString)) return false;

  const content = get('_contentFull');
  if (!isPlainObject(content) || !exactKeys(content, ['question', 'state'], ['question', 'state'])) return false;
  const question = ownData(content, 'question');
  const state = ownData(content, 'state');
  return typeof question === 'string' && question.length <= 2_000
    && typeof state === 'string' && state.length <= MAX_STATE_CHARS;
}

/**
 * Prepare the stop-check provenance context for the writer: a shallow copy
 * with only `jevProbability` normalised to null when non-finite (a NaN from
 * readChoiceAnswer F1/F2 or a mixed both-orders path), then the closed-shape
 * check. Returns the copy, or null when the shape does not match.
 */
export function prepareStopCheckProvenanceContext(
  context: Record<string, unknown>,
  labels: readonly string[],
): Record<string, unknown> | null {
  // Validate the ORIGINAL first (no spread: a spread would run a getter before
  // the check could refuse it), tolerating only a non-finite jevProbability.
  if (!isStopCheckProvenanceContext(context, labels, { nonFiniteProbability: true })) return null;
  // Every key is now known to be an own enumerable data property, so this copy
  // reads values without invoking anything.
  const copy: Record<string, unknown> = {};
  for (const k of Reflect.ownKeys(context) as string[]) copy[k] = ownData(context, k);
  const probability = copy.jevProbability;
  if (typeof probability === 'number' && !Number.isFinite(probability)) copy.jevProbability = null;
  return copy;
}
