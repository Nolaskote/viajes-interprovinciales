/* ========== ADS SPA ESTÁTICOS (capas + activación por contexto) ========== */

window.adsData = window.adsData || null;
window.adsById = window.adsById || {};

const ADS_STATIC_STATE = {
    containerId: 'global-ads-container',
    stack: null,
    layers: new Map(),
    activeKey: null,
    zIndexCounter: 100,
    initialized: false,
    preloadedSrcs: new Set()
};

function getVersionedAssetUrl(path, options) {
    if (typeof window.getBusvasAssetUrl === 'function') {
        return window.getBusvasAssetUrl(path, options);
    }
    return String(path || '').trim();
}

function getAdsContainer() {
    return document.getElementById(ADS_STATIC_STATE.containerId)
        || document.getElementById('province-ads')
        || document.getElementById('terminal-ads')
        || document.getElementById('cooperative-ads');
}

function getDefaultAdItem() {
    return { imagen: '/img/anuncios/default.png', link: '#' };
}

function resolveAdImageSrc(src) {
    const resolved = String(src || '').trim() || '/img/anuncios/default.png';
    return getVersionedAssetUrl(resolved);
}

function preloadAllAdImages() {
    const ads = Array.isArray(window.adsData?.ads) ? window.adsData.ads : [];
    ads.forEach((ad) => {
        const imageSrc = resolveAdImageSrc(ad?.imagen);
        if (!imageSrc || ADS_STATIC_STATE.preloadedSrcs.has(imageSrc)) return;
        ADS_STATIC_STATE.preloadedSrcs.add(imageSrc);
        const img = new Image();
        img.src = imageSrc;
    });
}

function ensureStackContainer() {
    const container = getAdsContainer();
    if (!container) return null;

    let stack = container.querySelector('.ads-static-stack');
    if (!stack) {
        container.innerHTML = '';
        stack = document.createElement('div');
        stack.className = 'ads-static-stack';
        container.appendChild(stack);
    }

    ADS_STATIC_STATE.stack = stack;
    return stack;
}

function buildAdSlide(ad, placementType, index) {
    const adSafe = ad && typeof ad === 'object' ? ad : getDefaultAdItem();
    const bannerId = adSafe.id || `${placementType}-ad-${index}-${Date.now()}`;
    const bannerTitle = adSafe.title || adSafe.name || `Banner ${placementType}`;
    const imgSrc = resolveAdImageSrc(adSafe.imagen);
    const fallbackSrc = getVersionedAssetUrl('/img/anuncios/default.png');

    return `
        <a href="${adSafe.link || '#'}" target="_blank" rel="noopener" style="flex:0 0 100%;"
           onclick="trackBannerClick({bannerId: '${bannerId}', bannerType: 'ads', title: '${bannerTitle}', placement: '${placementType}'}); return true;">
            <img src="${imgSrc}" alt="Ad" style="width:100%;display:block;"
                 width="970" height="250" loading="lazy" decoding="async"
                 onerror="this.src='${fallbackSrc}';">
        </a>
    `;
}

function createLayerElement(items, key, placementType) {
    const list = Array.isArray(items) && items.length ? items : [getDefaultAdItem()];

    const layer = document.createElement('div');
    layer.className = 'ads-layer';
    layer.dataset.key = key;
    layer.dataset.current = '0';

    layer.innerHTML = `
        <div class="ads-slider" style="overflow:hidden;position:relative;width:100%;">
            <div class="ads-slider-track" style="display:flex;transition:transform 0.6s cubic-bezier(.77,0,.18,1);">
                ${list.map((ad, idx) => buildAdSlide(ad, placementType, idx)).join('')}
            </div>
        </div>
    `;

    return { layer, total: list.length, intervalId: null };
}

function startLayerCarousel(layerObj) {
    if (!layerObj || layerObj.total <= 1 || layerObj.intervalId) return;

    const layer = layerObj.layer;
    const track = layer.querySelector('.ads-slider-track');
    if (!track) return;

    layerObj.intervalId = setInterval(() => {
        const current = Number(layer.dataset.current || '0');
        const next = (current + 1) % layerObj.total;
        layer.dataset.current = String(next);
        track.style.transform = `translateX(-${next * 100}%)`;
    }, 5000);
}

