# Orders: the last five tightening fixes

Orders Come Back lets one agent conversation hand another a task with a deadline. If the task slips, the order comes back: the person doing it gets a reminder, and the one who asked sees it on a morning list. A second reviewer read the first version and listed some rough edges. This change fixes the last five of them.

The first is about the record of reminders already sent. An agent can run on several computers, and only one of them sends reminders at a time. When that job moves to another computer, the new one reads the old one's record, so it does not send everything twice. Until now it believed whatever that record said. Now it checks every line first: the line must look like one it would write itself, with sensible numbers and a believable date. It also saves the lines it accepts to disk, so a restart does not forget them.

The second is about repeated actions. When a session marks an order done or moves its date, it can attach its own label to the action, so that a retry after a network hiccup only counts once. If the label had already been used for a different action, the new action was quietly thrown away and the session was told it worked. Now a true retry gets the order back as it is, and any other reuse of a label is refused with a clear message.

The third is about giving up. Each reminder gets three tries, which protects against a crash sending the same reminder over and over. But a send that was plainly refused also used up a try, so a short delivery outage could silence an overdue reminder for good. Now a refused send does not count. It waits five minutes and tries again, waiting twice as long each time, up to six hours. After sixteen refusals, about two and a half days, it stops trying, but the order still shows on the morning list of the person who asked, so nothing is hidden.

The fourth is a pause. When one session sent another a dated hand-off on a different computer, the send waited up to one and a half seconds while the order was recorded. Now it only waits when the other session is on the same computer, where recording is instant. The order is still recorded either way.

The fifth is small: a Slack conversation name inside an order may now only use the characters real Slack names use.

Nothing changes for people except steadier reminders. Undoing the change restores the old behaviour, and no stored data needs repair.
