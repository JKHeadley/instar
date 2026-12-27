# A second change can be tested at the same time, on borrowed Linux machines

## What Changed

With the setting on, a waiting change that needs no Mac is tested while the first machine tests another one. The long part runs on ten borrowed Linux machines.

## What to Tell Your User

Nothing. It is off until the program is named in the settings.

## Summary of New Capabilities

With one setting, a waiting change that needs no Mac is tested on machines of the code host while the first machine tests another one. The setting is absent by default.

## Evidence

On 27 December 2026 all 359 named test files passed with the change, and without it exactly the 42 planned cases failed. Measured before with the same division on ten borrowed machines, twice, on 27 December 2026: 14 minutes 49 seconds and 14 minutes 48 seconds from start to end; the slowest part took 611 and 601 seconds, the fastest 386 and 378. Each of the 7,010 test files ran exactly once in both. The second run was green in all 113,573 cases; the first had one red case, a stand-in job of that test whose line is lost now and then on these machines, also without this program. Sixteen parts took 12 minutes 31 seconds, because at most 20 machines run at once for the whole project; so it stays at ten. An answer counts only when every test file has exactly one result for the same files and the same version of Node. Everything else gives the change back to the front of the line, without a red and without a counted attempt. After silence nothing goes out for an hour; after three false reds in ten, for a day.
