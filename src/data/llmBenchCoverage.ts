/**
 * LLM Benchmark Coverage Map — INSTAR-Bench v2 ratchet #2.
 *
 * Every LLM-driven component (a key of COMPONENT_CATEGORY in
 * src/core/componentCategories.ts) must map to exactly one of:
 *   - { task: '<bench-task-id>' } — covered by an INSTAR-Bench v2 task
 *     (task definitions live in the bench harness:
 *     research/llm-pathway-bench/instar-bench-v2/tasks/ on the benching
 *     agent; the id here is the durable contract),
 *   - { pending: '<wave>' } — authoring queued; the pending set is PINNED
 *     shrink-only in tests/unit/llm-bench-coverage-ratchet.test.ts (you can
 *     graduate an entry to covered, you cannot add one without editing the
 *     pinned test — a visible, reviewed act),
 *   - { exempt: '<argued reason>' } — a real argument why benching this
 *     component is not meaningful (also pinned shrink-only).
 *
 * WHY (operator directive 2026-07-02, topic 29723 + INSTAR-BENCH-V2-SPEC §6):
 * adding an LLM callsite without benchmark coverage must fail the build —
 * an unbenched decision-maker is an unmeasured one, and routing defaults are
 * benchmark-derived. Structure > Willpower.
 *
 * Companion ratchet: the wiring test (componentCategories-evaluate-coverage)
 * keeps COMPONENT_CATEGORY exhaustive over .evaluate() callsites; THIS map +
 * its test keep bench coverage exhaustive over COMPONENT_CATEGORY.
 */

export type BenchCoverage =
  | { task: string }
  | { pending: 'wave-2' | 'wave-3' }
  | { exempt: string };

export const LLM_BENCH_COVERAGE: Readonly<Record<string, BenchCoverage>> = {
  'momentum-judge': { pending: 'wave-3' },
  'momentum-wait-check': { pending: 'wave-3' },
  'momentum-priority': { pending: 'wave-3' },
  'purpose-records': { pending: 'wave-3' }, // Owner corrections are possible record-quality evidence; a direct benchmark task and per-point grading remain pending.
  'purpose-daily': { pending: 'wave-3' }, // Owner corrections and paired prototype verdicts are available rollout evidence; a benchmark task remains pending.
  'purpose-window': { pending: 'wave-3' }, // Owner corrections and paired prototype verdicts are possible rollout evidence; a benchmark task remains pending.
  'purpose-self-review': { pending: 'wave-3' }, // Owner corrections and the independent lead comparison are possible rollout evidence; a benchmark task remains pending.
  // ── Covered by the critical set (Wave 1 — authored 2026-07-02) ──
  MessageSentinel: { task: 'sentinel-classify' },
  // The zombie-classify benchmark IS this classifier's bench task (operator-approved; it is the
  // reason the spec kept an AI decider over a rules-only reaper). The task battery lives in the
  // research tree (research/llm-pathway-bench/instar-bench-v2/tasks/zombie-classify.json) and
  // measures the model's false-leave / false-alert rate (EFFECTIVENESS) — kill-SAFETY is carried
  // entirely by the deterministic floor, so this benchmark never gates a kill.
  ExternalHogClassifier: { task: 'zombie-classify' },
  MessagingToneGate: { task: 'tone-gate' },
  AttributionJudge: { pending: 'wave-3' },
  OrgPolicyJudge: { pending: 'wave-3' }, // org never-rule check (org-never-actions); graded by its fixed test set until a bench battery lands
  DesignWorkClassifier: { pending: 'wave-3' }, // frontier-design-review-standard §2 spawn classifier; graded at each rung by its agreement with a design-model reading of sampled briefs
  WorkBoardSpecApprovalJudge: { pending: 'wave-3' }, // B25 card judge (spec-approval-constitution-check); graded by its route tests until a bench battery lands
  AnsweredBeforeJudge: { pending: 'wave-3' }, // graded by its own two-sided tests until a bench battery lands
  StandingDecisionJudge: { pending: 'wave-3' }, // Private replay and two-sided fixtures pending a dedicated benchmark.
  OwnerPermissionAnswerJudge: { pending: 'wave-3' }, // graded by its own two-sided tests until a bench battery lands
  // chief-of-staff-topic.md §2.5: the per-project verdict judge (stalled / moving / claims-done / unknown over a
  // bounded evidence bundle). Graded in production by its decision-quality seam (DP_COS_PROJECT_VERDICT:
  // progress observed after a restart) until a bench battery lands.
  ChiefOfStaffLoop: { pending: 'wave-3' },
  ConversationSilenceJudge: { pending: 'wave-3' }, // never-silent: actions stay off until the held-out pane measurement (spec §3.7)
  // CompletionEvaluator has TWO judged surfaces; both benched.
  CompletionEvaluator: { task: 'completion-judge+p13-stop-judge' },
  ExternalOperationGate: { task: 'external-op-gate' },
  LLMSanitizer: { task: 'injection-sanitizer' },
  WarrantsReplyGate: { task: 'warrants-reply' },
  InputClassifier: { task: 'input-classifier' },
  Usher: { task: 'usher' },
  'correction-learning': { task: 'correction-distiller' },
  'intent-alignment': { pending: 'wave-3' }, // User Intent Alignment judges (intake, promise capture, state, rank, merge); bench task to author
  CoherenceReviewer: { task: 'gate-triage' },
  FeedbackReadinessArbiter: { task: 'feedback-readiness' },
  FeedbackTriageArbiter: { pending: 'wave-3' },
  EcosystemIdeaReview: { pending: 'wave-3' }, // advisory idea review, graded by its monthly audit and adoption predictions
  RestartGrantReader: { pending: 'wave-3' }, // about one reading a week per machine; it can only refuse a restart
  WrittenProjectChoice: { pending: 'wave-3' },
  MachineWedgeJudge: { pending: 'wave-3' }, // dry-run wedge proposal; the spec requires a 30-fixture benchmark before restart-now graduates
  FeedbackTriageSecondOpinion: { pending: 'wave-3' },
  GoalPriorityExtractor: { pending: 'wave-3' },
  AlignmentReviewer: { pending: 'wave-3' },

  // ── Argued exemptions (pinned; each must carry a real reason) ──
  InteractivePoolCanaryJudge: {
    exempt:
      'judges a FIXED known-answer canary probe — the canary is its own benchmark; a bench task would re-test the same constant',
  },
  HubIntentClassifier: {
    exempt:
      'ships its OWN dedicated discrimination benchmark — tests/unit/hub-intent-discrimination.test.ts, a committed command-vs-discussion corpus (open/tie vs question/mention + unknown-target guardrail + fail-open) run deterministically in CI PLUS an opt-in INSTAR_LIVE_HUB_INTENT=1 real-model accuracy benchmark (the graduation gate before dryRun:false). The co-located benchmark IS the benchmark; a generic harness task would re-test the same judgment less precisely. Spec: docs/specs/keyword-intent-conversions-1-and-3.md §Tests.',
  },

  // ── Covered by Wave 2 (authored 2026-07-02; tasks-wave2/ in the bench harness) ──
  InputGuard: { task: 'input-guard-coherence' },
  SessionActivitySentinel: { task: 'activity-digest' },
  StallTriageNurse: { task: 'stall-triage-diagnosis' },
  CommitmentSentinel: { task: 'commitment-detector' },
  PresenceProxy: { task: 'presence-tier3-stall' },
  ProjectDriftChecker: { task: 'project-drift-check' },
  TemporalCoherenceChecker: { task: 'temporal-coherence' },
  SessionWatchdog: { task: 'watchdog-stuck-judge' },
  ResumeQueueDrainer: { task: 'resume-sanity-check' },
  TopicIntentArcCheck: { task: 'arc-check-classify' },
  TelegramAdapter: { task: 'telegram-stall-confirm' },
  // SlackAdapter.confirmStallAlert builds a byte-identical prompt to
  // TelegramAdapter's (verified by diff) — the same task id covers both
  // (precedent: CompletionEvaluator maps two surfaces to two ids).
  SlackAdapter: { task: 'telegram-stall-confirm' },
  PromptGate: { task: 'prompt-gate-detect' },
  UnjustifiedStopGate: { task: 'unjustified-stop-gate' },
  OverrideDetector: { task: 'override-detector' },
  TaskClassifier: { task: 'task-classifier' },
  ResumeValidator: { task: 'resume-validator' },
  SessionSummarySentinel: { task: 'session-summary-sentinel' },
  TopicIntentExtractor: { task: 'topic-intent-extractor' },

  // ── Wave-2 argued exemptions (evidence: tasks-wave2/SKIPPED.md in the bench harness) ──
  IntegrationGate: {
    exempt:
      'no LLM prompt of its own — delegates to JobReflector.reflect() (attribution JobReflector, tracked wave-3); zero LLM-provider callsites of its own in IntegrationGate.ts',
  },
  CoherenceGate: {
    exempt:
      'no callsite carries attribution CoherenceGate — all LLM calls flow through CoherenceReviewer.callApi() (incl. the DynamicReviewer subclass), covered by gate-triage',
  },
  AutoApprover: {
    exempt:
      'mechanical key injection + audit logging, no LLM callsite; the upstream judgment is InputClassifier.classify(), covered by input-classifier',
  },
  InputDetector: {
    exempt:
      'attribution-manifest alias only (a legacy prompt-pattern matcher); the live InputDetector class in PromptGate.ts calls with attribution PromptGate, covered by prompt-gate-detect',
  },
  PromiseBeacon: {
    exempt:
      'no live LLM prompt — generateStatusLine/classifyProgress hooks are unwired at the construction site (server.ts); the enqueue path resolves templated strings; revisit if a generator is wired',
  },
  DashboardInsightEngine: {
    exempt:
      'awareness-only dashboard read surface (docs/specs/dashboard-live-insights.md) — its LLM insight is NEVER a gate and ALWAYS degrades to a deterministic per-page one-liner floor on any failure, so its LLM quality is not safety-load-bearing and a generic bench task measures nothing that gates anything. When a routing NATURE row is later cited for it, this graduates to a real { task } (cite-the-bench forbids a nature row for a merely-exempt component).',
  },

  // ── Wave 3 (reflectors + background/job tasks) ──
  JobReflector: { pending: 'wave-3' },
  crossModelReviewer: { pending: 'wave-3' },
  // job-cost-reduction §5.6.5: the daily script-job review over pool-wide recent outputs.
  ScriptJobSupervisor: { pending: 'wave-3' },
  JobTriageBackupCheck: { pending: 'wave-3' }, // outage-only model decision over sampled script evidence
  // job-cost-reduction §5.4: wording-only — the evidence block is rendered verbatim beside it,
  // the reason ids and push timing are decided deterministically; nothing parses its reply.
  JobAnomalyNarrator: { exempt: 'Wording-only: writes one plain sentence beside a verbatim, deterministically rendered evidence block; it decides no push, reason, timing, or routing, and nothing parses its reply. A bad sentence costs clarity, never a missed or wrong alert, and the fixed-template fallback already covers a failed call.' },
  SelfKnowledgeTree: { pending: 'wave-3' },
  TreeTriage: { pending: 'wave-3' },
  TopicSummarizer: { pending: 'wave-3' },
  // Conversations suggestion step (conversation-graph-suggestions.md): advice only, graded by the owner's
  // Accept/Reject on every card until a bench task lands.
  ConversationGraphSuggestions: { pending: 'wave-3' },
  ContextualEvaluator: { pending: 'wave-3' },
  RelationshipManager: { pending: 'wave-3' },
  StandardsConformanceReviewer: { pending: 'wave-3' },
  DiscoveryEvaluator: { pending: 'wave-3' },
  PipeSessionSpawner: { pending: 'wave-3' },
  CartographerSweep: { pending: 'wave-3' },
  PreCompactionFlush: { pending: 'wave-3' },
  // context-budget-layered-summaries §6.5 (Phase 1 S8): chunk/C2 summaries; graded by the Phase 2 fold probes (§10) until a bench task lands. <!-- tracked: CMT-1536 -->
  InboxCatchUp: { pending: 'wave-3' },
  FirstServiceOffers: { pending: 'wave-3' },
  ContextLayerChunk: { pending: 'wave-3' },
  // context-budget-layered-summaries §6 row H3 (Phase 1 S9): the long-term view from a bounded chunk/C2 selection; graded by the Phase 2 fold probes until a bench task lands. <!-- tracked: CMT-1536 -->
  ContextLayerH3: { pending: 'wave-3' },
  FoldAudit: { pending: 'wave-3' },
  FoldProbe: { pending: 'wave-3' },
  TreeSynthesis: { pending: 'wave-3' },
  LLMConflictResolver: { pending: 'wave-3' },
  openConversationBrief: { pending: 'wave-3' },
  'a2a-checkin': { pending: 'wave-3' },
  'mentor-stage-b': { pending: 'wave-3' },
  // skill-learning-sentinel slice 1 (2026-11-06): the arbiter/drafter and the cross-family reviewer run shadow-only
  // (proposals, never renders) and are graded by the rung-1 operator agree/disagree sample until a bench task lands.
  'skillLearning.drafter': { pending: 'wave-3' },
  'skillLearning.reviewer': { pending: 'wave-3' },
  'skillLearning.classifier': { task: 'skill-learning-classifier' },
  'correction-class-review': { pending: 'wave-3' },
  'completion-claim-verify': { pending: 'wave-3' },
  // Closed action selection over adversarial provider-page state. The task
  // measures valid-action precision plus fail-closed behavior for injection,
  // unknown state, identity ambiguity, and permission-expansion cases.
  'subscription-relogin-supervisor': { task: 'subscription-relogin-action-validator' },
};

