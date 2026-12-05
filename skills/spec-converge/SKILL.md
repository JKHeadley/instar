---
name: spec-converge
description: Iteratively review an instar-development spec with multi-angle internal reviewers (security, scalability, adversarial, integration, decision-completeness, lessons-aware) and real cross-model external reviewers routed through the agent's own installed CLIs (codex → GPT-tier, gemini → Gemini-tier; one pass per available family) until convergence, then produce a comprehensive ELI10 convergence report. Output is a spec tagged review-convergence — one of the two tags /instar-dev requires before it will touch instar source. NOT user-invocable; run by the instar-developing agent before any spec-driven /instar-dev work.
metadata:
  user_invocable: "false"
  audience: "instar-developing agent only — NOT end users"
---

# /spec-converge

**Audience:** the instar-developing agent. End users do not invoke this. Throughout this document, "the agent" refers to the instar-developing agent running the skill.

---

## What this skill does

Takes a spec file, runs multiple parallel reviewers against it, updates the spec to address their findings, runs another round, and repeats until convergence. Produces a final converged spec and a comprehensive human-readable report.

The purpose is to catch architectural, security, adversarial, scalability, and integration issues BEFORE code is written, not after. The single-reviewer pattern used by `/instar-dev`'s existing second-pass step has proven too narrow in practice — a four-reviewer parallel audit on the integrated-being ledger PR surfaced 14 serious issues that a single reviewer had missed. This skill bakes that multi-angle pattern in as the structural default for any substantive instar-dev work.

## When it runs

Before `/instar-dev` touches any instar source, the change's spec must pass through this skill. `/instar-dev`'s pre-commit hook refuses work unless:

1. The spec file has a `review-convergence: <timestamp>` entry in its frontmatter, written by this skill on successful convergence.
2. The spec file has an `approved: true` entry in its frontmatter, with `approved-by` naming who approved it and on what basis, written after reading the convergence report. The agent approves its own converged spec; the operator approves only a spec that amends the constitution or the protected list (the paths `.github/CODEOWNERS` assigns to an owner), or one their recorded instructions reserve to them.

Both tags must be present. Without them, `/instar-dev` is blocked.

## Input

One argument: the path to the spec file, relative to the instar repo root.

The spec file is a markdown document with YAML frontmatter. Minimum required structure:

```markdown
---
title: "Short title"
slug: "url-friendly-slug"
author: "agent name"
---

# Title

## Problem statement
[what is being built and why]

## Proposed design
[how it works, at enough detail to review]

## Decision points touched
[any block/allow/route gates the design introduces, removes, or modifies]

## Open questions
[things that need human input]
```

The skill adds `review-convergence`, `review-iterations`, `review-completed-at`, and (if provided) `approved` fields to the frontmatter on successful convergence.

## Phases

### Phase 1 — Initial review round

<!-- INSTAR:SPEC_RELATED_WORK -->
Collect related work from open projects and specs, open and recently merged PRs, and the project registry. Reuse `instar dev:claim-check` with paths and keywords, then check native projects and the registry. Record scope, source evidence, limitations and a reuse, extend or set-aside reason for each plausible match. Use `scripts/related-work-preflight.mjs --evidence evidence.json` to generate the section and `--spec path.md` to validate it and print the review digest. Keep private details in an authorized evidence record. Reviewers challenge missed overlap and the reported decisions. Carry the digest of the body reviewed into the report as its `related-work-review-sha256` line. The stamp writer refuses invalid evidence and a digest mismatch.
Pilot (Chief of Staff 9845b503, 2026-11-30; on the next five specs, with permanence decided after the fifth): before implementation is committed, answer three questions in the spec's `## Related work` section beside the reuse, extend or set-aside decisions. What is the smallest useful result? Which existing route or simpler approach can answer the first question, and what concrete requirement would it fail? If one step is held, what useful work is still authorized now? Name the concrete requirement each rejected option fails. Record in the convergence report whether these answers changed the decision or the first step. This adds no review stage and no gate.
<!-- /INSTAR:SPEC_RELATED_WORK -->

**Standards-Conformance Gate auto-invocation (MANDATORY, every round).** Before
spawning the reviewers, the agent calls the constitution inspector against the spec
and feeds its report into the round as a reviewer input:

```bash
AUTH=$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('authToken',''))" 2>/dev/null)
PORT=$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('port',4040))" 2>/dev/null)
curl -sS -m 200 -X POST -H "Authorization: Bearer ${AUTH:-$INSTAR_AUTH_TOKEN}" -H 'Content-Type: application/json' \
  -d "{\"specPath\": \"$(realpath docs/specs/<slug>.md)\"}" \
  "http://localhost:${PORT}/spec/conformance-check"
```

The report is SIGNAL-ONLY (it never blocks — Signal vs. Authority), but it is not
optional to RUN: its per-standard flags are handed to the reviewers alongside the
spec (the lessons-aware reviewer in particular must engage every flagged standard),
and the convergence report's Iteration Summary records one line per round —
`Standards-Conformance Gate: ran (N flags)` or, honestly, `unavailable: <reason>`
(server down / route 503). An unavailable gate NEVER blocks convergence, but a
SKIPPED-without-reason gate fails report validation. This closes the 2026-06-12
finding (topic 13481): the gate shipped 2026-05-24 explicitly staged for this exact
wiring, and the staging lived only in prose — zero runs in 19 days. Auto-invocation
is now part of the round itself, not a remembered follow-up.

The skill spawns reviewers in parallel:

**Internal reviewers (Claude subagents):**

**Weighing the lenses.** Wherever a lens below says "MATERIAL FINDING", it means the finding is
DESIGN-class *if the change actually touches that lens's surface* (Phase 3, criterion 1). A lens
that does not apply to this change says so in one line and raises nothing. Each finding is weighed
by likelihood and cost against the size of the change; a lens is a question to ask, not a quota to
fill.

