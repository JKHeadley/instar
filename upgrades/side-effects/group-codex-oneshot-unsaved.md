- **Harm:** every short background Codex call was saved as a session with its prompt; on one computer the Codex databases reached 28.7 GiB and grew by about 1 GiB in 8 hours, with 45.9 GiB of disk left.
- **Smallest change:** the Codex flag that leaves a call unsaved, on calls that run on a pool account, and no session id for them in the usage record. No setting removes this harm: the flag belongs to the single call.
- **Left out on purpose:** two callers whose use was not measured, a clean-up of old sessions, a new setting, a check of the Codex version.

# Side-Effects Review — Group: background Codex calls are no longer saved

**Version / slug:** `group-codex-oneshot-unsaved`

**Change class:** correction — corrects: observed: on one computer the Codex databases reached 28.7 GiB because every short background call was saved as a session, about 9,000 a day on one login — surface: the disk no longer fills with saved background calls

## Summary of the change

A short background Codex call on a pool account is not saved as a session any more, and the usage ledger is not told to wait for one. Tier 1, one runtime file.

## Composition

The single member is upgrades/side-effects/codex-oneshot-unsaved.md, with its plain record upgrades/side-effects/codex-oneshot-unsaved.eli16.md and its release fragment upgrades/next/codex-oneshot-unsaved.md.

## Decision-point inventory

*(none)* The change gates nothing. Which calls stay saved follows from one fact: whether the call has a pool account.

## 1. Over-block

Nothing is blocked.

## 2. Under-block

Calls on the ambient login are still saved, on purpose: an agent without an account pool reads its usage limits only from its newest saved session.

## 3. Level-of-abstraction fit

The provider already sets the arguments and the usage record of these calls. Simplest sound route: one argument and one field there.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The usage ledger counts the tokens of such a call from the call itself in the default JSON mode, and opens no pair. In plain mode they are no longer counted. The older token table no longer lists these calls. Limits of pool accounts are read live first; with the live read failed or switched off, a login without conversations shows an older reading.

## 6. External surfaces

One more argument to Codex. No route, setting or message changes.

## 7. Multi-machine posture

Machine-local by design: each server starts its own calls and each computer has its own Codex files.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The flag works on both Codex versions tested. That the disk stops growing is shown only after the install.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No self-triggered action is added or changed; the background calls themselves stay as they are. No registered class names saved files that pile up.

## Evidence pointers

tests/unit/codex-cli-provider-execjson.test.ts and tests/unit/core/CodexCliIntelligenceProvider-account.test.ts.

## Seen before

- **Searched:** the history of the provider file, every use of the flag in the repository, open pull requests that touch these files, and every reader of saved Codex sessions.
- **Found:** a note in the Codex adapter folder left the flag out because of the hang on 0.130.0, and accepted the saved sessions as the price. The setup wizard already uses the flag, and so did a bench script of November 2026 with the same output mode as here.
- **Differs:** the hang is not seen on 0.177.3, and the price has become 28.7 GiB.

## Constitution check

One run on this record, completed, three possible violations.

- **Judgment Within Floors.** The 15-minute age of a usage reading stops all new work. That rule exists already and is not changed here. The change is shaped so that it does not trigger the rule.
- **Cross-Store Coherence Is an Invariant.** The older token table no longer lists these calls. True, and named above. In the default mode no total is counted twice or lost in the usage ledger, and that table shows saved sessions, which these calls no longer have.
- **Bug-Fix Evidence Bar.** The calls show that the flag works, not that the disk stopped growing. True until the change is installed. Then the number of saved one-off sessions on the counted login is read again for one day. The other installed version was tested after this run.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS on the source, after two corrections to this record.

The usage ledger counts a reported call once by its call id, and a call without a session id opens no pair. The settling step only visits open pairs. No later step resumes such a call or depends on its saved session.

Two limits were missing from the record and are in it now. In plain mode a call reports no usage, so an unsaved call on a pool account is not counted any more. With the live reading of usage limits failed or switched off, a login without conversations shows an older reading. No separate stop rule for pool accounts was found.

Source review only: the reviewer ran no test and no type check.
