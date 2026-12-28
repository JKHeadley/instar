# Keep the server running after an SSH handshake times out

When two computers open a secure connection, they first exchange information to establish who is on the other end. If one computer accepts the connection but stays silent, the other computer eventually stops waiting.

The connection library can report two problems during that attempt. First it reports that the wait expired. Then it reports that the connection closed before the computers finished their introduction. The server used to stop listening after the first report. The second report could stop the entire server and interrupt work that had nothing to do with that connection.

The server now keeps listening until the connection closes. The first timeout still tells you why the attempt failed. The second report no longer interrupts other work. The computers still check the same keys and wait just as long as before.

We tested each affected connection method against a local program that accepted the connection and stayed silent.

To undo the change, revert it.
