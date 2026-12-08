# Keeping two big downloads out of the install folder (plain-English overview)

## What this change is

Every agent has an "install folder": the copy of Instar it runs from. When a new version of Instar is installed, that
folder is replaced with a fresh one.

Today, the running agent writes two large downloads into that folder the first time it needs them:

- a language model that powers meaning-based search over memories (about 90 MB), and
- the program that opens the public web tunnel to the dashboard (about 39 MB).

Because they live inside the install folder, every update throws them away. After each update the agent has to download
about 130 MB again before search and the tunnel work fully. Measured on the Studio, this happens on every machine on
every update, which slows down the goal of getting a new version running on all four Macs within an hour.

It also causes a second problem: the installer checks that the installed copy matches the copy it prepared. These two
downloads make the copies differ, so the installer has to carry a list of "differences that are fine", which is more
for it to trust.

## What already exists

- The agent already has a "state folder" next to the install folder. Updates never replace it; it holds memory, settings
  and records.
- Both download tools already accept a location: the model library has a "cache folder" option, and the tunnel package
  has a way to say where its program lives.
- If either download fails (for example, no internet), the agent already carries on: search falls back to plain word
  search, and the tunnel reports that its program is missing. Nothing stops the agent from starting.

## What is new

- Both downloads are kept in a part of the state folder that the agent's file syncing already skips, so they are never
  copied between machines (a Mac's tunnel program would not run on the Windows machine anyway). They survive updates,
  so each machine downloads them once instead of once per update.
- The very first start of the first version with this fix still downloads both one last time. An earlier draft tried to
  copy them from the previous version's folder, but the updater deletes that folder before the new version starts, so
  that step was dropped.
- The tunnel program is now downloaded into a temporary spot, checked to make sure it runs, and only then put in place,
  so a cut-off download can never be left behind looking like a real program.
- If a kept copy is ever damaged, the agent sets it aside and downloads it once more; if that fails (for example, no
  internet), it puts the original back exactly as it was and reports the problem. It tries this at most once per
  update, so it can never loop. Before, an update quietly wiped damage; now the agent repairs it itself.
- After each update the tunnel program is downloaded once more in the usual way, exactly as every update did before,
  so it stays as current as it is today. If that download fails, the working copy is kept. A separate automatic
  refresh between updates was considered and removed after a security review, because it would have run a downloaded
  program before checking it was genuine.
- If someone has pointed the agent at their own copy of the tunnel program, that choice is always respected.

## The safeguards in plain terms

- No setting has to be turned on, and no decision the agent makes changes. Only where two downloads are stored changes.
- Starting without internet works as before, and better after the first download, because the files are now kept.
- Rolling back to an older version still works; the older version simply uses its own folder again.
- If this turned out wrong, undoing it is a code revert.

## What a reader needs to decide

Nothing for the owner. This is a contained fix inside Instar, approved by the agent under the standing rule that only
changes to the constitution or the protected file list need the owner. Reviewers check one judgment call: these caches are
treated as downloads (like the install folder itself), not as agent memory, so nothing is shared between machines.
