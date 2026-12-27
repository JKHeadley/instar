---
title: "Retire stale local pull request runs and let the owner cancel an exact run"
slug: "local-verify-stale-run-retire"
author: "echo"
tier: 2
parent-principle: "Notice + Solve Inefficiencies — Efficiency Is a Standing Search"
eli16-overview: "upgrades/eli16/local-pr-stale-base-retire.md"
approved: true
approved-by: "Ladder Operations (session echo-ladder-operations), 2026-12-26, for the text with body digest 16e54119, on the design ordered by the Chief of Staff; earlier versions approved by the Chief of Staff"
review-convergence: "2026-12-22T07:29:06Z"
review-iterations: 2
review-report: "docs/specs/reports/local-verify-stale-run-retire-convergence.md"
related-work-review-sha256: 16e5411944b33585c9a1f612179ab9902981dcc93701cb67cf940b6676d71b0f
---

# Retire stale local pull request runs and let the owner cancel an exact run

When protected main advances, compare the tested base tree of an ordinary active local pull request run with the new main tree. Retire only on a proven difference. An equal tree, unavailable evidence, a completed result, or an operator hold keeps the run. Exclude main checks, peer runs, stacked runs, replay runs, and trials. Revalidate the exact attempt, observed main head, and continuous lease after the lookups.

Persist a single replacement before signalling the child. Preserve queue age and priority, return the spent attempt, and release the replacement to normal placement only after the child exits. A newer pull request head supersedes the queued replacement. Late results from the retired attempt cannot be imported or offered for merge. The merge hand-off continues to require exact tree proof, with the one exception of December 21 below.

Allow the owner to cancel an exact active local pull request run through the existing verified operator session boundary. Bind the request to the pull request and an opaque attempt reference. Audit the owner authority, target, and bounded reason. Use existing child cleanup. Manual cancellation does not replay the run or modify GitHub.

Verification covers eligibility and stale evidence at unit level, owner authentication and attempt binding over HTTP, and cancellation and replacement across the production lifecycle.

## Review and approval

One Decision Card independently reviewed the implementation and confirmed that this specification matched it. The Chief approved the exact specification text in tree 24ac33e6 for the commit trace. The Mini screen supplies runtime evidence separately.

The section of December 21 was reviewed by the session that scales the test line, which did not write it. The header names the approval of the present text.

## Stable release exception (December 15)

The release subject is a signal to check evidence. Only a single child of the tested base with the workflow bot identity and a complete version-only tree delta may keep the attempt across a tree change. Compare the two package versions, the root lock entry, the new version guide and any consumed Markdown fragments. Reject extra edits, missing evidence and mode changes. A healthy covered parent can cover this child under existing baseline and lease limits. Do not advance the local verification clock. At handoff require a fresh mergeable preview on the exact release and PR head with the identical before and after blob changes from the tested merge tree. Recheck main, lease and health before acting. Ordinary moves still require fresh verification.

## A landing in other files (December 21)

Observed since December 19: all sixteen peer runs that met a landing were lost, 127 minutes of the test line, and fifteen of them shared no file with that landing. A run is now kept, and its complete pass may be handed over on the new main, when every commit between the tested base and that main is a certified release or a landing that leaves the run alone. A landing leaves a run alone when the two changes share no file and neither changes shared ground: the harness list, package files and lockfiles, scripts, everything under `.github`, and every file under tests that is not itself a test. A renamed file counts under both names. A list that is unreadable, incomplete or as long as GitHub cuts it stops the run as before. The exact proofs are asked first. A move by several certified releases alone keeps the run as well; its complete pass is then handed over only by the release proof, which checks every one of them path by path. Observed December 26: two landings 26 seconds apart made two releases, and the second one cut a run on the preferred machine after seven minutes.

The verifier's own source under `src/localVerify` is on the harness list but is an ordinary file here: the installed verifier carries out a run, and no vitest configuration or setup file loads the copy in the checkout; a test keeps that true. The harness list itself is unchanged for its other uses.

This is not a proof that the two changes work together. Only so many such combinations as the bound allows may therefore be on main without a complete pass over them. The pull request is saved as an open survivor before the hand-off. An unsaved survivor is refused, and so is every survivor when the saved state cannot be read. It is cleared only when the newest complete pass ran on a main that holds its landing commit, as GitHub records it; that may be the check of main or the next change's own run. Until then a survivor beyond the bound is refused. The next full run tests the combination, because its main holds it, but it can miss a fault as any run can. Releases, and changes to tests and documents that qualify for the short run, can land before that.

The bound is one unless it is set. It rests on a count: 39 repeated runs after such landings, 37 passed, none shown to fail through the other change, one unexplained. The bound is raised only on a larger count.

## The bound is a setting, and the open survivors can be read (December 26)

Between December 22 and 26 the merger's log shows ten changes let through beside a landing and one finished pass refused only because an earlier one was still open. The number was a constant, so another number, and the way back, each needed an installation.

`monitoring.localVerify.openSurvivorsMax` holds the bound: a whole number from 1 to 5, read at each decision. Absent or anything else is 1. It is no part of the policy hash, so a finished pass is not lost when it changes. Every decision writes the bound and the number of open survivors into its log line. Before it is raised, main's own run must be read every few minutes and a red main must have a tried way back; that is a condition for the person who sets it, not a check in the code.

