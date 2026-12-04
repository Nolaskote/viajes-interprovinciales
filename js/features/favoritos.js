(function () {
  'use strict';

  const STORAGE_KEY = 'busvas_favorite_routes_v1';
  const MANUAL_SOURCE = 'manual';
  const SEARCH_AUTO_SOURCE = 'search-auto';
  // Distinta de SEARCH_AUTO_SOURCE a propósito: syncSearchFavoriteRoutes()
  // reemplaza TODAS las rutas 'search-auto' en cada búsqueda normal, y una
  // sugerencia de transbordo no siempre viaja junto con esa llamada (puede
  // llegar antes o después). Con una fuente separada, una no le borra la
  // otra por accidente.
  const CONNECTION_AUTO_SOURCE = 'connection-auto';
  // Fuente para el aviso de "ruta con salidas muy frecuentes" (ver
  // FREQUENT_DIRECT_ROUTES en search.js). Separada de las demás por la misma
  // razón que CONNECTION_AUTO_SOURCE: puede llegar en un momento distinto y
  // no debe pisar ni ser pisada por rutas normales o de transbordo.
  const NOTICE_AUTO_SOURCE = 'notice-auto';
  let favoriteRoutes = [];
  const expandedScheduleKeys = new Set();

  // Element refs
  let favoriteModal = null;
  let favoriteModalHeader = null;
  let favoriteList = null;
  let toggleFavoriteModalBtn = null;
  let favoriteTimingRefreshId = null;
  let favoriteScrollShadowTop = null;
  let favoriteScrollShadowBottom = null;
  let favoriteScrollHintTop = null;
  let favoriteScrollHintBottom = null;

  function isSearchAutoRoute(route) {
    return Boolean(route && route.source === SEARCH_AUTO_SOURCE);
  }

  function isConnectionRoute(route) {
    return Boolean(route && route.type === 'connection');
  }

  function isNoticeRoute(route) {
    return Boolean(route && route.type === 'notice');
  }

  function normalizeConnectionLeg(leg) {
    const horarios = Array.isArray(leg && leg.horarios)
      ? leg.horarios.map(item => String(item || '').trim()).filter(Boolean)
      : [];
    return {
      coop: String(leg && leg.coop ? leg.coop : ''),
      origen: String(leg && leg.origen ? leg.origen : ''),
      destino: String(leg && leg.destino ? leg.destino : ''),
      hora: String(leg && leg.hora ? leg.hora : ''),
      precio: leg && leg.precio != null ? String(leg.precio) : '',
      horarios: Array.from(new Set(horarios))
    };
  }

  function buildRouteKey(route) {
    if (isConnectionRoute(route)) {
      const legs = Array.isArray(route.legs) ? route.legs : [];
      return ['connection', ...legs.map(l => [l.coop, l.origen, l.destino, l.hora].join('|'))]
        .join('||').toLowerCase();
    }
    if (isNoticeRoute(route)) {
      return ['notice', route.origen, route.destino, route.message].join('|').toLowerCase();
    }
    return [
      route && route.coop ? route.coop : '',
      route && route.origen ? route.origen : '',
      route && route.destino ? route.destino : '',
      route && route.hora ? route.hora : '',
      route && route.precio ? route.precio : ''
    ].join('|').toLowerCase();
  }

  function normalizeFavoriteRoute(route, fallbackSource) {
    const rawSource = String(route && route.source ? route.source : fallbackSource || MANUAL_SOURCE).trim();

    if (route && route.type === 'connection') {
      const legs = Array.isArray(route.legs) ? route.legs.map(normalizeConnectionLeg) : [];
      return {
        type: 'connection',
        viaNombre: String(route.viaNombre || (legs[0] && legs[0].destino) || ''),
        origen: String(route.origen || (legs[0] && legs[0].origen) || ''),
        destino: String(route.destino || (legs[1] && legs[1].destino) || ''),
        legs,
        favorito: Boolean(route.favorito),
        source: rawSource === CONNECTION_AUTO_SOURCE ? CONNECTION_AUTO_SOURCE : MANUAL_SOURCE,
        generatedAt: Number(route.generatedAt) || Date.now(),
        autoPinned: Boolean(route.autoPinned)
      };
    }

    if (route && route.type === 'notice') {
      return {
        type: 'notice',
        origen: String(route.origen || ''),
        destino: String(route.destino || ''),
        message: String(route.message || ''),
        source: rawSource === NOTICE_AUTO_SOURCE ? NOTICE_AUTO_SOURCE : MANUAL_SOURCE,
        generatedAt: Number(route.generatedAt) || Date.now()
      };
    }

    const horarios = Array.isArray(route && route.horarios)
      ? route.horarios.map(item => String(item || '').trim()).filter(Boolean)
      : [];
    return {
      coop: String(route && route.coop ? route.coop : ''),
      origen: String(route && route.origen ? route.origen : ''),
      destino: String(route && route.destino ? route.destino : ''),
      hora: String(route && route.hora ? route.hora : ''),
      precio: route && route.precio != null ? String(route.precio) : '',
      favorito: Boolean(route && route.favorito),
      source: rawSource === SEARCH_AUTO_SOURCE ? SEARCH_AUTO_SOURCE : MANUAL_SOURCE,
      nextDepartureText: String(route && route.nextDepartureText ? route.nextDepartureText : ''),
      generatedAt: Number(route && route.generatedAt) || Date.now(),
      autoPinned: Boolean(route && route.autoPinned),
      horarios: Array.from(new Set(horarios))
    };
  }

  function loadFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      favoriteRoutes = Array.isArray(parsed)
        ? parsed.map(route => normalizeFavoriteRoute(route, MANUAL_SOURCE))
        : [];
    } catch (e) {
      favoriteRoutes = [];
    }
  }
  function saveToStorage() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(favoriteRoutes)); } catch (e) {}
  }

  function parseTimeToMinutes(str) {
    if (!str) return null;
    const text = String(str).trim().toLowerCase();
    if (!text) return null;
    const match = text.match(/(\d{1,2})(?:[:h](\d{2}))?\s*(am|pm)?/);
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
    if (!Number.isFinite(deltaMinutes)) return '';
    if (deltaMinutes <= 0 && !wrapsToNextDay) return 'sale ahora';

    const hours = Math.floor(deltaMinutes / 60);
    const minutes = deltaMinutes % 60;
    const parts = [];

    if (hours > 0) parts.push(hours + ' h');
    if (minutes > 0) parts.push(minutes + ' min');
    if (!parts.length) parts.push('menos de 1 min');

    return (wrapsToNextDay ? 'mañana en ' : 'sale en ') + parts.join(' ');
  }

  // Arma el contenido de una tarjeta de transbordo (2 tramos en un solo
  // "boleto"), reusando las mismas clases visuales del resto de la tarjeta
  // (favorite-route / favorite-hour) para que se vea igual de familiar, solo
  // que repetido una vez por tramo. IMPORTANTE: el nombre de cada
  // cooperativa va envuelto en su propio <span class="favorite-coop"> (y
  // NADA MÁS lleva esa clase, ni el título "Transbordo vía X") porque
  // modif.js busca exactamente esa clase dentro de .favorite-route-card
  // para enmascarar el nombre completo de cooperativas sin permiso. Si esa
  // clase se pone en otro texto, el algoritmo de enmascarado termina
  // procesando lo que no debe y deja el nombre real sin tocar.
  function buildConnectionInfoHtml(route) {
    const legs = Array.isArray(route.legs) ? route.legs : [];
    const leg1 = legs[0] || {};
    const leg2 = legs[1] || {};
    const legHtml = (leg, index) => `
      <div class="favorite-connection-leg">
        <span class="favorite-connection-leg-label">${index}) <span class="favorite-coop">${escapeHtml(leg.coop || 'Cooperativa')}</span></span>
        <span class="favorite-route">
          <a href="#" class="favorite-city-link" data-city="${escapeHtml(leg.origen)}" data-destination="${escapeHtml(leg.destino)}" title="Ir a ${escapeHtml(leg.origen)}">${escapeHtml(leg.origen)}</a>
          →
          <a href="#" class="favorite-city-link" data-city="${escapeHtml(leg.destino)}" data-destination="${escapeHtml(leg.origen)}" title="Ir a ${escapeHtml(leg.destino)}">${escapeHtml(leg.destino)}</a>
        </span>
        <span class="favorite-hour">${escapeHtml(leg.hora || '')}${leg.precio ? ' • $' + escapeHtml(leg.precio) : ''}</span>
      </div>
    `;
    return `
      <div class="favorite-route-header">
        <span class="favorite-connection-title"><i class="fas fa-shuffle" aria-hidden="true"></i> Transbordo vía ${escapeHtml(route.viaNombre || leg1.destino || '')}</span>
      </div>
      <div class="favorite-connection-legs">
        ${legHtml(leg1, 1)}
        ${legHtml(leg2, 2)}
        <div class="favorite-connection-arrow"><i class="fas fa-arrow-down" aria-hidden="true"></i></div>
      </div>
      <p class="favorite-connection-note">No hay bus directo. Revisa que el segundo bus salga después de que llegue el primero.</p>
    `;
  }

  // Arma el contenido de la tarjeta de aviso "ruta con salidas muy
  // frecuentes" (ver FREQUENT_DIRECT_ROUTES en search.js): sin horarios ni
  // tramos, solo un mensaje explicando que hay que preguntar en el terminal.
  function buildNoticeInfoHtml(route) {
    return `
      <div class="favorite-route-header">
        <span class="favorite-notice-title"><i class="fas fa-bus" aria-hidden="true"></i> Bus directo frecuente</span>
      </div>
      <p class="favorite-notice-message">${escapeHtml(route.message || '')}</p>
    `;
  }

  function getRouteSchedules(route) {
    const storedSchedules = Array.isArray(route && route.horarios)
      ? route.horarios.map(item => String(item || '').trim()).filter(Boolean)
      : [];

    if (storedSchedules.length) {
      return Array.from(new Set(storedSchedules));
    }

    try {
      const matchedSchedules = Array.from(document.querySelectorAll('.time')).filter(timeEl => {
        const sameCoop = (timeEl.dataset.coop || timeEl.getAttribute('data-coop') || '') === (route && route.coop || '');
        const sameOrigin = (timeEl.dataset.origen || timeEl.getAttribute('data-origen') || '') === (route && route.origen || '');
        const sameDestino = (timeEl.dataset.destino || timeEl.getAttribute('data-destino') || '') === (route && route.destino || '');
        const routePrice = String(route && route.precio != null ? route.precio : '');
        const timePrice = String(timeEl.dataset.precio || timeEl.getAttribute('data-precio') || '');
        const samePrice = !routePrice || routePrice === timePrice;
        return sameCoop && sameOrigin && sameDestino && samePrice;
      }).map(timeEl => String(timeEl.dataset.hora || timeEl.getAttribute('data-hora') || timeEl.textContent || '').trim()).filter(Boolean);

      if (matchedSchedules.length) {
        const normalized = Array.from(new Set(matchedSchedules));
        route.horarios = normalized;
        return normalized;
      }
    } catch (e) { }

    return route && route.hora ? [String(route.hora).trim()].filter(Boolean) : [];
  }

  function normalizeScheduleLabel(value) {
    return String(value || '').trim();
  }

  function getFavoriteRouteDepartureSnapshot(route) {
    const schedules = getRouteSchedules(route);
    let bestMatch = null;
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    schedules.forEach((hour, index) => {
      const minutes = parseTimeToMinutes(hour);
      if (minutes == null) return;

      let deltaMinutes = minutes - nowMinutes;
      let wrapsToNextDay = false;
      if (deltaMinutes < 0) {
        deltaMinutes += 24 * 60;
        wrapsToNextDay = true;
      }

      if (!bestMatch || deltaMinutes < bestMatch.sortKey) {
        bestMatch = {
          sortKey: deltaMinutes,
          label: formatDepartureDelta(deltaMinutes, wrapsToNextDay),
          rawHour: hour,
          scheduleIndex: index,
          schedules
        };
      }
    });

    if (!bestMatch) {
      return {
        sortKey: Number.MAX_SAFE_INTEGER,
        label: '',
        rawHour: String(route && route.hora ? route.hora : ''),
        scheduleIndex: -1,
        schedules
      };
    }

    return bestMatch;
  }

  function getFavoriteRouteDisplayHour(route, departureSnapshot) {
    const selectedHour = normalizeScheduleLabel(route && route.hora ? route.hora : '');
    if (!isSearchAutoRoute(route)) {
      return selectedHour;
    }

    const departure = departureSnapshot || getFavoriteRouteDepartureSnapshot(route);
    if (departure && departure.rawHour) {
      return normalizeScheduleLabel(departure.rawHour);
    }

    const fallbackSchedules = Array.isArray(departure && departure.schedules)
      ? departure.schedules
      : getRouteSchedules(route);

    if (Array.isArray(fallbackSchedules) && fallbackSchedules.length) {
      return normalizeScheduleLabel(fallbackSchedules[0]);
    }

    return selectedHour;
  }

  function sortFavoriteRoutesByDeparture() {
    favoriteRoutes.forEach(route => {
      const departure = getFavoriteRouteDepartureSnapshot(route);
      route.horarios = departure.schedules || route.horarios || [];
      route.__departureSortKey = departure.sortKey;
      route.__departureLabel = departure.label;
      route.__departureHour = departure.rawHour;
      route.nextDepartureText = departure.label;
    });

    favoriteRoutes.sort((left, right) => {
      const leftSort = Number.isFinite(left.__departureSortKey) ? left.__departureSortKey : Number.MAX_SAFE_INTEGER;
      const rightSort = Number.isFinite(right.__departureSortKey) ? right.__departureSortKey : Number.MAX_SAFE_INTEGER;
      const delta = leftSort - rightSort;
      if (delta !== 0) return delta;

      const coopCompare = String(left.coop || '').localeCompare(String(right.coop || ''), 'es', { sensitivity: 'base' });
      if (coopCompare !== 0) return coopCompare;

      return String(left.destino || '').localeCompare(String(right.destino || ''), 'es', { sensitivity: 'base' });
    });

    favoriteRoutes.forEach(route => {
      delete route.__departureSortKey;
      delete route.__departureLabel;
      delete route.__departureHour;
    });
  }

  // Envuelve la lista en un contenedor de posicionamiento y agrega los dos
  // "degradados" (arriba/abajo) que insinúan que hay más rutas guardadas
  // fuera de la vista. Es idempotente: no duplica nada si ya se llamó antes.
  function ensureFavoriteScrollShadows() {
    if (!favoriteList || !favoriteList.parentNode) return;
    let wrap = favoriteList.parentNode;
    if (!wrap.classList || !wrap.classList.contains('favorite-routes-list-wrap')) {
      wrap = document.createElement('div');
      wrap.className = 'favorite-routes-list-wrap';
      favoriteList.parentNode.insertBefore(wrap, favoriteList);
      wrap.appendChild(favoriteList);
    }

    favoriteScrollShadowTop = wrap.querySelector('.favorite-scroll-shadow--top');
    if (!favoriteScrollShadowTop) {
      favoriteScrollShadowTop = document.createElement('div');
      favoriteScrollShadowTop.className = 'favorite-scroll-shadow favorite-scroll-shadow--top';
      favoriteScrollShadowTop.setAttribute('aria-hidden', 'true');
      wrap.appendChild(favoriteScrollShadowTop);
    }

    favoriteScrollShadowBottom = wrap.querySelector('.favorite-scroll-shadow--bottom');
    if (!favoriteScrollShadowBottom) {
      favoriteScrollShadowBottom = document.createElement('div');
      favoriteScrollShadowBottom.className = 'favorite-scroll-shadow favorite-scroll-shadow--bottom';
      favoriteScrollShadowBottom.setAttribute('aria-hidden', 'true');
      wrap.appendChild(favoriteScrollShadowBottom);
    }

    // PRUEBA (2026-08-31): flechita centrada de 3 chevrons en cascada
    // (refuerzan la misma señal que la sombra). Si se revierte, volver a
    // un solo '<i>' por flechita, alineado a la derecha (ver favoritos.css).
    favoriteScrollHintTop = wrap.querySelector('.favorite-scroll-hint--top');
    if (!favoriteScrollHintTop) {
      favoriteScrollHintTop = document.createElement('div');
      favoriteScrollHintTop.className = 'favorite-scroll-hint favorite-scroll-hint--top';
      favoriteScrollHintTop.setAttribute('aria-hidden', 'true');
      favoriteScrollHintTop.innerHTML = '<i class="fas fa-chevron-up"></i><i class="fas fa-chevron-up"></i><i class="fas fa-chevron-up"></i>';
      wrap.appendChild(favoriteScrollHintTop);
    }

    favoriteScrollHintBottom = wrap.querySelector('.favorite-scroll-hint--bottom');
    if (!favoriteScrollHintBottom) {
      favoriteScrollHintBottom = document.createElement('div');
      favoriteScrollHintBottom.className = 'favorite-scroll-hint favorite-scroll-hint--bottom';
      favoriteScrollHintBottom.setAttribute('aria-hidden', 'true');
      favoriteScrollHintBottom.innerHTML = '<i class="fas fa-chevron-down"></i><i class="fas fa-chevron-down"></i><i class="fas fa-chevron-down"></i>';
      wrap.appendChild(favoriteScrollHintBottom);
    }

    if (!favoriteList.dataset.scrollShadowBound) {
      favoriteList.dataset.scrollShadowBound = '1';
      favoriteList.addEventListener('scroll', updateFavoriteScrollShadows, { passive: true });
      window.addEventListener('resize', updateFavoriteScrollShadows, { passive: true });
    }
  }

  // La opacidad de cada sombra es proporcional a cuánto se alcanzó a
  // desplazar desde ese borde (no es un simple si/no): entre más lejos del
  // tope, más marcada la sombra, hasta FADE_DISTANCE px, donde llega a su
  // máximo. Así se "va apagando" suavemente en vez de desaparecer de golpe.
  function updateFavoriteScrollShadows() {
    if (!favoriteList || !favoriteScrollShadowTop || !favoriteScrollShadowBottom) return;
    const FADE_DISTANCE = 28;
    const maxScroll = favoriteList.scrollHeight - favoriteList.clientHeight;

    if (maxScroll <= 1) {
      favoriteScrollShadowTop.style.opacity = '0';
      favoriteScrollShadowBottom.style.opacity = '0';
      if (favoriteScrollHintTop) favoriteScrollHintTop.style.opacity = '0';
      if (favoriteScrollHintBottom) favoriteScrollHintBottom.style.opacity = '0';
      if (favoriteModal) favoriteModal.style.setProperty('--favorite-bottom-stretch', '0');
      return;
    }

    const scrollTop = favoriteList.scrollTop;
    const topOpacity = Math.max(0, Math.min(1, scrollTop / FADE_DISTANCE));
    const bottomOpacity = Math.max(0, Math.min(1, (maxScroll - scrollTop) / FADE_DISTANCE));

    favoriteScrollShadowTop.style.opacity = String(topOpacity);
    favoriteScrollShadowBottom.style.opacity = String(bottomOpacity);
    // Misma señal para la flechita: aparece/desaparece junto con su sombra.
    if (favoriteScrollHintTop) favoriteScrollHintTop.style.opacity = String(topOpacity);
    if (favoriteScrollHintBottom) favoriteScrollHintBottom.style.opacity = String(bottomOpacity);

    // "Jalón" del contenedor completo (el panel de Rutas guardadas, no un
    // boleto suelto): bottomOpacity llega a 0 justo cuando se toca fondo,
    // así que (1 - bottomOpacity) crece de 0 a 1 a medida que el usuario se
    // acerca al final de la lista, y baja a 0 en cuanto vuelve a subir. La
    // variable se fija en favoriteModal (no en favoriteList) porque las
    // custom properties de CSS solo heredan hacia los descendientes, y
    // .favorite-modal necesita leerla sobre sí mismo.
    const bottomStretch = 1 - bottomOpacity;
    if (favoriteModal) favoriteModal.style.setProperty('--favorite-bottom-stretch', String(bottomStretch));
  }

  function ensureModalExists() {
    favoriteModal = document.getElementById('favorite-routes-modal');
    if (favoriteModal) {
      favoriteModal.classList.add('favorite-modal');
      favoriteModalHeader = favoriteModal.querySelector('.favorite-modal-header');
      favoriteList = favoriteModal.querySelector('.favorite-routes-list') || favoriteModal.querySelector('#favorite-routes-list');
      toggleFavoriteModalBtn = favoriteModal.querySelector('.toggle-favorite-modal') || favoriteModal.querySelector('#toggle-favorite-modal');
      ensureFavoriteScrollShadows();

      // Asegurar que el logo existe en el header
      if (favoriteModalHeader && !favoriteModalHeader.querySelector('.favorite-logo-img')) {
        const logo = document.createElement('img');
        logo.src = '/img/logos/busvasLogo2.png';
        logo.alt = 'BusVas';
        logo.className = 'favorite-logo-img';
        logo.width = 755;
        logo.height = 158;
        logo.decoding = 'async';
        
        // Buscar donde insertar el logo (entre el título y el último elemento)
        const children = Array.from(favoriteModalHeader.children);
        
        if (children.length >= 2) {
          // Insertar antes del último elemento (el botón de toggle)
          favoriteModalHeader.insertBefore(logo, children[children.length - 1]);
        } else if (children.length === 1) {
          // Si solo hay un hijo, agregar al final
          favoriteModalHeader.appendChild(logo);
        }
      }
      return;
    }

    // build minimal DOM that relies on favoritos.css (no inline styles)
    favoriteModal = document.createElement('div');
    favoriteModal.id = 'favorite-routes-modal';
    favoriteModal.className = 'favorite-modal minimized';

    favoriteModalHeader = document.createElement('div');
    favoriteModalHeader.className = 'favorite-modal-header';
    favoriteModalHeader.innerHTML = `
      <div class="favorite-modal-title"><i class="fas fa-star" aria-hidden="true"></i><span style="margin-left:.5rem">Rutas Guardadas</span></div>
      <img src="/img/logos/busvasLogo2.png" alt="BusVas" class="favorite-logo-img" width="755" height="158" decoding="async">
      <div><button class="toggle-favorite-modal" id="toggle-favorite-modal" aria-label="toggle favorites"><i class="fas fa-chevron-up"></i></button></div>
    `;
    toggleFavoriteModalBtn = favoriteModalHeader.querySelector('.toggle-favorite-modal');

    favoriteList = document.createElement('div');
    favoriteList.className = 'favorite-routes-list';
    favoriteList.id = 'favorite-routes-list';

    favoriteModal.appendChild(favoriteModalHeader);
    favoriteModal.appendChild(favoriteList);
    document.body.appendChild(favoriteModal);
    ensureFavoriteScrollShadows();
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s]));
  }

  function setTimeActiveForRoute(route, active) {
    try {
      const times = document.querySelectorAll('.time');
      times.forEach(t => {
        const match =
          (t.dataset.coop || t.getAttribute('data-coop') || '') === (route.coop || '') &&
          (t.dataset.origen || t.getAttribute('data-origen') || '') === (route.origen || '') &&
          (t.dataset.destino || t.getAttribute('data-destino') || '') === (route.destino || '') &&
          (t.dataset.hora || t.getAttribute('data-hora') || '') === (route.hora || '') &&
          (t.dataset.precio || t.getAttribute('data-precio') || '') === (route.precio || '');
        if (match) {
          if (active) t.classList.add('active-time');
          else t.classList.remove('active-time');
        }
      });
    } catch (e) { /* ignore */ }
  }

  // Nueva función: agregar/quitar corazón visual en los horarios
  function toggleHeartIconOnTime(route, show) {
    try {
      const times = document.querySelectorAll('.time');
      
      let foundMatch = false;
      times.forEach(t => {
        const match =
          (t.dataset.coop || t.getAttribute('data-coop') || '') === (route.coop || '') &&
          (t.dataset.origen || t.getAttribute('data-origen') || '') === (route.origen || '') &&
          (t.dataset.destino || t.getAttribute('data-destino') || '') === (route.destino || '') &&
          (t.dataset.hora || t.getAttribute('data-hora') || '') === (route.hora || '') &&
          (t.dataset.precio || t.getAttribute('data-precio') || '') === (route.precio || '');
        
        if (match) {
          foundMatch = true;
          // Buscar si ya existe el corazón
          let heartIcon = t.querySelector('.time-heart-icon');
          
          if (show && !heartIcon) {
            // Crear el corazón
            heartIcon = document.createElement('i');
            heartIcon.className = 'fas fa-heart time-heart-icon';
            heartIcon.setAttribute('aria-hidden', 'true');
            
            // Posicionar relativo al elemento padre
            if (t.style.position !== 'relative' && t.style.position !== 'absolute') {
              t.style.position = 'relative';
            }
            
            t.appendChild(heartIcon);
          } else if (!show && heartIcon) {
            // Quitar el corazón
            heartIcon.remove();
          }
        }
      });
      
      if (!foundMatch) {
        console.warn('No se encontró ningún horario que coincida con:', route);
      }
    } catch (e) { console.warn('Error toggling heart icon:', e); }
  }

  function renderFavoriteRoutes() {
    if (!favoriteList) return;
    sortFavoriteRoutesByDeparture();
    favoriteList.innerHTML = '';

    if (!favoriteRoutes.length) {
      const empty = document.createElement('div');
      empty.className = 'favorite-empty';
      empty.textContent = 'No hay rutas guardadas.';
      favoriteList.appendChild(empty);
      syncFavoriteModalVisibility();
      updateFavoriteScrollShadows();
      return;
    }

    favoriteRoutes.forEach((route, idx) => {
      const isConnection = isConnectionRoute(route);
      const isNotice = isNoticeRoute(route);
      const routeKey = buildRouteKey(route);

      const card = document.createElement('div');
      card.className = 'favorite-route-card';
      if (isSearchAutoRoute(route)) {
        card.classList.add('favorite-route-card--search-auto');
      }
      if (isConnection) {
        card.classList.add('favorite-route-card--connection');
      }
      if (isNotice) {
        card.classList.add('favorite-route-card--notice');
      }

      const info = document.createElement('div');
      info.className = 'favorite-route-info';

      let schedulesPanelHtml = '';

      if (isConnection) {
        info.innerHTML = buildConnectionInfoHtml(route);
      } else if (isNotice) {
        info.innerHTML = buildNoticeInfoHtml(route);
      } else {
        const schedules = getRouteSchedules(route);
        const departure = getFavoriteRouteDepartureSnapshot(route);
        const isExpanded = expandedScheduleKeys.has(routeKey);
        const displayHour = getFavoriteRouteDisplayHour(route, departure);
        const nextDepartureHour = normalizeScheduleLabel(departure.rawHour || displayHour || route.hora || '');
        const nextDepartureText = departure.label
          ? `${escapeHtml(nextDepartureHour)}${departure.label ? ' • ' + escapeHtml(departure.label) : ''}`
          : escapeHtml(nextDepartureHour);
        const metaHtml = nextDepartureText
          ? `<span class="favorite-route-meta favorite-route-meta--search"><span class="favorite-route-meta-label">Próxima salida</span><span class="favorite-route-meta-value">${nextDepartureText}</span></span>`
          : '';
        const pinnedBadgeHtml = route.autoPinned
          ? '<span class="favorite-route-meta favorite-route-meta--manualized">Guardada desde búsqueda</span>'
          : '';
        const schedulesButtonHtml = schedules.length > 1
          ? `<button type="button" class="favorite-schedules-toggle" data-route-key="${escapeHtml(routeKey)}" aria-expanded="${isExpanded ? 'true' : 'false'}">${isExpanded ? 'Ocultar horarios' : 'Ver más horarios'}</button>`
          : '';
        schedulesPanelHtml = schedules.length
          ? `<div class="favorite-schedules-panel${isExpanded ? ' is-expanded' : ''}" ${isExpanded ? '' : 'hidden'}>${schedules.map((hour) => `<span class="favorite-schedule-chip${normalizeScheduleLabel(hour) === nextDepartureHour && nextDepartureHour ? ' favorite-schedule-chip--next' : ''}">${escapeHtml(hour)}</span>`).join('')}</div>`
          : '';
        info.innerHTML = `
          <div class="favorite-route-header">
            <span class="favorite-coop">${escapeHtml(route.coop)}</span>
          </div>
          <span class="favorite-route">
            <a href="#" class="favorite-city-link" data-city="${escapeHtml(route.origen)}" data-destination="${escapeHtml(route.destino)}" title="Ir a ${escapeHtml(route.origen)}">${escapeHtml(route.origen)}</a>
            →
            <a href="#" class="favorite-city-link" data-city="${escapeHtml(route.destino)}" data-destination="${escapeHtml(route.origen)}" title="Ir a ${escapeHtml(route.destino)}">${escapeHtml(route.destino)}</a>
          </span>
          <span class="favorite-hour">${escapeHtml(displayHour)}${route.precio ? ' • $' + escapeHtml(route.precio) : ''}</span>
          <div class="favorite-route-controls">
            ${metaHtml}
            ${schedulesButtonHtml}
          </div>
          ${pinnedBadgeHtml}
        `;
      }

      const actions = document.createElement('div');
      actions.className = 'favorite-actions';

      const removeBtn = document.createElement('button');
      removeBtn.className = 'favorite-remove-btn';
      removeBtn.title = 'Eliminar de favoritos';
      removeBtn.innerHTML = '<i class="fas fa-times" aria-hidden="true"></i>';
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        // Guardar referencia antes de eliminar
        const removed = favoriteRoutes[idx];
        
        // Quitar el corazón visual Y la selección del horario ANTES de eliminar
        if (removed) {
          expandedScheduleKeys.delete(buildRouteKey(removed));
          toggleHeartIconOnTime(removed, false);
          setTimeActiveForRoute(removed, false);
          // También marcar como no favorito
          removed.favorito = false;
        }
        
        // Eliminar la ruta del array
        favoriteRoutes.splice(idx, 1);
        saveToStorage();
        renderFavoriteRoutes();
        
        // Minimizar el modal si ya no hay rutas
        if (!favoriteRoutes.length) minimizeFavoriteModal();
        
        // Sonido de eliminación
        if (typeof playSound === 'function') {
          playSound('tic');
        }
      });

      const heartBtn = document.createElement('button');
      heartBtn.className = 'favorite-heart-btn';
      heartBtn.title = 'Marcar como favorito';
      heartBtn.innerHTML = '<i class="fas fa-heart" aria-hidden="true"></i>';
      
      // Aplicar clase active si es favorito (rojo/lleno)
      if (route.favorito === true) {
        heartBtn.classList.add('active');
      }
      
      heartBtn.addEventListener('click', (e) => {
        e.stopPropagation();

        if (isSearchAutoRoute(route)) {
          route.source = MANUAL_SOURCE;
          route.autoPinned = true;
        }
        route.favorito = !route.favorito;

        if (route.favorito) {
          heartBtn.classList.add('active');
        } else {
          heartBtn.classList.remove('active');
        }

        toggleHeartIconOnTime(route, route.favorito);
        saveToStorage();
        renderFavoriteRoutes();

        if (typeof playSound === 'function') {
          playSound(route.favorito ? 'pum' : 'tic');
        }
      });

      const shareBtn = document.createElement('button');
      shareBtn.className = 'favorite-share-btn';
      shareBtn.title = 'Compartir horario';
      shareBtn.setAttribute('aria-label', 'Compartir este horario');
      shareBtn.innerHTML = '<i class="fas fa-share-alt" aria-hidden="true"></i>';
      shareBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const text = window.busvasShare
          ? window.busvasShare.textFromRoute(route)
          : [route.coop, route.origen + ' → ' + route.destino, route.hora].filter(Boolean).join(' | ');
        if (window.busvasShare) {
          window.busvasShare.doShare(text, shareBtn, 'favorite-share-btn--done');
        }
      });

      // Orden pedido: compartir, corazón, x (antes era x, corazón, compartir).
      // El aviso de "bus directo frecuente" no tiene horario ni cooperativa
      // específica que guardar o compartir, así que solo lleva el botón de
      // cerrar.
      if (!isNotice) {
        actions.appendChild(shareBtn);
        actions.appendChild(heartBtn);
      }
      actions.appendChild(removeBtn);

      // Los iconos ya no son una columna aparte: van dentro del header de
      // info, en la misma fila que el título (nombre de coop o "Transbordo
      // vía X"), para no restarle ancho al resto del boleto.
      const header = info.querySelector('.favorite-route-header');
      if (header) {
        header.appendChild(actions);
      } else {
        info.insertBefore(actions, info.firstChild);
      }

      card.appendChild(info);
      if (schedulesPanelHtml) {
        card.insertAdjacentHTML('beforeend', schedulesPanelHtml);
      }
      favoriteList.appendChild(card);

      const toggleSchedulesBtn = card.querySelector('.favorite-schedules-toggle');
      if (toggleSchedulesBtn) {
        toggleSchedulesBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (expandedScheduleKeys.has(routeKey)) {
            expandedScheduleKeys.delete(routeKey);
          } else {
            expandedScheduleKeys.add(routeKey);
          }
          renderFavoriteRoutes();
        });
      }
    });

    // Agregar event listeners para los enlaces de ciudades
    attachCityLinkEvents();
    syncFavoriteModalVisibility();
    updateFavoriteScrollShadows();
  }

  function syncFavoriteModalVisibility() {
    if (!favoriteModal) return;
    const hasRoutes = favoriteRoutes.length > 0;
    favoriteModal.classList.toggle('favorite-modal--empty', !hasRoutes);
    favoriteModal.setAttribute('aria-hidden', hasRoutes ? 'false' : 'true');
  }

  function attachCityLinkEvents() {
    if (!favoriteList) return;
    const cityLinks = favoriteList.querySelectorAll('.favorite-city-link');
    cityLinks.forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const cityName = link.dataset.city;
        const destination = link.dataset.destination || '';
        
        if (cityName && typeof window.navegarACooperativasDeOrigen === 'function') {
          // Navegar a la ciudad con su contexto de destino. preserveConnections
          // evita que esta navegación (nacida de un clic dentro de un boleto
          // ya guardado) borre las sugerencias de transbordo que el usuario
          // ya tiene abiertas — solo se está yendo a mirar esa terminal, no
          // haciendo una búsqueda nueva.
          window.navegarACooperativasDeOrigen(cityName, destination, { preserveConnections: true });
          // Minimizar el modal de favoritos después de un pequeño delay
          setTimeout(() => {
            minimizeFavoriteModal();
          }, 300);
        }
      });
    });
  }

  function resetFavoriteListHeight() {
    if (favoriteList) {
      favoriteList.style.maxHeight = '';
    }
  }

  function expandFavoriteModal() {
    if (!favoriteModal || !toggleFavoriteModalBtn) return;
    if (favoriteRoutes.length) {
      renderFavoriteRoutes();
    }
    syncFavoriteModalVisibility();
    resetFavoriteListHeight();
    favoriteModal.classList.remove('minimized');
    favoriteModal.classList.add('expanded');
    const icon = toggleFavoriteModalBtn.querySelector('i');
    if (icon) icon.className = 'fas fa-chevron-down';
    // Recalcular tras el cambio de clase: al llamarse renderFavoriteRoutes()
    // arriba, la lista todavía podía estar colapsada (minimized), así que la
    // primera medición pudo salir en 0.
    window.requestAnimationFrame(updateFavoriteScrollShadows);
  }

  function minimizeFavoriteModal() {
    if (!favoriteModal || !toggleFavoriteModalBtn) return;
    favoriteModal.classList.remove('expanded');
    favoriteModal.classList.add('minimized');
    resetFavoriteListHeight();
    const icon = toggleFavoriteModalBtn.querySelector('i');
    if (icon) icon.className = 'fas fa-chevron-up';
    syncFavoriteModalVisibility();
  }

  let favoriteModalDragJustHappened = false;

  function initFavoriteModalDragResize() {
    if (!favoriteModalHeader || !favoriteList) return;
    const DRAG_THRESHOLD = 6;
    const AD_BANNER_ID = 'global-ads-container';
    const FALLBACK_TOP_MARGIN = 72; // se usa solo si no se encuentra el banner de publicidad en pantalla

    // Y del viewport hasta donde puede crecer el modal: justo debajo del banner de publicidad.
    // El banner no es fixed, así que se mide en vivo (cambia si la página hace scroll).
    const getAdBannerBottomY = () => {
      const adEl = document.getElementById(AD_BANNER_ID);
      if (!adEl) return null;
      const rect = adEl.getBoundingClientRect();
      if (rect.height <= 0 || rect.bottom <= 0 || rect.top >= window.innerHeight) return null;
      return Math.max(rect.bottom, 0);
    };

    favoriteModalHeader.addEventListener('pointerdown', (e) => {
      if (e.button != null && e.button !== 0) return;
      if (!favoriteModal || !favoriteModal.classList.contains('expanded')) return;
      if (e.target.closest('.toggle-favorite-modal')) return;

      const pointerId = e.pointerId;
      const startY = e.clientY;
      const startHeight = favoriteList.getBoundingClientRect().height;
      const defaultMaxHeight = window.innerHeight * 0.45;
      let dragging = false;

      const getMaxAllowedHeight = () => {
        const headerHeight = favoriteModalHeader.getBoundingClientRect().height;
        const topBoundary = getAdBannerBottomY();
        const safeTop = topBoundary != null ? topBoundary : FALLBACK_TOP_MARGIN;
        return Math.max(defaultMaxHeight, window.innerHeight - headerHeight - safeTop);
      };

      const onMove = (ev) => {
        if (ev.pointerId !== pointerId) return;
        const dy = startY - ev.clientY; // positivo = deslizando hacia arriba
        if (!dragging && Math.abs(dy) > DRAG_THRESHOLD) {
          dragging = true;
          favoriteList.style.transition = 'none';
          try { favoriteModalHeader.setPointerCapture(pointerId); } catch (err) { /* ignore */ }
        }
        if (!dragging) return;
        ev.preventDefault();
        const maxAllowed = getMaxAllowedHeight();
        const newHeight = Math.max(defaultMaxHeight, Math.min(maxAllowed, startHeight + dy));
        favoriteList.style.maxHeight = newHeight + 'px';
        updateFavoriteScrollShadows();
      };

      const onUp = (ev) => {
        if (ev.pointerId !== pointerId) return;
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        favoriteList.style.transition = '';
        if (dragging) {
          favoriteModalDragJustHappened = true;
          window.setTimeout(() => { favoriteModalDragJustHappened = false; }, 0);
        }
      };

      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
    });
  }

  function initEventBindings() {
    if (favoriteModalHeader) {
      favoriteModalHeader.addEventListener('click', (e) => {
        if (favoriteModalDragJustHappened) return;
        if (e.target.closest('.toggle-favorite-modal')) return;
        if (favoriteModal.classList.contains('expanded')) minimizeFavoriteModal();
        else expandFavoriteModal();
      });
    }
    if (toggleFavoriteModalBtn) {
      toggleFavoriteModalBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (favoriteModal.classList.contains('expanded')) minimizeFavoriteModal();
        else expandFavoriteModal();
      });
    }

    // Bridge events from script.js
    window.addEventListener('favorite:add', (ev) => {
      const d = ev && ev.detail ? ev.detail : null;
      if (d) addFavoriteRoute(d);
    });
    window.addEventListener('favorite:sync-search', (ev) => {
      const d = ev && ev.detail ? ev.detail : null;
      syncSearchFavoriteRoutes(d);
    });
    window.addEventListener('favorite:sync-connections', (ev) => {
      const d = ev && ev.detail ? ev.detail : null;
      syncConnectionFavoriteRoutes(d);
    });
    window.addEventListener('favorite:sync-notice', (ev) => {
      const d = ev && ev.detail ? ev.detail : null;
      syncNoticeFavoriteRoutes(d);
    });
    window.addEventListener('favorite:open', () => expandFavoriteModal());
  }

  function syncSearchFavoriteRoutes(payload) {
    const detail = payload && typeof payload === 'object' ? payload : {};
    const incoming = Array.isArray(detail.routes) ? detail.routes : [];
    const previousAutoRoutes = favoriteRoutes.filter(isSearchAutoRoute);

    previousAutoRoutes.forEach(route => {
      setTimeActiveForRoute(route, false);
      if (!route.favorito) {
        toggleHeartIconOnTime(route, false);
      }
    });

    const preservedRoutes = favoriteRoutes.filter(route => !isSearchAutoRoute(route));
    const seenKeys = new Set(preservedRoutes.map(buildRouteKey));
    const nextAutoRoutes = [];

    incoming.forEach(route => {
      const normalized = normalizeFavoriteRoute(route, SEARCH_AUTO_SOURCE);
      const routeKey = buildRouteKey(normalized);
      if (!normalized.coop || !normalized.hora || !normalized.destino || !routeKey || seenKeys.has(routeKey)) {
        return;
      }
      normalized.source = SEARCH_AUTO_SOURCE;
      normalized.autoPinned = false;
      seenKeys.add(routeKey);
      nextAutoRoutes.push(normalized);
    });

    favoriteRoutes = nextAutoRoutes.concat(preservedRoutes);
    saveToStorage();
    renderFavoriteRoutes();

    nextAutoRoutes.forEach(route => {
      setTimeActiveForRoute(route, true);
      if (!route.favorito) {
        toggleHeartIconOnTime(route, false);
      }
    });

    if (nextAutoRoutes.length) {
      expandFavoriteModal();
    } else if (!favoriteRoutes.length) {
      minimizeFavoriteModal();
    }

    return nextAutoRoutes;
  }

  // Igual que syncSearchFavoriteRoutes, pero para sugerencias de transbordo
  // (fuente separada a propósito, ver CONNECTION_AUTO_SOURCE): reemplaza las
  // tarjetas de transbordo anteriores por las nuevas, sin tocar las rutas
  // normales guardadas o auto-detectadas. Si llegan opciones, abre el panel
  // de Rutas guardadas (el usuario ya está en la pantalla de la terminal de
  // donde sale el primer bus, así que solo falta mostrarle el resto).
  function syncConnectionFavoriteRoutes(payload) {
    const detail = payload && typeof payload === 'object' ? payload : {};
    const incoming = Array.isArray(detail.routes) ? detail.routes : [];

    const preservedRoutes = favoriteRoutes.filter(route => !isConnectionRoute(route));
    const seenKeys = new Set(preservedRoutes.map(buildRouteKey));
    const nextConnectionRoutes = [];

    incoming.forEach(route => {
      const normalized = normalizeFavoriteRoute(route, CONNECTION_AUTO_SOURCE);
      const legs = normalized.legs || [];
      const valid = legs.length === 2 && legs.every(l => l.coop && l.destino);
      const routeKey = buildRouteKey(normalized);
      if (!valid || !routeKey || seenKeys.has(routeKey)) return;
      normalized.source = CONNECTION_AUTO_SOURCE;
      seenKeys.add(routeKey);
      nextConnectionRoutes.push(normalized);
    });

    favoriteRoutes = nextConnectionRoutes.concat(preservedRoutes);
    saveToStorage();
    renderFavoriteRoutes();

    if (nextConnectionRoutes.length) {
      expandFavoriteModal();
    } else if (!favoriteRoutes.length) {
      minimizeFavoriteModal();
    }

    return nextConnectionRoutes;
  }

  // Igual que syncConnectionFavoriteRoutes, pero para el aviso de "ruta con
  // salidas muy frecuentes" (ver FREQUENT_DIRECT_ROUTES en search.js). Solo
  // llega un aviso a la vez (o ninguno, para limpiar el anterior).
  function syncNoticeFavoriteRoutes(payload) {
    const detail = payload && typeof payload === 'object' ? payload : {};
    const incoming = Array.isArray(detail.routes) ? detail.routes : [];

    const preservedRoutes = favoriteRoutes.filter(route => !isNoticeRoute(route));
    const seenKeys = new Set(preservedRoutes.map(buildRouteKey));
    const nextNoticeRoutes = [];

    incoming.forEach(route => {
      const normalized = normalizeFavoriteRoute(route, NOTICE_AUTO_SOURCE);
      const routeKey = buildRouteKey(normalized);
      if (!normalized.message || !routeKey || seenKeys.has(routeKey)) return;
      normalized.source = NOTICE_AUTO_SOURCE;
      seenKeys.add(routeKey);
      nextNoticeRoutes.push(normalized);
    });

    favoriteRoutes = nextNoticeRoutes.concat(preservedRoutes);
    saveToStorage();
    renderFavoriteRoutes();

    if (nextNoticeRoutes.length) {
      expandFavoriteModal();
    } else if (!favoriteRoutes.length) {
      minimizeFavoriteModal();
    }

    return nextNoticeRoutes;
  }

  // API: addFavoriteRoute (toggle add/remove behavior)
  function addFavoriteRoute(route) {
    if (!route || typeof route !== 'object') return;
    const r = normalizeFavoriteRoute(route, MANUAL_SOURCE);

    const routeKey = buildRouteKey(r);
    const idx = favoriteRoutes.findIndex(it => buildRouteKey(it) === routeKey);

    if (idx !== -1) {
      const existing = favoriteRoutes[idx];
      if (isSearchAutoRoute(existing)) {
        favoriteRoutes[idx] = {
          ...existing,
          source: MANUAL_SOURCE,
          generatedAt: Date.now()
        };
        saveToStorage();
        renderFavoriteRoutes();
        setTimeActiveForRoute(favoriteRoutes[idx], true);
        expandFavoriteModal();
        return favoriteRoutes[idx];
      }

      // remove existing favorite (toggle behavior)
      const removed = favoriteRoutes.splice(idx, 1)[0];
      expandedScheduleKeys.delete(buildRouteKey(removed));
      saveToStorage();
      renderFavoriteRoutes();
      setTimeActiveForRoute(removed, false);
      if (!favoriteRoutes.length) minimizeFavoriteModal();
      return;
    }

    // add as favorite (mark favorito false initially - user will click heart to mark it)
    r.favorito = false;
    r.source = MANUAL_SOURCE;
    favoriteRoutes.push(r);
    saveToStorage();
    renderFavoriteRoutes();
    setTimeActiveForRoute(r, true);
    // IMPORTANTE: Asegurar que no hay corazoncito cuando favorito = false
    toggleHeartIconOnTime(r, false);
    expandFavoriteModal();  // Cambio: Expande el modal solo al añadir (al clic en horario)
  }

  function registerGlobals() {
    if (typeof window.addFavoriteRouteImpl !== 'function') window.addFavoriteRouteImpl = addFavoriteRoute;
    if (typeof window.showFavoritesModal !== 'function') window.showFavoritesModal = expandFavoriteModal;
    if (typeof window.addFavoriteRoute !== 'function') window.addFavoriteRoute = addFavoriteRoute;
    if (typeof window.syncSearchFavoriteRoutes !== 'function') window.syncSearchFavoriteRoutes = syncSearchFavoriteRoutes;
    if (typeof window.syncConnectionFavoriteRoutes !== 'function') window.syncConnectionFavoriteRoutes = syncConnectionFavoriteRoutes;
    if (typeof window.syncNoticeFavoriteRoutes !== 'function') window.syncNoticeFavoriteRoutes = syncNoticeFavoriteRoutes;
  }

  function init() {
    if (window.__BUSVAS_FAVORITES_READY__) return;
    loadFromStorage();
    ensureModalExists();
    // Asegurar que no hay z-index inline que sobrescriba tu CSS
    if (favoriteModal && favoriteModal.style && favoriteModal.style.zIndex) {
      favoriteModal.style.zIndex = '';
    }
    initEventBindings();
    initFavoriteModalDragResize();
    registerGlobals();
    renderFavoriteRoutes();
    // Sincronizar corazoncitos y selección visual con el estado guardado
    favoriteRoutes.forEach(r => { 
      if (r.favorito) {
        toggleHeartIconOnTime(r, true);
        setTimeActiveForRoute(r, true);
      } else {
        // IMPORTANTE: Limpiar corazoncitos de rutas que NO son favoritas
        toggleHeartIconOnTime(r, false);
      }
    });
    syncFavoriteModalVisibility();
    if (!favoriteTimingRefreshId) {
      favoriteTimingRefreshId = window.setInterval(() => {
        if (!favoriteRoutes.length || !favoriteModal || !favoriteModal.classList.contains('expanded')) {
          return;
        }
        renderFavoriteRoutes();
      }, 60000);
    }
    window.__BUSVAS_FAVORITES_READY__ = true;
  }

  window.initBusvasFavorites = init;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  // Cambio: Evento para cerrar con X (mejorado para limpiar todas las rutas)
  const closeFavoritesBtn = document.getElementById('close-favorites');
  if (closeFavoritesBtn) {
    closeFavoritesBtn.addEventListener('click', () => {
      // Limpiar todas las rutas
      favoriteRoutes = [];
      expandedScheduleKeys.clear();
      saveToStorage();
      renderFavoriteRoutes();
      minimizeFavoriteModal();  // Cerrar el modal
    });
  }

  const playSound = window.playSound || function() {};

})();