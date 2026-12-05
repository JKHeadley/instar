# An exact candidate while stable publishing is paused

Some old copies of Instar can undo custom Codex hooks if an update fails partway through. We’re holding stable releases while we contain that behavior. In the meantime, an authorized release operator can publish one exact test version from a reviewed commit.

The candidate has its own version and package label. Regular updates keep checking the stable version. The workflow checks the stable hold before it builds and again before it publishes. It uses the existing hosted native signer and the existing npm publishing account.

After publishing, a separate job verifies where the package came from, checks the exact downloaded bytes against the signature, and confirms that the stable package label has stayed where it was. It then smoke-tests those exact bytes. The test version and its digest give an operator a precise artifact to rehearse on a disposable machine. Before an attended Studio install, the operator still needs proof that the old update and recovery processes cannot run through installation or a failed first boot.
