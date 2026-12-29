/* ============================================================================
 * smarthome.live.js  –  Live-Zustand der Smart-Geräte direkt im Browser (Zusatzmodul, Version 1.6)
 *
 * Einbindung: genau EINE Zeile in smarthome/index.html, NACH smarthome.view.js (und nach smarthome.shelly.js, falls vorhanden):
 *     <script src="smarthome.live.js"></script>
 *
 * Was es tut
 *   Jedes Tablet bzw. jeder Laptop verbindet sich selbst per WebSocket (ws://<IP>/rpc) mit den Shelly-Geräten (Gen2 und neuer), die einem
 *   Container zugeordnet sind. Die Geräte melden jede Änderung sofort von selbst (NotifyStatus). Der Zustand wird in window.SmartHomeLiveState
 *   geschrieben, den die SmartHome-Ansicht kennt: Lampe an/aus und Helligkeit, Rolladen-Position, Verbraucher läuft. Es gibt keine Zentrale.
 *
 * NEU in 1.5 – ruhiges Zeichnen: Es wird nur geschrieben, was sich wirklich geändert hat
 *   Ein Shelly meldet Leistung, Strom und Energie oft mehrmals pro Sekunde. Der Grundriss zeigt davon nur An/Aus, Helligkeit und Rollladenstellung.
 *   Früher wurde bei JEDER Meldung der Zustand erneut in die Ansicht geschrieben und der Grundriss neu gezeichnet. Jetzt wird vor dem Schreiben mit dem
 *   aktuellen Wert in SmartHomeLiveState verglichen (nicht mit einem eigenen Merker – wird dort von außen etwas zurückgesetzt, wird es sofort wieder gesetzt).
 *   Ändert sich nur die Leistung: kein Schreiben, kein Neuzeichnen. Die Leistung bleibt dort sichtbar, wo sie angezeigt wird (Popup, Geräteverwaltung, Export).
 *   Das Ereignis "smarthomelive:hints" trägt jetzt detail.draw: true = Kennzeichen/Markierung am Grundriss haben sich geändert (neu zeichnen),
 *   false = nur ein Text hat sich geändert (z. B. Watt im Popup; Grundriss muss nicht neu gezeichnet werden). Ältere Ansichten ignorieren das Feld.
 *
 * NEU in 1.6 – Gerätedaten über dieselbe Verbindung (ohne Helfer, Gen2 und neuer)
 *   Nach dem Verbinden liest das Modul zusätzlich Shelly.GetDeviceInfo (Firmware-Version), Wifi.GetConfig bzw. Eth.GetConfig (feste IP oder DHCP, ohne WLAN-Name
 *   und ohne Passwort) und – aus dem Status – ob ein Firmware-Update bereitsteht (sys.available_updates). deviceState(id) liefert dazu info, net und fw.
 *   Nach einem Neustart (z. B. nach einem Update) wird alles neu gelesen. refreshInfo(id) liest auf Wunsch sofort neu.
 *
 * Abgefragt wird nur, was tatsächlich angezeigt wird (so wenig Verbindungen und Netzlast wie möglich)
 *   Ein Gerät wird nur dann live abgefragt, wenn ALLE drei Bedingungen gelten:
 *     1. Die Seite ist sichtbar (Reiter im Vordergrund, Kiosk-Fenster offen, Bildschirm an). Sonst ruhen alle Verbindungen.
 *     2. Ein Container des Geräts liegt im gezeigten Bereich der Ansicht:
 *          Etagenansicht  → alle Räume der Etage           (Rechte vorausgesetzt, siehe 3.)
 *          Raumansicht    → nur dieser Raum                (Einstellung scope:'floor' = ganze Etage, 'all' = alles Erlaubte)
 *          Editor         → Etage bzw. Raum des Editors
 *     3. Der Benutzer darf diesen Raum sehen (KioskUsers.access → roomOk).
 *   Ausnahmen (nie gegen die Berechtigung):
 *     • „Immer live halten“ (Kennzeichen alwaysLive am Gerät im Inventar): auch außerhalb des gezeigten Bereichs, solange die Seite sichtbar ist.
 *     • Übersichtsmodus (SmartHomeLive.setOverview(true)): Solange die Geräteverwaltung (Smart-Geräte-Fenster) offen ist, werden ALLE
 *       Shelly-Geräte des Inventars (Gen2 und neuer, nicht ausgeblendet, beim letzten Suchlauf erreichbar) abgefragt – nicht nur das ausgewählte.
 *       Der Aufbau läuft gestaffelt (maxConnecting = 6 gleichzeitig), damit weder das Tablet noch die Geräte überlastet werden.
 *   Wechselt der Bereich, bleiben die bisherigen Verbindungen noch graceMs (30 s) offen (kein ständiges Auf- und Zumachen beim Blättern).
 *   Verliert ein Benutzer ein Recht (Abmelden), werden die betroffenen Verbindungen sofort geschlossen und ihre Anzeigewerte entfernt.
 *
 * Woher die Zuordnung kommt (Daten des Editors, nichts Neues):
 *   Projekt  project_<ID>:  rooms[Raum].smartContainers[] = { id, linkedObjectId, deviceBindings: [{ deviceId, channel?, mode?, thresholdW? }] }
 *   Inventar smarthome.shelly: devices[deviceId] = { ip, gen, vendor, alwaysLive?, hidden?, … }       (deviceId = MAC-Adresse)
 *   Der Zustand wird für das verknüpfte Element (linkedObjectId) gesetzt – und zusätzlich für den Container selbst.
 *   Binding-Felder (alle optional): channel = Kanal-Nummer (ab 0) · mode: "output" (Standard) oder "power" · thresholdW (Standard 5)
 *
 * Hinweise je Element für die Ansicht (SmartHomeLive.hint(elementId), Ereignis "smarthomelive:hints")
 *   status 'ok' (Live; on, brightness, stateText) · 'noaccess' (Inaktiv – keine Berechtigung) · 'unreachable' (Shelly nicht erreichbar seit hh:mm)
 *          'updating' (Firmware-Update/Neustart, nach Möglichkeit aus den Meldungen ota_begin/ota_progress/ota_success des Geräts)
 *          'auth' | 'unsupported' | 'idle' | 'connecting'
 *   Ein Gast mit Freigabe für 2 von 3 Räumen sieht für diese zwei Räume alle Hinweise; der dritte Raum erscheint nur als „noaccess".
 *
 * Nicht enthalten: Geräte mit Passwort, Gen1-Geräte und andere Hersteller. Sie erscheinen in status() mit Grund.
 *
 * Einstellungen (localStorage "smarthome.live.cfg", per SmartHomeLive.configure({...}) setzbar):
 *   scope: 'view' (Standard) | 'floor' | 'all'  ·  pauseHidden: true  ·  graceMs: 30000  ·  maxConnecting: 6  ·  overviewMax: 150  ·  syncMs, thresholdW …
 *
 * API: SmartHomeLive.version · config · configure(patch) · status() · deviceState(id) · refreshInfo(id) · hint(elementId) · hints() · watch(id) · unwatch(id)
 *      setOverview(an) · overview() · isAlways(id) · setAlways(id, an) · on(fn) · off(fn) · refresh() · call(deviceId, methode, params) · stop() · start()
 *      Ereignisse: document "smarthomelive:change" (Verbindungen/Zustände), "smarthomelive:hints" (detail.draw)
 * ========================================================================== */
