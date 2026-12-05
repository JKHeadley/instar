# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The registered GitHub commit comparison (`compare_commits` through the Codex connector) is now classified as a read, both on the server and in the installed external-operation hook. Only its two registered full tool-name spellings match, and they sit outside the effect table, so no grant route or same-level approval step is added. Before, its name fell through to the unknown-action rule and was treated as a change, so a plain look at the difference between two versions of the code became an owner approval card. Only that exact action changes: lookalike names, other connectors and every real GitHub change stay governed as before. Existing agents receive the hook change through the always-overwritten built-in hook on update.

## What to Tell Your User

You will no longer get an approval request when I only compare two versions of the code on GitHub. Anything that actually changes something on GitHub still asks you as before.

## Summary of New Capabilities

None. One read-only GitHub action stops producing a false approval card.
