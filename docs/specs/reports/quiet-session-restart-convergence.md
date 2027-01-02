# Convergence Report — A session that goes quiet with a message waiting is restarted once

**Spec:** [docs/specs/quiet-session-restart.md](docs/specs/quiet-session-restart.md)
**Slug:** `quiet-session-restart`
**Iterations:** 1 (one round, as the working rule asks)
**Design findings left open:** 0

related-work-review-sha256: 6379f8c6eb0918b0dd3143aa92f10fec273b5d07ab16cce7170f367af7fe171b

---

## Cross-model review: codex-cli:gpt-6.3-astra

The outside reading ran through the agent's own login and answered. Claude Opus 5.6 gave the separate second read. Gemini was not signed in and Grok is not enabled. The two answers were not stored in the central record, because the draft lay in the agent's state folder at that time; the answers themselves are in the catalog below. The outside reader saw the first text of the round, before the corrections.

## ELI10 Overview

Sometimes an agent takes a message and then simply stops. It noticed that after ten minutes, but did nothing. Now it looks whether anything still moves, asks a model to read the screen, and if both say "stopped", starts the session again. The conversation goes on, and the waiting message is answered late instead of never.

The danger is the opposite mistake: ending a session that is working. That is why every doubt means "leave it alone". The price is that some stopped sessions are not helped: one that had already said "I'm looking into it", one whose screen is frozen in the middle of work, and an agent that has no model left to ask.

## Original vs Converged

- **A thank-you no longer starts anything.** At first any message without an answer counted, also "thanks, that's all". The model is now told that only a message that calls for an answer counts.
- **The model gets each measurement by itself.** At first one number, the minutes without a change on the screen, was said for the record and the programs as well. That could hide a sign of life six minutes old.
- **It must be surer.** 0.8 instead of 0.7, the mark the older design sets for acting.
- **An outage no longer uses up the chances.** A call without an answer does not count, and a refused restart is not the one restart. Before, both turned "late" into "never".
- **One more look right before the end.** The session's own record is read again, so new work wins also where the refresh's own check for running work is switched off.
- **The texts say who is not helped.** An agent whose only account is the stuck one, and the reason why acting after unknown work is right here.

## Experience fit

The goal: a person writes to the agent and gets an answer. The ordinary journey: they write, nothing comes for ten minutes, the session is started again, the answer comes. They see no new notice and are asked nothing. Contrasting cases: a thank-you (nothing happens), a long job that shows work (nothing happens), a person's own stop (nothing happens). Evidence: six invented conversations on a test agent, on Telegram, with a stand-in for the session program. Limits: no Slack conversation was tried live, and no real quiet session has been repaired yet. No approval is involved.

## Iteration Summary

| Iteration | Reviewers who flagged design issues | Design findings | Precision findings | Spec sections changed |
|-----------|-------------------------------------|-----------------|--------------------|-----------------------|
| 1 | adversarial, decision-completeness, lessons-aware, integration, codex, Claude second read | 19, of which 12 different ones | 16 | design, reading, brakes, decision points, machines, decisions, tests |

Standards-Conformance Gate: ran (12 flags) on the first text; ran (18 flags) and ran (4 flags) on two texts during the corrections; ran (5 flags) on the text as it stands. All four runs completed. The inside readers were two Claude Opus 5.6 helpers with three lenses each (security, adversarial, scalability; integration, decision-completeness, lessons-aware).

## Full Findings Catalog

| Finding | Raised by | Answer |
|---|---|---|
| "The refresh refuses a busy session" is true only where that check is switched on | adversarial, integration | Record read again in `beforeKill`; the text says it |
| A message that needs no answer starts a restart | adversarial | Class text changed; tried on the model |
| One measured number for three facts | adversarial, lessons-aware | Three measurements |
| 0.7 is the mark for telling, not for acting | lessons-aware | 0.8 |
| A refusal uses up the one restart | decision-completeness, Claude | Note taken back after a refusal |
| Calls without an answer use up the three questions | decision-completeness | Only answers count; the wait stays |
| An agent with one stuck account is not helped, and no text says so | lessons-aware | Said in both texts |
| Work could be repeated after a restart | Claude | The same conversation goes on with its whole record; said in the spec |
| Once for a message, but once more after a move | codex | Kept: another session on another computer, its silence is a new fact |
| Two checks at the same time could both restart | codex | Passes of the monitor never overlap; now said |
| The model cannot tell a slow first answer from a stop | codex | Kept as a known limit; the model reads the screen, and the record is read again before the end |
| Calls without an answer could hold up the look at other conversations in an outage | lessons-aware | One question in one pass |
| A cut reading counts as no | lessons-aware (keep or cut) | Cut: 40 lines are a cut already, and the model is told so |
| Two rules of the older design are left without a word | lessons-aware | Said, with the reason |
| Slack has no trial of its own | codex, lessons-aware | Left behind, see below |
| No brake between the steps of the rollout | Claude | The next release carries it; the criterion now needs at least one answered restart. A revert takes it out |

