# Side-Effects Review — Group: a model provider that stops answering no longer holds up every check, a learned skill changes only after it was read, and a sign-in for somebody elsewhere asks for no window

**Version / slug:** `group-silent-provider-read-skills-and-sign-in`

**Change class:** correction — corrects: observed: since 7 December 2026, 5,979 checks waited their full time limit for a model provider that gave no answer, 68 hours in all, one after the other; read in the source on 26 December 2026, a learned skill could be created, corrected, put back or retired without any other session reading the text, and a correction still waiting for the owner was written over the version in use; in December 2026 a sign-in that was started for a person elsewhere opened the browser of the machine it ran on, and that browser stayed open for hours with nobody in front of it — surface: every background check of an agent that asks a model and every change of a learned skill and the start of an account sign-in on another machine

1. **Harm, one per member:** (1) When a model provider stopped answering, every check that asks it waited its full time limit, about 30 seconds, again and again. Counted between 7 and 26 December 2026: 5,979 such calls, 68 hours of waiting. (2) With learning switched to live, a learned skill could be created, corrected, put back or retired without another session ever reading the text, and a correction that still waited for the owner was written over the version in use. Read in the source on 26 December 2026. (3) A person can start the sign-in of an account on another machine and gets the link where they are. That other machine opened its own browser too, with nobody in front of it. The window stayed open for hours and took computing time from other work. Seen in December 2026.
2. **Smallest change:** (1) The breaker that is already there no longer takes a time limit for an answer. After two of them with no good answer between, and no answer for a minute, calls go on at once with what they have; after a minute one trial call decides. (2) One gate in front of the two places through which every change of a learned skill passes. It asks whether another session has read exactly this text against exactly the text it replaces. Until then the change is kept beside the skill. (3) One condition at the place where every sign-in starts. The mark that says "this one is for somebody elsewhere" was there already.
3. **Left out:** (1) Usage limits, their waiting times and their record; the time limits of the single checks; the order of the engines. No new switch and no new store. (2) Learning stays switched off or observing where it is so today. The owner's own taps count at once. The checks, the second model, the limits and the lock are unchanged, and nothing is deleted. (3) The start that offers a second engine, which has no such mark and still opens a browser. Browser windows that are open already are not closed.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A silent provider is left alone for a minute and then tried once | group-silent-provider-read-skills-and-sign-in.md | upgrades/side-effects/silent-provider-read-skills-and-sign-in.eli16.md |
| One gate asks whether exactly this change was read; until then the skill stays as it is | group-silent-provider-read-skills-and-sign-in.md | upgrades/side-effects/silent-provider-read-skills-and-sign-in.eli16.md |
| A start for a person elsewhere gives the link and asks for no browser window | group-silent-provider-read-skills-and-sign-in.md | upgrades/side-effects/silent-provider-read-skills-and-sign-in.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was counted or seen on running machines or read in the source, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A call can be turned away in the minute of the pause although it would have been answered in the end; it goes to the next engine or does what the check does without a model. The check of a stop is never turned away by this. A good correction of a learned skill comes into force later, at most one round of the reading job. If that job is switched off, every change of a learned skill waits until it is on again; the list shows them. A sign-in started from the dashboard or the phone asks for no window either when the person sits at that machine; they use the link they see.
2. **Under-block:** The first two calls of a stretch still wait their full time, and a provider that answers one call a minute keeps the breaker closed. The second engine of the stop check will often come too late; the line before such a message stays the real net. Sessions of an agent share one key, so a session that sends the id and the name of a reading session on purpose passes the check. The specification says so. Until its reading a harmful text of a learned skill stays in use; the owner can lock or retire it at once. A sign-in without the mark still opens a browser. Whether the sign-in program follows the wish for no browser was not observed.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A usage limit takes over from a pause and keeps its own time and record. The owner's confirmation of a new skill comes after the reading, not instead of it. A repair that waits for its reading is not counted as a failed one. Renewals of a sign-in and the assisted sign-in asked for no browser before and still do.
6. **External surfaces:** the server log gets one line when the pause of a silent provider begins; the list of learned skills carries the waiting changes with both texts, and one new address takes the answer of the reading session; the sign-in program is asked for no browser when a sign-in is for somebody elsewhere.
7. **Multi-machine posture:** each machine keeps its own breaker in memory, and a pause is not reported as a usage limit, so a machine goes on taking new conversations. A reading of a learned skill is taken only by the machine that holds the writing role; the rows travel with the version rows the machines share already. The sign-in is about exactly this case, a start on one machine for a person at another; nothing is sent differently.
8. **Rollback cost:** revert the commit, or one member's files. No migration. The breaker keeps its state in memory only. The added rows of a learned skill stay in the version files and are ignored by the earlier code; waiting changes are then not made.

