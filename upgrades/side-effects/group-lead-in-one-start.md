# Side-Effects Review — A machine that led last comes back as the leader in one start

**Version / slug:** `group-lead-in-one-start`
**Change class:** correction — corrects: observed: on 2026-12-20 at 17:24, 2026-12-22 at 19:43 and 2026-12-24 at 18:22 the main machine came up as a standby, took its own lead back a minute later and started the whole server a second time — surface: the time without an answer after a crash or a power cut

- **Harm removed.** After a crash or a loss of power the main machine first asks the others whether somebody else leads. That takes about a minute, and it is right. But the server came up as a standby meanwhile, and when the answer was there it had to start a second time. Seen three times in seven days on the main machine: 20 December 17:24, 22 December 19:43 and 24 December 18:22. Each second start left it without a server for about a minute.
- **Smallest change.** After a planned restart the start already waits for the answer of the others. The same is now done after an unplanned one, only on a machine whose own record says it led last, and for at most 90 seconds. Who may lead and how the others are asked is not changed.
- **Left out on purpose.** Shortening the question to the others: that minute keeps two machines from leading at once. Also building the parts a leader needs without any restart; that would be a large change.

## Over-block and under-block

During the wait the server answers "starting" instead of working as a standby. A standby does not answer messages either, so nothing is lost by that. If another machine does lead, the wait ends with its first answer. If the question to the others is not settled after 90 seconds, for example because another machine answers without a signature for minutes, the machine comes up as a standby and may start a second time later, as today; it is then up to 90 seconds later than before. That is the price: if two machines start at once and both led last by their own record, each may open up to 90 seconds later.

## Failure modes

If nobody can be asked at all, there is no wait. If the claim fails, the machine comes up as a standby. The program that watches the server gives a start ten minutes, so it does not end one that waits.

## Class-Closure Declaration

`unbounded-self-action`: closure guard, one start instead of two, and a wait of 90 seconds at most, held by tests in tests/e2e/boot-claim-safety-boot-path.test.ts.

## Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

## Multi-machine posture

Only a machine whose own record names it as the last leader waits; normally that is one machine. The others start at once and answer it. While it waits, a machine that asks it gets "starting", as during every start.

## Team posture

There is no new permission.

## Rollback cost

Revert the commit. Nothing is stored differently.

## Seen before

- **Searched:** earlier changes to the start of the leading machine and open changes that touch the same files.
- **Found:** the question to the others after a restart was built in November and December 2026, after a machine had taken the lead beside a living leader; the wait after a planned restart came later.
- **Differs:** the unplanned start was left out of that wait. This change gives it the same wait and nothing else.

## Constitutional review

One run on this record on 24 December 2026, completed, two possible findings.

- **Judgment Within Floors.** The 90 seconds are an upper limit, not the length of the wait: it ends with the first answer that settles the question. Machines that do not answer settle it after about 60 seconds, so 90 leaves room for that and no more. Slower cases are not refused; they go on exactly as today. The ten minutes belong to the program that watches the server and are not changed.
- **The Agent Is Always Reachable.** During this minute the machine could not answer a person before either: as a standby it handles no messages, and the message reader, a program of its own, keeps running and keeps what comes in. What the change removes is the second start, the longer of the two gaps.

## Second-pass review

**Reviewer:** Ladder Operations, which did not write the change (note 7b7ec9f6)

**Verdict:** Operations, code read 24 Dec, PASS. By reading; the reviewer ran no test and names the test figures as the author's.

**simplestRobustRoute:** the wait a planned restart already has, in the same function; no new program and no new rule about who may lead.

1. A wait for no use exists in one case only, and it is bounded: another machine that answers without a signature for longer. The start then loses 90 seconds and goes on as today. When somebody else leads, the wait ends within a quarter of a second after that answer.
2. Two machines that both led last cannot both become the leader by this: the claim is still made in one place, under the same rules.
3. The price: when both start, the server of such a machine opens up to 90 seconds later than today, in exchange for no second start.
4. The program that watches the server does not end a start that waits: its patience is 600 seconds.
5. The two older cases that were changed keep every assertion.

## Framework generality

The change is framework-agnostic: it is about the start of the server, not about a session of claude-code, codex-cli, gemini-cli or another one.