(function (global) {
    'use strict';
    if (global.SmartHomeLive) return;

    const VERSION = '1.6';
    const doc = global.document;
    const CFG_KEY = 'smarthome.live.cfg', INV_KEY = 'smarthome.shelly';
    const DEFAULTS = { enabled: true, scope: 'view', pauseHidden: true, graceMs: 30000, unknownAfterMs: 20000, thresholdW: 5, offDelayMs: 20000, pingMs: 30000, pongMs: 10000, connectMs: 8000,
        unreachableAfterMs: 8000, otaHoldMs: 240000, restartHoldMs: 90000, hintMs: 120, maxConnecting: 6, overviewMax: 150, emitMs: 80,
        syncMs: 2000, backoff: [1000, 2000, 4000, 8000, 15000, 30000], noWsAfter: 3, retryNoWsMs: 300000, retryAuthMs: 600000 };
    const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
    const sid = v => (v === null || v === undefined) ? '' : String(v);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const num = v => (typeof v === 'number' && Number.isFinite(v)) ? v : null;
    const safe = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch (e) { return fb; } };
    const asList = x => Array.isArray(x) ? x.filter(isObj) : (isObj(x) ? Object.values(x).filter(isObj) : []);
    const config = Object.assign({}, DEFAULTS);
    safe(() => { const o = JSON.parse(global.localStorage.getItem(CFG_KEY) || 'null'); if (isObj(o)) Object.keys(o).forEach(k => { if (k in DEFAULTS && typeof o[k] === typeof DEFAULTS[k]) config[k] = o[k]; }); });
    if (['view', 'floor', 'all'].indexOf(config.scope) < 0) config.scope = 'view';
    const LOG = [];
    const note = m => { LOG.push(new Date().toISOString().slice(11, 19) + ' ' + m); if (LOG.length > 60) LOG.shift(); };

    // ------------------------------------------------------------------
    // Daten lesen (Projekt, Inventar, Ansicht, Rechte)
    // ------------------------------------------------------------------
    const readJSON = k => safe(() => JSON.parse(global.localStorage.getItem(k) || 'null'), null);
    const lsLen = k => safe(() => (global.localStorage.getItem(k) || '').length, 0);
    const view = () => global.SmartHomeView || null;
    function projectId() { const v = view(); return (v && v.projectId) || safe(() => global.localStorage.getItem('last_project'), null); }
    const ROOM_LISTS = ['devices', 'windows', 'doors', 'furniture', 'garden'];
    const hostOk = h => /^[A-Za-z0-9]([A-Za-z0-9.-]{0,60}[A-Za-z0-9])?(:\d{1,5})?$/.test(h);

    /** Alle Zuordnungen des Projekts. map: deviceId → { id, bindings:[{ c, roomId, floorId, b, target }] }; struct für KioskUsers.access */
    function collect() {
        const pid = projectId(), p = pid ? readJSON('project_' + pid) : null, map = new Map(), struct = { floors: [], rooms: [] };
        if (!isObj(p) || (!isObj(p.rooms) && !Array.isArray(p.rooms))) return { map: map, struct: struct, pid: pid };
        const floors = asList(p.floors), roomFloor = {};
        floors.forEach(f => { struct.floors.push({ id: sid(f.id) }); (Array.isArray(f.rooms) ? f.rooms : []).forEach(rid => { if (!roomFloor[sid(rid)]) roomFloor[sid(rid)] = sid(f.id); }); });
        const entries = Array.isArray(p.rooms) ? p.rooms.filter(isObj).map(r => [sid(r.id), r]) : Object.keys(p.rooms).map(k => [k, p.rooms[k]]).filter(e => isObj(e[1]));
        entries.forEach(e => {
            const rid = sid(e[1].id || e[0]), room = e[1];
            const floorId = sid(room.floorId !== undefined && room.floorId !== null ? room.floorId : room.floor) || roomFloor[rid] || '';
            struct.rooms.push({ id: rid, floorId: floorId });
            (Array.isArray(room.smartContainers) ? room.smartContainers : []).forEach(c => {
                if (!isObj(c) || !c.id || !Array.isArray(c.deviceBindings)) return;
                let target = { id: sid(c.id), kind: 'container' };
                const lid = sid(c.linkedObjectId);
                if (lid) {
                    ROOM_LISTS.some(l => { const o = (Array.isArray(room[l]) ? room[l] : []).find(x => isObj(x) && sid(x.id) === lid); if (!o) return false; target = { id: lid, kind: l === 'windows' ? (o.hasRolladen ? 'rolladen' : 'window') : (l === 'doors' ? 'door' : 'element') }; return true; });
                    if (target.kind === 'container') target = { id: lid, kind: 'element' };
                }
                c.deviceBindings.forEach(b => {
                    if (!isObj(b) || !b.deviceId) return;
                    const id = sid(b.deviceId); if (!map.has(id)) map.set(id, { id: id, bindings: [] });
                    map.get(id).bindings.push({ c: sid(c.id), roomId: rid, floorId: floorId, b: b, target: target });
                });
            });
        });
        return { map: map, struct: struct, pid: pid };
    }
    /** Darf der aktuelle Benutzer den Raum sehen? Maßgeblich ist KioskUsers.access (ganze Etage oder einzelner Raum); ohne Verwaltung: alles. */
    function aclFor(struct, pid) {
        const U = global.KioskUsers;
        if (U && typeof U.access === 'function') { try { const a = U.access(pid, struct); if (a && typeof a.roomOk === 'function') return { ok: rid => !!a.roomOk(sid(rid)), restricted: !!a.restricted }; } catch (e) { note('Rechte: ' + e.message); } }
        const V = view();
        if (V && typeof V._roomOk === 'function') return { ok: rid => { try { return !!V._roomOk(rid); } catch (e) { return false; } }, restricted: null };
        return { ok: () => true, restricted: false };
    }
    /** Der gezeigte Bereich: { visible, all, floorId, roomId, why } */
    function scope() {
        if (config.pauseHidden && doc.visibilityState === 'hidden') return { visible: false, why: 'Seite im Hintergrund (Reiter, Fenster oder Bildschirm)' };
        const V = view(), editor = !!(doc.body && doc.body.classList.contains('editor-mode'));
        let floorId = '', roomId = '';
        if (editor) {
            floorId = sid(safe(() => activeFloorId, '')); roomId = sid(safe(() => activeRoomId, ''));       // Auswahl des Editors (globale Variablen des Editors)
            if (!floorId && V) { floorId = sid(V.activeFloor); }
        } else if (V) {
            if (V.root && V.root.isConnected && !V.root.getClientRects().length) return { visible: false, why: 'Ansicht ist nicht sichtbar (Fenster zu)' };
            floorId = sid(V.activeFloor); roomId = sid(V.activeRoom);
        } else return { visible: true, all: true, floorId: '', roomId: '', why: 'Keine Ansicht gefunden – alle zugeordneten Geräte' };
        if (config.scope === 'all') return { visible: true, all: true, floorId: floorId, roomId: roomId };
        return { visible: true, all: false, floorId: floorId, roomId: roomId };
    }
    const inView = (sc, bd) => !!sc.visible && (sc.all || (config.scope === 'view' && sc.roomId ? bd.roomId === sc.roomId : (!!sc.floorId && bd.floorId === sc.floorId)));
    const invAlways = (devs, d) => !!d && (d.alwaysLive === true || (!!d.replaces && !!devs[d.replaces] && devs[d.replaces].alwaysLive === true));

    // ------------------------------------------------------------------
    // Zustand → Ansicht (SmartHomeLiveState) – nur schreiben, was sich wirklich geändert hat
    // ------------------------------------------------------------------
    const LS = () => global.SmartHomeLiveState || null;
    const WRITE_KEYS = ['on', 'brightness', 'rolladen'];
    const targetIds = bd => bd.target.id === bd.c ? [bd.c] : [bd.target.id, bd.c];
    /** true, wenn der Wert in der Ansicht schon genau so steht (alle Felder des Patches gleich) */
    const sameState = (cur, patch) => !!cur && Object.keys(patch).every(k => cur[k] === patch[k]);
    function writeTargets(bd, patch) {
        const L = LS(); if (!L || !patch) return;
        targetIds(bd).forEach(id => {
            try {
                const cur = typeof L.get === 'function' ? L.get(id) : null;               // Vergleich mit dem Wert, den die Ansicht jetzt wirklich hat
                if (sameState(cur, patch)) return;                                         // unverändert: kein Schreiben, kein Neuzeichnen
                L.set(id, patch);
            } catch (e) { note('Zustand setzen: ' + e.message); }
        });
    }
    function clearTargets(bd) { bd.last = null; const L = LS(); if (!L) return; targetIds(bd).forEach(id => { try { L.unset(id, WRITE_KEYS); } catch (e) { /* ignore */ } }); }
    function pickComponent(st, bd) {
        const ch = bd.b.channel !== '' && bd.b.channel !== null && bd.b.channel !== undefined && num(Number(bd.b.channel)) !== null ? Number(bd.b.channel) : null;
        const order = bd.target.kind === 'rolladen' ? ['cover', 'light', 'switch'] : ['light', 'switch', 'cover'];
        for (const type of order) {
            if (ch !== null) { const k = type + ':' + ch; if (isObj(st[k])) return { type: type, key: k, comp: st[k] }; }
            else { const k = Object.keys(st).filter(x => x.indexOf(type + ':') === 0).sort()[0]; if (k && isObj(st[k])) return { type: type, key: k, comp: st[k] }; }
        }
        return null;
    }

    // ------------------------------------------------------------------
    // Verbindung zu einem Gerät
    // ------------------------------------------------------------------
    const CONNS = new Map(), LISTEN = [], MEM = new Map();
    // Ereignisse werden gebündelt (höchstens ein Durchlauf je emitMs): Bei vielen Geräten melden sich sonst Hunderte Messwerte pro Sekunde.
    let emitT = 0;
    function emit() {
        if (emitT) return;
        emitT = setTimeout(() => {
            emitT = 0; hintsDirty();
            if (LISTEN.length) { let st = null; LISTEN.slice().forEach(fn => { try { fn(st || (st = status())); } catch (e) { /* ignore */ } }); }
            try { doc.dispatchEvent(new CustomEvent('smarthomelive:change')); } catch (e) { /* ignore */ }
        }, config.emitMs);
    }
    const on = fn => { if (typeof fn === 'function' && LISTEN.indexOf(fn) < 0) LISTEN.push(fn); };
    const off = fn => { const i = LISTEN.indexOf(fn); if (i >= 0) LISTEN.splice(i, 1); };
    const src = 'kiosk-' + Math.random().toString(36).slice(2, 8);
    // Gedächtnis je Gerät: Ausfallzeit und Update-Kennzeichen überstehen Raumwechsel (Verbindung wird dabei geschlossen und neu aufgebaut)
    function rememberConn(c) { MEM.set(c.id, { downSince: c.state !== 'open' ? c.downSince : 0, ota: c.ota && Date.now() < c.ota.until ? c.ota : null, upRef: c.upRef, otaErrorAt: c.otaErrorAt, at: Date.now() }); }
    function restoreConn(c) {
        const m = MEM.get(c.id); if (!m) return;
        if (Date.now() - m.at < 600000) c.downSince = m.downSince || 0;
        c.ota = m.ota; c.upRef = m.upRef; c.otaErrorAt = m.otaErrorAt || 0;
    }
    // Gestaffelter Verbindungsaufbau: höchstens maxConnecting Geräte gleichzeitig (wichtig im Übersichtsmodus mit vielen Geräten)
    let OPENING = 0; const OPENQ = [];
    function gateOpen(c) {
        if (c.ws || c.slot || OPENQ.indexOf(c) >= 0) return;
        if (OPENING < config.maxConnecting) { OPENING++; c.slot = true; c.open(); }
        else { OPENQ.push(c); c.set('connecting', 'wartet auf einen freien Verbindungsplatz'); }
    }
    function pump() { while (OPENING < config.maxConnecting && OPENQ.length) { const c = OPENQ.shift(); if (!c.wanted || c.ws || CONNS.get(c.id) !== c) continue; OPENING++; c.slot = true; c.open(); } }
    function releaseSlot(c) { if (c.slot) { c.slot = false; OPENING = Math.max(0, OPENING - 1); } if (OPENQ.length) setTimeout(pump, 0); }

    function Conn(id) {
        this.id = id; this.host = ''; this.name = ''; this.state = 'idle'; this.detail = ''; this.reason = ''; this.ws = null; this.comps = {}; this.bindings = []; this.pow = Object.create(null);
        this.fails = 0; this.everOpened = false; this.lastMsg = 0; this.connectedAt = 0; this.timers = {}; this.pending = Object.create(null); this.reqId = 1; this.wanted = true; this.closing = false;
        this.downSince = 0; this.ota = null; this.otaErrorAt = 0; this.upRef = null; this.slot = false; this.info = null; this.net = null; this.infoTok = 0; restoreConn(this);
    }
    Conn.prototype.set = function (state, detail) { if (state === 'open') this.downSince = 0; else if (!this.downSince) this.downSince = Date.now(); if (this.state === state && this.detail === (detail || '')) return; this.state = state; this.detail = detail || ''; emit(); };
    Conn.prototype.clearTimers = function () { Object.keys(this.timers).forEach(k => { clearTimeout(this.timers[k]); clearInterval(this.timers[k]); }); this.timers = {}; };
    Conn.prototype.open = function () {
        if (this.ws || !config.enabled) { releaseSlot(this); return; }
        if (!hostOk(this.host)) { this.set('failed', 'Ungültige Adresse „' + this.host + '“'); releaseSlot(this); return; }
        this.closing = false; this.set('connecting', '');
        let ws;
        try { ws = new global.WebSocket('ws://' + this.host + '/rpc'); }
        catch (e) { this.set('blocked', 'Der Browser blockiert die Verbindung (' + (e && e.message || e) + ').'); releaseSlot(this); this.scheduleReconnect(); return; }
        this.ws = ws; let opened = false;
        this.timers.connect = setTimeout(() => { if (!opened) { try { ws.close(); } catch (e) { /* ignore */ } } }, config.connectMs);
        ws.onopen = () => {
            opened = true; clearTimeout(this.timers.connect); this.everOpened = true; this.lastMsg = Date.now();
            this.request('Shelly.GetStatus').then(r => {
                releaseSlot(this);
                if (r && r.error && r.error.code === 401) { this.set('auth', 'Das Gerät ist durch ein Passwort geschützt (nicht unterstützt in Version 1.x).'); this.stopForAuth(); return; }
                if (!r || r.error || !isObj(r.result)) { this.fails++; this.set('failed', 'Unerwartete Antwort: ' + JSON.stringify(r && r.error || r).slice(0, 80)); try { ws.close(); } catch (e) { /* ignore */ } return; }
                const up = num(isObj(r.result.sys) ? r.result.sys.uptime : null); this.checkReboot(up); this.upRef = up !== null ? { u: up, t: Date.now() } : null;
                this.fails = 0; this.connectedAt = Date.now(); this.comps = {}; this.merge(r.result); this.set('open', ''); this.applyAll(); this.startPing(); this.fetchInfo();
            }).catch(() => { releaseSlot(this); });
        };
        ws.onmessage = ev => {
            this.lastMsg = Date.now(); let m = null; try { m = JSON.parse(ev.data); } catch (e) { return; }
            if (m && m.id && this.pending[m.id]) { const p = this.pending[m.id]; delete this.pending[m.id]; clearTimeout(p.t); p.resolve(m); return; }
            if (m && m.method === 'NotifyEvent' && isObj(m.params)) { this.onEvents(m.params); return; }
            if (m && (m.method === 'NotifyStatus' || m.method === 'NotifyFullStatus') && isObj(m.params)) { this.merge(m.params); this.applyAll(); }
        };
        ws.onerror = () => { /* Einzelheiten nennt der Browser absichtlich nicht; onclose folgt */ };
        ws.onclose = () => {
            clearTimeout(this.timers.connect); releaseSlot(this); this.stopPing(); Object.keys(this.pending).forEach(k => { const p = this.pending[k]; clearTimeout(p.t); p.resolve({ error: { code: -1, message: 'getrennt' } }); }); this.pending = Object.create(null);
            const was = this.ws; if (this.ws === ws) this.ws = null; if (!was) return;
            if (this.state === 'auth') return;
            if (this.closing || !this.wanted) { this.set('idle', ''); return; }
            if (!opened) { this.fails++; this.set('failed', this.everOpened ? 'Verbindung wird neu aufgebaut …' : (this.fails >= config.noWsAfter ? 'Keine Live-Schnittstelle (Gen1 oder Verbindungen belegt?)' : 'Keine Verbindung')); }
            else this.set('reconnecting', 'Verbindung verloren');
            this.scheduleUnknown(); this.scheduleReconnect();
        };
    };
    Conn.prototype.stopForAuth = function () { this.stopPing(); try { this.ws && this.ws.close(); } catch (e) { /* ignore */ } this.timers.retry = setTimeout(() => { if (this.state === 'auth') { this.state = 'idle'; this.ws = null; delete this.timers.retry; if (this.wanted) gateOpen(this); } }, config.retryAuthMs); };
    Conn.prototype.scheduleReconnect = function () {
        if (!this.wanted || this.closing) return; clearTimeout(this.timers.retry);
        const noWs = !this.everOpened && this.fails >= config.noWsAfter, i = Math.min(Math.max(this.fails, 0), config.backoff.length - 1);
        const delay = (noWs ? config.retryNoWsMs : config.backoff[i]) * (0.85 + Math.random() * 0.3);
        this.timers.retry = setTimeout(() => { delete this.timers.retry; this.ws = null; if (this.wanted) gateOpen(this); }, delay);
    };
    Conn.prototype.scheduleUnknown = function () {
        if (this.timers.unknown) return;                                                       // läuft schon: nicht bei jedem Fehlversuch neu starten (sonst käme die Frist nie)
        const fire = () => {
            delete this.timers.unknown;
            if (this.state === 'open') return;
            const ov = this.otaView(); if (ov) { this.timers.unknown = setTimeout(fire, Math.max(500, this.ota.until - Date.now() + 500)); return; }          // während eines Updates/Neustarts den letzten Stand behalten
            this.bindings.forEach(clearTargets); this.comps = {}; this.pow = Object.create(null); note(this.id + ': Zustand unbekannt (keine Verbindung)'); emit();
        };
        this.timers.unknown = setTimeout(fire, config.unknownAfterMs);
    };
    Conn.prototype.request = function (method, params, timeoutMs) {
        return new Promise(resolve => {
            if (!this.ws || this.ws.readyState !== 1) return resolve({ error: { code: -1, message: 'nicht verbunden' } });
            const id = this.reqId++, f = { id: id, src: src, method: method }; if (params) f.params = params;
            const t = setTimeout(() => { if (this.pending[id]) { delete this.pending[id]; resolve({ error: { code: -2, message: 'Zeitüberschreitung' } }); } }, timeoutMs || 8000);
            this.pending[id] = { resolve: resolve, t: t };
            try { this.ws.send(JSON.stringify(f)); } catch (e) { clearTimeout(t); delete this.pending[id]; resolve({ error: { code: -1, message: String(e && e.message || e) } }); }
        });
    };
    Conn.prototype.startPing = function () {
        this.stopPing();
        this.timers.ping = setInterval(() => {
            if (Date.now() - this.lastMsg < config.pingMs * 0.9) return;
            this.request('Shelly.GetDeviceInfo', null, config.pongMs).then(r => { if (r && r.error && r.error.code === -2) { note(this.id + ': keine Antwort, Verbindung wird erneuert'); try { this.ws && this.ws.close(); } catch (e) { /* ignore */ } } });
        }, Math.max(200, config.pingMs / 2));
    };
    Conn.prototype.stopPing = function () { clearInterval(this.timers.ping); };
    const ip4 = v => (typeof v === 'string' && /^(\d{1,3}\.){3}\d{1,3}$/.test(v)) ? v : '';
    function netOf(iface, c, current) {
        const m = sid(c && c.ipv4mode).toLowerCase(); if (m !== 'static' && m !== 'dhcp') return null;
        return { iface: iface, mode: m, ip: m === 'static' ? ip4(c.ip) : '', mask: m === 'static' ? ip4(c.netmask) : '', gw: m === 'static' ? ip4(c.gw) : '', dns: m === 'static' ? ip4(c.nameserver) : '', current: ip4(current) };
    }
    /** Liest Geräteinfo und Netzwerk-Einstellung (nur lesend). Die Antwort wird verworfen, wenn inzwischen neu verbunden wurde. */
    Conn.prototype.fetchInfo = function () {
        const tok = ++this.infoTok, host = this.host.replace(/:\d+$/, ''), W0 = this.comps.wifi || {}, E0 = this.comps.eth || {}, hasEth = isObj(this.comps.eth);
        return Promise.all([this.request('Shelly.GetDeviceInfo', null, 6000), this.request('Wifi.GetConfig', null, 6000), hasEth ? this.request('Eth.GetConfig', null, 6000) : Promise.resolve(null)]).then(res => {
            if (tok !== this.infoTok || this.state !== 'open') return;
            const di = res[0] && isObj(res[0].result) ? res[0].result : null, wf = res[1] && isObj(res[1].result) ? res[1].result : null, et = res[2] && isObj(res[2].result) ? res[2].result : null;
            if (di) this.info = { ver: sid(di.ver), app: sid(di.app), gen: Number(di.gen) || 0, model: sid(di.model), fwId: sid(di.fw_id), at: Date.now() };
            let net = null; const SW = this.comps.wifi || W0, SE = this.comps.eth || E0;
            if (et && et.enable !== false && ip4(SE.ip) && (ip4(SE.ip) === host || !ip4(SW.sta_ip))) net = netOf('eth', et, SE.ip);
            if (!net && wf) { let sta = wf.sta; if (wf.sta1 && wf.sta1.enable && SW.ssid && wf.sta1.ssid === SW.ssid && !(wf.sta && wf.sta.ssid === SW.ssid)) sta = wf.sta1; net = netOf('wifi', sta, SW.sta_ip || host); }
            if (net) { net.at = Date.now(); this.net = net; }
            emit();
        });
    };
    Conn.prototype.merge = function (params) { Object.keys(params).forEach(k => { if (k === 'ts' || !isObj(params[k])) return; this.comps[k] = Object.assign({}, this.comps[k] || {}, params[k]); }); };
    Conn.prototype.close = function (silent) {
        rememberConn(this); this.wanted = false; this.closing = true; this.clearTimers(); const ws = this.ws;
        const qi = OPENQ.indexOf(this); if (qi >= 0) OPENQ.splice(qi, 1); releaseSlot(this);
        if (ws) { try { ws.close(); } catch (e) { /* ignore */ } }
        this.ws = null; if (!silent) this.set('idle', ''); this.bindings.forEach(clearTargets); this.comps = {}; this.pow = Object.create(null);
    };
    // Firmware-Update (nur nach Möglichkeit): Das Gerät meldet auf der Live-Verbindung ota_begin / ota_progress / ota_success / ota_error (Komponente „sys")
    Conn.prototype.otaView = function (now) {
        const o = this.ota; if (!o) return null;
        if ((now || Date.now()) >= o.until) { this.ota = null; return null; }
        return { state: o.state, pct: o.pct, since: o.since, fromUpdate: !!o.fromUpdate };
    };
    Conn.prototype.onEvents = function (p) {
        const list = Array.isArray(p.events) ? p.events : [], now = Date.now(); let ch = false;
        list.forEach(ev => {
            if (!isObj(ev) || sid(ev.component).indexOf('sys') !== 0) return;
            const e = sid(ev.event);
            if (e === 'ota_begin') { this.ota = { state: 'updating', pct: 0, since: now, until: now + config.otaHoldMs }; ch = true; note(this.id + ': Firmware-Update gestartet'); }
            else if (e === 'ota_progress') { const pc = num(ev.progress_percent); if (!this.ota || this.ota.state !== 'updating') this.ota = { state: 'updating', pct: 0, since: now, until: 0 }; if (pc !== null) this.ota.pct = pc; this.ota.until = now + config.otaHoldMs; ch = true; }
            else if (e === 'ota_success') { this.ota = { state: 'restarting', pct: 100, since: (this.ota && this.ota.since) || now, until: now + config.otaHoldMs, fromUpdate: true }; ch = true; note(this.id + ': Update abgeschlossen, Neustart'); }
            else if (e === 'ota_error') { this.ota = null; this.otaErrorAt = now; ch = true; note(this.id + ': Update fehlgeschlagen'); }
            else if (e === 'scheduled_restart') { if (!this.ota) { this.ota = { state: 'restarting', pct: null, since: now, until: now + config.restartHoldMs, fromUpdate: false }; ch = true; } }
        });
        if (ch) emit();
    };
    /** Nach dem Wiederverbinden: Ist das Gerät neu gestartet (Betriebszeit kleiner als erwartet), ist das Update vorbei. */
    Conn.prototype.checkReboot = function (up) {
        if (!this.ota) return; const now = Date.now();
        if (now >= this.ota.until) { this.ota = null; return; }
        if (up !== null && this.upRef) { const expect = this.upRef.u + (now - this.upRef.t) / 1000; if (up < expect - 5) { this.ota = null; note(this.id + ': Neustart erkannt'); } return; }
        if (this.ota.state === 'restarting' && now - this.ota.since > 20000) this.ota = null;
    };
    Conn.prototype.applyAll = function () {
        clearTimeout(this.timers.unknown); delete this.timers.unknown;
        this.bindings.forEach(bd => {
            const pc = pickComponent(this.comps, bd); if (!pc) { bd.last = null; return; }
            const c = pc.comp, mv = c.state === 'opening' || c.state === 'closing' ? c.state : null;
            if (bd.target.kind === 'rolladen') {
                if (pc.type !== 'cover') return;
                let pos = num(c.current_pos); if (pos === null) pos = c.state === 'closed' ? 0 : (c.state === 'open' ? 100 : null);
                if (pos !== null) { writeTargets(bd, { rolladen: clamp(100 - pos, 0, 100) }); bd.last = { kind: 'cover', pos: pos, moving: mv, on: pos > 0 }; }
                return;
            }
            if (pc.type === 'cover') { const op = c.state !== 'closed'; writeTargets(bd, { on: op }); bd.last = { kind: 'cover', pos: num(c.current_pos), moving: mv, on: op }; return; }
            const patch = {};
            const key = bd.c + '|' + bd.b.deviceId + '|' + pc.key, wantPower = String(bd.b.mode || 'output') === 'power' && num(c.apower) !== null;
            let onVal = typeof c.output === 'boolean' ? c.output : null;
            if (wantPower) {
                const thr = bd.b.thresholdW !== '' && bd.b.thresholdW !== undefined && bd.b.thresholdW !== null && num(Number(bd.b.thresholdW)) !== null ? Number(bd.b.thresholdW) : config.thresholdW;
                const st = this.pow[key] || (this.pow[key] = { on: false, timer: 0 });
                if (c.output === false) { clearTimeout(st.timer); st.timer = 0; st.on = false; patch.on = false; }
                else if (c.apower > thr) { clearTimeout(st.timer); st.timer = 0; st.on = true; patch.on = true; }
                else if (st.on && !st.timer) { st.timer = setTimeout(() => { st.timer = 0; st.on = false; writeTargets(bd, { on: false }); if (bd.last) { bd.last.on = false; bd.last.running = false; } emit(); }, config.offDelayMs); }
                else if (!st.on) patch.on = false;
                onVal = st.on;
            } else if (typeof c.output === 'boolean') patch.on = c.output;
            if (pc.type === 'light' && num(c.brightness) !== null) patch.brightness = clamp(c.brightness, 0, 100);
            if (Object.keys(patch).length) writeTargets(bd, patch);
            bd.last = { kind: pc.type, on: onVal, brightness: pc.type === 'light' ? num(c.brightness) : null, relay: typeof c.output === 'boolean' ? c.output : null, watts: num(c.apower), power: wantPower, running: wantPower ? onVal : null };
        });
        emit();
    };

    // ------------------------------------------------------------------
    // Zustand je Kanal (für die Anzeige in der Geräteverwaltung)
    // ------------------------------------------------------------------
    function channelsOf(conn) {
        const out = [];
        Object.keys(conn.comps).sort().forEach(k => {
            const m = /^(switch|light|rgb|rgbw|cct|cover|pm1|em1|em|temperature|humidity|input):(\d+)$/.exec(k); if (!m || !isObj(conn.comps[k])) return;
            const t = m[1], idx = Number(m[2]), s = conn.comps[k];
            if (t === 'switch') out.push({ key: k, type: 'switch', idx: idx, role: 'aktor', on: typeof s.output === 'boolean' ? s.output : null, power: num(s.apower), current: num(s.current), runs: s.output === true && num(s.apower) !== null && s.apower > config.thresholdW });
            else if (t === 'light' || t === 'rgb' || t === 'rgbw' || t === 'cct') out.push({ key: k, type: 'light', idx: idx, role: 'aktor', on: typeof s.output === 'boolean' ? s.output : null, brightness: num(s.brightness), power: num(s.apower), current: num(s.current) });
            else if (t === 'cover') { const mv = s.state === 'opening' || s.state === 'closing' ? s.state : null, pos = num(s.current_pos); out.push({ key: k, type: 'cover', idx: idx, role: 'aktor', state: s.state || null, pos: pos !== null ? pos : (s.state === 'closed' ? 0 : null), moving: mv, power: num(s.apower) }); }
            else if (t === 'pm1' || t === 'em1') { const v = num(s.apower !== undefined ? s.apower : s.act_power); if (v !== null) out.push({ key: k, type: 'power', idx: idx, role: 'sensor', value: v }); }
            else if (t === 'em') { const v = num(s.total_act_power); if (v !== null) out.push({ key: k, type: 'power', idx: idx, role: 'sensor', value: v }); }
            else if (t === 'temperature') { const v = num(s.tC); if (v !== null) out.push({ key: k, type: 'temp', idx: idx, role: 'sensor', value: v }); }
            else if (t === 'humidity') { const v = num(s.rh); if (v !== null) out.push({ key: k, type: 'hum', idx: idx, role: 'sensor', value: v }); }
            else if (t === 'input') out.push({ key: k, type: 'input', idx: idx, role: 'sensor', on: typeof s.state === 'boolean' ? s.state : null });
        });
        return out;
    }
    /** Aktueller Zustand eines Geräts: { state, detail, at, reason, ota, channels:[…] } – state 'open' = live verbunden, 'inactive' = gerade nicht angezeigt */
    function fwOf(conn) { const au = isObj(conn.comps.sys) && isObj(conn.comps.sys.available_updates) ? conn.comps.sys.available_updates : null; if (!au) return null; return { stable: sid(au.stable && au.stable.version), beta: sid(au.beta && au.beta.version) }; }
    function deviceState(id) {
        const c = CONNS.get(id); if (c) { const ov = c.otaView(), open = c.state === 'open'; return { state: c.state, detail: c.detail, at: c.lastMsg || null, reason: c.reason, ota: (ov || {}).state || null, otaPct: ov && typeof ov.pct === 'number' ? ov.pct : null, otaErr: c.otaErrorAt || 0, channels: open ? channelsOf(c) : [], info: open ? c.info : null, net: open ? c.net : null, fw: open ? fwOf(c) : null }; }
        const sk = SKIP.get(id); if (sk) return { state: sk.state, detail: sk.detail, at: null, reason: '', ota: null, channels: [] };
        const ia = INACT.get(id); if (ia) return { state: 'inactive', detail: ia.detail, at: null, reason: '', ota: null, channels: [] };
        return null;
    }
    /** Geräteinfo und Netzwerk-Einstellung sofort neu lesen (z. B. nach einem Update). Liefert ein Promise (true = gelesen). */
    function refreshInfo(id) { const c = CONNS.get(sid(id)); return c && c.state === 'open' ? c.fetchInfo().then(() => true, () => false) : Promise.resolve(false); }
    const WATCH = new Set();
    function watch(id) { if (!id) return; WATCH.add(String(id)); lastSig = ''; sync(); }
    function unwatch(id) { if (WATCH.delete(String(id))) { lastSig = ''; sync(); } }
    let OVER = false;
    /** Übersichtsmodus: alle Shelly-Geräte des Inventars abfragen (solange die Geräteverwaltung offen ist) */
    function setOverview(onOff) { onOff = !!onOff; if (OVER === onOff) return; OVER = onOff; lastSig = ''; if (started) sync(); }

    // ------------------------------------------------------------------
    // Hinweise je Element (Lampe, Steckdose, Rolladen, Container …) – für die Ansicht
    // ------------------------------------------------------------------
    let HINTS = new Map(), CTX = null, hintTimer = 0, recheckTimer = 0, hintSig = '', hintDrawSig = '';
    const HINT_ORDER = ['unreachable', 'updating', 'auth', 'connecting'];
    const pad2 = n => String(n).padStart(2, '0');
    const fmtT = ts => { const d = new Date(ts); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
    const fmtW = w => (w >= 10 ? Math.round(w) : Math.round(w * 10) / 10).toString().replace('.', ',') + ' W';
    function hintsDirty() { if (hintTimer) return; hintTimer = setTimeout(() => { hintTimer = 0; try { computeHints(); } catch (e) { note('Hinweise: ' + e.message); } }, config.hintMs); }
    function partFor(bd, ctx, now) {
        const id = sid(bd.b.deviceId), d = ctx.devs[id], name = d ? sid(d.custom || d.name || d.modelName || id) : id;
        const ch = bd.b.channel !== undefined && bd.b.channel !== null && bd.b.channel !== '' && num(Number(bd.b.channel)) !== null ? Number(bd.b.channel) : null;
        const P = (st, o) => Object.assign({ id: id, name: name, channel: ch, st: st }, o || {});
        if (!d) return P('unsupported', { why: 'Das Gerät steht nicht im Inventar (Smart-Geräte → Inventar).' });
        if ((sid(d.vendor) || 'shelly') !== 'shelly') return P('unsupported', { why: 'Anderer Hersteller: Live-Zustand im Browser nicht möglich – es gilt der gespeicherte Zustand.' });
        if (Number(d.gen) === 1) return P('unsupported', { why: 'Gen1-Gerät: kein Live-Zustand im Browser – es gilt der gespeicherte Zustand.' });
        if (!sid(d.ip).trim()) return P('unsupported', { why: 'Im Inventar fehlt die IP-Adresse des Geräts.' });
        if (!ctx.sc.visible) return P('idle', { why: 'Die Seite ist im Hintergrund – die Abfrage ruht.' });
        const c = CONNS.get(id);
        if (!c || c.timers.grace) return P('idle', { why: 'Wird gerade nicht abgefragt (nicht im gezeigten Bereich).' });
        const ov = c.otaView(now); if (ov) return P('updating', { ota: ov });
        if (c.state === 'open') return P('ok', { last: bd.last || null });
        if (c.state === 'auth') return P('auth');
        if (c.state === 'blocked') return P('unreachable', { since: c.downSince || now, why: 'Der Browser blockiert die Verbindung ins Heimnetz (Erlaubnis „Lokales Netzwerk“ prüfen).' });
        const failedOnce = c.fails > 0 || c.state === 'failed' || c.state === 'reconnecting';
        if (c.downSince && failedOnce && now - c.downSince >= config.unreachableAfterMs) return P('unreachable', { since: c.downSince, why: c.detail || '' });
        return P('connecting');
    }
    function stateOf(l) {
        if (!l) return 'unbekannt';
        if (l.kind === 'cover') {
            if (l.moving) return l.moving === 'opening' ? 'Rollladen öffnet' : 'Rollladen schließt';
            if (l.pos === null || l.pos === undefined) return l.on === false ? 'Rollladen geschlossen' : 'Rollladen offen';
            return l.pos >= 100 ? 'Rollladen offen' : (l.pos <= 0 ? 'Rollladen geschlossen' : 'Rollladen ' + Math.round(l.pos) + ' % offen');
        }
        if (l.power && l.relay !== null && l.relay !== undefined) {
            if (l.relay === false) return 'Aus';
            const w = l.watts !== null && l.watts !== undefined ? ' (' + fmtW(l.watts) + ')' : '';
            return l.running ? 'An · Verbraucher läuft' + w : 'An · Verbraucher aus' + w;
        }
        if (l.on === true) return 'An' + (l.brightness !== null && l.brightness !== undefined ? ' · ' + Math.round(l.brightness) + ' %' : '');
        if (l.on === false) return 'Aus';
        return 'unbekannt';
    }
    function buildHint(id, parts) {
        const sts = parts.map(p => p.st); let st = null;
        for (let i = 0; i < HINT_ORDER.length && !st; i++) if (sts.indexOf(HINT_ORDER[i]) >= 0) st = HINT_ORDER[i];
        if (!st) st = sts.indexOf('ok') >= 0 ? 'ok' : (sts.indexOf('unsupported') >= 0 ? 'unsupported' : 'idle');
        const pick = parts.filter(p => p.st === st), first = pick[0] || parts[0];
        const h = { id: id, status: st, kind: '', on: null, brightness: null, stateText: '', text: '', label: '', since: 0, pct: null, note: '', devices: parts.map(p => ({ id: p.id, name: p.name, channel: p.channel, status: p.st })) };
        if (st === 'ok') {
            const ls = pick.map(p => p.last), ons = ls.map(l => l && l.on);
            const allCover = ls.length > 0 && ls.every(l => l && l.kind === 'cover');                  // Rollladen: kein An/Aus (die Position zeigt die Ansicht am Fenster selbst)
            h.on = allCover ? null : (ons.some(v => v === true) ? true : (ons.some(v => v === false) ? false : null));
            const b = ls.map(l => l && l.brightness).find(v => typeof v === 'number'); h.brightness = typeof b === 'number' ? b : null;
            const texts = Array.from(new Set(ls.map(stateOf))); h.stateText = texts.length === 1 ? texts[0] : (h.on === true ? 'An' : (h.on === false ? 'Aus' : 'unbekannt'));
            h.text = 'Live verbunden'; h.label = h.on === true ? 'An' : (h.on === false ? 'Aus' : ''); h.kind = allCover ? 'cover' : 'onoff';
        } else if (st === 'unreachable') {
            h.since = Math.min.apply(null, pick.map(p => p.since || Date.now())); h.stateText = 'unbekannt';
            h.text = (pick.length > 1 ? pick.length + ' Shelly' : 'Shelly') + ' nicht erreichbar seit ' + fmtT(h.since) + ' Uhr'; h.label = 'nicht erreichbar';
            h.note = pick.map(p => p.why).filter(Boolean)[0] || '';
        } else if (st === 'updating') {
            const o = first.ota || {}; h.pct = typeof o.pct === 'number' ? o.pct : null; h.since = o.since || 0; h.stateText = 'unbekannt (wird aktualisiert)';
            if (o.state === 'restarting') { h.text = o.fromUpdate ? 'Update abgeschlossen – das Gerät startet neu' : 'Das Gerät startet neu'; h.label = 'Neustart'; }
            else { h.text = 'Firmware-Update läuft' + (h.pct !== null ? ' (' + Math.round(h.pct) + ' %)' : ''); h.label = 'Update'; }
        } else if (st === 'auth') { h.text = 'Das Gerät ist durch ein Passwort geschützt – der Zustand lässt sich nicht abrufen.'; h.label = 'Passwort'; }
        else if (st === 'connecting') { h.text = 'Verbindet …'; }
        else h.text = (first && first.why) || '';
        const failed = parts.map(p => { const c = CONNS.get(p.id); return c && c.otaErrorAt && Date.now() - c.otaErrorAt < 1800000 ? c.otaErrorAt : 0; }).filter(Boolean);
        if (failed.length && !h.note) h.note = 'Das letzte Firmware-Update ist fehlgeschlagen (' + fmtT(Math.max.apply(null, failed)) + ' Uhr).';
        return Object.freeze(h);
    }
    /** Was der Grundriss von einem Hinweis zeichnet: Kennzeichen und An/Aus-Markierung. Alles andere (Text, Watt, Prozent) ist nur Text. */
    function visualOf(h) {
        if (h.status === 'ok') return h.on === true ? 'on' : (h.on === false ? 'off' : '');
        return h.status === 'unreachable' ? 'bad' : (h.status === 'updating' ? 'upd' : (h.status === 'noaccess' ? 'lock' : ''));
    }
    function computeHints() {
        const next = new Map(), ctx = CTX; let again = false;
        if (ctx && config.enabled) {
            const now = Date.now();
            ctx.elems.forEach((el, id) => {
                const okB = el.bindings.filter(bd => ctx.acl.ok(bd.roomId));
                if (!okB.length) { next.set(id, Object.freeze({ id: id, status: 'noaccess', kind: '', on: null, brightness: null, stateText: '', text: 'Inaktiv – keine Berechtigung', label: 'inaktiv', since: 0, pct: null, note: '', devices: [] })); return; }
                const parts = okB.map(bd => partFor(bd, ctx, now)); if (parts.some(p => p.st === 'connecting' || p.st === 'updating')) again = true;
                next.set(id, buildHint(id, parts));
            });
        }
        const all = Array.from(next.values());
        const sig = all.map(h => [h.id, h.status, h.on, h.brightness, h.stateText, h.text, h.since, h.pct, h.note].join('|')).join('\n');
        const drawSig = all.map(h => h.id + '|' + visualOf(h)).join('\n');
        HINTS = next;
        if (sig !== hintSig) {
            const draw = drawSig !== hintDrawSig; hintSig = sig; hintDrawSig = drawSig;
            try { doc.dispatchEvent(new CustomEvent('smarthomelive:hints', { detail: { draw: draw } })); } catch (e) { /* ignore */ }
        }
        if (again && !recheckTimer) recheckTimer = setTimeout(() => { recheckTimer = 0; hintsDirty(); }, 1000);          // zeitabhängige Übergänge: „verbindet" → „nicht erreichbar", Update-Ende
    }
    /** Hinweis zu einem Element (Raumobjekt oder Container) oder null, wenn es keinem Shelly zugeordnet ist. */
    const hint = id => HINTS.get(sid(id)) || null;
    const hints = () => { const o = {}; HINTS.forEach((h, id) => { o[id] = h; }); return o; };

    // ------------------------------------------------------------------
    // Kennzeichen „Immer live halten“ (im Inventar am Gerät)
    // ------------------------------------------------------------------
    const isAlways = id => { const inv = readJSON(INV_KEY), devs = isObj(inv) && isObj(inv.devices) ? inv.devices : {}; return invAlways(devs, devs[sid(id)]); };
    function setAlways(id, flag) {
        id = sid(id); flag = !!flag; const S = global.SmartHomeShelly;
        if (S && typeof S.updateDevice === 'function') { const ok = S.updateDevice(id, d => { if (flag) d.alwaysLive = true; else delete d.alwaysLive; }); if (ok !== false) { lastSig = ''; setTimeout(tick, 0); return true; } }
        const inv = readJSON(INV_KEY); if (!isObj(inv) || !isObj(inv.devices) || !inv.devices[id]) return false;
        if (flag) inv.devices[id].alwaysLive = true; else delete inv.devices[id].alwaysLive;
        try { global.localStorage.setItem(INV_KEY, JSON.stringify(inv)); } catch (e) { return false; }
        lastSig = ''; setTimeout(tick, 0); return true;
    }

    // ------------------------------------------------------------------
    // Steuerung: welche Geräte brauchen eine Verbindung?
    // ------------------------------------------------------------------
    let started = false, lastSig = '', syncTimer = 0, lastScope = { visible: false, why: '' };
    const SKIP = new Map();                                                            // deviceId → { state, detail }: Geräte ohne Live-Verbindung (Gen1, anderer Hersteller …)
    const INACT = new Map();                                                           // deviceId → { name, detail }: zugeordnet, aber gerade nicht angezeigt
    function sync() {
        if (!config.enabled) { CONNS.forEach(c => c.close(true)); CONNS.clear(); SKIP.clear(); INACT.clear(); CTX = null; emit(); return; }
        const inv = readJSON(INV_KEY), devs = isObj(inv) && isObj(inv.devices) ? inv.devices : {};
        const col = collect(), all = col.map, acl = aclFor(col.struct, col.pid), sc = scope(); lastScope = sc;
        const elems = new Map();                                                                  // Element-ID (Raumobjekt UND Container) → alle Zuordnungen, auch in Räumen ohne Berechtigung
        all.forEach(entry => entry.bindings.forEach(bd => { [bd.target.id, bd.c].forEach(eid => { if (!elems.has(eid)) elems.set(eid, { id: eid, bindings: [] }); const arr = elems.get(eid).bindings; if (arr.indexOf(bd) < 0) arr.push(bd); }); }));
        WATCH.forEach(w => { if (!all.has(w)) all.set(w, { id: w, bindings: [] }); });                // im Verwaltungsfenster geöffnete Geräte
        if (OVER && sc.visible) Object.keys(devs).forEach(id => { const d = devs[id]; if (isObj(d) && d.hidden !== true && !all.has(id)) all.set(id, { id: id, bindings: [] }); });          // Übersichtsmodus: alle Geräte des Inventars
        SKIP.clear(); INACT.clear();
        const permitted = new Map(), want = new Map(); let overCount = 0;
        all.forEach((entry, id) => {
            const d = devs[id], bound = entry.bindings.length > 0, okB = entry.bindings.filter(bd => acl.ok(bd.roomId)); permitted.set(id, okB);
            if (bound && !okB.length && !WATCH.has(id)) return;                                      // der Benutzer darf nichts davon sehen: nicht erwähnen, nicht abfragen
            if (!d) { SKIP.set(id, { state: 'missing', detail: 'Gerät nicht im Inventar (Smart-Geräte → Inventar).' }); return; }
            if ((sid(d.vendor) || 'shelly') !== 'shelly') { SKIP.set(id, { state: 'other', detail: 'Anderer Hersteller: Live-Zustand nur über die Tablet-App.' }); return; }
            if (Number(d.gen) === 1) { SKIP.set(id, { state: 'gen1', detail: 'Gen1: keine Live-Schnittstelle im Browser.' }); return; }
            if (!sid(d.ip).trim()) { SKIP.set(id, { state: 'failed', detail: 'Keine IP-Adresse im Inventar.' }); return; }
            const name = sid(d.custom || d.name || d.modelName || id);
            if (!sc.visible) { INACT.set(id, { name: name, detail: sc.why }); return; }
            if (okB.some(bd => inView(sc, bd))) want.set(id, 'view');
            else if (invAlways(devs, d) && okB.length) want.set(id, 'always');
            else if (WATCH.has(id)) want.set(id, 'watch');
            else if (OVER && d.hidden !== true && d.reachable === false) INACT.set(id, { name: name, detail: 'Beim letzten Suchlauf nicht erreichbar – wird in der Übersicht nicht abgefragt (neue Suche starten).' });
            else if (OVER && d.hidden !== true) { if (overCount < config.overviewMax) { want.set(id, 'overview'); overCount++; } else INACT.set(id, { name: name, detail: 'Übersicht: Grenze von ' + config.overviewMax + ' gleichzeitigen Verbindungen erreicht.' }); }
            else INACT.set(id, { name: name, detail: 'Nicht im gezeigten Bereich (Etage/Raum) – wird nicht abgefragt.' });
        });
        want.forEach((reason, id) => {
            const d = devs[id]; let c = CONNS.get(id);
            if (!c) { c = new Conn(id); CONNS.set(id, c); }
            clearTimeout(c.timers.grace); delete c.timers.grace;
            const host = sid(d.ip).trim(), hostChanged = c.host && c.host !== host, nb = permitted.get(id) || [];
            c.bindings.filter(o => !nb.some(n => n.c === o.c && sid(n.b.channel) === sid(o.b.channel))).forEach(clearTargets);       // Anzeige verlorener Zuordnungen entfernen
            c.host = host; c.name = sid(d.custom || d.name || d.modelName || id); c.bindings = nb; c.reason = reason;
            if (hostChanged && c.ws) { c.wanted = true; try { c.ws.close(); } catch (e) { /* ignore */ } }
            if (!c.wanted) { c.wanted = true; c.fails = 0; }
            if (!c.ws && c.state !== 'auth' && !c.timers.retry) gateOpen(c);
            else if (c.state === 'open') c.applyAll();
        });
        CTX = { devs: devs, acl: acl, sc: sc, elems: elems };
        CONNS.forEach((c, id) => {
            if (want.has(id)) return;
            const stay = (permitted.get(id) || []).length > 0 || WATCH.has(id);
            if (!all.has(id) || SKIP.has(id) || !stay) { c.close(true); CONNS.delete(id); return; }              // Recht entzogen, Gerät entfernt oder nicht mehr geeignet: sofort
            if (!c.timers.grace) c.timers.grace = setTimeout(() => { c.close(); CONNS.delete(id); emit(); }, config.graceMs);
        });
        pump(); emit();
    }
    function signature() {
        const sc = scope(), pid = projectId(), U = global.KioskUsers;
        return [config.enabled, config.scope, config.pauseHidden, OVER, pid, sc.visible, sc.all ? 1 : 0, sc.floorId, sc.roomId, Array.from(WATCH).join(','), U && typeof U.current === 'function' ? safe(() => U.current().id, '') : '', lsLen('project_' + pid), lsLen(INV_KEY)].join('|');
    }
    function tick() { if (!started) return; const s = signature(); if (s !== lastSig) { lastSig = s; sync(); } else pump(); }
    function reconnectAll() { CONNS.forEach(c => { if (!c.wanted) return; clearTimeout(c.timers.retry); delete c.timers.retry; if (c.state === 'auth') return; if (!c.ws || c.ws.readyState > 1) { c.ws = null; c.fails = 0; gateOpen(c); } }); }

    function status() {
        const rows = [], inv = readJSON(INV_KEY), devs = isObj(inv) && isObj(inv.devices) ? inv.devices : {}, flag = id => invAlways(devs, devs[id]);       // Inventar nur EINMAL lesen
        CONNS.forEach((c, id) => rows.push({ id: id, name: c.name, host: c.host, state: c.state, detail: c.detail, ota: (c.otaView() || {}).state || null, reason: c.timers.grace ? 'leaving' : c.reason, always: flag(id), lastMsg: c.lastMsg || null, connectedAt: c.connectedAt || null, bindings: c.bindings.length, wanted: c.wanted }));
        SKIP.forEach((s, id) => { if (!CONNS.has(id)) rows.push({ id: id, name: id, host: '', state: s.state, detail: s.detail, reason: '', always: false, lastMsg: null, connectedAt: null, bindings: 0, wanted: false }); });
        INACT.forEach((s, id) => { if (!CONNS.has(id)) rows.push({ id: id, name: s.name, host: '', state: 'inactive', detail: s.detail, reason: 'inactive', always: flag(id), lastMsg: null, connectedAt: null, bindings: 0, wanted: false }); });
        return { version: VERSION, enabled: config.enabled, scope: config.scope, overview: OVER, visible: !!lastScope.visible, view: { floorId: lastScope.floorId || '', roomId: lastScope.roomId || '', why: lastScope.why || '' },
            connected: rows.filter(r => r.state === 'open').length, total: rows.length, inactive: rows.filter(r => r.state === 'inactive').length, devices: rows, log: LOG.slice() };
    }
    /** Befehl an ein verbundenes Gerät (z. B. 'Switch.Set', { id: 0, on: true }). Der neue Zustand kommt danach von selbst als Meldung. */
    function call(deviceId, method, params) {
        const U = global.KioskUsers;
        if (U && typeof U.can === 'function' && !U.can('smarthome', 'exec')) return Promise.reject(new Error('Dafür fehlt das Recht „Befehle an Geräte senden“.'));
        const c = CONNS.get(deviceId); if (!c || c.state !== 'open') return Promise.reject(new Error('Das Gerät ist gerade nicht live verbunden.'));
        return c.request(String(method), params).then(r => { if (r && r.error) { const e = new Error(r.error.message || 'Fehler'); e.code = r.error.code; throw e; } return r.result; });
    }
    function start() {
        if (started) return; started = true; config.enabled = true;
        try { sync(); } catch (e) { note('Start: ' + e.message); }
        clearInterval(syncTimer); syncTimer = setInterval(() => { try { tick(); } catch (e) { note('Abgleich: ' + e.message); } }, config.syncMs);
        lastSig = signature();
        try { if (doc.body && global.MutationObserver) new global.MutationObserver(() => setTimeout(tick, 0)).observe(doc.body, { attributes: true, attributeFilter: ['class'] }); } catch (e) { /* ignore */ }     // Editor ↔ Ansicht
        [400, 1200, 3000].forEach(t => setTimeout(tick, t));                                                                         // die Ansicht initialisiert sich nach dem Laden
    }
    function stop() { started = false; clearInterval(syncTimer); CONNS.forEach(c => c.close(true)); CONNS.clear(); SKIP.clear(); INACT.clear(); OPENQ.length = 0; OPENING = 0; emit(); }
    function refresh() { lastSig = ''; sync(); }
    function configure(patch) {
        if (!isObj(patch)) return false; let ch = false;
        Object.keys(patch).forEach(k => { if (k in DEFAULTS && typeof patch[k] === typeof DEFAULTS[k] && config[k] !== patch[k]) { if (k === 'scope' && ['view', 'floor', 'all'].indexOf(patch[k]) < 0) return; config[k] = patch[k]; ch = true; } });
        if (ch) { safe(() => global.localStorage.setItem(CFG_KEY, JSON.stringify(config))); lastSig = ''; if (started) { clearInterval(syncTimer); syncTimer = setInterval(() => { try { tick(); } catch (e) { note('Abgleich: ' + e.message); } }, config.syncMs); sync(); } }
        return ch;
    }

    // ------------------------------------------------------------------
    // Ereignisse, die den gezeigten Bereich oder die Rechte ändern
    // ------------------------------------------------------------------
    global.addEventListener('storage', ev => { if (ev.key === null || ev.key === INV_KEY || ev.key === 'last_project' || (ev.key && ev.key.indexOf('project_') === 0)) tick(); });
    ['SmartHomeView:floorChanged', 'SmartHomeView:roomChanged'].forEach(n => { global.addEventListener(n, () => setTimeout(tick, 0)); doc.addEventListener(n, () => setTimeout(tick, 0)); });
    doc.addEventListener('kioskusers:change', () => { lastSig = ''; setTimeout(tick, 0); });                // Rechte können sich ändern, ohne dass der Benutzer wechselt → immer neu abgleichen
    doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') { reconnectAll(); } setTimeout(tick, 0); });
    global.addEventListener('online', reconnectAll);

    // ------------------------------------------------------------------
    // Schalter „Immer live halten“ in der Geräteverwaltung (Karte „Zustand jetzt“, smarthome.shelly.js ab 3.0)
    // ------------------------------------------------------------------
    let refocus = '';
    function mountAlwaysToggle() {
        const S = global.SmartHomeShelly; if (!S || !S._ui || typeof S.device !== 'function') return;
        const card = doc.querySelector('.shl-live'); if (!card || card.querySelector('.shl-always')) return;
        const id = sid(S._ui.sel); if (!id) return; const d = S.device(id);
        if (!d || (sid(d.vendor) || 'shelly') !== 'shelly' || Number(d.gen) === 1) return;
        const lab = doc.createElement('label'); lab.className = 'shl-always'; lab.style.cssText = 'display:flex;gap:12px;align-items:flex-start;margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,.1);cursor:pointer';
        const sw = doc.createElement('span'); sw.style.cssText = 'position:relative;display:inline-block;flex:none;width:40px;height:22px;margin-top:1px';
        const inp = doc.createElement('input'); inp.type = 'checkbox'; inp.setAttribute('role', 'switch'); inp.checked = isAlways(id); inp.style.cssText = 'position:absolute;opacity:0;width:100%;height:100%;margin:0;cursor:pointer;z-index:1';
        const track = doc.createElement('span'), knob = doc.createElement('span');
        track.style.cssText = 'position:absolute;inset:0;border-radius:11px;transition:background .15s'; knob.style.cssText = 'position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .15s';
        const paint = () => { track.style.background = inp.checked ? '#e0423f' : 'rgba(255,255,255,.2)'; knob.style.transform = inp.checked ? 'translateX(18px)' : 'none'; };
        paint(); sw.append(inp, track, knob);
        const tx = doc.createElement('span'); tx.style.cssText = 'min-width:0;font-size:13px;line-height:1.4';
        const b = doc.createElement('b'); b.textContent = 'Immer live halten'; b.style.cssText = 'display:block;font:700 12.5px Consolas,monospace';
        const sm = doc.createElement('span'); sm.style.cssText = 'display:block;opacity:.7;font-size:12px'; sm.textContent = 'Auch dann aktuell halten, wenn der Raum gerade nicht angezeigt wird. Nur solange die Seite sichtbar ist und der Benutzer einen Container dieses Geräts sehen darf.';
        tx.append(b, sm); lab.append(sw, tx); card.appendChild(lab);
        inp.setAttribute('aria-label', 'Immer live halten'); inp.addEventListener('change', () => { paint(); refocus = id; setAlways(id, inp.checked); });
        if (refocus === id) { refocus = ''; try { inp.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }
    const mountTimer = setInterval(() => { try { mountAlwaysToggle(); } catch (e) { /* ignore */ } }, 700);
    safe(() => { const S = global.SmartHomeShelly; if (S && typeof S.on === 'function') S.on(() => setTimeout(mountAlwaysToggle, 0)); });
    if (mountTimer && mountTimer.unref) mountTimer.unref();

    global.SmartHomeLive = { version: VERSION, config: config, configure: configure, status: status, deviceState: deviceState, refreshInfo: refreshInfo, hint: hint, hints: hints, watch: watch, unwatch: unwatch, setOverview: setOverview, overview: () => OVER,
        isAlways: isAlways, setAlways: setAlways, on: on, off: off, refresh: refresh, call: call, start: start, stop: stop, _conns: CONNS, _collect: collect, _scope: scope };
    const boot = () => { if (!started && config.enabled) start(); };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);
})(window);
