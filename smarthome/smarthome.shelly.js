/* ============================================================================
 * smarthome.shelly.js  –  Smart-Geräte: suchen, abgleichen, verwalten und im Grundriss zuordnen (Zusatzmodul, Version 3.2)
 *
 * Einbindung: genau EINE Zeile in smarthome/index.html, NACH smarthome.startview.js,
 *             smarthome.commandpacks.js und smarthome.commands.js:
 *     <script src="smarthome.shelly.js"></script>
 *
 * Was es tut
 *   - Editor → rechte Seitenleiste → "Smart-Devices & Szenen" → "📡 Smart-Geräte": Übersicht (Anzahl, erreichbar, neu …),
 *     "Geräte suchen" (über den Shelly-Helfer), Schnellzugriff auf Verwaltung, Gerät anlegen und Befehlsbibliothek.
 *   - Verwaltungsfenster (Version 2.0 neu aufgebaut):
 *       Kopf mit Helfer-Status · Werkzeugleiste mit Suche · Kennzahl-Kacheln als Status-Filter (Erreichbar, Nicht erreichbar, Neu,
 *       Passwort nötig, Ohne Grundriss) · links Hersteller und Art · Mitte Geräteliste nach Art gruppiert · rechts Details mit
 *       den Reitern "Übersicht", "Befehle" und "Verlauf".
 *   - NEU: Zuordnung zum Grundriss. Ein Gerät wird einem Smart-Device-Container im Editor zugeordnet (optional mit Kanal).
 *     Gespeichert wird das im Projekt am Container (deviceBindings: [{ deviceId, channel }]) – das Datenmodell des Editors sieht
 *     dieses Feld bereits vor, die SmartHome-Ansicht zeigt es unter "Geräte" an.
 *   - NEU: Ersatzgerät übernehmen. Ist ein Gerät defekt und wurde ein gleichartiges neues gefunden, übernimmt das neue mit einem
 *     Klick eigenen Namen, Notiz, Befehls-Zuordnung, Variablen und alle Container-Zuordnungen. Der Container (und alles, was
 *     später an ihm hängt) bleibt also gleich, nur das physische Gerät wird getauscht.
 *   - Jede Suche wird mit dem Inventar ABGEGLICHEN: Erkennung über die MAC-Adresse (nicht über die IP). Neue Geräte werden ergänzt,
 *     bekannte aktualisiert (eigene Namen, Notizen, Befehls-Zuordnung bleiben), fehlende bleiben als "nicht erreichbar" stehen.
 *     Von Hand angelegte Geräte werden nie als "nicht erreichbar" gewertet. Eine Suche ohne Treffer ändert nichts und warnt.
 *   - Das Inventar steht im localStorage unter "smarthome.shelly" und ist damit Teil von "JSON exportieren".
 *
 * Der Browser darf das Heimnetz nicht selbst absuchen. Deshalb spricht dieses Modul mit dem Shelly-Helfer auf 127.0.0.1
 * (Anschlüsse 48620–48629). Fehlt er, führt eine Anleitung Schritt für Schritt zum Start; ein Import der Inventar-Datei bleibt als Ausweg.
 * Passwörter werden nur für die laufende Suche bzw. den einzelnen Befehl an den Helfer gegeben und nirgends gespeichert.
 * Alle Texte von Geräten (Namen, Kanäle …) werden ausschließlich als Text eingesetzt (kein HTML) – ein Gerätename kann nichts ausführen.
 *
 *   - 3.0: Fenster ohne Abdunkeln und am Kopf verschiebbar; Reiter Übersicht · Befehle · Verwendet in · Verlauf; Zustand jetzt (Live, smarthome.live.js);
 *     Aktor/Sensor-Filter; Zuordnung mit Wirkung "Gerät an/aus" oder "Verbraucher läuft (Leistung)"; Excel-Import (smarthome.import.js).
 *
 *   - 3.1: Im Fenster werden ALLE Geräte live abgefragt (Einstellung, Standard an) · Suche über alle Angaben (z. B. „Gen2“, MAC, Raum, „offen“) · neue Filter:
 *     Zustand (Eingeschaltet, Ausgeschaltet, Offen, Geschlossen, Teilweise offen, Fährt, Verbraucher läuft), Verbindung (live/nicht live/Update), Generation,
 *     Ort (Etage › Raum), Weitere (Immer live, Update verfügbar, Notiz, eigener Name) · Export als Excel: EINE Tabelle, eine Zeile je Gerät.
 *
 *   - 3.2: Feste IP / DHCP je Gerät (Technik, Filter „IP-Adresse“, Suche, Excel-Export) – live vom Gerät (Gen2+, smarthome.live.js ab 1.6) oder vom Suchlauf (Helfer ab 1.2) ·
 *     Firmware: Karte im Gerät (Nach Update suchen / Jetzt aktualisieren) und Fenster „Firmware-Updates“ für viele Geräte mit Sicherheitsstopp nach dem ersten Gerät ·
 *     Spalten „Update verfügbar“ und Netzwerkangaben im Excel-Export.
 *
 * API: SmartHomeShelly.version · inventory() · devices() · device(id) · displayNameById(id) · updateDevice(id, fn) · addManual(felder)
 *      merge(inv, scan, jetzt) · scan(opts) · cancel() · open(filter, opts) · state() · counts() · config
 *      bindings(deviceId) · bind(containerId, deviceId, kanal) · unbind(containerId, deviceId) · containers() · adoptReplacement(altId, neuId)
 * ========================================================================== */
/* ---- SmartHomeWin: gemeinsamer Fenster-Baustein (verschieben, nach vorn holen, Position merken) – in mehreren Modulen identisch eingebettet ---- */
(function (global) {
    'use strict';
    if (global.SmartHomeWin) return;
    const doc = global.document, KEY = 'smarthome.win.';
    let Z = 2147482000;
    const load = k => { try { return JSON.parse(global.localStorage.getItem(KEY + k) || 'null'); } catch (e) { return null; } };
    const save = (k, v) => { try { if (v) global.localStorage.setItem(KEY + k, JSON.stringify(v)); else global.localStorage.removeItem(KEY + k); } catch (e) { /* ignore */ } };
    const NODRAG = 'button,a,input,select,textarea,summary,[data-nodrag]';
    const small = () => global.innerWidth <= 600;                                          // auf Handys sind Fenster Vollbild: nicht verschiebbar
    function clamp(box) {
        const r = box.getBoundingClientRect(), W = global.innerWidth, H = global.innerHeight;
        box.style.left = Math.min(Math.max(r.left, 200 - r.width), W - 200) + 'px'; box.style.top = Math.min(Math.max(r.top, 0), H - 50) + 'px';
    }
    /** ov: Hülle (ohne Abdunkeln), box: das Fenster, handle: Griff (Kopfzeile), key: Name zum Merken der Position */
    function attach(ov, box, handle, key) {
        ov.style.zIndex = String(++Z);
        const front = () => { if (ov.style.zIndex !== String(Z)) ov.style.zIndex = String(++Z); };
        box.addEventListener('pointerdown', front, true);
        const pin = () => {
            if (box.style.position === 'fixed') return; const r = box.getBoundingClientRect();
            box.style.position = 'fixed'; box.style.left = r.left + 'px'; box.style.top = r.top + 'px'; box.style.width = r.width + 'px'; box.style.height = r.height + 'px'; box.style.margin = '0'; box.style.maxWidth = 'none'; box.style.maxHeight = 'none';
        };
        const persist = () => { if (key && box.style.position === 'fixed') { const r = box.getBoundingClientRect(); save(key, { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }); } };
        const reset = () => { ['position', 'left', 'top', 'width', 'height', 'margin', 'maxWidth', 'maxHeight'].forEach(p => { box.style[p] = ''; }); if (key) save(key, null); };
        // Startposition: gemerkt, sonst leicht versetzt zu schon offenen Fenstern (damit sie sich nicht exakt überdecken)
        global.requestAnimationFrame(() => {
            if (small()) return;
            const others = Array.from(doc.querySelectorAll('.shl-box,.smc-box,.shi-box')).filter(b => b !== box).length, s = key && load(key);
            if (s) { pin(); box.style.left = s.x + 'px'; box.style.top = s.y + 'px'; if (s.w > 300) box.style.width = Math.min(s.w, global.innerWidth - 10) + 'px'; if (s.h > 200) box.style.height = Math.min(s.h, global.innerHeight - 10) + 'px'; clamp(box); }
            else if (others) { pin(); box.style.left = (parseFloat(box.style.left) + others * 34) + 'px'; box.style.top = (parseFloat(box.style.top) + others * 30) + 'px'; clamp(box); }
        });
        handle.style.touchAction = 'none'; handle.style.cursor = 'grab'; handle.title = handle.title || 'Zum Verschieben ziehen · Doppelklick: Position zurücksetzen';
        handle.addEventListener('pointerdown', e => {
            if (e.button > 0 || small() || (e.target.closest && e.target.closest(NODRAG))) return;
            pin(); const sx = e.clientX, sy = e.clientY, r = box.getBoundingClientRect(), ox = r.left, oy = r.top;
            try { handle.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } handle.style.cursor = 'grabbing'; box.classList.add('shw-drag');
            const mv = ev => { box.style.left = (ox + ev.clientX - sx) + 'px'; box.style.top = (oy + ev.clientY - sy) + 'px'; };
            const up = () => { handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up); handle.style.cursor = 'grab'; box.classList.remove('shw-drag'); clamp(box); persist(); };
            handle.addEventListener('pointermove', mv); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
        });
        handle.addEventListener('dblclick', e => { if (e.target.closest && e.target.closest(NODRAG)) return; reset(); });
        let t = 0; const rs = () => { if (box.style.position === 'fixed') { clamp(box); clearTimeout(t); t = setTimeout(persist, 300); } };
        global.addEventListener('resize', rs);
        let ro = null; if (global.ResizeObserver) { ro = new global.ResizeObserver(() => { clearTimeout(t); t = setTimeout(persist, 400); }); ro.observe(box); }
        return { front: front, reset: reset, detach: () => { global.removeEventListener('resize', rs); if (ro) ro.disconnect(); } };
    }
    global.SmartHomeWin = { attach: attach, version: '1.0' };
})(window);

