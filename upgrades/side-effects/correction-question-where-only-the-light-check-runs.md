# A reply that only corrects an earlier one also comes back where only the light check runs: side effects

**Change class:** capability — ladder: entry: toneGate.correctionCheck

Tier 1. Runtime file: src/core/MessagingToneGate.ts, src/core/IntelligenceRouter.ts, src/core/types.ts, src/commands/server.ts, src/data/feature-ladders.json, src/data/awareness/correction-question.md. Test file: tests/unit/history-scope-advisory.test.ts, tests/unit/intelligence-router.test.ts, tests/unit/tone-gate-no-route-floor.test.ts, tests/integration/app-conversations-pool.test.ts.

- **Harm removed.** A message whose only point is to take back an earlier one is tiring and costs trust. The rule against it arrived in the stronger check, which runs on development agents only. Every other agent has the light check. When the light model judged corrections itself, it also held real warnings, so the rule was left out there, and those agents went on sending corrections. The same gap opens for a moment where the stronger check runs but gives no answer in time, because the light model then checks in its place.
- **Smallest change.** Where the stronger check is off, the rule is asked alone, as one short question to the stronger model, beside the ordinary check and not after it. Where the stronger check runs, the question is asked only when its model gave no answer in time, beside the light model that then checks. The wording of the rule, the condition when it is asked, and the hint to the agent are the ones that exist already. New are one setting to turn it off, one use of the existing quota brake, and the permission for a single subscription call to name its engine.
- **Left out on purpose.** The ordinary check and its rules are unchanged, and its verdict comes first. Where the stronger check answers, nothing more is asked. Jobs, resends, notices of the server and a second try with a named harm are not asked, by the condition that exists. Where only Gemini answers, nothing is asked, because that was not measured. A paid key is never used.
- Tone-check trial: the built question, 115 invented and real cases, each asked twice on both engines. Before, the light check had no rule about corrections, so nothing could come back for it. With it Claude hands back 51 of 52 in both runs and the last in one of two, Codex all 52; of 63 messages that must go out Claude hands back none and Codex 3, two of them in both runs; a reply that came back goes out on the second try with its reason. The question for the ordinary check is unchanged.
- **Over-block and under-block.** One question about corrections, for agents with only the light check, and for a reply the light model checks in place of a silent stronger one.
- **Failure.** No answer within ten seconds, an error, an unreadable answer or a different rule: the reply goes out as the ordinary check decided. Where the question stands in for the stronger check, it has six seconds, and the reply then goes out in the same way. If the quota cannot be read, the question is left out, except where it stands in. On an agent that runs on Claude and is signed out there, each reply starts one failing call and then goes out; the breaker for engines watches usage limits and silence, not sign-ins, so it does not stop this.
- **Does the server wait?** At most ten seconds, and always one second less than the whole check has. Both questions run at the same time, so in most cases nobody waits longer than for the ordinary check. Where the stronger check gave no answer, its ten seconds have passed already, and up to six more can follow.
- **Layer and authority.** The question can only hand a reply back to the agent that wrote it, and that agent decides. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine asks for the replies that it sends itself. The setting is read like every other setting of this check: from the configuration of the machine that sends, so on several machines it is turned off on each of them. An unset value means on everywhere, so machines differ only if an owner wants it. Nothing else is shared between machines.
- **External surfaces.** No page changes. The agent sees the existing hint B29_CORRECTS_EARLIER. A correction that prevents harm is still said at once: it is a passing case of the rule, and if it comes back all the same, a second try with the harm as its reason goes out unasked. New setting: toneGate.correctionCheck.enabled; an unset value means on.
- **Rollback.** Setting toneGate.correctionCheck.enabled to false turns it off at once, without a restart. Reverting the change removes the question; rows in the decision record stay readable.
- LIVE: on with the installation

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

## Framework generality

The question was measured with Claude and with Codex, each on its subscription. The engine the agent itself runs on is asked first, the other one only if the first has no subscription: one attempt, never both. An agent with only Gemini behaves as before. A limit: Codex reports by itself that it is signed out, Claude does not. An agent that runs on Claude, is signed out there and signed in on Codex asks Claude in vain, and its replies go out unchecked by this question. An agent on Codex whose stronger check gave no answer asks Codex again for the short question.
