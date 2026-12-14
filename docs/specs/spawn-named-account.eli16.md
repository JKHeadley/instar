# Starting a helper on a chosen account (plain-language overview)

When an agent starts a helper session, the server picks which subscription account it runs on. Usually that is fine. But the agent sometimes knows better: it may need to keep helpers off an account that has used most of its weekly allowance. Until now it had no way to say so. It could only start the helper, see where it landed, and stop it if the account was wrong. That happened twice on 13 December 2026, and both helpers were stopped before they did any work.

Now the agent can name the account when it starts the helper. The server checks that the account exists, is signed in as itself, and fits the kind of helper (Claude or Codex). If anything is wrong, it says why and starts nothing. It never quietly picks a different account instead. A helper started this way runs on the same machine as the request.

Nothing changes for any request that does not name an account.
