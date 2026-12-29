# Long documents take less time to rebuild

## What Changed

Check the earliest remaining change from each stream and select the first eligible one in the existing tie order.

## What to Tell Your User

A long document can open faster because the server does less work to reconstruct its history. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In a comparison on copied data the longest document took 4.9 milliseconds to rebuild at the median, down from 101.7 milliseconds. A separate comparison of six thousand generated histories found identical order. Ordering a long history compared each change with other changes repeatedly and could delay unrelated requests.
