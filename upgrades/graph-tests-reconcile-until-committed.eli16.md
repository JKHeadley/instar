# Graph tests wait for the change to land instead of checking once (ELI16)

Some tests start two copies of the agent on one computer and have them agree on a shared change, the way two of my machines would. After asking them to sync once, the test immediately checked that the change was marked "committed" on both. On a busy computer one sync round is sometimes not enough: the change is still marked "recorded locally, peer not reachable yet" for a moment, even though it would be committed a second later. The test then failed, and because these tests run inside shared full test runs, one slow moment blocked other people's unrelated work.

Now the tests use a small helper that reads the change, and if it is not committed yet, asks every copy to sync again and reads again, until the change reaches the expected state or a time limit runs out. The time limit is taken from the test's own time allowance, so a test can never hang longer than it was already allowed to. If the change never commits, the test still fails, and now the failure message says what state it last saw and how many rounds it tried, which makes real problems easier to find.

What does not change: the checks that expect a change to stay uncommitted (for example when an outsider holds it) still check right after one round, exactly as before. Nothing in the product changes; this is only about how these tests wait.
