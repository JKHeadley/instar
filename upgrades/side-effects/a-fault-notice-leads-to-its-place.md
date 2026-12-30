# A notice about a fault leads to its place: side effects

**Change class:** correction — corrects: observed: almost every notice about a fault carried no link to the thing it spoke of — surface: notices about a fault in Telegram

Tier 1. Runtime file: src/core/messageLinks.ts, src/monitoring/DiskStewardPoster.ts, src/monitoring/DiskSteward.ts, src/monitoring/diskSteward/wiring.ts, src/monitoring/ActiveWorkSilenceSentinel.ts, src/monitoring/sentinelWiring.ts, src/commands/server.ts, src/server/routes.ts, src/core/PostUpdateMigrator.ts, dashboard/console/machines.js. Test file: tests/unit/message-links.test.ts, tests/unit/diskSteward.test.ts, tests/unit/diskStewardPoster.test.ts, tests/unit/diskSteward-wholeDisk.test.ts, tests/unit/console-machines.test.ts, tests/unit/PostUpdateMigrator-diskSteward.test.ts, tests/integration/silently-stopped-trio-wiring.test.ts, tests/e2e/overdue-promise-follow-through-alive.test.ts.

- **Harm removed.** A notice that something is wrong said what, but not where. Almost every notice about a fault carried no link. The person had to look for the computer or the conversation.
- **Smallest change.** One link in each of the five texts: the notice about a disk opens the page of that computer, the other four open their conversation or the message. The notice about a disk is also shorter, and the page it opens says how much space there is.
- **Left out on purpose.** No new kind of notice, no new check of messages, no new setting. What uses the most space on a computer is the next change, S2405.
- **Over-block and under-block.** Over-block and under-block: which notices go out, and with which link.
- **Failure.** If a link cannot be built, the notice goes out as before. If the disk reading fails, the row says “no reading” and the rest of the page stands.
- **Does the server wait?** Nobody waits. Links are built from what the server already knows, and a missing link never holds a notice back.
- **Layer and authority.** It gives no new authority. Links open pages the person may open anyway, and nothing is deleted that was not deleted before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that is awake posts for all of them, and the link names the computer the notice is about. The page reads every computer through the existing route; one that does not answer has no reading.
- **External surfaces.** Five notices in Telegram, one row on the page of a computer, and one paragraph in the notes an agent reads about disk space.
- **Rollback.** Reverting the commit brings the old texts back. The kept state is read as before.
- LIVE: on with the installation

## Seen before

- **Disk space:** the notice opens the page of that computer. When the dashboard has no public address at that moment, it goes out without a link.
- **Shorter words:** the name of the computer, the free and the total space in GB, whether files can still be uploaded, and whether space is being cleared. Everything else stands on the page.
- **At most three notices for one shortage:** when it begins, when the disk is full, when it is over. At the stage in between only the cleaning becomes more frequent.
- **Full a second time** is told again only after one whole day with enough room for uploads.
- **Connection lost, session quiet, message without an answer, promise past its time:** each opens its own conversation; the one about a message opens that message.
- **On the page of a computer** the first row says how much is free. Without a reading it says “no reading”, never zero, and a failed read never empties the page.
- **Limit:** a notice about a late promise that Telegram had taken before the update, but that was not yet marked as sent, may have its repeats refused, because the text has changed. After five tries it can be marked as undelivered although it arrived once.
- **Limit:** the general topic of a group has no address of its own, so a notice about it goes out without a link.
- **What the owner has to do:** nothing.

## Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named five points. All are answered here.

- **A warning without a path.** The change gives a path to notices that had none. Where no address exists, because the dashboard has no public address or the group topic has none, the notice still names the computer or stands in its conversation. Holding it back would be worse.
- **Three notices for one shortage.** One shortage could fill a conversation with the same text. Three are enough: it begins, the disk is full, it is over. A disk that fills quickly is not hidden: the notice that it is full is never delayed, also not by an earlier one that is still waiting to be sent.
- **A whole day before “full” is told again.** The day is the rule of the shortage itself: ups and downs within a day belong to one shortage. The page of the computer shows the state at every moment, and a refused upload says so itself.
- **Undelivered after five tries.** Right, and named openly as a limit. It can touch only a late promise that was on its way while the update was installed. How often the sending is repeated is not changed here.
- **Who may see it.** The page and its reading belong to the access of the owner, as today. Team members reach the agent through conversations. A link opens nothing for a person who may not open it already.

## Framework generality

A session that is quiet or has lost its connection may run any framework. The notice speaks of its conversation only.
