/**
 * Rule tests first (spec docs/specs/local-verify-rule-tests-first.md): pure decisions for the
 * PR-only step that runs `tests/rule-tests.json` of the merged tree before the full lanes.
 * Diagnostic only: nothing here can make a run green.
 */
import { RULE_TESTS_MAX_FILES } from './record.js';

export const RULE_TESTS_LIST_PATH = 'tests/rule-tests.json';
export const RULE_TESTS_LIMITS = Object.freeze({ maxFiles: RULE_TESTS_MAX_FILES, totalMs: 60_000, teardownReserveMs: 10_000, maxListBytes: 256 * 1024 });
export type RuleTestsMode = 'off' | 'observe' | 'enforce';

/** The host setting; anything but 'observe' or 'enforce' reads as 'off'. A `main` verify never runs the step. */
export function effectiveRuleTestsMode(hostMode: unknown, kind: 'main' | 'pr'): RuleTestsMode {
  if (kind === 'main') return 'off';
  return hostMode === 'observe' || hostMode === 'enforce' ? hostMode : 'off';
}

export interface ParsedRuleTestList {
  /** Usable files in list order, deduplicated. */
  files: string[];
  problems: string[];
  /** false when the list itself is unreadable (not JSON, or no `tests` array). */
  usable: boolean;
}

const TEST_FILE = /^tests\/(unit|integration)\/[A-Za-z0-9_./-]+\.test\.ts$/;

/**
 * A TypeScript port of `parseRuleTestList` in scripts/lib/rule-tests.mjs (same rules, same
 * order of checks): a problem never hides a usable entry, and an unusable list is reported,
 * never silently treated as empty.
 */
export function parseRuleTestList(jsonText: string, opts: { exists?: (file: string) => boolean } = {}): ParsedRuleTestList {
  const exists = opts.exists ?? (() => true);
  const problems: string[] = [];
  let data: unknown;
  try {
    data = JSON.parse(jsonText);
  } catch (err) {
    return { files: [], problems: [`not valid JSON: ${err instanceof Error ? err.message : String(err)}`], usable: false };
  }
  if (!data || typeof data !== 'object' || !Array.isArray((data as { tests?: unknown }).tests)) {
    return { files: [], problems: ['expected an object with a "tests" array'], usable: false };
  }
  const files: string[] = [];
  const seen = new Set<string>();
  ((data as { tests: unknown[] }).tests).forEach((entry, i) => {
    const e = entry && typeof entry === 'object' ? entry as Record<string, unknown> : null;
    const file = e ? e.file : undefined;
    if (typeof file !== 'string' || file.length === 0) { problems.push(`entry ${i}: missing "file"`); return; }
    if (!TEST_FILE.test(file) || file.includes('..')) {
      problems.push(`entry ${i}: "${file}" is not a test file under tests/unit or tests/integration`); return;
    }
    if (typeof e!.why !== 'string' || (e!.why as string).trim().length === 0) { problems.push(`entry ${i}: "${file}" has no "why"`); return; }
    if (seen.has(file)) { problems.push(`entry ${i}: "${file}" is listed twice`); return; }
    if (!exists(file)) { problems.push(`entry ${i}: "${file}" does not exist`); return; }
    seen.add(file); files.push(file);
  });
  return { files, problems, usable: true };
}

/** What the step runs: the first `maxFiles` usable files, or a skip reason. */
export function selectRuleTests(text: string | null, exists: (file: string) => boolean):
  { ok: true; listLength: number; files: string[]; truncated: boolean } | { ok: false; listLength: number; reason: string } {
  if (text === null) return { ok: false, listLength: 0, reason: 'list-missing' };
  if (text.length > RULE_TESTS_LIMITS.maxListBytes) return { ok: false, listLength: 0, reason: 'list-too-large' };
  const parsed = parseRuleTestList(text, { exists });
  if (!parsed.usable) return { ok: false, listLength: 0, reason: 'list-invalid' };
  const listLength = parsed.files.length;
  if (listLength === 0) return { ok: false, listLength, reason: 'list-empty' };
  return { ok: true, listLength, files: parsed.files.slice(0, RULE_TESTS_LIMITS.maxFiles), truncated: listLength > RULE_TESTS_LIMITS.maxFiles };
}
