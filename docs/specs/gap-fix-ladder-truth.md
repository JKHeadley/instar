---
title: "The feature ladder tells the truth about gap fixes: unset-means-off, a no-data alarm, and rows for unladdered code defaults"
slug: gap-fix-ladder-truth
eli16-overview: gap-fix-ladder-truth.eli16.md
parent-principle: "Close the Loop (Untracked = Abandoned)"
author: echo
created: 2026-12-05
tier: 2
parent: docs/specs/feature-maturation-ladder.md (the ladder, its states and its coverage ratchet)
origin: "The Gap Fixes Go Live process (topic 154539, draft 1 of 5 December 2026), whose purpose is that fixes built for known gaps stop being left in practice mode and forgotten. Its inventory that day found the ladder wrong in three ways (defects 1, 2 and 3 of that process). The Chief of Staff assigned the fix as one pull request on 5 December (message 245733f4), tracked as CMT-2799."
review-convergence: "2026-12-06T05:45:35.097Z"
review-iterations: 6
review-completed-at: "2026-12-06T05:45:35.097Z"
review-report: "docs/specs/reports/gap-fix-ladder-truth-convergence.md"
related-work-review-sha256: ff9166add9147b795adea61714619a5babab0f53f65e9c0a8365b339d604ad87
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 9
cheap-to-change-tags: 0
contested-then-cleared: 7
approved: true
approved-by: "echo, after reading the convergence report (docs/specs/reports/gap-fix-ladder-truth-convergence.md), under the standing rule that only constitution and protected-list changes need the operator (2.0 Rule 82; CLAUDE.md Standards, Approval Only Where Required), on the Chief of Staff assignment of this work on 2026-12-05 (message 245733f4, CMT-2799). Touches neither docs/STANDARDS-REGISTRY.md nor .github/CODEOWNERS (checked 2026-12-05)."
---

# The feature ladder tells the truth about gap fixes

## 1. Problem

The maturation ladder (`GET /maturation/ladder`, `src/monitoring/MaturationLadder.ts`, `src/data/feature-ladders.json`) is the list every review reads to decide what to switch on next. On 5 December the Gap Fixes Go Live inventory compared it with the code and the live Studio and found it wrong in three ways:

1. **Features read as running when they are off.** `readFlag` sends every unset plain switch through the development-agent gate, so on Echo an unset switch reads `dev-agent-live`. That is right for switches in the dev-gated registry (`src/core/devGatedFeatures.ts`), and wrong for switches the code reads as `=== true` or `get(path, false)`. The inventory confirmed eight: `contextBudget.deltaHook`, `contextBudget.backfill`, `mobilePairing.native.attachmentBrowse`, `multiMachine.jobDefinitionSync`, `local-verify-borrowed-unit-slices` (`monitoring.localVerify.helper`), `agentLinks`, `projectMomentum`, `meetingTranscript`. About 48 of the ladder's plain switches are outside the registry, so the eight are a sample. One (`threadline.requiredAck`, read `!== false`) is on when unset, which the ladder cannot express.
2. **Silence raises nothing.** A feature whose `ran` metric reads zero is `no-data`: 73 features on the Studio on 6 December 05:02 UTC, 13 of them in practice. In the 14 days after a rung change the existing `harmed: silent-after-move` covers a feature that goes quiet; after that, nothing does. The `stuck-blind` count needs D7 evaluations and reads 0. `raise()` raises only `harmed`, `ready-to-advance` and `not-started`. So a fix that was switched on, or left in practice, and never produced evidence is invisible.
3. **Twelve gap fixes have no ladder row.** Their off or practice value lives in code: an `=== true` opt-in, a `dryRun !== false` default, an `enabled: false` in a code default object, or a `resolveDevAgentGate` read of a path outside the registry. Three have a block in `ConfigDefaults` but no `enabled: false` or `dryRun: true` there. The coverage ratchet (`maturationUniverse()`) sees none of the twelve, and nothing stops a thirteenth.

## 2. Design

### 2.1 Every plain switch says what "unset" means (defect 1)