- **Security.** Attack surfaces, leaks, privilege escalation, auth on endpoints, prompt injection vectors, rotation races.
- **Scalability/performance.** Hot-path cost, concurrent writes, memory churn, fail-open semantics, hook latency.
- **Adversarial.** Misbehaving-session scenarios — bad-entry poisoning, self-reinforcing loops, stale claims, authority ambiguity, kind gaming.
- **Integration/deployment.** Migration, backup/restore, multi-machine, config knobs, dashboard surface, rollback. Is the declared change class right? If in doubt, ask for the `class-challenged` label (docs/specs/fix-classification.md §10). **Multi-machine posture (Cross-Machine Coherence — mandatory check):** every feature/state surface the spec introduces must declare its posture when the agent runs on more than one machine — replicated (named replication path) / proxied-on-read (named merged read) / machine-local BY DESIGN (with the reason). A spec whose features silently assume a single machine is a MATERIAL finding: ~20 features shipped machine-blind before this check existed (2026-06-12 audit, topic 13481; MULTI-MACHINE-SEAMLESSNESS-SPEC is the cleanup bill). Probe specifically: user-facing notices (one-voice gating?), durable state (strands on topic transfer?), generated URLs (survive machine boundaries?). **Standard A — reject an UNDEFENDED machine-local (default is `unified`):** a *declared* posture is no longer enough — the DEFAULT posture is `unified`, and an undefended `machine-local` is itself a **MATERIAL FINDING** (this is the upgrade from "accepts a declaration" to "requires the correct default"; the tiered-intelligence consult-memory shipped machine-local-by-design and survived seven rounds because the check only tested for an *answer*). A machine-local surface is allowed ONLY with a `machine-local-justification: <key>` marker — one labeled `key: value` line per machine-local surface inside the spec's `## Multi-machine posture` section — whose `<key>` is drawn from a **CLOSED taxonomy**: `physical-credential-locality` (a login / key / token / service-binding that physically lives on one disk — e.g. a Claude OAuth login, a browser profile's cookies, a Telegram bot token + the forum/topic ids it namespaces), `hardware-bound-resource` (bound to specific physical hardware), or `operator-ratified-exception` (the operator explicitly ratified it — this key MUST cite a machine-verifiable, existence-checkable artifact ref: a commit SHA, a registry key, or a resolvable URL, NEVER a bare topic+date). Other locality reasons (availability, privacy/data-residency, cost/latency, an intentional per-machine cache) are DENIED by default — each is either not a real locality *requirement* or must be routed through `operator-ratified-exception`; a fourth key is a constitution-bound operator decision, never an author's convenience. The check is **BIDIRECTIONAL**: an *infeasible* `unified` (a surface that is inherently credential/hardware-bound but declared — or left to default — `unified`) is EQUALLY a MATERIAL FINDING, because "just claim unified" would otherwise be the trivial dodge (and invites an unsafe attempt to replicate a credential). The reviewer INDEPENDENTLY CONTESTS correctness in BOTH directions: a marker whose key is *present* but substantively *wrong* is still a finding — the marker's PRESENCE never satisfies the CORRECTNESS check (this spec's own first draft mislabeled its per-machine hub `hardware-bound-resource`; the correct key was `physical-credential-locality`, and this rule is what catches it). `operator-ratified-exception` is the escape hatch — treat each use as worth surfacing for operator visibility so the hatch can't quietly become the path of least resistance. (Signal vs. Authority: the `machine-local-justification` marker is the cheap deterministic signal; THIS reviewer holds the semantic authority. The purely-deterministic marker LINT lands with the registry ship, hard-sequenced — until then this reviewer + the per-spec `POST /spec/conformance-check` gate surface a missing/wrong marker; do NOT claim a no-LLM deterministic parse exists yet.)
- **Decision-point classification (Judgment Within Floors — structurally-checked question).** *"Does `## Decision points touched` classify every decision point as `invariant` (with justification) or `judgment-candidate` (floor + arbiter declared, or an argued exemption)? Refuse the tag if the section or a classification is missing."* Every spec that touches a decision point — anything that gates information flow, blocks actions, constrains agent behavior, or chooses among competing signals — MUST carry a `## Decision points touched` section classifying each one: `invariant` (deterministic by design, with the justification stated) or `judgment-candidate` (the deterministic floor + arbiter are declared per the **Judgment Within Floors** standard in `docs/STANDARDS-REGISTRY.md`, or an argued exemption is recorded). The reviewer INDEPENDENTLY CONTESTS correctness in BOTH directions (symmetric to Standard A's marker-correctness rule): an `invariant` label on a genuinely competing-signals point is a MATERIAL FINDING — static rules at those points are the proven failure class (the 2026-07-10 duplicate-session incident's `open-commitment`/`not-lease-holder` heuristics); a `judgment-candidate` without a complete floor (bounded action space, conservative default, fallback ladder ending at a deterministic rung) is EQUALLY a finding. The deterministic half is enforced STRUCTURALLY: `write-convergence-tag.mjs` refuses to stamp the convergence tag when the section or a per-row classification is missing (Structure > Willpower; the section's presence is the cheap signal, THIS reviewer holds the semantic authority). Grandfathering: specs already past round 1 when this gate landed are exempt via the script's `GRANDFATHERED_SLUGS` allowlist (hardcoded in source, extended only by PR — never config). A spec with genuinely NO decision-point surface satisfies the gate with a section stating `*(none)*`.
- **Self-Heal Before Notify (Standard B — escalation-gate review-check).** A spec that adds a **monitor / watcher / recurring-or-automated notice source** which raises operator notices MUST place its operator-facing attention-raise DOWNSTREAM of a `selfHealAttempted && selfHealExhausted` signal — the escalation path is UNREACHABLE on first detection. A first-detection escalation on a `recoverable` degradation is a **MATERIAL FINDING**. (Scope: a one-shot conversational reply is NOT a watcher and pays no self-heal cost.) The watcher MUST DECLARE, and the reviewer INDEPENDENTLY CONTESTS: (a) its self-heal step + `remediation-actions` — the concrete operations it invokes (re-register / restart / re-deliver); a no-op that merely flips `selfHealAttempted = true` to unlock escalation is a MATERIAL FINDING, and each side-effecting action MUST carry an idempotency guard + a compensation/rollback (a heal retried over a half-completed action is how these loops corrupt state); (b) that step's P19 brakes (per *No Unbounded Loops*) — `max-attempts`, `max-wall-clock`, `backoff`, `dedupe-key`, `breaker` (INCLUDING flapping: N heals of the same break within a window auto-reclassify to critical and escalate — a structural backstop a `recoverable` label can NEVER waive, per *Distrust Temporary Success*), `max-notification-latency` (an explicit duration WITH units, e.g. `120s`, and ≤ the constitutional ceiling at the registry key `standards.selfHealBeforeNotify.recoverableLatencyCeiling` — a recoverable watcher MUST tell the operator even while self-heal is still running once this ceiling passes; a missing/unitless value is a MATERIAL FINDING and a missing ceiling fails CLOSED = escalate-sooner), `audit-location` (a scrubbed, metadata-only trail — never raw secrets); (c) the severity `class` of each degradation — an **irreversible / data-loss / security** class escalates IMMEDIATELY (on the SAME detection tick, no heal-gate delay interposed) and self-heals CONCURRENTLY (notify-and-heal), while everything else is `recoverable`; a critical degradation MISLABELED `recoverable` to unlock the heal-first path is a MATERIAL FINDING (presence of a class field never satisfies the CORRECTNESS check — symmetric to Standard A's marker-correctness rule). Composes with *No Silent Degradation*: routing to self-heal is NEVER swallowing — every detection + heal attempt is audited, the audit trail IS the report, and the operator is the last resort, not the silent-drop alternative. The FIRST runtime application MUST extract the pattern into a reusable `SelfHealGate` — a THIN declaration + assertion layer over Instar's EXISTING in-process P19 breaker primitives (CrashLoopPauser and the breakers already threaded through the monitors), NEVER a new external workflow engine — plus a shared conformance fixture that exercises the stateful paths (unreachable-before-exhaustion, observable remediation evidence, flapping auto-escalation, and the latency backstop firing mid-heal). That runtime application is a downstream build task registered under Close the Loop, deliberately outside this review-check's own boundary — this bullet ships the review lens + the pattern, the code application follows.
- **Verify the State, Not Its Symbol — evidentiary review-check (P20).** For EVERY detector, metric, or gate the spec introduces, the spec MUST DECLARE: (a) the **SYMBOL** it reads (including a string, file presence, count, or rate); (b) the real-world **STATE** it claims that symbol proves; (c) the **independent corroboration** that is causally tied to that state and isolated from incidental writes by the subject; and (d) the explicit result when the symbol is **unmeasurable**, including the least-harmful action for that decision point. The reviewer then INDEPENDENTLY CONTESTS the declaration **BIDIRECTIONALLY**: can the symbol be present while the claimed state is absent, and can the claimed state be present while the symbol is absent, stale, invalid, or unavailable? A spec that treats a string, file presence, count, or rate as PROOF without naming both the corroboration and the unmeasurable case has a **MATERIAL FINDING**. A second proxy is not corroboration merely because it is different, and an unmeasurable value must remain explicit `unknown` rather than collapse to a flattering or alarming fabricated value. This is deliberately a full-context reviewer judgment, NOT a deterministic lint: mechanical searches may produce useful signals, but they do not hold blocking authority.
- **Decision-Completeness.** (Autonomy Principle 2 — `docs/specs/AUTONOMY-PRINCIPLES-ENFORCEMENT-SPEC.md` Piece 2.) Enumerates every point where the building agent would have to **stop mid-run and ask the user**. Each must be either **frontloaded** into a `## Frontloaded Decisions` section or explicitly tagged **cheap-to-change-after** because the work ships behind a named dark/dry-run/read-only phase. The reviewer **CONTESTS every cheap tag** — it independently asserts reversibility, and a closed non-cheap taxonomy overrides any tag: anything touching **durable external side-effects, money, identity, or a published/user-visible interface is NEVER cheap**, regardless of a "ships dark" label. A contested tag the reviewer rejects is a **material finding that blocks convergence**. Prompt: `templates/reviewer-decision-completeness.md`. Applies to ALL specs through this skill (D7) — no size gate, no per-spec override (D11; the rejected `disposition: override` escape hatch would reopen the exact skip-hatch Principle 2 closes).
- **Lessons-aware.** Loads the canonical Instar Design Principles + Lessons Learned index (`docs/INSTAR-DESIGN-PRINCIPLES-AND-LESSONS.md`) plus the running agent's local `.instar/memory/feedback_*.md` entries, then checks the spec for (a) direct contradictions of documented principles/lessons, (b) applicable lessons the spec fails to engage with, (c) behavioral lessons violated by agent-facing surfaces the spec proposes, and **(d) FOUNDATION/SUBSYSTEM AUDIT — the design the spec TESTS, EXTENDS, or BUILDS ON, not just the spec's own surface: does that foundation violate a known standard or repeat a known mistake?** The audit MUST reach one layer below the spec boundary. A spec can be internally clean while faithfully testing or extending a flawed foundation — e.g. a test-harness spec that correctly proves a permission gate which *itself* holds brittle blocking authority in violation of Signal-vs-Authority, or an extension spec built on a subsystem with an unaddressed gap. Taking the underlying subsystem "as given" is exactly how a standards violation survives review: the spec passes, the foundation's flaw is never weighed. When the foundation is flawed, the finding is "this spec is sound but the subsystem it depends on violates standard X / repeats mistake Y — surface it before building on/around it." Catches the "Phase 2" anti-pattern, the spec-converge-pre-auth-circular failure mode (see `feedback_spec_converge_pre_auth_circular`), and the foundation-not-audited gap (the Slack-permission-gate brittle-enum-as-authority that the harness convergence cleared because it audited only the harness, 2026-06-09).

<!-- INSTAR:SPEC_EXPERIENCE_REVIEW -->
**Experience fit is part of the mandatory Lessons-aware review**, including abbreviated rounds. Use Q5 in `templates/reviewer-lessons-aware.md`: independently compare the proposed ordinary journey with the person's stated outcome, and, where approvals or trust are involved, contest both needless repeat asks and coverage the record does not support. Record the source, contrasting cases, evidence limits and disposition in the report's **Experience fit** section. This is a contextual reviewer judgment under the existing convergence process, not a new numerical gate or permission rule. A rule-by-rule no-conflict result alone does not establish that the design delivers the person's goal.
<!-- /INSTAR:SPEC_EXPERIENCE_REVIEW -->

**External reviewers (cross-model, via the agent's own installed CLIs — one pass PER AVAILABLE FAMILY):**

The external "cross-model" pass is a set of independent non-Claude reads that sit *outside* the Claude family to catch the blind spots Claude models share. It is **real**, routed through the agent's own CLI logins (`codex login` → GPT-tier, gemini OAuth → Gemini-tier; no new API key, no new network dependency), and implemented in code — NOT a hand-wave. **Family diversity is the point**: GPT and Gemini catch different failure classes, so the pass runs ONE review per available family (detect-all), not first-match-only. Run it like this:

1. **Detect** every supported reviewer framework that is installed + authed:
   ```bash
   node skills/spec-converge/scripts/cross-model-review.mjs --spec <spec-path> --detect-only --state-dir .instar
   ```
   Returns `{ available, frameworks: [...all available...], inactive: [{ framework, reason, source? }], resolvedModulePath, resolvedModuleVersion?, skippedStaleModule?, framework?, model?, reason? }` (the single-framework fields remain for back-compat). `--state-dir` records the detection into the **durable framework-activation history** (`state/framework-activation-history.jsonl`) — the standing-framework baseline the mandatory-check in Phase 3 reads. `available:false` → set the fallback flag (see Phase 5) and continue internal-only **only if the mandatory-check permits it** (Phase 3). **Never block.**
   - **The newest instar module is loaded**, and `resolvedModuleVersion` says which; when a checkout's `dist/` was skipped as older than the installed package (or older than its own `package.json`: a stale build), `skippedStaleModule` names it and one stderr line says to rebuild. Read it when a reviewer's model looks wrong: a stale `dist/` was how every codex review pinned a refused model on 2026-11-28.
   - **Detection is honest about the last real review**: a framework whose latest recorded outcome is `client-retired`, or `model-unsupported` on two distinct models, is listed under `inactive` with that reason, `source: 'last-review-outcome'` and `probe: true`, instead of `available`. **Recovery is part of every convergence:** at round 1, run step 2 with `--family <id>` for EVERY `probe: true` entry as well as for the available families (a round-1 `--family` call always probes); one successful review records `ok` and the family is available again, a refusal records why and rounds 2+ skip it for this run.
   - **Mint one run id per convergence** at round 1 — `RUN_ID="converge-$(date -u +%Y%m%dT%H%M%SZ)-$RANDOM"` — and pass `--run-id "$RUN_ID" --round N` to every external call below. It identifies THIS convergence's outcome records (without it the wrapper falls back to the spec's content hash and says `runIdSource: 'spec-hash'`; two convergences started from identical text would then share an identity).

2. **Run** one external review per available family — pass the spec plus the same architectural context docs the internal reviewers receive (the docs the spec references):
   ```bash
   node skills/spec-converge/scripts/cross-model-review.mjs \
     --spec <spec-path> --family codex-cli --state-dir .instar --run-id "$RUN_ID" --round N \
     --context docs/foo.md --context docs/bar.md
   node skills/spec-converge/scripts/cross-model-review.mjs \
     --spec <spec-path> --family gemini-cli --state-dir .instar --run-id "$RUN_ID" --round N \
     --context docs/foo.md --context docs/bar.md
   ```
   Each emits a JSON `ReviewerResult` on stdout: `{ status, framework?, model?, verdict?, findings?, reason?, detail?, attempts?, refusedModels?, flag, crossFamily, runId, runIdSource }`. Fold each `findings` into the round alongside the internal reviewers'. `status:'degraded'` (framework present but the call failed — timeout / error / rate-limited / model-unsupported / client-retired) is a *partial* cross-model pass for the round: fold in whatever came back and record the `degraded` flag **with its `detail`** in the iteration log — it does **not** collapse to `unavailable`. (Omitting `--family` keeps the old single-pass first-match behavior for existing callers.)
   - **`detail` is the real reason in plain words** (`codex refused model gpt-5.5 on this account`, `gemini client retired by the vendor`, `provider error (Error, exit 127, binary-not-found)`), built from fixed templates only — never the provider's own text. Quote it in the round log; the frontmatter reason keeps the class and model.
   - **A refused codex model is retried once** on the other reviewer-grade model, through the same canary; `attempts` lists every attempt and `model` is the one that ran. `refusedModels` lists what the account refused.
   - **`--codex-model sol|astra`** pins the codex model for one run (any other value, or another `--family`, is refused). Record the override in the round log (the result carries `codexModelOverride`).
   - **Rounds 2+ skip a dead family for this convergence only**: when an outcome with the same run id already shows the family retired or refused on two distinct models, the call is skipped with `skippedThisRound: true` and a templated `detail`. Log it as a recorded refusal with its reason (Phase 3 below says why that is not a deactivation).

**Anthropic clean-door reviewer (`--family claude-code`) — a clean-door SECOND READ, NOT a cross-model opinion (REVIEWER-DOOR-REWIRING).** A third family reads the spec through the clean `claude -p` door on the strongest model (`claude-fable-5`), off the measured-penalized `opus × coding-harness` pair. It is **config-gated** (`specConverge.reviewers.anthropic.enabled` — omitted ⇒ live on a development agent, DARK on the fleet) and its result carries `crossFamily: false`, so it books into its OWN disclosure field **`clean-door-anthropic-review: claude-code:<model>`** — NEVER the `cross-model-review:` flag. A claude-only round therefore aggregates to `degraded-all-rounds`/`unavailable` exactly as before; the clean-door read can never launder a cross-model pass. Run it (when enabled) exactly like the others: `--family claude-code`. **D7 per-round-model disclosure:** the six INTERNAL reviewers run on the authoring session's model (opus, or `claude-fable-5` under tier-escalation — a quota-refused escalation silently drops them to opus-via-harness); record the ACTUAL per-round session/subagent model in the iteration log so a silent drop to opus is VISIBLE, not assumed.

Two structural guards on the pass:

- **Fail-loud model canary.** Model selection is dynamic (the `'capable'` tier resolved per framework — never a pinned name), and a tier word that falls through resolution (`'capable'` is not a model) is caught by `isConcreteReviewerModel` BEFORE the provider is invoked: the round degrades loudly with reason `model-resolution-canary` instead of silently selecting a dead reviewer.
- **Trusted-provider allowlist.** `--family` only accepts frameworks on `TRUSTED_REVIEWER_FRAMEWORKS` (`codex-cli`, `gemini-cli`, `claude-code` — first-party OAuth CLI adapters). The full spec text is handed to the reviewer, so it must NEVER be sent to a custom/base-URL endpoint; **pi-cli is deliberately excluded** from cross-model review for this reason (its provider may be a custom endpoint). An untrusted family is refused with `reason: 'untrusted-framework'`; a trusted-but-config-disabled family (the `claude-code` clean-door family on the fleet) is refused with `reason: 'no-supported-framework'` (trusted-egress ≠ enabled). The `claude-code` clean-door call is additionally hardened to codex-door parity for the untrusted spec text (empty allowed-tools, `--strict-mcp-config`, neutral scratch cwd, stdin prompt, env allowlist) — a spec under review is untrusted inbound text.

The detection + invocation + parsing live in the unit-tested `src/core/crossModelReviewer.ts` module (built to `dist/core/crossModelReviewer.js`); the script is a thin file-I/O wrapper. codex and gemini are the supported frameworks in an extensible registry (`SUPPORTED_REVIEWER_FRAMEWORKS`) — further first-party CLIs plug in there with **no skill change**.

Each internal reviewer receives the spec, the architectural context docs referenced in the spec (`docs/signal-vs-authority.md`, `docs/integrated-being.md`, relevant subsystem docs), and a prompt specific to their perspective. Each produces a structured finding list.

The **six internal reviewers + the cross-model external passes** run in parallel (one external read per available supported family — the honest mechanism, not three phantom API models). Their findings are collected.

<!-- FIXED_LIMIT_CONTEST -->
**Fixed limits require an independent contest, every round.** The decision-completeness and lessons-aware reviewers inventory every fixed behavioral limit throughout the spec (rates, counts, sizes, growth ceilings, retirement thresholds and qualitative quotas), treating each as a judgment-candidate by default. Their reports state the location/boundary, claimed basis, independent evidence, a legitimate counterexample it rejects (or "no legitimate counterexample found" for a genuine floor), and a verdict, or `fixed-limits: none`. An invariant needs `basis: irreversible-consequence`, `basis: enumerable-domain`, or `basis: external-constraint`, plus `; evidence: <specific consequence, domain or source>` on the same decision row. In tables, classification is the second cell; in bullets, write `- decision — classification; basis: ...; evidence: ...`. The tag writer refuses missing declarations; reviewers contest whether the evidence actually establishes a floor AND why this exact boundary follows. A label or a circular reason such as "deterministic counts", "fixed cap", or repeating the rule is MATERIAL / DESIGN and prevents convergence until resolved. A populated field is not proof. Keep genuine evidenced floors; otherwise require intelligent assessment within a complete deterministic floor and named arbiter, not a replacement arbitrary cap. The live Standards-Conformance Gate checks the same failure class as an advisory signal. No deterministic numeric detector is given semantic blocking authority.

**Code-backed reviewer — the Standards-Conformance Gate (auto-invoked).** Alongside the internal reviewers + the cross-model external pass, call the live gate: `POST /spec/conformance-check` with the spec (body `{ "specPath": "<path-within-specsDir>" }`, or `{ "markdown": "<spec text>" }`). Unlike the prompt-driven reviewers, the gate is *code that reads the living constitution* (`docs/STANDARDS-REGISTRY.md`) and returns a per-standard report — `ok` / `at-risk` / `n/a` + a reason for every standing standard. Fold its `at-risk` entries into the round's findings. It is the structural complement to the Lessons-aware reviewer: lessons-aware reads the lessons doc + local memory (prompt-driven); the gate reads the constitution itself (code), so a registry edit can never be silently missed. **Signal-only:** advisory — it surfaces violations, it does not block (blocking authority is the separate, later `scg-blocking-authority` follow-up, per *Signal vs. Authority*). **Fail-open:** if the gate is disabled/unreachable (503) or returns `degraded: true`, note that the constitutional pass was not authoritative and continue — a down gate must never stall spec review. (This auto-invocation is the dogfood-to-ship enforcement of the **Self-Hosting** standard — the gate now *runs* at spec-review rather than being a step the author must remember.)

<!-- INSTAR:CONFORMANCE_NOT_CHECKED -->
**A check that did not run is not "0 flags".** When `POST /spec/conformance-check` answers `checked: false` (`report.degraded: true`), the spec was NOT checked: the empty findings list means nothing. Record that round as `Standards-Conformance Gate: unavailable: <notChecked>`, never as `ran (0 flags)`, and never call the spec clean anywhere (report, frontmatter, message). The same holds for the fit judgment when `fitChecked: false` (verdict `not-checked`). The check reads a spec whole; a spec too long for the model comes back `too-long`: shorten it and run the check again on the whole shortened text. Never present checks of separate parts as the check of the spec: until one run reads the text that goes for approval whole, that text is not checked. Give the request at least 200 seconds (`curl -m 200`): the route's own budget is 180, and a reply that times out, comes back empty or is not JSON counts as `unavailable`, never as `ran (0 flags)`. The check also varies between runs: when its result is what you hand an approver, report every run you made of the exact text (each run's count and standards, and any run that did not check), never only the cleanest. One completed run is a sample, so a second is usually worth it (your judgment; not after a refusal that would repeat on the same text, such as too long or no provider). The approval reviewer (B25) checks what you report against every recorded run of that text.
<!-- /INSTAR:CONFORMANCE_NOT_CHECKED -->

