# Give a passing change another chance after main recovers

A change can finish its checks while the main branch is temporarily unhealthy. The verifier now holds that passing result in memory and offers it for merge once main recovers. The normal merge checks still apply, and a changed base requires fresh verification.
