/* ============================================================================
 * smarthome.view.js  –  SmartHome-Ansicht V1 (vollständiger 1:1-Ersatz)
 *
 * Architektur (so beschlossen):
 *   Kiosk  →  SmartHome-Ansicht  →  Editor
 *   - Der Editor ist die einzige Datenquelle. Diese Ansicht liest dieselben
 *     gespeicherten Projekte (localStorage: "last_project" + "project_<id>")
 *     und besitzt KEIN eigenes Datenmodell.
 *   - Die Ansicht ändert keine Projektdaten. Einzige Schreibzugriffe:
 *       * "last_project"  (nur wenn du in der Ansicht das Projekt wechselst)
 *       * "smarthome_view_state_v1" (nur Vorschau-Schaltzustände von Smart-Container-Markern)
 *   - Gerätesteuerung: Vorschau-Modus. Echte Hardware wird erst über einen
 *     späteren Adapter angebunden:  SmartHomeView.deviceAdapter = { setState(marker, patch) }
 *
 * Zustände (Anzeige):
 *   - Türen und Fenster: isOpen (fehlt der Wert: geschlossen)
 *   - Fenster: hinge ("start"/"end" = Anschlagseite bzw. Schieberichtung) und side (1/-1 = Öffnungsrichtung),
 *     gleiche Rechenregel wie bei Türen; fehlen die Werte: Anschlag "start", Öffnung zum Rauminneren
 *   - Fenster mit Rolladen (hasRolladen): rolladenPos = Schließgrad in % (0 = komplett offen, 100 = komplett geschlossen,
 *     dazwischen = halb offen); fehlt der Wert: komplett offen
 *   - Elektrogeräte (inkl. Lampen): state.on, optional state.brightness (0-100) -> leuchtender Schein
 *   - Diese Werte stellt der Editor von Hand ein und speichert sie im Projekt.
 *   - Live-Zustände (z. B. von Shelly-Sensoren) kommen über window.SmartHomeLiveState und überlagern die gespeicherten
 *     Werte nur bei der Anzeige (werden nicht im Projekt gespeichert):
 *         SmartHomeLiveState.set("<Element-ID>", { isOpen: true })              // Tür/Fenster
 *         SmartHomeLiveState.set("<Element-ID>", { rolladen: 40 })              // Rolladen: 0 = offen ... 100 = geschlossen
 *         SmartHomeLiveState.set("<Element-ID>", { on: true, brightness: 60 })  // Lampe/Gerät
 *         SmartHomeLiveState.unset("<Element-ID>", ["rolladen"])                // nur diese Werte entfernen
 *         SmartHomeLiveState.clear("<Element-ID>")  /  .clear()  (alle)
 *   - Hinweise zu Smart-Geräten (smarthome.live.js ab 1.3, SmartHomeLive.hint(<Element-ID>)): An/Aus, „Inaktiv – keine Berechtigung", „Shelly nicht
 *     erreichbar" und (nach Möglichkeit) „Firmware-Update läuft". Gezeigt als Kennzeichen am Raumobjekt bzw. Container, im Popup (Reiter „Status")
 *     und in der Info-Leiste des Raums. Ohne smarthome.live.js erscheint nichts davon; die Ansicht läuft dann wie bisher.
 *     Ab smarthome.live.js 1.5: Das Ereignis „smarthomelive:hints" trägt detail.draw. Bei draw = false hat sich nur ein Text geändert (z. B. Watt im Popup):
 *     dann wird nur das offene Popup aktualisiert, der Grundriss wird NICHT neu gezeichnet.
 *   - Editor und Ansicht zeichnen sich bei jeder Änderung automatisch neu.
 *
 * Öffentliche API (kompatibel zu smarthome.module.js / smarthome.ui.js):
 *   init(), refresh(), setFloor(id), setActiveFloor(id), setRoom(id),
 *   _goToRoom(id), closePopup(), activeFloor, activeRoom, describe()
 *   Events: "SmartHomeView:floorChanged", "SmartHomeView:roomChanged"
 *
 * Einbettung (Kiosk-Fenster) und Tablet:
 *   - Die Ansicht richtet sich nach der Größe ihres Containers (#smarthome-root), nicht nach dem Fenster:
 *     Klassen "shv-compact" (Container <= 960 px) und "shv-narrow" (<= 700 px) steuern das Layout.
 *   - resize() wird von der Kiosk-Seite bei jedem Fenster-Resize aufgerufen und darf auch vor init() / bei verstecktem Panel laufen.
 *   - init() darf beliebig oft aufgerufen werden (der Kiosk ruft es bei jedem Öffnen des Panels).
 *   - "Editor öffnen" in der Werkzeugleiste: 1) SmartHomeView.onOpenEditor(view) falls gesetzt, 2) Knopf #btnOpenEditor
 *     (Editor-Seite), 3) SmartHomeView.editorUrl (z. B. im Kiosk: 'smarthome/index.html'). Ohne eines davon erscheint kein Knopf.
 *   - Reihenfolge von Etagen und Räumen kommt aus dem Projekt (Reihenfolge der Etagen im JSON, Räume in floor.rooms).
 *
 * Benötigte DOM-Elemente (alle in index.html vorhanden):
 *   #smarthome-root, #smarthome-canvas, #sh-floor-list,
 *   #smarthome-popup (+ #sh-popup-title, #sh-popup-body, #sh-popup-close)
 * ========================================================================== */
