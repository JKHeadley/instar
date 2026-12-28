/**
 * Job Loader — read and validate job definitions from a JSON file.
 *
 * Jobs define recurring work the agent should perform:
 * email checks, health probes, content publishing, etc.
 *
 * Grounding-by-default: Jobs are validated for grounding configuration.
 * Missing grounding emits warnings — nudging the practice without breaking
 * existing jobs. Jobs that process external input WITHOUT grounding get
 * louder warnings because they represent a security surface.
 */

import fs from 'node:fs';
import path from 'node:path';
import { Cron } from 'croner';
import type { JobDefinition, JobPriority, ModelTier } from '../core/types.js';
import { validJobDependencyPath } from '../core/JobDependency.js';
import { checkPersistentJob, THINKING_MODES } from '../core/topicProfileValidation.js';
import { ADVISOR_MODELS } from '../core/advisorModel.js';
import { CODE_MODE_SETTINGS } from '../core/jobCodeMode.js';
import { loadAgentMdJobs, type AgentMdLoadResult, type LoadProblem } from './AgentMdJobLoader.js';

/** Match the category roster used by overseer jobs, including disabled members. */
export function jobMatchesCategory(job: JobDefinition, category: string): boolean {
  return job.tags?.includes(`cat:${category}`) === true || job.tags?.includes(category) === true;
}

const VALID_PRIORITIES: JobPriority[] = ['critical', 'high', 'medium', 'low'];
const VALID_MODELS: ModelTier[] = ['opus', 'sonnet', 'haiku'];

/**
 * Slugs for built-in default jobs that ship with instar.
 *
 * The grounding audit is aimed at USER-AUTHORED jobs — it nudges users to
 * declare identity/security requirements for work they add. Warning on the
 * package's own shipped defaults at every boot is noise the user can't silence
 * without editing vendored job definitions. Built-in defaults either don't
 * need grounding (lightweight health/sync jobs) or carry inline grounding
 * where required (identity-review, memory-hygiene, etc.) — the audit can
 * trust the package author and skip them.
 */
const GROUNDING_EXEMPT_SLUGS: ReadonlySet<string> = new Set([
  'health-check',
  'feedback-retry',
  'dispatch-check',
  'update-check',
  'project-map-refresh',
  'git-sync',
  'reflection-trigger',
  'relationship-maintenance',
  'insight-harvest',
  'evolution-overdue-check',
  'coherence-audit',
  'degradation-digest',
  'state-integrity-check',
  'memory-hygiene',
  'guardian-pulse',
  'session-continuity-check',
  'memory-export',
  'capability-audit',
  'identity-review',
  'evolution-proposal-evaluate',
  'evolution-proposal-implement',
  'dashboard-link-refresh',
  'overseer-guardian',
  'overseer-learning',
  'overseer-maintenance',
  'overseer-infrastructure',
  'overseer-development',
  'sentry-error-scan',
  'self-diagnosis',
  'evolution-review',
  'commitment-check',
]);

/**
 * Load and validate job definitions from a JSON file.
 *
 * Per-entry resilience: invalid entries are logged and skipped, not thrown.
 * One malformed job should not take down the whole scheduler (and with it
 * the HTTP server, dashboard, feedback pipeline, and Telegram poller).
 * Structural errors (missing file, unparseable JSON, non-array root) still
 * throw — those indicate nothing can be loaded at all.
 *
 * Missing file is NOT fatal: treated as "no jobs configured" so a
 * fresh or partially-initialized agent still boots. The scheduler
 * handles an empty list correctly.
 */
export function loadJobs(jobsFile: string): JobDefinition[] {
  return loadJobsDetailed(jobsFile).jobs;
}

/** One line the loader would print: the level it would print at and the
 *  exact text. EVERY diagnostic class goes through here — missing jobs file,
 *  invalid/skipped legacy entries, legacy-shadowing, grounding audit,
 *  deprecation audit, agentmd problems — so a quiet caller receives the
 *  complete list and can decide what to surface (the scheduler reports each
 *  one once per transition, not once per trigger). */
export interface LoadDiagnostic {
  level: 'warn' | 'error';
  message: string;
}

/** Where the loader's diagnostics go. Always RECORDS; prints only when loud. */
interface LoadEmit {
  warn: (message: string) => void;
  error: (message: string) => void;
}

