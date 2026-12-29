# Describe blocked merge requests without saving the command

## What Changed

The guard records a short list of fixed labels in the existing refusal log. It keeps the command field empty.

## What to Tell Your User

If you review the log, the labels help you find similar entries. You do not need to change how you work.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The cases use invented inputs for both the new installation and the updated hook. They check both the labels and the absence of the supplied values in the log. After installation check a refusal record for fixed labels and an empty command field. A missing field may mean an older entry or a failed description. Verify intent with the author before classifying the entry.
