# Convergence Report — Pre-tool guard for Pi sessions and jobs, and no tools on Pi one-shot calls

**Spec:** [docs/specs/pi-pretool-guard.md](../pi-pretool-guard.md)
**Slug:** `pi-pretool-guard`
**Converged at:** round 12, under the skill's round-cap rule (cap 6 for Tier 2), by Echo's decision (2026-12-05). Round 12's three design findings are fixed in the text; nothing design-class is accepted unfixed except the items in Left behind, each with its reason.
**Iterations:** 12

related-work-review-sha256: 7e85a656efa4134f8439a14e0440cea4ade396e0f6cf43d681738c38cf35b2c9

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT-tier pass ran through the agent's codex CLI in all twelve rounds, from a neutral working folder, with no spawn-cap override, using the parent spec, `docs/signal-vs-authority.md` and the Pi 0.78.1 probe record as context. Every round returned `ok` with verdict SERIOUS ISSUES; the findings narrowed from the guard's basic shape (rounds 1-4) to process cleanup and update ordering (5-8) and then to rollback and recovery detail (9-12). gemini-cli was not used.

## ELI10 Overview

Pi is one of the AI programs Instar can run its work through. Until now, when Instar ran Pi, nothing checked the shell commands Pi chose to run: a command that wipes a disk would simply run. Claude, Codex, Antigravity and Gemini all have a safety check in front of their shell commands. This change gives Pi the same check.

It works through a small plug-in that Pi loads at start. Before any command runs, the plug-in hands it to the same checker the other engines use, and only lets it run if the checker says yes. If anything goes wrong (the checker is missing, slow, or answers nonsense) the command is refused, not allowed. In sessions Instar starts, the person's own Pi plug-ins are switched off, because a plug-in that runs after the check could quietly change the command that was approved; the person is told once if they had any.

The trade-off: someone whose AI model reaches Pi only through one of their own plug-ins finds that Instar's Pi sessions can't use that model until it is set up in Pi's standard model file. The change also fixes a gap in the shared checker that affected every engine: if it couldn't read the command, it used to let it through; now it refuses.

## Original vs Converged

- **Guidance.** Originally a "be careful" note from the checker blocked the command once so the model would see the note. Now the command runs and the note is placed in front of its output, as on Claude, kept until that output arrives and cleared at the end of the turn.
- **How the command reaches the checker.** Originally long commands went as program arguments, which other users on the machine can see; now always through standard input, and the shared checker refuses input it cannot read (fixed in both copies of the checker, for every engine).
- **Stuck checkers.** The plug-in now kills the whole process group of a checker that hangs, and logs its own refusals so the server sees them.
- **Updates.** Launches now refuse an old adapter or an old checker left behind by a half-finished update, every call carries a protocol name the adapter must recognise, and the checker file is written atomically.
- **Other ways Pi runs.** One-shot and RPC calls get no tools at all; the RPC client refuses Pi's direct shell command; pipe mode is off for engines other than Claude and Codex.
- **Notices.** The one-time "your own Pi plug-ins are off here" message is recorded only after it was actually delivered; jobs only log.
- **Rollback.** Originally a later release would delete the plug-in file. Review showed no moment can prove no guarded session will start again, so the file and the adapter's Pi path are now kept for good; a rollback removes only the launch wiring and puts back `-ne`-free one-shots.

## Experience fit

- **Source:** the owner's words on this project, msg 152843 (2026-12-01): "Please do not hobble this and grind progress to a halt by forcing unnecessary limitations … port antigravity to the level of Claude code and codex", applied to Pi by the author; and msg 152860 asking that an agent on one engine is told of a gap and offered a route.
- **Ordinary journey:** an owner whose agent uses Pi sees nothing new unless they have their own Pi plug-ins; then one plain message, once per machine, says what is off and offers to set up their model another way. Destructive commands are refused with a reason the model can act on.
- **Contrasting case:** a Pi-only agent whose model comes only from a plug-in cannot answer in Instar's sessions until the model is set up in `models.json`. The server's notice still arrives; the person's own Pi still works. Recorded as a named residual (Left behind).
- **No repeat asks:** no approval, card or setting is introduced. Default-on, no switch, matching the other engines.
- **Evidence limits:** the interactive and job behaviour is proven by tests with Pi's module stubbed and by the Pi 0.78.1 probe; the full live proof on a throwaway agent (spec section 4.2) runs before merge.

## Iteration Summary

