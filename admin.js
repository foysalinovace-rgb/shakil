import {
  MEDIA_PREFIX,
  isAllowedGmailUser,
  subscribeAuth,
  signInWithGmail,
  signOutAdmin,
  loadSiteConfigFromFirebase,
  saveSiteConfigToFirebase,
  uploadMediaToFirebase,
  resolveMediaUrl,
  deleteMediaFromFirebase,
  loadRsvpsFromFirebase,
  deleteRsvpFromFirebase,
} from '/firebase-client.js';

const authGate = document.getElementById('admin-auth-gate');
const authLoadingState = document.getElementById('auth-loading-state');
const authLoginState = document.getElementById('auth-login-state');
const authErrorMsg = document.getElementById('auth-error-msg');
const gmailSigninBtn = document.getElementById('gmail-signin-btn');
const gmailSigninLabel = document.getElementById('gmail-signin-label');
const appShell = document.getElementById('admin-app-shell');
const userEmailEl = document.getElementById('admin-user-email');
const userAvatarEl = document.getElementById('admin-user-avatar');
const signOutBtn = document.getElementById('sign-out-btn');

const form = document.getElementById('admin-form');
const photosListEl = document.getElementById('photos-list');
const tracksListEl = document.getElementById('tracks-list');
const rsvpListWrap = document.getElementById('rsvp-list-wrap');
const rsvpTotalCount = document.getElementById('rsvp-total-count');
const rsvpBreakdownEl = document.getElementById('rsvp-breakdown');

const fullInviteUrlInput = document.getElementById('full-invite-url');
const receptionInviteUrlInput = document.getElementById('reception-invite-url');
const customLinkModeSelect = document.getElementById('custom-link-mode');
const customLinkGuestInput = document.getElementById('custom-link-guest');
const customLinkPreviewInput = document.getElementById('custom-link-preview');

let currentUser = null;
let hasLoadedDashboard = false;
let allRsvps = [];
let activeRsvpFilter = 'all';
let state = {
  photos: [],
  musicTracks: [],
  pendingDeleteMediaUrls: [],
};

// --- Shareable Links & Guest Link Generator ---
async function copyTextToClipboard(text, successMsg) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const tmp = document.createElement('textarea');
      tmp.value = text;
      tmp.style.position = 'fixed';
      tmp.style.opacity = '0';
      document.body.appendChild(tmp);
      tmp.select();
      document.execCommand('copy');
      tmp.remove();
    }
    showToast(successMsg);
  } catch (_) {
    showToast('Could not copy automatically — please copy from the box.', true);
  }
}

function buildCustomInviteUrl() {
  const origin = window.location.origin;
  const mode = customLinkModeSelect ? customLinkModeSelect.value : 'full';
  const basePath = mode === 'reception' ? '/reception' : '/';
  const guest = customLinkGuestInput ? customLinkGuestInput.value.trim() : '';
  const url = new URL(basePath, origin);
  if (guest) {
    url.searchParams.set('to', guest);
  }
  return url.toString();
}

function initShareLinks() {
  const origin = window.location.origin;
  const fullUrl = `${origin}/`;
  const receptionUrl = `${origin}/reception`;

  if (fullInviteUrlInput) fullInviteUrlInput.value = fullUrl;
  if (receptionInviteUrlInput) receptionInviteUrlInput.value = receptionUrl;

  const updatePreview = () => {
    if (customLinkPreviewInput) {
      customLinkPreviewInput.value = buildCustomInviteUrl();
    }
  };
  updatePreview();

  const copyFullBtn = document.getElementById('copy-full-url-btn');
  if (copyFullBtn) {
    copyFullBtn.addEventListener('click', () =>
      copyTextToClipboard(fullUrl, 'Copied Wedding + Reception link!')
    );
  }
  const copyRecBtn = document.getElementById('copy-reception-url-btn');
  if (copyRecBtn) {
    copyRecBtn.addEventListener('click', () =>
      copyTextToClipboard(receptionUrl, 'Copied Reception Only link!')
    );
  }
  const copyCustomBtn = document.getElementById('copy-custom-url-btn');
  if (copyCustomBtn) {
    copyCustomBtn.addEventListener('click', () => {
      const url = buildCustomInviteUrl();
      copyTextToClipboard(url, 'Copied personalized guest link!');
    });
  }
  if (customLinkModeSelect) customLinkModeSelect.addEventListener('change', updatePreview);
  if (customLinkGuestInput) customLinkGuestInput.addEventListener('input', updatePreview);
}
initShareLinks();

