/* ============================================================================
 * smarthome.help.js  –  Hilfe, Handbuch & Versionierung (Zusatzmodul, Version 1.0)
 *
 * Einbindung: genau EINE Zeile in index.html, NACH smarthome.3d.js (oder als letztes Skript):
 *     <script src="smarthome.help.js"></script>
 * Es werden keine bestehenden Dateien verändert; das Modul hängt sich zur Laufzeit ein.
 *
 * Was es tut
 *   - SmartHome-Ansicht: Knopf "Hilfe & Version" unten in der linken Seitenleiste.
 *   - Editor: Knopf "Hilfe & Version" in der rechten Seitenleiste, fest unten, direkt neben "Designer starten"
 *     (der vorhandene Knopf wird dafür in diese untere Leiste verschoben; seine Funktion bleibt unverändert).
 *   - Das Fenster passt sich der Seite an (Editor: rot/dunkel wie der Editor, Ansicht: graphit/orange) und enthält:
 *       Diese Seite   – erklärt, was GERADE auf dem Bildschirm zu sehen ist (Projekt, Etage, Raum, Auswahl, 3D, Modi),
 *                       mit "Jetzt wichtig"-Hinweisen, Schnellstart-Fortschritt und "Zeigen"-Knöpfen, die das echte Bedienelement
 *                       auf dem Bildschirm hervorheben
 *       Handbuch      – alle Kapitel zu Ansicht und Editor, mit Suche
 *       Neuerungen    – Versionsverlauf
 *       Version       – Release, Dateien (erwartet / geladen / auf dem Server), Gerät, Daten, Meldungen, Diagnose zum Kopieren;
 *                       "Neueste Dateien erzwingen" umgeht den Browser-Cache (hilft, wenn GitHub Pages noch die alte Datei liefert)
 *   - Tastatur: F1 oder ? öffnet die Hilfe, Esc schließt sie, / springt in die Suche.
 *   - Tablet: Vollbild-Blatt, große Touch-Flächen.
 *
 * Pflege: Neues Release = Eintrag oben in RELEASES und RELEASE.id anpassen; erwartete Dateiversionen in COMPONENTS.
 * API: SmartHomeHelp.open(tab) / close() / context() / versions() / diagnose()
 * ========================================================================== */
