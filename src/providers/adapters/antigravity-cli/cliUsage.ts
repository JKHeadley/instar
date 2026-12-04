/**
 * Pure parser for the Antigravity CLI's `/usage` panel ("Models & Quota"), the second
 * reading source beside the settings page (spec antigravity-ai-pro-lane §6.2; snapshot
 * source `antigravity-cli-usage`).
 *
 * Captured from agy 1.5.21 on 2026-12-02 (fixture tests/fixtures/antigravity-cli/usage/):
 *
 *   └ Models & Quota
 *     Account: <email>
 *   GEMINI MODELS
 *     Models within this group: ...
 *     Weekly Limit Remaining
 *       [██████░] 98.68%
 *       Refreshes in 6d 22h 44m
 *     Five Hour Limit Remaining
 *       [██████░] 95.87%
 *       Refreshes in 3h 44m
 *   CLAUDE AND GPT MODELS
 *     ...
 *       [███████] 100.00%
 *       Quota available
 *
 * Works on a captured pane's TEXT only (the session's own screen); nothing here reads a
 * credential or calls an endpoint. Same rules as the page parser: a window the text does not
 * carry is null (never 0 or 100), and a panel naming another account is rejected.
 */

import type { AccountQuotaSnapshot } from '../../../core/SubscriptionPool.js';
import { describeFailureSafely } from '../../../core/safeErrorDetail.js';
import {
  antigravityReadingToSnapshot,
  parseRefreshPhrase,
  type AntigravityGroupKey,
  type AntigravityGroupReading,
  type AntigravityUsageParse,
  type AntigravityWindowKey,
  type AntigravityWindowReading,
} from './usagePage.js';

const GROUPS: Array<{ key: AntigravityGroupKey; re: RegExp }> = [
  { key: 'gemini', re: /GEMINI MODELS/ },
  { key: 'claude-gpt', re: /CLAUDE AND GPT MODELS/ },
];
const WINDOWS: Array<{ key: AntigravityWindowKey; label: string }> = [
  { key: 'weekly', label: 'Weekly Limit Remaining' },
  { key: 'fiveHour', label: 'Five Hour Limit Remaining' },
];
const SHORT_UNIT_MS: Record<string, number> = { d: 86_400_000, h: 3_600_000, m: 60_000, s: 1_000 };
const EMAIL_RE = /[a-z0-9.!#$%&'*+/=?^_{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+/i;

/** "6d 22h 44m" → offset + precision; falls back to the page's long form ("4 hours, 57 minutes"). */
export function parseShortRefresh(phrase: string): { offsetMs: number; precisionMs: number } | null {
  const re = /(\d+)\s*([dhms])\b/gi;
  let offsetMs = 0;
  let precisionMs: number | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(phrase)) !== null) {
    const unit = SHORT_UNIT_MS[m[2].toLowerCase()];
    offsetMs += Number(m[1]) * unit;
    precisionMs = precisionMs === null ? unit : Math.min(precisionMs, unit);
  }
  if (precisionMs !== null) return { offsetMs, precisionMs };
  return parseRefreshPhrase(phrase);
}

function parseWindow(segment: string, label: string, nowMs: number): AntigravityWindowReading | null {
  const at = segment.indexOf(label);
  if (at < 0) return null;
  let rest = segment.slice(at + label.length);
  const stops = [...WINDOWS.map((w) => w.label), ...GROUPS.map((g) => g.re.source)]
    .map((s) => rest.indexOf(s))
    .filter((i) => i > 0);
  if (stops.length) rest = rest.slice(0, Math.min(...stops));
  const pct = rest.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
  if (!pct) return null;
  const remainingPct = Number(pct[1]);
  if (!Number.isFinite(remainingPct) || remainingPct < 0 || remainingPct > 100) return null;
  const refresh = rest.match(/Refreshes in ([0-9dhms ,a-z]+?)(?=\s{2,}|\s*$|\s*(?:Weekly|Five|GEMINI|CLAUDE|│))/i);
  const parsed = refresh ? parseShortRefresh(refresh[1]) : null;
  return {
    remainingPct,
    resetsAt: parsed ? new Date(nowMs + parsed.offsetMs).toISOString() : null,
    resetsAtPrecisionMs: parsed ? parsed.precisionMs : null,
  };
}

