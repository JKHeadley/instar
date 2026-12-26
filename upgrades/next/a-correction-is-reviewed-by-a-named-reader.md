# A correction is reviewed by a named reader, not closed by the model alone

## What Changed

When you correct your agent, the review of that correction stays open until a named agent session has read it and answered two questions: which rule was missing, and which step let the mistake through. Until now the model could close it alone.

## What to Tell Your User

Nothing to do. The feature stays off until it is switched on. It makes no cards for you. If an answer would make a rule softer, the decision stays yours.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Counted in the change itself: 219 lines added and 396 removed in the source files. Eight situations were run through the engine, its store and the real ledger with invented corrections on 26 December 2026, among them a correction that comes back, a relaxation without any proposal, and a finished action; each ended as described here. Nothing was tried with real corrections. After the installation and the separate switch, the first real review can be read with its reader, both answers and the reason. Cases for the reader: a refused decision without a name, without both answers, without a reason or without the revision, each leaving the review and the correction as they were; the wrong session; no reader in the settings; two decisions at the same moment; owner first and reader first; a late answer or a late failure of the model; a relaxation that stays parked until the owner has answered the question about the rule itself, also when the model never proposed anything; a finished action that closes nothing; a copy from another machine; an old review that stays untouched; a review closed without the owner that opens again when its correction comes back, tried with the real ledger. For the handoff: once a day, only when it was delivered, without the text of a correction. One case goes through a real server from the correction to the decision.
