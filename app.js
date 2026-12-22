(() => {
  'use strict';

  const TOTAL_PAGES = 12;
  const STORAGE_PAGE_KEY = 'dse_manga_page';
  const STORAGE_MODE_KEY = 'dse_manga_mode';

  const PAGES = Array.from({ length: TOTAL_PAGES }, (_, idx) => ({
    num: idx + 1,
    src: `./assets/Page%20${idx + 1}.jpg`,
    label: `Pagina ${idx + 1}`
  }));

  const MODES = [
    { id: 'single', label: 'Pagină' },
    { id: 'spread', label: '2 Pagini' },
    { id: 'scroll', label: 'Derulare' }
  ];

  // State
  let currentPage = loadSavedPage();
  let mode = loadSavedMode();
  let hudHidden = false;
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let deferredInstallPrompt = null;
  let scrollBuilt = false;
  let scrollObserver = null;
  let toastTimer = null;

  // DOM Elements
  const appEl = document.getElementById('app');
  const pageBadge = document.getElementById('pageBadge');
  const pageSlider = document.getElementById('pageSlider');
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');
  const modeBtn = document.getElementById('modeBtn');
  const modeLabel = document.getElementById('modeLabel');
  const gridBtn = document.getElementById('gridBtn');
  const installBtn = document.getElementById('installBtn');
  const giftBtn = document.getElementById('giftBtn');
  const fullscreenBtn = document.getElementById('fullscreenBtn');

  const christmasOverlay = document.getElementById('christmasOverlay');
  const christmasCard = document.getElementById('christmasCard');
  const christmasSnow = document.getElementById('christmasSnow');
  const christmasSparkles = document.getElementById('christmasSparkles');
  const giftBoxBtn = document.getElementById('giftBoxBtn');
  const openGiftBtn = document.getElementById('openGiftBtn');

  const daneScene = document.getElementById('daneScene');
  const danePuppy = document.getElementById('danePuppy');
  const vetCharacter = document.getElementById('vetCharacter');
  const vetBubble = document.getElementById('vetBubble');
  const daneCaption = document.getElementById('daneCaption');
  const startReadingBtn = document.getElementById('startReadingBtn');
  const skipSceneBtn = document.getElementById('skipSceneBtn');

  const pagedStage = document.getElementById('pagedStage');
  const zoomContainer = document.getElementById('zoomContainer');
  const spreadWrapper = document.getElementById('spreadWrapper');
  const pageImgPrimary = document.getElementById('pageImgPrimary');
  const pageImgSecondary = document.getElementById('pageImgSecondary');
  const tapZones = document.getElementById('tapZones');
  const scrollStage = document.getElementById('scrollStage');

  const zoomOutBtn = document.getElementById('zoomOutBtn');
  const zoomResetBtn = document.getElementById('zoomResetBtn');
  const zoomInBtn = document.getElementById('zoomInBtn');

  const drawerBackdrop = document.getElementById('drawerBackdrop');
  const closeDrawerBtn = document.getElementById('closeDrawerBtn');
  const thumbGrid = document.getElementById('thumbGrid');

  const installModalBackdrop = document.getElementById('installModalBackdrop');
  const closeInstallModalBtn = document.getElementById('closeInstallModalBtn');
  const nativeInstallSection = document.getElementById('nativeInstallSection');
  const triggerInstallBtn = document.getElementById('triggerInstallBtn');
  const offlineStatus = document.getElementById('offlineStatus');
  const toastEl = document.getElementById('toast');

  function loadSavedPage() {
    try {
      const saved = parseInt(localStorage.getItem(STORAGE_PAGE_KEY), 10);
      if (saved >= 1 && saved <= TOTAL_PAGES) return saved;
    } catch (_) {}
    return 1;
  }

  function loadSavedMode() {
    try {
      const saved = localStorage.getItem(STORAGE_MODE_KEY);
      if (MODES.some((m) => m.id === saved)) return saved;
    } catch (_) {}
    return 'single';
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_PAGE_KEY, String(currentPage));
      localStorage.setItem(STORAGE_MODE_KEY, mode);
    } catch (_) {}
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1800);
  }

  function preloadAround(pageNum) {
    [pageNum - 1, pageNum + 1, pageNum + 2].forEach((n) => {
      if (n >= 1 && n <= TOTAL_PAGES) {
        const img = new Image();
        img.src = PAGES[n - 1].src;
      }
    });
  }

  function getStep() {
    return mode === 'spread' ? 2 : 1;
  }

  function normalizePageForMode(pageNum) {
    let p = Math.max(1, Math.min(TOTAL_PAGES, pageNum));
    if (mode === 'spread' && p % 2 === 0 && p > 1) {
      p -= 1;
    }
    return p;
  }

  function applyZoomTransform() {
    zoomContainer.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${zoom})`;
    zoomResetBtn.textContent = `${Math.round(zoom * 100)}%`;
    pagedStage.classList.toggle('is-zoomed', zoom > 1.01);
  }

  function resetZoom() {
    zoom = 1;
    panX = 0;
    panY = 0;
    applyZoomTransform();
  }

  function setZoom(nextZoom) {
    zoom = Math.max(1, Math.min(3.5, nextZoom));
    if (zoom <= 1.01) {
      zoom = 1;
      panX = 0;
      panY = 0;
    }
    applyZoomTransform();
  }

  function updateHUD() {
    const isSpread = mode === 'spread' && currentPage < TOTAL_PAGES;
    pageBadge.textContent = isSpread
      ? `${currentPage}–${currentPage + 1} / ${TOTAL_PAGES}`
      : `${currentPage} / ${TOTAL_PAGES}`;
    pageSlider.value = String(currentPage);

    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = isSpread ? currentPage + 1 >= TOTAL_PAGES : currentPage >= TOTAL_PAGES;

    const currentModeObj = MODES.find((m) => m.id === mode) || MODES[0];
    modeLabel.textContent = currentModeObj.label;

    document.querySelectorAll('.thumb-item').forEach((el) => {
      const p = Number(el.dataset.page);
      const isActive = p === currentPage || (isSpread && p === currentPage + 1);
      el.classList.toggle('active', isActive);
    });
  }

  function renderPaged() {
    const first = PAGES[currentPage - 1];
    pageImgPrimary.src = first.src;
    pageImgPrimary.alt = `Diavolul și Economistul — ${first.label}`;

    if (mode === 'spread' && currentPage < TOTAL_PAGES) {
      const second = PAGES[currentPage];
      pageImgSecondary.src = second.src;
      pageImgSecondary.alt = `Diavolul și Economistul — ${second.label}`;
      pageImgSecondary.classList.remove('hidden');
      spreadWrapper.classList.add('is-spread');
    } else {
      pageImgSecondary.classList.add('hidden');
      pageImgSecondary.removeAttribute('src');
      spreadWrapper.classList.remove('is-spread');
    }

    preloadAround(currentPage);
  }

  function buildScrollStage() {
    if (scrollBuilt) return;
    const frag = document.createDocumentFragment();
    PAGES.forEach((p) => {
      const card = document.createElement('div');
      card.className = 'scroll-page-card';
      card.dataset.page = String(p.num);

      const img = document.createElement('img');
      img.src = p.src;
      img.alt = `Diavolul și Economistul — ${p.label}`;
      img.loading = p.num <= 3 ? 'eager' : 'lazy';

      const caption = document.createElement('span');
      caption.className = 'scroll-page-num';
      caption.textContent = `${p.num} / ${TOTAL_PAGES}`;

      card.appendChild(img);
      card.appendChild(caption);
      frag.appendChild(card);
    });
    scrollStage.appendChild(frag);
    scrollBuilt = true;

    if ('IntersectionObserver' in window) {
      scrollObserver = new IntersectionObserver(
        (entries) => {
          if (mode !== 'scroll') return;
          let best = null;
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              if (!best || entry.intersectionRatio > best.intersectionRatio) {
                best = entry;
              }
            }
          });
          if (best) {
            const p = Number(best.target.dataset.page);
            if (p && p !== currentPage) {
              currentPage = p;
              saveState();
              updateHUD();
            }
          }
        },
        { root: scrollStage, threshold: [0.35, 0.6] }
      );
      scrollStage.querySelectorAll('.scroll-page-card').forEach((card) => scrollObserver.observe(card));
    }

    scrollStage.addEventListener('click', () => toggleHUD());
  }

  function scrollToPage(pageNum, behavior = 'smooth') {
    const card = scrollStage.querySelector(`.scroll-page-card[data-page="${pageNum}"]`);
    if (card) {
      card.scrollIntoView({ behavior, block: 'start' });
    }
  }

  function render() {
    const isScroll = mode === 'scroll';
    pagedStage.classList.toggle('hidden', isScroll);
    scrollStage.classList.toggle('hidden', !isScroll);
    document.querySelector('.center-controls').classList.toggle('hidden', isScroll);

    if (isScroll) {
      buildScrollStage();
    } else {
      currentPage = normalizePageForMode(currentPage);
      renderPaged();
    }

    updateHUD();
    saveState();
  }

  function goToPage(pageNum, opts = {}) {
    const target = Math.max(1, Math.min(TOTAL_PAGES, pageNum));
    currentPage = mode === 'spread' ? normalizePageForMode(target) : target;
    resetZoom();

    if (mode === 'scroll') {
      updateHUD();
      saveState();
      scrollToPage(currentPage, opts.instant ? 'auto' : 'smooth');
    } else {
      renderPaged();
      updateHUD();
      saveState();
    }
  }

  function nextPage() {
    const step = getStep();
    if (currentPage + step <= TOTAL_PAGES) {
      goToPage(currentPage + step);
    } else if (currentPage < TOTAL_PAGES) {
      goToPage(TOTAL_PAGES);
    }
  }

  function prevPage() {
    const step = getStep();
    if (currentPage - step >= 1) {
      goToPage(currentPage - step);
    } else if (currentPage > 1) {
      goToPage(1);
    }
  }

  function toggleHUD(forceState) {
    hudHidden = typeof forceState === 'boolean' ? forceState : !hudHidden;
    appEl.classList.toggle('hud-hidden', hudHidden);
  }

  function cycleMode() {
    const idx = MODES.findIndex((m) => m.id === mode);
    const next = MODES[(idx + 1) % MODES.length];
    mode = next.id;
    resetZoom();
    render();
    if (mode === 'scroll') {
      requestAnimationFrame(() => scrollToPage(currentPage, 'auto'));
    }
    showToast(`Mod: ${next.label}`);
  }

  // Build Thumbnail Drawer
  function buildThumbnails() {
    const frag = document.createDocumentFragment();
    PAGES.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'thumb-item';
      btn.dataset.page = String(p.num);

      const img = document.createElement('img');
      img.src = p.src;
      img.alt = p.label;
      img.loading = 'lazy';

      const label = document.createElement('span');
      label.textContent = `Pag. ${p.num}`;

      btn.appendChild(img);
      btn.appendChild(label);
      btn.addEventListener('click', () => {
        closeDrawer();
        goToPage(p.num, { instant: true });
      });
      frag.appendChild(btn);
    });
    thumbGrid.appendChild(frag);
  }

  function openDrawer() {
    drawerBackdrop.classList.remove('hidden');
    drawerBackdrop.setAttribute('aria-hidden', 'false');
    const active = thumbGrid.querySelector('.thumb-item.active');
    if (active) active.scrollIntoView({ block: 'center' });
  }

  function closeDrawer() {
    drawerBackdrop.classList.add('hidden');
    drawerBackdrop.setAttribute('aria-hidden', 'true');
  }

  function openInstallModal() {
    installModalBackdrop.classList.remove('hidden');
    installModalBackdrop.setAttribute('aria-hidden', 'false');
  }

  function closeInstallModal() {
    installModalBackdrop.classList.add('hidden');
    installModalBackdrop.setAttribute('aria-hidden', 'true');
  }

  // Button Events
  prevBtn.addEventListener('click', prevPage);
  nextBtn.addEventListener('click', nextPage);
  modeBtn.addEventListener('click', cycleMode);
  gridBtn.addEventListener('click', openDrawer);
  closeDrawerBtn.addEventListener('click', closeDrawer);
  drawerBackdrop.addEventListener('click', (e) => {
    if (e.target === drawerBackdrop) closeDrawer();
  });

  installBtn.addEventListener('click', openInstallModal);
  closeInstallModalBtn.addEventListener('click', closeInstallModal);
  installModalBackdrop.addEventListener('click', (e) => {
    if (e.target === installModalBackdrop) closeInstallModal();
  });

  pageSlider.addEventListener('input', (e) => {
    goToPage(Number(e.target.value), { instant: true });
  });

  zoomInBtn.addEventListener('click', () => setZoom(zoom + 0.35));
  zoomOutBtn.addEventListener('click', () => setZoom(zoom - 0.35));
  zoomResetBtn.addEventListener('click', resetZoom);

  fullscreenBtn.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  // Tap Zones (Click)
  let lastTapTime = 0;
  tapZones.addEventListener('click', (e) => {
    const now = Date.now();
    if (now - lastTapTime < 280) {
      // Double-tap / double-click zoom toggle
      lastTapTime = 0;
      if (zoom > 1.05) {
        resetZoom();
      } else {
        setZoom(2);
      }
      return;
    }
    lastTapTime = now;

    const action = e.target.dataset.action;
    if (action === 'prev') prevPage();
    else if (action === 'next') nextPage();
    else if (action === 'toggle-hud') toggleHUD();
  });

  // Double-click to zoom out when zoomed in
  pagedStage.addEventListener('dblclick', () => {
    if (zoom > 1.05) resetZoom();
  });

  // Mouse wheel zoom (Ctrl+Wheel or when zoomed)
  pagedStage.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || zoom > 1.01) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.2 : -0.2;
        setZoom(zoom + delta);
      }
    },
    { passive: false }
  );

  // Touch Gestures: Swipe to turn pages, Pinch to zoom, Drag to pan
  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartPanX = 0;
  let touchStartPanY = 0;
  let pinchStartDist = 0;
  let pinchStartZoom = 1;
  let isPanning = false;

  function getTouchDistance(touches) {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  }

  pagedStage.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 2) {
        pinchStartDist = getTouchDistance(e.touches);
        pinchStartZoom = zoom;
        isPanning = false;
      } else if (e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        touchStartPanX = panX;
        touchStartPanY = panY;
        isPanning = zoom > 1.01;
      }
    },
    { passive: true }
  );

  pagedStage.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length === 2 && pinchStartDist > 0) {
        e.preventDefault();
        const dist = getTouchDistance(e.touches);
        setZoom(pinchStartZoom * (dist / pinchStartDist));
      } else if (e.touches.length === 1 && isPanning) {
        e.preventDefault();
        const dx = e.touches[0].clientX - touchStartX;
        const dy = e.touches[0].clientY - touchStartY;
        panX = touchStartPanX + dx;
        panY = touchStartPanY + dy;
        applyZoomTransform();
      }
    },
    { passive: false }
  );

  pagedStage.addEventListener(
    'touchend',
    (e) => {
      if (e.touches.length < 2) {
        pinchStartDist = 0;
      }
      if (!isPanning && e.changedTouches.length === 1 && zoom <= 1.01) {
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          if (dx < 0) nextPage();
          else prevPage();
        }
      }
      if (e.touches.length === 0) {
        isPanning = false;
      }
    },
    { passive: true }
  );

  // Desktop Mouse Drag when Zoomed
  let mouseDown = false;
  pagedStage.addEventListener('mousedown', (e) => {
    if (zoom <= 1.01) return;
    mouseDown = true;
    touchStartX = e.clientX;
    touchStartY = e.clientY;
    touchStartPanX = panX;
    touchStartPanY = panY;
  });

  window.addEventListener('mousemove', (e) => {
    if (!mouseDown) return;
    panX = touchStartPanX + (e.clientX - touchStartX);
    panY = touchStartPanY + (e.clientY - touchStartY);
    applyZoomTransform();
  });

  window.addEventListener('mouseup', () => {
    mouseDown = false;
  });

  // Keyboard Navigation
  window.addEventListener('keydown', (e) => {
    if (christmasOverlay && !christmasOverlay.classList.contains('hidden')) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeChristmasOverlay();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (daneScene && !daneScene.classList.contains('hidden')) {
          closeChristmasOverlay();
        } else {
          unwrapChristmasGift();
        }
      }
      return;
    }
    if (!drawerBackdrop.classList.contains('hidden')) {
      if (e.key === 'Escape') closeDrawer();
      return;
    }
    if (!installModalBackdrop.classList.contains('hidden')) {
      if (e.key === 'Escape') closeInstallModal();
      return;
    }

    switch (e.key) {
      case 'ArrowRight':
      case 'd':
      case 'D':
      case ' ':
        if (mode !== 'scroll') {
          e.preventDefault();
          nextPage();
        }
        break;
      case 'ArrowLeft':
      case 'a':
      case 'A':
        if (mode !== 'scroll') {
          e.preventDefault();
          prevPage();
        }
        break;
      case 'Home':
        e.preventDefault();
        goToPage(1);
        break;
      case 'End':
        e.preventDefault();
        goToPage(TOTAL_PAGES);
        break;
      case 'm':
      case 'M':
        cycleMode();
        break;
      case 'f':
      case 'F':
        fullscreenBtn.click();
        break;
      case '+':
      case '=':
        setZoom(zoom + 0.35);
        break;
      case '-':
        setZoom(zoom - 0.35);
        break;
      case '0':
        resetZoom();
        break;
    }
  });

  // PWA Install Prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    nativeInstallSection.classList.remove('hidden');
  });

  triggerInstallBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const result = await deferredInstallPrompt.userChoice;
    if (result.outcome === 'accepted') {
      showToast('Aplicația a fost instalată!');
      closeInstallModal();
    }
    deferredInstallPrompt = null;
    nativeInstallSection.classList.add('hidden');
  });

  // Service Worker Registration + Fresh Cache Check on Every New Open
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    const clearStaleCacheOnOpen =
      navigator.onLine && 'caches' in window
        ? caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).catch(() => {})
        : Promise.resolve();

    clearStaleCacheOnOpen
      .then(() => navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }))
      .then((reg) => {
        reg.update().catch(() => {});
        return navigator.serviceWorker.ready;
      })
      .then(() => {
        offlineStatus.textContent = '✓ Mod offline activ — toate cele 12 pagini sunt salvate local.';
        offlineStatus.classList.add('ready');
      })
      .catch(() => {
        offlineStatus.textContent = 'Mod online activ (deschide prin HTTPS pentru instalare offline).';
      });
  } else {
    offlineStatus.textContent = 'Deschis local. Publică folderul pe HTTPS (ex: GitHub Pages / Netlify) pentru instalare pe telefon.';
  }

  // Christmas Gift Intro + Great Dane & Veterinarian Animation
  let snowBuilt = false;
  let isUnwrapping = false;
  let daneAnimFrame = null;
  const daneIdleFrame = danePuppy ? danePuppy.querySelector('.dane-frame-idle') : null;
  const daneRunFrames = danePuppy ? Array.from(danePuppy.querySelectorAll('.dane-frame-run')) : [];

  function setDaneFrame(runIdx) {
    if (daneIdleFrame) {
      daneIdleFrame.classList.toggle('is-active', runIdx < 0);
    }
    daneRunFrames.forEach((img, idx) => {
      img.classList.toggle('is-active', idx === runIdx);
    });
  }

  function buildSnowflakes() {
    if (snowBuilt || !christmasSnow) return;
    const frag = document.createDocumentFragment();
    const count = 34;
    for (let i = 0; i < count; i++) {
      const flake = document.createElement('span');
      flake.className = 'snowflake';
      const size = 3 + Math.random() * 5;
      flake.style.width = `${size}px`;
      flake.style.height = `${size}px`;
      flake.style.left = `${Math.random() * 100}%`;
      flake.style.opacity = String(0.35 + Math.random() * 0.55);
      flake.style.setProperty('--drift', `${(Math.random() * 44 - 22).toFixed(1)}px`);
      flake.style.animationDuration = `${6 + Math.random() * 7}s`;
      flake.style.animationDelay = `${-Math.random() * 10}s`;
      frag.appendChild(flake);
    }
    christmasSnow.appendChild(frag);
    snowBuilt = true;
  }

  function spawnSparkles() {
    if (!christmasSparkles) return;
    christmasSparkles.innerHTML = '';
    const colors = ['#f6d365', '#fff4cc', '#e5a93c', '#ff6b6b', '#ffffff'];
    for (let i = 0; i < 24; i++) {
      const sp = document.createElement('span');
      sp.className = 'sparkle';
      const angle = (Math.PI * 2 * i) / 24 + (Math.random() * 0.25 - 0.12);
      const dist = 65 + Math.random() * 75;
      sp.style.setProperty('--tx', `${Math.cos(angle) * dist}px`);
      sp.style.setProperty('--ty', `${Math.sin(angle) * dist - 24}px`);
      sp.style.setProperty('--sparkle-color', colors[i % colors.length]);
      christmasSparkles.appendChild(sp);
    }
  }

  function stopDaneAnimation() {
    if (daneAnimFrame) {
      cancelAnimationFrame(daneAnimFrame);
      daneAnimFrame = null;
    }
  }

  function startDaneScene() {
    if (!daneScene || !danePuppy || !vetCharacter) return;
    stopDaneAnimation();

    if (christmasCard) christmasCard.classList.add('hidden');
    daneScene.classList.remove('hidden');
    vetCharacter.classList.remove('is-petting');
    if (vetBubble) vetBubble.classList.remove('show');
    if (startReadingBtn) startReadingBtn.classList.add('hidden');
    if (skipSceneBtn) skipSceneBtn.classList.remove('hidden');
    if (daneCaption) daneCaption.textContent = 'Cățelușul Great Dane aleargă fericit în cerc…';

    const stage = daneScene.querySelector('.dane-stage');
    const stageW = stage ? stage.clientWidth : 400;
    const stageH = stage ? stage.clientHeight : 250;
    const puppyW = danePuppy.offsetWidth || 120;
    const puppyH = danePuppy.offsetHeight || 104;

    // Position right under the female veterinarian's outstretched petting hand
    const restX = Math.max(24, stageW - puppyW - (stageW < 380 ? 80 : 108));
    const restY = stageH - puppyH - 18;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      danePuppy.classList.remove('is-running');
      setDaneFrame(-1);
      danePuppy.style.transform = `translate3d(${restX}px, ${restY}px, 0) scale(1)`;
      finishDaneRun();
      return;
    }

    // Elliptical track so the Great Dane runs 2 full circles and finishes right beside the vet
    const rx = Math.min(108, Math.max(60, (restX - 14) / 2));
    const ry = Math.min(34, stageH * 0.14);
    const centerX = restX - rx;
    const centerY = restY - 4;

    const totalLaps = 2;
    const totalDuration = 3600; // 1.8s per circle x 2 circles
    const frameIntervalMs = 95; // ~10.5 fps 4-frame leg run cycle
    const startTime = performance.now();

    danePuppy.classList.remove('is-petted');
    danePuppy.classList.add('is-running');
    setDaneFrame(0);

    function tick(now) {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / totalDuration);

      // Cycle through the 4 running leg frames smoothly
      if (daneRunFrames.length > 0) {
        const frameIdx = Math.floor(elapsed / frameIntervalMs) % daneRunFrames.length;
        setDaneFrame(frameIdx);
      }

      // Gentle ease at very start and end while keeping steady lively speed
      const eased = t < 0.08
        ? (t / 0.08) * 0.06
        : t > 0.92
          ? 0.94 + ((t - 0.92) / 0.08) * 0.06
          : 0.06 + ((t - 0.08) / 0.84) * 0.88;

      const angle = eased * Math.PI * 2 * totalLaps;
      const x = centerX + rx * Math.cos(angle);
      const y = centerY + ry * Math.sin(angle);
      const bounce = -Math.abs(Math.sin(angle * 4)) * 5;

      // Depth perspective: slightly larger in foreground (sin > 0), smaller in background (sin < 0)
      const depthScale = 0.88 + 0.16 * ((Math.sin(angle) + 1) / 2);
      // Moving left when sin(angle) > 0, moving right when sin(angle) < 0
      const facing = Math.sin(angle) > 0.02 ? -1 : 1;

      danePuppy.style.zIndex = Math.sin(angle) < -0.15 ? '3' : '6';
      danePuppy.style.transform = `translate3d(${x.toFixed(1)}px, ${(y + bounce).toFixed(1)}px, 0) scaleX(${facing}) scale(${depthScale.toFixed(3)})`;

      if (t < 1) {
        daneAnimFrame = requestAnimationFrame(tick);
      } else {
        daneAnimFrame = null;
        setDaneFrame(-1);
        danePuppy.style.zIndex = '6';
        danePuppy.style.transform = `translate3d(${restX}px, ${restY}px, 0) scaleX(1) scale(1)`;
        finishDaneRun();
      }
    }

    daneAnimFrame = requestAnimationFrame(tick);
  }

  // Cute Web Audio Puppy Bark (unlocked on gift tap so it works on mobile & desktop)
  let barkAudioCtx = null;

  function unlockBarkAudio() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!barkAudioCtx) barkAudioCtx = new AudioCtx();
      if (barkAudioCtx.state === 'suspended') {
        barkAudioCtx.resume().catch(() => {});
      }
    } catch (_) {}
  }

  function triggerSingleBark(ctx, startTime, baseFreq, peakFreq, endFreq, duration) {
    // Vocal formant layer
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const formant = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(peakFreq, startTime + duration * 0.32);
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(baseFreq * 1.5, startTime);
    osc2.frequency.exponentialRampToValueAtTime(peakFreq * 1.45, startTime + duration * 0.32);
    osc2.frequency.exponentialRampToValueAtTime(endFreq * 1.4, startTime + duration);

    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(950, startTime);
    formant.frequency.exponentialRampToValueAtTime(620, startTime + duration);
    formant.Q.value = 2.4;

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(0.24, startTime + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(formant);
    osc2.connect(formant);
    formant.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc2.start(startTime);
    osc.stop(startTime + duration + 0.02);
    osc2.stop(startTime + duration + 0.02);

    // Soft breathy onset burst
    const bufLen = Math.floor(ctx.sampleRate * 0.055);
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 1250;
    noiseFilter.Q.value = 1.6;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.11, startTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.055);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(startTime);
  }

  function playPuppyBark() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!barkAudioCtx) barkAudioCtx = new AudioCtx();
      if (barkAudioCtx.state === 'suspended') {
        barkAudioCtx.resume().catch(() => {});
      }
      const now = barkAudioCtx.currentTime + 0.02;
      // Two cheerful little puppy barks ("arf! woof!")
      triggerSingleBark(barkAudioCtx, now, 340, 560, 230, 0.125);
      triggerSingleBark(barkAudioCtx, now + 0.17, 300, 510, 210, 0.145);
    } catch (_) {}
  }

  function finishDaneRun() {
    if (!danePuppy || !vetCharacter) return;
    setDaneFrame(-1);
    danePuppy.classList.remove('is-running');
    danePuppy.classList.add('is-petted');
    vetCharacter.classList.add('is-petting');
    playPuppyBark();
    if (daneCaption) daneCaption.textContent = 'Ham! Ham! Îl mângâie cu drag și îți urează…';

    setTimeout(() => {
      if (vetBubble) vetBubble.classList.add('show');
      if (startReadingBtn) startReadingBtn.classList.remove('hidden');
      if (skipSceneBtn) skipSceneBtn.classList.add('hidden');
    }, 320);
  }

  function showChristmasOverlay() {
    if (!christmasOverlay) return;
    stopDaneAnimation();
    setDaneFrame(-1);
    isUnwrapping = false;
    buildSnowflakes();
    if (christmasCard) christmasCard.classList.remove('hidden');
    if (daneScene) daneScene.classList.add('hidden');
    christmasOverlay.classList.remove('hidden', 'is-opening', 'is-closing');
  }

  function unwrapChristmasGift() {
    if (!christmasOverlay || isUnwrapping) return;
    unlockBarkAudio();
    isUnwrapping = true;
    christmasOverlay.classList.add('is-opening');
    spawnSparkles();

    setTimeout(() => {
      christmasOverlay.classList.remove('is-opening');
      isUnwrapping = false;
      startDaneScene();
    }, 680);
  }

  function closeChristmasOverlay() {
    if (!christmasOverlay) return;
    stopDaneAnimation();
    christmasOverlay.classList.add('is-closing');
    setTimeout(() => {
      christmasOverlay.classList.add('hidden');
      christmasOverlay.classList.remove('is-opening', 'is-closing');
      if (daneScene) daneScene.classList.add('hidden');
      if (christmasCard) christmasCard.classList.remove('hidden');
      isUnwrapping = false;
    }, 480);
  }

  if (giftBoxBtn) giftBoxBtn.addEventListener('click', unwrapChristmasGift);
  if (openGiftBtn) openGiftBtn.addEventListener('click', unwrapChristmasGift);
  if (giftBtn) giftBtn.addEventListener('click', showChristmasOverlay);
  if (startReadingBtn) startReadingBtn.addEventListener('click', closeChristmasOverlay);
  if (skipSceneBtn) skipSceneBtn.addEventListener('click', closeChristmasOverlay);

  // Init
  buildThumbnails();
  render();
  if (mode === 'scroll') {
    requestAnimationFrame(() => scrollToPage(currentPage, 'auto'));
  }

  // Always show the Christmas gift & Great Dane animation on every new open
  showChristmasOverlay();
})();
