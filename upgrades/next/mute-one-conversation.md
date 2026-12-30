# A person can mute one conversation of the app

## What Changed

An open conversation of the app has a button "Mute" in the web page. While it is muted, replies there send you no notice. Most questions still come through. A request without a question mark or words like "please" can stay quiet; you find it unread in the conversation.

## What to Tell Your User

Nothing to do. Mute a conversation when you want it quiet. The button in the phone and computer apps comes with a later version of theirs.

## Summary of New Capabilities

`"muted": true` in `POST /mobile/conversations/pins`: replies in that conversation of the app send this person no notice, except one that asks for something. `mutedRefs` on the first page of the list says which ones are muted.

## Evidence

To be looked at after the installation: a trial conversation on a throwaway agent is muted; a plain reply sends no notice, a reply with a question does, and the number on the icon does not grow. Eleven cases fail without the change. A muted conversation sends nothing for a plain reply; the same reply in another conversation, a reply that is not known to ask nothing, and an item that needs an answer all send their notice. A pin and a mute do not undo each other, also when they were made on two machines and arrive in either order, and muting moves no pin. When the look at a reply fails, its notice still comes. The reminder about the missing online backup is never taken for a message that asks nothing. Over real routes a person mutes for themselves, Telegram is refused with the reason, and somebody who may not see the conversation gets the same answer as for one that does not exist. On a running test server with a paired phone, a plain reply reaches the phone before the mute and not after it, a question and a request with "please" reach it, and the number on the icon goes from one to nothing. The list says when the newest unread question was asked: a plain reply after it does not move that time, and nothing is said while the row knows a newer message or a message could not be read. In the web page the button sends the signed choice and turns to "Unmute".
