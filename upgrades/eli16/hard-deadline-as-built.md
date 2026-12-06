# The hard deadline on a promise is described honestly

When the agent records a promise, such as "I'll be back in an hour", it can store a "hard deadline" on it. The code and the original design document both said that when a hard deadline passes, the promise is closed as expired and the person is warned. That never happened. No part of the agent ever closed a promise because its hard deadline passed. A comment in the code even said this was "handled elsewhere", and it was not handled anywhere.

There were two ways to fix that: build the closing, or correct the description. This change corrects the description. The reason is that the hard deadline is usually not a time anyone promised. When the agent says "back in an hour", it sets the hard deadline itself, at three times that interval. Closing the promise at that made-up time, and warning the person about it, would close work that is still open and tell the person about a date they never heard.

What actually happens to a late promise is already covered elsewhere:
- **A promised time.** Overdue follow-through brings back a promise whose real promised time has passed.
- **An order.** Orders Come Back brings back a late order to whoever gave it.
- **Abandonment.** The regular clean-up closes promises that have sat untouched for weeks, but not while their hard deadline is still ahead.

So this change rewrites two comments in the code and adds an "as built" section to the design document. Nothing about how the agent behaves changes. Anyone reading the code or the document now sees what the hard deadline really does: it makes the progress message more watchful near the deadline, and it holds off the clean-up until the deadline has passed.
