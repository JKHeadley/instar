# Side-Effects Review — reply script keeps credentials and text out of argv

**Version / slug:** `reply-script-no-secret-argv`
**Date:** `2026-12-14`
**Author:** `Echo`
**Second-pass reviewer:** `Identity and security levels (fix shape set before the build; byte read of this tree before the screen)`

**Change class:** correction — corrects: observed: on 14 Dec 2026 the telegram reply script put the bearer token, the origin credential and the message JSON into curl arguments, where any same-user process listing can read them — surface: the telegram reply relay script and its inline fallback

## Summary of the change

`src/templates/scripts/telegram-reply.sh` built curl argument arrays with `-H "Authorization: Bearer <token>"`, `-H "X-Instar-Origin-Session: <credential>"` and `-d "<message JSON>"` at four call sites: the preflight, the reply, the held-reply outcome lookup and the delivery-failed event. It also passed the message to `python3 -c` as an argument. Any process listing on the host, shell tracing, or a crash or audit log that captures argv could read the token, the credential and the text. Its held-reply hint also printed a copy-paste curl command with the token variable on the command line.

The change:
- One shared function, `ir_curl`, runs in a subshell with tracing off and:
  - writes each header line with builtin `printf` into `curl -q --header @-`;
  - sends the body on a separate descriptor (`--data-binary @<(printf ...)`), so headers and body are separate streams and the header reader cannot consume message text;
  - refuses a header value containing CR or LF with status 120, never printing the value;
  - unsets `INSTAR_AUTH_TOKEN`, `INSTAR_ORIGIN_TOKEN` and `AUTH_TOKEN` in curl's environment.
- All four call sites use it. The origin header is added only to the reply call.
- The reply branch reports status 120 as a definite NOT SENT, never as ambiguous.
- The JSON body builder reads the message on python's stdin.
- `{ set +x; } 2>/dev/null` at the top of the script, because the header lines are built outside the function and `bash -x` would print them.
- The held-reply hint names the URL and says the token goes in a header from stdin or a file.
- The config reader refuses a config whose authToken, projectName, port or advisory timeout holds CR or LF. It prints the values one per line, so a line break would shift a token fragment into a later field, the port, and from there into curl's argv. Python exits 3 and prints nothing, and the script stops with NOT SENT before any call.
- The inline fallback in `PostUpdateMigrator.getTelegramReplyScript()` switches tracing off, unsets `INSTAR_AUTH_TOKEN`, `INSTAR_ORIGIN_TOKEN` and `AUTH_TOKEN` before any child process, and sends its body on stdin (`--data-binary @-`) with `-q`.
- The previous template SHA (`20bc8bfb…`) is added to `TELEGRAM_REPLY_PRIOR_SHIPPED_SHAS`, so installed copies are backed up and replaced on update.

No temporary file holds a credential. The body descriptor is a pipe.

## Decision-point inventory

- The CR/LF refusal in the config reader: **invariant**, for the same reason. It fails closed with an explicit stop.
- The CR/LF refusal in `ir_curl`: **invariant**. A line break in a header value would split one header into two, so there is nothing to weigh. It fails closed, as definitely not sent.
- No other decision is added or changed. Every status branch, delivery id, timeout and retry rule is the same code.

## 1. Over-block

The only new refusal is a header value with a line break. A real token, credential, agent id or delivery id never contains one. The delivery id is minted by the script and the agent id is read from config. A legitimate send cannot hit it.

## 2. Under-block

- The message passed as the script's own argument (`telegram-reply.sh N "text"`) is still in the caller's argv. That is the caller's choice; the documented form uses stdin.
- Other scripts with the same pattern are out of scope here. A separate inventory goes to the Chief of Staff.
- Environment reads by same-user processes are unchanged for the script itself. Curl no longer inherits the exported credentials.

## 3. Level-of-abstraction fit

One function in the one script that makes these calls. Nothing moves into the server.

## 4. Signal vs authority compliance

No authority added. The refusal guards the request format only.

## 4b. Judgment-point check

None (see the inventory).

## 5. Interactions

- Requires curl 7.55 or later for `--header @-` (2017). macOS and current Linux ship newer.
- Requires bash process substitution. The script is `#!/bin/bash`, and the tests run it with bash.
- The existing curl-stub tests read headers and the body from argv. A shared test prelude, `tests/helpers/curlStubPrelude.ts`, expands the new form back into argv so those assertions keep their meaning. The new test uses a stub without the prelude, so it checks the real argv.
- Body bytes: `--data-binary` sends the body exactly, as `-d "<string>"` did. Neither strips newlines from a string argument.

