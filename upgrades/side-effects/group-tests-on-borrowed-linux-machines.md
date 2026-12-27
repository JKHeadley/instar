- **Harm:** on 26 December 2026 the starts of the test machine were counted. At about one start in three, two or more finished changes were already waiting, and each one waited for the whole run before it, although it had nothing to do with that run.
- **Smallest change:** the second lane that exists gets a program for the long part. Joining, building, listing, judging and recording stay on this machine, in the code that does them today.
- **Left out on purpose:** the first machine and its runs are the same. The night lane keeps its rule. Without the setting nothing changes.

# Side-Effects Review — Group: a second change can be tested at the same time, on borrowed Linux machines

**Version / slug:** `group-tests-on-borrowed-linux-machines`

**Change class:** capability — ladder: not applicable: one setting for the program that tests our own changes, absent by default, this record names who switches it on and after which proof, and removing the setting takes it back

## Summary of the change

landingApart.ts decides what may go out; outsideRun.ts splits the files, joins the parts and gives red ones their second try here; orchestrator.ts uses it at the place where the tests run; LocalVerifyService.ts starts, pauses and gives back; github.mjs starts the workflow and brings the parts home; part.mjs runs one part there.

## Composition

The single member is upgrades/side-effects/tests-on-borrowed-linux-machines.md, with its plain record upgrades/side-effects/tests-on-borrowed-linux-machines.eli16.md and its release fragment upgrades/next/tests-on-borrowed-linux-machines.md.

## Decision-point inventory

Four, all by fixed rules, and the first is asked before anything is installed or built: may this change go out, which files stay here, is the answer complete, and must the lane pause. No text is interpreted and no model is asked.

## 1. Over-block

The rule for staying here is wide on purpose. A change held back by it loses nothing: it waits as it does today.

## 2. Under-block

A place of the code can depend on macOS without naming it. The tests that ask for the platform run here in every case, and a green from outside never replaces this machine's own full run of main.

## 3. Level-of-abstraction fit

Simplest sound route: the service that already starts the second lane, and the runner that already joins a split run.

## Framework generality

The change is in the server that runs the tests. It is the same for changes made with claude-code, codex-cli, gemini-cli or another framework.

## 4. Signal and authority

One thing widens, only with the setting on: a complete green from borrowed machines can let a change land, as a green of the second lane does today. This machine still builds the change, compares the files, the tree and the Node version, and runs the tests that need a Mac or were left out there. A red or a doubt from outside decides nothing. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

A check of main, a stop for repair, an update and a full memory hold such a run back like any run here. A change goes out once; after that it is an ordinary run.

## 6. External surfaces

Two new settings, absent by default: the program, and how many changes must be waiting. One workflow at the code host that is only started by hand or by the program, may only read and is no required check. One more field in the record of such a run.

## 7. Multi-machine posture

Only the machine that leads the test line starts such a run. The borrowed machines read one public commit and give back results; they join nothing and decide nothing.

## 8. Rollback cost

Remove the setting: no new run starts, and an answer on its way is refused. Or revert the commit; older code ignores the new field.

## Conclusion

A second change is tested at the same time without another computer, and nothing but a complete green counts. On 27 December 2026 all 359 named test files passed with the change, and without it exactly the 42 planned cases failed. Measured before with the same division on ten borrowed machines, twice, on 27 December 2026: 14 minutes 49 seconds and 14 minutes 48 seconds from start to end; the slowest part took 611 and 601 seconds, the fastest 386 and 378. Each of the 7,010 test files ran exactly once in both. The second run was green in all 113,573 cases; the first had one red case, a stand-in job of that test whose line is lost now and then on these machines, also without this program. Sixteen parts took 12 minutes 31 seconds, because at most 20 machines run at once for the whole project; so it stays at ten.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One run outside at a time and one try per change. Each question to the code host has a time limit; a run that is stopped here is also ended there. Pauses end by themselves.

## Evidence pointers

tests/unit/localVerify/landingApart.test.ts, tests/unit/localVerify/outsideRun.test.ts, tests/unit/localVerify/rentalSecondTry.test.ts, tests/unit/localVerify/peerVerifier.test.ts, tests/e2e/local-verify-lifecycle.test.ts. On 27 December 2026 all 359 named test files passed with the change, and without it exactly the 42 planned cases failed. Measured before with the same division on ten borrowed machines, twice, on 27 December 2026: 14 minutes 49 seconds and 14 minutes 48 seconds from start to end; the slowest part took 611 and 601 seconds, the fastest 386 and 378. Each of the 7,010 test files ran exactly once in both. The second run was green in all 113,573 cases; the first had one red case, a stand-in job of that test whose line is lost now and then on these machines, also without this program. Sixteen parts took 12 minutes 31 seconds, because at most 20 machines run at once for the whole project; so it stays at ten.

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

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole code, the workflow and the tests on 26 December 2026 and every later change of them on 27 December. A second session read the workflow and the two programs for rights and login.

**Verdict:** PASS on the code

1. A first reader found five faults: a change could go out again and again, an error around the outside part became a record, a green from outside could stand in for this machine's own full run of main, the program used whatever login the machine had, and the workflow shared a cache with runs of main. All five are repaired.
2. The question whether a change may go out is asked right after the join. Before, a change that stays here would have been installed and built for nothing.
3. The workflow refuses every branch but main by itself. The program never uses a login it inherited; without the agent's own login nothing starts.
4. The code of a change runs on the borrowed machines as it runs here. A change that forges its own test results could do so in both places. Changes to the test machinery are never sent.
