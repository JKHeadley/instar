/**
 * `instar reflect job <slug>` — Show execution journal for a job.
 * `instar reflect all` — Show execution journal summary for all jobs.
 * `instar reflect analyze <slug>` — Detect patterns across execution history.
 * `instar reflect analyze --all` — Detect patterns across all jobs.
 * `instar reflect consolidate` — Run full reflection cycle (analyze + propose + learn).
 * `instar reflect run <slug>` — Run LLM-powered per-job reflection.
 *
 * Part of Living Skills (PROP-229). Reads the execution journal and
 * outputs a formatted summary of what happened during recent job runs.
 */

import { configureClaudeChildAuth } from '../core/claudeChildAuth.js';
import pc from 'picocolors';
import { loadConfig } from '../core/Config.js';
import { ExecutionJournal } from '../core/ExecutionJournal.js';
import { JobReflector } from '../core/JobReflector.js';
import { PatternAnalyzer } from '../core/PatternAnalyzer.js';
import { ReflectionConsolidator } from '../core/ReflectionConsolidator.js';
import type { IntelligenceProvider } from '../core/types.js';
import type { IntelligenceFramework } from '../core/intelligenceProviderFactory.js';
import { CLAUDE_CODE_FRAMEWORK, PI_CLI_FRAMEWORK } from '../core/frameworkFacts.js';
import type { DetectedPattern, PatternReport } from '../core/PatternAnalyzer.js';
import { createRequire } from 'node:module';

// ESM module (package "type":"module" / tsconfig Node16): a bare CJS `require`
// is undefined and throws at runtime. Bind a real require via createRequire so
// the lazy load below is genuinely ESM-legal (mirrors NativeModuleHealer.ts).
const require = createRequire(import.meta.url);

interface ReflectJobOptions {
  dir?: string;
  days?: number;
  limit?: number;
  agent?: string;
}

interface ReflectAllOptions {
  dir?: string;
  days?: number;
  agent?: string;
}

interface AnalyzeOptions {
  dir?: string;
  days?: number;
  agent?: string;
  all?: boolean;
  proposals?: boolean;
  minRuns?: number;
}

interface ConsolidateOptions {
  dir?: string;
  days?: number;
  agent?: string;
  minRuns?: number;
  dryRun?: boolean;
}

export async function reflectJob(slug: string, opts: ReflectJobOptions): Promise<void> {
  const config = await loadConfig(opts.dir);
  const journal = new ExecutionJournal(config.stateDir);
  const days = opts.days || 30;
  const limit = opts.limit || 10;
  const agentId = opts.agent;

  const records = journal.read(slug, { agentId, days, limit });
  const stats = journal.stats(slug, { agentId, days });

  console.log();
  console.log(pc.bold(`Living Skills — ${slug}`));
  console.log(pc.dim(`Last ${days} days • ${stats.count} total runs`));

  if (stats.count === 0) {
    console.log(pc.yellow('\n  No execution records found.'));
    console.log(pc.dim('  Make sure livingSkills.enabled is set on this job.'));
    return;
  }

  console.log(
    pc.green(`  ✓ ${stats.successCount} success`) +
    (stats.failureCount > 0 ? pc.red(` • ✗ ${stats.failureCount} failed`) : '') +
    (stats.avgDurationMinutes != null ? pc.dim(` • avg ${stats.avgDurationMinutes}min`) : ''),
  );
  console.log();

  // Table header
  console.log(
    pc.dim('  Date       ') +
    pc.dim('Outcome  ') +
    pc.dim('Steps  ') +
    pc.dim('Deviations  ') +
    pc.dim('Duration'),
  );
  console.log(pc.dim('  ' + '─'.repeat(60)));

  for (const record of records) {
    const date = record.timestamp.slice(0, 10);
    const outcome = record.outcome === 'success'
      ? pc.green('✓ ok    ')
      : pc.red('✗ fail  ');
    const steps = String(record.actualSteps.length).padStart(3) + '   ';
    const devs = record.deviations.length > 0
      ? pc.yellow(String(record.deviations.length).padStart(5) + '       ')
      : pc.dim('    0       ');
    const duration = record.durationMinutes != null
      ? `${record.durationMinutes}min`
      : pc.dim('—');

    console.log(`  ${date}   ${outcome}${steps}${devs}${duration}`);

    // Show deviations inline if any
    for (const dev of record.deviations) {
      const icon = dev.type === 'addition' ? pc.green('+')
        : dev.type === 'omission' ? pc.red('-')
          : pc.yellow('~');
      console.log(pc.dim(`             ${icon} ${dev.type}: ${dev.step}`));
    }
  }

  console.log();
}

