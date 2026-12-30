# Security Specification — PriceScout Firestore Rules

## 1. Data Invariants
1. Every document in `priceAlerts`, `watchlist`, and `searchHistory` must belong to a single verified user (`ownerId == request.auth.uid && request.auth.token.email_verified == true`).
2. `ownerId` and `createdAt` are immutable after document creation.
3. Timestamps (`createdAt`, `updatedAt`) must match `request.time` strictly.
4. All document IDs must satisfy `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
5. All string fields enforce explicit `.size()` caps matching `firebase-blueprint.json`.
6. Bounded array fields (`priceHistory` max 30 entries, `keyFeatures` max 6 entries) reject oversized payloads and check element types when non-empty.
7. List queries explicitly enforce `resource.data.ownerId == request.auth.uid` inside the rule.
8. Unknown shadow fields are rejected via `hasAll(...)` + `hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.

## 2. Dirty Dozen Test Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write** on `/priceAlerts/alert_1` with `auth: null`.
2. **Unverified email write** on `/priceAlerts/alert_2` with `email_verified: false`.
3. **Identity spoofing on create**: `/priceAlerts/alert_3` with `ownerId: "victim-uid"`.
4. **Shadow field injection on create**: `/priceAlerts/alert_4` with extra key `isAdmin: true`.
5. **Client timestamp forgery**: `/priceAlerts/alert_5` with custom `createdAt` != `request.time`.
6. **Cross-user read**: authenticated as `userB`, reading `/priceAlerts/userA_alert`.
7. **Unscoped list query**: listing `/priceAlerts` without `where('ownerId', '==', uid)`.
8. **Invalid document ID poisoning**: writing `/watchlist/bad$id..with spaces`.
9. **Oversized string poisoning**: `/priceAlerts/alert_6` with 500-char `productTitle`.
10. **Unbounded array poisoning**: `/watchlist/watch_2` with 25 entries in `keyFeatures`.
11. **Owner reassignment on update**: updating `/priceAlerts/alert_1` changing `ownerId`.
12. **Type poisoning on update**: updating `/priceAlerts/alert_1` with `targetPrice: "free"`.
