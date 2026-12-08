# Side-Effects Review — route-start record: which request began, readable from outside the server

**Version / slug:** `route-start-record`
**Date:** `2026-12-07` (revised 2026-12-08 for Identity hold 62ae0d55)
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `independent subagent (see Second-pass review)`

## Summary of the change

- New `src/monitoring/RouteStartRecord.ts`. At boot, with asynchronous calls only, it renames the previous `state/route-starts.log` to `route-starts.log.prev`, opens a new file, and pre-sizes it to 512 slots of 160 bytes (80 KiB). Each request start (`S`) and finish (`F`) is one asynchronous positioned write (`fs.write` at `slot * 160`) of one fixed-width line. Slots wrap, so the file never grows or shrinks.
- **Stall isolation (revision 2).** The request path does no synchronous file I/O at all. At most two writes are outstanding at once; later lines wait in a queue bounded at one ring's worth (512), oldest dropped and counted. So a stalled state disk can hold at most two libuv pool threads and never the main thread. A write outstanding over five seconds is reported once through `DegradationReporter`. A short write is continued from the byte where it stopped; a write that reports zero bytes or an error turns the record off, reported once.
- Each line holds a rising event number, the request number, wall time (ISO), the pid, and either the route pattern or the status (or `closed`) plus elapsed milliseconds. No header, body or query is recorded.
- **What is written (revision 2, Identity hold 62ae0d55):** only a static route template from the server's own route table, or the redacted fallback `:unknown`. Nothing from the request path is copied into the file.
  - `buildRouteTemplateIndex` reads the Express 4 router stack once (and again only if the number of top-level layers changes): every route's path strings, nested routers under a plain mount path, and `<mount>/*` for plainly mounted middleware such as the dashboard's static files. A template using any other syntax (optional or mid-segment parameters, regular expressions) is left out, so requests to it record as `:unknown`, which is the safe direction.
  - A request path is matched segment by segment (literal beats parameter beats a trailing `*`). The line records the matched template, for example `GET /sessions/:name/output` for `/sessions/quarterly-board-review/output`. A path no route serves (a 404, a typo, a probe) records as `GET :unknown`. The query is never read.
  - **Capability pages** (`PRE_AUTH_PAGE_PREFIXES` from middleware.ts: `/mcp/approve/`, `/memory-privacy/fix/`, `/secrets/drop/`, plus `/view/`): the prefix and `:x` are written without matching, as before.
  - The first version's word rule (`isRouteWord`), which Identity found is not a secrecy boundary, has been removed.
  - Lines are ASCII only, exactly one slot each, newline-terminated.
- `parseRouteStartRecord` reads a file's text back into ordered events, plus the starts that never finished. Those unfinished starts are the routes a stalled server was serving.
- `src/server/AgentServer.ts`: one middleware, mounted second (right after `closeUnreadBodyOnError`, before auth, body parsing, the dashboard and every route), records every request. The record is closed in `stop()`. It is on by default. `monitoring.routeStartRecord: false` turns it off (no config default is added: a missing key means on). A failed open or write turns the record off for the rest of the process and is reported once through `DegradationReporter`; the request is never affected.
- `src/data/state-coherence-registry.json`: the new `route-start-record` entry, machine-local, `fixed-byte-ceiling`.
- `src/data/awareness/http-stall-diagnostics.md`: says where the file is and how to read it.

Why: on 7 Dec 2026 the M5 and the Laptop stalled with the server's main thread busy. The only request trace was in memory, covered a fixed list of routes, could not be read while the server was stalled, and was lost when the watchdog restarted the server. So the route that began each stall was never named. The Chief asked for "a small reviewed source change that writes which route began, readable from outside" (Chief 5e54e0e2, 7 Dec 12:19; design accepted in 6eff9180, 12:22).

## Decision-point inventory

None. The record decides nothing, and nothing reads it to act.

## 1. Over-block

Nothing is blocked. A failing write disables the record; it does not refuse or delay the request.

## 2. Under-block

Not a gate. Known blind spots:
- A request that stalls before Express sees it (in the socket layer) is never recorded.
- `closeUnreadBodyOnError` runs first. It only attaches listeners, so it cannot stall.
- Open event streams (`/events`, `/stream`) stay unfinished by design; the awareness text says so, so a reader does not mistake them for a stall.

## 3. Level-of-abstraction fit

It lives beside the existing request-start trace in AgentServer, which is the same layer and the same concern. The file writer is a small standalone module, so it is testable without a server.

