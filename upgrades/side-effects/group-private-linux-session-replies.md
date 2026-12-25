# Side-Effects Review — Replies of private sessions on Linux reach the server again

**Version / slug:** `group-private-linux-session-replies`

**Change class:** correction — corrects: observed: on 24 December 2026 a private session on a Linux machine had four replies refused (curl exit 7) between 16:25 and 16:30 and needed 4 min 25 s to answer a person — surface: replies of private sessions on Linux through Telegram, Slack, the app and agent conversations

## Three questions

1. **Harm removed, and how often:** on 24 December 2026, between 16:25 and 16:30, a session on a Linux machine with memory privacy on could not send its reply: four refusals, 4 min 25 s until the person had an answer. A session that gives up would stay silent. In 37 transcripts of that machine since 14 December this is the one session concerned; few conversations live there so far.
2. **Smallest change:** the four reply scripts give curl an option with the effect of the skipped config file (`--noproxy ,`), only in a session that has our private scope and our curl folder. One checksum per script lets installed copies be renewed.
3. **Left out on purpose:** the WhatsApp and iMessage scripts (iMessage exists on Macs only; no private WhatsApp session on Linux is known), the session hooks (they run outside the sandbox), and the wording `AMBIGUOUS` for a refused connection.

## What is known and what is inferred

- Cause: since 14 December 2026 the reply scripts start curl with `-q`, so that no personal curl config can add options. The curl config that leads a private session on Linux to the server is skipped by the same option.
- Measured inside such a session: with the added option the server answers 200, without it curl ends with 7.
- Measured with the bash 3.2 of a Mac: an empty value is dropped there, and curl takes the next option for it; the sign-in header was lost that way in a first draft. A comma names no host, overrules `NO_PROXY` and is never dropped.
- Our launcher is the only place that sets `CURL_HOME`, on Linux, for a session with a memory scope. A person's own `CURL_HOME` together with an own proxy would lead such a session's reply to that proxy; not seen.

## What changes

- `src/templates/scripts/telegram-reply.sh`, `slack-reply.sh`, `app-reply.sh`, `threadline-reply.sh`: the option on the curl call, under both conditions.
- `src/core/PostUpdateMigrator.ts` and the three relay installers: the checksum of the version shipped until today, so an unchanged installed copy is replaced at the update.
- `scripts/blocking-decision-surfaces-baseline.json`: the new checksums of two scripts; they decide nothing new.
- `src/core/memorySessionPolicy.ts`: one comment said that every reply script uses plain curl; corrected.
- `tests/unit/reply-scripts-private-linux-session.test.ts`: eight cases with the real scripts and the real curl. They compare every request that arrives, with its sign-in header.

## 1. Over-block

None. A session outside this case starts curl exactly as before; four of the eight cases check that.

## 2. Under-block

A private session on Linux that uses the WhatsApp or iMessage script still gets the refusal; no such session is known.

## 3. Level-of-abstraction fit

The script is where the config is skipped, so the option belongs beside `-q`. The folder with the curl config stays: other curl calls of a session use it.

## 4. Signal vs authority compliance

None. The server decides about every send as before; the sandbox's proxy already allows this address.

## 4b. Judgment-point check

No judgment and no call of a model.

## 5. Interactions

The option comes after `-q`, which has to be curl's first argument. The credentials stay on standard input; nothing new appears on a command line but the option.

## 6. External surfaces

The request goes to the same server on the same machine, through the proxy that the sandbox itself runs. No outside address is added.

## 6b. Operator-surface quality

The owner sees no new control. The one difference: answers of private sessions on Linux machines arrive at the first try.

## 6c. Delight the user

A person who writes to a private session on a Linux machine gets the answer at once.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: this is it: the option that is skipped is given where it is skipped.

## 7. Multi-machine posture
machine-local BY DESIGN: Each machine renews its own scripts at its update. macOS sessions share the address with the server and never have the curl folder, so nothing changes there.

## Team posture
Private sessions of every person on the team profit alike.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the change that added `-q`, the code that writes the curl config for private sessions, the tests of the reply scripts, and open changes on these files
- **Found:** the curl config with the same option, written for exactly this purpose
- **Differs:** `-q` makes curl skip it, so the script has to say it itself.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24: the code was read on the final head and passed; the reader ran the four commands with the bash of a Mac.
