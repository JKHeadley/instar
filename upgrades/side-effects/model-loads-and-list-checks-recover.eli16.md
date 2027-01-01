# A failed model load is tried again, and an unchanged list passes its check

**Change class:** correction — corrects: observed: After one failed load of the small search model every later search by meaning got the same old error until the server restarted, shown on 30 December 2026 by a test on the main branch.; The check of the saved list of abilities failed although nobody had changed the list, shown on 30 December 2026 by a test on the main branch. — surface: src/memory/EmbeddingProvider.ts, the search by meaning over conversations and memory and src/security/ManifestIntegrity.ts and the warning in the server log

These two small changes share no file and are tested together.

A lamp does not light once, and from then on nobody in the house touches the switch again until the next day. Now the next person who needs light tries the switch again. If it fails twice, people wait a minute between tries instead of flicking it all the time.

A clerk seals a list together with its blank lines, but the copy in the drawer has no blank lines. Each time the seal is compared it seems broken. Now the clerk drops the blank lines first and then seals, so an untouched list fits its seal and a changed one is noticed.

To undo both, revert the change.

## A failed load of the search model is tried again

Your agent can look for things by what they mean, not only by the exact words. For that it uses a small helper program, a model, which it has to load first.

Sometimes loading fails. Perhaps the network was gone for a moment. Until now the agent remembered this one failure for ever. Each time somebody asked for the helper, it said: I tried, it did not work. It never tried again until the whole server was started anew.

It is like a shop whose door was stuck one morning. Somebody hangs up a sign that says closed. The door is repaired an hour later, but nobody takes the sign down.

Now the sign comes down by itself. The next person who comes simply tries the door. If it is stuck a second time, we do not let everybody pull at it all day. It is tried once a minute, and only when somebody wants to come in.

While the helper is missing, you can still search with the exact words, as you could before.

To undo the change, revert it.

## The saved list of abilities passes its own check

Your agent keeps a list of the things it can do. Under the list it puts a kind of seal. Later it can look at the seal and see whether somebody changed the list.

But there was a small mistake. Some lines in the list were empty, like a form where nobody filled in the telephone number. When the agent made the seal, it counted the empty lines too. When it put the list away, it left them out to save space.

So the next time it looked, list and seal did not fit together. The agent wrote a warning into its diary: something is wrong here. Nothing was wrong. Nobody had touched the list.

A warning like that is worse than none, because after a while nobody listens to it.

Now the agent first writes the list the way it will be put away, and then makes the seal. An untouched list fits. If somebody changes even one line, it does not fit, and the warning comes, as it should.

To undo the change, revert it.
