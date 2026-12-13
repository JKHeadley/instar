<!-- bump: patch -->

## What Changed

The deferral-carrier lint reads an optional `INSTAR_DEFERRAL_LINT_BASE`, used only when neither `origin/main` nor `main` resolves. The dev-preflight end-to-end test sets it only in a checkout without a main ref, so that test no longer fails in test copies that have no main branch. Checkouts with a main ref behave exactly as before.

## What to Tell Your User

Nothing to do. A test that failed on some test machines whatever the change now runs correctly there.
