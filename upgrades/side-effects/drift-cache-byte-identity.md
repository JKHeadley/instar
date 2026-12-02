# Side-effects review for drift verdict reuse

**Change class:** Change class: correction — corrects: observed: changed bytes with equal timestamps reused a stale verdict — surface: project drift reports

## Summary of the change

Tier 1. One runtime file, two unit files and an existing spec clarification. One independent code review and one initial commit attempt preceded this record.

## Decision-point inventory

Drift lookup now checks the supplied bytes before taking its existing timestamp shortcut.

## 1. Over-block

Large inputs and cold snapshots still use the ordinary content hash. They remain eligible for cache hits.

## 2. Under-block

The checker evaluates the supplied buffers. Changes made after the caller reads a file belong to the next check.

## 3. Level-of-abstraction fit

The cache already owns content identity, expiry and verdict reuse.

## 4. Signal vs authority compliance

No block/allow surface. The cache supplies a verdict to the existing caller. See [Signal vs Authority](../../docs/signal-vs-authority.md).

## 4b. Judgment-point check (Judgment Within Floors standard)

Content equality is a deterministic invariant.

## 5. Interactions

One in-memory snapshot holds up to one MiB of supplied content and up to 256 file entries. Colder entries retain the full hash path.

## 6. External surfaces

The persisted entry schema and lookup result type stay compatible.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

A changed file can trigger a fresh verdict even during the same filesystem clock tick.

## 6c. Delight the user (Delight the User standard)

The checker handles this automatically.

## 7. Multi-machine posture (Cross-Machine Coherence)

Each process verifies its own inputs, including after loading an older snapshot.

## 8. Rollback cost

Revert this change and rebuild. No persistent migration is involved. Reverting restores the stale-verdict risk.

## Conclusion

The correction keeps the shortcut bounded and preserves older entries.

## Second-pass review (if required)

An independent reviewer found no blocking issue and requested clearer comments and a caller-buffer mutation regression. Both were included.

## Evidence pointers

The two focused unit files passed all 24 tests on macOS. The cartographer worker integration file passed eight tests separately.

## Class-Closure Declaration (display-only mirror)

The change addresses stale reuse within the project drift cache. Directory flush tests exercise distinct and colliding timestamp cases separately.

## Linux verification follow-up

The full Linux baseline also exposed a timing dependency in the peer lifecycle test. Its first poll could see a running child. The real coordinator waits a minute before polling again, while the fixture stopped waiting after a few seconds. The revised fixture waits for the peer's signed result and advances only its test coordinator's clock to the next permitted poll. Production scheduling and signing are unchanged. An independent reviewer identified the clock scope and the missing assertion on wait expiry. The revised case passed on macOS and Ubuntu. The release note describes the user-visible cache correction.
