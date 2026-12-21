# Upgrade Guide — vNEXT

<!-- bump: patch -->
<!-- internal-only -->

## What Changed

The post-publish smoke test now runs in its own GitHub workflow, `publish-smoke.yml`. The release workflow starts it after the release commit is on main and then ends. Release runs go one at a time, and the smoke test waits for npm to show the new version (a median of about ten minutes, up to 45), so the next landing's release used to wait for it. The test itself is unchanged: it installs the published version into an empty folder and checks that it starts, and its own run turns red when that fails. If it cannot be started after three tries, the release run turns red.

## Evidence

GitHub's run times for the last 59 release runs (2026-12-20 10:28Z to 2026-12-21 15:56Z): 13 were created while the previous release run was still open, 5 of them for more than 10 minutes. The longest wait was 26.7 minutes, behind a smoke test that failed after 45. Unit tests pin that no job of the serialized workflow runs the smoke test, that the version is handed over only after the release commit is pushed, and what happens when the start fails.
