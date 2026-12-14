# Side-Effects Review — the account-owner dialog answer looks again instead of giving up

**Version / slug:** `owner-dialog-reread`
**Date:** `2026-12-13`
**Author:** `Echo (Token Pacing)`
**Second-pass reviewer:** `Identity and Security Levels (non-author, Chief c41254d0)`

## Summary of the change

Tier 1 (a revert fully undoes it). `src/core/accountOwnerDialog.ts`: after an arrow key, a frame that does not parse is read again for the existing repaint window (8 × 200 ms) instead of ending the answer at once; adds `MAX_OWNER_DIALOG_ATTEMPTS = 3`. `src/core/SessionManager.ts` (`answerAccountOwnerDialogIfShown`): an answer that ends unverified is tried again on the next readiness checks, up to three answers per wait, and reported loudly only when the last one fails; an unrecognised dialog is still answered once and never again. Two bounds added after review (Identity 80b52151): a retry happens only when the failed answer pressed no Enter (once Enter went on the Copy row, a failure is reported once, naming the step, and never retried, so a lingering first dialog can never take a second Enter and a stuck confirmation is reported on that attempt); and the login read on "Logged in as" is bound for the whole readiness wait (a repaint or a retry naming any other login gets no key). Tests in the two existing dialog test files.

**Change class:** correction — corrects: observed: on 13 Dec 2026 at 17:21 PT a swap resumed the Chief's session under another login; the account-owner dialog answer gave up 0.5 s after its first arrow key because one frame did not parse ("changed or vanished"), the resumed session died 1.6 s later, and the swap had to restore the old account — surface: an account swap whose resume shows the dialog now answers it after a repaint instead of failing the move

Before: inside the answer, the first unreadable frame after an arrow ended it ("changed or vanished"), and the caller allowed one answer per readiness wait. A long conversation repainting under the dialog is enough to fail a swap. Now an unreadable frame is read again until the focus is seen to move or the repaint window ends, and an unverified answer is retried up to three times per readiness wait. Unchanged: rows are chosen only by their words, Enter is pressed only when a re-captured focused row is the target, an unrecognised dialog gets no key at all, and the restore after a failed resume is untouched.

## Decision-point inventory

- `focusTargetAndConfirm` repaint wait: null frame → keep reading (was: stop); focus moved → continue; window ends with null → unverified "changed or vanished"; window ends unmoved → unverified "did not move".
- `answerAccountOwnerDialog` step 1 re-read: a frame naming another login than the one first read does not count as the dialog.
- `answerAccountOwnerDialog` start: `expectedLogin` set and different → unrecognised, no key.
- Outcome `unverified.enterSent`: false when the answer failed before any Enter; true once Enter went on the Copy row.
- `answerAccountOwnerDialogIfShown`: confirmed → done for this wait; not-shown → not counted; unverified with enterSent false and attempts < 3 → warn, try again on the next readiness check (bound to the login first read); unverified with enterSent true → report once ("after Enter on the Copy row … not retried"), no more keys; unverified on attempt 3 → report loudly ("after 3 attempts"); unrecognised → report once, never again.

## 1. Over-block

None added: the change only gives the answer more chances. The answer still refuses whenever the dialog's shape or focus cannot be verified.

## 2. Under-block

A retry presses at most three more arrow keys per answer (the existing move cap) on a dialog whose rows were identified by their words. Arrows never select anything; only Enter does, and Enter still needs a verified focus on the target row. If a first answer had already pressed Enter on Copy and the confirmation did not appear, the next attempt starts from whatever is on screen and is verified the same way (a confirmation it cannot parse as the first dialog is reported as unrecognised and gets no key).

## 3. Level-of-abstraction fit

Both edits sit in the code that already owns the dialog; no new module, no change to the swap, the readiness probe or the resume check.

## 4. Signal vs authority compliance

Not a gate. It answers a CLI dialog the same way as before, with more patience.

## 4b. Judgment-point check

Deterministic and bounded: 8 reads per arrow, 3 moves per dialog, 3 answers per readiness wait.

## 5. Interactions

