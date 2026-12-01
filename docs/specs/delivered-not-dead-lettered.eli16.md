# A delivered message is not a dead letter

When one session messages another, the message is stored on both machines: the sender keeps a copy, and the receiver keeps the copy it types into the target session. Each copy has a lifetime (8 hours by default). When the lifetime ran out, a cleanup step moved every copy that had not been marked "read" into the dead-letter folder, the place for messages that never reached anyone.

But almost no session marks a message "read". So messages that had arrived perfectly, typed into the session within a second, ended up in dead-letter after 8 hours. The sender's copy went there too, because the sender only learns "the other machine received it", never "it was typed into the session". On 30 November this made two sessions believe messages had been lost: one machine held about 1,658 such copies, and 134 of one session's "dead" messages had all been delivered.

This change keeps the dead-letter folder honest. At the end of its lifetime, a delivered message, and a sender's copy that the other machine acknowledged with a signed receipt, move to a separate archive folder instead, keeping their state. They are removed after 30 days, like dead letters. A message that really never arrived still goes to dead-letter as before, with the same alerts. And a late resend of an archived message is still recognised as a duplicate, so nothing is delivered twice.

A later check misread one line as reading a person's message. It reads a fixed status line the system writes itself, so the line now names what it reads; nothing else changed.
