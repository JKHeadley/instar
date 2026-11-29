# Side-Effects Review — Six more peer calls honour the operator's https allowlist

**Version / slug:** `peer-allowlist-consistency`
**Date:** `2026-11-29`
**Author:** `echo (Telegram Parity, Chief of Staff aa622bc1, CMT-099)`
**Second-pass reviewer:** `independent read-only reviewer subagent (see the Second-pass review section)`

## Summary of the change

Tier 1. A consistency change with no new behaviour, no new route and no new config key. Six peer checks called the credential URL guard without the operator's extra trusted https hosts (`multiMachine.peerUrlAllowlist`), while most peer calls already pass it. They now pass it. The Chief of Staff asked for all six in one small PR (aa622bc1): "the allowlist is operator-configured, so honouring it everywhere is consistency, not new exposure."

- `src/core/JobCoverageMonitor.ts`, `src/core/JobPortableSync.ts`: option `peerUrlAllowlist?: () => readonly string[] | undefined`, passed to the guard at the existing peer check.
- `src/core/attribution/peerFanout.ts`, `src/core/attribution/attributionRuntime.ts`: dependency `peerUrlAllowlist`, read once per fan-out and forwarded by the runtime.
- `src/server/jobTriageRoutes.ts` (`createJobTriagePoolFetcher`): dependency `peerUrlAllowlist`.
- `src/server/machineMaintenancePool.ts` (`fetchMaintenancePool`): dependency `peerUrlAllowlist`.
- `src/server/DesktopPeerUrlGate.ts`: optional third parameter `extraHosts`; `src/server/desktopPeerRopeFetch.ts` passes `peerUrlAllowlist` to its default gate; `src/server/DesktopMeshBroker.ts` forwards it.
- Wiring: `src/server/routes.ts` (job portable sync, job coverage, maintenance pool) and `src/server/AgentServer.ts` (job triage, desktop broker, both desktop calls, attribution) pass the live config value, the same expression the other callers use.

## Decision-point inventory

- Credential URL guard at six peer calls — **pass-through** — the existing guard, now given the operator list that most other callers already pass.

---

## 1. Over-block

None. The change can only admit more URLs, never refuse one that was admitted.

## 2. Under-block

- The shared dial helper's fallback ropes (`poolPeerFetch` `defaultAdmit`) still use the strict default on purpose, as its comment documents; only the selected rope gains the list. So for triage and machine care, a backup address on an operator-listed host is not tried as a fallback. That is intended and unchanged; widening fallbacks would be its own reviewed change.
- The two remaining graph callers belong to PR 4129 and are not touched here.

## 3. Level-of-abstraction fit

The guard stays the single credential check; each caller only hands it the operator list at the point where it already calls the guard. No new layer.

## 4. Signal vs authority compliance

Reference: docs/signal-vs-authority.md. The guard's suffix check remains the invariant authority for credential egress, unchanged. The list it reads is operator-configured; no agent-written value gains authority.

## 4b. Judgment-point check (Judgment Within Floors standard)

No new heuristic. Not a competing-signals decision point.

## 5. Interactions

- Every changed caller still sends only to peers from the machine registry (the resolved peer list or the registry roster). The allowlist widens which of those peers' https addresses may carry the bearer; it never adds a destination. The reviewer was asked to confirm this for each call site.
- Desktop: the gate's tailnet proof path is unchanged; the list only applies to its ordinary https check.

## 6. External surfaces

No route, response shape or message changes. An agent whose machines are reachable only through an operator-listed https host now sees those machines in job coverage, portable job sync, attribution traces, job triage pool reads, machine care pool reads and remote desktop, instead of a url-refused or url-rejected row.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Not applicable: no operator surface file changes.

## 6c. Delight the user (Delight the User standard)

Not applicable: no screen changes.

## 7. Multi-machine posture (Cross-Machine Coherence)

Each machine reads its own config value live, exactly as the existing callers do. No replicated state. **Status surfaces:** none new or changed.

## 8. Rollback cost

Revert the commit; each caller returns to the strict default. No state to clean up.

## Conclusion

Safe to ship. It makes six callers match the rest; an agent without an allowlist sees no change.

## Second-pass review (if required)

**Reviewer:** an independent general-purpose reviewer subagent (code-only read of the staged tree at base e25f4a456).
**Independent read of the artifact: concur.**

It confirmed with file:line that every changed check filters only peers taken from the machine registry (resolvePeerUrls, or the active registry roster for portable sync), so the list never adds a destination; that each of the six has exactly one production construction site and all read the config live; that passing undefined keeps the desktop gate's default tailnet proof; and that an agent with no list sees no change. Two non-blocking test concerns, both fixed: job coverage and portable sync are now proven by behaviour (each gets past the URL check with the list and is refused without it), and the wiring check now requires the `peerUrlAllowlist:` property itself at an anchor that appears once. A mutation check (the coverage change reverted) is recorded under Evidence pointers.

## Evidence pointers

- Unit: `tests/unit/peer-allowlist-consistency.test.ts` (each seam admits an allowed https peer and still refuses it without the list; production wiring at every construction site), plus the existing files for each module.
- Mutation check, 2026-11-29: with the JobCoverageMonitor change reverted, the coverage behaviour test and its wiring test both fail (`expected 'url-refused' to be 'identity-unverifiable'`); restored byte-exact afterwards.
- 92/92 across the new file and the existing module files; type check clean; no-silent-fallbacks and feature-ladders-coverage pass.

## Class-Closure Declaration (display-only mirror)

Not a fix to an agent-authored artifact; no class closure required.
