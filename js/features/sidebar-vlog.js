(function () {
    'use strict';

    function getVersionedLocalUrl(path, options) {
        if (typeof window.getBusvasAssetUrl === 'function') {
            return window.getBusvasAssetUrl(path, options);
        }
        return String(path || '').trim();
    }

    function getVlogPlatformInfo(platform) {
        const key = String(platform || '').toLowerCase();
        if (key === 'instagram') {
            return { icon: '<i class="fab fa-instagram"></i>', className: 'noticia-instagram', color: '#E1306C', label: 'Instagram' };
        }
        return { icon: '<i class="fas fa-video"></i>', className: 'noticia-web', color: '#234f9e', label: 'Video' };
    }

    function getInstagramEmbedUrl(url) {
        const match = String(url || '').match(/instagram\.com\/(reel|p|tv)\/([\w-]+)/i);
        if (!match) return '';
        return 'https://www.instagram.com/' + match[1] + '/' + match[2] + '/embed';
    }

    function inferVlogPlatformFromUrl(url) {
        const value = String(url || '').toLowerCase();
        if (!value) return 'web';
        if (value.includes('instagram.com')) return 'instagram';
        return 'web';
    }

    function normalizeVlogItem(rawItem, index) {
        const item = { ...(rawItem || {}) };
        const fallbackId = 'vlog-item-' + (index + 1);

        item.id = item.id || fallbackId;
        item.url = String(item.url || '').trim();
        item.platform = String(item.platform || item.tipo || '').trim().toLowerCase() || inferVlogPlatformFromUrl(item.url);
        item.cityName = String(item.cityName || item.ciudad || item.terminalName || item.terminal || '').trim();
        item.terminalId = String(item.terminalId || '').trim();
        item.coverImage = String(item.coverImage || item.cover || item.image || item.thumbnail || '').trim();

        return item;
    }

    function getVlogCoverImage(item) {
        const rawValue = String(item?.coverImage || item?.cover || item?.image || item?.thumbnail || '').trim();
        if (!rawValue) {
            return '';
        }

        if (/^(?:https?:)?\/\//i.test(rawValue) || rawValue.startsWith('data:')) {
            return rawValue;
        }

        return getVersionedLocalUrl(rawValue);
    }

    function applyVlogCoverImage(card, coverImage) {
        if (!card || !card.style || !coverImage) {
            return;
        }

        card.style.setProperty('--vlog-cover-image', 'url("' + String(coverImage).replace(/"/g, '\\"') + '")');
    }

    function normalizeCompactText(value) {
        return String(value || '').replace(/\s+/g, ' ').trim();
    }

    function normalizeLookupText(value) {
        return String(value || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^0-9a-zA-Z\s]/g, ' ')
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim();
    }

    function escapeHtml(value) {
        return String(value || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function trimCompactText(value) {
        return normalizeCompactText(value)
            .replace(/^[\s\-–—,:|]+|[\s\-–—,:|]+$/g, '')
            .replace(/\.+$/g, '')
            .trim();
    }

    function escapeRegExp(value) {
        return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function stripLeadingPatterns(value, patterns) {
        let text = normalizeCompactText(value);
        patterns.forEach((pattern) => {
            text = text.replace(pattern, '');
        });
        return trimCompactText(text);
    }

    function getCompactVlogTitle(item) {
        const provinceLabel = normalizeCompactText(item?.provinceName || item?.provincia || '');
        const explicitTitle = trimCompactText(item?.shortTitle || item?.tituloCorto || '');
        if (explicitTitle) {
            return explicitTitle;
        }

        let title = stripLeadingPatterns(item?.title || item?.titulo || '', [
            /^video vlog de la comunidad\s*[-:|]\s*/i,
            /^video vlog de la comunidad\s+en\s*/i,
            /^video destacado de\s*/i,
            /^reel destacado de\s*/i,
            /^publicaci[oó]n destacada de\s*/i
        ]);

        if (provinceLabel) {
            const provinceSuffix = new RegExp('(\\s*[-,|]\\s*' + escapeRegExp(provinceLabel) + ')$', 'i');
            title = trimCompactText(title.replace(provinceSuffix, ''));
        }

        return title || provinceLabel || 'Video';
    }

    function getCompactProvinceLabel(item, compactTitle) {
        const provinceLabel = normalizeCompactText(item?.provinceName || item?.provincia || '');
        if (!provinceLabel) {
            return '';
        }

        const title = normalizeCompactText(compactTitle).toLowerCase();
        return title.includes(provinceLabel.toLowerCase()) ? '' : provinceLabel;
    }

    function getCompactVlogDescription(item, compactTitle, provinceLabel) {
        const explicitSummary = trimCompactText(item?.summary || item?.resumen || '');
        if (explicitSummary) {
            return explicitSummary;
        }

        let description = stripLeadingPatterns(item?.description || item?.descripcion || '', [
            /^nuevo video vlog de la comunidad en\s*/i,
            /^nuevo video vlog en\s*/i,
            /^video destacado de la provincia de\s*/i,
            /^video destacado de\s*/i,
            /^nueva publicaci[oó]n de instagram sobre la provincia de\s*/i,
            /^nueva publicaci[oó]n de instagram sobre\s*/i,
            /^nueva publicaci[oó]n sobre la provincia de\s*/i,
            /^publicaci[oó]n destacada de\s*/i,
            /^reel destacado de\s*/i
        ]).replace(/\bprovincia de\s+/gi, '');

        description = trimCompactText(description);
        if (!description) {
            return '';
        }

        const normalizedDescription = normalizeCompactText(description).toLowerCase();
        const normalizedTitle = normalizeCompactText(compactTitle).toLowerCase();
        const normalizedProvince = normalizeCompactText(provinceLabel).toLowerCase();
        const combinedLocation = trimCompactText([compactTitle, provinceLabel].filter(Boolean).join(', ')).toLowerCase();

        if (
            normalizedDescription === normalizedTitle ||
            normalizedDescription === normalizedProvince ||
            (combinedLocation && normalizedDescription === combinedLocation)
        ) {
            return '';
        }

        return description;
    }

    function getVlogLocationParts(item) {
        const explicitCity = normalizeCompactText(item?.cityName || item?.ciudad || '');
        const city = explicitCity || getCompactVlogTitle(item);
        const province = normalizeCompactText(item?.provinceName || item?.provincia || '');

        if (!province) {
            return { province: '', city };
        }

        if (normalizeCompactText(city).toLowerCase() === province.toLowerCase()) {
            return { province, city: '' };
        }

        return { province, city };
    }

    function getVlogLocationLabel(location) {
        const city = normalizeCompactText(location?.city || '');
        const province = normalizeCompactText(location?.province || '');
        if (city && province) {
            return city + ', ' + province;
        }
        return city || province || 'Video';
    }

    function hasStructuredVlogTerminalTarget(item) {
        const city = normalizeCompactText(item?.cityName || item?.ciudad || '');
        const provinceId = String(item?.provinceId || '').trim();
        const provinceName = normalizeCompactText(item?.provinceName || item?.provincia || '');
        return Boolean(city && (provinceId || provinceName));
    }

    function findProvinceForVlogItem(item) {
        const provinces = Array.isArray(window.appData?.provincias) ? window.appData.provincias : [];
        const provinceId = String(item?.provinceId || '').trim();
        if (provinceId) {
            const provinceById = provinces.find((province) => String(province?.id || '') === provinceId);
            if (provinceById) {
                return provinceById;
            }
        }

        const provinceName = normalizeLookupText(item?.provinceName || item?.provincia || '');
        if (!provinceName) {
            return null;
        }

        return provinces.find((province) => normalizeLookupText(province?.nombre || '') === provinceName) || null;
    }

    function scoreVlogTerminalCandidate(terminal, target) {
        const targetText = normalizeLookupText(target);
        if (!targetText) {
            return 0;
        }

        const candidateValues = [terminal?.nombre, terminal?.ciudad]
            .map((value) => normalizeLookupText(value))
            .filter(Boolean);

        let bestScore = 0;
        candidateValues.forEach((value) => {
            if (value === targetText) {
                bestScore = Math.max(bestScore, 4);
                return;
            }
            if (value.includes(targetText) || targetText.includes(value)) {
                bestScore = Math.max(bestScore, 3);
                return;
            }

            const targetTokens = targetText.split(' ').filter(Boolean);
            const candidateTokens = value.split(' ').filter(Boolean);
            const matchedTokens = targetTokens.filter((token) => candidateTokens.includes(token)).length;
            if (!matchedTokens) {
                return;
            }

            const score = 1 + (matchedTokens / Math.max(targetTokens.length, 1));
            bestScore = Math.max(bestScore, score);
        });

        return bestScore;
    }

    function findTerminalForVlogItem(item, province) {
        const terminals = Array.isArray(province?.terminales) ? province.terminales : [];
        const terminalId = String(item?.terminalId || '').trim();
        if (terminalId) {
            const terminalById = terminals.find((terminal) => String(terminal?.id || '') === terminalId);
            if (terminalById) {
                return terminalById;
            }
        }

        const cityName = normalizeCompactText(item?.cityName || item?.ciudad || '');
        if (!cityName) {
            return null;
        }

        let bestMatch = null;
        let bestScore = 0;
        terminals.forEach((terminal) => {
            const score = scoreVlogTerminalCandidate(terminal, cityName);
            if (score > bestScore) {
                bestScore = score;
                bestMatch = terminal;
            }
        });

        return bestScore >= 1.5 ? bestMatch : null;
    }

    function ensureVlogTerminalScheduleVisible() {
        const hoursButton = document.getElementById('btn-horas');
        if (!hoursButton || hoursButton.disabled || hoursButton.style.display === 'none') {
            return;
        }
        if (!hoursButton.classList.contains('hours-view-btn--active')) {
            hoursButton.click();
        }
    }

    async function navigateToVlogTerminal(item) {
        if (typeof window.selectProvince !== 'function' || typeof window.selectTerminal !== 'function') {
            return false;
        }

        if (typeof window.ensureBusvasFullData === 'function') {
            try {
                await window.ensureBusvasFullData();
            } catch (e) { }
        }

        const province = findProvinceForVlogItem(item);
        if (!province) {
            return false;
        }

        try {
            await Promise.resolve(window.selectProvince(province));
        } catch (e) {
            return false;
        }

        const activeProvince = window.appData?.currentProvince || province;
        const terminal = findTerminalForVlogItem(item, activeProvince);
        if (!terminal) {
            return false;
        }

        try {
            window.selectTerminal(terminal);
        } catch (e) {
            return false;
        }

        ensureVlogTerminalScheduleVisible();
        return true;
    }

    function getCurrentProvinceIdForVlog() {
        const activeSection = document.querySelector('.section.active-section');
        if (activeSection && activeSection.id === 'home-section') {
            return null;
        }
        return window.appData?.currentProvince?.id || null;
    }

    function orderVlogItems(items, mode) {
        const list = Array.isArray(items) ? items.slice() : [];
        if (mode === 'random') {
            for (let i = list.length - 1; i > 0; i -= 1) {
                const j = Math.floor(Math.random() * (i + 1));
                [list[i], list[j]] = [list[j], list[i]];
            }
            return list;
        }
        return list.sort((a, b) => {
            const ad = new Date(a?.publishedAt || a?.fecha || 0).getTime();
            const bd = new Date(b?.publishedAt || b?.fecha || 0).getTime();
            return bd - ad;
        });
    }

    function renderVlogVideoPreview(item) {
        const platform = String(item?.platform || item?.tipo || '').toLowerCase();
        const url = item?.url || '';
        if (!url) {
            return "<div class='noticia-preview-base'>Enlace no disponible</div>";
        }

        if (platform === 'instagram') {
            const embedUrl = getInstagramEmbedUrl(url);
            if (embedUrl) {
                return "<iframe class='noticia-embed vlog-video-embed' src='" + embedUrl + "' width='100%' height='430' loading='lazy' frameborder='0' scrolling='no' allowtransparency='true'></iframe>";
            }
        }

        return "<a href='" + url + "' target='_blank' rel='noopener noreferrer' class='noticia-btn-link'>Abrir video</a>";
    }

    const VLOG_SIDEBAR_STATE = {
        loaded: false,
        loadingPromise: null,
        loadFailed: false,
        orderedItems: [],
        sponsorsData: null,
        cardsById: new Map(),
        sponsorCardsById: new Map(),
        noProvinceCard: null,
        noDataCard: null
    };

    const VLOG_RAIL_HOST_BY_SECTION = {
        'home-section': 'vlog-home-host',
        'terminal-section': 'vlog-terminal-host',
        'cooperative-section': 'vlog-cooperative-host'
    };

    function createVlogStatusCard(message) {
        const card = document.createElement('div');
        card.className = 'noticia-card noticia-web';
        card.innerHTML = "<div class='noticia-header'><i class=\"fas fa-video\"></i><span>Vlog viajeros</span></div><p class='noticia-meta noticia-meta--summary'>" + message + '</p>';
        card.style.display = 'none';
        return card;
    }

    function getCurrentVlogRailContext() {
        const activeSection = document.querySelector('.section.active-section');
        return {
            sectionId: activeSection?.id || 'home-section',
            provinceId: String(window.appData?.currentProvince?.id || '').trim(),
            terminalId: String(window.appData?.currentTerminal?.id || '').trim()
        };
    }

    function getVlogItemsForRailContext(context) {
        const scope = context || getCurrentVlogRailContext();
        const allItems = Array.isArray(VLOG_SIDEBAR_STATE.orderedItems) ? VLOG_SIDEBAR_STATE.orderedItems : [];
        const provinceId = String(scope?.provinceId || '').trim();
        const terminalId = String(scope?.terminalId || '').trim();

        if (!provinceId || scope.sectionId === 'home-section') {
            return allItems.slice();
        }

        const provinceItems = allItems.filter((item) => String(item?.provinceId || '').trim() === provinceId);
        if (scope.sectionId !== 'cooperative-section' || !terminalId) {
            return provinceItems;
        }

        const terminalItems = provinceItems.filter((item) => String(item?.terminalId || '').trim() === terminalId);
        if (!terminalItems.length) {
            return provinceItems;
        }

        const provinceWideItems = provinceItems.filter((item) => !String(item?.terminalId || '').trim());
        return [...terminalItems, ...provinceWideItems];
    }

    function buildSidebarVlogCardsCache() {
        VLOG_SIDEBAR_STATE.cardsById.clear();
        VLOG_SIDEBAR_STATE.orderedItems.forEach((item) => {
            VLOG_SIDEBAR_STATE.cardsById.set(item.id, createVlogCardElement(item));
        });

        VLOG_SIDEBAR_STATE.sponsorCardsById.clear();
        const allSponsors = ((VLOG_SIDEBAR_STATE.sponsorsData || {}).sponsors || []).filter((s) => s.active !== false);
        allSponsors.forEach((sponsor) => {
            VLOG_SIDEBAR_STATE.sponsorCardsById.set(sponsor.id, createSponsoredSidebarCardElement(sponsor));
        });

        VLOG_SIDEBAR_STATE.noDataCard = createVlogStatusCard('Sin videos por ahora.');
        VLOG_SIDEBAR_STATE.noProvinceCard = createVlogStatusCard('Sin videos para esta zona.');
    }

    function mountSidebarCards(container) {
        if (!container) return;
        container.innerHTML = '';
        VLOG_SIDEBAR_STATE.orderedItems.forEach((item) => {
            const card = VLOG_SIDEBAR_STATE.cardsById.get(item.id);
            if (card) container.appendChild(card);
        });
        if (VLOG_SIDEBAR_STATE.noDataCard) container.appendChild(VLOG_SIDEBAR_STATE.noDataCard);
        if (VLOG_SIDEBAR_STATE.noProvinceCard) container.appendChild(VLOG_SIDEBAR_STATE.noProvinceCard);
    }

    function getVlogRailSectionTitle(context) {
        if (context?.sectionId === 'terminal-section') {
            return 'Vlog del viajero en esta provincia';
        }
        if (context?.sectionId === 'cooperative-section') {
            return 'Vlog del viajero para esta ruta';
        }
        return 'Vlog del viajero';
    }

    function getVlogRailSectionSubtitle(context, items) {
        if (context?.sectionId === 'cooperative-section') {
            const hasTerminalMatches = items.some((item) => String(item?.terminalId || '').trim() === String(context?.terminalId || '').trim());
            return hasTerminalMatches
                ? 'Videos y recomendaciones relacionados con esta terminal y su provincia.'
                : 'Videos relacionados con la provincia del terminal actual.';
        }
        if (context?.sectionId === 'terminal-section') {
            return 'Explora videos destacados que corresponden a la provincia seleccionada.';
        }
        return 'Explora las publicaciones destacadas del Vlog del Viajero y desliza para ver mas.';
    }

    function getVlogRailCardDescription(item, compactTitle, provinceLabel, locationLabel) {
        const fullDescription = trimCompactText(item?.summary || item?.resumen || item?.description || item?.descripcion || '');
        if (fullDescription) {
            return fullDescription;
        }

        const description = getCompactVlogDescription(item, compactTitle, provinceLabel);
        if (description) {
            return description;
        }
        return 'Mira este video destacado del Vlog del Viajero sobre ' + locationLabel + '.';
    }

    function highlightSidebarVlogCard(card) {
        if (!card) return;
        card.classList.remove('shake-highlight');
        void card.offsetWidth;
        card.classList.add('shake-highlight');
        window.setTimeout(() => {
            card.classList.remove('shake-highlight');
        }, 1400);
    }

    function focusSidebarVlogItemById(vlogId) {
        const container = document.getElementById('noticias-list');
        if (!container || !vlogId) return false;

        const targetCard = Array.from(container.querySelectorAll('.noticia-card')).find((card) => {
            return String(card?.dataset?.vlogId || '') === String(vlogId);
        });

        if (!targetCard || targetCard.style.display === 'none') {
            return false;
        }

        targetCard.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        highlightSidebarVlogCard(targetCard);

        const focusTarget = targetCard.querySelector('.noticia-btn') || targetCard.querySelector('.noticia-location--button');
        if (focusTarget && typeof focusTarget.focus === 'function') {
            window.setTimeout(() => {
                focusTarget.focus({ preventScroll: true });
            }, 320);
        }

        return true;
    }

    function openSidebarVlogItem(item) {
        const sidebar = document.querySelector('.sidebar');
        const sidebarOverlay = document.querySelector('.sidebar-overlay');
        const container = document.getElementById('noticias-list');

        if (sidebar) {
            sidebar.classList.add('active');
        }
        if (sidebarOverlay) {
            sidebarOverlay.classList.add('active');
        }
        if (!container) {
            return Promise.resolve(false);
        }

        return ensureSidebarVlogLoaded(container)
            .then(() => {
                applySidebarVlogVisibility(container);
                return new Promise((resolve) => {
                    const focusTarget = () => {
                        resolve(focusSidebarVlogItemById(item?.id));
                    };

                    if (typeof window.requestAnimationFrame === 'function') {
                        window.requestAnimationFrame(focusTarget);
                    } else {
                        setTimeout(focusTarget, 0);
                    }
                });
            });
    }

    function createVlogRailCardElement(item) {
        if (item && item._isSponsored) {
            return createSponsoredRailCardElement(item);
        }
        const info = getVlogPlatformInfo(item?.platform || item?.tipo);
        const compactTitle = getCompactVlogTitle(item);
        const provinceLabel = getCompactProvinceLabel(item, compactTitle);
        const location = getVlogLocationParts(item);
        const locationLabel = getVlogLocationLabel(location);
        const description = getVlogRailCardDescription(item, compactTitle, provinceLabel, locationLabel);
        const url = item?.url || '#';
        const coverImage = getVlogCoverImage(item);

        const card = document.createElement('article');
        card.className = 'vlog-rail-card noticia-card ' + info.className + (coverImage ? ' vlog-card-cover vlog-rail-card--cover' : '');
        card.dataset.vlogId = String(item?.id || '');
        card.innerHTML = coverImage
            ? `
            <div class='vlog-card-cover__content'>
                <div class='vlog-rail-card__meta'>
                    <span class='vlog-rail-card__platform'>${info.icon}<span>${escapeHtml(info.label)}</span></span>
                    <span class='vlog-rail-card__location'>${escapeHtml(locationLabel)}</span>
                </div>
                <h3 class='vlog-rail-card__title'>${escapeHtml(compactTitle)}</h3>
                <p class='vlog-rail-card__description'>${escapeHtml(description)}</p>
                <div class='vlog-rail-card__footer vlog-card-cover__footer'>
                    <button type='button' class='noticia-btn vlog-rail-card__btn' style='background:${info.color}' aria-label='Abrir ${escapeHtml(compactTitle)} en el sidebar del vlog'>VER VIDEO</button>
                </div>
            </div>
        `
            : `
            <div class='vlog-rail-card__meta'>
                <span class='vlog-rail-card__platform'>${info.icon}<span>${escapeHtml(info.label)}</span></span>
                <span class='vlog-rail-card__location'>${escapeHtml(locationLabel)}</span>
            </div>
            <h3 class='vlog-rail-card__title'>${escapeHtml(compactTitle)}</h3>
            <p class='vlog-rail-card__description'>${escapeHtml(description)}</p>
            <div class='vlog-rail-card__footer'>
                <button type='button' class='noticia-btn vlog-rail-card__btn' style='background:${info.color}' aria-label='Abrir ${escapeHtml(compactTitle)} en el sidebar del vlog'>VER VIDEO</button>
            </div>
        `;

        if (coverImage) {
            applyVlogCoverImage(card, coverImage);
        }

        const actionButton = card.querySelector('.vlog-rail-card__btn');
        if (actionButton) {
            actionButton.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();

                if (actionButton.disabled) {
                    return;
                }

                actionButton.disabled = true;
                openSidebarVlogItem(item)
                    .then((focused) => {
                        if (!focused) {
                            console.warn('[VLOG] No se pudo enfocar el video del sidebar', item?.id || url);
                        }
                    })
                    .catch((error) => {
                        console.warn('[VLOG] No se pudo abrir el video del sidebar', error);
                    })
                    .finally(() => {
                        actionButton.disabled = false;
                    });
            });
        }

        return card;
    }

    function buildVlogRailSection(context, items) {
        const section = document.createElement('section');
        section.className = 'vlog-rail';
        section.innerHTML = `
            <div class='vlog-rail__header'>
                <div>
                    <h3 class='vlog-rail__title'><i class='fas fa-newspaper'></i> ${escapeHtml(getVlogRailSectionTitle(context))}</h3>
                    <p class='vlog-rail__subtitle'>${escapeHtml(getVlogRailSectionSubtitle(context, items))}</p>
                </div>
            </div>
            <div class='vlog-rail__scroller'>
                <button type='button' class='vlog-rail__arrow vlog-rail__arrow--prev' aria-label='Desplazar vlog a la izquierda'>
                    <i class='fas fa-chevron-left'></i>
                </button>
                <div class='vlog-rail__viewport'>
                    <div class='vlog-rail__track'></div>
                </div>
                <button type='button' class='vlog-rail__arrow vlog-rail__arrow--next' aria-label='Desplazar vlog a la derecha'>
                    <i class='fas fa-chevron-right'></i>
                </button>
            </div>
        `;

        const viewport = section.querySelector('.vlog-rail__viewport');
        const track = section.querySelector('.vlog-rail__track');
        const prevButton = section.querySelector('.vlog-rail__arrow--prev');
        const nextButton = section.querySelector('.vlog-rail__arrow--next');

        items.forEach((item) => {
            track.appendChild(createVlogRailCardElement(item));
        });

        const syncButtons = () => {
            if (!viewport || !prevButton || !nextButton) return;
            const maxScrollLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
            const hasOverflow = maxScrollLeft > 12;
            prevButton.hidden = !hasOverflow;
            nextButton.hidden = !hasOverflow;
            prevButton.disabled = !hasOverflow || viewport.scrollLeft <= 6;
            nextButton.disabled = !hasOverflow || viewport.scrollLeft >= maxScrollLeft - 6;
        };

        const getStep = () => Math.max(260, Math.round((viewport?.clientWidth || 0) * 0.86));

        prevButton.addEventListener('click', () => {
            viewport.scrollBy({ left: -getStep(), behavior: 'smooth' });
        });
        nextButton.addEventListener('click', () => {
            viewport.scrollBy({ left: getStep(), behavior: 'smooth' });
        });
        viewport.addEventListener('scroll', syncButtons, { passive: true });

        if (typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(() => syncButtons());
        } else {
            setTimeout(syncButtons, 0);
        }
        setTimeout(syncButtons, 120);

        return section;
    }

    function renderVlogRailForCurrentContext() {
        Object.values(VLOG_RAIL_HOST_BY_SECTION).forEach((hostId) => {
            const host = document.getElementById(hostId);
            if (!host) return;
            host.innerHTML = '';
            host.hidden = true;
        });

        const context = getCurrentVlogRailContext();
        const hostId = VLOG_RAIL_HOST_BY_SECTION[context.sectionId];
        const host = hostId ? document.getElementById(hostId) : null;
        if (!host) return;

        const organicItems = getVlogItemsForRailContext(context);
        const activeSponsors = getActiveSponsorsForContext(context);
        if (!organicItems.length && !activeSponsors.length) return;

        const sponsorRules = VLOG_SIDEBAR_STATE.sponsorsData && VLOG_SIDEBAR_STATE.sponsorsData.insertionRules;
        const items = organicItems.length
            ? intersperseSponsoredItems(organicItems, activeSponsors, sponsorRules)
            : activeSponsors.map(normalizeSponsorAsCard);

        host.appendChild(buildVlogRailSection(context, items));
        host.hidden = false;
    }

    function createVlogCardElement(item) {
        const info = getVlogPlatformInfo(item?.platform || item?.tipo);
        const preview = renderVlogVideoPreview(item);
        const location = getVlogLocationParts(item);
        const locationLabel = getVlogLocationLabel(location);
        const compactTitle = getCompactVlogTitle(item);
        const provinceLabel = getCompactProvinceLabel(item, compactTitle);
        const url = item?.url || '';
        const hasCity = Boolean(location.city && location.province);
        const canNavigateToTerminal = hasStructuredVlogTerminalTarget(item);
        const primaryLocation = escapeHtml(location.city || location.province || 'Video');
        const secondaryLocation = hasCity ? escapeHtml(location.province) : '';
        const locationMarkup = "<span class='noticia-location__city'>" + primaryLocation + '</span>'
            + (secondaryLocation ? "<span class='noticia-location__separator'>,</span><span class='noticia-location__province'>" + secondaryLocation + '</span>' : '');
        const escapedLocationLabel = escapeHtml(locationLabel);
        const locationNode = canNavigateToTerminal
            ? "<button type='button' class='noticia-location noticia-location--button' title='Ver horarios en " + escapedLocationLabel + "' aria-label='Ver horarios en " + escapedLocationLabel + "'>" + locationMarkup + '</button>'
            : "<span class='noticia-location' title='" + escapedLocationLabel + "'>" + locationMarkup + '</span>';

        const card = document.createElement('div');
        card.className = 'noticia-card ' + info.className;
        card.dataset.vlogId = String(item?.id || '');
        card.dataset.provinceId = String(item?.provinceId || '');
        card.innerHTML = `
        <div class='noticia-header'>
            ${info.icon}
            ${locationNode}
        </div>
        <div class='noticia-preview'>${preview}</div>
        ${url ? `<a href='${url}' target='_blank' rel='noopener noreferrer' class='noticia-btn' style='background:${info.color}'>Abrir reel</a>` : ''}
    `;

        if (canNavigateToTerminal) {
            const locationButton = card.querySelector('.noticia-location--button');
            if (locationButton) {
                locationButton.addEventListener('click', async (event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    if (locationButton.disabled) {
                        return;
                    }

                    locationButton.disabled = true;
                    card.classList.add('noticia-card--routing');

                    try {
                        const opened = await navigateToVlogTerminal(item);
                        if (!opened) {
                            console.warn('[VLOG] No se pudo resolver la ciudad del reel', item?.id || item);
                        }
                    } finally {
                        locationButton.disabled = false;
                        card.classList.remove('noticia-card--routing');
                    }
                });
            }
        }

        return card;
    }

    function pauseSidebarMedia(options = {}) {
        const container = document.getElementById('noticias-list');
        if (!container) return;

        const exceptIframe = options.exceptIframe || null;
        const iframes = container.querySelectorAll('iframe');
        iframes.forEach((iframe) => {
            if (exceptIframe && iframe === exceptIframe) return;
            const src = iframe.getAttribute('src');
            if (!src) return;
            iframe.setAttribute('src', 'about:blank');
            requestAnimationFrame(() => {
                iframe.setAttribute('src', src);
            });
        });
    }

    function setupSidebarMediaPauseHandlers() {
        const container = document.getElementById('noticias-list');
        if (!container || container.dataset.mediaPauseInit === '1') return;
        container.dataset.mediaPauseInit = '1';

        const pauseOtherVideos = (event) => {
            const target = event.target;
            if (!target || typeof target.closest !== 'function') return;

            const clickedIframe = target.closest('iframe');
            const card = target.closest('.noticia-card');
            const activeIframe = clickedIframe || card?.querySelector('.noticia-preview iframe') || null;
            if (!activeIframe) return;
            pauseSidebarMedia({ exceptIframe: activeIframe });
        };

        container.addEventListener('pointerdown', pauseOtherVideos, true);
        container.addEventListener('click', pauseOtherVideos, true);
    }

    function applySidebarVlogVisibility(container) {
        container.innerHTML = '';

        const currentProvinceId = getCurrentProvinceIdForVlog();
        const allItems = VLOG_SIDEBAR_STATE.orderedItems;
        const hasProvinceFilter = Boolean(currentProvinceId);

        const visibleItems = hasProvinceFilter
            ? allItems.filter((item) => String(item?.provinceId || '') === String(currentProvinceId))
            : allItems;
        const hiddenItems = hasProvinceFilter
            ? allItems.filter((item) => String(item?.provinceId || '') !== String(currentProvinceId))
            : [];

        const context = getCurrentVlogRailContext();
        const activeSponsors = getActiveSponsorsForContext(context);
        const sponsorCardsById = VLOG_SIDEBAR_STATE.sponsorCardsById;
        const rules = (VLOG_SIDEBAR_STATE.sponsorsData || {}).insertionRules;
        const firstAfter = (rules && rules.firstAdAfter != null) ? rules.firstAdAfter : 2;
        const everyN = (rules && rules.adEveryN != null) ? rules.adEveryN : 3;

        let organicCount = 0;
        let firstAdDone = false;
        let sponsorIdx = 0;

        visibleItems.forEach((item) => {
            const card = VLOG_SIDEBAR_STATE.cardsById.get(item.id);
            if (card) {
                card.style.display = '';
                container.appendChild(card);
            }
            organicCount++;
            const threshold = firstAdDone ? everyN : firstAfter;
            if (organicCount >= threshold && sponsorIdx < activeSponsors.length) {
                const sponsorCard = sponsorCardsById.get(activeSponsors[sponsorIdx % activeSponsors.length].id);
                if (sponsorCard) {
                    sponsorCard.style.display = '';
                    container.appendChild(sponsorCard);
                }
                sponsorIdx++;
                firstAdDone = true;
                organicCount = 0;
            }
        });

        if (!visibleItems.length && activeSponsors.length) {
            activeSponsors.forEach((sponsor) => {
                const sponsorCard = sponsorCardsById.get(sponsor.id);
                if (sponsorCard) {
                    sponsorCard.style.display = '';
                    container.appendChild(sponsorCard);
                }
            });
        }

        hiddenItems.forEach((item) => {
            const card = VLOG_SIDEBAR_STATE.cardsById.get(item.id);
            if (!card) return;
            card.style.display = 'none';
            container.appendChild(card);
        });

        const hasContent = allItems.length > 0 || activeSponsors.length > 0;
        if (VLOG_SIDEBAR_STATE.noDataCard) {
            VLOG_SIDEBAR_STATE.noDataCard.style.display = hasContent ? 'none' : '';
            if (!hasContent) container.appendChild(VLOG_SIDEBAR_STATE.noDataCard);
        }
        if (VLOG_SIDEBAR_STATE.noProvinceCard) {
            const showNoProvince = hasProvinceFilter && visibleItems.length === 0 && allItems.length > 0 && !activeSponsors.length;
            VLOG_SIDEBAR_STATE.noProvinceCard.style.display = showNoProvince ? '' : 'none';
            if (showNoProvince) container.appendChild(VLOG_SIDEBAR_STATE.noProvinceCard);
        }
    }

    function getActiveSponsorsForContext(context) {
        const data = VLOG_SIDEBAR_STATE.sponsorsData;
        if (!data) return [];
        const sponsors = (data.sponsors || []).filter((s) => s.active !== false);
        const provinceId = String(context?.provinceId || '').trim();
        const terminalId = String(context?.terminalId || '').trim();
        return sponsors.filter((s) => {
            const scope = s.scope || {};
            if (scope.national) return true;
            if (terminalId && Array.isArray(scope.terminalIds) && scope.terminalIds.includes(terminalId)) return true;
            if (provinceId && Array.isArray(scope.provinceIds) && scope.provinceIds.includes(provinceId)) return true;
            return false;
        }).sort((a, b) => (a.campaignOrder || 0) - (b.campaignOrder || 0));
    }

    function normalizeSponsorAsCard(sponsor) {
        return {
            id: sponsor.id,
            _isSponsored: true,
            _label: sponsor.label || 'Publicidad',
            _advertiser: sponsor.advertiser || '',
            platform: (sponsor.reel && sponsor.reel.platform) || 'instagram',
            url: (sponsor.reel && sponsor.reel.url) || '',
            coverImage: (sponsor.reel && sponsor.reel.coverImage) || '',
            title: (sponsor.reel && sponsor.reel.title) || sponsor.advertiser || '',
            description: (sponsor.reel && sponsor.reel.description) || '',
            cityName: '',
            provinceId: '',
            terminalId: ''
        };
    }

    function intersperseSponsoredItems(organicItems, sponsors, rules) {
        if (!sponsors.length) return organicItems;
        const firstAfter = (rules && rules.firstAdAfter != null) ? rules.firstAdAfter : 2;
        const everyN = (rules && rules.adEveryN != null) ? rules.adEveryN : 3;
        const result = [];
        let organicSinceLastAd = 0;
        let firstAdDone = false;
        let sponsorIdx = 0;

        for (let i = 0; i < organicItems.length; i++) {
            result.push(organicItems[i]);
            organicSinceLastAd++;
            const threshold = firstAdDone ? everyN : firstAfter;
            if (organicSinceLastAd >= threshold) {
                result.push(normalizeSponsorAsCard(sponsors[sponsorIdx % sponsors.length]));
                sponsorIdx++;
                firstAdDone = true;
                organicSinceLastAd = 0;
            }
        }
        return result;
    }

    function createSponsoredRailCardElement(item) {
        const info = getVlogPlatformInfo(item.platform || 'instagram');
        const title = trimCompactText(item.title || item._advertiser || '');
        const description = trimCompactText(item.description || '');
        const url = item.url || '#';
        const coverImage = getVlogCoverImage(item);
        const label = item._label || 'Publicidad';
        const advertiser = item._advertiser || '';

        const card = document.createElement('article');
        card.className = 'vlog-rail-card noticia-card ' + info.className
            + (coverImage ? ' vlog-card-cover vlog-rail-card--cover' : '')
            + ' vlog-rail-card--sponsored';
        card.dataset.vlogId = String(item.id || '');

        const labelBadge = "<span class='vlog-rail-card__sponsored-badge'>" + escapeHtml(label) + '</span>';
        const metaRow = "<div class='vlog-rail-card__meta'>" + labelBadge + "<span class='vlog-rail-card__location'>" + escapeHtml(advertiser) + '</span></div>';
        const titleRow = title ? "<h3 class='vlog-rail-card__title'>" + escapeHtml(title) + '</h3>' : '';
        const descRow = description ? "<p class='vlog-rail-card__description'>" + escapeHtml(description) + '</p>' : '';
        const btnHref = url !== '#' ? escapeHtml(url) : '#';
        const footerClass = 'vlog-rail-card__footer' + (coverImage ? ' vlog-card-cover__footer' : '');
        const footerRow = "<div class='" + footerClass + "'><a href='" + btnHref + "' target='_blank' rel='noopener noreferrer sponsored' class='noticia-btn vlog-rail-card__btn' style='background:" + info.color + "'>VER REEL</a></div>";

        if (coverImage) {
            card.innerHTML = "<div class='vlog-card-cover__content'>" + metaRow + titleRow + descRow + footerRow + '</div>';
            applyVlogCoverImage(card, coverImage);
        } else {
            card.innerHTML = metaRow + titleRow + descRow + footerRow;
        }

        return card;
    }

    function createSponsoredSidebarCardElement(sponsor) {
        const normalizedItem = normalizeSponsorAsCard(sponsor);
        const info = getVlogPlatformInfo(normalizedItem.platform || 'instagram');
        const preview = renderVlogVideoPreview(normalizedItem);
        const url = normalizedItem.url || '';
        const label = normalizedItem._label || 'Publicidad';
        const advertiser = normalizedItem._advertiser || '';

        const card = document.createElement('div');
        card.className = 'noticia-card ' + info.className + ' sidebar-sponsor-card';
        card.dataset.sponsorId = String(sponsor.id || '');

        const locationNode = "<span class='noticia-location'>"
            + "<span class='noticia-location__city'>" + escapeHtml(label) + '</span>'
            + (advertiser ? "<span class='noticia-location__separator'>,</span><span class='noticia-location__province'>" + escapeHtml(advertiser) + '</span>' : '')
            + '</span>';

        card.innerHTML =
            "<div class='noticia-header'>" + info.icon + locationNode + '</div>' +
            "<div class='noticia-preview'>" + preview + '</div>' +
            (url ? "<a href='" + escapeHtml(url) + "' target='_blank' rel='noopener noreferrer sponsored' class='noticia-btn' style='background:" + info.color + "'>Abrir reel</a>" : '');

        return card;
    }

    function ensureSidebarVlogLoaded(container) {
        if (VLOG_SIDEBAR_STATE.loaded) {
            if (container) {
                mountSidebarCards(container);
            }
            return Promise.resolve();
        }

        if (VLOG_SIDEBAR_STATE.loadingPromise) {
            return VLOG_SIDEBAR_STATE.loadingPromise;
        }

        VLOG_SIDEBAR_STATE.loadingPromise = Promise.all([
            fetch(getVersionedLocalUrl('/data/vlog.json'), { cache: 'no-cache' }).then((res) => res.json()),
            fetch(getVersionedLocalUrl('/data/sponsors.json'), { cache: 'no-cache' }).then((res) => res.json()).catch(() => ({ sponsors: [], insertionRules: {} }))
        ])
            .then(([payload, sponsorsPayload]) => {
                const allItems = Array.isArray(payload?.items) ? payload.items : [];
                const mode = String(payload?.settings?.homeMode || 'published').toLowerCase() === 'random' ? 'random' : 'published';
                const normalizedItems = allItems.map((item, index) => normalizeVlogItem(item, index));
                const ordered = orderVlogItems(normalizedItems, mode);

                VLOG_SIDEBAR_STATE.orderedItems = ordered;
                VLOG_SIDEBAR_STATE.sponsorsData = sponsorsPayload || { sponsors: [], insertionRules: {} };
                buildSidebarVlogCardsCache();

                if (container) {
                    mountSidebarCards(container);
                }

                VLOG_SIDEBAR_STATE.loaded = true;
                VLOG_SIDEBAR_STATE.loadFailed = false;
            })
            .catch(() => {
                VLOG_SIDEBAR_STATE.loadFailed = true;
                throw new Error('VLOG_FEED_LOAD_FAILED');
            })
            .finally(() => {
                VLOG_SIDEBAR_STATE.loadingPromise = null;
            });

        return VLOG_SIDEBAR_STATE.loadingPromise;
    }

    function renderSidebarVlog() {
        const container = document.getElementById('noticias-list');
        if (!container) return;

        const sidebar = document.querySelector('.sidebar');
        if (sidebar && !sidebar.classList.contains('active')) return;

        ensureSidebarVlogLoaded(container)
            .then(() => {
                applySidebarVlogVisibility(container);
            })
            .catch(() => {
                if (!VLOG_SIDEBAR_STATE.loaded) {
                    container.innerHTML = "<div class='noticia-card noticia-web'><div class='noticia-header'><i class=\"fas fa-video\"></i><span>Vlog viajeros</span></div><p class='noticia-meta noticia-meta--summary'>No se pudo cargar el vlog.</p></div>";
                }
            });
    }

    function renderContextualVlogRail() {
        ensureSidebarVlogLoaded()
            .then(() => {
                renderVlogRailForCurrentContext();
            })
            .catch(() => {
                Object.values(VLOG_RAIL_HOST_BY_SECTION).forEach((hostId) => {
                    const host = document.getElementById(hostId);
                    if (!host) return;
                    host.innerHTML = '';
                    host.hidden = true;
                });
            });
    }

    function initSidebarVlog() {
        if (window.__BUSVAS_SIDEBAR_VLOG_READY__) return;
        setupSidebarMediaPauseHandlers();
        window.renderSidebarVlog = renderSidebarVlog;
        window.renderVlogRailForCurrentContext = renderContextualVlogRail;
        window.pauseSidebarMedia = pauseSidebarMedia;
        window.__BUSVAS_SIDEBAR_VLOG_READY__ = true;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSidebarVlog, { once: true });
    } else {
        initSidebarVlog();
    }
})();