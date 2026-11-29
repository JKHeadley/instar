# One host-wide spawn cap — the plain-English overview

## What this is

Every instar agent on a computer limits how many AI helper programs it starts at once, so the computer never runs out of memory the way it did in June 2026, when a runaway burst of about 250 helpers used over 100 GB. All the agents on one computer count their running helpers in ONE shared list. The problem: each agent reads its OWN limit from its own settings. On the night of 28 November 2026 Echo's limit was 14 and Luna's was 8 on the same computer. Echo was allowed to run 14 helpers; Luna looked at the same list, saw more than 8, and decided it was not allowed to start anything, including the small check it runs before every reply to a person. Luna went quiet for about 25 minutes. Nothing was wrong with the computer; the agent with the smaller number was starved by the agent with the larger one.

## What already exists

The shared list, the lock that keeps it consistent, and the per-agent limit all exist and work. There is also a "fast lane" that keeps two slots back for replies to a person, and an ordinary reply already counts as a reply. But the fast lane is only switched on for the development agent; on every other agent it is off, which is the second reason Luna's replies waited.

## What is new

1. **One number for the whole computer.** Each agent writes the limit it believes in to a small shared file next to the list, and everyone uses the HIGHEST live value. The agent with the smaller setting can no longer be starved by the agent with the larger one.
2. **A ceiling the computer can bear.** The highest value is only used up to a hard ceiling worked out from the computer's memory (about half the memory, at roughly 400 MB per helper: 64 on the 128 GB machine, 20 on a 16 GB laptop). Because the highest value wins, a typo in one agent's settings raises every agent on the computer up to that ceiling, and never past it; the ceiling is what makes the highest-wins rule safe. The operator can also set a lower ceiling for the whole computer from one place (phone or console); only the operator can clear it again.
3. **The fast lane is on for every agent, and it is a property of the computer too.** Replies to a person (the operator, or a known team member) go first; automated notices and reports stay in the background, so a burst of notices cannot fill the reply slots. One agent switching its lane off no longer weakens it for the others.
4. **Memory pressure slows background work, never replies.** When the computer reports memory pressure, no new background helpers start; replies keep their ordinary room.
5. **When a reply still cannot get a slot, the person is told, by a fixed message that needs no slot itself**: it says why (a full limit, a busy lock, memory pressure, a full lane) and that the reply will follow. On Telegram the server itself keeps the reply and tries the same text again on its usual retry schedule (half a minute, a minute, two, five, then every quarter hour, for as long as it keeps any held reply); after the third refused try it tells the person the reply is still waiting and will follow. On Slack and in the app the person gets the notice and the agent's session sends the reply again when a slot frees.

## Safeguards

- The file is read under the same lock as the list, so the count and the limit are always from the same moment, and nothing is written on the busy path (only once a minute, or when something changes).
- Every entry is checked before it counts: a dead process is dropped at once, a process that has stopped reporting for five minutes is ignored until it reports again (unless it still holds slots, in which case it stays counted), an entry from a different computer name counts only while its process is alive here, and when the whole computer was asleep every entry looks stale at once, which is recognised as sleep and not as everyone failing.
- If the file cannot be read, an agent keeps the last good shared value for ten minutes and then falls back to its own number, logs it once, repairs only its own entry, and asks for help only if the repair keeps failing. It never rebuilds the file from scratch, because that would erase the other agents' entries.
- A damaged list is never treated as an empty one. Today a corrupt file reads as "nobody is running anything", which lets twice the limit start; this change refuses that one attempt and sets the file aside instead.
- The fast lane only divides the limit; it never raises it. Nothing is synced between computers: the file describes the processes on this computer only.
- Until every agent on a computer has this version, the older ones behave exactly as they do today. The temporary settings that give both agents the same limit by hand ("20 and 20") are applied on every computer that runs more than one agent, and removed per computer only after a full day with no older process seen; checking the laptop during review showed those settings were not in place there, so that step is part of the rollout, not assumed.

## What you need to decide

Nothing. The Chief of Staff (the coordinating agent that assigns Echo's work) asked for both halves (one shared number, replies first) on 28 November 2026. Every remaining choice is written down in the spec with its reason. The one thing that is NOT cheap to change later is the shared file's format, because other versions read it; the spec says how a later version can change it safely.
