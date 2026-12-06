# ELI16: the settings API can't pick the Antigravity program through a second name

The agent has a settings API that its own tools and sessions can call to change some settings. A few settings are too powerful for that, because they decide which program the agent actually runs. Those can only be changed in the settings file on the machine, which is something the person who owns the machine does. The protected list already covered the setting that picks each engine's program, including Antigravity's.

But the settings file accepts a second name for the Antigravity program: a short setting that the agent copies into the main one whenever the main one is empty. The protected list named only the main setting, not this second one. So anyone with the agent's API key could set the second name, and after the next restart every Antigravity session and job would run the program they chose instead of the real one.

Now the second name is on the protected list too. Setting it still works, but only by editing the settings file on the machine. Nothing the agent's own tools do today uses the API to set it, so nothing stops working.

The bigger fix is a new check that looks at every session setting the agent reads from its settings file. Each one must either be protected, or be listed as safe with a reason (for example "a number of sessions" or "an on/off switch"). A setting whose name says it holds a program, a folder or an address can never be listed as safe. So if someone adds another second name, or a new program setting, the check fails until it is protected.
