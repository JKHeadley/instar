All sessions of an agent shared one edit count, so a busy session made the reminder stop a quiet one (reported in #133; not counted on our machines); the new case in `tests/unit/scope-coherence-reentry.test.ts` fails on today's main.
Count each session by itself in the same state file and judge it by its own count.
Left out: the server routes, the reset at session start, Codex counting, new files, settings and routes.

# The step-back reminder counts each session's own work

**Change class:** correction — corrects: observed: a session was stopped by the scope reminder for edits another session had made — surface: scope-coherence collector and checkpoint hooks

## Summary of the change

Tier 1. The idea of #133 by Brian Jones on today's main. The collector hook applies each action to the shared total and to an entry for the session. The checkpoint hook reads the entry. The session is named by `session_id` from the hook's input; the original used an environment variable with the process number as fallback, which differs at every hook call.

## Decision-point inventory

One decision changes its input: whether this session has reached 20 actions. The threshold, the half-hour pause for the machine and the minimum age stay. The age is now that of the session's own count.

## 1. Over-block

Less than before: edits of other sessions no longer count.

## 1b. Simplest robust route

No setting covers this. #4136 solves the same with files per session, a sweep and new routes; this change needs none of them.

## 2. Under-block

A session is no longer pushed over the threshold by others. A Codex session is no longer stopped by Claude sessions' edits; its own edits are not counted today either.

## 3. Level-of-abstraction fit

The change sits in the two hooks that write and read the count.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the count stays a reminder that stops once and never twice in a row.

## 4b. Judgment-point check

No new judgment.

## 5. Interactions

GET /scope-coherence keeps reading the shared total. A session start still resets the whole file, so counts of running sessions begin again, as today. Two hooks writing at the same moment can lose one action, as today.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No text for the operator changes.

## 6c. Delight the user

Fewer interruptions that make no sense to the session.

## 7. Multi-machine posture

Local by nature: the file belongs to the machine where the session runs.

## 8. Rollback cost

A revert. The old hooks ignore the new field.

## Migration parity

Both hooks are written anew at every update, so existing agents receive the change. An old state file works without a conversion.

## Self-action

No loop, timer or retry. At most 50 session entries are kept; the least recently active go first.

## Related work

#133 (original), #4136 (larger own solution, open).

## Seen before

Once, by the author of #133 in May.

## Class-Closure Declaration

No existing defect class fits: state shared by sessions was judged as one session's. A test with two sessions fails if the shared count decides again.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. It read the draft against today's main, confirmed that input without a session name behaves as before and that the list of sessions stays bounded, and passed it.

## Constitution check

One run at 22:16 Pacific on 23 December on the side-effects record, 111 standards, three advisory findings, no code change. Afterwards only this section was added.

- **"Judgment Within Floors", the fixed numbers:** the threshold of 20, the half-hour pause and the minimum age are older than this change and stay. New is the cap of 50 session entries. It rejects no session: the entry idle longest goes first, and that session would count from zero again.
- **"An Instar Agent Is Always a Multi-Machine Entity", the count of one machine:** a session runs on one machine, and its hooks run there after every action. A shared count would need a network call each time and would tell the session nothing new.
- **"Rule 2: Self-Hosting", a lost action or a reset:** both exist today and are stated openly. A lower count only makes a reminder come later. Nothing is decided or deleted by it.
