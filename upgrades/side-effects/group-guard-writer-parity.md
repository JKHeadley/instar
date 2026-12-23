# Side-Effects Review — Group: Guard writer parity

**Version / slug:** `group-guard-writer-parity`

**Change class:** correction — corrects: observed: the update guard test spent 90.841 seconds on the Mini repeating the same cases on equivalent installed code — surface: the update test compares the two scripts and checks representative outcomes directly

## Summary of the change

Harm. The unit group finished last in 14 of 16 full runs. The update file repeats 485 initial installation cases on this base, up from 432 on December 19. The Mini baseline took 90.841 seconds for 449 cases. The estimated saving of up to 15 seconds per full run is unmeasured.
Smallest change. No setting removes the repeated work. Compare both installed scripts, allowing four named comment blocks and one trailing blank line, then check a pass, refusals and logging on the updated script.
Left out. Keep the full initial installation and template cases, cross-writer checks and all production guard code unchanged.

## Composition

The updated writer test uses the same existing fixture as the other writers. It asks for the initial and updated copies in a single temporary root. See upgrades/side-effects/guard-writer-parity.eli16.md.

## Decision-point inventory

The comparison accepts four known runs of comment lines and one extra final newline in the updated script. It compares every remaining line, including indentation. The second test runs the update writer on three inputs and verifies the refusal log.

## 1. Over-block

An unrelated comment or new blank line can fail the comparison. That is deliberate. The first differing normalized line and the two values let the reviewer decide whether the full cases should return.

## 1b. Simplest robust route

Keep all initial and template cases and the cross-writer checks. Keep.
Compare the two installed outputs and exercise the updated script directly. Keep.
Strip all comments, assume the template matches or edit production scripts to force parity. Cut.

## 2. Under-block

The named blocks start on specific comment lines. Each replacement runs once. It stops at the first line without the expected comment prefix. New executable lines remain visible. If the installed scripts need to diverge, restore full update coverage before accepting divergence.

## 3. Level-of-abstraction fit

The test compares the generated shell scripts. Checking TypeScript source would miss differences introduced when rendering strings. The setup template intentionally lacks the pull request check under docs/specs/dangerous-command-guard-fail-closed.md.

## 4. Signal and authority

Under docs/signal-vs-authority.md this is test evidence only. No production permission or hook changes. A green comparison cannot authorize a command.

## 4b. Judgment-point check

The test uses exact equality after the named exceptions. It makes no judgment about whether two different commands do the same thing.

## 5. Interactions

The initial suite runs from the installed hook path. The update fixture runs its generated script in the same isolated root it used before. The existing shared checks still exercise all writers. The full template cases remain separate.

## 6. External surfaces

Only test output and duration change. There is no external API or release behavior change.

## 7. Multi-machine posture

Every worker builds its own local fixture. The comparison uses files from the same test and has no dependence on another worker finishing. Timing comparisons use receipts from the same Mini.

## 8. Rollback cost

Revert the two test files to restore the repeated cases. No migration is required.

## Conclusion

Tier 1. A test-only change with a measurable baseline. The proposed full-run saving is an upper estimate.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The comparison is bounded by the two generated files and the smoke test sends three inert inputs.

## Evidence pointers

The Mini before receipt scr-s424v4-c2470f36 records 90,841 ms for update, 91,536 ms for initial installation and 93,895 ms for the template. The new Mini time will be recorded after the focused screen. The initial comparison covered 003fec91 and 6a2df26f.

## Related work

The earlier split allowed three workers to run independently. The full cases remain in the initial and reference suites. Dedicated input and safety-level coverage is separate.

## Seen before

- **Searched:** All three anchor files, the shared fixture, the initial and update writers, and the reference template.
- **Found:** Two installed scripts with four differing comment blocks and one trailing blank line. The template has different executable instructions by design.
- **Differs:** The comparison reports unexpected differences and the updated script still demonstrates acceptance, refusal and logging.

## Second-pass review

**Reviewer:** Independent test reviewer (jobs_review)

I concur with the Tier 1 test-only correction under Rules 48, 51 and 116. Keep the full initial and template suites and shared checks. Keep the generated-script comparison and direct update checks for acceptance, refusal and logging. Cut broad comment stripping, assumed template parity and production edits. The comparison preserves executable lines and detects unequal lengths. Rule 70 limits the timing claim. The Mini baseline covered 449 cases versus 485 today, so full-run savings remain unmeasured. Trust and coherence are Values. I agree with the advisory’s zero findings and reviewed the excluded side-effects artifact separately. I ran no tests.

Small Failures separately reviewed the patch and tested mutations at each of 1,893 lines of the installed guard. The comparison detected every inserted executable line.
