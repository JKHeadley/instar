# A spare copy of the running build, kept on every machine (plain overview)

**What this is.** Every agent runs from one installed copy of instar. If that copy breaks, for example because its main file disappears, a small helper puts it back. It looks first for a spare copy of the same version sitting next to it on the same machine, and only then tries to download one. The builds our test machines run are development builds, which cannot be downloaded. For them, the spare copy is the only way back.

**What exists today.** An update keeps the build it REPLACED (the folder named `.previous`), so it can roll back. Nothing keeps a copy of the build that is RUNNING now. So the helper we fixed last night has nothing to restore from. This morning SBU made one spare copy on the Mini by hand, and it worked.

**What is new.** The agent's own server now makes that spare copy by itself. It waits until a new build has finished installing, the server has been running on it for 15 minutes, and nothing else is installing or restoring. Then:

- It clones the running install into a private staging folder. On a Mac this costs almost no disk space.
- It checks that the clone matches the running install: same version, same package file, same main file, same folder listing, same command links.
- It moves the clone to its final name in one step that cannot overwrite anything.
- It checks the clone again at its final name, and checks that the running install was not changed.
- Only then does it delete the OLDER spare copy, and only one that it made itself and wrote down.

A copy someone made by hand is never deleted by the product. The Chief's rule is that those copies are removed only on his word.

**The Mini exception.** The Mini already has the hand-made copy SBU made this morning. The product never removes it, because only the Chief can say it goes. So the Mini may hold two spare copies (the hand one and the product's) until he does.

**Why downloading is no fallback.** The restore helper will not download a development build, even one that was published, and this change keeps it that way. That is why the spare copy on the machine itself matters.

**How it stays safe if something happens mid-way.**

- While it works, it holds the same lock the restore helper uses, so the two never run at once.
- It checks that the running install did not change while it was copying. An update renames that folder, so a change is always noticed, and if one is found it publishes nothing.
- It publishes in one rename that cannot overwrite a folder with anything in it. If the machine dies mid-way, it leaves either an unfinished staging folder or a finished, verified copy, never an empty placeholder.
- It deletes an older copy only if that exact folder (checked by its disk identity, not just its name) is the one it recorded making. A same-named copy made by hand is a different folder, so it is kept.
- On every pass it re-checks what is really on disk. If its own copy has vanished it makes a new one. If an unknown folder sits at the name, it leaves it alone and reports it.

**Safeguards in plain terms.**

- It never copies during an install.
- It never writes to the running install.
- It never uses the `.previous` name.
- It checks free disk space first.
- If anything fails, it cleans up only its own half-made folder and tries again later.
- It can be turned off with one setting.
- What it did is written to a log and shown by a status page.

**What the reader decides.** Whether it is right for the product to delete the older spare copy it made itself, once the new one has been verified. That deletion is what keeps it to one copy per machine.

## Three tries per build, then it waits

Copying a whole install is expensive. If a copy keeps failing, the machine must not keep retrying forever, and a restart must not reset the count. So each build gets three tries, at least six hours apart, and each try is written down before the copy starts. After three failures it stops trying for that build. Reading the status page never uses a try. A new build, or a fresh re-install of the same one, starts with three new tries. Ordinary waiting, such as low disk or an update in progress, never uses a try.

## Two locks against a switch at the wrong moment

An update or a rollback swaps which folder is the live install. The copy must never be published from a half-swapped install, and the older spare must never be thrown away just as a rollback needs it. So every swap now takes a short lock and adds one to a counter. The copy notes the counter before it starts. It publishes, and later retires the older spare, only while holding that same lock, and only if the counter has not moved and the live install is still the same one. If someone swapped away and straight back during the copy, the folder looks identical, but the counter has moved, so nothing is published. An update that finds the lock held waits at most five seconds, and the copy holds it only for milliseconds.

## A name tag inside every copy

Every copy the machine makes carries a small file inside it with a random tag, and the machine's own record holds the same tag. Before the machine deletes anything, the folder must match the record on its disk identity, its package and its tag. The tag is checked again after the folder has been moved aside for deletion. A folder someone made by hand, even one copied from ours, never matches all of those, so it is kept.

## Deleting in small steps

An older copy holds many thousands of files. The server deletes them one at a time and does its other work in between, so it keeps answering. If it is stopped in the middle, its record says that this folder was being emptied. The name tag goes last, so the server still knows the folder later and deletes the rest. Nothing can be restored from the folder meanwhile, because it was moved aside first.