Another reader, such as a program that installs new versions, must be able to see what is not tested yet. `main-health.json` therefore carries `untestedLandings`, one entry per open survivor: the pull request, the landing's own commit on main (null until GitHub names it) and the time of the hand-off. An empty list means none. Null means the list could not be read, and a reader treats it as untested. The hand-off is refused when either file cannot be written.

An entry leaves the list when a complete pass ran on a main that holds it, when the pull request was closed without a merge, or when the hand-off ended with a plain no and the pull request is still open. An answer that leaves the outcome open keeps the entry for as long as a hand-off may take. What GitHub does not answer stays. A list that could not be read starts anew once a complete pass ran on the very main that is live and no hand-off is under way. Until now an entry left only when another change asked to land.

Many changes add to the same few files: the updater and the templates, the release files, and the lists over the whole code. Two changes that both add to the same kind no longer leave each other alone, also when the files differ. One alone still does: of six readable cases from that week, a rule for one side would have refused all six and the rule for both sides refuses one. Notes that each change brings as its own file do not count. What this leaves open, a change to such a list beside code the list should name, is found by the joined run before the landing, where there is one, or by the next complete pass.

## Related work

```related-work-json
{
  "observedAt": "2026-12-22T07:28:07Z",
  "paths": [
    "src/localVerify/LocalVerifyService.ts",
    "src/localVerify/landingApart.ts",
    "src/localVerify/peerTrust.ts",
    "src/localVerify/serviceSeams.ts"
  ],
  "keywords": [
    "stale base",
    "moved base",
    "tested base",
    "release exception",
    "stacked"
  ],
  "semanticScope": "What happens to a full run, or to its finished pass, when main moves while it runs.",
  "mergedLookbackHours": 1500,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the development agent (35 projects), read 2026-12-22 07:27Z.",
      "locator": "evidence:get-projects-20261222",
      "matchCount": 2,
      "matches": [
        {
          "ref": "project:small-failures-big-delays",
          "decision": "reuse",
          "reason": "The owning project; it counted the lost runs."
        },
        {
          "ref": "project:pipeline-strategy",
          "decision": "set-aside",
          "reason": "Orders and measures the test line; it holds no rule for a moved base."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "git grep for the keywords under docs/specs at release 1.3.2349; the matching test line specifications were read at the places that concern a moved base.",
      "locator": "repo:docs/specs",
      "matchCount": 4,
      "matches": [
        {
          "ref": "docs/specs/local-verify-stale-run-retire.md",
          "decision": "extend",
          "reason": "This specification. The release exception of December 15 already lets a run survive a move of main; the December 21 section widens the same places and adds no second mechanism."
        },
        {
          "ref": "docs/specs/local-verify-stacked-tree-handoff.md",
          "decision": "set-aside",
          "reason": "Proves that the landing has exactly the tested contents. It is asked first and is unchanged; it cannot help when an unrelated change alters the contents."
        },
        {
          "ref": "docs/specs/local-verify-handoff-read-retry.md",
          "decision": "set-aside",
          "reason": "Repeats a failed read at the hand-off; it does not decide about a moved base."
        },
        {
          "ref": "docs/specs/local-verify-merge-authority.md",
          "decision": "set-aside",
          "reason": "Names who may merge and on which record; the place in the queue and the gate stay as they are."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "The 100 newest open pull requests filtered by the changed files above and this specification.",
      "limit": "Older open pull requests were not scanned by file.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 5,
      "matches": [
        {
          "ref": "PR 4936",
          "decision": "set-aside",
          "reason": "Lets a slow pull request check finish; no rule for a moved base."
        },
        {
          "ref": "PR 4948",
          "decision": "set-aside",
          "reason": "First retry of a main check with unknown history."
        },
        {
          "ref": "PR 4007",
          "decision": "set-aside",
          "reason": "When main turns red."
        },
        {
          "ref": "PR 4379",
          "decision": "set-aside",
          "reason": "Clean-up after a refusal for a missing release note."
        },
        {
          "ref": "PR 3893",
          "decision": "set-aside",
          "reason": "Refuses a change without a release note before it runs."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "git log of src/localVerify at release 1.3.2349, filtered by title for stale, base, stack and preview.",
      "limit": "Changes whose title names none of these words were not read.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 6,
      "matches": [
        {
          "ref": "PR 4655",
          "decision": "extend",
          "reason": "Landed the first version of this specification."
        },
        {
          "ref": "PR 4737",
          "decision": "extend",
          "reason": "Added the release exception that this section widens."
        },
        {
          "ref": "PR 4757",
          "decision": "reuse",
          "reason": "Local proof for a base moved by a release alone; asked first."
        },
        {
          "ref": "PR 4775",
          "decision": "reuse",
          "reason": "The walk over any number of certified releases; the new rule walks with the same reader and limit."
        },
        {
          "ref": "PR 4588",
          "decision": "set-aside",
          "reason": "Exact stacked contents; asked first and unchanged."
        },
        {
          "ref": "PR 4544",
          "decision": "set-aside",
          "reason": "Recovers failed hand-offs; a moved base still asked for a fresh run."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "The agent's project registry has one entry, the agent itself; the 35 projects above were read as well.",
      "locator": "evidence:project-registry-20261222",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

The rule of December 21 is not a second mechanism. It is one more answer to the question that the release exception already asks, in the same places, after the exact proofs.
