/**
 * How strong a proof the owner's yes needs, by what the act really does (the owner's list of 2 December 2026).
 * One table for every surface. 1 = everyday: one tap anywhere. 2 = sensitive and 3 = protected: the app with Face ID.
 * An act nobody named is sensitive. Moving an act to a higher level needs the owner's yes, like adding one there.
 */
export const OWNER_ACT_LEVELS = {
  work: 1, plan: 1, merge: 1, restart: 1, pairing: 1,
  'lasting-access': 2, 'spend-over-budget': 2, 'private-info-out': 2, 'permanent-delete': 2, secret: 2,
  owner: 3, 'trusted-phone': 3, 'protection-off': 3,
} as const satisfies Record<string, 1 | 2 | 3>;
export type OwnerAct = keyof typeof OWNER_ACT_LEVELS;
export const OWNER_ACTS = Object.keys(OWNER_ACT_LEVELS) as OwnerAct[];

export function isOwnerAct(v: unknown): v is OwnerAct { return typeof v === 'string' && Object.hasOwn(OWNER_ACT_LEVELS, v); }
export function ownerActLevel(act: OwnerAct | null | undefined): 1 | 2 | 3 { return act && isOwnerAct(act) ? OWNER_ACT_LEVELS[act] : 2; }
