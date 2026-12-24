/**
 * FeatureEvidenceLog — the rich-context record a switched-off feature keeps of
 * what it actually did, so it can be judged on its own behaviour.
 *
 * Spec: docs/specs/feature-maturation-ladder.md §4. One JSONL file per agent
 * home, rotated by segment. `record` never throws and never blocks the feature
 * that calls it: a lost evidence row costs a sample, never a behaviour.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { scrubForStore } from '../core/durableSecretScrub.js';
import { maybeRotateJsonlSegment } from '../utils/jsonl-rotation.js';

export const FEATURE_EVIDENCE_FILE = 'logs/feature-evidence.jsonl';
const MAX_ACTIVE_BYTES = 10 * 1024 * 1024;
/** A segment fills in about 3 days, and ladder windows reach back 30: 8 segments fell short on 2026-12-23. */
const KEEP_SEGMENTS = 16;
const MAX_TEXT = 240;
const MAX_CONTEXT_KEYS = 16;
const CONTEXT_KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

export type FeatureEvidenceKind = 'fired' | 'held' | 'error' | 'outcome';
export type FeatureEvidenceOutcome = 'right' | 'wrong' | 'unknown';
export type FeatureEvidenceContext = Record<string, string | number | boolean | null>;

/**
 * Grader names only in-process code may write: an operator's decision, recorded by
 * the code path that checked it (the PIN-gated class review outcome route, the
 * skill-learning confirm). The open evidence route refuses them, so a caller holding
 * the agent's token cannot write a grade in the operator's name.
 */
export function isReservedGrader(gradedBy: unknown): boolean {
  if (typeof gradedBy !== 'string') return false;
  const g = gradedBy.trim().toLowerCase();
  return g === 'operator' || g.startsWith('operator-');
}

export interface FeatureEvidenceInput {
  kind: FeatureEvidenceKind;
  reason: string;
  outcome?: FeatureEvidenceOutcome;
  /** An outcome row grades one earlier event. */
  gradesEventId?: string;
  gradedBy?: string;
  rung?: string;
  flagState?: string;
  /**
   * Who or what this event is about (a sender, a topic), top level so a ladder
   * metric can count distinct values with `dedupe: "subject"`. Bounded, scrubbed.
   */
  subject?: string;
  context?: FeatureEvidenceContext;
}

export interface FeatureEvidenceRow extends FeatureEvidenceInput {
  eventId: string;
  at: string;
  featureId: string;
  machine: string;
  instarVersion: string;
}

function clean(text: string): string {
  const scrubbed = scrubForStore(text.slice(0, MAX_TEXT * 4)).text;
  return scrubbed.length > MAX_TEXT ? scrubbed.slice(0, MAX_TEXT) : scrubbed;
}

function cleanContext(raw: unknown): FeatureEvidenceContext | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: FeatureEvidenceContext = {};
  let n = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!CONTEXT_KEY_RE.test(k)) continue;
    if (++n > MAX_CONTEXT_KEYS) break;
    if (typeof v === 'string') out[k] = clean(v);
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'boolean' || v === null) out[k] = v;
  }
  return n ? out : undefined;
}

export class FeatureEvidenceLog {
  readonly filePath: string;
  private dirReady = false;

  constructor(private readonly opts: {
    projectDir: string;
    machine: string;
    instarVersion: string;
    now?: () => number;
  }) {
    this.filePath = path.join(opts.projectDir, FEATURE_EVIDENCE_FILE);
  }

  /** Append one row. Returns its event id, or null if the row could not be kept. */
  record(featureId: string, input: FeatureEvidenceInput): string | null {
    try {
      const eventId = crypto.randomUUID();
      const row: FeatureEvidenceRow = {
        eventId,
        at: new Date(this.opts.now?.() ?? Date.now()).toISOString(),
        featureId: featureId.slice(0, 160),
        machine: this.opts.machine,
        instarVersion: this.opts.instarVersion,
        kind: input.kind,
        reason: clean(String(input.reason ?? '')),
        ...(input.outcome ? { outcome: input.outcome } : {}),
        ...(input.gradesEventId ? { gradesEventId: input.gradesEventId.slice(0, 64) } : {}),
        ...(input.gradedBy ? { gradedBy: clean(input.gradedBy).slice(0, 64) } : {}),
        ...(input.rung ? { rung: input.rung.slice(0, 32) } : {}),
        ...(input.flagState ? { flagState: input.flagState.slice(0, 32) } : {}),
        ...(input.subject ? { subject: clean(input.subject).slice(0, 96) } : {}),
      };
      const context = cleanContext(input.context);
      if (context) row.context = context;
      if (!this.dirReady) {
        fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
        this.dirReady = true;
      }
      maybeRotateJsonlSegment(this.filePath, { maxBytes: MAX_ACTIVE_BYTES, keepSegments: KEEP_SEGMENTS });
      fs.appendFileSync(this.filePath, `${JSON.stringify(row)}\n`, { mode: 0o600 });
      return eventId;
    } catch { // @silent-fallback-ok — evidence must never break the feature; the missing row reads as fewer samples, which is the honest side
      return null;
    }
  }
}

let shared: FeatureEvidenceLog | null = null;

/** Per (feature, key) rate state for recordAtMostEvery; cleared whole at the cap, so it stays bounded. */
const AT_MOST_EVERY_MAX_KEYS = 4096;
const atMostEvery = new Map<string, { at: number; suppressed: number }>();

/** Wire the process-wide log once, at server boot. */
export function setFeatureEvidenceLog(log: FeatureEvidenceLog | null): void {
  shared = log;
}

/**
 * The call a feature makes at a decision point. Safe before boot and in tests:
 * with no log wired it does nothing.
 */
export const featureEvidence = {
  record(featureId: string, input: FeatureEvidenceInput): string | null {
    return shared ? shared.record(featureId, input) : null;
  },
  /**
   * The same call for a decision taken once per message or send: one row per key
   * per window, and that row says how many it stood for (`suppressedSinceLast`).
   */
  recordAtMostEvery(featureId: string, key: string, windowMs: number, input: FeatureEvidenceInput): string | null {
    if (!shared) return null;
    const mapKey = `${featureId}|${key}`;
    const now = Date.now();
    const seen = atMostEvery.get(mapKey);
    if (seen && now - seen.at < windowMs) {
      seen.suppressed++;
      return null;
    }
    if (atMostEvery.size >= AT_MOST_EVERY_MAX_KEYS) atMostEvery.clear();
    atMostEvery.set(mapKey, { at: now, suppressed: 0 });
    return shared.record(featureId, {
      ...input,
      context: { ...input.context, suppressedSinceLast: seen?.suppressed ?? 0 },
    });
  },
};
