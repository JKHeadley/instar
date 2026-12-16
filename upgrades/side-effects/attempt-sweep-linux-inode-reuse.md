# Attempt-root sweep: detect replacement on filesystems that reuse inode numbers

**Change class:** correction — corrects: observed: two sweepAttemptRoots unit tests fail on Linux CI because ext4/tmpfs reuse a freed inode number, so a root replaced during the scan kept the same dev+ino — surface: sweepAttemptRoots in src/localVerify/attemptRoot.ts

## Decision-point inventory

Before removing a finished attempt root, the sweep re-reads the root and its .used marker and compares them to the scan-time stats. The comparison now includes ctimeNs and birthtimeNs (already in the bigint stats) alongside dev and ino.

## 1. Over-block

A root whose change time moved for an unrelated reason is kept rather than removed. That only leaves a folder for a later sweep; it never deletes anything.

## 2. Under-block

A replacement that preserves dev, ino, ctime and birthtime is not detected. That requires a same-nanosecond recreation and is not reachable in practice. The claim-side check in verifyAttemptClaim still uses dev+ino only and has the same blind spot; it is left to its owner.

## 3. Level-of-abstraction fit

The identity comparison stays inside the existing helper; no caller changes.

## 4. Signal vs authority compliance

No new authority. The check only makes the existing keep/remove decision more conservative.

## 5. Interactions

None outside sweepAttemptRoots.
