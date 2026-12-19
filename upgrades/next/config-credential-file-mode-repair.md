<!-- bump: patch -->
## What Changed

An agent's `config.json` can hold passwords and keys, and it now stays readable only by the account that owns the agent. When a setting is changed, the rewritten file is created owner-only (0600); before, a rewrite could replace an owner-only file with one other users could read. When the agent loads its settings, a file that other users can read (from an older install, a hand edit or a copy) loses that access; a file the owner made read-only stays read-only. `instar init` and non-interactive setup write the file owner-only, including when they rewrite an existing one. On a file system that refuses the change, the agent keeps working as before. Windows is unchanged.

## What to Tell Your User

Nothing changes in how you use me. My settings file, which can hold keys, is now kept private to your account on this computer.

## Summary of New Capabilities

None. This is a bug fix.

## Evidence

Reproduced by the feedback executor on PR #3503: a test that changes one setting on an owner-only config.json. Before the fix the file came back 0644 (mode 420, expected 384, the octal 0600); after it, the file stays 0600. Its follow-up tests start from a file other users can read (0664): loading it now leaves 0600, and an owner-only file is left alone. In this re-cut's review, Jobs and Projects reproduced the setup rerun case with the exact write options used on main (an existing 0664 file stayed 0664 after the write) and confirmed with the patched code that it becomes 0600, and that a read-only 0444 file becomes 0400.
