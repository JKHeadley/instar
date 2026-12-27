- **Harm:** read in the source on 26 December 2026: the plan of the Chief of Staff promises one dated record of measured results after two weeks. The function that builds it existed, and nothing called it, so the decision to give the feature to more agents would have rested on memory. Also, an ordinary agent on which somebody switched the feature on by hand would restart stalled work of every tracked project, and the agent would announce a pause also when it tracks no project at all.
- **Smallest change:** the loop writes that record once, from what it has stored already. Without a list of named projects, an ordinary agent starts no stalled work by itself. The line before a pause is left out while no project is tracked.
- **Left out on purpose:** development agents work as before. The owner's own list of projects always wins, on every agent. Checks, notes, cards, the page and every approval are unchanged. The feature stays switched off for everybody who has not switched it on.

# Side-Effects Review — Group: the Chief of Staff starts nothing unasked, and writes its two-week record

**Version / slug:** `group-chief-of-staff-starts-nothing-unasked`

**Change class:** correction — corrects: observed: on 26 December 2026 the promised two-week record of the Chief of Staff had no caller in the source, and an ordinary agent with the feature switched on by hand would restart every tracked project — surface: src/core/ChiefOfStaffLoop.ts, src/core/chiefOfStaffOwner.ts

## Summary of the change

One function decides which projects may be restarted, one pure module counts the stored records, and the loop writes the result once. Tier 1, the lightest of the review levels: it narrows what is started by itself, adds no store, no route and no timer.

## Composition

The single member is upgrades/side-effects/chief-of-staff-starts-nothing-unasked.md, with its plain record upgrades/side-effects/chief-of-staff-starts-nothing-unasked.eli16.md and its release fragment upgrades/next/chief-of-staff-starts-nothing-unasked.md.

## Decision-point inventory

Two. May this project be restarted without a word of the owner: only on a development agent, or when it is named or resumed. Which result does the record carry: incomplete or failed, never passed.

## 1. Over-block

An owner who had switched the feature on by hand and named no project no longer gets automatic restarts. The release note tells them to name or resume the projects.

## 2. Under-block

The record cannot say who started a run by hand and what the owner found wrong, because neither is stored. It names both as not recorded. While the records of a machine cannot be read completely, each try, at most four a day, also writes the internal notice of that read, whose text speaks of another occasion.

## 3. Level-of-abstraction fit

Simplest sound route: the loop that already holds the stored records and the one place where the server hands it the list.

## Framework generality

The change is in the server and its Chief of Staff loop. It is the same for sessions of claude-code, codex-cli or gemini-cli.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Two machines may both find no record; the store keeps one per date, and the next read finds it. A project that the owner resumes needs no entry in the list, as before.

## 6. External surfaces

The first message in a new Chief of Staff conversation on an ordinary agent, and the state the Chief of Staff route returns, which now carries the record.

## 7. Multi-machine posture

The machine that runs the loop writes the record. It first reads the records of all machines; when that read is incomplete it writes nothing and tries again later. A record written by another machine is found and not written twice.

## 8. Rollback cost

Revert the change. A record already written stays and harms nothing; without the change nobody reads it.

## Conclusion

The feature does less by itself on ordinary agents, and the decision to widen it gets measured results. On 26 December 2026 the measuring part ran once over a copy of the stored records of one agent, reading only. Every one of its counts agreed with a separate count made before by another program, it took 9 milliseconds, and its answer was incomplete, as it should be, because two of the planned measures are kept nowhere.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer is added. The tick of the loop tries the record at most every six hours until it exists.

## Evidence pointers

tests/unit/ChiefOfStaffGraduation.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/chief-of-staff-owner.test.ts, tests/unit/chief-of-staff-topic.test.ts, tests/unit/chief-of-staff-loop-wiring.test.ts. On 26 December 2026 the measuring part ran once over a copy of the stored records of one agent, reading only. Every one of its counts agreed with a separate count made before by another program, it took 9 milliseconds, and its answer was incomplete, as it should be, because two of the planned measures are kept nowhere.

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

## Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code and then the last difference on 26 December 2026.

**Verdict:** PASS on the code

1. The sentence of the greeting, its case and the public page were read again after the last change.
2. Asked for with the package: the runs on both states, the types, and the count of silent fallbacks.
3. It may land alone or beside changes that touch neither the start of the server nor the two files of the Chief of Staff.
