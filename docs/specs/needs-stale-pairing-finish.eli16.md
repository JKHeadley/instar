# Expired pairing invites stop asking the owner to "Finish": the plain-English version

## What this is

When I invite another agent to pair, the other agent accepts the invite. Then my person, the owner, gets one last step: "Finish" if the agent that accepted is the one they meant, or "Not them" if it isn't. That step appears on the dashboard's Agents page, and it also feeds the owner's Needs-you list, the short list of things only the owner can do.

The other agent only waits so long for that Finish. It accepts a Finish until one day after the invite expires (the pairing library's finish grace). After that, tapping Finish cannot complete the pairing, because the other side has stopped listening for it.

Until now, the dashboard kept showing the Finish card forever, even long after it could no longer work. On the live Studio, an invite that expired on 2 December was still on the owner's Needs-you list on 4 December, asking for a tap that could do nothing.

## What changes

A Finish card is shown only while a Finish can still reach the other agent: while the invite has not passed its expiry plus one day. Both places that build that card change in the same way: the dashboard's pairing panel and the console's Agents page, which also feeds the Needs-you list.

## What does not change

Nothing about the invite itself changes. It is not rejected, revoked, deleted, marked as paired or marked as refused. Its record and history stay exactly as they were, and the agent working on pairing repair still owns the expired record. This is only a decision about what to show the owner. If an invite's expiry cannot be read, the card still shows, so a real ask is never hidden by a bad date.

## What you need to decide

Nothing. This removes a card that could not work. It adds no new permission and no new way to pair.