function stopLayerCarousel(layerObj) {
    if (!layerObj || !layerObj.intervalId) return;
    clearInterval(layerObj.intervalId);
    layerObj.intervalId = null;
}

function ensureLayer(key, items, placementType) {
    const stack = ensureStackContainer();
    if (!stack) return null;

    if (ADS_STATIC_STATE.layers.has(key)) {
        return ADS_STATIC_STATE.layers.get(key);
    }

    const layerObj = createLayerElement(items, key, placementType);
    stack.appendChild(layerObj.layer);
    ADS_STATIC_STATE.layers.set(key, layerObj);
    return layerObj;
}

function activateLayer(key) {
    if (!key || !ADS_STATIC_STATE.layers.has(key)) return;

    ADS_STATIC_STATE.layers.forEach((layerObj, layerKey) => {
        const isActive = layerKey === key;
        layerObj.layer.classList.toggle('is-active', isActive);

        if (isActive) {
            ADS_STATIC_STATE.zIndexCounter += 1;
            layerObj.layer.style.zIndex = String(ADS_STATIC_STATE.zIndexCounter);
            startLayerCarousel(layerObj);
        } else {
            stopLayerCarousel(layerObj);
        }
    });

    ADS_STATIC_STATE.activeKey = key;
}

function buildContextKey(sectionName, provinceId, terminalId) {
    if (sectionName === 'cooperative' && provinceId && terminalId) {
        return `terminal:${provinceId}:${terminalId}`;
    }
    if (sectionName === 'terminal' && provinceId) {
        return `province:${provinceId}`;
    }
    return 'home';
}

function normalizePlaceAds(adRef, placement, provinceId, terminalId) {
    const resolved = getAdsArray(adRef, placement, provinceId, terminalId);
    return Array.isArray(resolved) && resolved.length ? resolved : [getDefaultAdItem()];
}

function ensureContextLayer(sectionName, provinceId, terminalId) {
    const key = buildContextKey(sectionName, provinceId, terminalId);

    if (ADS_STATIC_STATE.layers.has(key)) return key;

    let items = [];
    let placementType = 'home';

    if (sectionName === 'cooperative' && provinceId && terminalId) {
        placementType = 'terminal';
        items = normalizePlaceAds(null, 'terminal', provinceId, terminalId);
    } else if (sectionName === 'terminal' && provinceId) {
        placementType = 'province';
        items = normalizePlaceAds(null, 'province', provinceId);
    } else {
        placementType = 'home';
        items = normalizePlaceAds(null, 'home');
    }

    ensureLayer(key, items, placementType);
    return key;
}

function preloadPlacementLayers() {
    const adData = window.adsData || {};
    const placements = adData.placements || {};

    ensureContextLayer('home', null, null);

    const provinceMap = placements.provincias || {};
    Object.keys(provinceMap).forEach((provinceId) => {
        ensureContextLayer('terminal', provinceId, null);

        const terminalMap = provinceMap[provinceId]?.terminales || {};
        Object.keys(terminalMap).forEach((terminalId) => {
            ensureContextLayer('cooperative', provinceId, terminalId);
        });
    });
}

function resetStaticLayers() {
    ADS_STATIC_STATE.layers.forEach((layerObj) => {
        stopLayerCarousel(layerObj);
    });

    ADS_STATIC_STATE.layers.clear();
    ADS_STATIC_STATE.activeKey = null;
    ADS_STATIC_STATE.zIndexCounter = 100;
    ADS_STATIC_STATE.initialized = false;
    ADS_STATIC_STATE.preloadedSrcs.clear();

    if (ADS_STATIC_STATE.stack) {
        ADS_STATIC_STATE.stack.innerHTML = '';
    }
}

window.loadAds = async function loadAds() {
    try {
        const res = await fetch(getVersionedAssetUrl('/data/ads.json'), { cache: 'no-cache' });
        if (!res.ok) throw new Error('Failed to fetch ads.json');

        const json = await res.json();
        window.adsData = json || {};
        window.adsById = {};

        if (Array.isArray(window.adsData.ads)) {
            window.adsData.ads.forEach((ad) => {
                if (ad && ad.id) window.adsById[ad.id] = ad;
            });
        }

        resetStaticLayers();
        if (typeof window.initStaticAdsLayers === 'function') {
            window.initStaticAdsLayers();
        }

        return window.adsData;
    } catch (err) {
        console.error('loadAds error', err);
        window.adsData = null;
        window.adsById = {};
        resetStaticLayers();
        return null;
    }
};

