# Side-Effects Review — The fold-call isolation gate ends a marker-only positive control's launch once its marker exists

**Version / slug:** `fold-call-positive-early-stop`
**Date:** `2026-12-13`
**Author:** `echo`
**Second-pass reviewer:** see the Second-pass review section
**Change class:** no-behaviour-change — test harness only: tests/integration/foldCallIsolationGateHarness.ts ends a marker-only positive control's CLI launch once its marker exists, and leaves every locked-down launch and every capture-server input to run as before, no shipped file changes

This is a Tier 1 change: one test helper, reversible by a revert. No file under `src/` changes.

## Summary of the change

The fold-call isolation gate (three files over `tests/integration/foldCallIsolationGateHarness.ts`) runs the real `claude` CLI twice per home input: today's launch, a POSITIVE control that must show the input taking effect, and the locked-down fold-call launch, a NEGATIVE that must show it does not. The capture server answers every API call with 401, and the CLI retries that call with backoff until the harness's 30 s timeout kills it.

Measured on the Mini (timing-only screen 917, tree d16681b6, 13 Dec 2026): every launch that reached the capture server sent 6 prompt-carrying /v1/messages requests (first at 243-446 ms, last at 17.6-19.1 s) and ended by timeout at 30.1-30.3 s; markers, where observed, appeared at 304-408 ms; one apiKeyHelper positive sent no request to the capture server and also ran to 30.1 s; four launches exited under 0.6 s.

Now `run` takes an optional marker path, given only for today's launch (the POSITIVE control) of the three inputs whose check reads nothing but their own marker file: hooks, apiKeyHelper and plugins (`MARKER_ONLY_INPUTS`). It is polled every 50 ms; once the marker exists, the launch is sent SIGTERM. The 30 s timeout stays as the backstop. `run` resolves from the process's own exit callback, so a stopped launch is gone before the next starts.

env and claudeMd are judged from the shared capture server's request count and captured bodies. A request still in transit from a stopped launch (a queued connection, or one still reading headers) could be counted in the next launch, so those two inputs never stop early and keep their full window (independent reviewer's hold on the first version, tree ac627524). No locked-down launch is ever stopped early, so every negative keeps its full observation window.

By file: settings (hooks, apiKeyHelper) and plugins (plugins) gain the early stop; capture (env, claudeMd) is unchanged.

## Decision-point inventory

- Positive control of a marker-only input whose marker exists: stop the launch (new). The assertion it feeds reads the same marker afterwards, and it already exists.
- Positive control of env or claudeMd: unchanged, full window.
- Positive control not fired: unchanged, the launch runs to its own end or 30 s, and the test fails as before.
- Locked-down launch: unchanged.

## 1. Over-block

None: no check is added or tightened.

## 2. Under-block

The positive assertion is checked only after its marker already exists, which is what stopped it, so it cannot pass more easily. Every negative runs its full window as before. A stopped positive can leave a request in transit to the capture server, but only env and claudeMd read the server, and they are never stopped; settings and plugins read only their marker files, and the marker is removed before the locked-down launch exactly as before. The claudeMd negative still requires its own captured request.

Known residual (kept by the reviewer): if a stopped CLI had already started a second hook or apiKeyHelper run that touches the marker after the reset, the locked-down launch reads a leak and the test fails red. It can never pass falsely.

## 3. Level-of-abstraction fit

Inside the harness's own `run`; the CLI, its flags and the checks are unchanged.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: test harness only; no signal or authority changes.

## 4b. Judgment-point check

None added.

## 5. Interactions

The three fold-call files share this harness; each file gets its own server and counters.

## 6. External surfaces

The apiKeyHelper positive, which sends its call outside the capture server, now ends once its helper has run instead of retrying for 30 s.

## 7. Multi-machine posture

Identical on every machine that has the CLI; without it the gate is skipped as before.

## 8. Rollback cost

Revert the commit, or drop the `h.fired` argument from the positive call.

## Evidence

Studio run 9e1a4e7d (13 Dec 00:13 PST): capture 91.7 s and the plugin file 62.6 s. Screen 917 (above) shows four positive launches (plugins, apiKeyHelper, env, claudeMd) running to the 30 s timeout. Measured on the Mac Mini (screens 943 base 5be3008f and 944 this car, both green, all cases passed): settings file 31.4 s to 1.9 s (apiKeyHelper 30.5 to 1.1), plain gate file 61.0 s to 31.7 s (plugins 61.0 to 31.7), capture file 91.4 s to 91.3 s (env and claudeMd keep their full window, as designed). About 59 file-seconds saved across the three files. Narrow tsc green (Mini run 944).

## Seen before

Searched: fold-call isolation gate slow | early stop of fold-call launches (small-failures handoffs and plan, 2026-12-13)
Found: 2026-12-13 early-stop tree 159f88c7, held by Throughput (one second of quiet cannot prove a delayed marker or body is done); 2026-12-13 timing-only tree d16681b6 and screen 917; 2026-12-13 tree ac627524 (positive stop for every input), held by Throughput for capture-server attribution
Differs: this stops only the positive control of an input judged by its own marker file, never a negative and never an input read from the capture server.

## Second-pass review

**Reviewer:** Increasing Throughput, an independent session that wrote none of this change, 13 Dec 2026 07:08 PT: CONCUR for screening on tree de03bbdf over 5be3008f (source review): only the three marker positives can end early, the shared-capture inputs and every locked-down launch keep the full window, exit clears the timer and there is no extra drain; the possible second marker would fail visibly. An earlier version (tree ac627524) was held by the same reviewer for capture-server attribution.
