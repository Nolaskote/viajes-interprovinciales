(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.BusvasRoutes = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';
    const aliases = { 'sto domingo': 'santo domingo', 'sto dgo': 'santo domingo', 'santo dgo': 'santo domingo', 'quitumbe': 'quito', 'quito quitumbe': 'quito' };
    function normalize(value) {
        const text = String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
        return aliases[text] || text;
    }
    function routeKey(terminalId, cooperativeId, destination, time) {
        return [terminalId, cooperativeId, normalize(destination), time].join('|');
    }
    function buildIndex(data, cooperatives) {
        const rows = [];
        for (const province of data.provincias || []) {
            for (const terminal of province.terminales || []) {
                for (const cooperative of terminal.cooperativas || []) {
                    const metadata = cooperatives[cooperative.id] || {};
                    for (const route of cooperative.rutas || []) {
                        const times = [...new Set((route.horarios || []).filter(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)))].sort();
                        rows.push({ provinceId: province.id, province: province.nombre, terminalId: terminal.id, terminal: terminal.nombre,
                            cooperativeId: cooperative.id, cooperative: metadata.nombre || cooperative.nombre || cooperative.id,
                            destination: route.destino || '', times, contacts: metadata.redes || {}, phones: metadata.telefono_gerencia || [],
                            sourceRoute: route, context: { province, terminal, cooperative } });
                    }
                }
            }
        }
        return rows;
    }
    function matches(candidate, query) {
        const text = normalize(candidate);
        return normalize(query).split(' ').every(token => text.split(' ').includes(token));
    }
    function search(rows, origin, destination) {
        if (!normalize(origin) || !normalize(destination)) return { status: 'invalid', rows: [] };
        const found = rows.filter(r => matches(r.terminal, origin) && matches(r.destination, destination));
        return { status: found.length ? 'results' : 'empty', rows: found };
    }
    function nextDeparture(times, now = new Date()) {
        const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now).map(p => [p.type, p.value]));
        const day = `${parts.year}-${parts.month}-${parts.day}`;
        return times.map(time => {
            let date = new Date(`${day}T${time}:00-05:00`);
            const tomorrow = date < now;
            if (tomorrow) date = new Date(date.getTime() + 86400000);
            return { time, tomorrow, date, minutes: (date - now) / 60000 };
        }).sort((a, b) => a.date - b.date)[0] || null;
    }
    function provenanceFor(database, key) {
        const override = database.records?.[key] || {};
        return { ...(database.defaults || {}), ...override, source: database.sources?.[override.sourceId] || override.source || database.defaults?.source };
    }
    return { normalize, routeKey, buildIndex, search, nextDeparture, provenanceFor };
});
