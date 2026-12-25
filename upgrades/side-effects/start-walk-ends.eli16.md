# The walk after a start ends, an unchanged transcript folder is not listed again, and no PIN stands in reports

**Change class:** correction — corrects: observed: on 2026-12-24 the walk that builds the folder map after a server start gave up after ten minutes without a result, as at all 14 starts in the kept logs, and held the server for 23 and 15 seconds after two starts — surface: a start of the server ends its walk, and the server answers meanwhile

These three small changes share no file and are tested together.

After every restart the server draws a map of the folder its agent works in. Many complete copies of the project can lie inside that folder, and the server walked through all of them. On one machine it never got to the end: after ten minutes it gave up and threw everything away, at every start for which a record exists. While it read, it could not answer anybody. Now a copy is named on the map but not entered, and the server goes on working while the disk answers. In a measurement on that machine the walk took 13 and 23 seconds.

The second change is about messages. To see whether a Codex session has read a message, the server looks for the record of that session. For every waiting message it read thousands of file names again every 15 seconds, although nothing had changed. Now it looks at the time of the folder first and reads the names again only if something changed.

The third change takes a number out of two texts. When the dashboard has no PIN, the health check makes one. Until now it wrote the digits into its report as well. Now the report only says that a missing PIN was made. Signing in works as before.

## Reports and announcements no longer hold the dashboard PIN

A health report can tell you that your dashboard is ready without showing the number you use to sign in. When the dashboard had no PIN, the monitor generated one and saved it in settings. It also copied the number into two places that people and tools with access to health reports could read. One was the report of that check. The other was the history of repairs, which stayed available after the next check.

The monitor will still generate and save the number. Both records now say that it generated a missing dashboard PIN. The next check sees that the PIN is already there and leaves it alone. You can still see when the repair happened.

A separate part of the software helps write update announcements. It used to offer the PIN as a detail the writer could include. We found no active caller in the server, but other programs can use this part of the package. It will keep providing the dashboard link and leave the number out. This change does not reset a PIN, change who can sign in or remove old copies from backups.

## An unchanged transcript folder is not listed again

The sessions of an agent send each other messages. A message counts as read only when it stands in the transcript of the session it was sent to. So the server looks into that transcript from time to time, until it finds the message there.

For a Codex session it must first find the transcript. Codex puts these files into a folder for each day, and a machine with several Codex accounts has such folders several times. The server looks at the day the session began and at the day before and after, in every account.

On one of our machines a day folder holds up to 7,700 files. The server read all these names for every waiting message, and again after 15 seconds, although nothing had changed. That is like reading the whole telephone book for each call. While it reads, the server cannot do anything else. In five minutes this added up to almost six seconds.

Every folder carries the time of its last change. If a file is added, the time changes. So the server now keeps the names and looks only at the time. If it is the same, the names are the same too. If it has changed, the server reads the names again.

There is one trap. Two files can be added so quickly one after the other that the folder carries the same time for both. So the server does not keep the names of a folder that changed within the last two seconds.

If the server cannot look at a folder, it goes on as before, as if the folder were not there. The kept names are gone after a restart, and nothing is written to the disk. To undo the change, revert it.

## The folder map gets finished after a start

An Instar agent keeps a map of its project: which folders there are and which code files lie in them. The map helps it to find its way. After every restart the server walks through all folders and draws the map again.

Inside the folder of an agent there can be complete copies of the same project. They are made so that several pieces of work can go on side by side. One of our agents has more than 200 of them. The walk went through every copy, as if each were a new part of the project. That is like drawing a map of a house and walking through 200 more houses because they stand in the garden.

The walk may take ten minutes at most. On that machine it never got to the end. So it stopped, threw everything away and began again at the next restart. The newest finished map was a month old.

It also slowed down everything else. While the server was looking into a folder it could do nothing else, and right after a restart many messages are waiting.

Now a folder that is a project copy of its own gets a name on the map, but the walk does not go in. The server also goes on working while the disk answers. With the real folder of that agent the walk now ends after 13 to 23 seconds.

The map is now saved first, and old entries are cleared away afterwards. If the clearing takes too long, it goes on after the next restart, and the map is there anyway.

A project that is built into another one with git, a so-called submodule, is also a copy of its own. It is named on the map too, but its inside is no longer shown. To undo the change, revert it.