## Framework generality

The breaker is one per provider and the same for every engine; only the check for a stop names two engines, as it named one before. The reading of a learned skill is in the server and in one job text, the same for claude-code, codex-cli and gemini-cli. The sign-in uses the way that exists, a variable for the sign-in program; whether a program obeys it is up to that program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The silent provider: without the change exactly the 31 planned cases of 70 fail. With it, joined with the main branch of 26 December, 1,571 unit, 195 integration and 107 end-to-end cases pass; one more is switched off in main itself.
- The reading of a learned skill: without the change exactly the sixteen planned cases of 53 fail. With it, joined with the main branch of 26 December, 1,739 unit, 155 integration and 41 end-to-end cases pass, none skipped.
- The sign-in for somebody elsewhere: without the change exactly the three planned cases of 80 fail. With it, joined with the main branch of 26 December, 205 unit, 160 integration and 20 end-to-end cases pass, none skipped. No real sign-in was started for this change.

## 6b. Operator-surface quality

No new text for a person and no new button.

## 6c. Delight the user

The agent stays quick when a provider is silent, a skill it learned is read before it changes, and no forgotten browser window stays open on another machine for a sign-in, as far as the sign-in program follows the wish.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. After a pause one of the calls that come anyway is the trial, and a stop check asks at most two engines, once each. At most one change of each kind waits for a learned skill.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the silent provider, 113 standards, five possible points, all answered in the record, one run for the reading of a learned skill, 113 standards, seven possible points, all answered in the record, one run for the sign-in, 113 standards, three possible points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A model provider that stops answering no longer holds up every check

- **Harm:** when a model provider stopped answering, every check that asks it waited its full time limit, about 30 seconds, again and again. Counted between 7 and 26 December 2026: 5,979 such calls, 68 hours of waiting. The breaker that should help counted a time limit as an answer and let the next call run into the same wait.
- **Smallest change:** the breaker that is already there no longer takes a time limit for an answer. Two of them with no good answer between, and no answer for a minute: then calls go on at once with what they have; after a minute one trial call decides.
- **Left out on purpose:** usage limits, their waiting times and their record; the time limits of the single checks; the order of the engines. No new switch and no new store.

### Summary of the change

The breaker for model calls opens for a provider that is silent, not only for a usage limit. The stop check passes it and gets a second engine. Tier 1, the lightest of the review levels: no route, no stored field, no new authority; undone by a revert.

### Decision-point inventory

Two: is the provider silent? Decided by two time limits in a row and a minute without any answer. Is this message a stop? Decided as before, by Jev, then Codex, now also Claude; a "no" still cannot replace a missing answer of Jev.

### 1. Over-block

A call can be turned away in the minute of the pause although it would have been answered in the end: 731 in the replay, 0.4 percent of the calls. Such a call goes to the next engine or does what the check does without a model. The check of a person's stop is never turned away by this.

### 2. Under-block

The first two calls of a stretch still wait their full time. A failure that is no time limit, such as an unreadable answer, neither counts as an answer nor breaks the row. A provider that answers one call a minute keeps the breaker closed. A usage limit still refuses the stop check, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the breaker, because every model call passes it, so no single check needs its own rule.

### Framework generality

