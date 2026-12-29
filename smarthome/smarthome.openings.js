/* ============================================================================
 * smarthome.openings.js – Türen & Fenster im neuen Look (Zusatzmodul, Version 1.1)
 *
 * Einbindung: genau EINE Zeile in index.html, als LETZTE Modul-Zeile (nach smarthome.import.js):
 *     <script src="smarthome.openings.js"></script>
 * Es werden keine bestehenden Dateien verändert; das Modul hängt sich zur Laufzeit ein (wie 3D und Designer).
 * Ohne diese Zeile sieht alles aus wie bisher. Alte Projekte laden unverändert.
 *
 * Was ändert sich (2D: Editor und SmartHome-Ansicht)?
 *   Drehtüren (Zimmertür, Haustür, Terrassentür, Gartentor):
 *     Zarge an beiden Seiten, Türblatt als Körper mit Kante, Glasfeld (je nach Modell), Drücker bzw. Stoßgriff,
 *     Scharnierknopf. Scharnier-Strich, Viertelkreis und Schwelle bleiben wie bisher und folgen weiter dem Designer
 *     (Farben/Strichstärken aus design.blatt / schwelle / arc / hinge, auch der Glow-Effekt).
 *   Fenster (Einfach, Doppelt, Kipp, Schiebe):
 *     Blendrahmen als Körper, Glasfeld, Fensterbank innen, Außenbank, senkrechte Sprossen als Teilung im Glas.
 *     Darüber zeichnet der Editor bzw. die Ansicht wie bisher: blau = geschlossen, orange = offen, Anschlag,
 *     Öffnungsbogen, Rolladen. Rundes Fenster und Dachfenster bleiben unverändert.
 *   Schiebe-, Falttür, Garagentor, Dachluke, Durchgang: unverändert (folgt in einem nächsten Schritt).
 *   3D: zeichnet smarthome.3d.js ab Version 3.6 selbst (Türblatt-Modelle, Zarge, Fensterrahmen, Sprossen, Griffe).
 *
 * 1.1: Fehler behoben – der Editor (RoomDesigner) ist eine Konstante und steht NICHT auf window. Das Modul hat deshalb
 *      im Editor nie eingehängt (2D blieb im alten Stil, der Knopf „Ausführung“ fehlte). Jetzt wird wie in smarthome.3d.js
 *      direkt auf RoomDesigner zugegriffen.
 *
 * Kontextmenü im Editor: neuer Knopf „🎨“ bei Drehtüren und Fenstern → Fenster „Ausführung“:
 *     Tür:     Zustand (Geschlossen / Offen) · Türblatt-Modell (mit Vorschau)
 *     Fenster: Zustand (Geschlossen / Offen) · Sprossen senkrecht / waagerecht (0–6) · Vorlagen (mit Vorschau)
 *
 * Datenmodell (am Element, im Projekt-JSON; fehlt ein Wert, gilt der Standard):
 *   Tür:     blattModell  (z. B. "kassette")  – verbundene Türen übernehmen den Wert wie Breite/Design (doorSyncProps)
 *   Fenster: sprossenV, sprossenH  (Anzahl Sprossen je Flügel; waagerechte sind nur in der Vorschau/3D sichtbar)
 *   Zustand: isOpen wie bisher. Die Anzeige nutzt weiter elementIsOpen() bzw. SmartHomeLiveState.isOpen() –
 *            ein Live-Wert (z. B. später von einem Tür-/Fenstersensor) überlagert damit automatisch den Handwert.
 *            „Geschlossen/Offen“ im Fenster „Ausführung“ setzt den Handwert und löscht einen alten Live-Wert
 *            (gleiches Verhalten wie der bestehende Knopf 🔓/🔒).
 *
 * API: SmartHomeOpenings.version · .enabled (true/false) · .refresh() · .models · .log
 * ========================================================================== */
