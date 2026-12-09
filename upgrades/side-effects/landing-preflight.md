# Side-Effects Review — one preflight command, and a push hook that checks certified files without a build

**Version / slug:** `landing-preflight`
**Date:** `2026-12-09`
**Author:** `echo (Scaling session); patches written by Ladder Observer helpers on 8 Dec 2026`
**Second-pass reviewer:** `echo/echo-one-decision-card reviewed the flagged merge-line paths at source tree 758361d8 and concurred; the paperwork update leaves source unchanged.`
**Change class:** `Change class: capability — ladder: not applicable: developer tooling only, a new script and a push hook change`

## Summary of the change

Seven patches in this fixed order: `rung3-landing-preflight.patch`, `rung3-preflight-gaps-v2.patch`, `rung3-preflight-tests-and-drift.patch`, `rung3-preflight-first-run-fixes.patch`, `rung3-preflight-second-run-fixes-v2.patch`, `rung3-release-note-checked-before-the-run.patch`, and `rung3-preflight-bounded-calls.patch`.

- `scripts/landing-preflight.mjs` (new): `node scripts/landing-preflight.mjs <PR number>`, or `--branch <ref>` before a pull request exists, runs every landing refusal that needs no test run and prints all of them at once with the way to clear each. It also runs the secret scan that until now ran only on GitHub after the push. A check that could not run is reported as could not run and counts as a refusal. Exit 1 when anything refused or could not run.
- `.husky/pre-push` and `scripts/stage-b-certified-fingerprint.mjs`: where the project has not been built, the push hook used to skip the Stage-B certified-source check with one warning. It now runs the half that needs no build (a new `--check-code` mode) and stops the push when a certified file has drifted. The existing `--check` mode is unchanged.
- Tests: `tests/unit/landing-preflight.test.ts` (new) and one case in `tests/unit/stage-b-evidence-code-binding.test.ts`.

Nothing an installed agent runs changes.

## Decision-point inventory

- Push hook, Stage-B check on an unbuilt tree — modify — from skip with a warning to refuse on a drifted certified file.
- Landing preflight — add — it reports; it decides nothing at landing. The landing tool and the verifier still decide.

## 1. Over-block

- A push from an unbuilt tree is now refused when a certified file has drifted. That is the same refusal a built tree already gets.
- The preflight compares against the local copy of main. If that copy is behind and the branch already holds newer main commits, main's own files are counted as the change's and it reports false refusals, never a false pass (`REVIEW-r3-rung3-patches.md` note B). Fetch main first.
- If gitleaks prints an error line during a healthy scan of a very large change, the step says could not run (`REVIEW-r3`, could not check). That is the safe side.

## 2. Under-block

- Two parts of the preflight are copies of code it could not import: the required-review check and the order in which the verifier's independent-review judges are called. Nothing compares them with their originals, so a stale copy costs one lost test run (release note; `REVIEW-r3` section 1 rows 10 and 14).
- It does not cover the test run itself, a head that moves, main turning red, the change class when landing with a rebase, or GitHub refusing the merge command (`REVIEW-r3` section 1 rows 5, 7, 9, 15).
- Under the hosted-checks floor it prints one warning and can exit 0 without having checked the real gate; on this pool the floor is local (`REVIEW-r3` section 1).
- The verifier judges come from this machine's installed build, which can differ from the build on the machine that runs the full test.
- No time limit on its child processes, and its temp folder is not removed (`REVIEW-r3` section 2 row 6; no named harm). Whether a later patch in this car bounds those calls was not checked by this helper.
- Until car 7 lands, the option that names an agent home picks the verifier build only, and the floor row says could not run when the landing tool read another home (`LANDING-CARS.md`, car 6).

## 3. Level-of-abstraction fit

The preflight calls the landing tool's own judging functions wherever they can be imported, so it is a reader of the existing gate and not a second gate. The push hook change reuses the existing fingerprint tool.

## 4. Signal vs authority compliance

- [x] No — the preflight produces a signal; the landing tool and the verifier keep the authority.

The push hook change does hold block authority: it is an exact comparison of certified file bytes against a bound fingerprint, a hard invariant and not a judgment about meaning.

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point.

## 5. Interactions

- **Secret scan:** the first version could report a scan that read nothing as clean; gitleaks exits 0 with "no leaks found" when git cannot read the commit range (measured by the reviewer). Fixed in `rung3-preflight-gaps-v2.patch`: a finding has its own exit code, and exit 0 is clean only when no error line was printed (`REVIEW-r3` section 3, harm 3).
- **Symlinked start path:** the first version printed nothing and exited 0 when started through a symlinked path. Fixed in the same patch (`REVIEW-r3` section 2 row 1).
- **Writes:** none except a temp folder for the secret scan. It reads the server token through the same helper the landing tool uses and never prints it (`REVIEW-r3` section 2 row 5).
- **The hosted secret scan** has the same exit-0 hole and is closed today only by its next step failing on the same bad range (`REVIEW-r3` section 3). That file is protected and is not changed here; the decision is its owner's.
- **Car 7** applies before or after this car. Land this car first so car 7 is its first real use.

## 6. External surfaces

Developer tooling only. The preflight reads GitHub through the `gh` tool and reads the agent's own server for the landing floor. No message to a person, no persistent state. No operator-facing action.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — no screen file is touched.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: a developer tool that judges one branch from the machine it is run on, using that machine's installed verifier build. Its answer can differ from the machine that runs the full test when their builds differ; the output does not yet say which build judged. No notice, no durable state, no URL.

## 8. Rollback cost

Revert and ship a patch. No persistent state. Reverting the push hook change returns unbuilt trees to the one-line skip.

## Conclusion

The car moves paperwork refusals from after a full run to before it. The command was run on 8 Dec 2026 against 28 open pull requests from a scratch copy (11 would have been refused after a green run, 17 clean); its read of the landing floor and main health was not exercised then, and its unit tests had never been run when this artifact was drafted.

## Second-pass review

**Reviewer:** echo/echo-one-decision-card (non-author)
**Independent read:** CONCUR at exact source tree `758361d8ece396a262812a0cbf044e13c570424c`; no named real harm. The bounded secret scan covers base..head, redacts findings, and treats unavailable or failed checks as refusals. The push-side fingerprint check only blocks a push on certified-file drift. The reviewer noted two follow-ups that do not hold work: remove the gitleaks temporary directory and improve the generic hint on an unexpected skipped-path error.

## Evidence pointers

- Ladder Observer handoff reviews and patch files in `.instar/state/handoffs/quota-burn/echo-burn-ladder-observer/`.
- ODC concurrence at exact source tree `758361d8ece396a262812a0cbf044e13c570424c` (message `ca2e4695-dcba-4d35-8991-b4caf2272f59`).
- Mini focused screen `mcar6`: GREEN on source tree `758361d8`; screen receipt is held by Studio Turns.

## Class-Closure Declaration (display-only mirror)

No `src/` file is changed and the car adds no self-triggered action in `src/`; the self-action class-closure declaration does not apply. The change closes a check gap in the push hook. It does not add a new defect-class guard or gap declaration.
