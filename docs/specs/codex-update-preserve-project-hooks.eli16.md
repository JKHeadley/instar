# Why this update leaves Codex hooks alone

A Codex project can put your commands and Instar’s built-in commands in the same hook group. The updater used to replace that group and could remove your commands along with its own. This repair keeps the project’s registrations in place while still updating the scripts Instar owns. We will test the Studio’s older updater on a disposable copy before updating the live machine.

The hook file tells Codex which checks to run, and the scripts contain the checks themselves. The updater still refreshes those scripts. It leaves your project’s list of checks and the decisions you’ve made about trusting them in place. If the project never had a hook file, the updater leaves it absent. Fresh setup can still register hooks.

On the Studio, we will test the actual path from the installed version through the first restart, including the older updater’s fallback. We will compare the custom entries byte for byte and check they are in the same positions. The new package also includes an earlier fix for time spent waiting on terminal input. After the restart, we will exercise ordinary input and check whether those specific waits are gone.
