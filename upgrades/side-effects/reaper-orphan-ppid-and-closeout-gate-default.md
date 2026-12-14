# Side-Effects Review — the MCP reaper spares tools of live sessions outside tmux, and the closeout liveness gate is on for every agent

**Version / slug:** `reaper-orphan-ppid-and-closeout-gate-default`
**Date:** `2026-12-13`
**Author:** `Gap Fixes Go Live (echo)`
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: observed: the MCP process reaper treated any old tool process with no tmux ancestor as an orphan and killed it, including the tools of a live Claude session started from the desktop app or a plain terminal; and the SessionReaper closeout liveness gate, which only ever withholds a kill of the live local session over a stale or unverified ownership record, was off by default outside development agents — surface: McpProcessReaper orphan rule and the sessionReaper.closeoutLivenessGate default

## Summary of the change

These are items 4 and 7 of the 8 Dec gap-fix fixes car. That car was built and reviewed but never landed, so they are rebuilt here on current main, as one small car that only narrows when something is killed.

- `src/monitoring/McpProcessReaper.ts` `classifyMcpProcess`: with no tmux ancestor, a process is an orphan only when it was re-parented to PID 1 (its parent is gone). A process whose parent is still alive is kept, with the reason `no-tmux-live-parent`. A re-parented process is still reaped when old, exactly as before.
- `src/config/ConfigDefaults.ts`: `monitoring.sessionReaper.closeoutLivenessGate: true` for every agent. New agents get it at init, and existing agents through the config migration (it only adds a missing field, so an explicit `false` stays). `src/core/devGatedFeatures.ts`: its development-only entry is removed. Otherwise the wiring test that requires every listed gate to resolve dark on the fleet would fail. `lint-dev-agent-dark-gate` is clean.
- Tests:
  - `tests/unit/mcp-process-reaper.test.ts` covers the case it now spares: an old process whose parent PID is 5000 is kept, as `no-tmux-live-parent`. It also covers the cases it must still kill: an old process with parent PID 1 is reaped, and a young one is kept as too young.
  - `tests/unit/ConfigDefaults.test.ts` checks that the gate is true at init and through migration.
  - The closeout gate's own kill-and-withhold behaviour is unchanged and stays covered by its existing tests; this car changes only its default.

## Seen before

Searched: mcp reaper kills tools of live session outside tmux | closeout liveness gate default off | session reaper kills live session after transfer (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-13 ruling the Chief ruling log (recheck: the 8 Dec fixes car never landed); 2026-06-06 memory finding_resource_reapers_disabled_fleetwide.md (sessionReaper and mcpProcessReaper were disabled fleet-wide, the root of chronic overload); 2026-06-27 chat a conversation (a work-tree disk reaper fix); 2026-12-13 ruling the Chief ruling log (unrelated)
Differs: the 13 Dec recheck is what found these items missing; this is the rebuild it asked for. The June note is about turning the reapers on. This change makes them safer once they are on: it narrows two kill paths, and it does not change whether the reapers run. The disk reaper fix is a different reaper.

## Decision-point inventory

- MCP reaper orphan rule: an invariant (a process with a live parent is owned), checked from the process table's parent PID. It only adds a keep.
- Closeout liveness gate default: the gate can only withhold a kill. Turning it on by default never adds a kill.

## 1. Over-block

The reaper keeps an old tool process whose parent is alive but is not a session. That could be a leaked process under some other long-lived parent. Its parent still holds it, and it is reaped once that parent exits and it is re-parented to PID 1. The cost is memory held a little longer, against a killed tool in a working session.

## 2. Under-block

Unchanged for real orphans (parent PID 1) and for stale instar tmux sessions.

On Linux, a user systemd subreaper can adopt orphans with a parent other than PID 1. There the reaper now keeps orphans it used to reap. That is a leak, never a wrong kill, and the reaper ships off.

## 3. Level of abstraction

Both are at the decision site: the classifier for the reaper, and the default for the gate.

## 4. Signal vs authority

Both narrow an existing kill authority; neither adds one.

## 5. Interactions

The closeout gate composes with stand-down. server.ts already warns when stand-down resolves on and the gate resolves off; with this default that warning stops firing for fleet agents. No other reader of the gate exists (server.ts wiring only).

## 6. External surfaces

None visible to people. Fewer killed processes.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface changes.

## 6c. Delight the user (Delight the User standard)

No page, text or layout changes, so there are no screenshots. A desktop-app session no longer loses its tools to the reaper.

## 7. Multi-machine posture

Machine-local by design: each machine reaps its own processes and closes out its own sessions. The rules are identical on every machine.

## 8. Rollback cost

One revert. For the gate alone, set `monitoring.sessionReaper.closeoutLivenessGate: false`. No data migration.

**Group screen 1024 (13 Dec 2026 14:51 PT) was red on one test-only cause, fixed:** tests/unit/lint-dev-agent-dark-gate.test.ts Assertion C (e) holds a hand-written map of ConfigDefaults line numbers. This change inserts three lines (the `closeoutLivenessGate: true` default and its comment) after sessionReaper's `dryRun` at line 434, so the 25 rows below it now read +3. The map is updated with a comment, as the test does for every earlier insert. The map and ConfigDefaults are identical on df5f97c4 and on main d76369d0, so the shift holds on main. No source changed.

## Second-pass review

**Reviewer:** Small Failures, an independent session that wrote none of this change, 13 Dec 2026 12:36 PT: CONCUR from source on car B items 4 and 7 after removal of the stray src/core/devGatedFeatures.ts.orig (a patch leftover it found in the first tree, f2cde79c). Item 4 keeps a no-tmux process unless ppid is 1, then applies the same age rule; the three tests cover keep (live parent), reap (ppid 1, old) and keep (ppid 1, young). Item 7: the gate only withholds kills, and the migration adds the field only where it is missing. The Linux subreaper note is recorded under Under-block.