The breaker is one per provider and the same for claude-code, codex-cli, gemini-cli and every other framework. Only the stop check names two engines, as it named one before.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A usage limit takes over from a pause and keeps its own time and record. The trial after a usage limit ends it unless it meets the limit again, as before; a time limit there is then the first of a possible silence. Calls that were running when the pause began change nothing when they fail, and end it when they are answered. The question whether this machine takes new conversations reads usage limits only.

### 6. External surfaces

No page and no new sentence for a person. The server log gets one line when the pause begins.

### 7. Multi-machine posture

Each machine keeps its own breaker in memory. Nothing is stored or sent between machines. The pause is not reported as a usage limit, so a machine goes on taking new conversations.

### 8. Rollback cost

Revert the change. Nothing is stored; the state lives in memory.

### Conclusion

A time limit is no answer. Counted that way, the breaker that was there does its work for a silent provider too. Replayed over the real calls between 7 and 26 December 2026: 2,026 of 5,979 hopeless waits spared, 27 hours, and 731 later answers turned away, 0.4 percent of the calls.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added. The breaker makes no call by itself; after a pause one of the calls that come anyway is the trial. Each stop check asks at most two engines, once each.

### Evidence pointers

tests/unit/llm-circuit-breaker-not-answering.test.ts, tests/unit/emergency-stop-judge-routing.test.ts, tests/e2e/telegram-maybe-stop.test.ts. Replayed over the real calls between 7 and 26 December 2026: 2,026 of 5,979 hopeless waits spared, 27 hours, and 731 later answers turned away, 0.4 percent of the calls.

### Seen before

- **Searched:** the breaker and its history, everything that reads it, the part that picks the next engine, the check of a person's stop, and open pull requests.
- **Found:** the breaker opens only for a usage limit. Every other failure closed it, a time limit too, so a provider that hangs looked healthy.
- **Tried on the record before writing:** the rule was replayed over the real calls between 7 and 26 December 2026. It would have spared 2,026 hopeless waits, 27 hours, and turned away 731 calls that were answered in the end, 0.4 percent of the calls. A rule that waits ten minutes for silence spared far less.
- **Found beside it:** a second provider failed in the same minutes. Of the calls to it that were really tried, 51 percent failed in these stretches and 1.8 percent outside. The cause was a slow connection to the outside. The change does not repair that; it shortens the waiting.
- **Found beside it:** with a refused call the next engine is asked at once. Before, the time for the whole way was used up by the first engine, and no second one was asked.
- **Reused:** the breaker, its trial call and the way a refused call already takes. No second breaker.
- **Honest limits:** the first two calls of a stretch still wait. The second engine of the stop check has 4.3 seconds and usually needs 5 to 6, so it will often come too late. It will be asked nearly every time: Codex needed more than two seconds for each of the few answers on record. Where no Codex account is usable, no second engine is asked, as before. The line that is put before such a message, "This may be a stop. Read it first", stays the real net.

### Constitution check

One completed run, 113 standards, five possible points, all answered.

- **Are the limits of the pause just numbers?** They were tried on the record of real calls before a line was written. A rule that waits ten minutes for silence spared far less; this one spares 2,026 hopeless waits and turns away 0.4 percent of the calls. The 731 were not lost: such a call goes to the next engine, or the check does what it does without a model. One good answer inside the minute keeps everything open
- **Why does the second engine of the stop check get only 4.3 seconds?** Because of a deadline outside this change: the process that receives messages gives up the whole request after ten seconds, and the check has eight of them. A longer wait would hold back a person's message. The record says openly that the second engine will often come too late
- **Why are two engines named?** The breaker names none and is the same for all. The stop check named one exact model before; this change adds a second engine through the existing router and leaves the rest
- **What if there is only one provider?** The breaker works with one. The second engine of the stop check needs a usable Codex account to start from, as the whole backup did before. That limit is older than this change and is named in the record; the message then still goes out with its warning line
- **Is a warning line a silent fallback?** No. When no engine answers, the failure is reported to the internal record of degraded functions, as before, and the session reads the line before the message. Nothing is treated as a "no"

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code on 26 December 2026.

**Verdict:** PASS on the code, after one round of repairs