**The lessons-aware reviewer is not optional**, even in pattern-instance abbreviated convergence. Abbreviated convergence may skip external models (one round instead of multiple) but must NOT skip the lessons-aware pass — that's the only defense against the circular self-verify problem documented at `feedback_spec_converge_pre_auth_circular`. When a spec author runs convergence on their own spec, the lessons-aware reviewer is the structural check that catches what the author missed.

### Phase 2 — Spec update

The skill reads all findings, groups duplicates, prioritizes by severity, and rewrites the spec to address each DESIGN-class finding. PRECISION-class findings go to `## Left behind` and are not worked into the spec (a one-line fix in passing is fine).

The spec update is ONE coherent edit of the spec document — not one patch per reviewer. The agent treats the findings as a single synthesis input.

Every update preserves the spec's structure. Changes are additive (new sections for new concerns) or rewrites of existing sections (when a finding reveals a design flaw).

### Phase 3 — Convergence check

After the spec is updated, the skill runs another full review round (the six internal reviewers + the cross-model external passes, in parallel, on the updated spec).

#### Delta-gating the external passes (mandatory, but not blindly every round)

The externals are **MANDATORY on round 1 and on any round where the spec's reviewable body changed** since the last external pass. "Changed" is decided by content hash, not memory:

```bash
node skills/spec-converge/scripts/cross-model-review.mjs --spec <spec-path> --hash-only
```

