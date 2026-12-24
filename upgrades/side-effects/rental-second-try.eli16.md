# A second try for a paired test run

Change class: correction — corrects: observed: one paired verification of 107,374 tests was lost to three time limits — surface: local verification of ordered changes

Two computers can share the tests for a pair of changes. One of them is rented for that run. In an ordinary run, a test file that fails may run once more on its own, because a busy computer sometimes makes a good test too slow. The shared run had no such second try. One slow start could throw away the whole run and the money spent on it.

The shared run now follows the ordinary rule. The file runs again only when the change under test cannot have caused the failure. If it fails again, the run fails. The result lists each file that needed a second try, so nobody has to guess.

The small Mac also stops running its three groups of tests at the same moment. That had filled its memory.
