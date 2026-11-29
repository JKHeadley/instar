---
slug: windows-owned-file-picker
eli16-overview: windows-owned-file-picker.eli16.md
parent-principle: "Self-Unblock Before Escalating"
review-convergence: "2026-11-29T14:26:42.685Z"
approved: true
approved-by: "Echo after reviewing the evidence and independent concurrence for the Windows picker and named-pipe bridge."
review-iterations: 9
review-completed-at: "2026-11-29T14:26:42.685Z"
review-report: "docs/specs/reports/windows-owned-file-picker-convergence.md"
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 4
cheap-to-change-tags: 0
contested-then-cleared: 0
---

# Windows owned file picker

Status: reviewed for implementation and prepared for the normal test line.

## Purpose

An authorized file upload in the Windows normal Chrome driver can reach an Open dialog hosted by a separate Windows process. Native ownership was verified on Mama. The browser process ID differs, even though the dialog's root owner is the bound Chrome window. A dedicated operation can select a file while preserving the generic input boundary.

## Behavior

With a bound normal Chrome profile, an exact caller-provided `ND_EXPECT_ORIGIN` and a matching `ND_EXPECT_HOST`, the wrapper can select an existing file through the website's Open dialog, or dismiss that dialog. The caller verifies the page and transfer authorization before choosing a file. The native guard requires one owned #32770 dialog, one visible Win32 filename edit with the expected identifier, and an idle desktop. Verify the foreground dialog and the exact filename edit before sending window-addressed messages. File selection uses no global pointer or keyboard input. Read the native filename value and require exactly the one authorized canonical path before invoking the native Open control. Use the bounded native edit message to replace the entire filename text. A multi-file list cannot match the requested path because the native path validation refuses embedded quotation marks, alternate streams and path redirects. PowerShell independently validates the exact committed origin and page identity. The wrapper's toolbar host check is an additional signal because Chrome can omit the scheme. The driver reports that it requested Open and observed the exact dialog handle close. Browser selection and receipt remain unconfirmed until a page or receiver check settles them. A noncooperating desktop participant can dismiss the dialog during the operation. If it persists or shows a validation prompt, return an unresolved result that requires page and dialog readback. Release the file handle and session mutex when the driver returns. Website acceptance is a separate observation. Keep the existing per-agent lock and unknown-outcome latch. Cooperating native drivers also acquire a Windows-session mutex before resolving the page, button or dialog for an operation that can change focus or send input. A call refuses immediately if the mutex is occupied. Hold the mutex through completion or cancellation and release it on exit. Read-only calls remain available while the mutex is held. The native focus and ownership checks still apply, since other desktop software and older driver versions do not acquire this mutex. A changed or ambiguous target stops input.

The command requests local file selection through the verified site control. The driver verifies which reviewed UI control it invokes. It relies on the verified site to route that control to the intended record. Where the site provides a record-bearing receipt, compare its record before claiming delivery. A page may act as soon as it receives a file selection. Selection therefore requires permission to disclose that exact file to the verified page. When a page offers a separate Submit, inspect its current state before invoking it. Generic browser input retains the existing process guard.

This operation supports files staged on a canonical fixed Windows drive. The workflow uses a stable caller-owned staging location because a later browser read may outlast the dialog and a removable drive can disappear or be remounted at the same path. It refuses alternate streams and any reparse point on the path, and checks eligibility again before invoking the native Open control. It holds the file open with read sharing only until the native selection completes. A webpage can defer reading bytes beyond this point. The caller uses a private staging location with no competing writers and retains the exact authorized file through the final web outcome. This operation has no browser API for keeping a Windows file handle while the site reads them after native selection.

Select and open the exact enabled file button in the same driver call. The caller supplies the exact visible record marker from the reviewed form, such as a case identifier, as well as the button name. Require exactly one visible record marker and exactly one eligible enabled button with the requested name in its nearest named record group. The nearest accessibility Document of each must be Chrome's verified top-level document. The nearest accessibility Group of the marker and of the button must have the same runtime identity. The accessible name of that Group must exactly match the visible record identifier, so an outer list with a generic name or unnamed rows is insufficient. This is the supported binding for this operation. On pages that repeat a record marker or lack that group, use a site-supported transfer path with equivalent destination verification. Verify the same group and button identities again before invoking the native Open control. Refuse a pre-existing picker. Read the full committed URL from the UI Automation ValuePattern on Chrome's bound top-level Document. Refuse a missing or invalid value. Require the exact committed HTTP or HTTPS origin, including any nondefault port. Before accepting the chosen file, recheck the committed URL, the toolbar address, the expected record marker and the document runtime identity. A separately authorized cancel operation may dismiss the one current owned Open dialog on the exact bound Chrome origin. The caller reads the current page and verifies authority to dismiss this dialog before calling cancel, including a dialog opened through another operation. Cancel can send the native Cancel command to the verified dialog through its enabled Windows dialog control, regardless of filename focus. It rechecks ownership and foreground identity and succeeds only after confirming that the same dialog handle closed.

