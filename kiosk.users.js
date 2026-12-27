/* ============================================================================
 * kiosk.users.js  –  Benutzer, Rechte und Anmeldung für Kiosk und Module (Version 1.1)
 *
 * Liegt im Kiosk-Hauptordner (neben index.html) und wird von beiden Seiten geladen:
 *   Kiosk:      <script src="kiosk.users.js"></script>
 *   SmartHome:  <script src="../kiosk.users.js"></script>
 *
 * Neu in 1.2: Recht "Shelly-Geräte suchen und verwalten" (SmartHome). Standard: nur Administratoren.
 *
 * Neu in 1.1
 *   - Speicherfehler behoben: Änderungen (Name, PIN, Rechte, Etagen/Räume) gingen verloren, weil die Daten alle 10 s im Hintergrund neu
 *     geladen wurden, der offene Dialog aber noch Verweise auf die alten Objekte hielt. Jetzt wird jede Änderung über die Benutzer-ID frisch
 *     aus dem Speicher geholt (edit/editUser); Neuladen ersetzt Daten nur noch, wenn sie sich außerhalb geändert haben.
 *   - Verwaltung mit Reitern: Kiosk + je eine Kachel des Kiosk (automatisch aus localStorage "tiles"), darunter die Rechte des Moduls.
 *   - Automatisch abmelden: 0 Minuten = nie.
 *   - Schalter: feste Größe (der Knopf läuft über die ganze Bahn).
 *   - SmartHome: Projekt wechseln ist kein eigenes Recht mehr. Ein Projekt wird angeboten, wenn mindestens eine Etage oder ein Raum
 *     freigegeben ist. Ganze Etage = alle Räume + Etagenansicht. Nur einzelne Räume = keine Etagenansicht, die übrigen Räume erscheinen
 *     mit neutralen Zuständen (Fenster/Türen zu, Geräte aus). Die Anbindung an die Ansicht steht unten in diesem Modul.
 *
 * Daten (Teil des JSON-Exports, weil Kiosk-Export und Editor-Export den ganzen localStorage sichern):
 *   localStorage["kiosk.users"] = { v:2, timeoutMin, users:[ { id, name, role:'admin'|'user'|'guest', pin:{salt,hash,it}|null, perms:{...} } ] }
 *   Die PIN steht nie im Klartext in der Datei: gesalzener, mehrfach iterierter SHA-256. Das funktioniert ohne Browser-Krypto (auch über http)
 *   und auf jedem Gerät gleich – die Datei lässt sich also auf ein anderes Gerät übertragen, Benutzer und PINs gelten dort sofort.
 *   Wer angemeldet ist, steht NICHT in dieser Datei, sondern nur im Sitzungsspeicher (sessionStorage): Ein Export meldet niemanden an,
 *   und ein Neustart des Kiosk meldet alle ab. Kiosk und SmartHome-Rahmen teilen sich die Sitzung (gleiches Fenster, gleicher Ursprung).
 *   Hinweis: Das ist ein Bedienschutz im Browser. Wer die Entwicklerwerkzeuge öffnet oder die Datei bearbeitet, kann ihn umgehen,
 *   und eine kurze PIN lässt sich aus einer gestohlenen Datei durch Ausprobieren finden.
 *
 * Solange KEIN Administrator mit PIN angelegt ist, ist die Verwaltung aus: Alle dürfen alles (bisheriges Verhalten).
 *
 * API (window.KioskUsers):
 *   active() · current() · isAdmin() · can(modul, recht) · get(modul, recht) · allowFor(projektId) · access(projektId, struktur)
 *   login(pin) · logout() · requireRight(modul, recht, cb, text) · requireAdmin(cb, text) · openLogin(opts) · openAdmin({ modules, projectId })
 *   mountChip(el, opts) · on(fn) / off(fn) · registerModule(id, def) · catalog · projects() · normalizeProject(roh)
 * ========================================================================== */
