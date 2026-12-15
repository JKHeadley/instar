<!-- bump: patch -->
## What Changed
The hooks that run automatically at session start, after a context compaction, on each Telegram message and after a compact no longer put the server password of the agent on a command line. Before, each call to the server of the agent itself ran `curl` with the password as one of its arguments, so any program on the machine that listed running processes could read it for the moment the call ran. Each call now hands the password to `curl` on its standard input, which a process listing does not show. Shell tracing is switched off inside the calls, a header value that carries a line break is refused, and `curl` is started with `-q` so no personal settings file can add options.

The same change covers the two helper scripts these hooks call: the session clock and the machine-load check. The server query of the session clock now reads the password from its environment when the caller passes `-` in its place, so the Telegram hook no longer hands the password to it as an argument. A caller that still passes the password the old way keeps working.

## Why
A password on a command line can be read by any local program while the command runs. These hooks run on every session start and every message, so the password was exposed many times a day.

## What Stays the Same
Every call keeps its address, its flags, its timeouts, its body and how its output is used. The hooks are rewritten on every update as before. Health checks that carry no password are unchanged.

## What to Tell Your User
Nothing changes in how the agent behaves. A local program can no longer read the server password of the agent from the list of running processes while these hooks run.

## Summary of New Capabilities
None. This is a security fix to existing hooks.

## Evidence
tests/unit/hooks-no-secret-argv.test.ts runs the session-start and compaction-recovery hooks, both the shipped template and the copy the updater writes, against a recording stand-in for `curl` with a dummy password. It checks that the password is in no argument list and not in the environment of `curl`, that it arrives only on standard input with `-q` first, and that it appears in no output, including a `bash -x` trace. It also runs the session clock query with `-` and checks the same, and checks that the installed Telegram hook calls the clock that way. The hooks run under /bin/bash, which is bash 3.2 on macOS, the shell installed hooks use. tests/integration/post-compact-route.test.ts checks that a post-compact POST with no body, which the hook now sends for an empty summary, is refused exactly like an empty JSON body.
