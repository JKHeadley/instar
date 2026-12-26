# Rebuilding a message review on the same computer

A message alone cannot explain why the reviewer held it. The reviewer may also have seen a quoted reply, a recent exchange, a waiting request or evidence from another computer. Even a phrase like “five minutes ago” changes if we look it up later.

On development agents the existing decision log now saves the parts of the prompt exactly as the reviewer saw them, including the wording of the rules added for that check. It saves only the displayed portions of mixed conversations and other evidence. It does not fetch anything again. The live decision still uses the original prompt.

Before writing a copy, the recorder screens it for credentials. It withholds the copy if screening fails or the parts exceed 40,000 bytes before or after screening. The ordinary decision still stands. The separate option to keep the draft alone works independently.

The copy stays on this computer. The report leaves it out, and backup and synchronization skip the log. Deleting a message does not delete its copy in a review. That copy can remain until the log’s regular cleanup, which keeps 14 days by default. Set `toneGate.replayInput.enabled` to false to turn off future captures. Other agents never enable this capture.

After a build, run `node scripts/evaluation/tone_gate_replay_counts.mjs` from the agent folder to see counts only. A rebuilt prompt must match the saved fingerprint of the screened copy. It counts as exact only if it also matches the original. A screened copy that differs counts separately. An incomplete record or a change to the common wording that prevents a match cannot count as a successful replay. This check sends nothing and asks no model to judge the message again.
