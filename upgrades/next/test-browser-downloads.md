# Browser tests skip a background download

## What Changed

The shared test launcher disables background networking and adds OptimizationHints to the features Chrome skips. The local verifier recognizes the revised browser helper by its new checksum.

## What to Tell Your User

Chrome started outside the test suite keeps its normal settings. The switches do not prevent all network traffic.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In separate 42-second observations with a fresh profile for each, Chrome received 42.8 MB without either switch, 0.58 MB with only the feature exclusion and 0.07 MB with both. The amount saved depends on the browser version and its cache. In separate 42-second observations with a fresh profile for each, Chrome received 42.8 MB without either switch, 0.58 MB with only the feature exclusion and 0.07 MB with both. The amount saved depends on the browser version and its cache.
