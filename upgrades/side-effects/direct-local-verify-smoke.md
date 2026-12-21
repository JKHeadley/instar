# Side-Effects Review — Local Verify test selection before a push

**Version / slug:** direct-local-verify-smoke
**Change class:** capability — ladder: entry: local-verify-direct-smoke
**Author:** Increasing Throughput, adapting the original Echo work in f2d3ec72 and 98b314aa.
**Reviewer:** Scaling the Test Line reviewed the source and tests.

## Seen before

Searched the original selector, the current smoke runner and the direct test inventory in pre-push-direct-tests.md.
Found that #4673 supplied discovery timing and #4675 supplied fixture tests. Later changes limited related discovery to import candidates and tested malformed or repeated failure rows.
Differs by adding the missing selector and exact execution checks while retaining those paths. Historical measurements and specification review describe the original work only.

## Decision points and authority

The hook reads Git status and tracked tests. The configured Vitest inventory limits the candidates. A clean, supported change needs a direct importer and both route files. Changed scoped tests are mandatory, as is the ladder audit on registry changes. Whole optional files fit around these within the existing case budget. The file cap is checked before collection. Required files alone over budget take the existing broad skip.

A missing prerequisite for eligible changes returns to related discovery. An unusable listing or a mismatch during collection fails closed. Each required or retried file must report a passing or failing outcome. Reports establish counts and outcomes only. Shared verification retains full authority.

## Interactions and rollback

Reading the inventory and scanning tracked files costs time. A local sample can miss indirect dependents. The existing discovery line records the final selection. No new cache, credentials, service, agent setting or migration is involved. Revert the port as a unit to restore the previous selection and retain the existing timing, related listing and tests.

## Evidence

The added unit cases cover selection and report validation. A private fixture drives the actual runner with controlled Git and Vitest responses. The independent review was static. Execution results belong to the current screen.
