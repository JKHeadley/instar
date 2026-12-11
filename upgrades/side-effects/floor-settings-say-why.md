# Side-effects review — a settings-unreadable floor hold says why

**Date:** 2026-12-11
**Author:** Echo, Echo Bugs

**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: observed: the Studio held the local floor as settings-unreadable 09:02:06-09:03:33 PT on 11 Dec (19 such holds since 7 Dec) and no record said which read failed or why — surface: Local Verify floor gate settings refresh, floor-settings and local-floor-held audit rows, gate status

## Summary

FloorGate.refresh reads three GitHub settings in parallel and turned each failure into null with a catch that dropped the error. It now records each failure's reason (first line, at most 200 characters) per read, adds readErrors to the floor-settings audit row when any read failed, exposes readErrors in status(), and offers readErrorSummary(). StatusReconciler.noteHold adds that summary as why to the local-floor-held audit row and its signal, only for a settings-unreadable hold.

The production seams (buildFloorGateGitHubSeams in reconcilerSeams.ts) used to return null on a failed gh api call, an unparseable body, or a ruleset answer with no bypass value, so no reason ever reached the gate. They now throw an Error carrying the gh stderr (or HTTP status, or "unparseable response", or the missing-field reason). FloorGate.refresh catches every throw and stores null, exactly the value the seam used to return, so the settings and every decision are unchanged. These seams have no other caller.

## 1. Over-block

None. The settings values, the state computation (floorSettingsState) and every floor or hold decision are unchanged; only the text recorded beside them is new.

## 2. Under-block

None. No path that held before stops holding.

## 3. Other readers

status() gains a readErrors field; existing fields are unchanged, so readers that ignore unknown fields are unaffected. The why field is additive on the audit row and signal detail.

## 4. External surfaces and data

The reason text comes from the gh api stderr (network or HTTP errors and request URLs) or a fixed message. gh does not print the token in its errors, and the no-identity case is the fixed text "no explicit GitHub identity". The text is cut to one line of at most 200 characters before it is stored.

## 5. Rollback

Revert the commit. No config, migration or state file is involved.

## Class-Closure Declaration

Not applicable to unbounded-self-action: no restart, retry, spawn or notify path is added. The signal is the existing one-per-episode local-floor-held signal with an added field.

## Second-pass review

**Reviewer:** independent non-author reviewer subagent (fresh context, did not write the change), 2026-12-11. First pass ~09:14 PT: HOLD, a real harm: the production seams swallowed every failure and returned null, so no reason would ever reach the gate in production and the release note would have been false. Fixed by making the seams throw with their reason (the gate still maps each throw to the same null), plus a test through the production seams with a fake gh runner. Second pass ~09:16 PT: CONCUR, no harm found; decisions identical, no other caller of the seams, no credential can reach the reason text.
