# Plain-English overview: choosing how many unit test processes Local Verify starts

Local Verify checks code changes before they are treated as ready. It runs unit tests alongside its integration and end-to-end checks. Until now, all unit test files ran through one Vitest process. This change adds a machine setting that can divide the unit test files across up to four processes, so a machine with room for more parallel work can try to finish that lane sooner.

The setting is `monitoring.localVerify.laneShards.unitParts`. It accepts a whole number from 1 to 4. If it is missing, invalid, or set to 1, Local Verify uses one parallel unit process. When likely-failing-first is active, its existing serial first-part prelude remains separate and unchanged. No machine starts extra parallel unit processes just because it updates to this version. An operator has to opt in by choosing a larger value.

When the setting is larger than one, Local Verify makes a complete list of unit test files from its trusted inventory, groups paths that Vitest might confuse with one another, and assigns those groups to non-empty parts. Earlier timing measurements help balance the parts. Those measurements can change which process gets a file, but they cannot add, remove, or skip a test. The lane still has one shared time limit. Every process uses the existing unit test configuration, reporter, environment and cleanup, with its own temporary directories.

A part that reports an error remains part of the ordinary lane result. Local Verify joins the reports and checks that all expected files appeared. If a file appears twice, the joined report is rejected. If a file is missing, the inventory check fails. A non-zero exit or a test failure in any part follows the current failure and isolation-retry rules; a retry can clear only the cases the existing rules allow. The partition setting does not decide that a run passes.

If the likely-failing-first option is already active, its first pass stays serial and keeps its current order. After that pass, the configured number of processes runs the rest of the files. The selected first-pass files are excluded from the rest, so the two stages together still cover every unit file once.

The choice is per machine. Each verifier uses its own setting and timing history; a remote helper uses the setting on the machine that runs it. To return to the current behavior, remove `unitParts` or set it to `1`. No saved test data or migration is needed. The focused checks must run on an allowed screen before anyone treats the change as verified.