(function (global) {
    'use strict';
    if (global.SmartHomeOpenings) return;
    const doc = global.document;
    // RoomDesigner ist im Editor als „const“ angelegt (nicht window.RoomDesigner) – direkt ansprechen
    const getRD = () => { try { if (typeof RoomDesigner !== 'undefined' && RoomDesigner) return RoomDesigner; } catch (e) { /* */ } return global.RoomDesigner || null; };
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
    const LOG = [];
    const note = (k, e) => { LOG.push(k + ': ' + String((e && e.message) || e).slice(0, 160)); if (LOG.length > 30) LOG.shift(); try { console.warn('[Türen/Fenster] ' + k, e); } catch (x) { /* */ } };
    const STATE = { enabled: true };

    // ------------------------------------------------------------------
    // Farben
    // ------------------------------------------------------------------
    function parseColor(s) {
        if (typeof s !== 'string') return null;
        s = s.trim().toLowerCase();
        let m = /^#([0-9a-f]{3})$/.exec(s);
        if (m) { const t = m[1]; return [parseInt(t[0] + t[0], 16), parseInt(t[1] + t[1], 16), parseInt(t[2] + t[2], 16), 1]; }
        m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(s);
        if (m) { const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255, m[2] ? parseInt(m[2], 16) / 255 : 1]; }
        m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(s);
        if (m) { let a = 1; if (m[4] !== undefined) a = m[4].slice(-1) === '%' ? parseFloat(m[4]) / 100 : parseFloat(m[4]); return [+m[1], +m[2], +m[3], a]; }
        return null;
    }
    const col = (s, fb) => (Array.isArray(s) ? s : parseColor(s)) || parseColor(fb) || [200, 200, 200, 1];
    const rgba = (c, a) => { c = col(c); return 'rgba(' + Math.round(clamp(c[0], 0, 255)) + ',' + Math.round(clamp(c[1], 0, 255)) + ',' + Math.round(clamp(c[2], 0, 255)) + ',' + (a === undefined ? (c[3] === undefined ? 1 : c[3]) : a) + ')'; };
    const shade = (c, f) => { c = col(c); return [c[0] * f, c[1] * f, c[2] * f, c[3]]; };
    const mix = (a, b, t) => { a = col(a); b = col(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 1]; };
    const lum = c => { c = col(c); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; };
    const edgeOf = c => lum(c) > 0.5 ? shade(c, 0.6) : mix(c, [255, 255, 255], 0.35);
    const visible = c => { c = col(c, '#000000'); return c[3] > 0.05; };
    const GLASS = [150, 205, 245];
    const METAL = [200, 205, 212];
    const SILL_IN = [226, 220, 208];
    const SILL_OUT = [150, 156, 164];

    // ------------------------------------------------------------------
    // Katalog
    // ------------------------------------------------------------------
    // plan: Glasbereich im Grundriss (Anteil der Blattlänge, vom Scharnier aus); bars = Sprossen-Teilung im Grundriss
    const DOOR_MODELS = {
        kassette:        { label: 'Kassette',        hint: 'Vier Füllungen, klassisch', panel: true },
        glatt:           { label: 'Glatt',           hint: 'Schlichtes, glattes Türblatt' },
        landhaus:        { label: 'Landhaus',        hint: 'Drei liegende Füllungen', panel: true },
        lichtausschnitt: { label: 'Lichtausschnitt', hint: 'Schmaler Glasstreifen', plan: [0.62, 0.78] },
        glas_oben:       { label: 'Glas oben',       hint: 'Glasfeld oben, Füllung unten', plan: [0.2, 0.8] },
        sprossenglas:    { label: 'Sprossenglas',    hint: 'Glasfeld mit Sprossen', plan: [0.18, 0.82], bars: 2 },
        rillen:          { label: 'Rillen',          hint: 'Modern mit Querrillen', grooves: true },
        ganzglas:        { label: 'Ganzglas',        hint: 'Glastür, satiniert', plan: [0.04, 0.96] },
        modern:          { label: 'Modern',          hint: 'Glasstreifen + Stoßgriff', plan: [0.12, 0.26], bar: true },
        klassisch:       { label: 'Klassisch',       hint: 'Füllungen + Oberlicht', plan: [0.24, 0.76], panel: true },
        glas:            { label: 'Glas',            hint: 'Rahmen mit großer Glasfläche', plan: [0.12, 0.88] },
        bruestung:       { label: 'Glas + Brüstung', hint: 'Unten geschlossen, oben Glas', plan: [0.12, 0.88] },
        latten:          { label: 'Latten',          hint: 'Holzlatten mit Strebe', slats: true },
        gitter:          { label: 'Gitter',          hint: 'Metallstäbe', rails: true }
    };
    const DOOR_TYPE_MODELS = {
        zimmertuer: ['kassette', 'glatt', 'landhaus', 'lichtausschnitt', 'glas_oben', 'sprossenglas', 'rillen', 'ganzglas'],
        haustuer: ['modern', 'klassisch', 'lichtausschnitt', 'glas_oben', 'sprossenglas', 'rillen', 'glatt'],
        terrassentuer: ['glas', 'sprossenglas', 'bruestung'],
        gartentor: ['latten', 'gitter']
    };
    const DOOR_LABEL = { zimmertuer: 'Zimmertür', haustuer: 'Haustür', terrassentuer: 'Terrassentür', gartentor: 'Gartentor' };
    const WIN_LABEL = { fenster: 'Fenster', fenster_doppelt: 'Doppelfenster', fenster_kipp: 'Kippfenster', fenster_schiebe: 'Schiebefenster' };
    const WIN_PRESETS = [['Ohne', 0, 0], ['Kreuz', 1, 1], ['Wiener', 1, 2], ['Landhaus', 2, 2], ['Klassisch', 2, 3], ['Senkrecht', 1, 0], ['Waagerecht', 0, 1]];
    const SPR_MAX = 6;

    const isSwing = d => !!d && Object.prototype.hasOwnProperty.call(DOOR_TYPE_MODELS, d.type);
    const isRectWin = w => !!w && Object.prototype.hasOwnProperty.call(WIN_LABEL, w.type || 'fenster');
    const doorModel = d => { const list = DOOR_TYPE_MODELS[d && d.type] || ['glatt']; return list.indexOf(d && d.blattModell) >= 0 ? d.blattModell : list[0]; };
    const sprV = w => clamp(Math.round(num(w && w.sprossenV) || 0), 0, SPR_MAX);
    const sprH = w => clamp(Math.round(num(w && w.sprossenH) || 0), 0, SPR_MAX);
    const leafColor = d => { const c = d && d.design && d.design.blatt && d.design.blatt.color; return (typeof c === 'string' && parseColor(c) && visible(c)) ? c : '#f1eee8'; };
    const winFrame = w => (w && typeof w.color === 'string' && parseColor(w.color)) ? w.color : '#ffffff';
    const isOpenNow = o => { try { if (typeof global.elementIsOpen === 'function') return !!global.elementIsOpen(o); const L = global.SmartHomeLiveState; if (L && typeof L.isOpen === 'function') return !!L.isOpen(o); } catch (e) { /* */ } return !!(o && o.isOpen); };

    // ------------------------------------------------------------------
    // Vektor-Helfer (Punkte als {x,y})
    // ------------------------------------------------------------------
    const V = (x, y) => ({ x: x, y: y });
    const add = (p, v, s) => V(p.x + v.x * s, p.y + v.y * s);
    const sub = (a, b) => V(a.x - b.x, a.y - b.y);
    const len = v => Math.hypot(v.x, v.y);
    const unit = v => { const l = len(v) || 1; return V(v.x / l, v.y / l); };
    const lerp = (a, b, t) => V(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
    function quad(ctx, P, u, n, a0, a1, b0, b1) {           // Rechteck: entlang u von a0..a1, quer (n) von b0..b1, ab P
        ctx.beginPath();
        ctx.moveTo(P.x + u.x * a0 + n.x * b0, P.y + u.y * a0 + n.y * b0);
        ctx.lineTo(P.x + u.x * a1 + n.x * b0, P.y + u.y * a1 + n.y * b0);
        ctx.lineTo(P.x + u.x * a1 + n.x * b1, P.y + u.y * a1 + n.y * b1);
        ctx.lineTo(P.x + u.x * a0 + n.x * b1, P.y + u.y * a0 + n.y * b1);
        ctx.closePath();
    }
    function line(ctx, P, Q, lw, stroke, alpha, dash) {
        ctx.save();
        ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineCap = 'round';
        if (alpha !== undefined) ctx.globalAlpha *= alpha;
        if (dash) ctx.setLineDash(dash);
        ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x, Q.y); ctx.stroke();
        ctx.restore();
    }

    // ------------------------------------------------------------------
    // GRUNDRISS: Zarge (Türrahmen) an beiden Enden der Öffnung
    //   A, B = Enden der Öffnung; depth = halbe Wandstärke; jw = Breite der Zarge entlang der Wand
    // ------------------------------------------------------------------
    function drawJambs(ctx, A, B, depth, jw, color) {
        const u = unit(sub(B, A)), n = V(-u.y, u.x);
        const c = col(color), e = edgeOf(c);
        [[A, 1], [B, -1]].forEach(([P, s]) => {
            ctx.save();
            quad(ctx, P, u, n, s > 0 ? -jw * 0.15 : -jw * 0.85, s > 0 ? jw * 0.85 : jw * 0.15, -depth, depth);
            ctx.fillStyle = rgba(c, 1); ctx.fill();
            ctx.lineWidth = Math.max(0.5, jw * 0.18); ctx.strokeStyle = rgba(e, 0.95); ctx.stroke();
            ctx.restore();
        });
    }

    // ------------------------------------------------------------------
    // GRUNDRISS: Türblatt als Körper
    //   H = Scharnier, E = freies Ende, t = Blattstärke, swingN = Seite, auf die der Drücker der „Gehseite“ zeigt
    //   o = { model, color, glow:{color,blur}|null, alpha, lw }
    // ------------------------------------------------------------------
    function drawLeaf(ctx, H, E, t, o) {
        const L = len(sub(E, H)); if (!(L > 0.5)) return;
        const u = unit(sub(E, H)), n = V(-u.y, u.x), h = t / 2;
        const m = DOOR_MODELS[o.model] || DOOR_MODELS.glatt;
        const c = col(o.color), e = edgeOf(c);
        ctx.save();
        if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
        // Körper
        ctx.save();
        if (o.glow) { ctx.shadowColor = o.glow.color; ctx.shadowBlur = o.glow.blur; }
        quad(ctx, H, u, n, 0, L, -h, h);
        let fill = rgba(c, 1);
        try {
            const g = ctx.createLinearGradient(H.x + n.x * -h, H.y + n.y * -h, H.x + n.x * h, H.y + n.y * h);
            g.addColorStop(0, rgba(shade(c, 0.9), 1)); g.addColorStop(0.5, rgba(mix(c, [255, 255, 255], 0.12), 1)); g.addColorStop(1, rgba(shade(c, 0.86), 1));
            fill = g;
        } catch (x) { /* */ }
        ctx.fillStyle = fill; ctx.fill();
        ctx.restore();
        // Modell-Details
        if (m.slats) {                                             // Gartentor: Latten mit Fugen
            const nS = Math.max(3, Math.round(L / 9));
            for (let i = 1; i < nS; i++) { const a = L * i / nS; quad(ctx, H, u, n, a - 0.35, a + 0.35, -h, h); ctx.fillStyle = rgba(shade(c, 0.55), 0.9); ctx.fill(); }
        } else if (m.rails) {                                      // Gartentor: Stäbe
            quad(ctx, H, u, n, 0, L, -h * 0.35, h * 0.35); ctx.fillStyle = rgba(c, 1); ctx.fill();
            const nS = Math.max(4, Math.round(L / 6));
            for (let i = 0; i <= nS; i++) { const P = add(H, u, L * i / nS); ctx.beginPath(); ctx.arc(P.x, P.y, h * 0.75, 0, Math.PI * 2); ctx.fillStyle = rgba(shade(c, 0.8), 1); ctx.fill(); }
        } else {
            if (m.plan) {                                          // Glasfeld (in Blattmitte, dünner als das Blatt)
                const a0 = L * m.plan[0], a1 = L * m.plan[1];
                quad(ctx, H, u, n, a0, a1, -h * 0.42, h * 0.42);
                ctx.fillStyle = rgba(GLASS, 0.95); ctx.fill();
                ctx.lineWidth = Math.max(0.4, t * 0.1); ctx.strokeStyle = rgba(shade(GLASS, 0.7), 0.9); ctx.stroke();
                const bars = m.bars || 0;
                for (let i = 1; i <= bars; i++) { const a = a0 + (a1 - a0) * i / (bars + 1); quad(ctx, H, u, n, a - t * 0.14, a + t * 0.14, -h * 0.5, h * 0.5); ctx.fillStyle = rgba(c, 1); ctx.fill(); }
            }
            if (m.panel) {                                         // Füllungen: feine Fugen auf beiden Seiten
                [-1, 1].forEach(s => line(ctx, add(add(H, u, L * 0.1), n, s * h * 0.55), add(add(H, u, L * 0.9), n, s * h * 0.55), Math.max(0.35, t * 0.09), rgba(e, 0.55)));
            }
            if (m.grooves) {                                       // Rillen: kurze Kerben quer
                for (let i = 1; i <= 4; i++) { const a = L * (0.2 + i * 0.12); [-1, 1].forEach(s => line(ctx, add(add(H, u, a), n, s * h), add(add(H, u, a), n, s * h * 0.45), Math.max(0.35, t * 0.12), rgba(e, 0.75))); }
            }
        }
        // Kante
        quad(ctx, H, u, n, 0, L, -h, h);
        ctx.lineWidth = o.lw || Math.max(0.5, t * 0.16); ctx.strokeStyle = rgba(e, 1); ctx.stroke();
        // Scharnierknopf
        ctx.beginPath(); ctx.arc(H.x, H.y, Math.max(0.8, t * 0.42), 0, Math.PI * 2);
        ctx.fillStyle = rgba(METAL, 1); ctx.fill(); ctx.lineWidth = Math.max(0.3, t * 0.08); ctx.strokeStyle = rgba(shade(METAL, 0.6), 1); ctx.stroke();
        // Griff
        {
            const lever = Math.min(L * 0.12, t * 1.5), a = L - Math.min(L * 0.1, t * 1.6);
            const P = add(H, u, a);
            if (m.bar) {                                           // Stoßgriff (eine Seite), Knauf (andere Seite)
                const s = o.side || 1;
                const p0 = add(add(H, u, L - Math.min(L * 0.14, t * 2.4)), n, s * (h + t * 0.55));
                const p1 = add(p0, u, -Math.min(L * 0.5, t * 9));
                line(ctx, p0, p1, Math.max(0.6, t * 0.32), rgba(shade(METAL, 0.85), 1));
                line(ctx, add(p0, n, -s * t * 0.5), p0, Math.max(0.4, t * 0.2), rgba(shade(METAL, 0.85), 1));
                line(ctx, add(p1, n, -s * t * 0.5), p1, Math.max(0.4, t * 0.2), rgba(shade(METAL, 0.85), 1));
                const q = add(P, n, -s * (h + t * 0.35)); ctx.beginPath(); ctx.arc(q.x, q.y, t * 0.38, 0, Math.PI * 2); ctx.fillStyle = rgba(METAL, 1); ctx.fill();
            } else {                                               // Drücker auf beiden Seiten
                [-1, 1].forEach(s => {
                    const root = add(P, n, s * (h + t * 0.12)), tip = add(add(root, u, -lever), n, s * t * 0.3);
                    ctx.beginPath(); ctx.arc(root.x, root.y, t * 0.3, 0, Math.PI * 2); ctx.fillStyle = rgba(METAL, 1); ctx.fill();
                    line(ctx, root, tip, Math.max(0.5, t * 0.28), rgba(shade(METAL, 0.8), 1));
                });
            }
        }
        ctx.restore();
    }

    // ------------------------------------------------------------------
    // GRUNDRISS: Fenster-Grundkörper (liegt UNTER den bisherigen blau/orange Linien)
    //   A, B = Enden; nIn = Normale zum Rauminneren; depth = halbe Wandstärke; w = Fenster-Element
    // ------------------------------------------------------------------
    function drawWindowBody(ctx, A, B, nIn, depth, w, scale) {
        const L = len(sub(B, A)); if (!(L > 1)) return;
        const u = unit(sub(B, A)), fc = col(winFrame(w)), fe = edgeOf(fc), s = scale || 1;
        ctx.save();
        // Fensterbank innen (etwas breiter als die Öffnung, ragt in den Raum)
        quad(ctx, A, u, nIn, -2.2 * s, L + 2.2 * s, depth * 0.6, depth + 2.6 * s);
        ctx.fillStyle = rgba(SILL_IN, 1); ctx.fill(); ctx.lineWidth = 0.5 * s; ctx.strokeStyle = rgba(shade(SILL_IN, 0.7), 1); ctx.stroke();
        // Außenbank (Blech)
        quad(ctx, A, u, nIn, -1.2 * s, L + 1.2 * s, -depth - 1.8 * s, -depth * 0.6);
        ctx.fillStyle = rgba(SILL_OUT, 1); ctx.fill(); ctx.lineWidth = 0.5 * s; ctx.strokeStyle = rgba(shade(SILL_OUT, 0.7), 1); ctx.stroke();
        // Blendrahmen
        quad(ctx, A, u, nIn, 0, L, -depth * 0.62, depth * 0.62);
        ctx.fillStyle = rgba(fc, 1); ctx.fill(); ctx.lineWidth = 0.6 * s; ctx.strokeStyle = rgba(fe, 1); ctx.stroke();
        // Glas (ohne Rahmenbreite an den Enden)
        const fr = Math.min(L * 0.12, 2.4 * s);
        quad(ctx, A, u, nIn, fr, L - fr, -depth * 0.2, depth * 0.2);
        ctx.fillStyle = rgba(GLASS, 1); ctx.fill();
        // Flügel- bzw. Sprossenteilung
        const wings = (w.type === 'fenster_doppelt' || w.type === 'fenster_schiebe') ? 2 : 1;
        const cuts = [];
        for (let k = 1; k < wings; k++) cuts.push({ a: L * k / wings, wide: true });
        const nv = sprV(w);
        for (let k = 0; k < wings; k++) {
            const a0 = L * k / wings, a1 = L * (k + 1) / wings;
            for (let i = 1; i <= nv; i++) cuts.push({ a: a0 + (a1 - a0) * i / (nv + 1), wide: false });
        }
        cuts.forEach(cu => {
            const hw = cu.wide ? 1.4 * s : 0.55 * s;
            quad(ctx, A, u, nIn, cu.a - hw, cu.a + hw, -depth * (cu.wide ? 0.55 : 0.32), depth * (cu.wide ? 0.55 : 0.32));
            ctx.fillStyle = rgba(fc, 1); ctx.fill(); ctx.lineWidth = 0.35 * s; ctx.strokeStyle = rgba(fe, 0.9); ctx.stroke();
        });
        ctx.restore();
    }

    // ------------------------------------------------------------------
    // VORSCHAU (Ansicht von vorn) für das Fenster „Ausführung“
    // ------------------------------------------------------------------
    function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    function glassRect(ctx, x, y, w, h, frosted) {
        const g = ctx.createLinearGradient(x, y, x + w, y + h);
        g.addColorStop(0, frosted ? '#dfe9ef' : '#bfe0f6'); g.addColorStop(0.55, frosted ? '#cfdbe3' : '#8fc3e8'); g.addColorStop(1, frosted ? '#e6eef3' : '#a9d3ef');
        ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
        ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.moveTo(x + w * 0.15, y + h); ctx.lineTo(x + w * 0.45, y); ctx.lineTo(x + w * 0.6, y); ctx.lineTo(x + w * 0.3, y + h); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = 'rgba(40,70,95,0.55)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
    function panelRect(ctx, x, y, w, h, c) {
        const e = edgeOf(c);
        ctx.fillStyle = rgba(shade(c, 0.95)); ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = rgba(e, 0.8); ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
        const i = Math.min(w, h) * 0.16;
        ctx.strokeStyle = rgba(mix(c, [255, 255, 255], 0.45), 0.9); ctx.strokeRect(x + i + 0.5, y + i + 0.5, w - 2 * i - 1, h - 2 * i - 1);
    }
    function drawDoorFront(ctx, X, Y, W, H, model, color, type) {
        const c = col(color), e = edgeOf(c), m = DOOR_MODELS[model] || DOOR_MODELS.glatt;
        ctx.save();
        // Zarge
        ctx.fillStyle = rgba(mix(c, [255, 255, 255], 0.2)); ctx.fillRect(X - 4, Y - 4, W + 8, H + 4);
        ctx.strokeStyle = rgba(e, 0.9); ctx.lineWidth = 1; ctx.strokeRect(X - 3.5, Y - 3.5, W + 7, H + 3.5);
        // Blatt
        const g = ctx.createLinearGradient(X, Y, X + W, Y); g.addColorStop(0, rgba(shade(c, 0.94))); g.addColorStop(0.5, rgba(mix(c, [255, 255, 255], 0.1))); g.addColorStop(1, rgba(shade(c, 0.9)));
        ctx.fillStyle = g; ctx.fillRect(X, Y, W, H);
        const px = W * 0.16, py = H * 0.06;
        switch (model) {
            case 'kassette': { const gw = (W - 3 * px) / 2, gh = (H - 3 * py) / 2; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) panelRect(ctx, X + px + i * (gw + px), Y + py + j * (gh + py), gw, gh * (j ? 1 : 0.9), c); break; }
            case 'landhaus': { const gh = (H - 4 * py) / 3; for (let j = 0; j < 3; j++) panelRect(ctx, X + px, Y + py + j * (gh + py), W - 2 * px, gh, c); break; }
            case 'lichtausschnitt': glassRect(ctx, X + W * 0.62, Y + H * 0.1, W * 0.14, H * 0.8); break;
            case 'glas_oben': glassRect(ctx, X + px, Y + py, W - 2 * px, H * 0.5); panelRect(ctx, X + px, Y + H * 0.62, W - 2 * px, H * 0.3, c); break;
            case 'sprossenglas': {
                const gx = X + px, gy = Y + py, gw = W - 2 * px, gh = H * (type === 'terrassentuer' ? 0.86 : 0.58);
                glassRect(ctx, gx, gy, gw, gh);
                ctx.fillStyle = rgba(c); for (let i = 1; i < 3; i++) ctx.fillRect(gx + gw * i / 3 - 1.2, gy, 2.4, gh); for (let j = 1; j < 4; j++) ctx.fillRect(gx, gy + gh * j / 4 - 1.2, gw, 2.4);
                if (type !== 'terrassentuer') panelRect(ctx, gx, Y + H * 0.7, gw, H * 0.24, c);
                break;
            }
            case 'rillen': { ctx.strokeStyle = rgba(e, 0.75); ctx.lineWidth = 1.3; for (let j = 1; j <= 5; j++) { const yy = Y + H * (0.2 + j * 0.11); ctx.beginPath(); ctx.moveTo(X + W * 0.1, yy); ctx.lineTo(X + W * 0.9, yy); ctx.stroke(); } break; }
            case 'ganzglas': glassRect(ctx, X + 2, Y + 2, W - 4, H - 4, true); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1; ctx.strokeRect(X + W * 0.15, Y + H * 0.1, W * 0.7, H * 0.8); break;
            case 'modern': glassRect(ctx, X + W * 0.14, Y + H * 0.08, W * 0.12, H * 0.84, true); ctx.fillStyle = rgba(METAL); rr(ctx, X + W * 0.78, Y + H * 0.28, W * 0.05, H * 0.44, 2); ctx.fill(); break;
            case 'klassisch': glassRect(ctx, X + px, Y + py, W - 2 * px, H * 0.14); panelRect(ctx, X + px, Y + H * 0.26, W - 2 * px, H * 0.3, c); panelRect(ctx, X + px, Y + H * 0.62, W - 2 * px, H * 0.32, c); break;
            case 'glas': glassRect(ctx, X + W * 0.12, Y + H * 0.06, W * 0.76, H * 0.86); break;
            case 'bruestung': glassRect(ctx, X + W * 0.12, Y + H * 0.06, W * 0.76, H * 0.56); panelRect(ctx, X + W * 0.12, Y + H * 0.68, W * 0.76, H * 0.26, c); break;
            case 'latten': {
                ctx.fillStyle = rgba(shade(c, 0.6)); const nS = 6; for (let i = 1; i < nS; i++) ctx.fillRect(X + W * i / nS - 0.8, Y, 1.6, H);
                ctx.fillStyle = rgba(shade(c, 0.85)); ctx.fillRect(X, Y + H * 0.14, W, H * 0.07); ctx.fillRect(X, Y + H * 0.79, W, H * 0.07);
                ctx.save(); ctx.strokeStyle = rgba(shade(c, 0.85)); ctx.lineWidth = H * 0.06; ctx.beginPath(); ctx.moveTo(X + W * 0.08, Y + H * 0.8); ctx.lineTo(X + W * 0.92, Y + H * 0.2); ctx.stroke(); ctx.restore();
                break;
            }
            case 'gitter': {
                ctx.clearRect(X, Y, W, H); ctx.fillStyle = 'rgba(0,0,0,0)';
                ctx.fillStyle = rgba(c); ctx.fillRect(X, Y, W, H * 0.06); ctx.fillRect(X, Y + H * 0.94, W, H * 0.06); ctx.fillRect(X, Y, W * 0.07, H); ctx.fillRect(X + W * 0.93, Y, W * 0.07, H);
                for (let i = 1; i < 8; i++) ctx.fillRect(X + W * i / 8 - 1, Y, 2, H);
                break;
            }
            default: break;   // glatt
        }
        ctx.strokeStyle = rgba(e); ctx.lineWidth = 1; ctx.strokeRect(X + 0.5, Y + 0.5, W - 1, H - 1);
        // Griff
        if (model !== 'modern' && model !== 'latten' && model !== 'gitter') {
            const hx = X + W * 0.86, hy = Y + H * 0.52;
            ctx.fillStyle = rgba(METAL); rr(ctx, hx - 2.5, hy - 7, 5, 16, 2); ctx.fill();
            ctx.strokeStyle = rgba(shade(METAL, 0.7)); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(hx, hy - 3); ctx.lineTo(hx - W * 0.14, hy - 3); ctx.stroke();
        } else if (model !== 'modern') {
            ctx.fillStyle = rgba(METAL); ctx.beginPath(); ctx.arc(X + W * 0.86, Y + H * 0.5, 3, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
    }
    function drawWindowFront(ctx, X, Y, W, H, type, nv, nh, frame, open) {
        const fc = col(frame), fe = edgeOf(fc);
        ctx.save();
        // Leibung + Fensterbank
        ctx.fillStyle = '#d9d4ca'; ctx.fillRect(X - 6, Y + H, W + 12, 5);
        ctx.fillStyle = rgba(fc); ctx.fillRect(X, Y, W, H);
        ctx.strokeStyle = rgba(fe); ctx.lineWidth = 1; ctx.strokeRect(X + 0.5, Y + 0.5, W - 1, H - 1);
        const wings = (type === 'fenster_doppelt' || type === 'fenster_schiebe') ? 2 : 1, f = 5, mid = 4;
        const ww = (W - 2 * f - (wings - 1) * mid) / wings;
        for (let k = 0; k < wings; k++) {
            const x = X + f + k * (ww + mid), y = Y + f, h = H - 2 * f;
            ctx.fillStyle = rgba(mix(fc, [255, 255, 255], 0.15)); ctx.fillRect(x, y, ww, h);
            ctx.strokeStyle = rgba(fe, 0.9); ctx.strokeRect(x + 0.5, y + 0.5, ww - 1, h - 1);
            const gx = x + 4, gy = y + 4, gw = ww - 8, gh = h - 8;
            glassRect(ctx, gx, gy, gw, gh);
            ctx.fillStyle = rgba(fc);
            for (let i = 1; i <= nv; i++) ctx.fillRect(gx + gw * i / (nv + 1) - 1.2, gy, 2.4, gh);
            for (let j = 1; j <= nh; j++) ctx.fillRect(gx, gy + gh * j / (nh + 1) - 1.2, gw, 2.4);
            // Griff
            const gxh = (wings === 2 ? (k === 0 ? x + ww - 2.5 : x + 2.5) : x + ww - 2.5);
            ctx.fillStyle = rgba(shade(METAL, 0.85)); rr(ctx, gxh - 1.6, y + h * 0.45, 3.2, h * 0.14, 1.5); ctx.fill();
        }
        if (type === 'fenster_kipp') { ctx.strokeStyle = open ? '#ffa94d' : 'rgba(74,163,255,0.7)'; ctx.setLineDash(open ? [] : [4, 3]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(X + f, Y + H - f); ctx.lineTo(X + W / 2, Y + f); ctx.lineTo(X + W - f, Y + H - f); ctx.stroke(); ctx.setLineDash([]); }
        ctx.restore();
    }

    // ==================================================================
    // EDITOR (RoomDesigner)
    // ==================================================================
    const ED = { wallHalf: 4, leaf: 3.8, jamb: 3.2 };
    function glowOf(d) {
        const b = d && d.design && d.design.blatt;
        if (!b || b.effect !== 'glow') return null;
        return { color: b.effectColor || '#ffffff', blur: Math.pow(Number(b.effectStrength) || 0, 1.3) * 2.5 };
    }
    function editorDoor(RD, ctx, d, geo) {
        const x1 = geo.x1, y1 = geo.y1, x2 = geo.x2, y2 = geo.y2;
        if (![x1, y1, x2, y2].every(Number.isFinite)) return false;
        const A = V(x1, y1), B = V(x2, y2);
        const hs = d.hinge === 'start';
        const Hh = hs ? A : B, O = hs ? B : A;
        const L = len(sub(O, Hh)); if (!(L > 0)) return false;
        const u = unit(sub(O, Hh)), p = V(-u.y, u.x), side = d.side || 1;
        const ds = d.design || {};
        const open = !!d.isOpen;                                    // d ist bereits die Kopie mit Live-Zustand (withLiveOpen)
        const lc = leafColor(d);
        // Zarge
        drawJambs(ctx, A, B, ED.wallHalf, ED.jamb, mix(lc, [255, 255, 255], 0.25));
        // Schwelle (nur offen – wie bisher; Farbe/Stärke vom Designer)
        if (open && ds.schwelle && visible(ds.schwelle.color) && Number(ds.schwelle.strokeWidth) > 0) {
            ctx.save(); ctx.strokeStyle = ds.schwelle.color; ctx.lineWidth = Number(ds.schwelle.strokeWidth);
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
        }
        // Türblatt: geschlossen in der Öffnung (zwischen den Zargen), offen 90° aufgeschwenkt
        const jin = ED.jamb * 0.85;
        const H0 = add(Hh, u, jin), Llen = L - 2 * jin;
        let P0, P1;
        if (open) { P0 = add(Hh, p, side * 0.0); P0 = add(P0, u, jin * 0.2); P1 = add(Hh, p, side * (Llen + jin * 0.2)); }
        else { P0 = H0; P1 = add(H0, u, Llen); }
        const sw = Number(ds.blatt && ds.blatt.strokeWidth);
        drawLeaf(ctx, P0, P1, ED.leaf * (Number.isFinite(sw) && sw > 0 ? clamp(sw / 5, 0.7, 1.4) : 1), {
            model: doorModel(d), color: lc, glow: glowOf(d), side: side
        });
        return true;
    }
    function editorWindowBody(RD, ctx, w, tx, ty) {
        const half = (Number(w.width) || 80) / 2;
        const A = V(w.x - tx * half, w.y - ty * half), B = V(w.x + tx * half, w.y + ty * half);
        let nIn = V(-ty, tx);
        try { if (RD.isClosed && RD.points && RD.points.length >= 3 && typeof RD.isPointInsideRoom === 'function' && !RD.isPointInsideRoom(w.x + nIn.x * 8, w.y + nIn.y * 8)) nIn = V(-nIn.x, -nIn.y); } catch (e) { /* */ }
        drawWindowBody(ctx, A, B, nIn, ED.wallHalf, w, 1);
    }
    function installEditor() {
        const RD = getRD();
        if (!RD || typeof RD.drawDoorByType !== 'function' || typeof RD.drawWindowShape !== 'function' || typeof RD.showContextMenu !== 'function') return false;
        if (RD.__openingsInstalled) return true;
        RD.__openingsInstalled = true;
        const origDoor = RD.drawDoorByType;
        RD.drawDoorByType = function (ctx, d, geo) {
            if (STATE.enabled && isSwing(d) && geo && geo.x1 !== undefined) {
                try {
                    if (typeof global.ensureDoorDesignStructure === 'function') global.ensureDoorDesignStructure(d);
                    if (editorDoor(this, ctx, d, geo)) return;
                } catch (e) { note('Tür (Editor)', e); }
            }
            return origDoor.apply(this, arguments);
        };
        const origWin = RD.drawWindowShape;
        RD.drawWindowShape = function (ctx, w, tx, ty) {
            if (STATE.enabled && isRectWin(w)) { try { editorWindowBody(this, ctx, w, tx, ty); } catch (e) { note('Fenster (Editor)', e); } }
            return origWin.apply(this, arguments);
        };
        const origMenu = RD.showContextMenu;
        RD.showContextMenu = function (x, y, type, index) {
            const r = origMenu.apply(this, arguments);
            try { addStyleButton(this, type, index); } catch (e) { note('Kontextmenü', e); }
            return r;
        };
        return true;
    }

    // ==================================================================
    // SMARTHOME-ANSICHT (SmartHomeView._drawDoor / _drawWindow)
    // ==================================================================
    function inPoly(x, y, pts) {
        let ins = false;
        const P = (pts || []).map(q => Array.isArray(q) ? V(+q[0], +q[1]) : V(+q.x, +q.y));
        for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
            const a = P[i], b = P[j];
            if (((a.y > y) !== (b.y > y)) && (x < (b.x - a.x) * (y - a.y) / ((b.y - a.y) || 1e-9) + a.x)) ins = !ins;
        }
        return ins;
    }
    function viewDoor(c, S, d, k, wallW) {
        const it = d.item;
        if (!(it.hinge === 'start' || it.hinge === 'end')) return false;
        const hw = d.width / 2;
        const a = S(d.cx - d.tx * hw, d.cy - d.ty * hw), b = S(d.cx + d.tx * hw, d.cy + d.ty * hw);
        const A = V(a[0], a[1]), B = V(b[0], b[1]);
        const Hh = it.hinge === 'start' ? A : B, O = it.hinge === 'start' ? B : A;
        const L = len(sub(O, Hh)); if (!(L > 2)) return false;
        const u = unit(sub(O, Hh)), p = V(-u.y, u.x), side = num(it.side) < 0 ? -1 : 1;
        const open = isOpenNow(it), lc = leafColor(it), ds = it.design || {};
        const ac = (ds.arc && visible(ds.arc.color)) ? ds.arc.color : lc;
        const depth = Math.max(2, wallW * 0.5), t = Math.max(2.4, wallW * 0.7), jw = Math.max(2, wallW * 0.55);
        drawJambs(c, A, B, depth, jw, mix(lc, [255, 255, 255], 0.25));
        const tip = add(Hh, p, side * L);
        const a0 = Math.atan2(O.y - Hh.y, O.x - Hh.x), a1 = Math.atan2(tip.y - Hh.y, tip.x - Hh.x);
        const arc = alpha => { c.save(); c.strokeStyle = ac; c.lineWidth = 1; c.globalAlpha *= alpha; c.beginPath(); c.arc(Hh.x, Hh.y, L, a0, a1, side < 0); c.stroke(); c.restore(); };
        const jin = jw * 0.85, Llen = L - 2 * jin;
        if (open) {
            line(c, A, B, 1, (ds.schwelle && visible(ds.schwelle.color)) ? ds.schwelle.color : lc, 0.6);        // Schwelle
            arc(0.7);
            drawLeaf(c, add(Hh, u, jin * 0.2), add(Hh, p, side * (Llen + jin * 0.2)), t, { model: doorModel(it), color: lc, side: side });
        } else {
            line(c, Hh, tip, 1, ac, 0.3, [4, 3]);                                                                  // Schwenkbereich nur angedeutet
            arc(0.3);
            drawLeaf(c, add(Hh, u, jin), add(Hh, u, jin + Llen), t, { model: doorModel(it), color: lc, side: side });
        }
        return true;
    }
    function viewWindowBody(c, S, k, wd, wallW, room) {
        const hw = wd.width / 2;
        const a = S(wd.cx - wd.tx * hw, wd.cy - wd.ty * hw), b = S(wd.cx + wd.tx * hw, wd.cy + wd.ty * hw);
        let nx = -wd.ty, ny = wd.tx;
        try { if (room && room.closed && room.pts && room.pts.length >= 3 && !inPoly(wd.cx + nx * 8, wd.cy + ny * 8, room.pts)) { nx = -nx; ny = -ny; } } catch (e) { /* */ }
        // Normale in Bildschirmrichtung (S kann gedreht/gespiegelt sein)
        const c0 = S(wd.cx, wd.cy), c1 = S(wd.cx + nx * 10, wd.cy + ny * 10);
        const nIn = unit(V(c1[0] - c0[0], c1[1] - c0[1]));
        drawWindowBody(c, V(a[0], a[1]), V(b[0], b[1]), nIn, Math.max(2, wallW * 0.5), wd.item, clamp(k * 1.0, 0.6, 2.5));
    }
    function installView() {
        const SV = global.SmartHomeView;
        if (!SV || typeof SV._drawDoor !== 'function' || typeof SV._drawWindow !== 'function') return false;
        if (SV.__openingsInstalled) return true;
        SV.__openingsInstalled = true;
        const oD = SV._drawDoor;
        SV._drawDoor = function (c, S, d, k, wallW) {
            if (STATE.enabled && d && d.item && !d.roof && isSwing(d.item)) {
                try { c.save(); const ok = viewDoor(c, S, d, k, wallW); c.restore(); if (ok) return; } catch (e) { try { c.restore(); } catch (x) { /* */ } note('Tür (Ansicht)', e); }
            }
            return oD.apply(this, arguments);
        };
        const oW = SV._drawWindow;
        SV._drawWindow = function (c, S, k, wd, wallW, room) {
            if (STATE.enabled && wd && wd.item && isRectWin(wd.item)) {
                try { c.save(); viewWindowBody(c, S, k, wd, wallW, room); c.restore(); } catch (e) { try { c.restore(); } catch (x) { /* */ } note('Fenster (Ansicht)', e); }
            }
            return oW.apply(this, arguments);
        };
        return true;
    }

    // ==================================================================
    // FENSTER „AUSFÜHRUNG“ (Editor-Kontextmenü → 🎨)
    // ==================================================================
    const CSS = `
#sho-panel{position:fixed;z-index:20050;width:min(360px,calc(100vw - 16px));max-height:calc(100vh - 72px);overflow:auto;background:#1d1f24;color:#e9eaee;border:1px solid rgba(255,255,255,.12);border-radius:12px;box-shadow:0 14px 40px rgba(0,0,0,.5);font:13px/1.4 "Segoe UI",Roboto,Arial,sans-serif;display:none}
#sho-panel *{box-sizing:border-box}
#sho-panel .sho-h{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.08);position:sticky;top:0;background:#1d1f24;z-index:1}
#sho-panel .sho-h b{flex:1;font-size:14px;font-weight:600}
#sho-panel .sho-x{background:none;border:0;color:#cfd2d8;font-size:20px;line-height:1;cursor:pointer;padding:2px 6px;border-radius:6px}
#sho-panel .sho-x:hover,#sho-panel .sho-x:focus-visible{background:rgba(255,255,255,.1);outline:none}
#sho-panel .sho-s{padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.06)}
#sho-panel .sho-l{font-size:11px;letter-spacing:.06em;text-transform:uppercase;opacity:.6;margin-bottom:6px}
#sho-panel .sho-seg{display:flex;gap:6px}
#sho-panel .sho-seg button{flex:1;padding:8px 6px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:#272a31;color:#e9eaee;cursor:pointer;font:inherit}
#sho-panel .sho-seg button[aria-pressed=true]{background:#2f6fd6;border-color:#2f6fd6;color:#fff}
#sho-panel .sho-seg button.sho-open[aria-pressed=true]{background:#d9822b;border-color:#d9822b}
#sho-panel button:focus-visible{outline:2px solid #8ab4ff;outline-offset:2px}
#sho-panel .sho-hint{margin-top:6px;font-size:12px;opacity:.75}
#sho-panel .sho-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:8px}
#sho-panel .sho-card{display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 4px;border-radius:9px;border:1px solid rgba(255,255,255,.1);background:#24272d;color:#e9eaee;cursor:pointer;font:inherit}
#sho-panel .sho-card[aria-pressed=true]{border-color:#5b9bff;box-shadow:0 0 0 1px #5b9bff inset;background:#253047}
#sho-panel .sho-card span{font-size:11.5px;text-align:center}
#sho-panel canvas{display:block}
#sho-panel .sho-row{display:flex;align-items:center;gap:8px;margin:4px 0}
#sho-panel .sho-row label{flex:1}
#sho-panel .sho-step{display:flex;align-items:center;gap:4px}
#sho-panel .sho-step button{width:32px;height:30px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:#272a31;color:#e9eaee;cursor:pointer;font-size:16px}
#sho-panel .sho-step output{min-width:22px;text-align:center;font-weight:600}
#sho-panel .sho-pre{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
#sho-panel .sho-pre button{padding:5px 9px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:#272a31;color:#e9eaee;cursor:pointer;font:inherit;font-size:12px}
#sho-panel .sho-pre button[aria-pressed=true]{background:#2f6fd6;border-color:#2f6fd6}
#sho-panel .sho-prev{display:flex;justify-content:center;padding:6px 0 2px}
@media (prefers-color-scheme: light){#sho-panel{background:#fbfbfc;color:#1d1f24;border-color:rgba(0,0,0,.12)}#sho-panel .sho-h{background:#fbfbfc;border-color:rgba(0,0,0,.08)}#sho-panel .sho-s{border-color:rgba(0,0,0,.06)}#sho-panel .sho-seg button,#sho-panel .sho-step button,#sho-panel .sho-pre button,#sho-panel .sho-card{background:#f0f1f4;color:#1d1f24;border-color:rgba(0,0,0,.14)}#sho-panel .sho-card[aria-pressed=true]{background:#e3ecff}#sho-panel .sho-x{color:#3a3d44}}
`;
    let panel = null, cur = null;
    function ensurePanel() {
        if (panel) return panel;
        const st = doc.createElement('style'); st.id = 'sho-style'; st.textContent = CSS; doc.head.appendChild(st);
        panel = doc.createElement('div'); panel.id = 'sho-panel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Ausführung');
        doc.body.appendChild(panel);
        doc.addEventListener('keydown', e => { if (e.key === 'Escape' && panel.style.display === 'block') closePanel(); });
        doc.addEventListener('mousedown', e => { if (panel.style.display === 'block' && !panel.contains(e.target) && !(e.target.closest && e.target.closest('#rd-context-menu'))) closePanel(); }, true);
        doc.addEventListener('touchstart', e => { if (panel.style.display === 'block' && !panel.contains(e.target) && !(e.target.closest && e.target.closest('#rd-context-menu'))) closePanel(); }, { capture: true, passive: true });
        return panel;
    }
    function closePanel() { if (panel) panel.style.display = 'none'; cur = null; }
    function commit(RD) {
        try { RD.render(); } catch (e) { note('Neu zeichnen', e); }
        try { if (typeof activeRoomId !== 'undefined') RD.saveRoom(activeRoomId); } catch (e) { note('Speichern', e); }   // eslint-disable-line no-undef
        try { if (typeof global.updateEditorTitle === 'function') global.updateEditorTitle(); } catch (e) { /* */ }
    }
    function el(tag, cls, text) { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
    function previewCanvas(w, h) { const cv = doc.createElement('canvas'); const dpr = Math.min(2, global.devicePixelRatio || 1); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px'; const x = cv.getContext('2d'); x.scale(dpr, dpr); return { cv: cv, x: x }; }

    function renderPanel() {
        if (!cur) return;
        const { RD, kind, obj } = cur;
        panel.replaceChildren();
        const head = el('div', 'sho-h');
        head.appendChild(el('b', '', 'Ausführung – ' + (obj.customName || (kind === 'door' ? DOOR_LABEL[obj.type] : WIN_LABEL[obj.type || 'fenster']) || '')));
        const x = el('button', 'sho-x', '×'); x.type = 'button'; x.title = 'Schließen'; x.setAttribute('aria-label', 'Schließen'); x.addEventListener('click', closePanel);
        head.appendChild(x); panel.appendChild(head);

        // Zustand
        const sS = el('div', 'sho-s'); sS.appendChild(el('div', 'sho-l', 'Zustand'));
        const seg = el('div', 'sho-seg');
        const live = isOpenNow(obj), stored = !!obj.isOpen;
        [['Geschlossen', false, ''], ['Offen', true, 'sho-open']].forEach(([t, v, c]) => {
            const b = el('button', c, (v ? '🔓 ' : '🔒 ') + t); b.type = 'button'; b.setAttribute('aria-pressed', String(live === v));
            b.addEventListener('click', () => {
                obj.isOpen = v;
                try { if (typeof global.clearLiveState === 'function') global.clearLiveState(obj.id, ['isOpen']); } catch (e) { /* */ }
                commit(RD); renderPanel();
            });
            seg.appendChild(b);
        });
        sS.appendChild(seg);
        const hint = el('div', 'sho-hint', live !== stored ? 'Angezeigt wird der Live-Wert (z. B. Sensor): ' + (live ? 'offen' : 'geschlossen') + '. Ein Klick setzt den Handwert.' : 'Von Hand eingestellt. Ein späterer Tür-/Fenstersensor überschreibt die Anzeige automatisch.');
        sS.appendChild(hint); panel.appendChild(sS);

        if (kind === 'door') {
            const s = el('div', 'sho-s'); s.appendChild(el('div', 'sho-l', 'Türblatt'));
            const g = el('div', 'sho-grid'), now = doorModel(obj), lc = leafColor(obj);
            (DOOR_TYPE_MODELS[obj.type] || []).forEach(mk => {
                const m = DOOR_MODELS[mk], b = el('button', 'sho-card'); b.type = 'button'; b.title = m.hint; b.setAttribute('aria-pressed', String(mk === now));
                const pv = previewCanvas(64, 96); drawDoorFront(pv.x, 14, 10, 36, 80, mk, lc, obj.type); b.appendChild(pv.cv); b.appendChild(el('span', '', m.label));
                b.addEventListener('click', () => { obj.blattModell = mk; commit(RD); renderPanel(); });
                g.appendChild(b);
            });
            s.appendChild(g);
            s.appendChild(el('div', 'sho-hint', 'Farbe, Strichstärken und Effekte stellst du weiter im Designer ein. Bei verbundenen Türen gilt das Modell für beide Seiten.'));
            panel.appendChild(s);
        } else {
            const s = el('div', 'sho-s'); s.appendChild(el('div', 'sho-l', 'Sprossen (je Flügel)'));
            const pvBox = el('div', 'sho-prev'); const pv = previewCanvas(220, 130);
            const W = obj.type === 'fenster_schiebe' ? 190 : (obj.type === 'fenster_doppelt' ? 170 : 110);
            drawWindowFront(pv.x, (220 - W) / 2, 8, W, 112, obj.type || 'fenster', sprV(obj), sprH(obj), winFrame(obj), isOpenNow(obj));
            pvBox.appendChild(pv.cv); s.appendChild(pvBox);
            const step = (label, key) => {
                const row = el('div', 'sho-row'); const lb = el('label', '', label); row.appendChild(lb);
                const box = el('div', 'sho-step'), out = el('output', '', String(key === 'sprossenV' ? sprV(obj) : sprH(obj)));
                const mkB = (t, d, aria) => { const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-label', aria); b.addEventListener('click', () => { const v = clamp((key === 'sprossenV' ? sprV(obj) : sprH(obj)) + d, 0, SPR_MAX); if (v) obj[key] = v; else delete obj[key]; commit(RD); renderPanel(); }); return b; };
                box.append(mkB('−', -1, label + ' weniger'), out, mkB('+', 1, label + ' mehr'));
                row.appendChild(box); return row;
            };
            s.appendChild(step('Senkrecht', 'sprossenV'));
            s.appendChild(step('Waagerecht', 'sprossenH'));
            const pre = el('div', 'sho-pre');
            WIN_PRESETS.forEach(([t, v, h]) => {
                const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', String(sprV(obj) === v && sprH(obj) === h));
                b.addEventListener('click', () => { if (v) obj.sprossenV = v; else delete obj.sprossenV; if (h) obj.sprossenH = h; else delete obj.sprossenH; commit(RD); renderPanel(); });
                pre.appendChild(b);
            });
            s.appendChild(pre);
            s.appendChild(el('div', 'sho-hint', 'Im Grundriss sieht man die senkrechten Sprossen als Teilung im Glas; waagerechte zeigen die Vorschau und die 3D-Ansicht.'));
            panel.appendChild(s);
        }
    }
    function openPanel(RD, kind, obj, at) {
        ensurePanel();
        cur = { RD: RD, kind: kind, obj: obj };
        renderPanel();
        panel.style.display = 'block';
        const w = panel.offsetWidth || 340, h = panel.offsetHeight || 300;
        panel.style.left = Math.max(8, Math.min(at.x, global.innerWidth - w - 8)) + 'px';
        panel.style.top = Math.max(56, Math.min(at.y, global.innerHeight - h - 8)) + 'px';
        const first = panel.querySelector('button[aria-pressed=true]') || panel.querySelector('button');
        if (first) try { first.focus({ preventScroll: true }); } catch (e) { /* */ }
    }
    function addStyleButton(RD, type, index) {
        if (typeof RD.addContextButton !== 'function' || !RD.contextMenuEl || RD.isDesignerMode) return;
        let kind = null, obj = null;
        if (type === 'door') { obj = (RD.doors || [])[index]; if (isSwing(obj)) kind = 'door'; }
        if (type === 'window') { obj = (RD.windows || [])[index]; if (isRectWin(obj)) kind = 'window'; }
        if (!kind || !obj) return;
        const r0 = RD.contextMenuEl.getBoundingClientRect();
        const at0 = { x: r0.left, y: r0.bottom + 6 };
        RD.addContextButton('🎨', () => {
            const r = RD.contextMenuEl.getBoundingClientRect();
            openPanel(RD, kind, obj, (r.width > 0 && r.height > 0) ? { x: r.left, y: r.bottom + 6 } : at0);
        }, true);
        const b = RD.contextMenuEl.lastElementChild;
        if (b) { b.title = kind === 'door' ? 'Ausführung: Zustand und Türblatt' : 'Ausführung: Zustand und Sprossen'; b.setAttribute('aria-label', b.title); }
    }

    // ==================================================================
    // Start
    // ==================================================================
    let tries = 0;
    function boot() {
        let okE = false, okV = false;
        try { okE = installEditor(); } catch (e) { note('Editor einhängen', e); }
        try { okV = installView(); } catch (e) { note('Ansicht einhängen', e); }
        if ((!okE || !okV) && ++tries < 40) setTimeout(boot, 250);
        else refresh();
    }
    function refresh() {
        try { const RD = getRD(); if (RD && RD.ctx && typeof RD.render === 'function') { RD._floorCacheDirty = true; RD.render(); } } catch (e) { /* */ }
        try { const SV = global.SmartHomeView; if (SV && typeof SV.draw === 'function' && SV.ctx) SV.draw(); } catch (e) { /* */ }
    }
    global.SmartHomeOpenings = {
        version: '1.1',
        get enabled() { return STATE.enabled; },
        set enabled(v) { STATE.enabled = !!v; refresh(); },
        refresh: refresh,
        models: { doors: DOOR_MODELS, byType: DOOR_TYPE_MODELS, windowPresets: WIN_PRESETS },
        log: LOG,
        _draw: { drawLeaf: drawLeaf, drawJambs: drawJambs, drawWindowBody: drawWindowBody, drawDoorFront: drawDoorFront, drawWindowFront: drawWindowFront }
    };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})(window);