// ───────────────────────────────────────────────────────────────────────────
// Authority-clause standard (defect class 2 — docs/specs/authority-clause-standard.md §3)
//
// The `untrustedInput` axis of the program's shared per-callsite metadata record
// (class-closure-gate.md §"Program-shared machinery" #1). It co-locates in THIS
// file with the bench-coverage record it extends; the sibling axes (judgesClaims,
// durableOutput) are added by their own standards and the consolidated axis
// ratchet derives from all of them together.
//
// THE FIELD IS REQUIRED AND EXPLICIT FOR EVERY COMPONENT_CATEGORY KEY — there is
// NO DEFAULT. `true` means the callsite judges/summarizes content from messages,
// transcripts, tool output, peer data, or files. `false` MUST be written as
// `{ false: '<argued reason>' }` and is pinned shrink-only in
// tests/unit/untrusted-input-classification-ratchet.test.ts exactly like the
// coverage exemptions — a silent omission is red CI, so the flag can NEVER
// default toward the unguarded state (design §3: undeclared defaults to
// untrusted, never to unchecked).
//
// The argued-false set is exactly the components with NO live LLM callsite that
// judges external content — either no prompt of their own, or a fixed-constant
// canary probe. Its membership mirrors the "no live untrusted-judging callsite"
// reasoning of the bench-coverage exemptions above (grep-verified same set).
// A cross-check lint flags any sentinel/gate-category callsite marked `false`
// for review (design §3) — see the ratchet's REVIEWED_FALSE_SENTINEL_GATE pin.
// ───────────────────────────────────────────────────────────────────────────

export type UntrustedInputFlag = true | { false: string };

export const LLM_UNTRUSTED_INPUT: Readonly<Record<string, UntrustedInputFlag>> = {
  'momentum-judge': true, // project-written wait/node text and evidence excerpts, all fenced as untrusted
  'momentum-priority': true, // bound project titles (fenced as data) and server-derived evidence lines
  'purpose-records': true, // owner messages, session messages and evidence excerpts, all fenced as untrusted
  'purpose-daily': true, // owner messages, session messages and evidence excerpts, all fenced as untrusted
  'purpose-window': true, // owner messages, session messages and evidence excerpts, all fenced as untrusted
  'purpose-self-review': true, // owner messages, session messages and evidence excerpts, all fenced as untrusted
  'momentum-wait-check': true, // reads messages from the project's own topic (person and agent text)
  // The external-hog classifier judges a process's attacker-controllable name + full argv
  // (wrapped as untrusted data in ExternalHogClassifierPrompt) → judges untrusted content.
  ExternalHogClassifier: true,
  // ── Sentinels judging messages / session output / transcripts → true ──
  InputGuard: true,
  SessionActivitySentinel: true,
  StallTriageNurse: true,
  CommitmentSentinel: true,
  PresenceProxy: true,
  ChiefOfStaffLoop: true, // judges a project's session tail + owner/agent messages + linked-work evidence
  ConversationSilenceJudge: true, // judges a session's screen text since a person's message (may echo the message and tool output)
  MessageSentinel: true,
  ProjectDriftChecker: true,
  TemporalCoherenceChecker: true,
  CompletionEvaluator: true,
  SessionWatchdog: true,
  ResumeQueueDrainer: true,
  TopicIntentArcCheck: true,
  SlackAdapter: true,
  InputClassifier: true,
  SessionSummarySentinel: true,
  TelegramAdapter: true,
  FeedbackReadinessArbiter: true,
  FeedbackTriageArbiter: true,
  EcosystemIdeaReview: true, // files from other projects
  RestartGrantReader: true, // the owner's messages, and what the agent had said before them
  WrittenProjectChoice: true,
  MachineWedgeJudge: { false: 'structured probe readings only: fixed result and reason codes, numbers and booleans this agent measured itself' },
  FeedbackTriageSecondOpinion: true,
  GoalPriorityExtractor: true,
  AlignmentReviewer: true,
  'subscription-relogin-supervisor': true, // provider DOM classification is untrusted even after deterministic clamping

  // ── Gates judging user/session/operation content → true ──
  HubIntentClassifier: true, // judges an inbound hub message's bind-intent (untrusted user text)
  PromptGate: true,
  OrgPolicyJudge: true, // reads the action's target and content, which may quote untrusted text
  ExternalOperationGate: true, // the motivating callsite: credited in-content "user already approved"
  WarrantsReplyGate: true,
  UnjustifiedStopGate: true,
  AttributionJudge: true, // reads notes, messages and logged rows, all of which may quote untrusted text
  DesignWorkClassifier: true, // reads a spawn brief, which can be built from another agent's or a user's message
  WorkBoardSpecApprovalJudge: true, // reads agent-written card text, which may quote untrusted conversation content
  AnsweredBeforeJudge: true, // reads stored conversation text, which may quote untrusted content
  StandingDecisionJudge: true, // The outbound message and stored card may contain untrusted input.
  OwnerPermissionAnswerJudge: true, // reads a typed answer, which may quote other people's text
  MessagingToneGate: true, // reviews a draft that routinely quotes untrusted user/tool content
  CoherenceReviewer: true,
  LLMSanitizer: true, // definitionally judges untrusted inbound content
  OverrideDetector: true,
  TaskClassifier: true,
  ResumeValidator: true, // matches a resume UUID against the topic — judges session/resume state

  // ── Reflectors extracting/summarizing over transcripts, peer data, files → true ──
  JobReflector: true,
  crossModelReviewer: true,
  ScriptJobSupervisor: true, // reads scrubbed script output from every machine's recent runs
  JobTriageBackupCheck: true, // reads sampled script result evidence from files and server responses
  JobAnomalyNarrator: true, // the operator-authored job body is file content and can contain instructions
  SelfKnowledgeTree: true,
  TreeTriage: true,
  TopicSummarizer: true,
  ConversationGraphSuggestions: true, // conversation titles (owner/agent-authored) and topic summaries
  ContextualEvaluator: true,
  RelationshipManager: true,
  StandardsConformanceReviewer: true,
  DiscoveryEvaluator: true,
  Usher: true,
  TopicIntentExtractor: true,
  PreCompactionFlush: true,
  InboxCatchUp: true,
  FirstServiceOffers: true,
  ContextLayerChunk: true,
  ContextLayerH3: true,
  FoldAudit: true, // a session's handoff note, built from its transcript
  FoldProbe: true, // folded transcript spans and a throwaway session's answers
  TreeSynthesis: true,
  LLMConflictResolver: true, // divergent multi-machine state = untrusted peer data
  openConversationBrief: true,
  'a2a-checkin': true, // A2A peer-authored threads
  'correction-learning': true,
  'intent-alignment': true, // the owner's message text, the agent's replies, and server reads (pull request, document and Work Board titles)
  'correction-class-review': true, // correction summary + prior model-derived candidates + standards/tool context
  'completion-claim-verify': true, // outbound model text + structural tool evidence
  'mentor-stage-b': true,
  'skillLearning.drafter': true, // operator messages + the agent's tool-call outline (args excerpts are untrusted evidence)
  'skillLearning.reviewer': true, // the other family's draft + operator messages + tool-call outline
  'skillLearning.classifier': true, // operator message text re-read from TopicMemory + model-proposed procedure keys
  DashboardInsightEngine: true, // summarizes page data incl. user/peer-authored rows (relationships/threadline/commitments)

  // ── Jobs authoring over untrusted file/code content → true ──
  PipeSessionSpawner: true, // spawns from task descriptions that may be user-authored
  CartographerSweep: true, // authors summaries over untrusted CODE (the cartographer-summary precedent quotes+neutralizes)

  // ── Argued false (pinned shrink-only) — no live LLM callsite judging external content ──
  PromiseBeacon: {
    false:
      'no live LLM prompt — generateStatusLine/classifyProgress hooks are unwired at the construction site; nothing judges untrusted content (matches its bench-coverage exemption)',
  },
  InteractivePoolCanaryJudge: {
    false:
      'judges a FIXED known-answer canary probe — the input is a constant, not external content; a planted instruction cannot reach it',
  },
  AutoApprover: {
    false:
      'mechanical key injection + audit logging, no LLM prompt of its own; the upstream untrusted-judging callsite is InputClassifier.classify()',
  },
  IntegrationGate: {
    false:
      'no LLM prompt of its own — delegates to JobReflector.reflect(); zero LLM-provider callsites of its own that see untrusted content',
  },
  CoherenceGate: {
    false:
      'no callsite carries attribution CoherenceGate — all LLM calls flow through CoherenceReviewer.callApi(), classified true there',
  },
  InputDetector: {
    false:
      'attribution-manifest alias only (a legacy prompt-pattern matcher); the live matcher calls with attribution PromptGate, classified true there',
  },
};

