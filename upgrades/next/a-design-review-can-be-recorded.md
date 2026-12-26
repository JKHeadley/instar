# A design review can be recorded, so design work can reach the strongest model

## What Changed

The review program has two new options, --all and --record. With both, every available reviewer reads the design once, and the server records which model answered and what it concluded. The review steps now name this one command instead of one command per reviewer. Installed agents get the new step with the update.

## What to Tell Your User

Nothing to do. Later design work can use the strongest model once a review has shown that the login may use it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Read on 26 December 2026: nothing on the main version writes the record. In the seven days before, no design start was refused because of the missing record. The proof with a real design session follows after installation; until then this is built, not proven in use. Ten planned cases fail without the change and pass with it. One of them starts a design session before a review, after a refused review and after a successful one; only the last one reaches the design model. All answers in the tests are made up.
