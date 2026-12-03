# Scope-coherence counter per session: in plain English

> The one-line version: each coding session gets its own count of edits for the "re-read your plan" nudge, instead of every session on a machine sharing one count.

## The problem in one breath

Instar has a small check called the scope-coherence checkpoint. After a session has made about 20 edits without re-reading a design document, it pauses the session once to ask it to re-check its scope. Every session on a machine adds its edits to one shared number. So a busy session can make a quiet one get nudged, and one session reading its plan lowers everyone's count. The step meant to clear the count when a session starts also looks broken: it leaves out the server password, so the server should refuse it. An outside contributor, brianjones, found the shared count in May (pull request #133). Their patch couldn't be merged because it edited files Instar rewrites on every update.

## What already exists

- **The collector**: a small script that runs after each tool call and adds edits to the count. It runs on Claude sessions only.
- **The checkpoint**: a script that runs when a session tries to stop. It nudges once when the count is high enough, then waits at least 30 minutes before nudging again. It runs on both Claude and Codex sessions, so today Codex sessions are nudged by Claude sessions' edits.
- **The session-start step**: it tries to clear the count, without the password.
- **A server summary**: shows the count. Today only tests call it.

## What this adds

Each session keeps its own two small files, in a folder for the machine it runs on. One holds the count, written only by the collector. The other holds the time of the last nudge, written only by the checkpoint. One session can no longer change another's count or undo its 30-minute wait.

- The start-up clearing sends the password, and clears only on a real start or a `/clear`, never when a session resumes or compacts.
- A file is written only when something changes, and only from the session's first edit.
- Codex sessions keep the checkpoint, but it now reads only the Codex session's own count, which nothing writes, so it stays silent and they're no longer nudged by other sessions' edits. It stays in place because removing it would shift Codex's trusted hook slots and leave another hook untrusted. Counting Codex correctly is a separate follow-up <!-- tracked: CMT-2452 -->.
- Existing agents get the change on their next update. The old shared count file is set aside, not deleted.

## The new pieces

- **A shared rules module**: one list of what counts as an edit and what counts as reading a plan, used by both the scripts and the server. Two tests check they agree.
- **Per-machine folders**: each machine writes only in its own folder, so machines that share files can never overwrite each other.
- **A server cleanup**: once an hour, it removes sessions idle for 48 hours and keeps at most about 1,000 sessions per machine (about 4 MB). It only ever deletes files in its own machine's folder. The one exception is a machine the machine list marks as removed, whose files have been untouched for 7 days.
- **A combined view**: the summary can show every machine's sessions. A machine that doesn't answer shows as unknown, never as zero.

## The safeguards

**It never causes a false nudge.** Every failure leads to a later nudge or an "unknown". Examples are a lost write, a failed cleanup, an unreadable machine id, or a missing machine list.

**It never deletes another machine's live files.** Ownership comes from the folder name. A peer's folder is removed only on positive evidence: the machine list loaded cleanly, marks that machine removed, and its files are a week old. Symlinks are skipped, and only exact file-name shapes are ever deleted.

**It doesn't bother the owner.** Problems show in the server summary. Nothing sends notices or reports.

## What ships when

One pull request, built Monday 30 November and opened by Tuesday 1 December at 6 PM. It includes the rules module, the script and server changes, the migration, and tests on all three levels. The tests include a real run that confirms the old start-up step was refused. A follow-up later adds Codex counting <!-- tracked: CMT-2452 -->.

## What you actually need to decide

Nothing. This is within the Chief of Staff's assignment, and no owner decisions remain open.

## Tracked carriers

> **CMT-2452** — "Codex scope-coherence counter: capture real Codex hook payloads, handle cmd/command tool names, treat a shell read of a design-document path as a plan read. Until then the Codex checkpoint stays registered but inert (docs/specs/scope-coherence-per-session.md item 4). Owner Project Alignment; review 6 Dec 2026."

