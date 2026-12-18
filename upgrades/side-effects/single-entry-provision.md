# Side-Effects Review — single-entry provision (one entry, one machine, one request)

**Version / slug:** `single-entry-provision`
**Date:** `2026-12-18`
**Author:** `Echo`
**Second-pass reviewer:** `Identity and Security Levels, independent non-author: CONCUR on tree 932ce126 (r3), after holds on r1 and r2 were fixed`

**Change class:** capability — ladder: not applicable: no config flag. The sender requires an exact entry and recipient pair in a machine-local allow file.

## Summary of the change

Adds `src/core/SingleEntryProvision.ts`, `POST /secrets/provision-entry` and `GET /secrets/provision-entry/:requestId`, wiring in `src/commands/server.ts`, CLAUDE.md template awareness and its migrator line. Spec: `docs/specs/single-entry-provision.md`.

The operation sends exactly one vault entry (allowlist: `authToken`) to exactly one enrolled machine per explicit request. Authority is one machine-local file on the SENDING machine, `<stateDir>/machine/single-entry-provision-allow.json` (normally `.instar/machine/single-entry-provision-allow.json`): a default-absent list of exact `{entry, machineId}` pairs (never a cross product). It is read with readFileSync + JSON.parse at the request check and again at the recheck just before the journal consume; a missing, unreadable or malformed file means no pairs. No cache (LiveConfig is not used for authority). It reuses `filterSecretsForSync`, `buildSecretShareCommand`, the signed `MeshRpcClient` and the receiver's existing `secret-share` handler. The receiver, the mesh protocol, `pushEnabled`, the bulk provisioner and `POST /secrets/sync-now` are unchanged.

## Decision-point inventory

- Allowlist pair present (deterministic, read fresh from the machine-local file at both checks): refuse otherwise (403), or 503 when no pair is configured.
- Request shape: exactly `requestId`, `targetMachineId`, optional `entry`; any other field refused (400). Caller-supplied addresses, keys and values are never read.
- Lead lease held (refuse `not-lead` / `lead-unknown`).
- Recipient: exactly one active registry entry with signing and encryption keys and an endpoint (refuse otherwise).
- Binding recheck immediately before consume (vault revision, key fingerprint, lead generation): refuse `stale:*`.
- Journal: consume before send. Each write checks the full byte count, fsyncs the file, renames it, then fsyncs the journal folder and every parent folder up to the state directory, on every write (so `state/machine-local/`, created on first use, is itself durable in `state/`, and a retry after a failed parent fsync redoes it). The process's in-memory view of the journal changes only after all of that succeeds. Any failure before dispatch sends nothing and spends the id for good (`refused` / `journal-not-durable`, never retried or reused). That refusal is process-only if its best-effort save also fails: after a restart the id is not remembered, which can at most allow one send for it, never a duplicate delivery. Records are never removed, so a spent id is never forgotten; at 5000 records new requests are refused (`journal-full`) instead. An unresolved record for the same machine + entry blocks new requests; a repeated request id returns the recorded state; a reused id with a different request is refused.
- Peer answer: 200 naming the entry = `acknowledged`; 401/403/404/409 = `refused-by-peer`; anything else or a transport error = `unknown` (never resent).

## 1. Over-block

A transport failure leaves the machine blocked (`target-has-unresolved-result`) until the record is reconciled. So does a dispatched request whose outcome could not be written durably (`journal-write-failed-after-dispatch`): the running process holds it as `unknown` in memory, `GET` answers `unknown`, and every other request id for that machine + entry is refused. After a restart the journal reads whatever last reached disk: a `consumed` record reads back as `unknown`; if the outcome write did land, that outcome stands. There is no reconcile route in this change. Manual reconciliation, after checking the destination, changes only that record's `state` (for example `unknown` to `refused-by-peer` or `acknowledged`) and MUST keep the record and its request id: never delete a record and never clear or replace the journal, or a spent id could be sent again. The running server keeps its own copy of the journal in memory and rewrites the whole file from that copy on its next write, so an edit made while it runs is overwritten and the in-memory `unknown` keeps blocking. Manual reconciliation therefore stops the agent server first, edits the file (state only), then starts it again; never edit the journal while the server runs. A full journal (5000 records) also needs a person: archive it whole and start a new file only together with a code change that carries the old ids forward; this change provides no such step, so the cap is a hard stop. The independent presence check on the destination (by name) is an operator step; this change does not perform it.

