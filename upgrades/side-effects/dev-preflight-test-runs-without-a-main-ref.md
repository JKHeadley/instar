# Side effects: the dev-preflight test runs where there is no main ref

Rung 3 (a failure found only at the end of a full run). `tests/e2e/dev-preflight-cli.test.ts` failed two full runs on 9 Dec (#4480, #4488), and it is red in every pre-run Mini screen whatever the change: a control screen of plain main failed the same way. So no screen can tell a real preflight failure from the sandbox. Cause: inside preflight's lint chain, `scripts/lint-deferral-carrier-resolvable.mjs --staged --enforce` needs `origin/main` or `main` to scope itself; the Mini screen copy has neither, so it prints "could not determine scope (no-merge-base)" and exits 1, which stops preflight.
(The two full-run failures were most likely another test failing inside preflight, `capabilities-discoverability` on #4480; this change lets the screen see such failures before the full run.)

## Summary
The lint script reads an optional `INSTAR_DEFERRAL_LINT_BASE`, tried only after `origin/main` and `main` both fail to resolve, so on any checkout with a main ref it is ignored (Throughput 39e5f97e: an inherited value must never narrow a real scope); when unset nothing changes. A value that does not resolve still ends in `no-merge-base`, so an unknown scope never becomes a pass. The e2e test sets it to `HEAD` only when the checkout has neither `origin/main` nor `main`. A new unit test covers the ref present and absent, and the setting set, unset, unresolvable, and ignored beside a main ref.

## Over-block
None.

## Under-block
In a checkout with no main ref, the deferral-carrier ratchet inspects no specs (scope = HEAD). That is only the sandbox case, where it inspected nothing before either (it refused). Machines with a main ref are unchanged.

## Fit
Two lines of logic in one lint script, the e2e test, one new unit test.

## Self-action
None.

## Signal and authority
Unchanged.

## Data and state
None.

## Rollback
Revert this commit.

## Screen

Mini run-461 (groups A+B together, Turns 96c86fe6): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc 0, lint 0 (orphan-deferral check included). Screened tree 308e9f7d; this tree adds only the release-note fragment.

## Second-pass review

**Reviewer:** echo-increasing-throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 217d3245-bf5a-4133-847a-7b6306ff5d0c, harm-only, one round: "A: CONCUR. The override is now only a last resort after origin/main and main fail to resolve, so an inherited value cannot narrow scope on a checkout with a main ref."
