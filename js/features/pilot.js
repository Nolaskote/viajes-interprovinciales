(function () {
    'use strict';
    const R = window.BusvasRoutes;
    let dataPromise, rows = [], evidence = {}, current = { origin: '', destination: '' }, requestId = 0, restoringTerritory = false;
    const esc = s => String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const safeUrl = value => { try { const u = new URL(value, location.origin); return ['http:','https:','mailto:','tel:'].includes(u.protocol) ? u.href : ''; } catch { return ''; } };
    function host() {
        let node = document.getElementById('pilot-results-section');
        if (!node) { node = document.createElement('section'); node.id = 'pilot-results-section'; node.className = 'section pilot-section'; document.querySelector('main').insertBefore(node,document.getElementById('spa-static-under-sections')); }
        return node;
    }
    function display(markup, status) {
        document.querySelectorAll('.section').forEach(n => n.classList.remove('active-section'));
        const node = host(); node.innerHTML = markup; node.dataset.state = status; node.classList.add('active-section');
        document.body.classList.add('busvas-query-view');
        node.setAttribute('aria-busy', String(status === 'loading'));
        node.querySelector('h2')?.focus({preventScroll:true});
        window.scrollTo({top:0,behavior:'instant'});
    }
    function heading(title) { return `<h2 tabindex="-1">${esc(title)}</h2><p class="pilot-query">${esc(current.origin)} → ${esc(current.destination)}</p><div class="pilot-actions"><button type="button" data-pilot-action="edit">Cambiar trayecto</button><button type="button" data-pilot-action="home">Explorar provincias</button></div>`; }
    function state(status, title, message) {
        display(heading(title) + `<div class="pilot-state" role="${status === 'error' || status === 'offline' ? 'alert' : 'status'}"><p>${esc(message)}</p></div>` +
            (status === 'loading' ? '' : '<div class="pilot-actions"><button type="button" data-pilot-action="retry">Reintentar</button><button type="button" data-pilot-action="edit">Editar búsqueda</button><button type="button" data-pilot-action="home">Explorar provincias</button></div>'), status);
    }
    async function json(path) {
        const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 12000);
        try { const res = await fetch(path, {signal:controller.signal}); if (!res.ok) throw new Error('HTTP '+res.status); return await res.json(); }
        finally { clearTimeout(timeout); }
    }
    function load() {
        if (!dataPromise) dataPromise = Promise.all([json('/data/data.json'),json('/data/coop.json'),json('/data/provenance.json')]).then(([data, coops, provenance]) => {
            if (!Array.isArray(data.provincias)) throw new Error('Invalid route data');
            rows = R.buildIndex(data, coops); evidence = provenance; return rows;
        }).catch(err => { dataPromise = null; throw err; });
        return dataPromise;
    }
    function contact(row) {
        return safeUrl(row.contacts.web || row.contacts.facebook || (row.contacts.email ? 'mailto:'+row.contacts.email : '') || (row.phones[0] ? 'tel:'+String(Array.isArray(row.phones)?row.phones[0]:row.phones).replace(/[^+\d]/g,'') : ''));
    }
    function sourceBlock(row, time) {
        const item = R.provenanceFor(evidence,R.routeKey(row.terminalId,row.cooperativeId,row.destination,time));
        const source = item?.source || { label: 'Registro de horarios de Busvas', url: '/data/data.json', type:'registro_autor' };
        const href = safeUrl(source.url), confirm = safeUrl(item?.confirmationUrl) || contact(row);
        const labels = {inactive:'Servicio marcado inactivo en la fuente; confirme antes de viajar',documentary_match:'Coincidencia documental; confirme la operación',not_located:'Hora no localizada en la fuente consultada',evidence_not_attached:'Sin evidencia externa adjunta a esta salida',old_source:'Fuente antigua; requiere confirmación'};
        const status = item?.evidenceStatus || 'evidence_not_attached';
        return `<div class="pilot-source"><p class="pilot-evidence-status"><strong>Estado del dato:</strong> ${esc(labels[status] || labels.evidence_not_attached)}</p><p><strong>Fuente:</strong> ${href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(source.type === 'registro_autor' ? 'Investigación de horarios del autor' : 'Fuente enlazada del operador')}</a>` : esc(source.type === 'registro_autor' ? 'Investigación de horarios del autor' : 'Fuente enlazada del operador')}</p>
            <p><strong>Canal:</strong> ${esc(source.type === 'oficial_web' ? 'web oficial' : source.type === 'terminal' ? 'terminal' : source.type === 'usuario' ? 'aporte de usuario' : source.type === 'portal_externo' ? 'portal externo' : 'registro del autor')}</p>
            <p><strong>Última comprobación externa:</strong> ${esc(item?.externalCheckedAt || 'Sin registrar')}</p>
            <p><strong>Revisión del registro:</strong> ${esc(item?.recordCheckedAt || 'Sin registrar')}</p>
            ${item?.comparison ? `<p><strong>Contraste:</strong> ${esc(item.comparison)}</p>` : ''}
            ${confirm ? `<a class="pilot-confirm" href="${esc(confirm)}" target="_blank" rel="noopener">Confirmar con la cooperativa</a>` : '<p>Canal de confirmación todavía no registrado.</p>'}
            <a class="pilot-correction" href="mailto:busvasvos@gmail.com?subject=Actualización%20de%20horario%20Busvas">Aportar una actualización</a></div>`;
    }
    function card(row, index) {
        const activeTimes = row.times.filter(t => R.provenanceFor(evidence,R.routeKey(row.terminalId,row.cooperativeId,row.destination,t)).evidenceStatus !== 'inactive');
        const next = R.nextDeparture(activeTimes);
        return `<article class="pilot-route-card" data-row="${index}"><h3>${esc(row.cooperative)}</h3><p><strong>Terminal de salida:</strong> ${esc(row.terminal)}</p><p><strong>Trayecto publicado:</strong> ${esc(row.destination)}</p>
            <p class="pilot-reference">Horario referencial — confirme en el terminal</p>
            ${next ? `<p class="pilot-next">Próxima salida: <strong>${esc(next.time)}</strong> ${next.tomorrow ? '(mañana)' : '(hoy)'}</p><label for="pilot-time-${index}">Salida que desea consultar</label><select id="pilot-time-${index}" data-pilot-time="${index}">${row.times.map(t => `<option ${t === next.time ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : '<p class="pilot-missing">Trayecto sin horas registradas. Consulte el canal oficial.</p>'}
            <details open><summary>Fuente, fecha y confirmación</summary><div data-pilot-source="${index}">${sourceBlock(row,next?.time || '')}</div></details>
            ${next ? `<div class="pilot-actions"><button type="button" data-pilot-save="${index}">Guardar ruta</button><button type="button" data-pilot-share="${index}">Compartir consulta</button></div>` : ''}</article>`;
    }
    let displayed = [];
    async function search(origin, destination, options = {}) {
        const id = ++requestId;
        current = {origin:String(origin || '').trim(),destination:String(destination || '').trim()};
        if (!R.normalize(origin) || !R.normalize(destination)) { state('invalid','Complete el origen y el destino','Escriba ambas ciudades para consultar los trayectos.'); return; }
        document.querySelector('.search-modal-close')?.click();
        if (!options.restore) {
            const hash = '#consulta?' + new URLSearchParams({origen:current.origin,destino:current.destination});
            if (location.hash !== hash) history.pushState({busvas:'consulta'},'',hash);
        }
        state('loading','Buscando rutas','Estamos cargando las alternativas y la procedencia de los horarios.');
        try {
            await load(); if (id !== requestId) return;
            const result = R.search(rows,current.origin,current.destination); displayed = result.rows;
            if (!displayed.length) { state('empty','No encontramos esa ruta','No hay coincidencias. Revise los nombres o explore los terminales disponibles.'); return; }
            const clock = new Intl.DateTimeFormat('es-EC',{timeZone:'America/Guayaquil',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
            display(heading('Alternativas de viaje') + `<p class="pilot-timing">Hora de referencia: ${clock}, Ecuador continental (UTC−5). Programación referencial repetida cada día. Las horas pasadas se calculan para mañana; este cálculo no confirma que el servicio opere. Confirme fines de semana y feriados con el operador.</p><div class="pilot-grid">${displayed.map(card).join('')}</div><p class="pilot-feedback" role="status" aria-live="polite"></p>`, 'results');
            try { const recents = JSON.parse(localStorage.getItem('busvas_pilot_recent_v1') || '[]'); localStorage.setItem('busvas_pilot_recent_v1',JSON.stringify([current,...recents.filter(x=>x.origin!==current.origin||x.destination!==current.destination)].slice(0,8))); } catch {}
        } catch (err) {
            if (id !== requestId) return;
            state(navigator.onLine ? 'error' : 'offline',navigator.onLine ? 'No pudimos cargar las rutas' : 'Sin conexión','Compruebe su conexión y vuelva a intentarlo. Su búsqueda permanece escrita.');
        }
    }
    function restore() {
        if (location.hash.startsWith('#territorio?')) {
            document.body.classList.remove('busvas-query-view');host().classList.remove('active-section');
            const params=new URLSearchParams(location.hash.slice(12));restoringTerritory=true;
            Promise.resolve(window.selectProvince(params.get('provincia'))).then(()=>{
                const terminal=(window.appData.currentProvince?.terminales || []).find(t=>t.id===params.get('terminal'));
                if(terminal)window.selectTerminal(terminal);
            }).finally(()=>{restoringTerritory=false;});
            return true;
        }
        if (location.hash.startsWith('#consulta?')) {
            const params = new URLSearchParams(location.hash.slice(10)); search(params.get('origen'),params.get('destino'),{restore:true}); return true;
        }
        host().classList.remove('active-section'); document.body.classList.remove('busvas-query-view'); return false;
    }
    document.addEventListener('click', async event => {
        const sourceLink=event.target.closest('[data-source-origin]');
        if(sourceLink){await search(sourceLink.dataset.sourceOrigin,sourceLink.dataset.sourceDestination);return;}
        const action = event.target.closest('[data-pilot-action]')?.dataset.pilotAction;
        if (action === 'retry') await search(current.origin,current.destination,{restore:true});
        if (action === 'edit') { await window.loadBusvasFeature?.('search'); window.openBusvasSearchModal?.(); document.getElementById('search-origin').value=current.origin; document.getElementById('search-dest').value=current.destination; document.getElementById('search-origin').focus(); }
        if (action === 'home') { document.body.classList.remove('busvas-query-view'); history.pushState({section:'home'},'','#home'); window.goHome?.(true); }
        const save = event.target.closest('[data-pilot-save]');
        if (save) {
            const row = displayed[Number(save.dataset.pilotSave)], time = document.getElementById('pilot-time-'+save.dataset.pilotSave).value;
            await window.loadBusvasFeature?.('favorites');
            window.addFavoriteRouteImpl?.({coop:row.cooperative,origen:row.terminal,destino:row.destination,hora:time,horarios:row.times,precio:''});
            document.querySelector('.pilot-feedback').textContent='Ruta guardada en este navegador.';
        }
        const share = event.target.closest('[data-pilot-share]');
        if (share) {
            const text = `Consulta de horarios referenciales de ${current.origin} a ${current.destination}. Confirme con la cooperativa. ${location.href}`;
            try { if(navigator.share) await navigator.share({title:'Busvas',text,url:location.href}); else await navigator.clipboard.writeText(text); document.querySelector('.pilot-feedback').textContent='Consulta preparada para compartir.'; } catch { document.querySelector('.pilot-feedback').textContent='Puede copiar el enlace desde la barra de dirección.'; }
        }
    });
    document.addEventListener('change',event=>{
        if (!event.target.matches('[data-pilot-time]'))return;
        const id=Number(event.target.dataset.pilotTime); document.querySelector(`[data-pilot-source="${id}"]`).innerHTML=sourceBlock(displayed[id],event.target.value);
    });
    window.addEventListener('popstate',()=>{ if(!restore()) window.goHome?.(true); });
    document.addEventListener('click',event=>{if((location.hash.startsWith('#consulta?')||location.hash.startsWith('#territorio?')) && event.target.closest('#back-btn')) {event.preventDefault();event.stopImmediatePropagation();history.back();}},true);
    window.addEventListener('busvas:territory',event=>{
        if(restoringTerritory)return;
        const params=new URLSearchParams({provincia:window.appData.currentProvince.id});
        if(event.detail.level==='terminal')params.set('terminal',window.appData.currentTerminal.id);
        const hash='#territorio?'+params;if(location.hash!==hash)history.pushState({busvas:'territorio'},'',hash);
    });
    function enhanceCardKeys(){
        document.body.classList.toggle('busvas-home-view',Boolean(document.querySelector('#home-section.active-section')));
        document.querySelectorAll('#province-grid .card,#terminal-grid .card').forEach(card=>{if(!card.hasAttribute('tabindex')){card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-label',card.textContent.trim());}});
    }
    document.addEventListener('keydown',event=>{if(event.target.matches('#province-grid .card,#terminal-grid .card')&&['Enter',' '].includes(event.key)){event.preventDefault();event.target.click();}});
    new MutationObserver(()=>{if(!host().classList.contains('active-section'))document.body.classList.remove('busvas-query-view');enhanceCardKeys();}).observe(document.querySelector('main'),{attributes:true,childList:true,subtree:true,attributeFilter:['class']});
    enhanceCardKeys();
    if (location.hash.startsWith('#consulta?')) load().catch(() => {});
    window.BusvasPilot={search,restore,sourceBlock};
    window.addEventListener('busvas:ready',()=>{ if(location.hash.startsWith('#consulta?')||location.hash.startsWith('#territorio?'))restore(); });
})();

