# Show a message while the dashboard opens

## What Changed

The dashboard shows its opening message while the browser downloads the rest of the page.

## What to Tell Your User

When you open the dashboard on a slow connection, the first page says “Opening your dashboard…” while the rest downloads. If you still see that screen after ten seconds, it adds “Still waiting? Check your connection and reload this page.”

You can leave the page open while it loads. It never reloads itself. The message disappears when your dashboard or sign-in screen takes over. If this address cannot accept your PIN, the existing instructions for opening a secure address take its place.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In isolated Chromium at 390 and 1280 pixels with scripts and styles held back, the first text appeared at 12 milliseconds on the local server. The hint was visible by 10.15 seconds at both widths. These timings measure the opening text only. The message stayed during a delayed address check and left for the PIN, a refused address or the signed-in dashboard. The browser also handled a cached or failed stylesheet, a sign-out during a stalled check, navigation to a test scan destination and separate help with JavaScript off.