function makeEmit(quiet: boolean, sink: LoadDiagnostic[]): LoadEmit {
  return {
    warn: (message) => {
      sink.push({ level: 'warn', message });
      if (!quiet) console.warn(message);
    },
    error: (message) => {
      sink.push({ level: 'error', message });
      if (!quiet) console.error(message);
    },
  };
}

/** Default for the helpers below when called without an explicit emit: loud,
 *  and the recorded lines are simply discarded. */
const LOUD_EMIT: LoadEmit = makeEmit(false, []);

export interface LoadJobsOptions {
  /** Suppress every console line the loader would print. The returned
   *  `diagnostics` still carry every one of them, and `problems` the
   *  structured agentmd subset. */
  quiet?: boolean;
}

const JOB_SLUG = /^[a-zA-Z0-9_-]{1,100}$/;
class InvalidRequiredPaths extends Error {}

export interface RejectedJob {
  index?: number;
  slug?: string;
  reason: 'invalid-required-paths' | 'invalid-definition' | 'invalid-job-file';
}

// Project local and peer diagnostics onto the same bounded fields. Never copy
// arbitrary validator text (which can include paths, arguments or job values).
export function rejectedJob(index: number | undefined, slug: unknown, reason: unknown): RejectedJob {
  return {
    ...(Number.isInteger(index) ? { index } : {}),
    ...(typeof slug === 'string' && JOB_SLUG.test(slug) ? { slug } : {}),
    reason: reason === 'invalid-required-paths' || reason === 'invalid-job-file' ? reason : 'invalid-definition',
  };
}

export interface LoadJobsResult {
  /** Safe rejection rows for invalid legacy entries and unreadable per-job files. Null means no jobs.json file and no per-job rejection. */
  rejectedJobs: RejectedJob[] | null;
  jobs: JobDefinition[];
  rosterComplete: boolean;
  /** Per-entry agentmd load problems (structured; also in `diagnostics`). */
  problems: LoadProblem[];
  /** Enabled agentmd manifests that validated but whose body failed to load
   *  this pass — see {@link AgentMdLoadResult.bodyFailures}. */
  bodyFailures: AgentMdLoadResult['bodyFailures'];
  /** Every line the loader printed (or, when quiet, WOULD have printed), in
   *  order — the complete diagnostic surface of this load. */
  diagnostics: LoadDiagnostic[];
}

/**
 * Same load as {@link loadJobs}, but returns the problem list, the
 * body-failed manifests and the complete diagnostic list alongside the jobs,
 * and can run silently.
 */
