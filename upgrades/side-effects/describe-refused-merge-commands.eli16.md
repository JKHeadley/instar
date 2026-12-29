# Describe blocked merge requests without saving the command

When the command guard stopped a merge, the empty command field gave reviewers no way to distinguish common patterns in the refusals. If you review the log, the labels help you find similar entries. You do not need to change how you work.

The guard records a short list of fixed labels in the existing refusal log. It keeps the command field empty. The refusal still stands if the labels cannot be written. Older entries stay readable. No command, option value, path or message text is copied into the new field.

A label only says that certain words appeared. A quoted example can match. An option between the program and its first subcommand prevents a pair label. The check reads the first 64 KiB and stops adding labels at 160 characters.

To undo the change, revert it.
