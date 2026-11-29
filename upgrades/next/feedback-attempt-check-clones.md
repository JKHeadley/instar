## What Changed

The automatic fixer's check copies can now pin their code version. When the fixer tests its own change, it makes separate copies of the code for the before test, the after test, the style check and a reference run. A safety guard recognised only the before-test copy as the fixer's own, so it refused the same version pin in the after-test copy as if it were the live source code. Every attempt that reached testing stopped there and stayed in "verifying". The guard now recognises all four check copies. Nothing else it allows has changed.

## What to Tell Your User

The automatic fixer can now finish testing its own fixes and open a pull request. Before this, an attempt that wrote a fix would stop partway through testing and wait indefinitely.

## Summary of New Capabilities

Fixer attempts that pass their before and after tests can reach a pull request.
