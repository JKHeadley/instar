# Freeing space from finished work on the Studio

A worktree is a separate Git checkout used to work on a change. Old checkouts can build up on the Studio even after their changes have merged.

The proposed cleanup waits until a pull request has merged and its checkout has been idle for at least 24 hours. It checks that the checkout still points to the expected commit and has no local edits, active session, owner hold, or shared dependency. If any of those checks are uncertain, it keeps the checkout.

Before removing an eligible checkout, it saves local evidence such as logs, screenshots, and receipts in a compressed archive and verifies the archive. Dependencies and other files that can be rebuilt can go with the checkout. The branch and any backups stay available.

The first rollout will only report what it would remove. The report will explain each decision and later show how much disk space removal actually recovered.

The first build is a command that reads a saved snapshot and prints what it would release and why. It cannot archive or delete anything. If the snapshot cannot prove that a checkout is clean, merged and idle, the report explains why it would keep it. Automatic cleanup is a separate proposal.

The command can also be told which moment to judge the snapshot at, so an old snapshot can be replayed. That time must be written in one exact form, such as 2026-12-06T08:00:00Z. Anything vaguer, like a bare date, is refused instead of guessed. Saved example snapshots cover each kind of case: ready to release, merged too recently, out-of-date evidence, evidence for a different commit, and no evidence at all. Tests run the command on them and check that it never changes the snapshot file.
