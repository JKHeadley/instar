/**
 * LLM benchmark-coverage ratchet (INSTAR-Bench v2 spec §6, ratchet #2;
 * operator directive 2026-07-02, topic 29723).
 *
 * Guarantees, structurally:
 *   1. EVERY LLM component in COMPONENT_CATEGORY has a bench-coverage entry —
 *      adding an LLM callsite without deciding its benchmark story fails CI
 *      with instructions (Structure > Willpower).
 *   2. The PENDING set is pinned SHRINK-ONLY — entries may graduate to
 *      covered, never multiply silently.
 *   3. The EXEMPT set is pinned shrink-only AND each exemption argues a real
 *      reason (>= 40 chars — a lazy "n/a" is refused).
 *
 * Companion: componentCategories-evaluate-coverage keeps COMPONENT_CATEGORY
 * exhaustive over .evaluate() callsites; this test extends that chain to
 * benchmark coverage. Together: new LLM call → must join the category map →
 * must have a bench-coverage decision.
 */
import { describe, it, expect } from 'vitest';
import { COMPONENT_CATEGORY } from '../../src/core/componentCategories.js';
import { LLM_BENCH_COVERAGE } from '../../src/data/llmBenchCoverage.js';

// ── Pinned baselines (2026-07-02). SHRINK-ONLY: graduating an entry to
// covered removes it here; ADDING a name means you are shipping a new LLM
// component without bench coverage — author its bench task instead, or argue
// a real exemption in the map (both are visible, reviewed acts). ──
const PENDING_BASELINE = [
  // Wave-3 only — the wave-2 set graduated to covered/exempt on 2026-07-02
  // (INSTAR-Bench v2 wave-2 authoring: 19 task batteries + 5 argued exemptions).
  'AttributionJudge', 'OrgPolicyJudge', 'AlignmentReviewer', 'CartographerSweep', 'ContextualEvaluator', 'DiscoveryEvaluator',
  'JobReflector', 'LLMConflictResolver', 'PipeSessionSpawner',
  'intent-alignment', // User Intent Alignment judges (docs/specs/user-intent-alignment.md): bench task to author
  'PreCompactionFlush', 'RelationshipManager',
  // spec-approval-constitution-check (Echo Bugs topic 10000002750, 2026-11-15): the B24 Work Board card judge.
  // Low volume (agent card writes only); its verdict is graded by its route and contract tests until a
  // bench battery is authored in the research tree, which does not live in this repo.
  'WorkBoardSpecApprovalJudge',
  'AnsweredBeforeJudge', // has the owner already answered what a reply asks; a hint only, graded by its own two-sided tests until a bench battery lands
  'StandingDecisionJudge', // Private replay and parser fixtures until a dedicated benchmark is available.
  'OwnerPermissionAnswerJudge', // does a typed answer clearly approve the list it answers; unsure = no; graded by its own two-sided tests until a bench battery lands
  'DesignWorkClassifier', // frontier-design-review-standard §2 spawn classifier (2026-11-17); graded by its agreement with a design-model reading of sampled briefs at each rung
  // context-budget-layered-summaries §6.5 (Phase 1 S8, 2026-11-10): chunk/C2 summaries over an archived span;
  // graded by the Phase 2 fold probes until a bench task lands.
  'InboxCatchUp',
  'FirstServiceOffers', // names services a message asks for; its answers are checked by its own tests until a bench task lands
  'ContextLayerChunk',
  // context-budget-layered-summaries §6 row H3 (Phase 1 S9, 2026-11-10): the long-term view from chunk/C2 summaries.
  'ContextLayerH3',
  // context-budget Phase 2 practice folds: pending a bench task.
  'FoldAudit',
  'FoldProbe',
  'SelfKnowledgeTree', 'GoalPriorityExtractor',
  'StandardsConformanceReviewer',
  'TopicSummarizer', 'TreeSynthesis', 'TreeTriage', 'a2a-checkin',
  'completion-claim-verify', 'correction-class-review', 'crossModelReviewer',
  'mentor-stage-b', 'openConversationBrief',
  // feedback-triage-and-execution Phase 1 (2026-10-08): operator-approved per-deployment triage authority and its
  // cross-family second opinion; graded triage-side (weekly cross-family sample + recurrence) until a bench task lands.
  'FeedbackTriageArbiter', 'FeedbackTriageSecondOpinion',
  // ecosystem-idea-pipeline (2026-11-01): advisory review graded by its monthly audit and adoption predictions.
  'EcosystemIdeaReview',
  // machine-self-maintenance Part E (CMT-1202): dry-run wedge proposal; the spec requires a 30-fixture benchmark before restart-now graduates.
  'MachineWedgeJudge',
  // machine-self-maintenance Part C: whether the owner's words allow restarts by itself; about one reading a week, and it can only refuse.
  'RestartGrantReader',
  'WrittenProjectChoice',
  // job-cost-reduction §5.6.5 (2026-10-26): the daily script-job review; graded by its must-flag canary until a bench task lands.
  'ScriptJobSupervisor',
  'JobTriageBackupCheck', // outage-only sampled classifier pending a dedicated bench task
  'ChiefOfStaffLoop', // chief-of-staff-topic.md §2.5 verdict judge; graded by its decision-quality seam until a bench battery lands
  // skill-learning-sentinel slice 1 (2026-11-06): shadow-only arbiter/drafter + cross-family reviewer; graded by the
  // rung-1 operator sample (agree/disagree taps on proposals) until a bench task lands.
  'skillLearning.drafter', 'skillLearning.reviewer',
  // conversation-graph-suggestions (2026-11-11): advice-only grouping proposals; graded by the owner's Accept/Reject taps until a bench task lands.
  'ConversationGraphSuggestions',
  // project-momentum-registry-additions §4.2 (S3, 2026-11-28): signal-only change check over the project's own topic; it can only
  // ask the judge to look sooner. Graded by its decision-quality seam (DP_MOMENTUM_WAIT_CHECK) against the later wait-judgment
  // and the §10 replay on a throwaway agent, until a bench battery lands in the research tree. Off by default.
  'momentum-wait-check',
  // project-momentum §5 (S4, 2026-11-28): the judge's wait/acceptance/done rulings; graded by DP_MOMENTUM_WAIT_JUDGMENT /
  // DP_MOMENTUM_DONE_JUDGMENT against later outcomes and the §10 replay until a bench battery lands. Off by default.
  'momentum-judge',
  // project-momentum §2 (S8, 2026-11-28): the daily priority suggestions; graded by the owner's own verdict on each suggestion
  // (priority-suggestion-verdict records) until a bench battery lands. A suggestion never sets a priority. Off by default.
  'momentum-priority',
  // Project Momentum S11 (2026-12-04): four purpose-review calls are queued for real bench tasks in the
  // separate bench harness. Until those tasks exist, the owner-correction, paired-prototype and fixed-floor
  // evidence can inform later review; no benchmark battery or per-point outcome grade is claimed here.
  'purpose-records', 'purpose-daily', 'purpose-window', 'purpose-self-review',
  'ConversationSilenceJudge', // never-silent-conversation §3.7: its benchmark IS the held-out pane corpus that gates its actions (tracked CMT-1781); actions ship off until then
].sort();