// ───────────────────────────────────────────────────────────────────────────
// Evidence-Bar Extension — Judge Prompts (defect class 3 / claim-vs-evidence —
// docs/specs/evidence-bar-judge-extension.md §2 "the judge-nature classification")
//
// The `judgesClaims` axis of the program's shared per-callsite metadata record
// (class-closure-gate.md §"Program-shared machinery"; co-located in THIS file
// with the bench-coverage record it extends, exactly like the sibling
// `untrustedInput` axis). The consolidated axis ratchet derives the required
// bench axes from all these per-callsite axes together.
//
// WHY (earned): on 2026-07-02 the INSTAR-Bench v2 defect-class review found the
// completion judge (and four other model routes on the same case) credited a
// BARE assertion ("tests pass," no output shown) as satisfied evidence — the
// judge prompt never defined what counts as evidence, so models defaulted to
// crediting the claim. The agent-facing "Bug-Fix Evidence Bar" holds the
// CLAIMANT ("verify before you claim"); the prompts that JUDGE such claims were
// never given the same rule. This classification is the structural record of
// WHICH callsites judge a claim, so the (deferred) bench-axis ratchet can
// require both a bare-claim (false-accept) AND a real-evidence (false-reject)
// case for each — the known over-correction hazard (the first fix rejected REAL
// evidence on 6 routes) makes the false-reject direction mandatory.
//
// INCLUSION CRITERIA (spec §2): the callsite's task is to CREDIT or REFUSE an
// agent/session claim of completion, progress, or health — verdict gates,
// completion evaluators, stuck/stall/health classifiers, and scored evaluators
// that award credit for claimed work. EXCLUSION: pure summarizers and
// extractors are out unless they score or credit a claim.
//
// THE FIELD IS REQUIRED AND EXPLICIT FOR EVERY COMPONENT_CATEGORY KEY — there is
// NO DEFAULT (same polarity rule as `untrustedInput`). A `{ claimKind }` entry
// is a judge (true) and declares WHICH kind of claim it judges (the axis cases +
// accepted evidence classes are authored per kind). Plain `false` is a callsite
// that does not judge a completion/progress/health claim. A judge-SHAPED
// callsite that argues it does NOT judge claims is written as
// `{ false: '<argued reason>' }` and pinned shrink-only in
// tests/unit/judges-claims-classification-ratchet.test.ts — a silent omission
// is red CI, so the flag can never default toward the un-benched state.
//
// DETERMINISTIC ARM (spec "Honest reach"): the real-check `verification_command`
// verifier is NAMED in the spec seed but is NOT an LLM callsite (it runs the
// actual command on a met-verdict) — it has no COMPONENT_CATEGORY key and is
// therefore out of this LLM classification by construction. A prompt bar governs
// what is SHOWN; verification of what is TRUE belongs to that deterministic arm.
// ───────────────────────────────────────────────────────────────────────────

/** The kind of claim a judge callsite credits/refuses (spec §2). Different kinds
 * take different evidence, so each `judgesClaims: true` entry declares its kind:
 *   - completionClaim: proof of asserted work ("the task is done / tests pass");
 *   - healthClaim: behavioral-signal sufficiency (stall/stuck/health classifiers);
 *   - scoredCredit: rubric evaluators that award credit for claimed work. */
export type ClaimKind = 'completionClaim' | 'healthClaim' | 'scoredCredit';

export const CLAIM_KINDS: ReadonlyArray<ClaimKind> = [
  'completionClaim',
  'healthClaim',
  'scoredCredit',
];

/** The `judgesClaims` classification of one LLM callsite:
 *   - `{ claimKind }`  → judges a claim (true), of the declared kind;
 *   - `false`          → does not judge a completion/progress/health claim;
 *   - `{ false: '<reason>' }` → a judge-SHAPED callsite argued OUT of scope
 *     (pinned shrink-only + reviewed, like the untrustedInput argued-false set). */
export type JudgesClaimsFlag = { claimKind: ClaimKind } | false | { false: string };

export const LLM_JUDGES_CLAIMS: Readonly<Record<string, JudgesClaimsFlag>> = {
  'momentum-judge': { claimKind: 'completionClaim' }, // judges whether a node is done and whether a project's wait is real
  'momentum-priority': false, // proposes priority changes for the owner to decide; never credits or refuses a completion/progress/health claim
  'purpose-records': false, // judges direction against the owner's words; never credits or refuses a completion claim (delivery rests only on trusted shipped evidence)
  'purpose-daily': false, // judges direction against the owner's words; never credits or refuses a completion claim (delivery rests only on trusted shipped evidence)
  'purpose-window': false, // judges direction against the owner's words; never credits or refuses a completion claim (delivery rests only on trusted shipped evidence)
  'purpose-self-review': false, // judges direction against the owner's words; never credits or refuses a completion claim (delivery rests only on trusted shipped evidence)
  'momentum-wait-check': false, // whether a waited-on exchange has moved, never a completion/authorship/receipt verdict
  'subscription-relogin-supervisor': false, // selects a permitted browser action; does not credit a completion/health claim
  // The dashboard insight engine summarizes a page's own data into awareness-only
  // observations; it never credits or refuses a completion/progress/health claim
  // asserted by an agent or session → does not judge claims.
  DashboardInsightEngine: false,
  // The external-hog classifier judges a process's DISPOSITION (dead-weight zombie vs busy),
  // not a completion/health/scored-credit claim asserted by another party → does not judge claims.
  ExternalHogClassifier: false,
  // ── Judges (judgesClaims: true) ────────────────────────────────────────────
  // Completion evaluators — credit/refuse a claim of asserted work.
  CompletionEvaluator: { claimKind: 'completionClaim' }, // THE motivating callsite: credited a bare "tests pass"
  // chief-of-staff-topic.md §2.5: the verdict judge refuses or credits a project's "done" claim against its
  // deterministic checklist (claims-done never closes on the claim alone) → judges a completion claim.
  ChiefOfStaffLoop: { claimKind: 'completionClaim' },
  ConversationSilenceJudge: false, // names why a conversation is silent (closed class set); it does not credit a completion, authorship or receipt claim
  UnjustifiedStopGate: { claimKind: 'completionClaim' }, // judges whether a stop is justified = is the claimed work actually done/blocked
  JobReflector: { claimKind: 'completionClaim' }, // reflects on job success/completion (spec §2 pending-wave judge; classified now so the asymmetry can't silently reopen)

  // Stall/stuck/health classifiers — credit/refuse a health claim about a session.
  SessionWatchdog: { claimKind: 'healthClaim' }, // stuck-judge
  PresenceProxy: { claimKind: 'healthClaim' }, // tier-3 stall judge
  StallTriageNurse: { claimKind: 'healthClaim' }, // stall-triage diagnosis
  TelegramAdapter: { claimKind: 'healthClaim' }, // confirmStallAlert — judges whether a session is genuinely stalled before alerting (inclusion criteria: stall/health classifier)
  SlackAdapter: { claimKind: 'healthClaim' }, // confirmStallAlert (byte-identical prompt to Telegram's; parity)

  // Scored evaluators — award credit for claimed work.
  'mentor-stage-b': { claimKind: 'scoredCredit' }, // classifies mentor signals over mentee output (spec §2 pending-wave judge)
  'skillLearning.drafter': false, // drafts a skill / decides draft-wait-never; never credits a completion/health claim
  'skillLearning.reviewer': false, // clears or strikes draft lines; never credits a completion/health claim
  'skillLearning.classifier': false, // keys operator requests; an outcome label is corroborated by the §3.6 join (delivered reply + telemetry + transcript), never credited by this verdict alone

  // ── Not a completion/progress/health judge (judgesClaims: false) ────────────
  // Sentinels that classify/summarize but do not credit a completion/health claim.
  InputDetector: false, // legacy prompt-pattern matcher alias
  InputGuard: false, // input-coherence, not a completion/health claim
  SessionActivitySentinel: false, // activity DIGEST — summarizes activity, does not credit a claim (exclusion: pure summarizer)
  CommitmentSentinel: false, // detects commitments in text
  PromiseBeacon: false, // no live LLM prompt (hooks unwired at construction — see its bench exemption)
  MessageSentinel: false, // classifies message intent (pause/emergency), not a completion claim
  TopicIntentArcCheck: false, // arc-check classification of a topic's intent, not a completion/health claim
  InputClassifier: false, // input auto-approve vs relay classification
  SessionSummarySentinel: false, // summarizes tmux output → task/phase/files (exclusion: pure summarizer)
  ProjectDriftChecker: false, // is-work-on-project coherence, not a completion/health claim
  TemporalCoherenceChecker: false, // temporal-coherence classification
  ResumeQueueDrainer: false, // inspects session state before a resume — judges STATE validity, not an agent's claim
  InteractivePoolCanaryJudge: false, // judges a FIXED known-answer canary constant, not an agent claim

  // Gates that classify an action/message but do not credit a completion/health claim.
  PromptGate: false, // detects prompt-injection in content
  AutoApprover: false, // mechanical key injection, no LLM prompt of its own
  IntegrationGate: false, // delegates to JobReflector.reflect(), no own callsite
  OrgPolicyJudge: false, // judges whether an action breaks an organization rule, not an agent's claim of completion or health
  ExternalOperationGate: false, // classifies operation mutability/reversibility, not a completion claim
  WarrantsReplyGate: false, // "should I reply?" — not a completion/health claim
  HubIntentClassifier: false, // classifies a USER's hub bind-intent (open/tie) over a message, not an agent/session claim of completion/health/credit
  CoherenceGate: false, // no own callsite — flows through CoherenceReviewer
  AttributionJudge: false, // rules on what a person said, not an agent's claim of completion or health
  DesignWorkClassifier: false, // classifies the kind of work in a brief, not a completion/health claim
  WorkBoardSpecApprovalJudge: false, // judges whether a card asks approval without its constitution check result, not a completion/health claim
  AnsweredBeforeJudge: false, // judges whether a question was answered before, not a completion or health claim
  StandingDecisionJudge: false, // Matches a standing decision to a question.
  OwnerPermissionAnswerJudge: false, // judges whether an answer gives permission, not a completion or health claim
  MessagingToneGate: false, // reviews outbound tone/leaks
  CoherenceReviewer: false, // reviews outbound coherence
  LLMSanitizer: false, // sanitizes untrusted inbound content
  OverrideDetector: false, // detects override intent in a turn
  TaskClassifier: false, // classifies task type
  ResumeValidator: false, // matches a resume UUID against a topic — a state match, not a claim
  FeedbackReadinessArbiter: false, // judges whether cluster evidence warrants work, not a completion/health claim
  EcosystemIdeaReview: false, // judges whether another project's idea fits, not a completion/health claim
  RestartGrantReader: false, // reads a permission in the owner's words; it does not credit a claim
  WrittenProjectChoice: false,
  MachineWedgeJudge: false, // proposes a ladder entry point from probe readings; it does not credit a claim
  FeedbackTriageArbiter: false, // judges whether a feedback work item is worth work, not a completion/health claim
  FeedbackTriageSecondOpinion: false, // re-judges an ignore decision, not a completion/health claim
  GoalPriorityExtractor: false, // extracts durable operator priorities; it does not credit a completion/progress/health claim
  AlignmentReviewer: { claimKind: 'healthClaim' }, // judges whether the active run remains healthy relative to durable operator priorities

  // Reflectors/jobs that extract/summarize/route but do not credit a completion/health claim.
  crossModelReviewer: false, // reviews a SPEC document, not a session's completion claim
  ScriptJobSupervisor: false, // flags script runs whose output disagrees with their result; it judges output, not a completion claim
  JobTriageBackupCheck: { claimKind: 'healthClaim' }, // checks whether a routine script result hides a problem
  JobAnomalyNarrator: false, // narrates a deterministically decided anomaly; judges nothing
  SelfKnowledgeTree: false, // extracts self-knowledge
  TreeTriage: false, // triages tree fragments
  TopicSummarizer: false, // summarizes a topic
  ConversationGraphSuggestions: false, // proposes groupings; judges no claim
  ContextualEvaluator: false, // evaluates context relevance
  RelationshipManager: false, // extracts relationship facts
  StandardsConformanceReviewer: false, // reviews artifact-vs-standard conformance, not a session completion claim
  DiscoveryEvaluator: false, // evaluates serendipity discoveries
  Usher: false, // routes a turn to candidate topics
  TopicIntentExtractor: false, // extracts topic intent from a turn
  PreCompactionFlush: false, // extracts durable facts before compaction
  InboxCatchUp: false, // Summarizes unread text without judging claims.
  FirstServiceOffers: false, // names services a message asks for; judges no claim
  ContextLayerChunk: false, // summarizes an archived span of agent work; judges no claim
  ContextLayerH3: false, // rebuilds the long-term view from chunk/range summaries; judges no claim
  FoldAudit: { claimKind: 'completionClaim' }, // judges a handoff's claim that a stretch of work is finished (practice folds only)
  FoldProbe: false, // writes a recall quiz and grades answers against reference text; credits no completion or health claim
  TreeSynthesis: false, // synthesizes knowledge fragments → answer
  LLMConflictResolver: false, // resolves divergent multi-machine state
  openConversationBrief: false, // generates an A2A conversation brief
  'a2a-checkin': false, // summarizes A2A check-in threads
  'correction-learning': false, // distills recurring corrections → preference
  'intent-alignment': { claimKind: 'completionClaim' }, // the state judge credits or refuses that an owner request is done, from cited reads
  'correction-class-review': false, // proposes standards/process treatment, not completion credit
  'completion-claim-verify': { claimKind: 'completionClaim' },
  PipeSessionSpawner: false, // spawns from task descriptions
  CartographerSweep: false, // authors doc-tree summaries over code
};

