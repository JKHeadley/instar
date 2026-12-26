# Two checks of the agent sign in with the real key again

Your agent uses small helper programs, called hooks. They run beside its work and report to the agent's own server. To do that they show a key, like a badge at a door.

Some time ago the key was moved from a plain settings file to a safer place. In the settings file only a note was left: the key is elsewhere. Most helpers learned to look in the right place. Two did not. They showed the note instead of the badge, and the server turned them away, again and again.

Nothing broke that a person would have seen. But the server had to answer all of these requests for nothing, and what the helpers wanted to report never arrived.

Now both helpers use the key their session already has. If they have no key at all, they do not knock in the first place.

One more thing had to be settled. When the first helper is let in, the server gives it a short note to put into the session, as proof that it is really there. Reading that proof can take some minutes. Without a limit the same note would be put in at every step until then. So the server gives out the same note at most once in ten minutes.

To undo the change, revert it.
