# The settings API can no longer choose the Antigravity program through its second setting name

<!-- bump: patch -->

## What Changed

`PATCH /config` refuses the `sessions.*` keys that choose which program a session runs (`OPERATOR_ONLY_SESSION_KEYS`), including `frameworkBinaryPaths`. The config loader also reads `sessions.antigravityCliPath` and merges it into `frameworkBinaryPaths['antigravity-cli']` when that entry is empty, and that spelling was not on the list. It is now, so the API refuses it (alone or beside other keys) and it is set only in `.instar/config.json`. The bearer single-path write shares the same list. A new class test reads the config loader's source and requires every `sessions` key it reads to be fenced or exempt with a stated reason, so a future alias or program-path key fails the test until it is classified. No code path writes this key through the API today, and a value already in a config file keeps working.

## What to Tell Your User

- **Safer settings**: "One more setting that decides which program I run for Antigravity can now only be changed in the settings file on your computer, not by my own tools."

## Summary of New Capabilities

| Capability | How to Use |
|-----------|-----------|
| The Antigravity program setting is file-only under both of its names | Automatic |

## Evidence

- `tests/unit/session-executable-lever-fence.test.ts` (new): every `sessions` key read by `src/core/Config.ts` is fenced or exempt with a reason; the alias is refused by the bearer write at every spelling. A read-only replica of the scan reports `antigravityCliPath` as unclassified on the previous commit and nothing unclassified with this change.
- `tests/integration/config-patch-session-lever-fence.test.ts` (new): through the real routes, the alias is refused at both spellings with nothing written or applied; the canonical key is refused; an ordinary setting applies.