(function (global) {
    'use strict';
    if (global.SmartHomeShelly) return;

    const VERSION = '3.2';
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
    const FALLBACK_VENDORS = [{ id: 'shelly', name: 'Shelly', icon: '🟠' }, { id: 'tasmota', name: 'Tasmota', icon: '🟢' }, { id: 'wled', name: 'WLED', icon: '🌈' }, { id: 'hue', name: 'Philips Hue', icon: '💡' }, { id: 'generic', name: 'Allgemein / Sonstige', icon: '🧩' }];
    const CM = () => global.SmartHomeCommands || null;
    const vendorList = () => safe(() => CM() ? CM().vendors() : FALLBACK_VENDORS, FALLBACK_VENDORS);
    const vendorOf = d => (d && d.vendor) || 'shelly';
    const vendorInfo = id => safe(() => CM() ? CM().vendor(id) : null, null) || vendorList().find(v => v.id === id) || { id: id, name: id, icon: '❔' };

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
    function mutate(fn) { const inv = loadInv(); const r = fn(inv); if (r === false) return false; saveInv(inv); emit(true); return true; }       // immer frisch laden: kein Datenverlust durch alte Stände

    // ======================================================================
    // Inventar: Abgleich (rein, ohne Browser – wird getestet)
    // ======================================================================
    const TECH = ['ip', 'hostname', 'gen', 'model', 'app', 'modelName', 'ver', 'profile', 'kind', 'kindLabel', 'kindGuess', 'summary', 'channels', 'power', 'notes', 'via', 'net', 'fw'];
    const str = v => (v === null || v === undefined) ? '' : String(v);
    const chanSig = d => (d.channels || []).map(c => c.type).join(',');
    const isScanned = d => !d.manual && vendorOf(d) === 'shelly';                         // vom Abgleich verwaltet
    function newRecord(f, now) {
        const d = { id: f.id, mac: f.mac || f.id, vendor: 'shelly', firstSeen: now, lastSeen: now, reachable: true, missed: 0, isNew: true, hidden: false, custom: '', note: '', name: str(f.name), auth: f.auth || { enabled: false, ok: true }, changes: [{ at: now, text: 'Erstmals gefunden' }] };
        TECH.forEach(k => { if (f[k] !== undefined) d[k] = f[k]; });
        if (!d.channels) d.channels = [];
        return d;
    }
    function pushChange(d, now, text) { if (!Array.isArray(d.changes)) d.changes = []; d.changes.push({ at: now, text: text }); if (d.changes.length > 25) d.changes.splice(0, d.changes.length - 25); }
    /**
     * Gleicht ein Suchergebnis mit dem Inventar ab. scan = { devices:[…], cancelled?, fromFile?, subnets?, seconds? }.
     *  - neu: ergänzt (isNew) · bekannt: technische Daten aktualisiert, eigene Angaben bleiben · fehlend: reachable=false, Daten bleiben
     *  - Eine Suche ohne Treffer bei vorhandenem Inventar, ein abgebrochener Lauf und ein Datei-Import ändern die Erreichbarkeit NICHT.
     *  - Von Hand angelegte Geräte und Geräte anderer Hersteller werden nie als "nicht erreichbar" gewertet.
     */
    function merge(inv, scan, now) {
        const fresh = Array.isArray(scan && scan.devices) ? scan.devices.filter(d => isObj(d) && /^[0-9A-F]{12}$/i.test(str(d.id))) : [];
        fresh.forEach(d => { d.id = str(d.id).toUpperCase(); });
        const rep = { at: now, found: fresh.length, news: [], changed: [], missing: [], back: [], known: 0, warning: '', skippedMissing: false };
        const scanned = Object.keys(inv.devices).filter(k => isScanned(inv.devices[k]));
        const before = scanned.length, reachableBefore = scanned.filter(k => inv.devices[k].reachable).length;
        const seen = {};
        fresh.forEach(f => {
            seen[f.id] = true;
            const o = inv.devices[f.id];
            if (!o) { inv.devices[f.id] = newRecord(f, now); rep.news.push(f.id); return; }
            rep.known++;
            if (!o.vendor) o.vendor = 'shelly';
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
        const cancelled = !!(scan && scan.cancelled), fromFile = !!(scan && scan.fromFile);
        const skip = cancelled || fromFile || (fresh.length === 0 && before > 0);
        if (fresh.length === 0 && before > 0 && !cancelled && !fromFile) rep.warning = 'Es wurde kein einziges Gerät gefunden. Das Inventar bleibt unverändert. Ist der Rechner mit dem Heimnetz verbunden (und nicht mit einem anderen Netz oder VPN)?';
        if (cancelled) rep.warning = 'Die Suche wurde abgebrochen. Gefundene Geräte wurden übernommen, fehlende nicht als „nicht erreichbar“ gewertet.';
        if (skip) rep.skippedMissing = true;
        else scanned.forEach(id => {
            if (seen[id]) return;
            const o = inv.devices[id];
            o.missed = (o.missed || 0) + 1;
            if (o.reachable !== false) { o.reachable = false; pushChange(o, now, 'Nicht erreichbar'); rep.missing.push(id); }
        });
        if (!skip && reachableBefore >= 6 && fresh.length < reachableBefore * 0.5) rep.warning = 'Es wurden nur ' + fresh.length + ' von ' + reachableBefore + ' bisher erreichbaren Geräten gefunden. Falls das nicht stimmt: Suche wiederholen und prüfen, ob alle Netzbereiche abgesucht wurden.';
        inv.scans.push({ at: now, found: rep.found, news: rep.news.length, missing: rep.missing.length, changed: rep.changed.length, seconds: scan && scan.seconds || null, file: fromFile, cancelled: cancelled });
        if (inv.scans.length > 20) inv.scans.splice(0, inv.scans.length - 20);
        inv.lastScanAt = now;
        rep.text = rep.news.length + ' neu · ' + rep.known + ' bekannt' + (rep.missing.length ? ' · ' + rep.missing.length + ' nicht mehr erreichbar' : '') + (rep.back.length ? ' · ' + rep.back.length + ' wieder da' : '');
        return rep;
    }
    const displayName = d => d.custom || d.name || d.modelName || d.model || ('Gerät ' + str(d.mac || d.id).slice(-6));
    // Mögliche Ersatz-Beziehungen: gleiche Art und gleiche Kanäle, eines nicht erreichbar, das andere neu
    function replacementHints(inv, d) {
        const all = Object.keys(inv.devices).map(k => inv.devices[k]).filter(isScanned);
        const sig = x => x.kind + '|' + chanSig(x);
        if (!isScanned(d)) return [];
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
            if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'value') e.value = v; else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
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
    // Berechtigung (Benutzerverwaltung kiosk.users.js): Recht "Smart-Geräte, Inventar und Befehle verwalten"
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
    const post = (p, body, timeout) => fetchJSON(H.base.url + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Shelly-Helper': '1' }, body: JSON.stringify(body || {}) }, timeout || 8000);
    const get = p => fetchJSON(H.base.url + p, null, 8000);

    // ======================================================================
    // Befehle senden (über den Helfer ab Version 1.1)
    // ======================================================================
    async function execRequest(req, quiet) {
        if (!H.base) {
            const f = await findHelper(() => { try { toast('Falls Ihr Browser jetzt fragt, ob diese Seite auf Geräte im lokalen Netzwerk zugreifen darf: bitte „Zulassen“ wählen.'); } catch (e) { /* ignore */ } });
            if (!f.ok) { if (!quiet) openSetup({}); return { ok: false, error: 'helper-missing', message: 'Der Shelly-Helfer läuft nicht. Die Anleitung zum Starten wurde geöffnet; danach den Befehl erneut senden.' }; }
        }
        const info = H.info || {};
        if ((info.features || []).indexOf('exec') < 0) return { ok: false, error: 'helper-old', message: 'Der laufende Shelly-Helfer (Version ' + (info.version || '?') + ') kann noch keine Befehle senden. Bitte das neue Helfer-Paket herunterladen, entpacken und den Helfer neu starten (das alte schwarze Fenster vorher schließen).' };
        let r;
        try { r = await post('/v1/exec', req, Math.max(10000, (Number(req.timeoutMs) || 8000) + (req.mqtt ? 8000 : 4000))); }
        catch (e) { H.base = null; H.info = null; return { ok: false, error: 'helper-lost', message: 'Die Verbindung zum Shelly-Helfer ist abgebrochen. Läuft das Helfer-Fenster noch?' }; }
        if (!r.json) return { ok: false, error: 'bad-response', message: 'Unerwartete Antwort des Helfers (Status ' + r.status + ').' };
        return r.json;
    }
    const helperInfo = () => H.info || null;

    // ======================================================================
    // Suchlauf (ein gemeinsamer Zustand für Seitenleiste und Fenster)
    // ======================================================================
    const RUN = { state: 'idle', percent: 0, text: '', found: 0, error: '', report: null, slow: false, helper: null, cancelRequested: false };
    const LISTEN = [];
    /** data=true: Inventar/Rechte geändert (Liste, Details und Befehlsblöcke neu) · data=false: nur Suchfortschritt (Kopf, Balken, Meldung).
     *  Früher wurde bei JEDEM Fortschritt alles neu gebaut – dabei gingen Eingaben in Name/Notiz/Befehls-Parametern verloren. */
    function emit(data) {
        const d = data !== false;
        LISTEN.slice().forEach(fn => { try { fn(d); } catch (e) { console.warn('[Shelly]', e); } });
        if (d) { try { if (CM() && CM()._notify) CM()._notify(); } catch (e) { /* ignore */ } }
    }
    const OPTS = { password: '', subnets: '' };                                          // Passwort nur im Arbeitsspeicher
    function parseSubnets(t) { return String(t || '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean); }

    async function runScan(opts) {
        opts = opts || {};
        if (RUN.state === 'connecting' || RUN.state === 'running') return;
        if (!canManage()) { toast('Für diesen Benutzer ist das Suchen nicht freigegeben.'); return; }
        RUN.state = 'connecting'; RUN.percent = 0; RUN.text = 'Verbindung zum Helfer …'; RUN.error = ''; RUN.report = null; RUN.slow = false; RUN.cancelRequested = false; emit(false);
        const f = await findHelper(() => { RUN.slow = true; emit(false); });
        if (!f.ok) { RUN.state = 'idle'; RUN.slow = false; emit(false); openSetup({ afterConnect: true }); return; }
        RUN.helper = f.info;
        if (f.info.api !== 1) { RUN.state = 'error'; RUN.error = 'Der Shelly-Helfer ist zu alt oder zu neu für diese Seite. Bitte das Helfer-Paket neu herunterladen.'; emit(false); return; }
        const subs = parseSubnets(opts.subnets !== undefined ? opts.subnets : (config.subnets ? config.subnets.join(',') : OPTS.subnets));
        const body = {}; if (subs.length) body.subnets = subs; if (OPTS.password) body.password = OPTS.password; if (config.devicePort) body.devicePort = config.devicePort;
        let r; try { r = await post('/v1/scan', body); } catch (e) { r = { ok: false, json: { error: 'Keine Verbindung zum Helfer.' } }; }
        if (!r.ok) { RUN.state = 'error'; RUN.error = (r.json && r.json.error) || 'Die Suche konnte nicht gestartet werden.'; emit(false); return; }
        await pollScan(r.json && r.json.job && r.json.job.id);
    }
    async function pollScan(jobId) {
        RUN.state = 'running'; emit(false);
        let fails = 0;
        for (;;) {
            await sleep(600);
            let r = null; try { r = await get('/v1/scan'); } catch (e) { r = null; }
            if (!r || !r.ok || !r.json || !r.json.job) { if (++fails >= 6) { RUN.state = 'error'; RUN.error = 'Die Verbindung zum Shelly-Helfer ist abgebrochen. Läuft das Helfer-Fenster noch?'; emit(false); return; } continue; }
            fails = 0;
            const j = r.json.job;
            if (jobId && j.id !== jobId) { jobId = j.id; }
            RUN.percent = j.percent || 0; RUN.text = j.text || ''; RUN.found = j.found || 0;
            if (j.state === 'running') { emit(false); continue; }
            if (j.state === 'error') { RUN.state = 'error'; RUN.error = j.error || 'Die Suche ist fehlgeschlagen.'; emit(false); return; }
            // fertig oder abgebrochen: abgleichen
            const now = new Date().toISOString(); let rep = null;
            const res = j.result || { devices: [], cancelled: true };
            mutate(inv => { rep = merge(inv, res, now); });
            RUN.report = rep; RUN.state = 'done'; RUN.percent = 100; RUN.text = rep.text; emit(false);
            return;
        }
    }
    async function cancelScan() { RUN.cancelRequested = true; RUN.text = 'Wird abgebrochen …'; emit(false); try { if (H.base) await post('/v1/scan/cancel', {}); } catch (e) { /* ignore */ } }
    // ======================================================================
    // Grundriss: Geräte an Smart-Device-Container binden (Projekt-Daten des Editors)
    //   Container: project.rooms[raumId].smartContainers[] = { id, type, customName, deviceBindings: [{ deviceId, channel? }] }
    //   Im aktiven Raum arbeitet der Editor auf einer Arbeitskopie (RoomDesigner.smartContainers) – sie wird mitgepflegt.
    // ======================================================================
    const CONT_LABEL = { smartcontainer: 'Smart-Container', smartbox: 'Smart-Box' };
    function liveProject() { try { if (typeof project !== 'undefined' && isObj(project) && isObj(project.meta) && project.meta.id && isObj(project.rooms)) return project; } catch (e) { /* kein Editor */ } return null; }
    function storedProject() {
        try { const id = global.localStorage.getItem('last_project'); const p = id ? JSON.parse(global.localStorage.getItem('project_' + id) || 'null') : null; return isObj(p) && isObj(p.rooms) ? p : null; } catch (e) { return null; }
    }
    function rdActive() {
        try { if (typeof RoomDesigner !== 'undefined' && typeof activeRoomId !== 'undefined' && activeRoomId && Array.isArray(RoomDesigner.smartContainers)) return { roomId: activeRoomId, list: RoomDesigner.smartContainers }; } catch (e) { /* ignore */ }
        return null;
    }
    const contLabel = c => str(c.customName).trim() || CONT_LABEL[c.type] || 'Container';
    /** Alle Smart-Device-Container des aktuellen Projekts: [{ id, c, roomId, room, floor }] */
    function containers() {
        const live = liveProject(), p = live || storedProject(), out = [];
        if (!p) return out;
        const floors = isObj(p.floors) ? p.floors : {}, rd = live ? rdActive() : null;
        Object.keys(p.rooms).forEach(rid => {
            const r = p.rooms[rid]; if (!isObj(r)) return;
            const list = rd && rd.roomId === rid ? rd.list : (Array.isArray(r.smartContainers) ? r.smartContainers : []);
            const f = floors[r.floorId] || {};
            list.forEach(c => { if (isObj(c) && c.id) out.push({ id: c.id, c: c, roomId: rid, floorId: str(r.floorId), room: str(r.name) || 'Raum', floor: str(f.name) || 'Etage', label: contLabel(c) }); });
        });
        return out.sort((a, b) => a.floor.localeCompare(b.floor, 'de') || a.room.localeCompare(b.room, 'de') || a.label.localeCompare(b.label, 'de'));
    }
    const projectAvailable = () => !!(liveProject() || storedProject());
    /** Zuordnungen eines Geräts: [{ id, room, floor, label, channel }] */
    function bindings(devId) {
        const out = [];
        containers().forEach(x => (Array.isArray(x.c.deviceBindings) ? x.c.deviceBindings : []).forEach(b => { if (b && b.deviceId === devId) out.push({ id: x.id, room: x.room, floor: x.floor, roomId: x.roomId, floorId: x.floorId, label: x.label, channel: b.channel, mode: b.mode, thresholdW: b.thresholdW }); }));
        return out;
    }
    function boundIds() { const s = new Set(); containers().forEach(x => (x.c.deviceBindings || []).forEach(b => { if (b && b.deviceId) s.add(b.deviceId); })); return s; }
    function persistProject(p, isLive) {
        if (isLive) {
            try { if (typeof saveProject === 'function') saveProject(); else global.localStorage.setItem('project_' + p.meta.id, JSON.stringify(p)); }
            catch (e) { toast('Das Projekt konnte nicht gespeichert werden.'); return false; }
            try { if (typeof RoomDesigner !== 'undefined' && typeof RoomDesigner.render === 'function') RoomDesigner.render(); } catch (e) { /* ignore */ }
            return true;
        }
        try { global.localStorage.setItem('project_' + p.meta.id, JSON.stringify(p)); return true; } catch (e) { toast('Das Projekt konnte nicht gespeichert werden.'); return false; }
    }
    /** fn(container) wird auf JEDE Kopie des Containers angewandt (Projekt + Arbeitskopie) und muss daher wiederholbar sein. */
    function patchContainer(containerId, fn) {
        const live = liveProject(), p = live || storedProject(); if (!p || !p.meta || !p.meta.id) return false;
        let hit = false;
        Object.keys(p.rooms).forEach(rid => (Array.isArray(p.rooms[rid] && p.rooms[rid].smartContainers) ? p.rooms[rid].smartContainers : []).forEach(c => { if (c && c.id === containerId) { fn(c); hit = true; } }));
        const rd = live ? rdActive() : null; if (rd) rd.list.forEach(c => { if (c && c.id === containerId) { fn(c); hit = true; } });
        if (!hit) return false;
        const ok = persistProject(p, !!live); emit(true); return ok;
    }
    function bind(containerId, devId, channel, opts) {
        if (!canManage()) { toast('Für diesen Benutzer ist das nicht freigegeben.'); return false; }
        return patchContainer(containerId, c => {
            const arr = (Array.isArray(c.deviceBindings) ? c.deviceBindings : []).filter(b => !(b && b.deviceId === devId));
            const b = { deviceId: devId }; if (channel !== '' && channel !== null && channel !== undefined && Number.isFinite(Number(channel))) b.channel = Number(channel);
            if (opts && opts.mode === 'power') { b.mode = 'power'; if (Number.isFinite(Number(opts.thresholdW))) b.thresholdW = Number(opts.thresholdW); }
            arr.push(b); c.deviceBindings = arr;
        });
    }
    function unbind(containerId, devId) {
        if (!canManage()) { toast('Für diesen Benutzer ist das nicht freigegeben.'); return false; }
        return patchContainer(containerId, c => { c.deviceBindings = (Array.isArray(c.deviceBindings) ? c.deviceBindings : []).filter(b => !(b && b.deviceId === devId)); });
    }
    /** Wirkung einer Zuordnung ändern: mode 'output' (Gerät an/aus) oder 'power' (Verbraucher läuft ab thresholdW Watt) */
    function updateBinding(containerId, devId, p) {
        if (!canManage()) { toast('Für diesen Benutzer ist das nicht freigegeben.'); return false; }
        return patchContainer(containerId, c => { (Array.isArray(c.deviceBindings) ? c.deviceBindings : []).forEach(b => { if (b && b.deviceId === devId) { if (p.mode === 'power') { b.mode = 'power'; if (Number.isFinite(Number(p.thresholdW))) b.thresholdW = Number(p.thresholdW); } else { delete b.mode; delete b.thresholdW; } } }); });
    }
    /** Ersetzt in ALLEN gespeicherten Projekten die Geräte-ID in den Container-Zuordnungen. Liefert die Anzahl. */
    function rebindEverywhere(oldId, newId) {
        let n = 0; const live = liveProject();
        const fix = c => { if (!c || !Array.isArray(c.deviceBindings)) return false; let ch = false; c.deviceBindings.forEach(b => { if (b && b.deviceId === oldId) { b.deviceId = newId; ch = true; } }); return ch; };
        if (live) {
            let ch = false; Object.keys(live.rooms).forEach(rid => (live.rooms[rid].smartContainers || []).forEach(c => { if (fix(c)) { ch = true; n++; } }));
            const rd = rdActive(); if (rd) rd.list.forEach(c => { if (fix(c)) ch = true; });
            if (ch) persistProject(live, true);
        }
        try {
            Object.keys(global.localStorage).filter(k => k.indexOf('project_') === 0 && !(live && k === 'project_' + live.meta.id)).forEach(k => {
                let p = null; try { p = JSON.parse(global.localStorage.getItem(k)); } catch (e) { return; }
                if (!isObj(p) || !isObj(p.rooms)) return; let ch = false;
                Object.keys(p.rooms).forEach(rid => (isObj(p.rooms[rid]) && Array.isArray(p.rooms[rid].smartContainers) ? p.rooms[rid].smartContainers : []).forEach(c => { if (fix(c)) { ch = true; n++; } }));
                if (ch) global.localStorage.setItem(k, JSON.stringify(p));
            });
        } catch (e) { /* ignore */ }
        return n;
    }
    /** Das neue Gerät übernimmt Name, Notiz, Befehls-Zuordnung, Variablen und Container-Zuordnungen des alten (defekten) Geräts. */
    function adoptReplacement(oldId, newId) {
        if (!canManage()) { toast('Für diesen Benutzer ist das nicht freigegeben.'); return false; }
        const inv0 = loadInv(), o0 = inv0.devices[oldId], n0 = inv0.devices[newId]; if (!o0 || !n0 || oldId === newId) return false;
        const now = new Date().toISOString(), oldName = displayName(o0), newMac = n0.mac || n0.id;
        const ok = mutate(inv => {
            const o = inv.devices[oldId], n = inv.devices[newId]; if (!o || !n) return false;
            if (o.custom) n.custom = o.custom;
            if (o.note) n.note = n.note ? n.note + ' · ' + o.note : o.note;
            if (o.cmdSets) n.cmdSets = JSON.parse(JSON.stringify(o.cmdSets));
            if (o.cmdVars) n.cmdVars = Object.assign({}, JSON.parse(JSON.stringify(o.cmdVars)), n.cmdVars || {});
            n.isNew = false; n.hidden = false; n.replaces = oldId;
            pushChange(n, now, 'Ersetzt „' + oldName + '“ (' + (o.mac || o.id) + ') – Name, Notiz, Befehle und Zuordnungen übernommen');
            o.replacedBy = newId; o.hidden = true; o.isNew = false;
            pushChange(o, now, 'Ersetzt durch ' + newMac);
        });
        if (!ok) return false;
        const n = rebindEverywhere(oldId, newId); emit(true);
        return { containers: n };
    }

    // ======================================================================
    // Stile – an den Editor angelehnt: Schwarz, rote Kanten, Consolas für Bedienelemente, Blau für Auswahl
    // ======================================================================
    function injectStyles() {
        if (doc.getElementById('shl-style')) return;
        const st = h('style', { id: 'shl-style' });
        st.textContent = [
            '.shl-ov,.shl-ov *,.shl-side,.shl-side *{box-sizing:border-box}',
            '.shl-ov{--r:255,40,40;--acc:#4a90e2;--ok:#3ddc84;--warn:#ffb84d;--bad:#ff6b6b;--mono:Consolas,"Courier New",monospace;--sans:"Segoe UI",system-ui,Roboto,Arial,sans-serif;position:fixed;inset:0;z-index:2147482000;display:flex;align-items:center;justify-content:center;pointer-events:none;font-family:var(--sans);color:#eee;text-align:left;animation:shlin .16s ease-out}',
            '@keyframes shlin{from{opacity:0}to{opacity:1}}',
            '.shl-box{position:relative;display:flex;flex-direction:column;max-width:97vw;max-height:95vh;background:radial-gradient(1200px 400px at 0 0,rgba(120,0,0,.22),transparent 60%),linear-gradient(180deg,#0d0707,#060404);border:1px solid rgba(var(--r),.32);border-radius:14px;pointer-events:auto;outline:none;box-shadow:0 0 0 1px rgba(0,0,0,.75),0 32px 100px rgba(0,0,0,.92),0 0 60px rgba(var(--r),.2);overflow:hidden}.shl-box.shw-drag{box-shadow:0 0 0 1px rgba(255,90,90,.6),0 44px 130px rgba(0,0,0,.95),0 0 80px rgba(var(--r),.32);opacity:.97}',
            '.shl-head{display:flex;align-items:center;gap:14px;padding:14px 18px;border-bottom:1px solid rgba(var(--r),.18);background:linear-gradient(180deg,rgba(255,255,255,.03),transparent)}',
            '.shl-logo{width:38px;height:38px;flex:none;border-radius:10px;display:grid;place-items:center;font-size:20px;background:rgba(var(--r),.14);border:1px solid rgba(var(--r),.38);box-shadow:0 0 14px rgba(var(--r),.25)}',
            '.shl-ttl{min-width:0}.shl-head h2{margin:0;font:700 18px/1.2 var(--mono);color:#fff;letter-spacing:.3px;text-shadow:0 0 8px rgba(var(--r),.35)}.shl-head .sub{font-size:12px;opacity:.62;margin-top:2px}',
            '.shl-chips{display:flex;gap:8px;flex-wrap:wrap;margin-left:auto;align-items:center}',
            '.shl-chip{display:inline-flex;align-items:center;gap:7px;font:12px var(--mono);padding:5px 11px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#ddd;white-space:nowrap}',
            'button.shl-chip{cursor:pointer}button.shl-chip:hover{border-color:rgba(255,255,255,.32);color:#fff}',
            '.shl-dot{width:8px;height:8px;border-radius:50%;flex:none;background:#777}.shl-dot.ok{background:var(--ok);box-shadow:0 0 8px rgba(61,220,132,.7)}.shl-dot.bad{background:transparent;border:1.5px solid #8a8a8a}.shl-dot.warn{background:var(--warn);box-shadow:0 0 8px rgba(255,184,77,.6)}.shl-dot.idle{background:#666}',
            '.shl-x{border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#fff;width:36px;height:36px;border-radius:10px;font-size:20px;line-height:1;cursor:pointer;padding:0;flex:none}.shl-x:hover{background:rgba(var(--r),.25);border-color:rgba(var(--r),.5)}',
            /* Knöpfe und Felder */
            '.shl-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid rgba(var(--r),.3);background:rgba(40,0,0,.45);color:#e8e8e8;border-radius:8px;padding:8px 14px;cursor:pointer;font:13px/1.2 var(--mono);margin:0;text-decoration:none;white-space:nowrap;transition:background .15s,border-color .15s,color .15s}',
            '.shl-btn:hover{background:rgba(90,0,0,.6);border-color:rgba(var(--r),.55);color:#fff}.shl-btn:disabled{opacity:.4;cursor:not-allowed}',
            '.shl-btn.pri{background:linear-gradient(180deg,rgba(220,30,30,.55),rgba(150,10,10,.55));border-color:rgba(255,90,90,.75);color:#fff;font-weight:700;box-shadow:0 0 14px rgba(var(--r),.25)}.shl-btn.pri:hover{background:linear-gradient(180deg,rgba(240,50,50,.7),rgba(170,20,20,.7))}',
            '.shl-btn.ghost{background:transparent;border-color:rgba(255,255,255,.16)}.shl-btn.ghost:hover{background:rgba(255,255,255,.07)}',
            '.shl-btn.dan{border-color:rgba(255,107,107,.45);color:#ffb3b3;background:transparent}.shl-btn.dan:hover{background:rgba(255,60,60,.16)}',
            '.shl-btn.ok{border-color:rgba(61,220,132,.5);color:#b9f5d2;background:rgba(61,220,132,.1)}.shl-btn.ok:hover{background:rgba(61,220,132,.2)}',
            '.shl-btn.sm{padding:5px 10px;font-size:12px;border-radius:7px}',
            '.shl-ov :focus-visible,.shl-side :focus-visible{outline:2px solid var(--acc,#4a90e2);outline-offset:2px}',
            '.shl-in{background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.18);color:#fff;border-radius:8px;padding:8px 10px;font:14px var(--sans);margin:0;width:100%}.shl-in:focus{outline:none;border-color:var(--acc);box-shadow:0 0 0 3px rgba(74,144,226,.25)}.shl-in:disabled{opacity:.55}',
            'select.shl-in option,select.shl-in optgroup{background:#140d0d;color:#fff}',
            '.shl-lbl{display:block;font:11px var(--mono);letter-spacing:.06em;text-transform:uppercase;opacity:.6;margin:0 0 4px}',
            '.shl-note{font-size:12.5px;opacity:.7;line-height:1.45;margin:6px 0}',
            '.shl-bar{height:6px;border-radius:4px;background:rgba(255,255,255,.1);overflow:hidden;margin:8px 0 4px}.shl-bar>i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ff3b3b,#ffb84d);box-shadow:0 0 10px rgba(255,80,80,.6);transition:width .35s ease}',
            '.shl-badge{display:inline-flex;align-items:center;gap:4px;font:600 10.5px var(--mono);letter-spacing:.03em;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.09);color:#ccc;white-space:nowrap}',
            '.shl-badge.new{background:rgba(255,184,77,.18);color:#ffd59a}.shl-badge.off{background:rgba(255,107,107,.15);color:#ffb3b3}.shl-badge.lock{background:rgba(74,144,226,.18);color:#c9defa}.shl-badge.man{background:rgba(180,120,255,.18);color:#e2ccff}.shl-badge.place{background:rgba(61,220,132,.12);color:#b9f5d2}',
            '.shl-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483600;background:rgba(14,8,8,.96);color:#fff;border:1px solid rgba(255,60,60,.35);border-radius:10px;padding:10px 16px;font:13px Consolas,"Courier New",monospace;box-shadow:0 8px 30px rgba(0,0,0,.6),0 0 18px rgba(255,0,0,.15);max-width:92vw}',
            /* Meldungen */
            '.shl-msg{display:flex;gap:10px;align-items:flex-start;border-radius:10px;padding:10px 12px;font-size:13px;line-height:1.45;margin:10px 18px 0;border:1px solid}',
            '.shl-msg.ok{background:rgba(61,220,132,.08);border-color:rgba(61,220,132,.35)}.shl-msg.warn{background:rgba(255,184,77,.08);border-color:rgba(255,184,77,.4)}.shl-msg.err{background:rgba(255,60,60,.1);border-color:rgba(255,90,90,.5)}',
            '.shl-msg .grow{flex:1;min-width:0}.shl-msg .acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}',
            '.shl-callout{border-radius:10px;padding:10px 12px;font-size:13px;line-height:1.45;margin:0 0 10px;border:1px solid rgba(255,184,77,.35);background:rgba(255,184,77,.07)}.shl-callout.info{border-color:rgba(74,144,226,.4);background:rgba(74,144,226,.07)}.shl-callout.bad{border-color:rgba(255,107,107,.4);background:rgba(255,80,80,.07)}',
            '.shl-callout b{display:block;margin-bottom:2px;font:700 12.5px var(--mono)}.shl-callout .acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}',
            /* Verwaltungsfenster */
            '.shl-admin{width:min(1500px,97vw);height:min(92vh,920px);resize:both;min-width:720px;min-height:480px}',
            '.shl-ls{margin-left:auto;flex:none;font:700 12px var(--mono);padding:3px 10px;border-radius:999px;background:rgba(255,255,255,.08);white-space:nowrap;color:#ccc}.shl-ls[hidden]{display:none}.shl-ls.on{background:rgba(255,200,60,.18);color:#ffe08a;box-shadow:0 0 12px rgba(255,200,60,.18)}.shl-ls.off{color:#999}.shl-ls.info{color:#c9defa;background:rgba(74,144,226,.16)}.shl-dev .l2.fx{opacity:.85}',
            '.shl-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(172px,1fr));gap:10px}.shl-tile{border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:10px 12px;background:rgba(255,255,255,.03)}.shl-tile.on{border-color:rgba(255,200,60,.55);background:linear-gradient(180deg,rgba(255,200,60,.15),rgba(255,200,60,.04));box-shadow:0 0 18px rgba(255,200,60,.14)}',
            '.shl-tile .k{display:flex;gap:6px;align-items:center;font-size:11.5px}.shl-tile .k .n{opacity:.8;overflow-wrap:anywhere}.shl-tile .v{font:700 22px var(--mono);margin:6px 0 2px;color:#fff}.shl-tile .m{font-size:12px;opacity:.7}.shl-tile .a{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}',
            '.shl-bind2{border:1px solid rgba(61,220,132,.3);background:rgba(61,220,132,.05);border-radius:10px;padding:10px;margin-bottom:8px}.shl-bind2 .top{display:flex;gap:10px;align-items:center}.shl-bind2 .tx{flex:1;min-width:0}.shl-bind2 .tx small{display:block;opacity:.65;font-size:11.5px}.shl-bind2 .opt{display:grid;grid-template-columns:1fr auto;gap:10px;margin-top:8px;align-items:end}',
            '.shl-tool{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 18px;border-bottom:1px solid rgba(255,255,255,.06)}',
            '.shl-tool .q{flex:1;min-width:180px;position:relative}.shl-tool .q input{padding-left:32px}.shl-tool .q:before{content:"⌕";position:absolute;left:11px;top:50%;transform:translateY(-52%);opacity:.55;font-size:16px;pointer-events:none}',
            '.shl-prog{padding:0 18px}.shl-prog .shl-note{margin:0 0 6px}',
            '.shl-opt{margin:10px 18px 0;padding:14px;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:rgba(255,255,255,.025);display:grid;grid-template-columns:1fr 1fr;gap:12px 18px}.shl-opt .full{grid-column:1/-1}.shl-opt h4{margin:0 0 2px;font:700 12px var(--mono);letter-spacing:.05em;text-transform:uppercase;opacity:.75}',
            '.shl-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:8px;padding:12px 18px 10px}',
            '.shl-kpi{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.03);color:#ddd;cursor:pointer;text-align:left;font:inherit;transition:border-color .15s,background .15s}',
            '.shl-kpi:hover{background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.2)}.shl-kpi[aria-pressed="true"]{border-color:var(--acc);background:rgba(74,144,226,.13);box-shadow:inset 0 0 0 1px rgba(74,144,226,.35)}',
            '.shl-kpi .v{font:700 22px/1.1 var(--mono);color:#fff;display:flex;align-items:center;gap:8px}.shl-kpi .t{font-size:12px;opacity:.7}',
            '.shl-kpi.ok .v{color:#b9f5d2}.shl-kpi.bad .v{color:#ffb3b3}.shl-kpi.warn .v{color:#ffd59a}.shl-kpi.lock .v{color:#c9defa}.shl-kpi.zero{opacity:.5}',
            '.shl-body{position:relative;flex:1;min-height:0;display:flex;border-top:1px solid rgba(255,255,255,.06)}',
            '.shl-nav{width:240px;flex:none;border-right:1px solid rgba(255,255,255,.06);padding:10px;overflow-y:auto}',
            '.shl-nh{font:600 10.5px var(--mono);letter-spacing:.1em;text-transform:uppercase;opacity:.5;margin:12px 8px 6px}.shl-nh:first-child{margin-top:4px}',
            '.shl-nv{display:flex;width:100%;align-items:center;gap:9px;padding:8px 10px;border-radius:8px;cursor:pointer;border:1px solid transparent;background:transparent;color:#d6d6d6;margin:0 0 2px;font:12.5px var(--mono);text-align:left}',
            '.shl-nv:hover{background:rgba(255,255,255,.06);color:#fff}.shl-nv[aria-pressed="true"]{background:rgba(74,144,226,.16);border-color:rgba(74,144,226,.55);color:#fff}',
            '.shl-nv .i{width:20px;text-align:center;flex:none}.shl-nv .l{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.shl-nv .n{font-size:11.5px;opacity:.75;background:rgba(255,255,255,.08);border-radius:999px;padding:1px 8px}',
            '.shl-mid{flex:1;min-width:280px;display:flex;flex-direction:column}',
            '.shl-listhead{display:flex;align-items:center;gap:8px;padding:10px 14px 4px;font:12px var(--mono);opacity:.75;min-height:34px}.shl-listhead .grow{flex:1}',
            '.shl-list{flex:1;min-height:0;overflow-y:auto;padding:0 10px 14px}','.shl-msq{display:none;padding:8px 10px 0}',
            '.shl-gh{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:8px;margin:10px 4px 6px;padding:6px 6px;font:700 11px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:#bbb;background:linear-gradient(180deg,#0b0606 70%,rgba(11,6,6,0));}',
            '.shl-gh .n{opacity:.6;font-weight:400}',
            '.shl-dev{display:flex;width:calc(100% - 8px);gap:12px;align-items:center;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.07);background:rgba(255,255,255,.03);margin:0 4px 6px;cursor:pointer;color:#e6e6e6;font:inherit;text-align:left;transition:background .12s,border-color .12s,transform .12s}',
            '.shl-dev:hover{background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.16)}.shl-dev[aria-current="true"]{background:rgba(74,144,226,.14);border-color:rgba(74,144,226,.6);box-shadow:inset 3px 0 0 var(--acc)}',
            '.shl-dev .ic{position:relative;width:38px;height:38px;flex:none;border-radius:10px;display:grid;place-items:center;font-size:19px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)}',
            '.shl-dev .ic .shl-dot{position:absolute;right:-3px;bottom:-3px;border:2px solid #0b0606;width:12px;height:12px}',
            '.shl-dev .tx{min-width:0;flex:1}.shl-dev .l1{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.shl-dev .l1 b{font:700 13.5px var(--mono);overflow-wrap:anywhere;color:#fff}',
            '.shl-dev .l2{font-size:12px;opacity:.68;overflow-wrap:anywhere;margin-top:3px}.shl-dev .chev{opacity:.35;font-size:18px;flex:none}',
            '.shl-dev.off .tx{opacity:.6}.shl-dev.off .ic{filter:grayscale(1);opacity:.7}',
            '.shl-detail{width:600px;flex:none;border-left:1px solid rgba(255,255,255,.06);display:flex;flex-direction:column;min-height:0;background:rgba(255,255,255,.012)}',
            '.shl-dscroll{flex:1;min-height:0;overflow-y:auto;padding:0 18px 18px}',
            '.shl-hero{display:flex;gap:14px;align-items:center;padding:16px 18px 12px}',
            '.shl-hero .ic{width:54px;height:54px;flex:none;border-radius:14px;display:grid;place-items:center;font-size:28px;background:rgba(var(--r),.1);border:1px solid rgba(var(--r),.32);box-shadow:0 0 16px rgba(var(--r),.15)}',
            '.shl-hero h3{margin:0;font:700 17px/1.25 var(--mono);color:#fff;overflow-wrap:anywhere}.shl-hero .meta{font-size:12.5px;opacity:.7;margin-top:3px}.shl-hero .st{margin-top:7px;display:flex;gap:6px;flex-wrap:wrap}',
            '.shl-back{display:none}',
            '.shl-tabs{display:flex;gap:2px;padding:0 18px;border-bottom:1px solid rgba(255,255,255,.08)}',
            '.shl-tab{position:relative;padding:10px 14px;border:0;background:transparent;color:#aaa;cursor:pointer;font:13px var(--mono);margin:0}.shl-tab:hover{color:#fff}',
            '.shl-tab[aria-selected="true"]{color:var(--acc);font-weight:700}.shl-tab[aria-selected="true"]:after{content:"";position:absolute;left:8px;right:8px;bottom:-1px;height:2px;background:var(--acc);border-radius:2px}',
            '.shl-tab .n{font-size:11px;opacity:.7;margin-left:5px}',
            '.shl-pane{padding-top:14px}.shl-pane[hidden]{display:none}',
            '.shl-card{border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.025);border-radius:12px;padding:12px 14px;margin-bottom:12px}',
            '.shl-card>h4{margin:0 0 10px;font:700 11.5px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:#ccc;display:flex;align-items:center;gap:8px}.shl-card>h4 .r{margin-left:auto;text-transform:none;letter-spacing:0;font-weight:400}',
            '.shl-g2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.shl-fg{margin:0 0 10px}.shl-fg:last-child{margin-bottom:0}',
            '.shl-kv{display:grid;grid-template-columns:128px 1fr;gap:5px 12px;font-size:12.5px;margin:0}.shl-kv dt{opacity:.55}.shl-kv dd{margin:0;overflow-wrap:anywhere;font-family:var(--mono);font-size:12px}',
            '.shl-chans{display:flex;flex-wrap:wrap;gap:6px}.shl-chan{display:inline-flex;align-items:center;gap:7px;padding:6px 10px;border-radius:8px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);font-size:12.5px}',
            '.shl-bind{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:9px;background:rgba(61,220,132,.06);border:1px solid rgba(61,220,132,.25);margin-bottom:6px}.shl-bind .tx{flex:1;min-width:0;font-size:13px}.shl-bind .tx small{display:block;opacity:.65;font-size:11.5px}',
            '.shl-bindform{display:grid;grid-template-columns:1fr 130px auto;gap:8px;align-items:end;margin-top:8px}',
            '.shl-tl{position:relative;margin:0;padding:0 0 0 18px;list-style:none}.shl-tl:before{content:"";position:absolute;left:5px;top:4px;bottom:4px;width:1px;background:rgba(255,255,255,.12)}',
            '.shl-tl li{position:relative;padding:0 0 10px;font-size:12.5px}.shl-tl li:before{content:"";position:absolute;left:-17px;top:5px;width:9px;height:9px;border-radius:50%;background:#0b0606;border:2px solid rgba(var(--r),.6)}.shl-tl time{display:block;font:11px var(--mono);opacity:.55}',
            '.shl-acts{display:flex;gap:8px;flex-wrap:wrap}',
            '.shl-empty{padding:40px 22px;text-align:center;opacity:.8;font-size:14px}.shl-empty .big{font-size:40px;margin-bottom:6px}.shl-empty p{margin:6px 0}',
            /* Seitenleiste im Editor (Optik wie die übrigen Kategorien) */
            '.shl-side{padding:4px 2px 6px;color:#eee;font:13px Consolas,"Courier New",monospace}',
            '.shl-sum{display:flex;align-items:baseline;gap:8px}.shl-sum .v{font-size:26px;font-weight:700;color:#fff;text-shadow:0 0 8px rgba(255,0,0,.35)}.shl-sum .t{opacity:.75}',
            '.shl-mini{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 4px}.shl-mini button{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#ddd;font:12px Consolas,"Courier New",monospace;cursor:pointer}.shl-mini button:hover{border-color:rgba(255,255,255,.3);color:#fff}',
            '.shl-hl{font-size:11.5px;opacity:.75;margin:6px 0 2px;display:flex;align-items:center;gap:7px}.shl-sub2{font-size:11.5px;opacity:.6;margin:2px 0 4px}',
            '.shl-side .shl-btn{width:100%;margin-top:8px}.shl-side .row3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px}.shl-side .row3 .shl-btn{padding:8px 4px;font-size:12px}',
            '.shl-krows{margin-top:12px;border-top:1px solid rgba(255,0,0,.18);padding-top:6px}',
            '.shl-krow{display:flex;width:100%;align-items:center;gap:8px;padding:7px 8px;border-radius:6px;cursor:pointer;border:1px solid transparent;background:transparent;color:#ddd;font:13px Consolas,"Courier New",monospace;text-align:left}.shl-krow:hover{background:rgba(60,0,0,.45);border-color:rgba(255,0,0,.3);color:#fff}.shl-krow .n{margin-left:auto;font-weight:700}',
            '.shl-side .shl-bar{margin:10px 0 4px}.shl-side .shl-callout{margin:10px 0 0;font-size:12px}',
            /* Anleitung / kleine Dialoge */
            '.shl-setup{width:min(660px,96vw)}.shl-steps{padding:6px 22px 12px}',
            '.shl-step{display:flex;gap:14px;padding:12px 0;border-bottom:1px solid rgba(255,255,255,.07)}.shl-step:last-child{border-bottom:0}',
            '.shl-step .no{flex:none;width:32px;height:32px;border-radius:50%;background:rgba(var(--r),.22);border:1px solid rgba(255,90,90,.6);display:flex;align-items:center;justify-content:center;font:700 14px var(--mono)}',
            '.shl-step.done .no{background:rgba(61,220,132,.25);border-color:rgba(61,220,132,.7)}',
            '.shl-step b{display:block;margin-bottom:2px;font:700 14px var(--mono)}.shl-step p{margin:3px 0;font-size:13px;opacity:.85;line-height:1.5}',
            '.shl-foot{display:flex;align-items:center;gap:10px;padding:12px 22px;font-size:13.5px;border-top:1px solid rgba(255,255,255,.08)}',
            '.shl-spin{width:16px;height:16px;border-radius:50%;border:2px solid rgba(255,255,255,.25);border-top-color:#ff6b6b;animation:shlspin .9s linear infinite;flex:none}@keyframes shlspin{to{transform:rotate(360deg)}}',
            '.shl-form{padding:14px 22px 4px}',
            /* Größen */
            '@media(min-width:1700px){.shl-detail{width:720px}}',
            '@media(max-width:1240px){.shl-detail{display:none}.shl-detail.show{display:flex;position:absolute;inset:0;width:auto;z-index:6;background:#080505;border:0}.shl-back{display:inline-flex}}',
            '@media(max-width:900px){.shl-tool .q{order:3;flex-basis:100%}.shl-body{flex-direction:column}.shl-nav{width:auto;border-right:0;border-bottom:1px solid rgba(255,255,255,.06);display:flex;gap:4px;overflow-x:auto;padding:8px}.shl-nv{width:auto;flex:none}.shl-nh{display:none}.shl-opt{grid-template-columns:1fr}.shl-head .sub{display:none}.shl-bindform{grid-template-columns:1fr}}',
            '@media(max-width:600px){.shl-ov{align-items:stretch}.shl-admin{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;border-radius:0}.shl-chips{display:none}.shl-tool{padding:8px 10px;flex-wrap:nowrap}.shl-tool .q{display:none}.shl-tool #shl-tl{flex:1;min-width:0;flex-wrap:nowrap;overflow-x:auto}.shl-tool .shl-btn{padding:6px 9px;font-size:12px}.shl-msq{display:block!important}.shl-kpis{display:flex;overflow-x:auto;padding:8px 10px;gap:6px}.shl-kpi{flex:none;min-width:96px;padding:6px 8px}.shl-kpi .v{font-size:17px}.shl-g2{grid-template-columns:1fr}.shl-kv{grid-template-columns:1fr}.shl-hero{padding:12px}.shl-dscroll{padding:0 12px 14px}}',
            '.shl-fbar{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:0 18px 10px}.shl-fbar:empty{display:none}.shl-fl{font:600 10.5px var(--mono);letter-spacing:.1em;text-transform:uppercase;opacity:.55;margin:0 4px 0 0}.shl-fsep{width:1px;height:20px;background:rgba(255,255,255,.14);margin:0 8px}',
            '.shl-fc{display:inline-flex;gap:7px;align-items:center;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.04);color:#ddd;border-radius:999px;padding:5px 12px;font:12.5px var(--mono);cursor:pointer;margin:0}.shl-fc:hover{border-color:rgba(255,255,255,.34);color:#fff}.shl-fc[aria-pressed="true"]{background:rgba(74,144,226,.22);border-color:var(--acc);color:#fff}.shl-fc .n{opacity:.75;font-size:11.5px}.shl-fc.zero{opacity:.45}',
            '.shl-fnote{margin-left:auto;font-size:11.5px;opacity:.55;cursor:help}',
            '.shl-nhb{display:flex;align-items:center;gap:6px;width:100%;background:transparent;border:0;color:#bdbdbd;font:600 10.5px var(--mono);letter-spacing:.1em;text-transform:uppercase;margin:12px 0 6px;padding:2px 8px;cursor:pointer;text-align:left}.shl-nhb:hover{color:#fff}.shl-nhb:first-child{margin-top:4px}.shl-nhb .arr{width:12px;opacity:.7}',
            '.shl-badge.upd{background:rgba(61,220,132,.18);color:#b9f5d2}.shl-btn.upd{border-color:rgba(61,220,132,.55);color:#b9f5d2}',
            '.shl-fwj{display:flex;gap:8px;align-items:center;margin:10px 0 4px;padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);font-size:13px}.shl-fwj.ok{border-color:rgba(61,220,132,.5);background:rgba(61,220,132,.08)}.shl-fwj.fail{border-color:rgba(255,107,107,.55);background:rgba(255,80,80,.08)}.shl-fwj.run,.shl-fwj.boot,.shl-fwj.send,.shl-fwj.verify{border-color:rgba(74,144,226,.55);background:rgba(74,144,226,.08)}',
            '.shl-fwwin{width:min(1120px,96vw);height:min(86vh,780px);min-width:640px;min-height:420px;resize:both;display:flex;flex-direction:column}.shl-fwnote{margin:12px 18px 0;padding:9px 12px;border-radius:10px;font-size:12.5px;line-height:1.5;background:rgba(74,144,226,.08);border:1px solid rgba(74,144,226,.35)}',
            '.shl-fwtool{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px 18px}.shl-fwlist{flex:1;min-height:0;overflow:auto;margin:0 18px;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:rgba(0,0,0,.25)}',
            '.shl-fwt{border-collapse:collapse;width:100%;font-size:13px}.shl-fwt th{position:sticky;top:0;background:#140a0a;text-align:left;font:600 11px var(--mono);letter-spacing:.06em;text-transform:uppercase;opacity:.85;padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.14)}.shl-fwt td{padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.06);vertical-align:top}.shl-fwt td.c,.shl-fwt th.c{width:34px}.shl-fwt td small{opacity:.6;font-size:11.5px}.shl-fwt td.m{opacity:.8;font-size:12px}.shl-fwt td.v{font-family:var(--mono);font-size:12px;white-space:nowrap}.shl-fwt td.a{color:#b9f5d2}.shl-fwt td.st{font-size:12.5px}',
            '.shl-fwt tr.upd td.a{font-weight:700}.shl-fwt tr.j-ok td{background:rgba(61,220,132,.07)}.shl-fwt tr.j-fail td{background:rgba(255,80,80,.08)}.shl-fwt tr.j-run td,.shl-fwt tr.j-boot td,.shl-fwt tr.j-send td,.shl-fwt tr.j-verify td{background:rgba(74,144,226,.08)}.shl-fwt tr.j-stopped td{opacity:.65}',
            '.shl-fwfoot{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:12px 18px;border-top:1px solid rgba(255,255,255,.1);margin-top:12px}',
            '.shl-nv.sub{padding-left:28px}.shl-nv.zero{opacity:.45}.shl-ls.stale{background:transparent;border:1px dashed rgba(255,255,255,.22);color:#999;font-weight:400}',
            '.shl-menu{position:fixed;z-index:2147483300;min-width:290px;max-width:330px;background:#150a0a;border:1px solid rgba(255,60,60,.4);border-radius:12px;box-shadow:0 18px 60px rgba(0,0,0,.85);padding:6px;font-family:"Segoe UI",system-ui,Arial,sans-serif;color:#eee}',
            '.shl-menu button{display:flex;flex-direction:column;gap:2px;width:100%;text-align:left;background:transparent;border:1px solid transparent;color:#eee;border-radius:8px;padding:9px 11px;cursor:pointer;margin:0}.shl-menu button:hover:not(:disabled),.shl-menu button:focus-visible{background:rgba(90,0,0,.55);border-color:rgba(255,60,60,.45);outline:none}.shl-menu button:disabled{opacity:.4;cursor:not-allowed}.shl-menu b{font:700 13px Consolas,"Courier New",monospace}.shl-menu small{opacity:.7;font-size:12px}.shl-menu .note{padding:6px 11px 4px;font-size:11.5px;opacity:.6;line-height:1.4}',
            '@media(prefers-reduced-motion:reduce){.shl-ov,.shl-bar>i,.shl-spin{animation:none;transition:none}}'
        ].join('\n');
        doc.head.appendChild(st);
    }

    // Fokus über Neuaufbau hinweg erhalten (Elemente mit data-fk)
    function keepFocus(root, fn) {
        const a = doc.activeElement, key = a && root && root.contains(a) ? a.getAttribute('data-fk') : null;
        fn();
        if (key) { const n = Array.from(root.querySelectorAll('[data-fk]')).find(x => x.getAttribute('data-fk') === key); if (n) { try { n.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } }
    }
    const editing = el => !!el && el.contains(doc.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(doc.activeElement.tagName) && doc.activeElement.type !== 'search';

    /** Fenster-Gerüst (ab 3.0): ohne Abdunkeln, am Kopf verschiebbar, Esc schließt das Fenster mit dem Fokus */
    function overlay(cls, title, o) {
        o = o || {}; injectStyles();
        const opener = doc.activeElement;
        const ov = h('div', { class: 'shl-ov' }), box = h('div', { class: 'shl-box ' + cls, role: 'dialog', 'aria-label': title, tabindex: '-1' });
        const x = h('button', { class: 'shl-x', type: 'button', 'aria-label': 'Schließen', title: 'Schließen (Esc)', text: '×' });
        const chips = h('div', { class: 'shl-chips' });
        const head = h('div', { class: 'shl-head' }, h('div', { class: 'shl-logo', 'aria-hidden': 'true', text: o.icon || '📡' }), h('div', { class: 'shl-ttl' }, h('h2', { text: title }), o.sub ? h('div', { class: 'sub', text: o.sub }) : null), chips, x);
        box.appendChild(head); ov.appendChild(box); doc.body.appendChild(ov);
        const st = { onClose: null }, win = global.SmartHomeWin ? global.SmartHomeWin.attach(ov, box, head, 'shl.' + String(cls).split(' ')[0]) : null;
        const close = () => { if (!ov.parentNode) return; ov.remove(); if (win) win.detach(); if (st.onClose) st.onClose(); try { if (opener && opener.isConnected) opener.focus(); } catch (e) { /* ignore */ } };
        box.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !doc.querySelector('.smc-menu')) { ev.stopPropagation(); close(); } });
        x.addEventListener('click', close); setTimeout(() => { try { box.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 0);
        return { ov: ov, box: box, chips: chips, close: close, st: st };
    }
    // ======================================================================
    // Anleitung: Helfer starten (erscheint nur, wenn er nicht gefunden wird)
    // ======================================================================
    let SETUP = null;
    function openSetup(opts) {
        opts = opts || {};
        if (SETUP) return;
        const d = overlay('shl-setup', 'Shelly-Helfer starten', { icon: '🧩', sub: 'Einmal einrichten – danach findet der Editor ihn von selbst' });
        SETUP = d; d.st.onClose = () => { SETUP = null; clearInterval(timer); };
        const intro = h('p', { class: 'shl-note', style: 'padding:12px 22px 0;margin:0', text: 'Ein Browser darf aus Sicherheitsgründen nicht selbst im Heimnetz suchen. Das übernimmt ein kleines Hilfsprogramm auf diesem PC. Beim Suchen liest es nur. Befehle sendet es erst, wenn Sie ausdrücklich auf „▶ Ausführen“ klicken (ändernde Befehle fragen vorher nach).' });
        const link = h('a', { class: 'shl-btn pri', href: HELPER_ZIP, download: HELPER_ZIP, style: 'margin-top:8px', text: '⬇ Helfer-Paket herunterladen' });
        const steps = h('div', { class: 'shl-steps' },
            h('div', { class: 'shl-step' }, h('div', { class: 'no', text: '1' }), h('div', null, h('b', { text: 'Paket herunterladen und entpacken' }), h('p', { text: 'Die Datei „' + HELPER_ZIP + '“ speichern, dann mit der rechten Maustaste „Alle extrahieren …“ wählen.' }), link)),
            h('div', { class: 'shl-step' }, h('div', { class: 'no', text: '2' }), h('div', null, h('b', { text: '„Shelly-Helfer starten“ doppelklicken' }), h('p', { text: 'Zeigt Windows „Der Computer wurde durch Windows geschützt“: „Weitere Informationen“ → „Trotzdem ausführen“. Beim allerersten Start lädt der Helfer einmalig Node.js (ca. 30 MB) nach – das dauert etwa eine Minute.' }), h('p', { text: 'Es öffnet sich ein schwarzes Fenster mit „Shelly-Helfer läuft“. Dieses Fenster bitte offen lassen.' }))),
            h('div', { class: 'shl-step', id: 'shl-step3' }, h('div', { class: 'no', text: '3' }), h('div', null, h('b', { text: 'Hierher zurückkommen' }), h('p', { text: 'Sobald der Helfer läuft, erkennt der Editor ihn von selbst' + (opts.afterConnect ? ' und startet die Suche.' : '.') + ' Fragt der Browser, ob diese Seite auf Geräte im lokalen Netzwerk zugreifen darf: „Zulassen“ wählen.' }), h('p', { text: 'Tipp: Microsoft Edge oder Google Chrome verwenden.' }))));
        const spin = h('i', { class: 'shl-spin', 'aria-hidden': 'true' }), msg = h('span', { role: 'status', text: 'Suche nach dem Helfer …' });
        const again = h('button', { class: 'shl-btn', type: 'button', text: 'Jetzt prüfen' });
        const manual = h('details', { style: 'padding:4px 22px 16px;font-size:12.5px' }, h('summary', { style: 'cursor:pointer;opacity:.8', text: 'Hilft das nicht?' }),
            h('p', { class: 'shl-note', text: '• Läuft das schwarze Fenster? Dann im Browser http://127.0.0.1:48620 öffnen. Steht dort „Eine Seite wurde abgelehnt“, auf „Diese Seite erlauben“ klicken.' }),
            h('p', { class: 'shl-note', text: '• Im Browser „Blockieren“ gewählt? Schloss-Symbol in der Adresszeile → Website-Einstellungen → „Zugriff auf lokales Netzwerk“ → Zulassen.' }),
            h('p', { class: 'shl-note', text: '• Kein Windows-PC? Im Paket liegt eine Anleitung (LIES-MICH.txt) für Mac und Linux. Als Notlösung erzeugt „node shelly-engine.js“ eine Datei, die sich im Verwaltungsfenster unter „⚙ Einstellungen → Inventar importieren“ einlesen lässt.' }));
        d.box.append(intro, steps, h('div', { class: 'shl-foot' }, spin, msg, h('span', { style: 'flex:1' }), again), manual);
        let busy = false;
        const check = async () => {
            if (busy) return; busy = true; spin.style.display = ''; msg.textContent = 'Suche nach dem Helfer …';
            const f = await findHelper(() => { msg.textContent = 'Falls Ihr Browser jetzt fragt: bitte „Zulassen“ wählen …'; });
            busy = false;
            if (!SETUP) return;
            if (f.ok) { spin.style.display = 'none'; msg.textContent = '✓ Helfer gefunden.'; const s3 = d.box.querySelector('#shl-step3'); if (s3) s3.classList.add('done'); await sleep(500); d.close(); emit(false); if (opts.afterConnect) runScan(); }
            else msg.textContent = 'Der Helfer wurde noch nicht gefunden. Es wird weiter gesucht …';
        };
        again.addEventListener('click', check);
        const timer = setInterval(check, 3500);
        check();
    }

    // ======================================================================
    // Verwaltungsfenster: Zustand, Filter, Zählungen
    // ======================================================================
    const STATUS = [
        ['', '📋', 'Alle Geräte', ''], ['online', '●', 'Erreichbar', 'ok'], ['offline', '○', 'Nicht erreichbar', 'bad'], ['neu', '★', 'Neu gefunden', 'warn'],
        ['passwort', '🔒', 'Passwort nötig', 'lock'], ['unbound', '📍', 'Ohne Grundriss', ''], ['ausgeblendet', '🙈', 'Ausgeblendet', '']
    ];
    const UI = { vendor: '', kind: '', status: '', role: '', gen: '', ipm: '', place: '', state: '', conn: '', flag: '', ptr: false, q: '', sel: null, tab: 'info', showOpt: false, win: null, detSig: '' };
    function devicesList(inv) { return Object.keys(inv.devices).map(k => inv.devices[k]); }
    const kindKey = d => KIND[d.kind] ? d.kind : 'sonstiges';
    const needsPw = d => !!(d.auth && d.auth.enabled && d.auth.ok === false);
    function statusMatch(d, s, bound) {
        if (s === 'ausgeblendet') return !!d.hidden;
        if (d.hidden) return false;
        if (s === 'online') return d.reachable !== false;
        if (s === 'offline') return d.reachable === false;
        if (s === 'neu') return !!d.isNew;
        if (s === 'passwort') return needsPw(d);
        if (s === 'unbound') return !bound.has(d.id);
        return true;
    }
    /** Facetten: Hersteller zählt über alles, Art innerhalb des Herstellers, Status innerhalb Hersteller + Art. */
    function counts(inv, bound) {
        inv = inv || loadInv(); bound = bound || boundIds();
        const all = devicesList(inv), vis = all.filter(d => !d.hidden);
        const c = { total: vis.length, alle: 0, vendors: {}, kinds: {}, status: {}, neu: 0, offline: 0, passwort: 0, hiddenAll: all.length - vis.length };
        vis.forEach(d => { c.vendors[vendorOf(d)] = (c.vendors[vendorOf(d)] || 0) + 1; });
        const inV = all.filter(d => !UI.vendor || vendorOf(d) === UI.vendor);
        inV.filter(d => !d.hidden).forEach(d => { c.kinds[kindKey(d)] = (c.kinds[kindKey(d)] || 0) + 1; });
        const inVK = inV.filter(d => !UI.kind || kindKey(d) === UI.kind);
        STATUS.forEach(s => { c.status[s[0]] = inVK.filter(d => statusMatch(d, s[0], bound)).length; });
        // für Seitenleiste und ältere Aufrufer
        c.alle = vis.length; KINDS.forEach(k => { c[k[0]] = vis.filter(d => kindKey(d) === k[0]).length; });
        c.neu = vis.filter(d => d.isNew).length; c.offline = vis.filter(d => d.reachable === false).length; c.passwort = vis.filter(needsPw).length;
        const inVv = inV.filter(d => !d.hidden); c.roles = { aktor: inVv.filter(d => deviceRoles(d).aktor).length, sensor: inVv.filter(d => deviceRoles(d).sensor).length };
        c.online = vis.length - c.offline; c.unbound = vis.filter(d => !bound.has(d.id)).length; c.bound = vis.length - c.unbound;
        return c;
    }
    // ======================================================================
    // Filter, Suche, Zustand und Übersicht (3.1)
    // ======================================================================
    const PREF_KEY = 'smarthome.shelly.ui';
    const PREFS = Object.assign({ overview: true, collapsed: {} }, safe(() => JSON.parse(global.localStorage.getItem(PREF_KEY) || 'null'), null) || {});
    if (!isObj(PREFS.collapsed)) PREFS.collapsed = {};
    const savePrefs = () => safe(() => global.localStorage.setItem(PREF_KEY, JSON.stringify(PREFS)));
    // Zustandsfilter (je Gerät: „mindestens ein Kanal …“). Quelle: Live-Zustand, sonst Stand der letzten Suche.
    const STATE_OPTS = [
        ['on', '💡', 'Eingeschaltet', 'Mindestens ein Kanal ist an (Schalter, Licht)'], ['off', '⚫', 'Ausgeschaltet', 'Mindestens ein Kanal ist aus'],
        ['open', '▲', 'Offen', 'Rollladen ganz geöffnet'], ['closed', '▼', 'Geschlossen', 'Rollladen ganz geschlossen'],
        ['partial', '◪', 'Teilweise offen', 'Rollladen zwischen offen und geschlossen'], ['moving', '⇅', 'Fährt gerade', 'Rollladen öffnet oder schließt gerade (nur live)'],
        ['running', '⚡', 'Verbraucher läuft', 'Schalter an und Leistung über 5 W (z. B. Fernseher an einer Steckdose)']
    ];
    const CONN_OPTS = [['live', '🟢', 'Live verbunden', 'Dieses Gerät ist gerade live verbunden'], ['notlive', '⚪', 'Nicht live', 'Keine Live-Verbindung (Gen1, anderer Hersteller, nicht erreichbar, nicht abgefragt …)'], ['updating', '⬆', 'Update läuft', 'Firmware-Update oder Neustart wurde gemeldet']];
    const FLAG_OPTS = [['always', '📌', 'Immer live gehalten'], ['update', '⬆', 'Update verfügbar'], ['note', '📝', 'Mit Notiz'], ['custom', '✏️', 'Mit eigenem Namen']];
    const GROUPS = ['vendor', 'role', 'kind', 'gen', 'ipm', 'place', 'status', 'state', 'conn', 'flag'];
    const GEN_LBL = g => g === '0' ? 'Generation unbekannt' : 'Gen' + g;
    const lblOf = (list, key) => (list.find(o => o[0] === key) || [])[2] || key;
    // ======================================================================
    // Netzwerk-Einstellung (feste IP / DHCP) und Firmware-Stand (3.2)
    // ======================================================================
    const IPM = [['static', '📌', 'Feste IP'], ['dhcp', '🔁', 'DHCP'], ['unknown', '❔', 'Unbekannt']];
    const IFACE = { wifi: 'WLAN', eth: 'LAN (Ethernet)' };
    const hostOnly = v => str(v).trim().replace(/:\d+$/, '');
    const liveDev = id => { const L = LV(); return L && typeof L.deviceState === 'function' ? L.deviceState(id) : null; };
    /** Netzwerk-Einstellung eines Geräts: live vom Gerät (Gen2+, smarthome.live.js) oder vom letzten Suchlauf (Helfer ab 1.2). null = unbekannt. */
    function netOfDev(d) {
        if (vendorOf(d) !== 'shelly') return null;
        const ls = liveDev(d.id), live = ls && ls.state === 'open' && isObj(ls.net) ? ls.net : null, n = live || (isObj(d.net) ? d.net : null);
        if (!n || (n.mode !== 'static' && n.mode !== 'dhcp')) return null;
        const cur = str(n.current) || hostOnly(d.ip);
        return { mode: n.mode, ip: str(n.ip), mask: str(n.mask), gw: str(n.gw), dns: str(n.dns), iface: n.iface === 'eth' ? 'eth' : 'wifi', current: cur, src: live ? 'live' : 'scan', at: live ? ls.at : n.at,
            conflict: n.mode === 'static' && !!n.ip && !!cur && n.ip !== cur };
    }
    /** Firmware-Stand: installierte Version und – falls bekannt – das verfügbare Update (live vom Gerät, sonst Suche bzw. letzte Prüfung). */
    function fwOfDev(d) {
        const ls = liveDev(d.id), open = !!(ls && ls.state === 'open'), info = open && isObj(ls.info) ? ls.info : null, lf = open && isObj(ls.fw) ? ls.fw : null;
        let avail = '', beta = '', src = '', at = null;
        const stored = isObj(d.fw) && d.fw.chk && (Date.now() - Date.parse(d.fw.chk) < 6 * 3600 * 1000);           // eine ausdrückliche Prüfung gilt 6 Stunden vor der Meldung des Geräts
        if (lf && !(stored && !lf.stable && d.fw.avail)) { avail = lf.stable; beta = lf.beta; src = 'live'; at = ls.at; }
        else if (isObj(d.fw)) { avail = str(d.fw.avail); beta = str(d.fw.beta); src = 'scan'; at = d.fw.chk || d.fw.at; }
        else { const m = (d.notes || []).map(n => /Firmware-Update verf[^:]*:\s*(.*)$/i.exec(n)).find(Boolean); if (m) { avail = str(m[1]) || '?'; src = 'scan'; at = d.lastSeen; } }
        return { ver: (info && info.ver) || str(d.ver), avail: avail, beta: beta, src: src, at: at, known: !!src };
    }
    const hasUpdate = d => vendorOf(d) === 'shelly' && !!fwOfDev(d).avail;
    const shortVer = v => { v = str(v); const i = v.indexOf('/'); return i > 0 && v.length > 18 ? v.slice(i + 1) : v; };
    /** Zeilen für die Karte „Technik“ */
    function netRows(d) {
        if (vendorOf(d) !== 'shelly') return [];
        const n = netOfDev(d);
        if (!n) return [['IP-Adressvergabe', 'unbekannt – wird mit der nächsten Suche (Helfer ab 1.2) bzw. über die Live-Verbindung gelesen']];
        const rows = [['IP-Adressvergabe', n.mode === 'static' ? 'Feste IP (am Gerät eingestellt)' : 'DHCP (automatisch vom Router)']];
        if (n.mode === 'static') rows.push(['Feste IP-Adresse', n.ip || '–'], ['Netzmaske', n.mask || '–'], ['Gateway', n.gw || '–'], ['DNS-Server', n.dns || '–']);
        rows.push(['Schnittstelle', IFACE[n.iface]], ['Stand', n.src === 'live' ? 'live vom Gerät' : 'letzte Suche (' + ago(n.at) + ')']);
        return rows;
    }
    /** Lernt aus Live-Verbindungen: Version, Netzwerk-Einstellung und Update-Stand werden im Inventar nachgeführt (nur bei Änderung, in EINEM Schreibvorgang). */
    let learnT = 0, learnLast = 0;
    function learnLive() {
        if (learnT || !LV()) return;
        learnT = setTimeout(() => { learnT = 0; learnLast = Date.now(); try { doLearn(); } catch (e) { console.warn('[Shelly] lernen', e); } }, Math.max(0, 4000 - (Date.now() - learnLast)));
    }
    const sameNet = (a, b) => isObj(a) && isObj(b) && ['mode', 'ip', 'mask', 'gw', 'dns', 'iface', 'current'].every(k => str(a[k]) === str(b[k]));
    function doLearn() {
        const inv = loadInv(), ch = [], now = new Date().toISOString();
        Object.keys(inv.devices).forEach(id => {
            const d = inv.devices[id]; if (vendorOf(d) !== 'shelly' || d.manual) return;
            const ls = liveDev(id); if (!ls || ls.state !== 'open') return;
            const one = { id: id };
            if (ls.info && ls.info.ver && ls.info.ver !== d.ver) one.ver = ls.info.ver;
            if (ls.net && !sameNet(ls.net, d.net)) one.net = Object.assign({}, ls.net);
            if (ls.fw) {
                const cur = isObj(d.fw) ? d.fw : null, fresh = cur && cur.chk && (Date.now() - Date.parse(cur.chk) < 6 * 3600 * 1000);
                if (!cur || str(cur.avail) !== str(ls.fw.stable) || str(cur.beta) !== str(ls.fw.beta)) { if (!(fresh && !ls.fw.stable && cur.avail)) one.fw = { avail: ls.fw.stable, beta: ls.fw.beta }; }
            }
            if (Object.keys(one).length > 1) ch.push(one);
        });
        if (!ch.length) return;
        mutate(inv2 => {
            ch.forEach(one => {
                const d = inv2.devices[one.id]; if (!d) return;
                if (one.ver) { pushChange(d, now, 'Firmware: ' + (d.ver || '?') + ' → ' + one.ver); d.ver = one.ver; }
                if (one.net) d.net = Object.assign({}, one.net, { at: now });
                if (one.fw) { d.fw = { avail: one.fw.avail, beta: one.fw.beta, at: now }; if (!one.fw.avail && Array.isArray(d.notes)) d.notes = d.notes.filter(n => !/Firmware-Update verf/i.test(n)); }
            });
        });
    }


    /** Zustand je Kanal als Text (Export, Suche) */
    function chanStateText(c) {
        const pw = typeof c.power === 'number' ? c.power : (typeof c.value === 'number' ? c.value : null);
        switch (c.type) {
            case 'switch': return (c.on === true ? 'An' : (c.on === false ? 'Aus' : 'unbekannt')) + (c.on === true && pw !== null ? ' · ' + wtxt(pw) : '');
            case 'light': case 'rgb': return c.on === true ? 'An' + (typeof c.brightness === 'number' ? ' · ' + Math.round(c.brightness) + ' %' : '') + (pw !== null ? ' · ' + wtxt(pw) : '') : (c.on === false ? 'Aus' : 'unbekannt');
            case 'cover': {
                if (c.moving) return c.moving === 'opening' ? 'öffnet' : 'schließt';
                const pos = typeof c.pos === 'number' ? c.pos : null;
                if (pos === null) return c.state === 'open' ? 'Offen' : (c.state === 'closed' ? 'Geschlossen' : 'unbekannt');
                return pos >= 100 ? 'Offen (100 %)' : (pos <= 0 ? 'Geschlossen (0 %)' : 'Teilweise offen (' + Math.round(pos) + ' %)');
            }
            case 'power': return pw !== null ? wtxt(pw) : '–';
            case 'temp': return typeof c.value === 'number' ? nf1.format(c.value) + ' °C' : '–';
            case 'hum': return typeof c.value === 'number' ? nf1.format(c.value) + ' %' : '–';
            case 'input': return c.on === true ? 'gedrückt' : 'offen';
            default: return '–';
        }
    }
    /** Zustand eines Geräts: live (wenn verbunden), sonst Stand der letzten Suche */
    function stateInfo(d) {
        const L = LV(), ls = L && typeof L.deviceState === 'function' ? L.deviceState(d.id) : null;
        const live = !!(ls && ls.state === 'open' && ls.channels && ls.channels.length);
        const ch = live ? ls.channels : (d.channels || []).map(c => Object.assign({ role: roleOf(c) }, c, c.type === 'power' && typeof c.power === 'number' ? { value: c.power } : {}));
        const tags = new Set(), stale = !live && d.reachable === false;                      // nicht erreichbares Gerät: letzter Stand zählt NICHT für Zustandsfilter
        if (!stale) ch.forEach(c => {
            if (c.type === 'switch' || c.type === 'light' || c.type === 'rgb') {
                if (c.on === true) tags.add('on'); else if (c.on === false) tags.add('off');
                if (c.type === 'switch' && c.on === true && (c.runs === true || (c.runs === undefined && typeof c.power === 'number' && c.power > 5))) tags.add('running');
            } else if (c.type === 'cover') {
                const pos = typeof c.pos === 'number' ? c.pos : null;
                if (live && c.moving) tags.add('moving');
                if (pos !== null) tags.add(pos >= 100 ? 'open' : (pos <= 0 ? 'closed' : 'partial')); else if (c.state === 'open') tags.add('open'); else if (c.state === 'closed') tags.add('closed');
            }
        });
        return { live: live, stale: stale, src: live ? 'live' : (ch.length ? (stale ? 'stale' : 'scan') : ''), ch: ch, tags: tags, ota: ls && ls.ota ? ls.ota : null, ls: ls };
    }
    /** Zuordnungen aller Geräte in einem Durchgang: { map: deviceId → [..], floors: id → Name, rooms: id → { name, floorId } } */
    function bindIndex() {
        const map = new Map(), floors = new Map(), rooms = new Map();
        containers().forEach(x => {
            if (x.floorId) floors.set(x.floorId, x.floor); rooms.set(x.roomId, { name: x.room, floorId: x.floorId });
            (Array.isArray(x.c.deviceBindings) ? x.c.deviceBindings : []).forEach(b => {
                if (!b || !b.deviceId) return; if (!map.has(b.deviceId)) map.set(b.deviceId, []);
                map.get(b.deviceId).push({ id: x.id, label: x.label, room: x.room, floor: x.floor, roomId: x.roomId, floorId: x.floorId, channel: b.channel, mode: b.mode });
            });
        });
        return { map: map, floors: floors, rooms: rooms };
    }
    function devAttr(d, bs, ctx) {
        const si = stateInfo(d), conn = new Set(), flags = new Set(), places = new Set();
        conn.add(si.live ? 'live' : 'notlive'); if (si.ota) conn.add('updating');
        bs.forEach(b => { if (b.floorId) places.add('f:' + b.floorId); if (b.roomId) places.add('r:' + b.roomId); });
        const inv = ctx.inv.devices;
        if (d.alwaysLive === true || (d.replaces && inv[d.replaces] && inv[d.replaces].alwaysLive === true)) flags.add('always');
        if (hasUpdate(d)) flags.add('update');
        if (d.note) flags.add('note'); if (d.custom) flags.add('custom');
        const net = netOfDev(d);
        return { vendor: vendorOf(d), kind: kindKey(d), role: deviceRoles(d), gen: String(Number(d.gen) || 0), ipm: net ? net.mode : 'unknown', net: net, fw: fwOfDev(d), places: places, state: si.tags, conn: conn, flags: flags, si: si, bs: bs, hay: undefined };
    }
    function buildCtx(inv) {
        inv = inv || loadInv();
        const bi = bindIndex(), all = devicesList(inv), q = UI.q.trim().replace(/\bgen(?:eration)?\s*(\d)\b/gi, 'gen$1').replace(/nicht\s+erreichbar/gi, 'nichterreichbar').replace(/nicht\s+live/gi, 'nichtlive').replace(/neu\s+gefunden/gi, 'neugefunden').replace(/live\s+verbunden/gi, 'liveverbunden');            // „Gen 3“ und „Generation 3“ wie „Gen3“
        const ctx = { inv: inv, all: all, bi: bi, bound: new Set(bi.map.keys()), A: new Map(), tokens: q ? q.split(/\s+/).filter(Boolean) : [] };
        all.forEach(d => ctx.A.set(d.id, devAttr(d, bi.map.get(d.id) || [], ctx)));
        return ctx;
    }

    // ---- Suche: durchsucht ALLE Angaben zum Gerät (Name, IP, MAC, Generation, Modell, Firmware, Kanäle, Zustand, Raum, Notiz, Verlauf …)
    const strip = s => s.normalize ? s.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : s;
    const umlaut = s => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
    const variants = s => { const a = str(s).toLowerCase(); return [a, strip(a), umlaut(a)]; };
    const TYPE_WORDS = { switch: 'schalter relais switch', light: 'licht lampe dimmer light', rgb: 'farblicht rgb', cover: 'rollladen rolladen jalousie cover roller', power: 'leistung messung strom', temp: 'temperatur', hum: 'feuchte luftfeuchte', input: 'eingang taster' };
    const STATE_WORDS = { on: 'an eingeschaltet ein', off: 'aus ausgeschaltet', open: 'offen geöffnet auf', closed: 'geschlossen zu', partial: 'teilweise halb offen', moving: 'fährt öffnet schließt bewegt', running: 'verbraucher läuft' };
    function hayOf(d, a, ctx) {
        const mac = str(d.mac || d.id).toLowerCase(), g = Number(d.gen) || 0, p = [];
        p.push(displayName(d), d.name, d.custom, d.note, d.ip, d.mac, mac, mac.replace(/(..)(?=.)/g, '$1:'), d.id, d.hostname, d.modelName, d.model, d.app, d.ver, d.ver ? 'v' + d.ver : '', d.profile, d.summary, d.via, d.error);
        p.push(kindOf(d).label, vendorInfo(vendorOf(d)).name, vendorOf(d), functionText(d), roleLabel(a.role), a.role.aktor ? 'aktor' : '', a.role.sensor ? 'sensor' : '');
        if (g) p.push('gen' + g, 'gen ' + g, 'generation ' + g, 'g' + g);
        p.push(d.reachable === false ? 'nicht erreichbar nichterreichbar offline' : 'erreichbar online', d.isNew ? 'neu neugefunden neu gefunden' : '', needsPw(d) ? 'passwort geschützt' : '', d.hidden ? 'ausgeblendet' : '', d.manual ? 'manuell von hand angelegt' : '', ctx.bound.has(d.id) ? 'im grundriss zugeordnet' : 'ohne grundriss');
        (a.si.ch || []).forEach(c => { p.push(c.name, chanLabel(c), TYPE_WORDS[c.type], chanStateText(c)); });
        a.state.forEach(k => p.push(STATE_WORDS[k])); p.push(a.si.live ? 'live verbunden liveverbunden' : 'nicht live nichtlive', a.si.ota ? 'update firmware neustart' : '');
        a.bs.forEach(b => p.push(b.floor, b.room, b.label));
        (d.notes || []).forEach(n => p.push(n)); (d.changes || []).slice(-10).forEach(c => p.push(c.text));
        if (a.flags.has('always')) p.push('immer live gehalten');
        if (a.net) p.push(a.net.mode === 'static' ? 'feste ip fest statisch festeip' : 'dhcp automatisch', a.net.ip, a.net.mask, a.net.gw, a.net.dns, IFACE[a.net.iface], a.net.conflict ? 'adresse weicht ab' : '');
        if (a.fw && a.fw.avail) p.push('update verfügbar firmware update', a.fw.avail);
        return variants(p.filter(Boolean).join(' \n ')).join(' \n ');
    }
    function tokenIn(hay, t) {
        return variants(t).some(v => {
            if (!v) return true;
            if (v.length <= 2) return new RegExp('(^|[^a-z0-9äöüß])' + v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(hay);            // sehr kurze Wörter („an“, „zu“) nur am Wortanfang
            return hay.indexOf(v) >= 0;
        });
    }
    function textOk(d, a, ctx) {
        if (!ctx.tokens.length) return true;
        if (a.hay === undefined) a.hay = hayOf(d, a, ctx);
        return ctx.tokens.every(t => tokenIn(a.hay, t));
    }

    // ---- Filter: je Gruppe eine Auswahl, Gruppen werden mit UND verknüpft; Zähler berücksichtigen alle anderen Gruppen und die Suche
    function groupKeys(g, d, a, ctx) {
        switch (g) {
            case 'vendor': return [a.vendor];
            case 'role': return Object.keys(a.role).filter(k => a.role[k]);
            case 'kind': return [a.kind];
            case 'gen': return [a.gen];
            case 'ipm': return [a.ipm];
            case 'place': return Array.from(a.places);
            case 'status': return STATUS.map(s => s[0]).filter(k => statusMatch(d, k, ctx.bound));
            case 'state': return Array.from(a.state);
            case 'conn': return Array.from(a.conn);
            case 'flag': return Array.from(a.flags);
            default: return [];
        }
    }
    const curF = () => ({ vendor: UI.vendor, role: UI.role, kind: UI.kind, gen: UI.gen, ipm: UI.ipm, place: UI.place, status: UI.status, state: UI.state, conn: UI.conn, flag: UI.flag });
    function passes(d, ctx, skip, f) {
        const a = ctx.A.get(d.id);
        for (let i = 0; i < GROUPS.length; i++) {
            const g = GROUPS[i]; if (g === skip) continue;
            const key = f[g];
            if (g === 'status') { if (!statusMatch(d, key || '', ctx.bound)) return false; continue; }
            if (key && groupKeys(g, d, a, ctx).indexOf(key) < 0) return false;
        }
        return textOk(d, a, ctx);
    }
    function facet(ctx, g) {
        const f = curF(), m = new Map(); let total = 0;
        ctx.all.forEach(d => { if (!passes(d, ctx, g, f)) return; total++; groupKeys(g, d, ctx.A.get(d.id), ctx).forEach(k => m.set(k, (m.get(k) || 0) + 1)); });
        m.total = total; return m;
    }
    function applyFilter(ctx) {
        const f = curF();
        return ctx.all.filter(d => passes(d, ctx, null, f))
            .sort((a, b) => (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0) || (a.reachable === false ? 1 : 0) - (b.reachable === false ? 1 : 0) || displayName(a).localeCompare(displayName(b), 'de'));
    }
    function placeLabel(ctx, key) {
        if (key.indexOf('f:') === 0) return ctx.bi.floors.get(key.slice(2)) || 'Etage';
        const r = ctx.bi.rooms.get(key.slice(2)); return r ? (ctx.bi.floors.get(r.floorId) ? ctx.bi.floors.get(r.floorId) + ' › ' : '') + r.name : 'Raum';
    }
    function filterLabels(ctx) {
        const f = [];
        if (UI.vendor) f.push(vendorInfo(UI.vendor).name); if (UI.role) f.push(UI.role === 'aktor' ? 'Aktoren' : 'Sensoren'); if (UI.kind) f.push(KIND[UI.kind] ? KIND[UI.kind].label : UI.kind);
        if (UI.gen) f.push(GEN_LBL(UI.gen)); if (UI.ipm) f.push(lblOf(IPM, UI.ipm)); if (UI.place) f.push(placeLabel(ctx, UI.place)); if (UI.status) f.push((STATUS.find(s => s[0] === UI.status) || [])[2]);
        if (UI.state) f.push(lblOf(STATE_OPTS, UI.state)); if (UI.conn) f.push(lblOf(CONN_OPTS, UI.conn)); if (UI.flag) f.push(lblOf(FLAG_OPTS, UI.flag));
        if (UI.q.trim()) f.push('„' + UI.q.trim() + '“');
        return f;
    }
    const resetFilters = () => { UI.vendor = ''; UI.kind = ''; UI.status = ''; UI.role = ''; UI.gen = ''; UI.ipm = ''; UI.place = ''; UI.state = ''; UI.conn = ''; UI.flag = ''; UI.q = ''; };

    /** Ältere Aufrufe mit einem einzigen Filterwort (alle, neu, offline, passwort, ausgeblendet oder eine Art) werden übersetzt. */
    function applyLegacyFilter(f) {
        if (!f) return;
        if (f === 'alle') { UI.kind = ''; UI.status = ''; }
        else if (KIND[f]) { UI.kind = f; UI.status = ''; }
        else if (STATUS.some(s => s[0] === f)) { UI.status = f; }
        UI.q = '';
    }

    // ======================================================================
    // Verwaltungsfenster: Aufbau
    // ======================================================================
    function openWindow(filter, opts) {
        opts = opts || {};
        applyLegacyFilter(filter);
        if (opts.vendor !== undefined) UI.vendor = opts.vendor;
        if (opts.kind !== undefined) UI.kind = opts.kind;
        if (opts.status !== undefined) UI.status = opts.status;
        ['role', 'state', 'conn', 'gen', 'place', 'flag'].forEach(k => { if (opts[k] !== undefined) UI[k] = opts[k]; });
        if (opts.select) { UI.sel = opts.select; UI.tab = opts.tab || UI.tab; }
        UI.detSig = '';
        if (UI.win && UI.win.ov.isConnected) { const s = UI.win.box.querySelector('#shl-q'); if (s) s.value = UI.q; renderWindow(true); return; }
        const d = overlay('shl-admin', 'Smart-Geräte', { icon: '📡', sub: 'Inventar, Grundriss-Zuordnung und Befehle' }); UI.win = d;
        const tool = h('div', { class: 'shl-tool', id: 'shl-tool' });
        const search = h('input', { class: 'shl-in', type: 'search', id: 'shl-q', placeholder: 'Suchen: Name, IP, MAC, Gen2, Modell, Raum, an/aus, offen …', title: 'Durchsucht alle Angaben zum Gerät: Name, Notiz, IP, MAC, Generation (Gen2), Modell, Firmware, Kanäle, Zustand (an, aus, offen …), Etage, Raum und Verlauf. Mehrere Wörter müssen alle zutreffen.', 'aria-label': 'Geräte durchsuchen', value: UI.q, autocomplete: 'off' });
        let tm = null; search.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { UI.q = search.value; renderFilters(); }, 120); });
        tool.append(h('div', { id: 'shl-tl', class: 'shl-acts' }), h('div', { class: 'q' }, search), h('div', { id: 'shl-tr', class: 'shl-acts' }));
        const body = h('div', { class: 'shl-body' });
        const msq = h('input', { class: 'shl-in', type: 'search', placeholder: 'Geräte suchen …', 'aria-label': 'Geräte durchsuchen', autocomplete: 'off' });   // schmale Bildschirme
        msq.addEventListener('input', () => { search.value = msq.value; search.dispatchEvent(new Event('input')); });
        const mid = h('div', { class: 'shl-mid' }, h('div', { class: 'shl-msq' }, msq), h('div', { class: 'shl-listhead', id: 'shl-lh' }), h('div', { class: 'shl-list', id: 'shl-list', 'aria-label': 'Geräte' }));
        body.append(h('nav', { class: 'shl-nav', id: 'shl-nav', 'aria-label': 'Filter nach Hersteller, Funktion, Art, Generation und Ort' }), mid, h('section', { class: 'shl-detail', id: 'shl-detail', 'aria-label': 'Gerätedetails' }));
        d.box.append(tool, h('div', { class: 'shl-prog', id: 'shl-prog' }), h('div', { id: 'shl-note' }), h('div', { id: 'shl-opt' }), h('div', { class: 'shl-kpis', id: 'shl-kpis', role: 'group', 'aria-label': 'Status-Filter' }), h('div', { class: 'shl-fbar', id: 'shl-fbar', role: 'group', 'aria-label': 'Zustands-Filter' }), body);
        const onEmit = data => renderWindow(data); LISTEN.push(onEmit);
        d.st.onClose = () => { UI.win = null; setWatch(null); applyOverview(); const i = LISTEN.indexOf(onEmit); if (i >= 0) LISTEN.splice(i, 1); };
        renderWindow(true); applyOverview(); trackPointer(d.box);
        setTimeout(() => { try { search.focus(); } catch (e) { /* ignore */ } }, 50);
        // Helfer-Status still prüfen, wenn er hier schon einmal lief (sonst keine Browser-Rückfrage auslösen)
        if (!H.info && safe(() => global.localStorage.getItem(LS_SEEN), '')) findHelper().then(() => emit(false)).catch(() => { /* ignore */ });
    }
    function renderWindow(data) {
        const win = UI.win; if (!win || !win.ov.isConnected) return;
        renderChrome();
        if (data !== false) { renderFilters(); renderDetail(); }
    }
    const running = () => RUN.state === 'running' || RUN.state === 'connecting';
    function renderChrome() {
        const win = UI.win, box = win.box, inv = loadInv(), manage = canManage(), hs = RUN.helper || H.info;
        // Kopf: Helfer-Status und letzte Suche
        const lst = LV() ? LV().status() : null, lwant = lst ? lst.devices.filter(x => x.wanted).length : 0;
        const chipSig = [hs ? (hs.version || '1') : '0', H.base ? H.base.port : '', lst ? lst.connected + '/' + lwant : '-', lst && lst.overview ? 'ov' : '', ago(inv.lastScanAt)].join('|');
        if (win.__chipSig !== chipSig) { win.__chipSig = chipSig; win.chips.replaceChildren(...[
            hs ? h('span', { class: 'shl-chip', title: 'Der Shelly-Helfer läuft auf diesem PC (Anschluss ' + (H.base ? H.base.port : '?') + ').' }, h('i', { class: 'shl-dot ok' }), 'Helfer ' + (hs.version || '') + ' verbunden')
               : h('button', { class: 'shl-chip', type: 'button', title: 'Helfer prüfen bzw. Anleitung zum Starten öffnen', onclick: async () => { const f = await findHelper(); if (!f.ok) openSetup({}); emit(false); } }, h('i', { class: 'shl-dot idle' }), 'Helfer nicht verbunden'),
            lst ? h('span', { class: 'shl-chip', title: 'Live-Verbindungen dieses Geräts zu den Smart-Geräten (Zustand sofort, ohne Zentrale)' }, h('i', { class: 'shl-dot ' + (lst.connected ? 'ok' : 'idle') }), 'Live ' + lst.connected + '/' + lwant) : null,
            h('span', { class: 'shl-chip', title: inv.lastScanAt ? fmtDT(inv.lastScanAt) : 'Noch keine Suche' }, '⟳ Letzte Suche: ' + ago(inv.lastScanAt))].filter(Boolean)); }
        // Werkzeugleiste (das Suchfeld bleibt stehen – es darf beim Neuaufbau nie den Fokus verlieren)
        const tl = box.querySelector('#shl-tl'), tr = box.querySelector('#shl-tr');
        const nUp = devicesList(inv).filter(x => fwEligible(x) && hasUpdate(x)).length, tlSig = [running(), manage, !!CM(), !!global.SmartHomeImport, UI.vendor, nUp, FW.running].join('|');
        if (tl.__sig !== tlSig) { tl.__sig = tlSig; keepFocus(tl, () => tl.replaceChildren(running()
                ? h('button', { class: 'shl-btn', type: 'button', 'data-fk': 'cancel', text: '■ Suche abbrechen', onclick: cancelScan })
                : h('button', { class: 'shl-btn pri', type: 'button', id: 'shl-scan', 'data-fk': 'scan', text: '🔍 Geräte suchen', disabled: !manage, title: manage ? 'Sucht Shelly-Geräte im Heimnetz (über den Shelly-Helfer) und gleicht sie mit dem Inventar ab' : 'Für diesen Benutzer nicht freigegeben', onclick: () => runScan() }),
            h('button', { class: 'shl-btn', type: 'button', id: 'shl-add', 'data-fk': 'add', text: '＋ Gerät hinzufügen', disabled: !manage, title: 'Gerät eines anderen Herstellers (Tasmota, WLED, Hue …) von Hand anlegen', onclick: () => openAddDevice() }),
            h('button', { class: 'shl-btn', type: 'button', id: 'shl-lib', 'data-fk': 'lib', text: '📚 Befehlsbibliothek', disabled: !CM(), onclick: () => CM() && CM().openLibrary({ vendor: UI.vendor || undefined }) }),
            h('button', { class: 'shl-btn' + (nUp ? ' upd' : ''), type: 'button', id: 'shl-fw', 'data-fk': 'fw', text: '⬆ Firmware' + (nUp ? ' (' + nUp + ')' : ''), title: nUp ? nUp + ' Gerät(e) mit verfügbarem Update – Fenster zum Prüfen und Aktualisieren öffnen' : 'Firmware prüfen und Geräte aktualisieren', onclick: () => openFirmware() }),
            h('button', { class: 'shl-btn', type: 'button', id: 'shl-imp', 'data-fk': 'imp', text: '📊 Excel-Import', disabled: !manage || !global.SmartHomeImport, title: global.SmartHomeImport ? 'Befehle, Hersteller, Regeln und Geräte aus einer Excel-Tabelle übernehmen' : 'Modul smarthome.import.js ist nicht eingebunden', onclick: () => global.SmartHomeImport && global.SmartHomeImport.open() }),
            h('button', { class: 'shl-btn', type: 'button', id: 'shl-exp', 'data-fk': 'exp', text: '\uD83D\uDCE4 Export', 'aria-haspopup': 'menu', title: 'Alle Informationen zu den Smart-Geräten als Excel-Tabelle (eine Tabelle, eine Zeile je Gerät)', onclick: ev => openExportMenu(ev.currentTarget) }))); }
        if (tr.__sig !== String(UI.showOpt)) { tr.__sig = String(UI.showOpt); keepFocus(tr, () => tr.replaceChildren(h('button', { class: 'shl-btn ghost', type: 'button', 'data-fk': 'opt', 'aria-expanded': UI.showOpt ? 'true' : 'false', 'aria-controls': 'shl-opt', text: '⚙ Einstellungen', onclick: () => { UI.showOpt = !UI.showOpt; renderChrome(); } }))); }
        // Fortschritt
        const prog = box.querySelector('#shl-prog'); prog.replaceChildren();
        if (running()) prog.append(h('div', { class: 'shl-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(RUN.percent || 0)) }, h('i', { style: 'width:' + Math.max(3, RUN.percent || 0) + '%' })),
            h('div', { class: 'shl-note', role: 'status', text: RUN.state === 'connecting' ? (RUN.slow ? 'Falls Ihr Browser jetzt fragt, ob diese Seite auf Geräte im lokalen Netzwerk zugreifen darf: bitte „Zulassen“ wählen …' : RUN.text) : RUN.text + (RUN.found ? ' – bisher ' + RUN.found + ' gefunden' : '') }));
        // Meldung
        const note = box.querySelector('#shl-note'); const noteSig = [RUN.state, RUN.report ? RUN.report.at : '', RUN.error].join('|');
        if (note.__sig !== noteSig) { note.__sig = noteSig; note.replaceChildren();
        if (RUN.state === 'error') note.append(h('div', { class: 'shl-msg err', role: 'alert' }, h('div', { class: 'grow' }, h('b', { text: 'Suche fehlgeschlagen: ' }), RUN.error), h('button', { class: 'shl-btn sm ghost', type: 'button', text: 'OK', onclick: () => { RUN.state = 'idle'; emit(false); } })));
        else if (RUN.state === 'done' && RUN.report) {
            const r = RUN.report;
            note.append(h('div', { class: 'shl-msg ' + (r.warning ? 'warn' : 'ok'), role: 'status' }, h('div', { class: 'grow' },
                h('b', { text: r.warning ? 'Bitte prüfen: ' : 'Suche abgeschlossen: ' }), r.warning || (r.found + ' gefunden – ' + r.text + '.'),
                r.changed.length ? h('div', { class: 'shl-note', text: 'Geändert: ' + r.changed.slice(0, 4).map(x => displayName(inv.devices[x.id] || {}) + ' (' + x.what + ')').join('; ') + (r.changed.length > 4 ? ' … und ' + (r.changed.length - 4) + ' weitere' : '') }) : null,
                h('div', { class: 'acts' },
                    r.news.length ? h('button', { class: 'shl-btn sm', type: 'button', text: '★ Neue anzeigen (' + r.news.length + ')', onclick: () => { UI.status = 'neu'; UI.kind = ''; emit(true); } }) : null,
                    r.missing.length ? h('button', { class: 'shl-btn sm', type: 'button', text: '○ Nicht erreichbare anzeigen (' + r.missing.length + ')', onclick: () => { UI.status = 'offline'; UI.kind = ''; emit(true); } }) : null)),
                h('button', { class: 'shl-btn sm ghost', type: 'button', text: 'OK', onclick: () => { RUN.state = 'idle'; RUN.report = null; emit(false); } })));
        }
        }
        // Einstellungen
        const opt = box.querySelector('#shl-opt');
        if (!UI.showOpt) { opt.replaceChildren(); opt.className = ''; return; }
        if (opt.className === 'shl-opt' && opt.childNodes.length) return;                     // offen lassen, Eingaben nicht verlieren
        opt.className = 'shl-opt';
        const pw = h('input', { class: 'shl-in', type: 'password', id: 'shl-pw', autocomplete: 'off', placeholder: 'nur nötig bei geschützten Geräten', value: OPTS.password }); pw.addEventListener('input', () => { OPTS.password = pw.value; });
        const sn = h('input', { class: 'shl-in', type: 'text', id: 'shl-sn', placeholder: 'leer = automatisch, z. B. 192.168.20.0/24', value: OPTS.subnets }); sn.addEventListener('input', () => { OPTS.subnets = sn.value; });
        const file = h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none' }); file.addEventListener('change', () => { if (file.files[0]) importFile(file.files[0]); file.value = ''; });
        const ovChk = h('input', { type: 'checkbox', id: 'shl-ov' }); ovChk.checked = !!PREFS.overview; ovChk.addEventListener('change', () => { PREFS.overview = ovChk.checked; savePrefs(); applyOverview(); emit(false); });
        opt.append(h('div', null, h('h4', { text: 'Suche' })), h('div'),
            h('div', null, h('label', { class: 'shl-lbl', for: 'shl-pw', text: 'Passwort der Shelly-Geräte' }), pw, h('div', { class: 'shl-note', text: 'Wird nicht gespeichert – nur für Suche und Befehle in dieser Sitzung.' })),
            h('div', null, h('label', { class: 'shl-lbl', for: 'shl-sn', text: 'Weitere Netzbereiche (VLAN, Gäste-Netz …)' }), sn, h('div', { class: 'shl-note', text: 'Mehrere mit Komma trennen.' })),
            h('div', { class: 'full' }, h('h4', { text: 'Live-Zustand' })),
            h('label', { class: 'full', style: 'display:flex;gap:10px;align-items:flex-start;cursor:pointer', for: 'shl-ov' }, ovChk, h('span', null, h('b', { text: 'Alle Geräte live abfragen, solange dieses Fenster offen ist' }), h('span', { class: 'shl-note', style: 'display:block', text: 'Liste, Filter (Eingeschaltet, Offen …), Suche und Export zeigen dann den aktuellen Zustand aller Gen2+-Geräte – nicht nur des ausgewählten. Es werden höchstens 6 Verbindungen gleichzeitig aufgebaut; beim Schließen des Fensters enden sie.' }))),
            h('div', { class: 'full' }, h('h4', { text: 'Inventar' })),
            h('div', { class: 'full shl-acts' }, h('button', { class: 'shl-btn sm', type: 'button', text: '📥 Inventar importieren', disabled: !canManage(), onclick: () => file.click() }), file,
                h('button', { class: 'shl-btn sm', type: 'button', text: '📤 Inventar exportieren', onclick: exportInv }),
                h('a', { class: 'shl-btn sm', href: HELPER_ZIP, download: HELPER_ZIP, text: '⬇ Helfer-Paket' }),
                h('button', { class: 'shl-btn sm ghost', type: 'button', text: '🧩 Anleitung Helfer', onclick: () => openSetup({}) }),
                h('span', { style: 'flex:1' }),
                h('button', { class: 'shl-btn sm dan', type: 'button', text: '🗑 Inventar leeren', disabled: !canManage(), onclick: clearInv })),
            h('div', { class: 'full shl-note', style: 'margin:0', text: 'Das Inventar ist Teil von „JSON exportieren“ und wird damit gesichert.' }));
    }
    /** Baut eine Reihe von Schaltflächen nur dann neu auf, wenn sich Auswahl oder Reihenfolge ändern – sonst werden nur die Zahlen aktualisiert
     *  (kein Flackern, und ein Klick geht auch bei vielen Live-Meldungen nie verloren). */
    function syncButtons(el, spec, build, upd) {
        const sig = spec.map(x => x.key + (x.on ? '*' : '')).join('|');
        if (el.__sig === sig && el.childNodes.length) {
            const idx = new Map(); el.querySelectorAll('[data-fk]').forEach(b => idx.set(b.getAttribute('data-fk'), b));
            spec.forEach(x => { const b = idx.get(x.key); if (b) upd(b, x); });
            return;
        }
        el.__sig = sig; keepFocus(el, () => { el.replaceChildren(...spec.map(build).filter(Boolean)); });
    }
    function renderFilters(ctx) {
        const win = UI.win; if (!win || !win.ov.isConnected) return;
        ctx = ctx || buildCtx(); renderKpis(ctx); renderChips(ctx); renderNav(ctx); renderList(ctx);
    }
    const pick = () => { UI.sel = null; UI.detSig = ''; };
    // Einmal gezeigte Filter bleiben sichtbar (gedämpft, wenn 0) – so springt die Oberfläche bei Live-Änderungen nicht
    const SEEN = new Set(); const seen = (key, n, sel) => { if (n || sel) SEEN.add(key); return SEEN.has(key); };
    function renderKpis(ctx) {
        const win = UI.win; if (!win) return; ctx = ctx || buildCtx();
        const el = win.box.querySelector('#shl-kpis'); if (!el) return; const m = facet(ctx, 'status'), proj = projectAvailable(), spec = [];
        STATUS.forEach(s => {
            const n = m.get(s[0]) || 0;
            if (s[0] === 'ausgeblendet' && !n && UI.status !== 'ausgeblendet') return;
            if (s[0] === 'unbound' && !proj) return;
            if (s[0] === 'passwort' && !n && UI.status !== s[0]) return;
            spec.push({ key: 'kpi:' + s[0], n: n, on: UI.status === s[0], s: s });
        });
        syncButtons(el, spec,
            x => h('button', { class: 'shl-kpi ' + x.s[3] + (x.n ? '' : ' zero'), type: 'button', 'data-fk': x.key, 'aria-pressed': x.on ? 'true' : 'false', title: x.s[0] ? 'Nur „' + x.s[2] + '“ anzeigen' : 'Alle anzeigen', onclick: () => { UI.status = UI.status === x.s[0] ? '' : x.s[0]; pick(); renderFilters(); renderDetail(); } },
                h('span', { class: 'v' }, x.s[3] === 'ok' ? h('i', { class: 'shl-dot ok' }) : null, String(x.n)), h('span', { class: 't', text: x.s[2] })),
            (b, x) => { const v = b.querySelector('.v'); if (v && v.lastChild) v.lastChild.nodeValue = String(x.n); b.classList.toggle('zero', !x.n); });
    }
    /** Zustands- und Verbindungsfilter: Eingeschaltet, Ausgeschaltet, Offen, Geschlossen … */
    function renderChips(ctx) {
        const win = UI.win; if (!win) return; const el = win.box.querySelector('#shl-fbar'); if (!el) return; ctx = ctx || buildCtx();
        const ms = facet(ctx, 'state'), mc = facet(ctx, 'conn'), spec = [];
        spec.push({ key: 'lbl:state', lbl: 'Zustand' });
        STATE_OPTS.forEach((o, i) => { const n = ms.get(o[0]) || 0; if (i > 3 && !seen('st:' + o[0], n, UI.state === o[0])) return; spec.push({ key: 'st:' + o[0], n: n, on: UI.state === o[0], o: o, g: 'state' }); });
        if (LV()) {
            spec.push({ key: 'sep' }, { key: 'lbl:conn', lbl: 'Verbindung' });
            CONN_OPTS.forEach(o => { const n = mc.get(o[0]) || 0; if (o[0] === 'updating' && !seen('cn:updating', n, UI.conn === o[0])) return; spec.push({ key: 'cn:' + o[0], n: n, on: UI.conn === o[0], o: o, g: 'conn' }); });
        }
        spec.push({ key: 'note' });
        syncButtons(el, spec, x => {
            if (x.lbl) return h('span', { class: 'shl-fl', text: x.lbl });
            if (x.key === 'sep') return h('span', { class: 'shl-fsep', 'aria-hidden': 'true' });
            if (x.key === 'note') return h('span', { class: 'shl-fnote', title: 'Der Zustand kommt live vom Gerät, wo eine Verbindung besteht (Gen2 und neuer). Bei allen anderen gilt der Stand der letzten Suche – in der Liste mit ↺ gekennzeichnet.', text: 'ⓘ live, sonst letzte Suche' });
            return h('button', { class: 'shl-fc' + (x.n ? '' : ' zero'), type: 'button', 'data-fk': x.key, 'aria-pressed': x.on ? 'true' : 'false', title: x.o[3] || '', onclick: () => { UI[x.g] = UI[x.g] === x.o[0] ? '' : x.o[0]; pick(); renderFilters(); renderDetail(); } },
                h('span', { 'aria-hidden': 'true', text: x.o[1] }), h('span', { class: 't', text: x.o[2] }), h('span', { class: 'n', text: String(x.n) }));
        }, (b, x) => { const n = b.querySelector('.n'); if (n) n.textContent = String(x.n); b.classList.toggle('zero', !x.n); });
    }
    /** Linke Spalte: Hersteller, Funktion, Art, Generation, Ort (Etage › Raum), Weitere – jede Gruppe ein- und ausklappbar */
    function renderNav(ctx) {
        const win = UI.win; if (!win) return; const nav = win.box.querySelector('#shl-nav'); if (!nav) return; ctx = ctx || buildCtx();
        const mv = facet(ctx, 'vendor'), mr = facet(ctx, 'role'), mk = facet(ctx, 'kind'), mg = facet(ctx, 'gen'), mp = facet(ctx, 'place'), mf = facet(ctx, 'flag'), spec = [];
        const head = (id, label) => { const col = !!PREFS.collapsed[id]; spec.push({ key: 'h:' + id + (col ? ':c' : ''), hdr: true, id: id, label: label, col: col }); return !col; };
        const item = (key, icon, label, n, on, fn, sub) => spec.push({ key: key, icon: icon, label: label, n: n, on: on, fn: fn, sub: !!sub });
        const set = (g, v, extra) => () => { UI[g] = v; if (extra) extra(); pick(); renderFilters(); renderDetail(); };
        const ids = []; ctx.all.forEach(d => { if (!d.hidden && ids.indexOf(vendorOf(d)) < 0) ids.push(vendorOf(d)); });
        const vs = vendorList().filter(v => ids.indexOf(v.id) >= 0); ids.forEach(id => { if (!vs.some(v => v.id === id)) vs.push(vendorInfo(id)); });
        if (vs.length > 1 || UI.vendor) if (head('vendor', 'Hersteller')) { item('v:', '🌐', 'Alle Hersteller', mv.total, !UI.vendor, set('vendor', '')); vs.forEach(v => item('v:' + v.id, v.icon || '•', v.name, mv.get(v.id) || 0, UI.vendor === v.id, set('vendor', v.id))); }
        if (head('role', 'Funktion')) { item('r:', '▦', 'Alle', mr.total, !UI.role, set('role', '')); item('r:aktor', '🎛', 'Aktoren (schalten)', mr.get('aktor') || 0, UI.role === 'aktor', set('role', 'aktor')); item('r:sensor', '📈', 'Sensoren (messen)', mr.get('sensor') || 0, UI.role === 'sensor', set('role', 'sensor')); }
        if (head('kind', 'Art')) { item('k:', '▦', 'Alle Arten', mk.total, !UI.kind, set('kind', '')); KINDS.forEach(k => { const n = mk.get(k[0]) || 0; if (seen('k:' + k[0], n, UI.kind === k[0])) item('k:' + k[0], k[1], k[2], n, UI.kind === k[0], set('kind', k[0])); }); }
        const gens = ['1', '2', '3', '4', '0'].filter(g => seen('g:' + g, mg.get(g) || 0, UI.gen === g));
        if (gens.length > 1 || UI.gen) if (head('gen', 'Generation')) { item('g:', '▦', 'Alle', mg.total, !UI.gen, set('gen', '')); gens.forEach(g => item('g:' + g, g === '0' ? '❔' : '🔢', GEN_LBL(g), mg.get(g) || 0, UI.gen === g, set('gen', g))); }
        const mi = facet(ctx, 'ipm');
        if (mi.get('static') || mi.get('dhcp') || UI.ipm) if (head('ipm', 'IP-Adresse')) { item('i:', '▦', 'Alle', mi.total, !UI.ipm, set('ipm', '')); IPM.forEach(o => { const n = mi.get(o[0]) || 0; if (seen('i:' + o[0], n, UI.ipm === o[0])) item('i:' + o[0], o[1], o[2], n, UI.ipm === o[0], set('ipm', o[0])); }); }
        if (ctx.bi.floors.size) if (head('place', 'Ort (Grundriss)')) {
            item('p:', '🏠', 'Alle Orte', mp.total, !UI.place, set('place', ''));
            Array.from(ctx.bi.floors.entries()).sort((a, b) => str(a[1]).localeCompare(str(b[1]), 'de')).forEach(([fid, fname]) => {
                const n = mp.get('f:' + fid) || 0; if (seen('p:f:' + fid, n, UI.place === 'f:' + fid)) item('p:f:' + fid, '🏢', fname, n, UI.place === 'f:' + fid, set('place', 'f:' + fid));
                Array.from(ctx.bi.rooms.entries()).filter(e => e[1].floorId === fid).sort((a, b) => str(a[1].name).localeCompare(str(b[1].name), 'de')).forEach(([rid, r]) => {
                    const m = mp.get('r:' + rid) || 0; if (seen('p:r:' + rid, m, UI.place === 'r:' + rid)) item('p:r:' + rid, '🚪', r.name, m, UI.place === 'r:' + rid, set('place', 'r:' + rid), true);
                });
            });
        }
        const flags = FLAG_OPTS.filter(o => seen('f:' + o[0], mf.get(o[0]) || 0, UI.flag === o[0]));
        if (flags.length || UI.flag) if (head('flag', 'Weitere')) { item('f:', '▦', 'Alle', mf.total, !UI.flag, set('flag', '')); flags.forEach(o => item('f:' + o[0], o[1], o[2], mf.get(o[0]) || 0, UI.flag === o[0], set('flag', o[0]))); }
        syncButtons(nav, spec, x => {
            if (x.hdr) return h('button', { class: 'shl-nhb', type: 'button', 'data-fk': x.key, 'aria-expanded': x.col ? 'false' : 'true', title: x.col ? 'Ausklappen' : 'Einklappen', onclick: () => { PREFS.collapsed[x.id] = !x.col; savePrefs(); nav.__sig = ''; renderNav(buildCtx()); } }, h('span', { class: 'arr', 'aria-hidden': 'true', text: x.col ? '▸' : '▾' }), h('span', { text: x.label }));
            return h('button', { class: 'shl-nv' + (x.sub ? ' sub' : '') + (!x.n && !x.on ? ' zero' : ''), type: 'button', 'data-fk': x.key, 'aria-pressed': x.on ? 'true' : 'false', onclick: x.fn }, h('span', { class: 'i', 'aria-hidden': 'true', text: x.icon }), h('span', { class: 'l', text: x.label }), h('span', { class: 'n', text: String(x.n) }));
        }, (b, x) => { const n = b.querySelector('.n'); if (n) n.textContent = String(x.n); if (!x.hdr) b.classList.toggle('zero', !x.n && !x.on); });
    }
    /** soft = nur bei Live-Meldungen: baut die Liste nur dann neu, wenn sich WELCHE Geräte angezeigt werden geändert hat */
    function renderList(ctx, soft) {
        const win = UI.win; if (!win) return;
        const list = win.box.querySelector('#shl-list'), lh = win.box.querySelector('#shl-lh'); if (!list) return;
        ctx = ctx || buildCtx(); const inv = ctx.inv, bound = ctx.bound, items = applyFilter(ctx), multi = new Set(ctx.all.map(vendorOf)).size > 1, total = ctx.all.length;
        const ids = items.map(d => d.id).join('|'); if (soft && list.__ids === ids && list.childNodes.length) return;
        list.__ids = ids;
        const f = filterLabels(ctx);
        lh.replaceChildren(...[h('span', { class: 'grow', text: items.length + (items.length === 1 ? ' Gerät' : ' Geräte') + (f.length ? ' · ' + f.join(' · ') : '') }),
            f.length ? h('button', { class: 'shl-btn sm ghost', type: 'button', text: '✕ Filter zurücksetzen', onclick: () => { resetFilters(); const s = win.box.querySelector('#shl-q'); if (s) s.value = ''; emit(true); } }) : null].filter(Boolean));
        keepFocus(list, () => {
            list.replaceChildren();
            if (!items.length) {
                list.append(h('div', { class: 'shl-empty' }, total
                    ? h('div', null, h('div', { class: 'big', text: '🔎' }), h('p', { text: 'Keine Geräte für diese Auswahl.' }), f.length ? h('div', { class: 'shl-acts', style: 'justify-content:center;margin-top:10px' }, h('button', { class: 'shl-btn sm', type: 'button', text: '✕ Filter zurücksetzen', onclick: () => { resetFilters(); const s = win.box.querySelector('#shl-q'); if (s) s.value = ''; emit(true); } })) : null)
                    : h('div', null, h('div', { class: 'big', text: '📡' }), h('p', { style: 'font-weight:600', text: 'Noch keine Geräte im Inventar.' }), h('p', { class: 'shl-note', text: '„Geräte suchen“ findet Shelly-Geräte im Heimnetz. Geräte anderer Hersteller legen Sie mit „＋ Gerät hinzufügen“ an.' }),
                        h('div', { class: 'shl-acts', style: 'justify-content:center;margin-top:12px' }, h('button', { class: 'shl-btn pri', type: 'button', text: '🔍 Geräte suchen', disabled: !canManage() || running(), onclick: () => runScan() }), h('button', { class: 'shl-btn', type: 'button', text: '＋ Gerät hinzufügen', disabled: !canManage(), onclick: () => openAddDevice() })))));
                return;
            }
            const groups = UI.kind ? [[UI.kind, items]] : KINDS.map(k => [k[0], items.filter(d => kindKey(d) === k[0])]).filter(g => g[1].length);
            groups.forEach(g => {
                const k = KIND[g[0]];
                if (groups.length > 1) list.append(h('div', { class: 'shl-gh', role: 'presentation' }, h('span', { 'aria-hidden': 'true', text: k.icon }), h('span', { text: k.label }), h('span', { class: 'n', text: '· ' + g[1].length })));
                g[1].forEach(d => list.append(deviceRow(d, inv, bound, multi)));
            });
        });
    }
    // Live-Meldungen: Zahlen, Filterlisten und Zustandsanzeige ruhig und gebündelt nachführen (höchstens alle 1,2 s, nie während ein Klick läuft)
    let liveSoftT = 0;
    function liveSoft() {
        if (liveSoftT || !UI.win) return;
        liveSoftT = setTimeout(() => {
            liveSoftT = 0; const w = UI.win; if (!w || !w.ov.isConnected) return;
            if (UI.ptr) { liveSoft(); return; }
            const ctx = buildCtx(); renderKpis(ctx); renderChips(ctx); renderNav(ctx); renderList(ctx, true);
        }, 1200);
    }
    function trackPointer(box) {
        box.addEventListener('pointerdown', () => { UI.ptr = true; }, true);
        const up = () => { UI.ptr = false; }; doc.addEventListener('pointerup', up, true); doc.addEventListener('pointercancel', up, true);
    }
    /** Übersichtsmodus (smarthome.live.js ab 1.4): solange dieses Fenster offen ist, alle Geräte live abfragen */
    function applyOverview() {
        const L = LV(); if (!L || typeof L.setOverview !== 'function') return;
        L.setOverview(!!(((UI.win && UI.win.ov.isConnected && PREFS.overview) || (FW.win && FW.win.ov.isConnected)) && canManage()));
    }
    function deviceRow(d, inv, bound, multi) {
        const k = kindOf(d), vi = vendorInfo(vendorOf(d)), off = d.reachable === false;
        const bs = bound.has(d.id) ? bindings(d.id) : [], fx = functionText(d), rl = roleLabel(deviceRoles(d));
        const second = [(d.modelName || d.model || '–') + (d.gen ? ' · Gen' + d.gen : ''), d.ip || null].filter(Boolean).join(' · ');
        const ls = h('span', { class: 'shl-ls', 'data-id': d.id }); applyLs(ls, d.id, d);
        return h('button', { class: 'shl-dev' + (off ? ' off' : ''), type: 'button', 'data-id': d.id, 'data-fk': 'dev:' + d.id, 'aria-current': UI.sel === d.id ? 'true' : 'false', 'aria-label': displayName(d) + ', ' + k.label + (off ? ', nicht erreichbar' : ', erreichbar') + (d.isNew ? ', neu' : ''),
            onclick: () => { UI.sel = d.id; UI.detSig = ''; Array.from(UI.win.box.querySelectorAll('.shl-dev')).forEach(x => x.setAttribute('aria-current', x.getAttribute('data-id') === d.id ? 'true' : 'false')); renderDetail(); const dt = UI.win.box.querySelector('#shl-detail'); if (dt) { dt.classList.add('show'); const t = dt.querySelector('.shl-tab[aria-selected="true"]'); if (t && global.matchMedia && global.matchMedia('(max-width:1240px)').matches) t.focus(); } } },
            h('span', { class: 'ic', 'aria-hidden': 'true' }, k.icon, h('i', { class: 'shl-dot ' + (off ? 'bad' : (d.isNew ? 'warn' : 'ok')) })),
            h('span', { class: 'tx' },
                h('span', { class: 'l1' }, h('b', { text: displayName(d) }),
                    d.isNew ? h('span', { class: 'shl-badge new', text: 'NEU' }) : null,
                    hasUpdate(d) ? h('span', { class: 'shl-badge upd', title: 'Firmware-Update verfügbar: ' + shortVer(fwOfDev(d).avail), text: '⬆ Update' }) : null,
                    off ? h('span', { class: 'shl-badge off', text: 'nicht erreichbar' }) : null,
                    needsPw(d) ? h('span', { class: 'shl-badge lock', text: '🔒 Passwort' }) : null,
                    d.manual ? h('span', { class: 'shl-badge man', text: 'manuell' }) : null,
                    multi ? h('span', { class: 'shl-badge', text: (vi.icon || '') + ' ' + vi.name }) : null,
                    bs.length ? h('span', { class: 'shl-badge place', title: bs.map(b => b.floor + ' › ' + b.room + ' › ' + b.label).join('\n'), text: '📍 ' + bs[0].room + (bs.length > 1 ? ' +' + (bs.length - 1) : '') }) : null),
                h('span', { class: 'l2', style: 'display:block', text: second }),
                fx ? h('span', { class: 'l2 fx', style: 'display:block', text: fx + (rl ? ' · ' + rl : '') }) : null,
                d.note ? h('span', { class: 'l2', style: 'display:block;font-style:italic', text: d.note }) : null),
            ls, h('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }));
    }
    // ======================================================================
    // Funktion und Rolle (Aktor / Sensor) und Live-Zustand
    // ======================================================================
    const ACT = ['switch', 'light', 'rgb', 'cover'];
    const roleOf = c => ACT.indexOf(c.type) >= 0 ? 'aktor' : 'sensor';
    function deviceRoles(d) {
        const ch = d.channels || [], r = { aktor: false, sensor: false };
        ch.forEach(c => { if (roleOf(c) === 'aktor') { r.aktor = true; if (typeof c.power === 'number') r.sensor = true; } else r.sensor = true; });
        if (!ch.length) { if (['messgeraet', 'sensor', 'eingang'].indexOf(d.kind) >= 0) r.sensor = true; else if (d.kind) r.aktor = true; }
        return r;
    }
    function functionText(d) {
        const ch = d.channels || [], cnt = {}; ch.forEach(c => { cnt[c.type] = (cnt[c.type] || 0) + 1; });
        const L = { switch: 'Schalter', light: 'Dimmer', rgb: 'Farblicht', cover: 'Rollladen', power: 'Leistungsmessung', temp: 'Temperatur', hum: 'Feuchte', input: 'Eingang' };
        const hasOut = ACT.some(t => cnt[t]);
        const parts = ['switch', 'light', 'rgb', 'cover', 'power', 'temp', 'hum', 'input'].filter(t => cnt[t] && !(t === 'input' && (hasOut || cnt.power || cnt.temp))).map(t => (cnt[t] > 1 ? cnt[t] + '× ' : '') + L[t]);
        if (!cnt.power && ch.some(c => ACT.indexOf(c.type) >= 0 && typeof c.power === 'number')) parts.push('Leistungsmessung');
        return parts.join(' + ');
    }
    const roleLabel = r => r.aktor && r.sensor ? 'Aktor + Sensor' : (r.aktor ? 'Aktor' : (r.sensor ? 'Sensor' : ''));
    const LV = () => global.SmartHomeLive || null;
    const liveOf = id => { const L = LV(); return L && typeof L.deviceState === 'function' ? L.deviceState(id) : null; };
    const wtxt = w => nf1.format(w) + ' W';
    /** Kurztext und Farbe für die Liste: der erste Aktor-Kanal, sonst der erste Messwert */
    function liveSummary(ls) {
        if (!ls || ls.state !== 'open' || !ls.channels || !ls.channels.length) return null;
        const a = ls.channels.find(c => c.role === 'aktor') || ls.channels[0];
        if (a.type === 'light') return { cls: a.on ? 'on' : 'off', text: a.on ? (typeof a.brightness === 'number' ? a.brightness + ' %' : 'an') : 'aus' };
        if (a.type === 'switch') return { cls: a.on ? 'on' : 'off', text: (a.on ? 'an' : 'aus') + (typeof a.power === 'number' && a.on ? ' · ' + wtxt(a.power) : '') };
        if (a.type === 'cover') return { cls: a.pos > 0 || a.moving ? 'on' : 'off', text: a.moving ? (a.moving === 'opening' ? '↑ öffnet' : '↓ schließt') : (typeof a.pos === 'number' ? a.pos + ' % offen' : (a.state || '?')) };
        if (a.type === 'temp') return { cls: 'info', text: nf1.format(a.value) + ' °C' };
        if (a.type === 'hum') return { cls: 'info', text: nf1.format(a.value) + ' %' };
        if (a.type === 'power') return { cls: 'info', text: wtxt(a.value) };
        return null;
    }
    /** Kurzzustand in der Liste: live (wenn verbunden), sonst gedämpft mit ↺ der Stand der letzten Suche */
    function applyLs(el, id, d) {
        const s = liveSummary(liveOf(id)); el.title = '';
        if (s) { el.className = 'shl-ls ' + s.cls; el.textContent = s.text; el.hidden = false; return; }
        const sc = d && d.reachable !== false && (d.channels || []).length ? liveSummary({ state: 'open', channels: d.channels.map(c => Object.assign({ role: roleOf(c) }, c, c.type === 'power' && typeof c.power === 'number' ? { value: c.power } : {})) }) : null;
        if (sc) { el.className = 'shl-ls stale'; el.textContent = '↺ ' + sc.text; el.title = 'Stand der letzten Suche (' + ago(d.lastSeen) + ') – keine Live-Verbindung'; el.hidden = false; }
        else { el.className = 'shl-ls'; el.textContent = ''; el.hidden = true; }
    }
    function chanLabel(c) { const base = { switch: 'Schalter', light: 'Licht', rgb: 'Farblicht', cover: 'Rollladen', power: 'Leistung', temp: 'Temperatur', hum: 'Feuchte', input: 'Eingang' }[c.type] || c.type; return (c.name ? c.name : base + (c.idx !== undefined && c.type !== 'temp' && c.type !== 'hum' ? ' ' + (c.idx + 1) : '')); }
    function chanBig(c) {
        switch (c.type) {
            case 'switch': return { t: c.on ? 'AN' : 'AUS', on: !!c.on };
            case 'light': return { t: c.on ? 'AN' + (typeof c.brightness === 'number' ? ' · ' + c.brightness + ' %' : '') : 'AUS', on: !!c.on };
            case 'cover': return { t: c.moving ? (c.moving === 'opening' ? 'öffnet …' : 'schließt …') : (typeof c.pos === 'number' ? c.pos + ' % offen' : (c.state || '?')), on: c.pos > 0 || !!c.moving };
            case 'power': return { t: wtxt(c.value), on: c.value > 5 };
            case 'temp': return { t: nf1.format(c.value) + ' °C', on: false };
            case 'hum': return { t: nf1.format(c.value) + ' %', on: false };
            case 'input': return { t: c.on === true ? 'gedrückt' : 'offen', on: !!c.on };
            default: return { t: '–', on: false };
        }
    }
    const LIVE_WHY = { idle: 'Noch keine Verbindung.', connecting: 'Verbindet …', reconnecting: 'Verbindung verloren – wird neu aufgebaut …', failed: 'Keine Live-Verbindung (Gerät nicht erreichbar oder alle Verbindungsplätze belegt).', auth: 'Das Gerät ist durch ein Passwort geschützt (Live-Zustand dafür noch nicht möglich).', gen1: 'Gen1-Geräte haben keine Live-Schnittstelle im Browser.', other: 'Live-Zustand für andere Hersteller ist im Browser nicht möglich.', missing: 'Gerät nicht im Inventar.', blocked: 'Der Browser blockiert die Verbindung.', inactive: 'Wird gerade nicht abgefragt.' };
    /** Karte „Zustand jetzt“ – aktualisiert sich selbst bei jeder Meldung des Geräts */
    function liveCard(d, manage) {
        const card = h('div', { class: 'shl-card shl-live' }), body = h('div'), head = h('h4', null, 'Zustand jetzt'); card.append(head, body);
        const can = () => { const U = global.KioskUsers; return !U || typeof U.can !== 'function' || U.can('smarthome', 'exec'); };
        function update() {
            const ls = liveOf(d.id), L = LV(); head.querySelector('.r') && head.querySelector('.r').remove(); body.replaceChildren();
            const st = ls ? ls.state : (L ? (vendorOf(d) !== 'shelly' ? 'other' : (Number(d.gen) === 1 ? 'gen1' : 'idle')) : 'none'), live = st === 'open' && ls.channels && ls.channels.length;
            head.append(h('span', { class: 'r' }, h('span', { class: 'shl-chip', title: live ? 'Zuletzt gemeldet ' + new Date(ls.at).toLocaleTimeString('de-DE') : (LIVE_WHY[st] || '') }, h('i', { class: 'shl-dot ' + (live ? 'ok' : (st === 'connecting' || st === 'reconnecting' ? 'warn' : 'idle')) }), live ? 'live' : (st === 'connecting' || st === 'reconnecting' ? 'verbindet …' : 'nicht live'))));
            if (!L) { body.append(h('div', { class: 'shl-note', text: 'Das Modul für den Live-Zustand (smarthome.live.js) ist nicht eingebunden.' })); snapshot(); return; }
            if (!live) { body.append(h('div', { class: 'shl-note', style: 'margin-top:0', text: LIVE_WHY[st] || 'Kein Live-Zustand.' })); snapshot(); return; }
            const grid = h('div', { class: 'shl-tiles' });
            ls.channels.forEach(c => {
                const big = chanBig(c), t = h('div', { class: 'shl-tile' + (big.on ? ' on' : '') + ' ' + c.role }, h('div', { class: 'k' }, h('span', { class: 'shl-badge ' + (c.role === 'aktor' ? 'place' : ''), text: c.role === 'aktor' ? 'Aktor' : 'Sensor' }), h('span', { class: 'n', text: chanLabel(c) })), h('div', { class: 'v', text: big.t }));
                const sub = []; if (typeof c.power === 'number' && c.type !== 'power') sub.push(wtxt(c.power)); if (c.type === 'switch' && c.on && typeof c.power === 'number') sub.push(c.runs ? 'Verbraucher läuft' : 'kein Verbraucher aktiv'); if (typeof c.current === 'number') sub.push(nf1.format(c.current) + ' A'); if (sub.length) t.append(h('div', { class: 'm', text: sub.join(' · ') }));
                if (c.role === 'aktor' && (c.type === 'switch' || c.type === 'light' || c.type === 'cover')) {
                    const run = (m, p) => LV().call(d.id, m, p).catch(e => toast(e.message || 'Fehler'));
                    const acts = h('div', { class: 'a' });
                    if (c.type === 'cover') acts.append(h('button', { class: 'shl-btn sm', type: 'button', disabled: !can(), text: '▲', title: 'Öffnen', onclick: () => run('Cover.Open', { id: c.idx }) }), h('button', { class: 'shl-btn sm', type: 'button', disabled: !can(), text: '■', title: 'Stopp', onclick: () => run('Cover.Stop', { id: c.idx }) }), h('button', { class: 'shl-btn sm', type: 'button', disabled: !can(), text: '▼', title: 'Schließen', onclick: () => run('Cover.Close', { id: c.idx }) }));
                    else acts.append(h('button', { class: 'shl-btn sm ' + (c.on ? '' : 'ok'), type: 'button', disabled: !can(), title: can() ? '' : 'Dafür fehlt das Recht „Befehle an Geräte senden“.', text: c.on ? 'Ausschalten' : 'Einschalten', onclick: () => run(c.type === 'light' ? 'Light.Set' : 'Switch.Set', { id: c.idx, on: !c.on }) }));
                    t.append(acts);
                }
                grid.append(t);
            });
            body.append(grid);
        }
        function snapshot() {
            const ch = d.channels || []; if (!ch.length) return;
            body.append(h('div', { class: 'shl-note', text: 'Letzter bekannter Stand (Suche ' + ago(d.lastSeen) + '):' }), h('div', { class: 'shl-chans' }, ...ch.map(c => h('span', { class: 'shl-chan' }, describeChannel(c)))));
        }
        update(); card.__update = update; return card;
    }
    const liveWatch = { id: null };
    function setWatch(id) { const L = LV(); if (!L || typeof L.watch !== 'function') return; if (liveWatch.id === id) return; if (liveWatch.id) L.unwatch(liveWatch.id); liveWatch.id = id; if (id) L.watch(id); }
    let liveT = 0;
    function onLive() {
        if (liveT) return; liveT = setTimeout(() => {
            liveT = 0; const win = UI.win; if (win && win.ov.isConnected) {
                const inv = loadInv(); Array.from(win.box.querySelectorAll('.shl-ls')).forEach(el => { const id = el.getAttribute('data-id'); applyLs(el, id, inv.devices[id]); });
                const lc = win.box.querySelector('.shl-live'); if (lc && lc.__update) lc.__update();
                renderChrome(); liveSoft();
            }
            learnLive();
            if (SIDE && SIDE.isConnected) renderSidebar();
        }, 300);
    }
    safe(() => { const L = global.SmartHomeLive; if (L && L.on) L.on(onLive); });
    global.addEventListener('load', () => { safe(() => { if (global.SmartHomeLive && global.SmartHomeLive.on) global.SmartHomeLive.on(onLive); }); });

    // ======================================================================
    // Verwaltungsfenster: Details (Übersicht · Befehle · Verwendet in · Verlauf)
    // ======================================================================
    function renderDetail(force) {
        const win = UI.win; if (!win) return;
        const dt = win.box.querySelector('#shl-detail'); if (!dt) return;
        const inv = loadInv(), d = UI.sel ? inv.devices[UI.sel] : null, manage = canManage();
        const bs = d ? bindings(d.id) : [], hints = d ? replacementHints(inv, d) : [];
        // Nur neu bauen, wenn sich etwas Sichtbares geändert hat – und nie mitten in einer Eingabe
        const sig = JSON.stringify([UI.sel, d, manage, bs, hints.map(x => x.id), UI.tab, !!CM(), projectAvailable()]);
        if (!force && sig === UI.detSig) return;
        if (!force && editing(dt) && d && UI.detSig && JSON.parse(UI.detSig)[0] === UI.sel) {
            if (!dt.__defer) { dt.__defer = true; dt.addEventListener('focusout', function f() { setTimeout(() => { if (editing(dt)) return; dt.removeEventListener('focusout', f); dt.__defer = false; UI.detSig = ''; renderDetail(); }, 0); }); }
            return;
        }
        UI.detSig = sig;
        setWatch(d && vendorOf(d) === 'shelly' && Number(d.gen) !== 1 ? d.id : null);
        keepFocus(dt, () => buildDetail(dt, inv, d, manage, bs, hints));
    }
    function buildDetail(dt, inv, d, manage, bs, hints) {
        dt.replaceChildren();
        if (!d) {
            dt.classList.remove('show');
            dt.append(h('div', { class: 'shl-empty', style: 'margin:auto' }, h('div', { class: 'big', text: '👈' }), h('p', { text: 'Ein Gerät in der Liste auswählen.' }), h('p', { class: 'shl-note', text: 'Hier stehen dann Zustand, Befehle, Verwendung im Grundriss und Verlauf.' })));
            return;
        }
        const k = kindOf(d), vi = vendorInfo(vendorOf(d)), off = d.reachable === false, roles = deviceRoles(d), fx = functionText(d);
        const pills = h('div', { class: 'st' },
            h('span', { class: 'shl-chip' }, h('i', { class: 'shl-dot ' + (off ? 'bad' : 'ok') }), off ? 'Nicht erreichbar · zuletzt ' + ago(d.lastSeen) : (d.manual ? 'Von Hand angelegt' : 'Erreichbar · ' + ago(d.lastSeen))),
            roleLabel(roles) ? h('span', { class: 'shl-badge', text: roleLabel(roles) }) : null, d.isNew ? h('span', { class: 'shl-badge new', text: 'NEU' }) : null, needsPw(d) ? h('span', { class: 'shl-badge lock', text: '🔒 Passwort' }) : null, d.hidden ? h('span', { class: 'shl-badge', text: '🙈 ausgeblendet' }) : null);
        dt.append(h('div', { class: 'shl-hero' },
            h('button', { class: 'shl-btn sm ghost shl-back', type: 'button', 'data-fk': 'back', 'aria-label': 'Zurück zur Liste', text: '←', onclick: () => { dt.classList.remove('show'); const r = UI.win.box.querySelector('.shl-dev[data-id="' + d.id + '"]'); if (r) r.focus(); } }),
            h('div', { class: 'ic', 'aria-hidden': 'true', text: k.icon }),
            h('div', { style: 'min-width:0;flex:1' }, h('h3', { text: displayName(d) }), h('div', { class: 'meta', text: vi.name + ' · ' + k.label + (d.kindGuess ? ' (vermutet)' : '') + (d.ip ? ' · ' + d.ip : '') }), fx ? h('div', { class: 'meta', text: fx }) : null, pills),
            d.ip ? h('a', { class: 'shl-btn sm', href: 'http://' + d.ip, target: '_blank', rel: 'noopener noreferrer', title: 'Weboberfläche des Geräts in einem neuen Tab öffnen', text: '↗ Web' }) : null));
        const nCmd = safe(() => CM().setsFor(d).active.reduce((s, a) => s + ((a.set && a.set.cmds) || []).length, 0), 0);
        const tabs = [['info', 'Übersicht', ''], ['cmd', '⌘ Befehle', nCmd ? String(nCmd) : ''], ['used', 'Verwendet in', bs.length ? String(bs.length) : ''], ['log', 'Verlauf', String((d.changes || []).length)]];
        if (!tabs.some(t => t[0] === UI.tab)) UI.tab = 'info';
        const bar = h('div', { class: 'shl-tabs', role: 'tablist', 'aria-label': 'Gerätedetails' }), panes = {}, scroll = h('div', { class: 'shl-dscroll' });
        const select = id => { UI.tab = id; Array.from(bar.children).forEach(b => { const on = b.getAttribute('data-tab') === id; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; }); Object.keys(panes).forEach(p => { panes[p].hidden = p !== id; }); UI.detSig = JSON.stringify(JSON.parse(UI.detSig || '[]').map((v, i) => i === 5 ? id : v)); };
        tabs.forEach((t, i) => {
            bar.append(h('button', { class: 'shl-tab', type: 'button', role: 'tab', id: 'shl-tab-' + t[0], 'data-tab': t[0], 'data-fk': 'tab:' + t[0], 'aria-controls': 'shl-pane-' + t[0], 'aria-selected': UI.tab === t[0] ? 'true' : 'false', tabindex: UI.tab === t[0] ? '0' : '-1', onclick: () => select(t[0]),
                onkeydown: e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length][0]; select(n); bar.querySelector('[data-tab="' + n + '"]').focus(); } } },
                t[1], t[2] ? h('span', { class: 'n', text: t[2] }) : null));
            panes[t[0]] = h('div', { class: 'shl-pane', role: 'tabpanel', id: 'shl-pane-' + t[0], 'aria-labelledby': 'shl-tab-' + t[0], hidden: UI.tab !== t[0] });
            scroll.append(panes[t[0]]);
        });
        dt.append(bar, scroll);
        buildInfo(panes.info, inv, d, manage, bs, hints);
        if (CM()) panes.cmd.append(CM().renderBlock(d.id)); else panes.cmd.append(h('div', { class: 'shl-callout bad' }, h('b', { text: 'Befehlsbibliothek nicht geladen' }), 'Bitte smarthome.commandpacks.js und smarthome.commands.js in smarthome/index.html vor smarthome.shelly.js einbinden.'));
        buildUsed(panes.used, d, manage, bs);
        const tl = h('ol', { class: 'shl-tl' }); (d.changes || []).slice().reverse().forEach(c => tl.append(h('li', null, h('time', { text: fmtDT(c.at) }), c.text)));
        panes.log.append(h('div', { class: 'shl-card' }, h('h4', { text: 'Verlauf' }), (d.changes || []).length ? tl : h('div', { class: 'shl-note', text: 'Noch keine Einträge.' })));
    }
    function buildInfo(pane, inv, d, manage, bs, hints) {
        const now = () => new Date().toISOString();
        const patch = fn => mutate(inv2 => { const x = inv2.devices[d.id]; if (!x) return false; fn(x); });
        pane.append(liveCard(d, manage));
        if (vendorOf(d) === 'shelly' && !d.manual) pane.append(fwCard(d, manage));
        { const nt = netOfDev(d); if (nt && nt.conflict) pane.append(h('div', { class: 'shl-callout' }, h('b', { text: 'Feste IP weicht ab' }), 'Am Gerät ist die feste Adresse ' + nt.ip + ' eingestellt, es ist aber unter ' + nt.current + ' erreichbar. Das passiert z. B. bei einer falsch eingetragenen Adresse oder wenn der Router eine andere vergibt. Bitte am Gerät (Einstellungen → WLAN) prüfen.')); }
        if (d.replacedBy && inv.devices[d.replacedBy]) pane.append(h('div', { class: 'shl-callout info' }, h('b', { text: 'Ersetzt' }), 'Dieses Gerät wurde durch „' + displayName(inv.devices[d.replacedBy]) + '“ ersetzt.', h('div', { class: 'acts' }, h('button', { class: 'shl-btn sm', type: 'button', text: 'Zum neuen Gerät', onclick: () => { UI.sel = d.replacedBy; UI.status = ''; emit(true); } }))));
        if (hints.length) {
            const old = d.reachable === false;
            pane.append(h('div', { class: 'shl-callout' }, h('b', { text: old ? 'Mögliches Ersatzgerät gefunden' : 'Ist das ein Ersatz?' }),
                old ? 'Ein neues Gerät gleicher Art ist aufgetaucht. Übernehmen bedeutet: Das neue Gerät bekommt Name, Notiz, Befehle und Grundriss-Zuordnung von diesem.' : 'Ein gleichartiges Gerät ist nicht mehr erreichbar. Übernehmen bedeutet: Dieses Gerät bekommt dessen Name, Notiz, Befehle und Grundriss-Zuordnung.',
                h('div', { class: 'acts' }, ...hints.slice(0, 4).map(x => h('button', { class: 'shl-btn sm ok', type: 'button', disabled: !manage, title: (x.ip || x.mac || ''), text: (old ? '⇄ Übernehmen durch „' : '⇄ Ersetzt „') + displayName(x) + '“',
                    onclick: () => {
                        const oldId = old ? d.id : x.id, newId = old ? x.id : d.id;
                        if (!global.confirm('„' + displayName(inv.devices[newId]) + '“ ersetzt „' + displayName(inv.devices[oldId]) + '“?\n\nÜbernommen werden: eigener Name, Notiz, Befehls-Zuordnung und alle Grundriss-Zuordnungen.\nDas alte Gerät wird ausgeblendet (unter „Ausgeblendet“ weiter sichtbar).')) return;
                        const r = adoptReplacement(oldId, newId); if (r) { UI.sel = newId; UI.status = ''; UI.detSig = ''; emit(true); toast('Übernommen' + (r.containers ? ' – ' + r.containers + ' Grundriss-Zuordnung(en) umgestellt.' : '.')); }
                    } })))));
        }
        if (d.isNew && !hints.length) pane.append(h('div', { class: 'shl-callout' }, h('b', { text: 'Neu gefunden' }), 'Zuerst gesehen am ' + fmtDT(d.firstSeen) + '.', h('div', { class: 'acts' }, h('button', { class: 'shl-btn sm', type: 'button', disabled: !manage, text: '✔ Als gesehen markieren', onclick: () => patch(x => { x.isNew = false; }) }))));
        if (d.reachable === false && !hints.length && !d.replacedBy) pane.append(h('div', { class: 'shl-callout bad' }, h('b', { text: 'Nicht erreichbar' }), 'Zuletzt gesehen ' + ago(d.lastSeen) + ' (' + fmtDT(d.lastSeen) + '). Alle Angaben bleiben erhalten. Wird das Gerät ausgetauscht, erscheint das neue nach der nächsten Suche als „Neu“ – dann lässt es sich hier mit einem Klick übernehmen.'));
        if (needsPw(d)) pane.append(h('div', { class: 'shl-callout info' }, h('b', { text: 'Passwort nötig' }), 'Das Gerät ist geschützt. Passwort unter „⚙ Einstellungen“ eintragen und erneut suchen, damit Kanäle und Zustand gelesen werden.', h('div', { class: 'acts' }, h('button', { class: 'shl-btn sm', type: 'button', text: 'Passwort eintragen', onclick: () => { UI.showOpt = true; renderChrome(); const p = UI.win.box.querySelector('#shl-pw'); if (p) p.focus(); } }))));
        const nameIn = h('input', { class: 'shl-in', type: 'text', id: 'shl-d-name', 'data-fk': 'd:name', maxlength: '60', value: d.custom || '', placeholder: d.name || d.modelName || 'Eigener Name', disabled: !manage });
        nameIn.addEventListener('change', () => { const v = nameIn.value.trim(); if (v === (d.custom || '')) return; patch(x => { x.custom = v; pushChange(x, now(), v ? 'Eigener Name: ' + v : 'Eigener Name entfernt'); }); });
        nameIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); nameIn.blur(); } });
        const noteIn = h('textarea', { class: 'shl-in', id: 'shl-d-note', 'data-fk': 'd:note', rows: '2', maxlength: '300', placeholder: 'z. B. Einbauort, Gerät dahinter', disabled: !manage }); noteIn.value = d.note || '';
        noteIn.addEventListener('change', () => patch(x => { x.note = noteIn.value.trim(); }));
        pane.append(h('div', { class: 'shl-card' }, h('h4', { text: 'Bezeichnung' }),
            h('div', { class: 'shl-fg' }, h('label', { class: 'shl-lbl', for: 'shl-d-name', text: 'Eigener Name' + (d.name && !d.manual ? ' (am Gerät: ' + d.name + ')' : '') }), nameIn),
            h('div', { class: 'shl-fg' }, h('label', { class: 'shl-lbl', for: 'shl-d-note', text: 'Notiz' }), noteIn)));
        if (CM() && CM().renderSetPanel) pane.append(h('div', { class: 'shl-card' }, h('h4', null, 'Erkannt als & Befehls-Sets'), CM().renderSetPanel(d.id)));
        if (d.manual) {
            const ip = h('input', { class: 'shl-in', type: 'text', id: 'shl-d-ip', 'data-fk': 'd:ip', value: d.ip || '', disabled: !manage, placeholder: '192.168.1.50' }), md = h('input', { class: 'shl-in', type: 'text', id: 'shl-d-md', 'data-fk': 'd:md', value: d.model || '', disabled: !manage, placeholder: 'z. B. Sonoff Basic' });
            const vs = h('select', { class: 'shl-in', id: 'shl-d-vs', 'data-fk': 'd:vs', disabled: !manage }); vendorList().forEach(v => vs.appendChild(h('option', { value: v.id, text: (v.icon || '') + ' ' + v.name }))); vs.value = vendorOf(d);
            const ks = h('select', { class: 'shl-in', id: 'shl-d-ks', 'data-fk': 'd:ks', disabled: !manage }); KINDS.forEach(x => ks.appendChild(h('option', { value: x[0], text: x[1] + ' ' + x[2] }))); ks.value = kindKey(d);
            ip.addEventListener('change', () => { const v = ip.value.trim(); if (v && !validHost(v)) { toast('Das ist keine gültige IP-Adresse bzw. kein gültiger Rechnername.'); ip.value = d.ip || ''; return; } patch(x => { if (x.ip !== v) pushChange(x, now(), 'IP-Adresse: ' + (x.ip || '–') + ' → ' + (v || '–')); x.ip = v; }); });
            md.addEventListener('change', () => patch(x => { x.model = md.value.trim(); x.modelName = x.model; }));
            vs.addEventListener('change', () => patch(x => { x.vendor = vs.value; })); ks.addEventListener('change', () => patch(x => { x.kind = ks.value; x.kindLabel = KIND[ks.value].label; }));
            pane.append(h('div', { class: 'shl-card' }, h('h4', { text: 'Angaben (von Hand)' }),
                h('div', { class: 'shl-g2' }, h('div', { class: 'shl-fg' }, h('label', { class: 'shl-lbl', for: 'shl-d-vs', text: 'Hersteller' }), vs), h('div', { class: 'shl-fg' }, h('label', { class: 'shl-lbl', for: 'shl-d-ks', text: 'Art' }), ks)),
                h('div', { class: 'shl-g2' }, h('div', { class: 'shl-fg' }, h('label', { class: 'shl-lbl', for: 'shl-d-ip', text: 'IP-Adresse / Rechnername' }), ip), h('div', { class: 'shl-fg' }, h('label', { class: 'shl-lbl', for: 'shl-d-md', text: 'Modell / Typ' }), md))));
        } else {
            const kvs = [['Name am Gerät', d.name || '–'], ['Modell', (d.modelName ? d.modelName + ' (' + (d.model || '?') + ')' : (d.model || '–')) + (d.gen ? ' · Gen' + d.gen : '')], ['IP-Adresse', d.ip || '–'], ...netRows(d), ['MAC-Adresse', d.mac || '–'], ['Rechnername', d.hostname || '–'], ['Firmware', d.ver || '–'], ['Zuerst gesehen', fmtDT(d.firstSeen)], ['Zuletzt gesehen', fmtDT(d.lastSeen)], ['Gefunden über', d.via === 'mdns' ? 'Namensdienst (mDNS)' : (d.via === 'sweep' ? 'Adress-Suche' : (d.via || '–'))]];
            pane.append(h('div', { class: 'shl-card' }, h('h4', { text: 'Technik' }), h('dl', { class: 'shl-kv' }, ...[].concat(...kvs.map(r => [h('dt', { text: r[0] }), h('dd', { text: r[1] })])))));
        }
        (d.notes || []).forEach(n => pane.append(h('div', { class: 'shl-callout info', text: n })));
        pane.append(h('div', { class: 'shl-acts', style: 'margin-top:4px' },
            h('button', { class: 'shl-btn sm ghost', type: 'button', disabled: !manage, text: d.hidden ? '👁 Wieder einblenden' : '🙈 Ausblenden', title: 'Ausgeblendete Geräte zählen nicht mit und stehen nur unter „Ausgeblendet“.', onclick: () => patch(x => { x.hidden = !x.hidden; }) }),
            d.reachable === false || d.manual || d.hidden ? h('button', { class: 'shl-btn sm dan', type: 'button', disabled: !manage, text: d.manual ? '🗑 Gerät löschen' : '🗑 Aus Inventar entfernen',
                onclick: () => { if (!global.confirm('„' + displayName(d) + '“ ' + (d.manual ? 'löschen?' : 'aus dem Inventar entfernen? Wird es später wieder gefunden, erscheint es als neu.') + (bs.length ? '\n\nAchtung: Die Zuordnung zu ' + bs.length + ' Container(n) im Grundriss wird ebenfalls gelöst.' : ''))) return; bs.forEach(b => unbind(b.id, d.id)); UI.sel = null; mutate(inv2 => { delete inv2.devices[d.id]; }); } }) : null));
    }
    const chanOptions = d => (d.channels || []).filter(c => ['switch', 'light', 'rgb', 'cover', 'input', 'power'].indexOf(c.type) >= 0);
    /** Reiter „Verwendet in“: Grundriss (Container), Gruppen, Szenen */
    function buildUsed(pane, d, manage, bs) {
        const sec = (title, right) => { const c = h('div', { class: 'shl-card' }, h('h4', null, title, right ? h('span', { class: 'r shl-note', style: 'margin:0', text: right }) : null)); pane.append(c); return c; };
        const card = sec('📍 Grundriss (Container)', bs.length ? bs.length + (bs.length > 1 ? ' Zuordnungen' : ' Zuordnung') : '');
        if (!projectAvailable()) card.append(h('div', { class: 'shl-note', style: 'margin:0', text: 'Kein Editor-Projekt geladen. Im Editor ein Projekt öffnen, um das Gerät einem Container zuzuordnen.' }));
        else {
            const all = containers(), chs = chanOptions(d), power = (d.channels || []).some(c => typeof c.power === 'number' || c.type === 'power');
            bs.forEach(b => {
                const mode = h('select', { class: 'shl-in', 'aria-label': 'Was zeigt der Container?', disabled: !manage || !power }); mode.append(h('option', { value: 'output', text: 'Gerät an / aus (Ausgang)' }), h('option', { value: 'power', text: 'Verbraucher läuft (Leistung)' })); mode.value = b.mode === 'power' ? 'power' : 'output';
                const thr = h('input', { class: 'shl-in', type: 'number', min: '0', max: '5000', step: '1', value: b.thresholdW !== undefined ? String(b.thresholdW) : '5', 'aria-label': 'Schwelle in Watt', disabled: !manage, style: 'max-width:110px' });
                const sync = () => { thr.parentElement.style.display = mode.value === 'power' ? '' : 'none'; };
                const save = () => updateBinding(b.id, d.id, { mode: mode.value, thresholdW: mode.value === 'power' ? Number(thr.value || 5) : undefined });
                mode.addEventListener('change', () => { sync(); save(); }); thr.addEventListener('change', save);
                card.append(h('div', { class: 'shl-bind2' }, h('div', { class: 'top' }, h('span', { 'aria-hidden': 'true', style: 'font-size:18px', text: '📦' }), h('div', { class: 'tx' }, h('b', { text: b.label }), h('small', { text: b.floor + ' › ' + b.room + (b.channel !== undefined ? ' · Kanal ' + (Number(b.channel) + 1) : ' · ganzes Gerät') })),
                    h('button', { class: 'shl-btn sm dan', type: 'button', disabled: !manage, 'aria-label': 'Zuordnung zu ' + b.label + ' in ' + b.room + ' lösen', text: 'Lösen', onclick: () => unbind(b.id, d.id) })),
                    h('div', { class: 'opt' }, h('div', null, h('label', { class: 'shl-lbl', text: 'Zeigt im Grundriss' }), mode), h('div', null, h('label', { class: 'shl-lbl', text: 'Läuft ab (Watt)' }), thr)),
                    power ? null : h('div', { class: 'shl-note', style: 'margin:4px 0 0', text: 'Dieses Gerät meldet keine Leistung – es kann nur an/aus anzeigen.' })));
                sync();
            });
            if (!all.length) card.append(h('div', { class: 'shl-note', style: 'margin:0', text: 'Im Projekt gibt es noch keinen Smart-Device-Container. Im Editor unter „Elemente & Werkzeuge“ einen Container in einen Raum setzen – danach lässt sich das Gerät hier zuordnen.' }));
            else {
                const free = all.filter(x => !bs.some(b => b.id === x.id));
                if (free.length) {
                    if (!bs.length) card.append(h('div', { class: 'shl-note', style: 'margin-top:0', text: 'Ordnen Sie das Gerät einem Container zu. Der Container ist der feste Platz im Haus – fällt das Gerät aus, übernimmt ein Ersatzgerät die Zuordnung mit einem Klick.' }));
                    const sel = h('select', { class: 'shl-in', id: 'shl-bind-c', 'data-fk': 'd:bindc', disabled: !manage }); sel.append(h('option', { value: '', text: '– Container wählen –' }));
                    const byRoom = {}; free.forEach(x => { const g = x.floor + ' › ' + x.room; (byRoom[g] = byRoom[g] || []).push(x); });
                    Object.keys(byRoom).forEach(g => { const og = h('optgroup', { label: g }); byRoom[g].forEach(x => og.append(h('option', { value: x.id, text: x.label + ((x.c.deviceBindings || []).length ? ' (belegt: ' + x.c.deviceBindings.length + ')' : '') }))); sel.append(og); });
                    const ch = h('select', { class: 'shl-in', id: 'shl-bind-ch', 'data-fk': 'd:bindch', disabled: !manage || chs.length < 2 }); ch.append(h('option', { value: '', text: 'Ganzes Gerät' })); chs.forEach(c => ch.append(h('option', { value: String(c.idx), text: 'Kanal ' + (c.idx + 1) + (c.name ? ' – ' + c.name : '') })));
                    const go = h('button', { class: 'shl-btn sm ok', type: 'button', 'data-fk': 'd:bindgo', disabled: true, text: '＋ Zuordnen', onclick: () => { if (!sel.value) return; if (bind(sel.value, d.id, ch.value)) toast('Zugeordnet.'); } });
                    sel.addEventListener('change', () => { go.disabled = !sel.value || !manage; });
                    card.append(h('div', { class: 'shl-bindform' }, h('div', null, h('label', { class: 'shl-lbl', for: 'shl-bind-c', text: 'Container' }), sel), h('div', null, h('label', { class: 'shl-lbl', for: 'shl-bind-ch', text: 'Kanal' }), ch), go));
                }
            }
        }
        sec('👥 Gruppen').append(h('div', { class: 'shl-note', style: 'margin:0', text: 'Noch nicht vorhanden. Gruppen und Szenen verweisen später nur auf Container – nie direkt auf ein Gerät – und erben deshalb jeden Gerätetausch.' }));
        sec('🎬 Szenen').append(h('div', { class: 'shl-note', style: 'margin:0', text: 'Noch nicht vorhanden. Hier erscheinen die Szenen, in denen dieses Gerät (über seine Container) vorkommt.' }));
    }
    // ======================================================================
    // Gerät von Hand anlegen
    // ======================================================================
    const validHost = v => /^(\d{1,3}\.){3}\d{1,3}$/.test(v) ? v.split('.').every(x => Number(x) <= 255) : /^[A-Za-z0-9]([A-Za-z0-9.-]{0,60}[A-Za-z0-9])?$/.test(v);
    function addManual(f) {
        f = f || {}; const now = new Date().toISOString();
        const ip = str(f.ip).trim(); if (ip && !validHost(ip)) return null;
        const id = 'MAN' + Math.random().toString(36).slice(2, 8).toUpperCase() + Date.now().toString(36).slice(-3).toUpperCase();
        const kind = KIND[f.kind] ? f.kind : 'sonstiges', model = str(f.model).trim();
        const rec = { id: id, mac: str(f.mac).replace(/[^0-9a-f]/gi, '').toUpperCase().slice(0, 12), vendor: str(f.vendor) || 'generic', manual: true, name: str(f.name).trim(), custom: '', note: str(f.note).trim(), ip: ip, model: model, modelName: model, kind: kind, kindLabel: KIND[kind].label, summary: '', channels: [], reachable: true, isNew: false, hidden: false, missed: 0, firstSeen: now, lastSeen: null, auth: { enabled: false, ok: true }, notes: [], changes: [{ at: now, text: 'Von Hand angelegt' }] };
        if (!mutate(inv => { inv.devices[id] = rec; })) return null;
        return rec;
    }
    function openAddDevice() {
        if (!canManage()) { toast('Für diesen Benutzer ist das nicht freigegeben.'); return; }
        const d = overlay('shl-setup', 'Gerät hinzufügen', { icon: '＋', sub: 'Für Geräte, die die Suche nicht findet' });
        const vs = h('select', { class: 'shl-in', id: 'shl-a-v' }); vendorList().forEach(v => vs.appendChild(h('option', { value: v.id, text: (v.icon || '') + ' ' + v.name })));
        vs.value = UI.vendor && UI.vendor !== 'shelly' && vendorList().some(v => v.id === UI.vendor) ? UI.vendor : (vendorList().some(v => v.id === 'tasmota') ? 'tasmota' : vs.value);
        const nm = h('input', { class: 'shl-in', id: 'shl-a-n', type: 'text', maxlength: '60', placeholder: 'z. B. Stehlampe Büro' }), ip = h('input', { class: 'shl-in', id: 'shl-a-ip', type: 'text', placeholder: '192.168.1.50', inputmode: 'decimal' }), md = h('input', { class: 'shl-in', id: 'shl-a-m', type: 'text', placeholder: 'z. B. Sonoff Basic R3' });
        const ks = h('select', { class: 'shl-in', id: 'shl-a-k' }); KINDS.forEach(x => ks.appendChild(h('option', { value: x[0], text: x[1] + ' ' + x[2] }))); ks.value = UI.kind || 'steckdose';
        const nt = h('input', { class: 'shl-in', id: 'shl-a-nt', type: 'text', maxlength: '300', placeholder: 'optional' }), err = h('div', { class: 'shl-note', role: 'alert', style: 'color:#ffb3b3;min-height:18px;opacity:1' });
        const save = () => {
            if (!nm.value.trim()) { err.textContent = 'Bitte einen Namen eingeben.'; nm.focus(); return; }
            if (!ip.value.trim()) { err.textContent = 'Bitte die IP-Adresse (bei Hue-Bridge/FRITZ!Box deren Adresse) eingeben.'; ip.focus(); return; }
            if (!validHost(ip.value.trim())) { err.textContent = 'Das ist keine gültige IP-Adresse bzw. kein gültiger Rechnername.'; ip.focus(); return; }
            const rec = addManual({ vendor: vs.value, name: nm.value, ip: ip.value, model: md.value, kind: ks.value, note: nt.value });
            if (!rec) { err.textContent = 'Das Gerät konnte nicht gespeichert werden.'; return; }
            d.close(); UI.vendor = ''; UI.kind = ''; UI.status = ''; UI.role = ''; UI.q = ''; UI.sel = rec.id; UI.tab = 'cmd'; toast('Gerät angelegt – rechts stehen die passenden Befehle.'); openWindow(null, {});
        };
        const fg = (id, label, el) => h('div', { class: 'shl-fg' }, h('label', { class: 'shl-lbl', for: id, text: label }), el);
        d.box.append(h('div', { class: 'shl-form' }, h('p', { class: 'shl-note', style: 'margin-top:0', text: 'Für Tasmota, WLED, Hue, ESPHome, Sonoff, FRITZ!DECT, Home Assistant … Der Hersteller bestimmt, welche Befehle das Gerät bekommt.' }),
            fg('shl-a-v', 'Hersteller', vs), h('div', { class: 'shl-g2' }, fg('shl-a-n', 'Name', nm), fg('shl-a-ip', 'IP-Adresse / Rechnername', ip)), h('div', { class: 'shl-g2' }, fg('shl-a-m', 'Modell / Typ (optional)', md), fg('shl-a-k', 'Art', ks)), fg('shl-a-nt', 'Notiz', nt), err),
            h('div', { class: 'shl-foot', style: 'justify-content:flex-end' }, h('button', { class: 'shl-btn ghost', type: 'button', text: 'Abbrechen', onclick: d.close }), h('button', { class: 'shl-btn pri', type: 'button', id: 'shl-add-save', text: 'Gerät anlegen', onclick: save })));
        [nm, ip, md, nt].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } })); setTimeout(() => nm.focus(), 30);
    }

        // ======================================================================
    // Firmware-Update: einzeln (Karte im Gerät) und für viele Geräte (Fenster „Firmware-Updates“)
    //   Der Aufruf läuft über die Live-Verbindung (Gen2+, ohne Helfer) oder über den Shelly-Helfer (Gen1 und Gen2+ ohne Live-Verbindung).
    //   Angefordert wird immer die STABILE Firmware vom Shelly-Update-Server (Gen2+: Shelly.Update {stage:"stable"}, Gen1: /ota?update=true) – nie Beta, nie eine Datei.
    // ======================================================================
    const minText = ms => ms >= 60000 ? Math.round(ms / 60000) + ' Min.' : Math.round(ms / 1000) + ' Sek.';
    const FWC = { pollMs: 3000, maxMs: 480000, backMs: 180000, verifyMs: 20000, checkRetries: 1, retryMs: 2000, gen1WaitMs: 2500 };
    const FW = { jobs: new Map(), running: false, stop: false, halt: null, rest: [], win: null, opts: { conc: 2, pauseFirst: true }, sel: new Set(), q: '', filter: 'all', checking: null, sig: '' };
    const canExec = () => { const U = global.KioskUsers; return canManage() && (!U || typeof U.can !== 'function' || U.can('smarthome', 'exec')); };
    const isGen2 = d => Number(d.gen) >= 2;
    const fwEligible = d => vendorOf(d) === 'shelly' && !d.hidden && !d.manual && d.reachable !== false;
    const liveOpen = d => { const ls = liveDev(d.id); return !!(ls && ls.state === 'open'); };
    const errText = r => (r && (r.message || r.hint)) || (r && r.status ? 'Antwort ' + r.status : 'keine Antwort');
    /** Einzelne Anfrage über den Shelly-Helfer an ein Gerät */
    function devExec(d, req) {
        const r = { proto: 'http', method: req.method || 'GET', url: 'http://' + hostOnly(d.ip) + req.path, headers: {}, timeoutMs: req.timeoutMs || 10000, password: OPTS.password, user: 'admin' };
        if (req.body !== undefined) { r.body = req.body; r.bodyType = 'json'; }
        if (config.devicePort) r.devicePort = config.devicePort;                                  // nur für automatische Tests
        return execRequest(r, req.quiet);
    }
    /** Fragt beim Gerät nach einem Update (löst die Prüfung beim Shelly-Server aus). → { ok, avail, beta, empty, message } */
    async function fwCheck(d) {
        const L = LV();
        if (isGen2(d)) {
            let res = null;
            for (let i = 0; i <= FWC.checkRetries; i++) {
                try {
                    if (liveOpen(d) && L && typeof L.call === 'function') res = await L.call(d.id, 'Shelly.CheckForUpdate', {});
                    else { const r = await devExec(d, { path: '/rpc/Shelly.CheckForUpdate', timeoutMs: 20000 }); if (!r.ok || r.status >= 300) return { ok: false, message: errText(r) }; res = r.json || {}; }
                } catch (e) { return { ok: false, message: (e && e.message) || 'Fehler' }; }
                if (res && (res.stable || res.beta)) break;
                if (i < FWC.checkRetries) await sleep(FWC.retryMs);                                // leere Antwort: die Prüfung beim Shelly-Server kann gescheitert sein → noch einmal
            }
            const st = res && res.stable ? str(res.stable.version) : '', bt = res && res.beta ? str(res.beta.version) : '';
            return { ok: true, avail: st, beta: bt, empty: !st && !bt };
        }
        const a = await devExec(d, { path: '/ota/check', timeoutMs: 15000 }); if (!a.ok || a.status >= 300) return { ok: false, message: errText(a) };
        await sleep(FWC.gen1WaitMs);
        const b = await devExec(d, { path: '/ota', timeoutMs: 10000 }); if (!b.ok || !b.json) return { ok: false, message: errText(b) };
        return { ok: true, avail: b.json.has_update ? str(b.json.new_version) : '', beta: '', empty: false };
    }
    /** Speichert Prüfergebnisse im Inventar (mehrere Geräte in EINEM Schreibvorgang). results: [{ id, avail, beta }] */
    function fwStore(results) {
        const now = new Date().toISOString();
        mutate(inv => { results.forEach(r => { const d = inv.devices[r.id]; if (!d) return; d.fw = { avail: r.avail || '', beta: r.beta || '', at: now, chk: now }; if (!r.avail && Array.isArray(d.notes)) d.notes = d.notes.filter(n => !/Firmware-Update verf/i.test(n)); }); });
    }
    async function fwStart(d) {
        const L = LV();
        if (isGen2(d)) {
            if (liveOpen(d) && L && typeof L.call === 'function') { try { await L.call(d.id, 'Shelly.Update', { stage: 'stable' }); return { ok: true }; } catch (e) { return { ok: false, message: (e && e.message) || 'Fehler' }; } }
            const r = await devExec(d, { method: 'POST', path: '/rpc/Shelly.Update', body: JSON.stringify({ stage: 'stable' }), timeoutMs: 20000 });
            return r.ok && r.status < 300 ? { ok: true } : { ok: false, message: errText(r) };
        }
        const r = await devExec(d, { path: '/ota?update=true', timeoutMs: 20000 });
        return r.ok && r.status < 300 ? { ok: true } : { ok: false, message: errText(r) };
    }
    let fwT = 0;
    function fwEmit() { if (fwT) return; fwT = setTimeout(() => { fwT = 0; doc.querySelectorAll('.shl-fwcard').forEach(el => { if (el.__update) el.__update(); }); fwRows(); }, 120); }
    function fwSet(id, o) { FW.jobs.set(id, Object.assign(FW.jobs.get(id) || {}, o)); fwEmit(); }
    /** Beobachtet ein gestartetes Update bis die neue Version gemeldet wird (Live-Verbindung, sonst über den Helfer). */
    async function fwWatch(d, J) {
        const L = LV(), t0 = Date.now(); let sawDown = false, downAt = 0;
        for (;;) {
            if (Date.now() - t0 > FWC.maxMs) return { ok: false, message: 'Nach ' + minText(FWC.maxMs) + ' wurde noch keine neue Version gemeldet. Bitte später am Gerät prüfen.' };
            await sleep(FWC.pollMs);
            if (J.viaLive && L && typeof L.deviceState === 'function') {                                // die Live-Verbindung bestand beim Start: sie meldet Fortschritt und Neustart
                const ls = L.deviceState(d.id);
                if (ls && ls.otaErr && ls.otaErr > J.t0) return { ok: false, message: 'Das Gerät meldet: Update fehlgeschlagen.' };
                if (ls && ls.ota) fwSet(d.id, ls.ota === 'restarting' ? { state: 'boot', text: 'Neustart …', pct: 100 } : { state: 'run', text: 'Update läuft' + (typeof ls.otaPct === 'number' ? ' (' + Math.round(ls.otaPct) + ' %)' : ''), pct: ls.otaPct });
                if (!ls || ls.state !== 'open') {
                    if (!sawDown) { sawDown = true; downAt = Date.now(); }
                    if (!ls || !ls.ota) fwSet(d.id, { state: 'boot', text: 'Gerät startet neu …' });
                    if (Date.now() - downAt > FWC.backMs) return { ok: false, message: 'Das Gerät meldet sich nach dem Update nicht zurück (nach ' + minText(FWC.backMs) + '). Bitte am Gerät prüfen.' };
                    continue;
                }
                const ver = ls.info && ls.info.ver;
                if (ver && ver !== J.ver0) return { ok: true, ver: ver };
                if (ver && sawDown && Date.now() - downAt > FWC.verifyMs) return { ok: false, message: 'Das Gerät ist neu gestartet, meldet aber weiter die alte Version (' + shortVer(ver) + ').' };
                continue;
            }
            const r = await devExec(d, { path: isGen2(d) ? '/rpc/Shelly.GetDeviceInfo' : '/shelly', timeoutMs: 4000, quiet: true });     // ohne Live-Verbindung: über den Helfer nachfragen (ohne bei jeder Abfrage die Einrichtungs-Anleitung zu öffnen)
            if (r && r.error === 'busy') continue;                                                      // der Helfer ist kurz ausgelastet: keine Aussage über das Gerät
            if (r && (r.error === 'helper-missing' || r.error === 'helper-lost')) return { ok: false, message: 'Der Shelly-Helfer ist nicht mehr erreichbar. Das Update läuft am Gerät weiter – bitte später prüfen (Helfer wieder starten, dann „Nach Update suchen“).' };
            if (r.ok && r.status < 300 && r.json) {
                const ver = str(isGen2(d) ? r.json.ver : r.json.fw);
                if (ver && ver !== J.ver0) return { ok: true, ver: ver };
                if (sawDown) { fwSet(d.id, { state: 'verify', text: 'Gerät wieder da – Version wird geprüft …' }); if (Date.now() - downAt > FWC.verifyMs) return { ok: false, message: 'Das Gerät ist wieder erreichbar, meldet aber weiter die alte Version.' }; }
                else fwSet(d.id, { state: 'run', text: 'Update läuft …' });
            } else {
                if (!sawDown) { sawDown = true; downAt = Date.now(); }
                fwSet(d.id, { state: 'boot', text: 'Gerät startet neu …' });
                if (Date.now() - downAt > FWC.backMs) return { ok: false, message: 'Das Gerät meldet sich nach dem Update nicht zurück (nach ' + minText(FWC.backMs) + '). Bitte am Gerät prüfen.' };
            }
        }
    }
    /** Ein Gerät aktualisieren: senden → beobachten → Inventar nachführen → auf weiteres Update prüfen. */
    async function fwOne(id) {
        const d = loadInv().devices[id]; if (!d) return false;
        const f = fwOfDev(d); fwSet(id, { state: 'send', text: 'Befehl wird gesendet …', ver0: f.ver, target: f.avail, t0: Date.now(), pct: null, more: '', ver1: '', viaLive: isGen2(d) && liveOpen(d) });
        const s = await fwStart(d);
        if (!s.ok) { fwSet(id, { state: 'fail', text: 'Nicht gestartet: ' + s.message }); return false; }
        fwSet(id, { state: 'run', text: 'Update gestartet – wartet auf das Gerät …' });
        const w = await fwWatch(d, FW.jobs.get(id));
        if (!w.ok) { fwSet(id, { state: 'fail', text: w.message }); return false; }
        const now = new Date().toISOString();
        mutate(inv => { const x = inv.devices[id]; if (!x) return false; pushChange(x, now, 'Firmware: ' + (f.ver || '?') + ' → ' + w.ver + ' (Update über die Geräteverwaltung)'); x.ver = w.ver; x.fw = { avail: '', beta: '', at: now, chk: now }; if (Array.isArray(x.notes)) x.notes = x.notes.filter(n => !/Firmware-Update verf/i.test(n)); });
        fwSet(id, { state: 'ok', text: 'Fertig: ' + shortVer(w.ver), ver1: w.ver });
        try { const c = await fwCheck(Object.assign({}, d, { ver: w.ver })); if (c.ok) { fwStore([{ id: id, avail: c.avail, beta: c.beta }]); if (c.avail) fwSet(id, { more: c.avail, text: 'Fertig: ' + shortVer(w.ver) + ' – ein weiteres Update steht bereit (' + shortVer(c.avail) + ')' }); } } catch (e) { /* ignore */ }
        return true;
    }
    function fwReachableAfter(id) { const d = loadInv().devices[id]; return !d || !isGen2(d) || liveOpen(d); }       // Gen1: Erfolg heißt schon „über den Helfer erreichbar“
    /** Mehrere Geräte nacheinander (höchstens conc gleichzeitig). pauseFirst: erst das erste Gerät, prüfen, ob es danach noch erreichbar ist, dann der Rest. */
    async function fwRunBatch(ids, o) {
        o = Object.assign({ conc: FW.opts.conc, pauseFirst: false }, o || {});
        if (FW.running) { toast('Es läuft bereits ein Update-Lauf.'); return false; }
        if (!canExec()) { toast('Dafür fehlt das Recht „Befehle an Geräte senden“.'); return false; }
        FW.running = true; FW.stop = false; FW.halt = null; FW.rest = [];
        FW.jobs.clear();                                                                         // „letzter Lauf“: Ergebnisse früherer Läufe verschwinden
        ids.forEach(id => FW.jobs.set(id, { state: 'wait', text: 'wartet', pct: null })); fwEmit();
        const queue = ids.slice();
        try {
            if (o.pauseFirst && queue.length > 1) {
                const first = queue.shift(), ok = await fwOne(first);
                if (!ok || !fwReachableAfter(first)) {
                    const jf = FW.jobs.get(first), back = jf && /nicht zurück/.test(jf.text || '');
                    FW.halt = { id: first, msg: ok ? 'Das erste Gerät ist nach dem Update nicht mehr wie gewohnt erreichbar. Bitte prüfen, bevor weitere folgen.' : 'Das erste Update ist fehlgeschlagen – die übrigen Geräte wurden nicht gestartet.' + (back ? ' Hinweis: Shelly nennt für Firmware 1.8 und neuer eine verschärfte https-Pflicht. Prüfen Sie, ob das Gerät noch über seine Weboberfläche (http://<IP-Adresse>) erreichbar ist, bevor Sie fortfahren.' : '') };
                    queue.forEach(id => fwSet(id, { state: 'stopped', text: 'angehalten (Sicherheitsstopp)' })); FW.rest = queue.slice(); return false;
                }
            }
            const worker = async () => { while (queue.length && !FW.stop) { await fwOne(queue.shift()); } };
            await Promise.all(Array.from({ length: Math.max(1, Math.min(4, Number(o.conc) || 1, queue.length || 1)) }, worker));
            if (FW.stop) queue.forEach(id => fwSet(id, { state: 'stopped', text: 'nicht gestartet (gestoppt)' }));
        } finally { FW.running = false; fwEmit(); }
        return true;
    }
    const fwResume = () => { const ids = FW.rest.slice(); FW.halt = null; FW.rest = []; if (ids.length) fwRunBatch(ids, { pauseFirst: false }); else fwEmit(); };
    const JOBICON = { wait: '⏳', send: '📤', run: '⬆', boot: '🔄', verify: '🔎', ok: '✅', fail: '❌', stopped: '⏸' };
    const isBusy = j => !!j && (j.state === 'wait' || j.state === 'send' || j.state === 'run' || j.state === 'boot' || j.state === 'verify');
    /** Rückfrage vor dem Start (eigenes Fenster, damit der Text lesbar bleibt) → Promise<boolean> */
    function fwConfirm(title, intro, items, okText) {
        return new Promise(resolve => {
            let done = false; const fin = v => { if (done) return; done = true; resolve(v); };
            const d = overlay('shl-setup', title, { icon: '⬆', sub: 'Bitte kurz lesen' });
            d.st.onClose = () => fin(false);
            const ok = h('button', { class: 'shl-btn pri', type: 'button', id: 'shl-fw-ok', text: okText || '⬆ Update starten', onclick: () => { fin(true); d.close(); } });
            d.box.append(h('div', { class: 'shl-form' }, h('p', { style: 'margin:0 0 8px;font-size:14px;line-height:1.5', text: intro }), h('ul', { style: 'margin:0 0 6px;padding-left:20px;font-size:13px;line-height:1.55;opacity:.9' }, ...items.map(t => h('li', { text: t })))),
                h('div', { class: 'shl-foot', style: 'justify-content:flex-end' }, h('button', { class: 'shl-btn ghost', type: 'button', text: 'Abbrechen', onclick: () => { fin(false); d.close(); } }), ok));
            setTimeout(() => { try { ok.focus(); } catch (e) { /* ignore */ } }, 30);
        });
    }
    const FW_RULES = ['Das Gerät lädt die Firmware selbst vom Shelly-Server (Internet am Gerät nötig) und startet danach neu. Das dauert meist 1 bis 3 Minuten.', 'Währenddessen lässt es sich nicht schalten (Licht, Steckdosen, Rollläden).', 'Die Stromversorgung darf währenddessen nicht getrennt werden.', 'Es wird die stabile Firmware installiert, keine Beta.'];
    async function fwUpdateOne(d) {
        const f = fwOfDev(d);
        if (!f.avail) { toast('Für dieses Gerät ist kein Update bekannt. Erst „Nach Update suchen“.'); return; }
        const ok = await fwConfirm('Firmware aktualisieren', '„' + displayName(d) + '“ (' + (d.modelName || d.model || '?') + ') von ' + shortVer(f.ver) + ' auf ' + shortVer(f.avail) + ' aktualisieren?', FW_RULES.concat(isGen2(d) && liveOpen(d) ? [] : ['Der Befehl wird über den Shelly-Helfer gesendet (er muss laufen).']));
        if (ok) fwRunBatch([d.id], { conc: 1, pauseFirst: false });
    }
    /** Karte „Firmware“ im Gerät (Reiter Übersicht) */
    function fwCard(d, manage) {
        const card = h('div', { class: 'shl-card shl-fwcard' }), head = h('h4', null, '⬆ Firmware'), body = h('div'); card.append(head, body);
        let checking = false;
        function update() {
            const cur = loadInv().devices[d.id] || d, f = fwOfDev(cur), J = FW.jobs.get(d.id), busy = isBusy(J) || FW.running && !!J && J.state === 'wait', can = canExec();
            body.replaceChildren();
            body.append(h('dl', { class: 'shl-kv' }, h('dt', { text: 'Installiert' }), h('dd', { text: f.ver ? shortVer(f.ver) : '–' }),
                h('dt', { text: 'Verfügbar' }), h('dd', null, f.avail ? h('b', { style: 'color:#3ddc84', text: shortVer(f.avail) }) : (f.known ? 'kein Update bekannt' : 'noch nicht geprüft')),
                h('dt', { text: 'Stand' }), h('dd', { text: f.src === 'live' ? 'live vom Gerät' : (f.src === 'scan' ? 'letzte Suche bzw. Prüfung (' + ago(f.at) + ')' : '–') })));
            if (J && J.state !== 'wait') {
                body.append(h('div', { class: 'shl-fwj ' + J.state, role: 'status' }, h('span', { 'aria-hidden': 'true', text: JOBICON[J.state] || '' }), h('span', { text: J.text || '' })));
                if (typeof J.pct === 'number' && (J.state === 'run' || J.state === 'boot')) body.append(h('div', { class: 'shl-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(J.pct)) }, h('i', { style: 'width:' + Math.max(3, J.pct) + '%' })));
            }
            const bCheck = h('button', { class: 'shl-btn sm', type: 'button', 'data-fk': 'fw:check', disabled: !manage || !can || checking || busy || cur.reachable === false, text: checking ? '… prüfe' : '🔍 Nach Update suchen', title: !can ? 'Dafür fehlt das Recht „Befehle an Geräte senden“.' : 'Fragt das Gerät nach einem Update (das Gerät prüft beim Shelly-Server)',
                onclick: async () => { checking = true; update(); const r = await fwCheck(cur); checking = false; if (r.ok) { fwStore([{ id: d.id, avail: r.avail, beta: r.beta }]); toast(r.avail ? 'Update verfügbar: ' + shortVer(r.avail) : (r.empty ? 'Kein Update gemeldet – die Firmware ist vermutlich aktuell. (Antwortet das Gerät nur leer, kann auch die Prüfung beim Shelly-Server gescheitert sein: im Zweifel noch einmal prüfen.)' : 'Die Firmware ist aktuell.')); } else { toast('Prüfung nicht möglich: ' + r.message); update(); } } });
            const why = !can ? 'Dafür fehlt das Recht „Befehle an Geräte senden“.' : (!f.avail ? 'Erst nach einem Update suchen – es ist keines bekannt.' : (cur.reachable === false ? 'Das Gerät ist nicht erreichbar.' : (busy ? 'Es läuft schon ein Update.' : '')));
            const bUp = h('button', { class: 'shl-btn sm ok', type: 'button', 'data-fk': 'fw:update', disabled: !!why, title: why || 'Installiert die stabile Firmware ' + shortVer(f.avail), text: '⬆ Jetzt aktualisieren', onclick: () => fwUpdateOne(cur) });
            body.append(h('div', { class: 'shl-acts', style: 'margin-top:10px' }, bCheck, bUp));
            if (J && J.more) body.append(h('div', { class: 'shl-note', text: 'Ältere Geräte brauchen manchmal Zwischenschritte – es steht bereits die nächste Version bereit.' }));
        }
        update(); card.__update = update; return card;
    }
    // ---------- Sammel-Fenster
    const nameSort = (a, b) => displayName(a).localeCompare(displayName(b), 'de');
    function fwDevices() { return devicesList(loadInv()).filter(fwEligible).sort((a, b) => (hasUpdate(b) ? 1 : 0) - (hasUpdate(a) ? 1 : 0) || nameSort(a, b)); }
    function fwVisible() { const q = FW.q.trim().toLowerCase(); return fwDevices().filter(d => (FW.filter === 'all' || (FW.filter === 'upd' ? hasUpdate(d) : !hasUpdate(d))) && (!q || (displayName(d) + ' ' + str(d.ip) + ' ' + str(d.modelName || d.model) + ' ' + str(d.ver)).toLowerCase().indexOf(q) >= 0)); }
    function fwCell(d, k) {
        const f = fwOfDev(d), J = FW.jobs.get(d.id);
        if (k === 'ver') return shortVer(f.ver) || '–';
        if (k === 'avail') return f.avail ? shortVer(f.avail) : (f.known ? '–' : 'nicht geprüft');
        return J ? (JOBICON[J.state] || '') + ' ' + (J.text || '') : (f.avail ? 'bereit' : '');
    }
    /** Zeilen der Tabelle: neu aufbauen nur, wenn sich die Liste ändert – sonst nur Zellen und Häkchen nachführen (kein Flackern, Klicks gehen nicht verloren). */
    function fwRows(force) {
        const w = FW.win; if (!w || !w.ov.isConnected) return;
        const list = w.box.querySelector('#shl-fwtb'); if (!list) return;
        const devs = fwVisible(), sig = devs.map(d => d.id).join('|') + '#' + FW.filter + '#' + FW.q;
        if (force || sig !== FW.sig || !list.childNodes.length) {
            FW.sig = sig; list.replaceChildren();
            if (!devs.length) list.append(h('tr', null, h('td', { colspan: '6', class: 'shl-empty', text: FW.q || FW.filter !== 'all' ? 'Keine Geräte für diese Auswahl.' : 'Keine Shelly-Geräte im Inventar.' })));
            devs.forEach(d => {
                const f = fwOfDev(d), cb = h('input', { type: 'checkbox', 'aria-label': 'Gerät auswählen: ' + displayName(d), 'data-id': d.id });
                cb.addEventListener('change', () => { if (cb.checked) FW.sel.add(d.id); else FW.sel.delete(d.id); fwFoot(); });
                list.append(h('tr', { 'data-id': d.id }, h('td', { class: 'c' }, cb), h('td', null, h('b', { text: displayName(d) }), h('small', { text: ' ' + hostOnly(d.ip) + (isGen2(d) ? '' : ' · Gen1') })), h('td', { class: 'm', text: (d.modelName || d.model || '–') + (d.gen ? ' · Gen' + d.gen : '') }), h('td', { class: 'v', 'data-k': 'ver', text: fwCell(d, 'ver') }), h('td', { class: 'v a', 'data-k': 'avail', text: fwCell(d, 'avail') }), h('td', { class: 'st', 'data-k': 'st', text: fwCell(d, 'st') })));
            });
        }
        list.querySelectorAll('tr[data-id]').forEach(tr => {
            const d = loadInv().devices[tr.getAttribute('data-id')]; if (!d) return; const J = FW.jobs.get(d.id), f = fwOfDev(d), cb = tr.querySelector('input');
            ['ver', 'avail', 'st'].forEach(k => { const c = tr.querySelector('[data-k="' + k + '"]'), t = fwCell(d, k); if (c && c.textContent !== t) c.textContent = t; });
            tr.className = J ? 'j-' + J.state : (f.avail ? 'upd' : '');
            if (cb) { cb.disabled = !f.avail || isBusy(J) || FW.running; cb.checked = FW.sel.has(d.id) && !!f.avail; if (!f.avail) FW.sel.delete(d.id); }
        });
        fwFoot();
    }
    function fwFoot() {
        const w = FW.win; if (!w || !w.ov.isConnected) return; const devs = fwDevices(), nUp = devs.filter(hasUpdate).length, nSel = devs.filter(d => FW.sel.has(d.id) && hasUpdate(d)).length;
        const jobs = Array.from(FW.jobs.values()), done = jobs.filter(j => j.state === 'ok' || j.state === 'fail' || j.state === 'stopped').length, ok = jobs.filter(j => j.state === 'ok').length, bad = jobs.filter(j => j.state === 'fail').length;
        const sum = w.box.querySelector('#shl-fwsum'), go = w.box.querySelector('#shl-fwgo'), stop = w.box.querySelector('#shl-fwstop'), ban = w.box.querySelector('#shl-fwban'), chk = w.box.querySelector('#shl-fwchk');
        if (sum) sum.textContent = devs.length + ' Geräte · ' + nUp + ' mit Update · ' + nSel + ' ausgewählt' + (FW.running ? ' · läuft: ' + done + ' von ' + jobs.length + ' fertig' : (jobs.length ? ' · letzter Lauf: ' + ok + ' erfolgreich' + (bad ? ', ' + bad + ' fehlgeschlagen' : '') : ''));
        if (go) { go.disabled = !nSel || FW.running || !canExec(); go.textContent = '⬆ ' + nSel + ' Gerät' + (nSel === 1 ? '' : 'e') + ' aktualisieren'; go.title = !canExec() ? 'Dafür fehlt das Recht „Befehle an Geräte senden“.' : (!nSel ? 'Erst Geräte mit Update auswählen.' : ''); }
        if (stop) stop.hidden = !FW.running;
        if (chk) { chk.disabled = FW.running || !!FW.checking || !canExec(); chk.title = canExec() ? 'Fragt jedes Gerät nach einem Update' : 'Dafür fehlt das Recht „Befehle an Geräte senden“.'; chk.textContent = FW.checking ? '… prüfe ' + FW.checking + ' von ' + FW.checkTotal : '🔍 Alle prüfen'; }
        if (ban) { ban.replaceChildren(); ban.hidden = !FW.halt; if (FW.halt) ban.append(h('div', { class: 'shl-callout bad', role: 'alert' }, h('b', { text: 'Sicherheitsstopp' }), FW.halt.msg, h('div', { class: 'acts' }, FW.rest.length ? h('button', { class: 'shl-btn sm', type: 'button', text: 'Trotzdem fortfahren (' + FW.rest.length + ' Geräte)', onclick: fwResume }) : null, h('button', { class: 'shl-btn sm ghost', type: 'button', text: 'Verstanden', onclick: () => { FW.halt = null; FW.rest = []; fwFoot(); } })))); }
    }
    /** Alle Geräte nach Updates fragen (höchstens 4 gleichzeitig) und die Ergebnisse in EINEM Schritt speichern. */
    async function fwCheckAll() {
        if (FW.checking || FW.running) return; const devs = fwDevices(); if (!devs.length) return;
        FW.checking = 0; FW.checkTotal = devs.length; fwFoot(); const out = [], bad = []; let i = 0;
        const worker = async () => { while (i < devs.length) { const d = devs[i++], r = await fwCheck(d).catch(e => ({ ok: false, message: String(e && e.message || e) })); if (r.ok) out.push({ id: d.id, avail: r.avail, beta: r.beta }); else bad.push(displayName(d)); FW.checking = out.length + bad.length; fwFoot(); } };
        await Promise.all([worker(), worker(), worker(), worker()]);
        FW.checking = null; if (out.length) fwStore(out);
        const n = out.filter(r => r.avail).length; toast('Geprüft: ' + out.length + ' Geräte, ' + n + ' mit Update' + (bad.length ? ' · nicht geprüft: ' + bad.slice(0, 3).join(', ') + (bad.length > 3 ? ' …' : '') : '') + '.');
        fwEmit();
    }
    async function fwStartSelected() {
        const devs = fwDevices().filter(d => FW.sel.has(d.id) && hasUpdate(d)); if (!devs.length) return;
        const names = devs.slice(0, 6).map(d => displayName(d) + ' (' + shortVer(fwOfDev(d).ver) + ' → ' + shortVer(fwOfDev(d).avail) + ')');
        const items = FW_RULES.slice(); if (FW.opts.pauseFirst && devs.length > 1) items.push('Sicherheitsstopp: Es wird zuerst ein Gerät aktualisiert. Nur wenn es danach wie gewohnt erreichbar ist, folgen die übrigen.'); items.push('Es laufen höchstens ' + FW.opts.conc + ' Updates gleichzeitig. Sind viele Geräte betroffen, kann es einige Minuten dauern.');
        const ok = await fwConfirm(devs.length + (devs.length === 1 ? ' Gerät' : ' Geräte') + ' aktualisieren', names.join('; ') + (devs.length > 6 ? ' … und ' + (devs.length - 6) + ' weitere' : '') + '.', items, '⬆ ' + devs.length + ' aktualisieren');
        if (ok) fwRunBatch(devs.map(d => d.id), { conc: FW.opts.conc, pauseFirst: FW.opts.pauseFirst });
    }
    function openFirmware() {
        if (FW.win && FW.win.ov.isConnected) { try { FW.win.box.focus(); } catch (e) { /* ignore */ } fwRows(true); return; }
        const d = overlay('shl-fwwin', 'Firmware-Updates', { icon: '⬆', sub: 'Stand prüfen und viele Geräte nacheinander aktualisieren' }); FW.win = d; FW.sig = '';
        const q = h('input', { class: 'shl-in', type: 'search', id: 'shl-fwq', placeholder: 'Geräte suchen …', 'aria-label': 'Geräte suchen', value: FW.q, autocomplete: 'off', style: 'max-width:240px' }); let qt = 0; q.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { FW.q = q.value; fwRows(); }, 150); });
        const chip = (k, label) => h('button', { class: 'shl-fc', type: 'button', 'data-f': k, 'aria-pressed': FW.filter === k ? 'true' : 'false', text: label, onclick: ev => { FW.filter = k; d.box.querySelectorAll('.shl-fc[data-f]').forEach(b => b.setAttribute('aria-pressed', b.getAttribute('data-f') === k ? 'true' : 'false')); fwRows(); } });
        const conc = h('select', { class: 'shl-in', id: 'shl-fwconc', 'aria-label': 'Gleichzeitige Updates', style: 'width:auto' }, ...[1, 2, 3, 4].map(n => h('option', { value: String(n), text: n + (n === 2 ? ' (empfohlen)' : '') }))); conc.value = String(FW.opts.conc); conc.addEventListener('change', () => { FW.opts.conc = Number(conc.value) || 2; });
        const pf = h('input', { type: 'checkbox', id: 'shl-fwpf' }); pf.checked = !!FW.opts.pauseFirst; pf.addEventListener('change', () => { FW.opts.pauseFirst = pf.checked; });
        const selAll = h('button', { class: 'shl-btn sm', type: 'button', id: 'shl-fwall', text: '☑ Alle mit Update wählen', onclick: () => { fwDevices().filter(hasUpdate).forEach(x => FW.sel.add(x.id)); fwRows(); } });
        const selNone = h('button', { class: 'shl-btn sm ghost', type: 'button', text: 'Auswahl aufheben', onclick: () => { FW.sel.clear(); fwRows(); } });
        d.box.append(
            h('div', { class: 'shl-fwnote' }, h('b', { text: 'So läuft es ab: ' }), 'Gen2 und neuer: Befehl über die Live-Verbindung (ohne Helfer) · Gen1: über den Shelly-Helfer. Die Geräte laden die stabile Firmware selbst, starten neu und melden danach die neue Version. Strom nicht trennen. Laut Shelly lieber wenige Geräte gleichzeitig (schwaches WLAN).'),
            h('div', { class: 'shl-fwtool' }, h('button', { class: 'shl-btn', type: 'button', id: 'shl-fwchk', text: '🔍 Alle prüfen', title: 'Fragt jedes Gerät nach einem Update', onclick: fwCheckAll }), selAll, selNone, h('span', { class: 'shl-fsep', 'aria-hidden': 'true' }), chip('all', 'Alle'), chip('upd', 'Mit Update'), chip('cur', 'Aktuell'), q),
            h('div', { id: 'shl-fwban', hidden: true, style: 'padding:0 18px' }),
            h('div', { class: 'shl-fwlist' }, h('table', { class: 'shl-fwt' }, h('thead', null, h('tr', null, h('th', { class: 'c', text: '' }), h('th', { text: 'Gerät' }), h('th', { text: 'Modell' }), h('th', { text: 'Installiert' }), h('th', { text: 'Verfügbar' }), h('th', { text: 'Status' }))), h('tbody', { id: 'shl-fwtb' }))),
            h('div', { class: 'shl-fwfoot' }, h('span', { id: 'shl-fwsum', role: 'status', style: 'flex:1;min-width:200px' }), h('label', { style: 'display:flex;gap:6px;align-items:center;font-size:12.5px' }, 'Gleichzeitig', conc), h('label', { style: 'display:flex;gap:6px;align-items:center;font-size:12.5px;cursor:pointer' }, pf, 'Nach dem ersten Gerät prüfen'),
                h('button', { class: 'shl-btn ghost', type: 'button', id: 'shl-fwstop', hidden: true, text: '■ Stoppen', title: 'Startet keine weiteren Geräte. Bereits gestartete Updates laufen am Gerät zu Ende.', onclick: () => { FW.stop = true; toast('Es werden keine weiteren Geräte gestartet. Bereits gestartete Updates laufen am Gerät zu Ende.'); } }),
                h('button', { class: 'shl-btn pri', type: 'button', id: 'shl-fwgo', text: '⬆ Aktualisieren', onclick: fwStartSelected })));
        d.st.onClose = () => { FW.win = null; applyOverview(); };
        applyOverview(); fwRows(true);
        setTimeout(() => { try { q.focus(); } catch (e) { /* ignore */ } }, 50);
    }
    // ======================================================================
    // Excel-Export: alle Informationen zu den Smart-Geräten in EINER Tabelle (ohne externe Bibliothek)
    // ======================================================================
    const X_ENC = s => new TextEncoder().encode(s);
    const X_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
    const xCrc = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = X_CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
    function xZip(files) {
        const parts = [], cen = []; let off = 0; const now = new Date(), DT = (((now.getFullYear() - 1980) & 127) << 9) | ((now.getMonth() + 1) << 5) | now.getDate(), TM = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
        files.forEach(f => {
            const name = X_ENC(f.name), data = f.data, crc = xCrc(data);
            const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(10, TM, true); lh.setUint16(12, DT, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true);
            parts.push(new Uint8Array(lh.buffer), name, data);
            const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(12, TM, true); ch.setUint16(14, DT, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
            cen.push(new Uint8Array(ch.buffer), name); off += 30 + name.length + data.length;
        });
        const cenLen = cen.reduce((n, p) => n + p.length, 0), end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cenLen, true); end.setUint32(16, off, true);
        const all = parts.concat(cen, [new Uint8Array(end.buffer)]), total = all.reduce((n, p) => n + p.length, 0), out = new Uint8Array(total); let p = 0; all.forEach(a => { out.set(a, p); p += a.length; }); return out;
    }
    const xEsc = s => str(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const xCol = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
    const xSerial = date => (date.getTime() - date.getTimezoneOffset() * 60000) / 86400000 + 25569;        // Excel-Datum (lokale Zeit)
    // Formatvorlagen: 0 Standard · 1 Kopf · 2/3 Text (normal/Zebra) · 4/5 Text mit Umbruch · 6/7 Datum · 8/9 Zahl · 10/11 Zahl 0,0 · 12 grün · 13 rot · 14 gelb
    const X_STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy\\ hh:mm"/><numFmt numFmtId="165" formatCode="0.0"/></numFmts>'
        + '<fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF006100"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF9C0006"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF9C5700"/><name val="Calibri"/></font></fonts>'
        + '<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF8B1A1A"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF4F4F4"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFC6EFCE"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFC7CE"/><bgColor indexed="64"/></patternFill></fill></fills>'
        + '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD9D9D9"/></left><right style="thin"><color rgb="FFD9D9D9"/></right><top style="thin"><color rgb="FFD9D9D9"/></top><bottom style="thin"><color rgb="FFD9D9D9"/></bottom><diagonal/></border></borders>'
        + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="15">'
        + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
        + '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>'
        + '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'
        + '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'
        + '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
        + '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
        + '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>'
        + '<xf numFmtId="164" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>'
        + '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>'
        + '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>'
        + '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>'
        + '<xf numFmtId="165" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>'
        + '<xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'
        + '<xf numFmtId="0" fontId="3" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'
        + '<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'
        + '</cellXfs></styleSheet>';
    /** cols: [{ h, w, t: 's'|'n'|'d'|'n1', wrap?, get(row) }]; rows: beliebige Objekte. Liefert die Bytes einer .xlsx-Datei mit EINEM Blatt. */
    function xlsxTable(sheetName, cols, rows) {
        const nc = cols.length, nr = rows.length, last = xCol(nc - 1) + (nr + 1), body = [];
        body.push('<row r="1" ht="34" customHeight="1">' + cols.map((c, i) => '<c r="' + xCol(i) + '1" s="1" t="inlineStr"><is><t xml:space="preserve">' + xEsc(c.h) + '</t></is></c>').join('') + '</row>');
        rows.forEach((row, ri) => {
            const zebra = ri % 2 === 1 ? 1 : 0, rn = ri + 2;
            body.push('<row r="' + rn + '">' + cols.map((c, ci) => {
                let v = c.get(row), s = null; if (v && typeof v === 'object' && !(v instanceof Date)) { s = v.s || null; v = v.v; }
                const ref = xCol(ci) + rn;
                const base = c.t === 'd' ? 6 : (c.t === 'n1' ? 10 : (c.t === 'n' ? 8 : (c.wrap ? 4 : 2)));
                let st = base + zebra; if (s === 'good') st = 12; else if (s === 'bad') st = 13; else if (s === 'warn') st = 14;
                if (v === null || v === undefined || v === '' || (typeof v === 'number' && !Number.isFinite(v))) return '<c r="' + ref + '" s="' + st + '"/>';
                if (v instanceof Date) { return Number.isFinite(v.getTime()) ? '<c r="' + ref + '" s="' + st + '"><v>' + xSerial(new Date(Math.round(v.getTime() / 60000) * 60000)).toFixed(12) + '</v></c>' : '<c r="' + ref + '" s="' + st + '"/>'; }
                if (typeof v === 'number') return '<c r="' + ref + '" s="' + st + '"><v>' + String(v) + '</v></c>';
                return '<c r="' + ref + '" s="' + st + '" t="inlineStr"><is><t xml:space="preserve">' + xEsc(v) + '</t></is></c>';
            }).join('') + '</row>');
        });
        const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><tabColor rgb="FF8B1A1A"/></sheetPr><dimension ref="A1:' + last + '"/>'
            + '<sheetViews><sheetView tabSelected="1" workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/><selection pane="topRight" activeCell="B1" sqref="B1"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/><selection pane="bottomRight" activeCell="B2" sqref="B2"/></sheetView></sheetViews>'
            + '<sheetFormatPr defaultRowHeight="16"/><cols>' + cols.map((c, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (c.w || 16) + '" customWidth="1"/>').join('') + '</cols><sheetData>' + body.join('') + '</sheetData>'
            + '<autoFilter ref="A1:' + last + '"/><pageMargins left="0.4" right="0.4" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape"/></worksheet>';
        const nm = xEsc(sheetName), R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
        return xZip([
            { name: '[Content_Types].xml', data: X_ENC('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>') },
            { name: '_rels/.rels', data: X_ENC('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + R + '/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
            { name: 'xl/workbook.xml', data: X_ENC('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + R + '"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="15000"/></bookViews><sheets><sheet name="' + nm + '" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">\'' + nm + '\'!$A$1:$' + xCol(nc - 1) + '$' + (nr + 1) + '</definedName></definedNames></workbook>') },
            { name: 'xl/_rels/workbook.xml.rels', data: X_ENC('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + R + '/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="' + R + '/styles" Target="styles.xml"/></Relationships>') },
            { name: 'xl/styles.xml', data: X_ENC(X_STYLES) },
            { name: 'xl/worksheets/sheet1.xml', data: X_ENC(sheet) }
        ]);
    }
    const dateOf = iso => { const d = iso ? new Date(iso) : null; return d && Number.isFinite(d.getTime()) ? d : null; };
    const yn = v => v ? 'ja' : 'nein';
    const uniq = a => Array.from(new Set(a.filter(Boolean)));
    /** Die Spalten der Tabelle. Jede Zeile: { d: Gerät, a: Attribute, ctx } */
    function exportColumns() {
        const pwr = a => { const v = a.si.ch.map(c => c.type === 'power' ? (typeof c.value === 'number' ? c.value : (typeof c.power === 'number' ? c.power : null)) : (typeof c.power === 'number' ? c.power : null)).filter(x => x !== null); return v.length ? Math.round(v.reduce((x, y) => x + y, 0) * 10) / 10 : null; };
        const first = (a, type, k) => { const c = a.si.ch.find(x => x.type === type && typeof x[k] === 'number'); return c ? c[k] : null; };
        const actor = a => a.si.ch.filter(c => c.role === 'aktor');
        const okNo = (v, goodWhen) => v === null || v === undefined ? '' : { v: yn(v), s: (v === goodWhen) ? 'good' : 'bad' };
        return [
            { h: 'Name', w: 30, get: r => displayName(r.d) },
            { h: 'Hersteller', w: 14, get: r => vendorInfo(vendorOf(r.d)).name },
            { h: 'Art', w: 22, get: r => kindOf(r.d).label },
            { h: 'Funktion', w: 32, get: r => functionText(r.d) },
            { h: 'Rolle', w: 15, get: r => roleLabel(r.a.role) },
            { h: 'Zustand', w: 34, wrap: true, get: r => { const ac = actor(r.a); return (ac.length ? ac : r.a.si.ch).slice(0, 6).map((c, i, arr) => (arr.length > 1 ? chanLabel(c) + ': ' : '') + chanStateText(c)).join('; '); } },
            { h: 'Zustandsquelle', w: 22, get: r => r.a.si.live ? { v: 'live', s: 'good' } : (r.a.si.ch.length ? (r.a.si.stale ? { v: 'letzte Suche (Gerät nicht erreichbar)', s: 'warn' } : 'letzte Suche') : '') },
            { h: 'Erreichbar', w: 12, get: r => r.d.manual ? '' : okNo(r.d.reachable !== false, true) },
            { h: 'Live verbunden', w: 14, get: r => r.a.si.live ? { v: 'ja', s: 'good' } : (vendorOf(r.d) !== 'shelly' || Number(r.d.gen) === 1 ? 'nicht möglich' : 'nein') },
            { h: 'IP-Adresse', w: 16, get: r => r.d.ip || '' },
            { h: 'IP-Adressvergabe', w: 17, get: r => r.a.net ? (r.a.net.mode === 'static' ? { v: 'Feste IP', s: 'good' } : 'DHCP') : (vendorOf(r.d) === 'shelly' ? 'unbekannt' : '') },
            { h: 'Feste IP-Adresse (am Gerät)', w: 22, get: r => r.a.net && r.a.net.mode === 'static' ? r.a.net.ip : '' },
            { h: 'Netzmaske', w: 15, get: r => r.a.net && r.a.net.mode === 'static' ? r.a.net.mask : '' },
            { h: 'Gateway', w: 15, get: r => r.a.net && r.a.net.mode === 'static' ? r.a.net.gw : '' },
            { h: 'DNS-Server', w: 15, get: r => r.a.net && r.a.net.mode === 'static' ? r.a.net.dns : '' },
            { h: 'Netzwerk-Schnittstelle', w: 18, get: r => r.a.net ? IFACE[r.a.net.iface] : '' },
            { h: 'Feste IP weicht ab', w: 16, get: r => r.a.net && r.a.net.mode === 'static' ? (r.a.net.conflict ? { v: 'ja', s: 'warn' } : 'nein') : '' },
            { h: 'Netzwerkangaben Quelle', w: 22, get: r => r.a.net ? (r.a.net.src === 'live' ? { v: 'live', s: 'good' } : 'letzte Suche') : '' },
            { h: 'Generation', w: 12, t: 'n', get: r => Number(r.d.gen) || null },
            { h: 'Modell', w: 26, get: r => r.d.modelName || r.d.model || '' },
            { h: 'Modellnummer', w: 20, get: r => r.d.model || '' },
            { h: 'Firmware', w: 12, get: r => r.a.fw.ver || r.d.ver || '' },
            { h: 'Update verfügbar', w: 18, get: r => vendorOf(r.d) !== 'shelly' ? '' : (r.a.fw.avail ? { v: r.a.fw.avail, s: 'warn' } : (r.a.fw.known ? 'nein' : 'unbekannt')) },
            { h: 'Firmware-Prüfung', w: 17, t: 'd', get: r => dateOf(r.a.fw.at) },
            { h: 'MAC-Adresse', w: 16, get: r => r.d.mac || '' },
            { h: 'Rechnername', w: 22, get: r => r.d.hostname || '' },
            { h: 'Leistung (W)', w: 13, t: 'n1', get: r => pwr(r.a) },
            { h: 'Helligkeit (%)', w: 14, t: 'n', get: r => first(r.a, 'light', 'brightness') },
            { h: 'Position (%)', w: 13, t: 'n', get: r => first(r.a, 'cover', 'pos') },
            { h: 'Temperatur (°C)', w: 15, t: 'n1', get: r => first(r.a, 'temp', 'value') },
            { h: 'Luftfeuchte (%)', w: 15, t: 'n1', get: r => first(r.a, 'hum', 'value') },
            { h: 'Verbraucher läuft', w: 16, get: r => r.a.state.has('running') ? { v: 'ja', s: 'good' } : (r.a.si.ch.some(c => c.type === 'switch') ? 'nein' : '') },
            { h: 'Kanäle', w: 50, wrap: true, get: r => r.a.si.ch.map(c => chanLabel(c) + ': ' + chanStateText(c)).join('; ') },
            { h: 'Anzahl Kanäle', w: 13, t: 'n', get: r => r.a.si.ch.length || null },
            { h: 'Etage', w: 16, get: r => uniq(r.a.bs.map(b => b.floor)).join(' | ') },
            { h: 'Raum', w: 20, get: r => uniq(r.a.bs.map(b => b.room)).join(' | ') },
            { h: 'Container', w: 24, get: r => uniq(r.a.bs.map(b => b.label)).join(' | ') },
            { h: 'Zuordnungen', w: 13, t: 'n', get: r => r.a.bs.length || null },
            { h: 'Immer live', w: 11, get: r => r.a.flags.has('always') ? 'ja' : 'nein' },
            { h: 'Befehls-Sets', w: 38, wrap: true, get: r => safe(() => CM().setsFor(r.d).active.map(x => x.set.name).join('; '), '') },
            { h: 'Neu', w: 8, get: r => r.d.isNew ? { v: 'ja', s: 'warn' } : 'nein' },
            { h: 'Passwort nötig', w: 14, get: r => needsPw(r.d) ? { v: 'ja', s: 'warn' } : 'nein' },
            { h: 'Ausgeblendet', w: 13, get: r => r.d.hidden ? 'ja' : 'nein' },
            { h: 'Von Hand angelegt', w: 17, get: r => r.d.manual ? 'ja' : 'nein' },
            { h: 'Gefunden über', w: 16, get: r => r.d.via === 'mdns' ? 'Namensdienst (mDNS)' : (r.d.via === 'sweep' ? 'Adress-Suche' : (r.d.via || '')) },
            { h: 'Zuerst gesehen', w: 17, t: 'd', get: r => dateOf(r.d.firstSeen) },
            { h: 'Zuletzt gesehen', w: 17, t: 'd', get: r => dateOf(r.d.lastSeen) },
            { h: 'Notiz', w: 36, wrap: true, get: r => r.d.note || '' },
            { h: 'Hinweise', w: 36, wrap: true, get: r => (r.d.notes || []).join('; ') },
            { h: 'Ersatz-Beziehung', w: 34, wrap: true, get: r => { const inv = r.ctx.inv.devices, o = []; if (r.d.replaces && inv[r.d.replaces]) o.push('ersetzt „' + displayName(inv[r.d.replaces]) + '“'); if (r.d.replacedBy && inv[r.d.replacedBy]) o.push('ersetzt durch „' + displayName(inv[r.d.replacedBy]) + '“'); return o.join('; '); } },
            { h: 'Verlauf (letzte 5)', w: 50, wrap: true, get: r => (r.d.changes || []).slice(-5).map(c => (dateOf(c.at) ? dateOf(c.at).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' ' : '') + c.text).join('\n') },
            { h: 'Gerätekennung', w: 22, get: r => r.d.id }
        ];
    }
    /** scope: 'all' (alle Geräte inkl. ausgeblendeter) | 'filtered' (nur die Auswahl der Liste). Liefert { bytes, rows, name }. */
    function buildExport(scope) {
        const ctx = buildCtx(), devs = scope === 'filtered' ? applyFilter(ctx) : ctx.all.slice().sort((a, b) => (a.hidden ? 1 : 0) - (b.hidden ? 1 : 0) || displayName(a).localeCompare(displayName(b), 'de'));
        const rows = devs.map(d => ({ d: d, a: ctx.A.get(d.id), ctx: ctx })), now = new Date(), p = n => String(n).padStart(2, '0');
        const name = 'smarthome-geraete-' + now.getFullYear() + '-' + p(now.getMonth() + 1) + '-' + p(now.getDate()) + '_' + p(now.getHours()) + p(now.getMinutes()) + '.xlsx';
        return { bytes: xlsxTable('Geräte', exportColumns(), rows), rows: rows.length, name: name, columns: exportColumns().length };
    }
    function exportExcel(scope, opts) {
        opts = opts || {}; const r = buildExport(scope === 'filtered' ? 'filtered' : 'all');
        if (opts.download !== false) {
            const a = h('a', { href: URL.createObjectURL(new Blob([r.bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })), download: r.name }); doc.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
            toast('Excel-Export: ' + r.rows + ' Geräte in ' + r.columns + ' Spalten (' + r.name + ').');
        }
        return r;
    }
    function openExportMenu(anchor) {
        const old = doc.querySelector('.shl-menu'); if (old) { old.remove(); return; }
        const ctx = buildCtx(), nAll = ctx.all.length, nSel = applyFilter(ctx).length, m = h('div', { class: 'shl-menu', role: 'menu', 'aria-label': 'Export' });
        const r = anchor.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(r.left, global.innerWidth - 320)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
        let close = null;
        const away = e => { if (!m.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) close(); };
        const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); try { anchor.focus(); } catch (x) { /* ignore */ } } };
        close = () => { m.remove(); doc.removeEventListener('pointerdown', away, true); doc.removeEventListener('keydown', esc, true); };
        const item = (label, sub, fn, dis) => m.append(h('button', { type: 'button', role: 'menuitem', disabled: dis ? true : undefined, onclick: () => { close(); fn(); } }, h('b', { text: label }), h('small', { text: sub })));
        item('📊 Excel: alle Geräte (' + nAll + ')', 'Eine Tabelle, eine Zeile je Gerät – auch ausgeblendete (mit Kennzeichen).', () => exportExcel('all'), !nAll);
        item('📊 Excel: aktuelle Auswahl (' + nSel + ')', 'Nur die Geräte, die jetzt in der Liste stehen (Filter und Suche).', () => exportExcel('filtered'), !nSel || nSel === nAll);
        m.append(h('div', { class: 'note' }, 'Enthält Name, Zustand (live oder letzte Suche), IP, MAC, Modell, Firmware, Raum, Container, Befehls-Sets, Notiz und Verlauf.'));
        doc.body.appendChild(m); doc.addEventListener('pointerdown', away, true); doc.addEventListener('keydown', esc, true);
        const b = m.querySelector('button:not([disabled])'); if (b) b.focus();
    }

    // ======================================================================
    // Inventar: Export, Import, Leeren
    // ======================================================================
    function exportInv() {
        const blob = new Blob([JSON.stringify(Object.assign({ format: 'smarthome-shelly-inventar', exported: new Date().toISOString() }, loadInv()), null, 2)], { type: 'application/json' });
        const a = h('a', { href: URL.createObjectURL(blob), download: 'shelly-inventar-export.json' }); doc.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }
    const USER_FIELDS = ['custom', 'note', 'hidden', 'cmdSets', 'cmdVars', 'replaces', 'replacedBy', 'cmdTested'];
    /** Liest eine Inventar-Datei ein. Beim eigenen Export-Format werden auch eigene Namen, Notizen und Befehls-Zuordnungen
     *  übernommen (früher gingen sie beim Import in ein leeres Inventar verloren). Vorhandene eigene Angaben haben Vorrang. */
    function importFile(file) {
        const rd = new FileReader();
        rd.onload = () => {
            let j = null; try { j = JSON.parse(String(rd.result)); } catch (e) { toast('Die Datei ist keine gültige JSON-Datei.'); return; }
            let devs = null, own = false;
            if (j && j.format === 'shelly-inventar' && Array.isArray(j.devices)) devs = j.devices;                                                  // Ausgabe von shelly-engine.js
            else if (j && j.format === 'smarthome-shelly-inventar' && isObj(j.devices)) { devs = Object.keys(j.devices).map(k => j.devices[k]); own = true; }   // Export dieses Fensters
            if (!devs) { toast('Das ist keine Shelly-Inventar-Datei.'); return; }
            const man = devs.filter(x => isObj(x) && x.manual && x.id);
            let rep = null, restored = 0;
            mutate(inv => {
                rep = merge(inv, { devices: devs.filter(x => isObj(x) && !x.manual).map(x => Object.assign({}, x)), fromFile: true }, new Date().toISOString());
                if (own) devs.forEach(x => { const t = isObj(x) && inv.devices[str(x.id).toUpperCase()] || (isObj(x) && inv.devices[x.id]); if (!t || x.manual) return; let any = false; USER_FIELDS.forEach(k => { if (x[k] !== undefined && (t[k] === undefined || t[k] === '' || t[k] === null)) { t[k] = JSON.parse(JSON.stringify(x[k])); any = true; } }); if (Array.isArray(x.changes) && (!Array.isArray(t.changes) || t.changes.length <= 1)) t.changes = x.changes.slice(-25); if (x.firstSeen && (!t.firstSeen || x.firstSeen < t.firstSeen)) t.firstSeen = x.firstSeen; if (typeof x.isNew === 'boolean' && rep.news.indexOf(t.id) >= 0) t.isNew = x.isNew; if (any) restored++; });
                man.forEach(x => { if (!inv.devices[x.id]) inv.devices[x.id] = x; });
            });
            RUN.report = rep; RUN.state = 'done'; emit(true); toast('Import: ' + rep.text + (man.length ? ' · ' + man.length + ' von Hand angelegte' : '') + (restored ? ' · eigene Angaben bei ' + restored + ' Geräten übernommen' : '') + '.');
        };
        rd.readAsText(file);
    }
    function clearInv() {
        const n = Object.keys(loadInv().devices).length;
        if (!global.confirm('Das gesamte Inventar (' + n + ' Geräte inkl. eigener Namen, Notizen und Befehls-Zuordnung) wirklich löschen?\n\nTipp: Vorher „Inventar exportieren“ als Sicherung.')) return;
        mutate(inv => { inv.devices = {}; inv.scans = []; delete inv.lastScanAt; }); UI.sel = null; toast('Das Inventar wurde geleert.');
    }

    // ======================================================================
    // Seitenleiste: Editor → Smart-Devices & Szenen → "📡 Smart-Geräte"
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
        cat.append(h('div', { class: 'cat-anchor' }), h('div', { class: 'category-header', text: '📡 Smart-Geräte' }), content, h('div', { class: 'cat-gap' }));
        panel.insertBefore(cat, panel.firstChild);
        SIDE = body; LISTEN.push(renderSidebar);
        // Beim Aufklappen bzw. Reiterwechsel aktualisieren (Projekt, Zuordnungen und Zeitangaben können sich inzwischen geändert haben)
        cat.querySelector('.category-header').addEventListener('click', () => setTimeout(renderSidebar, 0));
        const tabBtn = doc.querySelector('#editor-sidebar-tabs button[data-tab="tab2"]'); if (tabBtn) tabBtn.addEventListener('click', () => setTimeout(renderSidebar, 0));
        try { global.dispatchEvent(new Event('resize')); } catch (e) { /* ignore */ }
        renderSidebar();
        return true;
    }
    function renderSidebar() {
        if (!SIDE || !SIDE.isConnected) return;
        const sv = [UI.vendor, UI.kind]; UI.vendor = ''; UI.kind = ''; const inv = loadInv(), c = counts(inv); UI.vendor = sv[0]; UI.kind = sv[1];
        const manage = canManage(), hs = RUN.helper || H.info;
        keepFocus(SIDE, () => {
            SIDE.replaceChildren();
            SIDE.append(h('div', { class: 'shl-sum' }, h('span', { class: 'v', text: String(c.alle) }), h('span', { class: 't', text: c.alle === 1 ? 'Gerät im Inventar' : 'Geräte im Inventar' })));
            const mini = h('div', { class: 'shl-mini' });
            const m = (fk, dot, label, status) => mini.append(h('button', { type: 'button', 'data-fk': fk, title: label + ' anzeigen', onclick: () => openWindow(null, { vendor: '', kind: '', status: status }) }, dot ? h('i', { class: 'shl-dot ' + dot }) : null, label));
            if (c.alle) { m('s:on', 'ok', c.online + ' erreichbar', 'online'); if (c.offline) m('s:off', 'bad', c.offline + ' nicht erreichbar', 'offline'); if (c.neu) m('s:new', 'warn', c.neu + ' neu', 'neu'); if (projectAvailable() && c.unbound) m('s:ub', '', '📍 ' + c.unbound + ' ohne Grundriss', 'unbound'); SIDE.append(mini); }
            SIDE.append(h('div', { class: 'shl-hl' }, h('i', { class: 'shl-dot ' + (hs ? 'ok' : 'idle') }), hs ? 'Helfer ' + (hs.version || '') + ' verbunden' : 'Helfer nicht verbunden'), h('div', { class: 'shl-sub2', text: 'Letzte Suche: ' + ago(inv.lastScanAt) }), ...(LV() ? (() => { const q = LV().status(), n = q.devices.filter(x => x.wanted).length; return [h('div', { class: 'shl-hl' }, h('i', { class: 'shl-dot ' + (q.connected ? 'ok' : 'idle') }), 'Live: ' + q.connected + ' von ' + n + ' Geräten')]; })() : []));
            if (running()) SIDE.append(h('div', { class: 'shl-bar' }, h('i', { style: 'width:' + Math.max(3, RUN.percent || 0) + '%' })), h('div', { class: 'shl-note', role: 'status', style: 'margin:0', text: RUN.state === 'connecting' && RUN.slow ? 'Browser fragt nach der Erlaubnis – bitte „Zulassen“ wählen …' : RUN.text }), h('button', { class: 'shl-btn', type: 'button', 'data-fk': 'cancel', text: '■ Suche abbrechen', onclick: cancelScan }));
            else SIDE.append(h('button', { class: 'shl-btn pri', type: 'button', 'data-fk': 'scan', text: '🔍 Geräte suchen', disabled: !manage, title: manage ? 'Heimnetz nach Shelly-Geräten durchsuchen und mit dem Inventar abgleichen' : 'Für diesen Benutzer nicht freigegeben', onclick: () => runScan() }));
            if (RUN.state === 'error') SIDE.append(h('div', { class: 'shl-callout bad', role: 'alert', text: RUN.error }));
            if (RUN.state === 'done' && RUN.report) SIDE.append(h('div', { class: 'shl-callout' + (RUN.report.warning ? '' : ' info'), role: 'status', text: RUN.report.warning || ('Fertig: ' + RUN.report.text + '.') }));
            SIDE.append(h('div', { class: 'row3' },
                h('button', { class: 'shl-btn', type: 'button', 'data-fk': 'open', text: '☰ Verwalten', title: 'Verwaltungsfenster öffnen', onclick: () => openWindow('alle', { vendor: '' }) }),
                h('button', { class: 'shl-btn', type: 'button', 'data-fk': 'add', text: '＋ Gerät', disabled: !manage, title: 'Gerät eines anderen Herstellers anlegen', onclick: () => { openWindow('alle', { vendor: '' }); openAddDevice(); } }),
                h('button', { class: 'shl-btn', type: 'button', 'data-fk': 'lib', text: '📚 Befehle', disabled: !CM(), title: 'Befehlsbibliothek öffnen', onclick: () => CM() && CM().openLibrary({}) })));
            const kinds = h('div', { class: 'shl-krows' });
            KINDS.forEach(k => { if (c[k[0]]) kinds.append(h('button', { class: 'shl-krow', type: 'button', 'data-fk': 'k:' + k[0], onclick: () => openWindow(null, { vendor: '', kind: k[0], status: '' }) }, h('span', { 'aria-hidden': 'true', text: k[1] }), h('span', { text: k[2] }), h('span', { class: 'n', text: String(c[k[0]]) }))); });
            if (kinds.childNodes.length) SIDE.append(kinds);
        });
    }

    // ======================================================================
    // Hilfe-Fenster (Hilfe & Version): Datei, Kapitel, Eintrag im Versionsverlauf
    // ======================================================================
    const HELP_CH = { id: 'e-shelly', app: 'editor', icon: '📡', title: 'Smart-Geräte suchen, verwalten und zuordnen', kw: 'shelly geraete suchen scan netzwerk helfer inventar neu nicht erreichbar ersatz tauschen uebernehmen container grundriss zuordnen hersteller tasmota manuell',
        blocks: [
            { p: 'Unter **Smart-Devices & Szenen → 📡 Smart-Geräte** sammelst du die Shelly-Geräte deines Heimnetzes ein, verwaltest Geräte anderer Hersteller und ordnest jedes Gerät einem **Smart-Device-Container** im Grundriss zu.' },
            { h: 'So geht es' },
            { ol: ['**Shelly-Helfer starten** (einmal pro Sitzung): Doppelklick auf „Shelly-Helfer starten“, das schwarze Fenster offen lassen. Beim ersten Mal führt der Editor durch die Schritte.', 'Auf **Geräte suchen** klicken. Je nach Netz dauert das 10 bis 40 Sekunden.', 'Im Fenster oben über die **Kacheln** nach Zustand filtern (Erreichbar, Nicht erreichbar, Neu, Passwort nötig, Ohne Grundriss), links nach Hersteller und Art.', 'Gerät anklicken: Reiter **Übersicht** (Name, Notiz, Grundriss, Zustand, Technik), **⌘ Befehle** und **Verlauf**.'] },
            { h: 'Grundriss und Austausch' },
            { ul: ['Unter **📍 Im Grundriss** wählst du einen Container (nach Etage und Raum sortiert) und bei mehrkanaligen Geräten den Kanal. Gespeichert wird das am Container im Projekt.', 'Fällt ein Gerät aus und taucht ein gleichartiges neues auf, erscheint **„⇄ Übernehmen“**: Das neue Gerät bekommt Name, Notiz, Befehle und alle Zuordnungen. Der Container bleibt derselbe.', 'Das alte Gerät wird dabei ausgeblendet und bleibt unter „Ausgeblendet“ nachvollziehbar.'] },
            { ul: ['Ein Gerät wird über seine **MAC-Adresse** erkannt, nicht über die IP.', '**Eigene Namen, Notizen und die Befehls-Zuordnung** bleiben bei jeder Suche erhalten.', 'Eine Suche, die **nichts findet**, ändert nichts und warnt.', '**＋ Gerät hinzufügen** legt Geräte anderer Hersteller von Hand an.'] },
            { warn: 'Geschützte Geräte lassen sich nur lesen, wenn du unter „⚙ Einstellungen“ das Passwort einträgst. Es wird nicht gespeichert.' },
            { tip: 'Das Inventar steht in „JSON exportieren“. „Inventar exportieren/importieren“ überträgt es samt eigener Namen und Notizen auf einen anderen Rechner.' }] };
    const HELP = { comp: false, chap: false, rel: false };
    function integrateHelp() {
        const Hh = global.SmartHomeHelp; if (!Hh) return false;
        try {
            if (!HELP.comp && typeof Hh.registerComponent === 'function') { HELP.comp = true; Hh.registerComponent({ id: 'shelly', file: 'smarthome.shelly.js', label: 'Smart-Geräte', role: 'Suche, Inventar, Grundriss-Zuordnung', expected: VERSION, applies: () => !!doc.getElementById('editor-sidebar'), detect: () => VERSION, serverEval: t => { const m = /const VERSION = '([^']+)'/.exec(t); return m ? m[1] : null; } }); }
            if (!HELP.chap && Array.isArray(Hh.chapters)) { HELP.chap = true; const old = Hh.chapters.findIndex(c => c.id === HELP_CH.id); if (old >= 0) Hh.chapters.splice(old, 1, HELP_CH); else { const i = Hh.chapters.findIndex(c => c.id === 'e-right'); Hh.chapters.splice(i >= 0 ? i + 1 : Hh.chapters.length, 0, HELP_CH); } }
            if (!HELP.rel && Array.isArray(Hh.releases)) {
                HELP.rel = true;
                if (!Hh.releases.some(r => r.id === '2026.12.27.4')) Hh.releases.unshift({ id: '2026.12.27.4', title: 'Smart-Geräte einsammeln', date: '27.12.2026', items: [['new', 'Editor', '**Shelly-Geräte suchen**: Netzwerk-Suche über den Shelly-Helfer, Inventar mit Abgleich bei jeder Suche, Verwaltungsfenster mit Filter, Suche, Notizen und Ersatz-Hinweisen.']] });
                if (!Hh.releases.some(r => r.id === '2026.12.29.1')) Hh.releases.unshift({ id: '2026.12.29.1', title: 'Smart-Geräte 3.2', date: '29.12.2026', items: [
                    ['new', 'Editor', '**Feste IP oder DHCP** je Gerät: in der Karte Technik, als Filter „IP-Adresse“, in der Suche und im Excel-Export (live vom Gerät oder vom Suchlauf).'],
                    ['new', 'Editor', '**Firmware-Update**: Karte „Firmware“ im Gerät (Nach Update suchen · Jetzt aktualisieren) und Fenster **⬆ Firmware** für viele Geräte, mit Sicherheitsstopp nach dem ersten Gerät.'],
                    ['new', 'Editor', 'Excel-Export mit „Update verfügbar“, Firmware-Prüfung und den Netzwerkangaben.']] });
                if (!Hh.releases.some(r => r.id === '2026.12.28.6')) Hh.releases.unshift({ id: '2026.12.28.6', title: 'Smart-Geräte 3.1', date: '28.12.2026', items: [
                    ['new', 'Editor', '**Alle Geräte live**, solange das Fenster „Smart-Geräte“ offen ist – für eine echte Übersicht (abschaltbar unter ⚙ Einstellungen).'],
                    ['new', 'Editor', '**Suche über alle Angaben**: Name, IP, MAC, Generation („Gen2“), Modell, Firmware, Kanäle, Zustand („an“, „offen“), Raum, Notiz, Verlauf.'],
                    ['new', 'Editor', '**Neue Filter**: Zustand (Eingeschaltet, Ausgeschaltet, Offen, Geschlossen …), Verbindung, Generation, Ort (Etage › Raum), Immer live, Update verfügbar.'],
                    ['new', 'Editor', '**📤 Export** als Excel: alle Informationen zu den Smart-Geräten in einer Tabelle (alle Geräte oder die aktuelle Auswahl).']] });
        if (!Hh.releases.some(r => r.id === '2026.12.28.5')) Hh.releases.unshift({ id: '2026.12.28.5', title: 'Smart-Geräte 3.0', date: '28.12.2026', items: [
                    ['new', 'Editor', 'Fenster **ohne Abdunkeln**, am Kopf **verschiebbar** (Doppelklick: zurücksetzen), kräftiger Schatten; Position wird gemerkt.'],
                    ['new', 'Editor', 'Reiter **Übersicht · Befehle · Verwendet in · Verlauf**; „Erkannt als“ und Sets stehen jetzt in der Übersicht; Befehle mit Unter-Reitern und eigenen Karten.'],
                    ['new', 'Editor', '**Zustand jetzt** (live, ohne Zentrale), **Aktor/Sensor**-Filter, Zuordnung „Gerät an/aus“ oder „Verbraucher läuft (Leistung)“.'],
                    ['new', 'Editor', '**📊 Excel-Import** für Befehle, Hersteller, Regeln und Geräte – mit Vorlage, Prüfung je Zeile und Probelauf.']] });
        if (!Hh.releases.some(r => r.id === '2026.12.28.3')) Hh.releases.unshift({ id: '2026.12.28.3', title: 'Smart-Geräte 2.0', date: '28.12.2026', items: [
                    ['new', 'Editor', 'Verwaltungsfenster neu aufgebaut: **Kennzahl-Kacheln** als Status-Filter, Liste **nach Art gruppiert**, Details mit Reitern **Übersicht · Befehle · Verlauf**.'],
                    ['new', 'Editor', '**📍 Im Grundriss**: Gerät (optional mit Kanal) einem Smart-Device-Container zuordnen; die SmartHome-Ansicht zeigt den Gerätenamen.'],
                    ['new', 'Editor', '**⇄ Ersatzgerät übernehmen**: Name, Notiz, Befehle und Zuordnungen gehen mit einem Klick auf das neue Gerät über.'],
                    ['fix', 'Editor', 'Eingaben in Name, Notiz und Befehls-Parametern gingen während einer laufenden Suche verloren.'],
                    ['fix', 'Editor', 'Inventar-Import übernimmt jetzt auch eigene Namen, Notizen und Befehls-Zuordnungen.'],
                    ['fix', 'Editor', 'Alle Bedienelemente per Tastatur erreichbar; Dialoge halten den Fokus und geben ihn beim Schließen zurück.']] });
            }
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
    global.addEventListener('storage', ev => { if (ev.key === LS_KEY || ev.key === null || (ev.key && ev.key.indexOf('project_') === 0)) emit(true); });
    doc.addEventListener('kioskusers:change', () => { applyOverview(); emit(true); fwEmit(); });                        // An-/Abmeldung oder geänderte Rechte: Knöpfe sofort neu bewerten
    const deviceById = id => loadInv().devices[id] || null;
    global.SmartHomeShelly = {
        version: VERSION, config: config, inventory: loadInv, devices: () => devicesList(loadInv()), device: deviceById, displayNameById: id => { const d = deviceById(id); return d ? displayName(d) : ''; },
        updateDevice: (id, fn) => mutate(inv => { const d = inv.devices[id]; if (!d) return false; fn(d); }), addManual: addManual, merge: merge, scan: runScan, cancel: cancelScan,
        open: openWindow, state: () => RUN, helper: H, replacementHints: replacementHints, displayName: displayName, counts: () => counts(loadInv()), openSetup: openSetup, openAddDevice: openAddDevice, exportExcel: exportExcel, buildExport: buildExport, fw: { check: fwCheck, hasUpdate: hasUpdate, ofDev: fwOfDev, net: netOfDev, open: openFirmware, run: fwRunBatch, resume: fwResume, state: FW, cfg: FWC, learn: doLearn }, filter: { reset: resetFilters, labels: () => filterLabels(buildCtx()), count: () => applyFilter(buildCtx()).length, state: stateInfo }, applyOverview: applyOverview, updateBinding: updateBinding, removeDevice: id => mutate(inv => { if (!inv.devices[id]) return false; delete inv.devices[id]; }), deviceRoles: deviceRoles, functionText: functionText, on: fn => { if (typeof fn === 'function' && LISTEN.indexOf(fn) < 0) LISTEN.push(fn); }, off: fn => { const i = LISTEN.indexOf(fn); if (i >= 0) LISTEN.splice(i, 1); },
        execRequest: execRequest, helperInfo: helperInfo, scanPassword: () => OPTS.password,
        containers: containers, bindings: bindings, bind: bind, unbind: unbind, adoptReplacement: adoptReplacement,
        _kinds: KINDS, _ui: UI, _import: importFile
    };
    boot();
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
    global.addEventListener('load', () => { boot(); setTimeout(boot, 800); setTimeout(boot, 2500); setTimeout(boot, 6000); });
})(window);