export function loadJobsDetailed(jobsFile: string, opts: LoadJobsOptions = {}): LoadJobsResult {
  const diagnostics: LoadDiagnostic[] = [];
  const emit = makeEmit(opts.quiet === true, diagnostics);
  const legacy = loadLegacyJobsJson(jobsFile, emit);
  let legacyJobs = legacy.jobs;
  let legacyJobsWithheld = false;

  // Phase 1a: also load per-slug manifests at .instar/jobs/schedule/.
  // The schedule directory lives next to jobs.json (typically .instar/);
  // its presence indicates the new layout is in use.
  const stateDir = path.dirname(jobsFile);
  const jobsRootDir = path.join(stateDir, 'jobs');
  const scheduleDir = path.join(jobsRootDir, 'schedule');
  const portableJournalFile = path.join(stateDir, 'state', 'job-portable-import-journal.json');
  try {
    const raw = fs.readFileSync(portableJournalFile, 'utf8');
    if (raw.length > 8 * 1024 * 1024) throw new Error('portable-journal-oversized');
    const journal = JSON.parse(raw);
    if (journal.version !== 1 || !journal.jobs || typeof journal.jobs !== 'object') throw new Error('portable-journal-corrupt');
    // A journal-owned slug is exclusively the per-slug loader's decision.
    legacyJobs = legacyJobs.filter(job => !journal.jobs[job.slug]);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      emit.warn('Portable import journal could not be verified; legacy jobs withheld');
      legacyJobs = [];
      legacyJobsWithheld = true;
    }
  }
  const agentMdResult = loadAgentMdJobs(scheduleDir, jobsRootDir);

  for (const p of agentMdResult.problems) {
    emit.warn(formatLoadProblem(p));
  }

  // Mixed-state precedence: when both jobs.json and schedule/<slug>.json
  // describe the same slug, the per-slug manifest wins. The legacy entry is
  // skipped and surfaced as a problem. Spec §"Backwards Compatibility" pins
  // this behavior; once migration completes, jobs.json is deleted.
  const merged = mergeLegacyWithAgentMd(legacyJobs, agentMdResult.jobs, emit);

  // Grounding-by-default audit — warn about jobs missing grounding config
  auditGrounding(merged, emit);

  // Phase 6 deprecation audit — warn about legacy execute.type: 'prompt'
  // entries for slugs that have a shipped agentmd default. These are
  // structurally inert (the agentmd entry shadows them) but their presence
  // means the operator hasn't confirmed migration. Two-release removal
  // cycle per INSTAR-JOBS-AS-AGENTMD spec §Rollout step 6.
  auditLegacyPromptDeprecation(legacyJobs, agentMdResult.jobs, jobsRootDir, emit);

  const loadedAgentMdSlugs = new Set(agentMdResult.jobs.map(job => job.slug));
  const seenRejectedSlugs = new Set<string>();
  const rejectedJobFiles = agentMdResult.problems.flatMap((problem): RejectedJob[] => {
    const perFileKind = ['manifest-invalid', 'agentmd-file-missing', 'agentmd-yaml-invalid',
      'agentmd-frontmatter-invalid', 'agentmd-body-too-large', 'agentmd-symlink',
      'slug-invalid', 'lock-mismatch'].includes(problem.kind);
    if (!perFileKind || (problem.kind === 'lock-mismatch' && !problem.slug)) return [];
    const fromPath = problem.kind === 'manifest-invalid' || problem.kind === 'slug-invalid';
    const fileName = problem.slug ?? (fromPath && problem.path
      ? path.basename(problem.path).replace(/\.json$/, '').replace(/\.md$/, '') : undefined);
    if (!fileName || !JOB_SLUG.test(fileName) || loadedAgentMdSlugs.has(fileName) || seenRejectedSlugs.has(fileName)) return [];
    seenRejectedSlugs.add(fileName);
    return [rejectedJob(undefined, fileName, 'invalid-job-file')];
  });
  const rejectedJobs = legacy.rejectedJobs === null
    ? (rejectedJobFiles.length ? rejectedJobFiles : null)
    : [...legacy.rejectedJobs, ...rejectedJobFiles];

  return {
    jobs: merged,
    rejectedJobs,
    rosterComplete: !legacyJobsWithheld && agentMdResult.problems.length === 0
      && !diagnostics.some(diagnostic => diagnostic.level === 'error'),
    problems: agentMdResult.problems,
    bodyFailures: agentMdResult.bodyFailures,
    diagnostics,
  };
}

/** One-line rendering of an agentmd load problem (shared by the boot-time
 *  loader output and the scheduler's new-problem reporting). */
export function formatLoadProblem(p: LoadProblem): string {
  return (
    `[JobLoader] agentmd problem (${p.kind})` +
    (p.slug ? ` slug="${p.slug}"` : '') +
    (p.origin ? ` origin=${p.origin}` : '') +
    `: ${p.message}`
  );
}

/**
 * Phase 6 — deprecation audit for legacy `execute.type: 'prompt'` entries
 * whose slug also appears as a shipped agentmd default. Emits a single
 * deprecation warning per boot per affected slug.
 *
 * The warning fires only when:
 *   - the slug is present in BOTH legacy jobs.json AND the per-slug
 *     manifest (shadowed); AND
 *   - the legacy entry's execute.type is 'prompt'; AND
 *   - `.migration-complete.json` is NOT present (operator hasn't
 *     confirmed migration yet).
 *
 * When `.migration-complete.json` is present, the legacy entries are about
 * to be removed by the release-cut gate, so the deprecation warning would
 * be noise.
 *
 * Spec: docs/specs/INSTAR-JOBS-AS-AGENTMD-SPEC.md §Rollout step 6.
 */
