# Keep the newest verified change when two checks finish out of order

The main branch can move while a long test run is still working. Imagine a machine starts checking Monday’s first change. A second change lands, and the service proves that its files exactly match an already tested result. The service marks that second change green. When the first test finally finishes successfully, the service must remember both facts. The first change passed its tests, and the second is still the latest one known to be good.

On 13 December the first result replaced the second in the saved record. The next change then appeared to rest on an unverified version. That triggered an extra full test run and took a machine away from other work.

This correction keeps the test result and checks the order of the commits before replacing the credited version. A different result must prove that it follows that version. If the history is missing or the commits belong to different branches with no such relationship, the service keeps the existing credit and records why. A failure still goes through the normal failure checks. This change gives no credit to a run that is still in progress.
