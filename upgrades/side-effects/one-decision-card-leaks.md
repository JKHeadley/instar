# Side-Effects Review — One Decision Card: three leaks and no-way-back fixes

## Summary of the change
Four small corrections from the One Decision Card map, carried together because the Chief of Staff put the real leaks and no-way-back items first (8 Dec 22:09).

1. **No PIN in chat (D-064).** The "fix dashboard" command in the Agent Attention topic no longer sends the dashboard PIN value to Telegram. It says where the PIN is kept instead (`src/commands/server.ts`, `handleFixCommand`; wording constant `DASHBOARD_PIN_WHERE`).
2. **An agent cannot delete an agent (D-140).** `instar nuke` with `--yes` skipped its only prompt and removed the whole agent folder (memories, relationships, config, logs) with no copy kept. The dangerous-command guard's always-blocked tier now names that command, in all three guard copies (`src/templates/hooks/dangerous-command-guard.sh`, `src/core/PostUpdateMigrator.ts`, `src/commands/init.ts`). A person at their own terminal is unaffected.
3. **Plain refusal for the always-blocked tier (D-032b).** The same three copies stop telling the agent "the user must execute it directly"; the refusal is plain, with no manual task handed to a person. Item 2 sits on this text, so they ride together.
4. **Session watchdog off needs the owner (D-149).** `POST /watchdog/toggle` switching the watchdog off now always gets the same `operator-approval-required` refusal the settings API already gives, with a ready settings change for the existing trust request. Switching it on stays immediate.

## Decision-point inventory
- Guard always-blocked tier: one added pattern pair (`instar[^ ]* nuke`, `cli.js nuke`); refusal text changed.
- Watchdog toggle route: one added refusal branch for off-without-owner, reusing `raiseRefusal`.
No other decision point is added or changed.

## 1. Over-block
- Item 2: the guard reads the whole command, so any agent command line that only mentions "instar nuke" (a grep in docs, a commit message quoting it) is refused too. A stall the author rewords around; none of the five harms.
- Item 4: the refusal is unconditional: the route has no token-versus-owner check, so the dashboard's off switch is refused too. A misfiring watchdog that kills working sessions is then stopped only through the existing trust request and a restart. That is a way back, so none of the five harms; an owner path on the route is a dated follow-up (15 Dec).

## 2. Under-block
- Item 2: the one-click delete in the Windows app is not covered (its code is not in this repository); listed as a follow-up.
- Item 4: the stop-check kill switch and window enforcement stay agent-switchable on purpose (an emergency exit and a state-file gate with no named harm); dated follow-up 15 Dec.

## 3. Level-of-abstraction fit
Each item changes the existing surface in place: the existing fix-command handler, the existing guard tier, the existing refusal used by the settings API. No new module, route, store or setting.

## 4. Signal vs authority compliance
Item 4 reuses the existing owner approval as the authority. Items 1-3 remove text or add a block; they grant nothing.

## 5. Interactions
- Built-in hooks are overwritten on every update (`PostUpdateMigrator`), so existing agents receive items 2 and 3.
- The `instar gate` command line's calls to the stop-check routes are unchanged.
- Other places that send the PIN or a credential into a message are listed in the D-064 notes and are not changed here.

## 6. External surfaces
Telegram text of the "fix dashboard" reply; the guard's refusal text shown to agents; the watchdog toggle route's refusal for off.

## 7. Rollback cost
Revert the one commit. No stored state changes.

## Second-pass review
**Reviewer:** Gap Fixes Go Live (CONCUR at 2d77f800, 8 Dec 22:11, message a09ea998). A harm-only read of the source diff found no named real harm. Its two notes are recorded above: the mention-only over-block (section 1, item 2) and the unconditional watchdog-off refusal (summary item 4 and section 1). The source is unchanged from 2d77f800; only this artifact's text changed.
