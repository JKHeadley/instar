# When the feedback fixer needs an approval

The feedback fixer checks whether the account that approves a change is independent from the accounts that can create it. Sometimes the check cannot read the accounts it needs to inspect. The fixer still pauses in that situation. It can pause for the same reason even after an earlier approval, because it keeps the history of uncertainty. The dashboard used to turn every pause of this kind into an approval request.

The fixer now tells the dashboard when it has an actual decision for the repository owner. It does so when live starts are enabled, there is evidence that the fixer can act as the approver, and the owner has yet to accept that exact risk. A pause caused by unreadable evidence stays visible in Feedback settings so the team can investigate it. The Needs You list and the Feedback pages follow the same decision. The fix preserves previous approvals and the checks that control whether a real attempt can start.