/** Parse a captured `/usage` pane. `expectedIdentity` is the slot's recorded email. */
export function parseAntigravityCliUsage(
  rawPane: string,
  expectedIdentity: string,
  nowMs: number = Date.now(),
): AntigravityUsageParse {
  // Drop the bar glyphs and box-drawing characters, keep line breaks as double spaces.
  const text = rawPane
    .replace(/[─-▟]/g, ' ')
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('  ');
  const panelAt = text.search(/Models\s*&\s*Quota/i);
  if (panelAt < 0) {
    if (/sign in|authorization code|accounts\.google\.com/i.test(text)) return { ok: false, reason: 'signed-out' };
    return { ok: false, reason: 'not-usage-page' };
  }
  const body = text.slice(panelAt);
  const account = body.match(/Account:\s*(\S+)/i);
  const seen = account ? (account[1].match(EMAIL_RE)?.[0] ?? '').toLowerCase() : '';
  const expected = expectedIdentity.trim().toLowerCase();
  if (!seen) return { ok: false, reason: 'not-usage-page' };
  if (seen !== expected) return { ok: false, reason: 'wrong-identity', seenIdentity: seen };

  const positions = GROUPS.map((g) => ({ key: g.key, at: body.search(g.re) }))
    .filter((g) => g.at >= 0)
    .sort((a, b) => a.at - b.at);
  const groups: Record<AntigravityGroupKey, AntigravityGroupReading | null> = { gemini: null, 'claude-gpt': null };
  positions.forEach((g, i) => {
    const end = i + 1 < positions.length ? positions[i + 1].at : body.length;
    const segment = body.slice(g.at, end);
    const reading: AntigravityGroupReading = { weekly: null, fiveHour: null };
    for (const w of WINDOWS) reading[w.key] = parseWindow(segment, w.label, nowMs);
    groups[g.key] = reading.weekly || reading.fiveHour ? reading : null;
  });
  if (!groups.gemini && !groups['claude-gpt']) return { ok: false, reason: 'not-usage-page' };
  // The banner above the panel reads "<email> (<plan>)", e.g. "(Google AI Pro)".
  const plan = text.slice(0, panelAt).match(/@\S+\s*\(([^)]+)\)/);
  return { ok: true, identity: expected, plan: plan ? plan[1].trim() : null, groups };
}

/** The account snapshot for a good `/usage` reading (source `antigravity-cli-usage`). */
export function antigravityCliUsageToSnapshot(
  reading: Extract<AntigravityUsageParse, { ok: true }>,
  measuredAt: string,
): AccountQuotaSnapshot {
  return { ...antigravityReadingToSnapshot(reading, measuredAt), source: 'antigravity-cli-usage' };
}

// ── the callable CLI /usage reading (round-7 D45: the suspect cross-check) ──────

/** The tmux operations a reading needs (server: real tmux; tests: a fake). */
export interface AgyUsagePanePorts {
  /** Start a detached session running `argv` with exactly `env` (no tmux-server env inherited, D25). */
  start: (name: string, argv: readonly string[], env: NodeJS.ProcessEnv, cwd: string) => Promise<void>;
  sendKeys: (name: string, keys: string[]) => Promise<void>;
  /** The pane's visible text plus scrollback. */
  capture: (name: string) => Promise<string>;
  /** Clear the scrollback, then kill the session (always called, even on failure). */
  kill: (name: string) => Promise<void>;
  sleep?: (ms: number) => Promise<void>;
}

export type AgyCliUsageReading =
  | { ok: true; reading: Extract<AntigravityUsageParse, { ok: true }>; snapshot: AccountQuotaSnapshot; measuredAt: string }
  | { ok: false; reason: 'binary-unverified' | 'signed-out' | 'wrong-identity' | 'not-usage-page' | 'timeout' | 'launch-failed'; detail?: string };

export const AGY_CLI_USAGE_TIMEOUT_MS = 45_000;
const USAGE_POLL_MS = 1_000;
const USAGE_SETTLE_MS = 4_000;

/**
 * Take ONE `/usage` reading for an account, in a throwaway pane (round-7 D45).
 *
 * The account's REVIEW home (toolless: no MCP server starts) is HOME; the cwd is
 * `<slot>/usage-cwd` (no dot-directories, trusted for this session only); the
 * launch carries `useG1Credits:false` and the D25 allowlisted env. `/usage` is a
 * local panel: no prompt is sent to a model, so it spends no quota. The pane is
 * always cleared and killed afterwards. The binary must already be verified
 * (D24) — the caller passes `binaryVerified` from the admission gates.
 *
 * Helper A calls this as the suspect-reading cross-check: a suspect page reading
 * clears only when this agrees within 1 point (`agyCliUsageAgrees`).
 */
