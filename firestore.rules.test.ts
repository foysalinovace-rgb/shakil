/**
 * Security Rules Verification Spec for Wedding Invitation Firestore Rules.
 * Covers all 12 "Dirty Dozen" adversarial payloads defined in security_spec.md.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: null | { uid: string; email: string; email_verified: boolean };
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated SiteConfig Overwrite',
    path: '/siteConfig/main',
    operation: 'update',
    auth: null,
    payload: { groomFirstName: 'Hacked' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Email Spoofing Admin Write (email_verified: false)',
    path: '/siteConfig/main',
    operation: 'update',
    auth: { uid: 'u1', email: 'foysal.inovace@gmail.com', email_verified: false },
    payload: { groomFirstName: 'Spoofed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Non-Gmail Verified Account Admin Access',
    path: '/siteConfig/main',
    operation: 'update',
    auth: { uid: 'u2', email: 'attacker@evil.org', email_verified: true },
    payload: { groomFirstName: 'Unauthorized' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on SiteConfig',
    path: '/siteConfig/main',
    operation: 'create',
    auth: { uid: 'u3', email: 'couple@gmail.com', email_verified: true },
    payload: { groomFirstName: 'A', brideFirstName: 'B', isSuperAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity Spoofing on SiteConfig updatedBy',
    path: '/siteConfig/main',
    operation: 'create',
    auth: { uid: 'u3', email: 'couple@gmail.com', email_verified: true },
    payload: { updatedBy: 'other-uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Forged Timestamp on SiteConfig',
    path: '/siteConfig/main',
    operation: 'create',
    auth: { uid: 'u3', email: 'couple@gmail.com', email_verified: true },
    payload: { updatedAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'ID Poisoning on MediaAsset',
    path: '/media/invalid$id!with*badchars',
    operation: 'create',
    auth: { uid: 'u3', email: 'couple@gmail.com', email_verified: true },
    payload: { kind: 'image', filename: 'a.webp', mimeType: 'image/webp', dataUrl: 'data:image/webp;base64,AAAA', uploadedBy: 'u3' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Invalid Media DataUrl Scheme',
    path: '/media/photo_1',
    operation: 'create',
    auth: { uid: 'u3', email: 'couple@gmail.com', email_verified: true },
    payload: { kind: 'image', filename: 'a.webp', mimeType: 'image/webp', dataUrl: 'javascript:alert(1)', uploadedBy: 'u3' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Public RSVP Collection Scraping',
    path: '/rsvps',
    operation: 'list',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'RSVP Ghost Field and Guest Bounds Poisoning',
    path: '/rsvps/rsvp_1',
    operation: 'create',
    auth: null,
    payload: { name: 'Guest', attending: true, guests: 999, message: '', adminOverride: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'RSVP Immutability Violation',
    path: '/rsvps/rsvp_1',
    operation: 'update',
    auth: null,
    payload: { name: 'Guest', attending: false, guests: 0, message: 'Changed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-User Admin Profile Write',
    path: '/admins/otherUser',
    operation: 'create',
    auth: { uid: 'u3', email: 'couple@gmail.com', email_verified: true },
    payload: { uid: 'otherUser', email: 'couple@gmail.com', displayName: 'Spoof' },
    expected: 'PERMISSION_DENIED',
  },
];
