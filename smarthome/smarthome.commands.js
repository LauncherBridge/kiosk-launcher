/* ============================================================================
 * smarthome.commands.js  –  Befehlsbibliothek, Erkennungsregeln und Befehlsblock (Version 1.3)
 *
 * Einbindung (NACH smarthome.commandpacks.js, VOR smarthome.shelly.js):   <script src="smarthome.commands.js"></script>
 *
 * Was es tut
 *   - Bibliothek: Hersteller → Sets → Befehle. Die mitgelieferten Pakete (smarthome.commandpacks.js) sind schreibgeschützt, lassen sich aber
 *     erweitern: eigene Befehle zu einem vorhandenen Set hinzufügen, Befehle ändern oder ausblenden, Sets kopieren, eigene Hersteller/Sets/Regeln.
 *   - Regeln: Anhand der eingescannten Merkmale (Hersteller, Generation, Modell, Kanäle …) wird jedem Gerät automatisch das passende Set zugeordnet.
 *     Die Zuordnung ist jederzeit änderbar (Sets hinzufügen/entfernen, Regeln ändern) und wird live erklärt („Warum?“).
 *   - Befehlsblock: Er sitzt im Detail eines Geräts (Verwaltungsfenster). Parameter einstellen, ▶ Ausführen, URL/curl/PowerShell kopieren (⋯). Seit 1.3: Unter-Reiter Steuern/Status/Konfiguration/System, je Befehl eine Karte;
 *     „Erkannt als“ und die Sets stehen in der Übersicht des Geräts (renderSetPanel). Bibliotheks-Fenster verschiebbar, ohne Abdunkeln.
 *   - ▶ Ausführen sendet einen Befehl ausschließlich über den Shelly-Helfer (smarthome.shelly.js → 127.0.0.1); das Modul selbst spricht keine Geräte an.
 *   - 1.2: Bedienelemente mit role="button" per Tastatur (Enter/Leertaste), sichtbarer Fokusrahmen, kein Neuaufbau mitten in einer Eingabe.
 *
 * Speicher: localStorage "smarthome.commands" (eigene Hersteller, Sets, Regeln, Änderungen) – Teil von "JSON exportieren".
 *           Gerätebezogen (Zuordnung, Variablen) liegt im Geräte-Inventar "smarthome.shelly" (Felder cmdSets, cmdVars).
 *           Geheimnisse (Passwörter, Tokens) werden NIE gespeichert, nur für die offene Seite im Arbeitsspeicher gehalten.
 *
 * API: SmartHomeCommands.version · vendors() · sets(vendor) · set(id) · rules() · setsFor(device) · resolve(setId, cmdId, device, werte) · lint(setId, cmdId)
 *      renderBlock(deviceId) · openLibrary(opts) · registerPack(pack) · evalRule(rule, device) · fill(vorlage, variablen, optionen) · on(fn)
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
    if (global.SmartHomeCommands) return;

    const VERSION = '1.3';
    const doc = global.document;
    const LS_KEY = 'smarthome.commands';
    const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
    const str = v => (v === null || v === undefined) ? '' : String(v);
    const safe = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch (e) { return fb; } };
    const clone = o => JSON.parse(JSON.stringify(o));
    const uid = p => (p || 'u') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const slug = s => str(s).toLowerCase().replace(/[äÄ]/g, 'ae').replace(/[öÖ]/g, 'oe').replace(/[üÜ]/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const CATS = [['steuern', 'Steuern'], ['status', 'Status lesen'], ['konfig', 'Konfiguration'], ['system', 'System & Wartung']];
    const CAT = {}; CATS.forEach(c => { CAT[c[0]] = c[1]; });
    const RISK = { read: { label: 'Lesen', cls: 'read' }, write: { label: 'Ändert etwas', cls: 'write' }, danger: { label: 'Vorsicht', cls: 'danger' } };
    const SYS_VARS = ['ip', 'mac', 'macl', 'devid', 'name', 'host'];
    const NOENC = ['ip', 'host', 'server', 'port', 'broker'];

    // ======================================================================
    // Kleine DOM-Hilfen (Texte nie als HTML)
    // ======================================================================
    function h(tag, props) {
        const e = doc.createElement(tag);
        if (props) Object.keys(props).forEach(k => {
            const v = props[k]; if (v === undefined || v === null || v === false) return;
            if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'value') e.value = v;
            else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
            else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v);
        });
        for (let i = 2; i < arguments.length; i++) { const c = arguments[i]; if (c === null || c === undefined || c === false) continue; e.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c); }
        return e;
    }
    function toast(msg) {
        injectStyles(); const old = doc.getElementById('smc-toast'); if (old) old.remove();
        const t = h('div', { id: 'smc-toast', class: 'smc-toast', role: 'status', text: msg }); doc.body.appendChild(t);
        setTimeout(() => { if (t.parentNode) t.remove(); }, 4200);
    }
    function copyText(t) {
        const done = () => toast('Kopiert.');
        try { if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).then(done, () => fallback()); return; } } catch (e) { /* weiter */ }
        fallback();
        function fallback() { const ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0' }); ta.value = t; doc.body.appendChild(ta); ta.select(); try { doc.execCommand('copy'); done(); } catch (e) { toast('Kopieren nicht möglich – bitte Text markieren.'); } ta.remove(); }
    }

    // ======================================================================
    // Speicher (eigene Daten)
    // ======================================================================
    const emptyUser = () => ({ v: 1, vendors: [], sets: [], ext: {}, rules: [], ruleOff: [], gvars: {}, tested: {} });
    function loadUser() {
        try { const o = JSON.parse(global.localStorage.getItem(LS_KEY) || 'null'); if (isObj(o)) { const u = Object.assign(emptyUser(), o); ['vendors', 'sets', 'rules', 'ruleOff'].forEach(k => { if (!Array.isArray(u[k])) u[k] = []; }); if (!isObj(u.ext)) u.ext = {}; if (!isObj(u.gvars)) u.gvars = {}; if (!isObj(u.tested)) u.tested = {}; return u; } } catch (e) { /* leer */ }
        return emptyUser();
    }
    function saveUser(u) {
        try { global.localStorage.setItem(LS_KEY, JSON.stringify(u)); } catch (e) { toast('Speichern nicht möglich (Browser-Speicher voll oder gesperrt).'); return false; }
        CACHE = null; emit(); return true;
    }
    function mutate(fn) { const u = loadUser(); const r = fn(u); if (r === false) return false; return saveUser(u); }
    const canEdit = () => { const U = global.KioskUsers; return !U || typeof U.can !== 'function' || U.can('smarthome', 'shelly'); };

    // ======================================================================
    // Bibliothek: eingebaute Pakete + eigene Daten
    // ======================================================================
    const PACKS = [];
    function registerPack(p) { if (!isObj(p) || !p.id) return; const i = PACKS.findIndex(x => x.id === p.id); if (i >= 0) PACKS[i] = p; else PACKS.push(p); CACHE = null; emit(); }
    let CACHE = null;
    function effectiveCmds(set, ext) {
        const e = ext || {}, hide = e.hide || [], edit = e.edit || {};
        const base = (set.cmds || []).filter(c => hide.indexOf(c.id) < 0).map(c => edit[c.id] ? Object.assign({}, c, edit[c.id], { _edited: true, id: c.id }) : c);
        return base.concat((e.add || []).map(c => Object.assign({}, c, { _user: true })));
    }
    function lib() {
        if (CACHE) return CACHE;
        const U = loadUser(), vendors = new Map(), sets = new Map(), rules = [];
        PACKS.forEach(p => {
            if (p.vendor) vendors.set(p.vendor.id, Object.assign({}, p.vendor, { builtIn: true }));
            (p.sets || []).forEach(s => { const ext = U.ext[s.id]; sets.set(s.id, Object.assign({}, s, { builtIn: true, vendor: s.vendor || (p.vendor && p.vendor.id), cmds: effectiveCmds(s, ext), _hidden: ext && ext.hide ? ext.hide.length : 0, _ext: !!ext, _baseCount: (s.cmds || []).length })); });
            (p.rules || []).forEach(r => rules.push(Object.assign({}, r, { builtIn: true })));
        });
        U.vendors.forEach(v => vendors.set(v.id, Object.assign({}, v, { user: true })));
        U.sets.forEach(s => sets.set(s.id, Object.assign({}, s, { user: true, cmds: (s.cmds || []).map(c => Object.assign({}, c)) })));
        U.rules.forEach(r => rules.push(Object.assign({}, r, { user: true })));
        sets.forEach(s => { if (!vendors.has(s.vendor)) vendors.set(s.vendor, { id: s.vendor, name: s.vendor, icon: '❔', color: '#9aa4b2', desc: '', user: true }); });
        CACHE = { U: U, vendors: vendors, sets: sets, rules: rules, off: new Set(U.ruleOff) };
        return CACHE;
    }
    const vendors = () => Array.from(lib().vendors.values()).sort((a, b) => (a.order || 50) - (b.order || 50) || str(a.name).localeCompare(str(b.name), 'de'));
    const setsOf = vid => Array.from(lib().sets.values()).filter(s => !vid || s.vendor === vid);
    const setById = id => lib().sets.get(id) || null;
    const vendorById = id => lib().vendors.get(id) || { id: id, name: id || '?', icon: '❔', color: '#9aa4b2' };
    const rulesAll = () => lib().rules.slice();

    // ======================================================================
    // Ereignisse
    // ======================================================================
    const LISTEN = []; let emitT = 0;
    function emit() { clearTimeout(emitT); emitT = setTimeout(() => { LISTEN.slice().forEach(fn => { try { fn(); } catch (e) { /* ignore */ } }); }, 30); }
    const on = fn => { if (typeof fn === 'function' && LISTEN.indexOf(fn) < 0) LISTEN.push(fn); };
    const off = fn => { const i = LISTEN.indexOf(fn); if (i >= 0) LISTEN.splice(i, 1); };

    // ======================================================================
    // Geräte (über das Inventar der Geräteverwaltung)
    // ======================================================================
    const SH = () => global.SmartHomeShelly || null;
    const devices = () => safe(() => SH() && SH().devices ? SH().devices() : [], []);
    const deviceById = id => devices().find(d => d.id === id) || null;
    function updateDevice(id, fn) { const S = SH(); if (S && typeof S.updateDevice === 'function') return S.updateDevice(id, fn); return false; }
    const vendorOf = d => str(d && d.vendor) || 'shelly';
    const displayName = d => safe(() => SH().displayName(d), '') || str(d.custom || d.name || d.modelName || d.model || d.mac);
    const SAMPLE = { id: '__sample', ip: '192.168.1.50', mac: 'AABBCCDDEEFF', name: 'Beispielgerät', vendor: 'shelly', gen: 2, model: 'SNSW-001P16EU', app: 'Plus1PM', channels: [{ type: 'switch', idx: 0 }, { type: 'input', idx: 0 }] };
    function devIdOf(d) {
        const cv = d.cmdVars && d.cmdVars.devid; if (cv) return cv;
        if (d.devId) return d.devId;
        const mac = str(d.mac).toUpperCase();
        if (vendorOf(d) === 'shelly') {
            if (Number(d.gen) >= 2 && d.app) return 'shelly' + str(d.app).toLowerCase() + '-' + mac.toLowerCase();
            if (d.hostname) return d.hostname;
            if (mac.length >= 6) return 'shelly' + slug(d.modelName || d.model).replace(/^shelly-?/, '') + '-' + mac.slice(-6);
        }
        return str(d.hostname) || mac.toLowerCase() || 'geraet';
    }
    function sysVars(d) {
        const cv = d.cmdVars || {}, mac = str(d.mac).toUpperCase();
        return { ip: str(cv.ip || d.ip), mac: mac, macl: mac.toLowerCase(), devid: devIdOf(d), name: displayName(d), host: str(d.hostname) };
    }

    // ======================================================================
    // Vorlagen
    // ======================================================================
    const RE_PH = /\{([A-Za-z_][A-Za-z0-9_.]*)\}/g;
    const filled = v => v !== undefined && v !== null && String(v) !== '';
    function namesIn(t) { const out = []; String(t).replace(RE_PH, (m, n) => { if (out.indexOf(n) < 0) out.push(n); return m; }); return out; }
    function conv(v, n, o) {
        if (o.raw && o.raw.indexOf(n) >= 0) return v;
        if (o.mode === 'path') return NOENC.indexOf(n) >= 0 ? v : encodeURIComponent(v);
        if (o.mode === 'form') return encodeURIComponent(v);
        if (o.mode === 'json') return JSON.stringify(v).slice(1, -1);
        return v;
    }
    /** Setzt Platzhalter ein. [? … ?] = optionaler Block (nur wenn alle Platzhalter darin Werte haben). o: { mode:'path'|'json'|'form'|'text', raw:[…], missing:[…] } */
    function fill(tpl, vars, o) {
        o = o || {}; const miss = o.missing || [];
        let t = str(tpl);
        t = t.replace(/\[\?([\s\S]*?)\?\]/g, (m, inner) => namesIn(inner).every(n => filled(vars[n])) ? inner : '');
        return t.replace(RE_PH, (m, n) => { const v = vars[n]; if (!filled(v)) { if (o.empty && o.empty.indexOf(n) >= 0) return ''; if (miss.indexOf(n) < 0) miss.push(n); return '<' + n.toUpperCase() + '>'; } return conv(String(v), n, o); });
    }
    const hex6 = v => { let s = str(v).replace('#', '').toLowerCase(); if (/^[0-9a-f]{3}$/.test(s)) s = s.split('').map(c => c + c).join(''); return /^[0-9a-f]{6}$/.test(s) ? s : 'ff8800'; };

    // ----- Kanäle des Geräts für Parameter-Auswahl
    const typesOf = of => str(of).split('|').map(x => x.trim()).filter(Boolean);
    function channelsFor(dev, of) { const t = typesOf(of); return (dev && Array.isArray(dev.channels) ? dev.channels : []).filter(c => !t.length || t.indexOf(c.type) >= 0); }
    function chLabel(c) { return 'Kanal ' + (c.idx + 1) + (c.name ? ' – ' + c.name : '') + (c.on === true ? ' (an)' : c.on === false ? ' (aus)' : ''); }
    function defaultValue(p, dev) {
        if (p.type === 'channel') { const cs = channelsFor(dev, p.of); return cs.length ? cs[0].idx : (p.def !== undefined ? p.def : 0); }
        return p.def;
    }
    function paramVars(cmd, dev, values, vars) {
        (cmd.params || []).forEach(p => {
            let v = values && values[p.k] !== undefined ? values[p.k] : defaultValue(p, dev);
            if (p.type === 'bool') { vars[p.k] = (v === true || v === 'true' || v === 1 || v === '1') ? 'true' : 'false'; return; }
            if (p.type === 'color') { const x = hex6(v); vars[p.k] = x; vars[p.k + '.r'] = parseInt(x.slice(0, 2), 16); vars[p.k + '.g'] = parseInt(x.slice(2, 4), 16); vars[p.k + '.b'] = parseInt(x.slice(4, 6), 16); return; }
            if (p.type === 'int' || p.type === 'channel') { vars[p.k] = (v === '' || v === null || v === undefined) ? '' : String(Number(v)); if (vars[p.k] === 'NaN') vars[p.k] = ''; return; }
            vars[p.k] = str(v);
        });
    }

    // ----- Variablen eines Sets (Zugangsdaten, IDs …)
    const SECRETS = Object.create(null);                                                   // nur Arbeitsspeicher
    const vkey = (set, v) => set.id + '.' + v.k;
    function varValue(set, v, dev, sys) {
        const key = vkey(set, v);
        if (v.secret) return SECRETS[key] || '';
        let val;
        if (v.global) val = loadUser().gvars[key]; else val = dev && dev.cmdVars ? dev.cmdVars[key] : undefined;
        if (filled(val)) return String(val);
        return fill(v.def || '', sys || {}, { mode: 'text', missing: [] }).replace(/<[A-Z_]+>/g, '');
    }
    function setVarValue(devId, set, v, value) {
        const key = vkey(set, v);
        if (v.secret) { SECRETS[key] = value; emit(); return; }
        if (v.global) { mutate(u => { if (value === '') delete u.gvars[key]; else u.gvars[key] = value; }); return; }
        updateDevice(devId, d => { if (!isObj(d.cmdVars)) d.cmdVars = {}; if (value === '') delete d.cmdVars[key]; else d.cmdVars[key] = value; });
    }

    // ----- Auflösen eines Befehls
    function resolveCmd(set, cmd, dev, values) {
        const d = dev || SAMPLE, sys = sysVars(d), vars = Object.assign({}, sys);
        (set.vars || []).forEach(v => { vars[v.k] = varValue(set, v, d, sys); });
        paramVars(cmd, d, values || {}, vars);
        const miss = [], raw = cmd.raw || [], proto = cmd.proto || set.proto || 'http', empty = (cmd.params || []).filter(p => p.opt).map(p => p.k);
        const out = { proto: proto, method: str(cmd.method || 'GET').toUpperCase(), missing: miss, headers: {}, ok: true, risk: cmd.risk || 'write', auth: set.auth || 'none', tls: set.tls || '' };
        if (proto === 'mqtt') {
            out.topic = fill(cmd.topic, vars, { mode: 'text', missing: miss, empty: empty });
            const pl = str(cmd.payload), json = /^\s*[\[{]/.test(pl);
            out.payload = fill(pl, vars, { mode: json ? 'json' : 'text', raw: raw, missing: miss, empty: empty });
            out.broker = str(vars.broker); out.sub = !!cmd.sub; out.mqttUser = str(vars.mqttuser); out.mqttPass = str(vars.mqttpass); if (!out.broker && miss.indexOf('broker') < 0) miss.push('broker');
            out.line = (out.sub ? 'mosquitto_sub' : 'mosquitto_pub') + ' -h ' + (out.broker || '<BROKER>') + ' -t ' + shq(out.topic) + (out.sub ? ' -v' : ' -m ' + shq(out.payload));
            out.display = out.topic + (out.payload ? '  ←  ' + out.payload : '');
        } else {
            const scheme = cmd.scheme || set.scheme || 'http', port = cmd.port !== undefined && cmd.port !== null && cmd.port !== '' ? cmd.port : set.port;
            let host = fill(set.host || '{ip}', vars, { mode: 'text', missing: miss });
            if (port && !set.host) host += ':' + port;
            const path = fill(cmd.path, vars, { mode: 'path', raw: raw, missing: miss, empty: empty });
            out.path = path; out.host = host; out.scheme = scheme; out.url = scheme + '://' + host + path;
            const bt = cmd.bodyType || (cmd.body ? 'json' : '');
            out.bodyType = bt;
            if (cmd.body) out.body = fill(cmd.body, vars, { mode: bt === 'form' ? 'form' : (bt === 'json' ? 'json' : 'text'), raw: raw, missing: miss, empty: empty });
            const hd = Object.assign({}, set.headers || {}, cmd.headers || {});
            Object.keys(hd).forEach(k => { out.headers[k] = fill(hd[k], vars, { mode: 'text', missing: miss }); });
            out.display = out.method + ' ' + out.url;
            out.curl = curlOf(out, set); out.ps = psOf(out, set);
        }
        out.ok = miss.length === 0;
        return out;
    }
    function shq(s) { return "'" + str(s).replace(/'/g, "'\\''") + "'"; }
    function curlOf(r, set, exe) {
        const a = [exe ? 'curl.exe' : 'curl'];
        if (set.tls === 'insecure') a.push('-k');
        if (set.auth === 'digest') a.push('--digest -u admin:<PASSWORT>'); else if (set.auth === 'basic') a.push('-u admin:<PASSWORT>');
        if (r.method !== 'GET') a.push('-X ' + r.method);
        Object.keys(r.headers).forEach(k => a.push('-H ' + shq(k + ': ' + r.headers[k])));
        if (r.body) { if (r.bodyType === 'json') a.push('-H ' + shq('Content-Type: application/json')); a.push('-d ' + shq(r.body)); }
        a.push(shq(r.url));
        return a.join(' ');
    }
    function psOf(r, set) {
        if (set.auth === 'digest' || set.auth === 'basic') return curlOf(r, set, true);
        const q = s => "'" + str(s).replace(/'/g, "''") + "'", a = ['Invoke-RestMethod', '-Uri ' + q(r.url)];
        if (r.method !== 'GET') a.push('-Method ' + r.method.charAt(0) + r.method.slice(1).toLowerCase());
        const hk = Object.keys(r.headers);
        if (hk.length) a.push('-Headers @{' + hk.map(k => q(k) + '=' + q(r.headers[k])).join('; ') + '}');
        if (r.body) { a.push('-ContentType ' + q(r.bodyType === 'json' ? 'application/json' : 'application/x-www-form-urlencoded')); a.push('-Body ' + q(r.body)); }
        if (set.tls === 'insecure') a.push('-SkipCertificateCheck');
        return a.join(' ');
    }

    // ----- Prüfung einer Befehlsdefinition (Editor und Tests)
    function lintCmd(set, cmd) {
        const msg = [], err = [];
        const keys = (cmd.params || []).map(p => p.k), vkeys = (set.vars || []).map(v => v.k);
        const known = SYS_VARS.concat(keys, vkeys);
        keys.forEach((k, i) => { if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(str(k))) err.push('Parameter-Schlüssel „' + k + '“ ist ungültig (Buchstaben, Ziffern, _).'); if (keys.indexOf(k) !== i) err.push('Parameter „' + k + '“ kommt doppelt vor.'); });
        const texts = [cmd.path, cmd.body, cmd.topic, cmd.payload].concat(Object.values(set.headers || {}), Object.values(cmd.headers || {}), [set.host]).map(str);
        const used = {};
        texts.forEach(t => namesIn(t.replace(/\[\?|\?\]/g, '')).forEach(n => { used[n.split('.')[0]] = true; if (known.indexOf(n) < 0 && known.indexOf(n.split('.')[0]) < 0) err.push('Unbekannter Platzhalter {' + n + '}.'); }));
        keys.forEach(k => { if (!used[k]) msg.push('Parameter „' + k + '“ wird nicht verwendet.'); });
        (cmd.raw || []).forEach(k => { if (keys.indexOf(k) < 0) err.push('„raw“ nennt unbekannten Parameter ' + k + '.'); });
        if (!str(cmd.name).trim()) err.push('Der Name fehlt.');
        if (['read', 'write', 'danger'].indexOf(cmd.risk) < 0) err.push('Ungültige Risikostufe.');
        if (!CAT[cmd.cat]) err.push('Ungültige Kategorie.');
        const proto = cmd.proto || set.proto || 'http';
        if (proto === 'mqtt') { if (!str(cmd.topic).trim()) err.push('Das MQTT-Thema fehlt.'); }
        else {
            if (['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].indexOf(str(cmd.method || 'GET').toUpperCase()) < 0) err.push('Ungültige Methode.');
            if (!/^\//.test(str(cmd.path)) && !/^\{/.test(str(cmd.path))) err.push('Die Adresse ab IP muss mit „/“ beginnen.');
            if (cmd.body && (cmd.bodyType || 'json') === 'json') { const r = safe(() => resolveCmd(set, cmd, SAMPLE, {}), null); if (r) { try { JSON.parse(r.body.replace(/<[A-Z_.]+>/g, '0')); } catch (e) { err.push('Der Body ist kein gültiges JSON.'); } } }
        }
        return { errors: err, warnings: msg };
    }

    // ======================================================================
    // Regeln
    // ======================================================================
    const FIELDS = { vendor: 'Hersteller', gen: 'Generation', model: 'Modellnummer', app: 'App-Name (Gen2+)', kind: 'Art', channel: 'Kanal-Typ', hostname: 'Rechnername', name: 'Name' };
    const OPS = { is: 'ist', not: 'ist nicht', like: 'passt zu', notlike: 'passt nicht zu', gte: 'ist mindestens', lte: 'ist höchstens', has: 'hat', hasnot: 'hat nicht' };
    const OPS_FOR = { vendor: ['is', 'not'], gen: ['is', 'not', 'gte', 'lte'], model: ['like', 'notlike', 'is'], app: ['like', 'notlike', 'is'], kind: ['is', 'not'], channel: ['has', 'hasnot'], hostname: ['like', 'notlike'], name: ['like', 'notlike'] };
    const CH_TYPES = [['switch', 'Schalter'], ['light', 'Licht / Dimmer'], ['cover', 'Rollladen'], ['rgb', 'Farblicht'], ['input', 'Eingang'], ['power', 'Leistungsmessung'], ['temp', 'Temperatur'], ['hum', 'Feuchte']];
    function glob(pattern, val) { return str(pattern).split('|').some(alt => { const a = alt.trim(); if (!a) return false; return new RegExp('^' + a.replace(/[.+^${}()[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i').test(str(val)); }); }
    function fieldVal(d, f) {
        switch (f) {
            case 'vendor': return vendorOf(d); case 'gen': return Number(d.gen) || 0; case 'model': return str(d.model); case 'app': return str(d.app); case 'kind': return str(d.kind);
            case 'hostname': return str(d.hostname); case 'name': return [d.custom, d.name, d.modelName].map(str).filter(Boolean).join(' ');
            default: return '';
        }
    }
    function evalCond(d, c) {
        const v = str(c.v);
        if (c.f === 'channel') { const t = typesOf(v.replace(/\|/g, '|')), has = (d.channels || []).some(ch => t.indexOf(ch.type) >= 0); return c.op === 'has' ? has : !has; }
        const a = fieldVal(d, c.f);
        switch (c.op) {
            case 'is': return c.f === 'gen' ? a === Number(v) : v.toLowerCase().split('|').map(x => x.trim()).indexOf(str(a).toLowerCase()) >= 0;
            case 'not': return c.f === 'gen' ? a !== Number(v) : v.toLowerCase().split('|').map(x => x.trim()).indexOf(str(a).toLowerCase()) < 0;
            case 'like': return glob(v, a); case 'notlike': return !glob(v, a);
            case 'gte': return Number(a) >= Number(v); case 'lte': return Number(a) <= Number(v);
            default: return false;
        }
    }
    const condText = c => (FIELDS[c.f] || c.f) + ' ' + (OPS[c.op] || c.op) + ' „' + (c.f === 'channel' ? str(c.v).split('|').map(x => (CH_TYPES.find(t => t[0] === x.trim()) || [0, x])[1]).join(' oder ') : str(c.v)) + '“';
    function evalRule(r, d) { const parts = (r.when || []).map(c => ({ text: condText(c), ok: evalCond(d, c), cond: c })); return { ok: parts.length > 0 && parts.every(p => p.ok), parts: parts }; }
    const ruleActive = r => !lib().off.has(r.id) && lib().sets.has(r.set);

    /** Ergebnis für ein Gerät: { active:[{set, how:'auto'|'manual', rules:[…]}], suggest:[{set, rules}], removed:[set], matched:[{rule, parts}] } */
    function setsFor(d) {
        const L = lib(), ov = d.cmdSets || {}, add = Array.isArray(ov.add) ? ov.add : [], rem = Array.isArray(ov.remove) ? ov.remove : [];
        const matched = [], autoRules = {}, sugRules = {};
        L.rules.forEach(r => { if (!ruleActive(r)) return; const e = evalRule(r, d); if (!e.ok) return; matched.push({ rule: r, parts: e.parts }); (r.mode === 'suggest' ? sugRules : autoRules)[r.set] = (r.mode === 'suggest' ? sugRules : autoRules)[r.set] || []; (r.mode === 'suggest' ? sugRules : autoRules)[r.set].push(r); });
        const active = [], seen = {};
        Object.keys(autoRules).forEach(sid => { if (rem.indexOf(sid) >= 0) return; active.push({ set: L.sets.get(sid), how: 'auto', rules: autoRules[sid] }); seen[sid] = 1; });
        add.forEach(sid => { if (seen[sid] || !L.sets.has(sid)) return; active.push({ set: L.sets.get(sid), how: 'manual', rules: [] }); seen[sid] = 1; });
        const suggest = Object.keys(sugRules).filter(sid => !seen[sid] && rem.indexOf(sid) < 0).map(sid => ({ set: L.sets.get(sid), rules: sugRules[sid] }));
        const removed = rem.filter(sid => L.sets.has(sid) && autoRules[sid]).map(sid => L.sets.get(sid));
        return { active: active, suggest: suggest, removed: removed, matched: matched };
    }
    function addSetTo(devId, setId) { return updateDevice(devId, d => { const o = d.cmdSets = isObj(d.cmdSets) ? d.cmdSets : {}; o.add = (o.add || []).filter(x => x !== setId); o.remove = (o.remove || []).filter(x => x !== setId); if (!setsFor(Object.assign({}, d, { cmdSets: { add: [], remove: o.remove } })).active.some(a => a.set.id === setId)) o.add.push(setId); }); }
    function removeSetFrom(devId, setId) { return updateDevice(devId, d => { const o = d.cmdSets = isObj(d.cmdSets) ? d.cmdSets : {}; o.add = (o.add || []).filter(x => x !== setId); const auto = setsFor(Object.assign({}, d, { cmdSets: { add: [], remove: [] } })).active.some(a => a.set.id === setId); o.remove = (o.remove || []).filter(x => x !== setId); if (auto) o.remove.push(setId); }); }
    function resetSets(devId) { return updateDevice(devId, d => { delete d.cmdSets; }); }

    // ======================================================================
    // Stile
    // ======================================================================
    function injectStyles() {
        if (doc.getElementById('smc-style')) return;
        const st = h('style', { id: 'smc-style' });
        st.textContent = [
            '.smc-ov,.smc-ov *,.smc-block,.smc-block *{box-sizing:border-box}',
            '.smc-ov{position:fixed;inset:0;z-index:2147482400;display:flex;align-items:center;justify-content:center;pointer-events:none;font-family:"Segoe UI",Roboto,Arial,sans-serif;color:#fff;text-align:left}',
            '.smc-box{position:relative;display:flex;flex-direction:column;max-width:97vw;max-height:95vh;background:linear-gradient(160deg,rgba(38,12,12,.98),rgba(12,10,10,.99));border:1px solid rgba(255,80,80,.45);border-radius:16px;pointer-events:auto;box-shadow:0 30px 90px rgba(0,0,0,.92),0 0 0 1px rgba(0,0,0,.75),0 0 54px rgba(255,60,60,.2);outline:none}.smc-box.shw-drag{box-shadow:0 40px 120px rgba(0,0,0,.95),0 0 0 1px rgba(255,90,90,.6),0 0 70px rgba(255,60,60,.3);opacity:.96}',
            '.smc-head{display:flex;align-items:center;gap:12px;padding:12px 18px;border-bottom:1px solid rgba(255,255,255,.08)}.smc-head h2{margin:0;font-size:17px;font-weight:600;flex:1;color:#fff}',
            '.smc-x{border:0;background:rgba(255,255,255,.08);color:#fff;width:32px;height:32px;border-radius:50%;font-size:17px;cursor:pointer;padding:0}.smc-x:hover{background:rgba(255,255,255,.18)}',
            '.smc-btn{border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:#fff;border-radius:8px;padding:7px 13px;cursor:pointer;font:inherit;font-size:13px;margin:0;white-space:nowrap}.smc-btn:hover{background:rgba(255,255,255,.16)}.smc-btn:disabled{opacity:.4;cursor:default}',
            '.smc-btn.pri{background:rgba(255,70,70,.32);border-color:rgba(255,90,90,.7);font-weight:600}.smc-btn.pri:hover{background:rgba(255,70,70,.5)}.smc-btn.dan{border-color:rgba(255,90,90,.5);color:#ffb3b3}.smc-btn.sm{padding:3px 9px;font-size:12px}',
            '.smc-in{background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.2);color:#fff;border-radius:8px;padding:7px 10px;font:inherit;font-size:13.5px;margin:0;width:100%;min-width:0}.smc-in:focus{outline:none;border-color:rgba(255,90,90,.75);box-shadow:0 0 0 3px rgba(255,70,70,.2)}',
            'select.smc-in option{background:#1c1212;color:#fff}textarea.smc-in{resize:vertical;font-family:Consolas,"Courier New",monospace;font-size:12.5px}',
            '.smc-note{font-size:12.5px;opacity:.72;line-height:1.45;margin:6px 0}',
            '.smc-badge{font-size:11px;padding:2px 9px;border-radius:999px;background:rgba(255,255,255,.12);white-space:nowrap}.smc-badge.ok{background:rgba(46,204,113,.22);color:#c9ffd9}.smc-badge.warn{background:rgba(255,184,108,.22);color:#ffd9a3}.smc-badge.dan{background:rgba(255,90,90,.24);color:#ffb3b3}.smc-badge.blue{background:rgba(120,160,255,.22);color:#cfdcff}',
            '.smc-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483600;background:rgba(20,20,20,.96);color:#fff;border:1px solid rgba(255,255,255,.22);border-radius:10px;padding:10px 16px;font:13.5px "Segoe UI",Arial,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.6);max-width:92vw}',
            '.smc-menu{position:fixed;z-index:2147483300;min-width:220px;max-width:340px;max-height:60vh;overflow-y:auto;padding:6px;border-radius:12px;background:rgba(24,14,14,.98);border:1px solid rgba(255,80,80,.38);box-shadow:0 12px 40px rgba(0,0,0,.75);font:13.5px "Segoe UI",Arial,sans-serif;color:#fff}',
            '.smc-menu button{display:block;width:100%;text-align:left;border:0;background:transparent;color:#fff;padding:8px 10px;border-radius:8px;cursor:pointer;font:inherit;margin:0}.smc-menu button:hover{background:rgba(255,255,255,.1)}.smc-menu .grp{font-size:11px;letter-spacing:.06em;text-transform:uppercase;opacity:.55;padding:8px 10px 3px}.smc-menu input{margin:2px 2px 6px}',
            /* Befehlsblock */
            '.smc-block{color:#f3e9e9;font-size:13px}',
            '.smc-bh{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 8px}.smc-bh h4{margin:0;font-size:14px;flex:1;min-width:120px;color:#fff;font-weight:600}',
            '.smc-ident{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:8px 10px;margin:6px 0;font-size:12.5px;line-height:1.5}',
            '.smc-chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}',
            '.smc-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);font-size:12.5px;color:#fff}.smc-chip.auto{border-color:rgba(46,204,113,.5);background:rgba(46,204,113,.12)}.smc-chip.manual{border-color:rgba(255,184,108,.55);background:rgba(255,184,108,.12)}.smc-chip.sug{border-style:dashed;opacity:.85;cursor:pointer}.smc-chip.sug:hover{background:rgba(255,255,255,.14);opacity:1}',
            '.smc-chip button{border:0;background:transparent;color:inherit;cursor:pointer;padding:0 2px;font-size:14px;line-height:1;opacity:.7}.smc-chip button:hover{opacity:1}',
            '.smc-card{border:1px solid rgba(255,255,255,.12);border-radius:12px;background:rgba(0,0,0,.22);margin:10px 0;overflow:hidden}',
            '.smc-ch{display:flex;align-items:center;gap:8px;padding:9px 12px;background:rgba(255,255,255,.06);cursor:pointer}.smc-ch:hover{background:rgba(255,255,255,.1)}.smc-ch .t{font-weight:600;flex:1;min-width:0;overflow-wrap:anywhere}.smc-ch::before{content:"▸";opacity:.7;transition:transform .15s}.smc-card.open>.smc-ch::before{transform:rotate(90deg)}',
            '.smc-cb{display:none;padding:6px 12px 12px}.smc-card.open>.smc-cb{display:block}',
            '.smc-vars{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px 12px;margin:8px 0;padding:8px 10px;border-radius:10px;background:rgba(255,184,108,.07);border:1px solid rgba(255,184,108,.25)}.smc-vars label{font-size:11.5px;opacity:.85;display:block;margin-bottom:2px}',
            '.smc-cat{font-size:11px;letter-spacing:.07em;text-transform:uppercase;opacity:.6;font-weight:600;margin:14px 0 4px}',
            '.smc-cmd{position:relative;margin:12px 0;padding:12px 14px 12px 18px;border-radius:12px;background:linear-gradient(180deg,rgba(255,255,255,.08),rgba(255,255,255,.04));border:1px solid rgba(255,255,255,.17);box-shadow:0 6px 18px rgba(0,0,0,.55),0 1px 0 rgba(255,255,255,.06) inset;overflow:hidden}',
            '.smc-cmd:before{content:"";position:absolute;left:0;top:0;bottom:0;width:5px;background:#2ecc71;box-shadow:0 0 12px rgba(46,204,113,.55)}.smc-cmd.risk-write:before{background:#ffb86c;box-shadow:0 0 12px rgba(255,184,108,.55)}.smc-cmd.risk-danger:before{background:#ff5a5a;box-shadow:0 0 12px rgba(255,90,90,.7)}.smc-cmd.risk-danger{border-color:rgba(255,90,90,.38)}',
            '.smc-ctop{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.smc-ctop b{font-size:13.5px;font-weight:600}',
            '.smc-dot{width:9px;height:9px;border-radius:50%;flex:none;background:#2ecc71;box-shadow:0 0 6px rgba(46,204,113,.6)}.smc-dot.write{background:#ffb86c;box-shadow:0 0 6px rgba(255,184,108,.6)}.smc-dot.danger{background:#ff5a5a;box-shadow:0 0 6px rgba(255,90,90,.7)}',
            '.smc-ctrls{display:flex;flex-wrap:wrap;gap:8px 12px;margin:6px 0 2px}.smc-p{display:flex;flex-direction:column;gap:2px;font-size:11.5px;opacity:.95;min-width:96px}.smc-p>span{opacity:.75}.smc-p .smc-in{padding:4px 8px;font-size:12.5px}.smc-p input[type=color]{padding:0;height:30px;width:54px;border:0;background:transparent;cursor:pointer}.smc-p .rg{display:flex;align-items:center;gap:6px}.smc-p input[type=range]{width:120px;accent-color:#ff5a5a}.smc-p .rg .smc-in{width:70px}',
            '.smc-prev{display:flex;gap:8px;align-items:flex-start;margin:5px 0 3px;padding:6px 8px;border-radius:8px;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.08)}.smc-prev code{font:12px/1.45 Consolas,"Courier New",monospace;overflow-wrap:anywhere;word-break:break-all;flex:1;color:#e9dede;white-space:pre-wrap}.smc-prev code.miss{color:#ffd9a3}',
            '.smc-m{font:600 10.5px Consolas,monospace;padding:2px 6px;border-radius:5px;background:rgba(120,160,255,.25);color:#cfdcff;flex:none;margin-top:2px}.smc-m.POST,.smc-m.PUT,.smc-m.DELETE,.smc-m.PATCH{background:rgba(255,184,108,.25);color:#ffd9a3}.smc-m.MQTT{background:rgba(190,120,255,.25);color:#e6ccff}',
            '.smc-act{display:flex;gap:6px;flex-wrap:wrap;margin-top:4px}',
            '.smc-empty{padding:26px 12px;text-align:center;opacity:.75}',
            '.smc-bslot{display:inline-flex}',
            '.smc-prev{border:0!important;background:#040202!important;box-shadow:inset 0 2px 8px rgba(0,0,0,.9),inset 0 0 0 1px rgba(0,0,0,.65)}',
            '.smc-cnote{font-size:12px;opacity:.7;margin:3px 0 4px}.smc-more{padding:1px 10px;font-size:17px;line-height:1.1}',
            '.smc-settag{font:11px Consolas,monospace;opacity:.65;border:1px solid rgba(255,255,255,.2);border-radius:6px;padding:1px 6px}',
            '.smc-bh .smc-in{flex:1;min-width:140px}.smc-setf{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}',
            '.smc-fchip{border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.05);color:#ddd;border-radius:999px;padding:4px 11px;font:12.5px Consolas,monospace;cursor:pointer}.smc-fchip:hover{color:#fff;border-color:rgba(255,255,255,.4)}.smc-fchip.on{background:rgba(74,144,226,.24);border-color:#4a90e2;color:#fff}',
            '.smc-subtabs{display:flex;gap:2px;margin:10px 0 4px;border-bottom:1px solid rgba(255,255,255,.16);overflow-x:auto}.smc-subtab{position:relative;background:transparent;border:0;color:#aaa;padding:9px 12px;font:13px Consolas,"Courier New",monospace;cursor:pointer;white-space:nowrap;margin:0}.smc-subtab:hover{color:#fff}',
            '.smc-subtab[aria-selected="true"]{color:#4a90e2;font-weight:700}.smc-subtab[aria-selected="true"]:after{content:"";position:absolute;left:6px;right:6px;bottom:-1px;height:2px;background:#4a90e2;border-radius:2px}.smc-subtab .n{margin-left:6px;font-size:11px;opacity:.7}',
            '.smc-access{border:1px solid rgba(255,184,108,.3);border-radius:10px;background:rgba(255,184,108,.05);margin:8px 0}.smc-ahead{display:flex;width:100%;align-items:center;gap:8px;border:0!important;background:transparent!important}.smc-abody{display:none;padding:0 12px 10px}.smc-access.open .smc-abody{display:block}',
            '.smc-callout{border-radius:10px;padding:10px 12px;font-size:13px;line-height:1.45;border:1px solid rgba(255,184,77,.4);background:rgba(255,184,77,.07)}.smc-callout b{display:block;margin-bottom:2px}.smc-btn.ghost{background:transparent;border-color:rgba(255,255,255,.18)}',
            '.smc-btn.run{border-color:rgba(46,204,113,.55);background:rgba(46,204,113,.16);font-weight:600}.smc-btn.run:hover{background:rgba(46,204,113,.32)}.smc-btn.run:disabled{opacity:.45}',
            '.smc-run{margin-top:4px}',
            '.smc-conf{margin:6px 0;padding:9px 11px;border-radius:10px;border:1px solid rgba(255,184,108,.5);background:rgba(255,184,108,.1)}.smc-conf.dan{border-color:rgba(255,90,90,.65);background:rgba(255,60,60,.12)}',
            '.smc-resbox{margin:6px 0 2px;padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(0,0,0,.4)}',
            '.smc-rbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.smc-rhead{font-weight:600;font-size:13px;overflow-wrap:anywhere}.smc-rhead.ok{color:#8ff0b0}.smc-rhead.warn{color:#ffd9a3}.smc-rhead.dan{color:#ffb3b3}',
            '.smc-rpre,.smc-rmsg pre{margin:6px 0 2px;padding:8px 10px;border-radius:8px;background:rgba(0,0,0,.5);font:12px/1.45 Consolas,"Courier New",monospace;max-height:280px;overflow:auto;white-space:pre-wrap;word-break:break-word;color:#e9dede}',
            /* Bibliothek */
            '.smc-lib{width:1320px;height:min(92vh,880px);overflow:hidden;resize:both;min-width:640px;min-height:420px}',
            '.smc-body{flex:1;min-height:0;display:flex}',
            '.smc-left{width:232px;flex:none;border-right:1px solid rgba(255,255,255,.08);padding:10px;overflow-y:auto;display:flex;flex-direction:column;gap:4px}',
            '.smc-v{display:flex;align-items:center;gap:9px;padding:8px 10px;border-radius:10px;cursor:pointer;border:1px solid transparent}.smc-v:hover{background:rgba(255,255,255,.08)}.smc-v.on{background:rgba(255,70,70,.22);border-color:rgba(255,90,90,.5)}.smc-v .ic{font-size:20px;width:26px;text-align:center}.smc-v .tx{flex:1;min-width:0}.smc-v .tx b{display:block;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.smc-v .tx small{opacity:.65;font-size:11.5px}',
            '.smc-mid{width:360px;flex:none;border-right:1px solid rgba(255,255,255,.08);display:flex;flex-direction:column;min-height:0}',
            '.smc-tabs{display:flex;gap:4px;padding:10px 12px 0}.smc-tab{padding:7px 14px;border-radius:9px 9px 0 0;border:1px solid transparent;background:rgba(255,255,255,.05);color:#d8d0d0;cursor:pointer;font:inherit;font-size:13px}.smc-tab.on{background:rgba(255,70,70,.25);border-color:rgba(255,90,90,.5);color:#fff;box-shadow:0 2px 0 #ff5a5a}',
            '.smc-list{flex:1;min-height:0;overflow-y:auto;padding:8px 10px 12px}',
            '.smc-li{padding:9px 11px;border-radius:10px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.04);margin:5px 0;cursor:pointer}.smc-li:hover{background:rgba(255,255,255,.1)}.smc-li.on{background:rgba(255,70,70,.2);border-color:rgba(255,90,90,.55)}.smc-li b{font-size:13px;display:block;overflow-wrap:anywhere}.smc-li .s{display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;font-size:11.5px;opacity:.85}.smc-li.off{opacity:.5}',
            '.smc-right{flex:1;min-width:0;overflow-y:auto;padding:14px 18px 22px}',
            '.smc-right h3{margin:0 0 4px;font-size:17px;color:#fff}.smc-sec{font-size:11px;letter-spacing:.07em;text-transform:uppercase;opacity:.6;font-weight:600;margin:16px 0 6px}',
            '.smc-row{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;padding:7px 8px;border-radius:9px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.03);margin:4px 0}.smc-row .n{display:flex;gap:7px;align-items:center;flex-wrap:wrap}.smc-row code{display:block;font:11.5px Consolas,monospace;opacity:.8;overflow-wrap:anywhere;margin-top:2px}.smc-row.hid{opacity:.5}',
            '.smc-f{margin:9px 0}.smc-f>label{display:block;font-size:12px;opacity:.8;margin-bottom:3px}.smc-f .hint{font-size:11.5px;opacity:.6;margin-top:2px}',
            '.smc-g2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.smc-g3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px}',
            '.smc-ph{display:flex;gap:5px;flex-wrap:wrap;margin:4px 0}.smc-ph button{border:1px dashed rgba(255,255,255,.3);background:transparent;color:#ddd;border-radius:6px;font:12px Consolas,monospace;padding:2px 7px;cursor:pointer}.smc-ph button:hover{background:rgba(255,255,255,.12)}',
            '.smc-pe{display:grid;grid-template-columns:90px 1fr 110px 90px 28px;gap:6px;align-items:center;margin:4px 0}.smc-pe .smc-in{padding:5px 7px;font-size:12.5px}',
            '.smc-cond{display:grid;grid-template-columns:150px 140px 1fr 28px;gap:6px;margin:5px 0}',
            '.smc-sw{position:relative;display:inline-block;width:40px;height:22px;flex:none;vertical-align:middle;margin:0}.smc-sw input{position:absolute;opacity:0;width:100%;height:100%;margin:0;cursor:pointer;z-index:1}.smc-sw span{position:absolute;inset:0;border-radius:11px;background:rgba(255,255,255,.2);transition:background .15s}.smc-sw span::after{content:"";position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .15s}.smc-sw input:checked+span{background:#e0423f}.smc-sw input:checked+span::after{transform:translateX(18px)}',
            '.smc-pvbox{border:1px solid rgba(46,204,113,.35);background:rgba(46,204,113,.07);border-radius:10px;padding:8px 10px;margin:10px 0;font-size:12.5px}.smc-pvbox.bad{border-color:rgba(255,90,90,.5);background:rgba(255,90,90,.08)}.smc-pvbox ul{margin:4px 0 0 16px;padding:0}',
            '.smc-lnk{color:#cfdcff;text-decoration:none;font-size:12px}.smc-lnk:hover{text-decoration:underline}',
            '@media(max-width:1180px){.smc-lib{width:97vw}.smc-mid{width:300px}.smc-left{width:190px}}',
            '@media(max-width:860px){.smc-body{flex-direction:column;overflow-y:auto}.smc-left,.smc-mid{width:auto;border-right:0;border-bottom:1px solid rgba(255,255,255,.08);max-height:240px}.smc-left{flex-direction:row;overflow-x:auto;max-height:none}.smc-v{flex:none}.smc-pe{grid-template-columns:1fr 1fr}.smc-cond{grid-template-columns:1fr 1fr}.smc-g3,.smc-g2{grid-template-columns:1fr}}'
        ].join('\n');
        doc.head.appendChild(st);
    }
    function overlay(cls, title) {
        injectStyles();
        const ov = h('div', { class: 'smc-ov' }), box = h('div', { class: 'smc-box ' + cls, role: 'dialog', 'aria-label': title, tabindex: '-1' });
        const x = h('button', { class: 'smc-x', type: 'button', 'aria-label': 'Schließen', title: 'Schließen (Esc)', text: '×' });
        const head = h('div', { class: 'smc-head' }, h('h2', { text: title }), x);
        box.appendChild(head); ov.appendChild(box); doc.body.appendChild(ov);
        const st = { onClose: null }, win = global.SmartHomeWin ? global.SmartHomeWin.attach(ov, box, head, 'smc.' + String(cls).split(' ')[0]) : null;
        const close = () => { if (!ov.parentNode) return; ov.remove(); if (win) win.detach(); if (st.onClose) st.onClose(); };
        box.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !doc.querySelector('.smc-menu')) { ev.stopPropagation(); close(); } });
        x.addEventListener('click', close); setTimeout(() => { try { box.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 0);
        return { ov: ov, box: box, head: head, close: close, st: st };
    }
    function openMenu(anchor, build) {
        injectStyles(); const old = doc.querySelector('.smc-menu'); if (old) old.remove();
        const m = h('div', { class: 'smc-menu' }); build(m, () => m.remove()); doc.body.appendChild(m);
        const r = anchor.getBoundingClientRect(), W = global.innerWidth, H = global.innerHeight;
        m.style.left = Math.max(8, Math.min(W - m.offsetWidth - 8, r.left)) + 'px';
        const below = H - r.bottom - 8, top = below >= Math.min(m.offsetHeight, 240) ? r.bottom + 4 : Math.max(8, r.top - m.offsetHeight - 4);
        m.style.top = top + 'px';
        const offf = ev => { if (!m.contains(ev.target)) { m.remove(); doc.removeEventListener('pointerdown', offf, true); } };
        setTimeout(() => doc.addEventListener('pointerdown', offf, true), 0);
        return m;
    }

    // ======================================================================
    // Befehlsblock (im Gerätedetail)
    // ======================================================================

    // ======================================================================
    // Ausführen über den Shelly-Helfer (ab Version 1.1): ▶ Ausführen je Befehl
    // ======================================================================
    const config = { devicePort: null, mqttPort: null };                                  // nur für automatische Tests
    const PW = Object.create(null);                                                       // Geräte-Passwörter (Digest/Basic): nur Arbeitsspeicher
    const canExec = () => { const U = global.KioskUsers; return !U || typeof U.can !== 'function' || U.can('smarthome', 'exec'); };
    function devPassword(dev) { if (!dev) return ''; if (PW[dev.id]) return PW[dev.id]; try { return (SH() && SH().scanPassword && SH().scanPassword()) || ''; } catch (e) { return ''; } }
    function buildExec(set, cmd, dev, values, confirm) {
        const r = resolveCmd(set, cmd, dev, values); if (!r.ok) return null;
        let req;
        if (r.proto === 'mqtt') req = { proto: 'mqtt', mqtt: { broker: r.broker, topic: r.topic, payload: r.payload, action: r.sub ? 'subscribe' : 'publish', user: r.mqttUser, pass: r.mqttPass, waitMs: 4000 } };
        else req = { proto: 'http', method: r.method, url: r.url, headers: r.headers, body: r.body || '', bodyType: r.bodyType || '', auth: r.auth, user: 'admin', password: (r.auth === 'digest' || r.auth === 'basic') ? devPassword(dev) : '', tlsInsecure: r.tls === 'insecure', timeoutMs: 8000 };
        if (confirm) req.confirm = true;
        if (req.mqtt && config.mqttPort) req.mqtt.devicePort = config.mqttPort; else if (config.devicePort) req.devicePort = config.devicePort;
        return req;
    }
    // Test-Markierungen: ✓ nach erfolgreichem Ausführen (HTTP 2xx bzw. MQTT gesendet), ✗ bei "unbekannt/nicht unterstützt" (400/404/405/501)
    const testedOf = (setId, cmdId) => (loadUser().tested || {})[setId + '/' + cmdId] || null;
    function recordTested(setId, cmdId, dev, res) {
        let state = null;
        if (res && res.ok) { if (res.kind === 'mqtt') state = 'ok'; else if (res.status >= 200 && res.status < 300) state = 'ok'; else if ([400, 404, 405, 501].indexOf(res.status) >= 0) state = 'bad'; }
        if (!state) return;
        const rec = { at: new Date().toISOString(), model: str(dev && (dev.modelName || dev.model)), status: res.status || 0 };
        const u = loadUser(); const k = setId + '/' + cmdId; const o = u.tested[k] = u.tested[k] || {}; o[state] = rec;
        try { global.localStorage.setItem(LS_KEY, JSON.stringify(u)); } catch (e) { return; }
        CACHE = null; if (LIB.win && LIB.win.ov.isConnected) emit();
    }
    const fmtWhen = iso => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–'; };
    function stateBadge(setId, cmd) {
        const t = testedOf(setId, cmd.id);
        if (t && t.ok) return h('span', { class: 'smc-badge ok', title: 'Erfolgreich ausgeführt am ' + fmtWhen(t.ok.at) + (t.ok.model ? ' an ' + t.ok.model : '') + (t.bad ? ' (bei ' + (t.bad.model || 'einem anderen Gerät') + ' kam ein Fehler ' + t.bad.status + ')' : ''), text: '✓ getestet' });
        if (t && t.bad) return h('span', { class: 'smc-badge dan', title: 'Das Gerät (' + (t.bad.model || '?') + ') meldete am ' + fmtWhen(t.bad.at) + ' Fehler ' + t.bad.status + ': Befehl wird dort nicht unterstützt oder passt nicht zur Firmware.', text: '✗ Fehler ' + t.bad.status });
        if (cmd.unv) return h('span', { class: 'smc-badge warn', title: 'In der Hersteller-Dokumentation nicht nachgelesen – mit ▶ Ausführen einmal ausprobieren.', text: '◔ ungeprüft' });
        return null;
    }
    function resultView(rec, onClose) {
        const r = rec.res || {}, box = h('div', { class: 'smc-resbox' });
        let cls = 'ok', head;
        if (!r.ok) { cls = 'dan'; head = '✗ ' + (r.message || 'Fehler'); }
        else if (r.kind === 'mqtt') head = r.action === 'publish' ? '✓ MQTT-Nachricht gesendet' : '✓ Abonniert' + ((r.messages || []).length ? ' – ' + r.messages.length + ' Nachricht(en)' : ' – keine Nachricht');
        else if (r.status >= 200 && r.status < 300) head = '✓ ' + r.status + ' ' + (r.statusText || 'OK');
        else if (r.status === 401 || (r.status >= 300 && r.status < 500)) { cls = 'warn'; head = '⚠ ' + r.status + ' ' + (r.statusText || ''); }
        else { cls = 'dan'; head = '✗ ' + r.status + ' ' + (r.statusText || ''); }
        const bar = h('div', { class: 'smc-rbar' }, h('span', { class: 'smc-rhead ' + cls, text: head.trim() }), r.ms !== undefined ? h('span', { class: 'smc-note', style: 'margin:0', text: r.ms + ' ms' }) : null, h('span', { style: 'flex:1' }), h('span', { class: 'smc-note', style: 'margin:0', text: fmtWhen(rec.at) }));
        box.appendChild(bar);
        if (r.hint) box.appendChild(h('div', { class: 'smc-note', text: 'ℹ ' + r.hint }));
        let copy = '';
        if (r.ok && r.kind === 'mqtt' && r.action === 'subscribe') {
            (r.messages || []).forEach(m => { box.appendChild(h('div', { class: 'smc-rmsg' }, h('b', { text: m.topic + (m.retained ? '  (gespeichert)' : '') }), h('pre', { text: (() => { try { return JSON.stringify(JSON.parse(m.payload), null, 2); } catch (e) { return m.payload; } })() }))); copy += m.topic + '\n' + m.payload + '\n'; });
            if (r.note) box.appendChild(h('div', { class: 'smc-note', text: r.note }));
        } else if (r.ok && r.kind === 'http') {
            let txt = '';
            if (r.json !== undefined) txt = JSON.stringify(r.json, null, 2); else txt = str(r.body);
            copy = txt; const shown = txt.length > 6000 ? txt.slice(0, 6000) + '\n… (gekürzt, ' + txt.length + ' Zeichen; „Kopieren“ übernimmt alles)' : txt;
            if (txt) box.appendChild(h('pre', { class: 'smc-rpre', text: shown })); else box.appendChild(h('div', { class: 'smc-note', text: 'Leere Antwort.' }));
            if (r.truncated) box.appendChild(h('div', { class: 'smc-note', text: 'Die Antwort war sehr lang und wurde gekürzt.' }));
        }
        const acts = h('div', { class: 'smc-act', style: 'margin-top:4px' });
        if (copy) acts.append(h('button', { class: 'smc-btn sm', type: 'button', text: '📋 Antwort kopieren', onclick: () => copyText(copy) }));
        acts.append(h('button', { class: 'smc-btn sm', type: 'button', text: '✕ Schließen', onclick: onClose }));
        box.appendChild(acts); return box;
    }
    /** Knopf ▶ Ausführen samt Bestätigung und Ergebnisfeld. o: { set(), cmd(), dev(), vals(), key, st, record(bool), onAfter() } */
    function makeRunner(o) {
        const btn = h('button', { class: 'smc-btn sm run', type: 'button' }), box = h('div', { class: 'smc-run' }), pane = h('div'), conf = h('div');
        box.append(conf, pane);
        let running = false;
        const block = () => btn.closest('.smc-block');
        const busy = v => { const b = block(); if (b) b.__busy = v; };
        function reason() {
            const d = o.dev(); if (!canExec()) return 'Dafür fehlt das Recht „Befehle an Geräte senden“ (Benutzerverwaltung).';
            if (!d || d.id === '__sample') return 'Wähle ein echtes Gerät aus dem Inventar.';
            const r = resolveCmd(o.set(), o.cmd(), d, o.vals()); if (!r.ok) return 'Es fehlen Angaben: ' + r.missing.join(', ') + '.'; return '';
        }
        function refresh() { const why = reason(); btn.disabled = running || !!why; btn.textContent = running ? '⏳ läuft …' : '▶ Ausführen'; btn.title = why || 'Sendet diesen Befehl jetzt an das Gerät und zeigt die Antwort an.'; }
        function render() { pane.replaceChildren(); const rec = o.st.res[o.key]; if (rec) pane.appendChild(resultView(rec, () => { delete o.st.res[o.key]; render(); })); }
        function ask(danger) {
            conf.replaceChildren(); const cmd = o.cmd(), r = resolveCmd(o.set(), cmd, o.dev(), o.vals());
            const go = h('button', { class: 'smc-btn sm pri', type: 'button', text: danger ? 'Trotzdem senden' : 'Jetzt senden' }), no = h('button', { class: 'smc-btn sm', type: 'button', text: 'Abbrechen', onclick: () => conf.replaceChildren() });
            const c = h('div', { class: 'smc-conf' + (danger ? ' dan' : '') }, h('b', { text: danger ? '⚠ Vorsicht: Dieser Befehl kann Einstellungen zurücksetzen oder etwas löschen.' : 'Dieser Befehl ändert etwas am Gerät.' }),
                h('div', { class: 'smc-note', text: 'Wird gesendet an ' + (r.proto === 'mqtt' ? 'den MQTT-Broker ' + r.broker + ': ' + r.topic : (r.host || '') + ': ' + r.method + ' ' + r.path) }), cmd.note ? h('div', { class: 'smc-note', text: 'ℹ ' + cmd.note }) : null);
            if (danger) { const typed = h('input', { class: 'smc-in', placeholder: 'Zur Bestätigung „JA“ eingeben', style: 'max-width:230px', 'aria-label': 'Bestätigung' }); go.disabled = true; typed.addEventListener('input', () => { go.disabled = typed.value.trim().toUpperCase() !== 'JA'; }); typed.addEventListener('keydown', e => { if (e.key === 'Enter' && !go.disabled) go.click(); }); c.append(typed); setTimeout(() => typed.focus(), 30); }
            go.addEventListener('click', () => { conf.replaceChildren(); run(danger); });
            c.append(h('div', { class: 'smc-act', style: 'margin-top:6px' }, go, no)); conf.append(c);
        }
        async function run(confirm) {
            const d = o.dev(), cmd = o.cmd(), set = o.set(); running = true; refresh(); busy(true);
            const req = buildExec(set, cmd, d, o.vals(), confirm); let res;
            if (!req) res = { ok: false, error: 'missing', message: 'Es fehlen Angaben für diesen Befehl.' };
            else if (SH() && SH().execRequest) res = await SH().execRequest(req); else res = { ok: false, error: 'no-module', message: 'Die Geräteverwaltung (smarthome.shelly.js) ist nicht geladen.' };
            running = false;
            if (res && res.error === 'confirm-required' && !confirm) { busy(false); refresh(); return ask(true); }          // der Helfer hält den Befehl für gefährlich
            o.st.res[o.key] = { at: new Date().toISOString(), res: res, name: cmd.name };
            if (o.record !== false) recordTested(set.id, cmd.id, d, res);
            busy(false); render(); refresh(); if (o.onAfter) o.onAfter(res);
        }
        btn.addEventListener('click', () => { const risk = o.cmd().risk; if (risk === 'read') return run(false); ask(risk === 'danger'); });
        refresh(); render();
        return { btn: btn, box: box, refresh: refresh, render: render, run: run };
    }
    async function testAllReads(set, dev, st, btn, quiet) {
        const list = set.cmds.filter(c => c.risk === 'read' && (c.proto || set.proto || 'http') !== 'mqtt');
        if (!list.length) { toast('In diesem Set gibt es keine Lese-Befehle zum Testen.'); return; }
        if (!canExec()) { toast('Dafür fehlt das Recht „Befehle an Geräte senden“.'); return; }
        const block = btn.closest('.smc-block'); if (block) block.__busy = true; btn.disabled = true;
        let ok = 0, bad = 0, skip = 0, i = 0, stopMsg = '';
        for (const c of list) {
            i++; btn.textContent = '⏳ ' + i + '/' + list.length + ' …';
            const key = set.id + '/' + c.id, vals = st.vals[key] || {};
            const req = buildExec(set, c, dev, vals, false); if (!req) { skip++; continue; }
            const res = await SH().execRequest(req);
            if (res && ['helper-missing', 'helper-old', 'helper-lost', 'disabled', 'busy'].indexOf(res.error) >= 0 && !res.status) { if (res.error !== 'busy') { stopMsg = res.message; break; } }
            st.res[key] = { at: new Date().toISOString(), res: res, name: c.name }; recordTested(set.id, c.id, dev, res);
            if (res.ok && res.status >= 200 && res.status < 300) ok++; else bad++;
            if (!res.ok && res.error === 'network' && /Keine Antwort|abgelehnt|nicht erreichbar/.test(res.message || '') && i >= 2 && ok === 0) { stopMsg = 'Das Gerät antwortet nicht: ' + res.message; break; }
        }
        if (quiet) return { ok: ok, bad: bad, skip: skip, stopMsg: stopMsg };
        if (block) { block.__busy = false; buildBlock(block, block.getAttribute('data-dev')); }
        toast(stopMsg ? 'Abgebrochen: ' + stopMsg : 'Test fertig: ' + ok + ' erfolgreich, ' + bad + ' mit Fehler/Hinweis' + (skip ? ', ' + skip + ' übersprungen (Angaben fehlen)' : '') + '.');
    }

    const BLOCKS = new Set(), BST = Object.create(null);
    const bstOf = id => BST[id] || (BST[id] = { open: {}, vals: {}, q: '', why: false, init: false, res: {} });
    function renderBlock(deviceId) {
        injectStyles();
        const el = h('div', { class: 'smc-block', 'data-dev': deviceId });
        BLOCKS.add(el); buildBlock(el, deviceId); return el;
    }
    function renderSetPanel(deviceId) { injectStyles(); const el = h('div', { class: 'smc-block smc-sets', 'data-dev': deviceId, 'data-kind': 'sets' }); BLOCKS.add(el); buildSetPanel(el, deviceId); return el; }
    const rebuild = el => (el.getAttribute('data-kind') === 'sets' ? buildSetPanel : buildBlock)(el, el.getAttribute('data-dev'));
    // Neu aufbauen – aber nie mitten in einer Eingabe (sonst gehen getippte Parameter verloren); dann nach dem Verlassen des Felds
    const typing = el => el.contains(doc.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(doc.activeElement.tagName);
    function refreshBlocks() {
        BLOCKS.forEach(el => {
            if (!el.isConnected) { BLOCKS.delete(el); return; }
            if (el.__busy) return;
            if (typing(el)) {
                if (!el.__defer) { el.__defer = true; el.addEventListener('focusout', function f() { setTimeout(() => { if (typing(el)) return; el.removeEventListener('focusout', f); el.__defer = false; if (el.isConnected && !el.__busy) rebuild(el); }, 0); }); }
                return;
            }
            rebuild(el);
        });
    }
    on(refreshBlocks);
    // Tastatur: Elemente mit role="button" (Chips, Listeneinträge) reagieren auf Enter und Leertaste wie Knöpfe
    doc.addEventListener('keydown', ev => {
        const t = ev.target; if (!t || !t.getAttribute || (ev.key !== 'Enter' && ev.key !== ' ')) return;
        if (t.getAttribute('role') !== 'button' || t.tagName === 'BUTTON' || !t.closest('.smc-ov,.smc-block,.smc-menu')) return;
        ev.preventDefault(); t.click();
    });
    (function a11yStyle() { if (!doc.head || doc.getElementById('smc-a11y')) return; const st = doc.createElement('style'); st.id = 'smc-a11y'; st.textContent = '.smc-ov :focus-visible,.smc-block :focus-visible,.smc-menu :focus-visible{outline:2px solid #4a90e2;outline-offset:2px}'; doc.head.appendChild(st); })();
    function paramControl(p, dev, vals, upd) {
        const cur = vals[p.k] !== undefined ? vals[p.k] : defaultValue(p, dev);
        let ctl, wrap = h('label', { class: 'smc-p' }, h('span', { text: str(p.label || p.k) + (p.unit ? ' (' + p.unit + ')' : '') + (p.opt ? ' – optional' : '') }));
        const set = v => { vals[p.k] = v; upd(); };
        if (p.type === 'channel') {
            const cs = channelsFor(dev, p.of);
            if (cs.length) { ctl = h('select', { class: 'smc-in', 'aria-label': p.label }); cs.forEach(c => { const o = h('option', { value: String(c.idx), text: chLabel(c) }); if (Number(cur) === c.idx) o.selected = true; ctl.appendChild(o); }); ctl.addEventListener('change', () => set(Number(ctl.value))); }
            else { ctl = h('input', { class: 'smc-in', type: 'number', min: '0', max: '15', step: '1', value: str(cur), 'aria-label': p.label }); ctl.addEventListener('input', () => set(ctl.value)); }
        } else if (p.type === 'bool') {
            wrap = h('label', { class: 'smc-p' }, h('span', { text: str(p.label || p.k) }));
            const i = h('input', { type: 'checkbox', role: 'switch', 'aria-label': p.label }); i.checked = cur === true || cur === 'true'; i.addEventListener('change', () => set(i.checked));
            ctl = h('span', { class: 'smc-sw' }, i, h('span'));
        } else if (p.type === 'enum') {
            ctl = h('select', { class: 'smc-in', 'aria-label': p.label }); (p.options || []).forEach(o => { const op = h('option', { value: str(o[0]), text: str(o[1]) }); if (str(cur) === str(o[0])) op.selected = true; ctl.appendChild(op); }); ctl.addEventListener('change', () => set(ctl.value));
        } else if (p.type === 'color') {
            ctl = h('input', { type: 'color', value: '#' + hex6(cur), 'aria-label': p.label }); ctl.addEventListener('input', () => set(ctl.value));
        } else if (p.type === 'int' && !p.opt && Number(p.max) - Number(p.min) <= 1000 && isFinite(p.min) && isFinite(p.max)) {
            const rg = h('input', { type: 'range', min: str(p.min), max: str(p.max), step: str(p.step || 1), value: str(cur), 'aria-label': p.label }), nb = h('input', { class: 'smc-in', type: 'number', min: str(p.min), max: str(p.max), step: str(p.step || 1), value: str(cur) });
            rg.addEventListener('input', () => { nb.value = rg.value; set(rg.value); }); nb.addEventListener('input', () => { rg.value = nb.value; set(nb.value); });
            ctl = h('span', { class: 'rg' }, rg, nb);
        } else if (p.type === 'int') {
            ctl = h('input', { class: 'smc-in', type: 'number', min: str(p.min), max: str(p.max), step: str(p.step || 1), placeholder: p.opt ? 'leer = weglassen' : '', value: str(cur), 'aria-label': p.label }); ctl.addEventListener('input', () => set(ctl.value));
        } else {
            ctl = h('input', { class: 'smc-in', type: 'text', placeholder: str(p.hint), value: str(cur), 'aria-label': p.label }); ctl.addEventListener('input', () => set(ctl.value));
        }
        wrap.appendChild(ctl); return wrap;
    }
    function copyMenu(anchor, r) {
        openMenu(anchor, (m, close) => {
            const item = (t, txt) => m.appendChild(h('button', { type: 'button', text: t, onclick: () => { close(); copyText(txt); } }));
            if (r.proto === 'mqtt') { item('📋 mosquitto-Befehl', r.line); item('📋 Nur das Thema', r.topic); if (r.payload) item('📋 Nur die Nachricht', r.payload); }
            else { item('📋 Adresse (URL)', r.url); item('📋 curl-Befehl', r.curl); item('📋 PowerShell', r.ps); if (r.body) item('📋 Nur den Body', r.body); }
        });
    }
    // ---- Befehlskarte (1.3): eine eigene Karte je Befehl, Farbbalken nach Risiko, URL als eingelassenes Feld
    const SUBS = [['', 'Alle'], ['steuern', 'Steuern'], ['status', 'Status lesen'], ['konfig', 'Konfiguration'], ['system', 'System']];
    function cmdRow(set, cmd, dev, st, refreshers, el) {
        const key = set.id + '/' + cmd.id, vals = st.vals[key] || (st.vals[key] = {}), risk = cmd.risk || 'write';
        const card = h('div', { class: 'smc-cmd risk-' + risk, 'data-cmd': cmd.id, role: 'group', 'aria-label': cmd.name });
        const slot = h('span', { class: 'smc-bslot' }), fillSlot = () => { slot.replaceChildren(); const b = stateBadge(set.id, cmd); if (b) slot.appendChild(b); };
        const more = h('button', { class: 'smc-btn sm ghost smc-more', type: 'button', 'aria-label': 'Mehr zu „' + cmd.name + '“', title: 'Kopieren, Bibliothek …', text: '⋯' });
        const top = h('div', { class: 'smc-ctop' }, h('b', { text: cmd.name }), slot,
            risk === 'danger' ? h('span', { class: 'smc-badge dan', text: 'Vorsicht' }) : (risk === 'write' ? h('span', { class: 'smc-badge warn', text: 'ändert etwas' }) : h('span', { class: 'smc-badge ok', text: 'nur lesen' })),
            cmd._user ? h('span', { class: 'smc-badge blue', text: 'eigen' }) : (cmd._edited ? h('span', { class: 'smc-badge blue', text: 'angepasst' }) : null), h('span', { style: 'flex:1' }), more);
        const ctrls = h('div', { class: 'smc-ctrls' }), prev = h('div', { class: 'smc-prev' }), act = h('div', { class: 'smc-act' });
        fillSlot(); let last = null, runner = null;
        const upd = () => {
            last = resolveCmd(set, cmd, dev, vals); prev.replaceChildren();
            prev.appendChild(h('span', { class: 'smc-m ' + (last.proto === 'mqtt' ? 'MQTT' : last.method), text: last.proto === 'mqtt' ? (last.sub ? 'SUB' : 'MQTT') : last.method }));
            prev.appendChild(h('code', { class: last.ok ? '' : 'miss', text: last.proto === 'mqtt' ? last.display : (last.url + (last.body ? '\n' + last.body : '')), title: last.ok ? '' : 'Es fehlen Angaben: ' + last.missing.join(', ') }));
            if (runner) runner.refresh();
        };
        (cmd.params || []).forEach(p => ctrls.appendChild(paramControl(p, dev, vals, upd)));
        more.addEventListener('click', ev => { const r = last; openMenu(ev.currentTarget, (m, close) => {
            const item = (t, fn) => m.appendChild(h('button', { type: 'button', text: t, onclick: () => { close(); fn(); } }));
            if (r) { if (r.proto === 'mqtt') { item('\uD83D\uDCCB mosquitto-Befehl kopieren', () => copyText(r.line)); item('\uD83D\uDCCB Thema kopieren', () => copyText(r.topic)); if (r.payload) item('\uD83D\uDCCB Nachricht kopieren', () => copyText(r.payload)); }
                else { item('\uD83D\uDCCB Adresse (URL) kopieren', () => copyText(r.url)); item('\uD83D\uDCCB curl-Befehl kopieren', () => copyText(r.curl)); item('\uD83D\uDCCB PowerShell kopieren', () => copyText(r.ps)); if (r.body) item('\uD83D\uDCCB Body kopieren', () => copyText(r.body)); } }
            item('\uD83D\uDCDA In der Bibliothek ansehen', () => openLibrary({ set: set.id })); if (set.src) item('\uD83D\uDCD6 Hersteller-Dokumentation', () => global.open(set.src, '_blank', 'noopener,noreferrer'));
        }); });
        runner = makeRunner({ set: () => set, cmd: () => cmd, dev: () => dev, vals: () => vals, key: key, st: st, onAfter: fillSlot });
        act.append(runner.btn);
        card.append(...[top, cmd.note ? h('div', { class: 'smc-cnote', text: cmd.note }) : null, ctrls, prev, act, runner.box].filter(Boolean)); refreshers.push(upd); upd(); return card;
    }
    /** Zugang & Variablen (Passwörter, Tokens, IDs) – eingeklappt, damit der Block ruhig bleibt */
    function accessPanel(sets, dev, st, refreshers, el) {
        const items = sets.filter(s => s.auth === 'digest' || s.auth === 'basic' || (s.vars || []).length); if (!items.length) return null;
        const sys = sysVars(dev); let miss = 0;
        items.forEach(s => (s.vars || []).forEach(v => { if (!filled(varValue(s, v, dev, sys)) && !v.def) miss++; }));
        const box = h('div', { class: 'smc-access' + (st.accessOpen ? ' open' : '') });
        const head = h('button', { class: 'smc-btn sm ghost smc-ahead', type: 'button', 'aria-expanded': st.accessOpen ? 'true' : 'false' }, h('span', { text: '\uD83D\uDD11 Zugang & Variablen' }), miss ? h('span', { class: 'smc-badge warn', text: '⚠ ' + miss + ' fehlen' }) : h('span', { class: 'smc-badge', text: 'ok' }), h('span', { style: 'flex:1' }), h('span', { text: st.accessOpen ? '▾' : '▸' }));
        head.addEventListener('click', () => { st.accessOpen = !st.accessOpen; box.classList.toggle('open', st.accessOpen); head.setAttribute('aria-expanded', st.accessOpen ? 'true' : 'false'); head.lastChild.textContent = st.accessOpen ? '▾' : '▸'; });
        const body = h('div', { class: 'smc-abody' });
        if (items.some(s => s.auth === 'digest' || s.auth === 'basic')) {                  // ein Geräte-Passwort für alle Sets dieses Geräts
            const pw = h('input', { class: 'smc-in', type: 'password', autocomplete: 'off', placeholder: 'nur nötig, wenn am Gerät ein Passwort gesetzt ist', value: PW[dev.id] || '', 'aria-label': 'Passwort des Geräts' });
            pw.addEventListener('input', () => { PW[dev.id] = pw.value; refreshers.forEach(f => f()); });
            body.appendChild(h('div', { class: 'smc-vars', style: 'margin-top:8px' }, h('div', null, h('label', { text: 'Passwort des Geräts \uD83D\uDD12 (Benutzer „admin“)' }), pw)));
        }
        items.filter(s => (s.vars || []).length).forEach(set => {
            body.appendChild(h('div', { class: 'smc-cat', style: 'margin-top:8px', text: set.name }));
            const grid = h('div', { class: 'smc-vars' });
            (set.vars || []).forEach(v => {
                const inp = h('input', { class: 'smc-in', type: v.secret ? 'password' : 'text', autocomplete: 'off', placeholder: v.secret ? 'wird nicht gespeichert' : str(v.hint), value: v.secret ? (SECRETS[vkey(set, v)] || '') : varValue(set, v, dev, sysVars(dev)), 'aria-label': v.label });
                inp.addEventListener('input', () => { const val = inp.value; if (v.secret) SECRETS[vkey(set, v)] = val; else { clearTimeout(inp.__t); inp.__t = setTimeout(() => { el.__busy = true; setVarValue(dev.id, set, v, val); refreshers.forEach(f => f()); setTimeout(() => { el.__busy = false; }, 200); }, 350); } refreshers.forEach(f => f()); });
                grid.appendChild(h('div', null, h('label', { text: v.label + (v.secret ? ' \uD83D\uDD12' : '') + (v.global ? ' (für alle Geräte)' : '') }), inp));
            });
            body.appendChild(grid);
        });
        body.appendChild(h('div', { class: 'smc-note', text: 'Passwörter und Tokens werden nicht gespeichert und müssen nach dem Neuladen neu eingetragen werden.' }));
        box.append(head, body); return box;
    }
    async function testSets(sets, dev, st, btn, el) {
        if (!canExec()) { toast('Dafür fehlt das Recht „Befehle an Geräte senden“.'); return; }
        el.__busy = true; btn.disabled = true; let ok = 0, bad = 0, skip = 0, stopMsg = '';
        for (const s of sets) { const r = (await testAllReads(s, dev, st, btn, true)) || { ok: 0, bad: 0, skip: 0, stopMsg: '' }; ok += r.ok; bad += r.bad; skip += r.skip; if (r.stopMsg) { stopMsg = r.stopMsg; break; } }
        el.__busy = false; buildBlock(el, el.getAttribute('data-dev'));
        toast(stopMsg ? 'Abgebrochen: ' + stopMsg : 'Test fertig: ' + ok + ' erfolgreich, ' + bad + ' mit Fehler/Hinweis' + (skip ? ', ' + skip + ' übersprungen (Angaben fehlen)' : '') + '.');
    }
    function buildBlock(el, id) {
        const dev = deviceById(id), st = bstOf(id); el.replaceChildren();
        if (!dev) { el.appendChild(h('div', { class: 'smc-empty', text: 'Gerät nicht gefunden.' })); return; }
        const info = setsFor(dev), manage = canEdit(), refreshers = [];
        if (!info.active.length) {
            el.appendChild(h('div', { class: 'smc-callout' }, h('b', { text: 'Noch keine Befehle für dieses Gerät' }), 'Es passt keine Regel. Wähle in der Übersicht ein Set oder lege eine Regel an, damit solche Geräte künftig automatisch erkannt werden.',
                h('div', { class: 'smc-act', style: 'margin-top:8px' }, manage ? h('button', { class: 'smc-btn sm', type: 'button', text: '＋ Regel für dieses Gerät anlegen', onclick: () => openLibrary({ newRuleFor: id }) }) : null, h('button', { class: 'smc-btn sm', type: 'button', text: '\uD83D\uDCDA Bibliothek', onclick: () => openLibrary({ vendor: vendorOf(dev) }) }))));
            return;
        }
        let sets = info.active.map(a => a.set); if (st.setF && !sets.some(s => s.id === st.setF)) st.setF = ''; const allSets = sets; if (st.setF) sets = sets.filter(s => s.id === st.setF);
        const q = st.q.trim().toLowerCase(), pool = [];
        sets.forEach(s => s.cmds.forEach(c => { if (q && (c.name + ' ' + str(c.path) + ' ' + str(c.topic) + ' ' + str(c.id) + ' ' + str(c.note)).toLowerCase().indexOf(q) < 0) return; pool.push({ s: s, c: c }); }));
        const cnt = { '': pool.length }; pool.forEach(x => { cnt[x.c.cat] = (cnt[x.c.cat] || 0) + 1; });
        if (st.sub && !cnt[st.sub]) st.sub = '';
        // Kopfzeile
        const search = h('input', { class: 'smc-in', type: 'search', placeholder: 'Befehle suchen …', 'aria-label': 'Befehle suchen', value: st.q });
        search.addEventListener('input', () => { clearTimeout(search.__t); search.__t = setTimeout(() => { st.q = search.value; el.__busy = false; buildBlock(el, id); const nq = el.querySelector('input[type=search]'); if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); } }, 200); });
        el.appendChild(h('div', { class: 'smc-bh' }, search, h('button', { class: 'smc-btn sm', type: 'button', text: '\uD83D\uDCDA Bibliothek', onclick: () => openLibrary({ vendor: vendorOf(dev) }) })));
        // Set-Auswahl (nur wenn mehrere Sets aktiv)
        if (allSets.length > 1) {
            const row = h('div', { class: 'smc-setf', role: 'group', 'aria-label': 'Befehls-Set' });
            const chip = (sid, label) => h('button', { class: 'smc-fchip' + ((st.setF || '') === sid ? ' on' : ''), type: 'button', 'aria-pressed': (st.setF || '') === sid ? 'true' : 'false', text: label, onclick: () => { st.setF = sid; buildBlock(el, id); } });
            row.append(chip('', 'Alle Sets'), ...allSets.map(s => chip(s.id, s.name.replace(/^Gen\d\+? · /, '')))); el.appendChild(row);
        }
        // Unter-Reiter
        const tabs = h('div', { class: 'smc-subtabs', role: 'tablist', 'aria-label': 'Art der Befehle' });
        SUBS.forEach(([k, label]) => { const n = cnt[k] || 0; if (k && !n) return; tabs.appendChild(h('button', { class: 'smc-subtab', type: 'button', role: 'tab', 'aria-selected': (st.sub || '') === k ? 'true' : 'false', onclick: () => { st.sub = k; buildBlock(el, id); } }, label, h('span', { class: 'n', text: String(n) }))); });
        el.appendChild(tabs);
        // Zugang und Test
        const acc = accessPanel(sets, dev, st, refreshers, el); if (acc) el.appendChild(acc);
        const testable = sets.filter(s => (s.proto || 'http') !== 'mqtt' && s.cmds.some(c => c.risk === 'read')), nRead = testable.reduce((n, s) => n + s.cmds.filter(c => c.risk === 'read').length, 0);
        if (nRead && (!st.sub || st.sub === 'status')) {
            const tb = h('button', { class: 'smc-btn sm', type: 'button', text: '▶ ' + nRead + ' Lese-Befehle testen', title: 'Sendet nur Befehle, die nichts verändern (Status, Info …), nacheinander an dieses Gerät und merkt sich, welche funktionieren.', disabled: !canExec() || dev.id === '__sample' });
            tb.addEventListener('click', () => testSets(testable, dev, st, tb, el)); el.appendChild(h('div', { class: 'smc-act', style: 'margin:8px 0 2px' }, tb, h('span', { class: 'smc-note', style: 'margin:0;align-self:center', text: 'Ändert nichts am Gerät.' })));
        }
        // Karten
        const shown = pool.filter(x => !st.sub || x.c.cat === st.sub);
        if (!shown.length) { el.appendChild(h('div', { class: 'smc-empty', text: q ? 'Keine Befehle für diesen Suchbegriff.' : 'Keine Befehle.' })); return; }
        CATS.forEach(([k, label]) => {
            const grp = shown.filter(x => x.c.cat === k); if (!grp.length) return;
            if (!st.sub) el.appendChild(h('div', { class: 'smc-cat', text: label + ' · ' + grp.length }));
            grp.forEach(x => { const c = cmdRow(x.s, x.c, dev, st, refreshers, el); if (allSets.length > 1 && !st.setF) c.querySelector('.smc-ctop').insertBefore(h('span', { class: 'smc-settag', text: x.s.name.replace(/^Gen\d\+? · /, '') }), c.querySelector('.smc-ctop').children[1]); el.appendChild(c); });
        });
    }
    /** Übersicht-Baustein: „Erkannt als“, Warum, zugeordnete Sets, Vorschläge (früher oben im Reiter „Befehle“) */
    function buildSetPanel(el, id) {
        const dev = deviceById(id), st = bstOf(id); el.replaceChildren();
        if (!dev) { el.appendChild(h('div', { class: 'smc-empty', text: 'Gerät nicht gefunden.' })); return; }
        const info = setsFor(dev), ven = vendorById(vendorOf(dev)), manage = canEdit();
        // Erkannt als
        const facts = [ven.name, Number(dev.gen) ? 'Gen' + dev.gen : '', dev.modelName || dev.model, dev.kindLabel].filter(Boolean).join(' · ');
        const chT = {}; (dev.channels || []).forEach(c => { chT[c.type] = (chT[c.type] || 0) + 1; });
        const ident = h('div', { class: 'smc-ident' }, h('b', { text: 'Erkannt als: ' }), doc.createTextNode(facts || '–'),
            h('button', { class: 'smc-btn sm', type: 'button', style: 'margin-left:8px', text: st.why ? '▾ Warum?' : '▸ Warum?', onclick: () => { st.why = !st.why; buildSetPanel(el, id); } }));
        if (st.why) {
            const ul = h('div', { style: 'margin-top:6px' });
            ul.appendChild(h('div', { class: 'smc-note', text: 'Merkmale: Hersteller ' + ven.name + ' · Generation ' + (dev.gen || '–') + ' · Modell ' + (dev.model || '–') + (dev.app ? ' · App ' + dev.app : '') + ' · Kanäle: ' + (Object.keys(chT).length ? Object.keys(chT).map(t => ((CH_TYPES.find(x => x[0] === t) || [0, t])[1]) + (chT[t] > 1 ? ' ×' + chT[t] : '')).join(', ') : 'keine gelesen') }));
            if (!info.matched.length) ul.appendChild(h('div', { class: 'smc-note', text: 'Keine Regel trifft zu.' }));
            info.matched.forEach(m => ul.appendChild(h('div', { class: 'smc-note', style: 'margin:3px 0' }, h('b', { text: (m.rule.mode === 'suggest' ? '💡 Vorschlag: ' : '✓ ') + m.rule.name }), doc.createTextNode(' → ' + (setById(m.rule.set) || { name: m.rule.set }).name + ' (' + m.parts.map(p => p.text).join('; ') + ')'))));
            if (dev.cmdSets && ((dev.cmdSets.add || []).length || (dev.cmdSets.remove || []).length)) ul.appendChild(h('div', { class: 'smc-note', text: 'Von Hand angepasst: ' + ((dev.cmdSets.add || []).length ? (dev.cmdSets.add.length + ' hinzugefügt') : '') + ((dev.cmdSets.add || []).length && (dev.cmdSets.remove || []).length ? ', ' : '') + ((dev.cmdSets.remove || []).length ? (dev.cmdSets.remove.length + ' entfernt') : '') }));
            ident.appendChild(ul);
        }
        el.appendChild(ident);
        // Zuordnung
        const chips = h('div', { class: 'smc-chips' });
        info.active.forEach(a => chips.appendChild(h('span', { class: 'smc-chip ' + (a.how === 'auto' ? 'auto' : 'manual'), title: a.how === 'auto' ? 'Automatisch zugeordnet durch: ' + a.rules.map(r => r.name).join('; ') : 'Von Hand hinzugefügt' }, h('span', { text: (a.how === 'auto' ? '✓ ' : '✋ ') + a.set.name }), manage ? h('button', { type: 'button', 'aria-label': 'Set entfernen', title: 'Set für dieses Gerät entfernen', text: '×', onclick: () => { removeSetFrom(id, a.set.id); } }) : null)));
        if (manage) chips.appendChild(h('button', { class: 'smc-btn sm', type: 'button', text: '＋ Set wählen …', onclick: ev => pickSet(ev.currentTarget, dev, info) }));
        if (dev.cmdSets && ((dev.cmdSets.add || []).length || (dev.cmdSets.remove || []).length) && manage) chips.appendChild(h('button', { class: 'smc-btn sm', type: 'button', text: '↺ Automatik wiederherstellen', onclick: () => resetSets(id) }));
        el.appendChild(chips);
        if (info.suggest.length) { const sg = h('div', { class: 'smc-chips' }, h('span', { class: 'smc-note', style: 'margin:0', text: 'Passt eventuell auch:' })); info.suggest.forEach(s => sg.appendChild(h('span', { class: 'smc-chip sug', role: 'button', tabindex: '0', title: 'Hinzufügen', onclick: () => { if (manage) addSetTo(id, s.set.id); } }, '＋ ' + s.set.name))); el.appendChild(sg); }
        if (info.removed.length) el.appendChild(h('div', { class: 'smc-note', text: 'Entfernt: ' + info.removed.map(s => s.name).join(', ') }));
        if (!info.active.length) {
            el.appendChild(h('div', { class: 'smc-ident', style: 'border-color:rgba(255,184,108,.4)' }, h('b', { text: 'Keine automatische Zuordnung. ' }), doc.createTextNode('Wähle oben ein Set oder lege eine Regel an, damit solche Geräte künftig automatisch erkannt werden. '),
                manage ? h('button', { class: 'smc-btn sm', type: 'button', text: '＋ Regel für dieses Gerät anlegen', onclick: () => openLibrary({ newRuleFor: id }) }) : null));
            return;
        }
    }
    function pickSet(anchor, dev, info) {
        const act = {}; info.active.forEach(a => { act[a.set.id] = 1; });
        openMenu(anchor, (m, close) => {
            const q = h('input', { class: 'smc-in', type: 'search', placeholder: 'Set suchen …', 'aria-label': 'Set suchen' }); m.appendChild(q);
            const list = h('div'); m.appendChild(list);
            const draw = () => {
                list.replaceChildren(); const t = q.value.trim().toLowerCase(); const own = vendorOf(dev);
                vendors().slice().sort((a, b) => (a.id === own ? -1 : 0) - (b.id === own ? -1 : 0)).forEach(v => {
                    const ss = setsOf(v.id).filter(s => !act[s.id] && (!t || (s.name + ' ' + v.name).toLowerCase().indexOf(t) >= 0)); if (!ss.length) return;
                    list.appendChild(h('div', { class: 'grp', text: v.icon + ' ' + v.name }));
                    ss.forEach(s => list.appendChild(h('button', { type: 'button', text: s.name, onclick: () => { close(); addSetTo(dev.id, s.id); } })));
                });
                if (!list.childNodes.length) list.appendChild(h('div', { class: 'smc-note', style: 'padding:8px', text: 'Keine weiteren Sets.' }));
            };
            q.addEventListener('input', draw); draw(); setTimeout(() => q.focus(), 20);
        });
    }

    // ======================================================================
    // Bibliothek – Fenster
    // ======================================================================
    const LIB = { win: null, vendor: null, tab: 'sets', sel: null, mode: 'view', draft: null, q: '', sample: null, run: { res: {} } };
    function openLibrary(o) {
        o = o || {};
        injectStyles();
        if (o.vendor) { LIB.vendor = o.vendor; LIB.tab = 'sets'; }
        if (o.set) { const s = setById(o.set); if (s) { LIB.vendor = s.vendor; LIB.tab = 'sets'; LIB.sel = { type: 'set', id: s.id }; LIB.mode = 'view'; } }
        if (o.tab) LIB.tab = o.tab;
        if (!LIB.vendor) LIB.vendor = (vendors()[0] || {}).id;
        if (o.newRuleFor) { const d = deviceById(o.newRuleFor); if (d) { LIB.vendor = vendorOf(d); LIB.tab = 'rules'; LIB.mode = 'editRule'; LIB.draft = { id: uid('r.'), vendor: vendorOf(d), name: 'Regel für ' + (d.modelName || d.model || displayName(d)), set: '', mode: 'auto', when: [{ f: 'vendor', op: 'is', v: vendorOf(d) }].concat(d.model ? [{ f: 'model', op: 'like', v: d.model }] : []), _new: true, _for: d.id }; } }
        if (LIB.win && LIB.win.ov.isConnected) { renderLib(); return; }
        const w = overlay('smc-lib', '📚 Befehlsbibliothek'); LIB.win = w;
        const onChange = () => { if (LIB.win && LIB.win.ov.isConnected && !LIB.win.__lock) renderLib(); };
        on(onChange); w.st.onClose = () => { LIB.win = null; off(onChange); };
        const body = h('div', { class: 'smc-body' }, h('div', { class: 'smc-left', id: 'smc-left' }), h('div', { class: 'smc-mid', id: 'smc-mid' }), h('div', { class: 'smc-right', id: 'smc-right' }));
        const tools = h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' },
            h('button', { class: 'smc-btn sm', type: 'button', text: '＋ Hersteller', onclick: () => { if (!canEdit()) return deny(); LIB.mode = 'editVendor'; LIB.draft = { id: '', name: '', icon: '🔧', color: '#9aa4b2', url: '', desc: '', _new: true }; renderLib(); } }),
            h('button', { class: 'smc-btn sm', type: 'button', text: '⬇ Exportieren', onclick: exportLib }), h('button', { class: 'smc-btn sm', type: 'button', text: '⬆ Importieren', onclick: () => { if (!canEdit()) return deny(); fileIn.click(); } }));
        const fileIn = h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none' }); fileIn.addEventListener('change', () => { if (fileIn.files[0]) importLib(fileIn.files[0]); fileIn.value = ''; });
        w.head.insertBefore(tools, w.head.lastChild); w.head.insertBefore(fileIn, w.head.lastChild);
        w.box.appendChild(body); renderLib();
    }
    const deny = () => toast('Für diesen Benutzer ist das Bearbeiten nicht freigegeben.');
    function exportLib() {
        const U = loadUser(), blob = new Blob([JSON.stringify(Object.assign({ format: 'smarthome-befehle', exportedAt: new Date().toISOString() }, U), null, 2)], { type: 'application/json' });
        const a = h('a', { href: URL.createObjectURL(blob), download: 'smarthome-befehle.json' }); doc.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 400);
    }
    function importLib(file) {
        const rd = new FileReader();
        rd.onload = () => {
            let j = null; try { j = JSON.parse(String(rd.result)); } catch (e) { toast('Die Datei ist keine gültige JSON-Datei.'); return; }
            if (!isObj(j) || j.format !== 'smarthome-befehle') { toast('Das ist keine Befehlsbibliothek (smarthome-befehle).'); return; }
            const rep = importData(j); toast('Importiert: ' + rep.text + '.');
        };
        rd.readAsText(file);
    }
    function importData(j) {
        const rep = { vendors: 0, sets: 0, rules: 0, ext: 0 };
        mutate(u => {
            const mergeById = (dst, src, key) => (Array.isArray(src) ? src : []).forEach(x => { if (!isObj(x) || !x.id) return; const i = dst.findIndex(y => y.id === x.id); if (i >= 0) dst[i] = x; else dst.push(x); rep[key]++; });
            mergeById(u.vendors, j.vendors, 'vendors'); mergeById(u.sets, j.sets, 'sets'); mergeById(u.rules, j.rules, 'rules');
            if (isObj(j.ext)) Object.keys(j.ext).forEach(k => { u.ext[k] = j.ext[k]; rep.ext++; });
            if (Array.isArray(j.ruleOff)) j.ruleOff.forEach(x => { if (u.ruleOff.indexOf(x) < 0) u.ruleOff.push(x); });
            if (isObj(j.gvars)) Object.assign(u.gvars, j.gvars);
            if (isObj(j.tested)) Object.keys(j.tested).forEach(k => { const a = u.tested[k] || {}, b = j.tested[k] || {}; u.tested[k] = Object.assign({}, a, b); });
        });
        rep.text = rep.vendors + ' Hersteller, ' + rep.sets + ' Sets, ' + rep.rules + ' Regeln, ' + rep.ext + ' Anpassungen'; return rep;
    }
    function renderLib() {
        const w = LIB.win; if (!w || !w.ov.isConnected) return;
        const L = lib(), devs = devices();
        // ---- links
        const left = w.box.querySelector('#smc-left'); left.replaceChildren();
        const unassigned = devs.filter(d => !d.hidden && !setsFor(d).active.length);
        vendors().forEach(v => {
            const nSets = setsOf(v.id).length, nDev = devs.filter(d => vendorOf(d) === v.id && !d.hidden).length;
            left.appendChild(h('div', { class: 'smc-v' + (LIB.vendor === v.id && LIB.mode !== 'unassigned' ? ' on' : ''), role: 'button', tabindex: '0', onclick: () => { LIB.vendor = v.id; LIB.mode = 'view'; LIB.sel = null; renderLib(); } },
                h('span', { class: 'ic', text: v.icon }), h('span', { class: 'tx' }, h('b', { text: v.name }), h('small', { text: nSets + ' Sets · ' + nDev + ' Geräte' }))));
        });
        left.appendChild(h('div', { class: 'smc-v' + (LIB.mode === 'unassigned' ? ' on' : ''), role: 'button', tabindex: '0', style: 'margin-top:8px;border-style:dashed;border-color:rgba(255,184,108,.4)', onclick: () => { LIB.mode = 'unassigned'; LIB.sel = null; renderLib(); } },
            h('span', { class: 'ic', text: '🧭' }), h('span', { class: 'tx' }, h('b', { text: 'Nicht zugeordnet' }), h('small', { text: unassigned.length + ' Geräte ohne Befehle' }))));
        // ---- Mitte
        const mid = w.box.querySelector('#smc-mid'); mid.replaceChildren();
        const ven = vendorById(LIB.vendor);
        if (LIB.mode !== 'unassigned') {
            const nRules = rulesAll().filter(r => r.vendor === LIB.vendor).length;
            mid.appendChild(h('div', { class: 'smc-tabs' }, h('button', { class: 'smc-tab' + (LIB.tab === 'sets' ? ' on' : ''), type: 'button', text: 'Sets (' + setsOf(LIB.vendor).length + ')', onclick: () => { LIB.tab = 'sets'; LIB.mode = 'view'; LIB.sel = null; renderLib(); } }), h('button', { class: 'smc-tab' + (LIB.tab === 'rules' ? ' on' : ''), type: 'button', text: 'Regeln (' + nRules + ')', onclick: () => { LIB.tab = 'rules'; LIB.mode = 'view'; LIB.sel = null; renderLib(); } })));
            const sb = h('div', { style: 'display:flex;gap:6px;padding:8px 12px 0' }, h('input', { class: 'smc-in', type: 'search', placeholder: LIB.tab === 'sets' ? 'Sets suchen …' : 'Regeln suchen …', value: LIB.q, 'aria-label': 'Suchen' }),
                h('button', { class: 'smc-btn sm pri', type: 'button', text: LIB.tab === 'sets' ? '＋ Set' : '＋ Regel', onclick: () => { if (!canEdit()) return deny(); if (LIB.tab === 'sets') { LIB.mode = 'editSet'; LIB.draft = { id: uid('s.'), vendor: LIB.vendor, name: '', desc: '', proto: 'http', scheme: 'http', port: '', auth: 'none', vars: [], cmds: [], _new: true }; } else { LIB.mode = 'editRule'; LIB.draft = { id: uid('r.'), vendor: LIB.vendor, name: '', set: '', mode: 'auto', when: [{ f: 'vendor', op: 'is', v: LIB.vendor }], _new: true }; } renderLib(); } }));
            const qin = sb.querySelector('input'); let qt = 0; qin.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { LIB.q = qin.value; renderMidList(); }, 150); });
            mid.appendChild(sb); mid.appendChild(h('div', { class: 'smc-list', id: 'smc-list' })); renderMidList();
        } else mid.appendChild(h('div', { class: 'smc-list' }, h('div', { class: 'smc-note', style: 'padding:6px', text: 'Geräte, auf die keine Regel passt und denen kein Set zugeordnet wurde. Rechts siehst du sie und kannst eine Regel anlegen oder ein Set zuweisen.' })));
        // ---- rechts
        renderRight();
        function renderMidList() {
            const list = w.box.querySelector('#smc-list'); if (!list) return; list.replaceChildren(); const q = LIB.q.trim().toLowerCase();
            if (LIB.tab === 'sets') {
                const ss = setsOf(LIB.vendor).filter(s => !q || (s.name + ' ' + s.desc).toLowerCase().indexOf(q) >= 0);
                ss.forEach(s => { const n = devs.filter(d => !d.hidden && setsFor(d).active.some(a => a.set.id === s.id)).length;
                    list.appendChild(h('div', { class: 'smc-li' + (LIB.sel && LIB.sel.type === 'set' && LIB.sel.id === s.id ? ' on' : ''), role: 'button', tabindex: '0', onclick: () => { LIB.sel = { type: 'set', id: s.id }; LIB.mode = 'view'; renderLib(); } }, h('b', { text: s.name }),
                        h('div', { class: 's' }, h('span', { class: 'smc-badge', text: s.cmds.length + ' Befehle' }), n ? h('span', { class: 'smc-badge ok', text: n + ' Geräte' }) : null, s.user ? h('span', { class: 'smc-badge blue', text: 'eigen' }) : (s._ext ? h('span', { class: 'smc-badge blue', text: 'erweitert' }) : null), (s.proto || 'http') === 'mqtt' ? h('span', { class: 'smc-badge', text: 'MQTT' }) : null))); });
                if (!ss.length) list.appendChild(h('div', { class: 'smc-empty', text: 'Keine Sets.' }));
            } else {
                const rs = rulesAll().filter(r => r.vendor === LIB.vendor && (!q || r.name.toLowerCase().indexOf(q) >= 0));
                rs.forEach(r => { const n = devs.filter(d => !d.hidden && evalRule(r, d).ok).length, off = L.off.has(r.id);
                    list.appendChild(h('div', { class: 'smc-li' + (LIB.sel && LIB.sel.type === 'rule' && LIB.sel.id === r.id ? ' on' : '') + (off ? ' off' : ''), role: 'button', tabindex: '0', onclick: () => { LIB.sel = { type: 'rule', id: r.id }; LIB.mode = 'view'; renderLib(); } }, h('b', { text: r.name }),
                        h('div', { class: 's' }, h('span', { class: 'smc-badge ' + (r.mode === 'suggest' ? 'warn' : 'ok'), text: r.mode === 'suggest' ? 'Vorschlag' : 'automatisch' }), h('span', { class: 'smc-badge', text: n + ' Geräte' }), off ? h('span', { class: 'smc-badge dan', text: 'aus' }) : null, r.user ? h('span', { class: 'smc-badge blue', text: 'eigen' }) : null))); });
                if (!rs.length) list.appendChild(h('div', { class: 'smc-empty', text: 'Keine Regeln.' }));
            }
        }
    }

    // ---------------------------------------------------------------- rechte Seite
    function field(label, input, hint) { return h('div', { class: 'smc-f' }, h('label', { text: label }), input, hint ? h('div', { class: 'hint', text: hint }) : null); }
    function sampleDevice() { return (LIB.sample && deviceById(LIB.sample)) || null; }
    function renderRight() {
        const w = LIB.win, right = w.box.querySelector('#smc-right'); right.replaceChildren();
        const keepTop = 0; right.scrollTop = keepTop;
        if (LIB.mode === 'editVendor') return vendorEditor(right);
        if (LIB.mode === 'editSet') return setEditor(right);
        if (LIB.mode === 'editCmd') return cmdEditor(right);
        if (LIB.mode === 'editRule') return ruleEditor(right);
        if (LIB.mode === 'unassigned') return unassignedView(right);
        if (LIB.sel && LIB.sel.type === 'set' && setById(LIB.sel.id)) return setView(right, setById(LIB.sel.id));
        if (LIB.sel && LIB.sel.type === 'rule') { const r = rulesAll().find(x => x.id === LIB.sel.id); if (r) return ruleView(right, r); }
        const v = vendorById(LIB.vendor);
        right.append(h('h3', { text: v.icon + ' ' + v.name }), h('div', { class: 'smc-note', text: v.desc || 'Hersteller ohne Beschreibung.' }), v.url ? h('a', { class: 'smc-lnk', href: v.url, target: '_blank', rel: 'noopener noreferrer', text: '📖 ' + v.url }) : null,
            h('div', { class: 'smc-pvbox', style: 'margin-top:16px' }, h('b', { text: 'So funktioniert es' }), h('ul', null, h('li', { text: 'Ein Set bündelt Befehle für eine Art von Geräten (z. B. „Gen2+ · Schalter“).' }), h('li', { text: 'Regeln erkennen anhand der gescannten Merkmale, welche Sets zu einem Gerät passen.' }), h('li', { text: 'Mitgelieferte Sets bleiben unverändert – du kannst Befehle ergänzen, anpassen, ausblenden oder ein Set kopieren.' }), h('li', { text: 'Ein Befehl beginnt „ab IP-Adresse“: z. B. /rpc/Switch.Set?id={ch}&on=true. Schema und Anschluss stehen im Set.' }))),
            canEdit() ? h('div', { class: 'smc-act', style: 'margin-top:12px' }, v.user ? h('button', { class: 'smc-btn', type: 'button', text: '✏️ Hersteller bearbeiten', onclick: () => { LIB.mode = 'editVendor'; LIB.draft = Object.assign({}, v); renderLib(); } }) : null, v.user ? h('button', { class: 'smc-btn dan', type: 'button', text: '🗑 Hersteller löschen', onclick: () => deleteVendor(v) }) : null) : null);
    }
    function deleteVendor(v) {
        const n = setsOf(v.id).length;
        if (!global.confirm('Hersteller „' + v.name + '“ mit allen eigenen Sets (' + n + ') und Regeln löschen?')) return;
        mutate(u => { u.vendors = u.vendors.filter(x => x.id !== v.id); u.sets = u.sets.filter(s => s.vendor !== v.id); u.rules = u.rules.filter(r => r.vendor !== v.id); }); LIB.vendor = (vendors()[0] || {}).id; LIB.sel = null;
    }
    function vendorEditor(right) {
        const d = LIB.draft, nm = h('input', { class: 'smc-in', value: d.name, placeholder: 'z. B. Eigene Marke' }), ic = h('input', { class: 'smc-in', value: d.icon, maxlength: '4' }), co = h('input', { type: 'color', value: d.color || '#9aa4b2', style: 'height:34px;width:60px;border:0;background:transparent' }),
            ur = h('input', { class: 'smc-in', value: d.url, placeholder: 'https://…' }), de = h('textarea', { class: 'smc-in', rows: '3' }); de.value = d.desc || '';
        right.append(h('h3', { text: d._new ? 'Neuer Hersteller' : 'Hersteller bearbeiten' }), field('Name', nm), h('div', { class: 'smc-g2' }, field('Symbol (Emoji)', ic), field('Farbe', co)), field('Webseite / Dokumentation', ur), field('Beschreibung', de),
            h('div', { class: 'smc-act' }, h('button', { class: 'smc-btn pri', type: 'button', text: 'Speichern', onclick: () => {
                const name = nm.value.trim(); if (!name) { toast('Bitte einen Namen eingeben.'); return; }
                const id = d._new ? slug(name) || uid('v') : d.id; if (d._new && vendorById(id) && lib().vendors.has(id)) { toast('Diesen Hersteller gibt es schon.'); return; }
                mutate(u => { const v = { id: id, name: name, icon: ic.value || '🔧', color: co.value, url: ur.value.trim(), desc: de.value.trim() }; const i = u.vendors.findIndex(x => x.id === id); if (i >= 0) u.vendors[i] = v; else u.vendors.push(v); });
                LIB.vendor = id; LIB.mode = 'view'; LIB.draft = null; toast('Hersteller gespeichert.'); } }), h('button', { class: 'smc-btn', type: 'button', text: 'Abbrechen', onclick: () => { LIB.mode = 'view'; LIB.draft = null; renderLib(); } })));
    }

    // ---- Set ansehen
    function setView(right, set) {
        const L = lib(), devs = devices().filter(d => !d.hidden), manage = canEdit(), ven = vendorById(set.vendor);
        const owner = set.user ? 'user' : 'built';
        right.append(h('h3', { text: set.name }), h('div', { class: 'smc-chips' }, h('span', { class: 'smc-badge', text: ven.icon + ' ' + ven.name }), h('span', { class: 'smc-badge', text: (set.proto || 'http') === 'mqtt' ? 'MQTT' : str(set.scheme || 'http').toUpperCase() + (set.port ? ' · Port ' + set.port : '') + (set.host ? ' · Host ' + set.host : '') }),
            set.auth && set.auth !== 'none' ? h('span', { class: 'smc-badge', text: 'Anmeldung: ' + set.auth }) : null, set.user ? h('span', { class: 'smc-badge blue', text: 'eigenes Set' }) : h('span', { class: 'smc-badge', text: 'mitgeliefert' }), set.src ? h('a', { class: 'smc-lnk', href: set.src, target: '_blank', rel: 'noopener noreferrer', text: '📖 Dokumentation' }) : null),
            h('div', { class: 'smc-note', text: set.desc || '' }));
        if (manage) {
            const act = h('div', { class: 'smc-act' }, h('button', { class: 'smc-btn pri', type: 'button', text: '＋ Befehl', onclick: () => { LIB.mode = 'editCmd'; LIB.draft = { set: set.id, cmd: { id: uid('c'), name: '', cat: 'steuern', risk: 'write', method: 'GET', path: '/', params: [], note: '' }, _new: true }; renderLib(); } }));
            if (set.user) { act.append(h('button', { class: 'smc-btn', type: 'button', text: '✏️ Eigenschaften', onclick: () => { LIB.mode = 'editSet'; LIB.draft = clone(L.U.sets.find(s => s.id === set.id) || set); renderLib(); } }), h('button', { class: 'smc-btn dan', type: 'button', text: '🗑 Set löschen', onclick: () => { if (global.confirm('Set „' + set.name + '“ löschen?')) { mutate(u => { u.sets = u.sets.filter(s => s.id !== set.id); u.rules = u.rules.filter(r => r.set !== set.id); }); LIB.sel = null; } } })); }
            act.append(h('button', { class: 'smc-btn', type: 'button', text: '⧉ Als eigenes Set kopieren', title: 'Legt eine bearbeitbare Kopie an (mit Regel für dieselben Geräte)', onclick: () => duplicateSet(set) }));
            if (set.builtIn && (set._ext || set._hidden)) act.append(h('button', { class: 'smc-btn', type: 'button', text: '↺ Auf Lieferstand zurücksetzen', onclick: () => { if (global.confirm('Alle eigenen Änderungen an diesem Set (hinzugefügte, geänderte und ausgeblendete Befehle) verwerfen?')) mutate(u => { delete u.ext[set.id]; }); } }));
            right.appendChild(act);
        }
        // Gilt für
        const rs = rulesAll().filter(r => r.set === set.id), matching = devs.filter(d => setsFor(d).active.some(a => a.set.id === set.id));
        right.appendChild(h('div', { class: 'smc-sec', text: 'Gilt für' }));
        if (!rs.length) right.appendChild(h('div', { class: 'smc-note', text: 'Keine Regel ordnet dieses Set automatisch zu – es lässt sich nur von Hand an Geräte hängen.' }));
        rs.forEach(r => right.appendChild(h('div', { class: 'smc-row' }, h('div', { class: 'n' }, h('b', { text: r.name }), h('span', { class: 'smc-badge ' + (r.mode === 'suggest' ? 'warn' : 'ok'), text: r.mode === 'suggest' ? 'Vorschlag' : 'automatisch' }), L.off.has(r.id) ? h('span', { class: 'smc-badge dan', text: 'aus' }) : null, h('code', { text: (r.when || []).map(condText).join('  ·  ') })), h('button', { class: 'smc-btn sm', type: 'button', text: 'Regel', onclick: () => { LIB.tab = 'rules'; LIB.sel = { type: 'rule', id: r.id }; renderLib(); } }))));
        const dv = h('div', { class: 'smc-chips' }); matching.slice(0, 40).forEach(d => dv.appendChild(h('span', { class: 'smc-chip', text: displayName(d) }))); if (matching.length > 40) dv.appendChild(h('span', { class: 'smc-note', text: '… und ' + (matching.length - 40) + ' weitere' }));
        right.appendChild(h('div', { class: 'smc-note', text: matching.length ? matching.length + ' Gerät(e) im Inventar nutzen dieses Set:' : 'Aktuell nutzt kein Gerät im Inventar dieses Set.' })); right.appendChild(dv);
        // Vorschau-Gerät
        const sel = h('select', { class: 'smc-in', 'aria-label': 'Vorschau mit Gerät', style: 'max-width:340px' }); sel.appendChild(h('option', { value: '', text: 'Beispielgerät (192.168.1.50)' }));
        matching.concat(devs.filter(d => matching.indexOf(d) < 0 && vendorOf(d) === set.vendor)).slice(0, 80).forEach(d => { const o = h('option', { value: d.id, text: displayName(d) + ' – ' + (d.ip || '?') }); if (LIB.sample === d.id) o.selected = true; sel.appendChild(o); });
        sel.addEventListener('change', () => { LIB.sample = sel.value || null; renderRight(); });
        right.appendChild(h('div', { class: 'smc-sec', text: 'Befehle (' + set.cmds.length + ')' })); right.appendChild(h('div', { style: 'display:flex;gap:8px;align-items:center;margin-bottom:6px' }, h('span', { class: 'smc-note', style: 'margin:0', text: 'Vorschau mit:' }), sel));
        const sd = sampleDevice(); const groups = {}; set.cmds.forEach(c => { (groups[c.cat] = groups[c.cat] || []).push(c); });
        CATS.forEach(([k, label]) => { if (!groups[k]) return; right.appendChild(h('div', { class: 'smc-cat', text: label }));
            groups[k].forEach(c => { const r = resolveCmd(set, c, sd, {});
                right.appendChild(h('div', { class: 'smc-row' }, h('div', null, h('div', { class: 'n' }, h('span', { class: 'smc-dot ' + c.risk }), h('b', { text: c.name }), stateBadge(set.id, c), c._user ? h('span', { class: 'smc-badge blue', text: 'eigen' }) : (c._edited ? h('span', { class: 'smc-badge blue', text: 'angepasst' }) : null)),
                    h('code', { text: (r.proto === 'mqtt' ? 'MQTT ' : r.method + ' ') + (r.proto === 'mqtt' ? r.topic : (r.path)) + (r.body ? '   ' + r.body : '') })),
                    h('div', { class: 'smc-act', style: 'margin:0' }, h('button', { class: 'smc-btn sm', type: 'button', text: '📋', title: 'Kopieren', onclick: ev => copyMenu(ev.currentTarget, r) }), manage ? h('button', { class: 'smc-btn sm', type: 'button', text: '✏️', title: 'Bearbeiten', onclick: () => { LIB.mode = 'editCmd'; LIB.draft = { set: set.id, cmd: clone(c), _edit: true }; renderLib(); } }) : null, manage ? h('button', { class: 'smc-btn sm dan', type: 'button', text: '🗑', title: 'Entfernen', onclick: () => deleteCmd(set, c) }) : null)));
            }); });
        const hid = set.builtIn ? ((L.U.ext[set.id] || {}).hide || []) : [];
        if (hid.length && manage) { right.appendChild(h('div', { class: 'smc-sec', text: 'Ausgeblendet (' + hid.length + ')' })); hid.forEach(id => { const base = (PACKS.flatMap(p => p.sets || []).find(s => s.id === set.id) || { cmds: [] }).cmds.find(c => c.id === id); if (base) right.appendChild(h('div', { class: 'smc-row hid' }, h('div', { class: 'n' }, h('b', { text: base.name })), h('button', { class: 'smc-btn sm', type: 'button', text: 'Einblenden', onclick: () => mutate(u => { const e = u.ext[set.id]; if (e) e.hide = e.hide.filter(x => x !== id); }) }))); }); }
    }
    function duplicateSet(set) {
        const id = uid('s.'), cp = clone(Object.assign({}, set)); ['builtIn', 'user', '_hidden', '_ext', '_baseCount'].forEach(k => delete cp[k]);
        cp.id = id; cp.name = set.name + ' (Kopie)'; cp.cmds = (set.cmds || []).map(c => { const x = clone(c); delete x._user; delete x._edited; return x; });
        mutate(u => { u.sets.push(cp); rulesAll().filter(r => r.set === set.id && r.mode !== 'suggest').forEach(r => { u.rules.push({ id: uid('r.'), vendor: r.vendor, name: r.name + ' (Kopie)', set: id, mode: 'suggest', when: clone(r.when) }); }); });
        LIB.sel = { type: 'set', id: id }; toast('Kopie angelegt – die Regeln dazu sind als Vorschlag eingetragen.');
    }
    function deleteCmd(set, c) {
        if (!global.confirm((set.user || c._user ? 'Befehl „' : 'Befehl „') + c.name + '“ ' + (set.user || c._user ? 'löschen?' : 'ausblenden? (Du kannst ihn wieder einblenden.)'))) return;
        mutate(u => {
            if (set.user) { const s = u.sets.find(x => x.id === set.id); if (s) s.cmds = s.cmds.filter(x => x.id !== c.id); return; }
            const e = u.ext[set.id] = u.ext[set.id] || {}; if (c._user) { e.add = (e.add || []).filter(x => x.id !== c.id); return; }
            e.hide = e.hide || []; if (e.hide.indexOf(c.id) < 0) e.hide.push(c.id);
        });
    }

    // ---- Set bearbeiten
    function setEditor(right) {
        const d = LIB.draft, nm = h('input', { class: 'smc-in', value: d.name, placeholder: 'z. B. Meine Steckdosen' }), de = h('textarea', { class: 'smc-in', rows: '3', style: 'font-family:inherit' }); de.value = d.desc || '';
        const pr = h('select', { class: 'smc-in' }, h('option', { value: 'http', text: 'HTTP / HTTPS' }), h('option', { value: 'mqtt', text: 'MQTT' })); pr.value = d.proto || 'http';
        const sc = h('select', { class: 'smc-in' }, h('option', { value: 'http', text: 'http' }), h('option', { value: 'https', text: 'https' })); sc.value = d.scheme || 'http';
        const po = h('input', { class: 'smc-in', type: 'number', min: '1', max: '65535', value: str(d.port), placeholder: 'Standard' }), ho = h('input', { class: 'smc-in', value: str(d.host), placeholder: 'leer = IP-Adresse des Geräts' });
        const au = h('select', { class: 'smc-in' }); [['none', 'keine / über Kopfzeilen'], ['digest', 'Digest (Benutzer admin)'], ['basic', 'Basic (Benutzer admin)'], ['query', 'Parameter in der Adresse']].forEach(o => au.appendChild(h('option', { value: o[0], text: o[1] }))); au.value = d.auth || 'none';
        const tl = h('select', { class: 'smc-in' }, h('option', { value: '', text: 'Zertifikat prüfen' }), h('option', { value: 'insecure', text: 'selbstsigniert (curl -k)' })); tl.value = d.tls || '';
        const sr = h('input', { class: 'smc-in', value: str(d.src), placeholder: 'https://… (Dokumentation)' });
        const hd = h('textarea', { class: 'smc-in', rows: '3', placeholder: 'Authorization: Bearer {token}' }); hd.value = Object.keys(d.headers || {}).map(k => k + ': ' + d.headers[k]).join('\n');
        const vars = (d.vars || []).map(v => Object.assign({}, v)); const vbox = h('div');
        const drawVars = () => { vbox.replaceChildren(); vars.forEach((v, i) => { const k = h('input', { class: 'smc-in', value: v.k || '', placeholder: 'schluessel' }), lb = h('input', { class: 'smc-in', value: v.label || '', placeholder: 'Bezeichnung' }), df = h('input', { class: 'smc-in', value: str(v.def), placeholder: 'Standard' });
            const ty = h('select', { class: 'smc-in' }, h('option', { value: 'store', text: 'je Gerät speichern' }), h('option', { value: 'global', text: 'für alle Geräte' }), h('option', { value: 'secret', text: 'geheim (nicht speichern)' })); ty.value = v.secret ? 'secret' : (v.global ? 'global' : 'store');
            k.addEventListener('input', () => { v.k = k.value.trim(); }); lb.addEventListener('input', () => { v.label = lb.value; }); df.addEventListener('input', () => { v.def = df.value; }); ty.addEventListener('change', () => { v.secret = ty.value === 'secret'; v.global = ty.value === 'global'; v.store = ty.value === 'store'; });
            vbox.appendChild(h('div', { class: 'smc-pe', style: 'grid-template-columns:110px 1fr 1fr 170px 28px' }, k, lb, df, ty, h('button', { class: 'smc-btn sm dan', type: 'button', text: '×', onclick: () => { vars.splice(i, 1); drawVars(); } }))); }); };
        drawVars();
        right.append(h('h3', { text: d._new ? 'Neues Set' : 'Set bearbeiten' }), field('Name', nm), field('Beschreibung', de), h('div', { class: 'smc-g3' }, field('Protokoll', pr), field('Schema', sc), field('Anschluss (Port)', po)),
            h('div', { class: 'smc-g2' }, field('Adresse / Host', ho, 'Nur nötig, wenn der Befehl nicht an das Gerät selbst geht, z. B. {server}.'), field('Anmeldung', au)), h('div', { class: 'smc-g2' }, field('Zertifikat', tl), field('Dokumentation (Link)', sr)),
            field('Kopfzeilen (eine je Zeile)', hd, 'Platzhalter wie {token} sind erlaubt.'), h('div', { class: 'smc-sec', text: 'Variablen (Zugangsdaten, IDs …)' }), h('div', { class: 'smc-note', text: 'Variablen werden im Befehlsblock abgefragt und als {schluessel} in Befehlen verwendet.' }), vbox,
            h('button', { class: 'smc-btn sm', type: 'button', text: '＋ Variable', onclick: () => { vars.push({ k: '', label: '', store: true }); drawVars(); } }),
            h('div', { class: 'smc-act', style: 'margin-top:14px' }, h('button', { class: 'smc-btn pri', type: 'button', text: 'Speichern', onclick: () => {
                if (!nm.value.trim()) { toast('Bitte einen Namen eingeben.'); return; }
                const vv = vars.filter(v => v.k); if (vv.some(v => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(v.k))) { toast('Variablen-Schlüssel: nur Buchstaben, Ziffern und _.'); return; }
                const headers = {}; hd.value.split('\n').forEach(l => { const i = l.indexOf(':'); if (i > 0) headers[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
                const s = Object.assign({}, d, { name: nm.value.trim(), desc: de.value.trim(), proto: pr.value, scheme: sc.value, port: po.value ? Number(po.value) : '', host: ho.value.trim(), auth: au.value, tls: tl.value, src: sr.value.trim(), headers: headers, vars: vv }); delete s._new; if (!s.port) delete s.port; if (!s.host) delete s.host; if (!s.tls) delete s.tls; if (!Object.keys(headers).length) delete s.headers;
                mutate(u => { const i = u.sets.findIndex(x => x.id === s.id); if (i >= 0) u.sets[i] = s; else u.sets.push(s); }); LIB.vendor = s.vendor; LIB.tab = 'sets'; LIB.sel = { type: 'set', id: s.id }; LIB.mode = 'view'; LIB.draft = null; toast('Set gespeichert.'); } }),
                h('button', { class: 'smc-btn', type: 'button', text: 'Abbrechen', onclick: () => { LIB.mode = 'view'; LIB.draft = null; renderLib(); } })));
    }

    // ---- Befehl bearbeiten
    function cmdEditor(right) {
        const D = LIB.draft, set = setById(D.set); if (!set) { LIB.mode = 'view'; return renderRight(); }
        const c = D.cmd; c.params = c.params || [];
        const proto = () => c.proto || set.proto || 'http';
        const prev = h('div'), form = h('div'); let runner = null;
        const nm = h('input', { class: 'smc-in', value: c.name, placeholder: 'z. B. Einschalten' }), cat = h('select', { class: 'smc-in' }), rk = h('select', { class: 'smc-in' }), me = h('select', { class: 'smc-in' });
        CATS.forEach(x => cat.appendChild(h('option', { value: x[0], text: x[1] }))); cat.value = c.cat || 'steuern';
        Object.keys(RISK).forEach(k => rk.appendChild(h('option', { value: k, text: RISK[k].label }))); rk.value = c.risk || 'write';
        ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].forEach(m => me.appendChild(h('option', { value: m, text: m }))); me.value = str(c.method || 'GET').toUpperCase();
        const nt = h('input', { class: 'smc-in', value: str(c.note), placeholder: 'Hinweis für den Anwender (optional)' });
        const pathIn = h('input', { class: 'smc-in', value: str(c.path), placeholder: '/rpc/Switch.Set?id={ch}&on=true', style: 'font-family:Consolas,monospace' }), topic = h('input', { class: 'smc-in', value: str(c.topic), placeholder: 'geraet/command/switch:0', style: 'font-family:Consolas,monospace' });
        const payload = h('input', { class: 'smc-in', value: str(c.payload), placeholder: 'on', style: 'font-family:Consolas,monospace' });
        const bt = h('select', { class: 'smc-in' }, h('option', { value: 'json', text: 'JSON' }), h('option', { value: 'form', text: 'Formular (x-www-form-urlencoded)' }), h('option', { value: 'text', text: 'Text' })); bt.value = c.bodyType || 'json';
        const body = h('textarea', { class: 'smc-in', rows: '4', placeholder: '{"on":true}' }); body.value = str(c.body);
        const base = () => { const sc = c.scheme || set.scheme || 'http', pt = (c.port !== undefined && c.port !== '' ? c.port : set.port); return set.host ? sc + '://' + set.host : sc + '://{ip}' + (pt ? ':' + pt : ''); };
        const baseLab = h('div', { style: 'padding:7px 10px;background:rgba(255,255,255,.07);border-radius:8px 0 0 8px;font:12.5px Consolas,monospace;white-space:nowrap;display:flex;align-items:center' });
        const phs = h('div', { class: 'smc-ph' });
        let target = pathIn;
        const insert = t => { const el = target; const s = el.selectionStart === undefined ? el.value.length : el.selectionStart, e = el.selectionEnd === undefined ? s : el.selectionEnd; el.value = el.value.slice(0, s) + t + el.value.slice(e); el.focus(); el.setSelectionRange(s + t.length, s + t.length); sync(); };
        [pathIn, topic, payload, body].forEach(el => el.addEventListener('focus', () => { target = el; }));
        const drawPh = () => { phs.replaceChildren(); phs.appendChild(h('span', { class: 'smc-note', style: 'margin:0', text: 'Einfügen:' })); SYS_VARS.slice(0, 4).concat(c.params.map(p => p.k).filter(Boolean), (set.vars || []).map(v => v.k)).forEach(n => phs.appendChild(h('button', { type: 'button', text: '{' + n + '}', onclick: () => insert('{' + n + '}') }))); phs.appendChild(h('button', { type: 'button', text: '[? optional ?]', title: 'Optionaler Block: nur wenn alle Platzhalter darin Werte haben', onclick: () => insert('[?&name={wert}?]') })); };
        const pbox = h('div');
        const drawParams = () => { pbox.replaceChildren(); c.params.forEach((p, i) => {
            const k = h('input', { class: 'smc-in', value: p.k || '', placeholder: 'schluessel' }), lb = h('input', { class: 'smc-in', value: p.label || '', placeholder: 'Bezeichnung' }), ty = h('select', { class: 'smc-in' }); [['channel', 'Kanal'], ['int', 'Zahl'], ['bool', 'Ja/Nein'], ['enum', 'Auswahl'], ['text', 'Text'], ['color', 'Farbe']].forEach(o => ty.appendChild(h('option', { value: o[0], text: o[1] }))); ty.value = p.type || 'text';
            const df = h('input', { class: 'smc-in', value: p.def === undefined ? '' : String(p.def), placeholder: 'Standard' });
            k.addEventListener('input', () => { p.k = k.value.trim(); drawPh(); sync(); }); lb.addEventListener('input', () => { p.label = lb.value; sync(); }); df.addEventListener('input', () => { p.def = p.type === 'bool' ? df.value === 'true' : (p.type === 'int' && df.value !== '' ? Number(df.value) : df.value); sync(); }); ty.addEventListener('change', () => { p.type = ty.value; drawParams(); sync(); });
            const row = h('div', { class: 'smc-pe' }, k, lb, ty, df, h('button', { class: 'smc-btn sm dan', type: 'button', text: '×', onclick: () => { c.params.splice(i, 1); drawParams(); drawPh(); sync(); } }));
            pbox.appendChild(row);
            const extra = h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin:-2px 0 6px 96px;align-items:center' });
            if (p.type === 'int') { const mi = h('input', { class: 'smc-in', type: 'number', value: str(p.min), placeholder: 'min', style: 'width:80px' }), ma = h('input', { class: 'smc-in', type: 'number', value: str(p.max), placeholder: 'max', style: 'width:80px' }), un = h('input', { class: 'smc-in', value: str(p.unit), placeholder: 'Einheit', style: 'width:90px' }); mi.addEventListener('input', () => { p.min = mi.value === '' ? undefined : Number(mi.value); sync(); }); ma.addEventListener('input', () => { p.max = ma.value === '' ? undefined : Number(ma.value); sync(); }); un.addEventListener('input', () => { p.unit = un.value; sync(); }); extra.append(mi, ma, un); }
            if (p.type === 'channel') { const of = h('input', { class: 'smc-in', value: str(p.of), placeholder: 'Kanal-Typ (z. B. switch)', style: 'width:200px' }); of.addEventListener('input', () => { p.of = of.value.trim(); sync(); }); extra.append(of); }
            if (p.type === 'enum') { const op = h('input', { class: 'smc-in', value: (p.options || []).map(o => o[0] + '=' + o[1]).join('; '), placeholder: 'wert=Anzeige; wert2=Anzeige2', style: 'flex:1;min-width:240px' }); op.addEventListener('input', () => { p.options = op.value.split(';').map(x => x.trim()).filter(Boolean).map(x => { const j = x.indexOf('='); return j > 0 ? [x.slice(0, j).trim(), x.slice(j + 1).trim()] : [x, x]; }); if (!p.options.length) p.options = []; if (p.def === undefined || p.def === '') p.def = p.options[0] ? p.options[0][0] : ''; sync(); }); extra.append(op); }
            if (p.type === 'int' || p.type === 'text') { const lab = h('label', { class: 'smc-note', style: 'margin:0;display:flex;gap:5px;align-items:center' }, h('input', { type: 'checkbox' }), 'optional (leer = weglassen)'); const cb = lab.querySelector('input'); cb.checked = !!p.opt; cb.addEventListener('change', () => { p.opt = cb.checked; if (p.opt && p.type === 'int') p.def = ''; sync(); }); extra.append(lab); }
            if (extra.childNodes.length) pbox.appendChild(extra); }); };
        function collect() {
            c.name = nm.value.trim(); c.cat = cat.value; c.risk = rk.value; c.note = nt.value.trim();
            if (proto() === 'mqtt') { c.topic = topic.value.trim(); c.payload = payload.value; delete c.path; delete c.method; delete c.body; delete c.bodyType; }
            else { c.method = me.value; c.path = pathIn.value.trim(); if (['POST', 'PUT', 'PATCH', 'DELETE'].indexOf(me.value) >= 0 && body.value.trim()) { c.body = body.value; c.bodyType = bt.value; } else { delete c.body; delete c.bodyType; } delete c.topic; delete c.payload; }
            if (!c.note) delete c.note; c.params.forEach(p => { if (p.type !== 'int') { delete p.min; delete p.max; } if (p.opt === false) delete p.opt; });
        }
        function sync() {
            collect(); baseLab.textContent = base(); prev.replaceChildren();
            const lint = lintCmd(set, c), sd = sampleDevice(), r = safe(() => resolveCmd(set, c, sd, {}), null);
            const bad = lint.errors.length > 0;
            prev.appendChild(h('div', { class: 'smc-pvbox' + (bad ? ' bad' : '') }, h('b', { text: bad ? 'Bitte prüfen' : 'Vorschau' + (sd ? ' mit „' + displayName(sd) + '“' : ' (Beispielgerät)') }),
                r ? h('div', { class: 'smc-prev', style: 'margin-top:6px' }, h('span', { class: 'smc-m ' + (r.proto === 'mqtt' ? 'MQTT' : r.method), text: r.proto === 'mqtt' ? 'MQTT' : r.method }), h('code', { text: r.proto === 'mqtt' ? r.display : r.url + (r.body ? '\n' + r.body : '') })) : null,
                lint.errors.length || lint.warnings.length ? h('ul', null, ...lint.errors.map(e => h('li', { style: 'color:#ffb3b3', text: e })), ...lint.warnings.map(e => h('li', { style: 'color:#ffd9a3', text: e }))) : null));
            const bw = form.querySelector('#smc-bodywrap'); if (bw) bw.style.display = (proto() !== 'mqtt' && ['POST', 'PUT', 'PATCH', 'DELETE'].indexOf(me.value) >= 0) ? '' : 'none';
            saveBtn.disabled = bad; if (runner) runner.refresh();
        }
        [nm, cat, rk, me, nt, pathIn, topic, payload, bt, body].forEach(el => { el.addEventListener('input', sync); el.addEventListener('change', sync); });
        const saveBtn = h('button', { class: 'smc-btn pri', type: 'button', text: 'Speichern', onclick: () => {
            collect(); const lint = lintCmd(set, c); if (lint.errors.length) { toast(lint.errors[0]); return; }
            mutate(u => {
                if (set.user) { const s = u.sets.find(x => x.id === set.id); if (!s) return false; const i = s.cmds.findIndex(x => x.id === c.id); const cc = clone(c); if (i >= 0) s.cmds[i] = cc; else s.cmds.push(cc); return; }
                const e = u.ext[set.id] = u.ext[set.id] || {}; const cc = clone(c); delete cc._edited; delete cc._user;
                const ai = (e.add || []).findIndex(x => x.id === c.id);
                if (ai >= 0 || D._new || c._user) { e.add = e.add || []; if (ai >= 0) e.add[ai] = cc; else e.add.push(cc); }
                else { e.edit = e.edit || {}; e.edit[c.id] = cc; }
            });
            LIB.mode = 'view'; LIB.draft = null; toast('Befehl gespeichert.'); } });
        const devSel = h('select', { class: 'smc-in', style: 'max-width:340px', 'aria-label': 'Testgerät' }); devSel.appendChild(h('option', { value: '', text: '— Gerät wählen, um zu testen —' }));
        devices().filter(d => !d.hidden).sort((a, b) => (vendorOf(a) === set.vendor ? -1 : 0) - (vendorOf(b) === set.vendor ? -1 : 0) || displayName(a).localeCompare(displayName(b), 'de')).slice(0, 150).forEach(d => { const o = h('option', { value: d.id, text: displayName(d) + ' – ' + (d.ip || '?') + ' (' + vendorById(vendorOf(d)).name + ')' }); if (LIB.sample === d.id) o.selected = true; devSel.appendChild(o); });
        devSel.addEventListener('change', () => { LIB.sample = devSel.value || null; sync(); });
        runner = makeRunner({ set: () => set, cmd: () => c, dev: () => sampleDevice(), vals: () => ({}), key: 'draft', st: LIB.run, record: false });
        const testBox = h('div', { class: 'smc-pvbox', style: 'border-color:rgba(255,255,255,.18);background:rgba(255,255,255,.04)' }, h('b', { text: 'Testen, bevor du speicherst' }), h('div', { class: 'smc-note', text: 'Sendet diesen (noch nicht gespeicherten) Befehl mit den Standardwerten an ein echtes Gerät und zeigt die Antwort.' }),
            h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px' }, devSel, runner.btn), runner.box);
        const isMqtt = proto() === 'mqtt';
        const httpBox = h('div', { style: isMqtt ? 'display:none' : '' }, h('div', { class: 'smc-g3', style: 'grid-template-columns:120px 1fr' }, field('Methode', me), h('div', { class: 'smc-f' }, h('label', { text: 'Adresse ab IP-Adresse' }), h('div', { style: 'display:flex' }, baseLab, h('div', { style: 'flex:1' }, (() => { pathIn.style.borderRadius = '0 8px 8px 0'; return pathIn; })())), h('div', { class: 'hint', text: 'Beginnt mit /. Alles vor dem Schrägstrich (Schema, IP, Port) kommt aus dem Set.' }))), h('div', { id: 'smc-bodywrap' }, h('div', { class: 'smc-g2', style: 'grid-template-columns:1fr 220px' }, field('Body', body), field('Format', bt))));
        const mqttBox = h('div', { style: isMqtt ? '' : 'display:none' }, field('Thema (Topic)', topic), field('Nachricht (Payload)', payload));
        form.append(httpBox, mqttBox);
        right.append(h('h3', { text: D._new ? 'Neuer Befehl' : 'Befehl bearbeiten' }), h('div', { class: 'smc-note', text: 'Set: ' + set.name + (set.builtIn ? ' (mitgeliefert – deine Änderung wird als Anpassung gespeichert)' : '') }),
            field('Name', nm), h('div', { class: 'smc-g3' }, field('Kategorie', cat), field('Art', rk, 'Lesen = verändert nichts. Vorsicht = nur kopierbar.'), field('Hinweis', nt)), form, phs,
            h('div', { class: 'smc-sec', text: 'Parameter (werden als Eingabefelder angeboten)' }), pbox, h('button', { class: 'smc-btn sm', type: 'button', text: '＋ Parameter', onclick: () => { c.params.push({ k: '', label: '', type: 'text', def: '' }); drawParams(); } }), testBox, prev,
            h('div', { class: 'smc-act', style: 'margin-top:12px' }, saveBtn, h('button', { class: 'smc-btn', type: 'button', text: 'Abbrechen', onclick: () => { LIB.mode = 'view'; LIB.draft = null; renderLib(); } })));
        drawParams(); drawPh(); sync();
    }

    // ---- Regeln
    function ruleView(right, r) {
        const manage = canEdit(), L = lib(), off = L.off.has(r.id), devs = devices().filter(d => !d.hidden), hits = devs.filter(d => evalRule(r, d).ok), set = setById(r.set);
        right.append(h('h3', { text: r.name }), h('div', { class: 'smc-chips' }, h('span', { class: 'smc-badge ' + (r.mode === 'suggest' ? 'warn' : 'ok'), text: r.mode === 'suggest' ? 'Vorschlag (muss bestätigt werden)' : 'Automatisch zuordnen' }), off ? h('span', { class: 'smc-badge dan', text: 'ausgeschaltet' }) : null, r.user ? h('span', { class: 'smc-badge blue', text: 'eigene Regel' }) : h('span', { class: 'smc-badge', text: 'mitgeliefert' })));
        right.appendChild(h('div', { class: 'smc-sec', text: 'Wenn …' })); (r.when || []).forEach(c => right.appendChild(h('div', { class: 'smc-row' }, h('div', { class: 'n' }, h('b', { text: condText(c) })), h('span'))));
        right.appendChild(h('div', { class: 'smc-sec', text: '… dann Set' })); right.appendChild(h('div', { class: 'smc-row' }, h('div', { class: 'n' }, h('b', { text: set ? set.name : r.set + ' (nicht gefunden)' })), set ? h('button', { class: 'smc-btn sm', type: 'button', text: 'Set öffnen', onclick: () => { LIB.tab = 'sets'; LIB.sel = { type: 'set', id: set.id }; renderLib(); } }) : h('span')));
        right.appendChild(h('div', { class: 'smc-sec', text: 'Trifft zu auf ' + hits.length + ' Gerät(e)' })); const dv = h('div', { class: 'smc-chips' }); hits.slice(0, 60).forEach(d => dv.appendChild(h('span', { class: 'smc-chip', text: displayName(d) }))); if (hits.length > 60) dv.appendChild(h('span', { class: 'smc-note', text: '… und ' + (hits.length - 60) + ' weitere' })); if (!hits.length) dv.appendChild(h('span', { class: 'smc-note', text: 'Aktuell kein Gerät im Inventar.' })); right.appendChild(dv);
        if (manage) right.appendChild(h('div', { class: 'smc-act', style: 'margin-top:14px' }, h('button', { class: 'smc-btn', type: 'button', text: off ? '▶ Regel einschalten' : '⏸ Regel ausschalten', onclick: () => mutate(u => { const i = u.ruleOff.indexOf(r.id); if (i >= 0) u.ruleOff.splice(i, 1); else u.ruleOff.push(r.id); }) }),
            r.user ? h('button', { class: 'smc-btn', type: 'button', text: '✏️ Bearbeiten', onclick: () => { LIB.mode = 'editRule'; LIB.draft = clone(L.U.rules.find(x => x.id === r.id) || r); renderLib(); } }) : h('button', { class: 'smc-btn', type: 'button', text: '⧉ Als eigene Regel kopieren', onclick: () => { LIB.mode = 'editRule'; LIB.draft = { id: uid('r.'), vendor: r.vendor, name: r.name + ' (eigene)', set: r.set, mode: r.mode, when: clone(r.when), _new: true }; renderLib(); } }),
            r.user ? h('button', { class: 'smc-btn dan', type: 'button', text: '🗑 Löschen', onclick: () => { if (global.confirm('Regel „' + r.name + '“ löschen?')) { mutate(u => { u.rules = u.rules.filter(x => x.id !== r.id); }); LIB.sel = null; } } }) : null));
    }
    function valueSuggestions(f) {
        const devs = devices();
        if (f === 'vendor') return vendors().map(v => v.id);
        if (f === 'kind') return safe(() => SH()._kinds.map(k => k[0]), ['schalter', 'steckdose', 'dimmer', 'licht', 'rollladen', 'messgeraet', 'sensor', 'eingang', 'sonstiges']);
        if (f === 'channel') return CH_TYPES.map(t => t[0]);
        if (f === 'gen') return ['1', '2', '3', '4'];
        if (f === 'model' || f === 'app' || f === 'hostname') return Array.from(new Set(devs.map(d => fieldVal(d, f)).filter(Boolean))).sort();
        return [];
    }
    function ruleEditor(right) {
        const d = LIB.draft; d.when = d.when || [];
        const nm = h('input', { class: 'smc-in', value: d.name, placeholder: 'z. B. Meine Dimmer' });
        const st = h('select', { class: 'smc-in' }); setsOf(null).sort((a, b) => (a.vendor === d.vendor ? -1 : 0) - (b.vendor === d.vendor ? -1 : 0) || a.name.localeCompare(b.name, 'de')).forEach(s => st.appendChild(h('option', { value: s.id, text: vendorById(s.vendor).name + ' – ' + s.name }))); st.value = d.set || (st.options[0] ? st.options[0].value : '');
        if (!d.set) d.set = st.value;
        const md = h('select', { class: 'smc-in' }, h('option', { value: 'auto', text: 'Automatisch zuordnen' }), h('option', { value: 'suggest', text: 'Nur vorschlagen' })); md.value = d.mode || 'auto';
        const cb = h('div'), pv = h('div');
        const draw = () => { cb.replaceChildren(); d.when.forEach((c, i) => {
            const f = h('select', { class: 'smc-in' }); Object.keys(FIELDS).forEach(k => f.appendChild(h('option', { value: k, text: FIELDS[k] }))); f.value = c.f;
            const o = h('select', { class: 'smc-in' }); (OPS_FOR[c.f] || ['is']).forEach(k => o.appendChild(h('option', { value: k, text: OPS[k] }))); if ((OPS_FOR[c.f] || []).indexOf(c.op) < 0) c.op = (OPS_FOR[c.f] || ['is'])[0]; o.value = c.op;
            const lid = 'smc-dl-' + i, v = h('input', { class: 'smc-in', value: str(c.v), list: lid, placeholder: c.f === 'model' || c.f === 'hostname' || c.f === 'name' ? 'z. B. SNSW-*  (* = beliebig, | = oder)' : 'Wert' }), dl = h('datalist', { id: lid }); valueSuggestions(c.f).slice(0, 80).forEach(s => dl.appendChild(h('option', { value: s })));
            f.addEventListener('change', () => { c.f = f.value; c.op = (OPS_FOR[c.f] || ['is'])[0]; draw(); sync(); }); o.addEventListener('change', () => { c.op = o.value; sync(); }); v.addEventListener('input', () => { c.v = v.value; sync(); });
            cb.appendChild(h('div', { class: 'smc-cond' }, f, o, h('div', null, v, dl), h('button', { class: 'smc-btn sm dan', type: 'button', text: '×', onclick: () => { d.when.splice(i, 1); draw(); sync(); } }))); }); };
        function sync() {
            pv.replaceChildren(); const devs = devices().filter(x => !x.hidden), probe = Object.assign({}, d, { when: d.when.filter(c => str(c.v) !== '') }), hits = devs.filter(x => probe.when.length && evalRule(probe, x).ok);
            pv.appendChild(h('div', { class: 'smc-pvbox' }, h('b', { text: probe.when.length ? 'Trifft auf ' + hits.length + ' von ' + devs.length + ' Geräten zu' : 'Noch keine Bedingung' }), hits.length ? h('div', { class: 'smc-chips', style: 'margin-top:6px' }, ...hits.slice(0, 30).map(x => h('span', { class: 'smc-chip', text: displayName(x) })), hits.length > 30 ? h('span', { class: 'smc-note', text: '… +' + (hits.length - 30) }) : null) : null,
                d._for && deviceById(d._for) ? h('div', { class: 'smc-note', text: 'Das Gerät „' + displayName(deviceById(d._for)) + '“ ' + (evalRule(probe, deviceById(d._for)).ok ? 'wird von dieser Regel erfasst ✓' : 'wird von dieser Regel NICHT erfasst ✗') }) : null));
        }
        nm.addEventListener('input', () => { d.name = nm.value; }); st.addEventListener('change', () => { d.set = st.value; }); md.addEventListener('change', () => { d.mode = md.value; });
        right.append(h('h3', { text: d._new ? 'Neue Regel' : 'Regel bearbeiten' }), h('div', { class: 'smc-note', text: 'Alle Bedingungen müssen gleichzeitig zutreffen. In Werten steht * für „beliebig“ und | für „oder“ (z. B. SHSW-25|SHSW-21).' }),
            field('Name', nm), h('div', { class: 'smc-sec', text: 'Wenn …' }), cb, h('button', { class: 'smc-btn sm', type: 'button', text: '＋ Bedingung', onclick: () => { d.when.push({ f: 'model', op: 'like', v: '' }); draw(); sync(); } }), h('div', { class: 'smc-sec', text: '… dann' }), h('div', { class: 'smc-g2' }, field('Set', st), field('Wirkung', md)), pv,
            h('div', { class: 'smc-act', style: 'margin-top:12px' }, h('button', { class: 'smc-btn pri', type: 'button', text: 'Speichern', onclick: () => {
                const when = d.when.filter(c => str(c.v) !== ''); if (!nm.value.trim()) { toast('Bitte einen Namen eingeben.'); return; } if (!when.length) { toast('Mindestens eine Bedingung mit Wert angeben.'); return; } if (!d.set) { toast('Bitte ein Set wählen.'); return; }
                const rule = { id: d.id, vendor: d.vendor, name: nm.value.trim(), set: d.set, mode: d.mode || 'auto', when: when };
                mutate(u => { const i = u.rules.findIndex(x => x.id === rule.id); if (i >= 0) u.rules[i] = rule; else u.rules.push(rule); }); LIB.vendor = rule.vendor; LIB.tab = 'rules'; LIB.sel = { type: 'rule', id: rule.id }; LIB.mode = 'view'; LIB.draft = null; toast('Regel gespeichert.'); } }),
                h('button', { class: 'smc-btn', type: 'button', text: 'Abbrechen', onclick: () => { LIB.mode = 'view'; LIB.draft = null; renderLib(); } })));
        draw(); sync();
    }

    // ---- Nicht zugeordnete Geräte
    function unassignedView(right) {
        const devs = devices().filter(d => !d.hidden && !setsFor(d).active.length), manage = canEdit();
        right.append(h('h3', { text: '🧭 Nicht zugeordnete Geräte' }), h('div', { class: 'smc-note', text: devs.length ? 'Für diese Geräte gibt es noch keine Befehle. Lege eine Regel an (dann werden künftig alle gleichartigen Geräte erkannt) oder weise ein Set direkt zu.' : 'Alle Geräte haben mindestens ein Befehls-Set. 🎉' }));
        devs.forEach(d => right.appendChild(h('div', { class: 'smc-row' }, h('div', null, h('div', { class: 'n' }, h('b', { text: displayName(d) }), h('span', { class: 'smc-badge', text: vendorById(vendorOf(d)).name })), h('code', { text: [d.modelName || d.model, d.gen ? 'Gen' + d.gen : '', d.ip, d.kindLabel].filter(Boolean).join(' · ') })),
            manage ? h('div', { class: 'smc-act', style: 'margin:0' }, h('button', { class: 'smc-btn sm pri', type: 'button', text: '＋ Regel', onclick: () => openLibrary({ newRuleFor: d.id }) }), h('button', { class: 'smc-btn sm', type: 'button', text: 'Set zuweisen ▾', onclick: ev => pickSet(ev.currentTarget, d, setsFor(d)) })) : h('span'))));
    }

    // ======================================================================
    // Hilfe-Fenster (Hilfe & Version)
    // ======================================================================
    const HELP_CH = { id: 'e-commands', app: 'editor', icon: '📚', title: 'Befehlsbibliothek und Geräte-Befehle', kw: 'befehle bibliothek set regel hersteller shelly tasmota hue wled mqtt curl url parameter erkennung zuordnung',
        blocks: [
            { p: 'Zu jedem Gerät im Inventar zeigt der Bereich **⌘ Befehle** die passenden Steuer-, Status- und Konfigurationsbefehle des Herstellers. Welche Befehle zu welchem Gerät gehören, erkennen **Regeln** automatisch aus den gescannten Merkmalen (Hersteller, Generation, Modell, Kanäle).' },
            { h: 'Benutzen' }, { ol: ['Im Verwaltungsfenster ein Gerät antippen → Reiter **Befehle**.', 'Parameter einstellen (Kanal, Helligkeit, Farbe …). Die **Adresse** darunter ändert sich live.', '**▶ Ausführen** sendet den Befehl über den **Shelly-Helfer** an das Gerät und zeigt die Antwort. Lesende Befehle laufen sofort, ändernde fragen vorher, „Vorsicht“-Befehle verlangen die Eingabe von **JA**. **📋 Kopieren** liefert URL, curl oder PowerShell.'] },
            { ul: ['**Falsch erkannt?** „Warum?“ zeigt die Regeln. Mit **＋ Set wählen** und **×** passt du die Sets für dieses Gerät an, **↺** stellt die Automatik wieder her.', '**Geheimnisse** (Passwörter, Tokens) gibst du im Block ein. Sie werden nie gespeichert.', '**✓ getestet** erscheint, sobald ein Befehl erfolgreich lief (statt ◔ ungeprüft). **▶ Alle Lese-Befehle testen** probiert ein ganzes Set durch, ohne etwas zu verändern.', 'Gesendet wird nur im Heimnetz (und an die Shelly-Cloud). Jeder Befehl steht im Protokoll des Helfers (daten/befehle.log), ohne Passwörter. Das Senden braucht das Recht „Befehle an Geräte senden“ und lässt sich im Helfer abschalten.'] },
            { h: 'Erweitern (📚 Befehlsbibliothek)' }, { ul: ['Mitgelieferte Sets sind schreibgeschützt, aber du kannst **Befehle hinzufügen, ändern oder ausblenden** – oder ein Set **als eigenes Set kopieren**.', 'Ein Befehl beginnt „**ab IP-Adresse**“: z. B. /rpc/Switch.Set?id={ch}&on=true. Platzhalter: {ip} {mac} {devid} und deine Parameter. [? … ?] ist ein optionaler Block.', '**Regeln** ordnen Sets zu. Bei **Nicht zugeordnet** legst du mit einem Klick eine Regel für ein unbekanntes Gerät an.', 'Eigene Hersteller, Sets und Regeln stehen im Browser-Speicher und im JSON-Export. **⬇ Exportieren / ⬆ Importieren** tauscht die Bibliothek zwischen Geräten.'] },
            { warn: 'Mit ◔ markierte Befehle konnten nicht in der Hersteller-Dokumentation nachgelesen werden. Bitte einmal ausprobieren.' }] };
    const HELP = { comp: false, chap: false, rel: false, rel2: false };
    function integrateHelp() {
        const Hh = global.SmartHomeHelp; if (!Hh) return false;
        try {
            if (!HELP.comp && typeof Hh.registerComponent === 'function') { HELP.comp = true; Hh.registerComponent({ id: 'commands', file: 'smarthome.commands.js', label: 'Befehle', role: 'Befehlsbibliothek, Regeln', expected: VERSION, applies: () => !!doc.getElementById('editor-sidebar'), detect: () => VERSION, serverEval: t => { const m = /const VERSION = '([^']+)'/.exec(t); return m ? m[1] : null; } }); }
            if (!HELP.chap && Array.isArray(Hh.chapters)) { HELP.chap = true; if (!Hh.chapters.some(c => c.id === HELP_CH.id)) { const i = Hh.chapters.findIndex(c => c.id === 'e-shelly'); Hh.chapters.splice(i >= 0 ? i + 1 : Hh.chapters.length, 0, HELP_CH); } }
            if (!HELP.rel2 && Array.isArray(Hh.releases)) { HELP.rel2 = true; if (!Hh.releases.some(r => r.id === '2026.12.28.2')) Hh.releases.unshift({ id: '2026.12.28.2', title: 'Befehle ausführen und testen', date: '28.12.2026', items: [['new', 'Editor', '**▶ Ausführen** je Befehl: sendet über den Shelly-Helfer (Version 1.1) und zeigt die Antwort. Bestätigung bei ändernden Befehlen, „JA“ bei gefährlichen.'], ['new', 'Editor', '**✓ getestet / ✗ Fehler** statt ◔ ungeprüft; **Alle Lese-Befehle testen** je Set; eigene Befehle lassen sich vor dem Speichern testen.'], ['new', 'Allgemein', 'Neues Recht **Befehle an Geräte senden**; Protokoll im Helfer (daten/befehle.log).']] }); }
            if (!HELP.rel && Array.isArray(Hh.releases)) { HELP.rel = true; if (!Hh.releases.some(r => r.id === '2026.12.28')) Hh.releases.unshift({ id: '2026.12.28', title: 'Befehlsbibliothek', date: '28.12.2026', items: [['new', 'Editor', '**Befehlsbibliothek**: Hersteller → Sets → Befehle (Shelly Gen1/Gen2+/MQTT/Cloud, Tasmota, WLED, ESPHome, Hue, Home Assistant, Zigbee2MQTT, Sonoff, AVM) mit eigenen Ergänzungen.'], ['new', 'Editor', '**Regeln** ordnen Geräten automatisch die passenden Befehls-Sets zu; Zuordnung jederzeit änderbar und erklärt („Warum?“).'], ['new', 'Editor', '**Befehlsblock** im Gerätedetail: Parameter, Live-Adresse, Kopieren (URL, curl, PowerShell), Öffnen im Browser.']] }); }
        } catch (e) { /* ignore */ }
        return HELP.comp && HELP.chap && HELP.rel;
    }
    function relabelRight() {                                                           // Recht der Benutzerverwaltung (kiosk.users.js) passend benennen
        try { const U = global.KioskUsers; const it = U && U.catalog && U.catalog.smarthome && U.catalog.smarthome.items.find(i => i.key === 'shelly'); if (it) { it.label = 'Smart-Geräte, Inventar und Befehle verwalten'; it.hint = 'Netzwerk-Suche, Inventar, Befehlsbibliothek und Regeln (im Editor)'; } const items = U && U.catalog && U.catalog.smarthome && U.catalog.smarthome.items; if (items && !items.some(i => i.key === 'exec')) items.push({ key: 'exec', type: 'bool', label: 'Befehle an Geräte senden', hint: '▶ Ausführen im Befehlsblock (über den Shelly-Helfer)', guest: false, user: false }); } catch (e) { /* ignore */ }
    }

    // ======================================================================
    // Start
    // ======================================================================
    function boot() { try { PACKS.length === 0 && (global.SmartHomeCommandPacks || []).forEach(p => registerPack(p)); } catch (e) { /* ignore */ } try { integrateHelp(); relabelRight(); } catch (e) { /* ignore */ } }
    global.addEventListener('storage', ev => { if (ev.key === LS_KEY || ev.key === null) { CACHE = null; emit(); } });
    doc.addEventListener('kioskusers:change', () => emit());

    global.SmartHomeCommands = {
        version: VERSION, registerPack: registerPack, vendors: vendors, sets: setsOf, set: setById, vendor: vendorById, rules: rulesAll, setsFor: setsFor, evalRule: evalRule, ruleText: condText,
        resolve: (setId, cmdId, dev, values) => { const s = setById(setId), c = s && s.cmds.find(x => x.id === cmdId); return s && c ? resolveCmd(s, c, dev || SAMPLE, values) : null; }, resolveCmd: resolveCmd,
        lint: (setId, cmdId) => { const s = setById(setId), c = s && s.cmds.find(x => x.id === cmdId); return s && c ? lintCmd(s, c) : null; }, lintCmd: lintCmd,
        fill: fill, template: { fill: fill, namesIn: namesIn }, renderBlock: renderBlock, renderSetPanel: renderSetPanel, openLibrary: openLibrary, addSet: addSetTo, removeSet: removeSetFrom, resetSets: resetSets,
        user: { load: loadUser, save: saveUser, mutate: mutate, import: importData }, canEdit: canEdit, on: on, off: off, _notify: emit, config: config, canExec: canExec, buildExec: buildExec, testedOf: testedOf, recordTested: recordTested, makeRunner: makeRunner, devIdOf: devIdOf, sample: SAMPLE, secrets: SECRETS, _lib: lib, _reset: () => { CACHE = null; }
    };
    boot();
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
    global.addEventListener('load', () => { boot(); setTimeout(boot, 800); setTimeout(boot, 2500); setTimeout(boot, 6000); });
})(window);
