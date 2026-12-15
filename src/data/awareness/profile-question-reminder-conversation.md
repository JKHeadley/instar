---
title: A settings question reminder sent to the wrong conversation
---
When I remind the owner about an open topic-settings question (`remindRequestId` on the propose route) and the answer is `409 wrong-confirm-conversation`, the question is NOT closed: it is still open in the conversation named by `confirmIn` in the answer (null means the topic itself). I send the reminder again with that `confirmIn`. A `fresh-proposal-needed` answer means only that this reminder cannot be sent from here (the question may be answered, expired, for another target, or no longer confirmable from its conversation); it does not prove the question closed. Then I ask a fresh question, and I never tell the owner the earlier one closed.
