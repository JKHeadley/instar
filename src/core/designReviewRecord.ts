import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  DURABLE_REVIEW_REASONS,
  TRANSIENT_REVIEW_REASONS,
  designReviewLedgerPath,
  type DesignReviewRun,
  type ReviewAttempt,
  type ReviewPass,
  type ReviewReason,
  type ReviewVerdict,
} from './designReviewLedger.js';
import { ANTIGRAVITY_CLI_FRAMEWORK, CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK, GEMINI_CLI_FRAMEWORK, GROK_BUILD_FRAMEWORK } from './frameworkFacts.js';

// ── Fingerprint ──────────────────────────────────────────────────────────

/**
 * Frontmatter keys written after review by tools and the operator; a change to
 * any other frontmatter field is a change to the design (§3).
 */
export const FINGERPRINT_EXCLUDED_KEYS: ReadonlySet<string> = new Set([
  'provenance',
  'review-convergence', 'review-iterations', 'review-completed-at', 'review-report',
  'cross-model-review', 'cross-model-review-reason', 'single-run-completable',
  'frontloaded-decisions', 'cheap-to-change-tags', 'contested-then-cleared',
  'approved',
]);

function excludedKey(key: string): boolean {
  return FINGERPRINT_EXCLUDED_KEYS.has(key) || key.startsWith('approved-') || key.startsWith('approval-');
}

/**
 * The design fingerprint: sha256 of the whole text with line endings
 * normalised, leaving out only the excluded frontmatter fields (each with any
 * indented continuation lines). Shared by the server and the driver.
 */
export function designFingerprint(text: string): string {
  const normalised = text.replace(/\r\n?/g, '\n');
  const m = normalised.match(/^---\n([\s\S]*?)\n---(\n|$)/);
  let body = normalised;
  if (m) {
    const kept: string[] = [];
    let dropping = false;
    for (const line of m[1].split('\n')) {
      const key = line.match(/^([A-Za-z0-9_-]+)\s*:/);
      if (key) dropping = excludedKey(key[1]);
      else if (!/^\s/.test(line)) dropping = false;
      if (!dropping) kept.push(line);
    }
    body = `---\n${kept.join('\n')}\n---${m[2]}${normalised.slice(m[0].length)}`;
  }
  return crypto.createHash('sha256').update(body, 'utf8').digest('hex');
}
export function designTitle(markdown: string): string {
  const body = markdown.replace(/\r\n?/g, '\n').replace(/^---\n[\s\S]*?\n---\n?/, '');
  const m = body.match(/^#\s+(.+)$/m);
  return clamp(m ? m[1] : '', 160);
}

function clamp(s: unknown, n: number): string {
  // eslint-disable-next-line no-control-regex
  return typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '';
}

// ── Closed lists and reason mapping ─────────────────────────────────────

export const REVIEW_FAMILIES = ['claude', 'codex', 'gemini', 'grok'] as const;
/** Each family reviews through exactly one door. */
const DOOR_OF_FAMILY: Record<string, string> = {
  claude: CLAUDE_CODE_FRAMEWORK, codex: CODEX_CLI_FRAMEWORK, gemini: GEMINI_CLI_FRAMEWORK, grok: GROK_BUILD_FRAMEWORK,
};
export const REVIEW_STATUSES = ['ok', 'degraded', 'unavailable'] as const;
export const REVIEW_VERDICTS: readonly ReviewVerdict[] = ['CLEAN', 'MINOR ISSUES', 'SERIOUS ISSUES', 'UNKNOWN'];
export const REVIEW_REASONS: readonly ReviewReason[] = [...DURABLE_REVIEW_REASONS, ...TRANSIENT_REVIEW_REASONS];
const OUTCOMES = ['ok', 'refused', 'failed'] as const;
const BASES = ['reported', 'requested'] as const;
export function mapModuleReason(reason: string | undefined): { reason: ReviewReason; unmapped: boolean } {
  const r = reason ?? '';
  if (/-not-installed$/.test(r)) return { reason: 'not-installed', unmapped: false };
  if (/-not-authed$/.test(r) || r === 'claude-config-missing') return { reason: 'not-signed-in', unmapped: false };
  if (r === 'model-not-on-plan' || r === 'model-unsupported') return { reason: 'not-on-plan', unmapped: false };
  if ([
    'claude-forbidden', 'codex-auth-apikey-forbidden', 'grok-auth-apikey-forbidden', 'grok-not-enabled',
    'grok-login-policy-unverified', 'hardening-unsupported', 'override-not-concrete', 'override-not-frontier',
    'disabled', 'no-supported-framework', 'untrusted-framework',
  ].includes(r)) return { reason: 'disabled', unmapped: false };
  if (['rate-limited', 'weekly-pool-exhausted', 'daily-budget-exhausted'].includes(r)) return { reason: 'limit-reached', unmapped: false };
  if (r === 'timeout') return { reason: 'timed-out', unmapped: false };
  if (['provider-unavailable', 'model-resolution-canary', 'hardening-inconclusive', 'error'].includes(r)) return { reason: 'call-failed', unmapped: false };
  return { reason: 'call-failed', unmapped: true };
}

// ── Report validation (driver → server) and peer-row cleaning ──────────

export interface DesignRunReport {
  runId: string;
  path: string;
  fingerprint: string;
  sessionId: string | null;
  passes: ReviewPass[];
}

const HEX64 = /^[0-9a-f]{64}$/;
const RUN_ID = /^[0-9a-f]{32}$/;

function cleanAttempt(raw: unknown, knownModel: (m: string) => boolean): ReviewAttempt | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;
  if (typeof a.askedModel !== 'string' || !knownModel(a.askedModel)) return null;
  if (!(OUTCOMES as readonly unknown[]).includes(a.outcome)) return null;
  if (a.reason !== undefined && !(REVIEW_REASONS as readonly unknown[]).includes(a.reason)) return null;
  return { askedModel: a.askedModel, outcome: a.outcome as ReviewAttempt['outcome'], ...(a.reason ? { reason: a.reason as ReviewReason } : {}) };
}

