<!-- bump: patch -->
## What Changed

The guard recognizes a destructive reset passed as separate arguments.

## What to Tell Your User

The safety check missed a command that discarded local changes in a test repository. Python passed the program and its arguments as a list. The check looked for the same words in one line of text. It also stopped three ordinary tasks. One named a single folder on another computer, one named a local cache inside a hidden folder, and one wrote a note describing a command.

The guard now reads literal arguments in direct Python process calls. It can tell a named cache from the current folder and recognize a single, fully spelled out folder below an agent on a remote Mac. It also recognizes a timestamp in a note. Other commands embedded in an expanding note still receive scrutiny.

The check runs before a command starts. A refusal leaves the files in place. You still need to verify which machine and folder you intend to change. The guard cannot predict arguments a program builds at runtime or check where a remote link points. The update does no cleanup itself.

## Summary of New Capabilities

Existing command checks distinguish a named cleanup from a broad deletion.

## Evidence

The author supplied inert examples to all three hook versions.
