# Only tests that need a Mac wait for it, and a new leader keeps the second lane open

**Change class:** correction — corrects: observed: on 30 December 2026 changes in which one single file needed a Mac were tested whole on the one Mac and waited there one after another; main is taken as suspect after each change of the leading server; read in the code: the second test lane then gets nothing — surface: the machine that tests changes before they land and how soon finished changes are tested

These two small changes share no file and are tested together.

Changes to Instar are tested before they land. Borrowed Linux machines can do most of that work, but a change with one small part for macOS was tested completely on a single Mac. Now only the tests that can reach that part stay on a Mac, and all others run outside at the same time. Every test still runs once, and one red or missing test still means that nothing lands.

When another computer takes over the test line, it treats the main version as suspect until it has checked it itself. In that time it also closed the second test lane, although nothing had failed. Now it remembers why it is careful. If the only reason is that it is new, the second lane goes on. After a failed check it closes as before.

To undo both, revert the change.

## Only the tests that need a Mac keep to one

Lena bakes for the school party. Only her oven can bake the big cake. The cookies can go into any oven.

Until today she had a strange rule. When one big cake was on the list, she baked everything at home: the cake and two hundred cookies, one tray after another. The neighbours had five empty ovens and nothing to do.

Now she looks at the list. The big cake stays with her. The cookies go to the neighbours. Everything bakes at the same time.

She is careful. If a recipe is so smudged that nobody can read whether it needs her oven, it stays with her. If nearly everything needs her oven, she does not carry the rest around. And the party starts only when every tray is back. If one tray is missing, or one cookie is burnt, she does not say "all done".

To undo the change, revert it.

## A new leading server keeps the second lane open

Several computers can lead our test line, one at a time. Before a finished change goes to everybody, the line tests it. There are two lanes for that: the first runs on our own computer, the second gives the long part of a test run to rented machines.

When the lead passes from one computer to another, the new leader is careful. It has not seen what happened in the meantime, so it treats our main version as suspect until it has checked it itself. That is right, and it stays.

But in that time it also closed the second lane, as if something had really failed. Nothing had. The first lane simply went on, and only the second one stood still.

Now the new leader remembers why it is careful. If the only reason is that it is new, the second lane goes on too. If a check of the main version has failed, before or after the change of the lead, the second lane closes as it always did. The same holds when the record cannot be read.

Who may see or decide anything does not change, and every finished change is tested as fully as before.
