<!-- bump: patch -->
## What Changed
A phone that the approver-mark migration kept as an approver (it held an approval key before that release) may now record the first device acceptance for approving trust raises in the app, while no device acceptance is current. Before, only a device paired by the Instar app on the agent's own computer could take the first acceptance, so an owner whose phones were all paired remotely had no device that could ever turn approvals on: every request stayed "awaiting acceptance" and links to it opened nothing. The acceptance is still signed by the phone's own approval key, is recorded as `via: kept-approver`, and shares the first-acceptance race key, so two devices accepting at once still yield exactly one. Phones paired after the migration never qualify (the kept list is written once and only shrinks), computers do not use this path, and a later device still needs an approval from an accepted one.

## What to Tell Your User
If your app showed nothing under "Changes to approve" even though the agent said a change was waiting, this fixes it for a phone you already used to approve things. Open Changes to approve in the Instar app on that phone, turn approvals on with Face ID, and waiting changes appear there to approve.

## Summary of New Capabilities
A kept approver phone can turn on app approvals of trust raises without a locally paired computer.

## Evidence
Unit tests: a kept phone records the first acceptance and a request then reaches it as accepted; an unkept phone, a revoked kept phone and a kept computer are refused; while an acceptance is current a kept phone still needs an approval; two kept phones at once yield one acceptance. Route tests through `/mobile/trust/device-acceptance` and `/mobile/trust/requests` with a real migration kept record, both sides, plus a kept phone whose key was swapped (refused) and a kept Mac (refused).
