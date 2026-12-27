# A secret no longer ends up in a session's history by accident

## What Changed

`secret-get.mjs NAME` without a delivery form no longer prints the value; it is refused with a sentence that names the two private forms. `--run`, `--pipe-fd3` and `--names` work as before. All readers inside Instar use the private pipe: the session start and compaction hooks, the hooks that renew an outdated server token, the Codex and Gemini tool guard, the autonomous stop hook and setup script, the design review script, and the monthly Gemini invoice check. Installed copies of the two autonomous files are repaired by the update, customized ones too: only the one call changes. On for everyone with the installation.

## What to Tell Your User

Nothing changes in what you see or do. A password or key that your agent reads from its safe can no longer slip into the saved text of a conversation through one particular way of calling the reader. If you wrote a script of your own that reads a secret, it may stop getting its value after the update. Ask your agent to move it to one of the two private ways.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In zsh, `secret-get.mjs NAME 2>&1 >/dev/null | head` showed the value, because zsh sends the output to both places. The new test runs it with an invented value in bash and zsh. The two private forms: `node .instar/scripts/secret-get.mjs NAME --run -- COMMAND`, and `VALUE=$(node .instar/scripts/secret-get.mjs NAME --pipe-fd3 3>&1 >/dev/null 2>/dev/null)`.
