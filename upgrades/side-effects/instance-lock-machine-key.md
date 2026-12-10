# Side-Effects Review — the single-instance lock recognises this machine by its key, not only its hostname

**Version / slug:** `instance-lock-machine-key`
**Date:** `2026-12-10`
**Author:** `Echo Bugs (echo-bugs-codex-sessions-refuse-agent-me)`
**Second-pass reviewer:** `Gap Fixes (echo-gap-fixes-go-live), messages 17fd40be and b8eb6b0f`

## Summary of the change

src/core/SingleInstanceLock.ts: the lock record gains an optional `hostKey` (64-char hex HMAC from readHostKey(), the key the revival-queue lock already carries since #4495 / CMT-2813). `tryWriteLock` writes our key when we have one; `readLock` keeps a record key only when it is 64 lowercase hex chars. In `acquire()`, a lock whose `hostKey` equals ours skips the foreign-hostname branch and takes the existing same-host path unchanged: a live holder gets the handoff grace and is refused after it (never taken); a dead holder is reclaimed only on a `df -P` host-local disk. src/commands/server.ts: the dynamic `await import('../core/readHostKey.js')` moves up beside the lock, and `readHostKey(config.projectName)` is called once before the lock is built (inside the same `if (options.foreground)` block) and the same result is reused by the revival queue, which used to read it itself later in boot. Named harm prevented (CMT-2885, the CMT-2813 left-behind): machine down with no way back — a fleet Mac whose hostname flapped after an unclean stop refused every server boot ('foreign-host-conflict'), because the rename auto-heal is dev-gated dark on the fleet.

## Decision-point inventory

One decision point: is the lock holder this machine. Before: hostname equality (plus the dark auto-heal). After: hostname equality OR equal machine keys. Every other rule is unchanged.

## 1. Over-block

None added: the change only moves some locks from "foreign" to "same host".

## 2. Under-block

The harm to rule out is a second live instance. A key match only routes to the same-host path, where a live holder is never taken (handoff grace, then 'duplicate-live-instance') and a dead one needs a host-local disk. The key cannot be carried to another machine by copying the state dir: it is derived from the Mac's IOPlatformUUID, which lives outside the state dir, and readHostKey leaves it out on virtual machines (shared UUIDs), off macOS and on any read failure. A different key, a missing key on either side, or a malformed record key keeps today's hostname rules.

## 3. Level of abstraction

The classification lives in the lock; the key source is the existing readHostKey() used by the revival queue, so both locks recognise the machine the same way.

## 4. Signal vs authority

Unchanged: the lock is the authority on whether a second instance may boot.

## 5. Interactions

The revival queue now receives the same readHostKey() result read slightly earlier in boot; its degradation report is unchanged. ConversationGraphStandalone builds its lock without a key and keeps hostname rules. Locks written by older builds have no key and keep hostname rules until the first boot on this build rewrites the lock with the key. No migration needed: the lock file is rewritten at each server start.

## 6. External surfaces

None new. readHostKey runs two bounded (2 s, SIGKILL) synchronous probes once at boot, as it already did for the revival queue; it now runs a few seconds earlier in boot and only once.

## 7. Credentials

The key is an HMAC pseudonym of the platform UUID keyed by projectName, not a secret, and is already stored in the revival-queue lock. The lock file stays mode 0600.

## 8. Rollback cost

Revert the commit. Older builds ignore the extra `hostKey` field in the lock.

## Tests

tests/unit/single-instance-lock.test.ts, new "machine key" block: a dead lock with our key under an old hostname is reclaimed with the auto-heal off and rewritten with our hostname and key; a live holder with our key is refused after the grace ('duplicate-live-instance'); a dead holder with our key on a disk not confirmed local is refused; another machine's key stays foreign; a record without a key, or our own key unavailable, keeps the hostname rules; a malformed record key reads as none; the key survives a heartbeat refresh.

## Second-pass review

**Reviewer:** Gap Fixes (echo-gap-fixes-go-live), message 17fd40be, 10 Dec 06:26 PT: HARM (machine down): the first patch called readHostKey() at ~5618 while its only binding was a block-scoped dynamic import at ~13580, so tsc would fail and a build would throw on every foreground boot. Lock logic otherwise CONCUR: a key match only routes to the same-host path, a live holder gets the grace then 'duplicate-live-instance' and is never taken, a dead holder is reclaimed only after isStateDirHostLocal, and a missing, foreign or malformed key keeps the hostname rules.

**Reviewer:** Gap Fixes (echo-gap-fixes-go-live), message b8eb6b0f, 10 Dec 06:27 PT: CONCUR on the refreshed patch, no named harm. The dynamic import now sits beside the only call; the late import is gone and the revival queue uses bootHostKeyResult, which is in scope (the if (options.foreground) block runs from 5592 to 40772 and holds both). One review round with one fix, done.
