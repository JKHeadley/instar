<!-- bump: patch -->
## What Changed
The Telegram reply script no longer puts the agent token, the session's origin credential or the message text on any program's command line. Every local call now goes through one shared function. It feeds the headers to curl on standard input, sends the body on a separate channel, refuses a header value that contains a line break, and removes the exported credentials from curl's environment. Shell tracing is switched off for the whole script, and the message reaches python on standard input. A config whose token, agent name, port or advisory timeout holds a line break is refused before anything is sent, because it could shift a token fragment onto the command line. Existing installs are upgraded on update: the previous shipped copy is recognised by its fingerprint, backed up and replaced, and the inline fallback copy also switches tracing off, drops the exported credentials before any child process and sends its body on standard input.

## Why
A process listing, shell tracing or a crash report could read the token, the session credential and the reply text while a reply was in flight, because all three were command-line arguments.

## What Stays the Same
Replies, delivery ids, the 125-second reply window, the preflight, the held-reply lookup, the failure event and every status message behave as before. The origin credential still rides only the reply call. One change in output: when a lookup cannot answer, the hint no longer prints a ready-made command containing the token variable. It names the address to check instead.

## What to Tell Your User
Nothing changes in how replies look or arrive. Your agent's passwords are no longer visible to other programs on the machine while it sends you a message.

## Summary of New Capabilities
None. This is a security fix to an existing script.

## Evidence
Unit test tests/unit/telegram-reply-no-secret-argv.test.ts runs the real script offline against a recording curl and a pass-through python3, with dummy credential canaries and a multiline message. It covers a delivered reply, the preflight, a held reply with and without a lookup answer, a recoverable failure with its event, a credential containing a line break (definitely not sent, no reply call), a config token containing a line break with no environment override (stopped before any call), a run under bash -x, and the inline fallback copy under bash -x. The test runs with a minimal dummy environment and an isolated HOME, and records only true/false flags for curl's environment. In every case no curl or python3 argument and no curl environment carries a credential or the message, the credentials arrive only as standard-input headers, the origin credential only on the reply call, the body arrives byte-exact on its own channel, and no credential appears in the output. The existing curl-stub tests use a shared prelude (tests/helpers/curlStubPrelude.ts) that turns the new form back into the argument form they check.
