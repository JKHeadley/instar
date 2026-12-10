# ELI16 — The work-folder setup command works in the real places teams use it

## The problem in plain words

Yesterday Instar gained a command that sets up a hand-made work folder so its safety checks run before every save. Two teams switched to it on 9 December and each hit a problem on the first day. On the M5, running the command from inside a brand-new folder failed: the folder's check directory does not exist yet (the command is about to create it), and the command's repo check mistook "does not exist" for "points outside the repo". On the Laptop, the command checked the folder's packages with whatever version of Node happened to start it. That was a newer Node than the one the packages were built for, so the check failed, and the team had to start the command with the right Node by hand. The Laptop team's folder also sits outside the agent's home folder, so the command could not find the agent home unless they spelled it out in a setting.

## The fix

The repo check now treats a directory that does not exist yet by looking at the nearest folder above it that does exist. If that folder really is inside the repo, the check passes; if it is a link that leads somewhere else, the check still refuses. For Node, the command now uses the Node the repo has already recorded for its own checks, as long as that Node can actually run. A new option lets a person name the Node directly. If the package check still fails, the message says how to fix it and that the safety checks were not switched on. For the agent home, the command now also looks upward from the folder being set up and from where the Instar program itself is installed (which is inside the agent's home). Any home it finds still has to pass the same checks as before: it must be a known, registered agent.

## What changed and what didn't

Folders made by the normal create command are set up exactly as before; only the setup command for existing folders changes. Nothing is loosened: a hooks directory that points outside the repo is still refused, and an agent home that is not registered is still refused. Undoing the change is a plain revert. After it is installed, the two teams can drop the extra settings they added as a stopgap.
