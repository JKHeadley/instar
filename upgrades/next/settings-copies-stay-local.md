# Copies of the settings file stay on the machine

## What Changed

Copies of the settings file are no longer saved with Git, sent with the state copy or shown by the file viewer, whatever follows config in their name.

## What to Tell Your User

If you or a tool made a copy of the settings file of your agent before a change, that copy now stays on the machine, as the settings file itself always did.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One comparison of a name for each file that is asked about. No file is opened for it. Five cases in four existing files fail without the change. A state copy is made with twelve forms of copies in the folder: none is saved, and when they are added by force, the save is refused. An existing agent whose ignore file names only config.json gets the update twice: the second pass changes nothing, and a real git add -A takes none of the copies while they stay on the disk. The automatic save keeps the eight forms it was asked for local. A copy in a history that was sent counts as settings in the notice that already exists. The running server refuses to read, download, link or list three copies. In each case files with similar names, among them configuration-notes.md, a settings file of a skill, state/github-monitor-config.json and a folder named config-tools, go through as before.
