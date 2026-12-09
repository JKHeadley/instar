# Side-Effects Review — One Decision Card: wrong messages corrected and dead asks removed (batch 0)

## Summary of the change
The second One Decision Card car, stacked on the leak car. Every item either stops a message that tells a person something untrue, or deletes ask code that nothing reaches so it cannot be wired up later outside the decision card. Seven patches from the consolidation-v3 folder: d027-remove-burn-buttons, d062-d063-false-promises, d061-join-request-notice, d067-slack-sender-id, d115-whatsapp-owner-only-default, batch0a-wrong-messages and batch0b-dead-ask-code.

1. **Burn-alert buttons deleted (D-027).** `src/monitoring/BurnAlertButtons.ts` (Release, Snooze, Extend, Investigate) was never built by anything; it is deleted with its 11 tests, and the callback class-map spec no longer lists it. The spending slowdown still lifts by itself after one hour.
2. **Slack does not claim it flagged an admin (D-062).** An unregistered Slack person is told "An admin can register you" instead of "I've flagged an admin", since nothing notifies an admin (`src/permissions/SlackPermissionGate.ts`).
3. **Slack does not claim it sent a confirmation (D-062).** An out-of-character protected request is told the agent is not acting on it from this message, instead of "I've sent a confirmation ... once you confirm there, I'll proceed"; nothing was sent and nothing would proceed. The `stepUp` metadata on the verdict is unchanged.
4. **WhatsApp /stop does not promise the data stops being processed (D-063).** The reply is now "Session stopped and consent revoked." The call deletes only the consent record (`src/messaging/WhatsAppAdapter.ts`).
5. **The join request notice offers no dead command (D-061).** The admin's Telegram notice no longer says "/approve CODE" or "/deny CODE", which nothing handles. A new `buildJoinRequestNotice` in `src/commands/server.ts` says the person has no access, the request is recorded, and how to let them in. The request is still recorded.
6. **Slack standby commands reach the standby helper (D-067).** The Slack wiring turned a Slack id into 0, which the numeric allowlist never holds, so "unstick" and the others were silently dropped. `PresenceProxy.handleCommand` takes an optional `senderAuthorizedByChannel`, set only by the Slack wiring, which runs after Slack's own fail-closed allowlist.
7. **WhatsApp setup defaults to the owner's number and says what is enforced (D-115).** `instar add whatsapp` without `--authorized` now allows only the `--phone` number (an empty list when there is none), and prints the real enforced list instead of "all users (no restrictions)". Everyone is allowed only on an explicit "*", described as such (`src/commands/whatsapp.ts`).
8. **The organization policy hook stops saying "ask your person" (D-033).** The four fallback texts in `src/core/OrgPolicyGateHooks.ts` say the action was not checked, or to try again.
9. **The passkey instruction stops pointing at a dashboard screen that does not exist (D-100).** The constant in `src/core/PostUpdateMigrator.ts` is reworded, and a new idempotent `migrateClaudeMd` step fixes the same sentence in installed CLAUDE.md files, only on the line carrying `/passkeys/issuer-add`.
10. **The tool-change approval page drops "The agent cannot approve this itself" (D-041).** The sentence was untrue (`src/server/routes.ts`).
11. **The Devices page says "Removed." only on a real removal (D-017).** A 202 (removal waiting for a confirmation) shows the server's own detail, or a plain "Not removed yet" line (`dashboard/phones.js`).
12. **Dashboard sign-in names an outage, not a wrong PIN (D-089).** When the PIN was accepted but the health check then failed, it says the agent cannot be reached (`dashboard/index.html`).
13. **The model-routing confirmation prompt is deleted (D-076).** `TelegramConfirmer.ts` and `TelegramConfirmationTransport.ts` are deleted with their tests; `FrameworkModelRouter` now always returns the catalog default, which both callers (`instar route` and the framework-router test route) already got because they pass no topic.
14. **The unused health-notice builder is deleted (D-077).** `buildHealthNotice` in `src/messaging/TelegramAdapter.ts` had no caller; the agent-health lane's welcome text no longer promises a reply-able next step, and spec paragraph D3 is removed.
15. **The dead Telegram `/desktop` approval path is deleted (D-075).** The handler was only ever set to null and the server runs remote desktop in PIN mode, so the two interceptions (polling path and forwarded-message route), the handler methods and the shutdown line go, with their test file.
16. **The old remediation proposals page is deleted (D-090).** `dashboard/proposals.html` and its screen inventory entry; nothing linked to it. The proposals API stays.
17. **The per-topic auto-approve-all switch is deleted (D-109).** GET and PUT `/prompt-gate/topic/:topicId/override` stored a value nothing read; the write-surface inventory entry goes with them.
18. **The evolution "reply approve" notice formatter is deleted (D-073).** `formatNotification` and `formatDigest` in `src/core/AutonomousEvolution.ts` had no caller; their 6 tests go too.

