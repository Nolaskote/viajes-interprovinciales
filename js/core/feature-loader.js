(function () {
    'use strict';

    const FEATURE_SCRIPTS = {
        ads: ['/js/features/ads.js'],
        search: ['/js/features/search.js'],
        favorites: ['/js/features/favoritos.js'],
        map: ['/js/features/mapa.js'],
        urbano: ['/js/features/urbano.js'],
        sidebarVlog: ['/js/features/sidebar-vlog.js'],
        viajero: ['/js/features/viajero.js'],
        taxivas: ['/js/pages/taxivas.js']
    };

    const FEATURE_READY_CHECKS = {
        ads: () => Boolean(typeof window.loadAds === 'function' && typeof window.renderHomeAd === 'function'),
        search: () => Boolean(window.__BUSVAS_SEARCH_READY__),
        favorites: () => Boolean(window.__BUSVAS_FAVORITES_READY__ || typeof window.addFavoriteRouteImpl === 'function'),
        map: () => Boolean(window.__BUSVAS_MAP_READY__ || typeof window.loadSvgMap === 'function'),
        urbano: () => Boolean(window.__BUSVAS_URBANO_READY__),
        sidebarVlog: () => Boolean(window.__BUSVAS_SIDEBAR_VLOG_READY__ || typeof window.renderSidebarVlog === 'function'),
        viajero: () => Boolean(typeof window.loadViajero === 'function' && typeof window.renderViajeroForTerminal === 'function'),
        taxivas: () => Boolean(typeof window.initBusvasTaxivas === 'function')
    };

    const CLICK_GATED_FEATURES = [
        { selector: '#search-btn', feature: 'search' },
        { selector: '#btn-mapa', feature: 'map' },
        { selector: '#btn-urbano', feature: 'urbano' }
    ];

    const scriptPromises = new Map();
    const featurePromises = new Map();

    function isFeatureReady(name) {
        const check = FEATURE_READY_CHECKS[name];
        return typeof check === 'function' ? check() : false;
    }

    function getVersionedScriptUrl(path) {
        const rawPath = String(path || '').trim();
        if (!rawPath) return rawPath;
        if (typeof window.getBusvasAssetUrl === 'function') {
            return window.getBusvasAssetUrl(rawPath);
        }

        const version = String(window.BUSVAS_ASSET_VERSION || '').trim();
        if (!version) return rawPath;

        const separator = rawPath.includes('?') ? '&' : '?';
        return rawPath + separator + 'v=' + encodeURIComponent(version);
    }

    function waitForExistingScript(existingScript, path) {
        return new Promise((resolve, reject) => {
            if (existingScript.dataset.busvasLoaded === '1') {
                resolve();
                return;
            }

            const onLoad = () => {
                existingScript.dataset.busvasLoaded = '1';
                cleanup();
                resolve();
            };
            const onError = () => {
                cleanup();
                reject(new Error('No se pudo cargar el script: ' + path));
            };
            const cleanup = () => {
                existingScript.removeEventListener('load', onLoad);
                existingScript.removeEventListener('error', onError);
            };

            existingScript.addEventListener('load', onLoad, { once: true });
            existingScript.addEventListener('error', onError, { once: true });
        });
    }

    function loadScript(path) {
        if (scriptPromises.has(path)) {
            return scriptPromises.get(path);
        }

        const existingScript = document.querySelector('script[data-busvas-feature-path="' + path + '"]');
        if (existingScript) {
            const existingPromise = waitForExistingScript(existingScript, path);
            scriptPromises.set(path, existingPromise);
            return existingPromise;
        }

        const promise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = getVersionedScriptUrl(path);
            script.defer = true;
            script.dataset.busvasFeaturePath = path;
            script.onload = () => {
                script.dataset.busvasLoaded = '1';
                resolve();
            };
            script.onerror = () => {
                reject(new Error('No se pudo cargar el script: ' + path));
            };
            document.head.appendChild(script);
        }).catch((error) => {
            scriptPromises.delete(path);
            throw error;
        });

        scriptPromises.set(path, promise);
        return promise;
    }

    function loadFeature(name) {
        if (isFeatureReady(name)) {
            return Promise.resolve();
        }

        const paths = FEATURE_SCRIPTS[name];
        if (!Array.isArray(paths) || paths.length === 0) {
            return Promise.reject(new Error('Feature no registrada: ' + name));
        }

        if (featurePromises.has(name)) {
            return featurePromises.get(name);
        }

        const promise = paths.reduce((chain, path) => {
            return chain.then(() => loadScript(path));
        }, Promise.resolve()).then(() => {
            if (!isFeatureReady(name)) {
                throw new Error('Feature sin inicializar: ' + name);
            }
        }).catch((error) => {
            featurePromises.delete(name);
            throw error;
        });

        featurePromises.set(name, promise);
        return promise;
    }

    function runWhenBrowserIdle(task, timeout) {
        if (typeof task !== 'function') return;
        if (typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(() => task(), { timeout: timeout || 1200 });
            return;
        }
        setTimeout(task, 0);
    }

    function preloadFeature(name) {
        return loadFeature(name).catch(() => { });
    }

    function preloadFeatures(names) {
        const queue = Array.isArray(names) ? names.filter(Boolean) : [];
        if (!queue.length) return;

        runWhenBrowserIdle(() => {
            queue.forEach((name, index) => {
                setTimeout(() => {
                    preloadFeature(name);
                }, index * 160);
            });
        }, 1800);
    }

    function handleClickGatedFeature(event) {
        const target = event.target;
        if (!target || typeof target.closest !== 'function') return;

        const match = CLICK_GATED_FEATURES.find((entry) => target.closest(entry.selector));
        if (!match || isFeatureReady(match.feature)) return;

        const trigger = target.closest(match.selector);
        if (!trigger || trigger.dataset.busvasFeaturePending === '1') return;

        trigger.dataset.busvasFeaturePending = '1';
        event.preventDefault();
        event.stopPropagation();
        if (typeof event.stopImmediatePropagation === 'function') {
            event.stopImmediatePropagation();
        }

        loadFeature(match.feature)
            .then(() => {
                trigger.dataset.busvasFeaturePending = '0';
                if (!document.contains(trigger)) return;
                if (typeof window.requestAnimationFrame === 'function') {
                    window.requestAnimationFrame(() => trigger.click());
                } else {
                    setTimeout(() => trigger.click(), 0);
                }
            })
            .catch((error) => {
                trigger.dataset.busvasFeaturePending = '0';
                console.warn('[FEATURE_LOADER] No se pudo cargar', match.feature, error);
            });
    }

    document.addEventListener('click', handleClickGatedFeature, true);

    window.loadBusvasFeature = loadFeature;
    window.preloadBusvasFeature = preloadFeature;
    window.preloadBusvasFeatures = preloadFeatures;
})();