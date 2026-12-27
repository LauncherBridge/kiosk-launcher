/* ============================================================================
 * smarthome.startview.js  –  Start-Ansicht (Zusatzmodul, Version 1.0)
 *
 * Einbindung: genau EINE Zeile in smarthome/index.html, NACH smarthome.3d.js und smarthome.help.js (und smarthome.designer.js):
 *     <script src="smarthome.startview.js"></script>
 * Es werden keine bestehenden Dateien verändert; das Modul hängt sich zur Laufzeit ein.
 *
 * Idee: Der Editor merkt sich EINE Sicht als Start-Ansicht. Die SmartHome-ANSICHT zeigt sie, wenn die Seite lädt und – im Kiosk – jedes Mal,
 * wenn die SmartHome-Kachel gewählt wird. Eine Start-Ansicht umfasst genau das, was man im Editor einstellt:
 *   Etage (Etagenansicht) oder Einzelraum · 2D/3D · Drehen und Kippen (3D-Regler) · Ausrichtung in 90°-Schritten (↻ 90°) · Zoom und Ausschnitt.
 *
 * Festlegen: Editor → rechte Seitenleiste → Reiter "Allgemeine Optionen" → Kategorie "Start-Ansicht" → "Aktuelle Sicht als Start-Ansicht speichern".
 *
 * Speicherort: im Projekt, unter  project.ui.startView  (wie die übrigen reinen Anzeige-Einstellungen "ui"). Sie ist damit Teil des Projekt-JSON
 *   (Export/Sicherung) und wird je Projekt gemerkt. Der Undo-Verlauf des Editors ignoriert "ui": Speichern erzeugt keinen Undo-Schritt.
 *   { v:1, t, floorId, roomId|null, on, rot, yaw, pitch, rel, d:[dx,dy], size:[w,h] }
 *   rel  = Zoom relativ zur Einpassung (1 = der Inhalt füllt die nutzbare Fläche maximal; 2 = doppelt so groß)
 *   d    = Verschiebung des Bildmittelpunkts gegenüber der Mitte des Inhalts, in Weltkoordinaten
 *   size = Größe des Inhalts beim Speichern (Etage bzw. Raum); weicht sie später stark ab (Raum umgebaut), gilt nur die Einpassung
 *   Der Zoom wird nicht als Pixelwert gemerkt: Editor (mit Seitenleisten) und Ansicht haben unterschiedlich viel Platz.
 *
 * Anwenden (Ansicht): Etage/Raum wählen → 3D, Drehung und Winkel setzen → warten, bis die Animationen fertig sind → Zoom/Ausschnitt animiert einstellen.
 *   Solange der Editor geöffnet ist, wird nichts verändert. Hat der Benutzer vor dem Laden schon etwas angefasst, wird beim Laden nichts angewendet.
 *   Fehlen Etage oder Raum (gelöscht), bleibt die Ansicht, wie sie ist.
 *
 * API: SmartHomeStartView.version · has() · get() · describe(state) · capture() · saveCurrent() · clear() · apply({force}) · active
 * Kiosk: Beim erneuten Öffnen der Kachel ruft die Kiosk-Seite SmartHomeStartView.apply() im SmartHome-Rahmen auf
 *        (oder sendet postMessage({ type: 'smarthome-startview-apply' })).
 * ========================================================================== */
