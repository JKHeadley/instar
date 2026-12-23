A look at existing schedules is taken for a change and asks for approval. Seen once, on 2026-12-22 at 22:17 PT; the owner had asked the day before that harmless calls stop asking.
One exact call name is added to the existing list of calls that only read: one line.
Left out: a general rule for the word "peek", the other spelling, and every call that creates, changes or deletes. No existing setting removes the harm.

# Looking up a schedule counts as a read

**Change class:** correction — corrects: observed: on 2026-12-22 at 22:17 PT a call that only shows existing schedules was recorded as a change and asked for approval — surface: the check that decides whether a call to an outside service needs approval

## Summary of the change

Tier 1. `EXACT_READ_TOOL_NAMES` in effect-kinds.ts gets a third name, `mcp__codex_apps__automations__peek`. The server's classification and the hook on each machine both use that list.

## Decision-point inventory

One existing decision: does this call read or change? For one exact name the answer becomes "read".

## 1. Over-block

Less than before: one harmless call no longer asks.

## 1b. Simplest robust route

The list for exactly this case exists. A setting does not: the list is compiled in. Teaching the word rule "peek" would open the same word for every service.

## 2. Under-block

- The call has two options, a schedule's id and whether to include recent runs. Both only look. It has no create, change or send action (Identity and Security, from the tool catalog).
- With an id it can show any schedule of the same signed-in account. That is a look, and it changes nothing.
- If the service one day gave this same name a changing action, the list would not notice. That holds for every name on it.

## 3. Level-of-abstraction fit

The name stands in the list made for it, beside the commit comparison.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md this is an exact name match that opens one read. It blocks nothing new.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

- Every other call keeps the rule it had. A session may still create a schedule without a card.
- The spelling with one underscore, `automations_peek`, still asks. The record shows only the spelling with two.
- When the server cannot be reached, a machine with imported approvals refuses the call, as it does for the comparison. Two older exceptions let it through there: every kind of this service still has its old approval, or the machine's own list names the call as a read.
- Three tests said that this lookup asks. They now say it does not, and keep the other spelling, changes and deletions as asking.

## 6. External surfaces

One request less to the owner. The outside service sees the same call.

## 6b. Operator-surface quality

Not touched.

## 6c. Delight the user

Fewer needless questions.

## 7. Multi-machine posture

Each machine gets the name with its update: the server from the release, the hook because it is written anew on every update.

## 8. Rollback cost

Revert the commit. The lookup asks again. No data is involved.

## Self-action

None is added.

## Seen before

- **Searched:** the history of `EXACT_READ_TOOL_NAMES` and `deriveEffect`, and the tests that name `automations`
- **Found:** fe07053517 (2026-12-04) for the commit comparison and #4968 (083db35879, 2026-12-22) for the Threadline trust list, each a read taken for a change
- **Differs:** the same cause, an unknown word, on a third call. The rule for unknown words stays, because it is the careful side; three exact cases in three weeks do not justify opening it

## Evidence pointers

- The approval record of 2026-12-22 22:17:19 PT: this call, empty input, booked as `codex_apps.modify` (read by Identity and Security). No delivered card was found for it.
- Old and new classification compared by hand: 195 names with three inputs each, only this name differs.

## Constitutional review

Checked on the final draft; three points.

- "The design requires approval for schedule changes and deletions categorically." That is so today and this change does not touch it. It removes one question and adds none.
- "The fixed spelling boundary forces an approval request for the single-separator lookup." Only the spelling with two separators has been recorded. The other one joins the list when it is seen; that is one line.
- "The new exemption treats the exact tool name as sufficient proof of read-only behavior." The proof is the tool's own description, read by Identity and Security: its only options are a schedule's id and whether to include recent runs, and it has no action that creates, edits or sends.

## Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt or schedule is added.

## Second-pass review

**Reviewer:** Identity and Security Levels

**Verdict:** PASS, with two corrections of wording that are made.

"PASS for the code in 599188b1, with 12 independent comparisons confirming only the exact lookup changes to read and the generated hook sharing that list. Please correct the comment and record to say other calls retain their prior rules, including the creation exception, and qualify offline refusal because the hook allows all-legacy services and locally listed reads."

Since that look only the comment line and these records changed.
