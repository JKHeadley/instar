# ELI16 — The test build retries its own downloads

## What this is for

Every change that lands is turned into a signed test build, which then gets installed on the four machines. Making that build starts by downloading the packages it depends on.

On 11 Dec one of those downloads timed out once. The whole build failed, and a person (well, an agent session) had to start it again by hand. The rule for a clean update is that nobody steps in by hand, so one passing network hiccup spoiled an otherwise clean update.

## What changes

The regular release build already tries the download up to three times before giving up. The test build now does the same: if the download fails, it waits 15 seconds and tries again, then 30 seconds and tries once more. If the third try fails too, the build fails exactly as before.

The same three tries now wrap the final check, which installs the finished build into an empty folder to make sure it starts.

## What it does not change

Nothing about what gets built or what counts as a good build. The retry happens before the build is made and checked, and the checks after it are untouched.
