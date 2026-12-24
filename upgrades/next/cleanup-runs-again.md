# Automatic disk cleanup no longer switches itself off

## What Changed

When a disk runs short, the server clears package caches that rebuild themselves. After three cleanups that each freed less than one percent of the disk, it only planned further cleanups and removed nothing until the shortage was over. One extra attempt was allowed for each shortage, and an attempt that met a running npm used it up. The cleanup now keeps running: at most once in six hours, never while npm or Xcode works. The notice says when cleaning is not enough.

## What to Tell Your User

On a full disk your agent keeps clearing the caches it may clear. If that is not enough, its notice says so.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On one machine the extra attempt of 21 December 2026 met a running npm and freed 0 bytes. All 5 automatic runs after it removed nothing, and 4 of them had listed 1.7 to 4.9 GB of npm cache. A new test repeats that order: an attempt that meets a running npm, then an idle npm; the second one now cleans.