export async function reflectAll(opts: ReflectAllOptions): Promise<void> {
  const config = await loadConfig(opts.dir);
  const journal = new ExecutionJournal(config.stateDir);
  const days = opts.days || 30;
  const agentId = opts.agent;

  const jobs = journal.listJobs(agentId);

  console.log();
  console.log(pc.bold('Living Skills — All Jobs'));
  console.log(pc.dim(`Last ${days} days`));

  if (jobs.length === 0) {
    console.log(pc.yellow('\n  No execution journals found.'));
    console.log(pc.dim('  Enable livingSkills on your jobs to start tracking.'));
    return;
  }

  console.log();
  console.log(
    pc.dim('  Job'.padEnd(30)) +
    pc.dim('Runs  ') +
    pc.dim('Success  ') +
    pc.dim('Fail  ') +
    pc.dim('Avg Duration'),
  );
  console.log(pc.dim('  ' + '─'.repeat(60)));

  for (const slug of jobs) {
    const stats = journal.stats(slug, { agentId, days });
    if (stats.count === 0) continue;

    const name = slug.padEnd(26);
    const runs = String(stats.count).padStart(4) + '  ';
    const success = pc.green(String(stats.successCount).padStart(5) + '    ');
    const fail = stats.failureCount > 0
      ? pc.red(String(stats.failureCount).padStart(4) + '  ')
      : pc.dim('   0  ');
    const duration = stats.avgDurationMinutes != null
      ? `${stats.avgDurationMinutes}min`
      : pc.dim('—');

    console.log(`  ${name}${runs}${success}${fail}${duration}`);
  }

  console.log();
}

export async function analyzePatterns(slug: string | undefined, opts: AnalyzeOptions): Promise<void> {
  const config = await loadConfig(opts.dir);
  const journal = new ExecutionJournal(config.stateDir);
  const analyzer = new PatternAnalyzer(journal);
  const days = opts.days || 30;
  const agentId = opts.agent;
  const minRuns = opts.minRuns;

  const analyzerOpts = { days, agentId, minRuns };

  if (opts.all || !slug) {
    const reports = analyzer.analyzeAll(analyzerOpts);
    if (reports.length === 0) {
      console.log();
      console.log(pc.yellow('No execution journals found.'));
      console.log(pc.dim('Enable livingSkills on your jobs to start tracking.'));
      return;
    }
    for (const report of reports) {
      printPatternReport(report, opts.proposals);
    }
  } else {
    const report = analyzer.analyze(slug, analyzerOpts);
    printPatternReport(report, opts.proposals);
  }
}

