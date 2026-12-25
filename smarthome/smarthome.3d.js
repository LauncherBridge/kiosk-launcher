/* ============================================================================
 * smarthome.3d.js  –  3D-Kippsicht für Editor und SmartHome-Ansicht (Zusatzmodul)
 *
 * Einbindung: genau EINE Zeile in index.html, NACH smarthome.ui.js (und damit nach editor.js und view.js):
 *     <script src="smarthome.3d.js"></script>
 * Es werden keine bestehenden Dateien verändert. Das Modul hängt sich zur Laufzeit ein.
 *
 * Was es tut
 *   - Editor:  Knopf "3D" im Canvas-Werkzeug neben GRID. Ansicht: Knopf "3D" in der Kopfleiste neben "Gesamt".
 *   - Klick: Der Raum bzw. die Etage kippt animiert nach hinten (Parallelprojektion, Standard 55°). Zweiter Klick: zurück.
 *   - Wände bekommen Höhe und sind halbtransparent: hintere Wände sichtbar, vordere fast durchsichtig (nur Kontur), damit nichts verdeckt wird.
 *     Türen = Öffnung mit Sturz, Fenster = Brüstung/Sturz mit Glas, Dachfenster = keine Lücke in der Wand.
 *   - Bewegen, Zoomen, Klicken, Ziehen, Kontextmenü und Touch arbeiten unverändert: Eingabekoordinaten werden in die
 *     ungekippte Ebene zurückgerechnet, bevor Editor bzw. Ansicht sie sehen. Ausgeschaltet verhält sich alles exakt wie vorher.
 *   - Beschriftungen und Symbole bleiben aufrecht (nicht gestaucht).
 *
 * Einstellungen (zur Laufzeit änderbar): Smarthome3D.config
 *     angle (Grad, Standard 55), ms (Animationsdauer), wallHeight / doorHeight / sill / head (Welt-Einheiten, 40 = 1 m),
 *     frontWallOpacity (0..1, Deckkraft der vorderen Wände relativ zu den hinteren, Standard 0.3),
 *     pivot (0..1, Drehachse als Anteil der Canvas-Höhe, Standard 0.5)
 * API: Smarthome3D.editor / Smarthome3D.view  →  .isOn()  .set(true|false)  .toggle()  .amount()
 * ========================================================================== */
