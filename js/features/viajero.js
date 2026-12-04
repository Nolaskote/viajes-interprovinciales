// viajero.js - módulo estructurado para Ruta del Viajero
(function () {
  'use strict';

  window.viajerosData = window.viajerosData || null;
  window.viajerosById = window.viajerosById || {};

  const VIAJERO_FALLBACK_MAX = 5;
  const VIAJERO_MAX_IDS = 60;
  const VIAJERO_DATA_URL = '/data/ruta.json';

  function getVersionedAssetUrl(path, options) {
    if (typeof window.getBusvasAssetUrl === 'function') {
      return window.getBusvasAssetUrl(path, options);
    }
    return String(path || '').trim();
  }

  const ViajeroUtils = {
    airbnbRefreshTimer: null,

    getPlaceCategory(place) {
      if (!place || typeof place !== 'object') return '';
      const raw = place.etiqueta || place.categoria || place.tag || place.category || '';
      return String(raw).trim();
    },

    normalizePlaceId(value) {
      return String(value || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]/g, '')
        .toLowerCase();
    },

    getDefaultData() {
      return { places: [], placements: { home: [], provincias: {}, defaults: { places: [] } } };
    },

    ensureAirbnbSdkLoaded(forceReload) {
      const scriptId = 'airbnb-jssdk-viajero';
      const existing = document.getElementById(scriptId);
      if (existing && !forceReload) return;
      if (existing && forceReload) {
        existing.remove();
      }
      const script = document.createElement('script');
      script.id = scriptId;
      script.async = true;
      const cacheBuster = forceReload ? `?v=${Date.now()}` : '';
      script.src = `https://www.airbnb.com.ec/embeddable/airbnb_jssdk${cacheBuster}`;
      document.body.appendChild(script);
    },

    queueAirbnbEmbedRefresh() {
      if (ViajeroUtils.airbnbRefreshTimer) {
        clearTimeout(ViajeroUtils.airbnbRefreshTimer);
        ViajeroUtils.airbnbRefreshTimer = null;
      }
      ViajeroUtils.airbnbRefreshTimer = setTimeout(() => {
        ViajeroUtils.ensureAirbnbSdkLoaded(true);
      }, 120);
    }
  };

  const ViajeroCatAnimation = {
    createContainer(containerElement) {
      // Eliminado: animación de gatito (cat-punch)
      return null;
    },

    setup(containerElement) {
      // Eliminado: animación de gatito (cat-punch)
    }
  };

  const ViajeroView = {
    buildCategoryModel(allPlaces) {
      const places = Array.isArray(allPlaces) ? allPlaces.filter(Boolean) : [];
      const byCategory = {};
      const categoryOrder = [];
      const uncategorized = [];

      places.forEach((place) => {
        const category = ViajeroUtils.getPlaceCategory(place);
        if (!category) {
          uncategorized.push(place);
          return;
        }
        if (!byCategory[category]) {
          byCategory[category] = [];
          categoryOrder.push(category);
        }
        byCategory[category].push(place);
      });

      const hasCategoryMode = places.length >= 2 && categoryOrder.length >= 2;

      if (!hasCategoryMode) {
        return {
          hasCategoryMode: false,
          buttonLabels: ['Todas'],
          groups: {
            Todas: places.slice(0, VIAJERO_FALLBACK_MAX)
          }
        };
      }

      const allGroup = [];
      categoryOrder.forEach((category) => {
        const firstItem = byCategory[category] && byCategory[category][0];
        if (firstItem) allGroup.push(firstItem);
      });

      if (uncategorized.length) {
        allGroup.push(...uncategorized);
      }

      const groups = { Todas: allGroup };
      categoryOrder.forEach((category) => {
        if (Array.isArray(byCategory[category]) && byCategory[category].length) {
          groups[category] = byCategory[category];
        }
      });

      return {
        hasCategoryMode: true,
        buttonLabels: ['Todas', ...categoryOrder],
        groups
      };
    },

    createAirbnbCardElement(place) {
      const card = document.createElement('div');
      card.className = 'viajero-card viajero-card--embed';

      const embed = place.embed || {};
      const dataId = embed.dataId || '';
      const view = embed.view || 'home';
      const hidePrice = embed.hidePrice === false ? 'false' : 'true';
      const width = Number(embed.width) > 0 ? Number(embed.width) : 450;
      const height = Number(embed.height) > 0 ? Number(embed.height) : 300;
      const primaryUrl = embed.primaryUrl || (place.links && (place.links.airbnb || place.links.web)) || '#';
      const secondaryUrl = embed.secondaryUrl || primaryUrl;
      const primaryText = embed.primaryText || 'Ver en Airbnb';
      const secondaryText = embed.secondaryText || 'Alojamiento recomendado en Riobamba';

      card.innerHTML = `
        <div class="viajero-image-wrap viajero-image-wrap--embed">
          <div class="viajero-airbnb-wrap">
            <div class="airbnb-embed-frame" data-id="${dataId}" data-view="${view}" data-hide-price="${hidePrice}" style="width: ${width}px; height: ${height}px; margin: auto;">
              <a href="${primaryUrl}" target="_blank" rel="noopener noreferrer">${primaryText}</a>
              <a href="${secondaryUrl}" target="_blank" rel="nofollow noopener noreferrer">${secondaryText}</a>
            </div>
          </div>
        </div>
        <div class="viajero-card-body">
          ${place.header ? `<h4 class="viajero-card-header">${place.header}</h4>` : ''}
          <h5 class="viajero-card-title">${place.title || ''}</h5>
        </div>
      `;

      ViajeroUtils.queueAirbnbEmbedRefresh();
      return card;
    },

    createCardElement(place, index) {
      if (place && place.embed && place.embed.provider === 'airbnb') {
        return ViajeroView.createAirbnbCardElement(place);
      }

      let imgSrc = getVersionedAssetUrl(place.imagen || '/img/coop/default.png');
      const fallbackSrc = getVersionedAssetUrl('/img/coop/default.png');

      const card = document.createElement('div');
      card.className = 'viajero-card';

      if (place.id === 'v-bubble-1') {
        card.setAttribute('data-viajero-id', 'v-bubble-1');
      }

      const viajeroId = place.id || `viajero-${Date.now()}`;
      const viajeroTitle = (place.title || `Viajero ${viajeroId}`).replace(/'/g, "\\'");
      const finalUrl = (place.links && (place.links.maps || place.links.instagram || place.links.facebook || place.links.booking || place.links.web || place.links.url)) || '#';

      card.innerHTML = `
      <a class="viajero-link" href="${finalUrl}" target="_blank" rel="noopener noreferrer"
        onclick="trackBannerClick({bannerId: '${viajeroId}', bannerType: 'viajero', title: '${viajeroTitle}', placement: 'viajero'}); return ('${finalUrl}' !== '#');">
        <div class="viajero-image-wrap"><img src="${imgSrc}" alt="${place.title || ''}" width="970" height="250" loading="lazy" decoding="async" onerror="this.src='${fallbackSrc}'"></div>
        <div class="viajero-card-body">
          ${place.header ? `<h4 class="viajero-card-header">${place.header}</h4>` : ''}
          <h5 class="viajero-card-title">${place.title || ''}</h5>
          <p class="viajero-card-desc">${place.description || ''}</p>
        </div>
      </a>
    `;

      if (place.id === 'v-bubble-1') {
        ViajeroCatAnimation.setup(card);
        ViajeroCatAnimation.createContainer(card);
      }

      return card;
    },

    renderCards(gridEl, places, startIndex) {
      if (!gridEl || !Array.isArray(places)) return;
      places.forEach((place, localIndex) => {
        const card = ViajeroView.createCardElement(place, startIndex + localIndex);
        gridEl.appendChild(card);
      });
    },

    buildContent(places) {
      const wrapper = document.createElement('div');
      wrapper.className = 'viajero-inner';
      wrapper.innerHTML = `
    <div class="viajero-header">
      <h2><i class="fas fa-compass"></i> Ruta del viajero</h2>
      <p class="viajero-sub">Top recomendaciones para este terminal</p>
    </div>
    <div class="viajero-list"></div>
  `;

      const listEl = wrapper.querySelector('.viajero-list');
      const mainTitle = document.createElement('h3');
      mainTitle.className = 'viajero-main-title';
      mainTitle.textContent = '¿Ya te vas? No te vayas sin antes visitar estos lugares recomendados';
      listEl.appendChild(mainTitle);

      const categoryModel = ViajeroView.buildCategoryModel(places);

      if (!categoryModel.hasCategoryMode) {
        const catGrid = document.createElement('div');
        catGrid.className = 'viajero-cat-grid';
        listEl.appendChild(catGrid);
        ViajeroView.renderCards(catGrid, categoryModel.groups.Todas || [], 0);
        return wrapper;
      }

      const tabs = document.createElement('div');
      tabs.className = 'viajero-tags';
      listEl.appendChild(tabs);

      const sliderWindow = document.createElement('div');
      sliderWindow.className = 'viajero-slider-window';
      const sliderTrack = document.createElement('div');
      sliderTrack.className = 'viajero-slider-track';
      sliderWindow.appendChild(sliderTrack);
      listEl.appendChild(sliderWindow);

      const panels = [];
      let cardStartIndex = 0;

      categoryModel.buttonLabels.forEach((label, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'viajero-tag-btn' + (idx === 0 ? ' active' : '');
        btn.textContent = label;
        tabs.appendChild(btn);

        const panel = document.createElement('div');
        panel.className = 'viajero-slide-panel';
        panel.setAttribute('data-viajero-label', label);
        const grid = document.createElement('div');
        grid.className = 'viajero-cat-grid';
        panel.appendChild(grid);

        const panelPlaces = categoryModel.groups[label] || [];
        ViajeroView.renderCards(grid, panelPlaces, cardStartIndex);
        cardStartIndex += panelPlaces.length;

        sliderTrack.appendChild(panel);
        panels.push({ button: btn });
      });

      function activateLabel(nextIndex) {
        if (nextIndex < 0 || nextIndex >= panels.length) return;
        panels.forEach((item, idx) => {
          item.button.classList.toggle('active', idx === nextIndex);
        });
        sliderTrack.style.transform = `translateX(-${nextIndex * 100}%)`;
      }

      panels.forEach((item, idx) => {
        item.button.addEventListener('click', () => activateLabel(idx));
      });

      activateLabel(0);
      return wrapper;
    }
  };

  const ViajeroService = {
    async load() {
      try {
        const res = await fetch(getVersionedAssetUrl(VIAJERO_DATA_URL));
        const data = await res.json();
        const byId = {};
        (data.places || []).forEach((place) => {
          byId[place.id] = place;
        });

        window.viajerosData = data;
        window.viajerosById = byId;
        window.viajeros = data;
      } catch (error) {
        console.error('viajero: failed to load ruta.json', error);
        window.viajerosData = ViajeroUtils.getDefaultData();
        window.viajerosById = {};
        window.viajeros = window.viajerosData;
      }
    },

    resolvePlacesForContext(terminalId, provinceId) {
      const vd = window.viajerosData || ViajeroUtils.getDefaultData();
      let placeIds = [];
      try {
        const provMap = vd.placements && vd.placements.provincias ? vd.placements.provincias : {};
        let provinceKey = provinceId && provMap[provinceId] ? provinceId : null;

        if (!provinceKey && provinceId) {
          const wanted = ViajeroUtils.normalizePlaceId(provinceId);
          provinceKey = Object.keys(provMap).find((key) => ViajeroUtils.normalizePlaceId(key) === wanted) || null;
        }

        if (provinceKey && provMap[provinceKey]) {
          const provincePlacement = provMap[provinceKey];

          if (Array.isArray(provincePlacement.places)) {
            placeIds = placeIds.concat(provincePlacement.places);
          }

          if (
            provincePlacement.terminales
            && terminalId
            && Array.isArray(provincePlacement.terminales[terminalId])
          ) {
            placeIds = placeIds.concat(provincePlacement.terminales[terminalId]);
          }

          if (provincePlacement.terminales && !terminalId) {
            Object.keys(provincePlacement.terminales).forEach((terminalKey) => {
              if (Array.isArray(provincePlacement.terminales[terminalKey])) {
                placeIds = placeIds.concat(provincePlacement.terminales[terminalKey]);
              }
            });
          }
        }
      } catch (error) {
        console.warn('viajero: error resolving placements', error);
      }

      const uniqIds = Array.from(new Set(placeIds)).slice(0, VIAJERO_MAX_IDS);
      const places = uniqIds
        .map((id) => window.viajerosById && window.viajerosById[id])
        .filter(Boolean);
      return places;
    }
  };

  const ViajeroPublic = {
    async loadViajero() {
      await ViajeroService.load();
    },

    renderViajeroForTerminal(arg1, arg2) {
      let terminalId = null;
      let provinceId = null;

      if (typeof arg1 === 'string' && arg1.trim().startsWith('#')) {
        return;
      }

      terminalId = arg1;
      provinceId = arg2;

      const terminalHost = document.getElementById('viajero-terminal-host');
      const cooperativeHost = document.getElementById('viajero-cooperative-host');
      if (!terminalHost && !cooperativeHost) return;

      const places = ViajeroService.resolvePlacesForContext(terminalId, provinceId);

      if (!places || places.length === 0) {
        if (terminalHost) terminalHost.innerHTML = '';
        if (cooperativeHost) cooperativeHost.innerHTML = '';
        return;
      }

      if (terminalHost) {
        terminalHost.innerHTML = '';
        terminalHost.appendChild(ViajeroView.buildContent(places));
      }

      if (cooperativeHost) {
        cooperativeHost.innerHTML = '';
        cooperativeHost.appendChild(ViajeroView.buildContent(places));
      }
    },

    debugViajeroLinks() {
      console.log('🔍 === DEBUG: ENLACES DE VIAJEROS ===');

      if (!window.viajeros || !window.viajeros.places) {
        console.error('❌ Datos de viajeros no cargados');
        return;
      }

      window.viajeros.places.forEach((place) => {
        console.log(`📍 ${place.id}:`, {
          title: place.title,
          links: place.links,
          finalUrl: (place.links && (place.links.maps || place.links.instagram || place.links.facebook || place.links.booking || place.links.web || place.links.url)) || '#'
        });
      });

      const bubble = window.viajeros.places.find((place) => place.id === 'v-bubble-1');
      if (bubble) {
        console.log('🐱 v-bubble-1 DETALLE:', {
          hasLinks: !!bubble.links,
          instagram: bubble.links?.instagram,
          shouldGoTo: bubble.links?.instagram || '#'
        });

        const bubbleElement = document.querySelector('[data-viajero-id="v-bubble-1"] .viajero-link');
        if (bubbleElement) {
          console.log('🔗 Elemento DOM href:', bubbleElement.href);
        }
      }

      console.log('=== FIN DEBUG ENLACES ===');
    },

    triggerCatAnimation() {
      const bubbleContainer = document.querySelector('.viajero-card[data-viajero-id="v-bubble-1"]');
      if (bubbleContainer && bubbleContainer._triggerCatPunch) {
        bubbleContainer._triggerCatPunch();
        return true;
      }
      console.warn('🐱 Contenedor del gatito no encontrado');
      return false;
    }
  };

  window.loadViajero = ViajeroPublic.loadViajero;
  window.renderViajeroForTerminal = ViajeroPublic.renderViajeroForTerminal;
  window.debugViajeroLinks = ViajeroPublic.debugViajeroLinks;
  window.triggerCatAnimation = ViajeroPublic.triggerCatAnimation;
})();
