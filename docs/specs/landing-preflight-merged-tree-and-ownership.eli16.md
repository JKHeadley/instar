# Rules a change meets only after it joins main

Some changes pass every check on their own branch and then fail the full test run. The reason is usually a rule that main gained after the branch was cut. The branch never saw that rule, so its own checks could not apply it. The full run tests the branch merged onto current main, and that is the first time the rule applies.

## Two rules checked on the merged result

The landing report now makes the same trial merge the full run will test and checks two rules against it.

The first is the certified code fingerprint. If the merge changes code that a certified record covers without updating the record, the report refuses. It names the changed files and says to refresh the record.

The second is the fixed-wait limit for tests. If the merged tests contain more fixed waits than the recorded baseline allows, the report refuses. It names each file and its count.

When the trial merge cannot be made in this copy, for example because the head or the base is missing here, the row warns that the rule was not judged. Once a merged result exists but a rule's input cannot be read, the report says it could not run and names the reason. A missing object, a link where a file was expected, or a baseline file without its test are examples. Neither case passes silently. When a merge conflict exists, the report asks for it to be resolved first.

The counting and fingerprint code now lives in shared files. The existing test and certification script use the same code, so the report and the full run cannot disagree on how to count.

## Who can land it after a green run

The report also says, as advice only, who can land the change once its full run is green. A change this machine's own account opened in the same repository is landed automatically. A change with GitHub's automatic merge turned on lands when its checks pass. The automatic merge setting counts only if it was read for this change at the version being tested.

Every other change stays with the repository owner. For the owner's own change, Operations may land it only after checking the commits itself under its standing rule. The report reads no commit history and grants nothing. It shows a warning so nobody books a full run expecting an automatic landing that will not happen. This advice never refuses a change and never stops the report.

## Related work

The verifier still makes the final decision. These rows only give the person booking the test machine an earlier look at failures and landing routes that would otherwise appear after a long run.
