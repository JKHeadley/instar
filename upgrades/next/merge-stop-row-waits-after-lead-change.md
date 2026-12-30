# No false “merging is stopped” entry when another machine takes the lead

## What Changed

When another of your machines takes the lead, the Needs-you list no longer says for a moment that merging is stopped.

## What to Tell Your User

If you run your agent on several machines, the Needs-you list could briefly say “Automatic merging is stopped” when another machine took over, although nobody had stopped it. It now says so only if the question is still open after ten minutes. A stop you set yourself shows at once, as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: the entries of the Needs-you list around the next changes of lead. The row must not appear in the first ten minutes unless a stop is set. Needs You makes this look. One case fails without the change: an unknown state one minute after the takeover must bring no row. The same case holds that the row is there at exactly ten minutes, without a readable time, with a time ahead of the clock, beside a real stop and beside an emergency pause. A second case, which is green with and without the change, holds that the time of the takeover stays the same after a second failed try to carry over a held change.
