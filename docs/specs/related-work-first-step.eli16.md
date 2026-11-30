# Related-work review: ask for the smallest useful first step (pilot)

## What changes

Before an agent builds something, the spec review already asks it to look for related work: existing projects, specs and pull requests it should reuse, extend or set aside. A post-mortem of the Layered Summaries project found a gap. The team chose to build a dedicated launcher and test harness before checking whether an existing route could answer its first question. When one step was blocked, waiting for that blocked step also delayed work that was already allowed.

This change adds three questions to that same related-work review, as a pilot on the next five specs. What is the smallest useful result? Which existing route or simpler approach can answer the first question, and what concrete requirement would it fail? If one step is held, what useful work is still allowed now? The answers go in the spec's Related work section, beside the existing reuse decisions. The convergence report records whether the answers changed the decision or the first step.

## Why it is safe

It adds wording only. There is no new review stage and no new gate, and nothing is refused because of it. A blind replay of four cases showed the questions led reviewers to smaller, more concrete first steps and an explicit list of work that could continue during a hold, at about the same effort, without weakening a guard that was justified. After the fifth spec, the Chief of Staff decides whether the questions stay.
