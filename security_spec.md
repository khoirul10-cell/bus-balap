# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Identity & PII Isolation**: A `users/{userId}` document contains PII (`email`). Only the owning user (`request.auth.uid == userId`) or a verified admin (`isAdmin()`) may `get` it; only `isAdmin()` may `list` all user profiles.
2. **No Self-Privilege Escalation**: During `users/{userId}` creation, a non-admin user must have `role == 'operator'` (or `'viewer'`, never `'admin'`), `uid == request.auth.uid`, and `email == request.auth.token.email`. During updates, non-admins can only mutate `displayName`, `callsign`, `photoURL`, `preferredIp`, `lastActiveAt`, and `updatedAt` — never `role` or `canControlBus`.
3. **Immutable Audit Logs**: `controlLogs/{logId}` documents cannot be updated after creation (`allow update: if false`), and `userId` must match `request.auth.uid` on create.
4. **Fleet Config Integrity**: `busConfigs/{busId}` can only be created, modified, or deleted by `isAdmin()`. Port numbers must be integers in `[1, 65535]`.
5. **Server Timestamp Enforcement**: All `createdAt` and `updatedAt` fields must equal `request.time`.
6. **Verified Email Requirement**: Standard authenticated writes require `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-Admin Escalation on Create**: `{ uid: "u1", role: "admin", ... }` submitted by non-admin `u1` -> `PERMISSION_DENIED`.
2. **Self-Admin Escalation on Update**: `{ role: "admin" }` update on `/users/u1` by `u1` -> `PERMISSION_DENIED`.
3. **Ghost Shadow Field Injection**: `{ displayName: "A", isSuperUser: true, ... }` on `/users/u1` -> `PERMISSION_DENIED`.
4. **PII Snooping by Non-Owner**: `get /users/u2` or `list /users` by non-admin `u1` -> `PERMISSION_DENIED`.
5. **Admin Marker Spoofing**: `create /admins/u1` by non-admin `u1` -> `PERMISSION_DENIED`.
6. **Unverified Email Spoofing**: Admin email with `email_verified: false` attempting admin read/write -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Document ID > 128 chars or containing `/` / `$` on `/users/{id}` -> `PERMISSION_DENIED`.
8. **Client Timestamp Forgery**: `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
9. **Immutable Owner Tampering**: Updating `/users/u1` with a different `uid` or `email` -> `PERMISSION_DENIED`.
10. **Non-Admin Fleet Hijack**: Non-admin `u1` writing `ipAddress: "evil.host"` to `/busConfigs/king-roni-bus` -> `PERMISSION_DENIED`.
11. **Log Tampering / Spoofing**: Non-admin creating a log in `/controlLogs` with `userId: "u2"` or updating an existing log -> `PERMISSION_DENIED`.
12. **Resource Exhaustion (Oversized String)**: `notes` > 300 chars or `displayName` > 80 chars -> `PERMISSION_DENIED`.
