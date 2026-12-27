/* ============================================================================
 * smarthome.startview.js  –  Start-Ansicht und Sicht-Übergabe (Zusatzmodul, Version 1.1)
 *
 * Einbindung: genau EINE Zeile in smarthome/index.html, NACH smarthome.3d.js und smarthome.help.js (und smarthome.designer.js):
 *     <script src="smarthome.startview.js"></script>
 * Es werden keine bestehenden Dateien verändert; das Modul hängt sich zur Laufzeit ein.
 *
 * 1) SICHT-ÜBERGABE zwischen Ansicht und Editor (beide Richtungen)
 *    "Editor öffnen" und "Editor schließen" übernehmen die Sicht genau: dieselbe Etage bzw. derselbe Raum, 2D/3D, Drehen und Kippen,
 *    Ausrichtung (↻ 90°), Zoom und Ausschnitt. Genau heißt: Derselbe Punkt des Grundrisses liegt an derselben Stelle des Bildschirms,
 *    im selben Maßstab (Bildschirm-Pixel je Welteinheit). Abgeglichen wird über die Bildschirmlage der Mitte der Ausgangsfläche.
 *    Ablauf: Beim Klick wird die Sicht festgehalten. Nach dem Umschalten stellt das Modul Auswahl und 3D-Zustand ein, wartet auf das Ende
 *    der Animationen und setzt dann Zoom/Lage. Was Editor bzw. Ansicht in den ersten Augenblicken danach selbst "einpassen",
 *    wird überschrieben – solange noch nichts bedient wurde.
 *
 * 2) START-ANSICHT
 *    Editor → rechte Seitenleiste → "Allgemeine Optionen" → "Start-Ansicht" → "Aktuelle Sicht als Start-Ansicht speichern".
 *    Gespeichert wird die aktuelle Sicht des Editors wie bei der Übergabe (Format 2):
 *      { v:2, t, floorId, roomId|null, on, rot, yaw, pitch, k, c:[x,y], size:[w,h] }
 *      k = Maßstab (CSS-Pixel je Welteinheit), c = Weltpunkt in der Mitte der Zeichenfläche, size = Größe der Zeichenfläche (CSS-Pixel)
 *    Ist die Zeichenfläche später anders groß (z. B. Kiosk-Fenster), bleibt c in der Mitte; der Maßstab wird mit dem kleineren der
 *    Verhältnisse von Breite und Höhe angepasst. Ältere Einträge (Format 1: rel/d relativ zur Einpassung) werden weiter verstanden.
 *    Speicherort: im Projekt unter project.ui.startView (Teil des Projekt-JSON). Der Undo-Verlauf ignoriert "ui".
 *
 * 3) KIOSK-KACHEL
 *    Die Kiosk-Seite ruft beim (erneuten) Öffnen SmartHomeStartView.apply() auf (oder sendet postMessage({ type: 'smarthome-startview-apply' })).
 *    Ist der Editor noch offen, wird er zuerst geschlossen – die Kachel zeigt immer die Ansicht. Ist eine Start-Ansicht gespeichert,
 *    wird sie gezeigt; sonst übernimmt die Ansicht die letzte Sicht des Editors (Übergabe).
 *    Beim Laden der Seite wird die Start-Ansicht ebenfalls angewendet (nicht, wenn vorher schon etwas bedient wurde).
 *
 * API: SmartHomeStartView.version · has() · get() · describe(state) · capture() · saveCurrent() · clear() · apply({auto}) · showView()
 * ========================================================================== */
