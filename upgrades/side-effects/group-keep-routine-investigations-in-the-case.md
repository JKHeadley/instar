- **Harm:** A recurring problem could ask someone to approve an internal report. The investigator also wrote routine updates into conversations.
- **Smallest change:** Keep the action and project without requesting approval. Record progress in the case and give the repair owner the closing instruction.
- **Left out on purpose:** Existing projects keep their text and any outstanding question. A project can still appear as stale after seven days.

# Side-Effects Review — Group: keep routine investigations in the case record

**Version / slug:** `group-keep-routine-investigations-in-the-case`

**Change class:** correction — corrects: observed: a recurring problem could prompt an approval request for a local report — surface: investigation records and project questions

## Summary of the change

Keep investigation notes local and give the repair owner the closing instruction.

## Composition

The single member is upgrades/side-effects/keep-routine-investigations-in-the-case.md, with its plain record upgrades/side-effects/keep-routine-investigations-in-the-case.eli16.md and its release fragment upgrades/next/keep-routine-investigations-in-the-case.md.

## Decision-point inventory

The default local path keeps both records. Existing items are left alone.

## 1. Over-block

The investigator could miss a direct question. Its instructions explicitly preserve immediate replies.

## 2. Under-block

An existing project may still ask for approval. There is no retroactive change to old records.

## 3. Level-of-abstraction fit

Simplest sound route: Approval of a policy change is still required.

## Framework generality

Keeping an internal record requires no decision from the person who reported the problem.

## 4. Signal and authority

Only the handling of local findings changes. The existing feedback setting and route checks remain in force. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The weekly job and guide agree with the project flag. The regular installer refreshes managed jobs. User forks keep their instructions.

## 6. External surfaces

A new local finding remains a project without a request for approval. The job records progress only in the case.

## 7. Multi-machine posture

Each installation refreshes the managed job files. A separate user job stays untouched. The updater replaces the stock routing sentence only where it is unchanged.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

Check new records separately from old ones. Verify closing replies through the repair owner. To be looked at after the installation: count new findings asking for approval and investigator updates recorded in conversations. Expect zero of each.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The repair owner is instructed to reply once after verification. There is no delivery tracker or new scheduled sender.

## Evidence pointers

CorrectionLoopDriver.test.ts, failure-callout-job.test.ts, defaults-on-codex-continuation-and-corrections.test.ts, PostUpdateMigrator-preferencesDashboardTab.test.ts and failure-callout-process-lifecycle.test.ts. To be looked at after the installation: count new findings asking for approval and investigator updates recorded in conversations. Expect zero of each.

## Seen before

- **Searched:** the project tracker, the correction driver, the weekly analysis job, the investigator and the guide updater.
- **Who calls it:** the weekly analysis route and the scheduled investigation job.
- **Reused:** existing project flags, case records, repair commitments and the built-in job installer.
- **Not used:** a second sender or another record of delivery would duplicate the work of the repair owner.

## Constitution check

One completed run on 28 December 2026 checked 113 standards and raised three points.

- The existing three-attempt limit remains. The investigator records an unresolved result in the case. The repair owner can still follow up through the commitment.
- Existing projects keep their text and outstanding questions. This change only affects new findings. Rewriting old project records could change a decision already under review.
- The release checklist in quietcase/owed-after-install.txt assigns Codex Builder Two the check of new approval requests and investigator messages after installation. It records counts only.

## Second-pass review

**Reviewer:** Claude Builder One
**Verdict:** PASS on the code.

The review found old approval language in the weekly job and the guide. Both now describe local follow-up. The updater only replaces the original routing sentence. Existing projects retain their old question and can appear as stale after seven days. The investigator still stops after three attempts.
The last wording change keeps updates out of conversations. The reviewer checked the difference and ran the eight tests for the job.
