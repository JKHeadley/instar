# Side-Effects Review — The Telegram reply script reads its port when messaging is a list, and never sends to a guessed port

**Version / slug:** `relay-config-list-guard`
**Date:** `2026-12-14`
**Author:** `Echo (Gap Fixes)`

**Change class:** correction — corrects: observed: on 14 Dec 2026 the reply script from pull request 4716, installed on the Studio, lost its port when the agent config's messaging was a list, fell back to port 4040 and failed both posts with connection refused — surface: src/templates/scripts/telegram-reply.sh port and agent-id resolution, and its prior-version list in PostUpdateMigrator

## What changes
- `src/templates/scripts/telegram-reply.sh`:
  - The single config read guards every nested read by type. `messaging` is a list of adapters on most agents. Before, `(c.get('messaging') or {}).get(...)` raised on a list after every field had been computed and before any was printed, so the port, the agent id and the config token were all lost. The old one-field-at-a-time reader printed those fields before it reached that line.
  - A config that cannot be parsed, or is not an object, now exits 4 instead of 0.
  - **Fail closed.** When neither `INSTAR_PORT` nor the config names a port, the script refuses before any request: `NOT SENT: this agent's server port is not known ...`, exit 1. The default port 4040 is gone. On a machine with several agents, or any other listener there, the guessed port would have received the message, the token and the origin credential.
  - **Port validation.** The chosen port, from either source, must be a plain decimal from 1 to 65535 with no leading zero, or the script refuses before any request. The port is interpolated into every credentialed URL, so a value like `4042/x?y=` or `true` could otherwise reshape the request.
  - **Unreadable config with a session port.** When the config cannot be read but `INSTAR_PORT` is set, the script sends to that port and prints `config unreadable; using the session port`. INSTAR_PORT is the port the session's own server gave it at spawn, so this is the agent's home port, not a guess. The script before #4716 also sent in this case. The server still checks the token when the agent id header is absent.
- `src/core/PostUpdateMigrator.ts`: #4716's template SHA joins `TELEGRAM_REPLY_PRIOR_SHIPPED_SHAS`, so an install that already took #4716's bytes is overwritten by this version on update and is not treated as locally modified.
- `tests/unit/telegram-reply-port-resolution.test.ts`:
  - With a list-valued messaging and no INSTAR_PORT, the request reaches the configured port, with that agent id and the token.
  - An outboundAdvisory that is not an object keeps the port.
  - An unreadable config (invalid JSON, or a top-level array) sends nothing, and the curl stub never runs.
  - An unreadable config with INSTAR_PORT sends to that port and prints the warning.
  - Nine invalid ports (0, 70000, an injected path, `true`, 4042.5, `04042`, a host-like env value, 65536, env 0) are refused before any request.
  - Every refusal test proves that no request ran with a marker file the curl stub writes when it runs, not with its stderr (which the preflight call discards).
  - The old "falls back to 4040" case is now "refuses before any request when no port is known" (with no config, and with a config that has no port).

## Decision-point inventory
- Port resolution: env, then config, else refuse; the result must be decimal 1-65535. **Invariant**: no credentialed request goes to a guessed destination.

## 1. Over-block
An agent with no `port` in its config and no INSTAR_PORT used to post to 4040. Those posts reached the right server only when that agent happened to run on 4040. Now they are refused with a plain message. Every agent that init creates writes a port to its config, so this hits only a broken config, and the message names the repair.

## 2. Under-block
A wrong but present port in the config is still used. That is out of scope here, and the X-Instar-AgentId header already makes another agent's server refuse the token.

## 3. Level-of-abstraction fit
The fix is in the one config reader that every relay post goes through.

## 4. Signal vs authority compliance
No new authority. The refusal stops a send whose destination is unknown.

## 5. Interactions
- The SHA-history lint requires every shipped template SHA to be listed. #4716's SHA is added.
- The other reply scripts are a separate car.

## 6. External surfaces
Topic posts from sessions without INSTAR_PORT work again on agents whose messaging config is a list. No route changes.

## 7. Multi-machine posture
Machine-local by design: each machine's relay reads its own agent config. The update path rewrites installed copies on every machine.

## 8. Rollback cost
Revert the commit. Installed copies return to #4716's bytes on the next update, and those break the relay for list configs. So roll back to the pre-#4716 bytes instead.

## Self-action
unbounded-self-action: none; none added: the script runs once per post and adds no retry.

## Evidence
- Live on the Studio, 14 Dec 2026, 17:07-17:10 PT: #4716's bytes installed, and two real posts failed with curl 7 after 'falling back to 4040'. Both installed copies were restored to the pre-#4716 bytes at 17:10:06.
- Live, 14 Dec 2026 17:15 PT, on the exact script bytes that merge (with the port check): run from its worktree path, in a real session with no INSTAR_PORT and Echo's real config (messaging a list), it delivered one post to its own topic (a message id came back). The process-list sampler saw 0 lines with a Bearer value across 174 samples, 57 of them while curl ran.
- Live, 14 Dec 2026 17:13 PT, on the first candidate (before the port check): the candidate script, run from its worktree path (not installed), in a real session with no INSTAR_PORT and Echo's real config (messaging a list), delivered one post to its own topic (a message id came back). A process-list sampler saw 0 lines with a Bearer value across 177 samples, 69 of them while curl ran.
- Live, 14 Dec 2026 17:14 PT: the same script with the agent home pointed at a config that cannot be parsed, and no INSTAR_PORT, refused with NOT SENT and exit 1, and a marker-writing curl wrapper shows curl never ran.
- Author's script runs against a local stand-in server, for these configs (and nine invalid ports, all refused with curl never run):
  - a list messaging with a port: sent to that port with the agent id;
  - invalid JSON: NOT SENT;
  - no port: NOT SENT;
  - no config: NOT SENT;
  - invalid JSON with INSTAR_PORT: sent, with the session-port warning.

## Seen before

Searched: the telegram-reply template history on main and its port-resolution tests (git log on src/templates/scripts/telegram-reply.sh, 14 Dec 2026)
Found: 14 Dec 2026, pull request 4716 merged the four config reads into one call, and its fixture configs all had messaging as an object, so its tests passed while a real agent's config failed
Differs: every nested read is type-guarded, the tests use the real list shape, and a missing port refuses instead of guessing 4040

## Second-pass review

**Reviewer:** Identity (non-author), CONCUR on the full change and on the port-check delta: both port sources pass decimal 1-65535 validation before the preflight, a failed config read warns with a valid session port, the refusal tests check the curl marker, and the earlier hold on unreadable configs was withdrawn under the Chief's ruling. Bugs, the author of pull request 4716, also concurred.
