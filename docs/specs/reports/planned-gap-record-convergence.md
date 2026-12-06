# Convergence Report — Planned gaps: a booked window on a test machine that Local Verify admission can honour

## Cross-model review: codex-cli:gpt-6.2-astra

The external GPT-tier reviewer ran through the agent's codex CLI in all six rounds (every call returned a verdict; none degraded). Gemini and Grok were not available on this agent (Gemini not signed in, Grok not enabled), so codex was the only external family. The constitutional conformance check also ran in every round.

## ELI10 Overview

Our test machines take the next waiting check within a second of finishing the last one. That is great for throughput, but it means a job that needs a machine to itself at a set time (a long fixture run, a recheck of an archive) can never find a quiet moment. This spec adds a small booking record: "this machine is booked from A to B, for this reason". Each booking says how long the job takes, adds a stated margin, and ends by itself. Before the window there is a short drain, so a check that would still be running when the window opens is not started.

A booking only counts if a real message from the scheduling session, delivered through the agent's own message store, opens with `BOOK <id>` and names the same booking, machine and times. A booking that would also pause the `main` branch check needs a second, separate `HOLD-MAIN <id>` message from the coordinating session. Everything else in the file is shown as "does not count, and why", so a stray edit cannot hold a machine.

This change builds the record, the expiry rules, a read-only view of bookings, and one pure function that answers "may a check start on this machine now?". Calling that function from the dispatcher is a separate change with its owner, reviewed Sunday at 16:00, so this release changes no admission behaviour by itself.

## Original vs Converged

- **Approval got much stricter.** At first a booking counted if its approval message merely mentioned the booking and window. Review showed a refusal, a question, a cancellation, or a reply quoting an older approval could then count. Now the message's first line must be the decision (`BOOK <id>` or `HOLD-MAIN <id>`), the id and machine must match as whole words, the drain start is part of what is approved, every time the message names must be one of the booking's own times, and the window must still be the size it was booked at.
- **Holding `main` needs two different people's messages.** The coordinating session must be configured, must differ from the booking session, and must send its own separate message.
- **Writes are serialized.** The coordinator who commissioned the work had asked to skip locking, since there is one writer by design. Every external and conformance round flagged the lost-update risk as a Structure-beats-Willpower gap, so the converged design adds an exclusive lock file (a held lock refuses the call, a lock older than 5 minutes is cleared once and logged, a call removes only its own lock), plus a changed-file check on every write.
- **Failures are visible, never silent.** An unreadable record, an unreadable audit log, a truncated held-back list, duplicate ids and overlapping rows each show up in the view with a reason, and admission keeps admitting.
- **Release before the window ends the drain at once**, because a window that will not open needs no protection; the daily figures count only bookings that bind, across midnight, and the four-hour alarm compares exact time.
- **Claims were narrowed to what is true.** The spec no longer says a hand edit can never revive a booking: clearing a release by hand, or restoring an older copy, can.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1 | security, adversarial, integration, decision-completeness, lessons-aware, codex, conformance | 14 | 4 | approval checks tightened, read failures surfaced, live config, token-boundary matching, binding-only daily figures, size and text caps, Chief rules |
| 2 | codex, conformance | 4 | 2 | daily figures from all binding gaps, affirmative action line, changed-file check on writes |
| 3 | codex, conformance | 5 | 2 | whole-line action, colon in token boundaries, drain start in the approval, held-back read error, retention wording |
| 4 | codex, conformance | 4 | 3 | exclusive write lock, first line only, read-time window-size check, read-time overlap check |
| 5 | codex, conformance | 3 | 4 | lock token and 5-minute stale age, release-before-start rationale, overlap parsing once |
| 6 (cap) | codex, conformance | 4 | 5 | exact-time alarm, named times must belong to the row, narrowed protection claims; two accepted at the cap (below) |

The internal reviewers (all six lenses) returned "converged" in rounds 2 to 6; their minor findings were fixed in passing.

## Proportion

Tier 2: about 1,000 lines of new store and route code, about 1,200 lines of tests, and a 370-line spec. Six rounds used of the tier cap of six. The external reviewer kept finding real, if narrow, design gaps until the cap; each was fixed or accepted below.

## Left behind

Accepted design findings at the round cap (not about operator safety or security; data-loss exposure is bounded as stated):

