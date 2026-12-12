# Side-Effects Review — the machine-signature check moves to a leaf file

**Version / slug:** `machine-signature-verify-leaf`
**Date:** `2026-12-12`
**Author:** `Echo`
**Change class:** no-behaviour-change — moves verifyMachineSignature and its four types into a file that imports only node:crypto, with the same check and the same three verdicts, so Local Verify stops hashing identity and app-record code into its verifier version
**Second-pass reviewer:** Echo Identity and Security Levels

## Summary of the change

Local Verify computes its `verifierVersion` by hashing every file its verifier reaches through value imports (`src/localVerify/verifierVersion.ts`, `localImportGraph` over `VERIFIER_ROOTS`). Two of those files, `src/localVerify/peerResultSignature.ts` and `src/localVerify/smallPeerReceipts.ts`, imported `verifyMachineSignature` from `src/core/AppRecordSignatures.ts`. That one import pulled `AppRecordSignatures`, `MachineIdentity`, `IdentityStore`, `MobileDeviceKeys` and `appConversationText` into the hashed set. Any edit to identity, pairing or app-record code then changed the verifier version, which voids every open green, the main credit and the peer greens at install (example: 63c2a4f8 on 9 December).

The function needs only the key lookup it is handed and one Ed25519 check.

- New `src/core/machineSignatureVerify.ts`, importing only `node:crypto`. It holds `verifyMachineSignature` and the types `MachineSignature`, `SignedMachinePayload`, `MachineSigner` and `MachineKeyLookup`, moved (not copied) from `AppRecordSignatures.ts`. The body is unchanged except that the Ed25519 check is written inline as `crypto.verify(null, Buffer.from(payload), key.publicKeyPem, Buffer.from(sig.sig, 'base64'))`, which is the body of `MachineIdentity.verify` (MachineIdentity.ts:138-140). Both `@silent-fallback-ok` comments are kept.
- `src/core/AppRecordSignatures.ts` re-exports the function and the four types from the new file, and imports them for its own use. Its unused `verify as edVerify` import is dropped. Every other caller is untouched.
- `src/localVerify/peerResultSignature.ts` and `src/localVerify/smallPeerReceipts.ts` import the function (value import) and the types (`import type`) from `../core/machineSignatureVerify.js`.
- New `tests/unit/machine-signature-verify.test.ts`.

## Decision-point inventory

- `verifyMachineSignature`: moved, same decision. `ok` for a valid signature under the looked-up key; `bad` when the key is known and the check fails or throws; `unknown` when the lookup throws or does not return `ok`.
- No other decision point is touched.

## 1. Over-block

None added. The verdict for every input is the same as before; the test compares the new file with the old body (the same guards around `MachineIdentity.verify`) on valid, tampered, wrong-key, malformed, empty, unusable-key, lookup-throws and lookup-unknown inputs.

## 2. Under-block

None added, for the same reason. A wrong or malformed signature under a known key is still `bad`, and an unknown key is still `unknown`, never `ok`.

## 3. Level-of-abstraction fit

The check is a pure function over a lookup it is given, so a leaf file is its natural home. The production signer and key lookup, which do need the identity store, stay in `AppRecordSignatures.ts`.

## 4. Signal vs authority compliance

Reference: docs/signal-vs-authority.md. Nothing changes: the function is a deterministic cryptographic check and its callers decide what a verdict means, as before.

## 4b. Judgment-point check

No judgment point added.

## 5. Interactions

- **Verifier version.** This change itself changes the verifier version once, on install: the hashed set loses files and gains `core/machineSignatureVerify`. That is the same one-time re-verify any verifier change causes, and it is why the car rides a verifier batch. After it, edits to identity, pairing and app-record code no longer change the version through this edge.
- **What stays in the hashed set.** `core/appMediaTypes` stays: both Local Verify files import `canonicalJson` from it directly, and that import is out of scope here. It imports only `node:crypto`, so it drags nothing else in. The brief listed it as leaving; it does not, and the dist graph on the Mini should show it present before and after.
- **Other Local Verify files** (`helper/*`, `lineSteward/*`, `localVerifyWiring.ts`) still import from `AppRecordSignatures.ts` and are unchanged. Whether any of them is reachable from `VERIFIER_ROOTS` is settled by the dist graph proof, not by this review: if one is, `AppRecordSignatures` stays in the set through it and the car has not reached its aim.
- **Mixed versions.** A file new to the graph on one side only is the normal case for a verifier change; mixed verifier versions already never import each other's results.
- **Type identity.** The types are structural interfaces and one function type, so a value typed from either path is interchangeable.
- **Stage-B certified set.** The new file joins the Stage-B import closure through the AppRecordSignatures re-export, so `src/data/stageBCertifiedSet.ts` must classify it. It is added to `excluded` with the same reason as AppRecordSignatures (pairing and team-access code, not exercised by the Stage-B canary). That leaves the certified fingerprint and the evidence binding unchanged. The Mini run 649 failed `tests/unit/stage-b-evidence-code-binding.test.ts` on exactly this missing entry. `node scripts/stage-b-certified-fingerprint.mjs --check-code` passes on the new tree (7 certified, 153 excluded, closure 160).

## 6. External surfaces

None. No route, message, config, file format or stored record changes. Signatures written before the change verify exactly as before.

## 7. Multi-machine posture

No machine-specific state. Each machine's verifier version changes when it installs the build, as with any verifier change; the install order rules for a verifier batch apply unchanged.

## 8. Rollback cost

One revert. No migration, no stored state. The revert changes the verifier version once more.

Migration parity: nothing agent-installed changes, so no migration step.

## Proof still to run (listed for the booked checks on the Mini, not run on the Studio)

1. `tsc` and lint clean.
2. `tests/unit/machine-signature-verify.test.ts` (new), plus the existing tests of the touched files and their callers: `tests/unit/app-record-signatures.test.ts`, `tests/unit/local-verify-peer-signature.test.ts`, `tests/unit/localVerify/peerVerifier.test.ts`, `tests/unit/localVerify/LocalVerifyService.test.ts`, `tests/unit/line-steward-verifier-advert.test.ts`, `tests/unit/line-steward-lead.test.ts`, `tests/unit/line-steward-peer.test.ts`, `tests/unit/localVerify/smallPeerReceipts.test.ts`.
3. Dist graph, right after the build step, once on the base and once on the head: run the verifier's own `localImportGraph` over the built `dist/localVerify` with `VERIFIER_ROOTS`, and record both file counts and the presence of `AppRecordSignatures`, `MachineIdentity`, `IdentityStore`, `MobileDeviceKeys`, `appConversationText`, `appMediaTypes` and `machineSignatureVerify` in each. Expected on the head: the first five absent, `appMediaTypes` and `machineSignatureVerify` present. Use the dist graph, never a source walk.

## Conclusion

A move with a re-export. The one thing to confirm outside this review is the dist graph.

## Second-pass review

**Reviewer:** Echo Identity and Security Levels (non-author). CONCUR on tree `bccf773d0260e66cabfbf324247e645de95dc4be`. The extraction preserves the exact machine, key hash and time passed to lookup, the Ed25519 check over the same payload and decoded signature bytes, and the `ok`, `bad`, and `unknown` boundaries. The former import path re-exports the same function and types. The new module imports only `node:crypto`. The Mini run still needs to verify the compiled import graph and execute the tests. Re-read after the Mini run 649 red: CONCUR on tree `9d0d85d8e09af542e0df8ad2b09c35dafd4b2dad`, which adds only the Stage-B exclusion for the leaf and its record line (Identity, 12 Dec 02:51 PT).
