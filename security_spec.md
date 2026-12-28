# Security Specification — Adonai Studio Firestore

## 1. Access Control Model
- **Authentication**: Google Sign-In only (`request.auth != null`). Write operations additionally require `request.auth.token.email_verified == true`.
- **Ownership**: All user workspaces (`stores`, `completedStores`, `settings`) and profile documents live under `/users/{userId}` and require `request.auth.uid == userId` (or verified `admin` role via `isAdmin()`).
- **No Public Reads/Writes**: Unauthenticated access is denied everywhere; the app remains fully functional offline/locally via `localStorage` without requiring login.
- **PII Protection**: Email and profile fields reside strictly in `/users/{userId}`, readable only by the owner or verified admin.
- **Privilege Escalation Prevention**: Users can create `/users/{userId}` only with `role == 'technician'` (unless already verified bootstrap admin), and `role` is immutable on client `update` unless performed by an admin.

## 2. Structural & Temporal Invariants
- **Immutable Fields**: `uid` / `ownerId`, `storeId`, and `createdAt` cannot be modified after document creation.
- **Server Timestamps**: `createdAt == request.time` on create; `updatedAt == request.time` on both create and update.
- **Strict Field Whitelists**: Every collection uses `hasOnly(...)` so arbitrary or injected properties are rejected.
- **Bounded Payloads**:
  - IDs match `^[a-zA-Z0-9_-]{1,128}$`.
  - String fields have explicit `.size()` caps.
  - Lists (`osTasks`, `cutSheets`, `customItems`) have explicit `.size()` caps (`<= 500`).
  - No `JSON.stringify` blobs and no nested arrays; board matrices are stored via native Firestore `cellRows` and `infoRows` structures and client-checked to stay safely below 900 KB.

## 3. Red Team Verification Checklist ("Dirty Dozen")
1. Unauthenticated `get`/`list`/`create`/`update`/`delete` on `/users/*` -> **DENIED**.
2. User A attempting to read/write `/users/{userB}/stores/{storeId}` -> **DENIED**.
3. Client creating `/users/{uid}` with `role: 'admin'` -> **DENIED**.
4. Client updating `/users/{uid}` to change `role` from `'technician'` to `'admin'` -> **DENIED**.
5. Creating a store workspace with `ownerId != request.auth.uid` or `storeId != pathStoreId` -> **DENIED**.
6. Updating a store workspace while mutating `createdAt` or `ownerId` or `storeId` -> **DENIED**.
7. Writing backdated/client-forged `updatedAt` instead of `request.time` -> **DENIED**.
8. Injecting unexpected extra fields (e.g. `isAdmin: true`, `__proto__`) -> **DENIED**.
9. Creating invalid path ID containing slashes/spaces/dots -> **DENIED**.
10. Sending oversized `osTasks` (> 500) or `bookTitle` (> 200 chars) -> **DENIED**.
11. Reading/writing arbitrary unmapped path `/public/dump` -> **DENIED** (catch-all `false`).
12. `completedStores` missing required `metrics` or invalid `storeName` -> **DENIED**.