| Iteration | Reviewers who flagged design issues | Design findings | Left behind | Spec changes |
|-----------|-------------------------------------|-----------------|-------------|--------------|
| 1 | codex | 3 | 0 | start failure handling, rollback covers running sessions and RPC, read-only proof narrowed |
| 2 | codex | 3 | 0 | shared guard long-command fail-open, batch guidance, Pi-only rollback |
| 3 | codex | 3 | 0 | joint rollback keeps the `pi` path, argument shortcut removed, cleanup independent of the stuck process |
| 4 | codex | 4 | 0 | process ownership, command privacy, guidance runs with the result, proof covers each configuration path |
| 5 | codex, internal reviewer (security and integration) | 3 + 4 | 0 | process groups, extension-own logging, RPC startup, pipe hold, node/python parity |
| 6 | codex | 3 | 0 | server-sent notice, guard test can't pass for the wrong reason, rollback text aligned |
| 7 | codex | 3 | 0 | running sessions at update, adapter protocol marker, jobs log only |
| 8 | codex | 3 | 0 | guard version check at launch, protocol field in every call, live-proof order |
| 9 | codex | 3 | 1 (contested: launch wiring) | separate 3g configuration, launch-site inventory, rollback session count |
| 10 | codex | 3 | 1 (residual: extension-only provider) | rollback counts every live session, one-shot parity cited, 3g extended to recovery |
| 11 | codex | 3 | 1 (contested: manual recovery) | atomic guard write, files kept in every release, overlap check recorded |
| 12 | codex | 3 | 0 | rollback argv per path, retention aligned everywhere, guidance cleared at turn end |
| 13 | internal reviewer (lessons-aware) | 1 | 0 | commit gate found the CMT-2796 quote's "Follow-ups" with no tracked marker within 200 characters (marker moved next to the word); reviewer found the carrier lint already failing because the CMT-2710 and CMT-2796 quotes had no empty quote line between them (separator added; lint clean, 10 of 10) |
| 14 | internal reviewer (lessons-aware) | 0 | 0 | none: confirmation round on the round-13 text |

Standards-Conformance Gate, by round:
- Round 1. Standards-Conformance Gate: ran (8 flags)
- Round 2. Standards-Conformance Gate: ran (12 flags)
- Round 3. Standards-Conformance Gate: ran (9 flags)
- Round 4. Standards-Conformance Gate: ran (5 flags)
- Round 5. Standards-Conformance Gate: ran (6 flags)
- Round 6. Standards-Conformance Gate: unavailable: not run by the author this round (a process miss, not a server fault); the next run (round 9) covered the round 6-8 text
- Round 7. Standards-Conformance Gate: unavailable: not run by the author this round (same miss)
- Round 8. Standards-Conformance Gate: unavailable: not run by the author this round (same miss)
- Round 9. Standards-Conformance Gate: ran (6 flags)
- Round 10. Standards-Conformance Gate: unavailable: not run by the author this round (same miss); round 11 covered it
- Round 11. Standards-Conformance Gate: ran (8 flags)
- Round 12. Standards-Conformance Gate: ran (6 flags)
- Round 13. Standards-Conformance Gate: ran (6 flags; the same recurring flags as round 12, listed in Left behind; round 13 changed no design text)
- Round 14. Standards-Conformance Gate: not run again: round 14 confirmed the round-13 text, which the round-13 gate run already covered (the two texts differ by no design word)

Internal reviewers: one independent reviewer (security and integration) ran in round 5. The full six-lens internal pass did not run in every round; a final six-lens review ran on the round-12 text and found no design finding (see Convergence Verdict). This is a gap against the skill's every-round rule and is stated here rather than hidden.

## Proportion

⚠ Tier 2 (security-sensitive guard; about 1,200 lines of source and tests across 12 files, spec about 270 lines): 12 rounds against a cap of 6. The extra rounds each found a real defect in update ordering, process cleanup or rollback, so they changed the build; the cost is noted for the retrospective.

## Left behind

- **The command guard's pattern veto blocks a destructive-looking command quoted as data** (constitution check, every round). Inherited from the parent spec's ruling on the shared guard; this change does not alter the guard's rules. Not iterated.
- **20 s deadline and 1 s kill grace** (constitution check). Contested: the deadline matches the parent adapter's budget for one guard call; the grace only ends a process that has already missed the deadline. A refused command can be retried by the model.
- **Refusing extra `-e` / `--no-builtin-tools` launches** (constitution check). Contested: Instar passes neither; an extra extension can rewrite the checked command (probe evidence 2), and Pi gives no ordering control (CMT-2796 item 4).
- **Text markers as version checks** (constitution check). Contested: both files are written atomically, so the check tells a whole old file from a whole new one, which is its whole job; behaviour is proven by tests on the shipped literals.
- **Two copies of the command guard (init and migrator)** (constitution check). Inherited layout; an equality test pins the read block in both.
- **File tools blocked when the node path or agent home is missing** (constitution check, round 12). Contested: the launch refuses before a session starts without them, so this is only reachable if the files vanish mid-session; failing closed there is the parent's rule.
- **Extension-only model provider unavailable in Instar's Pi sessions** (codex rounds 9-12, constitution check). Accepted at the cap as a named residual (spec section 3): loading the person's extensions would let them rewrite checked commands. Availability, not safety. The notice names the cause and the agent sets up `models.json` on request.
- **Manual recovery steps in the notice** (codex round 11). Contested: Instar's rule is never to hand the person file edits or commands; the route is the agent doing the move on their yes, and the person's own Pi is unaffected.
- **Launch wiring in core** (codex round 9). Contested: core calls the engine table's optional `prepareLaunch` member with no Pi branch, as the parent's table design intends.
- **Extension-generated refusal with no agent folder leaves no local trace** (constitution check, round 11). Contested: with no agent folder there is nowhere authorized to write; the refusal reaches the model and the session transcript.
- **Related-work coverage** (codex, every round, precision). Checks recorded in the spec's Related work evidence, last updated in round 11; no overlap found.
- **Follow-ups** tracked in CMT-2796: live proof on the release within 7 days, Pi pipe mode, operator extensions once Pi can order them, protections for every engine. Item 3 (deleting the file after a rollback) is closed by the retention rule.