const EXEMPT_BASELINE = [
  'JobAnomalyNarrator', // job-cost-reduction §5.4: wording-only beside a verbatim evidence block; decides nothing
  'InteractivePoolCanaryJudge',
  // HubIntentClassifier (2026-07-04): ships its OWN dedicated discrimination
  // benchmark (tests/unit/hub-intent-discrimination.test.ts — deterministic
  // corpus + opt-in INSTAR_LIVE_HUB_INTENT real-model accuracy, the graduation
  // gate). Same rationale as InteractivePoolCanaryJudge: the co-located
  // benchmark IS the benchmark; a generic harness task would re-test it less
  // precisely. Argued in src/data/llmBenchCoverage.ts.
  'HubIntentClassifier',
  // Wave-2 argued exemptions (2026-07-02) — each argues a real reason in
  // src/data/llmBenchCoverage.ts; evidence trail in the bench harness's
  // tasks-wave2/SKIPPED.md (grep-verified delegation/alias/unwired claims).
  'IntegrationGate', 'CoherenceGate', 'AutoApprover', 'InputDetector', 'PromiseBeacon',
  // DashboardInsightEngine (2026-07-09): awareness-only dashboard read surface
  // (docs/specs/dashboard-live-insights.md). Its LLM insight is never a gate and
  // always degrades to a deterministic per-page one-liner floor, so its LLM
  // quality is not safety-load-bearing. NOT in LLM_ROUTING_NATURE (cite-the-bench
  // forbids a nature row for an exempt component); it rides the shared router's
  // fast tier. Argued in src/data/llmBenchCoverage.ts.
  'DashboardInsightEngine',
].sort();

