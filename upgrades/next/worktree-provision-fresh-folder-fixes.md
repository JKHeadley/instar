<!-- bump: patch -->

## What Changed

Three problems teams hit on 9 December with `instar worktree provision`. First, run from inside a brand-new linked work folder, it refused to recognise the instar repo: the folder's hooks directory (`.husky/_`) does not exist until provision creates it, and the repo check treated a missing directory as outside the repo. A missing hooks directory is now judged by where its nearest existing parent really is, so a link that leaves the repo is still refused. Second, the dependency check and the recorded hook Node used whichever Node started the command (on the Laptop, Homebrew Node 26), so the check failed on a folder built for Node 24. Provision now uses the Node the instar repo has already pinned for its hooks when that Node can run, and a new `--node <path>` option names one explicitly. When the check still fails, the message says to rerun with `--node` and that hooks were not switched on. Third, a work folder outside the agent's home needed `INSTAR_AGENT_HOME` set by hand. Provision now also looks for the agent home from the folder itself and from the location of the running instar install. Every home it finds still has to pass the same agents-folder and registry checks.

## What to Tell Your User

Nothing changes for you. Your agent can set up its work folders with one command and no extra settings.

## Summary of New Capabilities

`instar worktree provision` works from inside a brand-new work folder, finds the agent home on its own, and takes `--node <path>`.

## Evidence

Unit tests in tests/unit/provisionExistingWorktree.test.ts: a fresh linked folder with a missing shared `.husky/_` is accepted and gets its hooks setting; a missing path behind a link that leaves the repo still resolves outside; the agent home is found from the folder being provisioned; with no home anywhere it still refuses and names every place it looked; the repo's pinned Node is used only when it is an absolute, runnable path. Each new test fails with its fix removed. Reports: Orders Come Back on the M5 and One Decision Card on the Laptop, 9 Dec 2026 (topic 155011, CMT-3530).
