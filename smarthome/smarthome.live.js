/* ============================================================================
 * smarthome.live.js  –  Live-Zustand der Smart-Geräte direkt im Browser (Zusatzmodul, Version 1.1)
 *
 * Einbindung: genau EINE Zeile in smarthome/index.html, NACH smarthome.view.js (und nach smarthome.shelly.js, falls vorhanden):
 *     <script src="smarthome.live.js"></script>
 *
 * Was es tut
 *   Jedes Tablet verbindet sich selbst per WebSocket (ws://<IP>/rpc) mit den Shelly-Geräten (Gen2 und neuer), die einem Container
 *   zugeordnet sind. Die Geräte melden jede Änderung sofort von selbst (NotifyStatus) – auch wenn jemand den Wandschalter benutzt.
 *   Der Zustand wird in window.SmartHomeLiveState geschrieben, den die SmartHome-Ansicht schon kennt: Lampe an/aus und Helligkeit,
 *   Rolladen-Position, Verbraucher läuft. Es gibt keine Zentrale: Jedes Tablet fragt die Geräte selbst.
 *
 * Woher die Zuordnung kommt (Daten des Editors, nichts Neues):
 *   Projekt  project_<ID>:  rooms[Raum].smartContainers[] = { id, linkedObjectId, deviceBindings: [{ deviceId, channel?, mode?, thresholdW? }] }
 *   Inventar smarthome.shelly: devices[deviceId] = { ip, gen, vendor, … }       (deviceId = MAC-Adresse)
 *   Der Zustand wird für das verknüpfte Element (linkedObjectId) gesetzt – und zusätzlich für den Container selbst.
 *   Binding-Felder (alle optional): channel = Kanal-Nummer (ab 0) · mode: "output" (Standard) oder "power" · thresholdW (Standard 5)
 *   mode "power": Ein Verbraucher (z. B. Fernseher an einer Steckdose) gilt als "an", wenn die Leistung über der Schwelle liegt; er gilt
 *   erst nach einer Verzögerung als "aus" (Standard 20 s), damit kurze Pausen nicht flackern. Ist das Relais aus, ist er sofort aus.
 *
 * Verbindungen sparen: Ein Shelly nimmt nur wenige gleichzeitige Verbindungen an. Standardmäßig verbindet sich ein Tablet deshalb nur mit
 * den Geräten der gerade angezeigten Etage (scope "floor"); nach einem Etagenwechsel werden die alten Verbindungen nach 30 s geschlossen.
 *   SmartHomeLive.config.scope = 'all'   → alle zugeordneten Geräte (gespeichert in localStorage "smarthome.live.cfg")
 *
 * Nicht enthalten (Version 1.0): Geräte mit Passwort, Gen1-Geräte und andere Hersteller. Sie erscheinen in status() mit Grund.
 *
 * Neu in 1.1: deviceState(id) liefert den aktuellen Zustand je Kanal (Aktor/Sensor, an/aus, Helligkeit, Position, Leistung, Temperatur …) für die Geräteverwaltung;
 * watch(id)/unwatch(id) verbinden ein Gerät nur solange es im Verwaltungsfenster offen ist (auch ohne Container-Zuordnung).
 *
 * API: SmartHomeLive.version · config · status() · deviceState(id) · watch(id) · unwatch(id) · on(fn) · off(fn) · refresh() · call(deviceId, methode, params) · stop() · start()
 *      Ereignis: document "smarthomelive:change"
 * ========================================================================== */
