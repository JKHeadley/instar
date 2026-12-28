- **Harm:** every Claude session began by reading the descriptions of all skills, used or not. On a test agent that made the first request about 7,000 tokens larger, 11 percent.
- **Smallest change:** the settings name most skills "name-only". Eleven keep their description by the fixed list, and any of ours whose description sets a rule, today one: six of the eleven are for work that a session should think of by itself, and five have a description that forbids or warns. A description of an Instar skill that forbids something or says who may start it is never shortened away.
- **Left out on purpose:** removing any skill, a new page or setting of our own, and the skills of a marketplace plugin, which this setting does not cover.

# Side-Effects Review — Group: most skills stand in the list by name only

**Version / slug:** `group-most-skills-stand-in-the-list-by-name-only`

**Change class:** correction — corrects: observed: on 27 December 2026 the list of skills with all descriptions made the first request about 7,000 tokens larger than needed at the start of every Claude session of a test agent, used or not — surface: the start of every Claude Code session of an agent

## Summary of the change

Tier 1. listSkillsByNameOnce adds "skillOverrides" with "name-only" for a fixed list of the skills that Instar and Claude Code bring. The step that installs the skills calls it, in the updater and when an agent is made, because it reads what each skill says about itself. A mark in config.json tells "taken out by the owner" from "never written".

## Composition

The single member is upgrades/side-effects/most-skills-stand-in-the-list-by-name-only.md, with its plain record upgrades/side-effects/most-skills-stand-in-the-list-by-name-only.eli16.md and its release fragment upgrades/next/most-skills-stand-in-the-list-by-name-only.md.

## Decision-point inventory

None at run time. The list of eleven is fixed in the code; for the skills of Instar the program also looks for words like "never" or "only when" in the installed description and then leaves it whole.

## 1. Over-block

No skill is refused or removed.

## 2. Under-block

A skill of the owner under one of the names of INSTAR gets the entry once, because the folder alone does not tell whose it is. A new skill that is not in the list keeps its description until somebody adds it. The same is true of an own skill in the home folder under a name of Claude Code: only the folder of the agent is looked at. What the owner set for all projects in the settings of his home folder, also an "off", is outvoted by the settings of the agent. After a repair rebuilds a damaged settings file, the names are not written again.

## 3. Level-of-abstraction fit

Simplest sound route: the setting of Claude Code does exactly this. Shorter descriptions in every skill file would change many files and would not reach the skills that Claude Code brings.

## Framework generality

For claude-code only. An agent that runs only codex-cli is skipped, as the whole step is.

## 4. Signal and authority

No permission changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The updater writes its other settings first and installs missing skills; then this step reads the settings file again and adds one block. A typed /name works as before. Older versions of Claude Code that do not know the setting ignore it.

## 6. External surfaces

None. The setting belongs to Claude Code.

## 7. Multi-machine posture

Each machine has its own settings file and gets the names once with its own update.

## 8. Rollback cost

Revert the commit. The block stays in the settings of agents that have it; take it out there to see the descriptions again.

## Conclusion

Each start is lighter by the descriptions, and no skill is gone. Two pairs of fresh sessions of a test agent, same question, same minute: 62,763 tokens in the first request with all descriptions, 55,726 with this list, the same in both pairs. Before that, two fresh sessions side by side, with and without descriptions, opened the same right skill in eight tasks, one run each, one task asking by name.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. It runs once for each agent and ends with a mark; no loop, no schedule, no model call.

## Evidence pointers

tests/unit/skill-list-names.test.ts (new), tests/integration/install-agent-init.test.ts. Two pairs of fresh sessions of a test agent, same question, same minute: 62,763 tokens in the first request with all descriptions, 55,726 with this list, the same in both pairs. Before that, two fresh sessions side by side, with and without descriptions, opened the same right skill in eight tasks, one run each, one task asking by name.

## Seen before

- **Searched:** the settings an agent gets, the updater, and the settings Claude Code offers for this list.
- **Found:** nothing of ours wrote this setting before.
- **Differs:** first of its kind; it uses the setting that Claude Code has.

## Constitution check

One completed run, 113 standards, three possible points, all answered here.

- **Is a fixed list of descriptions enough? A skill with a name that says little could be overlooked.** True, and named under the limits. The list was read once from end to end: a skill whose description forbids or warns keeps it, and so does one that a session must think of by itself. For any other skill one word in the settings gives the description back. A choice made anew at each start would cost a model call at every start, which is what this change removes.
- **Must somebody remember to add a new skill?** Only to make it shorter. A new skill that is not in the list appears with its whole description, as today, so nothing is lost by forgetting. Shortening a skill by program without reading what its description forbids would be the worse fault.
- **The mark does not prove that the owner took the names out.** Right: it says "written once", and the text says so. After a repair of a damaged file the names are missing and are not written again. The agent then starts as it did before this change, with all descriptions; nothing else follows from it.

## Second-pass review

**Reviewer:** No Security Stalls, independent of the author.

**Verdict:** PASS on the code, on d45f857c; the three later lines in init.ts were read again and the pass holds on bca57b51 (7f884c4d). The first version went back with two points: a settings file that is a link would have become a copy, and three descriptions that forbid something would have been hidden. The next one went back with a third: for a new agent the names were written before the skills were there, so their descriptions could not be read. All three are repaired, each with a case.
