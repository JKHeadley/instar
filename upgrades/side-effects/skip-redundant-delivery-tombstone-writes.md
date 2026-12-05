# Side-effects review for delivery tombstone writes

December 3, 2026. The Studio was rewriting about 2,500 unchanged delivery records every five to ten seconds. This change retains a process-local cache of bytes already verified in the pending-inject directory. It preserves the existing compatibility contract in the Codex session lifecycle reliability specification.

**Change class:** `Change class: correction — corrects: observed: the server synchronously rewrote about 2,500 unchanged delivery tombstones per refresh — surface: server responsiveness during ordinary message delivery`

## Decision points and scope

The existing downgrade floor still controls rollback. The cache only decides whether this process needs to write bytes again. It grants no delivery, replay, merge or rollback authority. The ledger continues to determine eligibility and the current count.

## Safety and failure behavior

A process verifies existing bytes before reuse and verifies each new write before caching it. Missing evidence, short writes and known cleanup can be retried. Normal pending-file writes preserve unrelated cache entries, while a directory identity change invalidates them. An unrelated in-place edit that leaves directory metadata unchanged is checked on the next process start. The directory remains owned by the existing pending-inject writer.

The active and dark startup paths still attempt legacy evidence projection when the floor write fails. The active startup keeps tracked injection disabled if it cannot establish the floor. The empty ledger clears the floor through the existing filesystem executor. Existing callers retain the same serialized record format, and expired files still use the existing cleanup path.

## Machine and release behavior

Durable state follows its existing compatibility and ownership rules. The new cache lives only in its owning process and is rebuilt from that process's durable evidence. No settings, transport behavior, user interface, or persistent schema change. Reverting the patch preserves the same tombstones and restores the previous write behavior.

## Independent review and verification

Echo from Scaling the Test Line reviewed the exact R3 source and concurred. The review caught cache invalidation, strict boot, short-write and exchanged-directory cases, which are now covered. The Mini passed 21 of 21 focused tests on R3 tree `dc3d43d746a97689b379da7d617b46d3ebe08485` against protected main `967c0f10ec9358711edc2a861c1ea23e2fb219dc`. Full canonical verification is required before signing. The separate live trace remains governed by its reviewed boot-bound observation procedure.

The normal push checks identified three expected read and retry cases that the rule scanner classified as silent fallbacks. The amendment documents when the projector rebuilds evidence or verifies it again, and when the existing warning reports a failure for retry. Scaling independently confirmed that the parsed TypeScript is identical with comments removed. The regular rule test remains in place.