## 4. Signal vs authority compliance

Pure signal. No component reads the file to make a decision; a person or a watcher reads it after the fact.

## 4b. Judgment-point check (Judgment Within Floors standard)

No judgment point: the record is deterministic and complete, not a heuristic.

## 5. Interactions

- **Cost on the request path:** one route-table match (a walk of at most 32 segments) and two queued asynchronous writes per request; the main thread never waits on the disk. No fsync: page-cache durability is enough, because a process crash keeps the page cache. Only a machine crash loses the last few writes, and the M5/Laptop stalls were process stalls.
- **A stalled state disk (Identity hold 62ae0d55):** the record holds at most two pool threads; requests keep answering; the queue stays bounded; one degradation names the stuck write. The other pool users (async fs, dns, crypto) keep the remaining threads. The unit test drives ten thousand requests against writes that never complete and shows two writes issued, the loop still free and one stall report.
- **Thread pool:** a stalled disk can hold two of libuv's four default pool threads, so asynchronous dns lookups, crypto and zlib run on the remaining two until the disk answers. The main thread is never held. The stall is checked when a line is queued, so a stalled disk on a server with no requests is reported on the next request.
- **Rapid restarts:** each boot renames the current file to `.prev`, so two quick restarts in a row replace the record of the process that actually stalled. A second process opening the same state folder would move the live process's file aside. Both are accepted for a diagnostic; the watchdog restarts at most every few minutes.
- **Coarse but safe templates (all from code, never from the path):**
  - under a plainly mounted middleware, a path no route serves records the mount's `<mount>/*`, not `:unknown`;
  - a parameter's regular-expression constraint and the request method are not used to choose a template;
  - a literal segment wins over a parameter even where Express would pick an earlier route;
  - a mounted sub-application records `<mount>/*`;
  - routes added to an already-mounted router after the first request read `:unknown` until the top-level stack changes.
- **A stall that begins while two writes are outstanding:** the new request's start line waits in the queue and is written only after the loop frees, so it may be missing from the file during a main-thread stall. Writes complete in microseconds, so this needs the disk to be slow at the same moment; the finish lines of earlier requests and the rest of the ring still show the moment the server stopped.
- **Existing in-memory trace (`/health?requestStarts=1`):** unchanged and still mounted. The two are independent.
- **Restart:** the `.prev` rename is one rename at boot. A third restart replaces `.prev`, so two process lifetimes are kept.
- **Disk-full or read-only state folder:** the open or write fails, the record turns itself off, and one degradation is noted. The reporter call is wrapped, so a throwing reporter cannot become an uncaught exception inside a response listener.
- **How the failure and the stall are reported (Identity hold 8c3aa6b8):** through `DegradationReporter.noteInMemory`, a new entry point that only adds the event to the reporter's in-memory list. It writes no console line, no `degradations.json` and dispatches nothing. `report()` is not used here because it writes `degradations.json` and a console line synchronously (and under launchd the console is a file), so a report raised on the request path or in a write callback could stall the whole server on the very disk being diagnosed. The event is served by `GET /health/degradations` and the dashboard like any other, and the daily digest raises it as unreported. The cost: the note is not kept across a restart, and it reaches a person through the digest, not as an immediate alert.
- **Fresh file:** every slot is pre-filled with spaces and a newline (not NUL bytes), so `grep` and `cat` read a file with few events as text.
- **Several agents on one machine:** each writes in its own state folder.

## 6. External surfaces

- No new route, no config default, no outbound call.
- A new file in the state folder. It is outside backups' interest (diagnostic) and holds no secret: it holds only route templates written in the code, `:unknown`, or a capability prefix with `:x`. The unit tests cover word-like parameter values, unknown paths, capability paths and queries, and the e2e test proves a query value, a capability credential and an unknown path's text are all absent.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface changes. The operator never reads this file; agents and the stall watcher do.

## 6c. Delight the user (Delight the User standard)

No screen changes.

- Screenshots: no visible change — a diagnostic file in the state folder; nothing a person sees moves.

## 7. Multi-machine posture (Cross-Machine Coherence)

**machine-local by design.** The record describes one machine's own server process: which request that process began and whether it finished. A copy on another machine would describe nothing real there. The pool question ("which machine stalled on what") is answered by reading each machine's own file, as the stall watcher already does per machine.

## 8. Rollback cost

Revert the commit, or set `monitoring.routeStartRecord: false` and restart. The leftover files are 80 KiB each and harmless; nothing reads them.

