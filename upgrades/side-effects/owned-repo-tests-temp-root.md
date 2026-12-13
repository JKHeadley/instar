# Side-Effects Review — Owned-repository tests stay inside a temp folder

**Version / slug:** `owned-repo-tests-temp-root`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: three owned-repository tests wrote fixture repositories into the real home folder of the person running them and failed when that home was a temp folder or inside a checkout — surface: an optional temp-roots list on repository discovery, used only by tests`

Tier 1, reversible. Tests are edited but not run by the author.

## Summary of the change

Repository discovery hard-coded the temp folders it skips, so tests could only make a discoverable fixture home under the real home folder. Discovery functions and the registry now accept an optional temp-roots list whose default is computed exactly as before. The three tests create their fixture home with mkdtemp under the system temp folder, pass an empty list, and remove the folder in an after-hook that runs even if a server stop throws.

## Decision-point inventory

- `isExcludedPath` — modify — optional third argument; default equals the old list.
- `isAllowedRoot`, `enclosingRepoRoot`, `runScan` context — pass through — forward the optional list.
- `OwnedRepoRegistry` deps and `createOwnedRepos` input — pass through — optional field, unset in production wiring.

## 1. Over-block

None added. With the list unset, every exclusion is byte-for-byte the same set of paths.

## 2. Under-block

A caller that passes an empty list makes temp folders discoverable. Only the three tests pass it; production wiring in the server never sets the field. Peer copies and the drill stay excluded whatever is passed, and a new unit assertion proves it.

## 3. Level-of-abstraction fit

The temp list is an input of the discovery rule itself, next to the user home it already takes, so the seam sits where the rule lives rather than in a test-only global.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change adds no signal and no authority; it is a test seam on an existing path rule.

## 4b. Judgment-point check

No judgment point. The exclusion stays a fixed structural path check.

## 5. Interactions

- The unit path-check case now uses a synthetic home outside temp for its four original assertions, so they prove the same rule regardless of where the test runner's home is.
- The integration and end-to-end after-hooks guard against an unset home and run removal in a finally block.

## 6. External surfaces

None. No route, file format, log or notice changes.

## 7. Multi-machine posture

Machine-local and unchanged: no replicated state or pool behaviour is touched.

## 8. Rollback cost

Revert the commit. No data or agent state depends on the option.

## Conclusion

The smallest product seam that lets the tests own their fixture folder, with production defaults unchanged and every assertion kept.

## Screen

Screen by Turns on this exact code tree: tests/unit/owned-repo-registry.test.ts, tests/integration/owned-repo-routes.test.ts, tests/e2e/owned-repos-alive.test.ts, every tests/unit file importing src/monitoring/ownedRepos, lint and tsc.

## Second-pass review

**Reviewer:** echo-increasing-throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 554fe2bf-bd31-4bbb-ae42-9f17f564be98, harm-only, one round: "I compared the default exclusion list with main: absent tempRoots still resolves os.tmpdir() and excludes the same five roots, while peer-copies and drill remain unconditional exclusions. The only production createOwnedRepos call at this base is src/commands/server.ts and it does not pass tempRoots; only the three tests pass []. I found no path for the test override to affect normal production discovery or any owner-data harm in the fixture-home changes."
