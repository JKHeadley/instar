- **Harm:** two finished features helped nobody, because every agent got them switched off. An agent that uses Codex stopped although its own task list was still open. An agent collected no ordinary corrections, and the weekly job that turns them into preferences was off by itself. An agent with Codex alone also named a stop hook whose file was never brought to it, so the hook could not run there at all. Seen in the code on 26 December 2026.
- **Smallest change:** both features are on in the shipped settings. An update turns task continuation on once, only where the whole block is still exactly the shipped one, and writes down that it did so. An agent with Codex alone gets the file of the stop hook. The weekly job is on for new agents and starts no session while learning is off.
- **Left out on purpose:** the limits of task continuation (4 hours and 40 turns), its riskier part "preparation carrier" (off), the watch over the agent’s own messages (off), the daily limit of learning, and every choice an owner made. Nothing leaves the machine by this change.

# Side-Effects Review — Group: codex task continuation and learning from corrections are on by default

**Version / slug:** `group-codex-task-continuation-and-learning-from-corrections-are-on-by-default`

**Change class:** correction — corrects: observed: on 26 December 2026 both finished features were written as "off" into the settings of every agent, and an agent with Codex alone named a stop hook whose file it did not have — surface: the settings of new and updated agents, the Codex stop hook and the weekly corrections job

## Summary of the change

ConfigDefaults.ts holds the shipped values. migrateConfigCodexTaskContinuation in PostUpdateMigrator.ts is the one step for installed agents and writes a dated note. installCodexHooks.ts brings the file and names the right path. withNewAgentFeatures writes both features at the first start.

## Composition

The single member is upgrades/side-effects/codex-task-continuation-and-learning-from-corrections-are-on-by-default.md, with its plain record upgrades/side-effects/codex-task-continuation-and-learning-from-corrections-are-on-by-default.eli16.md and its release fragment upgrades/next/codex-task-continuation-and-learning-from-corrections-are-on-by-default.md.

## Decision-point inventory

One: is this block still the shipped one? It is compared value by value. Any difference is a choice and stays.

## 1. Over-block

An agent may go on with a list that its owner thinks is finished. The limits end it, and so does a finished or removed list.

## 2. Under-block

The weekly job of an installed agent stays as it was, unless the learning setting was missing and nobody switched the job off.

## 3. Level-of-abstraction fit

Simplest sound route: the shipped defaults and the one update step, the places every other default uses.

## Framework generality

Task continuation is for agents that use Codex. Learning from corrections is the same for every engine.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Autonomous runs keep their own switch, and the hook leaves those sessions alone. Failure reports already used the same listener and the same daily limit, so learning adds no new kind of question to a model.

## 6. External surfaces

The guard page shows learning from corrections as off by design where an agent keeps it off. No page, button or question is added.

## 7. Multi-machine posture

Each machine updates its own settings file, as with every other setting. The hook continues only sessions of its own machine, and corrections are collected where they are heard. An owner who switches a feature off on an agent with several machines does it on each. Nothing is sent between machines by this change.

## 8. Rollback cost

Each feature has one setting: `autonomousSessions.codexTaskContinuation.enabled` and `monitoring.correctionLearning.enabled`. Set to false, it stays false over every later update. Reverting the commit changes no settings already written.

## Conclusion

New agents start with both features on. Installed agents with an untouched block get task continuation once. A written "off" for learning stays, and an agent with Codex alone has the hook it names. After the installation three things are read once: the setting and its note on an agent with Codex, whether the hook file stands where its line points, and the first weekly run of the job on a new agent.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Task continuation ends with the list, after 4 hours or after 40 turns, whichever comes first, also when the list is never finished. It does not start again by itself: a new list needs a session that is given work. Without an answer of the server the agent stops. The weekly job keeps its schedule and the ordinary limits of the scheduler.

## Evidence pointers

tests/unit/defaults-on-codex-continuation-and-corrections.test.ts, tests/unit/PostUpdateMigrator-codexHooks.test.ts, tests/unit/ConfigDefaults.test.ts, tests/unit/init-claude-gating.test.ts, tests/unit/lint-dev-agent-dark-gate.test.ts, tests/integration/preferences-routes.test.ts, tests/e2e/codex-only-continuation-alive.test.ts. After the installation three things are read once: the setting and its note on an agent with Codex, whether the hook file stands where its line points, and the first weekly run of the job on a new agent.

## Seen before

- **Searched:** every place that writes, reads, lists or reports the two settings, the ways a hook gets to an agent, the job installer, open pull requests and waiting changes.
- **Limit:** an owner who wrote only "off" by hand, and changed nothing else in that block, cannot be told apart from the shipped "off". There the update turns task continuation on, once. After that an "off" stays.
- **Limit:** for learning from corrections a written "off" always stays. Agents that got it from an earlier version keep it off until somebody switches it on. New agents, and agents where the setting is missing, get it on.
- **Found:** the first start wrote neither feature into the settings, so a new agent would have had them only after its next update. It writes them now.
- **Found:** the guard list would have called a kept "off" a fault. It is now shown as off by design.
- **Differs:** nothing found.

## Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named 6 points; all are answered here.

- **Verify the State, Not Its Symbol:** true, and said first in the release note: an "off" written by hand looks exactly like the shipped one if nothing else in the block differs. Every sign that can be told apart counts as a choice: a changed or added value, a hold, an opt-out. The update acts once and writes a note, so an "off" after it stays for good.
- **Migration Parity:** on purpose not for learning. An installed agent has a written "off" that may be a choice, and learning changes how an agent behaves towards its owner. The limit stands in the record and in the release note, with the name of the setting.
- **Judgment Within Floors, 4 hours and 40 turns:** these limits exist already and are not changed here. They are a bound on work without a person, not a judgment about the task. The list stays as it is and the next session finds it.
- **Judgment Within Floors, daily limit of learning:** also unchanged. A correction beyond it is not learned on that day; the agent still hears and follows it in the conversation.
- **Always a Multi-Machine Entity:** settings belong to each machine, as for every feature of this kind. The hook continues only sessions of its own machine. The record now says what that means for an owner with several machines.
- **Capacity Safety:** a list that is never finished ends after 4 hours or 40 turns, whichever comes first. The hook acts only when a running session stops; it starts none. Without an answer of the server the session stops. The record now says so.

## Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** PASS on the code

- Read on 26 December 2026, on head 8c3b9124, the whole difference and the tests. The update step compares the whole block, writes its note, and leaves every changed block alone. The first start writes the same note, so an "off" before the first update stays.
- Asked for in the first reading: a proof that one file under .claude does not turn an agent with Codex alone into one with Claude. It is in, as a case with a second full update.
- Asked for: the check in front of the weekly job is run against the real route, with learning on and off. It is in.
- The weekly job follows only a missing setting and a job nobody touched.
- Confirmed on the final head c44cf974 on the same day: only three lines in design documents were added or corrected, because the plain overviews still said the features start switched off. Code and tests are the same.
