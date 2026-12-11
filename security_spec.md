# Security Specification — InfraSheet Studio RBAC & Edit Requests

## 1. Data Invariants
1. **Two-Level Access Control (`admin` vs `user`)**:
   - `pearsparas@gmail.com` (verified via Google Auth with `email_verified == true`) is the bootstrap Admin (`isBootstrapAdmin()`).
   - Additional team members sign in via Google and default to `role: 'user'` (`UserProfile`), strictly prohibited from self-assigning `role: 'admin'`.
   - Only verified Admins can promote/demote team user roles or directly write/delete documents in `/sheets/{sheetId}` and `/siteChangeLogs/{logId}`.
2. **PII Isolation (`users/{userId}`)**:
   - User profiles contain PII (`email`, `displayName`) and are readable (`get`) ONLY by the owner (`request.auth.uid == userId`) or an Admin (`isAdmin()`). Listing all team users (`list`) is strictly restricted to Admins.
3. **View-Only Master Sheets (`/sheets/{sheetId}`)**:
   - Verified authenticated users can read (`get`/`list`) workspace sheets (`workspaceId == 'default'`), and cannot create, update, or delete sheets.
4. **Edit Request Lifecycle (`/editRequests/{requestId}`)**:
   - A verified team user can create a request ONLY with `status: 'pending'`, `requestedByUid == request.auth.uid`, `requestedByEmail == request.auth.token.email`, empty review fields, server timestamps (`request.time`), and a verified existing parent `sheetId` (`exists(.../sheets/$(sheetId))`).
   - A team user can read/list ONLY their own requests (`requestedByUid == request.auth.uid`). Admins can read/list all requests.
   - Once an Admin transitions a request from `'pending'` to `'approved'` or `'rejected'`, the terminal state is locked against further updates.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Admin Escalation on Create**: `{ uid: "u2", email: "user@team.com", displayName: "Dev", role: "admin", createdAt: serverTime, updatedAt: serverTime }` to `/users/u2` by non-admin -> DENIED.
2. **Role Escalation on Profile Update**: `{ role: "admin" }` update on `/users/u2` by `u2` -> DENIED.
3. **Unverified Email Spoof**: Request where `request.auth.token.email == "pearsparas@gmail.com"` and `email_verified == false` -> DENIED.
4. **PII Scraping (`list /users`)**: Team user querying `collection(db, "users")` -> DENIED.
5. **Direct Sheet Mutation by Team User**: `setDoc/updateDoc` on `/sheets/sheet_chandai_147431` by `role: "user"` -> DENIED.
6. **Direct Log Forgery by Team User**: `setDoc` on `/siteChangeLogs/chg_1` by `role: "user"` -> DENIED.
7. **Pre-Approved Edit Request Spoof**: Team user creating `/editRequests/req_1` with `status: "approved"` -> DENIED.
8. **Impersonated Edit Request**: Team user `u2` creating `/editRequests/req_2` with `requestedByUid: "u3"` -> DENIED.
9. **Orphaned Edit Request**: Creating `/editRequests/req_3` with non-existent `sheetId: "non_existent_sheet"` -> DENIED.
10. **Shadow / Ghost Field Injection**: Creating `/editRequests/req_4` with extra key `isAdminApproved: true` -> DENIED.
11. **Terminal State Bypass**: Re-updating an `'approved'` request back to `'pending'` or changing `proposedPatch` -> DENIED.
12. **Client Timestamp Forgery & ID Poisoning**: Creating `/editRequests/invalid..id!` or passing client `Date` instead of `request.time` -> DENIED.
