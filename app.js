import {
  loadSiteConfigFromFirebase,
  resolveMediaUrl,
  submitRsvpToFirebase,
} from '/firebase-client.js';

const STORAGE_KEYS = {
  rsvp: 'jasmine_green_rsvp_v1',
};

const DEFAULT_DATA = {
  pageTitle: 'Javier & Paola - Wedding Invitation',
  showEnvelope: true,
  groomFirstName: 'Javier',
  brideFirstName: 'Paola',
  groomFullName: 'Javier Vázquez',
  brideFullName: 'Paola Colón',
  welcomeEyebrow: 'WELCOME TO OUR WEDDING',
  receptionWelcomeEyebrow: 'WELCOME TO OUR RECEPTION',
  envelopeDateText: 'May 23, 2027',
  receptionEnvelopeDateText: 'May 23, 2027',
  envelopeInviteText: 'Cordially Invites',
  receptionEnvelopeInviteText: 'Cordially Invites You to Our Reception',
  envelopeOpenLabel: 'Open',
  ceremonyHeading: 'CEREMONY INFO',
  receptionCardHeading: 'RECEPTION INFO',
  groomParentsLabel: 'Mr. & Mrs.',
  groomFather: 'Javier Vázquez',
  groomMother: 'Paola Vázquez',
  groomParentsAddress: '18 Calle Loíza,\nSanturce, San Juan, PR',
  brideParentsLabel: 'Mr. & Mrs.',
  brideFather: 'Javier Colón',
  brideMother: 'Paola Colón',
  brideParentsAddress: '1052 Ashford Avenue,\nCondado, San Juan, PR',
  announcementText: 'WE JOYFULLY ANNOUNCE\nTHE WEDDING OF OUR CHILDREN',
  receptionAnnouncementText: 'WE JOYFULLY ANNOUNCE\nTHE WEDDING RECEPTION OF OUR CHILDREN',
  ceremonyTitle: 'WEDDING CEREMONY\nCatedral de San Juan Bautista',
  receptionEventTitle: 'WEDDING RECEPTION\nCondado Vanderbilt',
  ceremonyAtPrefix: 'AT',
  ceremonyTime: '17:30',
  weddingDateISO: '2027-05-23',
  receptionDateISO: '',
  timezoneOffset: '-04:00',
  galleryHeading: 'Photo Gallery',
  photos: [],
  receptionHeading: 'RECEPTION INFO',
  receptionSubtitle: 'The reception will take place at:',
  receptionTime: '17:30',
  welcomeLabel: 'Welcome',
  welcomeTime: '16:30',
  receptionSlotLabel: 'Reception',
  receptionSlotTime: '19:00',
  countdownHeading: 'Countdown',
  addToCalendarLabel: 'Add to Calendar',
  rsvpButtonLabel: 'CONFIRM ATTENDANCE',
  rsvpModalTitle: 'Confirm your attendance',
  rsvpModalSubtitle:
    'Your presence would be an honor. Please RSVP so we can prepare the warmest welcome for you.',
  venueHeading: 'Wedding Reception Venue',
  venueNameAndAddress: 'Condado Vanderbilt\nSan Juan, Puerto Rico',
  directionsLabel: 'Get directions',
  directionsUrl:
    'https://www.google.com/maps/dir/?api=1&destination=Condado%20Vanderbilt%2C%20San%20Juan%2C%20Puerto%20Rico',
  mapLat: '18.4586',
  mapLng: '-66.0773',
  enableMusic: true,
  musicTracks: [
    { title: 'Beautiful In White', url: '/music/beautiful-in-white.mp3' },
    { title: 'Perfect - Ed Sheeran', url: '/music/perfect-ed-sheeran.mp3' },
  ],
  footerMessage: 'Your presence would be the greatest gift we could receive!',
  footerCreditText: '♡ chungdoi.com',
  footerCreditUrl: 'https://chungdoi.com',
};

const urlParams = new URLSearchParams(window.location.search);
const normalizedPath = window.location.pathname.replace(/\/+$/, '') || '/';
const IS_RECEPTION_ONLY =
  window.__INVITE_MODE__ === 'reception' ||
  normalizedPath === '/reception' ||
  urlParams.get('mode') === 'reception';
const PERSONALIZED_GUEST = (urlParams.get('to') || '').trim().slice(0, 80);

if (PERSONALIZED_GUEST) {
  const guestNameEl = document.getElementById('envelope-guest-name');
  if (guestNameEl) {
    guestNameEl.textContent = PERSONALIZED_GUEST;
    guestNameEl.classList.remove('hidden');
  }
}

let SITE_DATA = {
  ...DEFAULT_DATA,
  ...(window.__SITE_DATA__ && typeof window.__SITE_DATA__ === 'object' ? window.__SITE_DATA__ : {}),
};

// --- Helpers ---
function showToast(message, isError = false) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className =
    'animate-fade-in pointer-events-auto rounded-full px-5 py-2.5 text-sm font-medium text-white shadow-lg';
  toast.style.backgroundColor = isError ? '#b91c1c' : '#2e4733';
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-6px)';
    setTimeout(() => toast.remove(), 260);
  }, 2800);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = String(str ?? '');
  return div.innerHTML;
}

