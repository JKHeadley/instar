# Live User-Channel Verification

Status: BLOCKED, not passed.

The throwaway deployment from the worktree started successfully and passed its startup/crash verifier (`test-as-self --no-roundtrip`). The isolated demo bot and group are available through vault references. No credentials were printed or added to the repository.

The existing agent-owned `telegram-demo` Chrome profile was launched through the normal browser helper. A complete page read at `https://web.telegram.org/a/` showed only the Telegram login screen: QR code, phone-number login and passkey login. Page fingerprint: `https://web.telegram.org/a/:187:449474e1`. It is signed out.

The other local profile with Telegram data belongs to the operator and was not used. No existing alternative agent-owned user session was found in the inspected registry/memory records. The canonical bot-based live driver sends through Bot API, which cannot substitute for proof of real user-origin ingestion. No synthetic `fromUser` event or bot send was labeled as user-role proof.

Required next step: restore the dedicated demo user's sign-in, or supply another existing signed-in agent-owned demo profile. Then send an actual user message in the isolated demo group to a throwaway agent running this worktree, deliver an acknowledgment, inject a deterministic outgoing-review rejection, and verify the actual held-answer notice in that user's Telegram surface. Verify repeated holds, revision within grace, restart persistence, a later delivered reply, automation exclusion, and newer inbound diagnosis there. Record actual inbound and outbound receipt ids and the fault-injected verdict.

The unit, HTTP and production-wiring scenarios are engineering evidence only. They do not mark any live user-role scenario as PASS. This blocker must be cleared before declaring the bug finished or merging under the live-user-channel standard.
