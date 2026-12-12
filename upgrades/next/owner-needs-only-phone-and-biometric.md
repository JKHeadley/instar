
<!-- bump: patch -->
## What Changed
The standards registry gains one proposed article in the Interaction family, *The Owner Needs Only a Phone and a Face or Fingerprint*, a child of *Mobile-Complete Operator Actions*. It says that when the person is the owner, their phone and a face or fingerprint check are all they need to approve or reach anything; that a flow which sends the owner off the phone has failed even when every part of it worked; and that an approval already given in words is not asked for again item by item.

The article is marked proposed. The Interaction family review is recorded afresh against the new text. No behaviour changes.

## Why
The owner gave this rule on 24 November 2026 after a phone-linking test was called a pass although he had been sent to a computer to finish. It has been kept as a memory note since and was never written down.

## What to Tell Your User
One of the rules I work by is now written into my standards as a proposal for you to approve: when you are the owner, your phone and a face or fingerprint check should be all you need, and a test where you could not finish on your phone is a fail, not a pass.

## Summary of New Capabilities
No new capability. Registry text only. The check that would enforce the article is tracked (commitment CMT-4100) and not built, and the article says so.

## Evidence
No test, build or suite was run by the author. On the tree after the change: `generate-standards-hierarchy --check` reports clean with 54 relations; `lint-registry-tree-parentage` reports clean; `lint-registry-insertion-placement` reports clean with 111 articles; `lint-documented-only-countdown`, `lint-standard-code-backreference` and `lint-no-direct-standards-registry-path` report clean; `standards-coverage` reads 111 articles with the Interaction review current.
