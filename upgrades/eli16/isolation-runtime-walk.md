# Isolation re-run: a type-only link is not a link, and anything unseen refuses (ELI16)

## What this is about

When a pull request is tested, a few tests sometimes fail for reasons that have nothing to do with the change: timing, load, a slow machine. Local Verify can re-run a failed test file on its own, and if it passes alone, the run is not thrown away. That rescue is only allowed when the failed file has nothing to do with the change. If the file could have been affected by the change, a solo pass proves nothing, so it is not re-run.

To decide "could this file have been affected", Local Verify follows the file's imports, the other files it loads, and asks whether any of them is a file the pull request edited.

## What went wrong

On 13 Dec one pull request (#4680) lost a full test run to a test that has nothing to do with it. The test was judged "related to the change" because of a link that does not exist when the test runs. A settings file mentions the changed types file only in type annotations, written as `import('./types.js').ProviderCredential`. TypeScript deletes those before anything runs. The old walk reads them as real imports, so the test looked related and got no re-run.

## What changes

1. **The walk uses the TypeScript parser.** A link is dropped only when the parser itself says it is a type: a type annotation like the one above, or a whole `import type` line. Everything else stays a link: normal imports, mixed imports, `await import(...)`, `import(...).then(...)`, `require(...)`, and `export * from`.
2. **If the walk cannot be sure, the file is not re-run.** That covers an unreadable file, a file the parser reports errors in, and an import whose target is computed at run time (`import(someVariable)`, or even `import(new URL('./x.js', import.meta.url).href)`, because the URL can be changed before the import). Only an import of a plain written-out path counts as a known link. It also covers TypeScript not being available. Before, a walk that crashed was quietly treated as "no links", which meant "unrelated, re-run it". That was the wrong way round.
3. **Tests that run code without importing it are treated as related.** Some tests start the built server (`node dist/cli.js`), start another process, or read a changed file by name. No import walk can see those paths. A test like that, or any test helper it uses, counts as reaching the change. It is not re-run unless the existing "proven flaky on main" rule clears it, with three solo passes. This was found while building this change. One of the two lost tests starts the built server. Without this rule, the first fix alone would have made it re-runnable, and it really does run the changed server code.
4. **The parser also finds a link the old walk missed.** The old text pattern could swallow a real import that came after an `export type X = ...` line. The parser does not, so in that case the new walk finds more links, which is the safe direction.

## What does not change

- A failed file the pull request itself edited is still never re-run.
- Main-branch runs are not affected.
- The verifier fingerprint (the hash of the verifier's own files) is computed exactly as before. The new walk is a separate function used only for this re-run decision.
- The rules for how many files may be re-run and how many solo passes are needed are unchanged.

## What a reader needs to decide

Whether the trade is right. Fewer false "related" verdicts let some flaky tests be rescued. Several new "cannot be sure, so related" verdicts cost some rescues that used to happen. The numbers for both directions, measured over every test file on main, are in the side-effects record.
