# Find earlier work in the private console

**Change class:** capability — ladder: not applicable: this read-only search uses the existing private dashboard session on development agents and adds no rollout switch

## Members

| Member | Record | Requirement |
|---|---|---|
| Private lookup | work-discovery-read.md | Check the session before and after external work. Show only authorized local messages and public pull requests. |
| Work form | work-discovery-console.md | Render text and validated links. Discard late answers after navigation or a session change. |

## Decision points

Base is main 0d02d230. The two parts of #3781 ship together. The private endpoint owns access. A visible form grants no access. The request cannot choose a recipient. A failed provider reports unavailable coverage. A partial search cannot establish that work is absent.

## Signal vs authority

A conversation is a lead. A public pull request reports its observed state. Neither authorizes action, establishes deployment or changes a record. The owner must decide what to do with each result.

unbounded-self-action: none

## Multi-machine posture

Search is machine-local by design. Only the serving machine can check its live native conversations. Other machines remain unsearched. Public pull request lookups use the same fixed repository and cache as the existing literal lookup.

## Rollback cost

Revert both members together. The prior Work view and literal lookup remain available. No stored work, credentials or schedules need conversion.

## Related work

The specification records the overlap review for #3781 and six adjacent drafts. The Work Board registry now includes the search module. The existing privacy checks still apply.

## Seen before

Main already has the approved canonical-records-and-work-discovery spec and public visibility check. It lacks the combined route and Work form. This revision carries neither the superseded review traces nor historical test credit.

## 6b. Operator-surface quality

The Work Board keeps Waiting on you first. Find earlier work places a plain-language field beside the Search button. A person can enter a subject without knowing a technical identifier. Search only reads information and has no destructive or approval action. Results use titles, short extracts and links. The coverage details expand separately.

## 6c. Delight the user

At 390 pixels the dashboard keeps both search controls in one row without clipping. The heading and spacing match the adjacent sections. The primary action is Search. No internal identifiers or raw formatting appear in the empty board. The private dashboard uses the same web form on Mac, iPhone and Android. These pictures show the narrow web layout with synthetic data. Native applications are unchanged. The pictures do not demonstrate device behavior or populated search results.

- Before: upgrades/side-effects/work-discovery-shots/work-before-390.png
- After: upgrades/side-effects/work-discovery-shots/work-after-390.png

## Second-pass review

**Reviewer:** Token Pacing concurred in the static review of tree 474c0cdc on December 18 (0cd92cc5). That review covered the original 20 paths. This refresh needs its own checks.

The independent screen reviewer (subjects) opened work-before-390.png and work-after-390.png on December 21 and concurred. Waiting on you stays first, the search field and button are clear and uncrowded, and no internal identifiers or clipped text appear. This review covers the empty board only.
