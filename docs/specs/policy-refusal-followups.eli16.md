# The update refusal is recorded correctly — in plain words

Some machines run with a strict agent-network policy. On those machines the agent refuses to install a new version of itself that does not support the policy, because running that version would quietly switch the policy off. When that happens, the agent tells its person once, keeps running the version it has, and waits for a release that supports the policy.

Yesterday's change built that. Two reviewers each found a few small loose ends, and this change ties them off.

First, the agent remembered the wrong version number in one corner case. It wrote down the version it planned to install. But if a newer version was published in the seconds between checking and installing, the installer actually refused that newer one. The agent then did not recognise the newer version as already refused, so on the next round it could download and rebuild it again for nothing. Now the installer reports which version it refused, and the agent remembers that one. The message to the person names the right version too.

Second, the agent's status page said why updates were paused only until the next routine check, then went blank. Now it keeps saying why on every round.

Third, the agent was reading the policy file on every update attempt, even ordinary ones on machines with no policy. Now it reads it only when the release it is about to install is the one it already refused.

Finally, a small unused helper is removed, and a line in a safety check is reworded to say exactly what that check counts.

Nothing changes for you: you will not see a repeat of a message you have already had, and ordinary updates work as before. Undoing it is a single revert.
