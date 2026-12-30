# Photos of one album are known by the mark Telegram gives them

## What Changed

Rows of photos and files from Telegram keep the album mark ("albumId"). The app and the web join an album by it, also across seconds, and show every caption on its own line.

## What to Tell Your User

Photos you send together in Telegram now stand together as one message in the app and on the web, also when Telegram delivers them over several seconds. If several of them have a caption, each caption has its own line.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: with a throwaway agent, an invented album of three photos with two captions, once while the server runs and once while it restarts. It stands as one message with both captions. Seven cases fail without the change: a photo that comes while the server runs and one that waits in the queue keep the mark; the server takes only a short text of digits; the way on which the server receives by itself writes it; an album across seconds and gaps is joined only for its sender and its conversation; two albums in one second and an old pair stay apart; every caption gets its own line; an album across seconds is read only with its last photo. All use invented messages.
