# A signed build on every landing (plain overview)

## What was asked

The Chief of Staff asked for every change that lands on the main branch to get its own installable, signed build automatically. Today, while the release is on hold, landing a change produces no build at all. Someone has to start one by hand, and on 8 December that wait cost about an hour before the Studio could be updated.

## What this change does

When a change lands on main and the release is on hold, the publish workflow now starts the existing signed-build run for that exact change by itself. That run is unchanged. It builds, signs and publishes the build under a separate test label (`signed-candidate`), never the label people install by default. If main has already moved on to a newer change, this landing starts nothing, because the newer one starts its own build. Builds for landings wait in their own queue, so a later landing cannot cancel a build that is already waiting.

## What it does not do

It installs nothing on any machine, publishes nothing to the default label, and needs no new permission beyond starting this one workflow. Undoing it means reverting one commit.

## How it was checked

One independent reviewer read the whole workflow and found no real harm. There is no loop, no wrong version reaching users, no injection and no cost on this public repository. The publishing environment was read directly: no required reviewer and no wait timer, so an automatic build does not stall.
