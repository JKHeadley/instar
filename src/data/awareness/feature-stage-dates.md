---
title: Comparing a feature’s first plan with its result
---
When asked about timing, open the feature on the maturation board or read `stageDates` from `GET /maturation/board?scope=pool`. Each stage has the first target in the available reviews, the verified completion day if known, and the review date that confirmed readiness or live use. When writing a fresh review, supply `stageCompletedOn` as YYYY-MM-DD only if evidence establishes the actual day for that stage. Leave it out when the only dates are a review or the original shipment.