export async function readAgyCliUsage(input: {
  bin: string;
  home: string;
  slotDir: string;
  accountId: string;
  expectedEmail: string;
  binaryVerified: boolean;
  ports: AgyUsagePanePorts;
  baseEnv?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  now?: () => number;
}): Promise<AgyCliUsageReading> {
  if (!input.binaryVerified) return { ok: false, reason: 'binary-unverified' };
  const now = input.now ?? Date.now;
  const sleep = input.ports.sleep ?? ((ms: number) => new Promise<void>((r) => { const t = setTimeout(r, ms); t.unref?.(); }));
  const { buildAgyEnv } = await import('./policy.js');
  const { AGY_NO_CREDIT_OVERFLOW_SETTINGS } = await import('./transport/agyHeadless.js');
  const fs = await import('node:fs');
  const path = await import('node:path');
  const cwd = path.join(input.slotDir, 'usage-cwd');
  try {
    const prev = process.umask(0o077);
    try { fs.mkdirSync(cwd, { recursive: true, mode: 0o700 }); } finally { process.umask(prev); }
  } catch (err) {
    return { ok: false, reason: 'launch-failed', detail: `mkdir: ${describeFailureSafely(err)}` };
  }
  let realCwd = cwd;
  try { realCwd = fs.realpathSync(cwd); } catch { /* @silent-fallback-ok — the given path is trusted instead */ }
  const settings = JSON.stringify({ ...JSON.parse(AGY_NO_CREDIT_OVERFLOW_SETTINGS), trustedWorkspaces: [realCwd] });
  const name = `agy-usage-${input.accountId.replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 32)}-${now().toString(36)}`;
  const env = buildAgyEnv(input.baseEnv ?? process.env, input.home, 'review');
  try {
    try {
      await input.ports.start(name, [input.bin, '--settings', settings], env, cwd);
    } catch (err) {
      return { ok: false, reason: 'launch-failed', detail: `start: ${describeFailureSafely(err)}` };
    }
    await sleep(USAGE_SETTLE_MS);
    await input.ports.sendKeys(name, ['/usage', 'Enter']);
    const deadline = now() + (input.timeoutMs ?? AGY_CLI_USAGE_TIMEOUT_MS);
    let last: AntigravityUsageParse | null = null;
    while (now() < deadline) {
      await sleep(USAGE_POLL_MS);
      const text = await input.ports.capture(name);
      const parsed = parseAntigravityCliUsage(text, input.expectedEmail, now());
      last = parsed;
      if (parsed.ok) {
        const measuredAt = new Date(now()).toISOString();
        return { ok: true, reading: parsed, snapshot: antigravityCliUsageToSnapshot(parsed, measuredAt), measuredAt };
      }
      if (parsed.reason === 'signed-out' || parsed.reason === 'wrong-identity') {
        return { ok: false, reason: parsed.reason, ...(parsed.seenIdentity ? { detail: 'the panel named another account' } : {}) };
      }
    }
    return { ok: false, reason: last && !last.ok && last.reason === 'not-usage-page' ? 'not-usage-page' : 'timeout' };
  } finally {
    try { await input.ports.kill(name); } catch { /* @silent-fallback-ok — the session reaper sweeps agy-usage-* panes */ }
  }
}

/**
 * D45: does a CLI reading agree with a page reading within `tolerancePts` (1)
 * on every window both carry, for the given group? Windows either side lacks are
 * skipped; no shared window = no agreement.
 */
export function agyCliUsageAgrees(
  page: Pick<Extract<AntigravityUsageParse, { ok: true }>, 'groups'>,
  cli: Pick<Extract<AntigravityUsageParse, { ok: true }>, 'groups'>,
  group: AntigravityGroupKey = 'gemini',
  tolerancePts = 1,
): boolean {
  const a = page.groups[group];
  const b = cli.groups[group];
  if (!a || !b) return false;
  let compared = 0;
  for (const w of WINDOWS) {
    const x = a[w.key];
    const y = b[w.key];
    if (!x || !y) continue;
    compared++;
    if (Math.abs(x.remainingPct - y.remainingPct) > tolerancePts) return false;
  }
  return compared > 0;
}