- **Lock is a lock file, not an OS-managed lock (codex r5, r6; conformance r5, r6).** Two calls clearing the same stale lock at the same moment can both proceed, and a call stalled more than 5 minutes inside its own write could still rename over a newer change after its changed-file check. Reason: one writer by design, a booking call takes milliseconds, a stalled call never removes another's lock, the changed-file check refuses most cases, and every write is logged. Listed under Later work in the spec.
- **Times are not compared by role (codex r5, r6).** The check now refuses a row whose times were edited to coincide, but two times swapped with each other would still pass the text check (the window-size check and the overlap check catch most such edits). Reason: the booking helper writes these messages, and a structured approval field is listed under Later work.
- **Clearing a release by hand, or restoring an older file, revives a booking (codex r6, conformance r5, r6).** Reason: the spec now states this plainly; persisting release events outside the record is Later work.

Precision and judgment-floor findings, not iterated on:

- Fixed limits (24-hour window cap, text caps, 60-minute default drain and run estimate, 512 KB audit tail, 200 held-back rows) were flagged by conformance as Judgment Within Floors. Each is classified in the spec's decision table as a judgment-candidate with its floor and arbiter (the twice-weekly cost review), which is the prescribed answer; contested and cleared.
- The 60-minute default run estimate can block a short check whose estimate was omitted. Reason: the dispatcher supplies the estimate when it has one; the default is the safe direction.
- Daily history re-evaluates past bookings against today's configuration. Listed under Later work (record binding state at booking).
- Related work: codex suggested a possible overlap with scheduler slot leases. The related-work search found no time-bounded booking in that subsystem; no scope change.
- First line `BOOK <id>` with a condition on a later line would still count. Reason: the helper writes a fixed format; checked as a guard on structured input, not an inference about meaning.

## Full Findings Catalog

**Round 1.** Internal (three paired-lens reviewers): approval policy read at startup, not live (fixed: live config); unreadable record silently admits everything (fixed: `recordError`, visible decision); released-before-start gap still drains (fixed: effective end); approval match by substring (fixed: whole tokens; duplicate ids ignored); daily minutes counted non-binding gaps and missed midnight (fixed). Codex: Chief approval could be the booking message (fixed: separate, different-session message), text and window caps missing (fixed), local-time strings accepted (fixed: ISO with zone only). Conformance: fixed limits need floors and arbiters (classified in the decision table).

**Round 2.** Internal: Chief same as booker, refusal at booking time, input parsing (fixed). Codex: daily figures ignored ended gaps (fixed), approval did not state an affirmative action (fixed: action line), concurrent writes could lose an update (fixed: changed-file check), graduation occupancy wording (fixed). Conformance: missing lock (carried).

**Round 3.** Internal: converged. Codex: action must be a whole line (fixed), colon in token boundaries (fixed), drain start not approved (fixed), held-back read errors silent (fixed: `heldBackError`), retention wording (fixed). Conformance: lock, quoted action line (carried).

**Round 4.** Internal: comment and assertion minors (fixed). Codex: timestamps reusable across roles (partly; see round 6), restoring a released row (narrowed), lock (fixed: lock file). Conformance: lock, quoted action line (fixed: first line only), fixed limits (contested and cleared).

**Round 5.** Internal: stale comments, overlap parsing cost, stale-lock clearing race (fixed comments and parsing; race accepted). Codex: drain edit passes via shared time text (fixed in round 6), stalled lock holder (fixed: token, 5 minutes), scheduled release ends drain early (kept, with rationale in the spec). Conformance: 30-second stale age (fixed: 5 minutes), conditional on later line, release revival, audit tail (left behind).

**Round 6.** Internal: converged; awareness entry missing `heldBackError` (fixed). Codex: role matching (partly fixed, rest accepted), lock race (accepted), restore revives release (claims narrowed), alarm rounding (fixed). Conformance: fixed limits, lock, conditional line, release revival, audit tail, daily re-evaluation (left behind as above).

## Convergence verdict

Converged at round 6, the Tier 2 cap. The internal reviewers found nothing that changes what gets built from round 2 on; the last external and conformance findings were either fixed or accepted above as narrow risks with stated reasons, none touching operator safety or security. Spec is ready to approve and build.

related-work-review-sha256: e2f8d1800b780f3096bb24d20d22338d702f808fa2590934328fe2fa3f60cec8
