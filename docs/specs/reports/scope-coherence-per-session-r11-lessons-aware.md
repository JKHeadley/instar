# Lessons-aware review, round 11: scope-coherence-per-session

Reviewer: lessons-aware (independent subagent, read-only). Spec: `docs/specs/scope-coherence-per-session.md` (round-11 revision). Source read at worktree HEAD `8a913a6197`.

Foundation checked this round: `src/core/MachineIdentity.ts`. Its registry entries are retired by a `revokedAt` stamp and stay listed. `isRegistryEntryActive()` at line 150 exists because trusting presence or `status` alone kept a removed machine in the list (instar#2122).

## Round-10 findings: status

| R10 | Title | Status |
|---|---|---|
| F1 | Old-version peer shape in the pool merge | **Resolved.** A peer answer is accepted only in the documented v2 shape; anything else shows as "unknown (older version)", with a test. |
| F2 | Machine id used as a folder name without a check | **Resolved.** The id must match `^[A-Za-z0-9_-]{1,64}$`. A failing or unreadable id makes the hooks skip rather than split a count. A test covers `../x`. Sweeps also check entries with `lstat`, skip symlinks, and delete only exact name shapes. |
| F3 | Sweep sentence contradicted the peer rule | **Resolved.** Item 7 and the posture section now agree. Age sweeps run only on the owning machine, and a peer's directory is removed only on confirmed retirement. |

---

### F1: "Confirmed retirement" is defined as "no longer in the registry", but retired machines stay in the registry

- **Severity:** low
- **Class:** PRECISION
- **Index reference:** P20 (verify the state, not its symbol; absence is not the alarm, and unknown fails toward least harm)
- **Source doc cited by the index:** `docs/specs/blindspot-class-symbol-vs-state.md`
- **Spec section that triggers the finding:** Posture: "A departed machine's directory is removed only on confirmed retirement: when that machine id is no longer in the pool's machine registry".
- **What contradicts/ignores the lesson:** The rule fails in both directions.
  - A revoked machine usually stays in the registry with `revokedAt` set (`MachineIdentity.ts:144-151`). A presence test would never treat it as retired, so its directory stays forever. It's small, but it is never cleaned.
  - The opposite misread is worse. A missing or unreadable registry (an unpaired install with synced-in folders, or a read failure) makes every peer look "not in the registry". The sweep would then remove live peers' folders. That is the absence-means-alarm pattern P20 names. The harm is only delayed nudges, but the spec calls this removal "confirmed".
  - `local/` has no machine id, so the rule doesn't say what happens to it on a peer.
- **Required resolution:** Define retirement in the posture section as follows.
  - The registry was read successfully.
  - The id is either absent from it, or present with `isRegistryEntryActive(entry) === false`.
  - A missing or unreadable registry means no peer directory is removed.
  - `local/` is never removed by the retirement rule.
  - Tests: a revoked entry triggers removal, and an unreadable registry removes nothing.
- **If deferral acceptable, gate:** n/a.

### F2: An unreadable identity file switches the counter off for the whole machine without any signal

- **Severity:** low
- **Class:** PRECISION
- **Index reference:** P20 (unknown fails toward least harm), with the "never silently degrade" feedback lesson
- **Source doc cited by the index:** agent memory `feedback_heuristic_fallback_last_resort_never_silent.md`
- **Spec section that triggers the finding:** Posture: "A file that exists but can't be read, or an id that fails the pattern, means the hooks skip writing".
- **What contradicts/ignores the lesson:**
  - Skipping is the right direction: no nudge rather than a split or false count.
  - But nothing records that every session on the machine has lost its counter. The operator-only summary would simply show no sessions, which can't be told apart from "nothing edited".
- **Required resolution:** Have the server's resolver report its own outcome in the summary, for example `resolver: "ok" | "local" | "identity-unreadable" | "identity-invalid"`, so the state is visible on read. That needs no new notification and no change to the hooks.
- **If deferral acceptable, gate:** n/a.

---

## Fixed-limit contest

No change. The age-based peer sweep (7 days) was replaced by registry-based retirement, which is not a limit. Every other limit was accepted in earlier rounds.

## Experience fit

Unchanged. Claude sessions get correct per-session nudges, and the start-up reset works on single-machine and paired installs. Codex sessions go quiet, with a tracked follow-up due for review on 6 Dec. There is no approval or trust surface.

## Benefit and documents (P25, P26)

The walls are cheap and the per-session benefit survives them. The ELI16 is accurate and stands on its own.

SUMMARY: 0 critical, 0 high, 0 medium, 2 low findings. Convergence-blocking: N (both PRECISION; nothing DESIGN-class remains from this lens).
