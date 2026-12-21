# Fixed Import Paths the Verifier's Retry Check Can Follow

**Change class:** capability — ladder: not applicable: no config flag, the console models and the member-loss preflight types load by fixed import paths the verifier's import scan can follow, and a console folder other than the packaged one is refused with a plain reason

## What this is

When one test fails in a full run, the verifier can run that test file again on its own, but only if it can trace every file the test loads. It refuses to trace a file whose name is worked out while the program runs, because that name could point anywhere. Two places in the server loaded files that way: the Needs-you list's console models, and one type check in the member-loss action. Any test that builds the server reaches both, so a single unsteady test in those files failed the whole run, with no second try. Since 16 December this happened in six failed full runs.

## What changes

Both places now name their files directly, as fixed paths. The program loads exactly the same files as before, and the verifier can now trace them. Measured with the verifier's own tracing code, ten of the eleven tests that had lost their second try can now be traced to the end. The eleventh loads a tool from its installed location on purpose and stays as it is.

The Needs-you list still accepts a console folder from its caller, but it must be the packaged one. Any other folder is refused with a plain reason instead of loaded from.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the Studio run logs for this refusal, and the history of both lines
- **Found:** seven failed full runs between 16 and 20 December, all refused at the same line
- **Differs:** fixes the two modules, leaving the verifier's rule as it is

## What to decide

No action is needed from the owner.
