# When a successful check counts after a restart

A computer that checks the main branch can lose track of earlier test retries when it restarts. Until now, a passing check that needed a retry could then cost another full run.

With this fix, the computer can use the passing result when it has no record of a recent retry for that file. It records the retry so a second one within a day still blocks reuse. If a saved record exists but cannot be read, the computer keeps blocking reuse because it could be hiding a repeat.

For example, suppose a test passes on its second try after a restart. The computer still needs a complete result for the current version of the main branch, from its own run, under the same verification rules. If all those checks pass, the result can serve as a reference for later decisions. The computer keeps the file on its list of retries and still treats the older history as incomplete.

A later change must still prove that the code it landed matches what passed. This fix cannot turn a failed check into a passing one or make another computer’s result count as a local run.
