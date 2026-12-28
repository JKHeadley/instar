# Identify which tapped answer failed

## What Changed

Delayed notices identify the button and the time of the tap.

## What to Tell Your User

If the message offers another tap, you can retry with the buttons. You can also write your answer.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: compare the number of separate delayed failures with their delivery receipts in the same conversation. Report if none occurred. The trial used release 1.3.2905 with the three changed source files and a simulated Telegram service. The reviewer read the messages that reached the service. Two failed attempts on the same question, twenty seconds apart, produced two notices with sound enabled. Each named the button and the time of that tap. A failed attempt on a different question showed the correct label, including the special characters. After the session became available again, each retry delivered exactly one answer. No rejected answer arrived on its own.

The trial did not exercise a delay beyond five minutes, a configured time zone or a question whose buttons had left recent history. Those cases have automated tests. The trial cannot establish whether a particular phone plays a sound or whether the Telegram app accepts the buttons.
