# Recheck Telegram access before starting a session

An owner’s Telegram conversation came back with limited access after a restart. The previous check of who could read the group had expired. The Telegram request Instar used could also leave out other bots in the list of administrators, making the group appear to have more human readers than it did.

The change asks Telegram to include administrator bots and removes verified service administrator bots from the estimate. Before a Telegram restart starts with reduced access, Instar checks again if the previous evidence has expired. It can restore ordinary access when the verified owner is the sole reader according to a clean count. When Instar starts a session with limited access, it tries to say so before sending the first prompt. The first reply can proceed even if the notice is delayed or fails.

The change also checks groups the owner has marked private. If Telegram reports more than one possible human reader, the group goes back to limited access and the old wider session closes. A later failed check cannot undo that decision. The owner's setting remains on file, and a clean result that verifies the owner can restore its effect.

Review should verify all four outcomes with made-up people and bots. A separate investigation will look at how to obtain a complete roster and bind old conversation transcripts to the audience they originally served.
