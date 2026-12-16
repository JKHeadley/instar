# Browser timeouts say where and how long (plain-English overview)

**Change class:** correction — corrects: observed: the real-Chrome passkey fixture test failed seven times between 3 and 16 Dec 2026 (the last on #4737) with a bare `cdp-timeout:Target.setAutoAttach` that did not say which call timed out or how long it waited, so a slow Chrome could not be told from a late test process; each sighting passed when run again alone. — surface: the Chrome CDP command timeout message

The sign-in browser talks to Chrome by sending it commands and waiting for answers. If no answer comes in time, it stops waiting and reports a timeout. That report only named the command. One test kept failing this way, and nothing recorded whether Chrome was slow to answer or whether the test process itself was too busy to notice the answer in time.

Now the report also says where the command went (the browser itself, which for the first command is Chrome starting up, or one page), the time limit, and the real time that passed. If the real time is far above the limit, the test process was late; if it is close to the limit, no answer arrived in time. No limit, retry or behaviour changes.

## Seen before

- **Searched:** the local-verify run logs and journal for `cdp-timeout:Target.setAutoAttach` in tests/integration/passkey-browser-fixture.test.ts; ChromeCdpReloginBrowser.ts history, including the launch-handshake limit note at the first Target.setAutoAttach; tests/setup/browserLane.ts.
- **Found:** sightings on 2026-12-03, 2026-12-10, 2026-12-12 (two), 2026-12-15 and 2026-12-16 (two, the second on #4737). Earlier work gave the launch handshake its own longer limit, added a warm-up launch and the one-Chrome-at-a-time browser lane.
- **Differs:** those changes moved limits and scheduling; this changes no limit and adds the evidence (call site, limit, elapsed) the next sighting needs.
