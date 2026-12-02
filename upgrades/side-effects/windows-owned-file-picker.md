# Side-effects review for the Windows file picker

**Slug:** `windows-owned-file-picker`
**Date:** 2026-11-29
**Author:** Echo
**Second-pass reviewer:** Independent picker review

## Summary of the change

The Windows normal Chrome bridge adds explicit commands to select a local file or dismiss its Open dialog. The commands retain the wrapper's per-agent lock, audit, unknown-outcome latch and host pre-read. A Windows-session mutex serializes cooperating drivers. Selection verifies the exact committed origin and reviewed record group, then addresses the native filename and Open controls directly. The secret-input bridge uses a current-user named pipe and bounded reads. This Tier 2 security change affects the native driver, wrapper, managed skill, update migration, decision-surface baseline and focused unit and integration tests.

## Decision-point inventory

- Host pre-read and outcome latch apply to both picker commands.
- The Windows driver identifies one visible, owned common dialog and the exact native filename edit.
- The input routine checks the idle desktop, exact foreground dialog and expected native control handles before each addressed operation.
- Reading the destination and authorizing the file and any separate Submit remain caller decisions.

## 1. Over-block

Non-English dialogs with a different title, custom pickers and filenames outside a local absolute path can be refused. These cases keep ordinary browser behavior and do not receive picker input through this command.

## 2. Under-block

The host check alone does not identify a specific form or authorize transferring the selected file. The caller reads the exact form and verifies its requested file before using the command. Some pages can process a selection immediately, so selecting a real file is a transfer-capable action. A changed dialog, page or record refuses further input. The caller verifies site selection and any receiving record separately.

## 3. Level-of-abstraction fit

Win32 establishes dialog ownership and addresses the exact controls. The wrapper enforces the per-agent lock, host pre-read and outcome latch. Chrome supplies the full committed origin, and the Windows desktop mutex serializes cooperating native drivers. The browser and website retain control of the form and upload.

## 4. Signal vs authority compliance

The input invariants are deterministic and scoped to the native handles owned by the bound Chrome window. Selecting a file requires operator authorization for the specific transfer. The command does not grant account or lifecycle authority.

## 4b. Judgment-point check

The caller verifies the page and intended file and chooses whether to use the picker. The driver enforces the exact origin and window boundaries and stops when focus is unverified.

## 5. Interactions

Browser process identity still gates generic input. Common dialog ownership is an additional scoped path for the two explicit operations. Runtime installation and update must copy the same helper bytes and refresh the managed skill text.

## 6. External surfaces

Two Windows wrapper subcommands and skill prose are added. A selected file can reach the current site, so the documented operator authorization applies before selection.

## 6b. Operator-surface quality

The change does not render a new UI. The website and native dialog supply the existing controls.

## 6c. Delight the user

No screen or visual layout changes.

## 7. Multi-machine posture

File handles, profile cookies and local document paths stay on the Windows machine with the browser. The shipped tooling is shared through the managed upgrade path. The command adds no durable account state of its own.

## 8. Rollback cost

Revert the template and managed skill updates together. Prior generic browser commands continue working. A completed file selection or website submission cannot be reversed by rolling back the tooling.

## Conclusion

Mama's fixtures confirmed that the receiver got exactly one authorized file, even when two native rows had been preselected. They also verified cancellation away from the filename edit, cross-record and cross-frame refusals, and the cooperating-driver lock. A separately authorized Azure submission preceded this final pair. The focused test line covers the Windows wrapper, local skill installation, managed update and fresh init. The full test line is pending.

## Second-pass review

Earlier independent passes concurred with the top-level Document boundary and with replacing the secret spool. Their findings led to stricter record identity, origin, native control and recovery checks. Final independent second pass concurred after the wrapper began counting raw input bytes and checking for NUL before registration.

## Evidence pointers

The disposable test read the exact selected fixture file from the browser after a local upload form's file selection. The exact upstream driver hash is pinned in the regression test and decision-surface baseline. The source worktree retains the focused host check.

## Class-Closure Declaration (display-only mirror)

This change claims the explicit Windows common-dialog path only.

The independent second pass raised concerns and did not concur. The wrapper pre-read and native selection are separate operations, so bind the dialog to the checked page and revalidate the bound browser and native picker identity before focusing and during input. Read back the exact filename text before Enter. Verify what the local-path check means for mapped drives, reparse points and alternate streams. Clarify that selecting the file can transfer it immediately and that the existing expected-host wrapper check omits the scheme. The existing PowerShell candidate is held from upstream publication while these findings are open.

