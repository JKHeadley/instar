# Convergence Report — Scope-coherence counter per session

Spec: `docs/specs/scope-coherence-per-session.md`. Author: echo (Project Alignment session). Assigned by the Chief of Staff on 29 Nov 2026 at 05:34 PT (message 2924bf38). Credits outside pull request #133 by brianjones.

## Cross-model review: PARTIAL (codex-cli, gpt-6.2-astra; Gemini not signed in)

GPT reviewed every round from 1 to 15. Its verdict was "serious issues" through round 14 and "minor issues" in round 15. All three round-15 findings were then applied: the reset's authoritative `resetAt`, removing the checkpoint from Codex's Stop hooks, and a barrier test. Those final edits have not been re-reviewed by GPT. Gemini didn't run because it isn't signed in on this machine.

## ELI10 Overview

Instar has a small check that nudges a coding session to re-read its plan after a long run of edits. It counts the edits. Today one count file is shared by every session on a machine, so one busy session can trigger the nudge in a quiet one. The start-up step that is supposed to clear the count also looks broken: it doesn't send the server password, so the server refuses it.

This change gives every session its own small count files, in a folder per machine. The start-up clearing sends the password and runs only on a real start, not on resume or compaction. Codex sessions stop reacting to other sessions' edits, and Codex counting moves to a follow-up item. Old files are cleaned up only on positive evidence that they are safe to remove. Every failure mode leads to a later nudge or an "unknown", never a false nudge.

## Original vs Converged

The first draft, round 1, had one JSON file per session, a shared fallback, an unauthenticated reset, and claimed that Codex was counted. The design that converged is:
- per-machine directories, and two files per session, each with a single hook writer;
- writes only when a value changes, with a guard against late writes keyed on `resetAt`;
- server-side cleanup through `SafeFsExecutor`, by session, with a 1,000-session target;
- removing a peer's directory only when the registry confirms that machine retired and its files are 7 days idle;
- a proxied-on-read posture with a pool read;
- a rule module shared by the hooks and the server, with both a list parity test and a behavioural parity test;
- an authenticated session-start reset, only on `startup` and `clear`;
- the Codex checkpoint unregistered;
- a migration that moves the legacy shared file aside.

Designs tried and dropped along the way:
- append-only logs with line caps, which switched the nudge off for long sessions;
- creation locks, which brought stale-lock races;
- a machine-local posture, which would have widened a closed constitutional list;
- a "unified" label, which was relabelling rather than a posture;
- stamping the machine inside each file, which needed reads and broke on unpaired machines;
- deleting other machines' files by age, which could hit offline machines.

## Experience fit

The checkpoint is a prompt, not a gate. With this change it fires only on the session it measures. The owner sees nothing new, and no notice is raised. Problems show up in `GET /scope-coherence` (`resolver`, counters, `truncated`) rather than as alerts.

## Iteration Summary

| Round | Internal reviewers with a DESIGN finding | GPT verdict |
|---|---|---|
| 1–3 | not run (the earlier session couldn't start reviewers) | serious ×3 |
| 4 | 6 of 6 | — |
| 5 | 4 | serious |
| 6 | 3 | serious |
| 7 | 2 (closed constitutional list) | serious |
| 8 | 4 (posture label) | serious |
| 9 | 2 (machine stamp) | serious |
| 10 | 0 | serious |
| 11 | 3 (retirement test) | serious |
| 12 | 0 | serious |
| 13 | 0 | serious |
| 14 | 0 (3 run; all clean or precision only) | serious |
| 15 | — | minor; fixes applied |

The internal reviewers (security, scalability, adversarial, integration, decision-completeness, lessons-aware) ran on the authoring session's model, Opus 5.5. The Standards-Conformance Gate ran in rounds 1–2. Per-round findings are in `docs/specs/reports/scope-coherence-per-session-r<N>-<reviewer>.md` and `-r<N>-gpt.json`.

## Full Findings Catalog

These are the most important findings, each resolved:
- The start-up reset never authenticates (four reviewers independently, round 4). This reframed the problem; a real-run test confirms it.
- Codex had no collector (round 4), its count could only rise (round 5), and its silence depended on the two engines resolving different ids (round 15). Fixed by unregistering the checkpoint on Codex.
- Line caps switched the nudge off for long sessions (round 4). Fixed by dropping the logs.
- A child process inherited its parent's count (round 5). Fixed by putting the hook's own `session_id` first.
- A cooldown could be lost to the sweep or to a collector write (rounds 5–6). Fixed with separate files and per-session eviction.
- Widening the closed machine-local list (round 7) was avoided, and the posture is now proxied-on-read with a real pool read (rounds 8–10).
- Cross-machine deletes (rounds 8 and 10) were fixed with per-machine directories, deletion on confirmed retirement only, and a 7-day idle guard against a stale registry (rounds 11 and 14).
- Unchecked machine ids, symlinks and peer answers (round 10) are now pattern-checked, inspected with `lstat`, and accepted only in the documented shape.

## Proportion

One accepted race remains: two concurrent increments in the same batch can collapse into one, and that is stated and tested. Every remaining failure mode delays a nudge or shows "unknown". None causes a false nudge or a false zero.

## Left behind

- The checkpoint can block the first Stop for one turn. This predates the change, is outside #133, and was routed to the Chief of Staff (message 9d238e72).
- Codex counting is a follow-up, a tracked commitment at approval with Project Alignment as reviewer and a review date of 6 Dec.
- No config switch turns the checkpoint off, which is unchanged from today.
- The existing thresholds are unchanged.

## Convergence Verdict

**Converged** for the internal reviewers. Rounds 12–13 had no DESIGN findings from any of the six. Round 14 had no DESIGN findings from the three that ran; decision-completeness and lessons-aware were fully clean.

Cross-model review was partial: GPT reached "minor issues" in round 15, and its three findings were applied without a further GPT round. Gemini was unavailable. No open questions remain for the owner.
