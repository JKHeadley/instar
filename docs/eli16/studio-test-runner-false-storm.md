# Studio tests when the runner cannot write its lock

Before a test run starts, Instar tries to claim a slot shared with other test runs on the machine. If the main lock stays unavailable, eight numbered witness slots limit how many test runs can proceed outside the normal queue. The Studio's Codex workspace sandbox could read the witness directory but could not write new claims there. The test runner counted the eight refused writes as eight other runs, so a pre-push test stopped before any tests ran.

The runner now distinguishes a filesystem error from an existing slot claim. A real full set of slots still blocks the run. When the lock cannot be written, the runner follows its existing degraded behavior and tells the person reading the output whether it could record a witness. That warning matters because the test run has started without a shared slot. Restoring normal shared admission is tracked separately.
