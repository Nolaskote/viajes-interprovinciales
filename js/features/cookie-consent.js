(function () {
    'use strict';
    var STORAGE_KEY = 'busvas_cookie_consent';
    var banner = document.getElementById('cookie-consent-banner');
    if (!banner) return;

    var stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
        banner.style.display = 'flex';
    }

    document.getElementById('cookie-accept-btn').addEventListener('click', function () {
        localStorage.setItem(STORAGE_KEY, 'accepted');
        banner.style.display = 'none';
        window.dispatchEvent(new Event('busvas:cookie-consent'));
    });

    document.getElementById('cookie-reject-btn').addEventListener('click', function () {
        localStorage.setItem(STORAGE_KEY, 'essential');
        banner.style.display = 'none';
        window.dispatchEvent(new Event('busvas:cookie-consent'));
    });
})();
