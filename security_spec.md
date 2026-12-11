# Security Specification — Wedding Invitation Firebase Backend

## 1. Data Invariants

1. **Default Deny**: Any unmatched Firestore path is denied for all reads and writes.
2. **Verified Gmail Admin Boundary**: Only authenticated users with `request.auth.token.email_verified == true` and a verified `@gmail.com` email (or bootstrapped admin `foysal.inovace@gmail.com`) can write `/siteConfig/{configId}`, upload/delete `/media/{mediaId}`, or read/list/delete `/rsvps/{rsvpId}`.
3. **Public Invitation Read**: Unauthenticated wedding guests may `get` `/siteConfig/main` and individual `/media/{mediaId}` assets by valid ID, and may `create` a validated `/rsvps/{rsvpId}` document. Guests can NEVER list `/siteConfig`, list `/media`, read/list `/rsvps`, or read `/admins`.
4. **Strict Schema & Volumetric Limits**: Every write is validated by `isValidSiteConfig()`, `isValidMediaAsset()`, `isValidRsvp()`, or `isValidAdminProfile()` enforcing exact `hasAll` / `hasOnly` keys, string `.size()` ceilings, array `.size()` ceilings, valid IDs, and server timestamp integrity (`== request.time`).
5. **PII Isolation**: Guest RSVP records (`/rsvps/{rsvpId}`) and admin records (`/admins/{userId}`) are never readable by unauthenticated visitors or non-admin users.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **Unauthenticated SiteConfig Overwrite**: Anonymous client attempts `setDoc('/siteConfig/main', validConfig)` -> DENIED.
2. **Email Spoofing Admin Write**: Authenticated user with `email: 'foysal.inovace@gmail.com'` and `email_verified: false` attempts `setDoc('/siteConfig/main', validConfig)` -> DENIED.
3. **Non-Gmail Account Admin Access**: Authenticated user with `email: 'attacker@evil.org'`, `email_verified: true` attempts `setDoc('/siteConfig/main', validConfig)` -> DENIED.
4. **Shadow Field Injection on SiteConfig**: Verified Gmail admin attempts to write `/siteConfig/main` with an extra ghost field `{ isSuperAdmin: true }` -> DENIED (`hasOnly` check).
5. **Identity Spoofing on SiteConfig**: Verified Gmail admin sets `updatedBy` to another UID instead of `request.auth.uid` -> DENIED.
6. **Client Timestamp Tampering on SiteConfig**: Verified Gmail admin sets `updatedAt` to a forged past timestamp instead of `request.time` -> DENIED.
7. **ID Poisoning on MediaAsset**: Admin attempts to create `/media/../../../evil` or a 200-char ID -> DENIED (`isValidId`).
8. **Oversized Media Payload (Denial of Wallet)**: Admin attempts to upload a `dataUrl` exceeding 650,000 bytes or non-data-URL string -> DENIED.
9. **Public RSVP Scraping (PII Leak)**: Unauthenticated visitor attempts `getDocs(collection(db, 'rsvps'))` -> DENIED.
10. **RSVP Shadow Field / Bounds Poisoning**: Guest submits RSVP with `{ name: 'X', attending: true, guests: 999, adminOverride: true }` -> DENIED.
11. **RSVP Immutability Violation**: Guest or non-admin attempts `updateDoc('/rsvps/r1', { attending: false })` -> DENIED.
12. **Admin Profile Cross-User Write / Listing**: Verified Gmail user A attempts to write `/admins/userB` or list `/admins` -> DENIED.
