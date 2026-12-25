- **Harm:** the daily check of the job scripts raises a high alert on every ordinary agent, although nothing is wrong. It shows the feedback script a broken server answer and always expects the run to end as failed. On an ordinary agent that script ends as skipped, on purpose. Three reports came in on 22 and 23 December 2026.
- **Smallest change:** the check has one entry for this script. It reads the same setting as the script itself. On an ordinary agent it requires exactly the skip with its reason, on a development agent the failure as before.
- **Left out on purpose:** the script itself, the server, and the checks of all other scripts.

# Side-Effects Review — Group: the daily script check knows ordinary agents

**Version / slug:** `group-script-check-knows-ordinary-agents`

**Change class:** correction — corrects: observed: on 2026-12-22 and 2026-12-23 three reports (ab2b6af6, 5575b1b9, 127b51f5) say that the daily script check raises a high alert on ordinary agents although the feedback script behaved as it should — surface: src/scheduler/ScriptCanaryRunner.ts

## Summary of the change

The daily script check expects from the feedback script what that script promises on this kind of agent. Tier 1, one table entry in one runtime file.

## Composition

The single member is upgrades/side-effects/script-check-knows-ordinary-agents.md, with its plain record upgrades/side-effects/script-check-knows-ordinary-agents.eli16.md and its release fragment upgrades/next/script-check-knows-ordinary-agents.md.

## Decision-point inventory

One added: whether this agent is a development agent, read from the same setting and with the same strict comparison as in the script.

## 1. Over-block

None. The check never blocks a job.

## 2. Under-block

None. On an ordinary agent only the exact skip reason passes; any other outcome raises the alert.

## 3. Level-of-abstraction fit

Simplest sound route: the table in this file is the place where the check records what each script promises. Changing the script instead would turn a deliberate skip into a failure on every ordinary agent.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: it concerns a check of job scripts and no session program.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The entry reads the settings file when the check runs, once a day. The alert, its wording and its way to the person are unchanged.

## 6. External surfaces

None.

## 7. Multi-machine posture

Each machine checks its own scripts and reads its own settings, as before. Nothing is sent to another machine.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The false alarm ends on ordinary agents and the check stays strict. That no such report comes from a version with this change is checked after the release. Three reports (ab2b6af6, 5575b1b9 and 127b51f5), received on 22 December 2026 at 05:06 and 18:03 and on 23 December at 16:03 Pacific.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; a repeated false alert falls away.

## Evidence pointers

tests/unit/ScriptCanaryRunner.test.ts, and the three reports.

## Seen before

- **Searched:** the history of src/scheduler/ScriptCanaryRunner.ts and of the feedback script, and open changes that touch either.
- **Found:** the table in the file already holds an entry for each script whose promise differs from the ordinary one. The script's own test states both outcomes. No entry existed for this script.
- **Differs:** this is the first entry that depends on the kind of agent.

## Constitution check

One completed run, 112 standards, no finding.

## Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change

**Verdict:** PASS on the code, on 25 December 2026, by reading both files, the feedback script and the whole check. It ran no tests.

1. The script says "skipped status-unreadable-fleet" at exactly the place where a development agent says "failed", and it asks the setting with the same strict comparison as the change.
2. A missing or unreadable settings file means an ordinary agent in both.
3. The check is not weaker. A wrong skip reason, a false "ok" and a real failure all stay findings on an ordinary agent, and the tests show each.
4. Dropping the follow-up assertion for ordinary agents is right, because a skip has no failure streak.
