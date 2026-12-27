/* ============================================================================
 * smarthome.shelly.js  –  Shelly-Geräte einsammeln, abgleichen und verwalten (Zusatzmodul, Version 1.0)
 *
 * Einbindung: genau EINE Zeile in smarthome/index.html, NACH smarthome.startview.js:
 *     <script src="smarthome.shelly.js"></script>
 *
 * Was es tut
 *   - Editor → rechte Seitenleiste → "Smart Devices & Szenen" → Kategorie "📡 Shelly-Geräte":
 *       "Geräte suchen" startet über den Shelly-Helfer (kleines Programm auf dem PC) einen Netzwerk-Scan,
 *       darunter die Geräte nach Art gezählt (Schalter, Steckdosen, Dimmer …); ein Klick öffnet das Verwaltungsfenster.
 *   - Verwaltungsfenster: Suche, Filter, Details, eigener Name und Notiz je Gerät, Neu/Nicht erreichbar, Hinweise auf Ersatzgeräte.
 *   - Jede Suche wird mit dem Inventar ABGEGLICHEN: Das Gerät wird über seine MAC-Adresse erkannt (nicht über die IP).
 *     Neue Geräte werden ergänzt, bekannte aktualisiert (eigene Namen und Notizen bleiben), fehlende bleiben als "nicht erreichbar" stehen.
 *     Eine Suche ohne Treffer ändert nichts (z. B. falsches Netz) und warnt stattdessen.
 *   - Das Inventar steht im localStorage unter "smarthome.shelly" und ist damit Teil von "JSON exportieren" / Einstellungen-Export.
 *
 * Der Browser darf das Heimnetz nicht selbst absuchen. Deshalb spricht dieses Modul mit dem Shelly-Helfer auf 127.0.0.1
 * (Anschlüsse 48620–48629). Fehlt er, führt eine Anleitung Schritt für Schritt zum Start; ein Import der Inventar-Datei bleibt als Ausweg.
 * Passwörter für geschützte Geräte werden nur für die laufende Suche an den Helfer gegeben und nirgends gespeichert.
 *
 * Alle Texte von Geräten (Namen, Kanäle …) werden ausschließlich als Text eingesetzt (kein HTML) – ein Gerätename kann nichts ausführen.
 *
 * API: SmartHomeShelly.version · inventory() · merge(inv, scan, jetzt) · scan(opts) · cancel() · open(filter) · state() · config
 * ========================================================================== */