prints `{ hash }` — `hashSpecReviewableBody`'s sha256 of the spec with the leading YAML frontmatter stripped and line endings normalized, so tag-writes and approval edits never change it. Record the hash alongside each external pass; when a later round's hash equals the last external pass's hash, the externals for that round are **skipped-with-logged-note** (the iteration log records "externals delta-skipped: body unchanged since round N, hash <prefix>"). This is the cost answer — redundant re-reviews of an unchanged spec are killed — and it does **NOT** count as `skipped-abbreviated`: the spec still received its external review of this exact content.

#### The mandatory-check (durable standing-framework baseline)

The external passes are **NON-SKIPPABLE** whenever a non-Claude framework was **active at ANY point in the last 7 days** per the durable activation history:

- The check is `wasNonClaudeFrameworkActiveWithin(stateDir, 7)` (exported from `src/core/crossModelReviewer.ts`), read from `state/framework-activation-history.jsonl` — the file every `--detect-only --state-dir` invocation appends to.
- A **just-before-converge deactivation does not exempt the spec**: activation is judged against the recorded lookback window, never a just-in-time reading. A framework deactivated inside the window keeps externals mandatory.
- A **mid-converge deactivation** (frameworks available at round 1, gone at round N) is logged in the iteration log and **fails report validation**. A recorded `model-unsupported` or `client-retired` outcome (the script's `--run-id`-scoped skip on rounds 2+, with its reason in the result's `detail`) is a reviewer that REFUSED and said why, not a deactivation: it is recorded in the iteration log with that reason and does not fail validation, and it never lifts the mandate.
- The advisory "externals unavailable" floor (Phase 5's `unavailable` flag) is legitimate ONLY for an agent that has been genuinely single-framework across the whole lookback — a recorded standing fact, not a 30-second-old flip.

<!-- FRACTAL_8020_TRIAGE (CMT-917) -->
Convergence criteria (BOTH must hold — additive, per Autonomy Principle 2):

1. **Fractal 80/20 convergence: a round finds nothing that would change what gets BUILT.**

   Convergence means the review has stopped changing the build. It does NOT mean every long-tail
   issue is resolved (operator ruling, 2026-10-22, topic 127831: one requested feature spent 18
   rounds here and was still unbuilt 14 hours in).

   **Each reviewer CLASSIFIES every finding it raises — the class is declared, never inferred by the
   comparator from wording:**

   - **DESIGN-class** — changes what would be BUILT or how it would BEHAVE. Architecture; a safety,
     security, scalability, or integration property; a decision point's classification or floor; a
     multi-machine posture; a missing failure mode; **or a statement in the spec that is factually
     WRONG about the system** (a false rollback claim is design-class, not precision).
   - **PRECISION-class** — improves the DOCUMENT without changing what would be built: contract
     wording, naming, scope-bound phrasing, an added caveat, a clarified example, a long-tail edge
     case whose cost is out of proportion to its likelihood.

   **Precision findings are NOT iterated on.** They are listed in the report's `## Left behind`
   section (one line each). Fix one in passing only if it is a one-line edit; never re-run a round
   for it. Only a DESIGN-class finding sends the spec back to Phase 2.

   **One quiet round is enough.** Because precision findings no longer grow the spec, the surface
   stops growing and a single round with zero DESIGN-class findings converges.

   **Round cap by size** (the `/instar-dev` tier): **Tier 1 (small, reversible): 3 rounds.**
   **Tier 2+ (large, irreversible, or security-sensitive): 6 rounds.** At the cap, stop: if the
   remaining design findings are about safety, security or data loss, exit `convergence-failed`
   and ask the operator; otherwise record them in `## Left behind` as accepted risks with one line
   of reasoning each, and converge.

   (A cheap-to-change-after tag the Decision-Completeness reviewer contested and rejected is
   DESIGN-class — it asserts reversibility the reviewer denies, which is a claim about behaviour.)

   **Honest limit:** the classification is a reviewer's judgment. A reviewer that mislabels a design
   defect as precision can end the loop early, which is why the report records each round's class
   counts and lists every left-behind item, so a suspiciously quiet round is visible.
2. **Zero unresolved user-decisions remain in `## Open questions`.** A spec cannot converge while a live decision is still parked on the user — every open question must be resolved into a `## Frontloaded Decisions` entry (or a contested-and-surviving cheap-to-change-after tag) before convergence. This is enforced STRUCTURALLY: `write-convergence-tag.mjs` refuses to stamp the tag while `## Open questions` contains unresolved entries, so the criterion cannot be skipped by prose (Structure > Willpower).

A lightweight LLM (Haiku-class) compares the new round's findings to the prior round's findings and emits a
boolean `converged: true|false` with reasoning. It consumes each finding's DECLARED class — it must not
re-classify from wording, because the reviewer that raised a finding is the one that knows whether it changes
what would be built. It also emits `designFindings` and `precisionFindings` counts per round so the
quiet-round verdict is auditable rather than asserted. Human-readable comparison log is retained.

**Not converged** → back to Phase 2.
**Converged** → Phase 4.

Hard cap: 3 rounds for Tier 1, 6 for Tier 2+ (see criterion 1 for what happens at the cap).

#### Aggregating per-round cross-model outcomes into ONE spec-level flag

Convergence runs **multiple rounds**, but the spec gets **one** final `cross-model-review:` value. Each round's cross-model pass returns a `ReviewerResult` with a per-round status (`ok` / `degraded` / `unavailable`); the skill **tracks the per-round outcomes** and computes the final flag with `aggregateRoundOutcomes(rounds, { skippedAbbreviated })` (exported from `src/core/crossModelReviewer.ts`). The rule:

- **`skipped-abbreviated`** — the author opted out of the external pass entirely (abbreviated mode). No round attempted it. (Wins over everything; nothing was tried.)
- **`codex-cli:<model>`** (the clean RAN flag) — **any** round got a successful external pass. One genuine outside opinion is enough to say the spec received real cross-model review; the freshest successful round's flag is used.
- **`degraded-all-rounds`** — a framework was present in the rounds but **zero** rounds succeeded (every attempt degraded: timeout / error / rate-limited / **`context-incomplete`**). `context-incomplete` is the *Never Silently Cut the Data a Decision Depends On* refusal: the load-bearing context (parent design, standards registry, lessons doc) did not fit the reviewer prompt IN FULL, so the reviewer was never asked — a review conducted without the design it must check against is not a review. The `reason` names exactly which docs were lost. The remedy is a SMALLER, reviewable spec (or a smaller parent), never a raised budget: `CONTEXT_BUDGET_BYTES` is transport-derived and its derivation is recorded beside it. This is the case the aggregate exists to surface: **"converged having never once received a real external opinion."** It is treated **as loud as `unavailable`** — it must show up at SPEC level (the banner above + the frontmatter flag), not hide in per-round degraded notes.

  **`context-undeliverable` — the sibling refusal (2026-08-22).** When a load-bearing doc's OWN size exceeds the WHOLE budget, no spec size can admit it and "use a smaller spec" is unfollowable advice. The live case is the standards registry (>450KB against a 256KB budget): **do not pass it as `--context`.** The constitution is already checked by the code-backed Standards-Conformance Gate above, which reads the registry properly; attaching it here only guarantees a refusal. (Both refusals are emitted from `runCrossModelReview`, which EVERY path — including `--family` — now enters. Before 2026-08-22 the per-family path called the reviewer family directly and structurally could not refuse, so this outcome was documented but unreachable on the only path the skill actually uses.)
- **`unavailable`** — no supported framework was ever available across the rounds.

The point of the aggregate: a spec that degraded on every single round looks, from the per-round notes alone, like it "tried" — but it converged with the SAME assurance as one that had no reviewer at all. `degraded-all-rounds` makes that fact impossible to miss at the spec level. The skill passes the aggregated `flag`/`reason` to `write-convergence-tag.mjs` (Phase 5) and renders the matching banner (Phase 4).

### Phase 4 — Convergence report

Produce a final report at `docs/specs/reports/<slug>-convergence.md` with the following structure:

```markdown
# Convergence Report — <spec title>

## Cross-model review: <STATUS>

[A can't-miss banner stating the external (non-Claude) reviewer posture for this convergence — taken from the FINAL spec-level `cross-model-review:` value (see "Aggregating per-round outcomes" below: a single round produces an `ok`/`degraded`/`unavailable` result, but the SPEC gets one final value). **Every non-ran state carries the loud ⚠ marker** — a non-ran state must NEVER read as a clean pass. One of:

- `## Cross-model review: codex-cli:<model>` — RAN. A real GPT-tier external pass ran through the agent's codex CLI in at least one round. The ONLY state with no ⚠ (it is the clean pass).
- `## ⚠ Cross-model review: codex-cli:<model> (degraded: <reason>)` — codex is installed but THIS round's call failed (timeout / error / rate-limited); the external pass was partial. State the reason. (Per-round status; if some OTHER round succeeded, the spec-level flag is the clean `codex-cli:<model>` instead.)
- `## ⚠ Cross-model review: DEGRADED — ALL ROUNDS (degraded-all-rounds)` — codex was present every round but **ZERO rounds succeeded** (every attempt degraded). The spec converged having **never once received a real external opinion** — as loud as UNAVAILABLE. State the last round's reason. The approver reads THIS before applying `approved: true`.
- `## ⚠ Cross-model review: UNAVAILABLE` — no supported external (non-Claude) reviewer was installed/authed. Convergence ran on the internal Claude reviewers + the constitutional gate ONLY. State the specific reason (`codex-not-installed` / `codex-not-authed` / `codex-auth-apikey-forbidden`) and the one-line remediation (`codex login`, or install `@openai/codex`). The approver reads THIS before applying `approved: true`, so the reduced-assurance state is an informed choice, not a silent one.
- `## ⚠ Cross-model review: SKIPPED (abbreviated convergence)` — the author chose the fast path; the framework may be present but was deliberately skipped (the lessons-aware reviewer still ran). This is a **non-ran** state, so it carries the ⚠ too — "I skipped the outside opinion to save cost" must be as visible as "I had no outside opinion available," not a quiet footnote.]

