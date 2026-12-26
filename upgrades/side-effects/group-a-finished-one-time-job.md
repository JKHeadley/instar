- **Harm:** a job planned for exactly one moment, run on time with success, is shown with "next unknown" and a raw timestamp, as if something were wrong. Seen once, on 25 December 2026 at 19:32 Pacific on an installed dashboard.
- **Smallest change:** such a job says that it is finished and runs only once, on the page and in the phone app; on the page its moment is written as a date.
- **Left out on purpose:** the timetable, and every other state: a repeating job without a next time is still "unknown", and so is a one-time job that failed without a count, was started early, never ran, waits for a repeat or names no time zone. In the phone app the moment itself is still shown as a raw timestamp.

# Side-Effects Review — Group: a finished one-time job is shown as finished

**Version / slug:** `group-a-finished-one-time-job`

**Change class:** correction — corrects: observed: on 25 December 2026 the Schedule page showed "next unknown" for a job planned for one moment that had run on time with success; the phone app reads the same words from its own list — surface: dashboard, Schedule, the list and the page of a job; phone app, Schedule

## Summary of the change

schedule-model.js gets one more state, finished, for a job planned for one full timestamp that ran with success at or after it, with no next time and no repeat waiting. mobileOpsRoutes.ts uses the same rule for the phone app and answers with the status "ok", which the installed app knows, and the line "Finished, runs only once". Tier 1, the lightest of the review levels: words only, undone by a revert.

## Composition

The single member is upgrades/side-effects/a-finished-one-time-job.md, with its plain record upgrades/side-effects/a-finished-one-time-job.eli16.md and its release fragment upgrades/next/a-finished-one-time-job.md.

## Decision-point inventory

None. The page tells; it decides nothing about a job.

## 1. Over-block

None. Nothing is refused.

## 2. Under-block

A one-time job without a time zone still says "next unknown", because its moment then depends on the machine. A one-time job allowed on several machines says so too while one of them never ran it.

## 3. Level-of-abstraction fit

Simplest sound route: the two places that put the state of a job into words, one for the page and one for the phone app. They are separate copies already; each has cases for a repeat waiting, no time zone and a failed run, so that they cannot drift apart unseen.

## Framework generality

No difference: the pages are the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The change to forms that close themselves (1169) works in schedule.js, not in this file. An installed phone app gets a status it already knows and shows the new line without an update.

## 6. External surfaces

The list and the page of a job under Schedule, and one line of text in the answer to the phone app. No new route, field or status word; no stored data changes.

## 6b. Operator-surface quality

No control is moved or added. "Run now" stays the primary action of a job. No raw values or ids are added; a raw timestamp is gone. At 390 pixels nothing runs off the side.

## 6c. Delight the user

You see at once that the job is done and that there is nothing to look after.

1. Clear visual hierarchy: one word at the end of the row.
2. One obvious next action: unchanged.
3. Calm spacing and type: unchanged.
4. No internal ids or raw formatting: the raw timestamp became a date.
5. Polish matched across surfaces: phone and computer show the same words.

The pictures show both versions with made-up jobs, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

The phone app has no picture: its screen is not in this repository and does not change. Only the text of one line in the answer changes, and three cases check it, one of them end to end.

The list. Phone

- Before: upgrades/side-effects/shots/a-finished-one-time-job/before-list-390.png

![Before: The list. Phone](shots/a-finished-one-time-job/before-list-390.png)

- After: upgrades/side-effects/shots/a-finished-one-time-job/after-list-390.png

![After: The list. Phone](shots/a-finished-one-time-job/after-list-390.png)

The list. Computer

- Before: upgrades/side-effects/shots/a-finished-one-time-job/before-list-1280.png

![Before: The list. Computer](shots/a-finished-one-time-job/before-list-1280.png)

- After: upgrades/side-effects/shots/a-finished-one-time-job/after-list-1280.png

![After: The list. Computer](shots/a-finished-one-time-job/after-list-1280.png)

The page of the job. Phone

- Before: upgrades/side-effects/shots/a-finished-one-time-job/before-sheet-390.png

![Before: The page of the job. Phone](shots/a-finished-one-time-job/before-sheet-390.png)

- After: upgrades/side-effects/shots/a-finished-one-time-job/after-sheet-390.png

![After: The page of the job. Phone](shots/a-finished-one-time-job/after-sheet-390.png)

The page of the job. Computer

- Before: upgrades/side-effects/shots/a-finished-one-time-job/before-sheet-1280.png

![Before: The page of the job. Computer](shots/a-finished-one-time-job/before-sheet-1280.png)

- After: upgrades/side-effects/shots/a-finished-one-time-job/after-sheet-1280.png

