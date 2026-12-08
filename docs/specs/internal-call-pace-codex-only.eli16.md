# Weekly-pace skip applies to Codex only — plain-English overview

## What this is about

Instar sometimes makes small "internal" model calls of its own: summaries, checks and folds that no person typed. For each call it picks one of the signed-in subscription accounts to pay for it. Pull request #4400 added a new rule to that picker: skip any account that is on pace to hit its weekly limit before the week resets, so an account that is burning fast gets a rest.

That rule was written with Codex accounts in mind, where we read real weekly usage windows. But the picker is shared. Claude internal calls go through the same function, so the new rule quietly changed which Claude account answered internal calls too. Nobody had decided that.

## What changes

The pace skip now runs only when the account family is Codex. For Claude, the picker goes back to exactly what it did before #4400: among the accounts that are allowed at all, take the first one in the usual order (the soonest weekly reset first, with the most room breaking ties).

Nothing else moves. No account is newly blocked, no setting is added, and no stored data changes. Codex behaviour is identical to today.

## Why it is safe

It is a one-condition change in one function, with a test that checks both sides: a Codex account on pace to hit its wall is still skipped, and a Claude account in the same state is no longer skipped. Rolling back is a plain revert.

## What it does not decide

Whether Claude accounts should get their own pace rule is a separate question. This change only removes a rule that reached Claude by accident.
