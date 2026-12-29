- **Harm:** When the command guard stopped a merge, the empty command field gave reviewers no way to distinguish common patterns in the refusals.
- **Smallest change:** The guard records a short list of fixed labels in the existing refusal log. It keeps the command field empty.
- **Left out on purpose:** The refusal still stands if the labels cannot be written. Older entries stay readable. No command, option value, path or message text is copied into the new field.

# Side-Effects Review — Group: describe blocked merge requests without saving the command

**Version / slug:** `group-describe-refused-merge-commands`

**Change class:** correction — corrects: observed: When the command guard stopped a merge, the empty command field gave reviewers no way to distinguish common patterns in the refusals. — surface: the local log for blocked merge requests

## Summary of the change

The guard records a short list of fixed labels in the existing refusal log. It keeps the command field empty.

## Composition

The single member is upgrades/side-effects/describe-refused-merge-commands.md, with its plain record upgrades/side-effects/describe-refused-merge-commands.eli16.md and its release fragment upgrades/next/describe-refused-merge-commands.md.

## Decision-point inventory

- The guard records a short list of fixed labels in the existing refusal log. It keeps the command field empty.
- The refusal still stands if the labels cannot be written. Older entries stay readable. No command, option value, path or message text is copied into the new field.

## 1. Over-block

A label only says that certain words appeared. A quoted example can match. An option between the program and its first subcommand prevents a pair label. The check reads the first 64 KiB and stops adding labels at 160 characters.

## 2. Under-block

The refusal still stands if the labels cannot be written. Older entries stay readable. No command, option value, path or message text is copied into the new field.

## 3. Level-of-abstraction fit

Simplest sound route: The guard records a short list of fixed labels in the existing refusal log. It keeps the command field empty.

## Framework generality

The local log for blocked merge requests.

## 4. Signal and authority

The refusal still stands if the labels cannot be written. Older entries stay readable. No command, option value, path or message text is copied into the new field. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The refusal still stands if the labels cannot be written. Older entries stay readable. No command, option value, path or message text is copied into the new field.

## 6. External surfaces

If you review the log, the labels help you find similar entries. You do not need to change how you work.

## 7. Multi-machine posture

Each machine records its own refusals. No entry is sent to another machine. Only existing local log readers see the new field. There is no new permission or action.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

If you review the log, the labels help you find similar entries. You do not need to change how you work. The cases use invented inputs for both the new installation and the updated hook. They check both the labels and the absence of the supplied values in the log.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The refusal still stands if the labels cannot be written. Older entries stay readable. No command, option value, path or message text is copied into the new field.

## Evidence pointers

tests/unit/dangerous-command-guard-fail-closed.test.ts. The cases use invented inputs for both the new installation and the updated hook. They check both the labels and the absence of the supplied values in the log.

## Seen before

When the command guard stopped a merge, the empty command field gave reviewers no way to distinguish common patterns in the refusals.

## Constitution check

The review on 28 December checked 113 standards and raised four points.

- The limits bound the work and the log entry. A long preamble or many labels can hide a match without warning. An absent label proves nothing. The guard makes its decision independently of the description.
- Public tests use invented data to keep private text out of the tests. A reviewer separately checked three actual stopped inputs with the revised label function. Those examples do not establish coverage of every input.
- Each machine records only what its own hook stopped. An update changes future entries on that machine. No record moves between machines.
- Only people with existing access to the local log can read its labels. Access and sharing are unchanged. The field grants nobody an action.

## Second-pass review

**Reviewer:** No Security Stalls

**Verdict:** PASS on the code

No Security Stalls reviewed both writers and the cases in b0c787ee. The only final adjustment was the counting assertion for the separate refusal paths. The added and removed lines are identical on the release base. The reviewer did not run the suite.

The original receipt retains the full names including the two suites. The comparison uses each exact case title twice, once per writer. There are ten failures for each writer on the old version.
