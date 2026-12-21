# Sign-in repair names its cause side effects

**Change class:** correction — corrects: observed: a failed browser sign-in repair said only that the Apple Event failed, so a locked screen could not be told apart from a refused permission, and security notices about an exposure or a grant to revoke could expire like ordinary notices — surface: a failed browser repair names the macOS error and records whether the screen was locked or asleep, and such security notices stay open until someone handles them

Tier 1. Six runtime files change: src/core/AttentionLifecycle.ts, src/core/MachineLockStateReader.ts, src/core/SubscriptionReloginOrchestrator.ts, src/core/SubscriptionReloginRuntime.ts, src/core/SubscriptionReloginStore.ts and src/templates/scripts/browser/chrome-js.sh.

- **Over-block.** Nothing is blocked. The wider notice rule keeps more notices: one whose title names an exposure, a grant to revoke or an authorization for someone else stays open until someone handles it. "Rotate" followed by a word that contains "key" also matches; that errs toward keeping.
- **Under-block.** A security notice in other words can still expire. A screen state that cannot be read adds nothing.
- **Layer and authority.** The reading and the note are a signal. They change no outcome, reason or retry. See docs/signal-vs-authority.md.
- **Interactions.** A failed step waits up to three seconds for the reading. A cancel during that time wins, and the note is refused on a finished or newer record. The rule that reopens a cancelled incident now looks at the last real change of state, so a note cannot hide a cancellation. If the service stops during the reading, a refusal such as a wrong account is not recorded; after the restart the repair still waits for the operator.
- **External surfaces.** chrome-js.sh prints a longer error after the same prefix, with the same exit code. It asks the local server for the screen state, with the token on standard input and a limit on every step. No route or setting changes.
- **Multi-machine posture.** Machine-local: the screen, the browser and the repair belong to one machine.
- **Delivery.** Installed agents get the script through the normal update, which always writes the shipped copy.
- **Rollback.** Revert the commit. There is no flag, migration or state repair. Notes already written stay as harmless rows.

## Seen before

- **Searched:** main's history and source, and open pull requests, for `apple-event-failed`, `candidate-readmitted-source-reopened`, `SECURITY_RE` and the lock state reader.
- **Found:** 2026-11-26, screen locks on two machines made browser repairs fail without a reason; 2026-11-27, #3980 (a cancelled sign-in incident is reopened while the account is signed out), which is on main; and the open pull request #4022 of 2026-11-28, which holds these parts in a much wider change and conflicts with main.
- **Differs:** this takes only the parts of #4022 that help at once. The passkey step and the authenticator at a phone prompt are left out. #4022 closes when this is published.
