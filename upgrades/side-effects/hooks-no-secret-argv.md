# Side-Effects Review — session hooks keep the server password off command lines

**Version / slug:** `hooks-no-secret-argv`
**Date:** `2026-12-14`
**Author:** `Echo`
**Second-pass reviewer:** `Small Failures (non-author static read)`

**Change class:** correction — corrects: observed: 2026-12-13 the bearer token was found in curl arguments, readable by any local process listing; the reply script was fixed first and the automatic session hooks passed it the same way — surface: session hook server calls


## Summary of the change

Automatic hooks no longer pass the bearer token of the agent in `curl` arguments. Each call goes through a small shell function, `ir_curl`, the same form as the reply-script change. The function writes header lines with the builtin printf of the shell to `curl -q --header @-` and sends the body on a separate descriptor. It turns tracing off inside, refuses a header containing CR or LF (exit 120, value not printed), and unsets the exported token variables in the environment of curl.

Converted:
- src/templates/hooks/session-start.sh: 8 calls.
- src/templates/hooks/compaction-recovery.sh: 7 calls.
- src/templates/scripts/emit-session-clock.sh: 1 call. Its `query` mode also accepts `-` in place of the token and then reads SESSION_CLOCK_AUTH, which is unset after reading. A literal token still works for an older caller.
- src/templates/scripts/load-assess.sh: 1 call.
- src/core/PostUpdateMigrator.ts: 35 calls in the generated hooks.
  - The generated hooks are session-start, compaction-recovery, the shared memory-picker step, mcp-health-autorefresh, post-compact and telegram-topic-context.
  - A new private method, irCurlShellFunction(scriptName), supplies the function text.
  - The integrated-being-v2 section defines the function itself, because `instar migrate` v2 inject mode copies only that section into an older hook.
  - Post-compact now captures its JSON body into a variable, because standard input now carries the headers. This trims trailing newlines from JSON, and an empty capture sends a POST with no body.
  - The generated telegram-topic-context hook calls the session clock with `-` and SESSION_CLOCK_AUTH.

## Decision-point inventory

*(none)*: a transport change. No gate, block or route is added or changed.

## 1. Over-block

The only new refusal is a header value that contains a line break. A token never contains one. Such a value would already have broken the old `-H` header.

## 2. Under-block

Not a gate.

## 3. Level-of-abstraction fit

The fix is in each script, through one shared function form, because each hook is a standalone shell file that the updater installs.

## 4. Signal vs authority compliance

No authority is added.

## 4b. Judgment-point check

None.

## 5. Interactions

- The hooks are always overwritten on update and are not SHA-gated, so no SHA history entries are needed.
- The session clock keeps its old interface for any caller that passes the token positionally.
- tests/helpers/curlStubPrelude.ts is a byte-identical copy of the helper in the reply-script car. Whichever car lands second sees an identical file.
- Every curl call in both hooks goes through ir_curl, including the calls that carry no token (health checks, the scope-coherence reset, the no-token fallbacks), so no curl process inherits the exported token in its environment. This also changes the health check in the generated Telegram topic-context hook, which defines ir_curl earlier in the same hook.
- The boot self-knowledge block (session-start) and its re-injection block (compaction-recovery) each define ir_curl, as the integrated-being section already does, so either block works when copied into a hook that lacks the function.
- Two e2e tests (preferences and topic-operator injection) run one block cut out of the generated session-start hook on its own. Those blocks call ir_curl, which the whole hook defines near its top, so on its own the block printed nothing; version 4 puts the same definition, taken from the generated hook through tests/helpers/hookExcerpt.ts, in front of the block. A new unit test checks that each generated hook (session-start, compaction-recovery, post-compact, the MCP health refresh and the Telegram topic context) defines ir_curl before its first call, and the existing unit test already runs the whole session-start hook and sees its authorized calls. The session-clock unit test now expects the token in SESSION_CLOCK_AUTH with a dash in its argument slot.
- scripts/blocking-decision-surfaces-baseline.json: the four changed scripts are re-declared with their new sha256; each still makes no blocking decision (only the HTTP calls changed).

## 6. External surfaces

None. The calls go only to the localhost server of the agent itself.

## 7. Multi-machine posture

The hooks run per machine and talk to the server on that same machine. The change is identical on every machine and replicates through the normal update.

## 8. Rollback cost, and how a break would be noticed and undone

A revert restores the old hooks at the next update; nothing is stored.

A break shows as:
- a session start without its injected context blocks;
- an error line naming the script, on a refused header;
- a missing session clock line on Telegram messages.

The undo is to revert the PR and update. Each session reads the hooks fresh at start.

## Seen before


- **Searched:** bearer token and curl arguments in the reply script and the built-in hooks.
- **Found:** 14 Dec 2026: the reply-script change (#4716) kept credentials and message text out of process arguments for the reply script only.
- **Differs:** this applies the same fix to the hooks that run automatically, as the agreed series order requires.

## Conclusion

The hooks that run on their own now keep the token off every command line, including the clock helper the Telegram hook calls.

Still open, in the agreed series:
- slack-reply, app-reply and the other reply scripts, with their teaching examples, in car (4);
- the watchdog in car (3);
- the `curl -H "Authorization: Bearer ..."` teaching examples in the instruction text, which change with their owning scripts in that series.

The template copy src/templates/hooks/telegram-topic-context.sh is read only by tests and is never installed. The installed copy comes from the updater and is converted here.

## Second-pass review (if required)

**Reviewer:** Small Failures session (non-author), static read of patch v2: CONCUR, with two notes settled before commit: a test of the post-compact route with no body (an empty summary now sends a POST with no body, where it sent an empty one), and the hook tests now run the hooks under /bin/bash, which is bash 3.2 on macOS, the shell the installed hooks use. Version 3, 14 Dec 2026: Small Failures (non-author) read hooks-no-secret-argv v3 against the red v2 tree: every curl in the two templates and the generated hooks now goes through ir_curl, and both copied sections define ir_curl before their first call; CONCUR, static.

## Evidence pointers

- `tests/unit/hooks-no-secret-argv.test.ts` (runs every hook under /bin/bash, bash 3.2 on macOS)
- `tests/e2e/session-hooks-full-run-injections.test.ts` (runs the WHOLE generated session-start and compaction-recovery hooks under /bin/bash with the real curl against a stand-in server; their output carries the preference and topic-operator blocks, served only to the bearer header)
- `tests/integration/post-compact-route.test.ts` (a POST with no body is refused exactly like an empty JSON body: 400, nothing stored)
- `tests/unit/session-hook-calls-send-auth.test.ts`, `tests/unit/PostUpdateMigrator-bootSelfKnowledge.test.ts`, `tests/e2e/self-knowledge-session-context-lifecycle.test.ts`, `tests/e2e/compaction-telegram-context.test.ts` (updated for the new call form)

## Class-Closure Declaration (display-only mirror)

Not an agent-authored-artifact defect: a fix in shipped hook templates and their generator.
