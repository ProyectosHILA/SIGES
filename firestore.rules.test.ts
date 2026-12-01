/**
 * Security rules test suite specification for the Dirty Dozen attack vectors.
 * Run against Firebase Emulator Suite when validating rules locally.
 */
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated read/write on documentBatches', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified email write on documentBatches', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Spoofed ownerId on create', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Ghost field injection (isAdmin: true) on create', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Ghost field injection on update', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Cross-tenant list query without ownerId filter', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Cross-tenant PII read on users/{otherId}', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Path ID poisoning with invalid characters or >128 chars', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Oversized (>150) or empty epsRows array', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Client-forged createdAt timestamp', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Out-of-bounds month (13) or year (1999)', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Immutable ownerId or createdAt mutation on update', expected: 'PERMISSION_DENIED' },
] as const;