function printPatternReport(report: PatternReport, showProposals?: boolean): void {
  console.log();
  console.log(pc.bold(`Pattern Analysis — ${report.jobSlug}`));
  console.log(pc.dim(`${report.runsAnalyzed} runs analyzed • last ${report.days} days`));

  if (report.runsAnalyzed === 0) {
    console.log(pc.yellow('\n  No execution records found.'));
    return;
  }

  // Summary line
  const parts: string[] = [
    `${report.summary.uniqueSteps} unique steps`,
    `${report.summary.definedSteps} defined`,
    report.summary.successRate != null
      ? `${Math.round(report.summary.successRate * 100)}% success`
      : 'success unavailable',
  ];
  if (report.summary.avgDurationMinutes != null) {
    parts.push(`avg ${report.summary.avgDurationMinutes}min`);
  }
  if (report.summary.durationTrend !== 'insufficient-data') {
    const trendIcon = report.summary.durationTrend === 'increasing' ? '↑'
      : report.summary.durationTrend === 'decreasing' ? '↓' : '→';
    parts.push(`trend ${trendIcon}`);
  }
  console.log(pc.dim(`  ${parts.join(' • ')}`));

  if (report.patterns.length === 0) {
    console.log(pc.green('\n  No significant patterns detected.'));
    return;
  }

  console.log();
  console.log(pc.dim(`  ${report.patterns.length} pattern(s) detected:`));
  console.log();

  for (const pattern of report.patterns) {
    printPattern(pattern);
  }

  if (showProposals) {
    const proposalAnalyzer = new PatternAnalyzer(new ExecutionJournal(report.jobSlug)); // Unused — toProposals is stateless
    const proposals = proposalAnalyzer.toProposals(report);
    if (proposals.length > 0) {
      console.log(pc.bold('  Evolution Proposals:'));
      console.log();
      for (const p of proposals) {
        console.log(`  ${pc.cyan('→')} ${p.title}`);
        console.log(pc.dim(`    type: ${p.type} • impact: ${p.impact} • effort: ${p.effort}`));
      }
      console.log();
    }
  }
}

function printPattern(pattern: DetectedPattern): void {
  const confColor = pattern.confidence === 'high' ? pc.red
    : pattern.confidence === 'medium' ? pc.yellow : pc.dim;
  const confBadge = confColor(`[${pattern.confidence}]`);

  const typeIcon: Record<string, string> = {
    'consistent-addition': pc.green('+'),
    'consistent-omission': pc.red('-'),
    'novel-addition': pc.cyan('★'),
    'duration-drift': pc.yellow('⏱'),
    'gate-ineffective': pc.red('⚠'),
  };

  const icon = typeIcon[pattern.type] || '•';
  console.log(`  ${icon} ${confBadge} ${pattern.description}`);
  console.log(pc.dim(`    → ${pattern.suggestion}`));
  console.log();
}

export async function consolidateReflection(opts: ConsolidateOptions): Promise<void> {
  const config = await loadConfig(opts.dir);
  const consolidator = new ReflectionConsolidator(config.stateDir);
  const dryRun = opts.dryRun || false;

  console.log();
  if (dryRun) {
    console.log(pc.yellow(pc.bold('Living Skills Consolidation (DRY RUN)')));
  } else {
    console.log(pc.bold('Living Skills Consolidation'));
  }

  const result = consolidator.consolidate({
    days: opts.days,
    agentId: opts.agent,
    minRuns: opts.minRuns,
    commit: !dryRun,
  });

  console.log(pc.dim(`${result.jobsAnalyzed} jobs • ${result.totalRunsAnalyzed} runs • ${result.patternsDetected} patterns`));
  console.log();

  if (result.patternsDetected === 0) {
    console.log(pc.green('  No patterns detected. All clear.'));
    console.log();
    return;
  }

  if (result.proposalsCreated.length > 0) {
    console.log(pc.bold(`  ${result.proposalsCreated.length} new proposal(s):`));
    for (const p of result.proposalsCreated) {
      console.log(`  ${pc.cyan('→')} ${p.id}: ${p.title}`);
      console.log(pc.dim(`    impact: ${p.impact} • effort: ${p.effort} • type: ${p.type}`));
    }
    console.log();
  }

  if (result.proposalsSkipped > 0) {
    console.log(pc.dim(`  ${result.proposalsSkipped} duplicate proposal(s) skipped`));
  }

  if (result.learningsCreated > 0) {
    console.log(pc.dim(`  ${result.learningsCreated} learning(s) recorded`));
  }

  // Per-job highlights
  const withHighlights = result.jobSummaries.filter(j => j.highlights.length > 0);
  if (withHighlights.length > 0) {
    console.log();
    console.log(pc.bold('  Job Highlights:'));
    for (const job of withHighlights) {
      console.log(`  ${pc.cyan(job.jobSlug)}:`);
      for (const h of job.highlights) {
        console.log(pc.dim(`    → ${h}`));
      }
    }
  }

  console.log();

  if (!dryRun) {
    console.log(pc.dim(`  Review proposals: instar evolve --list`));
    console.log(pc.dim(`  Approve: instar evolve --approve <id>`));
  }

  console.log();
}