function showToast(msg, isError = false) {
  const wrap = document.getElementById('admin-toast-wrap');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = 'pointer-events-auto rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-lg';
  el.style.backgroundColor = isError ? '#b91c1c' : '#2e4733';
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function showAuthError(msg) {
  if (!authErrorMsg) return;
  if (!msg) {
    authErrorMsg.classList.add('hidden');
    authErrorMsg.textContent = '';
    return;
  }
  authErrorMsg.textContent = msg;
  authErrorMsg.classList.remove('hidden');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = String(str ?? '');
  return div.innerHTML;
}

// --- Photo Gallery Rendering (Resolves Firebase Media Previews) ---
function renderPhotos() {
  photosListEl.innerHTML = '';
  if (!state.photos.length) {
    photosListEl.innerHTML = '<p class="text-xs text-gray-400 sm:col-span-2">No photos added yet.</p>';
    return;
  }

  state.photos.forEach((url, idx) => {
    const isFirebaseMedia = typeof url === 'string' && url.startsWith(MEDIA_PREFIX);
    const card = document.createElement('div');
    card.className = 'flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50/50 p-2.5';
    card.innerHTML = `
      <img data-thumb-idx="${idx}" src="${
        isFirebaseMedia ? '' : escapeHtml(url)
      }" alt="Photo ${idx + 1}" class="h-16 w-12 shrink-0 rounded-lg object-cover border border-gray-200 bg-gray-100" />
      <div class="min-w-0 flex-1 space-y-1.5">
        ${
          isFirebaseMedia
            ? `<div class="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800">
                 <span>Saved in Firebase</span>
                 <span class="truncate text-[11px] opacity-70">(${escapeHtml(url.slice(MEDIA_PREFIX.length))})</span>
               </div>`
            : `<input type="text" data-photo-idx="${idx}" value="${escapeHtml(url)}" class="admin-input text-xs py-1.5" placeholder="/images/... or https://..." />`
        }
        <div class="flex items-center gap-1.5 text-xs">
          <button type="button" data-move-photo="-1" data-idx="${idx}" class="rounded border border-gray-300 bg-white px-2 py-0.5 hover:bg-gray-100 cursor-pointer" title="Move up">↑</button>
          <button type="button" data-move-photo="1" data-idx="${idx}" class="rounded border border-gray-300 bg-white px-2 py-0.5 hover:bg-gray-100 cursor-pointer" title="Move down">↓</button>
          <span class="text-gray-400 ml-1">#${idx + 1}</span>
          <button type="button" data-del-photo="${idx}" class="ml-auto rounded border border-red-200 bg-white px-2 py-0.5 text-red-600 hover:bg-red-50 cursor-pointer">Remove</button>
        </div>
      </div>
    `;
    photosListEl.appendChild(card);

    if (isFirebaseMedia) {
      const thumbImg = card.querySelector(`img[data-thumb-idx="${idx}"]`);
      resolveMediaUrl(url)
        .then((resolved) => {
          if (thumbImg && resolved) thumbImg.src = resolved;
        })
        .catch(() => {});
    }
  });

  photosListEl.querySelectorAll('input[data-photo-idx]').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      const idx = Number(e.target.getAttribute('data-photo-idx'));
      state.photos[idx] = e.target.value;
      const thumb = photosListEl.querySelector(`img[data-thumb-idx="${idx}"]`);
      if (thumb) thumb.src = e.target.value;
    });
  });

  photosListEl.querySelectorAll('button[data-move-photo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-idx'));
      const dir = Number(btn.getAttribute('data-move-photo'));
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= state.photos.length) return;
      const copy = [...state.photos];
      [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
      state.photos = copy;
      renderPhotos();
    });
  });

  photosListEl.querySelectorAll('button[data-del-photo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-del-photo'));
      const removed = state.photos.splice(idx, 1)[0];
      if (typeof removed === 'string' && removed.startsWith(MEDIA_PREFIX)) {
        state.pendingDeleteMediaUrls.push(removed);
      }
      renderPhotos();
    });
  });
}

