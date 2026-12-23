# Leaving our own paperwork out of the package

When we change Instar, we write down what could go wrong with the change and how to undo it. These papers sit in the repository, in a folder next to the upgrade guides. The upgrade guides are for the agents: after an update, an agent reads them to learn what is new. The review papers are only for us.

Until this change, both went out with every install. By now that is about five thousand papers, 43 MB on disk, copied onto every machine at every update and read by nobody there. On a computer that is short of space, and for every update that keeps the previous version as a way back, that adds up.

The change is one line in a small file inside the upgrades folder. It tells the packing program to skip the review papers. A test checks both halves, so that the papers do not creep back in and the guides do not disappear by accident.

The papers stay in the repository, where our checks and the rollback instructions read them. If an install should ever need them, taking the line out again brings them back with the next release. Machines that are already installed lose the folder at their next update.

A smaller package may also become available a little sooner after a release. We do not know that yet, and it is not the reason for this change.
