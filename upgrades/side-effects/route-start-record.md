# Side-Effects Review — route-start record: which request began, readable from outside the server

**Version / slug:** `route-start-record`
**Date:** `2026-12-07`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `independent subagent (see Second-pass review)`

## Summary of the change

- New `src/monitoring/RouteStartRecord.ts`. At boot it renames the previous `state/route-starts.log` to `route-starts.log.prev`, opens a new file once, and pre-sizes it to 512 slots of 160 bytes (80 KiB). Each request start (`S`) and finish (`F`) is one `fs.writeSync` of one fixed-width line at `slot * 160`. Slots wrap, so the file never grows or shrinks and there is no folder listing, stat or rename on the request path.
- Each line holds a rising event number, the request number, wall time (ISO), the pid, and either the route pattern or the status (or `closed`) plus elapsed milliseconds. No header, body or query is recorded.
- **The route pattern** is method + path, lower-cased, query dropped:
  - **Capability pages** (the pre-auth pages whose path segment is the credential: `PRE_AUTH_PAGE_PREFIXES` from middleware.ts, that is `/mcp/approve/`, `/memory-privacy/fix/`, `/secrets/drop/`, plus `/view/`): everything after the prefix is written as `:x` without being looked at. This is the secrecy boundary.
  - **Everywhere else**, a segment is kept only if it reads as a route word; anything else becomes `:n` (digits) or `:x`. Every one of the 1,009 literal segments in `src/server/*.ts` route registrations passes, while UUIDs, hex ids, emails and most random base64url ids are collapsed. This is a readability rule, not a secrecy boundary: a short random id that looks like words can survive, lower-cased. Authenticated routes' ids are not credentials.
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

- **Cost on the request path:** two small `pwrite` calls per request (start and finish), each 160 bytes to a page-cached file. That is microseconds, far below one directory listing. No fsync: page-cache durability is enough, because a process crash keeps the page cache. Only a machine crash loses the last few writes, and the M5/Laptop stalls were process stalls.
- **Existing in-memory trace (`/health?requestStarts=1`):** unchanged and still mounted. The two are independent.
- **Restart:** the `.prev` rename is one rename at boot. A third restart replaces `.prev`, so two process lifetimes are kept.
- **Disk-full or read-only state folder:** the open or write fails, the record turns itself off, and one degradation is reported. The reporter call is wrapped, so a throwing reporter cannot become an uncaught exception inside a response listener.
- **Fresh file:** every slot is pre-filled with spaces and a newline (not NUL bytes), so `grep` and `cat` read a file with few events as text.
- **Several agents on one machine:** each writes in its own state folder.

## 6. External surfaces

- No new route, no config default, no outbound call.
- A new file in the state folder. It is outside backups' interest (diagnostic) and holds no secret: paths are reduced to patterns before writing, and the e2e test proves a query value is absent.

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

## Evidence pointers

- `tests/unit/route-start-record.test.ts`: route patterns; fixed size kept through writes and wrap; start/finish pairing and unfinished detection; `.prev` kept at boot; a failed open or write turns the record off without throwing.
- `tests/e2e/route-start-record-alive.test.ts`: a server built on the production path writes a real request's start and finish (status 200) to `state/route-starts.log`, readable from the file alone; the query value is absent; the config switch turns it off.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. It is not a self-triggered controller: the record only writes and never acts.
