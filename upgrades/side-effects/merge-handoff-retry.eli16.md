# A green change gets another safe look after a temporary check-read failure

The test line sometimes finishes all of its work successfully, but the merge system cannot read one of GitHub's required check results at that moment. Until now, a single temporary read problem could leave that green change sitting still, even if the check became readable a few seconds later. This change gives that exact kind of refusal one more try after a short wait.

The retry does not give the change new permission to merge. It goes through the same merge watcher again. The watcher reads the current pull request and still checks the signed-in owner, whether the request is open and aimed at main, review and hold requirements, the serving lease, pause switches, the breaker, and the final safe-merge rules. If the same check still cannot be read, the one retry is used up and the line waits for its normal path.

There is a second case: a change can finish its test run on one version of main just as another change moves main forward. The old green result is no longer enough to merge. Instead of waiting for a person to front the pull request, the line asks for a fresh verification using the latest base it can read. The old result is never sent to the merge watcher in that case.

For troubleshooting, the audit keeps only a small category such as an HTTP status number or a known network error name. It drops the original error text, which could contain a private URL or credential. The retry is limited to one attempt for that exact pull request and commit. All retry state is temporary, and a normal code rollback removes the behavior without a data migration.
