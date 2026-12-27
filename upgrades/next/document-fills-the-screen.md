# A document in the browser can fill the whole screen

## What Changed

A document in the browser has a button that fills the whole screen.

## What to Tell Your User

Open a document in your browser and press "Full screen" to read it on the whole screen. Escape or the same button brings you back. The button is not there on an iPhone, and not yet in the Mac app.

## Summary of New Capabilities

- A document opened in the browser has a "Full screen" button; "Leave full screen" or Escape goes back.

## Evidence

In Chrome at 390 and 1280 pixels, with the real page and its styles and an invented document: no button before; after, one tap fills the screen, the second goes back, and in the dark theme the scrolled page has its background everywhere. Six cases drive the real page: one tap in and one out; Escape; the page drawn again while it fills the screen; a refusal by the browser, said in words until a tap works; an app that allows it; and no button where it is not possible. The Escape key itself was not pressed in a test browser: the case sends the event the browser sends.
