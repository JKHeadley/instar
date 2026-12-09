<!-- bump: patch -->
## What Changed
Tests only, no product change. The telemetry route tests no longer send a real signed delete request to the live telemetry service each time they run: a stand-in answers it, and the tests now check the request's address, method and signature and cover each answer (success, a server error, a network failure that leaves a retry file, and the case with nothing to delete). Two Local Verify helper tests used to read the clock twice when signing an "I am here" message. If the millisecond ticked between the two reads, the message's lifetime came out at 60,001 ms, over the 60,000 ms limit, so it was refused as expired and the test failed for no real reason. They now read the clock once.

## What to Tell Your User
Nothing for you to do. Two kinds of random test failure are gone, and the test suite no longer contacts the live telemetry service.

## Summary of New Capabilities
None.

## Evidence
On 7 December 2026 a full unit run with the outbound network check in report mode recorded telemetry-routes connecting to instar-telemetry.sagemind-ai.workers.dev:443 (CMT-2829 offender list). In the same run borrowedWiring.test.ts:126 failed once with a 409 "expired", because src/localVerify/helper/helperProtocol.ts:432 refuses expiresAt - at > 60,000.
