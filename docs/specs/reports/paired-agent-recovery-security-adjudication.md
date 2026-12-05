# Independent Security Adjudication and Final Scope

The fresh reviewer /root/pairing_external_security_adjudication did not author the original spec review. Its source/log assessments are recorded here as attributed evidence, not as tests run by that reviewer or as Identity approval. Final packet/read and external receipts remain separately required.

## Immutable Main Attribution

The reviewer used git show to compare main d3504d3f64c72a1f6665b6b5f517d7b4059c3f27 with candidate c7c813c20460e33a55c2b849760bb6ea13d47730. Behavior, not whether a faulty line was new, determines attribution. Severity describes a mechanism, not a proven production exploit.

| Finding | Attribution | Main evidence | Final scope/disposition |
| --- | --- | --- | --- |
| Audit lookup uncertainty becomes empty writable authority | Inherited, High | Manager279–284 and1702–1708 already initialize empty without audit evidence. | Not worsened; actual no-follow profile/audit absence checks correct it. |
| Non-string operation restrictions fall through to defaults | Inherited, High | Manager1702–1708 adopts parsed data;1463–1473 performs string membership then defaults. | Not worsened; both operation arrays validate string elements and retain legacy string compatibility. |
| New repair instruction omits provenance/current authority | Introduced, High conditional on repair | Main had no typed-error recovery instruction. | Shared manager/HTTP/MCP instruction now requires provenance and current grants/revocations; no valid-backup shortcut. |
| Dangling profile link treated as first-run absence | Inherited, High | Main281 follows link via existsSync,1703–1708 initializes empty,268–272 replaces path. | No-follow profile-entry evidence preserves the link and refuses absence inference. |
| Retained object authorizes after repaired map removes peer | Inherited, High | Main reload1662–1664 replaces map;helper1389–1394 trusts the supplied object. | Current-map peer/key lookup and current eligibility replace snapshot authority. |
| Missing/unbound pin still grants credential eligibility | Inherited, High | Main helper1389–1394 has no pin binding;inbound372–385 uses it directly. | Identity includes this dependency here: valid acceptable Ed25519 pin plus real protocol fingerprint binding, with legacy readability but no unsupported eligibility. |
| Persisted via masks current pause during Finish | Inherited, High | Main withPausedVia1743–1753 and core flow335–337;otherwise valid Finish/signature/approved-invite checks remain. | Unchanged; Identity assigns a separate High change owned by Echo, reviewed by Identity. Candidate worsening/dependency must still be reported. |
| New typed quarantine rejects ordinary inbound rather than explicit refusal | Made reachable, Medium | Main inbound346 lookup was uncaught, but normal read/JSON failure became empty viaManager279–284;bootstrap684–698 catches before passage. | Whole evaluation translates only typed unavailability into explicit block/metric/log; unrelated errors still throw. No false fail-open/crash claim. |

Six of the eight primary behaviors already existed on main; two were introduced/made reachable. Inherited is not a waiver. Identity includes current-key/pause dependencies and the two earlier preservation/guidance findings in this correction. The private original eight-row table retains exact comparison details.

## Additional Findings and Identity Ruling

The current helper's omission of invitePausedReason is inherited, High and conditional on such a record state. Main helper1389–1394 omitted it while inheritance1187–1200 could retain a pause and set trusted/mutual identity. Identity includes pause enforcement in the current credential helper here.

The fingerprint operation list ignoring blockedOperations is inherited, High and unchanged: main manager510–521 builds the list, inbound437–443 trusts it, while name/key permission checks1463–1469 enforce explicit blocks. Identity assigns it separately with the persisted-via/Finish defect. Echo owns the next combined change; Identity reviews. Chief directs spec preparation once the pairing candidate freezes for final review, upload after this upload without waiting for release, and effort/review-ready scheduling in Thursday10:00Pacific status. No unapproved repair date is invented. The source trace and defensive-control plan are recorded in the named private handoff.

