# Turning updates off now really turns automatic installs off

An instar agent can check for new versions of itself and install them. Two settings control this. `updates.enabled` says whether updates are on at all. `updates.autoApply` says whether a new version installs by itself without anyone asking. When `autoApply` is missing from the config, it defaults to on.

Before this change, the code that decides whether to install by itself looked only at `autoApply`. So a config that set `updates.enabled: false` and said nothing about `autoApply` still installed new versions automatically, because the missing `autoApply` counted as on. On 28 November a throwaway test agent set up this way updated itself in the middle of a test, restarted and stopped, which ruined the test. The obvious reading of "updates are off" is that nothing installs by itself, and the code did not honour it.

The fix adds one small rule, `effectiveAutoApply`. If `updates.enabled` is `false`, automatic installs are off, whatever `autoApply` says. Otherwise `autoApply` works exactly as before: a written `true` or `false` is used, and a missing value means the shipped default, on. The server uses this rule when it starts. The server's live-config watcher now watches `updates.enabled` too and reacts to a change in `updates.enabled`, not only to a change in `autoApply`, so switching updates off while the agent runs takes effect without a restart. The fallback config reader keeps its old behaviour when neither setting says anything: it leaves the current choice alone instead of switching it.

Nothing changes for an agent that never sets `updates.enabled: false`. That is the normal case for every agent in the field. Only a config that explicitly turns updates off is affected, and for that config the result is now what its owner asked for. Manual updates still work as before, and so does checking for updates.

Undoing the change is a plain revert. No stored data or migration is involved.
