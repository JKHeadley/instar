# Guided setup says plainly that it cannot set up Grok Build or Pi yet

Guided setup asks you a few questions and then prepares your agent. You can tell it which program the agent should use.

Two of the programs, Grok Build and Pi, it cannot set up yet. But it did not say so. It said that the program was not found and should be installed. That was wrong. You could have it installed and still read the same thing, because guided setup never looked for it. Whoever believed the message installed the program again and stood in the same place.

Now guided setup says the truth in one sentence: "Guided setup isn't available for Grok Build yet." For Pi it says the same with that name. Then it stops, before it checks or installs anything.

Nothing changes for the other programs. And the other commands that accept Grok Build or Pi are not changed. If you are willing to use another provider, the command instar install offers Claude and ChatGPT.

The command still ends with an error, so a script that calls it notices that nothing was set up.

To undo the change, revert it.