function auditLegacyPromptDeprecation(
  legacy: JobDefinition[],
  agentMd: JobDefinition[],
  jobsRootDir: string,
  emit: LoadEmit = LOUD_EMIT,
): void {
  if (legacy.length === 0 || agentMd.length === 0) return;
  const completedMarker = path.join(jobsRootDir, '.migration-complete.json');
  if (fs.existsSync(completedMarker)) return;

  const shippedAgentMdSlugs = new Set(
    agentMd.filter((j) => j.origin === 'instar').map((j) => j.slug),
  );
  const deprecated: string[] = [];
  for (const j of legacy) {
    if (j.execute?.type !== 'prompt') continue;
    if (!shippedAgentMdSlugs.has(j.slug)) continue;
    deprecated.push(j.slug);
  }

  if (deprecated.length === 0) return;

  emit.warn(
    `[JobLoader] DEPRECATION: ${deprecated.length} legacy jobs.json ` +
    `entry(ies) with execute.type:"prompt" shadow agentmd defaults: ` +
    `${deprecated.join(', ')}. These will be removed two releases after ` +
    `Dashboard ships the "Confirm migration complete" action. ` +
    `Run \`instar job migrate\` (or wait for the next update's auto-run) ` +
    `then confirm completion via Dashboard to suppress this warning.`,
  );
}

