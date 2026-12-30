- **Harm:** A change can be tested on borrowed Linux machines. One changed line for macOS, or one changed test that starts a shell, kept the whole change on the Mac, with all its tests. On 30 December 2026 such changes stood in the line one after another, although nearly all of their tests could have run outside at the same time.
- **Smallest change:** the question "may this change go outside" now answers with the files that need a Mac, one function finds the tests that reach such a file by the import graph that already exists, and that list joins the test files which already stay on the Mac.
- **Left out on purpose:** what a green needs, what happens after a red or a missing answer, which changes stay home as a whole because of their path, private changes, both programs that hand the tests out, and every setting.

# Side-Effects Review — Group: only the tests that need a Mac keep to one

**Version / slug:** `group-mac-files-stay-the-rest-goes-out`

**Change class:** correction — corrects: observed: on 30 December 2026 changes in which one single file needed a Mac were tested whole on the one Mac and waited there one after another — surface: the machine that tests changes before they land

## Summary of the change

landingApart.ts answers with the files that need a Mac. runtimeImportGraph.ts finds the tests that reach them, with the same reader of imports as before. orchestrator.ts makes the list from the joined checkout and gives the change back when it is too long. outsideRun.ts adds the list to the files for the Mac.

## Composition

The single member is upgrades/side-effects/mac-files-stay-the-rest-goes-out.md, with its plain record upgrades/side-effects/mac-files-stay-the-rest-goes-out.eli16.md and its release fragment upgrades/next/mac-files-stay-the-rest-goes-out.md.

## Decision-point inventory

Which tests need a Mac? Facts of the files decide it: the changed places, the imports and the names of started files. No judgment is made and no model is asked.

## 1. Over-block

A test that only names a built file in its code stays on the Mac although it may not need it. That costs a little time on the Mac and no result.

## 2. Under-block

A test that starts a source file by a name put together from pieces runs outside, although the changed place is for macOS. The same test is found when the file is named in one piece, and a source for which no test is found keeps the whole change home.

## 3. Level-of-abstraction fit

Simplest sound route: the run already splits its files in one place, so the new list goes there. A second way to a Mac would have to be kept equal with the first one.

## Framework generality

The machine that tests changes is a program of its own. It is the same for every program a session runs in.

## 4. Signal and authority

No new authority. What may land is decided by the same result as before. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model call is added.

## 5. Interactions

The second reader of imports, which decides how a red test is run again, uses the same function for one file and gives the same answers as before. The place in the service that asks by path alone reads the answer as yes or no and is not changed.

## 6. External surfaces

None. The machine that tests changes works in the background; its log names the numbers.

## 7. Multi-machine posture

The machine that joins and judges the change makes the list. The machine for the Mac part receives it in the question it gets today. A machine with an older version keeps such a change home whole, as before.

## 8. Rollback cost

Revert the commit. Nothing is stored, and the next run keeps such a change home whole.

## Conclusion

A change goes out with its Linux tests and keeps the ones that need a Mac, and every file still runs exactly once. To be looked at after the installation: the log line that names the number of test files kept on a Mac, for the first changes that go out this way, and that every one of their test files has exactly one result.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The run ends as before: green when every file has a green result, otherwise the change goes back to be tested whole on the first machine.

## Evidence pointers

tests/unit/localVerify/landingApart.test.ts, tests/unit/localVerify/runtimeImportGraph.test.ts, tests/unit/localVerify/rentalSecondTry.test.ts. To be looked at after the installation: the log line that names the number of test files kept on a Mac, for the first changes that go out this way, and that every one of their test files has exactly one result.

## Seen before

- **Searched:** the function that decides whether a change goes outside, the run that joins both parts, the import graph, and the rule that already names test files for the Mac.
- **Found:** a run outside is already split. The test files that ask for the platform run on a Mac, the others outside, and the two parts count only together.
- **Used again:** that split, the reader of imports with its aliases, and the check that every file has exactly one result.
- **Differs:** the list of files for the Mac gets longer by what the change itself needs there.
- **Honest limit:** imports are read, not run. A test that starts a source file by a name put together from pieces is not found, unless it names the built program or has an import nobody can follow; those two count as reaching everything.

## Constitution check

One completed run on the constitutional record on 30 December 2026 at 11:35 Pacific, 113 standards, 4 possible points, all answered here:

- **A source that no test reaches keeps the whole change home (Judgment Within Floors):** such a change is not stopped. It is tested whole on the Mac, exactly as every change with a place for macOS was before. If no test is found, the likeliest reason is that the search missed one, and then the list for the Mac cannot be trusted. The first version had just such a gap: a source started as a worker was not found.
- **The limit of 550 files (Boundaries Come From Governance):** it is named now, with its reason. The other Mac runs its files one after another, and its program ends a part that takes longer than 24 minutes. By measured time 550 files stay well below that; about a thousand would come close to it and would keep that Mac from its other work. A change above it is tested whole, as before. The number is one constant.
- **Names and imports as evidence (Verify the State, Not Its Symbol):** the places for macOS were already found by reading before this change; new is only which tests belong to them. Doubt goes to the Mac: an import nobody can follow, or the name of the built program, counts as reaching everything. The one case that can be missed is named in the paper.
- **The look after the installation (No Deferrals):** that every file has exactly one result is checked in every run and held by tests, not left for later. Only the number of files in the first real runs is looked at afterwards, as a recorded task of the session that built it.

## Second-pass review

**Reviewer:** Scaling the Test Line, a session that did not write the change, on 30 December 2026.

**Verdict:** PASS

1. The first version was read. One gap was named: a source started as a worker was not found by its imports. It is closed, and a test holds it.
2. A source that no test reaches keeps the whole change home. This rule came from the reading.
3. A name put together from pieces stays the one named limit. The reviewer looked for a real case with a place for macOS and found none.
4. The reason beside the limit of 550 files was corrected after the reading. Words only; no other line changed.
5. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.
6. A later head was read as a difference: one file, the same behaviour. An empty list now stands where the word for "nothing" stood, so the counter of silent error branches reads the file rightly. The verdict holds for it.
7. Every test file that names the test line ran once on this head beside the listed files. Five cases in two of those files skip themselves on that Mac: two when macOS defers a started job, three around the desktop helper. This change touches neither.
