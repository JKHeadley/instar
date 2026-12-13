import {it} from 'vitest';
import {runGraphMemberLossProductionEntry} from '../helpers/graph-member-loss-production-entry.js';
// Each case builds its own full fixture; the other half of these route cases lives in graph-member-loss-route-recovery.test.ts so the two halves run in different parts.
it.each(['surface-route','surface-route-resume','surface-route-before-native','surface-route-shown','surface-route-slow'] as const)('removes a lost machine through the owner route: %s',runGraphMemberLossProductionEntry,120000);
