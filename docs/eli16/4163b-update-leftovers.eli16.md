# #4163 part B: cleaning up after interrupted updates, and speaking up when updates keep failing (ELI16)

When Instar updates itself, it first builds the new version in a separate folder next to the running one. If the update is interrupted (the machine restarts, the process crashes, or the disk fills up), that folder stays behind. Nothing ever cleaned it up, so each interruption quietly left a whole copy of Instar on the disk.

Now Disk Steward, the part that already cleans known leftovers, also removes these folders. It is careful: it only touches folders named exactly the way the updater names them, only if nothing in them changed for six hours, never while any update is running, and never if the machine's current install is missing (because then a leftover might be the one copy that startup recovery needs). Anything it is unsure about, it leaves alone.

The second part: when an update fails, the agent already says so in the updates topic. But if updates keep failing, that message just repeats and is easy to miss. Now the third failure in a row also raises one alert, which says the machine is still running fine but is not getting updates. A successful update resets the count.