## Full Findings Catalog

Codex (GPT-tier), every round, with resolution:
- R1: extension startup failure → fail closed on load error, notice; rollback omits running sessions and RPC → covered; read-only proof narrower than the claim → claim narrowed.
- R2: shared guard fails open on long commands → stdin-only transport; duplicate in a batch consumes the guidance retry → later replaced by result-attached guidance; Pi-only rollback depended on the parent's → made independent.
- R3: joint rollback stub would unguard running Pi sessions → stub keeps `pi`; argument shortcut exposes command text → removed; cleanup depended on the stuck process → extension-owned group kill.
- R4: process ownership → adapter non-detached under Pi, extension kills the group; command privacy → stdin only; guidance changed execution → runs with result; proof missed configuration paths → cases 3a-3g.
- R5: process cleanup → close-handler kill; hung adapter invisible → extension logs `extension-unresponsive`; RPC startup contract → `--no-tools -ne`, `bash` refused.
- R6: notice depended on the disabled provider → sent by the server; guard test could pass wrongly → shim interpreters; rollback instructions disagreed → aligned.
- R7: running sessions had no rollout path → restart rule stated; adapter presence ≠ compatibility → protocol marker; job vs notice conflict → jobs log only.
- R8: partial update passes launch → guard marker check; extension outlives protocol → protocol field, fail closed; contradictory live-proof criteria → job first, then interactive.
- R9: 3g assumed an outage → separate configuration, provider proven first; rollback session history undefined → defined from session records; core wiring → contested (Left behind).
- R10: rollback eligibility by install time → every live session counts; one-shot parity unverified → cited `--tools ''`; operator recovery → 3g extended, residual named.
- R11: partial guard file → atomic writes; rollback misses future launches → files kept in every release; recovery on Pi-only → contested (Left behind).
- R12: rollback one-shot argv unclear → specified (drops `-ne`, keeps `--no-tools`); maintainers' instructions disagreed → retention everywhere, CMT-2796 item 3 closed; batch guidance eviction → cleared at `turn_end`, no count limit, tested with a batch.

Internal reviewer, round 5 (security and integration): adapter timeout could not end while a guard child held its pipes → pipes released on timeout; close-handler kill missing in code → added; guidance keyed only by id → id plus input; node and python readers disagreed on non-object input → aligned; rollback deletion needed a live-session condition → later superseded by retention.

Standards-Conformance Gate: recurring flags are listed in Left behind; earlier-round flags fixed in the text include the maturation-ladder line (owner's no-phasing words cited), guidance timing (now no time limit), and the related-work evidence.

## Convergence Verdict

**Converged at round 14. Tag rewritten with 14 iterations (first written at round 12).**

Rounds 13 and 14 (2026-12-05 10:23-10:26 PST) touched only the carrier block's formatting, found by the commit gate and the carrier lint after the round-12 stamp: no design, decision or commitment text changed, and the lessons-aware reviewer confirmed that on the diff. No codex pass ran in rounds 13 and 14, because there was no design text for it to review. The pre-commit code review's fix (the Pi row reads the exact `command` key) is recorded in the side-effects artifact; the spec's 2.1 wording already says the command text is in `command`, so the spec was not changed for it.

**Round-12 decision, kept for the record:** converged at round 12, under the round-cap rule; tag written with 12 iterations.

**Echo's decision (author and approver, 2026-12-05 10:02 PST).** Tag the spec. Basis:
- A final six-lens internal review (security, scalability, adversarial, integration, decision-completeness, lessons-aware) of the round-12 text, checked against the code and Pi 0.78.1's installed source, found no design finding and ended "Converged". It confirmed among other things that Pi validates arguments before the extension's hook and runs the same object, that a throwing `tool_call` handler blocks, that the extension ignores Pi's prefixed command, that a call without the protocol field fails closed, and that the stuck-adapter group is reaped.
- Its five precision items are fixed: stale line references, the notice step number (7, not 6) in the spec and a code comment, "probe 11" corrected to evidence 8, the offline file-search cost added to the plain overview, and the spawn-path test the spec names (`tests/integration/pi-guard-spawn.test.ts`), now written.
- Round 12's three codex design findings are fixed in the text. What remains in Left behind is contested with reasons or accepted at the cap as availability residuals; none is a safety, security or data-loss finding, so none goes to the operator.
- The spec touches no constitution or CODEOWNERS path, so the author approves it.

The merge condition stays the live proof on a throwaway agent (spec section 4.2), with every test tier run on the staged tree first.