(function (global) {
    'use strict';
    if (global.SmartHomeShelly) return;

    const VERSION = '1.0';
    const doc = global.document;
    const LS_KEY = 'smarthome.shelly', LS_SEEN = 'smarthome.shelly.helperSeen';
    const PORTS = [48620, 48621, 48622, 48623, 48624, 48625, 48626, 48627, 48628, 48629];
    const HELPER_ZIP = 'shelly-helfer.zip';
    const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
    const safe = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch (e) { return fb; } };
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const config = { devicePort: null, subnets: null };                                  // nur für automatische Tests / Sonderfälle

    const KINDS = [
        ['schalter', '💡', 'Schalter / Relais'], ['steckdose', '🔌', 'Steckdosen'], ['dimmer', '🔆', 'Dimmer'], ['licht', '🌈', 'Lichter (Farbe / Weiß)'],
        ['rollladen', '🪟', 'Rollladen / Jalousie'], ['messgeraet', '📊', 'Messgeräte (PM, EM)'], ['sensor', '🌡️', 'Sensoren'], ['eingang', '🔘', 'Taster / Eingänge'], ['sonstiges', '❔', 'Sonstiges']
    ];
    const KIND = {}; KINDS.forEach(k => { KIND[k[0]] = { icon: k[1], label: k[2] }; });
    const kindOf = d => KIND[d.kind] || KIND.sonstiges;

    // ======================================================================
    // Inventar: Speicher
    // ======================================================================
    const emptyInv = () => ({ v: 1, devices: {}, scans: [] });
    function loadInv() {
        try { const o = JSON.parse(global.localStorage.getItem(LS_KEY) || 'null'); if (isObj(o) && isObj(o.devices)) { if (!Array.isArray(o.scans)) o.scans = []; o.v = 1; return o; } } catch (e) { /* leer */ }
        return emptyInv();
    }
    function saveInv(inv) {
        try { global.localStorage.setItem(LS_KEY, JSON.stringify(inv)); return true; }
        catch (e) { toast('Das Inventar konnte nicht gespeichert werden (Browser-Speicher voll oder gesperrt).'); return false; }
    }
    function mutate(fn) { const inv = loadInv(); const r = fn(inv); if (r === false) return false; saveInv(inv); emit(); return true; }       // immer frisch laden: kein Datenverlust durch alte Stände

    // ======================================================================
    // Inventar: Abgleich (rein, ohne Browser – wird getestet)
    // ======================================================================
    const TECH = ['ip', 'hostname', 'gen', 'model', 'app', 'modelName', 'ver', 'profile', 'kind', 'kindLabel', 'kindGuess', 'summary', 'channels', 'power', 'notes', 'via'];
    const str = v => (v === null || v === undefined) ? '' : String(v);
    const chanSig = d => (d.channels || []).map(c => c.type).join(',');
    function newRecord(f, now) {
        const d = { id: f.id, mac: f.mac || f.id, firstSeen: now, lastSeen: now, reachable: true, missed: 0, isNew: true, hidden: false, custom: '', note: '', name: str(f.name), auth: f.auth || { enabled: false, ok: true }, changes: [{ at: now, text: 'Erstmals gefunden' }] };
        TECH.forEach(k => { if (f[k] !== undefined) d[k] = f[k]; });
        if (!d.channels) d.channels = [];
        return d;
    }
    function pushChange(d, now, text) { if (!Array.isArray(d.changes)) d.changes = []; d.changes.push({ at: now, text: text }); if (d.changes.length > 25) d.changes.splice(0, d.changes.length - 25); }
    /**
     * Gleicht ein Suchergebnis mit dem Inventar ab. scan = { devices:[…], cancelled?, fromFile?, subnets?, seconds? }.
     *  - neu: ergänzt (isNew) · bekannt: technische Daten aktualisiert, eigene Angaben bleiben · fehlend: reachable=false, Daten bleiben
     *  - Eine Suche ohne Treffer bei vorhandenem Inventar, ein abgebrochener Lauf und ein Datei-Import ändern die Erreichbarkeit NICHT.
     */
    function merge(inv, scan, now) {
        const fresh = Array.isArray(scan && scan.devices) ? scan.devices.filter(d => isObj(d) && /^[0-9A-F]{12}$/i.test(str(d.id))) : [];
        fresh.forEach(d => { d.id = str(d.id).toUpperCase(); });
        const rep = { at: now, found: fresh.length, news: [], changed: [], missing: [], back: [], known: 0, warning: '', skippedMissing: false };
        const before = Object.keys(inv.devices).length, reachableBefore = Object.keys(inv.devices).filter(k => inv.devices[k].reachable).length;
        const seen = {};
        fresh.forEach(f => {
            seen[f.id] = true;
            const o = inv.devices[f.id];
            if (!o) { inv.devices[f.id] = newRecord(f, now); rep.news.push(f.id); return; }
            rep.known++;
            if (o.reachable === false) { rep.back.push(f.id); pushChange(o, now, 'Wieder erreichbar'); }
            if (f.ip && o.ip && f.ip !== o.ip) { rep.changed.push({ id: f.id, what: 'IP ' + o.ip + ' → ' + f.ip }); pushChange(o, now, 'IP-Adresse geändert: ' + o.ip + ' → ' + f.ip); }
            if (f.ver && o.ver && f.ver !== o.ver) { rep.changed.push({ id: f.id, what: 'Firmware ' + o.ver + ' → ' + f.ver }); pushChange(o, now, 'Firmware: ' + o.ver + ' → ' + f.ver); }
            const locked = f.auth && f.auth.ok === false && (o.channels || []).length > 0;       // Passwort fehlt diesmal: alte, gelesene Daten behalten
            TECH.forEach(k => {
                if (f[k] === undefined) return;
                if (locked && (k === 'channels' || k === 'summary' || k === 'power' || k === 'kind' || k === 'kindLabel' || k === 'kindGuess' || k === 'notes')) return;
                if (k === 'kind' && f.kindGuess && o.kind && !o.kindGuess) return;               // eine bloße Vermutung überschreibt keine gesicherte Art
                o[k] = f[k];
            });
            if (f.name && f.name !== o.name) { if (o.name) { rep.changed.push({ id: f.id, what: 'Name „' + o.name + '“ → „' + f.name + '“' }); pushChange(o, now, 'Name am Gerät geändert: ' + o.name + ' → ' + f.name); } o.name = f.name; }
            if (f.auth) o.auth = f.auth;
            o.reachable = true; o.missed = 0; o.lastSeen = now;
            if (!o.firstSeen) o.firstSeen = now;
        });
        const skip = !!(scan && (scan.cancelled || scan.fromFile)) || (fresh.length === 0 && before > 0);
        if (fresh.length === 0 && before > 0 && !(scan && (scan.cancelled || scan.fromFile))) rep.warning = 'Es wurde kein einziges Gerät gefunden. Das Inventar bleibt unverändert. Ist der Rechner mit dem Heimnetz verbunden (und nicht mit einem anderen Netz oder VPN)?';
        if (scan && scan.cancelled) rep.warning = 'Die Suche wurde abgebrochen. Gefundene Geräte wurden übernommen, fehlende nicht als „nicht erreichbar“ gewertet.';
        if (skip) rep.skippedMissing = true;
        else Object.keys(inv.devices).forEach(id => {
            if (seen[id]) return;
            const o = inv.devices[id];
            o.missed = (o.missed || 0) + 1;
            if (o.reachable !== false) { o.reachable = false; pushChange(o, now, 'Nicht erreichbar'); rep.missing.push(id); }
        });
        if (!skip && reachableBefore >= 6 && fresh.length < reachableBefore * 0.5) rep.warning = 'Es wurden nur ' + fresh.length + ' von ' + reachableBefore + ' bisher erreichbaren Geräten gefunden. Falls das nicht stimmt: Suche wiederholen und prüfen, ob alle Netzbereiche abgesucht wurden.';
        inv.scans.push({ at: now, found: rep.found, news: rep.news.length, missing: rep.missing.length, changed: rep.changed.length, seconds: scan && scan.seconds || null, file: !!(scan && scan.fromFile), cancelled: !!(scan && scan.cancelled) });
        if (inv.scans.length > 20) inv.scans.splice(0, inv.scans.length - 20);
        inv.lastScanAt = now;
        rep.text = rep.news.length + ' neu · ' + rep.known + ' bekannt' + (rep.missing.length ? ' · ' + rep.missing.length + ' nicht mehr erreichbar' : '') + (rep.back.length ? ' · ' + rep.back.length + ' wieder da' : '');
        return rep;
    }
    const displayName = d => d.custom || d.name || d.modelName || d.model || ('Shelly ' + str(d.mac).slice(-6));
    // Mögliche Ersatz-Beziehungen: gleiche Art und gleiche Kanäle, eines nicht erreichbar, das andere neu
    function replacementHints(inv, d) {
        const all = Object.keys(inv.devices).map(k => inv.devices[k]);
        const sig = x => x.kind + '|' + chanSig(x);
        if (d.reachable === false) return all.filter(x => x.id !== d.id && x.reachable !== false && x.isNew && sig(x) === sig(d) && !x.hidden);
        if (d.isNew) return all.filter(x => x.id !== d.id && x.reachable === false && !x.hidden && sig(x) === sig(d));
        return [];
    }

    // ======================================================================
    // Anzeige-Hilfen
    // ======================================================================
    const nf1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
    function ago(iso) {
        if (!iso) return 'noch nie';
        const t = Date.parse(iso); if (!Number.isFinite(t)) return '–';
        const s = Math.max(0, (Date.now() - t) / 1000);
        if (s < 60) return 'gerade eben'; if (s < 3600) return 'vor ' + Math.round(s / 60) + ' Min.'; if (s < 86400) return 'vor ' + Math.round(s / 3600) + ' Std.';
        if (s < 172800) return 'gestern'; if (s < 86400 * 14) return 'vor ' + Math.round(s / 86400) + ' Tagen';
        return new Date(t).toLocaleDateString('de-DE');
    }
    const fmtDT = iso => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–'; };
    function describeChannel(c) {
        const nm = c.name ? ' „' + c.name + '“' : '';
        const w = typeof c.power === 'number' ? ', ' + nf1.format(c.power) + ' W' : '';
        switch (c.type) {
            case 'switch': return 'Schalter ' + (c.idx + 1) + nm + ': ' + (c.on === null || c.on === undefined ? '?' : (c.on ? 'an' : 'aus')) + w;
            case 'light': return 'Licht ' + (c.idx + 1) + nm + ': ' + (c.on ? 'an' : 'aus') + (typeof c.brightness === 'number' ? ', ' + c.brightness + ' %' : '') + w;
            case 'rgb': return 'Farblicht ' + (c.idx + 1) + nm + ': ' + (c.on ? 'an' : 'aus') + (typeof c.brightness === 'number' ? ', ' + c.brightness + ' %' : '');
            case 'cover': return 'Rollladen ' + (c.idx + 1) + nm + ': ' + (c.state || '?') + (typeof c.pos === 'number' ? ', ' + c.pos + ' %' : '') + w;
            case 'input': return 'Eingang ' + (c.idx + 1) + nm;
            case 'power': return 'Messung ' + (c.idx + 1) + nm + (typeof c.power === 'number' ? ': ' + nf1.format(c.power) + ' W' : '');
            case 'temp': return 'Temperatur: ' + (typeof c.value === 'number' ? nf1.format(c.value) + ' °C' : '?');
            case 'hum': return 'Luftfeuchte: ' + (typeof c.value === 'number' ? nf1.format(c.value) + ' %' : '?');
            default: return str(c.type) + ' ' + (c.idx + 1) + nm;
        }
    }
    function oneLine(d) {                                                                // zweite Zeile in der Liste: das Wichtigste auf einen Blick
        const parts = [];
        parts.push((d.modelName || d.model || '?') + (d.gen ? ' · Gen' + d.gen : ''));
        if (d.summary) parts.push(d.summary);
        if (typeof d.power === 'number') parts.push(nf1.format(d.power) + ' W');
        return parts.join(' · ');
    }

    // ======================================================================
    // Kleine DOM-Hilfen (Texte nie als HTML!)
    // ======================================================================
    function h(tag, props) {
        const e = doc.createElement(tag);
        if (props) Object.keys(props).forEach(k => {
            const v = props[k]; if (v === undefined || v === null || v === false) return;
            if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
            else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v);
        });
        for (let i = 2; i < arguments.length; i++) { const c = arguments[i]; if (c === null || c === undefined || c === false) continue; e.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c); }
        return e;
    }
    function toast(msg) {
        injectStyles();
        const old = doc.getElementById('shl-toast'); if (old) old.remove();
        const t = h('div', { id: 'shl-toast', class: 'shl-toast', role: 'status', text: msg }); doc.body.appendChild(t);
        setTimeout(() => { if (t.parentNode) t.remove(); }, 5200);
    }

    // ======================================================================
    // Berechtigung (Benutzerverwaltung kiosk.users.js): Recht "Shelly-Geräte suchen und verwalten"
    // ======================================================================
    const canManage = () => { const U = global.KioskUsers; return !U || typeof U.can !== 'function' || U.can('smarthome', 'shelly'); };

    // ======================================================================
    // Verbindung zum Shelly-Helfer
    // ======================================================================
    const H = { base: null, info: null, checking: null };
    async function fetchJSON(url, opt, timeout) {
        const ctl = typeof AbortController === 'function' ? new AbortController() : null;
        const to = setTimeout(() => { try { ctl && ctl.abort(); } catch (e) { /* ignore */ } }, timeout || 2500);
        try {
            const r = await fetch(url, Object.assign({ cache: 'no-store', signal: ctl ? ctl.signal : undefined }, opt || {}));
            const j = await r.json().catch(() => null);
            return { ok: r.ok, status: r.status, json: j };
        } finally { clearTimeout(to); }
    }
    // Sucht den Helfer. onSlow wird gerufen, wenn der Browser vermutlich gerade nach der Erlaubnis fragt.
    async function findHelper(onSlow) {
        if (H.checking) return H.checking;
        H.checking = (async () => {
            const slow = setTimeout(() => { try { onSlow && onSlow(); } catch (e) { /* ignore */ } }, 1600);
            try {
                const order = H.base ? [H.base.port].concat(PORTS.filter(p => p !== H.base.port)) : PORTS;
                for (const p of order) {
                    try {
                        const r = await fetchJSON('http://127.0.0.1:' + p + '/v1/ping', null, 12000);
                        if (r.ok && r.json && r.json.app === 'shelly-helper') { H.base = { port: p, url: 'http://127.0.0.1:' + p }; H.info = r.json; try { global.localStorage.setItem(LS_SEEN, '1'); } catch (e) { /* ignore */ } return { ok: true, info: r.json, port: p }; }
                    } catch (e) { /* nächster Anschluss */ }
                }
                H.base = null; H.info = null; return { ok: false };
            } finally { clearTimeout(slow); H.checking = null; }
        })();
        return H.checking;
    }
    const post = (p, body) => fetchJSON(H.base.url + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Shelly-Helper': '1' }, body: JSON.stringify(body || {}) }, 8000);
    const get = p => fetchJSON(H.base.url + p, null, 8000);

    // ======================================================================
    // Suchlauf (ein gemeinsamer Zustand für Seitenleiste und Fenster)
    // ======================================================================
    const RUN = { state: 'idle', percent: 0, text: '', found: 0, error: '', report: null, slow: false, helper: null, cancelRequested: false };
    const LISTEN = [];
    function emit() { LISTEN.slice().forEach(fn => { try { fn(); } catch (e) { /* ignore */ } }); }
    const OPTS = { password: '', subnets: '' };                                          // Passwort nur im Arbeitsspeicher
    function parseSubnets(t) { return String(t || '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean); }

    async function runScan(opts) {
        opts = opts || {};
        if (RUN.state === 'connecting' || RUN.state === 'running') return;
        if (!canManage()) { toast('Für diesen Benutzer ist das Suchen nicht freigegeben.'); return; }
        RUN.state = 'connecting'; RUN.percent = 0; RUN.text = 'Verbindung zum Helfer …'; RUN.error = ''; RUN.report = null; RUN.slow = false; RUN.cancelRequested = false; emit();
        const f = await findHelper(() => { RUN.slow = true; emit(); });
        if (!f.ok) { RUN.state = 'idle'; RUN.slow = false; emit(); openSetup({ afterConnect: true }); return; }
        RUN.helper = f.info;
        if (f.info.api !== 1) { RUN.state = 'error'; RUN.error = 'Der Shelly-Helfer ist zu alt oder zu neu für diese Seite. Bitte das Helfer-Paket neu herunterladen.'; emit(); return; }
        const subs = parseSubnets(opts.subnets !== undefined ? opts.subnets : (config.subnets ? config.subnets.join(',') : OPTS.subnets));
        const body = {}; if (subs.length) body.subnets = subs; if (OPTS.password) body.password = OPTS.password; if (config.devicePort) body.devicePort = config.devicePort;
        let r; try { r = await post('/v1/scan', body); } catch (e) { r = { ok: false, json: { error: 'Keine Verbindung zum Helfer.' } }; }
        if (!r.ok) { RUN.state = 'error'; RUN.error = (r.json && r.json.error) || 'Die Suche konnte nicht gestartet werden.'; emit(); return; }
        await pollScan(r.json && r.json.job && r.json.job.id);
    }
    async function pollScan(jobId) {
        RUN.state = 'running'; emit();
        let fails = 0;
        for (;;) {
            await sleep(600);
            let r = null; try { r = await get('/v1/scan'); } catch (e) { r = null; }
            if (!r || !r.ok || !r.json || !r.json.job) { if (++fails >= 6) { RUN.state = 'error'; RUN.error = 'Die Verbindung zum Shelly-Helfer ist abgebrochen. Läuft das Helfer-Fenster noch?'; emit(); return; } continue; }
            fails = 0;
            const j = r.json.job;
            if (jobId && j.id !== jobId) { jobId = j.id; }
            RUN.percent = j.percent || 0; RUN.text = j.text || ''; RUN.found = j.found || 0;
            if (j.state === 'running') { emit(); continue; }
            if (j.state === 'error') { RUN.state = 'error'; RUN.error = j.error || 'Die Suche ist fehlgeschlagen.'; emit(); return; }
            // fertig oder abgebrochen: abgleichen
            const now = new Date().toISOString(); let rep = null;
            const res = j.result || { devices: [], cancelled: true };
            mutate(inv => { rep = merge(inv, res, now); });
            RUN.report = rep; RUN.state = 'done'; RUN.percent = 100; RUN.text = rep.text; emit();
            return;
        }
    }
    async function cancelScan() { RUN.cancelRequested = true; RUN.text = 'Wird abgebrochen …'; emit(); try { if (H.base) await post('/v1/scan/cancel', {}); } catch (e) { /* ignore */ } }

    // ======================================================================
    // Stile
    // ======================================================================
    function injectStyles() {
        if (doc.getElementById('shl-style')) return;
        const st = h('style', { id: 'shl-style' });
        st.textContent = [
            '.shl-ov,.shl-ov *{box-sizing:border-box}',
            '.shl-ov{position:fixed;inset:0;z-index:2147482000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6);backdrop-filter:blur(6px);font-family:"Segoe UI",Roboto,Arial,sans-serif;color:#fff;text-align:left}',
            '.shl-box{position:relative;display:flex;flex-direction:column;max-width:96vw;max-height:94vh;background:linear-gradient(160deg,rgba(38,12,12,.97),rgba(12,10,10,.98));border:1px solid rgba(255,80,80,.35);border-radius:16px;box-shadow:0 20px 70px rgba(0,0,0,.8)}',
            '.shl-head{display:flex;align-items:center;gap:12px;padding:14px 20px;border-bottom:1px solid rgba(255,255,255,.08)}',
            '.shl-head h2{margin:0;font-size:18px;font-weight:600;flex:1;color:#fff}',
            '.shl-x{border:0;background:rgba(255,255,255,.08);color:#fff;width:34px;height:34px;border-radius:50%;font-size:18px;cursor:pointer;padding:0}.shl-x:hover{background:rgba(255,255,255,.18)}',
            '.shl-btn{border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:#fff;border-radius:8px;padding:8px 14px;cursor:pointer;font:inherit;font-size:13.5px;margin:0}.shl-btn:hover{background:rgba(255,255,255,.16)}.shl-btn:disabled{opacity:.45;cursor:default}',
            '.shl-btn.pri{background:rgba(255,70,70,.32);border-color:rgba(255,90,90,.7);font-weight:600}.shl-btn.pri:hover{background:rgba(255,70,70,.48)}',
            '.shl-btn.dan{border-color:rgba(255,90,90,.45);color:#ffb3b3}.shl-btn.sm{padding:4px 10px;font-size:12px}',
            '.shl-in{background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.2);color:#fff;border-radius:8px;padding:8px 10px;font:inherit;font-size:14px;margin:0;width:100%}.shl-in:focus{outline:none;border-color:rgba(255,90,90,.7);box-shadow:0 0 0 3px rgba(255,70,70,.2)}',
            '.shl-note{font-size:12.5px;opacity:.72;line-height:1.45;margin:6px 0}',
            '.shl-bar{height:8px;border-radius:5px;background:rgba(255,255,255,.12);overflow:hidden;margin:8px 0 4px}.shl-bar>i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ff5a5a,#ffb36b);transition:width .35s ease}',
            '.shl-badge{font-size:11px;padding:2px 9px;border-radius:999px;background:rgba(255,255,255,.12);white-space:nowrap}.shl-badge.new{background:rgba(255,184,108,.25);color:#ffd9a3}.shl-badge.off{background:rgba(255,90,90,.22);color:#ffb3b3}.shl-badge.lock{background:rgba(120,160,255,.22);color:#cfdcff}',
            '.shl-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483600;background:rgba(20,20,20,.95);color:#fff;border:1px solid rgba(255,255,255,.22);border-radius:10px;padding:10px 16px;font:13.5px "Segoe UI",Arial,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.6);max-width:92vw}',
            /* Seitenleiste */
            '.shl-side{padding:6px 10px 10px;color:#f3e9e9;font-size:13px}',
            '.shl-big{font-size:24px;font-weight:700;line-height:1.1}.shl-sub{opacity:.75;font-size:12px;margin-top:2px}',
            '.shl-side .shl-btn{width:100%;margin-top:8px;text-align:center}',
            '.shl-kinds{margin-top:10px;border-top:1px solid rgba(255,255,255,.08)}',
            '.shl-krow{display:flex;align-items:center;gap:8px;padding:7px 4px;border-bottom:1px solid rgba(255,255,255,.06);cursor:pointer;border-radius:6px}.shl-krow:hover{background:rgba(255,255,255,.08)}',
            '.shl-krow .n{margin-left:auto;font-weight:600}.shl-krow.hot{color:#ffd9a3}.shl-krow.bad{color:#ffb3b3}',
            /* Verwaltungsfenster */
            '.shl-admin{width:1120px;height:min(90vh,800px)}',
            '.shl-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 20px;border-bottom:1px solid rgba(255,255,255,.08)}',
            '.shl-top .grow{flex:1;min-width:140px}.shl-hstat{font-size:12.5px;opacity:.8}',
            '.shl-prog{padding:0 20px}',
            '.shl-body{flex:1;min-height:0;display:flex}',
            '.shl-filters{width:210px;flex:none;border-right:1px solid rgba(255,255,255,.08);padding:10px;overflow-y:auto}',
            '.shl-f{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:8px;cursor:pointer;border:1px solid transparent;margin-bottom:2px;font-size:13.5px}.shl-f:hover{background:rgba(255,255,255,.08)}.shl-f.on{background:rgba(255,70,70,.22);border-color:rgba(255,90,90,.5)}.shl-f .n{margin-left:auto;opacity:.8;font-size:12.5px}',
            '.shl-f.sep{margin-top:10px}',
            '.shl-mid{flex:1;min-width:0;display:flex;flex-direction:column}',
            '.shl-search{padding:10px 14px 6px}',
            '.shl-list{flex:1;min-height:0;overflow-y:auto;padding:0 10px 10px}',
            '.shl-dev{display:flex;gap:10px;align-items:flex-start;padding:9px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.04);margin:6px 4px;cursor:pointer}.shl-dev:hover{background:rgba(255,255,255,.1)}.shl-dev.sel{background:rgba(255,70,70,.2);border-color:rgba(255,90,90,.55)}',
            '.shl-dev .ic{font-size:22px;width:30px;text-align:center;flex:none;line-height:1.2}',
            '.shl-dev .tx{min-width:0;flex:1}.shl-dev .l1{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.shl-dev .l1 b{font-size:14px;overflow-wrap:anywhere}.shl-dev .l2{font-size:12px;opacity:.72;overflow-wrap:anywhere;margin-top:1px}',
            '.shl-dev.off{opacity:.62}',
            '.shl-detail{width:370px;flex:none;border-left:1px solid rgba(255,255,255,.08);overflow-y:auto;padding:14px 16px}',
            '.shl-detail h3{margin:0 0 2px;font-size:16px;color:#fff;overflow-wrap:anywhere}',
            '.shl-kv{display:grid;grid-template-columns:110px 1fr;gap:3px 10px;font-size:12.5px;margin:10px 0}.shl-kv dt{opacity:.6}.shl-kv dd{margin:0;overflow-wrap:anywhere}',
            '.shl-sec{font-size:11px;letter-spacing:.06em;text-transform:uppercase;opacity:.6;margin:14px 0 4px;font-weight:600}',
            '.shl-li{font-size:12.5px;padding:3px 0;border-bottom:1px solid rgba(255,255,255,.06);overflow-wrap:anywhere}',
            '.shl-act{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}',
            '.shl-hint{background:rgba(255,184,108,.12);border:1px solid rgba(255,184,108,.35);border-radius:10px;padding:8px 10px;font-size:12.5px;margin:10px 0}',
            '.shl-warn{background:rgba(255,184,108,.14);border:1px solid rgba(255,184,108,.45);border-radius:10px;padding:10px 12px;font-size:13px;margin:10px 20px}',
            '.shl-err{background:rgba(255,90,90,.14);border:1px solid rgba(255,90,90,.5);border-radius:10px;padding:10px 12px;font-size:13px;margin:10px 20px}',
            '.shl-ok{background:rgba(46,204,113,.14);border:1px solid rgba(46,204,113,.45);border-radius:10px;padding:10px 12px;font-size:13px;margin:10px 20px}',
            '.shl-empty{padding:34px 18px;text-align:center;opacity:.75;font-size:14px}',
            '.shl-opt{padding:10px 20px;border-bottom:1px solid rgba(255,255,255,.08);display:grid;grid-template-columns:1fr 1fr;gap:10px 16px}.shl-opt label{font-size:12px;opacity:.8;display:block;margin-bottom:3px}.shl-opt .full{grid-column:1/-1}',
            /* Anleitung */
            '.shl-setup{width:640px}.shl-steps{padding:6px 22px 16px}',
            '.shl-step{display:flex;gap:14px;padding:12px 0;border-bottom:1px solid rgba(255,255,255,.07)}.shl-step:last-child{border-bottom:0}',
            '.shl-step .no{flex:none;width:32px;height:32px;border-radius:50%;background:rgba(255,70,70,.3);border:1px solid rgba(255,90,90,.6);display:flex;align-items:center;justify-content:center;font-weight:700}',
            '.shl-step.done .no{background:rgba(46,204,113,.3);border-color:rgba(46,204,113,.7)}',
            '.shl-step b{display:block;margin-bottom:2px;font-size:14.5px}.shl-step p{margin:3px 0;font-size:13px;opacity:.85;line-height:1.5}',
            '.shl-wait{display:flex;align-items:center;gap:10px;padding:10px 22px;font-size:13.5px;border-top:1px solid rgba(255,255,255,.08)}',
            '.shl-spin{width:16px;height:16px;border-radius:50%;border:2px solid rgba(255,255,255,.25);border-top-color:#ff8a8a;animation:shlspin 0.9s linear infinite}@keyframes shlspin{to{transform:rotate(360deg)}}',
            '@media(max-width:1000px){.shl-detail{display:none}.shl-detail.show{display:block;position:absolute;inset:56px 0 0 0;width:auto;background:rgba(14,10,10,.98);border:0;z-index:5}.shl-filters{width:170px}}',
            '@media(max-width:720px){.shl-body{flex-direction:column}.shl-filters{width:auto;border-right:0;border-bottom:1px solid rgba(255,255,255,.08);display:flex;gap:4px;overflow-x:auto}.shl-f{flex:none;white-space:nowrap}.shl-opt{grid-template-columns:1fr}}'
        ].join('\n');
        doc.head.appendChild(st);
    }
    function overlay(cls, title) {
        injectStyles();
        const ov = h('div', { class: 'shl-ov' }), box = h('div', { class: 'shl-box ' + cls, role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
        const x = h('button', { class: 'shl-x', type: 'button', 'aria-label': 'Schließen', text: '×' });
        box.appendChild(h('div', { class: 'shl-head' }, h('h2', { text: title }), x));
        ov.appendChild(box); doc.body.appendChild(ov);
        const st = { onClose: null }, esc = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } };
        const close = () => { if (ov.parentNode) ov.remove(); doc.removeEventListener('keydown', esc, true); if (st.onClose) st.onClose(); };
        doc.addEventListener('keydown', esc, true);
        x.addEventListener('click', close);
        ov.addEventListener('pointerdown', ev => { if (ev.target === ov) close(); });
        return { ov: ov, box: box, close: close, st: st };
    }

    // ======================================================================
    // Anleitung: Helfer starten (erscheint nur, wenn er nicht gefunden wird)
    // ======================================================================
    let SETUP = null;
    function openSetup(opts) {
        opts = opts || {};
        if (SETUP) return;
        const d = overlay('shl-setup', 'Shelly-Helfer starten');
        SETUP = d; d.st.onClose = () => { SETUP = null; clearInterval(timer); };
        const intro = h('p', { class: 'shl-note', style: 'padding:10px 22px 0;margin:0', text: 'Zum Suchen im Heimnetz braucht der Editor ein kleines Hilfsprogramm auf diesem PC. Das ist nötig, weil ein Browser aus Sicherheitsgründen nicht selbst im Heimnetz suchen darf. Das Programm liest nur – es schaltet und ändert nichts.' });
        const link = h('a', { class: 'shl-btn pri', href: HELPER_ZIP, download: HELPER_ZIP, style: 'display:inline-block;text-decoration:none;margin-top:6px', text: '⬇ Helfer-Paket herunterladen' });
        const steps = h('div', { class: 'shl-steps' },
            h('div', { class: 'shl-step' }, h('div', { class: 'no', text: '1' }), h('div', null, h('b', { text: 'Paket herunterladen und entpacken' }), h('p', { text: 'Die Datei „' + HELPER_ZIP + '“ speichern, dann mit der rechten Maustaste „Alle extrahieren …“ wählen.' }), link)),
            h('div', { class: 'shl-step' }, h('div', { class: 'no', text: '2' }), h('div', null, h('b', { text: '„Shelly-Helfer starten“ doppelklicken' }), h('p', { text: 'Windows zeigt eventuell „Der Computer wurde durch Windows geschützt“: auf „Weitere Informationen“ und dann „Trotzdem ausführen“ klicken. Beim allerersten Start lädt der Helfer einmalig ein kleines Hilfsprogramm (Node.js, ca. 30 MB) nach – das dauert etwa eine Minute.' }), h('p', { text: 'Es öffnet sich ein schwarzes Fenster mit „Shelly-Helfer läuft“. Dieses Fenster bitte offen lassen.' }))),
            h('div', { class: 'shl-step', id: 'shl-step3' }, h('div', { class: 'no', text: '3' }), h('div', null, h('b', { text: 'Hierher zurückkommen' }), h('p', { text: 'Sobald der Helfer läuft, erkennt der Editor ihn von selbst und startet die Suche. Falls Ihr Browser fragt, ob diese Seite auf Geräte im lokalen Netzwerk zugreifen darf, bitte „Zulassen“ wählen.' }), h('p', { text: 'Tipp: Am besten Microsoft Edge oder Google Chrome verwenden.' }))));
        const spin = h('i', { class: 'shl-spin' }), msg = h('span', { text: 'Suche nach dem Helfer …' });
        const again = h('button', { class: 'shl-btn', type: 'button', text: 'Jetzt prüfen' });
        const manual = h('details', { style: 'padding:6px 22px 14px;font-size:12.5px' }, h('summary', { style: 'cursor:pointer;opacity:.8', text: 'Hilft das nicht?' }),
            h('p', { class: 'shl-note', text: '• Läuft das schwarze Fenster? Dann im Browser http://127.0.0.1:48620 öffnen. Steht dort „Eine Seite wurde abgelehnt“, auf „Diese Seite erlauben“ klicken.' }),
            h('p', { class: 'shl-note', text: '• Haben Sie im Browser „Blockieren“ gewählt? Auf das Schloss-Symbol in der Adresszeile klicken → Website-Einstellungen → „Zugriff auf lokales Netzwerk“ → Zulassen.' }),
            h('p', { class: 'shl-note', text: '• Kein Windows-PC? Im Paket liegt eine Anleitung (LIES-MICH.txt) für Mac und Linux. Als Notlösung erzeugt „node shelly-engine.js“ eine Datei, die sich im Verwaltungsfenster unter „Optionen → Inventar-Datei importieren“ einlesen lässt.' }));
        d.box.append(intro, steps, h('div', { class: 'shl-wait' }, spin, msg, h('span', { style: 'flex:1' }), again), manual);
        let busy = false;
        const check = async () => {
            if (busy) return; busy = true; spin.style.display = ''; msg.textContent = 'Suche nach dem Helfer …';
            const f = await findHelper(() => { msg.textContent = 'Falls Ihr Browser jetzt fragt: bitte „Zulassen“ wählen …'; });
            busy = false;
            if (!SETUP) return;
            if (f.ok) { spin.style.display = 'none'; msg.textContent = '✓ Helfer gefunden.'; const s3 = d.box.querySelector('#shl-step3'); if (s3) s3.classList.add('done'); await sleep(500); d.close(); if (opts.afterConnect) runScan(); emit(); }
            else msg.textContent = 'Der Helfer wurde noch nicht gefunden. Es wird weiter gesucht …';
        };
        again.addEventListener('click', check);
        const timer = setInterval(check, 3500);
        check();
    }

    // ======================================================================
    // Verwaltungsfenster
    // ======================================================================
    const UI = { filter: 'alle', q: '', sel: null, showOpt: false, win: null };
    function devicesList(inv) { return Object.keys(inv.devices).map(k => inv.devices[k]); }
    function counts(inv) {
        const all = devicesList(inv).filter(d => !d.hidden), c = { alle: all.length, neu: 0, offline: 0, passwort: 0, ausgeblendet: devicesList(inv).filter(d => d.hidden).length };
        KINDS.forEach(k => { c[k[0]] = 0; });
        all.forEach(d => { c[KIND[d.kind] ? d.kind : 'sonstiges']++; if (d.isNew) c.neu++; if (d.reachable === false) c.offline++; if (d.auth && d.auth.enabled && d.auth.ok === false) c.passwort++; });
        return c;
    }
    function applyFilter(inv) {
        const q = UI.q.trim().toLowerCase(), f = UI.filter;
        return devicesList(inv).filter(d => {
            if (f === 'ausgeblendet') { if (!d.hidden) return false; } else if (d.hidden) return false;
            if (f === 'neu' && !d.isNew) return false;
            if (f === 'offline' && d.reachable !== false) return false;
            if (f === 'passwort' && !(d.auth && d.auth.enabled && d.auth.ok === false)) return false;
            if (KIND[f] && (KIND[d.kind] ? d.kind : 'sonstiges') !== f) return false;
            if (q) { const hay = [displayName(d), d.name, d.custom, d.note, d.ip, d.mac, d.hostname, d.modelName, d.model, d.summary, kindOf(d).label].concat((d.channels || []).map(c => c.name || '')).join(' ').toLowerCase(); if (hay.indexOf(q) < 0) return false; }
            return true;
        }).sort((a, b) => (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0) || (a.reachable === false ? 1 : 0) - (b.reachable === false ? 1 : 0) || displayName(a).localeCompare(displayName(b), 'de'));
    }
    function openWindow(filter) {
        if (filter) { UI.filter = filter; UI.q = ''; }
        if (UI.win && UI.win.ov.isConnected) { renderWindow(); return; }
        const d = overlay('shl-admin', 'Shelly-Geräte'); UI.win = d; d.st.onClose = () => { UI.win = null; };
        const top = h('div', { class: 'shl-top' }), prog = h('div', { class: 'shl-prog' }), note = h('div', { id: 'shl-note' }), opt = h('div', { id: 'shl-opt' });
        const body = h('div', { class: 'shl-body' }), filt = h('div', { class: 'shl-filters', id: 'shl-filters' }), mid = h('div', { class: 'shl-mid' }), det = h('div', { class: 'shl-detail', id: 'shl-detail' });
        const search = h('input', { class: 'shl-in', type: 'search', id: 'shl-q', placeholder: 'Suchen: Name, Raum-Notiz, IP, Modell …', 'aria-label': 'Geräte suchen', value: UI.q });
        let tm = null; search.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { UI.q = search.value; renderList(); }, 120); });
        mid.append(h('div', { class: 'shl-search' }, search), h('div', { class: 'shl-list', id: 'shl-list' }));
        body.append(filt, mid, det);
        d.box.append(top, prog, note, opt, body);
        LISTEN.push(renderWindow); d.st.onClose = () => { UI.win = null; const i = LISTEN.indexOf(renderWindow); if (i >= 0) LISTEN.splice(i, 1); };
        renderWindow();
        setTimeout(() => { try { search.focus(); } catch (e) { /* ignore */ } }, 50);
    }
    function renderWindow() {
        const win = UI.win; if (!win || !win.ov.isConnected) return;
        const inv = loadInv(), box = win.box, c = counts(inv), manage = canManage();
        // obere Leiste
        const top = box.querySelector('.shl-top'); top.replaceChildren();
        const hs = RUN.helper || H.info;
        const scanBtn = h('button', { class: 'shl-btn pri', type: 'button', id: 'shl-scan', text: RUN.state === 'running' || RUN.state === 'connecting' ? '⏳ Suche läuft …' : '🔍 Geräte suchen', disabled: RUN.state === 'running' || RUN.state === 'connecting' || !manage, onclick: () => runScan() });
        top.append(scanBtn);
        if (RUN.state === 'running' || RUN.state === 'connecting') top.append(h('button', { class: 'shl-btn', type: 'button', text: 'Abbrechen', onclick: cancelScan }));
        top.append(h('span', { class: 'shl-hstat grow', text: 'Letzte Suche: ' + ago(inv.lastScanAt) + (hs ? ' · Helfer ' + hs.version + ' verbunden' : (safe(() => global.localStorage.getItem(LS_SEEN), '') ? ' · Helfer nicht verbunden' : '')) }));
        top.append(h('button', { class: 'shl-btn sm', type: 'button', text: (UI.showOpt ? '▾' : '▸') + ' Optionen', onclick: () => { UI.showOpt = !UI.showOpt; renderWindow(); } }));
        // Fortschritt
        const prog = box.querySelector('.shl-prog'); prog.replaceChildren();
        if (RUN.state === 'running' || RUN.state === 'connecting') {
            prog.append(h('div', { class: 'shl-bar' }, h('i', { style: 'width:' + Math.max(RUN.state === 'connecting' ? 3 : 2, RUN.percent) + '%' })), h('div', { class: 'shl-note', text: (RUN.state === 'connecting' ? (RUN.slow ? 'Falls Ihr Browser jetzt fragt, ob diese Seite auf Geräte im lokalen Netzwerk zugreifen darf: bitte „Zulassen“ wählen …' : RUN.text) : RUN.text + (RUN.found ? ' – bisher ' + RUN.found + ' Shelly' : '')) }));
        }
        // Meldung
        const note = box.querySelector('#shl-note'); note.replaceChildren();
        if (RUN.state === 'error') note.append(h('div', { class: 'shl-err', text: RUN.error, role: 'alert' }));
        else if (RUN.state === 'done' && RUN.report) {
            const r = RUN.report;
            note.append(h('div', { class: r.warning ? 'shl-warn' : 'shl-ok', role: 'status' },
                h('b', { text: r.warning ? 'Bitte prüfen: ' : 'Suche abgeschlossen: ' }), doc.createTextNode(r.warning || (r.found + ' Shelly gefunden – ' + r.text + '.')),
                r.changed.length ? h('div', { class: 'shl-note', text: 'Geändert: ' + r.changed.slice(0, 4).map(x => displayName(inv.devices[x.id] || {}) + ' (' + x.what + ')').join('; ') + (r.changed.length > 4 ? ' … und ' + (r.changed.length - 4) + ' weitere' : '') }) : null,
                h('div', { class: 'shl-act', style: 'margin-top:6px' }, r.news.length ? h('button', { class: 'shl-btn sm', type: 'button', text: '🆕 Neue anzeigen (' + r.news.length + ')', onclick: () => { UI.filter = 'neu'; renderWindow(); } }) : null, r.missing.length ? h('button', { class: 'shl-btn sm', type: 'button', text: '⚠ Nicht erreichbare anzeigen (' + r.missing.length + ')', onclick: () => { UI.filter = 'offline'; renderWindow(); } }) : null, h('button', { class: 'shl-btn sm', type: 'button', text: 'OK', onclick: () => { RUN.state = 'idle'; RUN.report = null; emit(); } }))));
        }
        // Optionen
        const opt = box.querySelector('#shl-opt'); opt.replaceChildren(); opt.className = UI.showOpt ? 'shl-opt' : '';
        if (UI.showOpt) {
            const pw = h('input', { class: 'shl-in', type: 'password', autocomplete: 'off', placeholder: 'nur nötig bei geschützten Geräten', value: OPTS.password }); pw.addEventListener('input', () => { OPTS.password = pw.value; });
            const sn = h('input', { class: 'shl-in', type: 'text', placeholder: 'leer lassen = automatisch (z. B. 192.168.1.0/24, 192.168.20.0/24)', value: OPTS.subnets }); sn.addEventListener('input', () => { OPTS.subnets = sn.value; });
            const file = h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none' }); file.addEventListener('change', () => { if (file.files[0]) importFile(file.files[0]); file.value = ''; });
            opt.append(h('div', null, h('label', { text: 'Passwort der Geräte (wird nicht gespeichert)' }), pw), h('div', null, h('label', { text: 'Weitere Suchbereiche (z. B. anderes Netz / VLAN)' }), sn),
                h('div', { class: 'full shl-act' }, h('button', { class: 'shl-btn sm', type: 'button', text: '📥 Inventar-Datei importieren', disabled: !manage, onclick: () => file.click() }), file,
                    h('button', { class: 'shl-btn sm', type: 'button', text: '📤 Inventar exportieren', onclick: exportInv }),
                    h('button', { class: 'shl-btn sm dan', type: 'button', text: '🗑 Inventar leeren', disabled: !manage, onclick: clearInv }),
                    h('span', { class: 'shl-note', style: 'margin:0', text: 'Das Inventar ist Teil von „JSON exportieren“ und wird mit gesichert.' })));
        }
        // Filter
        const filt = box.querySelector('#shl-filters'); filt.replaceChildren();
        const frow = (key, icon, label, cls) => h('div', { class: 'shl-f' + (UI.filter === key ? ' on' : '') + (cls ? ' ' + cls : ''), role: 'button', tabindex: '0', onclick: () => { UI.filter = key; UI.sel = null; renderWindow(); } }, h('span', { text: icon }), h('span', { text: label }), h('span', { class: 'n', text: String(c[key] || 0) }));
        filt.append(frow('alle', '📋', 'Alle Geräte'));
        KINDS.forEach(k => { if (c[k[0]]) filt.append(frow(k[0], k[1], k[2])); });
        filt.append(frow('neu', '🆕', 'Neu gefunden', 'sep'), frow('offline', '⚠', 'Nicht erreichbar'), frow('passwort', '🔒', 'Passwort nötig'), frow('ausgeblendet', '👁', 'Ausgeblendet'));
        renderList(); renderDetail();
    }
    function renderList() {
        const win = UI.win; if (!win) return;
        const inv = loadInv(), list = win.box.querySelector('#shl-list'); if (!list) return; list.replaceChildren();
        const items = applyFilter(inv);
        if (!items.length) {
            const total = devicesList(inv).length;
            list.append(h('div', { class: 'shl-empty' }, total ? 'Keine Geräte für diesen Filter.' : h('div', null, h('div', { style: 'font-size:34px', text: '📡' }), h('p', { text: 'Noch keine Shelly-Geräte im Inventar.' }), h('p', { class: 'shl-note', text: 'Auf „Geräte suchen“ klicken. Der Helfer durchsucht dann Ihr Heimnetz.' }))));
            return;
        }
        items.forEach(d => {
            const k = kindOf(d);
            list.append(h('div', { class: 'shl-dev' + (UI.sel === d.id ? ' sel' : '') + (d.reachable === false ? ' off' : ''), role: 'button', tabindex: '0', 'data-id': d.id, onclick: () => { UI.sel = d.id; renderList(); renderDetail(); const dt = win.box.querySelector('#shl-detail'); if (dt) dt.classList.add('show'); } },
                h('div', { class: 'ic', text: k.icon }),
                h('div', { class: 'tx' }, h('div', { class: 'l1' }, h('b', { text: displayName(d) }), d.isNew ? h('span', { class: 'shl-badge new', text: 'NEU' }) : null, d.reachable === false ? h('span', { class: 'shl-badge off', text: 'nicht erreichbar' }) : null, d.auth && d.auth.enabled && d.auth.ok === false ? h('span', { class: 'shl-badge lock', text: '🔒 Passwort' }) : null),
                    h('div', { class: 'l2', text: oneLine(d) }), h('div', { class: 'l2', text: (d.ip || '–') + (d.note ? ' · ' + d.note : '') }))));
        });
    }
    function renderDetail() {
        const win = UI.win; if (!win) return;
        const dt = win.box.querySelector('#shl-detail'); if (!dt) return; dt.replaceChildren();
        const inv = loadInv(), d = UI.sel ? inv.devices[UI.sel] : null, manage = canManage();
        if (!d) { dt.classList.remove('show'); dt.append(h('div', { class: 'shl-empty', text: 'Ein Gerät in der Liste anklicken, um alle Angaben zu sehen.' })); return; }
        const k = kindOf(d), hints = replacementHints(inv, d);
        const nameIn = h('input', { class: 'shl-in', type: 'text', maxlength: '60', value: d.custom || '', placeholder: d.name || d.modelName || 'Eigener Name', 'aria-label': 'Eigener Name', disabled: !manage });
        const saveName = () => { const v = nameIn.value.trim(); if (v === (d.custom || '')) return; mutate(inv2 => { if (inv2.devices[d.id]) { inv2.devices[d.id].custom = v; pushChange(inv2.devices[d.id], new Date().toISOString(), v ? 'Eigener Name: ' + v : 'Eigener Name entfernt'); } }); };
        nameIn.addEventListener('change', saveName); nameIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); nameIn.blur(); } });
        const noteIn = h('textarea', { class: 'shl-in', rows: '2', maxlength: '300', placeholder: 'Notiz (z. B. Raum, Einbauort, Gerät dahinter)', 'aria-label': 'Notiz', disabled: !manage }); noteIn.value = d.note || '';
        noteIn.addEventListener('change', () => { mutate(inv2 => { if (inv2.devices[d.id]) inv2.devices[d.id].note = noteIn.value.trim(); }); });
        const kv = (a, b) => [h('dt', { text: a }), h('dd', { text: b })];
        const back = h('button', { class: 'shl-btn sm', type: 'button', text: '← Liste', style: 'margin-bottom:8px', onclick: () => dt.classList.remove('show') });
        dt.append(back, h('div', { style: 'display:flex;gap:10px;align-items:center' }, h('div', { style: 'font-size:30px', text: k.icon }), h('div', null, h('h3', { text: displayName(d) }), h('div', { class: 'shl-note', style: 'margin:0', text: k.label + (d.kindGuess ? ' (Vermutung nach Modellnummer)' : '') }))));
        if (d.isNew) dt.append(h('div', { class: 'shl-hint', text: 'Neu gefunden am ' + fmtDT(d.firstSeen) + '.' }));
        if (d.reachable === false) dt.append(h('div', { class: 'shl-hint', text: 'Nicht erreichbar – zuletzt gesehen ' + ago(d.lastSeen) + ' (' + fmtDT(d.lastSeen) + '). Alle Angaben bleiben erhalten. Ist das Gerät defekt, taucht ein Ersatzgerät nach der nächsten Suche als „Neu“ auf.' }));
        if (hints.length) dt.append(h('div', { class: 'shl-hint' }, h('b', { text: d.reachable === false ? 'Mögliche Ersatzgeräte (gleiche Art, neu): ' : 'Könnte ein Ersatz sein für: ' }), doc.createTextNode(hints.slice(0, 4).map(x => displayName(x) + ' (' + (x.ip || x.mac) + ')').join(', '))));
        if (d.auth && d.auth.enabled && d.auth.ok === false) dt.append(h('div', { class: 'shl-hint', text: 'Dieses Gerät ist durch ein Passwort geschützt. Unter „Optionen“ das Passwort eintragen und erneut suchen, damit Kanäle und Zustand gelesen werden.' }));
        dt.append(h('div', { class: 'shl-sec', text: 'Bezeichnung' }), h('label', { class: 'shl-note', text: 'Eigener Name' }), nameIn, h('label', { class: 'shl-note', text: 'Notiz' }), noteIn);
        dt.append(h('div', { class: 'shl-sec', text: 'Technik' }), h('dl', { class: 'shl-kv' }, ...kv('Name am Gerät', d.name || '–'), ...kv('Modell', (d.modelName ? d.modelName + ' (' + d.model + ')' : (d.model || '–')) + (d.gen ? ' · Gen' + d.gen : '')), ...kv('IP-Adresse', d.ip || '–'), ...kv('MAC-Adresse', d.mac || '–'), ...kv('Rechnername', d.hostname || '–'), ...kv('Firmware', d.ver || '–'), ...kv('Zuerst gesehen', fmtDT(d.firstSeen)), ...kv('Zuletzt gesehen', fmtDT(d.lastSeen)), ...kv('Gefunden über', d.via === 'mdns' ? 'Namensdienst (mDNS)' : (d.via === 'sweep' ? 'Adress-Suche' : (d.via || '–')))));
        dt.append(h('div', { class: 'shl-sec', text: 'Kanäle (' + (d.channels || []).length + ')' }));
        if (!(d.channels || []).length) dt.append(h('div', { class: 'shl-li', text: 'Keine Kanäle gelesen.' })); else (d.channels || []).forEach(c => dt.append(h('div', { class: 'shl-li', text: describeChannel(c) })));
        (d.notes || []).forEach(n => dt.append(h('div', { class: 'shl-hint', text: n })));
        dt.append(h('div', { class: 'shl-sec', text: 'Verlauf' }));
        (d.changes || []).slice(-8).reverse().forEach(ch => dt.append(h('div', { class: 'shl-li', text: fmtDT(ch.at) + ' – ' + ch.text })));
        dt.append(h('div', { class: 'shl-act' },
            d.ip ? h('a', { class: 'shl-btn sm', href: 'http://' + d.ip, target: '_blank', rel: 'noopener noreferrer', style: 'text-decoration:none', text: '🌐 Weboberfläche öffnen' }) : null,
            d.isNew ? h('button', { class: 'shl-btn sm', type: 'button', text: '✔ Als gesehen markieren', disabled: !manage, onclick: () => mutate(inv2 => { if (inv2.devices[d.id]) inv2.devices[d.id].isNew = false; }) }) : null,
            h('button', { class: 'shl-btn sm', type: 'button', text: d.hidden ? '👁 Wieder einblenden' : '🙈 Ausblenden', disabled: !manage, onclick: () => mutate(inv2 => { if (inv2.devices[d.id]) inv2.devices[d.id].hidden = !d.hidden; }) }),
            d.reachable === false ? h('button', { class: 'shl-btn sm dan', type: 'button', text: '🗑 Aus Inventar entfernen', disabled: !manage, onclick: () => { if (global.confirm('„' + displayName(d) + '“ aus dem Inventar entfernen? Wird das Gerät später wieder gefunden, erscheint es als neu.')) { UI.sel = null; mutate(inv2 => { delete inv2.devices[d.id]; }); } } }) : null));
    }
    function exportInv() {
        const blob = new Blob([JSON.stringify(Object.assign({ format: 'smarthome-shelly-inventar' }, loadInv()), null, 2)], { type: 'application/json' });
        const a = h('a', { href: URL.createObjectURL(blob), download: 'shelly-inventar-export.json' }); doc.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }
    function importFile(file) {
        const rd = new FileReader();
        rd.onload = () => {
            let j = null; try { j = JSON.parse(String(rd.result)); } catch (e) { toast('Die Datei ist keine gültige JSON-Datei.'); return; }
            let devs = null;
            if (j && j.format === 'shelly-inventar' && Array.isArray(j.devices)) devs = j.devices;                                      // Ausgabe von shelly-scan.js
            else if (j && j.format === 'smarthome-shelly-inventar' && isObj(j.devices)) devs = Object.keys(j.devices).map(k => j.devices[k]);   // Export dieses Fensters
            if (!devs) { toast('Das ist keine Shelly-Inventar-Datei.'); return; }
            let rep = null; mutate(inv => { rep = merge(inv, { devices: devs, fromFile: true }, new Date().toISOString()); });
            RUN.report = rep; RUN.state = 'done'; emit(); toast('Import: ' + rep.text + '.');
        };
        rd.readAsText(file);
    }
    function clearInv() {
        if (!global.confirm('Das gesamte Shelly-Inventar (' + Object.keys(loadInv().devices).length + ' Geräte inkl. eigener Namen und Notizen) wirklich löschen?')) return;
        mutate(inv => { inv.devices = {}; inv.scans = []; delete inv.lastScanAt; }); UI.sel = null; toast('Das Inventar wurde geleert.');
    }

    // ======================================================================
    // Seitenleiste: Editor → Smart Devices & Szenen → "📡 Shelly-Geräte"
    // ======================================================================
    let SIDE = null;
    function installSidebar() {
        const panel = doc.querySelector('#editor-sidebar-content .sidebar-panel[data-panel="tab2"]');
        if (!panel) return false;
        if (panel.querySelector('.category[data-cat="shelly"]')) return true;
        injectStyles();
        const cat = h('div', { class: 'category', 'data-cat': 'shelly', 'data-prepared': '1' });
        const content = h('div', { class: 'category-content' }), body = h('div', { class: 'shl-side' });
        content.appendChild(body);
        cat.append(h('div', { class: 'cat-anchor' }), h('div', { class: 'category-header', text: '📡 Shelly-Geräte' }), content, h('div', { class: 'cat-gap' }));
        panel.insertBefore(cat, panel.firstChild);
        SIDE = body; LISTEN.push(renderSidebar);
        try { global.dispatchEvent(new Event('resize')); } catch (e) { /* ignore */ }
        renderSidebar();
        return true;
    }
    function renderSidebar() {
        if (!SIDE || !SIDE.isConnected) return;
        const inv = loadInv(), c = counts(inv), manage = canManage(), running = RUN.state === 'running' || RUN.state === 'connecting';
        SIDE.replaceChildren();
        SIDE.append(h('div', { class: 'shl-big', text: c.alle ? c.alle + (c.alle === 1 ? ' Gerät' : ' Geräte') : 'Noch keine Geräte' }),
            h('div', { class: 'shl-sub', text: (c.alle ? 'Letzte Suche: ' + ago(inv.lastScanAt) : 'Der Helfer durchsucht Ihr Heimnetz nach Shelly-Geräten.') }));
        if (running) {
            SIDE.append(h('div', { class: 'shl-bar' }, h('i', { style: 'width:' + Math.max(3, RUN.percent) + '%' })), h('div', { class: 'shl-sub', text: RUN.state === 'connecting' && RUN.slow ? 'Browser fragt nach der Erlaubnis – bitte „Zulassen“ wählen …' : RUN.text }), h('button', { class: 'shl-btn', type: 'button', text: 'Abbrechen', onclick: cancelScan }));
        } else {
            SIDE.append(h('button', { class: 'shl-btn pri', type: 'button', text: '🔍 Geräte suchen', disabled: !manage, title: manage ? 'Heimnetz nach Shelly-Geräten durchsuchen und mit dem Inventar abgleichen' : 'Für diesen Benutzer nicht freigegeben', onclick: () => { runScan(); } }));
        }
        if (RUN.state === 'error') SIDE.append(h('div', { class: 'shl-hint', style: 'margin:8px 0 0', role: 'alert', text: RUN.error }));
        if (RUN.state === 'done' && RUN.report) SIDE.append(h('div', { class: RUN.report.warning ? 'shl-hint' : 'shl-hint', style: 'margin:8px 0 0', role: 'status', text: RUN.report.warning || ('Fertig: ' + RUN.report.text + '.') }));
        SIDE.append(h('button', { class: 'shl-btn', type: 'button', text: '📋 Alle Geräte verwalten …', onclick: () => openWindow('alle') }));
        const kinds = h('div', { class: 'shl-kinds' });
        const row = (key, icon, label, n, cls) => h('div', { class: 'shl-krow' + (cls ? ' ' + cls : ''), role: 'button', tabindex: '0', onclick: () => openWindow(key), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openWindow(key); } } }, h('span', { text: icon }), h('span', { text: label }), h('span', { class: 'n', text: String(n) }));
        if (c.neu) kinds.append(row('neu', '🆕', 'Neu gefunden', c.neu, 'hot'));
        if (c.offline) kinds.append(row('offline', '⚠', 'Nicht erreichbar', c.offline, 'bad'));
        KINDS.forEach(k => { if (c[k[0]]) kinds.append(row(k[0], k[1], k[2], c[k[0]])); });
        if (kinds.childNodes.length) SIDE.append(kinds);
    }

    // ======================================================================
    // Hilfe-Fenster (Hilfe & Version): Datei, Kapitel, Eintrag im Versionsverlauf
    // ======================================================================
    const HELP_CH = { id: 'e-shelly', app: 'editor', icon: '📡', title: 'Shelly-Geräte suchen und verwalten', kw: 'shelly geraete suchen scan netzwerk helfer inventar neu nicht erreichbar ersatz tauschen container',
        blocks: [
            { p: 'Unter **Smart Devices & Szenen → 📡 Shelly-Geräte** sammelst du alle Shelly-Geräte deines Heimnetzes ein. Jede Suche wird mit dem **Inventar abgeglichen**: Neue Geräte kommen dazu, bekannte werden aktualisiert, fehlende bleiben als „nicht erreichbar“ stehen.' },
            { h: 'So geht es' },
            { ol: ['**Shelly-Helfer starten** (einmal pro Sitzung): Doppelklick auf „Shelly-Helfer starten“ und das schwarze Fenster offen lassen. Beim ersten Mal führt der Editor dich durch die Schritte.', 'Auf **Geräte suchen** klicken. Je nach Netz dauert das 10 bis 40 Sekunden.', 'Im Fenster **Alle Geräte verwalten** nach Art filtern, suchen, eigene Namen und Notizen vergeben.'] },
            { ul: ['Ein Gerät wird über seine **MAC-Adresse** erkannt, nicht über die IP. Wechselt die IP, bleibt es dasselbe Gerät.', '**Eigene Namen und Notizen** bleiben bei jeder Suche erhalten.', 'Eine Suche, die **nichts findet**, ändert nichts und warnt – so geht bei einem falschen Netz kein Wissen verloren.', 'Ein **Ersatz-Shelly** erscheint als „Neu“; das Fenster nennt passende nicht erreichbare Geräte gleicher Art.'] },
            { warn: 'Geschützte Geräte (mit Passwort) lassen sich nur lesen, wenn du unter „Optionen“ das Passwort einträgst. Es wird nicht gespeichert.' },
            { tip: 'Das Inventar steht im Projekt-JSON („JSON exportieren“) und wandert mit auf andere Geräte.' }] };
    const HELP = { comp: false, chap: false, rel: false };
    function integrateHelp() {
        const Hh = global.SmartHomeHelp; if (!Hh) return false;
        try {
            if (!HELP.comp && typeof Hh.registerComponent === 'function') { HELP.comp = true; Hh.registerComponent({ id: 'shelly', file: 'smarthome.shelly.js', label: 'Shelly-Geräte', role: 'Suche, Inventar, Abgleich', expected: VERSION, applies: () => !!doc.getElementById('editor-sidebar'), detect: () => VERSION, serverEval: t => { const m = /const VERSION = '([^']+)'/.exec(t); return m ? m[1] : null; } }); }
            if (!HELP.chap && Array.isArray(Hh.chapters)) { HELP.chap = true; if (!Hh.chapters.some(c => c.id === HELP_CH.id)) { const i = Hh.chapters.findIndex(c => c.id === 'e-right'); Hh.chapters.splice(i >= 0 ? i + 1 : Hh.chapters.length, 0, HELP_CH); } }
            if (!HELP.rel && Array.isArray(Hh.releases)) { HELP.rel = true; if (!Hh.releases.some(r => r.id === '2026.12.27.4')) Hh.releases.unshift({ id: '2026.12.27.4', title: 'Shelly-Geräte einsammeln', date: '27.12.2026', items: [['new', 'Editor', '**Shelly-Geräte suchen**: Netzwerk-Suche über den Shelly-Helfer, Inventar mit Abgleich bei jeder Suche, Verwaltungsfenster mit Filter, Suche, Notizen und Ersatz-Hinweisen.']] }); }
        } catch (e) { /* ignore */ }
        return HELP.comp && HELP.chap && HELP.rel;
    }

    // ======================================================================
    // Start
    // ======================================================================
    function boot() {
        try { installSidebar(); } catch (e) { console.warn('[Shelly]', e); }
        try { integrateHelp(); } catch (e) { /* ignore */ }
    }
    global.addEventListener('storage', ev => { if (ev.key === LS_KEY || ev.key === null) emit(); });
    doc.addEventListener('kioskusers:change', () => emit());                             // An-/Abmeldung oder geänderte Rechte: Knöpfe sofort neu bewerten
    LISTEN.push(() => { if (UI.win) { /* Fenster ist selbst registriert */ } });
    global.SmartHomeShelly = { version: VERSION, config: config, inventory: loadInv, merge: merge, scan: runScan, cancel: cancelScan, open: openWindow, state: () => RUN, helper: H, replacementHints: replacementHints, displayName: displayName, counts: () => counts(loadInv()), openSetup: openSetup, _kinds: KINDS };
    boot();
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
    global.addEventListener('load', () => { boot(); setTimeout(boot, 800); setTimeout(boot, 2500); setTimeout(boot, 6000); });
})(window);
