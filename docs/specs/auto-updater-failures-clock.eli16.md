# Skip real restart delays in updater failure tests

When the updater needs to restart, it records the request and pauses for two seconds before committing it. The tests already used a simulated clock, but it followed real time. Each successful restart therefore held a test worker for two seconds.

The helper starts one update check, advances the clock by the two seconds that a silent restart needs, and waits for the original check to finish. A thrown error still reaches the test. The tests use a local fake update service and have no session manager.

The separate test for simultaneous updates still pauses the first update while it starts the second. It checks that the second update is skipped before releasing the first one. A successful update always enters the restart path, even when the result says no restart is needed. After releasing the first update, the test advances the clock through that pause too.

If a future update starts doing asynchronous work outside the simulated clock before scheduling the restart, the test could time out. Check the point at which it schedules the pause before changing the advance.

This changes only the way a test experiences time. People using the application see the same behavior. Compare the time for the whole file on the test machine and check every original assertion before accepting the change.
