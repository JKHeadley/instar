# A missing install comes back as the same version

Each agent runs from one installed copy of instar. If that copy disappears, three repair steps try to put it back: the watchdog, the startup wrapper and the server's own startup check.

Until now, each simply ran an install. If the record of which version was there was gone, that could mean "install the newest one". So a missing folder could quietly switch the agent to a version nobody chose, skipping every check that normal updates go through.

Now all three use one small helper. The helper finds which version was installed, using the install's own files or the record kept when that version last started. It then puts back exactly that version: from a matching backup copy on the machine, or from the internet if it is a published release. If neither is possible, it changes nothing and says why, and the watchdog tells a person the agent is down.

Backup copies are only copied, never moved, so the copy kept for rolling back stays where it is.
