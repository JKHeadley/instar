# Train bun7: independent review record (plain words)

This commit adds no code. It records that an independent reviewer, who wrote none of the changes, checked the two files in this bundle that can change how tests run: the design rule-number lock and the test setup that builds the code before tests. The reviewer agreed they are safe to test together. Two changes were taken out: #4405, because the reviewer found a privacy problem in it, and #3990, because it failed a code-marking test. Both can return after their corrections are verified.