/** Validate jobs.json once and keep skipped entries separate from runnable jobs. */
function loadLegacyJobsJson(jobsFile: string, emit: LoadEmit): Pick<LoadJobsResult, 'jobs' | 'rejectedJobs'> {
  if (!fs.existsSync(jobsFile)) {
    emit.warn(
      `[JobLoader] Jobs file not found: ${jobsFile} — treating as empty job list. ` +
      `Create the file to configure recurring jobs.`
    );
    return { jobs: [], rejectedJobs: null };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(jobsFile, 'utf-8'));
  } catch (err) {
    throw new Error(`Failed to parse jobs file ${jobsFile}: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (!Array.isArray(raw)) {
    throw new Error(`Jobs file must contain a JSON array, got ${typeof raw}`);
  }

  const jobs: JobDefinition[] = [];
  const skipped: RejectedJob[] = [];
  for (let index = 0; index < raw.length; index++) {
    const job = raw[index];
    try {
      validateJob(job, index);
      jobs.push(job as JobDefinition);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const slug = job && typeof job === 'object' ? (job as Record<string, unknown>).slug : undefined;
      skipped.push(rejectedJob(index, slug,
        err instanceof InvalidRequiredPaths ? 'invalid-required-paths' : 'invalid-definition'));
      emit.error(
        `[JobLoader] Skipping invalid job at index ${index}` +
        (typeof slug === 'string' ? ` (slug="${slug}")` : '') +
        `: ${message}`
      );
    }
  }

  if (skipped.length > 0) {
    emit.warn(
      `[JobLoader] Loaded ${jobs.length} valid job(s) from legacy jobs.json; skipped ${skipped.length} invalid entry(ies). ` +
      `Fix the skipped entries to restore full scheduler coverage.`
    );
  }

  return { jobs, rejectedJobs: skipped };
}

/**
 * Merge legacy jobs.json entries with per-slug manifest entries.
 *
 * Spec §"Backwards Compatibility": the per-slug `schedule/<slug>.json`
 * wins on slug collision; the legacy jobs.json entry for the same slug is
 * skipped. The merged ordering preserves jobs.json original ordering for
 * non-shadowed legacy entries, followed by the agentmd entries.
 */
function mergeLegacyWithAgentMd(
  legacy: JobDefinition[],
  agentMd: JobDefinition[],
  emit: LoadEmit = LOUD_EMIT,
): JobDefinition[] {
  const agentMdSlugs = new Set(agentMd.map((j) => j.slug));
  const result: JobDefinition[] = [];
  const shadowed: string[] = [];

  for (const j of legacy) {
    if (agentMdSlugs.has(j.slug)) {
      shadowed.push(j.slug);
      continue;
    }
    result.push(j);
  }

  if (shadowed.length > 0) {
    emit.warn(
      `[JobLoader] ${shadowed.length} legacy jobs.json entry(ies) shadowed by per-slug manifests in ` +
      `.instar/jobs/schedule/: ${shadowed.join(', ')}. The per-slug entries win per spec.`,
    );
  }

  for (const j of agentMd) result.push(j);
  return result;
}

/** Re-export so callers (CLI, dashboard, probes) can introspect load problems
 *  produced by the agentmd path. Phase 1a only surfaces the warnings to
 *  stderr; later phases consume them as Issues-card rows. */
export type { LoadProblem } from './AgentMdJobLoader.js';

/**
 * Validate a single job definition.
 * Throws with a descriptive message on any issue.
 */
export function validateJob(job: unknown, index?: number): void {
  const prefix = index !== undefined ? `Job[${index}]` : 'Job';

  if (!job || typeof job !== 'object') {
    throw new Error(`${prefix}: must be an object`);
  }

  const j = job as Record<string, unknown>;

  // Required string fields
  for (const field of ['slug', 'name', 'description', 'schedule']) {
    if (typeof j[field] !== 'string' || !(j[field] as string).trim()) {
      throw new Error(`${prefix}: "${field}" is required and must be a non-empty string`);
    }
  }

  // Slug format — used in file paths and URLs, must be safe
  if (!JOB_SLUG.test(j.slug as string)) {
    throw new Error(`${prefix}: "slug" must contain only letters, numbers, hyphens, underscores (max 100 chars)`);
  }

  // Priority
  if (!VALID_PRIORITIES.includes(j.priority as JobPriority)) {
    throw new Error(
      `${prefix}: "priority" must be one of ${VALID_PRIORITIES.join(', ')}, got "${j.priority}"`
    );
  }

  // Model tier (optional — defaults to the agent's preferred model)
  if (j.model !== undefined && !VALID_MODELS.includes(j.model as ModelTier)) {
    throw new Error(
      `${prefix}: "model" must be one of ${VALID_MODELS.join(', ')}, got "${j.model}"`
    );
  }

  // Cron expression — try to parse it (validate only, don't leave running)
  try {
    const testCron = new Cron(j.schedule as string);
    testCron.stop();
  } catch (err) {
    throw new Error(`${prefix}: invalid cron expression "${j.schedule}": ${err}`);
  }

  // Enabled must be boolean
  if (typeof j.enabled !== 'boolean') {
    throw new Error(`${prefix}: "enabled" must be a boolean`);
  }

  // Execute block
  if (!j.execute || typeof j.execute !== 'object') {
    throw new Error(`${prefix}: "execute" must be an object with type and value`);
  }
  const exec = j.execute as Record<string, unknown>;
  if (!['skill', 'prompt', 'script'].includes(exec.type as string)) {
    throw new Error(`${prefix}: execute.type must be "skill", "prompt", or "script"`);
  }
  if (typeof exec.value !== 'string' || !(exec.value as string).trim()) {
    throw new Error(`${prefix}: execute.value is required`);
  }

  // Optional args must be a string if present
  if (exec.args !== undefined && typeof exec.args !== 'string') {
    throw new Error(`${prefix}: execute.args must be a string if provided, got ${typeof exec.args}`);
  }

  if (j.catchUpPolicy !== undefined && !['skip', 'run-once', 'ask'].includes(j.catchUpPolicy as string)) {
    throw new Error(`${prefix}: \"catchUpPolicy\" must be skip, run-once, or ask`);
  }

  // Per-job thinking mode (job-launch-intent-record §1): closed enum, fails at load.
  checkPersistentJob(j, prefix);
  if (j.thinkingMode !== undefined && !(THINKING_MODES as readonly unknown[]).includes(j.thinkingMode)) {
    throw new Error(`${prefix}: "thinkingMode" must be one of ${THINKING_MODES.join(', ')}`);
  }
  // Per-job advisor model (job-advisor-model): closed enum, fails at load.
  if (j.advisorModel !== undefined && !(ADVISOR_MODELS as readonly unknown[]).includes(j.advisorModel)) {
    throw new Error(`${prefix}: "advisorModel" must be one of ${ADVISOR_MODELS.join(', ')}`);
  }
  // Per-job Code Mode (job-code-mode): closed enum, fails at load.
  if (j.codeMode !== undefined && !(CODE_MODE_SETTINGS as readonly unknown[]).includes(j.codeMode)) {
    throw new Error(`${prefix}: "codeMode" must be one of ${CODE_MODE_SETTINGS.join(', ')}`);
  }

  if (j.requiredPaths !== undefined && (!Array.isArray(j.requiredPaths) || j.requiredPaths.length > 32
    || j.requiredPaths.some(value => !validJobDependencyPath(value)))) {
    throw new InvalidRequiredPaths(`${prefix}: requiredPaths must be at most 32 safe project-relative paths`);
  }

  // Optional gate must be a string if present
  if (j.gate !== undefined && typeof j.gate !== 'string') {
    throw new Error(`${prefix}: "gate" must be a string (shell command) if provided, got ${typeof j.gate}`);
  }

  // telegramNotify — boolean or 'on-alert'
  if (j.telegramNotify !== undefined) {
    if (typeof j.telegramNotify !== 'boolean' && j.telegramNotify !== 'on-alert') {
      throw new Error(`${prefix}: "telegramNotify" must be true, false, or "on-alert" if provided, got "${j.telegramNotify}"`);
    }
  }

  // deliver (docs/specs/backup-email-sending.md): where a report goes. Script jobs have no report text.
  if (j.deliver !== undefined) {
    const d = j.deliver;
    if (!Array.isArray(d) || d.length === 0 || d.length > 2 || d.some((v) => v !== 'telegram' && v !== 'email') || new Set(d).size !== d.length) {
      throw new Error(`${prefix}: "deliver" must be a list of "telegram" and/or "email" if provided`);
    }
    if ((j.execute as Record<string, unknown> | undefined)?.type === 'script' && d.includes('email')) {
      throw new Error(`${prefix}: "deliver" with "email" is not available for script jobs (deliver-on-script-job): a script run has no report text to email`);
    }
  }

  // Machine scope — optional array of machine IDs or names
  if (j.machines !== undefined) {
    if (!Array.isArray(j.machines)) {
      throw new Error(`${prefix}: "machines" must be an array of machine IDs or names if provided`);
    }
    for (const m of j.machines) {
      if (typeof m !== 'string' || !m.trim()) {
        throw new Error(`${prefix}: "machines" entries must be non-empty strings`);
      }
    }
  }

  // Work weight (resource-aware placement §5) — optional
  if (j.workWeight !== undefined && j.workWeight !== 'light' && j.workWeight !== 'standard' && j.workWeight !== 'heavy') {
    throw new Error(`${prefix}: "workWeight" must be "light", "standard" or "heavy" if provided`);
  }

  // Grounding config — validate structure if present
  if (j.grounding !== undefined) {
    validateGrounding(j.grounding, prefix);
  }

  // CommonBlockers — validate structure if present
  if (j.commonBlockers !== undefined) {
    validateCommonBlockers(j.commonBlockers, prefix);
  }
}