![After: The page of the job. Computer](shots/a-finished-one-time-job/after-sheet-1280.png)

## 7. Multi-machine posture

No state is kept, on the page or for the phone. Each machine is judged by its own entry: one can be finished while another is unknown, and the row then says unknown.

## 8. Rollback cost

Revert the commit. Nothing is stored.

## Conclusion

What is done is called done; what is not known stays unknown. The Schedule page of both versions in Chrome on 25 December 2026, made-up jobs, at both sizes. The phone list was tried on both versions of the shipped function with made-up jobs: before "Next run unknown", after "Finished, runs only once". Before: a raw timestamp, "next unknown" and "Next run unknown."; after: a date, "finished" and "It is finished and does not run again by itself."

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

## Evidence pointers

tests/unit/console-schedule.test.ts, tests/unit/mobile-native-ops-screens.test.ts, tests/e2e/mobile-native-ops-screens-alive.test.ts. The Schedule page of both versions in Chrome on 25 December 2026, made-up jobs, at both sizes. The phone list was tried on both versions of the shipped function with made-up jobs: before "Next run unknown", after "Finished, runs only once". Before: a raw timestamp, "next unknown" and "Next run unknown."; after: a date, "finished" and "It is finished and does not run again by itself."

## Seen before

- **Searched:** the model of the Schedule page and its callers, the job state the server writes, the tests, open pull requests and waiting changes.
- **Found:** the page knew only "has a next time" and "unknown"; after the only moment has passed the timer rightly has no next time.
- **Same fault, same change:** the phone app has its own copy of the rule in src/server/mobileOpsRoutes.ts and is repaired here too.
- **Differs:** the change to forms that close themselves (1169) works in schedule.js, this one only in schedule-model.js.

## Constitution check

Two completed runs on 25 December 2026, 112 standards each. The first, at 19:39 Pacific, read the change for the page alone; the second, at 19:45, read the final text with the line for the phone app. Two and three possible points, all answered here; the code stays.

- **Is it called done without a look at a live dashboard?** (both runs) No. The fault was seen on an installed dashboard. The repair was driven on the shipped page in Chrome with made-up jobs, and the phone list on its shipped function and end to end through a running test server. The record says so and claims no more. The installed page and the installed answer for the phone can only be looked at once this is installed.
- **Is that look put off without being tracked?** (second run) It is written in the working list of looks after an installation, with what must be seen there: the word "finished" in the list, the sentence on the page of the job, and the line in the answer to the phone app.
- **Who can see and act on job information?** (first run) The same people as before. The change only words what the page and the phone list have already read; it sends no new request, shows no new field and shares nothing with anybody else.
- **The phone app still shows a raw timestamp and has no pictures.** (second run) True, and named under what is left out. The fault repaired here is the wrong "unknown"; the timetable text of the phone app has its own function and is not touched. The app's screen is not in this repository; one line of text changes in it, and three cases check that line, one of them end to end through the running server.

After the second run only that end-to-end case and the names of the reviewed pictures were added; the program and its description did not change.

## Second-pass review

**Reviewer:** Operations and Increasing Throughput, two sessions that did not write the change. Written down here by the builder from their messages.

**Verdict:** PASS on the code

- The page was read on 515d3d33, the phone line on 88244ff3. The rule is the same in both places: one full timestamp with its time zone, a last run with success at or after it, no next time, no repeat waiting. Anything less stays as it was.
- Failing, running, switched off and "on another machine" are decided before it, so it hides none of them. In a row for several machines an unknown machine still wins over a finished one.
- The rank is that of a healthy job; it never enters "needs a look". The phone app gets the status "ok", which it knows. The order with an empty next time is tested.
- For the record: the phone app still shows the raw timestamp as the timetable of such a job. It is named under what is left out.

**Pictures reviewed (Ladder Operations):** before-list-390.png, after-list-390.png, before-list-1280.png, after-list-1280.png, before-sheet-390.png, after-sheet-390.png, before-sheet-1280.png and after-sheet-1280.png. All eight were opened by the reviewer. Before: a raw date and "next unknown". After: "finished" and "none, it runs only once"; nothing is cut.

After that reading two files were added to: one plain sentence in the overview docs/specs/mobile-native-ops-screens.eli16.md and one end-to-end case in tests/e2e/mobile-native-ops-screens-alive.test.ts. The program is the tested one: the tree of the head in the full run is 646dba4333a7ab8af0f857ac1daa68298b14d5b0, the present tree is 49bef7d5b52d79259706ca3d20c0093b9eab90b1, and these two files are the whole difference. The changed test file ran again by itself on the present head.
