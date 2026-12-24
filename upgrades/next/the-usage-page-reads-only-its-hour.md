# The usage page reads only the hour it shows

## What Changed

The page with processor and memory use reads only the samples of the hour it shows. Before, it read all samples of the last week each time.

## What to Tell Your User

The Resource Usage page opens a little faster, and opening it no longer makes me pause.

## Summary of New Capabilities

None.

## Evidence

A test asks the database how it will answer: along the list sorted by time, from the start of the window. On a copy of the question against real data, 239,170 samples, both ways give the same rows.
