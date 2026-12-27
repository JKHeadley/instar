# A new agent clears the download cache from the start; build files and old transcripts have their own switch

## What Changed

The automatic cleanup is on by default for the npm download cache over 5 GiB and for leftovers of interrupted updates. Xcode build files and old conversation transcripts each have a switch of their own, off by default: monitoring.diskSteward.prune.xcodeBuildFiles and monitoring.diskSteward.prune.oldTranscripts. This is for agents that are set up from now on. An agent that already cleans keeps all four kinds, and one whose settings say off stays off, also when that is only the earlier default: do not expect freed space there.

## What to Tell Your User

A new agent now clears the download cache of npm by itself when it is over 5 GiB, before the disk gets full. It fetches again what it needs. Xcode build files and old conversations are only cleared when you ask your agent to switch that on. If your agent already has a setting for this, nothing changes.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The size of the npm cache on the day of the report was measured then: 13 GiB on 7 November 2026. Whether the cleanup is on without anybody doing something is a yes or no, and the source says no. By itself the cleanup clears the npm cache and update leftovers and leaves an old build folder alone. Each switch brings back exactly its own kind. A cleanup somebody asks for also takes old build files, but never old transcripts without their switch; a plan counts the same kinds and removes nothing. After the update an agent that cleaned before has all kinds on, its own "off" for one kind stays, and an agent that was off is off. A second update changes nothing more. A new agent whose cleanup is switched off and on again keeps build files and transcripts off.
