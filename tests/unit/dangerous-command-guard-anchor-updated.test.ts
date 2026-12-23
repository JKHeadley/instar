import { createGuardFixture, registerUpdateParity } from '../helpers/dangerousCommandGuardAnchorCases.js';

registerUpdateParity(createGuardFixture(['init', 'updated']));
