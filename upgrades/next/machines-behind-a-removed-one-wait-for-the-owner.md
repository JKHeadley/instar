# When you remove a machine, the machines known only through it wait for your answer

## What Changed

When the owner removes a machine, every machine known here only through it is paused in the same write, also over several steps. Nothing on it is deleted. The Machines page and Needs you ask "Keep ...?" with two buttons. The answer needs the PIN and counts only for the machine, the key and the removal that were shown; anything else changes nothing. Keep and a direct pairing answer for one machine alone. A swap of an old machine for a new one pauses nobody. When the key of a waiting machine cannot be read, the page says so and offers no answer.

## What to Tell Your User

If you remove a machine for good, the machines your agent knew only through it are paused, and you are asked for each one whether it stays.

## Summary of New Capabilities

None. This is a correction.

## Evidence

No timer and no request to another machine is added. Who waits is worked out from two local files whenever the list of machines is read. 31 cases fail on the code before the change, exactly the ones that were planned, all with invented machines. 15 of them fail on their assertion and are the proof; 16 cannot run without the change and are no proof of the old fault. They hold both sides: a chain of three waits and a machine paired here directly does not; a swap pauses nobody; an older copy of the list, a restart and a damaged record do not undo a hold; pairing the removed machine again answers nothing about the others; an answer for another key, another removal or a machine that no longer waits changes nothing; no answer counts while the key cannot be read. One case goes through a running server with the PIN.
