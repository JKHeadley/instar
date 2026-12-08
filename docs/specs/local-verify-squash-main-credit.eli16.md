# When main needs another full test run

Today a change can pass the full test suite and still make the Studio repeat that exact work after GitHub squashes the change onto main. The old shortcut checks for an ordinary merge with two parents. A squash has only one, so the shortcut ignores the passing result even when the two trees contain the same bytes.

The new check asks GitHub to identify the change that created the landed commit and verifies that a signed full already tested that change on the same base. It checks the actual landed tree, the test policy, all required test lanes, and the runtime. If any proof is missing or inconsistent, the verifier runs main normally. The Studio also keeps an independent check after a leadership change, when main is unhealthy, and at regular intervals. Reusing a result never refreshes that independent baseline. The scheduler waits two minutes for a stable head before an ordinary check so it can move more quickly without using an unconfirmed head.

After a restart, the Studio can also read its own recent full test receipt and skip a repeat when the same machine, code, verifier rules, and Node runtime still match. The original finish time still determines when the next baseline is due. A different lease holder or missing proof still requires a new run.
