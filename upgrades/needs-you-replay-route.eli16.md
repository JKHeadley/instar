# A dry run of the cleaner Needs-you list (ELI16)

## What this is

Justin's Needs-you list is supposed to show only things he really has to do. Today it also shows noise: repository backup warnings, projects that only look finished, internal agent cards. A gate that removes that noise is already built and merged, but it is switched off. Before it is switched on, we need proof that it would not hide a real question from him.

This change adds a dry run. The agent can ask its own server: "If the gate were on, what would Justin's list look like?" The server answers row by row, for each kind of app (the installed phones and Mac, and the newer apps), without switching anything on and without changing anything.

## What it shows for each row

For every item, it says where the item is today and where it would be with the gate on: still shown, hidden as noise, handed to an agent, held, shown once through its card, folded into another row, or not checkable. Anything that is shown today but would vanish without a reason is counted separately. That count has to be zero before the gate goes on.

## Safety

- Only the agent's own key can call it; a phone or a team member cannot.
- It reads, it never writes: the live list and its memory are untouched, which a test checks.
- It never opens an approval and never outputs anything that could be used to approve or act. Request ids are scrambled and email addresses are blanked out.

## What a reader needs to decide

Nothing. It is a read-only checking tool. The decision to switch the gate on stays with the Chief of Staff, and is made after Project Alignment and the Chief have looked at the dry run's rows and agreed that every real ask is kept.
