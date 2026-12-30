/* ============================================================================
 * smarthome.3d.js  –  3D-Sicht für Editor und SmartHome-Ansicht (Zusatzmodul, Version 3.14)
 *
 * 3.14: Treppe nach unten: Stufenhöhen angeglichen – jede Stufe liegt jetzt genau so hoch wie die Stufe der Treppe nach oben
 *       an derselben Stelle (vorher eine Steigung zu tief). Oberste Stufe bündig mit dem Boden, unterste eine Steigung über
 *       dem unteren Geschoss. Gilt für „nach unten“ und „nach oben UND nach unten“; die Deckenöffnung (2,00 m Kopfhöhe) rechnet mit.
 * 3.13: Smarthome3D._renderPreview(spec) zeichnet eine kleine 3D-Szene (Raumecke mit Boden, Wänden und einem Element) für die
 *       Vorschau des Designers – mit denselben Modellen wie Editor und Ansicht (inaktiv gedämpft, aktiv mit Auswahl-Markierung).
 * 3.12: Kontextmenü ✎ öffnet ein verschiebbares Formular: Name ändern und Objekt in einen anderen Raum / eine andere Etage
 *       umziehen lassen (verschieben mit Geräte-Zuordnung und verknüpften Smart-Containern, oder als Kopie).
 * 3.11: Kontextmenü ⧉ „Duplizieren“: Objekt, Tür oder Fenster in gleicher Ausführung daneben kopieren.
 * 3.10: Treppe nach unten: Deckenöffnung nur so lang wie nötig – lichte Durchgangshöhe 2,00 m über jeder Stufe (DIN 18065),
 *      d. h. offen bis zur Stufe in Tiefe (Deckenstärke + 200 cm); danach läuft die Treppe unter der Decke weiter (Deckenkante
 *      sichtbar). Feld „Deckenstärke inkl. Bodenaufbau“ (Standard 25 cm). Geländer nur um die tatsächliche Öffnung (Einstieg frei);
 *      bei „nach oben UND nach unten“ endet es dort, wo die Unterseite der Treppe nach oben auf Geländerhöhe herunterkommt.
 * 3.9: „Nach oben UND nach unten“: der Lauf nach unten beginnt am oberen Ende (unter dem hohen Teil des oberen Laufs) und
 *      führt zurück Richtung Antritt. In 3D (Editor und Ansicht) keine 2D-Treppensymbole mehr auf dem Boden (Stufenlinien,
 *      Lauflinie, Umriss) – die Treppe steht als Körper da. Öffnung/Schacht einer Treppe nach unten werden an Raumwänden
 *      (auch schrägen) abgeschnitten.
 * 3.8: Treppen „nach oben und nach unten“ (eine Treppe, darunter der Lauf ins untere Geschoss in derselben Öffnung).
 *      Eine einzelne Treppe „nach unten“ lässt sich unter/neben eine Treppe nach oben setzen (auch versetzt oder quer):
 *      die Öffnung im Boden wird immer zuerst gezeichnet, die Treppe nach oben steht sichtbar darüber. Geländer um die
 *      Öffnung abschaltbar. Treppe nach unten greift man an der Öffnung (Trefferfläche nur bis Geländerhöhe).
 * 3.7: Türklingel nur außen an der Wand; Wallbox innen ODER außen (Knopf ⇄ im Kontextmenü, beim Setzen zählt die geklickte
 *      Wandseite). Shift + Klick wählt bei übereinanderliegenden Objekten das nächste darunter (2D und 3D, Titelzeile folgt).
 *      Kontextmenü, Maße-Fenster und Ausführungs-Fenster bleiben ganz im Bild, lassen sich verschieben (Griff ⋮⋮ bzw.
 *      Titelzeile) und öffnen neben dem Objekt statt darüber. Schalter: Smarthome3D.config.shiftCycle (true/false), sideTypes[].
 * 3.6: Türen (Türblatt-Modelle, Zarge, Griff, Bänder) und Fenster (Rahmen, Flügel, Glas, Sprossen, Griff) im neuen Look;
 *      Treppen: Bauweise massiv / freistehend mit Wangen / auf Stützen, offene oder geschlossene Stufen, Ecktreppe mit
 *      Podest oder gewendelten Stufen; Objekte werden an Raumwänden beschnitten (3D + 2D) und beim Verschieben im Raum gehalten
 *      (Treppen ausgenommen – sie dürfen an eine schräge Wand stoßen und werden dort sichtbar abgeschnitten).
 *      Schalter: Smarthome3D.config.clipAtWalls / keepInside (true/false).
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
 * NEU in 3.5.1 – Treppe mit Ecke (und Ecksofa): Klick und Kontextmenü in 3D greifen jetzt im Eckblock (vorher lag der Greifpunkt in der freien
 *   Aussparung der L-Form, das Menü erschien nicht). Suchfeld steht als feste Leiste über den Kategorien und scrollt nicht mehr weg.
 * NEU in 3.5 – Alle übrigen Elemente als echte Modelle: Garderobe, Kamin, Klavier, Küchengeräte, Haushalt & Klima, Fernseher/Monitor (Bild
 *   bei eingeschaltetem Gerät), Büro, Installation (Steckdose, Schalter, Kamera …), Lampen, Smart-Container, Gartenmöbel, Zaun; Toilette,
 *   Waschbecken und Pendelleuchte überarbeitet. Treppe mit Ecke (L-Form, Viertelpodest, Wende links/rechts) und Treppen nach oben ODER
 *   nach unten (Öffnung im Boden). Seitenleiste: Elemente alphabetisch sortiert, Suchfeld über alle Elemente. Bilderrahmen: Einpassung
 *   (füllen / ganz zeigen / strecken) wirkt jetzt auch in 3D.
 * NEU in 3.4 – Möbel und Objekte als zusammengesetzte Körper (kein Quader / keine Säule mehr)
 *   Sofa und Sessel (Unterbau, Armlehnen, Lehne, Sitz- und Rückenkissen) · Ecksofa (L-Form: Seite A und B, Sitztiefe je Seite, Ecke links/rechts) · Stühle mit Lehne ·
 *   Tische mit vier Beinen (Zarge, Platte) · Rundtisch · Treppe mit Stufen und Geländer · Lautsprecher (Gehäuse mit runden Membranen) und Smart Speaker (rund) ·
 *   Kronleuchter (Arme, Kerzen, Kristalle) · Steh-/Tisch-/Pendel-/Deckenleuchten · Schränke mit Türen/Schubladen/Griffen · Betten · Regal mit Büchern · Bad.
 *   Neuer Bereich „Design“ neben „Möbel“: Bilderrahmen (mit Bild-Upload, perspektivisch korrekt), Spiegel, Wanduhr, Zimmerpflanze, Bodenvase.
 *   Maße-Fenster (Knopf 📐 im Kontextmenü, vorher „↕ Höhe“): Breite, Länge, Höhe und Unterkante in einem Fenster; beim Ecksofa die Maße je Seite; beim Bilderrahmen das Bild.
 *   Tablet-freundlich: Detailstufen nach Bildschirmgröße (voll/einfach/Quader), Flächenbudget (CFG.faceBudget), während der Kippung höchstens „einfach“, Modelle
 *   werden zwischengespeichert. Einstellungen: Smarthome3D.config -> detail (0 aus · 1 einfach · 2 voll), lodHigh, lodMid, faceBudget.
 *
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
        lodHigh: 20, lodMid: 9, faceBudget: 2600, detail: 2,
        wallTypes: ['bilderrahmen', 'spiegel', 'wanduhr', 'lampe_wand', 'steckdose', 'lichtschalter', 'thermostat', 'tuerklingel', 'kamera', 'bewegungsmelder', 'klimaanlage', 'heizkoerper', 'wallbox', 'dunstabzug', 'markise'],
        outsideTypes: ['markise', 'tuerklingel'],                   // nur an der Außenseite einer Wand
        sideTypes: ['wallbox'],                                     // innen oder außen (Knopf ⇄ im Kontextmenü)
        shiftCycle: true,                                           // Shift + Klick: nächstes Objekt unter dem Zeiger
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
        smartcontainer: [0, 20], smartbox: [0, 20], platzhalter: [0, 20], pflanze: [0, 80], markise: [200, 10], gartenmoebel: [0, 80], zaun: [0, 120],
        ecksofa: [0, 85], bilderrahmen: [130, 60], spiegel: [100, 90], wanduhr: [190, 30], zimmerpflanze: [0, 120], vase: [0, 45], smartspeaker: [0, 22], treppe_ecke: [0, 240]
    };
    const CIRCLE = new Set(['rundtisch', 'barhocker', 'buerostuhl', 'kaffeemaschine', 'wasserkocher', 'saugroboter', 'luftreiniger', 'ventilator', 'boiler', 'zimmerpflanze', 'vase', 'smartspeaker',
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
    const isSideType = t => (CFG.sideTypes || []).indexOf(String(t)) >= 0;
    // Außenseite? Feste Außenobjekte (Markise, Türklingel) immer; Objekte mit wählbarer Seite (Wallbox) nach o.wallSide
    const wallOutside = o => !!o && (isOutsideType(o.type) || (isSideType(o.type) && o.wallSide === 'aussen'));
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
                hinge: d.hinge, side: d.side, open: !!d.open, h: (hc !== null ? hc : CFG.doorCm) / CM * u, color: d.color, selected: !!d.selected, model: d.model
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
                rol: !!w.rol, rolPos: num(w.rolPos) || 0, selected: !!w.selected, frame: w.frame, sprV: w.sprV, sprH: w.sprH, wCm: (w.width || 80) * CM, hCm: Math.max(1, hc !== null ? hc : def.h)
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
            let pts = [], awn = null, grip = null;
            if (o.type === 'markise') {
                const pos = clamp(num(o.pos) || 0, 0, 100), dl = hpx, wl = wpx, rd = Math.max(dl * 0.12, 2 * u), ext = rd + (dl - rd) * pos / 100;
                pts = [loc(-wl / 2, -dl / 2), loc(wl / 2, -dl / 2), loc(wl / 2, -dl / 2 + rd), loc(-wl / 2, -dl / 2 + rd)];
                awn = { pos: pos, dl: dl, wl: wl, rd: rd, ext: ext, loc: loc };
            } else if (L_TYPES[o.type]) {                                                 // L-förmiger Grundriss (Ecksofa, Ecktreppe)
                const Wc = (o.w || 24) * CM, Dc = (o.h || 24) * CM;
                pts = lOutlineOf(o.type, Wc, Dc, o.el).map(q => loc(q[0] / CM * u, q[1] / CM * u));
                const ga = lAnchor(o.type, Wc, Dc, o.el); grip = loc(ga[0] / CM * u, ga[1] / CM * u);
            } else if (circle) {
                for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2; pts.push(loc(Math.cos(a) * wpx / 2, Math.sin(a) * hpx / 2)); }
            } else {
                [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(q => pts.push(loc(q[0] * wpx / 2, q[1] * hpx / 2)));
            }
            // Wandlicht: eingeschaltete Lampen leuchten die nächste Wand an, wenn sie näher als glowNearCm ist (nahe = heller)
            let wg = null;
            const near = CFG.glowNearCm / CM;
            if (o.lit && lamp && nw && nw.d <= near) wg = { seg: nw.i, f: 1 - 0.7 * clamp(nw.d / near, 0, 1), foot: S.toF(nw.fx, nw.fy) };
            out.objects.push({
                pts: pts, cx: c[0], cy: c[1], gx: grip ? grip[0] : c[0], gy: grip ? grip[1] : c[1], z: (zc !== null ? zc : def[0]) / CM * u, h: Math.max(0.6, (hc !== null ? hc : def[1]) / CM * u), color: o.color, icon: o.icon,
                lit: !!o.lit, bright: o.bright, lamp: lamp, selected: !!o.selected, label: o.label, wpx: wpx, hpx: hpx, type: o.type,
                awn: awn, mount: mount, hang: CFG.hangTypes.indexOf(o.type) >= 0, wg: wg,
                rr: rot, wCm: (o.w || 24) * CM, dCm: (o.h || 24) * CM, hCm: Math.max(0.6, (hc !== null ? hc : def[1])), el: o.el, id: o.id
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

    // ==================================================================
    // 3.4: MODELLE – Möbel und Objekte als zusammengesetzte Körper (statt eines einzigen Quaders)
    //   Ein Modell ist eine Liste einfacher Teile in cm (lokal: x = Breite, y = Tiefe, +y = Vorderseite, z = Höhe über der Unterkante).
    //   Der Zeichner projiziert sie, ordnet sie (Teil für Teil, ohne Fehler bei Auflagen wie Kissen auf Sitz) und zeichnet sie als EIN Element
    //   der Szene. Detailstufen: 0 = alter Quader · 1 = einfach · 2 = voll. Wie viele Teile gezeichnet werden, richtet sich nach der
    //   Bildschirmgröße des Objekts und nach einem Flächenbudget (Tablet).
    // ==================================================================
    const MODELS = Object.create(null);
    const MD = { cache: new Map(), cacheMax: 300, tex: new Map(), redrawT: 0, seed: 1 };
    const EPSB = 0.02;
    const pmin = Math.min, pmax = Math.max;
    // ---- Bausteine --------------------------------------------------
    const PB = (x0, x1, y0, y1, z0, z1, c, o) => { const p = { k: 'box', x0: pmin(x0, x1), x1: pmax(x0, x1), y0: pmin(y0, y1), y1: pmax(y0, y1), z0: pmin(z0, z1), z1: pmax(z0, z1), c: c }; return o ? Object.assign(p, o) : p; };
    const PC = (cx, cy, rx, ry, z0, z1, c, o) => { const p = { k: 'cyl', cx: cx, cy: cy, rx: rx, ry: ry, z0: pmin(z0, z1), z1: pmax(z0, z1), c: c, seg: 16, rt: 1 }; return o ? Object.assign(p, o) : p; };
    const PP = (pts, c, o) => { const p = { k: 'poly', pts: pts, c: c, two: false, a: 1 }; return o ? Object.assign(p, o) : p; };
    const PL = (pts, w, c, o) => { const p = { k: 'line', pts: pts, w: w, c: c, a: 1 }; return o ? Object.assign(p, o) : p; };
    const PG = (x, y, z, r, c, a) => ({ k: 'glow', p: [x, y, z], r: r, c: c, a: a === undefined ? 0.7 : a });
    const PT = (q, key, o) => { const p = { k: 'tex', q: q, key: key }; return o ? Object.assign(p, o) : p; };
    const PR = (pts2, z0, z1, c, o) => { const p = { k: 'prism', pts: pts2, z0: pmin(z0, z1), z1: pmax(z0, z1), c: c }; return o ? Object.assign(p, o) : p; };
    // Kreis/Ellipse als Vieleck (für Lautsprecher, Uhr, Spiegel …). 'xz' = senkrecht, Fläche zeigt nach +y (Vorderseite), 'xy' = waagerecht, zeigt nach oben.
    //   back = true: Fläche zeigt nach -y bzw. nach unten
    function ringPts(cx, cy, cz, rx, rz, plane, n, back) {
        const out = [];
        for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); out.push(plane === 'xz' ? [cx + ca * rx, cy, cz - sa * rz] : [cx + ca * rx, cy + sa * rz, cz]); }
        return back ? out.reverse() : out;
    }
    function finishPart(p) {
        switch (p.k) {
            case 'box': break;
            case 'cyl': { const r = pmax(p.rx, p.rx * p.rt), s = pmax(p.ry, p.ry * p.rt); p.x0 = p.cx - r; p.x1 = p.cx + r; p.y0 = p.cy - s; p.y1 = p.cy + s; break; }
            case 'prism': { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; p.pts.forEach(q => { a = pmin(a, q[0]); b = pmax(b, q[0]); c = pmin(c, q[1]); d = pmax(d, q[1]); }); p.x0 = a; p.x1 = b; p.y0 = c; p.y1 = d; break; }
            case 'glow': p.x0 = p.x1 = p.p[0]; p.y0 = p.y1 = p.p[1]; p.z0 = p.z1 = p.p[2]; break;
            default: {                                                                  // poly, line, tex: Hülle der Punkte
                const q = p.k === 'tex' ? p.q : p.pts; let a = 1e9, b = -1e9, c = 1e9, d = -1e9, e = 1e9, f = -1e9;
                q.forEach(v => { a = pmin(a, v[0]); b = pmax(b, v[0]); c = pmin(c, v[1]); d = pmax(d, v[1]); e = pmin(e, v[2]); f = pmax(f, v[2]); });
                p.x0 = a; p.x1 = b; p.y0 = c; p.y1 = d; p.z0 = e; p.z1 = f;
            }
        }
        if (p.k === 'cyl' || p.k === 'prism') { /* z0/z1 schon gesetzt */ }
        return p;
    }
    // Sammler: add(part) gibt den Index zurück (für "host" bei aufgesetzten Flächen)
    function collector() { const L = []; L.add = p => { L.push(finishPart(p)); return L.length - 1; }; return L; }

    // ---- Zeichnen ------------------------------------------------------
    const LIGHT_H = [-0.5, -0.6];
    function faceF(nx, ny, nz) {                                                         // Helligkeit einer Fläche aus ihrer Normale (Welt, normiert)
        const hl = Math.hypot(nx, ny), lit = hl > 1e-6 ? pmax(0, (nx / hl) * LIGHT_H[0] + (ny / hl) * LIGHT_H[1]) / 0.78 : 0, side = 0.58 + 0.38 * lit, az = Math.abs(nz);
        return side * (1 - az) + (nz > 0 ? 1.12 : 0.5) * az;
    }
    // Reihenfolge der Teile: zuerst was hinten liegt. dx,dy = Richtung zur Kamera in lokalen Koordinaten.
    function orderParts(parts, dx, dy) {
        const n = parts.length, edges = [], indeg = new Int32Array(n);
        const over = (a0, a1, b0, b1) => a1 - b0 > EPSB && b1 - a0 > EPSB;
        for (let i = 0; i < n; i++) {
            const A = parts[i]; if (A.host !== undefined) continue;
            for (let j = i + 1; j < n; j++) {
                const B = parts[j]; if (B.host !== undefined) continue;
                const ox = over(A.x0, A.x1, B.x0, B.x1), oy = over(A.y0, A.y1, B.y0, B.y1);
                let r = 0;
                if (ox && oy) { if (A.z1 <= B.z0 + EPSB) r = -1; else if (B.z1 <= A.z0 + EPSB) r = 1; else r = 0; }
                else {
                    let rx = 0, ry = 0;
                    if (!ox && dx !== 0) { const aLeft = A.x1 <= B.x0 + EPSB; rx = (aLeft === (dx > 0)) ? -1 : 1; }
                    if (!oy && dy !== 0) { const aTop = A.y1 <= B.y0 + EPSB; ry = (aTop === (dy > 0)) ? -1 : 1; }
                    r = rx && ry ? (rx === ry ? rx : 0) : (rx || ry);
                }
                if (r < 0) { (edges[i] || (edges[i] = [])).push(j); indeg[j]++; }
                else if (r > 0) { (edges[j] || (edges[j] = [])).push(i); indeg[i]++; }
            }
        }
        const near = i => { const p = parts[i]; return ((p.x0 + p.x1) / 2) * dx + ((p.y0 + p.y1) / 2) * dy + ((p.z0 + p.z1) / 2) * 0.01; };
        const out = [], done = new Uint8Array(n), idx = [];
        for (let i = 0; i < n; i++) if (parts[i].host === undefined) idx.push(i);
        let left = idx.length;
        while (left > 0) {
            let pick = -1, best = Infinity;
            for (let t = 0; t < idx.length; t++) { const i = idx[t]; if (done[i] || indeg[i] > 0) continue; const v = near(i); if (v < best) { best = v; pick = i; } }
            if (pick < 0) { for (let t = 0; t < idx.length; t++) { const i = idx[t]; if (done[i]) continue; const v = near(i); if (v < best) { best = v; pick = i; } } }     // Zyklus: nach Nähe
            done[pick] = 1; left--; out.push(pick);
            (edges[pick] || []).forEach(j => { indeg[j]--; });
        }
        return out;
    }

    // Texturen (Bilder von Bilderrahmen): data-URL oder eigenes Bild; Laden meldet sich per Neuzeichnen
    function requestRedraw() {
        if (MD.redrawT) return;
        MD.redrawT = setTimeout(() => { MD.redrawT = 0; ['editor', 'view'].forEach(h => { try { if (HOST[h].redraw && (HOST[h].on || rotActive(HOST[h]))) HOST[h].redraw(); } catch (e) { /* ignore */ } }); }, 40);
    }
    function getTex(key, src) {
        let t = MD.tex.get(key);
        if (t) return t;
        t = { img: null, ready: false, failed: false, w: 0, h: 0 };
        MD.tex.set(key, t);
        if (MD.tex.size > 64) { const k0 = MD.tex.keys().next().value; if (k0 !== key) MD.tex.delete(k0); }
        if (typeof src === 'function') { try { const c = src(); t.img = c; t.w = c.width; t.h = c.height; t.ready = true; } catch (e) { t.failed = true; } return t; }
        const im = new Image();
        im.onload = () => { t.img = im; t.w = im.naturalWidth; t.h = im.naturalHeight; t.ready = true; requestRedraw(); };
        im.onerror = () => { t.failed = true; requestRedraw(); };
        im.src = src;
        return t;
    }
    // Affine Abbildung eines Bild-Dreiecks (S0,S1,S2 in Bildpunkten) auf ein Bildschirm-Dreieck (D0,D1,D2) – für die Felder des Netzes
    function drawTri(ctx, img, S0, S1, S2, D0, D1, D2, grow) {
        const e1x = S1[0] - S0[0], e1y = S1[1] - S0[1], e2x = S2[0] - S0[0], e2y = S2[1] - S0[1], det = e1x * e2y - e2x * e1y;
        if (!det) return;
        const f1x = D1[0] - D0[0], f1y = D1[1] - D0[1], f2x = D2[0] - D0[0], f2y = D2[1] - D0[1];
        const a = (f1x * e2y - f2x * e1y) / det, c = (-f1x * e2x + f2x * e1x) / det, b = (f1y * e2y - f2y * e1y) / det, d = (-f1y * e2x + f2y * e1x) / det;
        const gx = (D0[0] + D1[0] + D2[0]) / 3, gy = (D0[1] + D1[1] + D2[1]) / 3;
        const ex = p => { const dx = p[0] - gx, dy = p[1] - gy, l = Math.hypot(dx, dy) || 1; return [p[0] + dx / l * grow, p[1] + dy / l * grow]; };     // minimal vergrößert: keine Nähte zwischen den Feldern
        const q0 = ex(D0), q1 = ex(D1), q2 = ex(D2);
        const x0 = pmin(S0[0], S1[0], S2[0]) - 1, y0 = pmin(S0[1], S1[1], S2[1]) - 1, x1 = pmax(S0[0], S1[0], S2[0]) + 1, y1 = pmax(S0[1], S1[1], S2[1]) + 1;
        ctx.save();
        ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]); ctx.closePath(); ctx.clip();
        ctx.transform(a, b, c, d, D0[0] - a * S0[0] - c * S0[1], D0[1] - b * S0[0] - d * S0[1]);
        const sx = pmax(0, x0), sy = pmax(0, y0), sw = pmin(img.width || img.naturalWidth, x1) - sx, sh = pmin(img.height || img.naturalHeight, y1) - sy;
        if (sw > 0 && sh > 0) ctx.drawImage(img, sx, sy, sw, sh, sx, sy, sw, sh);
        ctx.restore();
    }
    // Bild perspektivisch korrekt auf ein (ebenes) Viereck legen: Netz aus n×n Feldern, jede Ecke wird echt projiziert.
    //   at(u,v) -> Bildschirmpunkt für u,v in 0..1 (u = links→rechts, v = oben→unten) · r = Ausschnitt im Bild {sx,sy,sw,sh}
    function drawTexMesh(ctx, tex, at, r, n) {
        const img = tex.img; if (!img) return;
        const pts = [];
        for (let j = 0; j <= n; j++) { const row = []; for (let i = 0; i <= n; i++) row.push(at(i / n, j / n)); pts.push(row); }
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
            const x0 = r.sx + r.sw * i / n, x1 = r.sx + r.sw * (i + 1) / n, y0 = r.sy + r.sh * j / n, y1 = r.sy + r.sh * (j + 1) / n;
            const A = pts[j][i], B = pts[j][i + 1], C = pts[j + 1][i + 1], D = pts[j + 1][i];
            drawTri(ctx, img, [x0, y0], [x1, y0], [x0, y1], A, B, D, 0.6);
            drawTri(ctx, img, [x1, y0], [x1, y1], [x0, y1], B, C, D, 0.6);
        }
    }
    // Ausschnitt des Bildes je nach Einpassung: 'cover' füllt (schneidet zu), 'contain' zeigt alles (Rand), 'stretch' streckt
    function fitRect(iw, ih, ar, mode) {                                                // ar = Breite/Höhe des Rahmenfensters
        const ia = iw / ih;
        if (mode === 'stretch' || Math.abs(ia - ar) < 0.01) return { sx: 0, sy: 0, sw: iw, sh: ih, qu: [0, 1], qv: [0, 1] };
        if (mode === 'contain') { if (ia > ar) { const f = ar / ia; return { sx: 0, sy: 0, sw: iw, sh: ih, qu: [0, 1], qv: [(1 - f) / 2, (1 + f) / 2] }; } const f = ia / ar; return { sx: 0, sy: 0, sw: iw, sh: ih, qu: [(1 - f) / 2, (1 + f) / 2], qv: [0, 1] }; }
        if (ia > ar) { const sw = ih * ar; return { sx: (iw - sw) / 2, sy: 0, sw: sw, sh: ih, qu: [0, 1], qv: [0, 1] }; }
        const sh = iw / ar; return { sx: 0, sy: (ih - sh) / 2, sw: iw, sh: sh, qu: [0, 1], qv: [0, 1] };
    }
    // Platzhalter-Gemälde (wenn noch kein Bild hochgeladen ist): einfache Landschaft, je nach Objekt-Kennung andere Farben
    function paintingCanvas(seed) {
        const w = 256, h = 192, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const x = cv.getContext('2d'), pal = [['#f6d28b', '#e98d63', '#3f6f7a', '#25414c'], ['#bfe0f2', '#7fb6d6', '#4f8a6a', '#2e5b46'], ['#f2c1c9', '#c8789c', '#5b4b86', '#352a58'], ['#e8e2c4', '#b5c78b', '#6f9a6c', '#3e6648']][seed % 4];
        const g = x.createLinearGradient(0, 0, 0, h * 0.62); g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]); x.fillStyle = g; x.fillRect(0, 0, w, h);
        x.fillStyle = 'rgba(255,255,255,0.85)'; x.beginPath(); x.arc(w * (0.28 + (seed % 3) * 0.2), h * 0.28, 16, 0, Math.PI * 2); x.fill();
        x.fillStyle = pal[2]; x.beginPath(); x.moveTo(0, h * 0.7); x.quadraticCurveTo(w * 0.25, h * 0.42, w * 0.5, h * 0.62); x.quadraticCurveTo(w * 0.75, h * 0.8, w, h * 0.55); x.lineTo(w, h); x.lineTo(0, h); x.closePath(); x.fill();
        x.fillStyle = pal[3]; x.beginPath(); x.moveTo(0, h * 0.86); x.quadraticCurveTo(w * 0.4, h * 0.62, w * 0.7, h * 0.84); x.quadraticCurveTo(w * 0.88, h * 0.92, w, h * 0.78); x.lineTo(w, h); x.lineTo(0, h); x.closePath(); x.fill();
        return cv;
    }
    const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i += Math.max(1, (s.length / 400) | 0)) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + '.' + s.length; };

    // ---- Ein Modell zeichnen ------------------------------------------
    //   g: { cx, cy, cr, sr, k, z0 } (Fußpunkt Mitte in Bildkoordinaten, Drehung, Skalierung cm→Bildpunkt, Unterkante in Bildpunkten)
    function drawModel(ctx, cam, parts, g, lit, moving, mode) {           // mode: 'under' = nur Teile unter dem Boden, 'over' = nur darüber
        const P = (x, y, z) => proj(cam, g.cx + (x * g.cr - y * g.sr) * g.k, g.cy + (x * g.sr + y * g.cr) * g.k, g.z0 + z * g.k);
        // Richtung zur Kamera: waagerecht (sp,cp), in lokale Koordinaten zurückgedreht; V = Richtung zur Kamera im Raum (für schräge Flächen)
        const hx = cam.sp, hy = cam.cp, dx = hx * g.cr + hy * g.sr, dy = -hx * g.sr + hy * g.cr;
        const Vx = cam.sp * cam.st, Vy = cam.cp * cam.st, Vz = cam.ct;
        const wn = (nx, ny) => [nx * g.cr - ny * g.sr, nx * g.sr + ny * g.cr];           // lokale → Welt-Normale (waagerecht)
        const fill = (col, f, a) => { const q = shade(col, f); return 'rgba(' + (q[0] | 0) + ',' + (q[1] | 0) + ',' + (q[2] | 0) + ',' + (a === undefined ? 1 : a) + ')'; };
        const order = orderParts(parts, dx, dy), kids = {};
        parts.forEach((p, i) => { if (p.host !== undefined) (kids[p.host] || (kids[p.host] = [])).push(i); });
        const edge = 'rgba(255,255,255,0.16)';

        const drawBox = p => {
            const c = [[p.x0, p.y0], [p.x1, p.y0], [p.x1, p.y1], [p.x0, p.y1]], lo = c.map(q => P(q[0], q[1], p.z0)), hi = c.map(q => P(q[0], q[1], p.z1));
            const sides = [[0, 1, 0, -1], [1, 2, 1, 0], [2, 3, 0, 1], [3, 0, -1, 0]];            // Kante a→b, Normale (lokal)
            const a = p.a === undefined ? 1 : p.a;
            sides.forEach(s => {
                const n = wn(s[2], s[3]);
                if (n[0] * hx + n[1] * hy <= 0.02) return;
                const f = (p.f || 1) * faceF(n[0], n[1], 0);
                tracePoly(ctx, [lo[s[0]], lo[s[1]], hi[s[1]], hi[s[0]]]);
                ctx.fillStyle = fill(p.c, f, a); ctx.fill(); if (!p.noEdge) { ctx.strokeStyle = edge; ctx.lineWidth = 0.7; ctx.stroke(); }
            });
            if (cam.st > 0 && !p.noTop) { tracePoly(ctx, hi); ctx.fillStyle = fill(p.c, (p.f || 1) * 1.12 * (p.ft || 1), a); ctx.fill(); if (!p.noEdge) { ctx.strokeStyle = edge; ctx.lineWidth = 0.7; ctx.stroke(); } }
        };
        const drawCyl = p => {
            const n = moving ? pmin(p.seg, 10) : p.seg, rt = p.rt, lo = [], hi = [];
            for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); lo.push(P(p.cx + ca * p.rx, p.cy + sa * p.ry, p.z0)); hi.push(P(p.cx + ca * p.rx * rt, p.cy + sa * p.ry * rt, p.z1)); }
            const a0 = p.a === undefined ? 1 : p.a;
            for (let i = 0; i < n; i++) {
                const am = (i + 0.5) / n * Math.PI * 2, nl = wn(Math.cos(am), Math.sin(am));
                if (nl[0] * hx + nl[1] * hy <= -0.04) continue;
                const j = (i + 1) % n, f = (p.f || 1) * faceF(nl[0], nl[1], 0), col = fill(p.c, f, a0);
                tracePoly(ctx, [lo[i], lo[j], hi[j], hi[i]]); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 0.7; ctx.stroke();
            }
            if (cam.st > 0 && rt > 0.02) { tracePoly(ctx, hi); ctx.fillStyle = fill(p.c, (p.f || 1) * 1.12 * (p.ft || 1), a0); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 0.6; ctx.stroke(); }
        };
        const drawPrism = p => {
            const pts = p.pts, n = pts.length, lo = pts.map(q => P(q[0], q[1], p.z0)), hi = pts.map(q => P(q[0], q[1], p.z1)), pa = p.a === undefined ? 1 : p.a; let area = 0;
            for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
            const sg = area > 0 ? 1 : -1;
            for (let i = 0; i < n; i++) {
                const a = pts[i], b = pts[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1, nl = wn(sg > 0 ? ey / l : -ey / l, sg > 0 ? -ex / l : ex / l);
                if (nl[0] * hx + nl[1] * hy <= 0.02) continue;
                const j = (i + 1) % n;
                tracePoly(ctx, [lo[i], lo[j], hi[j], hi[i]]); ctx.fillStyle = fill(p.c, (p.f || 1) * faceF(nl[0], nl[1], 0), pa); ctx.fill(); if (!p.noEdge) { ctx.strokeStyle = edge; ctx.lineWidth = 0.7; ctx.stroke(); }
            }
            if (cam.st > 0 && !p.noTop) { tracePoly(ctx, hi); ctx.fillStyle = fill(p.c, (p.f || 1) * 1.12 * (p.ft || 1), pa); ctx.fill(); if (!p.noEdge) { ctx.strokeStyle = edge; ctx.lineWidth = 0.7; ctx.stroke(); } }
        };
        const drawPoly = p => {
            const q = p.pts; if (q.length < 3) return;
            const u = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], v = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]];
            let nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
            const w = wn(nx, ny), dot = w[0] * Vx + w[1] * Vy + nz * Vz;
            if (!p.two && dot <= 0.01) return;
            const s = dot < 0 ? -1 : 1, f = (p.f || 1) * faceF(w[0] * s, w[1] * s, nz * s);
            const pp = q.map(a => P(a[0], a[1], a[2]));
            tracePoly(ctx, pp);
            if (p.raw) ctx.fillStyle = 'rgba(' + p.c[0] + ',' + p.c[1] + ',' + p.c[2] + ',' + p.a + ')'; else ctx.fillStyle = fill(p.c, f, p.a);
            ctx.fill();
            if (p.stroke) { ctx.strokeStyle = p.stroke; ctx.lineWidth = p.sw || 0.8; ctx.stroke(); }
        };
        const drawLine = p => {
            const pp = p.pts.map(a => P(a[0], a[1], a[2])), sc = pp[0][3] * g.k;
            ctx.beginPath(); pp.forEach((a, i) => { if (i) ctx.lineTo(a[0], a[1]); else ctx.moveTo(a[0], a[1]); });
            if (p.close) ctx.closePath();
            ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = pmax(0.8, p.w * sc);
            ctx.strokeStyle = 'rgba(' + (p.c[0] | 0) + ',' + (p.c[1] | 0) + ',' + (p.c[2] | 0) + ',' + p.a + ')'; ctx.stroke();
        };
        const drawGlow = p => {
            const c0 = P(p.p[0], p.p[1], p.p[2]), r = pmax(3, p.r * g.k * c0[3]), gr = ctx.createRadialGradient(c0[0], c0[1], 0, c0[0], c0[1], r);
            gr.addColorStop(0, 'rgba(' + p.c[0] + ',' + p.c[1] + ',' + p.c[2] + ',' + p.a + ')'); gr.addColorStop(0.5, 'rgba(' + p.c[0] + ',' + p.c[1] + ',' + p.c[2] + ',' + (p.a * 0.35) + ')'); gr.addColorStop(1, 'rgba(' + p.c[0] + ',' + p.c[1] + ',' + p.c[2] + ',0)');
            ctx.fillStyle = gr; ctx.fillRect(c0[0] - r, c0[1] - r, r * 2, r * 2);
        };
        const drawTex = p => {
            const q = p.q, u = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], v = [q[3][0] - q[0][0], q[3][1] - q[0][1], q[3][2] - q[0][2]];
            let nx = -(u[1] * v[2] - u[2] * v[1]), ny = -(u[2] * v[0] - u[0] * v[2]); const nz = -(u[0] * v[1] - u[1] * v[0]), l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l;     // u = rechts, v = unten: u×v zeigt vom Betrachter weg
            const w = wn(nx, ny), dot = w[0] * Vx + w[1] * Vy + (nz / l) * Vz;
            if (dot <= 0.01) return;                                                       // Rückseite: unsichtbar
            const at0 = (uu, vv) => [q[0][0] + u[0] * uu + v[0] * vv, q[0][1] + u[1] * uu + v[1] * vv, q[0][2] + u[2] * uu + v[2] * vv];
            const quadPts = [P.apply(null, q[0]), P.apply(null, q[1]), P.apply(null, q[2]), P.apply(null, q[3])];
            const tex = p.tex && p.tex.ready ? p.tex : null;
            if (!tex) { tracePoly(ctx, quadPts); ctx.fillStyle = 'rgba(230,226,216,0.9)'; ctx.fill(); return; }
            const sz = pmax(Math.hypot(quadPts[1][0] - quadPts[0][0], quadPts[1][1] - quadPts[0][1]), Math.hypot(quadPts[3][0] - quadPts[0][0], quadPts[3][1] - quadPts[0][1]));
            const n = moving ? 2 : (sz < 40 ? 1 : (sz < 120 ? 3 : (sz < 260 ? 5 : 7))), fr = p.fit || (p.ar ? fitRect(tex.w, tex.h, p.ar, p.mode || 'cover') : { sx: 0, sy: 0, sw: tex.w, sh: tex.h, qu: [0, 1], qv: [0, 1] });
            const qu = [fr.qu[1], fr.qu[0]], qv = fr.qv, at = (uu, vv) => { const pt = at0(qu[0] + (qu[1] - qu[0]) * uu, qv[0] + (qv[1] - qv[0]) * vv); return P(pt[0], pt[1], pt[2]); };
            ctx.save(); ctx.imageSmoothingEnabled = true; tracePoly(ctx, [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]); ctx.clip();
            drawTexMesh(ctx, tex, at, { sx: fr.sx, sy: fr.sy, sw: fr.sw, sh: fr.sh }, n);
            ctx.restore();
            const f = faceF(w[0], w[1], 0);                                                  // leichte Abdunklung nach Lichteinfall
            if (f < 0.98) { tracePoly(ctx, [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]); ctx.fillStyle = 'rgba(0,0,0,' + (0.22 * (0.98 - f)).toFixed(3) + ')'; ctx.fill(); }
        };
        const draw = p => { switch (p.k) { case 'box': return drawBox(p); case 'cyl': return drawCyl(p); case 'prism': return drawPrism(p); case 'poly': return drawPoly(p); case 'line': return drawLine(p); case 'glow': return lit ? drawGlow(p) : null; case 'tex': return drawTex(p); default: return null; } };
        if (parts.clip) {                                                                    // 3.5: Teile unter dem Boden (Treppe nach unten) nur in der Öffnung zeigen
            if (mode !== 'over') {
                const cq = parts.clip.map(q => P(q[0], q[1], 0));
                ctx.save(); tracePoly(ctx, cq); ctx.clip();
                parts.forEach((p, i) => { if (p.under === 1) draw(p); });
                order.forEach(i => { if (parts[i].under === 2) { draw(parts[i]); (kids[i] || []).forEach(j => draw(parts[j])); } });
                parts.forEach(p => { if (p.under === 3) draw(p); });                         // 3.10: Deckenkante am Ende der Öffnung
                ctx.restore();
            }
            if (mode === 'under') return;
            order.forEach(i => { if (!parts[i].under) { draw(parts[i]); (kids[i] || []).forEach(j => draw(parts[j])); } });
            return;
        }
        if (mode === 'under') return;
        order.forEach(i => { draw(parts[i]); (kids[i] || []).forEach(j => draw(parts[j])); });
    }
    // Sichtbare Randlinie des Auswahlrahmens (Quader um das Objekt)
    function drawSelBox(ctx, cam, g, W, D, H) {
        const P = (x, y, z) => proj(cam, g.cx + (x * g.cr - y * g.sr) * g.k, g.cy + (x * g.sr + y * g.cr) * g.k, g.z0 + z * g.k);
        const c = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]], lo = c.map(q => P(q[0], q[1], 0)), hi = c.map(q => P(q[0], q[1], H));
        ctx.strokeStyle = 'rgba(102,170,255,0.95)'; ctx.lineWidth = 1.8; ctx.lineJoin = 'round';
        tracePoly(ctx, lo); ctx.stroke(); tracePoly(ctx, hi); ctx.stroke();
        ctx.beginPath(); for (let i = 0; i < 4; i++) { ctx.moveTo(lo[i][0], lo[i][1]); ctx.lineTo(hi[i][0], hi[i][1]); } ctx.stroke();
    }

    // ---- Modelle je Objekt (zwischengespeichert), Detailstufen und Flächenbudget ----------------
    const CUR = { moving: false };
    function imgKeyOf(el) {                                                                     // Bild-Kennung: nicht aufzählbar, damit sie nie im Projekt landet
        if (!el || !el.img) return '';
        if (el.__t3dSrc !== el.img) { Object.defineProperty(el, '__t3dSrc', { value: el.img, writable: true, configurable: true, enumerable: false }); Object.defineProperty(el, '__t3dKey', { value: hashStr(el.img), writable: true, configurable: true, enumerable: false }); }
        return el.__t3dKey;
    }
    function modelKey(o, lod) {
        const e = o.el || {};
        return [o.type, Math.round(o.wCm * 10), Math.round(o.dCm * 10), Math.round(o.hCm * 10), lod, o.color || '', o.lit ? 1 : 0, o.lamp ? 1 : 0, e.corner || '', e.legA || '', e.legB || '', e.stairDir || '', e.guard || '', e.slabCm || '', e.unterbau || '', e.stufen || '', e.wende || '', imgKeyOf(e), e.imgFit || '', e.id || o.id || ''].join('|');
    }
    function modelParts(o, lod) {
        const key = modelKey(o, lod);
        if (MD.cache.has(key)) return MD.cache.get(key);
        const fn = MODELS[o.type]; let p = null;
        if (fn) {
            try { p = fn({ W: o.wCm, D: o.dCm, H: o.hCm, col: rgbOf(o.color, o.lamp ? [255, 215, 106] : [150, 160, 175]), lit: !!o.lit, lamp: !!o.lamp, lod: lod, el: o.el || {}, id: (o.el && o.el.id) || o.id || o.type, type: o.type }); }
            catch (e) { console.warn('[3D] Modell ' + o.type, e); p = null; }
        }
        if (MD.cache.size >= MD.cacheMax) MD.cache.delete(MD.cache.keys().next().value);
        MD.cache.set(key, p);
        return p;
    }
    // Detailstufe je Objekt nach Bildschirmgröße; während der Kippung/Drehung höchstens „einfach“; Gesamtbudget an Flächen (Tablet)
    function assignLod(rooms, cam, host) {
        const hst = HOST[host] || {}; CUR.moving = !!(hst.raf || hst.rotTween || hst.tween);
        const list = [];
        rooms.forEach(R => R.objects.forEach(o => {
            if (!MODELS[o.type] || o.awn || CFG.detail === 0) { o._lod = 0; return; }
            const tc = proj(cam, o.cx, o.cy, o.z + o.h / 2), sz = Math.max(o.wpx, o.hpx) * tc[3];
            o._sz = sz; o._lod = sz >= CFG.lodHigh ? 2 : (sz >= CFG.lodMid ? 1 : 0);
            if ((CFG.detail === 1 || CUR.moving) && o._lod > 1) o._lod = 1;
            if (o._lod) list.push(o);
        }));
        let budget = CFG.faceBudget;
        list.sort((a, b) => b._sz - a._sz).forEach(o => {
            let lod = o._lod, cost = 0;
            while (lod > 0) { const p = modelParts(o, lod); cost = p ? p.length * (lod >= 2 ? 3.2 : 2.6) : 0; if (cost <= budget || lod === 1) break; lod--; }
            if (lod > 0) budget -= cost;
            o._lod = lod;
        });
    }

    // ------------------------------------------------------------------
    // Modelle (Maße in cm; x = Breite, y = Tiefe mit +y = Vorderseite, z = Höhe). Jede Funktion bekommt c = { W, D, H, col, lit, lod, el, id, seed }
    //   lod 2 = voll, lod 1 = einfach. Bauweise: Teile überschneiden sich nicht (Volumen berühren sich nur), dann ist die Zeichenreihenfolge immer richtig.
    // ------------------------------------------------------------------
    const M = (type, fn) => { MODELS[type] = fn; };
    const METAL = [172, 176, 186], DARK = [46, 44, 48], BRASS = [198, 160, 90], CREAM = [238, 232, 216], PAPER = [244, 240, 232];
    const pickN = (v, d) => { const n = num(v); return n !== null ? n : d; };
    // Fläche mit gewünschter Normale (+y = Vorderseite, +z = oben): Reihenfolge der Punkte wird bei Bedarf umgedreht
    function orient(pts, axis, sign) {
        const a = pts[0], b = pts[1], c = pts[2], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]][axis];
        return (n * sign >= 0) ? pts : pts.slice().reverse();
    }
    const PF = (pts, col, o) => PP(orient(pts, 1, 1), col, o);          // Fläche, die nach vorn (+y) zeigt
    const PU = (pts, col, o) => PP(orient(pts, 2, 1), col, o);          // Fläche, die nach oben (+z) zeigt
    // Vorderseite (Normale +y): Viereck +x unten → -x unten → -x oben → +x oben (vom Betrachter aus ist +x rechts)
    const frontQuad = (x0, x1, z0, z1, y) => [[x1, y, z0], [x0, y, z0], [x0, y, z1], [x1, y, z1]];
    // Fläche ohne Dicke auf der Vorderseite eines Teils (Fugen, Griffe, Scheiben)
    const decalFront = (x0, x1, z0, z1, y, col, o) => PP(frontQuad(x0, x1, z0, z1, y), col, o);
    // Viereck mit Normale nach außen (aus Punkten a,b,c,d und einem Innenpunkt)
    function outQuad(a, b, c, d, inner, col, o) {
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const m = [(a[0] + b[0] + c[0] + d[0]) / 4 - inner[0], (a[1] + b[1] + c[1] + d[1]) / 4 - inner[1], (a[2] + b[2] + c[2] + d[2]) / 4 - inner[2]];
        return PP((n[0] * m[0] + n[1] * m[1] + n[2] * m[2]) >= 0 ? [a, b, c, d] : [d, c, b, a], col, o);
    }
    // Scheibe/Ring in der Ebene xz (senkrecht) mit Tiefe: Mantel als Vierecke (nach außen sichtbar), Vorderseite zeigt nach +y
    function xzDisc(P, cx, cz, rx, rz, y0, y1, n, col, front) {
        const ring = i => { const a = i / n * Math.PI * 2; return [cx + Math.cos(a) * rx, cz - Math.sin(a) * rz]; };
        for (let i = 0; i < n; i++) { const a = ring(i), b = ring((i + 1) % n); P.add(outQuad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [cx, (y0 + y1) / 2, cz], col)); }
        if (front) P.add(PP(ringPts(cx, y1, cz, rx, rz, 'xz', n), front));
    }
    // Rechteck mit runden Ecken als Vieleck (für Wannen, Teppiche …)
    function rrect(W, D, r, n) {
        r = pmin(r, W / 2, D / 2); const out = [], cs = [[W / 2 - r, -D / 2 + r, -90], [W / 2 - r, D / 2 - r, 0], [-W / 2 + r, D / 2 - r, 90], [-W / 2 + r, -D / 2 + r, 180]];
        cs.forEach(q => { for (let i = 0; i <= n; i++) { const a = (q[2] + i / n * 90) * DEG; out.push([q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r]); } });
        return out;
    }

    // ---- Sofa, Sessel, Bank --------------------------------------------
    function sofaLike(c, o) {
        const W = c.W, D = c.D, H = c.H, P = collector(), base = c.col, frame = shade(base, 0.86), cush = shade(base, 1.1), cushB = shade(base, 1.03), leg = [58, 52, 48];
        const aw = o.arms ? clamp(W * 0.085, 8, 17) : 0, bt = clamp(D * 0.26, 12, 22), legH = c.lod >= 2 ? 7 : 4, seatZ = clamp(H * 0.48, 30, 46), cz = 12;
        const armTop = o.lowBack ? seatZ + 10 : clamp(H * 0.74, seatZ + 12, 66), hBack = o.lowBack ? seatZ + 26 : H;
        if (c.lod >= 2) [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(q => { const x = q[0] * (W / 2 - 4.5), y = q[1] * (D / 2 - 4.5); P.add(PB(x - 2.4, x + 2.4, y - 2.4, y + 2.4, 0, legH, leg)); });
        P.add(PB(-W / 2 + aw, W / 2 - aw, -D / 2 + bt, D / 2, legH, seatZ, frame));                                  // Unterbau (Sitzrahmen)
        P.add(PB(-W / 2 + aw, W / 2 - aw, -D / 2, -D / 2 + bt, legH, hBack, shade(frame, 1.04)));                    // Lehne
        if (aw) { P.add(PB(-W / 2, -W / 2 + aw, -D / 2, D / 2, legH, armTop, shade(frame, 1.06))); P.add(PB(W / 2 - aw, W / 2, -D / 2, D / 2, legH, armTop, shade(frame, 1.06))); }
        const iw = W - 2 * aw, n = c.lod >= 2 ? (o.single ? 1 : pmax(1, Math.round(iw / 62))) : 1;
        for (let i = 0; i < n; i++) {
            const x0 = -W / 2 + aw + i * iw / n + 0.5, x1 = -W / 2 + aw + (i + 1) * iw / n - 0.5;
            P.add(PB(x0, x1, -D / 2 + bt, D / 2 - 0.5, seatZ, seatZ + cz, cush));                                       // Sitzkissen
            if (c.lod >= 2) P.add(PB(x0, x1, -D / 2 + bt, -D / 2 + bt + 11, seatZ + cz, hBack - 5, cushB));            // Rückenkissen
        }
        return P;
    }
    M('sofa', c => sofaLike(c, { arms: true }));
    M('sessel', c => sofaLike(c, { arms: true, single: true }));
    M('bank', c => sofaLike(c, { arms: false, lowBack: true }));

    // ---- Ecksofa (L-Form). Maße: Seite A = Breite, Seite B = Länge (Tiefe), Sitztiefe je Seite (legA, legB), Ecke rechts/links ----
    function lDims(W, D, el) {
        const tA = clamp(pickN(el && el.legA, 95), 55, pmax(56, D - 35)), tB = clamp(pickN(el && el.legB, 95), 55, pmax(56, W - 35));
        return { tA: tA, tB: tB, s: (el && el.corner === 'left') ? -1 : 1 };
    }
    // Grundriss des Ecksofas (cm, um die Mitte); s = -1 spiegelt
    function lOutline(W, D, tA, tB, s) {
        const p = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [W / 2 - tB, D / 2], [W / 2 - tB, -D / 2 + tA], [-W / 2, -D / 2 + tA]];
        return s < 0 ? p.map(q => [-q[0], q[1]]).reverse() : p;
    }
    const L_TYPES = { ecksofa: 1, treppe_ecke: 1 };
    const STAIR_TYPES = { treppe: 1, treppe_ecke: 1 };                                  // 3.9: im 3D-Boden-Bild nicht als 2D-Symbol zeichnen
    // 3.5.1: Greifpunkt (cm, um die Mitte) eines L-förmigen Objekts = Mitte des Eckblocks – liegt sicher IM Körper.
    //   Die Mitte des Rechtecks liegt bei der L-Form in der freien Aussparung: Klick/Kontextmenü in 3D gingen dort ins Leere.
    function lAnchor(type, W, D, el) {
        if (type === 'treppe_ecke') { const b = clamp(pickN(el && el.legA, 95), 60, pmax(61, pmin(W, D) - 30)), s = (el && el.corner === 'left') ? -1 : 1; return [s * (W / 2 - b / 2), -D / 2 + b / 2]; }
        const L = lDims(W, D, el); return [L.s * (W / 2 - L.tB / 2), -D / 2 + L.tA / 2];
    }
    function lOutlineOf(type, W, D, el) {                                                  // Umriss (cm) eines L-förmigen Objekts
        if (type === 'treppe_ecke') { const b = clamp(pickN(el && el.legA, 95), 60, pmax(61, pmin(W, D) - 30)); return lOutline(W, D, b, b, (el && el.corner === 'left') ? -1 : 1); }
        const L = lDims(W, D, el); return lOutline(W, D, L.tA, L.tB, L.s);
    }
    M('ecksofa', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), el = c.el || {}, L = lDims(W, D, el), s = L.s, tA = L.tA, tB = L.tB;
        const base = c.col, frame = shade(base, 0.86), cush = shade(base, 1.1), cushB = shade(base, 1.03), leg = [58, 52, 48];
        const aw = 14, bt = 20, legH = c.lod >= 2 ? 7 : 4, seatZ = 44, cz = 12, armTop = 64;
        const X = (a, b) => s > 0 ? [a, b] : [-b, -a];
        const bx = (a, b, y0, y1, z0, z1, col) => { const r = X(a, b); return PB(r[0], r[1], y0, y1, z0, z1, col); };
        const X0 = -W / 2, X1 = W / 2, Y0 = -D / 2, Y1 = D / 2;
        if (c.lod >= 2) [[X0 + 5, Y0 + 5], [X1 - 5, Y0 + 5], [X1 - 5, Y1 - 5], [X1 - tB + 5, Y1 - 5], [X1 - tB + 5, Y0 + tA - 5], [X0 + 5, Y0 + tA - 5]].forEach(q => { const r = X(q[0] - 2.4, q[0] + 2.4); P.add(PB(r[0], r[1], q[1] - 2.4, q[1] + 2.4, 0, legH, leg)); });
        const inner = [[X0 + aw, Y0 + bt], [X1 - bt, Y0 + bt], [X1 - bt, Y1 - aw], [X1 - tB, Y1 - aw], [X1 - tB, Y0 + tA], [X0 + aw, Y0 + tA]].map(q => s > 0 ? q : [-q[0], q[1]]);
        P.add(PR(inner, legH, seatZ, frame));                                                                           // Sitzrahmen (L)
        P.add(bx(X0 + aw, X1, Y0, Y0 + bt, legH, H, shade(frame, 1.04)));                                              // Lehne A (lange Seite)
        P.add(bx(X1 - bt, X1, Y0 + bt, Y1, legH, H, shade(frame, 1.04)));                                              // Lehne B (kurze Seite)
        P.add(bx(X0, X0 + aw, Y0, Y0 + tA, legH, armTop, shade(frame, 1.06)));                                         // Armlehne Ende A
        P.add(bx(X1 - tB, X1 - bt, Y1 - aw, Y1, legH, armTop, shade(frame, 1.06)));                                    // Armlehne Ende B
        const cellsA = pmax(1, c.lod >= 2 ? Math.round((X1 - tB - (X0 + aw)) / 62) : 1), cellsB = pmax(1, c.lod >= 2 ? Math.round((Y1 - aw - (Y0 + tA)) / 62) : 1);
        for (let i = 0; i < cellsA; i++) { const a = X0 + aw + i * (X1 - tB - X0 - aw) / cellsA + 0.5, b = X0 + aw + (i + 1) * (X1 - tB - X0 - aw) / cellsA - 0.5; P.add(bx(a, b, Y0 + bt, Y0 + tA, seatZ, seatZ + cz, cush)); }
        P.add(bx(X1 - tB + 0.5, X1 - bt - 0.5, Y0 + bt, Y0 + tA, seatZ, seatZ + cz, cush));                           // Ecksitz
        for (let j = 0; j < cellsB; j++) { const a = Y0 + tA + j * (Y1 - aw - Y0 - tA) / cellsB + 0.5, b = Y0 + tA + (j + 1) * (Y1 - aw - Y0 - tA) / cellsB - 0.5; P.add(bx(X1 - tB + 0.5, X1 - bt - 0.5, a, b, seatZ, seatZ + cz, cush)); }
        if (c.lod >= 2) {                                                                                               // Rückenkissen entlang beider Lehnen
            const lenA = (X1 - bt - 11) - (X0 + aw), nA = pmax(1, Math.round(lenA / 62));
            for (let i = 0; i < nA; i++) P.add(bx(X0 + aw + i * lenA / nA + 0.5, X0 + aw + (i + 1) * lenA / nA - 0.5, Y0 + bt, Y0 + bt + 11, seatZ + cz, H - 5, cushB));
            const lenB = (Y1 - aw) - (Y0 + bt), nB = pmax(1, Math.round(lenB / 62));
            for (let j = 0; j < nB; j++) P.add(bx(X1 - bt - 11, X1 - bt, Y0 + bt + j * lenB / nB + 0.5, Y0 + bt + (j + 1) * lenB / nB - 0.5, seatZ + cz, H - 5, cushB));
        }
        return P;
    });

    // ---- Stühle ------------------------------------------------------------
    M('stuhl', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), leg = shade(c.col, 0.78), seat = shade(c.col, 1.05);
        const sz = clamp(H * 0.5, 38, 48), tt = 3.5, lg = clamp(W * 0.09, 2.4, 3.6), fx = W / 2 - lg / 2 - 0.8, fy = D / 2 - lg / 2 - 0.8;
        [-1, 1].forEach(q => { P.add(PB(q * fx - lg / 2, q * fx + lg / 2, fy - lg / 2, fy + lg / 2, 0, sz - tt, leg)); P.add(PB(q * fx - lg / 2, q * fx + lg / 2, -fy - lg / 2, -fy + lg / 2, 0, sz - tt, leg)); });
        P.add(PB(-W / 2, W / 2, -D / 2, D / 2, sz - tt, sz, seat));                                                      // Sitz
        [-1, 1].forEach(q => P.add(PB(q * fx - lg / 2, q * fx + lg / 2, -fy - lg / 2, -fy + lg / 2, sz, H, leg)));       // Pfosten der Lehne
        const bx0 = -fx + lg / 2, bx1 = fx - lg / 2, bz = sz + (H - sz) * 0.32;
        P.add(PB(bx0, bx1, -fy - 0.9, -fy + 0.9, H - 7, H - 0.5, leg));                                                   // obere Leiste
        if (c.lod >= 2) { P.add(PB(bx0, bx1, -fy - 0.7, -fy + 0.7, bz, bz + 5, leg)); const n = 3, w = (bx1 - bx0) / n; for (let i = 0; i < n; i++) P.add(PB(bx0 + (i + 0.5) * w - 1.1, bx0 + (i + 0.5) * w + 1.1, -fy - 0.7, -fy + 0.7, bz + 5, H - 7, shade(leg, 1.05))); }
        else P.add(PB(bx0, bx1, -fy - 0.7, -fy + 0.7, bz, H - 7, shade(leg, 1.05)));
        return P;
    });
    M('buerostuhl', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), blk = [52, 52, 58], seat = shade(c.col, 1.0), r = pmin(W, D) / 2;
        const sz = clamp(H * 0.48, 40, 50);
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.3, x = Math.cos(a) * r * 0.9, y = Math.sin(a) * r * 0.9; P.add(PL([[0, 0, 6], [x, y, 6]], 3.2, blk)); if (c.lod >= 2) P.add(PC(x, y, 2.2, 2.2, 0, 5, [30, 30, 34], { seg: 8 })); }
        P.add(PC(0, 0, 2.8, 2.8, 8, sz - 4, METAL, { seg: 10 }));
        P.add(PC(0, 0, r * 0.88, r * 0.88, sz - 4, sz, seat, { seg: c.lod >= 2 ? 20 : 12, rt: 1.0 }));
        const back = PB(-r * 0.7, r * 0.7, -r * 0.88, -r * 0.88 + 6, sz + 6, H, shade(c.col, 0.92)); P.add(back);
        if (c.lod >= 2) { [-1, 1].forEach(q => P.add(PB(q * r * 0.82 - 1.6, q * r * 0.82 + 1.6, -r * 0.2, r * 0.4, sz + 18, sz + 21, blk))); }
        return P;
    });
    M('barhocker', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), r = pmin(W, D) / 2, wood = shade(c.col, 0.82);
        for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4, x = Math.cos(a) * r * 0.62, y = Math.sin(a) * r * 0.62; P.add(PC(x, y, 1.2, 1.2, 0, H - 5, wood, { seg: 8 })); }
        if (c.lod >= 2) P.add(PL(ringPts(0, 0, H * 0.3, r * 0.62, r * 0.62, 'xy', 18), 1.3, wood, { close: true }));
        P.add(PC(0, 0, r, r, H - 5, H, shade(c.col, 1.05), { seg: c.lod >= 2 ? 22 : 12 }));
        return P;
    });

    // ---- Tische (vier Beine) -----------------------------------------
    function tableRect(c, o) {
        const W = c.W, D = c.D, H = c.H, P = collector(), top = shade(c.col, 1.05), legC = shade(c.col, 0.8), apr = shade(c.col, 0.9);
        const tt = o.tt || 3.5, lg = o.lg || clamp(pmin(W, D) * 0.09, 3.6, 7), inn = o.inset !== undefined ? o.inset : 2.5, fx = W / 2 - inn - lg / 2, fy = D / 2 - inn - lg / 2;
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(q => P.add(PB(q[0] * fx - lg / 2, q[0] * fx + lg / 2, q[1] * fy - lg / 2, q[1] * fy + lg / 2, 0, H - tt, legC)));
        if (c.lod >= 2 && !o.noApron) {
            const ah = o.apron || 7;
            P.add(PB(-fx + lg / 2, fx - lg / 2, -fy - 0.9, -fy + 0.9, H - tt - ah, H - tt, apr)); P.add(PB(-fx + lg / 2, fx - lg / 2, fy - 0.9, fy + 0.9, H - tt - ah, H - tt, apr));
            P.add(PB(-fx - 0.9, -fx + 0.9, -fy + lg / 2, fy - lg / 2, H - tt - ah, H - tt, apr)); P.add(PB(fx - 0.9, fx + 0.9, -fy + lg / 2, fy - lg / 2, H - tt - ah, H - tt, apr));
            if (o.shelf) P.add(PB(-fx + lg / 2, fx - lg / 2, -fy + lg / 2, fy - lg / 2, H * 0.28, H * 0.28 + 2.2, top));
        }
        P.add(PB(-W / 2, W / 2, -D / 2, D / 2, H - tt, H, top));
        return P;
    }
    M('tisch', c => tableRect(c, {}));
    M('esstisch', c => tableRect(c, { tt: 4, lg: clamp(pmin(c.W, c.D) * 0.1, 5, 8), inset: 4 }));
    M('couchtisch', c => tableRect(c, { tt: 3, lg: 3.6, shelf: true, apron: 5 }));
    M('rundtisch', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), top = shade(c.col, 1.05), legC = shade(c.col, 0.8), rx = W / 2, ry = D / 2, tt = 3.5;
        for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4, x = Math.cos(a) * rx * 0.62, y = Math.sin(a) * ry * 0.62; P.add(PB(x - 2.4, x + 2.4, y - 2.4, y + 2.4, 0, H - tt, legC)); }
        P.add(PC(0, 0, rx, ry, H - tt, H, top, { seg: c.lod >= 2 ? 26 : 14 }));
        return P;
    });
    M('schreibtisch', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), top = shade(c.col, 1.05), legC = shade(c.col, 0.8), body = shade(c.col, 0.92), tt = 3.5, ped = clamp(W * 0.28, 34, 48);
        [[-1, -1], [-1, 1]].forEach(q => P.add(PB(-W / 2 + 3 + 0, -W / 2 + 7, q[1] * (D / 2 - 5) - 2, q[1] * (D / 2 - 5) + 2, 0, H - tt, legC)));
        const pb = P.add(PB(W / 2 - 3 - ped, W / 2 - 3, -D / 2 + 3, D / 2 - 3, 0, H - tt, body));                          // Schubladenblock
        if (c.lod >= 2) { const y = D / 2 - 3 + 0.05, n = 3, dh = (H - tt - 4) / n; for (let i = 0; i < n; i++) { const z0 = 2 + i * dh; P.add(decalFront(W / 2 - 3 - ped + 1.5, W / 2 - 4.5, z0 + 0.8, z0 + dh - 0.8, y, shade(body, 1.08), { host: pb, stroke: 'rgba(0,0,0,0.35)' })); P.add(decalFront(W / 2 - 3 - ped / 2 - 5, W / 2 - 3 - ped / 2 + 5, z0 + dh * 0.5 - 0.6, z0 + dh * 0.5 + 0.6, y + 0.05, METAL, { host: pb })); } }
        P.add(PB(-W / 2, W / 2, -D / 2, D / 2, H - tt, H, top));
        return P;
    });
    M('lowboard', c => cabinet(c, { doors: pmax(2, Math.round(c.W / 55)), legs: true, plinth: 11, topT: 2.5 }));

    // ---- Treppe: Stufen steigen zur Rückseite (oben in der Zeichnung) -------------
    M('treppe', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), n = clamp(Math.round(H / 18), 3, 24), rise = H / n, run = D / n, col = c.col;
        for (let i = 0; i < n; i++) { const y1 = D / 2 - i * run; P.add(PB(-W / 2, W / 2, y1 - run, y1, 0, (i + 1) * rise, shade(col, i % 2 ? 0.96 : 1.0), { ft: i % 2 ? 0.97 : 1.04 })); }
        if (c.lod >= 2) {                                                                                                   // Geländer an der linken Seite
            const xx = -W / 2 + 1.8, hh = 88;
            for (let i = 1; i < n; i += pmax(1, Math.round(n / 5))) { const y = D / 2 - (i + 0.5) * run; P.add(PB(xx - 1.2, xx + 1.2, y - 1.2, y + 1.2, (i + 1) * rise, (i + 1) * rise + hh, [70, 62, 56], { last: true })); }
            P.add(PL([[xx, D / 2 - 0.5 * run, rise + hh], [xx, -D / 2 + 0.5 * run, n * rise + hh]], 2.6, [96, 84, 72], { last: true }));
        }
        return P;
    });

    // ---- Schränke (Korpus, Sockel/Füße, Platte, Türen/Schubladen mit Griffen) -----------
    function cabinet(c, o) {
        const W = c.W, D = c.D, H = c.H, P = collector(), base = c.col, body = shade(base, 0.95), topC = o.topCol ? o.topCol : shade(base, 1.1), frontC = shade(base, 1.04);
        const plinth = o.plinth !== undefined ? o.plinth : 5, topT = o.topT || 2.2;
        if (o.legs) { if (c.lod >= 1) [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(q => { const x = q[0] * (W / 2 - 4), y = q[1] * (D / 2 - 4); P.add(PB(x - 1.8, x + 1.8, y - 1.8, y + 1.8, 0, plinth, [54, 48, 44])); }); }
        else P.add(PB(-W / 2 + 1, W / 2 - 1, -D / 2 + 1, D / 2 - 3.5, 0, plinth, shade(base, 0.55)));
        const bd = P.add(PB(-W / 2, W / 2, -D / 2, D / 2, plinth, H - topT, body));
        P.add(PB(-W / 2 - 0.4, W / 2 + 0.4, -D / 2 - 0.2, D / 2 + 0.9, H - topT, H, topC));
        if (c.lod >= 2) {
            const y = D / 2 + 0.05, z0 = plinth + 1.5, z1 = H - topT - 1.5, seam = 'rgba(0,0,0,0.45)';
            if (o.drawers) { const n = o.drawers, dh = (z1 - z0) / n; for (let i = 0; i < n; i++) { const a = z0 + i * dh; P.add(decalFront(-W / 2 + 1.2, W / 2 - 1.2, a + 0.5, a + dh - 0.5, y, frontC, { host: bd, stroke: seam })); P.add(decalFront(-pmin(7, W * 0.12), pmin(7, W * 0.12), a + dh / 2 - 0.5, a + dh / 2 + 0.5, y + 0.06, METAL, { host: bd })); } }
            else if (o.doors) {
                const n = o.doors, dw = (W - 2.4) / n;
                for (let i = 0; i < n; i++) {
                    const x0 = -W / 2 + 1.2 + i * dw + 0.25, x1 = x0 + dw - 0.5;
                    if (o.glass) { P.add(decalFront(x0 + 2, x1 - 2, z0 + 2, z1 - 2, y, [168, 200, 224], { host: bd, raw: true, a: 0.38, stroke: 'rgba(255,255,255,0.5)' })); }
                    else P.add(decalFront(x0, x1, z0, z1, y, frontC, { host: bd, stroke: seam }));
                    const hx = i % 2 ? x0 + 3 : x1 - 3, hh = o.tall ? 14 : 8, hz = o.tall ? (z0 + z1) / 2 : z1 - hh - 2;
                    P.add(decalFront(hx - 0.5, hx + 0.5, hz - (o.tall ? hh / 2 : 0), hz + (o.tall ? hh / 2 : hh), y + 0.06, METAL, { host: bd }));
                }
            }
        }
        if (o.after) o.after(P, bd, c);
        return P;
    }
    M('schrank', c => cabinet(c, { doors: pmax(2, Math.round(c.W / 48)), tall: true }));
    M('kleiderschrank', c => cabinet(c, { doors: pmax(2, Math.round(c.W / 50)), tall: true, plinth: 4, topT: 4 }));
    M('aktenschrank', c => cabinet(c, { drawers: 4, plinth: 3, topT: 1.2, topCol: shade(c.col, 1.02) }));
    M('schuhschrank', c => cabinet(c, { doors: 2, tall: true, plinth: 6 }));
    M('kommode', c => cabinet(c, { drawers: 3, legs: true, plinth: 9 }));
    M('sideboard', c => cabinet(c, { doors: pmax(2, Math.round(c.W / 50)), legs: true, plinth: 9 }));
    M('nachttisch', c => cabinet(c, { drawers: 1, legs: true, plinth: 8, topT: 2 }));
    M('vitrine', c => cabinet(c, { doors: pmax(1, Math.round(c.W / 45)), glass: true, tall: true, plinth: 6 }));
    M('kuechenmodul', c => cabinet(c, { doors: pmax(1, Math.round(c.W / 45)), plinth: 9, topT: 3.5, topCol: [86, 88, 94], tall: false }));
    M('kuecheninsel', c => cabinet(c, { doors: pmax(2, Math.round(c.W / 50)), plinth: 9, topT: 4, topCol: [86, 88, 94] }));
    M('spuele', c => cabinet(c, { doors: pmax(1, Math.round(c.W / 45)), plinth: 9, topT: 3.5, topCol: [86, 88, 94], after: (P, bd, cc) => {
        const W = cc.W, D = cc.D, H = cc.H, z = H + 0.06;
        P.add(PU([[-W * 0.32, -D * 0.3, z], [W * 0.32, -D * 0.3, z], [W * 0.32, D * 0.3, z], [-W * 0.32, D * 0.3, z]], [168, 174, 184], { host: bd, stroke: 'rgba(255,255,255,0.5)' }));
        if (cc.lod >= 2) { P.add(PU([[-W * 0.28, -D * 0.25, z + 0.04], [W * 0.28, -D * 0.25, z + 0.04], [W * 0.28, D * 0.25, z + 0.04], [-W * 0.28, D * 0.25, z + 0.04]], [120, 126, 138], { host: bd })); P.add(PL([[0, -D * 0.38, H], [0, -D * 0.38, H + 16], [0, -D * 0.2, H + 16]], 1.6, METAL)); }
    } }));
    M('regal', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), wood = shade(c.col, 0.92), th = 2.2, n = clamp(Math.round(H / 38), 2, 6);
        P.add(PB(-W / 2, -W / 2 + th, -D / 2, D / 2, 0, H, wood)); P.add(PB(W / 2 - th, W / 2, -D / 2, D / 2, 0, H, wood));
        P.add(PB(-W / 2 + th, W / 2 - th, -D / 2, -D / 2 + 1.2, 0, H, shade(wood, 0.8)));
        for (let i = 0; i <= n; i++) { const z = i * (H - th) / n; P.add(PB(-W / 2 + th, W / 2 - th, -D / 2 + 1.2, D / 2, z, z + th, shade(c.col, 1.06))); }
        if (c.lod >= 2) {
            const cols = [[176, 74, 62], [70, 104, 150], [204, 170, 80], [86, 130, 96], [140, 88, 130], [210, 200, 186]];
            for (let i = 1; i < n; i += 2) { const z0 = i * (H - th) / n + th; let x = -W / 2 + th + 2; for (let b = 0; b < 8 && x < W / 2 - th - 8; b++) { const bw = 2 + ((b * 7 + i * 3) % 4), bh = (H - th) / n - th - 6 - ((b + i) % 3) * 3; P.add(PB(x, x + bw, -D / 2 + 3, D / 2 - 4, z0, z0 + pmax(8, bh), cols[(b + i) % cols.length])); x += bw + 0.6; } }
        }
        return P;
    });

    // ---- Betten ----------------------------------------------------------------
    function bedLike(c, o) {
        const W = c.W, D = c.D, H = c.H, P = collector(), frameC = shade(c.col, 0.7), matC = [236, 236, 240], blan = shade(c.col, 1.0), pil = [248, 248, 252];
        const legH = 9, fz = 24, mz = fz + 18;
        if (c.lod >= 2) [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(q => { const x = q[0] * (W / 2 - 4), y = q[1] * (D / 2 - 4); P.add(PB(x - 2.5, x + 2.5, y - 2.5, y + 2.5, 0, legH, [60, 52, 46])); });
        P.add(PB(-W / 2, W / 2, -D / 2 + 6, D / 2, legH, fz, frameC));
        P.add(PB(-W / 2, W / 2, -D / 2, -D / 2 + 6, 0, clamp(H * 1.7, 70, 110), shade(frameC, 1.1)));                      // Kopfteil
        P.add(PB(-W / 2 + 2, W / 2 - 2, -D / 2 + 6, D / 2 - 2, fz, mz, matC));                                           // Matratze
        const pn = o.pillows || 1, pw = (W - 8) / pn;
        for (let i = 0; i < pn; i++) P.add(PB(-W / 2 + 4 + i * pw + 1, -W / 2 + 4 + (i + 1) * pw - 1, -D / 2 + 8, -D / 2 + 8 + 30, mz, mz + 9, pil));
        if (c.lod >= 2 || true) P.add(PB(-W / 2 + 1.5, W / 2 - 1.5, -D / 2 + 42, D / 2 - 1, mz, mz + 3, blan));         // Decke
        return P;
    }
    M('bett', c => bedLike(c, { pillows: c.W > 120 ? 2 : 1 }));
    M('einzelbett', c => bedLike(c, { pillows: 1 }));
    M('kinderbett', c => bedLike(c, { pillows: 1 }));
    M('teppich', c => {
        const W = c.W, D = c.D, P = collector(), b = P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, 1.6, shade(c.col, 0.92)));
        if (c.lod >= 2) { const m = pmin(W, D) * 0.08, z = 1.65; P.add(PU([[-W / 2 + m, D / 2 - m, z], [W / 2 - m, D / 2 - m, z], [W / 2 - m, -D / 2 + m, z], [-W / 2 + m, -D / 2 + m, z]], shade(c.col, 1.12), { host: b })); }
        return P;
    });
    // ---- Bad ------------------------------------------------------------
    M('badewanne', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = [244, 246, 250], out = rrect(W, D, pmin(14, D * 0.3), 4), inn = rrect(W - 8, D - 8, pmin(10, D * 0.25), 4);
        const body = P.add(PR(out, 0, H, col));
        P.add(PU(inn.map(q => [q[0], q[1], H + 0.05]), [138, 190, 214], { host: body }));
        if (c.lod >= 2) { P.add(PC(0, -D / 2 + 3, 1.8, 1.8, H, H + 6, METAL, { seg: 8, host: body })); }
        return P;
    });
    M('toilette', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = [244, 246, 250];
        P.add(PB(-W / 2 + 2, W / 2 - 2, -D / 2, -D / 2 + 16, 0, H + 18, col));                                           // Spülkasten
        P.add(PC(0, D / 2 - D * 0.36, W * 0.46, D * 0.36, 0, H, col, { seg: c.lod >= 2 ? 20 : 12 }));
        return P;
    });
    M('waschbecken', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = [244, 246, 250], body = P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, H, col));
        P.add(PU(rrect(W - 10, D - 10, 8, 4).map(q => [q[0], q[1], H + 0.05]), [196, 206, 218], { host: body }));
        return P;
    });
    M('dusche', c => {
        const W = c.W, D = c.D, P = collector(), tray = P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, 6, [236, 238, 242]));
        if (c.lod >= 2) { const hh = 190, f = [168, 200, 224]; P.add(PP([[-W / 2, D / 2, 0], [-W / 2, D / 2, hh], [W / 2, D / 2, hh], [W / 2, D / 2, 0]].reverse(), f, { raw: true, a: 0.18, two: true, stroke: 'rgba(255,255,255,0.4)', last: true })); P.add(PL([[W / 2 - 6, -D / 2 + 4, 120], [W / 2 - 6, -D / 2 + 4, 190], [W / 2 - 22, -D / 2 + 4, 190]], 1.6, METAL)); }
        return P;
    });

    // ---- Lautsprecher: Gehäuse mit runden Tieftöner/Hochtöner auf der Vorderseite --------
    function driver(P, host, cx, cz, r, y, c1, c2) {
        P.add(PP(ringPts(cx, y, cz, r, r, 'xz', 18), c1, { host: host }));
        P.add(PP(ringPts(cx, y + 0.06, cz, r * 0.78, r * 0.78, 'xz', 18), c2, { host: host }));
        P.add(PP(ringPts(cx, y + 0.12, cz, r * 0.3, r * 0.3, 'xz', 12), shade(c1, 0.8), { host: host }));
    }
    M('lautsprecher', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), cab = shade(c.col, 0.6), y = D / 2 + 0.05, foot = c.lod >= 2 ? 3 : 0;
        const bd = P.add(PB(-W / 2, W / 2, -D / 2, D / 2, foot, H, cab));
        if (foot) [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(q => { const x = q[0] * (W / 2 - 3), yy = q[1] * (D / 2 - 3); P.add(PB(x - 1.6, x + 1.6, yy - 1.6, yy + 1.6, 0, foot, DARK)); });
        const rw = pmin(W * 0.36, H * 0.22), rt = pmin(W * 0.15, H * 0.08);
        driver(P, bd, 0, foot + (H - foot) * 0.36, rw, y, [34, 34, 38], [82, 84, 92]);
        driver(P, bd, 0, foot + (H - foot) * 0.8, rt, y, [34, 34, 38], [150, 156, 168]);
        if (c.lod >= 2) P.add(PP(ringPts(W * 0.34, y, foot + (H - foot) * 0.95, 0.9, 0.9, 'xz', 8), c.lit ? [90, 235, 150] : [70, 74, 80], { host: bd }));      // Betriebsanzeige
        return P;
    });
    M('smartspeaker', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), r = pmin(W, D) / 2, fab = shade(c.col, 0.7);
        const bd = P.add(PC(0, 0, r, r, 0, H * 0.9, fab, { seg: c.lod >= 2 ? 24 : 14, rt: 0.96 }));
        P.add(PC(0, 0, r * 0.96, r * 0.96, H * 0.9, H, shade(c.col, 1.12), { seg: c.lod >= 2 ? 24 : 14, rt: 0.9 }));
        P.add(PP(ringPts(0, 0, H + 0.05, r * 0.8, r * 0.8, 'xy', 24), c.lit ? [70, 210, 235] : [60, 64, 72], { host: bd }));
        if (c.lod >= 2) P.add(PP(ringPts(0, 0, H + 0.1, r * 0.55, r * 0.55, 'xy', 20), shade(c.col, 1.0), { host: bd }));
        return P;
    });

    // ---- Lampen ----------------------------------------------------------
    const flameCol = lit => lit ? [255, 226, 122] : [236, 230, 214];
    M('lampe_kronleuchter', c => {
        const R = pmin(c.W, c.D) / 2 * 0.92, H = c.H, P = collector(), lit = c.lit, dk = [128, 100, 58], n = R >= 40 ? 8 : 6;
        P.add(PC(0, 0, 5.5, 5.5, H - 3, H, dk, { seg: 14 }));
        P.add(PC(0, 0, 0.9, 0.9, H * 0.58, H - 3, BRASS, { seg: 8 }));
        P.add(PC(0, 0, 2.6, 2.6, H * 0.43, H * 0.58, BRASS, { seg: 12 }));
        P.add(PC(0, 0, 6, 6, H * 0.40, H * 0.43, BRASS, { seg: 16 }));
        P.add(PC(0, 0, 1.2, 1.2, H * 0.16, H * 0.40, BRASS, { seg: 10, rt: 3.6 }));
        for (let i = 0; i < n; i++) {
            const a = i / n * Math.PI * 2 + 0.2, ca = Math.cos(a), sa = Math.sin(a), pt = (r, z) => [ca * r, sa * r, z];
            P.add(PL([pt(6, H * 0.40), pt(R * 0.5, H * 0.26), pt(R * 0.9, H * 0.28), pt(R, H * 0.38)], 1.5, BRASS));
            P.add(PC(ca * R, sa * R, 1.8, 1.8, H * 0.38, H * 0.42, BRASS, { seg: 10, rt: 1.5 }));
            P.add(PC(ca * R, sa * R, 1.1, 1.1, H * 0.42, H * 0.57, CREAM, { seg: 8 }));
            P.add(PC(ca * R, sa * R, 0.9, 0.9, H * 0.57, H * 0.63, flameCol(lit), { seg: 8, rt: 0.2 }));
            if (lit) P.add(PG(ca * R, sa * R, H * 0.6, 12, [255, 214, 100], 0.55));
        }
        if (c.lod >= 2) {
            P.add(PL(ringPts(0, 0, H * 0.20, R * 0.6, R * 0.6, 'xy', 22), 1.0, BRASS, { close: true }));
            for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), r0 = R * 0.6; P.add(PP([[ca * r0, sa * r0, H * 0.2], [ca * (r0 + 1.4), sa * (r0 + 1.4), H * 0.2 - 4], [ca * r0, sa * r0, H * 0.2 - 9], [ca * (r0 - 1.4), sa * (r0 - 1.4), H * 0.2 - 4]], [226, 238, 255], { two: true, a: 0.85 })); }
        }
        return P;
    });
    M('lampe_pendel', c => {
        const R = pmin(c.W, c.D) / 2, H = c.H, P = collector(), lit = c.lit;
        P.add(PC(0, 0, 1.2, 1.2, H * 0.62, H, DARK, { seg: 8 }));
        P.add(PC(0, 0, R, R, 0, H * 0.6, lit ? [255, 226, 122] : shade(c.col, 0.9), { seg: c.lod >= 2 ? 22 : 12, rt: 0.2 }));
        if (lit) P.add(PG(0, 0, 0, R * 1.5, [255, 214, 100], 0.5));
        return P;
    });
    M('lampe_decke', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), lit = c.lit, b = P.add(PC(0, 0, W / 2, D / 2, 0, H, shade(c.col, 0.8), { seg: c.lod >= 2 ? 26 : 14 }));
        P.add(PP(ringPts(0, 0, H + 0.05, W * 0.4, D * 0.4, 'xy', 24), lit ? [255, 232, 150] : [240, 236, 224], { host: b }));
        if (lit) P.add(PG(0, 0, H, W * 0.9, [255, 214, 100], 0.4));
        return P;
    });
    function shadeLamp(c, o) {
        const W = c.W, D = c.D, H = c.H, P = collector(), lit = c.lit, r = pmin(W, D) / 2, sh = o.sh || H * 0.3;
        P.add(PC(0, 0, r * o.base, r * o.base, 0, 2.2, DARK, { seg: 14 }));
        P.add(PC(0, 0, 0.9, 0.9, 2.2, H - sh, METAL, { seg: 8 }));
        P.add(PC(0, 0, r, r, H - sh, H, lit ? [255, 226, 122] : shade(c.col, 0.92), { seg: c.lod >= 2 ? 20 : 12, rt: o.rt }));
        if (lit) P.add(PG(0, 0, H - sh * 0.5, r * 2.2, [255, 214, 100], 0.55));
        return P;
    }
    M('lampe_steh', c => shadeLamp(c, { base: 0.62, rt: 0.68, sh: 30 }));
    M('lampe_tisch', c => shadeLamp(c, { base: 0.42, rt: 0.72, sh: c.H * 0.5 }));
    M('lampe_nachttisch', c => shadeLamp(c, { base: 0.42, rt: 0.72, sh: c.H * 0.5 }));
    M('lampe_schreibtisch', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), lit = c.lit, r = pmin(W, D) / 2;
        P.add(PC(0, 0, r * 0.5, r * 0.5, 0, 2.4, DARK, { seg: 12 }));
        P.add(PL([[0, 0, 2.4], [-r * 0.4, 0, H * 0.55], [r * 0.5, 0, H * 0.8]], 1.4, METAL));
        P.add(PC(r * 0.5, 0, r * 0.42, r * 0.42, H * 0.72, H * 0.86, lit ? [255, 226, 122] : shade(c.col, 0.9), { seg: 14, rt: 1.5 }));
        if (lit) P.add(PG(r * 0.5, 0, H * 0.75, r * 2.4, [255, 214, 100], 0.5));
        return P;
    });

    // ---- Design: Bilderrahmen, Spiegel, Wanduhr, Pflanze, Vase ---------------------
    function seedOf(el, id) { const s = String((el && el.id) || id || '0'); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
    M('bilderrahmen', c => {
        const W = c.W, H = c.H, D = pmax(2.5, c.D), P = collector(), el = c.el || {}, bd = clamp(pmin(W, H) * 0.055, 1.6, 4.5), mat = clamp(pmin(W, H) * 0.06, 1.4, 7);
        const fc = shade(c.col, 1.0), y = D / 2;
        P.add(PB(-W / 2, W / 2, -D / 2, D / 2, H - bd, H, fc)); P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, bd, fc));
        P.add(PB(-W / 2, -W / 2 + bd, -D / 2, D / 2, bd, H - bd, shade(fc, 0.94))); P.add(PB(W / 2 - bd, W / 2, -D / 2, D / 2, bd, H - bd, shade(fc, 0.94)));
        const back = P.add(PB(-W / 2 + bd, W / 2 - bd, -D / 2, D / 2 - 0.9, bd, H - bd, [58, 50, 44]));
        P.add(decalFront(-W / 2 + bd, W / 2 - bd, bd, H - bd, y - 0.8, PAPER, { host: back }));
        const ix0 = -W / 2 + bd + mat, ix1 = W / 2 - bd - mat, iz0 = bd + mat, iz1 = H - bd - mat;
        if (ix1 - ix0 > 1 && iz1 - iz0 > 1) {
            const key = el.img ? 'u:' + imgKeyOf(el) : 'p:' + (seedOf(el, c.id) % 4);
            const tex = el.img ? getTex(key, el.img) : getTex(key, () => paintingCanvas(seedOf(el, c.id)));
            P.add(PT([[ix1, y - 0.6, iz1], [ix0, y - 0.6, iz1], [ix0, y - 0.6, iz0], [ix1, y - 0.6, iz0]], key, { host: back, tex: tex, ar: (ix1 - ix0) / (iz1 - iz0), mode: el.imgFit || 'cover' }));
            if (c.lod >= 2) P.add(PP([[ix1, y - 0.5, iz1], [ix0 + (ix1 - ix0) * 0.55, y - 0.5, iz1], [ix1, y - 0.5, iz0 + (iz1 - iz0) * 0.45]].reverse(), [255, 255, 255], { host: back, raw: true, a: 0.09 }));      // Glanz
        }
        return P;
    });
    M('spiegel', c => {
        const W = c.W, H = c.H, D = pmax(2.5, c.D), P = collector(), bd = clamp(pmin(W, H) * 0.045, 1.4, 4), fc = shade(c.col, 1.0), y = D / 2;
        P.add(PB(-W / 2, W / 2, -D / 2, D / 2, H - bd, H, fc)); P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, bd, fc));
        P.add(PB(-W / 2, -W / 2 + bd, -D / 2, D / 2, bd, H - bd, shade(fc, 0.94))); P.add(PB(W / 2 - bd, W / 2, -D / 2, D / 2, bd, H - bd, shade(fc, 0.94)));
        const back = P.add(PB(-W / 2 + bd, W / 2 - bd, -D / 2, D / 2 - 0.8, bd, H - bd, [70, 74, 82]));
        const x0 = -W / 2 + bd, x1 = W / 2 - bd, z0 = bd, z1 = H - bd, sy = y - 0.5;
        P.add(decalFront(x0, x1, z0, z1, sy, [190, 212, 228], { host: back, raw: true, a: 0.96 }));
        if (c.lod >= 2) {
            const w = x1 - x0, h = z1 - z0, g = sy + 0.05;
            P.add(PF([[x1 - w * 0.08, g, z1], [x1 - w * 0.34, g, z1], [x1 - w * 0.9, g, z0], [x1 - w * 0.64, g, z0]], [255, 255, 255], { host: back, raw: true, a: 0.3 }));
            P.add(PF([[x1 - w * 0.4, g, z1], [x1 - w * 0.5, g, z1], [x1 - w * 1.0, g, z0 + h * 0.06], [x1 - w * 1.0, g, z0]], [255, 255, 255], { host: back, raw: true, a: 0.15 }));
        }
        return P;
    });
    M('wanduhr', c => {
        const W = c.W, D = pmax(3, c.D), P = collector(), r = W / 2, y0 = -D / 2, y1 = D / 2, n = c.lod >= 2 ? 28 : 16;
        xzDisc(P, 0, r, r, r, y0, y1, n, shade(c.col, 0.9), shade(c.col, 1.0));
        const face = P.add(PP(ringPts(0, y1 + 0.06, r, r * 0.86, r * 0.86, 'xz', n), PAPER)), g = y1 + 0.12;
        // Bildschirm-y zeigt nach unten: vom Betrachter aus ist +x rechts. Winkel th gemessen im Uhrzeigersinn von 12 Uhr.
        const pt = (th, rad, side) => [Math.sin(th) * rad + Math.cos(th) * (side || 0), g, r + Math.cos(th) * rad - Math.sin(th) * (side || 0)];
        if (c.lod >= 2) {
            for (let i = 0; i < 12; i++) { const th = i / 12 * Math.PI * 2, w = i % 3 ? 0.45 : 0.8, r0 = r * (i % 3 ? 0.72 : 0.66), r1 = r * 0.8; P.add(PF([pt(th, r0, -w), pt(th, r0, w), pt(th, r1, w), pt(th, r1, -w)], DARK, { host: face })); }
            const hand = (th, len, w) => P.add(PF([pt(th, -r * 0.08, -w), pt(th, -r * 0.08, w), pt(th, len, w * 0.35), pt(th, len, -w * 0.35)], DARK, { host: face }));
            hand(Math.PI * 2 * (10 + 10 / 60) / 12, r * 0.46, 0.9); hand(Math.PI * 2 * 10 / 60, r * 0.68, 0.6);
            P.add(PF(ringPts(0, g + 0.02, r, 0.9, 0.9, 'xz', 10), [196, 70, 60], { host: face }));
        }
        return P;
    });
    // Pflanze (Zimmerpflanze, Gartenpflanze): Topf, Erde, Stängel und Blätter als Vierecke
    function plantModel(c) {
        const W = c.W, D = c.D, H = c.H, P = collector(), r = pmin(W, D) / 2, seed = seedOf(c.el, c.id), pot = H * 0.26;
        P.add(PC(0, 0, r * 0.62, r * 0.62, 0, pot, [186, 100, 66], { seg: c.lod >= 2 ? 18 : 10, rt: 1.25 }));
        P.add(PC(0, 0, r * 0.74, r * 0.74, pot, pot + 1.6, [160, 86, 56], { seg: c.lod >= 2 ? 18 : 10 }));
        P.add(PC(0, 0, r * 0.7, r * 0.7, pot + 1.6, pot + 2.2, [70, 52, 40], { seg: 12 }));
        const stem = [[0, 0, pot + 2], [0, 0, H * 0.58]]; P.add(PL(stem, 1.4, [90, 118, 70]));
        const nl = c.lod >= 2 ? 13 : 7, greens = [[84, 150, 84], [104, 168, 92], [68, 130, 78], [122, 178, 98]];
        for (let i = 0; i < nl; i++) {
            const t = i / nl, a = (seed % 7) + i * 2.399 + t * 0.6, ca = Math.cos(a), sa = Math.sin(a), tier = t, zb = pot + 2 + (H * 0.5) * (0.35 + tier * 0.65), len = r * (1.0 - tier * 0.45) * 1.15 + 4, up = 4 + tier * (H * 0.22), wd = 3 + (1 - tier) * 4;
            const p = (rr, z, o) => [ca * rr + (-sa) * (o || 0), sa * rr + ca * (o || 0), z];
            const b = p(1.5, zb), tip = p(len, zb + up), m1 = p(len * 0.5, zb + up * 0.45 + 2, wd), m2 = p(len * 0.5, zb + up * 0.45 + 2, -wd);
            P.add(PP([b, m1, tip, m2], greens[i % greens.length], { two: true }));
        }
        return P;
    }
    M('zimmerpflanze', plantModel); M('pflanze', plantModel);
    M('vase', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), r = pmin(W, D) / 2, col = shade(c.col, 1.0), sg = c.lod >= 2 ? 20 : 12;
        P.add(PC(0, 0, r * 0.5, r * 0.5, 0, H * 0.3, col, { seg: sg, rt: 1.7 }));
        P.add(PC(0, 0, r * 0.85, r * 0.85, H * 0.3, H * 0.62, col, { seg: sg, rt: 0.55 }));
        P.add(PC(0, 0, r * 0.47, r * 0.47, H * 0.62, H * 0.9, shade(col, 0.96), { seg: sg, rt: 1.1 }));
        P.add(PC(0, 0, r * 0.52, r * 0.52, H * 0.9, H, shade(col, 1.08), { seg: sg }));
        if (c.lod >= 2) for (let i = 0; i < 3; i++) { const a = i * 2.1, ca = Math.cos(a), sa = Math.sin(a); P.add(PL([[0, 0, H * 0.95], [ca * r * 0.7, sa * r * 0.7, H * 1.25 + i * 4], [ca * r * 1.2, sa * r * 1.2, H * 1.5 + i * 6]], 0.9, [110, 88, 62])); }
        return P;
    });


    // ==================================================================
    // 3.5: Weitere Modelle – Möbel (Garderobe, Kamin, Klavier), Küche, Haushalt & Klima, Unterhaltung & Büro, Installation,
    //   Lampen, Smart-Device-Container, Garten. Überarbeitet: Toilette, Waschbecken, Pendelleuchte, Treppe (+ nach unten),
    //   neu: Treppe mit Ecke (L-Form, Viertelpodest, Wende links/rechts, nach oben oder nach unten).
    //   Farben: Geräte zeigen ihre echte Farbe (Weiß, Edelstahl, Schwarz). Hat jemand eine eigene Farbe gewählt, gilt diese.
    // ------------------------------------------------------------------
    const WHITE = [238, 240, 244], STEEL = [196, 200, 208], INOX = [206, 210, 216], GLASS = [22, 24, 30], BLK = [34, 34, 38], WOOD = [176, 141, 106], COPPER = [190, 120, 80];
    function isCustomCol(c) {
        const e = c.el || {}; if (!e.color) return false;
        const d = (typeof global.roomObjectDef === 'function') ? global.roomObjectDef(c.type) : null;
        return !d || String(d.color || '').toLowerCase() !== String(e.color).toLowerCase();
    }
    const colOf = (c, dflt) => isCustomCol(c) ? c.col : dflt;
    const sideQuad = (x, y0, y1, z0, z1, sign, col, o) => PP(orient([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], 0, sign), col, o);
    const topQuad = (x0, x1, y0, y1, z, col, o) => PU([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], col, o);
    const ringF = (cx, y, cz, r, col, o, n) => PP(ringPts(cx, y, cz, r, r, 'xz', n || 18), col, o);
    const ringU = (cx, cy, z, rx, ry, col, o, n) => PP(ringPts(cx, cy, z, rx, ry, 'xy', n || 18), col, o);
    const LED_ON = [90, 235, 150], LED_OFF = [70, 74, 80];
    // Bild für eingeschaltete Bildschirme (Fernseher, Monitor)
    function screenCanvas(seed) {
        const w = 320, h = 180, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const x = cv.getContext('2d'), pal = [['#1d3b7a', '#3f86c9', '#f2b25c', '#173055'], ['#2a1846', '#7a4fb5', '#f07fa8', '#1d1233'], ['#0f3d3a', '#2f9e8f', '#f4d27a', '#0b2a28']][seed % 3];
        const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, pal[0]); g.addColorStop(0.62, pal[1]); g.addColorStop(1, pal[3]); x.fillStyle = g; x.fillRect(0, 0, w, h);
        const s = x.createRadialGradient(w * 0.68, h * 0.42, 4, w * 0.68, h * 0.42, 70); s.addColorStop(0, pal[2]); s.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = s; x.fillRect(0, 0, w, h);
        x.fillStyle = pal[3]; x.beginPath(); x.moveTo(0, h * 0.78); x.quadraticCurveTo(w * 0.3, h * 0.6, w * 0.55, h * 0.74); x.quadraticCurveTo(w * 0.8, h * 0.86, w, h * 0.7); x.lineTo(w, h); x.lineTo(0, h); x.closePath(); x.fill();
        x.fillStyle = 'rgba(255,255,255,0.85)'; x.fillRect(w * 0.06, h * 0.08, w * 0.16, 6); x.fillStyle = 'rgba(255,255,255,0.5)'; x.fillRect(w * 0.06, h * 0.08 + 10, w * 0.1, 4);
        return cv;
    }
    // Bildschirm auf der Vorderseite (y) eines Teils: aus = dunkles Glas mit Spiegelung, an = Bild
    function screenFace(P, host, x0, x1, z0, z1, y, lit, seed) {
        if (lit) { const key = 'scr:' + (seed % 3), tex = getTex(key, () => screenCanvas(seed)); P.add(PT([[x1, y, z1], [x0, y, z1], [x0, y, z0], [x1, y, z0]], key, { host: host, tex: tex })); }
        else {
            P.add(decalFront(x0, x1, z0, z1, y, [18, 20, 26], { host: host, raw: true, a: 1 }));
            const w = x1 - x0, h = z1 - z0;
            P.add(PF([[x1 - w * 0.1, y + 0.02, z1], [x1 - w * 0.32, y + 0.02, z1], [x1 - w * 0.62, y + 0.02, z0], [x1 - w * 0.4, y + 0.02, z0]], [255, 255, 255], { host: host, raw: true, a: 0.07 }));
            if (h > 0) { /* Glanz */ }
        }
    }
    // ---- Möbel ------------------------------------------------------------
    M('garderobe', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), wood = colOf(c, WOOD), dark = shade(wood, 0.82), bh = clamp(H * 0.23, 36, 48), pt = 2.5;
        const bench = P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, bh, wood));                                      // Sitzbank mit Schuhfach
        if (c.lod >= 2) {
            P.add(decalFront(-W / 2 + 3, W / 2 - 3, 4, bh - 8, D / 2 + 0.05, shade(wood, 0.45), { host: bench }));
            const n = pmax(2, Math.round(W / 28));
            for (let i = 0; i < n; i++) { const x = -W / 2 + 6 + (i + 0.5) * (W - 12) / n; P.add(decalFront(x - 5, x + 5, 5, 11, D / 2 + 0.1, [[60, 50, 44], [120, 60, 50], [40, 60, 90]][i % 3], { host: bench })); }
        }
        P.add(PB(-W / 2, W / 2, -D / 2, -D / 2 + pt, bh, H - 4, dark));                                         // Rückwand
        P.add(PB(-W / 2, W / 2, -D / 2, -D / 2 + D * 0.85, H - 4, H, wood));                                     // Hutablage
        const hz = H - 34, nh = pmax(2, Math.round(W / 24));
        for (let i = 0; i < nh; i++) { const x = -W / 2 + (i + 0.5) * W / nh; P.add(PB(x - 1, x + 1, -D / 2 + pt, -D / 2 + pt + 5, hz, hz + 3, METAL)); }
        if (c.lod >= 2) {
            const cols = [[70, 90, 120], [150, 70, 60], [90, 110, 80]], nc = pmin(3, nh);
            for (let i = 0; i < nc; i++) { const x = -W / 2 + (i * 2 + 0.5) * W / nh; if (x > W / 2 - 8) break; const cw = pmin(24, W / nh * 0.9); P.add(PB(x - cw / 2, x + cw / 2, -D / 2 + pt, -D / 2 + pt + 9, bh + 22, hz, cols[i % 3])); }
        }
        return P;
    });
    M('kamin', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), st = colOf(c, [206, 198, 188]);
        P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, 5, shade(st, 0.78)));                                         // Sockel (Funkenschutz)
        const body = P.add(PB(-W / 2 + 4, W / 2 - 4, -D / 2, D / 2 - 8, 5, H - 7, st));
        P.add(PB(-W / 2, W / 2, -D / 2, D / 2 - 5, H - 7, H, shade(st, 1.08)));                                 // Sims
        const y = D / 2 - 8 + 0.05, ox = pmin(W * 0.32, 40), oz0 = 11, oz1 = pmin(H * 0.62, H - 18);
        P.add(decalFront(-ox - 3, ox + 3, oz0 - 3, oz1 + 3, y, shade(st, 0.7), { host: body }));
        P.add(decalFront(-ox, ox, oz0, oz1, y + 0.05, [26, 20, 18], { host: body, raw: true, a: 1 }));        // Brennraum
        if (c.lod >= 2) {
            P.add(decalFront(-ox * 0.75, ox * 0.75, oz0, oz0 + (oz1 - oz0) * 0.4, y + 0.1, [120, 44, 18], { host: body, raw: true, a: 0.55 }));
            P.add(decalFront(-ox * 0.6, ox * 0.2, oz0 + 1, oz0 + 5, y + 0.15, [92, 62, 44], { host: body }));     // Holzscheite
            P.add(decalFront(-ox * 0.1, ox * 0.65, oz0 + 3, oz0 + 7, y + 0.18, [110, 74, 50], { host: body }));
            const f = (x, w, h, col, a, d) => P.add(PF([[x + w, y + d, oz0 + 5], [x - w, y + d, oz0 + 5], [x, y + d, oz0 + 5 + h]], col, { host: body, raw: true, a: a }));
            f(-ox * 0.25, 6, (oz1 - oz0) * 0.55, [255, 128, 40], 0.9, 0.22); f(ox * 0.2, 5, (oz1 - oz0) * 0.45, [255, 150, 50], 0.9, 0.24); f(0, 3.5, (oz1 - oz0) * 0.35, [255, 222, 120], 0.95, 0.26);
        }
        return P;
    });
    M('klavier', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), body = colOf(c, [26, 26, 30]), key = [246, 244, 236], kz0 = clamp(H * 0.55, 58, 66), kz1 = kz0 + 8;
        const dc = clamp(D * 0.58, 26, 40), cy1 = -D / 2 + dc;
        const cs = P.add(PB(-W / 2, W / 2, -D / 2, cy1, 0, H, body));                                             // Gehäuse
        [-1, 1].forEach(q => {
            const xa = q < 0 ? -W / 2 : W / 2 - 4, xb = xa + 4;
            P.add(PB(xa, xb, cy1, D / 2, kz0 - 4, kz1 + 6, body));                                                 // Backen
            P.add(PB(xa + 0.5, xb - 0.5, D / 2 - 5, D / 2 - 1, 0, kz0 - 4, body));                                  // Beine
        });
        P.add(PB(-W / 2 + 4, W / 2 - 4, cy1, D / 2, kz0, kz1 - 2, body));                                          // Spieltisch
        P.add(PB(-W / 2 + 4, W / 2 - 4, cy1, cy1 + 7, kz1 - 2, kz1 + 5, body));                                    // Tastenklappe (offen)
        const kb = P.add(PB(-W / 2 + 4, W / 2 - 4, cy1 + 7, D / 2 - 0.4, kz1 - 2, kz1, key));                       // weiße Tasten
        if (c.lod >= 2) {
            const x0 = -W / 2 + 4, kw = W - 8, nW = pmax(14, Math.round(kw / 2.35)), ww = kw / nW, yb = cy1 + 7, yf = D / 2 - 0.4, yk = yb + (yf - yb) * 0.6;
            for (let i = 0; i < nW - 1; i++) { const m = i % 7; if (m === 2 || m === 6) continue; const xx = x0 + (i + 1) * ww; P.add(topQuad(xx - ww * 0.3, xx + ww * 0.3, yb, yk, kz1 + 0.06, [22, 22, 24], { host: kb })); }
            P.add(decalFront(-W * 0.36, W * 0.36, kz1 + 9, kz1 + 26, cy1 + 0.05, shade(body, 1.5), { host: cs }));   // Notenpult
            P.add(decalFront(-W * 0.12, -0.5, kz1 + 10, kz1 + 25, cy1 + 0.1, PAPER, { host: cs })); P.add(decalFront(0.5, W * 0.12, kz1 + 10, kz1 + 25, cy1 + 0.1, PAPER, { host: cs }));
            [-6, 0, 6].forEach(x => P.add(PB(x - 1.6, x + 1.6, cy1, cy1 + 7, 2, 3.4, BRASS)));                       // Pedale
            P.add(PF([[W / 2 - 6, cy1 + 0.15, H - 4], [W / 2 - 22, cy1 + 0.15, H - 4], [-W / 2 + 30, cy1 + 0.15, kz1 + 30], [-W / 2 + 46, cy1 + 0.15, kz1 + 30]], [255, 255, 255], { host: cs, raw: true, a: 0.06 }));
        }
        return P;
    });
    // ---- Küche ----------------------------------------------------------------
    function fridge(c, o) {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, o.col || INOX), dcol = shade(col, 1.05), fd = 3.2;
        const bd = P.add(PB(-W / 2, W / 2, -D / 2, D / 2 - fd, 0, H, shade(col, 0.92)));
        P.add(decalFront(-W / 2 + 1, W / 2 - 1, 0, 3.5, D / 2 - fd + 0.05, [40, 40, 44], { host: bd }));          // Sockelblende
        const splits = o.splits || [], zs = [4].concat(splits.map(f => H * f)).concat([H - 0.6]), hx = W / 2 - 5;
        for (let i = 0; i < zs.length - 1; i++) {
            const z0 = zs[i] + (i ? 0.5 : 0), z1 = zs[i + 1] - 0.5, dr = P.add(PB(-W / 2 + 0.4, W / 2 - 0.4, D / 2 - fd, D / 2, z0, z1, dcol));
            if (o.drawers) P.add(PB(-W * 0.3, W * 0.3, D / 2, D / 2 + 2.4, z1 - 5, z1 - 3.4, METAL));
            else { const top = i === zs.length - 2, a = top ? z0 + 4 : z1 - 4 - pmin(40, (z1 - z0) * 0.5), b = top ? z0 + 4 + pmin(40, (z1 - z0) * 0.5) : z1 - 4; P.add(PB(hx - 1, hx + 1, D / 2, D / 2 + 2.6, a, b, METAL)); }
            if (c.lod >= 2 && i === zs.length - 2 && o.display) P.add(decalFront(-W / 2 + 5, -W / 2 + 17, z1 - 12, z1 - 6, D / 2 + 0.05, c.lit ? [80, 200, 255] : [36, 38, 44], { host: dr, raw: true, a: 1 }));
        }
        return P;
    }
    M('kuehlschrank', c => fridge(c, { splits: [0.38], display: true }));
    M('gefrierschrank', c => fridge(c, { splits: [0.36, 0.68], drawers: true, col: WHITE, display: true }));
    M('herd', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, INOX), lit = c.lit, tt = 3.5;
        const bd = P.add(PB(-W / 2, W / 2, -D / 2, D / 2 - 1, 0, H - tt, col));
        const top = P.add(PB(-W / 2, W / 2, -D / 2, D / 2, H - tt, H, GLASS));                                      // Glaskeramik
        const yF = D / 2 - 1 + 0.05, dz0 = 12, dz1 = H - tt - 16;
        P.add(decalFront(-W / 2 + 2, W / 2 - 2, 2, dz0 - 2, yF, shade(col, 0.82), { host: bd, stroke: 'rgba(0,0,0,0.35)' }));   // Schublade
        P.add(decalFront(-W / 2 + 2, W / 2 - 2, dz0, dz1, yF, [36, 36, 40], { host: bd }));                       // Backofentür
        P.add(decalFront(-W / 2 + 8, W / 2 - 8, dz0 + 5, dz1 - 7, yF + 0.05, lit ? [255, 150, 60] : [12, 12, 16], { host: bd, raw: true, a: lit ? 0.85 : 1 }));
        P.add(decalFront(-W / 2 + 2, W / 2 - 2, dz1 + 4, H - tt - 1, yF, [44, 44, 50], { host: bd }));             // Bedienblende
        if (c.lod >= 2) for (let i = 0; i < 5; i++) { const x = -W / 2 + 7 + i * (W - 14) / 4; P.add(ringF(i === 2 ? 0 : x, yF + 0.08, (dz1 + H - tt) / 2 + 1.5, 1.6, i === 2 ? (lit ? [255, 160, 80] : [80, 84, 92]) : [190, 194, 200], { host: bd }, 12)); }
        P.add(PB(-W * 0.36, W * 0.36, D / 2, D / 2 + 2.6, dz1 - 3.4, dz1 - 1.8, METAL));                         // Griff
        const z = H + 0.05, rr = pmin(W, D) * 0.15;
        [[-W * 0.24, -D * 0.2, 1], [W * 0.24, -D * 0.2, 0.8], [-W * 0.24, D * 0.2, 0.8], [W * 0.24, D * 0.2, 1]].forEach((b, i) => {
            P.add(ringU(b[0], b[1], z, rr * b[2], rr * b[2], [70, 70, 76], { host: top }, 20));
            P.add(ringU(b[0], b[1], z + 0.04, rr * b[2] * 0.82, rr * b[2] * 0.82, lit && i % 2 === 0 ? [230, 70, 40] : [30, 30, 34], { host: top, raw: !!(lit && i % 2 === 0), a: 1 }, 20));
            if (lit && i % 2 === 0) P.add(PG(b[0], b[1], z, rr * 1.4, [255, 90, 40], 0.45));
        });
        if (lit) P.add(PG(0, D / 2, (dz0 + dz1) / 2, W * 0.3, [255, 150, 60], 0.35));
        return P;
    });
    M('backofen', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, INOX), lit = c.lit, yF = D / 2 + 0.05;
        const bd = P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, H, [40, 40, 46]));
        P.add(decalFront(-W / 2 + 0.6, W / 2 - 0.6, H - 10, H - 0.6, yF, col, { host: bd }));                     // Blende
        P.add(decalFront(-W * 0.12, W * 0.12, H - 8, H - 3, yF + 0.05, lit ? [255, 170, 80] : [20, 22, 26], { host: bd, raw: true, a: 1 }));
        P.add(decalFront(-W / 2 + 0.6, W / 2 - 0.6, 0.6, H - 10.6, yF, [30, 30, 34], { host: bd }));
        P.add(decalFront(-W / 2 + 7, W / 2 - 7, 6, H - 20, yF + 0.05, lit ? [255, 150, 60] : [10, 10, 14], { host: bd, raw: true, a: lit ? 0.85 : 1 }));
        P.add(PB(-W * 0.38, W * 0.38, D / 2, D / 2 + 2.6, H - 15, H - 13.4, METAL));
        if (lit) P.add(PG(0, D / 2, H * 0.4, W * 0.35, [255, 150, 60], 0.35));
        return P;
    });
    M('mikrowelle', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, INOX), lit = c.lit, yF = D / 2 + 0.05;
        const bd = P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, H, col));
        const px = W / 2 - W * 0.28;                                                                               // Bedienfeld rechts (vom Betrachter aus: +x)
        P.add(decalFront(-W / 2 + 1.5, px - 1, 1.5, H - 1.5, yF, [28, 28, 32], { host: bd }));
        P.add(decalFront(-W / 2 + 5, px - 5, 5, H - 5, yF + 0.05, lit ? [255, 214, 120] : [12, 12, 16], { host: bd, raw: true, a: lit ? 0.8 : 1 }));
        P.add(decalFront(px + 2, W / 2 - 2.5, H - 8, H - 4, yF, lit ? [90, 200, 255] : [20, 22, 26], { host: bd, raw: true, a: 1 }));
        if (c.lod >= 2) for (let j = 0; j < 3; j++) P.add(decalFront(px + 3, W / 2 - 3, H - 12 - j * 4, H - 10 - j * 4, yF, [60, 62, 68], { host: bd }));
        if (lit) P.add(PG(-W * 0.1, D / 2, H / 2, W * 0.25, [255, 214, 120], 0.3));
        return P;
    });
    M('geschirrspueler', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, INOX), yF = D / 2 + 0.05;
        const bd = P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, H, col));
        P.add(decalFront(-W / 2 + 0.5, W / 2 - 0.5, 0, 9, yF, [40, 40, 44], { host: bd }));
        P.add(decalFront(-W / 2 + 0.5, W / 2 - 0.5, H - 9, H - 0.5, yF, [44, 44, 50], { host: bd }));
        P.add(decalFront(-W * 0.3, W * 0.3, H - 7, H - 3, yF + 0.05, c.lit ? [90, 220, 160] : [22, 24, 28], { host: bd, raw: true, a: 1 }));
        P.add(decalFront(-W * 0.3, W * 0.3, H - 13, H - 11.5, yF, [30, 30, 34], { host: bd }));                    // Griffmulde
        return P;
    });
    M('dunstabzug', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, INOX), ch = pmin(7, H * 0.3);
        const can = P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, ch, col));
        P.add(PB(-W * 0.36, W * 0.36, -D / 2, D * 0.2, ch, ch + 5, shade(col, 0.96)));
        P.add(PB(-W * 0.17, W * 0.17, -D / 2, -D / 2 + D * 0.5, ch + 5, H, shade(col, 0.92)));                     // Kamin
        if (c.lod >= 2) for (let i = 0; i < 3; i++) P.add(ringF(-W * 0.3 + i * 4.5, D / 2 + 0.05, ch / 2, 1, [60, 64, 70], { host: can }, 10));
        if (c.lit) { P.add(PG(-W * 0.25, 0, 0, W * 0.3, [255, 232, 160], 0.4)); P.add(PG(W * 0.25, 0, 0, W * 0.3, [255, 232, 160], 0.4)); }
        return P;
    });
    M('kaffeemaschine', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, [48, 48, 54]), w2 = pmin(W, D) * 0.42, yb = -D / 2 + D * 0.5, yf = D / 2 - 1.5, hz = H * 0.7;
        P.add(PB(-w2, w2, -D / 2 + 1, yb, 0, H, col));                                                             // Turm
        const head = P.add(PB(-w2, w2, yb, yf, hz, H, shade(col, 1.08)));                                          // Brühkopf
        P.add(PB(-w2 + 0.5, w2 - 0.5, yb, yf, 0, 2.2, [70, 72, 78]));                                              // Abtropfschale
        const cy = (yb + yf) / 2;
        P.add(PC(0, cy, 2.6, 2.6, 2.2, 9.5, WHITE, { seg: 14, rt: 1.18 }));                                       // Tasse
        P.add(PB(-1.2, 1.2, cy - 1.2, cy + 1.2, hz - 2.5, hz, METAL));
        P.add(decalFront(-w2 + 1.5, w2 - 1.5, hz + 2, H - 2, yf + 0.05, c.lit ? [120, 210, 255] : [26, 28, 32], { host: head, raw: true, a: 1 }));
        if (c.lod >= 2) P.add(PU(ringPts(0, -D / 2 + 1 + (yb + D / 2 - 1) / 2, H + 0.05, w2 * 0.6, (yb + D / 2 - 1) * 0.35, 'xy', 14), shade(col, 1.25), { host: 0 }));
        return P;
    });
    M('wasserkocher', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, [222, 224, 230]), r = pmin(W, D) / 2 * 0.8;
        P.add(PC(0, 0, r, r, 0, 2.2, BLK, { seg: 20 }));
        const bd = P.add(PC(0, 0, r * 0.86, r * 0.86, 2.2, H - 3, col, { seg: 20, rt: 0.82 }));
        P.add(PC(0, 0, r * 0.68, r * 0.68, H - 3, H, shade(col, 0.88), { seg: 18, rt: 0.6 }));
        P.add(PL([[0, -r * 0.82, 6], [0, -r * 0.82 - 5, 8], [0, -r * 0.7 - 5, H - 5], [0, -r * 0.6, H - 2.5]], 2.2, BLK));
        P.add(PP([[-1.6, r * 0.7, H - 4], [1.6, r * 0.7, H - 4], [0, r * 0.7 + 4, H - 2.5]], shade(col, 0.95), { two: true }));
        if (c.lit) P.add(PG(0, 0, 2, r * 1.6, [90, 170, 255], 0.5));
        return P;
    });
    // ---- Haushalt & Klima --------------------------------------------------------
    function washer(c, dryer) {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), lit = c.lit, yF = D / 2 + 0.05;
        const bd = P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, H, col));
        P.add(decalFront(-W / 2 + 0.5, W / 2 - 0.5, H - 13, H - 0.6, yF, shade(col, 0.94), { host: bd, stroke: 'rgba(0,0,0,0.25)' }));
        P.add(decalFront(-W / 2 + 3, -W / 2 + 3 + W * 0.3, H - 11, H - 3, yF + 0.05, shade(col, 0.86), { host: bd, stroke: 'rgba(0,0,0,0.3)' }));   // Waschmittelfach (links vom Betrachter)
        P.add(decalFront(-W * 0.12, W * 0.12, H - 10, H - 5, yF + 0.05, lit ? [90, 200, 255] : [26, 28, 34], { host: bd, raw: true, a: 1 }));
        P.add(ringF(W / 2 - 8, yF + 0.05, H - 7, 3.2, [200, 202, 208], { host: bd }, 14));
        const r = pmin(W * 0.34, (H - 16) * 0.38), cz = (H - 13) * 0.5 + 1;
        P.add(ringF(0, yF + 0.05, cz, r, [176, 180, 188], { host: bd }, 26));
        P.add(ringF(0, yF + 0.1, cz, r * 0.8, lit ? (dryer ? [150, 120, 200] : [90, 150, 210]) : [40, 46, 56], { host: bd, raw: true, a: 1 }, 26));
        if (c.lod >= 2) {
            P.add(ringF(0, yF + 0.15, cz, r * 0.56, lit ? [200, 225, 250] : [70, 78, 90], { host: bd, raw: true, a: 0.6 }, 22));
            P.add(PF([[r * 0.4, yF + 0.2, cz + r * 0.55], [r * 0.1, yF + 0.2, cz + r * 0.62], [-r * 0.5, yF + 0.2, cz - r * 0.3], [-r * 0.3, yF + 0.2, cz - r * 0.45]], [255, 255, 255], { host: bd, raw: true, a: 0.12 }));
        }
        P.add(decalFront(-W / 2 + 0.5, W / 2 - 0.5, 0, 4, yF, shade(col, 0.82), { host: bd }));
        return P;
    }
    M('waschmaschine', c => washer(c, false));
    M('trockner', c => washer(c, true));
    M('saugroboter', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, [46, 48, 54]), r = pmin(W, D) / 2;
        const bd = P.add(PC(0, 0, r, r, 0, H - 2.5, col, { seg: 26 }));
        P.add(ringU(0, 0, H - 2.5 + 0.05, r * 0.86, r * 0.86, shade(col, 1.5), { host: bd }, 26));
        P.add(PC(0, -r * 0.3, r * 0.22, r * 0.22, H - 2.5, H, [28, 28, 32], { seg: 14 }));                      // Laserturm
        P.add(ringU(0, r * 0.55, H - 2.5 + 0.1, 1.2, 1.2, c.lit ? LED_ON : LED_OFF, { host: bd, raw: true, a: 1 }, 10));
        if (c.lit) P.add(PG(0, r * 0.55, H, 6, LED_ON, 0.6));
        return P;
    });
    M('luftreiniger', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), r = pmin(W, D) / 2 * 0.92;
        P.add(PC(0, 0, r, r, 0, H * 0.58, [196, 200, 206], { seg: 24 }));                                         // Ansauggitter
        P.add(PC(0, 0, r, r, H * 0.58, H - 4, col, { seg: 24 }));
        const top = P.add(PC(0, 0, r, r, H - 4, H, [70, 74, 82], { seg: 24 }));
        P.add(ringU(0, 0, H + 0.05, r * 0.5, r * 0.5, [44, 46, 52], { host: top }, 20));
        P.add(ringU(0, r * 0.75, H + 0.1, 1.4, 1.4, c.lit ? [90, 200, 255] : LED_OFF, { host: top, raw: true, a: 1 }, 10));
        if (c.lit) P.add(PG(0, 0, H, r, [120, 200, 255], 0.35));
        return P;
    });
    M('luftentfeuchter', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), yF = D / 2 + 0.05;
        const bd = P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, H, col));
        P.add(topQuad(-W / 2 + 3, W / 2 - 3, -D / 2 + 3, D / 2 - 6, H + 0.05, [70, 74, 82], { host: bd }));
        P.add(decalFront(-W / 2 + 2, W / 2 - 2, 3, H * 0.42, yF, [180, 206, 230], { host: bd, raw: true, a: 0.55, stroke: 'rgba(0,0,0,0.25)' }));   // Wassertank
        P.add(decalFront(-W * 0.2, W * 0.2, H - 8, H - 3, yF, c.lit ? LED_ON : [30, 32, 36], { host: bd, raw: true, a: 1 }));
        return P;
    });
    M('ventilator', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), r = pmin(W, D) / 2, R = pmin(r * 0.95, H * 0.24), hc = H - R - 1;
        P.add(PC(0, 0, r * 0.62, r * 0.62, 0, 2.5, shade(col, 0.9), { seg: 20 }));
        P.add(PC(0, 0, 1.1, 1.1, 2.5, hc - 4, METAL, { seg: 8 }));
        P.add(PC(0, -R * 0.45, 3.6, 3.6, hc - 4, hc + 4, shade(col, 0.95), { seg: 14 }));                          // Motor
        const yb = -R * 0.12, yf = R * 0.12;
        P.add(PL(ringPts(0, yb, hc, R, R, 'xz', 24), 0.7, METAL, { close: true }));
        if (c.lit) P.add(PP(ringPts(0, 0, hc, R * 0.94, R * 0.94, 'xz', 24), [190, 215, 235], { two: true, raw: true, a: 0.35 }));
        else for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.4, pt = (rr, da) => [Math.cos(a + da) * rr, 0, hc + Math.sin(a + da) * rr]; P.add(PP([pt(2, -0.5), pt(R * 0.9, -0.28), pt(R * 0.92, 0.22), pt(2, 0.5)], [176, 206, 228], { two: true, a: 0.9 })); }
        P.add(PP(ringPts(0, yf - 0.4, hc, 2.4, 2.4, 'xz', 12), shade(col, 1.02), {}));
        P.add(PL(ringPts(0, yf, hc, R, R, 'xz', 24), 0.7, METAL, { close: true }));
        if (c.lod >= 2) for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; P.add(PL([[0, yf, hc], [Math.cos(a) * R, yf, hc + Math.sin(a) * R]], 0.35, METAL)); }
        return P;
    });
    M('klimaanlage', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), dd = pmin(D, 24), y0 = -D / 2, y1 = y0 + dd;
        const bd = P.add(PB(-W / 2, W / 2, y0, y1 - 1.5, 0, H, shade(col, 0.95)));
        const fr = P.add(PB(-W / 2 + 0.5, W / 2 - 0.5, y1 - 1.5, y1, H * 0.28, H - 0.5, col));
        P.add(decalFront(-W / 2 + 3, W / 2 - 3, 1.2, H * 0.28 - 1.2, y1 - 1.5 + 0.05, [46, 48, 54], { host: bd }));   // Luftauslass
        if (c.lod >= 2) P.add(PL([[-W / 2 + 4, y1 - 1.3, H * 0.15], [W / 2 - 4, y1 - 1.3, H * 0.15]], 0.8, [150, 154, 160], { host: bd }));
        P.add(decalFront(-W / 2 + 4, -W / 2 + 12, H * 0.5, H * 0.5 + 4, y1 + 0.05, c.lit ? [90, 200, 255] : [200, 204, 210], { host: fr, raw: true, a: 1 }));
        if (c.lit) P.add(PG(0, y1 + 6, H * 0.1, W * 0.3, [150, 210, 255], 0.25));
        return P;
    });
    M('heizkoerper', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, [242, 242, 246]), y0 = -D / 2 + 3, y1 = y0 + pmin(D - 3, 10);
        [W * 0.3, -W * 0.3].forEach(x => { P.add(PB(x - 1.5, x + 1.5, -D / 2, y0, H * 0.2, H * 0.3, METAL)); P.add(PB(x - 1.5, x + 1.5, -D / 2, y0, H * 0.7, H * 0.8, METAL)); });
        const bd = P.add(PB(-W / 2, W / 2, y0, y1, 0, H, c.lit ? [246, 222, 210] : col));
        P.add(topQuad(-W / 2 + 1, W / 2 - 1, y0 + 1, y1 - 1, H + 0.05, shade(col, 0.72), { host: bd }));
        if (c.lod >= 2) { const n = pmin(40, Math.round(W / 5)); for (let i = 1; i < n; i++) { const x = -W / 2 + i * W / n; P.add(PL([[x, y1 + 0.06, 3], [x, y1 + 0.06, H - 3]], 0.45, shade(col, 0.8), { host: bd })); } }
        P.add(PC(-W / 2 + 5, (y0 + y1) / 2, 1.6, 1.6, H, H + 5, METAL, { seg: 10 }));
        P.add(PC(-W / 2 + 5, (y0 + y1) / 2, 2.8, 2.8, H + 5, H + 11, WHITE, { seg: 14 }));                            // Thermostatkopf
        if (c.lit) P.add(PG(0, y1, H * 0.6, W * 0.4, [255, 150, 90], 0.25));
        return P;
    });
    M('heizluefter', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), yF = D / 2 + 0.05, lit = c.lit;
        const bd = P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, H, col));
        P.add(decalFront(-W / 2 + 3, W / 2 - 3, 3, H - 5, yF, lit ? [255, 120, 50] : [44, 46, 52], { host: bd, raw: !!lit, a: lit ? 0.85 : 1 }));
        if (c.lod >= 2) for (let i = 1; i < 6; i++) { const z = 3 + i * (H - 8) / 6; P.add(PL([[-W / 2 + 3, yF + 0.05, z], [W / 2 - 3, yF + 0.05, z]], 0.6, shade(col, 0.9), { host: bd })); }
        [-W * 0.2, W * 0.2].forEach(x => P.add(PC(x, -D * 0.2, 2, 2, H, H + 2.2, [60, 62, 68], { seg: 12 })));
        if (lit) P.add(PG(0, D / 2 + 3, H / 2, W * 0.5, [255, 120, 50], 0.45));
        return P;
    });
    M('boiler', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), r = pmin(W, D) / 2 * 0.94;
        for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; P.add(PC(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, 1.6, 1.6, 0, 6, METAL, { seg: 8 })); }
        P.add(PC(0, 0, r, r, 6, H - 10, col, { seg: 26 }));
        P.add(PC(0, 0, r, r, H - 10, H, shade(col, 0.96), { seg: 26, rt: 0.72 }));
        const dp = P.add(PB(-7, 7, r, r + 2.2, H * 0.55, H * 0.66, [220, 222, 228]));
        P.add(decalFront(-5, 5, H * 0.58, H * 0.63, r + 2.25, c.lit ? LED_ON : [30, 32, 36], { host: dp, raw: true, a: 1 }));
        P.add(PL([[-r * 0.3, 0, H], [-r * 0.3, 0, H + 14]], 2.4, COPPER)); P.add(PL([[r * 0.3, 0, H], [r * 0.3, 0, H + 14]], 2.4, [70, 120, 200]));
        return P;
    });
    // ---- Unterhaltung & Büro ------------------------------------------------------------
    M('fernseher', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, [30, 30, 34]), th = 3.5, pz = pmin(8, H * 0.15);
        P.add(PB(-W * 0.2, W * 0.2, -pmin(D / 2, 11), pmin(D / 2, 11) * 0.7, 0, 1.4, shade(col, 1.1)));             // Fuß
        P.add(PB(-3.5, 3.5, -th / 2 - 3, -th / 2, 1.4, pz + 8, shade(col, 1.1)));                                  // Hals (hinter dem Panel)
        const pn = P.add(PB(-W / 2, W / 2, -th / 2, th / 2, pz, H, col));                                         // Panel
        screenFace(P, pn, -W / 2 + 1, W / 2 - 1, pz + 1.2, H - 1, th / 2 + 0.05, c.lit, seedOf(c.el, c.id));
        if (c.lod >= 2) P.add(decalFront(-1.5, 1.5, pz + 0.3, pz + 0.9, th / 2 + 0.06, c.lit ? [255, 255, 255] : [200, 60, 50], { host: pn, raw: true, a: 0.9 }));
        if (c.lit) P.add(PG(0, th / 2 + 4, (pz + H) / 2, W * 0.45, [120, 170, 255], 0.22));
        return P;
    });
    M('monitor', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, [34, 34, 38]), th = 2, ys = -D * 0.15, pz = pmin(H * 0.3, 14);
        P.add(PB(-W * 0.15, W * 0.15, -D / 2 + 1, D * 0.25, 0, 1.2, shade(col, 1.1)));
        P.add(PB(-2.2, 2.2, ys - 4, ys - 1.5, 1.2, pz + H * 0.35, shade(col, 1.1)));
        const pn = P.add(PB(-W / 2, W / 2, ys - 1.5, ys - 1.5 + th, pz, H, col));
        screenFace(P, pn, -W / 2 + 0.8, W / 2 - 0.8, pz + 1.6, H - 0.8, ys - 1.5 + th + 0.05, c.lit, seedOf(c.el, c.id) + 1);
        if (c.lit) P.add(PG(0, ys + 3, (pz + H) / 2, W * 0.4, [120, 170, 255], 0.2));
        return P;
    });
    M('beamer', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), lz = H * 0.45, lr = pmin(H * 0.3, W * 0.12);
        P.add(PC(0, -D * 0.1, 1.4, 1.4, H, H + 6, METAL, { seg: 8 }));                                             // Deckenhalter
        const bd = P.add(PB(-W / 2, W / 2, -D / 2, D / 2 - 1.5, 0, H, col));
        xzDisc(P, -W * 0.22, lz, lr, lr, D / 2 - 1.5, D / 2 + 1.2, 16, [50, 52, 58], [16, 18, 24]);
        if (c.lod >= 2) { for (let i = 0; i < 4; i++) { const x = W * 0.08 + i * 3; P.add(decalFront(x, x + 1.2, H * 0.25, H * 0.75, D / 2 - 1.45, [70, 72, 80], { host: bd })); } }
        if (c.lit) { P.add(PP(ringPts(-W * 0.22, D / 2 + 1.3, lz, lr * 0.6, lr * 0.6, 'xz', 12), [220, 235, 255], { raw: true, a: 1 })); P.add(PG(-W * 0.22, D / 2 + 2, lz, W * 0.35, [200, 225, 255], 0.55)); }
        return P;
    });
    M('soundbar', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, [36, 36, 40]), dd = pmin(D, 12);
        const bd = P.add(PB(-W / 2, W / 2, -dd / 2, dd / 2, 0, H, col));
        P.add(decalFront(-W / 2 + 1.5, W / 2 - 1.5, 1, H - 1, dd / 2 + 0.05, [62, 64, 70], { host: bd, stroke: 'rgba(0,0,0,0.4)' }));
        P.add(decalFront(-1.2, 1.2, H * 0.4, H * 0.6, dd / 2 + 0.1, c.lit ? [255, 255, 255] : [40, 42, 48], { host: bd, raw: true, a: 1 }));
        return P;
    });
    M('spielkonsole', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), yF = D / 2 + 0.05;
        P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, H * 0.45, col));
        const mid = P.add(PB(-W / 2 + 1, W / 2 - 1, -D / 2 + 1, D / 2 - 1, H * 0.45, H * 0.6, [30, 30, 34]));
        P.add(PB(-W / 2, W / 2, -D / 2, D / 2, H * 0.6, H, col));
        P.add(decalFront(-W * 0.3, W * 0.1, H * 0.5, H * 0.55, D / 2 - 1 + 0.05, [10, 10, 12], { host: mid }));
        P.add(decalFront(W * 0.3, W * 0.38, H * 0.48, H * 0.57, D / 2 - 1 + 0.05, c.lit ? [80, 160, 255] : [60, 62, 68], { host: mid, raw: true, a: 1 }));
        return P;
    });
    M('pc', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, [30, 30, 34]), tw = pmin(W, 21), dd = pmin(D, 46), yF = dd / 2 + 0.05;
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(q => P.add(PB(q[0] * (tw / 2 - 2.5) - 1.2, q[0] * (tw / 2 - 2.5) + 1.2, q[1] * (dd / 2 - 3) - 1.2, q[1] * (dd / 2 - 3) + 1.2, 0, 1.5, BLK)));
        const bd = P.add(PB(-tw / 2, tw / 2, -dd / 2, dd / 2, 1.5, H, col));
        P.add(decalFront(-tw / 2 + 1.5, tw / 2 - 1.5, 3, H - 3, yF, shade(col, 1.25), { host: bd }));
        if (c.lod >= 2) for (let i = 0; i < 6; i++) P.add(PL([[-tw / 2 + 3, yF + 0.05, 6 + i * 2.2], [tw / 2 - 3, yF + 0.05, 6 + i * 2.2]], 0.5, shade(col, 0.7), { host: bd }));
        P.add(ringF(0, yF + 0.1, H - 6, 1.3, c.lit ? [90, 200, 255] : [140, 144, 150], { host: bd, raw: !!c.lit, a: 1 }, 12));
        P.add(sideQuad(tw / 2 + 0.05, -dd / 2 + 3, dd / 2 - 3, 5, H - 4, 1, c.lit ? [70, 40, 120] : [24, 26, 32], { host: bd, raw: true, a: 0.92 }));
        if (c.lit) P.add(PG(tw / 2 + 2, 0, H / 2, 18, [140, 90, 255], 0.3));
        return P;
    });
    M('drucker', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), yF = D / 2 - 6;
        const bd = P.add(PB(-W / 2, W / 2, -D / 2, yF, 0, H, col));
        P.add(topQuad(-W / 2 + 1.5, W / 2 - 1.5, -D / 2 + 1.5, yF - 8, H + 0.05, shade(col, 0.9), { host: bd, stroke: 'rgba(0,0,0,0.25)' }));   // Scannerdeckel
        P.add(topQuad(-W / 2 + 3, -W / 2 + 15, yF - 7, yF - 1.5, H + 0.05, c.lit ? [90, 200, 255] : [34, 36, 42], { host: bd, raw: true, a: 1 }));
        P.add(decalFront(-W * 0.35, W * 0.35, H * 0.35, H * 0.48, yF + 0.05, [36, 38, 44], { host: bd }));
        P.add(PB(-W * 0.33, W * 0.33, yF, D / 2, 2, 3.5, shade(col, 0.9)));                                         // Ausgabefach
        P.add(PP([[-W * 0.28, -D / 2 + 2, H], [W * 0.28, -D / 2 + 2, H], [W * 0.28, -D / 2 - 1, H + 13], [-W * 0.28, -D / 2 - 1, H + 13]], PAPER, { two: true }));
        return P;
    });
    M('router', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, [36, 36, 40]), yF = D / 2 + 0.05;
        const bd = P.add(PB(-W / 2, W / 2, -D / 2, D / 2, 0, H, col));
        for (let i = 0; i < 4; i++) { const x = -W * 0.3 + i * W * 0.12; P.add(decalFront(x - 0.6, x + 0.6, H * 0.45, H * 0.7, yF, c.lit ? (i === 0 ? [255, 255, 255] : LED_ON) : LED_OFF, { host: bd, raw: true, a: 1 })); }
        [[-W * 0.38, -0.25], [0, 0], [W * 0.38, 0.25]].forEach(a => P.add(PL([[a[0], -D / 2 + 1, H], [a[0] + a[1] * 6, -D / 2 - 1.5, H + 16]], 1.4, shade(col, 1.2))));
        return P;
    });
    // ---- Installation & Sicherheit (an der Wand: Rückseite -y liegt an der Wand) -----------------------
    const plate = (P, D, w, z0, z1, col, t) => P.add(PB(-w / 2, w / 2, -D / 2, -D / 2 + (t || 1), z0, z1, col));
    M('steckdose', c => {
        const D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), w = pmin(c.W, 8.5), h = pmin(H, 8.5), z0 = (H - h) / 2, yF = -D / 2 + 1.05;
        const pl = plate(P, D, w, z0, z0 + h, col, 1);
        P.add(ringF(0, yF, z0 + h / 2, w * 0.33, shade(col, 0.88), { host: pl }, 18));
        [-1, 1].forEach(q => P.add(ringF(q * w * 0.11, yF + 0.05, z0 + h / 2, 0.45, [40, 40, 44], { host: pl }, 8)));
        if (c.lod >= 2) P.add(ringF(w * 0.36, yF + 0.05, z0 + h - 1.2, 0.35, c.lit ? LED_ON : LED_OFF, { host: pl, raw: true, a: 1 }, 8));
        return P;
    });
    M('lichtschalter', c => {
        const D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), w = pmin(c.W, 8.5), h = pmin(H, 8.5), z0 = (H - h) / 2;
        plate(P, D, w, z0, z0 + h, col, 1);
        const rk = P.add(PB(-w * 0.32, w * 0.32, -D / 2 + 1, -D / 2 + 1.7, z0 + h * 0.18, z0 + h * 0.82, shade(col, 1.03)));
        P.add(decalFront(-0.8, 0.8, z0 + h * 0.7, z0 + h * 0.75, -D / 2 + 1.75, c.lit ? [255, 200, 90] : [170, 174, 180], { host: rk, raw: true, a: 1 }));
        return P;
    });
    M('thermostat', c => {
        const D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), w = pmin(c.W, 9), h = pmin(H, 9), z0 = (H - h) / 2;
        const pl = plate(P, D, w, z0, z0 + h, col, 1.8);
        P.add(decalFront(-w * 0.32, w * 0.32, z0 + h * 0.4, z0 + h * 0.78, -D / 2 + 1.85, c.lit ? [255, 150, 80] : [24, 26, 32], { host: pl, raw: true, a: 1 }));
        P.add(ringF(0, -D / 2 + 1.85, z0 + h * 0.2, 0.9, [170, 174, 180], { host: pl }, 10));
        return P;
    });
    M('wallbox', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), dd = pmin(D, 13), yF = -D / 2 + dd;
        const bd = P.add(PB(-W / 2, W / 2, -D / 2, yF, 0, H, col));
        P.add(decalFront(-W / 2 + 2, W / 2 - 2, H * 0.35, H - 2, yF + 0.05, [36, 38, 44], { host: bd }));
        P.add(decalFront(-W * 0.3, W * 0.3, H * 0.75, H * 0.8, yF + 0.1, c.lit ? LED_ON : [80, 84, 92], { host: bd, raw: true, a: 1 }));
        P.add(PL([[-W * 0.25, yF + 1, 2], [-W * 0.32, yF + 5, -26], [W * 0.15, yF + 7, -32], [W * 0.42, yF + 4, -12], [W * 0.38, yF + 1.5, H * 0.25]], 1.8, [30, 30, 34]));
        return P;
    });
    M('kamera', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), bw = pmin(W * 0.45, 9), y0 = -D / 2, bz0 = H * 0.15, bz1 = H * 0.8, yb = pmin(D / 2 - 3, y0 + 18);
        plate(P, D, 6, H * 0.25, H * 0.75, col, 1.5);
        P.add(PB(-1.2, 1.2, y0 + 1.5, y0 + 6, H * 0.42, H * 0.58, METAL));
        P.add(PB(-bw / 2, bw / 2, y0 + 6, yb, bz0, bz1, col));
        P.add(PB(-bw / 2 - 0.6, bw / 2 + 0.6, y0 + 6, yb + 2, bz1, H, shade(col, 1.04)));                         // Sonnendach
        xzDisc(P, 0, (bz0 + bz1) / 2, (bz1 - bz0) * 0.32, (bz1 - bz0) * 0.32, yb, yb + 0.8, 14, [40, 42, 48], [16, 20, 28]);
        P.add(PP(ringPts(bw * 0.3, yb + 0.85, bz0 + 1.2, 0.4, 0.4, 'xz', 8), c.lit ? [255, 60, 50] : LED_OFF, { raw: true, a: 1 }));
        return P;
    });
    M('bewegungsmelder', c => {
        const D = c.D, H = c.H, P = collector(), col = colOf(c, WHITE), w = pmin(c.W, 8), h = pmin(H, 9), z0 = (H - h) / 2;
        const bd = P.add(PB(-w / 2, w / 2, -D / 2, -D / 2 + 4.5, z0, z0 + h, col));
        P.add(ringF(0, -D / 2 + 4.55, z0 + h * 0.55, w * 0.36, [226, 228, 232], { host: bd }, 18));
        P.add(ringF(0, -D / 2 + 4.6, z0 + h * 0.55, w * 0.22, [210, 212, 218], { host: bd }, 14));
        P.add(ringF(0, -D / 2 + 4.6, z0 + h * 0.15, 0.4, c.lit ? [255, 70, 60] : LED_OFF, { host: bd, raw: true, a: 1 }, 8));
        return P;
    });
    M('rauchmelder', c => {
        const H = c.H, P = collector(), col = colOf(c, WHITE), r = pmin(c.W, c.D) / 2, rr = pmin(r, 6);
        P.add(PC(0, 0, rr, rr, 0, H * 0.55, col, { seg: 22 }));
        const t = P.add(PC(0, 0, rr * 0.92, rr * 0.92, H * 0.55, H, shade(col, 0.97), { seg: 22, rt: 0.84 }));
        P.add(ringU(0, 0, H + 0.05, rr * 0.5, rr * 0.5, shade(col, 0.88), { host: t }, 16));
        P.add(ringU(rr * 0.55, 0, H + 0.05, 0.5, 0.5, c.lit ? [255, 60, 50] : [200, 80, 70], { host: t, raw: true, a: 1 }, 8));
        return P;
    });
    M('tuerklingel', c => {
        const D = c.D, H = c.H, P = collector(), col = colOf(c, [60, 62, 68]), w = pmin(c.W, 7), h = pmin(H * 1.6, 15), z0 = (H - h) / 2, yF = -D / 2 + 1.55;
        const pl = plate(P, D, w, z0, z0 + h, col, 1.5);
        P.add(ringF(0, yF, z0 + h * 0.78, 0.9, [12, 14, 18], { host: pl }, 12));
        P.add(ringF(0, yF, z0 + h * 0.4, w * 0.26, c.lit ? [90, 200, 255] : [190, 194, 200], { host: pl, raw: !!c.lit, a: 1 }, 18));
        P.add(decalFront(-w * 0.35, w * 0.35, z0 + h * 0.08, z0 + h * 0.18, yF, PAPER, { host: pl }));
        return P;
    });
    // ---- Lampen ------------------------------------------------------------------------
    M('lampe_pendel', c => {
        const R = pmin(c.W, c.D) / 2, H = c.H, P = collector(), lit = c.lit, col = shade(c.col, 0.9), sh = pmin(H * 0.45, R * 1.1);
        P.add(PC(0, 0, 0.6, 0.6, sh + 2, H, DARK, { seg: 6 }));                                                    // Kabel
        P.add(PC(0, 0, R * 0.16, R * 0.16, sh, sh + 2, BRASS, { seg: 12 }));                                       // Fassung
        P.add(PC(0, 0, R * 0.42, R * 0.42, sh * 0.55, sh, lit ? [255, 226, 122] : shade(col, 1.04), { seg: c.lod >= 2 ? 22 : 12, rt: 0.38 }));
        P.add(PC(0, 0, R, R, 0, sh * 0.55, lit ? [255, 214, 110] : col, { seg: c.lod >= 2 ? 26 : 14, rt: 0.42 }));
        if (c.lod >= 2) P.add(PL(ringPts(0, 0, 0.2, R, R, 'xy', 26), 0.8, BRASS, { close: true }));
        if (lit) { P.add(PG(0, 0, 0, R * 1.6, [255, 214, 100], 0.55)); P.add(PG(0, 0, -R * 0.4, R * 0.9, [255, 240, 190], 0.5)); }
        return P;
    });
    M('lampe_spot', c => {
        const H = c.H, P = collector(), r = pmin(pmin(c.W, c.D) / 2, 5), lit = c.lit;
        const t = P.add(PC(0, 0, r, r, 0, H, [236, 238, 242], { seg: 18 }));
        P.add(ringU(0, 0, H + 0.05, r * 0.66, r * 0.66, lit ? [255, 236, 170] : [190, 194, 200], { host: t, raw: !!lit, a: 1 }, 16));
        if (lit) P.add(PG(0, 0, 0, r * 4, [255, 220, 130], 0.55));
        return P;
    });
    M('lampe_schiene', c => {
        const W = c.W, H = c.H, P = collector(), col = colOf(c, [40, 40, 44]), lit = c.lit, n = clamp(Math.round(W / 55), 2, 6);
        P.add(PB(-W / 2, W / 2, -1.6, 1.6, H - 3, H, col));
        for (let i = 0; i < n; i++) {
            const x = -W / 2 + (i + 0.5) * W / n, tilt = (i % 2 ? 1 : -1) * 1.2;
            P.add(PB(x - 0.6, x + 0.6, -0.6, 0.6, H - 7, H - 3, col));
            P.add(PC(x, tilt, 3.2, 3.2, H - 15, H - 7, col, { seg: 14, rt: 0.8 }));
            if (lit) P.add(PG(x, tilt, H - 15, 9, [255, 220, 130], 0.6));
        }
        return P;
    });
    M('lampe_wand', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, [226, 220, 206]), lit = c.lit, r = pmin(W * 0.2, D * 0.28, 9), yc = -D / 2 + 7 + r;
        P.add(PB(-4, 4, -D / 2, -D / 2 + 1.5, H * 0.3, H * 0.7, METAL));
        P.add(PB(-0.9, 0.9, -D / 2 + 1.5, yc - r, H * 0.45, H * 0.55, METAL));
        P.add(PC(0, yc, r * 0.72, r * 0.72, 0, H, lit ? [255, 226, 140] : col, { seg: 18, rt: 1.38 }));
        if (lit) { P.add(PG(0, yc, H, r * 2.6, [255, 214, 100], 0.55)); P.add(PG(0, yc, 0, r * 2, [255, 214, 100], 0.4)); }
        return P;
    });
    M('lampe_led', c => {
        const W = c.W, H = c.H, P = collector(), lit = c.lit, n = clamp(Math.round(W / 45), 2, 8);
        P.add(PB(-W / 2, W / 2, -1.4, 1.4, 0, H * 0.55, [184, 188, 196]));
        P.add(PB(-W / 2, W / 2, -1.1, 1.1, H * 0.55, H, lit ? [255, 236, 170] : [234, 230, 220]));
        if (lit) for (let i = 0; i < n; i++) P.add(PG(-W / 2 + (i + 0.5) * W / n, 0, H, 14, [255, 224, 140], 0.5));
        return P;
    });
    M('lampe_roehre', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), lit = c.lit, n = clamp(Math.round(W / 45), 2, 6), dd = pmin(D * 0.3, 6);
        P.add(PB(-W / 2 + 2, W / 2 - 2, -dd * 0.8, dd * 0.8, 0, H * 0.5, lit ? [255, 246, 214] : [236, 236, 232]));
        P.add(PB(-W / 2, W / 2, -dd, dd, H * 0.5, H, WHITE));
        if (lit) for (let i = 0; i < n; i++) P.add(PG(-W / 2 + (i + 0.5) * W / n, 0, 0, 16, [255, 240, 190], 0.5));
        return P;
    });
    // ---- Smart-Device-Container ------------------------------------------------------------------
    const AMBER = [240, 198, 110];
    M('smartcontainer', c => {
        const H = c.H, P = collector(), r = pmin(c.W, c.D) / 2 * 0.9;
        P.add(PC(0, 0, r, r, 0, H * 0.72, [46, 48, 56], { seg: 28 }));
        const t = P.add(PC(0, 0, r * 0.96, r * 0.96, H * 0.72, H, [62, 64, 74], { seg: 28, rt: 0.94 }));
        P.add(ringU(0, 0, H + 0.05, r * 0.72, r * 0.72, AMBER, { host: t, raw: true, a: 1 }, 28));
        P.add(ringU(0, 0, H + 0.1, r * 0.6, r * 0.6, [62, 64, 74], { host: t }, 28));
        P.add(PG(0, 0, H, r * 1.1, AMBER, 0.3));
        return P;
    });
    M('smartbox', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), w = pmin(W, D) * 0.86;
        const b = P.add(PB(-w / 2, w / 2, -w / 2, w / 2, 0, H, [46, 48, 56]));
        P.add(decalFront(-w / 2 + 2, w / 2 - 2, H * 0.4, H * 0.55, w / 2 + 0.05, AMBER, { host: b, raw: true, a: 1 }));
        P.add(topQuad(-w / 2 + 3, w / 2 - 3, -w / 2 + 3, w / 2 - 3, H + 0.05, [62, 64, 74], { host: b }));
        return P;
    });
    M('platzhalter', c => {
        const H = c.H, P = collector(), r = pmin(c.W, c.D) / 2 * 0.9;
        P.add(PC(0, 0, r, r, 0, H, AMBER, { seg: 24, a: 0.22 }));
        P.add(PL(ringPts(0, 0, H, r, r, 'xy', 24), 0.8, AMBER, { close: true }));
        return P;
    });
    // ---- Garten -------------------------------------------------------------------------------------
    M('gartenmoebel', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), wood = colOf(c, [184, 152, 108]), legC = shade(wood, 0.75);
        const tw = W * 0.62, td = pmin(D * 0.5, 90), th = pmin(H, 75), ns = c.lod >= 2 ? 6 : 1;
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(q => P.add(PB(q[0] * (tw / 2 - 5) - 2.2, q[0] * (tw / 2 - 5) + 2.2, q[1] * (td / 2 - 5) - 2.2, q[1] * (td / 2 - 5) + 2.2, 0, th - 3, legC)));
        for (let i = 0; i < ns; i++) { const y0 = -td / 2 + i * td / ns + (ns > 1 ? 0.5 : 0), y1 = -td / 2 + (i + 1) * td / ns - (ns > 1 ? 0.5 : 0); P.add(PB(-tw / 2, tw / 2, y0, y1, th - 3, th, wood)); }
        const bd = pmin(30, (D - td) / 2 - 4), bz = 44, bw = tw * 0.9;
        if (bd > 12) [-1, 1].forEach(q => {
            const y0 = q < 0 ? -D / 2 : D / 2 - bd, y1 = y0 + bd;
            [-1, 1].forEach(s => { const x = s * (bw / 2 - 5); P.add(PB(x - 2, x + 2, y0 + 3, y1 - 3, 0, bz - 3, legC)); });
            const nb = c.lod >= 2 ? 3 : 1; for (let i = 0; i < nb; i++) { const a = y0 + i * bd / nb + (nb > 1 ? 0.5 : 0), b = y0 + (i + 1) * bd / nb - (nb > 1 ? 0.5 : 0); P.add(PB(-bw / 2, bw / 2, a, b, bz - 3, bz, wood)); }
        });
        return P;
    });
    M('zaun', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), wood = colOf(c, [185, 163, 124]), post = shade(wood, 0.78), np = pmax(2, Math.round(W / 150) + 1), pw = 4;
        const xs = []; for (let i = 0; i < np; i++) xs.push(-W / 2 + pw + i * (W - 2 * pw) / (np - 1));
        xs.forEach(x => P.add(PB(x - pw, x + pw, -pw, pw, 0, H + 6, post)));
        const rz = [H * 0.22, H * 0.72];
        for (let i = 0; i < np - 1; i++) rz.forEach(z => P.add(PB(xs[i] + pw, xs[i + 1] - pw, -pw, -pw + 2.5, z, z + 6, post)));
        const step = c.lod >= 2 ? 12 : 24;
        for (let i = 0; i < np - 1; i++) {
            const a = xs[i] + pw, b = xs[i + 1] - pw, n = pmax(1, Math.floor((b - a) / step));
            for (let k = 0; k < n; k++) { const x = a + (k + 0.5) * (b - a) / n, pk = P.add(PB(x - 3.5, x + 3.5, -pw + 2.5, -pw + 4.5, 4, H - 6, wood)); if (c.lod >= 2) P.add(PF([[x + 3.5, -pw + 4.55, H - 6], [x - 3.5, -pw + 4.55, H - 6], [x, -pw + 4.55, H]], wood, { host: pk })); }
        }
        return P;
    });
    // ---- Bad (überarbeitet) ---------------------------------------------------------------------------
    M('toilette', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, [246, 247, 250]), tk = pmin(18, D * 0.3), yb = -D / 2 + tk + (D - tk) / 2, rx = W / 2 - 1.5, ry = (D - tk) / 2;
        const tank = P.add(PB(-W / 2 + 2, W / 2 - 2, -D / 2, -D / 2 + tk, H - 6, H + 36, col));
        P.add(topQuad(-W * 0.16, W * 0.16, -D / 2 + tk * 0.3, -D / 2 + tk * 0.7, H + 36.05, [206, 210, 216], { host: tank, stroke: 'rgba(0,0,0,0.25)' }));
        P.add(PC(0, yb + ry * 0.1, rx * 0.5, ry * 0.5, 0, H - 14, col, { seg: 18, rt: 1.35 }));                // Standfuß
        P.add(PC(0, yb, rx * 0.88, ry * 0.88, H - 14, H - 3, col, { seg: 22, rt: 1.12 }));                       // Becken
        const lid = P.add(PC(0, yb, rx, ry, H - 3, H, shade(col, 1.02), { seg: 22 }));                              // Sitz + Deckel
        if (c.lod >= 2) P.add(PL(ringPts(0, yb + 0.5, H + 0.05, rx * 0.86, ry * 0.86, 'xy', 22), 0.5, [200, 204, 210], { close: true, host: lid }));
        return P;
    });
    M('waschbecken', c => {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = colOf(c, [246, 247, 250]);
        const bd = P.add(PR(rrect(W, D, pmin(8, D * 0.2), 4), 0, H, col));
        P.add(PU(rrect(W - 9, D - 14, pmin(7, D * 0.2), 4).map(q => [q[0], q[1] + 2.5, H + 0.05]), [196, 206, 218], { host: bd }));
        P.add(ringU(0, 4, H + 0.1, 1.4, 1.4, [120, 126, 136], { host: bd }, 10));
        P.add(PC(0, -D / 2 + 4, 1.8, 1.8, H, H + 3, METAL, { seg: 10 }));
        P.add(PL([[0, -D / 2 + 4, H + 3], [0, -D / 2 + 4, H + 13], [0, -D / 2 + 12, H + 13], [0, -D / 2 + 12, H + 10]], 1.5, METAL));
        P.add(PL([[0, -D / 2 + 4, H + 10], [-5, -D / 2 + 2, H + 13]], 1.1, METAL));
        P.add(PL([[0, 2, 0], [0, 2, -24], [0, -D / 2 + 1, -28]], 2.6, [214, 216, 222]));                              // Siphon
        return P;
    });
    // ---- Treppen: gerade und mit Ecke (Viertelpodest); nach oben oder nach unten -------------------------------
    //   Laufrichtung: Antritt vorn (+y), es geht nach hinten (-y). Ecktreppe: Lauf 1 an der Seite, Podest hinten in der Ecke,
    //   Lauf 2 entlang der Rückseite. corner 'right' = Ecke hinten rechts (Wende nach links), 'left' = Ecke hinten links (Wende nach rechts).
    function stairDims(W, D, el) {
        const b = clamp(pickN(el && el.legA, 95), 60, pmax(61, pmin(W, D) - 30));
        return { b: b, s: (el && el.corner === 'left') ? -1 : 1, down: !!(el && (el.stairDir === 'down' || el.stairDir === 'both')) };
    }
    function stairGeom(type, W, D, H, el) {
        const n = clamp(Math.round(H / 18), 3, 24), rise = H / n, steps = [], rails = [];
        let outline;
        if (type === 'treppe_ecke') {
            const L = stairDims(W, D, el), b = L.b, L1 = D - b, L2 = W - b;
            const rail = [];                                                                                // Innenseite (offene Seite)
            let kc;                                                                                         // Stufe in der Ecke (Höhe des Podests bzw. mittlere Wendelstufe)
            if (el && el.wende === 'gewendelt' && n >= 5) {                                                // 3.6: gewendelte Stufen statt Podest
                const r1 = clamp(Math.round((n - 3) * L1 / (L1 + L2)), 1, n - 4), r2 = n - 3 - r1, t1 = L1 / r1, t2 = L2 / r2, k = r1 + 1;
                for (let i = 1; i <= r1; i++) steps.push({ x0: W / 2 - b, x1: W / 2, y0: D / 2 - i * t1, y1: D / 2 - (i - 1) * t1, i: i, run: 1 });
                const C = [W / 2 - b, -D / 2 + b], p0 = [W / 2, -D / 2 + b], p1 = [W / 2, -D / 2 + b / 3], O = [W / 2, -D / 2], p2 = [W / 2 - b / 3, -D / 2], p3 = [W / 2 - b, -D / 2];
                [[C, p0, p1], [C, p1, O, p2], [C, p2, p3]].forEach((poly, j) => steps.push({ x0: W / 2 - b, x1: W / 2, y0: -D / 2, y1: -D / 2 + b, i: k + j, poly: poly.map(q => q.slice()), wind: true }));
                for (let j = 1; j <= r2; j++) steps.push({ x0: W / 2 - b - j * t2, x1: W / 2 - b - (j - 1) * t2, y0: -D / 2, y1: -D / 2 + b, i: k + 2 + j, run: 2 });
                for (let i = 1; i <= r1; i++) rail.push([W / 2 - b, D / 2 - (i - 0.5) * t1, i]);
                rail.push([W / 2 - b, -D / 2 + b, k + 1]);
                for (let j = 1; j <= r2; j++) rail.push([W / 2 - b - (j - 0.5) * t2, -D / 2 + b, k + 2 + j]);
                kc = k + 1;
            } else {
                const k = clamp(Math.round(1 + (n - 1) * L1 / (L1 + L2)), 2, n - 1), t1 = L1 / (k - 1), t2 = L2 / (n - k);
                for (let i = 1; i < k; i++) steps.push({ x0: W / 2 - b, x1: W / 2, y0: D / 2 - i * t1, y1: D / 2 - (i - 1) * t1, i: i, run: 1 });
                steps.push({ x0: W / 2 - b, x1: W / 2, y0: -D / 2, y1: -D / 2 + b, i: k, landing: true });
                for (let j = 1; j <= n - k; j++) steps.push({ x0: W / 2 - b - j * t2, x1: W / 2 - b - (j - 1) * t2, y0: -D / 2, y1: -D / 2 + b, i: k + j, run: 2 });
                for (let i = 1; i < k; i++) rail.push([W / 2 - b, D / 2 - (i - 0.5) * t1, i]);
                rail.push([W / 2 - b, -D / 2 + b, k]);
                for (let j = 1; j <= n - k; j++) rail.push([W / 2 - b - (j - 0.5) * t2, -D / 2 + b, k + j]);
                kc = k;
            }
            rails.push(rail);
            outline = lOutline(W, D, b, b, 1);
            let guard = [[3, 4, 5, 0].map(i => [outline[i][0], outline[i][1]])];                          // Innenkanten + Ende von Lauf 2 (Antritt bleibt frei)
            if (L.s < 0) {                                                                                  // spiegeln
                steps.forEach(s => { const a = -s.x1, c2 = -s.x0; s.x0 = a; s.x1 = c2; if (s.poly) s.poly = s.poly.map(p => [-p[0], p[1]]).reverse(); });
                rails.forEach(r => r.forEach(p => { p[0] = -p[0]; }));
                guard = guard.map(g => g.map(p => [-p[0], p[1]]));
                outline = lOutline(W, D, b, b, -1);
            }
            return { n: n, rise: rise, steps: steps, rails: rails, outline: outline, down: L.down, guard: L.down ? guard : null, b: b, s: L.s, kc: kc };
        }
        const t = D / n, down = !!(el && (el.stairDir === 'down' || el.stairDir === 'both'));
        for (let i = 1; i <= n; i++) steps.push({ x0: -W / 2, x1: W / 2, y0: D / 2 - i * t, y1: D / 2 - (i - 1) * t, i: i, run: 1 });
        const rail = []; for (let i = 1; i <= n; i++) rail.push([-W / 2, D / 2 - (i - 0.5) * t, i]); rails.push(rail);
        outline = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]];
        return { n: n, rise: rise, steps: steps, rails: rails, outline: outline, down: down, guard: down ? [[[-W / 2, D / 2], [-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2]]] : null };
    }
    // 3.8: stairDir 'up' (Standard) | 'down' (nur Öffnung + Lauf nach unten) | 'both' (Lauf nach oben über der Öffnung mit Lauf nach unten)
    function stairMode(el) { const d = el && el.stairDir; return d === 'down' || d === 'both' ? d : 'up'; }
    function stairGuard(el) { const g = el && el.guard; return g === 'ja' || g === 'nein' ? g === 'ja' : stairMode(el) !== 'up'; }
    const STAIR_HEAD = 200;                                                             // lichte Durchgangshöhe (DIN 18065)
    function stairSlab(el) { const v = num(el && el.slabCm); return v !== null ? clamp(v, 5, 80) : 25; }
    function stairModel(c) {
        const W = c.W, D = c.D, H = c.H, P = collector(), col = c.col, G = stairGeom(c.type, W, D, H, c.el || {}), rc = [96, 84, 72], pc = [70, 62, 56], hh = 90;
        const mode = stairMode(c.el || {});
        if (mode !== 'up') stairDownParts(P, c, G, stairGuard(c.el || {}), mode === 'both');
        if (mode === 'down') return P;
        {
            // 3.6: Unterbau 'massiv' (bis zum Boden, wie bisher) | 'wangen' (freistehend, darunter offen) | 'stuetzen' (Mittelholm + Stützen)
            //      Stufen 'geschlossen' (mit Setzstufen) | 'offen' (ohne Setzstufen) – gilt bei freistehend und auf Stützen
            // 3.8: Bei „nach oben und unten“ steht der Lauf über der Öffnung: „massiv“ = geschlossene Untersicht (Platte unter dem Lauf)
            const el = c.el || {}, both = mode === 'both';
            let ub = (el.unterbau === 'wangen' || el.unterbau === 'stuetzen') ? el.unterbau : 'massiv';
            const soffit = both && ub === 'massiv';
            if (soffit) ub = 'wangen';
            const solid = ub === 'massiv', riser = !solid && (soffit || el.stufen !== 'offen');
            const tt = 5, wc = shade(col, 0.8), sc = [92, 92, 96];
            G.steps.forEach(s => {
                if (s.i >= G.n && c.type === 'treppe_ecke') return;                                         // letzte Stufe = obere Etage
                const zt = s.i * G.rise, z0 = solid ? 0 : zt - tt, cc = shade(col, s.landing ? 1.04 : (s.i % 2 ? 0.96 : 1.0));
                if (s.poly) P.add(PR(s.poly, z0, zt, cc));
                else P.add(PB(s.x0, s.x1, s.y0, s.y1, z0, zt, cc, { ft: s.i % 2 ? 0.97 : 1.04 }));
                if (riser && !s.poly && !s.landing && zt - tt > (s.i - 1) * G.rise + 0.5) {                  // Setzstufe an der Vorderkante
                    const za = (s.i - 1) * G.rise, zb = zt - tt, sh = shade(col, 0.84);
                    if (s.run === 2) { const fx = (G.s || 1) > 0 ? s.x1 : s.x0; P.add(PB(fx - 1.6, fx, s.y0, s.y1, za, zb, sh)); }
                    else P.add(PB(s.x0, s.x1, s.y1 - 1.6, s.y1, za, zb, sh));
                }
            });
            if (!solid) {
                // Läufe als Mittellinie (cm, ungespiegelt): a → b, Oberkante za → zb, halbe Breite hw, Querrichtung q
                const runs = [];
                if (c.type === 'treppe_ecke') {
                    const b = G.b, zc = G.kc * G.rise;
                    runs.push({ a: [W / 2 - b / 2, D / 2], b: [W / 2 - b / 2, -D / 2 + b / 2], za: G.rise, zb: zc, hw: b / 2, q: [1, 0] });
                    runs.push({ a: [W / 2 - b / 2, -D / 2 + b / 2], b: [-W / 2, -D / 2 + b / 2], za: zc, zb: H, hw: b / 2, q: [0, 1] });
                } else runs.push({ a: [0, D / 2], b: [0, -D / 2], za: G.rise, zb: H, hw: W / 2, q: [1, 0] });
                const mx = p => c.type === 'treppe_ecke' && G.s < 0 ? [-p[0], p[1]] : p;
                const band = (a, b, za, zb, dep, colr) => {                                                   // senkrechte, schräge Platte (Wange/Holm)
                    const A = mx(a), B = mx(b), lo = za - dep;
                    let pts;
                    if (lo > 0.5) pts = [[A[0], A[1], lo], [A[0], A[1], za], [B[0], B[1], zb], [B[0], B[1], zb - dep]];
                    else { const t0 = clamp((dep - za) / pmax(1, zb - za), 0, 1); pts = [[A[0], A[1], 0], [A[0], A[1], za], [B[0], B[1], zb], [B[0], B[1], zb - dep], [A[0] + (B[0] - A[0]) * t0, A[1] + (B[1] - A[1]) * t0, 0]]; }
                    P.add(PP(pts, colr, { two: true }));
                };
                const off = (p, q, d) => [p[0] + q[0] * d, p[1] + q[1] * d];
                runs.forEach(r => {
                    if (soffit) {                                                                             // geschlossene Untersicht
                        const A0 = mx(off(r.a, r.q, -r.hw)), A1 = mx(off(r.a, r.q, r.hw)), B1 = mx(off(r.b, r.q, r.hw)), B0 = mx(off(r.b, r.q, -r.hw)), za = pmax(0, r.za - 24), zb = r.zb - 24;
                        P.add(PP([[A0[0], A0[1], za], [A1[0], A1[1], za], [B1[0], B1[1], zb], [B0[0], B0[1], zb]], shade(col, 0.78), { two: true }));
                    }
                    if (ub === 'wangen') {                                                                    // Wangen links und rechts (mit Stärke)
                        [-1, 1].forEach(sd => [0, 4].forEach(dd => band(off(r.a, r.q, sd * (r.hw - dd)), off(r.b, r.q, sd * (r.hw - dd)), r.za + 3, r.zb + 3, 28, wc)));
                    } else {                                                                                  // Mittelholm + Stützen
                        [-5, 5].forEach(dd => band(off(r.a, r.q, dd), off(r.b, r.q, dd), r.za - tt, r.zb - tt, 20, sc));
                        [0.5].concat(c.type === 'treppe_ecke' ? [] : [0.85]).forEach(t => {
                            const p = mx([r.a[0] + (r.b[0] - r.a[0]) * t, r.a[1] + (r.b[1] - r.a[1]) * t]), zt = r.za - tt + (r.zb - r.za) * t - 20;
                            if (zt > 25) P.add(PB(p[0] - 3.5, p[0] + 3.5, p[1] - 3.5, p[1] + 3.5, 0, zt, sc));
                        });
                    }
                });
                if (c.type === 'treppe_ecke') {                                                               // Eckpfosten an der Innenecke
                    const p = mx([W / 2 - G.b, -D / 2 + G.b]), zc = G.kc * G.rise;
                    if (both) P.add(PB(p[0] - 4, p[0] + 4, p[1] - 4, p[1] + 4, -H, 0, ub === 'wangen' ? wc : sc, { under: 2 }));   // Pfosten läuft in der Öffnung weiter
                    P.add(PB(p[0] - 4, p[0] + 4, p[1] - 4, p[1] + 4, 0, zc + (c.lod >= 2 ? hh : 0), ub === 'wangen' ? wc : sc));
                }
            }
            if (c.lod >= 2) G.rails.forEach(r => {
                const pts = r.map(p => { let x = p[0], y = p[1]; if (c.type === 'treppe') x = p[0] + 1.8; else { const L = stairDims(W, D, c.el); const sx = L.s; if (Math.abs(x - sx * (W / 2 - L.b)) < 0.01) x = x + sx * 1.8; if (Math.abs(y - (-D / 2 + L.b)) < 0.01) y = y - 1.8; } return [x, y, p[2]]; });
                const every = pmax(1, Math.round(pts.length / 6));
                pts.forEach((p, i) => { if (i % every && i !== pts.length - 1) return; const z = p[2] * G.rise; P.add(PB(p[0] - 1.1, p[0] + 1.1, p[1] - 1.1, p[1] + 1.1, z, z + hh, pc)); });
                P.add(PL(pts.map(p => [p[0], p[1], p[2] * G.rise + hh]), 2.6, rc));
            });
            return P;
        }
    }
    // nach unten: Öffnung im Boden; Schacht und Stufen liegen unter dem Boden und werden auf die Öffnung beschnitten
    function stairDownParts(P, c, G, guard, rev) {                    // rev (3.9): Lauf nach unten beginnt am oberen Ende des Laufs nach oben
        const W = c.W, D = c.D, H = c.H, col = c.col, rc = [96, 84, 72], pc = [70, 62, 56], hh = 90, el = c.el || {};
        const ol = G.outline, m = ol.length, sg = G.s || 1, ecke = c.type === 'treppe_ecke';
        const jOf = st => rev ? G.n + 1 - st.i : st.i;                                                    // Stufe ab der Öffnung (1 = oberste)
        P.add(PU(ol.map(q => [q[0], q[1], -H]), [30, 28, 27], { under: 1 }));
        for (let i = 0; i < m; i++) {                                                                       // Schachtwände (Innenseiten)
            const a = ol[i], b = ol[(i + 1) % m], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1;
            let nx = ey / l, ny = -ex / l; if (!pointInPoly2(mx + nx * 2, my + ny * 2, ol)) { nx = -nx; ny = -ny; }
            P.add(outQuad([a[0], a[1], -H], [b[0], b[1], -H], [b[0], b[1], 0], [a[0], a[1], 0], [mx - nx * 50, my - ny * 50, -H / 2], [84, 78, 72], { under: 1 }));
        }
        G.steps.forEach(st => {
            const j = jOf(st);
            if (j < 1 || j > G.n) return;                                                                   // 3.14: Stufe j liegt (j−1) Steigungen tief – wie der Lauf nach oben
            const dk = 1.08 - 0.55 * j / G.n;
            if (st.poly) { P.add(PR(st.poly, -H, -(j - 1) * G.rise, shade(col, dk), { under: 2 })); return; }
            P.add(PB(st.x0, st.x1, st.y0, st.y1, -H, -(j - 1) * G.rise, shade(col, dk * (st.landing ? 1.0 : (j % 2 ? 0.9 : 1.0))), { under: 2, ft: j % 2 ? 0.94 : 1.08 }));
        });
        // 3.10: Länge der Öffnung – offen bis zur Stufe, über der sonst keine 2,00 m frei wären (Tiefe < Deckenstärke + 200 cm)
        const slab = stairSlab(el), jmax = Math.ceil((slab + STAIR_HEAD) / G.rise) + 1;   // 3.14: Stufe j liegt (j−1)·Steigung tief
        let op = ol, cut = null;
        if (jmax < G.n - 1) {
            const bs = G.steps.find(st => jOf(st) === jmax);
            if (bs) {
                const sq = ecke ? G.steps.find(st => st.landing || st.wind) : null;
                if (!ecke) cut = rev ? { n: [0, -1], off: -bs.y1 } : { n: [0, 1], off: bs.y0 };
                else if (bs.landing || bs.wind) cut = rev ? { n: [0, -1], off: -(sq ? sq.y1 : bs.y1) } : (sg > 0 ? { n: [1, 0], off: bs.x0 } : { n: [-1, 0], off: -bs.x1 });
                else if (bs.run === 1) cut = rev ? { n: [0, -1], off: -bs.y1 } : { n: [0, 1], off: bs.y0 };
                else cut = rev ? (sg > 0 ? { n: [-1, 0], off: -bs.x1 } : { n: [1, 0], off: bs.x0 }) : (sg > 0 ? { n: [1, 0], off: bs.x0 } : { n: [-1, 0], off: -bs.x1 });
                const cp = clipPoly2(ol.map(q => [q[0], q[1]]), [cut]);
                if (cp.length >= 3) op = cp; else cut = null;
            }
        }
        if (cut) {                                                                                          // Deckenkante (Stirnfläche) am Ende der Öffnung
            const on = q => Math.abs(q[0] * cut.n[0] + q[1] * cut.n[1] - cut.off) < 0.05;
            for (let i = 0; i < op.length; i++) {
                const a = op[i], b = op[(i + 1) % op.length];
                if (!on(a) || !on(b)) continue;
                const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
                P.add(outQuad([a[0], a[1], -slab], [b[0], b[1], -slab], [b[0], b[1], 0], [a[0], a[1], 0], [mx - cut.n[0] * 50, my - cut.n[1] * 50, -slab / 2], [64, 60, 56], { under: 3 }));
            }
        }
        P.add(PL(op.concat([op[0]]).map(q => [q[0], q[1], 0.2]), 0.9, [230, 226, 218]));                     // Kante der Öffnung
        // Geländer: um die Öffnung, nur der Einstieg bleibt frei
        if (c.lod >= 1 && guard) {
            const entr = q => !ecke ? Math.abs(q[1] - (rev ? -D / 2 : D / 2)) < 0.05 : (rev ? Math.abs(q[0] - (sg > 0 ? -W / 2 : W / 2)) < 0.05 : Math.abs(q[1] - D / 2) < 0.05);
            const k = op.length;
            let e = -1; for (let i = 0; i < k; i++) if (entr(op[i]) && entr(op[(i + 1) % k])) { e = i; break; }
            const path = []; for (let i = 1; i <= k; i++) path.push(op[(e + i + k) % k]);
            if (e < 0) path.push(op[0]);
            // feine Punkte entlang des Pfads
            const fine = [];
            for (let i = 0; i < path.length - 1; i++) { const a = path[i], b = path[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = pmax(1, Math.ceil(len / 5)); for (let j = 0; j < n; j++) fine.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); }
            fine.push(path[path.length - 1]);
            // bei „oben UND unten“: nur dort, wo die Treppe nach oben darüber höher als das Geländer ist
            const upUnder = p => { for (const st of G.steps) { const inside = st.poly ? pointInPoly2(p[0], p[1], st.poly) : (p[0] >= st.x0 - 0.5 && p[0] <= st.x1 + 0.5 && p[1] >= st.y0 - 0.5 && p[1] <= st.y1 + 0.5); if (inside) return st.i * G.rise - 24; } return Infinity; };
            const runs = []; let cur = [];
            fine.forEach(p => { if (!rev || upUnder(p) > hh) cur.push(p); else { if (cur.length > 1) runs.push(cur); cur = []; } });
            if (cur.length > 1) runs.push(cur);
            runs.forEach(rn => {
                let acc = 0; const posts = [rn[0]];
                for (let i = 1; i < rn.length; i++) { acc += Math.hypot(rn[i][0] - rn[i - 1][0], rn[i][1] - rn[i - 1][1]); if (acc >= 90) { posts.push(rn[i]); acc = 0; } }
                if (acc > 10) posts.push(rn[rn.length - 1]);
                posts.forEach(p => P.add(PB(p[0] - 1.1, p[0] + 1.1, p[1] - 1.1, p[1] + 1.1, 0, hh, pc)));
                P.add(PL(rn.map(p => [p[0], p[1], hh]), 2.6, rc));
            });
        }
        P.clip = op;
        return P;
    }
    M('treppe', stairModel);
    M('treppe_ecke', stairModel);
    // ------------------------------------------------------------------
    // 3D-Szene: Wände, Türen, Fenster, Objekte als Zeichenelemente, hinten -> vorn sortiert (Maler-Verfahren)
    // ------------------------------------------------------------------
    // ==================================================================
    // 3.6: TÜREN UND FENSTER IM NEUEN LOOK (passend zu smarthome.openings.js)
    //   Türblatt mit Modell (Kassette, Glas, Rillen …), Zarge, Drücker/Stoßgriff, Bänder. Fenster mit Blendrahmen,
    //   Flügelrahmen, Glas, Sprossen (senkrecht/waagerecht je Flügel) und Griff. Zustand offen/geschlossen wie bisher
    //   (elementIsOpen bzw. SmartHomeLiveState.isOpen – ein späterer Tür-/Fensterkontakt wirkt damit automatisch).
    //   Mit SmartHomeOpenings.enabled = false wird wieder der alte Look gezeichnet.
    // ==================================================================
    const OPEN3 = {
        types: {
            zimmertuer: ['kassette', 'glatt', 'landhaus', 'lichtausschnitt', 'glas_oben', 'sprossenglas', 'rillen', 'ganzglas'],
            haustuer: ['modern', 'klassisch', 'lichtausschnitt', 'glas_oben', 'sprossenglas', 'rillen', 'glatt'],
            terrassentuer: ['glas', 'sprossenglas', 'bruestung'],
            gartentor: ['latten', 'gitter']
        },
        wins: { fenster: 1, fenster_doppelt: 1, fenster_kipp: 1, fenster_schiebe: 1 },
        glass: [178, 210, 234], metal: [200, 204, 210], leaf: [241, 238, 232], frame: [246, 246, 244]
    };
    //   Rechtecke: [u0, u1, v0, v1] – u quer über das Blatt (0 = Bandseite, 1 = Schlossseite), v von unten (0) nach oben (1)
    const DOOR3 = {
        glatt: {},
        kassette: { panels: [[0.17, 0.83, 0.08, 0.44], [0.17, 0.83, 0.52, 0.9]] },
        landhaus: { panels: [[0.13, 0.46, 0.07, 0.42], [0.54, 0.87, 0.07, 0.42], [0.13, 0.46, 0.5, 0.9], [0.54, 0.87, 0.5, 0.9]] },
        lichtausschnitt: { glass: [[0.6, 0.74, 0.14, 0.86]] },
        glas_oben: { panels: [[0.16, 0.84, 0.08, 0.47]], glass: [[0.16, 0.84, 0.55, 0.9]] },
        sprossenglas: { glass: [[0.15, 0.85, 0.12, 0.9]], bars: [1, 3] },
        rillen: { grooves: 5 },
        ganzglas: { glass: [[0.06, 0.94, 0.03, 0.97]] },
        modern: { glass: [[0.16, 0.27, 0.1, 0.9]], bar: true },
        klassisch: { panels: [[0.16, 0.84, 0.07, 0.4]], glass: [[0.16, 0.84, 0.48, 0.88]], bars: [1, 0] },
        glas: { glass: [[0.1, 0.9, 0.06, 0.94]] },
        bruestung: { panels: [[0.12, 0.88, 0.06, 0.34]], glass: [[0.12, 0.88, 0.41, 0.94]] },
        latten: { slats: true },
        gitter: { rails: true }
    };
    const newLook3 = () => !(global.SmartHomeOpenings && global.SmartHomeOpenings.enabled === false);
    function doorModel3(d) { const l = OPEN3.types[d && d.type]; if (!l) return null; return l.indexOf(d.model) >= 0 ? d.model : l[0]; }
    function quv(ctx, Q, a0, a1, b0, b1) { tracePoly(ctx, [Q(a0, b0), Q(a1, b0), Q(a1, b1), Q(a0, b1)]); }
    function lineUV(ctx, Q, a0, b0, a1, b1, col, lw) { const p = Q(a0, b0), q = Q(a1, b1); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); }
    function pxLen(Q) { const a = Q(0, 0), b = Q(1, 0), c = Q(0, 1); return [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - a[0], c[1] - a[1])]; }
    // Türblatt (Q(u, v) → Bildschirmpunkt). o: model, col, sel, hCm
    function drawLeaf3(ctx, Q, o) {
        const m = DOOR3[o.model] || {}, c = o.col, sz = pxLen(Q), s = clamp(sz[0] / 60, 0.35, 2.2);
        const edgeC = rgba(shade(c, 0.55), 0.95), hv = clamp(105 / (o.hCm || 200), 0.3, 0.7);
        ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        if (m.rails) {                                                                  // Gittertor: Rahmen + Stäbe, durchsichtig
            const bc = rgba(shade(c, 0.85), 1);
            [[0.03, 0.06, 0.97, 0.06], [0.03, 0.94, 0.97, 0.94], [0.03, 0.5, 0.97, 0.5], [0.03, 0.06, 0.03, 0.94], [0.97, 0.06, 0.97, 0.94]].forEach(l => lineUV(ctx, Q, l[0], l[1], l[2], l[3], bc, Math.max(1, 2.4 * s)));
            for (let i = 1; i < 10; i++) { const a = 0.03 + 0.94 * i / 10; lineUV(ctx, Q, a, 0.06, a, 0.98, bc, Math.max(0.8, 1.3 * s)); }
        } else {
            quv(ctx, Q, 0, 1, 0, 1); ctx.fillStyle = rgba(c, 0.97); ctx.fill();
            if (m.slats) {                                                              // Lattentor: Fugen, Riegel, Strebe
                const n = 9; for (let i = 1; i < n; i++) { const a = i / n; lineUV(ctx, Q, a, 0, a, 1, rgba(shade(c, 0.55), 0.85), Math.max(0.6, 1.1 * s)); }
                [[0.12, 0.2], [0.8, 0.88]].forEach(r => { quv(ctx, Q, 0.02, 0.98, r[0], r[1]); ctx.fillStyle = rgba(shade(c, 0.82), 1); ctx.fill(); });
                lineUV(ctx, Q, 0.06, 0.2, 0.94, 0.8, rgba(shade(c, 0.78), 1), Math.max(1.2, 3 * s));
            }
            (m.panels || []).forEach(r => {                                             // Füllungen (Kassetten)
                quv(ctx, Q, r[0], r[1], r[2], r[3]); ctx.fillStyle = rgba(shade(c, 0.86), 1); ctx.fill(); ctx.strokeStyle = rgba(shade(c, 0.6), 0.8); ctx.lineWidth = Math.max(0.5, 0.8 * s); ctx.stroke();
                quv(ctx, Q, r[0] + 0.035, r[1] - 0.035, r[2] + 0.018, r[3] - 0.018); ctx.fillStyle = rgba(shade(c, 1.05), 1); ctx.fill();
            });
            (m.glass || []).forEach(r => {                                              // Glasfelder (+ Sprossen)
                quv(ctx, Q, r[0], r[1], r[2], r[3]); ctx.fillStyle = rgba(OPEN3.glass, 0.82); ctx.fill(); ctx.strokeStyle = rgba(shade(c, 0.6), 0.95); ctx.lineWidth = Math.max(0.6, 1.1 * s); ctx.stroke();
                lineUV(ctx, Q, r[0] + (r[1] - r[0]) * 0.15, r[2] + (r[3] - r[2]) * 0.25, r[0] + (r[1] - r[0]) * 0.45, r[2] + (r[3] - r[2]) * 0.75, 'rgba(255,255,255,0.45)', Math.max(0.6, 1.2 * s));
                const b = m.bars || [0, 0];
                for (let i = 1; i <= b[0]; i++) { const a = r[0] + (r[1] - r[0]) * i / (b[0] + 1); lineUV(ctx, Q, a, r[2], a, r[3], rgba(c, 1), Math.max(0.8, 1.8 * s)); }
                for (let i = 1; i <= b[1]; i++) { const v = r[2] + (r[3] - r[2]) * i / (b[1] + 1); lineUV(ctx, Q, r[0], v, r[1], v, rgba(c, 1), Math.max(0.8, 1.8 * s)); }
            });
            if (m.grooves) for (let i = 0; i < m.grooves; i++) { const v = 0.25 + 0.55 * i / (m.grooves - 1); lineUV(ctx, Q, 0.12, v, 0.88, v, rgba(shade(c, 0.66), 0.9), Math.max(0.6, 1 * s)); }
            quv(ctx, Q, 0, 1, 0, 1); ctx.strokeStyle = edgeC; ctx.lineWidth = Math.max(0.8, 1.1 * s); ctx.stroke();
        }
        // Bänder (Scharniere) an der Bandseite
        [0.14, 0.86].forEach(v => lineUV(ctx, Q, 0.005, v - 0.03, 0.005, v + 0.03, rgba(shade(OPEN3.metal, 0.8), 1), Math.max(1, 2.4 * s)));
        // Griff
        const M = rgba(OPEN3.metal, 1), Md = rgba(shade(OPEN3.metal, 0.65), 1);
        if (m.bar) lineUV(ctx, Q, 0.87, hv - 0.2, 0.87, hv + 0.2, M, Math.max(1.4, 3 * s));
        else if (m.slats || m.rails) lineUV(ctx, Q, 0.9, hv, 0.99, hv, Md, Math.max(1.2, 2.6 * s));
        else {
            const p = Q(0.9, hv); ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(1, 2 * s), 0, Math.PI * 2); ctx.fillStyle = Md; ctx.fill();
            lineUV(ctx, Q, 0.9, hv, 0.78, hv, M, Math.max(1, 2.2 * s));
        }
        if (o.sel) { quv(ctx, Q, 0, 1, 0, 1); ctx.strokeStyle = 'rgba(102,170,255,1)'; ctx.lineWidth = 2.2; ctx.stroke(); }
        ctx.restore();
    }
    // Fensterfläche (Q(u, v) → Bildschirmpunkt). o: frame, wings, nv, nh, wCm, hCm, fCm, frameOnly, sash, hingeEnd, edge, lw
    function drawPane3(ctx, Q, o) {
        const fu = clamp(o.fCm / o.wCm, 0.008, 0.2), fv = clamp(o.fCm / o.hCm, 0.008, 0.2), F = o.frame, sz = pxLen(Q);
        ctx.save(); ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
        const ring = (a0, a1, b0, b1, du, dv, col) => { ctx.fillStyle = col; [[a0, a1, b0, b0 + dv], [a0, a1, b1 - dv, b1], [a0, a0 + du, b0 + dv, b1 - dv], [a1 - du, a1, b0 + dv, b1 - dv]].forEach(r => { quv(ctx, Q, r[0], r[1], r[2], r[3]); ctx.fill(); }); };
        if (!o.frameOnly) {
            quv(ctx, Q, fu, 1 - fu, fv, 1 - fv); ctx.fillStyle = rgba(OPEN3.glass, 0.42); ctx.fill();
        }
        ring(0, 1, 0, 1, fu, fv, rgba(F, 0.98));
        if (!o.frameOnly) {
            const W = o.wings || 1, a0 = fu, a1 = 1 - fu, b0 = fv, b1 = 1 - fv, su = fu * 0.85, sv = fv * 0.85;
            const mlw = Math.max(0.7, sz[0] * fu * 0.45), mc = rgba(shade(F, 0.97), 1);
            for (let k = 0; k < W; k++) {
                const x0 = a0 + (a1 - a0) * k / W, x1 = a0 + (a1 - a0) * (k + 1) / W;
                if (!o.sash) ring(x0, x1, b0, b1, su, sv, rgba(shade(F, 0.93), 0.98));
                const g0 = o.sash ? x0 : x0 + su, g1 = o.sash ? x1 : x1 - su, h0 = o.sash ? b0 : b0 + sv, h1 = o.sash ? b1 : b1 - sv;
                lineUV(ctx, Q, g0 + (g1 - g0) * 0.12, h0 + (h1 - h0) * 0.3, g0 + (g1 - g0) * 0.4, h0 + (h1 - h0) * 0.8, 'rgba(255,255,255,0.4)', Math.max(0.6, mlw * 0.6));
                for (let i = 1; i <= o.nv; i++) { const a = g0 + (g1 - g0) * i / (o.nv + 1); lineUV(ctx, Q, a, h0, a, h1, mc, mlw); }
                for (let j = 1; j <= o.nh; j++) { const b = h0 + (h1 - h0) * j / (o.nh + 1); lineUV(ctx, Q, g0, b, g1, b, mc, mlw); }
                quv(ctx, Q, g0, g1, h0, h1); ctx.strokeStyle = rgba(shade(F, 0.62), 0.7); ctx.lineWidth = 0.6; ctx.stroke();
                // Griff an der Schlossseite des Flügels
                const hu = o.sash ? 1 - fu * 0.5 : (W === 2 ? (k === 0 ? x1 - su * 0.5 : x0 + su * 0.5) : (o.hingeEnd ? x0 + su * 0.5 : x1 - su * 0.5));
                lineUV(ctx, Q, hu, 0.5, hu, 0.5 - clamp(14 / o.hCm, 0.04, 0.2), rgba(shade(OPEN3.metal, 0.85), 1), Math.max(1, sz[0] * fu * 0.55));
            }
        }
        quv(ctx, Q, 0, 1, 0, 1); ctx.strokeStyle = o.edge; ctx.lineWidth = o.lw; ctx.stroke();
        ctx.restore();
    }

    // ==================================================================
    // 3.6: OBJEKTE AN DER WAND BESCHNEIDEN
    //   Ragt ein Objekt (z. B. die Ecke einer Treppe an einer schrägen Wand) über eine Raumwand hinaus, wird der Teil
    //   jenseits der Wand nicht gezeichnet – in 3D geometrisch (Teil für Teil), in 2D über eine Zeichenmaske.
    //   Gilt nur für Objekte, deren Mitte im Raum liegt (Garten-/Außenobjekte und Markise bleiben unberührt).
    // ==================================================================
    const CLIP = { tolCm: 1.5, cache: new WeakMap() };
    // Halbebenen (lokal, cm): innen, wenn x*n[0] + y*n[1] >= off
    function wallPlanes(o, R, k) {
        if (!R || !R.segs || !o || !o.pts || o.awn || !(k > 0) || isWallType(o.type)) return null;      // Wandobjekte sitzen auf der Wandlinie
        const poly = R._clipPoly || (R._clipPoly = R.segs.map(s => [s.x1, s.y1]));
        if (poly.length < 3 || !pointInPoly2(o.cx, o.cy, poly)) return null;
        const cr = Math.cos(o.rr || 0), sr = Math.sin(o.rr || 0), tol = CLIP.tolCm * k, out = [];
        R.segs.forEach(s => {
            if (s.nx === null || !(s.len > 0)) return;
            let beyond = false;
            o.pts.forEach(p => { const d = (p[0] - s.x1) * s.nx + (p[1] - s.y1) * s.ny, t = (p[0] - s.x1) * s.ux + (p[1] - s.y1) * s.uy; if (d < -tol && t > -tol && t < s.len + tol) beyond = true; });
            if (!beyond) return;
            const d0 = (o.cx - s.x1) * s.nx + (o.cy - s.y1) * s.ny;
            out.push({ n: [s.nx * cr + s.ny * sr, -s.nx * sr + s.ny * cr], off: (-d0 - tol) / k });
        });
        return out.length ? out : null;
    }
    const inHP = (pl, x, y) => x * pl.n[0] + y * pl.n[1] - pl.off;
    function clipPoly2(pts, planes) {                                                   // Sutherland-Hodgman, 2D
        let cur = pts;
        planes.forEach(pl => {
            if (!cur.length) return;
            const nx = [];
            for (let i = 0; i < cur.length; i++) {
                const a = cur[i], b = cur[(i + 1) % cur.length], da = inHP(pl, a[0], a[1]), db = inHP(pl, b[0], b[1]);
                if (da >= 0) nx.push(a);
                if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); nx.push(a.map((v, j) => v + (b[j] - v) * t)); }
            }
            cur = nx;
        });
        return cur;
    }
    const allIn = (pts, planes) => pts.every(p => planes.every(pl => inHP(pl, p[0], p[1]) >= -1e-6));
    const allOut = (pts, planes) => planes.some(pl => pts.every(p => inHP(pl, p[0], p[1]) < 1e-6));
    function clipLine(pts, planes) {                                                    // Polylinie → Stücke innerhalb
        const pieces = []; let cur = [];
        for (let i = 0; i < pts.length - 1; i++) {
            let a = pts[i], b = pts[i + 1], t0 = 0, t1 = 1;
            planes.forEach(pl => { const da = inHP(pl, a[0], a[1]), db = inHP(pl, b[0], b[1]); if (da < 0 && db < 0) { t0 = 2; return; } if (da < 0) t0 = pmax(t0, da / (da - db)); else if (db < 0) t1 = pmin(t1, da / (da - db)); });
            if (t0 >= t1) { if (cur.length > 1) pieces.push(cur); cur = []; continue; }
            const P0 = a.map((v, j) => v + (b[j] - v) * t0), P1 = a.map((v, j) => v + (b[j] - v) * t1);
            if (!cur.length || t0 > 0) { if (cur.length > 1) pieces.push(cur); cur = [P0]; }
            cur.push(P1);
            if (t1 < 1) { pieces.push(cur); cur = []; }
        }
        if (cur.length > 1) pieces.push(cur);
        return pieces;
    }
    function clipParts(parts, planes) {
        const key = planes.map(p => p.n[0].toFixed(3) + ',' + p.n[1].toFixed(3) + ',' + p.off.toFixed(1)).join(';');
        let m = CLIP.cache.get(parts); if (m && m.key === key) return m.res;
        const out = [], map = {};
        const strip = p => { const o = Object.assign({}, p); ['x0', 'x1', 'y0', 'y1'].forEach(k => delete o[k]); return o; };
        parts.forEach((p, i) => {
            let q = null;
            switch (p.k) {
                case 'box': {
                    const r = [[p.x0, p.y0], [p.x1, p.y0], [p.x1, p.y1], [p.x0, p.y1]];
                    if (allIn(r, planes)) q = p;
                    else { const c = clipPoly2(r, planes); if (c.length >= 3) { q = strip(p); q.k = 'prism'; q.pts = c; } }
                    break;
                }
                case 'prism': { if (allIn(p.pts, planes)) q = p; else { const c = clipPoly2(p.pts, planes); if (c.length >= 3) { q = strip(p); q.pts = c; } } break; }
                case 'cyl': {
                    const r = []; for (let j = 0; j < 16; j++) { const a = j / 16 * Math.PI * 2; r.push([p.cx + Math.cos(a) * p.rx, p.cy + Math.sin(a) * p.ry]); }
                    if (allIn(r, planes)) q = p;
                    else { const c = clipPoly2(r, planes); if (c.length >= 3) q = { k: 'prism', pts: c, z0: p.z0, z1: p.z1, c: p.c, f: p.f, a: p.a }; }
                    break;
                }
                case 'poly': { if (allIn(p.pts, planes)) q = p; else if (!allOut(p.pts, planes)) { const c = clipPoly2(p.pts, planes); if (c.length >= 3) { q = strip(p); q.pts = c; } } break; }
                case 'line': {
                    if (allIn(p.pts, planes)) q = p;
                    else { clipLine(p.pts, planes).forEach(pc => { const o = strip(p); o.pts = pc; delete o.host; out.push(finishPart(o)); }); }
                    break;
                }
                case 'glow': { if (allIn([p.p], planes)) q = p; break; }
                case 'tex': { if (allIn(p.q, planes)) q = p; break; }
                default: q = p;
            }
            if (!q) return;
            if (q !== p) q = finishPart(q);
            map[i] = out.length; out.push(q);
        });
        // aufgesetzte Teile (host) neu zuordnen; fehlt der Träger, entfällt das Teil
        const res = [];
        const idx = {};
        out.forEach((q, j) => {
            if (q.host !== undefined) { if (map[q.host] === undefined) return; }
            idx[j] = res.length; res.push(q);
        });
        const fixed = res.map(q => (q.host !== undefined) ? Object.assign({}, q, { host: idx[map[q.host]] }) : q);
        if (parts.clip) { const cc = clipPoly2(parts.clip, planes); fixed.clip = cc.length >= 3 ? cc : []; }      // 3.9: auch die Öffnung an der Wand beschneiden
        CLIP.cache.set(parts, { key: key, res: fixed });
        return fixed;
    }

    function addRoomPrims(prims, labels, picks, R, cam, S) {
        const P = (X, Y, z) => proj(cam, X, Y, z);
        const H = S.wallH, u = S.unit;
        const toCam = [cam.sp, cam.cp];                    // waagerechte Richtung zur Kamera (Bodenebene)
        const dimK = R.dim ? 0.55 : 1;
        const hi = R.accent ? [255, 184, 108] : [255, 255, 255];
        const push = (k, dep, draw, z0, z1) => prims.push({ k: k, dep: dep, draw: draw, z0: z0, z1: z1 });
        const addPick = (pts2, X, Y, z0, dep, kind, id) => { if (R.pickable) picks.push({ poly: pts2.map(q => [q[0], q[1]]), X: X, Y: Y, z0: z0, dep: dep, kind: kind, id: id }); };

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
            const NL = newLook3(), dm = NL ? doorModel3(d) : null;
            const col = rgbOf(d.color, NL ? OPEN3.leaf : [255, 255, 255]);
            const st = { fill: rgba(col, NL ? 0.9 : 0.34), stroke: NL ? rgba(shade(col, 0.55), 0.95) : rgba(col, 0.95), lw: d.selected ? 2.2 : 1.4 };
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
                if (!d.open) vquad('door', A, B, 0, d.h, NL ? Object.assign({}, st, { slats: 5 }) : st);
                else { const dep = 40 * u; hquad('door', [A, B, [B[0] + nin[0] * dep, B[1] + nin[1] * dep], [A[0] + nin[0] * dep, A[1] + nin[1] * dep]], d.h, st); }
            } else {
                const hs = d.hinge === 'start', Hh = hs ? A : B, O = hs ? B : A, len = d.w;
                const ex = (O[0] - Hh[0]) / len, ey = (O[1] - Hh[1]) / len, sv = d.side === -1 ? -1 : 1;
                const tip = d.open ? [Hh[0] + (-ey * sv) * len, Hh[1] + (ex * sv) * len] : O;
                if (!dm) vquad('door', Hh, tip, 0, d.h, st);
                else {                                                                      // 3.6: Zarge + Türblatt mit Modell
                    const jw = Math.min(len * 0.08, 4.5 * u), Lw = len - 2 * jw, hL = d.h - jw;
                    const Ain = [Hh[0] + ex * jw, Hh[1] + ey * jw], Oin = [O[0] - ex * jw, O[1] - ey * jw];
                    const zs = { fill: rgba(shade(col, 0.9), 0.96), stroke: rgba(shade(col, 0.5), 0.8), lw: 0.8 };
                    vquad('door', Hh, Ain, 0, d.h, zs); vquad('door', Oin, O, 0, d.h, zs); vquad('door', Ain, Oin, hL, d.h, zs);
                    let P0, P1;
                    if (d.open) { P0 = [Hh[0] + ex * jw * 0.3 + (-ey * sv) * jw * 0.3, Hh[1] + ey * jw * 0.3 + (ex * sv) * jw * 0.3]; P1 = [P0[0] + (-ey * sv) * Lw, P0[1] + (ex * sv) * Lw]; }
                    else { P0 = Ain; P1 = Oin; }
                    const Q = (a, b) => P(P0[0] + (P1[0] - P0[0]) * a, P0[1] + (P1[1] - P0[1]) * a, hL * b);
                    const mid = P((P0[0] + P1[0]) / 2, (P0[1] + P1[1]) / 2, hL / 2), hCm = d.h / u * CM;
                    push('door', mid[2], ctx => drawLeaf3(ctx, Q, { model: dm, col: col, sel: d.selected, hCm: hCm }), 0, hL);
                }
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
            const NLw = newLook3() && !!OPEN3.wins[w.type];                               // 3.6: Rahmen, Glas, Sprossen, Griff
            const FR = rgbOf(w.frame, OPEN3.frame), nvS = clamp(Math.round(num(w.sprV) || 0), 0, 6), nhS = clamp(Math.round(num(w.sprH) || 0), 0, 6);
            const po = x => Object.assign({ frame: FR, nv: nvS, nh: nhS, wCm: w.wCm || 80, hCm: w.hCm || 120, fCm: 6, edge: edge, lw: lw, hingeEnd: endH, wings: 1 }, x);
            const pane = (kind, p0, p1, za, zb, opts, tv) => {
                const Q = (a, b) => P(p0[0] + (p1[0] - p0[0]) * a + (tv ? tv[0] * b : 0), p0[1] + (p1[1] - p0[1]) * a + (tv ? tv[1] * b : 0), za + (zb - za) * b);
                const mid = Q(0.5, 0.5); push(kind, mid[2], ctx => drawPane3(ctx, Q, opts), za, zb);
            };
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
                if (NLw) pane('win', A, B, z0, z1, po({ wings: w.type === 'fenster_doppelt' ? 2 : 1, frameOnly: w.open || w.type === 'fenster_schiebe', fCm: (w.open || w.type === 'fenster_schiebe') ? 5 : 6 }));
                else {
                const fa = P(A[0], A[1], z0), fb = P(B[0], B[1], z0), fc = P(B[0], B[1], z1), fd = P(A[0], A[1], z1);
                push('win', dMid, ctx => { tracePoly(ctx, [fa, fb, fc, fd]); ctx.fillStyle = rgba(COL, w.open ? 0.05 : 0.18); ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = lw; ctx.stroke(); }, z0, z1);
                }
            }
            if (w.type === 'fenster_doppelt') {
                const r = L / 2;
                [[A, [ux, uy]], [B, [-ux, -uy]]].forEach(h => {
                    const tip = at(h[0], ov, r);
                    if (w.open && NLw) pane('sash', h[0], tip, z0, z1, po({ sash: true, wCm: (w.wCm || 80) / 2, fCm: 5 }));
                    else if (w.open) vquad('sash', h[0], tip, z0, z1, leafSt); else polyline('sash', [[h[0][0], h[0][1], z0], [tip[0], tip[1], z0]], faint, 1.1, dash);
                    arc('arc', h[0], r, h[1], ov, z0, w.open ? rgba(COL, 0.65) : faint, 1.1, w.open ? null : dash);
                });
            } else if (w.type === 'fenster_kipp') {
                const tilt = (w.open ? 18 : 8) * u;
                const a2 = at(A, ov, tilt), b2 = at(B, ov, tilt);
                const q = [P(A[0], A[1], z0), P(B[0], B[1], z0), P(b2[0], b2[1], z1), P(a2[0], a2[1], z1)];
                if (NLw) { if (w.open) pane('sash', A, B, z0, z1, po({ sash: true, fCm: 5 }), [ov[0] * tilt, ov[1] * tilt]); }
                else push('sash', dMid, ctx => { tracePoly(ctx, q); ctx.fillStyle = rgba(COL, w.open ? 0.22 : 0.1); ctx.fill(); ctx.strokeStyle = w.open ? edge : faint; ctx.lineWidth = 1.2; if (!w.open) ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]); }, z0, z1);
            } else if (w.type === 'fenster_schiebe') {
                const ovl = 0.08 * L, lane = 2 * u;
                const Pn = t => [Hh[0] + nv[0] * t, Hh[1] + nv[1] * t];
                const off = d => [ov[0] * d, ov[1] * d];
                const seg = (t0, t1, d) => { const p0 = Pn(t0), p1 = Pn(t1), o = off(d); if (NLw) { pane('sash', [p0[0] + o[0], p0[1] + o[1]], [p1[0] + o[0], p1[1] + o[1]], z0, z1, po({ sash: true, fCm: 5, wCm: (t1 - t0) / u * CM })); return; } vquad('sash', [p0[0] + o[0], p0[1] + o[1]], [p1[0] + o[0], p1[1] + o[1]], z0, z1, leafSt); };
                seg(0, L / 2 + ovl, -lane);
                if (w.open) seg(0, L / 2 + ovl, lane); else seg(L / 2 - ovl, L, lane);
            } else {                                                                   // Drehflügel (und rund)
                const tip = at(Hh, ov, L);
                if (w.open && w.type !== 'fenster_rund' && NLw) pane('sash', Hh, tip, z0, z1, po({ sash: true, fCm: 5 }));
                else if (w.open && w.type !== 'fenster_rund') vquad('sash', Hh, tip, z0, z1, leafSt);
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
            const isDownStair = (o.type === 'treppe' || o.type === 'treppe_ecke') && stairMode(o.el || {}) === 'down';    // 3.8: Treppe nach unten nur bis Geländerhöhe greifbar
            const hp = (isDownStair ? pts.map(p => P(p[0], p[1], z0 + pmin(o.h, 95 / CM * u))) : top).concat(pts.map(p => P(p[0], p[1], z0)));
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
            addPick(hull(hp), o.gx !== undefined ? o.gx : o.cx, o.gy !== undefined ? o.gy : o.cy, z0, mid[2], 'obj', o.id);

            const lodM = o._lod === undefined ? 2 : o._lod;
            let mparts = (lodM > 0 && !aw && MODELS[o.type]) ? modelParts(o, lodM) : null;
            if (mparts && CFG.clipAtWalls !== false) { try { const pl = wallPlanes(o, R, u / CM); if (pl) mparts = clipParts(mparts, pl); } catch (e) { console.warn('[3D] Wand-Beschnitt', e); } }
            if (mparts) {                                                                // 3.4: zusammengesetztes Modell statt eines Quaders
                const gk = { cx: o.cx, cy: o.cy, cr: Math.cos(o.rr || 0), sr: Math.sin(o.rr || 0), k: u / CM, z0: z0 };
                const mp = mparts, sh = stairMode(o.el || {}) === 'down' ? pmin(o.hCm, 95) : o.hCm;
                if (mp.clip) push('box', 1e9 + mid[2], ctx => drawModel(ctx, cam, mp, gk, o.lit, CUR.moving, 'under'), z0, z0);   // 3.8: Öffnung im Boden immer zuerst (unter allem, was darauf/darüber steht)
                push('box', mid[2], ctx => { drawModel(ctx, cam, mp, gk, o.lit, CUR.moving, mp.clip ? 'over' : undefined); if (o.selected) drawSelBox(ctx, cam, gk, o.wCm, o.dCm, sh); }, z0, z1);
            } else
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
        try { assignLod(rooms, cam, host); } catch (e) { console.warn('[3D] Detailstufen', e); }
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
    const DEBUG = { prims: [], cam: null, picks: PICKS };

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
                label: o.customName || (def && def.label) || o.type, pos: o.type === 'markise' ? awningPos(o) : undefined, el: o, id: o.id
            });
        });
        return out;
    }
    // 3.13: Vorschau für den Designer. spec = { w, h (Pixel), kind: 'floor'|'wall'|'door'|'window'|'object', objKind, el, active,
    //   paintFloor(ctx, toF, pts, zoom) }  →  Canvas. Eine Raumecke (4 × 4 m bzw. passend zum Element), das Element an der hinteren Wand bzw. in der Mitte.
    function renderPreview(spec) {
        spec = spec || {};
        const w = Math.max(40, Math.round(spec.w || 200)), h = Math.max(40, Math.round(spec.h || 140));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d'), el = Object.assign({}, spec.el || {}), kind = spec.kind, act = !!spec.active;
        const ew = num(el.width) || (kind === 'door' ? 90 : kind === 'window' ? 100 : 40), eh = num(el.height) || 40;
        let L = 160;
        if (kind === 'object') L = Math.max(110, Math.max(ew, eh) * 2.4);
        if (kind === 'door' || kind === 'window') L = Math.max(150, ew * 2.4);
        const zoom = Math.min(w, h) / L * 0.7, ox = (w / zoom - L) / 2, oy = (h / zoom - L) / 2 + L * 0.06;
        const S = { toF: (x, y) => [(x + ox) * zoom, (y + oy) * zoom], unit: zoom, wallH: CFG.wallCm / CM * zoom };
        const pts = [{ x: 0, y: L }, { x: 0, y: 0 }, { x: L, y: 0 }, { x: L, y: L }];
        const src = { pts: pts, closed: true, segs: segsOf(pts, true), accent: act && (kind === 'floor' || kind === 'wall'), dim: !act, pick: false, doors: [], windows: [], objects: [] };
        if (kind === 'door') src.doors.push({ type: el.type || 'zimmertuer', seg: 1, x: L / 2, y: 0, width: ew, hinge: el.hinge, side: el.side, open: spec.open !== undefined ? !!spec.open : true, hCm: el.hCm,
            color: el.design && el.design.blatt && el.design.blatt.color, model: el.blattModell, selected: act });
        if (kind === 'window') src.windows.push({ type: el.type || 'fenster', seg: 1, x: L / 2, y: 0, width: ew, hinge: el.hinge, side: el.side, open: false, zCm: el.zCm, hCm: el.hCm,
            rol: !!el.hasRolladen, rolPos: 0, frame: el.color, sprV: el.sprossenV, sprH: el.sprossenH, selected: act });
        if (kind === 'object') {
            const o = Object.assign({}, el, { x: L / 2, y: L / 2 });
            if (isWallType(o.type)) { o.rotation = 0; o.y = 2 + eh / 2 + 0.5; o.wallIndex = 1; o.t = 0.5; }
            objectSrc(spec.objKind || 'furniture', [o], act ? { type: spec.objKind || 'furniture', index: 0 } : null, true).forEach(x => src.objects.push(x));
        }
        const cam = makeCam(1, w, h, { rotA: 0, pitch: spec.pitch !== undefined ? spec.pitch : CFG.pitch, yaw: spec.yaw !== undefined ? spec.yaw : CFG.yaw, refit: true });
        const off = document.createElement('canvas'); off.width = w; off.height = h;
        const oc = off.getContext('2d');
        try {
            if (typeof spec.paintFloor === 'function') spec.paintFloor(oc, S.toF, pts, zoom);
            else { oc.beginPath(); pts.forEach((p, i) => { const f = S.toF(p.x, p.y); if (i) oc.lineTo(f[0], f[1]); else oc.moveTo(f[0], f[1]); }); oc.closePath(); oc.fillStyle = 'rgba(120,120,120,.25)'; oc.fill(); }
        } catch (e) { console.warn('[3D] Vorschau-Boden', e); }
        try { warp(ctx, off, 0, 0, cam); } catch (e) { /* ignore */ }
        try { drawScene(ctx, cam, [buildRoom(src, S)], S, null, 'preview'); } catch (e) { console.warn('[3D] Vorschau', e); }
        return cv;
    }
    function collectEditor(RD) {
        const zoom = RD.zoom || 1, ox = RD.offsetX || 0, oy = RD.offsetY || 0;
        const S = { toF: (x, y) => [(x + ox) * zoom, (y + oy) * zoom], unit: zoom, wallH: CFG.wallCm / CM * zoom };
        const hit = global.hit || null;
        const open = d => (typeof global.elementIsOpen === 'function') ? !!global.elementIsOpen(d) : !!(d && d.isOpen);
        const rolp = w => (typeof global.rolladenPos === 'function') ? global.rolladenPos(w) : (num(w.rolladenPos) || 0);
        const doorSrc = (d, i, act) => ({ type: d.type, seg: d.wallIndex, x: d.x, y: d.y, width: d.width, hinge: d.hinge, side: d.side, open: open(d), hCm: d.hCm,
            color: d.design && d.design.blatt && d.design.blatt.color, model: d.blattModell, selected: !!(act && hit && hit.type === 'door' && hit.index === i) });
        const winSrc = (w, i, act) => ({ type: w.type, seg: w.wallIndex, x: w.x, y: w.y, width: w.width, hinge: w.hinge, side: w.side, open: open(w), zCm: w.zCm, hCm: w.hCm,
            rol: !!w.hasRolladen, rolPos: rolp(w), frame: w.color, sprV: w.sprossenV, sprH: w.sprossenH, selected: !!(act && hit && hit.type === 'window' && hit.index === i) });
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
        const outside = wallOutside(o);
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
            const outside = wallOutside(o);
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
                        this[n] = arr.filter(x => !isElevated(x) && !(x && STAIR_TYPES[x.type] && CFG.detail !== 0));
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

        // 3.4: Ecksofa in 2D als L zeichnen und nur auf der L-Fläche anklickbar machen; flache Wandobjekte beim ＋/－ nur in Breite und Höhe ändern
        wrap(RD, 'drawRoomObjects', o => function (noSel) {
            const sofas = [];
            try { (typeof this.getRoomObjectList === 'function' ? this.getRoomObjectList('furniture') : this.furniture || []).forEach(f => { if (f && L_TYPES[f.type] && Number.isFinite(f.x)) sofas.push([f, f.x]); }); } catch (e) { /* ignore */ }
            if (!sofas.length) return o.apply(this, arguments);
            try { drawLEditor(this, noSel, FL.on); } catch (e) { console.warn('[3D] Ecksofa', e); }
            sofas.forEach(s => { s[0].x = NaN; });                                           // das Original zeichnet sie nicht (Rechteck), wir haben sie schon als L gezeichnet
            try { return o.apply(this, arguments); } finally { sofas.forEach(s => { s[0].x = s[1]; }); }
        });
        wrap(RD, 'getRoomObjectAt', o => function (wx, wy) {
            const hid = [], slack = 7 * (typeof this._hitScale === 'function' ? this._hitScale() : 1);
            try { (this.getRoomObjectList('furniture') || []).forEach(f => { if (f && L_TYPES[f.type] && Number.isFinite(f.x) && !inLShape(f, wx, wy, slack)) { hid.push([f, f.x]); f.x = NaN; } }); } catch (e) { /* ignore */ }
            try { return o.apply(this, arguments); } finally { hid.forEach(h => { h[0].x = h[1]; }); }
        });
        // 3.6 (äußerste Hülle, damit auch L-Objekte wie die Ecktreppe beschnitten werden): Objekte nicht über die Wand hinaus zeichnen (2D-Maske) und frei stehende Objekte beim Verschieben im Raum halten
        const CLIP_ONLY = { treppe: 1, treppe_ecke: 1 };                               // große Objekte: dürfen an die Wand stoßen, werden beschnitten
        const fpCorners = o => {
            const w = (o.width || 24) / 2, h = (o.height || 24) / 2, r = (o.rotation || 0) * DEG, c = Math.cos(r), s = Math.sin(r);
            return [[-w, -h], [w, -h], [w, h], [-w, h]].map(q => [o.x + q[0] * c - q[1] * s, o.y + q[0] * s + q[1] * c]);
        };
        const roomWalls = RDx => {
            const P = RDx.points || [], out = [];
            if (!RDx.isClosed || P.length < 3) return out;
            for (let i = 0; i < P.length; i++) {
                const a = P[i], b = P[(i + 1) % P.length], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
                if (!(L > 0)) continue;
                let nx = -dy / L, ny = dx / L; const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
                if (!RDx.isPointInsideRoom(mx + nx * 3, my + ny * 3)) { if (RDx.isPointInsideRoom(mx - nx * 3, my - ny * 3)) { nx = -nx; ny = -ny; } else continue; }
                out.push({ a: a, ux: dx / L, uy: dy / L, L: L, nx: nx, ny: ny });
            }
            return out;
        };
        const crossesWall = (RDx, o) => fpCorners(o).some(p => !RDx.isPointInsideRoom(p[0], p[1]));
        function keepInside(RDx, o, type) {
            if (!o || type === 'garden' || !Number.isFinite(o.x) || !Number.isFinite(o.y) || CLIP_ONLY[o.type] || isWallType(o.type) || Number.isFinite(o.wallIndex)) return;
            if (!RDx.isClosed || typeof RDx.isPointInsideRoom !== 'function' || !RDx.isPointInsideRoom(o.x, o.y)) return;
            const walls = roomWalls(RDx);
            for (let it = 0; it < 4; it++) {
                let mx = 0, my = 0;
                walls.forEach(w => {
                    let pen = 0;
                    fpCorners(o).forEach(p => { const rx = p[0] - w.a.x, ry = p[1] - w.a.y, d = rx * w.nx + ry * w.ny, t = rx * w.ux + ry * w.uy; if (d < 0 && t > 0 && t < w.L && -d > pen) pen = -d; });
                    if (pen > 0.01) { if (Math.abs(w.nx * pen) > Math.abs(mx)) mx = w.nx * pen; if (Math.abs(w.ny * pen) > Math.abs(my)) my = w.ny * pen; }
                });
                if (!mx && !my) return;
                const nx = o.x + mx, ny = o.y + my;
                if (!RDx.isPointInsideRoom(nx, ny)) return;                             // Objekt größer als die Stelle: so lassen
                o.x = Math.round(nx * 100) / 100; o.y = Math.round(ny * 100) / 100;
            }
        }
        RD.__t3dKeepInside = keepInside;
        wrap(RD, 'moveRoomObjectTo', o => function () {
            const r = o.apply(this, arguments);
            if (CFG.keepInside !== false) try { const d = this.draggingObject; if (d) keepInside(this, this.getRoomObjectList(d.type)[d.index], d.type); } catch (e) { console.warn('[3D] Im Raum halten', e); }
            return r;
        });
        wrap(RD, 'scaleRoomObject', o => function (obj) {
            const r = o.apply(this, arguments);
            if (CFG.keepInside !== false) try { keepInside(this, obj, ''); if (typeof this.render === 'function') this.render(); } catch (e) { /* ignore */ }
            return r;
        });
        wrap(RD, 'drawRoomObjects', o => function () {
            if (CFG.clipAtWalls === false || !this.isClosed || !this.points || this.points.length < 3 || !this.ctx || typeof this.isPointInsideRoom !== 'function') return o.apply(this, arguments);
            const all = [], cut = [];
            try {
                LIST_NAMES.forEach(n => { (Array.isArray(this[n]) ? this[n] : []).forEach(x => { if (x && Number.isFinite(x.x) && Number.isFinite(x.y)) { all.push([x, x.x]); if (n !== 'garden' && !isWallType(x.type) && this.isPointInsideRoom(x.x, x.y) && crossesWall(this, x)) cut.push([x, x.x]); } }); });
            } catch (e) { return o.apply(this, arguments); }
            if (!cut.length) return o.apply(this, arguments);
            const args = arguments;
            cut.forEach(c => { c[0].x = NaN; });
            try { o.apply(this, args); } finally { cut.forEach(c => { c[0].x = c[1]; }); }
            const rest = all.filter(a => cut.every(c => c[0] !== a[0]));
            rest.forEach(a => { a[0].x = NaN; });
            const ctx = this.ctx;
            ctx.save();
            try {
                ctx.beginPath(); this.points.forEach((p, i) => { if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }); ctx.closePath(); ctx.clip();
                return o.apply(this, args);
            } finally { ctx.restore(); rest.forEach(a => { a[0].x = a[1]; }); }
        });

        wrap(RD, 'scaleRoomObject', o => function (obj, f) {
            if (!obj || FLAT_TYPES.indexOf(obj.type) < 0) return o.apply(this, arguments);
            const od = (typeof global.roomObjectDef === 'function') ? global.roomObjectDef(obj.type) : null, w = clamp((num(obj.width) !== null ? obj.width : ((od && od.w) || 24)) * f, 2.4, 600), d = OBJ3D[obj.type] || [0, 40];
            obj.width = r1(w);
            if (obj.type === 'wanduhr') obj.hCm = r1(clamp(w * CM, 6, 400)); else obj.hCm = r1(clamp((num(obj.hCm) !== null ? obj.hCm : d[1]) * f, 5, 400));
            this.render();
        });

        // Wandobjekte
        wrap(RD, 'updateWalls', o => function () { const r = o.apply(this, arguments); try { syncWallObjects(this); } catch (e) { console.warn('[3D] Wandobjekte', e); } return r; });
        wrap(RD, 'placeRoomObjectAt', o => function (wx, wy) {
            const key = this.currentObjectKey, def = (typeof ROOM_OBJECT_CATALOG !== 'undefined') ? ROOM_OBJECT_CATALOG[key] : null;
            if (!def || !isWallType(def.type) || typeof createRoomObject !== 'function') return o.apply(this, arguments);
            const outside = isOutsideType(def.type);
            if (!this.isClosed) { alert('Bitte zuerst den Raum schließen, bevor Objekte platziert werden.'); return; }
            const nb = nearestWall(this, wx, wy), tol = Math.max(16, 22 / (this.zoom || 1));
            if (!nb || nb.d > tol) { notice(this, '„' + def.label + '“ lässt sich nur an einer Wand platzieren – bitte direkt an ' + (outside ? 'die Außenseite einer Wand' : (isSideType(def.type) ? 'eine Wand (innen oder außen)' : 'eine Wand')) + ' klicken.'); return; }
            const obj = createRoomObject(key, nb.x, nb.y, activeRoomId);
            if (obj && isSideType(def.type) && typeof this.isPointInsideRoom === 'function' && !this.isPointInsideRoom(wx, wy)) obj.wallSide = 'aussen';   // außerhalb geklickt → Außenseite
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
                    const p = pt ? ((name === 'onDown' && CYC.pick) || pickAtClient('editor', cv, pt.clientX, pt.clientY)) : null;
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
            try { FLOAT.target = elemScreenRect(this, type, index); } catch (e) { FLOAT.target = null; }
            const r = orig.call(this, p[0], p[1], type, index);
            try { addHeightButton(this, type, index); addAwningButton(this, type, index); addWallSideButton(this, type, index); addDuplicateButton(this, type, index); patchRenameButton(this, type, index); } catch (e) { console.warn('[3D] Menü-Knöpfe', e); }
            return r;
        });
        wrap(RD, 'openDoorLinkPanel', orig => function (index, sx, sy) {
            const cam = this.canvas ? camFor('editor', this.canvas) : null;
            const p = (cam && cam.on) ? fwdClient(this.canvas, sx, sy, cam, 0) : [sx, sy];
            return orig.call(this, index, p[0], p[1]);
        });
        // 3.7: Shift + Klick → nächstes Objekt unter dem Zeiger (äußerste Hülle; setzt die Auswahl für hitTest und den 3D-Greifpunkt)
        wrap(RD, 'hitTest', orig => function () { if (CYC.force) return { type: CYC.force.type, index: CYC.force.index }; return orig.apply(this, arguments); });
        wrap(RD, 'onDown', orig => function (e) {
            if (!e || CFG.shiftCycle === false || this.isDesignerMode || global.placeMode || (e.button !== undefined && e.button > 0)) return orig.apply(this, arguments);
            if (!e.shiftKey) {                                                           // per Shift gewähltes Objekt bleibt beim normalen Klicken/Ziehen auf dem Stapel gewählt
                const S = CYC.sel, h = global.hit;
                if (!S || !h || h.type !== S.type || h.index !== S.index) { CYC.sel = null; return orig.apply(this, arguments); }
                let c0 = [];
                try { c0 = cycleCandidates(this, e); } catch (x) { c0 = []; }
                const f = c0.find(x => x.type === S.type && x.index === S.index);
                if (!f) { CYC.sel = null; return orig.apply(this, arguments); }
                CYC.force = { type: f.type, index: f.index }; CYC.pick = f.pick || null;
                try { return orig.apply(this, arguments); } finally { CYC.force = null; CYC.pick = null; }
            }
            let c = [];
            try { c = cycleCandidates(this, e); } catch (x) { c = []; }
            if (!c.length) return orig.apply(this, arguments);
            const key = c.map(x => x.el.id || (x.type + x.index)).join('|'), L = CYC.last;
            let i;
            if (L && L.key === key && Math.hypot(e.clientX - L.x, e.clientY - L.y) < 12) i = (L.i + 1) % c.length;
            else { const h = global.hit, cur = h ? c.findIndex(x => x.type === h.type && x.index === h.index) : -1; i = cur >= 0 ? (cur + 1) % c.length : (c.length > 1 ? 1 : 0); }
            CYC.last = { key: key, x: e.clientX, y: e.clientY, i: i };
            CYC.force = { type: c[i].type, index: c[i].index }; CYC.pick = c[i].pick || null; CYC.sel = { type: c[i].type, index: c[i].index };
            try { return orig.apply(this, arguments); }
            finally {
                CYC.force = null; CYC.pick = null;
                try { if (typeof updateEditorTitle === 'function') updateEditorTitle(); } catch (x) { /* ignore */ }
                try { this.render(); } catch (x) { /* ignore */ }
                cycleToast(e, i, c);
            }
        });
        try { installFloat(); } catch (e) { console.warn('[3D] Menü/Fenster', e); }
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

    // Deckenlampen (frei im Raum) haben eine feste Höhe: keine Höheneingabe (RD = Editor, für die Wandlage)
    function ceilingFixed(el, RD) {
        if (!el || !isCeilType(el.type)) return false;
        const nw = nearestWallWorld(Number(el.x), Number(el.y), el.width || 24, el.height || 24, el.rotation || 0, RD && RD.walls);
        return mountKind(el.type, nw) === 'ceiling';
    }
    // ------------------------------------------------------------------
    // Maße-Fenster (3.4): Breite, Länge (Tiefe), Höhe und Unterkante – in einem Fenster, ohne zusätzliches Menü.
    //   Türen/Fenster: wie bisher nur Höhen. Objekte: Breite und Länge getrennt (cm), dazu Besonderheiten je Typ
    //   (Ecksofa: Maße je Seite und Ecke · Bilderrahmen: Bild hochladen · Wanduhr: Durchmesser).
    // ------------------------------------------------------------------
    const r1 = v => Math.round(v * 10) / 10;
    const FLAT_TYPES = ['bilderrahmen', 'spiegel', 'wanduhr'];                          // flache Wandobjekte: ＋/－ ändert nur Breite und Höhe, nie die Tiefe
    const EDIT_LABELS = {
        bilderrahmen: { width: 'Breite (entlang der Wand)', height: 'Tiefe (Rahmen)', hCm: 'Höhe (Bild)', zCm: 'Montagehöhe (Unterkante)' },
        spiegel: { width: 'Breite (entlang der Wand)', height: 'Tiefe (Rahmen)', hCm: 'Höhe', zCm: 'Montagehöhe (Unterkante)' },
        wanduhr: { width: 'Durchmesser', height: 'Tiefe', zCm: 'Montagehöhe (Unterkante)' },
        ecksofa: { width: 'Seite A – Länge', height: 'Seite B – Länge', hCm: 'Höhe (Rückenlehne)' },
        treppe: { width: 'Breite (Stufenbreite)', height: 'Länge (Lauflänge)', hCm: 'Höhe (Geschoss)' },
        treppe_ecke: { width: 'Gesamtbreite (Lauf 2)', height: 'Gesamtlänge (Lauf 1)', hCm: 'Höhe (Geschoss)' },
        zimmerpflanze: { width: 'Breite', height: 'Tiefe', hCm: 'Höhe' }
    };
    const numField = (id, label, getv, setv, resetv, def, min, max, extra) => Object.assign({ type: 'num', id: id, label: label, get: getv, set: setv, reset: resetv, def: def, min: min, max: max }, extra || null);
    function heightSpec(kind, el, RD) {
        if (!el) return null;
        const plain = (k, label, def, min, max) => numField(k, label, e => { const v = num(e[k]); return v !== null ? v : def; }, (e, v) => { e[k] = r1(v); }, e => { delete e[k]; }, def, min, max);
        if (kind === 'door') {
            if (el.type === 'dachluke') return null;
            return { title: 'Höhe – ' + (el.customName || DOOR_NAMES[el.type] || 'Tür'), fields: [plain('hCm', 'Türhöhe', CFG.doorCm, 60, 400)], top: false, glyph: '↕' };
        }
        if (kind === 'window') {
            if (el.type === 'dachfenster') return null;
            const d = winDefaults(el.type || 'fenster', (el.width || 80) * CM);
            return { title: 'Höhe – ' + (el.customName || WIN_NAMES[el.type || 'fenster'] || 'Fenster'),
                fields: [plain('zCm', 'Brüstungshöhe (Unterkante)', d.z, 0, 400), plain('hCm', el.type === 'fenster_rund' ? 'Höhe (Durchmesser)' : 'Fensterhöhe', d.h, 10, 400)], top: true, glyph: '↕' };
        }
        const t = String(el.type || ''), def = OBJ3D[t] || [0, 40], od = (typeof global.roomObjectDef === 'function') ? global.roomObjectDef(t) : null, L = EDIT_LABELS[t] || {};
        const defW = (od && od.w) || 24, defH = (od && od.h) || 24, flat = FLAT_TYPES.indexOf(t) >= 0, fixedH = ceilingFixed(el, RD);
        const fields = [];
        const wf = numField('width', L.width || 'Breite', e => (num(e.width) !== null ? num(e.width) : defW) * CM, (e, v) => { e.width = r1(v / CM); if (t === 'wanduhr') e.hCm = r1(v); }, e => { e.width = defW; if (t === 'wanduhr') delete e.hCm; }, defW * CM, flat ? 6 : 8, 1500);
        const hf2 = numField('height', L.height || 'Länge (Tiefe)', e => (num(e.height) !== null ? num(e.height) : defH) * CM, (e, v) => { e.height = r1(v / CM); }, e => { e.height = defH; }, defH * CM, flat ? 1.5 : 8, 1500);
        fields.push(wf, hf2);
        if (!fixedH) {
            if (t !== 'wanduhr') fields.push(plain('hCm', L.hCm || 'Höhe', def[1], 1, 400));
            fields.push(plain('zCm', L.zCm || (isWallType(t) ? 'Montagehöhe (Unterkante)' : 'Unterkante / Montagehöhe'), def[0], 0, 400));
        }
        if (t === 'ecksofa') {
            const dd = { tA: 95, tB: 95 };
            fields.push(numField('legA', 'Sitztiefe Seite A', e => pickN(e.legA, dd.tA), (e, v) => { e.legA = r1(v); }, e => { delete e.legA; }, dd.tA, 55, 200),
                numField('legB', 'Sitztiefe Seite B', e => pickN(e.legB, dd.tB), (e, v) => { e.legB = r1(v); }, e => { delete e.legB; }, dd.tB, 55, 200));
            fields.push({ type: 'select', id: 'corner', label: 'Lage der Ecke (bei Drehung 0°)', get: e => e.corner === 'left' ? 'left' : 'right', set: (e, v) => { e.corner = v; }, reset: e => { delete e.corner; }, options: [['right', 'Ecke oben rechts'], ['left', 'Ecke oben links']] });
        }
        if (t === 'treppe_ecke') {
            fields.push(numField('legA', 'Laufbreite', e => pickN(e.legA, 95), (e, v) => { e.legA = r1(v); e.legB = r1(v); }, e => { delete e.legA; delete e.legB; }, 95, 60, 200));
            fields.push({ type: 'select', id: 'corner', label: 'Richtung der Wende (beim Hinaufgehen)', get: e => e.corner === 'left' ? 'left' : 'right', set: (e, v) => { e.corner = v; }, reset: e => { delete e.corner; }, options: [['right', 'Wende nach links (Ecke hinten rechts)'], ['left', 'Wende nach rechts (Ecke hinten links)']] });
        }
        if (t === 'treppe_ecke') fields.push({ type: 'select', id: 'wende', label: 'In der Ecke', get: e => e.wende === 'gewendelt' ? 'gewendelt' : 'podest', set: (e, v) => { if (v === 'gewendelt') e.wende = 'gewendelt'; else delete e.wende; }, reset: e => { delete e.wende; }, options: [['podest', 'Podest (ebene Fläche in der Ecke)'], ['gewendelt', 'gewendelte Stufen (laufen um die Ecke)']] });
        if (t === 'treppe' || t === 'treppe_ecke') {
            fields.push({ type: 'select', id: 'unterbau', label: 'Bauweise (nach oben)', get: e => (e.unterbau === 'wangen' || e.unterbau === 'stuetzen') ? e.unterbau : 'massiv', set: (e, v) => { if (v === 'wangen' || v === 'stuetzen') e.unterbau = v; else delete e.unterbau; }, reset: e => { delete e.unterbau; }, options: [['massiv', 'nach unten geschlossen (massiv)'], ['wangen', 'freistehend mit Wangen (darunter offen)'], ['stuetzen', 'auf Stützen (Mittelholm)']] });
            fields.push({ type: 'select', id: 'stufen', label: 'Stufen (bei freistehend / Stützen)', get: e => e.stufen === 'offen' ? 'offen' : 'geschlossen', set: (e, v) => { if (v === 'offen') e.stufen = 'offen'; else delete e.stufen; }, reset: e => { delete e.stufen; }, options: [['geschlossen', 'geschlossen (mit Setzstufen)'], ['offen', 'offen (ohne Setzstufen)']] });
        }
        if (t === 'treppe' || t === 'treppe_ecke') {
            fields.push({ type: 'select', id: 'stairDir', label: 'Treppe führt …', get: e => stairMode(e), set: (e, v) => { if (v === 'down' || v === 'both') e.stairDir = v; else delete e.stairDir; }, reset: e => { delete e.stairDir; }, options: [['up', 'nach oben (ins nächste Geschoss)'], ['down', 'nach unten (Öffnung im Boden)'], ['both', 'nach oben UND nach unten (übereinander)']] });
            fields.push({ type: 'select', id: 'guard', label: 'Geländer um die Öffnung (nach unten)', get: e => stairGuard(e) ? 'ja' : 'nein', set: (e, v) => { e.guard = v === 'ja' ? 'ja' : 'nein'; }, reset: e => { delete e.guard; }, options: [['ja', 'ja'], ['nein', 'nein (z. B. wenn darüber eine eigene Treppe nach oben steht)']] });
            fields.push(numField('slabCm', 'Deckenstärke inkl. Bodenaufbau (nach unten; bestimmt die Länge der Öffnung, 2,00 m Kopfhöhe)', e => stairSlab(e), (e, v) => { e.slabCm = r1(v); }, e => { delete e.slabCm; }, 25, 5, 80));
        }
        if (t === 'bilderrahmen') fields.push({ type: 'image', id: 'img' });
        return { title: 'Maße – ' + (el.customName || (od && od.label) || String(t || 'Objekt').replace(/_/g, ' ')), fields: fields, top: true, glyph: '📐', object: true, el: el };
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
        document.addEventListener('keydown', e => { if (PANEL.style.display !== 'none' && (e.key === 'Escape' || (e.key === 'Enter' && !(e.target && e.target.tagName === 'SELECT')))) closePanel(); });
        return PANEL;
    }
    // ---- Bild für Bilderrahmen: verkleinern und als JPEG speichern (steht im Projekt, wandert also mit Export und Sicherung) ----
    const IMG = { maxEdge: 560, maxChars: 95000, storageMax: 4600000 };
    function storageUsed() { let n = 0; try { for (let i = 0; i < global.localStorage.length; i++) { const k = global.localStorage.key(i); n += k.length + (global.localStorage.getItem(k) || '').length; } } catch (e) { /* ignore */ } return n; }
    function shrinkImage(file) {
        return new Promise((resolve, reject) => {
            if (!file || !/^image\//.test(file.type || '')) { reject(new Error('Das ist keine Bilddatei (JPG, PNG, GIF, WebP, SVG).')); return; }
            if (file.size > 25 * 1024 * 1024) { reject(new Error('Die Datei ist größer als 25 MB. Bitte ein kleineres Bild wählen.')); return; }
            const url = URL.createObjectURL(file), im = new Image();
            im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Das Bild konnte nicht gelesen werden.')); };
            im.onload = () => {
                URL.revokeObjectURL(url);
                try {
                    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
                    if (!iw || !ih) throw new Error('Das Bild hat keine Größe.');
                    let edge = IMG.maxEdge, q = 0.84, out = '', cw = 0, ch = 0;
                    for (let step = 0; step < 8; step++) {
                        const f = Math.min(1, edge / Math.max(iw, ih)); cw = Math.max(1, Math.round(iw * f)); ch = Math.max(1, Math.round(ih * f));
                        const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
                        const x = cv.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, cw, ch); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, cw, ch);
                        out = cv.toDataURL('image/jpeg', q);
                        if (out.length <= IMG.maxChars) break;
                        if (q > 0.58) q -= 0.08; else edge = Math.round(edge * 0.82);
                    }
                    if (out.length > IMG.maxChars * 1.6) throw new Error('Das Bild lässt sich nicht klein genug speichern.');
                    resolve({ url: out, w: cw, h: ch, kb: Math.round(out.length * 0.75 / 1024) });
                } catch (e) { reject(e); }
            };
            im.src = url;
        });
    }
    function openHeightPanel(RD, kind, el, anchor) {
        const spec = heightSpec(kind, el, RD);
        if (!spec) return;
        closePanel();
        const P = ensurePanel();
        panelCtx = { RD: RD, el: el };
        P.replaceChildren();
        P.classList.toggle('h3d-wide', !!spec.object);
        const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
        P.appendChild(mk('div', 't', spec.title));
        const inputs = {}, info = mk('div', 'info'), grid = mk('div', 'g2');
        P.appendChild(grid);
        const fieldById = id => spec.fields.find(f => f.id === id);
        const cur = f => f.get(el);
        const redraw = () => { try { RD.render(); } catch (e) { /* ignore */ } clearTimeout(panelTimer); panelTimer = setTimeout(flushSave, 350); };
        const refreshInfo = () => {
            const zf = fieldById('zCm'), hf = el.stairDir === 'down' ? null : fieldById('hCm'), top = (zf ? cur(zf) : 0) + (hf ? cur(hf) : (spec.object && el.type === 'wanduhr' ? cur(fieldById('width')) : 0));
            let txt = '';
            if (spec.object) { const w = fieldById('width'), l = fieldById('height'); txt = (el.type === 'wanduhr' ? 'Ø ' + Math.round(cur(w)) + ' cm' : Math.round(cur(w)) + ' × ' + Math.round(cur(l)) + ' cm Grundfläche') + ' · '; }
            info.className = 'info' + (top > CFG.wallCm ? ' warn' : '');
            info.textContent = txt + (fieldById('hCm') || fieldById('zCm') || el.type === 'wanduhr' ? 'Oberkante ' + Math.round(top) + ' cm · Wandhöhe ' + CFG.wallCm + ' cm' + (top > CFG.wallCm ? ' – ragt über die Wand' : '') + '. ' : '') + 'Eingabe in cm.';
        };
        let ratio = null;                                                                  // Seitenverhältnis halten (Breite : Länge)
        let lock = null;
        if (spec.object && fieldById('width') && fieldById('height') && FLAT_TYPES.indexOf(el.type) < 0) {
            const row = mk('label', 'lock'); lock = document.createElement('input'); lock.type = 'checkbox'; lock.id = 'h3d-lock';
            lock.addEventListener('change', () => { ratio = lock.checked ? (cur(fieldById('height')) / (cur(fieldById('width')) || 1)) : null; });
            row.appendChild(lock); row.appendChild(document.createTextNode(' Seitenverhältnis (Breite : Länge) beibehalten'));
            P.appendChild(row);
        }
        spec.fields.forEach(f => {
            if (f.type === 'image') return;
            const box = mk('div', f.type === 'select' ? 'full' : ''); grid.appendChild(box);
            box.appendChild(mk('label', '', f.label + (f.type === 'num' ? ' (cm)' : '')));
            if (f.type === 'select') {
                const sel = document.createElement('select'); sel.setAttribute('data-k', f.id);
                f.options.forEach(o => { const op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; sel.appendChild(op); });
                sel.value = f.get(el);
                sel.addEventListener('change', () => { f.set(el, sel.value); refreshInfo(); redraw(); });
                inputs[f.id] = sel; box.appendChild(sel); return;
            }
            const inp = document.createElement('input');
            inp.type = 'number'; inp.step = '1'; inp.min = String(f.min); inp.max = String(f.max); inp.value = String(r1(cur(f)));
            inp.setAttribute('data-k', f.id);
            inp.addEventListener('input', () => {
                const v = parseFloat(inp.value);
                if (!Number.isFinite(v)) return;
                const nv = clamp(v, f.min, f.max); f.set(el, nv);
                if (ratio && (f.id === 'width' || f.id === 'height')) {                       // gekoppelte Seite nachführen
                    const o = fieldById(f.id === 'width' ? 'height' : 'width'), ov = f.id === 'width' ? clamp(nv * ratio, o.min, o.max) : clamp(nv / ratio, o.min, o.max);
                    o.set(el, ov); if (inputs[o.id]) inputs[o.id].value = String(r1(cur(o)));
                }
                if (f.id === 'width' && el.type === 'wanduhr' && inputs.hCm) inputs.hCm.value = String(r1(nv));
                refreshInfo(); redraw();
            });
            inp.addEventListener('change', () => { const v = parseFloat(inp.value); inp.value = String(Number.isFinite(v) ? clamp(v, f.min, f.max) : r1(cur(f))); });
            inputs[f.id] = inp; box.appendChild(inp);
        });
        const imgField = spec.fields.find(f => f.type === 'image');
        let imgStatus = null, imgThumb = null, imgBtnRm = null;
        if (imgField) {
            const wrap = mk('div', 'imgbox'); P.appendChild(wrap);
            wrap.appendChild(mk('label', '', 'Bild im Rahmen'));
            const row = mk('div', 'imgrow'); wrap.appendChild(row);
            imgThumb = document.createElement('img'); imgThumb.className = 'thumb'; imgThumb.alt = 'Vorschau';
            const can = (() => { const U = global.KioskUsers; return !U || typeof U.can !== 'function' || U.can('smarthome', 'editor'); })();
            const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/*'; file.style.display = 'none'; file.id = 'h3d-file';
            const pick = mk('button', '', 'Bild wählen …'); pick.type = 'button'; pick.id = 'h3d-pick'; pick.disabled = !can; pick.title = can ? 'Ein Foto oder Bild hochladen (wird verkleinert und im Projekt gespeichert)' : 'Dafür ist das Recht „Editor öffnen“ nötig.';
            imgBtnRm = mk('button', '', 'Entfernen'); imgBtnRm.type = 'button'; imgBtnRm.id = 'h3d-rmimg';
            row.appendChild(imgThumb); const col = mk('div', 'imgcol'); row.appendChild(col); col.appendChild(pick); col.appendChild(imgBtnRm); col.appendChild(file);
            imgStatus = mk('div', 'imgst'); wrap.appendChild(imgStatus);
            const fitRow = mk('div', 'imgfit'); wrap.appendChild(fitRow);
            const fitSel = document.createElement('select'); fitSel.id = 'h3d-fit';
            [['cover', 'Bild füllt den Rahmen (zuschneiden)'], ['contain', 'Ganzes Bild zeigen (mit Rand)'], ['stretch', 'Bild strecken']].forEach(o => { const op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; fitSel.appendChild(op); });
            fitSel.value = el.imgFit || 'cover'; fitSel.addEventListener('change', () => { el.imgFit = fitSel.value; redraw(); });
            fitRow.appendChild(fitSel);
            const adapt = document.createElement('input'); adapt.type = 'checkbox'; adapt.id = 'h3d-adapt'; adapt.checked = true;
            const al = mk('label', 'lock'); al.appendChild(adapt); al.appendChild(document.createTextNode(' Rahmenhöhe beim Hochladen dem Bildformat anpassen')); wrap.appendChild(al);
            const showImg = () => {
                const has = !!el.img;
                imgThumb.style.display = has ? 'block' : 'none'; if (has) imgThumb.src = el.img;
                imgBtnRm.style.display = has ? '' : 'none';
                imgStatus.textContent = has ? ('Bild: ' + (el.imgW || '?') + '×' + (el.imgH || '?') + ' Pixel · ' + Math.round(el.img.length * 0.75 / 1024) + ' KB (im Projekt gespeichert)') : 'Noch kein Bild – es wird ein Platzhalter-Gemälde gezeigt.';
            };
            pick.addEventListener('click', () => file.click());
            imgBtnRm.addEventListener('click', () => { delete el.img; delete el.imgW; delete el.imgH; delete el.__t3dKey; showImg(); redraw(); });
            file.addEventListener('change', () => {
                const f = file.files && file.files[0]; file.value = '';
                if (!f) return;
                imgStatus.textContent = 'Bild wird verkleinert …';
                shrinkImage(f).then(r => {
                    const before = el.img ? el.img.length : 0;
                    if (storageUsed() - before + r.url.length > IMG.storageMax) { imgStatus.textContent = 'Der Browser-Speicher ist fast voll – das Bild wurde nicht übernommen. Bitte vorher ein altes Bild entfernen oder das Projekt sichern.'; return; }
                    const old = { img: el.img, imgW: el.imgW, imgH: el.imgH, hCm: el.hCm };
                    el.img = r.url; el.imgW = r.w; el.imgH = r.h; delete el.__t3dKey;
                    if (adapt.checked && fieldById('hCm')) {                                  // Rahmenhöhe: Fenster des Rahmens (innen) bekommt das Bildformat; Rand und Passepartout hängen von der Höhe ab → wenige Durchgänge
                        const w = cur(fieldById('width'));
                        let nh = cur(fieldById('hCm'));
                        for (let k = 0; k < 4; k++) { const m = Math.min(w, nh), bd = clamp(m * 0.055, 1.6, 4.5), mat = clamp(m * 0.06, 1.4, 7); nh = clamp((w - 2 * bd - 2 * mat) * r.h / r.w + 2 * bd + 2 * mat, 8, 400); }
                        el.hCm = r1(nh); if (inputs.hCm) inputs.hCm.value = String(r1(nh));
                    }
                    try { RD.render(); flushSave(); } catch (e) { el.img = old.img; el.imgW = old.imgW; el.imgH = old.imgH; if (old.hCm === undefined) delete el.hCm; else el.hCm = old.hCm; imgStatus.textContent = 'Speichern nicht möglich (Browser-Speicher voll?). Das Bild wurde nicht übernommen.'; return; }
                    refreshInfo(); showImg();
                }).catch(e => { imgStatus.textContent = (e && e.message) || 'Das Bild konnte nicht übernommen werden.'; });
            });
            showImg();
        }
        P.appendChild(info);
        refreshInfo();
        const row = mk('div', 'row');
        const bd = mk('button', '', 'Standard'); bd.type = 'button'; bd.id = 'h3d-default'; bd.title = 'Maße und Höhen auf die Standardwerte zurücksetzen';
        bd.addEventListener('click', () => {
            spec.fields.forEach(f => { if (f.type === 'image') return; f.reset(el); const v = f.get(el); if (inputs[f.id]) inputs[f.id].value = f.type === 'select' ? v : String(r1(v)); });
            if (inputs.hCm && el.type === 'wanduhr') inputs.hCm.value = String(r1(cur(fieldById('width'))));
            refreshInfo(); try { RD.render(); } catch (e) { /* ignore */ }
            flushSave();
        });
        const bc = mk('button', '', 'Schließen'); bc.type = 'button'; bc.id = 'h3d-close';
        bc.addEventListener('click', closePanel);
        row.appendChild(bd); row.appendChild(bc); P.appendChild(row);
        P.style.display = 'block';
        const w = P.offsetWidth || 300, h = P.offsetHeight || 200, a = anchor || { x: 200, y: 120 };
        P.style.left = Math.max(8, Math.min(a.x, window.innerWidth - w - 8)) + 'px';
        P.style.top = Math.max(56, Math.min(a.y, window.innerHeight - h - 8)) + 'px';
        const first = P.querySelector('input[type=number]'); if (first) { first.focus(); first.select(); }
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
    // ==================================================================
    // 3.7: KONTEXTMENÜ UND FENSTER (Maße, Ausführung): immer ganz sichtbar, verschiebbar, nicht über dem Objekt
    //   Kontextmenü: Griff „⋮⋮“ links zum Verschieben; bricht bei Platzmangel in eine zweite Zeile um.
    //   Maße- und Ausführungs-Fenster: an der Titelzeile verschiebbar; öffnen neben dem Objekt (nicht darüber).
    // ==================================================================
    const FLOAT = { target: null, raf: new Map(), css: false, bodyObs: null };
    const FLOAT_DEF = { 'rd-context-menu': { handle: '.t3d-grip', menu: true }, 'h3d-panel': { handle: '.t' }, 'sho-panel': { handle: '.sho-h' } };
    function floatCss() {
        if (FLOAT.css || !document.head) return;
        FLOAT.css = true;
        const st = document.createElement('style'); st.id = 't3d-float-style';
        st.textContent = [
            '#rd-context-menu{flex-wrap:wrap;align-items:center;max-width:calc(100vw - 16px);box-sizing:border-box}',
            '#rd-context-menu .t3d-grip{width:16px;min-height:32px;align-self:stretch;display:flex;align-items:center;justify-content:center;cursor:move;color:rgba(255,255,255,.55);font-size:13px;letter-spacing:-2px;user-select:none;touch-action:none;border-radius:4px}',
            '#rd-context-menu .t3d-grip:hover{background:rgba(255,255,255,.12);color:#fff}',
            '#h3d-panel{max-height:calc(100vh - 16px);overflow:auto}',
            '#h3d-panel .t,#sho-panel .sho-h{cursor:move;user-select:none;touch-action:none}',
            '#t3d-cycle{position:fixed;z-index:2147483000;pointer-events:none;background:rgba(18,18,18,.94);color:#fff;border:1px solid rgba(255,255,255,.25);border-radius:8px;padding:6px 10px;font:12px Arial,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.5);transition:opacity .25s;max-width:min(320px,calc(100vw - 16px))}'
        ].join('\n');
        document.head.appendChild(st);
    }
    const isShown = el => !!el && el.style.display !== 'none' && getComputedStyle(el).display !== 'none';
    function setPos(el, L, T) { el.style.left = Math.round(L) + 'px'; el.style.top = Math.round(T) + 'px'; el.__t3dPos = el.style.left + '|' + el.style.top; }
    function clampPos(el) {
        if (!isShown(el)) return;
        const r = el.getBoundingClientRect(), m = 8;
        const L = clamp(r.left, m, Math.max(m, window.innerWidth - r.width - m)), T = clamp(r.top, m, Math.max(m, window.innerHeight - r.height - m));
        if (Math.abs(L - r.left) > 0.5 || Math.abs(T - r.top) > 0.5) setPos(el, L, T);
    }
    // Lage, die das Objekt möglichst nicht verdeckt: zuerst die vom Programm gewählte Stelle, dann rechts, unten, links, oben
    function bestSpot(w, h, A, L0, T0) {
        const m = 8, g = 12, vw = window.innerWidth, vh = window.innerHeight, cx = (A.l + A.r) / 2, cy = (A.t + A.b) / 2;
        const cand = [[L0, T0], [A.r + g, cy - h / 2], [cx - w / 2, A.b + g], [A.l - g - w, cy - h / 2], [cx - w / 2, A.t - g - h], [A.r + g, A.b + g], [A.l - g - w, A.t - g - h]];
        let best = null, bestO = Infinity;
        cand.forEach(c => {
            const L = clamp(c[0], m, Math.max(m, vw - w - m)), T = clamp(c[1], m, Math.max(m, vh - h - m));
            const ox = Math.max(0, Math.min(L + w, A.r) - Math.max(L, A.l)), oy = Math.max(0, Math.min(T + h, A.b) - Math.max(T, A.t)), o = ox * oy;
            if (o < bestO - 0.5) { bestO = o; best = [L, T]; }
        });
        return best || [L0, T0];
    }
    function placeFloat(el) {
        const def = FLOAT_DEF[el.id];
        if (!def || !isShown(el)) return;
        if (def.menu && !el.querySelector('.t3d-grip')) {
            const gp = document.createElement('div'); gp.className = 't3d-grip'; gp.textContent = '⋮⋮'; gp.title = 'Menü verschieben (ziehen)';
            el.insertBefore(gp, el.firstChild);
        }
        const r = el.getBoundingClientRect();
        let L = r.left, T = r.top;
        if (FLOAT.target) { const b = bestSpot(r.width, r.height, FLOAT.target, L, T); L = b[0]; T = b[1]; }
        const m = 8;
        setPos(el, clamp(L, m, Math.max(m, window.innerWidth - r.width - m)), clamp(T, m, Math.max(m, window.innerHeight - r.height - m)));
    }
    function bindDrag(el, sel) {
        el.addEventListener('pointerdown', ev => {
            const h = ev.target && ev.target.closest ? ev.target.closest(sel) : null;
            if (!h || !el.contains(h) || (ev.button !== undefined && ev.button > 0)) return;
            if (ev.target.closest('button,input,select,textarea,a,label')) return;
            ev.preventDefault(); ev.stopPropagation();
            const r = el.getBoundingClientRect(), dx = ev.clientX - r.left, dy = ev.clientY - r.top;
            try { h.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
            const mv = e => { setPos(el, clamp(e.clientX - dx, 4, Math.max(4, window.innerWidth - el.offsetWidth - 4)), clamp(e.clientY - dy, 4, Math.max(4, window.innerHeight - el.offsetHeight - 4))); };
            const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); };
            h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
        });
        el.addEventListener('mousedown', ev => { if (ev.target && ev.target.closest && ev.target.closest('.t3d-grip')) ev.stopPropagation(); });
    }
    function watchFloat(el) {
        if (!el || el.__t3dWatch || !FLOAT_DEF[el.id]) return;
        const def = FLOAT_DEF[el.id];
        el.__t3dWatch = true;
        floatCss(); bindDrag(el, def.handle);
        const sched = () => {
            if (FLOAT.raf.get(el)) return;
            FLOAT.raf.set(el, requestAnimationFrame(() => { FLOAT.raf.delete(el); try { placeFloat(el); } catch (e) { console.warn('[3D] Fensterlage', e); } }));
        };
        new MutationObserver(() => {
            const vis = el.style.display !== 'none', pos = el.style.left + '|' + el.style.top;
            if (vis && (pos !== el.__t3dPos || !el.__t3dVis || (def.menu && !el.querySelector('.t3d-grip')))) sched();
            el.__t3dVis = vis;
        }).observe(el, { attributes: true, attributeFilter: ['style'], childList: !!def.menu });
        if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (!FLOAT.raf.get(el)) clampPos(el); }).observe(el);
    }
    function installFloat() {
        Object.keys(FLOAT_DEF).forEach(id => watchFloat(document.getElementById(id)));
        if (FLOAT.bodyObs || !document.body) return;
        FLOAT.bodyObs = new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && FLOAT_DEF[n.id]) watchFloat(n); })));
        FLOAT.bodyObs.observe(document.body, { childList: true });
        window.addEventListener('resize', () => Object.keys(FLOAT_DEF).forEach(id => clampPos(document.getElementById(id))));
    }
    // Bildschirm-Rechteck des Elements (2D: Grundriss, 3D: ganzer Körper von Unterkante bis Oberkante)
    function elemScreenRect(RD, type, index) {
        const cv = RD.canvas; if (!cv) return null;
        const zoom = RD.zoom || 1, ox = RD.offsetX || 0, oy = RD.offsetY || 0, rc = cv.getBoundingClientRect();
        const flat = (wx, wy) => [rc.left + (wx + ox) * zoom, rc.top + (wy + oy) * zoom];
        let pts = [], z0 = 0, hc = 0;
        if (type === 'door' || type === 'window') {
            const d = (type === 'door' ? RD.doors : RD.windows || [])[index], w = d && RD.walls && RD.walls[d.wallIndex];
            if (!d) return null;
            let ux = 1, uy = 0; if (w) { const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1; ux = (w.x2 - w.x1) / L; uy = (w.y2 - w.y1) / L; }
            const hw = (d.width || 80) / 2; pts = [[d.x - ux * hw, d.y - uy * hw], [d.x + ux * hw, d.y + uy * hw], [d.x - uy * 6, d.y + ux * 6], [d.x + uy * 6, d.y - ux * 6]];
            if (type === 'door') { hc = num(d.hCm) !== null ? num(d.hCm) : CFG.doorCm; if (d.isOpen && d.hinge) { const r = d.width || 80; pts.push([d.x - uy * r, d.y + ux * r], [d.x + uy * r, d.y - ux * r]); } }
            else { const df = winDefaults(d.type || 'fenster', (d.width || 80) * CM); z0 = num(d.zCm) !== null ? num(d.zCm) : df.z; hc = num(d.hCm) !== null ? num(d.hCm) : df.h; }
        } else if (type === 'point') {
            const p = (RD.points || [])[index]; if (!p) return null; pts = [[p.x, p.y]];
        } else {
            const e = elementOf(RD, type, index), o = e.el; if (!o) return null;
            const w = (o.width || 24) / 2, h = (o.height || 24) / 2, r = (o.rotation || 0) * DEG, c = Math.cos(r), s = Math.sin(r);
            pts = [[-w, -h], [w, -h], [w, h], [-w, h]].map(q => [o.x + q[0] * c - q[1] * s, o.y + q[0] * s + q[1] * c]);
            z0 = objZ0(o); hc = num(o.hCm) !== null ? num(o.hCm) : ((OBJ3D[o.type] || [0, 40])[1]);
        }
        const cam = camFor('editor', cv), out = [];
        pts.forEach(p => {
            const f = flat(p[0], p[1]);
            if (cam && cam.on) { out.push(fwdClient(cv, f[0], f[1], cam, z0 / CM * zoom)); out.push(fwdClient(cv, f[0], f[1], cam, (z0 + hc) / CM * zoom)); }
            else out.push(f);
        });
        let l = Infinity, t = Infinity, rr = -Infinity, b = -Infinity;
        out.forEach(p => { l = Math.min(l, p[0]); t = Math.min(t, p[1]); rr = Math.max(rr, p[0]); b = Math.max(b, p[1]); });
        if (!isFinite(l)) return null;
        const pad = 10; return { l: l - pad, t: t - pad, r: rr + pad, b: b + pad };
    }

    // ==================================================================
    // 3.7: GESTAPELTE OBJEKTE – Shift + Klick wählt das nächste Objekt unter dem Zeiger (2D und 3D)
    //   Erster Shift-Klick: das Objekt UNTER dem bisher gewählten; jeder weitere Shift-Klick an derselben Stelle: das nächste
    //   (rundum). Die Titelzeile folgt; ein kurzer Hinweis zeigt „2 von 3: Name“. Ziehen danach verschiebt das gewählte Objekt.
    // ==================================================================
    const CYC = { last: null, toast: null, tT: 0, force: null, pick: null, sel: null };
    function cycleCandidates(RD, e) {
        const cv = RD.canvas; if (!cv || typeof RD.getRoomObjectList !== 'function') return [];
        const cam = camFor('editor', cv), out = [], seen = {};
        const find = id => { for (const l of OBJ_LISTS) { const list = RD.getRoomObjectList(l[0]) || []; const i = list.findIndex(o => o && o.id === id); if (i >= 0) return { type: l[0], index: i, el: list[i] }; } return null; };
        if (cam && cam.on) {
            const t = toCanvas(cv, e.clientX, e.clientY);
            (PICKS.editor || []).filter(p => p.kind === 'obj' && p.id && polyHit(t[0], t[1], p.poly)).sort((a, b) => a.dep - b.dep)
                .forEach(p => { if (seen[p.id]) return; const f = find(p.id); if (f) { seen[p.id] = 1; f.pick = p; out.push(f); } });
            return out;
        }
        const r = cv.getBoundingClientRect(), z = RD.zoom || 1, wx = (e.clientX - r.left) / z - (RD.offsetX || 0), wy = (e.clientY - r.top) / z - (RD.offsetY || 0);
        const sc = typeof RD._hitScale === 'function' ? RD._hitScale() : 1;
        let ord = 0;
        OBJ_LISTS.forEach(l => (RD.getRoomObjectList(l[0]) || []).forEach((o, i) => {
            ord++;
            if (!o || !Number.isFinite(o.x) || !Number.isFinite(o.y)) return;
            const a = -((o.rotation || 0) * DEG), dx = wx - o.x, dy = wy - o.y, lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
            if (Math.abs(lx) <= Math.max(o.width || 24, 14 * sc) / 2 && Math.abs(ly) <= Math.max(o.height || 24, 14 * sc) / 2) out.push({ type: l[0], index: i, el: o, z: objZ0(o), ord: ord });
        }));
        return out.sort((a, b) => (b.z - a.z) || (b.ord - a.ord));
    }
    function cycleToast(e, i, list) {
        try {
            let t = CYC.toast;
            if (!t) { floatCss(); t = CYC.toast = document.createElement('div'); t.id = 't3d-cycle'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
            const o = list[i].el, def = (typeof global.roomObjectDef === 'function') ? global.roomObjectDef(o.type) : null;
            t.textContent = (i + 1) + ' von ' + list.length + ': ' + (o.customName || (def && def.label) || String(o.type).replace(/_/g, ' ')) + (list.length > 1 ? '  ·  Shift + Klick: nächstes' : '');
            t.style.opacity = '1'; t.style.display = 'block';
            const w = t.offsetWidth, h = t.offsetHeight;
            t.style.left = clamp(e.clientX + 14, 8, window.innerWidth - w - 8) + 'px'; t.style.top = clamp(e.clientY - h - 14, 8, window.innerHeight - h - 8) + 'px';
            clearTimeout(CYC.tT); CYC.tT = setTimeout(() => { t.style.opacity = '0'; setTimeout(() => { if (t.style.opacity === '0') t.style.display = 'none'; }, 300); }, 1800);
        } catch (x) { /* ignore */ }
    }

    // 3.7: Wallbox (und weitere sideTypes): Wandseite innen/außen wechseln
    // ==================================================================
    // 3.11: DUPLIZIEREN (Kontextmenü ⧉) – Objekt, Tür oder Fenster in genau derselben Ausführung (Farbe, Größe, Höhen,
    //   Modell, Design, Bild …) noch einmal anlegen. Die Kopie liegt daneben (Wandobjekte, Türen, Fenster: entlang derselben
    //   Wand) und wird gleich ausgewählt. Neue ID; Verknüpfungen mit echten Geräten werden NICHT mitkopiert.
    // ==================================================================
    const dupId = p => (typeof createId === 'function') ? createId(p) : (p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
    const dupName = n => (typeof n === 'string' && n.trim()) ? (/\(Kopie( \d+)?\)$/.test(n) ? n : n + ' (Kopie)') : n;
    // freie Stelle entlang einer Wand: t-Wert neben dem Original (erst in Wandrichtung, dann zurück)
    function freeT(RD, wi, t0, widthW, skip) {
        const w = RD.walls && RD.walls[wi]; if (!w) return null;
        const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1, half = widthW / 2 / len, gap = (widthW + 8) / len;
        const busy = [];
        (RD.doors || []).concat(RD.windows || []).forEach(o => { if (o && o !== skip && o.wallIndex === wi && Number.isFinite(o.t) && o.type !== 'dachluke') busy.push([o.t - (o.width || 80) / 2 / len, o.t + (o.width || 80) / 2 / len]); });
        const ok = t => t >= half - 1e-6 && t <= 1 - half + 1e-6 && busy.every(b => t + half <= b[0] + 1e-6 || t - half >= b[1] - 1e-6);
        for (let k = 1; k <= 6; k++) for (const sg of [1, -1]) { const t = t0 + sg * gap * k; if (ok(t)) return t; }
        return null;
    }
    function duplicateElement(RD, type, index) {
        let copy = null, list = null, hitType = type;
        if (type === 'door' || type === 'window') {
            list = type === 'door' ? RD.doors : RD.windows;
            const src = list && list[index]; if (!src) return;
            copy = JSON.parse(JSON.stringify(src));
            copy.id = dupId(type === 'door' ? 'door' : 'window');
            if (copy.customName) copy.customName = dupName(copy.customName);
            if (src.type === 'dachluke') { copy.x = src.x + (src.width || 60) + 10; copy.y = src.y; if (RD.isClosed && typeof RD.isPointInsideRoom === 'function' && !RD.isPointInsideRoom(copy.x, copy.y)) copy.x = src.x - (src.width || 60) - 10; }
            else {
                const w = RD.walls && RD.walls[src.wallIndex];
                let t0 = Number.isFinite(src.t) ? src.t : null;
                if (w && t0 === null && typeof RD.projectOnWall === 'function') t0 = RD.projectOnWall(src.x, src.y, w).t;
                const t = (w && t0 !== null) ? freeT(RD, src.wallIndex, t0, src.width || 80, null) : null;
                if (t === null) { notice(RD, 'Auf dieser Wand ist neben ' + (type === 'door' ? 'der Tür' : 'dem Fenster') + ' kein Platz für eine Kopie.'); return; }
                copy.t = t; copy.x = w.x1 + (w.x2 - w.x1) * t; copy.y = w.y1 + (w.y2 - w.y1) * t;
            }
            list.push(copy);
            try { RD.updateWalls(); } catch (e) { /* ignore */ }
        } else {
            const l = OBJ_LISTS.find(x => x[0] === type); if (!l) return;
            list = RD.getRoomObjectList(type);
            const src = list && list[index]; if (!src) return;
            copy = JSON.parse(JSON.stringify(src));
            const pre = (typeof ROOM_OBJECT_CATEGORIES !== 'undefined' && ROOM_OBJECT_CATEGORIES[type] && ROOM_OBJECT_CATEGORIES[type].idPrefix) || type;
            copy.id = dupId(pre);
            if (copy.customName) copy.customName = dupName(copy.customName);
            if ('deviceId' in copy) copy.deviceId = null;                                  // echte Geräte-Zuordnung nicht doppeln
            if (Array.isArray(copy.deviceBindings)) copy.deviceBindings = [];
            if ('linkedObjectId' in copy) copy.linkedObjectId = null;
            if (isWallType(src.type) && Number.isInteger(src.wallIndex) && RD.walls && RD.walls[src.wallIndex]) {
                const w = RD.walls[src.wallIndex], len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1, gap = ((src.width || 20) + 6) / len;
                let t = null; for (const sg of [1, -1]) { const tt = (src.t || 0.5) + sg * gap; if (tt > 0 && tt < 1) { t = tt; break; } }
                if (t === null) { notice(RD, 'An dieser Wand ist kein Platz für eine Kopie.'); return; }
                mountOnWall(RD, copy, src.wallIndex, t);
            } else {
                const r = (src.rotation || 0) * DEG, c = Math.cos(r), s = Math.sin(r), w = src.width || 24, h = src.height || 24;
                const cand = [[w + 6, 0], [-(w + 6), 0], [0, h + 6], [0, -(h + 6)], [w * 0.5, h * 0.5]];
                const inside = (x, y) => type === 'garden' || !RD.isClosed || typeof RD.isPointInsideRoom !== 'function' || RD.isPointInsideRoom(x, y);
                let pos = null;
                for (const q of cand) { const x = src.x + q[0] * c - q[1] * s, y = src.y + q[0] * s + q[1] * c; if (inside(x, y)) { pos = [x, y]; break; } }
                if (!pos) pos = [src.x + 10, src.y + 10];
                copy.x = Math.round(pos[0] * 100) / 100; copy.y = Math.round(pos[1] * 100) / 100;
                try { if (CFG.keepInside !== false && typeof RD.__t3dKeepInside === 'function') RD.__t3dKeepInside(RD, copy, type); } catch (e) { /* ignore */ }
            }
            list.push(copy);
        }
        global.hit = { type: hitType, index: list.length - 1 };
        try { RD.render(); } catch (e) { /* ignore */ }
        try { RD.saveRoom(activeRoomId); } catch (e) { /* ignore */ }
        try { if (typeof updateEditorTitle === 'function') updateEditorTitle(); } catch (e) { /* ignore */ }
    }
    function addDuplicateButton(RD, type, index) {
        if (typeof RD.addContextButton !== 'function' || !RD.contextMenuEl || RD.isDesignerMode) return;
        if (!(type === 'door' || type === 'window' || OBJ_LISTS.some(x => x[0] === type))) return;
        RD.addContextButton('⧉', () => { try { duplicateElement(RD, type, index); } catch (e) { console.warn('[3D] Duplizieren', e); } }, true);
        const b = RD.contextMenuEl.lastElementChild;
        if (b) { b.title = 'Duplizieren: Kopie in gleicher Ausführung (Farbe, Größe, Höhe, Modell …) daneben anlegen'; b.setAttribute('aria-label', 'Duplizieren'); }
        widenMenu(RD);
    }
    // ==================================================================
    // 3.12: OBJEKT-FORMULAR (Kontextmenü ✎) – Name ändern und Objekt in einen anderen Raum, auch auf eine andere Etage,
    //   umziehen lassen (verschieben oder als Kopie). Verschiebbares Unterfenster (an der Titelzeile ziehen).
    //   Verschieben: gleiche ID, Geräte-Zuordnung bleibt; verknüpfte Smart-Container ziehen mit um.
    //   Kopie: neue ID, ohne Geräte-Zuordnung (wie ⧉). Ein Umzug ist EIN Schritt für „Rückgängig“.
    // ==================================================================
    const mvDef = t => (typeof global.roomObjectDef === 'function') ? global.roomObjectDef(t) : null;
    const hasProject = () => typeof project !== 'undefined' && project && project.rooms && project.floors;
    const objLabel = o => { const d = mvDef(o && o.type); return (o && o.customName) || (d && d.label) || String((o && o.type) || 'Objekt').replace(/_/g, ' '); };
    const floorName = f => (f && (f.name || f.id)) || 'Etage';
    const roomName = r => (r && (r.name || r.id)) || 'Raum';
    function polyInside(pts, x, y) {
        let ins = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const a = pts[i], b = pts[j];
            if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / ((b.y - a.y) || 1e-9) + a.x) ins = !ins;
        }
        return ins;
    }
    function rectCorners(x, y, w, h, rotDeg) {
        const r = (rotDeg || 0) * DEG, c = Math.cos(r), s = Math.sin(r), hw = w / 2, hh = h / 2;
        return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(p => [x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c]);
    }
    function aabb(o) {
        const cs = rectCorners(+o.x, +o.y, +o.width || 24, +o.height || 24, o.rotation);
        return { l: Math.min.apply(null, cs.map(p => p[0])), r: Math.max.apply(null, cs.map(p => p[0])), t: Math.min.apply(null, cs.map(p => p[1])), b: Math.max.apply(null, cs.map(p => p[1])) };
    }
    // Platz im Zielraum (nur Projektdaten): möglichst nahe der Raummitte, ganz im Raum, ohne andere Objekte zu überdecken
    function findSpot(room, o) {
        const pts = (room.points || []).filter(p => p && Number.isFinite(+p.x) && Number.isFinite(+p.y)).map(p => ({ x: +p.x, y: +p.y }));
        if (pts.length < 3) return null;
        let A = 0, cx = 0, cy = 0;
        for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], k = p.x * q.y - q.x * p.y; A += k; cx += (p.x + q.x) * k; cy += (p.y + q.y) * k; }
        const mx = Math.abs(A) > 1e-6 ? cx / (3 * A) : pts.reduce((s, p) => s + p.x, 0) / pts.length;
        const my = Math.abs(A) > 1e-6 ? cy / (3 * A) : pts.reduce((s, p) => s + p.y, 0) / pts.length;
        const minX = Math.min.apply(null, pts.map(p => p.x)), maxX = Math.max.apply(null, pts.map(p => p.x));
        const minY = Math.min.apply(null, pts.map(p => p.y)), maxY = Math.max.apply(null, pts.map(p => p.y));
        const w = +o.width || 24, h = +o.height || 24, rot = o.rotation || 0;
        const others = [];
        LIST_NAMES.forEach(l => (Array.isArray(room[l]) ? room[l] : []).forEach(x => {
            if (!x || x === o || !validXY(x) || isWallType(x.type) || isCeilType(x.type) || FLAT_TYPES.indexOf(x.type) >= 0 || /teppich/.test(String(x.type))) return;
            others.push(aabb(x));
        }));
        const ceil = isCeilType(o.type);
        const step = Math.max(5, Math.min(20, Math.min(maxX - minX, maxY - minY) / 20));
        const cand = [[mx, my]];
        for (let x = minX + step / 2; x <= maxX; x += step) for (let y = minY + step / 2; y <= maxY; y += step) cand.push([x, y]);
        cand.sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my));
        const m = 2;                                                                        // kleiner Abstand zur Wand
        const fits = (x, y) => polyInside(pts, x, y) && rectCorners(x, y, w + m * 2, h + m * 2, rot).every(p => polyInside(pts, p[0], p[1]));
        let first = null;
        for (const c of cand) {
            if (!fits(c[0], c[1])) continue;
            if (!first) first = c;
            if (ceil) return { x: c[0], y: c[1] };
            const me = aabb({ x: c[0], y: c[1], width: w, height: h, rotation: rot });
            if (others.every(b => me.r <= b.l || me.l >= b.r || me.b <= b.t || me.t >= b.b)) return { x: c[0], y: c[1] };
        }
        return first ? { x: first[0], y: first[1], crowded: true } : null;
    }
    // Wandobjekt im (bereits geladenen) Zielraum an eine Wand hängen: längste Wand mit freier Stelle
    function mountInRoom(RD, o) {
        const walls = (RD.walls || []).map((w, i) => ({ w: w, i: i, len: Math.hypot(w.x2 - w.x1, w.y2 - w.y1) })).filter(x => x.len > (+o.width || 20) + 10);
        walls.sort((a, b) => b.len - a.len);
        for (const W of walls) {
            const busy = [];
            (RD.doors || []).concat(RD.windows || []).forEach(d => { if (d && d.wallIndex === W.i && Number.isFinite(d.t) && d.type !== 'dachluke') busy.push([d.t - (d.width || 80) / 2 / W.len, d.t + (d.width || 80) / 2 / W.len]); });
            LIST_NAMES.forEach(l => (Array.isArray(RD[l]) ? RD[l] : []).forEach(x => { if (x && x !== o && isWallType(x.type) && x.wallIndex === W.i && Number.isFinite(x.t)) busy.push([x.t - (x.width || 20) / 2 / W.len, x.t + (x.width || 20) / 2 / W.len]); }));
            const half = ((+o.width || 20) / 2 + 4) / W.len;
            const ok = t => t >= half && t <= 1 - half && busy.every(b => t + half <= b[0] || t - half >= b[1]);
            for (let k = 0; k <= 20; k++) for (const sg of (k ? [1, -1] : [1])) { const t = 0.5 + sg * k * 0.025; if (ok(t)) { mountOnWall(RD, o, W.i, t); return true; } }
        }
        return false;
    }
    // In einen anderen Raum wechseln (Editor-Ansicht wie beim Klick in der Seitenleiste; Etagenansicht bleibt erhalten)
    function openRoom(RD, roomId) {
        const room = project.rooms[roomId];
        if (RD.floorMode && typeof RD.enterFloorView === 'function') {
            if (typeof RD.exitFloorView === 'function') RD.exitFloorView({ silent: true });
            activeRoomId = roomId; importToEditor();
            RD.enterFloorView(room.floorId);
        } else {
            activeRoomId = roomId; importToEditor();
            try { if (typeof renderEditorProjectSidebar === 'function') renderEditorProjectSidebar(); } catch (e) { /* ignore */ }
        }
        try { if (typeof updateEditorTitle === 'function') updateEditorTitle(); } catch (e) { /* ignore */ }
    }
    // Umzug ausführen. mode: 'move' | 'copy'. Rückgabe: Fehlertext oder null
    function relocateObject(RD, type, obj, targetId, mode) {
        if (!hasProject() || typeof importToEditor !== 'function') return 'Der Umzug ist hier nicht möglich (Editor-Daten fehlen).';
        const srcId = activeRoomId, target = project.rooms[targetId];
        if (!target) return 'Der Zielraum wurde nicht gefunden.';
        if (String(targetId) === String(srcId)) return 'Das Objekt ist bereits in diesem Raum.';
        const cat = (typeof ROOM_OBJECT_CATEGORIES !== 'undefined' && ROOM_OBJECT_CATEGORIES[type]) || null;
        const listName = cat ? cat.list : (OBJ_LISTS.find(x => x[0] === type) || [])[1];
        if (!listName) return 'Dieses Element kann nicht umziehen.';
        const wallObj = isWallType(obj.type);
        const closed = !!target.isClosed && (target.points || []).length >= 3;
        if (wallObj && !closed) return '„' + roomName(target) + '“ hat noch keine geschlossenen Wände – ein Wandobjekt kann dort nicht hängen.';
        let spot = null;
        if (!wallObj) {
            if ((target.points || []).length >= 3) {
                spot = findSpot(target, obj);
                if (!spot && type !== 'garden') return '„' + objLabel(obj) + '“ passt nicht in „' + roomName(target) + '“ (zu groß für den Raum). Bitte vorher verkleinern.';
            }
        }
        // 1) aktuellen Raum sichern (offene Änderungen), Objekt (und verknüpfte Container) herausnehmen
        try { RD.saveRoom(srcId); } catch (e) { /* ignore */ }
        const list = RD.getRoomObjectList(type), at = list.indexOf(obj);
        if (at < 0) return 'Das Objekt wurde im aktuellen Raum nicht mehr gefunden.';
        const moved = JSON.parse(JSON.stringify(obj));
        const extra = [];                                                                   // verknüpfte Smart-Container
        let unlinked = false;
        if (mode === 'copy') {
            const pre = (cat && cat.idPrefix) || type;
            moved.id = dupId(pre);
            if ('deviceId' in moved) moved.deviceId = null;
            if (Array.isArray(moved.deviceBindings)) moved.deviceBindings = [];
            if ('linkedObjectId' in moved) moved.linkedObjectId = null;
        } else {
            list.splice(at, 1);
            if (type !== 'smart') {
                const sc = RD.getRoomObjectList('smart') || [];
                for (let i = sc.length - 1; i >= 0; i--) if (sc[i] && sc[i].linkedObjectId === obj.id) { extra.unshift({ o: JSON.parse(JSON.stringify(sc[i])), dx: (+sc[i].x) - (+obj.x), dy: (+sc[i].y) - (+obj.y) }); sc.splice(i, 1); }
            } else if (moved.linkedObjectId) { moved.linkedObjectId = null; unlinked = true; }
            global.hit = null;
            RD.exportFromEditor();                                                          // nur in die Projektdaten (gespeichert wird erst am Ende: ein Schritt)
        }
        delete moved.wallIndex; delete moved.t;
        moved.roomId = targetId;
        // 2) Zielraum öffnen, Objekt einsetzen und platzieren
        try { RD.hideContextMenu(); } catch (e) { /* ignore */ }
        openRoom(RD, targetId);
        const tl = RD.getRoomObjectList(type);
        if (wallObj) {
            tl.push(moved);
            if (!mountInRoom(RD, moved)) { const nb = nearestWall(RD, moved.x, moved.y); if (nb) mountOnWall(RD, moved, nb.i, 0.5); }
        } else {
            if (spot) { moved.x = Math.round(spot.x * 100) / 100; moved.y = Math.round(spot.y * 100) / 100; }
            tl.push(moved);
            try { if (CFG.keepInside !== false && typeof RD.__t3dKeepInside === 'function') RD.__t3dKeepInside(RD, moved, type); } catch (e) { /* ignore */ }
        }
        const sl = extra.length ? RD.getRoomObjectList('smart') : null;
        extra.forEach(x => {
            x.o.roomId = targetId; x.o.x = moved.x + x.dx; x.o.y = moved.y + x.dy;
            if (RD.isClosed && typeof RD.isPointInsideRoom === 'function' && !RD.isPointInsideRoom(x.o.x, x.o.y)) { x.o.x = moved.x; x.o.y = moved.y; }
            sl.push(x.o);
        });
        global.hit = { type: type, index: tl.length - 1 };
        try { RD.render(); } catch (e) { /* ignore */ }
        try { RD.saveRoom(targetId); } catch (e) { console.warn('[3D] Umzug speichern', e); }
        try { if (typeof updateEditorTitle === 'function') updateEditorTitle(); } catch (e) { /* ignore */ }
        const fl = project.floors[target.floorId];
        let msg = '„' + objLabel(moved) + '“ ' + (mode === 'copy' ? 'als Kopie angelegt in' : 'ist umgezogen nach') + ' „' + roomName(target) + '“ (' + floorName(fl) + ').';
        if (extra.length) msg += ' ' + (extra.length === 1 ? 'Der verknüpfte Smart-Container ist mitgezogen.' : extra.length + ' verknüpfte Smart-Container sind mitgezogen.');
        if (unlinked) msg += ' Die Verknüpfung mit dem Objekt im alten Raum wurde gelöst.';
        if (spot && spot.crowded) msg += ' Der Raum ist recht voll – bitte die Lage prüfen.';
        if (wallObj && wallOutside(moved)) msg += ' Bitte prüfen, ob die gewählte Wand eine Außenwand ist.';
        msg += ' Rückgängig wie gewohnt (Rückgängig-Knopf oder Strg + Z).';
        try { if (typeof RD.showNotice === 'function') RD.showNotice(msg); } catch (e) { /* ignore */ }
        return null;
    }
    function openObjectForm(RD, type, obj, anchor) {
        closePanel();
        const P = ensurePanel();
        panelCtx = { RD: RD, el: obj };
        P.replaceChildren();
        P.classList.add('h3d-wide');
        const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
        const head = mk('div', 't', 'Objekt – ' + objLabel(obj)); head.title = 'Fenster verschieben (an dieser Zeile ziehen)';
        P.appendChild(head);
        // --- Name ---
        const def = mvDef(obj.type);
        P.appendChild(mk('label', '', 'Name')).htmlFor = 'h3d-name';
        const name = document.createElement('input'); name.type = 'text'; name.id = 'h3d-name'; name.maxLength = 80;
        name.value = obj.customName || ''; name.placeholder = (def && def.label) || String(obj.type).replace(/_/g, ' ');
        name.addEventListener('input', () => {
            obj.customName = name.value.trim() || null;
            head.textContent = 'Objekt – ' + objLabel(obj);
            try { RD.render(); if (typeof updateEditorTitle === 'function') updateEditorTitle(); } catch (e) { /* ignore */ }
            clearTimeout(panelTimer); panelTimer = setTimeout(flushSave, 350);
        });
        P.appendChild(name);
        P.appendChild(mk('div', 'hint', 'Leer lassen = Standardname „' + name.placeholder + '“.'));
        // --- Umzug ---
        const box = mk('div', 'imgbox'); P.appendChild(box);
        box.appendChild(mk('div', 'sub', 'In anderen Raum umziehen'));
        if (!hasProject() || typeof importToEditor !== 'function') { box.appendChild(mk('div', 'info', 'Hier nicht verfügbar.')); }
        else {
            const cur = project.rooms[activeRoomId], curFloor = cur ? cur.floorId : null;
            const floors = Object.values(project.floors).filter(f => f && Array.isArray(f.rooms));
            const grid = mk('div', 'g2'); box.appendChild(grid);
            const c1 = mk('div', ''), c2 = mk('div', ''); grid.appendChild(c1); grid.appendChild(c2);
            c1.appendChild(mk('label', '', 'Etage')).htmlFor = 'h3d-mvfloor';
            c2.appendChild(mk('label', '', 'Raum')).htmlFor = 'h3d-mvroom';
            const fs = document.createElement('select'); fs.id = 'h3d-mvfloor'; c1.appendChild(fs);
            const rs = document.createElement('select'); rs.id = 'h3d-mvroom'; c2.appendChild(rs);
            floors.forEach(f => { const op = document.createElement('option'); op.value = f.id; op.textContent = floorName(f) + (String(f.id) === String(curFloor) ? ' (aktuell)' : ''); fs.appendChild(op); });
            const modes = mk('div', 'modes'); box.appendChild(modes);
            const radio = (val, text, tip) => {
                const l = mk('label', 'lock'); const r = document.createElement('input'); r.type = 'radio'; r.name = 'h3d-mvmode'; r.value = val; r.id = 'h3d-mv-' + val;
                l.appendChild(r); l.appendChild(document.createTextNode(' ' + text)); l.title = tip; modes.appendChild(l); return r;
            };
            const rMove = radio('move', 'Verschieben', 'Das Objekt verlässt diesen Raum. Die Zuordnung zum echten Gerät bleibt erhalten.');
            const rCopy = radio('copy', 'Kopie dorthin', 'Das Objekt bleibt hier; im Zielraum entsteht eine Kopie in gleicher Ausführung (ohne Geräte-Zuordnung).');
            rMove.checked = true;
            const info = mk('div', 'info'); box.appendChild(info);
            const go = mk('button', 'go', 'Umziehen'); go.type = 'button'; go.id = 'h3d-mvgo';
            const goRow = mk('div', 'row'); goRow.appendChild(go); box.appendChild(goRow);
            const fillRooms = () => {
                const f = project.floors[fs.value]; rs.replaceChildren();
                let any = false;
                (f && f.rooms || []).forEach(rid => {
                    const r = project.rooms[rid]; if (!r) return;
                    const op = document.createElement('option'); op.value = rid;
                    const here = String(rid) === String(activeRoomId);
                    op.textContent = roomName(r) + (here ? ' (aktueller Raum)' : ''); op.disabled = here; rs.appendChild(op);
                    if (!here && !any) { rs.value = rid; any = true; }
                });
                if (!rs.options.length) { const op = document.createElement('option'); op.value = ''; op.textContent = '– keine Räume –'; op.disabled = true; rs.appendChild(op); }
                upd();
            };
            const upd = () => {
                const copy = rCopy.checked, r = project.rooms[rs.value];
                const ok = !!r && String(rs.value) !== String(activeRoomId);
                go.disabled = !ok; go.textContent = copy ? 'Kopie anlegen' : 'Umziehen';
                info.className = 'info';
                info.textContent = !ok ? 'Bitte einen anderen Raum wählen.' : (copy
                    ? 'Im Raum „' + roomName(r) + '“ entsteht eine Kopie in gleicher Ausführung. Die Zuordnung zum echten Gerät wird nicht kopiert.'
                    : '„' + objLabel(obj) + '“ zieht nach „' + roomName(r) + '“ um – mit Farbe, Größe, Höhen und Geräte-Zuordnung. Anschließend wird der Raum geöffnet.');
            };
            fs.addEventListener('change', fillRooms); rs.addEventListener('change', upd);
            rMove.addEventListener('change', upd); rCopy.addEventListener('change', upd);
            fs.value = curFloor && project.floors[curFloor] ? curFloor : (floors[0] && floors[0].id);
            fillRooms();
            go.addEventListener('click', () => {
                clearTimeout(panelTimer); panelTimer = 0;
                let err = null;
                try { err = relocateObject(RD, type, obj, rs.value, rCopy.checked ? 'copy' : 'move'); } catch (e) { console.warn('[3D] Umzug', e); err = 'Der Umzug hat nicht geklappt: ' + (e && e.message ? e.message : e); }
                if (err) { info.className = 'info warn'; info.textContent = err; return; }
                panelCtx = null; P.style.display = 'none';
            });
        }
        const row = mk('div', 'row');
        const bc = mk('button', '', 'Schließen'); bc.type = 'button'; bc.id = 'h3d-close';
        bc.addEventListener('click', closePanel);
        row.appendChild(bc); P.appendChild(row);
        P.style.display = 'block';
        const w = P.offsetWidth || 360, h = P.offsetHeight || 260, a = anchor || { x: 200, y: 120 };
        P.style.left = Math.max(8, Math.min(a.x, window.innerWidth - w - 8)) + 'px';
        P.style.top = Math.max(56, Math.min(a.y, window.innerHeight - h - 8)) + 'px';
        name.focus(); name.select();
    }
    // Stift ✎ im Kontextmenü: statt der einfachen Namensabfrage das Formular öffnen
    function patchRenameButton(RD, type, index) {
        if (!RD.contextMenuEl || RD.isDesignerMode || !OBJ_LISTS.some(x => x[0] === type)) return;
        const old = Array.prototype.find.call(RD.contextMenuEl.children, b => b.tagName === 'BUTTON' && b.textContent === '✎');
        if (!old) return;
        const obj = elementOf(RD, type, index).el; if (!obj) return;
        const b = old.cloneNode(true);                                                     // ohne den alten Klick (prompt)
        b.title = 'Name und Raum: umbenennen oder in einen anderen Raum / eine andere Etage umziehen';
        b.setAttribute('aria-label', 'Name und Raum');
        b.addEventListener('click', ev => {
            ev.stopPropagation();
            const r = RD.contextMenuEl.getBoundingClientRect();
            RD._closingByButton = true; try { RD.hideContextMenu(); } finally { RD._closingByButton = false; }
            openObjectForm(RD, type, obj, { x: r.left, y: r.bottom + 6 });
        });
        old.replaceWith(b);
    }
    function addWallSideButton(RD, type, index) {
        if (typeof RD.addContextButton !== 'function' || !RD.contextMenuEl || !RD.isClosed) return;
        const el = elementOf(RD, type, index).el;
        if (!el || !isSideType(el.type)) return;
        const title = () => 'Wandseite: ' + (wallOutside(el) ? 'außen' : 'innen') + ' – klicken wechselt nach ' + (wallOutside(el) ? 'innen' : 'außen');
        let btn = null;
        RD.addContextButton('⇄', () => {
            if (wallOutside(el)) delete el.wallSide; else el.wallSide = 'aussen';
            let wi = el.wallIndex, t = el.t;
            if (!(Number.isInteger(wi) && RD.walls && RD.walls[wi] && Number.isFinite(t))) { const nb = nearestWall(RD, el.x, el.y); if (nb) { wi = nb.i; t = nb.t; } }
            if (Number.isInteger(wi)) mountOnWall(RD, el, wi, t);
            if (btn) { btn.title = title(); btn.setAttribute('aria-label', title()); }
            RD.render();
            try { if (typeof updateEditorTitle === 'function') updateEditorTitle(); } catch (e) { /* ignore */ }
        }, false);
        btn = RD.contextMenuEl.lastElementChild;
        if (btn) { btn.title = title(); btn.setAttribute('aria-label', title()); }
        widenMenu(RD);
    }
    function addHeightButton(RD, type, index) {
        const e = elementOf(RD, type, index);
        if (!e.kind || !e.el || !heightSpec(e.kind, e.el, RD) || typeof RD.addContextButton !== 'function' || !RD.contextMenuEl) return;
        const spec = heightSpec(e.kind, e.el, RD);
        RD.addContextButton(spec && spec.glyph ? spec.glyph : '↕', () => {
            const r = RD.contextMenuEl.getBoundingClientRect();
            openHeightPanel(RD, e.kind, e.el, { x: r.left, y: r.bottom + 6 });
        }, true);
        const b = RD.contextMenuEl.lastElementChild;
        if (b) b.title = e.kind === 'object' ? 'Maße einstellen: Breite, Länge, Höhe, Unterkante' + (e.el && e.el.type === 'bilderrahmen' ? ' und Bild' : '') : 'Höhe und Montagehöhe (3D) einstellen';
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
                if (o && o.id) map[o.id] = { zCm: o.zCm, hCm: o.hCm, wallIndex: o.wallIndex, markisePos: o.markisePos, el: o };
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
            (r.doors || []).forEach(d => { const it = d.item || {}; src.doors.push({ type: it.type, seg: d.wall, x: d.cx, y: d.cy, width: d.width, hinge: it.hinge, side: it.side, open: isOpen(it), hCm: it.hCm, color: it.design && it.design.blatt && it.design.blatt.color, model: it.blattModell }); });
            (r.windows || []).forEach(w => { const it = w.item || {}; src.windows.push({ type: it.type, seg: w.wall, x: w.cx, y: w.cy, width: w.width, hinge: it.hinge, side: it.side, open: isOpen(it), zCm: it.zCm, hCm: it.hCm, rol: !!it.hasRolladen, rolPos: (L && L.rolladen) ? L.rolladen(it) : num(it.rolladenPos), frame: it.color, sprV: it.sprossenV, sprH: it.sprossenH }); });
            (r.scenery || []).forEach(o => {
                const h = raw[o.id] || {};
                src.objects.push({ kind: o.kind, type: o.type, x: o.x, y: o.y, w: o.w, h: o.h, rot: o.rot, zCm: h.zCm, hCm: h.hCm, color: o.color, icon: o.icon,
                    lit: (L && L.isOn) ? !!L.isOn(o) : !!(o.state && o.state.on), bright: (L && L.brightness) ? L.brightness(o) : null, label: o.name,
                    pos: o.type === 'markise' ? awningPos({ id: o.id, markisePos: h.markisePos }) : undefined, el: h.el, id: o.id });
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
                if (FL.on && obj && STAIR_TYPES[obj.type] && CFG.detail !== 0) return;          // 3.9: keine 2D-Treppensymbole im 3D-Boden-Bild
                if (FL.on && obj && obj.type && isElevated({ type: obj.type, zCm: info.zCm })) a = alpha * 0.3;      // erhöhtes Objekt (auch Markise): dezenter Fußabdruck
                if (obj && L_TYPES[obj.type]) { drawLView(c, S, k, obj, a, hl, info.el); return; }                  // 3.4: L-Form
                if (obj && obj.type === 'lautsprecher') oo = Object.assign({}, oo, { type: 'lautsprecher_eckig' });      // Gehäuse statt Säule: eckig
                else if (obj && ROUND_NEW[obj.type]) oo = Object.assign({}, oo, { type: 'pflanze', icon: (oo.icon && oo.icon !== '\u2756') ? oo.icon : NEW_ICONS[obj.type] });
                else if (obj && NEW_ICONS[obj.type] && (!oo.icon || oo.icon === '\u2756')) oo = Object.assign({}, oo, { icon: NEW_ICONS[obj.type] });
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
            '#h3d-panel{position:fixed;z-index:2147482000;display:none;width:300px;max-width:92vw;box-sizing:border-box;padding:12px 14px;border-radius:10px;background:#121212;color:#fff;border:1px solid rgba(255,255,255,.28);font:13px Arial,sans-serif;box-shadow:0 18px 48px rgba(0,0,0,.75),0 0 0 1px rgba(0,0,0,.6)}',
            '#h3d-panel .t{font-weight:700;font-size:14px;margin-bottom:8px}#h3d-panel label{display:block;margin:8px 0 3px;opacity:.8}',
            '#h3d-panel input{width:100%;box-sizing:border-box;padding:6px 8px;background:#222;color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:6px;font:inherit}',
            '#h3d-panel .info{margin-top:9px;line-height:1.4;opacity:.85}#h3d-panel .warn{color:#ffb86c}#h3d-panel .row{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}',
            '#h3d-panel button{background:#333;color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:6px;padding:6px 11px;cursor:pointer;font:inherit}',
            '#h3d-panel.h3d-wide{width:360px}#h3d-panel .g2{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}#h3d-panel .g2 .full{grid-column:1/-1}',
            '#h3d-panel select{width:100%;box-sizing:border-box;padding:6px 8px;background:#222;color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:6px;font:inherit}',
            '#h3d-panel .hint{font-size:12px;opacity:.65;margin-top:4px}#h3d-panel .sub{font-weight:700;margin-top:4px}#h3d-panel .modes{display:flex;gap:16px;flex-wrap:wrap}#h3d-panel .row button.go{background:#7a1010;border-color:rgba(255,90,90,.6)}#h3d-panel button:disabled{opacity:.45;cursor:not-allowed}',
            '#h3d-panel .lock{display:flex;align-items:center;gap:6px;margin:10px 0 0;opacity:.9;cursor:pointer}#h3d-panel .lock input{width:auto}',
            '#h3d-panel .imgbox{margin-top:10px;padding-top:6px;border-top:1px solid rgba(255,255,255,.15)}#h3d-panel .imgrow{display:flex;gap:10px;align-items:center}',
            '#h3d-panel .thumb{width:72px;height:54px;object-fit:cover;border-radius:4px;border:1px solid rgba(255,255,255,.3);background:#000}#h3d-panel .imgcol{display:flex;flex-direction:column;gap:6px}',
            '#h3d-panel .imgst{margin-top:6px;font-size:12px;opacity:.8}#h3d-panel .imgfit{margin-top:8px}',
            '@media(pointer:coarse){#h3d-panel input,#h3d-panel select,#h3d-panel button{min-height:40px}}',
            'body:not(.editor-mode) #h3d-panel{display:none!important}',
            '#t3d-searchbar{flex:0 0 auto;position:relative;z-index:7;padding:12px 16px 10px;background:rgba(18,2,2,.55);border-bottom:1px solid rgba(255,0,0,.2);transition:box-shadow .2s}',
            '#t3d-searchbar.scrolled{box-shadow:0 8px 14px -8px rgba(0,0,0,.95),0 1px 0 rgba(255,0,0,.28)}',
            '#t3d-search{display:flex;align-items:center;gap:6px;margin:0;padding:0 6px 0 10px;height:40px;box-sizing:border-box;border-radius:8px;background:#120404;border:1px solid rgba(255,0,0,.38);transition:border-color .15s,box-shadow .15s}',
            '#t3d-search:focus-within{border-color:rgba(255,80,80,.9);box-shadow:0 0 0 2px rgba(255,40,40,.22),0 0 10px rgba(255,0,0,.25)}',
            '#t3d-search .ico{color:rgba(255,255,255,.55);font-size:17px;line-height:1;transform:scaleX(-1)}',
            '#t3d-search input{flex:1;min-width:0;height:100%;background:transparent;border:0;outline:0;color:#fff;font:14px "Segoe UI",Roboto,Arial,sans-serif;padding:0}',
            '#t3d-search input::placeholder{color:rgba(255,255,255,.45)}#t3d-search input::-webkit-search-cancel-button{display:none}',
            '#t3d-search .clr{display:none;flex:0 0 auto;width:30px;height:30px;border:0;border-radius:6px;background:transparent;color:rgba(255,255,255,.7);cursor:pointer;font-size:13px}',
            '#t3d-search.has .clr{display:block}#t3d-search .clr:hover,#t3d-search .clr:focus-visible{background:rgba(255,0,0,.25);color:#fff;outline:0}',
            '#t3d-search-info{margin:7px 2px 0;font:12px "Segoe UI",Roboto,Arial,sans-serif;color:rgba(255,220,220,.75)}#t3d-search-info.none{color:#ffb86c}',
            '#editor-sidebar-content .t3d-hide{display:none!important}',
            '@media(pointer:coarse){#t3d-search{height:46px}#t3d-search .clr{width:40px;height:40px}}'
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

    // ==================================================================
    // 3.4: Neue Objekte (Ecksofa, Design-Bereich, Smart Speaker) und 2D-Darstellung der L-Form
    // ==================================================================
    const NEW_ICONS = { ecksofa: '\uD83D\uDECB\uFE0F', bilderrahmen: '\uD83D\uDDBC\uFE0F', spiegel: '\uD83E\uDE9E', wanduhr: '\uD83D\uDD70\uFE0F', zimmerpflanze: '\uD83E\uDEB4', vase: '\uD83C\uDFFA', smartspeaker: '\uD83D\uDD0A', treppe_ecke: '\uD83E\uDE9C' };
    const ROUND_NEW = { zimmerpflanze: 1, vase: 1, smartspeaker: 1 };
    const NEW_DEFS = [
        ['furniture_ecksofa', { cat: 'furniture', type: 'ecksofa', label: 'Ecksofa', w: 110, h: 88, icon: NEW_ICONS.ecksofa, color: '#8aafc0' }],
        ['design_bilderrahmen', { cat: 'furniture', type: 'bilderrahmen', label: 'Bilderrahmen', w: 32, h: 1.8, icon: NEW_ICONS.bilderrahmen, color: '#8a6a4a' }],
        ['design_spiegel', { cat: 'furniture', type: 'spiegel', label: 'Spiegel', w: 20, h: 1.8, icon: NEW_ICONS.spiegel, color: '#aab2bd' }],
        ['design_wanduhr', { cat: 'furniture', type: 'wanduhr', label: 'Wanduhr', w: 12, h: 1.8, icon: NEW_ICONS.wanduhr, color: '#3b3b40' }],
        ['design_zimmerpflanze', { cat: 'furniture', type: 'zimmerpflanze', label: 'Zimmerpflanze', w: 16, h: 16, icon: NEW_ICONS.zimmerpflanze, color: '#6faa72', shape: 'circle' }],
        ['design_vase', { cat: 'furniture', type: 'vase', label: 'Bodenvase', w: 8, h: 8, icon: NEW_ICONS.vase, color: '#e8ecf4', shape: 'circle' }],
        ['device_smartspeaker', { cat: 'device', type: 'smartspeaker', label: 'Smart Speaker', w: 6, h: 6, icon: NEW_ICONS.smartspeaker, color: '#6e7480', shape: 'circle' }],
        ['furniture_treppe_ecke', { cat: 'furniture', type: 'treppe_ecke', label: 'Treppe mit Ecke', w: 100, h: 100, icon: NEW_ICONS.treppe_ecke, color: '#9a9a9a' }]
    ];
    function registerCatalog() {
        if (typeof ROOM_OBJECT_CATALOG === 'undefined') return false;
        const C = ROOM_OBJECT_CATALOG, B = (typeof ROOM_OBJECT_BY_TYPE !== 'undefined') ? ROOM_OBJECT_BY_TYPE : null;
        NEW_DEFS.forEach(e => { if (!C[e[0]]) C[e[0]] = e[1]; if (B && !B[e[1].type]) B[e[1].type] = C[e[0]]; });
        const sp = C.device_lautsprecher;
        if (sp && sp.shape === 'circle') { delete sp.shape; sp.w = 10; sp.h = 11; }                  // Lautsprecher: eckiges Gehäuse mit runden Membranen, keine Säule
        return true;
    }
    // ---- Sidebar: Eintrag „Ecksofa“, Bereich „Design“, Eintrag „Smart Speaker“ (zur Laufzeit, ohne index.html zu ändern) ----
    function installSidebar() {
        if (installSidebar.done) return true;
        const cont = document.getElementById('editor-sidebar-content'); if (!cont) return false;
        const furn = cont.querySelector('.category[data-cat="furniture"]'); if (!furn) return false;
        if (typeof ROOM_OBJECT_CATALOG === 'undefined' || !ROOM_OBJECT_CATALOG.design_bilderrahmen) return false;
        const prepared = !!document.getElementById('sticky-cat-style') && furn.dataset.prepared === '1';       // die Seitenleiste hat ihre festen Köpfe schon gebaut
        const mkItem = (key, text) => { const d = document.createElement('div'); d.className = 'item'; d.setAttribute('data-type', key); d.textContent = text; d.setAttribute('data-t3d', '1'); return d; };
        const wire = item => item.addEventListener('click', () => {
            document.querySelectorAll('.item').forEach(i => i.classList.remove('active')); item.classList.add('active');
            const RD = getRD(); if (RD && typeof RD.setTool === 'function') RD.setTool('object', item.getAttribute('data-type'));
        });
        const after = (ref, item) => { if (ref && ref.parentNode) ref.parentNode.insertBefore(item, ref.nextSibling); wire(item); return item; };
        if (!cont.querySelector('[data-type="furniture_ecksofa"]')) after(cont.querySelector('[data-type="furniture_sofa"]'), mkItem('furniture_ecksofa', 'Ecksofa (L-Form)'));
        if (!cont.querySelector('[data-type="device_smartspeaker"]')) after(cont.querySelector('[data-type="device_lautsprecher"]'), mkItem('device_smartspeaker', 'Smart Speaker (rund)'));
        if (!cont.querySelector('.category[data-cat="design"]')) {
            const cat = document.createElement('div'); cat.className = 'category'; cat.setAttribute('data-cat', 'design');
            const head = document.createElement('div'); head.className = 'category-header'; head.textContent = '\uD83D\uDDBC\uFE0F Design';
            const body = document.createElement('div'); body.className = 'category-content';
            const sub = t => { const d = document.createElement('div'); d.className = 'item-subhead'; d.setAttribute('style', 'padding:8px 10px 2px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;opacity:.55;pointer-events:none;'); d.textContent = t; return d; };
            const groups = [['Wand', [['design_bilderrahmen', 'Bilderrahmen (mit Bild)'], ['design_spiegel', 'Spiegel'], ['design_wanduhr', 'Wanduhr']]], ['Boden', [['design_zimmerpflanze', 'Zimmerpflanze'], ['design_vase', 'Bodenvase']]]];
            groups.forEach(g => {
                const items = g[1].map(i => { const it = mkItem(i[0], i[1]); wire(it); return it; });
                if (prepared) { const grp = document.createElement('div'); grp.className = 'item-group'; grp.appendChild(sub(g[0])); items.forEach(i => grp.appendChild(i)); body.appendChild(grp); }
                else { body.appendChild(sub(g[0])); items.forEach(i => body.appendChild(i)); }
            });
            if (prepared) { const anc = document.createElement('div'); anc.className = 'cat-anchor'; cat.appendChild(anc); cat.dataset.prepared = '1'; }
            cat.appendChild(head); cat.appendChild(body);
            if (prepared) { const gap = document.createElement('div'); gap.className = 'cat-gap'; cat.appendChild(gap); }
            furn.parentNode.insertBefore(cat, furn.nextSibling);
            // „Design“ steht direkt hinter „Möbel“; die Seitenleiste berechnet ihre festen Köpfe neu
            try { window.dispatchEvent(new Event('resize')); } catch (e) { /* ignore */ }
        }
        installSidebar.done = true; return true;
    }

    // ---- 3.5: Elemente alphabetisch sortieren + Suchfeld über alle Elemente ------------------------------
    //   Sortiert wird innerhalb jeder Unterkategorie (Wohnen, Küche, Lampen …); die Reihenfolge der Bereiche bleibt.
    //   Das Suchfeld filtert über alle Bereiche: Treffer in Name, Bereich oder Unterkategorie; Umlaute egal (ae = ä).
    const normTxt = s => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const SEARCH_SYN = { tv: 'fernseher', licht: 'lampe leuchte', lampe: 'leuchte', couch: 'sofa', wc: 'toilette', klo: 'toilette', kuehl: 'kuehlschrank', heizung: 'heizkoerper', treppe: 'stufen', bild: 'bilderrahmen', pflanze: 'pflanze', piano: 'klavier', ofen: 'kamin backofen', computer: 'pc', box: 'lautsprecher' };
    function sortRun(container) {
        const kids = Array.from(container.children);
        let run = [];
        const flush = () => {
            if (run.length > 1) {
                const anchor = run[run.length - 1].nextSibling, sorted = run.slice().sort((a, b) => a.textContent.trim().localeCompare(b.textContent.trim(), 'de', { sensitivity: 'base', numeric: true }));
                sorted.forEach(n => container.insertBefore(n, anchor));
            }
            run = [];
        };
        kids.forEach(k => { if (k.classList && k.classList.contains('item') && k.hasAttribute('data-type')) run.push(k); else flush(); });
        flush();
    }
    function sortSidebar() {
        const panel = document.querySelector('#editor-sidebar-content .sidebar-panel[data-panel="tab1"]'); if (!panel) return false;
        panel.querySelectorAll('.category').forEach(cat => {
            if (cat.getAttribute('data-cat') === 'visual') return;
            const content = cat.querySelector(':scope > .category-content'); if (!content) return;
            sortRun(content); content.querySelectorAll(':scope > .item-group').forEach(sortRun);
        });
        return true;
    }
    function installSidebarTools() {
        if (installSidebarTools.done) return true;
        const panel = document.querySelector('#editor-sidebar-content .sidebar-panel[data-panel="tab1"]');
        if (!panel || !installSidebar.done) return false;
        const cont = document.getElementById('editor-sidebar-content');
        if (cont && !cont.querySelector('[data-type="furniture_treppe_ecke"]')) {                                     // neue Ecktreppe direkt hinter „Treppe“
            const ref = cont.querySelector('[data-type="furniture_treppe"]');
            if (ref && ref.parentNode) {
                const d = document.createElement('div'); d.className = 'item'; d.setAttribute('data-type', 'furniture_treppe_ecke'); d.setAttribute('data-t3d', '1'); d.textContent = 'Treppe mit Ecke (L-Form)';
                d.addEventListener('click', () => { document.querySelectorAll('.item').forEach(i => i.classList.remove('active')); d.classList.add('active'); const RD = getRD(); if (RD && typeof RD.setTool === 'function') RD.setTool('object', 'furniture_treppe_ecke'); });
                ref.parentNode.insertBefore(d, ref.nextSibling);
            }
        }
        sortSidebar();
        const box = document.createElement('div'); box.id = 't3d-search'; box.setAttribute('role', 'search');
        const ic = document.createElement('span'); ic.className = 'ico'; ic.setAttribute('aria-hidden', 'true'); ic.textContent = '\u2315';
        const inp = document.createElement('input'); inp.type = 'search'; inp.id = 't3d-search-input'; inp.placeholder = 'Element suchen …'; inp.autocomplete = 'off'; inp.spellcheck = false; inp.setAttribute('aria-label', 'Elemente suchen und filtern');
        const clr = document.createElement('button'); clr.type = 'button'; clr.className = 'clr'; clr.textContent = '\u2715'; clr.title = 'Suche löschen'; clr.setAttribute('aria-label', 'Suche löschen');
        const info = document.createElement('div'); info.id = 't3d-search-info'; info.setAttribute('aria-live', 'polite');
        box.appendChild(ic); box.appendChild(inp); box.appendChild(clr);
        // 3.5.1: Das Suchfeld steht wie eine Hauptkategorie fest oben – es liegt AUSSERHALB des scrollenden Inhalts
        //   (zwischen den Reitern und #editor-sidebar-content) und ist nur beim Reiter „Elemente & Werkzeuge“ sichtbar.
        const bar = document.createElement('div'); bar.id = 't3d-searchbar';
        bar.appendChild(box); bar.appendChild(info);
        if (cont && cont.parentNode) cont.parentNode.insertBefore(bar, cont); else { panel.insertBefore(info, panel.firstChild); panel.insertBefore(box, panel.firstChild); }
        const syncBar = () => {
            const shown = panel.style.display !== 'none' && getComputedStyle(panel).display !== 'none';
            bar.style.display = shown ? '' : 'none';
            bar.classList.toggle('scrolled', !!cont && cont.scrollTop > 2);
        };
        document.querySelectorAll('#editor-sidebar-tabs button').forEach(b => b.addEventListener('click', () => setTimeout(syncBar, 0)));
        if (window.MutationObserver) new MutationObserver(syncBar).observe(panel, { attributes: true, attributeFilter: ['style', 'class'] });
        if (cont) cont.addEventListener('scroll', () => bar.classList.toggle('scrolled', cont.scrollTop > 2), { passive: true });
        syncBar();
        let saved = null;
        const cats = () => Array.from(panel.querySelectorAll(':scope > .category')).filter(c => c.getAttribute('data-cat') !== 'visual');
        // Stapelhöhen der festen Kategorie-Köpfe neu setzen (wie die Seitenleiste selbst) – ohne „resize“, das würde die Zeichenfläche leeren
        const relayout = () => {
            try {
                let acc = 0;
                Array.from(panel.children).filter(k => k.classList.contains('category')).forEach(cat => {
                    const head = cat.querySelector(':scope > .category-header'), hh = head ? head.getBoundingClientRect().height : 0;
                    if (!hh) return;
                    cat.style.setProperty('--stack', acc + 'px'); cat.style.setProperty('--stack2', (acc + hh) + 'px'); acc += hh;
                });
            } catch (e) { /* ignore */ }
        };
        function apply() {
            const raw = normTxt(inp.value), words = raw ? raw.split(' ').filter(Boolean) : [];
            box.classList.toggle('has', !!inp.value);
            const vis = panel.querySelector(':scope > .category[data-cat="visual"]');
            if (!words.length) {
                panel.querySelectorAll('.t3d-hide').forEach(n => n.classList.remove('t3d-hide'));
                if (saved) { cats().forEach(c => c.classList.toggle('open', saved.has(c))); saved = null; }
                info.textContent = ''; info.style.display = 'none'; relayout(); if (cont) cont.scrollTop = 0; return;
            }
            if (!saved) saved = new Set(cats().filter(c => c.classList.contains('open')));
            if (cont) cont.scrollTop = 0;                                                                  // Treffer stehen oben
            let total = 0;
            cats().forEach(cat => {
                const head = cat.querySelector(':scope > .category-header'), catTxt = normTxt(head ? head.textContent : '');
                let hits = 0;
                const groups = Array.from(cat.querySelectorAll('.item-group'));
                const items = Array.from(cat.querySelectorAll('.item[data-type]'));
                const subOf = it => { let n = it.previousElementSibling; while (n && !(n.classList && n.classList.contains('item-subhead'))) n = n.previousElementSibling; return n; };
                items.forEach(it => {
                    const sub = subOf(it), hay = normTxt(it.textContent) + ' ' + normTxt(it.getAttribute('data-type').replace(/^[a-z]+_/, '')) + ' ' + catTxt + ' ' + normTxt(sub ? sub.textContent : '');
                    const ok = words.every(w => hay.indexOf(w) >= 0 || (SEARCH_SYN[w] && SEARCH_SYN[w].split(' ').some(v => hay.indexOf(v) >= 0)));
                    it.classList.toggle('t3d-hide', !ok); if (ok) hits++;
                });
                groups.forEach(g => g.classList.toggle('t3d-hide', !g.querySelector('.item[data-type]:not(.t3d-hide)')));
                cat.querySelectorAll(':scope > .category-content > .item-subhead').forEach(sh => {           // flache Liste (ohne Gruppen)
                    let n = sh.nextElementSibling, any = false; while (n && !(n.classList.contains('item-subhead'))) { if (n.matches('.item[data-type]:not(.t3d-hide)')) any = true; n = n.nextElementSibling; }
                    sh.classList.toggle('t3d-hide', !any);
                });
                cat.classList.toggle('t3d-hide', !hits);
                if (hits) cat.classList.add('open');
                total += hits;
            });
            if (vis) vis.classList.add('t3d-hide');
            info.style.display = 'block';
            info.textContent = total ? (total === 1 ? '1 Element gefunden' : total + ' Elemente gefunden') : 'Kein Element gefunden – anderen Begriff versuchen.';
            info.classList.toggle('none', !total);
            relayout();
        }
        inp.addEventListener('input', apply);
        inp.addEventListener('keydown', e => {
            e.stopPropagation();
            if (e.key === 'Escape') { inp.value = ''; apply(); inp.blur(); }
            if (e.key === 'Enter') { const first = panel.querySelector('.item[data-type]:not(.t3d-hide)'); const cat = first && first.closest('.category'); if (first && cat && !cat.classList.contains('t3d-hide')) { first.click(); inp.blur(); } }
        });
        clr.addEventListener('click', () => { inp.value = ''; apply(); inp.focus(); });
        info.style.display = 'none';
        installSidebarTools.done = true;
        relayout();
        return true;
    }

    // ---- Ecksofa in 2D (L-Form): Editor und Ansicht ----------------------------------
    function lPolyUnits(o, w, h, type) {                                                   // Umriss in Weltmaßen (Einheiten), um die Mitte, ungedreht
        const Wc = (w || (num(o.width) || 110)) * CM, Dc = (h || (num(o.height) || 88)) * CM;
        return lOutlineOf(type || o.type || 'ecksofa', Wc, Dc, o).map(q => [q[0] / CM, q[1] / CM]);
    }
    // Ecktreppe in 2D: Stufenkanten, Lauflinie mit Pfeil (zeigt nach oben); nach unten: gestrichelt (Öffnung)
    function drawStair2D(ctx, el, Wu, Du, k, alpha) {
        const g = stairGeom('treppe_ecke', Wu * CM, Du * CM, pickN(el && el.hCm, 240), el || {}), f = 1 / CM * k;
        ctx.save(); ctx.globalAlpha = alpha === undefined ? 1 : alpha; ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        if (g.down && stairMode(el || {}) !== 'both') ctx.setLineDash([4, 3]);
        g.steps.forEach(s => { if (s.poly) { ctx.beginPath(); s.poly.forEach((p, i) => { if (i) ctx.lineTo(p[0] * f, p[1] * f); else ctx.moveTo(p[0] * f, p[1] * f); }); ctx.closePath(); ctx.stroke(); } else ctx.strokeRect(s.x0 * f, s.y0 * f, (s.x1 - s.x0) * f, (s.y1 - s.y0) * f); });
        ctx.setLineDash([]);
        const r = g.rails[0], L = stairDims(Wu * CM, Du * CM, el || {}), off = L.b / 2;
        const line = r.map(p => { let x = p[0], y = p[1]; if (Math.abs(x - L.s * (Wu * CM / 2 - L.b)) < 0.01) x += L.s * off; if (Math.abs(y - (-Du * CM / 2 + L.b)) < 0.01) y -= off; return [x * f, y * f]; });
        line.unshift([line[0][0], Du * CM / 2 * f]);
        const both = stairMode(el || {}) === 'both';
        const pts = (g.down && !both) ? line.slice().reverse() : line;
        if (both) {                                                                                     // 3.8: zusätzlich Lauf nach unten (gestrichelt, Pfeil zurück zum Antritt)
            const dn = line.slice().reverse(), sh = 5 * k;
            const q = dn.map(p => [p[0] - L.s * sh, p[1] + sh]);
            ctx.save(); ctx.strokeStyle = 'rgba(255,210,122,0.75)'; ctx.lineWidth = 1.3; ctx.setLineDash([4, 3]); ctx.beginPath(); q.forEach((p, i) => { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke(); ctx.setLineDash([]);
            const a2 = q[q.length - 2], b2 = q[q.length - 1], an2 = Math.atan2(b2[1] - a2[1], b2[0] - a2[0]); ctx.fillStyle = 'rgba(255,210,122,0.85)';
            ctx.beginPath(); ctx.moveTo(b2[0], b2[1]); ctx.lineTo(b2[0] - Math.cos(an2 - 0.45) * 6, b2[1] - Math.sin(an2 - 0.45) * 6); ctx.lineTo(b2[0] - Math.cos(an2 + 0.45) * 6, b2[1] - Math.sin(an2 + 0.45) * 6); ctx.closePath(); ctx.fill(); ctx.restore();
        }
        ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 1.6; ctx.beginPath(); pts.forEach((p, i) => { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke();
        ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], 2.6, 0, Math.PI * 2); ctx.fill();
        const a = pts[pts.length - 2], b = pts[pts.length - 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), hl = 7;
        ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] - Math.cos(ang - 0.45) * hl, b[1] - Math.sin(ang - 0.45) * hl); ctx.lineTo(b[0] - Math.cos(ang + 0.45) * hl, b[1] - Math.sin(ang + 0.45) * hl); ctx.closePath(); ctx.fill();
        ctx.restore();
    }
    function pointInPoly2(x, y, p) {
        let inside = false;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (((a[1] > y) !== (b[1] > y)) && (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0])) inside = !inside; }
        return inside;
    }
    function distPoly2(x, y, p) {
        let best = Infinity;
        for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l2, 0, 1) : 0; best = Math.min(best, Math.hypot(x - (a[0] + dx * t), y - (a[1] + dy * t))); }
        return best;
    }
    function inLShape(o, wx, wy, slack) {
        const a = -((o.rotation || 0) * DEG), dx = wx - o.x, dy = wy - o.y, lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a), poly = lPolyUnits(o);
        return pointInPoly2(lx, ly, poly) || distPoly2(lx, ly, poly) <= slack;
    }
    function drawLEditor(RD, noSelection, mute) {
        const ctx = RD.ctx; if (!ctx) return;
        const list = typeof RD.getRoomObjectList === 'function' ? RD.getRoomObjectList('furniture') : RD.furniture, sel = (!noSelection && global.hit && global.hit.type === 'furniture') ? global.hit : null;
        (list || []).forEach((o, i) => {
            if (!o || !L_TYPES[o.type] || !Number.isFinite(o.x) || !Number.isFinite(o.y)) return;
            if (mute && STAIR_TYPES[o.type] && CFG.detail !== 0) return;                     // 3.9: 3D-Boden-Bild: Treppe steht als Körper da
            const def = (typeof global.roomObjectDef === 'function') ? global.roomObjectDef(o.type) : null, poly = lPolyUnits(o), selected = !!sel && sel.index === i, rot = (o.rotation || 0) * DEG;
            ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(rot); ctx.beginPath(); poly.forEach((q, k) => { if (k) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.closePath();
            ctx.globalAlpha = 0.38; ctx.fillStyle = o.color || (def && def.color) || '#8aafc0'; ctx.fill(); ctx.globalAlpha = 1;
            ctx.lineWidth = selected ? 2.5 : 1.5; ctx.lineJoin = 'round'; ctx.strokeStyle = selected ? '#66aaff' : 'rgba(255,255,255,0.85)'; ctx.stroke();
            if (o.type === 'treppe_ecke') { try { drawStair2D(ctx, o, o.width || 100, o.height || 100, 1); } catch (e) { /* ignore */ } }
            ctx.restore();
            if (mute) return;
            if (o.type === 'treppe_ecke') { if (selected && typeof RD.drawSelectionName === 'function') RD.drawSelectionName(ctx, o.customName || (def && def.label) || 'Treppe', o.x, o.y + Math.max(o.width || 100, o.height || 100) / 2 + 14); return; }
            const L = lDims((o.width || 110) * CM, (o.height || 88) * CM, o), W = (o.width || 110), D = (o.height || 88), lx = L.s * (W / 2 - L.tB / CM / 2), ly = -D / 2 + L.tA / CM / 2, cr = Math.cos(rot), sr = Math.sin(rot);
            ctx.save(); ctx.translate(o.x + lx * cr - ly * sr, o.y + lx * sr + ly * cr);
            const fs = Math.max(10, Math.min(26, Math.min(L.tA, L.tB) / CM * 0.7)); ctx.font = fs + "px 'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff'; ctx.fillText(NEW_ICONS.ecksofa, 0, 1); ctx.restore();
            if (selected && typeof RD.drawSelectionName === 'function') RD.drawSelectionName(ctx, o.customName || (def && def.label) || 'Ecksofa', o.x, o.y + Math.max(W, D) / 2 + 14);
        });
    }
    // Ansicht: L-Form in 2D
    function drawLView(c, S, k, o, alpha, hl, el) {
        const s = S(o.x, o.y), poly = lPolyUnits(el || {}, o.w, o.h, o.type);
        c.save(); c.globalAlpha = alpha; c.translate(s[0], s[1]); c.rotate((o.rot || 0) * DEG); c.beginPath();
        poly.forEach((q, i) => { if (i) c.lineTo(q[0] * k, q[1] * k); else c.moveTo(q[0] * k, q[1] * k); }); c.closePath();
        c.globalAlpha = alpha * (hl ? 0.9 : 0.38); c.fillStyle = hl ? '#ffb86c' : (o.color || '#8aafc0'); c.fill();
        c.globalAlpha = alpha; c.lineWidth = 1.5; c.lineJoin = 'round'; c.strokeStyle = hl ? '#ffffff' : 'rgba(255,255,255,0.85)'; c.stroke();
        if (o.type === 'treppe_ecke') { try { c.rotate(0); drawStair2D(c, el || {}, o.w || 100, o.h || 100, k, alpha); } catch (e) { /* ignore */ } c.restore(); return; }
        c.restore();
        const L = lDims((o.w || 110) * CM, (o.h || 88) * CM, el || {}), lx = L.s * ((o.w || 110) / 2 - L.tB / CM / 2), ly = -(o.h || 88) / 2 + L.tA / CM / 2, rot = (o.rot || 0) * DEG, cr = Math.cos(rot), sr = Math.sin(rot), fs = Math.min(L.tA, L.tB) / CM * k * 0.7;
        if (fs >= 10) { c.save(); c.globalAlpha = alpha; c.translate(s[0] + (lx * cr - ly * sr) * k, s[1] + (lx * sr + ly * cr) * k); c.font = Math.min(30, fs) + 'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffffff'; c.fillText(NEW_ICONS.ecksofa, 0, 1); c.restore(); }
    }

    function boot() {
        installStyles();
        try { registerCatalog(); } catch (e) { console.warn('[3D] Katalog', e); }
        try { installSidebar(); } catch (e) { console.warn('[3D] Seitenleiste', e); }
        try { installSidebarTools(); } catch (e) { console.warn('[3D] Suche/Sortierung', e); }
        try { installHandoff(); } catch (e) { console.warn('[3D] Übergabe fehlgeschlagen', e); }
        try { patchLive(); } catch (e) { console.warn('[3D] Live-Anbindung fehlgeschlagen', e); }
        try { installEditor(); } catch (e) { console.warn('[3D] Editor-Anbindung fehlgeschlagen', e); }
        try { installEditorButton(); } catch (e) { console.warn('[3D] Editor-Knopf fehlgeschlagen', e); }
        try { installView(); } catch (e) { console.warn('[3D] Ansichts-Anbindung fehlgeschlagen', e); }
    }

    global.Smarthome3D = {
        version: '3.14', config: CFG, editor: api(HOST.editor), view: api(HOST.view), _boot: boot, _debug: DEBUG,
        _proj: proj, _unproj: unproj, _unprojAt: unprojAt, _cam: (host, cv) => camFor(host, cv), _picks: host => PICKS[host], _defaults: { OBJ3D: OBJ3D, winDefaults: winDefaults },
        _openHeightPanel: openHeightPanel, _heightSpec: heightSpec, _models: MODELS, _modelParts: modelParts, _md: MD, _lOutline: lOutline, _lDims: lDims, _registerCatalog: registerCatalog, _installSidebar: installSidebar, _renderPreview: renderPreview, _shrinkImage: shrinkImage, _awning: AWN, _mountKind: mountKind, _nearestWall: nearestWallWorld
    };

    boot();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    window.addEventListener('load', boot);
    let tries = 0;
    const retry = setInterval(() => {
        tries++;
        const done = global.SmartHomeView && global.SmartHomeView.__t3d && document.getElementById('btn3D') && installSidebarTools.done;
        if (!done) { try { boot(); } catch (e) { /* ignore */ } }
        if (done || tries > 40) clearInterval(retry);
    }, 250);
})(window);

