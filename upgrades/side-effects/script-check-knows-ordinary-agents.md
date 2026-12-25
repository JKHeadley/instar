# The daily script check knows ordinary agents: side effects

**Change class:** correction — corrects: observed: on 2026-12-22 and 2026-12-23 three reports (ab2b6af6, 5575b1b9, 127b51f5) say that the daily script check raises a high alert on ordinary agents although the feedback script behaved as it should — surface: src/scheduler/ScriptCanaryRunner.ts

Tier 1. Runtime file: src/scheduler/ScriptCanaryRunner.ts. Test file: tests/unit/ScriptCanaryRunner.test.ts.

- **Harm removed.** The daily check of the job scripts raises a high alert on every ordinary agent, although nothing is wrong. It shows the feedback script a broken server answer and always expects the run to end as failed. On an ordinary agent that script ends as skipped, on purpose. Three reports came in on 22 and 23 December 2026.
- **Smallest change.** The check has one entry for this script. It reads the same setting as the script itself. On an ordinary agent it requires exactly the skip with its reason, on a development agent the failure as before.
- **Left out on purpose.** The script itself, the server, and the checks of all other scripts.
- **Over-block and under-block.** The check never blocks a job. A wrong skip reason and a false success still raise the alert on both kinds of agent.
- **Failure.** If the settings file is missing or cannot be read, the check assumes an ordinary agent. The script does the same.
- **When a setting changes.** The settings file is read again at each daily pass, so a changed setting takes effect without a restart.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine checks its own scripts and reads its own settings, as before. Nothing is sent to another machine.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of src/scheduler/ScriptCanaryRunner.ts and of the feedback script, and open changes that touch either.
- **Found:** the table in the file already holds an entry for each script whose promise differs from the ordinary one. The script's own test states both outcomes. No entry existed for this script.
- **Differs:** this is the first entry that depends on the kind of agent.

## Constitution check

One completed run, 112 standards, no finding.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: it concerns a check of job scripts and no session program.