(function (global) {
    'use strict';
    if (global.SmartHomeStartView) return;

    const VERSION = '1.1';
    const doc = global.document;
    const $ = id => doc.getElementById(id);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
    const safe = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch (e) { return fb; } };
    const sid = v => (v === null || v === undefined) ? '' : String(v);
    const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const round = (v, n) => { const f = Math.pow(10, n); return Math.round(v * f) / f; };
    const dec = v => String(v).replace('.', ',');
    const LOG = [];
    const note = (k, m) => { LOG.push(k + ': ' + String(m).slice(0, 200)); if (LOG.length > 20) LOG.shift(); };
    const STATE = { last: null, handoff: null };

    const getRD = () => (typeof RoomDesigner !== 'undefined' ? RoomDesigner : null);          // const im Editor: nicht über window erreichbar
    const getProj = () => safe(() => (typeof project !== 'undefined' && project && project.meta && project.rooms) ? project : null, null);
    const T3 = () => global.Smarthome3D || null;
    const editorOpen = () => !!(doc.body && doc.body.classList.contains('editor-mode'));
    const EZ = { min: 0.2, max: 4 };                                                             // Zoomgrenzen des Editors (wie Mausrad/Knöpfe)
    const VZ = { min: 0.02, max: 12 };                                                           // Zoomgrenzen der Ansicht

    // Bedienung durch den Benutzer (beendet das Nachführen nach einem Wechsel)
    let lastInput = 0;
    ['pointerdown', 'wheel', 'keydown', 'touchstart'].forEach(t => doc.addEventListener(t, ev => { if (ev && ev.isTrusted === false) return; lastInput = Date.now(); }, { capture: true, passive: true }));

    // ------------------------------------------------------------------
    // Daten
    // ------------------------------------------------------------------
    function rawProject(id) {
        try { const s = id ? global.localStorage.getItem('project_' + id) : null; return s ? JSON.parse(s) : null; } catch (e) { return null; }
    }
    function cleanState(s) {
        if (!isObj(s) || !s.floorId) return null;
        const rot = ((Math.round((num(s.rot) || 0) / 90) * 90) % 360 + 360) % 360;
        const yaw = num(s.yaw), pitch = num(s.pitch);
        const size = Array.isArray(s.size) && num(s.size[0]) > 0 && num(s.size[1]) > 0 ? [num(s.size[0]), num(s.size[1])] : null;
        const base = { t: num(s.t) || 0, floorId: sid(s.floorId), roomId: s.roomId ? sid(s.roomId) : null, on: !!s.on, rot: rot,
                       yaw: yaw === null ? 30 : clamp(yaw, -180, 180), pitch: pitch === null ? 52 : clamp(pitch, 5, 85), size: size };
        if (Number(s.v) === 2) {
            const k = num(s.k), c = Array.isArray(s.c) && num(s.c[0]) !== null && num(s.c[1]) !== null ? [num(s.c[0]), num(s.c[1])] : null;
            return Object.assign(base, { v: 2, k: k > 0 ? k : null, c: c });
        }
        const rel = num(s.rel);
        const d = Array.isArray(s.d) && num(s.d[0]) !== null && num(s.d[1]) !== null ? [num(s.d[0]), num(s.d[1])] : [0, 0];
        return Object.assign(base, { v: 1, rel: rel > 0 ? clamp(rel, 0.02, 50) : 1, d: d });
    }
    const startFor = projectId => cleanState(safe(() => rawProject(projectId).ui.startView, null));
    function describe(st, proj) {
        if (!st) return 'keine';
        const P = proj || getProj() || {};
        const fl = P.floors && P.floors[st.floorId], rm = st.roomId && P.rooms && P.rooms[st.roomId];
        const parts = [];
        parts.push((fl && fl.name ? fl.name : 'Etage') + (st.roomId ? ' › ' + (rm && rm.name ? rm.name : 'Raum') : ' (ganze Etage)'));
        parts.push(st.on ? '3D (Drehen ' + Math.round(st.yaw) + '°, Kippen ' + Math.round(st.pitch) + '°)' : '2D');
        if (st.rot) parts.push('↻ ' + st.rot + '°');
        if (st.v === 1 && Math.abs(st.rel - 1) > 0.03) parts.push('Zoom ' + dec(round(st.rel, 1)) + '×');
        return parts.join(' · ');
    }

    // ------------------------------------------------------------------
    // Kamera: Bildschirm ↔ Grundriss (2D-Abbildung + 3D-Projektion des 3D-Moduls)
    // ------------------------------------------------------------------
    const camOf = (host, canvas) => { const T = T3(); return (T && typeof T._cam === 'function' && canvas) ? safe(() => T._cam(host, canvas), null) : null; };
    const projP = (cam, x, y) => { const T = T3(); return (cam && T && typeof T._proj === 'function') ? T._proj(cam, x, y, 0) : [x, y]; };
    const unprojP = (cam, x, y) => { const T = T3(); return (cam && T && typeof T._unprojAt === 'function') ? T._unprojAt(cam, x, y, 0) : [x, y]; };
    const rectOf = el => { const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null; return r && r.width > 0 && r.height > 0 ? r : null; };
    const t3Of = api => api ? { on: !!api.isOn(), rot: api.rotation(), yaw: api.angles().yaw, pitch: api.angles().pitch } : { on: false, rot: 0, yaw: 30, pitch: 52 };

    // Sicht des EDITORS: Weltpunkt P in der Mitte der Zeichenfläche, Maßstab k (CSS-Pixel je Welteinheit), Bildschirmlage Q der Mitte
    function editorSight() {
        const RD = getRD(), P = getProj();
        if (!RD || !RD.canvas || !P || !(RD.zoom > 0)) return null;
        const r = rectOf(RD.canvas); if (!r) return null;
        const es = RD.canvas.width / r.width, T = T3();
        const cx = RD.canvas.width / 2, cy = RD.canvas.height / 2;
        const q = unprojP(camOf('editor', RD.canvas), cx, cy) || [cx, cy];                         // Mitte → Ebene (in 3D identisch mit der Mitte)
        const aid = sid(safe(() => activeRoomId, '')), afl = sid(safe(() => activeFloorId, '')), ar = aid ? P.rooms[aid] : null;
        const inFloor = !!RD.floorMode;
        let floorId = inFloor ? afl : (ar ? sid(ar.floorId) : afl);
        if (!floorId || !(P.floors && P.floors[floorId])) floorId = P.floors ? (Object.keys(P.floors)[0] || '') : '';
        return { floorId: floorId, roomId: (!inFloor && ar) ? aid : null, t3: t3Of(T && T.editor),
                 k: RD.zoom / es, P: [q[0] / RD.zoom - RD.offsetX, q[1] / RD.zoom - RD.offsetY],
                 Q: [r.left + r.width / 2, r.top + r.height / 2], size: [r.width, r.height] };
    }
    // Sicht der ANSICHT
    function viewSight() {
        const V = global.SmartHomeView, T = T3();
        if (!V || !V.canvas || !V.cam || !(V.cam.k > 0)) return null;
        const r = rectOf(V.canvas); if (!r) return null;
        const dpr = V.canvas.width / r.width;
        const cx = V.canvas.width / 2, cy = V.canvas.height / 2;
        const q = unprojP(camOf('view', V.canvas), cx, cy) || [cx, cy];
        return { floorId: sid(V.activeFloor), roomId: V.activeRoom ? sid(V.activeRoom) : null, t3: t3Of(T && T.view),
                 k: V.cam.k, P: [(q[0] / dpr - V.cam.x) / V.cam.k, (q[1] / dpr - V.cam.y) / V.cam.k],
                 Q: [r.left + r.width / 2, r.top + r.height / 2], size: [r.width, r.height] };
    }
    // Zielwerte: Weltpunkt P an Bildschirmstelle Q ('exact') bzw. in der Mitte ('center', Maßstab an die Größe angepasst), Maßstab k
    function editorTarget(s, mode) {
        const RD = getRD(); if (!RD || !RD.canvas) return null;
        const r = rectOf(RD.canvas); if (!r) return null;
        const es = RD.canvas.width / r.width;
        let k = s.k, Q = [r.left + r.width / 2, r.top + r.height / 2];
        if (mode === 'exact' && s.Q) Q = s.Q;
        else if (s.size) k = k * Math.min(r.width / s.size[0], r.height / s.size[1]);
        const zoom = clamp(k * es, EZ.min, EZ.max);
        const qd = [(Q[0] - r.left) * es, (Q[1] - r.top) * es];
        const f = unprojP(camOf('editor', RD.canvas), qd[0], qd[1]) || [RD.canvas.width / 2, RD.canvas.height / 2];
        return { zoom: zoom, offsetX: f[0] / zoom - s.P[0], offsetY: f[1] / zoom - s.P[1] };
    }
    function viewTarget(s, mode) {
        const V = global.SmartHomeView; if (!V || !V.canvas) return null;
        const r = rectOf(V.canvas); if (!r) return null;
        const dpr = V.canvas.width / r.width;
        let k = s.k, Q = [r.left + r.width / 2, r.top + r.height / 2];
        if (mode === 'exact' && s.Q) Q = s.Q;
        else if (s.size) k = k * Math.min(r.width / s.size[0], r.height / s.size[1]);
        k = clamp(k, VZ.min, VZ.max);
        const qd = [(Q[0] - r.left) * dpr, (Q[1] - r.top) * dpr];
        const f = unprojP(camOf('view', V.canvas), qd[0], qd[1]) || [V.canvas.width / 2, V.canvas.height / 2];
        return { k: k, x: f[0] / dpr - s.P[0] * k, y: f[1] / dpr - s.P[1] * k };
    }
    const setEditorCam = t => { const RD = getRD(); if (!RD || !t) return; RD.zoom = t.zoom; RD.offsetX = t.offsetX; RD.offsetY = t.offsetY; try { RD.render(); } catch (e) { /* ignore */ } };
    const setViewCam = t => { const V = global.SmartHomeView; if (!V || !t) return; V._anim = null; try { cancelAnimationFrame(V._raf); } catch (e) { /* ignore */ } V.cam = { k: t.k, x: t.x, y: t.y }; try { V.draw(); } catch (e) { /* ignore */ } };
    const sameE = t => { const RD = getRD(); return !!(RD && t && Math.abs(RD.zoom - t.zoom) < 1e-6 && Math.abs(RD.offsetX - t.offsetX) < 1e-4 && Math.abs(RD.offsetY - t.offsetY) < 1e-4); };
    const sameV = t => { const V = global.SmartHomeView; return !!(V && t && !V._anim && Math.abs(V.cam.k - t.k) < 1e-6 && Math.abs(V.cam.x - t.x) < 1e-3 && Math.abs(V.cam.y - t.y) < 1e-3); };

    // 3D-Zustand (2D/3D, Winkel, Ausrichtung) einer Seite einstellen und das Ende der Animationen abwarten.
    // Umgeschaltet wird erst im nächsten Bild: Das 3D-Modul rechnet den Fortschritt aus dem Zeitstempel des Bildes; liefe der Start mitten in
    // einer langen Aufgabe (z. B. dem Öffnen des Editors), läge dieser Zeitstempel VOR dem Start und die Animation würde kurz überschießen.
    const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
    async function setT3(api, t3) {
        const T = T3(); if (!api || !T) return;
        const a0 = api.angles();
        if (api.isOn() === t3.on && api.rotation() === t3.rot && Math.abs(a0.yaw - t3.yaw) < 1e-9 && Math.abs(a0.pitch - t3.pitch) < 1e-9) return;
        await nextFrame();
        const cfg = T.config, ms0 = cfg ? cfg.ms : undefined;
        let rotChanged = false;
        try {
            if (cfg && ms0 !== undefined) cfg.ms = 220;                                             // 2D/3D mit kurzer Überblendung
            const a = api.angles();
            if (Math.abs(a.yaw - t3.yaw) > 1e-9 || Math.abs(a.pitch - t3.pitch) > 1e-9) api.setAngles(t3.yaw, t3.pitch);
            if (api.isOn() !== t3.on) api.set(t3.on);
            if (api.rotation() !== t3.rot) { api.setRotation(t3.rot); rotChanged = true; }
        } finally { if (cfg && ms0 !== undefined) cfg.ms = ms0; }
        const t0 = Date.now();
        while (Date.now() - t0 < 2500 && Math.abs(api.amount() - (t3.on ? 1 : 0)) > 0.002) await sleep(30);
        if (rotChanged) await sleep(Math.max(0, 450 - (Date.now() - t0)));
    }
    // Ziel setzen und festhalten (gegen nachträgliches Einpassen) – bei jedem Bild, und unmittelbar vor dem Zeichnen, wenn sich die Größe der
    // Zeichenfläche ändert (dann passen sich Editor/Ansicht gern selbst ein). Endet nach der Haltezeit oder sobald der Benutzer etwas bedient.
    // Das Ziel wird jedes Mal neu berechnet: Läuft gerade eine 3D-/Dreh-Animation, bleibt der Grundriss dabei an seiner Stelle.
    const HOLD = { cur: null };
    let ro = null;
    function ensureRO() {
        if (ro || typeof ResizeObserver !== 'function') return;
        ro = new ResizeObserver(() => { const h = HOLD.cur; if (h && h.live()) { try { if (!h.same()) h.set(); } catch (e) { /* ignore */ } } });
        const RD = getRD(), V = global.SmartHomeView;
        if (RD && RD.canvas) ro.observe(RD.canvas);
        if (V && V.canvas) ro.observe(V.canvas);
    }
    function holdCam(set, same, tok, tokRef, ms, untilP) {
        ensureRO();                                                                                  // erst jetzt anlegen: nach den Beobachtern von Editor/Ansicht
        const in0 = lastInput, t0 = performance.now();
        let minEnd = t0 + ms, done = false;
        const h = { set: set, same: same, live: () => !done && tokRef() === tok && lastInput === in0 };
        HOLD.cur = h;
        try { set(); } catch (e) { note('Sicht setzen', e.message); }
        setTimeout(() => { if (h.live()) { try { if (!same()) set(); } catch (e) { /* ignore */ } } }, 0);   // nach Aufgaben, die im selben Klick eingeplant wurden (z. B. Übergabe des 3D-Moduls)
        if (untilP && untilP.then) untilP.then(() => { minEnd = Math.max(minEnd, performance.now() + 350); });
        return new Promise(res => {
            const step = now => {
                if (!h.live() || (now >= minEnd && (!untilP || untilP.__done))) { done = true; if (HOLD.cur === h) HOLD.cur = null; res(); return; }
                try { if (!same()) set(); } catch (e) { /* ignore */ }
                requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
        });
    }
    const track = p => { p.__done = false; p.then(() => { p.__done = true; }, () => { p.__done = true; }); return p; };

    // ------------------------------------------------------------------
    // Auswahl (Etage / Raum) einstellen
    // ------------------------------------------------------------------
    function selectInEditor(floorId, roomId) {
        const RD = getRD(), P = getProj();
        if (!RD || !P || !P.floors || !P.floors[floorId]) return false;
        try {
            if (roomId && P.rooms[roomId]) {
                if (RD.floorMode || sid(safe(() => activeRoomId, '')) !== sid(roomId)) {
                    if (RD.floorMode && typeof RD.exitFloorView === 'function') RD.exitFloorView({ silent: true });
                    activeRoomId = roomId;                                                               // wie ein Klick auf den Raumnamen links
                    if (typeof importToEditor === 'function') importToEditor();
                    if (typeof renderEditorProjectSidebar === 'function') renderEditorProjectSidebar();
                    if (typeof updateEditorTitle === 'function') updateEditorTitle();
                }
                return true;
            }
            if (!(RD.floorMode && sid(safe(() => activeFloorId, '')) === sid(floorId)) && typeof RD.enterFloorView === 'function') RD.enterFloorView(floorId);
            return !!RD.floorMode;
        } catch (e) { note('Editor-Auswahl', e.message); return false; }
    }
    function selectInView(floorId, roomId) {
        const V = global.SmartHomeView, m = V && V.model;
        if (!m) return false;
        const floor = (m.floors || []).find(f => sid(f.id) === sid(floorId));
        if (!floor) return false;
        const r0 = roomId ? m.byRoom && m.byRoom[roomId] : null, room = (r0 && sid(r0.floorId) === sid(floor.id)) ? r0 : null;
        try {
            if (room) { if (sid(V.activeRoom) !== sid(room.id) || sid(V.activeFloor) !== sid(floor.id)) V.setRoom(room.id); }
            else if (sid(V.activeFloor) !== sid(floor.id)) V.setFloor(floor.id);
            else if (V.activeRoom) V.showFloor();
        } catch (e) { note('Ansicht-Auswahl', e.message); return false; }
        return true;
    }

    // ------------------------------------------------------------------
    // 1) Übergabe Ansicht ↔ Editor
    // ------------------------------------------------------------------
    let HTOK = 0;
    let suppressNextHandoff = false;
    // Läuft im selben Klick NACH den Handlern des Knopfs (Editor ist dann schon offen bzw. zu) – also vor dem nächsten Bild
    async function toEditor(s) {
        const tok = ++HTOK, T = T3();
        if (!editorOpen()) return;
        selectInEditor(s.floorId, s.roomId);
        let t = null;
        const p3 = track(T && T.editor ? setT3(T.editor, s.t3) : Promise.resolve());
        await holdCam(() => { t = editorTarget(s, 'exact'); setEditorCam(t); }, () => sameE(t), tok, () => HTOK, 900, p3);
        STATE.handoff = { dir: 'toEditor', done: tok === HTOK };
    }
    async function toView(s) {
        const tok = ++HTOK, T = T3();
        if (editorOpen()) return;
        selectInView(s.floorId, s.roomId);
        let t = null;
        const p3 = track(T && T.view ? setT3(T.view, s.t3) : Promise.resolve());
        await holdCam(() => { t = viewTarget(s, 'exact'); setViewCam(t); }, () => sameV(t), tok, () => HTOK, 900, p3);
        STATE.handoff = { dir: 'toView', done: tok === HTOK };
    }
    let handoffWired = false, pending = null;
    function wireHandoff() {
        if (handoffWired) return; handoffWired = true;
        // Erfassen VOR den Handlern (Einfangphase): da ist noch die Ausgangsseite sichtbar
        doc.addEventListener('click', ev => {
            pending = null;
            const t = ev.target && ev.target.closest ? ev.target : null;
            if (!t) return;
            if (t.closest('#btnOpenEditor')) {
                if (editorOpen()) return;
                const s = safe(viewSight, null);
                if (s) pending = { dir: 'toEditor', s: s };
            } else if (t.closest('#editor-close-btn')) {
                if (!editorOpen()) return;
                if (suppressNextHandoff) { suppressNextHandoff = false; return; }                   // Kachel mit Start-Ansicht: keine Übergabe (apply() übernimmt)
                const s = safe(editorSight, null);
                if (s) pending = { dir: 'toView', s: s };
            }
        }, true);
        // Anwenden NACH den Handlern (Aufstiegsphase am Dokument)
        doc.addEventListener('click', () => {
            const job = pending; pending = null;
            if (!job) return;
            if (job.dir === 'toEditor') toEditor(job.s).catch(e => note('Übergabe → Editor', e.message));
            else toView(job.s).catch(e => note('Übergabe → Ansicht', e.message));
        }, false);
    }
    // Editor schließen (wie der Knopf "Editor schließen")
    function closeEditor(withHandoff) {
        if (!editorOpen()) return true;
        const b = $('editor-close-btn');
        if (!b) return false;
        suppressNextHandoff = !withHandoff;
        try { b.click(); } catch (e) { note('Editor schließen', e.message); }
        suppressNextHandoff = false;
        return !editorOpen();
    }

    // ------------------------------------------------------------------
    // 2) Start-Ansicht: erfassen / speichern / entfernen
    // ------------------------------------------------------------------
    function capture(opts) {
        const RD = getRD(), P = getProj();
        if (!RD || !P || !P.floors) return null;
        if (opts && opts.light) {
            const aid = sid(safe(() => activeRoomId, '')), afl = sid(safe(() => activeFloorId, '')), ar = aid ? P.rooms[aid] : null;
            let floorId = RD.floorMode ? afl : (ar ? sid(ar.floorId) : afl);
            if (!floorId || !P.floors[floorId]) floorId = Object.keys(P.floors)[0] || '';
            const T = T3(), t3 = t3Of(T && T.editor);
            return { v: 2, t: Date.now(), floorId: floorId, roomId: (!RD.floorMode && ar) ? aid : null, on: t3.on, rot: t3.rot, yaw: t3.yaw, pitch: t3.pitch, k: null, c: null, size: null };
        }
        const s = safe(editorSight, null);
        if (!s || !s.floorId) return null;
        return { v: 2, t: Date.now(), floorId: s.floorId, roomId: s.roomId, on: s.t3.on, rot: s.t3.rot, yaw: s.t3.yaw, pitch: s.t3.pitch,
                 k: round(s.k, 6), c: [round(s.P[0], 3), round(s.P[1], 3)], size: [round(s.size[0], 1), round(s.size[1], 1)] };
    }
    function persist(P) {
        try { if (typeof saveProject === 'function') saveProject(); else global.localStorage.setItem('project_' + P.meta.id, JSON.stringify(P)); return true; }
        catch (e) { note('Speichern', e.message); return false; }
    }
    function saveCurrent() {
        const P = getProj();
        if (!P) { toast('Kein Projekt geladen.'); return null; }
        const st = capture();
        if (!st) { toast('Die aktuelle Sicht konnte nicht gelesen werden.'); return null; }
        if (!isObj(P.ui)) P.ui = {};
        P.ui.startView = st;
        if (!persist(P)) { toast('Die Start-Ansicht konnte nicht gespeichert werden.'); return null; }
        refreshUI();
        toast('Start-Ansicht gespeichert: ' + describe(cleanState(st), P));
        return st;
    }
    function clear() {
        const P = getProj();
        if (!P || !isObj(P.ui) || !P.ui.startView) { refreshUI(); return false; }
        delete P.ui.startView;
        persist(P); refreshUI();
        toast('Start-Ansicht entfernt. Die Ansicht startet wieder mit der ganzen ersten Etage.');
        return true;
    }
    const current = () => { const P = getProj(); return P ? cleanState(safe(() => P.ui.startView, null)) : null; };

    // ------------------------------------------------------------------
    // Meldung
    // ------------------------------------------------------------------
    function toast(msg) {
        try {
            const old = $('sv-toast'); if (old) old.remove();
            const t = doc.createElement('div'); t.id = 'sv-toast'; t.className = 'sv-toast'; t.setAttribute('role', 'status'); t.textContent = msg; doc.body.appendChild(t);
            setTimeout(() => { if (t.parentNode) t.remove(); }, 4200);
        } catch (e) { /* ignore */ }
    }

    // ------------------------------------------------------------------
    // Editor: Oberfläche ("Allgemeine Optionen" → "Start-Ansicht")
    // ------------------------------------------------------------------
    function injectStyles() {
        if ($('sv-style')) return;
        const st = doc.createElement('style'); st.id = 'sv-style';
        st.textContent = [
            '.sv-status{padding:6px 10px 8px;font-size:12px;line-height:1.5;color:#e8d6d6;pointer-events:none}',
            '.sv-status b{display:block;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;opacity:.6;font-weight:600;margin-top:5px}',
            '.sv-status span{display:block;overflow-wrap:anywhere}',
            '.sv-off{opacity:.4;pointer-events:none}',
            '.sv-toast{position:fixed;z-index:100010;left:50%;bottom:26px;transform:translateX(-50%);max-width:min(520px,92vw);padding:10px 16px;border-radius:10px;background:#222;color:#fff;border:1px solid rgba(255,255,255,.25);font:13px/1.4 "Segoe UI",Arial,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.6)}'
        ].join('\n');
        doc.head.appendChild(st);
    }
    const mk = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    let UIEL = null;
    function installUI() {
        const panel = doc.querySelector('#editor-sidebar-content .sidebar-panel[data-panel="tab3"]');
        if (!panel) return false;
        if (panel.querySelector('.category[data-cat="startview"]')) return true;
        injectStyles();
        const cat = mk('div', 'category'); cat.setAttribute('data-cat', 'startview'); cat.setAttribute('data-prepared', '1');
        const head = mk('div', 'category-header', '🏠 Start-Ansicht'), content = mk('div', 'category-content');
        const status = mk('div', 'sv-status');
        const bSave = mk('div', 'item', '📌 Aktuelle Sicht als Start-Ansicht speichern'), bClear = mk('div', 'item danger', '↺ Start-Ansicht entfernen');
        [bSave, bClear].forEach(b => { b.setAttribute('role', 'button'); b.tabIndex = 0; });
        const act = (b, fn) => { b.addEventListener('click', e => { e.stopPropagation(); fn(); }); b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } }); };
        act(bSave, saveCurrent); act(bClear, clear);
        content.append(status, bSave, bClear);
        cat.append(mk('div', 'cat-anchor'), head, content, mk('div', 'cat-gap'));
        panel.appendChild(cat);
        UIEL = { cat: cat, status: status, bClear: bClear };
        head.addEventListener('click', () => setTimeout(refreshUI, 0));
        try { global.dispatchEvent(new Event('resize')); } catch (e) { /* ignore */ }               // die gestapelten Kategorien berechnen ihre Höhen neu
        refreshUI();
        return true;
    }
    function refreshUI() {
        if (!UIEL || !UIEL.cat.isConnected) return;
        const P = getProj(), saved = current();
        const cur = safe(() => describe(cleanState(capture({ light: true })), P), '–');
        UIEL.status.replaceChildren();
        const l1 = mk('b', '', 'Aktuelle Sicht im Editor'), v1 = mk('span', '', cur);
        const l2 = mk('b', '', 'Gespeicherte Start-Ansicht');
        const v2 = mk('span', '', saved ? describe(saved, P) + (saved.t ? ' – gespeichert am ' + new Date(saved.t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '') : 'keine (die Ansicht startet mit der ganzen ersten Etage)');
        UIEL.status.append(l1, v1, l2, v2);
        UIEL.bClear.classList.toggle('sv-off', !saved);
    }

    // ------------------------------------------------------------------
    // Ansicht: Start-Ansicht anwenden
    // ------------------------------------------------------------------
    async function waitFor(cond, ms, step) {
        const t0 = Date.now();
        while (Date.now() - t0 < ms) { if (safe(cond, false)) return true; await sleep(step || 40); }
        return !!safe(cond, false);
    }
    const result = (ok, reason, extra) => { const r = Object.assign({ applied: !!ok, reason: reason || '' }, extra || {}); STATE.last = r; try { doc.dispatchEvent(new CustomEvent('SmartHomeStartView:applied', { detail: r })); } catch (e) { /* ignore */ } return r; };

    // Format 1 (ältere Einträge): Zoom relativ zur Einpassung der Ansicht
    function targetV1(st, room) {
        const V = global.SmartHomeView, fit = safe(() => V._target(), null);
        if (!fit) return { t: null, zoomed: false };
        const b = room && room.bounds ? room.bounds : safe(() => V._boundsOf(V._floorRooms()), null);
        const want = (Math.abs(st.rel - 1) > 0.005 || Math.hypot(st.d[0], st.d[1]) > 0.5);
        if (!b || !want) return { t: fit, zoomed: false };
        const bw = Math.max(1, b.maxX - b.minX), bh = Math.max(1, b.maxY - b.minY), tol = room ? 0.04 : 0.15;
        const same = !st.size || (Math.abs(bw - st.size[0]) <= tol * Math.max(bw, st.size[0]) + 1 && Math.abs(bh - st.size[1]) <= tol * Math.max(bh, st.size[1]) + 1);
        if (!same) return { t: fit, zoomed: false };
        const dpr = V._dpr || 1, cam = camOf('view', V.canvas), C = [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
        const U = projP(cam, (C[0] * fit.k + fit.x) * dpr, (C[1] * fit.k + fit.y) * dpr);
        const k = clamp(st.rel * fit.k, VZ.min, VZ.max), W = [C[0] + st.d[0], C[1] + st.d[1]], q = unprojP(cam, U[0], U[1]);
        return q ? { t: { k: k, x: q[0] / dpr - W[0] * k, y: q[1] / dpr - W[1] * k }, zoomed: true } : { t: fit, zoomed: false };
    }

    async function apply(opts) {
        opts = opts || {};
        const tok = ++HTOK, V = global.SmartHomeView;
        if (!V || !V.model || !V.canvas || typeof V.setRoom !== 'function') return result(false, 'Ansicht nicht bereit');
        const st = startFor(V.projectId);
        if (editorOpen()) {
            if (opts.auto) return result(false, 'Editor ist geöffnet');
            closeEditor(!st);                                                                         // Kachel: immer die Ansicht; ohne Start-Ansicht mit der Sicht des Editors
            if (editorOpen()) return result(false, 'Editor ließ sich nicht schließen');
            if (!st) return result(false, 'keine Start-Ansicht', { editorClosed: true });
            await sleep(0);
        }
        if (!(V.canvas.clientWidth > 0 && V.canvas.clientHeight > 0)) return result(false, 'Ansicht nicht sichtbar');
        if (!st) return result(false, 'keine Start-Ansicht');
        const m = V.model, floor = (m.floors || []).find(f => sid(f.id) === st.floorId);
        if (!floor) return result(false, 'Etage nicht mehr vorhanden');
        const r0 = st.roomId ? m.byRoom[st.roomId] : null, room = (r0 && sid(r0.floorId) === sid(floor.id)) ? r0 : null;

        // 1) Etage / Raum
        selectInView(floor.id, room ? room.id : null);

        // 2) 2D/3D, Winkel, Ausrichtung
        const T = T3();
        if (T && T.view) {
            if (!V.__t3d) await waitFor(() => V.__t3d, 4000, 100);                                   // Anbindung des 3D-Moduls an die Ansicht
            if (tok !== HTOK) return result(false, 'abgelöst');
            await setT3(T.view, { on: st.on, rot: st.rot, yaw: st.yaw, pitch: st.pitch });
            await sleep(40);
            if (tok !== HTOK) return result(false, 'abgelöst');
        } else if (st.on || st.rot) note('3D', 'Das 3D-Modul fehlt: nur Etage/Raum und Zoom werden angewendet.');

        // 3) Zoom und Ausschnitt
        if (st.v === 2) {
            if (!(st.k > 0) || !st.c || (st.roomId && !room)) {                                       // ohne Maßstab oder Raum gelöscht: Einpassung
                safe(() => V._fit(true)); return result(true, 'Einpassung', { zoom: false });
            }
            const s = { k: st.k, P: st.c, size: st.size };
            let t = viewTarget(s, 'center');
            if (t && typeof V._animateTo === 'function' && opts.animate !== false) {
                V._animateTo(t);                                                                      // sanft hinzoomen …
                const in0 = lastInput;
                await sleep(330);
                if (tok !== HTOK || lastInput !== in0) return result(true, '', { zoom: true });
            }
            await holdCam(() => { t = viewTarget(s, 'center'); setViewCam(t); }, () => sameV(t), tok, () => HTOK, 500);   // … und festhalten
            return result(true, '', { zoom: true });
        }
        const r1 = targetV1(st, room);
        if (!r1.t) { safe(() => V._fit(true)); return result(true, 'ohne Zoom'); }
        if (typeof V._animateTo === 'function') V._animateTo(r1.t); else setViewCam(r1.t);
        return result(true, r1.zoomed ? '' : 'Einpassung', { zoom: r1.zoomed });
    }
    // Kachel/Kiosk: immer die Ansicht zeigen (Editor schließen), dann Start-Ansicht
    const showView = () => apply({});

    // Beim Laden einmal anwenden – sobald Ansicht und 3D-Modul bereit sind
    let autoDone = false;
    function autoApply() {
        if (autoDone) return; autoDone = true;
        const t0 = Date.now(), in0 = lastInput;
        const tick = () => {
            if (lastInput !== in0) return;
            const V = global.SmartHomeView;
            if (V && V.model && V.canvas && V.canvas.clientWidth > 0 && V.canvas.clientHeight > 0) {
                if (editorOpen() || !startFor(V.projectId)) return;
                if (T3() && !V.__t3d && Date.now() - t0 < 6000) { setTimeout(tick, 150); return; }
                apply({ auto: true }).catch(e => note('Start', e.message));
                return;
            }
            if (Date.now() - t0 < 20000) setTimeout(tick, 150);
        };
        tick();
    }
    global.addEventListener('message', ev => {
        const d = ev && ev.data;
        if (!d || d.type !== 'smarthome-startview-apply') return;
        if (ev.origin && ev.origin !== 'null' && global.location && ev.origin !== global.location.origin) return;
        apply({}).catch(e => note('Nachricht', e.message));
    });

    // ------------------------------------------------------------------
    // Hilfe
    // ------------------------------------------------------------------
    const HELP_CHAPTER = {
        id: 'g-startview', app: 'both', icon: '🏠', title: 'Start-Ansicht und Wechsel Ansicht ↔ Editor', kw: 'start ansicht startansicht kiosk kachel standard etage raum 3d kippen drehen zoom merken oeffnen wechsel uebergabe editor schliessen',
        blocks: [
            { p: 'Die **Start-Ansicht** legt fest, was die **SmartHome-Ansicht** zeigt, wenn du im Kiosk die **SmartHome-Kachel** wählst – zum Beispiel das Wohnzimmer in 3D mit einem bestimmten Blickwinkel.' },
            { h: 'Festlegen (im Editor)' },
            { ol: ['Stelle im **Editor** die gewünschte Sicht ein: **Etage** (Etagenansicht) oder **Raum**, **2D oder 3D**, **Drehen und Kippen**, **↻ 90°**, Zoom und Ausschnitt.',
                   'Öffne rechts den Reiter **Allgemeine Optionen** und darin die Kategorie **Start-Ansicht**.',
                   'Klicke **Aktuelle Sicht als Start-Ansicht speichern**. Darüber siehst du, was gespeichert würde und was gerade gespeichert ist.'] },
            { h: 'Was gespeichert wird' },
            { ul: ['Die **Etage** bzw. der **Raum**, den du im Editor siehst (in der Etagenansicht: die ganze Etage).',
                   '**2D oder 3D**, die beiden **3D-Winkel** (Drehen, Kippen) und die **Ausrichtung** in 90°-Schritten.',
                   '**Zoom und Ausschnitt** so, wie du sie siehst: der Punkt in der Bildmitte und der Maßstab. Ist das Fenster später anders groß (z. B. im Kiosk), wird der Maßstab passend angepasst.'] },
            { h: 'Wann sie gezeigt wird' },
            { ul: ['Jedes Mal, wenn du im **Kiosk** die SmartHome-Kachel wählst, und beim **Laden** der SmartHome-Seite.',
                   'Die Kachel zeigt **immer die Ansicht**: War der Editor beim Schließen des Kiosk-Fensters noch offen, wird er beim nächsten Öffnen geschlossen.',
                   'Danach navigierst und zoomst du wie gewohnt; **Gesamt** zeigt weiter die ganze Etage.'] },
            { h: 'Wechsel zwischen Ansicht und Editor' },
            { p: '**Editor öffnen** und **Editor schließen** übernehmen die Sicht genau: dieselbe Etage bzw. derselbe Raum, 2D/3D, Drehen, Kippen, ↻ 90°, Zoom und Ausschnitt – der Grundriss bleibt an derselben Stelle des Bildschirms. Ist die Ausrichtung verschieden, siehst du kurz die Drehung. Im Editor gelten seine Zoomgrenzen (0,2× bis 4×).' },
            { tip: 'Beispiel: Im Editor das Wohnzimmer wählen, **3D** einschalten, Kippen und Drehen einstellen, etwas hineinzoomen und speichern. Ab dann öffnet die Kachel genau diese Sicht.' },
            { warn: 'Die Start-Ansicht gehört zum **Projekt** und steckt im Projekt-JSON (Export/Sicherung). Wird der Raum gelöscht, zeigt die Ansicht die ganze Etage; wird die Etage gelöscht, bleibt sie wie sie ist. **Start-Ansicht entfernen** setzt alles zurück.' },
            { show: [{ label: 'Start-Ansicht zeigen', sel: '.category[data-cat="startview"] > .category-header', tab: 'tab3' }] }
        ]
    };
    const REL_ID = '2026.12.27.2';
    const HELP = { comp: false, chap: false, rel: false };
    function integrateHelp() {
        const H = global.SmartHomeHelp;
        if (!H) return false;
        try {
            if (!HELP.comp && typeof H.registerComponent === 'function') {
                HELP.comp = true;
                H.registerComponent({ id: 'startview', file: 'smarthome.startview.js', label: 'Start-Ansicht', role: 'Start-Ansicht, Wechsel Ansicht ↔ Editor', expected: VERSION, applies: () => true, detect: () => VERSION,
                                      serverEval: t => { const m = /const VERSION = '([^']+)'/.exec(t); return m ? m[1] : null; } });
            }
            if (!HELP.chap && Array.isArray(H.chapters)) {
                HELP.chap = true;
                if (!H.chapters.some(c => c.id === HELP_CHAPTER.id)) { const i = H.chapters.findIndex(c => c.id === 'e-right'); H.chapters.splice(i >= 0 ? i + 1 : H.chapters.length, 0, HELP_CHAPTER); }
                const er = H.chapters.find(c => c.id === 'e-right');
                if (er && Array.isArray(er.blocks)) er.blocks.forEach(b => { if (b && b.table && Array.isArray(b.table.rows)) b.table.rows.forEach(r => { if (r[0] === 'Allgemeine Optionen' && String(r[1]).indexOf('Start-Ansicht') < 0) r[1] = String(r[1]) + ', **Start-Ansicht** (Sicht für die Kiosk-Kachel festlegen)'; }); });
            }
            if (!HELP.rel && Array.isArray(H.releases)) {
                // eigener Eintrag (nicht in den des Designers einhängen: Wer zuerst lädt, würde sonst den Eintrag des anderen verdrängen)
                if (!H.releases.some(r => r.id === REL_ID)) H.releases.unshift({ id: REL_ID, title: 'Start-Ansicht und Wechsel Ansicht ↔ Editor', date: '27.12.2026', items: [
                    ['new', 'Editor', '**Start-Ansicht**: Im Reiter „Allgemeine Optionen“ lässt sich die aktuelle Sicht (Etage oder Raum, 2D/3D, Drehen, Kippen, ↻ 90°, Zoom und Ausschnitt) als Start-Ansicht speichern.'],
                    ['new', 'Ansicht', 'Die SmartHome-Ansicht zeigt die Start-Ansicht beim Laden und – im Kiosk – bei jedem Öffnen der SmartHome-Kachel. Die Kachel zeigt immer die Ansicht, auch wenn der Editor zuletzt offen war.'],
                    ['imp', 'Allgemein', '**Editor öffnen/schließen** übernimmt die Sicht genau (Etage/Raum, 2D/3D, Drehen, Kippen, ↻ 90°, Zoom, Ausschnitt): Der Grundriss bleibt an derselben Stelle.']] });
                HELP.rel = true;
            }
        } catch (e) { note('Hilfe', e.message); }
        return HELP.comp && HELP.chap && HELP.rel;
    }

    // ------------------------------------------------------------------
    // Start
    // ------------------------------------------------------------------
    let wired = false;
    function boot() {
        try { installUI(); } catch (e) { note('Oberfläche', e.message); }
        try { integrateHelp(); } catch (e) { /* ignore */ }
        if (!wired) {
            wired = true;
            wireHandoff();
            const ob = $('btnOpenEditor'); if (ob) ob.addEventListener('click', () => { setTimeout(refreshUI, 700); setTimeout(refreshUI, 1800); });
            doc.querySelectorAll('#editor-sidebar-tabs button').forEach(b => b.addEventListener('click', () => setTimeout(refreshUI, 50)));
            autoApply();
        }
    }

    global.SmartHomeStartView = {
        version: VERSION, has: () => !!(current() || startFor(safe(() => global.SmartHomeView.projectId, null))), get: () => current() || startFor(safe(() => global.SmartHomeView.projectId, null)),
        describe: describe, capture: capture, saveCurrent: saveCurrent, clear: clear, apply: apply, showView: showView, get active() { return true; },
        _log: LOG, _state: STATE, _refresh: boot, _sight: { editor: editorSight, view: viewSight }
    };

    boot();
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
    global.addEventListener('load', () => { boot(); setTimeout(boot, 800); setTimeout(boot, 2500); setTimeout(boot, 5000); });
})(window);