(function (global) {
    'use strict';
    if (global.KioskUsers) return;

    const VERSION = '1.2';
    const doc = global.document;
    const LS_USERS = 'kiosk.users', SS_SESSION = 'kiosk.session', LS_TILES = 'tiles';
    const IT_NEW = 600;                                                       // Wiederholungen beim Hashen neuer PINs
    const $ = id => doc.getElementById(id);
    const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
    const sid = v => (v === null || v === undefined) ? '' : String(v);
    const mk = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    const LOG = [];
    const note = (k, m) => { LOG.push(k + ': ' + String(m).slice(0, 200)); if (LOG.length > 30) LOG.shift(); };

    // ------------------------------------------------------------------
    // Speicherzugriff
    // ------------------------------------------------------------------
    const lsGet = k => { try { return global.localStorage.getItem(k); } catch (e) { return null; } };
    const lsSet = (k, v) => { try { global.localStorage.setItem(k, v); return true; } catch (e) { note('Speichern', e.message); return false; } };
    const ssGet = k => { try { return global.sessionStorage.getItem(k); } catch (e) { return null; } };
    const ssSet = (k, v) => { try { global.sessionStorage.setItem(k, v); return true; } catch (e) { return false; } };
    const ssDel = k => { try { global.sessionStorage.removeItem(k); } catch (e) { /* ignore */ } };
    try { global.localStorage.removeItem(SS_SESSION); } catch (e) { /* ignore */ }      // Altlast aus Version 1.0: Anmeldung gehörte nicht in den Export

    // ------------------------------------------------------------------
    // SHA-256 (rein in JavaScript, damit es auch ohne sichere Umgebung funktioniert)
    // ------------------------------------------------------------------
    function sha256(ascii) {
        const rr = (v, n) => (v >>> n) | (v << (32 - n));
        const K = [], H = [];
        let primeCounter = 0;
        const isComposite = {};
        for (let c = 2; primeCounter < 64; c++) {
            if (!isComposite[c]) {
                for (let i = 0; i < 313; i += c) isComposite[i] = c;
                H[primeCounter] = (Math.pow(c, 0.5) * 4294967296) | 0;
                K[primeCounter++] = (Math.pow(c, 1 / 3) * 4294967296) | 0;
            }
        }
        const bytes = unescape(encodeURIComponent(ascii));
        const words = [];
        const len = bytes.length * 8;
        let s = bytes + '\x80';
        while (s.length % 64 - 56) s += '\x00';
        for (let i = 0; i < s.length; i++) words[i >> 2] |= s.charCodeAt(i) << ((3 - i) % 4) * 8;
        words[words.length] = ((len / Math.pow(2, 32)) | 0);
        words[words.length] = (len | 0);
        const hash = H.slice(0, 8);
        for (let j = 0; j < words.length;) {
            const w = words.slice(j, j += 16), old = hash.slice(0);
            for (let i = 0; i < 64; i++) {
                const w15 = w[i - 15], w2 = w[i - 2];
                const a = hash[0], e = hash[4];
                const t1 = hash[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & hash[5]) ^ ((~e) & hash[6])) + K[i] +
                    (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
                const t2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
                hash.unshift((t1 + t2) | 0);
                hash[4] = (hash[4] + t1) | 0;
                hash.pop();
            }
            for (let i = 0; i < 8; i++) hash[i] = (hash[i] + old[i]) | 0;
        }
        let out = '';
        for (let i = 0; i < 8; i++) for (let j = 3; j + 1; j--) { const b = (hash[i] >> (j * 8)) & 255; out += (b < 16 ? '0' : '') + b.toString(16); }
        return out;
    }
    const newSalt = () => { const a = new Uint8Array(12); (global.crypto && global.crypto.getRandomValues ? global.crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.random() * 256 | 0; })); return Array.from(a).map(b => b.toString(16).padStart(2, '0')).join(''); };
    function pinHash(salt, pin, it) { let h = sha256(salt + ':' + pin); for (let i = 1; i < (it || 1); i++) h = sha256(h + ':' + salt); return h; }
    const makePin = pin => { const salt = newSalt(); return { salt: salt, hash: pinHash(salt, pin, IT_NEW), it: IT_NEW }; };
    const pinMatches = (u, pin) => !!(u && u.pin && u.pin.salt && u.pin.hash && pinHash(u.pin.salt, pin, u.pin.it || 1) === u.pin.hash);

    // ------------------------------------------------------------------
    // Rechte-Katalog je Modul. Weitere Module melden sich mit registerModule() an.
    //   tileTypes: Kachel-Typen des Kiosk, die zu diesem Modul gehören (Reiter in der Verwaltung)
    // ------------------------------------------------------------------
    const CATALOG = {
        kiosk: { label: 'Kiosk', icon: '🖥️', order: 0, tileTypes: [], items: [
            { key: 'settings', type: 'bool', label: 'Einstellungen (⚙️) öffnen', hint: 'Hintergründe, Kacheln, Sicherung …', guest: false, user: true },
            { key: 'fullscreen', type: 'bool', label: 'Vollbild verlassen', hint: 'Ersetzt die bisherige Vollbild-PIN', guest: false, user: true }
        ] },
        smarthome: { label: 'SmartHome', icon: '🏠', order: 10, tileTypes: ['smart_home'], items: [
            { key: 'editor', type: 'bool', label: 'Editor öffnen', hint: 'Grundriss, Räume, Geräte bearbeiten', guest: false, user: true },
            { key: 'sidebar', type: 'enum', label: 'Etagen und Räume', hint: 'Welche Projekte, Etagen und Räume angeboten werden', options: [['full', 'Alles'], ['limited', 'Auswahl']], guest: 'full', user: 'full' },
            { key: 'controls', type: 'bool', label: 'Knöpfe und Regler der Ansicht', hint: 'Gesamt, 3D, ↻, −/+, Aktualisieren, Drehen/Kippen', guest: true, user: true },
            { key: 'devices', type: 'bool', label: 'Geräte schalten', hint: 'Lampen ein/aus, Helligkeit im Gerätefenster', guest: true, user: true },
            { key: 'shelly', type: 'bool', label: 'Shelly-Geräte suchen und verwalten', hint: 'Netzwerk-Suche, Inventar, eigene Namen und Notizen (im Editor)', guest: false, user: false }
        ] },
        apps: { label: 'Apps', icon: '📱', order: 20, tileTypes: ['apps'], items: [] },
        alarm: { label: 'Alarm', icon: '🚨', order: 30, tileTypes: ['alarm_system'], items: [] }
    };
    function registerModule(id, def) { if (!id || !isObj(def) || !Array.isArray(def.items)) return; CATALOG[id] = Object.assign({ label: id, icon: '▫️', order: 50, tileTypes: [] }, def); emit('catalog'); }
    const moduleOfType = type => Object.keys(CATALOG).find(m => (CATALOG[m].tileTypes || []).indexOf(type) >= 0) || sid(type);
    const itemOf = (mod, key) => CATALOG[mod] && CATALOG[mod].items.find(i => i.key === key);

    // ------------------------------------------------------------------
    // Daten: EINE Quelle. Schreiben nur über edit()/editUser(), die den Stand vorher frisch aus dem Speicher holen.
    // ------------------------------------------------------------------
    function parseDB(raw) {
        let d = null;
        try { d = raw ? JSON.parse(raw) : null; } catch (e) { d = null; }
        if (!isObj(d) || !Array.isArray(d.users)) d = { v: 2, timeoutMin: 10, users: [] };
        d.v = 2;
        const t = Number(d.timeoutMin);
        d.timeoutMin = Number.isFinite(t) && t >= 0 ? Math.round(t) : 10;                 // 0 = nie automatisch abmelden
        d.users = d.users.filter(u => isObj(u) && u.id).map(u => {
            u.id = sid(u.id); u.name = sid(u.name) || 'Benutzer';
            u.role = (u.role === 'admin' || u.role === 'guest') ? u.role : 'user';
            if (!isObj(u.perms)) u.perms = {};
            if (!isObj(u.pin) || !u.pin.hash || !u.pin.salt) u.pin = null;
            return u;
        });
        return d;
    }
    let RAW = lsGet(LS_USERS), DB = parseDB(RAW), lastSync = 0;
    function sync() { const raw = lsGet(LS_USERS); if (raw === RAW) return false; RAW = raw; DB = parseDB(raw); return true; }
    function softSync() { const n = Date.now(); if (n - lastSync > 300) { lastSync = n; sync(); } }
    function commit() {
        const raw = JSON.stringify(DB);
        if (!lsSet(LS_USERS, raw)) { toast('Speichern nicht möglich (Browser-Speicher voll oder gesperrt).'); return false; }
        RAW = raw; emit('save'); return true;
    }
    function edit(fn) { sync(); const r = fn(DB); if (r === false) return false; return commit(); }
    function editUser(id, fn) { return edit(db => { const u = db.users.find(x => x.id === id); if (!u) return false; return fn(u, db); }); }
    const byId = id => DB.users.find(u => u.id === id) || null;
    const admins = () => DB.users.filter(u => u.role === 'admin');
    const guestUser = () => DB.users.find(u => u.role === 'guest') || null;
    function active() { softSync(); return admins().some(u => u.pin && u.pin.hash); }

    // ------------------------------------------------------------------
    // Sitzung (sessionStorage: wird nicht exportiert und endet mit dem Fenster)
    // ------------------------------------------------------------------
    function readSession() { try { const s = JSON.parse(ssGet(SS_SESSION) || 'null'); return isObj(s) && s.uid ? s : null; } catch (e) { return null; } }
    function session() {
        const s = readSession(); if (!s) return null;
        const u = byId(s.uid);
        if (!u || u.role === 'guest') return null;
        if (DB.timeoutMin > 0 && Date.now() - (Number(s.last) || 0) > DB.timeoutMin * 60000) { ssDel(SS_SESSION); return null; }
        return s;
    }
    const OPEN = { id: '__open', name: 'Alle', role: 'open', perms: {} };
    function current() {
        softSync();
        if (!admins().some(u => u.pin && u.pin.hash)) return OPEN;
        const s = session();
        return (s && byId(s.uid)) || guestUser() || { id: 'guest', name: 'Gast', role: 'guest', perms: {} };
    }
    const isAdmin = () => { const u = current(); return u.role === 'admin' || u.role === 'open'; };
    function get(mod, key) {
        const u = current(), def = itemOf(mod, key);
        if (u.role === 'open' || u.role === 'admin') return def && def.type === 'enum' ? def.options[0][0] : true;
        const p = u.perms && u.perms[mod];
        if (p && Object.prototype.hasOwnProperty.call(p, key)) return p[key];
        return def ? (u.role === 'guest' ? def.guest : def.user) : false;
    }
    const can = (mod, key) => { const v = get(mod, key); return v === true || (typeof v === 'string' && v !== '' && v !== 'none'); };
    let lastTouch = 0;
    function touch() {
        const s = readSession(), n = Date.now();
        if (!s || n - lastTouch < 15000) return;
        lastTouch = n; s.last = n; ssSet(SS_SESSION, JSON.stringify(s));
    }
    function login(pin) {
        sync(); pin = sid(pin);
        if (!pin) return null;
        const u = DB.users.find(x => x.role !== 'guest' && pinMatches(x, pin));
        if (!u) return null;
        ssSet(SS_SESSION, JSON.stringify({ uid: u.id, last: Date.now() })); lastTouch = Date.now();
        emit('session');
        return u;
    }
    function logout() { ssDel(SS_SESSION); emit('session'); }

    // ------------------------------------------------------------------
    // Projekte, Etagen, Räume – und was davon freigegeben ist
    // ------------------------------------------------------------------
    const lst = x => Array.isArray(x) ? x.filter(isObj) : (isObj(x) ? Object.values(x).filter(isObj) : []);
    function normalizeProject(raw) {
        const floors = lst(raw && raw.floors).map(f => ({ id: sid(f.id), name: sid(f.name) || 'Etage', roomIds: Array.isArray(f.rooms) ? f.rooms.map(sid) : [], rooms: [] }));
        const rooms = lst(raw && raw.rooms).map(r => ({ id: sid(r.id), name: sid(r.name) || 'Raum', floorId: sid(r.floorId !== undefined && r.floorId !== null ? r.floorId : r.floor) })).filter(r => r.id);
        const fl = {}; floors.forEach(f => { fl[f.id] = f; f.roomIds.forEach(rid => { const r = rooms.find(x => x.id === rid); if (r && !r.floorId) r.floorId = f.id; }); });
        floors.forEach(f => {
            const ordered = f.roomIds.map(rid => rooms.find(r => r.id === rid)).filter(r => r && r.floorId === f.id);
            rooms.forEach(r => { if (r.floorId === f.id && ordered.indexOf(r) < 0) ordered.push(r); });
            f.rooms = ordered.map(r => ({ id: r.id, name: r.name }));
        });
        return { floors: floors, rooms: rooms };
    }
    function projects() {
        const out = [];
        try {
            for (let i = 0; i < global.localStorage.length; i++) {
                const k = global.localStorage.key(i);
                if (!k || k.indexOf('project_') !== 0) continue;
                let p = null; try { p = JSON.parse(global.localStorage.getItem(k)); } catch (e) { continue; }
                if (!isObj(p) || !p.floors) continue;
                out.push(Object.assign({ id: k.slice(8), name: sid(p.meta && p.meta.name) || k.slice(8), modified: Number(p.meta && p.meta.modified) || 0 }, normalizeProject(p)));
            }
        } catch (e) { note('Projekte', e.message); }
        return out.sort((a, b) => b.modified - a.modified);
    }
    // Freigaben des aktuellen Benutzers für ein Projekt; null = nicht eingeschränkt
    function allowFor(projectId) {
        if (!active()) return null;
        const u = current();
        if (u.role === 'admin' || u.role === 'open') return null;
        if (get('smarthome', 'sidebar') !== 'limited') return null;
        const a = u.perms && u.perms.smarthome && u.perms.smarthome.allow && u.perms.smarthome.allow[projectId];
        return { floors: new Set(((a && a.floors) || []).map(sid)), rooms: new Set(((a && a.rooms) || []).map(sid)) };
    }
    // Zugriff auf ein Projekt. struktur = { floors:[{id}], rooms:[{id, floorId}] }
    //   floorFull(f): Etage ganz freigegeben (alle Räume + Etagenansicht)
    //   roomOk(r):    Raum freigegeben (ganze Etage oder einzeln)
    //   floorOk(f):   Etage erscheint (ganz oder mit mindestens einem freigegebenen Raum)
    //   any:          mindestens eine Etage erscheint  → sonst wird das Projekt gar nicht angeboten
    function access(projectId, struct) {
        const a = allowFor(projectId);
        if (!a) return { restricted: false, any: true, floorFull: () => true, floorOk: () => true, roomOk: () => true };
        const rooms = (struct && struct.rooms) || [], floors = (struct && struct.floors) || [];
        const rf = {}; rooms.forEach(r => { rf[sid(r.id)] = sid(r.floorId); });
        const full = fid => a.floors.has(sid(fid));
        const roomOk = rid => a.rooms.has(sid(rid)) || (rf[sid(rid)] !== undefined && a.floors.has(rf[sid(rid)]));
        const floorOk = fid => full(fid) || rooms.some(r => sid(r.floorId) === sid(fid) && roomOk(r.id));
        return { restricted: true, any: floors.some(f => floorOk(f.id)), floorFull: full, floorOk: floorOk, roomOk: roomOk };
    }

    // ------------------------------------------------------------------
    // Ereignisse
    // ------------------------------------------------------------------
    const LISTENERS = [];
    let lastUserId = '';
    function emit(kind) {
        lastUserId = current().id;
        LISTENERS.slice().forEach(fn => { try { fn(current(), kind || 'save'); } catch (e) { note('Listener', e.message); } });
        try { doc.dispatchEvent(new CustomEvent('kioskusers:change', { detail: { user: current(), kind: kind || 'save' } })); } catch (e) { /* ignore */ }
        refreshChips();
    }
    const on = fn => { if (typeof fn === 'function' && LISTENERS.indexOf(fn) < 0) LISTENERS.push(fn); };
    const off = fn => { const i = LISTENERS.indexOf(fn); if (i >= 0) LISTENERS.splice(i, 1); };
    global.addEventListener('storage', ev => {                                      // Änderungen aus einem anderen Fenster bzw. aus dem Rahmen
        if (ev.storageArea === global.localStorage && (ev.key === LS_USERS || ev.key === null)) { if (sync()) emit('external'); }
        else if (ev.storageArea === global.sessionStorage && (ev.key === SS_SESSION || ev.key === null)) emit('session');
    });
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(t => doc.addEventListener(t, touch, { capture: true, passive: true }));
    setInterval(() => {                                                              // Sicherheitsnetz: außerhalb geänderte Daten, Zeitablauf der Sitzung
        const changed = sync();
        if (changed) emit('external'); else if (current().id !== lastUserId) emit('session');
    }, 5000);

    // ------------------------------------------------------------------
    // Oberfläche: Stile
    // ------------------------------------------------------------------
    function styles() {
        if ($('ku-style')) return;
        const st = mk('style'); st.id = 'ku-style';
        st.textContent = [
            '.ku-ov,.ku-ov *{box-sizing:border-box}',
            '.ku-ov{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);backdrop-filter:blur(6px);font-family:"Segoe UI",Roboto,Arial,sans-serif;color:#fff;text-align:left}',
            '.ku-ov label{margin:0;display:block}',
            '.ku-ov h2,.ku-ov h3,.ku-ov p{font-family:inherit;color:#fff}',
            '.ku-box{position:relative;max-width:min(94vw,980px);max-height:92vh;display:flex;flex-direction:column;background:linear-gradient(160deg,rgba(38,12,12,.96),rgba(12,10,10,.97));border:1px solid rgba(255,80,80,.35);border-radius:16px;box-shadow:0 20px 70px rgba(0,0,0,.75),0 0 0 1px rgba(255,255,255,.04) inset}',
            '.ku-head{display:flex;align-items:center;gap:12px;padding:16px 20px 12px;border-bottom:1px solid rgba(255,255,255,.08)}',
            '.ku-head h2{margin:0;font-size:18px;font-weight:600;letter-spacing:.3px;flex:1}',
            '.ku-x{border:0;background:rgba(255,255,255,.08);color:#fff;width:34px;height:34px;border-radius:50%;font-size:18px;cursor:pointer;padding:0}',
            '.ku-x:hover{background:rgba(255,255,255,.18)}',
            '.ku-sub{margin:0;padding:10px 20px 0;color:rgba(255,255,255,.7);font-size:13px}',
            /* Anmeldung */
            '.ku-login{width:340px;padding-bottom:18px}',
            '.ku-dots{display:flex;justify-content:center;gap:12px;margin:18px 0 6px;min-height:18px}',
            '.ku-dots i{width:14px;height:14px;border-radius:50%;border:2px solid rgba(255,255,255,.55);display:block}',
            '.ku-dots i.on{background:#ff5a5a;border-color:#ff5a5a;box-shadow:0 0 10px rgba(255,80,80,.8)}',
            '.ku-err{text-align:center;color:#ff8a8a;font-size:13px;min-height:18px;margin:4px 0}',
            '.ku-pad{display:grid;grid-template-columns:repeat(3,76px);gap:10px;justify-content:center;margin:8px 0 4px}',
            '.ku-pad button{height:58px;border-radius:14px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:#fff;font-size:22px;font-weight:500;cursor:pointer;font-family:inherit;padding:0}',
            '.ku-pad button:hover{background:rgba(255,255,255,.16)}',
            '.ku-pad button:active{transform:scale(.96)}',
            '.ku-pad button.ku-ok{background:rgba(255,70,70,.28);border-color:rgba(255,90,90,.6);font-size:16px;font-weight:600}',
            '.ku-shake{animation:kuShake .35s}',
            '@keyframes kuShake{20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}}',
            /* Verwaltung */
            '.ku-admin{width:980px;height:min(88vh,760px)}',
            '.ku-body{flex:1;min-height:0;display:flex}',
            '.ku-list{width:220px;flex:none;border-right:1px solid rgba(255,255,255,.08);padding:12px;overflow-y:auto;display:flex;flex-direction:column;gap:6px}',
            '.ku-user{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.05);cursor:pointer;text-align:left;color:#ddd;font:inherit;width:100%}',
            '.ku-user:hover{background:rgba(255,255,255,.12);color:#fff}',
            '.ku-user.sel{background:rgba(255,70,70,.22);border-color:rgba(255,90,90,.55);color:#fff}',
            '.ku-user b{display:block;font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.ku-user small{display:block;font-size:11.5px;opacity:.7}',
            '.ku-user .tx{min-width:0}',
            '.ku-av{width:30px;height:30px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.1);font-size:15px}',
            '.ku-add{margin-top:6px;border:1px dashed rgba(255,255,255,.3);background:transparent;color:#ddd;border-radius:10px;padding:10px;cursor:pointer;font:inherit}',
            '.ku-add:hover{background:rgba(255,255,255,.08);color:#fff}',
            '.ku-det{flex:1;min-width:0;overflow-y:auto;padding:16px 22px 22px}',
            '.ku-sec{margin:0 0 16px;padding:14px 16px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}',
            '.ku-sec h3{margin:0 0 10px;font-size:14px;font-weight:600;letter-spacing:.3px;display:flex;align-items:center;gap:8px}',
            '.ku-row{display:flex;align-items:center;gap:12px;padding:9px 0;border-top:1px solid rgba(255,255,255,.06)}',
            '.ku-row:first-of-type{border-top:0}',
            '.ku-ov .ku-lab{flex:1 1 auto;min-width:0;font-size:13.5px;margin:0}',
            '.ku-lab small{display:block;opacity:.6;font-size:11.5px;margin-top:1px}',
            '.ku-in{background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.2);color:#fff;border-radius:8px;padding:8px 10px;font:inherit;font-size:14px;margin:0}',
            '.ku-in:focus{outline:none;border-color:rgba(255,90,90,.7);box-shadow:0 0 0 3px rgba(255,70,70,.2)}',
            '.ku-btn{border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:#fff;border-radius:8px;padding:8px 14px;cursor:pointer;font:inherit;font-size:13.5px;white-space:nowrap;margin:0}',
            '.ku-btn:hover{background:rgba(255,255,255,.16)}',
            '.ku-btn.pri{background:rgba(255,70,70,.3);border-color:rgba(255,90,90,.65)}',
            '.ku-btn.pri:hover{background:rgba(255,70,70,.45)}',
            '.ku-btn.dan{border-color:rgba(255,90,90,.45);color:#ffb3b3}',
            '.ku-btn.dan:hover{background:rgba(255,60,60,.2)}',
            '.ku-btn.sm{padding:4px 10px;font-size:12px}',
            /* Schalter: feste Größe, der Knopf läuft über die ganze Bahn */
            '.ku-ov .ku-sw{position:relative;display:inline-block;flex:0 0 46px;width:46px;height:26px;margin:0;padding:0;cursor:pointer;vertical-align:middle}',
            '.ku-sw input{position:absolute;opacity:0;width:100%;height:100%;margin:0;cursor:pointer;z-index:1}',
            '.ku-sw span{position:absolute;inset:0;border-radius:13px;background:rgba(255,255,255,.2);transition:background .15s}',
            '.ku-sw span::after{content:"";position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:transform .15s;box-shadow:0 1px 3px rgba(0,0,0,.4)}',
            '.ku-sw input:checked+span{background:#e0423f}',
            '.ku-sw input:checked+span::after{transform:translateX(20px)}',
            '.ku-sw input:focus-visible+span{box-shadow:0 0 0 3px rgba(255,90,90,.45)}',
            '.ku-ov .ku-sw.sm{flex-basis:36px;width:36px;height:22px}',
            '.ku-sw.sm span{border-radius:11px}',
            '.ku-sw.sm span::after{width:16px;height:16px}',
            '.ku-sw.sm input:checked+span::after{transform:translateX(14px)}',
            '.ku-seg{display:inline-flex;border:1px solid rgba(255,255,255,.2);border-radius:8px;overflow:hidden;flex:none}',
            '.ku-seg button{border:0;background:transparent;color:#ddd;padding:7px 12px;cursor:pointer;font:inherit;font-size:12.5px;margin:0}',
            '.ku-seg button.on{background:rgba(255,70,70,.35);color:#fff}',
            /* Reiter der Module */
            '.ku-tabs{display:flex;gap:6px;overflow-x:auto;padding:0 0 10px;margin:0 0 12px;border-bottom:1px solid rgba(255,255,255,.1);scrollbar-width:thin}',
            '.ku-tab{flex:none;display:flex;align-items:center;gap:7px;padding:8px 14px;border-radius:10px 10px 0 0;border:1px solid transparent;background:rgba(255,255,255,.05);color:#d8d0d0;cursor:pointer;font:inherit;font-size:13.5px;margin:0;white-space:nowrap}',
            '.ku-tab:hover{background:rgba(255,255,255,.12);color:#fff}',
            '.ku-tab.on{background:rgba(255,70,70,.25);border-color:rgba(255,90,90,.5);color:#fff;box-shadow:0 2px 0 #ff5a5a}',
            '.ku-tab .ic{font-size:15px}',
            '.ku-modhint{margin:0 0 8px;font-size:12px;opacity:.65}',
            '.ku-empty{padding:18px 8px;text-align:center;opacity:.7;font-size:13.5px}',
            /* Auswahl der Projekte, Etagen und Räume */
            '.ku-note{font-size:12.5px;opacity:.72;margin:8px 0 2px;line-height:1.45}',
            '.ku-proj{margin:12px 0 0;border:1px solid rgba(255,255,255,.12);border-radius:12px;background:rgba(0,0,0,.22);overflow:hidden}',
            '.ku-proj>summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:10px;padding:11px 14px;background:rgba(255,255,255,.05)}',
            '.ku-proj>summary::-webkit-details-marker{display:none}',
            '.ku-proj>summary::before{content:"▸";opacity:.7;transition:transform .15s;width:12px}',
            '.ku-proj[open]>summary::before{transform:rotate(90deg)}',
            '.ku-proj>summary b{font-size:14px;font-weight:600}',
            '.ku-proj>summary .grow{flex:1}',
            '.ku-badge{font-size:11px;padding:2px 9px;border-radius:999px;background:rgba(255,255,255,.12);font-weight:500;white-space:nowrap}',
            '.ku-badge.ok{background:rgba(46,204,113,.25);color:#c9ffd9}',
            '.ku-badge.warn{background:rgba(255,170,60,.22);color:#ffd9a3}',
            '.ku-pbody{padding:6px 14px 14px}',
            '.ku-floor{padding:12px 0 4px;border-top:1px solid rgba(255,255,255,.07)}',
            '.ku-floor:first-child{border-top:0}',
            '.ku-floor-h{display:flex;align-items:center;gap:10px}',
            '.ku-floor-h b{font-size:13.5px;font-weight:600}',
            '.ku-floor-h small{opacity:.6;font-size:11.5px}',
            '.ku-floor-h .grow{flex:1}',
            '.ku-rchips{display:flex;flex-wrap:wrap;gap:7px;margin:10px 0 4px 46px}',
            '.ku-rchip{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.05);color:#ccc;cursor:pointer;font:inherit;font-size:12.5px;margin:0}',
            '.ku-rchip::before{content:"";width:10px;height:10px;border-radius:50%;border:1.5px solid currentColor;opacity:.7}',
            '.ku-rchip:hover{background:rgba(255,255,255,.12);color:#fff}',
            '.ku-rchip.on{background:rgba(255,70,70,.26);border-color:rgba(255,90,90,.6);color:#fff}',
            '.ku-rchip.on::before{background:#ff5a5a;border-color:#ff5a5a;opacity:1}',
            '.ku-rchip.lock{cursor:default;opacity:.85}',
            '.ku-rchip.lock:hover{background:rgba(255,70,70,.26)}',
            '.ku-badge.sm{margin-left:auto}',
            '.ku-foot{display:flex;align-items:center;gap:10px;padding:12px 20px;border-top:1px solid rgba(255,255,255,.08);font-size:13px;flex-wrap:wrap}',
            '.ku-foot .grow{flex:1}',
            '.ku-foot label{display:flex;align-items:center;gap:8px}',
            '.ku-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483600;background:rgba(20,20,20,.94);color:#fff;border:1px solid rgba(255,255,255,.22);border-radius:10px;padding:10px 16px;font:13.5px "Segoe UI",Arial,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.6);max-width:92vw}',
            /* Anmeldeknopf im Fensterkopf (spiegelbildlich zur Uhr) */
            '.ku-chip{position:absolute;top:50%;left:100px;transform:translateY(-55%);z-index:1004;display:flex;flex-direction:column;align-items:flex-start;gap:0;border:0;background:transparent;color:#fff;cursor:pointer;padding:4px 8px;margin-left:-8px;border-radius:10px;font:inherit;text-align:left;transition:background .2s,text-shadow .2s}',
            '.ku-chip:hover{background:rgba(255,255,255,.08);text-shadow:0 0 10px rgba(255,255,255,.45)}',
            '.ku-chip .l1{font-size:16px;font-weight:600;line-height:1.1;white-space:nowrap}',
            '.ku-chip .l2{font-size:12px;font-weight:400;line-height:1.1;color:rgba(255,255,255,.75);white-space:nowrap}',
            '.ku-chip.in .l1::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#2ecc71;box-shadow:0 0 8px #2ecc71;margin-right:7px;vertical-align:middle}',
            '.ku-chip.inline{position:static;left:auto;top:auto;transform:none;display:inline-flex;vertical-align:middle;margin:0;padding:3px 9px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);border-radius:7px}',
            '.ku-chip.inline .l1{font-size:13px}.ku-chip.inline .l2{display:none}',
            '#editor-titlebar .ku-chip.inline,#shv-toolbar .ku-chip.inline{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.25);color:#fff;padding:4px 10px;margin:0 8px 0 0;border-radius:7px;min-width:0;min-height:0;font-family:"Consolas","Courier New",monospace;flex:none}',
            '#editor-titlebar .ku-chip.inline:hover,#shv-toolbar .ku-chip.inline:hover{background:rgba(255,255,255,.18)}',
            '#editor-titlebar .ku-chip.inline{padding:8px 14px;margin:0 4px 0 0;border-radius:6px}#editor-titlebar .ku-chip.inline .l1{font-size:14px}',
            '.ku-menu{position:fixed;z-index:2147483100;min-width:220px;padding:8px;border-radius:12px;background:rgba(24,14,14,.97);border:1px solid rgba(255,80,80,.35);box-shadow:0 12px 40px rgba(0,0,0,.7);font:14px "Segoe UI",Arial,sans-serif;color:#fff}',
            '.ku-menu .who{padding:6px 10px 10px;border-bottom:1px solid rgba(255,255,255,.1);margin-bottom:6px;font-size:13px;opacity:.85}',
            '.ku-menu button{display:block;width:100%;text-align:left;border:0;background:transparent;color:#fff;padding:9px 10px;border-radius:8px;cursor:pointer;font:inherit;margin:0}',
            '.ku-menu button:hover{background:rgba(255,255,255,.1)}',
            '@media(max-width:760px){.ku-admin{width:96vw;height:92vh}.ku-body{flex-direction:column}.ku-list{width:auto;flex-direction:row;overflow-x:auto;border-right:0;border-bottom:1px solid rgba(255,255,255,.08)}.ku-user{flex:none;width:auto}.ku-rchips{margin-left:0}}'
        ].join('\n');
        doc.head.appendChild(st);
    }
    function toast(msg) {
        styles();
        const old = $('ku-toast'); if (old) old.remove();
        const t = mk('div', 'ku-toast', msg); t.id = 'ku-toast'; t.setAttribute('role', 'status'); doc.body.appendChild(t);
        setTimeout(() => { if (t.parentNode) t.remove(); }, 3600);
    }
    function overlay(cls, title, sub) {
        styles();
        const ov = mk('div', 'ku-ov'), box = mk('div', 'ku-box ' + cls), head = mk('div', 'ku-head');
        box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
        head.appendChild(mk('h2', '', title));
        const x = mk('button', 'ku-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Schließen'); head.appendChild(x);
        box.appendChild(head);
        if (sub) box.appendChild(mk('p', 'ku-sub', sub));
        ov.appendChild(box); doc.body.appendChild(ov);
        const state = { onClose: null };
        const close = () => { if (ov.parentNode) ov.remove(); doc.removeEventListener('keydown', esc, true); if (state.onClose) state.onClose(); };
        const esc = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); close(); if (ov.onCancel) ov.onCancel(); } };
        doc.addEventListener('keydown', esc, true);
        x.addEventListener('click', () => { close(); if (ov.onCancel) ov.onCancel(); });
        ov.addEventListener('pointerdown', ev => { if (ev.target === ov) { close(); if (ov.onCancel) ov.onCancel(); } });
        return { ov: ov, box: box, close: close, state: state };
    }

    // ------------------------------------------------------------------
    // Anmeldung (PIN-Feld mit Ziffernblock)
    // ------------------------------------------------------------------
    function openLogin(opts) {
        opts = opts || {};
        if (!active()) { if (opts.onDone) opts.onDone(current()); return; }
        const d = overlay('ku-login', opts.title || 'Anmelden', opts.text || 'PIN eingeben');
        let pin = '';
        const dots = mk('div', 'ku-dots'), err = mk('div', 'ku-err'), pad = mk('div', 'ku-pad');
        const draw = () => { dots.replaceChildren(); for (let i = 0; i < Math.max(4, pin.length); i++) dots.appendChild(mk('i', i < pin.length ? 'on' : '')); };
        const submit = () => {
            const u = login(pin);
            if (!u) { err.textContent = 'Falsche PIN.'; d.box.classList.remove('ku-shake'); void d.box.offsetWidth; d.box.classList.add('ku-shake'); pin = ''; draw(); return; }
            d.close(); toast('Angemeldet als ' + u.name + (u.role === 'admin' ? ' (Administrator)' : ''));
            if (opts.onDone) opts.onDone(u);
        };
        const key = k => { err.textContent = ''; if (k === '⌫') pin = pin.slice(0, -1); else if (k === 'OK') { submit(); return; } else if (pin.length < 12) pin += k; draw(); };
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'].forEach(k => {
            const b = mk('button', k === 'OK' ? 'ku-ok' : '', k); b.type = 'button'; b.setAttribute('aria-label', k === '⌫' ? 'Löschen' : k);
            b.addEventListener('click', () => key(k)); pad.appendChild(b);
        });
        d.box.append(dots, err, pad);
        d.ov.onCancel = () => { if (opts.onCancel) opts.onCancel(); };
        d.box.addEventListener('keydown', ev => {
            if (/^[0-9]$/.test(ev.key)) { ev.preventDefault(); key(ev.key); }
            else if (ev.key === 'Backspace') { ev.preventDefault(); key('⌫'); }
            else if (ev.key === 'Enter') { ev.preventDefault(); key('OK'); }
        });
        d.box.tabIndex = -1; draw(); setTimeout(() => d.box.focus(), 30);
    }
    function requireRight(mod, key, cb, text) {
        if (can(mod, key)) { cb(true); return; }
        const it = itemOf(mod, key);
        openLogin({ title: 'Anmeldung erforderlich', text: text || ('Für „' + (it ? it.label : key) + '“ ist eine Anmeldung nötig.'),
            onDone: () => { if (can(mod, key)) cb(true); else { toast('Dieser Benutzer darf das nicht.'); cb(false); } }, onCancel: () => cb(false) });
    }
    function requireAdmin(cb, text) {
        if (isAdmin()) { cb(true); return; }
        openLogin({ title: 'Administrator-PIN', text: text || 'Dafür ist die PIN eines Administrators nötig.',
            onDone: u => { if (u.role === 'admin') cb(true); else { toast('Nur Administratoren dürfen das.'); cb(false); } }, onCancel: () => cb(false) });
    }

    // ------------------------------------------------------------------
    // Anmeldeknopf (Fensterkopf des Kiosks bzw. Werkzeugleiste der eigenständigen SmartHome-Seite)
    // ------------------------------------------------------------------
    const CHIPS = new Set();
    function fillChip(b) {
        const u = current(), onn = u.role === 'admin' || u.role === 'user';
        b.classList.toggle('in', onn);
        b.replaceChildren(mk('span', 'l1', onn ? u.name : (u.role === 'open' ? 'Benutzer' : 'Gast')), mk('span', 'l2', onn ? (u.role === 'admin' ? 'Administrator' : 'Angemeldet') : (u.role === 'open' ? 'Verwaltung einrichten' : 'Anmelden')));
        b.title = onn ? 'Angemeldet als ' + u.name + ' – antippen für Abmelden' : (u.role === 'open' ? 'Benutzerverwaltung ist noch nicht eingerichtet' : 'Als Benutzer anmelden (PIN)');
        b.setAttribute('aria-label', b.title);
    }
    function refreshChips() { CHIPS.forEach(b => { if (!b.isConnected) { CHIPS.delete(b); return; } fillChip(b); }); }
    function mountChip(host, opts) {
        opts = opts || {}; styles();
        if (!host) return null;
        let b = host.querySelector(':scope > .ku-chip');
        if (!b) { b = mk('button', 'ku-chip' + (opts.inline ? ' inline' : '')); b.type = 'button'; if (opts.before) host.insertBefore(b, opts.before); else host.appendChild(b); }
        b.__opts = opts; CHIPS.add(b); fillChip(b);
        if (!b.__wired) {
            b.__wired = true;
            b.addEventListener('click', ev => { ev.stopPropagation(); chipClick(b); });
            b.addEventListener('pointerdown', ev => ev.stopPropagation());
        }
        return b;
    }
    function chipClick(b) {
        const u = current();
        if (u.role === 'open') { openAdmin(b.__opts.admin || {}); return; }
        if (u.role === 'guest') { openLogin({}); return; }
        const old = $('ku-menu'); if (old) { old.remove(); return; }
        styles();
        const m = mk('div', 'ku-menu'); m.id = 'ku-menu';
        m.appendChild(mk('div', 'who', 'Angemeldet als ' + u.name + (u.role === 'admin' ? ' · Administrator' : '')));
        const item = (t, fn) => { const x = mk('button', '', t); x.type = 'button'; x.addEventListener('click', () => { m.remove(); fn(); }); m.appendChild(x); };
        item('🔒 Abmelden', () => { logout(); toast('Abgemeldet – Gast-Rechte gelten.'); });
        if (u.role === 'admin') item('👥 Benutzerverwaltung', () => openAdmin(b.__opts.admin || {}));
        doc.body.appendChild(m);
        const r = b.getBoundingClientRect();
        m.style.left = Math.max(8, Math.min(global.innerWidth - m.offsetWidth - 8, r.left)) + 'px';
        m.style.top = (r.bottom + 6) + 'px';
        const offf = ev => { if (!m.contains(ev.target)) { m.remove(); doc.removeEventListener('pointerdown', offf, true); } };
        setTimeout(() => doc.addEventListener('pointerdown', offf, true), 0);
    }

    // ------------------------------------------------------------------
    // Reiter der Verwaltung: Kiosk + je Kachel des Kiosk (localStorage "tiles"), darunter die Rechte des Moduls
    // ------------------------------------------------------------------
    function readTiles() { try { const a = JSON.parse(lsGet(LS_TILES) || '[]'); return Array.isArray(a) ? a.filter(t => isObj(t) && t.id) : []; } catch (e) { return []; } }
    //   id: Reiter-ID (Kachel-ID bzw. Modul), mod: Modul, dessen Rechte der Reiter zeigt
    function moduleTabs(opts) {
        const tabs = [], seen = {}, only = opts && opts.modules ? opts.modules : null;
        const add = (id, mod, label, icon, hint) => { if (seen[id] || (only && only.indexOf(mod) < 0)) return; seen[id] = 1; tabs.push({ id: id, mod: mod, label: label, icon: icon, hint: hint || '' }); };
        add('kiosk', 'kiosk', CATALOG.kiosk.label, CATALOG.kiosk.icon);
        const tiles = readTiles(), usedMods = {};
        const perMod = {}; tiles.forEach(t => { const m = moduleOfType(t.type); (perMod[m] = perMod[m] || []).push(t); });
        tiles.forEach(t => {
            const m = moduleOfType(t.type), M = CATALOG[m] || { label: sid(t.type) || 'Modul', icon: '▫️', items: [] }, same = perMod[m];
            usedMods[m] = 1;
            add('tile:' + t.id, m, sid(t.name) || M.label, M.icon, same.length > 1 && M.items.length ? 'Die Rechte gelten für alle Kacheln vom Typ „' + M.label + '“: ' + same.map(x => sid(x.name)).join(', ') + '.' : '');
        });
        Object.keys(CATALOG).sort((a, b) => CATALOG[a].order - CATALOG[b].order).forEach(m => { if (m !== 'kiosk' && CATALOG[m].items.length && !usedMods[m]) add(m, m, CATALOG[m].label, CATALOG[m].icon); });   // Modul ohne Kachel
        return tabs;
    }

    // ------------------------------------------------------------------
    // Benutzerverwaltung (nur Administratoren). opts.modules: nur diese Module (z. B. ['smarthome']); opts.projectId: zuerst geöffnetes Projekt
    // ------------------------------------------------------------------
    function openAdmin(opts) {
        opts = opts || {};
        sync();
        if (active() && !isAdmin()) { openLogin({ title: 'Benutzerverwaltung', text: 'Nur für Administratoren – bitte mit Administrator-PIN anmelden.', onDone: u => { if (u.role === 'admin') openAdmin(opts); else toast('Nur Administratoren dürfen Benutzer verwalten.'); } }); return; }
        if (!active()) { openSetup(opts); return; }
        edit(db => { if (db.users.some(u => u.role === 'guest')) return false; db.users.push({ id: 'guest', name: 'Gast', role: 'guest', pin: null, perms: {} }); });
        const tabs = moduleTabs(opts);
        const scope = opts.modules ? tabs.map(t => t.label).join(', ') : 'Kiosk und alle Kacheln';
        const d = overlay('ku-admin', 'Benutzerverwaltung', 'Rechte für: ' + scope + '. Änderungen werden sofort gespeichert.');
        const body = mk('div', 'ku-body'), list = mk('div', 'ku-list'), det = mk('div', 'ku-det');
        const userBox = mk('div'), rightsBox = mk('div');
        det.append(userBox, rightsBox); body.append(list, det); d.box.appendChild(body);
        const ST = { sel: current().id !== '__open' ? current().id : 'guest', tab: tabs.length ? tabs[0].id : null };
        if (!byId(ST.sel)) ST.sel = 'guest';

        // Fußzeile: automatisch abmelden
        const foot = mk('div', 'ku-foot');
        const tl = mk('label', '', 'Automatisch abmelden nach '); const ti = mk('input', 'ku-in'); ti.type = 'number'; ti.min = '0'; ti.max = '240'; ti.step = '1'; ti.style.width = '76px'; ti.value = String(DB.timeoutMin);
        ti.setAttribute('aria-label', 'Minuten bis zur automatischen Abmeldung (0 = nie)');
        const commitTimeout = () => {
            const v = Number(ti.value);
            if (ti.value !== '' && Number.isFinite(v) && v >= 0 && v <= 240) { const n = Math.round(v); edit(db => { db.timeoutMin = n; }); ti.value = String(n); toast(n === 0 ? 'Keine automatische Abmeldung.' : 'Abmeldung nach ' + n + ' Min. ohne Bedienung.'); }
            else ti.value = String(DB.timeoutMin);
        };
        ti.addEventListener('change', commitTimeout);
        ti.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ti.blur(); } });
        tl.append(ti, doc.createTextNode(' Minuten ohne Bedienung (0 = nie)'));
        foot.append(tl, mk('span', 'grow'));
        const lo = mk('button', 'ku-btn', 'Abmelden'); lo.type = 'button'; lo.addEventListener('click', () => { d.close(); logout(); toast('Abgemeldet.'); });
        foot.appendChild(lo); d.box.appendChild(foot);

        const roleLabel = u => u.role === 'admin' ? 'Administrator' : u.role === 'guest' ? 'ohne Anmeldung' : 'Benutzer';
        const icon = u => u.role === 'admin' ? '👑' : u.role === 'guest' ? '👤' : '🙂';
        const selUser = () => byId(ST.sel) || guestUser();

        function renderList() {
            list.replaceChildren();
            const order = u => u.role === 'admin' ? 0 : u.role === 'user' ? 1 : 2;
            DB.users.slice().sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name)).forEach(u => {
                const b = mk('button', 'ku-user' + (u.id === ST.sel ? ' sel' : '')); b.type = 'button';
                const t = mk('span', 'tx'); t.append(mk('b', '', u.name), mk('small', '', roleLabel(u) + (u.id === current().id ? ' · angemeldet' : '')));
                b.append(mk('span', 'ku-av', icon(u)), t);
                b.addEventListener('click', () => { ST.sel = u.id; renderList(); renderUser(); renderRights(); });
                list.appendChild(b);
            });
            const add = mk('button', 'ku-add', '＋ Benutzer anlegen'); add.type = 'button';
            add.addEventListener('click', () => {
                const id = 'u' + Date.now().toString(36);
                edit(db => { let n = 1; while (db.users.some(u => u.name === 'Benutzer ' + n)) n++; db.users.push({ id: id, name: 'Benutzer ' + n, role: 'user', pin: null, perms: {} }); });
                ST.sel = id; renderList(); renderUser(); renderRights();
            });
            list.appendChild(add);
        }

        function renderUser() {
            userBox.replaceChildren();
            const u = selUser(); if (!u) return;
            const s1 = mk('div', 'ku-sec');
            const h = mk('h3', '', icon(u) + ' ' + u.name);
            h.appendChild(mk('span', 'ku-badge ' + (u.pin || u.role === 'guest' ? 'ok' : 'warn') + ' sm', u.role === 'guest' ? 'ohne PIN' : (u.pin ? 'PIN gesetzt' : 'keine PIN')));
            s1.appendChild(h);
            if (u.role === 'guest') s1.appendChild(mk('p', 'ku-note', 'Der Gast ist aktiv, solange niemand angemeldet ist – auch nach dem automatischen Abmelden.'));
            else {
                const uid = u.id;
                const r1 = mk('div', 'ku-row'); const l1 = mk('div', 'ku-lab', 'Name'); const ni = mk('input', 'ku-in'); ni.value = u.name; ni.maxLength = 40; ni.setAttribute('aria-label', 'Name');
                const saveName = () => {
                    const v = ni.value.trim();
                    if (!v) { ni.value = selUser().name; return; }
                    if (v === selUser().name) return;
                    editUser(uid, x => { x.name = v; }); renderList(); h.firstChild.textContent = icon(selUser()) + ' ' + v;
                };
                ni.addEventListener('change', saveName);
                ni.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ni.blur(); } });
                r1.append(l1, ni); s1.appendChild(r1);
                const r2 = mk('div', 'ku-row'); const l2 = mk('div', 'ku-lab', 'Rolle'); l2.appendChild(mk('small', '', 'Administratoren haben alle Rechte und verwalten Benutzer'));
                const seg = mk('div', 'ku-seg');
                [['user', 'Benutzer'], ['admin', 'Administrator']].forEach(([v, t]) => {
                    const b = mk('button', u.role === v ? 'on' : '', t); b.type = 'button';
                    b.addEventListener('click', () => {
                        const cur = selUser(); if (cur.role === v) return;
                        if (cur.role === 'admin' && admins().length <= 1) { toast('Es muss mindestens einen Administrator geben.'); return; }
                        editUser(uid, x => { x.role = v; }); renderList(); renderUser(); renderRights();
                    });
                    seg.appendChild(b);
                });
                r2.append(l2, seg); s1.appendChild(r2);
                const r3 = mk('div', 'ku-row'); const l3 = mk('div', 'ku-lab', u.pin ? 'PIN zurücksetzen' : 'PIN festlegen'); l3.appendChild(mk('small', '', '4 bis 12 Ziffern, je Benutzer eindeutig'));
                const p1 = mk('input', 'ku-in'); p1.type = 'password'; p1.inputMode = 'numeric'; p1.placeholder = 'Neue PIN'; p1.style.width = '116px'; p1.autocomplete = 'new-password';
                const p2 = mk('input', 'ku-in'); p2.type = 'password'; p2.inputMode = 'numeric'; p2.placeholder = 'Wiederholen'; p2.style.width = '116px'; p2.autocomplete = 'new-password';
                const ps = mk('button', 'ku-btn pri', 'Speichern'); ps.type = 'button';
                const savePin = () => {
                    const a = p1.value.trim(), b = p2.value.trim();
                    if (!/^\d{4,12}$/.test(a)) { toast('Die PIN braucht 4 bis 12 Ziffern.'); return; }
                    if (a !== b) { toast('Die beiden Eingaben stimmen nicht überein.'); return; }
                    sync();
                    if (DB.users.some(x => x.id !== uid && pinMatches(x, a))) { toast('Diese PIN hat schon ein anderer Benutzer.'); return; }
                    const np = makePin(a);
                    if (editUser(uid, x => { x.pin = np; })) { toast('PIN für ' + selUser().name + ' gespeichert.'); renderList(); renderUser(); }
                };
                ps.addEventListener('click', savePin);
                [p1, p2].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); savePin(); } }));
                r3.append(l3, p1, p2, ps); s1.appendChild(r3);
                const r4 = mk('div', 'ku-row'); r4.appendChild(mk('div', 'ku-lab', ''));
                const del = mk('button', 'ku-btn dan', 'Benutzer löschen'); del.type = 'button';
                del.addEventListener('click', () => {
                    const cur = selUser();
                    if (cur.role === 'admin' && admins().length <= 1) { toast('Der letzte Administrator kann nicht gelöscht werden.'); return; }
                    if (!global.confirm('„' + cur.name + '“ wirklich löschen?')) return;
                    edit(db => { db.users = db.users.filter(x => x.id !== uid); });
                    const s = readSession(); if (s && s.uid === uid) ssDel(SS_SESSION);
                    ST.sel = 'guest'; renderList(); renderUser(); renderRights();
                });
                r4.appendChild(del); s1.appendChild(r4);
            }
            userBox.appendChild(s1);
        }

        function sw(checked, onChange, label, small) {
            const w = mk('label', 'ku-sw' + (small ? ' sm' : '')); const i = mk('input'); i.type = 'checkbox'; i.checked = !!checked; i.setAttribute('role', 'switch'); i.setAttribute('aria-label', label || '');
            i.addEventListener('change', () => onChange(i.checked)); w.append(i, mk('span')); return w;
        }
        const permValue = (u, mod, it) => { const P = u.perms && u.perms[mod]; return P && Object.prototype.hasOwnProperty.call(P, it.key) ? P[it.key] : (u.role === 'guest' ? it.guest : it.user); };
        const setPerm = (uid, mod, key, val) => editUser(uid, x => { if (!isObj(x.perms[mod])) x.perms[mod] = {}; x.perms[mod][key] = val; });

        function renderRights() {
            rightsBox.replaceChildren();
            const u = selUser(); if (!u) return;
            const sec = mk('div', 'ku-sec'); sec.appendChild(mk('h3', '', '🔑 Rechte'));
            if (u.role === 'admin') { sec.appendChild(mk('p', 'ku-note', 'Administratoren dürfen in allen Modulen alles.')); rightsBox.appendChild(sec); return; }
            if (!tabs.length) { sec.appendChild(mk('div', 'ku-empty', 'Keine Module gefunden.')); rightsBox.appendChild(sec); return; }
            if (!tabs.some(t => t.id === ST.tab)) ST.tab = tabs[0].id;
            if (tabs.length > 1) {
                const bar = mk('div', 'ku-tabs'); bar.setAttribute('role', 'tablist');
                tabs.forEach(t => {
                    const b = mk('button', 'ku-tab' + (t.id === ST.tab ? ' on' : '')); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', t.id === ST.tab ? 'true' : 'false');
                    b.append(mk('span', 'ic', t.icon), mk('span', 'tx', t.label)); b.title = t.hint || t.label;
                    b.addEventListener('click', () => { ST.tab = t.id; renderRights(); });
                    bar.appendChild(b);
                });
                sec.appendChild(bar);
            }
            const tab = tabs.find(t => t.id === ST.tab), M = CATALOG[tab.mod];
            if (tab.hint) sec.appendChild(mk('p', 'ku-modhint', tab.hint));
            if (!M || !M.items.length) { sec.appendChild(mk('div', 'ku-empty', 'Für dieses Modul gibt es noch keine einstellbaren Rechte. Sobald es welche anbietet, erscheinen sie hier.')); rightsBox.appendChild(sec); return; }
            M.items.forEach(it => {
                const val = permValue(u, tab.mod, it);
                const r = mk('div', 'ku-row'); const l = mk('div', 'ku-lab', it.label); if (it.hint) l.appendChild(mk('small', '', it.hint)); r.appendChild(l);
                if (it.type === 'bool') {
                    const s = sw(val, v => setPerm(u.id, tab.mod, it.key, v), it.label); r.appendChild(s);
                    l.style.cursor = 'pointer'; l.addEventListener('click', () => s.querySelector('input').click());
                } else {
                    const seg = mk('div', 'ku-seg');
                    it.options.forEach(([v, t]) => { const b = mk('button', val === v ? 'on' : '', t); b.type = 'button'; b.addEventListener('click', () => { setPerm(u.id, tab.mod, it.key, v); renderRights(); }); seg.appendChild(b); });
                    r.appendChild(seg);
                }
                sec.appendChild(r);
                if (tab.mod === 'smarthome' && it.key === 'sidebar' && val === 'limited') sec.appendChild(allowTree(u));
            });
            rightsBox.appendChild(sec);
        }

        // Projekte, Etagen und Räume wählen
        function allowTree(u) {
            const wrap = mk('div');
            const projs = projects();
            wrap.appendChild(mk('p', 'ku-note', 'Wähle je Projekt ganze Etagen oder einzelne Räume. Ohne Auswahl wird das Projekt dem Benutzer gar nicht angeboten. Eine ganze Etage enthält alle ihre Räume und die Etagenansicht. Bei einzelnen Räumen gibt es keine Etagenansicht; die übrigen Räume der Etage bleiben sichtbar, zeigen aber nur neutrale Zustände (Fenster und Türen zu, Geräte aus).'));
            if (!projs.length) { wrap.appendChild(mk('div', 'ku-empty', 'Noch kein Projekt gespeichert.')); return wrap; }
            const uid = u.id;
            const allowOf = x => { if (!isObj(x.perms.smarthome)) x.perms.smarthome = {}; const P = x.perms.smarthome; if (!isObj(P.allow)) P.allow = {}; return P; };
            const A = (user, pid) => { const a = user.perms && user.perms.smarthome && user.perms.smarthome.allow && user.perms.smarthome.allow[pid]; return { floors: ((a && a.floors) || []).map(sid), rooms: ((a && a.rooms) || []).map(sid) }; };
            const writeA = (pid, fn) => { const keepTop = det.scrollTop; editUser(uid, x => { const P = allowOf(x); const cur = A(x, pid); fn(cur); P.allow[pid] = { floors: cur.floors, rooms: cur.rooms }; }); renderRights(); det.scrollTop = keepTop; };
            const tog = (arr, id, onn) => { const i = arr.indexOf(id); if (onn && i < 0) arr.push(id); if (!onn && i >= 0) arr.splice(i, 1); };
            const open0 = new Set(); if (opts.projectId) open0.add(opts.projectId);
            projs.forEach((p, idx) => {
                const a = A(selUser(), p.id);
                const nRooms = p.rooms.length;
                const okRooms = p.floors.reduce((n, f) => n + (a.floors.indexOf(f.id) >= 0 ? f.rooms.length : f.rooms.filter(r => a.rooms.indexOf(r.id) >= 0).length), 0);
                const det2 = mk('details', 'ku-proj'); det2.open = open0.has(p.id) || okRooms > 0 || projs.length === 1 || idx === 0 && projs.length <= 2;
                const sum = mk('summary'); sum.appendChild(mk('b', '', p.name));
                sum.appendChild(mk('span', 'ku-badge ' + (okRooms > 0 ? 'ok' : 'warn'), okRooms > 0 ? okRooms + ' von ' + nRooms + ' Räumen' : 'wird nicht angeboten'));
                sum.appendChild(mk('span', 'grow'));
                const bAll = mk('button', 'ku-btn sm', 'Alle'); bAll.type = 'button'; const bNone = mk('button', 'ku-btn sm', 'Keine'); bNone.type = 'button';
                [bAll, bNone].forEach(b => b.addEventListener('click', e => e.stopPropagation()));
                bAll.addEventListener('click', e => { e.preventDefault(); writeA(p.id, c => { c.floors = p.floors.map(f => f.id); c.rooms = []; }); });
                bNone.addEventListener('click', e => { e.preventDefault(); writeA(p.id, c => { c.floors = []; c.rooms = []; }); });
                sum.append(bAll, bNone); det2.appendChild(sum);
                const pb = mk('div', 'ku-pbody');
                if (!p.floors.length) pb.appendChild(mk('div', 'ku-empty', 'Dieses Projekt hat noch keine Etagen.'));
                p.floors.forEach(f => {
                    const full = a.floors.indexOf(f.id) >= 0;
                    const cnt = full ? f.rooms.length : f.rooms.filter(r => a.rooms.indexOf(r.id) >= 0).length;
                    const fe = mk('div', 'ku-floor'), fh = mk('div', 'ku-floor-h');
                    fh.appendChild(sw(full, v => writeA(p.id, c => { tog(c.floors, f.id, v); if (v) c.rooms = c.rooms.filter(r => f.rooms.every(x => x.id !== r)); }), 'Ganze Etage ' + f.name, true));
                    const tx = mk('span'); tx.append(mk('b', '', f.name), doc.createTextNode(' '), mk('small', '', full ? 'ganze Etage inkl. Etagenansicht' : (cnt ? 'nur einzelne Räume' : 'nicht freigegeben')));
                    fh.append(tx, mk('span', 'grow'), mk('span', 'ku-badge' + (cnt ? ' ok' : ''), cnt + '/' + f.rooms.length));
                    fe.appendChild(fh);
                    if (f.rooms.length) {
                        const chips = mk('div', 'ku-rchips');
                        f.rooms.forEach(r => {
                            const onn = full || a.rooms.indexOf(r.id) >= 0;
                            const c = mk('button', 'ku-rchip' + (onn ? ' on' : '') + (full ? ' lock' : ''), r.name); c.type = 'button'; c.setAttribute('aria-pressed', onn ? 'true' : 'false');
                            if (full) c.title = 'Durch die ganze Etage freigegeben';
                            else c.addEventListener('click', () => writeA(p.id, cc => tog(cc.rooms, r.id, !onn)));
                            chips.appendChild(c);
                        });
                        fe.appendChild(chips);
                    }
                    pb.appendChild(fe);
                });
                det2.appendChild(pb); wrap.appendChild(det2);
            });
            return wrap;
        }

        // Änderungen aus einem anderen Fenster einarbeiten (nicht bei eigenen Änderungen: dort würde die Eingabe verloren gehen)
        const onExt = (u, kind) => { if (kind === 'external') { if (!byId(ST.sel)) ST.sel = 'guest'; ti.value = String(DB.timeoutMin); renderList(); renderUser(); renderRights(); } };
        on(onExt); d.state.onClose = () => off(onExt);
        renderList(); renderUser(); renderRights();
    }

    // Ersteinrichtung: ersten Administrator anlegen
    function openSetup(opts) {
        const d = overlay('ku-login', 'Benutzerverwaltung einrichten', 'Lege den ersten Administrator an. Danach gelten ohne Anmeldung die Gast-Rechte.');
        d.box.style.width = '420px';
        const sec = mk('div', 'ku-det'); sec.style.padding = '14px 20px 6px';
        const row = (lab, el) => { const r = mk('div', 'ku-row'); r.append(mk('div', 'ku-lab', lab), el); sec.appendChild(r); return el; };
        const legacy = lsGet('pinHash');
        const name = row('Name', mk('input', 'ku-in')); name.value = 'Admin'; name.maxLength = 40;
        let old = null;
        if (legacy) { old = row('Bisherige Vollbild-PIN', mk('input', 'ku-in')); old.type = 'password'; old.inputMode = 'numeric'; old.autocomplete = 'off'; }
        const p1 = row('Neue PIN', mk('input', 'ku-in')); p1.type = 'password'; p1.inputMode = 'numeric'; p1.autocomplete = 'new-password';
        const p2 = row('PIN wiederholen', mk('input', 'ku-in')); p2.type = 'password'; p2.inputMode = 'numeric'; p2.autocomplete = 'new-password';
        if (legacy) sec.appendChild(mk('p', 'ku-note', 'Im Kiosk ist bereits eine Vollbild-PIN gesetzt. Zur Bestätigung bitte diese PIN eingeben.'));
        d.box.appendChild(sec);
        const foot = mk('div', 'ku-foot'); foot.appendChild(mk('span', 'grow'));
        const ok = mk('button', 'ku-btn pri', 'Administrator anlegen'); ok.type = 'button'; foot.appendChild(ok); d.box.appendChild(foot);
        ok.addEventListener('click', async () => {
            if (legacy) {
                let h = null;
                try { const buf = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(old.value || '')); h = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join(''); } catch (e) { h = sha256(old.value || ''); }
                if (h !== legacy) { toast('Die bisherige Vollbild-PIN stimmt nicht.'); return; }
            }
            const a = p1.value.trim(), b = p2.value.trim(), n = name.value.trim() || 'Admin';
            if (!/^\d{4,12}$/.test(a)) { toast('Die PIN braucht 4 bis 12 Ziffern.'); return; }
            if (a !== b) { toast('Die beiden Eingaben stimmen nicht überein.'); return; }
            const u = { id: 'admin' + Date.now().toString(36), name: n, role: 'admin', pin: makePin(a), perms: {} };
            edit(db => { db.users = db.users.filter(x => x.role !== 'admin' || (x.pin && x.pin.hash)); db.users.unshift(u); if (!db.users.some(x => x.role === 'guest')) db.users.push({ id: 'guest', name: 'Gast', role: 'guest', pin: null, perms: {} }); });
            ssSet(SS_SESSION, JSON.stringify({ uid: u.id, last: Date.now() })); emit('session');
            d.close(); toast('Administrator „' + n + '“ angelegt und angemeldet.');
            openAdmin(opts);
        });
        setTimeout(() => (old || p1).focus(), 30);
    }

    // ==================================================================
    // Anbindung: Editor-Export und -Löschen (enthalten die Benutzerdaten) nur für Administratoren
    // ==================================================================
    function installGuards() {
        let RD = null; try { RD = typeof RoomDesigner !== 'undefined' ? RoomDesigner : null; } catch (e) { RD = null; }
        if (!RD) return false;
        ['exportProjectJSON', 'clearProjectJSON'].forEach(n => {
            const o = RD[n]; if (typeof o !== 'function' || o.__ku) return;
            const w = function () {
                const self = this, args = arguments;
                if (!active() || isAdmin()) return o.apply(self, args);
                requireAdmin(ok => { if (ok) o.apply(self, args); }, n === 'clearProjectJSON' ? 'Löscht auch alle Benutzer – nur mit Administrator-PIN.' : 'Die Sicherung enthält die Benutzerdaten – nur mit Administrator-PIN.');
            };
            w.__ku = true; RD[n] = w;
        });
        return true;
    }
    function fixKioskTexts() {                                                         // Hinweis im Kiosk-Reiter "Benutzer": "Projekt wechseln" ist kein Recht mehr
        doc.querySelectorAll('#userSettings .ku-kiosk-list li').forEach(li => { li.innerHTML = li.innerHTML.replace(/,\s*Projekt wechseln/, '').replace('linke Seitenleiste (alle oder ausgewählte Etagen/Räume)', 'Etagen und Räume (alle oder Auswahl je Projekt)'); });
    }

    // ==================================================================
    // Anbindung: SmartHome-Ansicht (smarthome.view.js)
    //   - Projekt wird nur angeboten, wenn mindestens eine Etage oder ein Raum freigegeben ist; Wechsel nur bei mehr als einem Projekt
    //   - Ganze Etage freigegeben: alle Räume + Etagenansicht („Gesamt“). Nur einzelne Räume: keine Etagenansicht, immer ein Raum gewählt
    //   - Nicht freigegebene Räume bleiben im Plan sichtbar, ihre Zustände (Türen, Fenster, Rolladen, Geräte) sind aber stets neutral
    // Die Anbindung ersetzt zur Laufzeit einzelne Methoden der Ansicht; die Datei der Ansicht bleibt unverändert.
    // ==================================================================
    const EMPTY_SET = new Set();
    let aclRev = 0;
    function installSmartHome() {
        const V = global.SmartHomeView;
        if (!V) return false;
        if (V.__kuAccess) return true;
        const need = ['refresh', 'setRoom', 'setActiveFloor', 'showFloor', '_renderSidebar', '_renderToolbar', '_renderBottom', '_floorRooms', '_roomsOf', '_floorOpen', '_setFloorOpen', '_fit', 'draw', 'closePopup'];
        const missing = need.filter(n => typeof V[n] !== 'function');
        if (missing.length) { note('SmartHome', 'Ansicht passt nicht: ' + missing.join(', ')); return false; }
        V.__kuAccess = true;
        const makeEl = (tag, cls, text) => mk(tag, cls, text);

        // ---------- Zugriff ----------
        let accCache = null;
        V._access = function () {
            const m = this.model; if (!m) return null;
            if (accCache && accCache.m === m && accCache.rev === aclRev && accCache.pid === this.projectId) return accCache.v;
            const v = access(this.projectId, { floors: m.floors.map(f => ({ id: sid(f.id) })), rooms: m.rooms.map(r => ({ id: sid(r.id), floorId: sid(r.floorId) })) });
            accCache = { m: m, rev: aclRev, pid: this.projectId, v: v };
            return v.restricted ? v : null;
        };
        V._floorFull = function (fid) { const a = this._access(); return !a || a.floorFull(sid(fid)); };
        V._floorOk = function (fid) { const a = this._access(); return !a || a.floorOk(sid(fid)); };
        V._roomOk = function (rid) { const a = this._access(); return !a || a.roomOk(sid(rid)); };
        V._firstRoomOf = function (fid) { return this._roomsOf(fid).find(r => this._roomOk(r.id)) || null; };
        // Auswahl auf Erlaubtes zurückführen; gibt true zurück, wenn etwas geändert wurde
        V._enforceAcl = function () {
            const m = this.model; if (!m) return false;
            let changed = false;
            if (this.activeFloor && !this._floorOk(this.activeFloor)) { const f = m.floors.find(x => this._floorOk(x.id)); this.activeFloor = f ? f.id : this.activeFloor; this.activeRoom = null; changed = true; }
            if (this.activeRoom && !this._roomOk(this.activeRoom)) { this.activeRoom = null; changed = true; }
            if (this.activeFloor && !this.activeRoom && !this._floorFull(this.activeFloor)) { const r = this._firstRoomOf(this.activeFloor); if (r) { this.activeRoom = r.id; changed = true; } }
            return changed;
        };

        // ---------- Navigation ----------
        const oSetFloor = V.setActiveFloor;
        V.setActiveFloor = function (id) {
            if (!this.model) return oSetFloor.apply(this, arguments);
            if (!this._floorOk(id)) return;
            if (!this._floorFull(id)) { const r = this._firstRoomOf(id); if (r) this.setRoom(r.id); return; }          // keine Etagenansicht ohne ganze Etage
            return oSetFloor.apply(this, arguments);
        };
        const oShow = V.showFloor;
        V.showFloor = function () {
            if (this.model && !this._floorFull(this.activeFloor)) { this._fit(true); return; }
            return oShow.apply(this, arguments);
        };
        if (typeof V.openMarkerPopup === 'function') {
            const oPop = V.openMarkerPopup;
            V.openMarkerPopup = function (mkr) { if (mkr && this.model && !this._roomOk(mkr.roomId)) return; return oPop.apply(this, arguments); };   // Geräte nicht freigegebener Räume nicht öffnen
        }

        // ---------- Projekte ----------
        function allowedProjects() {
            const out = [];
            projects().forEach(p => { const a = access(p.id, { floors: p.floors, rooms: p.rooms }); if (a.any) out.push({ id: p.id, name: p.name, modified: p.modified }); });
            return out;
        }
        const restrictedNow = () => { const a = allowFor('__x'); return !!a; };
        function ensureProject() {
            if (!restrictedNow()) return true;
            const list = allowedProjects();
            if (!list.length) return false;
            const last = lsGet('last_project');
            if (!list.some(p => p.id === last)) lsSet('last_project', list[0].id);
            return true;
        }
        const oRefresh = V.refresh;
        V.refresh = function () {
            const okProject = ensureProject();
            const r = oRefresh.apply(this, arguments);
            if (!okProject) {                                                                 // für diesen Benutzer ist kein Projekt freigegeben
                this.model = null; this.projectId = null; this.activeFloor = null; this.activeRoom = null;
                try { this._renderSidebar(); this._renderToolbar(); this._renderBottom(); this.draw(); } catch (e) { /* ignore */ }
            }
            installNeutral();
            return r;
        };

        // ---------- Seitenleiste (Aufbau wie im Editor) ----------
        V._renderSidebar = function () {
            const box = $('sh-floor-list');
            if (!box) return;
            box.replaceChildren();
            box.classList.add('shv-side');
            const m = this.model, a = this._access();
            const plist = allowedProjects();
            const all = plist.length ? plist : [];
            if (all.length > 1) {
                const sel = makeEl('select', 'shv-project'); sel.setAttribute('aria-label', 'Projekt wählen');
                all.forEach(p => { const o = makeEl('option', '', p.name); o.value = p.id; if (p.id === this.projectId) o.selected = true; sel.appendChild(o); });
                sel.addEventListener('change', () => { lsSet('last_project', sel.value); this.activeFloor = null; this.activeRoom = null; this.refresh(); });
                box.appendChild(sel);
            } else {
                const ph = makeEl('div', 'floor-header project-header'), pl = makeEl('div', 'floor-left');
                pl.appendChild(makeEl('span', 'floor-name', m ? m.name : 'SmartHome'));
                ph.appendChild(pl); box.appendChild(ph);
            }
            const listEl = makeEl('div', 'shv-loc'); box.appendChild(listEl);
            if (!m) {
                const noProj = restrictedNow();
                listEl.appendChild(makeEl('p', 'shv-note', noProj ? 'Für diesen Benutzer ist kein Projekt freigegeben. Bitte oben anmelden oder in der Benutzerverwaltung Etagen bzw. Räume freigeben.' : 'Noch kein gespeichertes Editor-Projekt. Über „Editor öffnen“ ein Projekt anlegen.'));
                return;
            }
            if (!m.floors.length) { listEl.appendChild(makeEl('p', 'shv-note', 'Dieses Projekt hat noch keine Etagen.')); return; }
            const floors = m.floors.filter(f => this._floorOk(f.id));
            if (!floors.length) { listEl.appendChild(makeEl('p', 'shv-note', 'Für diesen Benutzer sind in diesem Projekt keine Etagen freigegeben.')); return; }
            floors.forEach(f => {
                const full = this._floorFull(f.id);
                const rooms = this._roomsOf(f.id).filter(r => this._roomOk(r.id));
                const open = this._floorOpen(f.id);
                const group = makeEl('div', 'floor-group' + (open ? ' open' : '')); group.dataset.floorId = f.id;
                const head = makeEl('div', 'floor-header' + (f.id === this.activeFloor ? ' active-floor' : '') + (full ? '' : ' ku-partial'));
                const left = makeEl('div', 'floor-left');
                const arrow = makeEl('span', 'floor-arrow'); arrow.title = 'Etage auf-/zuklappen'; arrow.setAttribute('role', 'button'); arrow.tabIndex = 0;
                arrow.setAttribute('aria-label', 'Etage ' + f.name + (open ? ' zuklappen' : ' aufklappen')); arrow.setAttribute('aria-expanded', open ? 'true' : 'false');
                if (!rooms.length) arrow.style.visibility = 'hidden';
                const name = makeEl('span', 'floor-name', f.name);
                name.title = full ? 'Gesamte Etage anzeigen' : 'Nur einzelne Räume freigegeben – keine Etagenansicht'; name.setAttribute('role', 'button'); name.tabIndex = 0;
                left.appendChild(arrow); left.appendChild(name); head.appendChild(left);
                const toggle = () => { this._setFloorOpen(f.id, !this._floorOpen(f.id)); this._renderSidebar(); };
                const pick = () => {
                    if (!full) { toggle(); return; }
                    this._setFloorOpen(f.id, true);
                    if (f.id === this.activeFloor && this.activeRoom) this.showFloor(); else this.setActiveFloor(f.id);
                    this._renderSidebar();
                };
                head.addEventListener('click', ev => { if (ev.target.closest('.floor-arrow')) toggle(); else pick(); });
                [arrow, name].forEach(el => el.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); if (el === arrow) toggle(); else pick(); } }));
                const rl = makeEl('div', 'room-list');
                rooms.forEach(r => {
                    const re = makeEl('div', 'room-entry' + (r.id === this.activeRoom ? ' active-room' : '')); re.dataset.roomId = r.id; re.setAttribute('role', 'button'); re.tabIndex = 0;
                    re.appendChild(makeEl('span', 'room-name', r.name));
                    re.addEventListener('click', () => this.setRoom(r.id));
                    re.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); this.setRoom(r.id); } });
                    rl.appendChild(re);
                });
                group.appendChild(head); group.appendChild(rl); listEl.appendChild(group);
            });
        };

        // ---------- Werkzeugleiste: „Gesamt“ nur bei ganzer Etage ----------
        function applyToolbar(view) {
            const bar = view._toolbar; if (!bar) return;
            const full = !view.model || view._floorFull(view.activeFloor);
            Array.prototype.forEach.call(bar.querySelectorAll('button'), b => {
                if (b.textContent.trim() !== 'Gesamt') return;
                const hide = !full;
                if (hide && b.style.display !== 'none') b.style.display = 'none';
                if (!hide && b.style.display === 'none') b.style.display = '';
            });
        }
        let tbObs = null;
        const oTb = V._renderToolbar;
        V._renderToolbar = function () {
            const r = oTb.apply(this, arguments);
            applyToolbar(this);
            if (this._toolbar && global.MutationObserver && (!tbObs || tbObs.el !== this._toolbar)) {          // die 3D-Anbindung baut die Leiste nach; „Gesamt“ bleibt dabei versteckt
                if (tbObs) tbObs.obs.disconnect();
                const el = this._toolbar, view = this;
                const obs = new MutationObserver(() => applyToolbar(view)); obs.observe(el, { childList: true });
                tbObs = { el: el, obs: obs };
            }
            return r;
        };

        // ---------- Neutrale Zustände in nicht freigegebenen Räumen ----------
        let neutralCache = null;
        function neutralSet() {
            const m = V.model;
            if (!m || doc.body.classList.contains('editor-mode')) return EMPTY_SET;
            if (neutralCache && neutralCache.m === m && neutralCache.rev === aclRev) return neutralCache.s;
            const a = V._access(), s = new Set();
            if (a) {
                m.rooms.forEach(r => {
                    if (a.roomOk(sid(r.id))) return;
                    (r.doors || []).forEach(d => { if (d && d.item) s.add(sid(d.item.id)); });
                    (r.windows || []).forEach(w => { if (w && w.item) s.add(sid(w.item.id)); });
                    (r.scenery || []).forEach(o => { if (o) s.add(sid(o.id)); });
                });
                (m.markers || []).forEach(mkr => { if (!a.roomOk(sid(mkr.roomId))) s.add(sid(mkr.id)); });
            }
            neutralCache = { m: m, rev: aclRev, s: s };
            return s;
        }
        const NEUTRAL_ITEM = Object.freeze({ id: '__ku_neutral__' });
        function installNeutral() {
            const L = global.SmartHomeLiveState;
            if (!L || L.__kuN) return !!L;
            L.__kuN = true;
            ['isOpen', 'isOn', 'brightness', 'rolladen'].forEach(n => {
                const o = L[n]; if (typeof o !== 'function') return;
                L[n] = function (x) {
                    if (x && typeof x === 'object' && x.id !== undefined && neutralSet().has(sid(x.id))) { const args = Array.prototype.slice.call(arguments); args[0] = NEUTRAL_ITEM; return o.apply(this, args); }
                    return o.apply(this, arguments);
                };
            });
            return true;
        }
        installNeutral();

        // ---------- Reaktion auf An-/Abmeldung und geänderte Rechte ----------
        on((u, kind) => {
            aclRev++; accCache = null; neutralCache = null;
            if (!V.canvas || !V.root || !V.root.isConnected) return;
            try {
                if (restrictedNow()) {
                    const list = allowedProjects();
                    if (!list.length || !list.some(p => p.id === V.projectId)) { V.refresh(); return; }
                } else if (!V.model) { V.refresh(); return; }
                V._enforceAcl();
                V._renderSidebar(); V._renderToolbar(); V._renderBottom();
                if (V._popupMarker && !V._roomOk(V._popupMarker.roomId)) V.closePopup();
                else if (V._popupMarker && typeof V._renderPopup === 'function') V._renderPopup();
                if (!V._anim) V._fit(false);
                V.draw();
            } catch (e) { note('SmartHome', e.message); }
        });

        // Erste Darstellung mit der neuen Logik (die Ansicht hat sich beim Laden schon einmal gezeichnet)
        if (V.canvas && V.root) { try { V.refresh(); } catch (e) { note('SmartHome', e.message); } }
        return true;
    }

    // ------------------------------------------------------------------
    // Hilfe: Eintrag im Versionsverlauf
    // ------------------------------------------------------------------
    const REL_ID = '2026.12.27.3';
    let helpDone = false;
    function integrateHelp() {
        const H = global.SmartHomeHelp;
        if (!H || helpDone || !Array.isArray(H.releases)) return !!H;
        helpDone = true;
        try {
            if (!H.releases.some(r => r.id === REL_ID)) H.releases.unshift({ id: REL_ID, title: 'Benutzerverwaltung überarbeitet', date: '27.12.2026', items: [
                ['fix', 'Allgemein', '**Speichern**: Änderungen in der Benutzerverwaltung (Name, PIN, Rechte, Etagen und Räume) gehen nicht mehr verloren.'],
                ['imp', 'Allgemein', '**Reiter je Modul**: Kiosk und alle Kacheln erscheinen automatisch als Reiter; darunter stehen die Rechte des Moduls.'],
                ['imp', 'Allgemein', '**Automatisch abmelden**: 0 Minuten bedeutet nie. **Schalter** haben eine feste Größe.'],
                ['imp', 'SmartHome', '**Etagen und Räume**: Ein Projekt erscheint nur, wenn etwas freigegeben ist. Ganze Etage = alle Räume und Etagenansicht; einzelne Räume = keine Etagenansicht, übrige Räume mit neutralen Zuständen. „Projekt wechseln“ ist kein eigenes Recht mehr.'],
                ['imp', 'Allgemein', '**Sicherung**: Benutzer und PINs stehen (gesalzen und gehasht) im JSON und gelten auf anderen Geräten sofort. Die Anmeldung selbst wird nicht exportiert.']] });
        } catch (e) { note('Hilfe', e.message); }
        return true;
    }

    // ------------------------------------------------------------------
    // Start
    // ------------------------------------------------------------------
    function boot() {
        try { installGuards(); } catch (e) { note('Guards', e.message); }
        try { fixKioskTexts(); } catch (e) { /* ignore */ }
        try { installSmartHome(); } catch (e) { note('SmartHome', e.message); }
        try { integrateHelp(); } catch (e) { /* ignore */ }
    }

    global.KioskUsers = {
        version: VERSION, active: active, current: current, isAdmin: isAdmin, can: can, get: get, allowFor: allowFor, access: access,
        login: login, logout: logout, requireRight: requireRight, requireAdmin: requireAdmin, openLogin: openLogin, openAdmin: openAdmin, mountChip: mountChip,
        on: on, off: off, catalog: CATALOG, registerModule: registerModule, toast: toast, projects: projects, normalizeProject: normalizeProject,
        tabs: moduleTabs, _sha256: sha256, _log: LOG, _reload: () => { sync(); emit('external'); }, _boot: boot
    };
    lastUserId = current().id;
    try { doc.dispatchEvent(new CustomEvent('kioskusers:ready')); } catch (e) { /* ignore */ }
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
    global.addEventListener('load', boot);
    [300, 1000, 2500, 6000].forEach(t => setTimeout(boot, t));
})(window);