/**
 * Validate grounding configuration structure.
 * Throws on invalid structure — if you're going to declare grounding, do it right.
 */
function validateGrounding(grounding: unknown, prefix: string): void {
  if (!grounding || typeof grounding !== 'object') {
    throw new Error(`${prefix}: "grounding" must be an object if provided`);
  }

  const g = grounding as Record<string, unknown>;

  if (typeof g.requiresIdentity !== 'boolean') {
    throw new Error(`${prefix}: grounding.requiresIdentity must be a boolean`);
  }

  if (g.processesExternalInput !== undefined && typeof g.processesExternalInput !== 'boolean') {
    throw new Error(`${prefix}: grounding.processesExternalInput must be a boolean if provided`);
  }

  if (g.contextFiles !== undefined) {
    if (!Array.isArray(g.contextFiles)) {
      throw new Error(`${prefix}: grounding.contextFiles must be an array of strings if provided`);
    }
    for (const f of g.contextFiles) {
      if (typeof f !== 'string' || !f.trim()) {
        throw new Error(`${prefix}: grounding.contextFiles entries must be non-empty strings`);
      }
    }
  }

  if (g.questions !== undefined) {
    if (!Array.isArray(g.questions)) {
      throw new Error(`${prefix}: grounding.questions must be an array of strings if provided`);
    }
    for (const q of g.questions) {
      if (typeof q !== 'string' || !q.trim()) {
        throw new Error(`${prefix}: grounding.questions entries must be non-empty strings`);
      }
    }
  }
}

/**
 * Validate commonBlockers configuration structure.
 * CommonBlockers are Record<string, CommonBlocker> — keyed object of pre-confirmed resolutions.
 */
