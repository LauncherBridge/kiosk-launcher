/* ============================================================================
 * smarthome.floors.js  –  Etagen und Treppen-Verbindungen (Zusatzmodul, Version 1.0.1)
 *
 * Einbindung: genau EINE Zeile in index.html, als LETZTE Modul-Zeile (nach smarthome.openings.js):
 *     <script src="smarthome.floors.js"></script>
 * Es werden keine bestehenden Dateien verändert; das Modul hängt sich zur Laufzeit ein. Ohne die Zeile ist alles wie bisher.
 *
 * 1) Geschoss je Etage
 *    floor.level   = Geschoss (… −1 = Untergeschoss/Keller, 0 = Erdgeschoss, 1 = 1. Obergeschoss …)
 *    floor.heightCm = Geschosshöhe (Fußboden bis Fußboden, Standard 265 cm)
 *    floor.slabCm   = Deckenstärke inkl. Bodenaufbau (Standard 25 cm)
 *    Etagen ohne Geschoss bekommen beim Laden eines zugewiesen (Reihenfolge wie bisher; „Keller/UG“ im Namen → unter dem EG).
 *    Die linke Seitenleiste zeigt die Etagen nach Geschoss (oben = oberstes Geschoss) mit Kürzel (UG, EG, 1. OG …).
 *    Etagen-Menü ⋮ → „Geschoss & Höhe …“: Name, Geschoss (belegtes Geschoss wird getauscht), Höhe, Deckenstärke.
 *    Hinweis: Vorher bestimmte die Reihenfolge der Einträge die Etagen-Reihenfolge. Bei Etagen mit Zahlen-Kennung (1, 2, 3 …)
 *    sortiert JavaScript diese Einträge aber immer aufsteigend – „Reihenfolge ändern“ blieb dort wirkungslos. Jetzt gilt das Geschoss.
 *
 * 2) Treppen verbinden Etagen (wie verbundene Türen: EIN Bauteil, auf zwei Etagen zu sehen)
 *    Kontextmenü einer Treppe → ⇅ „Etagen-Verbindung“:
 *      - „Etage darüber anlegen und verbinden“ bzw. „Mit … verbinden“ (nach unten genauso).
 *        Die neue Etage übernimmt die Koordinaten: Das Gegenstück liegt genau über/unter der Treppe. Liegt dort noch kein Raum,
 *        wird einer mit dem Umriss des Treppenraums angelegt (danach frei änderbar).
 *      - Gegenstück: Treppe nach oben ⇄ Treppe nach unten (Deckenöffnung mit Geländer) auf der Nachbaretage.
 *      - „Hinwechseln“ springt auf die andere Etage und markiert das Gegenstück. „Lösen“ trennt die Verbindung.
 *    Verbindung über feste Kennung (el.flUp / el.flDown), nicht über die Lage: Verschieben trennt nichts.
 *    Abgleich bei jedem Speichern: Lage, Drehung, Größe, Form (Ecke, Schenkel, Wendelung), Bauweise, Stufen, Farbe und Höhe
 *    sind auf beiden Etagen gleich – geändert werden darf auf jeder Seite. Höhe = Geschosshöhe der unteren Etage,
 *    Deckenstärke der Öffnung = Deckenstärke der oberen Etage. Wird eine Seite gelöscht, fragt das Modul nach dem Gegenstück.
 *    Laufrichtung: Eine Treppe „nach unten“ beginnt oben am Antritt; das Gegenstück wird dafür gedreht (gerade Treppe 180°,
 *    Treppe mit Ecke 90° mit gespiegelter Ecke), damit die Stufen exakt übereinander liegen. Bei „nach oben UND unten“
 *    liegt der Lauf nach unten bereits unter dem oberen Lauf – das Gegenstück darunter hat dieselbe Lage.
 * 1.0.1: Knopf ⇅ erschien doppelt, wenn ein anderes Modul (z. B. 3D) das Kontextmenü später erneut umhüllt hat. Jetzt nur einmal.
 *
 * API: SmartHomeFloors.version · levelOf(floor) · sortedFloors() · openFloorDialog(id) · openLinkPanel(index) · sync()
 * ========================================================================== */
