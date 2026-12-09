<!-- bump: patch -->

## What Changed

Developer tooling only; nothing an installed agent runs behaves differently.

- **One preflight command.** `node scripts/landing-preflight.mjs <PR number>`, or with `--branch <ref>` before a pull request exists, runs every landing refusal that needs no test run and prints all of them at once with the way to clear each: the covering independent review for flagged paths, code-owned paths, the pull request description checks, the change class line, the decision record, the release note, the rule-book pairing line and the draft state. It calls the landing tool's own judging code wherever that code can be imported. Two parts could not be imported and are copies: the required-review check and the order in which the verifier's independent-review judges are called; nothing compares them with their originals, so a stale copy costs one lost test run. It first says whether the head still merges into its base, from GitHub's answer or a local trial merge, and when no independent review counts it names the one closest to counting and the single thing to change. It also runs the secret scan that until now ran only on GitHub after the push, with the same gitleaks options and the head's own exceptions file; a scan that could not read the commits is reported as could not run, never as clean. A check that could not run, including a missing TypeScript parser, is reported as could not run and counts as a refusal, never as a pass. The command exits 1 when anything refused or could not run. It does not cover the test run itself, a head that moves, or main turning red. Run from a copy outside the repository it takes the agent home as an option; its read of the landing floor follows that option only once the landing tool accepts a home, and until then that one row says could not run instead of answering from another home.
- **Push hook.** Where the project has not been built, the push hook used to skip the Stage-B certified-source check with one warning line. It now runs the half of that check that needs no build and stops the push when a certified file has drifted. The evidence-digest half still needs a build and is reported as not run. The check tool gains a `--check-code` mode for this; its existing `--check` mode is unchanged.

## What to Tell Your User

Nothing to do and nothing changes in how I work for you. This is a tool for the people and agents who build me: it finds paperwork problems in seconds, before a long test run instead of after it.

## Summary of New Capabilities

- No new capability for an installed agent. Developers get `node scripts/landing-preflight.mjs` and a push hook that checks certified files without a build.

## Evidence

Not reproducible in dev — the preflight's value is a full test run not wasted, which only shows on the shared test line. From 5 to 8 Dec 2026 at least eight full runs of about 55 minutes each were lost to refusals that take seconds to check, and one pull request reached the full run with a drifted certified file because the push hook had skipped the check on an unbuilt tree. The change adds one unit test that `--check-code` passes on the bound tree without a build, and a new unit test file for the preflight. The preflight's unit test file now covers: every check runs even after a refusal, the exit code, could-not-run never reads as a pass, the secret scan's reading of gitleaks exit codes, the merge-conflict row, the closest-review wording, the agent home never borrowing another home's floor, the usage text, and a start through a symlinked path. Those tests had not been run when this note was written. The command itself was run on 8 Dec 2026 against 28 open pull requests from a scratch copy: 11 would have been refused after a green full run and 17 were clean. Its read of the landing floor and main health was not exercised in those runs.
