# A second change can be tested at the same time, on borrowed Linux machines: side effects

**Change class:** capability — ladder: not applicable: one setting for the program that tests our own changes, absent by default, this record names who switches it on and after which proof, and removing the setting takes it back

Tier 1. Runtime file: src/localVerify/outsideRun.ts, src/localVerify/landingApart.ts, src/localVerify/orchestrator.ts, src/localVerify/LocalVerifyService.ts, src/localVerify/routineMainDispatch.ts, src/localVerify/record.ts, src/localVerify/splitEvidence.ts, scripts/outside/github.mjs, scripts/outside/part.mjs, .github/workflows/outside-tests.yml. Test file: tests/unit/localVerify/landingApart.test.ts, tests/unit/localVerify/outsideRun.test.ts, tests/unit/localVerify/rentalSecondTry.test.ts, tests/unit/localVerify/peerVerifier.test.ts, tests/e2e/local-verify-lifecycle.test.ts.

- **Harm removed.** On 26 December 2026 the starts of the test machine were counted. At about one start in three, two or more finished changes were already waiting, and each one waited for the whole run before it, although it had nothing to do with that run.
- **Smallest change.** The second lane that exists gets a program for the long part. Joining, building, listing, judging and recording stay on this machine, in the code that does them today.
- **Left out on purpose.** The first machine and its runs are the same. The night lane keeps its rule. Without the setting nothing changes.
- **Over-block and under-block.** Over-block: a change that only names macOS near the changed place stays here and waits as today. Under-block: a fault that only a Mac shows, in a place that does not name it, would be found by the next complete run here. The borrowed machines are less busy, so they find fewer tests that fail only on a busy machine.
- **Failure.** No login, no answer within 25 minutes, a missing part, another commit or an error anywhere on the way: the change goes back and the first machine tests it. Nothing goes out for an hour.
- **Does the server wait?** At most 25 minutes for the borrowed machines; then the run is ended there and here.
- **Layer and authority.** One thing widens, only with the setting on: a complete green from borrowed machines can let a change land, as a green of the second lane does today. This machine still builds the change, compares the files, the tree and the Node version, and runs the tests that need a Mac or were left out there. A red or a doubt from outside decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads the test line starts such a run. The borrowed machines read one public commit and give back results; they join nothing and decide nothing.
- **External surfaces.** Two new settings, absent by default: the program, and how many changes must be waiting. One workflow at the code host that is only started by hand or by the program, may only read and is no required check. One more field in the record of such a run.
- **Rollback.** Remove the setting: no new run starts, and an answer on its way is refused. Or revert the commit; older code ignores the new field.
- LIVE: off with the installation: a wrong green would land a faulty change for everybody. The session that looks after the test line switches it on after ten practice runs with the same result as the first machine, at most three days after the installation.

## Seen before

- **Searched:** the second lane, the split of a run over two machines, the workflows of the project, the open pull requests and the history of the files.
- **Found:** a run can already be split between two of our machines, and its joining and checking of parts is used here as it is.
- **Not a repeat:** the second lane so far needs a whole second test on one of our own machines.
- **Honest limit:** so far whole runs were compared, started by hand. How many minutes a waiting change gains in daily use is counted after the setting is switched on.

## Constitution check

One completed run, 113 standards, nine possible points, all answered; none led to a change in the code.

- **Is it too much to keep every shell script and all test machinery here?** It is wide on purpose. A change that stays here loses nothing: it waits as it does today. A wrong green would be landed for everybody
- **Why ten machines, one run at a time, 25 minutes and one try?** Ten parts were measured in whole runs, with the slowest part at about ten minutes. Sixteen were hardly faster, because at most 20 machines run at once for the whole project. One run at a time is the rule of this machine for every kind of run, because it builds and judges it. A change gets one try because after that the first machine tests it anyway
- **Why an hour and a day of pause?** An hour is longer than a usual fault at the code host. A day follows only when three of ten reds were none. Both end by themselves, and in the meantime every change is tested as today
- **Can failed tries go on for ever?** One an hour at most, each with another change, none twice. Each is a line in the log with its reason, and removing the setting ends it at once
- **Who decides that it is switched on, and on what?** The session that looks after the test line, after ten practice runs with the same result as the first machine. At least five of them are of the kind the stay-home rule newly lets out, and two are the largest. One different result in macOS code makes that rule stricter
- **Does a second try here hide a test that fails now and then?** A file that is red outside and passes here is named in the record of the run, like every file that needed a second try. A red that stays is named in the log. It is the second try every run here has, for at most three files
- **How is it seen that the waiting gets shorter?** The log of the test line holds when each change joined the line and when its run began. The count of 26 December that led to this change can be repeated from it at any time

## Framework generality

The change is in the server that runs the tests. It is the same for changes made with claude-code, codex-cli, gemini-cli or another framework.
