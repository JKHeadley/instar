# Allow a slow child process to start during the full test run

This change adjusts one automated test for the command-line provider. The test starts a small stand-in program, waits until that program writes its process ID, asks the provider to cancel, and checks that the program has really exited. It is meant to prove that cancellation cleans up a stubborn child process.

The test previously waited only three seconds for the stand-in program to start. In a full repository run with many tests working at once, the process did not start within that window, so the test failed before it reached the cancellation behavior it is designed to check. The same test passed when run alone, including the child cleanup assertion. The full run's failure and the isolated pass point to a timing limit in the test setup, rather than evidence that cancellation left a process behind.

The test now allows up to ten seconds for startup and has a fifteen-second overall limit. It still requires a positive process ID, still cancels the provider call, and still verifies that the child is gone before the call returns. A child that never starts or that survives cancellation continues to fail the test. This changes no shipped runtime behavior, settings, or user-facing surface. The rollback is a one-file revert.