function renderTracks() {
  tracksListEl.innerHTML = '';
  if (!state.musicTracks.length) {
    tracksListEl.innerHTML = '<p class="text-xs text-gray-400">No music tracks configured.</p>';
    return;
  }

  state.musicTracks.forEach((track, idx) => {
    const isFirebaseMedia = typeof track.url === 'string' && track.url.startsWith(MEDIA_PREFIX);
    const row = document.createElement('div');
    row.className = 'grid grid-cols-1 gap-2 rounded-xl border border-gray-200 bg-gray-50/50 p-3 sm:grid-cols-[1fr_1.4fr_auto] items-center';
    row.innerHTML = `
      <input type="text" data-track-title="${idx}" value="${escapeHtml(track.title || '')}" class="admin-input text-xs py-1.5" placeholder="Song title" />
      ${
        isFirebaseMedia
          ? `<div class="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 truncate">Saved in Firebase (${escapeHtml(
              track.url.slice(MEDIA_PREFIX.length)
            )})</div>`
          : `<input type="text" data-track-url="${idx}" value="${escapeHtml(track.url || '')}" class="admin-input text-xs py-1.5" placeholder="/music/song.mp3 or https://..." />`
      }
      <button type="button" data-del-track="${idx}" class="rounded border border-red-200 bg-white px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 cursor-pointer">Remove</button>
    `;
    tracksListEl.appendChild(row);
  });

  tracksListEl.querySelectorAll('input[data-track-title]').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      state.musicTracks[Number(e.target.getAttribute('data-track-title'))].title = e.target.value;
    });
  });
  tracksListEl.querySelectorAll('input[data-track-url]').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      state.musicTracks[Number(e.target.getAttribute('data-track-url'))].url = e.target.value;
    });
  });
  tracksListEl.querySelectorAll('button[data-del-track]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const removed = state.musicTracks.splice(Number(btn.getAttribute('data-del-track')), 1)[0];
      if (removed && typeof removed.url === 'string' && removed.url.startsWith(MEDIA_PREFIX)) {
        state.pendingDeleteMediaUrls.push(removed.url);
      }
      renderTracks();
    });
  });
}

function populateForm(cfg) {
  Array.from(form.elements).forEach((el) => {
    if (!el.name) return;
    if (el.type === 'checkbox') {
      el.checked = cfg[el.name] !== false;
    } else if (Object.prototype.hasOwnProperty.call(cfg, el.name)) {
      el.value = cfg[el.name] ?? '';
    }
  });

  state.photos = Array.isArray(cfg.photos) ? [...cfg.photos] : [];
  state.musicTracks = Array.isArray(cfg.musicTracks)
    ? cfg.musicTracks.map((t) => (typeof t === 'string' ? { title: t, url: t } : { ...t }))
    : [];
  state.pendingDeleteMediaUrls = [];
  renderPhotos();
  renderTracks();
}

function collectFormConfig() {
  const out = {};
  Array.from(form.elements).forEach((el) => {
    if (!el.name) return;
    if (el.type === 'checkbox') {
      out[el.name] = Boolean(el.checked);
    } else {
      out[el.name] = el.value;
    }
  });
  out.photos = state.photos.map((u) => String(u || '').trim()).filter(Boolean);
  out.musicTracks = state.musicTracks
    .map((t) => ({ title: String(t.title || '').trim(), url: String(t.url || '').trim() }))
    .filter((t) => t.url);
  return out;
}

