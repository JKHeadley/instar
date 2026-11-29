# Windows Chrome file picker and secret input

## What Changed

The Windows normal Chrome helper can select an authorized local file in Chrome's verified Open dialog and cancel the current owned dialog. The helper checks the site's exact origin, the reviewed record, and the native dialog before it requests selection. The Windows task bridge now passes secret input through a bounded per-call pipe and discards raw child output for secret commands.

## What to Tell Your User

On Windows, when you authorize your agent to upload a specific document, it can use Chrome's normal file picker on the verified form. The agent checks the site after selection to confirm whether the document arrived. The Windows bridge also avoids writing secret input to a temporary file.

## Summary of New Capabilities

- Select a specific authorized file or cancel the verified Windows Chrome Open dialog.
- Pass one secret input line across the Windows task bridge without a temporary input file.

## Evidence

The disposable Windows receiver verified the exact file count and bytes, including when two harmless native file rows had been selected first. Focused tests cover the wrapper, managed updates and fresh installation. The secret-input fixture preserved the child exit code and relayed no raw output even when the child wrote heavily to both streams.
