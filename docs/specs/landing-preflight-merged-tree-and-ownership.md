---
title: "The landing report judges main-only rules on the trial merge and says who can land the PR"
slug: landing-preflight-merged-tree-and-ownership
author: echo
parent-principle: "Verify the State, Not Its Symbol"
supervision: tier0
lessons-engaged: [P1-structure-beats-willpower, P2-signal-vs-authority, P4-testing-integrity, P20-verify-the-state, bounded-blast-radius]
eli16-overview: landing-preflight-merged-tree-and-ownership.eli16.md
review-convergence: "2026-12-18T19:21:52Z"
review-iterations: 3
review-completed-at: "2026-12-18T19:21:52Z"
review-report: "docs/specs/reports/landing-preflight-merged-tree-and-ownership-convergence.md"
cross-model-review: "none: one non-author review (Scaling the Test Line) under Justin's one-review rule"
approved: true
approved-by: "Echo, the author agent approving its own spec, after Scaling the Test Line's CONCUR 5085716a as the one non-author review; Operations 990924a3 named the owner and the reviewer."
related-work-review-sha256: bb29c3f8f0e9fcec59644d2a1384d613c643a70d0263ec039078328a95446624
---

# The landing report judges main-only rules on the trial merge and says who can land the PR

**Constitutional parent: "Verify the State, Not Its Symbol."** A branch's own green checks are a symbol standing for "this change passes"; the state that the full run tests is the branch merged onto current main. This change judges two rules against that merged state before a full run is booked, instead of trusting the branch's own result. Secondary fit: "Signal vs Authority": every new row is a signal to the person booking a test machine, and the verifier keeps the decision.

## Problem and evidence

A PR whose branch was cut before main gained a rule passes every check on its branch and then fails the full run, the first place the rule meets the change. Each such failure costs a full run and a queue slot; for scale, #4733's passing Studio run on 18 Dec took 42 minutes 30 seconds.

- **Fixed-wait ratchet.** #3536's head added a 50 ms fixed wait. Main's fixed-wait ratchet (`tests/unit/test-fixed-wait-ratchet.test.ts` and its baseline) postdates the branch, so only the full run refused it.
- **Stage-B certified code.** #3861 and #4310 changed code inside the Stage-B certified closure without refreshing the certified record. `scripts/stage-b-certified-fingerprint.mjs` refuses that in the full run only.
- **Landing route.** #4481 passed its full run and then waited, because the hand-off does not land a change this machine's account did not open. Nobody could see that before booking the run. #4733 waited for a status the hand-off never received.

`scripts/landing-preflight.mjs` already makes the trial merge the full run will test (`git merge-tree --write-tree`) and prints advisory rows. It already compared squash-audit inputs but judged neither of these rules.

## Decision

Add three rows using the trial merge and two additional GitHub reads per PR.

### Row `stage-b-certified` (may refuse)

On the merged tree, compute the certified fingerprint over the same import closure the certification script uses. If the closure's code differs from the certified record and the record is not updated in the same merge, the row is REFUSAL and names the changed files. Otherwise OK.

### Row `fixed-wait-ratchet` (may refuse)

On the merged tree, count fixed waits in each test file the baseline governs, using the same counting code as the ratchet test. If any file exceeds its baseline count, the row is REFUSAL and names each file with its count and allowance. Otherwise OK.

### Shared code, one count

The counting code moves out of the ratchet test into `scripts/lib/fixed-wait-count.mjs`. The closure and fingerprint code moves out of the certification script into `scripts/lib/stage-b-closure.mjs`. The test and the script import it unchanged in behaviour; the script keeps its exported `relativeImportClosure` and `certifiedFingerprint` and its pinned source lines. `scripts/lib/merged-tree-checks.mjs` reads the merged tree only through `git ls-tree` and `git cat-file --batch` and never writes the working copy. The report and the full run therefore cannot disagree about how to count.

### Unjudged and unreadable are never a pass

| Situation | Row |
| --- | --- |
| No trial merge can be made in this copy (head or base missing) | WARNING: rule not judged |
| The merge has conflicts | asks for resolution first |
| Merged tree exists, but an input cannot be read (missing object, a link or submodule where a file is expected, or the ratchet baseline file present without the ratchet test, or the test without the baseline file) | COULD NOT RUN, with the reason |
| Neither the ratchet test nor its baseline file exists in the merged tree | OK: no ratchet applies |
| Proven mismatch | REFUSAL, naming the files |
| Rule holds | OK |

Only a proven mismatch is a REFUSAL. A read failure is COULD NOT RUN, never a pass, and like a REFUSAL it makes the report's result not ok (exit 1). A baseline entry whose own test file has since disappeared is not an error. The report prints all rows whatever an earlier row said.

### Row `landing-ownership` (advice only, never refuses)

The row says who can land the change once its full run is green:

1. **Auto-merger**: same-repository PR opened by the signed-in account (`gh api user`).
2. **GitHub automatic merge**: the PR's automatic-merge setting was read for this PR number at the tested head, and is a plain object with a non-empty `enabledBy.login` or `enabledAt`. A text PR number is accepted only as plain decimal (`/^[1-9][0-9]{0,8}$/`). An array, an empty object, a mismatched number or a moved head is malformed, which counts as unknown and never as on.
3. **Otherwise the repository owner.** For the owner's own same-repository PR, the row says Operations may land it only after checking the commits itself under its standing rule.

