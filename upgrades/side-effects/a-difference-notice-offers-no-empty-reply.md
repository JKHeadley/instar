# A notice about differing computers no longer offers replies that do nothing: side effects

**Change class:** correction — corrects: observed: on 26 December 2026, in the code, the notice about differing computers promised a repair for one reply and silence for another, and no message reached either action. — surface: the notice about differences between the computers of one agent.

Tier 1. Runtime file: src/monitoring/machineCoherenceEpisodeManager.ts, src/core/PostUpdateMigrator.ts, src/scaffold/templates.ts. Test file: tests/unit/machine-coherence-episode-manager.test.ts, tests/unit/machine-coherence-calm-narration.test.ts, tests/unit/PostUpdateMigrator-machineCoherence.test.ts.

- **Harm removed.** An agent that runs on several computers compares their versions and settings and reports differences. The notice ended with two offers: reply fix it, and the agent changes the setting; reply leave it, and it stops asking. Read on 26 December 2026 in the code: neither reply does that. In the topic for notices the first one gets the help text for an unknown command, the second counts as ordinary conversation. Nothing in the program connects a message with the proposal.
- **Smallest change.** Both offers go, and with them every sentence that promises an effect of a reply. The notice says what differs, on which computer, with which values and what it means, and ends with: Nothing was changed. If you want one of these changed, tell me which one and how, in your own words. The quieter form for a running update no longer announces a decision that never comes. The text from which agents learn about the notice says the same, also for agents already installed.
- **Left out on purpose.** When a notice is raised, how loud it is, how it closes, the comparison itself, the recorded proposal and its two actions in the program stay as they are. No setting and no permission changes.
- **Over-block and under-block.** It covers this one notice in its loud and its quiet form, and the instructions about it.
- **Failure.** If the instructions of an installed agent were changed by hand at this place, they stay as they are, and that agent may still mention the old replies. The notice itself is right in every case.
- **Does the server wait?** Nobody waits. Only words change.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** One chosen computer writes the notice for all computers of the agent, as before. It names the others by their given names.
- **External surfaces.** The notice in the topic for notices has a new title, Machine differences, lists the consequences as points and ends by saying that nothing was changed and that a change can be asked for in plain words.
- **Rollback.** Revert the commit. Instructions already replaced keep the new sentences, which remain true.

## Seen before

- **Searched:** what a typed reply to this notice really does, in the topic for notices and outside it.
- **Found:** the two actions exist in the program, but no message calls them. The same offers stood in the quiet notice and in the instructions every agent reads.
- **Changed:** the offers are taken out in all places; the facts stay.

## Constitution check

One completed run, 113 standards, four possible points, answered here; the first one changed the words of the notice.

- **Every warning has a path:** right. The notice named a difference and left the person without a way forward. The words were changed: it now says that a change can be asked for in the person's own words. An ordinary sentence in that conversation reaches a session; this was followed through the code. The two readers read the difference.
- **Who may see the settings:** nothing new is shown. The notice listed every differing setting with its values and the names of the computers before, in the same place and to the same people.
- **Proof on the real surface:** the words are proven by tests that build the real notice. A real notice comes only when computers really differ; the next one after the installation is read in the topic for notices.
- **Evidence and its limits:** the statement that no message reached the two actions is a reading of all callers in the code, and the record says so. No real reply was counted.

## Framework generality

A notice only promises what the program does.
