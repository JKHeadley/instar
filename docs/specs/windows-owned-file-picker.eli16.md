# Selecting a file in Chrome on Windows

Windows sometimes opens Chrome's file picker in a separate process. When that happened during the Microsoft signing application, the agent could read the page but could not safely put the approved filename into the picker.

The proposed tool checks that the correct Chrome profile is open on the expected website. It checks the exact record you authorized and opens the file button on that page. It then checks that Windows says the picker belongs to the same Chrome window. Before it accepts the file, the tool reads the filename back and checks that the same page and record are still present.

Selecting a file can send it to the site immediately. The agent needs permission for the exact file and receiving record before selection. If the site also offers Submit, the agent reads what the page says before using it. If a call loses its result, the agent checks what happened on the site before trying again.

A disposable Windows test used a harmless file. It refused a different record, a button in an embedded page, and a picker that was already open. The exact installed tool selected the file through the intended page, and the page confirmed the selection.

The regular Instar update installs the corrected tools and adds the same guidance that a fresh install receives. Existing local notes stay in place.
