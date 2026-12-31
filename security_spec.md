# Synq Security Specification

## 1. Data Invariants
- Every `/users/{userId}` document and its subcollections (`/memories`, `/contacts`) belong strictly to `userId` (`request.auth.uid == userId` and `email_verified == true`).
- No user can read, list, create, update, or delete another user's profile, memories, or contacts.
- A `/syncPlans/{planId}` document is created and owned strictly by `hostUid == request.auth.uid`.
- Once a `/syncPlans/{planId}` reaches the terminal state `status == "LOCKED"`, subsequent client updates are blocked to keep consensus outcomes immutable.
- Zero-login guest links may `get` a single `/syncPlans/{planId}` by exact secret ID (never `list` the collection) and may `create` a validated `/syncPlans/{planId}/participants/{participantId}` document only while the parent plan exists and has `status == "COLLECTING"`.
- Only the plan host (`hostUid == request.auth.uid`) may `list`, `get`, or `delete` participant submissions to protect guest availability data from scraping.
- Every server timestamp field (`createdAt`, `updatedAt`) is validated strictly against `request.time`.
- All IDs match `^[a-zA-Z0-9_\-]+$` with maximum length `128`.

## 2. The Dirty Dozen Adversarial Payloads
1. **Cross-user memory read**: Signed-in user B calls `get /users/userA/memories/mem1` -> DENIED.
2. **Cross-user memory list**: Signed-in user B calls `list /users/userA/memories` -> DENIED.
3. **Owner spoof on create**: Signed-in user B writes `/users/userB/memories/m1` with `ownerId: "userA"` -> DENIED.
4. **Shadow ghost field**: Signed-in user A writes `/users/userA` with extra field `isAdmin: true` -> DENIED.
5. **Unverified email write**: Signed-in user with `email_verified: false` writes `/users/userA/memories/m1` -> DENIED.
6. **Public plan scraping**: Anonymous or non-host user calls `list /syncPlans` -> DENIED.
7. **Host hijack**: Non-host user B calls `update /syncPlans/plan1` to change `title` or `hostUid` -> DENIED.
8. **Post-lock tampering**: Host attempts to `update /syncPlans/plan1` after `status == "LOCKED"` -> DENIED.
9. **Participant scraping**: Non-host or anonymous caller calls `list /syncPlans/plan1/participants` -> DENIED.
10. **Closed-plan injection**: Guest calls `create /syncPlans/lockedPlan/participants/p1` when parent status is `LOCKED` -> DENIED.
11. **Oversized string poisoning**: Caller submits `rawText` of 10,000 characters or ID of 300 characters -> DENIED.
12. **Client timestamp forgery**: Caller creates a memory with `createdAt` set to a past timestamp instead of `request.time` -> DENIED.
