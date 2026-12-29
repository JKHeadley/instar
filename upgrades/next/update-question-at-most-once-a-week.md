# The update question comes at most once a week

## What Changed

If automatic updates are off, your agent asks about installing a new version at most once a week, and not at all while versions are being installed anyway.

## What to Tell Your User

If you switched automatic updates off, you are asked about a new version at most once a week. If someone installs versions regularly, you are not asked at all. The available version still stands in the update status.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at seven days after the installation: the messages in the topic for updates since then. Where versions were installed in that week, the question must not appear at all. Needs You makes this look. Four cases fail without the change: three days after the last question a newer version brings no question, and later there is exactly one; after a change of the running version it stays quiet for seven days, and a restart in between does not begin them again; the first start with this rule counts as a change; and a machine that does not lead asks nothing. No test runs the one line in the server start that hands over who leads; the reader of this change checked it by reading.