The row reads no commit history and grants nothing. It is only ever OK, WARNING or NOT APPLICABLE. A failed login read makes it unknown (WARNING). A failed automatic-merge read leaves only that route unknown, because the route can still be known from author, repository and login.

## Non-goals

- The report stays advisory. Nothing in the landing path requires it, and the verifier still decides.
- It judges only these two rules. A later main move can still produce a new failure in the full run.
- No server route, configuration key, migration or deployed behaviour.

## Risk and rollback

- **Over-block:** the two rules refuse only what the full run would refuse on the same merged tree, using the same code.
- **Under-block:** the report judges the base it reads at that moment. A newer main can add a failure later.
- **Cost:** two additional GitHub reads per PR run (the signed-in login, and the optional automatic-merge field), plus local git reads of the merged tree.
- **Rollback:** revert the commit. The ratchet test and the certification script return to their inline code.

## Tests

- `tests/unit/landing-preflight-merged-tree.test.ts`: refusal, OK, unjudged and could-not-run cases for both rules on real temporary repositories, including links, tab paths, a lone ratchet test and a baseline without its test.
- `tests/unit/landing-ownership.test.ts`: each route and each malformed automatic-merge shape (`[]`, `{}`, wrong number, head drift, text number).
- `tests/unit/test-fixed-wait-ratchet.test.ts`: the existing ratchet, now through the shared counter.
- Final tree screened on the Mini: 5 files, 83 of 83 passed, type check clean (receipt `4fe367c9`, tree `a9ca10a9`, before this spec was added).

## Related work

```related-work-json
{
  "observedAt": "2026-12-18T19:16:50Z",
  "paths": ["scripts/landing-preflight.mjs", "scripts/lib/merged-tree-checks.mjs", "scripts/lib/landing-ownership.mjs", "scripts/lib/stage-b-closure.mjs", "scripts/lib/fixed-wait-count.mjs", "scripts/stage-b-certified-fingerprint.mjs", "tests/unit/test-fixed-wait-ratchet.test.ts", "tests/unit/landing-preflight-merged-tree.test.ts", "tests/unit/landing-ownership.test.ts"],
  "keywords": ["landing preflight", "fixed-wait ratchet", "stage-b certified", "merged tree", "landing ownership"],
  "semanticScope": "Pre-booking checks that judge main-only rules on the trial merge, and advice on who lands a PR after a green full run.",
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {"coverage": "checked", "evidence": "GET /projects on the Studio agent server listed 2 projects; neither mentions landing preflight, the fixed-wait ratchet, Stage-B or merged-tree checks.", "locator": "evidence:studio-agent-GET-projects-2026-12-18T19:17Z", "matches": [], "matchCount": 0},
    "open-specs": {"coverage": "checked", "evidence": "docs/specs on main 545cce14 searched for preflight, fixed-wait, stage-b, landing, ownership and certified.", "locator": "repo:docs/specs", "matches": [
      {"ref": "docs/specs/stage-b-evidence-code-binding.md", "decision": "reuse", "reason": "Defines the certified closure and fingerprint; this change reuses that exact code through scripts/lib/stage-b-closure.mjs rather than redefining it."},
      {"ref": "docs/specs/local-verify-fast-focused-preflight.md", "decision": "set-aside", "reason": "Runs affected tests inside Local Verify before the full slot; this change judges two rules before a run is booked and runs no tests."},
      {"ref": "docs/specs/squash-audit-preflight.eli16.md", "decision": "extend", "reason": "Earlier landing-report addition that already compares audit inputs on the merged result but judges neither of these two rules; this adds those two judgments on the same trial merge."},
      {"ref": "docs/specs/preflight-body-gates.eli16.md", "decision": "set-aside", "reason": "Checks PR text paperwork, not merged-tree rules or landing routes."},
      {"ref": "docs/specs/dev-preflight-new-surface-friction-guard.md", "decision": "set-aside", "reason": "Advisory scan for new route prefixes in instar dev:preflight; different command and concern."}
    ], "matchCount": 5},
    "open-prs": {"coverage": "checked", "evidence": "60 open PRs on JKHeadley/instar read with their file lists; none touches the listed paths or carries the keywords in its title.", "locator": "https://github.com/JKHeadley/instar/pulls", "matches": [], "matchCount": 0},
    "recently-merged-prs": {"coverage": "checked", "evidence": "38 PRs landed in the last 168 hours read with their file lists; three touched the fixed-wait ratchet test or baseline only.", "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Aclosed", "matches": [
      {"ref": "https://github.com/JKHeadley/instar/pull/4740", "decision": "set-aside", "reason": "Edited the ratchet test for its own retry change; the shared counter keeps that behaviour, and the merged-tree screen ran on a base that contains it."},
      {"ref": "https://github.com/JKHeadley/instar/pull/4728", "decision": "set-aside", "reason": "Baseline entry update only; the row reads whatever baseline main holds."},
      {"ref": "https://github.com/JKHeadley/instar/pull/4720", "decision": "set-aside", "reason": "Baseline entry update only; the row reads whatever baseline main holds."}
    ], "matchCount": 3},
    "project-registry": {"coverage": "checked", "evidence": "The same GET /projects registry read: no registered project owns landing-preflight work.", "locator": "evidence:studio-agent-GET-projects-2026-12-18T19:17Z", "matches": [], "matchCount": 0}
  }
}
```