## 2. Under-block

The receiver is unchanged: `SecretStore.set` (src/core/SecretStore.ts, `set` → `read` then `write`) is a read-modify-write of the whole vault with an atomic rename and no cross-process lock or compare-and-set. Inside the receiving server it is synchronous, but a separate process writing the same vault between the read and the rename can lose the new entry or an unrelated update. Delivery must happen while nothing else writes the recipient's vault. The `acknowledged` state is the peer's unsigned HTTP answer, not proof of installation or use.

## 3. Level-of-abstraction fit

The sender is a small core module with injected seams (setting, lead, registry, vault, send, journal), so the same object runs in unit, integration and e2e tests. The route only maps the outcome. Authority lives in the existing machine-local folder rather than in config, so no config writer needs a new guard (the r1 LiveConfig guard was removed with the setting).

## 4. Signal vs authority compliance

The new authority is a deterministic local fact (an exact pair in a machine-local file on the sending machine), the same kind of local authority the bulk push switch uses. No model judgment and no message text grant anything.

## 4b. Judgment-point check

None. Every decision above is a deterministic check.

## 5. Interactions

- Bulk secret-sync: independent. The operation never reads or changes `enabled` / `pushEnabled`. The receiving machine needs its existing receive path on (`multiMachine.secretSync.enabled`) for the existing handler to accept the share.
- Mesh build fence: the signed client's `meshFenceRefusesTo` still applies; its 409 is recorded as `refused-by-peer`.
- Config API: unaffected. The allow list is not in `.instar/config.json`, so `PATCH /config` and LiveConfig cannot reach it, and a pair written into config.json grants nothing (unit-tested).
- Files API: refuses `.instar/machine/` and `.instar/state/machine-local/` through `IDENTITY_AUTO_ACCEPT_PROTECTED_PATHS` (src/core/IdentityStore.ts), which `src/server/fileRoutes.ts` uses.

## 6. External surfaces

Two routes, one machine-local allow file (absent by default; written only by a person on the machine), one journal file `state/machine-local/single-entry-provision-journal.json` (0600 in a 0700 folder, names and states only), one CLAUDE.md line.

## 7. Multi-machine posture

Machine-local by design: both files sit in the existing machine-local folders, beside the Threadline pairing policy (`machine/`) and its server-written records (`state/machine-local/`). BackupManager skips both folders, so a backup or restore does not carry them; the files API refuses them; FileClassifier classifies both as never-sync for git-sync; and `migrateMachineLocalPolicyGitignore` adds both to the project and `.instar` gitignore files where those files exist. A new lead does not inherit the permission or the unfinished records. When the designated sender changes, remove the old allow file and reconcile its records first.

Not a universal git guarantee. `GitSync.syncEligibleDirtyPaths` (src/core/GitSync.ts:633-670) classifies each porcelain path and skips never-sync ones. But when `git status --porcelain` itself fails it returns the broad input paths unchanged (`return paths`, line 641), and `commitAndPush` then runs `git add` on them, which stages any untracked file that no gitignore covers. So the two files stay out of git only where a gitignore lists them (the migration adds the entries only to gitignore files that already exist) or where the porcelain check succeeds. The same holds for `.instar/config.json` (FileClassifier.ts:225), which is why the allow list was moved out of config into `machine/` rather than relying on that exclusion. This change does not alter GitSync.

## 8. Rollback cost

Delete the allow file or remove the pair (the next request answers 503 or 403; no restart). Reverting the code leaves the journal file in place, which is harmless. A delivered credential is not recalled.

## Conclusion

Smallest sender-only shape under the Chief's ruling. Independent non-author review: Identity and Security Levels, CONCUR on r3 (tree 932ce126).

## Evidence pointers

- `tests/unit/single-entry-provision.test.ts`
- `tests/integration/single-entry-provision-routes.test.ts`
- `tests/e2e/single-entry-provision-alive.test.ts`
