# The server's own Claude calls: the plain version

## What's wrong today
Besides the conversations people see, the agent's server makes many small Claude calls of its own: checking messages before they send, deciding whether a session is really finished, summarising history. Three things are wrong with how it makes them.

1. **The login.** Those calls use whatever Claude login the server started with, usually the machine's default login. Nobody looks after that login. The account pool refreshes its own logins, notices when one signs out and signs it back in; the default login gets none of that. On the M5 it quietly expired, and one check failed 1,101 times out of 1,194 in a week while every pool login worked. On an agent that only has pool logins, these calls can't run at all.
2. **The prompt.** The text of each call is passed on the command line. That makes it visible to other programs on the machine, it gets copied into error messages, and a prompt that happens to start with a dash fails outright (tested).
3. **The environment.** The calls inherit almost all of the server's settings, including some that say where to send requests or which key to use.

## The fix, in three pieces
- **Piece A:** send the prompt through the program's input instead of the command line, and keep it out of error messages. A draft is already with the summaries team to try.
- **Piece B:** pass only a short, named list of settings to these calls. The security session (Identity) decides which names are on the list.
- **Piece C:** these calls get their login from the pool, the same way a new conversation does, with one alarm if a login is signed out, and a status page that shows, for every machine, which login internal calls are using and why.

## The decision (made by the security session, 3 Dec)
- **The pool wins.** These calls use a pool login: a named account if it's usable, otherwise the pool's pick.
- **Start small.** The first change covers only one kind of call (the check that summaries kept the important parts). Other calls come later, one step at a time.
- **No paid API key.** Justin's rule is that pay-per-use keys are never spent on a local machine without his written yes. There is no such yes for this, so these calls use subscription accounts only.
- **Falling back to the server's own login** is off unless someone turns it on for a machine, and even then it can only use an account the pool says is fine to use right now. Otherwise the call fails and raises the alarm.
- **Settings:** the calls no longer inherit any keys, login tokens, server addresses or other-provider switches. Only the chosen account is passed in. Proxy settings the machine already uses still pass through; nothing new is added.

An expired pool login marks that account for repair, so it signs itself back in and the next call uses another one.

## What changes for people
Nothing to do. Internal calls use a little of the pool accounts' allowance; the volume is small next to normal conversations, and the pool already keeps calls off full accounts.

## Dates
About two days of building. The pull request is due Friday 4 December, 18:00 Pacific, if the Chief approves this plan by Friday 09:00.
