# Describe blocked merge requests without saving the command: side effects

**Change class:** correction — corrects: observed: When the command guard stopped a merge, the empty command field gave reviewers no way to distinguish common patterns in the refusals. — surface: the local log for blocked merge requests

Tier 1. Runtime file: src/core/dangerousCommandAnchor.ts, src/core/prMergeGuard.ts and src/templates/hooks/dangerous-command-guard.sh. Test file: tests/unit/dangerous-command-guard-fail-closed.test.ts.

- **Harm removed.** When the command guard stopped a merge, the empty command field gave reviewers no way to distinguish common patterns in the refusals.
- **Smallest change.** The guard records a short list of fixed labels in the existing refusal log. It keeps the command field empty.
- **Left out on purpose.** The refusal still stands if the labels cannot be written. Older entries stay readable. No command, option value, path or message text is copied into the new field.
- **Over-block and under-block.** A label only says that certain words appeared. A quoted example can match. An option between the program and its first subcommand prevents a pair label. The check reads the first 64 KiB and stops adding labels at 160 characters.
- **Failure.** A label only says that certain words appeared. A quoted example can match. An option between the program and its first subcommand prevents a pair label. The check reads the first 64 KiB and stops adding labels at 160 characters.
- **Does the server wait?** The refusal still stands if the labels cannot be written. Older entries stay readable. No command, option value, path or message text is copied into the new field.
- **Layer and authority.** The refusal still stands if the labels cannot be written. Older entries stay readable. No command, option value, path or message text is copied into the new field. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine records its own refusals. No entry is sent to another machine. Only existing local log readers see the new field. There is no new permission or action.
- **External surfaces.** If you review the log, the labels help you find similar entries. You do not need to change how you work.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: The local log for blocked merge requests uses this change after the next update.

## Seen before

When the command guard stopped a merge, the empty command field gave reviewers no way to distinguish common patterns in the refusals.

## Constitution check

The review on 28 December checked 113 standards and raised four points.

- The limits bound the work and the log entry. A long preamble or many labels can hide a match without warning. An absent label proves nothing. The guard makes its decision independently of the description.
- Public tests use invented data to keep private text out of the tests. A reviewer separately checked three actual stopped inputs with the revised label function. Those examples do not establish coverage of every input.
- Each machine records only what its own hook stopped. An update changes future entries on that machine. No record moves between machines.
- Only people with existing access to the local log can read its labels. Access and sharing are unchanged. The field grants nobody an action.

## Framework generality

The local log for blocked merge requests.
