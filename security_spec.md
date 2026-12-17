# Security Specification — Injaz Escrow

## 1. Data Invariants
1. Only an authenticated user with a verified email (`request.auth.token.email_verified == true`) matching the bootstrapped admin email (`smmacraft@gmail.com`) or an existing `/admins/{uid}` document holds `isAdmin()` privileges.
2. Users cannot self-register into `/admins/{uid}` or escalate roles (`role` is immutable and strictly `'admin'`).
3. `/moderators/{modId}` is readable and writable exclusively by `isAdmin()`, with strict Saudi phone regex `^05\d{8}$` and server timestamp `request.time`.
4. `/listings/{listingId}` restricts public reads (`get`/`list`) to `resource.data.status == 'ok'` unless `isAdmin()`. Creators cannot set `status` to `'ok'` or modify another user's listing.
5. `/deals/{dealId}` is strictly isolated to `ownerUid == request.auth.uid` or `isAdmin()`. Terminal states (`released`, `cancelled`) lock against non-admin updates.
6. All document IDs are validated with `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars), and all strings enforce `.size()` limits.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read of `/admins/any` -> `PERMISSION_DENIED`
2. Unverified email spoof (`email: "smmacraft@gmail.com"`, `email_verified: false`) writing `/admins/attacker` -> `PERMISSION_DENIED`
3. Non-admin authenticated user creating `/admins/self` -> `PERMISSION_DENIED`
4. Non-admin user reading `/moderators/mod1` -> `PERMISSION_DENIED`
5. Admin creating `/moderators/mod1` with invalid phone `"12345"` -> `PERMISSION_DENIED`
6. User creating `/listings/l1` with pre-approved `status: "ok"` -> `PERMISSION_DENIED`
7. User creating `/listings/l1` with shadow key `isFeatured: true` -> `PERMISSION_DENIED`
8. Unauthenticated user listing pending `/listings` (`status == 'pending'`) -> `PERMISSION_DENIED`
9. User B reading User A's `/deals/d1` -> `PERMISSION_DENIED`
10. User creating `/deals/d1` with `ownerUid` spoofed to another UID -> `PERMISSION_DENIED`
11. User updating a `released` deal directly via client SDK -> `PERMISSION_DENIED`
12. Any user writing a document with oversized `title` (> 120 chars) or client-forged `createdAt` != `request.time` -> `PERMISSION_DENIED`
