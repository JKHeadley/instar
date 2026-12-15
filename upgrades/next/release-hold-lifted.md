## What Changed

Stable releases resume. They were paused on 2 December because an older updater could rewrite custom Codex hooks when a new version's setup step failed. New versions now answer that updater's setup call at once and do their setup when they start. In the tested cases the 1.3.2215 updater deferred migration without invoking fallback, and custom hooks stayed intact.

## What to Tell Your User

- **Updates are back, with one caution for agents that use Codex.** Before updating, save a private copy of .codex/hooks.json and check that Node runs. If the legacy updater cannot launch the migration, it can remove custom commands in shared Instar hook groups and keeps no backup. Restore missing commands from the saved copy or a previously tracked Git revision, or re-add them manually. Verify after restart. Windows and owner-set version fences were untested.

## Evidence

A real 1.3.2215 updater was run against the signed build of main cdc9d4bd in a throwaway agent home, with a custom command placed inside an Instar hook group:
- A broken config, a copy with a delay added only to the full migrator, and an unreadable hooks file each got the deferred setup answer in about 20 ms, with no fallback and the hooks file byte-for-byte unchanged.
- The full migration controls confirmed the configuration error and the delay. A separate read confirmed access was denied for the unreadable file. The unreadable case had no server-start trial.
- When Node could not be started for the setup step (simulated), the old fallback ran and dropped the custom command. That is the residual disclosed above.
