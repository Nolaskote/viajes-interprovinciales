(function () {
  'use strict';

  const GA_ID = 'G-VM722PC0PC';
  const GTM_ID = 'GTM-KRDV7FXT';
  const LOAD_TIMEOUT = 2800;
  const state = {
    started: false,
    scheduled: false
  };

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag('js', new Date());
  window.gtag('config', GA_ID);

  function appendScript(id, src) {
    return new Promise((resolve, reject) => {
      const existing = document.getElementById(id);
      if (existing) {
        resolve(existing);
        return;
      }

      const script = document.createElement('script');
      script.id = id;
      script.async = true;
      script.src = src;
      script.onload = function () {
        resolve(script);
      };
      script.onerror = function () {
        reject(new Error('No se pudo cargar ' + src));
      };
      document.head.appendChild(script);
    });
  }

  function loadThirdParty() {
    if (localStorage.getItem('busvas_cookie_consent') !== 'accepted') return Promise.resolve();
    if (state.started) {
      return Promise.resolve();
    }
    state.started = true;

    window.dataLayer.push({
      'gtm.start': Date.now(),
      event: 'gtm.js'
    });

    return Promise.allSettled([
      appendScript('busvas-gtag-loader', 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_ID)),
      appendScript('busvas-gtm-loader', 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(GTM_ID))
    ]);
  }

  function scheduleDeferredLoad() {
    if (state.scheduled || state.started) return;
    state.scheduled = true;

    const run = function () {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(function () {
          loadThirdParty();
        }, { timeout: LOAD_TIMEOUT });
        return;
      }
      window.setTimeout(loadThirdParty, 1200);
    };

    if (document.readyState === 'complete') {
      run();
      return;
    }

    window.addEventListener('load', run, { once: true });
  }

  function bindInteractionTriggers() {
    const events = ['pointerdown', 'keydown', 'touchstart'];
    const onFirstInteraction = function () {
      events.forEach(function (eventName) {
        window.removeEventListener(eventName, onFirstInteraction, listenerOptions);
      });
      loadThirdParty();
    };
    const listenerOptions = { passive: true, once: true };

    events.forEach(function (eventName) {
      window.addEventListener(eventName, onFirstInteraction, listenerOptions);
    });
  }

  window.loadBusvasThirdParty = loadThirdParty;

  // Only explicit optional-cookie consent enables analytics.
  window.addEventListener('busvas:cookie-consent', function () {
    if (localStorage.getItem('busvas_cookie_consent') === 'accepted') scheduleDeferredLoad();
  });
  if (localStorage.getItem('busvas_cookie_consent') === 'accepted') scheduleDeferredLoad();
})();
