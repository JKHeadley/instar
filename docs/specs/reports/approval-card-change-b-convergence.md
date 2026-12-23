Harm. On 21 December 2026 the record held 23 approval requests and none was approved: 21 were withdrawn by us, 1 expired and 1 was superseded. The record does not show how many failed for lack of a button.
Smallest change. Put one Approve button on the card for an everyday tool request and post that card in the conversation that asked. Today that means opening, updating or merging a pull request on our own repository.
Left out. Every other request keeps its present path unchanged. The identity check the owner asked for on sensitive requests is not part of this change.

related-work-review-sha256: 0f5af0536093f7331b89f171635df4e227c643412efc5addebc3095b63319d35

# Approve button review, 22 December 2026, Pacific time

## Cross-model review

None was run for this specification.

## ELI10 Overview

A card asks the owner for a yes. For three everyday actions it now has a button. Everything else is still answered by typing.

## Original vs Converged

The finished design contradicted itself about the switch and about where a tap counts. The draft settled both. The owner's agreement of 2 December then set the scope to everyday requests. The independent review narrowed the eligible actions to a fixed list and defined the private card precisely.

## Iteration Summary

One internal draft was written by a helper of the author and read by One Decision Card. One independent round followed.

1. On 22 December 2026 at 15:44 PT, Identity and Security Levels read the specification and overview. The verdict was "accept the design with corrections". It asked for four corrections and no second round. All four were applied:
   - Ingress. The direct poll and the verified lifeline both count, for account-level consent only. The finding of 3 December about proof of the human stands. The claim about the owner's PIN was removed.
   - Private card on request. The code sent in private only requests a card. The old card is replaced only after delivery and only if it is still current. Approval needs a reply to the new card.
   - Positive list. Three named actions on one repository, one action per request, checked at sending and at consumption. New table entries are not eligible by themselves.
   - Amendments. The specification names the section 2 sentences it amends, keeps the sentence about PIN and phone signals, and describes the tap as a Telegram account event.

After that round the text was aligned with the written code. An update or merge must name exactly one pull request. All Threadline messages stay typed. The log of tools without a button also counts a listed action on another repository. A tap needs the new lifeline. An older server treats a request with a topic card as closed. The reviewer has not read these later edits as a specification round.

A separate review of the code by the same reviewer is running. Its result is recorded in the group record, upgrades/side-effects/group-approval-card-change-b.md.

## Proportion

The simplest robust route is one button on the existing card, using the existing consumption. The private card on request is the only added step. Without it, an owner who cannot use the button could not approve a request whose card is in a topic.

## Left behind

- A tap does not prove who pressed it.
- The identity check the owner asked for on sensitive requests is not built here.
- An ordinary update that also changes the description text gets a button. Its card does not show that text. The exact input is on the dashboard.
- Related-work coverage is partial. Open pull requests, the project registry and the live project list were not read.

## Constitution check

The built-in check read the specification once, on 22 December 2026 at 16:05 Pacific time, against 111 standards. The parent principle fits. It named six possible violations:

- **A merge asks each time.** That is today's rule for a merge and is not changed here. The text now says so.
- **The fixed list of three actions.** The independent reviewer required it, so that a new table entry cannot gain a button unnoticed. The server logs the tools that get none, and the list can grow from that record.
- **Everyone in the group can read the card (two findings).** The card shows the kind of action, the pull request number and the repository. It shows no title, text or other input. The code works only in the owner's own private chat. The text now says so.
- **The notice about the shared account.** It stands on every card and every message that an approval was made, not only the first. The text now says so. The longer sentence about taps appears on the first ones.
- **On by default after one real tap.** The owner agreed to one tap for everyday decisions on 2 December. The switch turns it off, and the three actions exist only on our own repository.

## Convergence verdict

The design was accepted with corrections in one independent round, and the corrections are applied. The code review and the test runs are separate.
