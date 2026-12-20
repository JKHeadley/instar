# Test Peers Keep Their Address When the Network Changes

**Change class:** correction — corrects: observed: 45 graph test cases failed in one full run because the laptop running them changed networks — surface: the graph test peers use one fixed private address that leads to the machine itself

## What this is

Some of our tests start two copies of the agent on one machine and let them talk to each other. The rules for such partners do not accept the address that means "this same machine". So the tests used the address the machine has on its Wi-Fi.

## What went wrong

On 20 December a laptop changed Wi-Fi while it ran all tests. For some minutes it had no address, or a new one. 45 tests failed, although the change being tested had nothing to do with it.

## What changes

The tests now use one fixed made-up address. A small helper makes sure that a connection to it goes to the same machine. The rules being tested still see an ordinary private address, and the tests check the same things as before.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the history of the two graph helpers and of the fetch guard, and every use of the machine's interface list under tests on main
- **Found:** 2026-12-09 the fetch guard refused the machine's own address and 175 integration tests failed; 2026-12-10 #4522 made the guard admit the addresses the machine has when a test file starts
- **Differs:** the earlier change still depended on the machine's address staying the same; this one does not use the machine's address

## What to decide

No action is needed from the owner.