export function validateCommonBlockers(blockers: unknown, prefix: string): void {
  if (!blockers || typeof blockers !== 'object' || Array.isArray(blockers)) {
    throw new Error(`${prefix}: "commonBlockers" must be a plain object (Record<string, CommonBlocker>) if provided`);
  }

  const b = blockers as Record<string, unknown>;
  const keys = Object.keys(b);

  if (keys.length > 20) {
    throw new Error(`${prefix}: "commonBlockers" has ${keys.length} entries, max is 20`);
  }

  for (const key of keys) {
    const entry = b[key];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`${prefix}: commonBlockers["${key}"] must be an object`);
    }

    const e = entry as Record<string, unknown>;

    // Required fields
    if (typeof e.description !== 'string' || !e.description.toString().trim()) {
      throw new Error(`${prefix}: commonBlockers["${key}"] "description" is required and must be a non-empty string`);
    }
    if (typeof e.resolution !== 'string' || !e.resolution.toString().trim()) {
      throw new Error(`${prefix}: commonBlockers["${key}"] "resolution" is required and must be a non-empty string`);
    }

    // Status (optional — defaults to 'confirmed' at runtime)
    if (e.status !== undefined) {
      const validStatuses = ['confirmed', 'pending', 'expired'];
      if (typeof e.status !== 'string' || !validStatuses.includes(e.status)) {
        throw new Error(`${prefix}: commonBlockers["${key}"] "status" must be one of ${validStatuses.join(', ')}, got "${e.status}"`);
      }
    }

    // Optional fields
    if (e.toolsNeeded !== undefined) {
      if (!Array.isArray(e.toolsNeeded)) {
        throw new Error(`${prefix}: commonBlockers["${key}"] "toolsNeeded" must be an array of strings if provided`);
      }
      for (const t of e.toolsNeeded) {
        if (typeof t !== 'string') {
          throw new Error(`${prefix}: commonBlockers["${key}"] "toolsNeeded" entries must be strings`);
        }
      }
    }

    if (e.credentials !== undefined) {
      if (typeof e.credentials !== 'string' && !Array.isArray(e.credentials)) {
        throw new Error(`${prefix}: commonBlockers["${key}"] "credentials" must be a string or array of strings if provided`);
      }
      if (Array.isArray(e.credentials)) {
        for (const c of e.credentials) {
          if (typeof c !== 'string') {
            throw new Error(`${prefix}: commonBlockers["${key}"] "credentials" entries must be strings`);
          }
        }
      }
    }

    if (e.addedFrom !== undefined && typeof e.addedFrom !== 'string') {
      throw new Error(`${prefix}: commonBlockers["${key}"] "addedFrom" must be a string if provided`);
    }

    if (e.addedAt !== undefined && typeof e.addedAt !== 'string') {
      throw new Error(`${prefix}: commonBlockers["${key}"] "addedAt" must be a string (ISO date) if provided`);
    }

    if (e.confirmedAt !== undefined && typeof e.confirmedAt !== 'string') {
      throw new Error(`${prefix}: commonBlockers["${key}"] "confirmedAt" must be a string (ISO date) if provided`);
    }

    if (e.expiresAt !== undefined && typeof e.expiresAt !== 'string') {
      throw new Error(`${prefix}: commonBlockers["${key}"] "expiresAt" must be a string (ISO date) if provided`);
    }

    if (e.lastUsedAt !== undefined && typeof e.lastUsedAt !== 'string') {
      throw new Error(`${prefix}: commonBlockers["${key}"] "lastUsedAt" must be a string (ISO date) if provided`);
    }

    if (e.successCount !== undefined && typeof e.successCount !== 'number') {
      throw new Error(`${prefix}: commonBlockers["${key}"] "successCount" must be a number if provided`);
    }
  }
}

/**
 * Audit loaded jobs for grounding configuration.
 * Emits warnings for jobs missing grounding — the "nudge" layer.
 * Exempt jobs (health-check, dispatch-check, etc.) are skipped silently, and so are
 * `script` jobs: the scheduler runs them directly, so no model is there to be grounded.
 */
function auditGrounding(jobs: JobDefinition[], emit: LoadEmit = LOUD_EMIT): void {
  const ungrounded: string[] = [];

  for (const job of jobs) {
    if (job.execute.type === 'script') continue;
    if (!job.enabled) continue;
    if (job.origin === 'instar' || (job.origin === undefined && GROUNDING_EXEMPT_SLUGS.has(job.slug))) continue;
    if (!job.grounding) {
      ungrounded.push(job.slug);
    }
  }

  if (ungrounded.length > 0) {
    emit.warn(
      `[JobLoader] Grounding audit: ${ungrounded.length} enabled job(s) lack grounding config: ${ungrounded.join(', ')}. ` +
      `Add a "grounding" field to declare identity and security requirements. ` +
      `Only jobs that start a model session are counted.`
    );
  }
}
