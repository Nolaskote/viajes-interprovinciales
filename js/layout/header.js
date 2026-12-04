document.addEventListener('DOMContentLoaded', function () {
    const navbar = document.querySelector('.navbar');
    if (!navbar) return;

    const sidebar = document.querySelector('.sidebar');
    const sidebarToggle = document.querySelector('.sidebar-toggle');
    const closeSidebar = document.querySelector('.close-sidebar');
    const sidebarOverlay = document.querySelector('.sidebar-overlay');
    const backBtn = document.getElementById('back-btn');
    const logoLink = document.getElementById('logo-link');
    const sidebarBtnHome = document.getElementById('sidebar-btn-home');

    const homeUrl = String(navbar.dataset.homeUrl || '/index.html').trim() || '/index.html';
    const backMode = String(navbar.dataset.backMode || '').trim() || (typeof window.handleHeaderBack === 'function' ? 'spa' : 'history-home');
    const logoMode = String(navbar.dataset.logoMode || '').trim() || (backMode === 'spa' ? 'spa-home' : 'link-home');
    const sidebarMode = String(navbar.dataset.sidebarMode || '').trim() || 'none';

    function pulseBackButton() {
        if (!backBtn) return;
        backBtn.classList.add('clicked');
        setTimeout(() => backBtn.classList.remove('clicked'), 500);
    }

    function setBackButtonVisible(visible) {
        if (!backBtn) return;
        backBtn.classList.toggle('back-btn--hidden', !visible);
        backBtn.setAttribute('aria-hidden', visible ? 'false' : 'true');
        if (!visible) backBtn.blur();
    }

    function syncHeaderState() {
        if (backMode !== 'spa') return;
        const activeSection = document.querySelector('.section.active-section');
        const isHomeActive = !activeSection || activeSection.id === 'home-section';
        setBackButtonVisible(!isHomeActive);
    }

    function navigateHome() {
        if (logoMode === 'spa-home') {
            if (typeof window.goHome === 'function') {
                window.goHome(false);
                return;
            }
            if (typeof window.navigateTo === 'function') {
                window.navigateTo('home');
                return;
            }
        }
        window.location.href = homeUrl;
    }

    function canUseBrowserBack() {
        if (window.history.length <= 1 || !document.referrer) return false;
        try {
            return new URL(document.referrer, window.location.href).origin === window.location.origin;
        } catch (e) {
            return false;
        }
    }

    function handleBackNavigation(event) {
        if (event) event.preventDefault();
        pulseBackButton();

        if (backMode === 'spa' && typeof window.handleHeaderBack === 'function') {
            window.handleHeaderBack();
            return;
        }

        if (canUseBrowserBack()) {
            window.history.back();
            return;
        }

        navigateHome();
    }

    function openSidebar() {
        if (!sidebar) return;
        sidebar.classList.add('active');
        if (sidebarOverlay) sidebarOverlay.classList.add('active');

        if (sidebarMode !== 'vlog') return;

        const vlogFeatureLoad = typeof window.loadBusvasFeature === 'function'
            ? window.loadBusvasFeature('sidebarVlog')
            : Promise.resolve();

        vlogFeatureLoad
            .then(() => {
                try {
                    if (typeof window.renderSidebarVlog === 'function') {
                        window.renderSidebarVlog();
                    }
                } catch (e) {
                    console.warn('[HEADER] renderSidebarVlog failed', e);
                }
            })
            .catch((e) => {
                console.warn('[HEADER] sidebarVlog failed', e);
            });
    }

    function closeSidebarFn() {
        try {
            if (typeof window.pauseSidebarMedia === 'function') {
                window.pauseSidebarMedia();
            }
        } catch (e) {
            console.warn('[HEADER] pauseSidebarMedia failed', e);
        }
        if (sidebar) sidebar.classList.remove('active');
        if (sidebarOverlay) sidebarOverlay.classList.remove('active');
    }

    let swipeTracking = false;
    let swipeStartX = 0;
    let swipeStartY = 0;
    let swipeLastX = 0;
    let swipeLastY = 0;

    function shouldStartSidebarSwipe(touch) {
        if (!sidebar || !sidebar.classList.contains('active') || !touch) return false;
        const rect = sidebar.getBoundingClientRect();
        const maxStartZone = Math.min(90, Math.max(56, rect.width * 0.28));
        const insideSidebar = touch.clientX >= rect.left && touch.clientX <= rect.right && touch.clientY >= rect.top && touch.clientY <= rect.bottom;
        const nearLeftEdge = touch.clientX <= rect.left + maxStartZone;
        return insideSidebar && nearLeftEdge;
    }

    function onSidebarTouchStart(event) {
        const touch = event.touches && event.touches[0];
        if (!shouldStartSidebarSwipe(touch)) {
            swipeTracking = false;
            return;
        }
        swipeTracking = true;
        swipeStartX = touch.clientX;
        swipeStartY = touch.clientY;
        swipeLastX = touch.clientX;
        swipeLastY = touch.clientY;
    }

    function onSidebarTouchMove(event) {
        if (!swipeTracking) return;
        const touch = event.touches && event.touches[0];
        if (!touch) return;
        swipeLastX = touch.clientX;
        swipeLastY = touch.clientY;
    }

    function onSidebarTouchEnd() {
        if (!swipeTracking) return;
        const dx = swipeLastX - swipeStartX;
        const dy = Math.abs(swipeLastY - swipeStartY);
        swipeTracking = false;
        if (dx > 72 && dy < 64) {
            closeSidebarFn();
        }
    }

    function renderSidebarProvinces() {
        const ul = document.getElementById('province-list-side');
        if (!ul) return;
        ul.innerHTML = '';
        if (!window.appData || !Array.isArray(window.appData.provincias)) return;
        window.appData.provincias.forEach((prov) => {
            const li = document.createElement('li');
            li.textContent = prov.nombre;
            li.style.cursor = 'pointer';
            li.addEventListener('click', () => {
                if (typeof window.selectProvince === 'function') {
                    window.selectProvince(prov);
                }
                closeSidebarFn();
            });
            ul.appendChild(li);
        });
    }

    window.setBusvasBackButtonVisible = setBackButtonVisible;
    window.syncBusvasHeaderState = syncHeaderState;
    window.renderSidebarProvinces = renderSidebarProvinces;

    if (backBtn) backBtn.addEventListener('click', handleBackNavigation);
    if (logoLink) {
        logoLink.addEventListener('click', function (event) {
            event.preventDefault();
            navigateHome();
        });
    }
    if (sidebarToggle) sidebarToggle.addEventListener('click', openSidebar);
    if (closeSidebar) closeSidebar.addEventListener('click', closeSidebarFn);
    if (sidebarOverlay) sidebarOverlay.addEventListener('click', closeSidebarFn);
    if (sidebarBtnHome) {
        sidebarBtnHome.addEventListener('click', function () {
            navigateHome();
            closeSidebarFn();
        });
    }

    if (sidebar) {
        sidebar.addEventListener('touchstart', onSidebarTouchStart, { passive: true });
        sidebar.addEventListener('touchmove', onSidebarTouchMove, { passive: true });
        sidebar.addEventListener('touchend', onSidebarTouchEnd, { passive: true });
        sidebar.addEventListener('touchcancel', onSidebarTouchEnd, { passive: true });
    }

    if (window.appData && Array.isArray(window.appData.provincias) && window.appData.provincias.length) {
        renderSidebarProvinces();
    } else {
        setTimeout(renderSidebarProvinces, 800);
    }

    syncHeaderState();
});