## Decision-point inventory
- `PresenceProxy.handleCommand`: one added condition that skips the numeric allowlist when the caller passes `senderAuthorizedByChannel: true`. Only the Slack wiring passes it.
- `addWhatsApp`: the default allowed list changes from empty to the owner's number when `--phone` is given (`resolveAuthorizedNumbers`); the printed summary follows the list (`describeAuthorizedNumbers`).
- `dashboard/phones.js` Remove: one added branch on status 202.
- `dashboard/index.html` `authenticate()`: one added branch on `token !== pin` choosing the error wording.
- `migrateClaudeMd`: one added replacement step, matched on the passkey issuer line.
- Removed decision points: the `/desktop` interceptions (two), the burn-alert button handler, the model-routing trigger gate and confirmer call, and the two prompt-gate override routes.
No other decision point is added or changed; the remaining items change text only.

## 1. Over-block
- Item 7: `instar add whatsapp` with no `--phone` and no `--authorized` still ignores every message, the owner's included. That was already true on main; only the printed summary changes, so it now says "nobody yet". Letting the owner in after a QR link is a dated follow-up (15 Dec). None of the five harms.
- Item 15: a `/desktop` message now reaches the session as ordinary text. No code is ever issued in PIN mode, so it can carry no live credential. None of the five harms.
- Item 3: a Slack person whose out-of-character protected request is refused gets no way to confirm from Slack; that was already true (nothing was sent), so the reply now matches. None of the five harms.

