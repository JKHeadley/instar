# Updating from an old version can no longer wipe someone's own Codex hooks

## What was wrong

When an agent on the old stable release (1.3.2215) updates itself, the old updater runs one setup step from the new version and waits up to 30 seconds. If that step reports a failure, or takes too long, the old updater falls back to its own built-in version of the step.

For agents that use Codex, that old built-in step can delete hooks the person added themselves, whenever those hooks sit next to one of Instar's own hooks.

The new version's setup step reported a failure for any error at all, so that fallback was easy to reach. That is why the stable release is on hold (CMT-3964).

## What changes

The step the updater calls now does no setup work. It answers right away with one short line: "deferred". The updater reads that as a success, so it never uses its old fallback.

The setup still happens. When the new version's server starts for the first time after an update, it notices the version changed and runs the full setup itself. That part already existed.

The answer comes from a tiny front file that loads nothing else first. So even if some other part of the program were broken or stuck, the updater would still get its "deferred" line. Every other command goes on to the full program exactly as before.

If someone runs the setup step by hand without updating, startup will not redo it, because the version did not change. They run `instar migrate --now`, and the "deferred" message tells them so.

## What stays the same

- The program's command name and file location, and every other command.
- Server start, which runs the setup after a real update, exactly as before.
- Updates between current versions, which already left the setup to startup.

## What is still not covered

If the computer has no Node.js at all at the moment of the update, the old updater cannot even start the new version. That case is written down and not claimed safe.

## How we know

- Unit tests check exactly which command forms count as the updater's call, and that the message is small and well formed.
- Tests run the real built program as a separate process. For the updater's call, nothing in the project changes, including a person's own hook. With `--now`, the real setup runs.
- A throwaway copy proves the updater's call still answers when the rest of the program is missing, crashes on load, or never finishes.
- The release evidence will also update a real 1.3.2215 agent and confirm its hooks survive. That evidence is separate from this change.