function parseWeddingDateParts(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  const year = match ? Number(match[1]) : 2027;
  const month = match ? Number(match[2]) : 5;
  const day = match ? Number(match[3]) : 23;
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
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
  return {
    year,
    month,
    day,
    weekdayName: weekdays[utcDate.getUTCDay()],
    monthName: months[month - 1] || 'May',
  };
}

// --- Calendar & Static Fields ---
function renderCalendar(dateParts) {
  const headerEl = document.getElementById('calendar-month-header');
  const gridEl = document.getElementById('calendar-grid-days');
  if (!headerEl || !gridEl) return;

  headerEl.textContent = `${dateParts.monthName} ${dateParts.year}`;
  const firstDayJS = new Date(Date.UTC(dateParts.year, dateParts.month - 1, 1)).getUTCDay();
  const leadingBlanks = (firstDayJS + 6) % 7;
  const daysInMonth = new Date(Date.UTC(dateParts.year, dateParts.month, 0)).getUTCDate();

  const cells = [];
  for (let i = 0; i < leadingBlanks; i++) {
    cells.push('<div class="flex items-center justify-center h-[30px] md:h-[34px]"></div>');
  }
  for (let d = 1; d <= daysInMonth; d++) {
    if (d === dateParts.day) {
      cells.push(
        `<div class="flex items-center justify-center h-[30px] md:h-[34px]"><div class="relative w-[26px] h-[24px] md:w-[30px] md:h-[28px] flex items-center justify-center"><img src="/images/themes/jasmine-green/calendar-heart.webp" alt="" aria-hidden="true" class="absolute inset-0 w-full h-full object-contain"/><span class="relative z-10 text-[11px] md:text-[12px] font-bold" style="color:#2e4733">${d}</span></div></div>`
      );
    } else {
      cells.push(
        `<div class="flex items-center justify-center h-[30px] md:h-[34px]"><span class="text-[12px] md:text-[13px]">${d}</span></div>`
      );
    }
  }
  gridEl.innerHTML = cells.join('');
}

// --- Music Player ---
let tracks = ['/music/beautiful-in-white.mp3', '/music/perfect-ed-sheeran.mp3'];
let musicEnabled = true;
let trackIdx = 0;
let audio = null;
let isPlaying = false;

const musicWrap = document.getElementById('music-player-wrap');
const musicBtn = document.getElementById('music-toggle-btn');
const musicDisc = document.getElementById('music-disc');
const musicBars = document.getElementById('music-bars');

async function updateMusicConfig(cfg) {
  const rawTracks =
    Array.isArray(cfg.musicTracks) && cfg.musicTracks.length > 0
      ? cfg.musicTracks.map((t) => (typeof t === 'string' ? t : t.url)).filter(Boolean)
      : ['/music/beautiful-in-white.mp3', '/music/perfect-ed-sheeran.mp3'];
  const resolved = await Promise.all(rawTracks.map((u) => resolveMediaUrl(u).catch(() => u)));
  tracks = resolved.filter(Boolean);
  musicEnabled = cfg.enableMusic !== false && tracks.length > 0;

  if (!musicEnabled) {
    if (audio && isPlaying) {
      audio.pause();
      syncMusicUI(false);
    }
    if (musicWrap) musicWrap.classList.add('hidden');
  } else if (audio && tracks[trackIdx] && audio.src !== tracks[trackIdx]) {
    trackIdx = 0;
    const wasPlaying = isPlaying;
    audio.src = tracks[0];
    if (wasPlaying) {
      audio.play().catch(() => {});
    }
  }
}

function ensureAudio() {
  if (audio) return audio;
  audio = new Audio(tracks[trackIdx] || '/music/beautiful-in-white.mp3');
  audio.volume = 0.65;
  audio.addEventListener('ended', () => {
    if (!tracks.length) return;
    trackIdx = (trackIdx + 1) % tracks.length;
    audio.src = tracks[trackIdx];
    audio.play().catch(() => {});
  });
  return audio;
}

function syncMusicUI(playing) {
  isPlaying = playing;
  if (!musicBtn || !musicDisc || !musicBars) return;
  musicBtn.setAttribute('aria-label', playing ? 'Pause music' : 'Play music');
  musicDisc.classList.toggle('paused', !playing);
  musicBars.classList.toggle('paused', !playing);
}

function startMusic() {
  if (!musicEnabled) return;
  if (musicWrap) musicWrap.classList.remove('hidden');
  const a = ensureAudio();
  a.play()
    .then(() => syncMusicUI(true))
    .catch(() => syncMusicUI(false));
}

if (musicBtn) {
  musicBtn.addEventListener('click', () => {
    if (!musicEnabled) return;
    const a = ensureAudio();
    if (isPlaying) {
      a.pause();
      syncMusicUI(false);
    } else {
      a.play()
        .then(() => syncMusicUI(true))
        .catch(() => syncMusicUI(false));
    }
  });
}

// --- Envelope Cover Splash ---
const envelopeEl = document.querySelector('[data-landing-screenshot-id="invite-envelope"]');
const openBtn = envelopeEl ? envelopeEl.querySelector('a[href="?open=1"]') : null;
let envelopeOpened = false;

