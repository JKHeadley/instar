# Keep commands running while another program feeds their input

## What Changed

Check for a live writer on the input pipe before interrupting the selected command.

## What to Tell Your User

You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Benchmark will compare healthy commands interrupted per day seven days after installation. The watchdog could interrupt a healthy command waiting for output from a slower program.