- QuotaAwareScheduler resume check and resume-failed restore: unchanged; they now see fewer failed resumes.
- detectClaudePrompt: still treats either dialog as never ready, so nothing is typed into it between attempts.
- Injection sequencer: a busy pane is still skipped and not counted as an attempt.

## 6. External surfaces

None. Log lines: a warning per retried attempt; the existing error and degradation report name the attempt count. No awareness entry: no new agent-facing capability.

## 7. Multi-machine posture

Machine-local; runs wherever the session is resumed.

## 8. Rollback cost

Revert; behaviour returns to one answer per readiness wait.

## Seen before

Searched: accountOwnerDialog | answerAccountOwnerDialogIfShown | ACCOUNT-OWNER DIALOG NOT ANSWERED | changed or vanished | resume-failed-restore | open PRs on the dialog (src, tests, side-effects records, server.log, 2026-12-13)
Found: 2026-12-11, the original incident and fix (the dialog was read as a ready prompt and the first Enter chose Exit; accountOwnerDialog.ts and its tests); 2026-12-13 17:21 PT, the Chief's swap to sagemind-echo failed at this answer (server.log 01:21:25-26Z) and was restored to sagemind-justin at 01:22:42Z.
Differs: the 11 Dec fix made the answer exist and verify every key; this one keeps that verification and only stops a single unreadable frame from ending it. No open PR touches the dialog.

## Reproduction (throwaway, 13 Dec 2026 17:33-17:37 PT): cause not reproduced

A throwaway conversation made under one login was resumed under another in a scratch tmux pane (claude 2.1.337, 120x40, then 200x50). The dialog matched the recognised shape, and 90 frames captured every 50 ms after an arrow key all parsed. A short conversation does not repaint, so the failure was NOT reproduced: cause not reproduced. The fix is built on a cause read from the log (one unreadable frame ended the answer), not proven. Why the real session exited 1.6 s later is not proven either; the existing restore covers that case. Proof required after landing (Chief 6c59a483, Identity e5738d0b): a disposable session with a transcript long enough to repaint, resumed under another login at least three times, all answered; only that, with Identity's concur on this tree, lifts the cross-login hold. Throwaway session killed and its copied transcript removed.

## Test and awareness inventory (Chief's standing rule)

- Carried: every existing case in tests/unit/account-owner-dialog.test.ts and tests/unit/session-manager-account-owner-dialog.test.ts, unchanged (confirmed answer, a second pass after a confirmed answer sends nothing, unrecognised sends no key, trust dialog untouched, the readiness wait answers then waits).
- Added (account-owner-dialog.test.ts): unreadable frames after an arrow are read again and the answer completes; a dialog unreadable for the whole window is unverified with no Enter.
- Added (account-owner-dialog.test.ts, review round): a repaint naming a different login gets no Enter; an expected login that differs gets no key (and a matching one is confirmed); enterSent is false before Enter and true after Enter on Copy.
- Added (session-manager-account-owner-dialog.test.ts): an unverified answer is tried again on the next readiness check and then confirmed; three unverified answers are reported once with no further key; an unrecognised dialog is never answered a second time; review round (Identity 80b52151): the first dialog lingering after Enter on Copy is reported once with exactly one Enter ever; the second dialog stuck unfocused is reported on that attempt, not after three; a retry whose dialog names another login sends no key.
- Added (second review round, Identity bad8d525): an Enter that sendKey reports as failed still counts as sent; every answer that may have sent a key names the login it bound before its first key (account-owner-dialog.test.ts); the login is bound from the frame the answer acted on and never stored as null from an unreadable first frame, after which a retry naming another login sends no key; an Enter reported as failed is never retried and the report says one Enter was pressed; the no-Enter report says no Enter was sent (session-manager-account-owner-dialog.test.ts).
- Added (third round, Identity 2faa2374): the outcome counts Enters ATTEMPTED (entersAttempted 0, 1 or 2) instead of a sent flag. Every failure after the Copy Enter is unverified with that Enter counted and the login named; a reworded confirmation and one naming another login were unrecognised before, which the caller read as "no Enter sent". A failed Enter on Continue counts as two. The report says attempts, never delivery ("delivery not confirmed"). Tests: both confirmations after Copy → unverified, entersAttempted 1, login named; a failed Continue Enter → entersAttempted 2 with exactly two Enters (account-owner-dialog.test.ts); caller tests for the reworded confirmation, the other-login confirmation and the uncertain Continue, each asserting the report text, one report and no retry over three passes (session-manager-account-owner-dialog.test.ts). Renamed: the enterSent cases now assert entersAttempted; the "one Enter" report test asserts "one Enter attempt on the Copy row (delivery not confirmed)".
- Owed: proof on a disposable session with a long, repainting transcript, resumed under another login at least three times, before any standing session moves between logins (Chief c41254d0, 6c59a483).

