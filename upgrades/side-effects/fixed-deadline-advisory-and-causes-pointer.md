# Side-Effects Review — Advisory fixed-deadline count and the withheld-cause pointer

**Version / slug:** `fixed-deadline-advisory-and-causes-pointer`
**Date:** `2026-12-16`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Increasing Throughput (non-author; held r1 ac1c0052 in 78e9b8be, CONCUR on r2 98210e8f in 86c3c613)`

**Change class:** correction — corrects: observed: #4727 failed twice (15 Dec 2026) on fixed real-time deadlines in tests (a `timeout: 3000` on a hook child process, an elapsed bound of 5000 ms on a 5 s limit, measured 5020 ms) and #4732 failed on vi.waitFor's 1 s default, while the fixed-wait ratchet counts only fixed sleeps; and a withheld file-level cause in the failure summary pointed at the raw report copy, which never holds the cause because it comes from the lane reporter's causes sidecar that was not kept (Chief 40dc5c0f and a4311540) — surface: the fixed-wait test check and the raw-report keeping step of a red Local Verify run

## Summary of the change

1. **Advisory fixed-deadline count (CMT-5041).**
   - tests/helpers/fixedDeadlineCount.ts counts one per line:
     - D1: a literal `timeout: N` within 8 lines of an exec or spawn call;
     - D2: a timeout-named value defaulting to a literal with `?? N;`, with no call before the `??`;
     - D3: a literal `toBeLessThan(N)` or `toBeLessThanOrEqual(N)` on a line measuring elapsed time;
     - D4: a `vi.waitFor(` call naming no timeout.
   - N must be at least 50 ms. Comments and `fixed-deadline-ok:` lines are skipped.
   - tests/unit/test-fixed-deadline.baseline.json holds per-file counts generated from origin/main fcc6c10c: 829 lines (D1 226, D3 134, D4 469) in 334 files.
   - The ratchet test reports files above or below the baseline through console output and NEVER fails on them. Advisory by the Chief's ruling 40dc5c0f.
2. **Withheld-cause pointer (CMT-5043).**
   - FALLBACK_CAUSE_WITHHELD named the raw report copy, but the cause comes from `<errors file>.causes.json`, which keepRawReports never received.
   - The text is now conditional, because it is written before any keeping is attempted. It says that, if a red run kept it, the matching .errors.json.causes.json holds the reporter's bounded, unmasked line. FALLBACK_WITHHELD likewise says a raw report copy, if kept, has the status and outcomes, and a matching causes file, if kept, has the cause.
   - The orchestrator collects each lane and solo causes file in a separate list. keepRawReports copies them only after every report and summary, so existing priority is unchanged, with these rules:
     - a ceiling of CAUSES_FILE_MAX_BYTES (64 KiB of actual bytes) within the room left. readFileCauses limits the decoded string length to 64 K characters instead, so the two differ for multibyte text; both fit the reporter's bounded output;
     - regular bounded reads;
     - private, exclusive writes (0600, wx);
     - bytes counted before the write;
     - a fault on one isolated ("could not be kept").
     A missing file is skipped. The files are never read into the masked failure evidence. FILE_CAUSES_MAX bounds only the producer, so the keeper's own ceiling is the real bound.

**Verified on the named cases (Chief 40dc5c0f).** The counter was run with node on the real files:
- claim-intercept-lifecycle before 51718d1b counts 11, after it 6. The remaining 6 are D3 bounds such as `expect(elapsed).toBeLessThan(500)`, real product timing asserts that stay counted.
- dangerous-command-guard-fail-closed: 2 before, 1 after. The remaining one is a `timeout: 10_000` on a spawn.
- security-preflight-routes before CMT-5040 counts 2 (D4) and after it 0.
- A sample of each kind on main was read by hand. One false positive was found and fixed: a constant `X_TTL_MS` checked against a number.
- Remaining known over-count: a fake-clock value bound with toBeLessThanOrEqual on a name like `one.ms`. It is advisory only.

**The one way this could do harm, and why it does not:** a test that newly fails. The deadline count never fails. The withheld-cause change only adds a small file to an existing best-effort copy and changes one fixed string, which tests import as a constant.

**Proportion:** Tier 1. 2 source files (a separate causes list and a bounded tail loop in the keeper, two strings), 1 new test helper, 1 new baseline, 4 test files.

## Decision-point inventory
None. Advisory output and a diagnostic copy.

## 1. Over-block
None: nothing fails on a count.

## 2. Under-block
The counter is line-based and misses fixed deadlines in shapes it does not name (for example a hook's or test's own timeout option, or a timeout passed through a variable). D4 is a heuristic: the word `timeout` anywhere in the callback hides a default wait, and parentheses inside strings can move the end of the call text. This is stated, not hidden.

## 3. Level-of-abstraction fit
It sits in the existing fixed-wait check beside the fixed-sleep count, with the same baseline pattern. The pointer fix sits at the existing raw-report list.

## 4. Signal vs authority compliance
Signal only.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
- It stacks on the oversize-report summary, which changes the same failureEvidence.ts and orchestrator.ts. There is one editor at a time on failureEvidence.ts (Throughput 637c6b12).
- Causes files count in the raw reports' 24 MiB total but come after every report and summary, so they never displace one.
- The kept causes file holds the reporter's bounded but UNMASKED first line and file paths. It stays in the private (0600) kept folder beside the raw reports, which are unmasked too, and out of the masked failure evidence.

## 6. External surfaces
None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)
None.

## 7. Multi-machine posture (Cross-Machine Coherence)
None. Test-time text and per-run local files.

## 8. Rollback cost
Revert.

## Migration parity
None.

## Tests and thresholds
No threshold, limit or verdict change. The fixed-sleep ratchet is unchanged.

## Unverified, stated plainly
- The unit tests have not run yet. Authors do not run the test runner on the Studio, so they need a booked run.
- The counter's expected counts were checked by running the helper with node on all 21 case strings and on the named files.
- narrow-typecheck on the changed files: 0 errors.
- Increasing Throughput held r1 ac1c0052 (78e9b8be) on causes retention and pointer accuracy; r2 answers it.

## Seen before
- **Searched:** git history of tests/unit/test-fixed-wait-ratchet.test.ts and src/localVerify/failureEvidence.ts; this session's work ledger.
- **Found:** #4572 (11 Dec 2026) added the fixed-sleep ratchet; 51718d1b (15 Dec 2026) fixed the two #4727 tests by hand; CMT-5040 (16 Dec 2026) fixed the #4732 waits; the lane reporter's causes sidecar came in 8294330112 (12 Dec 2026), and the withheld-cause note in #4679 (13 Dec 2026).
- **Differs:** the earlier work fixed each test, and this makes new ones visible. The pointer change makes the kept evidence match its own text.

## Conclusion
New fixed deadlines in tests become visible as they arrive, and a withheld cause can be found where the summary says.

## Second-pass review
Increasing Throughput held r1 ac1c0052 (78e9b8be). The advisory had no blocking issue, apart from describing D4 as a heuristic. CMT-5043 was held on three points:
- the pointer promised a kept file before retention was attempted, and FALLBACK_WITHHELD pointed at raw JSON for a cause;
- the sidecar slots were interleaved ahead of later reports, with no keeper ceiling and no fault isolation;
- the tests did not exercise a real message-less failure, and did not separate the lane and solo copies.
r2 98210e8f answers all three. Throughput gave CONCUR on r2 (86c3c613): both pointers are conditional; causes files follow all reports and summaries with bounded regular reads, budget counted before private exclusive writes, and per-file fault handling; the fixture exercises the real fallback and keeps the lane and solo markers out of the masked evidence.
