import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  deleteDoc,
  collection,
  query,
  orderBy,
  limit,
  getDocs,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

export const MEDIA_PREFIX = 'firebase-media://';

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

const cfgRes = await fetch('/firebase-applet-config.json', { cache: 'no-store' });
if (!cfgRes.ok) {
  throw new Error('Failed to load /firebase-applet-config.json');
}
const firebaseConfig = await cfgRes.json();

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Startup connectivity verification
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
if (typeof window !== 'undefined') {
  testConnection();
}

export function handleFirestoreError(error, operationType, path) {
  const user = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user ? user.uid : null,
      email: user ? user.email : null,
      emailVerified: user ? user.emailVerified : null,
      isAnonymous: user ? user.isAnonymous : null,
      tenantId: user ? user.tenantId : null,
      providerInfo:
        user && Array.isArray(user.providerData)
          ? user.providerData.map((p) => ({
              providerId: p.providerId,
              email: p.email,
            }))
          : [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isAllowedGmailUser(user) {
  if (!user || !user.email || !user.emailVerified) return false;
  const email = user.email.trim().toLowerCase();
  return /^[a-z0-9._%+-]+@(gmail|googlemail)\.com$/.test(email) || email === 'foysal.inovace@gmail.com';
}

export function subscribeAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGmail() {
  const result = await signInWithPopup(auth, googleProvider);
  const user = result.user;
  if (!isAllowedGmailUser(user)) {
    await signOut(auth);
    throw new Error('Please sign in using a verified Gmail (@gmail.com) account.');
  }
  const path = `admins/${user.uid}`;
  try {
    await setDoc(doc(db, 'admins', user.uid), {
      uid: user.uid,
      email: String(user.email).slice(0, 200),
      displayName: String(user.displayName || user.email.split('@')[0] || 'Admin').slice(0, 120),
      lastLoginAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
  return user;
}

export async function signOutAdmin() {
  return signOut(auth);
}

// --- Defensive Payload Sanitization (Synced with firebase-blueprint.json & firestore.rules) ---
const STRING_LIMITS = {
  pageTitle: 150,
  groomFirstName: 80,
  brideFirstName: 80,
  groomFullName: 120,
  brideFullName: 120,
  welcomeEyebrow: 150,
  receptionWelcomeEyebrow: 150,
  envelopeDateText: 100,
  receptionEnvelopeDateText: 100,
  envelopeInviteText: 200,
  receptionEnvelopeInviteText: 200,
  envelopeOpenLabel: 60,
  ceremonyHeading: 120,
  receptionCardHeading: 120,
  groomParentsLabel: 80,
  groomFather: 120,
  groomMother: 120,
  groomParentsAddress: 300,
  brideParentsLabel: 80,
  brideFather: 120,
  brideMother: 120,
  brideParentsAddress: 300,
  announcementText: 400,
  receptionAnnouncementText: 400,
  ceremonyTitle: 250,
  receptionEventTitle: 250,
  ceremonyAtPrefix: 40,
  ceremonyTime: 30,
  galleryHeading: 120,
  receptionHeading: 120,
  receptionSubtitle: 250,
  receptionTime: 30,
  welcomeLabel: 80,
  welcomeTime: 30,
  receptionSlotLabel: 80,
  receptionSlotTime: 30,
  countdownHeading: 120,
  addToCalendarLabel: 80,
  rsvpButtonLabel: 80,
  rsvpModalTitle: 150,
  rsvpModalSubtitle: 400,
  venueHeading: 120,
  venueNameAndAddress: 400,
  directionsLabel: 80,
  directionsUrl: 600,
  mapLat: 30,
  mapLng: 30,
  footerMessage: 400,
  footerCreditText: 120,
  footerCreditUrl: 400,
};

function cleanStr(val, maxLen, fallback = '') {
  const s = val === undefined || val === null ? fallback : String(val);
  return s.slice(0, maxLen);
}

export function sanitizeSiteConfigPayload(raw, user) {
  const out = {};
  for (const [key, maxLen] of Object.entries(STRING_LIMITS)) {
    out[key] = cleanStr(raw[key], maxLen, '');
  }

  // Enforce non-empty required couple names
  out.groomFirstName = (out.groomFirstName.trim() || 'Groom').slice(0, 80);
  out.brideFirstName = (out.brideFirstName.trim() || 'Bride').slice(0, 80);
  out.groomFullName = (out.groomFullName.trim() || out.groomFirstName).slice(0, 120);
  out.brideFullName = (out.brideFullName.trim() || out.brideFirstName).slice(0, 120);

  out.showEnvelope = Boolean(raw.showEnvelope);
  out.enableMusic = Boolean(raw.enableMusic);

  const isoRaw = String(raw.weddingDateISO || '').trim();
  out.weddingDateISO = /^\d{4}-\d{2}-\d{2}$/.test(isoRaw) ? isoRaw : '2027-05-23';

  const recIsoRaw = String(raw.receptionDateISO || '').trim();
  out.receptionDateISO = /^\d{4}-\d{2}-\d{2}$/.test(recIsoRaw) ? recIsoRaw : '';

  const tzRaw = String(raw.timezoneOffset || '').trim();
  out.timezoneOffset = /^[+-]\d{2}:\d{2}$/.test(tzRaw) ? tzRaw : '+06:00';

  const photosRaw = Array.isArray(raw.photos) ? raw.photos : [];
  out.photos = photosRaw
    .map((u) => String(u || '').trim().slice(0, 600))
    .filter(Boolean)
    .slice(0, 40);

  const tracksRaw = Array.isArray(raw.musicTracks) ? raw.musicTracks : [];
  out.musicTracks = tracksRaw
    .map((t) => {
      if (typeof t === 'string') {
        const u = t.trim().slice(0, 600);
        return u ? { title: 'Wedding Song', url: u } : null;
      }
      if (!t || typeof t !== 'object') return null;
      const u = String(t.url || '').trim().slice(0, 600);
      if (!u) return null;
      return {
        title: String(t.title || 'Wedding Song').trim().slice(0, 120),
        url: u,
      };
    })
    .filter(Boolean)
    .slice(0, 20);

  out.updatedBy = user.uid.slice(0, 128);
  out.updatedByEmail = String(user.email || '').slice(0, 200);
  out.updatedAt = serverTimestamp();
  return out;
}

export async function loadSiteConfigFromFirebase() {
  const path = 'siteConfig/main';
  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'main'));
    return snap.exists() ? snap.data() : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveSiteConfigToFirebase(rawConfig) {
  const user = auth.currentUser;
  if (!isAllowedGmailUser(user)) {
    throw new Error('Admin Gmail sign-in is required to save changes.');
  }
  const path = 'siteConfig/main';
  const payload = sanitizeSiteConfigPayload(rawConfig, user);
  try {
    await setDoc(doc(db, 'siteConfig', 'main'), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Media Storage in Firebase Firestore (/media/{mediaId}) ---
const mediaCache = new Map();

function randomId(prefix) {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Invalid image file'));
    img.src = src;
  });
}

async function compressImageFile(file) {
  const originalDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(originalDataUrl);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas compression unavailable');
  }

  const maxDims = [1280, 1024, 800, 640];
  const qualities = [0.82, 0.72, 0.62, 0.5];

  for (const maxDim of maxDims) {
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    if (w > maxDim || h > maxDim) {
      if (w >= h) {
        h = Math.round((h * maxDim) / w);
        w = maxDim;
      } else {
        w = Math.round((w * maxDim) / h);
        h = maxDim;
      }
    }
    canvas.width = Math.max(1, w);
    canvas.height = Math.max(1, h);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    for (const q of qualities) {
      let encoded = canvas.toDataURL('image/webp', q);
      let mimeType = 'image/webp';
      if (!encoded.startsWith('data:image/webp')) {
        encoded = canvas.toDataURL('image/jpeg', q);
        mimeType = 'image/jpeg';
      }
      if (encoded.length <= 520000) {
        return { dataUrl: encoded, mimeType };
      }
    }
  }

  throw new Error('Image is too large even after compression. Please choose a smaller photo.');
}

export async function uploadMediaToFirebase(file, kind = 'image') {
  const user = auth.currentUser;
  if (!isAllowedGmailUser(user)) {
    throw new Error('Please sign in with Gmail before uploading.');
  }

  let dataUrl = '';
  let mimeType = '';

  if (kind === 'image') {
    const compressed = await compressImageFile(file);
    dataUrl = compressed.dataUrl;
    mimeType = compressed.mimeType;
  } else {
    dataUrl = await readFileAsDataUrl(file);
    const mimeMatch = /^data:([^;]+);base64,/.exec(dataUrl);
    mimeType = mimeMatch ? mimeMatch[1] : file.type || 'audio/mpeg';
    const allowedAudio = ['audio/mpeg', 'audio/wav', 'audio/ogg'];
    if (!allowedAudio.includes(mimeType)) {
      throw new Error('Unsupported audio format. Use MP3, WAV, or OGG (or paste an external audio URL).');
    }
    if (dataUrl.length > 620000) {
      throw new Error(
        'Audio file exceeds Firebase document size limit (~450 KB). Please paste a direct MP3 URL instead.'
      );
    }
  }

  const mediaId = randomId(kind === 'audio' ? 'aud' : 'img');
  const filename = String(file.name || `${kind}_upload`).replace(/[^\w.\- ]/g, '_').slice(0, 120) || 'upload';
  const path = `media/${mediaId}`;

  try {
    await setDoc(doc(db, 'media', mediaId), {
      kind,
      filename,
      mimeType: mimeType.slice(0, 60),
      dataUrl,
      uploadedBy: user.uid.slice(0, 128),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const refUrl = `${MEDIA_PREFIX}${mediaId}`;
  mediaCache.set(refUrl, dataUrl);
  return { refUrl, dataUrl, mediaId };
}

export async function resolveMediaUrl(url) {
  if (!url || typeof url !== 'string' || !url.startsWith(MEDIA_PREFIX)) {
    return url;
  }
  if (mediaCache.has(url)) {
    return mediaCache.get(url);
  }
  const mediaId = url.slice(MEDIA_PREFIX.length).trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(mediaId)) {
    return '';
  }
  const path = `media/${mediaId}`;
  try {
    const snap = await getDoc(doc(db, 'media', mediaId));
    if (snap.exists() && snap.data().dataUrl) {
      const resolved = snap.data().dataUrl;
      mediaCache.set(url, resolved);
      return resolved;
    }
    return '';
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function deleteMediaFromFirebase(url) {
  if (!url || typeof url !== 'string' || !url.startsWith(MEDIA_PREFIX)) {
    return;
  }
  const mediaId = url.slice(MEDIA_PREFIX.length).trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(mediaId)) return;
  const path = `media/${mediaId}`;
  try {
    await deleteDoc(doc(db, 'media', mediaId));
    mediaCache.delete(url);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- RSVP Operations in Firebase Firestore (/rsvps/{rsvpId}) ---
export async function submitRsvpToFirebase(entry) {
  const rsvpId = randomId('rsvp');
  const attending = Boolean(entry.attending);
  const guests = attending ? Math.max(1, Math.min(20, Math.round(Number(entry.guests) || 1))) : 0;
  const inviteType = entry.inviteType === 'reception' ? 'reception' : 'full';
  const payload = {
    name: String(entry.name || '').trim().slice(0, 200),
    inviteType,
    attending,
    guests,
    message: String(entry.message || '').trim().slice(0, 1000),
    createdAt: serverTimestamp(),
  };
  if (!payload.name) {
    throw new Error('Name is required');
  }
  const path = `rsvps/${rsvpId}`;
  try {
    await setDoc(doc(db, 'rsvps', rsvpId), payload);
    return { id: rsvpId, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadRsvpsFromFirebase() {
  const user = auth.currentUser;
  if (!isAllowedGmailUser(user)) {
    return [];
  }
  const path = 'rsvps';
  try {
    const q = query(collection(db, 'rsvps'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt && typeof data.createdAt.toDate === 'function' ? data.createdAt.toDate() : null;
      return {
        id: d.id,
        name: data.name || '',
        inviteType: data.inviteType === 'reception' ? 'reception' : 'full',
        attending: Boolean(data.attending),
        guests: Number(data.guests || 0),
        message: data.message || '',
        submittedAt: ts ? ts.toISOString() : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteRsvpFromFirebase(rsvpId) {
  const path = `rsvps/${rsvpId}`;
  try {
    await deleteDoc(doc(db, 'rsvps', rsvpId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
