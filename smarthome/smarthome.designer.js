/* ===========================================================================
 * smarthome.designer.js  –  Designer (Zusatzmodul, Version 1.6.2) 
 * 
 * Einbindung: genau EINE Zeile in index.html, NACH smarthome.3d.js und smarthome.help.js:
 *     <script src="smarthome.designer.js"></script>
 * Es werden keine bestehenden Dateien verändert; das Modul hängt sich zur Laufzeit ein und ersetzt den alten Tür-Designer.
 *
 * Idee: EIN Stilmodell für alles. Editor (2D), SmartHome-Ansicht und 3D lesen dieselben Stile.
 *   Was gestalte ich?  Boden · Wände · Türen · Fenster · Möbel · Geräte/Lampen · Smart-Container · Garten
 *   Wo soll es gelten? Nur dieses Element · dieser Raum · diese Etage · ganzes Projekt  (gleiche Art oder alle der Kategorie)
 *   Vorrang (stark → schwach): Element › Raum › Etage › Projekt › Standard  –  innerhalb einer Ebene schlägt "Art" die "Kategorie".
 *
 * Datenmodell (alles im Projekt-JSON, alte Projekte laden unverändert; ohne Stile sieht alles aus wie vorher):
 *   project.style = { scene:{bg,gridColor,gridAlpha,view}, defaults:{ "door":{…}, "door:zimmertuer":{…}, "wall":{…} … }, preset, mig }
 *   floor.style   = { defaults:{ … } }
 *   room.style    = { defaults:{ … }, walls:[{i,m:[x,y],s:{…}}], wn }       (walls = Überschreibungen einzelner Wände)
 *   element.style = { … }                                                   (Türen, Fenster, Möbel, Geräte, Smart, Garten)
 *   Nur gesetzte Werte werden gespeichert (dünn). "Zurücksetzen" entfernt den Wert, dann gilt wieder die nächste Ebene.
 *
 * Eigenschaften je Kategorie
 *   floor    color, alpha, pattern, patternColor, patternAlpha, patternScale, noise
 *   wall     color, width, alpha, dash, cap, glow, glowColor
 *   door     blatt.* schwelle.* arc.* hinge.*  (color, strokeWidth, blatt: effect, effectStrength, effectColor)   ← wie der alte Designer
 *   window   closedColor, openColor, lineScale
 *   objekte  color, alpha, outlineColor
 *
 * Etagenansicht: Der Editor zeichnet mehrere Räume nacheinander. Die Stile werden deshalb JE GEZEICHNETEM RAUM aufgelöst (nicht für den
 *   aktiven Raum allein): Die Darstellung hängt nie davon ab, welcher Raum gerade ausgewählt ist.
 * Verbundene Türen (neu in 1.2): Zwei Türen, die zwei Räume verbinden (connectsToRoom beidseitig), sind EINE Tür. Der Editor zeigt je nach
 *   gewähltem Raum mal die eine, mal die andere Hälfte. Darum gilt für beide Hälften derselbe Stil: Raum-Stile BEIDER Räume (der Primärraum
 *   hat Vorrang) und die Element-Stile beider Türen (Primärseite hat Vorrang). Element-Änderungen werden auf die Gegenseite gespiegelt.
 *   Türstile wirken nur auf Bauteile, die der Türtyp hat (z. B. der Durchgang nur auf die Schwelle).
 * Bedienung: "Gilt für" (Dieses · Nur diese Art · Alle der Kategorie) und "Wo?" (Raum · Etage · Projekt). Wirkt es nur auf ein einzelnes Element,
 *   ist "Wo?" ausgegraut. Abweichende Anpassungen darunter lassen sich gezielt ersetzen ("durchsetzen").
 * 1.3: Reiter „Gestalten“ von oben nach unten: ① Was? ② Gilt für / Wo? ③ Aussehen. Die Einstellung, wofür und wo etwas gilt,
 *      steht jetzt VOR den Werten (nicht mehr unten). Wer erst danach den Ort ändert, bekommt angeboten, die eben gesetzten Werte
 *      mitzunehmen (z. B. von „Raum“ nach „Etage“), statt sie im Raum zurückzulassen.
 * 1.4: Änderungen wirken sofort im Plan (und in Ansicht/3D), werden aber erst mit „Übernehmen“ gespeichert. „Verwerfen“
 *      stellt den letzten Stand wieder her. Speichert der Editor zwischendurch (z. B. Raumwechsel), landen nicht übernommene
 *      Designer-Änderungen nicht im Speicher. Auswahl im Plan bei geöffnetem Designer: Elemente, Wand (auch die Wandfläche in 3D)
 *      und Boden.
 * 1.5: „Auswahl“ (Schritt 1) ist nur noch Information: Was durch „Gilt für“ (Schritt 2) übersteuert wird, erscheint durchgestrichen
 *      (z. B. „Nur Couchtisch“ → „dieses Element“ durchgestrichen; „Alle Möbel“ → auch „Couchtisch“ durchgestrichen).
 *      Vorschau: 2D und 3D, jeweils inaktiv und aktiv (3D mit den Modellen aus smarthome.3d.js ab 3.13, sonst nur 2D).
 *      Rückfrage bei nicht übernommenen Änderungen auf allen Wegen, die den Designer verlassen (Fertig, Designer beenden,
 *      Editor schließen, Wechsel in die Ansicht, Seite verlassen).
 * 1.6: Liste „Wird hier nicht übernommen“ direkt über Verwerfen/Übernehmen: nennt jede stärkere Regel bzw. eigene Einstellung
 *      (z. B. „Wohnzimmer › Zimmertür (Wand 4) – eigene Einstellung · Türblatt: Farbe“), aber nur, wenn sie genau einen der hier
 *      gesetzten Werte anders setzt. Je Eintrag „Zeigen“ und „Durchsetzen“ (nur diese Werte, nur dort). Auch Regeln „Alle Türen“ einer
 *      tieferen Ebene, die eine Regel „Nur Zimmertür“ übersteuern, werden erkannt; „Durchsetzen“ legt dort dann eine Regel nur für diese
 *      Art an, statt die allgemeine Regel zu ändern.
 * 1.6.1: SmartHome-Ansicht zeigte bis zum ersten Öffnen des Editors die Original-Designs: Das leere Platzhalter-Projekt des
 *      Editors (ohne meta.id) galt als geladen. Jetzt zählt es erst, wenn ein Projekt geladen ist; vorher der gespeicherte Stand.
 * 1.6.2: Ansicht: Türen ohne gespeichertes Design bekamen vor dem ersten Öffnen des Editors nur die geänderten Werte (z. B. nur
 *      die Farbe, ohne Strichstärke). Fehlende Werte kommen jetzt aus Standard und Regeln – wie nach dem Öffnen des Editors.
 * API: SmartHomeDesigner.open()/close()/toggle()/isOpen()/version · SmartHomeStyle.resolve(…) · SmartHomeDesigner.export()/import()
 * ========================================================================== */
