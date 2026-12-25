/* ============================================================================
 * smarthome.3d.js  –  3D-Sicht für Editor und SmartHome-Ansicht (Zusatzmodul, Version 2)
 *
 * Einbindung: genau EINE Zeile in index.html, NACH smarthome.ui.js:
 *     <script src="smarthome.3d.js"></script>
 * Es werden keine bestehenden Dateien verändert; das Modul hängt sich zur Laufzeit ein.
 *
 * Kamera
 *   Draufsicht (0 %) -> Klick auf "3D": der Raum bzw. die Etage kippt animiert NACH HINTEN (Blick von schräg oben, vorn/oben
 *   frei) und dreht sich leicht, sodass man auf eine Ecke schaut. Perspektivische Projektion, Verdeckung hinten -> vorn.
 *   Bewegen, Zoomen, Klicken, Ziehen, Kontextmenü und Touch arbeiten unverändert: Eingaben werden auf die Bodenebene
 *   zurückgerechnet, bevor Editor bzw. Ansicht sie sehen.
 *
 * Darstellung (3D)
 *   - Boden: das normale Bild von Editor bzw. Ansicht wird als Textur auf den Boden gelegt (Gitter, Punkte, Auswahl ... bleiben).
 *   - Wände: 2,40 m hoch, halbtransparent. Hintere Wände (Blick auf die Innenseite) sichtbar, vordere nur als Kontur.
 *   - Türen: Öffnung mit Sturz + Türblatt (steht, schwingt als stehende Fläche auf); Viertelkreis liegt am Boden = Unterkante.
 *   - Fenster: Brüstung, Glas, Sturz; Flügel/Viertelkreise sitzen auf Brüstungshöhe (= Unterkante des Fensters). Rolladen außen.
 *   - Alle Objekte (Möbel, Geräte, Lampen, Smart-Container, Garten) als Körper mit Höhe und Unterkante.
 *
 * Höhen (cm), im Projekt gespeichert in den Feldern des jeweiligen Elements:
 *   hCm = Höhe, zCm = Unterkante / Montagehöhe (Fenster: Brüstungshöhe). Fehlt ein Feld, gilt ein Standardwert je Typ.
 *   Einstellen im Editor: Kontextmenü des Elements -> Knopf "↕" (Türen, Fenster, alle Objekte).
 *
 * Einstellungen (Laufzeit): Smarthome3D.config  ->  pitch (Neigung, Grad), yaw (Drehung, Grad), perspective (Stärke, größer = flacher),
 *   fit (Verkleinerung in 3D, Standard 0.82), ms (Animation), wallCm, doorCm, sillCm, windowCm, frontWallOpacity
 * API: Smarthome3D.editor / Smarthome3D.view  ->  .isOn() .set(bool) .toggle() .amount()
 * ========================================================================== */
