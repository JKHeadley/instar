# Two desktop tests clean up after themselves in any checkout

Two Mac desktop tests make small stand-in helper programs. The product only trusts a helper that sits in one exact folder inside the project, so the stand-ins have to be written there while the test runs.

Our safety layer refuses to delete files inside the project's own source folder, which is a good rule. These tests deleted their stand-ins in place, so the safety layer refused, and the tests failed whenever they ran from an ordinary copy of the project. They only passed in the special test-line copy, where a narrow exception applied. The red result looked like a broken product and cost re-runs and investigation, and the stand-ins were left behind.

Now each test moves only the files it made into a fresh temporary folder outside the project and deletes that folder. The delete never touches the project folder, so it works the same in every copy. The safety layer and the product code do not change.
