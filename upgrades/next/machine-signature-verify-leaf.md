<!-- bump: patch -->
## What Changed
The check that a machine's signature is real (`verifyMachineSignature`) moved from `src/core/AppRecordSignatures.ts` into its own file, `src/core/machineSignatureVerify.ts`, which uses only Node's crypto library. Local Verify's two signature files now import it from there. `AppRecordSignatures.ts` re-exports it, so every other caller is unchanged. The check itself is the same.

## Why
Local Verify stamps each passing run with a version made from every file its verifier imports. Importing this one function from `AppRecordSignatures.ts` pulled the machine identity, identity store, device-key and app-record code into that version, so any edit there discarded every waiting pass (as happened on 9 December).

## What Stays the Same
Signatures verify exactly as before, with the same three results: ok, bad, unknown. No route, setting or stored record changes.

## What to Tell Your User
Nothing needs telling. This is an internal change that stops unrelated edits from discarding passed test runs.

## Summary of New Capabilities
No new capability.

## Evidence
Unit tests in `tests/unit/machine-signature-verify.test.ts`, with real Ed25519 keys: a valid signature is ok; a changed payload, a wrong key and a malformed signature are bad; a lookup that throws or does not know the key is unknown; the re-export and the new file agree on every case.
