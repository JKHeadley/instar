# A heartbeat tells the free disk space, and two small things work as they look

**Change class:** correction — corrects: observed: on 25 December 2026 a machine still sent its heartbeat, but its separate disk readings had stopped, so nobody could see how full its disk was; on 25 December 2026, in a trial with made-up notices, the tiles read "1Unread notices" and "ReviewPush choices" on grey blocks; on 19 December 2026 a report said that the helper stopped with "cannot resolve port" on a default installation, before it asked for anything (fb-940af839) — surface: the load report of a machine (GET /pool, loadReport) and the page Notifications and the script secret-drop-retrieve.mjs, run by an agent

These three small changes share no file and are tested together.

An agent hears from each of its machines all the time, and every one of these reports now also says how much space is free on the disk. Before, that came from a separate check only, and when it stopped, a disk could fill up unseen. A machine that cannot read its disk says so instead of showing a wrong number.

On the Notifications page the number and the words of a tile ran together. Now the number stands over its label, and the buttons look like the other quiet buttons of the dashboard. What the page says and does is unchanged.

If you hand your agent a password through the private form, the agent fetches it with a small helper. On an installation where no port was ever chosen, that helper stopped before it asked. It now uses the same default as the server. If the settings are broken, it still stops instead of guessing.

To undo all three, revert the change.

## Every heartbeat says how full the disk is

An agent can live on several computers. Each of them sends a short sign of life every few seconds, like a friend who calls to say "I am fine". With it comes a small report: how busy the computer is and how much memory is free.

How full the disk is was not in it. Another part of the program looked at that, far less often. When that part stopped, the calls still came, but nobody knew that a disk might be filling up. A full disk stops everything.

Now the call says it too: so much is free, so much there is in all. If the computer can not read it, it says "I do not know" instead of a wrong number. And if the disk does not answer at all, the computer waits three seconds, sends the rest and does not ask a second time while the first question is still open. Nothing else changes: no new alarm and no new rule, only a number that was missing.

To undo the change, revert it.

## The notification tiles have their look

At the top of the Notifications page are two tiles. One says how many notices you have not read. The other leads to the choices of what is sent to your phone.

The tiles had no style in the new dashboard. It is like a price tag without a space between the number and the name: "1Unread notices", "ReviewPush choices". They stood on plain grey blocks, and so did "Mark read" and "Older notices". The style had stayed behind in the old dashboard. This was seen in a trial on 25 December 2026. Nobody has reported it.

Now the number stands large, with its label under it. The two tiles stand side by side. On a very narrow screen they stand under each other. The buttons look like the other quiet buttons of the dashboard, and there is a little space between them and the card above.

The page says and does the same as before. No other page changes, because every new rule holds for this page only.

To undo the change, revert it.

## The Secret Drop helper knows the default port

Sometimes a person has to give the agent a password or a key. They type it into a private form, and the agent fetches it with a small helper program.

The helper must know at which door to knock, that is, the number of the port on which the server listens. It looked for the number in the settings. A default installation has none written there, because the server then simply uses 4040. The helper did not know this custom and gave up. It is like a courier who stands in front of the only house in the street and leaves, because the letter has no house number. One report described this on 19 December 2026.

Now the helper uses 4040 when the settings can be read and name no port. That is the same rule the server follows.

It still does not guess when something is wrong. If the settings cannot be read, or the port is there but empty, it stops and asks nobody. A port given by hand still goes first.

To undo the change, revert it.
