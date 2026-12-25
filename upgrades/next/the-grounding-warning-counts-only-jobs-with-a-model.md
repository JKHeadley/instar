# The grounding warning names only jobs that start a model

## What Changed

The start of the server now warns about missing grounding only for jobs that start a model. The number in that warning can fall a lot because scripts are no longer counted; no job was changed.

## What to Tell Your User

Nothing. If you compare the number in the "Grounding audit" line with an older log, scripts are no longer in it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Counted on 25 December 2026 with the real loader of both versions on one live job list, read only: before, direct scripts were most of the named jobs; after, only the jobs that start a model session remain. Nobody grounded the others; they are no longer counted. The same jobs load, and the other lines of the loader are the same. Two new cases fail without the change: a mixed list names only the skill and the prompt, not the script; and a list with only a script gives no warning. A third case holds what must not move: a malformed grounding on a script is still refused, and so is a job that does not say its kind. The four old cases of this warning pass before and after.