function triggerSealBurst(sealEl) {
  if (!sealEl || !sealEl.parentElement) return;
  const parent = sealEl.parentElement;

  const ring = document.createElement('div');
  ring.style.cssText =
    'position:absolute;left:50%;top:50px;width:56px;height:56px;border-radius:9999px;border:2px solid #2e4733;pointer-events:none;z-index:35;animation:seal-ring 0.65s ease-out forwards';
  parent.appendChild(ring);

  const colors = ['#2e4733', '#a9874e', '#d4ac70', '#ffffff', '#6f8a6a'];
  for (let i = 0; i < 14; i++) {
    const angle = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.3;
    const dist = 60 + Math.random() * 80;
    const dx = Math.round(Math.cos(angle) * dist);
    const dy = Math.round(Math.sin(angle) * dist);
    const p = document.createElement('div');
    p.style.cssText = `position:absolute;left:50%;top:50px;width:8px;height:8px;border-radius:9999px;background:${colors[i % colors.length]};pointer-events:none;z-index:36;--dx:${dx}px;--dy:${dy}px;--rot-start:${Math.round(Math.random() * 60)}deg;--rot-end:${180 + Math.round(Math.random() * 180)}deg;animation:particle-burst 0.8s ease-out forwards`;
    parent.appendChild(p);
  }

  sealEl.style.animation = 'seal-break 0.55s ease-in forwards';
}

function openEnvelope(instant) {
  if (!envelopeEl || envelopeOpened) return;
  envelopeOpened = true;
  if (instant) {
    envelopeEl.style.display = 'none';
    document.body.style.overflow = '';
    if (musicWrap && musicEnabled) musicWrap.classList.remove('hidden');
    syncMusicUI(false);
    return;
  }

  const sealEl = envelopeEl.querySelector('[style*="seal-pulse"]');
  const cardEl = sealEl ? sealEl.parentElement : null;
  triggerSealBurst(sealEl);
  startMusic();

  setTimeout(() => {
    if (cardEl) {
      cardEl.style.animation = 'envelope-away 0.85s cubic-bezier(0.22, 1, 0.36, 1) forwards';
    }
    envelopeEl.style.transition = 'opacity 0.65s ease 0.25s';
    envelopeEl.style.opacity = '0';
    setTimeout(() => {
      envelopeEl.style.display = 'none';
      document.body.style.overflow = '';
    }, 900);
  }, 260);

  try {
    const url = new URL(window.location.href);
    url.searchParams.set('open', '1');
    window.history.replaceState(null, '', url.toString());
  } catch (_) {}
}

const params = new URLSearchParams(window.location.search);
if (params.get('open') === '1' || SITE_DATA.showEnvelope === false) {
  openEnvelope(true);
} else if (envelopeEl) {
  document.body.style.overflow = 'hidden';
  if (openBtn) {
    openBtn.addEventListener('click', (e) => {
      e.preventDefault();
      openEnvelope(false);
    });
  }
  const sealEl = envelopeEl.querySelector('[style*="seal-pulse"]');
  if (sealEl) {
    sealEl.style.cursor = 'pointer';
    sealEl.addEventListener('click', () => openEnvelope(false));
  }
}

// --- Live Countdown Timer (Dynamic Target) ---
let countdownTargetTime = new Date('2027-05-23T17:30:00-04:00').getTime();
let countdownBox = null;

function setCountdownTarget(cfg) {
  const effectiveIso = IS_RECEPTION_ONLY
    ? (cfg.receptionDateISO || cfg.weddingDateISO || '2027-05-23').trim()
    : (cfg.weddingDateISO || '2027-05-23').trim();
  const effectiveTime = IS_RECEPTION_ONLY
    ? (cfg.receptionTime || cfg.ceremonyTime || '17:30').trim()
    : (cfg.ceremonyTime || '17:30').trim();
  const tzStr = (cfg.timezoneOffset || '-04:00').trim();
  const parsed = new Date(`${effectiveIso}T${effectiveTime}:00${tzStr}`).getTime();
  countdownTargetTime = Number.isNaN(parsed)
    ? new Date('2027-05-23T17:30:00-04:00').getTime()
    : parsed;
  renderCountdownTick();
}

function renderCountdownTick() {
  if (!countdownBox) return;
  const diff = Math.max(0, countdownTargetTime - Date.now());
  if (diff === 0) {
    countdownBox.innerHTML = '<p>Today is the big day!</p>';
    return;
  }
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  countdownBox.innerHTML = `<p>${days} days ${hours} hours ${mins} min ${secs} sec</p>`;
}

(function initCountdown() {
  const cdHeading = document.querySelector('[data-field="countdownHeading"]');
  const h2 = cdHeading ? cdHeading.closest('h2') : null;
  if (!h2 || !h2.parentElement) return;
  countdownBox = h2.parentElement.querySelector('div');
  if (!countdownBox) return;
  setCountdownTarget(SITE_DATA);
  setInterval(renderCountdownTick, 1000);
})();