/** Validate one pass against the closed lists; null when anything is off-list. */
export function cleanPass(raw: unknown, knownModel: (m: string) => boolean): ReviewPass | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  if (!(REVIEW_FAMILIES as readonly unknown[]).includes(p.family)) return null;
  if (typeof p.door !== 'string' || (DOOR_OF_FAMILY[p.family as string] !== p.door && !(p.family === 'gemini' && p.door === ANTIGRAVITY_CLI_FRAMEWORK))) return null;
  if (!(REVIEW_STATUSES as readonly unknown[]).includes(p.status)) return null;
  if (!(BASES as readonly unknown[]).includes(p.modelBasis)) return null;
  if (p.model !== null && (typeof p.model !== 'string' || !knownModel(p.model))) return null;
  if (p.reason !== undefined && !(REVIEW_REASONS as readonly unknown[]).includes(p.reason)) return null;
  if (p.verdict !== undefined && !(REVIEW_VERDICTS as readonly unknown[]).includes(p.verdict)) return null;
  if (!Array.isArray(p.attempts) || p.attempts.length > 4) return null;
  const attempts: ReviewAttempt[] = [];
  for (const a of p.attempts) {
    const c = cleanAttempt(a, knownModel);
    if (!c) return null;
    attempts.push(c);
  }
  const success = attempts.filter(a => a.outcome === 'ok');
  if (p.status === 'ok') {
    if (!p.model || p.reason || !p.verdict || p.verdict === 'UNKNOWN' || success.length !== 1 ||
        success[0].reason || success[0] !== attempts.at(-1) || success[0].askedModel !== p.model) return null;
  } else if (success.length) return null;
  return {
    family: p.family as string,
    door: p.door,
    attempts,
    model: p.model as string | null,
    modelBasis: p.modelBasis as ReviewPass['modelBasis'],
    status: p.status as ReviewPass['status'],
    ...(p.reason ? { reason: p.reason as ReviewReason } : {}),
    ...(p.verdict ? { verdict: p.verdict as ReviewVerdict } : {}),
  };
}

export function parseRunReport(raw: unknown, knownModel: (m: string) => boolean):
  { ok: true; report: DesignRunReport } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'report-not-an-object' };
  const r = raw as Record<string, unknown>;
  if (typeof r.runId !== 'string' || !RUN_ID.test(r.runId)) return { ok: false, error: 'runId-invalid' };
  if (typeof r.path !== 'string' || r.path.length === 0 || r.path.length > 4096) return { ok: false, error: 'path-invalid' };
  if (typeof r.fingerprint !== 'string' || !HEX64.test(r.fingerprint)) return { ok: false, error: 'fingerprint-invalid' };
  if (r.sessionId !== null && r.sessionId !== undefined && (typeof r.sessionId !== 'string' || r.sessionId.length > 200)) return { ok: false, error: 'sessionId-invalid' };
  if (!Array.isArray(r.passes) || r.passes.length === 0 || r.passes.length > 8) return { ok: false, error: 'passes-invalid' };
  const passes: ReviewPass[] = [];
  for (const p of r.passes) {
    const c = cleanPass(p, knownModel);
    if (!c) return { ok: false, error: 'pass-invalid' };
    passes.push(c);
  }
  return { ok: true, report: { runId: r.runId, path: r.path, fingerprint: r.fingerprint, sessionId: (r.sessionId as string | null | undefined) ?? null, passes } };
}
// ── Append ───────────────────────────────────────────────────────────────

/**
 * Append one run. Before writing, make sure the file ends in a line break so a
 * torn fragment from a crash stays on its own line and cannot swallow this record.
 */
export function appendDesignReviewRun(stateDir: string, run: DesignReviewRun): void {
  const file = designReviewLedgerPath(stateDir);
  let prefix = '';
  try {
    const st = fs.statSync(file);
    if (st.size > 0) {
      const fd = fs.openSync(file, 'r');
      try {
        const b = Buffer.alloc(1);
        fs.readSync(fd, b, 0, 1, st.size - 1);
        if (b[0] !== 0x0a) prefix = '\n';
      } finally {
        fs.closeSync(fd);
      }
    }
  } catch (err) {
    // @silent-fallback-ok: a file that does not exist yet needs no leading break.
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') throw err;
  }
  fs.appendFileSync(file, `${prefix}${JSON.stringify(run)}\n`, { mode: 0o600 });
}
