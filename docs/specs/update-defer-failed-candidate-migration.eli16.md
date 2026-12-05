# Updates should use the new version’s migration code

An update first installs the new version, then asks that version to update any files needed for it to run. When that command fails, the old updater has been trying the same work with its own older code. We found that this older code can remove custom Codex hook entries even though the new version knows how to preserve them.

The repair removes that older fallback. If the new version’s command fails, the updater reports that the migration is pending. The installed version gets its normal chance to migrate at startup. The fix changes updater processes that run the repaired code. It cannot reach back into an old process that already loaded the dangerous fallback, which is why the first transition on Studio needs a separate rehearsal. The test puts a custom hook into a disposable project, forces the new version’s migration command to fail, and verifies that the previous process leaves the custom file alone.