### Answers to the Standards-Conformance Gate

- **Fixed times (ten and five minutes, one day), Judgment Within Floors:** they open or close the question and decide nothing about the session. A shorter wait would put more working sessions before the model. The day is the age at which the older repair stops.
- **Menu, running program, sign of work:** kept. A restart in one of these cases ends work or a question that a person may be about to answer. Such a session is left as it is today, no worse.
- **0.8, one restart, three answers:** kept. The harm on the other side is ended work, which nothing brings back. A new message of the person opens everything anew.
- **40 lines of screen:** the model is told that it sees only the last lines. Work further up shows itself in the record.
- **A receipt counts as an answer:** a known limit, said in both texts, counted every week.
- **Slow first words or a helper at work:** a known limit, said under what the check reads.
- **The last look omits screen and programs:** the session writes a new step to its record within seconds, and the record is what the last look reads.
- **Timers inside the session are lost:** true for every restart today; they cannot be read from outside. The conversation says what was planned.
- **A crash between the note and the restart:** then the message has lost its one restart. The other order would repeat restarts, which is worse.
- **Another computer may restart once more:** kept, see the catalog.
- **Calls without an answer at a fixed distance:** at most one in ten minutes for a conversation, and none after a day.
- **Slow answers hold up the pass:** changed. One conversation is put to the model in one pass.
- **Maturation path:** this is a repair with one act, the ordinary refresh, on a conversation that is already silent. It runs on the test agent first, then on the developing agent, where each restart is read by hand.
- **Slack untried live:** said in the spec, the overview of the change and here.
- **No last day for the look:** changed, 30 days after the landing.
- **Success not measurable:** the counts are restarts, answers after them and refusals, each with its time.

## Proportion

Tier 2, about 180 lines of source, one round. The size of the review comes from what the change can do, end a live session, not from its length.

## Simplest robust route

Simplest route: when the monitor says "unresponsive", check the owner, the person's stop and a missing answer; check that screen, record and programs stand still; ask the model once; note it; call the ordinary refresh. The design is that route plus a few checks asked again. A version without the model would be simpler, but it would end sessions that wait silently for a helper.

The verdicts are the reviewer's (lessons-aware), not the author's. None of the harms is taken as seen unless the word stands there.

| Restriction | Harm prevented | Ordinary work it can stop | Without it | Verdict |
|---|---|---|---|---|
| Own computer, bound, not starting | False action on moved chats; seen | None | Two sessions | Keep |
| Not stopped, not answered | Overriding the person; possible | A receipt, then silence | Unwanted restarts | Keep |
| Not protected | Ending a protected session; possible | Its repair | The owner's choice broken | Keep |
| Ten minutes | Hasty restart; possible | An earlier repair | More calls to the model | Keep |
| Screen and record still, five minutes | Lost work; possible | Repair of a frozen "working" screen | Workers ended | Keep |
| No program running | Lost work; possible | Repair beside a forgotten program | Jobs ended | Keep |
| No open menu | Lost question; possible | None | The question vanishes | Keep |
| The model must say yes | Ending a silent helper; possible | All repair where nobody can be asked | Facts alone decide | Keep |
| 0.8 | Weak guess; possible | Right answers below it | More wrong restarts | Keep |
| Uncut reading | Misread screen; possible | Repair on a dense screen | The model is still told of the cut | Cut, done |
| Not for a thank-you | Needless restart; possible | None | An odd late reply | Keep |
| Facts and same screen again after the yes | Work begun meanwhile; possible | None | A race | Keep |
| Last check before the end | The same, later; possible | None | A race | Keep |
| One restart, noted first | A series of restarts; possible | A useful second try | A loop across server restarts | Keep |
| Three answers, ten minutes apart | Endless calls and refusals; possible | A late clear case | Tries without end | Keep |
| One day | Reviving stale requests; possible | Repair after a long outage | No end to unanswered calls | Keep |
| Slack: the message must be found | A restart with nothing to answer; possible | Repair while the history is unreadable | An empty restart | Keep |
| The refresh's own busy check and limit | Lost work, flapping; possible | None | Existing brakes gone | Keep |

## Left behind

- A live trial of a Slack restart. The text that is handed over has a case of its own; the restart itself is the one every Slack refresh uses.
- The count of answers is in memory and starts again with the server.
- Messages over 2,000 characters are cut in the Slack text, as after a repaired sign-in.
- The search for related work in merged changes covers the parts that watch, restart and judge sessions, not every part that hands over messages.
- In the text for the model one general line says that the screen is complete since the message arrived; a line beside it says that only the last lines are shown. The model answered rightly with both.

## Convergence verdict

One round. Every design finding is resolved in the text and in the code, or kept with its reason. Nothing is left open that the work itself would damage.