async function fetchDefaultSiteData() {
  const res = await fetch('/data/default-site-data.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('Could not load default data');
  return res.json();
}

async function loadConfig() {
  let defaults = {};
  try {
    defaults = await fetchDefaultSiteData();
  } catch (_) {}
  try {
    const remote = await loadSiteConfigFromFirebase();
    if (remote) {
      populateForm({ ...defaults, ...remote });
      return;
    }
  } catch (err) {
    showToast('Could not read Firebase config. Loading defaults.', true);
  }
  populateForm(defaults);
}

function renderRsvpList() {
  const fullAttending = allRsvps
    .filter((r) => r.inviteType !== 'reception' && r.attending)
    .reduce((sum, r) => sum + Number(r.guests || 1), 0);
  const recAttending = allRsvps
    .filter((r) => r.inviteType === 'reception' && r.attending)
    .reduce((sum, r) => sum + Number(r.guests || 1), 0);
  const totalAttending = fullAttending + recAttending;

  rsvpTotalCount.textContent = `${allRsvps.length} responses · ${totalAttending} attending guests`;
  if (rsvpBreakdownEl) {
    rsvpBreakdownEl.textContent = `Wedding + Reception: ${fullAttending} guests · Reception Only: ${recAttending} guests`;
  }

  document.querySelectorAll('button[data-rsvp-filter]').forEach((btn) => {
    const active = btn.getAttribute('data-rsvp-filter') === activeRsvpFilter;
    btn.classList.toggle('bg-[#2e4733]', active);
    btn.classList.toggle('text-white', active);
    btn.classList.toggle('font-semibold', active);
    btn.classList.toggle('text-gray-600', !active);
    btn.classList.toggle('font-medium', !active);
  });

  const filtered = allRsvps.filter((r) => {
    if (activeRsvpFilter === 'full') return r.inviteType !== 'reception';
    if (activeRsvpFilter === 'reception') return r.inviteType === 'reception';
    return true;
  });

  if (!filtered.length) {
    rsvpListWrap.innerHTML = '<p class="text-xs text-gray-400">No RSVPs found in this category.</p>';
    return;
  }

  rsvpListWrap.innerHTML = filtered
    .map((r) => {
      const isRec = r.inviteType === 'reception';
      return `
      <div class="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-gray-200 bg-gray-50/50 p-3">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-semibold text-gray-900">${escapeHtml(r.name)}</span>
            <span class="rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              isRec ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'
            }">${isRec ? 'Reception Only' : 'Wedding + Reception'}</span>
            <span class="rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              r.attending ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
            }">${r.attending ? `Attending (${r.guests})` : 'Not Attending'}</span>
          </div>
          ${r.message ? `<p class="mt-1 text-xs text-gray-600">${escapeHtml(r.message)}</p>` : ''}
          <p class="mt-1 text-[11px] text-gray-400">${new Date(r.submittedAt).toLocaleString()}</p>
        </div>
        <button type="button" data-del-rsvp="${escapeHtml(r.id)}" class="rounded border border-red-200 bg-white px-2.5 py-1 text-xs text-red-600 hover:bg-red-50 cursor-pointer">Delete</button>
      </div>`;
    })
    .join('');

  rsvpListWrap.querySelectorAll('button[data-del-rsvp]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del-rsvp');
      btn.disabled = true;
      try {
        await deleteRsvpFromFirebase(id);
        showToast('RSVP deleted from Firebase.');
        await loadRsvps();
      } catch (err) {
        btn.disabled = false;
        showToast('Failed to delete RSVP.', true);
      }
    });
  });
}

document.querySelectorAll('button[data-rsvp-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeRsvpFilter = btn.getAttribute('data-rsvp-filter') || 'all';
    renderRsvpList();
  });
});

async function loadRsvps() {
  if (!isAllowedGmailUser(currentUser)) return;
  try {
    allRsvps = await loadRsvpsFromFirebase();
    renderRsvpList();
  } catch (err) {
    showToast('Could not load RSVPs from Firebase.', true);
  }
}