(function (global) {
    'use strict';
    if (global.Smarthome3D) return;

    const DEG = Math.PI / 180;
    const CM = 2.5;                                  // cm je Welteinheit (40 Einheiten = 1 m)
    const CFG = {
        pitch: 52, yaw: 30, perspective: 3.0, ms: 700,
        wallCm: 240, doorCm: 200, sillCm: 85, windowCm: 105,
        frontWallOpacity: 0.28, texMax: 2.2,
        fit: 0.82                                    // Verkleinerung der 3D-Sicht (damit die gedrehte Szene ins Bild passt); 1 = keine
    };
    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };

    // ------------------------------------------------------------------
    // Zustand je Host (Editor / Ansicht)
    // ------------------------------------------------------------------
    function makeHost(name) { return { name: name, on: false, amount: 0, from: 0, to: 0, t0: 0, dur: 0, raf: 0, redraw: null, sync: null }; }
    const HOST = { editor: makeHost('editor'), view: makeHost('view') };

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
        return { isOn() { return h.on; }, amount() { return h.amount; }, set(on) { animate(h, on ? 1 : 0); }, toggle() { animate(h, h.on ? 0 : 1); } };
    }

    // ------------------------------------------------------------------
    // Kamera: Blick von schräg oben. Boden = Ebene (X,Y) in Canvas-Pixeln, Höhe z in Pixeln nach oben.
    //   Drehung (yaw) um die senkrechte Achse durch die Bildmitte, danach Neigung (pitch) nach hinten, dann Perspektive.
    //   Bei amount = 0 ist die Abbildung die Identität (Draufsicht).
    // ------------------------------------------------------------------
    function makeCam(amount, W, H) {
        const th = amount * CFG.pitch * DEG, ps = amount * CFG.yaw * DEG;
        const R = Math.hypot(W, H) / 2;
        return {
            amount: amount, on: amount > 0.001, W: W, H: H, px: W / 2, py: H / 2, D: Math.max(400, CFG.perspective * R), m: 1 - (1 - CFG.fit) * amount,
            th: th, ps: ps, ct: Math.cos(th), st: Math.sin(th), cp: Math.cos(ps), sp: Math.sin(ps)
        };
    }
    // -> [x, y, Tiefe, Maßstab]
    function proj(cam, X, Y, z) {
        const u = X - cam.px, v = Y - cam.py;
        const a = u * cam.cp - v * cam.sp, b = u * cam.sp + v * cam.cp;
        const dep = cam.D - b * cam.st - z * cam.ct;
        const s = cam.D / dep;
        const m = cam.m;
        return [cam.px + a * s * m, cam.py + (b * cam.ct - z * cam.st) * s * m, dep, s * m];
    }
    // Bildschirmpunkt -> Punkt auf dem Boden (z = 0) oder null (oberhalb des Horizonts)
    function unproj(cam, x, y) {
        const qx = (x - cam.px) / cam.m, qy = (y - cam.py) / cam.m;
        const den = cam.ct + (qy / cam.D) * cam.st;
        if (den < 0.05) return null;
        const b = qy / den, a = qx * (cam.D - b * cam.st) / cam.D;
        return [cam.px + a * cam.cp + b * cam.sp, cam.py - a * cam.sp + b * cam.cp];
    }
    // Client-Koordinaten <-> Boden (flache Canvas-Koordinaten), unabhängig von CSS-Skalierung
    function mapClient(cv, cx, cy, cam) {
        const r = cv.getBoundingClientRect(), sx = cv.width / (r.width || 1), sy = cv.height / (r.height || 1);
        const g = unproj(cam, (cx - r.left) * sx, (cy - r.top) * sy);
        return g ? [r.left + g[0] / sx, r.top + g[1] / sy] : [cx, cy];
    }
    function fwdClient(cv, cx, cy, cam) {
        const r = cv.getBoundingClientRect(), sx = cv.width / (r.width || 1), sy = cv.height / (r.height || 1);
        const p = proj(cam, (cx - r.left) * sx, (cy - r.top) * sy, 0);
        return [r.left + p[0] / sx, r.top + p[1] / sy];
    }

    // ------------------------------------------------------------------
    // Boden als Textur auf die Bildfläche legen (Dreiecksnetz, perspektivisch)
    // ------------------------------------------------------------------
    function texRegion(cam) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        const N = 12;
        for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
            const g = unproj(cam, i / N * cam.W, j / N * cam.H);
            if (!g) continue;
            x0 = Math.min(x0, g[0]); y0 = Math.min(y0, g[1]); x1 = Math.max(x1, g[0]); y1 = Math.max(y1, g[1]);
        }
        if (!isFinite(x0)) return null;
        x0 -= 6; y0 -= 6; x1 += 6; y1 += 6;
        const mw = cam.W * CFG.texMax, mh = cam.H * CFG.texMax;
        if (x1 - x0 > mw) { x0 = Math.max(x0, cam.px - mw / 2); x1 = Math.min(x1, cam.px + mw / 2); }
        if (y1 - y0 > mh) { y0 = Math.max(y0, cam.py - mh / 2); y1 = Math.min(y1, cam.py + mh / 2); }
        x0 = Math.floor(x0); y0 = Math.floor(y0);
        return { x0: x0, y0: y0, w: Math.max(16, Math.ceil(x1 - x0)), h: Math.max(16, Math.ceil(y1 - y0)) };
    }

    function warp(dst, tex, tx0, ty0, cam) {
        const cols = clamp(Math.ceil(cam.W / 56), 12, 40), rows = clamp(Math.ceil(cam.H / 56), 8, 28);
        const V = [];
        for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
            const sx = i / cols * cam.W, sy = j / rows * cam.H, g = unproj(cam, sx, sy);
            V.push(g ? { sx: sx, sy: sy, tx: g[0] - tx0, ty: g[1] - ty0 } : null);
        }
        dst.save();
        dst.imageSmoothingEnabled = true;
        const tri = (s0, s1, s2) => {
            if (!s0 || !s1 || !s2) return;
            const minx = Math.min(s0.tx, s1.tx, s2.tx), maxx = Math.max(s0.tx, s1.tx, s2.tx), miny = Math.min(s0.ty, s1.ty, s2.ty), maxy = Math.max(s0.ty, s1.ty, s2.ty);
            if (maxx < 0 || maxy < 0 || minx > tex.width || miny > tex.height) return;
            const det = (s1.tx - s0.tx) * (s2.ty - s0.ty) - (s2.tx - s0.tx) * (s1.ty - s0.ty);
            if (Math.abs(det) < 1e-9) return;
            const A = ((s1.sx - s0.sx) * (s2.ty - s0.ty) - (s2.sx - s0.sx) * (s1.ty - s0.ty)) / det;
            const C = ((s2.sx - s0.sx) * (s1.tx - s0.tx) - (s1.sx - s0.sx) * (s2.tx - s0.tx)) / det;
            const B = ((s1.sy - s0.sy) * (s2.ty - s0.ty) - (s2.sy - s0.sy) * (s1.ty - s0.ty)) / det;
            const Dd = ((s2.sy - s0.sy) * (s1.tx - s0.tx) - (s1.sy - s0.sy) * (s2.tx - s0.tx)) / det;
            const E = s0.sx - A * s0.tx - C * s0.ty, F = s0.sy - B * s0.tx - Dd * s0.ty;
            const cx = (s0.sx + s1.sx + s2.sx) / 3, cy = (s0.sy + s1.sy + s2.sy) / 3;
            dst.save();
            dst.beginPath();
            [s0, s1, s2].forEach((p, k) => {
                const dx = p.sx - cx, dy = p.sy - cy, l = Math.hypot(dx, dy) || 1;
                const x = p.sx + dx / l * 0.8, y = p.sy + dy / l * 0.8;       // minimal überlappen: keine Nähte
                if (k) dst.lineTo(x, y); else dst.moveTo(x, y);
            });
            dst.closePath();
            dst.clip();
            dst.transform(A, B, C, Dd, E, F);
            dst.drawImage(tex, 0, 0);
            dst.restore();
        };
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
            const a = V[j * (cols + 1) + i], b = V[j * (cols + 1) + i + 1], c = V[(j + 1) * (cols + 1) + i], d = V[(j + 1) * (cols + 1) + i + 1];
            tri(a, b, c); tri(b, d, c);
        }
        dst.restore();
    }

    // ------------------------------------------------------------------
    // Beschriftungen: werden im Boden-Bild nur aufgezeichnet und danach aufrecht (nicht verzerrt) gezeichnet
    // ------------------------------------------------------------------
    function ensureRecorder(ctx) {
        if (ctx.__rec) return ctx.__rec;
        const rec = { list: [], mute: false, ox: 0, oy: 0 };
        ctx.__rec = rec;
        ['fillText', 'strokeText'].forEach(name => {
            ctx[name] = function (text, x, y) {
                if (rec.mute) return;
                const m = this.getTransform(), sc = Math.hypot(m.a, m.b) || 1;
                rec.list.push({
                    kind: name === 'fillText' ? 'fill' : 'stroke', text: String(text),
                    X: m.a * x + m.c * y + m.e + rec.ox, Y: m.b * x + m.d * y + m.f + rec.oy,
                    font: this.font, sc: sc, fill: this.fillStyle, stroke: this.strokeStyle, lw: this.lineWidth * sc,
                    align: this.textAlign, base: this.textBaseline, alpha: this.globalAlpha
                });
            };
        });
        return rec;
    }
    function replayTexts(ctx, cam, list) {
        list.forEach(t => {
            const p = proj(cam, t.X, t.Y, 0);
            if (!(p[2] > 1)) return;
            const mm = /([\d.]+)px/.exec(t.font);
            const size = (mm ? parseFloat(mm[1]) : 12) * t.sc * clamp(p[3], 0.7, 1.3);
            ctx.save();
            ctx.font = t.font.replace(/[\d.]+px/, size.toFixed(2) + 'px');
            ctx.textAlign = t.align; ctx.textBaseline = t.base; ctx.globalAlpha = t.alpha;
            if (t.kind === 'stroke') { ctx.strokeStyle = t.stroke; ctx.lineWidth = t.lw; ctx.lineJoin = 'round'; ctx.strokeText(t.text, p[0], p[1]); }
            else { ctx.fillStyle = t.fill; ctx.fillText(t.text, p[0], p[1]); }
            ctx.restore();
        });
    }
    const OFF = {};
    function getOff(name, w, h) {
        let c = OFF[name];
        if (!c) { c = OFF[name] = document.createElement('canvas'); }
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
        const x = c.getContext('2d');
        x.setTransform(1, 0, 0, 1, 0, 0);
        x.clearRect(0, 0, w, h);
        return c;
    }

    // ------------------------------------------------------------------
    // Höhen-Standardwerte (cm): [Unterkante, Höhe]
    // ------------------------------------------------------------------
    const OBJ3D = {
        sofa: [0, 85], sessel: [0, 85], couchtisch: [0, 45], lowboard: [0, 50], regal: [0, 200], sideboard: [0, 85], vitrine: [0, 190], teppich: [0, 2],
        tisch: [0, 75], esstisch: [0, 75], rundtisch: [0, 75], stuhl: [0, 90], bank: [0, 85], barhocker: [0, 70], kuechenmodul: [0, 90], kuecheninsel: [0, 90], spuele: [0, 90],
        bett: [0, 55], einzelbett: [0, 55], kinderbett: [0, 50], nachttisch: [0, 50], schrank: [0, 200], kleiderschrank: [0, 220], kommode: [0, 85],
        schreibtisch: [0, 75], buerostuhl: [0, 90], aktenschrank: [0, 130], garderobe: [0, 200], schuhschrank: [0, 100],
        badewanne: [0, 55], dusche: [0, 6], waschbecken: [85, 20], toilette: [0, 40], treppe: [0, 120], kamin: [0, 110], klavier: [0, 115],
        kuehlschrank: [0, 175], gefrierschrank: [0, 150], herd: [0, 90], backofen: [60, 60], mikrowelle: [90, 30], geschirrspueler: [0, 85], dunstabzug: [160, 40],
        kaffeemaschine: [90, 35], wasserkocher: [90, 25], waschmaschine: [0, 85], trockner: [0, 85], saugroboter: [0, 10], luftreiniger: [0, 70], luftentfeuchter: [0, 60],
        ventilator: [0, 90], klimaanlage: [190, 30], heizkoerper: [15, 70], heizluefter: [0, 30], boiler: [0, 150],
        fernseher: [50, 55], beamer: [220, 15], soundbar: [50, 8], lautsprecher: [0, 60], spielkonsole: [50, 8], pc: [0, 40], monitor: [75, 45], drucker: [75, 25], router: [100, 5],
        steckdose: [30, 8], lichtschalter: [105, 8], thermostat: [105, 10], wallbox: [120, 35], kamera: [210, 12], bewegungsmelder: [215, 12], rauchmelder: [235, 5], tuerklingel: [105, 8],
        lampe_decke: [232, 8], lampe_pendel: [165, 65], lampe_kronleuchter: [150, 80], lampe_spot: [237, 3], lampe_schiene: [225, 15], lampe_steh: [0, 155],
        lampe_tisch: [75, 35], lampe_schreibtisch: [75, 40], lampe_nachttisch: [50, 30], lampe_wand: [150, 20], lampe_led: [225, 3], lampe_roehre: [220, 8],
        smartcontainer: [0, 20], smartbox: [0, 20], platzhalter: [0, 20], pflanze: [0, 80], markise: [200, 10], gartenmoebel: [0, 80], zaun: [0, 120]
    };
    const CIRCLE = new Set(['rundtisch', 'barhocker', 'buerostuhl', 'kaffeemaschine', 'wasserkocher', 'saugroboter', 'luftreiniger', 'ventilator', 'boiler', 'lautsprecher',
        'steckdose', 'lichtschalter', 'thermostat', 'kamera', 'bewegungsmelder', 'rauchmelder', 'tuerklingel', 'lampe_decke', 'lampe_pendel', 'lampe_kronleuchter', 'lampe_spot',
        'lampe_steh', 'lampe_tisch', 'lampe_schreibtisch', 'lampe_nachttisch', 'smartcontainer', 'platzhalter', 'pflanze']);
    function winDefaults(type, wCm) {
        switch (type) {
            case 'fenster_rund': return { z: 100, h: wCm };
            case 'fenster_schiebe': case 'fenster_doppelt': return { z: CFG.sillCm, h: 130 };
            default: return { z: CFG.sillCm, h: CFG.windowCm };
        }
    }

    // ------------------------------------------------------------------
    // Raumdaten -> Pixel (Boden) und Pixelhöhen. src: Weltkoordinaten; S.toF(x,y) -> Canvas-Pixel, S.unit = Pixel je Welteinheit
    // ------------------------------------------------------------------
    function inPoly(x, y, p) {
        let inside = false;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
            if (((p[i].y > y) !== (p[j].y > y)) && (x < (p[j].x - p[i].x) * (y - p[i].y) / ((p[j].y - p[i].y) || 1e-9) + p[i].x)) inside = !inside;
        }
        return inside;
    }
    function buildRoom(src, S) {
        const u = S.unit;
        const segs = src.segs.map(s => {
            const a = S.toF(s.x1, s.y1), b = S.toF(s.x2, s.y2), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
            return { x1: a[0], y1: a[1], x2: b[0], y2: b[1], len: len, ux: len ? dx / len : 1, uy: len ? dy / len : 0, nx: null, ny: null };
        });
        if (src.closed && src.pts.length >= 3) {
            src.segs.forEach((s, i) => {
                const wl = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
                if (!wl) return;
                const nx = -(s.y2 - s.y1) / wl, ny = (s.x2 - s.x1) / wl, mx = (s.x1 + s.x2) / 2, my = (s.y1 + s.y2) / 2, e = 3;
                if (inPoly(mx + nx * e, my + ny * e, src.pts)) { segs[i].nx = nx; segs[i].ny = ny; }
                else if (inPoly(mx - nx * e, my - ny * e, src.pts)) { segs[i].nx = -nx; segs[i].ny = -ny; }
            });
        }
        const out = { segs: segs, accent: !!src.accent, dim: !!src.dim, doors: [], windows: [], objects: [] };

        (src.doors || []).forEach(d => {
            const c = S.toF(d.x, d.y);
            if (d.type === 'dachluke') { out.doors.push({ type: 'dachluke', cx: c[0], cy: c[1], w: (d.width || 60) * u, open: !!d.open, h: 0, sg: null, selected: !!d.selected }); return; }
            const sg = segs[d.seg];
            if (!sg || !(sg.len > 0)) return;
            const hc = num(d.hCm);
            out.doors.push({
                type: d.type || 'zimmertuer', seg: d.seg, sg: sg, t: ((c[0] - sg.x1) * sg.ux + (c[1] - sg.y1) * sg.uy) / sg.len, cx: c[0], cy: c[1], w: (d.width || 90) * u,
                hinge: d.hinge, side: d.side, open: !!d.open, h: (hc !== null ? hc : CFG.doorCm) / CM * u, color: d.color, selected: !!d.selected
            });
        });
        (src.windows || []).forEach(w => {
            const sg = segs[w.seg];
            if (!sg || !(sg.len > 0)) return;
            const c = S.toF(w.x, w.y), type = w.type || 'fenster', def = winDefaults(type, (w.width || 80) * CM);
            const zc = num(w.zCm), hc = num(w.hCm);
            out.windows.push({
                type: type, seg: w.seg, sg: sg, t: ((c[0] - sg.x1) * sg.ux + (c[1] - sg.y1) * sg.uy) / sg.len, cx: c[0], cy: c[1], w: (w.width || 80) * u,
                hinge: w.hinge, side: w.side, open: !!w.open, z: (zc !== null ? zc : def.z) / CM * u, h: Math.max(1, hc !== null ? hc : def.h) / CM * u,
                rol: !!w.rol, rolPos: num(w.rolPos) || 0, selected: !!w.selected
            });
        });
        (src.objects || []).forEach(o => {
            const c = S.toF(o.x, o.y), wpx = (o.w || 24) * u, hpx = (o.h || 24) * u, def = OBJ3D[o.type] || [0, 40];
            const zc = num(o.zCm), hc = num(o.hCm);
            const rot = (o.rot || 0) * DEG, cr = Math.cos(rot), sr = Math.sin(rot);
            const circle = o.circle !== undefined ? o.circle : CIRCLE.has(o.type);
            const pts = [];
            if (circle) { for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, lx = Math.cos(a) * wpx / 2, ly = Math.sin(a) * hpx / 2; pts.push([c[0] + lx * cr - ly * sr, c[1] + lx * sr + ly * cr]); } }
            else { [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(q => { const lx = q[0] * wpx / 2, ly = q[1] * hpx / 2; pts.push([c[0] + lx * cr - ly * sr, c[1] + lx * sr + ly * cr]); }); }
            out.objects.push({
                pts: pts, cx: c[0], cy: c[1], z: (zc !== null ? zc : def[0]) / CM * u, h: Math.max(0.6, (hc !== null ? hc : def[1]) / CM * u), color: o.color, icon: o.icon,
                lit: !!o.lit, lamp: String(o.type).indexOf('lampe_') === 0, selected: !!o.selected, label: o.label, wpx: wpx, hpx: hpx, type: o.type
            });
        });
        return out;
    }

    // ------------------------------------------------------------------
    // Farben
    // ------------------------------------------------------------------
    function rgbOf(c, fb) {
        if (typeof c === 'string') {
            const s = c.trim();
            let m = /^#([0-9a-f]{6})$/i.exec(s);
            if (m) { const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
            m = /^#([0-9a-f]{3})$/i.exec(s);
            if (m) { const h = m[1]; return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)]; }
        }
        return fb || [200, 200, 200];
    }
    const rgba = (c, a) => 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a + ')';
    const shade = (c, f) => [clamp(c[0] * f, 0, 255), clamp(c[1] * f, 0, 255), clamp(c[2] * f, 0, 255)];
    function tracePoly(ctx, pts) { ctx.beginPath(); pts.forEach((p, i) => { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); }

    // ------------------------------------------------------------------
    // 3D-Szene: Wände, Türen, Fenster, Objekte als Zeichenelemente, hinten -> vorn sortiert (Maler-Verfahren)
    // ------------------------------------------------------------------
    function addRoomPrims(prims, labels, R, cam, S) {
        const P = (X, Y, z) => proj(cam, X, Y, z);
        const H = S.wallH, u = S.unit;
        const toCam = [cam.sp, cam.cp];                    // waagerechte Richtung zur Kamera (Bodenebene)
        const dimK = R.dim ? 0.55 : 1;
        const hi = R.accent ? [255, 184, 108] : [255, 255, 255];
        const push = (k, dep, draw, z0, z1) => prims.push({ k: k, dep: dep, draw: draw, z0: z0, z1: z1 });

        // ---------- Flächen / Linien ----------
        const vquad = (kind, p0, p1, z0, z1, st) => {
            const a = P(p0[0], p0[1], z0), b = P(p1[0], p1[1], z0), c = P(p1[0], p1[1], z1), d = P(p0[0], p0[1], z1);
            const mid = P((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (z0 + z1) / 2);
            push(kind, mid[2], ctx => {
                tracePoly(ctx, [a, b, c, d]);
                if (st.fill) { ctx.fillStyle = st.fill; ctx.fill(); }
                if (st.slats) {
                    ctx.strokeStyle = st.stroke; ctx.lineWidth = 0.8; ctx.globalAlpha = 0.55;
                    for (let k = 1; k < st.slats; k++) { const f = k / st.slats; ctx.beginPath(); ctx.moveTo(a[0] + (d[0] - a[0]) * f, a[1] + (d[1] - a[1]) * f); ctx.lineTo(b[0] + (c[0] - b[0]) * f, b[1] + (c[1] - b[1]) * f); ctx.stroke(); }
                    ctx.globalAlpha = 1;
                }
                if (st.stroke) { tracePoly(ctx, [a, b, c, d]); ctx.strokeStyle = st.stroke; ctx.lineWidth = st.lw || 1.2; ctx.stroke(); }
            }, z0, z1);
        };
        const hquad = (kind, pts, z, st, dash) => {
            const q = pts.map(p => P(p[0], p[1], z));
            const mid = P((pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2, z);
            push(kind, mid[2], ctx => {
                tracePoly(ctx, q);
                if (st.fill) { ctx.fillStyle = st.fill; ctx.fill(); }
                if (st.stroke) { if (dash) ctx.setLineDash(dash); ctx.strokeStyle = st.stroke; ctx.lineWidth = st.lw || 1.2; ctx.stroke(); ctx.setLineDash([]); }
            }, z, z);
        };
        const polyline = (kind, pts3, stroke, lw, dash, depRef) => {
            const q = pts3.map(p => P(p[0], p[1], p[2]));
            push(kind, depRef !== undefined ? depRef : q[Math.floor(q.length / 2)][2], ctx => {
                ctx.beginPath(); q.forEach((p, i) => { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
                if (dash) ctx.setLineDash(dash);
                ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); ctx.setLineDash([]);
            }, pts3[0][2], pts3[0][2]);
        };
        const arc = (kind, c, r, d0, d1, z, stroke, lw, dash) => {
            const a0 = Math.atan2(d0[1], d0[0]);
            let da = Math.atan2(d1[1], d1[0]) - a0;
            while (da > Math.PI) da -= 2 * Math.PI;
            while (da < -Math.PI) da += 2 * Math.PI;
            const pts = [];
            for (let i = 0; i <= 14; i++) { const a = a0 + da * i / 14; pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, z]); }
            polyline(kind, pts, stroke, lw, dash);
        };

        // ---------- Wände ----------
        const piece = (sg, t0, t1, z0, z1, k) => {
            const n = Math.max(1, Math.ceil(sg.len * (t1 - t0) / 220));
            const X = t => sg.x1 + (sg.x2 - sg.x1) * t, Y = t => sg.y1 + (sg.y2 - sg.y1) * t;
            for (let i = 0; i < n; i++) {
                const ta = t0 + (t1 - t0) * i / n, tb = t0 + (t1 - t0) * (i + 1) / n;
                const a = P(X(ta), Y(ta), z0), b = P(X(tb), Y(tb), z0), c = P(X(tb), Y(tb), z1), d = P(X(ta), Y(ta), z1);
                const mid = P(X((ta + tb) / 2), Y((ta + tb) / 2), (z0 + z1) / 2);
                const first = i === 0, last = i === n - 1, ke = Math.max(k, 0.5);
                push('wall', mid[2], ctx => {
                    const g = ctx.createLinearGradient(0, Math.max(a[1], b[1]), 0, Math.min(c[1], d[1]));
                    g.addColorStop(0, rgba(hi, 0.07 * k * dimK)); g.addColorStop(1, rgba(hi, 0.30 * k * dimK));
                    tracePoly(ctx, [a, b, c, d]); ctx.fillStyle = g; ctx.fill();
                    ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(hi, 0.75 * ke * dimK);
                    ctx.beginPath(); ctx.moveTo(d[0], d[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
                    ctx.lineWidth = 1; ctx.strokeStyle = rgba(hi, 0.32 * ke * dimK);
                    if (first) { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(d[0], d[1]); ctx.stroke(); }
                    if (last) { ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }
                }, z0, z1);
            }
        };
        R.segs.forEach((sg, si) => {
            if (!(sg.len > 0)) return;
            let k = 1;
            if (sg.nx !== null) { const d = sg.nx * toCam[0] + sg.ny * toCam[1]; k = d > 0.2 ? 1 : (d < -0.2 ? CFG.frontWallOpacity : 0.62); }
            const gaps = [];
            R.doors.forEach(d => { if (d.seg === si && d.type !== 'dachluke') gaps.push({ t0: d.t - d.w / 2 / sg.len, t1: d.t + d.w / 2 / sg.len, z0: 0, z1: Math.min(H, d.h) }); });
            R.windows.forEach(w => { if (w.seg === si && w.type !== 'dachfenster') gaps.push({ t0: w.t - w.w / 2 / sg.len, t1: w.t + w.w / 2 / sg.len, z0: w.z, z1: Math.min(H, w.z + w.h) }); });
            gaps.forEach(g => { g.t0 = Math.max(0, g.t0); g.t1 = Math.min(1, g.t1); });
            gaps.sort((a, b) => a.t0 - b.t0);
            let cur = 0;
            gaps.forEach(g => {
                if (g.t0 > cur + 1e-4) piece(sg, cur, g.t0, 0, H, k);
                if (g.t1 > g.t0) {
                    if (g.z0 > 0.5) piece(sg, g.t0, g.t1, 0, g.z0, k);               // Brüstung
                    if (g.z1 < H - 0.5) piece(sg, g.t0, g.t1, g.z1, H, k);          // Sturz
                }
                cur = Math.max(cur, g.t1);
            });
            if (cur < 1 - 1e-4) piece(sg, cur, 1, 0, H, k);
        });

        // ---------- Türen ----------
        R.doors.forEach(d => {
            if (d.type === 'durchgang') return;
            if (d.type === 'dachluke') {
                const h2 = d.w / 2;
                hquad('hatch', [[d.cx - h2, d.cy - h2], [d.cx + h2, d.cy - h2], [d.cx + h2, d.cy + h2], [d.cx - h2, d.cy + h2]], H, { fill: rgba([255, 255, 255], d.open ? 0.05 : 0.16), stroke: rgba([255, 255, 255], 0.7) }, d.open ? [5, 4] : null);
                return;
            }
            const sg = d.sg, ux = sg.ux, uy = sg.uy, half = d.w / 2;
            const A = [d.cx - ux * half, d.cy - uy * half], B = [d.cx + ux * half, d.cy + uy * half], M = [d.cx, d.cy];
            const col = rgbOf(d.color, [255, 255, 255]);
            const st = { fill: rgba(col, 0.34), stroke: rgba(col, 0.95), lw: d.selected ? 2.2 : 1.4 };
            if (d.selected) st.stroke = 'rgba(102,170,255,1)';
            const nin = sg.nx !== null ? [sg.nx, sg.ny] : [-uy, ux];
            if (d.type === 'schiebetuer') {
                const off = [nin[0] * 3 * u, nin[1] * 3 * u], endA = d.hinge === 'start';
                const p0 = d.open ? (endA ? A : M) : A, p1 = d.open ? (endA ? M : B) : B;
                vquad('door', [p0[0] + off[0], p0[1] + off[1]], [p1[0] + off[0], p1[1] + off[1]], 0, d.h, st);
            } else if (d.type === 'falttuer') {
                if (d.open) { const endA = d.hinge === 'start'; vquad('door', endA ? A : M, endA ? M : B, 0, d.h, st); }
                else vquad('door', A, B, 0, d.h, st);
            } else if (d.type === 'garagentor') {
                if (!d.open) vquad('door', A, B, 0, d.h, st);
                else { const dep = 40 * u; hquad('door', [A, B, [B[0] + nin[0] * dep, B[1] + nin[1] * dep], [A[0] + nin[0] * dep, A[1] + nin[1] * dep]], d.h, st); }
            } else {
                const hs = d.hinge === 'start', Hh = hs ? A : B, O = hs ? B : A, len = d.w;
                const ex = (O[0] - Hh[0]) / len, ey = (O[1] - Hh[1]) / len, sv = d.side === -1 ? -1 : 1;
                const tip = d.open ? [Hh[0] + (-ey * sv) * len, Hh[1] + (ex * sv) * len] : O;
                vquad('door', Hh, tip, 0, d.h, st);
            }
        });

        // ---------- Fenster ----------
        R.windows.forEach(w => {
            const sg = w.sg, ux = sg.ux, uy = sg.uy, half = w.w / 2;
            const A = [w.cx - ux * half, w.cy - uy * half], B = [w.cx + ux * half, w.cy + uy * half], C = [w.cx, w.cy];
            const endH = w.hinge === 'end';
            const nv = endH ? [-ux, -uy] : [ux, uy], pv = [-nv[1], nv[0]];
            const s = (w.side === 1 || w.side === -1) ? w.side : ((sg.nx !== null && (sg.nx * pv[0] + sg.ny * pv[1]) < 0) ? -1 : 1);
            const ov = [pv[0] * s, pv[1] * s];
            const Hh = endH ? B : A;
            const z0 = w.z, z1 = w.z + w.h, L = w.w;
            const COL = w.open ? [255, 169, 77] : [74, 163, 255];
            const lw = w.selected ? 2.2 : 1.4, edge = w.selected ? 'rgba(102,170,255,1)' : rgba(COL, 0.95);
            const faint = rgba(COL, 0.4), dash = [4, 3];
            const leafSt = { fill: rgba(COL, 0.26), stroke: edge, lw: lw };
            const at = (p, v, d) => [p[0] + v[0] * d, p[1] + v[1] * d];

            if (w.type === 'dachfenster') {
                const dep = 30 * u;
                hquad('win', [A, B, at(B, ov, dep), at(A, ov, dep)], H, { fill: rgba(COL, w.open ? 0.3 : 0.18), stroke: edge, lw: lw });
                return;
            }
            const dMid = P(C[0], C[1], (z0 + z1) / 2)[2];
            if (w.type === 'fenster_rund') {
                const r = w.w / 2, zc = z0 + r, ring = [];
                for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; ring.push(P(C[0] + ux * r * Math.cos(a), C[1] + uy * r * Math.cos(a), zc + r * Math.sin(a))); }
                push('win', dMid, ctx => { tracePoly(ctx, ring); ctx.fillStyle = rgba(COL, w.open ? 0.08 : 0.2); ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = lw + 0.6; ctx.stroke(); }, z0, z0 + 2 * r);
            } else {
                const fa = P(A[0], A[1], z0), fb = P(B[0], B[1], z0), fc = P(B[0], B[1], z1), fd = P(A[0], A[1], z1);
                push('win', dMid, ctx => { tracePoly(ctx, [fa, fb, fc, fd]); ctx.fillStyle = rgba(COL, w.open ? 0.05 : 0.18); ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = lw; ctx.stroke(); }, z0, z1);
            }
            if (w.type === 'fenster_doppelt') {
                const r = L / 2;
                [[A, [ux, uy]], [B, [-ux, -uy]]].forEach(h => {
                    const tip = at(h[0], ov, r);
                    if (w.open) vquad('sash', h[0], tip, z0, z1, leafSt); else polyline('sash', [[h[0][0], h[0][1], z0], [tip[0], tip[1], z0]], faint, 1.1, dash);
                    arc('arc', h[0], r, h[1], ov, z0, w.open ? rgba(COL, 0.65) : faint, 1.1, w.open ? null : dash);
                });
            } else if (w.type === 'fenster_kipp') {
                const tilt = (w.open ? 18 : 8) * u;
                const a2 = at(A, ov, tilt), b2 = at(B, ov, tilt);
                const q = [P(A[0], A[1], z0), P(B[0], B[1], z0), P(b2[0], b2[1], z1), P(a2[0], a2[1], z1)];
                push('sash', dMid, ctx => { tracePoly(ctx, q); ctx.fillStyle = rgba(COL, w.open ? 0.22 : 0.1); ctx.fill(); ctx.strokeStyle = w.open ? edge : faint; ctx.lineWidth = 1.2; if (!w.open) ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]); }, z0, z1);
            } else if (w.type === 'fenster_schiebe') {
                const ovl = 0.08 * L, lane = 2 * u;
                const Pn = t => [Hh[0] + nv[0] * t, Hh[1] + nv[1] * t];
                const off = d => [ov[0] * d, ov[1] * d];
                const seg = (t0, t1, d) => { const p0 = Pn(t0), p1 = Pn(t1), o = off(d); vquad('sash', [p0[0] + o[0], p0[1] + o[1]], [p1[0] + o[0], p1[1] + o[1]], z0, z1, leafSt); };
                seg(0, L / 2 + ovl, -lane);
                if (w.open) seg(0, L / 2 + ovl, lane); else seg(L / 2 - ovl, L, lane);
            } else {                                                                   // Drehflügel (und rund)
                const tip = at(Hh, ov, L);
                if (w.open && w.type !== 'fenster_rund') vquad('sash', Hh, tip, z0, z1, leafSt);
                else if (!w.open) polyline('sash', [[Hh[0], Hh[1], z0], [tip[0], tip[1], z0]], faint, 1.1, dash);
                arc('arc', Hh, L, nv, ov, z0, w.open ? rgba(COL, 0.65) : faint, 1.1, w.open ? null : dash);
            }

            // Rolladen (außen): 0 % = offen (nur Kasten oben), 100 % = ganz geschlossen
            if (w.rol) {
                const out = sg.nx !== null ? [-sg.nx, -sg.ny] : [-ov[0], -ov[1]];
                const A2 = at(A, out, 3 * u), B2 = at(B, out, 3 * u), hh = z1 - z0, pos = clamp(w.rolPos, 0, 100) / 100;
                const RC = [217, 160, 102];
                vquad('shutter', A2, B2, z1 - Math.max(0.07, pos) * hh, z1, { fill: rgba(RC, 0.5), stroke: rgba(RC, 0.9), lw: 1.1, slats: Math.max(2, Math.round(pos * 8)) });
                vquad('shutter', A2, B2, z1, z1 + 5 * u, { fill: rgba(shade(RC, 0.7), 0.7), stroke: rgba(RC, 0.9), lw: 1 });
            }
        });

        // ---------- Objekte ----------
        R.objects.forEach(o => {
            const pts = o.pts, n = pts.length, z0 = o.z, z1 = o.z + o.h;
            let area = 0;
            for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
            const sgn = area > 0 ? 1 : -1;
            const base = rgbOf(o.color, o.lamp ? [255, 215, 106] : [150, 160, 175]);
            const topCol = o.lit ? (o.lamp ? [255, 226, 122] : [143, 240, 184]) : shade(base, 1.12);
            const alpha = o.lamp && !o.lit ? 0.75 : 0.88;
            const top = pts.map(p => P(p[0], p[1], z1));
            const mid = P(o.cx, o.cy, (z0 + z1) / 2);
            const faces = [];
            if (o.h > 1) {
                for (let i = 0; i < n; i++) {
                    const a = pts[i], b = pts[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1;
                    const nx = sgn > 0 ? ey / l : -ey / l, ny = sgn > 0 ? -ex / l : ex / l;
                    if (nx * toCam[0] + ny * toCam[1] <= 0.02) continue;                 // abgewandte Seiten bleiben unsichtbar
                    const pa = P(a[0], a[1], z0), pb = P(b[0], b[1], z0), pc = P(b[0], b[1], z1), pd = P(a[0], a[1], z1);
                    const lit = Math.max(0, nx * -0.5 + ny * -0.6) / 0.78;
                    faces.push({ q: [pa, pb, pc, pd], dep: (pa[2] + pb[2]) / 2, f: 0.58 + 0.38 * lit });
                }
                faces.sort((a, b) => b.dep - a.dep);
            }
            push('box', mid[2], ctx => {
                faces.forEach(f => { tracePoly(ctx, f.q); ctx.fillStyle = rgba(shade(base, f.f), alpha); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 0.8; ctx.stroke(); });
                tracePoly(ctx, top); ctx.fillStyle = rgba(topCol, alpha); ctx.fill();
                ctx.strokeStyle = o.selected ? 'rgba(102,170,255,1)' : 'rgba(255,255,255,0.5)'; ctx.lineWidth = o.selected ? 2.2 : 0.9; ctx.stroke();
                const tc = P(o.cx, o.cy, z1);
                const sz = Math.min(o.wpx, o.hpx) * 0.7 * clamp(tc[3], 0.8, 1.2);
                if (o.icon && sz >= 9) {
                    ctx.font = Math.min(26, sz) + 'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
                    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(o.icon, tc[0], tc[1]);
                }
            }, z0, z1);
            if (o.selected && o.label) labels.push({ X: o.cx, Y: o.cy, z: z1 + 8 * u, text: o.label });
        });
    }

    // rooms: Ergebnis von buildRoom(); extra: { hover:[X,Y]|null }
    function drawScene(ctx, cam, rooms, S, extra) {
        const prims = [], labels = [];
        rooms.forEach(r => addRoomPrims(prims, labels, r, cam, S));
        prims.sort((a, b) => b.dep - a.dep);
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.setLineDash([]); ctx.lineJoin = 'round'; ctx.globalAlpha = 1;
        if (extra && extra.hover) {                                                   // Fadenkreuz am Boden
            const h = extra.hover, seg = (a, b) => { const p = proj(cam, h[0] + a[0], h[1] + a[1], 0), q = proj(cam, h[0] + b[0], h[1] + b[1], 0); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); };
            ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1; seg([-10, 0], [10, 0]); seg([0, -10], [0, 10]);
        }
        prims.forEach(p => { ctx.save(); try { p.draw(ctx); } catch (e) { console.warn('[3D] Zeichnen', e); } ctx.restore(); });
        labels.forEach(l => {
            const p = proj(cam, l.X, l.Y, l.z);
            ctx.font = '12px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
            ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.78)'; ctx.strokeText(l.text, p[0], p[1]); ctx.fillStyle = '#fff'; ctx.fillText(l.text, p[0], p[1]);
        });
        ctx.restore();
        DEBUG.prims = prims.map(p => ({ k: p.k, z0: p.z0, z1: p.z1, dep: p.dep }));
        DEBUG.cam = cam;
    }
    const DEBUG = { prims: [], cam: null };

    // ==================================================================
    // Gemeinsames
    // ==================================================================
    function wrap(obj, name, factory) { if (obj && typeof obj[name] === 'function') obj[name] = factory(obj[name]); }
    const getRD = () => (typeof RoomDesigner !== 'undefined' ? RoomDesigner : null);     // const im Editor: nicht über window erreichbar
    const camFor = (host, cv) => makeCam(HOST[host].amount, cv.width, cv.height);
    const validXY = o => o && Number.isFinite(+o.x) && Number.isFinite(+o.y);

    // ==================================================================
    // EDITOR: Daten einsammeln
    // ==================================================================
    function segsOf(pts, closed) {
        const P = (pts || []).filter(p => p && Number.isFinite(+p.x) && Number.isFinite(+p.y)).map(p => ({ x: +p.x, y: +p.y })), n = P.length, out = [];
        if (n < 2) return out;
        const count = (closed && n > 2) ? n : n - 1;
        for (let i = 0; i < count; i++) { const a = P[i], b = P[(i + 1) % n]; out.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y }); }
        return out;
    }
    const OBJ_LISTS = [['furniture', 'furniture'], ['device', 'devices'], ['smart', 'smartContainers'], ['garden', 'garden']];
    function objectSrc(kind, arr, hit, active) {
        const odef = t => (typeof global.roomObjectDef === 'function') ? global.roomObjectDef(t) : null;
        const lit = o => (typeof global.deviceIsOn === 'function') ? !!global.deviceIsOn(o) : !!(o.state && o.state.on);
        const out = [];
        (Array.isArray(arr) ? arr : []).forEach((o, i) => {
            if (!validXY(o)) return;
            const def = odef(o.type);
            out.push({
                kind: kind, type: o.type, x: +o.x, y: +o.y, w: o.width, h: o.height, rot: o.rotation, zCm: o.zCm, hCm: o.hCm,
                color: o.color || (def && def.color), icon: def && def.icon, circle: def ? def.shape === 'circle' : undefined,
                lit: kind === 'device' && lit(o), selected: !!(active && hit && hit.type === kind && hit.index === i),
                label: o.customName || (def && def.label) || o.type
            });
        });
        return out;
    }
    function collectEditor(RD) {
        const zoom = RD.zoom || 1, ox = RD.offsetX || 0, oy = RD.offsetY || 0;
        const S = { toF: (x, y) => [(x + ox) * zoom, (y + oy) * zoom], unit: zoom, wallH: CFG.wallCm / CM * zoom };
        const hit = global.hit || null;
        const open = d => (typeof global.elementIsOpen === 'function') ? !!global.elementIsOpen(d) : !!(d && d.isOpen);
        const rolp = w => (typeof global.rolladenPos === 'function') ? global.rolladenPos(w) : (num(w.rolladenPos) || 0);
        const doorSrc = (d, i, act) => ({ type: d.type, seg: d.wallIndex, x: d.x, y: d.y, width: d.width, hinge: d.hinge, side: d.side, open: open(d), hCm: d.hCm,
            color: d.design && d.design.blatt && d.design.blatt.color, selected: !!(act && hit && hit.type === 'door' && hit.index === i) });
        const winSrc = (w, i, act) => ({ type: w.type, seg: w.wallIndex, x: w.x, y: w.y, width: w.width, hinge: w.hinge, side: w.side, open: open(w), zCm: w.zCm, hCm: w.hCm,
            rol: !!w.hasRolladen, rolPos: rolp(w), selected: !!(act && hit && hit.type === 'window' && hit.index === i) });
        const rooms = [];
        const srcA = { pts: RD.points || [], closed: !!RD.isClosed, segs: segsOf(RD.points, RD.isClosed), accent: false, dim: false, doors: [], windows: [], objects: [] };
        (RD.doors || []).forEach((d, i) => { if (validXY(d)) srcA.doors.push(doorSrc(d, i, true)); });
        (RD.windows || []).forEach((w, i) => { if (validXY(w)) srcA.windows.push(winSrc(w, i, true)); });
        OBJ_LISTS.forEach(l => objectSrc(l[0], RD[l[1]], hit, true).forEach(o => srcA.objects.push(o)));
        rooms.push(buildRoom(srcA, S));
        try {
            if (RD.floorMode && typeof project !== 'undefined' && project.floors && typeof activeFloorId !== 'undefined') {
                const fl = project.floors[activeFloorId];
                const res = (arr, table) => (Array.isArray(arr) ? arr : []).map(e => (typeof e === 'string' || typeof e === 'number') ? (table && table[e]) : e).filter(x => x && typeof x === 'object');
                ((fl && fl.rooms) || []).forEach(rid => {
                    if (String(rid) === String(activeRoomId)) return;
                    const r = project.rooms && project.rooms[rid];
                    if (!r) return;
                    const pts = (r.points || []).map(p => ({ x: +p.x, y: +p.y }));
                    const s = { pts: pts, closed: !!r.isClosed, segs: segsOf(pts, !!r.isClosed), accent: false, dim: true, doors: [], windows: [], objects: [] };
                    res(r.doors, project.doors).forEach((d, i) => { if (validXY(d)) s.doors.push(doorSrc(d, i, false)); });
                    res(r.windows, project.windows).forEach((w, i) => { if (validXY(w)) s.windows.push(winSrc(w, i, false)); });
                    OBJ_LISTS.forEach(l => objectSrc(l[0], r[l[1]], null, false).forEach(o => s.objects.push(o)));
                    rooms.push(buildRoom(s, S));
                });
            }
        } catch (e) { console.warn('[3D] Etage nicht lesbar', e); }
        return { rooms: rooms, S: S };
    }

    // ==================================================================
    // EDITOR: Einhängen
    // ==================================================================
    function installEditor() {
        const RD = getRD();
        if (!RD) return false;
        if (RD.__t3d) return true;
        if (typeof RD.render !== 'function') return false;
        RD.__t3d = true;
        const H = HOST.editor;
        H.redraw = () => { try { RD.render(); } catch (e) { console.warn('[3D]', e); } };
        const FL = { on: false, rec: null };

        // Beim Zeichnen des Boden-Bildes entfallen: Fenster (werden in 3D gezeichnet), Fadenkreuz (wird am Boden neu gesetzt),
        // Symbole/Namen der Objekte (stehen auf den Körpern)
        wrap(RD, 'drawWindows', o => function () { if (FL.on) return; return o.apply(this, arguments); });
        wrap(RD, 'drawHoverCross', o => function () { if (FL.on) return; return o.apply(this, arguments); });
        wrap(RD, 'drawRoomObjects', o => function () {
            if (FL.on && FL.rec) FL.rec.mute = true;
            try { return o.apply(this, arguments); } finally { if (FL.rec) FL.rec.mute = false; }
        });

        const origRender = RD.render;
        RD.render = function () {
            const cv = this.canvas, ctx = this.ctx;
            if (!cv || !ctx || !(H.amount > 0.001) || this.__t3dBusy) return origRender.apply(this, arguments);
            const cam = makeCam(H.amount, cv.width, cv.height), reg = texRegion(cam);
            if (!reg) return origRender.apply(this, arguments);
            this.__t3dBusy = true;
            try {
                const off = getOff('editor', reg.w, reg.h), octx = off.getContext('2d'), rec = ensureRecorder(octx);
                rec.list = []; rec.mute = false; rec.ox = reg.x0; rec.oy = reg.y0;
                const sv = { canvas: this.canvas, ctx: this.ctx, ox: this.offsetX, oy: this.offsetY }, zoom = this.zoom || 1;
                this.canvas = off; this.ctx = octx;
                this.offsetX = sv.ox - reg.x0 / zoom; this.offsetY = sv.oy - reg.y0 / zoom;
                FL.on = true; FL.rec = rec;
                try { origRender.apply(this, arguments); }
                finally { FL.on = false; FL.rec = null; this.canvas = sv.canvas; this.ctx = sv.ctx; this.offsetX = sv.ox; this.offsetY = sv.oy; }
                ctx.save();
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.clearRect(0, 0, cam.W, cam.H);
                warp(ctx, off, reg.x0, reg.y0, cam);
                const sc = collectEditor(this);
                const hv = this.hover && Number.isFinite(this.hover.x) && Number.isFinite(this.hover.y) ? [this.hover.x, this.hover.y] : null;
                drawScene(ctx, cam, sc.rooms, sc.S, { hover: hv });
                replayTexts(ctx, cam, rec.list);
                ctx.restore();
            } finally { this.__t3dBusy = false; }
        };

        // Eingaben: Koordinaten auf die Bodenebene zurückrechnen
        const mapEvent = (cv, e, cam) => {
            const pt = (cx, cy) => mapClient(cv, cx, cy, cam);
            const touch = t => { const m = pt(t.clientX, t.clientY); return { identifier: t.identifier, target: t.target, clientX: m[0], clientY: m[1], pageX: t.pageX, pageY: t.pageY, screenX: t.screenX, screenY: t.screenY }; };
            return new Proxy(e, {
                get(t, k) {
                    if (k === 'clientX') return pt(t.clientX, t.clientY)[0];
                    if (k === 'clientY') return pt(t.clientX, t.clientY)[1];
                    if (k === 'touches' || k === 'changedTouches' || k === 'targetTouches') return t[k] ? Array.from(t[k], touch) : t[k];
                    const v = t[k];
                    return typeof v === 'function' ? v.bind(t) : v;
                }
            });
        };
        ['onMove', 'onDown', 'onRightClick', 'onWheelZoom', 'onDoubleClickZoom', 'onTouchStart', 'onTouchMove', 'onTouchEnd'].forEach(name => {
            wrap(RD, name, orig => function (e) {
                const cam = this.canvas ? camFor('editor', this.canvas) : null;
                if (!cam || !cam.on || !e) return orig.apply(this, arguments);
                return orig.apply(this, [mapEvent(this.canvas, e, cam)].concat(Array.prototype.slice.call(arguments, 1)));
            });
        });

        // Menü und Verbindungs-Dialog erscheinen dort, wo das Element in der 3D-Ansicht liegt
        wrap(RD, 'showContextMenu', orig => function (x, y, type, index) {
            const cam = this.canvas ? camFor('editor', this.canvas) : null;
            const p = (cam && cam.on) ? fwdClient(this.canvas, x, y, cam) : [x, y];
            const r = orig.call(this, p[0], p[1], type, index);
            try { addHeightButton(this, type, index); } catch (e) { console.warn('[3D] Höhen-Knopf', e); }
            return r;
        });
        wrap(RD, 'openDoorLinkPanel', orig => function (index, sx, sy) {
            const cam = this.canvas ? camFor('editor', this.canvas) : null;
            const p = (cam && cam.on) ? fwdClient(this.canvas, sx, sy, cam) : [sx, sy];
            return orig.call(this, index, p[0], p[1]);
        });
        return true;
    }

    function installEditorButton() {
        const box = document.getElementById('canvasToolsContainer');
        if (!box) return false;
        let b = document.getElementById('btn3D');
        if (!b) {
            b = document.createElement('button');
            b.id = 'btn3D'; b.type = 'button'; b.className = 'canvas-tool'; b.textContent = '3D';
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
    // EDITOR: Höhen-Panel (Knopf "↕" im Kontextmenü)
    // ==================================================================
    const DOOR_NAMES = { zimmertuer: 'Zimmertür', haustuer: 'Haustür', terrassentuer: 'Terrassentür', falttuer: 'Falttür', schiebetuer: 'Schiebetür', garagentor: 'Garagentor', gartentor: 'Gartentor', durchgang: 'Offener Durchgang' };
    const WIN_NAMES = { fenster: 'Fenster', fenster_doppelt: 'Doppelfenster', fenster_kipp: 'Kippfenster', fenster_schiebe: 'Schiebefenster', fenster_rund: 'Rundes Fenster' };

    function heightSpec(kind, el) {
        if (!el) return null;
        if (kind === 'door') {
            if (el.type === 'dachluke') return null;
            return { title: 'Höhe – ' + (el.customName || DOOR_NAMES[el.type] || 'Tür'), fields: [{ k: 'hCm', label: 'Türhöhe', def: CFG.doorCm, min: 60, max: 400 }], top: false };
        }
        if (kind === 'window') {
            if (el.type === 'dachfenster') return null;
            const d = winDefaults(el.type || 'fenster', (el.width || 80) * CM);
            return { title: 'Höhe – ' + (el.customName || WIN_NAMES[el.type || 'fenster'] || 'Fenster'),
                fields: [{ k: 'zCm', label: 'Brüstungshöhe (Unterkante)', def: d.z, min: 0, max: 400 }, { k: 'hCm', label: el.type === 'fenster_rund' ? 'Höhe (Durchmesser)' : 'Fensterhöhe', def: d.h, min: 10, max: 400 }], top: true };
        }
        const def = OBJ3D[el.type] || [0, 40];
        const od = (typeof global.roomObjectDef === 'function') ? global.roomObjectDef(el.type) : null;
        return { title: 'Höhe – ' + (el.customName || (od && od.label) || String(el.type || 'Objekt').replace(/_/g, ' ')),
            fields: [{ k: 'hCm', label: 'Höhe', def: def[1], min: 1, max: 400 }, { k: 'zCm', label: 'Unterkante / Montagehöhe', def: def[0], min: 0, max: 400 }], top: true };
    }

    let PANEL = null, panelTimer = 0, panelCtx = null;
    function flushSave() {
        clearTimeout(panelTimer); panelTimer = 0;
        const RD = getRD();
        try { if (RD && typeof activeRoomId !== 'undefined' && activeRoomId) RD.saveRoom(activeRoomId); } catch (e) { console.warn('[3D] Speichern', e); }
    }
    function closePanel() {
        if (panelCtx) flushSave();
        panelCtx = null;
        if (PANEL) PANEL.style.display = 'none';
    }
    function ensurePanel() {
        if (PANEL) return PANEL;
        const st = document.createElement('style');
        st.textContent = [
            '#h3d-panel{position:fixed;z-index:2147482000;display:none;width:300px;max-width:92vw;box-sizing:border-box;padding:12px 14px;border-radius:10px;background:rgba(14,14,14,.97);color:#fff;border:1px solid rgba(255,255,255,.25);font:13px Arial,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.6)}',
            '#h3d-panel .t{font-weight:700;font-size:14px;margin-bottom:8px}',
            '#h3d-panel label{display:block;margin:8px 0 3px;opacity:.8}',
            '#h3d-panel input{width:100%;box-sizing:border-box;padding:6px 8px;background:#222;color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:6px;font:inherit}',
            '#h3d-panel .info{margin-top:9px;line-height:1.4;opacity:.85}#h3d-panel .warn{color:#ffb86c}',
            '#h3d-panel .row{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}',
            '#h3d-panel button{background:#333;color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:6px;padding:6px 11px;cursor:pointer;font:inherit}',
            'body:not(.editor-mode) #h3d-panel{display:none!important}'
        ].join('');
        document.head.appendChild(st);
        PANEL = document.createElement('div');
        PANEL.id = 'h3d-panel';
        document.body.appendChild(PANEL);
        document.addEventListener('mousedown', e => { if (PANEL.style.display !== 'none' && !PANEL.contains(e.target)) closePanel(); }, true);
        document.addEventListener('keydown', e => { if (PANEL.style.display !== 'none' && (e.key === 'Escape' || e.key === 'Enter')) closePanel(); });
        return PANEL;
    }
    function openHeightPanel(RD, kind, el, anchor) {
        const spec = heightSpec(kind, el);
        if (!spec) return;
        closePanel();
        const P = ensurePanel();
        panelCtx = { RD: RD, el: el };
        P.replaceChildren();
        const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
        P.appendChild(mk('div', 't', spec.title));
        const inputs = {};
        const info = mk('div', 'info');
        const cur = f => { const v = num(el[f.k]); return v !== null ? v : f.def; };
        const refreshInfo = () => {
            const z = spec.top ? cur(spec.fields.find(f => f.k === 'zCm')) : 0, h = cur(spec.fields.find(f => f.k === 'hCm'));
            const top = z + h;
            info.className = 'info' + (top > CFG.wallCm ? ' warn' : '');
            info.textContent = 'Oberkante: ' + Math.round(top) + ' cm · Wandhöhe ' + CFG.wallCm + ' cm' + (top > CFG.wallCm ? ' – ragt über die Wand' : '') + '. Eingabe in cm.';
        };
        spec.fields.forEach(f => {
            P.appendChild(mk('label', '', f.label + ' (cm)'));
            const inp = document.createElement('input');
            inp.type = 'number'; inp.step = '1'; inp.min = String(f.min); inp.max = String(f.max); inp.value = String(Math.round(cur(f) * 10) / 10);
            inp.setAttribute('data-k', f.k);
            inp.addEventListener('input', () => {
                const v = parseFloat(inp.value);
                if (!Number.isFinite(v)) return;
                el[f.k] = Math.round(clamp(v, f.min, f.max) * 10) / 10;
                refreshInfo();
                try { RD.render(); } catch (e) { /* ignore */ }
                clearTimeout(panelTimer); panelTimer = setTimeout(flushSave, 350);
            });
            inp.addEventListener('change', () => { const v = parseFloat(inp.value); inp.value = String(Number.isFinite(v) ? clamp(v, f.min, f.max) : cur(f)); });
            inputs[f.k] = inp;
            P.appendChild(inp);
        });
        P.appendChild(info);
        refreshInfo();
        const row = mk('div', 'row');
        const bd = mk('button', '', 'Standard'); bd.type = 'button'; bd.id = 'h3d-default';
        bd.addEventListener('click', () => {
            spec.fields.forEach(f => { delete el[f.k]; inputs[f.k].value = String(f.def); });
            refreshInfo();
            try { RD.render(); } catch (e) { /* ignore */ }
            flushSave();
        });
        const bc = mk('button', '', 'Schließen'); bc.type = 'button'; bc.id = 'h3d-close';
        bc.addEventListener('click', closePanel);
        row.appendChild(bd); row.appendChild(bc); P.appendChild(row);
        P.style.display = 'block';
        const w = P.offsetWidth || 300, h = P.offsetHeight || 200, a = anchor || { x: 200, y: 120 };
        P.style.left = Math.max(8, Math.min(a.x, window.innerWidth - w - 8)) + 'px';
        P.style.top = Math.max(56, Math.min(a.y, window.innerHeight - h - 8)) + 'px';
        const first = P.querySelector('input'); if (first) { first.focus(); first.select(); }
    }
    function addHeightButton(RD, type, index) {
        let kind = null, el = null;
        if (type === 'door') { kind = 'door'; el = (RD.doors || [])[index]; }
        else if (type === 'window') { kind = 'window'; el = (RD.windows || [])[index]; }
        else {
            const l = OBJ_LISTS.find(x => x[0] === type);
            if (l) { kind = 'object'; const list = typeof RD.getRoomObjectList === 'function' ? RD.getRoomObjectList(type) : RD[l[1]]; el = list && list[index]; }
        }
        if (!kind || !el || !heightSpec(kind, el) || typeof RD.addContextButton !== 'function' || !RD.contextMenuEl) return;
        RD.addContextButton('↕', () => {
            const m = RD.contextMenuEl, r = m.getBoundingClientRect();
            openHeightPanel(RD, kind, el, { x: r.left, y: r.bottom + 6 });
        }, true);
        const b = RD.contextMenuEl.lastElementChild;
        if (b) b.title = 'Höhe und Montagehöhe (3D) einstellen';
        const m = RD.contextMenuEl, r = m.getBoundingClientRect();                         // Menü ist jetzt etwas breiter: im Fenster halten
        if (r.right > window.innerWidth - 6) m.style.left = Math.max(4, window.innerWidth - 6 - r.width) + 'px';
    }

    // ==================================================================
    // SMARTHOME-ANSICHT
    // ==================================================================
    let rawCache = { model: null, map: {} };
    function rawHeights(V) {
        if (V.model && rawCache.model === V.model) return rawCache.map;
        const map = {};
        try {
            const raw = JSON.parse(global.localStorage.getItem('project_' + V.projectId) || 'null');
            if (raw && raw.rooms) Object.values(raw.rooms).forEach(r => ['furniture', 'devices', 'smartContainers', 'garden'].forEach(l => (Array.isArray(r[l]) ? r[l] : []).forEach(o => { if (o && o.id) map[o.id] = { zCm: o.zCm, hCm: o.hCm }; })));
        } catch (e) { /* ignore */ }
        rawCache = { model: V.model, map: map };
        return map;
    }
    function collectView(V) {
        const dpr = V._dpr || 1, k = V.cam.k, cx = V.cam.x, cy = V.cam.y;
        const S = { toF: (x, y) => [(x * k + cx) * dpr, (y * k + cy) * dpr], unit: k * dpr, wallH: CFG.wallCm / CM * k * dpr };
        const L = global.SmartHomeLiveState, raw = rawHeights(V), hasA = !!V.activeRoom;
        const isOpen = it => (L && L.isOpen) ? !!L.isOpen(it) : !!(it && it.isOpen);
        const rooms = V._floorRooms().map(r => {
            const src = { pts: r.pts, closed: r.closed, segs: (r.walls || []).map(w => ({ x1: w.a.x, y1: w.a.y, x2: w.b.x, y2: w.b.y })), accent: hasA && r.id === V.activeRoom, dim: hasA && r.id !== V.activeRoom, doors: [], windows: [], objects: [] };
            (r.doors || []).forEach(d => { const it = d.item || {}; src.doors.push({ type: it.type, seg: d.wall, x: d.cx, y: d.cy, width: d.width, hinge: it.hinge, side: it.side, open: isOpen(it), hCm: it.hCm, color: it.design && it.design.blatt && it.design.blatt.color }); });
            (r.windows || []).forEach(w => { const it = w.item || {}; src.windows.push({ type: it.type, seg: w.wall, x: w.cx, y: w.cy, width: w.width, hinge: it.hinge, side: it.side, open: isOpen(it), zCm: it.zCm, hCm: it.hCm, rol: !!it.hasRolladen, rolPos: (L && L.rolladen) ? L.rolladen(it) : num(it.rolladenPos) }); });
            (r.scenery || []).forEach(o => { const h = raw[o.id] || {}; src.objects.push({ kind: o.kind, type: o.type, x: o.x, y: o.y, w: o.w, h: o.h, rot: o.rot, zCm: h.zCm, hCm: h.hCm, color: o.color, icon: o.icon, lit: (L && L.isOn) ? !!L.isOn(o) : !!(o.state && o.state.on), label: o.name }); });
            ((V.model && V.model.markers) || []).filter(m => m.roomId === r.id).forEach(m => { const h = raw[m.id] || {}; src.objects.push({ kind: 'smart', type: m.type || 'smartcontainer', x: m.x, y: m.y, w: m.w, h: m.h, rot: m.rot, zCm: h.zCm, hCm: h.hCm, color: '#f0c66e', icon: null, lit: false }); });
            return buildRoom(src, S);
        });
        return { rooms: rooms, S: S };
    }
    let vBusy = false;
    function installView() {
        const V = global.SmartHomeView;
        if (!V) return false;
        if (V.__t3d) return true;
        if (typeof V.draw !== 'function' || typeof V._floorRooms !== 'function' || typeof V._renderToolbar !== 'function') return false;
        V.__t3d = true;
        const H = HOST.view;
        H.redraw = () => { try { if (V.canvas && V.ctx) V.draw(); } catch (e) { console.warn('[3D]', e); } };
        const FL = { on: false, rec: null };
        wrap(V, '_drawWindow', o => function () { if (FL.on) return; return o.apply(this, arguments); });
        wrap(V, '_drawObject', o => function () {
            if (FL.on && FL.rec) FL.rec.mute = true;
            try { return o.apply(this, arguments); } finally { if (FL.rec) FL.rec.mute = false; }
        });

        const origDraw = V.draw;
        V.draw = function () {
            if (!(H.amount > 0.001) || !this.ctx || !this.canvas || vBusy) return origDraw.apply(this, arguments);
            if (!this._resize()) return;
            const cv = this.canvas, real = this.ctx, cam = makeCam(H.amount, cv.width, cv.height), reg = texRegion(cam);
            if (!reg) return origDraw.apply(this, arguments);
            vBusy = true;
            try {
                const dpr = this._dpr || 1, theme = global.SmartHomeTheme && global.SmartHomeTheme.colors, bg = (theme && theme.background) || '#12100E';
                const off = getOff('view', reg.w, reg.h), octx = off.getContext('2d'), rec = ensureRecorder(octx);
                rec.list = []; rec.mute = false; rec.ox = reg.x0; rec.oy = reg.y0;
                octx.fillStyle = bg; octx.fillRect(0, 0, reg.w, reg.h);
                const savedCam = this.cam;
                this.ctx = octx; this.cam = { k: savedCam.k, x: savedCam.x - reg.x0 / dpr, y: savedCam.y - reg.y0 / dpr };
                FL.on = true; FL.rec = rec;
                try { origDraw.apply(this, arguments); }
                finally { FL.on = false; FL.rec = null; this.ctx = real; this.cam = savedCam; }
                real.save();
                real.setTransform(1, 0, 0, 1, 0, 0);
                real.fillStyle = bg; real.fillRect(0, 0, cam.W, cam.H);
                warp(real, off, reg.x0, reg.y0, cam);
                const sc = collectView(this);
                drawScene(real, cam, sc.rooms, sc.S, null);
                replayTexts(real, cam, rec.list);
                real.restore();
            } finally { vBusy = false; }
        };

        // Kopfleiste: Knopf "3D" direkt hinter "Gesamt" (die Leiste wird bei jedem Wechsel neu aufgebaut)
        const inject = () => {
            const bar = V._toolbar;
            if (!bar || !bar.isConnected) return;
            let b = bar.querySelector('#shv-3d');
            if (!b) {
                b = document.createElement('button');
                b.id = 'shv-3d'; b.type = 'button'; b.textContent = '3D'; b.title = '3D-Ansicht ein-/ausschalten'; b.setAttribute('aria-label', '3D-Ansicht');
                b.addEventListener('click', () => animate(HOST.view, HOST.view.on ? 0 : 1));
                const ges = Array.prototype.find.call(bar.querySelectorAll('button'), x => x.textContent.trim() === 'Gesamt');
                if (ges && ges.parentNode === bar) bar.insertBefore(b, ges.nextSibling); else bar.appendChild(b);
            }
            b.classList.toggle('shv3d-on', HOST.view.on);
            b.setAttribute('aria-pressed', HOST.view.on ? 'true' : 'false');
        };
        H.sync = inject;
        wrap(V, '_renderToolbar', o => function () { const r = o.apply(this, arguments); try { inject(); } catch (e) { /* ignore */ } return r; });
        inject();

        // Eingaben auf dem Ansichts-Canvas: mit zurückgerechneten Koordinaten neu auslösen
        ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mousemove', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel'].forEach(type => {
            global.addEventListener(type, ev => {
                if (ev.__t3d) return;
                const cv = V.canvas;
                if (!cv || ev.target !== cv) return;
                const cam = camFor('view', cv);
                if (!cam.on) return;
                const m = mapClient(cv, ev.clientX, ev.clientY, cam);
                const init = { bubbles: ev.bubbles, cancelable: ev.cancelable, composed: ev.composed, view: ev.view, detail: ev.detail, screenX: ev.screenX, screenY: ev.screenY,
                    clientX: m[0], clientY: m[1], ctrlKey: ev.ctrlKey, shiftKey: ev.shiftKey, altKey: ev.altKey, metaKey: ev.metaKey, button: ev.button, buttons: ev.buttons, relatedTarget: ev.relatedTarget };
                let ne;
                try {
                    if (type === 'wheel') ne = new WheelEvent(type, Object.assign(init, { deltaX: ev.deltaX, deltaY: ev.deltaY, deltaZ: ev.deltaZ, deltaMode: ev.deltaMode }));
                    else if (type.indexOf('pointer') === 0) ne = new PointerEvent(type, Object.assign(init, { pointerId: ev.pointerId, width: ev.width, height: ev.height, pressure: ev.pressure, tangentialPressure: ev.tangentialPressure, tiltX: ev.tiltX, tiltY: ev.tiltY, twist: ev.twist, pointerType: ev.pointerType, isPrimary: ev.isPrimary }));
                    else ne = new MouseEvent(type, init);
                } catch (err) { return; }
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

    global.Smarthome3D = {
        version: '2.0', config: CFG, editor: api(HOST.editor), view: api(HOST.view), _boot: boot, _debug: DEBUG,
        _proj: proj, _unproj: unproj, _cam: (host, cv) => camFor(host, cv), _defaults: { OBJ3D: OBJ3D, winDefaults: winDefaults },
        _openHeightPanel: openHeightPanel, _heightSpec: heightSpec
    };

    boot();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    window.addEventListener('load', boot);
    let tries = 0;
    const retry = setInterval(() => {
        tries++;
        const done = global.SmartHomeView && global.SmartHomeView.__t3d && document.getElementById('btn3D');
        if (!done) { try { boot(); } catch (e) { /* ignore */ } }
        if (done || tries > 40) clearInterval(retry);
    }, 250);
})(window);
