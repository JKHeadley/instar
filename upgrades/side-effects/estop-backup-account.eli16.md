# The emergency-stop check's backup can finally run

## What happened

When someone sends the agent a message, a quick check asks whether it is an emergency stop request. A first model answers. When that model is unsure, or does not answer in time, a second model is asked as a backup.

The backup goes through the Codex door, and that door only runs a call that says which signed-in account to use. The stop check never said. So every backup call was refused before it started, and an unsure message got no answer at all. On 21 December that was 11 of 84 checked messages; on 17 December it was 19 of 87.

## What changes

The stop check now picks a signed-in Codex account the same way the device-limit check already does. It skips any account that is suspected or held for a device limit, and hands that account to the backup call. If no account is available, it still gives no answer, as before. Where the line between yes and no sits does not change. That is a separate decision.

## How we know it works

The tests run the backup against the real Codex provider with a stand-in program. Without an account the provider refuses before starting anything, which is the old behaviour. With a picked account, the program runs under that account's folder and its answer is used. Other tests check that suspected, held and non-Codex accounts are never picked, and that no backup call is made when nothing can be picked.
