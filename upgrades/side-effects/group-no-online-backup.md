# Side-Effects Review — An agent without any online backup says so once a week

**Version / slug:** `group-no-online-backup`
**Change class:** correction — corrects: observed: on 2026-12-24 a look at the agents on our machines found several without any known online copy, and none of them had told its owner — surface: the message in the owner main conversation

- **Harm removed.** An agent whose memory exists only on the own computers of its owner does not say so. The setting can say that the backup is on while there is no online place at all. On 24 December 2026 a look at our own agents found two without any known online copy and one whose last known copy was five weeks old; nobody had been told. The warning built the same day speaks only when a backup that once worked has stopped.
- **Smallest change.** The hourly look that already exists asks one more question: is there any online place for this agent at all? If not, one message after three days and then one a week, until there is a place or the owner says no.
- **Left out on purpose.** Setting up a backup by itself (that needs the owner and an account), proof that a copy can be restored, a repeat of the message about a stopped backup, an agent on several computers (the copy or the no can lie on another one, and this one cannot see that; such an agent without any copy stays silent, and our own agents on two machines are such a case; covering it is a change of its own), and a page of its own.

## Over-block and under-block

An owner who keeps copies in another way, for example with a backup program of the computer, is told as well, because the agent cannot see that. The answer "no backup" ends it. An online place that is connected counts, even if nothing was ever sent there; the older warning covers unsent work when the backup is switched on. An agent on several computers without any copy hears nothing yet. An agent that runs from a source checkout is not asked.

## Failure modes

If the settings cannot be read or git does not answer, nothing is said. The note is written before the message, so a full disk cannot turn it into a message every hour. A message that did not get through is tried again an hour later; if it did arrive and only the answer was lost, the owner gets it twice. A note that cannot be read counts as no note, and the three days start again. An error in this part is logged and does not stop the older warning.

## Class-Closure Declaration

`unbounded-self-action`: closure guard, one message a week at most, none after a no, held by tests in tests/unit/no-online-backup-reminder.test.ts.

## Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

## Multi-machine posture

An agent on more than one active computer is not told: a copy, or the no of its owner, can lie on the other one. A machine that does not speak for the agent says nothing. When all but one have left, the three days begin.

## Team posture

There is no new permission.

## Rollback cost

Revert the commit. Nothing is stored differently.

## Seen before

- **Searched:** everything about backups on main and in open changes, and the page about backups for every agent.
- **Found:** the warning about a stopped backup (S745), the status that says when no copy goes out (S768, #5127), and the recipe that sets up a private copy on GitHub.
- **Differs:** the first is silent when there never was a copy, the second answers only when somebody asks, and the third has to be started by a person who knows of it. This change is the missing word in between.

## Constitutional review

Two runs on this record on 24 December 2026, both completed: three possible findings each, five different ones, all answered here.

- **Judgment Within Floors** (both runs; three days, one week). The reminder refuses nothing: the owner can ask or say yes at any time. Three days leave a new owner in peace, one week was the wish on the page about backups. Faster warnings about a copy that has stopped belong to the older watch and stay as they are.
- **Verify the State, Not Its Symbol** (both runs). The message claims one thing, that no online place exists, and that is read directly. If the settings or git cannot be read, the agent claims nothing and looks again an hour later. A place that is connected but gets nothing is the older warning's case, and the record names what that one leaves open.
- **An Instar Agent Is Always a Multi-Machine Entity** (first run). Changed after it: an agent on more than one active computer is not told, because this computer cannot see a copy or a no on another one. The record names that this case hears nothing yet.
- **No Unbounded Loops** (second run). There is no loop of its own. The hourly look makes one attempt to send, the same as the older warning; when it gets through, the next is a week away. The no of the owner ends it.

## Second-pass review

**Reviewer:** Ladder Operations, which did not write the change (notes 67676906 and 349e6579)

**Verdict:** Operations, code read twice on 24 Dec, CODE PASS. By reading; the reviewer ran no test and names the test figures as the author's.

**simplestRobustRoute:** one more question on an hourly look that already exists; no new program, no setting of its own, nothing set up by itself.

1. First reading: an agent on two computers could have said "I have no online backup" although the other computer keeps the copy, or asked again after a no given there. Changed: with more than one active computer nothing is said, held by a test.
2. First reading: the no of the owner was saved with a switch that also turns off the local history. Changed: only the online copy is switched off.
3. A note that cannot be read counts as no note; the three days start again.
4. The note is written before the message and taken back when the message fails. That is the right way round; its price, a possible double message, is named.
5. The price of the first point: an agent on two computers without any copy stays silent, and our own agents that run on two machines are such a case. That is a change of its own.

## Framework generality

The change is framework-agnostic: it runs in the server, not in a session of claude-code, codex-cli, gemini-cli or another one.