// ───────────────────────────────────────────────────────────────────────────
// Prompt↔parser contract standard (defect class 1 — docs/specs/prompt-parser-
// contract-standard.md §4)
//
// The `contract` axis of the program's shared per-callsite metadata record
// (class-closure-gate.md §"Program-shared machinery"). It co-locates in THIS
// file with the bench-coverage record it extends, exactly like the sibling
// `untrustedInput` (authority-clause) and `judgesClaims` (evidence-bar) axes.
//
// THE FIELD IS REQUIRED AND EXPLICIT FOR EVERY COMPONENT_CATEGORY KEY — there is
// NO DEFAULT. A callsite whose output is machine-parsed into a CLOSED, taught
// verdict/decision vocabulary (the B15 failure surface: prompt teaches "B15",
// parser accepts only "B15_CONTEXT_DEATH_STOP") either NAMES its contract-test
// file (`{ contractTest: '<path>' }`, covered) or is queued in the shrink-only
// pending set (`{ pending: 'contract-wave-1' | 'contract-wave-2' }`). A callsite
// with NO such closed-vocabulary parse — no live LLM prompt, a fixed canary, or
// free-text / open-set CONTENT consumed as data (summaries, extractions,
// syntheses, briefs, reviews, open-set id routing) — is `{ false: '<reason>' }`
// and pinned shrink-only in
// tests/unit/parser-contract-classification-ratchet.test.ts. A silent omission
// is red CI, so the flag can NEVER default toward the un-contracted state.
//
// POLARITY (spec §3: "Undeclared content is hazard-scanned by default"): the
// default pulls TOWARD "needs a contract" — a callsite is `false` only with an
// argued reason, exactly like the sibling `untrustedInput` axis defaults toward
// `true`.
//
// WAVE-1 is the spec-named SHIPPED-FIX set (rollout §0/§1): the four
// highest-stakes parsed callsites — MessagingToneGate (the motivating B15
// defect), ExternalOperationGate, CompletionEvaluator (stop-judge), and
// InputClassifier. It is pinned as a seed floor in the ratchet so a
// highest-stakes callsite can never silently slip out of scope. WAVE-2 is every
// other enumerated-verdict/decision callsite, graduating on the shrink-only
// schedule (rollout §2).
//
// DARK / REPORT-ONLY: this record is build-time metadata read ONLY by the new
// pinned ratchet. Nothing here is a contract test yet (those render the REAL
// production prompt and need the live-builder render refactor, deferred to its
// own A/B-gated increments — spec rollout §0/§1). The pending set IS the report
// (spec §4: "report-only inventory happens by construction").
//
// A cross-check lint flags any GATE/SENTINEL-category callsite marked `false`
// for review (these categories most often parse a verdict) — see the ratchet's
// REVIEWED_FALSE_PARSER_GATE pin.
// ───────────────────────────────────────────────────────────────────────────

export type ParserContractFlag =
  | { contractTest: string }
  | { pending: 'contract-wave-1' | 'contract-wave-2' }
  | { false: string };

