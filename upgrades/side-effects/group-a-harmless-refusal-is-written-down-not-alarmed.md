# Side-Effects Review — A refusal of the older sign-in is written down, not alarmed, while signed reads work

**Version / slug:** `group-a-harmless-refusal-is-written-down-not-alarmed`

**Change class:** correction — corrects: observed: on 27 December 2026 the server raised 13 alerts about a machine that refused only the older sign-in while its signed reads got through — surface: agent server, health notices

## Three questions

1. **Harm removed, and how often:** at nearly every start of the server an alert comes for a paired machine that refuses the older sign-in, although reading that machine works. It was raised 13 times on 27 December 2026. Nothing had changed between them, and such repeats hide a real alert.
2. **Smallest change:** this one case becomes a line in the log. Four lines in, nine out, in one file.
3. **Left out on purpose:** remembering the refusal over a restart. The log gets one line per start instead, and that disturbs nobody.

## What is known and what is inferred

- Known: the alert has two forms. The full one says that work cannot be started there and that reads leave the machine out. The milder one says that only calls by the older sign-in are refused.
- Known: in the log of 27 December 2026 stand 13 alerts of the milder form and 4 of the full one. The four were raised while no signed read had got through, and none was cleared again within seconds.
- Known by reading the code: a refusal that comes before the first signed read after a start still raises the full alarm for that short time. It did not happen on that day.
- Not measured: how often that order occurs elsewhere.

## What changes

- `src/core/peerAuthRefusals.ts`: while signed reads of a machine get through, a refusal of the older sign-in is written to the log and raises no alert. The full alarm is unchanged.

## 1. Over-block

None.

## 2. Under-block

A person no longer sees in the health notices that actions by the older sign-in fail on that machine. The log says so, and placement still skips the machine with its reason.

## 3. Level-of-abstraction fit

In the one place that turns a recorded refusal into an alert.

## 4. Signal vs authority compliance

No permission is touched. What is refused stays refused.

## 4b. Judgment-point check

None.

## 5. Interactions

When a signed read is refused, or none has got through for ten minutes, the full alarm comes as before. When signed reads work again, that alarm is cleared.

## 6. External surfaces

None.

## 6b. Operator-surface quality

One health notice goes away: that a paired machine refuses the older sign-in although its signed reads work. The log keeps it, and the placement preview still names the machine and the refusal. The notice for a machine that cannot be read is unchanged.

## 6c. Delight the user

The health notices name only what needs somebody.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: Required outcome: an alert means that something needs attention. Dropping the whole alert is out: a machine that nobody can read must still be named. Failure prevented: a real alarm lost among repeated harmless ones. Guard: one test holds both sides, the line in the log without an alert and the full alarm; another reads the health page before and after a signed read.

## 7. Multi-machine posture
machine-local BY DESIGN: Each machine judges its own calls and writes its own log. Reason: whether a call got through is known only to the machine that made it.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** every place that reads the refusals or the text of the alert
- **Found:** the two placement checks and the calls between machines; they read the stored refusal, none reads the text
- **Differs:** until now both forms were raised as alerts.

## Constitution check

One run on 27 December 2026, completed, 4 notes. Two were right about this paper and are corrected in it: a health notice does go away, and the refusal is not harmless for every action, because work that needs the older sign-in still fails there. Two concern lines this change does not touch: the ten minutes for which a signed read counts, and the upper limit of remembered machines. The corrected text was not checked again.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 27 December 2026. VERDICT: PASS on the code. Asked whether the full alarm can appear for a moment at a start, before the first signed read; the count above answers it.
