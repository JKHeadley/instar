# A notice says which criticism it means, the command guard reads folder names correctly, and five checks are announced for retirement

**Change class:** correction — corrects: observed: on 25 December 2026 one server held 41 such notices, none closed by the program, 10 of them expired by age; between 21 and 25 December 2026 the command guard refused three clean-up commands on named folders whose names begin with a dot; five optional checks are planned to go, and nobody outside the project had been told — surface: the notice about a criticism that is not repaired and the command guard, removal of folders and the release notes

These three small changes share no file and are tested together.

When you criticise your agent, the program records it and looks for the cause. After the last attempt a notice appeared that did not say what it was about, and after 14 days it went away although nothing was repaired. Now it names the criticism in one line, stays until the repair is proven, and then closes by itself.

An agent clears away folders it made for its own work, and a guard looks at each command first. When a command also started another program, the guard took every folder whose name begins with a dot for the folder the agent works in, and refused. Now it reads each name that is written out in full. Five folders that hold what cannot be made again are protected as a whole wherever they lie.

Five optional checks are planned to go. This notice tells everyone which ones and gives at least seven full days to answer. Nothing is switched off by this release. If you use one of them, tell your agent; that pauses the removal of this one check.

To undo all three, revert the change.

## The notice about an unrepaired criticism says which one

When you tell your agent that it did something wrong, the program records it as a case and looks for the cause, up to three times. When the last attempt begins, it puts a notice on the list of open things.

That notice had two faults. It always said the same sentence, "A failure investigation has reached its last automatic attempt", and did not say which criticism it was about. And after 14 days it disappeared by itself, although the fault behind it was not repaired.

On 25 December 2026 we counted on one server: 41 such notices since 4 December. Ten had disappeared by age. Thirty-one stood there with the same words, and nobody could tell them apart.

Now the notice says in one line what you criticised. If the same thing happens again, only the newest notice is kept. It stays on the list for as long as the case is not repaired. When the repair is proven, by repeating what went wrong and by checking that something allowed still works, the notice closes by itself.

The rule behind it also helps other notices: if the part of the program that raised a notice says that the matter is still open, the notice no longer goes away because of its age.

What does not change: how often a cause is looked for, who may see the list, and that you can close any notice yourself.

## A named folder that begins with a dot is not the current folder

Change class: correction — corrects: observed: between 21 and 25 December the command guard refused three clean-up commands on named folders, because the names began with a dot and the same command also started another program — surface: command guard, removal of folders

An agent session often clears away folders it made for its own work. A guard looks at every command before it runs. It must make sure that nobody deletes the folder the agent works in, or everything above it. In a command, the current folder is written as a single dot.

Many ordinary folders have names that begin with a dot. The guard reads a simple command correctly and lets it through. But when the command also started another program, for example a script that waits for a calm moment, the guard became careful and only searched the text for the delete command followed by a dot. Then `.side-x` looked the same as the current folder, and the command was refused. The left-over folders stayed on the disk.

Now the guard also reads the names in such a command one by one, as long as each is written out in full. A star, a variable or a step upwards is still refused, as before.

Five folders hold what cannot be made again: the history of a project, the agent itself, its settings, the keys and the settings of other programs. Until now the guard protected three of them, and only when they lay directly in the current folder. Now all five are protected as whole folders, wherever they lie. A single folder inside one of them can still be removed.

## Five optional checks are announced for retirement

This update gives advance warning about five optional features. Everything keeps working while people have time to respond. For example, you may have a script that reads a log to see whether your agent keeps asking for permission you already gave it. You could lose that information if the log disappeared. Tell your agent what depends on the log and ask it to pass the example to Instar through feedback.

The same applies if you depend on a warning about Gemini delays, automatic sleep for an idle server, a warning about a session losing its login, or a review of a running session against your priorities. Say which one matters and what would go wrong without it. That pauses the change for that feature. Each of the other four gets its own decision.

The notice gives everyone at least seven full days from publication. January 2, 2027 is the earliest possible date. If publication comes later, the full week still applies. You can leave your settings alone. This update changes no permission rules, retries or sign-in recovery. It removes no files and saves no test time.