// --- 3D Coverflow Photo Gallery + Lightbox (Re-renderable for Firebase Media) ---
const galleryController = (() => {
  const prevBtn = document.querySelector('button[aria-label="Previous photo"]');
  const nextBtn = document.querySelector('button[aria-label="Next photo"]');
  const perspectiveEl = document.getElementById('gallery-perspective');
  if (!prevBtn || !nextBtn || !perspectiveEl) {
    return { setPhotos: async () => {} };
  }

  const stageWrapper = prevBtn.parentElement;
  const counterSpan = stageWrapper.parentElement.querySelector('.tabular-nums');
  const dialogs = Array.from(document.querySelectorAll('dialog.modal'));
  const lightboxDialog = dialogs.find((d) => d.querySelector('[aria-label="Close lightbox"]'));
  const lbImg = lightboxDialog ? lightboxDialog.querySelector('img[alt^="Ảnh"], img.object-contain') : null;
  const lbCounter = lightboxDialog ? lightboxDialog.querySelector('.rounded-full.shadow-md') : null;
  const lbPrev = lightboxDialog ? lightboxDialog.querySelector('[aria-label="Previous image"]') : null;
  const lbNext = lightboxDialog ? lightboxDialog.querySelector('[aria-label="Next image"]') : null;
  const lbThumbStrip = lbImg ? lightboxDialog.querySelector('.flex-shrink-0.flex.gap-2') : null;

  let slides = [];
  let lbThumbs = [];
  let current = 0;
  let lbIndex = 0;
  let lbZoomed = false;

  function renderCarousel() {
    const total = slides.length;
    if (total === 0) return;
    slides.forEach((slide, i) => {
      let diff = (i - current + total) % total;
      if (diff > total / 2) diff -= total;
      const absD = Math.abs(diff);
      const tx = diff * 60;
      const tz = -absD * 150;
      const ry = diff * 45;
      const scale = diff === 0 ? 1 : absD === 1 ? 0.85 : 0.7;
      const opacity = diff === 0 ? 1 : absD === 1 ? 0.75 : absD === 2 ? 0.5 : 0.3;
      const z = 100 - absD;

      slide.style.transform = `translateX(${tx}%) translateZ(${tz}px) rotateY(${ry}deg) scale(${scale})`;
      slide.style.opacity = String(opacity);
      slide.style.zIndex = String(z);
      slide.classList.toggle('ring-2', diff === 0);
      slide.classList.toggle('ring-white/30', diff === 0);
    });
    if (counterSpan) {
      counterSpan.textContent = `${current + 1} / ${total}`;
    }
  }

  function goGallery(delta) {
    const total = slides.length;
    if (total === 0) return;
    current = (current + delta + total) % total;
    renderCarousel();
  }

  function renderLightbox() {
    const total = slides.length;
    if (!lightboxDialog || !lbImg || total === 0) return;
    const slideImg = slides[lbIndex] ? slides[lbIndex].querySelector('img') : null;
    if (slideImg) {
      lbImg.src = slideImg.src;
      lbImg.alt = slideImg.alt || `Wedding photo ${lbIndex + 1}`;
    }
    lbZoomed = false;
    lbImg.style.transform = 'translate(0px, 0px) scale(1)';
    if (lbCounter) lbCounter.textContent = `${lbIndex + 1} / ${total}`;
    lbThumbs.forEach((btn, idx) => {
      const active = idx === lbIndex;
      btn.setAttribute('aria-current', active ? 'true' : 'false');
      btn.style.outline = active ? '2px solid #2e4733' : 'none';
      btn.style.outlineOffset = active ? '2px' : '0px';
      btn.classList.toggle('scale-105', active);
      btn.classList.toggle('shadow-lg', active);
      btn.classList.toggle('opacity-60', !active);
    });
  }

  function openLightbox(idx) {
    if (!lightboxDialog) return;
    lbIndex = idx;
    renderLightbox();
    if (typeof lightboxDialog.showModal === 'function') {
      lightboxDialog.showModal();
    } else {
      lightboxDialog.setAttribute('open', '');
    }
  }

  function bindSlideElements() {
    slides = Array.from(perspectiveEl.children);
    lbThumbs = lightboxDialog
      ? Array.from(lightboxDialog.querySelectorAll('button[aria-label^="View image"]'))
      : [];
    current = 0;
    lbIndex = 0;

    slides.forEach((slide, i) => {
      slide.addEventListener('click', () => {
        if (i === current) {
          openLightbox(i);
        } else {
          current = i;
          renderCarousel();
        }
      });
    });

    lbThumbs.forEach((btn, idx) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        lbIndex = idx;
        renderLightbox();
      });
    });

    renderCarousel();
  }

  async function setPhotos(photoList) {
    if (!Array.isArray(photoList) || photoList.length === 0) {
      bindSlideElements();
      return;
    }
    const resolvedUrls = (
      await Promise.all(
        photoList.map((src) => resolveMediaUrl(src).catch(() => ''))
      )
    ).filter(Boolean);

    if (resolvedUrls.length === 0) {
      bindSlideElements();
      return;
    }

    perspectiveEl.innerHTML = resolvedUrls
      .map(
        (src, idx) =>
          `<div class="absolute h-[92%] rounded-2xl overflow-hidden shadow-xl cursor-pointer transition-all ease-in-out" style="aspect-ratio:0.6666666666666666;transition-duration:1100ms"><img src="${escapeHtml(
            src
          )}" alt="Wedding photo ${idx + 1}" class="h-full w-full object-cover" style="object-position:50% 50%"/></div>`
      )
      .join('');

    if (lbThumbStrip) {
      lbThumbStrip.innerHTML = resolvedUrls
        .map(
          (src, idx) =>
            `<button type="button" class="flex-shrink-0 h-12 w-12 sm:h-16 sm:w-16 rounded-md sm:rounded-lg overflow-hidden transition-all duration-200 opacity-60" aria-label="View image ${
              idx + 1
            }" aria-current="false"><img src="${escapeHtml(src)}" class="h-full w-full object-cover" alt="Thumbnail ${
              idx + 1
            }" draggable="false"/></button>`
        )
        .join('');
    }

    bindSlideElements();
  }

  // Bind one-time static controls
  prevBtn.addEventListener('click', () => goGallery(-1));
  nextBtn.addEventListener('click', () => goGallery(1));

  let touchStartX = null;
  stageWrapper.addEventListener(
    'touchstart',
    (e) => {
      touchStartX = e.touches[0].clientX;
    },
    { passive: true }
  );
  stageWrapper.addEventListener(
    'touchend',
    (e) => {
      if (touchStartX === null) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      touchStartX = null;
      if (Math.abs(dx) > 40) goGallery(dx < 0 ? 1 : -1);
    },
    { passive: true }
  );

  if (lightboxDialog) {
    if (lbPrev) {
      lbPrev.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!slides.length) return;
        lbIndex = (lbIndex - 1 + slides.length) % slides.length;
        renderLightbox();
      });
    }
    if (lbNext) {
      lbNext.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!slides.length) return;
        lbIndex = (lbIndex + 1) % slides.length;
        renderLightbox();
      });
    }
    if (lbImg) {
      lbImg.addEventListener('click', (e) => {
        e.stopPropagation();
        lbZoomed = !lbZoomed;
        lbImg.style.transform = lbZoomed ? 'translate(0px, 0px) scale(1.65)' : 'translate(0px, 0px) scale(1)';
        lbImg.style.cursor = lbZoomed ? 'zoom-out' : 'zoom-in';
      });
    }
    const closeBtn = lightboxDialog.querySelector('[aria-label="Close lightbox"]');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        lightboxDialog.close();
      });
    }
    lightboxDialog.addEventListener('click', (e) => {
      if (e.target === lightboxDialog || e.target.classList.contains('modal-box')) {
        lightboxDialog.close();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (!lightboxDialog.open || !slides.length) return;
      if (e.key === 'ArrowLeft') {
        lbIndex = (lbIndex - 1 + slides.length) % slides.length;
        renderLightbox();
      } else if (e.key === 'ArrowRight') {
        lbIndex = (lbIndex + 1) % slides.length;
        renderLightbox();
      }
    });
  }

  return { setPhotos };
})();

