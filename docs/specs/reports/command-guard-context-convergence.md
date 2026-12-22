Harm. One reset in a disposable repository escaped the guard. One remote cleanup and two local commands were reported wrongly refused.
Smallest change. Use the existing command reader to distinguish literal arguments, protected targets and plain text.
Left out. No live removal, no change to installed guards, and no alternate cleanup route.

# Command Guard Review

## ELI10 Overview

The guard should catch a dangerous command even when its words are separate. It should let someone write a note about that command.

## Review iterations

1. The author reproduced the split argument problem using text only and checked the reported command shapes. The three installation paths need the same rule.
2. No Security Stalls concurred on c9976b4d after 91 text checks on the template. All 54 protected examples were refused and eight safe examples passed. The other 29 decisions were unchanged. A named relative descendant such as .instar/state now passes like its absolute form. An ordinary removal with a dot can incur an extra Python startup. The cost was not measured.

## Scope of review

The author checked synthetic input against the template and both extracted scripts. No candidate command was run.