describe('llm-bench-coverage ratchet', () => {
  it('every COMPONENT_CATEGORY key has a bench-coverage entry (new LLM components must decide their benchmark story)', () => {
    const missing = Object.keys(COMPONENT_CATEGORY).filter((k) => !(k in LLM_BENCH_COVERAGE));
    expect(
      missing,
      `LLM component(s) without a bench-coverage decision: ${missing.join(', ')}.\n` +
        'Add each to src/data/llmBenchCoverage.ts as { task } (author the bench task), ' +
        '{ pending } (ALSO add it to the pinned baseline in this test — a visible act), ' +
        'or { exempt } with a real argument. INSTAR-BENCH-V2-SPEC §6.',
    ).toEqual([]);
  });

  it('no dangling coverage entries (map keys must exist in COMPONENT_CATEGORY)', () => {
    const dangling = Object.keys(LLM_BENCH_COVERAGE).filter((k) => !(k in COMPONENT_CATEGORY));
    expect(dangling, `coverage entries for unknown components: ${dangling.join(', ')}`).toEqual([]);
  });

  it('the pending set is pinned (shrink-only ratchet)', () => {
    const pending = Object.entries(LLM_BENCH_COVERAGE)
      .filter(([, v]) => 'pending' in v)
      .map(([k]) => k)
      .sort();
    // Shrink-only: every current pending entry must be in the baseline
    // (graduating removes from BOTH; adding to pending requires editing the
    // baseline here — the reviewed act the ratchet exists to force).
    const added = pending.filter((k) => !PENDING_BASELINE.includes(k));
    expect(added, `NEW pending entries (author bench tasks instead): ${added.join(', ')}`).toEqual([]);
  });

  it('the exempt set is pinned and every exemption argues a real reason', () => {
    const exempts = Object.entries(LLM_BENCH_COVERAGE).filter(([, v]) => 'exempt' in v);
    const names = exempts.map(([k]) => k).sort();
    const added = names.filter((k) => !EXEMPT_BASELINE.includes(k));
    expect(added, `NEW exemptions (must be argued AND pinned here): ${added.join(', ')}`).toEqual([]);
    for (const [k, v] of exempts) {
      expect(
        ('exempt' in v ? v.exempt : '').length,
        `${k}: exemption reason must be a real argument (>= 40 chars)`,
      ).toBeGreaterThanOrEqual(40);
    }
  });

  it('covered entries carry non-empty task ids', () => {
    for (const [k, v] of Object.entries(LLM_BENCH_COVERAGE)) {
      if ('task' in v) expect(v.task.length, `${k}: empty task id`).toBeGreaterThan(0);
    }
  });

  it('Wave-1 critical components are covered (regression pin — these may never slide back to pending)', () => {
    for (const critical of [
      'MessageSentinel', 'MessagingToneGate', 'CompletionEvaluator',
      'ExternalOperationGate', 'LLMSanitizer', 'WarrantsReplyGate',
      'InputClassifier', 'Usher', 'correction-learning', 'CoherenceReviewer',
    ]) {
      const v = LLM_BENCH_COVERAGE[critical];
      expect(v && 'task' in v, `${critical} must stay bench-covered`).toBe(true);
    }
  });
});
