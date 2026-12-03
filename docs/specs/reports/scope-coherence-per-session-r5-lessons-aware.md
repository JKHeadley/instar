# Lessons-aware review, round 5: scope-coherence-per-session

Reviewer: lessons-aware (independent subagent, read-only). Spec: `docs/specs/scope-coherence-per-session.md` (round-5 rewrite). Source read at worktree HEAD `8a913a6197`.

Foundation files read this round: `src/core/installCodexHooks.ts`, `src/providers/parity/toolNameMapping.ts`, `src/monitoring/TurnEvidence.ts`, `src/core/SafeFsExecutor.ts`, `src/core/WriteDomainRegistry.ts`, `src/core/StateManager.ts`, `tests/fixtures/write-surface-inventory.json`, `tests/unit/write-domain-conformance-ratchet.test.ts`, `src/core/SessionManager.ts` (`INSTAR_SESSION_ID`), and the generated collector and checkpoint in `src/core/PostUpdateMigrator.ts`.

## Round-4 findings: status

| R4 | Title | Status |
|---|---|---|
| F1 | Codex has no collector | **Partly resolved.** The collector is added to Codex PostToolUse (item 4). But the Codex counter can only go up, and the tool names are not verified. See R5-F1 and R5-F2. |
| F2 | Session-start reset never authenticates | **Resolved.** The problem statement and ELI16 are corrected, the reset is authenticated, the bare-reset reasoning is gone, and a test pins the 401. |
| F3 | Hook and tracker rules diverge | **Resolved.** The live hook's list is authoritative and moves into one module, `scopeCoherenceRules.ts`. The parity test is weak (R5-F5, low). |
| F4 | Line caps switch the reminder off for long sessions | **Resolved.** Replaced by one small file per session. No per-session cap remains. |
| F5 | Standby guard has no carrier; no posture | **Partly resolved.** A machine-local posture is declared with a reason. The standby/ownership carrier and the inventory step are still wrong (R5-F4). |
| F6 | Deletes bypass `SafeFsExecutor` | **Resolved.** Hooks never delete; the server sweep and migration use `SafeFsExecutor`. A minor carrier gap for the rename is noted in R5-F4. |
| F7 | `start` sources unstated | **Resolved.** The reset runs only on `startup` and `clear`. |
| F8 | No carrier for the hourly sweep | **Resolved.** The last-run time is kept in server memory, and a restart triggers one sweep. |

---

### F1: On Codex the count can only go up, so Codex sessions get false nudges

- **Severity:** high
- **Class:** DESIGN
- **Index reference:** P20 (Verify the State, Not Its Symbol); Q4 (a claim whose carrier does not exist); P25
- **Source doc cited by the index:** `docs/specs/blindspot-class-symbol-vs-state.md`
- **Spec section that triggers the finding:** item 4, "The collector maps Codex tool names onto today's rules: `apply_patch` counts like `Edit`/`Write`, and `exec_command` counts like `Bash`". Frontloaded Decision 2, "against Codex and Claude parity". The safety claims throughout, for example "a later nudge, never a false one".
- **What contradicts/ignores the lesson:**
  - Today's rules lower the count only on a `Read` of a scope document or a `Skill` grounding call (`ScopeCoherenceTracker.ts` `recordAction`; collector lines 26180-26195).
  - Codex has neither a `Read` nor a `Skill` tool. The repo's own mapping (`src/providers/parity/toolNameMapping.ts:25`) gives Codex `view` for read. In practice Codex reads files through the shell (`cat docs/...`), and the read-only prefix list skips those commands rather than counting them as scope reads.
  - Item 4 maps only the tools that raise the count. On Codex, depth climbs past 20 and never comes down however often the session re-reads its plan. Every Codex session older than 5 minutes with 20 edits gets the block every 30 minutes, whether or not it read its plan.
  - That is a false nudge, which breaks the design's own "never a false one" rule. The signal no longer measures the state it names: whether the session re-read its scope.
- **Required resolution:** Give Codex a real scope-read signal in item 4 and in the rules module. Count a Codex `view` (or the observed read tool) on a scope-document path as a scope read. Count a shell read of a scope-document path the same way, for example a read-only prefix (`cat `, `head `, `sed -n`) whose argument matches the scope-document patterns. Claude's shell reads should get the same treatment for parity. Add a generated-hook test: on Codex, 25 `apply_patch` calls followed by a `cat docs/spec.md` bring the depth below 20. If no reliable read signal exists, say so and leave the checkpoint inert on Codex (round-4 option a), rather than switching on false nudges.
- **If deferral acceptable, gate:** not acceptable. Shipping item 4 without it creates false blocks.

### F2: The Codex tool names and command field are hardcoded and unverified

