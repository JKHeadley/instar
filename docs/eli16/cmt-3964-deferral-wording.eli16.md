# CMT-3964 follow-up: a calmer update notice (ELI16)

When an older Instar updater installs a newer version, the new version tells it, "I'll finish setup when I start." The old updater shows that message to the person under the heading "Migration warnings".

The old wording sounded like something had failed. It also told the person to run a command, but most of our operators only use a phone.

The new wording says what will actually happen: "Setup will run when the new version starts. After an update, you don't need to do anything." The command is still there, at the end, marked "For agents", for the rare case where the version did not change.

The message stays in the same place on purpose. That spot is the only one the old updater shows, so moving it would hide the notice completely.

A test checks that the sentences meant for people never contain a command. A second change only fixes an out-of-date code comment that described the old setup flow.
