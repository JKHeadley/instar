# Your phone shows the dashboard PIN, so a message no longer has to

## What Changed

When a paired phone of the owner can show the dashboard PIN, the agent no longer writes the PIN in a Telegram message. A new PIN is announced with the way to the page in the app. When only the dashboard link comes back and the PIN is unchanged, the message carries the link alone. "fix dashboard" answers with the way to the page. The Dashboard PIN page is now available on every agent with phone pairing turned on, unless it was switched off. Remote Desktop with Face ID keeps its own setting.

Where no paired phone can show the PIN, the owner still gets it in the private chat, as before. That is the case when phone pairing or the PIN page is off, when no phone with approval rights is paired on an address this computer serves, and while the backup connection is running. The agent decides this from its settings and does not test the phone; when it is unsure, it sends the PIN to the private chat. Without that message, an owner away from the computer would have no way in.

## What to Tell Your User

If your phone is paired with your agent, you can see your dashboard PIN in the Instar app: tap Agent at the bottom, scroll to Settings and tap Dashboard PIN. Your agent then no longer needs to send it in a message. If your phone can't show it, your agent still sends it to your private chat.

## Summary of New Capabilities

- The Dashboard PIN page works on every agent with phone pairing turned on.

## Evidence

The checks cover four moments: a connection that returns, the switch back from the backup connection, a new PIN after it, and "fix dashboard". Each runs with a phone that can show the PIN and with six kinds that cannot. A further check pairs a first phone, gives it approval rights and shows the PIN through the running server. No check finds the PIN in the group chat or in the server's log. All use an invented PIN and a stand-in for the private chat. They do not show Face ID on a real phone. Without the change, three test files show the old behaviour or the missing page. Four others stop because the new module, function or field does not exist there yet; those four do not count as old behaviour that was seen.
