# The prices in the go-live tests do not run out

The agent can use a paid service, but only when it knows the price. A price that was looked up too long ago does not count: after 45 days the agent refuses to spend money on it. That is a good rule, and it stays.

Some tests play the whole way to such a service with invented computers and a stand-in for the provider. For that they need a price that counts as fresh. The tests gave it a fixed date, 15 November 2026.

On 30 December 2026 at midnight, universal time, this date was 45 days old. From that moment the agent refused the price in the test, as it should, and the test failed. It failed for every change, although none of them had anything to do with prices, and no change could land.

The tests now date the price from the day before, reckoned from the clock each test uses. So it is always fresh there. The rule for real prices does not change, and the tests that check an old price keep their own dates.