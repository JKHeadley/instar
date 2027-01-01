# A long-term note survives a small slip of the model, and every note says how old it is: side effects

**Change class:** correction — corrects: observed: in December 2026 long-term views were thrown away because of one raw line break or one inexact quotation, and a note written hours before was handed over with "0 messages behind" — surface: validateH3Json, H3Builder.attempt and lasting-words.mjs

Tier 1. Runtime file: src/monitoring/contextLayers/chunkBuilder.ts, src/monitoring/contextLayers/h3Builder.ts, src/monitoring/contextLayers/standingPacket.ts, src/core/TopicIntentExtractor.ts, src/core/TopicIntentCapture.ts, src/core/PostUpdateMigrator.ts. Test file: tests/unit/TopicIntent-extractor.test.ts, tests/unit/TopicIntentCapture.test.ts, tests/unit/context-layer-chunks.test.ts, tests/unit/context-layer-h3.test.ts, tests/unit/context-layer-standing-packet.test.ts, tests/unit/standing-packet-hook.test.ts.

- **Harm removed.** While an agent works, a small model writes three notes: the current work, the current phase and a long-term view of the conversation. After the context is shortened the agent reads them to find its place again. One raw line break, one missing closing bracket or one inexact quotation threw the whole long-term view away, and the older one stayed until a new request came. And a note could be hours old and still say "0 messages behind", because only messages were counted and not time. Such a note looked fresh.
- **Smallest change.** Raw control characters inside a text and one or two missing closing brackets at the very end are repaired before an answer is read. A long-term view that is refused gets one second try, which hears only the kind of the mistake. When the notes are handed over, one line says how old each of them is.
- **Left out on purpose.** Quotations must still match word for word. The limits of length, the daily limits, the wording of the request, the order of what is shown, the stored times, and the packet with its checksum stay as they are. A view that is too large still gets its one shorter rebuild.
- **Over-block and under-block.** A long-term view that is refused costs one more call to the small model, on a subscription that is used already, and never more than three calls in a build.
- **Failure.** If the second try is refused as well, or there is no subscription or no room in the daily limit, the older view stays and one refusal is counted, with its reason. If a time is missing or cannot be read, the line says "age not known".
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The notes are copied between the computers of an agent, as before, and this change keeps that. The time of each note comes from the stored record, and the age is worked out on the computer that hands it over.
- **External surfaces.** None. The added line is read by the agent, not shown to a person.
- **Rollback.** Revert the commit. The pointer file keeps three extra times that older versions do not read. The start script is written anew with each update.
- LIVE: after the installation: refused long-term views for each build, two days before and two days after; and the age shown compared with the age measured

## Seen before

- **Searched:** every place that reads an answer of the small model for these notes, the script that hands them over after a shortening, and earlier changes to the long-term view.
- **Found:** the summaries of single stretches already say after a refused answer what was wrong, when they are asked again. The long-term view did not, and it waited for a new request.
- **Differs:** the same idea, for the long-term view, within the same build and once. What was refused is never repeated to the model.

## Constitution check

One completed run, 113 standards, eight possible points, answered here. The code stays; four texts of this record were corrected.

- **The ages reach only claude-code conversations.** True, and the record says so now in plain words. Codex-cli conversations get their packet through another script. They gain the repaired long-term view with this change; showing the ages there is a change of its own.
- **Notes stay on one computer.** They do not: the three notes are copied between the computers of an agent, as before. The first text was unclear and is corrected.
- **Three missing brackets are refused although one could close them.** Only one was ever seen missing. An answer that lacks more is refused as it was before this change, and a refused long-term view is asked for again.
- **One second try and one shorter rebuild, then the build ends.** Before this change there was no second try at all. Something must end the build, and the next piece of the conversation starts a new one.
- **Very short invented quotations are not checked.** That limit is older and is not touched here. The record names it.
- **The review said that a second try cannot pass on invented words.** The sentence claimed too much and is written anew: the model does not get the refused text, and its new answer goes through the same checks.
- **The record said that no model call is added.** Wrong, and corrected: one call is added, in one case only.
- **The conclusion rests on no run.** The runs without and with the change stand in this record now. How many views are refused in use is counted after the installation, and the record does not say that it is known.

## Framework generality

The notes are written for claude-code and codex-cli conversations alike, and both get the repaired long-term view. The line with the ages is printed by a start script of claude-code. Codex-cli conversations get their packet another way: they gain the repaired notes, but not that line. Showing it there is a change of its own.
