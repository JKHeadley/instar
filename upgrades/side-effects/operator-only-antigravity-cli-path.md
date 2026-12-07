# Side-Effects Review — the Antigravity binary-path alias joins the operator-only session fence

**Version / slug:** `operator-only-antigravity-cli-path`
**Date:** `2026-12-04`
**Author:** `Echo`
**Second-pass reviewer:** `independent reviewer subagent (fresh context, given the code, not the conclusion): concurred`
**Change class:** `Change class: correction — corrects: CMT-2770 — surface: the settings API refused the Antigravity program setting under its main name but accepted it under its second name; both are now file-only`

## Summary of the change

`src/server/routes.ts`: `antigravityCliPath` joins `OPERATOR_ONLY_SESSION_KEYS`, with a comment saying why. The config loader (`src/core/Config.ts` → `withAntigravityCliPath`) merges `sessions.antigravityCliPath` into `frameworkBinaryPaths['antigravity-cli']` when that entry is empty. The canonical key was fenced and the alias was not, so an Antigravity binary-path setting was patchable through the API while its canonical form was operator-only. `PATCH /config` and the bearer single-path write (`bearerConfigWriteRefusal`) both read this one list, so both now refuse it. Tests: a new class test, `tests/unit/session-executable-lever-fence.test.ts`, which classifies every `sessions` key the loader reads, and a new route test, `tests/integration/config-patch-session-lever-fence.test.ts`.

## Decision-point inventory

- `PATCH /config` executable-selection fence (`src/server/routes.ts`, the `OPERATOR_ONLY_SESSION_KEYS` filter in the handler) — modify — one more refused key.
- `bearerConfigWriteRefusal` session-key check (`src/config/bearerConfigWrite.ts`) — pass-through — reads the same list; no code change.

---

## 1. Over-block

A caller that sets `sessions.antigravityCliPath` through the API is refused. A search of `src`, `dashboard`, `scripts` and `skills` found no such caller. The setting is written by hand in the config file, and the loader reads it from there, unchanged. A mixed `sessions` patch that includes the alias is refused whole, which is how every other fenced key behaves today. No other legitimate input changes.

---

## 2. Under-block

- The fence matches key names inside the patch. A program-choosing setting the loader reads under a name the test does not classify cannot ship green, because the class test fails until it is classified.
- The class test scans `src/core/Config.ts` only, which is where every `sessions` key is read from the file. Other modules read the LOADED config (for example `antigravityWiring.ts` reads `config.sessions.frameworkBinaryPaths`), whose values come from the loader. A future module reading the raw config file's `sessions` block directly would sit outside the scan. No such module reads a program, path or directory key today; the readers that parse the raw file (`machine.ts`, `nativeHookEventsGate.ts`) read keys that are already fenced. The spec-converge reviewer script (`skills/spec-converge/scripts/cross-model-review.mjs`) reads `frameworkBinaryPaths['antigravity-cli']` or the TOP-LEVEL `antigravityCliPath`; the first is fenced and the second is off the API's top-level allowlist, which the class test asserts.
- `sessions.projectDir` is patchable in the running config. The loader never reads it from the file (it uses the resolved project directory). One server path reads it live, as the fallback folder for looking up a session's transcript: a read-only lookup that runs no program, starts nothing from that folder and sends no credential, so it is not a lever.
- The class test reads the loader's source, so a setting read only from the RUNNING config by some other module, with no loader read, would sit outside it. Today every program, run-from and credential setting reaches the running config through the loader, which the test covers.

---

## 3. Level-of-abstraction fit

Right layer. The fence is the single list both write paths already consult. The fix adds one name to it, plus a test that ties the list to the loader's actual reads. That test is the class-level guard the list was missing. No parallel check is added.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [ ] No — this change produces a signal consumed by an existing smart gate.
- [ ] No — this change has no block/allow surface.
- [ ] Yes — but the logic is a smart gate with full conversational context (LLM-backed with recent history or equivalent).
- [ ] ⚠️ Yes, with brittle logic — STOP.

None of the boxes fits exactly. This extends a deterministic deny list that is an invariant by design: a holder of the API token must not choose which program a session runs. That is a safety fence on a privileged action, exempt from the smart-gate rule as an invariant; it is not a judgment.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The domain is enumerable: the keys the loader reads, each classified once in the test.

---

## 5. Interactions

- **Shadowing:** the session fence runs before the operator-only config-path fence and the top-level allowlist in the `PATCH /config` handler. A refused alias returns that fence's 400 and nothing later runs; the later checks would not have refused it, so nothing is shadowed.
- **Double-fire:** none; one refusal per request.
- **Races:** none; the refusal happens before the config file is read or written.
- **Feedback loops:** none.

---

## 6. External surfaces

- Other agents and the install base: the alias is refused by the API on every agent that updates. No agent's own tools write it through the API.
- Persistent state: none changed. A value already in a config file is untouched and still read.
- Operator surface: no operator-facing action is added. The operator sets the value in the config file, as for the canonical key.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: the fence governs writes to this machine's own config file and running config, and a binary path is a machine-specific truth. No notices, durable state or URLs. No status surface changes.

---

## 8. Rollback cost

Pure code change: revert the commit and ship a patch. No persistent state, no migration. During a rollback window, the alias is patchable through the API again, as before this change.

---

## Conclusion

A second setting name for the Antigravity program now has the same file-only authority as the main one. The new class test turns "remember to add each alias" into a failing test. Clear to ship after the second pass.

---

## Second-pass review (if required)

**Reviewer:** independent reviewer subagent (fresh context; read the code, the loader, every config write path and these documents)
**Independent read of the artifact:** Concur with the review. Fix complete: all 20 `sessions` keys the loader reads are fenced or exempt with a reason; the top-level spelling is not patchable; array or string forms are refused on both write paths; no other route writes `sessions.*`. No over-block. Change class correct. Points raised and how they were handled:
- The scan saw reads only through identifiers named `sessions`/`sessionsConfig`; an alias, destructuring or a differently-named helper parameter would hide reads. Handled: a new test fails on any whole-block use of the sessions block outside those shapes (helpers are recognised by their parameter name, with a control). Checked by a replica against the current loader (clean; it found and correctly classified the credentials helper) and against a sample with an alias, a destructuring and an unknown helper (all three flagged).
- `sessions.projectDir` IS read live by one read-only transcript lookup; the Under-block note was corrected.
- A source-named fence id in the Interactions note was replaced with a neutral name.
- Running-config-only reads by other modules sit outside the loader scan; recorded under Under-block.

---

## Evidence pointers

- A read-only replica of the class test's scan: on the base commit (`9c2951f0d`) it reports `antigravityCliPath` as unclassified and lever-named but unfenced; with this change it reports nothing unclassified, no stale or lever-named exempt entry, and no unfenced lever.
- Vitest runs of both new test files are left to Local Verify (not run on the Studio by standing rule).

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect: the defect is in source code (a name missing from a fence list), not in a prompt, hook, config, skill or standards text. No self-triggered action is added. Not applicable.

Trace declaration (mirrored here): `{ "defectClass": "unbounded-self-action", "closure": "n/a", "reason": "No self-triggered action: one name joins a settings fence list and two tests are added; nothing restarts, retries, spawns or notifies on its own." }`
