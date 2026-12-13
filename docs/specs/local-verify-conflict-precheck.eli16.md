# A quick check before a pull request takes a test slot

Local Verify runs tests for pull requests so the project can catch problems before changes land. Sometimes GitHub already knows that a pull request conflicts with the current version of `main`. In that case the tests cannot give a useful answer until someone resolves the conflict, but the pull request can still sit in line and use a test machine.

This change asks GitHub for its mergeability result when a pull request enters Local Verify. If GitHub clearly says that the pull request conflicts with the exact current `main`, Local Verify keeps it out of the runnable queue and sends one notice to the configured operator. When `main` changes, Local Verify checks the waiting pull requests again because a new main version can create or resolve a conflict.

The check is deliberately narrow. A missing result, a temporary lookup failure, or GitHub's `UNKNOWN` answer does not count as a conflict. A pull request that was held for a conflict returns to the line only after a fresh result says it is mergeable against the current main version. The change uses the existing operator notice and queue; it adds no new service, stored state, or message to a pull request author.

The focused service tests cover both sides of the decision: definite conflicts leave the queue and generate one notice, while unknown mergeability remains eligible. They also cover a conflict created after a new main version arrives. Reverting the change restores the old behavior and requires no cleanup.
