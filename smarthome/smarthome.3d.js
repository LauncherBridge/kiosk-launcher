/* ============================================================================
 * smarthome.3d.js  –  3D-Sicht für Editor und SmartHome-Ansicht (Zusatzmodul, Version 3.2)
 *
 * Einbindung: genau EINE Zeile in index.html, NACH smarthome.ui.js:
 *     <script src="smarthome.3d.js"></script>
 * Es werden keine bestehenden Dateien verändert; das Modul hängt sich zur Laufzeit ein.
 *
 * Kamera
 *   Draufsicht -> Klick auf "3D": Raum bzw. Etage kippt animiert NACH HINTEN (Blick von schräg oben) und dreht sich leicht
 *   (Blick auf eine Ecke). Perspektive, Verdeckung hinten -> vorn. In 3D gibt es zwei Regler (Drehen, Kippen) und "Reset".
 *   Bewegen, Zoomen, Klicken, Ziehen, Kontextmenü und Touch arbeiten unverändert: Eingaben werden auf die Bodenebene bzw.
 *   – bei Elementen, die nicht auf dem Boden stehen – auf deren UNTERSEITE zurückgerechnet (Greifpunkt = Unterkante).
 *
 * Darstellung
 *   - Boden: das normale Bild von Editor bzw. Ansicht wird als Textur auf den Boden gelegt. Fenster unterbrechen dabei die
 *     Wandlinie am Boden NICHT (die Wand steht unter dem Fenster massiv); Türen bleiben wie bisher.
 *   - Wände: 2,40 m, halbtransparent, je Wand eine durchgängige Fläche mit Öffnungen für Türen und Fenster.
 *   - Türen: stehendes Türblatt; Viertelkreis liegt am Boden. Fenster: Glas auf Brüstungshöhe, Flügel + Viertelkreise an der
 *     Unterkante. Rolladen außen (offen / halb / zu). Markise: eingefahren / halb / ganz ausgefahren.
 *   - Alle Objekte als Körper mit Höhe und Unterkante. Erhöhte Objekte (Wand-, Deckenlampen, Markise ...) lassen am Boden nur
 *     einen dezenten Fußabdruck. Eingeschaltete Fernseher/Monitore leuchten auf der Frontfläche (lokale +y-Seite), nicht oben.
 *
 * Lampen
 *   - Deckenlampen (Deckenleuchte, Pendelleuchte, Kronleuchter, Einbaustrahler) und frei im Raum stehende Lichtleisten
 *     (LED-Streifen, Lichtleiste/Röhre, Schienenstrahler) hängen an der Decke: die Höhe ist fest, im Editor gibt es keinen Höhen-Knopf.
 *   - Berührt eine solche Lichtleiste eine Wand, gilt sie als Wandleuchte: ihre Höhe lässt sich einstellen.
 *   - Eingeschaltete Lampen leuchten den Boden aus und – wenn eine Wand näher als 60 cm ist – auch die Wand (nahe = heller).
 *
 * Wandobjekte (Wandleuchte, Steckdose, Lichtschalter ...) lassen sich nur an einer Wand platzieren, die Markise nur an der
 * AUSSENSEITE einer Wand. Sie speichern wallIndex + t und wandern mit der Wand.
 *
 * Höhen (cm) im Projekt, am jeweiligen Element:  hCm = Höhe, zCm = Unterkante / Montagehöhe (Fenster: Brüstung).
 * Markise: markisePos = 0 (eingefahren) | 50 (halb) | 100 (ganz ausgefahren).
 *
 * Einstellungen: Smarthome3D.config -> pitch, yaw (Standardwerte), perspective, fit, ms, wallCm, doorCm, sillCm, windowCm,
 *   frontWallOpacity, elevCm, glowNearCm, wallTypes[], outsideTypes[], ceilFixed[], ceilFree[], hangTypes[], screenTypes[]
 * Bildausrichtung (neu in 3.2): Knopf "↻ 90°" rechts neben "3D" (Editor und Ansicht) dreht das Bild in 90°-Schritten, in 2D und in 3D.
 *   Es ist eine eigene Ausrichtung: "Reset" setzt nur Drehen/Kippen der 3D-Regler zurück, nicht die 90°-Ausrichtung.
 *   Die Regler (Drehen/Kippen/Reset) stehen in der Ansicht LINKS von "Gesamt"/"3D", dadurch verschiebt sich "3D" beim Einblenden nie.
 *   Passen die Regler nicht mehr in die Zeile (Tablet, schmale Fenster), stehen sie in einer eigenen Zeile unter der Leiste.
 * Drehung in der Ansicht: Beim Drehen passt die Ansicht ihren Inhalt (Etage bzw. gewählter Raum) für die neue Ausrichtung selbst maximal groß in die
 * nutzbare Fläche ein (_target); "Gesamt", Raumwahl und Größenänderung tun das ebenfalls. Der Editor passt Zoom und Lage ebenso für die Drehung an
 * (centerView/centerViewOnFloor); ohne diese Methoden im Editor bleibt es beim nachträglichen Verkleinern (rfit).
 * Übergabe Ansicht → Editor: Beim Klick auf "Editor öffnen" übernimmt der Editor 2D/3D, Drehung, Kippung (Drehen/Kippen) sowie Zoom und Lage der Ansicht
 * (Zoom als Vielfaches der jeweiligen Einpassung; derselbe Weltpunkt in der Mitte der nutzbaren Fläche).
 * API: Smarthome3D.editor / Smarthome3D.view -> isOn() set(bool) toggle() amount() angles() setAngles(yaw,pitch) resetAngles()
 *      rotate90() rotation() setRotation(grad)
 *      Live (Smart Device): SmartHomeLiveState.set("<Markise-ID>", { markise: 0..100 })
 * ========================================================================== */
