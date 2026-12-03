# The server's own Claude calls: the plain version

## What's wrong today
Besides the conversations people see, the agent's server makes many small Claude calls of its own: checking messages before they send, deciding whether a session is really finished, summarising history. Three things are wrong with how it makes them.

1. **The login.** Those calls use whatever Claude login the server started with, usually the machine's default login. Nobody looks after that login. The account pool refreshes its own logins, notices when one signs out and signs it back in; the default login gets none of that. On the M5 it quietly expired, and one check failed 1,101 times out of 1,194 in a week while every pool login worked. On an agent that only has pool logins, these calls can't run at all.
2. **The prompt.** The text of each call is passed on the command line. That makes it visible to other programs on the machine, it gets copied into error messages, and a prompt that happens to start with a dash fails outright (tested).
3. **The environment.** The calls inherit almost all of the server's settings, including some that say where to send requests or which key to use.

## The fix, in three pieces
- **Piece A:** send the prompt through the program's input instead of the command line, and keep it out of error messages. A draft is already with the summaries team to try.
- **Piece B:** pass only a short, named list of settings to these calls. The security session (Identity) decides which names are on the list.
- **Piece C:** these calls get their login from the pool (starting with one kind of call), a dead pool login is repaired by the pool before anyone is told, and a status page that shows, for every machine, which login internal calls are using and why.

## The decision (made by the security session, 3 Dec)
- **Start with one kind of call.** The first change covers only the check that summaries kept the important parts (FoldAudit). It takes its login from the pool: a named account if one is set and fit to use, otherwise the pool account with the most room.
- **If no account is fit to use, the call doesn't run.** The fold is set aside, as it already is when that check fails, and the reason is recorded. It never quietly falls back to the machine's own login.
- **No paid API key, ever, on this path.** Justin's rule is that pay-per-use keys are never spent on a local machine without his written yes. There is no such yes, and the change closes the two places a key could still slip through.
- **The check runs with no tools.** It reads conversation text, so it gets no tools, no plug-ins, no hooks, none of the account's own settings and an empty folder. Before it ships, a test proves an account's settings can't sneak any of those back in.
- **Settings:** the calls no longer inherit keys, login tokens, server addresses or other-provider switches. Proxy settings the machine already uses still pass through.
- **A dead pool login fixes itself first.** That account is skipped for a short while and the next call uses another one. The pool re-checks it, and if it really is signed out, the pool's own repair signs it back in. A person hears about it only if that repair can't finish, if the same account keeps failing while the pool thinks it's fine, or if no account at all has been usable for a full check cycle. An account that has simply used up its allowance is set aside until it resets: it isn't repaired and nobody is alerted.

**What this does not fix yet:** the message-checking gate (PromptGate), which caused most of the failures on the M5, and every other background call still use the machine's own login. So do the two follow-up questions a fold asks after the check, unless the security session says by Friday morning that they count as part of the same check. Until then, a fold on an agent with only pool accounts can pass the check and still stop at the next step. The hand-made workaround stays in place for them. That second step has its own plan, due Wednesday 9 December. Until then, a dead machine login is at least announced instead of silent. One more limit until then: if the machine's own login hits its rate limit, the server pauses all these calls for a while, and that pause also sets the fold check aside.

**Rolled out in steps.** It turns on first for development agents. Other agents keep today's login until the status page shows it working on two development machines for two days; a one-line change then turns it on for everyone. If the safety test before shipping can't prove the locked-down launch holds, it ships switched off everywhere instead.

## What changes for people
Nothing to do. Internal calls use a little of the pool accounts' allowance; the volume is small next to normal conversations, and the pool already keeps calls off full accounts.

## Dates
About two days of building for the pool login, and half a day more for the settings change. The pool login's pull request is due Friday 4 December, 18:00 Pacific, if the Chief approves this plan by Friday 09:00. The settings change follows on Monday 7 December at noon. The plan for the remaining calls is due Wednesday 9 December.
