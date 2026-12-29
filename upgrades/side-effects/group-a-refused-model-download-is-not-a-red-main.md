# Side-Effects Review — A refused model download is reported as not tested, not as a red main

**Version / slug:** `group-a-refused-model-download-is-not-a-red-main`

**Change class:** correction — corrects: observed: on 22, 23 and 28 December 2026 the run of the main branch at GitHub ended before its first test because the host of the test model refused the download, and it was reported as a red main — surface: the notice about the state of main

## Three questions

1. **Harm removed, and how often:** the run of main at GitHub fetches a small test model before its first test. When the host of that model refuses, no test runs, and the notice still says that main is red. On 28 December 2026 this happened in run 52406402351: people looked for a broken test where none had run.
2. **Smallest change:** the step that fetches the model writes one fixed line when the host refused it. A part of the run that failed with exactly this line and nothing else is named "not tested: test model download refused".
3. **Left out on purpose:** nothing is tried again and nothing is let through. How the model is kept, so that the host is asked less often, is a separate change.

## What is known and what is inferred

- Known: only a refusal by the host with an answer of 429 or 5xx counts. A download that ends without an answer stays red, as today.
- Known: a run with more failed parts than are read in detail counts the unread ones as failed, not as untested.
- Known: after a run that was not tested, the next good run says that main is green again, although it had not been red.

## What changes

- `tests/setup/real-embedding-model.globalSetup.ts`: when the host refused the model, the step writes one fixed error line, only at GitHub.
- `src/localVerify/serviceSeams.ts`: the reader of the run's notes also takes their message.
- `src/localVerify/hostMain.ts`: a failed part whose only notes are this line and the general end of the process counts as not tested; the notice says so in its own words.
- `src/localVerify/LocalVerifyService.ts`: hands this on to the notice.
- Three existing test files: new cases, none removed.

## 1. Over-block

Nothing new is refused.

## 2. Under-block

A refusal in other words than the ones known stays "red", as today.

## 3. Level-of-abstraction fit

In the reader that already decides what the notice about main says.

## 4. Signal vs authority compliance

No permission is touched; no workflow gets a new right.

## 4b. Judgment-point check

None. One fixed line and the absence of any other error decide.

## 5. Interactions

"Not tested" is never green. Whatever waits for a proof of main goes on waiting, exactly as with a red run. If one part was refused the model and another has a failed test, the notice says main is red and names the refused part in a second sentence.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Nothing to do and nothing to set. on with the installation.

## 6c. Delight the user

Nobody looks for a broken test that never ran.

## Self-action
none new: the same single notice, with other words.

## Simplest robust route
simplestRobustRoute: Required outcome: the notice names what happened. Failure prevented: a red main reported although no test had begun. Guard: cases with the notes of a real refused run in their real form, and cases beside it with one more error, which must stay red.

## 7. Multi-machine posture
machine-local BY DESIGN: machine-local. Reason: the machine that watches the run of main writes the notice, as before.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the readers of the run of main and every place that prints a refused download
- **Found:** one reader and one notice
- **Differs:** no new reader is built; the existing one learns one more answer

## Constitution check

One run on 28 December 2026 checked this text against every rule and had five remarks. The title of the note is a fixed text that only our own step writes, and only after the host refused the file; that it is written then is covered by a case of its own, and every other note keeps the part among the failures. One hundred notes are read for each part; GitHub allows ten errors in one step, and the refusal ends that step before a test begins, so none is cut off. A part beyond the number read in detail stays a failure: that is the careful side and named above. The cases use invented notes; that they have the form of the real ones was read by hand against the refused run named above, by the author and by a reader. The words "green again" after a run that was not tested are a known flaw, named above; nothing is decided by them.

## Second-pass review

**Reviewer:** Scaling the Test Line and Ladder Operations (both non-authors) read the whole difference on 28 December 2026 before the seal. CODE PASS by both, given once more after the title of the note was tied to a case instead of being loaded from the program.
