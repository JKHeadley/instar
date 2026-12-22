# The SQLite repair keeps the other packages

Instar uses a small database module called better-sqlite3. It is built for one version of Node, the program that runs Instar. If Node changes, the module stops loading, and Instar repairs it by itself.

The repair used the command `npm install`. That command does more than install one package. It also tidies the folder: it removes every package that is not on the folder's list, a file called package.json. Some folders have no such list, for example a folder of packages that several test runs share. There the command saw no list, treated everything else as clutter and deleted it. That happened on 21 December 2026, and test runs that needed the folder stopped working.

Now Instar looks at the list first. If the list names the database module, or Instar itself, it uses the old command. If there is no list, or it names neither, Instar uses another command that repairs only the database module and leaves everything else alone. That command also tries to download a ready-made copy first, so most machines need no compiler.

What this does not do: it does not stop a test from starting a real repair. It only makes that repair safe for the other packages. It has been tested with a fake npm, not with a real broken module.

To undo it, revert the change. Nothing else needs repair.