1. The reader ran the new breaker beside the old one and found a real case: a usage limit that is over, followed by a provider that hangs, stayed a usage limit and refused every stop check. Repaired; the same case was run again and passes.
2. The reader found that a stop check could end the trial of another call. Repaired at three places, with cases.
3. The same fault was then found by the author in two more places, a trial that is cut short and the breaker of a single login, and was closed there too.
4. A "no" of either engine still cannot replace a missing first answer. Read and confirmed.

Tier 1. Runtime file: src/core/LlmCircuitBreaker.ts, src/core/CircuitBreakingIntelligenceProvider.ts, src/core/emergencyStopJudge.ts, src/core/MessageSentinel.ts, src/core/types.ts. Test file: tests/unit/llm-circuit-breaker-not-answering.test.ts, tests/unit/emergency-stop-judge-routing.test.ts, tests/e2e/telegram-maybe-stop.test.ts.

- **Harm removed.** When a model provider stopped answering, every check that asks it waited its full time limit, about 30 seconds, again and again. Counted between 7 and 26 December 2026: 5,979 such calls, 68 hours of waiting. The breaker that should help counted a time limit as an answer and let the next call run into the same wait.
- **Smallest change.** The breaker that is already there no longer takes a time limit for an answer. Two of them with no good answer between, and no answer for a minute: then calls go on at once with what they have; after a minute one trial call decides.
- **Left out on purpose.** Usage limits, their waiting times and their record; the time limits of the single checks; the order of the engines. No new switch and no new store.
- **Over-block and under-block.** Over-block: a call may be turned away although it would have been answered late; 731 in the replay, 0.4 percent of the calls. Under-block: the first two calls of a stretch still wait.
- **Failure.** If the trial call hangs too, the pause begins again for one minute. If no engine answers the stop check in its time, the message still goes to the session, with the line "This may be a stop. Read it first".
- **Does the server wait?** Less than before. Nobody waits longer than today: a call refused for silence does not wait for the pause to end, also not where it would wait for a usage limit.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps its own breaker in memory. Nothing is stored or sent between machines. The pause is not reported as a usage limit, so a machine goes on taking new conversations.
- **External surfaces.** No page and no new sentence for a person. The server log gets one line when the pause begins.
- **Rollback.** Revert the change. Nothing is stored; the state lives in memory.
- LIVE: on with the installation.

### Seen before

- **Searched:** the breaker and its history, everything that reads it, the part that picks the next engine, the check of a person's stop, and open pull requests.
- **Found:** the breaker opens only for a usage limit. Every other failure closed it, a time limit too, so a provider that hangs looked healthy.
- **Tried on the record before writing:** the rule was replayed over the real calls between 7 and 26 December 2026. It would have spared 2,026 hopeless waits, 27 hours, and turned away 731 calls that were answered in the end, 0.4 percent of the calls. A rule that waits ten minutes for silence spared far less.
- **Found beside it:** a second provider failed in the same minutes. Of the calls to it that were really tried, 51 percent failed in these stretches and 1.8 percent outside. The cause was a slow connection to the outside. The change does not repair that; it shortens the waiting.
- **Found beside it:** with a refused call the next engine is asked at once. Before, the time for the whole way was used up by the first engine, and no second one was asked.
- **Reused:** the breaker, its trial call and the way a refused call already takes. No second breaker.
- **Honest limits:** the first two calls of a stretch still wait. The second engine of the stop check has 4.3 seconds and usually needs 5 to 6, so it will often come too late. It will be asked nearly every time: Codex needed more than two seconds for each of the few answers on record. Where no Codex account is usable, no second engine is asked, as before. The line that is put before such a message, "This may be a stop. Read it first", stays the real net.

### Constitution check

One completed run, 113 standards, five possible points, all answered.

