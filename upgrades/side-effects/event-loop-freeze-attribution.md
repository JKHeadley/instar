# Side effects: the server names what froze its main thread (ladder car, Chief stall order 8ef69a1e)

**Change class:** correction — corrects: observed: Studio server 12 Dec 00:43-01:10 PT, 10-15 percent of 5 s windows froze over 1 s, cause unnamed without a profiler — surface: the server log and the authed /health now name the timer or route that held the main thread in a freeze

## Summary
Harm prevented: a server that freezes its main thread for over a second in 10 to 15 percent of five-second windows (worst 3.5 s) with nothing saying which task did it. Garbage collection and the usage-ledger writes were ruled out by measurement, and a live profiler on a running server is not allowed, so the server has to say itself what ran.

Added, observation only:
- `src/core/eventLoopSpans.ts`: `timedTick(name, fn)` for periodic callbacks, `spanMiddleware()` for HTTP handlers, the per-window "longest span" pair (one number, one string reference), and `FreezeLog` (last 50 freezes, capped log line).
- `src/commands/server.ts` and `src/server/AgentServer.ts`: 127 timer sites wrapped (99 `setInterval`, 28 `setTimeout`), each with a fixed name such as `server:poolBeat` or `AgentServer:reconcileSupervision`. Not wrapped: the one no-op interval that holds a quarantined process open, and 31 `setTimeout` calls that are sleeps, promise resolvers, deadline or abort timers, a kill timer and a map delete.
- `src/server/AgentServer.ts`: `spanMiddleware()` mounted as the last middleware before the routes (after body parsing, auth and the request timeout), so every handler mounted below is named by method and route pattern.
- `src/core/WriteAdmission.ts`: `sampleGauge` takes the window's longest span every 5 s and hands it to `FreezeLog` with the window's max delay; `recentFreezes()` exposes the list.
- `src/server/routes.ts`: the authenticated `/health` `eventLoop` block gains `recentFreezes`.

**Install note:** this car should ride the same install as the job-run history car (h26, tree `08074a9e57f0bedc177e6663cd6f9a7c18258daa`). It pays off only after it is installed on the Studio, and one install then both removes a known cause (h26) and names whatever remains (this car).

## Behaviour change
None. A wrapped callback or handler runs with the same arguments (none), the same return value and the same thrown error; the wrapper only reads the clock before and after. No timer period, order, `unref` or handle is changed. The existing gauge values (`p50`, `p99`, `max`, `starvedWindows24h`) and the lease-lapse window ring are computed exactly as before.

## Cost
- Per wrapped call: two `performance.now()` reads, one subtraction, one compare, plus the rest-argument array the wrapper builds to forward the callback's arguments (empty for most timers). No stack capture, no string built. The name is a literal fixed at registration and is stored by reference only when the span is the window's longest. Expected to be small next to the work each tick does, but not measured: no quiet-load benchmark was run, so no zero-cost claim is made.
- HTTP: the same, plus one short string built only when that request is the longest span of its window so far.
- Per 5 s window: one small object (name, ms) only if any wrapped span ran; one compare for the hour roll-over.
- Quiet server (no freeze): no log line, no array growth. Memory ceiling: 50 records.
- Timer callbacks in these files run about a few dozen times a minute in total, so the added work is in the order of microseconds a minute.

## Log volume
At most one freeze line per 5 s window (one sample per window), at most 60 lines an hour; freezes past the cap are still kept in memory and are counted in one summary line when the hour ends. At the observed rate (10-15 percent of windows, 72-108 an hour) the cap is reached, and the 50 newest stay readable on `/health`.

## Over-block
None. Nothing is refused, delayed or gated.

