# An agent can keep a shorter section of its startup instructions across updates

## What Changed

During conversion or refresh, use a local copy for a matching core heading and put the current original in a separate reference file.

## What to Tell Your User

You can leave your instructions alone. If your agent keeps a short version of a core section locally, the next refresh uses it and saves the current full text for reference.

## Summary of New Capabilities

An agent can keep a shorter text for one section of its start rules in .instar/context/own-sections/.

## Evidence

Without the change, five planned comparisons fail. Conversion misses the short section and its indexed original. Multiple choices are ignored. A later revision cannot refresh the separate original. Repeated updates leave the long rules in place. The edit and withdrawal case fails before withdrawal because the local text never appears. Without a local section file the rules an agent gets at its start, and every reference file, are the same byte for byte as before; one case compares them. The other cases use competing and invalid files, change the supplied document, repeat an update and withdraw a revised reminder while keeping notes below the generated block.
