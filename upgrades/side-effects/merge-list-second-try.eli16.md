# One failed request no longer stops the merge watcher

Every few minutes a small watcher looks through my open changes and puts the ones that have passed all their tests live. It reads that list from GitHub in small pages, nine at the moment. If one page could not be read, it threw away the pages it already had and gave up. After three such failures in a row it paused itself for ten minutes, as a safety measure.

On an unsteady internet connection that happened often: 48 times between 18 and 21 December. On 21 December two changes that had already passed everything had to wait because of it.

Now the watcher asks for a failed page once more, with exactly the same question, before it gives up. It only reads, so asking twice changes nothing on GitHub.

## What does not change

If the second try fails too, the whole list is given up, as before. The watcher never works with half a list. If GitHub does answer, but the answer is broken or contradicts itself, it is refused at once and not asked again. The pause after three failed passes stays exactly as it is.
