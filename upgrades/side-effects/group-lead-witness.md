# Side-Effects Review — A machine takes over a lapsed lead only with a witness

**Version / slug:** `group-lead-witness`
**Change class:** correction — corrects: observed: on 2026-12-24 at 18:12 a power cut took down both machines that may lead, a third machine was running and could not take over, and for 11 minutes nobody led — surface: which machine answers when the leading one is gone

- **Harm removed.** On 24 December 2026 at 18:12 a power cut took down the main machine and its stand-in at the same moment. A third machine kept running but is set to watch only, because letting it lead by settings alone is not safe: a machine whose own line is cut also sees a lapsed lead, and would then lead beside a healthy one. For about 11 minutes nobody led; it ended only because the main machine came back. No message came in during that time, by luck.
- **Smallest change.** One more question before a machine takes over the lapsed lead of another one. Either another machine has answered for two minutes and names no living leader, or nobody answers and Telegram has held messages that nobody fetched for five minutes. The rule can only hold a takeover back. It is off unless it is switched on for a machine.
- **Left out on purpose.** A vote among machines; a takeover when nobody answers and no message waits; and any change to a machine that takes back its own lead.

## Over-block and under-block

With the rule on, a machine takes over two minutes later than before, also when the lead was given up on purpose, and not at all when nobody answers and no message waits. In that last case scheduled jobs stand still until a leading machine is back; no message is left waiting, because there is none. A witness whose own line to the leader is cut in the same way also names no leader. Then the takeover goes on as it does today without the rule, and the higher lead number wins when the line is back. A machine that takes back its own lapsed lead is not asked for a witness.

## Failure modes

If Telegram does not answer, the number of waiting messages counts as unknown and the machine stays out. A zero, a failed question or a gap of more than three minutes between two readings starts the five minutes again. A witness that comes and goes starts its two minutes again. If the leader renews while Telegram is being asked, the claim is judged again and dropped.

## Class-Closure Declaration

`unbounded-self-action`: closure guard, a claim without a witness is refused, held by tests in tests/unit/TakeoverWitness.test.ts.

## Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

## Multi-machine posture

The switch is set for each machine on its own. It is meant for a reserve machine. A main machine and its stand-in keep today's behaviour.

## Team posture

There is no new permission.

## Rollback cost

Revert the commit. Nothing is stored differently.

## Seen before

- **Searched:** the lead code and its earlier repairs, and the open changes with "lease" in the title (none).
- **Found:** the rules for a machine that comes back from a stall and for one that has just started, both in this file; they ask other machines first.
- **Differs:** those two protect against an old copy of the lead. Neither covers a machine whose own line is cut for a long time.

## Constitutional review

One run on this record on 24 December 2026, completed, three possible findings. After it, and after the reading, two points of the reviewer were built in: a lead given up on purpose is waited for as well, and the two minutes count from the first answer of another machine.

- **Name the Gravity Wells.** Right, and chosen: when nobody answers and no message waits, the reserve stays out for as long as that lasts. From where it stands, a dead house and its own cut line look the same. Leading then could give the person two different answers; staying out costs scheduled jobs, and no message, because none waits. The first waiting message ends it after five minutes.
- **Always a Multi-Machine Entity.** The switch is set per machine on purpose: it describes the role of one machine, a reserve, as the existing setting for who may lead does. Shared by all, it would also slow the stand-in, which should go first.
- **Judgment Within Floors.** Two minutes: a machine that may lead tries at least once a minute, so it goes first twice over. Five minutes: longer than a planned restart of the main machine, which took 57 seconds that evening. Three minutes between two readings: twice the time between two attempts to take the lead. The lead itself is a yes or no that two machines must judge alike, so it stays a fixed rule.

## Second-pass review

**Reviewer:** Ladder Operations, which did not write the change (notes 5da13df2 and eb9dafb9)

**Verdict:** Operations, code read 24 Dec, PASS, on the final code. By reading; the reviewer ran no test and names the test figures as the author's.

**simplestRobustRoute:** one question in the one place that takes a lapsed lead; no second program that watches, no vote.

1. No way to a second leader besides the one named by the author: a witness that is cut off in the same way as the machine that asks. An old answer cannot mislead, an unconfirmed answer is not recorded, and a renewal that arrives while Telegram is asked is judged again.
2. Repaired after the reading: a lead given up on purpose skipped the question, so the reserve could have beaten the stand-in. It now waits like any other.
3. Repaired after the reading: a main machine that comes back is itself the first to answer. The two minutes now count from the first answer, so it is not overtaken. A test plays this.

## Framework generality

The change is framework-agnostic: it decides which machine leads, before any session of claude-code, codex-cli, gemini-cli or another one is involved.
