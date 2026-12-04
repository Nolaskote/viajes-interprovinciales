(function () {
  let taxivasInitPromise = null;
  function getVersionedAssetUrl(path, options) {
    if (typeof window.getBusvasAssetUrl === 'function') {
      return window.getBusvasAssetUrl(path, options);
    }
    return String(path || '').trim();
  }

  // ========== CARGAR TANTO DATA/PAGES/TAXIVAS.JSON COMO ADS.JSON ==========
  
  // Primero cargar ads.json
  async function loadTaxivasWithAds() {
    try {
      const adsResponse = await fetch(getVersionedAssetUrl('/data/ads.json'), { cache: 'no-cache' });
      
      if (!adsResponse.ok) {
        throw new Error('No se pudo cargar ads.json: ' + adsResponse.status);
      }
      
      const adsData = await adsResponse.json();
      window.adsData = adsData;

      // Crear índice por ID
      window.adsById = {};
      if (Array.isArray(adsData.ads)) {
        adsData.ads.forEach(ad => {
          if (ad && ad.id) {
            window.adsById[ad.id] = ad;
          }
        });
      }

      // Luego cargar data/pages/taxivas.json
      const taxivasResponse = await fetch(getVersionedAssetUrl('/data/pages/taxivas.json'), { cache: 'no-cache' });
      if (!taxivasResponse.ok) throw new Error('No se pudo cargar taxivas.json');
      const taxivasData = await taxivasResponse.json();
      
      window.taxivasData = taxivasData;
      renderTaxiEmpresas(taxivasData.empresas);
      
      // Ahora renderizar anuncios
      renderTaxivasAds();

      const emptyState = document.getElementById('taxivas-empty-state');
      if (emptyState) {
        const hasItems = Array.isArray(taxivasData.empresas) && taxivasData.empresas.length > 0;
        emptyState.hidden = hasItems;
        emptyState.textContent = hasItems ? '' : 'No hay opciones de TaxiVAS disponibles por ahora.';
      }

      return taxivasData;
      
    } catch (error) {
      console.error('🚕 Error cargando datos TaxiVas:', error);

      const emptyState = document.getElementById('taxivas-empty-state');
      if (emptyState) {
        emptyState.hidden = false;
        emptyState.textContent = 'No se pudieron cargar las opciones de TaxiVAS.';
      }

      throw error;
    }
  }
  
  // Función para renderizar anuncios específicamente
  function renderTaxivasAds() {
    try {
      const container = document.getElementById('taxivas-ads');
      if (!container) {
        return;
      }

      let items = [];
      const adsData = window.adsData;

      if (Array.isArray(adsData?.placements?.taxivas) && adsData.placements.taxivas.length) {
        const taxivasIds = adsData.placements.taxivas;
        items = taxivasIds.map(id => window.adsById?.[id]).filter(Boolean);
      } else if (Array.isArray(adsData?.placements?.home) && adsData.placements.home.length) {
        const homeIds = adsData.placements.home;
        items = homeIds.map(id => window.adsById?.[id]).filter(Boolean);
      } else if (Array.isArray(adsData?.ads) && adsData.ads.length > 0) {
        items = [adsData.ads[0]];
      }

      if (!items.length) {
        container.innerHTML = '';
        return;
      }

      container.innerHTML = items.map((ad) => {
        const imgSrc = getVersionedAssetUrl(ad?.imagen || '/img/anuncios/default.png');
        const href = ad?.link || '#';
        return `<a class="ad-link" href="${href}" target="${href !== '#' ? '_blank' : '_self'}" rel="noopener"><img src="${imgSrc}" alt="Anuncio TaxiVAS" loading="lazy" decoding="async" width="970" height="250"></a>`;
      }).join('');
    } catch (error) {
      console.warn('TaxiVAS ads render failed', error);
    }
  }
  
  // Inicializar carga


    // == helpers para teléfonos / whatsapp ==
    const DEFAULT_COUNTRY = '593';
    function sanitizeNumber(raw) {
        if (!raw) return '';
        let s = String(raw).replace(/\D/g, '');    // solo dígitos
        s = s.replace(/^0+/, '');                   // quitar ceros iniciales
        // si parece número local (<=9 dígitos) anteponer country
        if (s && s.length <= 9 && !s.startsWith(DEFAULT_COUNTRY)) s = DEFAULT_COUNTRY + s;
        return s;
    }
    function formatDisplayNumber(digits) {
        if (!digits) return '';
        if (digits.startsWith(DEFAULT_COUNTRY)) {
            const rest = digits.slice(DEFAULT_COUNTRY.length);
            return `+${DEFAULT_COUNTRY} ${rest}`;
        }
        return `+${digits}`;
    }
    function buildWhatsAppHref(digits, fromLabel = 'busvas.com') {
        if (!digits) return '#';
        const msg = encodeURIComponent(`Vengo de ${fromLabel}, quiero información de los horarios`);
        return `https://wa.me/${digits}?text=${msg}`;
    }

    // Renderiza las empresas de taxi puerta a puerta (estructura corregida: h3 directo, ranting con rating-stars y rating-number)
    function renderTaxiEmpresas(empresas) {
        const container = document.getElementById('taxi-empresas-cards');
        if (!container || !empresas) return;
        container.innerHTML = empresas.map(empresa => {
            const rawPhone = empresa.telefono || empresa.phone || '';
            const digits = sanitizeNumber(rawPhone);
            const waHref = digits ? buildWhatsAppHref(digits) : '#';
            const displayPhone = digits ? formatDisplayNumber(digits) : (rawPhone || '');
            const phoneHtml = digits
                ? `<a class="taxi-phone-link" href="${waHref}" target="_blank" rel="noopener noreferrer" title="Enviar WhatsApp">${displayPhone}</a>`
                : (rawPhone ? `<span class="taxi-phone-raw">${rawPhone}</span>` : '');

            const phoneIconHtml = digits
                ? `<a class="taxi-info-icon whatsapp-link" href="${waHref}" target="_blank" rel="noopener noreferrer" title="WhatsApp"><i class="fas fa-phone"></i></a>`
                : '';

            const rating = calculateAverageRating(empresa.rating_global);
            const starsHtml = generateStarRating(rating);

            return `
            <div class="taxi-card">
                <div class="taxi-header">
                    <div class="taxi-logo-container">
                  <img src="${getVersionedAssetUrl(empresa.logo || '/img/taxivas/default.png')}" alt="${empresa.nombre}" class="taxi-logo" width="80" height="80">
                    </div>
                    <div class="taxi-info-container">
                        <h3 class="taxi-title">${empresa.nombre}</h3>
                        <div class="taxi-rating">
                            <span class="rating-stars">${starsHtml}</span>
                            <span class="rating-number">(${rating.toFixed(1)})</span>
                        </div>
                    </div>
                </div>
                <div class="taxi-body">
                    ${empresa.sitio_web ? `<a href="${empresa.sitio_web}" target="_blank" class="taxi-site">Sitio web</a>` : ''}
                    ${empresa.servicios && empresa.servicios.length > 0 ? `<p class="taxi-services">${empresa.servicios.join(', ')}</p>` : ''}
                    <div class="taxi-ciudades">
                        <strong>Ciudades:</strong>
                        ${empresa.ciudades.map(ciudad => `<span class="taxi-ciudad">${ciudad}</span>`).join('')}
                    </div>
                    ${phoneHtml || phoneIconHtml ? `<div class="taxi-contact-row"><strong>Contacto:</strong> ${phoneHtml} ${phoneIconHtml}</div>` : ''}
                </div>
            </div>
            `;
        }).join('');
    }

    // Helpers para rating
    function calculateAverageRating(ratingObj) {
        if (!ratingObj) return 0;
        const values = Object.values(ratingObj);
        return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    }
    function generateStarRating(rating) {
        const fullStars = Math.floor(rating);
        const hasHalfStar = rating % 1 >= 0.5;
        let stars = '';
        for (let i = 0; i < 5; i++) {
            if (i < fullStars) stars += '★';
            else if (i === fullStars && hasHalfStar) stars += '☆';
            else stars += '☆';
        }
        return stars;
    }

    function initBusvasTaxivas() {
      const section = document.getElementById('taxivas-section');
      if (!section) {
        return Promise.resolve();
      }

      if (window.__BUSVAS_TAXIVAS_READY__) {
        return Promise.resolve(window.taxivasData || null);
      }

      if (taxivasInitPromise) {
        return taxivasInitPromise;
      }

      taxivasInitPromise = loadTaxivasWithAds()
        .then(() => {
          window.__BUSVAS_TAXIVAS_READY__ = true;
          return window.taxivasData || null;
        })
        .finally(() => {
          if (!window.__BUSVAS_TAXIVAS_READY__) {
            taxivasInitPromise = null;
          }
        });

      return taxivasInitPromise;
    }

    window.initBusvasTaxivas = initBusvasTaxivas;

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        initBusvasTaxivas().catch(() => { });
      }, { once: true });
    } else {
      initBusvasTaxivas().catch(() => { });
    }
  })();