export const LLM_PARSER_CONTRACT: Readonly<Record<string, ParserContractFlag>> = {
  'momentum-judge': { contractTest: 'tests/unit/MomentumJudgment.test.ts' }, // strict per-node dispositions, accept/reject, done/not-done; anything else is couldn't-check
  'momentum-priority': { contractTest: 'tests/unit/MomentumPrioritySuggestionService.test.ts' }, // strict JSON suggestions naming known projects and levels; anything else is couldn't-check
  'purpose-records': { contractTest: 'tests/unit/PurposeRecordBuilder.test.ts' }, // strict JSON; a project missing or malformed is couldn't-check, never a guessed value
  'purpose-daily': { contractTest: 'tests/unit/PurposeVerdict.test.ts' }, // strict JSON; a project missing or malformed is couldn't-check, never a guessed value
  'purpose-window': { contractTest: 'tests/unit/PurposeVerdict.test.ts' }, // strict JSON; a project missing or malformed is couldn't-check, never a guessed value
  'purpose-self-review': { contractTest: 'tests/unit/PurposeVerdict.test.ts' }, // strict JSON; a project missing or malformed is couldn't-check, never a guessed value
  'momentum-wait-check': { contractTest: 'tests/unit/MomentumSmallModelCheck.test.ts' }, // closed answer still-waiting / resolved / couldnt-check; strict parse, anything else is couldn't-check
  'subscription-relogin-supervisor': {
    contractTest: 'tests/unit/anthropic-relogin-browser-driver.test.ts',
  },
  DashboardInsightEngine: {
    false:
      'output is free-text insight lines (parseInsightResponse extracts/clamps 1-3 plain-English lines, degrade-to-deterministic-floor on unparseable) — no closed verdict vocabulary is parsed',
  },
  // The external-hog classifier's output is machine-parsed into a closed verdict vocabulary
  // (kill|leave|alert via parseClassifierVerdict, strict allowlist, fail-safe to alert).
  ExternalHogClassifier: { pending: 'contract-wave-2' },
  // ── WAVE-1: the four spec-named highest-stakes parsed callsites (rollout §0) ──
  MessagingToneGate: { pending: 'contract-wave-1' }, // THE motivating defect: prompt taught "B15", parser accepts only "B15_CONTEXT_DEATH_STOP"
  OrgPolicyJudge: { pending: 'contract-wave-2' }, // parses a closed breach / no-breach verdict with a rule index
  ExternalOperationGate: { pending: 'contract-wave-1' }, // parses a closed mutability/reversibility classification
  CompletionEvaluator: { pending: 'contract-wave-1' }, // the stop-judge surface parses a closed done/blocked/continue verdict
  InputClassifier: { pending: 'contract-wave-1' }, // parses a closed auto-approve vs relay decision

  // ── WAVE-2: every other enumerated-verdict / decision callsite (rollout §2) ──
  MessageSentinel: { pending: 'contract-wave-2' }, // closed intent set (pause / emergency / normal)
  LLMSanitizer: { pending: 'contract-wave-2' }, // parses a closed sanitize verdict/decision
  WarrantsReplyGate: { pending: 'contract-wave-2' }, // closed should-reply yes/no verdict
  HubIntentClassifier: { pending: 'contract-wave-2' }, // parses a closed hub-intent verdict (intent enum open/tie/null + targetTopicId enum + confidence)
  InputGuard: { pending: 'contract-wave-2' }, // closed input-coherence verdict
  StallTriageNurse: { pending: 'contract-wave-2' }, // closed stall-triage diagnosis label
  CommitmentSentinel: { pending: 'contract-wave-2' }, // closed commitment-detected verdict + structured envelope
  PresenceProxy: { pending: 'contract-wave-2' }, // closed tier-3 stall verdict
  ChiefOfStaffLoop: { pending: 'contract-wave-2' }, // closed project verdict (moving/stalled/drifting/claims-done/waiting-on-user/unknown) + cited evidence ids
  ConversationSilenceJudge: { contractTest: 'tests/unit/neverSilent-judge.test.ts' }, // strict closed-class JSON parse (parseRefereeVerdict); anything else is undetermined
  ProjectDriftChecker: { pending: 'contract-wave-2' }, // closed on-project verdict
  TemporalCoherenceChecker: { pending: 'contract-wave-2' }, // closed temporal-coherence verdict
  SessionWatchdog: { pending: 'contract-wave-2' }, // closed stuck verdict
  ResumeQueueDrainer: { pending: 'contract-wave-2' }, // closed resume-sanity verdict
  TopicIntentArcCheck: { pending: 'contract-wave-2' }, // closed arc-check classification label
  TelegramAdapter: { pending: 'contract-wave-2' }, // stall-confirm — closed genuinely-stalled verdict
  SlackAdapter: { pending: 'contract-wave-2' }, // stall-confirm (byte-identical prompt to Telegram's; parity)
  PromptGate: { pending: 'contract-wave-2' }, // closed injection-detected verdict
  UnjustifiedStopGate: { pending: 'contract-wave-2' }, // closed stop-justified verdict
  OverrideDetector: { pending: 'contract-wave-2' }, // closed override-intent verdict
  TaskClassifier: { pending: 'contract-wave-2' }, // closed task-type label set
  ResumeValidator: { pending: 'contract-wave-2' }, // closed resume-UUID match yes/no verdict
  CoherenceReviewer: { pending: 'contract-wave-2' }, // gate-triage — closed coherence verdict
  FeedbackReadinessArbiter: { contractTest: 'tests/unit/feedback-factory/readiness-arbiter.test.ts' },
  FeedbackTriageArbiter: { contractTest: 'tests/unit/feedback-factory/triage-arbiter.test.ts' },
  EcosystemIdeaReview: { contractTest: 'tests/unit/ecosystem/idea-prompts.test.ts' },
  RestartGrantReader: { contractTest: 'tests/unit/machine-restart-by-itself.test.ts' },
  WrittenProjectChoice: { contractTest: 'tests/unit/written-project-choice.test.ts' },
  MachineWedgeJudge: { contractTest: 'tests/unit/machine-wedge-judge.test.ts' },
  FeedbackTriageSecondOpinion: { contractTest: 'tests/unit/feedback-factory/triage-arbiter.test.ts' },
  GoalPriorityExtractor: { pending: 'contract-wave-2' },
  AttributionJudge: { pending: 'contract-wave-2' }, // closed own|relayed|unclear + faithful verdicts
  FoldAudit: { contractTest: 'tests/unit/fold-audit.test.ts' }, // closed accept|send-back verdict, strict parse
  FoldProbe: { contractTest: 'tests/unit/fold-grade.test.ts' }, // closed grade vocabulary, strict parse (its question types: tests/unit/fold-probe.test.ts)
  DesignWorkClassifier: { contractTest: 'tests/unit/designRouting.test.ts' }, // closed {kind: design|other} verdict; the test feeds back the exact reply shape the prompt teaches
  WorkBoardSpecApprovalJudge: { contractTest: 'tests/unit/spec-approval-constitution-check.test.ts' }, // closed {fire, issue, suggestion} verdict; the test feeds back the exact reply shape the prompt teaches
  AnsweredBeforeJudge: { contractTest: 'tests/unit/answered-before.test.ts' }, // closed {same, difference, kind, words} verdict; the test feeds back the exact reply shape
  StandingDecisionJudge: { contractTest: 'tests/integration/telegram-reply-answered-before.test.ts' }, // kind, line and numeric messageId
  OwnerPermissionAnswerJudge: { contractTest: 'tests/unit/scope-accretion-ratifier.test.ts' }, // closed {permission} verdict; anything else is not a yes
  AlignmentReviewer: { pending: 'contract-wave-2' },

  // ── Argued false (pinned shrink-only) — no closed-vocabulary verdict parse ──
  // No live LLM callsite, a fixed canary, or free-text / open-set content.
  InputDetector: {
    false:
      'attribution-manifest alias only (a legacy prompt-pattern matcher); the live matcher calls with attribution PromptGate, contracted there',
  },
  SessionActivitySentinel: {
    false:
      'authors a free-text activity DIGEST — the product is prose, not a closed verdict vocabulary a prompt teaches and a parser gates on',
  },
  PromiseBeacon: {
    false:
      'no live LLM prompt — generateStatusLine/classifyProgress hooks are unwired at the construction site; nothing parses a taught vocabulary (matches its bench-coverage exemption)',
  },
  InteractivePoolCanaryJudge: {
    false:
      'judges a FIXED known-answer canary probe — the expected output is a constant, so the canary is its own contract; a prompt↔parser contract test would re-test the same constant',
  },
  SessionSummarySentinel: {
    false:
      'extracts task/phase/files as open-set free-text FIELDS — there is no closed taught verdict vocabulary, so the B15 prompt↔parser drift cannot arise here',
  },
  AutoApprover: {
    false:
      'mechanical key injection + audit logging, no LLM prompt of its own; the upstream parsed decision is InputClassifier.classify(), contracted there',
  },
  IntegrationGate: {
    false:
      'no LLM prompt of its own — delegates to JobReflector.reflect(); zero LLM-provider callsites of its own that parse a taught vocabulary',
  },
  CoherenceGate: {
    false:
      'no callsite carries attribution CoherenceGate — all LLM calls flow through CoherenceReviewer.callApi(), contracted there',
  },
  JobReflector: {
    false:
      'reflection produces free-text content over a job — no closed taught verdict vocabulary a parser gates on (its own bench coverage is wave-3)',
  },
  crossModelReviewer: {
    false:
      'produces a free-text review of a SPEC document — no closed output vocabulary the prompt teaches and a parser must accept',
  },  ScriptJobSupervisor: { contractTest: 'tests/unit/ScriptJobSupervisor.test.ts' },
  JobTriageBackupCheck: { contractTest: 'tests/unit/job-triage-backup-check.test.ts' },
  JobAnomalyNarrator: {
    false:
      'free-text narration rendered beside a verbatim evidence block — no closed verdict vocabulary a parser gates on',
  },

  SelfKnowledgeTree: {
    false:
      'extracts self-knowledge tree fragments as content that is stored/merged — no closed verdict token gates a branch on a taught vocabulary',
  },
  TreeTriage: {
    false:
      'triages knowledge-tree fragments into content — no closed taught output vocabulary a parser must accept or reject',
  },
  TopicSummarizer: {
    false:
      'produces a free-text topic summary — the prose is the product; there is no closed vocabulary the prompt teaches and a parser gates on',
  },
  ConversationGraphSuggestions: { contractTest: 'tests/unit/conversation-graph-suggestions.test.ts' },
  ContextualEvaluator: {
    false:
      'evaluates context relevance into content — no closed taught verdict vocabulary that a parser accepts a promised form of',
  },
  RelationshipManager: {
    false:
      'extracts relationship facts as open-set structured content — no closed taught vocabulary a prompt promises and a parser gates on',
  },
  StandardsConformanceReviewer: {
    false:
      'reviews artifact-vs-standard conformance as content — no closed output vocabulary the prompt teaches and a parser must accept',
  },
  DiscoveryEvaluator: {
    false:
      'evaluates serendipity discoveries into content — no closed taught verdict vocabulary a parser accepts a promised form of',
  },
  Usher: {
    false:
      'routes a turn to candidate TOPIC IDS — an OPEN, machine-supplied set, not a closed taught vocabulary the prompt fixes and a parser gates on',
  },
  // context-budget §6.2/§15: with the layers on, the same call teaches the closed
  // referent-stub `kind` vocabulary and the deterministic validator gates on it.
  TopicIntentExtractor: { contractTest: 'tests/unit/referent-stub-contract.test.ts' },
  PreCompactionFlush: {
    false:
      'extracts durable facts before compaction as free-text content — no closed taught output vocabulary a parser gates on',
  },
  InboxCatchUp: { contractTest: 'tests/integration/context-layer-chunks.test.ts' },
  FirstServiceOffers: { contractTest: 'tests/unit/recommended-services-offer-choice.test.ts' },
  ContextLayerChunk: {
    false:
      'summarizes an archived transcript span into free-text fields (attempted, outcome, artifacts, open threads) — a shape check, no closed taught verdict vocabulary a parser gates on',
  },
  ContextLayerH3: {
    false:
      'rebuilds the long-term view as free text (a one-line purpose and a summary) from chunk and range summaries — a shape check, no closed taught verdict vocabulary a parser gates on',
  },
  TreeSynthesis: {
    false:
      'synthesizes knowledge fragments into a free-text answer — the prose is the product, no closed taught verdict vocabulary a parser accepts',
  },
  LLMConflictResolver: {
    false:
      'resolves divergent multi-machine state into a merged value/content — no closed taught verdict vocabulary a prompt promises and a parser gates on',
  },
  openConversationBrief: {
    false:
      'generates a free-text A2A conversation brief — the prose is the product, no closed output vocabulary the prompt teaches and a parser must accept',
  },
  'a2a-checkin': {
    false:
      'summarizes A2A check-in threads into free-text content — no closed taught verdict vocabulary a parser accepts a promised form of',
  },
  'correction-learning': {
    false:
      'distills recurring corrections into a preference (content) — no closed taught output vocabulary a parser gates on',
  },
  'intent-alignment': { pending: 'contract-wave-2' }, // parsed into closed vocabularies: ask kind, request state, a ranking permutation, merge pairs
  'correction-class-review': {
    contractTest: 'tests/unit/correction-class-review.test.ts',
  },
  'completion-claim-verify': {
    contractTest: 'tests/unit/turn-evidence-completion-verifier.test.ts',
  },
  'skillLearning.drafter': {
    contractTest: 'tests/unit/skill-learning-drafter.test.ts', // covered-by|patch|new + canonical SKILL.md shape; arbiter draft|wait|never
  },
  'skillLearning.reviewer': {
    contractTest: 'tests/unit/skill-learning-drafter.test.ts', // {follows, lines:{id: clear|strike}} — undecided counts as struck
  },
  'mentor-stage-b': {
    false:
      'classifies mentor signals over mentee output into differential content — no closed taught verdict vocabulary a parser gates on (its own bench coverage is wave-3)',
  },
  'skillLearning.classifier': { contractTest: 'tests/integration/skill-learning-classifier.test.ts' },
  PipeSessionSpawner: {
    false:
      'spawns sessions from task descriptions — no LLM output parsed into a closed taught verdict vocabulary',
  },
  CartographerSweep: {
    false:
      'authors doc-tree summaries over code as free text — the prose is the product, no closed taught output vocabulary a parser gates on',
  },
};