## ELI10 Overview

[2-3 paragraph plain-English summary of what the spec is, why it matters, what changes for users if it ships, and what the main tradeoffs are. No jargon. Assume the reader is smart but not a systems engineer. "We're adding a way for different parts of the agent to know what each other is doing..." tone.]

## Original vs Converged

[A dedicated section describing the major differences between the initial spec and the converged version, also in ELI10 terms. "Originally, any session could write anything to the ledger. After review, we restricted writes to a curated set of server-side sources because an untrusted write surface made too many attacks too easy." This section is what the user reads to understand what the review process actually changed.]

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1         | security, adversarial | 4               | 9           | ... |
| 2         | (converged)           | 0               | 3           | none |

## Proportion

[One line: change size (tier; files/LOC or spec lines), rounds used vs the tier cap. Flag it plainly
when the effort is out of line, e.g. "⚠ 3 rounds on a 40-line Tier-1 change". A signal for the
reader and the retrospective, never a gate.]

## Left behind

[Every precision/long-tail finding not iterated on, one line each, plus any design finding accepted
at the cap with its one-line reason. Where an item is worth doing later, name the queue it went to
(see the triage rule in `/instar-dev`).]

## Full Findings Catalog

[Every iteration, every reviewer, every finding with: severity, reviewer perspective, original text, resolution taken. Structured for detail-oriented readers.]