## 6. External surfaces

None. Same endpoints, same headers, same body bytes.

## 7. Multi-machine posture

Machine-local by design.
machine-local-justification: physical-credential-locality — the script runs on the machine that holds the session and its credentials, and the fix concerns that machine's process table.

## 8. Rollback cost, and how a broken script would be noticed and undone

Before it is installed anywhere, three steps, as the Chief set:
- Identity's byte read.
- Turns' screen, including the canary test.
- One live proof on a throwaway: a reply sent through the new script to the demo group, delivered with its message id. During the send, only the intended curl child is observed in memory and only true/false flags are emitted; a missed observation counts as unverified, and no raw process listing is kept.

Only then does the migration reach the Studio.

How a break would be noticed:
- Every reply prints a terminal outcome line ("Sent N chars" or a named failure).
- A broken call shows as a session's reply failing with a curl or HTTP error, or as AMBIGUOUS. Silence is not possible, because the script exits non-zero or prints AMBIGUOUS on every non-200.
- The first install on each machine is followed by one reply and a read of its outcome line.

How it would be undone without a release:
- The migration writes the replaced copy to `.instar/backups/telegram-reply.sh.<ms>` before overwriting, one backup per installed path. To restore:
  - verify each backup's SHA-256 against the original digest (the prior shipped SHA, `20bc8bfb…`, or the copy that path held);
  - copy it back over its own path (`.instar/scripts/telegram-reply.sh` or `.claude/scripts/telegram-reply.sh`);
  - restore the executable mode (`chmod 755`), because the backup is written 0644.
  This takes effect at once, with no restart. Reverting reopens the argv exposure, so it is a stopgap until a fixed copy ships.

As a release: revert the commit. The migrator would then treat the new installed copy as unknown and write a `.new` candidate rather than overwrite. Restoring the old copy means reinstalling it from the backup the migration wrote under `.instar/backups/`.

## Seen before

- **Searched:** the reply script history, the migrator's reply-script fallback, and the agent lessons on secrets in shell.
- **Found:** 7 Dec 2026, a captured secret-resolver stream leaked a token in a shell session; 27 Nov 2026, a vault unlock echoed a password given on a command line. Both are recorded agent lessons, not product code.
- **Differs:** those were agent shell habits; this is the first fix to the reply script's own argv, in the shipped template.

## Conclusion

The token, the origin credential and the message no longer appear in any process argument list, curl's environment or a shell trace. Delivery behaviour is unchanged, and installed copies upgrade on update.

## Second-pass review (if required)

**Reviewer:** Identity and Security Levels (non-author), byte read of diff v2 on 14 Dec 2026: CONCUR for screening.
It set the fix shape before the build: one shared function, tracing off, CR and LF refused, builtin printf into `curl -q --header @-`, no temporary secret file, origin confined to the reply call, exported secrets unset, delivery ids and status branches preserved, the body out of argv, the hint rewritten, and headers and body on separate streams with a multiline test body.

Its first read held the diff for three findings, all applied in v2:
- the test spread process.env and dumped curl's environment to disk; it now uses a minimal dummy environment and an isolated HOME, and records presence flags only;
- the fallback copy passed exported credentials to children and traced the body; it now turns tracing off and unsets them, and is exercised with canaries;
- the config reader could shift a line-broken token fragment into the port field and so into argv; such a config is now refused before any call, and covered.

Identity exercised the extracted config block offline with dummy input (clean returns 0; LF and CR each return 3 with zero output bytes). Conditions before installation: this screen, and one throwaway delivery proof with scoped observation. Its undo correction is in section 8.

## Evidence pointers

- `tests/unit/telegram-reply-no-secret-argv.test.ts`: delivered, preflight, held with and without a lookup answer, recoverable failure and event, a line-break credential, and bash -x. Each checks argv, env, stdin headers, the body descriptor and the output.
- The existing script tests under `tests/unit/telegram-reply-*.test.ts` and `tests/e2e/*` run through the prelude.
- `tests/unit/lint-template-sha-history.test.ts` covers the SHA history entry.

## Class-Closure Declaration (display-only mirror)

Not an agent-authored-artifact defect: a credential-exposure fix in a shipped template.
