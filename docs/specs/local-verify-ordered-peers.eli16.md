# Checking a change while earlier changes are still in line

Imagine four changes waiting to go into a project. The faster computer tests the first three in order. A second computer can start checking the fourth immediately by predicting what the files will look like after the first three land.

A prediction can be wrong. The fourth change only gets credit if each earlier change lands in order and the files we would merge match the files we tested. If the prediction fails, the fourth change gets its own check against the current project. The original failed check stays in the record so the team can learn what went wrong.

This experiment uses the computer that normally checks the project after each change. Those checks can wait while it works on the prediction. When the computer finishes, it checks the latest waiting version first. We measure the delay as well as the number of changes that land.

The experiment starts switched off. The first permission allows one attempt lasting up to 65 minutes. A restart cannot grant another. Even if a computer stops responding, we keep its place reserved until we have evidence that the work ended. A successful check that was already recorded survives a restart. An unfinished prediction needs fresh evidence before it can count.

The team will compare the result with the faster computer working alone. One attempt can tell us whether the process works. We need more evidence before we can estimate a sustained improvement.