interface ReflectRunOptions {
  dir?: string;
  days?: number;
  agent?: string;
  session?: string;
  model?: string;
  all?: boolean;
}

/**
 * Resolve an IntelligenceProvider from the environment.
 * Subscription path only — Rule 2 forbids direct Anthropic API.
 *
 * Honors INSTAR_FRAMEWORK so reflection jobs run through Codex when
 * the operator selected codex-cli. Falls back to the configured Claude
 * binary path when no framework override is set, preserving v0.x
 * behavior.
 */
/**
 * ROUND-22, seventh and eighth impersonation sites — found by sweeping for the
 * SHAPE after fixing it in `instar route`, rather than treating that one as the
 * last of its kind.
 *
 * The shape: `framework = frameworkFromEnv() ?? 'claude-code'` paired with
 * `binaryPath: config.sessions.claudePath`. On a grok-primary agent that field
 * holds the GROK binary (Config sets it from the configured framework, a
 * documented back-compat carry), so `instar reflect` labelled the provider
 * claude-code and pointed it at grok's binary — Claude's argv against grok's CLI,
 * with none of the grok lane's controls. The unconditional fallback below did the
 * same thing with no framework check at all.
 *
 * Fixed the way invariant 4 requires: the binary comes from
 * `resolveFrameworkBinaryPath`, the ONE shared fence, which refuses to hand any
 * framework's label another framework's path. The framework itself falls back to
 * the agent's OWN configured value before the historical default, so a
 * grok-primary agent reflects on grok instead of silently on Claude.
 */
function resolveIntelligence(
  claudePath?: string,
  sessions?: {
    framework?: IntelligenceFramework;
    frameworkBinaryPaths?: Partial<Record<IntelligenceFramework, string>>;
    frameworkDefaultModels?: Partial<Record<IntelligenceFramework, string>>;
  },
  enabledFrameworks?: ReadonlyArray<string>,
  agentFramework?: IntelligenceFramework,
): IntelligenceProvider | null {
  // Lazy require — keeps the unit-test surface focused.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { buildIntelligenceProvider, frameworkFromEnv } = require('../core/intelligenceProviderFactory.js');
  const { createCodexExecJsonConfigResolver } = require('../core/CodexCliIntelligenceProvider.js');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { resolveFrameworkBinaryPath } = require('../core/frameworkSessionLaunch.js');
  const framework = frameworkFromEnv() ?? sessions?.framework ?? 'claude-code';
  // The framework asked first is built exactly as before, on its fenced binary.
  // When it builds nothing (Antigravity by its terms, Grok by its pool, a missing
  // binary) or is a forbidden Claude, the server's own fallback candidates serve,
  // each built the way the server builds it (fallbackBinaryPath). The agent's OWN
  // engine decides widening, never INSTAR_FRAMEWORK.
  //
  // Subscription-path note (june15-headless-spawn-reroute, Class 8): a Claude build
  // here stays UNROUTED deliberately. `instar reflect` is a standalone CLI process:
  // no server boot, no adapter registration, no interactive pool to route into.
  // Every build goes THROUGH the factory (forkbomb-prevention-simple §P1), so it
  // inherits the host-wide spawn cap and the circuit breaker. ROUND-22 still holds:
  // Claude is only ever built on the fenced Claude binary, never another engine's path.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { resolveCliInternalProvider, internalFallbackNote, fallbackBinaryPath } = require('../core/internalCommandProvider.js');
  const fenced = (fw: IntelligenceFramework): string | undefined => resolveFrameworkBinaryPath({
    framework: fw,
    frameworkBinaryPaths: sessions?.frameworkBinaryPaths,
    claudePath,
    // The engine claudePath was built from (the loaded one, shell override included):
    // the fence trusts claudePath only when that engine is Claude.
    configuredFramework: sessions?.framework,
  }) ?? undefined;
  const result = resolveCliInternalProvider({
    primary: framework,
    agentFramework: agentFramework ?? sessions?.framework ?? CLAUDE_CODE_FRAMEWORK,
    enabledFrameworks,
    configuredPiModel: sessions?.frameworkDefaultModels?.[PI_CLI_FRAMEWORK] ?? null,
    build: (fw: IntelligenceFramework, o: { fallback: boolean; piModel?: string }) => buildIntelligenceProvider({
      framework: fw,
      binaryPath: o.fallback ? fallbackBinaryPath(fw, fenced(CLAUDE_CODE_FRAMEWORK)) : fenced(fw),
      // codex exec-json kill-switch — `instar reflect` runs in the project dir,
      // so the resolver's default cwd-relative config path is correct here.
      resolveExecJson: createCodexExecJsonConfigResolver(),
      ...(o.piModel ? { piModel: o.piModel } : {}),
    }),
  });
  const note = internalFallbackNote(framework, result);
  if (note) console.log(pc.dim(`  ${note}`));
  return result.provider;
}