## Multi-machine posture

The shipped helper and managed skill follow the normal Instar release and update paths. Chrome credentials stay with the local browser profile. Native dialog handles bind to the active Windows desktop. The caller-owned source file is read from that Windows machine. The command arguments may be visible locally in processes and per-run bridge files. They are absent from Instar browser activity logs. After a timeout or topic transfer, read back the same page and confirm through the site that the file was not accepted or obtain renewed authorization before repeating the operation. An empty file field alone is insufficient. The caller applies the transfer decision after a page read clears the generic input latch.

machine-local-justification: physical-credential-locality

machine-local-justification: hardware-bound-resource

## Decision points touched

- Invariant: The wrapper requires an expected host and a valid bound Chrome profile. Missing or mismatched expected host, a stale latch, or another live driver using the same agent lock blocks the action. basis: irreversible-consequence; evidence: a selection can immediately transfer a private file to the active site.
- Invariant: Exactly one native dialog must be owned by the bound browser window. The desktop must be idle and the exact dialog must be foreground. Selection checks the exact native edit and Open control. Cancel checks the separate Cancel control and does not depend on filename focus. basis: enumerable-domain; evidence: Windows exposes one bounded common dialog owner, one filename edit identifier and the Open and Cancel control IDs.
- Judgment-candidate: The caller checks the purpose, page, document class, exact file and authority. If the identity of the receiving form or the consent for transfer is uncertain, leave the selection untouched. floor: verified origin, exact record and authorization for the staged file. arbiter: the caller acting on the site and authorization evidence.

## Frontloaded Decisions

- Restrict picker actions to the exact Chrome-owned native Open dialog and its guarded controls.
- Require authorization for the exact file and receiving origin. The caller verifies the site's final transfer outcome.
- Keep the change limited to selection and cancel. The browser helper does not add a site submission command.
- Pin both native and wrapper control surfaces and cover the managed helper and skill through installation and update. This applies Structure beats Willpower to the input boundary and Migration Parity to delivery.

## Open questions

None.

## Acceptance evidence

Test a missing or mismatched expected host or origin, a mismatched page record, a page-controlled lookalike address field, a pre-existing picker, a cross-origin frame button or marker, and a valid top-level button that opens an owned picker. When the bridge reports an unknown outcome, require a read before the next input and verify that the same upload is not repeated after the site accepted it. Check the managed helper pair and skill on fresh install and update. Verify that the disposable receiver compares the transferred bytes with the known fixture and the exact tested script matches the proposed shipped hash. On a real submission, distinguish local selection from verified server acceptance after reload.

## Windows secret input in the same release

The released Windows bridge creates a temporary stdin file for secret-input commands. Replace the file with a per-call Windows named pipe restricted to the current Windows account. This security boundary trusts processes acting as the same Windows user. The pipe ACL does not authenticate a process within that account, and this change does not defend against compromise of the account. The controller receives the secret line on stdin and the scheduled runner forwards it on the native child's anonymous stdin. The runner drains and discards child stdout and stderr concurrently through the null stream. It emits only fixed status plus the exit code. The per-call files contain no input line. The direct route continues to use stdin. The wrapper refuses empty input and caps its single ASCII line at 8,192 bytes excluding the optional CRLF or LF terminator. The shell and both PowerShell endpoints bound the buffer while reading, disables shell tracing before reading, and retains the existing timeout and unknown-outcome behavior. Normalize single-element edit collections in Windows PowerShell so the same flow supports a provider page with one field. Test the final managed pair with a disposable browser and a harmless marker.

## Maturation plan

- **test-agent-live:** Exercise native picker selection, cancellation, scope refusals and named-pipe secret transport with dummy inputs in a disposable normal Chrome profile on Windows.
- **dev-agent-live:** Verify initialization and managed update install the same helper bytes and that the updated skill explains the exact transfer and recovery rules.
- **fleet:** Use the normal Instar update path after the merge and release checks pass. Agents explicitly invoke the picker for each authorized transfer.
- **graduation criterion:** Focused unit, update integration and lifecycle checks pass. The live receiver records exactly one expected dummy file. Secret path fixtures produce no input bytes in the spool or output and preserve the child exit status. Required test-line checks are green.
- **dark-window:** None beyond the disposable and development checks. The existing secret bridge needs the safer transport when the update ships, and the picker has no background action.
- **ladder:** Disposable Windows live fixtures, managed install and update tests, review and normal test line, then the standard fleet update.
