# Notices about the disk and a lost connection only when something changes

The program watches two things for its owner: whether a disk is getting full, and whether a working session has lost its connection. Both are useful. But both also wrote when there was nothing to do.

A session that loses its connection for a moment usually comes back by itself. The owner got a notice that it was lost and another one that it was back. Two notices, and at no time could he do anything. Now both go into the log. If the connection cannot be restored, he is told, as before.

A disk that is nearly full was reported again every few hours, although nothing had changed. Now the same state is reported at most once a day. If the level rises, the notice comes at once; if the disk only gets clearly fuller, with the next round. The program still cleans as often as before: only the speaking has changed, not the work.

There is also a small daily note for people who have switched disk notices off, so that a warning is not lost. It had a fault: it came on every day with any disk notice, even if all had arrived. Now it comes only when disk notices really are switched off, says one plain sentence, and comes once a day, also after a restart.

To undo the change, revert it.