// --- Apply Full Site Config ---
async function applySiteData(cfg) {
  SITE_DATA = { ...DEFAULT_DATA, ...cfg };

  const weddingParts = parseWeddingDateParts(SITE_DATA.weddingDateISO);
  const effectiveReceptionIso = (SITE_DATA.receptionDateISO || '').trim() || SITE_DATA.weddingDateISO;
  const receptionParts = parseWeddingDateParts(effectiveReceptionIso);
  const calendarParts = receptionParts;

  if (SITE_DATA.pageTitle) {
    document.title = IS_RECEPTION_ONLY
      ? `${SITE_DATA.groomFirstName} & ${SITE_DATA.brideFirstName} - Reception Invitation`
      : SITE_DATA.pageTitle;
  }

  const receptionFormattedDate = `${receptionParts.monthName} ${receptionParts.day}, ${receptionParts.year}`;
  const receptionCardHeadingVal = (SITE_DATA.receptionCardHeading || '').trim() || 'RECEPTION INFO';
  const receptionAnnouncementVal =
    (SITE_DATA.receptionAnnouncementText || '').trim() ||
    'WE JOYFULLY ANNOUNCE\nTHE WEDDING RECEPTION OF OUR CHILDREN';
  const venueFirstLine = (SITE_DATA.venueNameAndAddress || '').trim().split('\n')[0] || '';
  const receptionEventTitleVal =
    (SITE_DATA.receptionEventTitle || '').trim() ||
    (venueFirstLine ? `WEDDING RECEPTION\n${venueFirstLine}` : 'WEDDING RECEPTION');
  const rawReceptionHeading = (SITE_DATA.receptionHeading || '').trim() || 'RECEPTION INFO';
  const receptionScheduleHeadingVal =
    rawReceptionHeading.toUpperCase() === receptionCardHeadingVal.toUpperCase()
      ? 'RECEPTION SCHEDULE'
      : rawReceptionHeading;

  const topCardDateParts = IS_RECEPTION_ONLY ? receptionParts : weddingParts;
  const topCardTime = IS_RECEPTION_ONLY
    ? SITE_DATA.receptionTime || SITE_DATA.ceremonyTime || ''
    : SITE_DATA.ceremonyTime || '';

  const computedFields = {
    ...SITE_DATA,
    welcomeEyebrow: IS_RECEPTION_ONLY
      ? (SITE_DATA.receptionWelcomeEyebrow || '').trim() || 'WELCOME TO OUR RECEPTION'
      : SITE_DATA.welcomeEyebrow,
    envelopeDateText: IS_RECEPTION_ONLY
      ? (SITE_DATA.receptionEnvelopeDateText || '').trim() || receptionFormattedDate
      : SITE_DATA.envelopeDateText,
    envelopeInviteText: IS_RECEPTION_ONLY
      ? (SITE_DATA.receptionEnvelopeInviteText || '').trim() || 'Cordially Invites You to Our Reception'
      : SITE_DATA.envelopeInviteText,
    ceremonyHeading: IS_RECEPTION_ONLY ? receptionCardHeadingVal : SITE_DATA.ceremonyHeading,
    announcementText: IS_RECEPTION_ONLY ? receptionAnnouncementVal : SITE_DATA.announcementText,
    ceremonyTitle: IS_RECEPTION_ONLY ? receptionEventTitleVal : SITE_DATA.ceremonyTitle,
    ceremonyAtTime: `${SITE_DATA.ceremonyAtPrefix || ''} ${topCardTime}`.trim(),
    weddingDay: String(topCardDateParts.day),
    weddingWeekday: topCardDateParts.weekdayName.toUpperCase(),
    weddingMonth: topCardDateParts.monthName.toUpperCase(),
    weddingYear: String(topCardDateParts.year),
    receptionHeading: IS_RECEPTION_ONLY ? receptionScheduleHeadingVal : rawReceptionHeading,
    receptionDay: String(receptionParts.day),
    receptionWeekday: receptionParts.weekdayName.toUpperCase(),
    receptionMonth: receptionParts.monthName.toUpperCase(),
    receptionYear: String(receptionParts.year),
  };

  document.querySelectorAll('[data-field]').forEach((el) => {
    const key = el.getAttribute('data-field');
    if (key && Object.prototype.hasOwnProperty.call(computedFields, key)) {
      const val = computedFields[key];
      if (val !== undefined && val !== null) {
        el.textContent = String(val);
      }
    }
  });

  renderCalendar(calendarParts);
  setCountdownTarget(SITE_DATA);

  if (SITE_DATA.showEnvelope === false && !envelopeOpened) {
    openEnvelope(true);
  }

  // Update Google Calendar Link
  const calLink = document.getElementById('add-to-calendar-link');
  if (calLink) {
    const eventParts = IS_RECEPTION_ONLY ? receptionParts : weddingParts;
    const yyyymmdd = `${eventParts.year}${String(eventParts.month).padStart(2, '0')}${String(
      eventParts.day
    ).padStart(2, '0')}`;
    const rawTime = IS_RECEPTION_ONLY
      ? SITE_DATA.receptionTime || SITE_DATA.ceremonyTime || '17:30'
      : SITE_DATA.ceremonyTime || '17:30';
    const timeClean = rawTime.replace(':', '');
    const startH = timeClean.slice(0, 2) || '17';
    const startM = timeClean.slice(2, 4) || '30';
    const endH = String((Number(startH) + 3) % 24).padStart(2, '0');
    const coupleNames = `${SITE_DATA.groomFullName || SITE_DATA.groomFirstName} & ${
      SITE_DATA.brideFullName || SITE_DATA.brideFirstName
    }`;
    const title = IS_RECEPTION_ONLY ? `${coupleNames}'s Wedding Reception` : `${coupleNames}'s Wedding`;
    const details = IS_RECEPTION_ONLY
      ? `Join us to celebrate the wedding reception of ${coupleNames} at ${SITE_DATA.venueNameAndAddress || ''}`
      : `Join us to celebrate the wedding of ${coupleNames} at ${SITE_DATA.venueNameAndAddress || ''}`;
    const calUrl = new URL('https://calendar.google.com/calendar/render');
    calUrl.searchParams.set('action', 'TEMPLATE');
    calUrl.searchParams.set('text', title);
    calUrl.searchParams.set('dates', `${yyyymmdd}T${startH}${startM}00/${yyyymmdd}T${endH}${startM}00`);
    calUrl.searchParams.set('details', details);
    calUrl.searchParams.set('location', SITE_DATA.venueNameAndAddress || '');
    calLink.href = calUrl.toString();
  }

  // Update Venue Map & Directions
  const mapFrame = document.getElementById('venue-map-iframe');
  if (mapFrame) {
    const lat = parseFloat(SITE_DATA.mapLat);
    const lng = parseFloat(SITE_DATA.mapLng);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      const dLng = 0.005;
      const dLat = 0.004;
      const bbox = `${(lng - dLng).toFixed(4)},${(lat - dLat).toFixed(4)},${(lng + dLng).toFixed(
        4
      )},${(lat + dLat).toFixed(4)}`;
      const nextSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(
        bbox
      )}&layer=mapnik&marker=${lat.toFixed(4)}%2C${lng.toFixed(4)}`;
      if (mapFrame.getAttribute('src') !== nextSrc) {
        mapFrame.setAttribute('src', nextSrc);
      }
    }
  }

  const dirLink = document.getElementById('get-directions-link');
  if (dirLink && SITE_DATA.directionsUrl) {
    dirLink.href = SITE_DATA.directionsUrl;
  }

  // Footer Credit
  const creditEl = document.getElementById('footer-credit-link');
  if (creditEl) {
    const txt = (SITE_DATA.footerCreditText || '').trim();
    if (!txt) {
      creditEl.style.display = 'none';
    } else {
      creditEl.style.display = '';
      creditEl.textContent = txt;
      creditEl.href = SITE_DATA.footerCreditUrl || '#top';
    }
  }

  await Promise.all([
    updateMusicConfig(SITE_DATA),
    galleryController.setPhotos(SITE_DATA.photos),
  ]);
}

// Initial render with bundled defaults, then hydrate live data & images from Firebase Firestore
applySiteData(SITE_DATA);

async function hydrateFromFirebase() {
  try {
    const remoteCfg = await loadSiteConfigFromFirebase();
    if (remoteCfg && typeof remoteCfg === 'object') {
      await applySiteData(remoteCfg);
    }
  } catch (err) {
    console.warn('Could not hydrate from Firebase:', err);
  }
}
hydrateFromFirebase();

window.addEventListener('pageshow', (e) => {
  if (e.persisted) {
    hydrateFromFirebase();
  }
});

// --- RSVP Modal (Submits Directly to Firebase Firestore) ---
(function initRSVP() {
  const rsvpBtn = document.querySelector('[data-landing-screenshot-id="invite-rsvp"] button');
  const modalRoot = document.getElementById('modal-root');
  if (!rsvpBtn || !modalRoot) return;

  function openRsvpModal() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.rsvp) || 'null');
    } catch (_) {}

    let attending = saved ? saved.attending : null;
    let guests = saved && saved.guests ? saved.guests : 1;
    let nameVal = (saved && saved.name) || PERSONALIZED_GUEST || '';
    let msgVal = saved && saved.message ? saved.message : '';

    const backdrop = document.createElement('div');
    backdrop.className =
      'fixed inset-0 z-[9999] flex items-center justify-center p-4 transition-all duration-300 bg-black/60 backdrop-blur-sm';

    backdrop.innerHTML = `
      <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[85vh] relative overflow-hidden transition-all duration-300 scale-100 opacity-100 animate-fade-in">
        <div class="relative px-6 pt-6 pb-4">
          <button type="button" data-rsvp-close class="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200 hover:text-gray-700 transition-colors" aria-label="Close">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
          </button>
        </div>
        <div class="px-6 pb-6 overflow-y-auto max-h-[calc(85vh-72px)]">
          <h2 class="text-xl font-semibold text-gray-900 mb-1"><span dir="auto">${escapeHtml(
            SITE_DATA.rsvpModalTitle || 'Confirm your attendance'
          )}</span></h2>
          <div class="text-sm text-gray-500 mb-6"><span dir="auto">${escapeHtml(
            SITE_DATA.rsvpModalSubtitle ||
              'Your presence would be an honor. Please RSVP so we can prepare the warmest welcome for you.'
          )}</span></div>
          <form id="rsvp-form" class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1.5"><span dir="auto">Your name</span></label>
              <input id="rsvp-name" required maxlength="200" placeholder="Enter your name" class="w-full px-4 py-3 border border-gray-200 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-shadow placeholder:text-gray-400 bg-white text-gray-900" type="text" value="${escapeHtml(
                nameVal
              )}" />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-2"><span dir="auto">Will you attend?</span></label>
              <div class="space-y-2">
                <label data-rsvp-choice="yes" class="flex items-center gap-3 py-2.5 px-3 rounded-xl border-2 cursor-pointer transition-all duration-200 border-gray-100 bg-gray-50/50 hover:border-gray-200 hover:bg-gray-50">
                  <input class="sr-only" type="radio" name="attending" value="yes" />
                  <div data-icon-wrap class="w-8 h-8 rounded-full flex items-center justify-center transition-colors bg-gray-200">
                    <svg class="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
                  </div>
                  <span class="text-sm font-medium text-gray-700"><span dir="auto">I will attend</span></span>
                </label>
                <label data-rsvp-choice="no" class="flex items-center gap-3 py-2.5 px-3 rounded-xl border-2 cursor-pointer transition-all duration-200 border-gray-100 bg-gray-50/50 hover:border-gray-200 hover:bg-gray-50">
                  <input class="sr-only" type="radio" name="attending" value="no" />
                  <div data-icon-wrap class="w-8 h-8 rounded-full flex items-center justify-center transition-colors bg-gray-200">
                    <svg class="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                  </div>
                  <span class="text-sm font-medium text-gray-700"><span dir="auto">Sorry, I can't make it</span></span>
                </label>
              </div>
            </div>
            <div id="rsvp-extra" class="hidden space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <label class="min-w-0 flex-1 basis-28 text-sm font-medium text-gray-700"><span dir="auto">Number of guests (including you)</span></label>
                <div class="ms-auto flex shrink-0 items-center gap-2.5">
                  <button type="button" id="rsvp-dec" class="w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4"></path></svg>
                  </button>
                  <span id="rsvp-guests-count" class="w-8 text-center text-lg font-semibold text-gray-900">${guests}</span>
                  <button type="button" id="rsvp-inc" class="w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>
                  </button>
                </div>
              </div>
              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-gray-700"><span dir="auto">Message to the couple</span></label>
                <textarea id="rsvp-message" rows="3" maxlength="1000" placeholder="Leave a note (optional)" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-base sm:text-sm bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-shadow placeholder:text-gray-400 resize-none">${escapeHtml(
                  msgVal
                )}</textarea>
              </div>
            </div>
            <button type="submit" id="rsvp-submit" disabled class="w-full py-3.5 text-sm font-semibold rounded-xl transition-all duration-200 hover:scale-[1.02] hover:shadow-lg active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-none" style="background-color: rgb(46, 71, 51); color: rgb(255, 255, 255); box-shadow: rgba(0, 0, 0, 0.2) 0px 4px 12px -2px;">
              <span dir="auto">Confirm</span>
            </button>
          </form>
        </div>
      </div>
    `;

    modalRoot.innerHTML = '';
    modalRoot.appendChild(backdrop);

    const nameInput = backdrop.querySelector('#rsvp-name');
    const yesCard = backdrop.querySelector('[data-rsvp-choice="yes"]');
    const noCard = backdrop.querySelector('[data-rsvp-choice="no"]');
    const extraBox = backdrop.querySelector('#rsvp-extra');
    const decBtn = backdrop.querySelector('#rsvp-dec');
    const incBtn = backdrop.querySelector('#rsvp-inc');
    const guestsSpan = backdrop.querySelector('#rsvp-guests-count');
    const submitBtn = backdrop.querySelector('#rsvp-submit');
    const form = backdrop.querySelector('#rsvp-form');

    function styleChoiceCard(card, active, colorClass) {
      const iconWrap = card.querySelector('[data-icon-wrap]');
      const svg = iconWrap.querySelector('svg');
      const textSpan = card.querySelector(':scope > span');
      card.classList.remove(
        'border-gray-100',
        'bg-gray-50/50',
        'hover:border-gray-200',
        'hover:bg-gray-50',
        'border-emerald-500',
        'bg-emerald-50/50',
        'border-rose-500',
        'bg-rose-50/50'
      );
      iconWrap.classList.remove('bg-gray-200', 'bg-emerald-500', 'bg-rose-500');
      svg.classList.remove('text-gray-500', 'text-white');
      textSpan.classList.remove('text-gray-700', 'text-emerald-700', 'text-rose-700');

      if (!active) {
        card.classList.add('border-gray-100', 'bg-gray-50/50', 'hover:border-gray-200', 'hover:bg-gray-50');
        iconWrap.classList.add('bg-gray-200');
        svg.classList.add('text-gray-500');
        textSpan.classList.add('text-gray-700');
      } else if (colorClass === 'emerald') {
        card.classList.add('border-emerald-500', 'bg-emerald-50/50');
        iconWrap.classList.add('bg-emerald-500');
        svg.classList.add('text-white');
        textSpan.classList.add('text-emerald-700');
      } else {
        card.classList.add('border-rose-500', 'bg-rose-50/50');
        iconWrap.classList.add('bg-rose-500');
        svg.classList.add('text-white');
        textSpan.classList.add('text-rose-700');
      }
    }

    function syncRsvpUI() {
      styleChoiceCard(yesCard, attending === true, 'emerald');
      styleChoiceCard(noCard, attending === false, 'rose');
      extraBox.classList.toggle('hidden', attending !== true);
      guestsSpan.textContent = String(guests);
      decBtn.disabled = guests <= 1;
      incBtn.disabled = guests >= 10;
      submitBtn.disabled = !(nameInput.value.trim().length > 0 && attending !== null);
    }

    yesCard.addEventListener('click', () => {
      attending = true;
      syncRsvpUI();
    });
    noCard.addEventListener('click', () => {
      attending = false;
      syncRsvpUI();
    });
    nameInput.addEventListener('input', syncRsvpUI);
    decBtn.addEventListener('click', () => {
      if (guests > 1) {
        guests -= 1;
        syncRsvpUI();
      }
    });
    incBtn.addEventListener('click', () => {
      if (guests < 10) {
        guests += 1;
        syncRsvpUI();
      }
    });

    function closeModal() {
      backdrop.remove();
    }

    backdrop.querySelector('[data-rsvp-close]').addEventListener('click', closeModal);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      submitBtn.disabled = true;
      const originalLabel = submitBtn.innerHTML;
      submitBtn.innerHTML = '<span>Saving...</span>';

      const payload = {
        name: nameInput.value.trim(),
        inviteType: IS_RECEPTION_ONLY ? 'reception' : 'full',
        attending,
        guests: attending ? guests : 0,
        message: backdrop.querySelector('#rsvp-message').value.trim(),
        submittedAt: new Date().toISOString(),
      };
      try {
        localStorage.setItem(STORAGE_KEYS.rsvp, JSON.stringify(payload));
      } catch (_) {}

      try {
        await submitRsvpToFirebase(payload);
        closeModal();
        showToast(
          attending
            ? `Thank you, ${payload.name}! We look forward to celebrating with you.`
            : `Thank you for letting us know, ${payload.name}.`
        );
      } catch (err) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalLabel;
        showToast('Could not save RSVP right now. Please try again.', true);
      }
    });

    syncRsvpUI();
    nameInput.focus();
  }

  rsvpBtn.addEventListener('click', openRsvpModal);
})();
