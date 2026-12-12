
<!-- bump: patch -->
## What Changed
The standards registry gains two articles in The Substrate, both approved by the owner on 1 December 2026: *Claims Carry Their Evidence and Its Limits* and *Deadlines Reflect the Work and the Wait*. The first says a claim an agent relies on keeps its source and says only what the evidence supports, including what was not checked. The second says a deadline comes from the work that can be done and the waits that can be verified, and that work which can be done now is done now.

The Substrate family review is recorded afresh against the new text. No behaviour changes.

## Why
The two articles were approved on 1 December, prepared on 2 December and never reached main. This carries the same rule text onto current main.

## What to Tell Your User
Two of the rules I work by are now written into my standards: when I tell you something is missing or never happened, I say where I looked and what I could not check; and when I give you a longer time, I name the real work or the real wait behind it.

## Summary of New Capabilities
No new capability. Registry text only; both articles are documented-only until 22 March 2027.

## Evidence
No test, build or suite was run by the author. On the tree after the change: `generate-standards-hierarchy --check` reports clean with 53 relations; `lint-documented-only-countdown` reports clean with 6 article countdowns and 39 sub-obligation countdowns; `lint-registry-insertion-placement`, `lint-registry-tree-parentage`, `lint-standard-code-backreference` and `lint-no-direct-standards-registry-path` report clean; `standards-coverage` reads 110 articles with The Substrate's review current.