(function (global) {
    'use strict';
    if (global.Smarthome3D) return;

    const DEG = Math.PI / 180;
    const CM = 2.5;                                  // cm je Welteinheit (40 Einheiten = 1 m)
    const CFG = {
        pitch: 52, yaw: 30, perspective: 3.0, ms: 700,
        wallCm: 240, doorCm: 200, sillCm: 85, windowCm: 105,
        frontWallOpacity: 0.3, texMax: 2.2, fit: 0.82, elevCm: 10, glowNearCm: 60, touchWorld: 4, legacyWallWorld: 60,
        wallTypes: ['lampe_wand', 'steckdose', 'lichtschalter', 'thermostat', 'tuerklingel', 'kamera', 'bewegungsmelder', 'klimaanlage', 'heizkoerper', 'wallbox', 'dunstabzug', 'markise'],
        outsideTypes: ['markise'],
        ceilFixed: ['lampe_decke', 'lampe_pendel', 'lampe_kronleuchter', 'lampe_spot'],
        ceilFree: ['lampe_led', 'lampe_roehre', 'lampe_schiene'],
        hangTypes: ['lampe_pendel', 'lampe_kronleuchter'],
        screenTypes: ['fernseher', 'monitor']
    };
    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };

    // ------------------------------------------------------------------
    // Zustand je Host (Editor / Ansicht): Kippung an/aus + eigene Winkel
    // ------------------------------------------------------------------
    function makeHost(name) { return { name: name, on: false, amount: 0, from: 0, to: 0, t0: 0, dur: 0, raf: 0, redraw: null, sync: null, pitch: CFG.pitch, yaw: CFG.yaw, tween: 0, rot: 0, rotA: 0, rotTween: 0 }; }
    const HOST = { editor: makeHost('editor'), view: makeHost('view') };
    const PICKS = { editor: [], view: [] };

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
    function resetAngles(h) {
        cancelAnimationFrame(h.tween);
        const y0 = h.yaw, p0 = h.pitch, t0 = performance.now();
        const step = now => {
            const p = Math.min(1, (now - t0) / 350), e = ease(p);
            h.yaw = y0 + (CFG.yaw - y0) * e; h.pitch = p0 + (CFG.pitch - p0) * e;
            syncSliders(h);
            try { if (h.redraw) h.redraw(); } catch (err) { /* ignore */ }
            if (p < 1) h.tween = requestAnimationFrame(step); else { h.tween = 0; h.yaw = CFG.yaw; h.pitch = CFG.pitch; syncSliders(h); }
        };
        h.tween = requestAnimationFrame(step);
    }
    // Bildausrichtung in 90°-Schritten (gilt in 2D UND 3D): h.rot = Ziel, h.rotA = aktueller (animierter) Winkel in Grad
    function rotateTo(h, target) {
        h.rot = target;
        try { if (h.onRotate) h.onRotate(); } catch (err) { /* ignore */ }                // Ansicht: Inhalt für die neue Ausrichtung einpassen
        cancelAnimationFrame(h.rotTween);
        const a0 = h.rotA, t0 = performance.now(), dur = 380;
        const step = now => {
            const p = Math.min(1, (now - t0) / dur), e = ease(p);
            h.rotA = a0 + (h.rot - a0) * e;
            try { if (h.redraw) h.redraw(); } catch (err) { /* ignore */ }
            if (p < 1) h.rotTween = requestAnimationFrame(step);
            else {
                h.rotTween = 0; h.rot = ((h.rot % 360) + 360) % 360; h.rotA = h.rot;
                try { if (h.redraw) h.redraw(); } catch (err) { /* ignore */ }
                if (h.sync) h.sync();
            }
        };
        if (h.sync) h.sync();
        h.rotTween = requestAnimationFrame(step);
    }
    const rotNorm = h => ((h.rot % 360) + 360) % 360;
    // Beschriftung des Drehknopfs: zeigt die AKTUELLE Ausrichtung (0°, 90°, 180°, 270°); ein Klick dreht um weitere 90°
    function labelRot(btn, h) {
        if (!btn) return;
        const d = rotNorm(h), txt = '↻ ' + d + '°';
        if (btn.textContent !== txt) btn.textContent = txt;
        btn.title = 'Ausrichtung: ' + d + '° – klicken dreht um weitere 90°';
        btn.setAttribute('aria-label', 'Ausrichtung ' + d + ' Grad, um 90 Grad weiterdrehen');
    }
    const rotActive = h => { const r = ((h.rotA % 360) + 360) % 360; return r > 0.01 && r < 359.99; };

    function api(h) {
        return {
            rotate90() { rotateTo(h, h.rot + 90); },
            rotation() { return rotNorm(h); },
            setRotation(deg) { const d = ((Math.round(Number(deg) / 90) * 90 - h.rot) % 360 + 360) % 360; rotateTo(h, h.rot + d); },
            isOn() { return h.on; }, amount() { return h.amount; }, set(on) { animate(h, on ? 1 : 0); }, toggle() { animate(h, h.on ? 0 : 1); },
            angles() { return { yaw: h.yaw, pitch: h.pitch }; },
            setAngles(yaw, pitch) { if (num(yaw) !== null) h.yaw = clamp(Number(yaw), -180, 180); if (num(pitch) !== null) h.pitch = clamp(Number(pitch), 5, 85); syncSliders(h); try { if (h.redraw) h.redraw(); } catch (e) { /* ignore */ } },
            resetAngles() { resetAngles(h); }
        };
    }

    // ------------------------------------------------------------------
    // Kamera: Blick von schräg oben. Boden = Ebene (X,Y) in Canvas-Pixeln, Höhe z in Pixeln nach oben.
    //   Drehung (yaw) um die senkrechte Achse durch die Bildmitte, dann Neigung (pitch) nach hinten, dann Perspektive.
    //   Bei amount = 0 ist die Abbildung die Identität (Draufsicht).
    // ------------------------------------------------------------------
    function makeCam(amount, W, H, host) {
        amount = amount > 0.001 ? amount : 0;                                      // scene = 3D-Kippung aktiv; on = irgendeine Abbildung aktiv (Kippung oder 90°-Drehung)
        const rotA = host ? host.rotA : 0;
        const th = amount * (host ? host.pitch : CFG.pitch) * DEG, ps = (amount * (host ? host.yaw : CFG.yaw) + rotA) * DEG;
        const R = Math.hypot(W, H) / 2;
        const rr = ((rotA % 360) + 360) % 360, rotOn = rr > 0.01 && rr < 359.99;
        const rc = Math.abs(Math.cos(rotA * DEG)), rs = Math.abs(Math.sin(rotA * DEG));
        const rfit = (rotOn && !(host && host.refit)) ? Math.min(W / (W * rc + H * rs), H / (W * rs + H * rc)) : 1;   // rot-fit: die Ansicht (host.refit) passt ihren Inhalt für die Drehung selbst ein   // gedrehtes Bild: so verkleinern, dass das sichtbare Rechteck hineinpasst
        return {
            amount: amount, scene: amount > 0, on: amount > 0 || rotOn, W: W, H: H, px: W / 2, py: H / 2, D: Math.max(400, CFG.perspective * R),
            m: (1 - (1 - CFG.fit) * amount) * rfit,
            th: th, ps: ps, ct: Math.cos(th), st: Math.sin(th), cp: Math.cos(ps), sp: Math.sin(ps)
        };
    }
    // -> [x, y, Tiefe, Maßstab]
    function proj(cam, X, Y, z) {
        if (cam.st === 0) z = 0;                                                    // reine Drehung (2D): Höhen spielen keine Rolle
        const u = X - cam.px, v = Y - cam.py;
        const a = u * cam.cp - v * cam.sp, b = u * cam.sp + v * cam.cp;
        const dep = Math.max(cam.D * 0.06, cam.D - b * cam.st - z * cam.ct);
        const s = cam.D / dep, m = cam.m;
        return [cam.px + a * s * m, cam.py + (b * cam.ct - z * cam.st) * s * m, dep, s * m];
    }
    // Bildschirmpunkt -> Punkt der waagerechten Ebene in Höhe z (Standard: Boden) oder null
    function unprojAt(cam, x, y, z) {
        z = cam.st === 0 ? 0 : (z || 0);
        const qx = (x - cam.px) / cam.m, qy = (y - cam.py) / cam.m;
        const den = cam.ct * cam.D + qy * cam.st;
        if (den < 0.05 * cam.D) return null;
        const b = (qy * cam.D + z * (cam.st * cam.D - qy * cam.ct)) / den;
        const dep = cam.D - b * cam.st - z * cam.ct;
        const a = qx * dep / cam.D;
        return [cam.px + a * cam.cp + b * cam.sp, cam.py - a * cam.sp + b * cam.cp];
    }
    const unproj = (cam, x, y) => unprojAt(cam, x, y, 0);
    function toCanvas(cv, cx, cy) { const r = cv.getBoundingClientRect(); return [(cx - r.left) * cv.width / (r.width || 1), (cy - r.top) * cv.height / (r.height || 1), r]; }
    // Client-Koordinaten (gekippte Anzeige) -> Client-Koordinaten der flachen Ebene. grab = {z, dx, dy}: Greifen an der Unterseite
    function mapClient(cv, cx, cy, cam, grab) {
        const t = toCanvas(cv, cx, cy), r = t[2];
        let sx = t[0], sy = t[1], z = 0;
        if (grab) { sx += grab.dx; sy += grab.dy; z = grab.z; }
        const g = unprojAt(cam, sx, sy, z);
        return g ? [r.left + g[0] * r.width / cv.width, r.top + g[1] * r.height / cv.height] : [cx, cy];
    }
    // flache Client-Koordinaten (in Höhe z) -> gekippte Anzeige
    function fwdClient(cv, cx, cy, cam, z) {
        const t = toCanvas(cv, cx, cy), r = t[2], p = proj(cam, t[0], t[1], z || 0);
        return [r.left + p[0] * r.width / cv.width, r.top + p[1] * r.height / cv.height];
    }
    function polyHit(x, y, poly) {
        let inside = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            if (((poly[i][1] > y) !== (poly[j][1] > y)) && (x < (poly[j][0] - poly[i][0]) * (y - poly[i][1]) / ((poly[j][1] - poly[i][1]) || 1e-9) + poly[i][0])) inside = !inside;
        }
        return inside;
    }
    function hull(points) {
        const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        if (p.length < 3) return p;
        const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
        const lo = [], up = [];
        p.forEach(q => { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); });
        for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
        up.pop(); lo.pop();
        return lo.concat(up);
    }
    // Welches erhöhte/stehende Element liegt unter dem Zeiger? Objekte haben Vorrang vor Fenstern/Türen, sonst gewinnt das nächste.
    function pickAtClient(host, cv, cx, cy) {
        const arr = PICKS[host];
        if (!arr || !arr.length || !cv) return null;
        const t = toCanvas(cv, cx, cy);
        let best = null, bestRank = 9;
        arr.forEach(p => {
            if (!polyHit(t[0], t[1], p.poly)) return;
            const rank = p.kind === 'obj' ? 0 : 1;
            if (!best || rank < bestRank || (rank === bestRank && p.dep < best.dep)) { best = p; bestRank = rank; }
        });
        return best;
    }
    function makeGrab(cam, cv, pick, cx, cy) {
        const t = toCanvas(cv, cx, cy), a = proj(cam, pick.X, pick.Y, pick.z0);
        return { z: pick.z0, dx: a[0] - t[0], dy: a[1] - t[1] };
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
        // rot90-fix: reine 90°-Drehung (2D) ist begrenzt -> nicht beschneiden (sonst fehlen links/rechts Streifen)
        const flat = cam.st === 0 && (x1 - x0) * (y1 - y0) <= mw * mh;
        if (!flat) {
            if (x1 - x0 > mw) { x0 = Math.max(x0, cam.px - mw / 2); x1 = Math.min(x1, cam.px + mw / 2); }
            if (y1 - y0 > mh) { y0 = Math.max(y0, cam.py - mh / 2); y1 = Math.min(y1, cam.py + mh / 2); }
        }
        x0 = Math.floor(x0); y0 = Math.floor(y0);
        return { x0: x0, y0: y0, w: Math.max(16, Math.ceil(x1 - x0)), h: Math.max(16, Math.ceil(y1 - y0)) };
    }
    function warp(dst, tex, tx0, ty0, cam) {
        if (cam.st === 0) {                                                         // reine Drehung (2D): ein einziges scharfes Bild
            const o = proj(cam, tx0, ty0, 0), ex = proj(cam, tx0 + 1, ty0, 0), ey = proj(cam, tx0, ty0 + 1, 0);
            dst.save();
            dst.imageSmoothingEnabled = true;
            dst.setTransform(ex[0] - o[0], ex[1] - o[1], ey[0] - o[0], ey[1] - o[1], o[0], o[1]);
            dst.drawImage(tex, 0, 0);
            dst.restore();
            return;
        }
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
    // Beschriftungen: im Boden-Bild nur aufzeichnen und danach aufrecht (nicht verzerrt) zeichnen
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
            const size = (mm ? parseFloat(mm[1]) : 12) * t.sc * (cam.st === 0 ? p[3] : clamp(p[3], 0.7, 1.3));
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
        lampe_tisch: [75, 35], lampe_schreibtisch: [75, 40], lampe_nachttisch: [50, 30], lampe_wand: [150, 20], lampe_led: [237, 3], lampe_roehre: [232, 8],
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
    const isWallType = t => CFG.wallTypes.indexOf(String(t)) >= 0;
    const isOutsideType = t => CFG.outsideTypes.indexOf(String(t)) >= 0;
    const isCeilType = t => CFG.ceilFixed.indexOf(String(t)) >= 0 || CFG.ceilFree.indexOf(String(t)) >= 0;
    // Unterkante eines Objekts in cm (gespeichert oder Standard)
    function objZ0(o) { const z = num(o && o.zCm); return z !== null ? z : ((OBJ3D[o && o.type] || [0])[0]); }
    // Erhöhtes Objekt (nicht auf dem Boden): hinterlässt am Boden nur einen dezenten Fußabdruck
    function isElevated(o) { return !!o && (isCeilType(o.type) || objZ0(o) >= CFG.elevCm); }

    // ------------------------------------------------------------------
    // Lampen und Wände (Weltkoordinaten): nächste Wand, Decken-/Wandbefestigung
    //   segs: [{x1,y1,x2,y2}]  ->  { i: Wandindex, d: Abstand der Grundfläche zur Wand, fx/fy: Fußpunkt der Lampenmitte, t }
    // ------------------------------------------------------------------
    function nearestWallWorld(x, y, w, h, rotDeg, segs) {
        if (!segs || !segs.length) return null;
        const r = (rotDeg || 0) * DEG, cr = Math.cos(r), sr = Math.sin(r), pts = [[x, y]], Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        for (let e = 0; e < 4; e++) {
            const a = Q[e], b = Q[(e + 1) % 4];
            for (let k = 0; k < 8; k++) {
                const f = k / 8, lx = (a[0] + (b[0] - a[0]) * f) * w / 2, ly = (a[1] + (b[1] - a[1]) * f) * h / 2;
                pts.push([x + lx * cr - ly * sr, y + lx * sr + ly * cr]);
            }
        }
        let best = null;
        segs.forEach((s, i) => {
            const dx = s.x2 - s.x1, dy = s.y2 - s.y1, L2 = dx * dx + dy * dy;
            if (!L2) return;
            let d = Infinity;
            pts.forEach(p => { const t = clamp(((p[0] - s.x1) * dx + (p[1] - s.y1) * dy) / L2, 0, 1); d = Math.min(d, Math.hypot(p[0] - (s.x1 + dx * t), p[1] - (s.y1 + dy * t))); });
            if (!best || d < best.d) { const t = clamp(((x - s.x1) * dx + (y - s.y1) * dy) / L2, 0, 1); best = { i: i, d: d, fx: s.x1 + dx * t, fy: s.y1 + dy * t, t: t }; }
        });
        return best;
    }
    // 'ceiling' = hängt an der Decke (Höhe fest), 'wall' = Wandleuchte (Höhe einstellbar), null = keine Deckenlampe
    function mountKind(type, nw) {
        const t = String(type);
        if (CFG.ceilFixed.indexOf(t) >= 0) return 'ceiling';
        if (CFG.ceilFree.indexOf(t) >= 0) return (nw && nw.d <= CFG.touchWorld) ? 'wall' : 'ceiling';
        return null;
    }

    // Markise: 0 = eingefahren, 50 = halb, 100 = ganz ausgefahren
    const AWN = { live: Object.create(null) };
    const awningPos = o => { const l = o && o.id ? AWN.live[o.id] : undefined; if (l !== undefined) return l; const v = num(o && o.markisePos); return v === null ? 0 : clamp(v, 0, 100); };
    const awningFrac = pos => 0.15 + 0.85 * clamp(pos, 0, 100) / 100;
    const awningLabel = pos => pos <= 0 ? 'eingefahren' : (pos >= 100 ? 'ganz ausgefahren' : 'halb ausgefahren (' + Math.round(pos) + ' %)');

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
        const out = { segs: segs, accent: !!src.accent, dim: !!src.dim, pickable: src.pick !== undefined ? !!src.pick : !src.dim, doors: [], windows: [], objects: [] };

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
            let zc = num(o.zCm), hc = num(o.hCm);
            const lamp = String(o.type).indexOf('lampe_') === 0;
            const nw = (lamp || isCeilType(o.type)) ? nearestWallWorld(o.x, o.y, o.w || 24, o.h || 24, o.rot || 0, src.segs) : null;
            const mount = mountKind(o.type, nw);
            if (mount === 'ceiling') {                                                   // Deckenlampe: Höhe fest (gespeicherte Werte gelten nicht)
                hc = def[1];
                zc = CFG.hangTypes.indexOf(o.type) >= 0 ? def[0] : CFG.wallCm - def[1];
            }
            const rot = (o.rot || 0) * DEG, cr = Math.cos(rot), sr = Math.sin(rot);
            const loc = (lx, ly) => [c[0] + lx * cr - ly * sr, c[1] + lx * sr + ly * cr];
            const circle = o.circle !== undefined ? o.circle : CIRCLE.has(o.type);
            let pts = [], awn = null;
            if (o.type === 'markise') {
                const pos = clamp(num(o.pos) || 0, 0, 100), dl = hpx, wl = wpx, rd = Math.max(dl * 0.12, 2 * u), ext = rd + (dl - rd) * pos / 100;
                pts = [loc(-wl / 2, -dl / 2), loc(wl / 2, -dl / 2), loc(wl / 2, -dl / 2 + rd), loc(-wl / 2, -dl / 2 + rd)];
                awn = { pos: pos, dl: dl, wl: wl, rd: rd, ext: ext, loc: loc };
            } else if (circle) {
                for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; pts.push(loc(Math.cos(a) * wpx / 2, Math.sin(a) * hpx / 2)); }
            } else {
                [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(q => pts.push(loc(q[0] * wpx / 2, q[1] * hpx / 2)));
            }
            // Wandlicht: eingeschaltete Lampen leuchten die nächste Wand an, wenn sie näher als glowNearCm ist (nahe = heller)
            let wg = null;
            const near = CFG.glowNearCm / CM;
            if (o.lit && lamp && nw && nw.d <= near) wg = { seg: nw.i, f: 1 - 0.7 * clamp(nw.d / near, 0, 1), foot: S.toF(nw.fx, nw.fy) };
            out.objects.push({
                pts: pts, cx: c[0], cy: c[1], z: (zc !== null ? zc : def[0]) / CM * u, h: Math.max(0.6, (hc !== null ? hc : def[1]) / CM * u), color: o.color, icon: o.icon,
                lit: !!o.lit, bright: o.bright, lamp: lamp, selected: !!o.selected, label: o.label, wpx: wpx, hpx: hpx, type: o.type,
                awn: awn, mount: mount, hang: CFG.hangTypes.indexOf(o.type) >= 0, wg: wg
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
    function addRoomPrims(prims, labels, picks, R, cam, S) {
        const P = (X, Y, z) => proj(cam, X, Y, z);
        const H = S.wallH, u = S.unit;
        const toCam = [cam.sp, cam.cp];                    // waagerechte Richtung zur Kamera (Bodenebene)
        const dimK = R.dim ? 0.55 : 1;
        const hi = R.accent ? [255, 184, 108] : [255, 255, 255];
        const push = (k, dep, draw, z0, z1) => prims.push({ k: k, dep: dep, draw: draw, z0: z0, z1: z1 });
        const addPick = (pts2, X, Y, z0, dep, kind) => { if (R.pickable) picks.push({ poly: pts2.map(q => [q[0], q[1]]), X: X, Y: Y, z0: z0, dep: dep, kind: kind }); };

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
        const polyline = (kind, pts3, stroke, lw, dash) => {
            const q = pts3.map(p => P(p[0], p[1], p[2]));
            push(kind, q[Math.floor(q.length / 2)][2], ctx => {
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

        // ---------- Wände: je Wand EINE durchgängige Fläche, Türen/Fenster sind Löcher darin ----------
        R.segs.forEach((sg, si) => {
            if (!(sg.len > 0)) return;
            let k = 1;
            if (sg.nx !== null) {                                                       // Blick auf die Innenseite = voll, Blick von außen = fast durchsichtig
                const d = sg.nx * toCam[0] + sg.ny * toCam[1], fw = CFG.frontWallOpacity;
                k = clamp(fw + (1 - fw) * ((d + 0.2) / 0.4), fw, 1);
            }
            let gaps = [];
            R.doors.forEach(d => { if (d.seg === si && d.type !== 'dachluke') gaps.push({ t0: d.t - d.w / 2 / sg.len, t1: d.t + d.w / 2 / sg.len, z0: 0, z1: Math.min(H, d.h) }); });
            R.windows.forEach(w => { if (w.seg === si && w.type !== 'dachfenster') gaps.push({ t0: w.t - w.w / 2 / sg.len, t1: w.t + w.w / 2 / sg.len, z0: clamp(w.z, 0, H), z1: Math.min(H, w.z + w.h) }); });
            gaps.forEach(g => { g.t0 = Math.max(0, g.t0); g.t1 = Math.min(1, g.t1); });
            gaps = gaps.filter(g => g.t1 > g.t0 + 1e-4 && g.z1 > g.z0 + 0.1).sort((a, b) => a.t0 - b.t0);
            const mg = [];
            gaps.forEach(g => { const l = mg[mg.length - 1]; if (l && g.t0 < l.t1) { l.t1 = Math.max(l.t1, g.t1); l.z0 = Math.min(l.z0, g.z0); l.z1 = Math.max(l.z1, g.z1); } else mg.push({ t0: g.t0, t1: g.t1, z0: g.z0, z1: g.z1 }); });

            const X = t => sg.x1 + (sg.x2 - sg.x1) * t, Y = t => sg.y1 + (sg.y2 - sg.y1) * t;
            const outer = [P(X(0), Y(0), 0), P(X(1), Y(1), 0), P(X(1), Y(1), H), P(X(0), Y(0), H)];
            const holes = mg.map(g => [P(X(g.t0), Y(g.t0), g.z0), P(X(g.t1), Y(g.t1), g.z0), P(X(g.t1), Y(g.t1), g.z1), P(X(g.t0), Y(g.t0), g.z1)]);
            const topIv = []; let cur = 0;                                              // Oberkante nur dort, wo die Wand bis oben reicht
            mg.filter(g => g.z1 >= H - 0.5).forEach(g => { if (g.t0 > cur + 1e-4) topIv.push([cur, g.t0]); cur = Math.max(cur, g.t1); });
            if (cur < 1 - 1e-4) topIv.push([cur, 1]);
            const mid = P(X(0.5), Y(0.5), H / 2);
            push('wall', mid[2], ctx => {
                ctx.beginPath();
                [outer].concat(holes).forEach(poly => { poly.forEach((p, i) => { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); });
                ctx.fillStyle = rgba(hi, 0.16 * k * dimK); ctx.fill('evenodd');
                ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(hi, 0.75 * Math.max(k, 0.5) * dimK);
                topIv.forEach(iv => { const a = P(X(iv[0]), Y(iv[0]), H), b = P(X(iv[1]), Y(iv[1]), H); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); });
                ctx.lineWidth = 1; ctx.strokeStyle = rgba(hi, 0.26 * Math.max(k, 0.5) * dimK);           // Wandenden (Raumecken)
                [0, 1].forEach(t => { const a = P(X(t), Y(t), 0), b = P(X(t), Y(t), H); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); });
            }, 0, H);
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
            addPick([P(A[0], A[1], 0), P(B[0], B[1], 0), P(B[0], B[1], d.h), P(A[0], A[1], d.h)], d.cx, d.cy, 0, P(M[0], M[1], d.h / 2)[2], 'door');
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
            addPick([P(A[0], A[1], z0), P(B[0], B[1], z0), P(B[0], B[1], z1), P(A[0], A[1], z1)], w.cx, w.cy, z0, P(C[0], C[1], (z0 + z1) / 2)[2], 'window');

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
            const screen = o.lit && CFG.screenTypes.indexOf(o.type) >= 0;               // Bildschirm leuchtet auf der Front, nicht oben
            const topCol = (o.lit && !screen) ? (o.lamp ? [255, 226, 122] : [143, 240, 184]) : shade(base, 1.12);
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
                    faces.push({ q: [pa, pb, pc, pd], dep: (pa[2] + pb[2]) / 2, f: 0.58 + 0.38 * lit, idx: i });
                }
                faces.sort((a, b) => b.dep - a.dep);
            }
            const kk = (o.bright === null || o.bright === undefined) ? 1 : Math.max(0.35, o.bright / 100);

            // Wandlicht: eingeschaltete Lampe nahe einer Wand leuchtet auch die Wand an (je näher, desto heller)
            if (o.wg) {
                const sgw = R.segs[o.wg.seg];
                if (sgw && sgw.len > 0) {
                    const f = o.wg.f, rr = 55 / CM * u * (0.6 + 0.4 * f);
                    const onWall = o.mount === 'wall' || o.mount === 'ceiling' || isWallType(o.type);
                    const zc = clamp(onWall ? z0 + o.h / 2 : z1 - 0.15 * o.h, 0, H);
                    const fp = o.wg.foot, za = clamp(zc - rr, 0, H), zb = clamp(zc + rr, 0, H);
                    const q = [P(fp[0] - sgw.ux * rr, fp[1] - sgw.uy * rr, za), P(fp[0] + sgw.ux * rr, fp[1] + sgw.uy * rr, za), P(fp[0] + sgw.ux * rr, fp[1] + sgw.uy * rr, zb), P(fp[0] - sgw.ux * rr, fp[1] - sgw.uy * rr, zb)];
                    const c0 = P(fp[0], fp[1], zc), e0 = P(fp[0] + sgw.ux * rr, fp[1] + sgw.uy * rr, zc), rad = Math.max(8, Math.hypot(e0[0] - c0[0], e0[1] - c0[1]));
                    const wdep = P((sgw.x1 + sgw.x2) / 2, (sgw.y1 + sgw.y2) / 2, H / 2)[2];
                    push('wallglow', wdep - 0.01, ctx => {                               // direkt nach der Wandfläche zeichnen
                        const g = ctx.createRadialGradient(c0[0], c0[1], 0, c0[0], c0[1], rad);
                        g.addColorStop(0, 'rgba(255,222,120,' + (0.62 * kk * f) + ')'); g.addColorStop(0.55, 'rgba(255,214,102,' + (0.26 * kk * f) + ')'); g.addColorStop(1, 'rgba(255,214,102,0)');
                        ctx.save(); tracePoly(ctx, q); ctx.clip(); ctx.fillStyle = g; ctx.fillRect(c0[0] - rad, c0[1] - rad, rad * 2, rad * 2); ctx.restore();
                    }, za, zb);
                }
            }

            // Pendel-/Kronleuchter: Abhängung bis zur Decke
            if (o.hang) polyline('cord', [[o.cx, o.cy, z1], [o.cx, o.cy, H]], 'rgba(255,255,255,0.5)', 1);

            // Greifpunkt = Unterseite (Mittelpunkt der Grundfläche in Höhe z0)
            const hp = top.concat(pts.map(p => P(p[0], p[1], z0)));
            const aw = o.awn;
            let fab = null;
            if (aw) {                                                                   // Markise: Stoff von der Wand nach vorn, leicht abfallend
                const drop = 0.3 * (aw.ext - aw.rd), yb = -aw.dl / 2 + aw.rd * 0.5, yf = -aw.dl / 2 + aw.ext, zt = z1;
                if (aw.pos > 0) {
                    fab = [];
                    const N = 6;
                    for (let k = 0; k < N; k++) {
                        const x0 = -aw.wl / 2 + aw.wl * k / N, x1 = -aw.wl / 2 + aw.wl * (k + 1) / N;
                        const b0 = aw.loc(x0, yb), b1 = aw.loc(x1, yb), f1 = aw.loc(x1, yf), f0 = aw.loc(x0, yf);
                        fab.push({ q: [P(b0[0], b0[1], zt), P(b1[0], b1[1], zt), P(f1[0], f1[1], zt - drop), P(f0[0], f0[1], zt - drop)], k: k });
                    }
                    fab.forEach(s2 => s2.q.forEach(p => hp.push(p)));
                }
            }
            addPick(hull(hp), o.cx, o.cy, z0, mid[2], 'obj');

            push('box', mid[2], ctx => {
                faces.forEach(f => {
                    tracePoly(ctx, f.q);
                    if (screen && f.idx === 2) {                                         // leuchtende Bildschirm-Front
                        ctx.fillStyle = rgba(shade([170, 215, 255], 0.55 + 0.45 * kk), 0.96); ctx.fill();
                        const q = f.q, L = (uu, vv) => [q[0][0] + (q[1][0] - q[0][0]) * uu + (q[3][0] - q[0][0]) * vv, q[0][1] + (q[1][1] - q[0][1]) * uu + (q[3][1] - q[0][1]) * vv];
                        tracePoly(ctx, [L(0.07, 0.12), L(0.93, 0.12), L(0.93, 0.88), L(0.07, 0.88)]); ctx.fillStyle = 'rgba(236,248,255,0.95)'; ctx.fill();
                        tracePoly(ctx, f.q); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1; ctx.stroke();
                    } else {
                        ctx.fillStyle = rgba(shade(base, f.f), alpha); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 0.8; ctx.stroke();
                    }
                });
                tracePoly(ctx, top); ctx.fillStyle = rgba(topCol, alpha); ctx.fill();
                ctx.strokeStyle = o.selected ? 'rgba(102,170,255,1)' : 'rgba(255,255,255,0.5)'; ctx.lineWidth = o.selected ? 2.2 : 0.9; ctx.stroke();
                const tc = P(o.cx, o.cy, z1);
                const sz = Math.min(o.wpx, o.hpx) * 0.7 * clamp(tc[3], 0.8, 1.2);
                if (o.icon && sz >= 9 && !aw && !screen) {
                    ctx.font = Math.min(26, sz) + 'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
                    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(o.icon, tc[0], tc[1]);
                }
            }, z0, z1);
            if (fab) {
                const col = rgbOf(o.color, [232, 180, 180]);
                fab.forEach(s2 => push('awning', mid[2] - 0.3, ctx => {
                    tracePoly(ctx, s2.q); ctx.fillStyle = rgba(s2.k % 2 ? shade(col, 0.78) : col, 0.82); ctx.fill();
                    ctx.strokeStyle = o.selected ? 'rgba(102,170,255,1)' : 'rgba(255,255,255,0.45)'; ctx.lineWidth = o.selected ? 1.8 : 0.8; ctx.stroke();
                }, z0, z1));
            }
            if (o.selected && o.label) labels.push({ X: o.cx, Y: o.cy, z: z1 + 8 * u, text: o.label });
        });
    }

    // rooms: Ergebnis von buildRoom(); extra: { hover:[X,Y]|null }. Gibt die anklickbaren Elemente zurück.
    function drawScene(ctx, cam, rooms, S, extra, host) {
        const prims = [], labels = [], picks = [];
        rooms.forEach(r => addRoomPrims(prims, labels, picks, r, cam, S));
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
        PICKS[host] = picks;
        DEBUG.prims = prims.map(p => ({ k: p.k, z0: p.z0, z1: p.z1, dep: p.dep }));
        DEBUG.cam = cam;
        return picks;
    }
    const DEBUG = { prims: [], cam: null };

    // ==================================================================
    // Gemeinsames
    // ==================================================================
    function wrap(obj, name, factory) { if (obj && typeof obj[name] === 'function') obj[name] = factory(obj[name]); }
    const getRD = () => (typeof RoomDesigner !== 'undefined' ? RoomDesigner : null);     // const im Editor: nicht über window erreichbar
    const camFor = (host, cv) => makeCam(HOST[host].amount, cv.width, cv.height, HOST[host]);
    const validXY = o => o && Number.isFinite(+o.x) && Number.isFinite(+o.y);
    const OBJ_LISTS = [['furniture', 'furniture'], ['device', 'devices'], ['smart', 'smartContainers'], ['garden', 'garden']];
    const LIST_NAMES = ['furniture', 'devices', 'smartContainers', 'garden'];
    const slice = a => Array.prototype.slice.call(a, 1);

    // Live-Werte für die Markise (Smart Device): SmartHomeLiveState.set(id, { markise: 0..100 })
    function patchLive() {
        const L = global.SmartHomeLiveState;
        if (!L || L.__t3d) return;
        L.__t3d = true;
        const redraw = () => { [HOST.editor, HOST.view].forEach(h => { try { if (h.redraw) h.redraw(); } catch (e) { /* ignore */ } }); };
        const oset = L.set, ounset = L.unset, oclear = L.clear;
        if (typeof oset === 'function') L.set = function (id, patch) {
            if (patch && typeof patch === 'object' && patch.markise !== undefined && patch.markise !== null && patch.markise !== '' && Number.isFinite(Number(patch.markise))) {
                AWN.live[String(id)] = clamp(Number(patch.markise), 0, 100);
                const rest = Object.assign({}, patch); delete rest.markise;
                let r = true;
                if (Object.keys(rest).length) r = oset.call(this, id, rest);
                redraw();
                return r;
            }
            return oset.apply(this, arguments);
        };
        if (typeof ounset === 'function') L.unset = function (id, keys) {
            const ks = Array.isArray(keys) ? keys : [keys];
            if (ks.indexOf('markise') >= 0) { delete AWN.live[String(id)]; redraw(); }
            const rest = ks.filter(k => k !== 'markise');
            if (rest.length) return ounset.call(this, id, rest);
        };
        if (typeof oclear === 'function') L.clear = function (id) {
            if (id === undefined) Object.keys(AWN.live).forEach(k => { delete AWN.live[k]; }); else delete AWN.live[String(id)];
            const r = oclear.apply(this, arguments);
            redraw();
            return r;
        };
        L.markise = function (o) { return awningPos(o); };
    }

    // ==================================================================
    // Regler "Drehen" / "Kippen" + Reset (Editor und Ansicht)
    // ==================================================================
    function syncSliders(h) {
        document.querySelectorAll('input[data-t3d="' + h.name + '"]').forEach(i => { i.value = String(Math.round(h[i.getAttribute('data-k')])); });
    }
    function showCtrl(h) { document.querySelectorAll('[data-t3d-ctrl="' + h.name + '"]').forEach(e => e.classList.toggle('t3d-on', !!h.on)); }
    function buildCtrl(h, id, cls) {
        const w = document.createElement('div');
        w.id = id; w.className = 't3d-ctrl ' + cls; w.setAttribute('data-t3d-ctrl', h.name);
        const mk = (label, min, max, key) => {
            const l = document.createElement('label'), s = document.createElement('span'), i = document.createElement('input');
            s.textContent = label;
            i.type = 'range'; i.min = String(min); i.max = String(max); i.step = '1'; i.value = String(Math.round(h[key]));
            i.setAttribute('data-t3d', h.name); i.setAttribute('data-k', key); i.setAttribute('aria-label', label); i.title = label + ' der 3D-Ansicht';
            i.addEventListener('input', () => { cancelAnimationFrame(h.tween); h[key] = Number(i.value); try { if (h.redraw) h.redraw(); } catch (e) { /* ignore */ } });
            l.appendChild(s); l.appendChild(i); w.appendChild(l);
        };
        mk('Drehen', -180, 180, 'yaw'); mk('Kippen', 5, 85, 'pitch');
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = 'Reset'; b.title = 'Kippung und Drehung auf Standard zurücksetzen'; b.setAttribute('data-t3d-reset', h.name);
        b.addEventListener('click', () => resetAngles(h));
        w.appendChild(b);
        return w;
    }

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
    function objectSrc(kind, arr, hit, active) {
        const odef = t => (typeof global.roomObjectDef === 'function') ? global.roomObjectDef(t) : null;
        const lit = o => (typeof global.deviceIsOn === 'function') ? !!global.deviceIsOn(o) : !!(o.state && o.state.on);
        const bri = o => (typeof global.deviceBrightness === 'function') ? global.deviceBrightness(o) : (num(o.state && o.state.brightness));
        const out = [];
        (Array.isArray(arr) ? arr : []).forEach((o, i) => {
            if (!validXY(o)) return;
            const def = odef(o.type);
            out.push({
                kind: kind, type: o.type, x: +o.x, y: +o.y, w: o.width, h: o.height, rot: o.rotation, zCm: o.zCm, hCm: o.hCm,
                color: o.color || (def && def.color), icon: def && def.icon, circle: def ? def.shape === 'circle' : undefined,
                lit: kind === 'device' && lit(o), bright: kind === 'device' ? bri(o) : null, selected: !!(active && hit && hit.type === kind && hit.index === i),
                label: o.customName || (def && def.label) || o.type, pos: o.type === 'markise' ? awningPos(o) : undefined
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
    // EDITOR: Wandobjekte hängen wie Türen und Fenster an einer Wand (wallIndex + t).
    //   Innenseite: Wandleuchte, Steckdose ...   Außenseite: Markise (Vorderkante = lokale +y-Seite zeigt nach draußen)
    // ==================================================================
    function nearestWall(RD, x, y) {
        let best = null;
        (RD.walls || []).forEach((w, i) => {
            const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy;
            if (!L2) return;
            const t = clamp(((x - w.x1) * dx + (y - w.y1) * dy) / L2, 0, 1), px = w.x1 + dx * t, py = w.y1 + dy * t, d = Math.hypot(x - px, y - py), L = Math.sqrt(L2);
            if (!best || d < best.d) best = { i: i, t: t, x: px, y: py, d: d, ux: dx / L, uy: dy / L, len: L };
        });
        return best;
    }
    function mountOnWall(RD, o, wi, t) {
        const w = RD.walls && RD.walls[wi];
        if (!w) return false;
        const dx = w.x2 - w.x1, dy = w.y2 - w.y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
        const outside = isOutsideType(o.type);
        const half = (Number(o.width) || 20) / 2 / len;
        t = clamp(t, Math.min(half, 0.5), Math.max(1 - half, 0.5));
        const wx = w.x1 + dx * t, wy = w.y1 + dy * t;
        let nx = -uy, ny = ux;                                                          // (nx,ny) = Normale zum Rauminneren
        if (RD.isClosed && RD.points.length >= 3 && typeof RD.isPointInsideRoom === 'function' && !RD.isPointInsideRoom(wx + nx * 6, wy + ny * 6)) { nx = -nx; ny = -ny; }
        const fx = outside ? -nx : nx, fy = outside ? -ny : ny;                          // Vorderseite (lokale +y): innen bzw. außen
        const off = 2 + (Number(o.height) || 8) / 2 + 0.5;
        o.x = wx + fx * off; o.y = wy + fy * off;
        o.rotation = Math.round(Math.atan2(-fx, fy) * 180 / Math.PI * 100) / 100;
        o.wallIndex = wi; o.t = t;
        return true;
    }
    function syncWallObjects(RD) {
        if (!RD.walls || !RD.walls.length) return;
        LIST_NAMES.forEach(l => (Array.isArray(RD[l]) ? RD[l] : []).forEach(o => {
            if (!o || !isWallType(o.type)) return;
            const outside = isOutsideType(o.type);
            if (outside && !RD.isClosed) return;                                         // außen/innen ist erst bei geschlossenem Raum bekannt
            let wi = o.wallIndex, t = o.t;
            if (!(Number.isInteger(wi) && RD.walls[wi] && Number.isFinite(t))) {          // ältere Objekte ohne Wandbezug: an die nächste Wand hängen
                const nb = nearestWall(RD, o.x, o.y);
                if (!nb) return;
                if (outside && nb.d > CFG.legacyWallWorld) return;                         // frei stehende alte Markise bleibt unverändert
                wi = nb.i; t = nb.t;
            }
            mountOnWall(RD, o, wi, t);
        }));
    }
    function notice(RD, text) { try { if (typeof RD.showNotice === 'function') RD.showNotice(text, 'warn'); else console.warn(text); } catch (e) { /* ignore */ } }

    // ==================================================================
    // EDITOR: Fußabdrücke erhöhter Objekte, Markise in 2D
    // ==================================================================
    function awning2D(RD) {
        const saved = [];
        (Array.isArray(RD.garden) ? RD.garden : []).forEach(o => {
            if (!o || o.type !== 'markise') return;
            const h = Number(o.height) || 40, f = awningFrac(awningPos(o));
            if (f >= 0.999) return;
            saved.push([o, o.height, o.x, o.y]);
            const h2 = Math.max(4, h * f), r = (o.rotation || 0) * DEG, d = (h2 - h) / 2;
            o.height = h2; o.x += -Math.sin(r) * d; o.y += Math.cos(r) * d;                // die Hauswand-Kante bleibt stehen
        });
        return { restore() { saved.forEach(s => { s[0].height = s[1]; s[0].x = s[2]; s[0].y = s[3]; }); } };
    }
    function drawElevated(RD, elev) {
        const ctx = RD.ctx;
        if (!ctx || !elev.length) return;
        const odef = t => (typeof global.roomObjectDef === 'function') ? global.roomObjectDef(t) : null;
        const on = o => (typeof global.deviceIsOn === 'function') ? !!global.deviceIsOn(o) : !!(o.state && o.state.on);
        const bri = o => (typeof global.deviceBrightness === 'function') ? global.deviceBrightness(o) : (num(o.state && o.state.brightness));
        ctx.save();
        if (RD.isClosed && RD.points && RD.points.length >= 3) { ctx.beginPath(); RD.points.forEach((p, i) => { if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }); ctx.closePath(); ctx.clip(); }
        elev.forEach(e => {                                                                  // Licht auf dem Boden
            const o = e[1];
            if (e[0] !== 'devices' || !on(o)) return;
            const def = odef(o.type), lamp = String(o.type).indexOf('lampe_') === 0, w = o.width || (def && def.w) || 24, h = o.height || (def && def.h) || 24;
            const pad = lamp ? 34 : 24, rx = w / 2 + pad, ry = h / 2 + pad, b = bri(o), kk = b === null ? 1 : Math.max(0.2, b / 100), rgb = lamp ? '255,214,102' : '111,227,160';
            ctx.save(); ctx.translate(o.x, o.y); ctx.rotate((o.rotation || 0) * DEG); ctx.scale(1, ry / rx);
            const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
            g.addColorStop(0, 'rgba(' + rgb + ',' + (0.6 * kk) + ')'); g.addColorStop(0.5, 'rgba(' + rgb + ',' + (0.28 * kk) + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        });
        ctx.restore();
        ctx.save();
        elev.forEach(e => {                                                                  // dezenter Fußabdruck
            const o = e[1], def = odef(o.type), w = o.width || (def && def.w) || 24, h = o.height || (def && def.h) || 24;
            ctx.save(); ctx.translate(o.x, o.y); ctx.rotate((o.rotation || 0) * DEG); ctx.beginPath();
            if (def && def.shape === 'circle') ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); else ctx.rect(-w / 2, -h / 2, w, h);
            ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fill(); ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
        });
        ctx.restore();
    }

    // ==================================================================
    // EDITOR: Einhängen
    // ==================================================================
    function elemZ(RD, type, index) {
        let z = 0;
        if (type === 'window') { const w = (RD.windows || [])[index]; if (w) { const d = winDefaults(w.type || 'fenster', (w.width || 80) * CM); z = num(w.zCm) !== null ? num(w.zCm) : d.z; } }
        else if (type !== 'door' && type !== 'point') {
            const l = OBJ_LISTS.find(x => x[0] === type), list = l && (typeof RD.getRoomObjectList === 'function' ? RD.getRoomObjectList(type) : RD[l[1]]), o = list && list[index];
            if (o) {
                z = objZ0(o);
                if (type === 'device' && isCeilType(o.type)) {                                // Deckenlampe: feste Höhe
                    const nw = nearestWallWorld(o.x, o.y, o.width || 24, o.height || 24, o.rotation || 0, RD.walls);
                    if (mountKind(o.type, nw) === 'ceiling') { const d = OBJ3D[o.type]; z = CFG.hangTypes.indexOf(o.type) >= 0 ? d[0] : CFG.wallCm - d[1]; }
                }
            }
        }
        return z / CM * (RD.zoom || 1);
    }
    function installEditor() {
        const RD = getRD();
        if (!RD) return false;
        if (RD.__t3d) return true;
        if (typeof RD.render !== 'function') return false;
        RD.__t3d = true;
        const H = HOST.editor;
        H.redraw = () => { try { RD.render(); } catch (e) { console.warn('[3D]', e); } };
        // editor-rot-fit: Drehung im Editor (↻ 90°). Statt das ganze Bild nachträglich zu verkleinern (rfit), passt der Editor Zoom und Lage des Raums
        // (bzw. der Etage) für die gedrehte Ausrichtung selbst maximal groß in die nutzbare Fläche ein – mit denselben Rändern wie bei 0°
        // (centerView / centerViewOnFloor). Die Drehung läuft um die Canvasmitte (siehe proj()); die Zielmitte wird deshalb zurückgedreht.
        if (typeof RD.centerView === 'function' && typeof RD.centerViewOnFloor === 'function') {
            H.refit = true;
            const usable = () => {
                const cv = RD.canvas, W = cv.width, Hh = cv.height, flo = RD.floorMode;
                const ls = document.getElementById('editor-sidebar-left'), rs = document.getElementById('editor-sidebar');
                const lw = ls ? ls.offsetWidth : 0, rw = rs ? rs.offsetWidth : 0;
                const aw = Math.max(200, W - lw - rw - 120);
                let ah, cy;
                if (flo) { ah = Math.max(200, Hh - 48 - 140); cy = Hh / 2; }
                else { ah = Math.max(200, Hh - 48 - 160); cy = Hh >= 48 + 160 + 200 ? 48 + 22 + ah / 2 : Hh / 2; }
                return { W: W, H: Hh, aw: aw, ah: ah, cx: lw + (W - lw - rw) / 2, cy: cy, maxZ: flo ? 2 : 4 };
            };
            const boundsNow = () => {
                const pts = [];
                if (RD.floorMode && typeof RD._floorRoomIds === 'function' && typeof project !== 'undefined') {
                    RD._floorRoomIds().forEach(rid => { const src = String(rid) === String(activeRoomId) ? RD.points : ((project.rooms[rid] && project.rooms[rid].points) || []); (src || []).forEach(p => { if (p && Number.isFinite(+p.x) && Number.isFinite(+p.y)) pts.push([+p.x, +p.y]); }); });
                } else (RD.points || []).forEach(p => { if (p && Number.isFinite(+p.x) && Number.isFinite(+p.y)) pts.push([+p.x, +p.y]); });
                if (!pts.length || (!RD.floorMode && pts.length < 3)) return null;
                const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
                const b = { x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), y0: Math.min.apply(null, ys), y1: Math.max.apply(null, ys) };
                return (b.x1 > b.x0 && b.y1 > b.y0) ? b : null;
            };
            // Zielwerte für die Ausrichtung ang (Grad); keepZoom: nur neu zentrieren
            const fitTarget = (ang, keepZoom) => {
                if (!RD.canvas) return null;
                const b = boundsNow(); if (!b) return null;
                const u = usable(), ps = ang * DEG, cs = Math.cos(ps), sn = Math.sin(ps), swap = Math.abs(sn) > 0.5;
                const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
                let z = keepZoom ? (RD.zoom || 1) : Math.min(u.aw / (swap ? bh : bw), u.ah / (swap ? bw : bh));
                if (!Number.isFinite(z) || z <= 0) return null;
                z = Math.max(0.2, Math.min(u.maxZ, z));
                const du = u.cx - u.W / 2, dv = u.cy - u.H / 2;
                const px = u.W / 2 + du * cs + dv * sn, py = u.H / 2 - du * sn + dv * cs;
                return { zoom: z, offsetX: px / z - (b.x0 + b.x1) / 2, offsetY: py / z - (b.y0 + b.y1) / 2 };
            };
            const apply = t => { if (!t) return; RD.zoom = t.zoom; RD.offsetX = t.offsetX; RD.offsetY = t.offsetY; };
            const settle = keepZoom => { const t = fitTarget(rotNorm(H), keepZoom); if (t) { apply(t); try { RD.render(); } catch (e) { /* ignore */ } } };
            wrap(RD, 'centerViewOnFloor', o => function () { const r = o.apply(this, arguments); if (rotNorm(H) !== 0) settle(false); return r; });
            wrap(RD, 'centerView', o => function () {
                const before = this._fitKey, r = o.apply(this, arguments);
                if (rotNorm(H) !== 0 && !this.floorMode) settle(this._fitKey === before);                      // neuer Raum: einpassen; derselbe Raum: Zoom behalten
                return r;
            });
            let tw = 0;
            H.onRotate = () => {
                const t = fitTarget(H.rot, false); if (!t) return;
                cancelAnimationFrame(tw);
                const from = { zoom: RD.zoom, offsetX: RD.offsetX, offsetY: RD.offsetY }, t0 = performance.now(), dur = 380;
                const step = now => {
                    const p = Math.min(1, (now - t0) / dur), e = ease(p);
                    RD.zoom = from.zoom + (t.zoom - from.zoom) * e; RD.offsetX = from.offsetX + (t.offsetX - from.offsetX) * e; RD.offsetY = from.offsetY + (t.offsetY - from.offsetY) * e;
                    if (p < 1) tw = requestAnimationFrame(step); else apply(t);
                };
                tw = requestAnimationFrame(step);
            };
            // handoff: Übergabe aus der SmartHome-Ansicht (siehe viewSnapshot). 2D/3D, Drehung (90°-Schritte) und Kippung (Drehen/Kippen) werden sofort
            // übernommen. Zoom und Lage: Die Ansicht zeigt ihren Inhalt (Etage bzw. Raum) maximal groß ("Einpassung"); ein Zoom oder Verschieben in der Ansicht ist
            // ein Vielfaches davon. Dasselbe Vielfache gilt im Editor auf SEINER Einpassung (andere Seitenleisten, anderer Rand), und derselbe Weltpunkt liegt in
            // der Mitte der nutzbaren Fläche. Passen die Koordinaten beider Seiten nicht zusammen, bleibt es bei der Einpassung des Editors.
            const bboxOf = pts => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; (pts || []).forEach(p => { if (p && Number.isFinite(+p.x) && Number.isFinite(+p.y)) { x0 = Math.min(x0, +p.x); y0 = Math.min(y0, +p.y); x1 = Math.max(x1, +p.x); y1 = Math.max(y1, +p.y); } }); return x1 >= x0 ? { x0: x0, y0: y0, x1: x1, y1: y1 } : null; };
            const coordMap = snap => {                                          // Verschiebung Ansicht → Editor (nur bei gleichem Maßstab)
                const P = (typeof project !== 'undefined') ? project : null;
                if (!P || !P.rooms || !snap.rooms) return null;
                for (const id of Object.keys(snap.rooms)) {
                    const pr = P.rooms[id], b1 = snap.rooms[id], b2 = pr && bboxOf(pr.points);
                    if (!b1 || !b2) continue;
                    const w1 = b1.x1 - b1.x0, h1 = b1.y1 - b1.y0, w2 = b2.x1 - b2.x0, h2 = b2.y1 - b2.y0;
                    if (Math.abs(w2 - w1) <= Math.max(1, 0.01 * w1) && Math.abs(h2 - h1) <= Math.max(1, 0.01 * h1)) return { dx: b2.x0 - b1.x0, dy: b2.y0 - b1.y0 };
                    return null;                                                // gleiche Raum-ID, aber anderer Maßstab: nicht übertragen
                }
                return null;
            };
            H.handoff = snap => {
                if (!snap || !RD.canvas) return;
                cancelAnimationFrame(H.raf); cancelAnimationFrame(H.rotTween); cancelAnimationFrame(tw); H.raf = 0; H.rotTween = 0;
                H.on = !!snap.on; H.amount = H.from = H.to = H.on ? 1 : 0;
                H.rot = H.rotA = snap.rot;
                H.pitch = clamp(Number(snap.pitch), 5, 85); H.yaw = clamp(Number(snap.yaw), -180, 180);
                try { syncSliders(H); } catch (e) { /* ignore */ }
                if (H.sync) H.sync();
                const t0 = fitTarget(snap.rot, false);
                const map = coordMap(snap);
                if (t0 && map && snap.focus && snap.kFit > 0 && snap.k > 0) {
                    const z = clamp(t0.zoom * snap.k / snap.kFit, 0.2, 4), u = usable();
                    const flat = unprojAt(makeCam(H.on ? 1 : 0, u.W, u.H, H), u.cx, u.cy, 0) || [u.cx, u.cy];
                    apply({ zoom: z, offsetX: flat[0] / z - (snap.focus[0] + map.dx), offsetY: flat[1] / z - (snap.focus[1] + map.dy) });
                } else apply(t0);
                try { RD.render(); } catch (e) { /* ignore */ }
            };
        }
        const FL = { on: false, rec: null };

        // Beim Zeichnen des Boden-Bildes entfallen: Fenster (werden in 3D gezeichnet), Fadenkreuz (wird am Boden neu gesetzt),
        // Symbole/Namen der Objekte (stehen auf den Körpern). Erhöhte Objekte hinterlassen nur einen dezenten Fußabdruck.
        // Fenster unterbrechen die Wandlinie am Boden nicht: unter dem Fenster steht in 3D die Wand massiv (Türen bleiben wie bisher).
        wrap(RD, 'drawWindows', o => function () { if (FL.on) return; return o.apply(this, arguments); });
        wrap(RD, 'windowWallGaps', o => function () { if (FL.on) return []; return o.apply(this, arguments); });
        wrap(RD, 'drawHoverCross', o => function () { if (FL.on) return; return o.apply(this, arguments); });
        wrap(RD, 'drawRoomObjects', o => function () {
            const aw = awning2D(this);
            let stash = null, hit0 = null;
            const elev = [];
            try {
                if (FL.on && FL.rec) {
                    FL.rec.mute = true;
                    stash = {}; hit0 = global.hit; global.hit = null;
                    LIST_NAMES.forEach(n => {
                        const arr = Array.isArray(this[n]) ? this[n] : [];
                        stash[n] = this[n];
                        this[n] = arr.filter(x => !isElevated(x));
                        arr.forEach(x => { if (isElevated(x)) elev.push([n, x]); });
                    });
                }
                return o.apply(this, arguments);
            } finally {
                if (stash) { LIST_NAMES.forEach(n => { this[n] = stash[n]; }); global.hit = hit0; try { drawElevated(this, elev); } catch (e) { console.warn('[3D] Fußabdruck', e); } }
                if (FL.rec) FL.rec.mute = false;
                aw.restore();
            }
        });

        // Wandobjekte
        wrap(RD, 'updateWalls', o => function () { const r = o.apply(this, arguments); try { syncWallObjects(this); } catch (e) { console.warn('[3D] Wandobjekte', e); } return r; });
        wrap(RD, 'placeRoomObjectAt', o => function (wx, wy) {
            const key = this.currentObjectKey, def = (typeof ROOM_OBJECT_CATALOG !== 'undefined') ? ROOM_OBJECT_CATALOG[key] : null;
            if (!def || !isWallType(def.type) || typeof createRoomObject !== 'function') return o.apply(this, arguments);
            const outside = isOutsideType(def.type);
            if (!this.isClosed) { alert('Bitte zuerst den Raum schließen, bevor Objekte platziert werden.'); return; }
            const nb = nearestWall(this, wx, wy), tol = Math.max(16, 22 / (this.zoom || 1));
            if (!nb || nb.d > tol) { notice(this, '„' + def.label + '“ lässt sich nur an einer Wand platzieren – bitte direkt an ' + (outside ? 'die Außenseite einer Wand' : 'eine Wand') + ' klicken.'); return; }
            const obj = createRoomObject(key, nb.x, nb.y, activeRoomId);
            mountOnWall(this, obj, nb.i, nb.t);
            const list = this.getRoomObjectList(def.cat);
            list.push(obj);
            if (typeof this.cancelRoomObjectPlacement === 'function') this.cancelRoomObjectPlacement();
            global.hit = { type: def.cat, index: list.length - 1 };
            this.render();
            this.saveRoom(activeRoomId);
            if (typeof updateEditorTitle === 'function') updateEditorTitle();
        });
        wrap(RD, 'moveRoomObjectTo', o => function (wx, wy) {
            const d = this.draggingObject, obj = d && this.getRoomObjectList(d.type)[d.index];
            if (!obj || !isWallType(obj.type)) return o.apply(this, arguments);
            const nb = nearestWall(this, wx, wy);
            if (nb) mountOnWall(this, obj, nb.i, nb.t);                                 // Wandobjekte gleiten nur an den Wänden entlang
        });

        const origRender = RD.render;
        RD.render = function () {
            const cv = this.canvas, ctx = this.ctx;
            const cam = cv ? makeCam(H.amount, cv.width, cv.height, H) : null;
            if (!cv || !ctx || !cam.on || this.__t3dBusy) { if (cam && !cam.on) PICKS.editor = []; return origRender.apply(this, arguments); }
            const reg = texRegion(cam);
            if (!reg) return origRender.apply(this, arguments);
            this.__t3dBusy = true;
            try {
                const off = getOff('editor', reg.w, reg.h), octx = off.getContext('2d'), rec = ensureRecorder(octx);
                rec.list = []; rec.mute = false; rec.ox = reg.x0; rec.oy = reg.y0;
                const sv = { canvas: this.canvas, ctx: this.ctx, ox: this.offsetX, oy: this.offsetY }, zoom = this.zoom || 1;
                this.canvas = off; this.ctx = octx;
                this.offsetX = sv.ox - reg.x0 / zoom; this.offsetY = sv.oy - reg.y0 / zoom;
                FL.on = cam.scene; FL.rec = rec;                                           // Fenster/Symbole nur in der 3D-Szene weglassen
                try { origRender.apply(this, arguments); }
                finally { FL.on = false; FL.rec = null; this.canvas = sv.canvas; this.ctx = sv.ctx; this.offsetX = sv.ox; this.offsetY = sv.oy; }
                ctx.save();
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.clearRect(0, 0, cam.W, cam.H);
                warp(ctx, off, reg.x0, reg.y0, cam);
                if (cam.scene) {
                    const sc = collectEditor(this);
                    const hv = this.hover && Number.isFinite(this.hover.x) && Number.isFinite(this.hover.y) ? [this.hover.x, this.hover.y] : null;
                    drawScene(ctx, cam, sc.rooms, sc.S, { hover: hv }, 'editor');
                } else PICKS.editor = [];
                replayTexts(ctx, cam, rec.list);
                ctx.restore();
            } finally { this.__t3dBusy = false; }
        };

        // Eingaben: Koordinaten auf die Bodenebene bzw. die Unterseite des gegriffenen Elements zurückrechnen
        const mapEvent = (cv, e, cam, grab) => {
            const pt = (cx, cy) => mapClient(cv, cx, cy, cam, grab);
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
        ['onMove', 'onDown', 'onUp', 'onRightClick', 'onWheelZoom', 'onDoubleClickZoom', 'onTouchStart', 'onTouchMove', 'onTouchEnd'].forEach(name => {
            wrap(RD, name, orig => function (e) {
                const cv = this.canvas, cam = cv ? camFor('editor', cv) : null;
                if (!cam || !cam.on || !e) return orig.apply(this, arguments);
                let grab = null;
                if (name === 'onDown' || name === 'onRightClick' || name === 'onTouchStart') {
                    const pt = name === 'onTouchStart' ? (e.touches && e.touches.length === 1 ? e.touches[0] : null) : e;
                    const p = pt ? pickAtClient('editor', cv, pt.clientX, pt.clientY) : null;
                    grab = p ? makeGrab(cam, cv, p, pt.clientX, pt.clientY) : null;           // Greifpunkt = Unterseite des Elements
                    if (name !== 'onRightClick') this.__t3dGrab = grab;
                } else if (name === 'onMove' || name === 'onTouchMove' || name === 'onUp' || name === 'onTouchEnd') {
                    grab = this.__t3dGrab || null;
                }
                try { return orig.apply(this, [mapEvent(cv, e, cam, grab)].concat(slice(arguments))); }
                finally { if (name === 'onUp' || name === 'onTouchEnd') this.__t3dGrab = null; }
            });
        });

        // Menü und Verbindungs-Dialog erscheinen dort, wo das Element in der 3D-Ansicht liegt (in Höhe seiner Unterkante)
        wrap(RD, 'showContextMenu', orig => function (x, y, type, index) {
            const cam = this.canvas ? camFor('editor', this.canvas) : null;
            const p = (cam && cam.on) ? fwdClient(this.canvas, x, y, cam, elemZ(this, type, index)) : [x, y];
            const r = orig.call(this, p[0], p[1], type, index);
            try { addHeightButton(this, type, index); addAwningButton(this, type, index); } catch (e) { console.warn('[3D] Menü-Knöpfe', e); }
            return r;
        });
        wrap(RD, 'openDoorLinkPanel', orig => function (index, sx, sy) {
            const cam = this.canvas ? camFor('editor', this.canvas) : null;
            const p = (cam && cam.on) ? fwdClient(this.canvas, sx, sy, cam, 0) : [sx, sy];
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
        let rb = document.getElementById('btnRot90');
        if (!rb) {                                                                   // Bildausrichtung: dreht das Bild in 90°-Schritten (2D und 3D)
            rb = document.createElement('button');
            rb.id = 'btnRot90'; rb.type = 'button'; rb.className = 'canvas-tool'; rb.textContent = '↻ 0°';
            rb.title = 'Ausrichtung: 0° – klicken dreht um weitere 90°';
            box.insertBefore(rb, b.nextSibling);
            rb.addEventListener('click', () => rotateTo(HOST.editor, HOST.editor.rot + 90));
        }
        if (!document.getElementById('t3d-ctrl-editor')) box.appendChild(buildCtrl(HOST.editor, 't3d-ctrl-editor', 't3d-ctrl-editor'));
        HOST.editor.sync = () => {
            b.classList.toggle('active', HOST.editor.on); b.setAttribute('aria-pressed', HOST.editor.on ? 'true' : 'false');
            rb.classList.toggle('active', rotNorm(HOST.editor) !== 0);
            labelRot(rb, HOST.editor);
            showCtrl(HOST.editor);
        };
        HOST.editor.sync();
        return true;
    }

    // ==================================================================
    // EDITOR: Kontextmenü – Höhe (↕) und Markise-Zustand
    // ==================================================================
    const DOOR_NAMES = { zimmertuer: 'Zimmertür', haustuer: 'Haustür', terrassentuer: 'Terrassentür', falttuer: 'Falttür', schiebetuer: 'Schiebetür', garagentor: 'Garagentor', gartentor: 'Gartentor', durchgang: 'Offener Durchgang' };
    const WIN_NAMES = { fenster: 'Fenster', fenster_doppelt: 'Doppelfenster', fenster_kipp: 'Kippfenster', fenster_schiebe: 'Schiebefenster', fenster_rund: 'Rundes Fenster' };

    // Deckenlampen (frei im Raum) haben eine feste Höhe: keine Eingabe möglich (RD = Editor, für die Wandlage)
    function ceilingFixed(el, RD) {
        if (!el || !isCeilType(el.type)) return false;
        const nw = nearestWallWorld(Number(el.x), Number(el.y), el.width || 24, el.height || 24, el.rotation || 0, RD && RD.walls);
        return mountKind(el.type, nw) === 'ceiling';
    }
    function heightSpec(kind, el, RD) {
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
        if (ceilingFixed(el, RD)) return null;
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
        PANEL = document.createElement('div');
        PANEL.id = 'h3d-panel';
        document.body.appendChild(PANEL);
        document.addEventListener('mousedown', e => { if (PANEL.style.display !== 'none' && !PANEL.contains(e.target)) closePanel(); }, true);
        document.addEventListener('keydown', e => { if (PANEL.style.display !== 'none' && (e.key === 'Escape' || e.key === 'Enter')) closePanel(); });
        return PANEL;
    }
    function openHeightPanel(RD, kind, el, anchor) {
        const spec = heightSpec(kind, el, RD);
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
    function elementOf(RD, type, index) {
        if (type === 'door') return { kind: 'door', el: (RD.doors || [])[index] };
        if (type === 'window') return { kind: 'window', el: (RD.windows || [])[index] };
        const l = OBJ_LISTS.find(x => x[0] === type);
        if (!l) return { kind: null, el: null };
        const list = typeof RD.getRoomObjectList === 'function' ? RD.getRoomObjectList(type) : RD[l[1]];
        return { kind: 'object', el: list && list[index] };
    }
    function widenMenu(RD) {
        const m = RD.contextMenuEl, r = m.getBoundingClientRect();                          // Menü ist jetzt etwas breiter: im Fenster halten
        if (r.right > window.innerWidth - 6) m.style.left = Math.max(4, window.innerWidth - 6 - r.width) + 'px';
    }
    function addHeightButton(RD, type, index) {
        const e = elementOf(RD, type, index);
        if (!e.kind || !e.el || !heightSpec(e.kind, e.el, RD) || typeof RD.addContextButton !== 'function' || !RD.contextMenuEl) return;
        RD.addContextButton('↕', () => {
            const r = RD.contextMenuEl.getBoundingClientRect();
            openHeightPanel(RD, e.kind, e.el, { x: r.left, y: r.bottom + 6 });
        }, true);
        const b = RD.contextMenuEl.lastElementChild;
        if (b) b.title = 'Höhe und Montagehöhe (3D) einstellen';
        widenMenu(RD);
    }
    // Markise: eingefahren -> halb ausgefahren -> ganz ausgefahren (Wert markisePos 0 / 50 / 100 am Objekt)
    function addAwningButton(RD, type, index) {
        if (type !== 'garden' || typeof RD.addContextButton !== 'function' || !RD.contextMenuEl) return;
        const el = elementOf(RD, type, index).el;
        if (!el || el.type !== 'markise') return;
        const glyph = () => { const p = awningPos(el); return p <= 0 ? '▭' : (p >= 100 ? '▦' : '▤'); };
        const title = () => 'Markise: ' + awningLabel(awningPos(el)) + ' – klicken zum Wechseln (eingefahren → halb → ganz ausgefahren)';
        let btn = null;
        RD.addContextButton(glyph(), () => {
            const cur = awningPos(el);
            el.markisePos = cur <= 0 ? 50 : (cur >= 100 ? 0 : 100);
            delete AWN.live[el.id];
            if (btn) { btn.textContent = glyph(); btn.title = title(); }
            RD.render();
        }, false);
        btn = RD.contextMenuEl.lastElementChild;
        btn.title = title();
        widenMenu(RD);
    }

    // ==================================================================
    // SMARTHOME-ANSICHT
    // ==================================================================
    let rawCache = { model: null, map: {} };
    function rawInfo(V) {
        if (V.model && rawCache.model === V.model) return rawCache.map;
        const map = {};
        try {
            const raw = JSON.parse(global.localStorage.getItem('project_' + V.projectId) || 'null');
            if (raw && raw.rooms) Object.values(raw.rooms).forEach(r => LIST_NAMES.forEach(l => (Array.isArray(r[l]) ? r[l] : []).forEach(o => {
                if (o && o.id) map[o.id] = { zCm: o.zCm, hCm: o.hCm, wallIndex: o.wallIndex, markisePos: o.markisePos };
            })));
        } catch (e) { /* ignore */ }
        rawCache = { model: V.model, map: map };
        return map;
    }
    function collectView(V) {
        const dpr = V._dpr || 1, k = V.cam.k, cx = V.cam.x, cy = V.cam.y;
        const S = { toF: (x, y) => [(x * k + cx) * dpr, (y * k + cy) * dpr], unit: k * dpr, wallH: CFG.wallCm / CM * k * dpr };
        const L = global.SmartHomeLiveState, raw = rawInfo(V), hasA = !!V.activeRoom;
        const isOpen = it => (L && L.isOpen) ? !!L.isOpen(it) : !!(it && it.isOpen);
        const rooms = V._floorRooms().map(r => {
            const src = { pts: r.pts, closed: r.closed, segs: (r.walls || []).map(w => ({ x1: w.a.x, y1: w.a.y, x2: w.b.x, y2: w.b.y })), accent: hasA && r.id === V.activeRoom, dim: hasA && r.id !== V.activeRoom, pick: true, doors: [], windows: [], objects: [] };
            (r.doors || []).forEach(d => { const it = d.item || {}; src.doors.push({ type: it.type, seg: d.wall, x: d.cx, y: d.cy, width: d.width, hinge: it.hinge, side: it.side, open: isOpen(it), hCm: it.hCm, color: it.design && it.design.blatt && it.design.blatt.color }); });
            (r.windows || []).forEach(w => { const it = w.item || {}; src.windows.push({ type: it.type, seg: w.wall, x: w.cx, y: w.cy, width: w.width, hinge: it.hinge, side: it.side, open: isOpen(it), zCm: it.zCm, hCm: it.hCm, rol: !!it.hasRolladen, rolPos: (L && L.rolladen) ? L.rolladen(it) : num(it.rolladenPos) }); });
            (r.scenery || []).forEach(o => {
                const h = raw[o.id] || {};
                src.objects.push({ kind: o.kind, type: o.type, x: o.x, y: o.y, w: o.w, h: o.h, rot: o.rot, zCm: h.zCm, hCm: h.hCm, color: o.color, icon: o.icon,
                    lit: (L && L.isOn) ? !!L.isOn(o) : !!(o.state && o.state.on), bright: (L && L.brightness) ? L.brightness(o) : null, label: o.name,
                    pos: o.type === 'markise' ? awningPos({ id: o.id, markisePos: h.markisePos }) : undefined });
            });
            ((V.model && V.model.markers) || []).filter(m => m.roomId === r.id).forEach(m => { const h = raw[m.id] || {}; src.objects.push({ kind: 'smart', type: m.type || 'smartcontainer', x: m.x, y: m.y, w: m.w, h: m.h, rot: m.rot, zCm: h.zCm, hCm: h.hCm, color: '#f0c66e', icon: null, lit: false }); });
            return buildRoom(src, S);
        });
        return { rooms: rooms, S: S };
    }
    const LAST = { view: null };
    let vBusy = false;
    function installView() {
        const V = global.SmartHomeView;
        if (!V) return false;
        if (V.__t3d) return true;
        if (typeof V.draw !== 'function' || typeof V._floorRooms !== 'function' || typeof V._renderToolbar !== 'function') return false;
        V.__t3d = true;
        const H = HOST.view;
        H.redraw = () => { try { if (V.canvas && V.ctx) V.draw(); } catch (e) { console.warn('[3D]', e); } };
        // Einpassung bei Drehung: Die Ansicht passt ihren Inhalt (Etage oder gewählten Raum) in die nutzbare Fläche ein (_target). Bei 90°/270° tauschen
        // Breite und Höhe des Inhalts: Das Bild wird deshalb NICHT mehr nachträglich verkleinert (rfit), sondern der Inhalt wird für die gedrehte
        // Lage maximal groß eingepasst. Die Kamera (k, x, y) liegt vor der Drehung; die Drehung läuft um die Canvasmitte (siehe proj()).
        if (typeof V._target === 'function' && typeof V._viewport === 'function' && typeof V._boundsOf === 'function' && typeof V._fit === 'function') {
            H.refit = true;
            wrap(V, '_target', o => function () {
                const t = o.apply(this, arguments);
                try {
                    const rot = rotNorm(H);
                    if (!t || rot < 0.01 || rot > 359.99) return t;
                    const vp = this._viewport(), m = this.model;
                    if (!vp || !m || !this.canvas) return t;
                    const room = this.activeRoom && m.byRoom && m.byRoom[this.activeRoom];
                    const b = room && room.bounds ? room.bounds : this._boundsOf(this._floorRooms());
                    if (!b) return t;
                    const aw = Math.max(50, vp.w - vp.l - vp.r), ah = Math.max(50, vp.h - vp.t - vp.b);          // wie in _target()
                    const bw = Math.max(1, b.maxX - b.minX), bh = Math.max(1, b.maxY - b.minY);
                    const ps = rot * DEG, cs = Math.cos(ps), sn = Math.sin(ps), swap = Math.abs(sn) > 0.5;
                    const k = clamp(Math.min(aw / ((swap ? bh : bw) * 1.12), ah / ((swap ? bw : bh) * 1.12)), 0.02, 4);
                    const cx = this.canvas.clientWidth / 2, cy = this.canvas.clientHeight / 2;
                    const u = vp.l + aw / 2 - cx, v = vp.t + ah / 2 - cy;                                         // Mitte der nutzbaren Fläche im Endbild
                    const px = cx + u * cs + v * sn, py = cy - u * sn + v * cs;                                  // … zurückgedreht: Lage vor der Drehung
                    return { k: k, x: px - ((b.minX + b.maxX) / 2) * k, y: py - ((b.minY + b.maxY) / 2) * k };
                } catch (e) { return t; }
            });
            H.onRotate = () => { try { V._fit(true); } catch (e) { /* ignore */ } };
        }
        const FL = { on: false, rec: null };
        wrap(V, '_drawWindow', o => function () { if (FL.on) return; return o.apply(this, arguments); });
        wrap(V, '_drawObject', o => function (c, S, k, obj, alpha, hl) {
            if (FL.on && FL.rec) FL.rec.mute = true;
            try {
                let oo = obj, a = alpha;
                const info = obj && obj.id ? (rawInfo(this)[obj.id] || {}) : {};
                if (obj && obj.type === 'markise') {                                         // Markise in 2D: Tiefe nach Zustand, Hauswand-Kante bleibt stehen
                    const f = awningFrac(awningPos({ id: obj.id, markisePos: info.markisePos }));
                    if (f < 0.999) { const h2 = Math.max(4, obj.h * f), r = (obj.rot || 0) * DEG, d = (h2 - obj.h) / 2; oo = Object.assign({}, obj, { h: h2, x: obj.x - Math.sin(r) * d, y: obj.y + Math.cos(r) * d }); }
                }
                if (FL.on && obj && obj.type && isElevated({ type: obj.type, zCm: info.zCm })) a = alpha * 0.3;      // erhöhtes Objekt (auch Markise): dezenter Fußabdruck
                return o.call(this, c, S, k, oo, a, hl);
            } finally { if (FL.rec) FL.rec.mute = false; }
        });

        const origDraw = V.draw;
        V.draw = function () {
            if (!this.ctx || !this.canvas || vBusy) return origDraw.apply(this, arguments);
            if (!(H.amount > 0.001) && !rotActive(H)) { PICKS.view = []; return origDraw.apply(this, arguments); }
            if (!this._resize()) return;
            const cv = this.canvas, real = this.ctx, cam = makeCam(H.amount, cv.width, cv.height, H), reg = texRegion(cam);
            if (!reg) return origDraw.apply(this, arguments);
            vBusy = true;
            try {
                const dpr = this._dpr || 1, theme = global.SmartHomeTheme && global.SmartHomeTheme.colors, bg = (theme && theme.background) || '#12100E';
                const off = getOff('view', reg.w, reg.h), octx = off.getContext('2d'), rec = ensureRecorder(octx);
                rec.list = []; rec.mute = false; rec.ox = reg.x0; rec.oy = reg.y0;
                octx.fillStyle = bg; octx.fillRect(0, 0, reg.w, reg.h);
                const savedCam = this.cam;
                // Fenster unterbrechen die Wandlinie am Boden nicht (die Wand steht unter dem Fenster massiv): beim Boden-Bild ohne Fenster zeichnen
                const rms = this._floorRooms(), savedWin = rms.map(r => r.windows);
                if (cam.scene) rms.forEach(r => { r.windows = []; });                      // nur in der 3D-Szene (dort stehen die Fenster in der Wand)
                this.ctx = octx; this.cam = { k: savedCam.k, x: savedCam.x - reg.x0 / dpr, y: savedCam.y - reg.y0 / dpr };
                FL.on = cam.scene; FL.rec = rec;
                try { origDraw.apply(this, arguments); }
                finally { FL.on = false; FL.rec = null; this.ctx = real; this.cam = savedCam; rms.forEach((r, i) => { r.windows = savedWin[i]; }); }
                real.save();
                real.setTransform(1, 0, 0, 1, 0, 0);
                real.fillStyle = bg; real.fillRect(0, 0, cam.W, cam.H);
                warp(real, off, reg.x0, reg.y0, cam);
                if (cam.scene) {
                    const sc = collectView(this);
                    drawScene(real, cam, sc.rooms, sc.S, null, 'view');
                } else PICKS.view = [];
                replayTexts(real, cam, rec.list);
                real.restore();
            } finally { vBusy = false; }
        };

        // Antippen erhöhter Elemente: das Ziel ist ihre Unterseite (nicht der Bodenpunkt dahinter)
        wrap(V, '_tap', o => function (sx, sy) {
            const cv = this.canvas, cam = cv ? camFor('view', cv) : null;
            if (cam && cam.on && LAST.view) {
                const p = pickAtClient('view', cv, LAST.view[0], LAST.view[1]);
                if (p) { const dpr = this._dpr || 1; return o.call(this, p.X / dpr, p.Y / dpr); }
            }
            return o.apply(this, arguments);
        });

        // Kopfleiste: "3D" direkt hinter "Gesamt", danach (nur in 3D) die Regler (die Leiste wird bei jedem Wechsel neu aufgebaut)
        // Regler: passen sie mit in die Zeile, stehen sie dort LINKS von Gesamt/3D; sonst in einer eigenen Zeile UNTER der Leiste.
        // Entschieden wird nach dem tatsächlichen Platzbedarf – unabhängig davon, ob 3D gerade an ist: so bleibt der 3D-Knopf immer stehen.
        let ctrlKey = '';
        const layoutCtrl = () => {
            const bar = V._toolbar, ctrl = bar && bar.querySelector('#shv-3d-ctrl');
            if (!bar || !ctrl) return;
            const kids = Array.prototype.filter.call(bar.children, el => el !== ctrl && !el.classList.contains('shv-crumb') && el.offsetWidth > 0);
            const key = bar.clientWidth + '|' + kids.length;
            if (key === ctrlKey) return;
            ctrlKey = key;
            const cs = global.getComputedStyle(bar), gap = parseFloat(cs.columnGap) || 8, pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
            const rest = kids.reduce((sum, el) => sum + el.offsetWidth + gap, 0);
            let natural = global.matchMedia && global.matchMedia('(pointer:coarse)').matches ? 470 : 420;
            if (ctrl.classList.contains('t3d-on') && !ctrl.classList.contains('t3d-row')) { const w = Array.prototype.reduce.call(ctrl.children, (sum, el) => sum + el.offsetWidth + 10, 0); if (w > 100) natural = w; }
            ctrl.classList.toggle('t3d-row', rest + natural + 70 > bar.clientWidth - pad);          // 70 = Platz für den Pfad (Projekt › Etage › Raum)
        };
        if (global.ResizeObserver && V.root) new ResizeObserver(() => { ctrlKey = ''; try { layoutCtrl(); } catch (e) { /* ignore */ } }).observe(V.root);

        const inject = () => {
            const bar = V._toolbar;
            if (!bar || !bar.isConnected) return;
            const ges = Array.prototype.find.call(bar.querySelectorAll('button'), x => x.textContent.trim() === 'Gesamt');
            let b = bar.querySelector('#shv-3d');
            if (!b) {
                b = document.createElement('button');
                b.id = 'shv-3d'; b.type = 'button'; b.textContent = '3D'; b.title = '3D-Ansicht ein-/ausschalten'; b.setAttribute('aria-label', '3D-Ansicht');
                b.addEventListener('click', () => animate(HOST.view, HOST.view.on ? 0 : 1));
                if (ges && ges.parentNode === bar) bar.insertBefore(b, ges.nextSibling); else bar.appendChild(b);
            }
            let rb = bar.querySelector('#shv-rot90');
            if (!rb) {                                                               // dreht das Bild in 90°-Schritten (2D und 3D), direkt rechts neben "3D"
                rb = document.createElement('button');
                rb.id = 'shv-rot90'; rb.type = 'button'; rb.textContent = '↻ 0°'; rb.title = 'Ausrichtung: 0° – klicken dreht um weitere 90°';
                rb.addEventListener('click', () => rotateTo(HOST.view, HOST.view.rot + 90));
                bar.insertBefore(rb, b.nextSibling);
            }
            // Die Regler stehen LINKS von "Gesamt"/"3D": beim Einblenden verschiebt sich "3D" dadurch nie
            if (!bar.querySelector('#shv-3d-ctrl')) bar.insertBefore(buildCtrl(HOST.view, 'shv-3d-ctrl', 't3d-ctrl-view'), ges || b);
            b.classList.toggle('shv3d-on', HOST.view.on);
            b.setAttribute('aria-pressed', HOST.view.on ? 'true' : 'false');
            rb.classList.toggle('shv3d-on', rotNorm(HOST.view) !== 0);
            labelRot(rb, HOST.view);
            showCtrl(HOST.view);
            ctrlKey = ''; layoutCtrl();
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
                if (type === 'pointerup' || type === 'pointerdown') LAST.view = [ev.clientX, ev.clientY];
                const m = mapClient(cv, ev.clientX, ev.clientY, cam, null);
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
            '#btn3D.canvas-tool,#btnRot90.canvas-tool{line-height:18px;background:linear-gradient(to bottom,rgba(60,0,0,.75),rgba(20,0,0,.85));border:1px solid rgba(255,0,0,.45);border-radius:6px;color:#e8e8e8;padding:10px 16px;font-size:14px;letter-spacing:.8px;font-family:"Consolas","Courier New",monospace;text-transform:uppercase;box-shadow:0 0 6px rgba(255,0,0,.35),inset 0 0 4px rgba(255,0,0,.25);transition:all .15s ease-out;cursor:pointer}',
            '#btn3D.canvas-tool:hover,#btnRot90.canvas-tool:hover{background:linear-gradient(to bottom,rgba(100,0,0,.85),rgba(40,0,0,.95));border-color:rgba(255,60,60,.65);box-shadow:0 0 10px rgba(255,0,0,.55),inset 0 0 6px rgba(255,255,255,.25);color:#fff}',
            '#btn3D.canvas-tool.active,#btnRot90.canvas-tool.active{background:linear-gradient(to bottom,rgba(140,0,0,.85),rgba(60,0,0,.95));border-color:rgba(255,80,80,.75);box-shadow:0 0 12px rgba(255,0,0,.75),inset 0 0 8px rgba(255,255,255,.35);color:#fff}',
            '#btnRot90.canvas-tool,#shv-rot90{min-width:7.2em;text-align:center;font-variant-numeric:tabular-nums}',
            '#shv-3d.shv3d-on,#shv-rot90.shv3d-on{background:rgba(255,184,108,.38)!important;border-color:#FFB86C!important;color:#fff}',
            '.t3d-ctrl{display:none;align-items:center;gap:10px;color:#fff;font:12px "Segoe UI",Arial,sans-serif}.t3d-ctrl.t3d-on{display:flex}',
            '.t3d-ctrl label{display:flex;align-items:center;gap:6px}.t3d-ctrl input[type=range]{width:96px;accent-color:#ff5a5a}',
            '.t3d-ctrl button{border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.12);color:#fff;border-radius:6px;padding:5px 10px;cursor:pointer;font:inherit}',
            '.t3d-ctrl-editor{position:absolute;right:0;bottom:100%;margin-bottom:10px;padding:8px 12px;border-radius:8px;background:rgba(10,0,0,.82);border:1px solid rgba(255,0,0,.4);box-shadow:0 0 8px rgba(255,0,0,.3)}',
            'body:not(.editor-mode) .t3d-ctrl-editor{display:none!important}',
            '.t3d-ctrl-view{flex:0 1 auto;min-width:0}',
            '.t3d-ctrl-view.t3d-row.t3d-on{order:99;flex:1 0 100%;justify-content:flex-end;flex-wrap:wrap}',
            '@media(pointer:coarse){.t3d-ctrl button{min-height:44px;min-width:44px}.t3d-ctrl input[type=range]{height:32px;width:110px}#btn3D.canvas-tool,#btnRot90.canvas-tool{min-height:44px}}',
            '#h3d-panel{position:fixed;z-index:2147482000;display:none;width:300px;max-width:92vw;box-sizing:border-box;padding:12px 14px;border-radius:10px;background:rgba(14,14,14,.97);color:#fff;border:1px solid rgba(255,255,255,.25);font:13px Arial,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.6)}',
            '#h3d-panel .t{font-weight:700;font-size:14px;margin-bottom:8px}#h3d-panel label{display:block;margin:8px 0 3px;opacity:.8}',
            '#h3d-panel input{width:100%;box-sizing:border-box;padding:6px 8px;background:#222;color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:6px;font:inherit}',
            '#h3d-panel .info{margin-top:9px;line-height:1.4;opacity:.85}#h3d-panel .warn{color:#ffb86c}#h3d-panel .row{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}',
            '#h3d-panel button{background:#333;color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:6px;padding:6px 11px;cursor:pointer;font:inherit}',
            'body:not(.editor-mode) #h3d-panel{display:none!important}'
        ].join('\n');
        document.head.appendChild(s);
    }
    // handoff: Zustand der SmartHome-Ansicht festhalten, wenn "Editor öffnen" geklickt wird
    function viewSnapshot() {
        const V = global.SmartHomeView;
        if (!V || !V.canvas || !V.cam || !(V.cam.k > 0)) return null;
        const hv = HOST.view, dpr = V._dpr || 1, W = V.canvas.width, Hh = V.canvas.height;
        const s = { on: !!hv.on, rot: rotNorm(hv), pitch: hv.pitch, yaw: hv.yaw, k: V.cam.k, kFit: null, focus: null, rooms: {} };
        try { const t = typeof V._target === 'function' ? V._target() : null; if (t && t.k > 0) s.kFit = t.k; } catch (e) { /* ignore */ }
        try { ((V.model && V.model.rooms) || []).forEach(r => { if (r && r.id != null && Array.isArray(r.pts)) { const b = bboxOfPts(r.pts); if (b) s.rooms[String(r.id)] = b; } }); } catch (e) { /* ignore */ }
        try {                                                                  // Weltpunkt in der Mitte der nutzbaren Fläche der Ansicht
            const vp = V._viewport(), uc = [(vp.l + vp.w - vp.r) / 2, (vp.t + vp.h - vp.b) / 2];
            const cam = makeCam(s.on ? 1 : 0, W, Hh, { rotA: s.rot, pitch: s.pitch, yaw: s.yaw, refit: true });
            const q = unprojAt(cam, uc[0] * dpr, uc[1] * dpr, 0);
            if (q) s.focus = [(q[0] / dpr - V.cam.x) / V.cam.k, (q[1] / dpr - V.cam.y) / V.cam.k];
        } catch (e) { /* ignore */ }
        return s;
    }
    const bboxOfPts = pts => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; pts.forEach(p => { if (p && Number.isFinite(+p.x) && Number.isFinite(+p.y)) { x0 = Math.min(x0, +p.x); y0 = Math.min(y0, +p.y); x1 = Math.max(x1, +p.x); y1 = Math.max(y1, +p.y); } }); return x1 >= x0 ? { x0: x0, y0: y0, x1: x1, y1: y1 } : null; };
    let handoffOn = false;
    function installHandoff() {
        if (handoffOn) return; handoffOn = true;
        document.addEventListener('click', ev => {
            const t = ev.target && ev.target.closest ? ev.target.closest('#btnOpenEditor') : null;
            if (!t) return;
            let snap = null;
            try { snap = viewSnapshot(); } catch (e) { console.warn('[3D] Übergabe (Ansicht)', e); }
            if (!snap) return;
            setTimeout(() => { try { if (HOST.editor.handoff) HOST.editor.handoff(snap); } catch (e) { console.warn('[3D] Übergabe (Editor)', e); } }, 0);       // nach dem Editor-Handler
        }, true);
    }

    function boot() {
        installStyles();
        try { installHandoff(); } catch (e) { console.warn('[3D] Übergabe fehlgeschlagen', e); }
        try { patchLive(); } catch (e) { console.warn('[3D] Live-Anbindung fehlgeschlagen', e); }
        try { installEditor(); } catch (e) { console.warn('[3D] Editor-Anbindung fehlgeschlagen', e); }
        try { installEditorButton(); } catch (e) { console.warn('[3D] Editor-Knopf fehlgeschlagen', e); }
        try { installView(); } catch (e) { console.warn('[3D] Ansichts-Anbindung fehlgeschlagen', e); }
    }

    global.Smarthome3D = {
        version: '3.3', config: CFG, editor: api(HOST.editor), view: api(HOST.view), _boot: boot, _debug: DEBUG,
        _proj: proj, _unproj: unproj, _unprojAt: unprojAt, _cam: (host, cv) => camFor(host, cv), _picks: host => PICKS[host], _defaults: { OBJ3D: OBJ3D, winDefaults: winDefaults },
        _openHeightPanel: openHeightPanel, _heightSpec: heightSpec, _awning: AWN, _mountKind: mountKind, _nearestWall: nearestWallWorld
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
