# Side effects of the dormant Studio serving trace

## Change

An incident-only recorder can correlate fixed call-site timing with independent health samples. It lives in the normal release and remains inert without both explicit startup digests and a local, owner-only, boot-bound permission marker. The change introduces no API route or default configuration. It preserves main's current queue, delivery, asynchronous waits, lease checks and error semantics.

## Risk and scope

The active recorder performs a metadata check on its local marker and can add bounded formatting and file-write work. The configured cutoff, hard byte and record reservations, exclusive consumed claim, and independent health watcher limit the window. A missing or truncated row remains inconclusive. Existing health and verifier decisions remain authoritative. The trace prefix stays outside file serving, editing and backups, including path aliases. No transcript, command arguments, identifiers, recipient names or credentials are recorded. The operator sees diagnostics only through approved local evidence handling.

## Existing controls

Deployment, signing, restart and arm are separate actions. The stable release channel and verification rules still apply. Before serving, confirm exact launcher and artifact readback and a verified rollback payload. Before arming, independently verify forwarding exclusion, current listener, verifier custody and the outside health baseline. Disarming stops capture without restarting.

## Rollback

Remove the arm marker to stop a current window while retaining completed evidence. Disable startup digests on the next authorized restart or revert through the normal signed release path. Remove the retained trace and its boot metadata after 48 hours while keeping the used claim. No config or state migration is required.

## Verification

Focused recorder, File Viewer, backup-alias, and current async delivery tests exercise the changed runtime. Independent review of the exact source checks that traced calls keep their original outcomes, queue and lease semantics. Canonical Local Verify is requested on the published head. A disposable exact-main lifecycle check and separate Identity clearance precede serving.

## Second-pass review

**Reviewer:** echo-increasing-throughput

**Verdict:** CONCUR on source commit `f9d92f027ac132e08ea8f503d441834d117de864`, base `fd50234c6a597a024a624e858f27a4a3fde728a6`, and merge tree `921b6adf8eb3cafd34595a73ca9708f1913657ea`.

The independent review confirmed that the wrappers preserve delivery ordering, lease checks, error propagation, the prepared queue's order and the hourly sweep. It also confirmed boot-bound arming, bounded local metadata, and File Viewer and backup privacy. The recorder does not cover all coordinator Git child calls. Use existing child timing evidence for those calls and treat missing rows as inconclusive. The exact rebased runtime still requires disposable lifecycle evidence and post-restart readbacks before arming.

The follow-up binds this review and adds architectural documentation. The reviewed runtime and test files are byte-identical.
