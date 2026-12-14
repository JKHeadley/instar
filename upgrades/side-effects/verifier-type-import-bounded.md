# Side-Effects Review — the verifier's type-only import pattern is bounded to real type-only forms

**Version / slug:** `verifier-type-import-bounded`
**Date:** `2026-12-13`
**Author:** `Gap Fixes Go Live (echo)`
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: observed: the verifier-version import walk dropped a real import or re-export that followed a type alias — surface: the verifier-version file graph only (same 92 files on today's verifier; one-time verifier-version change on install)

## Summary of the change

`src/localVerify/verifierVersion.ts` removes type-only imports before collecting relative specifiers, so source and dist hash the same graph. The old pattern was `^\s*(?:import|export)\s+type\b[\s\S]*?\bfrom\s*...`. It began at any `export type` line, including a type alias, and lazily crossed lines to the next `from '...'`. That erased the real import or re-export after the alias from the hashed graph. The new pattern accepts only `import type {..}`, `import type * as X`, `import type X`, `export type {..}`, and `export type *` or `export type * as X`, each directly followed by `from`. The change is that one statement plus a comment.

Test: `tests/unit/localVerify/LocalVerifyService.test.ts` gains one case beside the graph test. A made-up package has an alias before a real import and before a real re-export, and four real type-only forms. The expected graph holds the entry, the import and the re-export, and none of the type-only targets.

## Decision-point inventory

The verifier version is an input to an existing authority (a record written under another version is not trusted). This change alters no decision rule. It corrects which files feed the fingerprint.

## 1. Over-block

None. On today's verifier the graph is identical (92 files, checked with old and new patterns over the real roots). In general, the graph can only gain files that were wrongly dropped, which can only make the version more sensitive, never less.

## 2. Under-block

- `import type X, { Y } from` is not valid TypeScript, so it needs no form.
- `import X, { type Y } from` (inline type modifiers) was never removed by either pattern. That import is kept, which is correct, because the build keeps it when X is a value.
- Comments or strings that look like imports are treated as before.

## 3. Level-of-abstraction fit

Right layer: the defect is in the one pattern, and it is fixed there. It stays a dependency-free pattern, so the installed verifier still needs no ambient TypeScript (the 2026-10-24 flip).

## 4. Signal vs authority compliance

No new authority. The fingerprint is an existing input, and it is now more accurate.

## 5. Interactions

- `verifierVersion.ts` is in its own hashed graph, so installing this changes `vh3` once, and pending local-verify records are re-verified once (`verifier-mismatch`). Every verifier edit does this. Version Compatibility's car 1 also changes the verifier graph (new runtimeImportGraph.ts, orchestrator seams), so the two go in one install for a single re-verify (agreed 15:49 PT).
- The `local-verify-peer-signature` test, which checks that peerResultSignature is in the real graph, still holds: the graph is unchanged.

## 6. External surfaces

None beyond the one-time re-verify of pending records.

## 7. Multi-machine posture (Cross-Machine Coherence)

Each machine computes the version from its installed code. Machines on the same install compute the same version, as before.

## 8. Rollback cost

One revert, which changes the version once more.

## Conclusion

A one-statement fix that closes a way for a verifier code change to leave its fingerprint unchanged, with no graph change today.

## Seen before

Searched: verifier version records (verifierVersion, vh2, vh3, typescript flip, type-only) in upgrades/side-effects and docs/specs
Found: 2026-10-24, the `vh2` change that stopped hashing the ambient typescript version (verifier version flipped with an unrelated folder); the earlier change that introduced the content-hash version over the import graph
Differs: those fixed what is hashed (ambient inputs and the move from package version to content); this fixes which local files the walk reaches, a pattern defect that hides a real import after a type alias.

**Throughput hold, 13 Dec 2026 15:51 PT, fixed in this tree.** The first bounded pattern required whitespace after `type` and before `from`. It left the valid compact forms (`import type{A} from`, `export type{B}from`, `import type*as N from`, `export type*from`) for the specifier scan, which would add erased type-only files to the source graph. Throughput confirmed with the TypeScript parser that these are type-only. Whitespace is now optional next to punctuation and still required between words. `import type from './x.js'`, which the parser reads as a value import of a default named `type`, is still kept. The test now covers the compact forms and that value import. It also asserts directly that an edit to each kept target changes the version, and an edit to each of the ten type-only targets leaves it unchanged. A pattern check over 12 type-only forms and 5 kept forms passes. The real verifier graph is still 92 files, checked with the pattern read from the file itself.

## Second-pass review

**Reviewer:** Increasing Throughput, an independent session that wrote none of this change, 13 Dec 2026 15:52 PT: CONCUR on the repaired pattern. The actual TYPE_ONLY_IMPORT and SPECIFIER patterns, compared with the TypeScript parser on all 15 fixture statements and five more forms, keep exactly the runtime, re-exported and named-default targets, plus the identifier and mixed value imports. Zero parse errors. The v(dir) loops vary all three kept and all ten erased targets independently. No product parser dependency is added. The version and peer-signature assertions ran in solo screen 1038, GREEN (13 Dec 2026 16:51:43 PT, receipt a5759e69): unit 14908/14911, integration 70/70, e2e 82/82, tsc 0, lint 0. One install together with Version Compatibility's car 1.

## Evidence pointers

- Assigned by the Chief, 13 Dec 2026 15:41 PT (item 3), from Throughput's example (`export type Alias = string;` then a real import, where the old pattern kept only `run();`).
- Hand replica on the Studio (no vitest there): the new test's package gives `[reexported.js, runVerifyMain.js, runtime.js]` under the new code and `[runVerifyMain.js]` under the old, so the test fails for the right reason before the fix.
- The real graph over VERIFIER_ROOTS under both patterns: 92 and 92, with no file only in one.
- A real instance in the tree (found by Version Compatibility, 13 Dec 2026 15:49 PT; confirmed here): in `src/core/ModelTierEscalation.ts`, the alias `export type SwapCapability = ...` let the old pattern erase the later `import { KNOWN_GEMINI_MODELS } from '../providers/adapters/gemini-cli/models.js'`. Its walk finds 1 relative specifier under the old pattern and 2 under the new. That file is not in the verifier graph today, which is why the verifier graph is unchanged.
- Version Compatibility, 15:49 PT: their car 1 does not touch this file (no overlap), and both changes go in one install, for one re-verify.
