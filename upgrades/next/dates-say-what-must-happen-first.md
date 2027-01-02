# Every agent is told to say what must happen first when it gives a date, and to hand on problems outside its role

## What Changed

The section Agent-speed deadlines has two more sentences: when you give a person a date, say what must happen first, and do the work now if nothing needs to happen first; and report problems outside your role, share only what recipients may see, and keep each problem on your list until someone agrees to take it. An existing agent gets them with the update.

## What to Tell Your User

When I give you a date, I also say what has to happen first. And when I see a problem that is not mine to solve, I pass it on and keep it on my list until someone takes it.

## Summary of New Capabilities

None. Two sentences are added to guidance that exists.

## Evidence

The text grows by 307 characters. The part of the instruction file that is always loaded is then 76,198 characters long, with 7,802 free below its limit. Without the change, two cases fail: an instruction file with the earlier wording does not get the two sentences, once for each kind of line end. With it, the file gets them, a second update changes nothing, and wording changed by the owner stays as it is, also when only one of the new sentences was changed or removed. To be looked at after the installation: the section in the instruction file of a running agent.