Follow-up review confirmed the fixed-drive path checks and exact filename readback close the corresponding initial findings. The reviewer identified a remaining trust-source gap: looking up the address-like edit across the whole accessibility tree can match content created by a website. Both host checks would repeat that same untrusted value. Resolve the address control inside Chrome's own toolbar, exclude page/document and dialog subtrees, and bind the newly opened picker to that checked browser operation. Review remains open.

Third review found a cross-origin frame boundary in accessibility descendants. The file button must now have the verified top-level document as its nearest Document ancestor. The Windows fixture displayed a file button in a cross-origin iframe, and the picker refused it before opening any dialog. A separate fixture opened a stale picker manually, observed refusal, dismissed it with the scoped cancel command, and selected the intended top-level file afterward.

The live conformance endpoint accepted inline spec input after refusing the isolated path and checked 103 standards. Its four advisory findings concern writable-path races, elided scheme assurance, the reasons for conservative fixed-drive limits, and explicit tests covering direct native decisions. Security and adversarial reviewers accepted the top-level Document boundary after it was made explicit. Decision-completeness review identified same-host record drift between the caller's read and the native transaction as a remaining design gap. The formal design round remains open.

The picker now requires an exact visible record marker from the reviewed page, rejects a mismatch before opening its Browse button, and checks the same marker again before Enter. It holds the exact path open with read sharing only until the native picker closes. The browser fixture refused an incorrect marker in the same top-level document and selected the intended file with the correct marker. The caller still keeps the source trusted through later web handling. Local process and bridge recovery files can contain command arguments, so the managed skill advises a non-secret local staged filename. On a timeout, verify state rather than repeating the transfer.

Managed consumer proof used the actual fresh skill and script installers in a disposable agent directory. It replaced stale PowerShell and wrapper copies with the exact pinned bytes, confirmed the skill describes the marker and immediate transfer, then selected the fixture file through the installed wrapper and native pair on Mama. After selection, a simulated lost observation set the unknown-outcome latch. The next pick command refused before input, a page read found the prior selection, and the test did not repeat it. This is a picker selection proof. The separate Azure receipt verifies acceptance of the actual previously authorized real submission.

The combined release patch also replaces the task bridge's special-input spool with the previously approved named-pipe transport and keeps the Windows PowerShell single-edit correction. The two modified helpers passed both live disposable tests at the final combined hashes: named-pipe input on a single field and the guarded file picker with cross-origin and wrong-record refusals. The second-pass reviewer concurred with the named-pipe transport and verified that the staged wrapper's transport matches the approved local wrapper. The pipe is restricted to the current Windows account and does not claim isolation from other processes under the same account. Legacy spool cleanup is ordinary deletion. Downgrading to a release with the old bridge restores the old behavior.

The coordinated unit run caught two skill migration parity failures. The picker note now lands at the same location on existing and fresh installs when the Windows bridge heading is unique. If the heading is missing or duplicated, the migration appends the note and keeps the edited text. LF and CRLF inputs use their original line endings. The follow-up also corrects the flagless spec's ladder declaration and uses the same fixture hash command on macOS and Linux. The Windows browser driver and wrapper bytes are unchanged by this follow-up.

## Follow-up review for pipe UUID portability

The wrapper retains the WSL procfs UUID as its first source and uses the system UUID generator when procfs is unavailable. It normalizes case and requires an RFC variant version-4 UUID before interpolating the name into the existing pipe setup. The fallback accepts the uppercase output used by macOS. If both sources are unavailable or the result is malformed, the wrapper refuses before starting the bridge. The built-in sources supply fresh randomness for each call.

The wrapper already owns the lifetime and naming of the per-call pipe. Its Windows access controls, bounded reads, caller authorization and cleanup still apply. This check validates a local input to the bridge and grants no authority over messages, sessions or other machine state. Only the generated name crosses between the local controller and runner. The change creates no replicated state or new external request. Reverting the wrapper restores its previous naming path without migration. This follows [signal vs authority](../../docs/signal-vs-authority.md).

A fixture that removes the procfs source reproduced the private pipe name refusal, then passed with the fallback. The three focused cases and both full local unit suites passed.
