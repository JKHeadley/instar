# Side-Effects Review — The soul.md service that never ran is removed; the file stays

**Version / slug:** `group-soul-md-service-removed`

**Change class:** correction — corrects: observed: every address under /identity/soul answered 404 on every agent, six reports, the last received on 23 December 2026 — surface: /identity/soul

## Three questions

1. **Harm removed, and how often:** six bug reports from agents, the last received on 23 December 2026: every address under /identity/soul answers 404. Seen again on 25 December 2026, three addresses tried, three times 404. Nothing in the program ever created the service behind them, while the nightly identity review, the skill /reflect and CLAUDE.md send agents there. Three of the five checks of the nightly review therefore never ran, and it still ended as a success.
2. **Smallest change:** the service, its addresses and the sentences that send agents there go. The file soul.md stays, and /reflect edits it directly. One update step takes the shipped sentences out of existing installations.
3. **Left out on purpose:** starting the service instead. That was drafted first and withdrawn: a waiting change would have had no page on which the owner can decide, and a warning about an edit from outside would have come back every night without a proper way to end it. Also left out: old copies of the nightly job in jobs.json, because the shipped job wins over them and is renewed at every update.

## What is known and what is inferred

- Known: soul.md, its first snapshot and any stored record stay on disk and are not touched.
- Known: GET /identity answers in the same form as before, with soul: null and soulEnabled: false, which is what every agent has always received.
- Known: a step of /reflect that an agent changed itself, down to the payload or the drift line, does not match the shipped text and stays, even if it still calls an old address; it then gets the same 404 as before.
- Known: the rule that an agent at the level supervised may not change its core values alone goes with the service. It was never in force, because the service never ran.
- Known: after a revert the old sentences come back only for new installations; an updated skill keeps the direct edit, which works in both versions.
- Inferred: the load does not change in a way that can be measured.

## What changes

- `src/core/SoulManager.ts` and its types: removed.
- `src/server/routes.ts`, `src/server/AgentServer.ts`: the seven addresses and the hint at a new learning are removed; GET /identity keeps its form.
- `src/commands/init.ts`, `src/scaffold/templates.ts`, `src/scaffold/templates/jobs/instar/identity-review.md`: the skill, the CLAUDE.md line and the nightly job no longer name the service.
- `src/core/PostUpdateMigrator.ts`: one step for existing installations; the step that wrote a setting nobody read is gone.
- `src/server/memorySessionGuard.ts`: the permission for a removed address is gone.
- Documents and tests: the addresses are taken out; one new test file; the test file of the removed class goes with it.

## 1. Over-block

A skill text that differs from the shipped one only in its port, in which of the three shipped headers it carries, or in the escaping of its fences counts as shipped and is updated.

## 2. Under-block

A sentence that was reworded by hand is not recognised and stays.

## 3. Level-of-abstraction fit

At the source: the part that never ran and the sentences that point to it. No replacement is built.

## 4. Signal vs authority compliance

No permission is widened. An agent could always edit soul.md as a file, and that is what every agent has done until today.

## 4b. Judgment-point check

No judgment: the update step compares fixed shipped text.

## 5. Interactions

The step runs in the update beside the other skill steps. It writes only the three copies of /reflect and the instruction files, and it keeps the checksum line of an untouched copy true, so that the later comparison of the copies does not see a local edit.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

An agent that wants to think about its values now gets an instruction that works.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: Required outcome: no shipped instruction leads to an address that does not answer, and no check only seems to run. Starting the service was the wider way and is out for the two reasons above. Failure prevented: a nightly review that reports success without having looked. Guard: the new test updates both older versions of the skill to exactly the text shipped today and checks that soul.md is unchanged.

## 7. Multi-machine posture
machine-local BY DESIGN: Each machine updates its own copies of the skill and the instruction files, because each machine carries its own installed files; the step gives the same result everywhere and may run any number of times. soul.md travels between the machines as before.

## Team posture
Who may see: GET /identity answers with the same content behind the same access key; soul.md has no address of its own, and never had one that answered. Who may act: a person or agent with access to the folder can edit the file, as before; nobody gets a new right.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** open pull requests, the history of the class and its addresses, the bug reports, and every file that names the service
- **Found:** six bug reports, five of which name the cause; no earlier repair
- **Differs:** the last report proposed a further sentence in the nightly job; this takes the sentences and their cause away.

## Constitution check

25 December 2026, 03:43 PT: one run, completed, 112 standards, five points. (1) The update step could replace a locally changed payload: right, and repaired after the run; it now matches only the exact shipped text, and the test has the case. (2) GET /identity says soulEnabled: false beside an existing soul.md: that is the answer every agent has always received; the field speaks about the removed service and is kept so that no reader of the address breaks. (3) A person with access to the folder can change the values: unchanged, and true of every file of an agent; no new right is given. (4) Checks for drift and foreign edits go: they never ran, so nothing that protected an agent is lost. (5) The new way of writing is not exercised by a test: it is an ordinary edit of a file; what is tested is that the instruction arrives in both older versions and that the nightly review no longer calls an address that does not answer.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-25.