- **Severity:** medium
- **Class:** DESIGN
- **Index reference:** L5 (State-detection robustness: "hardcoded tool-name table with no canary against the running framework binary")
- **Source doc cited by the index:** `.instar/memory/feedback_state_detection_robustness.md`
- **Spec section that triggers the finding:** item 4 (`apply_patch`, `exec_command`, "the same read-only command prefixes"); item 2 (the payload test covers only `session_id` stability).
- **What contradicts/ignores the lesson:**
  - The repo already disagrees about Codex tool names:
    - `toolNameMapping.ts:26-29` says `apply_patch` and `shell`.
    - `TurnEvidence.ts:128,140` says `functions.exec_command` and `functions.apply_patch`.
    - The `installCodexHooks.ts:102-104` comment says `exec_command`, with the command in `tool_input.cmd`, not `tool_input.command`.
  - The collector reads `toolInput.command` (`PostUpdateMigrator.ts` line ~26177). If Codex's PostToolUse `tool_name` is `functions.exec_command`, or the command is in `cmd` (possibly as an argv array), the mapping silently counts nothing, or counts every shell call including queries.
  - The spec's build-time payload test checks only that `session_id` is stable.
- **Required resolution:**
  - Extend the Codex payload test (item 2 and Tests) to record the real PostToolUse `tool_name` and `tool_input` shape for an edit, a shell command and a file view.
  - Take the mapping from that capture, preferably through `toolNameMapping.ts`, rather than a third hardcoded list.
  - Read `tool_input.cmd ?? tool_input.command`, joining an argv array.
  - Add the observed names to the Codex hook contract canary so drift fails a check.
- **If deferral acceptable, gate:** n/a.

### F3: The accepted race loses scope reads often, not "about one action"

- **Severity:** medium
- **Class:** DESIGN
- **Index reference:** P20; P24 (the claimed cost of a loss must be derived)
- **Source doc cited by the index:** P20 and P24 entries
- **Spec section that triggers the finding:** item 3, "a lost increment or a lost document read changes when the nudge appears by about one action."
- **What contradicts/ignores the lesson:**
  - A lost document read costs 10, not 1.
  - Worse, the generated collector rewrites the file on every PostToolUse call, including calls that change nothing. It always calls `saveState`, sets `sessionStart` when it is missing, and bumps `agentActivity` for any subagent call (lines 26158-26200).
  - Claude commonly runs several Reads in parallel, for example a spec plus source files. Each non-doc Read's hook loads the old depth and writes it back, and can overwrite the doc Read's −10. The loss comes from the session's own normal reading pattern, not a rare edge.
  - It turns into a false nudge (depth 26 instead of 16) exactly when the session did re-read its plan.
- **Required resolution:** Narrow the race cheaply and state the real cost:
  - Write only when the state actually changed.
  - Drop or isolate the `agentActivity` bookkeeping, which has no reader (grep finds none outside the hook) and forces a write on every subagent call.
  - Write `sessionStart` only at reset or file creation.
  - Correct item 3 to say a lost scope read can cause one false nudge per occurrence.
  - Add a test: a doc Read and five parallel non-doc Reads keep the −10.
- **If deferral acceptable, gate:** n/a.

### F4: The standby and inventory steps name carriers that don't fit

- **Severity:** medium
- **Class:** DESIGN (the spec is wrong about the system)
- **Index reference:** Q4 claim-without-carrier; P21; L12
- **Source doc cited by the index:** `docs/specs/standby-write-reconciliation.md` (as cited in `StateManager.ts` and `WriteDomainRegistry.ts`)
- **Spec section that triggers the finding:** Multi-machine posture: "a pooled standby may write them for sessions it owns. The build adds the directory to `tests/fixtures/write-surface-inventory.json` as session-scoped, machine-local." Item 10: "rename the first to the second through `SafeFsExecutor`."
- **What contradicts/ignores the lesson:**
  - **The inventory.** `write-surface-inventory.json` is a list of mutating *route* keys (`"POST /scope-coherence/reset"`). It is a TODO baseline that the ratchet allows only to **shrink** (`write-domain-conformance-ratchet.test.ts` header). A directory can't be added to it, and adding anything fails the ratchet. The real classification home is `buildWriteDomainRegistry` (`WriteDomainRegistry.ts`), which already has a `session-scoped` domain (line 27) and route entries (lines 289 and 356). `GET /scope-coherence/check`, which now writes `lastCheckpointPrompt`, is a GET and outside the scan entirely.
  - **The standby rule.** "May write for sessions it owns" has no stated check. The tracker writes outside `StateManager`, and `guardWrite` is private, so no code would ask the session-ownership question.
  - **The rename.** `SafeFsExecutor` has no plain file-rename method. `safeRenameDirSync` (line 481) requires a `worktreeTrashScope`. A rename isn't a destructive op under `lint-no-direct-destructive.js` anyway. The delete steps can use `safeUnlinkSync` (line 582).