(function (global) {
    'use strict';
    if (global.SmartHomeHelp) return;

    const VERSION = '1.1';
    const RELEASE = { id: '2026.12.27', name: 'Release 2026.12.27' };
    const LOADED_AT = Date.now();
    const doc = global.document;
    const $ = id => doc.getElementById(id);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const safe = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch (e) { return fb; } };

    // ------------------------------------------------------------------
    // Kleiner DOM-Baukasten (kein innerHTML: Inhalte sind immer Text)
    // ------------------------------------------------------------------
    function h(tag, attrs) {
        const el = doc.createElement(tag);
        if (attrs) Object.keys(attrs).forEach(k => {
            const v = attrs[k];
            if (v === null || v === undefined || v === false) return;
            if (k === 'class') el.className = v;
            else if (k === 'text') el.textContent = v;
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
    // Inline-Auszeichnung: **fett**, `code`, [[Taste]]
    function fmt(str, mark) {
        const frag = doc.createDocumentFragment();
        String(str).split(/(\*\*[^*]+\*\*|`[^`]+`|\[\[[^\]]+\]\])/).forEach(part => {
            if (!part) return;
            if (part.slice(0, 2) === '**') frag.appendChild(h('strong', null, hl(part.slice(2, -2), mark)));
            else if (part[0] === '`') frag.appendChild(h('code', null, hl(part.slice(1, -1), mark)));
            else if (part.slice(0, 2) === '[[') frag.appendChild(h('kbd', { class: 'hlp-kbd' }, part.slice(2, -2)));
            else frag.appendChild(hl(part, mark));
        });
        return frag;
    }
    // Umlaut-tolerante Suche. Streng: ä/ö/ü/ß werden zu ae/oe/ue/ss gefaltet (Text UND Suchwort), Treffer-Positionen werden auf den
    // Originaltext zurückgerechnet. So finden "tür" und "tuer" das Wort "Tür", aber "tur" nicht "Tastatur".
    // Großzügig (nur wenn streng nichts findet): ä/ö/ü/ß → a/o/u/s, längentreu.
    const foldLen = s => String(s).toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 's');
    function foldStrict(s) {
        const low = String(s).toLowerCase(); let f = ''; const m = [];
        for (let i = 0; i < low.length; i++) { const c = low[i], r = c === 'ä' ? 'ae' : c === 'ö' ? 'oe' : c === 'ü' ? 'ue' : c === 'ß' ? 'ss' : c; for (let k = 0; k < r.length; k++) { f += r[k]; m.push(i); } }
        return { f: f, m: m };
    }
    function spansOf(text, q, lenient) {
        const qq = (lenient ? foldLen(q) : foldStrict(q).f).trim();
        if (qq.length < 2) return [];
        const F = lenient ? { f: foldLen(text), m: null } : foldStrict(text), out = [];
        let i = 0, j;
        while ((j = F.f.indexOf(qq, i)) >= 0) { out.push([F.m ? F.m[j] : j, F.m ? F.m[j + qq.length - 1] + 1 : j + qq.length]); i = j + qq.length; }
        return out;
    }
    const spansBest = (text, q) => { const s = spansOf(text, q, false); return s.length ? s : spansOf(text, q, true); };
    function hl(text, mark) {                                                       // Suchtreffer hervorheben
        if (!mark || String(mark).trim().length < 2) return doc.createTextNode(text);
        const f = doc.createDocumentFragment(), spans = spansBest(text, mark);
        let pos = 0;
        spans.forEach(s => { if (s[0] < pos) return; if (s[0] > pos) f.appendChild(doc.createTextNode(text.slice(pos, s[0]))); f.appendChild(h('mark', null, text.slice(s[0], s[1]))); pos = s[1]; });
        if (pos < text.length) f.appendChild(doc.createTextNode(text.slice(pos)));
        return f;
    }
    const plain = s => String(s).replace(/\*\*|`|\[\[|\]\]/g, '');

    // ------------------------------------------------------------------
    // Seite erkennen
    // ------------------------------------------------------------------
    const isEditor = () => !!(doc.body && doc.body.classList.contains('editor-mode'));
    const hasEditorPage = () => !!$('editor-sidebar');
    const coarse = () => !!(global.matchMedia && global.matchMedia('(pointer:coarse)').matches);
    function visible(el) { return !!(el && el.getClientRects().length && global.getComputedStyle(el).visibility !== 'hidden'); }
    function byText(sel, text) { return Array.prototype.find.call(doc.querySelectorAll(sel), b => b.textContent.trim() === text && visible(b)) || null; }

    // ------------------------------------------------------------------
    // Versionierung
    // ------------------------------------------------------------------
    const cmpVer = (a, b) => {
        const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
        for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0 ? -1 : 1; }
        return 0;
    };
    // Erwartete Dateiversionen dieses Releases. detect() liest den Stand der GELADENEN Datei, serverEval() den Quelltext vom Server.
    const COMPONENTS = [
        { id: 'editor', file: 'smarthome.editor.js', label: 'Editor', role: 'Zeichnen, Bearbeiten, Sidebars', expected: '2.1',
          applies: () => hasEditorPage(),
          detect: () => { const s = global.EditorSidebar; if (s && s.version) return String(s.version); return typeof global.EditorHistory === 'object' ? '< 2.1' : null; },
          serverEval: t => { const m = /EditorSidebar\s*=\s*\{\s*version:\s*"([^"]+)"/.exec(t); return m ? m[1] : (/EditorHistory/.test(t) ? '< 2.1' : null); } },
        { id: 'view', file: 'smarthome.view.js', label: 'Ansicht', role: 'SmartHome-Ansicht', expected: '1.8',
          applies: () => true,
          detect: () => (global.SmartHomeView && global.SmartHomeView.version) ? String(global.SmartHomeView.version) : null,
          serverEval: t => { const m = /\bversion:\s*'(\d+\.\d+)'/.exec(t); return m ? m[1] : null; } },
        { id: '3d', file: 'smarthome.3d.js', label: '3D-Modul', role: '3D-Sicht, Drehen, Höhen', expected: '3.3', optional: () => !hasEditorPage(),
          applies: () => true,
          detect: () => (global.Smarthome3D && global.Smarthome3D.version) ? String(global.Smarthome3D.version) : null,
          serverEval: t => { const m = /version:\s*'(\d+\.\d+)',\s*config:/.exec(t); return m ? m[1] : null; } },
        { id: 'users', file: 'kiosk.users.js', label: 'Benutzer', role: 'Anmeldung und Rechte (liegt im Kiosk-Ordner)', expected: '1.0',
          applies: () => true,
          detect: () => (global.KioskUsers && global.KioskUsers.version) ? String(global.KioskUsers.version) : null,
          serverEval: t => { const m = /const VERSION = '([^']+)'/.exec(t); return m ? m[1] : null; } },
        { id: 'module', file: 'smarthome.module.js', label: 'Modul-Start', role: 'Startet Ansicht/Editor (Kiosk-tauglich)', expected: 'angepasst',
          applies: () => true,
          detect: () => { const m = global.SmartHomeModule; if (!m || typeof m.setMode !== 'function') return null; return /mode === "editor" && !editorCanvas/.test(String(m.setMode)) ? 'angepasst' : 'Original'; },
          serverEval: t => /mode === "editor" && !editorCanvas/.test(t) ? 'angepasst' : 'Original' },
        { id: 'css', file: 'smarthome.css', label: 'Stile', role: 'Aussehen (Fußleiste entfernt)', expected: 'ok',
          applies: () => hasEditorPage(),
          detect: () => safe(() => global.getComputedStyle(doc.documentElement).getPropertyValue('--bottombar-height').trim() === '0px' ? 'ok' : 'alt', null),
          serverEval: t => /--bottombar-height:\s*0px/.test(t) ? 'ok' : 'alt' },
        { id: 'help', file: 'smarthome.help.js', label: 'Hilfe', role: 'Dieses Fenster', expected: VERSION,
          applies: () => true, detect: () => VERSION,
          serverEval: t => { const m = /const VERSION = '([^']+)'/.exec(t); return m ? m[1] : null; } }
    ];

    // Status je Datei: ok | newer | old | missing | n/a
    function statusOf(c, loaded) {
        if (!c.applies()) return { k: 'na', label: 'nicht Teil dieser Seite' };
        if (loaded === null || loaded === undefined) return (c.optional && c.optional()) ? { k: 'na', label: 'nicht eingebunden' } : { k: 'missing', label: 'nicht geladen' };
        if (loaded === c.expected) return { k: 'ok', label: 'aktuell' };
        if (/^\d+(\.\d+)*$/.test(loaded) && /^\d+(\.\d+)*$/.test(c.expected)) return cmpVer(loaded, c.expected) > 0 ? { k: 'newer', label: 'neuer als erwartet' } : { k: 'old', label: 'älter als erwartet' };
        return { k: 'old', label: 'abweichend' };
    }
    function versions() {
        return COMPONENTS.map(c => { const loaded = safe(c.detect, null); const st = statusOf(c, loaded); return { id: c.id, file: c.file, label: c.label, role: c.role, expected: c.expected, loaded: loaded, status: st.k, statusLabel: st.label }; });
    }
    const problems = () => versions().filter(v => v.status === 'old' || v.status === 'missing');

    // Quelltext-Adresse einer Datei (aus den Script-/Link-Tags der Seite)
    function urlOf(file) {
        const el = Array.prototype.find.call(doc.querySelectorAll('script[src],link[rel="stylesheet"][href]'), n => (n.getAttribute('src') || n.getAttribute('href') || '').split('?')[0].split('/').pop() === file);
        return el ? (el.src || el.href) : null;
    }
    async function serverVersions() {
        const out = {};
        if (global.location.protocol === 'file:') { COMPONENTS.forEach(c => { out[c.id] = { state: 'err', text: 'lokale Datei' }; }); return out; }       // Dateien lassen sich als file:// nicht abrufen
        await Promise.all(COMPONENTS.map(async c => {
            const url = urlOf(c.file);
            if (!url || !c.applies()) { out[c.id] = { state: 'na' }; return; }
            try {
                const r = await fetch(url.split('?')[0] + '?hlpcheck=' + Date.now(), { cache: 'no-store' });
                if (!r.ok) { out[c.id] = { state: 'err', text: 'HTTP ' + r.status }; return; }
                const v = c.serverEval(await r.text());
                out[c.id] = { state: 'ok', value: v };
            } catch (e) { out[c.id] = { state: 'err', text: 'nicht abrufbar' }; }
        }));
        return out;
    }
    async function forceFreshReload(onProgress) {
        if (global.location.protocol === 'file:') { global.location.reload(); return; }
        const urls = Array.prototype.map.call(doc.querySelectorAll('script[src],link[rel="stylesheet"][href]'), n => n.src || n.href).filter(Boolean);
        let n = 0;
        await Promise.all(urls.map(u => fetch(u, { cache: 'reload' }).catch(() => null).then(() => { n++; if (onProgress) onProgress(n, urls.length); })));
        if (global.caches && global.caches.keys) { try { const ks = await global.caches.keys(); await Promise.all(ks.map(k => global.caches.delete(k))); } catch (e) { /* ignore */ } }
        global.location.reload();
    }

    // ------------------------------------------------------------------
    // Versionsverlauf (neueste zuerst). Typen: new | imp | fix
    // ------------------------------------------------------------------
    const RELEASES = [
        { id: '2026.12.27', title: 'Benutzer und Rechte, Seitenleiste wie im Editor', date: '27.12.2026', items: [
            ['new', 'Allgemein', '**Benutzer und Rechte**: Administrator, Benutzer und Gast mit PIN-Anmeldung. Rechte je Modul – SmartHome: Editor öffnen, Seitenleiste (alle oder ausgewählte Etagen/Räume), Knöpfe und Regler, Geräte schalten, Projekt wechseln. Verwaltung im Editor unter „Allgemeine Optionen“ und im Kiosk unter Einstellungen → Benutzer.'],
            ['new', 'Kiosk', '**Anmeldeknopf** im Fensterkopf (links, spiegelbildlich zur Uhr). Automatisches Abmelden nach Inaktivität.'],
            ['imp', 'Ansicht', '**Linke Seitenleiste** im Stil des Editors: Etagen mit Pfeil zum Auf- und Zuklappen (wird gemerkt), Räume als Einträge, gleiche Schrift, Rahmen und Hover.'],
            ['imp', 'Ansicht', '**Pfad** Projekt › Etage › Raum in Schrift und Gestaltung des Editors; die Etage im Pfad führt zur ganzen Etage zurück.'],
            ['imp', '3D', '**↻-Knopf** zeigt die aktuelle Ausrichtung: 0°, 90°, 180° oder 270°.']
        ] },
        { id: '2026.12.26', title: 'Hilfe, Handbuch und Versionierung', date: '26.12.2026', items: [
            ['new', 'Allgemein', '**Hilfe & Version**: dieses Fenster mit seitenbezogener Hilfe, Handbuch, Suche, Versionsverlauf und Dateiprüfung (Ansicht: unten links, Editor: rechte Seitenleiste unten).'],
            ['new', 'Editor', '**Reihenfolge ändern**: Etagen (samt Räumen) und Räume per Drag & Drop neu anordnen – gespeichert im Projekt, wirksam auch in der Ansicht, mit Undo/Redo.'],
            ['new', 'Editor', '**Gestapelte Hauptkategorien** in der rechten Seitenleiste: Sie bleiben beim Scrollen oben stehen, die nächste bleibt darunter stehen.'],
            ['new', '3D', '**↻ 90°**: dreht das Bild in 90°-Schritten – in Editor und Ansicht, in 2D und in 3D. Die 3D-Regler stehen jetzt links, der 3D-Knopf bleibt stehen.'],
            ['new', 'Ansicht', '**Editor öffnen** als abgesetzter Knopf in der Werkzeugleiste.'],
            ['imp', 'Ansicht', '**Tablet**: umbrechende Werkzeugleiste, Touch-Größen (mind. 44 px), Layout nach Containergröße; Vorbereitung für das Kiosk-Fenster (resize(), kein Vollbild bei verstecktem Panel).'],
            ['new', '3D', '**3D-Sicht** ausgebaut: Blick von schräg oben mit Perspektive und Drehung, Regler Drehen/Kippen/Reset, Wände mit Öffnungen, Körper für alle Objekte.'],
            ['new', 'Editor', '**Höhen (↕)** für Türen, Fenster und Objekte in cm; Wandobjekte nur an Wänden; Markise mit 3 Zuständen und nur an der Außenwand; Deckenlampen mit fester Höhe; Wandlicht; Fernseher leuchtet auf der Front.']
        ] },
        { id: '2026.12.25', title: 'Undo/Redo, Fenster, Objekte, Etagenansicht', date: '25.12.2026', items: [
            ['new', 'Editor', '**Undo/Redo** (50 Schritte, Strg+Z / Strg+Y), Vorschau des nächsten Schritts beim Überfahren, Rückfrage bei Änderungen in einem anderen Raum.'],
            ['new', 'Editor', '**Fenster**: 6 Typen, Anschlagseite und Öffnungsrichtung, offen/geschlossen, **Rolladen** mit drei Zuständen, Live-Zustände aus Sensoren (SmartHomeLiveState).'],
            ['new', 'Editor', '**Objektkatalog**: Möbel, Elektrogeräte, 12 Lampen, Smart-Container und Gartenelemente (91 Einträge); eingeschaltete Lampen leuchten.'],
            ['new', 'Editor', '**Etagenansicht** mit Raum-Ankern, Verschieben und Andocken; **Türverbindungen** zwischen Räumen.'],
            ['imp', 'Editor', 'Fußleiste (Zoom/Raster/Maße) entfernt; GRID mit Raster-Regler bleibt.'],
            ['new', '3D', 'Erste **3D-Kippsicht** für Editor und Ansicht.']
        ] }
    ];
    const TYPE_LABEL = { new: 'Neu', imp: 'Verbessert', fix: 'Behoben' };

    // ------------------------------------------------------------------
    // Fehlerprotokoll (letzte Meldungen) für die Diagnose
    // ------------------------------------------------------------------
    const LOG = [];
    const note = (kind, msg) => { LOG.push({ t: Date.now(), kind: kind, msg: String(msg).slice(0, 300) }); if (LOG.length > 12) LOG.shift(); };
    global.addEventListener('error', e => note('Fehler', (e.message || 'Fehler') + (e.filename ? ' (' + String(e.filename).split('/').pop() + ':' + e.lineno + ')' : '')));
    global.addEventListener('unhandledrejection', e => note('Promise', e.reason && e.reason.message ? e.reason.message : e.reason));

    // ------------------------------------------------------------------
    // Projekt- und Gerätedaten
    // ------------------------------------------------------------------
    function storedProject() {
        try {
            const id = global.localStorage.getItem('last_project');
            const raw = id ? global.localStorage.getItem('project_' + id) : null;
            if (!raw) return null;
            const p = JSON.parse(raw);
            return { id: id, size: raw.length, data: p };
        } catch (e) { return null; }
    }
    function projectStats() {
        const sp = storedProject();
        // Im Editor gilt das geladene Projekt, in der Ansicht das gespeicherte (die Editor-Variable ist dort evtl. noch leer)
        const live = safe(() => (typeof project !== 'undefined' && project && project.meta && Object.keys(project.rooms || {}).length) ? project : null, null);
        const p = isEditor() ? (live || (sp && sp.data)) : ((sp && sp.data) || live);
        if (!p) return null;
        const floors = Object.keys(p.floors || {}).length, rooms = Object.keys(p.rooms || {}).length;
        let doors = 0, windows = 0, objects = 0, closed = 0;
        Object.keys(p.rooms || {}).forEach(k => {
            const r = p.rooms[k] || {};
            if (r.isClosed) closed++;
            doors += (r.doors || []).length; windows += (r.windows || []).length;
            ['furniture', 'devices', 'smartContainers', 'garden'].forEach(n => { objects += (r[n] || []).length; });
        });
        return { id: p.meta && p.meta.id, name: (p.meta && p.meta.name) || 'Projekt', floors: floors, rooms: rooms, closedRooms: closed, doors: doors, windows: windows, objects: objects,
                 modified: p.meta && p.meta.modified, bytes: sp ? sp.size : null };
    }
    function storageUsage() {
        try { let n = 0; for (let i = 0; i < global.localStorage.length; i++) { const k = global.localStorage.key(i); n += (k || '').length + (global.localStorage.getItem(k) || '').length; } return n * 2; } catch (e) { return null; }
    }
    const kb = b => b === null || b === undefined ? '–' : (b < 1024 ? b + ' B' : (b / 1024).toFixed(b < 10240 ? 1 : 0).replace('.', ',') + ' KB');
    function browserName() {
        const ua = global.navigator.userAgent;
        let m;
        if ((m = /Edg\/([\d.]+)/.exec(ua))) return 'Edge ' + m[1].split('.')[0];
        if ((m = /OPR\/([\d.]+)/.exec(ua))) return 'Opera ' + m[1].split('.')[0];
        if ((m = /(?:Chrome|CriOS)\/([\d.]+)/.exec(ua))) return 'Chrome ' + m[1].split('.')[0];
        if ((m = /Firefox\/([\d.]+)/.exec(ua))) return 'Firefox ' + m[1].split('.')[0];
        if ((m = /Version\/([\d.]+).*Safari/.exec(ua))) return 'Safari ' + m[1].split('.')[0];
        return 'unbekannt';
    }
    function deviceInfo() {
        return [
            ['Browser', browserName()],
            ['Fenster', global.innerWidth + ' × ' + global.innerHeight + ' px (Pixeldichte ' + (global.devicePixelRatio || 1) + ')'],
            ['Eingabe', coarse() ? 'Touch (grober Zeiger)' : 'Maus / Stift'],
            ['Seite', (isEditor() ? 'Editor' : 'SmartHome-Ansicht') + ' · ' + global.location.pathname.split('/').pop()],
            ['Eingebettet', global.self !== global.top ? 'ja (Rahmen)' : 'nein']
        ];
    }
    function diagnose() {
        const L = [];
        const st = projectStats();
        L.push('SmartHome – Diagnose', RELEASE.name + ' · Hilfe-Modul ' + VERSION, new Date().toLocaleString('de-DE'), global.location.href.split('#')[0], '');
        L.push('Dateien (erwartet → geladen):');
        versions().forEach(v => L.push('  ' + v.file.padEnd(22) + String(v.expected).padEnd(10) + '→ ' + String(v.loaded === null ? 'fehlt' : v.loaded).padEnd(12) + v.statusLabel));
        L.push('', 'Gerät:');
        deviceInfo().forEach(r => L.push('  ' + r[0] + ': ' + r[1]));
        L.push('', 'Daten:');
        if (st) {
            L.push('  Projekt: ' + st.name + ' (' + st.id + ')', '  Etagen: ' + st.floors + ', Räume: ' + st.rooms + ' (geschlossen: ' + st.closedRooms + '), Türen: ' + st.doors + ', Fenster: ' + st.windows + ', Objekte: ' + st.objects);
            L.push('  Projektgröße: ' + kb(st.bytes) + ', Speicher belegt: ' + kb(storageUsage()));
        } else L.push('  kein gespeichertes Projekt gefunden');
        L.push('', 'Letzte Meldungen:');
        if (LOG.length) LOG.forEach(m => L.push('  [' + new Date(m.t).toLocaleTimeString('de-DE') + '] ' + m.kind + ': ' + m.msg)); else L.push('  keine');
        return L.join('\n');
    }
    async function copyText(text) {
        try { if (global.navigator.clipboard && global.navigator.clipboard.writeText) { await global.navigator.clipboard.writeText(text); return true; } } catch (e) { /* weiter */ }
        try {
            const ta = h('textarea', { style: 'position:fixed;opacity:0;left:-999px' }); ta.value = text; doc.body.appendChild(ta); ta.select();
            const ok = doc.execCommand('copy'); ta.remove(); return !!ok;
        } catch (e) { return false; }
    }

    // ------------------------------------------------------------------
    // HANDBUCH
    //   Kapitel: { id, app: 'view' | 'editor' | 'both', icon, title, kw (Suchbegriffe), blocks[] }
    //   Blöcke:  { p }  { h }  { ul[] }  { ol[] }  { tip }  { warn }  { table:{head,rows} }  { legend:[{k,t,d,sel,tab}] }  { show:[{label,sel,tab}] }
    //   "sel" = CSS-Selektor oder Funktion → die Hilfe kann das echte Bedienelement auf dem Bildschirm hervorheben ("Zeigen")
    // ------------------------------------------------------------------
    const TAB = n => () => { const b = doc.querySelector('#editor-sidebar-tabs button[data-tab="' + n + '"]'); if (b && !b.classList.contains('active')) b.click(); };
    const CAT = k => '.category[data-cat="' + k + '"] > .category-header';
    const tbtn = t => () => byText('#shv-toolbar button', t);

    const CHAPTERS = [
        // =========================== ALLGEMEIN ===========================
        { id: 'g-start', app: 'both', icon: '🚀', title: 'Erste Schritte: So hängt alles zusammen', kw: 'ueberblick editor ansicht projekt daten speichern grundlagen',
          blocks: [
            { p: 'SmartHome besteht aus **zwei Seiten**, die dieselben Daten nutzen:' },
            { table: { head: ['', 'SmartHome-Ansicht', 'Editor'], rows: [
                ['Zweck', 'Ansehen und Bedienen deines Zuhauses', 'Zeichnen und Einrichten: Etagen, Räume, Türen, Fenster, Möbel, Geräte'],
                ['Änderungen', 'ändert die Zeichnung nicht', 'speichert jede Änderung sofort (Autospeichern)'],
                ['Typisch', 'Tablet an der Wand, Kiosk-Fenster', 'Laptop oder Tablet beim Einrichten'] ] } },
            { h: 'Der übliche Ablauf' },
            { ol: ['Im **Editor** eine Etage und einen Raum anlegen und den Grundriss zeichnen (Kapitel „Einen Raum zeichnen“).',
                   '**Türen und Fenster** setzen, danach **Möbel, Geräte und Lampen** platzieren.',
                   'Mehrere Räume in der **Etagenansicht** zusammenfügen; Türen verbinden Räume miteinander.',
                   'Mit **Schließen** zurück in die Ansicht: Dort siehst du das Ergebnis, auch in **3D**.'] },
            { warn: '**Wichtig:** Alle Daten liegen im **Browser dieses Geräts** (localStorage). Ein anderes Gerät oder ein anderer Browser hat andere Daten. Sichern kannst du sie über **JSON exportieren** (Editor, rechte Seitenleiste, Tab „Allgemeine Optionen“).' }
          ] },
        { id: 'g-help', app: 'both', icon: 'ℹ️', title: 'Diese Hilfe, Version und Diagnose', kw: 'hilfe version release cache diagnose f1 suche zeigen',
          blocks: [
            { p: 'Das Fenster **Hilfe & Version** öffnest du über den gleichnamigen Knopf (Ansicht: unten in der linken Seitenleiste, Editor: unten in der rechten Seitenleiste) oder mit [[F1]] bzw. [[?]].' },
            { ul: ['**Diese Seite** erklärt, was gerade auf dem Bildschirm zu sehen ist, und gibt Hinweise zur aktuellen Situation.',
                   '**Zeigen** hebt das echte Bedienelement auf dem Bildschirm kurz hervor.',
                   '**Handbuch** enthält alle Kapitel; die Suche (Taste [[/]]) durchsucht alle Texte.',
                   '**Neuerungen** zeigt den Versionsverlauf; **Version** prüft, ob alle Dateien den erwarteten Stand haben.'] },
            { tip: 'Zeigt der Knopf einen **orangen Punkt**, ist eine Datei älter als erwartet oder fehlt. Das passiert oft, wenn der Server (z. B. GitHub Pages) nach einem Upload noch die alte Datei ausliefert. Im Reiter „Version“ hilft **Neueste Dateien erzwingen**.' },
            { show: [{ label: 'Hilfe-Knopf zeigen', sel: () => $('hlp-btn-view') && visible($('hlp-btn-view')) ? $('hlp-btn-view') : $('hlp-btn-editor') }] }
          ] },

        // =========================== ANSICHT ===========================
        { id: 'v-overview', app: 'view', icon: '🧭', title: 'Überblick: Das siehst du', kw: 'seitenleiste werkzeugleiste grundriss info leiste bildschirm',
          blocks: [
            { p: 'Die **SmartHome-Ansicht** zeigt dein Zuhause so, wie du es im Editor gezeichnet hast. Sie ist zum **Ansehen und Bedienen** gedacht; gezeichnet wird im Editor.' },
            { legend: [
                { k: '◧', t: 'Linke Seitenleiste', d: 'Projekt, Etagen und ihre Räume – jede Etage lässt sich mit dem Pfeil auf- und zuklappen. Ganz unten: der Hilfe-Knopf.', sel: '#sh-floor-list' },
                { k: '▭', t: 'Werkzeugleiste oben', d: 'Pfad „Projekt › Etage › Raum“ und die Knöpfe Gesamt, 3D, ↻ (zeigt die Ausrichtung 0°/90°/180°/270°), −, +, Aktualisieren, Editor öffnen.', sel: '#shv-toolbar' },
                { k: '▦', t: 'Grundriss', d: 'Die Etage oder der gewählte Raum. Tippen wählt, Ziehen verschiebt, Zoomen vergrößert.', sel: '#smarthome-canvas' },
                { k: 'ⓘ', t: 'Info-Leiste unten', d: 'Erscheint, sobald ein Raum gewählt ist: Fläche, Anzahl Türen, Fenster und Smart-Container, aktuelle Zustände und Sprungknöpfe zu angrenzenden Räumen.', sel: '#shv-bottom' }
            ] }
          ] },
        { id: 'v-nav', app: 'view', icon: '👆', title: 'Etagen und Räume wählen', kw: 'navigation tippen raum etage tuer angrenzend gesamt',
          blocks: [
            { ul: ['**Etage wählen:** in der linken Seitenleiste auf den Etagennamen tippen. Die Etage klappt auf und zeigt ihre Räume. Der **Pfeil** links klappt eine Etage auf oder zu, ohne sie zu wählen.',
                   '**Raum wählen:** in der Seitenleiste auf den Raumnamen tippen **oder** im Grundriss in den Raum tippen. Die Ansicht fährt auf den Raum.',
                   '**Angrenzender Raum:** auf eine **Tür** tippen, die zu einem anderen Raum führt – oder in der Info-Leiste unten auf „Angrenzend:“ tippen.',
                   '**Zurück zur ganzen Etage:** auf **Gesamt** tippen oder in den leeren Hintergrund tippen.'] },
            { tip: 'Die **Reihenfolge** von Etagen und Räumen bestimmst du im Editor (Knopf „Reihenfolge ändern“ unten links). Die Ansicht übernimmt sie automatisch.' },
            { show: [{ label: 'Seitenleiste zeigen', sel: '#sh-floor-list' }, { label: 'Gesamt zeigen', sel: tbtn('Gesamt') }] }
          ] },
        { id: 'v-zoom', app: 'view', icon: '🔍', title: 'Zoomen, Verschieben, Drehen', kw: 'zoom verschieben pinch wischen mausrad doppelklick drehen 90',
          blocks: [
            { table: { head: ['Aktion', 'Maus', 'Touch (Tablet)'], rows: [
                ['Verschieben', 'Ziehen mit gedrückter Maustaste', 'Mit einem Finger wischen'],
                ['Zoomen', 'Mausrad (zoomt um den Zeiger)', 'Zwei Finger auseinander/zusammen (Pinch)'],
                ['Alles einpassen', 'Doppelklick oder Knopf **Gesamt**', 'Knopf **Gesamt**'],
                ['Schritt-Zoom', 'Knöpfe **−** und **+**', 'Knöpfe **−** und **+**'],
                ['Bild drehen', 'Knopf **↻**', 'Knopf **↻**'] ] } },
            { p: '**↻** dreht das ganze Bild bei jedem Klick um eine Vierteldrehung; der Knopf zeigt die aktuelle Ausrichtung (0°, 90°, 180°, 270°). Beschriftungen bleiben dabei lesbar. Praktisch, wenn das Tablet hochkant montiert ist.' },
            { show: [{ label: '↻ zeigen', sel: '#shv-rot90' }, { label: '− / + zeigen', sel: tbtn('+') }] }
          ] },
        { id: 'v-3d', app: 'view', icon: '🧊', title: '3D-Ansicht', kw: '3d kippen drehen regler reset perspektive waende',
          blocks: [
            { p: 'Mit **3D** kippt die Draufsicht nach hinten, und du schaust schräg von oben auf die Räume – leicht gedreht, sodass du eine Ecke siehst.' },
            { ul: ['**Wände** sind halbtransparent: Die hinteren sind sichtbar, die vorderen nur als Kontur, damit nichts verdeckt wird. Türen und Fenster sind echte Öffnungen.',
                   '**Drehen** und **Kippen** (Regler links neben „Gesamt“) ändern den Blickwinkel. **Reset** stellt Standardwerte wieder her.',
                   '**↻** dreht die Ausrichtung zusätzlich in Vierteln; das gilt auch in 3D.',
                   '**Antippen** funktioniert wie gewohnt: Ein Raum, eine Tür oder ein Smart-Device lässt sich auch in 3D antippen. Bei Dingen, die an der Wand hängen (Lampen, Fenster), zählt ihre **Unterkante**.',
                   'Der **3D-Knopf bleibt an seinem Platz**, auch wenn die Regler erscheinen.'] },
            { tip: 'Läuft 3D auf einem älteren Tablet zäh, hilft es, nur einen Raum statt der ganzen Etage zu zeigen oder 3D auszuschalten.' },
            { show: [{ label: '3D zeigen', sel: '#shv-3d' }, { label: 'Regler zeigen', sel: () => $('shv-3d-ctrl') && visible($('shv-3d-ctrl')) ? $('shv-3d-ctrl') : $('shv-3d') }] }
          ] },
        { id: 'v-symbols', app: 'view', icon: '🔣', title: 'Was bedeuten die Zeichen?', kw: 'symbole tuer fenster rolladen lampe fernseher markise farben zustand offen geschlossen leuchten',
          blocks: [
            { legend: [
                { k: '🚪', t: 'Tür', d: 'Blatt in der Öffnung = **geschlossen**. Aufgeschwenktes Blatt mit Schwelle = **offen**. Gestrichelte Linie = offener Durchgang.' },
                { k: '🪟', t: 'Fenster', d: '**Blau** = geschlossen, **orange** = offen. Der Anschlag und die Öffnungsrichtung sind angedeutet.' },
                { k: '▭', t: 'Rolladen', d: 'Außen vor dem Fenster: gestrichelt = **offen**, durchgehend = **geschlossen**, teilweise durchgehend = **halb offen**.' },
                { k: '💡', t: 'Lampen und Geräte', d: 'Eingeschaltete Lampen **leuchten gelb**, andere eingeschaltete Geräte **grün**. In 3D leuchten Boden und – bei Lampen nahe einer Wand – auch die Wand. Ein Fernseher leuchtet auf der Front.' },
                { k: '⛱', t: 'Markise', d: 'Eingefahren (schmal), halb oder ganz ausgefahren (tief).' },
                { k: '📦', t: 'Smart-Container', d: 'Verknüpfung zu echten Geräten. Antippen öffnet das Geräte-Fenster.' }
            ] },
            { p: 'Die Zustände stammen aus der Zeichnung und – sobald angebunden – aus den **Live-Werten** der Geräte (z. B. Tür- oder Fenstersensoren, Rolladen, Schalter). Live-Werte überlagern die gespeicherten Werte nur in der Anzeige.' }
          ] },
        { id: 'v-devices', app: 'view', icon: '🔌', title: 'Smart-Devices bedienen', kw: 'smart device container popup status aktionen historie geraete schalten dimmen vorschau shelly',
          blocks: [
            { p: 'Tippe auf einen **Smart-Container** (Kreis oder Kasten mit Symbol), dann öffnet sich ein Fenster mit vier Reitern:' },
            { table: { head: ['Reiter', 'Inhalt'], rows: [
                ['Status', 'Name, Art, Typ, Raum und – bei schaltbaren Geräten – der Zustand An/Aus'],
                ['Aktionen', 'Ein-/Ausschalten, bei Dimmern ein Helligkeitsregler'],
                ['Historie', 'Verlauf (noch nicht angebunden)'],
                ['Geräte', 'Zugeordnete physische Geräte (z. B. Shelly) mit Kanal'] ] } },
            { warn: 'Aktuell ist die Bedienung ein **Vorschau-Modus**: Es besteht noch keine Verbindung zur Hardware. Der Zustand wird nur in dieser Ansicht gemerkt. Die Anbindung echter Geräte folgt.' },
            { p: 'Das Fenster schließt du mit **✕**, mit [[Esc]] oder durch Tippen neben das Fenster.' }
          ] },
        { id: 'v-project', app: 'view', icon: '🗂', title: 'Projekt, Aktualisieren, Editor öffnen', kw: 'projekt wechseln aktualisieren editor oeffnen neu laden',
          blocks: [
            { ul: ['**Projekt:** Oben in der Seitenleiste steht der Projektname. Gibt es mehrere Projekte, ist es eine **Auswahl**.',
                   '**Aktualisieren** lädt die gespeicherten Projektdaten neu. Meist nicht nötig: Änderungen aus dem Editor erscheinen automatisch, wenn du den Editor schließt.',
                   '**Editor öffnen** (grün, rechts in der Werkzeugleiste, durch einen Strich abgesetzt) wechselt in den Editor. Dort bringt dich **Schließen** zurück.',
                   '**Rechte:** Ist eine Benutzerverwaltung eingerichtet, sind Editor, Projektwahl, Knöpfe, Geräte und ein Teil der Etagen/Räume eventuell nur nach **Anmeldung** verfügbar. Im Kiosk meldest du dich oben links im Fensterkopf an, auf der eigenständigen Seite links in der Werkzeugleiste.'] },
            { show: [{ label: 'Aktualisieren zeigen', sel: tbtn('Aktualisieren') }, { label: 'Editor öffnen zeigen', sel: '.shv-editor' }] }
          ] },
        { id: 'v-tablet', app: 'view', icon: '📱', title: 'Tablet und Touch', kw: 'tablet touch gesten hochkant querformat fingers kiosk',
          blocks: [
            { ul: ['Alle Knöpfe sind auf Touch-Geräten mindestens **44 × 44 px** groß.',
                   'Die Werkzeugleiste **bricht um**, wenn es eng wird; die 3D-Regler rutschen dann in eine eigene Zeile.',
                   'Hochkant montiert? Mit **↻** das Bild passend drehen.',
                   'Die Seite passt sich der **Größe ihres Fensters** an – auch im Kiosk-Fenster.'] },
            { tip: 'Fürs Tablet an der Wand: Browser im Vollbild/Kiosk-Modus laufen lassen und die Anzeige-Zeit des Geräts auf „immer an“ stellen.' }
          ] },
        { id: 'v-trouble', app: 'view', icon: '🛟', title: 'Hilfe bei Problemen (Ansicht)', kw: 'problem fehler leer nichts sichtbar alt version cache',
          blocks: [
            { table: { head: ['Symptom', 'Ursache / Lösung'], rows: [
                ['„Kein gespeichertes Projekt gefunden“', 'Auf diesem Gerät gibt es noch keine Daten. Im **Editor** ein Projekt anlegen (die Daten liegen je Gerät und Browser getrennt).'],
                ['Raum fehlt oder ist leer', 'Im Editor prüfen, ob der Raum **geschlossen** ist (Klick nahe am ersten Punkt).'],
                ['Änderungen aus dem Editor fehlen', '**Aktualisieren** tippen. Prüfen, ob beide Seiten denselben Browser und dieselbe Adresse nutzen.'],
                ['Neue Funktion fehlt', 'Reiter **Version**: Ist eine Datei „älter als erwartet“, **Neueste Dateien erzwingen**.'],
                ['3D ruckelt', '3D ausschalten oder nur einen Raum anzeigen.'] ] } }
          ] },

        // =========================== EDITOR ===========================
        { id: 'e-overview', app: 'editor', icon: '🧭', title: 'Überblick: Das siehst du', kw: 'titelzeile seitenleiste zeichenflaeche werkzeuge bildschirm',
          blocks: [
            { p: 'Im **Editor** zeichnest du Etagen und Räume und richtest sie ein. Jede Änderung wird **sofort gespeichert**.' },
            { legend: [
                { k: '▭', t: 'Titelzeile', d: 'Pfad **Projekt › Etage › Raum › Element** (Namen anklicken zum Umbenennen), dazu **Undo**, **Redo** und **Schließen**.', sel: '#editor-titlebar' },
                { k: '◧', t: 'Linke Seitenleiste', d: 'Projekt, Etagen und Räume. Klick wechselt, ⋮ öffnet Menüs. Unten: „Reihenfolge ändern“.', sel: '#editor-sidebar-left' },
                { k: '▦', t: 'Zeichenfläche', d: 'Hier zeichnest du den Raum und setzt Elemente. Verschieben mit Ziehen, Zoomen mit Mausrad oder Pinch.', sel: '#roomdesigner' },
                { k: '⚙', t: 'Werkzeuge unten rechts', d: '**GRID** (Raster einrasten) mit Regler für die Rasterweite, **3D** und **↻**.', sel: '#canvasToolsContainer' },
                { k: '◨', t: 'Rechte Seitenleiste', d: 'Drei Reiter mit Elementen zum Platzieren. Unten fest: **Designer starten** und **Hilfe & Version**.', sel: '#editor-sidebar' }
            ] }
          ] },
        { id: 'e-draw', app: 'editor', icon: '✏️', title: 'Einen Raum zeichnen', kw: 'raum zeichnen punkte schliessen wand laenge raster grid snap',
          blocks: [
            { ol: ['Wähle (oder lege an) in der linken Seitenleiste einen Raum.',
                   '**Klicke** in die Zeichenfläche: Jeder Klick setzt einen **Punkt**; Wände verbinden die Punkte.',
                   'Zum **Schließen** klickst du nahe an den **ersten Punkt**. Erst ein geschlossener Raum nimmt Elemente auf.',
                   'Punkte lassen sich **ziehen**. Beim Ziehen siehst du Wandlängen („3,20 m“) und Winkel.'] },
            { ul: ['**Punkt einfügen:** Klick auf eine Wand fügt dort einen neuen Punkt ein (zum Abknicken).',
                   '**Punkt löschen:** auf den Punkt klicken und im Menü 🗑 wählen.',
                   '**Raster:** **GRID** schaltet das Einrasten ein; der Regler daneben stellt die Rasterweite ein.'] },
            { show: [{ label: 'GRID zeigen', sel: '#btnCanvasToggle' }, { label: 'Zeichenfläche zeigen', sel: '#roomdesigner' }] }
          ] },
        { id: 'e-doors', app: 'editor', icon: '🚪', title: 'Türen setzen und einstellen', kw: 'tuer tueren scharnier haustuer zimmertuer schiebetuer garagentor dachluke durchgang oeffnen breite',
          blocks: [
            { p: 'Rechte Seitenleiste → **Türen**: Haustür, Zimmertür, Falttür, Schiebetür, Terrassentür, Garagentor, Gartentor, Dachluke, Offener Durchgang.' },
            { ol: ['Türtyp wählen, dann auf die **Wand** klicken, wo die Tür sitzen soll.',
                   'Bei **Drehflügeltüren** folgt ein zweiter Klick: auf die Seite, an der das **Scharnier** sitzen soll und in die die Tür **aufgeht**.'] },
            { p: 'Eine gesetzte Tür anklicken öffnet ihr **Menü**:' },
            { table: { head: ['Knopf', 'Funktion'], rows: [
                ['🔒 / 🔓', 'Tür öffnen oder schließen (Zustand wird gespeichert)'],
                ['Scharnier-Knopf', 'Scharnier und Öffnungsrichtung neu festlegen'],
                ['🔗', 'Mit einem anderen Raum **verbinden** (siehe „Etagenansicht & Türverbindungen“)'],
                ['＋ / －', 'Tür breiter oder schmaler'],
                ['↕', 'Türhöhe in cm (Standard 200 cm)'],
                ['🗑', 'Tür löschen'] ] } },
            { tip: 'Die **Dachluke** hängt an keiner Wand. Ein Klick darauf schaltet sie um (offen/geschlossen).' },
            { show: [{ label: 'Kategorie „Türen“ zeigen', sel: CAT('doors'), tab: 'tab1' }] }
          ] },
        { id: 'e-windows', app: 'editor', icon: '🪟', title: 'Fenster und Rolladen', kw: 'fenster rolladen anschlag kipp schiebe rund dachfenster bruestung bodentief doppelt',
          blocks: [
            { p: 'Rechte Seitenleiste → **Fenster**: Einfach, Doppelt, Kipp, Schiebe, Rund, Dachfenster – plus der Schalter **Rolladen (optional)**.' },
            { ol: ['Fenstertyp wählen und auf eine **Wand** klicken.',
                   'Danach auf das Ende (**Anschlag**/Schieberichtung) und die Seite (**Öffnungsrichtung**) klicken. [[Esc]] behält die Standardwerte.'] },
            { table: { head: ['Menü-Knopf', 'Funktion'], rows: [
                ['🔓 / 🔒', 'Fenster öffnen/schließen'],
                ['⟲', 'Anschlag bzw. Öffnungsrichtung neu festlegen'],
                ['▢ / Rolladen-Knopf', 'Rolladen hinzufügen; danach schaltet der Knopf durch **offen → halb offen → geschlossen**; ⊘ entfernt ihn'],
                ['＋ / －', 'Breite ändern'],
                ['↕', '**Brüstungshöhe** (Unterkante) und **Fensterhöhe** in cm'],
                ['🗑', 'Fenster löschen'] ] } },
            { tip: 'Ein **bodentiefes Fenster** entsteht, indem du die Brüstungshöhe auf **0** setzt (und z. B. 210 cm Höhe wählst). Beides steht am Fenster im Projekt (`zCm`, `hCm`).' },
            { show: [{ label: 'Kategorie „Fenster“ zeigen', sel: CAT('windows'), tab: 'tab1' }] }
          ] },
        { id: 'e-objects', app: 'editor', icon: '🛋️', title: 'Möbel, Geräte, Lampen, Garten', kw: 'moebel geraete lampen kuehlschrank sofa fernseher markise wandleuchte steckdose decke platzieren drehen loeschen',
          blocks: [
            { p: 'Rechte Seitenleiste → **Möbel**, **Elektrogeräte** (inkl. Lampen), **Smart-Device-Container**, **Gartenelemente**. Die Listen sind nach Unterkategorien gegliedert (z. B. „Wohnen“, „Küche“, „Lampen“).' },
            { ol: ['Eintrag anklicken (er wird hervorgehoben) und **in den Raum klicken**. [[Esc]] bricht ab.',
                   'Das Objekt **ziehen** verschiebt es; **anklicken** öffnet sein Menü.'] },
            { table: { head: ['Menü-Knopf', 'Funktion'], rows: [
                ['⏻', 'Geräte und Lampen ein-/ausschalten (eingeschaltet leuchten sie)'],
                ['⟳', 'um 90° drehen'],
                ['＋ / －', 'größer oder kleiner'],
                ['✎', 'umbenennen'],
                ['↕', 'Höhe und Montagehöhe in cm (nicht bei Deckenlampen)'],
                ['▭ / ▤ / ▦', '**Markise:** eingefahren → halb → ganz ausgefahren'],
                ['🗑', 'löschen'] ] } },
            { h: 'Besondere Regeln' },
            { ul: ['**Wandobjekte** (Wandleuchte, Steckdose, Lichtschalter, Thermostat, Türklingel, Kamera, Bewegungsmelder, Klimaanlage, Heizkörper, Wallbox, Dunstabzugshaube) lassen sich **nur an einer Wand** platzieren und gleiten beim Ziehen an den Wänden entlang. Sie wandern mit, wenn eine Wand verschoben wird.',
                   'Die **Markise** gehört an die **Außenseite** einer Wand.',
                   '**Deckenlampen** (Deckenleuchte, Pendelleuchte, Kronleuchter, Einbaustrahler sowie **frei stehende** LED-Streifen, Lichtleisten/Röhren und Schienenstrahler) haben eine **feste Höhe**. Berührt ein Streifen oder eine Leiste eine Wand, zählt sie als Wandleuchte und lässt sich in der Höhe einstellen.',
                   'Eingeschaltete Lampen leuchten den Boden und – wenn eine Wand näher als 60 cm ist – auch die Wand an.'] },
            { show: [{ label: 'Möbel zeigen', sel: CAT('furniture'), tab: 'tab1' }, { label: 'Elektrogeräte zeigen', sel: CAT('appliances'), tab: 'tab1' }, { label: 'Garten zeigen', sel: CAT('garden'), tab: 'tab1' }] }
          ] },
        { id: 'e-heights', app: 'editor', icon: '↕️', title: 'Höhen und Montagehöhe (↕)', kw: 'hoehe montagehoehe bruestung cm 3d wandlampe zcm hcm standard',
          blocks: [
            { p: 'Für die **3D-Ansicht** hat jedes Element eine Höhe. Über den Knopf **↕** im Menü stellst du sie in **cm** ein:' },
            { table: { head: ['Element', 'Felder'], rows: [
                ['Tür', 'Türhöhe (Standard 200 cm)'],
                ['Fenster', 'Brüstungshöhe (Unterkante, Standard 85 cm) und Fensterhöhe (Standard 105 cm)'],
                ['Möbel, Geräte, Wandlampen …', 'Höhe und **Unterkante / Montagehöhe** (z. B. Wandleuchte 150 cm)'] ] } },
            { ul: ['Das Fenster zeigt unter den Feldern die **Oberkante** und warnt, wenn sie über die **Wandhöhe von 240 cm** ragt.',
                   '**Standard** setzt beide Werte auf den Standard des Typs zurück.',
                   'Gespeichert werden nur **von dir geänderte** Werte (`hCm`, `zCm` am Element). Nicht angefasste Elemente nutzen den Standard ihres Typs.'] }
          ] },
        { id: 'e-left', app: 'editor', icon: '◧', title: 'Etagen, Räume und Projekt (linke Seitenleiste)', kw: 'etage raum projekt umbenennen duplizieren loeschen verschieben kopieren neues projekt wechseln',
          blocks: [
            { h: 'Projekt (oberster Eintrag, ⋮)' },
            { p: 'Umbenennen, Kopieren, Neue Etage, Neues Projekt, Löschen und **Projekt wechseln**.' },
            { h: 'Etagen' },
            { ul: ['**Etagenname** anklicken: zeigt die ganze Etage (**Etagenansicht**). Der **Pfeil** klappt die Räume auf und zu.',
                   '**⋮** am Etagennamen: Umbenennen, Raum hinzufügen, Etage duplizieren, Etage löschen.'] },
            { h: 'Räume' },
            { ul: ['**Raumname** anklicken: bearbeitet diesen Raum einzeln.',
                   '**⋮** am Raum: Umbenennen, Duplizieren, **Verschieben** (in eine andere Etage), Löschen.'] },
            { show: [{ label: 'Linke Seitenleiste zeigen', sel: '#editor-sidebar-left' }] }
          ] },
        { id: 'e-reorder', app: 'editor', icon: '⇅', title: 'Reihenfolge von Etagen und Räumen ändern', kw: 'reihenfolge sortieren drag drop griff anordnen',
          blocks: [
            { ol: ['Ganz unten in der linken Seitenleiste auf **⇅ Reihenfolge ändern** tippen.',
                   'An jeder Etage und jedem Raum erscheint ein **Griff ≡**. Daran **ziehen**: eine **Etage** wandert samt ihren Räumen, ein **Raum** innerhalb seiner Etage.',
                   'Mit **✓ Fertig** beenden.'] },
            { ul: ['Die Reihenfolge wird im **Projekt gespeichert** und gilt auch in der **Ansicht**.',
                   'Sie ist **rückgängig** machbar (Undo/Redo).',
                   'Ein Raum wechselt dabei nicht die Etage – dafür gibt es im Raum-Menü „Verschieben“.',
                   'Im Sortiermodus lösen Klicks auf Namen nichts aus; [[Esc]] bricht eine Ziehbewegung ab.'] },
            { show: [{ label: 'Knopf zeigen', sel: '#btn-reorder' }] }
          ] },
        { id: 'e-floor', app: 'editor', icon: '🏠', title: 'Etagenansicht & Türverbindungen', kw: 'etagenansicht anker andocken verbinden primaerraum tuerverbindung gleiten raum verschieben einpassen',
          blocks: [
            { p: 'Ein Klick auf den **Etagennamen** zeigt alle Räume der Etage zusammen. Jeder Raum hat einen **Anker** (kleines Symbol).' },
            { ul: ['**Raum bearbeiten:** in einen anderen Raum klicken, dann ist dieser aktiv. Eine begonnene Platzierung (z. B. Möbel) bleibt dabei aktiv.',
                   '**Raum verschieben:** am **Anker** ziehen. Hängt der Raum über eine Tür an einem anderen, gleitet er nur **entlang der gemeinsamen Wand**.',
                   '**Einpassen** und **Nur diesen Raum** stehen im Hinweisfeld oben links der Zeichenfläche.'] },
            { h: 'Türen verbinden (🔗)' },
            { p: 'Im Menü einer Tür wählst du **🔗**, dann den **Raum**, mit dem sie verbindet. Hat der andere Raum die Gegentür ebenfalls verbunden, **dockt** er an: Die Türen liegen deckungsgleich. Der **Primärraum** bleibt stehen, der andere wird verschoben. Typ, Breite, Scharnier und Design gelten dann für **beide** Seiten.' },
            { tip: 'In der Ansicht führt ein Tippen auf eine verbundene Tür direkt in den Nachbarraum.' }
          ] },
        { id: 'e-undo', app: 'editor', icon: '↩️', title: 'Rückgängig und Wiederholen', kw: 'undo redo rueckgaengig wiederholen strg z schritte historie',
          blocks: [
            { ul: ['**Undo** / **Redo** oben rechts, oder [[Strg]]+[[Z]] und [[Strg]]+[[Y]] (auch [[Strg]]+[[Umschalt]]+[[Z]]).',
                   'Bis zu **50 Schritte**. Schnelle Folgeänderungen im selben Raum zählen als ein Schritt.',
                   'Beim **Überfahren** der Knöpfe steht, was der nächste Schritt bewirkt, z. B. „Fenster geöffnet“.',
                   'Betrifft der Schritt einen **anderen Raum**, trägt der Knopf einen **orangen Punkt** und es kommt eine **Rückfrage**. „Wechseln und rückgängig machen“ springt in den Raum. [[Enter]] bestätigt, [[Esc]] bricht ab.',
                   'Auch Raum anlegen/löschen, Duplizieren und die Reihenfolge von Etagen und Räumen lassen sich rückgängig machen.'] },
            { show: [{ label: 'Undo/Redo zeigen', sel: '#editor-titlebar-right' }] }
          ] },
        { id: 'e-3d', app: 'editor', icon: '🧊', title: '3D im Editor', kw: '3d kippen drehen regler greifpunkt 90',
          blocks: [
            { ul: ['**3D** (unten rechts) kippt die Zeichnung nach hinten. Die Regler **Drehen** und **Kippen** erscheinen darüber; **Reset** stellt den Standard her.',
                   '**↻** rechts neben 3D dreht die Ausrichtung in Vierteln – auch ohne 3D. Die Beschriftung zeigt die aktuelle Ausrichtung (0°, 90°, 180°, 270°).',
                   'Bearbeiten funktioniert weiter: Punkte setzen und ziehen, Elemente anklicken, verschieben, zoomen. Bei Dingen, die nicht am Boden stehen (Fenster, Wandlampen), greifst du die **Unterkante**.',
                   'Die Höhen stellst du über **↕** ein (siehe Kapitel „Höhen und Montagehöhe“).'] },
            { show: [{ label: '3D zeigen', sel: '#btn3D' }, { label: '↻ zeigen', sel: '#btnRot90' }] }
          ] },
        { id: 'e-right', app: 'editor', icon: '◨', title: 'Rechte Seitenleiste', kw: 'reiter tabs kategorien smart devices szenen allgemeine optionen designer darstellung stapeln',
          blocks: [
            { table: { head: ['Reiter', 'Inhalt'], rows: [
                ['Elemente & Werkzeuge', 'Türen, Fenster, Möbel, Elektrogeräte, Smart-Device-Container, Gartenelemente, Darstellung'],
                ['Smart-Devices & Szenen', 'Lampe, Steckdose, Heizung, Sensor – **Platzhalter** für die spätere Anbindung echter Geräte'],
                ['Allgemeine Optionen', 'Projekt-JSON: **JSON exportieren** und **JSON löschen**'] ] } },
            { ul: ['**Kategorien** klappen mit einem Klick auf und zu. Beim Scrollen **bleiben die Hauptkategorien oben stehen**, die nächste bleibt darunter stehen; die Inhalte scrollen weiter.',
                   'Ein Klick auf eine **Kategorie** oder **Unterkategorie** springt zu ihrem ersten Eintrag.',
                   '**Darstellung** (Farbe, Kontrast, …) ist in Vorbereitung und noch ohne Funktion.'] },
            { h: 'Designer starten' },
            { p: 'Der Knopf **Designer starten** (unten, links neben „Hilfe & Version“) schaltet den **Designer-Modus** ein; er heißt dann „Designer beenden“. Im Designer wählst du ein Element aus und stellst sein **Aussehen** ein (z. B. bei Türen Farbe und Linienstärke von Blatt, Schwelle, Öffnungsbogen und Scharnier).' },
            { show: [{ label: 'Reiter zeigen', sel: '#editor-sidebar-tabs' }, { label: 'Designer-Knopf zeigen', sel: '#btnDesignerStart' }] }
          ] },
        { id: 'e-data', app: 'editor', icon: '💾', title: 'Speichern, Export und Daten', kw: 'speichern export import json loeschen daten localstorage sichern backup projekt kopieren',
          blocks: [
            { ul: ['**Autospeichern:** Jede Änderung wird sofort im **Browser** gespeichert (localStorage). Es gibt keinen Speichern-Knopf.',
                   '**JSON exportieren** (Tab „Allgemeine Optionen“) lädt **alle** SmartHome-Daten dieses Browsers als Datei `smarthome_project_export.json` herunter. Das ist deine **Sicherung**.',
                   '**JSON löschen** entfernt **alle** gespeicherten SmartHome-Daten dieses Browsers – nach einer Rückfrage. Vorher exportieren!',
                   '**Projekt kopieren / Neues Projekt / Projekt wechseln** findest du im ⋮-Menü des Projekts.'] },
            { warn: 'Die Daten gelten nur für **diesen Browser auf diesem Gerät**. Ein Tablet zeigt nur dann dein Haus, wenn es dort angelegt wurde. Wer das Browserprofil löscht, verliert die Daten – exportiere regelmäßig.' }
          ] },
        { id: 'e-keys', app: 'both', icon: '⌨️', title: 'Tastatur und Gesten', kw: 'tastatur kuerzel shortcut f1 esc strg zeiger touch gesten',
          blocks: [
            { table: { head: ['Taste', 'Wirkung'], rows: [
                ['[[F1]] oder [[?]]', 'Hilfe & Version öffnen'],
                ['[[Esc]]', 'Platzierung abbrechen · Dialog oder Fenster schließen · Ziehen im Sortiermodus abbrechen'],
                ['[[Strg]]+[[Z]]', 'Rückgängig (Editor)'],
                ['[[Strg]]+[[Y]] / [[Strg]]+[[Umschalt]]+[[Z]]', 'Wiederholen (Editor)'],
                ['[[Enter]]', 'Dialog bestätigen · Namen übernehmen'],
                ['[[/]]', 'In dieser Hilfe: Suche'] ] } },
            { table: { head: ['Geste', 'Wirkung'], rows: [
                ['Tippen', 'Wählen, Menü öffnen'],
                ['Wischen (1 Finger)', 'Ansicht verschieben'],
                ['Pinch (2 Finger)', 'Zoomen'],
                ['Ziehen an einem Griff (≡)', 'Reihenfolge ändern'] ] } }
          ] },
        { id: 'e-trouble', app: 'editor', icon: '🛟', title: 'Hilfe bei Problemen (Editor)', kw: 'problem fehler geht nicht platzieren wand raum geschlossen undo cache alt',
          blocks: [
            { table: { head: ['Symptom', 'Ursache / Lösung'], rows: [
                ['Ein Objekt lässt sich nicht platzieren', 'Der Raum muss **geschlossen** sein. Wandobjekte nur **an einer Wand**, die Markise an einer **Außenwand**.'],
                ['Kein Höhen-Knopf (↕) bei einer Lampe', 'Deckenlampen haben eine **feste Höhe**. Frei stehende LED-Streifen: an die Wand schieben, dann ist die Höhe einstellbar.'],
                ['Eine neue Funktion fehlt', 'Reiter **Version**: Datei „älter als erwartet“? Dann **Neueste Dateien erzwingen**.'],
                ['Menü oder Auswahl bleibt hängen', '[[Esc]] drücken oder in die leere Fläche klicken.'],
                ['Daten sind weg', 'Daten liegen je Browser/Gerät. Anderen Browser prüfen; Sicherung über **JSON exportieren**.'],
                ['Der Editor wirkt träge in 3D', '3D ausschalten und nur einen Raum bearbeiten.'] ] } }
          ] }
    ];

    // ------------------------------------------------------------------
    // Seitenkontext: Was ist GERADE auf dem Bildschirm?
    // ------------------------------------------------------------------
    const appNow = () => (isEditor() ? 'editor' : 'view');
    function context() {
        const ed = isEditor();
        const c = { app: ed ? 'editor' : 'view', touch: coarse(), stats: projectStats() };
        const T = global.Smarthome3D && global.Smarthome3D[ed ? 'editor' : 'view'];
        c.tilt = !!safe(() => T.isOn(), false);
        c.rot = safe(() => T.rotation(), 0) || 0;
        if (!ed) {
            const V = global.SmartHomeView, m = V && V.model;
            c.project = m ? m.name : (c.stats && c.stats.name) || null;
            c.floor = m && V.activeFloor ? (m.floors.find(f => f.id === V.activeFloor) || {}).name || null : null;
            c.room = m && V.activeRoom && m.byRoom && m.byRoom[V.activeRoom] ? m.byRoom[V.activeRoom].name : null;
            c.live = safe(() => V.describe(), null);
            c.markers = m ? (m.markers || []).length : 0;
            c.canEditor = !!safe(() => V.canOpenEditor(), false);
        } else {
            const RD = safe(() => RoomDesigner, null);
            const txt = id => { const e = $(id); return e ? e.textContent.trim() : ''; };
            const tabBtn = doc.querySelector('#editor-sidebar-tabs button.active');
            c.project = txt('editor-project-name'); c.floor = txt('editor-floor-name'); c.room = txt('editor-room-name');
            c.selName = txt('editor-object-name');
            c.tab = tabBtn ? tabBtn.getAttribute('data-tab') : 'tab1';
            c.tabName = tabBtn ? tabBtn.textContent.trim() : '';
            c.floorMode = !!(RD && RD.floorMode); c.designer = !!(RD && RD.isDesignerMode); c.mode = RD ? RD.mode : null;
            c.reorder = !!safe(() => global.EditorReorder.isOn(), false);
            c.placing = global.placeMode || null; c.placeSub = global.placeSubtype || null;
            c.hit = global.hit ? global.hit.type : null;
            c.points = RD && RD.points ? RD.points.length : 0; c.closed = !!(RD && RD.isClosed);
            c.undo = safe(() => global.EditorHistory.undoSteps(), 0) || 0; c.redo = safe(() => global.EditorHistory.redoSteps(), 0) || 0;
        }
        return c;
    }
    const objLabel = sub => safe(() => (typeof roomObjectDef === 'function' && roomObjectDef(sub)) ? roomObjectDef(sub).label : null, null) || String(sub || 'Objekt').replace(/_/g, ' ');

    // "Jetzt wichtig": Hinweise passend zur aktuellen Situation (Reihenfolge = Wichtigkeit)
    function tipsFor(c) {
        const T = [], t = (icon, text, chapter) => T.push({ icon: icon, text: text, chapter: chapter });
        if (c.app === 'view') {
            if (!c.project) t('📂', 'Es ist noch **kein Projekt** vorhanden. Öffne den **Editor** und lege Etage und Raum an – die Daten liegen auf diesem Gerät.', 'v-trouble');
            else if (!c.room) t('👆', 'Tippe einen **Raum** im Grundriss oder in der linken Seitenleiste, dann zoomt die Ansicht auf ihn. **Gesamt** bringt dich zurück zur ganzen Etage.', 'v-nav');
            else t('👆', 'Du siehst **' + c.room + '**. Tippe auf eine **Tür**, um in den angrenzenden Raum zu gehen, oder auf **Gesamt** für die ganze Etage.', 'v-nav');
            if (c.tilt) t('🧊', '**3D ist an.** Mit **Drehen** und **Kippen** (links neben „Gesamt“) änderst du den Blickwinkel, **Reset** stellt den Standard wieder her. Der 3D-Knopf selbst bleibt immer an seinem Platz.', 'v-3d');
            else t('🧊', 'Probiere **3D**: Die Draufsicht kippt nach hinten, du schaust schräg von oben auf die Räume.', 'v-3d');
            if (c.rot) t('↻', 'Das Bild ist um **' + c.rot + '°** gedreht. Mit **↻** drehst du weiter; nach vier Klicks ist es wieder aufrecht.', 'v-zoom');
            const L = c.live;
            if (L) {
                const s = [];
                if (L.geraeteAn) s.push(L.geraeteAn + (L.geraeteAn === 1 ? ' Gerät' : ' Geräte') + ' an');
                if (L.fensterOffen) s.push(L.fensterOffen + ' Fenster offen');
                if (L.tuerenOffen) s.push(L.tuerenOffen + (L.tuerenOffen === 1 ? ' Tür' : ' Türen') + ' offen');
                if (L.rolladenGeschlossen) s.push(L.rolladenGeschlossen + ' Rolladen geschlossen');
                if (L.rolladenHalbOffen) s.push(L.rolladenHalbOffen + ' Rolladen halb offen');
                if (s.length) t('🟢', '**Gerade aktiv:** ' + s.join(', ') + '. Lampen leuchten, offene Fenster sind orange.', 'v-symbols');
            }
            if (c.markers) t('🔌', 'Es gibt **' + c.markers + ' Smart-Container**. Tippe darauf, um das Geräte-Fenster zu öffnen (derzeit Vorschau-Modus).', 'v-devices');
            if (c.touch) t('🤏', 'Touch: **ein Finger** verschiebt, **zwei Finger** zoomen, **Tippen** wählt.', 'v-tablet');
            if (c.canEditor) t('✏️', 'Etwas ändern? **Editor öffnen** (grün, rechts in der Werkzeugleiste) – **Schließen** bringt dich zurück.', 'v-project');
            return T;
        }
        // ---- Editor
        if (c.reorder) t('⇅', '**Sortiermodus ist an:** Ziehe Etagen oder Räume am Griff **≡**. Etagen wandern samt Räumen, Räume bleiben in ihrer Etage. **✓ Fertig** beendet den Modus.', 'e-reorder');
        if (c.mode === 'setHinge') t('🚪', '**Tür-Scharnier festlegen:** Klicke auf die Seite, an der das Scharnier sitzen soll und in die die Tür aufgeht. [[Esc]] behält die Standardwerte.', 'e-doors');
        else if (c.mode === 'setWindowHinge') t('🪟', '**Fenster-Anschlag festlegen:** Klicke neben das Fenster – das nähere Ende wird zum Anschlag, die angeklickte Seite zur Öffnungsrichtung. [[Esc]] behält die Standardwerte.', 'e-windows');
        else if (c.mode === 'objects' && c.placing) t('🛋️', 'Du platzierst **' + objLabel(c.placeSub) + '**: Klicke in den Raum. Wandobjekte und die Markise lassen sich nur an einer Wand setzen. [[Esc]] bricht ab.', 'e-objects');
        else if (c.mode === 'windows' || c.placing === 'window') t('🪟', 'Klicke auf eine **Wand**, um das Fenster zu setzen. Danach legst du Anschlag und Öffnungsrichtung fest.', 'e-windows');
        else if (c.mode === 'doors' || c.placing === 'door' || c.placing === 'dachluke') t('🚪', 'Klicke auf eine **Wand**, um die Tür zu setzen. Bei Drehflügeltüren folgt ein zweiter Klick für das Scharnier.', 'e-doors');
        const sel = { door: ['🚪', '**Tür ausgewählt.** Ihr Menü: öffnen/schließen, Scharnier, 🔗 verbinden, ＋/－ Breite, ↕ Höhe, 🗑 löschen.', 'e-doors'],
                      window: ['🪟', '**Fenster ausgewählt.** Menü: öffnen/schließen, ⟲ Anschlag, Rolladen, ＋/－ Breite, ↕ Brüstungs- und Fensterhöhe, 🗑.', 'e-windows'],
                      point: ['⚪', '**Punkt ausgewählt.** Ziehen verschiebt ihn; im Menü löscht 🗑 den Punkt.', 'e-draw'],
                      furniture: ['🛋️', '**Möbel ausgewählt.** Ziehen verschiebt, im Menü: ⟳ drehen, ＋/－ Größe, ✎ umbenennen, ↕ Höhe, 🗑.', 'e-objects'],
                      device: ['💡', '**Gerät ausgewählt.** Im Menü: ⏻ ein/aus, ⟳ drehen, ＋/－ Größe, ✎, ↕ Höhe (nicht bei Deckenlampen), 🗑.', 'e-objects'],
                      smart: ['📦', '**Smart-Container ausgewählt.** Ziehen verschiebt, im Menü: drehen, Größe, umbenennen, löschen.', 'e-objects'],
                      garden: ['🌿', '**Gartenelement ausgewählt.** Bei der **Markise** schaltet ein Knopf durch eingefahren → halb → ganz ausgefahren.', 'e-objects'] }[c.hit];
        if (sel) t(sel[0], sel[1], sel[2]);
        if (!c.points && !c.placing) t('✏️', 'Klicke in die Zeichenfläche, um den **ersten Punkt** des Raums zu setzen. Jeder weitere Klick setzt einen Punkt.', 'e-draw');
        else if (c.points && !c.closed && !c.placing) t('✏️', 'Der Raum ist **noch offen** (' + c.points + (c.points === 1 ? ' Punkt' : ' Punkte') + '). Klicke nahe am **ersten Punkt**, um ihn zu schließen – erst dann nimmt er Elemente auf.', 'e-draw');
        else if (c.closed && c.stats && !c.stats.doors && !c.stats.windows && !c.stats.objects) t('🚪', 'Der Raum ist geschlossen. Jetzt **Türen und Fenster** und danach **Möbel, Geräte, Lampen** aus der rechten Seitenleiste setzen.', 'e-doors');
        if (c.floorMode) t('🏠', '**Etagenansicht:** Klick in einen anderen Raum macht ihn aktiv, ziehen am **Anker** verschiebt den Raum. Angedockte Räume gleiten nur an der gemeinsamen Wand.', 'e-floor');
        if (c.designer) t('🎨', '**Designer-Modus ist an:** Wähle ein Element, um sein Aussehen einzustellen. „Designer beenden“ (unten rechts) schaltet ihn aus.', 'e-right');
        if (c.tilt) t('🧊', '**3D ist an:** Regler **Drehen** und **Kippen** stehen über den Knöpfen unten rechts, **Reset** stellt den Standard her. Bearbeiten geht weiter wie gewohnt.', 'e-3d');
        if (c.rot) t('↻', 'Die Ausrichtung ist um **' + c.rot + '°** gedreht. **↻** dreht weiter, nach vier Klicks ist das Bild wieder aufrecht.', 'e-3d');
        if (c.tab === 'tab2') t('🧩', 'Der Reiter **Smart-Devices & Szenen** enthält derzeit nur Platzhalter (Lampe, Steckdose, Heizung, Sensor) für die spätere Anbindung echter Geräte.', 'e-right');
        if (c.tab === 'tab3') t('💾', '**JSON exportieren** ist deine Sicherung: Es speichert alle SmartHome-Daten dieses Browsers als Datei. **JSON löschen** entfernt alles – vorher exportieren!', 'e-data');
        if (c.undo) t('↩️', 'Du kannst **' + c.undo + (c.undo === 1 ? ' Schritt' : ' Schritte') + '** rückgängig machen ([[Strg]]+[[Z]]); Überfahren des Undo-Knopfs zeigt, was passieren würde.', 'e-undo');
        // Ruhige Lage: nützliche Dauer-Tipps, damit die Karte nie leer bleibt
        const pool = [['💾', '**Sicherung nicht vergessen:** Alle Daten liegen nur in diesem Browser. Im Reiter „Allgemeine Optionen“ erzeugt **JSON exportieren** eine Sicherungsdatei.', 'e-data'],
                      ['⇅', 'Etagen und Räume sortierst du mit **⇅ Reihenfolge ändern** (unten links) per Drag & Drop – die Ansicht übernimmt die Reihenfolge.', 'e-reorder'],
                      ['🧊', 'Mit **3D** (unten rechts) prüfst du Wände und Höhen; **↻** dreht die Ausrichtung.', 'e-3d'],
                      ['⌨️', '**F1** öffnet diese Hilfe jederzeit, [[Strg]]+[[Z]] macht den letzten Schritt rückgängig.', 'e-keys']];
        for (let i = 0; T.length < 3 && i < pool.length; i++) t(pool[i][0], pool[i][1], pool[i][2]);
        return T;
    }

    // Schnellstart-Fortschritt (Editor) aus den echten Projektdaten
    function progressFor(c) {
        const s = c.stats || { closedRooms: 0, doors: 0, windows: 0, objects: 0, rooms: 0 };
        const steps = [
            ['Raum zeichnen und schließen', s.closedRooms >= 1, 'e-draw'], ['Eine Tür setzen', s.doors >= 1, 'e-doors'], ['Ein Fenster setzen', s.windows >= 1, 'e-windows'],
            ['Möbel, Gerät oder Lampe platzieren', s.objects >= 1, 'e-objects'], ['Zweiten Raum anlegen und in der Etagenansicht zusammenfügen', s.rooms >= 2, 'e-floor']
        ];
        return steps;
    }

    // Bedienelemente der aktuellen Seite (nur solche, die es gerade gibt)
    function elementsFor(c) {
        const L = [];
        const A = (k, t, d, sel, chapter, tab) => L.push({ k: k, t: t, d: d, sel: sel, chapter: chapter, tab: tab });
        if (c.app === 'view') {
            A('◧', 'Linke Seitenleiste', 'Projekt, Etagen und die Räume der gewählten Etage. Unten: Hilfe & Version.', '#sh-floor-list', 'v-nav');
            A('▭', 'Pfad', 'Wo du bist: Projekt › Etage › Raum.', '#shv-toolbar .shv-crumb', 'v-nav');
            A('⤢', 'Gesamt', 'Zeigt wieder die ganze Etage.', tbtn('Gesamt'), 'v-nav');
            A('🧊', '3D', 'Kippt die Ansicht schräg von oben. Regler Drehen/Kippen/Reset erscheinen links daneben.', '#shv-3d', 'v-3d');
            A('↻', '↻ Drehen', 'Dreht das Bild in Vierteln (2D und 3D).', '#shv-rot90', 'v-zoom');
            A('±', '− und +', 'Verkleinern und Vergrößern. Mausrad und Pinch gehen auch.', tbtn('+'), 'v-zoom');
            A('⟳', 'Aktualisieren', 'Lädt die gespeicherten Projektdaten neu.', tbtn('Aktualisieren'), 'v-project');
            A('✏️', 'Editor öffnen', 'Wechselt in den Editor zum Zeichnen und Einrichten.', '.shv-editor', 'v-project');
            A('ⓘ', 'Info-Leiste', 'Fläche, Türen, Fenster, Zustände und Sprung zu angrenzenden Räumen (wenn ein Raum gewählt ist).', '#shv-bottom', 'v-overview');
            A('▦', 'Grundriss', 'Antippen wählt, Ziehen verschiebt, Zoomen vergrößert.', '#smarthome-canvas', 'v-zoom');
        } else {
            A('▭', 'Titelzeile', 'Pfad Projekt › Etage › Raum › Element. Namen anklicken zum Umbenennen.', '#editor-breadcrumb', 'e-overview');
            A('↩', 'Undo und Redo', 'Rückgängig/Wiederholen, bis zu 50 Schritte. Überfahren zeigt den nächsten Schritt.', '#editor-undo-btn', 'e-undo');
            A('◧', 'Linke Seitenleiste', 'Projekt, Etagen und Räume. Klick wechselt, ⋮ öffnet Menüs.', '#editor-sidebar-left', 'e-left');
            A('⇅', 'Reihenfolge ändern', 'Etagen und Räume per Drag & Drop neu anordnen.', '#btn-reorder', 'e-reorder');
            A('▦', 'Zeichenfläche', 'Raum zeichnen, Elemente setzen und bearbeiten.', '#roomdesigner', 'e-draw');
            A('▦', 'GRID', 'Raster-Einrasten und Rasterweite.', '#btnCanvasToggle', 'e-draw');
            A('🧊', '3D', 'Kippt die Zeichnung nach hinten; Regler Drehen/Kippen/Reset.', '#btn3D', 'e-3d');
            A('↻', '↻ Drehen', 'Dreht die Ausrichtung in Vierteln.', '#btnRot90', 'e-3d');
            A('⬒', 'Reiter der rechten Seitenleiste', 'Elemente & Werkzeuge · Smart-Devices & Szenen · Allgemeine Optionen.', '#editor-sidebar-tabs', 'e-right');
            if (c.tab === 'tab1') {
                A('🚪', 'Türen', 'Haustür, Zimmertür, Falttür, Schiebetür, Terrassentür, Garagentor, Gartentor, Dachluke, Durchgang.', CAT('doors'), 'e-doors', 'tab1');
                A('🪟', 'Fenster', 'Sechs Fenstertypen plus der Schalter „Rolladen (optional)“.', CAT('windows'), 'e-windows', 'tab1');
                A('🛋️', 'Möbel', 'Wohnen, Essen & Küche, Schlafen, Arbeiten & Flur, Bad, Sonstiges.', CAT('furniture'), 'e-objects', 'tab1');
                A('🔌', 'Elektrogeräte', 'Küche, Haushalt, Unterhaltung, Installation und Lampen.', CAT('appliances'), 'e-objects', 'tab1');
                A('📦', 'Smart-Device-Container', 'Verknüpfung zu echten Geräten (Container, Box, Platzhalter).', CAT('smartcontainers'), 'e-objects', 'tab1');
                A('🌿', 'Gartenelemente', 'Pflanze, Markise, Gartenmöbel, Zaun.', CAT('garden'), 'e-objects', 'tab1');
            } else if (c.tab === 'tab3') {
                A('📁', 'Projekt-JSON', 'JSON exportieren (Sicherung) und JSON löschen.', CAT('json'), 'e-data', 'tab3');
            }
            A('🎨', 'Designer starten', 'Schaltet den Designer-Modus ein, um das Aussehen eines Elements einzustellen.', '#btnDesignerStart', 'e-right');
            A('ⓘ', 'Hilfe & Version', 'Dieses Fenster.', '#hlp-btn-editor', 'g-help');
        }
        return L;
    }

    // ------------------------------------------------------------------
    // Zustand des Fensters
    // ------------------------------------------------------------------
    const ST = { open: false, tab: 'page', chapter: null, query: '', back: '', mark: '', showOther: false, root: null, prevFocus: null, serverCache: null, newsOpen: null };
    const TABS = [['page', 'Diese Seite'], ['manual', 'Handbuch'], ['news', 'Neuerungen'], ['version', 'Version']];

    // ------------------------------------------------------------------
    // "Zeigen": echtes Bedienelement hervorheben
    // ------------------------------------------------------------------
    function resolveEl(sel) { try { const r = typeof sel === 'function' ? sel() : doc.querySelector(sel); return r && visible(r) ? r : null; } catch (e) { return null; } }
    function toast(msg) {
        const old = $('hlp-toast'); if (old) old.remove();
        const t = h('div', { id: 'hlp-toast', class: 'hlp-toast', role: 'status' }, msg); doc.body.appendChild(t);
        setTimeout(() => { if (t.parentNode) t.remove(); }, 4200);
    }
    let spotEnd = null;
    function clearSpot() { if (spotEnd) { spotEnd(); spotEnd = null; } }
    function spot(el, label) {
        clearSpot();
        const r = el.getBoundingClientRect(), pad = 6;
        const box = h('div', { class: 'hlp-spot' + (isEditor() ? ' ed' : ' vw') });
        const lab = h('div', { class: 'hlp-spot-label' + (isEditor() ? ' ed' : ' vw') }, label || '');
        box.style.cssText = 'left:' + (r.left - pad) + 'px;top:' + (r.top - pad) + 'px;width:' + (r.width + pad * 2) + 'px;height:' + (r.height + pad * 2) + 'px';
        doc.body.appendChild(box); doc.body.appendChild(lab);
        const lw = lab.offsetWidth, lh = lab.offsetHeight, vw = global.innerWidth, vh = global.innerHeight;
        let top = r.bottom + pad + 10, left = clamp(r.left + r.width / 2 - lw / 2, 8, vw - lw - 8);
        if (top + lh > vh - 8) top = r.top - pad - 10 - lh;
        if (top < 8) { top = clamp(r.top + r.height / 2 - lh / 2, 8, vh - lh - 8); left = r.left - pad - lw - 10 > 8 ? r.left - pad - lw - 10 : clamp(r.right + pad + 10, 8, vw - lw - 8); }
        lab.style.top = top + 'px'; lab.style.left = left + 'px';
        let done = false;
        const end = () => { if (done) return; done = true; box.remove(); lab.remove(); global.removeEventListener('pointerdown', end, true); global.removeEventListener('keydown', end, true); clearTimeout(tm); };
        const tm = setTimeout(end, 6500);
        setTimeout(() => { global.addEventListener('pointerdown', end, true); global.addEventListener('keydown', end, true); }, 250);
        spotEnd = end;
    }
    function showMe(it) {
        closeWin(true);
        setTimeout(() => {
            if (it.tab && isEditor()) { const b = doc.querySelector('#editor-sidebar-tabs button[data-tab="' + it.tab + '"]'); if (b && !b.classList.contains('active')) b.click(); }
            setTimeout(() => {
                const el = resolveEl(it.sel);
                if (!el) { toast('„' + (it.label || it.t || 'Element') + '“ ist auf dieser Seite gerade nicht sichtbar' + (isEditor() ? ' – es gehört zur SmartHome-Ansicht.' : ' – es gehört zum Editor.')); return; }
                try { el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'auto' }); } catch (e) { /* ignore */ }
                setTimeout(() => spot(el, it.label || it.t), 120);
            }, 90);
        }, 200);
    }

    // ------------------------------------------------------------------
    // Bausteine der Oberfläche
    // ------------------------------------------------------------------
    const chapterById = id => CHAPTERS.find(c => c.id === id);
    function showBtn(it, cls) {
        const ok = !!(resolveEl(it.sel) || (it.tab && isEditor()));
        return h('button', { type: 'button', class: 'hlp-btn small' + (ok ? '' : ' dim') + (cls ? ' ' + cls : ''), title: ok ? 'Auf dem Bildschirm hervorheben' : 'Gerade nicht sichtbar (gehört zur anderen Seite oder ist verdeckt)', onclick: () => showMe(it) }, '◎ ' + (it.label || 'Zeigen'));
    }
    function chapLink(id, label) {
        const ch = chapterById(id);
        return ch ? h('button', { type: 'button', class: 'hlp-link', onclick: () => gotoChapter(id) }, label || (ch.title + ' →')) : null;
    }
    function renderLegend(items, mark) {
        return h('div', { class: 'hlp-legend' }, items.map(it => h('div', { class: 'hlp-leg' },
            h('div', { class: 'hlp-leg-k', 'aria-hidden': 'true' }, it.k || '•'),
            h('div', { class: 'hlp-leg-b' }, h('div', { class: 'hlp-leg-t' }, fmt(it.t, mark)), h('div', { class: 'hlp-leg-d' }, fmt(it.d, mark), it.chapter ? chapLink(it.chapter, 'Kapitel →') : null)),
            it.sel ? showBtn(it) : null)));
    }
    function renderBlock(b, mark) {
        if (b.p) return h('p', { class: 'hlp-p' }, fmt(b.p, mark));
        if (b.h) return h('h4', { class: 'hlp-h' }, fmt(b.h, mark));
        if (b.ul) return h('ul', { class: 'hlp-ul' }, b.ul.map(x => h('li', null, fmt(x, mark))));
        if (b.ol) return h('ol', { class: 'hlp-ol' }, b.ol.map(x => h('li', null, fmt(x, mark))));
        if (b.tip) return h('div', { class: 'hlp-note tip' }, h('span', { class: 'hlp-note-i', 'aria-hidden': 'true' }, '💡'), h('div', null, fmt(b.tip, mark)));
        if (b.warn) return h('div', { class: 'hlp-note warn' }, h('span', { class: 'hlp-note-i', 'aria-hidden': 'true' }, '⚠️'), h('div', null, fmt(b.warn, mark)));
        if (b.legend) return renderLegend(b.legend, mark);
        if (b.show) return h('div', { class: 'hlp-showrow' }, b.show.map(s => showBtn(s)));
        if (b.table) return h('div', { class: 'hlp-tablewrap' }, h('table', { class: 'hlp-table' },
            h('thead', null, h('tr', null, b.table.head.map(x => h('th', null, fmt(x, mark))))),
            h('tbody', null, b.table.rows.map(r => h('tr', null, r.map((x, i) => h(i === 0 && b.table.head[0] ? 'th' : 'td', { scope: i === 0 && b.table.head[0] ? 'row' : null }, fmt(x, mark))))))));
        return null;
    }
    const appTag = a => a === 'view' ? 'Ansicht' : (a === 'editor' ? 'Editor' : 'Allgemein');

    // ------------------------------------------------------------------
    // Reiter: Diese Seite
    // ------------------------------------------------------------------
    function buildPage() {
        const c = context(), ed = c.app === 'editor';
        const chip = (l, v) => v ? h('span', { class: 'hlp-chip' }, h('span', { class: 'l' }, l), h('b', null, v)) : null;
        const hero = h('section', { class: 'hlp-card hero' },
            h('div', { class: 'hlp-hero-t' }, ed ? 'Du bist im Editor' : 'Du bist in der SmartHome-Ansicht'),
            h('div', { class: 'hlp-hero-s' }, ed ? 'Hier zeichnest und richtest du dein Zuhause ein. Jede Änderung wird sofort gespeichert.' : 'Hier siehst und bedienst du dein Zuhause. Gezeichnet wird im Editor.'),
            h('div', { class: 'hlp-chips' }, chip('Projekt', c.project), chip('Etage', c.floor && c.floor !== 'Etage' ? c.floor : null), chip('Raum', c.room && c.room !== 'Raum' ? c.room : null),
                ed ? chip('Reiter', c.tabName) : null, ed && c.floorMode ? chip('Modus', 'Etagenansicht') : null, ed && c.reorder ? chip('Modus', 'Sortieren') : null, ed && c.designer ? chip('Modus', 'Designer') : null,
                ed && c.selName ? chip('Auswahl', c.selName) : null, chip('3D', c.tilt ? 'an' : 'aus'), chip('Drehung', c.rot ? c.rot + '°' : '0°'),
                c.stats ? chip('Inhalt', c.stats.floors + ' Etagen · ' + c.stats.rooms + ' Räume · ' + c.stats.objects + ' Objekte') : null),
            h('div', { class: 'hlp-hero-a' }, chapLink(ed ? 'e-overview' : 'v-overview', 'Überblick lesen →'), chapLink('g-start', 'Erste Schritte →')));
        const tips = tipsFor(c).slice(0, 7);
        const tipsCard = h('section', { class: 'hlp-card' }, h('h3', { class: 'hlp-h3' }, 'Jetzt wichtig'),
            tips.length ? h('div', { class: 'hlp-tips' }, tips.map(x => h('div', { class: 'hlp-tipcard' }, h('div', { class: 'ic', 'aria-hidden': 'true' }, x.icon), h('div', { class: 'tx' }, fmt(x.text), x.chapter ? chapLink(x.chapter, 'Mehr →') : null)))) : h('p', { class: 'hlp-p dim' }, 'Gerade gibt es nichts Besonderes zu beachten.'));
        let extra = null;
        if (ed) {
            const steps = progressFor(c), done = steps.filter(s => s[1]).length;
            extra = h('section', { class: 'hlp-card' }, h('h3', { class: 'hlp-h3' }, 'Dein Schnellstart', h('span', { class: 'hlp-count' }, done + ' / ' + steps.length)),
                h('div', { class: 'hlp-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(steps.length), 'aria-valuenow': String(done) }, h('i', { style: 'width:' + (done / steps.length * 100) + '%' })),
                h('ul', { class: 'hlp-steps' }, steps.map(s => h('li', { class: s[1] ? 'done' : '' }, h('span', { class: 'ck', 'aria-hidden': 'true' }, s[1] ? '✓' : '○'), h('span', null, s[0]), chapLink(s[2], '→')))));
        } else if (c.live) {
            const L = c.live, cells = [['Etagen', L.etagen], ['Räume', L.raeume], ['Türen', L.tueren], ['Fenster', L.fenster], ['Objekte', L.objekte], ['Smart-Container', L.smartContainer], ['Geräte an', L.geraeteAn], ['Fenster offen', L.fensterOffen]];
            extra = h('section', { class: 'hlp-card' }, h('h3', { class: 'hlp-h3' }, 'Dein Zuhause in Zahlen'), h('div', { class: 'hlp-stats' }, cells.map(x => h('div', { class: 'hlp-stat' }, h('b', null, String(x[1] === undefined ? '–' : x[1])), h('span', null, x[0])))));
        }
        const els = elementsFor(c).filter(x => resolveEl(x.sel) || x.tab);
        const elCard = h('section', { class: 'hlp-card' }, h('h3', { class: 'hlp-h3' }, 'Das ist auf dem Bildschirm', h('span', { class: 'hlp-count' }, 'Zeigen = hervorheben')), renderLegend(els));
        const pick = (ed ? CHAPTERS.filter(x => x.app !== 'view') : CHAPTERS.filter(x => x.app !== 'editor')).filter(x => x.id !== 'g-start' && x.id !== 'g-help');
        const more = h('section', { class: 'hlp-card' }, h('h3', { class: 'hlp-h3' }, 'Passende Kapitel'), h('div', { class: 'hlp-chapchips' }, pick.map(x => h('button', { type: 'button', class: 'hlp-chapchip', onclick: () => gotoChapter(x.id) }, h('span', { 'aria-hidden': 'true' }, x.icon), x.title))));
        return h('div', { class: 'hlp-pane hlp-page' }, h('div', { class: 'hlp-cols' }, h('div', { class: 'hlp-col' }, hero, tipsCard, extra), h('div', { class: 'hlp-col' }, elCard)), more);
    }

    // ------------------------------------------------------------------
    // Reiter: Handbuch (+ Suche)
    // ------------------------------------------------------------------
    function chapterParts(ch) {
        const out = [ch.title];
        ch.blocks.forEach(b => {
            ['p', 'h', 'tip', 'warn'].forEach(k => { if (b[k]) out.push(b[k]); });
            (b.ul || b.ol || []).forEach(x => out.push(x));
            if (b.table) { out.push(b.table.head.join(' ')); b.table.rows.forEach(r => r.forEach(x => out.push(x))); }
            (b.legend || []).forEach(l => { out.push(l.t); out.push(l.d); });
        });
        return out;
    }
    function searchChapters(q) {
        const run = lenient => {
            const cur = appNow(), res = [];
            CHAPTERS.forEach(ch => {
                let score = 0, snip = null;
                score += spansOf(plain(ch.title), q, lenient).length ? 10 : 0;
                score += spansOf(ch.kw || '', q, lenient).length ? 4 : 0;
                chapterParts(ch).forEach((p, idx) => { const t = plain(p), sp = spansOf(t, q, lenient); if (sp.length) { score += 1; if (idx > 0 && !snip) snip = { text: t, i: sp[0][0], n: sp[0][1] - sp[0][0] }; } });       // idx 0 = Titel: nicht doppelt als Auszug zeigen
                if (score > 0) res.push({ ch: ch, score: score + (ch.app === cur || ch.app === 'both' ? 3 : 0), snip: snip });
            });
            return res.sort((a, b) => b.score - a.score);
        };
        if (String(q).trim().length < 2) return [];
        const strict = run(false);
        return strict.length ? strict : run(true);
    }
    // Treffer öffnen: das Kapitel erscheint mit markiertem Suchwort; "← Zu den Treffern" führt zur Liste zurück
    function openHit(id) { ST.back = ST.query; ST.mark = ST.query; ST.query = ''; ST.chapter = id; ST.tab = 'manual'; render(); }
    function gotoChapter(id) { ST.chapter = id; ST.query = ''; const s = $('hlp-search'); if (s) s.value = ''; setTab('manual'); }
    function buildManual() {
        const cur = appNow(), pane = h('div', { class: 'hlp-pane hlp-manual' });
        if (ST.query.trim().length >= 2) {
            const res = searchChapters(ST.query);
            pane.appendChild(h('div', { class: 'hlp-results' },
                h('div', { class: 'hlp-res-head' }, h('b', null, res.length + (res.length === 1 ? ' Treffer' : ' Treffer')), ' für „' + ST.query.trim() + '“ ', h('button', { type: 'button', class: 'hlp-link', onclick: () => { ST.query = ''; $('hlp-search').value = ''; render(); } }, 'Suche beenden')),
                res.length ? res.map(r => h('button', { type: 'button', class: 'hlp-res', onclick: () => openHit(r.ch.id) },
                    h('span', { class: 'ic', 'aria-hidden': 'true' }, r.ch.icon), h('span', { class: 'tx' }, h('span', { class: 'tt' }, hl(r.ch.title, ST.query), h('em', null, appTag(r.ch.app))),
                        r.snip ? h('span', { class: 'sn' }, hl((r.snip.i > 50 ? '… ' : '') + r.snip.text.slice(Math.max(0, r.snip.i - 50), r.snip.i + r.snip.n + 100) + (r.snip.text.length > r.snip.i + r.snip.n + 100 ? ' …' : ''), ST.query)) : null))) :
                    h('p', { class: 'hlp-p dim' }, 'Nichts gefunden. Versuche einen kürzeren Begriff, z. B. „tür“, „3d“, „rolladen“ oder „export“.')));
            return pane;
        }
        const ch = chapterById(ST.chapter) || CHAPTERS.find(x => x.app === cur) || CHAPTERS[0];
        ST.chapter = ch.id;
        const item = x => h('button', { type: 'button', class: 'hlp-tocitem' + (x.id === ch.id ? ' active' : ''), 'aria-current': x.id === ch.id ? 'page' : null, onclick: () => { ST.chapter = x.id; ST.mark = ''; render(); } }, h('span', { 'aria-hidden': 'true' }, x.icon), h('span', null, x.title));
        const grp = (title, app) => ({ title: title, items: CHAPTERS.filter(x => x.app === app) });
        const own = grp(cur === 'view' ? 'SmartHome-Ansicht' : 'Editor', cur), gen = grp('Allgemein', 'both'), oth = grp(cur === 'view' ? 'Editor' : 'SmartHome-Ansicht', cur === 'view' ? 'editor' : 'view');
        const otherOpen = oth.items.some(x => x.id === ch.id) || ST.showOther;
        const toc = h('nav', { class: 'hlp-toc', 'aria-label': 'Kapitel' },
            [own, gen].map(g => h('div', { class: 'hlp-tocgroup' }, h('div', { class: 'hlp-tocgt' }, g.title), g.items.map(item))),
            h('details', { class: 'hlp-tocgroup other', open: otherOpen ? true : null, ontoggle: e => { ST.showOther = e.target.open; } }, h('summary', { class: 'hlp-tocgt' }, 'Auch lesen: ' + oth.title), oth.items.map(item)));
        const sel = h('select', { class: 'hlp-tocsel', 'aria-label': 'Kapitel wählen', onchange: e => { ST.chapter = e.target.value; ST.mark = ''; render(); } },
            [own, gen, oth].map(g => h('optgroup', { label: g.title }, g.items.map(x => h('option', { value: x.id, selected: x.id === ch.id ? true : null }, x.icon + ' ' + x.title)))));
        const idx = CHAPTERS.indexOf(ch), prev = CHAPTERS[idx - 1], next = CHAPTERS[idx + 1];
        const art = h('article', { class: 'hlp-article' }, ST.mark && ST.back ? h('button', { type: 'button', class: 'hlp-btn small hlp-backhits', onclick: () => { ST.query = ST.back; ST.mark = ''; render(); } }, '← Zu den Treffern für „' + ST.back + '“') : null, h('div', { class: 'hlp-art-tag' }, appTag(ch.app)), h('h2', { class: 'hlp-art-t' }, h('span', { 'aria-hidden': 'true' }, ch.icon), ch.title),
            ch.blocks.map(b => renderBlock(b, ST.mark)),
            h('div', { class: 'hlp-pn' }, prev ? h('button', { type: 'button', class: 'hlp-btn', onclick: () => { ST.chapter = prev.id; ST.mark = ''; render(); } }, '← ' + prev.title) : h('span'), next ? h('button', { type: 'button', class: 'hlp-btn', onclick: () => { ST.chapter = next.id; ST.mark = ''; render(); } }, next.title + ' →') : null));
        pane.appendChild(h('div', { class: 'hlp-mgrid' }, h('div', { class: 'hlp-tocwrap' }, sel, toc), art));
        return pane;
    }

    // ------------------------------------------------------------------
    // Reiter: Neuerungen
    // ------------------------------------------------------------------
    function buildNews() {
        return h('div', { class: 'hlp-pane hlp-news' }, RELEASES.map((r, i) => h('section', { class: 'hlp-card rel' },
            h('div', { class: 'hlp-rel-h' }, h('span', { class: 'hlp-rel-id' }, 'Release ' + r.id), i === 0 ? h('span', { class: 'hlp-pill ok' }, 'aktuell') : null, h('span', { class: 'hlp-rel-d' }, r.date)),
            h('div', { class: 'hlp-rel-t' }, r.title),
            h('ul', { class: 'hlp-rel-l' }, r.items.map(it => h('li', null, h('span', { class: 'hlp-tag ' + it[0] }, TYPE_LABEL[it[0]]), h('span', { class: 'hlp-area' }, it[1]), h('span', { class: 'hlp-rel-x' }, fmt(it[2]))))))));
    }

    // ------------------------------------------------------------------
    // Reiter: Version
    // ------------------------------------------------------------------
    const STATUS_ICON = { ok: '✓', newer: '↑', old: '⚠', missing: '✕', na: '–' };
    function buildVersion() {
        const vs = versions(), pr = vs.filter(v => v.status === 'old' || v.status === 'missing'), st = projectStats();
        const head = h('section', { class: 'hlp-card' }, h('div', { class: 'hlp-ver-big' }, RELEASE.name), h('div', { class: 'hlp-ver-sub' }, 'Hilfe-Modul ' + VERSION + ' · geladen ' + new Date(LOADED_AT).toLocaleTimeString('de-DE') + ' Uhr'),
            pr.length ? h('div', { class: 'hlp-note warn' }, h('span', { class: 'hlp-note-i', 'aria-hidden': 'true' }, '⚠️'), h('div', null, fmt('**' + pr.length + (pr.length === 1 ? ' Datei ist' : ' Dateien sind') + ' älter als erwartet oder fehlen.** Oft liefert der Server (z. B. GitHub Pages) nach einem Upload noch die alte Version. **Neueste Dateien erzwingen** holt sie am Cache vorbei. Hilft das nicht, erhöhe in `index.html` den Zähler hinter dem Dateinamen (z. B. `?v=2`).'))) :
                h('div', { class: 'hlp-note tip' }, h('span', { class: 'hlp-note-i', 'aria-hidden': 'true' }, '✅'), h('div', null, fmt('**Alle Dateien dieser Seite haben den erwarteten Stand.**'))));
        const sCell = {}, rows = vs.map(v => {
            const sv = h('td', { class: 'srv', 'data-id': v.id }, '–'); sCell[v.id] = sv;
            return h('tr', null, h('th', { scope: 'row' }, h('div', { class: 'fn' }, v.file), h('div', { class: 'ro' }, v.role)), h('td', null, String(v.expected)), h('td', { class: 'ld' }, v.loaded === null || v.loaded === undefined ? 'fehlt' : String(v.loaded)), sv,
                h('td', null, h('span', { class: 'hlp-pill ' + v.status }, STATUS_ICON[v.status] + ' ' + v.statusLabel)));
        });
        const msg = h('div', { class: 'hlp-ver-msg', role: 'status', 'aria-live': 'polite' });
        const btnSrv = h('button', { type: 'button', class: 'hlp-btn', onclick: async () => {
            msg.textContent = 'Prüfe Server …'; btnSrv.disabled = true;
            const r = await serverVersions(); ST.serverCache = r; btnSrv.disabled = false;
            let diff = 0, errs = 0;
            COMPONENTS.forEach(c => { const x = r[c.id], cell = sCell[c.id]; if (!x || !cell) return;
                if (x.state === 'ok') { cell.textContent = x.value === null || x.value === undefined ? '?' : x.value; if (x.value !== c.expected && c.applies()) { diff++; cell.classList.add('bad'); } else cell.classList.add('good'); }
                else if (x.state === 'err') { cell.textContent = x.text || 'Fehler'; errs++; } else cell.textContent = '–'; });
            msg.textContent = errs && !Object.keys(r).some(k => r[k].state === 'ok') ? 'Der Server lässt sich von hier aus nicht abfragen (z. B. beim Öffnen als lokale Datei).' : (diff ? 'Der Server liefert bei ' + diff + (diff === 1 ? ' Datei' : ' Dateien') + ' einen anderen Stand als erwartet – bitte kurz warten oder neu hochladen.' : 'Der Server liefert für alle Dateien den erwarteten Stand.' + (pr.length ? ' Dein Browser hat noch alte Dateien: „Neueste Dateien erzwingen“ drücken.' : ''));
        } }, 'Server prüfen');
        const btnForce = h('button', { type: 'button', class: 'hlp-btn primary', onclick: async () => { msg.textContent = 'Hole neueste Dateien …'; btnForce.disabled = true; await forceFreshReload((n, t) => { msg.textContent = 'Hole neueste Dateien … ' + n + ' / ' + t; }); } }, 'Neueste Dateien erzwingen');
        const btnCopy = h('button', { type: 'button', class: 'hlp-btn', onclick: async () => { const ok = await copyText(diagnose()); msg.textContent = ok ? 'Diagnose in die Zwischenablage kopiert.' : 'Kopieren nicht möglich – markiere den Text im Feld unten.'; if (!ok) { ta.hidden = false; ta.value = diagnose(); ta.select(); } } }, 'Diagnose kopieren');
        const ta = h('textarea', { class: 'hlp-diag', hidden: true, readonly: true, rows: '8', 'aria-label': 'Diagnose' });
        const files = h('section', { class: 'hlp-card' }, h('h3', { class: 'hlp-h3' }, 'Dateien'), h('div', { class: 'hlp-tablewrap' }, h('table', { class: 'hlp-table ver' }, h('thead', null, h('tr', null, ['Datei', 'Erwartet', 'Geladen', 'Server', 'Status'].map(x => h('th', null, x)))), h('tbody', null, rows))),
            h('div', { class: 'hlp-btnrow' }, btnSrv, btnForce, btnCopy), msg, ta);
        const kv = rows2 => h('dl', { class: 'hlp-kv' }, rows2.map(r => [h('dt', null, r[0]), h('dd', null, r[1])]));
        const dev = h('section', { class: 'hlp-card' }, h('h3', { class: 'hlp-h3' }, 'Dein Gerät'), kv(deviceInfo()));
        const dat = h('section', { class: 'hlp-card' }, h('h3', { class: 'hlp-h3' }, 'Deine Daten'), st ? kv([
            ['Projekt', st.name], ['Inhalt', st.floors + ' Etagen · ' + st.rooms + ' Räume (' + st.closedRooms + ' geschlossen) · ' + st.doors + ' Türen · ' + st.windows + ' Fenster · ' + st.objects + ' Objekte'],
            ['Letzte Änderung', st.modified ? new Date(st.modified).toLocaleString('de-DE') : '–'], ['Projektgröße', kb(st.bytes)], ['Speicher belegt', kb(storageUsage()) + ' (der Browser erlaubt meist rund 5 MB)']]) : h('p', { class: 'hlp-p dim' }, 'Auf diesem Gerät ist noch kein Projekt gespeichert.'),
            h('p', { class: 'hlp-p dim small' }, 'Die Daten liegen nur in diesem Browser. Sichern: Editor → rechte Seitenleiste → „Allgemeine Optionen“ → JSON exportieren.'));
        const log = h('section', { class: 'hlp-card' }, h('h3', { class: 'hlp-h3' }, 'Letzte Meldungen'), LOG.length ? h('ul', { class: 'hlp-log' }, LOG.slice().reverse().map(m => h('li', null, h('time', null, new Date(m.t).toLocaleTimeString('de-DE')), h('b', null, m.kind), ' ' + m.msg))) : h('p', { class: 'hlp-p dim' }, 'Keine Fehlermeldungen seit dem Laden der Seite.'));
        return h('div', { class: 'hlp-pane hlp-version' }, head, files, h('div', { class: 'hlp-cols' }, h('div', { class: 'hlp-col' }, dev, log), h('div', { class: 'hlp-col' }, dat)));
    }

    // ------------------------------------------------------------------
    // Fenster
    // ------------------------------------------------------------------
    function setTab(t) { ST.tab = t; if (t !== 'manual') { ST.mark = ''; } render(); }
    function paneFor(t) { return t === 'page' ? buildPage() : (t === 'manual' ? buildManual() : (t === 'news' ? buildNews() : buildVersion())); }
    function renderStatus() {
        const pr = problems(), pill = $('hlp-status');
        if (!pill) return;
        pill.className = 'hlp-pill ' + (pr.length ? 'old' : 'ok'); pill.textContent = pr.length ? '⚠ ' + pr.length + (pr.length === 1 ? ' Datei prüfen' : ' Dateien prüfen') : '✓ alles aktuell';
        pill.title = pr.length ? 'Zum Reiter „Version“' : 'Alle Dateien haben den erwarteten Stand';
    }
    function render() {
        if (!ST.root) return;
        const body = $('hlp-body'); if (!body) return;
        body.replaceChildren(paneFor(ST.tab));
        ST.root.querySelectorAll('.hlp-tab').forEach(b => { const on = b.getAttribute('data-tab') === ST.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
        body.scrollTop = 0;
        const art = body.querySelector('.hlp-article'); if (art && ST.mark) { const m = art.querySelector('mark'); if (m && m.scrollIntoView) m.scrollIntoView({ block: 'center' }); }
        renderStatus();
        refreshBadges();
    }
    function build() {
        const ed = isEditor();
        const searchEl = h('input', { id: 'hlp-search', class: 'hlp-search', type: 'search', placeholder: 'Handbuch durchsuchen …  ( / )', 'aria-label': 'Handbuch durchsuchen', autocomplete: 'off', spellcheck: 'false',
            oninput: e => { ST.query = e.target.value; if (ST.query.trim().length >= 2) { ST.tab = 'manual'; ST.mark = ''; } clearTimeout(build.t); build.t = setTimeout(render, 110); },
            });
        const win = h('div', { class: 'hlp-win', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'hlp-title' },
            h('header', { class: 'hlp-head' },
                h('div', { class: 'hlp-logo', 'aria-hidden': 'true' }, '?'),
                h('div', { class: 'hlp-titles' }, h('div', { id: 'hlp-title', class: 'hlp-title' }, 'Hilfe & Version'), h('div', { class: 'hlp-sub' }, (ed ? 'Editor' : 'SmartHome-Ansicht') + ' · ' + RELEASE.name)),
                h('button', { type: 'button', class: 'hlp-x', 'aria-label': 'Schließen', onclick: () => closeWin() }, '✕'),
                h('button', { type: 'button', id: 'hlp-status', class: 'hlp-pill ok', onclick: () => setTab('version') }, '✓'),
                searchEl),
            h('nav', { class: 'hlp-tabs', role: 'tablist', 'aria-label': 'Bereiche' }, TABS.map(t => h('button', { type: 'button', class: 'hlp-tab', role: 'tab', 'data-tab': t[0], onclick: () => { ST.query = ''; searchEl.value = ''; setTab(t[0]); } }, t[1]))),
            h('div', { id: 'hlp-body', class: 'hlp-body', tabindex: '-1' }),
            h('footer', { class: 'hlp-foot' }, h('span', null, h('kbd', { class: 'hlp-kbd' }, 'F1'), ' öffnet · ', h('kbd', { class: 'hlp-kbd' }, 'Esc'), ' schließt · ', h('kbd', { class: 'hlp-kbd' }, '/'), ' sucht'), h('span', { class: 'hlp-foot-r' }, RELEASE.name + ' · Hilfe ' + VERSION)));
        const root = h('div', { id: 'hlp-root', class: 'hlp-overlay ' + (ed ? 'ed' : 'vw'), onmousedown: e => { if (e.target === root) closeWin(); } }, win);
        return root;
    }
    function openWin(tab) {
        if (ST.open) { if (tab) { ST.query = ''; setTab(tab); } return; }
        clearSpot();
        ST.prevFocus = doc.activeElement;
        if (ST.root) ST.root.remove();
        ST.root = build();
        doc.body.appendChild(ST.root);
        ST.open = true;
        ST.tab = tab || 'page'; ST.query = ''; ST.mark = ''; ST.chapter = ST.chapter || null;
        if (tab === 'page' || !tab) ST.chapter = null;
        render();
        requestAnimationFrame(() => { ST.root.classList.add('in'); const f = ST.root.querySelector('.hlp-tab.on'); if (f) f.focus({ preventScroll: true }); });
    }
    function closeWin(silent) {
        if (!ST.open || !ST.root) return;
        ST.open = false;
        const root = ST.root; ST.root = null;
        root.classList.remove('in');
        setTimeout(() => root.remove(), silent ? 0 : 140);
        if (silent) root.remove();
        const pf = ST.prevFocus; ST.prevFocus = null;
        if (!silent && pf && doc.contains(pf) && pf.focus) { try { pf.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }
    function isTyping(t) { return !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable); }
    function onKey(e) {
        const typing = isTyping(e.target);
        if (!ST.open) {
            if (e.key === 'F1' || (e.key === '?' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey)) { e.preventDefault(); e.stopPropagation(); openWin(); }
            return;
        }
        e.stopPropagation();                                                        // Editor-Tastenkürzel (Strg+Z …) ruhen, solange die Hilfe offen ist
        if (e.key === 'Escape') { e.preventDefault(); const s = $('hlp-search'); if (s && s.value && doc.activeElement === s) { s.value = ''; ST.query = ''; render(); } else closeWin(); return; }
        if (e.key === 'Enter' && e.target && e.target.id === 'hlp-search') {                      // (das Suchfeld bekommt die Taste wegen stopPropagation nicht selbst)
            e.preventDefault(); const r = searchChapters(ST.query)[0]; if (r) openHit(r.ch.id); return;
        }
        if (e.key === 'F1' || (e.key === '?' && !typing)) { e.preventDefault(); closeWin(); return; }
        if (e.key === '/' && !typing) { e.preventDefault(); const s = $('hlp-search'); if (s) s.focus(); return; }
        if (e.key === 'Tab' && ST.root) {                                           // Fokus im Fenster halten
            const f = Array.prototype.filter.call(ST.root.querySelectorAll('button:not([disabled]),input,select,textarea:not([hidden]),summary,[tabindex="0"]'), x => visible(x) && x.tabIndex >= 0);
            if (!f.length) return;
            const first = f[0], last = f[f.length - 1];
            if (e.shiftKey && (doc.activeElement === first || !ST.root.contains(doc.activeElement))) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && (doc.activeElement === last || !ST.root.contains(doc.activeElement))) { e.preventDefault(); first.focus(); }
        }
    }
    global.addEventListener('keydown', onKey, true);

    // ------------------------------------------------------------------
    // Stile
    // ------------------------------------------------------------------
    function injectStyles() {
        if ($('hlp-style')) return;
        const css = [
            /* ---------- Fenster ---------- */
            '.hlp-overlay{position:fixed;inset:0;z-index:2147483200;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.62);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);opacity:0;transition:opacity .14s ease;padding:16px;box-sizing:border-box;--read:"Segoe UI",Roboto,Arial,sans-serif}',
            '.hlp-overlay.in{opacity:1}',
            '.hlp-overlay.ed,.hlp-spot.ed,.hlp-spot-label.ed{--bg:#0c0707;--bg2:#150a0a;--card:rgba(48,0,0,.34);--line:rgba(255,0,0,.28);--line2:rgba(255,255,255,.10);--acc:#ff5a5a;--txt:#eee;--dim:#b8a4a4;--btn:rgba(60,0,0,.5);--font:"Consolas","Courier New",monospace}',
            '.hlp-overlay.vw,.hlp-spot.vw,.hlp-spot-label.vw{--bg:#15120f;--bg2:#1d1914;--card:rgba(255,255,255,.055);--line:rgba(255,255,255,.15);--line2:rgba(255,255,255,.09);--acc:#ffb86c;--txt:#f3f0ec;--dim:#b4aca2;--btn:rgba(255,255,255,.10);--font:"Segoe UI",Roboto,Arial,sans-serif}',
            '.hlp-win{display:flex;flex-direction:column;width:min(1020px,100%);height:min(780px,100%);background:var(--bg);color:var(--txt);font-family:var(--font);font-size:14px;line-height:1.5;border:1px solid var(--line);border-radius:14px;box-shadow:0 24px 80px rgba(0,0,0,.75),0 0 40px rgba(0,0,0,.4);overflow:hidden;transform:translateY(8px) scale(.985);transition:transform .16s ease}',
            '.hlp-overlay.in .hlp-win{transform:none}',
            '.hlp-win *{box-sizing:border-box}',
            '.hlp-head{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);background:linear-gradient(180deg,var(--bg2),var(--bg));flex:none}',
            '.hlp-logo{flex:none;width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:700 20px var(--font);color:var(--acc);border:2px solid var(--acc);box-shadow:0 0 14px color-mix(in srgb,var(--acc) 45%,transparent)}',
            '.hlp-titles{min-width:0;flex:1 1 auto}',
            '.hlp-title{font:700 17px var(--font);letter-spacing:.2px}',
            '.hlp-sub{font-size:12px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.hlp-search{flex:0 1 300px;min-width:0;font:13px var(--font);color:var(--txt);background:rgba(255,255,255,.07);border:1px solid var(--line);border-radius:999px;padding:9px 14px;outline:none}',
            '.hlp-search:focus{border-color:var(--acc);box-shadow:0 0 0 2px color-mix(in srgb,var(--acc) 30%,transparent)}',
            '.hlp-x{order:10;flex:none;width:38px;height:38px;border-radius:50%;border:1px solid var(--line);background:var(--btn);color:var(--txt);font-size:16px;cursor:pointer}',
            '.hlp-x:hover{background:var(--acc);color:#1a0b0b}',
            '.hlp-tabs{display:flex;gap:2px;padding:0 12px;border-bottom:1px solid var(--line2);overflow-x:auto;scrollbar-width:none;flex:none}',
            '.hlp-tab{font:600 14px var(--font);color:var(--dim);background:none;border:0;border-bottom:3px solid transparent;padding:12px 16px;cursor:pointer;white-space:nowrap}',
            '.hlp-tab:hover{color:var(--txt)}.hlp-tab.on{color:var(--acc);border-bottom-color:var(--acc)}',
            '.hlp-body{flex:1 1 auto;min-height:0;overflow:auto;padding:18px 20px 26px;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;font-family:var(--read);outline:none}',
            '.hlp-foot{flex:none;display:flex;justify-content:space-between;gap:12px;padding:8px 16px;border-top:1px solid var(--line2);font-size:12px;color:var(--dim);background:var(--bg2)}',
            '.hlp-kbd{font:12px var(--font);padding:1px 6px;border-radius:5px;border:1px solid var(--line);border-bottom-width:2px;background:rgba(255,255,255,.07);white-space:nowrap}',
            /* ---------- Bausteine ---------- */
            '.hlp-card{background:var(--card);border:1px solid var(--line2);border-radius:12px;padding:14px 16px;margin-bottom:14px}',
            '.hlp-h3{margin:0 0 10px;font:700 14px var(--font);letter-spacing:.3px;color:var(--acc);display:flex;align-items:center;justify-content:space-between;gap:10px}',
            '.hlp-count{font:400 12px var(--font);color:var(--dim)}',
            '.hlp-cols{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start}',
            '.hlp-p{margin:0 0 10px}.hlp-p.dim,.dim{color:var(--dim)}.hlp-p.small{font-size:12px}',
            '.hlp-h{margin:18px 0 8px;font:700 15px var(--font);color:var(--acc)}',
            '.hlp-ul,.hlp-ol{margin:0 0 12px;padding-left:22px}.hlp-ul li,.hlp-ol li{margin:5px 0}',
            '.hlp-body code{font:12.5px var(--font);background:rgba(255,255,255,.08);border-radius:4px;padding:1px 5px}',
            '.hlp-body mark{background:var(--acc);color:#1a0b0b;border-radius:3px;padding:0 2px}',
            '.hlp-btn{font:13px var(--font);color:var(--txt);background:var(--btn);border:1px solid var(--line);border-radius:8px;padding:8px 14px;cursor:pointer;-webkit-tap-highlight-color:transparent}',
            '.hlp-btn:hover{border-color:var(--acc)}.hlp-btn:disabled{opacity:.5;cursor:default}',
            '.hlp-btn.primary{background:var(--acc);color:#1a0b0b;border-color:var(--acc);font-weight:700}',
            '.hlp-btn.small{padding:5px 10px;font-size:12px;white-space:nowrap}.hlp-btn.dim{opacity:.55}',
            '.hlp-link{background:none;border:0;color:var(--acc);cursor:pointer;font:inherit;padding:2px 0;margin-left:8px}.hlp-link:hover{text-decoration:underline}',
            '.hlp-showrow,.hlp-btnrow{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}',
            '.hlp-note{display:flex;gap:10px;padding:10px 12px;border-radius:10px;border:1px solid var(--line2);margin:12px 0;background:rgba(255,255,255,.04)}',
            '.hlp-note.tip{border-left:3px solid #46d28a}.hlp-note.warn{border-left:3px solid #ffb347;background:rgba(255,179,71,.07)}.hlp-note-i{flex:none}',
            '.hlp-tablewrap{overflow-x:auto;margin:8px 0 14px}',
            '.hlp-table{width:100%;border-collapse:collapse;font-size:13px}.hlp-table th,.hlp-table td{text-align:left;vertical-align:top;padding:8px 10px;border-bottom:1px solid var(--line2)}',
            '.hlp-table thead th{color:var(--dim);font:600 11px var(--font);text-transform:uppercase;letter-spacing:.6px}.hlp-table tbody th{font-weight:600}',
            '.hlp-table .fn{font:600 13px var(--font)}.hlp-table .ro{font-size:11px;color:var(--dim);font-weight:400}.hlp-table td.srv.good{color:#46d28a}.hlp-table td.srv.bad{color:#ffb347}',
            '.hlp-pill{display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:999px;font:12px var(--font);border:1px solid transparent;white-space:nowrap;background:none;color:var(--dim)}',
            'button.hlp-pill{cursor:pointer}',
            '.hlp-pill.ok{color:#46d28a;background:rgba(70,210,138,.12);border-color:rgba(70,210,138,.35)}.hlp-pill.newer{color:#6db3ff;background:rgba(109,179,255,.12);border-color:rgba(109,179,255,.35)}',
            '.hlp-pill.old{color:#ffb347;background:rgba(255,179,71,.12);border-color:rgba(255,179,71,.4)}.hlp-pill.missing{color:#ff6b6b;background:rgba(255,107,107,.12);border-color:rgba(255,107,107,.4)}',
            '.hlp-pill.na{color:var(--dim);border-color:var(--line2)}',
            /* ---------- Diese Seite ---------- */
            '.hero{background:linear-gradient(135deg,color-mix(in srgb,var(--acc) 14%,transparent),transparent 70%),var(--card)}',
            '.hlp-hero-t{font:700 20px var(--font)}.hlp-hero-s{color:var(--dim);margin:2px 0 10px}.hlp-hero-a{margin-top:8px}.hlp-hero-a .hlp-link:first-child{margin-left:0}',
            '.hlp-chips{display:flex;flex-wrap:wrap;gap:6px}.hlp-chip{display:inline-flex;gap:6px;align-items:baseline;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,.07);border:1px solid var(--line2);font-size:12px}.hlp-chip .l{color:var(--dim)}',
            '.hlp-tips{display:flex;flex-direction:column;gap:2px}.hlp-tipcard{display:flex;gap:12px;padding:10px 0;border-top:1px solid var(--line2)}.hlp-tipcard:first-child{border-top:0;padding-top:0}.hlp-tipcard .ic{flex:none;width:30px;font-size:20px;text-align:center}.hlp-tipcard .tx{min-width:0}',
            '.hlp-bar{height:8px;border-radius:999px;background:rgba(255,255,255,.1);overflow:hidden;margin-bottom:10px}.hlp-bar i{display:block;height:100%;background:var(--acc);border-radius:999px;transition:width .3s}',
            '.hlp-steps{list-style:none;margin:0;padding:0}.hlp-steps li{display:flex;gap:10px;align-items:baseline;padding:6px 0}.hlp-steps .ck{flex:none;width:20px;text-align:center;color:var(--dim)}.hlp-steps li.done{color:var(--dim)}.hlp-steps li.done .ck{color:#46d28a;font-weight:700}',
            '.hlp-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.hlp-stat{text-align:center;padding:8px 4px;border-radius:10px;background:rgba(255,255,255,.05)}.hlp-stat b{display:block;font:700 20px var(--font)}.hlp-stat span{font-size:11px;color:var(--dim)}',
            '.hlp-legend{display:flex;flex-direction:column}.hlp-leg{display:grid;grid-template-columns:34px 1fr auto;gap:10px;align-items:start;padding:10px 0;border-top:1px solid var(--line2)}.hlp-legend .hlp-leg:first-child{border-top:0}',
            '.hlp-leg-k{width:32px;height:32px;border-radius:8px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.07);font-size:17px}.hlp-leg-t{font-weight:600}.hlp-leg-d{font-size:13px;color:var(--dim)}',
            '.hlp-chapchips{display:flex;flex-wrap:wrap;gap:8px}.hlp-chapchip{display:inline-flex;gap:8px;align-items:center;font:13px var(--font);color:var(--txt);background:var(--btn);border:1px solid var(--line2);border-radius:999px;padding:7px 14px;cursor:pointer}.hlp-chapchip:hover{border-color:var(--acc)}',
            /* ---------- Handbuch ---------- */
            '.hlp-mgrid{display:grid;grid-template-columns:250px minmax(0,1fr);gap:22px;align-items:start}',
            '.hlp-tocwrap{position:sticky;top:0;max-height:calc(100vh - 230px);overflow:auto}.hlp-tocsel{display:none;width:100%;font:14px var(--font);color:var(--txt);background:var(--btn);border:1px solid var(--line);border-radius:8px;padding:10px}',
            '.hlp-tocgroup{margin-bottom:12px}.hlp-tocgt{font:700 11px var(--font);letter-spacing:.8px;text-transform:uppercase;color:var(--dim);padding:4px 8px;cursor:default}details>.hlp-tocgt{cursor:pointer}',
            '.hlp-tocitem{display:flex;gap:10px;align-items:baseline;width:100%;text-align:left;font:13px var(--font);color:var(--txt);background:none;border:0;border-left:3px solid transparent;padding:7px 8px;cursor:pointer;border-radius:0 8px 8px 0}',
            '.hlp-tocitem:hover{background:rgba(255,255,255,.06)}.hlp-tocitem.active{background:color-mix(in srgb,var(--acc) 16%,transparent);border-left-color:var(--acc);color:#fff}',
            '.hlp-backhits{display:block;margin-bottom:10px}.hlp-art-tag{display:inline-block;font:700 11px var(--font);letter-spacing:.8px;text-transform:uppercase;color:var(--acc);border:1px solid var(--line);border-radius:999px;padding:2px 10px}',
            '.hlp-art-t{display:flex;gap:12px;align-items:center;margin:8px 0 14px;font:700 24px var(--font)}.hlp-article{min-width:0;max-width:760px}',
            '.hlp-pn{display:flex;justify-content:space-between;gap:10px;margin-top:26px;padding-top:14px;border-top:1px solid var(--line2);flex-wrap:wrap}',
            '.hlp-results{max-width:820px}.hlp-res-head{margin-bottom:12px;color:var(--dim)}.hlp-res-head b{color:var(--txt)}',
            '.hlp-res{display:flex;gap:12px;width:100%;text-align:left;font:inherit;color:var(--txt);background:var(--card);border:1px solid var(--line2);border-radius:10px;padding:10px 14px;margin-bottom:8px;cursor:pointer}',
            '.hlp-res:hover{border-color:var(--acc)}.hlp-res .ic{flex:none;font-size:20px}.hlp-res .tx{min-width:0;display:flex;flex-direction:column;gap:2px}.hlp-res .tt{font-weight:600}.hlp-res .tt em{font:700 10px var(--font);letter-spacing:.8px;text-transform:uppercase;color:var(--dim);margin-left:10px;font-style:normal}.hlp-res .sn{font-size:13px;color:var(--dim)}',
            /* ---------- Neuerungen / Version ---------- */
            '.hlp-rel-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.hlp-rel-id{font:700 16px var(--font);color:var(--acc)}.hlp-rel-d{margin-left:auto;color:var(--dim);font-size:12px}.hlp-rel-t{font-weight:600;margin:4px 0 8px}',
            '.hlp-rel-l{list-style:none;margin:0;padding:0}.hlp-rel-l li{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap;padding:7px 0;border-top:1px solid var(--line2)}.hlp-rel-x{flex:1 1 320px;min-width:0}',
            '.hlp-tag{font:700 10px var(--font);letter-spacing:.6px;text-transform:uppercase;padding:2px 8px;border-radius:999px}.hlp-tag.new{background:rgba(70,210,138,.15);color:#46d28a}.hlp-tag.imp{background:rgba(109,179,255,.15);color:#6db3ff}.hlp-tag.fix{background:rgba(255,179,71,.15);color:#ffb347}.hlp-area{font-size:11px;color:var(--dim);min-width:58px}',
            '.hlp-ver-big{font:700 28px var(--font);color:var(--acc)}.hlp-ver-sub{color:var(--dim);margin-bottom:6px}.hlp-ver-msg{min-height:20px;margin-top:6px;color:var(--dim);font-size:13px}',
            '.hlp-kv{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0}.hlp-kv dt{color:var(--dim)}.hlp-kv dd{margin:0;word-break:break-word}',
            '.hlp-log{list-style:none;margin:0;padding:0;font-size:12px}.hlp-log li{padding:5px 0;border-top:1px solid var(--line2);word-break:break-word}.hlp-log time{color:var(--dim);margin-right:8px}.hlp-log b{margin-right:6px}',
            '.hlp-diag{width:100%;margin-top:8px;font:12px/1.4 Consolas,monospace;color:var(--txt);background:rgba(0,0,0,.35);border:1px solid var(--line2);border-radius:8px;padding:8px}',
            /* ---------- Zeigen, Hinweis ---------- */
            '.hlp-spot{position:fixed;box-sizing:border-box;z-index:2147483300;pointer-events:none;border-radius:10px;border:3px solid var(--acc);box-shadow:0 0 0 100vmax rgba(0,0,0,.58),0 0 26px var(--acc);animation:hlp-pulse 1.1s ease-in-out infinite}',
            '@keyframes hlp-pulse{0%,100%{outline:2px solid transparent;outline-offset:2px}50%{outline:3px solid var(--acc);outline-offset:9px}}',
            '.hlp-spot-label{position:fixed;z-index:2147483301;max-width:min(320px,86vw);padding:8px 12px;border-radius:9px;background:var(--acc);color:#1a0b0b;font:700 13px/1.3 var(--font);pointer-events:none;box-shadow:0 8px 24px rgba(0,0,0,.5)}',
            '.hlp-toast{position:fixed;z-index:2147483301;left:50%;bottom:28px;transform:translateX(-50%);max-width:min(520px,90vw);padding:10px 16px;border-radius:10px;background:#222;color:#fff;border:1px solid rgba(255,255,255,.25);font:13px/1.4 "Segoe UI",Arial,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.6)}',
            /* ---------- Knöpfe: Ansicht ---------- */
            '#hlp-viewdock{position:absolute;z-index:36;left:0;bottom:12px;box-sizing:border-box;padding:0 8px;display:none}#hlp-viewdock.on{display:block}',
            '#hlp-btn-view{position:relative;width:100%;box-sizing:border-box;display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:8px 12px;margin:0;border-radius:9px;border:1px solid rgba(255,255,255,.24);background:rgba(255,255,255,.09);color:#fff;cursor:pointer;text-align:left;line-height:1.25;font-family:inherit;-webkit-tap-highlight-color:transparent;touch-action:manipulation}',
            '#hlp-btn-view:hover{background:rgba(255,255,255,.18);border-color:rgba(255,184,108,.6)}',
            '#hlp-btn-view b{font-weight:600;font-size:13px;white-space:nowrap}#hlp-btn-view small{font-size:11px;opacity:.7;white-space:nowrap}',
            '#hlp-viewdock.tight #hlp-btn-view{padding:7px 8px}#hlp-viewdock.tight #hlp-btn-view b{font-size:12px}#hlp-viewdock.tight #hlp-btn-view small{font-size:10px}',
            '.hlp-dot{position:absolute;top:-4px;right:-4px;width:11px;height:11px;border-radius:50%;background:#ffb347;border:2px solid #120d0a;box-shadow:0 0 6px #ffb347;display:none}.hlp-dot.on{display:block}',
            '#smarthome-root.hlp-fullh #sh-floor-list{padding-bottom:var(--hlp-dock,72px)!important;box-sizing:border-box}',
            'body.editor-mode #hlp-viewdock{display:none!important}',
            /* ---------- Knöpfe: Editor (feste Leiste unten in der rechten Seitenleiste) ---------- */
            '#editor-sidebar-dock{flex:none;display:flex;gap:6px;padding:8px;border-top:1px solid rgba(255,0,0,.28);background:rgba(0,0,0,.78);box-shadow:0 -6px 14px rgba(0,0,0,.4);position:relative;z-index:2}',
            '#editor-sidebar-dock .hlp-dockbtn{flex:1 1 0;min-width:0;position:relative;box-sizing:border-box;display:block;margin:0;padding:10px 4px;border-radius:6px;cursor:pointer;font-family:"Consolas","Courier New",monospace;font-size:12.5px;line-height:1.3;letter-spacing:.2px;white-space:nowrap;text-align:center;color:#ffdddd;text-shadow:0 0 6px rgba(255,0,0,.4);background:#1c0606;border:1px solid rgba(255,0,0,.25);transition:background .15s ease,border-color .15s ease;-webkit-tap-highlight-color:transparent;touch-action:manipulation}',
            '#editor-sidebar-dock .hlp-dockbtn:hover{background:#3a0909;border-color:rgba(255,60,60,.45);color:#fff}',
            '#editor-sidebar-dock .hlp-dockbtn.active{background:rgba(74,144,226,.35);border-color:#4a90e2;color:#fff;text-shadow:none}',
            '#editor-sidebar-dock .hlp-dot{top:-4px;right:-4px}',
            /* ---------- schmal / Touch ---------- */
            '@media (max-width:860px){.hlp-cols{grid-template-columns:1fr}.hlp-stats{grid-template-columns:repeat(2,1fr)}}',
            '@media (max-width:760px),(max-height:560px){.hlp-overlay{padding:0}.hlp-win{width:100%;height:100%;border-radius:0;border:0}.hlp-head{flex-wrap:wrap;padding:10px 12px}.hlp-titles{flex:1 1 120px}.hlp-x{order:2}#hlp-status{order:3}.hlp-search{order:9;flex:1 0 100%}.hlp-tab{padding:12px 12px}.hlp-body{padding:14px 14px 22px}',
            '.hlp-mgrid{grid-template-columns:1fr}.hlp-toc{display:none}.hlp-tocsel{display:block}.hlp-tocwrap{position:static;max-height:none;margin-bottom:6px}.hlp-art-t{font-size:20px}.hlp-foot{display:none}.hlp-leg{grid-template-columns:34px 1fr}.hlp-leg .hlp-btn{grid-column:2;justify-self:start}}',
            '@media (pointer:coarse){.hlp-btn,.hlp-tab,.hlp-chapchip,.hlp-res,.hlp-tocitem,.hlp-tocsel{min-height:44px}.hlp-x{width:44px;height:44px}button.hlp-pill{min-height:40px;padding:6px 14px}.hlp-btn.small{min-height:40px;padding:6px 12px}#hlp-btn-view{min-height:48px}#editor-sidebar-dock .hlp-dockbtn{min-height:44px}.hlp-search{min-height:44px;font-size:16px}}',
            '@media (prefers-reduced-motion:reduce){.hlp-overlay,.hlp-win{transition:none}.hlp-spot{animation:none}}'
        ].join('\n');
        const st = h('style', { id: 'hlp-style' }); st.textContent = css; doc.head.appendChild(st);
    }

    // ------------------------------------------------------------------
    // Knöpfe einbauen
    // ------------------------------------------------------------------
    function refreshBadges() {
        const pr = problems(), on = pr.length > 0;
        const tip = on ? 'Hilfe, Handbuch und Version (F1) – ' + pr.length + (pr.length === 1 ? ' Datei prüfen' : ' Dateien prüfen') : 'Hilfe, Handbuch und Version (F1)';
        ['hlp-btn-view', 'hlp-btn-editor'].forEach(id => { const b = $(id); if (!b) return; const d = b.querySelector('.hlp-dot'); if (d) d.classList.toggle('on', on); b.title = tip; });
    }
    function ensureViewDock() {
        const root = $('smarthome-root');
        if (!root) return;
        if (!$('hlp-viewdock')) {
            const btn = h('button', { type: 'button', id: 'hlp-btn-view', 'aria-haspopup': 'dialog', 'aria-label': 'Hilfe und Version', onclick: () => openWin() },
                h('b', null, 'Hilfe & Version'), h('small', null, RELEASE.name), h('i', { class: 'hlp-dot', 'aria-hidden': 'true' }));
            root.appendChild(h('div', { id: 'hlp-viewdock' }, btn));
        }
        placeViewDock();
    }
    // Der Knopf steht unten in der Spalte der linken Seitenleiste (gleiche Breite und Schrift); bei voller Höhe bekommt die Liste unten Luft.
    function placeViewDock() {
        const dock = $('hlp-viewdock'), root = $('smarthome-root'), fl = $('sh-floor-list');
        if (!dock || !root) return;
        const show = !isEditor() && visible(root) && !!fl && visible(fl);
        dock.classList.toggle('on', show);
        if (!show) return;
        const w = Math.max(110, fl.offsetWidth);
        dock.style.left = fl.offsetLeft + 'px'; dock.style.width = w + 'px';
        dock.style.fontFamily = global.getComputedStyle(fl).fontFamily;
        dock.classList.toggle('tight', w < 150);
        root.classList.toggle('hlp-fullh', fl.offsetHeight >= root.clientHeight - 8);
        root.style.setProperty('--hlp-dock', (dock.offsetHeight + 24) + 'px');
    }
    // Editor: Der vorhandene Knopf "Designer starten" zieht in eine feste Leiste unten in der rechten Seitenleiste um (seine Funktion bleibt),
    // daneben steht "Hilfe & Version".
    function ensureEditorDock() {
        const sb = $('editor-sidebar');
        if (!sb) return;
        let dock = $('editor-sidebar-dock');
        if (!dock) { dock = h('div', { id: 'editor-sidebar-dock' }); sb.appendChild(dock); }
        const des = $('btnDesignerStart');
        if (des && des.parentNode !== dock) { des.classList.add('hlp-dockbtn'); dock.insertBefore(des, dock.firstChild); }
        if (!$('hlp-btn-editor')) dock.appendChild(h('button', { type: 'button', id: 'hlp-btn-editor', class: 'hlp-dockbtn', 'aria-haspopup': 'dialog', 'aria-label': 'Hilfe und Version', onclick: () => openWin() }, 'Hilfe & Version', h('i', { class: 'hlp-dot', 'aria-hidden': 'true' })));
    }
    let booted = false;
    function boot() {
        try {
            injectStyles(); ensureViewDock(); ensureEditorDock(); refreshBadges();
            if (!booted) {
                booted = true;
                const re = () => { try { placeViewDock(); } catch (e) { /* ignore */ } };
                if (global.ResizeObserver) { const ro = new ResizeObserver(re); [$('smarthome-root'), $('sh-floor-list')].forEach(n => { if (n) ro.observe(n); }); }
                if (global.MutationObserver) new MutationObserver(re).observe(doc.body, { attributes: true, attributeFilter: ['class'] });
                global.addEventListener('resize', re);
            }
        } catch (e) { note('Hilfe', e.message || e); try { console.warn('[Hilfe]', e); } catch (x) { /* ignore */ } }
    }

    global.SmartHomeHelp = {
        version: VERSION, release: RELEASE, open: openWin, close: closeWin, context: context, versions: versions, diagnose: diagnose, search: searchChapters,
        chapters: CHAPTERS, releases: RELEASES, registerComponent: c => { COMPONENTS.push(c); refreshBadges(); }, refresh: boot,
        _state: ST, _serverVersions: serverVersions, _components: COMPONENTS
    };

    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
    global.addEventListener('load', () => { boot(); setTimeout(boot, 700); setTimeout(refreshBadges, 2500); });
})(window);
