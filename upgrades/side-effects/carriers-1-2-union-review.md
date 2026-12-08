# Union independent review: cars 1 and 2

This evidence record covers the exact tree 8a4e7fa9699dc4113f112b71dc857218f3ab5f85 at commit
7ce23ef42cc85a0eef39477d76ccd41f17b7bed8, on main f8df1aea2b626bea81046cff43fb8745252a7349. It is the one review the
merge verifier needs over the union of flagged paths (harness paths plus every changed test file, because the static
skip ratchet fired) for the two stacked cars:
- car 1: Codex-only internal-call pace skip; embedding model and cloudflared caches outside the install folder;
- car 2: scheduled scripts skip while the supervision census is unavailable, with its test fix; only the lead machine
  creates or pins the Dashboard topic;
Each member was reviewed at its own exact commit before this record.

## Second-pass review

**Reviewer:** echo-scaling-the-test-line (code concurrence 20766690-72a6-4ebe-b772-c4de7f71f6e2, confirmed to Turns as 26503004), who wrote none of the four members.
**Disposition:** Concurred on the code of all 20 flagged paths at head 7ce23ef42cc85a0eef39477d76ccd41f17b7bed8, tree 8a4e7fa9699dc4113f112b71dc857218f3ab5f85, against f8df1aea: no blocking finding. The built Cloudflare fixture skips only where dist is absent or on Windows; the real-model integration test is excluded from pre-push because that lane lacks model setup, and is added to the normal model setup; census fixtures wait for the real startup census; the standby Dashboard checks cover the shared server boot wiring; the pool rule is framework-local. A further read by a separate reviewer that wrote none of it also concurred, with one low note below.

## Evidence and effects

Two skips are added in this range, both justified: `tests/integration/cloudflare-built-provider-bin-path.test.ts` uses `describe.skipIf(!DIST_BUILT || win32)`, and the full run builds dist before any worker, so the suite runs there; `vitest.push.config.ts` excludes `embedding-cache-dir-real-transformers.test.ts` from pre-push only, and the file is added to the real-model setup so the full run prepares the model and runs it. No assertion is loosened. The harness changes add coverage and weaken nothing the full run executes.

Low note carried, not blocking: three tests in `tests/unit/telegram-dashboard-topic-lead.test.ts` assert on server and route source text; the four adapter tests above them are behavioural. A seam test should replace the source-text checks in a later change.

Reverting this record changes no source or test bytes; it only removes the union review evidence.
