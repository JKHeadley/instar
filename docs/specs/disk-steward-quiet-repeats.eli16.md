# Disk warnings that back off — Plain-English Overview

## The problem in one breath

When a machine's disk got very full and there was nothing the agent could safely delete, the disk watcher kept posting the same warning every two hours, day and night. On Nov 11 the Studio and the Laptop were both in that state, so the Disk space topic filled with identical messages that said nothing new.

**Since 2026-12-28 this goes further:** a warning that was already given is not posted again at all. One shortage is told when it begins, when the disk is full, and when it is over. The waiting times below now apply only to the cleaning rounds in between, which go into the record.

## What already exists

The disk watcher (Disk Steward) checks free space every 15 minutes, warns at three levels (warn, escalate and critical), tries a safe cleanup first, and posts to the Disk space topic. Plain warnings already waited longer between repeats; the two serious levels did not.

## What this adds

Every level now waits longer each time it repeats a warning that has nothing new to say: twice as long each time, up to once a day for the serious levels and once a week for plain warnings. The moment the disk drops by another 2% (about 18 GB on these machines), the wait resets and the next warning comes quickly.

## The new pieces

One small rule for how long to wait, one remembered number (how much was free at the last warning), and a check every 15 minutes for a real drop since then.

## The safeguards

A new shortage and a full disk are each told once, and the end is told after the disk has been fine for a day. The step to serious only makes the cleaning more frequent. If uploads were possible again for at least a day and the disk then gets full once more, that is told again. A warning that could not be sent is tried again, and it never holds back the word that the disk is full. A restart repeats nothing. The cleaning rounds and the thresholds stay as they are.

## What ships when

All at once, in the next release; every agent gets it on update with no setting to change.

## What you actually need to decide

Nothing. This only makes repeated warnings quieter when they carry no news.
