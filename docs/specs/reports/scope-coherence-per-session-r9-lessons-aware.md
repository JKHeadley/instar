# Lessons-aware review, round 9: scope-coherence-per-session

Reviewer: lessons-aware (independent subagent, read-only). Spec: `docs/specs/scope-coherence-per-session.md` (round-9 revision). Source read at worktree HEAD `8a913a6197`.

Foundation checked this round: `src/core/MachineIdentity.ts` (where machine identity lives: `.instar/machine/identity.json`), `src/commands/init.ts:1248-1258` (`.gitignore` excludes both `.instar/state/` and `.instar/machine/`), plus the files from earlier rounds.

## Round-8 findings: status

| R8 | Title | Status |
|---|---|---|
| F1 | The posture said "unified" but the files are machine-local | **Resolved in substance.** "Unified" is gone. The spec now states that each machine sees only its own sessions, that the summary says `scope: "machine"`, and that a moved session starts from zero. The posture *name* chosen still names a mechanism that isn't there: see R9-F2 (low). |
| F2 | Costs on a synced install not named | **Resolved, subject to R9-F1.** Files carry a `machineId`; sweeps age, count and remove only their own machine's sessions; peer files never count toward the local 1,000; the churn is noted. |

---

### F1: The `machineId` stamp has no defined source and no rule for when it's missing, so a machine can 409 its own reset

- **Severity:** medium
- **Class:** DESIGN
- **Index reference:** Q4 (a claim whose carrier does not exist); P20 (resolve evidence where it really lives; missing evidence means unknown, failing toward least harm)
- **Source doc cited by the index:** `docs/specs/blindspot-class-symbol-vs-state.md`
- **Spec section that triggers the finding:** item 7, "Both routes act only on files stamped with this machine's `machineId`, or create new ones stamped with it. A reset or record naming a session whose file carries another machine's id gets 409". Posture: "each collector file records `machineId`". Tests: "A sweep skips files stamped with another machine's `machineId`".
- **What contradicts/ignores the lesson:**
  - Two writers stamp the field: the generated collector hook, which creates the file, and the server, which compares the stamp on `reset` and `record` and in the sweep. The spec doesn't say where either gets the value.
  - Machine identity lives in `.instar/machine/identity.json` (`MachineIdentity.identityPath`). That file exists only after pairing (`init`/`join`). A single-machine install, the common case, may have none.
  - If the hook stamps nothing, or a different form of the id (for example a fallback such as the hostname), while the server compares against `MachineIdentity`'s id, the session-start reset of the machine's *own* file returns 409. The reset this change exists to repair would silently fail again, and its curl discards the response.
  - The sweep has the mirror problem: files with no stamp, or a stamp that doesn't match, would never be swept, so the 1,000 target would stop holding.
  - The checkpoint file isn't stamped. Its ownership follows its collector file, and the spec doesn't say so.
- **Required resolution:** In item 7 and the posture section, define one rule, from the shared module, used by hooks and server alike.
  - **Source:** the `machineId` field of `.instar/machine/identity.json`, read the same way by the generated hook (a plain JSON read) and the server.
  - **When absent:** no identity file means a single-machine install. Omit the field, treat an unstamped file as this machine's, and send no 409.
  - **When present:** return 409, and skip in the sweep, only when the stamp is *present and different* from this machine's id.
  - **The checkpoint file:** its ownership follows its collector file.
  - **Tests:** a reset on an install with no identity file succeeds. A hook-created file and a server reset on a paired machine agree, so there is no 409. An unstamped file is swept.
- **If deferral acceptable, gate:** n/a.

### F2: "Proxied-on-read" names a proxy that doesn't exist

- **Severity:** low
- **Class:** PRECISION (the behaviour statements are accurate; only the posture label is off)
- **Index reference:** P21 (the three postures); P20 (label vs state)
- **Source doc cited by the index:** P21 entry
- **Spec section that triggers the finding:** Posture: "**Proxied-on-read, with only the writing machine ever reading.**" Frontloaded Decision 4.
- **What contradicts/ignores the lesson:**
  - In P21's vocabulary, proxied-on-read means a read from another machine is forwarded to the machine that holds the state.
  - Here nothing forwards. `GET /scope-coherence` answers with `scope: "machine"`, and a `sessionId` lookup on another machine finds nothing.
  - The spec's own description ("only the writing machine ever reads") is accurate, and the cost is nil, so this won't mislead anyone about effects. Only the label is wrong.
- **Required resolution:** Pick one.
  - Make the label true cheaply: add `?scope=pool` to `GET /scope-coherence` using the existing pool-read pattern that `/sessions` and `/jobs` already use, merging each machine's per-machine summary.
  - Or describe the posture by what it is, "per-session state read only on the machine running the session", with the reason already given (the only reader is that session's own hooks) and without the P21 term.
- **If deferral acceptable, gate:** n/a.

---

## Fixed-limit contest

No change from round 8. All limits are accepted with stated or evidenced bases. The 1,000-session target is now counted per machine, which fits its measured per-machine basis (836 on one agent home).

## Experience fit

Unchanged. Claude sessions get correct per-session nudges, and the 5-minute minimum age works again. Codex sessions go quiet, with a tracked follow-up due for review on 6 Dec. There is no approval or trust surface. F1 matters for the experience: if the stamps don't match, the start-up reset fails silently again, which is the same failure class as the original.

## Benefit and documents (P25, P26)

The walls are cheap and the per-session benefit survives them. The ELI16 is accurate and stands on its own.

SUMMARY: 0 critical, 0 high, 1 medium, 1 low findings. Convergence-blocking: N by severity. R9-F1 is DESIGN-class and should be settled in the spec before the build.
