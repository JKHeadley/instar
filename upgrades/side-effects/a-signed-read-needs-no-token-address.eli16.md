# A signed read needs no address approved for the token

An agent can run on several machines. They ask each other questions: which jobs do you have, how full is your disk, which decisions did you make. From the answers comes one view of all machines.

There are two ways to ask. The older way sends an access token along, a kind of password. So there is a rule: the token goes only to addresses that are surely our own. Some addresses are refused on purpose, because nobody can prove who sits behind them.

The newer way sends no token. The question carries a signature that only this machine can make, and the other machine checks it. If somebody else got the question, they would learn no password.

The fault was the order. Several places still asked first whether the address may receive the token, and only then chose the new way, which does not send it. So one of our machines was missing from five views, although it was running and would have answered.

It is like refusing to post a letter because the house has no safe for a key, although the letter contains no key.

The watcher for full disks left out the same machine without saying so. We have no sign that a warning was ever lost, but it could have been.

Now one shared check decides: the address counts only when the token would really be sent. When the new way is not set up, everything stays as it was. The rule for the token itself is not changed. To undo the change, revert it.
