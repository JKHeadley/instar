# Side-Effects Review — macOS real click and key press for normal Chrome (chrome-input.sh)

**Version / slug:** `mac-real-click`
**Date:** `2026-12-11`
**Author:** `echo` (builder helper)
**Second-pass reviewer:** see the Second-pass review section

**Change class:** capability — ladder: not applicable: a guarded per-call input tool with no switch to stage, it acts only when an agent calls it, and a live test on a real Mac passed

**Stacked on #4603 and #4600; lands after #4603.** This tree carries #4603's change (the slow test files, group 55 to 60) and #4600's change (the Codex idle-busy fix) underneath this car, all unchanged, so no landing voids another's verification. #4603's files are identical to a true merge of its head 45a9726c onto 41065bb9. #4600's files are byte-identical to its head fa97384b, and this car's files to its screened commit 178b2a93. No two of the three share a file.

## Summary of the change

The owner's ruling on 11 Dec 2026: the Windows driver (`native-drive.ps1` via `ndrive.sh`, SendInput) and the Linux driver (`x-drive.py` via `xdrive.sh`, XTEST) could give a real user-level click, but the macOS tools could only run JavaScript in the page. A control that answers only a genuine click (user activation: a menu, a "Sign in with Google" popup) was therefore a wall on a Mac, and the agent stopped itself on a false blocker.

New `src/templates/scripts/browser/chrome-input.sh` (installed by `installBrowserScripts` through the new `MACOS_INPUT_SCRIPT_NAMES`, always overwritten like every browser helper): `click <x> <y> <origin>`, `key <name> <origin>`, `type <origin>` (one stdin line) and a read-only `check <origin>`. The events are posted with CGEventPost at the HID tap from the system Python through ctypes; the window is brought forward with `NSRunningApplication.activateWithOptions` through `osascript -l JavaScript`. No new dependency (cliclick is not used). The `/normal-chrome-browser` skill gains a macOS input section and four reworded sentences (the "Where it runs" line, the macOS focus sentence in the shared rules, the capability note, and the macOS sentence in section 3), delivered to installed skills by the new `PostUpdateMigrator.migrateNormalChromeMacInput` (section inserted before the Windows heading, old sentences replaced only where verbatim; idempotent on the section heading). A feature note `src/data/awareness/mac-real-click.md` tells agents the Mac can click. The script is declared non-blocking in `scripts/blocking-decision-surfaces-baseline.json`.

## Decision-point inventory

- `chrome-input.sh` input gate — add — refuses its own input on: platform, arguments, profile jail, latch, Accessibility permission (read only via `AXIsProcessTrusted`), operator active (HID input in the last 30 s that it did not send), wrong origin, account-action review signal, page zoom, focus not taken, window not frontmost / not the checked one, point outside the page area or covered, another app's panel over the window for keys, another input call running. Each refusal withholds only this tool's own input; it gates no message, session or other agent.
- `migrateNormalChromeMacInput` — add — a content migration of one built-in skill file; no decision over agent behaviour.

---

## 1. Over-block

- A page zoomed away from 100%, or with a docked side panel, is refused (`ERR page-zoom`) because page coordinates no longer map to screen points; the message says to reset the zoom.
- Any visible window that covers the click point is refused, including a transparent overlay with non-zero alpha from a screen tool. Conservative by design; the message names the cause.
- The 30-second idle rule refuses while a person is at the Mac. The tool discounts input it posted itself (its own last-post time), so a click followed by typing within 30 s is not refused. There is no unattended-machine override on macOS in this change (Windows honours one only with an operator record).
- On recent macOS, `activateWithOptions` from a background process may not bring the window forward; then the call refuses with `ERR focus-failed` and nothing is sent. Measured live on 11 Dec 2026: it brought a background throwaway Chrome forward on the Studio.

## 2. Under-block

- Check-then-act window: the origin and geometry are read, then the window is activated and the window list re-read just before posting. A same-window navigation in the ~0.5 s between the page read and the post is not caught (the window identity and bounds still match). Windows and Linux have the same shape of gap.
- Keyboard focus inside the page is the page's: `type` sends to whatever field has focus. The skill says to click the field first.
- The permission is the responsible app's (the terminal or tmux host). Once granted, any process under that app could post input; that is macOS's model, not widened by this change.
- `NC_INPUT_FAKE_OS` replaces the OS layer with a recording stand-in for tests. A caller who sets it gets no real input (and an activity line marked `fake`); it widens nothing.

## 3. Level-of-abstraction fit

Right layer: the input helper lives beside the other per-platform helpers and reuses `chrome-js.sh` for the page read (its envelope, origin check, account-action review signal and activity line), so the page rules are not duplicated. The decision code (page rule, window rule, idle rule, text rule) is plain Python in the script, exercised by the unit tests through the stand-in.

## 4. Signal vs authority compliance

- [x] No block/allow surface over agent behaviour: the refusals are this tool's own preconditions for sending input, the same kind ndrive.sh and xdrive.sh already declare non-blocking. Declared as such in the baseline with its hash.

## 4b. Judgment-point check

No static heuristic at a competing-signals point. The checks are enumerable facts (permission granted, seconds idle, origin equality, rectangle containment, window owner pid).

## 5. Interactions

- **chrome-js.sh:** called unchanged for the page read with `NC_CALLER_SCRIPT=chrome-input.sh`; its account-action review pair passes through.
- **Browser ledger:** a successful send touches the instance ledger like `chrome-js.sh`.
- **Skill migrations:** `migrateNormalChromeMacInput` runs after the other normal-Chrome skill migrations; a v1/v2 copy replaced whole already carries the section and is left alone (tested in the real order). The existing v3-fixture parity tests now include this step.
- **Shared rules appendix:** an edited copy that received the Windows appendix gets the macOS focus sentence updated there too.

