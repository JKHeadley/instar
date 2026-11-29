# Side-Effects Review — Rejected async routes answer 500 instead of crashing the server

**Version / slug:** `async-route-rejection`
**Date:** `2026-11-29`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer subagent (see the Second-pass review section)`

## Summary of the change

Express 4 catches only synchronous throws from a route handler. An async handler that throws returns a rejected promise nobody awaits, which reached the process-level `unhandledRejection` handler, whose policy (`src/core/uncaughtExceptionPolicy.ts`) crashes on unknown errors. On 2026-11-29 at 17:11:28Z a POST /sessions/spawn with no parsed body did that on the Mac Studio, which restarted.

Files:
- `src/server/asyncRouteErrors.ts` (new): patches Express 4's `Layer.prototype.handle_request` once (idempotent) with an equivalent that keeps its two existing behaviors (skip error-handling middleware on the normal path, pass a synchronous throw to `next`) and adds one: a returned promise that rejects is passed to `next(err)`. An empty rejection reason becomes an Error, because `next()` with no argument would continue routing.
- `src/server/AgentServer.ts`: calls `installAsyncRouteErrorForwarding()` just before `express()` is created.
- `src/server/routes.ts`: POST /sessions/spawn refuses a missing, non-object or array body with 400 before destructuring it.
- `tests/unit/async-route-rejection.test.ts` (new).

## Decision-point inventory

- `POST /sessions/spawn` body validation — modify — a request without a JSON object body is refused with 400 (it used to throw).
- Process-level crash policy — pass-through — unchanged; it simply no longer receives route-handler rejections.

---

## 1. Over-block

The spawn route now refuses a body that is not a plain object. Every legitimate caller sends a JSON object with `name` and `prompt`; an array or a missing body could never have spawned a session (the destructure threw or the required-field check refused it). No legitimate input is newly refused.

---

## 2. Under-block

- A handler that starts work without awaiting it (a floating promise inside the handler, not its return value) can still produce an unhandled rejection. That is outside the request's promise and stays under the process-level policy, as before.
- A rejection that happens after the handler already answered is logged by `errorHandler` as "Error after response was already sent" and does not change the answer; the error is not lost.
- Express 4 router `param` callbacks and `app.param` are not routed through `handle_request`; there is no `.param(` use in `src`.
- An async *error-handling* middleware that rejects is still unhandled: `Layer.handle_error` is not patched. None exists today; `errorHandler` is synchronous.
- A handler that calls `next()` and then rejects reaches the error handler while a later handler may still be working. If nothing was sent yet, `errorHandler` answers 500 and a later `json`/`send` is dropped by `duplicateResponseGuard`; a later streamed `res.write`/`res.end` is not covered by that guard. Express 5 behaves the same way, and before this change the same case crashed the process. The one async handler that does real work before calling `next` (`telegramOriginRoutes.ts`) wraps its body in try/catch, so its promise never rejects.

---

## 3. Level-of-abstraction fit

This is the right layer. About 75 handlers destructure `req.body` the same way, across 65 routers; guarding each would be a willpower fix. Express's own request layer is the single place every handler runs, and Express 5 made exactly this behavior native. The existing `errorHandler` in `middleware.ts` remains the one place that turns an error into a response (500, no internal detail, storage errors named).

---

## 4. Signal vs authority compliance

No new authority and no detector. The change routes an error to the existing error handler instead of the process exit path. It decides nothing about any request's content.

## 4b. Judgment-point check

No competing-signals decision point is added. The spawn body check is an invariant (a body is a JSON object or it is not).

---

## 5. Interactions

- `errorHandler` (middleware.ts) already handles committed responses, body-parse errors (400/413) and storage errors; forwarded errors flow through it unchanged.
- `closeUnreadBodyOnError`, `requestTimeout` and `duplicateResponseGuard` see the same `next(err)` they would for a synchronous throw. The one difference is timing: a rejection can arrive after the handler already called `next()`, covered in section 2.
- `handleProcessLevelError` keeps the crash-on-unknown default for everything outside a request (timers, background loops, floating promises).
- The patch is global to the Express 4 copy the server uses. Every route module imports `Router` from that copy and shares its `Layer`, so all of them are covered, including routers created before the install (the prototype is shared). A nested Express 5 copy under `@modelcontextprotocol/sdk` is used by no app or router in `src`, and Express 5 forwards rejections natively anyway. The forwarding is installed before `express()` is called, before any route is mounted.

---

## 6. External surfaces

- A request that used to crash the server now gets HTTP 500 `{"error":"Internal server error"}`; the spawn route's case gets 400. No other response changes.
- Other agents and machines see fewer server restarts. Nothing they send is handled differently on a success path.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by nature, not a feature surface: it is how each machine's own server process handles a failing request. Every machine runs the same code, so the behavior is the same pool-wide. It emits no notices, holds no durable state, and generates no URLs. No status surface changes.

---

## 8. Rollback cost

Pure code change. Revert and ship a patch: no persistent state, no migration, no agent repair. During a rollback window the old crash-on-rejection behavior returns.

---

## Conclusion

The change closes the class of crash the Studio hit at 09:11 PT, at the one layer every handler shares, and fixes the specific spawn route so it answers a clear 400. The tests reproduce the crash path: without the forwarding, 3 of the 9 cases fail; with it, all 9 pass. Clear to ship after the second-pass review.

---

## Second-pass review (if required)

**Reviewer:** independent general-purpose reviewer subagent (fresh context, read the diff and the Express 4 source), 2026-11-29 09:29 PT.

**Verdict:** Concur with the review.

Its findings and how each was handled:
- The patch keeps Express 4's `handle_request` behavior exactly and adds only the rejection forwarding. Both `Router.handle` and `Route.dispatch` go through it, and every router in `src` shares the one Express 4 `Layer`. No change needed.
- A nested Express 5 copy under `@modelcontextprotocol/sdk` builds no app or router in `src`. Added to section 5.
- The call-`next()`-then-reject case, and the fact that streamed `res.write` responses are outside `duplicateResponseGuard`, were added to section 2, with the evidence that the one such handler never rejects.
- `Layer.handle_error` is not patched, so an async error middleware that rejects is still unhandled; none exists. Added to section 2.
- Test gaps: tests now cover the call-`next()`-then-reject case, the shared prototype (a router built before the install is covered), and that `AgentServer` installs the forwarding before it creates its app. 12 of 12 pass.
