# Side-Effects Review — One test waits until the computer has answered before it compares

**Version / slug:** `group-a-test-waits-for-the-first-answer-of-the-process-table`

**Change class:** no-behaviour-change — tests only

## Three questions

1. **Harm removed, and how often:** on 1 January 2027 one case of `tests/unit/stopped-commands.test.ts` failed in a full test run and passed only at the second try. The product reads the list of running programs and gives each of its two small helper programs 1.5 seconds. When one does not answer in time, or the list cannot be read for another reason, it returns nothing, on purpose. The test took that empty answer for a list. Likely cause, not proven: macOS checks every new script at its first start, and the test writes a new script each time.
2. **Smallest change:** one test file. Its stand-in script comes from the shared helper, which avoids that check, and the test asks again until the list could be read. After the first unsuccessful read it allows 20 seconds for retries.
3. **Left out on purpose:** the product and its limit of 1.5 seconds are unchanged. Other tests that write scripts of their own are not touched.

## What is known and what is inferred

- A computer that stands still later can still turn a case red: only the first answer is waited for. The case that stops a session together with its commands reads the list once more, and the checks after the stop read it again.
- The 20 seconds limit the retries, not a single read. A read already in progress can still finish successfully after them.
- The run kept no time for this one file, so the cause stays likely and not proven.

## What changes

- **The stand-in** in `tests/unit/stopped-commands.test.ts` is written with the shared helper `tests/helpers/standInScript.ts`.
- **The start of each case with real programs** asks for the list until there is one. After the first unsuccessful read it allows 20 seconds for retries. An empty answer is the documented sign that the list could not be read, for whatever reason; a list that is read but wrong still fails.
- **The comparisons** are the same as before.

## 1. Over-block

None.

## 2. Under-block

A first reading that gives nothing and then works is no longer reported. The test no longer shows that the very first try succeeds. Another case still checks that nothing is ended when the list cannot be read.

## 3. Level-of-abstraction fit

In the test file, where its programs are started.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

None. The limit of 20 seconds is an invariant: it only ends a test that has had no list after its retries. Measure: one read takes about 3 seconds at most, two programs with 1.5 seconds each, so the budget is roughly six tries, and the whole test may take 60 seconds.

## 5. Interactions

None.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

No visible change.

## Self-action
unbounded-self-action: none. No restart, repeat, notice or message is added to the product.

## Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a test that fails and then passes unchanged is repaired, not only repeated. Required outcome: a computer that is slow for a moment does not turn this test red. Failure prevented: a full run that has to be repeated for nothing. Guard: when the retries end without a list, the case still fails and says so. No case is shown failing before the change, because the fault is rare and depends on time; an artificial one would prove only itself.

## 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the history of this test file and the earlier repairs of slow program starts
- **Nearest record:** the landed change that gave three other test files 20 seconds for a program start
- **Found:** the shared helper for stand-in scripts records the waits that the check at a first start causes
- **Differs:** here the limit belongs to the product and stays, so the test waits for an answer instead

## Constitution check

One run was completed on 1 January 2027, 01:58, with 113 standards checked. Three remarks:

- **Verify the State, Not Its Symbol:** right, and taken. The text said that the limit ends a test whose list can never be read. It now says that the retries ended without a list.
- **Judgment Within Floors:** kept. The limit belongs to one test, and nobody waits for it but the test. The text now says why 20 seconds fit this reading: a budget of roughly six tries. After the first unsuccessful read, the test allows 20 seconds for retries. A read already in progress can still finish successfully.
- **No Unbounded Loops:** kept. The retries are limited to 20 seconds and exist only in the test. A reading that runs into its limit already takes 1.5 seconds or more, so a slow computer is not asked more often than that.

After the run only wording about the time limit and the cause changed, also after the package reading; the code did not change.

## Second-pass review

**Reviewer:** Reader: Codex Builder Two, a session that did not write this change. CODE PASS, 1 January 2027; the whole difference was read, no tests were run by the reader. The reader found that the first list that can be read is compared outside the repeat, so an incomplete one still fails; that the stop and its outcome are checked once; and that the cases only start the stand-in script, so the shared helper changes nothing for them. Two limits the reader asked to name stand under the known limits.