## 6. External surfaces

- Other agents on the machine: input goes to the frontmost window only after verifying it belongs to this agent's profile; the operator's own Chrome is excluded by the jail.
- The person at the Mac: real focus changes and the pointer moves on a send. Gated by the 30-second idle rule and only for actions the operator asked for.
- macOS privacy: the Accessibility permission is read, never written; when missing, the message names the app and where the operator turns it on.
- Install base: macOS agents get the script on update; Windows and Linux agents get the file too and it refuses off macOS.

## 6b. Operator-surface quality

The only operator-facing moment is the Accessibility permission. The agent relays the app name the tool found and the one place to switch it on; it never asks the operator to run a command.

## 7. Multi-machine posture

Machine-local by design: input goes to this Mac's screen. State (latch, last-post time, lock) lives in this agent's `.instar/state/chrome-input/`.

## 8. Rollback cost

Revert and ship a patch: the next update overwrites or stops installing the script. An installed copy left behind is inert without the skill text pointing at it. The migrated skill section would remain in installed copies until a reverse migration; harmless text describing a tool that is no longer refreshed.

## Conclusion

Clear to ship. The live check ran on 11 Dec 2026, 17:23 PT, on a Mac with the Accessibility permission, nobody using it (idle about 17 hours), with a disposable profile, a disposable agent folder and a page served on 127.0.0.1. Its first run found a defect the stand-in could not show: the Dock (layer 20) and Notification Center (layer 21) keep transparent full-display windows above every app, so the click hit test counted them as covering and refused every click. The same review showed that the keystroke rule ignored every layer from 20 up, so a screen saver or lock-screen shield would not have stopped typing.

The fix, in the window rule: a new `system_shell` check skips the pointer image (cursor level, at most 128 points square) and windows at layers 20 and 21 that cover the whole bound window. A smaller window at those levels, such as a banner or a panel, still covers. For keys and text, a window at the screen-saver level or above that overlaps the window now refuses with `ERR screen-shielded`. Three new unit tests cover the shells, a Notification Center banner, and a shield or screen saver (clicks, keys and text refused, nothing sent).

The live run on the fixed script passed. The real click was trusted and opened a `window.open` popup, which only user activation allows. A second click focused the text field. 16 trusted keystrokes typed the line into it, and Enter registered once.

## Second-pass review

**Reviewer:** independent non-author reviewer subagent (fresh context), 2026-12-11 16:36 PT. First verdict: HARM. The `type` command checked the window once and then posted up to about 12 s of keystrokes; if focus moved, the rest of the text (possibly a password) would go to whichever window had focus. The input lock was also per agent, so two agents on one Mac could type at once. Both are fixed in this change:
- before every character, the script re-reads the on-screen window list and requires the bound window to still be the front window with the same frame; otherwise it stops at once with `ERR focus-lost`, exit 5, and the unknown-outcome latch is set;
- the input lock is machine-wide (`/private/tmp/instar-chrome-input.lock`), shared by every agent on the Mac.
New tests: typing stops after the first character when another app comes to the front mid-typing, and latches; typing completes while the window stays in front. The reviewer otherwise found click targeting, coordinates, secret handling, skill text, migration and tests sound. Two nits are left as they are: any input within 2 s of the tool's own last post is treated as its own; and the page geometry is read before the window is brought forward, which the window check bounds.

**Delta review of the live-test fix:** independent non-author reviewer subagent (fresh context), 2026-12-11 17:25 PT. Verdict: CONCUR. The shell exemption needs a full cover at layer 20 or 21, so banners, panels, Spotlight and alerts still cover a click. The shield and screen-saver levels are never exempt. A locked session with no Chrome window at layer 0 refuses as not-frontmost. Added on its note: a test that a layer-20 window short of a full cover, and a pointer-level window larger than 128 points, still refuse a click. Left as they are:
- the keystroke rule still ignores windows at layers 20 to 999 (Spotlight, Control Center, menus), as before this change; refusing them would also catch the menu bar where it meets the window's top edge;
- the exemption reads size and layer, not transparency. Bringing the window forward closes Launchpad, Mission Control and the Notification Center panel first.

**Test-timing fix after the M5 run (PR head ba3afca9, 1 of 838 unit tests failed, no assertion text recorded):**
- The likely cause: the test 'input that this tool sent itself a moment ago does not count as a person' pinned the stand-in's idle time to a fixed 5 s. The 2-second own-input window then absorbed the script's start-up time, and a heavily loaded machine exceeds it.
- The stand-in now accepts the moment of the last input (lastInputAt) instead, and the test sets it equal to the tool's last post. The window stays exact on any machine.
- Only the test stand-in changed; the real OS path is untouched.
- Non-author reviewer CONCUR at 20:24 PT. It found no other test in the file that depends on wall-clock time.

## Evidence pointers

`tests/unit/normal-chrome-mac-input.test.ts`; `tests/unit/PostUpdateMigrator-normalChromeBrowser.test.ts` (migrateNormalChromeMacInput block and the updated v3 parity tests); `tests/unit/normal-chrome-browser-skill.test.ts` (installer list).

## Class-Closure Declaration (display-only mirror)

Agent-authored skill text was wrong in effect: it told agents the Mac tools "cannot, and must not" give a real click, which made a capability gap read as a rule and produced false blockers. The class is closed by giving the Mac the same real-input capability the other drivers have and rewording every sentence that said otherwise, delivered to installed copies by migration. No self-triggered controller is added or modified.
