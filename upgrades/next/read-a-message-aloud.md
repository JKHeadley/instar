# A message in the web chat can be read aloud

## What Changed

The menu of a message in the web chat has a new choice, "Read aloud". It reads the words of the message with a voice of the browser. The words of a link are read, its address is not, and blocks of code are left out. A message with nothing left to read does not get the choice. A message that had no menu before gets one when it can be read.

While a message is read, its last line shows "Stop reading". A tap ends it. It also ends when another message is chosen, when the message disappears, when another conversation is opened, when the page is left, and when the person signs out.

Only a voice counts that the browser calls its own. A voice that works over the net is never used, so the text of a message does not leave the computer for this. If the browser has no such voice, the choice is not there; if one appears or disappears later, the page follows.

## What to Tell Your User

In the web chat you can now have a message read to you. Open the menu of the message and choose "Read aloud". "Stop reading" ends it. The voice is one of your own computer, and the text is not sent anywhere for it. If your browser has no voice of its own, you do not see the choice.

## Summary of New Capabilities

The menu of a message in the web chat offers "Read aloud" when the browser has a voice of its own, and "Stop reading" while a message is read.

## Evidence

To be looked at after the installation, on 4 January 2027 at 12:00 Pacific by the session that seals this change: in a conversation of a throwaway agent the choice is in the menu, a message is read by a voice of the computer, and it stops at a tap and on leaving the conversation. One test at two widths, 390 and 1280 pixels, builds the page with an invented conversation and an invented voice, and fails without the change on an assertion each time. It checks that there is no choice while only voices from the net exist, that the choice appears with a voice of the computer, that exactly the words of the message are read without address and code, and that "Stop reading" is large enough and fits on the page. Then it checks that a tap ends the reading, that a late end of an older reading does not take the button away from a new one, that an error, a lost voice, another conversation and the end of the page stop it, and that no voice from the net was ever used.
