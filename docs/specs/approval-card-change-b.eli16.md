# An Approve Button in Telegram for Everyday Requests

**Change class:** capability — ladder: not applicable: the switch arrives on, following the owner's agreement of 2 December to one tap for everyday decisions

## What this is

Your agent sometimes needs your yes before it uses a tool. Today it sends a card to a private Telegram chat, and you approve by typing a reply with a code. On 21 December there were 23 such requests on record, and none had been approved. We withdrew 21, one expired and one was replaced.

This change puts an Approve button on the card for everyday requests. It reaches your agent only when the new version is installed. The part of the agent that receives your Telegram taps restarts during that install. If it is still the old one when you tap, you are told that nothing was approved and that typing still works.

## What you see

The card appears in the conversation where the agent is working. It says in one plain sentence what the agent wants to do, for example "Merge pull request #12 on JKHeadley/instar." A pull request is a proposed change to the code. Below the sentence is one Approve button.

Everyone in that Telegram group can read the card, but only your own Telegram account can approve it. If someone else taps, they are told "Only the owner can approve this." and your request stays open.

## What a tap does

It approves that one action, once. The agent can then do exactly what the card described. If anything about the action changes, it must ask again. Every tap is recorded.

You must first have accepted, in writing, that messages from your Telegram account count as your approval. A tap cannot do that for you.

## Which requests get the button

Today there are three: opening, updating or merging a pull request on Instar's own code. An update or a merge must name exactly one pull request.

Nothing changes for other requests, such as deleting something, signing in, giving lasting access or changing a setting. Every message to another agent also stays typed, because the server cannot tell your own agents from others. A pull request description card, which shows the full difference in the text, never has a button. A group of actions asked for together has none either.

The button is also missing when the server does not recognize what a tool does. When a single tool request gets no button, the server logs the tool's name so the gaps can be counted.

## What a tap does not do

- It does not give the agent any lasting permission.
- It does not prove that you pressed it. It shows only that your Telegram account did. An agent on the same computer could fake a tap, just as it could fake a typed reply. A tap therefore counts for no more than a typed reply.
- It does not add the identity check you asked for on sensitive requests. That check is not part of this change, and the typed reply is not a substitute for it.

## If you would rather type

Send "approve" and the code to the agent's private chat. That message does not approve anything. It brings a card to that chat, and the button on the first card stops working once the new card arrives. Reply to the new card with the code it shows, and the request is approved. If the button card cannot be delivered in the first place, the typed card comes to your private chat by itself.

## How to turn it off

Ask your agent to turn off the Telegram Approve button. It takes effect when the agent's server restarts. No new buttons are sent after that. Tapping an old one approves nothing and tells you: "This button is not turned on. Send approve and the code to me in our private chat instead."

## What was decided, and by whom

On 2 December the owner agreed to a proposal that everyday decisions, merges included, need one tap on any surface, Telegram included. That was agreement to those levels. The owner has not approved the text of this specification.
