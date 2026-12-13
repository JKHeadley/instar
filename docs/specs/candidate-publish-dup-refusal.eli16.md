# ELI16 — A retry that finds the build already published no longer turns red

## What this is for

When publishing a test build fails, the job now tries again, up to three times. Before each retry it asks the registry whether the version is already there. But the registry can take about nine minutes to show a new version. So a first try can fail in a way that still uploaded the build, the check says "not there yet", and the retry tries to publish again.

The registry then refuses: "You cannot publish over the previously published versions". Nothing is published twice; that refusal is the registry's own rule. But until now the job treated it as a failure, so a build that had actually worked went red and needed a person.

## What changes

On a retry only, if the registry refuses with that exact message for this exact version, the job treats the version as published by the earlier try. It says so in the log and goes on to the check step. The check step then proves the registry holds this run's exact bytes.

The refusal is not accepted when:

- it comes on the first try, because then the version was there before this run uploaded anything;
- it names a different version;
- it is any other refusal, such as a missing permission.

Those still fail, as before.
