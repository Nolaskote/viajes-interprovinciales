(function () {
  'use strict';

  const assetVersion = String(window.BUSVAS_ASSET_VERSION || window.BUSVAS_DEFAULT_VERSION || '').trim() || '20260407-2';
  const VERSION_CHECK_INTERVAL_MS = 5 * 60 * 1000;
  const VERSION_CHECK_MIN_GAP_MS = 45 * 1000;
  let lastVersionCheckAt = 0;
  let staleVersionReloadRequested = false;

  window.getBusvasAssetUrl = window.getBusvasAssetUrl || function (path, options) {
    const rawPath = String(path || '').trim();
    if (!rawPath) return rawPath;

    try {
      const resolved = new URL(rawPath, window.location.href);
      if (resolved.origin !== window.location.origin) {
        return rawPath;
      }

      const config = options || {};
      const paramName = config.paramName || 'v';
      const version = String(config.version || window.__BUSVAS_DEPLOYED_VERSION__ || assetVersion).trim();

      if (!version) {
        return resolved.pathname + resolved.search + resolved.hash;
      }

      resolved.searchParams.set(paramName, version);
      return resolved.pathname + resolved.search + resolved.hash;
    } catch (error) {
      return rawPath;
    }
  };

  window.__BUSVAS_DEPLOYED_VERSION__ = assetVersion;

  function extractBusvasVersionFromHtml(html) {
    const match = String(html || '').match(/BUSVAS_ASSET_VERSION\s*=\s*['"]([^'"]+)['"]/i);
    return match ? String(match[1] || '').trim() : '';
  }

  async function checkForUpdatedDeployment() {
    if (staleVersionReloadRequested) return;

    const now = Date.now();
    if (now - lastVersionCheckAt < VERSION_CHECK_MIN_GAP_MS) {
      return;
    }
    lastVersionCheckAt = now;

    try {
      const response = await fetch(window.location.pathname || '/', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: {
          'Cache-Control': 'no-cache'
        }
      });

      if (!response.ok) {
        return;
      }

      const html = await response.text();
      const deployedVersion = extractBusvasVersionFromHtml(html);

      if (!deployedVersion || deployedVersion === assetVersion) {
        return;
      }

      staleVersionReloadRequested = true;

      // Limpieza defensiva antes de recargar: si no se hace esto, un
      // Service Worker viejo podría interceptar también la recarga y
      // devolver la misma versión vieja de nuevo (ver js del <head>, que
      // ya hace esta misma limpieza al cargar la página).
      try {
        if ('caches' in window) {
          caches.keys().then((keys) => keys.forEach((k) => caches.delete(k)));
        }
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister()));
        }
        localStorage.setItem('busvas_deployed_version', deployedVersion);
      } catch (error) { /* ignore */ }

      const refreshUrl = new URL(window.location.href);
      refreshUrl.searchParams.set('_bv', deployedVersion);
      window.location.replace(refreshUrl.toString());
    } catch (error) {
      // Ignore transient network failures and retry later.
    }
  }

  function scheduleDeploymentVersionCheck() {
    if (document.visibilityState === 'hidden') {
      return;
    }
    checkForUpdatedDeployment();
  }

  window.checkBusvasDeploymentVersion = checkForUpdatedDeployment;

  if (document.visibilityState === 'visible') {
    window.setTimeout(scheduleDeploymentVersionCheck, 2000);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      scheduleDeploymentVersionCheck();
    }
  });

  window.addEventListener('focus', scheduleDeploymentVersionCheck);
  window.addEventListener('pageshow', function (event) {
    if (event && event.persisted) {
      scheduleDeploymentVersionCheck();
    }
  });

  window.setInterval(function () {
    if (document.visibilityState === 'visible') {
      scheduleDeploymentVersionCheck();
    }
  }, VERSION_CHECK_INTERVAL_MS);
})();
