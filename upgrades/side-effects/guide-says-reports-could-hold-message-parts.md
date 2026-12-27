# The guide tells what old fault reports could contain: side effects

**Change class:** correction — corrects: observed: the guide lets an agent say where the old fault reports went, but not that some could contain parts of messages, seen on 27 December — surface: the instructions of every agent and the feedback skill.

Tier 1. Runtime file: src/data/reportsGuideLines.ts, src/scaffold/templates.ts, src/commands/init.ts. Test file: tests/unit/reports-guides.test.ts.

- **Harm removed.** An owner who asks what was in the old fault reports gets an incomplete answer. The guide tells the agent where they went and that this has stopped. It does not say that some of them could contain parts of messages.
- **Smallest change.** One sentence in the paragraph that an agent uses when its owner asks, and one more pair in the update step for guides that already have the paragraph.
- **Left out on purpose.** No message is sent to anybody. Nothing about sending or keeping reports changes. A paragraph that somebody edited stays as it is.
- **Over-block and under-block.** None known.
- **Failure.** If a guide cannot be read, the update step reports it as before and leaves the guide alone.
- **Does the server wait?** None. The text is changed once, during the update.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine updates the guide of its own agent home when it installs the version. The step can run on every machine and gives the same text.
- **External surfaces.** The instructions of the agent and the text of its feedback skill. No screen, no route, no message.
- **Rollback.** Revert the commit. Guides that already got the sentence keep it; it stays true.
- LIVE: on with the installation.

## Seen before

- **Searched:** every place that writes this paragraph, the update step for guides, its tests, and open changes on the same lines.
- **Found:** the paragraph stands in two places that write a guide and in the list of the update step.
- **Differs:** the update step replaces whole known lines only. Without a new pair, an agent that already has the paragraph would never get the sentence.

## Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named three points.

- **A ban on grouping with another change of the same paragraph.** Right: the record gave no reason for a blanket ban. The sentence is gone. If another change touches the same paragraph, its final text is looked at.
- **The test shows the guide, not the answer of an agent.** Right: the conclusion said too much and is corrected. The change makes sure that the guide holds the sentence. After the installation one installed guide is read. An edited paragraph stays without the sentence, and the record says so.
- **Simplest route.** One sentence in the text and one more pair in the list that already exists for this purpose. No new step, setting or stored state. Leaving the pair out would be smaller, but agents that already have the paragraph would never get the sentence.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli. All read the same guide text.
