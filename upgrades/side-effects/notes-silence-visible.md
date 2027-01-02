# When an agent's notes about its work stop coming, its own record says so within about an hour: side effects

**Change class:** correction — corrects: observed: notes of running work stopped for hours while refused calls were counted as answered — surface: GET /context-budget/metrics

Tier 1. Runtime file: src/core/TopicIntentCapture.ts, src/core/TopicIntentExtractor.ts, src/monitoring/contextBudgetMetrics.ts, src/monitoring/contextLayers/contextLayersBoot.ts, src/monitoring/contextLayers/layerCaptureWiring.ts, src/monitoring/contextLayers/layerSpendLog.ts, src/monitoring/contextLayers/layerTicker.ts. Test file: tests/e2e/context-budget-fold-shadow-alive.test.ts, tests/unit/TopicIntent-capture-extractFn.test.ts, tests/unit/TopicIntentCapture.test.ts, tests/unit/context-budget-metrics.test.ts, tests/unit/context-layer-cadence.test.ts.

- **Harm removed.** An agent keeps short notes of what each conversation is doing. Once they stopped for hours while the work went on, and nothing said so: calls that got no answer were counted like answered ones, and the count of errors stayed at zero.
- **Smallest change.** Count a call without an answer as refused, with its kind. Write one line into the local evidence record when conversations have grown for an hour without a new note, and one when notes come again. Show when the last note was written.
- **Left out on purpose.** No message goes to a person and no conversation is named. There is no new timer, setting, page or route. The note text, the allowance and the pace of the notes stay as they are.
- **Over-block and under-block.** An attempt put off because the daily allowance is used up makes the line an error, although the allowance did its job. That is wanted: exactly such a quiet stop went unnoticed.
- **Failure.** If the record cannot be written, the notes go on and the measurements still show the silence. If the counter file cannot be read, counting starts empty, as before.
- **Does the server wait?** Nothing waits for the line. The check runs at the end of a pass that already exists.
- **Layer and authority.** The line informs and decides nothing. It starts no call and stops none. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer watches the notes of its own sessions. After a restart the hour begins again, and the time of the last note is kept in the counter file.
- **External surfaces.** One row kind in the local evidence record and three fields in the measurements: lastNoteAt, silentSince and the refused calls by kind.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after the installation: the measurements show the time of the last note and no open silence, and refused calls stand under their kind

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

## Framework generality

Sessions of every framework whose transcript is read for notes are covered.
