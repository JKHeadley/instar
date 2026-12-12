# Side-Effects Review — The package template shape test packs once

**Version / slug:** `package-template-shape-pack-once`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: observed: PostUpdateMigrator-packageTemplateShape took a median 66 s (65 to 77 s) in the Studio full runs after 14:32 PT on 11 Dec, packing the whole published package twice (a dry run and a real pack) — surface: tests/integration/PostUpdateMigrator-packageTemplateShape.test.ts (tests only)`

This is a Tier 1 change: tests only, reversible by a revert.

## Summary of the change

A beforeAll (120 s limit) runs the existing build-or-check step unchanged, then one real npm pack into a temporary pack folder. Case 1 reads the file list from that pack's JSON entry instead of a separate --dry-run; case 2 extracts the same tarball into its own fresh folder instead of packing again. afterAll removes the pack folder through SafeFsExecutor.

## Decision-point inventory

- None.

## 1. Over-block

None.

## 2. Under-block

npm pack --json reports the same files list for a real pack as for --dry-run, so case 1 checks the same list. Case 1 now always reads it after the build-or-check step; under Local Verify it already did (the build happens before the lanes), and tsc does not create dist/templates, so the "no dist/templates" assertion means the same. If the JSON lacked files, case 1 fails loudly rather than passing.

## 3. Level-of-abstraction fit

The cost was the same expensive artifact built twice; building it once and only reading it keeps both checks intact. The tarball is read-only, so no copy (and no folder-mode loss) is involved.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: tests only.

## 4b. Judgment-point check

None added.

## 5. Interactions

A pack failure now shows as a beforeAll error that skips both cases instead of failing one case.

## 6. External surfaces

None (npm pack writes locally only).

## 7. Multi-machine posture

Identical on every machine.

## 8. Rollback cost

Revert the commit.

## Conclusion

The same two checks with one package pack instead of two.

## Screen

run-590 (Mini, 11 Dec evening): GREEN-FOCUSED, tsc 0, lint 0 (Turns 1ec2309f).

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message a70a2421-fb6c-47c9-a1bf-637fcdb968b4, harm-only, one round: "CONCUR on exact tree f4a5613213b9ec3bb285fb04c90925e5b32de34f. The helper runs one real npm pack with --json, whose files list and filename are both used ... I found no concrete harm."
