(() => {
  'use strict';

  const form = document.getElementById('admin-form');
  const photosListEl = document.getElementById('photos-list');
  const tracksListEl = document.getElementById('tracks-list');
  const rsvpListWrap = document.getElementById('rsvp-list-wrap');
  const rsvpTotalCount = document.getElementById('rsvp-total-count');

  let state = {
    photos: [],
    musicTracks: [],
  };

  function showToast(msg, isError = false) {
    const wrap = document.getElementById('admin-toast-wrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'pointer-events-auto rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-lg';
    el.style.backgroundColor = isError ? '#b91c1c' : '#2e4733';
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function renderPhotos() {
    photosListEl.innerHTML = '';
    if (!state.photos.length) {
      photosListEl.innerHTML = '<p class="text-xs text-gray-400 sm:col-span-2">No photos added yet.</p>';
      return;
    }

    state.photos.forEach((url, idx) => {
      const card = document.createElement('div');
      card.className = 'flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50/50 p-2.5';
      card.innerHTML = `
        <img src="${escapeHtml(url)}" alt="Photo ${idx + 1}" class="h-16 w-12 shrink-0 rounded-lg object-cover border border-gray-200 bg-white" />
        <div class="min-w-0 flex-1 space-y-1.5">
          <input type="text" data-photo-idx="${idx}" value="${escapeHtml(url)}" class="admin-input text-xs py-1.5" placeholder="/images/..." />
          <div class="flex items-center gap-1.5 text-xs">
            <button type="button" data-move-photo="-1" data-idx="${idx}" class="rounded border border-gray-300 bg-white px-2 py-0.5 hover:bg-gray-100 cursor-pointer" title="Move up">↑</button>
            <button type="button" data-move-photo="1" data-idx="${idx}" class="rounded border border-gray-300 bg-white px-2 py-0.5 hover:bg-gray-100 cursor-pointer" title="Move down">↓</button>
            <span class="text-gray-400 ml-1">#${idx + 1}</span>
            <button type="button" data-del-photo="${idx}" class="ml-auto rounded border border-red-200 bg-white px-2 py-0.5 text-red-600 hover:bg-red-50 cursor-pointer">Remove</button>
          </div>
        </div>
      `;
      photosListEl.appendChild(card);
    });

    photosListEl.querySelectorAll('input[data-photo-idx]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const idx = Number(e.target.getAttribute('data-photo-idx'));
        state.photos[idx] = e.target.value;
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
        state.photos.splice(idx, 1);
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
      const row = document.createElement('div');
      row.className = 'grid grid-cols-1 gap-2 rounded-xl border border-gray-200 bg-gray-50/50 p-3 sm:grid-cols-[1fr_1.4fr_auto] items-center';
      row.innerHTML = `
        <input type="text" data-track-title="${idx}" value="${escapeHtml(track.title || '')}" class="admin-input text-xs py-1.5" placeholder="Song title" />
        <input type="text" data-track-url="${idx}" value="${escapeHtml(track.url || '')}" class="admin-input text-xs py-1.5" placeholder="/music/song.mp3" />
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
        state.musicTracks.splice(Number(btn.getAttribute('data-del-track')), 1);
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
    out.photos = state.photos.map((u) => u.trim()).filter(Boolean);
    out.musicTracks = state.musicTracks
      .map((t) => ({ title: (t.title || '').trim(), url: (t.url || '').trim() }))
      .filter((t) => t.url);
    return out;
  }

  async function loadConfig() {
    const res = await fetch('/api/config', { cache: 'no-store' });
    const cfg = await res.json();
    populateForm(cfg);
  }

  async function loadRsvps() {
    try {
      const res = await fetch('/api/rsvps', { cache: 'no-store' });
      const list = await res.json();
      const attendingGuests = list.reduce((sum, r) => sum + (r.attending ? Number(r.guests || 1) : 0), 0);
      rsvpTotalCount.textContent = `${list.length} responses · ${attendingGuests} attending guests`;
      if (!list.length) {
        rsvpListWrap.innerHTML = '<p class="text-xs text-gray-400">No RSVPs submitted yet.</p>';
        return;
      }
      rsvpListWrap.innerHTML = list
        .map(
          (r) => `
        <div class="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-gray-200 bg-gray-50/50 p-3">
          <div>
            <div class="flex items-center gap-2">
              <span class="font-semibold text-gray-900">${escapeHtml(r.name)}</span>
              <span class="rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                r.attending ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
              }">${r.attending ? `Attending (${r.guests})` : 'Not Attending'}</span>
            </div>
            ${r.message ? `<p class="mt-1 text-xs text-gray-600">${escapeHtml(r.message)}</p>` : ''}
            <p class="mt-1 text-[11px] text-gray-400">${new Date(r.submittedAt).toLocaleString()}</p>
          </div>
          <button type="button" data-del-rsvp="${escapeHtml(r.id)}" class="rounded border border-red-200 bg-white px-2.5 py-1 text-xs text-red-600 hover:bg-red-50 cursor-pointer">Delete</button>
        </div>`
        )
        .join('');

      rsvpListWrap.querySelectorAll('button[data-del-rsvp]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-del-rsvp');
          await fetch(`/api/rsvps?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
          loadRsvps();
        });
      });
    } catch (_) {}
  }

  async function saveChanges(openFrontAfter = false) {
    const payload = collectFormConfig();
    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Failed to save');
      }
      showToast('Saved! Front page has been updated.');
      if (openFrontAfter) {
        window.open('/?open=1', '_blank');
      }
    } catch (err) {
      showToast(`Error: ${err.message}`, true);
    }
  }

  // --- Event Listeners ---
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    saveChanges(false);
  });

  document.getElementById('save-top-btn').addEventListener('click', () => saveChanges(false));
  document.getElementById('save-and-open-btn').addEventListener('click', () => saveChanges(true));

  document.getElementById('reset-defaults-btn').addEventListener('click', async () => {
    const res = await fetch('/api/config/reset', { method: 'POST' });
    const data = await res.json();
    if (data.ok) {
      populateForm(data.config);
      showToast('Reset to original defaults.');
    }
  });

  document.getElementById('add-photo-url-btn').addEventListener('click', () => {
    state.photos.push('');
    renderPhotos();
  });

  document.getElementById('add-track-btn').addEventListener('click', () => {
    state.musicTracks.push({ title: 'New Song', url: '' });
    renderTracks();
  });

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  document.getElementById('photo-upload-input').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name, dataUrl, kind: 'image' }),
        });
        const result = await res.json();
        if (result.ok) {
          state.photos.push(result.url);
        } else {
          showToast(result.error || 'Upload failed', true);
        }
      } catch (err) {
        showToast(err.message, true);
      }
    }
    e.target.value = '';
    renderPhotos();
    if (files.length) showToast(`Uploaded ${files.length} photo(s). Click Save Changes to publish.`);
  });

  document.getElementById('audio-upload-input').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: file.name, dataUrl, kind: 'audio' }),
      });
      const result = await res.json();
      if (result.ok) {
        state.musicTracks.push({ title: file.name.replace(/\.[^.]+$/, ''), url: result.url });
        renderTracks();
        showToast('Audio uploaded! Click Save Changes to publish.');
      } else {
        showToast(result.error || 'Upload failed', true);
      }
    } catch (err) {
      showToast(err.message, true);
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

  // Also sync Envelope Date Text nicely when weddingDateISO changes if user wants
  form.elements.weddingDateISO.addEventListener('change', (e) => {
    const val = e.target.value;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val);
    if (!m) return;
    const months = [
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
    form.elements.envelopeDateText.value = `${months[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
  });

  loadConfig();
  loadRsvps();
})();
