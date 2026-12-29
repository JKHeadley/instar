# A conversation with photos opens fast: side effects

**Change class:** capability — ladder: not applicable: a faster way to show the same photos, with no decision that a model makes and no rollout switch, and a tap opens the photo itself as before

Tier 1. Runtime file: src/core/AppMediaPreviews.ts, src/core/AppMediaStore.ts, src/core/AppConversationService.ts, src/server/mobileMediaRoutes.ts, src/data/state-coherence-registry.json, dashboard/console/chats.js, dashboard/console/console.css. Test file: tests/integration/mobile-native-media.test.ts, tests/e2e/mobile-native-media-alive.test.ts, tests/unit/console-chats-page.test.ts.

- **Harm removed.** A conversation loads every photo in full size, also when it is shown only as wide as a hand. A photo from a phone is several megabytes. On a slow connection a conversation with a few photos stays full of empty places for a long time, and the messages the reader wants to see wait behind them.
- **Smallest change.** The way a photo is loaded gets one more word: preview. With it the server sends a small copy, at most 800 pixels long. The computer makes it with the program macOS already has for this, once per photo, and keeps it as a cache. The web page asks for the small copy in the conversation, and for the photo itself on a tap.
- **Left out on purpose.** No outside service and no new package. Nothing is made before somebody looks at a photo. Moving pictures, videos and files come as before. A photo from Slack that another computer holds comes whole, as before. On Linux and Windows there is no such program, so the photo itself comes there. The iPhone and Mac apps ask for small copies with a version of their own.
- **Over-block and under-block.** Which size of a photo is sent to somebody who may see the photo.
- **Failure.** The photo itself comes, as before. A photo the program cannot read is not tried again until the server starts again. One for which it took too long is tried again after a minute.
- **Does the server wait?** A reader waits at most three seconds for a small copy. Once somebody has waited in vain, the photo itself comes at once for everybody, until a small copy was ready in time again. The program may run for eight seconds and is then ended.
- **Layer and authority.** None is added. A small copy follows the rights of its photo. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer makes and keeps its own small copies, and none is sent to another one. If a photo is not here yet, it is fetched from the other computer first, as today; the small copy is made after that.
- **External surfaces.** GET /mobile/media with `preview=1` may answer with a JPEG and the header `X-Instar-Media-Variant: preview`, and `X-Instar-Media-Sha256` names the bytes that were sent. Without that header it is the photo itself, so an older server and an older page work with a newer one. A photo in a conversation on the web page can be tapped.
- **Rollback.** Reverting brings the photos back in full size. The folder with the small copies is removed with it, because a photo that is removed later would no longer take its small copy along. Nothing refers to it.
- LIVE: on with the installation

## Seen before

- **Searched:** the store and the routes for files of conversations, the web page for conversations, open and closed changes with the words preview, thumbnail and photo.
- **Found:** no earlier work on small copies.
- **Reused:** every check of the route that loads a photo, the store that keeps the files, and the sheet all pages use.

## Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **Judgment within floors: 800 pixels.** On the web page a photo in a conversation is at most 360 points high, which is 720 pixels on a sharp screen. The photo itself is one tap away.
- **Judgment within floors: two thousand copies.** Together they take about 150 megabytes, and a copy that went is made again in a tenth of a second. A second limit by size would guard against nothing more.
- **Judgment within floors: one at a time.** One copy takes about a tenth of a second, and the same computer answers everybody else at the same time. Whoever would wait longer than three seconds gets the photo itself.
- **No deferrals.** The gain was measured before the change lands: 7.1 megabytes became 70 kilobytes. The look after the installation only confirms it; it stands on the builder's list of looks with a day.
- **Coherence across stores.** Right: after a revert the small copy of a photo removed later would have stayed. The way back now includes the folder.

## Framework generality

It holds for every session program alike: this is how a person looks at photos, no session takes part.
