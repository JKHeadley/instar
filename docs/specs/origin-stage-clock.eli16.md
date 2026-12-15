# Simulate slow Telegram recording stages in deadline tests

Tests deliberately slow down a database write, a backup write or admission to send. Waiting in real time made each deadline test occupy a worker while the simulated delay elapsed.

After the real worker opens, use a simulated clock for timeout and interval callbacks. The slow operation yields once so the service can start its deadline timer. Advance the clock by the original delay and then continue the operation. The clock also follows real time during database work.

The service still races the actual deadline against the operation. The same slow stage must hold the send under a short deadline and allow it under a generous one. The database worker, signing, timestamps and checks of network calls remain intact.

A change in when the service starts its deadline could affect the simulated delay. The short and generous cases would then disagree with their expected outcomes. The test restores real timers even if closing the store fails.
