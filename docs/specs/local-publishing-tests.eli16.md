# Testing public pages and private links without publishing them

An ordinary check of a code change used to ask Telegraph to create an account and publish two public example pages. A second test tried to connect a temporary server to an outside tunnel. Both actions could happen even when the change had nothing to do with sharing.

The same tests now keep example pages in memory. They check the text and the edit, then reopen the saved test state to check that the service remembers the pages. For private links, the test starts its own server and sends the signed link back to that server on the same machine. The test checks that the page opens and that the temporary connector stops.

A separate live test is available when someone specifically needs to check the outside services. Its name warns that it publishes public pages and opens a tunnel. Those pages may remain after the test ends. Removing the local test folder does not remove public copies. Ordinary verification needs no setup or account.
