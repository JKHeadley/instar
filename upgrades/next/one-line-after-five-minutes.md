# Whoever waits five minutes for an answer gets one line

## What Changed

Whoever waits five minutes for an answer and has seen nothing gets one line that says so.

## What to Tell Your User

If your agent has not answered after five minutes and you have seen nothing else, you get one line saying so. You do not have to do anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at one day after the installation: how many people waited longer than five minutes without any line, before and after; and whether anybody got the same line twice. Fourteen cases fail without the repair and pass with it. Four of them show the fault itself on the old code: a waiting person hears nothing at five minutes while a sign-in check hangs, and the tries after a failed send come too rarely, in three cases. The other ten call the two functions that this change adds, so they cannot pass without it. Among these, the cases whose names begin with nothing (the answer came at 4:59, a standby line is out, another machine leads the conversation) guard the new line against speaking too often; they do not show a fault of the old code. The rest hold: one line for two messages in a row, five failed sends and then one that gets out give one line, an unknown outcome is not sent again and the phone is told, a restart reads the outcome first, and a slow send is waited for. All sends in the tests go to stand-ins; no real conversation was used.
