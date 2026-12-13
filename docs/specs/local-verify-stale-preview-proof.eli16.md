# Checking an out-of-date GitHub merge preview ourselves (plain version)

When one pull request is tested on top of another, its pass is held back until the first one lands and GitHub shows a preview of merging the second onto the new main. Sometimes GitHub keeps showing the old preview for half an hour. Today the verifier waits ten checks and then runs the whole test suite again, which for #4656 took 24 minutes and gave the same answer.

With this setting on, when the only thing wrong with GitHub's preview is that it still points at the old main, the verifier does the merge itself in a private scratch copy: the exact current main first, the unchanged pull request second. If that merge is clean and gives exactly the files that were tested, and exactly the files GitHub's preview shows, the held pass counts. If the merge conflicts or gives different files, the pull request gets a normal full run. If the check cannot be done (missing history, timeout), nothing changes: the verifier keeps waiting and falls back after ten checks as before.

It only applies when the first pull request landed directly on the main the second one was tested against, with nothing else in between. The setting is off unless someone turns it on, and the scratch copy never touches the agent's own files.