## Conclusion

A small, always-on, fixed-cost diagnostic that names the route a stalled server was serving and survives the restart that follows. It never affects a request, and it fails off with one report.

## Second-pass review (if required)

**Round 1: independent reviewer subagent, 7 Dec 12:28 PT. Did not concur.** Findings, all fixed:
1. **Blocking.** A 24-character base64url credential (`/mcp/approve/:requestId`, from `randomBytes(18)`) could pass the old length and hex rule and be written. Fix: capability prefixes are never recorded past the prefix, and the word rule is stricter (measured against all 1,009 real segments).
2. The NUL pre-size made `grep` call a fresh file binary. Fix: blank-line pre-fill.
3. Mounted after auth, so refusals, dashboard, mesh and OIDC routes were missed. Fix: mounted second.
4. Event streams read as stalls. Fix: awareness text.
5. Robustness: an overlong non-ASCII line, an unguarded reporter call, no close at stop. Fix: ASCII fixed-slot buffer, try/catch around the reporter, close in `stop()`.

**Round 2: same reviewer, 12:34 PT.** One blocking defect: the unit test's `fs.rmSync` failed `lint-no-direct-destructive`. Fixed by switching to `SafeFsExecutor.safeRmSync`. One gap closed: the middleware recorded `req.originalUrl`, which keeps the host for an absolute-form request and so skipped the prefix match. It now records `req.path`, the parsed path that auth and the router use. The reviewer found no other credential-in-path route, and found that case, trailing-slash, `//`, `/./` and percent-encoding tricks are not gaps. The slot test now exercises the cut-to-fit path directly. With these fixes the reviewer concurs.

**Revision 2 (2026-12-08), for Identity hold 62ae0d55** ("Require allowlisted static route templates and a redacted unknown fallback, with tests for word-like params, unknown paths, capability paths, and queries. Also handle short writes and demonstrate that a state-file stall cannot become a new global HTTP stall"): templates from the route table replace the word rule; `:unknown` is the fallback; writes are asynchronous with at most two outstanding and a bounded queue; short writes are continued; a stuck write is reported once. A fresh non-author review of revision 2 found: one medium (the boot pre-fill was issued beside the first queued line, so the pre-fill could land second and blank it: 10 of 300 measured runs lost a line, and two unit tests failed about 1% of the time). This is fixed: the pre-fill now goes alone and lines follow when it completes, measured at 0 of 300 and 0 of 1,000 with the reviewer's own scripts, and the stall test asserts it. It also found lows: a descriptor left open when a write failed beside another (now closed when the last write returns), and a stall clock reset by the wrong completion (now the oldest outstanding write's own issue time). The rest are recorded above. Identity's secrecy terms were found met: no byte of a request path reaches the file, and Identity's CLEARED line on the exact commit closes the hold.

**Revision 2, Identity's second hold (8c3aa6b8, on tree d71aa035):** "onStall ... calls DegradationReporter.report() ... persistToDisk with synchronous filesystem operations ... A state disk stall can therefore block the next HTTP request ... Use a diagnostic path with no synchronous filesystem I/O ... then prove the real production wiring stays responsive when the state write stalls." Fixed with `noteInMemory` as above. Proved by the e2e test on the production-built server: every state-file write is made to hang, 40 concurrent requests all answer, the stall is noted once in memory, the disk then fails the stuck writes and the record turns off with a second note, and neither `degradations.json`, the restart queue nor the console is written. A unit test shows `noteInMemory` calls no file or console function and dispatches nothing.

## Evidence pointers

- `tests/unit/route-start-record.test.ts`: templates from a real Express route table; word-like parameter values recorded as the template; unknown paths as `:unknown`; capability paths; queries; unreadable templates left out; fixed size through writes and wrap; start/finish pairing; `.prev` kept at boot; overlong lines; ten thousand requests against writes that never complete (two writes issued, bounded queue, loop free, one stall report); short writes continued to the full slot; a zero-byte write and an unmakeable folder turn the record off once; a throwing route table gives `:unknown`.
- `tests/e2e/route-start-record-alive.test.ts`: a server built on the production path writes a real request's start and finish (status 200) to `state/route-starts.log`, readable from the file alone; an auth refusal is recorded by its template; a capability credential, a query value and an unknown path's text are absent and the unknown path reads `:unknown`; the config switch turns it off.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. It is not a self-triggered controller: the record only writes and never acts.