## Under-block (what this car does not name)
- Work outside the wrapped sites: timers registered in other modules (the job scheduler, session manager, monitors, WriteAdmission's own log flush), file and socket callbacks, promise continuations. A freeze caused there is logged as `longest span none 0 ms` or with a span far shorter than the freeze. That result is still useful: it rules out the 127 sites and every HTTP handler, and says where to wrap next (`timedTick` is exported for it).
- An async callback is measured up to its first `await`. Work it does after an await is not attributed.
- A handler behind a route-level middleware that awaits before calling `next` runs outside the span.
- Only the single longest span per window is kept. Two tasks of 600 ms each make a 1.2 s freeze and the line names one of them at 600 ms.
- The span and the freeze are measured by different clocks (span: wall time inside the call; freeze: how late a 20 ms timer fired), so the two numbers differ by a few tens of ms.

## Fit
Module-level state in `eventLoopSpans.ts` (one number, one string) because timer sites and the middleware have no shared object to hang it on; one process has one main thread, so one window is the right scope. `WriteAdmission` already owns the gauge and its 5 s timer, so the sample is taken there rather than by a second timer.

## Self-action
None. No kill, restart, retry, notify or removal. The only output is a log line and a field on `/health`.

unbounded-self-action: n/a. observation only: the wrappers time existing timer callbacks and HTTP handlers and change no call; the only output is one log line per 5 s gauge window whose max is 1000 ms or more, capped at 60 lines an hour plus one summary line, and a bounded list of the last 50 on the authed /health; no timer, retry, kill, restart, notify or re-drive is added.

## Signal and authority
Signal only. No config key, no new route. `recentFreezes` is on the authenticated `/health` extension only, the same posture as the existing `eventLoop` gauge: an unauthenticated caller does not get it.

## Data and state
Nothing is written to disk. Names in the log are fixed literals or `METHOD route-pattern` (for example `GET /jobs/:slug/history`); the request URL, its ids and its query string are never used, so no id or token reaches the log. A request no route matched is named `METHOD (no route)`.

## Migration parity
No agent-installed file changes. The awareness entry `src/data/awareness/event-loop-freeze-attribution.md` reaches existing agents through the feature-notes rebuild on update.

## Rollback
Revert this commit. No state to undo.

## Screen

run-640 (Mini, 12 Dec 2026, Turns c2e8a56c): GREEN-FOCUSED on tree 59d580f2 (on 325b8f50): tsc 0, lint 0, all 9 listed test files passed; receipt ~/echo-focused-tests/receipts-archive/h27 on the Mini. This tree is the same patch moved onto main 21fa1819 (clean three-way merge, identical changed lines) with only this side-effects file different.

## Seen before

Searched: event loop freeze attribution main thread | server froze over one second cause unnamed profiler (seen-before.mjs (chat, memory, handoffs, merged and open changes, failure log), then git log --grep and git log -S on origin/main and the small-failures ledger)
Found: 18 Nov 2026 merged #3369 (no multi-second stalls from the orphan reaper or a graph backlog); 26 Nov 2026 merged #3454 (boot slow-callback attributor, dev-gated and temporary); 29 Nov 2026 merged #4165 (load report stops reading the whole ledger every 15 s); 4 Dec 2026 small-failures ledger 15:12 to 16:13 PT (Studio freezes up to 58.8 s, each cause named by hand); 9 Dec 2026 merged #4496 (credential sweep yields to the event loop).
Differs: each earlier fix removed one named cause after someone found it by hand, and the one attributor was dev-gated and boot-only; this change makes the running server itself name the longest timer or route span in every frozen window, always on, so the next cause needs no profiler and no hand search.

## Second-pass review

**Reviewer:** Throughput (echo-increasing-throughput), non-author, 12 Dec 2026 01:27 PT: named a harm on 513503e5 (concrete mount path in route labels; dropped receiver and arguments), both fixed in the revision above, then CONCUR by source review on 886b968d with the cost claim qualified as above (rest-argument forwarding; no zero-overhead promise without measurement). tsc, tests and a benchmark not run by the reader.

## Revision after Throughput's read (12 Dec 2026 01:30 PT, Echo)

Throughput (non-author) named a harm on tree 513503e5: the middleware prefixed `req.baseUrl`, which Express fills with the concrete matched mount path, so a parameterised router mount could put real ids into the freeze log and `/health`. Fixed: the span name is now the method plus the route pattern only, with ` (mounted router)` appended when the route sits under a mount; a new test mounts a router at `/agents/:agentId` and checks the concrete id never appears. Throughput also noted the timer wrapper dropped the callback's receiver and arguments; `timedTick` is now a plain function that passes `this` and its arguments through (`fn.apply(this, args)`), with a test. No other change.
