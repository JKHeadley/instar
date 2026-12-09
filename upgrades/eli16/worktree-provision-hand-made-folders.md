# ELI16 — Hand-made work folders get their safety checks

## The problem in plain words

Before a change is saved, Instar runs a set of local checks (hooks) on it. Those checks only run in a work folder that was set up properly. The normal setup command does that. But agents often make work folders by hand, copying files from another folder to save time. Ten times between June and December, a hand-made folder ended up with no working checks: either the check files were missing, or they were copied in but git was never told to use them. Changes were saved with no checks at all, and nobody noticed until much later.

## The fix

There is now one command that sets up any existing work folder exactly like the normal setup command does: it tells git where the checks are, records which Node runs them, and makes sure the folder's packages actually load. It refuses a folder that borrows another folder's packages through a link, because that is how folders ended up with the wrong packages. The normal setup command also now fixes the "check files present but not used" case. The helper script that used to fall back to a hand-made folder now stops with a clear message instead.

## What changed and what didn't

Folders made the normal way are set up exactly as before. Nothing happens to existing folders until someone runs the new command on them. Undoing the change is a plain revert.
