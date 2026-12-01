# Review record for the Windows owned file picker

Status: design review complete. The focused second pass concurred. The test line remains the shipping authority.

## Cross-model review

Independent Codex CLI reviews using gpt-6.2-astra checked the first draft and eight follow-up revisions. The last pass reported minor issues. The focused independent source review covered those changes and concurred after the bounded-input correction.

## Overview

The native file dialog is owned by Chrome but runs in a separate process. The existing generic keyboard and pointer rules are correct for ordinary browser commands. The new picker operation identifies one approved top-level file button and verifies the local file, page record and Windows input target before accepting it.

## Iteration summary

| Step | Evidence | Change |
| --- | --- | --- |
| First independent side-effects pass | Browser address was checked in a separate helper call, exact filename was not read back, and the local-path boundary admitted redirects. | Add native address and document rechecks, exact native filename readback and canonical fixed-drive eligibility. |
| Browser authority review | A web page could provide an address-like accessibility field. A pre-opened dialog could be unrelated to the requested action. | Resolve Chrome's address control in its own toolbar and open the exact file button within the guarded selection. |
| Embedded document review | A foreign frame's control could match the top-level button selector. | Require the selected control's nearest accessibility Document to match the bound top-level document. |
| Formal multi-angle review | Same-host record drift, file sharing, local path exposure and unknown-outcome handling needed explicit evidence or description. | Require the exact visible record marker, hold read-only file sharing through selection, describe local argument exposure and verify the unknown-outcome latch. |

The first live conformance response checked 103 standards and returned four possible-violation signals. File sharing and local path boundaries are now explicit. The host-only nature of the address check is explicit. The driver has focused native tests for the document and input checks. The revised conformance readback is tracked in the handoff.

## Experience fit

The authorized Azure submission completed without Justin touching the rig. The portal accepted the document and still showed In Progress after reload. That is server acceptance for the earlier submission and does not attest the final staged driver. The final staged driver was separately tested on a harmless local file through its installed helper pair and skill. Wrong host, wrong record, stale modal and foreign frame were each refused in applicable fixtures. Simulated lost observation blocked new input until readback re-established the previous selection. No retry was issued.

## Open questions

- The site supplies the record-bearing receipt and the final acceptance semantics. The workflow stops when evidence is missing and no new authorization has been given.
- The session mutex is cooperative. Older drivers and other desktop applications do not participate. The native focus guard still verifies the selected Chrome-owned control throughout the action.

The revised live conformance response at 04:25 PT checked 103 standards and raised five advisory signals. It confirms that the current checks do not bind a button to a particular sub-form when several records exist in one top-level document. It also reiterates that the file is unlocked after native selection, when a web page may still read it. The remaining three signals concern conservative refusals for repeated markers, removable or redirected storage, and embedded controls. The scope decision and evidentiary limits need to be explicit before upstream approval.

At 04:44 PT the independent CLI review raised three material draft issues. Bind the upload button to its exact reviewed record container, distinguish verified host and address continuity from exact origin, and keep repeated selection blocked if a post-Enter read cannot settle the disclosure outcome. These are scoped to the reusable picker. The combined named-pipe helper passed the three focused test tiers, and a live harmless child that wrote the marker to both streams and exited 17 produced no marker in the bridge output. The bridge preserved exit 17.

At 04:51 PT the updated Windows fixture accepted the intended file and read its name back from the page. It refused a same-host request with the wrong scheme, a button in another named record group, a foreign frame button, and a mismatched record marker. The final driver reads the full committed URL from Chrome's top-level accessibility Document and rechecks it immediately before selection. The skill requires a conclusive site readback or renewed authorization before repeating an ambiguous disclosure. The generic input latch still clears after a successful page read. That latch alone does not prove the site rejected a file.

At 04:53 PT a foreign frame nested inside the named group exposed the requested marker in Chrome's accessibility tree. The driver refused to pair that marker with a top-level file button. The driver applies nearest-Document identity to both the marker and the button before opening the dialog and again before Enter. The positive top-level selection in the same fixture passed.

At 04:55 PT a disposable local server persisted one receipt for a harmless selected file and closed its connection without a response. Chrome reported the lost response. After reload, the file input was empty but the site displayed one receipt, so no retry was sent. The server count was verified as one. The test covers site-specific recovery when a receipt is available. For a site without conclusive recovery evidence, the skill requires renewed authorization before repeating the selection.

The installed-skill migration adds the common picker and secret-input guidance to existing normal-Chrome skills while preserving local notes and line endings. Six focused update integration tests passed, including a current CRLF skill with local notes and an idempotent rerun.

At 05:01 PT the nearest-group fixture passed with both record groups under a shared named parent. A second live fixture ran two cooperating drivers from separate agent homes and against two Chrome windows on the same Windows session. While the first selected its file, the second's focus request was refused by the session mutex. The first finished selection. The mutex does not coordinate with people, older installed drivers or other software, so per-input native focus checks remain necessary.

At 05:05 PT the grouped native test refused two enabled buttons with the same name inside the selected marker's nearest named group before opening any picker. The contention fixture also completed: page readback found the selected file in the first window and no selection in the second. The second window could regain focus after the mutex was released and the normal Windows idle check cleared.