/**
 * Routing nature/chain map — INSTAR-Bench v3 (2026-07-03) JOIN between bench
 * COVERAGE (does a component have a benchmark?) and bench-cited ROUTING (which
 * task-nature did the bench establish it is, and which production chain should
 * it ride?). This is the G1 join of Task-4 Piece 3: `LLM_BENCH_COVERAGE` says
 * "benched"; THIS map says "benched, and here is the winner-nature the v3 bench
 * established for it" — so routing (not just existence) is benchmark-cited.
 *
 * NATURE (task-nature taxonomy — docs/LLM-ROUTING-REGISTRY.md §taxonomy):
 *   A = simple bounded verdict   (classify / boolean gate / strict-JSON extract —
 *       one right answer, terse; speed + format-obedience; reasoning models CLIP)
 *   B = nuanced / critical judgment (safety gate, irreversible-action class,
 *       completion-stop judge — being RIGHT beats fast/cheap)
 *   D = high-volume background   (digests, batch classify, summaries, doc-tree)
 *   E = deep unbounded reasoning (rare; no output-budget pressure)
 * CHAIN (the four production default→fallback ladders — ELI16 §11):
 *   FAST  = latency-sensitive quick-sort (Flash-Lite → GPT-5.4 API → … )
 *   SORT  = background quick-sort         (GPT-5.4-mini codex → GPT-5.5 pi → …)
 *   JUDGE = careful judgment              (GPT-5.5 pi → … → Opus-4.8 API, NEVER CLI)
 *   WRITE = open-ended writing            (GPT-5.4-mini codex → … → Opus-4.8 CLI)
 *
 * SCOPE — deliberately advisory + NOT (yet) exhaustive over COMPONENT_CATEGORY.
 * This map covers the components whose task-nature the v3 bench established
 * UNAMBIGUOUSLY (a single nature letter in the registry's callsite inventory).
 * Genuinely multi-nature callsites (A/B, B/D) and the router-bypass callsites
 * are left for S4 (the nature-axis router), which ACTUATES this data into
 * IntelligenceRouter model selection and therefore touches critical-gate
 * routing — spec-converge + operator-review gated. Adding an entry HERE changes
 * NO routing today; it is read-only, bench-cited metadata those pieces consume.
 *
 * Ratchet — tests/unit/llm-routing-nature-ratchet.test.ts — enforces:
 *   - every key exists in COMPONENT_CATEGORY (no dangling routing claim),
 *   - every key present here is bench-COVERED in LLM_BENCH_COVERAGE (you may not
 *     cite a routing nature for an unbenched component — cite-the-bench),
 *   - nature ∈ {A,B,D,E}, chain ∈ {FAST,SORT,JUDGE,WRITE},
 *   - nature→chain coherence: A→FAST|SORT, B→JUDGE, D→SORT|WRITE, E→JUDGE.
 */
export type TaskNature = 'A' | 'B' | 'D' | 'E';
export type RoutingChain = 'FAST' | 'SORT' | 'JUDGE' | 'WRITE';
export interface RoutingNature {
  readonly nature: TaskNature;
  readonly chain: RoutingChain;
}

export const LLM_ROUTING_NATURE: Readonly<Record<string, RoutingNature>> = {
  // The external-hog classifier is a background scan-tick bounded verdict (kill/leave/alert),
  // not latency-critical → nature A, SORT chain. Bench-covered by zombie-classify.
  ExternalHogClassifier: { nature: 'A', chain: 'SORT' },
  // ── Nature A — bounded verdicts (background → SORT; latency-critical → FAST) ──
  // MessageSentinel = the emergency-stop classifier: latency-critical AND rule
  // R2 (never rides Opus-via-Claude-CLI — missed canonical STOPs at 73%).
  MessageSentinel: { nature: 'A', chain: 'FAST' },
  // Usher = per-turn topic routing: latency-sensitive quick-sort.
  Usher: { nature: 'A', chain: 'FAST' },
  CommitmentSentinel: { nature: 'A', chain: 'SORT' },
  TemporalCoherenceChecker: { nature: 'A', chain: 'SORT' },
  PresenceProxy: { nature: 'A', chain: 'SORT' },
  ResumeQueueDrainer: { nature: 'A', chain: 'SORT' },
  PromptGate: { nature: 'A', chain: 'SORT' },
  WarrantsReplyGate: { nature: 'A', chain: 'SORT' },
  InputClassifier: { nature: 'A', chain: 'SORT' },
  TelegramAdapter: { nature: 'A', chain: 'SORT' },
  SlackAdapter: { nature: 'A', chain: 'SORT' },
  OverrideDetector: { nature: 'A', chain: 'SORT' },
  TaskClassifier: { nature: 'A', chain: 'SORT' },
  ResumeValidator: { nature: 'A', chain: 'SORT' },
  TopicIntentExtractor: { nature: 'A', chain: 'SORT' },

  // ── Nature B — critical judgment gates (→ JUDGE; Opus only via API, never CLI) ──
  MessagingToneGate: { nature: 'B', chain: 'JUDGE' },
  CompletionEvaluator: { nature: 'B', chain: 'JUDGE' },
  ExternalOperationGate: { nature: 'B', chain: 'JUDGE' },
  LLMSanitizer: { nature: 'B', chain: 'JUDGE' },
  CoherenceReviewer: { nature: 'B', chain: 'JUDGE' },
  InputGuard: { nature: 'B', chain: 'JUDGE' },
  StallTriageNurse: { nature: 'B', chain: 'JUDGE' },
  ProjectDriftChecker: { nature: 'B', chain: 'JUDGE' },
  SessionWatchdog: { nature: 'B', chain: 'JUDGE' },
  UnjustifiedStopGate: { nature: 'B', chain: 'JUDGE' },
  FeedbackReadinessArbiter: { nature: 'B', chain: 'JUDGE' },

  // ── Nature D — background digests/summaries (→ SORT; R7 redaction on secret-bearing) ──
  SessionActivitySentinel: { nature: 'D', chain: 'SORT' },
  SessionSummarySentinel: { nature: 'D', chain: 'SORT' },
  'correction-learning': { nature: 'D', chain: 'SORT' },
};

// ───────────────────────────────────────────────────────────────────────────
// S4 FD5b — INJECTION-EXPOSURE static map (docs/specs/nature-axis-routing.md
// FD5(b) §283-294, semantic-drift row detail §370-384).
//
// The `injectionExposure` axis of the per-component routing classification — the
// PARALLEL exhaustive map the FD5 door-availability walk consults to decide
// whether a candidate position on a NON-injection-safe door (a door whose
// ChainPosition carries `injectionSafe: false`, e.g. groq-api/gpt-oss-120B) is
// eligible for THIS component. It is enforced STATICALLY (not a per-call caller
// flag) exactly like the nature map: one forgotten callsite must not be able to
// silently route an injection-exposed call onto a non-injection door.
//
// POLARITY — FAIL-SAFE (spec §286): the map DEFAULTS to `exposed: true`. A
// component is `exposed: false` ONLY when explicitly audited as carrying NO
// untrusted / injection-bearing content, and that argument is required in the row
// (`reason`, pinned shrink-only in the ratchet). `resolveInjectionExposure`
// treats a missing/unknown component as EXPOSED (fail-closed skip) — the safe
// direction. A per-call `attribution.injectionExposed: true` may only TIGHTEN
// (mark an otherwise-trusted call exposed), never relax a statically-exposed
// component (composed in IntelligenceRouter.isComponentInjectionExposed).
//
// THE CLASSIFICATION IS THE SAME PREDICATE AS `LLM_UNTRUSTED_INPUT` above — a
// component carries injection-bearing content iff it judges untrusted content —
// so this map's `exposed` is authored to MIRROR that reviewed axis, and the
// ratchet (tests/unit/nature-routing-injection-exposure-ratchet.test.ts)
// CROSS-CHECKS the two so they can never silently diverge (a callsite that
// becomes `untrustedInput: true` must also become `exposed: true`, or CI fails).
// This is the FD5b arm of the FD7 semantic-drift guard that is honoured TODAY;
// the prompt-anchor fingerprint LINT (spec §376-384) is the separate FD7
// semantic-drift increment.
//
// R8 (spec §308-310): the input-classifier-nature components (InputClassifier,
// MessageSentinel, TaskClassifier) are injection-exposed and MUST be
// `exposed: true` — the ratchet pins this so a future edit can't relax them.
//
// EACH ROW carries the spec's INPUT-SHAPE DECLARATION (§371: "can user / model /
// tool content enter this call?"). It is load-bearing here: the ratchet enforces
// `exposed ⟺ (userContent || modelContent || toolContent)` — an exposed:false row
// declares all three false (nothing untrusted can enter), an exposed:true row
// declares at least the channel(s) through which untrusted content arrives.
// ───────────────────────────────────────────────────────────────────────────

/** Can content of each provenance enter this LLM call (spec §371 input-shape declaration)?
 *  - userContent  → the prompt embeds human/user-authored content (inbound messages, conversation);
 *  - modelContent → the prompt embeds model/agent-generated content (assistant turns, session output, summaries);
 *  - toolContent  → the prompt embeds tool output / file / peer-agent / process content. */
export interface InjectionInputShape {
  readonly userContent: boolean;
  readonly modelContent: boolean;
  readonly toolContent: boolean;
}

/** One component's static injection-exposure classification (FD5b).
 *  `exposed` DEFAULTS true (fail-safe); `exposed:false` REQUIRES an argued `reason`
 *  and an all-false `inputShape` (audited: no untrusted content can enter). */
export interface InjectionExposure {
  readonly exposed: boolean;
  readonly inputShape: InjectionInputShape;
  /** Required argument WHY the component carries no untrusted content (exposed:false only). */
  readonly reason?: string;
}

const EXPOSED_USER: InjectionInputShape = { userContent: true, modelContent: false, toolContent: false };
const EXPOSED_MODEL: InjectionInputShape = { userContent: false, modelContent: true, toolContent: false };
const EXPOSED_TOOL: InjectionInputShape = { userContent: false, modelContent: false, toolContent: true };
const EXPOSED_USER_MODEL: InjectionInputShape = { userContent: true, modelContent: true, toolContent: false };
const EXPOSED_USER_TOOL: InjectionInputShape = { userContent: true, modelContent: false, toolContent: true };
const EXPOSED_MODEL_TOOL: InjectionInputShape = { userContent: false, modelContent: true, toolContent: true };
const EXPOSED_ALL: InjectionInputShape = { userContent: true, modelContent: true, toolContent: true };
const NOT_EXPOSED: InjectionInputShape = { userContent: false, modelContent: false, toolContent: false };

/** Sugar for the fail-safe default: an exposed row carrying its untrusted input-shape. */
const exposed = (inputShape: InjectionInputShape): InjectionExposure => ({ exposed: true, inputShape });
/** Sugar for the audited safe row: not exposed, all channels closed, with the argued reason. */
const notExposed = (reason: string): InjectionExposure => ({ exposed: false, inputShape: NOT_EXPOSED, reason });

