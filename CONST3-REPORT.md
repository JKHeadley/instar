# CONST3 report: constitution-check decisions applied to the PR description route

Rules followed: no tsc, vitest, npm, pnpm, node, git commit or git push were run, and no tests were run. All work was read and edit only, inside this worktree. **Nothing below has been compiled or executed.** The first gated run needs to run tsc and the focused suites listed at the end.

## Decisions

1. **The guard refuses only what it is shown (Signal vs Authority). Done.**
   - Refused: a REST payload whose parsed JSON or form fields include `body`, and a GraphQL `updatePullRequest` whose `input` visibly carries `body`.
   - Allowed and recorded as `unverified-raw-edit`: an opaque payload (`--input`, `@file`, stdin, `-T`, a shell variable, or a GraphQL text that only names the mutation).
   - Allowed and not recorded: title-only edits.
   - `gh pr edit --body-file` stays refused, because its flag shows it changes the body.
   - Files: `src/core/prDescriptionGuard.ts` and `tests/unit/dangerous-command-guard-pr-description.test.ts`.

2. **Reserve floors. Done.**
   - `deliveryReserve()` returns:
     - 3 s with no samples;
     - the largest observed time plus 20% for 1 to 49 samples;
     - the p95 at 50 or more samples.
   - An operator setting is used as is, with no floor, and is logged whenever it changes.
   - The guard's lookup budget is now the 10 s ceiling minus the time already spent minus the exit reserve.
   - Files: `prDescriptionDiff.ts`, `TrustJourneyRuntime.ts`, `prDescriptionGuardCli.ts`, and the dispatch-fence and guard tests.

3. **The cap of 3 open requests. Done (spec only).** Its source is stated, and the spec says this PR does not change it.

4. **Canary budgets. Done.**
   - Write and approval runs are capped at 3 a day; read-only probes and write checks are capped separately at 12 a day.
   - A half-open run needs a write run to be left.
   - Files: `prDescriptionCanary.ts`, the registry, and the canary tests.

5. **Settle pending on Retry-After. Done.**
   - New `readback.nextReadAt()`.
   - A final settle answers 202 with `retryAtMs` until 2 h after the dispatch.
   - A Retry-After read is capped at 2 h.
   - The job prompt was updated and its expected duration raised to 30 minutes.
   - Files: canary, readback, and the `server.ts` wiring.

6. **Concurrency ceiling of 4, adaptive. Done.**
   - `LiveRead.rateLimited` is set on a 429, or on a 403 with Retry-After or no remaining quota.
   - The ceiling halves down to 1 after a rate-limited pass and grows back by one after each 10 quiet minutes.
   - The spec marks the ceiling as chosen, with a revisit point.

7. **Self-heal before notify. Done.**
   - Before anything is recorded, there are 3 repair re-reads (at 1, 2 and 4 minutes), ending 45 minutes after dispatch.
   - The Chief is never told while a replacement edit is progressing: a pending card, or a newer dispatch from the same baseline, from the observed text or with the same intended text, whose readback is not yet in.
   - Registry bounds: `boundK` 91 and `perTargetBoundK` 89.

8. **Close the Loop. Done.** Every open result is listed whatever its age; closed results stay listed for 7 days.

9. **Verify the state. Done (wording).**
   - Readiness now claims route health only. The canary is labelled as route proof.
   - Each real dispatch's readback is named as the proof of the serving account's write.
   - Files: readiness header, spec §6, decision points.

10. **Canary lifetime. Done.** The spec's teardown section was rewritten: the canary is torn down only when the feature is retired.

11. **Multi-machine. Done as the fallback.**
    - The signed mesh read (`meshSignedRead`) is the only cross-machine path, and it has no command that relays another agent's canary. Building one needs an authorization review.
    - The `machineId` setting was added. It may name this machine; naming another machine is refused with the reason `source-on-another-machine`.
    - The code stays local-only, and the spec records the decision.

12. **Team. Done.**
    - Both closure capabilities are now delivered through `messageRouter.send`: one to the calling session, one to the Chief of Staff conversation's session.
    - No topic line carries a capability.
    - `closedVia` `caller-topic` was renamed `caller-session`.

13 and 17. **Split parts. Not built.** It needs a new record type, a reader-version bump, an approval gate on the predecessor part, and a proposal path that does not start from an agent's call. Doing that blind, with no compiler or tests, was too risky. The spec records the decided design, states plainly that it is not built, and keeps the shipped behavior consistent with the code (the agent cuts the parts).

14. **Fleet gated on CMT-3091 or an owner exception. Done (spec).**

15. **Readiness backoff. Done.**
    - Per-repository backoff: 15 minutes, doubling up to 24 h.
    - A breaker opens after 5 consecutive failures, and at most 10 repositories are checked per pass.
    - The state survives a restart.
    - New `pr-description-readiness-checks` controller.
    - The canary-pull test clock was updated to match.

16. **Truthful provenance. Done.** The scripted receipt now carries `scriptedBy: 'pr-description-canary-fixture'`. The field was added to the `Receipt` type and to KNOWN.

18. **Graduation by case coverage. Done (spec).** Seven listed cases, two reviewers, and a minimum of 3 days.

## Other changes

- Internal ids, session names and topic numbers were scrubbed from the spec and from the touched comments and test names.
- The awareness file and the upgrade notes (`next` and `side-effects`) were updated.

## Not done, or open

- Decisions 13 and 17 in code.
- Because the spec body changed, the spec's review digest must be re-stamped.
- An older reader drops a receipt that carries `scriptedBy`. Only the fixture writes that field.
- The capability messages are stored in the local message store.
- The new convergence bounds have not been measured.
- Run first:
  - tsc;
  - the unit tests for the guard, readback, canary, canary-pull, readiness and dispatch-fence;
  - self-action convergence;
  - the integration and e2e tests for this route.