- **Are the limits of the pause just numbers?** They were tried on the record of real calls before a line was written. A rule that waits ten minutes for silence spared far less; this one spares 2,026 hopeless waits and turns away 0.4 percent of the calls. The 731 were not lost: such a call goes to the next engine, or the check does what it does without a model. One good answer inside the minute keeps everything open
- **Why does the second engine of the stop check get only 4.3 seconds?** Because of a deadline outside this change: the process that receives messages gives up the whole request after ten seconds, and the check has eight of them. A longer wait would hold back a person's message. The record says openly that the second engine will often come too late
- **Why are two engines named?** The breaker names none and is the same for all. The stop check named one exact model before; this change adds a second engine through the existing router and leaves the rest
- **What if there is only one provider?** The breaker works with one. The second engine of the stop check needs a usable Codex account to start from, as the whole backup did before. That limit is older than this change and is named in the record; the message then still goes out with its warning line
- **Is a warning line a silent fallback?** No. When no engine answers, the failure is reported to the internal record of degraded functions, as before, and the session reads the line before the message. Nothing is treated as a "no"

### Framework generality

The breaker is one per provider and the same for claude-code, codex-cli, gemini-cli and every other framework. Only the stop check names two engines, as it named one before.

## Member: A learned skill changes only after another session has read the change

- **Harm:** read in the source on 26 December 2026: with learning switched to live, a learned skill could be created, corrected, put back or retired without another session ever reading the text. A put-back and the hold after a failed put-back had no reader at all. A correction that still waited for the owner was written over the version in use, so the version in use was no longer in its own file.
- **Smallest change:** one gate in front of the two places through which every change of a learned skill passes. It asks whether another session has read exactly this text against exactly the text it replaces. Until then the change is kept beside the skill.
- **Left out on purpose:** learning stays switched off or observing where it is so today. The owner's own taps count at once. The checks, the second model, the limits and the lock are unchanged, and nothing is deleted.

### Summary of the change

One gate in the class that makes every change, two new kinds of row in the existing version store, one address for the answer and one paragraph in an existing job. Tier 1, the lightest of the review levels: it only adds a condition before a change, switches nothing on, and is undone by a revert.

### Decision-point inventory

Two. Was exactly this change read by another session: no row, an unreadable row or another text means no. May this session answer: only a running session that is a run of the reading job and does not belong to the conversation the change came from.

### 1. Over-block

A good correction comes into force later, at most one round of the job. For a harmful skill the reading starts at once; if the job cannot start, it waits for the next round, and until its reading the text stays in use. If the job evolution-proposal-evaluate is switched off, every change of a learned skill waits until it is on again; the list shows them.

### 2. Under-block

With one shared key, a session that sends the id and the name of a reading session on purpose passes the check. The specification says so.

### 3. Level-of-abstraction fit

Simplest sound route: the one class through which every change of a learned skill already passes, so no writer can leave the question out.

### Framework generality

The change is in the server and in one job text. It is the same for sessions of claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The owner's confirmation of a new skill comes after the reading, not instead of it. A repair that waits for its reading is not counted as a failed repair, so no notice is sent. While a correction waits, later corrections stay unworked and are taken up afterwards.

### 6. External surfaces

The list of learned skills carries the waiting changes with both texts. One new address takes the answer of the reading session. The job that reviews improvement proposals also reads these changes.

### 7. Multi-machine posture

Only the machine that holds the writing role takes a reading and makes the change. The rows travel with the version rows the machines share already. A machine that only watches answers that it is not the holder.

### 8. Rollback cost

Revert the change. The added rows stay in the version files and are ignored by the earlier code; waiting changes are then simply not made. The safeguard has no switch of its own.

### Conclusion

No learned skill changes any more on the word of the part that wrote the change. On 26 December 2026 the start question of the job ran against eight made-up answers of the server and was right each time: it starts for a waiting change and for a proposal, and not when nothing waits.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer is added. At most one change of each kind waits for a skill. A change whose old text is no longer in use is closed.

### Evidence pointers

tests/unit/skill-learning-reading.test.ts, tests/unit/skill-reading-job-gate.test.ts, tests/unit/skill-learning-attention.test.ts, tests/integration/skill-learning-review.test.ts, tests/e2e/skill-learning-live-alive.test.ts. On 26 December 2026 the start question of the job ran against eight made-up answers of the server and was right each time: it starts for a waiting change and for a proposal, and not when nothing waits.

### Seen before

