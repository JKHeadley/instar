# Side effects: stored Secret Drop copies age out with persistence off too (SEC-157, CMT-149)

In plain words: SEC-157 (PR 3650) gave stored Secret Drop copies a 24-hour age limit, enforced by a sweep at route start and on each new submission. Both sweeps were gated on `secrets.persistDrops !== false`. So on an agent that switched persistence off, copies stored before the switch never aged out. Now persistence controls only new writes and fallback reads, never the cleanup of earlier copies. The retrieve route's consume path already worked that way.

Tier 1 by size, security-sensitive, so an independent second-pass review is attached below. Size: one source file (`src/server/routes.ts`, +11/-2) and one test file (2 new integration cases).

## What changes for running agents
- **Route-start sweep.** It runs when `stateDir` is a non-empty string and the store file already exists, whatever `persistDrops` says. The guard that keeps it from creating a store or key is unchanged (`bootStore.exists`), and so is the try/catch that keeps route setup from throwing.
- **Submission with persistence off.** It opens the store and, only if the file exists, runs `sweepExpiredDurableDrops`. The `SecretStore` constructor touches no files or keychain, so a missing store stays missing. Nothing new is stored. A sweep failure is swallowed, with an `@silent-fallback-ok` reason: nothing is persisted on this path, and the next sweep removes the copy.
- **With persistence on,** nothing changes.

## Signal vs authority
Not applicable: retention only. Nothing about who may retrieve changes.

## Rollback
Revert the commit. Swept copies are gone. They were unused secrets more than a day old, which the sender can send again.

## Class-Closure Declaration
- `unbounded-self-action`: closure n/a. Same two bounded one-pass sweeps as SEC-157 (route setup and a person's submission). No timer, retry or loop is added.

## Second-pass review and harm pass (non-author)
**Reviewer:** independent Claude Sonnet subagent (not the author, fresh context, read-only), 2026-12-09 00:46 PT, given the diff and the code. **Verdict: CONCUR, nothing blocking.**
- It confirmed the gap is closed: the route-start sweep needs only an existing store, and a submission with persistence off sweeps an existing store and stores nothing.
- On harm, it found the following:
  - The constructor and `exists` create no file or key.
  - A failed `read()` throws before any `write()`.
  - Both sweeps sit in a try/catch, so neither can fail route setup or a submission.
  - Only expired `secretDrops` entries are removed.
  - Nothing new is logged.
- Its non-blocking notes, recorded and not changed:
  - On a production agent with a store, a submission with persistence off now reads the store, which may read the keychain. That is the same cost the persist-on path already pays.
  - The sweep's unlocked read-then-write can race a concurrent `SecretStore.set`, and it writes only when something expired. The persist-on path already carries this exposure. Agents with persistence off now carry it too.
  - The tests do not re-check the other-keys and unreadable-store cases, which `tests/unit/sec157-drop-copy-age-limit.test.ts` already covers.

## Tests
- `tests/integration/secret-drop-store-first.test.ts`, 2 new cases in "persistence opt-out cannot exempt stored-copy cleanup":
  - route start with persistence off removes an expired copy and keeps a fresh one;
  - a submission with persistence off removes the expired copy, keeps the fresh one, and stores nothing for itself.
- The existing "consumes an ephemeral submission without creating a vault or key" case still proves that no store is created on this path.
- Runs go through the Studio Turns route (the M5 is reserved for the test line).
