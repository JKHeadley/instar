# The dashboard says which computer it means: side effects

**Change class:** correction — corrects: observed: a dashboard message on a phone could point to the phone when it meant the computer serving the page — surface: computer names in dashboard status messages and confirmations

Tier 1. Runtime file: dashboard/console/accounts-model.js, dashboard/console/accounts.js, dashboard/console/agents-model.js, dashboard/console/allowed-model.js, dashboard/console/allowed.js, dashboard/console/auto-repair-model.js, dashboard/console/chats-model.js, docs/specs/dashboard-conversations-browser-device.md, docs/specs/dashboard-conversations-browser-device.eli16.md. Test file: tests/unit/console-accounts.test.ts, tests/unit/console-agents.test.ts, tests/unit/console-allowed.test.ts, tests/unit/console-auto-repair-model.test.ts, tests/unit/console-chats-model.test.ts.

- **Harm removed.** Someone reading the dashboard on a phone could mistake a message about the computer serving the page for an instruction about the phone.
- **Smallest change.** Use the verified name of the computer involved. When the name is missing, describe its role or rely on the label already beside the message.
- **Left out on purpose.** This changes wording only. Three browser setup references in chats.js remain outside this change. A list of labels is not a count of missing computers.
- **Over-block and under-block.** Several unnamed peers may share one activity label. The line indicates missing checks without claiming how many computers are missing.
- **Failure.** A missing name falls back to a description. A missing signature verdict remains unknown. No extra request is made to recover a name.
- **Does the server wait?** No additional read is needed. The text uses the answers the page already has.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The serving computer is identified by its own record. Where a peer has no usable label the activity line says “another computer”. Each distinct label appears once.
- **External surfaces.** Account and repair rows, the agent network status, guard confirmation, conversation labels and the browser device design reference.
- **Rollback.** Revert the wording changes and reload the page. No stored data changes.
- LIVE: To be looked at after the installation: compare a named serving computer with a remote account row without changing a setting.

## Seen before

The Agents page names the computer serving the dashboard when its network identity is missing. Accounts, repair results, guard confirmations and conversation status messages use the computer in their own context.

## Constitution check

The January 1, 2027 run checked 113 standards and raised two questions.

Screen coverage. Added before and after views of account details, sign-in repair, safety check confirmation and browser setup at both widths. The reviewer inspected all sixteen additional frames. The repair setting was already on. The sentence before turning it on was checked in the code.

Team access. An owner, member or guest sees a computer name only when the page is available to that reader and the existing response supplies a display name for that computer. The page does not request a wider list, share a name with another user or grant a new permission. A missing name falls back to the computer’s role. Accepting a risk still requires the existing authorization and targets the same local check.

## Framework generality

The same dashboard models supply the wording for each agent framework.