- **Searched:** every caller that writes or moves a learned skill, the jobs that already review something regularly, the specification and open pull requests.
- **Found:** nine ways to change a skill, all through one class with two entrances. None of them waited for another session.
- **Reused:** the version store with its texts, the job that already reviews improvement proposals, and the existing way a running session is recognised. No new store, no new job.
- **Checked beside it:** after a crash the recovery only finishes a change that had already passed the gate.

### Constitution check

One completed run, 113 standards, seven possible points, all answered.

- **Can a session pretend to be the reader?** On purpose, yes: the sessions of an agent share one key. The record and the specification say so. The rule stops the mistake that was found, that nobody else reads a change; it does not claim to stop deceit
- **Does a waiting change wait for ever when the job is off?** Yes, and the record says it plainly. The skill then stays as it is, and the list shows what waits. The owner can still lock or retire a harmful skill at once. While the job is on, the wait is one round at most, and a put-back for harm starts it straight away
- **Why only one waiting change of a kind?** Because a second one would be written against a text that may be about to change. It is not lost: it stays unworked and is taken up afterwards
- **Why may a session of the same conversation not answer?** Because the change came out of that conversation. The order for this change asks for a reader from outside
- **Are waiting changes lost by an undo?** No learned text is lost: the skill stays as it was, and the rows stay in the version files. A cause that still exists brings the change up again
- **Who sees the list?** The same callers as before, with the same key. The list of learned skills was there and shows skill texts already; the new address only takes an answer from a run of the reading job

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole code on 26 December 2026; the simplification session read the path of a correction before that.

**Verdict:** PASS on the code

1. All nine ways to change a learned skill pass the one class with the gate; none was found beside it.
2. The simplification session found two real faults, both repaired and covered: an identical correction sent again after its reading came into force before the owner had agreed, and a correction whose proposal could not be saved was used up.
3. The run on the old code was read case by case: sixteen cases fail, each for the missing behaviour.
4. Two sentences were asked for and stand in the record: what happens when the reading job is switched off, and how long a harmful text can stay in use.

Tier 1. Runtime file: src/monitoring/SkillLearningSentinel.ts, src/monitoring/skillLearning/CommitProtocol.ts, Retirer.ts, Reverter.ts, Reviewer.ts, SkillLearningAttention.ts, VersionStore.ts, types.ts and wire.ts beside it, src/server/skillLearningRoutes.ts, src/commands/server.ts, src/scaffold/templates.ts, src/scaffold/templates/jobs/instar/evolution-proposal-evaluate.md. Test file: tests/unit/skill-learning-reading.test.ts, tests/unit/skill-reading-job-gate.test.ts, tests/unit/skill-learning-attention.test.ts, tests/integration/skill-learning-review.test.ts, tests/e2e/skill-learning-live-alive.test.ts.

- **Harm removed.** Read in the source on 26 December 2026: with learning switched to live, a learned skill could be created, corrected, put back or retired without another session ever reading the text. A put-back and the hold after a failed put-back had no reader at all. A correction that still waited for the owner was written over the version in use, so the version in use was no longer in its own file.
- **Smallest change.** One gate in front of the two places through which every change of a learned skill passes. It asks whether another session has read exactly this text against exactly the text it replaces. Until then the change is kept beside the skill.
- **Left out on purpose.** Learning stays switched off or observing where it is so today. The owner's own taps count at once. The checks, the second model, the limits and the lock are unchanged, and nothing is deleted.
- **Over-block and under-block.** Over-block: a good change waits up to one round of the job, six hours. Under-block: a session that names another session on purpose is not recognised.
- **Failure.** If the readings cannot be read, the change counts as not read and nothing is changed. If the job cannot start, the change waits for its next round. An unreadable list of sessions names no reader, so the answer is a refusal.
- **Does the server wait?** No waiting inside a request. A change is a row that is looked at on the normal pass of the learning loop.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that holds the writing role takes a reading and makes the change. The rows travel with the version rows the machines share already. A machine that only watches answers that it is not the holder.
- **External surfaces.** The list of learned skills carries the waiting changes with both texts. One new address takes the answer of the reading session. The job that reviews improvement proposals also reads these changes.
- **Rollback.** Revert the change. The added rows stay in the version files and are ignored by the earlier code; waiting changes are then simply not made. The safeguard has no switch of its own.
- LIVE: on with the installation. Whether learning acts or only observes is a separate choice and stays as it is.

