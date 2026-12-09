# Union independent review: car V recut alone onto main

This evidence record covers car V's member composition 8c23bae18c6781b28b5696fa885cc3bb794b1825 (tree
19ee6a29efd48d3fedec6643d741fa4c60bceb6f), recut alone onto main fd22ba178da66bf7316694a4b6a077cac7a65337 by the
Chief of Staff's ruling so that it runs ahead of the waiting cars. The commit that adds this record adds this file,
its trace, and the removal of one never-green test described below.

It is the one review the merge verifier needs over the union of flagged paths for car V: the seven Local Verify source
paths. Each member was reviewed at its own exact commits, but no member trace covers all seven:
- the Local Verify chain, ending at f8e5035b93b1abfc66ca7f9ad6ad673e2bb92d7b: exact-evidence reuse within a bounded
  budget (0e06c5cc9b), its independent review record (6d20113e30), the refusal of flaky-retried main evidence
  (bd405eb5cc), and the refusal test kept inside its own setup scope (f8e5035b93), covering LocalVerifyService.ts,
  mainHealth.ts, peerTrust.ts and serviceSeams.ts; design: local-verify-squash-main-credit;
- CMT-3107, 00a8382b9d: rollback keeps its local previous copy and a custody record holds updates, with the line
  steward's custody wait, covering lineSteward/PeerSteward.ts, lineStewardRoutes.ts and wiring.ts; design:
  rollback-keeps-previous.

## Same source as the reviewed composition

The reviewer read car V's earlier composition b275fe9c1ffb0b9e325e9670b6b496d51aafdfa9 (tree
d76f7b1e650d00664c08ca79f56f28a0b8b222ff, stacked on 81657ef7f21c5add0d3ff90f380efa464e0dd7f2). This recut carries the
same two members with the same changed lines:
- zero-context patch identity of the Local Verify chain: d134b51360f8e38aef9cae3508dc79aaadce2c39 at its own commit,
  in the reviewed composition and in this recut;
- zero-context patch identity of CMT-3107: 33a6d2a1742c1460caee8916e6aa5dd203967b6b in the reviewed composition and
  in this recut (full-context identity 2c057dc10ee44d6bba306ad17b1fd98f9b43ffae, also identical);
- every one of the seven flagged source files, and tests/unit/localVerify/LocalVerifyService.test.ts, has the same
  blob in the reviewed tree d76f7b1e and in this tree 19ee6a29.
Only the base differs: main fd22ba17 instead of the stacked cars.

## The custody race and the pause

In PeerSteward.ts the steward checks for a custody record (line 333) before it closes test admission (line 342) and
installs (line 359). A record written between those points makes the install refuse before anything is moved
(UpdateChecker.ts lines 220-222), and the steward closes the reservation as superseded (lines 376-381). It returns
through waiting('custody-hold'), and waiting() releases the pause on that same tick (line 221). Later ticks stop at
the line-333 check before the pause can be taken again, until the custody owner removes the record. Tests:
line-steward-peer.test.ts lines 258 and 282.

## Second-pass review

**Reviewer:** echo-identity-and-security-levels, who wrote none of the members.
**Disposition:** CONCUR-WITH-NOTES, given at 13:47 PT on 2026-12-08 (message a120462c) for the source diff from
81657ef7 to b275fe9c at tree d76f7b1e, which is the same source carried here (see above). The reviewer's words,
verbatim:

> CONCUR-WITH-NOTES. I reviewed the seven flagged source files in the exact diff from 81657ef7 to b275fe9c; the checked tree resolves to d76f7b1e650d00664c08ca79f56f28a0b8b222ff. The local-main receipt is reused only for a healthy matching head, matching verifier/policy/Node/machine identity, an unbroken local lease holding, and a fresh full-evidence receipt. Equal-tree credit is capped at five per local baseline and does not advance that baseline; squash credit additionally requires authoritative merged-PR binding and identical audit inputs, otherwise it falls back to a local run. The custody precheck occurs before pause/reservation, and the race result clears pending state and releases the pause through waiting('custody-hold'); it does not charge a failed rung. Route returns 409 for that refusal. No material correctness blocker found in the reviewed paths. Notes: retain the exact-tree union trace, Mini screen, and final G1 as separate prerequisites; this is source concurrence only, not commit or release authorization.

Per the notes, this exact-tree union trace, the Mac mini union screen and the final merge-verifier check remain
separate prerequisites, and this concurrence authorizes no commit or release by itself.

## The flaky-retry refusal test is left out of this car

Two union screens of this recut (vr347, vr351) failed one test: "a flaky-retried full main green cannot reset the
baseline or earn reusable evidence" (tests/unit/localVerify/LocalVerifyService.test.ts) read a null anchor. That test
is new in this car: it is absent at 6d20113e, failed on out-of-scope helpers as first written at bd405eb5, and has no
green run in any form. A two-line fixture reorder did not fix it. By the Chief of Staff's ruling the fixture work
leaves this car, so the commit that adds this record removes that one test. The source guard it was meant to cover
(LocalVerifyService.ts: a main result with flaky retries never earns reusable evidence) stays, unchanged and
reviewed; its regression test returns as a later ordinary member: owner the test-line scaling session with the
one-decision-card session, due Wednesday 9 December 2026 at 12:00 PT (Chief of Staff ruling, 14:19 PT). No source file
changes; the seven reviewed source files stay byte-identical to the reviewed tree.

## Evidence and effects

An earlier separate read that wrote none of it found no path that counts a run as verified without running it beyond
exact-evidence reuse bound to the same tree, verifier, policy, machine and age; the custody hold only blocks installs;
no authority widens. The one gap it noted, flaky-retried evidence earning a reusable receipt, is closed by the
refusal above.

Reverting this record changes no source or test bytes; it only removes the union review evidence.
