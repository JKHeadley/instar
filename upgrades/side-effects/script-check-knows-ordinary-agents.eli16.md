# The daily script check knows ordinary agents

An agent runs small scripts on a schedule. Once a day another part checks whether these scripts would notice trouble. It gives each script a broken answer on purpose and looks at what the script says. If a script says all is well although the answer was broken, a person is told.

One of these scripts passes on feedback. Only a few agents, the ones used for development, really do that work. On those a broken answer is a failure. On every other agent the script has nothing to do there, so it stops and says: skipped, could not read the status. That was decided on purpose.

The daily check did not know this difference. It expected a failure everywhere. So on every ordinary agent it raised a high alert, day after day, although the script had done the right thing. A false alarm that comes every day teaches people to look away.

It is like a fire drill in which the tester expects the same shout in every house, also in the one where everyone was told to leave quietly.

Now the check looks at the same setting as the script. On an ordinary agent it wants to see exactly this skip with exactly this reason. Any other reason, or a false all is well, still raises the alert. On a development agent nothing changes.

To undo the change, revert it.
