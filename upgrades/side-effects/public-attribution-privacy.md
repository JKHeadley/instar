# Side-Effects Review — Keep private sources out of public records

**Change class:** correction — corrects: observed: generated records exposed conversation identifiers and excerpts, and signed private view links reached tracked files — surface: attribution markers, generated guidance, carrier ledgers and the pre-commit hook.

## Second-pass review

**Reviewer:** Echo Bugs independently reviewed the marker, migration, ledger and staged link check and concurred. Only release records were added afterward.

## Summary of the change

The public marker carries no identifiers and cannot substantiate a claim. Private source search explicitly selects a resolvable marker so results still have distinct identities. New and upgraded instructions keep quotes and identifiers in the private log. The carrier check reads only the keys of the ledger. A fresh ledger now records verified membership only. Consumers that relied on excerpts must consult the private registry.

## Interactions and limits

The Git check reads added lines from the index. It refuses signed view links in those lines, including copies. The check looks for literal signatures on one line. Encoded query delimiters and links split across lines are outside this check. Unchanged historical lines stay in place. This does not revoke links or scrub arbitrary hand-written quotes. Private logs and executable topic bindings are unchanged.

## Verification and recovery

The tests exercise the marker, migrated instructions, local HTTP responses and a disposable Git index. A rollback would restore the old public writers, so suspend public ledger generation until the privacy fix is restored.

## Seen before

- **Searched:** main history for attribution, privacy, private view links and prompt text leaks.
- **Found:** 30 Nov 2026: prompt text leaks fixed (#4167); 3 Dec 2026: a person name replaced by a role in a spec; 10 Dec 2026: memory privacy and pre-commit invariants (#4552).
- **Differs:** those removed single leaks or guarded memory; this keeps conversation identifiers, excerpts and signed private view links out of every generated record and checks it at pre-commit.
