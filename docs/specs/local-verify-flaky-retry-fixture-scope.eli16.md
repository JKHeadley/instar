# Flaky Main Receipt Test Fixture — Plain-English Overview

> The one-line version: keep the regression test focused on whether a flaky main result is refused as reusable evidence, while using only helpers that exist in that test's scope.

## The problem in one breath

The new regression test checks that a main verification result with retried tests does not reset the baseline or become reusable evidence. Its first draft called a state-directory helper from a different test group and then called an input-reading helper that this test setup does not provide. That made the test fail before it could check the behavior it was written to protect.

## What already exists

The local verification service persists peer trust state and can restart from that state. The test setup helper creates an isolated temporary state directory and records any verification jobs it launches. Nearby tests already cover ordinary green main results and the baseline behavior they are allowed to update.

## What this adds

The test now obtains its state directory from the setup instance it already created. After restarting the service, it checks that a new verification job was launched, instead of calling an out-of-scope helper to inspect the job input. This leaves the test aimed at the important promise: a result with flaky retries must not supply reusable full-run evidence or reset the baseline.

## The safeguards

The production service code is unchanged by this fixture correction. The test still checks the baseline due state, the unchanged baseline timestamp, unchanged equal-tree credits, persisted anchor head, and absence of full-evidence status before restart. Its positive full-result case remains unchanged elsewhere in the same test group.

## What ships when

This is a test-only correction in a verifier member. It should be screened on the Mini and committed with its own development trace and side-effects note. The composed verifier carrier still needs its separate union review trace on the final tree.

## What you actually need to decide

Does this narrower fixture correction let the regression test run its intended checks without changing product behavior?
