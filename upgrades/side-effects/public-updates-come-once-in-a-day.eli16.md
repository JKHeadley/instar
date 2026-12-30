# Ordinary releases leave the public version alone, and it moves at most once a day

**Change class:** correction — corrects: observed: every ordinary release could trigger a download for everyone following public updates, and keeping the public version fixed could cause the next release to reuse a version number; every computer that updates by itself loaded the whole program again, about 31 megabytes, after every single landing — surface: the publication of releases and the updates that install themselves

These two small changes share no file and are tested together.

Every finished change used to be announced to everybody as the newest version. Now an ordinary release gets its own mark and the public one stays where it is. The next number is taken from all published numbers, so none is used twice.

At most once a day the version that has run for hours on our own computers is announced to everybody. An older one, a withdrawn one or one that our release job did not build can never be announced.

To undo both, revert the change.

## Publish numbered releases without moving the public update channel

If you use automatic updates, you can leave your settings alone. You stay on your current version until the next daily release. We offer at most one tested version a day. If no newer version has passed the checks, you may wait longer than a day. You can keep using the version you already have. A version normally needs to run on at least two test computers for two continuous hours before it can be offered.

A maintainer can still install a particular version by number. The release workflow and the local release command now publish under the fleet tag. The tag controls which version an installer selects by default. Anyone who can access the registry can still request the numbered package.

## How a release gets its number

The registry can already contain versions newer than the one offered for automatic updates. The workflow and local release command compare against the highest published stable version. The resolver also accounts for used release tags. This prevents consecutive releases from reusing a number even if the first tag push failed. If the registry cannot supply a usable version list, the workflow stops. Previously it could continue using 0.0.0.

A missing or incorrect fleet tag stops the publishing script before it contacts npm. All three publish paths pass the tag and preserve the result of the publish command. No package is removed. The signed candidate checks use the highest stable number at all three stages and still reject unexpected changes to either channel.

## Other readers

UpdateChecker and AutoUpdater follow latest and require a strictly newer version. An older public version cannot trigger a downgrade. The scheduled update script also follows latest. The installer accepts an exact version. The check after publication in post-publish-smoke.mjs installs that exact version. The candidate route in routes.ts asks for an exact archive. The caller supplies the stable comparison version to resolve-release-tier.mjs. Neither the dependency rebuild policy nor the registry connectivity check chooses a version.

## Verification

The tests use local stand-ins for publication. No trial package was published. After the first release, check that the numbered version is available under fleet, the previous public version remains under latest and the next calculation advances again. For the combined change that publishes a packed archive, verify all three paths carry both the file and the fleet tag.

To undo the change, revert it.

## The public version moves at most once a day

Think of a bakery that rings a bell each time a loaf comes out of the oven. Everybody who wants fresh bread runs over at every ring. On a busy day the bell rings a hundred times, and people run a hundred times for bread they already have.

Our program worked like that. Each small change we finished was announced to the world as "the newest version". Every computer that keeps itself up to date fetched the whole program again, about 31 megabytes each time. On a mobile phone connection that eats a data plan in days.

From now on the bell rings at most once a day. We still finish many changes, and our own computers still try them. Once a day we pick the version that has been running on at least two of our own computers for two hours without a break, and only that one is announced.

There are a few locks on the bell. It can never announce an older version. It can never announce one that was withdrawn, or one that our own release machine did not build. Before it rings, it writes today's date in a book in which every day can be written only once. So even if two people pull the rope, or the power fails halfway, it cannot ring twice. If nobody can tell whether it rang, it stays silent until somebody has looked.

For people who use Instar: updates arrive once a day, already tried out, and cost far less data. The price is that an improvement or a repair usually reaches you up to a day later than before, now and then a little more.
