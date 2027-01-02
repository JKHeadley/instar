- **Harm:** An agent keeps short notes of what each conversation is doing. Once they stopped for hours while the work went on, and nothing said so: calls that got no answer were counted like answered ones, and the count of errors stayed at zero.
- **Smallest change:** Count a call without an answer as refused, with its kind. Write one line into the local evidence record when conversations have grown for an hour without a new note, and one when notes come again. Show when the last note was written.
- **Left out on purpose:** No message goes to a person and no conversation is named. There is no new timer, setting, page or route. The note text, the allowance and the pace of the notes stay as they are.

# Side-Effects Review — Group: when an agent's notes about its work stop coming, its own record says so within about an hour

**Version / slug:** `group-notes-silence-visible`

**Change class:** correction — corrects: observed: notes of running work stopped for hours while refused calls were counted as answered — surface: GET /context-budget/metrics

## Summary of the change

The extractor reports a missing answer to its caller. The daily counters keep it apart from calls, and the existing ticker measures the time without a note while transcripts grow.

## Composition

The single member is upgrades/side-effects/notes-silence-visible.md, with its plain record upgrades/side-effects/notes-silence-visible.eli16.md and its release fragment upgrades/next/notes-silence-visible.md.

## Decision-point inventory

A refused attempt no longer uses up the growth. It is tried again at the next interval, so a call that fails every time costs one attempt per interval. One line is written per silence, however long it is.

## 1. Over-block

Nothing is blocked.

## 2. Under-block

A silence shorter than an hour is not written down, and a restart in the middle can move the line later. Notes that come but say the wrong thing are not recognised.

## 3. Level-of-abstraction fit

Simplest sound route: The ticker already sees every session grow and every note arrive, so it is the one place that can tell quiet from broken.

## Framework generality

Sessions of every framework whose transcript is read for notes are covered.

## 4. Signal and authority

The line informs and decides nothing. It starts no call and stops none. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is involved. The kind of the line follows from three counts.

## 5. Interactions

The number of calls gets smaller where refused ones used to be in it, and the sentence about recent updates on the Context Budget page counts only answered calls. A line of kind error counts in the check that decides whether the notes may go to all agents.

## 6. External surfaces

One row kind in the local evidence record and three fields in the measurements: lastNoteAt, silentSince and the refused calls by kind.

## 7. Multi-machine posture

Each computer watches the notes of its own sessions. After a restart the hour begins again, and the time of the last note is kept in the counter file.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A silence of the notes no longer looks like normal work in the counters, and the record names its beginning and its end. Without the change, fourteen planned comparisons fail: refused calls count as answered, a refused reading uses up the text it should have read, and a silence leaves no line. Three more planned cases stop earlier, because they ask for the time of the last note, which only the change brings. They count as not run and prove nothing about the old behaviour.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer is new. A retry happens at most once per existing interval, only for a running session with unread text, and every call stays under the daily limits that already exist.

## Evidence pointers

tests/e2e/context-budget-fold-shadow-alive.test.ts, tests/unit/TopicIntent-capture-extractFn.test.ts, tests/unit/TopicIntentCapture.test.ts, tests/unit/context-budget-metrics.test.ts, tests/unit/context-layer-cadence.test.ts. Without the change, fourteen planned comparisons fail: refused calls count as answered, a refused reading uses up the text it should have read, and a silence leaves no line. Three more planned cases stop earlier, because they ask for the time of the last note, which only the change brings. They count as not run and prove nothing about the old behaviour.

## Seen before

- **Searched:** The note writer, its queue, its allowance and the counters that describe them.
- **Found:** An earlier repair gave the notes an allowance of their own, so the known cause no longer stops them.
- **Difference:** That one removes a cause. This one makes any silence visible, whatever causes it.

## Constitution check

One completed run, 113 standards, six possible points. One of them changed the code, the others are answered here.

- **An hour without anything to read was written as an error.** Right, and changed after the run. Growth that holds nothing to read asks for no call, so a missing answer proves nothing. Such an hour is now written as held, with the words "there was nothing to read", and a case shows it. One failed attempt in the same hour still makes it an error.
- **The fixed hour decides between quiet and broken.** After the change above the hour only says when to write. The kind follows from what happened in it: answered, nothing to read, or refused. No action depends on it.
- **Refused calls are tried again without an end.** A try happens at most once per existing interval, only for a running session with unread text. A call refused by a limit costs nothing, and calls that run stay under the daily limits of the notes and of all model calls. Longer waits after each refusal would delay the first note after a stop, which is the harm this change is about.
- **No statement about runaway work.** Answered by the same bounds: no new timer, one try per interval and session, existing daily limits. It ends when the session ends or a try is answered.
- **A used-up allowance is written as an error.** Kept, with a harm that was seen: notes stopped for a night because a limit was used up, and every counter looked normal. The line blocks nothing and stops no note.
- **A restart begins the hour again.** True and written down above. The time of the last note is kept in the counter file across restarts, so the measurements still show how old it is. Only the line can come later.

## Second-pass review

**Reviewer:** Context Budget, another session than the builder. The code was drafted by a helper of Increasing Throughput after an order of the reviewer.

**Verdict:** PASS on the code, on 1 January 2027, after one round of changes and subject to the planned tests. The reviewer read the source and the tests and ran none.

1. First round, two points, both done. A slower pace near the end of the allowance was taken out, because at the normal interval no conversation can come near that share. An hour in which every call was answered without a change was written as an error; now it is written as held.
2. When is the line an error? If no call was answered, although there was something to read, or if any was refused, failed, put off or held back by the allowance.
3. Does a refused call still use up the text it should have read? No. The text stays unread and is tried at the next interval.
4. Can a quiet night give a line? No. Without growth no time is counted; a case shows it.
5. Can a long silence fill the record? No. One line at its beginning, one at its end.
6. Is a conversation named anywhere? No. The line, the event and the measurements hold counts and times; cases look for the names.
7. Can an old counter file still be read? Yes, missing fields count as zero.
8. After the constitution check the reviewer changed one thing: an hour of growth with nothing to read, such as plain talk, is now held and no error. Increasing Throughput read that difference.
