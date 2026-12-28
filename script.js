// ====== HISTORIAL SPA PROPIO ======
const spaHistory = ['home'];

// ========== RENDER ROUTES PARA COOPERATIVAS ==========
function renderRoutes(rutas, nombreCoop, nombreTerminal) {
    if (!Array.isArray(rutas) || rutas.length === 0) {
        return '<div class="empty-state">No hay rutas registradas para esta cooperativa.</div>';
    }
    let html = '';
    rutas.forEach((ruta, idx) => {
        html += `<div class="route">
            <div class="route-title">
                <i class="fas fa-map-marker-alt"></i>
                <span>${escapeHtml(nombreTerminal || '')} &rarr; ${escapeHtml(ruta.destino || 'Sin destino')}</span>
            </div>`;
        if (ruta.horarios && Array.isArray(ruta.horarios) && ruta.horarios.length > 0) {
            html += `<div class="route-schedule">`;
            ruta.horarios.forEach(hora => {
                html += `<span class="time"
                    data-coop="${escapeHtml(nombreCoop || '')}"
                    data-origen="${escapeHtml(nombreTerminal || '')}"
                    data-destino="${escapeHtml(ruta.destino || '')}"
                    data-hora="${escapeHtml(hora || '')}"
                    data-precio=""
                >${escapeHtml(hora)}</span>`;
            });
            html += `</div>`;
        }

        html += `<button type="button" class="route-source-button" data-source-origin="${escapeHtml(nombreTerminal || '')}" data-source-destination="${escapeHtml(ruta.destino || '')}">Consultar fuente y fecha</button></div>`;
    });
    return html;
}
window.renderRoutes = renderRoutes;
'use strict';

    // ========== DOM ==========
    let DOM = {};
    function initDOM() {
        DOM = {
            provinceGrid: document.getElementById('province-grid') || {},
            terminalGrid: document.getElementById('terminal-grid') || {},
            cooperativeContainer: document.getElementById('cooperative-container'),
            taxiBtn: document.getElementById('taxi-btn'),
            provinceListSide: document.getElementById('province-list-side'),
            pathBar: document.querySelector('.path-bar'),
            currentProvinceName: document.getElementById('current-province-name'),
            currentTerminalName: document.getElementById('current-terminal-name'),
            btnHome: document.getElementById('btn-home'),
            btnProvince: document.getElementById('btn-province'),
            btnTerminal: document.getElementById('btn-terminal'),
            tooltip: document.getElementById('tooltip'),
            toggleAllBtn: document.getElementById('toggle-all'),
            hoursBtn: document.getElementById('btn-horas'),
            urbanoBtn: document.getElementById('btn-urbano')
        };
        window.DOM = window.DOM || DOM;
    }

    // ========== APP STATE ==========
    const appData = window.appData || {
        provincias: [],
        currentProvince: null,
        currentTerminal: null,
        ciudadesPrincipales: [],
        cooperativas: {}
    };
    window.appData = appData;

    // ========== SONIDOS ==========
    const soundSources = {
        pum: '/music/pum.mpeg',
        tac: '/music/tac.mpeg',
        tic: '/music/tic.mpeg'
    };
    const sounds = {};
    function playSound(name) {
        const src = soundSources[name];
        if (!src) return;
        if (!sounds[name]) {
            const audio = new Audio(src);
            audio.preload = 'auto';
            sounds[name] = audio;
        }
        sounds[name].currentTime = 0;
        const playback = sounds[name].play();
        if (playback && typeof playback.catch === 'function') {
            playback.catch(() => { });
        }
    }


    // ========== HELPERS ==========
    function safeParse(json) {
        try { return JSON.parse(json); } catch { return null; }
    }

    function escapeHtml(value) {
        return String(value || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getVersionedLocalUrl(path, options) {
        if (typeof window.getBusvasAssetUrl === 'function') {
            return window.getBusvasAssetUrl(path, options);
        }
        return String(path || '').trim();
    }

    function runWhenBrowserIdle(task, timeout = 1200) {
        if (typeof task !== 'function') return;
        if (typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(() => task(), { timeout });
            return;
        }
        setTimeout(task, 0);
    }

    function ensureTaxivasSectionReady() {
        if (typeof window.initBusvasTaxivas === 'function') {
            return window.initBusvasTaxivas();
        }

        if (typeof window.loadBusvasFeature === 'function') {
            return window.loadBusvasFeature('taxivas').then(() => {
                if (typeof window.initBusvasTaxivas === 'function') {
                    return window.initBusvasTaxivas();
                }
                return Promise.resolve();
            });
        }

        return Promise.resolve();
    }

    function shouldAutoOpenSearchOnFirstVisit() {
        try {
            const legacyKey = 'busvas_search_intro_seen_v1';
            const countKey = 'busvas_search_intro_count_v2';
            const autoOpenLimit = 5;
            const hasLegacyFlag = Boolean(localStorage.getItem(legacyKey));
            const rawCount = localStorage.getItem(countKey);
            const hasCounter = rawCount !== null;
            if (hasLegacyFlag && !hasCounter) {
                return false;
            }
            const parsedCount = Number.parseInt(rawCount || '0', 10);
            const autoOpenCount = Number.isFinite(parsedCount) && parsedCount > 0 ? parsedCount : 0;
            return autoOpenCount < autoOpenLimit;
        } catch (e) {
            return false;
        }
    }



    function ensureAdsenseScriptLoaded(onReady) {
        if (localStorage.getItem('busvas_cookie_consent') !== 'accepted' || document.body.classList.contains('busvas-query-view')) return;
        const scriptId = 'adsense-script-global';
        const existing = document.getElementById(scriptId)
            || document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]');
        if (existing) {
            if (!existing.id) existing.id = scriptId;
            if (typeof onReady === 'function') onReady();
            return;
        }
        const s = document.createElement('script');
        s.id = scriptId;
        s.async = true;
        s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9471796670993449';
        s.crossOrigin = 'anonymous';
        s.onload = () => {
            if (typeof onReady === 'function') onReady();
        };
        document.head.appendChild(s);
    }

    let pathMotionIndicator = null;
    let pathMotionReady = false;

    function ensurePathMotionIndicator() {
        if (!DOM.pathBar || pathMotionIndicator) return;
        const indicator = document.createElement('span');
        indicator.className = 'path-motion-indicator';
        DOM.pathBar.insertBefore(indicator, DOM.pathBar.firstChild);
        pathMotionIndicator = indicator;
    }

    function getPathTargetButtonBySectionId(sectionId) {
        if (sectionId === 'cooperative-section') return DOM.btnTerminal;
        if (sectionId === 'terminal-section') return DOM.btnProvince;
        return DOM.btnHome;
    }

    function getAdsenseZone() {
        return document.getElementById('spa-static-adsense-zone');
    }

    function setAdsenseZoneVisibility(visible) {
        const zone = getAdsenseZone();
        if (!zone) return;
        zone.hidden = !visible;
        zone.style.display = visible ? '' : 'none';
        zone.setAttribute('aria-hidden', visible ? 'false' : 'true');
    }

    function getActiveSectionId() {
        return document.querySelector('.section.active-section')?.id || 'home-section';
    }

    function getCompactTextLength(node) {
        return String(node?.textContent || '').replace(/\s+/g, ' ').trim().length;
    }

    function canShowAdsenseOnHome() {
        const intro = document.getElementById('home-static-intro');
        const provinceGrid = document.getElementById('province-grid');
        const provinceCards = provinceGrid
            ? provinceGrid.querySelectorAll('.card--province, [data-province-id]').length
            : 0;
        const provinceCount = Array.isArray(appData.provincias) ? appData.provincias.length : 0;

        return provinceCount >= 6 && provinceCards >= 6 && getCompactTextLength(intro) >= 160;
    }

    function shouldShowAdsenseForSection() {
        return getActiveSectionId() === 'home-section' && canShowAdsenseOnHome();
    }

    function updatePathButtonsActive(activeBtn) {
        [DOM.btnHome, DOM.btnProvince, DOM.btnTerminal].forEach((btn) => {
            if (!btn) return;
            btn.classList.toggle('active', btn === activeBtn);
        });
    }

    function movePathMotionToButton(targetBtn, instant) {
        ensurePathMotionIndicator();
        if (!DOM.pathBar || !pathMotionIndicator || !targetBtn) return;

        const barRect = DOM.pathBar.getBoundingClientRect();
        const btnRect = targetBtn.getBoundingClientRect();
        const indicatorInset = 4;
        const rawX = btnRect.left - barRect.left;
        const x = Math.max(0, rawX + indicatorInset);
        const maxAllowedWidth = Math.max(0, barRect.width - x - indicatorInset);
        const w = Math.max(0, Math.min(btnRect.width - indicatorInset * 2, maxAllowedWidth));

        if (instant) {
            const previousTransition = pathMotionIndicator.style.transition;
            pathMotionIndicator.style.transition = 'none';
            pathMotionIndicator.style.width = `${w}px`;
            pathMotionIndicator.style.transform = `translate(${x}px, -50%)`;
            void pathMotionIndicator.offsetHeight;
            pathMotionIndicator.style.transition = previousTransition;
        } else {
            pathMotionIndicator.style.width = `${w}px`;
            pathMotionIndicator.style.transform = `translate(${x}px, -50%)`;
        }

        if (!pathMotionReady) {
            pathMotionReady = true;
            pathMotionIndicator.classList.add('is-ready');
        }
    }

    function syncPathMotionWithSection(sectionId, instant) {
        const activeBtn = getPathTargetButtonBySectionId(sectionId);
        updatePathButtonsActive(activeBtn);
        movePathMotionToButton(activeBtn, instant);
    }

    function ensureAdsenseGlobal() {
        if (localStorage.getItem('busvas_cookie_consent') !== 'accepted') return;
        const slot = document.getElementById('adsense-global-slot');
        const shouldShow = shouldShowAdsenseForSection();
        setAdsenseZoneVisibility(shouldShow);
        if (!slot || !shouldShow || window.adsenseGlobalInjected) return;

        slot.innerHTML = `
            <ins class="adsbygoogle" style="display:block"
                data-ad-client="ca-pub-9471796670993449"
                data-ad-slot="5253063071"
                data-ad-format="auto"
                data-full-width-responsive="true"></ins>
        `;

        ensureAdsenseScriptLoaded(() => {
            try { (adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { }
        });

        window.adsenseGlobalInjected = true;
    }

    window.addEventListener('busvas:cookie-consent', () => updateAdsenseForSection());
    function updateAdsenseForSection() {
        const shouldShow = shouldShowAdsenseForSection();
        setAdsenseZoneVisibility(shouldShow);
        if (!shouldShow) return;
        ensureAdsenseGlobal();
    }

    function isOutsideTerminalWarningCoop(coop) {
        const coopId = String(coop && coop.id ? coop.id : '').trim().toLowerCase();
        return coopId === 'c-loja-internacional';
    }

    function renderOutsideTerminalBadge() {
        return `<span class="outside-terminal-badge"><i class="fas fa-map-marker-alt outside-terminal-badge__icon" aria-hidden="true"></i><span class="outside-terminal-badge__text">AFUERA del Terminal</span></span>`;
    }

    let adsFeatureReadyPromise = null;
    let viajeroFeatureReadyPromise = null;
    let sidebarVlogFeatureReadyPromise = null;

    function ensureAdsFeatureReady() {
        if (typeof window.renderHomeAd === 'function' && window.adsData) {
            return Promise.resolve(window.adsData);
        }
        if (adsFeatureReadyPromise) {
            return adsFeatureReadyPromise;
        }

        adsFeatureReadyPromise = Promise.resolve(
            typeof window.loadBusvasFeature === 'function' ? window.loadBusvasFeature('ads') : null
        )
            .then(() => {
                if (window.adsData && typeof window.renderHomeAd === 'function') {
                    return window.adsData;
                }
                if (typeof window.loadAds === 'function') {
                    return window.loadAds();
                }
                return null;
            })
            .catch(() => null)
            .finally(() => {
                adsFeatureReadyPromise = null;
            });

        return adsFeatureReadyPromise;
    }

    function ensureViajeroFeatureReady() {
        if (typeof window.renderViajeroForTerminal === 'function' && window.viajerosData) {
            return Promise.resolve(window.viajerosData);
        }
        if (viajeroFeatureReadyPromise) {
            return viajeroFeatureReadyPromise;
        }

        viajeroFeatureReadyPromise = Promise.resolve(
            typeof window.loadBusvasFeature === 'function' ? window.loadBusvasFeature('viajero') : null
        )
            .then(() => {
                if (window.viajerosData && typeof window.renderViajeroForTerminal === 'function') {
                    return window.viajerosData;
                }
                if (typeof window.loadViajero === 'function') {
                    return window.loadViajero();
                }
                return null;
            })
            .catch(() => null)
            .finally(() => {
                viajeroFeatureReadyPromise = null;
            });

        return viajeroFeatureReadyPromise;
    }

    function ensureSidebarVlogFeatureReady() {
        if (typeof window.renderVlogRailForCurrentContext === 'function') {
            return Promise.resolve();
        }
        if (sidebarVlogFeatureReadyPromise) {
            return sidebarVlogFeatureReadyPromise;
        }

        sidebarVlogFeatureReadyPromise = Promise.resolve(
            typeof window.loadBusvasFeature === 'function' ? window.loadBusvasFeature('sidebarVlog') : null
        )
            .then(() => null)
            .catch(() => null)
            .finally(() => {
                sidebarVlogFeatureReadyPromise = null;
            });

        return sidebarVlogFeatureReadyPromise;
    }

    function renderViajeroForCurrentContext(forceLoad = false) {
        const render = () => {
            if (typeof window.renderViajeroForTerminal !== 'function') return;
            window.renderViajeroForTerminal(appData.currentTerminal?.id || null, appData.currentProvince?.id || null);
        };

        if (typeof window.renderViajeroForTerminal === 'function') {
            render();
            return Promise.resolve();
        }

        if (!forceLoad) {
            return Promise.resolve();
        }

        return ensureViajeroFeatureReady().then(() => {
            render();
        }).catch(() => { });
    }

    function syncVlogRailForCurrentContext(forceLoad = false) {
        const render = () => {
            if (typeof window.renderVlogRailForCurrentContext !== 'function') return;
            window.renderVlogRailForCurrentContext();
        };

        if (typeof window.renderVlogRailForCurrentContext === 'function') {
            render();
            return Promise.resolve();
        }

        if (!forceLoad) {
            return Promise.resolve();
        }

        return ensureSidebarVlogFeatureReady().then(() => {
            render();
        }).catch(() => { });
    }

    const GEO_IMAGE_PRELOAD_STATE = {
        started: false,
        seen: new Set()
    };

    function resolveProvinceImg(prov) {
        if (!prov) return getVersionedLocalUrl('/img/provincias/default.png');
        const explicit = String(prov.imagen || '').trim();
        if (explicit) return getVersionedLocalUrl(explicit);
        const provinceId = String(prov.id || '').trim();
        return provinceId ? getVersionedLocalUrl(`/img/provincias/${provinceId}.png`) : getVersionedLocalUrl('/img/provincias/default.png');
    }

    function queueGeoImagePreload(src) {
        const raw = String(src || '').trim();
        if (!raw) return;
        let key = raw;
        try {
            key = new URL(raw, window.location.origin).href;
        } catch (e) { }
        if (GEO_IMAGE_PRELOAD_STATE.seen.has(key)) return;
        GEO_IMAGE_PRELOAD_STATE.seen.add(key);

        const img = new Image();
        img.decoding = 'async';
        img.src = raw;
    }

    function preloadStaticGeoImages(limit = 4) {
        if (GEO_IMAGE_PRELOAD_STATE.started) return;
        GEO_IMAGE_PRELOAD_STATE.started = true;

        const provinces = appData.provincias || [];
        queueGeoImagePreload(getVersionedLocalUrl('/img/provincias/default.png'));
        queueGeoImagePreload(getVersionedLocalUrl('/img/terminales/default.png'));

        provinces.slice(0, Math.max(0, limit)).forEach((prov) => {
            queueGeoImagePreload(resolveProvinceImg(prov));
        });
    }

    function preloadTerminalImagesForProvince(province, limit = 10) {
        const terminals = Array.isArray(province?.terminales) ? province.terminales : [];
        terminals.slice(0, Math.max(0, limit)).forEach((terminal) => {
            queueGeoImagePreload(resolveTerminalImg(terminal));
        });
    }


    // ========== RENDER: PROVINCES ==========
    function renderProvinces() {
        const grid = DOM.provinceGrid;
        if (!grid) return;
        const provinces = appData.provincias || [];
        const provinceFallbackSrc = getVersionedLocalUrl('/img/provincias/default.png');
        grid.innerHTML = provinces.map((prov, idx) => `
            <div class="card card--province" data-province-id="${prov.id}">
                <div class="card-img-container card-img-container--province">
                    <img 
                        src="${resolveProvinceImg(prov)}" 
                        alt="Provincia: ${escapeHtml(prov.nombre || '')}"
                        class="card-img card-img--province"
                        width="160"
                        height="110"
                        loading="${idx < 2 ? 'eager' : 'lazy'}"
                        decoding="async"
                        fetchpriority="${idx === 0 ? 'high' : 'auto'}"
                        onerror="this.onerror=null;this.src='${provinceFallbackSrc}';"
                    >
                </div>
                <div class="card-body">
                    <h3 class="card-title">${escapeHtml(prov.nombre || '')}</h3>
                </div>
            </div>
        `).join('');
        updateAdsenseForSection();
    }

    // ========== SELECT PROVINCE / TERMINALS ==========
    async function selectProvince(prov) {
        // Permite recibir objeto provincia, id string, o incluso un objeto mal formado
        function normalizarId(id) {
            return String(id)
                .normalize('NFD').replace(/[\u0000-\u001F\u0300-\u036f]/g, '')
                .replace(/[^a-zA-Z0-9]/g, '')
                .replace(/^p/, '')
                .toLowerCase();
        }
        function resolveProvinceFromState(id) {
            const normId = normalizarId(id);
            return (appData.provincias || []).find(p => normalizarId(p.id) === normId);
        }
        let provinciaObj = null;
        let idDebug = null;
        if (prov && typeof prov === 'object') {
            // Si el objeto ya es una provincia válida (tiene nombre y terminales), úsalo directamente
            if (
                prov.id &&
                typeof prov.nombre === 'string' &&
                Array.isArray(prov.terminales)
            ) {
                provinciaObj = prov;
                idDebug = prov.id;
            } else if (prov.id) {
                idDebug = prov.id;
                provinciaObj = resolveProvinceFromState(prov.id);
            } else if (prov.dataset && prov.dataset.provinceId) {
                idDebug = prov.dataset.provinceId;
                provinciaObj = resolveProvinceFromState(prov.dataset.provinceId);
            } else {
                // Forzar búsqueda por todos los campos posibles
                for (const key in prov) {
                    if (typeof prov[key] === 'string' && prov[key].startsWith('p-')) {
                        idDebug = prov[key];
                        provinciaObj = resolveProvinceFromState(prov[key]);
                        if (provinciaObj) break;
                    }
                }
            }
        } else if (typeof prov === 'string') {
            idDebug = prov;
            provinciaObj = resolveProvinceFromState(prov);
        }
        if (!provinciaObj) {
            alert('Provincia no encontrada: ' + (idDebug || JSON.stringify(prov)));
            return;
        }
        appData.currentProvince = provinciaObj;
        appData.currentTerminal = null;
        if (DOM.currentProvinceName) DOM.currentProvinceName.textContent = provinciaObj.nombre;
        if (DOM.btnProvince) { DOM.btnProvince.textContent = provinciaObj.nombre; DOM.btnProvince.disabled = false; }
        if (DOM.btnTerminal) { DOM.btnTerminal.disabled = true; DOM.btnTerminal.textContent = 'Terminal'; }
        if (!fullDataLoaded || !Array.isArray(provinciaObj.terminales)) {
            const emptyState = document.getElementById('terminal-empty-state');
            if (DOM.terminalGrid) {
                DOM.terminalGrid.innerHTML = '<div class="empty-state">Cargando terminales...</div>';
            }
            if (emptyState) emptyState.style.display = 'none';
            showSection('terminal');
            try {
                await loadFullData();
                provinciaObj = resolveProvinceFromState(provinciaObj.id || idDebug);
                if (!provinciaObj) throw new Error('province full data missing');
                appData.currentProvince = provinciaObj;
            } catch (e) {
                if (DOM.terminalGrid) {
                    DOM.terminalGrid.innerHTML = '<div class="error">No se pudieron cargar las terminales. Intenta nuevamente.</div>';
                }
                return;
            }
        }
        // Resetear vista de cooperativas a interprovincial por defecto
        const coopGrid = document.getElementById('cooperative-container');
        const urbanoGrid = document.getElementById('urbano-container');
        const btnUrbano = document.getElementById('btn-urbano');
        const btnHoras = document.getElementById('btn-horas');
        const toggleAllBtn = document.getElementById('toggle-all');
        if (coopGrid) coopGrid.style.display = 'grid';
        if (urbanoGrid) urbanoGrid.style.display = 'none';
        if (btnUrbano) {
            btnUrbano.textContent = 'URBANO';
            btnUrbano.dataset.mode = '';
        }
        if (btnHoras) btnHoras.style.display = '';
        if (toggleAllBtn) toggleAllBtn.style.display = '';
        renderTerminals();
        renderViajeroForCurrentContext(true).catch(() => { });
        scheduleAdsRender();
        try { window.renderSidebarVlog && window.renderSidebarVlog(); } catch (e) { }
        showSection('terminal');
        // pushHistory('terminal'); // Centralized in showSection
        window.dispatchEvent(new CustomEvent('busvas:territory',{detail:{level:'province'}}));
    }
    window.selectProvince = selectProvince;

    function resolveTerminalImg(terminal) {
        if (!terminal) return getVersionedLocalUrl('/img/terminales/default.png');
        let raw = (terminal.imagen || '').trim();
        if (!raw) raw = (terminal.id || '').trim();
        if (!raw) return getVersionedLocalUrl('/img/terminales/default.png');
        const hasSlash = raw.includes('/');
        const hasExt = /\.\w{2,4}$/i.test(raw);
        if (!hasSlash && !hasExt) return getVersionedLocalUrl(`/img/terminales/${raw}.png`);
        if (!hasSlash && hasExt) return getVersionedLocalUrl(`/img/terminales/${raw}`);
        return getVersionedLocalUrl(raw);
    }

    function renderTerminals() {
        const grid = DOM.terminalGrid;
        if (!grid) return;
        grid.innerHTML = '';
        const terminals = appData.currentProvince?.terminales || [];
        const emptyState = document.getElementById('terminal-empty-state');
        if (!terminals.length) {
            if (emptyState) emptyState.style.display = 'block';
            scheduleAdsRender();
            return;
        }
        if (emptyState) emptyState.style.display = 'none';
        const terminalFallbackSrc = getVersionedLocalUrl('/img/terminales/default.png');
        terminals.forEach(terminal => {
            const imgSrc = resolveTerminalImg(terminal);
            // Nuevo: bloque de ubicación
            const locationHTML = terminal.ubicacion
                ? `<div class="terminal-location">
                        <a href="${escapeHtml(terminal.ubicacion)}" target="_blank" rel="noopener" title="Ubicación en Google Maps">
                            <i class="fas fa-map-marker-alt location-icon"></i> Ubicación
                        </a>
                   </div>`
                : '';
            const el = document.createElement('div');
            el.className = 'card card--terminal';
            el.dataset.terminalId = terminal.id;
            el.innerHTML = `
                <div class="card-img-container card-img-container--terminal">
                    <img
                        src="${imgSrc}"
                        alt="Terminal: ${escapeHtml(terminal.nombre || '')}"
                        class="card-img card-img--terminal"
                        width="160"
                        height="110"
                        loading="lazy"
                        onerror="this.onerror=null;this.src='${terminalFallbackSrc}';"
                    >
                </div>
                <div class="card-body">
                    <h3 class="card-title">${escapeHtml(terminal.nombre || '')}</h3>
                    ${locationHTML}
                    <p class="card-meta">${escapeHtml(terminal.ciudad || '')}</p>
                </div>
            `;
            grid.appendChild(el);
        });
        // Animación shake/titilado para captar atención, repite cada 3 segundos
        // Limpia cualquier intervalo anterior antes de crear uno nuevo
        if (window._terminalShakeInterval) {
            clearInterval(window._terminalShakeInterval);
            window._terminalShakeInterval = null;
        }
        const doShake = () => {
            const cards = grid.querySelectorAll('.card--terminal');
            cards.forEach(card => {
                card.classList.add('shake-highlight');
                setTimeout(() => card.classList.remove('shake-highlight'), 1300);
            });
        };
        setTimeout(doShake, 350);
        window._terminalShakeInterval = setInterval(doShake, 3000);
        // Hook global para limpiar el intervalo al salir de la sección de terminales
        if (!window._terminalShakeCleanup) {
            window._terminalShakeCleanup = () => {
                if (window._terminalShakeInterval) {
                    clearInterval(window._terminalShakeInterval);
                    window._terminalShakeInterval = null;
                }
            };
            const origShowSection = window.showSection;
            window.showSection = function(sec) {
                if (typeof window._terminalShakeCleanup === 'function') window._terminalShakeCleanup();
                if (origShowSection) return origShowSection.apply(this, arguments);
            };
        }
        scheduleAdsRender();
    }
    window.renderTerminals = renderTerminals;

    function selectTerminal(t) {
        if (!t) return;
        appData.currentTerminal = t;
        // Solo el nombre, sin "Terminal"
        if (DOM.currentTerminalName) DOM.currentTerminalName.textContent = t.nombre;
        if (DOM.btnTerminal) { DOM.btnTerminal.textContent = t.nombre; DOM.btnTerminal.disabled = false; }
        // Mostrar/ocultar BTN BUS URBANO según si hay rutas urbanas para la provincia y terminal
        const urbanoBtn = DOM.urbanoBtn;
        let showUrbano = false;
        if (window.urbanoData && Array.isArray(window.urbanoData.provincias)) {
            const provId = appData.currentProvince?.id;
            const termId = t.id;
            const prov = window.urbanoData.provincias.find(p => p.id === provId);
            if (prov && Array.isArray(prov.ciudades)) {
                const ciudad = prov.ciudades.find(c => c.id === termId);
                if (ciudad && Array.isArray(ciudad.rutas) && ciudad.rutas.length > 0) {
                    showUrbano = true;
                }
            }
        }
        if (urbanoBtn) urbanoBtn.style.display = showUrbano ? '' : 'none';
        renderCooperatives();
        scheduleAdsRender();
        showSection('cooperative');
        // pushHistory('cooperative'); // Centralized in showSection
        window.dispatchEvent(new CustomEvent('busvas:territory',{detail:{level:'terminal'}}));
    }
    window.selectTerminal = selectTerminal;

    // ========== RENDER: COOPERATIVAS ==========
    function renderCooperatives() {
        const container = DOM.cooperativeContainer;
        if (!container) return;
        container.innerHTML = '';
        const emptyState = document.getElementById('cooperative-empty-state');
        // Reset vista por horas al cambiar de terminal
        const scheduleContainer = document.getElementById('schedule-view');
        if (scheduleContainer) {
            scheduleContainer.classList.remove('schedule-view--visible');
            scheduleContainer.innerHTML = '';
        }
        if (DOM.hoursBtn) DOM.hoursBtn.classList.remove('hours-view-btn--active');
        scheduleViewActive = false;
        const terminal = appData.currentTerminal;
        if (!terminal || !Array.isArray(terminal.cooperativas)) {
            if (emptyState) {
                emptyState.textContent = 'Selecciona un terminal para ver rutas disponibles.';
                emptyState.style.display = 'block';
            }
            return;
        }
        if (!terminal.cooperativas.length) {
            if (emptyState) {
                emptyState.textContent = 'No hay cooperativas disponibles en este terminal.';
                emptyState.style.display = 'block';
            }
            return;
        }
        if (emptyState) emptyState.style.display = 'none';
        terminal.cooperativas.forEach((coop, idx) => {
            // Combinar datos: data.json (coop) y coop.json (coopGeneral)
            const coopGeneral = appData.cooperativas[coop.id] || {};
            // Prioridad: data.json > coop.json > vacío
            const mergedCoop = Object.assign({}, coopGeneral, coop);
            const logoId = coop.id || 'default';
            const logoSrc = getVersionedLocalUrl('/img/coop/default.png');
            const coopFallbackSrc = getVersionedLocalUrl('/img/coop/default.png');
            const verificadoHTML = '<span class="route-reference-label">Horario referencial — confirme en el terminal</span>';
            const hasUbicacion = mergedCoop.ubicacion && mergedCoop.ubicacion.trim() !== '';
            const isOutsideTerminalCoop = isOutsideTerminalWarningCoop(mergedCoop);
            const card = document.createElement('div');
            card.className = `cooperative-card${isOutsideTerminalCoop ? ' cooperative-card--outside-terminal' : ''}`;
            card.innerHTML = `
                <div class="coop-header" data-index="${idx}">
                    <img src="${logoSrc}" alt="${escapeHtml(mergedCoop.nombre || 'Cooperativa')}" class="coop-logo"
                         width="50" height="50"
                         onerror="this.onerror=null;this.src='${coopFallbackSrc}'">
                    <div class="coop-info">
                        <h3>${escapeHtml(mergedCoop.nombre || 'Cooperativa')}</h3>
                        <div class="coop-rating-row">
                            <div>
                              ${verificadoHTML}
                            </div>
                            ${hasUbicacion ? `<button class="location-btn${isOutsideTerminalCoop ? ' location-btn--outside-terminal' : ''}" type="button" data-ubicacion="${escapeHtml(mergedCoop.ubicacion)}" ${idx === 0 ? '' : 'style=\"display:none;\"'} title="${isOutsideTerminalCoop ? 'Cooperativa ubicada afuera del terminal' : 'Ver ubicación en el mapa'}">
                                ${isOutsideTerminalCoop ? renderOutsideTerminalBadge() : '<i class="fas fa-map-marker-alt location-icon"></i>'}
                            </button>` : ''}
                            <button class="info-btn" type="button" aria-expanded="false" aria-label="Información y contactos de ${escapeHtml(mergedCoop.nombre || 'la cooperativa')}" ${idx === 0 ? '' : 'style=\"display:none;\"'}>
                                <i class="fas fa-info-circle info-icon"></i>
                            </button>
                        </div>
                    </div>
                    <button class="accordion-toggle" aria-expanded="${idx === 0}">${idx === 0 ? '−' : '+'}</button>
                </div>
                <div class="info-container">
                    ${buildInfoHTML(mergedCoop, mergedCoop)}
                </div>
                <div class="coop-body${idx === 0 ? ' open' : ''}">
                    ${renderRoutes(mergedCoop.rutas || [], mergedCoop.nombre, terminal.nombre)}
                </div>
            `;
            container.appendChild(card);
        });
        addTooltipEventsToContainer(container);
        setupAccordionEvents();
        attachTimeClickHandlers(container);
        attachInfoBtnEvents(container);
        attachLocationBtnEvents(container);
        attachCopyPhoneEvents(container);
        attachLinkEvents(container);
        highlightNextDepartures();
        updateToggleAllButton();
        try { window.renderCooperativeAd && window.renderCooperativeAd(); } catch (e) { }
        scheduleAdsRender();
        renderViajeroForCurrentContext(true).catch(() => { });
    }
    window.renderCooperatives = renderCooperatives;

    function buildInfoHTML(coop, coopGeneral) {
        let html = '';
        const isOutsideTerminalCoop = isOutsideTerminalWarningCoop(coop);
        function renderPhone(label, numero, iconClass) {
            if (!numero || (Array.isArray(numero) && numero.length === 0)) return '';
            const numbers = Array.isArray(numero) ? numero : [numero];
            return numbers.map((num, idx) => {
                const displayLabel = numbers.length > 1 ? `${label} ${idx + 1}` : label;
                if (isMobile) {
                    return `<div class="info-row"><i class="${iconClass}"></i> <strong>${displayLabel}:</strong> <a class="safe-link" data-url="tel:${num}" style="cursor: pointer; color: var(--primary); text-decoration: underline;">${num}</a></div>`;
                } else {
                    return `<div class="info-row"><i class="${iconClass}"></i> <strong>${displayLabel}:</strong> <span class="phone-display" data-phone="${num}" style="cursor: pointer; color: var(--primary); text-decoration: underline;">${num}</span></div>`;
                }
            }).join('');
        }
        html += renderPhone('Gerencia', coopGeneral.telefono_gerencia, 'fas fa-phone');
        html += renderPhone('Boletería', coop.telefonos?.boleteria, 'fas fa-ticket-alt');
        html += renderPhone('Encomiendas', coop.telefonos?.encomiendas, 'fas fa-box');

        const horarioAtencion = (() => {
            const directo = coop.horario_atencion;
            if (directo != null && directo !== '') return directo;
            return coopGeneral.horario_atencion;
        })();

        if (horarioAtencion && (typeof horarioAtencion !== 'string' || horarioAtencion.trim() !== '')) {
            const horarios = Array.isArray(horarioAtencion) ? horarioAtencion : [horarioAtencion];
            const horarioTexto = horarios
                .map(item => typeof item === 'string' ? escapeHtml(item) : escapeHtml(String(item)))
                .join(' · ');
            if (horarioTexto) {
                html += `<div class="info-row"><i class="fas fa-clock"></i> <strong>Horario de atención:</strong> <span>${horarioTexto}</span></div>`;
            }
        }

        if (isOutsideTerminalCoop) {
            html += `<div class="info-outside-terminal-alert">${renderOutsideTerminalBadge()}</div>`;
        }

        // Agregar ubicación si existe
        if (coop.ubicacion && coop.ubicacion.trim() !== '') {
            html += `<div class="info-row${isOutsideTerminalCoop ? ' info-row--outside-terminal' : ''}"><i class="fas fa-map-marker-alt"></i> <strong>Ubicación:</strong> <a class="safe-link" data-url="${coop.ubicacion}" data-target="_blank" rel="noopener noreferrer" title="Ver ubicación en Google Maps" style="cursor: pointer; color: var(--primary); text-decoration: underline;">${isOutsideTerminalCoop ? 'Ver mapa de acceso' : 'Fuera del Terminal - Ver mapa'}</a></div>`;
        }
        if (coopGeneral.redes) {
            const redesMap = {
                facebook: { icon: 'fab fa-facebook', label: 'Facebook' },
                instagram: { icon: 'fab fa-instagram', label: 'Instagram' },
                web: { icon: 'fas fa-globe', label: 'Sitio Web' },
                youtube: { icon: 'fab fa-youtube', label: 'YouTube' },

            };
            html += '<div class="info-row redes">';
            Object.keys(coopGeneral.redes).forEach(key => {
                if (redesMap[key]) {
                    html += `<a class="safe-link" data-url="${coopGeneral.redes[key]}" data-target="_blank" rel="noopener noreferrer" title="${redesMap[key].label}" style="margin: 0 5px; color: #007bff; text-decoration: none;"><i class="${redesMap[key].icon}"></i></a>`;
                }
            });
            html += '</div>';
        }
        if (coopGeneral.servicios && Array.isArray(coopGeneral.servicios) && coopGeneral.servicios.length > 0) {
            html += `<div class="info-row"><strong>Servicios:</strong> ${coopGeneral.servicios.join(', ')}</div>`;
        }
        // ...existing code...
        return html;
    }
        // ========== GRID CLICK DELEGATION ==========
        function attachProvinceClicks() {
            if (!DOM.provinceGrid) return;
            if (DOM.provinceGrid._provinceDelegated) return;
            DOM.provinceGrid.addEventListener('click', (e) => {
                const card = e.target.closest('.card--province[data-province-id]');
                if (!card) return;
                const id = card.dataset.provinceId;
                const prov = (appData.provincias || []).find(p => String(p.id) === String(id));
                if (!prov) return;
                playSound('pum');
                selectProvince(prov);
            });
            DOM.provinceGrid._provinceDelegated = true;
        }

        function attachTerminalClicks() {
            if (!DOM.terminalGrid) return;
            if (DOM.terminalGrid._terminalDelegated) return;
            DOM.terminalGrid.addEventListener('click', (e) => {
                const card = e.target.closest('.card--terminal[data-terminal-id]');
                if (!card) return;
                const id = card.dataset.terminalId;
                const province = appData.currentProvince;
                const term = province?.terminales?.find(t => String(t.id) === String(id));
                if (!term) return;
                preloadTerminalImagesForProvince(province);
                if(typeof window.sincronizarSeleccionProvincia==='function')window.sincronizarSeleccionProvincia(province.id);
                playSound('pum');
                selectTerminal(term);
            });
            DOM.terminalGrid._terminalDelegated = true;
        }

        // ========== TOOLTIP HELPERS ==========
        function addTooltipEventsToContainer(container) {
            if (!container) return;
            const icons = container.querySelectorAll('.info-icon');
            icons.forEach(icon => {
                icon.addEventListener('mouseenter', (e) => {
                    const info = icon.getAttribute('title') || '';
                    showTooltip(info, e.pageX, e.pageY);
                });
                icon.addEventListener('mouseleave', () => {
                    hideTooltip();
                });
                icon.addEventListener('click', (e) => {
                    e.preventDefault();
                    const info = icon.getAttribute('title') || '';
                    showTooltip(info, e.pageX, e.pageY);
                });
            });
        }
        function showTooltip(content, x, y) {
            if (!DOM.tooltip) return;
            DOM.tooltip.textContent = content;
            DOM.tooltip.style.left = `${x + 10}px`;
            DOM.tooltip.style.top = `${y + 10}px`;
            DOM.tooltip.style.display = 'block';
        }
        function hideTooltip() {
            const t = DOM.tooltip;
            if (!t) return;
            t.style.display = 'none';
        }
        window.addTooltipEvents = addTooltipEventsToContainer;

        // ========== ACCORDION ==========
        function setupAccordionEvents() {
            const container = DOM.cooperativeContainer;
            if (!container) return;

            container.querySelectorAll('.cooperative-card').forEach(card => {
                const header = card.querySelector('.coop-header');
                const toggleBtn = card.querySelector('.accordion-toggle');
                const body = card.querySelector('.coop-body');
                const infoBtn = card.querySelector('.info-btn');
                const locationBtn = card.querySelector('.location-btn');
                const infoContainer = card.querySelector('.info-container');

                if (!header || !toggleBtn || !body) return;

                // Inicializa acordeón abierto/cerrado
                if (body.classList.contains('open')) {
                    toggleBtn.setAttribute('aria-expanded', 'true');
                    toggleBtn.innerHTML = '−';
                    if (infoBtn) infoBtn.style.display = 'flex';
                    if (locationBtn) locationBtn.style.display = 'flex';
                } else {
                    toggleBtn.setAttribute('aria-expanded', 'false');
                    toggleBtn.innerHTML = '+';
                    if (infoBtn) infoBtn.style.display = 'none';
                    if (locationBtn) locationBtn.style.display = 'none';
                }

                // Toggle acordeón
                const toggleAccordion = () => {
                    const isOpen = body.classList.contains('open');
                    body.classList.toggle('open', !isOpen);
                    toggleBtn.setAttribute('aria-expanded', (!isOpen).toString());
                    toggleBtn.innerHTML = !isOpen ? '−' : '+';
                    if (infoBtn) infoBtn.style.display = !isOpen ? 'flex' : 'none';
                    if (locationBtn) locationBtn.style.display = !isOpen ? 'flex' : 'none';
                    // Cierra info-modal si se cierra el acordeón
                    if (isOpen && infoContainer) {
                        infoContainer.classList.remove('active');
                        if (infoBtn) infoBtn.setAttribute('aria-expanded','false');
                    }
                    // Sonido acordeón
                    playSound(!isOpen ? 'tac' : 'tic');
                };

                // Botón acordeón
                toggleBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    toggleAccordion();
                    updateToggleAllButton();
                });

                // Header (excepto botones internos)
                header.addEventListener('click', (e) => {
                    if (e.target.closest('.info-btn, .location-btn, .accordion-toggle')) return;
                    toggleAccordion();
                    updateToggleAllButton();
                });
            });
            updateToggleButtonState();
        }
        window.setupAccordionEvents = setupAccordionEvents;

        function updateToggleButtonState() {
            const container = DOM.cooperativeContainer;
            if (!container) return;
            container.querySelectorAll('.coop-header').forEach(h => {
                const body = h.nextElementSibling.nextElementSibling; // info-container + coop-body
                const tb = h.querySelector('.accordion-toggle');
                if (!tb || !body) return;
                const open = body.classList.contains('open');
                tb.setAttribute('aria-expanded', open.toString());
                tb.innerHTML = open ? '−' : '+';
            });
        }
        window.updateToggleButtonState = updateToggleButtonState;

        function toggleAllAccordions() {
            const container = DOM.cooperativeContainer;
            if (!container) return;
            const cards = container.querySelectorAll('.cooperative-card');
            if (cards.length === 0) return;
            const anyClosed = Array.from(cards).some(card => {
                const body = card.querySelector('.coop-body');
                return !body || !body.classList.contains('open');
            });
            cards.forEach(card => {
                const body = card.querySelector('.coop-body');
                const infoBtn = card.querySelector('.info-btn');
                const locationBtn = card.querySelector('.location-btn');
                const infoContainer = card.querySelector('.info-container');
                if (body) {
                    body.classList.toggle('open', anyClosed);
                }
                if (infoBtn) {
                    infoBtn.style.display = anyClosed ? 'flex' : 'none';
                }
                if (locationBtn) {
                    locationBtn.style.display = anyClosed ? 'flex' : 'none';
                }
                if (!anyClosed && infoContainer) {
                    infoContainer.classList.remove('active');
                        if (infoBtn) infoBtn.setAttribute('aria-expanded','false');
                }
            });
            updateToggleButtonState();
            updateToggleAllButton();
        }
        window.toggleAllAccordions = toggleAllAccordions;

        function updateToggleAllButton() {
            const btn = DOM.toggleAllBtn;
            if (!btn) return;
            const container = DOM.cooperativeContainer;
            if (!container) {
                btn.textContent = '+'; // Por defecto si no hay container
                return;
            }
            const bodies = container.querySelectorAll('.coop-body');
            if (bodies.length === 0) {
                btn.textContent = '+'; // Por defecto si no hay acordeones
                return;
            }
            const allOpen = Array.from(bodies).every(b => b.classList.contains('open'));
            btn.textContent = allOpen ? '-' : '+';
        }

        // ========== FAVORITES BRIDGE ==========
        function addFavoriteRoute(route) {
            const r = route && typeof route === 'object' ? route : {};
            if (typeof window.addFavoriteRouteImpl === 'function') {
                try { return window.addFavoriteRouteImpl(r); } catch (e) { }
            }
            if (typeof window.loadBusvasFeature === 'function') {
                window.loadBusvasFeature('favorites')
                    .then(() => {
                        if (typeof window.addFavoriteRouteImpl === 'function') {
                            window.addFavoriteRouteImpl(r);
                        }
                        if (typeof window.showFavoritesModal === 'function') {
                            window.showFavoritesModal();
                        }
                    })
                    .catch(() => {
                        try { window.dispatchEvent(new CustomEvent('favorite:add', { detail: r })); } catch (e) { }
                        try { window.dispatchEvent(new Event('favorite:open')); } catch (e) { }
                    });
                return;
            }
            try { window.dispatchEvent(new CustomEvent('favorite:add', { detail: r })); } catch (e) { }
            if (typeof window.showFavoritesModal === 'function') {
                try { window.showFavoritesModal(); } catch (e) { }
            } else {
                try { window.dispatchEvent(new Event('favorite:open')); } catch (e) { }
            }
        }
        window.addFavoriteRoute = addFavoriteRoute;

        function attachTimeClickHandlers(container) {
            if (!container) return;
            container.querySelectorAll('.time').forEach(el => {
                try { el.removeEventListener('click', el._timeHandler); } catch (e) { }
                const handler = function () {
                    playSound('pum');
                    const routeEl = el.closest('.route');
                    const horarios = routeEl
                        ? Array.from(routeEl.querySelectorAll('.time')).map(timeNode => timeNode.dataset.hora || timeNode.getAttribute('data-hora') || timeNode.textContent || '').map(item => String(item || '').trim()).filter(Boolean)
                        : [];
                    const fav = {
                        coop: el.dataset.coop || el.getAttribute('data-coop') || '',
                        origen: el.dataset.origen || el.getAttribute('data-origen') || '',
                        destino: el.dataset.destino || el.getAttribute('data-destino') || '',
                        hora: el.dataset.hora || el.getAttribute('data-hora') || '',
                        precio: el.dataset.precio || el.getAttribute('data-precio') || '',
                        horarios: horarios
                    };
                    addFavoriteRoute(fav);
                    if (typeof window.showFavoritesModal === 'function') {
                        window.showFavoritesModal();
                    }
                };
                el.setAttribute('role','button');el.tabIndex=0;
                el.setAttribute('aria-label','Guardar salida de '+(el.dataset.origen||'')+' a '+(el.dataset.destino||'')+' a las '+(el.dataset.hora||el.textContent));
                el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();handler();}};
                el.addEventListener('click', handler);
                el._timeHandler = handler;
            });
        }

        // ========== PRÓXIMA SALIDA ==========
        function parseTimeToMinutes(str) {
            if (!str) return null;
            const s = String(str).trim().toLowerCase();
            if (!s) return null;
            const m = s.match(/(\d{1,2})(?:[:h](\d{2}))?\s*(am|pm)?/);
            if (!m) return null;
            let h = parseInt(m[1], 10);
            let min = m[2] ? parseInt(m[2], 10) : 0;
            const ap = m[3];
            if (ap === 'pm' && h < 12) h += 12;
            if (ap === 'am' && h === 12) h = 0;
            if (h < 0 || h > 23 || min < 0 || min > 59) return null;
            return h * 60 + min;
        }

        function highlightNextDepartures() {
            const now = new Date();
            const nowMinutes = now.getHours() * 60 + now.getMinutes();
            const routes = document.querySelectorAll('.route');
            routes.forEach(route => {
                let bestEl = null;
                let bestDelta = Infinity;
                const times = route.querySelectorAll('.time');
                times.forEach(t => {
                    t.classList.remove('next-departure');
                    const text = t.textContent || '';
                    const mins = parseTimeToMinutes(text);
                    if (mins == null) return;
                    let delta = mins - nowMinutes;
                    if (delta < 0) delta += 24 * 60; // considerar siguiente día
                    if (delta < bestDelta) {
                        bestDelta = delta;
                        bestEl = t;
                    }
                });
                if (bestEl) {
                    bestEl.classList.add('next-departure');
                    if (!bestEl.title) {
                        bestEl.title = 'Próxima salida estimada';
                    }
                }
            });
        }

        // ========== VISTA "POR HORAS" ==========

        // Obtiene el nombre que se debe mostrar en la vista por horas,
        // reutilizando el mismo criterio de enmascarado que usa MODIF
        // (respeta permisos y el estado ACTIVE).
        function getScheduleDisplayCoopNameFromTimeEl(el, fallbackName) {
            const rawName = (fallbackName || '').trim();
            try {
                const card = el.closest('.cooperative-card');
                if (!card || !appData.currentTerminal || !Array.isArray(appData.currentTerminal.cooperativas)) {
                    return rawName;
                }

                const allCards = document.querySelectorAll('.cooperative-card');
                const cardIndex = Array.from(allCards).indexOf(card);
                if (cardIndex < 0) return rawName;

                const coopEntry = appData.currentTerminal.cooperativas[cardIndex];
                if (!coopEntry || !coopEntry.id) return rawName;

                const coopData = (appData.cooperativas || {})[coopEntry.id] || {};

                // Si MODIF no está disponible, usar nombre real desde coop.json si existe
                if (!window.MODIF || !window.MODIF.config) {
                    return (coopData.nombre || rawName);
                }

                // Si el sistema MODIF no está activo, mostrar nombre real
                if (!window.MODIF.config.ACTIVE) {
                    return (coopData.nombre || rawName);
                }

                // Si la cooperativa tiene permiso explícito, mostrar nombre real
                if (coopData.permiso === true || coopData.permiso === 'true') {
                    return (coopData.nombre || rawName);
                }

                // Usar el mismo algoritmo público de MODIF para obtener el nombre enmascarado
                if (typeof window.MODIF.getCooperativeName === 'function') {
                    const masked = window.MODIF.getCooperativeName(coopEntry.id, coopData);
                    return (masked || rawName);
                }

                // Fallback: si existe el h3 ya enmascarado en la tarjeta, usar ese texto
                const h3 = card.querySelector('.coop-info h3');
                if (h3 && h3.textContent) {
                    return h3.textContent.trim();
                }

                return rawName;
            } catch (e) {
                return rawName;
            }
        }

        function buildFlatScheduleData() {
            const terminalNombre = appData.currentTerminal?.ciudad || appData.currentTerminal?.nombre || '';
            const list = [];
            const timeEls = document.querySelectorAll('#cooperative-container .cooperative-card .time');
            timeEls.forEach((el) => {
                const coopRaw = el.dataset.coop || el.getAttribute('data-coop') || '';
                const coop = getScheduleDisplayCoopNameFromTimeEl(el, coopRaw);
                const origen = el.dataset.origen || el.getAttribute('data-origen') || terminalNombre;
                const destino = el.dataset.destino || el.getAttribute('data-destino') || '';
                const horaText = el.dataset.hora || el.getAttribute('data-hora') || el.textContent || '';
                const mins = parseTimeToMinutes(horaText);
                if (mins == null) return;
                list.push({ coop, origen, destino, horaText, mins, el });
            });
            list.sort((a, b) => a.mins - b.mins);
            return list;
        }

        let scheduleUserScrolled = false;

        function renderScheduleView() {
            const section = document.getElementById('cooperative-section');
            if (!section || !DOM.cooperativeContainer) return;

            let container = document.getElementById('schedule-view');
            if (!container) {
                container = document.createElement('div');
                container.id = 'schedule-view';
                container.className = 'schedule-view';
                section.insertBefore(container, DOM.cooperativeContainer);
            }

            const allData = buildFlatScheduleData();
            const now = new Date();
            const nowMinutes = now.getHours() * 60 + now.getMinutes();
            const WINDOW_FUTURE = 12 * 60; // 12 horas hacia adelante (ventana móvil)
            const MINUTES_PER_DAY = 24 * 60;

            const data = [];
            allData.forEach(d => {
                // Diferencia hacia adelante en un reloj de 24h (para cruzar medianoche)
                let delta = (d.mins - nowMinutes + MINUTES_PER_DAY) % MINUTES_PER_DAY;
                // Nos quedamos solo con las salidas dentro de las próximas 12 horas
                if (delta > WINDOW_FUTURE) return;
                d.delta = delta; // 0..720 minutos en el futuro
                data.push(d);
            });

            // Ordenar por proximidad real (delta), no solo por hora del día
            data.sort((a, b) => (a.delta || 0) - (b.delta || 0));

            if (!data.length) {
                container.innerHTML = '<div class="schedule-empty">No hay horarios en las próximas 12 horas.</div>';
                return container;
            }

            // Identificar la siguiente salida (delta >= 0 mínima)
            let bestNextIndex = -1;
            let bestNextDelta = Infinity;
            data.forEach((d, idx) => {
                if (d.delta != null && d.delta >= 0 && d.delta < bestNextDelta) {
                    bestNextDelta = d.delta;
                    bestNextIndex = idx;
                }
            });

            // Primer índice visible: ya que filtramos (< -2), siempre comenzamos en 0
            const firstVisibleIndex = 0;

            const headerHtml = `
            <div class="schedule-title">Próximas 12 horas (ordenadas desde ahora)</div>
            <div class="schedule-header-row">
                <span>Cooperativa</span>
                <span>Origen</span>
                <span>Destino</span>
                <span>Hora</span>
            </div>
        `;

            let bodyHtml = '<div class="schedule-body">';
            data.forEach((d, idx) => {
                const isPast = false; // ya no mostramos horarios pasados en esta vista
                const isSoon = d.delta <= 60; // próximas salidas en la próxima hora
                const isNext = idx === bestNextIndex;
                let rowClass = 'schedule-row';
                if (isPast) rowClass += ' schedule-row--past';
                if (isSoon) rowClass += ' schedule-row--soon';
                if (isNext) rowClass += ' schedule-row--next';

                bodyHtml += `
                <button type="button" class="${rowClass}" data-idx="${idx}">
                    <span class="schedule-coop">${escapeHtml(d.coop || '')}</span>
                    <span class="schedule-origin">${escapeHtml(d.origen || '')}</span>
                    <span class="schedule-dest">${escapeHtml(d.destino || '')}</span>
                    <span class="time schedule-time">${escapeHtml(d.horaText || '')}</span>
                </button>
            `;
            });
            bodyHtml += '</div>';

            container.innerHTML = headerHtml + bodyHtml;

            const bodyEl = container.querySelector('.schedule-body');
            const rows = bodyEl ? Array.from(bodyEl.querySelectorAll('.schedule-row')) : [];

            // Filas alternadas solo sobre las próximas salidas (soon/next)
            rows.forEach(row => {
                row.classList.remove('schedule-row-alt-a', 'schedule-row-alt-b');
            });
            const upcomingRows = rows.filter(r =>
                r.classList.contains('schedule-row--soon') ||
                r.classList.contains('schedule-row--next')
            );
            upcomingRows.forEach((row, idx) => {
                if (idx % 2 === 0) {
                    row.classList.add('schedule-row-alt-a');
                } else {
                    row.classList.add('schedule-row-alt-b');
                }
            });

            // Marcar si el usuario hace scroll manual
            if (bodyEl && !bodyEl._scheduleScrollAttached) {
                bodyEl.addEventListener('scroll', () => {
                    scheduleUserScrolled = true;
                });
                bodyEl._scheduleScrollAttached = true;
            }

            // Click en horario individual: sobreponer color naranja solo al horario clickeado
            rows.forEach((row) => {
                row.querySelectorAll('.time').forEach(timeEl => {
                    timeEl.addEventListener('click', (ev) => {
                        ev.stopPropagation();
                        // Quitar selección previa
                        document.querySelectorAll('.time.selected-time').forEach(t => t.classList.remove('selected-time'));
                        // Quitar azul si existe
                        timeEl.classList.remove('search-highlight-time');
                        timeEl.classList.add('selected-time');
                    });
                });
                row.addEventListener('click', () => {
                    const idx = Number(row.dataset.idx);
                    const item = data[idx];
                    if (!item || !item.el) return;
                    try {
                        const coopCard = item.el.closest('.cooperative-card');
                        if (coopCard) {
                            openCoopAccordion(coopCard);
                            scrollMainToElement(coopCard);
                            setTimeout(() => {
                                try { item.el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { }
                            }, 250);
                        }
                    } catch (e) { }
                });
            });

            // Desplazar automáticamente hacia los horarios que están por salir,
            // solo si el usuario aún no ha hecho scroll manual.
            if (bodyEl && !scheduleUserScrolled && rows.length) {
                const targetRow = rows[firstVisibleIndex] || rows[0];
                const rowTop = targetRow.offsetTop - bodyEl.offsetTop;
                const desired = rowTop; // dejar la primera salida "próxima" al inicio de la lista
                const maxScroll = Math.max(0, bodyEl.scrollHeight - bodyEl.clientHeight);
                bodyEl.scrollTop = Math.min(Math.max(0, desired), maxScroll);
            }

            // Animación fila por fila con un glow sutil
            if (rows.length) {
                startScheduleRowAnimation(rows);
            }

            return container;
        }

        let scheduleViewActive = false;
        let scheduleViewInterval = null;
        let scheduleRowAnimInterval = null;

        function startScheduleRowAnimation(rows) {
            if (scheduleRowAnimInterval) {
                clearInterval(scheduleRowAnimInterval);
                scheduleRowAnimInterval = null;
            }

            const allRows = Array.isArray(rows) ? rows.slice() : [];
            // Solo animar filas que están marcadas como próximas (soon/next)
            const localRows = allRows.filter(r =>
                r.classList.contains('schedule-row--soon') ||
                r.classList.contains('schedule-row--next')
            );
            if (!localRows.length) return;

            // Limpiar cualquier glow previo
            localRows.forEach(r => r.classList.remove('schedule-row-glow'));

            let idx = 0;
            scheduleRowAnimInterval = setInterval(() => {
                // Si la vista ya no está activa, detenemos la animación
                if (!scheduleViewActive || !localRows.length) {
                    clearInterval(scheduleRowAnimInterval);
                    scheduleRowAnimInterval = null;
                    return;
                }

                localRows.forEach(r => r.classList.remove('schedule-row-glow'));

                const row = localRows[idx % localRows.length];
                if (row) {
                    row.classList.add('schedule-row-glow');
                }

                idx += 1;
            }, 1400);
        }

        function toggleScheduleView() {
            const btn = DOM.hoursBtn;
            const container = renderScheduleView();
            if (!container) return;

            scheduleViewActive = !scheduleViewActive;

            if (scheduleViewActive) {
                scheduleUserScrolled = false;
                container.classList.add('schedule-view--visible');
                if (btn) btn.classList.add('hours-view-btn--active');

                // Actualizar automáticamente cada minuto para que los buses vayan "subiendo" solos,
                // con una pequeña animación suave en la lista
                if (scheduleViewInterval) clearInterval(scheduleViewInterval);
                scheduleViewInterval = setInterval(() => {
                    if (!scheduleViewActive) return;
                    const c = renderScheduleView();
                    if (c && !c.classList.contains('schedule-view--visible')) {
                        c.classList.add('schedule-view--visible');
                    }
                    const bodyEl = c && c.querySelector('.schedule-body');
                    if (bodyEl) {
                        bodyEl.classList.remove('schedule-body-tick');
                        void bodyEl.offsetHeight; // forzar reflow
                        bodyEl.classList.add('schedule-body-tick');
                        setTimeout(() => {
                            bodyEl.classList.remove('schedule-body-tick');
                        }, 300);
                    }
                }, 60000);
            } else {
                container.classList.remove('schedule-view--visible');
                if (btn) btn.classList.remove('hours-view-btn--active');
                if (scheduleViewInterval) {
                    clearInterval(scheduleViewInterval);
                    scheduleViewInterval = null;
                }
                if (scheduleRowAnimInterval) {
                    clearInterval(scheduleRowAnimInterval);
                    scheduleRowAnimInterval = null;
                }
            }
        }

        // ========== NAV / EVENTS ==========
        function showSection(name, fromBack = false) {
            // ...existing code...
                // Manejo de historial SPA propio
                if (!fromBack) {
                    const last = spaHistory[spaHistory.length - 1];
                    if (last !== name) {
                        spaHistory.push(name);
                    }
                }
            const map = {
                home: 'home-section',
                province: 'terminal-section',
                provincia: 'terminal-section',
                terminal: 'terminal-section',
                terminals: 'terminal-section',
                cooperative: 'cooperative-section',
                cooperativa: 'cooperative-section',
                taxivas: 'taxivas-section'
            };
            const targetId = map[name] || 'home-section';

            if (targetId === 'home-section') {
                ensureHomeListView();
                // Resetear vista de cooperativas a interprovincial por defecto
                const coopGrid = document.getElementById('cooperative-container');
                const urbanoGrid = document.getElementById('urbano-container');
                const btnUrbano = document.getElementById('btn-urbano');
                const btnHoras = document.getElementById('btn-horas');
                const toggleAllBtn = document.getElementById('toggle-all');
                if (coopGrid) coopGrid.style.display = 'grid';
                if (urbanoGrid) urbanoGrid.style.display = 'none';
                if (btnUrbano) {
                    btnUrbano.textContent = 'URBANO';
                    btnUrbano.dataset.mode = '';
                }
                if (btnHoras) btnHoras.style.display = '';
                if (toggleAllBtn) toggleAllBtn.style.display = '';
            }

            document.querySelectorAll('.section').forEach(s => s.classList.remove('active-section'));
            const target = document.getElementById(targetId);
            if (target) target.classList.add('active-section');
            syncPathMotionWithSection(targetId, false);
            syncHeaderForCurrentSection(targetId);
            syncVlogRailForCurrentContext(true).catch(() => { });

            if (targetId === 'taxivas-section') {
                ensureTaxivasSectionReady().catch((e) => console.warn('TaxiVAS init failed', e));
            }

            if (targetId === 'terminal-section') {
                renderViajeroForCurrentContext(true).catch(() => { });
            }

            try {
                if (typeof window.setStaticAdContext === 'function') {
                    if (targetId === 'home-section') {
                        window.setStaticAdContext('home', null, null);
                    } else if (targetId === 'taxivas-section') {
                        window.setStaticAdContext('home', null, null);
                    } else if (targetId === 'terminal-section') {
                        window.setStaticAdContext('terminal', appData.currentProvince?.id || null, null);
                    } else if (targetId === 'cooperative-section') {
                        window.setStaticAdContext('cooperative', appData.currentProvince?.id || null, appData.currentTerminal?.id || null);
                    }
                }
            } catch (e) { console.warn('setStaticAdContext (showSection) failed', e); }

            updateAdsenseForSection();

            window.scrollTo(0, 0);

            // No modificar stack manualmente, solo mostrar sección
        }
        function navigateTo(section) {
            showSection(section);
            scheduleAdsRender();
        }

        function syncHeaderForCurrentSection(sectionId) {
            const isHome = sectionId === 'home-section';
            const backBtn = document.getElementById('back-btn');
            if (backBtn) {
                backBtn.classList.toggle('back-btn--hidden', isHome);
            }
            if (typeof window.syncBusvasHeaderState === 'function') {
                window.syncBusvasHeaderState();
            }
        }

        function goHome(fromBack = false) {
            resetNavigation();
            renderProvinces();
            showSection('home', fromBack);
            scheduleAdsRender();
        }

        function resetNavigation() {
            if (DOM.btnProvince) { DOM.btnProvince.disabled = true; DOM.btnProvince.textContent = 'Provincia'; }
            if (DOM.btnTerminal) { DOM.btnTerminal.disabled = true; DOM.btnTerminal.textContent = 'Terminal'; }
            appData.currentProvince = null;
            appData.currentTerminal = null;
            spaHistory.length = 0;
            spaHistory.push('home');
            history.replaceState({section: 'home'}, '', '#home');
            ensureHomeListView();
            try { window.renderSidebarVlog && window.renderSidebarVlog(); } catch (e) { }
        }

        function setupEventListeners() {
            // Eliminar lógica redundante de visibilidad de btn-horas
            const cooperativeContainer = document.getElementById('cooperative-container');
            // ...existing code...
            if (DOM.btnHome) DOM.btnHome.addEventListener('click', () => { goHome(false); });
            if (DOM.btnProvince) DOM.btnProvince.addEventListener('click', () => { navigateTo('terminal'); });
            if (DOM.btnTerminal) DOM.btnTerminal.addEventListener('click', () => { if (appData.currentTerminal) { renderCooperatives(); navigateTo('cooperative'); } });
            if (DOM.taxiBtn) DOM.taxiBtn.addEventListener('click', () => { navigateTo('taxivas'); });
            if (DOM.toggleAllBtn) DOM.toggleAllBtn.addEventListener('click', toggleAllAccordions);
            if (DOM.hoursBtn) DOM.hoursBtn.addEventListener('click', toggleScheduleView);

            // Eliminar hashchange: el historial es solo interno SPA

            window.addEventListener('resize', () => {
                const activeSection = document.querySelector('.section.active-section');
                syncPathMotionWithSection(activeSection?.id || 'home-section', true);
            });
        }
        function handleHeaderBack() {
            if (spaHistory.length > 1) {
                spaHistory.pop();
                const prev = spaHistory[spaHistory.length - 1];
                if (prev === 'home') {
                    goHome(true);
                } else {
                    showSection(prev, true);
                    if (prev === 'cooperative' && appData.currentTerminal) renderCooperatives();
                    scheduleAdsRender();
                }
                return true;
            }

            goHome(true);
            return true;
        }
        window.setupEventListeners = setupEventListeners;
        window.handleHeaderBack = handleHeaderBack;
        window.showSection = showSection;
        window.navigateTo = navigateTo;
        window.goHome = goHome;
        window.resetNavigation = resetNavigation;

        // ========== ADS SCHEDULER ==========
        function scheduleAdsRender() {
            if (scheduleAdsRender._timer) {
                clearTimeout(scheduleAdsRender._timer);
                scheduleAdsRender._timer = null;
            }
            scheduleAdsRender._timer = setTimeout(() => {
                try {
                    if (!appData || !Array.isArray(appData.provincias)) {
                        return;
                    }
                    const activeSection = document.querySelector('.section.active-section');
                    if (!activeSection) {
                        return;
                    }
                    const sectionId = activeSection.id;
                    const hasAdsRenderer = typeof window.renderHomeAd === 'function'
                        || typeof window.renderProvinceAd === 'function'
                        || typeof window.renderTerminalAd === 'function';
                    if (!hasAdsRenderer) {
                        ensureAdsFeatureReady().then(() => scheduleAdsRender()).catch(() => { });
                        return;
                    }
                    if (sectionId === 'home-section' && typeof window.renderHomeAd === 'function') {
                        window.renderHomeAd();
                    } else if (sectionId === 'terminal-section' && typeof window.renderProvinceAd === 'function' && appData.currentProvince) {
                        window.renderProvinceAd();
                    } else if (sectionId === 'cooperative-section' && typeof window.renderTerminalAd === 'function' && appData.currentTerminal) {
                        window.renderTerminalAd();
                    }
                    updateAdsenseForSection();
                } catch (e) { }
                scheduleAdsRender._timer = null;
            }, 50);
        }

    // ========== DATA LOADING ==========
    let cooperativeDataPromise = null;
    let cooperativeDataLoaded = false;
    let urbanoDataPromise = null;
    let provinceSummaryPromise = null;
    let provinceSummaryLoaded = false;
    let fullDataPromise = null;
    let fullDataLoaded = false;
    window.urbanoData = window.urbanoData || { provincias: [] };

    function syncCurrentSelectionWithFullData() {
        if (!appData.currentProvince?.id) return;
        const nextProvince = (appData.provincias || []).find((prov) => String(prov.id) === String(appData.currentProvince.id));
        if (!nextProvince) return;
        appData.currentProvince = nextProvince;

        if (!appData.currentTerminal?.id) return;
        const nextTerminal = (nextProvince.terminales || []).find((terminal) => String(terminal.id) === String(appData.currentTerminal.id));
        if (nextTerminal) {
            appData.currentTerminal = nextTerminal;
        }
    }

    function hydrateFullRouteData(data) {
        appData.provincias = Array.isArray(data?.provincias) ? data.provincias : [];
        appData.ciudadesPrincipales = data?.ciudades_principales || [];
        provinceSummaryLoaded = appData.provincias.length > 0;
        fullDataLoaded = true;
        syncCurrentSelectionWithFullData();
        return appData.provincias;
    }

    function loadProvinceSummaryData(forceReload = false) {
        if ((provinceSummaryLoaded || fullDataLoaded) && !forceReload) {
            return Promise.resolve(appData.provincias);
        }
        if (provinceSummaryPromise && !forceReload) {
            return provinceSummaryPromise;
        }

        provinceSummaryPromise = fetch(getVersionedLocalUrl('/data/provinces.json'), { cache: 'no-cache' })
            .then((resp) => {
                if (!resp.ok) throw new Error('fetch provinces.json failed ' + resp.status);
                return resp.json();
            })
            .then((data) => {
                appData.provincias = Array.isArray(data?.provincias) ? data.provincias : [];
                provinceSummaryLoaded = appData.provincias.length > 0;
                return appData.provincias;
            })
            .catch(() => loadFullData(forceReload).then(() => appData.provincias))
            .finally(() => {
                provinceSummaryPromise = null;
            });

        return provinceSummaryPromise;
    }

    function loadFullData(forceReload = false) {
        if (fullDataLoaded && !forceReload) {
            return Promise.resolve(appData.provincias);
        }
        if (fullDataPromise && !forceReload) {
            return fullDataPromise;
        }

        fullDataPromise = fetch(getVersionedLocalUrl('/data/data.json'), { cache: 'no-cache' })
            .then((resp) => {
                if (!resp.ok) throw new Error('fetch data.json failed ' + resp.status);
                return resp.json();
            })
            .then((data) => hydrateFullRouteData(data))
            .catch((err) => {
                appData.provincias = appData.provincias || [];
                appData.ciudadesPrincipales = appData.ciudadesPrincipales || [];
                provinceSummaryLoaded = Array.isArray(appData.provincias) && appData.provincias.length > 0;
                throw err;
            })
            .finally(() => {
                fullDataPromise = null;
            });

        return fullDataPromise;
    }
    window.ensureBusvasFullData = loadFullData;

    function loadCooperativeData(forceReload = false) {
        if (cooperativeDataLoaded && !forceReload) {
            return Promise.resolve(appData.cooperativas);
        }
        if (cooperativeDataPromise && !forceReload) {
            return cooperativeDataPromise;
        }

        cooperativeDataPromise = fetch(getVersionedLocalUrl('/data/coop.json'), { cache: 'no-cache' })
            .then((resp) => {
                if (!resp.ok) throw new Error('fetch coop.json failed ' + resp.status);
                return resp.json();
            })
            .then((coopData) => {
                appData.cooperativas = coopData || {};
                cooperativeDataLoaded = true;
                if (appData.currentTerminal) {
                    try { renderCooperatives(); } catch (e) { }
                }
                return appData.cooperativas;
            })
            .catch((err) => {
                if (!cooperativeDataLoaded) {
                    appData.cooperativas = appData.cooperativas || {};
                }
                throw err;
            })
            .finally(() => {
                cooperativeDataPromise = null;
            });

        return cooperativeDataPromise;
    }

    function loadUrbanoData(forceReload = false) {
        if (urbanoDataPromise && !forceReload) {
            return urbanoDataPromise;
        }

        urbanoDataPromise = fetch(getVersionedLocalUrl('/data/urbano.json'), { cache: 'no-cache' })
            .then((resp) => {
                if (!resp.ok) throw new Error('fetch urbano.json failed ' + resp.status);
                return resp.json();
            })
            .then((data) => {
                window.urbanoData = data || { provincias: [] };
                return window.urbanoData;
            })
            .catch(() => {
                window.urbanoData = window.urbanoData || { provincias: [] };
                return window.urbanoData;
            })
            .finally(() => {
                urbanoDataPromise = null;
            });

        return urbanoDataPromise;
    }

    async function loadData() {
        try {
            await loadProvinceSummaryData();
        } catch (err) {
            appData.provincias = appData.provincias || [];
            appData.cooperativas = {};
        }
    }

    function schedulePostRenderStartup() {
        if (location.hash.startsWith('#consulta?')) {
            document.addEventListener('click', () => {
                if (!location.hash.startsWith('#consulta?')) schedulePostRenderStartup();
            }, {once: true});
            return;
        }
        const startSecondaryWork = () => {
            loadFullData().catch(() => { });
            loadCooperativeData().catch(() => { });
            loadUrbanoData().catch(() => { });

            if (typeof window.preloadBusvasFeatures === 'function') {
                if (!location.hash.startsWith('#consulta?')) window.preloadBusvasFeatures(['search', 'favorites']);
            }

            runWhenBrowserIdle(async () => {
                try { if (!location.hash.startsWith('#consulta?')) preloadStaticGeoImages(2); } catch (e) { }

                await ensureAdsFeatureReady();
                scheduleAdsRender();

                await ensureViajeroFeatureReady();
                renderViajeroForCurrentContext(false);

                runWhenBrowserIdle(() => {
                    ensureTaxivasSectionReady().catch(() => { });
                }, 2600);
            }, 1500);
        };

        if (typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(() => {
                window.requestAnimationFrame(startSecondaryWork);
            });
            return;
        }

        setTimeout(startSecondaryWork, 0);
    }

        // Ads loader/resolver is provided by js/features/ads.js. Ensure the global exists.
        if (!window.getAdsArray) window.getAdsArray = function () { return [{ imagen: "/img/anuncios/default.png", link: "#" }]; };

        /**
         * Renderiza una lista de ads por ids u objeto de referencia.
         * containerEl: elemento DOM donde inyectar
         * anuncioRef: puede ser ids array / id string / inline object / undefined
         * provinceId, terminalId: opcionales para fallback
         */
        function renderAdListByIds(adRef, containerEl, provinceId, terminalId) {
            if (!containerEl) return;
            const items = getAdsArray(adRef, null, provinceId, terminalId);
            if (!items || !items.length) {
                const fallbackSrc = getVersionedLocalUrl('/img/anuncios/default.png');
                containerEl.innerHTML = `<a class="ad-link" href="#" onclick="return false;"><img src="${fallbackSrc}" alt="Anuncio" loading="lazy" decoding="async" width="970" height="250"></a>`;
                return;
            }

            containerEl.innerHTML = items.map((a) => {
                const imgSrc = getVersionedLocalUrl(a.imagen || '/img/anuncios/default.png');
                return `<a class="ad-link" href="${a.link || '#'}" target="${a.link ? '_blank' : '_self'}" rel="noopener"><img src="${imgSrc}" alt="" loading="lazy" decoding="async" width="970" height="250"></a>`;
            }).join('');
        }
        window.renderAdListByIds = renderAdListByIds;

        // ========== BOOT ========== (debug visible)
// ========== BOOT FORZADO AL FINAL ==========


function bootWrapper() {
    initDOM();
    (async function boot() {
        try {
            await loadData();
            renderProvinces();
            attachProvinceClicks();
            attachTerminalClicks();
            setupEventListeners();
            showSection('home');
            syncPathMotionWithSection('home-section', true);
            if (typeof window.renderSidebarProvinces === 'function') {
                window.renderSidebarProvinces();
            }
            if (shouldAutoOpenSearchOnFirstVisit() && typeof window.loadBusvasFeature === 'function') {
                window.loadBusvasFeature('search').catch(() => { });
            }
            schedulePostRenderStartup();
            window.dispatchEvent(new Event('busvas:ready'));
            if (!appData.provincias.length) {
                if (DOM.provinceGrid) DOM.provinceGrid.innerHTML = '<div class="pilot-state" role="alert"><p>No pudimos cargar los terminales. Vuelva a intentarlo.</p><button type="button" onclick="location.reload()">Reintentar</button></div>';
            }
        } catch (err) {
            if (DOM.provinceGrid) DOM.provinceGrid.innerHTML = '<div class="pilot-state" role="alert"><p>No pudimos cargar las rutas. Compruebe su conexión y vuelva a intentarlo.</p><button type="button" onclick="location.reload()">Reintentar</button></div>';
            console.error('ERROR FATAL en boot:', err);
        }
    })();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootWrapper);
} else {
    bootWrapper();
}

        // Sidebar hamburger
        const sidebar = document.getElementById('sidebar');
        const sidebarToggle = document.getElementById('sidebar-toggle');
        const sidebarClose = document.getElementById('sidebar-close');
        const sidebarOverlay = document.getElementById('sidebar-overlay');

        function openSidebar() {
            sidebar && sidebar.classList.add('active');
            sidebarOverlay && sidebarOverlay.classList.add('active');
        }
        function closeSidebar() {
            sidebar && sidebar.classList.remove('active');
            sidebarOverlay && sidebarOverlay.classList.remove('active');
        }
        sidebarToggle && sidebarToggle.addEventListener('click', openSidebar);
        sidebarClose && sidebarClose.addEventListener('click', closeSidebar);
        sidebarOverlay && sidebarOverlay.addEventListener('click', closeSidebar);

        // Opcional: cerrar sidebar al navegar
        if (sidebar) {
            sidebar.querySelectorAll('a').forEach(a => {
                a.addEventListener('click', closeSidebar);
            });
        }

        // ========== INFO MODAL BTN ==========
        function attachInfoBtnEvents(container) {
            if (!container) return;
            container.querySelectorAll('.info-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const infoContainer = btn.closest('.cooperative-card').querySelector('.info-container');
                    if (infoContainer) {
                        infoContainer.classList.toggle('active');
                        btn.setAttribute('aria-expanded',String(infoContainer.classList.contains('active')));
                    }
                });
            });
        }

        // ========== LOCATION BTN ==========
        function attachLocationBtnEvents(container) {
            if (!container) return;
            container.querySelectorAll('.location-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const ubicacion = btn.dataset.ubicacion;
                    if (ubicacion) {
                        window.open(ubicacion, '_blank', 'noopener,noreferrer');
                    }
                });
            });
        }

        // ========== MANEJO SEGURO DE ENLACES ==========
        function attachLinkEvents(container) {
            if (!container) return;
            container.querySelectorAll('.safe-link').forEach(link => {
                const targetUrl=link.dataset.url || '';
                if (/^(https?:|tel:|mailto:)/i.test(targetUrl)) link.href=targetUrl;
                if (!link.textContent.trim()) link.setAttribute('aria-label',link.title || 'Canal oficial');
                link.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const url = e.currentTarget.dataset.url;
                    const target = e.currentTarget.dataset.target;
                    if (url) {
                        if (target === '_blank') {
                            window.open(url, '_blank', 'noopener,noreferrer');
                        } else {
                            window.location.href = url;
                        }
                    }
                });
            });
        }

        // ========== COPIA DE TELÉFONO ==========
        function attachCopyPhoneEvents(container) {
            if (!container) return;
            container.querySelectorAll('.phone-display').forEach(span => {
                span.addEventListener('click', async () => {
                    const phone = span.dataset.phone;
                    if (isMobile) {
                        if (confirm('¿Llamar a ' + phone + '?')) {
                            window.location.href = 'tel:' + phone;
                        }
                    } else {
                        try {
                            await navigator.clipboard.writeText(phone);
                            alert(`Número copiado: ${phone}`);
                        } catch (err) {
                            alert('Error al copiar el número. Inténtalo manualmente.');
                        }
                    }
                });
            });
        }

        // ========== DETECCIÓN DE MÓVIL ==========
        const isMobile = /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

        const navHistory = [];
        window.navHistory = navHistory;

        function ensureHomeListView() {
            const containerHome = document.querySelector('.container-home');
            const btnMapa = document.getElementById('btn-mapa');
            if (containerHome && containerHome.classList.contains('show-mapa')) {
                containerHome.classList.remove('show-mapa');
            }
            if (btnMapa) {
                btnMapa.textContent = 'Mapa';
                btnMapa.dataset.mode = 'mapa';
                try {
                    btnMapa.style.animation = 'none';
                    void btnMapa.offsetHeight;
                    btnMapa.style.animation = 'mapaShake 3s infinite ease-in-out';
                } catch (e) { /* ignore */ }
            }
        }
        window.ensureHomeListView = ensureHomeListView;

        // ========== ADS ESTÁTICOS EN SPA ==========

        // El vlog lateral y el mapa SVG se cargan ahora por módulos dedicados.