## 2. Under-block
- Item 6: Slack standby commands now run for any sender Slack's allowlist accepted, the same set that already reaches the agent. The numeric check is unchanged for Telegram.
- Item 7: saved WhatsApp settings are not migrated, so an existing explicit "*" stays open. Listing those agents and raising one card each is a dated follow-up (15 Dec); narrowing a live list could cut a person off mid-conversation.
- Item 2: the "Want me to ask an owner...?" offers in the Slack gate were not checked for a handler; left to the D-061/D-062 card work.
- Items 1, 13, 15, 16: the remaining dead pieces (the runbook's `isSnoozed` hook, `PreferenceStore`/`TriggerGate`/`OverrideDetector`, DirectDesktopAccess's unused 'telegram' mode, the remediation Telegram approval channel stub, and AutonomyGate's approval queue for D-091) are each a dated follow-up (15 Dec), left out to keep this car to pure deletion.

## 3. Level-of-abstraction fit
Every item changes the existing surface in place: existing reply texts, the existing setup command, the existing standby handler, the existing migrator, and existing dashboard scripts. Items 13 to 18 and 1 only delete. The one new export, `buildJoinRequestNotice`, exists so the notice can be tested; the two WhatsApp helpers exist for the same reason. No new module, route, store or setting.

## 4. Signal vs authority compliance
Item 6 relies on the authority Slack already applies (its fail-closed allowlist) rather than adding a second one. Item 7 narrows a default; it grants nothing. Item 17 removes a stored switch that would have widened approvals had anything read it. All other items change text or delete code; they grant nothing.

## 5. Interactions
- Built-in hooks are rewritten on every update, so installed agents receive item 8 with no extra migration. Item 9 reaches installed agents through its own `migrateClaudeMd` step; the neighbouring D-099 step and the mandates pointer are untouched (covered by the edited migrator test).
- The leak car also edits `src/server/routes.ts`, `src/commands/server.ts` and `src/core/PostUpdateMigrator.ts`. This car is stacked on it, so its edits to those files sit on top of the leak car's rather than beside them.
- Items 16 and 17 remove entries the design-screen registry test and the write-domain ratchet read; the entries go in the same change.
- The plain-user-notices lint only reports a lower count after items 14 and 15; it does not fail.
- Old `topic-session-registry.json` files keep a never-read `topicOverrides` key; nothing reads it.

## 6. External surfaces
Slack reply texts (items 2, 3); WhatsApp /stop reply (item 4); the admin's Telegram join request notice (item 5); Slack standby command replies, which now arrive (item 6); the `instar add whatsapp` output and saved default (item 7); the organization policy hook's text shown to agents (item 8); the installed CLAUDE.md passkey line (item 9); the tool-change approval page (item 10); the dashboard Devices notice and sign-in error (items 11, 12); the agent-health lane welcome text (item 14); the removed dashboard page and routes (items 16, 17).

## 7. Rollback cost
Revert the one commit. Two pieces of state stay changed after a revert, neither harmful: installed CLAUDE.md files keep the corrected passkey sentence (item 9), and WhatsApp settings written by `instar add whatsapp` while this was live keep the owner-only list (item 7), which the person can widen with `--authorized`.

## Riding alone: test changes and the framework-list drift test

This batch first rode in the cars 2 to 5 group, where the group trace covered its test files. It went red there: tests/unit/framework-list-drift.test.ts failed because this batch removes the framework list from src/commands/route.ts together with the OverrideDetector and TelegramConfirmer ask path it fed, and that test still expected the route CLI to name SUPPORTED_FRAMEWORKS. It now rides alone with one added change.

- tests/unit/framework-list-drift.test.ts: the route CLI check now asserts that route.ts keeps no hand-written framework list of its own and resolves --framework through resolveFrameworkAlias. The guard against a hand-written list stays, and it is wider than before: any KNOWN_FRAMEWORKS array literal fails it, not only the old three-name literal. Test count unchanged (10).
- Test files that lose tests, each for code this batch deletes: TelegramConfirmer 14 to 0 and TelegramConfirmationTransport 9 to 0 (files deleted), FrameworkModelRouter 13 to 3 (ask paths removed), desktop-telegram-approval 2 to 0 (the /desktop handler removed), burn-detection-phase-5 15 to 4 (BurnAlertButtons deleted), AutonomousEvolution 31 to 25 (formatNotification and formatDigest removed).
- Real harm named: none. The drift test edit only matches the code it checks; no protection is removed.

## Second-pass review
**Reviewer:** Echo Bugs (CONCUR at d9ac6c71, 8 Dec 22:36, message 08d0d388). A harm-only read of the diff from 3b2a6f72 found no named real harm: the Slack sender flag is set only after Slack's fail-closed allowlist check; WhatsApp only narrows; the deleted model-router confirmation was unreachable; deleted burn-alert files have no remaining references. Noted, not a harm: on Slack, standby commands now reach handleCommand with sender 0 plus the flag, so a per-user audit of those commands reads 0 (dated follow-up 15 Dec). The source is unchanged from d9ac6c71; only this section changed.

**Reviewer (riding-alone test edit):** Scaling the Test Line, one harm-only round, 9 Dec 2026 02:57 PT. CONCUR: route.ts has no KNOWN_FRAMEWORKS array and still resolves --framework through resolveFrameworkAlias, so the test checks the new behavior without dropping a protection. The wider regex can only fail a future hand-written duplicate list, which is not a named real harm.
