# Make the legacy dashboard fit a phone

On a narrow screen, the legacy dashboard could grow wider than the phone. The header and the Projects page share one column. When the header needed more room, that column grew to fit it, and the edge of the page could be cut off. This made it harder to read a project purpose or choose the source message on a phone.

The shared column now fits the screen. At 390 pixels, the project purpose preview fits without side-to-side scrolling, both controls are large enough to tap, and changing the source still checks the new choice. On a wider screen, the layout keeps its existing sizing.

Nine dashboard tabs improved in the phone-width check. Projects, Jobs, Files, Phones, and Insights fit the 390-pixel screen. Sessions, Origins, Machines, and Commitments still have content of their own that can extend beyond the screen. All nine tabs fit at desktop width in the same check. The change is reversible by restoring the previous column rule and requires no data migration.
