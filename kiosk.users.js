/* ============================================================================
 * kiosk.users.js  –  Benutzer, Rechte und Anmeldung für Kiosk und Module (Version 1.0)
 *
 * Liegt im Kiosk-Hauptordner (neben index.html) und wird von beiden Seiten geladen:
 *   Kiosk:      <script src="kiosk.users.js"></script>
 *   SmartHome:  <script src="../kiosk.users.js"></script>
 *
 * Daten (Teil des JSON-Exports, weil beide Exporte den ganzen localStorage sichern):
 *   localStorage["kiosk.users"]   = { v:1, timeoutMin, users:[ { id, name, role:'admin'|'user'|'guest', pin:{salt,hash}|null, perms:{ <modul>:{…} } } ] }
 *   localStorage["kiosk.session"] = { uid, last }    – wer angemeldet ist (gilt für Kiosk UND SmartHome-Fenster, da gleicher Ursprung)
 * PINs werden nur als Hash (SHA-256 mit Salz) gespeichert. Hinweis: Das ist ein Bedienschutz im Browser, keine Sicherheit gegen
 * jemanden, der die Entwicklerwerkzeuge öffnet oder den Speicher bearbeitet.
 *
 * Solange KEIN Administrator angelegt ist, ist die Verwaltung aus: Alle dürfen alles (bisheriges Verhalten).
 * Mit dem ersten Administrator gilt: Ohne Anmeldung ist man "Gast" mit den Gast-Rechten. Administratoren dürfen immer alles.
 * Nach einer einstellbaren Zeit ohne Bedienung wird automatisch abgemeldet (Standard 10 Minuten).
 *
 * API (window.KioskUsers):
 *   active() · current() · isAdmin() · can(modul, recht) · get(modul, recht) · allowFor(projectId)
 *   login(pin) · logout() · requireRight(modul, recht, cb, text) · openLogin(opts) · openAdmin({ modules }) · mountChip(el, opts)
 *   on(fn) – Änderungen (Anmeldung, Rechte) · catalog · registerModule(def)
 * ========================================================================== */