(function (global) {
    'use strict';

    // ------------------------------------------------------------------
    // Konstanten & kleine Helfer
    // ------------------------------------------------------------------
    const LS_LAST = 'last_project';
    const LS_VIEW_UI = 'smarthome.view.ui';                                                   // { <Projekt-ID>: { open: { <Etagen-ID>: true|false } } } – auf-/zugeklappte Etagen
    // Rechte aus der Benutzerverwaltung (kiosk.users.js); ohne Verwaltung ist alles erlaubt
    const inFrame = () => { try { return global.top !== global; } catch (e) { return true; } };
    const userCan = (mod, key) => { const U = global.KioskUsers; return !U || typeof U.can !== 'function' || U.can(mod, key); };
    const LS_PREFIX = 'project_';
    const LS_STATE = 'smarthome_view_state_v1';
    const PPM = 40;                       // Editor: PIXELS_PER_METER
    const DOOR_ARC_TYPES = new Set(['zimmertuer', 'haustuer', 'terrassentuer', 'gartentor']);
    const OPEN_COLOR = '#ffa94d';         // Fenster: offen (geschlossen: blau)
    const WINDOW_BLUE = '#4aa3ff';
    const SHUTTER_COLOR = '#d9a066';

    // Symbole/Formen der Raumobjekte (Schlüssel = Objekttyp). Die Tabellen entstehen aus demselben Katalog wie im Editor.
    const OBJ_ICON = { sofa: '🛋️', sessel: '💺', couchtisch: '☕', lowboard: '📺', regal: '📚', sideboard: '🗄️', vitrine: '🏺', teppich: '▭', tisch: '🍽️', esstisch: '🍽️', rundtisch: '⭕', stuhl: '🪑', bank: '🪑', barhocker: '🪑', kuechenmodul: '🍳', kuecheninsel: '🍳', spuele: '🚰', bett: '🛏️', einzelbett: '🛏️', kinderbett: '🛏️', nachttisch: '🔲', schrank: '🗄️', kleiderschrank: '🚪', kommode: '🗄️', schreibtisch: '🖥️', buerostuhl: '💺', aktenschrank: '🗄️', garderobe: '🧥', schuhschrank: '👟', badewanne: '🛁', dusche: '🚿', waschbecken: '🚰', toilette: '🚽', treppe: '🪜', kamin: '🔥', klavier: '🎹', kuehlschrank: '🧊', gefrierschrank: '❄️', herd: '🔥', backofen: '♨️', mikrowelle: '🍲', geschirrspueler: '🍽️', dunstabzug: '💨', kaffeemaschine: '☕', wasserkocher: '♨️', waschmaschine: '🧺', trockner: '🌀', saugroboter: '🤖', luftreiniger: '🌬️', luftentfeuchter: '💧', ventilator: '🌀', klimaanlage: '❄️', heizkoerper: '♨️', heizluefter: '🔥', boiler: '🚿', fernseher: '📺', beamer: '📽️', soundbar: '🔊', lautsprecher: '🔈', spielkonsole: '🎮', pc: '🖥️', monitor: '🖥️', drucker: '🖨️', router: '📶', steckdose: '🔌', lichtschalter: '🔘', thermostat: '🌡️', wallbox: '🔋', kamera: '📷', bewegungsmelder: '👁️', rauchmelder: '🚨', tuerklingel: '🔔', lampe_decke: '💡', lampe_pendel: '🏮', lampe_kronleuchter: '🕯️', lampe_spot: '◉', lampe_schiene: '🔦', lampe_steh: '💡', lampe_tisch: '💡', lampe_schreibtisch: '🔆', lampe_nachttisch: '💡', lampe_wand: '🔆', lampe_led: '▰', lampe_roehre: '▭', smartcontainer: '📦', smartbox: '🔲', platzhalter: '💠', pflanze: '🌿', markise: '⛱️', gartenmoebel: '🪑', zaun: '▦' };
    const OBJ_CIRCLE = { rundtisch: 1, barhocker: 1, buerostuhl: 1, kaffeemaschine: 1, wasserkocher: 1, saugroboter: 1, luftreiniger: 1, ventilator: 1, boiler: 1, lautsprecher: 1, steckdose: 1, lichtschalter: 1, thermostat: 1, kamera: 1, bewegungsmelder: 1, rauchmelder: 1, tuerklingel: 1, lampe_decke: 1, lampe_pendel: 1, lampe_kronleuchter: 1, lampe_spot: 1, lampe_steh: 1, lampe_tisch: 1, lampe_schreibtisch: 1, lampe_nachttisch: 1, smartcontainer: 1, platzhalter: 1, pflanze: 1 };
    const OBJ_DASHED = { platzhalter: 1 };
    const OBJ_COLOR = { furniture: '#8aafc0', device: '#c8b28b', garden: '#83b68a', smart: '#f0c66e' };
    const LAMP_COLOR = '#ffd76a';

    const $ = id => document.getElementById(id);
    const sid = v => (v === null || v === undefined) ? '' : String(v);
    const num = v => {
        const n = (typeof v === 'number') ? v : parseFloat(v);
        return Number.isFinite(n) ? n : NaN;
    };
    const list = x => Array.isArray(x)
        ? x.filter(Boolean)
        : (x && typeof x === 'object' ? Object.values(x).filter(Boolean) : []);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

    // ------------------------------------------------------------------
    // Live-Zustände (volatil, nicht im Projekt gespeichert). Wird von Editor UND Ansicht verwendet.
    // ------------------------------------------------------------------
    const LiveState = global.SmartHomeLiveState || (function () {
        const store = Object.create(null);
        const subs = new Set();
        const notify = id => subs.forEach(fn => { try { fn(id); } catch (e) { console.warn('[SmartHomeLiveState]', e); } });
        const clean = patch => {
            const o = {};
            if (!patch || typeof patch !== 'object') return o;
            if (typeof patch.isOpen === 'boolean') o.isOpen = patch.isOpen;
            if (typeof patch.on === 'boolean') o.on = patch.on;
            if (patch.brightness !== undefined && patch.brightness !== null && Number.isFinite(Number(patch.brightness))) {
                o.brightness = clamp(Number(patch.brightness), 0, 100);
            }
            // Rolladen: Schließgrad in % (0 = komplett offen, 100 = komplett geschlossen, dazwischen halb offen)
            if (patch.rolladen !== undefined && patch.rolladen !== null && patch.rolladen !== '' && Number.isFinite(Number(patch.rolladen))) {
                o.rolladen = clamp(Number(patch.rolladen), 0, 100);
            }
            return o;
        };
        return {
            // Werte für ein Element setzen (mit vorhandenen Live-Werten zusammengeführt)
            set(id, patch) {
                const key = sid(id);
                const p = clean(patch);
                if (!key || !Object.keys(p).length) return false;
                store[key] = Object.assign({}, store[key], p);
                notify(key);
                return true;
            },
            get(id) { return store[sid(id)] || null; },
            // nur die angegebenen Werte (z. B. ["rolladen"]) eines Elements entfernen
            unset(id, keys) {
                const key = sid(id), cur = store[key];
                if (!cur) return;
                (Array.isArray(keys) ? keys : [keys]).forEach(k => { delete cur[k]; });
                if (!Object.keys(cur).length) delete store[key];
                notify(key);
            },
            // ohne Argument: alle Live-Werte entfernen
            clear(id) {
                if (id === undefined) {
                    const had = Object.keys(store);
                    had.forEach(k => { delete store[k]; });
                    if (had.length) notify(null);
                    return;
                }
                const key = sid(id);
                if (store[key]) { delete store[key]; notify(key); }
            },
            subscribe(fn) {
                if (typeof fn !== 'function') return function () {};
                subs.add(fn);
                return function () { subs.delete(fn); };
            },
            // wirksamer Zustand: Live-Wert, sonst der gespeicherte Wert
            isOpen(o) {
                const l = o && o.id ? store[sid(o.id)] : null;
                if (l && typeof l.isOpen === 'boolean') return l.isOpen;
                return !!(o && o.isOpen);
            },
            isOn(o) {
                const l = o && o.id ? store[sid(o.id)] : null;
                if (l && typeof l.on === 'boolean') return l.on;
                const s = o && o.state;
                return !!(s && (s.on || s.isOn || s.ison));
            },
            brightness(o) {
                const l = o && o.id ? store[sid(o.id)] : null;
                if (l && typeof l.brightness === 'number') return l.brightness;
                const b = Number(o && o.state && o.state.brightness);
                return Number.isFinite(b) ? clamp(b, 0, 100) : null;
            },
            // Schließgrad des Rolladens in % (Live-Wert, sonst gespeichert, sonst 0 = offen)
            rolladen(o) {
                const l = o && o.id ? store[sid(o.id)] : null;
                if (l && typeof l.rolladen === 'number') return l.rolladen;
                const v = Number(o && o.rolladenPos);
                return Number.isFinite(v) ? clamp(v, 0, 100) : 0;
            }
        };
    })();
    if (!global.SmartHomeLiveState) global.SmartHomeLiveState = LiveState;

    // ------------------------------------------------------------------
    // Hinweise zu Smart-Geräten (von smarthome.live.js). Ohne das Modul: immer null – nichts ändert sich.
    // ------------------------------------------------------------------
    const Hint = {
        get(id) { try { const L = global.SmartHomeLive; return L && typeof L.hint === 'function' ? L.hint(id) : null; } catch (e) { return null; } },
        // Anzeige-Art am Objekt: on | off | bad | upd | lock (alles andere bekommt kein Kennzeichen)
        kind(h) {
            if (!h) return null;
            if (h.status === 'ok') return h.on === true ? 'on' : (h.on === false ? 'off' : null);
            if (h.status === 'unreachable') return 'bad';
            if (h.status === 'updating') return 'upd';
            if (h.status === 'noaccess') return 'lock';
            return null;
        }
    };

    // Fenster: Anschlagseite (hinge) und Öffnungsrichtung (side), gleiche Rechenregel wie im Editor.
    // Liefert Einheitsvektoren: n = vom Anschlag zur freien Seite, o = Öffnungsrichtung, s = Vorzeichen.
    // nI = Normale zum Rauminneren (nur für Fenster ohne gespeicherte Werte: Standard = zum Rauminneren)
    function windowOpening(it, tx, ty, nI) {
        const endH = it.hinge === 'end';
        const n = endH ? { x: -tx, y: -ty } : { x: tx, y: ty };
        const p = { x: -n.y, y: n.x };
        let s = 1;
        if (it.side === 1 || it.side === -1) s = it.side;
        else if (nI && (nI.x * p.x + nI.y * p.y) < 0) s = -1;
        return { endH: endH, n: n, p: p, s: s, o: { x: p.x * s, y: p.y * s } };
    }

    function palette() {
        const c = (global.SmartHomeTheme && global.SmartHomeTheme.colors) || {};
        return {
            bg: c.background || '#12100E',
            surface: c.surface || '#1A1816',
            light: c.surfaceLight || '#24211F',
            text: c.text || '#FFFFFF',
            dim: c.textDim || '#C8C8C8',
            accent: c.accent || '#FFB86C'
        };
    }

    function hexToRgba(hex, alpha) {
        const m = /^#([0-9a-f]{6})$/i.exec(sid(hex).trim());
        if (!m) return null;
        const n = parseInt(m[1], 16);
        return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + alpha + ')';
    }

    function make(tag, cls, text) {
        const el = document.createElement(tag);
        if (cls) el.className = cls;
        if (text !== undefined) el.textContent = text;
        return el;
    }

    // ------------------------------------------------------------------
    // Daten lesen (Editor-Projekt aus localStorage)
    // ------------------------------------------------------------------
    function storageGet(key) {
        try { return global.localStorage.getItem(key); } catch (e) { return null; }
    }

    function readProject(id) {
        const raw = storageGet(LS_PREFIX + id);
        if (!raw) return null;
        try {
            const p = JSON.parse(raw);
            return isObj(p) ? p : null;
        } catch (e) {
            console.warn('[SmartHomeView] Projekt-JSON ungültig:', id, e);
            return null;
        }
    }

    function listProjects() {
        const out = [];
        try {
            for (let i = 0; i < global.localStorage.length; i++) {
                const key = global.localStorage.key(i);
                if (!key || key.indexOf(LS_PREFIX) !== 0) continue;
                const id = key.slice(LS_PREFIX.length);
                const p = readProject(id);
                if (!p || !isObj(p.floors) && !Array.isArray(p.floors)) continue;
                out.push({
                    id: id,
                    name: sid(p.meta && p.meta.name) || id,
                    modified: num(p.meta && p.meta.modified) || 0
                });
            }
        } catch (e) { console.warn('[SmartHomeView] Projektliste nicht lesbar', e); }
        return out.sort((a, b) => b.modified - a.modified);
    }

    function pickProject() {
        const last = storageGet(LS_LAST);
        if (last) {
            const p = readProject(last);
            if (p) return { id: last, data: p };
        }
        const all = listProjects();
        for (const entry of all) {
            const p = readProject(entry.id);
            if (p) return { id: entry.id, data: p };
        }
        return null;
    }

    // ------------------------------------------------------------------
    // Modell aufbauen (nur Lesen, normalisiert beide Editor-Varianten:
    // Türen/Fenster als eingebettete Objekte ODER als IDs in project.doors/windows)
    // ------------------------------------------------------------------
    function resolveItems(entries, table) {
        const out = [];
        list(entries).forEach(e => {
            if (isObj(e)) { out.push(e); return; }
            const hit = table && (table[e] || table[sid(e)]);
            if (isObj(hit)) out.push(hit);
        });
        return out;
    }

    function geometry(room) {
        const src = (Array.isArray(room.points) && room.points.length) ? room.points : room.polygon;
        if (!Array.isArray(src)) return [];
        return src
            .map(p => ({ x: num(p && p.x), y: num(p && p.y) }))
            .filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
    }

    function placeOnWall(item, walls) {
        const x = num(item.x), y = num(item.y);
        let best = -1, bt = 0, bd = Infinity;
        if (Number.isFinite(x) && Number.isFinite(y)) {
            walls.forEach((w, i) => {
                const dx = w.b.x - w.a.x, dy = w.b.y - w.a.y, l2 = dx * dx + dy * dy;
                if (!l2) return;
                const t = clamp(((x - w.a.x) * dx + (y - w.a.y) * dy) / l2, 0, 1);
                const dist = Math.hypot(x - (w.a.x + dx * t), y - (w.a.y + dy * t));
                if (dist < bd) { bd = dist; best = i; bt = t; }
            });
        } else {
            const i = parseInt(item.wallIndex, 10), t = num(item.t);
            if (walls[i] && Number.isFinite(t)) { best = i; bt = clamp(t, 0, 1); }
        }
        if (best < 0) return null;
        const w = walls[best];
        return {
            item: item,
            wall: best,
            t: bt,
            cx: w.a.x + (w.b.x - w.a.x) * bt,
            cy: w.a.y + (w.b.y - w.a.y) * bt,
            tx: (w.b.x - w.a.x) / w.len,
            ty: (w.b.y - w.a.y) / w.len,
            width: num(item.width) > 0 ? num(item.width) : 90
        };
    }

    function polygonStats(pts) {
        let a = 0, cx = 0, cy = 0;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const f = pts[j].x * pts[i].y - pts[i].x * pts[j].y;
            a += f; cx += (pts[j].x + pts[i].x) * f; cy += (pts[j].y + pts[i].y) * f;
        }
        a /= 2;
        if (Math.abs(a) < 1e-6) {
            const n = pts.length || 1;
            return { area: 0, cx: pts.reduce((s, p) => s + p.x, 0) / n, cy: pts.reduce((s, p) => s + p.y, 0) / n };
        }
        return { area: Math.abs(a), cx: cx / (6 * a), cy: cy / (6 * a) };
    }

    function pointInPoly(x, y, p) {
        let inside = false;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
            if (((p[i].y > y) !== (p[j].y > y)) && (x < (p[j].x - p[i].x) * (y - p[i].y) / (p[j].y - p[i].y) + p[i].x)) inside = !inside;
        }
        return inside;
    }

    function inferMarkerKind(type) {
        const t = sid(type).toLowerCase();
        if (/dimmer|licht|light|lampe|lamp|leuchte|bulb/.test(t)) return /dimmer/.test(t) ? 'dimmer' : 'light';
        if (/steckdose|socket|plug|schalt|switch|relay/.test(t)) return 'switch';
        if (/heiz|thermo|heating|climate/.test(t)) return 'heating';
        if (/roll|shutter|jalousie|blind/.test(t)) return 'shutter';
        if (/sensor/.test(t)) return 'sensor';
        return 'generic';
    }

    // Möbel (furniture), Elektrogeräte/Lampen (devices) und Gartenelemente (garden) eines Raums
    function buildScenery(rr) {
        const out = [];
        [['garden', rr.garden], ['furniture', rr.furniture], ['device', rr.devices]].forEach(g => {
            list(g[1]).forEach(o => {
                const x = num(o.x), y = num(o.y);
                if (!isObj(o) || !Number.isFinite(x) || !Number.isFinite(y)) return;
                const type = sid(o.type);
                out.push({
                    id: sid(o.id), kind: g[0], type: type, x: x, y: y,
                    w: num(o.width) > 0 ? num(o.width) : 24, h: num(o.height) > 0 ? num(o.height) : 24,
                    rot: num(o.rotation) || 0, color: sid(o.color) || (type.indexOf('lampe_') === 0 ? LAMP_COLOR : OBJ_COLOR[g[0]]),
                    name: sid(o.customName), icon: OBJ_ICON[type] || '❖',
                    state: isObj(o.state) ? o.state : {}          // gespeicherter Zustand (state.on / state.brightness)
                });
            });
        });
        return out;
    }

    function boundsOfObjects(objs) {
        if (!objs.length) return null;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        objs.forEach(o => {
            const r = Math.hypot(o.w, o.h) / 2;
            minX = Math.min(minX, o.x - r); minY = Math.min(minY, o.y - r);
            maxX = Math.max(maxX, o.x + r); maxY = Math.max(maxY, o.y + r);
        });
        return { minX: minX, minY: minY, maxX: maxX, maxY: maxY };
    }

    function unionBounds(a, b) {
        if (!a) return b; if (!b) return a;
        return { minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) };
    }

    function buildModel(raw) {
        const model = { name: sid(raw.meta && raw.meta.name) || 'SmartHome', floors: [], rooms: [], byRoom: {}, markers: [] };

        const floorRaw = list(raw.floors);
        floorRaw.forEach(f => model.floors.push({
            id: sid(f.id), name: sid(f.name) || 'Etage', roomIds: list(f.rooms).map(sid)
        }));

        const roomFloor = {};
        model.floors.forEach(f => f.roomIds.forEach(rid => { if (!roomFloor[rid]) roomFloor[rid] = f.id; }));

        list(raw.rooms).forEach(r => {
            const id = sid(r.id);
            if (!id) return;
            const floorId = sid(r.floorId !== undefined && r.floorId !== null ? r.floorId : r.floor) || roomFloor[id] || '';
            const pts = geometry(r);
            const closed = r.isClosed === true || (r.isClosed === undefined && pts.length >= 3);

            const walls = [];
            for (let i = 0; i < pts.length - 1; i++) walls.push({ a: pts[i], b: pts[i + 1] });
            if (closed && pts.length > 2) walls.push({ a: pts[pts.length - 1], b: pts[0] });
            walls.forEach(w => { w.len = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y); });
            const usable = walls.filter(w => w.len > 0);

            const doors = [];
            resolveItems(r.doors, raw.doors).forEach(d => {
                if (sid(d.type) === 'dachluke') {
                    const x = num(d.x), y = num(d.y);
                    if (Number.isFinite(x) && Number.isFinite(y)) doors.push({ item: d, wall: -1, cx: x, cy: y, width: num(d.width) > 0 ? num(d.width) : 40, roof: true });
                    return;
                }
                const g = placeOnWall(d, usable);
                if (g) doors.push(g);
            });

            const windows = [];
            resolveItems(r.windows, raw.windows).forEach(w => {
                const g = placeOnWall(w, usable);
                if (g) windows.push(g);
            });

            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            pts.forEach(p => { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); });
            const stats = pts.length >= 3 ? polygonStats(pts) : { area: 0, cx: pts[0] ? pts[0].x : 0, cy: pts[0] ? pts[0].y : 0 };

            const room = {
                id: id, name: sid(r.name) || 'Raum', floorId: floorId, color: sid(r.color),
                pts: pts, closed: closed, walls: usable, doors: doors, windows: windows,
                bounds: pts.length ? { minX: minX, minY: minY, maxX: maxX, maxY: maxY } : null,
                cx: stats.cx, cy: stats.cy, areaM2: stats.area / (PPM * PPM)
            };
            model.rooms.push(room);
            model.byRoom[id] = room;
            room.scenery = buildScenery(r);
            const sceneryBox = boundsOfObjects(room.scenery);
            room.extent = unionBounds(room.bounds, sceneryBox);   // Etagenübersicht inkl. Garten
            if (!room.bounds) room.bounds = sceneryBox;             // Raum ohne Grundriss, nur mit Objekten
        });

        // Räume, die nur in der Etage referenziert sind, aber keine Etagen-ID tragen, zuordnen.
        model.rooms.forEach(r => { if (!r.floorId && roomFloor[r.id]) r.floorId = roomFloor[r.id]; });

        // Marker = Smart-Device-Container (room.smartContainers). Möbel, Elektrogeräte und
        // Gartenelemente sind reine Szenerie und werden in buildScenery() behandelt.
        const seen = {};
        const addMarker = (m, kind, roomHint) => {
            if (!isObj(m)) return;
            const id = sid(m.id) || sid(m.deviceId);
            // Der Raum, in dem der Container gespeichert ist, hat Vorrang vor einem evtl. veralteten m.roomId
            // (z. B. nach "Projekt kopieren", wo sich die Raum-IDs ändern).
            const roomId = roomHint || sid(m.roomId);
            const x = num(m.x), y = num(m.y);
            if (!id || seen[id] || !model.byRoom[roomId] || !Number.isFinite(x) || !Number.isFinite(y)) return;
            seen[id] = true;
            model.markers.push({
                id: id, roomId: roomId, x: x, y: y, kind: kind,
                type: sid(m.type), name: sid(m.customName || m.name) || sid(m.type) || 'Gerät',
                w: num(m.width) > 0 ? num(m.width) : 26, h: num(m.height) > 0 ? num(m.height) : 26,
                rot: num(m.rotation) || 0, linkedObjectId: sid(m.linkedObjectId),
                caps: Array.isArray(m.capabilities) ? m.capabilities.map(sid) : [],
                bindings: Array.isArray(m.deviceBindings) ? m.deviceBindings : [],
                model: sid(m.model), deviceId: sid(m.deviceId), state: isObj(m.state) ? m.state : {}
            });
        };
        // Projektweite Tabellen (für spätere Erweiterungen) ...
        [['container', raw.containers], ['container', raw.smartContainers]]
            .forEach(t => list(t[1]).forEach(m => addMarker(m, t[0], '')));
        // ... und die Smart-Container, die der Editor je Raum speichert.
        model.rooms.forEach(room => {
            const rr = list(raw.rooms).find(x => sid(x.id) === room.id) || {};
            resolveItems(rr.smartContainers, raw.smartContainers).forEach(m => addMarker(m, 'container', room.id));
        });
        model.markers.forEach(m => { m.mk = m.kind === 'container' ? inferMarkerKind(m.type + ' ' + m.caps.join(' ')) : inferMarkerKind(m.type); });
        return model;
    }

    // Zustandszähler eines Raums (für Info-Leiste und describe())
    function roomStates(room) {
        const devices = room.scenery.filter(o => o.kind === 'device');
        const shutters = room.windows.filter(w => w.item.hasRolladen).map(w => LiveState.rolladen(w.item));
        return {
            devicesOn: devices.filter(o => LiveState.isOn(o)).length,
            windowsOpen: room.windows.filter(w => LiveState.isOpen(w.item)).length,
            doorsOpen: room.doors.filter(d => sid(d.item.type) !== 'durchgang' && LiveState.isOpen(d.item)).length,
            shuttersClosed: shutters.filter(p => p >= 100).length,
            shuttersHalf: shutters.filter(p => p > 0 && p < 100).length
        };
    }

    // ------------------------------------------------------------------
    // View
    // ------------------------------------------------------------------
    const View = {
        version: '1.9',

        // öffentlicher Zustand
        activeFloor: null,
        activeRoom: null,
        activeGroup: null,
        deviceAdapter: null,
        editorUrl: null,                // Kiosk: URL der Editor-Seite (wenn es keinen Knopf #btnOpenEditor gibt)
        onOpenEditor: null,             // optionaler Hook: function (view) { ... }

        // intern
        canvas: null, ctx: null, root: null,
        projectId: null, model: null,
        cam: { k: 1, x: 0, y: 0 },
        _anim: null, _bound: false, _ro: null, _raf: 0,
        _pointers: new Map(), _drag: null, _pinch: null,
        _popupMarker: null, _popupTab: 'status', _toolbar: null, _bottom: null,
        _preview: null,

        // ------------------------------------------------------------------
        init() {
            this.canvas = $('smarthome-canvas');
            this.root = $('smarthome-root');
            if (!this.canvas || !this.root) {
                console.error('[SmartHomeView] #smarthome-canvas oder #smarthome-root fehlt.');
                return;
            }
            this.ctx = this.canvas.getContext('2d');
            if (!this.ctx) { console.error('[SmartHomeView] Canvas-Kontext nicht verfügbar.'); return; }

            this._installStyles();
            this._ensureRootFills();
            this._buildChrome();
            if (!this._bound) { this._bound = true; this._bindEvents(); }
            this.refresh();
        },

        // Absicherung: In der aktuellen index.html liegt #smarthome-root innerhalb des (nicht
        // geschlossenen) Containers #editor-main-area mit Höhe 0 – dann wäre die Ansicht unsichtbar.
        // Ist das der Fall, füllt die Ansicht den ganzen Bildschirm (position: fixed).
        _ensureRootFills() {
            const r = this.root;
            if (!r || r.classList.contains('shv-fixed')) return;
            if (global.getComputedStyle(r).display === 'none') return;
            if (!r.getClientRects().length) return;        // versteckt (z. B. Kiosk-Panel geschlossen): nicht zum Vollbild machen
            if (r.offsetHeight < 80) r.classList.add('shv-fixed');
        },

        refresh() {
            const found = pickProject();
            this.projectId = found ? found.id : null;
            this.model = found ? buildModel(found.data) : null;
            const m = this.model;

            if (!m || !m.floors.some(f => f.id === this.activeFloor)) {
                this.activeFloor = m && m.floors.length ? m.floors[0].id : null;
                this.activeRoom = null;
            }
            if (this.activeRoom && !(m && m.byRoom[this.activeRoom] && m.byRoom[this.activeRoom].floorId === this.activeFloor)) {
                this.activeRoom = null;
            }
            this._enforceAcl();
            this._hideLegacyChrome();
            this._ensureRootFills();
            this._renderSidebar();
            this._renderToolbar();
            this._renderBottom();
            this._resize();
            this._fit(false);
            this.draw();
        },

        describe() {
            const m = this.model;
            if (!m) return { project: null, hinweis: 'Kein gespeichertes Editor-Projekt gefunden.' };
            const st = m.rooms.map(roomStates);
            return {
                projectId: this.projectId, name: m.name,
                etagen: m.floors.length, raeume: m.rooms.length,
                raeumeMitGeometrie: m.rooms.filter(r => r.pts.length >= 3).length,
                tueren: m.rooms.reduce((s, r) => s + r.doors.length, 0),
                fenster: m.rooms.reduce((s, r) => s + r.windows.length, 0),
                smartContainer: m.markers.length,
                objekte: m.rooms.reduce((s, r) => s + r.scenery.length, 0),
                geraeteAn: st.reduce((s, x) => s + x.devicesOn, 0),
                fensterOffen: st.reduce((s, x) => s + x.windowsOpen, 0),
                tuerenOffen: st.reduce((s, x) => s + x.doorsOpen, 0),
                rolladenGeschlossen: st.reduce((s, x) => s + x.shuttersClosed, 0),
                rolladenHalbOffen: st.reduce((s, x) => s + x.shuttersHalf, 0),
                aktiveEtage: this.activeFloor, aktiverRaum: this.activeRoom
            };
        },

        // ------------------------------------------------------------------
        // Navigation (kompatibel zur bisherigen API)
        // ------------------------------------------------------------------
        setFloor(id) { this.setActiveFloor(id); },

        setActiveFloor(id) {
            const m = this.model;
            if (!m || !m.floors.some(f => f.id === sid(id))) return;
            if (!this._floorOk(id)) return;                                                     // eingeschränkte Seitenleiste
            this.activeFloor = sid(id);
            this.activeRoom = null;
            this.closePopup();
            this._renderSidebar(); this._renderToolbar(); this._renderBottom();
            this._fit(true);
            this._emit('floorChanged', { floorId: this.activeFloor });
        },

        setRoom(id) {
            const m = this.model;
            const r = m && m.byRoom[sid(id)];
            if (!r) return;
            if (!this._roomOk(r.id)) return;                                                     // eingeschränkte Seitenleiste
            if (r.floorId !== this.activeFloor) { this.activeFloor = r.floorId; this._emit('floorChanged', { floorId: this.activeFloor }); }
            this.activeRoom = r.id;
            this.closePopup();
            this._renderSidebar(); this._renderToolbar(); this._renderBottom();
            this._fit(true);
            this._emit('roomChanged', { roomId: r.id });
        },

        _goToRoom(id) { this.setRoom(id); },

        showFloor() {
            this.activeRoom = null;
            this._renderSidebar(); this._renderToolbar(); this._renderBottom();
            this._fit(true);
            this._emit('roomChanged', { roomId: null });
        },

        _emit(name, detail) {
            try { document.dispatchEvent(new CustomEvent('SmartHomeView:' + name, { detail: detail })); } catch (e) { /* ignore */ }
        },

        _floorRooms() {
            const m = this.model;
            if (!m) return [];
            const rooms = m.rooms.filter(r => r.floorId === this.activeFloor);
            const fl = m.floors.find(f => f.id === this.activeFloor);
            if (fl && fl.roomIds && fl.roomIds.length) {             // Reihenfolge wie im Editor (per Drag & Drop sortierbar)
                const idx = {};
                fl.roomIds.forEach((id, i) => { idx[id] = i; });
                rooms.sort((a, b) => (idx[a.id] === undefined ? 1e9 : idx[a.id]) - (idx[b.id] === undefined ? 1e9 : idx[b.id]));
            }
            return rooms;
        },

        // ------------------------------------------------------------------
        // Kamera
        // ------------------------------------------------------------------
        _viewport() {
            const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
            const fl = $('sh-floor-list');
            const left = fl && fl.offsetWidth ? (fl.offsetLeft || 0) + fl.offsetWidth + 16 : 16;
            const tb = this._toolbar, bt = this._bottom;
            const top = tb && tb.isConnected && tb.offsetHeight ? tb.offsetTop + tb.offsetHeight + 10 : 64;      // die Leiste kann umbrechen
            const bottom = bt && bt.isConnected && bt.offsetHeight && bt.style.display !== 'none' ? bt.offsetHeight + 24 : 58;
            return { w: w, h: h, l: left, t: Math.max(64, top), r: 16, b: Math.max(58, bottom) };
        },

        _boundsOf(rooms) {
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            rooms.forEach(r => {
                const b = r.extent || r.bounds;
                if (!b) return;
                minX = Math.min(minX, b.minX); minY = Math.min(minY, b.minY);
                maxX = Math.max(maxX, b.maxX); maxY = Math.max(maxY, b.maxY);
            });
            return Number.isFinite(minX) ? { minX: minX, minY: minY, maxX: maxX, maxY: maxY } : null;
        },

        _target() {
            const vp = this._viewport();
            const m = this.model;
            if (!m || !vp.w || !vp.h) return null;
            const room = this.activeRoom && m.byRoom[this.activeRoom];
            const b = room && room.bounds ? room.bounds : this._boundsOf(this._floorRooms());
            if (!b) return null;
            const bw = Math.max(1, b.maxX - b.minX), bh = Math.max(1, b.maxY - b.minY);
            const aw = Math.max(50, vp.w - vp.l - vp.r), ah = Math.max(50, vp.h - vp.t - vp.b);
            const k = clamp(Math.min(aw / (bw * 1.12), ah / (bh * 1.12)), 0.02, 4);
            return {
                k: k,
                x: vp.l + aw / 2 - ((b.minX + b.maxX) / 2) * k,
                y: vp.t + ah / 2 - ((b.minY + b.maxY) / 2) * k
            };
        },

        _fit(animated) {
            const t = this._target();
            if (!t) { this.draw(); return; }
            if (!animated) { this.cam = t; this._anim = null; this.draw(); return; }
            this._animateTo(t);
        },

        _animateTo(t) {
            const from = { k: this.cam.k, x: this.cam.x, y: this.cam.y };
            const start = performance.now(), dur = 280;
            this._anim = { from: from, to: t, start: start, dur: dur };
            const step = now => {
                const a = this._anim;
                if (!a) return;
                const p = clamp((now - a.start) / a.dur, 0, 1), e = 1 - Math.pow(1 - p, 3);
                this.cam = {
                    k: a.from.k + (a.to.k - a.from.k) * e,
                    x: a.from.x + (a.to.x - a.from.x) * e,
                    y: a.from.y + (a.to.y - a.from.y) * e
                };
                this.draw();
                if (p < 1) this._raf = requestAnimationFrame(step); else this._anim = null;
            };
            cancelAnimationFrame(this._raf);
            this._raf = requestAnimationFrame(step);
        },

        _zoomAt(factor, sx, sy) {
            this._anim = null;
            const k = clamp(this.cam.k * factor, 0.02, 8);
            const f = k / this.cam.k;
            this.cam = { k: k, x: sx - (sx - this.cam.x) * f, y: sy - (sy - this.cam.y) * f };
            this.draw();
        },

        // ------------------------------------------------------------------
        // Zeichnen
        // ------------------------------------------------------------------
        // Layout richtet sich nach dem Container (nicht nach dem Fenster): wichtig für das Kiosk-Fenster und Tablets
        _layoutClasses() {
            const r = this.root;
            if (!r) return;
            const w = r.clientWidth;
            if (!w) return;
            r.classList.toggle('shv-narrow', w <= 700);
            r.classList.toggle('shv-compact', w <= 960);
            const fl = $('sh-floor-list');
            const left = fl && fl.offsetWidth ? (fl.offsetLeft || 0) + fl.offsetWidth + 16 : 16;
            r.style.setProperty('--shv-left', Math.max(16, left) + 'px');
        },

        _resize() {
            if (!this.canvas) return false;
            this._layoutClasses();
            const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
            if (!w || !h) return false;
            const dpr = Math.min(global.devicePixelRatio || 1, 2);
            const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
            if (this.canvas.width !== pw || this.canvas.height !== ph) { this.canvas.width = pw; this.canvas.height = ph; }
            this._dpr = dpr;
            return true;
        },

        draw() {
            if (!this.ctx || !this._resize()) return;
            const c = this.ctx, P = palette();
            const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
            c.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
            c.fillStyle = P.bg; c.fillRect(0, 0, w, h);

            const m = this.model;
            if (!m) { this._message(c, w, h, P, 'Kein gespeichertes Projekt gefunden', 'Bitte im Editor ein Projekt anlegen.'); return; }
            const rooms = this._floorRooms();
            if (!rooms.length) { this._message(c, w, h, P, 'Auf dieser Etage sind noch keine Räume angelegt', 'Räume lassen sich im Editor zeichnen.'); return; }
            if (!rooms.some(r => r.pts.length >= 2 || r.scenery.length)) { this._message(c, w, h, P, 'Die Räume dieser Etage sind noch nicht gezeichnet', 'Grundrisse lassen sich im Editor zeichnen.'); return; }

            const cam = this.cam, S = (x, y) => [x * cam.k + cam.x, y * cam.k + cam.y];
            const wallW = clamp(5 * cam.k, 2, 7);
            const hasActive = !!this.activeRoom;

            // 1) Raumflächen
            rooms.forEach(r => {
                if (r.pts.length < 3 || !r.closed) return;
                const active = r.id === this.activeRoom;
                c.beginPath();
                r.pts.forEach((p, i) => { const s = S(p.x, p.y); if (i) c.lineTo(s[0], s[1]); else c.moveTo(s[0], s[1]); });
                c.closePath();
                c.fillStyle = active ? (hexToRgba(r.color, 0.38) || 'rgba(255,184,108,0.22)') : (hexToRgba(r.color, hasActive ? 0.10 : 0.20) || P.light);
                c.fill();
            });

            // 1a) Leuchtender Schein eingeschalteter Geräte (auf den jeweiligen Raum begrenzt)
            rooms.forEach(r => this._drawGlows(c, S, cam.k, r, hasActive && r.id !== this.activeRoom ? 0.45 : 1));

            // 1b) Möbel, Elektrogeräte (Lampen), Gartenelemente
            rooms.forEach(r => {
                const a = hasActive && r.id !== this.activeRoom ? 0.45 : 1;
                r.scenery.forEach(o => this._drawObject(c, S, cam.k, o, a, false));
            });

            // 2) Wände (mit Lücken für Türen und Fenster)
            rooms.forEach(r => {
                const active = r.id === this.activeRoom;
                c.globalAlpha = hasActive && !active ? 0.45 : 1;
                c.strokeStyle = active ? P.accent : P.text;
                c.lineWidth = wallW; c.lineCap = 'butt'; c.lineJoin = 'round';
                r.walls.forEach((wl, wi) => {
                    const gaps = [];
                    r.doors.forEach(d => {
                        if (d.wall !== wi || d.roof) return;
                        const half = (d.width / 2) / wl.len;
                        gaps.push([Math.max(0, d.t - half), Math.min(1, d.t + half)]);
                    });
                    // Fenster (außer Dachfenster) unterbrechen die Wand; der Fensterrahmen schließt die Lücke optisch
                    r.windows.forEach(wd => {
                        if (wd.wall !== wi || sid(wd.item.type) === 'dachfenster') return;
                        const half = (wd.width / 2) / wl.len;
                        gaps.push([Math.max(0, wd.t - half), Math.min(1, wd.t + half)]);
                    });
                    gaps.sort((a, b) => a[0] - b[0]);
                    let pos = 0;
                    const seg = (t0, t1) => {
                        if (t1 - t0 < 1e-4) return;
                        const a = S(wl.a.x + (wl.b.x - wl.a.x) * t0, wl.a.y + (wl.b.y - wl.a.y) * t0);
                        const b = S(wl.a.x + (wl.b.x - wl.a.x) * t1, wl.a.y + (wl.b.y - wl.a.y) * t1);
                        c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
                    };
                    gaps.forEach(g => { seg(pos, g[0]); pos = Math.max(pos, g[1]); });
                    seg(pos, 1);
                });
                c.globalAlpha = 1;
            });

            // 3) Fenster (je Typ, Zustand, Anschlag, Öffnungsrichtung und Rolladen)
            rooms.forEach(r => {
                c.globalAlpha = hasActive && r.id !== this.activeRoom ? 0.45 : 1;
                r.windows.forEach(wd => this._drawWindow(c, S, cam.k, wd, wallW, r));
                c.globalAlpha = 1;
            });

            // 4) Türen (je Typ und Zustand)
            rooms.forEach(r => {
                c.globalAlpha = hasActive && r.id !== this.activeRoom ? 0.45 : 1;
                r.doors.forEach(d => this._drawDoor(c, S, d, cam.k, wallW));
                c.globalAlpha = 1;
            });

            // 5) Raumnamen
            rooms.forEach(r => {
                if (!r.bounds) return;
                const sw = (r.bounds.maxX - r.bounds.minX) * cam.k;
                if (sw < 56) return;
                const s = S(r.cx, r.cy), active = r.id === this.activeRoom;
                c.font = (active ? '600 ' : '500 ') + clamp(13 * Math.sqrt(cam.k * 2), 12, 20) + 'px "Segoe UI", Roboto, Arial, sans-serif';
                c.textAlign = 'center'; c.textBaseline = 'middle';
                c.fillStyle = hasActive && !active ? P.dim : P.text;
                c.fillText(r.name, s[0], s[1]);
            });

            // 6) Smart-Device-Container
            m.markers.forEach(mk => {
                const room = m.byRoom[mk.roomId];
                if (!room || room.floorId !== this.activeFloor) return;
                const a = hasActive && mk.roomId !== this.activeRoom ? 0.5 : 1;
                // Verknüpfung mit einem Raumobjekt (z. B. Lampe, Waschmaschine)
                let linked = false;
                if (mk.linkedObjectId) {
                    const target = room.scenery.find(o => o.id === mk.linkedObjectId);
                    if (target) {
                        linked = true;
                        const p1 = S(mk.x, mk.y), p2 = S(target.x, target.y);
                        c.save(); c.globalAlpha = a; c.setLineDash([4, 4]); c.strokeStyle = P.accent; c.lineWidth = 1.5;
                        c.beginPath(); c.moveTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.stroke(); c.restore();
                    }
                }
                this._drawObject(c, S, cam.k, { x: mk.x, y: mk.y, w: mk.w, h: mk.h, rot: mk.rot, color: OBJ_COLOR.smart, type: mk.type, icon: OBJ_ICON[mk.type] || '📦' }, a, this._isOn(mk));
                if (!linked) this._drawHint(c, S, cam.k, { id: mk.id, x: mk.x, y: mk.y, w: mk.w, h: mk.h }, a);          // Container ohne Raumobjekt trägt das Kennzeichen selbst
            });
            // 7) Kennzeichen an verknüpften Raumobjekten (Lampe, Steckdose, Rolladen …) – über Wänden und Containern
            rooms.forEach(r => {
                const a = hasActive && r.id !== this.activeRoom ? 0.5 : 1;
                r.scenery.forEach(o => this._drawHint(c, S, cam.k, o, a));
            });
        },

        // Leuchtender Schein um eingeschaltete Geräte: Lampen warmgelb, übrige Geräte grün; Helligkeit skaliert die Stärke.
        _drawGlows(c, S, k, room, alpha) {
            const lit = room.scenery.filter(o => o.kind === 'device' && LiveState.isOn(o));
            if (!lit.length) return;
            c.save();
            c.globalAlpha = alpha;
            if (room.closed && room.pts.length >= 3) {
                c.beginPath();
                room.pts.forEach((p, i) => { const s = S(p.x, p.y); if (i) c.lineTo(s[0], s[1]); else c.moveTo(s[0], s[1]); });
                c.closePath();
                c.clip();
            }
            lit.forEach(o => {
                const lamp = o.type.indexOf('lampe_') === 0;
                const pad = lamp ? 34 : 24;
                const rx = Math.max(12, (o.w / 2 + pad) * k), ry = Math.max(12, (o.h / 2 + pad) * k);
                const br = LiveState.brightness(o);
                const kk = br === null ? 1 : Math.max(0.2, br / 100);
                const rgb = lamp ? '255,214,102' : '111,227,160';
                const s = S(o.x, o.y);
                c.save();
                c.translate(s[0], s[1]);
                c.rotate((o.rot || 0) * Math.PI / 180);
                c.scale(1, ry / rx);
                const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
                g.addColorStop(0, 'rgba(' + rgb + ',' + (0.6 * kk) + ')');
                g.addColorStop(0.5, 'rgba(' + rgb + ',' + (0.28 * kk) + ')');
                g.addColorStop(1, 'rgba(' + rgb + ',0)');
                c.fillStyle = g;
                c.beginPath(); c.arc(0, 0, rx, 0, Math.PI * 2); c.fill();
                c.restore();
            });
            c.restore();
        },

        // Zeichnet ein Raumobjekt (Rechteck oder Kreis + Symbol); highlight = "an" (Marker)
        _drawObject(c, S, k, o, alpha, highlight) {
            const s = S(o.x, o.y), w = o.w * k, h = o.h * k;
            const P = palette();
            const lit = o.kind === 'device' && LiveState.isOn(o);
            const lamp = lit && o.type.indexOf('lampe_') === 0;
            c.save();
            c.globalAlpha = alpha;
            c.translate(s[0], s[1]);
            c.rotate((o.rot || 0) * Math.PI / 180);
            c.beginPath();
            if (OBJ_CIRCLE[o.type]) c.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
            else {
                const r = Math.min(4, w / 4, h / 4);
                c.moveTo(-w / 2 + r, -h / 2); c.arcTo(w / 2, -h / 2, w / 2, h / 2, r); c.arcTo(w / 2, h / 2, -w / 2, h / 2, r);
                c.arcTo(-w / 2, h / 2, -w / 2, -h / 2, r); c.arcTo(-w / 2, -h / 2, w / 2, -h / 2, r); c.closePath();
            }
            c.globalAlpha = alpha * (highlight ? 0.9 : (lit ? 0.85 : 0.38));
            c.fillStyle = highlight ? P.accent : (lit ? (lamp ? '#ffe27a' : '#8ff0b8') : o.color); c.fill();
            c.globalAlpha = alpha;
            c.lineWidth = 1.5; c.strokeStyle = highlight ? '#ffffff' : 'rgba(255,255,255,0.85)';
            if (OBJ_DASHED[o.type]) c.setLineDash([4, 3]);
            c.stroke();
            c.restore();
            const fs = Math.min(w, h) * 0.7;
            if (fs >= 10) {
                c.save(); c.globalAlpha = alpha; c.translate(s[0], s[1]);
                c.font = Math.min(30, fs) + 'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
                c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffffff';
                c.fillText(o.icon || '❖', 0, 1);
                c.restore();
            }
        },

        // Kennzeichen oben rechts am Objekt: grün = an, grau = aus, orange Dreieck = Shelly nicht erreichbar, blau = Update/Neustart, durchgestrichen = keine Berechtigung
        _drawHint(c, S, k, o, alpha) {
            const h = Hint.get(o.id), kind = Hint.kind(h);
            if (!kind) return;
            const s = S(o.x, o.y), w = (o.w || 20) * k, hh = (o.h || 20) * k;
            const r = clamp(Math.min(w, hh) * 0.24, 5, 10);
            const x = s[0] + w / 2 - r * 0.3, y = s[1] - hh / 2 + r * 0.3;
            c.save();
            c.globalAlpha = alpha * (kind === 'lock' ? 0.8 : 1);
            c.lineWidth = 1.5; c.lineJoin = 'round';
            c.beginPath(); c.arc(x, y, r + 1.6, 0, Math.PI * 2); c.fillStyle = 'rgba(0,0,0,0.55)'; c.fill();                    // dunkler Rand für Kontrast
            if (kind === 'on' || kind === 'off' || kind === 'upd' || kind === 'lock') {
                c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
                c.fillStyle = kind === 'on' ? '#3ddc84' : (kind === 'upd' ? '#4a90e2' : (kind === 'lock' ? 'rgba(90,90,90,0.9)' : '#2b2f36'));
                c.fill();
                c.strokeStyle = kind === 'on' ? '#d9ffe9' : (kind === 'upd' ? '#dbe9fb' : '#a9aeb6'); c.stroke();
            }
            if (kind === 'bad') {                                                                                                  // Warndreieck mit Ausrufezeichen
                const q = r * 1.25;
                c.beginPath(); c.moveTo(x, y - q); c.lineTo(x + q * 1.05, y + q * 0.85); c.lineTo(x - q * 1.05, y + q * 0.85); c.closePath();
                c.fillStyle = '#ff8a3d'; c.fill(); c.strokeStyle = '#fff1e3'; c.stroke();
                c.fillStyle = '#1b1208'; c.font = 'bold ' + Math.round(r * 1.25) + 'px "Segoe UI",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
                c.fillText('!', x, y + q * 0.2);
            } else if (kind === 'upd') {                                                                                           // Pfeil nach oben
                c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1.4, r * 0.28);
                c.beginPath(); c.moveTo(x, y + r * 0.55); c.lineTo(x, y - r * 0.5); c.moveTo(x - r * 0.45, y - r * 0.05); c.lineTo(x, y - r * 0.55); c.lineTo(x + r * 0.45, y - r * 0.05); c.stroke();
            } else if (kind === 'lock') {                                                                                          // durchgestrichen
                c.strokeStyle = '#d0d3d8'; c.lineWidth = Math.max(1.4, r * 0.25);
                c.beginPath(); c.moveTo(x - r * 0.65, y + r * 0.65); c.lineTo(x + r * 0.65, y - r * 0.65); c.stroke();
            }
            c.restore();
        },

        // Fenster je Typ, Zustand, Anschlag und Öffnungsrichtung (gleiche Regeln wie im Editor).
        // Ein Fenster ist eine Lücke in der Wand: Rahmen (zwei Linien in Wandstärke + Abschlüsse) und Glaslinie ersetzen die Wand.
        // Geschlossen = blau, Öffnungsrichtung nur blass angedeutet; offen = orange.
        //   Fenster / Rund: Drehflügel am Anschlag (hinge), schwingt zur Seite o
        //   Doppelfenster: zwei Flügel mit je einem Viertelkreis, schwingen zur Seite o;  Kippfenster: kippt zur Seite o
        //   Schiebefenster: beweglicher Flügel schiebt zum Ende hinge, Laufschiene = Seite o;  Dachfenster: Klappe zur Seite o
        // Rolladen (außen): offen = blass gestrichelt, geschlossen = durchgehend, halb offen = anteilig durchgehend.
        _drawWindow(c, S, k, wd, wallW, room) {
            const it = wd.item, type = sid(it.type);
            const open = LiveState.isOpen(it);
            const hw = wd.width / 2;
            const A = S(wd.cx - wd.tx * hw, wd.cy - wd.ty * hw), B = S(wd.cx + wd.tx * hw, wd.cy + wd.ty * hw);
            const C = S(wd.cx, wd.cy);

            // Normale in Richtung Rauminneres
            let nxI = -wd.ty, nyI = wd.tx;
            if (room.closed && room.pts.length >= 3 && !pointInPoly(wd.cx + nxI * 8, wd.cy + nyI * 8, room.pts)) { nxI = -nxI; nyI = -nyI; }
            const g = windowOpening(it, wd.tx, wd.ty, { x: nxI, y: nyI });
            const n = g.n, o = g.o;
            const H = g.endH ? B : A;
            const L = hw * 2 * k;                                   // Fensterbreite in Bildschirmpixeln

            const COL = open ? OPEN_COLOR : WINDOW_BLUE;
            const at = (P, v, d) => [P[0] + v.x * d, P[1] + v.y * d];
            const line = (P, Q, lw, color, alpha, dash) => {
                c.save(); c.strokeStyle = color || COL; c.lineWidth = lw; c.lineCap = 'butt';
                if (alpha !== undefined) c.globalAlpha *= alpha;
                if (dash) c.setLineDash(dash);
                c.beginPath(); c.moveTo(P[0], P[1]); c.lineTo(Q[0], Q[1]); c.stroke(); c.restore();
            };
            const arc = (P, r, from, to, alpha) => {
                const a0 = Math.atan2(from.y, from.x), a1 = Math.atan2(to.y, to.x);
                const dA = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
                c.save(); c.strokeStyle = COL; c.lineWidth = 1; c.globalAlpha *= alpha;
                c.beginPath(); c.arc(P[0], P[1], r, a0, a1, dA < 0); c.stroke(); c.restore();
            };
            const dot = P => { c.save(); c.fillStyle = COL; c.globalAlpha *= 0.9; c.beginPath(); c.arc(P[0], P[1], Math.max(2, wallW * 0.5), 0, Math.PI * 2); c.fill(); c.restore(); };
            const sash = Math.max(2, wallW * 0.6);
            const FAINT = 0.32, DASH = [4, 3];
            const fo = Math.max(2.5, wallW * 0.7);                  // Rahmenlinien: Abstand zur Wandmitte
            const fw = Math.max(1.2, wallW * 0.3);                  // Rahmenstärke
            const frame = () => {
                const a1 = at(A, g.p, fo), a2 = at(A, g.p, -fo), b1 = at(B, g.p, fo), b2 = at(B, g.p, -fo);
                line(a1, b1, fw); line(a2, b2, fw); line(a1, a2, fw); line(b1, b2, fw);
            };

            c.save();
            if (type === 'fenster_doppelt') {
                const wing = L / 2;
                const tA = { x: wd.tx, y: wd.ty }, tB = { x: -wd.tx, y: -wd.ty };
                frame();
                if (open) {
                    line(A, at(A, o, wing), sash); line(B, at(B, o, wing), sash);
                    arc(A, wing, tA, o, 0.5); arc(B, wing, tB, o, 0.5);
                } else {
                    const d = Math.max(0.9, fo * 0.32);
                    line(at(A, g.p, d), at(B, g.p, d), Math.max(1, fw * 0.8));      // Doppelverglasung
                    line(at(A, g.p, -d), at(B, g.p, -d), Math.max(1, fw * 0.8));
                    line(at(C, g.p, fo), at(C, g.p, -fo), fw);                      // Mittelsteg
                    line(A, at(A, o, wing), 1.2, COL, FAINT, DASH); line(B, at(B, o, wing), 1.2, COL, FAINT, DASH);
                    arc(A, wing, tA, o, FAINT); arc(B, wing, tB, o, FAINT);
                    dot(A); dot(B);
                }
            } else if (type === 'fenster_kipp') {
                frame();
                line(A, B, Math.max(1, fw * 0.9));                                  // Glas
                const apex = at(C, o, open ? Math.max(12, 22 * k) : Math.max(6, 12 * k));
                line(A, apex, open ? 1.8 : 1.3, COL, open ? 1 : 0.9);
                line(B, apex, open ? 1.8 : 1.3, COL, open ? 1 : 0.9);
            } else if (type === 'fenster_schiebe') {
                const ov = 0.08 * L, lane = Math.max(1, fo * 0.4);
                const P = s => at(H, n, s);
                const lw = Math.max(1.6, wallW * 0.45);
                frame();
                line(at(P(0), o, -lane), at(P(L / 2 + ov), o, -lane), lw);                 // fester Flügel am Anschlag-Ende
                if (open) {
                    line(at(P(0), o, lane), at(P(L / 2 + ov), o, lane), lw);               // beweglicher Flügel über dem festen
                } else {
                    line(at(P(L / 2 - ov), o, lane), at(P(L), o, lane), lw);               // beweglicher Flügel schließt die freie Hälfte
                    const a0 = at(P(L * 0.78), o, lane + 7), a1 = at(P(L * 0.3), o, lane + 7);
                    line(a0, a1, 1.2, COL, 0.45);                                           // Pfeil: Schieberichtung (blass)
                    const d = { x: -n.x, y: -n.y };
                    [-1, 1].forEach(sg => {
                        const cs = Math.cos(0.5 * sg), sn = Math.sin(0.5 * sg);
                        line(a1, [a1[0] - (d.x * cs - d.y * sn) * 5, a1[1] - (d.x * sn + d.y * cs) * 5], 1.2, COL, 0.45);
                    });
                }
            } else if (type === 'fenster_rund') {
                const r = Math.max(4, hw * k);
                line(at(A, g.p, fo), at(A, g.p, -fo), fw); line(at(B, g.p, fo), at(B, g.p, -fo), fw);   // Wandenden am Kreis
                c.save(); c.strokeStyle = COL; c.lineWidth = Math.max(2, wallW * 0.7);
                c.beginPath(); c.arc(C[0], C[1], r, 0, Math.PI * 2); c.stroke();
                c.lineWidth = 1; c.globalAlpha *= 0.6;
                c.beginPath(); c.arc(C[0], C[1], Math.max(2, r - 4), 0, Math.PI * 2); c.stroke();
                c.restore();
                const tip = at(H, o, L);
                if (open) line(H, tip, sash);
                else { line(H, tip, 1.2, COL, FAINT, DASH); dot(H); }
            } else if (type === 'dachfenster') {
                const dep = Math.max(8, 14 * k);
                const P3 = at(B, o, dep), P4 = at(A, o, dep);
                c.strokeStyle = COL; c.lineWidth = 2;
                c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.lineTo(P3[0], P3[1]); c.lineTo(P4[0], P4[1]); c.closePath();
                if (open) { c.save(); c.globalAlpha *= 0.28; c.fillStyle = COL; c.fill(); c.restore(); }
                c.stroke();
                c.save(); c.lineWidth = 1; c.globalAlpha *= 0.7;
                c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(P3[0], P3[1]); c.moveTo(B[0], B[1]); c.lineTo(P4[0], P4[1]); c.stroke();
                c.restore();
            } else {
                // Drehflügel (Fenster)
                const tip = at(H, o, L);
                frame();
                if (open) {
                    line(H, tip, sash);
                    arc(H, L, n, o, 0.5);
                } else {
                    line(A, B, Math.max(1, fw * 0.9));                                      // Glas
                    line(H, tip, 1.2, COL, FAINT, DASH);                                     // Öffnungsrichtung nur angedeutet
                    arc(H, L, n, o, FAINT);
                    dot(H);                                                                  // Anschlagseite
                }
            }

            // Rolladen (außen): Schließgrad 0 = komplett offen, 100 = komplett geschlossen, dazwischen halb offen
            if (it.hasRolladen) {
                const pos = LiveState.rolladen(it);
                const d = Math.max(6, 8 * k);
                const R0 = [A[0] - nxI * d, A[1] - nyI * d], R1 = [B[0] - nxI * d, B[1] - nyI * d];
                const lwS = Math.max(2.4, wallW * 0.65);
                if (pos >= 100) {
                    line(R0, R1, lwS, SHUTTER_COLOR);
                } else if (pos <= 0) {
                    line(R0, R1, 1.4, SHUTTER_COLOR, 0.4, [5, 3]);
                } else {
                    const mid = [R0[0] + (R1[0] - R0[0]) * pos / 100, R0[1] + (R1[1] - R0[1]) * pos / 100];
                    line(R0, mid, lwS, SHUTTER_COLOR);
                    line(mid, R1, 1.4, SHUTTER_COLOR, 0.4, [5, 3]);
                }
            }
            c.restore();
        },

        // Türen je Typ und Zustand (isOpen; fehlt der Wert: geschlossen), analog zum Editor:
        //   Drehflügel: geschlossen = Blatt in der Öffnung, Schwenkbereich blass; offen = Blatt 90° aufgeschwenkt + Schwelle
        //   Schiebe-/Falttür: offen = Blatt zur Seite geschoben; Garagentor: offen = Torblatt verschoben (transparent)
        //   Durchgang: ohne Zustand; Dachluke: offen = gestricheltes Quadrat ohne Kreuz
        _drawDoor(c, S, d, k, wallW) {
            const it = d.item, type = sid(it.type);
            const open = LiveState.isOpen(it);
            const col = (it.design && it.design.blatt && typeof it.design.blatt.color === 'string' && it.design.blatt.color) || '#ffffff';
            if (d.roof) {
                const s = S(d.cx, d.cy), half = Math.max(8, (d.width / 2) * k);
                c.save();
                c.strokeStyle = col; c.lineWidth = 2;
                if (open) c.setLineDash([4, 3]);
                c.strokeRect(s[0] - half, s[1] - half, half * 2, half * 2);
                c.setLineDash([]);
                if (!open) {
                    c.beginPath(); c.moveTo(s[0] - half, s[1] - half); c.lineTo(s[0] + half, s[1] + half);
                    c.moveTo(s[0] + half, s[1] - half); c.lineTo(s[0] - half, s[1] + half); c.stroke();
                }
                c.restore();
                return;
            }
            const hw = d.width / 2;
            const x1 = d.cx - d.tx * hw, y1 = d.cy - d.ty * hw, x2 = d.cx + d.tx * hw, y2 = d.cy + d.ty * hw;
            const A = S(x1, y1), B = S(x2, y2);
            const lw = Math.max(2, wallW * 0.6);
            const side = num(it.side) < 0 ? -1 : 1;
            const seg = (P, Q, w, alpha, dash) => {
                c.save(); c.strokeStyle = col; c.lineCap = 'round'; c.lineWidth = w; c.globalAlpha *= alpha;
                if (dash) c.setLineDash(dash);
                c.beginPath(); c.moveTo(P[0], P[1]); c.lineTo(Q[0], Q[1]); c.stroke(); c.restore();
            };

            // Drehflügel mit Scharnier
            if (DOOR_ARC_TYPES.has(type) && (it.hinge === 'start' || it.hinge === 'end')) {
                const hingeA = it.hinge === 'start';
                const H = hingeA ? A : B, O = hingeA ? B : A;
                const ex = O[0] - H[0], ey = O[1] - H[1], len = Math.hypot(ex, ey);
                if (len > 0) {
                    const tip = [H[0] + (-ey / len) * len * side, H[1] + (ex / len) * len * side];
                    const a0 = Math.atan2(ey, ex), a1 = Math.atan2(tip[1] - H[1], tip[0] - H[0]);
                    const arc = alpha => {
                        c.save(); c.strokeStyle = col; c.lineWidth = 1; c.globalAlpha *= alpha;
                        c.beginPath(); c.arc(H[0], H[1], len, a0, a1, side < 0); c.stroke(); c.restore();
                    };
                    if (open) {
                        seg(A, B, 1, 0.6);                 // Schwelle
                        seg(H, tip, lw, 1);                // aufgeschwenktes Blatt
                        arc(0.7);
                    } else {
                        seg(A, B, lw, 1);                  // Blatt in der Öffnung
                        seg(H, tip, 1, 0.3, [4, 3]);       // Schwenkbereich nur angedeutet
                        arc(0.3);
                    }
                }
                return;
            }

            // Durchgang: dauerhaft offen, ohne Zustand
            if (type === 'durchgang') { seg(A, B, lw, 1, [6, 5]); return; }

            const nx = -d.ty, ny = d.tx;
            const lerp = f => [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f];
            if (!open) {
                seg(A, B, lw, 1);
                if (type === 'schiebetuer' || type === 'garagentor' || type === 'falttuer') {
                    const o = wallW * 0.9;
                    seg([A[0] + nx * o, A[1] + ny * o], [B[0] + nx * o, B[1] + ny * o], 1.5, 1);
                }
                return;
            }
            seg(A, B, 1, 0.6);                             // Schwelle
            if (type === 'garagentor') {
                const o = 40 * k * side;                   // Torblatt: verschoben und transparent
                c.save(); c.strokeStyle = col; c.globalAlpha *= 0.28; c.lineWidth = Math.max(6, wallW * 3);
                c.beginPath(); c.moveTo(A[0] + nx * o, A[1] + ny * o); c.lineTo(B[0] + nx * o, B[1] + ny * o); c.stroke(); c.restore();
            } else if (type === 'schiebetuer' || type === 'falttuer') {
                const o = wallW * 1.8;                     // Blatt zur Seite geschoben (halbe Öffnung)
                seg([A[0] + nx * o, A[1] + ny * o], [lerp(0.5)[0] + nx * o, lerp(0.5)[1] + ny * o], lw, 1);
            } else {
                // Drehflügel ohne gesetztes Scharnier: Blatt um das Anfangsende aufgeschwenkt
                const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
                seg(A, [A[0] + nx * L * side, A[1] + ny * L * side], lw, 1);
            }
        },

        _message(c, w, h, P, title, sub) {
            c.fillStyle = P.text; c.textAlign = 'center'; c.textBaseline = 'middle';
            const cx = this._viewport().l + (w - this._viewport().l) / 2;
            c.font = '600 18px "Segoe UI", Arial, sans-serif'; c.fillText(title, cx, h / 2 - 12);
            c.fillStyle = P.dim; c.font = '14px "Segoe UI", Arial, sans-serif'; c.fillText(sub, cx, h / 2 + 14);
        },

        _glyph(mk) {
            return ({ light: 'L', dimmer: 'D', switch: 'S', heating: 'H', shutter: 'R', sensor: 'T' })[mk.mk] || 'G';
        },

        // ------------------------------------------------------------------
        // Eingaben (Maus, Touch, Tastatur)
        // ------------------------------------------------------------------
        _bindEvents() {
            const cv = this.canvas;
            cv.style.touchAction = 'none';

            cv.addEventListener('wheel', e => {
                e.preventDefault();
                const r = cv.getBoundingClientRect();
                this._zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
            }, { passive: false });

            cv.addEventListener('pointerdown', e => {
                try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
                this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
                this._anim = null;
                if (this._pointers.size === 1) this._drag = { sx: e.clientX, sy: e.clientY, cx: this.cam.x, cy: this.cam.y, moved: false };
                if (this._pointers.size === 2) { this._drag = null; this._pinch = this._pinchState(); }
            });

            cv.addEventListener('pointermove', e => {
                if (!this._pointers.has(e.pointerId)) return;
                this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
                if (this._pointers.size === 2 && this._pinch) {
                    const now = this._pinchState(), r = cv.getBoundingClientRect();
                    const k = clamp(this._pinch.k * (now.dist / this._pinch.dist), 0.02, 8), f = k / this.cam.k;
                    const mx = now.mx - r.left, my = now.my - r.top;
                    this.cam = { k: k, x: mx - (mx - this.cam.x) * f, y: my - (my - this.cam.y) * f };
                    this.draw();
                } else if (this._drag) {
                    const dx = e.clientX - this._drag.sx, dy = e.clientY - this._drag.sy;
                    if (Math.hypot(dx, dy) > 5) this._drag.moved = true;
                    if (this._drag.moved) { this.cam = { k: this.cam.k, x: this._drag.cx + dx, y: this._drag.cy + dy }; this.draw(); }
                }
            });

            const end = e => {
                if (!this._pointers.has(e.pointerId)) return;
                this._pointers.delete(e.pointerId);
                const drag = this._drag;
                if (this._pointers.size < 2) this._pinch = null;
                if (this._pointers.size === 0) {
                    this._drag = null;
                    if (e.type === 'pointerup' && drag && !drag.moved) {
                        const r = cv.getBoundingClientRect();
                        this._tap(e.clientX - r.left, e.clientY - r.top);
                    }
                } else if (this._pointers.size === 1) {
                    const p = this._pointers.values().next().value;
                    this._drag = { sx: p.x, sy: p.y, cx: this.cam.x, cy: this.cam.y, moved: true };
                }
            };
            cv.addEventListener('pointerup', end);
            cv.addEventListener('pointercancel', end);

            cv.addEventListener('dblclick', () => this._fit(true));

            document.addEventListener('keydown', e => { if (e.key === 'Escape') this.closePopup(); });
            global.addEventListener('resize', () => { this._resize(); this.draw(); });
            global.addEventListener('storage', e => {
                if (e.key === LS_LAST || (e.key && e.key.indexOf(LS_PREFIX) === 0)) this.refresh();
            });

            // Live-Zustände (z. B. Shelly): Ansicht und Info-Leiste aktualisieren
            LiveState.subscribe(() => { this.draw(); this._renderBottom(); });
            // Hinweise (smarthome.live.js): Kennzeichen und Info-Leiste nur bei echter Änderung des Bildes neu zeichnen; das offene Status-Popup folgt auch Text-Änderungen (Watt)
            document.addEventListener('smarthomelive:hints', ev => {
                if (!this.root || !this.root.isConnected) return;
                const draw = !(ev && ev.detail && ev.detail.draw === false);                      // ältere Live-Module senden kein detail → wie früher immer neu zeichnen
                try { if (draw) { this.draw(); this._renderBottom(); } if (this._popupMarker && this._popupTab === 'status') this._renderPopup(); } catch (err) { console.warn('[SmartHomeView] Hinweise', err); }
            });

            if (global.ResizeObserver && this.root) {
                this._ro = new ResizeObserver(() => { if (this._resize()) { if (!this._anim) this._fit(false); } });
                this._ro.observe(this.root);
            }

            const close = $('editor-close-btn');
            if (close) close.addEventListener('click', () => setTimeout(() => this.refresh(), 60));

            const pc = $('sh-popup-close');
            if (pc) pc.addEventListener('click', () => this.closePopup());
            const pop = $('smarthome-popup');
            if (pop) {
                pop.addEventListener('click', e => { if (e.target === pop) this.closePopup(); });
                pop.querySelectorAll('.sh-popup-tabs button[data-tab]').forEach(b => b.addEventListener('click', () => {
                    this._popupTab = b.getAttribute('data-tab'); this._renderPopup();
                }));
            }
        },

        _pinchState() {
            const pts = Array.from(this._pointers.values());
            const a = pts[0], b = pts[1];
            return { dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, k: this.cam.k };
        },

        _tap(sx, sy) {
            const m = this.model;
            if (!m) return;
            const cam = this.cam;
            const wx = (sx - cam.x) / cam.k, wy = (sy - cam.y) / cam.k;

            // 1) Geräte / Container
            for (let i = m.markers.length - 1; i >= 0; i--) {
                const mk = m.markers[i], room = m.byRoom[mk.roomId];
                if (!room || room.floorId !== this.activeFloor) continue;
                if (Math.hypot(mk.x * cam.k + cam.x - sx, mk.y * cam.k + cam.y - sy) <= Math.max(16, (mk.w * cam.k) / 2 + 4)) { this.openMarkerPopup(mk); return; }
            }
            const rooms = this._floorRooms();

            // 2) Türen mit Verbindung zu einem anderen Raum
            for (const r of rooms) {
                for (const d of r.doors) {
                    const target = sid(d.item.connectsToRoom);
                    if (!target || !m.byRoom[target]) continue;
                    if (Math.hypot(d.cx * cam.k + cam.x - sx, d.cy * cam.k + cam.y - sy) <= Math.max(14, (d.width / 2) * cam.k)) { this.setRoom(target); return; }
                }
            }
            // 2b) Möbel / Elektrogeräte / Gartenelemente -> zugehöriger Raum
            for (let i = rooms.length - 1; i >= 0; i--) {
                const r = rooms[i];
                for (let j = r.scenery.length - 1; j >= 0; j--) {
                    const o = r.scenery[j], a = -(o.rot || 0) * Math.PI / 180;
                    const dx = wx - o.x, dy = wy - o.y;
                    const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
                    if (Math.abs(lx) <= Math.max(o.w, 14) / 2 && Math.abs(ly) <= Math.max(o.h, 14) / 2) { this.setRoom(r.id); return; }
                }
            }
            // 3) Räume
            for (let i = rooms.length - 1; i >= 0; i--) {
                const r = rooms[i];
                if (r.closed && r.pts.length >= 3 && this._inside(wx, wy, r.pts)) { this.setRoom(r.id); return; }
            }
            // 4) Hintergrund → Gesamtansicht der Etage
            if (this.activeRoom) this.showFloor();
        },

        _inside(x, y, p) { return pointInPoly(x, y, p); },

        // ------------------------------------------------------------------
        // Oberfläche: Seitenleiste, Werkzeugleiste, Info-Leiste
        // ------------------------------------------------------------------
        // Kompatibilität zur Kiosk-Seite (window.addEventListener('resize', () => SmartHomeView.resize())).
        // Darf auch VOR init() oder bei verstecktem Panel aufgerufen werden.
        resize() {
            if (!this.canvas || !this.root) return;
            if (!this._resize()) return;
            if (!this._anim) this._fit(false); else this.draw();
        },

        canOpenEditor() { return (typeof this.onOpenEditor === 'function' || !!$('btnOpenEditor') || !!this.editorUrl) && userCan('smarthome', 'editor'); },

        // Rechte (Benutzerverwaltung kiosk.users.js): sichtbare Etagen/Räume bei eingeschränkter Seitenleiste
        _acl() { const U = global.KioskUsers; return U && typeof U.allowFor === 'function' ? U.allowFor(this.projectId) : null; },
        _roomOk(id) { const a = this._acl(); return !a || a.rooms.has(sid(id)); },
        _floorOk(id) {
            const a = this._acl(), m = this.model;
            if (!a || a.empty) return true;
            return a.floors.has(sid(id)) || (!!m && m.rooms.some(r => r.floorId === sid(id) && a.rooms.has(r.id)));
        },
        // nach Rechte-Änderung: Auswahl auf Erlaubtes zurückführen
        _enforceAcl() {
            const m = this.model; if (!m) return false;
            let changed = false;
            if (this.activeFloor && !this._floorOk(this.activeFloor)) { const f = m.floors.find(x => this._floorOk(x.id)); this.activeFloor = f ? f.id : this.activeFloor; this.activeRoom = null; changed = true; }
            if (this.activeRoom && !this._roomOk(this.activeRoom)) { this.activeRoom = null; changed = true; }
            return changed;
        },

        // Editor öffnen: 1) eigener Hook, 2) Editor-Seite (Knopf #btnOpenEditor), 3) editorUrl (z. B. im Kiosk)
        openEditor() {
            if (typeof this.onOpenEditor === 'function') { this.onOpenEditor(this); return; }
            const ob = $('btnOpenEditor');
            if (ob) { ob.click(); return; }
            if (this.editorUrl) global.location.href = this.editorUrl;
        },

        _hideLegacyChrome() {
            const gh = $('sh-group-header'), mm = $('smarthome-minimap');
            if (gh) gh.style.display = 'none';
            if (mm) mm.style.display = 'none';
        },

        _buildChrome() {
            if (!this._toolbar || !this._toolbar.isConnected) {
                this._toolbar = make('div'); this._toolbar.id = 'shv-toolbar'; this.root.appendChild(this._toolbar);
            }
            if (!this._bottom || !this._bottom.isConnected) {
                this._bottom = make('div'); this._bottom.id = 'shv-bottom'; this.root.appendChild(this._bottom);
            }
        },

        // Linke Seitenleiste – Aufbau und Gestaltung wie im Editor (Klassen floor-group/floor-header/room-entry aus smarthome.css):
        // Pfeil klappt die Etage auf/zu (wird je Projekt gemerkt), Etagenname zeigt die ganze Etage, Raum wählt den Raum.
        _uiState() {
            try { const all = JSON.parse(global.localStorage.getItem(LS_VIEW_UI) || '{}'); return isObj(all) ? all : {}; } catch (e) { return {}; }
        },
        _floorOpen(fid) {
            const st = this._uiState(), p = st[this.projectId], o = p && p.open;
            if (o && Object.prototype.hasOwnProperty.call(o, fid)) return !!o[fid];
            return fid === this.activeFloor;                                                    // Standard: die aktive Etage ist aufgeklappt
        },
        _setFloorOpen(fid, open) {
            const st = this._uiState(); if (!isObj(st[this.projectId])) st[this.projectId] = {};
            const p = st[this.projectId]; if (!isObj(p.open)) p.open = {};
            p.open[fid] = !!open;
            try { global.localStorage.setItem(LS_VIEW_UI, JSON.stringify(st)); } catch (e) { /* ignore */ }
        },

        _renderSidebar() {
            const box = $('sh-floor-list');
            if (!box) return;
            box.replaceChildren();
            box.classList.add('shv-side');
            const m = this.model;
            const projects = listProjects();

            if (projects.length > 1 && userCan('smarthome', 'project')) {
                const sel = make('select', 'shv-project');
                sel.setAttribute('aria-label', 'Projekt wählen');
                projects.forEach(p => {
                    const o = make('option', '', p.name); o.value = p.id;
                    if (p.id === this.projectId) o.selected = true;
                    sel.appendChild(o);
                });
                sel.addEventListener('change', () => {
                    try { global.localStorage.setItem(LS_LAST, sel.value); } catch (e) { /* ignore */ }
                    this.activeFloor = null; this.activeRoom = null;
                    this.refresh();
                });
                box.appendChild(sel);
            } else {
                const ph = make('div', 'floor-header project-header'), pl = make('div', 'floor-left');
                pl.appendChild(make('span', 'floor-name', m ? m.name : 'SmartHome'));
                ph.appendChild(pl); box.appendChild(ph);
            }

            const list = make('div', 'shv-loc');
            box.appendChild(list);
            if (!m) { list.appendChild(make('p', 'shv-note', 'Noch kein gespeichertes Editor-Projekt. Über „Editor öffnen“ ein Projekt anlegen.')); return; }
            if (!m.floors.length) { list.appendChild(make('p', 'shv-note', 'Dieses Projekt hat noch keine Etagen.')); return; }

            const floors = m.floors.filter(f => this._floorOk(f.id));
            if (!floors.length) { list.appendChild(make('p', 'shv-note', 'Für diesen Benutzer sind in diesem Projekt keine Etagen freigegeben.')); return; }
            floors.forEach(f => {
                const rooms = this._roomsOf(f.id).filter(r => this._roomOk(r.id));
                const open = this._floorOpen(f.id);
                const group = make('div', 'floor-group' + (open ? ' open' : ''));
                group.dataset.floorId = f.id;
                const head = make('div', 'floor-header' + (f.id === this.activeFloor ? ' active-floor' : ''));
                const left = make('div', 'floor-left');
                const arrow = make('span', 'floor-arrow');
                arrow.title = 'Etage auf-/zuklappen'; arrow.setAttribute('role', 'button'); arrow.setAttribute('aria-label', 'Etage ' + f.name + (open ? ' zuklappen' : ' aufklappen'));
                arrow.setAttribute('aria-expanded', open ? 'true' : 'false'); arrow.tabIndex = 0;
                if (!rooms.length) arrow.style.visibility = 'hidden';
                const name = make('span', 'floor-name', f.name);
                name.title = 'Gesamte Etage anzeigen'; name.setAttribute('role', 'button'); name.tabIndex = 0;
                left.appendChild(arrow); left.appendChild(name); head.appendChild(left);
                const toggle = () => { this._setFloorOpen(f.id, !this._floorOpen(f.id)); this._renderSidebar(); };
                const pick = () => {
                    this._setFloorOpen(f.id, true);
                    if (f.id === this.activeFloor && this.activeRoom) this.showFloor(); else this.setActiveFloor(f.id);
                    this._renderSidebar();
                };
                head.addEventListener('click', ev => { if (ev.target.closest('.floor-arrow')) toggle(); else pick(); });
                [arrow, name].forEach(el => el.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); if (el === arrow) toggle(); else pick(); } }));
                const rl = make('div', 'room-list');
                rooms.forEach(r => {
                    const re = make('div', 'room-entry' + (r.id === this.activeRoom ? ' active-room' : ''));
                    re.dataset.roomId = r.id; re.setAttribute('role', 'button'); re.tabIndex = 0;
                    re.appendChild(make('span', 'room-name', r.name));
                    re.addEventListener('click', () => this.setRoom(r.id));
                    re.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); this.setRoom(r.id); } });
                    rl.appendChild(re);
                });
                group.appendChild(head); group.appendChild(rl);
                list.appendChild(group);
            });
        },

        // Räume einer Etage in der Reihenfolge der Etage (wie _floorRooms, aber für jede Etage)
        _roomsOf(fid) {
            const m = this.model; if (!m) return [];
            const keep = this.activeFloor; this.activeFloor = fid;
            try { return this._floorRooms(); } finally { this.activeFloor = keep; }
        },

        _renderToolbar() {
            const bar = this._toolbar;
            if (!bar) return;
            bar.replaceChildren();
            const m = this.model;
            const floor = m && m.floors.find(f => f.id === this.activeFloor);
            const room = m && this.activeRoom ? m.byRoom[this.activeRoom] : null;

            // Pfad Projekt › Etage › Raum – Schrift und Trenner wie im Editor (#editor-breadcrumb, .breadcrumb-sep)
            const crumb = make('div', 'shv-crumb');
            crumb.appendChild(make('span', 'shv-crumb-proj', m ? m.name : 'SmartHome'));
            if (floor) {
                crumb.appendChild(make('span', 'breadcrumb-sep', '›'));
                const fe = make('span', room ? 'clickable' : '', floor.name);
                if (room) { fe.title = 'Gesamte Etage anzeigen'; fe.addEventListener('click', () => this.showFloor()); }
                crumb.appendChild(fe);
            }
            if (room) { crumb.appendChild(make('span', 'breadcrumb-sep', '›')); crumb.appendChild(make('span', '', room.name)); }
            bar.appendChild(crumb);
            bar.classList.toggle('shv-nocontrols', !userCan('smarthome', 'controls'));
            // Anmeldeknopf: im Kiosk sitzt er im Fensterkopf, auf der eigenständigen Seite hier links vor dem Pfad
            const U = global.KioskUsers;
            if (U && typeof U.mountChip === 'function' && U.active() && !inFrame()) U.mountChip(bar, { inline: true, before: crumb, admin: { modules: ['smarthome'] } });

            const btn = (label, title, fn) => {
                const b = make('button', '', label); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title);
                b.addEventListener('click', fn); bar.appendChild(b);
            };
            btn('Gesamt', 'Gesamtansicht der Etage', () => this.showFloor());
            btn('−', 'Verkleinern', () => this._zoomAt(0.8, this.canvas.clientWidth / 2, this.canvas.clientHeight / 2));
            btn('+', 'Vergrößern', () => this._zoomAt(1.25, this.canvas.clientWidth / 2, this.canvas.clientHeight / 2));
            btn('Aktualisieren', 'Projektdaten neu laden', () => this.refresh());

            // Sonderrolle: "Editor öffnen" – abgesetzt und grün getönt, sonst gleicher Stil. Er ersetzt den losen Knopf #btnOpenEditor.
            if (this.canOpenEditor()) {
                bar.appendChild(make('span', 'shv-sep'));
                const eb = make('button', 'shv-editor', 'Editor öffnen');
                eb.type = 'button'; eb.title = 'Editor öffnen'; eb.setAttribute('aria-label', 'Editor öffnen');
                eb.addEventListener('click', () => this.openEditor());
                bar.appendChild(eb);
                const ob = $('btnOpenEditor');
                if (ob) ob.style.display = 'none';
            }
        },

        _renderBottom() {
            const bar = this._bottom;
            if (!bar) return;
            bar.replaceChildren();
            const m = this.model;
            const room = m && this.activeRoom ? m.byRoom[this.activeRoom] : null;
            bar.style.display = room ? 'flex' : 'none';
            if (!room) return;

            const area = room.areaM2 > 0 ? '≈ ' + room.areaM2.toFixed(1).replace('.', ',') + ' m²' : 'Fläche unbekannt';
            const devs = m.markers.filter(x => x.roomId === room.id).length;
            let info = room.name + ' · ' + area + ' · ' + room.doors.length + ' Tür(en) · ' + room.windows.length + ' Fenster · ' + devs + ' Smart-Container';
            // aktuelle Zustände (nur wenn etwas an/offen ist)
            const st = roomStates(room), parts = [];
            if (st.devicesOn) parts.push(st.devicesOn + ' ' + (st.devicesOn === 1 ? 'Gerät' : 'Geräte') + ' an');
            if (st.windowsOpen) parts.push(st.windowsOpen + ' Fenster offen');
            if (st.doorsOpen) parts.push(st.doorsOpen + ' ' + (st.doorsOpen === 1 ? 'Tür' : 'Türen') + ' offen');
            if (st.shuttersClosed) parts.push(st.shuttersClosed + ' Rolladen geschlossen');
            if (st.shuttersHalf) parts.push(st.shuttersHalf + ' Rolladen halb offen');
            let nBad = 0, nUpd = 0; m.markers.forEach(x => { if (x.roomId !== room.id) return; const hh = Hint.get(x.id); if (hh && hh.status === 'unreachable') nBad++; else if (hh && hh.status === 'updating') nUpd++; });
            if (nBad) parts.push('⚠ ' + nBad + ' Shelly nicht erreichbar');
            if (nUpd) parts.push('⬆ ' + nUpd + ' Shelly aktualisiert');
            if (parts.length) info += ' · ' + parts.join(', ');
            bar.appendChild(make('span', 'shv-info', info));

            const near = {};
            room.doors.forEach(d => { const t = sid(d.item.connectsToRoom); if (t && m.byRoom[t]) near[t] = true; });
            m.rooms.forEach(r => { if (r.id !== room.id && r.doors.some(d => sid(d.item.connectsToRoom) === room.id)) near[r.id] = true; });
            const ids = Object.keys(near).filter(id => this._roomOk(id));
            if (ids.length) {
                bar.appendChild(make('span', 'shv-near', 'Angrenzend:'));
                ids.forEach(id => {
                    const b = make('button', '', m.byRoom[id].name); b.type = 'button';
                    b.addEventListener('click', () => this.setRoom(id));
                    bar.appendChild(b);
                });
            }
        },

        // ------------------------------------------------------------------
        // Geräte-Popup (Vorschau-Modus)
        // ------------------------------------------------------------------
        _previewState() {
            if (!this._preview) {
                try { this._preview = JSON.parse(storageGet(LS_STATE) || '{}') || {}; } catch (e) { this._preview = {}; }
            }
            return this._preview;
        },

        _savePreview() {
            try { global.localStorage.setItem(LS_STATE, JSON.stringify(this._previewState())); } catch (e) { /* ignore */ }
        },

        _isOn(mk) {
            const h = Hint.get(mk.id);
            if (h && h.status === 'noaccess') return false;                                      // Raum nicht freigegeben: neutral
            if (h && h.status === 'ok' && typeof h.on === 'boolean') return h.on;                // Live-Zustand vom Gerät
            const p = this._previewState()[mk.id];
            if (p && typeof p.on === 'boolean') return p.on;
            return !!(mk.state.on || mk.state.isOn || mk.state.ison);
        },

        _canSwitch(mk) { return ['light', 'dimmer', 'switch'].indexOf(mk.mk) >= 0 || mk.caps.indexOf('switch') >= 0; },
        _canDim(mk) { return mk.mk === 'dimmer' || mk.caps.indexOf('dimming') >= 0; },

        openMarkerPopup(mk) {
            this._popupMarker = mk; this._popupTab = 'status';
            const pop = $('smarthome-popup');
            if (!pop) return;
            pop.classList.remove('hidden');
            this._renderPopup();
        },

        closePopup() {
            this._popupMarker = null;
            const pop = $('smarthome-popup');
            if (pop) pop.classList.add('hidden');
        },

        _renderPopup() {
            const mk = this._popupMarker, body = $('sh-popup-body'), title = $('sh-popup-title');
            if (!mk || !body) return;
            if (title) title.textContent = mk.name;
            const pop = $('smarthome-popup');
            pop.querySelectorAll('.sh-popup-tabs button[data-tab]').forEach(b => b.classList.toggle('active', b.getAttribute('data-tab') === this._popupTab));
            body.replaceChildren();
            const row = (a, b, cls) => { const r = make('div', 'shv-row'); r.appendChild(make('span', '', a)); r.appendChild(make('strong', cls || '', b)); body.appendChild(r); };
            const room = this.model && this.model.byRoom[mk.roomId];

            if (this._popupTab === 'status') {
                row('Name', mk.name);
                row('Art', mk.kind === 'container' ? 'Smart-Device-Container' : 'Gerät');
                row('Typ', mk.type || '—');
                row('Raum', room ? room.name : '—');
                const hint = Hint.get(mk.id);
                if (hint && hint.status !== 'noaccess') {                                         // Container mit Shelly: Live-Zustand und Verbindungshinweise
                    const saved = this._canSwitch(mk) ? (this._isOn(mk) ? 'An' : 'Aus') + ' (gespeichert)' : '—';
                    if (hint.status === 'ok') row('Zustand', hint.stateText || '—', hint.on === true ? 'shv-on' : '');
                    else if (hint.status === 'unreachable' || hint.status === 'updating') row('Zustand', 'unbekannt', 'shv-warn');
                    else row('Zustand', saved);
                    row('Verbindung', hint.text || '—', hint.status === 'unreachable' ? 'shv-bad' : (hint.status === 'updating' ? 'shv-upd' : (hint.status === 'ok' ? 'shv-on' : '')));
                    (hint.devices || []).forEach(d => row('Gerät', d.name + (d.channel !== null && d.channel !== undefined ? ' · Kanal ' + (d.channel + 1) : '')));
                    if (hint.note) row('Hinweis', hint.note, 'shv-warn');
                    body.appendChild(make('p', 'shv-note', hint.status === 'ok' ? 'Live-Zustand direkt vom Gerät.' : 'Es wird der gespeicherte Zustand angezeigt (Vorschau-Modus).'));
                } else {
                    if (this._canSwitch(mk)) row('Zustand', this._isOn(mk) ? 'An' : 'Aus');
                    body.appendChild(make('p', 'shv-note', 'Vorschau-Modus: Es besteht noch keine Verbindung zur Hardware.'));
                }
            } else if (this._popupTab === 'actions') {
                if (!userCan('smarthome', 'devices')) { body.appendChild(make('p', 'shv-note', 'Geräte schalten ist für den aktuellen Benutzer nicht freigegeben. Bitte oben im Fensterkopf anmelden.')); return; }
                if (!this._canSwitch(mk)) { body.appendChild(make('p', 'shv-note', 'Für diesen Typ sind noch keine Aktionen vorgesehen.')); return; }
                const on = this._isOn(mk);
                const b = make('button', 'shv-action', on ? 'Ausschalten' : 'Einschalten'); b.type = 'button';
                b.addEventListener('click', () => this._setMarkerState(mk, { on: !on }));
                body.appendChild(b);
                if (this._canDim(mk)) {
                    const p = this._previewState()[mk.id] || {};
                    const lab = make('label', 'shv-slider', 'Helligkeit: ' + (num(p.brightness) >= 0 ? p.brightness : 100) + ' %');
                    const rg = make('input'); rg.type = 'range'; rg.min = '0'; rg.max = '100'; rg.value = String(num(p.brightness) >= 0 ? p.brightness : 100);
                    rg.addEventListener('change', () => this._setMarkerState(mk, { brightness: parseInt(rg.value, 10), on: parseInt(rg.value, 10) > 0 }));
                    lab.appendChild(rg); body.appendChild(lab);
                }
                body.appendChild(make('p', 'shv-note', 'Vorschau-Modus: Der Zustand wird nur in dieser Ansicht gespeichert.'));
            } else if (this._popupTab === 'history') {
                body.appendChild(make('p', 'shv-note', 'Noch keine Historie vorhanden.'));
            } else {
                if (mk.bindings.length) {
                    mk.bindings.forEach(bd => { const did = sid(bd && bd.deviceId), SHL = window.SmartHomeShelly, nm = SHL && typeof SHL.displayNameById === 'function' ? SHL.displayNameById(did) : ''; row('Gerät ' + (bd && bd.role ? '(' + sid(bd.role) + ')' : ''), (nm ? nm + ' (' + did + ')' : did) + (bd && bd.channel !== undefined && bd.channel !== null ? ' · Kanal ' + (Number(bd.channel) + 1) : '')); });   // Name aus dem Geräte-Inventar (smarthome.shelly.js); Kanal ab 1 gezählt wie dort
                } else if (mk.deviceId || mk.model) {
                    row('Gerät', mk.deviceId || '—'); row('Modell', mk.model || '—');
                } else body.appendChild(make('p', 'shv-note', 'Diesem Eintrag ist noch kein physisches Gerät zugeordnet.'));
            }
        },

        _setMarkerState(mk, patch) {
            const apply = () => {
                const st = this._previewState();
                st[mk.id] = Object.assign({}, st[mk.id], patch);
                this._savePreview(); this.draw(); this._renderPopup();
            };
            const ad = this.deviceAdapter;
            if (ad && typeof ad.setState === 'function') {
                Promise.resolve(ad.setState(mk, patch)).then(apply).catch(err => {
                    console.warn('[SmartHomeView] Gerätesteuerung fehlgeschlagen', err);
                    const body = $('sh-popup-body');
                    if (body) body.appendChild(make('p', 'shv-note', 'Steuerung fehlgeschlagen.'));
                });
            } else apply();
        },

        // ------------------------------------------------------------------
        _installStyles() {
            if ($('shv-style')) return;
            const s = document.createElement('style');
            s.id = 'shv-style';
            s.textContent = [
                '#smarthome-root.shv-fixed{position:fixed;top:0;left:0;right:0;bottom:0;width:auto;height:auto;z-index:10}',
                'body:not(.editor-mode) #editor-sidebar-left{display:none!important}',
                /* Linke Seitenleiste wie im Editor (#editor-sidebar-left / #editor-location-list); Etagen und Räume nutzen dessen Klassen */
                '#sh-floor-list.shv-side{box-sizing:border-box;width:calc(var(--sidebar-left-width,220px) + 24px);padding:12px;overflow-y:auto;background:rgba(0,0,0,.35);border-right:1px solid rgba(255,255,255,.08);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);font-family:"Consolas","Courier New",monospace}',
                '#sh-floor-list .shv-loc{color:#fff;padding:10px;font-size:15px}',
                '#sh-floor-list .project-header{margin-top:0;cursor:default}',
                '#sh-floor-list .floor-header{user-select:none;min-height:52px;box-sizing:border-box}',                                      /* Höhe wie im Editor (dort mit ⋮-Menü) */
                '#sh-floor-list .floor-arrow{cursor:pointer;width:16px;text-align:center}',
                '#sh-floor-list .floor-name{cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
                '#sh-floor-list .floor-left{min-width:0}',
                '#sh-floor-list .floor-arrow:focus-visible,#sh-floor-list .floor-name:focus-visible,#sh-floor-list .room-entry:focus-visible{outline:2px solid rgba(255,120,120,.8);outline-offset:2px}',
                '#sh-floor-list select.shv-project{width:100%;box-sizing:border-box;margin:0;padding:10px;background:rgba(255,255,255,.08);color:#fff;border:1px solid rgba(255,255,255,.15);border-radius:6px;font:bold 15px "Consolas","Courier New",monospace;cursor:pointer}',
                '#sh-floor-list select.shv-project option{background:#1c1c1c;color:#fff}',
                '#smarthome-root #hlp-viewdock{padding:0 12px}#smarthome-root.shv-narrow #hlp-viewdock{padding:0 8px}',                      /* Hilfe-Knopf bündig mit den Etagen */
                '#sh-floor-list .shv-note,#sh-popup-body .shv-note{color:#C8C8C8;font-size:13px;line-height:1.4;margin:10px 6px}',
                '#sh-popup-body .shv-row strong.shv-on{color:#3ddc84}#sh-popup-body .shv-row strong.shv-warn{color:#ffb84d}#sh-popup-body .shv-row strong.shv-bad{color:#ff8a3d}#sh-popup-body .shv-row strong.shv-upd{color:#6fb1ff}',
                '#shv-toolbar{position:absolute;z-index:35;top:10px;left:var(--shv-left,176px);right:12px;display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;min-height:38px;box-sizing:border-box;padding:4px 10px;border-radius:10px;background:rgba(0,0,0,.55);backdrop-filter:blur(6px);color:#fff;font-family:"Segoe UI",Roboto,Arial,sans-serif;font-size:14px}',
                /* Pfad wie #editor-breadcrumb in der Editor-Titelleiste */
                '#shv-toolbar .shv-crumb{margin-right:auto;flex:1 1 90px;display:flex;gap:6px;align-items:center;overflow:hidden;white-space:nowrap;min-width:0;font-family:"Consolas","Courier New",monospace;font-size:18px;color:#fff}',
                '#shv-toolbar .shv-crumb > span{overflow:hidden;text-overflow:ellipsis}',
                '#shv-toolbar .shv-crumb .breadcrumb-sep{opacity:.5;margin:0 4px;flex:none}',
                '#shv-toolbar .shv-crumb .clickable{cursor:pointer;transition:opacity .15s ease}',
                '#shv-toolbar .shv-crumb .clickable:hover{opacity:.7}',
                /* Recht "Knöpfe und Regler": ohne Recht bleiben nur Pfad, Anmeldung und "Editor öffnen" */
                '#shv-toolbar.shv-nocontrols > button:not(.shv-editor):not(.ku-chip),#shv-toolbar.shv-nocontrols #shv-3d-ctrl,#shv-toolbar.shv-nocontrols .t3d-ctrl{display:none!important}',
                '#shv-toolbar button,#shv-bottom button{border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.12);color:#fff;border-radius:7px;padding:6px 11px;cursor:pointer;font:inherit;min-height:32px}',
                '#shv-toolbar button:hover,#shv-bottom button:hover{background:rgba(255,255,255,.25)}',
                '#shv-bottom{position:absolute;z-index:35;left:var(--shv-left,176px);right:12px;bottom:12px;display:none;gap:8px;align-items:center;flex-wrap:wrap;box-sizing:border-box;padding:6px 12px;border-radius:10px;background:rgba(0,0,0,.55);backdrop-filter:blur(6px);color:#fff;font-family:"Segoe UI",Roboto,Arial,sans-serif;font-size:13px}',
                '#shv-bottom .shv-near{opacity:.7;margin-left:10px}',
                '#smarthome-canvas{cursor:grab;touch-action:none}',
                '#sh-popup-body .shv-row{display:flex;justify-content:space-between;gap:12px;padding:8px 2px;border-bottom:1px solid rgba(255,255,255,.1)}',
                '#sh-popup-body .shv-row span{color:#C8C8C8}',
                '#sh-popup-body .shv-action{margin:14px 0 6px;padding:11px 18px;border:0;border-radius:8px;background:#FFB86C;color:#1b1b1b;font-family:inherit;font-weight:600;font-size:15px;cursor:pointer}',
                '#sh-popup-body .shv-slider{display:block;margin:14px 2px;color:#fff}',
                '#sh-popup-body .shv-slider input{display:block;width:100%;margin-top:8px}',
                '.sh-popup-tabs button.active{background:rgba(255,184,108,.3)}',
                '#shv-toolbar button{flex:none;white-space:nowrap}',
                '#shv-toolbar .shv-sep{flex:none;width:1px;align-self:stretch;margin:4px 4px 4px 6px;background:rgba(255,255,255,.22)}',
                '#shv-toolbar button.shv-editor{background:rgba(39,174,96,.22);border-color:rgba(46,204,113,.65);color:#d9ffe8;font-weight:600;letter-spacing:.2px}',
                '#shv-toolbar button.shv-editor:hover{background:rgba(39,174,96,.42)}',
                '#shv-toolbar,#shv-bottom,#sh-floor-list{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:manipulation}',
                '#smarthome-root.shv-narrow #shv-toolbar,#smarthome-root.shv-narrow #shv-bottom{right:8px}',
                '#smarthome-root.shv-narrow #sh-floor-list.shv-side{width:170px;padding:8px}',
                '#smarthome-root.shv-narrow #sh-floor-list .shv-loc{padding:6px 4px;font-size:14px}',
                '#smarthome-root.shv-narrow #shv-toolbar .shv-crumb{font-size:15px}',
                '@media(pointer:coarse){#shv-toolbar button,#shv-bottom button{min-height:44px;min-width:44px;padding:8px 14px}#sh-floor-list .room-entry,#sh-floor-list .floor-header{min-height:44px}#sh-floor-list .shv-project{min-height:44px}#sh-floor-list .floor-arrow{width:28px;padding:8px 0}}'
            ].join('\n');
            document.head.appendChild(s);
        }
    };

    // An-/Abmeldung oder geänderte Rechte (kiosk.users.js): Seitenleiste, Knöpfe und Gerätefenster sofort anpassen
    document.addEventListener('kioskusers:change', () => {
        if (!View.root || !View.root.isConnected) return;
        try {
            if (View._enforceAcl()) { View.refresh(); return; }
            View._renderSidebar(); View._renderToolbar(); View._renderBottom();
            if (View._popupMarker) View._renderPopup();
        } catch (e) { console.warn('[SmartHomeView] Rechte', e); }
    });

    global.SmartHomeView = View;
})(window);
