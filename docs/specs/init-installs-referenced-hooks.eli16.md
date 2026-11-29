# ELI16: new agents get every safety hook their settings point at

When someone sets up a brand-new agent, setup writes a settings file that lists a set of small helper programs, called hooks, that the agent runs before and after each action. Four of those helpers were listed in the settings but never actually copied onto the machine during setup. They were only copied later, the first time the agent updated itself.

Until that first update, every tool call and every stop made the agent try to run a program that was not there, which produced a "module not found" error each time. The errors did not block work, but they were noisy, and they made a fresh install look broken.

This change makes setup copy those four helpers at the same moment it writes the settings. It uses the exact same content the update path already uses, so nothing about how the helpers behave changes, and agents that already exist are not affected.

To make sure this cannot quietly come back, there is a new test. It runs a real setup in a temporary folder, reads the settings file, and checks that every helper the settings mention is really on disk. The test fails on the old code, with all four missing, and passes on the new code.

The risk is small: the helpers are already installed on every existing agent by the update path. One of them is off unless a development setting is on, and another only does anything while a specific scanning job is running, so on a normal fresh agent they stay quiet. Undoing the change restores the old behaviour.
