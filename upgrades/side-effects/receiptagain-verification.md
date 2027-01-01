# S2563 verification and review history

**Change class:** correction — corrects: observed: four relay retries reached a receiving agent and the sender continued retrying — surface: Threadline delivery

## Verified on December 31

- Fix head `fe2a96596d0b93c89f68d77f51c64675aabdedc5`, red head `b4e139b40197d03d3fb8946dd8be8cff91c08993`. Both passed the source review.
- Without the repair, exactly the three planned cases fail because the retry goes to the relay. With it, the focused run, the wider run and the type check are green.
- An early receipt settles the original letter. Acceptance into a queue leaves the retry open.
- The tests simulate relay state. A neighbour that sends no receipts can still get repeats up to the cap.
