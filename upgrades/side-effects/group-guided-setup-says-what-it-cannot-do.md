- **Harm:** whoever asks guided setup for Grok Build or Pi is told that the program was not found and should be installed, even when it is there. Installing it again changes nothing. Before that answer, setup may also check and install other things that it then does not need.
- **Smallest change:** for these two programs guided setup says one sentence, "Guided setup isn't available for Grok Build yet." or the same for Pi, and stops. It checks and installs nothing before.
- **Left out on purpose:** guided setup is not built for the two programs here. The other commands that accept these two names are not changed. This change does not claim that they finish a setup: the init command records the choice and does not show that the program is signed in. Whoever is willing to use another provider can run instar install, which offers Claude and ChatGPT.

# Side-Effects Review — Group: guided setup says plainly that it cannot set up Grok Build or Pi yet

**Version / slug:** `group-guided-setup-says-what-it-cannot-do`

**Change class:** correction — corrects: observed: on 27 December 2026 the code on main was read and says that Grok Build or Pi was not found, also when the program is installed, because guided setup never looks for the two — surface: the command instar setup with an explicit program

## Summary of the change

runSetup answers the two choices first and ends with exit code 1. The name comes from the shared list of programs.

## Composition

The single member is upgrades/side-effects/guided-setup-says-what-it-cannot-do.md, with its plain record upgrades/side-effects/guided-setup-says-what-it-cannot-do.eli16.md and its release fragment upgrades/next/guided-setup-says-what-it-cannot-do.md.

## Decision-point inventory

None. Two fixed names are compared; no text is interpreted and no model is asked.

## 1. Over-block

None. Both choices ended with an error before, too; only the reason was wrong.

## 2. Under-block

When guided setup learns one of the two programs one day, this sentence has to go. The four cases would then turn red and say so.

## 3. Level-of-abstraction fit

Simplest sound route: the start of guided setup, before it checks or installs anything.

## Framework generality

Guided setup for claude-code, codex-cli, gemini-cli and antigravity-cli is the same as before. Only grok-build and pi-cli get the new sentence, and their names come from the shared list of programs.

## 4. Signal and authority

None. It ends a command that could not succeed. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The normal setup without guided questions does not pass this place.

## 6. External surfaces

One sentence in the terminal, only for these two choices.

## 7. Multi-machine posture

The command runs on the machine where someone types it. Nothing is stored or shared.

## 8. Rollback cost

Revert the commit. No stored data changes.

## Conclusion

Guided setup no longer sends anybody off to install a program that is already there. The wrong answer was found by reading the code of the command. How often somebody got it was not counted.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing grows and nothing repeats.

## Evidence pointers

tests/unit/guided-setup-unavailable.test.ts. The wrong answer was found by reading the code of the command. How often somebody got it was not counted.

## Seen before

- **Searched:** the setup command, the check for installed programs, and its callers.
- **Found:** the check can name both programs, but guided setup gives it no path for either of them, so the answer was always "not found".
- **Not a repeat:** main still gives the wrong answer; all four new cases fail there.
- **Honest limit:** shown with made-up installed and missing programs, not with the real ones.

## Constitution check

One completed run on 27 December 2026 at 10:56 Pacific, 113 standards, three possible points:

- **Framework-Agnostic, and Framework-Optimizing:** the two programs could not finish guided setup before this change either. The change adds no new difference between programs; it only replaces a wrong reason with the right one. The names come from the shared list of programs.
- **Live-User-Channel Proof Before Done:** right that no real terminal run was made. The four cases call the real setup function and check the exact sentence, the error exit, and that nothing is checked, installed or started before. The papers say so under "Honest limit".
- **Every Warning Has a Path:** considered and kept as it is, by the session that owns setup for new people. The only command that could be named, instar init, is not an equal way to finish: without a project name it writes into the current folder, it reads the check for the Claude program even for these two, and it records the chosen program without showing that it is signed in or that a session works. Naming it would send people into a second dead end. For whoever is willing to use another provider, instar install offers Claude and ChatGPT.

## Second-pass review

**Reviewer:** Ladder Operations, a session that wrote neither the change nor this record, read the code on 27 December 2026.

**Verdict:** PASS

1. The sentence and the stop come before every check and every installation, and only for the two named programs.
2. The four planned cases fail without the change.