At 05:06 PT the exact final helper pair repeated the lost-response transfer. The receiving endpoint checked all 26 bytes against the known dummy payload before recording acceptance and deliberately closing the connection. On reload, the file field was empty and the site showed one receipt. No second transfer occurred. This receiver-side content test is separate from the earlier Azure validation submission.

At 05:07 PT an independent follow-up reviewer found a remaining same-group case with multiple unnamed rows, where only the wrong row's upload button is enabled. It also requested an explicit cancel path and confirmation that the matching dialog closed. Those findings were open at the time of that review. The cooperating-driver contention finding is resolved for the tested Windows session and does not establish behavior for older or noncooperating desktop tools.

At 05:24 PT the updated driver refused the enabled button in a different unnamed row under a generic shared outer container. The reviewed marker and button must now share the same nearest accessibility Group, whose name exactly matches the visible record marker. A positive selection in the named, reviewed group still reached the page. In the same fixture, Windows focus was verified outside the filename edit before the final driver addressed the enabled Cancel control on the owned dialog. The exact dialog closed and the page still showed no selection.

The current scope and remaining review limits are:

| Topic | Current disposition |
| --- | --- |
| Record and button | Exact final native driver passed the same-record positive case and refused cross-frame markers, sibling records, ambiguous duplicate buttons and the enabled button in another unnamed row. |
| Cancel | Exact final native driver canceled only the one current owned Open dialog on the reviewed origin. It verified closure with the filename edit unfocused. Cancel is a distinct operation that requires caller authority to dismiss that current dialog. |
| Concurrent input | The mutex serialized two cooperating drivers in one Windows session. Other software and older drivers do not participate. |
| Secret transport | The pipe ACL isolates the current Windows account from other accounts. It establishes no identity boundary between processes acting as that same Windows principal. The bridge keeps secret input off its filesystem spool and suppresses raw child output for secret commands. |
| File stability | Exact canonical file and read sharing are verified through native selection. The caller keeps the file in a private directory without competing writers through the final site outcome because Chrome may consume it later. |

At 05:28 PT the exact final helper pair selected one file in a page control that explicitly permitted multiple files. The disposable receiver required the browser's file count to be exactly one and compared all 26 file bytes before recording one acceptance, then dropped the response. The reloaded page showed an empty input and one receipt. This test did not preselect multiple entries in the native dialog. The shipped selection replaces the filename edit, reads back exactly one canonical path and refuses an already open picker.

At 05:32 PT the revised helper passed the receiver-side one-file count and exact 26-byte proof. The picker now uses window-addressed edit and Open messages instead of global pointer or keystroke input. Browser, form, filename edit, dialog owner and foreground identity are still checked, and success requires the same dialog handle to close. This removes keyboard delivery to a newly focused window from the picker route. The receiver still establishes website acceptance independently.

At 05:37 PT an instrumented disposable native picker opened a directory containing two harmless seed files, selected both Windows file-list rows and read back both SelectionItem states before the production selection code ran. The production actions replaced the filename edit and addressed the native Open control. The server accepted exactly one file, verified every byte against the independently authorized dummy file, and recorded one receipt. Neither preselected seed arrived. The instrumentation only established the starting condition. A separate run exercised the exact uninstrumented pair.

At 05:39 PT the secret-runner spool fixture passed with a harmless child that wrote more than 32 MiB to each stream and exited 17. The wrapper returned 17 and its output and error relays were empty. Both streams now use concurrent CopyToAsync into the null stream, so the runner does not retain the accumulated output. The spec makes the outcome boundary explicit. The driver can verify a request to Open and observed closure. The site still owns routing to its receiving record and completion evidence.

At 06:04 PT the next independent review reported MINOR ISSUES. The bounded-input fixture accepted an exact 8,192-byte ASCII line with CRLF through the Windows scheduled-task bridge and preserved stub exit 23. It refused 8,193 bytes plus LF and a 2 MiB unterminated stream with exit 64. The shell limits the initial read, and both PowerShell endpoints bound each buffer while reading. The contract now spells out the different selection and cancel control requirements.

At 06:20 PT the no-receipt fixture accepted a single harmless file and dropped the response. After reload, the site showed an empty field and no receipt. The recovery workflow stopped pending renewed authorization. The independent server record remained exactly one. A generic page read cannot by itself authorize a retry.

The second-pass test review identified that Bash's initial bounded read silently skipped NUL bytes. The wrapper now reads bounded bytes with NUL as the delimiter and rejects a NUL before further processing. The focused regression covers embedded NUL and a long NUL-heavy stream, with refusal before the bridge starts.


## Final disposition

The independent second-pass reviewer concurred at 06:25 PT after verifying the explicit raw byte counter, NUL refusal, bounded named-pipe input and reviewed picker/update scope. No material design issue remains in that review. The cross-model follow-up on the no-receipt case is covered by the accepted-transfer count fixture, and the two control paths are described separately.

## Left behind

- The native mutex coordinates cooperating installed drivers. It does not serialize unrelated desktop software or older drivers.
- Selected file integrity through a deferred browser read depends on private staging with no competing writers after the verified native dialog closes.
- The account security boundary permits other processes running as the same Windows principal. The pipe eliminates the on-disk secret spool but does not defend against compromise of the Windows account.