function setSaveButtonsLoading(loading) {
  const btns = [
    document.getElementById('save-top-btn'),
    document.getElementById('save-bottom-btn'),
    document.getElementById('save-and-open-btn'),
  ];
  btns.forEach((b) => {
    if (b) b.disabled = loading;
  });
}

async function saveChanges(openFrontAfter = false) {
  if (!isAllowedGmailUser(currentUser)) {
    showToast('Please sign in with Gmail first.', true);
    return;
  }
  const payload = collectFormConfig();
  setSaveButtonsLoading(true);
  try {
    await saveSiteConfigToFirebase(payload);

    // Clean up any removed Firebase-stored media assets
    const toDelete = [...state.pendingDeleteMediaUrls];
    state.pendingDeleteMediaUrls = [];
    for (const url of toDelete) {
      if (!payload.photos.includes(url)) {
        await deleteMediaFromFirebase(url).catch(() => {});
      }
    }

    showToast('Saved to Firebase! Front page is now updated.');
    if (openFrontAfter) {
      window.location.href = '/?open=1';
    }
  } catch (err) {
    showToast(`Save failed: ${err.message}`, true);
  } finally {
    setSaveButtonsLoading(false);
  }
}

// --- Auth Gate Lifecycle ---
subscribeAuth(async (user) => {
  if (user && isAllowedGmailUser(user)) {
    currentUser = user;
    authGate.classList.add('hidden');
    appShell.classList.remove('hidden');
    userEmailEl.textContent = user.email;
    if (user.photoURL) {
      userAvatarEl.src = user.photoURL;
      userAvatarEl.classList.remove('hidden');
    } else {
      userAvatarEl.classList.add('hidden');
    }

    if (!hasLoadedDashboard) {
      hasLoadedDashboard = true;
      await Promise.all([loadConfig(), loadRsvps()]);
    }
  } else {
    currentUser = null;
    hasLoadedDashboard = false;
    appShell.classList.add('hidden');
    authGate.classList.remove('hidden');
    authLoadingState.classList.add('hidden');
    authLoginState.classList.remove('hidden');

    if (user && !isAllowedGmailUser(user)) {
      await signOutAdmin().catch(() => {});
      showAuthError('Please use a verified Gmail (@gmail.com) account to log in.');
    }
  }
});

gmailSigninBtn.addEventListener('click', async () => {
  showAuthError('');
  gmailSigninBtn.disabled = true;
  gmailSigninLabel.textContent = 'Signing in with Google...';
  try {
    await signInWithGmail();
  } catch (err) {
    const code = err && err.code ? err.code : '';
    if (code === 'auth/popup-closed-by-user') {
      showAuthError('Sign-in popup was closed. Please try again.');
    } else if (code === 'auth/popup-blocked') {
      showAuthError('Popup was blocked by the browser. Please allow popups for this site and try again.');
    } else {
      showAuthError(err && err.message ? err.message : 'Sign-in failed. Please try again.');
    }
  } finally {
    gmailSigninBtn.disabled = false;
    gmailSigninLabel.textContent = 'Continue with Gmail';
  }
});

signOutBtn.addEventListener('click', async () => {
  await signOutAdmin();
  showToast('Signed out.');
});

// --- Form & Media Listeners ---
form.addEventListener('submit', (e) => {
  e.preventDefault();
  saveChanges(false);
});

document.getElementById('save-top-btn').addEventListener('click', () => saveChanges(false));
document.getElementById('save-and-open-btn').addEventListener('click', () => saveChanges(true));

document.getElementById('reset-defaults-btn').addEventListener('click', async () => {
  if (!isAllowedGmailUser(currentUser)) return;
  try {
    const defaults = await fetchDefaultSiteData();
    populateForm(defaults);
    await saveSiteConfigToFirebase(defaults);
    showToast('Reset to defaults and saved to Firebase.');
  } catch (err) {
    showToast(`Reset failed: ${err.message}`, true);
  }
});

