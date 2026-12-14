<!-- bump: patch -->

## What Changed

A small shared shell helper, scripts/lib/checked.sh, for scripts that must stop when a check fails. A plain shell test reads "file missing" and "could not read the file" the same way; the helper tells them apart and stops on anything that is not a definite answer. Nothing existing calls it yet.

## What to Tell Your User

Nothing changes for you. Agent scripts that install or check things can now use one shared helper that stops instead of guessing when it cannot read a file.

## Summary of New Capabilities

scripts/lib/checked.sh: chk_exists (present / definitely absent; any other error stops), chk_present, chk_absent, chk_regular, chk_hash, chk_hash_is, chk_same_hash and chk_step.

## Evidence

scripts/lib/checked.sh and tests/unit/checked-shell.test.ts (caller-level cases: missing path, dangling link, unreadable folder, a file where a folder is expected, failed hashes, and a call inside $(...), where only that inner part stops (the documented limit)).
