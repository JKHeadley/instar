# Advance the Development page clock in tests

Opening the Development page used to cost half a second in each test, even when all the data was ready. One case also spent more than a second waiting for the page to refresh after an approval. Those waits added up across repeated page visits.

Only the tests that open the page in a simulated browser use the new clock. They wait for the console to finish loading its modules, then advance the clock asynchronously by the same total time each loop used to consume. The clock returns to normal after each test.

The tests still open the confirmation form, submit a code and check the single outgoing request. They still check that the field disappears, that the approval is visible and that the refreshed page shows the right information. All requests stay inside the fixture.

If a new page action depends on external input, a clock advance alone cannot finish it. The page assertions should then fail. Wait for the specific input before advancing time.

This changes only the way a test experiences time. People using the application see the same behavior. Compare the time for the whole file on the test machine and check every original assertion before accepting the change.
