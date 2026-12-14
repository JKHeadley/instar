---
title: Local Verify named flake retries
---

Local Verify can run a bounded retry of exact failed assertions when `monitoring.localVerify.namedFlakeRetry` is true on the executing verifier. A file that had other checks still needs a clean full-file confirmation. The result lists recovered test names, and `named-flake-quarantined` audit events identify repeat failures assigned to Scaling the Test Line. A quarantined test is still re-run alone like any other failed test, so a test that only fails under load does not turn every run red; its quarantine row, audit event and owner stay, and the run's flake record still names it.