(function (global) {
    'use strict';
    if (global.Smarthome3D) return;

    const DEG = Math.PI / 180;
    const CFG = { angle: 55, ms: 650, pivot: 0.5, wallHeight: 96, doorHeight: 80, sill: 34, head: 76, frontWallOpacity: 0.3 };
    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    // ------------------------------------------------------------------
    // Zustand je Host (Editor / Ansicht)
    // ------------------------------------------------------------------
    function makeHost(name) { return { name: name, on: false, amount: 0, from: 0, to: 0, t0: 0, dur: 0, raf: 0, redraw: null, sync: null }; }
    const HOST = { editor: makeHost('editor'), view: makeHost('view') };

    function tilt(h) {
        const th = h.amount * CFG.angle * DEG;
        return { on: h.amount > 0.001, th: th, c: Math.cos(th), s: Math.sin(th) };
    }

    function animate(h, to) {
        h.on = to > 0;
        h.from = h.amount; h.to = to;
        h.t0 = performance.now();
        h.dur = Math.max(1, CFG.ms * Math.max(0.3, Math.abs(to - h.from)));
        cancelAnimationFrame(h.raf);
        const step = now => {
            const p = Math.min(1, (now - h.t0) / h.dur);
            h.amount = h.from + (h.to - h.from) * ease(p);
            try { if (h.redraw) h.redraw(); } catch (e) { console.warn('[3D]', e); }
            if (p < 1) h.raf = requestAnimationFrame(step);
            else { h.amount = h.to; h.raf = 0; try { if (h.redraw) h.redraw(); } catch (e) { /* ignore */ } }
        };
        if (h.sync) h.sync();
        h.raf = requestAnimationFrame(step);
    }

    function api(h) {
        return {
            isOn() { return h.on; },
            amount() { return h.amount; },
            set(on) { animate(h, on ? 1 : 0); },
            toggle() { animate(h, h.on ? 0 : 1); }
        };
    }

    // ------------------------------------------------------------------
    // Koordinaten: ungekippte Ebene <-> gekippte Anzeige (nur die Höhe wird um c gestaucht, Drehachse bei pivot)
    // ------------------------------------------------------------------
    function geo(cv) {
        const r = cv.getBoundingClientRect();
        return { r: r, sy: cv.height / (r.height || 1), py: cv.height * CFG.pivot };
    }
    // Client-Y der gekippten Anzeige -> Client-Y der ungekippten Ebene (das sehen Editor/Ansicht)
    function invY(cv, clientY, T) {
        const g = geo(cv), back = (clientY - g.r.top) * g.sy;
        return g.r.top + (g.py + (back - g.py) / T.c) / g.sy;
    }
    // ungekippte Ebene -> gekippte Anzeige (z. B. Position des Kontextmenüs)
    function fwdY(cv, clientY, T) {
        const g = geo(cv), back = (clientY - g.r.top) * g.sy;
        return g.r.top + (g.py + (back - g.py) * T.c) / g.sy;
    }

    // ------------------------------------------------------------------
    // Beschriftungen und Symbole aufrecht halten (kein Stauchen durch die Kippung)
    // ------------------------------------------------------------------
    let activeC = 1;
    function patchText(ctx) {
        if (ctx.__t3dText) return;
        ctx.__t3dText = true;
        ['fillText', 'strokeText'].forEach(name => {
            const orig = ctx[name];
            ctx[name] = function (text, x, y, maxWidth) {
                if (activeC >= 0.999) return orig.apply(this, arguments);
                const m = this.getTransform();
                if (Math.abs(m.b) > 1e-3 || Math.abs(m.c) > 1e-3) return orig.apply(this, arguments);   // gedrehter Kontext: unverändert
                this.save();
                this.translate(x, y);
                this.scale(1, 1 / activeC);
                const r = maxWidth === undefined ? orig.call(this, text, 0, 0) : orig.call(this, text, 0, 0, maxWidth);
                this.restore();
                return r;
            };
        });
    }

    // ------------------------------------------------------------------
    // Wände mit Höhe (gemeinsam für Editor und Ansicht)
    //   items: [{ segs:[{x1,y1,x2,y2,len,gaps:[{t0,t1,kind}]}], accent, dim }]
    //   map(x,y) -> [X,Y] in ungekippten Canvas-Pixeln,  unit = Pixel je Welt-Einheit
    // ------------------------------------------------------------------
    function drawWalls3D(ctx, items, map, unit, T, py) {
        const lift = hh => hh * unit * T.s;
        const P = (x, y, hh) => { const m = map(x, y); return [m[0], py + (m[1] - py) * T.c - lift(hh)]; };
        const H = CFG.wallHeight;

        const list = [];
        items.forEach(it => {
            // Schwerpunkt-Höhe des Raums: Wände davor (näher am Betrachter) sind "vordere" Wände
            let sy = 0, sn = 0;
            it.segs.forEach(sg => { sy += (sg.y1 + sg.y2) / 2; sn++; });
            const cyw = sn ? sy / sn : 0;
            it.segs.forEach(sg => {
                if (!(sg.len > 0)) return;
                const wy = (sg.y1 + sg.y2) / 2;
                const mid = P((sg.x1 + sg.x2) / 2, wy, 0);
                list.push({ sg: sg, it: it, key: mid[1], front: wy > cyw + 1 });
            });
        });
        list.sort((a, b) => a.key - b.key);                  // hintere Wände zuerst

        ctx.save();
        ctx.globalAlpha = 1;
        ctx.setLineDash([]);
        ctx.lineJoin = 'round';

        list.forEach(entry => {
            const sg = entry.sg, it = entry.it;
            // Vordere Wände sind fast durchsichtig (nur Kontur), damit sie den Blick in den Raum nicht verdecken
            const fk = entry.front ? CFG.frontWallOpacity : 1;
            const dim = (it.dim ? 0.55 : 1);
            const edge = it.accent ? 'rgba(255,184,108,' + (0.9 * dim * (entry.front ? 0.7 : 1)) + ')' : 'rgba(255,255,255,' + (0.6 * dim * (entry.front ? 0.7 : 1)) + ')';
            const faceHi = it.accent ? '255,184,108' : '255,255,255';
            const at = (t, hh) => P(sg.x1 + (sg.x2 - sg.x1) * t, sg.y1 + (sg.y2 - sg.y1) * t, hh);

            const quad = (t0, t1, h0, h1, fillTop, fillBot, stroke) => {
                const a = at(t0, h0), b = at(t1, h0), c = at(t1, h1), d = at(t0, h1);
                const ys = [a[1], b[1], c[1], d[1]], yTop = Math.min.apply(null, ys), yBot = Math.max.apply(null, ys);
                if (typeof fillTop === 'string') {
                    ctx.fillStyle = fillTop;
                } else {
                    const g = ctx.createLinearGradient(0, yBot, 0, yTop === yBot ? yBot - 1 : yTop);
                    g.addColorStop(0, 'rgba(' + faceHi + ',' + (0.24 * dim * fk) + ')');
                    g.addColorStop(1, 'rgba(' + faceHi + ',' + (0.07 * dim * fk) + ')');
                    ctx.fillStyle = g;
                }
                ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath();
                ctx.fill();
                if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
            };
            const line = (p, q, color, w) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); };
            const post = (t, h0, h1) => line(at(t, h0), at(t, h1), 'rgba(255,255,255,' + (0.3 * dim * (entry.front ? 0.7 : 1)) + ')', 1);
            const solid = (t0, t1) => {
                if (t1 - t0 < 1e-4) return;
                quad(t0, t1, 0, H);
                line(at(t0, H), at(t1, H), edge, 1.5);
                post(t0, 0, H); post(t1, 0, H);
            };

            const gaps = sg.gaps.slice().sort((a, b) => a.t0 - b.t0);
            let cur = 0;
            gaps.forEach(g => {
                if (g.t0 > cur) solid(cur, g.t0);
                if (g.t1 > g.t0) {
                    if (g.kind === 'window') {
                        quad(g.t0, g.t1, 0, CFG.sill);                                        // Brüstung
                        quad(g.t0, g.t1, CFG.head, H);                                        // Sturz
                        quad(g.t0, g.t1, CFG.sill, CFG.head, 'rgba(110,180,255,' + (0.2 * dim * Math.max(fk, 0.6)) + ')', null, 'rgba(120,190,255,' + (0.75 * dim * Math.max(fk, 0.7)) + ')');   // Glas
                        line(at(g.t0, H), at(g.t1, H), edge, 1.5);
                        post(g.t0, 0, H); post(g.t1, 0, H);
                    } else {
                        if (H > CFG.doorHeight) quad(g.t0, g.t1, CFG.doorHeight, H);        // Sturz über der Tür
                        line(at(g.t0, H), at(g.t1, H), edge, 1.5);
                        post(g.t0, 0, H); post(g.t1, 0, H);
                    }
                }
                cur = Math.max(cur, g.t1);
            });
            solid(cur, 1);
        });
        ctx.restore();
    }

    function addGap(segs, wallIndex, t, width, kind) {
        const sg = segs[wallIndex];
        if (!sg || !(sg.len > 0) || !isFinite(t)) return;
        const half = (Number(width) > 0 ? Number(width) : 80) / 2 / sg.len;
        sg.gaps.push({ t0: Math.max(0, t - half), t1: Math.min(1, t + half), kind: kind });
    }

    // ==================================================================
    // EDITOR
    // ==================================================================
    function editorSegs(pts, closed, doors, windows) {
        const P = (pts || []).filter(p => p && isFinite(p.x) && isFinite(p.y)), n = P.length, segs = [];
        if (n >= 2) {
            const count = (closed && n > 2) ? n : n - 1;
            for (let i = 0; i < count; i++) {
                const a = P[i], b = P[(i + 1) % n], len = Math.hypot(b.x - a.x, b.y - a.y);
                segs.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, len: len, gaps: [] });
            }
        }
        const place = (item, kind, skipTypes) => {
            if (!item || skipTypes.indexOf(String(item.type)) >= 0) return;
            const sg = segs[parseInt(item.wallIndex, 10)];
            if (!sg || !(sg.len > 0)) return;
            const t = ((item.x - sg.x1) * (sg.x2 - sg.x1) + (item.y - sg.y1) * (sg.y2 - sg.y1)) / (sg.len * sg.len);
            addGap(segs, parseInt(item.wallIndex, 10), t, item.width, kind);
        };
        (doors || []).forEach(d => place(d, 'door', ['dachluke']));
        (windows || []).forEach(w => place(w, 'window', ['dachfenster']));
        return segs;
    }

    function editorItems(RD) {
        const items = [{ segs: editorSegs(RD.points, RD.isClosed, RD.doors, RD.windows), accent: false, dim: false }];
        try {
            if (RD.floorMode && typeof project !== 'undefined' && project.floors && typeof activeFloorId !== 'undefined') {
                const fl = project.floors[activeFloorId];
                const res = (arr, table) => (Array.isArray(arr) ? arr : []).map(e => (typeof e === 'string' || typeof e === 'number') ? (table && table[e]) : e).filter(x => x && typeof x === 'object');
                ((fl && fl.rooms) || []).forEach(rid => {
                    if (String(rid) === String(activeRoomId)) return;
                    const r = project.rooms && project.rooms[rid];
                    if (!r) return;
                    items.push({
                        segs: editorSegs((r.points || []).map(p => ({ x: +p.x, y: +p.y })), !!r.isClosed, res(r.doors, project.doors), res(r.windows, project.windows)),
                        accent: false, dim: true
                    });
                });
            }
        } catch (e) { console.warn('[3D] Etage nicht lesbar', e); }
        return items;
    }

    function installEditor() {
        if (typeof RoomDesigner === 'undefined' || !RoomDesigner || RoomDesigner.__t3d) return false;
        const RD = RoomDesigner;
        RD.__t3d = true;
        const H = HOST.editor;
        H.redraw = () => { try { RD.render(); } catch (e) { console.warn('[3D]', e); } };

        // --- Zeichnen: Kippung um den gesamten render()-Aufruf, danach die Wände mit Höhe ---
        const origRender = RD.render;
        RD.render = function () {
            const T = tilt(H), ctx = this.ctx, cv = this.canvas;
            if (!T.on || !ctx || !cv) return origRender.apply(this, arguments);
            patchText(ctx);
            const py = cv.height * CFG.pivot;
            ctx.save();
            ctx.clearRect(0, 0, cv.width, cv.height);                       // ganze Fläche (render() räumt sonst nur den gekippten Bereich)
            ctx.transform(1, 0, 0, T.c, 0, py * (1 - T.c));
            activeC = T.c;
            try { return origRender.apply(this, arguments); }
            finally {
                activeC = 1;
                ctx.restore();
                try {
                    const zoom = this.zoom || 1, ox = this.offsetX || 0, oy = this.offsetY || 0;
                    drawWalls3D(ctx, editorItems(this), (x, y) => [(x + ox) * zoom, (y + oy) * zoom], zoom, T, py);
                } catch (e) { console.warn('[3D] Wände', e); }
            }
        };

        // --- Eingaben: Koordinaten in die ungekippte Ebene zurückrechnen ---
        const mapEvent = (cv, e, T) => {
            const touch = t => ({ identifier: t.identifier, target: t.target, clientX: t.clientX, clientY: invY(cv, t.clientY, T), pageX: t.pageX, pageY: t.pageY, screenX: t.screenX, screenY: t.screenY });
            const list = l => (l ? Array.from(l, touch) : l);
            return new Proxy(e, {
                get(t, k) {
                    if (k === 'clientY') return invY(cv, t.clientY, T);
                    if (k === 'touches' || k === 'changedTouches' || k === 'targetTouches') return list(t[k]);
                    const v = t[k];
                    return typeof v === 'function' ? v.bind(t) : v;
                }
            });
        };
        ['onMove', 'onDown', 'onRightClick', 'onWheelZoom', 'onDoubleClickZoom', 'onTouchStart', 'onTouchMove', 'onTouchEnd'].forEach(name => {
            const orig = RD[name];
            if (typeof orig !== 'function') return;
            RD[name] = function (e) {
                const T = tilt(H);
                if (!T.on || !e || !this.canvas) return orig.apply(this, arguments);
                const rest = Array.prototype.slice.call(arguments, 1);
                return orig.apply(this, [mapEvent(this.canvas, e, T)].concat(rest));
            };
        });

        // --- Kontextmenü erscheint dort, wo das Element in der gekippten Ansicht liegt ---
        if (typeof RD.showContextMenu === 'function') {
            const origMenu = RD.showContextMenu;
            RD.showContextMenu = function (x, y, a, b) {
                const T = tilt(H);
                return origMenu.call(this, x, (T.on && this.canvas) ? fwdY(this.canvas, y, T) : y, a, b);
            };
        }
        return true;
    }

    function installEditorButton() {
        const box = document.getElementById('canvasToolsContainer');
        if (!box) return false;
        let b = document.getElementById('btn3D');
        if (!b) {
            b = document.createElement('button');
            b.id = 'btn3D';
            b.type = 'button';
            b.className = 'canvas-tool';
            b.textContent = '3D';
            b.title = '3D-Ansicht ein-/ausschalten (Raum bzw. Etage nach hinten kippen)';
            b.setAttribute('aria-pressed', 'false');
            box.appendChild(b);
            b.addEventListener('click', () => animate(HOST.editor, HOST.editor.on ? 0 : 1));
        }
        HOST.editor.sync = () => { b.classList.toggle('active', HOST.editor.on); b.setAttribute('aria-pressed', HOST.editor.on ? 'true' : 'false'); };
        HOST.editor.sync();
        return true;
    }

    // ==================================================================
    // SMARTHOME-ANSICHT
    // ==================================================================
    let vTilt = null;                        // { c, py } nur während View.draw() im gekippten Zustand

    function patchViewCtx(ctx) {
        if (ctx.__t3dST) return;
        ctx.__t3dST = true;
        const origST = ctx.setTransform;
        ctx.setTransform = function (a, b, c, d, e, f) {
            if (vTilt && arguments.length === 6) {
                // absolute Transformation der Ansicht mit der Kippung verketten: T · M
                return origST.call(this, a, vTilt.c * b, c, vTilt.c * d, e, vTilt.c * f + vTilt.py * (1 - vTilt.c));
            }
            return origST.apply(this, arguments);
        };
        patchText(ctx);
    }

    function viewSegs(r) {
        const segs = (r.walls || []).map(w => ({ x1: w.a.x, y1: w.a.y, x2: w.b.x, y2: w.b.y, len: w.len, gaps: [] }));
        (r.doors || []).forEach(d => { if (!d.roof && d.wall >= 0) addGap(segs, d.wall, d.t, d.width, 'door'); });
        (r.windows || []).forEach(w => { if (String(w.item && w.item.type) !== 'dachfenster') addGap(segs, w.wall, w.t, w.width, 'window'); });
        return segs;
    }

    function installView() {
        const V = global.SmartHomeView;
        if (!V) return false;
        if (V.__t3d) return true;
        // nur die aktuelle Ansicht (mit draw(), _floorRooms() und Kopfleiste) wird umgehängt, sonst bleibt alles unberührt
        if (typeof V.draw !== 'function' || typeof V._floorRooms !== 'function' || typeof V._renderToolbar !== 'function') return false;
        V.__t3d = true;
        const H = HOST.view;
        H.redraw = () => { try { if (V.canvas && V.ctx) V.draw(); } catch (e) { console.warn('[3D]', e); } };

        // --- Zeichnen ---
        const origDraw = V.draw;
        V.draw = function () {
            const T = tilt(H);
            if (!T.on || !this.ctx || !this.canvas) return origDraw.apply(this, arguments);
            if (!this._resize()) return;
            const ctx = this.ctx, cv = this.canvas;
            patchViewCtx(ctx);
            const py = cv.height * CFG.pivot;
            const theme = global.SmartHomeTheme && global.SmartHomeTheme.colors;
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.fillStyle = (theme && theme.background) || '#12100E';
            ctx.fillRect(0, 0, cv.width, cv.height);                         // Hintergrund über die ganze Fläche
            ctx.restore();
            vTilt = { c: T.c, py: py };
            activeC = T.c;
            try { origDraw.apply(this, arguments); }
            finally { vTilt = null; activeC = 1; }
            try {
                const cam = this.cam, dpr = this._dpr || 1;
                const items = (this._floorRooms ? this._floorRooms() : []).map(r => ({
                    segs: viewSegs(r), accent: !!this.activeRoom && r.id === this.activeRoom, dim: !!this.activeRoom && r.id !== this.activeRoom
                }));
                ctx.save();
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                drawWalls3D(ctx, items, (x, y) => [(x * cam.k + cam.x) * dpr, (y * cam.k + cam.y) * dpr], cam.k * dpr, T, py);
                ctx.restore();
            } catch (e) { console.warn('[3D] Wände', e); }
        };

        // --- Kopfleiste: Knopf "3D" neben "Gesamt" (die Leiste wird bei jedem Wechsel neu aufgebaut) ---
        const inject = () => {
            const bar = V._toolbar;
            if (!bar || !bar.isConnected) return;
            let b = bar.querySelector('#shv-3d');
            if (!b) {
                b = document.createElement('button');
                b.id = 'shv-3d';
                b.type = 'button';
                b.textContent = '3D';
                b.title = '3D-Ansicht ein-/ausschalten';
                b.setAttribute('aria-label', '3D-Ansicht');
                b.addEventListener('click', () => animate(HOST.view, HOST.view.on ? 0 : 1));
                const ges = Array.prototype.find.call(bar.querySelectorAll('button'), x => x.textContent.trim() === 'Gesamt');
                if (ges && ges.parentNode === bar) bar.insertBefore(b, ges.nextSibling); else bar.appendChild(b);
            }
            b.classList.toggle('shv3d-on', HOST.view.on);
            b.setAttribute('aria-pressed', HOST.view.on ? 'true' : 'false');
        };
        H.sync = inject;
        const origToolbar = V._renderToolbar;
        if (typeof origToolbar === 'function') {
            V._renderToolbar = function () { const r = origToolbar.apply(this, arguments); try { inject(); } catch (e) { /* ignore */ } return r; };
        }
        inject();

        // --- Eingaben: Ereignisse auf dem Ansichts-Canvas mit zurückgerechneten Koordinaten neu auslösen ---
        const TYPES = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mousemove', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel'];
        TYPES.forEach(type => {
            global.addEventListener(type, ev => {
                if (ev.__t3d) return;
                const cv = V.canvas;
                if (!cv || ev.target !== cv) return;
                const T = tilt(H);
                if (!T.on) return;
                const init = {
                    bubbles: ev.bubbles, cancelable: ev.cancelable, composed: ev.composed, view: ev.view, detail: ev.detail,
                    screenX: ev.screenX, screenY: ev.screenY, clientX: ev.clientX, clientY: invY(cv, ev.clientY, T),
                    ctrlKey: ev.ctrlKey, shiftKey: ev.shiftKey, altKey: ev.altKey, metaKey: ev.metaKey,
                    button: ev.button, buttons: ev.buttons, relatedTarget: ev.relatedTarget
                };
                let ne;
                try {
                    if (type === 'wheel') {
                        ne = new WheelEvent(type, Object.assign(init, { deltaX: ev.deltaX, deltaY: ev.deltaY, deltaZ: ev.deltaZ, deltaMode: ev.deltaMode }));
                    } else if (type.indexOf('pointer') === 0) {
                        ne = new PointerEvent(type, Object.assign(init, {
                            pointerId: ev.pointerId, width: ev.width, height: ev.height, pressure: ev.pressure, tangentialPressure: ev.tangentialPressure,
                            tiltX: ev.tiltX, tiltY: ev.tiltY, twist: ev.twist, pointerType: ev.pointerType, isPrimary: ev.isPrimary
                        }));
                    } else {
                        ne = new MouseEvent(type, init);
                    }
                } catch (err) { return; }                                    // Ereignis nicht nachbaubar: Original durchlassen
                ne.__t3d = true;
                ev.stopImmediatePropagation();
                cv.dispatchEvent(ne);
                if (ne.defaultPrevented) ev.preventDefault();
            }, { capture: true, passive: false });
        });
        return true;
    }

    // ------------------------------------------------------------------
    // Styles + Start
    // ------------------------------------------------------------------
    function installStyles() {
        if (document.getElementById('t3d-style')) return;
        const s = document.createElement('style');
        s.id = 't3d-style';
        s.textContent = [
            '#btn3D.canvas-tool{background:linear-gradient(to bottom,rgba(60,0,0,.75),rgba(20,0,0,.85));border:1px solid rgba(255,0,0,.45);border-radius:6px;color:#e8e8e8;padding:10px 16px;font-size:14px;letter-spacing:.8px;font-family:"Consolas","Courier New",monospace;text-transform:uppercase;box-shadow:0 0 6px rgba(255,0,0,.35),inset 0 0 4px rgba(255,0,0,.25);transition:all .15s ease-out;cursor:pointer}',
            '#btn3D.canvas-tool:hover{background:linear-gradient(to bottom,rgba(100,0,0,.85),rgba(40,0,0,.95));border-color:rgba(255,60,60,.65);box-shadow:0 0 10px rgba(255,0,0,.55),inset 0 0 6px rgba(255,255,255,.25);color:#fff}',
            '#btn3D.canvas-tool.active{background:linear-gradient(to bottom,rgba(140,0,0,.85),rgba(60,0,0,.95));border-color:rgba(255,80,80,.75);box-shadow:0 0 12px rgba(255,0,0,.75),inset 0 0 8px rgba(255,255,255,.35);color:#fff}',
            '#shv-3d.shv3d-on{background:rgba(255,184,108,.38)!important;border-color:#FFB86C!important;color:#fff}'
        ].join('\n');
        document.head.appendChild(s);
    }

    function boot() {
        installStyles();
        try { installEditor(); } catch (e) { console.warn('[3D] Editor-Anbindung fehlgeschlagen', e); }
        try { installEditorButton(); } catch (e) { console.warn('[3D] Editor-Knopf fehlgeschlagen', e); }
        try { installView(); } catch (e) { console.warn('[3D] Ansichts-Anbindung fehlgeschlagen', e); }
    }

    global.Smarthome3D = { version: '1.0', config: CFG, editor: api(HOST.editor), view: api(HOST.view), _boot: boot };

    boot();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    window.addEventListener('load', boot);
    // Falls die Ansicht erst später initialisiert wird: einmalig nachziehen
    let tries = 0;
    const retry = setInterval(() => {
        tries++;
        const done = global.SmartHomeView && global.SmartHomeView.__t3d && document.getElementById('btn3D');
        if (!done) { try { boot(); } catch (e) { /* ignore */ } }
        if (done || tries > 40) clearInterval(retry);
    }, 250);
})(window);
