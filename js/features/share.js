(function () {
    'use strict';

    // Antes de compartir, resuelve el nombre "real" guardado en la ruta (ej.
    // "Coop Riobamba") al nombre que SE DEBE mostrar según modif.js (nombre
    // completo si la cooperativa tiene permiso, o la versión abreviada tipo
    // "Coop R" si no). Sin esto, compartir filtraba el nombre completo aunque
    // en pantalla estuviera enmascarado, porque el botón lee el dato crudo,
    // no el texto ya renderizado en el DOM.
    function getDisplayCoopName(realName) {
        var name = String(realName || '').trim();
        if (!name) return '';
        if (!window.MODIF || typeof window.MODIF.getCooperativeName !== 'function') return name;
        var allCoops = (window.appData && window.appData.cooperativas) || {};
        for (var id in allCoops) {
            if (Object.prototype.hasOwnProperty.call(allCoops, id) && allCoops[id] && allCoops[id].nombre === name) {
                return window.MODIF.getCooperativeName(id, allCoops[id]);
            }
        }
        return name;
    }

    // ── Construcción del texto ──────────────────────────────────────────────
    function buildTextFromRoute(route) {
        if (route && route.type === 'connection') {
            return buildTextFromConnectionRoute(route);
        }
        var coop    = getDisplayCoopName(route.coop || '');
        var origen  = route.origen  || '';
        var destino = route.destino || '';
        var hora    = route.hora    || '';
        var precio  = route.precio  || '';
        var provincia = (window.appData && window.appData.currentProvince && window.appData.currentProvince.nombre) || '';
        var terminal  = (window.appData && window.appData.currentTerminal  && window.appData.currentTerminal.nombre)  || '';

        var lines = ['🚌 *Horario encontrado en Busvas*', ''];
        if (coop)   lines.push('🏢 Cooperativa: *' + coop + '*');
        if (origen && destino) lines.push('🗺️ Ruta: ' + origen + ' → ' + destino);
        else if (destino)      lines.push('📍 Destino: ' + destino);
        if (hora)   lines.push('⏰ Salida seleccionada: *' + hora + '*');

        var horarios = Array.isArray(route.horarios) ? route.horarios.filter(Boolean) : [];
        if (horarios.length > 1) {
            lines.push('🕐 Todos los horarios: ' + horarios.join(' · '));
        }

        var lugar = [terminal, provincia].filter(Boolean).join(', ');
        if (lugar) lines.push('🏛️ Terminal: ' + lugar);
        var queryUrl = new URL(window.location.href);
        queryUrl.hash = 'consulta?' + new URLSearchParams({origen: origen, destino: destino}).toString();
        lines.push('', 'Horario referencial. Confirme la salida con la cooperativa o el terminal.', '🔗 ' + queryUrl.href);
        return lines.join('\n');
    }

    function buildTextFromConnectionRoute(route) {
        var legs = Array.isArray(route.legs) ? route.legs : [];
        var leg1 = legs[0] || {};
        var leg2 = legs[1] || {};
        var leg1Coop = getDisplayCoopName(leg1.coop || '') || 'Cooperativa';
        var leg2Coop = getDisplayCoopName(leg2.coop || '') || 'Cooperativa';

        var lines = ['🚌 *Ruta con transbordo en Busvas*', ''];
        lines.push('🔀 Vía *' + (route.viaNombre || leg1.destino || '') + '* (sin bus directo)');
        lines.push('');
        lines.push('1️⃣ ' + leg1Coop + ': ' + (leg1.origen || '') + ' → ' + (leg1.destino || ''));
        if (leg1.hora) lines.push('   ⏰ ' + leg1.hora);
        lines.push('');
        lines.push('2️⃣ ' + leg2Coop + ': ' + (leg2.origen || '') + ' → ' + (leg2.destino || ''));
        if (leg2.hora) lines.push('   ⏰ ' + leg2.hora);
        lines.push('', '⚠️ Revisa que el segundo bus salga después de que llegue el primero.');
        lines.push('', '🔗 busvas.com');
        return lines.join('\n');
    }

    function buildTextFromTimeEl(timeEl) {
        return buildTextFromRoute({
            coop:    timeEl.dataset.coop    || '',
            origen:  timeEl.dataset.origen  || '',
            destino: timeEl.dataset.destino || '',
            hora:    timeEl.dataset.hora    || '',
            precio:  timeEl.dataset.precio  || ''
        });
    }

    // ── Feedback visual ─────────────────────────────────────────────────────
    function showDone(btn, doneClass) {
        var cls  = doneClass || 'share-btn--done';
        var icon = btn.querySelector('i');
        if (icon) icon.className = 'fas fa-check';
        btn.classList.add(cls);
        setTimeout(function () {
            if (icon) icon.className = 'fas fa-share-alt';
            btn.classList.remove(cls);
        }, 1800);
    }

    // ── Compartir / Copiar ──────────────────────────────────────────────────
    function legacyCopy(text, btn, doneClass) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); showDone(btn, doneClass); } catch (e) {}
        document.body.removeChild(ta);
    }

    function doShareText(text, btn, doneClass) {
        if (navigator.share) {
            navigator.share({ title: 'Busvas – Horario de bus', text: text }).catch(function () {});
            return;
        }
        if (navigator.clipboard) {
            navigator.clipboard.writeText(text)
                .then(function () { showDone(btn, doneClass); })
                .catch(function () { legacyCopy(text, btn, doneClass); });
        } else {
            legacyCopy(text, btn, doneClass);
        }
    }

    // ── API pública ──────────────────────────────────────────────────────────
    window.busvasShare = {
        textFromRoute:  buildTextFromRoute,
        textFromTimeEl: buildTextFromTimeEl,
        doShare:        doShareText
    };

})();
