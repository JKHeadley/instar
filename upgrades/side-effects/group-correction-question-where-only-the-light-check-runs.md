- **Harm:** A message whose only point is to take back an earlier one is tiring and costs trust. The rule against it arrived in the stronger check, which runs on development agents only. Every other agent has the light check. When the light model judged corrections itself, it also held real warnings, so the rule was left out there, and those agents went on sending corrections. The same gap opens for a moment where the stronger check runs but gives no answer in time, because the light model then checks in its place.
- **Smallest change:** Where the stronger check is off, the rule is asked alone, as one short question to the stronger model, beside the ordinary check and not after it. Where the stronger check runs, the question is asked only when its model gave no answer in time, beside the light model that then checks. The wording of the rule, the condition when it is asked, and the hint to the agent are the ones that exist already. New are one setting to turn it off, one use of the existing quota brake, and the permission for a single subscription call to name its engine.
- **Left out on purpose:** The ordinary check and its rules are unchanged, and its verdict comes first. Where the stronger check answers, nothing more is asked. Jobs, resends, notices of the server and a second try with a named harm are not asked, by the condition that exists. Where only Gemini answers, nothing is asked, because that was not measured. A paid key is never used.
- Tone-check trial: the built question, 115 invented and real cases, each asked twice on both engines. Before, the light check had no rule about corrections, so nothing could come back for it. With it Claude hands back 51 of 52 in both runs and the last in one of two, Codex all 52; of 63 messages that must go out Claude hands back none and Codex 3, two of them in both runs; a reply that came back goes out on the second try with its reason. The question for the ordinary check is unchanged.

# Side-Effects Review — Group: a reply that only corrects an earlier one also comes back where only the light check runs

**Version / slug:** `group-correction-question-where-only-the-light-check-runs`

**Change class:** capability — ladder: entry: toneGate.correctionCheck

## Summary of the change

MessagingToneGate.review starts askCorrectionsAlone beside reviewOrdinary when askCorrections is true, strongCheck is off, the setting is not false, a Claude or Codex subscription can answer and the quota brake allows it. The ordinary verdict is awaited first; only if it passes can the answer hand back, and only with pass false and rule B29_CORRECTS_EARLIER. The call is balanced, single-subscription and pinned to one engine, the agent's own first; IntelligenceRouter allows both together and never swaps the engine. Where strongCheck is on, the same question starts only from the place in reviewOrdinary where the light model takes over from a stronger one that gave no answer; it then has six seconds and does not ask the quota brake, as the stronger check would not have. The decision is recorded at the same decision point with promptId tone-gate-b29-alone-v1, or tone-gate-b29-stand-in-v1 where it stands in, so such a reply writes two rows there.

## Composition

The single member is upgrades/side-effects/correction-question-where-only-the-light-check-runs.md, with its plain record upgrades/side-effects/correction-question-where-only-the-light-check-runs.eli16.md and its release fragment upgrades/next/correction-question-where-only-the-light-check-runs.md.

## Decision-point inventory

Can a real warning be lost? No: it can come back once, and the writer sends it with its reason. Can a reply go to a paid key or another engine? No: a call that names its engine answers on that engine's subscription or fails. Does somebody who counts messages in the decision record count double? They must count one of the two marks; the question has its own. Can the brake for low-priority work be passed? Only where the question replaces the stronger check, which that brake never held either.

## 1. Over-block

An ordinary message comes back in about 1 of 119 cases, a warning in 1 of 20 once in two runs, and on Codex 3 of 63 messages that must go out. The agent then sends it unchanged with a reason.

## 2. Under-block

Corrections written by jobs or notices of the server, and those of agents without a Claude or Codex subscription, still go out. So does every correction while the quota brake is on, except where the stronger check runs and gave no answer.

## 3. Level-of-abstraction fit

Simplest sound route: In the one check that every message to a person passes, so that no channel needs a rule of its own.

## Framework generality

The question was measured with Claude and with Codex, each on its subscription. The engine the agent itself runs on is asked first, the other one only if the first has no subscription: one attempt, never both. An agent with only Gemini behaves as before. A limit: Codex reports by itself that it is signed out, Claude does not. An agent that runs on Claude, is signed out there and signed in on Codex asks Claude in vain, and its replies go out unchecked by this question. An agent on Codex whose stronger check gave no answer asks Codex again for the short question.

## 4. Signal and authority

The question can only hand a reply back to the agent that wrote it, and that agent decides. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

One judgment by a model is added: does this reply only correct an earlier one, or call a result finished whose check still runs? It needs meaning; a list of words cannot tell a tiring correction from a warning. The simpler ways were tried first: the light model judged it itself and held real warnings, and the stronger check for every reply costs more than this one question. The model never decides alone: it hands back once, with the reason, and the writer decides.

## 5. Interactions

The stronger check asks the same rule itself; where it is on and answers, this question is not asked. Both use one rule text and one hint.

## 6. External surfaces

No page changes. The agent sees the existing hint B29_CORRECTS_EARLIER. A correction that prevents harm is still said at once: it is a passing case of the rule, and if it comes back all the same, a second try with the harm as its reason goes out unasked. New setting: toneGate.correctionCheck.enabled; an unset value means on.

## 7. Multi-machine posture

Every machine asks for the replies that it sends itself. The setting is read like every other setting of this check: from the configuration of the machine that sends, so on several machines it is turned off on each of them. An unset value means on everywhere, so machines differ only if an owner wants it. Nothing else is shared between machines.

