# A document shows the pictures it carries

## What Changed

A document shows a picture that is written into its own text, with the caption below it. Pictures from a web address are still not loaded; only their caption is shown.

## What to Tell Your User

Reports and plans I write as documents can now contain pictures, for example a chart. You can comment on the caption of a picture as on any other text.

## Summary of New Capabilities

- A picture in a document: `![what it shows](data:image/png;base64,...)`, also jpeg, gif and webp.

## Evidence

Tests run the real renderer and the real page: the picture appears once, above its caption; every other kind of address shows only the caption; the text that comments hang on is the same as before.
