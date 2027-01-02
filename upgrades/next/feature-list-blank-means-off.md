# The feature list says "off" for a feature that is off

## What Changed

The list could already say that only a written yes counts. Those entries now say it. Two entries also say that the feature only practises until it is told otherwise, and the per-prompt delta names the proof it still lacks. No logic changes. An earlier attempt added a new field, an alarm and a check over every setting, about 2,700 lines. None of that is needed for this fault.

## What to Tell Your User

Your agent no longer counts a feature as running when nobody has switched it on. You do not need to do anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change, sixteen cases fail: thirteen features read as running on a development agent with nothing set, two cases read a practising restart as real, and the per-prompt delta names no missing proof. The cases read the shipped list itself. For each of the thirteen features they check both sides: dark with nothing set, and running or practising with a written yes. To be looked at after the installation: the same features in the list of a running development agent.
