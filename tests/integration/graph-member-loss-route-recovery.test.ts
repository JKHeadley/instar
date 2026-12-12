import {it} from 'vitest';
import {runGraphMemberLossProductionEntry} from '../helpers/graph-member-loss-production-entry.js';
// Split from graph-member-loss-surface.test.ts (cases moved unchanged); each case builds its own full fixture.
it.each(['surface-route-restart','surface-route-cancel','surface-route-left-out','surface-route-after-stage','surface-route-slow-lapsed'] as const)('removes a lost machine through the owner route: %s',runGraphMemberLossProductionEntry,120000);