(function (global) {
    'use strict';
    if (global.SmartHomeStartView) return;

    const VERSION = '1.0';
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
    const STATE = { last: null };

    const getRD = () => (typeof RoomDesigner !== 'undefined' ? RoomDesigner : null);          // const im Editor: nicht über window erreichbar
    const getProj = () => safe(() => (typeof project !== 'undefined' && project && project.meta && project.rooms) ? project : null, null);
    const T3 = () => global.Smarthome3D || null;
    const editorOpen = () => !!(doc.body && doc.body.classList.contains('editor-mode'));

    // ------------------------------------------------------------------
    // Daten
    // ------------------------------------------------------------------
    function rawProject(id) {
        try { const s = id ? global.localStorage.getItem('project_' + id) : null; return s ? JSON.parse(s) : null; } catch (e) { return null; }
    }
    function cleanState(s) {
        if (!isObj(s) || !s.floorId) return null;
        const rot = ((Math.round((num(s.rot) || 0) / 90) * 90) % 360 + 360) % 360;
        const yaw = num(s.yaw), pitch = num(s.pitch), rel = num(s.rel);
        const d = Array.isArray(s.d) && num(s.d[0]) !== null && num(s.d[1]) !== null ? [num(s.d[0]), num(s.d[1])] : [0, 0];
        const size = Array.isArray(s.size) && num(s.size[0]) > 0 && num(s.size[1]) > 0 ? [num(s.size[0]), num(s.size[1])] : null;
        return { v: 1, t: num(s.t) || 0, floorId: sid(s.floorId), roomId: s.roomId ? sid(s.roomId) : null, on: !!s.on, rot: rot,
                 yaw: yaw === null ? 30 : clamp(yaw, -180, 180), pitch: pitch === null ? 52 : clamp(pitch, 5, 85),
                 rel: rel > 0 ? clamp(rel, 0.02, 50) : 1, d: d, size: size };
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
        if (Math.abs(st.rel - 1) > 0.03) parts.push('Zoom ' + dec(round(st.rel, 1)) + '×');
        return parts.join(' · ');
    }

    // ------------------------------------------------------------------
    // Kamera-Umrechnung (Editor und Ansicht): derselbe Bildschirmpunkt wie in der Einpassung
    // ------------------------------------------------------------------
    const camOf = (host, canvas) => { const T = T3(); return (T && typeof T._cam === 'function' && canvas) ? safe(() => T._cam(host, canvas), null) : null; };
    const projP = (cam, x, y) => { const T = T3(); return (cam && T && typeof T._proj === 'function') ? T._proj(cam, x, y, 0) : [x, y]; };
    const unprojP = (cam, x, y) => { const T = T3(); return (cam && T && typeof T._unprojAt === 'function') ? T._unprojAt(cam, x, y, 0) : [x, y]; };

    // ------------------------------------------------------------------
    // Editor: aktuelle Sicht lesen
    // ------------------------------------------------------------------
    function editorBounds(RD) {
        const P = getProj(), pts = [], aid = sid(safe(() => activeRoomId, ''));
        const add = src => (src || []).forEach(p => { if (p && Number.isFinite(+p.x) && Number.isFinite(+p.y)) pts.push([+p.x, +p.y]); });
        if (RD.floorMode && typeof RD._floorRoomIds === 'function' && P) RD._floorRoomIds().forEach(rid => add(String(rid) === aid ? RD.points : (P.rooms[rid] && P.rooms[rid].points)));
        else add(RD.points);
        if (!pts.length) return null;
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        return { x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), y0: Math.min.apply(null, ys), y1: Math.max.apply(null, ys) };
    }
    // Einpassung des Editors (Zoom und Lage), mit der eigenen Logik des Editors ermittelt. Danach wird der alte Zustand wiederhergestellt.
    function editorFit(RD) {
        const keep = { z: RD.zoom, ox: RD.offsetX, oy: RD.offsetY, fk: RD._fitKey, kf: RD._keepFloorView };
        try {
            RD._keepFloorView = false;
            if (RD.floorMode) { if (typeof RD.centerViewOnFloor !== 'function') return null; RD.centerViewOnFloor(); }
            else {
                if (typeof RD.centerView !== 'function') return null;
                RD._fitKey = null; RD.centerView();
                if (RD._fitKey === null || RD._fitKey === undefined) return null;                // dieser Editor passt Räume nicht selbst ein
            }
            return { z: RD.zoom, ox: RD.offsetX, oy: RD.offsetY };
        } catch (e) { note('Einpassung', e.message); return null; }
        finally {
            RD.zoom = keep.z; RD.offsetX = keep.ox; RD.offsetY = keep.oy; RD._fitKey = keep.fk; RD._keepFloorView = keep.kf;
            try { RD.render(); } catch (e) { /* ignore */ }
        }
    }
    function capture(opts) {
        const RD = getRD(), P = getProj();
        if (!RD || !P || !P.floors) return null;
        const aid = sid(safe(() => activeRoomId, '')), afl = sid(safe(() => activeFloorId, '')), ar = aid ? P.rooms[aid] : null;
        const inFloor = !!RD.floorMode;
        let floorId = inFloor ? afl : (ar ? sid(ar.floorId) : afl);
        if (!floorId || !P.floors[floorId]) floorId = Object.keys(P.floors)[0] || '';
        if (!floorId) return null;
        const T = T3(), E = T && T.editor, ang = E && typeof E.angles === 'function' ? E.angles() : { yaw: 30, pitch: 52 };
        const st = { v: 1, t: Date.now(), floorId: floorId, roomId: (!inFloor && ar) ? aid : null, on: !!(E && E.isOn && E.isOn()), rot: E && E.rotation ? E.rotation() : 0,
                     yaw: ang.yaw, pitch: ang.pitch, rel: 1, d: [0, 0], size: null };
        if (opts && opts.light) return st;
        try {
            const b = editorBounds(RD);
            if (b && b.x1 > b.x0 && b.y1 > b.y0 && RD.canvas && RD.zoom > 0) {
                st.size = [round(b.x1 - b.x0, 2), round(b.y1 - b.y0, 2)];
                const fit = editorFit(RD);
                if (fit && fit.z > 0) {
                    const cam = camOf('editor', RD.canvas), C = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
                    const U = projP(cam, (C[0] + fit.ox) * fit.z, (C[1] + fit.oy) * fit.z);             // Bildschirmpunkt der Inhaltsmitte in der Einpassung
                    const q = unprojP(cam, U[0], U[1]);                                                   // … welcher Weltpunkt liegt dort jetzt?
                    if (q) { st.rel = round(RD.zoom / fit.z, 4); st.d = [round(q[0] / RD.zoom - RD.offsetX - C[0], 2), round(q[1] / RD.zoom - RD.offsetY - C[1], 2)]; }
                }
            }
        } catch (e) { note('Zoom', e.message); }
        return st;
    }

    // ------------------------------------------------------------------
    // Editor: speichern / entfernen
    // ------------------------------------------------------------------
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
        toast('Start-Ansicht gespeichert: ' + describe(st, P));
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
        const cur = safe(() => describe(capture({ light: true }), P), '–');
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
    let TOK = 0;
    const result = (ok, reason, extra) => { const r = Object.assign({ applied: !!ok, reason: reason || '' }, extra || {}); STATE.last = r; try { doc.dispatchEvent(new CustomEvent('SmartHomeStartView:applied', { detail: r })); } catch (e) { /* ignore */ } return r; };

    async function apply(opts) {
        opts = opts || {};
        const tok = ++TOK, V = global.SmartHomeView;
        if (!V || !V.model || !V.canvas || typeof V.setRoom !== 'function') return result(false, 'Ansicht nicht bereit');
        if (!opts.force && editorOpen()) return result(false, 'Editor ist geöffnet');
        if (!(V.canvas.clientWidth > 0 && V.canvas.clientHeight > 0)) return result(false, 'Ansicht nicht sichtbar');
        const st = startFor(V.projectId);
        if (!st) return result(false, 'keine Start-Ansicht');
        const m = V.model, floor = (m.floors || []).find(f => sid(f.id) === st.floorId);
        if (!floor) return result(false, 'Etage nicht mehr vorhanden');
        const r0 = st.roomId ? m.byRoom[st.roomId] : null, room = (r0 && sid(r0.floorId) === sid(floor.id)) ? r0 : null;

        // 1) Etage / Raum
        if (room) V.setRoom(room.id);
        else if (sid(V.activeFloor) !== sid(floor.id)) V.setFloor(floor.id);
        else if (V.activeRoom) V.showFloor();

        // 2) 2D/3D, Winkel, Ausrichtung (die Animationen laufen sofort bzw. kurz)
        const T = T3(), H = T && T.view;
        let rotChanged = false, tRot = 0;
        if (H) {
            if (!V.__t3d) await waitFor(() => V.__t3d, 4000, 100);                                       // Anbindung des 3D-Moduls an die Ansicht
            if (tok !== TOK) return result(false, 'abgelöst');
            const cfg = T.config, ms0 = cfg ? cfg.ms : undefined;
            try {
                if (cfg && ms0 !== undefined) cfg.ms = 1;                                                // Kippen ohne Wartezeit
                if (st.on) H.setAngles(st.yaw, st.pitch);
                if (H.isOn() !== st.on) H.set(st.on);
                if (H.rotation() !== st.rot) { H.setRotation(st.rot); rotChanged = true; tRot = Date.now(); }
            } finally { if (cfg && ms0 !== undefined) cfg.ms = ms0; }
            await waitFor(() => Math.abs(H.amount() - (st.on ? 1 : 0)) < 0.002, 2500, 40);
            if (rotChanged) { const rest = 450 - (Date.now() - tRot); if (rest > 0) await sleep(rest); }
            await sleep(40);
            if (tok !== TOK) return result(false, 'abgelöst');
        } else if (st.on || st.rot) note('3D', 'Das 3D-Modul fehlt: nur Etage/Raum und Zoom werden angewendet.');

        // 3) Zoom und Ausschnitt
        const fit = safe(() => V._target(), null);
        if (!fit) { safe(() => V._fit(true)); return result(true, 'ohne Zoom'); }
        let target = fit, zoomed = false;
        try {
            const b = room && room.bounds ? room.bounds : V._boundsOf(V._floorRooms());
            const want = (Math.abs(st.rel - 1) > 0.005 || Math.hypot(st.d[0], st.d[1]) > 0.5);
            if (b && want) {
                const bw = Math.max(1, b.maxX - b.minX), bh = Math.max(1, b.maxY - b.minY), tol = room ? 0.04 : 0.15;
                const same = !st.size || (Math.abs(bw - st.size[0]) <= tol * Math.max(bw, st.size[0]) + 1 && Math.abs(bh - st.size[1]) <= tol * Math.max(bh, st.size[1]) + 1);
                if (same) {
                    const dpr = V._dpr || 1, cam = camOf('view', V.canvas), C = [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
                    const U = projP(cam, (C[0] * fit.k + fit.x) * dpr, (C[1] * fit.k + fit.y) * dpr);   // Bildschirmpunkt der Inhaltsmitte in der Einpassung
                    const k = clamp(st.rel * fit.k, 0.02, 12), W = [C[0] + st.d[0], C[1] + st.d[1]], q = unprojP(cam, U[0], U[1]);
                    if (q) { target = { k: k, x: q[0] / dpr - W[0] * k, y: q[1] / dpr - W[1] * k }; zoomed = true; }
                }
            }
        } catch (e) { note('Zoom', e.message); target = fit; }
        if (typeof V._animateTo === 'function') V._animateTo(target); else { V.cam = target; safe(() => V.draw()); }
        return result(true, zoomed ? '' : 'Einpassung', { zoom: zoomed });
    }

    // Beim Laden einmal anwenden – sobald Ansicht und 3D-Modul bereit sind
    let touched = false, autoDone = false;
    ['pointerdown', 'wheel', 'keydown', 'touchstart'].forEach(t => doc.addEventListener(t, () => { touched = true; }, { capture: true, passive: true }));
    function autoApply() {
        if (autoDone) return; autoDone = true;
        const t0 = Date.now();
        const tick = () => {
            if (touched) return;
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
        apply().catch(e => note('Nachricht', e.message));
    });

    // ------------------------------------------------------------------
    // Hilfe
    // ------------------------------------------------------------------
    const HELP_CHAPTER = {
        id: 'g-startview', app: 'both', icon: '🏠', title: 'Start-Ansicht festlegen', kw: 'start ansicht startansicht kiosk kachel standard etage raum 3d kippen drehen zoom merken oeffnen',
        blocks: [
            { p: 'Die **Start-Ansicht** legt fest, was die **SmartHome-Ansicht** zeigt, wenn du im Kiosk die **SmartHome-Kachel** wählst – zum Beispiel das Wohnzimmer in 3D mit einem bestimmten Blickwinkel.' },
            { h: 'Festlegen (im Editor)' },
            { ol: ['Stelle im **Editor** die gewünschte Sicht ein: **Etage** (Etagenansicht) oder **Raum**, **2D oder 3D**, **Drehen und Kippen**, **↻ 90°**, Zoom und Ausschnitt.',
                   'Öffne rechts den Reiter **Allgemeine Optionen** und darin die Kategorie **Start-Ansicht**.',
                   'Klicke **Aktuelle Sicht als Start-Ansicht speichern**. Darüber siehst du, was gespeichert würde und was gerade gespeichert ist.'] },
            { h: 'Was gespeichert wird' },
            { ul: ['Die **Etage** bzw. der **Raum**, den du im Editor siehst (in der Etagenansicht: die ganze Etage).',
                   '**2D oder 3D**, die beiden **3D-Winkel** (Drehen, Kippen) und die **Ausrichtung** in 90°-Schritten.',
                   '**Zoom und Ausschnitt** – als Vielfaches der Einpassung, weil Editor (mit Seitenleisten) und Ansicht unterschiedlich viel Platz haben.'] },
            { h: 'Wann sie gezeigt wird' },
            { ul: ['Jedes Mal, wenn du im **Kiosk** die SmartHome-Kachel wählst, und beim **Laden** der SmartHome-Seite.',
                   'Nicht, solange der **Editor** geöffnet ist. Hast du in der Ansicht schon etwas bedient, bevor die Seite fertig geladen war, wird beim Laden nichts verändert.',
                   'Danach navigierst und zoomst du wie gewohnt; **Gesamt** zeigt weiter die ganze Etage.'] },
            { tip: 'Beispiel: Im Editor das Wohnzimmer wählen, **3D** einschalten, Kippen und Drehen einstellen, etwas hineinzoomen und speichern. Ab dann öffnet die Kachel genau diese Sicht.' },
            { warn: 'Die Start-Ansicht gehört zum **Projekt** und steckt im Projekt-JSON (Export/Sicherung). Wird der Raum später stark umgebaut oder gelöscht, zeigt die Ansicht nur noch die Einpassung bzw. – bei einer gelöschten Etage – wie bisher die erste Etage. **Start-Ansicht entfernen** setzt alles zurück.' },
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
                H.registerComponent({ id: 'startview', file: 'smarthome.startview.js', label: 'Start-Ansicht', role: 'Start-Ansicht im Kiosk', expected: VERSION, applies: () => true, detect: () => VERSION,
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
                if (!H.releases.some(r => r.id === REL_ID)) H.releases.unshift({ id: REL_ID, title: 'Start-Ansicht', date: '27.12.2026', items: [
                    ['new', 'Editor', '**Start-Ansicht**: Im Reiter „Allgemeine Optionen“ lässt sich die aktuelle Sicht (Etage oder Raum, 2D/3D, Drehen, Kippen, ↻ 90°, Zoom und Ausschnitt) als Start-Ansicht speichern.'],
                    ['new', 'Ansicht', 'Die SmartHome-Ansicht zeigt die Start-Ansicht beim Laden und – im Kiosk – bei jedem Öffnen der SmartHome-Kachel.']] });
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
            const ob = $('btnOpenEditor'); if (ob) ob.addEventListener('click', () => { setTimeout(refreshUI, 700); setTimeout(refreshUI, 1800); });
            doc.querySelectorAll('#editor-sidebar-tabs button').forEach(b => b.addEventListener('click', () => setTimeout(refreshUI, 50)));
            autoApply();
        }
    }

    global.SmartHomeStartView = {
        version: VERSION, has: () => !!(current() || startFor(safe(() => global.SmartHomeView.projectId, null))), get: () => current() || startFor(safe(() => global.SmartHomeView.projectId, null)),
        describe: describe, capture: capture, saveCurrent: saveCurrent, clear: clear, apply: apply, get active() { return true; }, _log: LOG, _state: STATE, _refresh: boot
    };

    boot();
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
    global.addEventListener('load', () => { boot(); setTimeout(boot, 800); setTimeout(boot, 2500); setTimeout(boot, 5000); });
})(window);
