import {it} from 'vitest';
import {runGraphMemberLossProductionEntry} from '../helpers/graph-member-loss-production-entry.js';
it.each(['empty','pending','committed','denied-pending','committed-lost-host','committed-lost-host-slow','refused-committed-local-deny','pin-priority-deny'] as const)('continues actual owner HTTP admission through native CAS, physical loss pins and Default replacement: %s',runGraphMemberLossProductionEntry,120000);
