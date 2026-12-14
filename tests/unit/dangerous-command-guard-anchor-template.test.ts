/**
 * Dangerous-command guard anchor tests, template writer. One of three files split by writer from the
 * single dangerous-command-guard-anchor test file so the writers can run in separate workers; the
 * cases and the fixture are shared in tests/helpers/dangerousCommandGuardAnchorCases.ts.
 * This file also runs the checks that look across all three writers, so its fixture
 * writes all three guards.
 *
 * The guard used to match its patterns anywhere in the command text. A delete of a scratch folder
 * under the root, a raw read, and a commit message or brief that only quoted a pattern were all
 * refused. The patterns are now anchored to where a command really runs them.
 *
 * Table 1 is the regression table: every destructive form the guard refused before is still
 * refused. Table 2 holds the false refusals that now pass. All three writers are run: the copy a
 * new agent gets (init), the copy every update installs (updated) and the setup template.
 *
 * Command text is built from parts so this file never holds a destructive command as plain text.
 */
import { createGuardFixture, registerWriterSuite, registerSharedChecks, WRITERS } from '../helpers/dangerousCommandGuardAnchorCases.js';

const ctx = createGuardFixture(WRITERS);
registerWriterSuite(ctx, 'template');
registerSharedChecks(ctx);