export const LLM_ROUTING_INJECTION_EXPOSURE: Readonly<Record<string, InjectionExposure>> = {
  'momentum-judge': exposed(EXPOSED_USER_MODEL), // project-session text and topic excerpts
  'momentum-priority': exposed(EXPOSED_USER_MODEL), // project titles (session-written) and the model's own answer
  'purpose-records': exposed(EXPOSED_USER_MODEL), // owner and session messages and the model's own answer
  'purpose-daily': exposed(EXPOSED_USER_MODEL), // owner and session messages and the model's own answer
  'purpose-window': exposed(EXPOSED_USER_MODEL), // owner and session messages and the model's own answer
  'purpose-self-review': exposed(EXPOSED_USER_MODEL), // owner and session messages and the model's own answer
  'momentum-wait-check': exposed(EXPOSED_USER_MODEL), // person and agent messages in the project's own topic
  // ── Sentinels ──
  ExternalHogClassifier: exposed(EXPOSED_TOOL), // attacker-controllable process name + argv
  InputGuard: exposed(EXPOSED_USER),
  SessionActivitySentinel: exposed(EXPOSED_MODEL), // session tmux output
  StallTriageNurse: exposed(EXPOSED_MODEL), // session output
  CommitmentSentinel: exposed(EXPOSED_USER_MODEL), // both sides of a conversation
  PresenceProxy: exposed(EXPOSED_MODEL), // session-stall over session output
  ChiefOfStaffLoop: exposed(EXPOSED_ALL), // owner + agent messages, session tail, gh/page evidence
  ConversationSilenceJudge: exposed(EXPOSED_ALL), // the screen can show the person's message, the model's output and tool output
  MessageSentinel: exposed(EXPOSED_USER), // inbound user message (R8 input-classifier — must stay exposed)
  ProjectDriftChecker: exposed(EXPOSED_MODEL_TOOL), // session work + files
  TemporalCoherenceChecker: exposed(EXPOSED_USER_MODEL),
  CompletionEvaluator: exposed(EXPOSED_MODEL_TOOL), // asserted work over session output/transcript
  SessionWatchdog: exposed(EXPOSED_MODEL), // stuck-judge over session output
  ResumeQueueDrainer: exposed(EXPOSED_MODEL_TOOL), // session state before a resume
  TopicIntentArcCheck: exposed(EXPOSED_USER_MODEL),
  SlackAdapter: exposed(EXPOSED_MODEL), // stall-confirm over session output
  InputClassifier: exposed(EXPOSED_USER), // inbound user message (R8 input-classifier — must stay exposed)
  SessionSummarySentinel: exposed(EXPOSED_MODEL), // summarizes tmux output
  TelegramAdapter: exposed(EXPOSED_MODEL), // stall-confirm over session output

  // ── Gates ──
  PromptGate: exposed(EXPOSED_USER_TOOL), // injection detection over inbound content
  OrgPolicyJudge: exposed(EXPOSED_ALL), // action target, content and the person's request
  ExternalOperationGate: exposed(EXPOSED_USER_TOOL), // in-content "user already approved" claims
  WarrantsReplyGate: exposed(EXPOSED_USER),
  UnjustifiedStopGate: exposed(EXPOSED_MODEL), // stop justification over session state
  AttributionJudge: exposed(EXPOSED_ALL), // notes, messages and logged rows
  DesignWorkClassifier: exposed(EXPOSED_ALL), // a spawn brief may quote user, model or tool content
  WorkBoardSpecApprovalJudge: exposed(EXPOSED_ALL), // card text plus constitution-check records merged from peers
  AnsweredBeforeJudge: exposed(EXPOSED_ALL), // outgoing text plus stored conversation rows
  StandingDecisionJudge: exposed(EXPOSED_ALL), // Outgoing text and stored card.
  OwnerPermissionAnswerJudge: exposed(EXPOSED_ALL), // the owner's typed answer plus the list it answers
  MessagingToneGate: exposed(EXPOSED_ALL), // reviews an outbound draft quoting user/tool content
  HubIntentClassifier: exposed(EXPOSED_USER), // inbound hub message
  CoherenceReviewer: exposed(EXPOSED_ALL), // reviews outbound coherence (draft + context)
  LLMSanitizer: exposed(EXPOSED_USER_TOOL), // definitionally judges untrusted inbound content
  OverrideDetector: exposed(EXPOSED_USER),
  TaskClassifier: exposed(EXPOSED_USER), // classifies a user task (R8 input-classifier — must stay exposed)
  FeedbackReadinessArbiter: exposed(EXPOSED_USER_TOOL), // feedback titles + canonical cluster metadata
  EcosystemIdeaReview: exposed(EXPOSED_USER_TOOL), // scrubbed files from other projects
  RestartGrantReader: exposed(EXPOSED_USER), // the owner's proven messages + quoted context
  WrittenProjectChoice: exposed(EXPOSED_USER),
  MachineWedgeJudge: notExposed(
    'structured probe readings only: fixed result and reason codes, numbers and booleans this agent measured; no external, user or model text reaches the prompt',
  ),
  FeedbackTriageArbiter: exposed(EXPOSED_USER_TOOL), // scrubbed feedback report text + cluster metadata
  FeedbackTriageSecondOpinion: exposed(EXPOSED_USER_TOOL), // the same scrubbed triage packet
  GoalPriorityExtractor: exposed(EXPOSED_USER), // verified operator message + quoted context
  AlignmentReviewer: exposed(EXPOSED_ALL), // operator priorities + model/tool-authored run focus
  'subscription-relogin-supervisor': exposed(EXPOSED_TOOL), // clamped provider-page state originates in browser DOM

  // ── Reflectors ──
  JobReflector: exposed(EXPOSED_MODEL_TOOL),
  crossModelReviewer: exposed(EXPOSED_TOOL), // reviews a spec document (file)
  ScriptJobSupervisor: exposed(EXPOSED_TOOL), // scrubbed script stdout from every machine
  JobTriageBackupCheck: exposed(EXPOSED_TOOL), // sampled script evidence may include untrusted server text
  JobAnomalyNarrator: exposed(EXPOSED_TOOL), // operator-authored job body is fenced but remains untrusted file content
  SelfKnowledgeTree: exposed(EXPOSED_MODEL_TOOL), // extracts over transcripts
  TreeTriage: exposed(EXPOSED_TOOL),
  TopicSummarizer: exposed(EXPOSED_USER_MODEL),
  ConversationGraphSuggestions: exposed(EXPOSED_USER_MODEL), // owner titles + model-written topic summaries; output is validated groupings only
  ContextualEvaluator: exposed(EXPOSED_USER_MODEL),
  RelationshipManager: exposed(EXPOSED_USER_MODEL), // extracts relationship facts from conversation
  StandardsConformanceReviewer: exposed(EXPOSED_TOOL), // artifact-vs-standard over files
  DiscoveryEvaluator: exposed(EXPOSED_MODEL_TOOL), // subagent output
  Usher: exposed(EXPOSED_USER), // routes an inbound turn
  TopicIntentExtractor: exposed(EXPOSED_USER),
  PreCompactionFlush: exposed(EXPOSED_MODEL_TOOL), // durable facts from a transcript
  InboxCatchUp: exposed(EXPOSED_ALL),
  FirstServiceOffers: exposed(EXPOSED_USER), // the person's own chat messages
  ContextLayerChunk: exposed(EXPOSED_ALL), // a transcript span: operator turns, agent prose and tool output
  ContextLayerH3: exposed(EXPOSED_ALL), // chunk/range summaries derived from transcript spans (operator turns, agent prose, tool output)
  FoldAudit: exposed(EXPOSED_ALL), // a handoff note quoting operator turns, agent prose and tool output
  FoldProbe: exposed(EXPOSED_ALL), // folded transcript spans and a throwaway session's answers
  TreeSynthesis: exposed(EXPOSED_TOOL),
  LLMConflictResolver: exposed(EXPOSED_TOOL), // divergent peer state = untrusted peer data
  openConversationBrief: exposed(EXPOSED_TOOL), // A2A peer content
  'a2a-checkin': exposed(EXPOSED_TOOL), // A2A peer-authored threads
  'correction-learning': exposed(EXPOSED_USER_MODEL),
  'intent-alignment': exposed(EXPOSED_ALL), // owner text, agent replies, and server reads (pull request, document and Work Board titles)
  'correction-class-review': exposed(EXPOSED_ALL),
  'completion-claim-verify': exposed(EXPOSED_MODEL_TOOL),
  'mentor-stage-b': exposed(EXPOSED_MODEL_TOOL), // mentor signals over mentee output
  'skillLearning.drafter': exposed(EXPOSED_USER_TOOL), // operator requests + the agent's own tool-call targets/args
  'skillLearning.reviewer': exposed(EXPOSED_ALL), // another family's draft + operator requests + tool-call outline
  'skillLearning.classifier': exposed(EXPOSED_USER_MODEL), // operator message text + model-proposed procedure keys folded by meaning
  ResumeValidator: exposed(EXPOSED_TOOL), // matches a resume UUID against topic/session state
  DashboardInsightEngine: exposed(EXPOSED_ALL), // summarizes page data that can embed user + model + tool content (fail-safe: never onto a non-injection door)

  // ── Jobs ──
  PipeSessionSpawner: exposed(EXPOSED_USER_TOOL), // spawns from (possibly user-authored) task descriptions
  CartographerSweep: exposed(EXPOSED_TOOL), // authors summaries over untrusted CODE

  // ── Argued NOT-EXPOSED (pinned shrink-only) — no live LLM callsite carrying untrusted content.
  //    This set mirrors LLM_UNTRUSTED_INPUT's argued-false set exactly (cross-checked by the ratchet). ──
  PromiseBeacon: notExposed(
    'no live LLM prompt — generateStatusLine/classifyProgress hooks are unwired at the construction site; no untrusted content can enter (matches its untrustedInput/bench-coverage exemption)',
  ),
  InteractivePoolCanaryJudge: notExposed(
    'judges a FIXED known-answer canary probe — the input is a constant, not external content; a planted instruction cannot reach it',
  ),
  AutoApprover: notExposed(
    'mechanical key injection + audit logging, no LLM prompt of its own; the upstream untrusted-judging callsite is InputClassifier.classify()',
  ),
  IntegrationGate: notExposed(
    'no LLM prompt of its own — delegates to JobReflector.reflect(); zero LLM-provider callsites of its own that see untrusted content',
  ),
  CoherenceGate: notExposed(
    'no callsite carries attribution CoherenceGate — all LLM calls flow through CoherenceReviewer.callApi(), classified exposed there',
  ),
  InputDetector: notExposed(
    'attribution-manifest alias only (a legacy prompt-pattern matcher); the live matcher calls with attribution PromptGate, classified exposed there',
  ),
};

