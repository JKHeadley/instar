# Keeping the settings file private (plain-English overview)

**Change class:** correction — corrects: observed: feedback item feedback-869d149f-9d8a-44f0-b87c-d9d1a97935f8 (config.json, which carries credentials, could be readable by other users of the machine: it was created 0664 under umask 0002, and a LiveConfig rewrite replaced an owner-only file with a 0644 one), first fixed in PR #3503 and re-cut on main 7ebf6d92 — surface: the mode of an agent's config.json

Each agent has a settings file, config.json, and it can hold passwords and keys. Only the account that owns the agent should be able to read it. Three things could leave it open to other people with accounts on the same computer. Changing a setting rewrote the file, and the new copy could come out readable by everyone. A file that was already open, from an older install or a hand edit, stayed open. And the installer could create the file open in the first place.

Now all three are closed. A changed setting writes a private copy. Every time the agent loads its settings it checks the file, and if other users could read it, the agent takes that access away, while keeping a file the owner made read-only read-only. The installer and setup also write the file private, both the first time and when they run again over an existing file. If the computer refuses the change (a read-only disk, for example), the agent simply keeps working as before. Windows is unchanged.

One part of the original fix is left out: moving the Claude sign-in key out of this file into the agent's secret store. Another piece of code still reads that key straight from the file, so moving it now would make that code think no key was set. That piece needs fixing first, and is tracked on its own.

## Seen before

- **Searched:** the settings file's permission handling in merged changes and open pull requests (18 Dec 2026).
- **Found:** PR #3503 (26 Nov 2026), the same fix written by the feedback executor, never landed; main already keeps the dashboard PIN write private, and setup closes the file only when a Telegram token is given.
- **Differs:** on main an ordinary setting change, a load, and the installer's writes can still leave the file open.

How we checked it: the tests start from a settings file other users can read, the case the first fix missed. They confirm that loading it closes it, that changing a setting keeps it closed, and that a file already private is left alone.
