# Stacked start, in plain words

Sometimes pull request B is being tested and pull request D is built on top of it. Before this, D had to wait until B merged and then get a full test run of its own.

Now you can ask for D to be tested at the same time by saying "D sits on B". D's run tests main, B and D together. If it passes, the pass is kept in a locked drawer: it is not written in the record book, it puts no green tick on GitHub and it cannot start a merge.

The drawer opens only when the verifier checks, fresh, that B really merged at the exact version it pinned, that main's files are now exactly the files B's own test passed on, and that GitHub's preview of merging D is exactly the files D's run passed on.

If anything else happens, the drawer is emptied and D gets an ordinary full run. That ordinary run is a debt the verifier writes down: if the first request for it is refused, for example because the queue is full or GitHub did not answer, it asks again, also after a restart, until D is in the queue. So D is never left untested.

If D's stacked run fails, the failure is not written down either, because B could have caused it. D gets an ordinary run and that result is the one recorded.

You can stack one pull request on one other, never a chain, and D's branch must contain B's.