## Conclusion

Small, bounded, verified the same way as before; safe to group.

## Second-pass review

**Reviewer:** Identity and Security Levels (non-author), 14 Dec 2026 05:06 PT: static CONCUR on tree 05eb2534, all three 2faa2374 findings closed; tests and type check run on the rebased Mini screen, any changed behaviour goes back to Identity.

Identity and Security Levels (non-author), 13 Dec 2026 17:38 PT, on tree 7820ac54: HOLD (80b52151). Findings: (1) after Enter on Copy a failure was treated as retryable, so a lingering first dialog could take a second Enter; (2) a stuck confirmation never reached the three-attempt report, because the next poll needs the first dialog; (3) the step-1 re-read accepted a different login after a blank frame. All three corrected in this tree with a test each. Awaiting Identity's read of the corrected tree (one revision, per the Chief's cap).

Identity (non-author) then held the corrected tree (bad8d525) and the Chief parked it to Monday (df5a83af); the park was lifted for authoring on 13 Dec 21:02 PT (Chief 9380b3e8). Three defects, each fixed with a test: (1) the login was bound by the caller from its own look, which stored null when that frame did not parse, so a later retry could act on any login; now the answer binds the login from the frame it parsed before its first key, returns it, and the caller keeps it, never storing null. (2) An Enter that sendKey reported as failed was counted as not sent, so a retry could press Enter a second time; now any attempted Enter counts as sent and is never retried. (3) The degradation report always said "no Enter sent"; it now says one Enter was pressed on the Copy row when that happened. Rebased onto main 7f8719d7 (clean; main changed none of the four files). Lands only on Identity's written read (Chief 9380b3e8); no account move is made with it tonight.

Identity (non-author) held 4647c972 to Monday (2faa2374; Chief 2195834a parked it to the Mon 12:00 review, lift = one complete revision carrying login and attempt stage through every failure after Copy, with the caller tests Identity named, read by Identity). Third revision (14 Dec 05:0x PT): the answer now reports how many Enters it attempted (0, 1, 2) on every unverified outcome, so no outcome after the Copy Enter can be read as "no Enter"; the two post-Copy confirmation mismatches return unverified (entersAttempted 1, login) instead of unrecognised; a failed Continue Enter counts as 2; the caller retries only at 0 and reports attempts with "delivery not confirmed". Awaiting Identity's read.

Screen 1106 (Mini, on 30189f84) was red on the type check: six TS2322 errors in accountOwnerDialog.ts, all `login` typed `string | null` where the outcome wants `string`. Fixed by narrowing once before the first key (`parsed.copyIndex < 0 || parsed.login === null` returns unrecognised); a Copy row is only identified when it names the read login, so no behaviour changes.

Screen 1110 (Mini, on 30189f84): type check clean, integration and e2e green, one unit failure: the full two-step test compared the confirmed outcome exactly and lacked the `login` field the outcome has carried since the second round. The test now expects `login: 'user@example.com'`; code unchanged. It is the only exact-equality outcome assertion missing it in either file.

## Evidence pointers

- server.log 2026-12-14T01:21:17Z-01:22:53Z on the Studio; Chief c41254d0, 7c7f42a4, 6c59a483, df5a83af; Identity 80b52151, e5738d0b. Cause not reproduced (see Reproduction).
