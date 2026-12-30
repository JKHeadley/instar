# Only the tests that need a Mac keep to one: side effects

**Change class:** correction — corrects: observed: on 30 December 2026 changes in which one single file needed a Mac were tested whole on the one Mac and waited there one after another — surface: the machine that tests changes before they land

Tier 1. Runtime file: src/localVerify/landingApart.ts, src/localVerify/runtimeImportGraph.ts, src/localVerify/orchestrator.ts, src/localVerify/orchestratorSeams.ts, src/localVerify/outsideRun.ts, docs/specs/local-verify-main-on-peer.md, docs/specs/local-verify-main-on-peer.eli16.md. Test file: tests/unit/localVerify/landingApart.test.ts, tests/unit/localVerify/runtimeImportGraph.test.ts, tests/unit/localVerify/rentalSecondTry.test.ts.

- **Harm removed.** A change can be tested on borrowed Linux machines. One changed line for macOS, or one changed test that starts a shell, kept the whole change on the Mac, with all its tests. On 30 December 2026 such changes stood in the line one after another, although nearly all of their tests could have run outside at the same time.
- **Smallest change.** The question "may this change go outside" now answers with the files that need a Mac, one function finds the tests that reach such a file by the import graph that already exists, and that list joins the test files which already stay on the Mac.
- **Left out on purpose.** What a green needs, what happens after a red or a missing answer, which changes stay home as a whole because of their path, private changes, both programs that hand the tests out, and every setting.
- **Over-block and under-block.** No change is refused. A change that keeps too many files on the Mac is tested whole at home, as before.
- **Failure.** Every doubt keeps the work on the Mac: a file that cannot be read counts as reaching every source, and a reading that fails as a whole keeps the change home. A red or missing part never becomes a green.
- **Does the server wait?** The list is made in about a quarter of a minute, once for each run that has a source for macOS.
- **Layer and authority.** No new authority. What may land is decided by the same result as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that joins and judges the change makes the list. The machine for the Mac part receives it in the question it gets today. A machine with an older version keeps such a change home whole, as before.
- **External surfaces.** None. The machine that tests changes works in the background; its log names the numbers.
- **Rollback.** Revert the commit. Nothing is stored, and the next run keeps such a change home whole.
- LIVE: on with the installation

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

## Framework generality

The machine that tests changes is a program of its own. It is the same for every program a session runs in.
