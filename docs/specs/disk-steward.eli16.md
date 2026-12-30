# Disk Steward — plain-English overview

## What happened

On 7 November 2026 the Mac Studio's disk got to 95% full. The Instar app refused to accept an upload, because uploads stop when less than 5% is free. Nobody had been warned. Justin asked for a dedicated job and topic that looks after disk space on every machine, so this never happens again.

## What already exists

- A worktree cleaner (the "reaper") meant to remove finished copies of the code. It had a bug: it treated build folders like `node_modules` and `dist` as unsaved work. Every copy has those, so it never removed anything.
- Local Verify, which makes a fresh copy of the code for each test run and deletes it at the end, but only when the run finishes normally. A restart in the middle left the copy behind for good.
- Scheduled jobs. These can't do this job, because standby machines (the ones not currently answering Telegram) don't run scheduled jobs.

## What is new

1. **A watcher on every machine.** It runs inside the agent server itself, so standby machines are covered too. Every 15 minutes it checks how much space is free and how fast that is shrinking, and estimates how many days remain until the 5% danger line. Space it freed itself is left out of that estimate, so a cleanup doesn't make the disk look as if it emptied on its own. Each cleanup is counted once, even when the server restarts several times afterwards (on the Mac Mini on 2026-11-16, one cleanup counted five times turned a 10 GB/day drain into a "full in two days" estimate).
2. **Clean first, then warn.** When space drops under 15% (or 100 GB), it first clears what is safe: npm's download cache when it is over 5 GB, leftovers of interrupted updates, and, where that is switched on, Xcode build files older than a day. It waits while npm is actually downloading into its cache, or while Xcode is open or building. A helper that merely started with npm a while ago, or Xcode's idle indexing service, no longer counts as busy (2026-11-18, fb-eb8372d8-043). If that fixes it, it says nothing. It cleans at most once every six hours, and it goes on doing so even when each cleanup frees little; the notice then says that clearing alone isn't enough. If space is still low, it posts one short notice in the "Disk space (all machines)" topic: which computer, how much is free, whether uploads are blocked, and whether it is clearing space. A tap on the notice opens that computer's page, where its storage and the last clearing stand. When the page has no public address at that moment, the notice goes out without a link. It does not repeat itself: one shortage is told when it begins, once when the disk is full, and once when it is over. It says that the disk is full a second time only after a whole day with enough room for uploads. At the stage in between (under 10%, or 60 GB) it only cleans more often. In between it goes on cleaning and keeps a record. When the disk is on track to fill within 3 days it cleans more often, but a forecast alone is never posted.
3. **One voice.** Standby machines never post. The awake machine reads each machine's numbers and writes the post itself.
4. **The cleaning is on from the start for what can be fetched again:** npm's download cache over 5 GB, and leftovers of an update that was interrupted. Two kinds have their own switch and start off: Xcode's build files, because the next build is slow without them, and old conversation transcripts, because they do not come back. An agent that already cleaned all of this goes on doing so. A cleaning that is switched off stays off.
5. **Two leak fixes.** Local Verify now sweeps up its own leftover test copies at the start of each run, using its existing cleanup fallback when abandoned test reports make Git refuse the worktree. It first confirms the copy is registered, inactive, not the current run and not marked as a kept failure. The worktree cleaner no longer treats a linked dependency folder, or a `dist/` it can prove came from a build, as unsaved work.

## Safeguards in plain terms

- Only these four kinds are ever cleared. Old transcripts go only when their switch is on, also when somebody asks for a cleaning. Xcode's build files go when their switch is on or when somebody asks, because they are built again. Nothing else on the disk has a path to deletion: no worktrees, no agent memory, no files of yours.
- Every cleaning rule keeps things when in doubt. If a build is running, or the process list can't be read, it skips.
- A worktree that anything else links into is always kept. Review found that 189 worktrees on the Studio share one set of installed packages through links, and some 2.0 pipeline folders link into worktrees too.
- A real `node_modules` folder is always kept, because it might hold hand edits. A `dist/` is kept unless every file in it matches a source file and was written in the same build.
- Cleaning runs in a separate, time-limited process, so it never freezes the agent.
- Every cleanup writes a record of exactly what it removed.

## What to expect honestly

On the Studio today, the watcher frees space mainly from the npm cache and Xcode files. The worktree fix is now correct and safe, but it frees only a few worktrees right now, because most of them hold other leftovers it doesn't yet know are safe. Those leftovers, and worktrees held by old session locks, each have their own filed feedback item (fb-4ee99a20-35b and fb-f564e836-6ca). The biggest user of space, the 2.0 pipeline's backups, is being raised with its owner separately.

## What you need to decide

Nothing, apart from one small step after it ships. Echo's disk posts land in the quiet feed until Justin says he wants them as notifications. The agent will ask in the topic, and a "yes" switches that on.
