# A withdrawn machine leaves the list of promises

## What Changed

The list of promises over all machines leaves out a machine that was withdrawn. The answer says in `withdrawnMachinesLeftOut` how many were left out. The copies stay on the disk.

## What to Tell Your User

Promises of a computer that you took out for good no longer show up as open and late.

## Summary of New Capabilities

The merged list of promises tells how many withdrawn machines it leaves out.

## Evidence

One new case in the existing unit file: a withdrawn machine is left out, one that is off and one that is not listed stay, the copy stays on the disk, and an unreadable list leaves out nobody. One new case in the existing end-to-end file reads the merged list through the served route.