A ladder entry's `flag` gains `unset: "off" | "on" | "dev-gated"`. When the plain switch has no explicit boolean:
- `off` reads off, `on` reads on, `dev-gated` goes through `resolveDevAgentGate` (today's behaviour);
- absent reads `dev-gated`, as today, so an older registry still loads.

The rule applies to both reads `deriveLadderRung` makes: the live read and the shipped-default read. So an `unset: on` switch with no shipped key reads `fleet` (unless its dry-run is on), and an `off` switch reads dark everywhere until set. An explicit `true` or `false` reads as written. The parser accepts only the three values, and refuses `unset` on an entry whose flag uses `on` (a stage value) or `runsEverywhere`. A `requires` parent is read by its own ladder entry's `unset` when it has one; otherwise through the dev gate when the parent is in `DEV_GATED_FEATURES` (true of both existing users, so no rung changes), otherwise only an explicit `true` is on. The new parent, `codexSessionLifecycle.stageCRecoveryEnabled`, has no entry and is outside the registry; its code reads `=== true`, so unset reads off. `flagMissing` is not set for an `off` entry.

**One scanner, three users.** A new module, `scripts/lib/config-read-scan.mjs`, parses TypeScript with the compiler API that is already a dependency. For a source file it returns every config read of an `enabled` or `dryRun` key, and of every exact flag path the registry declares (a scalar boolean such as `threadline.requiredAck`), with:
- every access to `<path>.enabled` or `<path>.dryRun` counts as a read; its **form** is one of: `opt-in` (`=== true`, `!== true`, a truthy test such as `if (x.enabled)`, `!x.enabled`, `x.enabled && …`, `?? false`, a destructuring default `= false`, `get(…, false)`), `on-unless-false` (`!== false`, `?? true`, `get(…, true)` for `enabled`), `practice-unless-false` (the same forms for `dryRun`, plus `dryRun === false` as the condition for acting), `dev-gate` (`resolveDevAgentGate(<value>, …)`), or `default-object` (`enabled: false` or `dryRun: true` in an object literal bound to a name containing `DEFAULT`; an `enabled: true` there is recorded as `default-on`, so a spread of such defaults is not mistaken for an opt-in). `x.enabled || y` counts as an opt-in only when `y` is the literal `false`; anything else is `other`;
- its **path**, resolved when the read is a member chain, an optional chain, or a `get('<path>', …)` call (type arguments and `?.` allowed), or a local bound in the same function to such a chain (`const c = config.monitoring?.x ?? {}`); the walk sees through `as`, `satisfies`, `<T>x` assertions, parentheses and `!`. A path counts as the agent's config only when the chain starts at a config root bound to the agent's config: `liveConfig.get(…)`; a property named `config` or `projectConfig` (`this.config`, `ctx.config`, `options.config`, and `deps.config()` where `deps` is one of the listed context types); or a local or parameter named `config` whose declared type or initializer is the agent config (`InstarConfig`, `ReturnType<typeof loadConfig>`, a `loadConfig(…)` call, or one of the property roots). The property roots are trusted because the scanner holds a short list of the context types that carry them (the route context, the server, the lifeline), and a test checks that each of those declarations still types its `config` as the agent config. An `options.config` on some other library's options object therefore resolves only if its declared type is the agent config. Its first segment must also be a top-level key of the agent config: a property of `InstarConfig` in `src/core/types.ts`, a key of `getMigrationDefaults()`, the first segment of a ladder flag path, or a key declared in the type literal of a cast applied to a config root (how `remediator` is read). A bare `config` parameter from another library is therefore unresolved. Anything else is **unresolved**;
- the whole expression, however many lines it spans.

**Declared values are checked against the code.** A unit test over the shipped registry:
- fails when a plain-switch entry outside `DEV_GATED_FEATURES` has no `unset`;
- for each entry with `unset`, takes every read of its path in `src/`, resolved or pinned, and fails on a contradiction: `off` with an `on-unless-false` or `dev-gate` read, `on` with an `opt-in` or `dev-gate` read, `dev-gated` with no `dev-gate` read. (A consumer that reads a dev-gated value after the gate has resolved it upstream, for example `SessionManager.ts` reading `opts…enabled === true`, is not a contradiction: an `opt-in` read is allowed beside a `dev-gate` read.)
- Unresolved reads that belong to an entry (a parameter, an accessor call, a value passed between functions) are pinned one by one in a fixture table in the test, with entry, file, expression and form. The test checks that each pinned expression still exists with that form, and judges it with the resolved reads.
- Every entry with `dryRunDefault: true` must have a `practice-unless-false` read, resolved or pinned.
- For row coverage (the lint), paths are compared after stripping a trailing `.enabled` or `.dryRun`, as `maturationUniverse` does, and a `dryRunPath` matches its entry. For the contradiction check, the exact key keeps its role: `enabled` reads are judged against `unset`, `dryRun` reads against `dryRunDefault`, so `x.dryRun === true` never counts against `x.enabled`.
- An entry with no read at all must be in a short `NO_READER_YET` list with a reference; today only `meetingTranscript` (its plan says "spec only today"). It is excluded from the "explicit true is not dark" test, and reported to Gap Fixes as defect 6 (a switch that does nothing).

**The audit.** Every plain-switch entry outside the registry gets its value from this scanner plus a read of the sites, recorded per entry in the side-effects artifact (entry, read site, value). That artifact's count of changed rungs is the authoritative one; the eight are the confirmed minimum. `threadline.requiredAck` gets `on`.

### 2.2 The silence alarm (defect 2)

**Ladder state is saved, not only held in memory.** The service keeps a small state file, `.instar/state/maturation-ladder-state.json` (declared in the state coherence registry as `maturation-ladder-state`: machine-local, single writer, no transport, retention `fixed-cardinality` up to 1024 records; written with `SafeFsExecutor.atomicWriteJsonSync`), written atomically (temporary file, then rename) after each refresh, raise and move, and read at boot. Per feature it holds:
- `rung` and `rungSince` (when the current rung was first observed, first sightings included);
- `raw`: the live and shipped values the rung was read from (the flag path, its `dryRunPath`, its `requires` parent) and the entry's declared `unset`;
- `lastRunAt`: the newest counted `ran` row ever seen, kept after it leaves the query window;
- `noEvidenceSince`: when the feature was first seen, without a break, in a state that can be silent (`no-data`; `no-opportunity` for a rare entry whose `tracking` is `needed`; `at-final` with at least one crossed-rung `ran` metric and all of them reading a real zero); cleared when it leaves those states or a counted run appears; seeded by the same rule for each of them;
- `lastRungChangeAt`, the last raise time per reason, and the last move record whole (`moveId`, `at`, `action` applied or reverted, `set`, `old`).

The audit log stays the history; its rotation no longer matters, because nothing is rebuilt from it once the state file exists. When the state file is absent (first boot with this change, or a lost file), it is rebuilt from the audit as today, and `noEvidenceSince` is seeded from the evidence on disk: the newest counted `ran` row's time plus the freshness bound when there is one, otherwise the later of `rungSince` and the start of the evidence window. So features already silent at release are seen at the first read, not a window later. A process judges `no-data` only after its first refresh (before it, readings are empty and say nothing). At every refresh, `noEvidenceSince` is raised to at least the newest counted `ran` row's time plus the freshness bound, so a stale or restored value can never claim silence the evidence contradicts. A file that fails to parse is treated as absent (rebuilt and seeded) and reported through `DegradationReporter`; so is a failed write, after which the in-memory state carries on. Records whose id is no longer a registry entry are dropped on write; the record bound is the registry's own entry limit (1024), and a write that would exceed it is refused and reported, never trimmed. The file is written after every audit append that changes saved state, and its stamp is compared only against those row kinds. The file stamps the newest state-changing audit row it has seen; one older than that (a revert and re-release) is discarded and rebuilt. When the file is rebuilt, last-raise times come from the active audit segment only, so a raise closed before a rotation can come back one cooldown early; open commitments still prevent duplicates. The same is true after a lease handover, since each machine keeps its own file. Days in the ask and in `stuck-blind` count from `noEvidenceSince`, never from rung age.

**A rung change that comes only from a new reading is not a move.** A change of rung whose `raw` values (live and shipped) are the same as before does not arm the 14-day harm watch; a previous record with no `raw` (anything written before this change) counts as the same. So this change's new `unset` readings, for example `threadline.requiredAck` moving to `fleet`, arm nothing. That is a one-time release-day effect: a real setting change made in the same minute as the upgrade also goes unwatched. Afterwards a change of an entry's declared `unset`, a shipped-default flip in a release (a code move) and a person's setting change all arm the watch. Today a dark rung never reads harmed (it has no crossed rung), so the eight that move to dark read `not-started`; the rule matters for entries that move up.

**Silent.** A feature is silent when all of these hold:
- state `no-data` at rung `dry-run` or `dev-agent-live`; or state `at-final` (fully rolled out), not rare, past the 14-day watch, with at least one crossed-rung `ran` metric and all of them reading a real zero; or, for a `rare` entry whose `tracking` is `needed`, state `no-opportunity` (a rare feature idle is otherwise healthy); and the view's rung equals the last observed rung;
- at `dry-run`, only when the rung it is judged against is the dev rung (a fleet bar may count live runs only, so practice would read zero by design);
- `noEvidenceSince` is at least its evidence window old (the longest `windowDays` among the `ran` metrics of the rung it is judged against);
- every one of those readings is complete: a reading marked cut (`evidence-cut`, or `coverageDays` shorter than its window because rows were dropped) cannot establish silence, so the feature is not silent and the field says `incomplete`.

Two dates are kept apart: a reading is **stale** when no counted run falls inside the freshness bound (shown at once as `kind: quiet` or `none-in-window` on the route), and the feature is **silent**, and can be raised, only once `noEvidenceSince` is a full window old. With a run on day 0, a 7-day freshness bound and a 14-day window, the route shows stale from day 7 and the feature is silent from day 21.

A known limit, inherited from the parent design: a measured rare fix whose evidence writer has broken reads `no-opportunity`, which looks healthy. The Gap Fixes weekly sweep reviews the rare gap-fix rows once per window as the backstop.

In the first 14 days after a rung change, `harmed: silent-after-move` already covers a feature that went quiet; silence is the same signal after that watch ends.

The silent field says what was read:
- `kind: "none-in-window"`: a log-based `ran` metric found no counted row in its window and the state knows no earlier run; this says nothing about before what was observed;
- `kind: "quiet"` with `lastRunAt`: a counted run is known (from the state's `lastRunAt`, which outlives the query window), but none in the freshness bound (`min(7, windowDays)` days);
- `kind: "unknown"`: the `ran` metric's source gives no row time (`feature-metrics`, `feature-summary`) or is `guard-posture` (whose zero means "not confirmed on", not "did not run").

`GET /maturation/ladder` carries `silent: { kind, days, windowDays, lastRunAt? }` per feature, plus `counts.silentPastWindow`, `counts.silentInPractice` and `counts.notStartedSensitive` (sensitive features reading `not-started`, which the ladder never raises). The board's ladder facts carry `silent`, so `/maturation/board?scope=pool` shows it for every machine. `stuck-blind` becomes "silent, with `noEvidenceSince` 30 or more days old", so it no longer needs D7 evaluations; `stuck-rare` is unchanged.

**The window is a judgment on a deterministic floor.** Below the longest `ran` window, the feature's own bar has not had its full period to show a run; that is the floor. The arbiter is the review that receives the raise.

**Raising.** Silent features are a fourth raise reason, after `harmed`, `ready-to-advance` and `not-started`. `harmed` takes its slots first, as today. The rest of the five-per-pass cap is shared fairly among the other three: each with a candidate gets one slot before any gets a second, so none starves another. A silent raise has its own key, `maturation-silent:<id>`, so an old open `maturation:<id>` commitment cannot hide it. An open `maturation-silent:<id>` commitment blocks another one. A review that settles on a dated reason records it as a ladder hold (`maturation.ladder.holds`), which already stops every raise for that feature. Once closed without a hold, it is raised again only if it is still silent at least one freshness bound (`min(7, windowDays)` days) after its last silent raise; 7 days matches the weekly Gap Fixes sweep that reads these. The ask states what was read, never why:
- `tracking: needed`: "Nothing the ladder counts for <title> is recorded on <machine> (setting <rung>, at least <days> days), and its row records that no writer for its counted rows was known when it was laddered. Check first whether rows are written but not counted; if none are written, build the writer. Plan: <plan>."
- practice: "Nothing counted by <title>'s <next> bar is recorded on <machine> for at least <days> days while it runs in practice. Find out why."
- `none-in-window`: "Nothing counted by <title>'s <next> bar is recorded on <machine> in its <window>-day window, setting <rung>. Find out why: it may not run, or its evidence may not be written."
- `quiet`: "The last recorded run of <title> on <machine> was <lastRunAt>; none since. Find out why."
- `unknown`: "<title> on <machine> shows no evidence in its last <fresh> days; its source cannot say when it last ran."

**Who receives it.** Raises go to `maturation.ladder.reviewTopic`. A new optional setting, `maturation.ladder.silentTopic`, sends silent raises elsewhere, and is enough by itself for silent raises to happen. Gap Fixes, whose standing job is switching gap fixes on and keeping them on, reads the silent list on the pool board in its weekly sweep and decides whether to point `silentTopic` at its own topic (a live-config action it owns). <!-- tracked: CMT-2799 handoff to echo-gap-fixes-go-live with the PR: silentTopic decision and silent counts in its weekly report, due 2026-12-12 -->

**One raise fix in passing.** `not-started` is not raised for an entry kept off by recorded preference whose dev rung advances only by code (today `agentLinks`): nobody but its owner can start it, and the preference already records that.

### 2.3 Rows for the twelve, and a check that stops the next one (defect 3)

**Rows.** One ladder entry each, with the flag shape its code reads use (read sites in the side-effects artifact, checked by the 2.1 test):

| Entry | Flag | rare | Risk |
|---|---|---|---|
| commitments.checkInReminder | `unset: dev-gated`, `dryRunDefault` | no | standard |
| monitoring.codexWedgeRecovery | `unset: off`, `dryRunDefault`, `requires: codexSessionLifecycle.stageCRecoveryEnabled` | yes | sensitive |
| monitoring.speakerElection.ownerLiveness | `unset: off`, `dryRunDefault` | no | sensitive |
| security.ownerApprovedActions | `unset: off` | yes | sensitive |
| security.dashboardScopedToken | `unset: off` | yes | sensitive |
| threadline.refuseDowngrade | `unset: on` (shipped `enabled: true`), `dryRunDefault` | yes | sensitive |
| remediator | `unset: off` | yes | sensitive |
| storage.retention.tokenLedger | `unset: off` | no | sensitive (it deletes old rows) |
| monitoring.a2aRedelivery (re-sending only; peer-dark notice has its own row) | `unset: off` | no | sensitive (it re-sends to other agents) |
| multiMachine.leaseSelfHeal.skewImmuneLiveness | `unset: dev-gated` | no | sensitive |
| monitoring.idleKillVetoBackoff | `unset: dev-gated` | yes | standard |
| intelligence.spawnCap.interactivePriority | `unset: dev-gated` | no | standard |

`codexWedgeRecovery` also needs Stage B activation and its lease, which no setting shows; its `tracking` says so. `speakerElection.ownerLiveness` logs observations whatever its switch says; its row means enforcement.

Each row is `disposition: ladder`, `final: default-on`, with:
- a dev rung advanced by `config` (setting `enabled: true`, plus `dryRun: false` where `dryRunDefault`), with no `start` (every `unset: off` row is sensitive, so the ladder never starts one by itself); the ladder writes it only for standard rows on a development agent, as for any standard feature, and never for sensitive rows, which Gap Fixes switches per machine after its tier check; a fleet rung advanced `{ code }` (a fleet default is a reviewed code change);
- `soakDays` 7 for standard rows and 14 for sensitive rows (the parent spec's rule for sensitive features);
- `windowDays` 7, or 30 for `rare` rows (an incident-driven fix may not fire weekly);
- `ran`: count of `fired` rows for the entry in `logs/feature-evidence.jsonl`, at least 1 on the dev rung and at least 5 (1 when `rare`) on the fleet rung, `minSamples` equal to the threshold. For rows with `dryRunDefault`, the fleet `ran` counts only rows with `reason: "live"`, so practice observations can never satisfy the fleet bar; the dev rung counts both.
- These thresholds are lower than the parent spec's authoring defaults (fleet 20 in 14 days, harm at most 5%) on purpose: gap fixes are corrections, several fire only on incidents, and the Gap Fixes process defaults a closed window to on; the bar only decides when a raise is made, and the fleet move stays a reviewed code change.
- `harm`: ratio of `error` rows to all rows for the entry, at most 0.05 (the parent's default), `minSamples` equal to the `ran` threshold; a hold only waits for the owner, who is the arbiter.
- The check-in reminder's dev `ran` reads its own pass ledger (`.instar/logs/check-in-reminder-tick.jsonl`, every completed pass); its fleet `ran` counts `fired` rows with `reason: "sent"` on the evidence log, so an empty live pass never counts toward the fleet bar. Nothing writes those rows today, so this row is `tracking: needed`; the separate reminder-status pull request (2.4) adds the one-line writer. <!-- tracked: Gap Fixes message 6508646c, due 2026-12-08 -->

Where a feature writes no evidence rows yet, its `tracking` is `needed`, naming Gap Fixes as owner, with the plan (record `fired` with `reason: "live"` or `"practice"`, and `error`). 2.2 raises it as "build its evidence writer" once past its window. If the dated-owner fields of PR 4044 are on main when this merges, each row also carries `owner: gap-fixes-go-live` and a `reviewDue` 7 days after merge.

**The check.** A new lint, `scripts/lint-unladdered-code-default.mjs`, built on the 2.1 scanner. It scans each changed TypeScript file under `src/` in full (post-change) and judges the reads whose expression overlaps a line the change adds or modifies (`git diff -M -w`, so moved or re-indented code is not new). Tests, `ConfigDefaults.ts` and `devGatedFeatures.ts` are skipped.

- **Blocks** (the commit or the PR check fails) only on a **resolved** config read of an `opt-in`, `practice-unless-false`, `default-object`, or a `dev-gate` read of a path outside `DEV_GATED_FEATURES`, when no ladder entry's id, flag path, alias or `dryRunPath` equals its path (suffixes stripped), and the path is not one the coverage ratchet already owns (in `maturationUniverse()`, or `ConfigDefaults` sets the very key being read). The registry, `devGatedFeatures.ts` and `ConfigDefaults.ts` are read from the staged index in the commit hook (the staged files are written to a temporary tree and loaded with `tsx`, the way the hook already runs TypeScript checks), so a row or registration added in the same commit counts. It also blocks on a `// ladder: <id>` comment naming an entry that does not exist, or, on a resolved read, an entry that does not cover that path.
- **Advises** (prints, does not fail) on an **unresolved** read of the same forms: "possible code default with no row: add `// ladder: <entry id>` or `// ladder-exempt: <reason>` if it is one". A pattern can be wrong about a local object; the author and the reviewer judge it.
- `// ladder-exempt: <reason>` (any non-empty reason) on the line or the line above accounts for a read. Every exemption and every advisory line is printed, so the change's reviewer sees them.

Where it runs:
- in the commit hook, on the staged diff;
- in the `lint` chain, against the merge base with `origin/main`. The GitHub lint job checks out full history and sets `CI`; Local Verify points `origin/main` at the base it verifies against, so both always have a merge base. With no merge base it prints `unchecked: no merge base` and exits 1 when `CI` is set, 0 otherwise.

Fixtures: the nineteen read sites with code among those this spec cites (all except `meetingTranscript`), as copies; each blocks when unaccounted (or is advised, where its read is unresolved, which the fixture states) and passes when accounted. How many of the nineteen block and how many only advise is recorded in the side-effects artifact. A typed flag accessor with declared defaults (one function every read goes through) would make every read resolvable, but means rewriting about 300 reads across `src/`; it is out of proportion for this change and is recorded as an option for Feature Maturation. Before the lint is turned on in the hook, it is run over every PR merged in November; the counts of blocks, advisories and false positives per form are recorded in the side-effects artifact, and a form whose false positives cost more than its catches is narrowed (never below its fixtures).

**The 22 other code defaults** the 5 December inventory found are expansions, not gap fixes. Their list goes to Feature Maturation through Gap Fixes, as the Gap Fixes process routes expansions. <!-- tracked: CMT-2799 handoff to echo-gap-fixes-go-live with the PR, due 2026-12-08 -->

### 2.4 Defect 11 is not in this change

The process also listed "the first check-in reminder pass after a live setting change still ran as practice". Traced on 5 December against the Studio's pass ledger: the first pass after the 15:09 write (15:12) ran live and sent five reminders. The status route stamps `lastTickAt` when a tick starts but replaces `lastReport` only when the pass ends, so a read during the 15:12 pass paired the new time with the 15:07 practice report. That is in the reminder's status, not the ladder. Gap Fixes took it as a separate pull request after this one. <!-- tracked: Gap Fixes message 6508646c, due 2026-12-08 -->

## Related work

```related-work-json
{
  "observedAt": "2026-12-06T05:40:00Z",
  "paths": [
    "src/monitoring/MaturationLadder.ts",
    "src/monitoring/MaturationLadderService.ts",
    "src/data/feature-ladders.json",
    "src/monitoring/maturationUniverse.ts"
  ],
  "keywords": [
    "ladder",
    "readFlag",
    "no-data",
    "maturation",
    "silent",
    "stuck-blind",
    "code default",
    "lint"
  ],
  "semanticScope": "Ladder reads of unset switches, silence alarms on running features, and coverage of hard-coded off defaults.",
  "mergedLookbackHours": 96,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects and GET /initiatives on the M5 agent (two of each), each read in full by title and goal: none is about the ladder; the Gap Fixes process is recorded under project-registry.",
      "locator": "https://github.com/JKHeadley/instar",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "instar dev:claim-check spec scan for ladder and readFlag (63 keyword hits); the ladder's own spec is the parent, the rest mention ladder rows of other features.",
      "locator": "repo:docs/specs/feature-maturation-ladder.md",
      "matchCount": 2,
      "matches": [
        {
          "ref": "docs/specs/feature-maturation-ladder.md",
          "decision": "extend",
          "reason": "This change extends its readFlag, its no-data state and its coverage ratchet without changing the ladder's structure."
        },
        {
          "ref": "docs/specs/maturation-followthrough-fix.md",
          "decision": "set-aside",
          "reason": "The July design's dark-flag inventory finds switches that are off; this change finds switches that are on and silent, and code defaults with no row. No overlap in mechanism."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "GitHub REST list of open PRs, titles and files: PR 4044 edits the same ladder files; PR 4325 (Orders Come Back proposal 1) is the Gap Fixes carrier for dated steps.",
      "locator": "https://github.com/JKHeadley/instar/pull/4044",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4044",
          "decision": "extend",
          "reason": "Its dated-owner fields apply to the new rows: whichever merges second adapts, and the rows name Gap Fixes as owner."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4325",
          "decision": "set-aside",
          "reason": "A silent raise is a commitment that orders can carry later; nothing in this change depends on it."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "GitHub search of PRs merged since 2 December mentioning ladder: PR 4016 added the requires field so child flags read their parent switch.",
      "locator": "https://github.com/JKHeadley/instar/pull/4016",
      "matchCount": 1,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4016",
          "decision": "reuse",
          "reason": "The marker sits beside its requires handling in readFlag and keeps its behaviour."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "The pool project registry was read from this machine only.",
      "evidence": "The Gap Fixes Go Live process spec assigns this work (defects 1, 2, 3, 11) as CMT-2799.",
      "locator": "evidence:gap-fixes-go-live/spec-gap-fixes-go-live.md",
      "matchCount": 1,
      "matches": [
        {
          "ref": "Gap Fixes Go Live process, defects table",
          "decision": "extend",
          "reason": "This PR is that process's assigned tracker fix."
        }
      ]
    }
  }
}
```

## 3. Signal vs authority

- 2.1 and 2.2 change what the ladder reports and what it raises. The ladder is advisory (`advisory: true` on every response), a raise is a record with the beacon off, and neither writes a setting. Signals only.
- The three standard rows with a `config` dev advance can have their setting written by the parent's existing move path (review-decided, bounded by the parent's checks); all three are `unset: dev-gated`, so on a development agent a move only matters where the switch was set to false by hand.
- 2.3's lint blocks only where the scanner has resolved a config path and the registry has no row for it, or where an author's own `ladder:` comment names a wrong entry: enumerable facts, the same shape as `lint-dev-agent-dark-gate.js` assertion C. Where the scanner cannot tell whether a read is a config default, it advises and the people reviewing the change decide. It never touches a running agent.

## 4. Decision points touched

| Decision point | Classification | Basis |
|---|---|---|
| Reading an unset plain switch | invariant; basis: enumerable-domain; evidence: one of three declared readings (off, on, dev-gated), each checked against every resolved read of its path in src by the registry test, with unresolved reads pinned in a fixture table | reads the declared value |
| When a no-data feature is silent | judgment-candidate | floor: no counted evidence for at least its longest ran window (noEvidenceSince, saved across restarts and seeded from evidence on disk), not rare unless uninstrumented, judged only after the first refresh; conservative default: a state-file write failure errs toward a later raise; arbiter: the review that receives the raise |
| Whether a silent feature is raised | judgment-candidate | floor: the existing five-per-pass cap shared round-robin across reasons, own key, re-raise only after one more freshness bound; arbiter: the receiving review, which closes, instruments, re-ladders or retires it |
| Whether an added config read blocks the commit | invariant; basis: enumerable-domain; evidence: a resolved config path either equals a registry entry's id, flag path or alias, or does not; a named entry exists and covers the path, or does not. Unresolved reads only advise | blocks with the line and the three ways to account for it |

## 5. Interactions

- **PR 4044** (dated owner and review date on every dark rung) edits the same files. If it merges first, the twelve rows carry its fields; if this merges first, its check will ask the newly dark entries for owners. The second to merge adapts; Gap Fixes owns these rows.
- **PR 4325** (Orders Come Back, proposal 1) carries dated go-live steps for the Gap Fixes process; a silent raise is a commitment it can carry later. No dependency.
- **The July design** (`docs/specs/maturation-followthrough-fix.md`) finds switches that are off; this change finds switches that are on or in practice and silent, and config reads with no row.
- **`lint-dev-agent-dark-gate.js`** reads `ConfigDefaults` only; this lint reads the rest of `src/`. They share `DEV_GATED_FEATURES`.
- **Coverage ratchet**: unchanged; the new rows only add known paths.
- **Maturation review job**: on Echo the audit's changed entries (at least the eight) read `not-started`; six of the eight are sensitive and are counted in `counts.notStartedSensitive` for the Gap Fixes sweep.
- **D7 subjects**: a feature that now reads dark is no longer a D7 subject (the existing rule). `contextBudget.deltaHook` keeps writing shadow rows while dark; they are not judged.
- **Self-action registry**: the `maturation-ladder-raise` controller entry (`src/testing/selfActionRegistry.ts`) is updated for the fourth reason, its key, its cooldown and the shared cap, with its pressure test.
- **Raise backlog**: the features already silent are seen at the first read (seeded from evidence); their number is measured then and reported in the Gap Fixes sweep. At most three slots per pass are shared by the non-harmed reasons, so up to about 70 silent features take about 25 passes (about six days at one pass every six hours); `harmed` is never delayed.

## 6. Multi-machine posture

Proxied on read, as the parent spec declares for the ladder ("unified by derivation and proxied read"): each machine derives its ladder from the shipped registry plus its own config and logs, and `/maturation/board?scope=pool` merges every machine's ladder facts, now including `silent`. Raises happen only on the lease holder, unchanged, for features silent there, and the ask names the machine. A feature silent only on a standby is shown on the pool board, not raised; the Gap Fixes weekly sweep reads the pool board. The audit file and the ladder state file are per machine, like the evidence logs they describe. The lint runs on the developer's tree.

## 7. Migration parity

- The registry ships in the package (`src/data`), so every agent gets the rows, the `unset` values and the alarm with the update.
- `maturation.ladder.silentTopic` is optional; unset means the review topic, so no migration.
- The new state file is created on first boot from the audit; no migration step.
- Agent awareness: a new entry `src/data/awareness/maturation-ladder-silent.md` covers `silent`, its counts, `silentTopic`, and the lint's two comments; it reaches existing agents with the update.

## 8. Rollback

A revert restores the previous reads: unset plain switches read through the dev gate, the silent field, counts and raises disappear (raises already made stay open for the review to close), `stuck-blind` reads D7 again, and the twelve rows, the scanner and the lint are gone. The state file left behind is ignored by the older build, which keeps rebuilding from the audit. After a revert the older build sees the audited entries move from dark back to `dev-agent-live` and arms its harm watch; a feature that is really off then reads `harmed` after 3 days and is raised. The review closes those with the revert as the reason. No setting is written by this change.

## 9. Testing

- **Unit, `MaturationLadder.test.ts`:** the parser accepts the three `unset` values and refuses others, and refuses `unset` with `on` or `runsEverywhere`; each value reads as declared on a development agent with the switch unset, in both the live and the shipped read; explicit values win; `requires` reads a parent outside the registry as off unless explicitly true; one test per entry of the eight; `flagMissing` is false for `off` entries.
- The scanner parses each file once per run, after a plain-text filter for the declared paths' last segments; the registry test's time is recorded in the side-effects artifact.
- **Unit, shipped registry:** every plain switch outside `DEV_GATED_FEATURES` declares `unset`; no resolved read contradicts a declared value; every pinned unresolved read still exists with its form; `NO_READER_YET` entries have no read.
- **Unit, `config-read-scan.test.ts`:** an exact declared scalar path (`requiredAck`) read with `!== false` and with `=== true`; a `loadConfig(…)` binding; the context-type list still typed as the agent config; paired fixtures with the same expression on an agent-config binding (resolved) and on an unrelated `config` parameter (unresolved); a cast type literal declaring a new top-level key (resolved); each form on single- and multi-line expressions, `as` casts, parentheses and `!`, a `config` object whose first segment is not an agent config key (unresolved), optional chains, `get` with type arguments and `?.`, locals bound in the same function, `|| false` versus `|| other`, `DEFAULT` objects, comments and string contents ignored except `get` paths.
- **Unit, `MaturationLadderService.test.ts`:** silent past the window and not inside it, for `dry-run` and `dev-agent-live`; kinds `none-in-window`, `quiet` (an eight-day-old run in a 14-day window), `unknown` (a `feature-metrics` ran); rare features silent only when `tracking: needed`; a failed read and an unknown age never silent; a rung change restarts the window, rewriting the same value does not, and a rung change with the same raw values arms no harm watch; a rare uninstrumented entry raises and a rare instrumented one does not; days count from `noEvidenceSince`; a practice entry judged against a fleet bar is never silent; stale at day 8, not yet silent at day 14, silent at day 21 for a run on day 0 in a 14-day window, with `lastRunAt` kept; an `at-final` feature that stays at fleet through the watch and then has a zero window is silent; a cut reading is never silent; an `x.dryRun === true` read is not judged against `x.enabled`; a later change of declared `unset` arms the watch; a `move-failed` row before a restart keeps the state file; a write past the record bound is refused and reported; an `at-final` feature silent past the watch is silent; a stale or restored `noEvidenceSince` is raised to the evidence; a corrupt file is rebuilt and reported; retired ids are dropped; an older file than the audit is discarded; a change of declared `unset` arms the watch; the state file keeps rung, raw values, `noEvidenceSince`, the watch start, raise times and moves across a reload, is written atomically, is rebuilt from the audit and seeded from evidence when absent, and a write failure is reported and errs late; nothing is judged before the first refresh; a shipped-default flip still arms the watch and a missing prior `raw` does not; raises use their own key, are not hidden by an open `maturation:<id>`, are not duplicated while their own is open, leave `harmed` first and share the rest round-robin, respect the cooldown, go to `silentTopic` when set (including with no review topic), and word the ask by tracking, rung and kind; `stuck-blind` from `noEvidenceSince`; no `not-started` raise for a preference-off code-advanced entry; the three new counts.
- **Unit, `lint-unladdered-code-default.test.ts`:** the nineteen fixtures; blocking versus advising; each account; a wrong or missing `ladder:` entry blocks; moved, re-indented, unchanged and test lines ignored; a row added in the staged registry counts; no merge base fails under `CI`.
- **Integration:** `GET /maturation/ladder` and `/maturation/board` on a development-agent fixture show `silent` and the counts for a seeded silent feature, and `dark` for an unset `off` switch.

## Frontloaded Decisions

1. "Unset" is declared per entry outside the dev-gated registry and checked against the code, not flipped globally.
2. The silence window is the feature's own longest `ran` window, as a floor; the receiving review is the arbiter.
3. Practice features are included: their bars decide whether practice counts, so a zero is real.
4. Silent features are raised under their own key and cooldown, sharing the per-pass cap fairly, including sensitive ones, because a raise only asks.
5. The lint blocks only on resolved config reads and wrong `ladder:` comments, and advises on the rest; the twelve known cases get rows, and the 22 expansions go to Feature Maturation through Gap Fixes.
6. Silence on a standby only is shown on the pool board, not raised; the Gap Fixes weekly sweep reads it.
7. `silentTopic` is optional; pointing it at the Gap Fixes topic is Gap Fixes' decision.
8. Change class: `capability — ladder: entry: maturation.ladder` (a new raise reason, a setting and a lint).
9. Who approves: Echo, under the standing rule that only constitution and protected-list changes need the operator (2.0 Rule 82; `CLAUDE.md` Standards, "Approval Only Where Required"), on the Chief of Staff's assignment of this work on 5 December (message 245733f4). No constitution file or CODEOWNERS path is touched.

## Open questions

*(none)*

## Maturation plan

- **dark-window:** none. Gap Fixes classes the tracker misreporting as an Urgent gap, so the change is live wherever the ladder runs on release.
- **test-agent-live:** the unit and integration tests above on the exact pushed tree, plus a read of `GET /maturation/ladder` on a throwaway development agent built from the branch.
- **dev-agent-live:** live on Echo from the release that carries it. First read on the Studio: the audited entries read as declared, the twelve rows appear, and `counts.silentPastWindow` and `counts.silentInPractice` are non-zero with a kind per feature.
- **fleet:** follows `maturation.ladder.enabled`, which is development-agent gated (503 on the fleet), and raises need a review or silent topic; this change adds no separate gate.
- **graduation criterion:** within two weekly Gap Fixes sweeps after release, every feature shown silent on the pool board has a disposition (fixed, instrumented, re-laddered, retired, or a dated reason), and the lint has run in at least one commit hook with its advisories printed. A zero count of raises is not a pass.
- **ladder:** maturation.ladder
