(function () {
  'use strict';

  const DISMISSED_KEY = 'busvas_pwa_dismissed';
  const DISMISS_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 días
  const SHOW_DELAY_MS = 5000;

  let deferredPrompt = null;
  let bannerReady = false;

  function isDismissed() {
    try {
      const ts = localStorage.getItem(DISMISSED_KEY);
      if (!ts) return false;
      return Date.now() - Number(ts) < DISMISS_TTL_MS;
    } catch (_) {
      return false;
    }
  }

  function saveDismiss() {
    try {
      localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    } catch (_) {}
  }

  function getBanner() { return document.getElementById('pwa-install-banner'); }
  function getFab() { return document.getElementById('pwa-install-fab'); }

  function consentPending() {
    const consent = document.getElementById('cookie-consent-banner');
    return consent && getComputedStyle(consent).display !== 'none';
  }

  function renderInstallHint() {
    if (!deferredPrompt || consentPending()) return;
    if (isDismissed()) showFab();
    else if (bannerReady) showBanner();
  }

  function showBanner() {
    const el = getBanner();
    if (el) el.classList.add('pwa-banner--visible');
  }

  function hideBanner() {
    const el = getBanner();
    if (el) el.classList.remove('pwa-banner--visible');
  }

  function showFab() {
    const el = getFab();
    if (el) el.classList.add('pwa-fab--visible');
  }

  function hideFab() {
    const el = getFab();
    if (el) el.classList.remove('pwa-fab--visible');
  }

  async function triggerInstall() {
    if (!deferredPrompt) return;
    hideBanner();
    hideFab();
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    if (outcome === 'dismissed') {
      saveDismiss();
    }
  }

  function onDismiss() {
    hideBanner();
    saveDismiss();
    // Muestra el FAB discreto en su lugar
    if (deferredPrompt) showFab();
  }

  function registerHandlers() {
    const installBtn = document.getElementById('pwa-install-btn');
    const closeBtn = document.getElementById('pwa-install-close');
    const fab = getFab();

    if (installBtn) installBtn.addEventListener('click', triggerInstall);
    if (closeBtn) closeBtn.addEventListener('click', onDismiss);
    if (fab) fab.addEventListener('click', triggerInstall);
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;

    if (isDismissed()) {
      renderInstallHint();
      return;
    }

    setTimeout(function () {
      bannerReady = true;
      renderInstallHint();
    }, SHOW_DELAY_MS);
  });

  window.addEventListener('busvas:cookie-consent', renderInstallHint);

  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    hideBanner();
    hideFab();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', registerHandlers);
  } else {
    registerHandlers();
  }

  // Registrar Service Worker. La URL lleva ?v=<version> a propósito: con
  // una URL distinta en cada versión, el navegador lo trata como un
  // registro NUEVO en vez de depender de que note que /sw.js "cambió" (esa
  // verificación de bytes puede tardar hasta 24h o quedar bloqueada por el
  // propio SW viejo). updateViaCache:'none' evita además que el navegador
  // use su caché HTTP normal al revisar el script del Service Worker.
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      var swVersion = encodeURIComponent(window.BUSVAS_ASSET_VERSION || '');
      navigator.serviceWorker.register('/sw.js?v=' + swVersion, { updateViaCache: 'none', scope: '/' }).catch(function (err) {
        console.warn('SW registration failed:', err);
      });
    });
  }
})();