(function (global) {
    'use strict';
    if (global.KioskUsers) return;

    const VERSION = '1.0';
    const doc = global.document;
    const LS_USERS = 'kiosk.users', LS_SESSION = 'kiosk.session';
    const $ = id => doc.getElementById(id);
    const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
    const clone = o => JSON.parse(JSON.stringify(o));
    const sid = v => (v === null || v === undefined) ? '' : String(v);
    const mk = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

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
        let len = bytes.length * 8;
        let s = bytes + '\x80';
        while (s.length % 64 - 56) s += '\x00';
        for (let i = 0; i < s.length; i++) {
            const j = s.charCodeAt(i);
            words[i >> 2] |= j << ((3 - i) % 4) * 8;
        }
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
    const pinHash = (salt, pin) => sha256(salt + ':' + pin);
    const makePin = pin => { const salt = newSalt(); return { salt: salt, hash: pinHash(salt, pin) }; };
    const pinMatches = (u, pin) => !!(u && u.pin && u.pin.salt && pinHash(u.pin.salt, pin) === u.pin.hash);

    // ------------------------------------------------------------------
    // Rechte-Katalog (je Modul). Weitere Module melden sich mit registerModule() an.
    // ------------------------------------------------------------------
    const CATALOG = {
        kiosk: { label: 'Kiosk', icon: '🖥️', order: 0, items: [
            { key: 'settings', type: 'bool', label: 'Einstellungen (⚙️) öffnen', hint: 'Hintergründe, Kacheln, Sicherung …', guest: false, user: true },
            { key: 'fullscreen', type: 'bool', label: 'Vollbild verlassen', hint: 'Ersetzt die bisherige Vollbild-PIN', guest: false, user: true }
        ] },
        smarthome: { label: 'SmartHome', icon: '🏠', order: 10, items: [
            { key: 'editor', type: 'bool', label: 'Editor öffnen', hint: 'Grundriss, Räume, Geräte bearbeiten', guest: false, user: true },
            { key: 'sidebar', type: 'enum', label: 'Linke Seitenleiste', options: [['full', 'Alle Etagen und Räume'], ['limited', 'Eingeschränkt (Auswahl)']], guest: 'full', user: 'full' },
            { key: 'controls', type: 'bool', label: 'Knöpfe und Regler der Ansicht', hint: 'Gesamt, 3D, ↻, −/+, Aktualisieren, Drehen/Kippen', guest: true, user: true },
            { key: 'devices', type: 'bool', label: 'Geräte schalten', hint: 'Lampen ein/aus, Helligkeit im Gerätefenster', guest: true, user: true },
            { key: 'project', type: 'bool', label: 'Projekt wechseln', hint: 'Auswahl oben in der linken Seitenleiste', guest: false, user: true }
        ] }
    };
    function registerModule(id, def) { if (!id || !isObj(def) || !Array.isArray(def.items)) return; CATALOG[id] = Object.assign({ label: id, icon: '▫️', order: 50 }, def); emit(); }
    const defaultPerms = role => { const p = {}; Object.keys(CATALOG).forEach(m => { p[m] = {}; CATALOG[m].items.forEach(it => { p[m][it.key] = role === 'guest' ? it.guest : it.user; }); }); return p; };

    // ------------------------------------------------------------------
    // Speicher
    // ------------------------------------------------------------------
    function readJSON(key) { try { const s = global.localStorage.getItem(key); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
    function writeJSON(key, v) { try { if (v === null) global.localStorage.removeItem(key); else global.localStorage.setItem(key, JSON.stringify(v)); return true; } catch (e) { console.warn('[Benutzer]', e); return false; } }
    function loadDB() {
        const d = readJSON(LS_USERS);
        if (!isObj(d) || !Array.isArray(d.users)) return { v: 1, timeoutMin: 10, users: [] };
        d.timeoutMin = Number(d.timeoutMin) > 0 ? Number(d.timeoutMin) : 10;
        d.users = d.users.filter(u => isObj(u) && u.id);
        return d;
    }
    let DB = loadDB();
    // (lastKey wird beim ersten emit() bzw. im Intervall gesetzt)
    const save = () => { writeJSON(LS_USERS, DB); emit(); };
    const admins = () => DB.users.filter(u => u.role === 'admin');
    const active = () => admins().some(u => u.pin && u.pin.hash);
    const guest = () => DB.users.find(u => u.role === 'guest');
    function ensureGuest() {
        if (!guest()) DB.users.push({ id: 'guest', name: 'Gast', role: 'guest', pin: null, perms: defaultPerms('guest') });
    }
    const byId = id => DB.users.find(u => u.id === id) || null;

    // ------------------------------------------------------------------
    // Sitzung
    // ------------------------------------------------------------------
    function session() {
        const s = readJSON(LS_SESSION);
        if (!isObj(s) || !s.uid) return null;
        const u = byId(s.uid);
        if (!u || u.role === 'guest') return null;
        if (Date.now() - (Number(s.last) || 0) > DB.timeoutMin * 60000) { writeJSON(LS_SESSION, null); return null; }
        return s;
    }
    const OPEN = { id: '__open', name: 'Alle', role: 'open' };
    function current() {
        if (!active()) return OPEN;
        const s = session();
        return (s && byId(s.uid)) || guest() || { id: 'guest', name: 'Gast', role: 'guest', perms: defaultPerms('guest') };
    }
    const isAdmin = () => { const u = current(); return u.role === 'admin' || u.role === 'open'; };
    function get(mod, key) {
        const u = current();
        const def = CATALOG[mod] && CATALOG[mod].items.find(i => i.key === key);
        if (u.role === 'open' || u.role === 'admin') return def && def.type === 'enum' ? def.options[0][0] : true;
        const p = u.perms && u.perms[mod];
        if (p && Object.prototype.hasOwnProperty.call(p, key)) return p[key];
        return def ? (u.role === 'guest' ? def.guest : def.user) : false;
    }
    const can = (mod, key) => { const v = get(mod, key); return v === true || (typeof v === 'string' && v !== '' && v !== 'none'); };
    // Eingeschränkte Seitenleiste: welche Etagen/Räume eines Projekts sichtbar sind (null = alle)
    function allowFor(projectId) {
        if (get('smarthome', 'sidebar') !== 'limited') return null;
        const u = current(), a = u.perms && u.perms.smarthome && u.perms.smarthome.allow && u.perms.smarthome.allow[projectId];
        const floors = new Set(((a && a.floors) || []).map(String)), rooms = new Set(((a && a.rooms) || []).map(String));
        return { floors: floors, rooms: rooms, empty: !floors.size && !rooms.size };
    }
    let lastTouch = 0;
    function touch() {
        if (!active()) return;
        const s = readJSON(LS_SESSION);
        if (!isObj(s) || !s.uid || Date.now() - lastTouch < 15000) return;
        lastTouch = Date.now(); s.last = Date.now(); writeJSON(LS_SESSION, s);
    }
    function login(pin) {
        pin = sid(pin);
        if (!pin) return null;
        const u = DB.users.find(x => x.role !== 'guest' && pinMatches(x, pin));
        if (!u) return null;
        writeJSON(LS_SESSION, { uid: u.id, last: Date.now() }); lastTouch = Date.now();
        emit();
        return u;
    }
    function logout() { writeJSON(LS_SESSION, null); emit(); }

    // ------------------------------------------------------------------
    // Ereignisse
    // ------------------------------------------------------------------
    const LISTENERS = [];
    const stateKey = () => { let raw = ''; try { raw = (localStorage.getItem(LS_USERS) || '') + '#' + (localStorage.getItem(LS_SESSION) ? JSON.parse(localStorage.getItem(LS_SESSION)).uid : ''); } catch (e) { /* ignore */ } return current().id + '|' + active() + '|' + raw; };
    let lastKey = '';
    function emit() {
        lastKey = stateKey();
        LISTENERS.slice().forEach(fn => { try { fn(current()); } catch (e) { console.warn('[Benutzer]', e); } });
        try { doc.dispatchEvent(new CustomEvent('kioskusers:change', { detail: { user: current() } })); } catch (e) { /* ignore */ }
        refreshChips();
    }
    const on = fn => { if (typeof fn === 'function') LISTENERS.push(fn); };
    global.addEventListener('storage', ev => {                                       // Änderungen aus dem anderen Fenster (Kiosk ↔ SmartHome-Rahmen)
        if (ev.key !== LS_USERS && ev.key !== LS_SESSION && ev.key !== null) return;
        DB = loadDB(); emit();
    });
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(t => doc.addEventListener(t, touch, { capture: true, passive: true }));
    setInterval(() => { DB = loadDB(); if (stateKey() !== lastKey) emit(); }, 10000);              // z. B. automatisches Abmelden nach Zeitablauf

    // ------------------------------------------------------------------
    // Oberfläche: Stile
    // ------------------------------------------------------------------
    function styles() {
        if ($('ku-style')) return;
        const st = mk('style'); st.id = 'ku-style';
        st.textContent = [
            '.ku-ov{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);backdrop-filter:blur(6px);font-family:"Segoe UI",Roboto,Arial,sans-serif;color:#fff}',
            '.ku-box{position:relative;box-sizing:border-box;max-width:min(94vw,920px);max-height:92vh;display:flex;flex-direction:column;background:linear-gradient(160deg,rgba(38,12,12,.96),rgba(12,10,10,.97));border:1px solid rgba(255,80,80,.35);border-radius:16px;box-shadow:0 20px 70px rgba(0,0,0,.75),0 0 0 1px rgba(255,255,255,.04) inset}',
            '.ku-head{display:flex;align-items:center;gap:12px;padding:16px 20px 12px;border-bottom:1px solid rgba(255,255,255,.08)}',
            '.ku-head h2{margin:0;font-size:18px;font-weight:600;letter-spacing:.3px;flex:1}',
            '.ku-x{border:0;background:rgba(255,255,255,.08);color:#fff;width:34px;height:34px;border-radius:50%;font-size:18px;cursor:pointer}',
            '.ku-x:hover{background:rgba(255,255,255,.18)}',
            '.ku-sub{margin:0;padding:0 20px;color:rgba(255,255,255,.7);font-size:13px}',
            /* Anmeldung */
            '.ku-login{width:340px;padding-bottom:18px}',
            '.ku-dots{display:flex;justify-content:center;gap:12px;margin:18px 0 6px;min-height:18px}',
            '.ku-dots i{width:14px;height:14px;border-radius:50%;border:2px solid rgba(255,255,255,.55);display:block}',
            '.ku-dots i.on{background:#ff5a5a;border-color:#ff5a5a;box-shadow:0 0 10px rgba(255,80,80,.8)}',
            '.ku-err{text-align:center;color:#ff8a8a;font-size:13px;min-height:18px;margin:4px 0}',
            '.ku-pad{display:grid;grid-template-columns:repeat(3,76px);gap:10px;justify-content:center;margin:8px 0 4px}',
            '.ku-pad button{height:58px;border-radius:14px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:#fff;font-size:22px;font-weight:500;cursor:pointer;font-family:inherit}',
            '.ku-pad button:hover{background:rgba(255,255,255,.16)}',
            '.ku-pad button:active{transform:scale(.96)}',
            '.ku-pad button.ku-ok{background:rgba(255,70,70,.28);border-color:rgba(255,90,90,.6);font-size:16px;font-weight:600}',
            '.ku-shake{animation:kuShake .35s}',
            '@keyframes kuShake{20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}}',
            /* Verwaltung */
            '.ku-admin{width:900px;height:min(86vh,720px)}',
            '.ku-body{flex:1;min-height:0;display:flex}',
            '.ku-list{width:230px;flex:none;border-right:1px solid rgba(255,255,255,.08);padding:12px;overflow-y:auto;display:flex;flex-direction:column;gap:6px}',
            '.ku-user{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.05);cursor:pointer;text-align:left;color:#ddd;font:inherit}',
            '.ku-user:hover{background:rgba(255,255,255,.12);color:#fff}',
            '.ku-user.sel{background:rgba(255,70,70,.22);border-color:rgba(255,90,90,.55);color:#fff}',
            '.ku-user b{display:block;font-size:14px;font-weight:600}',
            '.ku-user small{display:block;font-size:11.5px;opacity:.7}',
            '.ku-av{width:30px;height:30px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.1);font-size:15px}',
            '.ku-add{margin-top:6px;border:1px dashed rgba(255,255,255,.3);background:transparent;color:#ddd;border-radius:10px;padding:10px;cursor:pointer;font:inherit}',
            '.ku-add:hover{background:rgba(255,255,255,.08);color:#fff}',
            '.ku-det{flex:1;min-width:0;overflow-y:auto;padding:16px 22px 22px}',
            '.ku-sec{margin:0 0 18px;padding:14px 16px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}',
            '.ku-sec h3{margin:0 0 10px;font-size:14px;font-weight:600;letter-spacing:.3px;display:flex;align-items:center;gap:8px}',
            '.ku-row{display:flex;align-items:center;gap:12px;padding:8px 0;border-top:1px solid rgba(255,255,255,.06)}',
            '.ku-row:first-of-type{border-top:0}',
            '.ku-row label{flex:1;min-width:0;font-size:13.5px}',
            '.ku-row label small{display:block;opacity:.6;font-size:11.5px;margin-top:1px}',
            '.ku-in{box-sizing:border-box;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.2);color:#fff;border-radius:8px;padding:8px 10px;font:inherit;font-size:14px}',
            '.ku-in:focus{outline:none;border-color:rgba(255,90,90,.7);box-shadow:0 0 0 3px rgba(255,70,70,.2)}',
            '.ku-btn{border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:#fff;border-radius:8px;padding:8px 14px;cursor:pointer;font:inherit;font-size:13.5px;white-space:nowrap}',
            '.ku-btn:hover{background:rgba(255,255,255,.16)}',
            '.ku-btn.pri{background:rgba(255,70,70,.3);border-color:rgba(255,90,90,.65)}',
            '.ku-btn.pri:hover{background:rgba(255,70,70,.45)}',
            '.ku-btn.dan{border-color:rgba(255,90,90,.45);color:#ffb3b3}',
            '.ku-btn.dan:hover{background:rgba(255,60,60,.2)}',
            '.ku-sw{position:relative;width:46px;height:26px;flex:none;cursor:pointer}',
            '.ku-sw input{opacity:0;width:0;height:0;position:absolute}',
            '.ku-sw span{position:absolute;inset:0;border-radius:13px;background:rgba(255,255,255,.18);transition:background .15s}',
            '.ku-sw span::after{content:"";position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:transform .15s}',
            '.ku-sw input:checked+span{background:#e0423f}',
            '.ku-sw input:checked+span::after{transform:translateX(20px)}',
            '.ku-sw input:focus-visible+span{box-shadow:0 0 0 3px rgba(255,90,90,.45)}',
            '.ku-seg{display:inline-flex;border:1px solid rgba(255,255,255,.2);border-radius:8px;overflow:hidden;flex:none}',
            '.ku-seg button{border:0;background:transparent;color:#ddd;padding:7px 11px;cursor:pointer;font:inherit;font-size:12.5px}',
            '.ku-seg button.on{background:rgba(255,70,70,.35);color:#fff}',
            '.ku-tree{margin:6px 0 2px 2px;padding:10px 12px;border-radius:10px;background:rgba(0,0,0,.25);font-family:Consolas,"Courier New",monospace;font-size:13px}',
            '.ku-tree label{display:flex;align-items:center;gap:8px;padding:3px 0;cursor:pointer}',
            '.ku-tree .r{padding-left:24px;color:#ccc}',
            '.ku-note{font-size:12.5px;opacity:.7;margin:6px 0 0}',
            '.ku-badge{font-size:11px;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.12);margin-left:auto;font-weight:500}',
            '.ku-badge.ok{background:rgba(46,204,113,.25);color:#c9ffd9}',
            '.ku-foot{display:flex;align-items:center;gap:10px;padding:12px 20px;border-top:1px solid rgba(255,255,255,.08);font-size:13px}',
            '.ku-foot .grow{flex:1}',
            '.ku-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483600;background:rgba(20,20,20,.94);color:#fff;border:1px solid rgba(255,255,255,.22);border-radius:10px;padding:10px 16px;font:13.5px "Segoe UI",Arial,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.6)}',
            /* Anmeldeknopf im Fensterkopf (spiegelbildlich zur Uhr) */
            '.ku-chip{position:absolute;top:50%;left:100px;transform:translateY(-55%);z-index:1004;display:flex;flex-direction:column;align-items:flex-start;gap:0;border:0;background:transparent;color:#fff;cursor:pointer;padding:4px 8px;margin-left:-8px;border-radius:10px;font:inherit;text-align:left;transition:background .2s,text-shadow .2s}',
            '.ku-chip:hover{background:rgba(255,255,255,.08);text-shadow:0 0 10px rgba(255,255,255,.45)}',
            '.ku-chip .l1{font-size:16px;font-weight:600;line-height:1.1;white-space:nowrap}',
            '.ku-chip .l2{font-size:12px;font-weight:400;line-height:1.1;color:rgba(255,255,255,.75);white-space:nowrap}',
            '.ku-chip.in .l1::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#2ecc71;box-shadow:0 0 8px #2ecc71;margin-right:7px;vertical-align:middle}',
            '.ku-chip.inline{position:static;left:auto;top:auto;transform:none;display:inline-flex;vertical-align:middle;margin:0;padding:3px 9px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);border-radius:7px}',
            '.ku-chip.inline .l1{font-size:13px}.ku-chip.inline .l2{display:none}',
            /* in der Editor-Titelleiste bzw. Ansichts-Werkzeugleiste (dort gelten ID-Stile für Knöpfe) */
            '#editor-titlebar .ku-chip.inline,#shv-toolbar .ku-chip.inline{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.25);color:#fff;padding:4px 10px;margin:0 8px 0 0;border-radius:7px;min-width:0;min-height:0;font-family:"Consolas","Courier New",monospace;flex:none}',
            '#editor-titlebar .ku-chip.inline:hover,#shv-toolbar .ku-chip.inline:hover{background:rgba(255,255,255,.18)}',
            '#editor-titlebar .ku-chip.inline{padding:8px 14px;margin:0 4px 0 0;border-radius:6px}#editor-titlebar .ku-chip.inline .l1{font-size:14px}',
            '.ku-menu{position:fixed;z-index:2147483100;min-width:220px;padding:8px;border-radius:12px;background:rgba(24,14,14,.97);border:1px solid rgba(255,80,80,.35);box-shadow:0 12px 40px rgba(0,0,0,.7);font:14px "Segoe UI",Arial,sans-serif;color:#fff}',
            '.ku-menu .who{padding:6px 10px 10px;border-bottom:1px solid rgba(255,255,255,.1);margin-bottom:6px;font-size:13px;opacity:.85}',
            '.ku-menu button{display:block;width:100%;text-align:left;border:0;background:transparent;color:#fff;padding:9px 10px;border-radius:8px;cursor:pointer;font:inherit}',
            '.ku-menu button:hover{background:rgba(255,255,255,.1)}',
            '@media(max-width:720px){.ku-admin{width:96vw;height:92vh}.ku-body{flex-direction:column}.ku-list{width:auto;flex-direction:row;overflow-x:auto;border-right:0;border-bottom:1px solid rgba(255,255,255,.08)}.ku-user{flex:none}}'
        ].join('\n');
        doc.head.appendChild(st);
    }
    function toast(msg) {
        styles();
        const old = $('ku-toast'); if (old) old.remove();
        const t = mk('div', 'ku-toast', msg); t.id = 'ku-toast'; t.setAttribute('role', 'status'); doc.body.appendChild(t);
        setTimeout(() => { if (t.parentNode) t.remove(); }, 3200);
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
        const close = () => { if (ov.parentNode) ov.remove(); doc.removeEventListener('keydown', esc, true); };
        const esc = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); close(); if (ov.onCancel) ov.onCancel(); } };
        doc.addEventListener('keydown', esc, true);
        x.addEventListener('click', () => { close(); if (ov.onCancel) ov.onCancel(); });
        ov.addEventListener('pointerdown', ev => { if (ev.target === ov) { close(); if (ov.onCancel) ov.onCancel(); } });
        return { ov: ov, box: box, close: close };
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
        const inp = mk('input'); inp.type = 'password'; inp.inputMode = 'numeric'; inp.autocomplete = 'off';
        inp.setAttribute('aria-label', 'PIN'); inp.style.cssText = 'position:absolute;opacity:0;pointer-events:none;width:1px;height:1px';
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
        d.box.append(dots, err, pad, inp);
        d.ov.onCancel = () => { if (opts.onCancel) opts.onCancel(); };
        d.box.addEventListener('keydown', ev => {
            if (/^[0-9]$/.test(ev.key)) { ev.preventDefault(); key(ev.key); }
            else if (ev.key === 'Backspace') { ev.preventDefault(); key('⌫'); }
            else if (ev.key === 'Enter') { ev.preventDefault(); key('OK'); }
        });
        d.box.tabIndex = -1; draw(); setTimeout(() => d.box.focus(), 30);
    }
    // Recht verlangen: Ist es vorhanden, sofort weiter; sonst Anmeldung anbieten
    function requireRight(mod, key, cb, text) {
        if (can(mod, key)) { cb(true); return; }
        const it = CATALOG[mod] && CATALOG[mod].items.find(i => i.key === key);
        openLogin({ title: 'Anmeldung erforderlich', text: text || ('Für „' + (it ? it.label : key) + '“ ist eine Anmeldung nötig.'),
            onDone: () => { if (can(mod, key)) cb(true); else { toast('Dieser Benutzer darf das nicht.'); cb(false); } }, onCancel: () => cb(false) });
    }

    // ------------------------------------------------------------------
    // Anmeldeknopf (Fensterkopf des Kiosks bzw. Werkzeugleiste der eigenständigen SmartHome-Seite)
    // ------------------------------------------------------------------
    const CHIPS = new Set();
    function fillChip(b) {
        const u = current(), on = u.role === 'admin' || u.role === 'user';
        b.classList.toggle('in', on);
        b.replaceChildren(mk('span', 'l1', on ? u.name : (u.role === 'open' ? 'Benutzer' : 'Gast')), mk('span', 'l2', on ? (u.role === 'admin' ? 'Administrator' : 'Angemeldet') : (u.role === 'open' ? 'Verwaltung einrichten' : 'Anmelden')));
        b.title = on ? 'Angemeldet als ' + u.name + ' – antippen für Abmelden' : (u.role === 'open' ? 'Benutzerverwaltung ist noch nicht eingerichtet' : 'Als Benutzer anmelden (PIN)');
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
        const off = ev => { if (!m.contains(ev.target)) { m.remove(); doc.removeEventListener('pointerdown', off, true); } };
        setTimeout(() => doc.addEventListener('pointerdown', off, true), 0);
    }

    // ------------------------------------------------------------------
    // Benutzerverwaltung (nur Administratoren). opts.modules: Liste der Module (z. B. ['smarthome']); ohne Angabe: alle.
    // ------------------------------------------------------------------
    function projectsList() {
        const out = [];
        try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf('project_') === 0) { const p = readJSON(k); if (p && p.floors) out.push({ id: k.slice(8), name: (p.meta && p.meta.name) || k.slice(8), data: p }); } } } catch (e) { /* ignore */ }
        return out;
    }
    function openAdmin(opts) {
        opts = opts || {};
        if (active() && !isAdmin()) { openLogin({ title: 'Benutzerverwaltung', text: 'Nur für Administratoren – bitte mit Administrator-PIN anmelden.', onDone: u => { if (u.role === 'admin') openAdmin(opts); else toast('Nur Administratoren dürfen Benutzer verwalten.'); } }); return; }
        if (!active()) { openSetup(opts); return; }
        ensureGuest();
        const mods = Object.keys(CATALOG).filter(m => !opts.modules || opts.modules.indexOf(m) >= 0).sort((a, b) => CATALOG[a].order - CATALOG[b].order);
        const scope = opts.modules ? mods.map(m => CATALOG[m].label).join(', ') : 'alle Module';
        const d = overlay('ku-admin', 'Benutzerverwaltung', 'Rechte für: ' + scope + '. Änderungen werden sofort gespeichert.');
        const body = mk('div', 'ku-body'), list = mk('div', 'ku-list'), det = mk('div', 'ku-det');
        body.append(list, det); d.box.appendChild(body);
        const foot = mk('div', 'ku-foot');
        const tl = mk('label', '', 'Automatisch abmelden nach '); const ti = mk('input', 'ku-in'); ti.type = 'number'; ti.min = '1'; ti.max = '240'; ti.value = String(DB.timeoutMin); ti.style.width = '72px';
        ti.addEventListener('change', () => { const v = Math.round(Number(ti.value)); if (v >= 1 && v <= 240) { DB.timeoutMin = v; save(); } else ti.value = String(DB.timeoutMin); });
        tl.append(ti, doc.createTextNode(' Minuten ohne Bedienung'));
        foot.append(tl, mk('span', 'grow'));
        const lo = mk('button', 'ku-btn', 'Abmelden'); lo.type = 'button'; lo.addEventListener('click', () => { d.close(); logout(); toast('Abgemeldet.'); });
        foot.appendChild(lo); d.box.appendChild(foot);
        let selId = (current() && current().id) || 'guest';
        const roleLabel = u => u.role === 'admin' ? 'Administrator' : u.role === 'guest' ? 'ohne Anmeldung' : 'Benutzer';
        const icon = u => u.role === 'admin' ? '👑' : u.role === 'guest' ? '👤' : '🙂';
        function renderList() {
            list.replaceChildren();
            const order = u => u.role === 'admin' ? 0 : u.role === 'user' ? 1 : 2;
            DB.users.slice().sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name)).forEach(u => {
                const b = mk('button', 'ku-user' + (u.id === selId ? ' sel' : '')); b.type = 'button';
                const t = mk('span'); t.append(mk('b', '', u.name), mk('small', '', roleLabel(u) + (u.id === current().id ? ' · angemeldet' : '')));
                b.append(mk('span', 'ku-av', icon(u)), t);
                b.addEventListener('click', () => { selId = u.id; renderList(); renderDet(); });
                list.appendChild(b);
            });
            const add = mk('button', 'ku-add', '＋ Benutzer anlegen'); add.type = 'button';
            add.addEventListener('click', () => {
                let n = 1; while (DB.users.some(u => u.name === 'Benutzer ' + n)) n++;
                const u = { id: 'u' + Date.now().toString(36), name: 'Benutzer ' + n, role: 'user', pin: null, perms: defaultPerms('user') };
                DB.users.push(u); save(); selId = u.id; renderList(); renderDet();
            });
            list.appendChild(add);
        }
        function sw(checked, onChange, label) {
            const w = mk('label', 'ku-sw'); const i = mk('input'); i.type = 'checkbox'; i.checked = !!checked; i.setAttribute('aria-label', label || '');
            i.addEventListener('change', () => onChange(i.checked)); w.append(i, mk('span')); return w;
        }
        function renderDet() {
            det.replaceChildren();
            const u = byId(selId) || guest(); if (!u) return;
            // Stammdaten
            const s1 = mk('div', 'ku-sec'); const h = mk('h3', '', icon(u) + ' ' + u.name); h.appendChild(mk('span', 'ku-badge' + (u.pin || u.role === 'guest' ? ' ok' : ''), u.role === 'guest' ? 'ohne PIN' : (u.pin ? 'PIN gesetzt' : 'keine PIN'))); s1.appendChild(h);
            if (u.role === 'guest') s1.appendChild(mk('p', 'ku-note', 'Der Gast ist aktiv, solange niemand angemeldet ist – auch nach dem automatischen Abmelden.'));
            else {
                const r1 = mk('div', 'ku-row'); const l1 = mk('label', '', 'Name'); const ni = mk('input', 'ku-in'); ni.value = u.name; ni.maxLength = 40;
                ni.addEventListener('change', () => { const v = ni.value.trim(); if (v) { u.name = v; save(); renderList(); h.firstChild.textContent = icon(u) + ' ' + v; } else ni.value = u.name; });
                r1.append(l1, ni); s1.appendChild(r1);
                const r2 = mk('div', 'ku-row'); const l2 = mk('label', '', 'Rolle'); l2.appendChild(mk('small', '', 'Administratoren haben alle Rechte und verwalten Benutzer'));
                const seg = mk('div', 'ku-seg');
                [['user', 'Benutzer'], ['admin', 'Administrator']].forEach(([v, t]) => {
                    const b = mk('button', u.role === v ? 'on' : '', t); b.type = 'button';
                    b.addEventListener('click', () => {
                        if (u.role === v) return;
                        if (u.role === 'admin' && admins().length <= 1) { toast('Es muss mindestens einen Administrator geben.'); return; }
                        u.role = v; if (!u.perms) u.perms = defaultPerms('user'); save(); renderList(); renderDet();
                    });
                    seg.appendChild(b);
                });
                r2.append(l2, seg); s1.appendChild(r2);
                const r3 = mk('div', 'ku-row'); const l3 = mk('label', '', u.pin ? 'PIN zurücksetzen' : 'PIN festlegen'); l3.appendChild(mk('small', '', 'Mindestens 4 Ziffern, je Benutzer eindeutig'));
                const p1 = mk('input', 'ku-in'); p1.type = 'password'; p1.inputMode = 'numeric'; p1.placeholder = 'Neue PIN'; p1.style.width = '120px'; p1.autocomplete = 'new-password';
                const p2 = mk('input', 'ku-in'); p2.type = 'password'; p2.inputMode = 'numeric'; p2.placeholder = 'Wiederholen'; p2.style.width = '120px'; p2.autocomplete = 'new-password';
                const ps = mk('button', 'ku-btn pri', 'Speichern'); ps.type = 'button';
                ps.addEventListener('click', () => {
                    const a = p1.value.trim(), b = p2.value.trim();
                    if (!/^\d{4,12}$/.test(a)) { toast('Die PIN braucht 4 bis 12 Ziffern.'); return; }
                    if (a !== b) { toast('Die beiden Eingaben stimmen nicht überein.'); return; }
                    if (DB.users.some(x => x.id !== u.id && pinMatches(x, a))) { toast('Diese PIN hat schon ein anderer Benutzer.'); return; }
                    u.pin = makePin(a); save(); p1.value = p2.value = ''; toast('PIN für ' + u.name + ' gespeichert.'); renderDet();
                });
                r3.append(l3, p1, p2, ps); s1.appendChild(r3);
                const r4 = mk('div', 'ku-row'); r4.appendChild(mk('label', '', ''));
                const del = mk('button', 'ku-btn dan', 'Benutzer löschen'); del.type = 'button';
                del.addEventListener('click', () => {
                    if (u.role === 'admin' && admins().length <= 1) { toast('Der letzte Administrator kann nicht gelöscht werden.'); return; }
                    if (!global.confirm('„' + u.name + '“ wirklich löschen?')) return;
                    DB.users = DB.users.filter(x => x.id !== u.id);
                    const s = readJSON(LS_SESSION); if (s && s.uid === u.id) writeJSON(LS_SESSION, null);
                    save(); selId = 'guest'; renderList(); renderDet();
                });
                r4.appendChild(del); s1.appendChild(r4);
            }
            det.appendChild(s1);
            // Rechte je Modul
            if (u.role === 'admin') { const s = mk('div', 'ku-sec'); s.appendChild(mk('h3', '', '🔑 Rechte')); s.appendChild(mk('p', 'ku-note', 'Administratoren dürfen in allen Modulen alles.')); det.appendChild(s); return; }
            if (!u.perms) u.perms = defaultPerms(u.role);
            mods.forEach(mid => {
                const M = CATALOG[mid]; if (!u.perms[mid]) u.perms[mid] = {};
                const P = u.perms[mid];
                const s = mk('div', 'ku-sec'); s.appendChild(mk('h3', '', M.icon + ' ' + M.label));
                M.items.forEach(it => {
                    const val = Object.prototype.hasOwnProperty.call(P, it.key) ? P[it.key] : (u.role === 'guest' ? it.guest : it.user);
                    const r = mk('div', 'ku-row'); const l = mk('label', '', it.label); if (it.hint) l.appendChild(mk('small', '', it.hint)); r.appendChild(l);
                    if (it.type === 'bool') r.appendChild(sw(val, v => { P[it.key] = v; save(); }, it.label));
                    else {
                        const seg = mk('div', 'ku-seg');
                        it.options.forEach(([v, t]) => { const b = mk('button', val === v ? 'on' : '', t); b.type = 'button'; b.addEventListener('click', () => { P[it.key] = v; save(); renderDet(); }); seg.appendChild(b); });
                        r.appendChild(seg);
                    }
                    s.appendChild(r);
                    if (mid === 'smarthome' && it.key === 'sidebar' && val === 'limited') s.appendChild(allowTree(P));
                });
                det.appendChild(s);
            });
        }
        // Auswahl der sichtbaren Etagen und Räume (je Projekt)
        function allowTree(P) {
            const wrap = mk('div');
            const projs = projectsList();
            if (!projs.length) { wrap.appendChild(mk('p', 'ku-note', 'Noch kein Projekt gespeichert.')); return wrap; }
            let pid = opts.projectId || (global.SmartHomeView && global.SmartHomeView.projectId) || (function () { try { return localStorage.getItem('last_project'); } catch (e) { return null; } })();
            if (!projs.some(p => p.id === pid)) pid = projs[0].id;
            const tree = mk('div', 'ku-tree');
            const draw = () => {
                tree.replaceChildren();
                if (projs.length > 1) {
                    const sel = mk('select', 'ku-in'); sel.style.marginBottom = '8px';
                    projs.forEach(p => { const o = mk('option', '', p.name); o.value = p.id; if (p.id === pid) o.selected = true; sel.appendChild(o); });
                    sel.addEventListener('change', () => { pid = sel.value; draw(); });
                    tree.appendChild(sel);
                }
                const pr = projs.find(p => p.id === pid).data;
                if (!P.allow) P.allow = {};
                const A = P.allow[pid] || (P.allow[pid] = { floors: [], rooms: [] });
                const tog = (arr, id, on) => { const i = arr.indexOf(id); if (on && i < 0) arr.push(id); if (!on && i >= 0) arr.splice(i, 1); };
                const lst = x => Array.isArray(x) ? x : (isObj(x) ? Object.values(x) : []);
                const rmap = {}; lst(pr.rooms).forEach(r => { if (isObj(r) && r.id !== undefined && r.id !== null) rmap[String(r.id)] = r; });
                const floors = lst(pr.floors).filter(isObj);
                floors.forEach(f => {
                    const fid = String(f.id);
                    const lf = mk('label'); const cf = mk('input'); cf.type = 'checkbox'; cf.checked = A.floors.indexOf(fid) >= 0;
                    cf.addEventListener('change', () => { tog(A.floors, fid, cf.checked); save(); });
                    lf.append(cf, doc.createTextNode(f.name || fid)); tree.appendChild(lf);
                    const ids = lst(f.rooms).map(String);                                          // Räume der Etage (Etagenliste oder floorId am Raum)
                    Object.keys(rmap).forEach(id => { const r = rmap[id], ff = r.floorId !== undefined && r.floorId !== null ? r.floorId : r.floor; if (String(ff) === fid && ids.indexOf(id) < 0) ids.push(id); });
                    ids.forEach(rid => {
                        const r = rmap[rid]; if (!r) return;
                        const lr = mk('label', 'r'); const cr = mk('input'); cr.type = 'checkbox'; cr.checked = A.rooms.indexOf(String(rid)) >= 0;
                        cr.addEventListener('change', () => { tog(A.rooms, String(rid), cr.checked); save(); });
                        lr.append(cr, doc.createTextNode(r.name || rid)); tree.appendChild(lr);
                    });
                });
                tree.appendChild(mk('p', 'ku-note', 'Angehakte Etagen erscheinen mit „Gesamt“-Ansicht, angehakte Räume darunter (ihre Etage wird mit angezeigt). Ohne Haken: alle Etagen, aber keine Räume.'));
            };
            draw(); wrap.appendChild(tree); return wrap;
        }
        renderList(); renderDet();
    }
    // Ersteinrichtung: ersten Administrator anlegen
    function openSetup(opts) {
        const d = overlay('ku-login', 'Benutzerverwaltung einrichten', 'Lege den ersten Administrator an. Danach gelten ohne Anmeldung die Gast-Rechte.');
        d.box.style.width = '420px';
        const sec = mk('div', 'ku-det'); sec.style.padding = '14px 20px 6px';
        const row = (lab, el) => { const r = mk('div', 'ku-row'); r.append(mk('label', '', lab), el); sec.appendChild(r); return el; };
        const legacy = (function () { try { return localStorage.getItem('pinHash'); } catch (e) { return null; } })();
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
            DB = loadDB();
            DB.users = DB.users.filter(u => u.role !== 'admin' || (u.pin && u.pin.hash));
            const u = { id: 'admin' + Date.now().toString(36), name: n, role: 'admin', pin: makePin(a), perms: {} };
            DB.users.unshift(u); ensureGuest(); save();
            writeJSON(LS_SESSION, { uid: u.id, last: Date.now() }); emit();
            d.close(); toast('Administrator „' + n + '“ angelegt und angemeldet.');
            openAdmin(opts);
        });
        setTimeout(() => (old || p1).focus(), 30);
    }

    lastKey = stateKey();

    global.KioskUsers = {
        version: VERSION, active: active, current: current, isAdmin: isAdmin, can: can, get: get, allowFor: allowFor,
        login: login, logout: logout, requireRight: requireRight, openLogin: openLogin, openAdmin: openAdmin, mountChip: mountChip,
        on: on, catalog: CATALOG, registerModule: registerModule, toast: toast, _sha256: sha256, _reload: () => { DB = loadDB(); emit(); }
    };
    try { doc.dispatchEvent(new CustomEvent('kioskusers:ready')); } catch (e) { /* ignore */ }
})(window);
