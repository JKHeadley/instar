# A message that arrived is no longer reported as lost

Instar talks to an assistant by typing into a terminal window. After it has typed a message and pressed Enter, it looks at the screen to see whether the message really left the input box. If it is still there, Instar presses Enter again, up to four times. If that does not help, it records that the message was not delivered.

Antigravity, Google's assistant, shows a message in the same way before and after sending: a ">" and the text, between two long lines. Below a sent message there is a second ">", which is the empty input box. Another assistant, Pi, has no ">" at all, and for Pi a text between two lines does mean "still waiting". Instar applied that rule to Antigravity too. So in the first seconds after sending it could believe the message was stuck.

That happened with two of five messages one evening. Both had arrived in the same second. But Instar pressed Enter again for nothing, and once it wrote down a loss that never happened. If such reports are often wrong, nobody notices the one that is right.

Now Instar looks for the last ">" that stands right under a long line, because that is the box. If the message stands only above it, the message has been sent. If it stands in the box, it is still waiting, also when the same text was sent before.
