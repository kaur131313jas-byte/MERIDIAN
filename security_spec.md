# Meridian Security Specification (Firestore Rules TDD)

## 1. Core Data Invariants
- Private contact PII (`email`, `phone`) is strictly isolated in `/users/{userId}/private/contact`, readable and writable only by `userId`.
- Users cannot self-assign `verified: true` or write to `/admins/{userId}`.
- Every `create` and `update` requires `request.auth != null && request.auth.token.email_verified == true`.
- Every single-document ID path variable passes `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars).
- Every `update` invokes its `isValid*` helper AND restricts changed keys with `affectedKeys().hasOnly([...])`.
- Video likes/saves/comments enforce atomic parent counter sync via `existsAfter` / `getAfter`.
- Conversation messages are accessible strictly to members present in `/conversations/{conversationId}/members/{uid}`.
- All `allow list` queries evaluate `resource.data` directly against visibility or `request.auth.uid` (no blanket `isSignedIn()` reads).
- Communities, Events, and Mentorship collections validate creator/member/host identity, string lengths, and server timestamps (`request.time`).

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. **Self-Verify Spoof**: Create/Update `/users/u1` with `{ verified: true }`.
2. **Ghost Field Shadow Update**: Update `/users/u1` with `{ isAdmin: true }`.
3. **Cross-User PII Read**: Authenticated `u2` reads `/users/u1/private/contact`.
4. **Unverified Email Write**: Write `/projects/p1` with `email_verified: false`.
5. **Poisoned Doc ID**: Write `/videos/bad$id!...` exceeding allowed charset/length.
6. **Fake Owner Video Create**: `u1` creates `/videos/v1` with `ownerId: "u2"`.
7. **Unbatched Like Desync**: Create `/videos/v1/likes/u1` without updating `likesCount`.
8. **Non-Member Chat Read**: `u3` reads `/conversations/c1/messages/m1`.
9. **Spoofed Sender Message**: `u1` creates message with `senderId: "u2"`.
10. **Mentorship Status Hijack**: Mentee tries to update mentorship `status: "accepted"`.
11. **Client Timestamp Forgery**: Create `/events/e1` with backdated `createdAt`.
12. **Admin Report Read by Regular User**: `u1` lists `/reports`.
