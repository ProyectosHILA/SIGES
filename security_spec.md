# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Identity & Ownership**: Every `documentBatches/{batchId}` and `workspaceSettings/{userId}` document is strictly owned by `request.auth.uid` (`ownerId == request.auth.uid` and `email_verified == true` for writes).
2. **PII Isolation**: User profile documents in `users/{userId}` contain email and display name and are strictly restricted to `isOwner(userId)` for both reads and writes.
3. **Immutable Ownership & Timestamps**: `ownerId`, `uid`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Strict Schema & Bounds**: No unvalidated or ghost fields are allowed (`keys().hasAll(...)` and `keys().hasOnly(...)` on create; `affectedKeys().hasOnly(...)` on update). All strings enforce `.size()` bounds, all IDs match `^[a-zA-Z0-9_\-]+$`, and `epsRows` is bounded between 1 and 150 items.
5. **Query Isolation**: All `allow list` rules explicitly evaluate `resource.data.ownerId == request.auth.uid` with zero `get()`/`exists()` calls inside `list`.

## 2. The "Dirty Dozen" Attack Payloads
1. Unauthenticated read or write to `documentBatches`.
2. Write by a user whose `email_verified` is `false`.
3. Spoofed `ownerId` on `documentBatches` create (`ownerId: "victim-uid"`).
4. Shadow/ghost field injection on create (`{ ...validBatch, isAdmin: true }`).
5. Shadow field injection on update (`affectedKeys` includes unallowed key `ownerId` or `extraField`).
6. Cross-tenant `get` or `list` query on `documentBatches` without `where("ownerId", "==", auth.uid)`.
7. Cross-tenant PII read on `users/{otherUserId}`.
8. Path ID poisoning (`batchId` > 128 chars or containing invalid symbols like `$` or spaces).
9. Oversized `epsRows` array (> 150 entries) or empty `epsRows` array (`[]`) causing resource exhaustion.
10. Client-forged `createdAt` or `updatedAt` timestamp not equal to `request.time`.
11. Out-of-bounds `month` (e.g., `month: 13`) or `year` (e.g., `year: 1999`).
12. Mutating immutable `createdAt` or `ownerId` during `update`.