- **Required resolution:**
  - Classify the scope-coherence POST routes as `session-scoped` in `buildWriteDomainRegistry` and remove them from the inventory baseline, which shrinks it as the ratchet wants. Or leave them in the baseline and say nothing is added.
  - Mark the GET `/check` side effect, or move the write to a POST.
  - Name the ownership check, for example a public StateManager method that runs `guardWrite('scopeCoherence', { sessionScoped: true, scope: { sessionId } })`, or state plainly that the server path follows the machine-local rule and is admitted on any standby.
  - Say the rename is a plain atomic `fs.renameSync` and that only the deletes go through `safeUnlinkSync`.
- **If deferral acceptable, gate:** n/a.

### F5: The parity test proves a string is present, not that the hook uses it

- **Severity:** low
- **Class:** PRECISION
- **Index reference:** P20 (symbol vs state)
- **Source doc cited by the index:** P20 entry
- **Spec section that triggers the finding:** item 5 and Tests: "A parity test asserts the generated hook text contains each value."
- **What contradicts/ignores the lesson:** A value like `'docs/'` or `'Read'` appears all over the hook text, so containment passes even if the value sits in the wrong list or is dead code. The generated-hook child-process tests come closer, but they don't cover every rule value.
- **Required resolution:** Interpolate each list as one JSON literal (`JSON.stringify(RULES.queryPrefixes)`) and assert that exact serialized literal appears. Or drive the generated hook and the tracker over a table built from every rule value and compare depths.
- **If deferral acceptable, gate:** n/a.

### F6: The session-start reset doesn't say which id it sends

- **Severity:** low
- **Class:** PRECISION
- **Index reference:** P1 (one resolver, structurally shared)
- **Source doc cited by the index:** `CLAUDE.md` Standards
- **Spec section that triggers the finding:** item 8, `{"sessionId": <id>}`.
- **What contradicts/ignores the lesson:** Item 2 makes `INSTAR_SESSION_ID` win over `session_id`. Item 8 doesn't say the reset uses the same precedence. If session-start sends `session_id` while the collector keys on `INSTAR_SESSION_ID` (a server-spawned Claude session), the reset clears a file nobody writes. A `/clear` in a server-spawned session keeps `INSTAR_SESSION_ID` (`SessionManager.ts:779`), so its reset depends on exactly this.
- **Required resolution:** In item 8, state the same precedence (`INSTAR_SESSION_ID`, then `session_id`), in both session-start hooks. Add a test that the reset and the collector address the same file when both ids are present and differ.
- **If deferral acceptable, gate:** n/a.

---

## Fixed-limit contest

| Limit | Boundary | Basis | Evidence | Counterexample | Verdict |
|---|---|---|---|---|---|
| per-session file size | under 2 KB (20 docs, existing) | pre-existing 20-entry list | tracker and hook both slice to the last 20 | none found | accept (pre-existing) |
| file count | 200 | disk bound | 200 × 2 KB ≈ 400 KB; eviction only delays a nudge | more than 200 sessions active in 48 h, judged unusual; safe direction | accept as floor |
| stale age | 48 h by `lastActivity` | disk bound | safe direction | none found | accept |
| tmp leftovers | older than 1 h | crash leftovers | a rename finishes in ms | none found | accept |
| `sessionId` length | 256 chars | input bound | ids are UUID-sized; it is hashed anyway | none found | accept (`enumerable-domain`) |
| legacy copy | 7 days | investigation window | the count belongs to no session | none found | accept |

The thresholds (20, 30 min, 5 min, −10) are pre-existing and honestly listed under Left behind.

## Experience fit

The goal comes from the Chief of Staff's assignment and PR #133: one session's nudge should come only from that session's work. With this design, Claude sessions now get correct per-session nudges, and the 5-minute minimum age works again. Codex sessions would move from false nudges caused by Claude's edits to false nudges caused by their own edits that are never offset (F1). There is no owner-approval or trust surface, so the trust portion doesn't apply. Nudge rates are not measured, so any improvement is inferred, not proven.

## Benefit and documents (P25, P26)

The walls left are a 200-file / 48-hour sweep, 400 for a missing `sessionId`, and the accepted race. All are cheap, and the per-session benefit survives them for Claude. On Codex the benefit is negative until F1 is fixed. The ELI16 now stands on its own and is accurate, except "Codex sessions are counted too", which overstates the result until F1 is fixed.

SUMMARY: 0 critical, 1 high, 3 medium, 2 low findings. Convergence-blocking: Y.
