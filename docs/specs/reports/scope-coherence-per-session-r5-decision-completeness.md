# R5 — Decision-completeness review: scope-coherence-per-session

Reviewed the rewritten spec against origin/main 8a913a6197 in this worktree. Read-only; no tests run.

**Verdict: SERIOUS ISSUES** (two DESIGN findings; both small to settle)

Counts: `frontloaded-decisions: 4`, `cheap-tags: 0`, `contested-then-cleared: 1` (sweep and size limits), `contested-rejected: 0`, `open-user-decisions: 0`

## Round-4 findings

| R4 | Status |
|----|--------|
| 1 Codex order from a harness that doesn't exist | **Resolved for spawned Codex.** `codexSpawn.ts:779` sets `INSTAR_SESSION_ID`, and the resolver now reads it first. Hand-started Codex still has a small residue: see finding 3. |
| 2 Unauthenticated reset | **Resolved.** The problem statement is restated, the reset sends the bearer, and a test pins the 401. |
| 3 Legacy hook keyed on a different id | **Resolved.** Every hook uses one order, and the legacy hook reads stdin. |
| 4 Line caps switching the check off | **Resolved.** There are no logs or line caps any more. |
| 5 Standby guard classification | **Not resolved.** The spec now states a posture, but the mechanism it names is wrong: see finding 2. |
| 6 Side-effects inventory | **Resolved.** The tests and `builtin-manifest.json` are listed. |
| 7 Where the sweep timestamp lives | **Resolved.** It is kept in memory, and a restart triggers one sweep. |
| 8 Chief of Staff commitment | **Resolved.** It was reported on 29 Nov (message 9d238e72). |

## Findings

1. **DESIGN: Codex reads of design documents are never counted (§4).** Codex has no `Read` or `Skill` tool. It reads files through `exec_command` (`cat`, `sed -n`, `rg`), and `cat ` is on the read-only prefix list, so a spec read counts as neither work nor a scope check. On Codex the count can only rise. After 20 actions the nudge fires every 30 minutes, however often the session re-reads its plan. That is a false nudge, which the spec's whole basis says must not happen. Separately, `exec_command` carries its command in `tool_input.cmd`, not `command` (`installCodexHooks.ts` around line 103). If the collector reads `command`, Codex shell work is never counted at all. Fix: frontload the Codex mapping. A read command (`cat`/`sed -n`/`head`/`rg`) whose path argument matches the scope-document patterns counts as a scope read, and the collector reads `cmd` as well as `command`. Add both cases to the generated-hook tests.

2. **DESIGN: the multi-machine mechanism named in the spec doesn't exist in that form (Multi-machine posture, §7).** `tests/fixtures/write-surface-inventory.json` is a TODO-classify list of routes, not directories. It has no class field, and its ratchet (`write-domain-conformance-ratchet.test.ts`) only lets it shrink. Routes are classified in `src/core/WriteDomainRegistry.ts`, and there `machine-local` and `session-scoped` are separate domains (line 27). A `machine-local` entry must carry a convergence story (I9), while a `session-scoped` one is resolved through session to topic ownership (`WriteAdmission.evaluate`). That resolution likely can't resolve a raw Claude `session_id` that isn't an instar session. "Session-scoped, machine-local" makes the builder choose. Fix: frontload one domain for `POST /scope-coherence/record` and `/reset` in `WriteDomainRegistry`, and remove them from the inventory. Recommended: `machine-local`, with the story "per-session nudge state; loss means a later nudge only". Also say which id the guard scope uses, raw or hashed.

3. **PRECISION: hand-started Codex depends on a payload test nobody has defined (§2, Open questions).** No existing harness captures live payloads (round 4). Fix: frontload "not tracked" as the build default, and make the stability capture an optional later upgrade.

4. **PRECISION: §8 sends `{"sessionId": <id>}` without saying the id comes from the shared resolver** (`INSTAR_SESSION_ID` first). It must match the collector's key.

5. **PRECISION, fixed limits.** The 48-hour, 200-file and 2 KB limits are stated with a safe-direction basis. A lost count means a later nudge, never a false one, and none of these limits touches the non-cheap list. Cleared. The 1-hour tmp age, the 256-character `sessionId`, the 7-day legacy deletion and the 200-file GET cap have no stated basis. I found no legitimate counterexample (Claude and instar ids are about 36 characters), so add a one-line basis for each. The thresholds 20/30/5/10 are pre-existing and unchanged.