export async function runReflection(slug: string | undefined, opts: ReflectRunOptions): Promise<void> {
  const config = await loadConfig(opts.dir);

  // Resolve intelligence provider
  configureClaudeChildAuth(() => (config.sessions?.claudeChildAuth?.enabled === false ? undefined : config.sessions?.anthropicApiKey), () => config.sessions?.anthropicBaseUrl);
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { agentFrameworkAsServerSees } = require('../core/internalCommandProvider.js');
  const agentFramework: IntelligenceFramework = agentFrameworkAsServerSees({ stateDir: config.stateDir, enabledFrameworks: config.enabledFrameworks, loaded: config.sessions?.framework });
  const intelligence = resolveIntelligence(config.sessions?.claudePath, config.sessions, config.enabledFrameworks, agentFramework);
  if (!intelligence) {
    console.log();
    console.log(pc.red('No LLM provider available for reflection.'));
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { noInternalProviderMessage, messageFramework } = require('../core/internalCommandProvider.js');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { frameworkFromEnv } = require('../core/intelligenceProviderFactory.js');
    // The same engine resolveIntelligence asked first, so the message names what was tried.
    const asked = frameworkFromEnv() ?? config.sessions?.framework ?? CLAUDE_CODE_FRAMEWORK;
    console.log(pc.dim(`  ${noInternalProviderMessage(messageFramework(asked, agentFramework, config.enabledFrameworks))}`));
    return;
  }

  const model = (opts.model as 'fast' | 'balanced' | 'capable') || 'capable';
  const reflector = new JobReflector({
    stateDir: config.stateDir,
    intelligence,
    model,
    agentId: opts.agent,
  });

  console.log();
  console.log(pc.bold('Living Skills — LLM Reflection'));
  console.log(pc.dim(`Model: ${model}`));
  console.log();

  if (opts.all || !slug) {
    const insights = await reflector.reflectAll({ days: opts.days });
    if (insights.length === 0) {
      console.log(pc.yellow('  No reflections generated.'));
      console.log(pc.dim('  Check that jobs have execution journal data.'));
      return;
    }
    for (const insight of insights) {
      console.log(reflector.formatInsight(insight));
      console.log();
      console.log(pc.dim('─'.repeat(60)));
      console.log();
    }
  } else {
    const insight = await reflector.reflect(slug, {
      sessionId: opts.session,
      days: opts.days,
    });
    if (!insight) {
      console.log(pc.yellow(`  No reflection generated for "${slug}".`));
      console.log(pc.dim('  Check that the job has execution journal data.'));
      return;
    }
    console.log(reflector.formatInsight(insight));
    console.log();
  }
}
