# Project Momentum, step 1 — the plain version

## What this is

Justin wants every Instar project to keep moving at the fastest pace our quota allows. In his words, a project should slow down or pause for only two reasons. One is that Token Pacing is holding it back because quota is short and other projects rank higher. The other is a strong reason outside the project, like waiting on someone else. Today nothing writes down why a project is waiting, how far it is from its goal, or how it ranks against the others. So a project can drift or sit idle, and nobody can tell whether that's justified.

This step adds three records to each project, plus a way of checking them.

1. **A priority register.** Projects get High, Normal or Low from the owner, through another change that's still in progress. This step shows those levels in one list. Once a day, the Chief of Staff sends the owner one summary card of suggested changes. Each suggestion is recorded with the owner's yes or no, so a refused one doesn't keep coming back.
2. **A milestone tree.** The end goal sits at the top, broken down into steps of about two hours near the bottom. Each step has an aggressive target and an honest forecast, says what it produces, and says how that will be checked. The tree is filled in as work gets closer.
3. **Wait records.** Whenever a project waits, it writes down what it's waiting for, the evidence, and when it'll look again. Every few minutes the server checks whether the thing each wait depends on has changed. Most checks need no model at all. When one does, a small, fast model does it. Justin asked for this to be the standard for all waiting.

An independent judge, built the same way as the one autonomous sessions use, decides whether a wait is real and whether a step is really done. If the judge can't be reached, the project makes the call itself and records it, and the judge reviews it later. A project can only mark its own step done when the step's own check passes.

A milestone can also depend on a measurement. For example, a gate should open faster without missing anyone. The server checks the speed and the number of missed entries again before the reviewer can mark the step complete. If the readings are too old or the target changed, the step stays open.

## What changes for people

There is no pilot. First, a throwaway test agent replays our past stalls and a set of tricky cases. Then the system goes onto every Echo project the same day, and we adjust it as we learn. Today a simple script wakes idle sessions every 15 minutes. That's the stopgap, and it keeps watching projects until the new checks prove they cover the same ground. If the new checks stop looking at a project, the script can still get an idle session woken: the server confirms from its own records that the look is overdue, or that the whole checking part has been silent for half an hour, and then sends that one wake itself. Right after the server starts it waits for the first round of looks, twelve minutes at most, so that a long pause doesn't wake every project at once. The script never sends a second one beside it. The Work page shows each project's next step, its target and forecast, and any wait in plain words. Every number in the design is a starting value. The part of the system responsible for it can change it in a specific case and must record why. The safety brakes can only be tightened, and the judge can't change the number that decides when its own work gets reviewed.

## Main trade-offs

It costs some quota to check waits often. Justin's view is that waiting too long between checks wastes far more. Most checks cost nothing, because the server reads things like a pull request or a test run directly. Only a message goes to a small, cheap model (GPT Luna), and that model sees only messages in the project's own conversation. A quota wait clears when the account it names has room again. Instar can't yet measure each project's own share of quota, so that comes in a later step. If the judge itself can't be reached, a project may judge its own waits for a short while, under strict limits. A step it marks done that way only counts for that project, and the judge checks every such call once it is back. If the judge disagrees too often, that kind of call goes back to the safe default until a review says otherwise. A project's own test commands are run by the server on the machine where the project works, never by the project itself, so a project can't claim its tests passed. Those commands can't delete things, can't touch the agent's secret files, and can't accidentally run the whole test suite. The judge can wake projects and mark steps done, so it is tested against what the old stopgap would have done before it runs on real projects. Other agents get it only after Echo's results pass the usual review.

## How it gets built

It's built in small pieces, each switched off until it's ready. The first piece only stores each project's milestones and waits, and lets the owner read them back. The second lets a project's own session write them. It has to prove who it is with a pass the server gave it when it started, and it can only write to its own project. Nothing yet acts on them. Later pieces add the wait checks, the judge, and the wake-ups for stalled projects. The full set gets tested on a throwaway test agent before it goes on any real project.

The wake-up piece works like this. At the end of every turn, the server looks at whether the project's runnable steps moved: did the pull request or test run each step points to change since the last turn? Or did the project's own number for that step get better? If nothing moved and nothing is officially waiting, it notes a stall. The Chief of Staff then sends the session one short nudge through its normal wake path, which already knows not to disturb paused or parked projects and not to nudge too often. If the server can't tell whether anything moved, it never calls that a stall. For now this covers Claude Code sessions; Codex sessions are added in the next piece.

The hand-over piece makes the old 15-minute idle checker step back for each project Momentum is looking after, as long as Momentum shows it is alive and up to date. If Momentum goes quiet, the old checker takes over again for those projects and tells the Chief of Staff. A project never gets the same nudge twice, even when both try at once. Codex sessions are covered the same way as Claude ones.

The daily priority review starts at 9 a.m. local time or later. A project can qualify when it reaches its goal or when two projects need the same limited subscription. A delay alone never triggers a suggestion. Each morning’s suggestions share one card. If a reason expires before the card opens, the card stays closed. A refusal still holds if someone files the same wait again. Only the owner can change a priority. Replies to earlier cards still count at any hour.


The rehearsal piece replays 51 situations from this spec before Momentum runs on any real project. Four of them are the real stalls from 27 and 28 Nov. Each situation's expected outcome is written down before it runs. The rehearsal runs the real Momentum code and the real Chief of Staff pacing. Only the AI model's answers and the outside reads are scripted.

It found real gaps, and they are fixed. A project could look busy but hide a stall. Someone else's push could count as the project's progress. A paused project could still be nudged by the backup checker. A ruling made without readable evidence could stand forever. Now each of the four real stalls is nudged at the minute it happened, never before. A paused project stays quiet, and a step whose evidence can't be read shows "couldn't check" instead of looking covered.

## Server wiring follow-up

Momentum still receives a turn-end event from the same source, and the same shared store holds its records. The server now connects both through its standard wiring so the checks that inventory listeners and stores can see them. Momentum is still off by default.

## Note added with S10 (29 November)

The turn-end continuation step (S10) changes three things. When a session finishes a turn and work is still waiting, Momentum checks right away. A productive run of turns can be nudged at each turn end, up to a daily cap. And every automated nudge goes through one slot on the machine running the session, so a session is never nudged twice for the same thing. The registry spec now points to S10 in the places where it changes how a stall is woken and checked back on.

## Note on document steps (29 December)

A step can say "this document is published". The server now looks for itself: the document must be complete, new enough and readable in the project's own conversation. A page that only reports a number does not finish a step that asks for the number itself; that step still needs the measurement. If the server can't tell which steps ask for a number, the step stays open.

## Note on long histories (2 January)

The project list can reuse a local summary of older reports, also after a restart, and reads the newest ones itself. Your full history stays on disk. While a long history is being gathered again, the page may show an earlier view for a while.
