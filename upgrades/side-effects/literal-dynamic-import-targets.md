# Side-Effects Review — Fixed Import Paths the Verifier's Retry Check Can Follow

**Version / slug:** literal-dynamic-import-targets
**Date:** 2026-12-20
**Author:** Echo, Small Failures (on the Chief of Staff, f6f20976)
**Second-pass reviewer:** Ladder Operations (see below)
**Change class:** capability — ladder: not applicable: no config flag, the console models and the member-loss preflight types load by fixed import paths the verifier's import scan can follow, and a console folder other than the packaged one is refused with a plain reason

## Summary of the change

The verifier re-runs a failed test file on its own only when its import scan (src/localVerify/runtimeImportGraph.ts) can follow every import the file reaches. The scan refuses any computed import() target, by design. Two computed targets sat in the server's graph:

src/server/needsRoutes.ts:
- loadModels(dir) loaded needs-model.js and home-model.js with import(pathToFileURL(path.join(dir, ...)).href), and the team read loaded work-model.js the same way. All three are now plain string targets, '../../dashboard/console/<name>-model.js'. That is <package>/dashboard/console from both src/server (a checkout) and dist/server (the built package: rootDir src, outDir dist). Each carries @ts-expect-error for TS7016, because the console models are plain JS outside rootDir. The type was any before, too.
- The injected consoleDir is kept. It must be the packaged console: any other folder makes the read reject with the fixed reason "Console models load only from the packaged console." (no path in it, since the Needs handlers return operatorError(err) to the caller), where the import used to reject. The comparison is lexical (path.resolve, no symlink resolution), so the same folder named through a symlink or another alias, such as /tmp against /private/tmp on macOS, is refused too. Every caller on main passes the packaged console from the same tree (about 20 test files) or none (production).
- The model cache was keyed by folder. It is now one cached load, retried after a failure as before.

src/server/GraphOwnerMemberLossAction.ts:
- finalize() loaded the preflight types with const moduleURL=new URL('../core/GraphMemberLossHeldPreflight.js',import.meta.url) and import(moduleURL.href). It now uses import('../core/GraphMemberLossHeldPreflight.js'), the same module resolved from the same file. The instanceof check after it is unchanged.

tests/unit/literal-dynamic-import-targets.test.ts adds five cases:
- each file scans without a refusal and names its targets as edges;
- the targets are the packaged console that resolveConsoleDir finds;
- the packaged console, given or left out, loads the models;
- any other folder is refused with the fixed reason, which holds neither path, and is never loaded from.

**Measured with the verifier's own scan** (runtimeImportGraph from main, transpiled, run on main's tree): eleven test files lost their isolated re-run in failed full runs between 16 and 20 Dec. On main all eleven refuse at needsRoutes.ts:252. With the needsRoutes change alone, ten still refused, nine at GraphOwnerMemberLossAction.ts:114 and one at localVerifyWiring.ts:604. With both changes, ten of the eleven scan to the end (1,949 to 1,984 files each). The eleventh, tests/e2e/local-verify-per-peer-lane-limit-lifecycle.test.ts, still refuses at localVerifyWiring.ts:604, which loads the installed safe-merge by path on purpose and is left as it is.

## Decision-point inventory

None. The retry rule and the scan's refusal of computed targets are unchanged.

## 1. Over-block

A console folder other than the packaged one is now refused. No caller on main passes one.

## 2. Under-block

Five computed targets remain in src, in cliEntry.ts, localVerifyWiring.ts, LocaltunnelProvider.ts and two template scripts. A test that reaches one of them still gets no isolated re-run.

## 3. Level-of-abstraction fit

The modules that held the computed targets. The scan is not changed.

## 4. Signal vs authority compliance

No authority change. The re-run's other conditions (main evidence, set match, both switches) still apply.

## 5. Interactions

A file that loads modules through computed paths of its own (such as a test that imports from a variable) still refuses, as before.

## 6. External surfaces

None. GET /needs and GET /mobile/needs read the same models from the same folder.

## 7. Multi-machine posture (Cross-Machine Coherence)

No state or setting. Every machine runs the same code.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the Studio run logs for import-scan-failed, and the history of both lines
- **Found:** 2026-12-16 to 2026-12-20, seven failed full runs (#4732, #4734, #4735, #4739 twice, #4752, #4872), all at needsRoutes.ts:252. In six of them every failed file's retry was refused there. Of the two with a later run of the same head, both passed (#4732, #4735).
- **Differs:** changes the modules to plain targets, as the scan's design asks, instead of the scan

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Constraints set before the build (4b563653): prove both layouts and the injection contract, and run the actual scan to check that the next import does not also stop it. The answer is recorded in the pull request's description.
