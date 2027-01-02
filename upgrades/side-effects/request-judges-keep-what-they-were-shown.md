# A development agent keeps what its request judges were shown, so that their answers can be graded: side effects

**Change class:** capability — ladder: not applicable: this adds a private record on development agents only, under a switch that exists already, and it changes no decision and nothing a person sees

Tier 1. Runtime file: src/intentAlignment/runtime.ts, src/core/IntelligenceRouter.ts, src/core/judgedInputCapture.ts, src/core/DecisionQualityRecorderImpl.ts, src/core/decisionQualityTypes.ts, src/data/provenanceCoverage.ts, src/data/awareness/tone-gate-replay-input.md, docs/specs/user-intent-alignment.md, docs/specs/user-intent-alignment.eli16.md. Test file: tests/integration/stop-gate-replay-input-provenance.test.ts, tests/unit/DecisionQualityRecorderImpl.test.ts.

- **Harm removed.** A development agent asks a model whether a message holds a request, what was promised, how far a request is, which one matters most and which two are the same. The decision log kept nothing of these questions or answers. When such an answer was wrong, nobody could look at what the model had been shown, and nobody could say how often it is right.
- **Smallest change.** The five kinds of questions now leave their masked text and the whole masked answer in the local decision log, as three other checks do already.
- **Left out on purpose.** The questions themselves, the models, the budget and every decision stay as they are. The choice of screens uses the same queue and is not recorded. On an agent that is not a development agent nothing is kept.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a secret in a form that the masking does not know stays in the private copy until the cleanup.
- **Failure.** If the masking fails, neither the question nor the answer is kept, and the row says so. If the log cannot be written, the judge goes on.
- **Does the server wait?** Nothing waits for it.
- **Layer and authority.** No new authority. The record decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The copies stay on the computer that asked. They are never sent to another computer and never shown by the log's own views. They belong to the agent that asked. No route shows them to anybody, and only somebody who can read the files of that computer can open them.
- **External surfaces.** None. No page, no message, no route and no setting.
- **Rollback.** Revert the commit. Rows that exist go with the regular cleanup.
- LIVE: on with the installation, on development agents only, under the existing switch `toneGate.replayInput.enabled`.

## Seen before

- **Searched:** the decision log, the way the other checks keep their question, every caller of the request judges, the deletion of a conversation, the views that show the log.
- **Found:** the switch, the masking and the clean-up existed. These judges were on the list of those still to come.
- **Reused:** the same function, the same switch and the same private part of the row.
- **Not a repeat:** twelve planned cases fail without the change, each on what it expects.
- **Honest limit:** the record shows what was asked and answered. Whether the answer was right is for a later reading.

## Constitution check

One completed run on 1 January 2027 at 08:07 Pacific, 113 standards, four possible points, all answered.

- **The choice of screens and other agents are not recorded, and a question goes on without a copy (Decision Provenance & Outcome Review)?** Kept. The choice of screens is listed by name as not recorded yet. Agents that are not development agents keep no private message text, on purpose. A judge that stopped because a copy failed would leave a request unread, which is worse than one missing row.
- **No ladder for a new capability (Maturation Path)?** Kept. The switch `toneGate.replayInput` already has its entry on the feature ladder, and three other checks use it. This change puts five more kinds of questions under the same switch and adds none of its own.
- **The simplest route is named without the assessment of start, end and limits (Simplest Robust Route)?** Answered here. The same function, switch and row as the other checks are used. A row starts only with a question and ends with its answer. The limit is the regular cleanup, by default 14 days, and the deletion of a conversation takes the text out earlier.
- **Who owns the copies and who may read them (An Instar Agent Always Serves a Team)?** Changed. The description now says that the copies belong to the agent that asked, that no view or route shows them to anybody, and that only somebody who can read the files of that computer can open them.

## Framework generality

The same for claude-code, codex-cli, gemini-cli and pi-cli. The account is named only when the provider reports it.
