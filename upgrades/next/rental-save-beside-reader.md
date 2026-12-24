<!-- bump: patch -->
## What Changed

When two changes are tested together with a rented computer, the finished results are now saved even while another program is reading the same results file.

## What to Tell Your User

Looking at a paired test run while it works can no longer make it lose its finished results. You do not need to change any settings.

## Summary of New Capabilities

A reader and the save no longer stop each other. An existing results file switches over by itself the first time nobody else has it open.

## Evidence

On 23 December 2026 a paired run finished all 6,863 test files without a failure and then lost its answer, because a progress query held the results file. The saved results of that run were replayed with a reader inside. They were refused before this change, and are saved, joined and accepted with it.
