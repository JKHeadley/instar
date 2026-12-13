# Tests reach only this machine (ELI16)

Our tests are supposed to run in a bubble. When a test needs to call an outside service, it should use a fake stand-in. Some tests forgot, so running the test suite sent real requests out to the internet: feedback posts, Telegraph pages, Slack lookups, even real deletion requests to our telemetry service. If a real login happened to be present, a test could have sent a real message to a real person. And with no network, those tests failed for reasons that had nothing to do with the change being tested.

Now the shared setup that every test loads blocks any web request to anything except this machine itself. A test that tries gets a clear error naming the address it tried to reach, and nothing is sent. Tests that use a fake stand-in aren't affected. A test that really must go live can say so with one setting.

The first full run with this on will show every test that still reaches out. That list is exactly the set of tests still to fix.
