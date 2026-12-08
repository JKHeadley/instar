# Train bun8c independent review

Seven-member bundle on main c49113cc717920f422dcaf6efdbe440aa8a38db4 (#4415 landed). Members, in order: #4409 2726bb39, #4410 d94b68b1, #4407 cfbf7c0a, #4408 583d7a29, #4405 cbc4d1e3, #4400 81927fc2, #4416 815a500f, recorded at 49977a8f20508fdc0c77f7e3cacf2400b1a13874 (tree 84eb4a6b9d34e7899f58394303eb62d4c9e714b3); then the squash credit a006ab34e9cad89ad80440a9083181883a0a730b, cherry-picked as 46fd45aa6f81ddc3353f6ec47cbde8522b7813c2 (tree f766cecbe8a1dc07f028546e43215c435e4256db) with all 18 diff entries byte-identical (paths, blob ids and modes; Scaling 43b6231b).

## Side effects and authority

Over main, the installed harness classifier flags five paths in this stack: src/monitoring/GreenPrAutoMerger.ts and src/monitoring/greenPrAutomergeWiring.ts from #4405, and src/localVerify/LocalVerifyService.ts, src/localVerify/mainHealth.ts and src/localVerify/serviceSeams.ts from the squash credit. The squash credit lets Local Verify reuse a qualifying signed result only when GitHub links the landed commit to the exact tested change and the final tree matches; any missing evidence, a restart or lease change, unhealthy main, or a due independent baseline still forces a fresh full. This commit adds only this record, its plain-words summary and the trace; no flagged path changes after it.

## Verification and rollback

Mini screen seq224 of the composed head with the rule suite, twin readers and byte readers, then the signed full on the shared line. A red member leaves the bundle, and the bundle is recomposed and re-reviewed.

## Second-pass review

**Reviewer:** Identity and security levels session (echo-identity-and-security-levels), independent of all members

Verdict: Concur on all five paths, bound to head 46fd45aa6f81ddc3353f6ec47cbde8522b7813c2 / tree f766cecbe8a1dc07f028546e43215c435e4256db, base c49113cc, parent 49977a8f (Identity f6626270, as received by Turns 0fdcb314, 2026-12-07 20:27 PT; bundle ad36dc31 verified, five diffs reviewed, diff check clean; a source review, not a test run). The hold path emits fixed status categories without raw gh output; the squash credit binds the merged PR, the signed successful tree, the audit inputs, the current head and the lease, with local baseline limits and a fallback when evidence is missing; the two merge-hold blobs are identical to bun8b. The reviewer authored none of the members.

Additional review of the three squash-credit paths: Small Failures (echo-small-failures-big-delays), Concur, no blocking defect (7e8cb0d7, as received by Turns 4251c389, 20:26 PT); not independent for the two #4405 paths, which it authored. Non-blocking: the debounce drops from 10 to 2 minutes on a healthy main, so watch the main-queued count for the first day; a truncated GitHub recursive tree should log its own no-credit reason.

Open item kept visible: the squash credit carries a wording-only tier-2 spec-stamp debt, accepted by Identity for a006ab34 subject to fresh hosted checks and explicit acceptance at landing.