(function (global) {
    'use strict';
    if (global.SmartHomeFloors) return;
    const VERSION = '1.0.1';
    const CFG = { heightCm: 265, slabCm: 25, topFirst: true };
    const doc = global.document;
    const $ = id => doc.getElementById(id);
    const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
    const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const safe = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch (e) { return fb; } };
    const P = () => safe(() => (typeof project !== 'undefined' && project && project.floors) ? project : null, null);
    const RDg = () => safe(() => (typeof RoomDesigner !== 'undefined' ? RoomDesigner : null), null);
    const aRoom = () => safe(() => activeRoomId, null);
    const aFloor = () => safe(() => activeFloorId, null);
    const STAIRS = { treppe: 1, treppe_ecke: 1 };
    const isStair = e => isObj(e) && !!STAIRS[e.type];
    const LOG = [];
    const note = (k, m) => { LOG.push(k + ': ' + String(m).slice(0, 200)); if (LOG.length > 20) LOG.shift(); };

    // ==================================================================
    // Geschosse
    // ==================================================================
    const levelOf = f => (isObj(f) && Number.isFinite(+f.level) && f.level !== null && f.level !== '') ? Math.round(+f.level) : null;
    const heightOf = f => clamp(num(f && f.heightCm) || CFG.heightCm, 150, 600);
    const slabOf = f => clamp(num(f && f.slabCm) || CFG.slabCm, 5, 80);
    function levelName(l) { return l < 0 ? (l === -1 ? 'Untergeschoss' : (-l) + '. Untergeschoss') : l === 0 ? 'Erdgeschoss' : l + '. Obergeschoss'; }
    function levelShort(l) { return l < 0 ? (l === -1 ? 'UG' : (-l) + '. UG') : l === 0 ? 'EG' : l + '. OG'; }
    function floorList(proj) { return Object.keys((proj && proj.floors) || {}).map(k => ({ key: k, f: proj.floors[k] })).filter(x => isObj(x.f)); }
    // Etagen ohne Geschoss bekommen eines (Reihenfolge wie bisher). → true, wenn etwas gesetzt wurde
    function ensureLevels(proj) {
        if (!proj || !proj.floors) return false;
        const L = floorList(proj), used = new Set(L.map(x => levelOf(x.f)).filter(v => v !== null));
        let changed = false;
        L.forEach(x => {
            if (levelOf(x.f) !== null) return;
            const nm = String(x.f.name || '');
            let l;
            if (/keller|untergeschoss|souterrain|\bug\b/i.test(nm)) { l = -1; while (used.has(l)) l--; }
            else { l = 0; while (used.has(l)) l++; }
            x.f.level = l; used.add(l); changed = true;
        });
        return changed;
    }
    function sortedFloors(proj) { proj = proj || P(); if (!proj) return []; ensureLevels(proj); return floorList(proj).sort((a, b) => levelOf(a.f) - levelOf(b.f)); }
    const floorAtLevel = (proj, l) => floorList(proj).find(x => levelOf(x.f) === l) || null;
    const keyOfFloorId = (proj, id) => { if (proj.floors[id]) return String(id); const x = floorList(proj).find(y => String(y.f.id) === String(id)); return x ? x.key : null; };
    const floorOfRoom = (proj, rid) => { const r = proj.rooms && proj.rooms[rid]; if (!r) return null; const k = keyOfFloorId(proj, r.floorId); return k ? proj.floors[k] : null; };
    const fName = f => (f && f.name) || (levelOf(f) !== null ? levelName(levelOf(f)) : 'Etage');
    const rName = (proj, rid) => safe(() => proj.rooms[rid].name, '') || 'Raum';

    // ==================================================================
    // Treppen: Daten, Geometrie, Abgleich
    // ==================================================================
    const GEOM = ['type', 'x', 'y', 'rotation', 'width', 'height', 'corner', 'legA', 'legB', 'wende', 'unterbau', 'stufen', 'color', 'hCm'];
    const runsUp = e => !e.stairDir || (e.stairDir !== 'down');                 // 'up' (Standard) oder 'both'
    const runsDown = e => e.stairDir === 'down' || e.stairDir === 'both';
    const normRot = r => { let v = (num(r) || 0) % 360; if (v < 0) v += 360; return Math.round(v * 100) / 100; };
    // Alle Treppen des Projekts. Der aktive Raum kommt aus dem Editor (aktueller als das Projekt).
    function allStairs(proj) {
        const out = [], RD = RDg(), aid = aRoom();
        Object.keys(proj.rooms || {}).forEach(rid => {
            const room = proj.rooms[rid]; if (!isObj(room)) return;
            const live = RD && String(rid) === String(aid) && Array.isArray(RD.furniture);
            const list = live ? RD.furniture : (Array.isArray(room.furniture) ? room.furniture : []);
            const f = floorOfRoom(proj, rid);
            list.forEach((el, i) => { if (isStair(el)) out.push({ el: el, rid: String(rid), room: room, floor: f, fkey: f ? keyOfFloorId(proj, f.id) : null, live: !!live, index: i }); });
        });
        return out;
    }
    // Projekt-Kopie eines Elements im aktiven Raum (der Editor schreibt sie beim nächsten Speichern ohnehin neu)
    function projTwin(proj, ent) {
        if (!ent.live) return null;
        const arr = Array.isArray(ent.room.furniture) ? ent.room.furniture : [];
        return arr.find(x => x && x !== ent.el && ent.el.id && x.id === ent.el.id) || null;
    }
    function applyTo(proj, ent, obj) {
        const put = t => { Object.keys(obj).forEach(k => { if (obj[k] === undefined) delete t[k]; else t[k] = obj[k]; }); };
        put(ent.el); const tw = projTwin(proj, ent); if (tw) put(tw);
    }
    // Geometrie des Gegenstücks. down = das Ziel ist eine einfache Treppe „nach unten“ (beginnt oben am Antritt) → drehen.
    // Die Abbildung ist umkehrbar (zweimal angewandt = Ausgangslage); sie gilt deshalb in beide Richtungen.
    function mapGeom(src, down) {
        const o = {};
        GEOM.forEach(k => { o[k] = src[k] === undefined ? undefined : JSON.parse(JSON.stringify(src[k])); });
        if (!down) return o;
        if (src.type === 'treppe_ecke') {
            const W = num(src.width) || 100, D = num(src.height) || 100, left = src.corner === 'left';
            o.width = D; o.height = W; o.corner = left ? undefined : 'left';
            o.rotation = normRot((num(src.rotation) || 0) + (left ? -90 : 90));
        } else o.rotation = normRot((num(src.rotation) || 0) + 180);
        return o;
    }
    const same = (a, b) => { const na = num(a), nb = num(b); if (na !== null && nb !== null) return Math.abs(na - nb) < 0.01; return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b); };
    const fits = (el, o) => GEOM.every(k => (k === 'rotation' ? same(normRot(el[k]), normRot(o[k])) : same(el[k], o[k])));
    const sig = el => JSON.stringify(GEOM.map(k => (k === 'rotation' ? normRot(el[k]) : el[k] === undefined ? null : el[k])));
    const newLinkId = () => 'stl_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const newElId = () => (typeof createId === 'function' ? safe(() => createId('furniture'), null) : null) || ('furniture_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));

    const LAST = {};                    // je Verbindung: zuletzt abgeglichener Stand { sL, sU, lid, uid, complete }
    const ASK = [];                     // offene Rückfragen (gelöschte Seite)
    let SYNCING = false, IMPORTING = 0;
    // links: { id: { L:[ent], U:[ent] } }
    function collectLinks(proj) {
        const links = {};
        allStairs(proj).forEach(ent => {
            if (ent.el.flUp) (links[ent.el.flUp] = links[ent.el.flUp] || { L: [], U: [] }).L.push(ent);
            if (ent.el.flDown) (links[ent.el.flDown] = links[ent.el.flDown] || { L: [], U: [] }).U.push(ent);
        });
        return links;
    }
    function pickOne(proj, arr, wantId, field) {               // doppelte Kennung (z. B. nach Duplizieren): nur EIN Element behält die Verbindung
        if (arr.length <= 1) return arr[0] || null;
        const keep = arr.find(x => wantId && x.el.id === wantId) || arr[0];
        arr.forEach(x => { if (x !== keep) applyTo(proj, x, { [field]: undefined }); });
        return keep;
    }
    // Abgleich: mode 'save' (Änderung übernehmen, Löschungen erkennen) | 'load' (nur Stand merken)
    function sync(mode) {
        const proj = P(); if (!proj || SYNCING) return false;
        SYNCING = true;
        let changed = false;
        try {
            if (ensureLevels(proj)) changed = true;
            const links = collectLinks(proj);
            const ids = new Set(Object.keys(links).concat(Object.keys(LAST)));
            ids.forEach(id => {
                const G = links[id] || { L: [], U: [] }, last = LAST[id];
                const L = pickOne(proj, G.L, last && last.lid, 'flUp'), U = pickOne(proj, G.U, last && last.uid, 'flDown');
                if (L && U) {
                    if (!runsUp(L.el) || !runsDown(U.el)) {                                        // Richtung passt nicht mehr → Verbindung lösen
                        applyTo(proj, L, { flUp: undefined }); applyTo(proj, U, { flDown: undefined }); delete LAST[id]; changed = true;
                        if (mode === 'save') notice('Treppen-Verbindung gelöst: Die Laufrichtung passt nicht mehr zur Verbindung.');
                        return;
                    }
                    const downU = U.el.stairDir === 'down';
                    if (mode === 'save' || !last) {
                        const exp = mapGeom(L.el, downU);
                        if (!fits(U.el, exp)) {
                            const sL = sig(L.el), sU = sig(U.el);
                            if (last && last.sL === sL && last.sU !== sU) applyTo(proj, L, mapGeom(U.el, downU));   // oben geändert → unten nachführen
                            else applyTo(proj, U, exp);                                                               // sonst gilt die untere Treppe
                            changed = true;
                        }
                        const fL = L.floor, fU = U.floor;
                        if (fL && num(L.el.hCm) !== null && num(fL.heightCm) !== num(L.el.hCm) && last && last.sL !== sig(L.el)) { fL.heightCm = num(L.el.hCm); changed = true; }
                        if (fL && !same(L.el.hCm, heightOf(fL))) { applyTo(proj, L, { hCm: heightOf(fL) }); applyTo(proj, U, { hCm: heightOf(fL) }); changed = true; }
                        if (fU && !same(U.el.slabCm, slabOf(fU))) { applyTo(proj, U, { slabCm: slabOf(fU) }); changed = true; }
                    }
                    LAST[id] = { sL: sig(L.el), sU: sig(U.el), lid: L.el.id, uid: U.el.id, complete: true, lf: L.floor && L.floor.id, uf: U.floor && U.floor.id };
                } else if (L || U) {
                    const rest = L || U;
                    if (mode === 'save' && !IMPORTING && last && last.complete && !ASK.some(a => a.id === id)) {
                        ASK.push({ id: id, rest: rest, side: L ? 'L' : 'U' }); setTimeout(nextAsk, 350);
                    }
                    LAST[id] = Object.assign({}, last || {}, { complete: false, lid: L ? L.el.id : (last && last.lid), uid: U ? U.el.id : (last && last.uid) });
                } else delete LAST[id];
            });
            if (changed) { const RD = RDg(); if (RD) RD._floorCacheDirty = true; }
        } catch (e) { note('Abgleich', e.message); console.warn('[Etagen] Abgleich', e); }
        finally { SYNCING = false; }
        return changed;
    }
    function removeEntry(proj, ent) {
        const RD = RDg();
        if (ent.live && RD && Array.isArray(RD.furniture)) { const i = RD.furniture.indexOf(ent.el); if (i >= 0) RD.furniture.splice(i, 1); const tw = projTwin(proj, ent); if (tw) { const j = ent.room.furniture.indexOf(tw); if (j >= 0) ent.room.furniture.splice(j, 1); } global.hit = null; }
        else if (Array.isArray(ent.room.furniture)) { const i = ent.room.furniture.indexOf(ent.el); if (i >= 0) ent.room.furniture.splice(i, 1); }
    }
    function nextAsk() {
        if ($('fl-ask') || !ASK.length) return;
        const a = ASK[0], proj = P(); if (!proj) { ASK.length = 0; return; }
        const ent = allStairs(proj).find(x => (a.side === 'L' ? x.el.flUp : x.el.flDown) === a.id);
        if (!ent) { ASK.shift(); delete LAST[a.id]; nextAsk(); return; }
        if (partnerOf(proj, a.id, a.side === 'L' ? 'U' : 'L')) { ASK.shift(); sync('load'); nextAsk(); return; }   // Gegenstück ist (wieder) da, z. B. nach Raumwechsel/Rückgängig
        const where = fName(ent.floor) + ' · ' + rName(proj, ent.rid);
        const done = act => {
            box.remove(); ASK.shift();
            if (act === 'del') removeEntry(proj, ent); else applyTo(proj, ent, a.side === 'L' ? { flUp: undefined } : { flDown: undefined });
            delete LAST[a.id];
            persist(); nextAsk();
        };
        const box = el('div', { id: 'fl-ask', class: 'fl-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Gegenstück der Treppe' },
            el('div', { class: 'fl-card' }, el('h3', null, 'Treppe gelöscht'),
                el('p', null, 'Eine verbundene Treppe wurde gelöscht. Ihr Gegenstück steht noch auf „' + where + '“. Soll es auch gelöscht werden?'),
                el('div', { class: 'fl-row' },
                    el('button', { type: 'button', class: 'fl-btn danger', onclick: () => done('del') }, 'Gegenstück löschen'),
                    el('button', { type: 'button', class: 'fl-btn', onclick: () => done('keep') }, 'Behalten'))));
        doc.body.appendChild(box);
        const b = box.querySelector('button'); if (b) b.focus();
    }
    function persist() {
        const RD = RDg();
        try { if (RD && typeof RD.saveRoom === 'function' && aRoom()) RD.saveRoom(aRoom()); else if (typeof global.saveProject === 'function') global.saveProject(); } catch (e) { note('Speichern', e.message); }
        try { if (RD) { RD._floorCacheDirty = true; RD.render(); } } catch (e) { /* ignore */ }
        try { if (typeof renderEditorProjectSidebar === 'function') renderEditorProjectSidebar(); } catch (e) { /* ignore */ }
        try { if (typeof updateEditorTitle === 'function') updateEditorTitle(); } catch (e) { /* ignore */ }
    }

    // ==================================================================
    // Etage / Raum anlegen, Gegenstück setzen
    // ==================================================================
    function createFloor(proj, level) {
        const ids = floorList(proj).map(x => Number(x.f.id)).filter(n => Number.isFinite(n));
        const id = (ids.length ? Math.max.apply(null, ids) : 0) + 1;
        proj.floors[id] = { id: id, name: levelName(level), rooms: [], level: level };
        return proj.floors[id];
    }
    function inPoly(x, y, pts) {
        let c = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if (((a.y > y) !== (b.y > y)) && (x < (b.x - a.x) * (y - a.y) / ((b.y - a.y) || 1e-9) + a.x)) c = !c; }
        return c;
    }
    function roomAt(proj, floor, x, y) {
        const ids = (floor.rooms || []).map(String);
        return ids.find(rid => { const r = proj.rooms[rid]; return r && Array.isArray(r.points) && r.points.length >= 3 && inPoly(x, y, r.points); }) || null;
    }
    function createRoomLike(proj, floor, src, up) {
        let n = (floor.rooms || []).length + 1, id = 'raum_' + floor.id + '_' + n;
        while (proj.rooms[id]) id = 'raum_' + floor.id + '_' + (++n);
        proj.rooms[id] = { id: id, name: (up ? 'Raum über ' : 'Raum unter ') + (src.name || 'Raum'), floorId: floor.id,
            points: (src.points || []).map(p => ({ x: p.x, y: p.y })), doors: [], windows: [], furniture: [], isClosed: true };
        floor.rooms = Array.isArray(floor.rooms) ? floor.rooms : []; floor.rooms.push(id);
        return id;
    }
    // Verbindet die Treppe (Eintrag im aktiven Raum) mit der Etage darüber (dir 'up') bzw. darunter ('down')
    function connect(index, dir) {
        const proj = P(), RD = RDg(); if (!proj || !RD) return;
        const src = RD.furniture && RD.furniture[index]; if (!isStair(src)) return;
        sortedFloors(proj);
        const srcRoom = proj.rooms[aRoom()], fSrc = floorOfRoom(proj, aRoom()); if (!srcRoom || !fSrc) { notice('Die Treppe muss in einem Raum einer Etage stehen.'); return; }
        if (dir === 'up' && !runsUp(src)) return; if (dir === 'down' && !runsDown(src)) return;
        if ((dir === 'up' ? src.flUp : src.flDown)) { notice('Diese Treppe ist in diese Richtung schon verbunden.'); return; }
        if (!src.id) src.id = newElId();
        const lvl = levelOf(fSrc) + (dir === 'up' ? 1 : -1);
        const hit = floorAtLevel(proj, lvl); let tf = hit ? hit.f : null, newFloor = false;
        if (!tf) { tf = createFloor(proj, lvl); newFloor = true; }
        let rid = roomAt(proj, tf, num(src.x) || 0, num(src.y) || 0), newRoom = false;
        if (!rid) { rid = createRoomLike(proj, tf, srcRoom, dir === 'up'); newRoom = true; }
        const room = proj.rooms[rid]; if (!Array.isArray(room.furniture)) room.furniture = [];
        const link = newLinkId(), twin = { id: newElId() };
        if (dir === 'up') {
            Object.assign(twin, mapGeom(src, true)); twin.stairDir = 'down'; twin.flDown = link; twin.hCm = heightOf(fSrc); twin.slabCm = slabOf(tf);
            src.flUp = link; src.hCm = heightOf(fSrc);
        } else {
            Object.assign(twin, mapGeom(src, src.stairDir === 'down')); delete twin.stairDir; twin.flUp = link; twin.hCm = heightOf(tf);
            src.flDown = link; src.slabCm = slabOf(fSrc);
        }
        Object.keys(twin).forEach(k => { if (twin[k] === undefined) delete twin[k]; });
        room.furniture.push(twin);
        persist();
        sync('load');
        const msg = (newFloor ? 'Etage „' + fName(tf) + '“ angelegt. ' : '') + (newRoom ? 'Raum „' + room.name + '“ mit dem Umriss des Treppenraums angelegt. ' : '') + 'Gegenstück auf „' + fName(tf) + '“ gesetzt.';
        notice(msg, { label: 'Hinwechseln', fn: () => gotoLink(link, dir === 'up' ? 'U' : 'L') });
    }
    function unlink(index, dir) {
        const proj = P(), RD = RDg(); if (!proj || !RD) return;
        const src = RD.furniture && RD.furniture[index]; if (!src) return;
        const id = dir === 'up' ? src.flUp : src.flDown; if (!id) return;
        allStairs(proj).forEach(ent => { if (ent.el.flUp === id) applyTo(proj, ent, { flUp: undefined }); if (ent.el.flDown === id) applyTo(proj, ent, { flDown: undefined }); });
        delete LAST[id];
        persist();
        notice('Verbindung gelöst. Beide Treppen bleiben stehen.');
    }
    function partnerOf(proj, id, side) { return allStairs(proj).find(x => (side === 'U' ? x.el.flDown : x.el.flUp) === id) || null; }
    function gotoLink(id, side) {
        const proj = P(), RD = RDg(); if (!proj || !RD) return;
        const ent = partnerOf(proj, id, side); if (!ent) { notice('Das Gegenstück wurde nicht gefunden.'); return; }
        try {
            if (aRoom()) RD.saveRoom(aRoom());
            if (ent.floor && String(ent.floor.id) !== String(aFloor()) && typeof global.switchFloor === 'function') global.switchFloor(ent.floor.id);
            if (String(aRoom()) !== ent.rid && typeof RD.switchRoomInFloor === 'function') RD.switchRoomInFloor(ent.rid);
        } catch (e) { note('Wechseln', e.message); }
        if (String(aRoom()) !== ent.rid) { notice('Der Raum „' + rName(proj, ent.rid) + '“ ließ sich nicht öffnen.'); return; }
        const i = (RD.furniture || []).findIndex(x => x && x.id === ent.el.id);
        if (i >= 0) global.hit = { type: 'furniture', index: i };
        try { RD.render(); if (typeof updateEditorTitle === 'function') updateEditorTitle(); } catch (e) { /* ignore */ }
        notice('„' + fName(ent.floor) + '“ · ' + rName(proj, ent.rid) + ': Gegenstück markiert.');
    }

    // ==================================================================
    // Oberfläche
    // ==================================================================
    function el(tag, attrs) {
        const e = doc.createElement(tag);
        if (attrs) Object.keys(attrs).forEach(k => { const v = attrs[k]; if (v === null || v === undefined || v === false) return; if (k === 'class') e.className = v; else if (k.indexOf('on') === 0 && typeof v === 'function') e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); });
        for (let i = 2; i < arguments.length; i++) { const c = arguments[i]; if (c === null || c === undefined || c === false) continue; if (Array.isArray(c)) c.forEach(x => x && e.appendChild(typeof x === 'string' ? doc.createTextNode(x) : x)); else e.appendChild(typeof c === 'string' || typeof c === 'number' ? doc.createTextNode(String(c)) : c); }
        return e;
    }
    let NT = 0;
    function notice(msg, action) {
        let n = $('fl-notice'); if (n) n.remove();
        n = el('div', { id: 'fl-notice', class: 'fl-notice', role: 'status' }, el('span', null, msg), action ? el('button', { type: 'button', class: 'fl-btn primary', onclick: () => { n.remove(); action.fn(); } }, action.label) : null);
        doc.body.appendChild(n); clearTimeout(NT); NT = setTimeout(() => { if (n.parentNode) n.remove(); }, action ? 9000 : 4500);
    }
    // Verschiebbares Fenster: an der Titelzeile greifen; bleibt ganz im Bild
    function makePanel(id, title, anchor) {
        const old = $(id); if (old) old.remove();
        const close = el('button', { type: 'button', class: 'fl-x', 'aria-label': 'Schließen', title: 'Schließen' }, '✕');
        const head = el('div', { class: 'fl-head' }, el('span', { class: 'fl-grip', 'aria-hidden': 'true' }, '⋮⋮'), el('b', null, title), close);
        const body = el('div', { class: 'fl-body' });
        const box = el('div', { id: id, class: 'fl-panel', role: 'dialog', 'aria-label': title }, head, body);
        doc.body.appendChild(box);
        const place = (x, y) => { const w = box.offsetWidth, h = box.offsetHeight; box.style.left = clamp(x, 6, Math.max(6, global.innerWidth - w - 6)) + 'px'; box.style.top = clamp(y, 6, Math.max(6, global.innerHeight - h - 6)) + 'px'; };
        box._place = () => place(anchor ? anchor.x : (global.innerWidth - box.offsetWidth) / 2, anchor ? anchor.y : 90);
        close.addEventListener('click', () => box.remove());
        box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); box.remove(); } });
        let d = null;
        head.addEventListener('pointerdown', e => { if (e.target === close) return; d = { x: e.clientX - box.offsetLeft, y: e.clientY - box.offsetTop }; head.setPointerCapture(e.pointerId); e.preventDefault(); });
        head.addEventListener('pointermove', e => { if (d) place(e.clientX - d.x, e.clientY - d.y); });
        head.addEventListener('pointerup', () => { d = null; });
        return { box: box, body: body, show: () => { box._place(); const f = box.querySelector('button.primary,input,select,button'); if (f) f.focus(); } };
    }
    // ---------- Etagen-Verbindung einer Treppe ----------
    function openLinkPanel(index, anchor) {
        const proj = P(), RD = RDg(); if (!proj || !RD) return;
        const src = RD.furniture && RD.furniture[index]; if (!isStair(src)) return;
        sortedFloors(proj); sync('load');
        const fSrc = floorOfRoom(proj, aRoom());
        const pn = makePanel('fl-link', 'Etagen-Verbindung der Treppe', anchor);
        const b = pn.body, lvl = fSrc ? levelOf(fSrc) : null;
        b.appendChild(el('p', { class: 'fl-p' }, 'Diese Treppe steht auf „' + fName(fSrc) + '“ und führt ', el('b', null, src.stairDir === 'down' ? 'nach unten' : src.stairDir === 'both' ? 'nach oben und nach unten' : 'nach oben'), '.'));
        const row = (dir) => {
            const id = dir === 'up' ? src.flUp : src.flDown, label = dir === 'up' ? 'Nach oben' : 'Nach unten';
            const card = el('div', { class: 'fl-card2' }, el('div', { class: 'fl-lab' }, label));
            if (id) {
                const p = partnerOf(proj, id, dir === 'up' ? 'U' : 'L');
                if (p) card.appendChild(el('div', { class: 'fl-ok' }, '✓ Verbunden mit „' + fName(p.floor) + '“ · ' + rName(proj, p.rid)));
                else card.appendChild(el('div', { class: 'fl-warn' }, '⚠ Gegenstück fehlt (gelöscht?).'));
                card.appendChild(el('div', { class: 'fl-row' },
                    p ? el('button', { type: 'button', class: 'fl-btn primary', onclick: () => { pn.box.remove(); gotoLink(id, dir === 'up' ? 'U' : 'L'); } }, 'Hinwechseln') : null,
                    el('button', { type: 'button', class: 'fl-btn', onclick: () => { pn.box.remove(); unlink(index, dir); } }, 'Verbindung lösen')));
            } else {
                const tl = lvl === null ? null : lvl + (dir === 'up' ? 1 : -1), tf = tl === null ? null : floorAtLevel(proj, tl);
                card.appendChild(el('div', { class: 'fl-dim' }, 'Noch nicht verbunden.'));
                card.appendChild(el('div', { class: 'fl-row' }, el('button', { type: 'button', class: 'fl-btn primary', onclick: () => { pn.box.remove(); connect(index, dir); } },
                    tf ? 'Mit „' + fName(tf.f) + '“ verbinden' : (dir === 'up' ? 'Etage darüber anlegen und verbinden' : 'Etage darunter anlegen und verbinden'))));
                card.appendChild(el('div', { class: 'fl-dim' }, tf ? 'Das Gegenstück kommt genau ' + (dir === 'up' ? 'darüber' : 'darunter') + ' in den Raum an dieser Stelle (fehlt er, wird einer angelegt).'
                    : 'Neue Etage „' + levelName(tl) + '“ mit denselben Koordinaten; dort entsteht ein Raum mit dem Umriss dieses Raums und das Gegenstück.'));
            }
            b.appendChild(card);
        };
        if (runsUp(src)) row('up');
        if (runsDown(src)) row('down');
        b.appendChild(el('p', { class: 'fl-p fl-dim' }, 'Lage, Drehung, Größe, Form, Bauweise und Farbe bleiben auf beiden Etagen gleich – ändern lässt sich jede Seite. Die Höhe der Treppe ist die Geschosshöhe der unteren Etage, die Öffnung richtet sich nach der Deckenstärke der oberen.'));
        if (fSrc) b.appendChild(el('div', { class: 'fl-row' }, el('button', { type: 'button', class: 'fl-btn', onclick: () => { pn.box.remove(); openFloorDialog(fSrc.id); } }, 'Geschoss & Höhe von „' + fName(fSrc) + '“ …')));
        pn.show();
    }
    // ---------- Geschoss & Höhe einer Etage ----------
    function openFloorDialog(floorId) {
        const proj = P(); if (!proj) return;
        sortedFloors(proj);
        const key = keyOfFloorId(proj, floorId); if (!key) return;
        const f = proj.floors[key], cur = levelOf(f);
        const pn = makePanel('fl-floor', 'Geschoss & Höhe', null), b = pn.body;
        const nameIn = el('input', { type: 'text', class: 'fl-in', value: f.name || '', maxlength: '60', 'aria-label': 'Name der Etage' });
        const sel = el('select', { class: 'fl-in', 'aria-label': 'Geschoss' });
        for (let l = 6; l >= -3; l--) {
            const o = floorAtLevel(proj, l), occ = o && o.f !== f;
            sel.appendChild(el('option', { value: String(l), selected: l === cur ? true : null }, levelName(l) + (occ ? '  (jetzt: „' + fName(o.f) + '“ – wird getauscht)' : '')));
        }
        const hIn = el('input', { type: 'number', class: 'fl-in', min: '150', max: '600', step: '1', value: String(heightOf(f)), 'aria-label': 'Geschosshöhe in cm' });
        const sIn = el('input', { type: 'number', class: 'fl-in', min: '5', max: '80', step: '1', value: String(slabOf(f)), 'aria-label': 'Deckenstärke in cm' });
        const msg = el('div', { class: 'fl-warn', role: 'status', 'aria-live': 'polite' });
        const field = (lab, ctl, hint) => el('label', { class: 'fl-field' }, el('span', null, lab), ctl, hint ? el('small', null, hint) : null);
        b.appendChild(field('Name', nameIn));
        b.appendChild(field('Geschoss', sel, 'Bestimmt die Reihenfolge und wohin Treppen führen.'));
        b.appendChild(field('Geschosshöhe (cm)', hIn, 'Fußboden bis Fußboden der Etage darüber. Gilt für Treppen, die von hier nach oben führen.'));
        b.appendChild(field('Deckenstärke inkl. Bodenaufbau (cm)', sIn, 'Decke unter dieser Etage. Bestimmt die Länge der Treppenöffnung im Boden.'));
        b.appendChild(msg);
        b.appendChild(el('div', { class: 'fl-row' },
            el('button', { type: 'button', class: 'fl-btn primary', onclick: () => {
                const h = num(hIn.value), s = num(sIn.value), l = Math.round(num(sel.value)), nm = (nameIn.value || '').trim();
                if (!nm) { msg.textContent = 'Bitte einen Namen eingeben.'; nameIn.focus(); return; }
                if (h === null || h < 150 || h > 600) { msg.textContent = 'Geschosshöhe: 150 bis 600 cm.'; hIn.focus(); return; }
                if (s === null || s < 5 || s > 80) { msg.textContent = 'Deckenstärke: 5 bis 80 cm.'; sIn.focus(); return; }
                const other = floorAtLevel(proj, l);
                if (l !== cur) {                                                                  // verbundene Treppen müssen zwischen direkt benachbarten Geschossen bleiben
                    const lvAfter = x => (x === f ? l : (other && x === other.f ? cur : levelOf(x)));
                    const LK = collectLinks(proj);
                    const bad = Object.keys(LK).map(id => { const G = LK[id]; return G.L[0] && G.U[0] && G.L[0].floor && G.U[0].floor ? [G.L[0].floor, G.U[0].floor] : null; })
                        .filter(x => x && (x[0] === f || x[1] === f || (other && (x[0] === other.f || x[1] === other.f))) && lvAfter(x[1]) !== lvAfter(x[0]) + 1);
                    if (bad.length) { msg.textContent = 'Nicht möglich: „' + fName(bad[0][0]) + '“ und „' + fName(bad[0][1]) + '“ sind über eine Treppe verbunden und müssen direkt übereinander liegen. Erst die Verbindung lösen.'; return; }
                }
                if (other && other.f !== f) other.f.level = cur;
                const autoName = !f.name || /^(\d+\. )?(Ober|Unter)geschoss$|^Erdgeschoss$/.test(f.name);
                f.level = l; f.heightCm = h; f.slabCm = s; f.name = (nm === f.name && autoName) ? levelName(l) : nm;
                if (other && other.f !== f && (/^(\d+\. )?(Ober|Unter)geschoss$|^Erdgeschoss$/.test(other.f.name || ''))) other.f.name = levelName(cur);
                pn.box.remove();
                sync('save'); persist();
                notice('„' + fName(f) + '“ gespeichert.');
            } }, 'Speichern'),
            el('button', { type: 'button', class: 'fl-btn', onclick: () => pn.box.remove() }, 'Abbrechen')));
        pn.show();
    }
    // ---------- Seitenleiste ----------
    function sortSidebar() {
        const proj = P(); if (!proj) return;
        ensureLevels(proj);
        const groups = Array.prototype.slice.call(doc.querySelectorAll('.floor-group'));
        if (!groups.length) return;
        const parent = groups[0].parentNode, anchor = groups[groups.length - 1].nextSibling;
        const lv = g => { const k = keyOfFloorId(proj, g.dataset.floorId); return k ? (levelOf(proj.floors[k]) || 0) : 0; };
        groups.filter(g => g.parentNode === parent).sort((a, b) => (CFG.topFirst ? lv(b) - lv(a) : lv(a) - lv(b))).forEach(g => parent.insertBefore(g, anchor));
        groups.forEach(g => {
            const left = g.querySelector('.floor-left'); if (!left) return;
            let t = left.querySelector('.fl-lvl'); if (!t) { t = el('span', { class: 'fl-lvl' }); left.appendChild(t); }
            const k = keyOfFloorId(proj, g.dataset.floorId), l = k ? levelOf(proj.floors[k]) : null;
            t.textContent = l === null ? '' : levelShort(l); t.title = l === null ? '' : levelName(l) + ' · Geschosshöhe ' + heightOf(proj.floors[k]) + ' cm';
        });
    }

    // ==================================================================
    // Anbindung
    // ==================================================================
    function wrapGlobal(name, factory) { const o = global[name]; if (typeof o !== 'function' || o.__fl) return false; const w = factory(o); w.__fl = true; if (o.__ds) w.__ds = true; global[name] = w; return true; }
    function hook() {
        // Speichern: vorher abgleichen (Gegenstück, Höhen), damit alles im selben Schritt gespeichert wird
        wrapGlobal('saveProject', o => function () { try { if (!IMPORTING) sync('save'); } catch (e) { note('Speichern', e.message); } return o.apply(this, arguments); });
        ['importToEditor', 'loadProject'].forEach(n => wrapGlobal(n, o => function () {
            if (n === 'loadProject') { Object.keys(LAST).forEach(k => delete LAST[k]); ASK.length = 0; }
            IMPORTING++;
            let r; try { r = o.apply(this, arguments); } finally { IMPORTING--; }
            try { sync('load'); } catch (e) { /* ignore */ } return r;
        }));
        wrapGlobal('renderEditorProjectSidebar', o => function () { const r = o.apply(this, arguments); try { sortSidebar(); } catch (e) { note('Seitenleiste', e.message); } return r; });
        wrapGlobal('generateSmartHomeDataFromProject', o => function () {
            const d = o.apply(this, arguments);
            try { const proj = P(); if (proj && d && Array.isArray(d.floors)) { const lv = f => { const k = keyOfFloorId(proj, f.id); return k ? (levelOf(proj.floors[k]) || 0) : 0; }; d.floors.sort((a, b) => (CFG.topFirst ? lv(b) - lv(a) : lv(a) - lv(b))); d.floors.forEach(f => { f.level = lv(f); }); } } catch (e) { /* ignore */ }
            return d;
        });
        wrapGlobal('editorCreateFloor', o => function () {
            const proj = P(), before = proj ? new Set(Object.keys(proj.floors)) : new Set();
            const r = o.apply(this, arguments);
            try {
                const p2 = P(); if (p2) {
                    const used = floorList(p2).map(x => levelOf(x.f)).filter(v => v !== null), top = used.length ? Math.max.apply(null, used) : -1;
                    Object.keys(p2.floors).filter(k => !before.has(k)).forEach((k, i) => { const f = p2.floors[k]; if (levelOf(f) === null) f.level = top + 1 + i; if (/^\d+\. Obergeschoss$/.test(f.name || '')) f.name = levelName(f.level); });
                    if (typeof global.saveProject === 'function') global.saveProject();
                    if (typeof renderEditorProjectSidebar === 'function') renderEditorProjectSidebar();
                    if (typeof updateEditorTitle === 'function') updateEditorTitle();
                }
            } catch (e) { note('Neue Etage', e.message); }
            return r;
        });
        // Etagen-Menü ⋮: Eintrag „Geschoss & Höhe …“
        wrapGlobal('openFloorMenu', o => function (floorId, ev) {
            const r = o.apply(this, arguments);
            try {
                const menu = $('context-menu'); if (menu && !menu.querySelector('[data-fl]')) {
                    const it = el('div', { class: 'context-menu-item', 'data-fl': '1' }, 'Geschoss & Höhe …');
                    it.addEventListener('click', e2 => { e2.stopPropagation(); if (typeof global.closeContextMenu === 'function') global.closeContextMenu(); openFloorDialog(floorId); });
                    const sep = menu.querySelector('.context-menu-separator'); menu.insertBefore(it, sep || null);
                }
            } catch (e) { note('Etagen-Menü', e.message); }
            return r;
        });
        // Kontextmenü der Treppe: ⇅ (nur EINMAL je Editor umhüllen – andere Module umhüllen das Menü später evtl. erneut)
        const RD = RDg();
        if (RD && typeof RD.showContextMenu === 'function' && !RD.__flMenu) {
            RD.__flMenu = true;
            const o = RD.showContextMenu;
            RD.showContextMenu = function (x, y, type, index) {
                const r = o.apply(this, arguments);
                try {
                    const e = type === 'furniture' && this.furniture ? this.furniture[index] : null;
                    if (isStair(e) && !this.isDesignerMode && typeof this.addContextButton === 'function' && this.contextMenuEl && !this.contextMenuEl.querySelector('[data-fl-btn]')) {
                        const menu = this.contextMenuEl, rect = menu.getBoundingClientRect();
                        this.addContextButton('⇅', () => { openLinkPanel(index, { x: rect.left, y: rect.bottom + 6 }); }, true);
                        const bt = menu.lastElementChild;
                        if (bt) { bt.setAttribute('data-fl-btn', '1'); const linked = (runsUp(e) && e.flUp) || (runsDown(e) && e.flDown); bt.title = 'Etagen-Verbindung: Treppe mit der Etage darüber/darunter verbinden' + (linked ? ' (verbunden)' : ''); bt.setAttribute('aria-label', 'Etagen-Verbindung'); if (linked) bt.style.boxShadow = 'inset 0 0 0 2px #4aa3ff'; }
                    }
                } catch (err) { note('Menü', err.message); }
                return r;
            };
        }
        if (!$('fl-style')) {
            const st = el('style', { id: 'fl-style' });
            st.textContent = [
                '.fl-lvl{flex:none;margin-left:8px;padding:1px 7px;border-radius:999px;font:600 11px Arial,sans-serif;color:#cfe3ff;background:rgba(74,163,255,.18);border:1px solid rgba(74,163,255,.45)}',
                '#editor-sidebar-left.reorder-mode .floor-header .reorder-grip{display:none!important}',
                '.fl-panel{position:fixed;z-index:100050;width:380px;max-width:94vw;max-height:86vh;display:flex;flex-direction:column;box-sizing:border-box;border-radius:11px;background:rgba(16,12,12,.97);color:#f1e6e6;border:1px solid rgba(255,90,90,.45);box-shadow:0 12px 40px rgba(0,0,0,.7);font:13px/1.45 Arial,sans-serif}',
                '.fl-head{display:flex;align-items:center;gap:8px;padding:9px 10px;border-bottom:1px solid rgba(255,255,255,.12);cursor:move;touch-action:none;user-select:none}.fl-head b{flex:1}.fl-grip{color:#b8a4a4;letter-spacing:-2px}',
                '.fl-x{flex:none;width:28px;height:28px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:#2a1a1a;color:#fff;cursor:pointer}',
                '.fl-body{padding:10px 12px 12px;overflow-y:auto}.fl-p{margin:0 0 10px}.fl-dim{color:#b8a4a4;font-size:12px;margin-top:6px}.fl-ok{color:#7fe0a0}.fl-warn{color:#ffb347;min-height:0}',
                '.fl-card2{border:1px solid rgba(255,255,255,.14);border-radius:9px;padding:9px 10px;margin-bottom:10px;background:rgba(255,255,255,.04)}.fl-lab{font:700 11px Arial,sans-serif;letter-spacing:.6px;text-transform:uppercase;color:#ff8a8a;margin-bottom:4px}',
                '.fl-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}',
                '.fl-btn{font:600 12.5px Arial,sans-serif;color:#f1e6e6;background:rgba(80,0,0,.5);border:1px solid rgba(255,90,90,.45);border-radius:8px;padding:8px 12px;cursor:pointer}.fl-btn:hover{border-color:#ff5a5a}.fl-btn.primary{background:#ff5a5a;color:#1a0b0b;border-color:#ff5a5a}.fl-btn.danger{border-color:#ff6b6b;color:#ffb3b3}',
                '.fl-btn:focus-visible,.fl-x:focus-visible,.fl-in:focus-visible{outline:2px solid #4aa3ff;outline-offset:1px}',
                '.fl-field{display:flex;flex-direction:column;gap:4px;margin-bottom:10px}.fl-field span{font-weight:600}.fl-field small{color:#b8a4a4}',
                '.fl-in{font:13px Arial,sans-serif;color:#f1e6e6;background:rgba(255,255,255,.07);border:1px solid rgba(255,90,90,.45);border-radius:7px;padding:7px 8px}.fl-in option{background:#1a0b0b}',
                '.fl-modal{position:fixed;inset:0;z-index:100060;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px;font:13px/1.45 Arial,sans-serif;color:#f1e6e6}',
                '.fl-card{background:#150a0a;border:1px solid #ff5a5a;border-radius:12px;padding:14px 16px;max-width:380px}.fl-card h3{margin:0 0 8px;color:#ff8a8a;font-size:15px}.fl-card p{margin:0}',
                '.fl-notice{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:100055;display:flex;align-items:center;gap:12px;max-width:min(560px,92vw);padding:10px 14px;border-radius:10px;background:#222;color:#fff;border:1px solid rgba(255,255,255,.25);font:13px/1.4 Arial,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.6)}',
                '@media (pointer:coarse){.fl-btn,.fl-in{min-height:44px}.fl-x{width:40px;height:40px}}'
            ].join('\n');
            doc.head.appendChild(st);
        }
        try { const H = global.SmartHomeHelp; if (H && typeof H.registerComponent === 'function' && !H.__flReg) { H.__flReg = true; H.registerComponent({ id: 'floors', file: 'smarthome.floors.js', label: 'Etagen & Treppen', role: 'Geschosse, Treppen-Verbindungen zwischen Etagen', expected: VERSION, applies: () => !!$('editor-sidebar'), detect: () => VERSION, serverEval: t => { const m = /const VERSION = '([^']+)'/.exec(t); return m ? m[1] : null; } }); } } catch (e) { /* ignore */ }
    }
    function boot() {
        try { hook(); } catch (e) { note('Start', e.message); }
        try { const proj = P(); if (proj) { ensureLevels(proj); sync('load'); sortSidebar(); } } catch (e) { /* ignore */ }
    }
    global.SmartHomeFloors = { version: VERSION, config: CFG, levelOf: levelOf, levelName: levelName, sortedFloors: () => sortedFloors(P()), openFloorDialog: openFloorDialog, openLinkPanel: openLinkPanel, sync: () => sync('save'), _mapGeom: mapGeom, _last: LAST, _log: LOG, _connect: connect };
    boot();
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
    global.addEventListener('load', () => { boot(); setTimeout(boot, 900); setTimeout(boot, 2600); });
})(window);
