- **Harm:** after a long conversation is shortened, the agent gets the saved words of its owner back. This recovery text must be shown only to the person it belongs to, by one rule in every place.
- **Smallest change:** each of these scripts asks first. When memory privacy is off, ordinary sessions keep their recovery text. With privacy on, sessions without an audience label receive those words only when the agent has verified a single person.
- **Left out on purpose:** any change to what is stored, to who counts as the owner, and to the live server.

# Side-Effects Review — Group: recovery text is shown only to the person it belongs to

**Version / slug:** `group-recovery-text-only-for-its-person`

**Change class:** correction — corrects: observed: on 26 December 2026 the rule that recovery text is shown only to the person it belongs to was not the same in every place — surface: the text an agent gets after a long conversation is shortened

## Summary of the change

Tier 1. One rule, written once for the shell scripts and once for the script in JavaScript: owner and system yes; no label only with privacy off or with one verified person; every other label no. Four places use it: the standing text, the last words, the kept wishes and the instructions before a shortening.

## Composition

The single member is upgrades/side-effects/recovery-text-only-for-its-person.md, with its plain record upgrades/side-effects/recovery-text-only-for-its-person.eli16.md and its release fragment upgrades/next/recovery-text-only-for-its-person.md.

## Decision-point inventory

One: may this session be shown the words of the owner? It is decided by labels and settings, not by a model.

## 1. Over-block

If you share memory with named people, a session without an owner label may omit your saved words and wishes after its conversation is shortened, even when the live server can show them. This is the row "no label, two people" of the cases, and it is on purpose.

## 2. Under-block

The count is local to each computer.

## 3. Level-of-abstraction fit

Simplest sound route: the check stands where the words are read. A check at the place where they are stored would not know which session asks.

## Framework generality

The scripts run for claude-code. The text codex-cli gets comes from the server.

## 4. Signal and authority

The rule only holds text back; it gives no permission. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The live server keeps its own check. When it answers, its answer counts; the scripts decide only about the copies on the disk.

## 6. External surfaces

None. No route and no page changes.

## 7. Multi-machine posture

Each machine decides from its own settings and its own count of people. With memory privacy on, a machine that has not finished counting shows nothing to a session without a label.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

Recovery text is shown only to the person it belongs to. Tried with the scripts as the updater writes them, in twenty kinds of session: each showed the words, or held them back, as planned.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no loop, no schedule and no model call.

## Evidence pointers

tests/unit/standing-packet-hook.test.ts, tests/unit/pre-compact-steer.test.ts, tests/e2e/session-hooks-full-run-injections.test.ts. Tried with the scripts as the updater writes them, in twenty kinds of session: each showed the words, or held them back, as planned.

## Seen before

- **Searched:** the scripts that run when a conversation is shortened, the rules of memory privacy, and what has landed on both.
- **Found:** the live server has this rule.
- **Differs:** the same rule now stands in the scripts too.

## Constitution check

One completed run, 113 standards, four possible points, all answered here. The rule itself was set by the session that owns identity.

- **A session without a label may get the text when privacy is off or one person is verified.** With privacy off the agent works for one owner and its memory is not divided; that is the choice of the owner and stays as it was. With memory privacy on, each computer uses its own completed count. Computers can disagree until they see the same people.
- **Why not let a session without a label have the text when the server would allow it?** Because the scripts cannot know whom it serves. The omission is on purpose, is named above, and deletes nothing.
- **Scripts and server answer the same question twice.** They follow the same rule. Where they can differ, the script holds text back and never shows more. The cases name every kind of session, so a change on one side shows.
- **Each machine uses its own count.** That is so for the server too, and this change does not alter it. A count that is not finished or cannot be read means no.

## Second-pass review

**Reviewer:** Ladder Operations, independent of the author. The rules of memory privacy were read by the session that owns identity.

**Verdict:** PASS on the code, on 049c0952, by both. On the newer base c81e1fbe the change is the same line for line (bf683809). One test then got one more line, a wait for late answers, and the check now answers in words instead of an exit code, because the script before a compaction may only exit with 0. The reviewer read both, ran the check for 14 kinds of session and carried the pass over to 47d7ef36. The first version went back with one point about settings and counts that are not finished or not clear; they mean no now, and each has a case.
