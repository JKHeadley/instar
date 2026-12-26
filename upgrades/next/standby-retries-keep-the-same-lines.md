# Messages added during a retry reach the standby copy

## What Changed

If a standby received a copy but its reply was lost, the sender used to include newer messages in the retry. The standby could dismiss them as a repeat. The sender now retries the original lines and sends later ones separately.

## What to Tell Your User

There is nothing you need to do. A warning that a standby has been unreachable for a long time can still appear.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Compare each repeated batch with the first attempt and read the final lines in the receiving buffer. The reviewer counted 19 sends without an acknowledgment in about 23 hours of one server log. How many reached the other side is unknown. Six cases cover text added during a retry, a lost reply after the receiving buffer accepted the second batch, a capped batch, a rewritten history, a forced handoff and the version check on the following pass. The second batch matters because the receiver can treat a changed first batch as a restart. The risk came from reading the code. No missing message in use was confirmed.
