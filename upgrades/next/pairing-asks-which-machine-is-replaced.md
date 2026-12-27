# Pairing asks whether the new machine replaces an old one

## What Changed

`instar pair` names the other machines, says which are running, and asks whether the new one replaces one of them. With `--replaces` and the full id the old one is removed once the new one has joined, and the others follow the leader. A machine paired with a member becomes known to the leader and through it to all.

## What to Tell Your User

When you add a machine to your agent, say whether it takes the place of an old one. Your agent asks you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two made-up servers with real keys over real HTTP: a replacement decided on the leader removes the old machine on the other one with the next message, and a newcomer paired with the other one is known to the leader after its next question. Thirteen checks fail without the change. What the owner is told when the code is made is what happens: a machine that did not lead then never passes the replacement on, even if it leads when the code is used. Nothing is removed with a wrong code, without an answer, by a name instead of an id, or when the joining machine is itself the one that was named. Another machine keeps the old one when the key differs, when no key is known, when it was paired there again since, or when the sender passes on what somebody else decided.
