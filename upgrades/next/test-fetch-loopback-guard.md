<!-- bump: patch -->
## What Changed
Tests only. The shared test setup now refuses any fetch to a host other than this machine (127.0.0.x, ::1, localhost, *.localhost): the call fails at once with a message naming the host, before anything is sent. A test that stubs fetch replaces the guard and is unaffected. A deliberate live test can set INSTAR_TEST_ALLOW_NETWORK=1. The feedback route tests now answer every webhook call offline for the whole file, so none of them can reach the configured outside address.

## What to Tell Your User
Nothing changes for your agent. The test suite can no longer send real requests to outside services from the machines that run it, and tests no longer go red just because the network was slow.

## Summary of New Capabilities
None. This is a test-suite safety bound.

## Evidence
New guard test `tests/unit/test-setup-network-guard.test.ts`: outside hosts (example.com, telegra.ph, slack.com, a private address, a look-alike localhost name) are refused before sending, as are Request and URL objects; a 127.0.0.1 server and localhost pass; a vi.spyOn stub replaces the guard and restoring it brings the guard back.