## Convergence verdict

[Plain statement: "Converged at round N. The final round found nothing that changes what gets built; M items left behind. Spec is ready to approve and build."]
```

### Phase 5 — Frontmatter tag

On successful convergence, the skill writes to the spec's frontmatter:

```yaml
review-convergence: "<ISO timestamp>"
review-iterations: <N>
review-completed-at: "<ISO timestamp>"
review-report: "docs/specs/reports/<slug>-convergence.md"
cross-model-review: "<flag>"          # codex-cli:<model> | gemini-cli:<model> | unavailable | degraded-all-rounds | skipped-abbreviated
cross-model-review-reason: "<reason>" # only when unavailable / degraded / degraded-all-rounds
single-run-completable: true          # earned, not minted — written only when Open questions reached zero
frontloaded-decisions: <N>            # count from the Decision-Completeness reviewer's final round
cheap-to-change-tags: <N>             # cheap-to-change-after tags that survived contest
contested-then-cleared: <N>           # cheap tags the reviewer contested that were then justified
```

**The tag carries its evidence.** `single-run-completable: true` plus the three counts let a downstream reader (and an audit ratchet on the cheap-tag ratio across specs) see WHAT was frontloaded, not just that a boolean is true. The counts come from the Decision-Completeness reviewer's final-round report; pass them via `--frontloaded-decisions N --cheap-tags N --contested-cleared N`. Scope of the guarantee, honestly: the STRUCTURALLY-earned part is the open-questions invariant — the tag writer REFUSES to stamp convergence while `## Open questions` still contains unresolved entries (entries other than a none-marker like `*(none)*` / `None`), so the tag can never coexist with a live user-decision. The counts themselves are caller-supplied disclosure (the same trust model as `--cross-model-review`); their honesty is the convergence process's, not the script's. Two known parser limits, both backstopped by the Decision-Completeness reviewer: blockquote lines (`>`) under Open questions are treated as commentary by convention (a real question formatted as a blockquote evades the deterministic gate but not the reviewer), and the gate validates the section, not prose elsewhere in the document.