### Seen before

- **Searched:** every caller that writes or moves a learned skill, the jobs that already review something regularly, the specification and open pull requests.
- **Found:** nine ways to change a skill, all through one class with two entrances. None of them waited for another session.
- **Reused:** the version store with its texts, the job that already reviews improvement proposals, and the existing way a running session is recognised. No new store, no new job.
- **Checked beside it:** after a crash the recovery only finishes a change that had already passed the gate.

### Constitution check

One completed run, 113 standards, seven possible points, all answered.

- **Can a session pretend to be the reader?** On purpose, yes: the sessions of an agent share one key. The record and the specification say so. The rule stops the mistake that was found, that nobody else reads a change; it does not claim to stop deceit
- **Does a waiting change wait for ever when the job is off?** Yes, and the record says it plainly. The skill then stays as it is, and the list shows what waits. The owner can still lock or retire a harmful skill at once. While the job is on, the wait is one round at most, and a put-back for harm starts it straight away
- **Why only one waiting change of a kind?** Because a second one would be written against a text that may be about to change. It is not lost: it stays unworked and is taken up afterwards
- **Why may a session of the same conversation not answer?** Because the change came out of that conversation. The order for this change asks for a reader from outside
- **Are waiting changes lost by an undo?** No learned text is lost: the skill stays as it was, and the rows stay in the version files. A cause that still exists brings the change up again
- **Who sees the list?** The same callers as before, with the same key. The list of learned skills was there and shows skill texts already; the new address only takes an answer from a run of the reading job

### Framework generality

The change is in the server and in one job text. It is the same for sessions of claude-code, codex-cli or gemini-cli.

## Member: A sign-in for somebody elsewhere no longer asks for a browser on the machine it runs on

- **Harm:** a person can start the sign-in of an account on another machine and gets the link where they are. That other machine opened its own browser too, with nobody in front of it. The window stayed open for hours and took computing time from other work. Seen in December 2026.
- **Smallest change:** one condition at the place where every sign-in starts. The mark that says "this one is for somebody elsewhere" was there already.
- **Left out on purpose:** the start that offers a second engine, which has no such mark and still opens a browser. Browser windows that are open already are not closed.

### Summary of the change

One condition in EnrollmentWizard.start: a start with the mark remote never asks for a browser. Tier 1.

### Decision-point inventory

None. No choice is made; a mark that exists is followed.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

A start without the mark still opens a browser, also when nobody is at the machine. The offer of a second engine is such a start.

### 3. Level-of-abstraction fit

Simplest sound route: the one place where all sign-ins start, so that both callers with the mark get it and a later one too.

### Framework generality

The rule is the same for claude-code, codex-cli and gemini-cli. How it reaches the program is the way that exists: the variable BROWSER for the sign-in program. codex-cli shows a link and a code at these starts. Whether a program obeys the variable is up to that program.

### 4. Signal and authority

None is added or taken. Approval, the check of the account and the rights stay as they are. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Renewals and the assisted sign-in asked for no browser before and still do.

### 6. External surfaces

No route and no answer changes. Only what the sign-in program on the machine is asked for.

### 7. Multi-machine posture

It is about exactly this case: the start on one machine for a person at another. Nothing is stored or sent differently.

### 8. Rollback cost

Revert the commit. Nothing stored changes.

### Conclusion

A sign-in for somebody elsewhere no longer asks for a window on the machine it runs on. Whether the sign-in program follows that was not observed. No sign-in was started for this change, and no record shows yet how the sign-in program acts on a Mac when it is asked for no browser. Nothing more is promised than that it is asked. The cases use made-up accounts and look at what the sign-in program is asked for.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer.

### Evidence pointers

