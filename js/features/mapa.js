(function () {
    'use strict';

    const mapState = {
        loaded: false,
        loadingPromise: null
    };

    function normalizarId(id) {
        return String(id || '')
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-zA-Z0-9]/g, '')
            .toLowerCase();
    }

    function ensureMapStyles() {
        if (document.getElementById('busvas-map-inline-styles')) return;
        const style = document.createElement('style');
        style.id = 'busvas-map-inline-styles';
        style.textContent = `
            .provincia-svg-hover {
                transition: filter 0.2s ease;
                filter: brightness(0.86);
            }
            .provincia-svg-hover:hover {
                filter: brightness(1.1);
            }
            #province-grid .card--province.seleccionada {
                outline: 3px solid #ffe066;
                box-shadow: 0 0 10px #ffe066;
            }
            .seleccionada-svg {
                filter: brightness(1.2) drop-shadow(0 0 8px #ffe066);
                stroke: #ffe066;
                stroke-width: 2.5;
            }
        `;
        document.head.appendChild(style);
    }

    function findProvinceByRegionId(regionId) {
        const provinces = Array.isArray(window.appData?.provincias) ? window.appData.provincias : [];
        const normalizedRegionId = normalizarId(regionId);

        return provinces.find((province) => {
            const normalizedProvinceId = normalizarId(province?.id);
            return normalizedProvinceId
                && (normalizedRegionId === normalizedProvinceId
                    || normalizedRegionId.includes(normalizedProvinceId)
                    || normalizedProvinceId.includes(normalizedRegionId));
        }) || null;
    }

    function sincronizarSeleccionProvincia(provinciaId) {
        const normalizedProvinceId = normalizarId(provinciaId);

        document.querySelectorAll('#province-grid .card--province').forEach((card) => {
            const currentId = normalizarId(card.dataset.provinceId);
            card.classList.toggle('seleccionada', currentId === normalizedProvinceId);
        });

        const svgRoot = document.querySelector('#svg-container svg');
        if (!svgRoot) return;

        svgRoot.querySelectorAll('[data-province-id]').forEach((region) => {
            const currentId = normalizarId(region.getAttribute('data-province-id'));
            region.classList.toggle('seleccionada-svg', currentId === normalizedProvinceId);
        });
    }

    function bindSvgRegions(svgRoot) {
        if (!svgRoot) return;

        svgRoot.querySelectorAll('path[id], polygon[id], g[id]').forEach((region) => {
            if (region.dataset.busvasBound === '1') return;

            const province = findProvinceByRegionId(region.id);
            if (!province) return;

            region.dataset.busvasBound = '1';
            region.dataset.provinceId = province.id;
            region.classList.add('provincia-svg-hover');
            region.style.cursor = 'pointer';

            region.addEventListener('click', () => {
                sincronizarSeleccionProvincia(province.id);
                if (typeof window.selectProvince === 'function') {
                    window.selectProvince(province);
                }
            });
        });
    }

    function loadMapSvg() {
        if (mapState.loaded) {
            const currentProvinceId = window.appData?.currentProvince?.id;
            if (currentProvinceId) sincronizarSeleccionProvincia(currentProvinceId);
            return Promise.resolve();
        }

        if (mapState.loadingPromise) return mapState.loadingPromise;

        const svgContainer = document.getElementById('svg-container');
        if (!svgContainer) return Promise.resolve();

        svgContainer.textContent = 'Cargando mapa auténtico de Ecuador...';

        const mapUrl = typeof window.getBusvasAssetUrl === 'function'
            ? window.getBusvasAssetUrl('/mapa/mapa.svg')
            : '/mapa/mapa.svg';

        mapState.loadingPromise = fetch(mapUrl)
            .then((response) => {
                if (!response.ok) throw new Error('No se pudo cargar el mapa SVG');
                return response.text();
            })
            .then((svgText) => {
                svgContainer.innerHTML = svgText;
                const svgRoot = svgContainer.querySelector('svg');
                if (!svgRoot) {
                    throw new Error('No se encontró el elemento <svg> en el archivo');
                }

                svgRoot.style.width = '100%';
                svgRoot.style.height = 'auto';
                svgRoot.style.display = 'block';

                bindSvgRegions(svgRoot);
                mapState.loaded = true;

                const currentProvinceId = window.appData?.currentProvince?.id;
                if (currentProvinceId) sincronizarSeleccionProvincia(currentProvinceId);
            })
            .catch((error) => {
                svgContainer.innerHTML = '<div style="color:red;font-weight:bold;">Error al cargar el mapa SVG</div>';
                console.error('Error al cargar mapa.svg:', error);
            })
            .finally(() => {
                mapState.loadingPromise = null;
            });

        return mapState.loadingPromise;
    }

    function toggleMapView() {
        const btnMapa = document.getElementById('btn-mapa');
        const containerHome = document.querySelector('.container-home');
        if (!btnMapa || !containerHome) return;

        const isMapa = containerHome.classList.toggle('show-mapa');
        btnMapa.textContent = isMapa ? 'LISTA' : 'Mapa';
        btnMapa.dataset.mode = isMapa ? 'lista' : 'mapa';

        if (isMapa) {
            loadMapSvg();
        }
    }

    function initMapToggle() {
        const btnMapa = document.getElementById('btn-mapa');
        if (!btnMapa || btnMapa.dataset.busvasMapReady === '1') return;

        btnMapa.dataset.busvasMapReady = '1';
        btnMapa.addEventListener('click', toggleMapView);
    }

    function initBusvasMap() {
        if (window.__BUSVAS_MAP_READY__) return;
        ensureMapStyles();
        initMapToggle();
        window.__BUSVAS_MAP_READY__ = true;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initBusvasMap, { once: true });
    } else {
        initBusvasMap();
    }

    window.sincronizarSeleccionProvincia = sincronizarSeleccionProvincia;
    window.loadSvgMap = loadMapSvg;
    window.initBusvasMap = initBusvasMap;
})();
