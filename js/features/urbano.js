// urbano.js
// Lógica y renderizado de urbano separada del script principal

// ========== RENDER URBANO ========== 
async function renderUrbano() {
    const container = document.getElementById('urbano-container');
    if (!container) return;
    container.innerHTML = '<div class="loading">Cargando rutas urbanas...</div>';
    let data = null;
    // Usar datos precargados si existen y son válidos
    if (window.urbanoData && Array.isArray(window.urbanoData.provincias) && window.urbanoData.provincias.length > 0) {
        data = window.urbanoData;
    } else {
        try {
            const urbanoUrl = typeof window.getBusvasAssetUrl === 'function'
                ? window.getBusvasAssetUrl('/data/urbano.json')
                : '/data/urbano.json';
            const resp = await fetch(urbanoUrl);
            if (!resp.ok) throw new Error('No se pudo cargar urbano.json');
            data = await resp.json();
            window.urbanoData = data; // Guardar para uso offline
        } catch (e) {
            console.error('[URBANO] Error al cargar urbano.json:', e);
            container.innerHTML = '<div class="error">No se pudo cargar la información de buses urbanos.</div>';
            return;
        }
    }
    try {
        if (!data.provincias || !Array.isArray(data.provincias)) throw new Error('Estructura inválida');
        let html = '';
        // Filtrar por provincia y terminal seleccionados
        const provId = window.appData?.currentProvince?.id;
        const termId = window.appData?.currentTerminal?.id;
        let provs = data.provincias;
        if (provId) {
            provs = provs.filter(p => p.id === provId);
        }
        provs.forEach(prov => {
            html += `<div class="urbano-provincia"><h3>${escapeHtml(prov.nombre)}</h3>`;
            let ciudades = prov.ciudades;
            if (termId) {
                ciudades = ciudades.filter(c => c.id === termId);
            }
            if (ciudades && Array.isArray(ciudades)) {
                ciudades.forEach(ciudad => {
                    html += `<div class="urbano-ciudad"><h4>${escapeHtml(ciudad.nombre)}</h4><ul class="urbano-rutas">`;
                    if (ciudad.rutas && Array.isArray(ciudad.rutas)) {
                        ciudad.rutas.forEach(ruta => {
                            html += `<li><span class="urbano-numero">${escapeHtml(ruta.numero)}</span> <span class="urbano-desc">${escapeHtml(ruta.descripcion)}</span></li>`;
                        });
                    }
                    html += '</ul></div>';
                });
            }
            html += '</div>';
        });
        container.innerHTML = html;
    } catch (e) {
        console.error('[URBANO] Error:', e);
        container.innerHTML = '<div class="error">No se pudo cargar la información de buses urbanos.</div>';
    }
}

// ========== ESCAPE HTML ========== 
function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[&<>"']/g, ch => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[ch] || ch);
}

// ========== INTEGRACIÓN AUTOMÁTICA ========== 
function initBusvasUrbano() {
    if (window.__BUSVAS_URBANO_READY__) return;
    const btnUrbano = document.getElementById('btn-urbano');
    const btnHoras = document.getElementById('btn-horas');
    const toggleAllBtn = document.getElementById('toggle-all');
    if (btnUrbano) {
        btnUrbano.addEventListener('click', () => {
            const coopGrid = document.getElementById('cooperative-container');
            const urbanoGrid = document.getElementById('urbano-container');
            if (btnUrbano.dataset.mode !== 'urbano') {
                if (coopGrid) coopGrid.style.display = 'none';
                if (urbanoGrid) {
                    urbanoGrid.style.display = 'grid';
                    renderUrbano();
                }
                if (btnHoras) btnHoras.style.display = 'none';
                if (toggleAllBtn) toggleAllBtn.style.display = 'none';
                btnUrbano.textContent = 'INTERPROVINCIAL';
                btnUrbano.dataset.mode = 'urbano';
            } else {
                if (coopGrid) coopGrid.style.display = 'grid';
                if (urbanoGrid) urbanoGrid.style.display = 'none';
                if (btnHoras) btnHoras.style.display = '';
                if (toggleAllBtn) toggleAllBtn.style.display = '';
                btnUrbano.textContent = 'URBANO';
                btnUrbano.dataset.mode = '';
            }
        });
    }
    window.__BUSVAS_URBANO_READY__ = true;
}

window.initBusvasUrbano = initBusvasUrbano;

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBusvasUrbano, { once: true });
} else {
    initBusvasUrbano();
}
