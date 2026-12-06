# Two instructions stop sending you nowhere

## What this is

Instar gives its agents written instructions. The One Decision Card audit on 2 December 2026 found two that set up a question you could never actually answer.

**The safety guard for risky commands.** When the agent tries something risky, such as wiping uncommitted work or deleting a database table, a guard stops it. The guard then told the agent: ask the user whether to go ahead, and run it once they say yes. Nothing was listening for that yes. If you said yes, the agent tried again and was stopped again. So you were asked a question whose answer did nothing.

**Arming the runaway-process stopper.** Instar can watch for a stuck program eating the computer's processor and, once switched on, stop it. The agent's instructions said to send you to the dashboard to switch it on. There is no such page on the dashboard.

## What changes

- The guard still blocks exactly the same commands, in exactly the same way. Only its message changes. It now tells the agent the truth: your yes cannot lift this block. It must not get the same damage done some other way, such as a different command, a script, splitting the job into pieces, or switching the guard off. It may only take a route that destroys nothing; otherwise it stops and tells you plainly what is blocked and why. It still must never ask you to run the command yourself.
- The same old instruction also sat in a safety note every agent reads, and in the copy a brand-new agent starts with. Both are corrected too.
- The stopper instructions now say there is no screen to switch it on yet, so it stays watching, and still forbid asking for your PIN in a chat.
- Agents that are already installed get both corrections on their next update.

## What stays the same

Nothing that was blocked becomes allowed. No setting, permission or safety level changes. The tests run all three copies of the guard, including the one a brand-new agent gets, and check that the risky commands are still stopped.

## What is still missing

Both of these still lack a real way for you to say yes when you mean it. That way is the shared decision card the One Decision Card project builds next: one card, with a proper identity check such as Face ID, that allows exactly one blocked action. The Identity and Security project decides how strong that check must be. Until then, an honest "this cannot be done from here" replaces a question that went nowhere.

## Why this one gets a fuller review

These two corrections change files that update every installed agent. Changes there always get the fuller review, even when they are small, after an earlier small change in that area hid a real fault.

## What you need to decide

Nothing. This is a wording correction inside an approved project.
