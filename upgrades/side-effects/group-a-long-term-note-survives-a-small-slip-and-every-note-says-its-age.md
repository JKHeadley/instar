- **Harm:** while an agent works, a small model writes three notes: the current work, the current phase and a long-term view of the conversation. After the context is shortened the agent reads them to find its place again. One raw line break, one missing closing bracket or one inexact quotation threw the whole long-term view away, and the older one stayed until a new request came. And a note could be hours old and still say "0 messages behind", because only messages were counted and not time. Such a note looked fresh.
- **Smallest change:** raw control characters inside a text and one or two missing closing brackets at the very end are repaired before an answer is read. A long-term view that is refused gets one second try, which hears only the kind of the mistake. When the notes are handed over, one line says how old each of them is.
- **Left out on purpose:** quotations must still match word for word. The limits of length, the daily limits, the wording of the request, the order of what is shown, the stored times, and the packet with its checksum stay as they are. A view that is too large still gets its one shorter rebuild.

# Side-Effects Review — Group: a long-term note survives a small slip of the model, and every note says how old it is

**Version / slug:** `group-a-long-term-note-survives-a-small-slip-and-every-note-says-its-age`

**Change class:** correction — corrects: observed: in December 2026 long-term views were thrown away because of one raw line break or one inexact quotation, and a note written hours before was handed over with "0 messages behind" — surface: validateH3Json, H3Builder.attempt and lasting-words.mjs

## Summary of the change

extractJson in chunkBuilder.ts is shared with the long-term view now. Only after a failed parse it escapes control characters inside string literals and then tries one and two closing braces at the true end. Only one was ever seen missing; an answer that lacks more than two is refused as before. parseExtractorAnalysis takes the same step for braces. H3Builder.attempt calls itself once after a refused answer, with a fixed sentence for the kind of mistake, and asks the daily limit again. The second call is pinned to a subscription. The queue around the model says at each call whether a subscription can answer; it was copied once at the start of the server. The pointer file carries the times of the three notes, and lasting-words.mjs prints their ages on the first page. An absent phase names its reason where the stored turns show one.

## Composition

The single member is upgrades/side-effects/a-long-term-note-survives-a-small-slip-and-every-note-says-its-age.md, with its plain record upgrades/side-effects/a-long-term-note-survives-a-small-slip-and-every-note-says-its-age.eli16.md and its release fragment upgrades/next/a-long-term-note-survives-a-small-slip-and-every-note-says-its-age.md.

## Decision-point inventory

None is added. Two existing refusals, for an answer that cannot be read and for an inexact quotation, are followed by one more try.

## 1. Over-block

Less than before: complete answers with a small slip at the edge were thrown away.

## 2. Under-block

An answer whose last bracket is missing could in theory have been cut exactly there. The fields are still checked one by one, so a missing field is refused. An answer that ends inside a text is never completed. An invented quotation shorter than the existing minimum length was not checked before and is not checked now.

## 3. Level-of-abstraction fit

Simplest sound route: the reader of the answers, because the slip is there. The age is worked out where the note is handed over, because only there the time of reading is known.

## Framework generality

The notes are written for claude-code and codex-cli conversations alike, and both get the repaired long-term view. The line with the ages is printed by a start script of claude-code. Codex-cli conversations get their packet another way: they gain the repaired notes, but not that line. Showing it there is a change of its own.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is added. One model call is added, in one case only: a long-term view was refused, a subscription can answer and the daily limit has room. Its answer is checked like the first.

## 5. Interactions

The packet with its checksum is handed over byte for byte as before and can still hold "0 messages behind"; the line with the ages stands in the second text, next to it. The age replaces that count only in the short block. On a first page without other text the line stands alone.

## 6. External surfaces

None. The added line is read by the agent, not shown to a person.

## 7. Multi-machine posture

The notes are copied between the computers of an agent, as before, and this change keeps that. The time of each note comes from the stored record, and the age is worked out on the computer that hands it over.

## 8. Rollback cost

Revert the commit. The pointer file keeps three extra times that older versions do not read. The start script is written anew with each update.

## Conclusion

Small slips no longer cost a whole long-term view, a refused one gets one more try, and no note looks fresher than it is. How many views are still refused is counted after the installation. Answers for the notes of the current work and phase that could not be read were looked at one by one: they were complete except for exactly one missing bracket at the very end. Long-term views were refused for a raw line break inside the text or for a quotation that differed in a few characters. Notes handed over hours after they were written said "0 messages behind".

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. At most three calls in one build: the first, one second try, one shorter rebuild. A second try that fails ends the build. A failed shorter rebuild does not start another one. Each call asks the daily limit first.

## Evidence pointers

tests/unit/TopicIntent-extractor.test.ts, tests/unit/TopicIntentCapture.test.ts, tests/unit/context-layer-chunks.test.ts, tests/unit/context-layer-h3.test.ts, tests/unit/context-layer-standing-packet.test.ts, tests/unit/standing-packet-hook.test.ts. Answers for the notes of the current work and phase that could not be read were looked at one by one: they were complete except for exactly one missing bracket at the very end. Long-term views were refused for a raw line break inside the text or for a quotation that differed in a few characters. Notes handed over hours after they were written said "0 messages behind".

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

## Second-pass review

**Reviewer:** Context Budget, another session than the builder. The code was drafted by a Codex builder of Increasing Throughput after a design of the reviewer.

**Verdict:** PASS on the code, on 1 January 2027.

1. The reviewer read all source changes, all tests and the callers of the changed functions, and ran no tests.
2. Is anything guessed when an answer is repaired? No. Control characters are escaped only inside a text, and brackets are added only at the true end. An answer that ends inside a text is refused, and so is one whose parts are wrongly nested; both have a case.
3. Does a second try weaken the check of quotations? No. The model gets one of five fixed sentences, never the refused text, and its new answer goes through the same checks as the first. Very short quotations were not checked before and are not checked now.
4. Does a paid provider see the second call? No. It is asked only when a subscription can answer, and it is pinned to one.
5. One finding, repaired: the queue around the model copied once, at the start of the server, whether a subscription can answer. A start in a moment without a readable login would have switched the second try off until the next restart. It is asked at each call now, with a case of its own that fails without the repair.
6. One wish, done: the age in the short block reads "65 min old" instead of "65 min".
7. Each build counts one refusal at most, as before, so the numbers before and after can be compared for each build.
