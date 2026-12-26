# A finished one-time job is shown as finished: side effects

**Change class:** correction — corrects: observed: on 25 December 2026 the Schedule page showed "next unknown" for a job planned for one moment that had run on time with success; the phone app reads the same words from its own list — surface: dashboard, Schedule, the list and the page of a job; phone app, Schedule

Tier 1. Runtime file: dashboard/console/schedule-model.js, src/server/mobileOpsRoutes.ts. Test file: tests/unit/console-schedule.test.ts, tests/unit/mobile-native-ops-screens.test.ts, tests/e2e/mobile-native-ops-screens-alive.test.ts.

- **Harm removed.** A job planned for exactly one moment, run on time with success, is shown with "next unknown" and a raw timestamp, as if something were wrong. Seen once, on 25 December 2026 at 19:32 Pacific on an installed dashboard.
- **Smallest change.** Such a job says that it is finished and runs only once, on the page and in the phone app; on the page its moment is written as a date.
- **Left out on purpose.** The timetable, and every other state: a repeating job without a next time is still "unknown", and so is a one-time job that failed without a count, was started early, never ran, waits for a repeat or names no time zone. In the phone app the moment itself is still shown as a raw timestamp.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a one-time job without a time zone in its timetable still says "next unknown".
- **Failure.** If anything is missing or cannot be read, the page says "next unknown" as before.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state is kept, on the page or for the phone. Each machine is judged by its own entry: one can be finished while another is unknown, and the row then says unknown.
- **External surfaces.** The list and the page of a job under Schedule, and one line of text in the answer to the phone app. No new route, field or status word; no stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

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

## Framework generality

No difference: the pages are the same for an agent on any framework, claude-code, codex-cli or gemini-cli.