(function (global) {
    'use strict';
    if (global.SmartHomeLive) return;

    const VERSION = '1.1';
    const doc = global.document;
    const CFG_KEY = 'smarthome.live.cfg', INV_KEY = 'smarthome.shelly';
    const DEFAULTS = { enabled: true, scope: 'floor', graceMs: 30000, unknownAfterMs: 20000, thresholdW: 5, offDelayMs: 20000, pingMs: 30000, pongMs: 10000, connectMs: 8000,
        syncMs: 3000, backoff: [1000, 2000, 4000, 8000, 15000, 30000], noWsAfter: 3, retryNoWsMs: 300000, retryAuthMs: 600000 };
    const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
    const sid = v => (v === null || v === undefined) ? '' : String(v);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const num = v => (typeof v === 'number' && Number.isFinite(v)) ? v : null;
    const safe = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch (e) { return fb; } };
    const config = Object.assign({}, DEFAULTS);
    safe(() => { const o = JSON.parse(global.localStorage.getItem(CFG_KEY) || 'null'); if (isObj(o)) Object.keys(o).forEach(k => { if (k in DEFAULTS && typeof o[k] === typeof DEFAULTS[k]) config[k] = o[k]; }); });
    const LOG = [];
    const note = m => { LOG.push(new Date().toISOString().slice(11, 19) + ' ' + m); if (LOG.length > 60) LOG.shift(); };

    // ------------------------------------------------------------------
    // Daten lesen (Projekt, Inventar)
    // ------------------------------------------------------------------
    const readJSON = k => safe(() => JSON.parse(global.localStorage.getItem(k) || 'null'), null);
    const viewApi = () => global.SmartHomeView || null;
    function projectId() { const v = viewApi(); return (v && v.projectId) || safe(() => global.localStorage.getItem('last_project'), null); }
    const ROOM_LISTS = ['devices', 'windows', 'doors', 'furniture', 'garden'];
    const hostOk = h => /^[A-Za-z0-9]([A-Za-z0-9.-]{0,60}[A-Za-z0-9])?(:\d{1,5})?$/.test(h);
    function activeFloor() { const v = viewApi(); return v && v.activeFloor ? sid(v.activeFloor) : ''; }

    /** Alle Zuordnungen des aktuellen Projekts: Map deviceId → { id, bindings:[{ c, roomId, floorId, b, target }] } */
    function collect(onlyActiveFloor) {
        const pid = projectId(), p = pid ? readJSON('project_' + pid) : null, out = new Map();
        if (!isObj(p) || !isObj(p.rooms)) return out;
        const af = onlyActiveFloor ? activeFloor() : '';
        Object.keys(p.rooms).forEach(rid => {
            const room = p.rooms[rid]; if (!isObj(room)) return;
            const floorId = sid(room.floorId);
            if (af && floorId !== af) return;
            (Array.isArray(room.smartContainers) ? room.smartContainers : []).forEach(c => {
                if (!isObj(c) || !c.id || !Array.isArray(c.deviceBindings)) return;
                let target = { id: sid(c.id), kind: 'container' };
                const lid = sid(c.linkedObjectId);
                if (lid) {
                    ROOM_LISTS.some(l => { const o = (Array.isArray(room[l]) ? room[l] : []).find(x => isObj(x) && sid(x.id) === lid); if (!o) return false; target = { id: lid, kind: l === 'windows' ? (o.hasRolladen ? 'rolladen' : 'window') : (l === 'doors' ? 'door' : 'element') }; return true; });
                    if (target.kind === 'container') target = { id: lid, kind: 'element' };     // verknüpftes Element nicht in diesem Raum gefunden: trotzdem versuchen
                }
                c.deviceBindings.forEach(b => {
                    if (!isObj(b) || !b.deviceId) return;
                    const id = sid(b.deviceId); if (!out.has(id)) out.set(id, { id: id, bindings: [] });
                    out.get(id).bindings.push({ c: sid(c.id), roomId: rid, floorId: floorId, b: b, target: target });
                });
            });
        });
        return out;
    }

    // ------------------------------------------------------------------
    // Zustand → Ansicht (SmartHomeLiveState)
    // ------------------------------------------------------------------
    const LS = () => global.SmartHomeLiveState || null;
    const WRITE_KEYS = ['on', 'brightness', 'rolladen'];
    function writeTargets(bd, patch) {
        const L = LS(); if (!L || !patch) return;
        const ids = bd.target.id === bd.c ? [bd.c] : [bd.target.id, bd.c];
        ids.forEach(id => { try { L.set(id, patch); } catch (e) { note('Zustand setzen: ' + e.message); } });
    }
    function clearTargets(bd) {
        const L = LS(); if (!L) return;
        const ids = bd.target.id === bd.c ? [bd.c] : [bd.target.id, bd.c];
        ids.forEach(id => { try { L.unset(id, WRITE_KEYS); } catch (e) { /* ignore */ } });
    }
    function pickComponent(st, bd) {
        const ch = num(Number(bd.b.channel)) !== null && bd.b.channel !== '' && bd.b.channel !== null && bd.b.channel !== undefined ? Number(bd.b.channel) : null;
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
    const CONNS = new Map(), LISTEN = [];
    function emit() { LISTEN.slice().forEach(fn => { try { fn(status()); } catch (e) { /* ignore */ } }); try { doc.dispatchEvent(new CustomEvent('smarthomelive:change')); } catch (e) { /* ignore */ } }
    const on = fn => { if (typeof fn === 'function' && LISTEN.indexOf(fn) < 0) LISTEN.push(fn); };
    const off = fn => { const i = LISTEN.indexOf(fn); if (i >= 0) LISTEN.splice(i, 1); };
    const src = 'kiosk-' + Math.random().toString(36).slice(2, 8);

    function Conn(id) {
        this.id = id; this.host = ''; this.name = ''; this.state = 'idle'; this.detail = ''; this.ws = null; this.comps = {}; this.bindings = []; this.pow = Object.create(null);
        this.fails = 0; this.everOpened = false; this.lastMsg = 0; this.connectedAt = 0; this.timers = {}; this.pending = Object.create(null); this.reqId = 1; this.dropAt = 0; this.wanted = true; this.closing = false;
    }
    Conn.prototype.set = function (state, detail) { if (this.state === state && this.detail === (detail || '')) return; this.state = state; this.detail = detail || ''; emit(); };
    Conn.prototype.clearTimers = function () { Object.keys(this.timers).forEach(k => { clearTimeout(this.timers[k]); clearInterval(this.timers[k]); }); this.timers = {}; };
    Conn.prototype.open = function () {
        if (this.ws || !config.enabled) return;
        if (!hostOk(this.host)) { this.set('failed', 'Ungültige Adresse „' + this.host + '“'); return; }
        this.closing = false; this.set('connecting', '');
        let ws;
        try { ws = new global.WebSocket('ws://' + this.host + '/rpc'); }
        catch (e) { this.set('blocked', 'Der Browser blockiert die Verbindung (' + (e && e.message || e) + ').'); this.scheduleReconnect(); return; }
        this.ws = ws; let opened = false;
        this.timers.connect = setTimeout(() => { if (!opened) { try { ws.close(); } catch (e) { /* ignore */ } } }, config.connectMs);
        ws.onopen = () => {
            opened = true; clearTimeout(this.timers.connect); this.everOpened = true; this.lastMsg = Date.now();
            this.request('Shelly.GetStatus').then(r => {
                if (r && r.error && r.error.code === 401) { this.set('auth', 'Das Gerät ist durch ein Passwort geschützt (nicht unterstützt in Version 1.0).'); this.stopForAuth(); return; }
                if (!r || r.error || !isObj(r.result)) { this.fails++; this.set('failed', 'Unerwartete Antwort: ' + JSON.stringify(r && r.error || r).slice(0, 80)); try { ws.close(); } catch (e) { /* ignore */ } return; }
                this.fails = 0; this.connectedAt = Date.now(); this.comps = {}; this.merge(r.result); this.set('open', ''); this.applyAll(); this.startPing();
            }).catch(() => { /* Zeitüberschreitung: onclose kümmert sich */ });
        };
        ws.onmessage = ev => {
            this.lastMsg = Date.now(); let m = null; try { m = JSON.parse(ev.data); } catch (e) { return; }
            if (m && m.id && this.pending[m.id]) { const p = this.pending[m.id]; delete this.pending[m.id]; clearTimeout(p.t); p.resolve(m); return; }
            if (m && (m.method === 'NotifyStatus' || m.method === 'NotifyFullStatus') && isObj(m.params)) { this.merge(m.params); this.applyAll(); }
        };
        ws.onerror = () => { /* Einzelheiten nennt der Browser absichtlich nicht; onclose folgt */ };
        ws.onclose = () => {
            clearTimeout(this.timers.connect); this.stopPing(); Object.keys(this.pending).forEach(k => { const p = this.pending[k]; clearTimeout(p.t); p.resolve({ error: { code: -1, message: 'getrennt' } }); }); this.pending = Object.create(null);
            const was = this.ws; if (this.ws === ws) this.ws = null; if (!was) return;
            if (this.state === 'auth') return;
            if (this.closing || !this.wanted) { this.set('idle', ''); return; }
            if (!opened) { this.fails++; this.set('failed', this.everOpened ? 'Verbindung wird neu aufgebaut …' : (this.fails >= config.noWsAfter ? 'Keine Live-Schnittstelle (Gen1 oder Verbindungen belegt?)' : 'Keine Verbindung')); }
            else this.set('reconnecting', 'Verbindung verloren');
            this.dropAt = this.dropAt || Date.now(); this.scheduleUnknown(); this.scheduleReconnect();
        };
    };
    Conn.prototype.stopForAuth = function () { this.stopPing(); try { this.ws && this.ws.close(); } catch (e) { /* ignore */ } this.timers.retry = setTimeout(() => { if (this.state === 'auth') { this.state = 'idle'; this.ws = null; if (this.wanted) this.open(); } }, config.retryAuthMs); };
    Conn.prototype.scheduleReconnect = function () {
        if (!this.wanted || this.closing) return; clearTimeout(this.timers.retry);
        const noWs = !this.everOpened && this.fails >= config.noWsAfter, i = Math.min(Math.max(this.fails, 0), config.backoff.length - 1);
        const delay = (noWs ? config.retryNoWsMs : config.backoff[i]) * (0.85 + Math.random() * 0.3);
        this.timers.retry = setTimeout(() => { delete this.timers.retry; this.ws = null; if (this.wanted) this.open(); }, delay);
    };
    Conn.prototype.scheduleUnknown = function () {
        clearTimeout(this.timers.unknown);
        this.timers.unknown = setTimeout(() => { if (this.state !== 'open') { this.bindings.forEach(clearTargets); this.comps = {}; this.pow = Object.create(null); note(this.id + ': Zustand unbekannt (keine Verbindung)'); emit(); } }, config.unknownAfterMs);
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
            this.request('Shelly.GetDeviceInfo', null, config.pongMs).then(r => { if (r && r.error && (r.error.code === -2)) { note(this.id + ': keine Antwort, Verbindung wird erneuert'); try { this.ws && this.ws.close(); } catch (e) { /* ignore */ } } });
        }, Math.max(200, config.pingMs / 2));
    };
    Conn.prototype.stopPing = function () { clearInterval(this.timers.ping); };
    Conn.prototype.merge = function (params) {
        Object.keys(params).forEach(k => { if (k === 'ts' || !isObj(params[k])) return; this.comps[k] = Object.assign({}, this.comps[k] || {}, params[k]); });
    };
    Conn.prototype.close = function (silent) {
        this.wanted = false; this.closing = true; this.clearTimers(); const ws = this.ws;
        if (ws) { try { ws.close(); } catch (e) { /* ignore */ } }
        this.ws = null; if (!silent) this.set('idle', ''); this.bindings.forEach(clearTargets); this.comps = {}; this.pow = Object.create(null);
    };
    Conn.prototype.applyAll = function () {
        this.dropAt = 0; clearTimeout(this.timers.unknown);
        this.bindings.forEach(bd => {
            const pc = pickComponent(this.comps, bd); if (!pc) return;
            const c = pc.comp;
            if (bd.target.kind === 'rolladen') {
                if (pc.type !== 'cover') return;
                let pos = num(c.current_pos); if (pos === null) pos = c.state === 'closed' ? 0 : (c.state === 'open' ? 100 : null);
                if (pos !== null) writeTargets(bd, { rolladen: clamp(100 - pos, 0, 100) });
                return;
            }
            if (pc.type === 'cover') { writeTargets(bd, { on: c.state !== 'closed' }); return; }
            const patch = {};
            const key = bd.c + '|' + bd.b.deviceId + '|' + pc.key, wantPower = String(bd.b.mode || 'output') === 'power' && num(c.apower) !== null;
            if (wantPower) {
                const thr = num(Number(bd.b.thresholdW)) !== null && bd.b.thresholdW !== '' && bd.b.thresholdW !== undefined ? Number(bd.b.thresholdW) : config.thresholdW;
                const st = this.pow[key] || (this.pow[key] = { on: false, timer: 0 });
                if (c.output === false) { clearTimeout(st.timer); st.timer = 0; st.on = false; patch.on = false; }
                else if (c.apower > thr) { clearTimeout(st.timer); st.timer = 0; st.on = true; patch.on = true; }
                else if (st.on && !st.timer) { st.timer = setTimeout(() => { st.timer = 0; st.on = false; writeTargets(bd, { on: false }); emit(); }, config.offDelayMs); }
                else if (!st.on) patch.on = false;
            } else if (typeof c.output === 'boolean') patch.on = c.output;
            if (pc.type === 'light' && num(c.brightness) !== null) patch.brightness = clamp(c.brightness, 0, 100);
            if (Object.keys(patch).length) writeTargets(bd, patch);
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
    /** Aktueller Zustand eines Geräts: { state, detail, at, channels:[…] } – state 'open' = live verbunden */
    function deviceState(id) {
        const c = CONNS.get(id); if (c) return { state: c.state, detail: c.detail, at: c.lastMsg || null, channels: c.state === 'open' ? channelsOf(c) : [] };
        const sk = SKIP.get(id); if (sk) return { state: sk.state, detail: sk.detail, at: null, channels: [] };
        return null;
    }
    const WATCH = new Set();
    function watch(id) { if (!id) return; WATCH.add(String(id)); lastSig = ''; sync(); }
    function unwatch(id) { if (WATCH.delete(String(id))) { lastSig = ''; sync(); } }

    // ------------------------------------------------------------------
    // Steuerung: welche Geräte brauchen eine Verbindung?
    // ------------------------------------------------------------------
    let started = false, lastSig = '', syncTimer = 0;
    const SKIP = new Map();                                                            // deviceId → { state, detail } (Geräte ohne Live-Verbindung)
    function sync(force) {
        if (!config.enabled) { CONNS.forEach(c => c.close(true)); CONNS.clear(); return; }
        const inv = readJSON(INV_KEY), devs = isObj(inv) && isObj(inv.devices) ? inv.devices : {};
        const all = collect(false), floorMode = config.scope === 'floor' && !!viewApi();
        const scoped = floorMode ? (activeFloor() ? collect(true) : new Map()) : all, wanted = new Set(Array.from(scoped.keys()));        // Ansicht noch ohne Etage: erst warten, nicht alles auf einmal verbinden
        WATCH.forEach(w => { if (!all.has(w)) all.set(w, { id: w, bindings: [] }); if (!scoped.has(w)) scoped.set(w, all.get(w)); wanted.add(w); });     // im Verwaltungsfenster geöffnete Geräte
        SKIP.clear();
        all.forEach((entry, id) => {
            const d = devs[id];
            if (!d) { SKIP.set(id, { state: 'missing', detail: 'Gerät nicht im Inventar (Smart-Geräte → Inventar).' }); wanted.delete(id); return; }
            const vendor = sid(d.vendor) || 'shelly';
            if (vendor !== 'shelly') { SKIP.set(id, { state: 'other', detail: 'Anderer Hersteller: Live-Zustand nur über die Tablet-App.' }); wanted.delete(id); return; }
            if (Number(d.gen) === 1) { SKIP.set(id, { state: 'gen1', detail: 'Gen1: keine Live-Schnittstelle im Browser.' }); wanted.delete(id); return; }
            if (!sid(d.ip).trim()) { SKIP.set(id, { state: 'failed', detail: 'Keine IP-Adresse im Inventar.' }); wanted.delete(id); return; }
        });
        // Verbindungen anlegen/aktualisieren
        wanted.forEach(id => {
            const entry = scoped.get(id), d = devs[id]; if (!entry || !d) return;
            let c = CONNS.get(id);
            if (!c) { c = new Conn(id); CONNS.set(id, c); }
            clearTimeout(c.timers.grace); delete c.timers.grace;
            const host = sid(d.ip).trim(); const hostChanged = c.host && c.host !== host;
            c.host = host; c.name = sid(d.custom || d.name || d.modelName || id); c.bindings = entry.bindings;
            if (hostChanged && c.ws) { c.wanted = true; try { c.ws.close(); } catch (e) { /* ignore */ } }
            if (!c.wanted) { c.wanted = true; c.fails = 0; }
            if (!c.ws && c.state !== 'auth' && !c.timers.retry) c.open();
            else if (c.state === 'open') c.applyAll();
        });
        // nicht mehr benötigte Verbindungen nach Wartezeit schließen
        CONNS.forEach((c, id) => {
            if (wanted.has(id)) return;
            if (!all.has(id) || SKIP.has(id)) { c.close(true); CONNS.delete(id); return; }
            if (!c.timers.grace) c.timers.grace = setTimeout(() => { c.close(); CONNS.delete(id); emit(); }, config.graceMs);
        });
        emit();
    }
    function signature() {
        const pid = projectId();
        return [config.enabled, config.scope, pid, activeFloor(), Array.from(WATCH).join(','), safe(() => (global.localStorage.getItem('project_' + pid) || '').length, 0), safe(() => (global.localStorage.getItem(INV_KEY) || '').length, 0)].join('|');
    }
    function tick() { const s = signature(); if (s !== lastSig) { lastSig = s; sync(); } }
    function reconnectAll() { CONNS.forEach(c => { if (!c.wanted) return; clearTimeout(c.timers.retry); delete c.timers.retry; if (c.state === 'auth') return; if (!c.ws || c.ws.readyState > 1) { c.ws = null; c.fails = 0; c.open(); } }); }

    function status() {
        const rows = [];
        CONNS.forEach((c, id) => rows.push({ id: id, name: c.name, host: c.host, state: c.state, detail: c.detail, lastMsg: c.lastMsg || null, connectedAt: c.connectedAt || null, bindings: c.bindings.length, wanted: c.wanted }));
        SKIP.forEach((s, id) => { if (!CONNS.has(id)) rows.push({ id: id, name: id, host: '', state: s.state, detail: s.detail, lastMsg: null, connectedAt: null, bindings: 0, wanted: false }); });
        return { version: VERSION, enabled: config.enabled, scope: config.scope, connected: rows.filter(r => r.state === 'open').length, total: rows.length, devices: rows, log: LOG.slice() };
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
        syncTimer = setInterval(() => { try { tick(); } catch (e) { note('Abgleich: ' + e.message); } }, config.syncMs);
        lastSig = signature();
    }
    function stop() { started = false; clearInterval(syncTimer); CONNS.forEach(c => c.close(true)); CONNS.clear(); emit(); }
    function refresh() { lastSig = ''; sync(); }

    global.addEventListener('storage', ev => { if (ev.key === null || ev.key === INV_KEY || (ev.key && ev.key.indexOf('project_') === 0) || ev.key === 'last_project') tick(); });
    ['SmartHomeView:floorChanged', 'SmartHomeView:roomChanged'].forEach(n => { global.addEventListener(n, () => setTimeout(tick, 0)); doc.addEventListener(n, () => setTimeout(tick, 0)); });
    doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') { reconnectAll(); setTimeout(tick, 0); } });
    global.addEventListener('online', reconnectAll);

    global.SmartHomeLive = { version: VERSION, config: config, status: status, deviceState: deviceState, watch: watch, unwatch: unwatch, on: on, off: off, refresh: refresh, call: call, start: start, stop: stop, _conns: CONNS, _collect: collect };
    const boot = () => { if (!started && config.enabled) start(); };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);
})(window);
