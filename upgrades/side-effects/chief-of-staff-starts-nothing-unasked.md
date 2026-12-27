# The Chief of Staff starts nothing unasked, and writes its two-week record: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 the promised two-week record of the Chief of Staff had no caller in the source, and an ordinary agent with the feature switched on by hand would restart every tracked project — surface: src/core/ChiefOfStaffLoop.ts, src/core/chiefOfStaffOwner.ts

Tier 1. Runtime file: src/core/ChiefOfStaffGraduation.ts, src/core/ChiefOfStaffLoop.ts, src/core/chiefOfStaffOwner.ts, src/core/types.ts, src/commands/server.ts, src/messaging/ChiefOfStaffTopic.ts, site/src/content/docs/architecture/chief-of-staff.md. Test file: tests/unit/ChiefOfStaffGraduation.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/chief-of-staff-owner.test.ts, tests/unit/chief-of-staff-topic.test.ts, tests/unit/chief-of-staff-loop-wiring.test.ts.

- **Harm removed.** Read in the source on 26 December 2026: the plan of the Chief of Staff promises one dated record of measured results after two weeks. The function that builds it existed, and nothing called it, so the decision to give the feature to more agents would have rested on memory. Also, an ordinary agent on which somebody switched the feature on by hand would restart stalled work of every tracked project, and the agent would announce a pause also when it tracks no project at all.
- **Smallest change.** The loop writes that record once, from what it has stored already. Without a list of named projects, an ordinary agent starts no stalled work by itself. The line before a pause is left out while no project is tracked.
- **Left out on purpose.** Development agents work as before. The owner's own list of projects always wins, on every agent. Checks, notes, cards, the page and every approval are unchanged. The feature stays switched off for everybody who has not switched it on.
- **Over-block and under-block.** Over-block: an ordinary agent that relied on automatic restarts without a list stops them until a project is named or resumed. Under-block: a named project is restarted as before.
- **Failure.** If the records cannot be read completely, nothing is written and it is tried again after six hours. If the record cannot be stored, one log line says so. A value that is no list counts as no permission.
- **Does the server wait?** The complete read is made at most four times a day, and never again once the record is there.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that runs the loop writes the record. It first reads the records of all machines; when that read is incomplete it writes nothing and tries again later. A record written by another machine is found and not written twice.
- **External surfaces.** The first message in a new Chief of Staff conversation on an ordinary agent, and the state the Chief of Staff route returns, which now carries the record.
- **Rollback.** Revert the change. A record already written stays and harms nothing; without the change nobody reads it.
- LIVE: on with the installation. The Chief of Staff itself stays off where nobody switched it on.

## Seen before

- **Searched:** every caller of the record builder and of the list of projects that may be restarted, the plan in the specification, open pull requests and the history of the three files.
- **Found:** the builder and its record type were there from the first version, without a caller. The list exists since 26 December; not set, it meant every tracked project on every agent.
- **Reused:** the stored records, the builder, the complete read of all machines and the list with its rule for resumed projects. No new store and no new timer.
- **Checked beside it:** a project the owner resumes or reopens may be restarted without an entry in the list, as before.

## Constitution check

One completed run, 113 standards, five possible points, all answered.

- **May an ordinary agent start nothing without a named project?** That is the purpose: starting stalled work spends and acts for the owner, so it needs a word of the owner. Naming or resuming a project is that word, and an owner who wants all projects can name them all. The release note says so
- **Why six hours until the next try?** The record covers two weeks and is written once; some hours more or less change nothing for anybody. A shorter pause would only read all machines more often
- **Does it try for ever?** At most four times a day, inside the loop that runs anyway, reading only. It ends with the first complete read, and each failed read leaves the notice that such a read leaves today. The record names this as a limit
- **Is the record incomplete for good?** Two of the planned measures are stored nowhere: who started a run by hand, and what the owner found wrong. The record says "not recorded" instead of inventing them, and the measures that exist are now written down at all
- **Was it shown in the real conversation?** The feature is off where nobody switched it on, and no real conversation was used for a test. The cases go through the production start with a stand-in for the messenger. The first real pause after the installation is looked at

## Framework generality

The change is in the server and its Chief of Staff loop. It is the same for sessions of claude-code, codex-cli or gemini-cli.
