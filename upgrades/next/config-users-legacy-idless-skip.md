<!-- bump: patch -->
## What Changed

The server no longer fails to start when the settings file lists an old-style user entry with no id. Such an entry is skipped with a warning that names it and says how to fix it; nothing is merged from it, so the saved user record is left untouched. Other configured entries keep their existing validation and error handling.

## What to Tell Your User

If I would not start after an update because of an old user entry in my settings, I now start and log a warning naming that entry. Nothing else changes.

## Summary of New Capabilities

None. This is a bug fix.

## Evidence

Reproduced by the feedback executor on PR #3405: a test that builds the user manager from a settings file with an old-style user entry and no id. Before the fix, construction threw (the profile check refused the empty id and the error was rethrown), so the server could not start; after the fix, construction succeeds, a warning names the entry, and the saved user record is unchanged. On main 7ebf6d92 the path is the same: every configured entry goes to upsertUser, whose profile check throws on an empty id, and the catch rethrows anything but a test-identity refusal.
