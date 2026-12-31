/**
 * Security Rules Verification Spec — Dirty Dozen Test Matrix for Synq
 * Documents the 12 adversarial cases enforced by firestore.rules.
 */
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Cross-user memory read', operation: 'GET /users/userA/memories/m1 as userB', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Cross-user memory list', operation: 'LIST /users/userA/memories as userB', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Owner spoof on create', operation: 'CREATE /users/userB/memories/m1 with ownerId=userA', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow ghost field', operation: 'CREATE /users/userA with isAdmin=true', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Unverified email write', operation: 'CREATE /users/userA/memories/m1 with email_verified=false', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Public plan scraping', operation: 'LIST /syncPlans as unauthenticated caller', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Host hijack on plan update', operation: 'UPDATE /syncPlans/p1 as userB', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Post-lock plan mutation', operation: 'UPDATE /syncPlans/p1 when status==LOCKED', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Participant scraping', operation: 'LIST /syncPlans/p1/participants as non-host', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Closed-plan guest submission', operation: 'CREATE /syncPlans/lockedPlan/participants/g1', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Oversized string poisoning', operation: 'CREATE memory with 10k rawText or 300-char ID', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Client timestamp forgery', operation: 'CREATE memory with past createdAt != request.time', expected: 'PERMISSION_DENIED' },
] as const;