function getAdsArray(adRef, placement, provinceId, terminalId) {
    if (Array.isArray(adRef) && adRef.length > 0) {
        return adRef.map(a => (typeof a === 'string' ? window.adsById?.[a] : a)).filter(Boolean);
    }

    if (adRef && typeof adRef === 'object' && (adRef.imagen || adRef.image || adRef.link)) {
        return [adRef];
    }

    if (typeof adRef === 'string' && adRef.trim() && window.adsById && window.adsById[adRef.trim()]) {
        return [window.adsById[adRef.trim()]];
    }

    try {
        const adData = window.adsData || {};
        const placements = adData.placements || {};

        if (provinceId && terminalId && placements.provincias && placements.provincias[provinceId]) {
            const p = placements.provincias[provinceId];
            if (p.terminales && p.terminales[terminalId] && Array.isArray(p.terminales[terminalId]) && p.terminales[terminalId].length) {
                return p.terminales[terminalId].map(id => window.adsById?.[id]).filter(Boolean);
            }
            if (Array.isArray(p.ads) && p.ads.length) return p.ads.map(id => window.adsById?.[id]).filter(Boolean);
        }

        if (provinceId && placements.provincias && placements.provincias[provinceId]) {
            const p = placements.provincias[provinceId];
            if (Array.isArray(p.ads) && p.ads.length) return p.ads.map(id => window.adsById?.[id]).filter(Boolean);
        }

        const homeItems = (placements.home || []).map(id => window.adsById?.[id]).filter(Boolean);
        if (homeItems.length) return homeItems;

        const defaultItems = (placements.defaults?.ads || []).map(id => window.adsById?.[id]).filter(Boolean);
        if (defaultItems.length) return defaultItems;

        if (Array.isArray(adData.ads) && adData.ads.length) {
            return adData.ads.map(a => (typeof a === 'string' ? window.adsById?.[a] : a)).filter(Boolean);
        }
    } catch (err) {
        console.warn('getAdsArray placements lookup failed', err);
    }

    return [getDefaultAdItem()];
}

window.initStaticAdsLayers = function initStaticAdsLayers() {
    if (ADS_STATIC_STATE.initialized) return;
    const hasAdsData = Array.isArray(window.adsData?.ads) && window.adsData.ads.length > 0;
    if (!hasAdsData) return;
    if (!ensureStackContainer()) return;

    preloadAllAdImages();
    preloadPlacementLayers();
    activateLayer('home');
    ADS_STATIC_STATE.initialized = true;
};

window.setStaticAdContext = function setStaticAdContext(sectionName, provinceId, terminalId) {
    if (!ADS_STATIC_STATE.initialized) {
        window.initStaticAdsLayers();
    }

    if (!ADS_STATIC_STATE.initialized) return;

    const key = ensureContextLayer(sectionName, provinceId, terminalId);
    if (key) activateLayer(key);
};

window.renderHomeAd = function renderHomeAd() {
    window.setStaticAdContext('home', null, null);
};

window.renderProvinceAd = function renderProvinceAd() {
    if (typeof appData === 'undefined' || !appData.currentProvince) {
        window.setStaticAdContext('home', null, null);
        return;
    }
    window.setStaticAdContext('terminal', appData.currentProvince.id, null);
};

window.renderTerminalAd = function renderTerminalAd() {
    if (typeof appData === 'undefined' || !appData.currentTerminal) {
        if (appData?.currentProvince?.id) {
            window.setStaticAdContext('terminal', appData.currentProvince.id, null);
            return;
        }
        window.setStaticAdContext('home', null, null);
        return;
    }

    window.setStaticAdContext('cooperative', appData.currentProvince?.id, appData.currentTerminal?.id);
};

if (!window.getAdsArray) window.getAdsArray = getAdsArray;

setTimeout(function () {
    try {
        if (typeof scheduleAdsRender === 'function') scheduleAdsRender();
    } catch (e) { }
}, 120);