document.getElementById('add-photo-url-btn').addEventListener('click', () => {
  if (state.photos.length >= 40) {
    showToast('Maximum 40 photos allowed.', true);
    return;
  }
  state.photos.push('');
  renderPhotos();
});

document.getElementById('add-track-btn').addEventListener('click', () => {
  if (state.musicTracks.length >= 20) {
    showToast('Maximum 20 music tracks allowed.', true);
    return;
  }
  state.musicTracks.push({ title: 'New Song', url: '' });
  renderTracks();
});

document.getElementById('photo-upload-input').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;

  const uploadLabel = document.getElementById('photo-upload-label');
  const prevText = uploadLabel ? uploadLabel.childNodes[0].nodeValue : null;
  if (uploadLabel && uploadLabel.childNodes[0]) {
    uploadLabel.childNodes[0].nodeValue = 'Uploading to Firebase...';
  }

  let uploadedCount = 0;
  for (const file of files) {
    if (state.photos.length >= 40) {
      showToast('Reached the maximum of 40 gallery photos.', true);
      break;
    }
    try {
      const result = await uploadMediaToFirebase(file, 'image');
      state.photos.push(result.refUrl);
      uploadedCount += 1;
    } catch (err) {
      showToast(err.message || 'Image upload failed', true);
    }
  }

  e.target.value = '';
  if (uploadLabel && uploadLabel.childNodes[0] && prevText) {
    uploadLabel.childNodes[0].nodeValue = prevText;
  }
  renderPhotos();
  if (uploadedCount > 0) {
    showToast(`Uploaded ${uploadedCount} photo(s) to Firebase! Click Save Changes to publish.`);
  }
});

document.getElementById('audio-upload-input').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    const result = await uploadMediaToFirebase(file, 'audio');
    state.musicTracks.push({
      title: file.name.replace(/\.[^.]+$/, '').slice(0, 120),
      url: result.refUrl,
    });
    renderTracks();
    showToast('Audio saved to Firebase! Click Save Changes to publish.');
  } catch (err) {
    showToast(err.message || 'Audio upload failed', true);
  }
  e.target.value = '';
});

document.getElementById('autofill-dir-btn').addEventListener('click', () => {
  const venue = form.elements.venueNameAndAddress.value.trim();
  if (!venue) return;
  form.elements.directionsUrl.value = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    venue
  )}`;
  showToast('Directions link generated from Venue Name.');
});

document.getElementById('geocode-btn').addEventListener('click', async () => {
  const venue = form.elements.venueNameAndAddress.value.trim().replace(/\n+/g, ', ');
  const statusEl = document.getElementById('geocode-status');
  if (!venue) return;
  statusEl.textContent = 'Looking up coordinates...';
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(venue)}`
    );
    const results = await res.json();
    if (Array.isArray(results) && results.length > 0) {
      form.elements.mapLat.value = Number(results[0].lat).toFixed(4);
      form.elements.mapLng.value = Number(results[0].lon).toFixed(4);
      statusEl.textContent = `Found: ${results[0].display_name}`;
    } else {
      statusEl.textContent = 'Location not found — please enter Latitude & Longitude manually.';
    }
  } catch (_) {
    statusEl.textContent = 'Lookup failed — please enter Latitude & Longitude manually.';
  }
});

document.getElementById('refresh-rsvps-btn').addEventListener('click', loadRsvps);

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function formatIsoDisplay(val) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val || '');
  if (!m) return '';
  return `${MONTH_NAMES[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
}

form.elements.weddingDateISO.addEventListener('change', (e) => {
  const formatted = formatIsoDisplay(e.target.value);
  if (formatted) {
    form.elements.envelopeDateText.value = formatted;
    if (!form.elements.receptionDateISO.value) {
      form.elements.receptionEnvelopeDateText.value = formatted;
    }
  }
});

if (form.elements.receptionDateISO) {
  form.elements.receptionDateISO.addEventListener('change', (e) => {
    const formatted = formatIsoDisplay(e.target.value);
    if (formatted) {
      form.elements.receptionEnvelopeDateText.value = formatted;
    }
  });
}
