# Outside-model reviews that actually run (plain-language overview)

## What this is

Echo is the agent that develops instar; it runs on several Macs, the main one being the Mac Studio. Before Echo builds anything from a design, the design is reviewed by six of its own reviewers and, as a check from outside its own family, by a GPT model through the Codex command-line tool (and, when available, Google's Gemini). When the review is finished, the design is stamped with a "convergence tag" that records what reviewed it. That outside read is the one that catches blind spots the Claude reviewers share.

For the whole of 28 November it never ran, and the reports could only say "degraded: error". It took an afternoon to find out why: the review script loads whichever copy of Echo's code it finds first, and on the Studio it found an old build sitting in the source folder instead of the installed, current one. That old build asked Codex for a model the account no longer allows. Codex said so plainly, but the script threw the message away and reported a generic error. Meanwhile the script kept telling us the reviewer was "available", because it only checked that the program and the login existed.

## What changes

1. **Load the newest code.** When more than one copy of Echo's code is present, the script picks the newest one and says which it chose, and which it skipped.
2. **Keep the reason.** When the outside tool fails, the report now names the kind of failure (a refused model and which one, a retired client, a missing program, a timeout) from a fixed set of phrases, instead of "error". It never copies the tool's raw text into the report, so nothing private can leak that way.
3. **Try the next model once.** If Codex refuses the model, the script tries the next one down once, says so, and only then gives up.
4. **A dead reviewer is named, not hidden.** If a reviewer refuses outright or has been retired by its vendor, the script records that outcome and shows it as inactive with the reason, instead of "available", and skips the dead call for the rest of that review. It does not change the rule that an outside review is mandatory: the report still shows the warning, so nobody can quietly skip the outside read by having it fail. The mark is set only when every model the account could use was refused, not when one chosen model was. Asking for that reviewer by name always tries it again, and one success clears the mark. The review rules get one clarifying line so that this honest "it refused, and here is why" is not mistaken for someone switching a reviewer off to dodge it.
5. **A command-line switch** lets the person running a review pick the Codex model (`sol` or `astra`) without editing the script.

## What does not change

The default model list, the review rules, the convergence tag itself, and the Studio's old build (Machine Stewardship, the part of Echo that looks after the machines, owns that folder; the script just stops preferring it).

## Why it matters

Every design converged this week carried a warning that no outside model had read it. With these fixes the next design gets a real outside read, and when one fails again the report names the real cause the first time.