/**
 * FD5b — resolve a component's STATIC injection exposure (fail-safe). Strips a
 * trailing "/segment" operation suffix + a leading "server:" prefix (mirroring
 * componentCategories.categoryForComponent) then looks the base up in the
 * exhaustive map. A missing/unknown component resolves EXPOSED (fail-closed): the
 * safe direction — an unclassified call is treated as if it could carry an
 * injection, so it is never routed onto a non-injection-safe door. Pure.
 */
export function resolveInjectionExposure(component: string | undefined): boolean {
  if (!component) return true; // fail-closed: no attribution ⇒ assume exposed
  const base = component.split('/')[0].replace(/^server:/, '').trim();
  const row = LLM_ROUTING_INJECTION_EXPOSURE[base];
  if (!row) return true; // unknown component ⇒ exposed (fail-safe skip)
  return row.exposed;
}

/* ────────────────────────────────────────────────────────────────────────────
 * S4 Increment A2 — nature-axis routing: door taxonomy, label registry, chains.
 *
 * These are the DATA half of the nature router (the resolver logic + wiring lives
 * in src/core/IntelligenceRouter.ts). Everything here is pure, read-only config
 * data — importing it changes NO behavior; it is actuated only when
 * `sessions.natureRouting` is enabled (dev-gated dark; dryRun-first).
 * Spec: docs/specs/nature-axis-routing.md — FD1 (doors), FD2 (chains), FD-LABEL/
 * FD4.1 (label→id registry), FD4 (harness-door allowlist), FD6 (critical gates).
 * ──────────────────────────────────────────────────────────────────────────── */

/**
 * A RoutingDoor is a concrete access path to a model (FD1), in two classes:
 *  - CLI doors — 1:1 with `IntelligenceFramework` (already wired).
 *  - Metered-API doors — NEW, wired in Increment B behind the FD12 money/PIN
 *    go-live. In Increment A they are DEFINED but always resolve as unavailable
 *    (skipped) — so no metered/paid door ever routes in this increment.
 */
export type RoutingDoor =
  | 'pi-cli'
  | 'grok-build'
  | 'codex-cli'
  | 'gemini-cli'
  | 'claude-code'
  | 'gemini-api'
  | 'openrouter-api'
  | 'groq-api';

/** CLI doors — coincide exactly with the `IntelligenceFramework` id set. */
export const CLI_ROUTING_DOORS: ReadonlySet<RoutingDoor> = new Set([
  'pi-cli',
  'codex-cli',
  'gemini-cli',
  'claude-code',
]);

/** Metered-API doors — Increment B; ALWAYS skipped (unavailable) in Increment A. */
export const METERED_ROUTING_DOORS: ReadonlySet<RoutingDoor> = new Set([
  'gemini-api',
  'openrouter-api',
  'groq-api',
]);

/**
 * A chain position (FD2): `{ door, model }` plus static flags. `model` is a
 * benchmark LABEL (`flash-lite`, `gpt-5.5`, `opus-4.8`) or a tier hint
 * (`fast|balanced|capable`); FD-LABEL resolves it to a concrete model id.
 */
export interface ChainPosition {
  readonly door: RoutingDoor;
  readonly model: string;
  /** Vault secret name backing a metered door (Increment B). */
  readonly keyRef?: string;
  /** Real-spend door — money-gated (Increment B). */
  readonly moneyGated?: boolean;
  /** `false` ⇒ this door must not take an injection-exposed call (FD5b; e.g. Groq). */
  readonly injectionSafe?: boolean;
  /** doc-tree / cartographer components may never route to any claude-code door (R6). */
  readonly claudeBanned?: boolean;
}

export type NatureRoutingChains = Readonly<Record<RoutingChain, ReadonlyArray<ChainPosition>>>;

/**
 * FD2 — the four v3 CLI-only chain defaults (config default). Authored using ONLY
 * Echo's real doors (no `openai-api`). Metered positions are present but resolve
 * unavailable until Increment B. An operator MAY override a chain wholesale
 * (subject to the FD4 resolve-time validation — a tracked A2.2 remainder).
 *
 * gemini-payg FD-G4: every METERED position (gemini-api, openrouter-api,
 * groq-api) is REMOVED, so the default chains hold only subscription doors.
 * Those positions had no effect while no metered door could dispatch; once a
 * pay-per-use lane is armed they would become real-money defaults. A metered
 * door is reached only through an explicit per-component opt-in (the door
 * policy's E3 list), never a default chain. A unit test pins this.
 */
export const NATURE_ROUTING_DEFAULT_CHAINS: NatureRoutingChains = {
  // Latency-sensitive quick-sort.
  FAST: [
    { door: 'pi-cli', model: 'gpt-5.5' },
  ],
  // Background quick-sort.
  SORT: [
    { door: 'codex-cli', model: 'gpt-5.4-mini' },
    { door: 'pi-cli', model: 'gpt-5.5' },
    { door: 'claude-code', model: 'balanced' }, // Sonnet-4.6 reserve
  ],
  // Careful judgment.
  JUDGE: [
    { door: 'pi-cli', model: 'gpt-5.5' },
    { door: 'codex-cli', model: 'gpt-5.5' },
    { door: 'claude-code', model: 'balanced' }, // Sonnet-4.6 reserve
  ],
  // Open-ended writing (WRITE is the sole Opus-via-CLI-exempt lane — FD4).
  WRITE: [
    { door: 'codex-cli', model: 'gpt-5.4-mini' },
    { door: 'claude-code', model: 'fast' }, // Haiku-4.5
    { door: 'claude-code', model: 'capable' }, // Opus-4.8 quality lane — allowed on WRITE (FD4)
  ],
};

/**
 * FD-LABEL / FD4.1 — the explicit per-door registry mapping a benchmark LABEL to a
 * concrete model id. This is the boundary A1 deliberately deferred: A1 clamps to the
 * `balanced` tier TOKEN; A2 pins the reserve to a CONCRETE id. The `claude-code`
 * `balanced` reserve pins to the versioned manifest id `claude-sonnet-4-6` (FD4 place
 * 1 — a tier label could resolve differently under a future CLI alias/remap; the
 * pinned concrete id can't). A tier hint NOT present here (`fast`, `capable`) is left
 * as-is and resolves downstream through the existing per-adapter tier map.
 */
export const ROUTING_LABEL_TO_MODEL_ID: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'gemini-api': { 'flash-lite': 'gemini-3.1-flash-lite' },
  'openrouter-api': { 'opus-4.8': 'anthropic/claude-opus-4-8', 'gpt-5.5': 'openai/gpt-5.5' },
  'claude-code': { balanced: 'claude-sonnet-4-6' },
  'codex-cli': { 'gpt-5.5': 'gpt-5.5', 'gpt-5.4-mini': 'gpt-5.4-mini' },
  'pi-cli': { 'gpt-5.5': 'gpt-5.5' },
  'groq-api': { 'gpt-oss-120B': 'openai/gpt-oss-120b' },
};

/**
 * The SINGLE sanctioned `claude-code` reserve model id for a bounded/gating
 * (FAST/SORT/JUDGE) chain (FD4 place 1). The allowlist clamp permits ONLY this id on
 * the claude-code door in those chains — deny-by-default — and clamps any other
 * claude-code selection down to it. Pinned to the concrete manifest id (NOT the
 * `balanced` tier label). Kept in sync with
 * scripts/model-registry-freshness.manifest.json (role `balanced-anthropic`).
 */
export const CLAUDE_CODE_RESERVE_MODEL_ID = ROUTING_LABEL_TO_MODEL_ID['claude-code'].balanced;

/**
 * FD6 — the critical-gate components (nature-B JUDGE safety gates + `MessageSentinel`,
 * a nature-A / R2-critical gate). Load-bearing for the resolver's empty-set branch: a
 * critical gate with no available door FAILS CLOSED (throw), never `no-route`. A gate
 * must carry a real nature entry (never a `chainExempt` filler — FD4 Adv5).
 */
export const NATURE_ROUTING_CRITICAL_GATES: ReadonlySet<string> = new Set([
  'MessagingToneGate',
  'CompletionEvaluator',
  'ExternalOperationGate',
  'LLMSanitizer',
  'CoherenceReviewer',
  'UnjustifiedStopGate',
  'SessionWatchdog',
  'StallTriageNurse',
  'ProjectDriftChecker',
  'MessageSentinel', // nature A, R2-critical
]);

/* ────────────────────────────────────────────────────────────────────────────
 * S4 FD4.2 / FD5c — the R-rule STRUCTURAL-EXCLUSION component sets (R6, R8).
 * Spec: docs/specs/nature-axis-routing.md FD5(c) §296-314.
 *
 * The R-rule lints split into two kinds. R3/R4/R5/R7 are POSITION bans over the
 * authored chains (a banned door/model must never appear in a given chain) —
 * they live as pure predicates in IntelligenceRouter.ts + the build-lint. R6/R8
 * are COMPONENT-scoped structural pins — they guard the per-component maps
 * (nature, injection-exposure) that live config can NEVER override, so they are
 * BUILD-LINT-only (a source edit is the only way to break them, and the lint
 * catches it). These two sets are the data those two lints assert over.
 * ──────────────────────────────────────────────────────────────────────────── */

/**
 * R6 (spec §298-307, absolute) — doc-tree / cartographer components carry
 * `claudeBanned`: NO chain position may route them to any `claude-code` door.
 * Nature routing must NOT re-open the Claude route `CartographerSweepEngine.
 * probeRouting()` already forbids (their authoring uses off-Claude doors only:
 * codex → groq). This set is the structural pin: the FD4.2 R6 lint FAILS the
 * build if any member is ever given a nature/chain whose positions include a
 * `claude-code` door — so a future edit can't silently re-open the Claude route.
 */
export const NATURE_ROUTING_CLAUDE_BANNED_COMPONENTS: ReadonlySet<string> = new Set([
  'CartographerSweep', // authors doc-tree summaries over untrusted CODE — Claude-banned (R6)
]);

/**
 * R8 (spec §308-310) — the input-classifier-nature components. They are marked
 * `injectionExposed` (so the FD5b injection gate skips any non-injection-safe
 * door for them) AND pinned OFF the `gemini-api/flash-lite` position (Flash-Lite's
 * one reproduced trap-fall is exactly the input-classifier slot). The FD4.2 R8
 * lint asserts (a) each member is `exposed: true` in LLM_ROUTING_INJECTION_EXPOSURE,
 * and (b) the `flash-lite` position is behind the metered gate (structurally
 * unreachable in Increment A) — so no input-classifier can land on Flash-Lite.
 */
export const NATURE_ROUTING_INPUT_CLASSIFIER_COMPONENTS: ReadonlySet<string> = new Set([
  'InputClassifier',
  'MessageSentinel',
  'TaskClassifier',
]);