tests/unit/enrollment-wizard.test.ts, tests/integration/account-follow-me-enroll-start-route.test.ts. No sign-in was started for this change, and no record shows yet how the sign-in program acts on a Mac when it is asked for no browser. Nothing more is promised than that it is asked. The cases use made-up accounts and look at what the sign-in program is asked for.

### Seen before

- **Searched:** every place that starts or renews a sign-in, what each one says about the browser, the tests of the sign-in, and open changes.
- **Found:** renewals and the assisted sign-in already asked for no browser. The two starts for a person elsewhere did not, although both carry the mark.
- **Differs:** nothing new is built. The start follows the rule the renewals have.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. One changed a sentence of this record, none changed the code.

- **Is the mark a proof that the person is elsewhere?** No, and the record no longer reads so. The mark says that the start came through the page or the phone. Such a start always hands back a link, so a window on the machine is not needed, wherever the person sits.
- **Could a person at the machine still get a window?** That would need a new question or a guess about where somebody sits. One click on the link they see does the same.
- **Was the open window reproduced on a real Mac?** No. It would need a live sign-in, which was not made for this change. The cases show what the sign-in program is asked for, and three fail without the change. The record promises only that it is asked.

### Second-pass review

**Reviewer:** No Security Stalls. It did not build the change and read the code and the cases.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Two places start a sign-in with the mark: the start for another machine, which the phone uses too, and the fresh link after a code has expired. Both hand the link back.
2. The start directly on the machine and the offer of a second engine are not touched. An existing "no" stays a no.
3. A start from the dashboard or the phone carries the mark also when it is for the machine the person sits at. No window opens there either. The reviewer asked for this sentence, and it stands under 1.
4. Accepted and named in this record: the program is asked for no browser; whether it obeys was not seen.

Tier 1. Runtime file: src/core/EnrollmentWizard.ts. Test file: tests/unit/enrollment-wizard.test.ts, tests/integration/account-follow-me-enroll-start-route.test.ts.

- **Harm removed.** A person can start the sign-in of an account on another machine and gets the link where they are. That other machine opened its own browser too, with nobody in front of it. The window stayed open for hours and took computing time from other work. Seen in December 2026.
- **Smallest change.** One condition at the place where every sign-in starts. The mark that says "this one is for somebody elsewhere" was there already.
- **Left out on purpose.** The start that offers a second engine, which has no such mark and still opens a browser. Browser windows that are open already are not closed.
- **Over-block and under-block.** A sign-in started from the dashboard or from a phone counts as one for elsewhere also when it is for the very machine the person sits at. There too no window opens any more; the person clicks the link in the answer.
- **Failure.** If the sign-in cannot start, the answer is the same as before.
- **Does the server wait?** Nothing waits.
- **Layer and authority.** None is added or taken. Approval, the check of the account and the rights stay as they are. See docs/signal-vs-authority.md.
- **Multi-machine posture.** It is about exactly this case: the start on one machine for a person at another. Nothing is stored or sent differently.
- **External surfaces.** No route and no answer changes. Only what the sign-in program on the machine is asked for.
- **Rollback.** Revert the commit. Nothing stored changes.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that starts or renews a sign-in, what each one says about the browser, the tests of the sign-in, and open changes.
- **Found:** renewals and the assisted sign-in already asked for no browser. The two starts for a person elsewhere did not, although both carry the mark.
- **Differs:** nothing new is built. The start follows the rule the renewals have.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. One changed a sentence of this record, none changed the code.

- **Is the mark a proof that the person is elsewhere?** No, and the record no longer reads so. The mark says that the start came through the page or the phone. Such a start always hands back a link, so a window on the machine is not needed, wherever the person sits.
- **Could a person at the machine still get a window?** That would need a new question or a guess about where somebody sits. One click on the link they see does the same.
- **Was the open window reproduced on a real Mac?** No. It would need a live sign-in, which was not made for this change. The cases show what the sign-in program is asked for, and three fail without the change. The record promises only that it is asked.

### Framework generality

The rule is the same for claude-code, codex-cli and gemini-cli. How it reaches the program is the way that exists: the variable BROWSER for the sign-in program. codex-cli shows a link and a code at these starts. Whether a program obeys the variable is up to that program.
