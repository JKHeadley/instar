# Side effects: Design Standards feedback checks (three commits read together)

## Summary

This group record covers the three Design Standards commits that ride as one car: feedback entry shape and rule links, the feedback changelog and history check, and an optional `--feedback` preview in the manual design inspector. Each commit has its own trace and side-effects review. The landing check flags four protected design-check paths (`src/commands/designInspect.ts`, `src/designGate/feedbackHistory.ts`, `src/designGate/feedbackRuleLinks.ts`, `src/designGate/gitInspection.ts`) and wants one record covering all four. This file is that record. It adds no code.

## What the four paths do together

- `feedbackRuleLinks.ts` and `feedbackHistory.ts` are new, pure readers. They take Markdown and a parsed standard and return typed findings. They decide nothing, write nothing and call no other module.
- `gitInspection.ts` reads the `docs/design-feedback/` folder at the two pinned commits with `git ls-tree` and `git cat-file`, only when `feedback` is asked for. Its existing path, deadline and capacity refusals apply to the new reads.
- `designInspect.ts` passes the new `--feedback` option through. Without the option, output and exit codes are unchanged.
- No automatic gate, merge rule or approval reads any of this. It runs only when a person or agent runs the manual inspector with `--feedback`.

## Decision-point inventory

None added to any automatic path. The manual command's new findings use its existing exit codes (1 for findings, 2 for unavailable).

## Class-Closure Declaration
- **Class:** unbounded-self-action
- **Closure:** n/a. Nothing here runs on its own; only a manual command invokes it.

## Second-pass review

**Reviewer:** Scaling the Test Line, CONCUR (be3d34a6, for ae91dea7..85728f05, 9 Dec 01:22; it replies as session echo, confirmed by 4b50d57e). It found the four protected paths read-only: two pure parsers and a bounded Git-object reader, invoked only by the manual `design:inspect --feedback` option, labelled as not merge-authoritative, and read by no automatic gate. No named real harm.

## Rollback

Revert the car. The three commits touch only the manual inspector and its new readers.