Identity's two earlier findings also belong here: fleet empty guidance must require complete fresh results, and backing damage before a scheduled save must be preserved even when no reload ran. Narrowing the original startup/reload-only claim was not a repair for that write risk.

## Accepted Current Implementation

- Exact validated/written raw bytes, not serialized mutable memory, anchor backing validation. Map exposure and save check current backing state; only explicit reload adopts replacements.
- First creation proves disk absence independently of tentative in-memory profiles. Quarantine latches before reporting and escapes explicit mutators before callbacks. Timer/flush consume only typed failures safely.
- Current pin/fingerprint/source/state/level and active pause decide credential eligibility. Missing/unbound/weak pins and removed/changed/downgraded snapshots refuse; real unchanged current peers still work.
- Whole inbound evaluation returns typed refusal for later guarded reads as well as the first lookup, preserving unrelated-error behavior.
- Fleet guidance requires valid complete fresh empty queried responses and no failures/stale result.
- Existing atomic-write/audit durability and cross-process races remain explicit limits; no general durable-revocation or CAS claim is made.

## Test Semantics Independently Assessed

The reviewer explicitly accepted replacing the stale-manager null assertion with typed unavailability while retaining a trusted-after-explicit-reload control. It also accepted real bound Ed25519 positive fixtures in place of fake identifiers; negative authorization assertions must remain. The later replication and HTTP fixtures were found to have the same unbound-positive problem and changed to actual protocol-bound keys; the final reviewer must inspect those exact changes and the final receipts.

## Completed Reviews and Verification History

The first completed Laptop review of2f7ee6da ran2026-12-03T04:26:33Z–04:26:52Z, modelgpt-6.2-astra, statusok, verdictSERIOUS ISSUES. A later completed input4b399117 at04:36:20Z–04:36:38Z returnedSERIOUS with two findings. The corrected c7c813c2 review at04:47:51Z–04:48:09Z also returnedSERIOUS. These verdicts are retained, not renamed clean. Operational pre-launch timeouts were diagnosed separately and routed to Throughput; they are not completed reviews.

Historical booked checks passed171,176,182 and220tests on their named earlier trees. The final accepted-scope RED on M5 tree744bcee8 produced7new unit failures/25passes and3new integration failures/6passes, all intended. Production source then passed typecheck and focused batches on cbcca801, c8c2847e and2ca9bd60 after explicit test-contract/identity-fixture corrections. Combined receipts bind unchanged production source and final test blobs:391passes/15files (352unit26integration13lifecycle). This is a composite receipt, not a full-suite or single-tree result. The final source/test tree2ca9bd60 typecheck passed. That was historical evidence. The last scoped external did run on2b918f25 and returned SERIOUS; current disposition and receipts follow.

The independent source review on cbcca801 found no new blocking source issue within Identity's accepted scope and concurred with runtime and reviewed fixture semantics, pending completed GREEN and truthful aligned documents. This document does not replace the required exact final-packet read. Identity security admission and normal complete release gates remain held.


## Latest Independent Disposition and Current Evidence

The final2b918f25 pass completed07:16:45–07:17:09UTC onDecember3, gpt-6.2-astra, SERIOUS ISSUES. An independent main/candidate table found a new direct-key grant regression under duplicate fingerprint ownership, inherited live-link handling newly required for the baseline guarantee, and a newly reachable typed-refusal mismatch. Identity27536d27 admitted the narrow implementation, not release. No fifth external round is authorized.

Independent source/test review CONCURs with4ea937d7 and its ten new unit/two integration/twoE2E cases. RED8c74d8ed reproduced11intended failures with51controls passing. ExactGREEN4ea937d7 passed405tests across15files, all6batchesexit0. Current typecheck remains pending Studio. Final documentation-only packet review, Identity release admission, normal hooks and full shared verification remain required; a historical391-test composite is not the current result.
