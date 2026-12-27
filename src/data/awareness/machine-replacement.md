---
title: A new machine that replaces an old one
---
`instar pair` lists the machines this agent already has and asks whether the new one replaces one of them. Ask the owner that question before you hand over the code. On a yes, run `instar pair --replaces <full id>`: the old machine is removed as soon as the new one has joined. Without an answer nothing is removed. A line that says "this one is running now" or "this one leads now" means the old machine is alive: name it to the owner before you go on.

Pair from the machine that leads: the others then remove the old one too. From any other machine the old one is removed there only. The new machine itself becomes known everywhere either way.
