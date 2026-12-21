# Convergence Report — Check project decisions on deployment

related-work-review-sha256: e1aab533366131e22571125efef03623b2811c61d2d493b8f34701bd16fc0eab

## Cross-model review: codex-cli:gpt-6.1-sol

Direct read-only Codex reviews completed in rounds one and three. The third review concurred on that design. Both configured review wrappers timed out during the original three rounds and again on the amended design. No independent Claude verdict was obtained. Three internal reviewers covered six perspectives and the standards inspector checked the revised design.

## ELI10 Overview

An agent sometimes has to decide whether it is working on the right project before it sends a change. The command check now asks its own server and reads the answer. An explicit refusal stops the command. A warning asks the agent to verify the destination.

If the server is restarting, the agent may need to try again later. Someone opening a copy of a project without a configured agent sees a reminder that the check did not run.

## Original vs Converged

The first draft looked in the current checkout. That could miss an agent working in another folder. The guard now uses the agent home or installed hook location. A second review found that fresh clones can include the hook even when they have no server configuration. The final version distinguishes that case and includes the request code directly in each hook.

## Iteration Summary

| Round | Reviewers | Design changes | What changed |
| --- | --- | --- | --- |
| 1 | Security, integration, adversarial, decision and test reviewers | 2 | Resolve the installed home and remove the project build fallback. |
| 2 | Independent command guard reviewer | 2 | Handle clones explicitly and remove reliance on a separately installed helper. |
| 3 | Six internal perspectives and direct external review | 0 | Concurred on the revised design for isolated tests. |
| 4 | Security, integration, timing and experience review | 1 | An already refused request could still wait behind a slow description lookup. |
| 5 | Six internal perspectives and standards inspection | 0 | Local push blocks run first and project refusals stop before lookups. |

## Proportion

Tier 2. Five source files and five test files. Five of six rounds used.

## Left behind

- An ambiguous mention handed to an interpreter can still trigger the check. Plain message data is distinguished by the existing parser.
- A missing configuration without an explicit agent home cannot distinguish a clone from a manually started installation that lost its configuration. The warning calls for verification.
- The request budget bounds waits. Process scheduling, synchronous reads and later checks can exceed the remaining time.
- The incomplete JSON test covers a truncated document. It does not simulate an interrupted HTTP stream.
- Actual engine warning delivery and a slow warning followed by a real later check remain rollout checks on disposable agents. The project check cannot establish a remote destination or grant approval.

## Full Findings Catalog

The six lenses covered security, integration, adversarial inputs, prior incidents, capacity and decision completeness. The worktree and clone findings changed the design as recorded above. The false refusal on a busy server led to a shared wait budget. Tests include a delayed answer, a late answer, a stalled credential read and an oversized decision.

The standards inspection raised the command matcher, timing, buffer sizes, manual checks and user retries. Existing trigger coverage stays conservative pending parser review. The outer engine deadline constrains recovery. The precise delay and size limits are engineering choices that can reject slow or large answers. They limit repeated work and memory consumption. A refusal leaves the caller in control of any new attempt. The check never resubmits the original command. Manual project inspection is interim operating guidance and cannot qualify the change for rollout.

## Subsequent screen correction

The original review preceded a screen that found refusals of quoted examples. The revised design uses the existing classifier on text matches, keeps checks on classification errors and preserves the reason for a local hard block. A known refusal now stops immediately before slower lookups. Both successful exits require clearance. The last two rounds were internal. No new external verdict is claimed for the amendment.

## Experience fit

People writing a commit message or printing an example need no deployment decision. The existing parser distinguishes those cases from a real action beside the message. Unreadable input retains the check because it cannot establish a data-only operation. This conservative choice can still stop a harmless command. The agent owns recovery after a temporary outage and must never automatically replay a deployment.

The standards inspection checked 111 standards and confirmed the governing principle. It flagged ambiguous matches, retry timing, memory limits, manual checks, recovery and graduation. The fixed bounds are engineering choices within a five-second hook deadline. Oversized inputs are refused whole. The timing sample supports a margin without proving its exact size. Manual destination checks remain interim guidance. No exemption from live qualification is assumed. The graduation question stays open before rollout, with engine proof required on disposable agents. This review covers private tests only.
