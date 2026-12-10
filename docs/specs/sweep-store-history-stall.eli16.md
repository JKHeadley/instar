# Sweep, message store and job history stall fixes (car 7), in plain words

Three more places stopped Echo's server while they worked. When an autonomous run said it was done, Echo checked every git worktree for unfinished work, one git command after another, and on a machine with about 480 worktrees that took the full 10-second budget with the server frozen. When anything asked for message statistics, Echo opened and read thousands of message files in one go, and every 6 hours it checked the age of almost 49,000 archived files the same way. Job history rebuilt a list of over 100,000 runs on every read.

Now the git checks and file reads let the server keep answering while they run, and job history reuses its list until a new run is added. Results are the same. Undoing the commit restores the old behaviour.