## 8. Rollback cost

Setting toneGate.correctionCheck.enabled to false turns it off at once, without a restart. Reverting the change removes the question; rows in the decision record stay readable.

## Conclusion

Agents with a Claude or Codex subscription send fewer needless corrections. A reply that comes back wrongly costs its writer one more try with a reason. Measured on Claude before the change with the same question, 450 answers: all 72 corrections were caught, 1 of 119 ordinary messages came back. Of 20 fresh warnings one came back once, in one of two runs; its writer then sends it with the reason. The middle answer took 2.0 seconds, the slowest 5.8. Measured again with the built question on Claude, 230 answers: none of 63 messages that must go out was held, 51 of 52 corrections were caught in both runs and the last one in one of two; middle 1.8 seconds, slowest 7.8. On Codex the question caught all 72 corrections before it was built, handed back 2 of 63 messages that must go out once, and 81 percent of its answers came within ten seconds. As it is built, 115 cases asked twice: all 52 corrections caught in both runs, 3 of 63 messages that must go out handed back, two of them in both runs, 82 percent within ten seconds. Where an answer is late, the reply goes out unasked. Gemini was not measured and is off. To be looked at after the installation: how many replies are asked, how many come back, and whether each of the first ten that came back was rightly handed back, counted apart for the question that stands in for the stronger check.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One question for each reply. Nothing repeats and nothing is kept waiting.

## Evidence pointers

tests/unit/history-scope-advisory.test.ts, tests/unit/intelligence-router.test.ts, tests/unit/tone-gate-no-route-floor.test.ts, tests/integration/app-conversations-pool.test.ts. Measured on Claude before the change with the same question, 450 answers: all 72 corrections were caught, 1 of 119 ordinary messages came back. Of 20 fresh warnings one came back once, in one of two runs; its writer then sends it with the reason. The middle answer took 2.0 seconds, the slowest 5.8. Measured again with the built question on Claude, 230 answers: none of 63 messages that must go out was held, 51 of 52 corrections were caught in both runs and the last one in one of two; middle 1.8 seconds, slowest 7.8. On Codex the question caught all 72 corrections before it was built, handed back 2 of 63 messages that must go out once, and 81 percent of its answers came within ten seconds. As it is built, 115 cases asked twice: all 52 corrections caught in both runs, 3 of 63 messages that must go out handed back, two of them in both runs, 82 percent within ten seconds. Where an answer is late, the reply goes out unasked. Gemini was not measured and is off. To be looked at after the installation: how many replies are asked, how many come back, and whether each of the first ten that came back was rightly handed back, counted apart for the question that stands in for the stronger check.

## Seen before

- **Searched:** the message check, the engine chooser, the Claude and Codex callers, the quota brake, the settings of the check and their tests.
- **Reused:** the rule text, the condition and the hint of the stronger check; the subscription-only call; the quota brake for low-priority work; the decision record.
- **Not built:** a second condition for when to ask, a new quota limit, a store, or a change to the light check's own question.

## Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named eight points; all are answered here.

- **One provider is enough, and framework-agnostic.** Answered by the change itself: the measurement with Codex alone came in, and the question is now asked on Claude or on Codex, the agent's own engine first. Gemini was not measured and stays off; such an agent keeps today's behaviour.
- **Maturation path.** The stages came before the change: the rule ran in the stronger check on a development agent, and the question alone was then measured with 1,516 answers. It cannot hold a reply for good. A trial on a throwaway agent follows the installation, before anybody else is told.
- **Several machines.** The setting is read like every other one of this check, from the machine that sends. The record now says so.
- **A needed correction must come at once.** Agreed: a correction that prevents harm is a passing case of the rule, and a second try with the harm named is not asked at all. The record now says so.
- **Side-effects review.** Right: the record said that no judgment is added. It now names the judgment, why it needs a model, and who decides.
- **Simplest route.** The record now names the two simpler ways and why they were not enough: the light model held real warnings, and the stronger check for every reply costs more.
- **Claims and their limits.** Right: the conclusion promised too much. It now says fewer needless corrections, and what a wrong hand-back costs. The way back out is shown over the real route: held once, sent on the second try with its reason.

## Second-pass review

**Reviewer:** Constitutional Alignment, a session that did not write the change, read all program lines, the note for agents and the cases on 28 December 2026, and the difference to the final head on 29 December 2026.
**Verdict:** CODE PASS on 29 December 2026 on head 2ee6d13992ebeb7709df4fb575de65c6fffae112, carried on 30 December 2026 to head c54044424176230b0e3e7b0b5b326bce416d7b7d.

1. A named engine answers on its own subscription or the call fails; it is never handed to another engine or a paid key.
2. No answer, an error, an unreadable answer or another rule all let the reply go out, and the ordinary verdict comes first.
3. The wait is ten seconds at most, six where the question stands in for a stronger check that gave no answer, and always ends one second before the whole check does.
4. The engine the agent itself runs on is asked first, the other one only if the first has no subscription; one attempt, never both. Where only Gemini answers, nothing is asked.
5. A limit: an agent that runs on Claude, is signed out there and signed in on Codex asks Claude in vain; its replies go out unchecked.
6. The difference to the final head: the question also stands in when the stronger check gives no answer. The stronger verdict and this question never run for the same reply, and the stand-in has a mark of its own in the record.
7. The change was moved onto the release that holds the change it builds on. The reviewer compared all added and removed lines in order, file by file: all the same, and the question is asked at the same two places.
