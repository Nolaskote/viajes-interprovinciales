function initBusvasSearch() {
    'use strict';
    if (window.__BUSVAS_SEARCH_READY__) return;
    window.__BUSVAS_SEARCH_READY__ = true;

    const LEGACY_FIRST_VISIT_KEY = 'busvas_search_intro_seen_v1';
    const AUTO_OPEN_COUNT_KEY = 'busvas_search_intro_count_v2';

    // Excepciones de "ruta con salidas muy frecuentes": pares origen->destino
    // (UN SOLO sentido, no simétrico) donde SÍ salen buses directos (varias
    // cooperativas, cada 10-15 min) pero el JSON de datos no tiene cada
    // horario individual cargado, así que la búsqueda no encuentra
    // coincidencia directa y por defecto ofrecería un transbordo -- absurdo
    // si la otra ciudad está a 20 min. Para estos pares se muestra un aviso
    // en vez de la sugerencia de transbordo.
    // IMPORTANTE: no es simétrico. Ej. Riobamba->Ambato: muchos buses de
    // varias cooperativas (Quito, Latacunga, Santo Domingo, etc.) pasan por
    // Ambato y suben gente, pero no están listados individualmente como
    // ruta "a Ambato". En cambio Ambato->Riobamba SÍ tiene cooperativas con
    // horarios específicos ya cargados (ej. Pacífico), así que ese sentido
    // NO debe llevar este aviso -- debe seguir el flujo normal. Agregar más
    // entradas acá cuando se identifiquen otros casos, siempre con el
    // sentido correcto.
    const FREQUENT_DIRECT_ROUTES = [
        {
            origen: 'Riobamba',
            destino: 'Ambato',
            message: 'Hay buses directos cada 15 minutos aproximadamente. Acérquese al terminal y pregunte a cualquier cooperativa que esté a la vista sobre el bus hacia {destino}.'
        }
    ];
    const AUTO_OPEN_LIMIT = 5;

    // Elements
    const searchBtn = document.getElementById('search-btn');
    const homeSearchBtn = document.getElementById('home-search-btn');
    const modal = document.getElementById('search-modal');
    const modalOverlay = document.getElementById('search-modal-overlay');
    const modalClose = document.querySelector('.search-modal-close');
    const originInput = document.getElementById('search-origin');
    const destInput = document.getElementById('search-dest');
    const processingOverlay = document.getElementById('search-processing-overlay');
    const processingDialog = processingOverlay ? processingOverlay.querySelector('.search-processing-dialog') : null;
    const processingStatus = document.getElementById('search-processing-status');
    const processingMeta = document.getElementById('search-processing-meta');

    if (!originInput || !destInput) {
        console.warn('search.js: elementos de entrada de búsqueda no encontrados.');
        return;
    }

    // Utilities
    function debounce(fn, wait = 180) {
        let t;
        return function () { clearTimeout(t); const args = arguments; t = setTimeout(() => fn.apply(this, args), wait); };
    }
    function delay(ms) { return new Promise(res => setTimeout(res, ms)); }
    function ensureFullDataReady() {
        if (typeof window.ensureBusvasFullData !== 'function') {
            return Promise.resolve();
        }
        return Promise.resolve(window.ensureBusvasFullData()).catch(() => { });
    }

    let isSearchProcessing = false;
    let inertedBodyChildren = [];

    function setSearchProcessingState(statusText, metaText) {
        if (processingStatus && statusText) {
            processingStatus.textContent = statusText;
        }
        if (processingMeta && metaText) {
            processingMeta.textContent = metaText;
        }
    }

    function lockBackgroundInteraction() {
        if (!processingOverlay || inertedBodyChildren.length) return;
        Array.from(document.body.children).forEach(node => {
            if (node === processingOverlay) return;
            node.dataset.busvasSearchPrevInert = node.inert ? '1' : '0';
            node.inert = true;
            node.setAttribute('inert', '');
            inertedBodyChildren.push(node);
        });
    }

    function unlockBackgroundInteraction() {
        inertedBodyChildren.forEach(node => {
            const shouldStayInert = node.dataset.busvasSearchPrevInert === '1';
            if (!shouldStayInert) {
                node.inert = false;
                node.removeAttribute('inert');
            }
            delete node.dataset.busvasSearchPrevInert;
        });
        inertedBodyChildren = [];
    }

    function showSearchProcessing(statusText, metaText) {
        setSearchProcessingState(statusText || 'Buscando rutas disponibles', metaText || 'La interfaz se desbloqueará cuando termine el algoritmo.');
        if (!processingOverlay) return;
        document.documentElement.classList.add('search-processing-active');
        document.body.classList.add('search-processing-active');
        lockBackgroundInteraction();
        processingOverlay.classList.add('active');
        processingOverlay.setAttribute('aria-hidden', 'false');
        setTimeout(() => {
            try {
                processingDialog && processingDialog.focus();
            } catch (e) { }
        }, 0);
    }

    function hideSearchProcessing() {
        if (processingOverlay) {
            processingOverlay.classList.remove('active');
            processingOverlay.setAttribute('aria-hidden', 'true');
        }
        document.body.classList.remove('search-processing-active');
        document.documentElement.classList.remove('search-processing-active');
        unlockBackgroundInteraction();
    }

    // Suggestion containers (positioned under inputs)
    let originList = document.getElementById('search-origin-list');
    if (!originList) {
        originList = document.createElement('div');
        originList.id = 'search-origin-list';
        originList.className = 'search-suggestions';
        originList.setAttribute('role', 'listbox');
        originList.style.position = 'absolute';
        originList.style.display = 'none';
        originList.style.zIndex = '10001';
        document.body.appendChild(originList);
    }
    let destList = document.getElementById('search-dest-list');
    if (!destList) {
        destList = document.createElement('div');
        destList.id = 'search-dest-list';
        destList.className = 'search-suggestions';
        destList.setAttribute('role', 'listbox');
        destList.style.position = 'absolute';
        destList.style.display = 'none';
        destList.style.zIndex = '10001';
        document.body.appendChild(destList);
    }

    function positionSuggestionList(listEl, inputEl) {
        if (!listEl || !inputEl) return;
        const rect = inputEl.getBoundingClientRect();
        const scrollY = window.scrollY || window.pageYOffset;
        const scrollX = window.scrollX || window.pageXOffset;
        listEl.style.left = (rect.left + scrollX) + 'px';
        listEl.style.top = (rect.bottom + scrollY + 6) + 'px';
        listEl.style.minWidth = Math.max(rect.width, 180) + 'px';
        listEl.style.display = 'block';
        listEl.style.maxHeight = '260px';
        listEl.style.overflow = 'auto';
        listEl.style.boxSizing = 'border-box';
    }
    function hideSuggestionList(listEl) {
        if (!listEl) return;
        listEl.style.display = 'none';
        listEl.innerHTML = '';
    }

    // Reposition on scroll/resize
    const rejigger = debounce(() => {
        if (originList.style.display !== 'none' && originInput.value.trim()) positionSuggestionList(originList, originInput);
        if (destList.style.display !== 'none' && destInput.value.trim()) positionSuggestionList(destList, destInput);
    }, 80);
    window.addEventListener('resize', rejigger);
    window.addEventListener('scroll', rejigger, { passive: true });

    // Modal open/close
    let modalReturnFocus, inerted = [];
    function openModal() {
        if (isSearchProcessing) return;
        modalReturnFocus = document.activeElement;
        modal?.setAttribute('role','dialog');modal?.setAttribute('aria-modal','true');modal?.setAttribute('aria-label','Buscar ruta');
        inerted = [...document.body.children].filter(n=>n!==modal&&n!==modalOverlay&&!n.inert&&n.tagName!=='SCRIPT');
        inerted.forEach(n=>n.inert=true);
        modal && modal.classList.add('active');
        modalOverlay && modalOverlay.classList.add('active');
        originInput.value = '';
        destInput.value = '';
        hideSuggestionList(originList);
        hideSuggestionList(destList);
        originInput.focus();
        ensureFullDataReady();
        // Oculta el modal de la Ruta del Viajero si está visible
        const viajeroSection = document.getElementById('viajero-section');
        if (viajeroSection) viajeroSection.classList.remove('active-section');
    }
    function closeModal() {
        modal && modal.classList.remove('active');
        modalOverlay && modalOverlay.classList.remove('active');
        hideSuggestionList(originList);
        hideSuggestionList(destList);
        inerted.forEach(n=>n.inert=false);inerted=[];
        modalReturnFocus?.focus?.();
        // No restaurar viajero-section aquí, showSection lo manejará
    }
    function getAutoOpenCount() {
        const rawValue = localStorage.getItem(AUTO_OPEN_COUNT_KEY);
        const parsedValue = Number.parseInt(rawValue || '0', 10);
        return Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : 0;
    }
    function shouldAutoOpenOnFirstVisit() {
        try {
            const hasLegacyFlag = Boolean(localStorage.getItem(LEGACY_FIRST_VISIT_KEY));
            const hasCounter = localStorage.getItem(AUTO_OPEN_COUNT_KEY) !== null;
            if (hasLegacyFlag && !hasCounter) {
                return false;
            }
            return getAutoOpenCount() < AUTO_OPEN_LIMIT;
        } catch (e) {
            return false;
        }
    }
    function markAutoOpenSeen() {
        try {
            const nextCount = Math.min(AUTO_OPEN_LIMIT, getAutoOpenCount() + 1);
            localStorage.setItem(AUTO_OPEN_COUNT_KEY, String(nextCount));
            localStorage.setItem(LEGACY_FIRST_VISIT_KEY, '1');
        } catch (e) { }
    }
    window.openBusvasSearchModal = function () {
        openModal();
    };
    searchBtn && searchBtn.addEventListener('click', () => openModal());
    homeSearchBtn && homeSearchBtn.addEventListener('click', () => openModal());
    modalClose && modalClose.addEventListener('click', closeModal);
    modalOverlay && modalOverlay.addEventListener('click', closeModal);

    modal?.addEventListener('keydown',event=>{
        if(event.key==='Escape'){event.preventDefault();closeModal();return;}
        if(event.key!=='Tab')return;
        const controls=[...modal.querySelectorAll('button,input,a[href],[tabindex="0"]')].filter(n=>n.getClientRects().length&&!n.disabled);
        const first=controls[0],last=controls.at(-1);
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    });
    function hasRestorableRouteContext() {
        return /^#(?:consulta|territorio)\?/.test(window.location.hash);
    }
    if (!window.BusvasPilot && !hasRestorableRouteContext() && shouldAutoOpenOnFirstVisit()) {
        setTimeout(() => {
            if (window.BusvasPilot || hasRestorableRouteContext()) return;
            const activeSection = document.querySelector('.section.active-section');
            if (!activeSection || activeSection.id === 'home-section') {
                markAutoOpenSeen();
                openModal();
            }
        }, 180);
    }

    // Data helpers
    function getAllCities() {
        if (!window.appData || !Array.isArray(window.appData.provincias)) return [];
        const cities = [];
        window.appData.provincias.forEach(prov => (prov.terminales || []).forEach(t => { if (t && t.nombre) cities.push(t.nombre); }));
        return Array.from(new Set(cities));
    }

    // ---------- SYNONYMS / ALIASES ----------
    let SYNONYM_ENTRIES = [
        { canonical: 'banos_de_agua_santa', variants: ['baños de agua santa', 'banos de agua santa', 'baños', 'banos', 'banos de agua'] }
    ];
    const SYNONYM_MAP = {}; // variantNormalized -> canonicalToken

    function normalizeTextBasic(s) {
        return String(s || '')
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[\u2010-\u2015]/g, ' ')
            .replace(/[(){}\[\],\/\\|+<>:;"]/g, ' ')
            .replace(/&amp;|&/g, ' and ')
            .replace(/[^0-9a-zA-Z\s-]/g, ' ')
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim();
    }

    function buildSynonymMap() {
        Object.keys(SYNONYM_MAP).forEach(k => delete SYNONYM_MAP[k]);
        SYNONYM_ENTRIES.forEach(e => {
            const canonicalToken = String(e.canonical || '').toLowerCase().trim().replace(/\s+/g, '_');
            (e.variants || []).forEach(v => {
                const vn = normalizeTextBasic(v);
                if (vn) SYNONYM_MAP[vn] = canonicalToken;
            });
        });
    }

    function escapeRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

    function applySynonymsToString(s) {
        if (!s) return '';
        let txt = normalizeTextBasic(s);
        const variants = Object.keys(SYNONYM_MAP).sort((a, b) => b.length - a.length);
        for (const v of variants) {
            if (!v) continue;
            const canonical = SYNONYM_MAP[v];
            const re = new RegExp('\\b' + escapeRegex(v) + '\\b', 'g');
            txt = txt.replace(re, canonical);
        }
        return txt;
    }

    (function loadSynonymsFile() {
        try {
            fetch(typeof window.getBusvasAssetUrl === 'function' ? window.getBusvasAssetUrl('/data/sinonimos.json') : '/data/sinonimos.json', { cache: 'no-cache' })
                .then(r => r.ok ? r.json() : Promise.reject(r.statusText))
                .then(json => {
                    if (Array.isArray(json) && json.length) SYNONYM_ENTRIES = json;
                    else if (json && Array.isArray(json.entries)) SYNONYM_ENTRIES = json.entries;
                })
                .catch(() => { /* ignore, keep defaults */ })
                .finally(() => { buildSynonymMap(); });
        } catch (e) { buildSynonymMap(); }
    })();

    // ---------- normalization & token matching ----------
    function normalizeText(s) { return applySynonymsToString(s); }
    function tokenize(s) {
        const n = normalizeText(s);
        if (!n) return [];
        const parts = n.split(/[\s-]+/).map(p => p.trim()).filter(Boolean);
        return parts.filter(t => t.length > 1 || parts.length === 1);
    }
    function countTokenMatches(tokensA, tokensB) {
        if (!tokensA.length || !tokensB.length) return 0;
        const setB = new Set(tokensB);
        let count = 0;
        tokensA.forEach(t => { if (setB.has(t)) count++; });
        return count;
    }

    // Suggestion rendering (closes lists on selection)
    function renderSuggestions(listEl, items, inputEl) {
        if (!listEl) return;
        if (!items || !items.length) { hideSuggestionList(listEl); return; }
        listEl.innerHTML = items.map((city, i) =>
            `<div class="search-suggestion-item" role="option" data-index="${i}" tabindex="0">${city}</div>`
        ).join('');
        positionSuggestionList(listEl, inputEl);

        // prevent blur when clicking inside the list
        listEl.addEventListener('mousedown', e => e.preventDefault());

        listEl.querySelectorAll('.search-suggestion-item').forEach(item => {
            item.addEventListener('click', function (e) {
                e.stopPropagation();
                e.preventDefault();
                if (listEl === originList) {
                    originInput.value = item.textContent;
                    hideSuggestionList(originList);
                    hideSuggestionList(destList);
                    setTimeout(() => { try { destInput.focus(); } catch (err) {} }, 0);
                } else {
                    destInput.value = item.textContent;
                    hideSuggestionList(destList);
                    hideSuggestionList(originList);
                    setTimeout(() => { try { destInput.focus(); destInput.setSelectionRange(destInput.value.length, destInput.value.length); } catch (err) {} }, 0);
                }
            });
            item.addEventListener('keypress', function (e) {
                if (e.key === 'Enter') { e.preventDefault(); item.click(); }
            });
        });
    }

    async function showOriginSuggestions() {
        const value = originInput.value.trim().toLowerCase();
        if (!value) { hideSuggestionList(originList); return; }
        await ensureFullDataReady();
        if (originInput.value.trim().toLowerCase() !== value) return;
        const filtered = getAllCities().filter(city => city.toLowerCase().includes(value));
        renderSuggestions(originList, filtered, originInput);
    }
    async function showDestSuggestions() {
        const value = destInput.value.trim().toLowerCase();
        if (!value) { hideSuggestionList(destList); return; }
        await ensureFullDataReady();
        if (destInput.value.trim().toLowerCase() !== value) return;
        const filtered = getAllCities().filter(city => city.toLowerCase().includes(value));
        renderSuggestions(destList, filtered, destInput);
    }
    originInput.addEventListener('input', debounce(showOriginSuggestions, 180));
    destInput.addEventListener('input', debounce(showDestSuggestions, 180));
    originInput.addEventListener('focus', () => { if (originInput.value.trim()) showOriginSuggestions(); });
    destInput.addEventListener('focus', () => { if (destInput.value.trim()) showDestSuggestions(); });

    // Hide suggestion lists when clicking outside
    document.addEventListener('click', function (e) {
        if (!e.target.closest('#search-origin-list') && !e.target.closest('#search-origin')) hideSuggestionList(originList);
        if (!e.target.closest('#search-dest-list') && !e.target.closest('#search-dest')) hideSuggestionList(destList);
    });

    originInput.addEventListener('blur', function () {
        setTimeout(() => { if (document.activeElement && originList.contains(document.activeElement)) return; hideSuggestionList(originList); }, 150);
    });
    destInput.addEventListener('blur', function () {
        setTimeout(() => { if (document.activeElement && destList.contains(document.activeElement)) return; hideSuggestionList(destList); }, 150);
    });

    // Keyboard nav for suggestion lists
    function attachKeyboardNav(inputEl, listEl) {
        inputEl.addEventListener('keydown', function (e) {
            if (listEl.style.display === 'none') {
                if (e.key === 'Enter') { e.preventDefault(); handleSearchSubmit(); }
                return;
            }
            const items = Array.from(listEl.querySelectorAll('.search-suggestion-item'));
            if (!items.length) return;
            const active = listEl.querySelector('.active-suggestion');
            let idx = active ? Number(active.getAttribute('data-index')) : -1;
            if (e.key === 'ArrowDown') {
                e.preventDefault(); if (idx < items.length - 1) idx++; items.forEach(it => it.classList.remove('active-suggestion')); items[idx].classList.add('active-suggestion'); items[idx].focus();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault(); if (idx > 0) idx--; items.forEach(it => it.classList.remove('active-suggestion')); if (idx >= 0) { items[idx].classList.add('active-suggestion'); items[idx].focus(); } else inputEl.focus();
            } else if (e.key === 'Escape') {
                hideSuggestionList(listEl);
            } else if (e.key === 'Enter') {
                e.preventDefault();
                if (active) active.click(); else handleSearchSubmit();
            }
        });
    }
    attachKeyboardNav(originInput, originList);
    attachKeyboardNav(destInput, destList);

    // Helpers for coop accordion/scrolling/highlighting
    function openCoopAccordion(coopEl) {
        if (!coopEl) return false;
        const body = coopEl.querySelector('.coop-body');
        if (!body) return false;
        // Si ya está abierto, no hacemos nada
        if (body.classList.contains('open')) return true;
        // Busca el botón de toggle
        const toggleBtn = coopEl.querySelector('.accordion-toggle');
        if (toggleBtn) {
            try { toggleBtn.click(); return true; } catch (e) { return false; }
        }
        // Si no hay botón, forzamos la clase (fallback)
        body.classList.add('open');
        return true;
    }
    function clearSearchRouteFocus() {
        document.querySelectorAll('.route.search-route-focus').forEach(routeEl => {
            routeEl.classList.remove('search-route-focus', 'search-highlight', 'pulse');
        });
        document.querySelectorAll('.cooperative-card.search-coop-focus').forEach(coopEl => {
            coopEl.classList.remove('search-coop-focus', 'search-highlight', 'pulse');
        });
        document.querySelectorAll('.time.search-highlight-time').forEach(timeEl => {
            timeEl.classList.remove('search-highlight-time');
        });
    }
    function scrollMainToElement(el) { if (!el) return; try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} }
    function scrollWithinCoopToRoute(coopEl, routeEl) { if (!coopEl || !routeEl) return; try { routeEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); routeEl.classList.add('search-highlight'); setTimeout(() => routeEl.classList.remove('search-highlight'), 3000); } catch (e) {} }
    function highlightTimesForRoute(routeEl) {
        if (!routeEl) return;
        routeEl.classList.add('search-route-focus');
        const coopEl = routeEl.closest('.cooperative-card');
        if (coopEl) {
            coopEl.classList.add('search-coop-focus');
        }
        const times = Array.from(routeEl.querySelectorAll('.time'));
        times.forEach(t => {
            t.classList.add('search-highlight-time');
            if (!t.dataset.__searchBound) {
                t.addEventListener('click', function () {
                    t.classList.toggle('active-time');
                    t.classList.add('search-highlight-time');
                });
                t.dataset.__searchBound = '1';
            }
        });
    }

    function parseTimeToMinutes(str) {
        if (!str) return null;
        const s = String(str).trim().toLowerCase();
        if (!s) return null;
        const match = s.match(/(\d{1,2})(?:[:h](\d{2}))?\s*(am|pm)?/);
        if (!match) return null;
        let hours = parseInt(match[1], 10);
        const minutes = match[2] ? parseInt(match[2], 10) : 0;
        const period = match[3];
        if (period === 'pm' && hours < 12) hours += 12;
        if (period === 'am' && hours === 12) hours = 0;
        if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
        return hours * 60 + minutes;
    }

    function formatDepartureDelta(deltaMinutes, wrapsToNextDay) {
        if (deltaMinutes == null || !Number.isFinite(deltaMinutes)) return '';
        if (deltaMinutes <= 0 && !wrapsToNextDay) return 'sale ahora';
        const hours = Math.floor(deltaMinutes / 60);
        const minutes = deltaMinutes % 60;
        const parts = [];
        if (hours > 0) parts.push(hours + ' h');
        if (minutes > 0) parts.push(minutes + ' min');
        if (!parts.length) parts.push('menos de 1 min');
        return (wrapsToNextDay ? 'mañana en ' : 'sale en ') + parts.join(' ');
    }

    function findNextDepartureTime(routeEl) {
        if (!routeEl) return null;
        const timeEls = Array.from(routeEl.querySelectorAll('.time'));
        if (!timeEls.length) return null;

        const now = new Date();
        const nowMinutes = now.getHours() * 60 + now.getMinutes();
        let bestMatch = null;

        timeEls.forEach(timeEl => {
            const rawHour = timeEl.dataset.hora || timeEl.getAttribute('data-hora') || timeEl.textContent || '';
            const hourMinutes = parseTimeToMinutes(rawHour);
            if (hourMinutes == null) return;

            let deltaMinutes = hourMinutes - nowMinutes;
            let wrapsToNextDay = false;
            if (deltaMinutes < 0) {
                deltaMinutes += 24 * 60;
                wrapsToNextDay = true;
            }

            if (!bestMatch || deltaMinutes < bestMatch.deltaMinutes) {
                bestMatch = {
                    timeEl,
                    rawHour: String(rawHour || '').trim(),
                    deltaMinutes,
                    wrapsToNextDay
                };
            }
        });

        return bestMatch;
    }

    function buildFavoriteRouteFromRoute(routeEl, fallbackOrigin, fallbackDestino) {
        const nextDeparture = findNextDepartureTime(routeEl);
        if (!nextDeparture || !nextDeparture.timeEl) return null;

        const timeEl = nextDeparture.timeEl;
        const horarios = Array.from(routeEl.querySelectorAll('.time'))
            .map(scheduleEl => scheduleEl.dataset.hora || scheduleEl.getAttribute('data-hora') || scheduleEl.textContent || '')
            .map(item => String(item || '').trim())
            .filter(Boolean);
        const priceFromTime = timeEl.dataset.precio || timeEl.getAttribute('data-precio') || '';
        const priceFromRoute = routeEl.querySelector('.route-price');
        const cleanedPrice = String(priceFromTime || (priceFromRoute ? priceFromRoute.textContent : '') || '').replace(/^\s*\$/, '').trim();

        return {
            coop: timeEl.dataset.coop || timeEl.getAttribute('data-coop') || '',
            origen: timeEl.dataset.origen || timeEl.getAttribute('data-origen') || fallbackOrigin || '',
            destino: timeEl.dataset.destino || timeEl.getAttribute('data-destino') || fallbackDestino || '',
            hora: nextDeparture.rawHour,
            precio: cleanedPrice,
            favorito: false,
            source: 'search-auto',
            nextDepartureText: formatDepartureDelta(nextDeparture.deltaMinutes, nextDeparture.wrapsToNextDay),
            generatedAt: Date.now(),
            horarios: Array.from(new Set(horarios))
        };
    }

    async function syncSearchRoutesToFavorites(routes, origen, destino) {
        const normalizedRoutes = Array.isArray(routes) ? routes.filter(Boolean) : [];
        const payload = {
            routes: normalizedRoutes,
            context: {
                origen: origen || '',
                destino: destino || ''
            }
        };

        setSearchProcessingState(
            'Sincronizando rutas guardadas',
            normalizedRoutes.length
                ? 'Guardando ' + normalizedRoutes.length + ' próxima(s) salida(s) para el trayecto consultado.'
                : 'No hubo próximas salidas válidas para guardar automáticamente.'
        );

        if (typeof window.syncSearchFavoriteRoutes === 'function') {
            window.syncSearchFavoriteRoutes(payload);
            return;
        }

        if (typeof window.loadBusvasFeature === 'function') {
            try {
                await window.loadBusvasFeature('favorites');
                if (typeof window.syncSearchFavoriteRoutes === 'function') {
                    window.syncSearchFavoriteRoutes(payload);
                    return;
                }
            } catch (e) { }
        }

        try {
            window.dispatchEvent(new CustomEvent('favorite:sync-search', { detail: payload }));
        } catch (e) { }
    }

    // ---------------------------
    // Matching considering ORIGEN + DESTINO
    // ---------------------------
    function findMatchingCooperatives(origen, destino) {
        if (!destino) return [];
        const userDestTokens = tokenize(destino);
        const userOrigTokens = origen ? tokenize(origen) : [];

        const MIN_DEST_RATIO = 0.6;
        const MIN_ORIG_RATIO = 0.4;
        const EXACT_BOOST = 1000;

        const coops = Array.from(document.querySelectorAll('.cooperative-card'));
        const matches = [];

        coops.forEach(coop => {
            const coopName = normalizeText(coop.getAttribute('data-name') || coop.textContent || '').slice(0, 60);
            const routeEls = Array.from(coop.querySelectorAll('.route')) || [];
            let best = null; let bestScore = 0; let bestDestRatio = 0; let bestOrigRatio = 0;

            routeEls.forEach(r => {
                const destCandidates = [];
                const destEl = r.querySelector('.destination');
                if (destEl && destEl.textContent) destCandidates.push(destEl.textContent);
                const dd = (r.dataset && r.dataset.destino) ? r.dataset.destino : (r.getAttribute ? r.getAttribute('data-destino') : '');
                if (dd) destCandidates.push(dd);

                const origCandidates = [];
                const oEl = r.querySelector('.origin');
                if (oEl && oEl.textContent) origCandidates.push(oEl.textContent);

                const fullText = r.textContent || '';
                if (fullText) {
                    const parts = fullText.split(/[-–—]| a | to | hasta /i).map(p => p.trim()).filter(Boolean);
                    if (parts.length >= 2) {
                        destCandidates.push(parts[parts.length - 1]);
                        origCandidates.push(parts[0]);
                    }
                }
                destCandidates.push(fullText);

                destCandidates.forEach(dc => {
                    const candDestTokens = tokenize(dc || '');
                    const destMatched = countTokenMatches(userDestTokens, candDestTokens);
                    const destRatio = userDestTokens.length ? (destMatched / userDestTokens.length) : 0;

                    let origMatched = 0, origRatio = 0;
                    if (userOrigTokens.length) {
                        const oc = origCandidates.length ? origCandidates.join(' ') : '';
                        const candOrigTokens = tokenize(oc || '');
                        origMatched = countTokenMatches(userOrigTokens, candOrigTokens);
                        origRatio = userOrigTokens.length ? (origMatched / userOrigTokens.length) : 0;
                    } else {
                        origRatio = 0.5;
                    }

                    let score = destMatched * 2 + origMatched + destRatio + origRatio * 0.8;
                    const candDestNorm = normalizeText(dc || '');
                    const targetDestNorm = normalizeText(destino || '');
                    if (candDestNorm && targetDestNorm && candDestNorm.includes(targetDestNorm)) score += EXACT_BOOST;

                    if (score > bestScore) {
                        bestScore = score;
                        best = r;
                        bestDestRatio = destRatio;
                        bestOrigRatio = origRatio;
                    }
                });
            });

            const accepted = (bestScore >= EXACT_BOOST) ||
                (bestScore > 0 && bestDestRatio >= MIN_DEST_RATIO && (userOrigTokens.length ? bestOrigRatio >= MIN_ORIG_RATIO || bestScore >= 2 : true));

            if (accepted && best) matches.push({ coopEl: coop, bestRouteEl: best, score: bestScore, destRatio: bestDestRatio, origRatio: bestOrigRatio });
        });

        matches.sort((a, b) => b.score - a.score);
        const MAX_COOPS = 8;
        return matches.slice(0, MAX_COOPS);
    }

    function findBestRouteInCoopScore(coopEl, origen, destino) {
        if (!coopEl || !destino) return { routeEl: null, score: 0 };
        const userDestTokens = tokenize(destino);
        const userOrigTokens = origen ? tokenize(origen) : [];
        let best = null; let bestScore = 0;
        const routeEls = Array.from(coopEl.querySelectorAll('.route')) || [];
        routeEls.forEach(r => {
            const fullText = r.textContent || '';
            const destCandidates = [];
            const destEl = r.querySelector('.destination');
            if (destEl && destEl.textContent) destCandidates.push(destEl.textContent);
            const dd = (r.dataset && r.dataset.destino) ? r.dataset.destino : (r.getAttribute ? r.getAttribute('data-destino') : '');
            if (dd) destCandidates.push(dd);
            destCandidates.push(fullText);

            const origCandidates = [];
            const oEl = r.querySelector('.origin');
            if (oEl && oEl.textContent) origCandidates.push(oEl.textContent);
            if (fullText) {
                const parts = fullText.split(/[-–—]| a | to | hasta /i).map(p => p.trim()).filter(Boolean);
                if (parts.length >= 2) { destCandidates.push(parts[parts.length - 1]); origCandidates.push(parts[0]); }
            }

            destCandidates.forEach(dc => {
                const candDestTokens = tokenize(dc || '');
                const destMatched = countTokenMatches(userDestTokens, candDestTokens);
                let origMatched = 0;
                if (userOrigTokens.length) {
                    const oc = origCandidates.length ? origCandidates.join(' ') : '';
                    const candOrigTokens = tokenize(oc || '');
                    origMatched = countTokenMatches(userOrigTokens, candOrigTokens);
                }
                const score = destMatched * 2 + origMatched;
                if (score > bestScore) { bestScore = score; best = r; }
            });
        });
        return { routeEl: best, score: bestScore };
    }

    async function processDestinationSequence(origen, destino, navOptions) {
        if (!destino) return [];
        // preserveConnections: true cuando esta navegación viene de un clic en
        // el nombre de una ciudad DENTRO de un boleto ya guardado (por ejemplo,
        // un tramo de una sugerencia de transbordo) y no de una búsqueda nueva.
        // En ese caso no se debe tocar lo que ya hay en "Rutas guardadas": el
        // usuario solo quiere mirar esa terminal, no reemplazar su consulta.
        const preserveConnections = Boolean(navOptions && navOptions.preserveConnections);
        if (!preserveConnections) {
            syncConnectionSuggestions([]);
            syncFrequentDirectNotice(null);
        }
        setSearchProcessingState('Analizando cooperativas', 'Comparando rutas disponibles hacia ' + destino + '.');
        const anyCoops = await waitForSelector('.cooperative-card', 3000);
        if (!anyCoops) return [];

        let matches = findMatchingCooperatives(origen, destino);

        if (!matches || !matches.length) {
            // No hay ruta directa según el JSON. Antes de ofrecer un
            // transbordo, revisar si este par de ciudades es una excepción
            // de "salidas muy frecuentes" (ver FREQUENT_DIRECT_ROUTES): en
            // ese caso el transbordo sería absurdo (la ciudad está cerca y
            // hay buses cada 10-15 min), así que se muestra un aviso en su
            // lugar y no se busca transbordo.
            if (!preserveConnections) {
                const notice = findFrequentDirectNotice(origen, destino);
                if (notice) {
                    setSearchProcessingState('Bus directo frecuente', 'Hay buses directos hacia ' + destino + ' cada pocos minutos.');
                    syncFrequentDirectNotice(notice);
                    return [];
                }
            }
            // No hay ruta directa: intentar sugerir una escala de un solo
            // transbordo (origen -> ciudad intermedia -> destino) antes de
            // rendirse. No debe bloquear ni romper la búsqueda normal si falla.
            // El usuario ya está parado en la pantalla del terminal de origen
            // (el primer bus que debe tomar), así que la tarjeta se muestra
            // directamente ahí, dentro de "Rutas guardadas".
            if (!preserveConnections) {
                try {
                    const originTerminal = window.appData && window.appData.currentTerminal;
                    const connectionOptions = findConnectionOptions(originTerminal, destino);
                    if (connectionOptions.length) {
                        setSearchProcessingState('Sin ruta directa', 'Encontramos una opción con transbordo hacia ' + destino + '.');
                        syncConnectionSuggestions(connectionOptions);
                    }
                } catch (e) { /* no romper la búsqueda normal si el transbordo falla */ }
            }
            return [];
        }

        if (!preserveConnections) syncConnectionSuggestions([]);
        const favoriteRoutes = [];

        const first = matches[0];
        try { scrollMainToElement(first.coopEl); first.coopEl.classList.add('search-highlight'); setTimeout(() => first.coopEl.classList.remove('search-highlight'), 1600); } catch (e) {}

        for (let i = 0; i < matches.length; i++) {
            const m = matches[i];
            const coopName = (m.coopEl && (m.coopEl.getAttribute('data-name') || m.coopEl.querySelector('.coop-info h3')?.textContent || '') || '').trim();
            setSearchProcessingState('Procesando cooperativas', 'Revisando ' + (i + 1) + ' de ' + matches.length + (coopName ? ': ' + coopName : '.') );
            try { scrollMainToElement(m.coopEl); } catch (e) {}
            await delay(250);

            try { openCoopAccordion(m.coopEl); } catch (e) {}
            await waitForSelectorIn(m.coopEl, '.route', 3000);

            await delay(1000);

            try {
                const res = findBestRouteInCoopScore(m.coopEl, origen, destino);
                const routeEl = res.routeEl || m.bestRouteEl;
                if (routeEl) {
                    highlightTimesForRoute(routeEl);
                    scrollWithinCoopToRoute(m.coopEl, routeEl);
                    const favoriteRoute = buildFavoriteRouteFromRoute(routeEl, origen, destino);
                    if (favoriteRoute) {
                        favoriteRoutes.push(favoriteRoute);
                    }
                }
            } catch (e) { }

            await delay(1000);
        }

        return favoriteRoutes;
    }

    function findProvinceTerminalByName(name) {
        if (!name || !window.appData || !Array.isArray(window.appData.provincias)) return null;
        const targetNorm = normalizeText(name);
        const userTokens = tokenize(name);
        if (!targetNorm) return null;

        let bestMatch = null;
        let bestScore = 0;
        let bestRatio = 0;

        for (const prov of window.appData.provincias) {
            for (const terminal of (prov.terminales || [])) {
                if (!terminal || !terminal.nombre) continue;
                const termNorm = normalizeText(terminal.nombre);
                if (termNorm === targetNorm) return { province: prov, terminal: terminal };

                const cityNorm = terminal.ciudad ? normalizeText(terminal.ciudad) : '';
                if (cityNorm && cityNorm === targetNorm) return { province: prov, terminal: terminal };

                const termTokens = tokenize(terminal.nombre);
                if (!termTokens.length) continue;
                if (terminal.ciudad) {
                    const cityTokens = tokenize(terminal.ciudad);
                    termTokens.push(...cityTokens);
                }
                const matched = countTokenMatches(userTokens, termTokens);
                const ratio = userTokens.length ? (matched / userTokens.length) : 0;
                const score = matched + ratio * 0.5;
                if (score > bestScore) {
                    bestScore = score;
                    bestMatch = { province: prov, terminal: terminal };
                    bestRatio = ratio;
                }
            }
        }

        const MIN_RATIO = 0.5;
        const MIN_MATCHED = (userTokens.length >= 2) ? 2 : 1;
        if (bestMatch && (bestRatio >= MIN_RATIO || bestScore >= MIN_MATCHED)) return bestMatch;
        return null;
    }

    // ---------- TRANSBORDO (rutas con escala, cuando no hay bus directo) ----------
    // ¿El texto de un destino de ruta (ej. "Guayaquil-Portoviejo-Manta") coincide
    // con lo que el usuario busca? Mismo criterio (tokens + ratio) que ya usa
    // findMatchingCooperatives para aceptar/rechazar coincidencias directas.
    function destinoMatchesTarget(destinoText, targetText) {
        if (!destinoText || !targetText) return false;
        const destNorm = normalizeText(destinoText);
        const targetNorm = normalizeText(targetText);
        if (destNorm && targetNorm && destNorm.includes(targetNorm)) return true;
        const targetTokens = tokenize(targetText);
        const destTokens = tokenize(destinoText);
        if (!targetTokens.length || !destTokens.length) return false;
        const matched = countTokenMatches(targetTokens, destTokens);
        return (matched / targetTokens.length) >= 0.6;
    }

    // Revisa si el par (origen actual, destino buscado) coincide EXACTAMENTE
    // (en ese sentido, no al revés) con alguna excepción de
    // FREQUENT_DIRECT_ROUTES. Devuelve el aviso listo para mostrar, o null.
    function findFrequentDirectNotice(origenName, destinoText) {
        if (!origenName || !destinoText) return null;
        for (const entry of FREQUENT_DIRECT_ROUTES) {
            const originMatches = destinoMatchesTarget(origenName, entry.origen);
            const destMatches = destinoMatchesTarget(destinoText, entry.destino);
            if (originMatches && destMatches) {
                return {
                    origen: origenName,
                    destino: destinoText,
                    message: entry.message.replace('{destino}', entry.destino)
                };
            }
        }
        return null;
    }

    function getCoopDisplayName(coop) {
        if (!coop) return '';
        const general = (window.appData && window.appData.cooperativas && coop.id) ? window.appData.cooperativas[coop.id] : null;
        return (general && general.nombre) || coop.nombre || coop.id || 'Cooperativa';
    }

    // Busca una escala de UN solo trasbordo: origen -> (viaTerminal) -> destino.
    // Recorre los destinos directos del origen (candidatos a ciudad intermedia)
    // y, para cada uno que se pueda resolver a un terminal real, revisa si ESE
    // terminal tiene a su vez una ruta directa hacia el destino final. Se busca
    // en esa dirección (candidato -> destino), no destino -> candidato, porque
    // los horarios no garantizan que las rutas sean simétricas.
    // Qué tan "limpia" es la coincidencia entre el texto de un destino de ruta
    // y el nombre real del terminal al que se resolvió. Un destino tipo
    // "Loja" que resuelve exacto al terminal "Loja" es mucho más confiable
    // como escala que uno compuesto tipo "Zamora - Quito" o "Santo Domingo
    // (Gualaquiza-Puyo-Macas-Baños-Ambato)", donde no es seguro que el bus
    // realmente pare y deje pasajeros en la ciudad intermedia.
    function connectionMatchQuality(candidateText, terminalName) {
        const candNorm = normalizeText(candidateText);
        const termNorm = normalizeText(terminalName);
        if (!candNorm || !termNorm) return 0;
        if (candNorm === termNorm) return 3;
        const candTokens = tokenize(candidateText);
        const termTokens = tokenize(terminalName);
        if (candTokens.length <= termTokens.length + 1 && candNorm.includes(termNorm)) return 2;
        return 1;
    }

    function findConnectionOptions(originTerminal, destino, maxOptions = 3) {
        const candidates = [];
        if (!originTerminal || !Array.isArray(originTerminal.cooperativas) || !destino) return candidates;

        const bestPerVia = new Map();

        for (const coop1 of originTerminal.cooperativas) {
            for (const ruta1 of (coop1.rutas || [])) {
                const viaText = ruta1.destino;
                if (!viaText) continue;
                // Si esta "escala" ya es el destino pedido, no es transbordo (y si
                // llegamos hasta acá es porque la búsqueda directa ya no encontró
                // coincidencia, así que se descarta para evitar sugerencias falsas).
                if (destinoMatchesTarget(viaText, destino)) continue;

                const viaInfo = findProvinceTerminalByName(viaText);
                const viaTerminal = viaInfo && viaInfo.terminal;
                if (!viaTerminal || viaTerminal === originTerminal) continue;

                const leg1Quality = connectionMatchQuality(viaText, viaTerminal.nombre);
                const viaKey = viaTerminal.id || viaTerminal.nombre;

                for (const coop2 of (viaTerminal.cooperativas || [])) {
                    for (const ruta2 of (coop2.rutas || [])) {
                        if (!destinoMatchesTarget(ruta2.destino, destino)) continue;
                        const leg2Quality = connectionMatchQuality(ruta2.destino, destino) >= 2 ? 3 : 1;
                        const quality = leg1Quality + leg2Quality;
                        const option = {
                            viaTerminal,
                            quality,
                            leg1: { terminal: originTerminal, coop: coop1, ruta: ruta1 },
                            leg2: { terminal: viaTerminal, coop: coop2, ruta: ruta2 }
                        };
                        const existing = bestPerVia.get(viaKey);
                        if (!existing || quality > existing.quality) bestPerVia.set(viaKey, option);
                    }
                }
            }
        }

        bestPerVia.forEach(opt => candidates.push(opt));
        candidates.sort((a, b) => b.quality - a.quality);
        return candidates.slice(0, maxOptions);
    }

    // Convierte una opción de transbordo (terminales/coop/ruta crudos) al
    // formato que espera favoritos.js para dibujarla como UNA tarjeta dentro
    // de "Rutas guardadas", con los 2 tramos adentro.
    function connectionOptionToFavoriteRoute(opt) {
        return {
            type: 'connection',
            viaNombre: opt.viaTerminal.nombre || '',
            origen: opt.leg1.terminal.nombre || '',
            destino: opt.leg2.ruta.destino || '',
            legs: [
                {
                    coop: getCoopDisplayName(opt.leg1.coop),
                    origen: opt.leg1.terminal.nombre || '',
                    destino: opt.leg1.ruta.destino || '',
                    hora: Array.isArray(opt.leg1.ruta.horarios) ? opt.leg1.ruta.horarios.join(' · ') : '',
                    precio: opt.leg1.ruta.costo || '',
                    horarios: opt.leg1.ruta.horarios || []
                },
                {
                    coop: getCoopDisplayName(opt.leg2.coop),
                    origen: opt.leg2.terminal.nombre || '',
                    destino: opt.leg2.ruta.destino || '',
                    hora: Array.isArray(opt.leg2.ruta.horarios) ? opt.leg2.ruta.horarios.join(' · ') : '',
                    precio: opt.leg2.ruta.costo || '',
                    horarios: opt.leg2.ruta.horarios || []
                }
            ]
        };
    }

    // Envía las opciones de transbordo a favoritos.js: se muestran como
    // tarjetas dentro del panel "Rutas guardadas" (no en un panel aparte),
    // y ese panel se abre solo, ya que el usuario en ese punto está parado
    // justo en la pantalla del terminal de donde sale el primer bus.
    function syncConnectionSuggestions(options) {
        const routes = (options || []).map(connectionOptionToFavoriteRoute);
        const payload = { routes };
        if (typeof window.syncConnectionFavoriteRoutes === 'function') {
            window.syncConnectionFavoriteRoutes(payload);
            return;
        }
        try { window.dispatchEvent(new CustomEvent('favorite:sync-connections', { detail: payload })); } catch (e) { }
    }

    // Igual que syncConnectionSuggestions, pero para el aviso de "ruta con
    // salidas muy frecuentes" (ver FREQUENT_DIRECT_ROUTES). Pasar null limpia
    // el aviso anterior.
    function syncFrequentDirectNotice(notice) {
        const routes = notice ? [{ type: 'notice', origen: notice.origen, destino: notice.destino, message: notice.message }] : [];
        const payload = { routes };
        if (typeof window.syncNoticeFavoriteRoutes === 'function') {
            window.syncNoticeFavoriteRoutes(payload);
            return;
        }
        try { window.dispatchEvent(new CustomEvent('favorite:sync-notice', { detail: payload })); } catch (e) { }
    }

    function escapeHtmlLocal(str) {
        return String(str || '').replace(/[&<>"']/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s]));
    }

    async function navegarACooperativasDeOrigen(origen, destino, options) {
        await ensureFullDataReady();
        if (!window.appData || !Array.isArray(window.appData.provincias)) return { favoriteRoutes: [] };

        setSearchProcessingState('Ubicando origen', origen ? 'Buscando el terminal de salida para ' + origen + '.' : 'Buscando un terminal compatible con el destino.');
        const result = { favoriteRoutes: [], originInfo: null };

        // Resolve origin (priority)
        let originInfo = null;
        let originMatched = false;
        if (origen && origen.trim()) originInfo = findProvinceTerminalByName(origen);
        if (originInfo) originMatched = true;

        // tolerant fallback by contains / id
        if (!originInfo && origen && origen.trim()) {
            const target = normalizeText(origen || '');
            outer: for (const prov of window.appData.provincias || []) {
                for (const terminal of (prov.terminales || [])) {
                    if (!terminal || !terminal.nombre) continue;
                    const tname = normalizeText(terminal.nombre);
                    const tid = terminal.id ? normalizeText(terminal.id) : '';
                    const tcity = terminal.ciudad ? normalizeText(terminal.ciudad) : '';
                    if (!target) continue;
                    if (tname === target || tid === target || tname.includes(target) || (tcity && (tcity === target || tcity.includes(target)))) {
                        originInfo = { province: prov, terminal: terminal };
                        originMatched = true;
                        break outer;
                    }
                }
            }
        }

        // try using destination as origin only when no origin was provided
        const originProvided = !!(origen && origen.trim());
        if (!originInfo && !originProvided && destino && destino.trim()) {
            const tryAsOrigin = findProvinceTerminalByName(destino);
            if (tryAsOrigin) {
                originInfo = tryAsOrigin;
                originMatched = true;
            }
        }

        if (!originInfo || !originInfo.terminal) {
            if (typeof window.goHome === 'function') {
                try { window.goHome(false); } catch (e) {}
            } else if (typeof window.showSection === 'function') {
                try { window.showSection('home'); } catch (e) {}
            }
            try { window.location.hash = ''; } catch (e) {}
            return result;
        }

        result.originInfo = originInfo;

        if (!originMatched) {
            if (typeof window.showSection === 'function') {
                try { window.showSection('terminal'); } catch (e) {}
            }
            try { window.location.hash = 'terminal'; } catch (e) {}
        }

        // STEP 0: set current province and ENSURE we ENTER the province screen first (show terminals list)
        try {
            setSearchProcessingState('Abriendo provincia', 'Entrando a ' + (originInfo.province?.nombre || 'la provincia seleccionada') + '.');
            window.appData.currentProvince = originInfo.province;
            if (typeof window.selectProvince === 'function') {
                try { window.selectProvince(originInfo.province); } catch (e) { }
            }
            if (typeof window.showSection === 'function') {
                try { window.showSection('province'); } catch (e) {}
            }
            try { window.location.hash = 'province'; } catch (e) {}
            if (typeof window.renderTerminals === 'function') {
                try { window.renderTerminals(); } catch (e) {}
            }
        } catch (e) { }
        await delay(1000);

        // STEP 1: ensure terminals are visible
        try {
            setSearchProcessingState('Cargando terminales', 'Preparando la lista de terminales de origen.');
            await waitForSelector('.card--terminal', 2000);
        } catch (e) { }

        // STEP 2: set/select terminal (enter terminal -> cooperatives)
        try {
            setSearchProcessingState('Abriendo terminal', 'Entrando a ' + (originInfo.terminal?.nombre || 'la terminal seleccionada') + '.');
            window.appData.currentTerminal = originInfo.terminal;
            if (typeof window.selectTerminal === 'function') {
                try { window.selectTerminal(originInfo.terminal); }
                catch (e) { }
            } else {
                // fallback: find terminal card and click it to enter terminal view
                const termName = originInfo.terminal.nombre || '';
                const termEl = findTerminalCard ? findTerminalCard(termName) : null;
                if (termEl && termEl.click) {
                    try { termEl.click(); } catch (e) { }
                }
            }
            if (typeof window.showSection === 'function') {
                try { window.showSection('terminal'); } catch (e) {}
            }
            try { window.location.hash = 'terminal'; } catch (e) {}
        } catch (e) { }
        await delay(1000);

        // STEP 3: ensure cooperatives are rendered
        try {
            setSearchProcessingState('Cargando cooperativas', 'Renderizando opciones disponibles para el trayecto solicitado.');
            if (typeof window.renderCooperatives === 'function') {
                try { window.renderCooperatives(); } catch (e) {}
            }
            await waitForSelector('.cooperative-card', 3000);
        } catch (e) { }
        await delay(1000);

        // STEP 4: show cooperative section explicitly
        try {
            setSearchProcessingState('Mostrando resultados', 'Acomodando la vista para resaltar las cooperativas encontradas.');
            if (typeof window.showSection === 'function') window.showSection('cooperative');
            try { window.location.hash = 'cooperative'; } catch (e) {}
            
            // Asegurar que viajero-section esté visible si existe
            await delay(100);
            const viajeroSection = document.getElementById('viajero-section');
            if (viajeroSection) {
                viajeroSection.classList.add('active-section');
            }
        } catch (e) { }
        await delay(1000);

        // Solo ejecutar la búsqueda de rutas si existen cooperativas en pantalla
        const coopCards = document.querySelectorAll('.cooperative-card');
        if (coopCards && coopCards.length > 0) {
            try {
                await delay(250);
                result.favoriteRoutes = await processDestinationSequence(originInfo.terminal.nombre || origen, destino, options);
            } catch (e) { }
        }

        return result;
    }

    // helper: wait for selector inside a container
    function waitForSelectorIn(container, selector, timeout = 2500, interval = 100) {
        return new Promise(resolve => {
            const start = Date.now();
            (function check() {
                if (!container) return resolve(false);
                if (container.querySelector(selector)) return resolve(true);
                if (Date.now() - start > timeout) return resolve(false);
                setTimeout(check, interval);
            })();
        });
    }

    // generic waitForSelector in document
    function waitForSelector(selector, timeout = 3000, interval = 100) {
        return new Promise(resolve => {
            const start = Date.now();
            (function check() {
                if (document.querySelector(selector)) return resolve(true);
                if (Date.now() - start > timeout) return resolve(false);
                setTimeout(check, interval);
            })();
        });
    }

    // find DOM helpers for blinking
    function findTerminalCard(terminalName) {
        if (!terminalName) return null;
        const target = normalizeText(terminalName);
        const els = document.querySelectorAll('.card--terminal');
        for (const el of els) { const txt = normalizeText(el.textContent || el.innerText || ''); if (txt.includes(target)) return el; }
        return null;
    }

    // blink helper
    function blinkElement(el, opts = {}) {
        if (!el) return Promise.resolve();
        const times = opts.times || 4; const interval = opts.interval || 200; const cls = opts.className || 'blink-highlight';
        return new Promise(resolve => {
            let count = 0;
            const iv = setInterval(() => { try { el.classList.toggle(cls); } catch (e) {} count++; if (count >= times) { clearInterval(iv); try { el.classList.remove(cls); } catch (e) {} resolve(); } }, interval);
        });
    }

    // Fuzzy search para ciudades y destinos
    function levenshtein(a, b) {
        if (a === b) return 0;
        if (!a.length) return b.length;
        if (!b.length) return a.length;
        const matrix = [];
        for (let i = 0; i <= b.length; i++) matrix[i] = [i];
        for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
        for (let i = 1; i <= b.length; i++) {
            for (let j = 1; j <= a.length; j++) {
                if (b.charAt(i - 1) === a.charAt(j - 1)) {
                    matrix[i][j] = matrix[i - 1][j - 1];
                } else {
                    matrix[i][j] = Math.min(
                        matrix[i - 1][j - 1] + 1, // sustitución
                        matrix[i][j - 1] + 1,     // inserción
                        matrix[i - 1][j] + 1      // eliminación
                    );
                }
            }
        }
        return matrix[b.length][a.length];
    }

    function fuzzyFind(term, candidates, maxDistance = 2) {
        term = term.toLowerCase();
        let best = null;
        let bestDist = Infinity;
        candidates.forEach(c => {
            const dist = levenshtein(term, c.toLowerCase());
            if (dist < bestDist && dist <= maxDistance) {
                best = c;
                bestDist = dist;
            }
        });
        return best;
    }

    // Ejemplo de uso en la búsqueda:
    // const sinonimos = [...]; // cargar sinonimos.json
    // const ciudades = sinonimos.flatMap(s => [s.canonical, ...s.variants]);
    // let resultado = fuzzyFind(inputValue, ciudades);
    // Si resultado es null, no hay coincidencia cercana.

    // Search submit handling & bindings
    const HISTORY_KEY = 'busvas_search_history_v1';
    let searchHistory = [];

    function loadSearchHistory() {
        try {
            const raw = localStorage.getItem(HISTORY_KEY);
            searchHistory = raw ? JSON.parse(raw) : [];
            if (!Array.isArray(searchHistory)) searchHistory = [];
        } catch (e) {
            searchHistory = [];
        }
    }

    function saveSearchHistory() {
        try {
            localStorage.setItem(HISTORY_KEY, JSON.stringify(searchHistory));
        } catch (e) { }
    }

    function addToSearchHistory(origen, destino) {
        const o = (origen || '').trim();
        const d = (destino || '').trim();
        if (!o && !d) return;
        const key = (o + '|' + d).toLowerCase();
        searchHistory = searchHistory.filter(item => ((item.origen || '') + '|' + (item.destino || '')).toLowerCase() !== key);
        searchHistory.unshift({ origen: o, destino: d, ts: Date.now() });
        searchHistory = searchHistory.slice(0, 6);
        saveSearchHistory();
        renderSearchHistory();
    }

    function renderSearchHistory() {
        const container = document.getElementById('search-history');
        const listEl = document.getElementById('search-history-list');
        if (!container || !listEl) return;
        listEl.innerHTML = '';
        if (!searchHistory.length) {
            container.style.display = 'none';
            return;
        }
        container.style.display = '';
        searchHistory.forEach(entry => {
            const labelOrigen = entry.origen || 'Cualquier origen';
            const labelDest = entry.destino || 'Cualquier destino';
            const text = labelOrigen + ' → ' + labelDest;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'search-history-item';
            btn.textContent = text;
            btn.title = text;
            btn.addEventListener('click', function () {
                originInput.value = entry.origen || '';
                destInput.value = entry.destino || '';
                hideSuggestionList(originList);
                hideSuggestionList(destList);
                handleSearchSubmit();
            });
            listEl.appendChild(btn);
        });
    }

    loadSearchHistory();
    renderSearchHistory();

    async function handleSearchSubmit() {
        if (window.BusvasPilot) { if(originInput.value.trim() && destInput.value.trim())addToSearchHistory(originInput.value,destInput.value); await window.BusvasPilot.search(originInput.value, destInput.value); return; }
        const origen = originInput.value.trim();
        const destino = destInput.value.trim();
        hideSuggestionList(originList);
        hideSuggestionList(destList);
        if (!origen && !destino) {
            alert('Por favor ingresa origen o destino.');
            return;
        }

        if (isSearchProcessing) {
            return;
        }

        clearSearchRouteFocus();

        isSearchProcessing = true;
        closeModal();
        showSearchProcessing('Preparando búsqueda', 'Bloqueando la interfaz hasta que termine el algoritmo.');

        try {
            setSearchProcessingState('Cargando datos base', 'Sincronizando ciudades, terminales y cooperativas.');
            await ensureFullDataReady();

            // Cargar sinonimos y ciudades
            const sinonimos = SYNONYM_ENTRIES;
            const ciudades = sinonimos.flatMap(s => [s.canonical, ...(s.variants || [])]);

            setSearchProcessingState('Aplicando coincidencias inteligentes', 'Normalizando origen y destino con sinónimos y corrección difusa.');

            // Buscar origen y destino usando fuzzyFind
            let resultadoOrigen = origen ? fuzzyFind(origen, ciudades, 2) : null;
            let resultadoDestino = destino ? fuzzyFind(destino, ciudades, 2) : null;

            // Si no hay coincidencia fuzzy, usar el texto original
            if (!resultadoOrigen && origen) resultadoOrigen = origen;
            if (!resultadoDestino && destino) resultadoDestino = destino;

            // Navegar y resaltar rutas como antes
            const searchResult = await navegarACooperativasDeOrigen(resultadoOrigen, resultadoDestino);
            await syncSearchRoutesToFavorites(
                searchResult && Array.isArray(searchResult.favoriteRoutes) ? searchResult.favoriteRoutes : [],
                resultadoOrigen || origen,
                resultadoDestino || destino
            );

            // Guardar en historial
            addToSearchHistory(resultadoOrigen || origen, resultadoDestino || destino);
        } catch (error) {
            console.warn('search.js: error durante la búsqueda bloqueante.', error);
        } finally {
            isSearchProcessing = false;
            hideSearchProcessing();
        }
    }

    // Global search handler (debounced)
    window.handleGlobalSearch = debounce(handleSearchSubmit, 300);

    // Bind enter key on inputs to trigger search
    originInput.addEventListener('keypress', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); handleSearchSubmit(); }
    });
    destInput.addEventListener('keypress', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); handleSearchSubmit(); }
    });

    // Vincula el submit del modal
    const searchBtnModal = document.getElementById('search-btn-modal');
    searchBtnModal && searchBtnModal.addEventListener('click', handleSearchSubmit);

    // Exponer función globalmente para que otros módulos puedan usarla
    window.navegarACooperativasDeOrigen = navegarACooperativasDeOrigen;
}

window.initBusvasSearch = initBusvasSearch;

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBusvasSearch, { once: true });
} else {
    initBusvasSearch();
}