(function (global) {
    'use strict';
    if (global.SmartHomeDesigner) return;

    const VERSION = '1.6.2';
    const doc = global.document;
    const $ = id => doc.getElementById(id);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const clone = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
    const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
    const safe = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch (e) { return fb; } };
    const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const keysOf = o => (isObj(o) ? Object.keys(o) : []);
    const LOG = [];
    const note = (k, m) => { LOG.push(k + ': ' + String(m).slice(0, 200)); if (LOG.length > 20) LOG.shift(); };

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
    const hex2 = n => ('0' + clamp(Math.round(n), 0, 255).toString(16)).slice(-2);
    const hex6 = s => { const c = parseColor(s); return c ? '#' + hex2(c[0]) + hex2(c[1]) + hex2(c[2]) : null; };
    const rgbaOf = (s, a) => { const c = parseColor(s) || [255, 255, 255, 1]; return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (a === undefined ? c[3] : a) + ')'; };

    // ------------------------------------------------------------------
    // Kategorien
    // ------------------------------------------------------------------
    const KINDS = [
        { k: 'floor', label: 'Boden', plural: 'Böden', icon: '▦' },
        { k: 'wall', label: 'Wand', plural: 'Wände', icon: '▭' },
        { k: 'door', label: 'Tür', plural: 'Türen', icon: '🚪' },
        { k: 'window', label: 'Fenster', plural: 'Fenster', icon: '🪟' },
        { k: 'furniture', label: 'Möbel', plural: 'Möbel', icon: '🛋️' },
        { k: 'device', label: 'Gerät / Lampe', plural: 'Geräte & Lampen', icon: '💡' },
        { k: 'smart', label: 'Smart-Container', plural: 'Smart-Container', icon: '📦' },
        { k: 'garden', label: 'Garten', plural: 'Gartenelemente', icon: '🌿' }
    ];
    const kindInfo = k => KINDS.find(x => x.k === k) || KINDS[0];
    const OBJ_KINDS = ['furniture', 'device', 'smart', 'garden'];
    const LIST_OF = { furniture: 'furniture', device: 'devices', smart: 'smartContainers', garden: 'garden' };
    const isObjKind = k => OBJ_KINDS.indexOf(k) >= 0;
    const LEVEL_NO = { project: 1, floor: 2, room: 3, element: 4 };
    const LEVEL_LABEL = { project: 'Projekt', floor: 'Etage', room: 'Raum', element: 'Element', default: 'Standard' };

    const TYPE_LABELS = {
        zimmertuer: 'Zimmertür', haustuer: 'Haustür', terrassentuer: 'Terrassentür', falttuer: 'Falttür', schiebetuer: 'Schiebetür', garagentor: 'Garagentor', gartentor: 'Gartentor', durchgang: 'Offener Durchgang', dachluke: 'Dachluke',
        fenster: 'Fenster', fenster_doppelt: 'Doppelfenster', fenster_kipp: 'Kippfenster', fenster_schiebe: 'Schiebefenster', fenster_rund: 'Rundes Fenster', dachfenster: 'Dachfenster'
    };
    function typeLabel(kind, type) {
        if (!type) return kindInfo(kind).label;
        if (TYPE_LABELS[type]) return TYPE_LABELS[type];
        const od = safe(() => (typeof roomObjectDef === 'function') ? roomObjectDef(type) : null, null);
        return (od && od.label) || String(type).replace(/_/g, ' ');
    }

    // ------------------------------------------------------------------
    // Eigenschaften (Schema) und Standardwerte
    // ------------------------------------------------------------------
    const DOOR_FALLBACK = { blatt: { color: '#ffffff', strokeWidth: 4, effect: 'none', effectStrength: 0, effectColor: '#ffffff' }, schwelle: { color: '#cccccc', strokeWidth: 2 }, arc: { color: '#ffffff', strokeWidth: 2 }, hinge: { color: '#ffffff', strokeWidth: 2 } };
    const DOOR_COMPS = ['blatt', 'schwelle', 'arc', 'hinge'];
    const DOOR_COMP_LABEL = { blatt: 'Türblatt', schwelle: 'Schwelle', arc: 'Öffnungsbogen', hinge: 'Scharnier' };
    // Bauteile je Türtyp (wie getDoorComponents im Editor; eigene Tabelle, damit auch die Ansicht ohne Editor richtig arbeitet)
    const DOOR_TYPE_COMPS = { zimmertuer: DOOR_COMPS, haustuer: DOOR_COMPS, terrassentuer: DOOR_COMPS, gartentor: DOOR_COMPS, garagentor: ['blatt', 'schwelle'], falttuer: ['blatt', 'schwelle'], schiebetuer: ['blatt', 'schwelle'], durchgang: ['schwelle'], dachluke: ['blatt', 'hinge'] };
    // Ohne Typ (Kategorie „Alle Türen“) gelten alle Bauteile: jeder Türtyp nutzt davon, was er hat
    const doorComponents = type => { if (!type) return DOOR_COMPS.slice(); const ed = safe(() => global.getDoorComponents({ type: type }), null); return (Array.isArray(ed) ? ed : (DOOR_TYPE_COMPS[type] || ['blatt'])).filter(c => DOOR_COMPS.indexOf(c) >= 0); };

    function flatDoor(design) {
        const o = {};
        DOOR_COMPS.forEach(c => { if (design && isObj(design[c])) Object.keys(design[c]).forEach(k => { o[c + '.' + k] = design[c][k]; }); });
        return o;
    }
    function unflatDoor(flat, legacy) {
        const d = {};
        Object.keys(flat).forEach(k => { const i = k.indexOf('.'); if (i < 0) return; const c = k.slice(0, i), p = k.slice(i + 1); (d[c] = d[c] || {})[p] = flat[k]; });
        if (legacy) { if (legacy.viewModes) d.viewModes = legacy.viewModes; if (legacy.scope) d.scope = legacy.scope; }
        return d;
    }
    const DEF_CACHE = {};
    function defaultsFor(kind, type) {
        const ck = kind + ':' + (kind === 'door' ? type || '' : '');
        if (DEF_CACHE[ck]) return DEF_CACHE[ck];
        let d;
        switch (kind) {
            case 'floor': d = { color: '#787878', alpha: 10, pattern: 'none', patternColor: '#ffffff', patternAlpha: 14, patternScale: 100, noise: true }; break;
            case 'wall': d = { color: '#ffffff', width: 4, alpha: 100, dash: 'solid', cap: 'butt', glow: 0, glowColor: '#ff5a5a' }; break;
            case 'door': d = flatDoor(safe(() => global.createDoorDesign(type), null) || DOOR_FALLBACK); break;
            case 'window': d = { closedColor: '#4aa3ff', openColor: '#ffa94d', lineScale: 100 }; break;
            default: d = { color: null, alpha: 100, outlineColor: null };
        }
        DEF_CACHE[ck] = d;
        return d;
    }

    const OPT = {
        pattern: [['none', 'Kein Muster'], ['dots', 'Punkte'], ['grid', 'Gitter'], ['hatch', 'Schraffur'], ['planks', 'Dielen'], ['tiles', 'Fliesen'], ['checker', 'Schachbrett']],
        dash: [['solid', 'Durchgezogen'], ['dashed', 'Gestrichelt'], ['dotted', 'Gepunktet'], ['dashdot', 'Strich-Punkt']],
        cap: [['butt', 'Gerade'], ['round', 'Rund'], ['square', 'Eckig']],
        effect: [['none', 'Keiner'], ['shadow', 'Schatten'], ['glow', 'Leuchten'], ['outline', 'Umrandung'], ['blur', 'Weichzeichnen']]
    };

    // Schema: Gruppen → Zeilen. type: color | range | select | seg | toggle ; nullable: "Original" erlaubt; showIf: Sichtbarkeitsregel
    function schemaFor(kind, type) {
        switch (kind) {
            case 'floor': return [
                { g: 'Fläche', items: [{ k: 'color', t: 'color', l: 'Bodenfarbe' }, { k: 'alpha', t: 'range', l: 'Deckkraft', min: 0, max: 100, unit: '%' }] },
                { g: 'Muster', items: [{ k: 'pattern', t: 'select', l: 'Muster', opt: OPT.pattern },
                    { k: 'patternColor', t: 'color', l: 'Musterfarbe', showIf: p => p.pattern !== 'none' }, { k: 'patternAlpha', t: 'range', l: 'Musterstärke', min: 0, max: 100, unit: '%', showIf: p => p.pattern !== 'none' },
                    { k: 'patternScale', t: 'range', l: 'Mustergröße', min: 30, max: 300, unit: '%', showIf: p => p.pattern !== 'none' }] },
                { g: 'Oberfläche', items: [{ k: 'noise', t: 'toggle', l: 'Körnung (feines Rauschen)' }] }];
            case 'wall': return [
                { g: 'Linie', items: [{ k: 'color', t: 'color', l: 'Wandfarbe' }, { k: 'width', t: 'range', l: 'Stärke', min: 1, max: 24, unit: ' px' }, { k: 'alpha', t: 'range', l: 'Deckkraft', min: 10, max: 100, unit: '%' },
                    { k: 'dash', t: 'select', l: 'Linienart', opt: OPT.dash }, { k: 'cap', t: 'seg', l: 'Enden', opt: OPT.cap }] },
                { g: 'Leuchteffekt', items: [{ k: 'glow', t: 'range', l: 'Leuchten', min: 0, max: 100, unit: '%' }, { k: 'glowColor', t: 'color', l: 'Leuchtfarbe', showIf: p => p.glow > 0 }] }];
            case 'door': return doorComponents(type).map(c => ({ g: DOOR_COMP_LABEL[c], items: [{ k: c + '.color', t: 'color', l: 'Farbe' }, { k: c + '.strokeWidth', t: 'range', l: 'Strichstärke', min: 1, max: 20, unit: ' px' }].concat(c === 'blatt' ? [
                { k: 'blatt.effect', t: 'select', l: 'Effekt', opt: OPT.effect }, { k: 'blatt.effectStrength', t: 'range', l: 'Effektstärke', min: 0, max: 100, unit: '%', showIf: p => p['blatt.effect'] !== 'none' },
                { k: 'blatt.effectColor', t: 'color', l: 'Effektfarbe', showIf: p => p['blatt.effect'] !== 'none' }] : []) }));
            case 'window': return [
                { g: 'Farben', items: [{ k: 'closedColor', t: 'color', l: 'Geschlossen' }, { k: 'openColor', t: 'color', l: 'Offen' }] },
                { g: 'Linie', items: [{ k: 'lineScale', t: 'range', l: 'Strichstärke', min: 50, max: 300, unit: '%' }] }];
            default: return [
                { g: 'Darstellung', items: [{ k: 'color', t: 'color', l: 'Farbe', nullable: true }, { k: 'alpha', t: 'range', l: 'Deckkraft', min: 10, max: 100, unit: '%' }, { k: 'outlineColor', t: 'color', l: 'Umrissfarbe', nullable: true }] }];
        }
    }

    // ------------------------------------------------------------------
    // Projekt / Orte
    // ------------------------------------------------------------------
    let STORED = { raw: null, data: null };
    function readStored() {
        try {
            const id = global.localStorage.getItem('last_project');
            const raw = id ? global.localStorage.getItem('project_' + id) : null;
            if (!raw) return null;
            if (raw !== STORED.raw) { STORED = { raw: raw, data: JSON.parse(raw) }; }
            return STORED.data;
        } catch (e) { return null; }
    }
    function getProject() {
        // 1.6.1: Der Editor legt beim Seitenstart ein LEERES Platzhalter-Projekt an (ohne meta.id). Erst wenn er ein Projekt
        //        geladen hat (meta.id gesetzt), ist es maßgeblich – vorher gilt der gespeicherte Stand (sonst fehlten die Stile in der Ansicht).
        const live = safe(() => (typeof project !== 'undefined' && project && project.meta && project.meta.id && project.rooms) ? project : null, null);
        return live || readStored();
    }
    const getRD = () => (typeof RoomDesigner !== 'undefined' ? RoomDesigner : null);
    function locOf(proj) {
        const rid = safe(() => activeRoomId, null), room = proj && proj.rooms ? proj.rooms[rid] : null;
        return { roomId: rid, floorId: room ? room.floorId : safe(() => activeFloorId, null) };
    }
    function ensure(obj, path) { let o = obj; path.forEach(k => { if (!isObj(o[k])) o[k] = {}; o = o[k]; }); return o; }
    function ensureStyle(proj) { if (!isObj(proj.style)) proj.style = {}; return proj.style; }

    // ------------------------------------------------------------------
    // Verbundene Türen: zwei Türen, die zwei Räume verbinden, sind EINE Tür
    // ------------------------------------------------------------------
    const DBG = { noPairs: false };
    const activeRid = () => String(safe(() => activeRoomId, '') || '');
    const hasLink = v => v !== undefined && v !== null && v !== '' && v !== false;
    const entriesOf = (arr, table) => (Array.isArray(arr) ? arr : []).map(e => (typeof e === 'string' || typeof e === 'number') ? (table && table[e]) : e).filter(isObj);
    function doorsOfRoom(proj, rid) {                                    // der aktive Raum steht im Editor (aktueller als im Projekt)
        const RD = getRD();
        if (String(rid) === activeRid()) {
            // Beim Zeichnen der Hintergrundräume (Etagenansicht) tauscht der Editor RoomDesigner.doors gegen die Türen des gezeichneten Raums:
            // dann gilt die zu Beginn des Durchgangs gemerkte Liste des AKTIVEN Raums.
            const act = (typeof PASS !== 'undefined' && PASS && PASS.activeDoors) || (RD && Array.isArray(RD.doors) ? RD.doors : null);
            if (act) return act.filter(isObj);
        }
        const r = proj.rooms && proj.rooms[rid];
        return r ? entriesOf(r.doors, proj.doors) : [];
    }
    // → null (Tür ohne Gegenseite) oder { P, S, dP, dS, partner }: P = Primärraum (ausdrücklich gesetzt, sonst der in der Etage zuerst stehende), S = Sekundärraum
    function pairOf(proj, rid, d) {
        if (DBG.noPairs || !proj || !proj.rooms || !isObj(d) || !hasLink(d.connectsToRoom)) return null;
        rid = String(rid);
        const Q = String(d.connectsToRoom);
        if (Q === rid || !proj.rooms[Q]) return null;
        let best = null, bd = Infinity;
        doorsOfRoom(proj, Q).forEach(x => {
            if (!hasLink(x.connectsToRoom) || String(x.connectsToRoom) !== rid) return;
            const dist = Math.hypot((+x.x || 0) - (+d.x || 0), (+x.y || 0) - (+d.y || 0));
            if (dist < bd) { bd = dist; best = x; }
        });
        if (!best) return null;
        const room = proj.rooms[rid], fl = room && proj.floors && proj.floors[room.floorId];
        const ids = ((fl && fl.rooms) || []).map(String);
        const ord = id => { const i = ids.indexOf(id); return i < 0 ? 1e9 : i; };
        let P = (ord(Q) < ord(rid) || (ord(Q) === ord(rid) && Q < rid)) ? Q : rid;
        const ex = [d.primaryRoomId, best.primaryRoomId].find(v => hasLink(v) && (String(v) === rid || String(v) === Q));
        if (ex !== undefined) P = String(ex);
        const S = P === rid ? Q : rid;
        return { P: P, S: S, dP: P === rid ? d : best, dS: P === rid ? best : d, partner: best };
    }
    // Ort und Element-Stil einer Tür für die Stil-Auflösung: bei verbundenen Türen für BEIDE Hälften identisch
    function doorCtx(proj, rid, d) {
        const room = proj.rooms && proj.rooms[rid], pair = pairOf(proj, rid, d);
        const own = isObj(d.style) && keysOf(d.style).length ? d.style : null;
        if (!pair) return { loc: { roomId: String(rid), floorId: room ? room.floorId : null }, type: d.type, bag: own, pair: null };
        const rP = proj.rooms[pair.P], bS = isObj(pair.dS.style) && keysOf(pair.dS.style).length ? pair.dS.style : null, bP = isObj(pair.dP.style) && keysOf(pair.dP.style).length ? pair.dP.style : null;
        return { loc: { roomId: pair.P, floorId: rP ? rP.floorId : (room ? room.floorId : null), rooms: [pair.S, pair.P] }, type: pair.dP.type || d.type, bag: (bS || bP) ? Object.assign({}, bS || {}, bP || {}) : null, pair: pair };
    }

    // ------------------------------------------------------------------
    // Auflösung (Vererbung)
    // ------------------------------------------------------------------
    let REV = 1;
    const ANY = { p: null, rev: 0, v: false };
    const touch = () => { REV++; ANY.p = null; };
    // Die Etagenansicht hält Kopien der anderen Räume; nach Änderungen an Daten außerhalb des aktiven Raums muss sie neu aufgebaut werden
    const dirtyFloor = () => { const RD = getRD(); if (RD) RD._floorCacheDirty = true; };

    function bagsAt(root, kind, type) {
        const out = [], d = root && root.defaults;
        if (!isObj(d)) return out;
        if (isObj(d[kind]) && keysOf(d[kind]).length) out.push(d[kind]);
        if (type && isObj(d[kind + ':' + type]) && keysOf(d[kind + ':' + type]).length) out.push(d[kind + ':' + type]);
        return out;
    }
    function wallItems(room, walls) {                                  // Überschreibungen einzelner Wände → { index: bag }
        const ws = room && room.style && room.style.walls;
        if (!Array.isArray(ws) || !ws.length || !walls) return null;
        const map = {};
        if (room.style.wn === walls.length) { ws.forEach(it => { if (walls[it.i]) map[it.i] = it.s; }); return map; }
        const used = {};
        ws.forEach(it => {
            let best = -1, bd = 1e9;
            walls.forEach((w, i) => { if (used[i]) return; const m = [(w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2], d = Math.hypot(m[0] - it.m[0], m[1] - it.m[1]); if (d < bd) { bd = d; best = i; } });
            if (best >= 0 && bd < 120) { used[best] = true; map[best] = it.s; }
        });
        return map;
    }
    // proj/loc: Projekt, {floorId, roomId, rooms?}. rooms = mehrere Räume (aufsteigende Priorität), die auf Raum-Ebene gelten (verbundene Türen).
    // elBag: Elementstil (oder Wand-Bag).  opts.upTo: höchste Ebene, die einbezogen wird.
    function resolve(proj, loc, kind, type, elBag, opts) {
        const def = defaultsFor(kind, type), out = Object.assign({}, def), src = {};
        Object.keys(def).forEach(k => { src[k] = 'default'; });
        const lim = opts && opts.upTo ? LEVEL_NO[opts.upTo] : 9, layers = [];
        if (proj) {
            const fl = proj.floors && proj.floors[loc.floorId];
            bagsAt(proj.style, kind, type).forEach(b => layers.push(['project', b]));
            bagsAt(fl && fl.style, kind, type).forEach(b => layers.push(['floor', b]));
            const rms = (loc.rooms && loc.rooms.length) ? loc.rooms : [loc.roomId];
            rms.forEach(id => { const rm = proj.rooms && proj.rooms[id]; bagsAt(rm && rm.style, kind, type).forEach(b => layers.push(['room', b])); });
        }
        if (isObj(elBag) && keysOf(elBag).length) layers.push(['element', elBag]);
        layers.forEach(l => {
            if (LEVEL_NO[l[0]] > lim) return;
            Object.keys(l[1]).forEach(k => { if (k.charAt(0) !== '_' && k in def) { out[k] = l[1][k]; src[k] = l[0]; } });
        });
        if (kind === 'door') {                                            // Türstile wirken nur auf Bauteile, die der Türtyp hat (Durchgang: nur Schwelle)
            const comps = doorComponents(type);
            Object.keys(def).forEach(k => { if (src[k] !== 'default' && comps.indexOf(k.split('.')[0]) < 0) { out[k] = def[k]; src[k] = 'default'; } });
        }
        return { props: out, src: src };
    }
    const isDefaultProps = (kind, type, props) => eq(props, defaultsFor(kind, type));

    function anyStyle(proj) {                                           // gibt es überhaupt Stile? (Schnellprüfung: ohne Stile bleibt alles beim Alten)
        if (!proj) return false;
        if (ANY.p === proj && ANY.rev === REV) return ANY.v;
        let v = false;
        const s = proj.style;
        if (s && (keysOf(s.scene).length || keysOf(s.defaults).length)) v = true;
        if (!v) keysOf(proj.floors).forEach(id => { const f = proj.floors[id]; if (f && f.style && keysOf(f.style.defaults).length) v = true; });
        if (!v) keysOf(proj.rooms).forEach(id => {
            const r = proj.rooms[id]; if (!r) return;
            if (r.style && (keysOf(r.style.defaults).length || (r.style.walls && r.style.walls.length))) v = true;
            if (!v) {
                const els = [].concat(r.doors || [], Array.isArray(r.windows) ? r.windows : [], r.furniture || [], r.devices || [], r.smartContainers || [], r.garden || []);
                for (let i = 0; i < els.length && !v; i++) if (isObj(els[i]) && isObj(els[i].style) && keysOf(els[i].style).length) v = true;
            }
        });
        ANY.p = proj; ANY.rev = REV; ANY.v = v;
        return v;
    }

    // ------------------------------------------------------------------
    // Schreiben
    // ------------------------------------------------------------------
    // Ziel: { level, kind, type, key, el, wallIdx }
    function bagOf(proj, loc, t, create) {
        const RD = getRD();
        if (t.level === 'element') {
            if (t.kind === 'wall') {
                const room = proj.rooms[loc.roomId]; if (!room) return null;
                const walls = RD ? RD.walls : null; if (!walls || !walls[t.wallIdx]) return null;
                const w = walls[t.wallIdx], mid = [(w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2];
                if (room.style && room.style.wn !== walls.length) normalizeWalls(room, walls);
                let it = (room.style && room.style.walls || []).find(x => x.i === t.wallIdx);
                if (!it && create) { ensure(room, ['style']); if (!Array.isArray(room.style.walls)) room.style.walls = []; it = { i: t.wallIdx, m: mid, s: {} }; room.style.walls.push(it); room.style.wn = walls.length; }
                if (it) it.m = mid;
                return it ? it.s : null;
            }
            if (!t.el) return null;
            if (!isObj(t.el.style)) { if (!create) return null; t.el.style = {}; }
            return t.el.style;
        }
        let root = null;
        if (t.level === 'project') root = create ? ensureStyle(proj) : proj.style;
        else if (t.level === 'floor') { const f = proj.floors && proj.floors[loc.floorId]; if (!f) return null; if (create && !isObj(f.style)) f.style = {}; root = f.style; }
        else { const r = proj.rooms && proj.rooms[loc.roomId]; if (!r) return null; if (create && !isObj(r.style)) r.style = {}; root = r.style; }
        if (!root) return null;
        if (!isObj(root.defaults)) { if (!create) return null; root.defaults = {}; }
        if (!isObj(root.defaults[t.key])) { if (!create) return null; root.defaults[t.key] = {}; }
        return root.defaults[t.key];
    }
    function normalizeWalls(room, walls) {                                // nach Änderung der Punktzahl neu zuordnen
        const map = wallItems(room, walls) || {}, items = [];
        Object.keys(map).forEach(i => { const w = walls[i]; items.push({ i: +i, m: [(w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2], s: map[i] }); });
        room.style.walls = items; room.style.wn = walls.length;
    }
    function tidy(proj, loc, t) {                                         // leere Hüllen entfernen
        if (t.level === 'element') {
            if (t.kind === 'wall') {
                const room = proj.rooms[loc.roomId]; if (!room || !room.style || !room.style.walls) return;
                room.style.walls = room.style.walls.filter(it => keysOf(it.s).length);
                if (!room.style.walls.length) { delete room.style.walls; delete room.style.wn; }
                if (!keysOf(room.style).length) delete room.style;
            } else if (t.el && isObj(t.el.style) && !keysOf(t.el.style).length) delete t.el.style;
            return;
        }
        const holder = t.level === 'project' ? proj : t.level === 'floor' ? (proj.floors || {})[loc.floorId] : (proj.rooms || {})[loc.roomId];
        if (!holder || !isObj(holder.style)) return;
        const d = holder.style.defaults;
        if (isObj(d)) { if (isObj(d[t.key]) && !keysOf(d[t.key]).length) delete d[t.key]; if (!keysOf(d).length) delete holder.style.defaults; }
        if (!keysOf(holder.style).length) delete holder.style;
    }

    // ------------------------------------------------------------------
    // Vorlagen
    // ------------------------------------------------------------------
    const D = (c, w) => ({ 'blatt.color': c, 'arc.color': c, 'hinge.color': c, 'schwelle.color': w || c });
    const PRESETS = [
        { id: 'standard', name: 'Standard', desc: 'So sah es bisher aus', scene: {}, defaults: {} },
        { id: 'modern', name: 'Modern dunkel', desc: 'Klar, kühl, zurückhaltend', scene: { bg: '#0d0f12', gridColor: '#2a2f36', gridAlpha: 25 },
          defaults: { floor: { color: '#2b3038', alpha: 55, noise: false }, wall: { color: '#e6e9ee', width: 5, cap: 'square' }, door: D('#9fb3c8', '#4c5a69'), window: { closedColor: '#59c3ff', openColor: '#ffb454' }, furniture: { color: '#5d6b7b' }, device: { color: '#4cc9a0' }, smart: { color: '#c792ea' }, garden: { color: '#5fae6b' } } },
        { id: 'blueprint', name: 'Blaupause', desc: 'Technischer Bauplan in Blau', scene: { bg: '#0a2540', gridColor: '#2f6fa8', gridAlpha: 50 },
          defaults: { floor: { color: '#0e3b66', alpha: 60, pattern: 'grid', patternColor: '#6db3ff', patternAlpha: 25, patternScale: 60, noise: false }, wall: { color: '#d6ecff', width: 3 }, door: D('#bfe3ff'), window: { closedColor: '#7fd1ff', openColor: '#ffd479' },
            furniture: { color: '#1b5c96', outlineColor: '#bfe3ff' }, device: { color: '#2a7bbd', outlineColor: '#bfe3ff' }, smart: { color: '#3b8fd6', outlineColor: '#bfe3ff' }, garden: { color: '#1f7a6a', outlineColor: '#bfe3ff' } } },
        { id: 'paper', name: 'Papier hell', desc: 'Heller Plan wie gezeichnet', scene: { bg: '#f2efe8', gridColor: '#c9c3b6', gridAlpha: 60 },
          defaults: { floor: { color: '#e8dfcc', alpha: 70, pattern: 'dots', patternColor: '#b5a98e', patternAlpha: 50, noise: false }, wall: { color: '#2d2a26', width: 6 }, door: D('#3b2f2f', '#6b5b45'), window: { closedColor: '#2c7be5', openColor: '#d9822b' },
            furniture: { color: '#c9b99a', outlineColor: '#6b5b45' }, device: { color: '#e0c36a', outlineColor: '#6b5b45' }, smart: { color: '#b9a0d8', outlineColor: '#6b5b45' }, garden: { color: '#9cc48a', outlineColor: '#6b5b45' } } },
        { id: 'wood', name: 'Warmes Holz', desc: 'Dielenboden, helle Wände', scene: { bg: '#1a1410', gridColor: '#3a2e24', gridAlpha: 30 },
          defaults: { floor: { color: '#b9854e', alpha: 45, pattern: 'planks', patternColor: '#6e4a25', patternAlpha: 40, noise: false }, wall: { color: '#f5e6cf', width: 6 }, door: D('#7a4a21', '#3b2614'), window: { closedColor: '#8ec5ff', openColor: '#ffbb66' },
            furniture: { color: '#d8b48a' }, device: { color: '#f0cf7a' }, smart: { color: '#b59adf' }, garden: { color: '#7fae66' } } },
        { id: 'neon', name: 'Neon', desc: 'Leuchtende Linien auf Schwarz', scene: { bg: '#05050c', gridColor: '#1a1a3a', gridAlpha: 40 },
          defaults: { floor: { color: '#0b0b1e', alpha: 80, pattern: 'grid', patternColor: '#7b2cff', patternAlpha: 25, noise: false }, wall: { color: '#00e5ff', width: 4, glow: 70, glowColor: '#00e5ff' }, door: Object.assign(D('#ff2bd6'), { 'blatt.effect': 'glow', 'blatt.effectStrength': 60, 'blatt.effectColor': '#ff2bd6' }), window: { closedColor: '#00ffa3', openColor: '#ffe14d' },
            furniture: { color: '#2a1a5e', outlineColor: '#ff2bd6' }, device: { color: '#1a3a5e', outlineColor: '#00e5ff' }, smart: { color: '#3a1a5e', outlineColor: '#b26bff' }, garden: { color: '#0e4a3a', outlineColor: '#00ffa3' } } },
        { id: 'sketch', name: 'Skizze', desc: 'Schraffur und runde Linien', scene: { bg: '#fbfaf6', gridColor: '#e2ded2', gridAlpha: 70 },
          defaults: { floor: { color: '#ffffff', alpha: 0, pattern: 'hatch', patternColor: '#9a948a', patternAlpha: 35, patternScale: 140, noise: false }, wall: { color: '#222222', width: 3, cap: 'round' }, door: D('#333333', '#555555'), window: { closedColor: '#3a6ea5', openColor: '#b5651d' },
            furniture: { color: '#ffffff', outlineColor: '#333333', alpha: 90 }, device: { color: '#fff3c4', outlineColor: '#333333', alpha: 90 }, smart: { color: '#efe3ff', outlineColor: '#333333', alpha: 90 }, garden: { color: '#e4f2da', outlineColor: '#333333', alpha: 90 } } }
    ];
    const LIB_KEY = 'smarthome_designer_presets';
    const loadLib = () => safe(() => JSON.parse(global.localStorage.getItem(LIB_KEY) || '[]'), []).filter(p => p && p.id && isObj(p.defaults));
    const saveLib = arr => { try { global.localStorage.setItem(LIB_KEY, JSON.stringify(arr.slice(0, 40))); } catch (e) { note('Bibliothek', e.message); } };

    // ==================================================================
    // Zeichen-Hilfen
    // ==================================================================
    const CTXP = global.CanvasRenderingContext2D && global.CanvasRenderingContext2D.prototype;
    // Setzt Eigenschaften der Zeichenfläche abgefangen: map = { stroke, fill, shadow, width, alpha } (Funktionen: Wert → neuer Wert)
    function intercept(ctx, map) {
        const done = [];
        const def = (prop, fn) => {
            if (!fn || !CTXP) return;
            const d = Object.getOwnPropertyDescriptor(CTXP, prop); if (!d || !d.set) return;
            Object.defineProperty(ctx, prop, { configurable: true, get() { return d.get.call(ctx); }, set(v) { let nv = v; try { nv = fn(v); } catch (e) { nv = v; } d.set.call(ctx, nv); } });
            done.push(prop);
        };
        def('strokeStyle', map.stroke); def('fillStyle', map.fill); def('shadowColor', map.shadow); def('lineWidth', map.width); def('globalAlpha', map.alpha);
        return () => { done.forEach(p => { try { delete ctx[p]; } catch (e) { /* ignore */ } }); };
    }
    // Erfasst Linien, die fn zeichnen würde (ohne zu zeichnen): → [{a:[x,y], b:[x,y]}]
    function capture(ctx, fn) {
        const segs = []; let cur = null, last = null;
        const own = {
            beginPath() { cur = []; last = null; }, closePath() { /* ignorieren */ },
            moveTo(x, y) { last = [x, y]; },
            lineTo(x, y) { if (last) { cur = cur || []; cur.push({ a: last, b: [x, y] }); } last = [x, y]; },
            stroke() { if (cur) cur.forEach(s => segs.push(s)); cur = null; }
        };
        Object.keys(own).forEach(k => Object.defineProperty(ctx, k, { configurable: true, writable: true, value: own[k] }));
        try { fn(); } finally { Object.keys(own).forEach(k => { try { delete ctx[k]; } catch (e) { /* ignore */ } }); }
        return segs;
    }
    function dashArr(dash, w) {
        switch (dash) {
            case 'dashed': return [w * 3, w * 2];
            case 'dotted': return [0.1, w * 2];
            case 'dashdot': return [w * 3, w * 1.4, 0.1, w * 1.4];
            default: return [];
        }
    }
    function strokeSeg(ctx, a, b, p, wScale) {
        const w = Math.max(0.5, p.width * (wScale || 1));
        ctx.save();
        ctx.strokeStyle = rgbaOf(p.color, clamp(p.alpha, 0, 100) / 100);
        ctx.lineWidth = w; ctx.lineCap = p.dash === 'dotted' ? 'round' : p.cap; ctx.setLineDash(dashArr(p.dash, w));
        if (p.glow > 0) { ctx.shadowColor = p.glowColor; ctx.shadowBlur = p.glow * 0.35 * Math.max(1, w / 4); }
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        ctx.restore();
    }
    const nearSeg = (px, py, w) => {
        const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy; if (!L2) return 1e9;
        const t = clamp(((px - w.x1) * dx + (py - w.y1) * dy) / L2, 0, 1);
        return Math.hypot(px - (w.x1 + dx * t), py - (w.y1 + dy * t));
    };
    function matchWall(walls, sg) {
        const mx = (sg.a[0] + sg.b[0]) / 2, my = (sg.a[1] + sg.b[1]) / 2;
        let best = -1, bd = 2.5;
        (walls || []).forEach((w, i) => { const d = nearSeg(mx, my, w); if (d < bd) { bd = d; best = i; } });
        return best;
    }

    // Bodenmuster (Welt-Koordinaten, Aufrufer hat bereits auf den Raum geclippt)
    function paintPattern(ctx, bb, p) {
        const s = clamp(p.patternScale, 20, 400) / 100;
        const W = bb.x1 - bb.x0, Hh = bb.y1 - bb.y0;
        let step = 1;
        const capStep = base => { const n = (W / base) * (Hh / base); return n > 5000 ? base * Math.sqrt(n / 5000) : base; };
        ctx.save();
        ctx.globalAlpha = clamp(p.patternAlpha, 0, 100) / 100; ctx.strokeStyle = p.patternColor; ctx.fillStyle = p.patternColor; ctx.lineWidth = 1;
        switch (p.pattern) {
            case 'dots': step = capStep(24 * s); for (let y = Math.floor(bb.y0 / step) * step; y <= bb.y1; y += step) for (let x = Math.floor(bb.x0 / step) * step; x <= bb.x1; x += step) { ctx.beginPath(); ctx.arc(x + step / 2, y + step / 2, Math.max(1, 2 * s), 0, 6.2832); ctx.fill(); } break;
            case 'grid': step = capStep(40 * s); ctx.beginPath(); for (let x = Math.floor(bb.x0 / step) * step; x <= bb.x1; x += step) { ctx.moveTo(x, bb.y0); ctx.lineTo(x, bb.y1); } for (let y = Math.floor(bb.y0 / step) * step; y <= bb.y1; y += step) { ctx.moveTo(bb.x0, y); ctx.lineTo(bb.x1, y); } ctx.stroke(); break;
            case 'hatch': step = capStep(16 * s) * 1.4; ctx.beginPath(); for (let k = bb.x0 - Hh - step; k <= bb.x1 + step; k += step) { ctx.moveTo(k, bb.y0); ctx.lineTo(k + Hh, bb.y1); } ctx.stroke(); break;
            case 'planks': {
                const ph = capStep(26 * s), len = ph * 6.2; let r = 0;
                for (let y = Math.floor(bb.y0 / ph) * ph; y <= bb.y1; y += ph, r++) {
                    ctx.beginPath(); ctx.moveTo(bb.x0, y); ctx.lineTo(bb.x1, y); ctx.stroke();
                    const off = ((r * 0.37) % 1) * len;
                    ctx.beginPath(); for (let x = Math.floor((bb.x0 - off) / len) * len + off; x <= bb.x1; x += len) { ctx.moveTo(x, y); ctx.lineTo(x, y + ph); } ctx.stroke();
                }
                break;
            }
            case 'tiles': { const sz = capStep(56 * s); ctx.lineWidth = 1.2; for (let y = Math.floor(bb.y0 / sz) * sz; y <= bb.y1; y += sz) for (let x = Math.floor(bb.x0 / sz) * sz; x <= bb.x1; x += sz) ctx.strokeRect(x + 1.5, y + 1.5, sz - 3, sz - 3); break; }
            case 'checker': { const sz = capStep(48 * s); let ry = 0; for (let y = Math.floor(bb.y0 / sz) * sz; y <= bb.y1; y += sz, ry++) { let rx = 0; for (let x = Math.floor(bb.x0 / sz) * sz; x <= bb.x1; x += sz, rx++) if ((rx + ry) % 2 === 0) ctx.fillRect(x, y, sz, sz); } break; }
            default: break;
        }
        ctx.restore();
    }
    const bboxOf = pts => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; pts.forEach(p => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }); return { x0: x0, y0: y0, x1: x1, y1: y1 }; };

    // Fensterfarben: Blau (geschlossen) und Orange (offen) werden auf die Stilfarben abgebildet; funktioniert unabhängig von der Editor-Version
    function mapWinColor(v, p) {
        const c = parseColor(v); if (!c) return v;
        if (c[2] >= c[0] + 40 && c[2] >= c[1]) return rgbaOf(p.closedColor, c[3]);
        if (c[0] >= c[2] + 80 && c[0] > c[1]) return rgbaOf(p.openColor, c[3]);
        return v;
    }
    const nearWhite = c => c && c[0] >= 200 && c[1] >= 200 && c[2] >= 200;

    // ------------------------------------------------------------------
    // Szene (Hintergrund, Raster)
    // ------------------------------------------------------------------
    let THEME_BAK = null;
    function sceneOf(proj) { return (proj && proj.style && isObj(proj.style.scene)) ? proj.style.scene : {}; }
    function applyScene() {
        const proj = getProject(), sc = sceneOf(proj), RD = getRD();
        if (RD && RD.canvas) RD.canvas.style.background = sc.bg || '';
        const th = global.SmartHomeTheme && global.SmartHomeTheme.colors;
        if (th) { if (THEME_BAK === null) THEME_BAK = th.background; th.background = (sc.bg && sc.view !== false) ? sc.bg : THEME_BAK; }
        const V = global.SmartHomeView;
        if (V && V.canvas && V.root) { try { V.draw(); } catch (e) { /* ignore */ } }
    }

    // ------------------------------------------------------------------
    // 3D: Wandfarbe (die 3D-Wände sind die einzigen Flächen, die mit fill('evenodd') gezeichnet werden)
    // ------------------------------------------------------------------
    const WALL3D = { cfg: null, installed: false, inWall: null };
    function ensureWall3D() {
        if (WALL3D.installed || !CTXP) return;
        WALL3D.installed = true;
        const of = CTXP.fill, os = CTXP.stroke, or = CTXP.restore;
        const tint = (ctx, prop) => {
            const c = parseColor(ctx[prop]); if (!c) return;
            if (c[0] === 255 && c[1] === 184 && c[2] === 108) return;              // aktiver Raum bleibt orange hervorgehoben
            ctx[prop] = rgbaOf(WALL3D.cfg.color, Math.min(1, c[3] * WALL3D.cfg.alpha));
        };
        CTXP.fill = function (a) { if (a === 'evenodd' && WALL3D.cfg) { try { tint(this, 'fillStyle'); } catch (e) { /* ignore */ } WALL3D.inWall = this; } return of.apply(this, arguments); };
        CTXP.stroke = function () { if (WALL3D.inWall === this && WALL3D.cfg) { try { tint(this, 'strokeStyle'); } catch (e) { /* ignore */ } } return os.apply(this, arguments); };
        CTXP.restore = function () { if (WALL3D.inWall === this) WALL3D.inWall = null; return or.apply(this, arguments); };
    }
    function setWall3D(p) {
        if (p && (p.color !== '#ffffff' || p.alpha !== 100)) { ensureWall3D(); WALL3D.cfg = { color: p.color, alpha: clamp(p.alpha, 10, 100) / 100 }; } else WALL3D.cfg = null;
    }

    // ==================================================================
    // EDITOR (2D und 3D)
    // ==================================================================
    // Zustand EINES Zeichendurchgangs (render). In der Etagenansicht zeichnet der Editor mehrere Räume nacheinander: drawFloorContext
    // tauscht die Daten je Raum aus und setzt _drawRoomId. Darum werden Stile JE GEZEICHNETEM RAUM aufgelöst – nie für den aktiven Raum allein.
    let PASS = null;
    function newPass(RD) {
        const proj = getProject();
        if (!proj || !proj.rooms || !RD) return null;
        let any = anyStyle(proj);
        if (!any) { const els = [].concat(RD.doors || [], RD.windows || [], RD.furniture || [], RD.devices || [], RD.smartContainers || [], RD.garden || []); any = els.some(e => isObj(e) && isObj(e.style) && keysOf(e.style).length); }
        return { proj: proj, any: any, scene: sceneOf(proj), cache: {}, activeDoors: Array.isArray(RD.doors) ? RD.doors.slice() : null };
    }
    function roomState(RD) {
        const P = PASS;
        if (!P || !P.any) return null;
        const rid = String(RD._drawRoomId || activeRid());
        if (Object.prototype.hasOwnProperty.call(P.cache, rid)) return P.cache[rid];
        const proj = P.proj, room = proj.rooms[rid];
        if (!room) return (P.cache[rid] = null);
        const loc = { roomId: rid, floorId: room.floorId }, st = { proj: proj, loc: loc, room: room, rid: rid, scene: P.scene }, walls = RD.walls;
        if (rid === activeRid() && room.style && room.style.walls && walls && room.style.wn !== walls.length) { try { normalizeWalls(room, walls); } catch (e) { /* ignore */ } }
        const wb = wallItems(room, walls), wc = {};
        st.floor = resolve(proj, loc, 'floor', null, null).props;
        st.floorOn = !isDefaultProps('floor', null, st.floor);
        st.wallProps = i => { if (wc[i]) return wc[i]; return (wc[i] = resolve(proj, loc, 'wall', null, i >= 0 && wb ? wb[i] : null).props); };
        st.wallOn = !isDefaultProps('wall', null, st.wallProps(-1)) || !!(wb && keysOf(wb).length);
        st.winProps = w => resolve(proj, loc, 'window', w.type, w.style).props;
        st.winOn = (RD.windows || []).some(w => !isDefaultProps('window', w.type, st.winProps(w)));
        st.objProps = (kind, el) => resolve(proj, loc, kind, el.type, el.style).props;
        st.objOn = OBJ_KINDS.some(k => (RD[LIST_OF[k]] || []).some(el => !isDefaultProps(k, el.type, st.objProps(k, el))));
        return (P.cache[rid] = st);
    }

    // Überlagerung (nur während des Zeichnens, danach werden die Originaldaten wiederhergestellt).
    // Türen: Das gespeicherte Design bleibt die Grundlage; nur ausdrücklich gesetzte Stilwerte kommen darüber. Verbundene Türen: für beide Hälften gleich.
    function doorDesignWith(proj, rid, d) {
        const ctx = doorCtx(proj, rid, d), r = resolve(proj, ctx.loc, 'door', ctx.type, ctx.bag);
        const keys = Object.keys(r.src).filter(k => r.src[k] !== 'default');
        if (!keys.length) return null;
        const base = isObj(d.design) ? clone(d.design) : {};
        keys.forEach(k => { const i = k.indexOf('.'), c = k.slice(0, i), p = k.slice(i + 1); if (!isObj(base[c])) base[c] = {}; base[c][p] = r.props[k]; });
        DOOR_COMPS.forEach(c => { const o = {}; Object.keys(r.props).forEach(k => { if (k.indexOf(c + '.') === 0) o[k.slice(c.length + 1)] = r.props[k]; }); base[c] = Object.assign(o, isObj(base[c]) ? base[c] : {}); });   // 1.6.2: fehlende Werte (Tür ohne gespeichertes Design) aus Standard/Regeln ergänzen
        return base;
    }
    function overlayDoors(list, proj, rid, undo) {
        (list || []).forEach(d => {
            if (!isObj(d)) return;
            const nd = doorDesignWith(proj, rid, d);
            if (!nd) return;
            const bak = d.design; d.design = nd; undo.push(() => { d.design = bak; });
        });
    }
    function overlayColors(lists, proj, loc, undo) {
        OBJ_KINDS.forEach(k => (lists[k] || []).forEach(el => {
            if (!isObj(el)) return;
            const p = resolve(proj, loc, k, el.type, el.style).props;
            if (p.color) { const bak = el.color; el.color = p.color; undo.push(() => { el.color = bak; }); }
        }));
    }
    const threeOn = () => !!safe(() => global.Smarthome3D && global.Smarthome3D.editor.amount() > 0, false);
    // 3D-Wandfarbe: in der Etagenansicht gilt EIN Wert für die ganze Etage (Projekt + Etage), im Einzelraum der Wert dieses Raums.
    function wall3dProps(RD, proj) {
        if (RD.floorMode) return resolve(proj, { roomId: null, floorId: safe(() => activeFloorId, null) }, 'wall', null, null).props;
        const aid = activeRid(), room = proj.rooms[aid];
        return resolve(proj, { roomId: aid, floorId: room ? room.floorId : null }, 'wall', null, null).props;
    }

    let DEPTH = 0;
    function installEditor() {
        const RD = getRD();
        if (!RD || typeof RD.render !== 'function') return false;
        if (!RD.__dsHooks) {
            RD.__dsHooks = true;
            const oFloor = RD.drawFloor, oWalls = RD.drawWalls, oWin = RD.drawWindows, oObj = RD.drawRoomObjects, oPoly = RD.drawPolygon, oDoors = RD.drawDoors;

            if (typeof oFloor === 'function') RD.drawFloor = function () {
                const st = roomState(this);
                if (!st || !st.floorOn || !this.points || this.points.length < 3) return oFloor.apply(this, arguments);
                const ctx = this.ctx, p = st.floor, pts = this.points;
                const path = () => { ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); if (this.isClosed) ctx.closePath(); };
                ctx.fillStyle = rgbaOf(p.color, clamp(p.alpha, 0, 100) / 100); path(); ctx.fill();
                ctx.save(); path(); ctx.clip();
                if (p.pattern !== 'none') paintPattern(ctx, bboxOf(pts), p);
                if (p.noise && this.floorNoiseCanvas) ctx.drawImage(this.floorNoiseCanvas, 0, 0);
                ctx.restore();
            };

            if (typeof oWalls === 'function') RD.drawWalls = function () {
                const st = roomState(this);
                if (!st || !st.wallOn) return oWalls.apply(this, arguments);
                const ctx = this.ctx;
                let segs = null;
                try { segs = capture(ctx, () => oWalls.apply(this, arguments)); } catch (e) { note('Wände', e.message); return oWalls.apply(this, arguments); }
                segs.forEach(sg => strokeSeg(ctx, sg.a, sg.b, st.wallProps(matchWall(this.walls, sg)), 1));
            };

            // Der Raum-Umriss (dünne Linie unter den Wänden) folgt der Wandfarbe; bei gestrichelten/gepunkteten, sehr dünnen oder transparenten Wänden entfällt er
            if (typeof oPoly === 'function') RD.drawPolygon = function () {
                const st = roomState(this);
                if (!st || !st.wallOn) return oPoly.apply(this, arguments);
                const ctx = this.ctx, p = st.wallProps(-1);
                if (p.dash !== 'solid' || p.width <= 2 || p.alpha < 100) {
                    Object.defineProperty(ctx, 'stroke', { configurable: true, writable: true, value() { /* Umriss unterdrückt */ } });
                    try { return oPoly.apply(this, arguments); } finally { try { delete ctx.stroke; } catch (e) { /* ignore */ } }
                }
                const un = intercept(ctx, { stroke: v => (v === '#ffffff' ? rgbaOf(p.color, clamp(p.alpha, 0, 100) / 100) : v) });
                try { return oPoly.apply(this, arguments); } finally { un(); }
            };

            // Türen: das Design jeder Tür wird für den GERADE gezeichneten Raum aufgelöst; verbundene Türen sehen auf beiden Seiten gleich aus
            if (typeof oDoors === 'function') RD.drawDoors = function () {
                const st = roomState(this);
                if (!st) return oDoors.apply(this, arguments);
                const undo = [];
                try { overlayDoors(this.doors, st.proj, st.rid, undo); return oDoors.apply(this, arguments); } finally { undo.forEach(f => f()); }
            };

            if (typeof oWin === 'function') RD.drawWindows = function () {
                const st = roomState(this);
                if (!st || !st.winOn) return oWin.apply(this, arguments);
                const ctx = this.ctx, all = this.windows || [], hit = global.hit, args = arguments;
                try {
                    all.forEach((w, i) => {
                        const p = st.winProps(w);
                        this.windows = [w];
                        global.hit = (hit && hit.type === 'window') ? (hit.index === i ? Object.assign({}, hit, { index: 0 }) : { type: 'none' }) : hit;
                        const un = intercept(ctx, { stroke: v => mapWinColor(v, p), fill: v => mapWinColor(v, p), shadow: v => mapWinColor(v, p), width: v => v * p.lineScale / 100 });
                        try { oWin.apply(this, args); } finally { un(); }
                    });
                } finally { this.windows = all; global.hit = hit; }
            };

            // Möbel, Geräte, Smart-Container, Garten (Parameter "noSelection" der Etagenansicht wird durchgereicht)
            if (typeof oObj === 'function') RD.drawRoomObjects = function () {
                const st = roomState(this);
                if (!st || !st.objOn) return oObj.apply(this, arguments);
                const self = this, ctx = this.ctx, hit = global.hit, args = arguments, noSel = !!args[0];
                const lists = {}; OBJ_KINDS.forEach(k => { lists[k] = this[LIST_OF[k]] || []; });
                const undo = [];
                overlayColors(lists, st.proj, st.loc, undo);
                const special = [], rest = {};
                OBJ_KINDS.forEach(k => { rest[k] = lists[k].filter(el => { const p = st.objProps(k, el); if (p.alpha !== 100 || p.outlineColor) { special.push({ k: k, el: el, p: p }); return false; } return true; }); });
                const remap = (k, subset) => (!noSel && hit && hit.type === k) ? (subset.indexOf(lists[k][hit.index]) >= 0 ? Object.assign({}, hit, { index: subset.indexOf(lists[k][hit.index]) }) : { type: 'none' }) : hit;
                const assign = sets => { OBJ_KINDS.forEach(k => { self[LIST_OF[k]] = sets[k]; }); };
                try {
                    if (OBJ_KINDS.some(k => rest[k].length)) { assign(rest); global.hit = (hit && rest[hit.type]) ? remap(hit.type, rest[hit.type]) : hit; oObj.apply(this, args); }
                    special.forEach(sp => {
                        const sets = {}; OBJ_KINDS.forEach(k => { sets[k] = k === sp.k ? [sp.el] : []; });
                        assign(sets); global.hit = (!noSel && hit && hit.type === sp.k) ? (lists[sp.k][hit.index] === sp.el ? Object.assign({}, hit, { index: 0 }) : { type: 'none' }) : hit;
                        const un = intercept(ctx, { alpha: v => v * sp.p.alpha / 100, stroke: v => { const c = parseColor(v); return (sp.p.outlineColor && nearWhite(c)) ? rgbaOf(sp.p.outlineColor, c[3]) : v; } });
                        try { oObj.apply(this, args); } finally { un(); }
                    });
                } finally { OBJ_KINDS.forEach(k => { self[LIST_OF[k]] = lists[k]; }); global.hit = hit; undo.forEach(f => f()); }
            };

            const oGrid = RD.drawGrid;
            if (typeof oGrid === 'function') RD.drawGrid = function () {
                const sc = PASS && PASS.any ? PASS.scene : null;
                if (!sc || (!sc.gridColor && sc.gridAlpha === undefined)) return oGrid.apply(this, arguments);
                const bak = [this.gridColor, this.gridAlpha, this.gridAlphaSnap], a = sc.gridAlpha === undefined ? null : sc.gridAlpha / 100;
                if (sc.gridColor) this.gridColor = sc.gridColor;
                if (a !== null) { this.gridAlpha = a; this.gridAlphaSnap = Math.min(1, a * 1.8); }
                try { return oGrid.apply(this, arguments); } finally { this.gridColor = bak[0]; this.gridAlpha = bak[1]; this.gridAlphaSnap = bak[2]; }
            };
        }
        wrapRender(RD);
        return true;
    }
    // Der Render-Wrapper muss der äußerste sein (damit auch die 3D-Szene die Stilfarben sieht): bei Bedarf erneut umhüllen
    function wrapRender(RD) {
        const inner = RD.render;
        if (inner.__dsw) return;
        const w = function () {
            if (DEPTH > 0) return inner.apply(this, arguments);
            let pass = null;
            try { pass = newPass(this); } catch (e) { note('Zustand', e.message); }
            if (!pass || !pass.any) { PASS = null; setWall3D(null); return inner.apply(this, arguments); }
            PASS = pass; DEPTH++;
            try { this._drawRoomId = activeRid(); } catch (e) { /* ignore */ }               // wie render() im Editor: zuerst gilt der aktive Raum
            const undo = [];
            try {
                const proj = pass.proj, aid = activeRid(), arm = proj.rooms[aid];
                // Die 3D-Szene liest Türdesign und Objektfarbe direkt aus den Daten: für den aktiven Raum aus dem Editor …
                if (arm) {
                    overlayDoors(this.doors, proj, aid, undo);
                    const lists = {}; OBJ_KINDS.forEach(k => { lists[k] = this[LIST_OF[k]] || []; }); overlayColors(lists, proj, { roomId: aid, floorId: arm.floorId }, undo);
                }
                // … und in der Etagenansicht die übrigen Räume aus dem Projekt (sonst zeigte 3D sie ohne Stil)
                if (this.floorMode && threeOn()) {
                    safe(() => this._floorRoomIds(), []).forEach(rid => {
                        if (String(rid) === aid) return;
                        const room = proj.rooms[rid]; if (!room) return;
                        overlayDoors(entriesOf(room.doors, proj.doors), proj, String(rid), undo);
                        const lists = {}; OBJ_KINDS.forEach(k => { lists[k] = entriesOf(room[LIST_OF[k]]); }); overlayColors(lists, proj, { roomId: String(rid), floorId: room.floorId }, undo);
                    });
                }
                setWall3D(wall3dProps(this, proj));
                return inner.apply(this, arguments);
            } finally { DEPTH--; undo.forEach(f => f()); PASS = null; setWall3D(null); }
        };
        w.__dsw = true; w.__inner = inner;
        RD.render = w;
    }

    // ==================================================================
    // SMARTHOME-ANSICHT
    // ==================================================================
    const VC = { model: null, rev: 0, proj: null, map: {} };
    function projElem(proj, pr, kind, id) {
        if (!pr) return null;
        if (kind === 'window') { const arr = Array.isArray(pr.windows) ? pr.windows : []; for (const w of arr) { const o = typeof w === 'object' ? w : (proj.windows && proj.windows[w]); if (o && o.id === id) return o; } return null; }
        return (pr[kind === 'door' ? 'doors' : LIST_OF[kind]] || []).find(x => x && x.id === id) || null;
    }
    function polyWalls(pr) {
        const P = (pr && pr.points) || [], n = P.length, out = [];
        if (n < 2) return out;
        const cnt = (pr.isClosed && n > 2) ? n : n - 1;
        for (let i = 0; i < cnt; i++) { const a = P[i], b = P[(i + 1) % n]; out.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y }); }
        return out;
    }
    function viewWalls(V, r, proj, loc, pr) {
        const base = r.walls; if (!Array.isArray(base)) return base;
        const wb = wallItems(pr, polyWalls(pr)), props = base.map((w, i) => resolve(proj, loc, 'wall', null, wb && wb[i]).props);
        if (props.every(p => isDefaultProps('wall', null, p))) return base;
        const w2 = base.slice();
        Object.defineProperty(w2, 'forEach', { enumerable: false, value: function (cb, ta) {
            const c = V.ctx, active = V.activeRoom === r.id, lw0 = c.lineWidth;
            for (let i = 0; i < w2.length; i++) {
                if (!active) {
                    const p = props[i];
                    c.strokeStyle = rgbaOf(p.color, clamp(p.alpha, 0, 100) / 100); c.lineWidth = Math.max(1, lw0 * p.width / 4);
                    c.lineCap = p.dash === 'dotted' ? 'round' : p.cap; c.setLineDash(dashArr(p.dash, c.lineWidth));
                    if (p.glow > 0) { c.shadowColor = p.glowColor; c.shadowBlur = p.glow * 0.25; } else c.shadowBlur = 0;
                }
                cb.call(ta, w2[i], i, w2);
            }
            if (!active) { c.setLineDash([]); c.shadowBlur = 0; c.lineCap = 'butt'; c.lineWidth = lw0; }
        } });
        return w2;
    }
    function cloneViewRoom(V, proj, r) {
        const loc = { roomId: r.id, floorId: r.floorId }, pr = proj.rooms && proj.rooms[r.id], c = Object.assign({}, r);
        if (!pr) return r;
        const fl = resolve(proj, loc, 'floor', null, null);
        if (fl.src.color !== 'default') c.color = hex6(fl.props.color) || r.color;
        c.doors = (r.doors || []).map(d => {                                              // Türen: wie im Editor – verbundene Türen gleich, gespeichertes Design als Grundlage
            const it = d.item || {}, rd = projElem(proj, pr, 'door', it.id), nd = doorDesignWith(proj, r.id, rd || it);
            return nd ? Object.assign({}, d, { item: Object.assign({}, it, { design: nd }) }) : d;
        });
        c.scenery = (r.scenery || []).map(o => {
            const kind = isObjKind(o.kind) ? o.kind : 'furniture', el = projElem(proj, pr, kind, o.id), p = resolve(proj, loc, kind, o.type, el && el.style);
            const s = Object.assign({}, o); if (p.src.color !== 'default' && p.props.color) s.color = p.props.color;
            s.__a = p.props.alpha / 100; s.__o = p.props.outlineColor; return s;
        });
        c.walls = viewWalls(V, r, proj, loc, pr);
        return c;
    }
    function styleViewRooms(V, rooms) {
        const proj = getProject();
        if (!proj || !proj.rooms || !anyStyle(proj) || sceneOf(proj).view === false) return rooms;
        if (VC.model !== V.model || VC.rev !== REV || VC.proj !== proj) { VC.model = V.model; VC.rev = REV; VC.proj = proj; VC.map = {}; }
        return rooms.map(r => VC.map[r.id] || (VC.map[r.id] = cloneViewRoom(V, proj, r)));
    }
    function installView() {
        const V = global.SmartHomeView;
        if (!V) return false;
        if (V.__ds) return true;
        if (typeof V._floorRooms !== 'function' || typeof V.draw !== 'function') return false;
        V.__ds = true;
        const oFR = V._floorRooms;
        V._floorRooms = function () { const rooms = oFR.apply(this, arguments); try { return styleViewRooms(this, rooms); } catch (e) { note('Ansicht', e.message); return rooms; } };
        const oObj = V._drawObject;
        if (typeof oObj === 'function') V._drawObject = function (c, S, k, o, alpha, hl) {
            if (o && (o.__a !== undefined && o.__a !== 1 || o.__o)) {
                const un = intercept(c, { stroke: v => { const col = parseColor(v); return (o.__o && nearWhite(col)) ? rgbaOf(o.__o, col[3]) : v; } });
                try { return oObj.call(this, c, S, k, o, alpha * (o.__a === undefined ? 1 : o.__a), hl); } finally { un(); }
            }
            return oObj.apply(this, arguments);
        };
        const oDraw = V.draw;
        V.draw = function () {
            const proj = getProject();
            if (proj && anyStyle(proj) && sceneOf(proj).view !== false) {
                const act = this.activeRoom || (this.model && this.model.rooms && this.model.rooms[0] && this.model.rooms[0].id), pr = proj.rooms && proj.rooms[act];
                if (pr || this.activeFloor) setWall3D(resolve(proj, { roomId: null, floorId: this.activeFloor || pr.floorId }, 'wall', null, null).props);        // 3D: ein Wert je Etage (unabhängig vom gewählten Raum)
            }
            try { return oDraw.apply(this, arguments); } finally { setWall3D(null); }
        };
        return true;
    }

    // ==================================================================
    // Hooks auf Projekt-Laden / Wiederherstellen (Undo)
    // ==================================================================
    const LISTENERS = [];
    const onChange = fn => LISTENERS.push(fn);
    const fire = () => LISTENERS.forEach(f => { try { f(); } catch (e) { /* ignore */ } });
    function hookGlobals() {
        ['importToEditor', 'loadProject'].forEach(n => {
            const o = global[n];
            if (typeof o !== 'function' || o.__ds) return;
            const w = function () { const r = o.apply(this, arguments); try { touch(); dirtyFloor(); migrate(); applyScene(); if (UI.open && DRAFT.snap && (n === 'loadProject' || !DRAFT.dirty)) beginDraft(); fire(); } catch (e) { note('Hook ' + n, e.message); } return r; };
            w.__ds = true; global[n] = w;
        });
        const V = global.SmartHomeView;
        if (V && typeof V.refresh === 'function' && !V.refresh.__ds) { const o = V.refresh; V.refresh = function () { touch(); const r = o.apply(this, arguments); try { applyScene(); } catch (e) { /* ignore */ } return r; }; V.refresh.__ds = true; }
    }

    // Alte Tür-Designs (design) werden einmalig in sparsame Element-Stile überführt, damit sie vererbbar überschreibbar bleiben
    function migrateDoor(d) {
        if (!d || d.style || !d.design) return false;
        const cur = flatDoor(d.design), def = defaultsFor('door', d.type), diff = {};
        Object.keys(cur).forEach(k => { if (k in def && String(cur[k]) !== String(def[k])) diff[k] = typeof def[k] === 'number' ? Number(cur[k]) : cur[k]; });
        if (!keysOf(diff).length) return false;
        d.style = diff; return true;
    }
    function migrate() {
        const proj = getProject();
        if (!proj || !proj.rooms || (proj.style && proj.style.mig)) return;
        let n = 0;
        keysOf(proj.rooms).forEach(id => (proj.rooms[id].doors || []).forEach(d => { if (migrateDoor(d)) n++; }));
        const RD = getRD(); if (RD) (RD.doors || []).forEach(d => { if (migrateDoor(d)) n++; });
        ensureStyle(proj).mig = 1;
        if (n) { touch(); note('Migration', n + ' Tür-Designs übernommen'); }
    }

    // ==================================================================
    // DOM-Baukasten
    // ==================================================================
    function h(tag, attrs) {
        const el = doc.createElement(tag);
        if (attrs) Object.keys(attrs).forEach(k => {
            const v = attrs[k];
            if (v === null || v === undefined || v === false) return;
            if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v;
            else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2), v);
            else el.setAttribute(k, v === true ? '' : v);
        });
        for (let i = 2; i < arguments.length; i++) add(el, arguments[i]);
        return el;
    }
    function add(el, c) {
        if (c === null || c === undefined || c === false) return;
        if (Array.isArray(c)) c.forEach(x => add(el, x));
        else if (typeof c === 'string' || typeof c === 'number') el.appendChild(doc.createTextNode(String(c)));
        else el.appendChild(c);
    }
    function toast(msg) {
        const old = $('ds-toast'); if (old) old.remove();
        const t = h('div', { id: 'ds-toast', class: 'ds-toast', role: 'status' }, msg); doc.body.appendChild(t);
        setTimeout(() => { if (t.parentNode) t.remove(); }, 3600);
    }

    // ==================================================================
    // Schreib-Pipeline
    // ==================================================================
    let SAVE_T = 0; const DIRTY = { room: false, proj: false };
    // 1.4: Änderungen werden NICHT sofort gespeichert. Sie wirken live (Plan, Ansicht, 3D) und werden erst mit „Übernehmen“ festgeschrieben.
    function queueSave() { clearTimeout(SAVE_T); SAVE_T = setTimeout(changed, 120); }
    function flushSave() { clearTimeout(SAVE_T); SAVE_T = 0; changed(); }
    const DRAFT = { snap: null, ser: '', dirty: false };
    const stable = o => JSON.stringify(o, (k, v) => (isObj(v) ? Object.keys(v).sort().reduce((a, x) => { a[x] = v[x]; return a; }, {}) : v));
    function projEls(proj) {
        const out = [];
        keysOf(proj.rooms).forEach(id => { const r = proj.rooms[id]; if (!r) return; [].concat(entriesOf(r.doors, proj.doors), entriesOf(r.windows, proj.windows), r.furniture || [], r.devices || [], r.smartContainers || [], r.garden || []).forEach(e => { if (isObj(e)) out.push(e); }); });
        keysOf(proj.doors).forEach(id => { if (isObj(proj.doors[id])) out.push(proj.doors[id]); });
        keysOf(proj.windows).forEach(id => { if (isObj(proj.windows[id])) out.push(proj.windows[id]); });
        return out;
    }
    function liveEls() { const RD = getRD(); return RD ? [].concat(RD.doors || [], RD.windows || [], RD.furniture || [], RD.devices || [], RD.smartContainers || [], RD.garden || []).filter(isObj) : []; }
    const elKey = e => (e && e.id !== undefined && e.id !== null && e.id !== '') ? String(e.id) : null;
    function takeSnap(proj) {
        const S = { proj: clone(proj.style), floors: {}, rooms: {}, els: {} };
        keysOf(proj.floors).forEach(id => { if (proj.floors[id]) S.floors[id] = clone(proj.floors[id].style); });
        keysOf(proj.rooms).forEach(id => { if (proj.rooms[id]) S.rooms[id] = clone(proj.rooms[id].style); });
        liveEls().concat(projEls(proj)).forEach(e => { const k = elKey(e); if (k !== null && !(k in S.els)) S.els[k] = clone(e.style); });
        return S;
    }
    const setSt = (holder, v) => { if (!holder) return; if (v === undefined || v === null) delete holder.style; else holder.style = v; };
    function putSnap(proj, S, live) {
        setSt(proj, clone(S.proj));
        keysOf(proj.floors).forEach(id => { if (proj.floors[id]) setSt(proj.floors[id], clone(S.floors[id])); });
        keysOf(proj.rooms).forEach(id => { if (proj.rooms[id]) setSt(proj.rooms[id], clone(S.rooms[id])); });
        (live ? liveEls().concat(projEls(proj)) : projEls(proj)).forEach(e => { const k = elKey(e); if (k === null) return; setSt(e, clone(S.els[k])); });
    }
    function refsOf(proj) {
        const R = { proj: proj.style, floors: {}, rooms: {}, els: [] };
        keysOf(proj.floors).forEach(id => { if (proj.floors[id]) R.floors[id] = proj.floors[id].style; });
        keysOf(proj.rooms).forEach(id => { if (proj.rooms[id]) R.rooms[id] = proj.rooms[id].style; });
        projEls(proj).forEach(e => R.els.push([e, e.style]));
        return R;
    }
    function putRefs(proj, R) {
        setSt(proj, R.proj);
        keysOf(R.floors).forEach(id => setSt(proj.floors[id], R.floors[id]));
        keysOf(R.rooms).forEach(id => setSt(proj.rooms[id], R.rooms[id]));
        R.els.forEach(x => setSt(x[0], x[1]));
    }
    function beginDraft() { const proj = getProject(); if (!proj || !proj.rooms) { DRAFT.snap = null; DRAFT.dirty = false; return; } DRAFT.snap = takeSnap(proj); DRAFT.ser = stable(DRAFT.snap); DRAFT.dirty = false; renderCommit(); }
    function endDraft() { DRAFT.snap = null; DRAFT.ser = ''; DRAFT.dirty = false; }
    function changed() {
        if (!DRAFT.snap) return;
        const proj = getProject(); if (!proj) return;
        DRAFT.dirty = stable(takeSnap(proj)) !== DRAFT.ser;
        renderCommit();
    }
    function commitDraft() {
        changed();
        if (!DRAFT.dirty) return;
        DRAFT.snap = null;
        const RD = getRD();
        try {
            if (RD && typeof RD.saveRoom === 'function' && safe(() => activeRoomId, null)) RD.saveRoom(activeRoomId);
            else if (typeof saveProject === 'function') saveProject();
        } catch (e) { note('Speichern', e.message); }
        beginDraft(); toast('Änderungen übernommen und gespeichert.'); renderAll();
    }
    function discardDraft(quiet) {
        if (!DRAFT.snap) return;
        const proj = getProject(); if (!proj) return;
        putSnap(proj, DRAFT.snap, true);
        UI.last = null; UI.offer = null;
        touch(); dirtyFloor(); applyScene(); redraw();
        beginDraft();
        if (!quiet) toast('Änderungen verworfen.');
        renderAll();
    }
    function hookSaving() {
        const o = global.saveProject;
        if (typeof o === 'function' && !o.__ds) {
            const w = function () {
                if (!DRAFT.snap || !DRAFT.dirty) return o.apply(this, arguments);
                const proj = getProject(); if (!proj) return o.apply(this, arguments);
                const R = refsOf(proj);
                try { putSnap(proj, DRAFT.snap, false); return o.apply(this, arguments); } finally { putRefs(proj, R); }
            };
            w.__ds = true; global.saveProject = w;
        }
        const EH = global.EditorHistory;
        if (EH && !EH.__ds) {
            EH.__ds = true;
            ['undo', 'redo'].forEach(n => { const f = EH[n]; if (typeof f !== 'function') return; EH[n] = function () { if (UI.open && DRAFT.snap) { changed(); if (DRAFT.dirty) { discardDraft(true); toast('Nicht übernommene Designer-Änderungen verworfen.'); return; } } return f.apply(this, arguments); }; });
        }
    }
    function renderCommit() {
        const bar = $('ds-commit'); if (!bar) return;
        bar.replaceChildren();
        const d = DRAFT.dirty;
        bar.classList.toggle('dirty', d);
        bar.appendChild(h('div', { class: 'ds-cm-t', role: 'status', 'aria-live': 'polite' }, d ? h('b', null, '● Nicht übernommene Änderungen') : 'Alles übernommen', h('span', null, d ? 'Im Plan schon sichtbar, gespeichert wird erst mit „Übernehmen“.' : 'Änderungen wirken sofort im Plan und werden mit „Übernehmen“ gespeichert.')));
        bar.appendChild(h('div', { class: 'ds-cm-b' },
            h('button', { type: 'button', class: 'ds-btn', id: 'ds-discard', disabled: d ? null : true, onclick: () => discardDraft() }, 'Verwerfen'),
            h('button', { type: 'button', class: 'ds-btn primary', id: 'ds-apply', disabled: d ? null : true, onclick: commitDraft }, '✓ Übernehmen')));
    }
    function askPending(onDone, noBack) {
        const old = $('ds-ask'); if (old) old.remove();
        const done = fn => () => { box.remove(); fn(); };
        const box = h('div', { id: 'ds-ask', class: 'ds-ask', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Nicht übernommene Änderungen' },
            h('div', { class: 'ds-ask-c' }, h('h3', { class: 'ds-h3' }, 'Änderungen übernehmen?'),
                h('p', { class: 'ds-p' }, noBack ? 'Der Editor wurde verlassen. Es gibt Designer-Änderungen, die noch nicht übernommen sind.' : 'Es gibt Designer-Änderungen, die noch nicht übernommen sind.'),
                h('div', { class: 'ds-btnrow' },
                    h('button', { type: 'button', class: 'ds-btn primary', id: 'ds-ask-apply', onclick: done(() => { commitDraft(); onDone(); }) }, '✓ Übernehmen'),
                    h('button', { type: 'button', class: 'ds-btn', id: 'ds-ask-discard', onclick: done(() => { discardDraft(true); onDone(); }) }, 'Verwerfen'),
                    noBack ? null : h('button', { type: 'button', class: 'ds-btn', id: 'ds-ask-back', onclick: done(() => {}) }, 'Zurück'))));
        doc.body.appendChild(box);
        const f = box.querySelector('#ds-ask-apply'); if (f) f.focus();
    }
    const redraw = () => { const RD = getRD(); try { if (RD && RD.render) RD.render(); } catch (e) { /* ignore */ } const V = global.SmartHomeView; try { if (V && V.canvas && V.root && V.model) V.draw(); } catch (e) { /* ignore */ } };
    // Verbundene Tür: Element-Stil auf die Gegenseite spiegeln (sie ist dieselbe Tür). Der Editor gleicht beim Speichern ebenfalls ab.
    function mirrorDoor(t) {
        if (!t || t.kind !== 'door' || t.level !== 'element' || !t.el) return;
        const proj = getProject(); if (!proj) return;
        const p = pairOf(proj, activeRid(), t.el); if (!p || !p.partner || p.partner === t.el) return;
        if (isObj(t.el.style) && keysOf(t.el.style).length) p.partner.style = clone(t.el.style); else delete p.partner.style;
        dirtyFloor(); DIRTY.proj = true;
    }
    function applyProp(t, key, value) {
        const proj = getProject(); if (!proj) return;
        const loc = locOf(proj), bag = bagOf(proj, loc, t, true); if (!bag) return;
        if (value === undefined) delete bag[key]; else bag[key] = value;
        tidy(proj, loc, t);
        if (UI.force && value !== undefined && t.level !== 'element') forceKeys(t, [key], true);          // darunterliegende Abweichungen gleich mit ersetzen
        mirrorDoor(t);
        touch(); redraw(); queueSave(t);
    }
    function forceKeys(t, keys, quiet, onlyEntries) {
        const proj = getProject(); if (!proj || !t) return 0;
        const loc = locOf(proj), own = bagOf(proj, loc, t, false) || {}, vals = {};
        keys.forEach(k => { vals[k] = own[k]; });
        const ens = (onlyEntries || lowerEntries(proj, loc, t)).map(en => Object.assign(en, { tkey: t.kind + ':' + t.type }));
        const n = forceEntries(t, ens, keys, vals);
        if (n) { pruneStyles(proj); dirtyFloor(); if (!quiet) { touch(); redraw(); DIRTY.proj = DIRTY.room = true; clearTimeout(SAVE_T); SAVE_T = setTimeout(flushSave, 350); } else { DIRTY.proj = DIRTY.room = true; } }
        return n;
    }
    function clearBag(t) {
        const proj = getProject(); if (!proj) return;
        const loc = locOf(proj), bag = bagOf(proj, loc, t, false); if (!bag) return;
        Object.keys(bag).forEach(k => { delete bag[k]; });
        tidy(proj, loc, t); mirrorDoor(t); touch(); redraw(); queueSave(t);
    }
    function setScene(key, value) {
        const proj = getProject(); if (!proj) return;
        const s = ensureStyle(proj); if (!isObj(s.scene)) s.scene = {};
        if (value === undefined) delete s.scene[key]; else s.scene[key] = value;
        if (!keysOf(s.scene).length) delete s.scene;
        touch(); applyScene(); redraw(); queueSave({ level: 'project' });
    }

    // Alle Stellen unterhalb von t, die stärker sind als t (zum Anzeigen und gezielten Ersetzen).
    // Eintrag: { bags:[…] (dort wird gelöscht), eff (Werte, die dort gelten), mode:'del'|'over', holder, key, lvl, rid, fid, el, kind, wallIdx, title, what }
    //   del  = genau diese Regel/Einstellung (oder eine feinere): Wert dort entfernen
    //   over = allgemeinere Regel einer tieferen Ebene (z. B. Raum „Alle Türen“ gegen Projekt „Nur Zimmertür“): dort eine Regel nur für diese Art anlegen
    function lowerEntries(proj, loc, t) {
        const out = [], kind = t.kind, type = t.type, kindMode = !type, L = t.level;
        if (!proj || L === 'element') return out;
        const plural = kind === 'floor' ? 'Böden' : kind === 'wall' ? 'Wände' : kindInfo(kind).plural;
        const rName = id => safe(() => proj.rooms[id].name, '') || String(id);
        const fName = id => safe(() => proj.floors[id].name, '') || String(id);
        const ruleLab = key => { const ty = key.indexOf(':') > 0 ? key.slice(key.indexOf(':') + 1) : null; return ty ? 'Regel „Nur ' + typeLabel(kind, ty) + '“' : 'Regel „Alle ' + plural + '“'; };
        const fromDefaults = (holder, lvl, id, sameLevel) => {
            const d = holder && holder.style && holder.style.defaults; if (!isObj(d)) return;
            Object.keys(d).forEach(key => {
                if (!isObj(d[key]) || !keysOf(d[key]).length) return;
                let mode = null;
                if (sameLevel) { if (kindMode && key.indexOf(kind + ':') === 0) mode = 'del'; }
                else if (kindMode) { if (key === kind || key.indexOf(kind + ':') === 0) mode = 'del'; }
                else if (key === kind + ':' + type) mode = 'del';
                else if (key === kind) mode = 'over';
                if (!mode) return;
                const rid = lvl === 'room' ? String(id) : null, fid = lvl === 'floor' ? String(id) : lvl === 'room' ? safe(() => String(proj.rooms[id].floorId), null) : null;
                out.push({ bags: mode === 'del' ? [d[key]] : [], bag: d[key], eff: d[key], mode: mode, holder: holder, key: key, lvl: lvl, rid: rid, fid: fid,
                    title: lvl === 'project' ? 'Projekt' : lvl === 'floor' ? 'Etage „' + fName(id) + '“' : 'Raum „' + rName(id) + '“', what: ruleLab(key) });
            });
        };
        const floorIds = L === 'project' ? keysOf(proj.floors) : [];
        const roomIds = (L === 'project' ? keysOf(proj.rooms) : L === 'floor' ? ((proj.floors[loc.floorId] || {}).rooms || []) : [loc.roomId]).filter(r => r !== null && r !== undefined && proj.rooms[r]);
        if (L === 'project') fromDefaults({ style: proj.style }, 'project', null, true);
        else if (L === 'floor') fromDefaults(proj.floors[loc.floorId], 'floor', loc.floorId, true);
        else fromDefaults(proj.rooms[loc.roomId], 'room', loc.roomId, true);
        floorIds.forEach(id => fromDefaults(proj.floors[id], 'floor', id, false));
        if (L !== 'room') roomIds.forEach(id => fromDefaults(proj.rooms[id], 'room', id, false));
        if (kind === 'wall') roomIds.forEach(id => { const r = proj.rooms[id]; ((r && r.style && r.style.walls) || []).forEach(it => { if (isObj(it.s) && keysOf(it.s).length) out.push({ bags: [it.s], bag: it.s, eff: it.s, mode: 'del', lvl: 'element', rid: String(id), fid: String(r.floorId), kind: 'wall', wallIdx: it.i, title: rName(id) + ' › Wand ' + (it.i + 1), what: 'eigene Einstellung' }); }); });
        else if (kind !== 'floor') {
            const seen = new Set();
            roomIds.forEach(id => elementsIn(proj, id, kind).forEach((e, idx) => {
                if (!isObj(e) || seen.has(e) || (type && e.type !== type)) return;
                seen.add(e);
                const bags = [], room = proj.rooms[id];
                if (isObj(e.style) && keysOf(e.style).length) bags.push(e.style);
                let eff = bags[0] || null, title = rName(id), pairTxt = '';
                if (kind === 'door') {                                                         // die Gegenseite einer verbundenen Tür ist dieselbe Tür
                    const p = pairOf(proj, id, e);
                    if (p && p.partner) {
                        seen.add(p.partner);
                        const ps = p.partner.style; if (isObj(ps) && keysOf(ps).length && bags.indexOf(ps) < 0) bags.push(ps);
                        eff = safe(() => doorCtx(proj, id, e).bag, eff);
                        title = rName(p.S) + ' ↔ ' + rName(p.P); pairTxt = ' (verbundene Tür)';
                    }
                }
                if (!bags.length) return;
                const nm = (typeof e.name === 'string' && e.name.trim()) ? '„' + e.name.trim() + '“' : typeLabel(kind, e.type);
                const wi = (kind === 'door' || kind === 'window') && Number.isFinite(+e.wallIndex) && e.wallIndex !== null && e.wallIndex !== '' ? ' (Wand ' + (+e.wallIndex + 1) + ')' : '';
                out.push({ bags: bags, bag: bags[0], eff: eff || bags[0], mode: 'del', lvl: 'element', rid: String(id), fid: room ? String(room.floorId) : null, kind: kind, el: e, idx: idx, title: title + ' › ' + nm + wi, what: 'eigene Einstellung' + pairTxt });
            }));
        }
        return out;
    }
    const lowerBags = (proj, loc, t) => lowerEntries(proj, loc, t);
    // Bezeichnung eines Werts (z. B. „Türblatt: Farbe“)
    function keyLabel(kind, k) {
        let lab = k;
        schemaFor(kind, null).forEach(g => g.items.forEach(it => { if (it.k === k) lab = kind === 'door' ? g.g + ': ' + it.l : it.l; }));
        return lab;
    }
    // Welche der Werte keys setzt der Eintrag anders als vals? (Nur echte Konflikte.)
    function entryConflicts(en, keys, vals) {
        return keys.filter(k => {
            if (!isObj(en.eff) || !Object.prototype.hasOwnProperty.call(en.eff, k) || eq(en.eff[k], vals[k])) return false;
            if (en.mode === 'over') { const tb = en.holder && en.holder.style && en.holder.style.defaults && en.holder.style.defaults[en.tkey]; if (isObj(tb) && Object.prototype.hasOwnProperty.call(tb, k)) return false; }   // dort gilt schon eine Regel nur für diese Art
            return true;
        });
    }
    // Ersetzen: zuerst entfernen, danach (allgemeinere Regeln tieferer Ebenen) eine Regel nur für diese Art anlegen
    function forceEntries(t, entries, keys, vals) {
        let n = 0;
        entries.filter(en => en.mode === 'del').forEach(en => { let hit = false; en.bags.forEach(b => keys.forEach(k => { if (Object.prototype.hasOwnProperty.call(b, k)) { delete b[k]; hit = true; } })); if (hit) n++; });
        entries.filter(en => en.mode === 'over').forEach(en => {
            en.tkey = t.kind + ':' + t.type;
            const ks = entryConflicts(en, keys, vals).filter(k => vals[k] !== undefined); if (!ks.length) return;
            const d = ensure(en.holder, ['style', 'defaults']); if (!isObj(d[en.tkey])) d[en.tkey] = {};
            ks.forEach(k => { d[en.tkey][k] = vals[k]; }); n++;
        });
        return n;
    }
    // Leere Hüllen entfernen (Standards, Etagen, Räume, Einzelwände, Elemente)
    function pruneStyles(proj) {
        const prune = holder => {
            if (!holder || !isObj(holder.style)) return;
            const st = holder.style;
            if (isObj(st.defaults)) { Object.keys(st.defaults).forEach(k => { if (!isObj(st.defaults[k]) || !keysOf(st.defaults[k]).length) delete st.defaults[k]; }); if (!keysOf(st.defaults).length) delete st.defaults; }
            if (Array.isArray(st.walls)) { st.walls = st.walls.filter(it => isObj(it.s) && keysOf(it.s).length); if (!st.walls.length) { delete st.walls; delete st.wn; } }
            if (!keysOf(st).length) delete holder.style;
        };
        const projHolder = { style: proj.style }; prune(projHolder); if (proj.style && !keysOf(proj.style).length) delete proj.style; else if (!projHolder.style) delete proj.style;
        keysOf(proj.floors).forEach(id => prune(proj.floors[id]));
        keysOf(proj.rooms).forEach(id => prune(proj.rooms[id]));
        allElements(proj).forEach(e => { if (isObj(e) && isObj(e.style) && !keysOf(e.style).length) delete e.style; });
    }

    // ==================================================================
    // Zustand der Oberfläche
    // ==================================================================
    const PALETTE = ['#ffffff', '#e6e9ee', '#9fb3c8', '#4aa3ff', '#59c3ff', '#46d28a', '#ffcc00', '#ffa94d', '#ff5a5a', '#c792ea', '#8b4513', '#222222'];
    const UI = { open: false, tab: 'design', root: null, sel: null, subject: null, what: 'kind', where: 'room', force: false, rows: [], res: null, prevSidebar: '', clearOver: false, last: null, offer: null, confOpen: true };
    const TABS = [['design', 'Gestalten', '✎'], ['scene', 'Szene', '◐'], ['styles', 'Stile', '✦'], ['overview', 'Übersicht', '☰']];

    function subjectFromSel(sel) {
        if (!sel) return null;
        const c = sel.category, d = sel.data;
        if (c === 'door' || c === 'window' || isObjKind(c)) return { kind: c, type: d && d.type, el: d, idx: sel.index };
        if (c === 'wall') { const wi = d && d.index !== undefined ? d.index : sel.index; return { kind: 'wall', type: null, el: null, wallIdx: wi }; }
        return null;
    }
    function hasEl(s) { return !!(s && (s.el || (s.kind === 'wall' && s.wallIdx != null))); }
    // "Gilt für": this = nur dieses Element · type = alle dieser Art · kind = alle der Kategorie.   "Wo?": room · floor · project
    function fixScope() {
        const s = UI.subject; if (!s) return;
        if (UI.what === 'this' && !hasEl(s)) UI.what = s.type ? 'type' : 'kind';
        if (UI.what === 'type' && (!s.type || s.kind === 'floor' || s.kind === 'wall')) UI.what = 'kind';
    }
    function targetNow() {
        const s = UI.subject; if (!s) return null;
        fixScope();
        const level = UI.what === 'this' ? 'element' : UI.where;
        const typed = UI.what === 'type' && s.type && s.kind !== 'floor' && s.kind !== 'wall';
        return { level: level, kind: s.kind, type: typed ? s.type : null, key: typed ? s.kind + ':' + s.type : s.kind, el: s.el, wallIdx: s.wallIdx, subject: s };
    }
    function resolveUI(t) {
        const proj = getProject(); if (!proj || !t) return null;
        const loc = locOf(proj), s = t.subject;
        let elBag = null, rloc = loc, type = s.type;
        if (t.kind === 'wall') { elBag = t.wallIdx != null ? bagOf(proj, loc, { level: 'element', kind: 'wall', wallIdx: t.wallIdx }, false) : null; }
        else if (s.kind === 'door' && s.el) { const c = doorCtx(proj, activeRid(), s.el); rloc = c.loc; elBag = c.bag; type = c.type; }     // verbundene Tür: gemeinsame Auflösung
        else if (s.el && isObj(s.el.style)) elBag = s.el.style;
        const own = bagOf(proj, loc, t, false);
        return { level: t.level, proj: proj, loc: loc, upTo: resolve(proj, rloc, s.kind, type, elBag, { upTo: t.level }), full: resolve(proj, rloc, s.kind, type, elBag), own: own || {} };
    }
    function nativeColor(s) {
        if (!s || !isObjKind(s.kind)) return null;
        const el = s.el, od = el ? safe(() => (typeof roomObjectDef === 'function') ? roomObjectDef(el.type) : null, null) : null;
        return hex6((el && el.color) || (od && od.color)) || '#8aafc0';
    }
    function roomName() { const proj = getProject(), loc = locOf(proj); return (proj && proj.rooms && proj.rooms[loc.roomId] && proj.rooms[loc.roomId].name) || 'Raum'; }
    function floorName() { const proj = getProject(), loc = locOf(proj); return (proj && proj.floors && proj.floors[loc.floorId] && proj.floors[loc.floorId].name) || 'Etage'; }
    const nameOfRoom = id => safe(() => getProject().rooms[id].name, '') || 'Raum';

    // Anzahl betroffener Elemente (für die Fußzeile)
    function elementsIn(proj, rid, kind) {
        const RD = getRD(), live = RD && rid === safe(() => activeRoomId, null), pr = proj.rooms[rid]; if (!pr) return [];
        if (kind === 'door') return live ? (RD.doors || []) : (pr.doors || []);
        if (kind === 'window') return live ? (RD.windows || []) : (Array.isArray(pr.windows) ? pr.windows : []).map(w => typeof w === 'object' ? w : (proj.windows && proj.windows[w])).filter(Boolean);
        if (isObjKind(kind)) return live ? (RD[LIST_OF[kind]] || []) : (pr[LIST_OF[kind]] || []);
        return [];
    }
    function countAffected(t) {
        const proj = getProject(); if (!proj || !t) return 0;
        if (t.level === 'element') return 1;
        const loc = locOf(proj);
        const rooms = t.level === 'room' ? [loc.roomId] : t.level === 'floor' ? ((proj.floors[loc.floorId] || {}).rooms || []) : keysOf(proj.rooms);
        let n = 0;
        rooms.forEach(rid => {
            if (!proj.rooms[rid]) return;
            if (t.kind === 'floor') n++;
            else if (t.kind === 'wall') n += polyWalls(proj.rooms[rid]).length;
            else n += elementsIn(proj, rid, t.kind).filter(e => !t.type || e.type === t.type).length;
        });
        return n;
    }

    // ==================================================================
    // Vorschau
    // ==================================================================
    function sizeCanvas(cv) {
        const dpr = Math.min(2, global.devicePixelRatio || 1), W = cv.clientWidth || cv.width || 300, Hh = cv.clientHeight || cv.height || 120;
        cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr);
        const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
        return { c: c, W: W, H: Hh };
    }
    // 1.5: Raster 2D/3D × inaktiv/aktiv. „inaktiv“ = wie andere Räume der Etagenansicht (gedämpft), „aktiv“ = gewählt (Markierung).
    const has3D = () => !!(global.Smarthome3D && typeof global.Smarthome3D._renderPreview === 'function');
    function sample3D(s, p) {                                             // Beispiel-Element für die 3D-Vorschau (mit den aufgelösten Farben)
        const el = s.el ? clone(s.el) : {};
        delete el.style;
        if (s.kind === 'door') { el.type = el.type || s.type || 'zimmertuer'; el.width = el.width || 90; el.design = Object.assign({}, el.design || {}, { blatt: Object.assign({}, (el.design && el.design.blatt) || {}, { color: p['blatt.color'] }) }); return { kind: 'door', el: el }; }
        if (s.kind === 'window') { el.type = el.type || s.type || 'fenster'; el.width = el.width || 100; return { kind: 'window', el: el }; }
        if (isObjKind(s.kind)) {
            if (!s.el) {
                let def = s.type ? safe(() => roomObjectDef(s.type), null) : null, type = s.type;
                if (!def) { const cat = safe(() => ROOM_OBJECT_CATALOG, null); const k = cat ? Object.keys(cat).find(x => cat[x].cat === s.kind) : null; if (k) { def = cat[k]; type = def.type; } }
                el.type = type || 'sofa'; el.width = (def && def.w) || 40; el.height = (def && def.h) || 40; el.color = def && def.color;
            }
            el.rotation = 0;
            if (p.color) el.color = p.color;
            return { kind: 'object', objKind: s.kind, el: el };
        }
        return { kind: s.kind, el: {} };
    }
    function paintFloor3D(p) {
        return (oc, toF, pts, zoom) => {
            const o0 = toF(0, 0);
            oc.save(); oc.setTransform(zoom, 0, 0, zoom, o0[0], o0[1]);
            oc.beginPath(); pts.forEach((q, i) => { if (i) oc.lineTo(q.x, q.y); else oc.moveTo(q.x, q.y); }); oc.closePath();
            oc.fillStyle = rgbaOf(p.color, Math.max(0.12, clamp(p.alpha, 0, 100) / 100)); oc.fill();
            oc.clip(); if (p.pattern && p.pattern !== 'none') paintPattern(oc, bboxOf(pts), p);
            oc.restore();
        };
    }
    function drawPreview(cv, kind, type, p, bg) {
        const o = sizeCanvas(cv), c = o.c, W = o.W, H = o.H, half = Math.floor(W / 2), dpr = Math.min(2, global.devicePixelRatio || 1), s = UI.subject;
        const rows = has3D() ? [['2D', 0, Math.round(H * 0.42)], ['3D', Math.round(H * 0.42), H - Math.round(H * 0.42)]] : [['2D', 0, H]];
        c.fillStyle = bg || '#0b0b0b'; c.fillRect(0, 0, W, H);
        const grid = (x0, y0, w, hh) => { c.strokeStyle = 'rgba(255,255,255,.06)'; c.lineWidth = 1; c.beginPath(); for (let x = x0 + 10; x < x0 + w; x += 20) { c.moveTo(x, y0); c.lineTo(x, y0 + hh); } for (let y = y0 + 10; y < y0 + hh; y += 20) { c.moveTo(x0, y); c.lineTo(x0 + w, y); } c.stroke(); };
        const pill = (txt, x, y, act) => { c.font = '600 10px sans-serif'; c.textAlign = 'left'; c.textBaseline = 'top'; const tw = c.measureText(txt).width + 10; c.fillStyle = act ? 'rgba(102,170,255,.9)' : 'rgba(0,0,0,.65)'; c.beginPath(); (c.roundRect ? c.roundRect(x, y, tw, 15, 7) : c.rect(x, y, tw, 15)); c.fill(); c.fillStyle = act ? '#08121f' : '#ddd'; c.fillText(txt, x + 5, y + 2.5); };
        rows.forEach(R => {
            const lab = R[0], y0 = R[1], rh = R[2];
            let img2d = null;
            if (lab === '2D') { img2d = doc.createElement('canvas'); img2d.width = Math.max(1, Math.round(half * dpr)); img2d.height = Math.max(1, Math.round(rh * dpr)); const oc = img2d.getContext('2d'); oc.setTransform(dpr, 0, 0, dpr, 0, 0); drawPreviewBody(oc, half, rh, kind, type, p, null); }
            [[0, false], [W - half, true]].forEach(it => {
                const x0 = it[0], act = it[1];
                c.save(); c.beginPath(); c.rect(x0, y0, half, rh); c.clip();
                grid(x0, y0, half, rh);
                if (lab === '2D') {
                    c.globalAlpha = act ? 1 : 0.55; c.drawImage(img2d, x0, y0, half, rh); c.globalAlpha = 1;
                    if (act && kind !== 'floor' && kind !== 'wall') {
                        const bw = kind === 'door' ? Math.min(half - 20, 104) : kind === 'window' ? half - 28 : 124, bh = kind === 'door' ? Math.min(rh - 14, 96) : kind === 'window' ? 62 : Math.min(rh - 16, 84);
                        const bx = x0 + (half - bw) / 2, by = kind === 'door' ? y0 + rh - bh - 22 : kind === 'window' ? y0 + rh - 76 : y0 + (rh - bh) / 2;
                        c.strokeStyle = '#66aaff'; c.lineWidth = 2; c.beginPath(); (c.roundRect ? c.roundRect(bx, by, bw, bh, 10) : c.rect(bx, by, bw, bh)); c.stroke();
                    }
                    if (act && kind === 'wall') { c.strokeStyle = 'rgba(102,170,255,.55)'; c.lineWidth = 1; c.setLineDash([4, 3]); c.strokeRect(x0 + 18, y0 + 18, half - 36, rh - 36); c.setLineDash([]); }
                } else {
                    try {
                        const smp = sample3D(s || { kind: kind, type: type }, p);
                        const spec = { w: half * dpr, h: rh * dpr, kind: smp.kind, objKind: smp.objKind, el: smp.el, active: act };
                        spec.paintFloor = paintFloor3D(kind === 'floor' ? p : (UI.res && UI.res.proj ? resolve(UI.res.proj, UI.res.loc, 'floor', null, null).props : defaultsFor('floor')));
                        setWall3D(kind === 'wall' ? p : (UI.res && UI.res.proj ? resolve(UI.res.proj, UI.res.loc, 'wall', null, null).props : null));
                        let img; try { img = global.Smarthome3D._renderPreview(spec); } finally { setWall3D(null); }
                        if (img) c.drawImage(img, x0, y0, half, rh);
                    } catch (e) { note('Vorschau 3D', e.message); }
                }
                if (y0 === 0) pill(act ? 'aktiv' : 'inaktiv', x0 + 5, y0 + 5, act);
                if (x0 === 0) pill(lab, x0 + 5, y0 + rh - 20, false);
                c.restore();
            });
            if (y0 > 0) { c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, y0 + 0.5); c.lineTo(W, y0 + 0.5); c.stroke(); }
        });
        c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 1; c.beginPath(); c.moveTo(W - half - 0.5, 0); c.lineTo(W - half - 0.5, H); c.stroke();
    }
    function drawPreviewBody(c, W, H, kind, type, p, bg) {
        if (bg) { c.fillStyle = bg; c.fillRect(0, 0, W, H); }
        const sc = 1.5;
        if (kind === 'floor') {
            const rect = [{ x: 22, y: 16 }, { x: W - 22, y: 16 }, { x: W - 22, y: H - 16 }, { x: 22, y: H - 16 }];
            c.fillStyle = rgbaOf(p.color, clamp(p.alpha, 0, 100) / 100); c.fillRect(22, 16, W - 44, H - 32);
            c.save(); c.beginPath(); c.rect(22, 16, W - 44, H - 32); c.clip();
            if (p.pattern !== 'none') paintPattern(c, bboxOf(rect), p);
            if (p.noise) { for (let i = 0; i < 160; i++) { const g = Math.floor(Math.random() * 120); c.fillStyle = 'rgba(' + g + ',' + g + ',' + g + ',.3)'; c.fillRect(22 + Math.random() * (W - 44), 16 + Math.random() * (H - 32), 1.4, 1.4); } }
            c.restore(); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.5; c.strokeRect(22, 16, W - 44, H - 32);
        } else if (kind === 'wall') {
            strokeSeg(c, [26, H - 26], [W - 26, H - 26], p, sc); strokeSeg(c, [W - 26, H - 26], [W - 26, 26], p, sc); strokeSeg(c, [26, H - 26], [26, 44], p, sc);
        } else if (kind === 'door') {
            const y = H - 34, gx0 = W / 2 - 36, gx1 = W / 2 + 36, wp = Object.assign({}, defaultsFor('wall'), { width: 5 });
            strokeSeg(c, [16, y], [gx0, y], wp, 1); strokeSeg(c, [gx1, y], [W - 16, y], wp, 1);
            const L = 72, comps = doorComponents(type);
            c.save(); c.lineCap = 'round';
            c.strokeStyle = p['schwelle.color']; c.lineWidth = Number(p['schwelle.strokeWidth']); c.beginPath(); c.moveTo(gx0, y); c.lineTo(gx1, y); c.stroke();
            if (comps.indexOf('arc') >= 0 && p['arc.color'] !== undefined) { c.strokeStyle = p['arc.color']; c.lineWidth = Number(p['arc.strokeWidth']); c.beginPath(); c.arc(gx0, y, L, -Math.PI / 2, 0); c.stroke(); }
            if (comps.indexOf('blatt') >= 0) {
                c.strokeStyle = p['blatt.color']; c.lineWidth = Number(p['blatt.strokeWidth']);
                const ef = p['blatt.effect'], es = Number(p['blatt.effectStrength']) || 0;
                if (ef === 'shadow' || ef === 'glow') { c.shadowColor = p['blatt.effectColor']; c.shadowBlur = es * (ef === 'glow' ? 0.4 : 0.25); if (ef === 'shadow') { c.shadowOffsetX = 2; c.shadowOffsetY = 2; } }
                c.beginPath(); c.moveTo(gx0, y); c.lineTo(gx0, y - L); c.stroke();
                if (ef === 'outline') { c.shadowBlur = 0; c.strokeStyle = p['blatt.effectColor']; c.lineWidth = Number(p['blatt.strokeWidth']) + es / 20; c.globalAlpha = .5; c.beginPath(); c.moveTo(gx0, y); c.lineTo(gx0, y - L); c.stroke(); }
            }
            c.restore();
            if (comps.indexOf('hinge') >= 0 && p['hinge.color'] !== undefined) { c.fillStyle = p['hinge.color']; c.beginPath(); c.arc(gx0, y, Number(p['hinge.strokeWidth']) + 1.5, 0, 6.2832); c.fill(); }
        } else if (kind === 'window') {
            const y = H - 36, wp = Object.assign({}, defaultsFor('wall'), { width: 5 });
            strokeSeg(c, [16, y], [W * 0.2, y], wp, 1); strokeSeg(c, [W * 0.4, y], [W * 0.6, y], wp, 1); strokeSeg(c, [W * 0.8, y], [W - 16, y], wp, 1);
            const lw = 4 * p.lineScale / 100;
            c.save(); c.lineWidth = lw; c.lineCap = 'butt';
            c.strokeStyle = p.closedColor; c.beginPath(); c.moveTo(W * 0.2, y); c.lineTo(W * 0.4, y); c.stroke();
            c.strokeStyle = p.openColor; c.beginPath(); c.moveTo(W * 0.6, y); c.lineTo(W * 0.8, y); c.stroke(); c.beginPath(); c.moveTo(W * 0.6, y); c.lineTo(W * 0.6, y - 34); c.stroke();
            c.restore(); c.fillStyle = 'rgba(255,255,255,.55)'; c.font = '10px sans-serif'; c.textAlign = 'center'; c.fillText('geschlossen', W * 0.3, y - 10); c.fillText('offen', W * 0.7, y + 14);
        } else {
            const w = 96, hh = 58, x = (W - w) / 2, y = (H - hh) / 2, native = nativeColor(UI.subject) || '#8aafc0';
            c.save(); c.globalAlpha = clamp(p.alpha, 0, 100) / 100;
            c.fillStyle = p.color || native; c.beginPath(); (c.roundRect ? c.roundRect(x, y, w, hh, 8) : c.rect(x, y, w, hh)); c.fill();
            c.lineWidth = 2; c.strokeStyle = p.outlineColor || 'rgba(255,255,255,.85)'; c.stroke(); c.restore();
            c.font = '24px "Segoe UI Emoji","Apple Color Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(kindInfo(kind).icon, W / 2, H / 2 + 1);
        }
    }
    function paintPreview() {
        const cv = $('ds-prev'); if (!cv || !UI.res || !UI.subject) return;
        try { drawPreview(cv, UI.subject.kind, UI.subject.type, UI.res.upTo.props, sceneOf(UI.res.proj).bg || '#0b0b0b'); } catch (e) { note('Vorschau', e.message); }
    }

    // ==================================================================
    // Steuerelemente
    // ==================================================================
    function ctlColor(def, live, commit) {
        const sw = h('input', { type: 'color', class: 'ds-sw', 'aria-label': def.l }), hex = h('input', { type: 'text', class: 'ds-hex', maxlength: '9', spellcheck: 'false', 'aria-label': def.l + ' (Hex-Wert)', autocomplete: 'off' });
        let cur = null;
        const pal = h('div', { class: 'ds-pal' }, PALETTE.map(c => h('button', { type: 'button', class: 'ds-chip', style: 'background:' + c, title: c, 'aria-label': c, onclick: () => { cur = c; sw.value = c; hex.value = c; commit(c); } })));
        sw.addEventListener('input', () => { cur = sw.value; hex.value = sw.value; live(sw.value); });
        sw.addEventListener('change', () => commit(sw.value));
        hex.addEventListener('change', () => { const v = hex6(hex.value.trim()); if (v) { sw.value = v; hex.value = v; cur = v; commit(v); } else hex.value = cur || ''; });
        return { el: h('div', { class: 'ds-color' }, h('div', { class: 'ds-colrow' }, sw, hex), pal), set(v, native) { cur = v; const s = hex6(v || native || '#888888') || '#888888'; sw.value = s; hex.value = v ? (hex6(v) || v) : ''; hex.placeholder = v ? '' : 'Original'; } };
    }
    function ctlRange(def, live, commit) {
        const r = h('input', { type: 'range', class: 'ds-range', min: def.min, max: def.max, step: def.step || 1, 'aria-label': def.l });
        const n = h('input', { type: 'number', class: 'ds-num', min: def.min, max: def.max, step: def.step || 1, 'aria-label': def.l + ' (Zahl)' });
        r.addEventListener('input', () => { n.value = r.value; live(+r.value); });
        r.addEventListener('change', () => commit(+r.value));
        n.addEventListener('change', () => { const v = clamp(+n.value || 0, def.min, def.max); r.value = v; n.value = v; commit(v); });
        return { el: h('div', { class: 'ds-rangerow' }, r, n, h('span', { class: 'ds-unit' }, (def.unit || '').trim())), set(v) { r.value = v; n.value = Math.round(v * 100) / 100; } };
    }
    function ctlSelect(def, live, commit) {
        const s = h('select', { class: 'ds-select', 'aria-label': def.l }, def.opt.map(o => h('option', { value: o[0] }, o[1])));
        s.addEventListener('change', () => commit(s.value));
        return { el: s, set(v) { s.value = v; } };
    }
    function ctlSeg(def, live, commit) {
        const btns = def.opt.map(o => h('button', { type: 'button', class: 'ds-segb', 'data-v': o[0], onclick: () => commit(o[0]) }, o[1]));
        return { el: h('div', { class: 'ds-seg', role: 'group', 'aria-label': def.l }, btns), set(v) { btns.forEach(b => { const on = b.getAttribute('data-v') === String(v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); } };
    }
    function ctlToggle(def, live, commit) {
        let cur = false;
        const b = h('button', { type: 'button', class: 'ds-switch', role: 'switch', 'aria-label': def.l, onclick: () => { cur = !cur; b.classList.toggle('on', cur); b.setAttribute('aria-checked', cur ? 'true' : 'false'); commit(cur); } }, h('i'));
        return { el: b, set(v) { cur = !!v; b.classList.toggle('on', cur); b.setAttribute('aria-checked', cur ? 'true' : 'false'); } };
    }
    const MAKE = { color: ctlColor, range: ctlRange, select: ctlSelect, seg: ctlSeg, toggle: ctlToggle };

    // Zeile = Beschriftung + Herkunft + Steuerelement + Zurücksetzen (+ durchsetzen)
    function buildRow(def, onApply, getInfo, onPush) {
        const badge = h('span', { class: 'ds-src' }), rst = h('button', { type: 'button', class: 'ds-rst', title: 'Gesetzten Wert entfernen (geerbten Wert verwenden)', 'aria-label': def.l + ' zurücksetzen' }, '↺');
        const ctl = MAKE[def.t](def, v => onApply(def.k, v, true), v => onApply(def.k, v, false));
        const push = h('button', { type: 'button', class: 'ds-push', hidden: true, title: 'Diesen Wert überall dort durchsetzen, wo er durch eine Einzel-Anpassung überschrieben ist', 'aria-label': def.l + ' durchsetzen' }, '↧ durchsetzen');
        const el = h('div', { class: 'ds-row t-' + def.t }, h('div', { class: 'ds-rowhead' }, h('span', { class: 'ds-lab' }, def.l), badge, push, rst), ctl.el);
        rst.addEventListener('click', () => onApply(def.k, undefined, false));
        push.addEventListener('click', () => { if (onPush) onPush(def.k); });
        return { def: def, el: el, badge: badge, rst: rst, ctl: ctl, update() {
            const I = getInfo(); if (!I) return;
            const p = I.upTo.props, v = p[def.k], src = I.upTo.src[def.k], here = Object.prototype.hasOwnProperty.call(I.own, def.k);
            el.hidden = !!(def.showIf && !def.showIf(p));
            ctl.set(v, I.native);
            el.classList.toggle('set', here);
            rst.hidden = !here;
            const fs = I.full.src[def.k], over = fs !== 'default' && LEVEL_NO[fs] > LEVEL_NO[I.level] && !eq(I.full.props[def.k], v);
            badge.textContent = here ? '● hier gesetzt' : (src === 'default' ? 'Standard' : '↑ ' + LEVEL_LABEL[src]);
            badge.className = 'ds-src' + (here ? ' here' : (src === 'default' ? '' : ' inh'));
            push.hidden = !(over && onPush);
            if (over) { badge.textContent += ' · ⚠ in ' + LEVEL_LABEL[I.full.src[def.k]] + ' überschrieben'; badge.classList.add('warn'); }
        } };
    }

    // ==================================================================
    // Reiter: Gestalten
    // ==================================================================
    const infoNow = () => { const t = targetNow(); if (!t) return null; const r = resolveUI(t); if (r) { r.native = nativeColor(t.subject); } UI.res = r; return r; };
    function refreshRows() { const I = infoNow(); UI.rows.forEach(r => r.update()); paintPreview(); renderFooter(); return I; }
    function onApplyRow(k, v, liveFlag) {
        const t = targetNow(); if (!t) return;
        applyProp(t, k, v);
        if (v !== undefined) {                                                         // „eben gesetzt“ merken (für das Mitnehmen beim Ortswechsel)
            const proj = getProject(), loc = locOf(proj), sig = sigOf(t, loc);
            if (!UI.last || UI.last.sig !== sig || UI.last.subject !== UI.subject) UI.last = { t: t, loc: { roomId: loc.roomId, floorId: loc.floorId }, keys: [], sig: sig, subject: UI.subject };
            if (UI.last.keys.indexOf(k) < 0) UI.last.keys.push(k);
            if (UI.offer) { UI.offer = null; renderScope(); }
        }
        if (liveFlag) { infoNow(); paintPreview(); UI.rows.forEach(r => { if (r.def.k === k) { r.el.classList.toggle('set', true); r.rst.hidden = false; r.badge.textContent = '● hier gesetzt'; r.badge.className = 'ds-src here'; } else if (r.def.showIf) r.el.hidden = !r.def.showIf(UI.res.upTo.props); }); return; }
        refreshRows();
    }
    function subjectTitle() {
        const s = UI.subject; if (!s) return 'Nichts ausgewählt';
        if (s.kind === 'floor') return 'Boden';
        if (s.kind === 'wall') return s.wallIdx != null ? 'Wand ' + (s.wallIdx + 1) : 'Wände';
        return s.type ? typeLabel(s.kind, s.type) : kindInfo(s.kind).plural;
    }
    function buildDesign() {
        const body = h('div', { class: 'ds-pane' });
        const chips = h('div', { class: 'ds-kinds', role: 'group', 'aria-label': 'Was gestalten?' }, KINDS.map(k => h('button', { type: 'button', class: 'ds-kind' + (UI.subject && UI.subject.kind === k.k ? ' on' : ''), 'aria-pressed': UI.subject && UI.subject.kind === k.k ? 'true' : 'false', title: k.plural, onclick: () => { UI.sel = null; UI.subject = { kind: k.k, type: null, el: null }; fixScope(); renderAll(); } }, h('span', { class: 'i', 'aria-hidden': 'true' }, k.icon), h('span', { class: 't' }, k.label))));
        body.appendChild(h('div', { class: 'ds-step' }, h('b', null, '1'), ' Was möchtest du gestalten?'));
        body.appendChild(chips);
        const s = UI.subject;
        if (!s) { body.appendChild(h('div', { class: 'ds-empty' }, 'Wähle oben, was du gestalten möchtest – oder klicke ein Element im Plan an.')); return body; }
        // Auswahl = nur Information. Durchgestrichen ist, was „Gilt für“ (Schritt 2) übersteuert.
        fixScope();
        const struckType = UI.what === 'kind', struckEl = UI.what !== 'this';
        const chip = (txt, struck) => h(struck ? 's' : 'span', { class: 'ds-chipsel' + (struck ? ' off' : ''), title: struck ? 'Gilt hier nicht – übersteuert durch „Gilt für“ (Schritt 2)' : null }, txt);
        const crumbs = [chip(kindInfo(s.kind).label, false)];
        if (s.kind === 'wall' && s.wallIdx != null) crumbs.push(chip('Wand ' + (s.wallIdx + 1) + ' · ' + roomName(), struckEl));
        if (s.kind !== 'wall' && s.kind !== 'floor' && s.type) crumbs.push(chip(typeLabel(s.kind, s.type), struckType));
        if (s.el && s.kind !== 'wall') crumbs.push(chip('dieses Element · ' + roomName(), struckEl));
        const line = h('div', { class: 'ds-crumbs' }); crumbs.forEach((c, i) => { if (i) line.appendChild(h('span', { class: 'ds-sep', 'aria-hidden': 'true' }, '›')); line.appendChild(c); });
        const anyStruck = crumbs.length > 1 && (struckEl || (struckType && s.type));
        body.appendChild(h('div', { class: 'ds-selinfo ds-selcol' + (crumbs.length > 1 ? ' has' : '') }, h('div', { class: 'ds-sellab' }, 'Ausgewählt (nur Info)'), line,
            h('div', { class: 'ds-selnote' }, crumbs.length > 1 ? (anyStruck ? 'Durchgestrichen = wird durch „Gilt für“ in Schritt 2 übersteuert.' : 'Die Änderung gilt genau für diese Auswahl.') : 'Klick im Plan: Element, Wand oder Boden wählen.')));
        body.appendChild(h('div', { class: 'ds-step' }, h('b', null, '2'), ' Für was und wo soll es gelten?'));
        body.appendChild(h('section', { id: 'ds-scope', class: 'ds-card ds-scope' }));
        body.appendChild(h('div', { class: 'ds-step' }, h('b', null, '3'), ' Aussehen einstellen', h('span', { id: 'ds-applyto', class: 'ds-applyto' })));
        body.appendChild(h('div', { class: 'ds-card prev' }, h('div', { class: 'ds-prevt' }, h('b', null, subjectTitle()), h('span', { class: 'ds-dim' }, has3D() ? 'Vorschau 2D · 3D' : 'Vorschau')), h('canvas', { id: 'ds-prev', class: 'ds-prev', 'aria-label': 'Vorschau' })));
        UI.rows = [];
        infoNow();
        const getInfo = () => UI.res;
        const onPushRow = k => { const n = forceKeys(targetNow(), [k]); refreshRows(); toast(n ? n + (n === 1 ? ' abweichende Anpassung ersetzt.' : ' abweichende Anpassungen ersetzt.') : 'Nichts zu ersetzen.'); };
        schemaFor(s.kind, s.type).forEach(g => {
            const det = h('details', { class: 'ds-group', open: true }, h('summary', null, g.g));
            g.items.forEach(def => { const row = buildRow(def, onApplyRow, getInfo, onPushRow); UI.rows.push(row); det.appendChild(row.el); });
            body.appendChild(det);
        });
        if (s.kind === 'door' && s.type && !schemaFor(s.kind, s.type).length) body.appendChild(h('div', { class: 'ds-empty' }, 'Dieser Türtyp hat keine gestaltbaren Bauteile.'));
        if (s.kind === 'door' && s.type === 'durchgang') body.appendChild(h('div', { class: 'ds-note' }, 'Ein Durchgang hat nur eine Schwelle. Einstellungen für Türblatt, Öffnungsbogen und Scharnier (z. B. aus „Alle Türen“) gelten für ihn nicht.'));
        if (isObjKind(s.kind)) body.appendChild(h('div', { class: 'ds-note' }, 'Ohne eigene Farbe gilt die Originalfarbe des Objekts. „Deckkraft“ und „Umriss“ wirken im Plan und in der Ansicht.'));
        if (s.kind === 'window') body.appendChild(h('div', { class: 'ds-note' }, 'Fensterfarben wirken im Plan. In 3D zeigen Fenster ihr Glas in den Standardfarben.'));
        if (s.kind === 'wall') body.appendChild(h('div', { class: 'ds-note' }, 'In 3D gilt die Wandfarbe für die ganze Etage (Projekt und Etage). Raum- und Einzelwand-Einstellungen zeigt der Plan.'));
        UI.rows.forEach(r => r.update());
        return body;
    }
    // Kennung eines Ziels (Ebene + Schlüssel + Ort), um „eben gesetzte Werte“ einem Ziel zuzuordnen
    function sigOf(t, loc) {
        if (!t) return '';
        const where = t.level === 'room' ? loc.roomId : t.level === 'floor' ? loc.floorId : t.level === 'element' ? (t.kind === 'wall' ? 'w' + t.wallIdx : (t.el && t.el.id) || '') : '';
        return t.level + '|' + t.key + '|' + where;
    }
    const levelText = (t, loc) => {
        const proj = getProject();
        if (t.level === 'element') return t.kind === 'wall' ? 'diese Wand' : 'dieses Element';
        if (t.level === 'room') return 'Raum „' + safe(() => proj.rooms[loc.roomId].name, '') + '“';
        if (t.level === 'floor') return 'Etage „' + safe(() => proj.floors[loc.floorId].name, '') + '“';
        return 'das ganze Projekt';
    };
    const whatText = t => t.level === 'element' ? '' : (t.kind === 'floor' ? 'Böden' : t.kind === 'wall' ? 'Wände' : (t.type ? typeLabel(t.kind, t.type) : kindInfo(t.kind).plural));
    function checkOffer() {
        UI.offer = null;
        const L = UI.last, t = targetNow(), proj = getProject();
        if (!L || !t || !proj || L.subject !== UI.subject) return;
        const loc = locOf(proj);
        if (L.sig === sigOf(t, loc)) return;
        if (t.level === 'element' && !t.el && t.kind !== 'wall') return;
        const ob = safe(() => bagOf(proj, L.loc, L.t, false), null);
        const keys = ob ? L.keys.filter(k => Object.prototype.hasOwnProperty.call(ob, k)) : [];
        if (!keys.length) { UI.last = null; return; }
        UI.offer = { from: L, to: t, keys: keys };
    }
    function takeOffer() {
        const O = UI.offer, proj = getProject(); if (!O || !proj) return;
        const loc = locOf(proj), t = targetNow();
        const ob = bagOf(proj, O.from.loc, O.from.t, false), nb = bagOf(proj, loc, t, true);
        if (!ob || !nb) { UI.offer = null; renderAll(); return; }
        O.keys.forEach(k => { if (Object.prototype.hasOwnProperty.call(ob, k)) { nb[k] = ob[k]; delete ob[k]; } });
        tidy(proj, O.from.loc, O.from.t); tidy(proj, loc, t);
        mirrorDoor(O.from.t); mirrorDoor(t);
        UI.last = { t: t, loc: { roomId: loc.roomId, floorId: loc.floorId }, keys: O.keys.slice(), sig: sigOf(t, loc), subject: UI.subject };
        UI.offer = null;
        touch(); dirtyFloor(); redraw(); DIRTY.proj = DIRTY.room = true; clearTimeout(SAVE_T); SAVE_T = setTimeout(flushSave, 350);
        toast('Übertragen auf ' + levelText(t, loc) + '.');
        renderAll();
    }
    function pickScope(fn) { fn(); fixScope(); checkOffer(); renderAll(); }
    function renderScope() {
        const box = $('ds-scope'); if (!box) return;
        box.replaceChildren();
        const s = UI.subject; if (!s) return;
        const t = targetNow(), el = hasEl(s), proj = getProject(), loc = locOf(proj), kindOnly = s.kind === 'floor' || s.kind === 'wall';
        const plural = s.kind === 'floor' ? 'Böden' : s.kind === 'wall' ? 'Wände' : kindInfo(s.kind).plural;
        const has = lvl => { try { const b = bagOf(proj, loc, Object.assign({}, t, { level: lvl }), false); return !!(b && keysOf(b).length); } catch (e) { return false; } };
        const seg = (opts, cur, onPick, off, marks, label) => h('div', { class: 'ds-seg wide' + (off ? ' off' : ''), role: 'group', 'aria-label': label }, opts.map(o => {
            const on = !off && o[0] === cur, mk = marks && marks(o[0]);
            return h('button', { type: 'button', class: 'ds-segb' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', disabled: off ? true : null, title: (o[2] ? o[2] : '') + (mk ? (o[2] ? ' · ' : '') + 'Hier sind bereits Werte gesetzt' : '') || null, onclick: () => onPick(o[0]) }, o[1], mk ? h('i', { class: 'ds-dot', 'aria-hidden': 'true' }) : null);
        }));
        const whatOpts = [];
        if (el) whatOpts.push(['this', s.kind === 'wall' ? 'Diese Wand' : 'Dieses']);
        if (s.type && !kindOnly) whatOpts.push(['type', 'Nur ' + typeLabel(s.kind, s.type)]);
        whatOpts.push(['kind', 'Alle ' + plural]);
        box.appendChild(h('div', { class: 'ds-foot-t' }, 'Gilt für'));
        box.appendChild(seg(whatOpts, UI.what, v => pickScope(() => { UI.what = v; }), false, v => v === 'this' && el && has('element'), 'Gilt für'));
        const noWhere = UI.what === 'this';
        box.appendChild(h('div', { class: 'ds-foot-t' + (noWhere ? ' off' : '') }, noWhere ? 'Wo? – nicht nötig' : 'Wo?'));
        box.appendChild(seg([['room', 'Raum', 'Nur im Raum „' + roomName() + '“'], ['floor', 'Etage', 'In allen Räumen der Etage „' + floorName() + '“'], ['project', 'Projekt', 'Im ganzen Projekt']], UI.where, v => pickScope(() => { UI.where = v; }), noWhere, v => !noWhere && has(v), 'Wo?'));
        const n = countAffected(t), where = t.level === 'element' ? 'nur dieses Element' : t.level === 'room' ? 'im Raum „' + roomName() + '“' : t.level === 'floor' ? 'in der Etage „' + floorName() + '“' : 'im ganzen Projekt';
        const one = n === 1 ? (t.kind === 'floor' ? 'Boden' : t.kind === 'wall' ? 'Wand' : null) : null;
        const sum = t.level === 'element' ? 'Gilt ' + where + '.' : 'Betrifft ' + n + ' ' + (one || whatText(t)) + ' ' + where + '.';
        box.appendChild(h('div', { class: 'ds-foot-s ds-scope-sum' }, sum));
        const at = $('ds-applyto'); if (at) at.textContent = ' – wirkt sofort auf ' + (t.level === 'element' ? (s.kind === 'wall' ? 'diese Wand' : 'dieses Element') : whatText(t) + ' ' + where);
        const pair = s.kind === 'door' && s.el ? pairOf(proj, activeRid(), s.el) : null;
        if (pair) box.appendChild(h('div', { class: 'ds-hint ds-pairnote' }, 'Verbundene Tür zwischen „' + nameOfRoom(pair.S) + '“ und „' + nameOfRoom(pair.P) + '“: Es ist dieselbe Tür, sie sieht in beiden Räumen gleich aus (bei Konflikten gilt der Primärraum „' + nameOfRoom(pair.P) + '“).'));
        const O = UI.offer;
        if (O && O.from.subject === UI.subject) {
            const labs = O.keys.map(k => { const d = schemaFor(s.kind, s.type).reduce((a, g) => a.concat(g.items), []).find(x => x.k === k); return d ? d.l : k; });
            const uniq = labs.filter((x, i) => labs.indexOf(x) === i);
            box.appendChild(h('div', { class: 'ds-offer', role: 'status' },
                h('div', null, 'Du hast eben ', h('b', null, uniq.join(', ')), ' für ', h('b', null, levelText(O.from.t, O.from.loc)), ' eingestellt. Auf ', h('b', null, levelText(t, loc)), ' übertragen?'),
                h('div', { class: 'ds-offer-b' },
                    h('button', { type: 'button', class: 'ds-btn primary', id: 'ds-offer-yes', onclick: takeOffer }, 'Ja, übertragen'),
                    h('button', { type: 'button', class: 'ds-btn', id: 'ds-offer-no', onclick: () => { UI.offer = null; UI.last = null; renderAll(); } }, 'Nein, dort lassen'))));
        }
    }
    function renderFooter() {
        renderScope();
        renderConflicts();
        const f = $('ds-foot'); if (!f) return;
        f.replaceChildren();
        if (UI.tab !== 'design' || !UI.subject) { f.hidden = true; return; }
        const t = targetNow(), proj = getProject(), loc = locOf(proj);
        const own = UI.res && keysOf(UI.res.own).length, lower = t.level === 'element' ? 0 : lowerEntries(proj, loc, t).length;
        if (!own && !lower) { f.hidden = true; return; }
        f.hidden = false;
        if (lower) {
            const cb = h('input', { type: 'checkbox', id: 'ds-force', checked: UI.force ? true : null, onchange: e => { UI.force = e.target.checked; renderFooter(); } });
            f.appendChild(h('label', { class: 'ds-check ds-force' }, cb, ' Beim Ändern abweichende Werte darunter gleich mit ersetzen'));
        }
        f.appendChild(h('button', { type: 'button', class: 'ds-btn', disabled: own ? null : true, onclick: () => { clearBag(t); UI.last = null; UI.offer = null; refreshRows(); toast('Auf dieser Ebene zurückgesetzt.'); } }, '↺ Diese Ebene zurücksetzen (' + LEVEL_LABEL[t.level] + ')'));
    }
    // 1.6: Wo sich die hier gesetzten Werte NICHT durchsetzen (stärkere Regel/eigene Einstellung mit anderem Wert)
    function conflictsNow() {
        if (UI.tab !== 'design' || !UI.subject || !UI.res) return null;
        const t = targetNow(); if (!t || t.level === 'element') return null;
        const proj = getProject(); if (!proj) return null;
        const own = UI.res.own || {}, keys = keysOf(own).filter(k => k.charAt(0) !== '_');
        if (!keys.length) return null;
        const vals = {}; keys.forEach(k => { vals[k] = own[k]; });
        const list = [];
        lowerEntries(proj, locOf(proj), t).forEach(en => {
            en.tkey = t.kind + ':' + t.type;
            const ks = entryConflicts(en, keys, vals);
            if (ks.length) list.push({ en: en, keys: ks });
        });
        return { t: t, list: list, keys: keys, vals: vals };
    }
    function renderConflicts() {
        const box = $('ds-conf'); if (!box) return;
        box.replaceChildren();
        let C = null; try { C = conflictsNow(); } catch (e) { note('Konflikte', e.message); }
        if (!C || !C.list.length) { box.hidden = true; return; }
        box.hidden = false;
        const n = C.list.length, kind = C.t.kind;
        const det = h('details', { class: 'ds-conf-d', open: UI.confOpen ? true : null });
        det.addEventListener('toggle', () => { UI.confOpen = det.open; });
        det.appendChild(h('summary', { title: 'Dort gilt eine stärkere Einstellung mit einem anderen Wert' }, h('span', { class: 'ds-conf-ic', 'aria-hidden': 'true' }, '⚠'), h('span', { class: 'ds-conf-st' }, 'Nicht übernommen an ' + (n === 1 ? '1 Stelle' : n + ' Stellen'))));
        const list = h('div', { class: 'ds-conf-list', role: 'list' });
        C.list.forEach(it => {
            const en = it.en, labs = it.keys.map(k => keyLabel(kind, k)), uniq = labs.filter((x, i) => labs.indexOf(x) === i);
            const canShow = !!en.rid && (en.lvl === 'element' || en.lvl === 'room');
            list.appendChild(h('div', { class: 'ds-ci', role: 'listitem' },
                h('div', { class: 'ds-ci-t' }, h('b', null, en.title), h('span', null, en.what + ' · ' + uniq.join(', '))),
                h('div', { class: 'ds-ci-b' },
                    canShow ? h('button', { type: 'button', class: 'ds-mini', title: 'Im Plan zeigen', onclick: () => showEntry(en) }, 'Zeigen') : null,
                    h('button', { type: 'button', class: 'ds-mini warn', title: 'Nur hier und nur ' + uniq.join(', ') + ' ersetzen', onclick: () => { forceKeys(C.t, it.keys, false, [en]); refreshRows(); toast('Durchgesetzt: ' + en.title + '.'); } }, 'Durchsetzen'))));
        });
        det.appendChild(list);
        det.appendChild(h('div', { class: 'ds-conf-f' }, h('span', { class: 'ds-dim' }, 'Durchsetzen ersetzt dort nur die genannten Werte.'),
            n > 1 ? h('button', { type: 'button', class: 'ds-mini warn', onclick: () => { const c = forceKeys(C.t, C.keys, false, C.list.map(x => x.en)); refreshRows(); toast(c + (c === 1 ? ' Stelle' : ' Stellen') + ' durchgesetzt.'); } }, 'Alle durchsetzen') : null));
        box.appendChild(det);
    }
    // Eintrag im Plan zeigen: in den Raum wechseln (Auswahl im Designer bleibt), Element markieren
    function showEntry(en) {
        const RD = getRD(), proj = getProject(); if (!RD || !proj || !en.rid || !proj.rooms[en.rid]) return;
        const keep = { kind: UI.subject.kind, type: UI.subject.type, el: UI.subject.el, what: UI.what, where: UI.where }, sameRoom = String(en.rid) === activeRid();
        if (!sameRoom) {
            try {
                const curF = safe(() => String(activeFloorId), null);
                if (en.fid && en.fid !== curF && typeof global.switchFloor === 'function') global.switchFloor(proj.rooms[en.rid].floorId);
                if (typeof RD.switchRoomInFloor === 'function') RD.switchRoomInFloor(en.rid);
            } catch (e) { note('Zeigen', e.message); }
            if (activeRid() !== String(en.rid)) { toast('Der Raum „' + nameOfRoom(en.rid) + '“ ließ sich nicht öffnen.'); return; }
            UI.sel = null; UI.subject = { kind: keep.kind, type: keep.type, el: null }; UI.what = keep.what === 'this' ? (keep.type ? 'type' : 'kind') : keep.what; UI.where = keep.where; fixScope(); renderAll();
        }
        let shown = false;
        if (en.el && en.kind) {
            const arr = en.kind === 'door' ? RD.doors : en.kind === 'window' ? RD.windows : RD[LIST_OF[en.kind]];
            let i = Array.isArray(arr) ? arr.indexOf(en.el) : -1;
            if (i < 0 && Array.isArray(arr) && en.el.id !== undefined && en.el.id !== null) i = arr.findIndex(x => x && x.id === en.el.id);
            if (i < 0 && Array.isArray(arr) && Number.isInteger(en.idx) && arr[en.idx] && arr[en.idx].type === en.el.type) i = en.idx;
            if (i >= 0) { global.hit = { type: en.kind, index: i }; shown = true; }
        }
        redraw();
        toast(shown ? 'Markiert: ' + en.title + '.' : 'Raum „' + nameOfRoom(en.rid) + '“: ' + en.title + '.');
    }
    // ==================================================================
    // Reiter: Szene
    // ==================================================================
    function buildScene() {
        const body = h('div', { class: 'ds-pane' });
        const defs = [
            { k: 'bg', t: 'color', l: 'Hintergrund', nullable: true, def: '#000000' },
            { k: 'gridColor', t: 'color', l: 'Rasterfarbe', nullable: true, def: '#444444' },
            { k: 'gridAlpha', t: 'range', l: 'Rasterstärke', min: 0, max: 100, unit: '%', def: 25 },
            { k: 'view', t: 'toggle', l: 'Stil auch in Ansicht und 3D anwenden', def: true }];
        const rows = [];
        const card = h('section', { class: 'ds-card' }, h('h3', { class: 'ds-h3' }, 'Bühne'), h('p', { class: 'ds-p' }, 'Hintergrund und Raster des Plans. Gilt für das ganze Projekt.'));
        const upd = () => rows.forEach(r => r.update());
        defs.forEach(def => {
            const row = buildRow(def, (k, v) => { setScene(k, v); upd(); }, () => null);
            row.update = () => {
                const s2 = sceneOf(getProject()), has = Object.prototype.hasOwnProperty.call(s2, def.k), v = has ? s2[def.k] : def.def;
                row.ctl.set(def.t === 'color' ? (has ? v : null) : v, def.def); row.rst.hidden = !has; row.el.classList.toggle('set', has);
                row.badge.textContent = has ? '● gesetzt' : 'Standard'; row.badge.className = 'ds-src' + (has ? ' here' : '');
            };
            rows.push(row); card.appendChild(row.el);
        });
        upd();
        body.appendChild(card);
        body.appendChild(h('section', { class: 'ds-card' }, h('h3', { class: 'ds-h3' }, 'Gut zu wissen'),
            h('ul', { class: 'ds-ul' }, h('li', null, 'Böden, Wände und Elemente gestaltest du im Reiter „Gestalten“.'), h('li', null, 'Fertige Looks findest du im Reiter „Stile“.'), h('li', null, 'Ist „Stil auch in Ansicht und 3D“ aus, bleibt die Ansicht im Standard-Look.'))));
        return body;
    }

    // ==================================================================
    // Reiter: Stile
    // ==================================================================
    function presetProps(p, kind, type) { const o = Object.assign({}, defaultsFor(kind, type)); const d = p.defaults && p.defaults[kind]; if (d) Object.keys(d).forEach(k => { o[k] = d[k]; }); return o; }
    function drawPresetThumb(cv, p) {
        const o = sizeCanvas(cv), c = o.c, W = o.W, Hh = o.H, bg = (p.scene && p.scene.bg) || '#0b0b0b';
        c.fillStyle = bg; c.fillRect(0, 0, W, Hh);
        if (p.scene && p.scene.gridColor) { c.strokeStyle = rgbaOf(p.scene.gridColor, (p.scene.gridAlpha === undefined ? 25 : p.scene.gridAlpha) / 100); c.lineWidth = 1; c.beginPath(); for (let x = 8; x < W; x += 16) { c.moveTo(x, 0); c.lineTo(x, Hh); } for (let y = 8; y < Hh; y += 16) { c.moveTo(0, y); c.lineTo(W, y); } c.stroke(); }
        const fl = presetProps(p, 'floor'), wl = presetProps(p, 'wall'), dr = presetProps(p, 'door', 'zimmertuer'), fu = presetProps(p, 'furniture'), de = presetProps(p, 'device');
        const x0 = 12, y0 = 10, x1 = W - 12, y1 = Hh - 12, rect = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
        c.fillStyle = rgbaOf(fl.color, clamp(fl.alpha, 0, 100) / 100); c.fillRect(x0, y0, x1 - x0, y1 - y0);
        c.save(); c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.clip(); if (fl.pattern !== 'none') paintPattern(c, bboxOf(rect), Object.assign({}, fl, { patternScale: fl.patternScale * 0.45 })); c.restore();
        const w2 = Object.assign({}, wl, { width: Math.max(1.5, wl.width * 0.6) });
        strokeSeg(c, [x0, y0], [x1, y0], w2, 1); strokeSeg(c, [x1, y0], [x1, y1], w2, 1); strokeSeg(c, [x1, y1], [x0, y1], w2, 1); strokeSeg(c, [x0, y1], [x0, y0], w2, 1);
        const dx = x0 + 22, dy = y1;
        c.save(); c.lineCap = 'round'; c.strokeStyle = dr['blatt.color']; c.lineWidth = Math.max(1.5, Number(dr['blatt.strokeWidth']) * 0.6); c.beginPath(); c.moveTo(dx, dy); c.lineTo(dx, dy - 20); c.stroke();
        c.strokeStyle = dr['arc.color'] !== undefined ? dr['arc.color'] : dr['blatt.color']; c.lineWidth = 1; c.beginPath(); c.arc(dx, dy, 20, -Math.PI / 2, 0); c.stroke(); c.restore();
        const sq = (x, y, w, hh, col, ol) => { c.fillStyle = col || '#8aafc0'; c.fillRect(x, y, w, hh); c.strokeStyle = ol || 'rgba(255,255,255,.7)'; c.lineWidth = 1; c.strokeRect(x, y, w, hh); };
        sq(x1 - 46, y0 + 12, 32, 18, fu.color, fu.outlineColor); sq(x1 - 30, y1 - 30, 16, 16, de.color || '#ffd76a', de.outlineColor);
    }
    function applyPreset(p, clearOver) {
        const proj = getProject(); if (!proj) return;
        const s = ensureStyle(proj);
        if (keysOf(p.scene).length) s.scene = clone(p.scene); else delete s.scene;
        if (keysOf(p.defaults).length) s.defaults = clone(p.defaults); else delete s.defaults;
        s.preset = p.id;
        if (clearOver) clearOverrides(proj);
        touch(); applyScene(); redraw(); DIRTY.proj = true; DIRTY.room = true; flushSave();
    }
    function allElements(proj) {
        const RD = getRD(), out = [];
        keysOf(proj.rooms).forEach(id => { const r = proj.rooms[id]; [].concat(r.doors || [], Array.isArray(r.windows) ? r.windows : [], r.furniture || [], r.devices || [], r.smartContainers || [], r.garden || []).forEach(e => { if (isObj(e)) out.push(e); }); });
        if (RD) [].concat(RD.doors || [], RD.windows || [], RD.furniture || [], RD.devices || [], RD.smartContainers || [], RD.garden || []).forEach(e => out.push(e));
        keysOf(proj.windows).forEach(id => out.push(proj.windows[id]));
        keysOf(proj.doors).forEach(id => out.push(proj.doors[id]));
        return out;
    }
    function clearOverrides(proj) {
        dirtyFloor();
        keysOf(proj.floors).forEach(id => { if (proj.floors[id]) delete proj.floors[id].style; });
        keysOf(proj.rooms).forEach(id => { if (proj.rooms[id]) delete proj.rooms[id].style; });
        allElements(proj).forEach(e => { if (isObj(e) && e.style) delete e.style; });
    }
    function resetAll() { const proj = getProject(); if (!proj) return; clearOverrides(proj); const s = ensureStyle(proj); delete s.scene; delete s.defaults; delete s.preset; touch(); applyScene(); redraw(); DIRTY.proj = DIRTY.room = true; flushSave(); }
    function exportStyle(name) {
        const proj = getProject(), s = (proj && proj.style) || {};
        const data = { type: 'smarthome-style', v: 1, name: name || 'Mein Stil', scene: clone(s.scene || {}), defaults: clone(s.defaults || {}) };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), a = h('a', { href: URL.createObjectURL(blob), download: 'smarthome_stil_' + String(data.name).replace(/[^\w\-äöüÄÖÜß]+/g, '_') + '.json' });
        doc.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }
    function parseStyleJson(text) {
        let d; try { d = JSON.parse(text); } catch (e) { return { err: 'Das ist kein gültiges JSON.' }; }
        if (!isObj(d) || d.type !== 'smarthome-style' || !isObj(d.defaults)) return { err: 'Das ist keine SmartHome-Stildatei.' };
        const defaults = {};
        Object.keys(d.defaults).forEach(key => {
            const kind = key.split(':')[0]; if (!KINDS.some(k => k.k === kind) || !isObj(d.defaults[key])) return;
            const type = key.indexOf(':') > 0 ? key.split(':')[1] : null, def = defaultsFor(kind, type), bag = {};
            Object.keys(d.defaults[key]).forEach(pk => { if (pk in def) bag[pk] = d.defaults[key][pk]; });
            if (keysOf(bag).length) defaults[key] = bag;
        });
        const scene = {}; if (isObj(d.scene)) ['bg', 'gridColor', 'gridAlpha', 'view'].forEach(k => { if (d.scene[k] !== undefined) scene[k] = d.scene[k]; });
        return { preset: { id: 'imp_' + Date.now(), name: String(d.name || 'Importierter Stil').slice(0, 40), desc: 'Importiert', scene: scene, defaults: defaults } };
    }
    function buildStyles() {
        const body = h('div', { class: 'ds-pane' }), proj = getProject(), cur = proj && proj.style && proj.style.preset;
        const lib = loadLib(), all = PRESETS.concat(lib.map(p => Object.assign({}, p, { custom: true })));
        const clearCb = h('input', { type: 'checkbox', id: 'ds-clearov', checked: UI.clearOver ? true : null, onchange: e => { UI.clearOver = e.target.checked; } });
        body.appendChild(h('section', { class: 'ds-card' }, h('h3', { class: 'ds-h3' }, 'Fertige Stile'), h('p', { class: 'ds-p' }, 'Ein Klick stellt Boden, Wände, Türen, Fenster, Objekte und Bühne für das ganze Projekt um.'),
            h('label', { class: 'ds-check' }, clearCb, ' Einzelne Anpassungen in Räumen, Etagen und Elementen dabei entfernen')));
        const grid = h('div', { class: 'ds-presets' });
        all.forEach(p => {
            const cv = h('canvas', { class: 'ds-thumb', 'aria-hidden': 'true' });
            const card = h('div', { class: 'ds-preset' + (cur === p.id ? ' on' : '') }, h('button', { type: 'button', class: 'ds-pbtn', 'aria-label': 'Stil ' + p.name + ' anwenden', onclick: () => { applyPreset(p, UI.clearOver); toast('Stil „' + p.name + '“ angewendet – mit „Übernehmen“ speichern.'); renderAll(); } }, cv, h('span', { class: 'n' }, p.name), h('span', { class: 'd' }, p.desc || '')));
            if (p.custom) card.appendChild(h('button', { type: 'button', class: 'ds-pdel', title: 'Aus meiner Bibliothek löschen', 'aria-label': 'Stil ' + p.name + ' löschen', onclick: () => { saveLib(loadLib().filter(x => x.id !== p.id)); renderAll(); } }, '✕'));
            grid.appendChild(card); setTimeout(() => { try { drawPresetThumb(cv, p); } catch (e) { /* ignore */ } }, 0);
        });
        body.appendChild(grid);
        const nameIn = h('input', { type: 'text', class: 'ds-text', id: 'ds-pname', maxlength: '40', placeholder: 'Name für den aktuellen Stil', 'aria-label': 'Name des Stils' });
        const fileIn = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { const r = parseStyleJson(String(rd.result)); if (r.err) toast(r.err); else { saveLib([r.preset].concat(loadLib())); toast('Stil „' + r.preset.name + '“ importiert.'); renderAll(); } }; rd.readAsText(f); e.target.value = ''; } });
        body.appendChild(h('section', { class: 'ds-card' }, h('h3', { class: 'ds-h3' }, 'Meine Stile'),
            h('p', { class: 'ds-p' }, 'Speichert die Projekt-Standards und die Bühne als eigene Vorlage. Sie steht in allen Projekten dieses Browsers zur Verfügung.'),
            h('div', { class: 'ds-inline' }, nameIn, h('button', { type: 'button', class: 'ds-btn primary', onclick: () => {
                const proj2 = getProject(), s = (proj2 && proj2.style) || {}, nm = (nameIn.value || '').trim();
                if (!nm) { toast('Bitte einen Namen eingeben.'); nameIn.focus(); return; }
                if (!keysOf(s.defaults).length && !keysOf(s.scene).length) { toast('Es gibt noch keine Projekt-Standards zum Speichern. Stelle sie im Reiter „Gestalten“ auf „Projekt“.'); return; }
                saveLib([{ id: 'u_' + Date.now(), name: nm, desc: 'Eigener Stil', scene: clone(s.scene || {}), defaults: clone(s.defaults || {}) }].concat(loadLib())); toast('Stil „' + nm + '“ gespeichert.'); renderAll();
            } }, 'Speichern')),
            h('div', { class: 'ds-btnrow' }, h('button', { type: 'button', class: 'ds-btn', onclick: () => exportStyle((nameIn.value || '').trim() || (cur && ((PRESETS.find(p => p.id === cur) || {}).name)) || 'Mein Stil') }, '⭳ Stil exportieren'), h('button', { type: 'button', class: 'ds-btn', onclick: () => fileIn.click() }, '⭱ Stil importieren'), fileIn)));
        body.appendChild(h('section', { class: 'ds-card' }, h('h3', { class: 'ds-h3' }, 'Alles zurücksetzen'), h('p', { class: 'ds-p' }, 'Entfernt alle Stile des Projekts (Standards, Etagen, Räume, Elemente, Bühne). Das Projekt sieht danach aus wie vor dem Designer.'),
            h('button', { type: 'button', class: 'ds-btn danger', onclick: () => { if (global.confirm('Wirklich alle Stile dieses Projekts entfernen?')) { resetAll(); toast('Alle Stile entfernt.'); renderAll(); } } }, 'Alle Stile entfernen')));
        return body;
    }

    // ==================================================================
    // Reiter: Übersicht
    // ==================================================================
    function bagSummary(b) { return keysOf(b).filter(k => k.charAt(0) !== '_').length; }
    function labelOfKey(key) { const kind = key.split(':')[0], type = key.indexOf(':') > 0 ? key.split(':')[1] : null; return type ? 'Alle ' + typeLabel(kind, type) : 'Alle ' + kindInfo(kind).plural; }
    function buildOverview() {
        const body = h('div', { class: 'ds-pane' }), proj = getProject();
        if (!proj) { body.appendChild(h('div', { class: 'ds-empty' }, 'Kein Projekt geladen.')); return body; }
        flushSave();
        const RD0 = getRD(), actId = safe(() => activeRoomId, null), rows = [];
        const s = proj.style || {};
        keysOf(s.defaults).forEach(key => rows.push({ lvl: 'Projekt', name: labelOfKey(key), n: bagSummary(s.defaults[key]), clear: () => { delete s.defaults[key]; if (!keysOf(s.defaults).length) delete s.defaults; } }));
        if (keysOf(s.scene).length) rows.push({ lvl: 'Projekt', name: 'Bühne (Hintergrund, Raster)', n: keysOf(s.scene).length, clear: () => { delete s.scene; } });
        keysOf(proj.floors).forEach(id => { const f = proj.floors[id]; if (f && f.style && f.style.defaults) keysOf(f.style.defaults).forEach(key => rows.push({ lvl: 'Etage', name: (f.name || id) + ' · ' + labelOfKey(key), n: bagSummary(f.style.defaults[key]), clear: () => { delete f.style.defaults[key]; if (!keysOf(f.style.defaults).length) delete f.style; } })); });
        keysOf(proj.rooms).forEach(id => {
            const r = proj.rooms[id]; if (!r) return;
            if (r.style && r.style.defaults) keysOf(r.style.defaults).forEach(key => rows.push({ lvl: 'Raum', name: (r.name || id) + ' · ' + labelOfKey(key), n: bagSummary(r.style.defaults[key]), clear: () => { delete r.style.defaults[key]; if (!keysOf(r.style.defaults).length) delete r.style.defaults; if (!keysOf(r.style).length) delete r.style; } }));
            if (r.style && r.style.walls && r.style.walls.length) rows.push({ lvl: 'Raum', name: (r.name || id) + ' · einzelne Wände (' + r.style.walls.length + ')', n: r.style.walls.length, clear: () => { delete r.style.walls; delete r.style.wn; if (!keysOf(r.style).length) delete r.style; } });
            const L = (k, a) => ((id === actId && RD0 && Array.isArray(RD0[a])) ? RD0[a] : (r[a] || [])).map(e => [k, e]);
            const els = [].concat(L('door', 'doors'), L('furniture', 'furniture'), L('device', 'devices'), L('smart', 'smartContainers'), L('garden', 'garden'));
            els.forEach(x => { const e = x[1]; if (isObj(e) && isObj(e.style) && keysOf(e.style).length) rows.push({ lvl: 'Element', name: (r.name || id) + ' · ' + typeLabel(x[0], e.type), n: bagSummary(e.style), clear: () => { delete e.style; if (x[0] === 'door') { const p = pairOf(proj, id, e); if (p && p.partner) delete p.partner.style; } } }); });
        });
        const head = h('section', { class: 'ds-card' }, h('h3', { class: 'ds-h3' }, 'Gesetzte Anpassungen', h('span', { class: 'ds-count' }, String(rows.length))));
        if (!rows.length) head.appendChild(h('p', { class: 'ds-p' }, 'Es gibt noch keine Anpassungen – alles sieht aus wie bisher.'));
        const list = h('div', { class: 'ds-list' });
        rows.forEach(rw => list.appendChild(h('div', { class: 'ds-li' }, h('span', { class: 'ds-lvl l-' + rw.lvl }, rw.lvl), h('span', { class: 'nm' }, rw.name), h('span', { class: 'ds-dim' }, rw.n + (rw.n === 1 ? ' Wert' : ' Werte')),
            h('button', { type: 'button', class: 'ds-x', title: 'Entfernen', 'aria-label': 'Anpassung entfernen', onclick: () => { rw.clear(); touch(); dirtyFloor(); applyScene(); redraw(); DIRTY.proj = DIRTY.room = true; flushSave(); renderAll(); } }, '✕'))));
        head.appendChild(list); body.appendChild(head);
        const RD = getRD(), V = global.SmartHomeView;
        const chk = [['Plan: Boden', RD && typeof RD.drawFloor === 'function'], ['Plan: Wände', RD && typeof RD.drawWalls === 'function'], ['Plan: Türen', typeof global.createDoorDesign === 'function'], ['Plan: Fenster', RD && typeof RD.drawWindows === 'function'], ['Plan: Möbel, Geräte, Garten', !!(RD && typeof RD.drawRoomObjects === 'function')],
            ['SmartHome-Ansicht', !!(V && V.__ds)], ['3D-Modul', !!(global.Smarthome3D)], ['Hilfe-Modul', !!global.SmartHomeHelp]];
        body.appendChild(h('section', { class: 'ds-card' }, h('h3', { class: 'ds-h3' }, 'Verbindung zu Plan, Ansicht und 3D'), h('div', { class: 'ds-checks' }, chk.map(c => h('div', { class: 'ds-chk ' + (c[1] ? 'ok' : 'no') }, h('span', null, c[1] ? '✓' : '–'), c[0]))),
            h('p', { class: 'ds-p ds-dim' }, 'Ein „–“ heißt nur: Diese Datei ist auf dieser Seite nicht vorhanden. Der Designer arbeitet mit allem, was da ist.'), LOG.length ? h('p', { class: 'ds-p ds-dim' }, 'Meldungen: ' + LOG.slice(-3).join(' · ')) : null));
        body.appendChild(h('section', { class: 'ds-card' }, h('h3', { class: 'ds-h3' }, 'Vorrang'), h('p', { class: 'ds-p' }, 'Was näher am Element liegt, gewinnt: ', h('b', null, 'Element › Raum › Etage › Projekt › Standard'), '. Innerhalb einer Ebene schlägt „Nur diese Art“ die Einstellung „Alle der Kategorie“. Bei einer Tür zwischen zwei Räumen zählen die Raum-Einstellungen beider Räume (der Primärraum hat Vorrang).')));
        return body;
    }

    // ==================================================================
    // Panel
    // ==================================================================
    function renderBody() {
        const body = $('ds-body'); if (!body) return;
        const st = body.scrollTop;
        let pane;
        try { pane = UI.tab === 'design' ? buildDesign() : UI.tab === 'scene' ? buildScene() : UI.tab === 'styles' ? buildStyles() : buildOverview(); } catch (e) { note('Panel', e.message); pane = h('div', { class: 'ds-empty' }, 'Dieser Bereich konnte nicht geladen werden: ' + e.message); }
        body.replaceChildren(pane); body.scrollTop = st;
        UI.root.querySelectorAll('.ds-tab').forEach(b => { const on = b.getAttribute('data-tab') === UI.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
        renderFooter(); paintPreview();
        const sub = $('ds-sub'); if (sub) sub.textContent = floorName() + ' › ' + roomName();
    }
    function renderAll() { if (UI.open) renderBody(); }
    function buildRoot() {
        const close = h('button', { type: 'button', class: 'ds-done', onclick: () => closePanel() }, 'Fertig');
        const root = h('aside', { id: 'ds-root', class: 'ds-root', role: 'complementary', 'aria-label': 'Designer' },
            h('header', { class: 'ds-head' }, h('div', { class: 'ds-logo', 'aria-hidden': 'true' }, '✦'), h('div', { class: 'ds-titles' }, h('div', { class: 'ds-title' }, 'Designer'), h('div', { id: 'ds-sub', class: 'ds-subt' }, '')), close),
            h('nav', { class: 'ds-tabs', role: 'tablist', 'aria-label': 'Bereiche' }, TABS.map(t => h('button', { type: 'button', class: 'ds-tab', role: 'tab', 'data-tab': t[0], onclick: () => { UI.tab = t[0]; renderAll(); } }, h('span', { 'aria-hidden': 'true' }, t[2]), t[1]))),
            h('div', { id: 'ds-body', class: 'ds-body', tabindex: '-1' }),
            h('footer', { id: 'ds-foot', class: 'ds-foot' }),
            h('section', { id: 'ds-conf', class: 'ds-conf', 'aria-label': 'Wird nicht übernommen', hidden: true }),
            h('div', { id: 'ds-commit', class: 'ds-commit' }));
        UI.root = root;
        return root;
    }
    function setBtn(on) {
        const b = $('btnDesignerStart'); if (!b) return;
        b.classList.toggle('active', on); b.textContent = on ? 'Designer beenden' : 'Designer starten'; b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    function initialSubject() {
        const RD = getRD(), hit = global.hit;
        if (hit && RD) {
            const arr = hit.type === 'door' ? RD.doors : hit.type === 'window' ? RD.windows : isObjKind(hit.type) ? RD[LIST_OF[hit.type]] : null;
            if (arr && arr[hit.index]) { const el = arr[hit.index]; UI.sel = { category: hit.type, index: hit.index, data: el, subCategory: el.type }; UI.subject = subjectFromSel(UI.sel); UI.what = 'this'; return; }
        }
        UI.sel = null; UI.subject = UI.subject && !UI.subject.el ? UI.subject : { kind: 'floor', type: null, el: null }; fixScope();
    }
    function openPanel() {
        if (UI.open) return;
        migrate();
        UI.open = true;
        const RD = getRD(); if (RD) { RD.isDesignerMode = true; RD.designerSelection = null; }
        setBtn(true);
        doc.body.appendChild(buildRoot());
        UI.prevSidebar = doc.documentElement.style.getPropertyValue('--sidebar-width');
        if (global.innerWidth > 760) doc.documentElement.style.setProperty('--sidebar-width', '392px');
        doc.body.classList.add('ds-open');
        bindTapSelect(); initialSubject(); beginDraft(); renderBody(); renderCommit();
        requestAnimationFrame(() => { if (UI.root) UI.root.classList.add('in'); });
    }
    function closePanel() {
        if (!UI.open) return;
        changed();
        if (DRAFT.dirty) { askPending(() => { if (!DRAFT.dirty) closePanel(); }); return; }
        endDraft();
        UI.open = false;
        const RD = getRD(); if (RD) { RD.isDesignerMode = false; RD.designerSelection = null; }
        setBtn(false);
        if (UI.prevSidebar) doc.documentElement.style.setProperty('--sidebar-width', UI.prevSidebar); else doc.documentElement.style.removeProperty('--sidebar-width');
        doc.body.classList.remove('ds-open');
        const root = UI.root; UI.root = null;
        if (root) { root.classList.remove('in'); setTimeout(() => root.remove(), 160); }
        global.hit = null; redraw();
    }
    const togglePanel = () => (UI.open ? closePanel() : openPanel());

    // Auswahl im Plan per Klick oder Tipp.
    //  - Elemente (Tür, Fenster, Wand, Objekt): Die Maus wählt der Editor selbst; Touch und Stift wählen hier (der Editor reagiert im Designer-Modus nur auf die Maus).
    //  - freie Fläche im aktiven Raum: wählt den BODEN dieses Raums
    //  - freie Fläche in einem ANDEREN Raum der Etagenansicht: wechselt in diesen Raum (im Designer-Modus tut der Editor das nicht)
    //  Ein Ziehen verschiebt weiter nur die Ansicht.
    const planFlat = () => !safe(() => { const e = global.Smarthome3D && global.Smarthome3D.editor; return !!e && (e.isOn() || (typeof e.rotation === 'function' && e.rotation() !== 0)); }, false);
    function selectHit(RD, hit) {
        let el = null;
        if (hit.type === 'door') el = RD.doors[hit.index]; else if (hit.type === 'window') el = RD.windows[hit.index]; else if (hit.type === 'point') el = RD.points[hit.index]; else if (hit.type === 'wall') el = hit.data;
        else if (isObjKind(hit.type)) el = (RD[LIST_OF[hit.type]] || [])[hit.index];
        if (hit.type !== 'point' && !el) return;
        global.hit = hit;
        const sel = { source: 'canvas', category: hit.type, subCategory: (el && typeof el.type === 'string') ? el.type : 'keine Unterkategorie', index: hit.index === undefined ? null : hit.index, data: el };
        RD.designerSelection = sel;
        RD.openDesignerPanel(sel); redraw();
    }
    const SELN = { inDown: false, last: null };
    const sameSel = hit => { const S = UI.subject; if (!S || !hit) return false; if (hit.type === 'wall') return S.kind === 'wall' && hit.data && S.wallIdx === hit.data.index; return !!UI.sel && UI.sel.category === hit.type && UI.sel.index === hit.index && !!S.el; };
    function pickFloor() { global.hit = null; const RD = getRD(); if (RD) RD.designerSelection = null; UI.sel = null; UI.subject = { kind: 'floor', type: null, el: null }; UI.what = 'kind'; UI.tab = 'design'; renderAll(); redraw(); }
    function pickAt(cx, cy, mouse) {
        const RD = getRD(); if (!RD || !RD.canvas) return;
        const L = SELN.last, D = (L && L.m && Date.now() - L.t < 1500 && Math.hypot(L.cx - cx, L.cy - cy) < 12) ? L : null;
        let mx, my, hit;
        if (D) { mx = D.m[0]; my = D.m[1]; hit = D.hit; }
        else {
            if (!planFlat() || typeof RD.hitTest !== 'function') return;
            const r = RD.canvas.getBoundingClientRect(); mx = cx - r.left; my = cy - r.top; hit = RD.hitTest(mx, my);
        }
        const z = RD.zoom || 1, wx = mx / z - RD.offsetX, wy = my / z - RD.offsetY;
        if (hit && hit.type && hit.type !== 'empty') {
            if (hit.type === 'point') { if (!mouse) toast('Punkte haben kein eigenes Aussehen – wähle eine Wand, den Boden oder ein Element.'); return; }
            if (!sameSel(hit)) selectHit(RD, hit);
            return;
        }
        const inside = !!(RD.isClosed && safe(() => RD.isPointInsideRoom(wx, wy), false));
        if (inside) { pickFloor(); return; }
        if (RD.floorMode && typeof RD.getOtherRoomAt === 'function') {
            const other = safe(() => RD.getOtherRoomAt(wx, wy), null);
            if (other !== null && other !== undefined && String(other) !== activeRid()) {
                RD.switchRoomInFloor(other);
                const nm = safe(() => project.rooms[other].name, ''); if (nm) toast('Raum „' + nm + '“ gewählt.');
                return;
            }
        }
        let best = null;
        (RD.walls || []).forEach((w, i) => {
            const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy; if (!L2) return;
            const t = clamp(((wx - w.x1) * dx + (wy - w.y1) * dy) / L2, 0, 1), px = w.x1 + dx * t, py = w.y1 + dy * t, d = Math.hypot(wx - px, wy - py);
            if (!best || d < best.d) best = { i: i, t: t, x: px, y: py, d: d };
        });
        const tol = planFlat() ? 14 / z : Math.max(130, 60 / z);
        if (best && best.d <= tol) selectHit(RD, { type: 'wall', data: { index: best.i, t: best.t, x: best.x, y: best.y } });
    }
    function bindTapSelect() {
        const RD = getRD();
        if (!RD || !RD.canvas || RD.canvas.__dsTap) return;
        RD.canvas.__dsTap = true;
        let s = null;
        RD.canvas.addEventListener('pointerdown', e => { if (!UI.open || (e.pointerType === 'mouse' && e.button !== 0)) { s = null; return; } s = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId }; SELN.last = { t: s.t, cx: e.clientX, cy: e.clientY, m: null, hit: null }; }, true);
        RD.canvas.addEventListener('pointerup', e => {
            if (!UI.open || !s || e.pointerId !== s.id) return;
            const quick = Date.now() - s.t < 600 && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 10, mouse = e.pointerType === 'mouse'; s = null;
            if (quick && !e.shiftKey) setTimeout(() => { try { pickAt(e.clientX, e.clientY, mouse); } catch (err) { note('Tipp', err.message); } }, mouse ? 30 : 80);
        }, true);
    }

    // ==================================================================
    // Stile (CSS)
    // ==================================================================
    function injectStyles() {
        if ($('ds-style')) return;
        const css = [
            '#designerPanel{display:none!important}',
            '.ds-root{--bg:#0c0707;--bg2:#150a0a;--card:rgba(60,0,0,.26);--line:rgba(255,0,0,.28);--line2:rgba(255,255,255,.10);--acc:#ff5a5a;--txt:#f1e6e6;--dim:#b8a4a4;--btn:rgba(70,0,0,.5);position:fixed;top:48px;right:0;bottom:0;width:392px;max-width:100vw;z-index:100000;display:flex;flex-direction:column;box-sizing:border-box;background:var(--bg);color:var(--txt);font:13px/1.45 "Consolas","Courier New",monospace;border-left:1px solid var(--line);box-shadow:-8px 0 26px rgba(0,0,0,.6);opacity:0;transform:translateX(28px);transition:opacity .15s ease,transform .18s ease}',
            '.ds-root.in{opacity:1;transform:none}.ds-root *{box-sizing:border-box}',
            '.ds-head{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid var(--line);background:linear-gradient(180deg,var(--bg2),var(--bg));flex:none}',
            '.ds-logo{flex:none;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:18px;color:var(--acc);border:2px solid var(--acc);box-shadow:0 0 12px rgba(255,90,90,.45)}',
            '.ds-titles{flex:1;min-width:0}.ds-title{font:700 16px "Consolas",monospace;letter-spacing:.3px}.ds-subt{font-size:11px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.ds-done{flex:none;font:700 13px inherit;color:#1a0b0b;background:var(--acc);border:0;border-radius:8px;padding:8px 14px;cursor:pointer}.ds-done:hover{filter:brightness(1.1)}',
            '.ds-tabs{display:flex;border-bottom:1px solid var(--line2);flex:none;overflow-x:auto;scrollbar-width:none}',
            '.ds-tab{flex:1 1 0;display:flex;flex-direction:column;align-items:center;gap:1px;font:600 12px inherit;color:var(--dim);background:none;border:0;border-bottom:3px solid transparent;padding:8px 4px;cursor:pointer;white-space:nowrap}',
            '.ds-tab span{font-size:15px}.ds-tab:hover{color:var(--txt)}.ds-tab.on{color:var(--acc);border-bottom-color:var(--acc)}',
            '.ds-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:12px;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;outline:none}',
            '.ds-foot{flex:none;padding:7px 12px;border-top:1px solid var(--line);background:var(--bg2)}.ds-foot[hidden]{display:none}',
            '.ds-step{font:700 12px inherit;color:var(--txt);margin:4px 2px 6px}.ds-step b{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:var(--acc);color:#1a0b0b;font-size:11px;margin-right:4px}.ds-applyto{font-weight:400;color:var(--dim)}',
            '.ds-scope .ds-scope-sum{margin-bottom:0}.ds-offer{margin-top:10px;padding:9px 10px;border:1px solid var(--acc);border-radius:9px;background:rgba(255,90,90,.1);line-height:1.4}.ds-offer-b{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}',
            '.ds-commit{flex:none;display:flex;align-items:center;gap:10px;padding:9px 12px;border-top:1px solid var(--line);background:#120808}.ds-commit.dirty{background:rgba(255,90,90,.14);border-top-color:var(--acc)}',
            '.ds-cm-t{flex:1;min-width:0;font-size:12px;line-height:1.35;color:var(--dim)}.ds-cm-t b{display:block;color:var(--acc)}.ds-cm-t span{display:block;font-size:11px}.ds-cm-b{display:flex;gap:6px;flex:none}',
            '.ds-ask{--bg2:#150a0a;--line:rgba(255,0,0,.28);--acc:#ff5a5a;--txt:#f1e6e6;--dim:#b8a4a4;--btn:rgba(70,0,0,.5);position:fixed;inset:0;z-index:100020;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px;font:13px/1.45 "Consolas","Courier New",monospace;color:var(--txt)}.ds-ask-c{background:var(--bg2);border:1px solid var(--acc);border-radius:12px;padding:14px;max-width:360px;box-shadow:0 12px 40px rgba(0,0,0,.7)}',
            '.ds-selinfo.ds-selcol{display:block}.ds-selnote{margin-top:6px;font-size:11px;color:var(--dim)}' +
            '.ds-crumbs{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin-top:3px}.ds-sellab{font:700 10px inherit;letter-spacing:.7px;text-transform:uppercase;color:var(--dim)}.ds-sep{color:var(--dim)}',
            '.ds-chipsel{display:inline-block;padding:2px 9px;border-radius:999px;background:rgba(255,90,90,.16);border:1px solid var(--line);color:var(--txt);font-size:12px;text-decoration:none}.ds-chipsel.off{background:transparent;color:var(--dim);text-decoration:line-through;text-decoration-thickness:1.5px;opacity:.75}',
            '.ds-conf{flex:none;border-top:1px solid rgba(255,179,71,.55);background:rgba(255,179,71,.08)}.ds-conf[hidden]{display:none}',
            '.ds-conf-d>summary{list-style:none;cursor:pointer;display:flex;align-items:baseline;gap:7px;padding:7px 12px;color:#ffcf8a;font:700 12px inherit}.ds-conf-d>summary::-webkit-details-marker{display:none}',
            '.ds-conf-d>summary::after{content:"▾";margin-left:auto;color:var(--dim)}.ds-conf-d:not([open])>summary::after{content:"▸"}.ds-conf-ic{color:#ffb347}.ds-conf-sub{font-weight:400;font-size:11px;color:var(--dim)}',
            '.ds-conf-list{max-height:138px;overflow-y:auto;padding:0 12px;overscroll-behavior:contain}.ds-ci{display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid rgba(255,179,71,.18)}',
            '.ds-ci-t{flex:1;min-width:0;line-height:1.3}.ds-ci-t b{display:block;font-size:12px;color:var(--txt);overflow-wrap:anywhere}.ds-ci-t span{display:block;font-size:11px;color:var(--dim)}.ds-ci-b{display:flex;gap:5px;flex:none}',
            '.ds-mini{font:600 11px inherit;color:var(--txt);background:var(--btn);border:1px solid var(--line);border-radius:999px;padding:4px 9px;cursor:pointer;white-space:nowrap}.ds-mini:hover{border-color:var(--acc)}.ds-mini.warn{color:#ffcf8a;border-color:rgba(255,179,71,.6)}.ds-mini.warn:hover{background:rgba(255,179,71,.18)}',
            '.ds-mini:focus-visible,.ds-conf-d>summary:focus-visible{outline:2px solid #ffb347;outline-offset:1px}',
            '.ds-conf-f{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 12px 8px}',
            '.ds-foot-t{font:700 11px inherit;letter-spacing:.7px;text-transform:uppercase;color:var(--dim);margin-bottom:6px}.ds-foot-s{margin:8px 0;color:var(--txt)}',
            '.ds-kinds{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:10px}',
            '.ds-kind{display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 2px;font:600 11px inherit;color:var(--txt);background:var(--btn);border:1px solid var(--line2);border-radius:9px;cursor:pointer}',
            '.ds-kind .i{font-size:18px}.ds-kind .t{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}.ds-kind:hover{border-color:var(--acc)}.ds-kind.on{background:rgba(255,90,90,.2);border-color:var(--acc);color:#fff;box-shadow:0 0 10px rgba(255,90,90,.3)}',
            '.ds-selinfo{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;margin-bottom:10px;border:1px dashed var(--line2);border-radius:9px;color:var(--dim)}.ds-selinfo.has{border:1px solid var(--acc);color:var(--txt);background:rgba(255,90,90,.08)}.ds-hint{font-size:11px}',
            '.ds-link{background:none;border:0;color:var(--acc);cursor:pointer;font:inherit;padding:2px 0;text-decoration:underline;white-space:nowrap}',
            '.ds-card{background:var(--card);border:1px solid var(--line2);border-radius:11px;padding:12px;margin-bottom:12px}',
            '.ds-card.prev{padding:8px 10px 10px}.ds-prevt{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px}.ds-dim{color:var(--dim);font-size:11px}',
            '.ds-prev{display:block;width:100%;height:' + (has3D() ? 290 : 140) + 'px;border-radius:8px;border:1px solid var(--line2);background:#0b0b0b}',
            '.ds-group{background:var(--card);border:1px solid var(--line2);border-radius:11px;margin-bottom:10px;padding:0 12px}',
            '.ds-group>summary{cursor:pointer;list-style:none;padding:10px 0;font:700 12px inherit;letter-spacing:.7px;text-transform:uppercase;color:var(--acc);display:flex;justify-content:space-between}',
            '.ds-group>summary::-webkit-details-marker{display:none}.ds-group>summary::after{content:"▾";color:var(--dim)}.ds-group:not([open])>summary::after{content:"▸"}',
            '.ds-row{padding:9px 0;border-top:1px solid var(--line2)}.ds-row[hidden]{display:none}.ds-row.set .ds-lab{color:#fff}',
            '.ds-rowhead{display:flex;align-items:center;gap:8px;margin-bottom:6px}.ds-lab{font-weight:600;flex:1}.ds-src{font-size:11px;color:var(--dim);text-align:right}',
            '.ds-src.here{color:var(--acc)}.ds-src.inh{color:#8fb4ff}.ds-src.warn{color:#ffb347}',
            '.ds-rst{flex:none;width:26px;height:26px;border-radius:50%;border:1px solid var(--line);background:var(--btn);color:var(--txt);cursor:pointer;font-size:14px;line-height:1}.ds-rst:hover{background:var(--acc);color:#1a0b0b}.ds-rst[hidden]{display:none}',
            '.ds-colrow{display:flex;gap:8px;align-items:center}.ds-sw{width:46px;height:32px;padding:0;border:1px solid var(--line);border-radius:7px;background:none;cursor:pointer}',
            '.ds-hex,.ds-num,.ds-text,.ds-select{font:13px inherit;color:var(--txt);background:rgba(255,255,255,.07);border:1px solid var(--line);border-radius:7px;padding:6px 8px;outline:none}.ds-hex{width:104px}.ds-num{width:64px}.ds-text{flex:1;min-width:0}.ds-select{width:100%}',
            '.ds-hex:focus,.ds-num:focus,.ds-text:focus,.ds-select:focus{border-color:var(--acc);box-shadow:0 0 0 2px rgba(255,90,90,.25)}.ds-select option{background:#1a0b0b}',
            '.ds-pal{display:flex;flex-wrap:wrap;gap:5px;margin-top:7px}.ds-chip{width:20px;height:20px;padding:0;border-radius:50%;border:1px solid rgba(255,255,255,.35);cursor:pointer}.ds-chip:hover{transform:scale(1.18)}',
            '.ds-rangerow{display:flex;align-items:center;gap:8px}.ds-range{flex:1;min-width:0;accent-color:var(--acc)}.ds-unit{width:20px;color:var(--dim);font-size:11px}',
            '.ds-seg{display:flex;border:1px solid var(--line);border-radius:8px;overflow:hidden}.ds-seg.wide{margin-bottom:6px}',
            '.ds-segb{flex:1;font:600 12px inherit;color:var(--txt);background:var(--btn);border:0;border-right:1px solid var(--line2);padding:8px 4px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ds-segb:last-child{border-right:0}.ds-segb:hover:not(:disabled){background:rgba(120,0,0,.6)}',
            '.ds-segb.on{background:var(--acc);color:#1a0b0b}.ds-segb:disabled{opacity:.35;cursor:default}',
            '.ds-switch{width:48px;height:26px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.1);cursor:pointer;padding:2px;position:relative}.ds-switch i{display:block;width:20px;height:20px;border-radius:50%;background:#ddd;transition:transform .15s}.ds-switch.on{background:var(--acc)}.ds-switch.on i{transform:translateX(22px);background:#1a0b0b}',
            '.ds-btn{font:600 12px inherit;color:var(--txt);background:var(--btn);border:1px solid var(--line);border-radius:8px;padding:8px 12px;cursor:pointer}.ds-btn:hover:not(:disabled){border-color:var(--acc)}.ds-btn:disabled{opacity:.4;cursor:default}',
            '.ds-btn.primary{background:var(--acc);color:#1a0b0b;border-color:var(--acc)}.ds-btn.danger{border-color:#ff6b6b;color:#ffb3b3}',
            '.ds-btnrow,.ds-inline{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.ds-inline{flex-wrap:nowrap}',
            '.ds-h3{margin:0 0 8px;font:700 13px inherit;letter-spacing:.4px;color:var(--acc);display:flex;justify-content:space-between;align-items:center}.ds-count{color:var(--dim);font-weight:400}',
            '.ds-p{margin:0 0 8px}.ds-ul{margin:0;padding-left:18px}.ds-ul li{margin:4px 0}.ds-note{font-size:11px;color:var(--dim);margin:2px 2px 10px}.ds-empty{padding:18px 8px;text-align:center;color:var(--dim)}',
            '.ds-check{display:flex;gap:8px;align-items:flex-start;cursor:pointer}.ds-check input{margin-top:3px;accent-color:var(--acc)}',
            '.ds-presets{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px}.ds-preset{position:relative;border:1px solid var(--line2);border-radius:11px;background:var(--card);overflow:hidden}.ds-preset.on{border-color:var(--acc);box-shadow:0 0 12px rgba(255,90,90,.35)}',
            '.ds-pbtn{display:block;width:100%;text-align:left;padding:0;border:0;background:none;color:var(--txt);cursor:pointer;font:inherit}.ds-thumb{display:block;width:100%;height:78px}.ds-pbtn .n{display:block;padding:6px 8px 0;font-weight:700}.ds-pbtn .d{display:block;padding:0 8px 8px;font-size:11px;color:var(--dim)}.ds-pbtn:hover .n{color:var(--acc)}',
            '.ds-pdel{position:absolute;top:4px;right:4px;width:22px;height:22px;border-radius:50%;border:0;background:rgba(0,0,0,.6);color:#fff;cursor:pointer;font-size:11px}',
            '.ds-list{display:flex;flex-direction:column}.ds-li{display:flex;align-items:center;gap:8px;padding:7px 0;border-top:1px solid var(--line2)}.ds-li .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.ds-lvl{flex:none;font:700 10px inherit;letter-spacing:.5px;text-transform:uppercase;padding:2px 7px;border-radius:999px;border:1px solid var(--line2);color:var(--dim)}.ds-lvl.l-Projekt{color:#8fb4ff}.ds-lvl.l-Etage{color:#46d28a}.ds-lvl.l-Raum{color:#ffcc00}.ds-lvl.l-Element{color:var(--acc)}',
            '.ds-x{flex:none;width:24px;height:24px;border-radius:50%;border:1px solid var(--line);background:var(--btn);color:var(--txt);cursor:pointer;font-size:11px}.ds-x:hover{background:var(--acc);color:#1a0b0b}',
            '.ds-checks{display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;margin-bottom:8px}.ds-chk{display:flex;gap:6px;font-size:12px}.ds-chk.ok span{color:#46d28a}.ds-chk.no{color:var(--dim)}',
            '.ds-toast{position:fixed;z-index:100010;left:50%;bottom:26px;transform:translateX(-50%);max-width:min(480px,90vw);padding:10px 16px;border-radius:10px;background:#222;color:#fff;border:1px solid rgba(255,255,255,.25);font:13px/1.4 "Segoe UI",Arial,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.6)}',
            'body.ds-open #editor-sidebar{pointer-events:none}',
            '.ds-seg.off{opacity:.4}.ds-seg.off .ds-segb{cursor:default}.ds-foot-t.off{opacity:.5}',
            '.ds-dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--acc);margin-left:6px;vertical-align:middle}.ds-segb.on .ds-dot{background:#1a0b0b}',
            '.ds-push{flex:none;font:600 11px inherit;color:#ffb347;background:none;border:1px solid rgba(255,179,71,.5);border-radius:999px;padding:2px 8px;cursor:pointer;white-space:nowrap}.ds-push:hover{background:rgba(255,179,71,.18)}.ds-push[hidden]{display:none}',
            '.ds-force{margin:2px 0 6px;font-size:12px}.ds-force-none{margin:6px 0}.ds-pairnote{margin:4px 0 8px;color:#8fb4ff}',
            '@media (max-width:760px){.ds-root{top:auto;left:0;right:0;width:auto;height:70vh;border-left:0;border-top:1px solid var(--line);border-radius:14px 14px 0 0;transform:translateY(24px)}.ds-presets{grid-template-columns:1fr 1fr}.ds-kinds{grid-template-columns:repeat(4,1fr)}}',
            '@media (pointer:coarse){.ds-mini{min-height:36px;padding:6px 12px}.ds-push{min-height:36px}.ds-done,.ds-btn,.ds-segb,.ds-kind,.ds-tab,.ds-hex,.ds-num,.ds-text,.ds-select{min-height:44px}.ds-rst,.ds-x{width:36px;height:36px}.ds-chip{width:36px;height:36px}.ds-pal{gap:6px}.ds-sw{height:44px;width:54px}.ds-range{height:32px}.ds-switch{height:38px;width:68px}.ds-switch i{width:32px;height:32px}.ds-switch.on i{transform:translateX(30px)}}',
            '@media (prefers-reduced-motion:reduce){.ds-root{transition:none}}'
        ].join('\n');
        const st = h('style', { id: 'ds-style' }); st.textContent = css; doc.head.appendChild(st);
    }

    // ==================================================================
    // Anbindung an Auswahl, Knopf, Hilfe
    // ==================================================================
    function hookSelection() {
        const RD = getRD();
        if (!RD || RD.__dsSel) return !!RD;
        RD.__dsSel = true;
        const oDown = RD.onDown, oHit = RD.hitTest;
        if (typeof oDown === 'function') RD.onDown = function (e) {
            if (!this.isDesignerMode || !UI.open || !e) return oDown.apply(this, arguments);
            const L = SELN.last;
            if (!L || L.m || Date.now() - L.t > 400) return oDown.apply(this, arguments);
            SELN.inDown = true;
            try { return oDown.apply(this, arguments); } finally { SELN.inDown = false; }
        };
        if (typeof oHit === 'function') RD.hitTest = function (mx, my) {
            const r = oHit.apply(this, arguments);
            if (SELN.inDown && SELN.last && !SELN.last.m) { SELN.last.m = [mx, my]; SELN.last.hit = r; }
            return r;
        };
        RD.openDesignerPanel = function (sel) {
            try {
                if (!UI.open) openPanel();
                const sj = subjectFromSel(sel);
                if (sj) { UI.sel = sel; UI.subject = sj; UI.what = 'this'; UI.tab = 'design'; renderAll(); }
                else toast('Punkte haben kein eigenes Aussehen – wähle eine Wand, den Boden oder ein Element.');
            } catch (e) { note('Auswahl', e.message); }
        };
        RD.closeDesignerPanel = function () { /* ersetzt: der Designer schließt über „Fertig“ */ };
        return true;
    }
    let BTN_HOOKED = false;
    function hookButton() {
        if (BTN_HOOKED) return;
        BTN_HOOKED = true;
        doc.addEventListener('click', e => {
            const b = e.target && e.target.closest ? e.target.closest('#btnDesignerStart') : null;
            if (b) { e.stopImmediatePropagation(); e.preventDefault(); togglePanel(); return; }
            const cb = UI.open && e.target && e.target.closest ? e.target.closest('#editor-close-btn') : null;
            if (cb) { changed(); if (DRAFT.dirty) { e.stopImmediatePropagation(); e.preventDefault(); askPending(() => { if (!DRAFT.dirty) { closePanel(); cb.click(); } }); return; } closePanel(); }
        }, true);
        doc.addEventListener('keydown', e => {
            if (e.key === 'Escape' && UI.open && UI.root && UI.root.contains(doc.activeElement) && !(doc.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(doc.activeElement.tagName))) { e.preventDefault(); closePanel(); }
        }, true);
        global.addEventListener('resize', () => { if (UI.open) paintPreview(); });
        // Editor wird auf anderem Weg verlassen (z. B. Wechsel in die Ansicht): Rückfrage, Designer danach schließen
        if (global.MutationObserver && doc.body) new MutationObserver(() => {
            if (!UI.open || doc.body.classList.contains('editor-mode')) return;
            if (!$('editor-sidebar')) return;                                       // Seite ohne Editor: nichts zu tun
            changed();
            if (DRAFT.dirty) { if (!$('ds-ask')) askPending(() => { if (!DRAFT.dirty) closePanel(); }, true); }
            else closePanel();
        }).observe(doc.body, { attributes: true, attributeFilter: ['class'] });
        global.addEventListener('beforeunload', e => { if (UI.open && DRAFT.snap) { changed(); if (DRAFT.dirty) { e.preventDefault(); e.returnValue = ''; } } });
    }

    const HELP_CHAPTER = {
        id: 'e-designer', app: 'editor', icon: '🎨', title: 'Designer: Aussehen gestalten', kw: 'designer stil farbe boden wand tuer fenster moebel vorlage szene muster hintergrund raster glow dielen durchgang verbunden',
        blocks: [
            { p: 'Der **Designer** gestaltet das Aussehen von **Boden, Wänden, Türen, Fenstern, Möbeln, Geräten, Smart-Containern und Gartenelementen**. Dieselben Stile gelten im Plan, in der SmartHome-Ansicht und in 3D.' },
            { p: 'Änderungen sind sofort im Plan zu sehen, gespeichert werden sie erst mit **✓ Übernehmen** (unten im Designer). **Verwerfen** stellt den letzten Stand wieder her. Wer den Designer mit offenen Änderungen verlässt, wird gefragt.' },
            { p: 'Öffnen: **Designer starten** (unten rechts in der Seitenleiste). **Fertig** schließt ihn wieder. Ein Klick auf ein Element im Plan wählt es aus, ein Klick auf eine **Wand** die Wand (in 3D auch auf die Wandfläche), ein Klick auf freie Fläche im Raum den **Boden**. Unter „Ausgewählt“ steht, was angeklickt ist; was durch „Gilt für“ übersteuert wird, ist durchgestrichen. Die Vorschau zeigt 2D und 3D, jeweils inaktiv und aktiv (gewählt). In der Etagenansicht wechselt ein Klick in einen anderen Raum in diesen Raum.' },
            { h: 'Die zwei Fragen' },
            { ol: ['**Was gestalte ich?** Wähle oben eine Kategorie (Boden, Wand, Tür …) oder klicke ein Element im Plan an.',
                   '**Gilt für …** und **Wo?** Gleich unter der Auswahl (Schritt 2) wählst du erst, **für was** es gilt: **Dieses** Element, **Nur diese Art** (z. B. nur Zimmertüren) oder **Alle** der Kategorie. Danach, **wo**: im **Raum**, in der **Etage** oder im **Projekt**. Gilt es nur für ein einzelnes Element, ist „Wo?“ ausgegraut. Ein Punkt an einer Schaltfläche zeigt, dass dort schon Werte gesetzt sind. Änderst du „Wo?“ erst nachträglich, bietet der Designer an, die eben gesetzten Werte mitzunehmen.'] },
            { h: 'Vorrang und Herkunft' },
            { p: 'Was näher am Element liegt, gewinnt: **Element › Raum › Etage › Projekt › Standard**. Neben jedem Wert steht, woher er kommt („hier gesetzt“, „↑ Projekt“ …). Mit **↺** entfernst du einen gesetzten Wert, dann gilt wieder der geerbte.' },
            { p: 'Eine **Einzel-Anpassung** (z. B. nur in einem Raum) bleibt gegenüber einer allgemeinen Einstellung (z. B. Projekt) bestehen. Das siehst du am Hinweis „⚠ in Raum überschrieben“. **↧ durchsetzen** ersetzt die Abweichungen für diesen Wert. Direkt über **Verwerfen/Übernehmen** listet „**Wird an … Stellen nicht übernommen**“ jede Stelle mit Namen auf, an der eine stärkere Einstellung genau einen der hier gesetzten Werte anders setzt (z. B. „Wohnzimmer › Zimmertür – eigene Einstellung · Türblatt: Farbe“). Unterscheidet sich eine Tür nur in einem anderen Wert (z. B. der Schwelle), erscheint sie nicht. **Zeigen** springt dorthin, **Durchsetzen** ersetzt nur dort und nur diese Werte. Mit dem Haken „Beim Ändern abweichende Werte darunter gleich mit ersetzen“ gilt jede neue Einstellung sofort überall.' },
            { tip: 'Beispiel: Alle Wände im Projekt weiß und dünn, nur die Außenwand im Wohnzimmer dick und golden: Wand wählen, „Diese Wand“, Farbe und Stärke setzen. Alles andere bleibt, wie es ist.' },
            { h: 'Türen zwischen zwei Räumen' },
            { p: 'Eine Tür, die zwei Räume verbindet (z. B. ein **Durchgang** zwischen Wohnzimmer und Kaminzimmer), ist **eine** Tür. Sie sieht in beiden Räumen und bei jeder Raumwahl gleich aus. Für sie gelten die **Raum-Einstellungen beider Räume** (bei Konflikten hat der Primärraum Vorrang) und die Element-Einstellungen beider Seiten; was du an einer Seite änderst, gilt auch für die andere. Ein **Durchgang** hat nur eine **Schwelle**: Türblatt, Öffnungsbogen und Scharnier aus „Alle Türen“ wirken auf ihn nicht.' },
            { h: 'Was sich einstellen lässt' },
            { table: { head: ['Kategorie', 'Eigenschaften'], rows: [
                ['Boden', 'Farbe, Deckkraft, **Muster** (Punkte, Gitter, Schraffur, Dielen, Fliesen, Schachbrett) mit Farbe, Stärke und Größe, Körnung'],
                ['Wand', 'Farbe, Stärke, Deckkraft, Linienart (durchgezogen, gestrichelt, gepunktet), Enden, **Leuchteffekt**; einzelne Wände sind überschreibbar'],
                ['Tür', 'je Bauteil (Blatt, Schwelle, Öffnungsbogen, Scharnier) Farbe und Strichstärke; Effekte am Blatt – wie im bisherigen Designer'],
                ['Fenster', 'Farbe geschlossen und offen, Strichstärke'],
                ['Möbel, Geräte, Smart, Garten', 'Farbe, Deckkraft, Umrissfarbe'] ] } },
            { h: 'Szene, Stile, Übersicht' },
            { ul: ['**Szene:** Hintergrund und Raster des Plans; ein Schalter bestimmt, ob die Ansicht und 3D den Stil übernehmen.',
                   '**Stile:** fertige Looks (Modern dunkel, Blaupause, Papier hell, Warmes Holz, Neon, Skizze) mit einem Klick. **Meine Stile** speichern, **exportieren** und **importieren** (Datei) funktioniert auch.',
                   '**Übersicht:** alle gesetzten Anpassungen mit Ebene, einzeln entfernbar; zeigt, welche Teile (Plan, Ansicht, 3D) verbunden sind.'] },
            { warn: 'Alles wird im **Projekt** gespeichert. Ohne Anpassungen sieht das Projekt aus wie vorher. In 3D folgen die Wandfarbe (für die ganze Etage), Türen und Objekte dem Stil; **Fensterfarben** und Raum-Wandfarben zeigt nur der Plan. Die Darstellung hängt nie davon ab, welcher Raum gerade ausgewählt ist.' },
            { show: [{ label: 'Designer-Knopf zeigen', sel: '#btnDesignerStart' }] }
        ]
    };
    const HELP_RELEASE = { id: '2026.12.27', title: 'Neuer Designer', date: '27.12.2026', items: [
        ['new', 'Editor', '**Designer neu:** gestaltet Boden, Wände, Türen, Fenster, Möbel, Geräte, Smart-Container und Garten – mit Live-Vorschau, Herkunftsanzeige und Reichweite (Element, Raum, Etage, Projekt).'],
        ['new', 'Editor', '**Böden** mit Farbe, Deckkraft und Mustern (Punkte, Gitter, Schraffur, Dielen, Fliesen, Schachbrett); **Wände** mit Farbe, Stärke, Linienart und Leuchteffekt; einzelne Wände überschreibbar.'],
        ['new', 'Editor', '**Stile:** sechs fertige Looks, eigene Stile speichern, exportieren und importieren; **Szene** mit Hintergrund und Raster; **Übersicht** aller Anpassungen.'],
        ['imp', 'Ansicht', 'Die SmartHome-Ansicht und die 3D-Sicht übernehmen Böden, Wände, Türen und Objekte aus dem Designer.'],
        ['fix', 'Editor', '**Verbundene Türen:** Eine Tür zwischen zwei Räumen (z. B. ein Durchgang) sieht in beiden Räumen und bei jeder Raumwahl gleich aus. Vorher konnte sie sich ändern, je nachdem, welcher Raum gewählt war.'],
        ['fix', 'Editor', 'Türstile wirken nur auf Bauteile, die der Türtyp hat: Ein Durchgang hat nur eine Schwelle.'],
        ['fix', 'Editor', '**Etagenansicht:** Die Stile jedes Raums gelten nur noch in diesem Raum. Vorher legte sich der Stil des gewählten Raums auf die ganze Etage.'],
        ['new', 'Editor', '**Gilt für / Wo?** getrennt, „Wo?“ wird bei Einzel-Elementen ausgegraut; abweichende Anpassungen lassen sich per „durchsetzen“ gezielt ersetzen.'],
        ['imp', 'Editor', '„Designer starten“ öffnet den Designer sofort; der alte Tür-Designer ist darin aufgegangen (alte Tür-Designs bleiben erhalten).']
    ] };
    let HELP_DONE = false;
    function integrateHelp() {
        const H = global.SmartHomeHelp;
        if (!H) return false;
        if (HELP_DONE || H.__dsInt) return true;
        H.__dsInt = HELP_DONE = true;
        try {
            if (typeof H.registerComponent === 'function') H.registerComponent({ id: 'designer', file: 'smarthome.designer.js', label: 'Designer', role: 'Aussehen von Plan, Ansicht und 3D', expected: VERSION, applies: () => !!$('editor-sidebar'), detect: () => VERSION, serverEval: t => { const m = /const VERSION = '([^']+)'/.exec(t); return m ? m[1] : null; } });
            if (Array.isArray(H.chapters) && !H.chapters.some(c => c.id === HELP_CHAPTER.id)) {
                const i = H.chapters.findIndex(c => c.id === 'e-right');
                H.chapters.splice(i >= 0 ? i : H.chapters.length, 0, HELP_CHAPTER);
                const er = H.chapters.find(c => c.id === 'e-right');
                if (er) er.blocks.forEach(b => { if (b.p && b.p.indexOf('Designer starten') >= 0) b.p = 'Der Knopf **Designer starten** (unten, links neben „Hilfe & Version“) öffnet den **Designer** – siehe Kapitel „Designer: Aussehen gestalten“.'; });
            }
            if (Array.isArray(H.releases) && !H.releases.some(r => r.id === HELP_RELEASE.id)) H.releases.unshift(HELP_RELEASE);
        } catch (e) { note('Hilfe', e.message); }
        return true;
    }

    // ==================================================================
    // Start
    // ==================================================================
    let booted = false;
    function boot() {
        try { injectStyles(); } catch (e) { note('Stile', e.message); }
        try { installEditor(); } catch (e) { note('Editor', e.message); }
        try { installView(); } catch (e) { note('Ansicht', e.message); }
        try { hookGlobals(); hookSaving(); hookSelection(); hookButton(); } catch (e) { note('Hooks', e.message); }
        try { integrateHelp(); } catch (e) { /* ignore */ }
        try { migrate(); applyScene(); } catch (e) { note('Start', e.message); }
        if (!booted) { booted = true; onChange(() => { if (UI.open) { UI.sel = null; const RD = getRD(); if (RD) RD.designerSelection = null; if (UI.subject && UI.subject.el) UI.subject = { kind: UI.subject.kind, type: null, el: null }; fixScope(); renderAll(); } }); }       // auch die Auswahl des Editors zurücksetzen: sonst gilt ein erneuter Klick auf dasselbe Element dort als „schon gewählt“
    }

    global.SmartHomeStyle = { version: VERSION, resolve: resolve, defaultsFor: defaultsFor, kinds: KINDS, presets: PRESETS, anyStyle: anyStyle, unflatDoor: unflatDoor };
    global.SmartHomeDesigner = {
        version: VERSION, open: openPanel, close: closePanel, toggle: togglePanel, isOpen: () => UI.open,
        applyPreset: (id, clear) => { const p = PRESETS.concat(loadLib()).find(x => x.id === id); if (!p) return false; applyPreset(p, !!clear); renderAll(); return true; },
        resetAll: () => { resetAll(); renderAll(); }, export: exportStyle,
        import: text => { const r = parseStyleJson(text); if (r.err) return { error: r.err }; applyPreset(r.preset, false); renderAll(); return { ok: true, name: r.preset.name }; },
        refresh: boot, _touch: () => { touch(); fire(); }, _ui: UI, _log: LOG, _wall3d: WALL3D, _help: HELP_CHAPTER, _dbg: DBG, _pairOf: pairOf, _doorCtx: doorCtx
    };

    boot();
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
    global.addEventListener('load', () => { boot(); setTimeout(boot, 800); setTimeout(boot, 2500); });
})(window);
