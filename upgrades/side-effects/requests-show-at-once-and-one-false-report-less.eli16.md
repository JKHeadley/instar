# Requests show at once, and one false report less

**Change class:** correction — corrects: observed: on 25 December 2026 the Needs you list, opened while it was loading, hid all five requests through two good answers at 390 and at 1280 pixels, and one machine had 117 entries since 20 November 2026 about misplaced work copies although most of them lay inside an agent home (d9f83039) — surface: the Needs you list and the list of open points

These two small changes share no file and are tested together. Both are about lists of open points.

The dashboard has a list called Needs you. If you opened it very quickly, it could go on saying that it was checking, although your requests had long arrived. The page does not redraw a list while you are using one of its buttons, and opening the list puts the focus on the Hide button. So it was polite before there was anything to show. Now the first good answer is always shown. After that, a request you are using stays in place as before.

At every start the server also looks for copies of the source code that lie outside every agent home. It accepted only one folder of the home, although our own build skill uses another one in the same home. So it reported copies that were in the right place, again and again, and a copy that really lay in a wrong place was lost among them. Now everything inside the home counts as in its place, and only copies outside are reported.

To undo both, revert the change.

## Needs you shows its requests when opened early

If you opened the list quickly, it could keep saying “Checking what needs you…” even after your requests arrived. Waiting until the number appeared before opening the list worked.

When you open the list, the Hide button gets keyboard focus. The page tries to keep a button you are using in place when fresh information arrives. It was doing this even before it showed you any requests.

Now the first answer appears straight away. If the check fails, you can tap Try again or wait for the next automatic check. Later updates still leave a request you are using in place.

## A work copy inside an agent home is no longer reported as misplaced

Agents work on copies of the source code, so that they do not get in each other's way. These copies should lie in the home folder of the agent. Outside of it the computer may suddenly refuse access, and the work is stuck.

So the server looks at every start whether a copy lies outside. If it finds one, it writes an entry into the list of open points.

But the server knew only one folder in the home. Another part of the same product, the build skill, puts its copies into a different folder of the same home. The server took all of these for misplaced.

It is like a caretaker who looks only into the garage and reports every bicycle in the cellar as stolen.

On one machine there were 117 entries in five weeks. At nearly every start there was a new one, because the number of copies had changed. Most of the copies named were in their place. The ones that really lie outside, 55 on that machine, could not be told from the others.

Now the whole home counts. A copy in any folder of an agent home is in its place. A copy outside every home is still reported, and a folder that only has a similar name does not count as a home.

The entry can still come, but then it names only copies that really lie outside. The old entries stay as they are and can be closed.

To undo the change, revert it.
