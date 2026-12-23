# Side-Effects Review — Rental Request Size

**Version / slug:** `group-rental-body`
**Change class:** correction — corrects: observed: the Studio refuses a full rental preparation request before machine authentication — surface: paired machine request parsing

## What this composition holds

The first rented rehearsal stopped before guest launch. Operations reproduced HTTP 413 with a 336,596-byte preparation request on the installed parser. A small request passed. The failed run did not preserve the original HTTP error.

## Decision points

The parser recognizes POST on the exact rental path beside the existing machine routes. The caller must present an active remote machine identifier, a fresh timestamp and all signature headers. These headers alone can make the server read up to 12 MiB. The handler still verifies the signature on the complete message. The controller retains its own 8 MiB limit.

## Self-action

Parsing does not order a server, start a test, change a booking or grant credit. No retry is added.

## Class-Closure Declaration

The existing request limit still bounds the read. The unit test checks the exact route, absent and incomplete headers, a neighboring path and an oversized request. The integration test sends a signed list through the parser and machine authentication to the local socket. The end-to-end case in tests/e2e/multi-machine-http.test.ts sends the same full list to an unbooked server. The signed request reaches the controller and receives HTTP 409. The unsigned request receives HTTP 413 before authentication.

## Signal vs authority

Header checks select a byte limit. Only the existing machine authentication and controller binding authorize the exchange.

## Multi-machine posture

The Mini sends the request. Only the receiving Studio needs the update. The two machines keep the same message format.

## Rollback cost

Reverting on the Studio restores the earlier rejection. No state migration is needed.

## Related work

The paired machine parser already recognizes the API prefix. The rental controller uses a separate path. The previous integration fixture parsed JSON without exercising the production budget.

## Second-pass review

**Reviewer:** Ladder Operations passed the three-file patch 539155d0 against 003fec91 in review 5e258388. Throughput reproduced HTTP 413 with the signed 338,551-byte request and verified a signed 200 from the isolated candidate using the same body.

## Constitutional review

The review assessed all 2,213 characters of the record and raised one advisory about the basis for the size limits. The existing 12 MiB parser and 8 MiB controller limits remain in place, only the exact rental POST gains the machine allowance, and the controller route still checks the signature.