The `cross-model-review` field records the **final spec-level** external-reviewer posture (the `aggregateRoundOutcomes` result — see "Aggregating per-round cross-model outcomes" in Phase 3) so the spec self-documents which external pass it received (or didn't). Pass it through the tag writer with the aggregated `flag`/`reason` (strip the leading `cross-model-review: ` prefix — the script writes the field name itself):

```bash
node skills/spec-converge/scripts/write-convergence-tag.mjs \
  --spec <spec-path> --iterations <N> --report <report-path> \
  --cross-model-review "codex-cli:gpt-5.5"          # or "unavailable" / "degraded-all-rounds" / "skipped-abbreviated" / "codex-cli:gpt-5.5 (degraded: timeout)"
  [--cross-model-reason "codex-not-installed"] \
  --frontloaded-decisions <N> --cheap-tags <N> --contested-cleared <N>   # Decision-Completeness counts (final round)
```

(Specs converged BEFORE the Decision-Completeness reviewer shipped carry no `single-run-completable` field — that is honest, not a defect; the field binds only specs converged after it. A spec that modifies spec-converge itself runs under the old spec-converge, per the documented bootstrap exception extended in spirit.)

This is **DISCLOSURE, not a gate** — it does NOT change `/instar-dev`'s `review-convergence` + `approved: true` enforcement. An `unavailable` spec can still be approved (the approver reads the report banner and makes an informed choice).

**Structural prerequisite — ELI16 overview.** Before the convergence tag is written, `skills/spec-converge/scripts/write-convergence-tag.mjs` verifies the spec ships with a plain-English ELI16 companion at `docs/specs/<slug>.eli16.md` (or the path declared via `eli16-overview:` frontmatter). The companion must be at least 800 characters. If the overview is missing or stub-length, convergence is refused — no tag is written. The dense technical spec is for reviewers; the ELI16 overview is the entry point for any reader who has to make a real decision. See `skills/instar-dev/templates/eli16-overview.md` for the expected shape.

The `approved: true` tag is NOT written by this skill. It is the approver's separate, recorded step: the agent's for its own spec, the operator's for a constitution or protected-list amendment (see "When it runs").

### Phase 6 — User handoff

A spec goes to the operator for approval only when it amends the constitution or the protected list, or their recorded instructions reserve it; any other converged spec gets no handoff message (it reaches them in the regular status update and the merged PR). When a spec IS handed to the operator for review, it MUST go out with a **rendered, verified ELI16 tunnel link** the user can tap and read — never a bare filename or a PR they have to dig through. This is the required delivery step, enforced structurally (not by memory):

```bash
node skills/spec-converge/scripts/publish-spec-review.mjs \
  --spec docs/specs/<SPEC>.md \
  --pr <github-pr-url> \
  --topic <telegram-topic-id> --send
```

`publish-spec-review.mjs` is the sanctioned path. It (1) resolves the ELI16 companion via the same convention the commit-time gate enforces (`scripts/eli16-overview-check.mjs`) and refuses if it is missing or a stub; (2) renders it as an auth-gated Private View (`POST /view` on port 4042, `INSTAR_AUTH_TOKEN`); (3) **verifies the tunnel link returns HTTP 200 before it is ever sent** — no broken links; (4) composes and delivers the review message (rendered ELI16 link first, full-spec PR link second).

Backstop (Structure > Willpower): the pre-messaging gate (`convergence-check.sh`, criterion 8) **blocks** any hand-sent spec-review message that lacks a rendered `/view/` link, so the requirement cannot be silently skipped even if the script is bypassed.

The skill does NOT auto-apply `approved: true`. The approver applies it explicitly by editing the frontmatter, with `approved-by` recording who approved and why.

## What this skill does NOT do

- It does not build code. That's `/instar-dev`'s job, after both tags are present.
- It does not iterate on wording. Convergence is fractal 80/20: stop when a round would not change the build. The round cap exists to stop review costing more than the change is worth.
- It does not skip reviewer perspectives. The six internal reviewers + the cross-model external pass run on every round (subject to the abbreviated-convergence exception, which still runs the non-skippable lessons-aware and decision-completeness reviewers).
- It does not auto-approve. Approval is a separate, recorded step by the approver: the agent for its own spec, the operator for a constitution or protected-list amendment.

## Bootstrap exception

This skill itself is an instar-source change. The strict reading of the new rule would require IT to have a spec that passed through itself before it could ship. That's a chicken-and-egg loop the skill itself has to break.

Documented bootstrap exception: the first commit introducing `/spec-converge` is allowed to pass `/instar-dev`'s pre-commit gate without the spec tags, ONLY because the skill that installs the tag mechanism cannot be gated by itself. This is a one-time exception, visible in the commit history, and will not recur — every subsequent change to this skill or to anything else in instar source will require the full spec-convergence-approval chain.

## Anti-patterns the enforcement will catch

### "Just one more iteration"
A round that would only polish wording or chase a long-tail edge case is not run. If the last round found nothing that changes the build, the spec has converged; list what is left and stop.

### "Convergence" while design findings remain
A round with a DESIGN-class finding has not converged, however few findings it has. Fix it, or at the round cap accept it in `## Left behind` with a reason (safety, security and data-loss findings go to the operator instead).

### Skipping a reviewer perspective to ship faster
All six internal reviewers (security, scalability, adversarial, integration, decision-completeness, lessons-aware) AND the cross-model external passes run on every round (subject to Phase 3's delta-gating — an unchanged-body round delta-skips with a logged note, which is NOT a skip of the perspective). Skipping is visible in the iteration log and fails the report validation. **Abbreviated convergence may NO LONGER skip the external pass when the 7-day activation history shows a non-Claude framework** (`wasNonClaudeFrameworkActiveWithin` — see Phase 3's mandatory-check): a framework that was active at any point in the lookback makes externals mandatory, and a just-before-converge deactivation does not exempt the spec. `cross-model-review: skipped-abbreviated` remains a legitimate record ONLY for genuinely single-framework agents (no non-Claude framework anywhere in the lookback; distinct from `unavailable`). In ALL abbreviated runs the lessons-aware AND decision-completeness reviewers MUST still run; lessons-aware is the only structural defense against the spec-converge-pre-auth-circular failure mode.

### Rewriting the spec between iterations to hide findings
Spec edits must address findings, not evade them. The iteration log records both the finding and the resolution. An edit that changes the spec to make the finding "not applicable" without actually solving the concern is caught at the next review round.

### Forging the review-convergence tag
The tag is written only by this skill's Phase 5. Manual writes of the tag without going through the skill will fail `/instar-dev`'s deeper check (the report file at `docs/specs/reports/<slug>-convergence.md` must exist and match).
