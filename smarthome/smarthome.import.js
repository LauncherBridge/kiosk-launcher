/* ============================================================================
 * smarthome.import.js  –  Excel-Import für Befehle, Hersteller, Erkennungsregeln und Geräte (Zusatzmodul, Version 1.0)
 *
 * Einbindung: genau EINE Zeile in smarthome/index.html, NACH smarthome.shelly.js:
 *     <script src="smarthome.import.js"></script>
 *
 * Was es tut
 *   📊 Excel-Import (Verwaltungsfenster → Werkzeugleiste):
 *     1  Vorlage herunterladen (oder die aktuelle Bibliothek als Excel exportieren) und in Excel ausfüllen.
 *     2  Datei auswählen oder hineinziehen (.xlsx oder .csv). Jede Zeile wird geprüft: ✓ bereit · ⚠ Hinweis · ✗ Fehler · ⏭ übersprungen.
 *        Befehle lassen sich vor der Übernahme per Probelauf an einem echten Gerät ausprobieren.
 *     3  Übernehmen. Fehlerhafte Zeilen werden NICHT übernommen, alles andere schon. Mit „Rückgängig“ wird der alte Stand wiederhergestellt.
 *   Blätter der Datei: Hersteller · Sets · Befehle · Parameter · Variablen · Regeln · Bedingungen · Geräte (Reihenfolge und Vollständigkeit egal).
 *   Zeilen, deren ERSTE Zelle mit # beginnt, sind Kommentare und werden ignoriert (so sind die Beispiele der Vorlage gekennzeichnet).
 *   Ohne Bibliothek (Excel-Datei lesen und schreiben): keine externe Software – .xlsx wird direkt im Browser gelesen und geschrieben.
 *
 * Wirkung: Befehle/Sets/Hersteller/Regeln landen in der Befehlsbibliothek (localStorage "smarthome.commands", Teil von "JSON exportieren"),
 *          Geräte im Inventar ("smarthome.shelly"). Mitgelieferte Sets bleiben unverändert: Befehle zu einem mitgelieferten Set werden als
 *          Ergänzung bzw. Anpassung gespeichert. Passwörter und Tokens stehen nie in der Datei und werden nie gespeichert.
 *
 * API: SmartHomeImport.open() · buildTemplate() · exportLibrary(opts) · parseXlsx(buf) · parseCsv(text) · analyze(workbook) · commit(model) · undo()
 * ========================================================================== */
(function (global) {
    'use strict';
    if (global.SmartHomeImport) return;

    const VERSION = '1.0';
    const doc = global.document;
    const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
    const str = v => (v === null || v === undefined) ? '' : String(v);
    const safe = (fn, fb) => { try { const v = fn(); return v === undefined ? fb : v; } catch (e) { return fb; } };
    const CMD = () => global.SmartHomeCommands || null;
    const SHL = () => global.SmartHomeShelly || null;
    const enc = s => new TextEncoder().encode(s), dec = u => new TextDecoder('utf-8').decode(u);

    // ======================================================================
    // Schema: Blätter und Spalten
    // ======================================================================
    const col = (k, h, o) => Object.assign({ k: k, h: h, w: 18 }, o || {});
    const LISTS = {
        proto: ['http', 'https', 'mqtt'], auth: ['keine', 'digest', 'basic', 'query'], tls: ['prüfen', 'selbstsigniert'],
        cat: ['Steuern', 'Status lesen', 'Konfiguration', 'System & Wartung'], risk: ['Lesen', 'Ändert etwas', 'Vorsicht'], method: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], bodyType: ['JSON', 'Formular', 'Text'],
        fn: ['Einschalten', 'Ausschalten', 'Umschalten', 'Helligkeit setzen', 'Farbe setzen', 'Position setzen', 'Öffnen', 'Schließen', 'Stopp', 'Zustand lesen', 'Leistung lesen', 'Messwert lesen', 'Konfiguration', 'System', 'Sonstiges'],
        yn: ['nein', 'ja'], ptype: ['Zahl', 'Kanal', 'Ja/Nein', 'Auswahl', 'Text', 'Farbe'], scope: ['je Gerät', 'für alle Geräte', 'geheim'], mode: ['automatisch', 'Vorschlag'],
        field: ['Hersteller', 'Generation', 'Modellnummer', 'App-Name', 'Art', 'Kanal-Typ', 'Rechnername', 'Name'], op: ['ist', 'ist nicht', 'passt zu', 'passt nicht zu', 'ist mindestens', 'ist höchstens', 'hat', 'hat nicht']
    };
    const KINDS = () => safe(() => SHL()._kinds, [['schalter', '💡', 'Schalter / Relais'], ['steckdose', '🔌', 'Steckdosen'], ['dimmer', '🔆', 'Dimmer'], ['licht', '🌈', 'Lichter (Farbe / Weiß)'], ['rollladen', '🪟', 'Rollladen / Jalousie'], ['messgeraet', '📊', 'Messgeräte (PM, EM)'], ['sensor', '🌡️', 'Sensoren'], ['eingang', '🔘', 'Taster / Eingänge'], ['sonstiges', '❔', 'Sonstiges']]);
    const SHEETS = [
        { id: 'hersteller', name: 'Hersteller', icon: '🏷️', title: 'Hersteller', what: 'Marken wie „Shelly“ oder „Tasmota“. Gruppiert Sets und Geräte.', cols: [col('id', 'ID', { req: 1, syn: ['herstellerid'], w: 16 }), col('name', 'Name', { req: 1, w: 24 }), col('icon', 'Symbol', { w: 10 }), col('color', 'Farbe', { w: 12 }), col('url', 'Webseite', { w: 30 }), col('desc', 'Beschreibung', { w: 46 })] },
        { id: 'sets', name: 'Sets', icon: '🧰', title: 'Sets', what: 'Ein Set bündelt Befehle für eine Art von Geräten und sagt, WIE man sie anspricht (Protokoll, Port, Anmeldung).', cols: [col('id', 'Set-ID', { req: 1, syn: ['id'], w: 22 }), col('vendor', 'Hersteller-ID', { req: 1, syn: ['hersteller'], w: 16 }), col('name', 'Name', { req: 1, w: 28 }), col('proto', 'Protokoll', { list: 'proto', w: 12 }), col('port', 'Port', { w: 8 }), col('auth', 'Anmeldung', { list: 'auth', w: 12 }), col('tls', 'Zertifikat', { list: 'tls', w: 14 }), col('host', 'Adresse (Host)', { w: 22 }), col('desc', 'Beschreibung', { w: 40 }), col('src', 'Dokumentation', { w: 30 })] },
        { id: 'befehle', name: 'Befehle', icon: '⌘', title: 'Befehle', what: 'Was auf dem Gerät passieren soll. Die Adresse beginnt „ab der IP-Adresse“, z. B. /rpc/Switch.Set?id={ch}&on=true – bei MQTT steht hier das Thema.', cols: [col('set', 'Set-ID', { req: 1, w: 22 }), col('id', 'Befehl-ID', { req: 1, syn: ['id'], w: 14 }), col('name', 'Name', { req: 1, w: 28 }), col('cat', 'Kategorie', { list: 'cat', w: 16 }), col('risk', 'Risiko', { list: 'risk', w: 14 }), col('method', 'Methode', { list: 'method', w: 10 }), col('path', 'Adresse ab IP / Thema', { req: 1, syn: ['adresse', 'pfad', 'thema'], w: 44 }), col('body', 'Inhalt', { syn: ['body', 'nachricht'], w: 34 }), col('bodyType', 'Format', { list: 'bodyType', w: 11 }), col('fn', 'Funktion', { list: 'fn', w: 18 }), col('note', 'Hinweis', { w: 34 }), col('unv', 'Ungeprüft', { list: 'yn', w: 11 })] },
        { id: 'parameter', name: 'Parameter', icon: '🎚️', title: 'Parameter', what: 'Eingabefelder eines Befehls (Kanal, Helligkeit, Farbe …). Der Schlüssel taucht im Befehl als {schluessel} auf.', cols: [col('set', 'Set-ID', { req: 1, w: 22 }), col('cmd', 'Befehl-ID', { req: 1, w: 14 }), col('k', 'Schlüssel', { req: 1, syn: ['key'], w: 14 }), col('label', 'Bezeichnung', { w: 24 }), col('type', 'Typ', { list: 'ptype', w: 12 }), col('def', 'Standard', { w: 12 }), col('min', 'Min', { w: 8 }), col('max', 'Max', { w: 8 }), col('unit', 'Einheit', { w: 10 }), col('opt', 'Optional', { list: 'yn', w: 10 }), col('options', 'Auswahl', { w: 34 }), col('of', 'Kanal-Typ', { w: 12 })] },
        { id: 'variablen', name: 'Variablen', icon: '🔑', title: 'Variablen', what: 'Angaben, die pro Gerät oder einmal für alle gebraucht werden (Zugriffsschlüssel, IDs). Geheime Werte werden nie gespeichert.', cols: [col('set', 'Set-ID', { req: 1, w: 22 }), col('k', 'Schlüssel', { req: 1, w: 16 }), col('label', 'Bezeichnung', { w: 28 }), col('scope', 'Art', { list: 'scope', w: 16 }), col('def', 'Standard', { w: 16 })] },
        { id: 'regeln', name: 'Regeln', icon: '🧭', title: 'Regeln', what: 'Erkennung: Welches Set bekommt ein Gerät automatisch? Die Bedingungen stehen im Blatt „Bedingungen“.', cols: [col('id', 'Regel-ID', { req: 1, syn: ['id'], w: 24 }), col('vendor', 'Hersteller-ID', { req: 1, syn: ['hersteller'], w: 16 }), col('name', 'Name', { req: 1, w: 34 }), col('set', 'Set-ID', { req: 1, w: 22 }), col('mode', 'Wirkung', { list: 'mode', w: 14 })] },
        { id: 'bedingungen', name: 'Bedingungen', icon: '🔎', title: 'Bedingungen', what: 'Merkmale, die ALLE zutreffen müssen, damit die Regel greift (z. B. Hersteller ist shelly UND Generation ist mindestens 2).', cols: [col('rule', 'Regel-ID', { req: 1, w: 24 }), col('f', 'Feld', { req: 1, list: 'field', w: 16 }), col('op', 'Operator', { req: 1, list: 'op', w: 18 }), col('v', 'Wert', { req: 1, w: 34 })] },
        { id: 'geraete', name: 'Geräte', icon: '📡', title: 'Geräte', what: 'Geräte direkt ins Inventar eintragen (z. B. Tasmota, WLED, Hue …), die die Suche nicht findet.', cols: [col('name', 'Name', { req: 1, w: 28 }), col('vendor', 'Hersteller-ID', { req: 1, syn: ['hersteller'], w: 16 }), col('ip', 'IP-Adresse', { req: 1, syn: ['ip', 'adresse', 'rechnername'], w: 22 }), col('model', 'Modell', { w: 24 }), col('kind', 'Art', { list: 'kind', w: 24 }), col('mac', 'MAC-Adresse', { w: 18 }), col('note', 'Notiz', { w: 36 })] }
    ];
    const SHEET = {}; SHEETS.forEach(s => { SHEET[s.id] = s; });
    const norm = s => str(s).toLowerCase().replace(/\(.*?\)/g, '').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '');
    const colNorm = c => [c.h].concat(c.syn || []).map(norm);

    // Wertzuordnungen (tolerant gegenüber Schreibweisen)
    const MAPS = {
        proto: { http: 'http', https: 'https', mqtt: 'mqtt', '': 'http' }, auth: { keine: 'none', none: 'none', '': 'none', digest: 'digest', basic: 'basic', query: 'query', parameter: 'query' }, tls: { '': '', pruefen: '', selbstsigniert: 'insecure', insecure: 'insecure' },
        cat: { steuern: 'steuern', statuslesen: 'status', status: 'status', konfiguration: 'konfig', konfig: 'konfig', systemwartung: 'system', system: 'system', '': 'steuern' }, risk: { lesen: 'read', read: 'read', nurlesen: 'read', aendertetwas: 'write', aendert: 'write', schreiben: 'write', write: 'write', vorsicht: 'danger', danger: 'danger', gefaehrlich: 'danger', '': 'write' },
        bodyType: { json: 'json', formular: 'form', form: 'form', text: 'text', '': '' }, ptype: { zahl: 'int', int: 'int', number: 'int', kanal: 'channel', channel: 'channel', janein: 'bool', bool: 'bool', auswahl: 'enum', enum: 'enum', text: 'text', farbe: 'color', color: 'color', '': 'text' },
        scope: { jegeraet: 'store', pergeraet: 'store', store: 'store', '': 'store', fuerallegeraete: 'global', global: 'global', geheim: 'secret', secret: 'secret' }, mode: { automatisch: 'auto', auto: 'auto', '': 'auto', vorschlag: 'suggest', suggest: 'suggest' },
        field: { hersteller: 'vendor', vendor: 'vendor', generation: 'gen', gen: 'gen', modellnummer: 'model', model: 'model', appname: 'app', app: 'app', art: 'kind', kind: 'kind', kanaltyp: 'channel', channel: 'channel', rechnername: 'hostname', hostname: 'hostname', name: 'name' },
        op: { ist: 'is', is: 'is', '=': 'is', istnicht: 'not', not: 'not', '!=': 'not', passtzu: 'like', like: 'like', passtnichtzu: 'notlike', notlike: 'notlike', istmindestens: 'gte', mindestens: 'gte', gte: 'gte', '>=': 'gte', isthoechstens: 'lte', hoechstens: 'lte', lte: 'lte', '<=': 'lte', hat: 'has', has: 'has', hatnicht: 'hasnot', hasnot: 'hasnot' },
        fn: { einschalten: 'on', ausschalten: 'off', umschalten: 'toggle', helligkeitsetzen: 'brightness', farbesetzen: 'color', positionsetzen: 'position', oeffnen: 'open', schliessen: 'close', stopp: 'stop', zustandlesen: 'read_state', leistunglesen: 'read_power', messwertlesen: 'read_sensor', konfiguration: 'config', system: 'system', sonstiges: 'other', '': '' }
    };
    const OPS_FOR = { vendor: ['is', 'not'], gen: ['is', 'not', 'gte', 'lte'], model: ['like', 'notlike', 'is'], app: ['like', 'notlike', 'is'], kind: ['is', 'not'], channel: ['has', 'hasnot'], hostname: ['like', 'notlike'], name: ['like', 'notlike'] };
    const mapv = (kind, v) => { const k = norm(v) || (/^[=!<>]+$/.test(str(v).trim()) ? str(v).trim() : ''); const M = MAPS[kind]; const key = Object.prototype.hasOwnProperty.call(M, k) ? k : (Object.prototype.hasOwnProperty.call(M, str(v).trim().toLowerCase()) ? str(v).trim().toLowerCase() : null); return key === null ? undefined : M[key]; };
    const yes = v => /^(ja|yes|true|wahr|1|x|y)$/i.test(str(v).trim());
    const idOk = v => /^[a-z0-9][a-z0-9._-]{0,60}$/i.test(v), keyOk = v => /^[A-Za-z_][A-Za-z0-9_]*$/.test(v);
    const hostOk = v => /^(\d{1,3}\.){3}\d{1,3}$/.test(v) ? v.split('.').every(x => Number(x) <= 255) : /^[A-Za-z0-9]([A-Za-z0-9.-]{0,60}[A-Za-z0-9])?$/.test(v);
    const FN_LABEL = {}; Object.keys(MAPS.fn).forEach(k => { if (MAPS.fn[k]) FN_LABEL[MAPS.fn[k]] = LISTS.fn.find(l => norm(l) === k) || MAPS.fn[k]; });

    // ======================================================================
    // ZIP und XLSX (ohne Bibliothek)
    // ======================================================================
    const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
    const crc32 = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
    function zipStore(files) {
        const parts = [], cen = []; let off = 0;
        const DT = ((2026 - 1980) << 9) | (12 << 5) | 28;
        files.forEach(f => {
            const name = enc(f.name), data = f.data, crc = crc32(data);
            const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, 0, true); lh.setUint16(12, DT, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
            parts.push(new Uint8Array(lh.buffer), name, data);
            const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, DT, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
            cen.push(new Uint8Array(ch.buffer), name); off += 30 + name.length + data.length;
        });
        const cenLen = cen.reduce((n, p) => n + p.length, 0), end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cenLen, true); end.setUint32(16, off, true);
        const all = parts.concat(cen, [new Uint8Array(end.buffer)]), total = all.reduce((n, p) => n + p.length, 0), out = new Uint8Array(total); let p = 0; all.forEach(a => { out.set(a, p); p += a.length; }); return out;
    }
    async function inflate(data) {
        if (typeof global.DecompressionStream !== 'function') throw new Error('Dieser Browser kann komprimierte Excel-Dateien nicht lesen. Bitte die Tabelle in Excel als „CSV UTF-8“ speichern und diese Datei importieren.');
        const ds = new global.DecompressionStream('deflate-raw'); return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(ds)).arrayBuffer());
    }
    async function unzip(buf) {
        const u8 = new Uint8Array(buf), dv = new DataView(buf); let e = u8.length - 22;
        while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
        if (e < 0) throw new Error('Das ist keine gültige Excel-Datei (.xlsx).');
        const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const idx = {};
        for (let i = 0; i < n; i++) {
            if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Die Excel-Datei ist beschädigt.');
            const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
            idx[dec(u8.subarray(p + 46, p + 46 + nl))] = { method: method, csize: csize, lho: lho }; p += 46 + nl + el + cl;
        }
        return { names: Object.keys(idx), read: async name => { const f = idx[name]; if (!f) return null; const l2 = dv.getUint16(f.lho + 26, true), e2 = dv.getUint16(f.lho + 28, true), st = f.lho + 30 + l2 + e2, data = u8.subarray(st, st + f.csize); return f.method === 0 ? data : (f.method === 8 ? inflate(data) : (() => { throw new Error('Nicht unterstützte Komprimierung in der Excel-Datei.'); })()); } };
    }
    const xml = t => new global.DOMParser().parseFromString(t, 'application/xml');
    const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const colIdx = ref => { const m = /^([A-Z]+)/.exec(ref || ''); if (!m) return 0; let n = 0; for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
    const tText = el => Array.from(el.getElementsByTagName('t')).filter(t => !t.parentNode || t.parentNode.nodeName !== 'rPh').map(t => t.textContent).join('');
    /** Liest eine .xlsx und liefert { sheets: [{ name, rows: [[Zelle …] …] }] } */
    async function parseXlsx(buf) {
        const z = await unzip(buf), wbT = await z.read('xl/workbook.xml'); if (!wbT) throw new Error('Das ist keine Excel-Arbeitsmappe (xl/workbook.xml fehlt).');
        const wb = xml(dec(wbT)), relT = await z.read('xl/_rels/workbook.xml.rels'), rels = {};
        if (relT) Array.from(xml(dec(relT)).getElementsByTagName('Relationship')).forEach(r => { let t = r.getAttribute('Target') || ''; t = t.replace(/^\//, ''); rels[r.getAttribute('Id')] = t.indexOf('xl/') === 0 ? t : 'xl/' + t; });
        const ss = []; const ssT = await z.read('xl/sharedStrings.xml'); if (ssT) Array.from(xml(dec(ssT)).getElementsByTagName('si')).forEach(si => ss.push(tText(si)));
        const out = { sheets: [] };
        for (const sh of Array.from(wb.getElementsByTagName('sheet'))) {
            const rid = sh.getAttributeNS(NS_R, 'id') || sh.getAttribute('r:id'), path = rels[rid]; const t = path ? await z.read(path) : null; if (!t) continue;
            const rows = []; Array.from(xml(dec(t)).getElementsByTagName('row')).forEach(r => {
                const ri = Number(r.getAttribute('r')) - 1, cells = []; let seq = 0;
                Array.from(r.getElementsByTagName('c')).forEach(c => {
                    const ci = c.getAttribute('r') ? colIdx(c.getAttribute('r')) : seq; seq = ci + 1; const ty = c.getAttribute('t'), v = c.getElementsByTagName('v')[0]; let val = '';
                    if (ty === 'inlineStr') val = tText(c); else if (ty === 's') val = v ? str(ss[parseInt(v.textContent, 10)]) : ''; else if (ty === 'b') val = v && v.textContent === '1' ? 'WAHR' : 'FALSCH'; else val = v ? v.textContent : '';
                    cells[ci] = val;
                });
                for (let i = 0; i < cells.length; i++) if (cells[i] === undefined) cells[i] = '';
                rows[Number.isFinite(ri) ? ri : rows.length] = cells;
            });
            for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
            out.sheets.push({ name: sh.getAttribute('name') || ('Blatt' + (out.sheets.length + 1)), rows: rows });
        }
        return out;
    }
    /** CSV (Semikolon, Komma oder Tabulator) → ein Blatt */
    function parseCsv(text, name) {
        text = str(text).replace(/^\uFEFF/, ''); const first = text.split(/\r?\n/)[0] || '', d = [';', '\t', ','].map(x => [x, first.split(x).length]).sort((a, b) => b[1] - a[1])[0][0];
        const rows = []; let row = [], cur = '', q = false;
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
            else if (ch === '"') q = true; else if (ch === d) { row.push(cur); cur = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; rows.push(row); row = []; } else cur += ch;
        }
        if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
        return { sheets: [{ name: name || 'CSV', rows: rows, csv: true }] };
    }

    // ---- Schreiben
    const xe = s => str(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const colL = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
    function sheetXml(sh, first) {
        const nc = sh.cols.length, last = colL(nc - 1), lastRow = Math.max(sh.rows.length + 1, 200), rowsX = [];
        rowsX.push('<row r="1" ht="30" customHeight="1">' + sh.cols.map((c, i) => '<c r="' + colL(i) + '1" s="1" t="inlineStr"><is><t>' + xe(c.h + (c.req ? ' *' : '')) + '</t></is></c>').join('') + '</row>');
        sh.rows.forEach((r, ri) => { const rn = ri + 2, cm = str(r[0]).charAt(0) === '#'; rowsX.push('<row r="' + rn + '">' + sh.cols.map((c, i) => str(r[i]) === '' ? '' : '<c r="' + colL(i) + rn + '" s="' + (cm ? 2 : 3) + '" t="inlineStr"><is><t xml:space="preserve">' + xe(r[i]) + '</t></is></c>').join('') + '</row>'); });
        const dv = []; sh.cols.forEach((c, i) => { if (!c.list) return; const items = c.list === 'kind' ? KINDS().map(k => k[2]) : LISTS[c.list]; const f = items.join(','); if (f.length < 250) dv.push('<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="0" sqref="' + colL(i) + '2:' + colL(i) + lastRow + '"><formula1>"' + xe(f) + '"</formula1></dataValidation>'); });
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"' + (first ? ' tabSelected="1"' : '') + '><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>' + sh.cols.map((c, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (c.w || 18) + '" customWidth="1"/>').join('') + '</cols><sheetData>' + rowsX.join('') + '</sheetData><autoFilter ref="A1:' + last + Math.max(2, sh.rows.length + 1) + '"/>' + (dv.length ? '<dataValidations count="' + dv.length + '">' + dv.join('') + '</dataValidations>' : '') + '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>';
    }
    function textSheetXml(lines, widths) {
        const rows = lines.map((l, i) => '<row r="' + (i + 1) + '"' + (l.h ? ' ht="' + l.h + '" customHeight="1"' : '') + '>' + l.c.map((t, j) => t === '' ? '' : '<c r="' + colL(j) + (i + 1) + '" s="' + (l.s || 6) + '" t="inlineStr"><is><t xml:space="preserve">' + xe(t) + '</t></is></c>').join('') + '</row>').join('');
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>' + widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols><sheetData>' + rows + '</sheetData><pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>';
    }
    const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="6"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><i/><sz val="11"/><color rgb="FF808080"/><name val="Calibri"/></font><font><b/><sz val="18"/><color rgb="FF8B1A1A"/><name val="Calibri"/></font><font><b/><sz val="12"/><color rgb="FF8B1A1A"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF404040"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF8B1A1A"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1F1F1"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFBBBBBB"/></left><right style="thin"><color rgb="FFBBBBBB"/></right><top style="thin"><color rgb="FFBBBBBB"/></top><bottom style="thin"><color rgb="FFBBBBBB"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="5" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>';
    /** pages: [{ name, kind:'data', cols, rows } | { name, kind:'text', lines, widths }] → Uint8Array (.xlsx) */
    function buildXlsx(pages) {
        const files = [], ct = ['<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>', '<Default Extension="xml" ContentType="application/xml"/>', '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>', '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'];
        pages.forEach((p, i) => { ct.push('<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'); files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: enc(p.kind === 'text' ? textSheetXml(p.lines, p.widths) : sheetXml(p, i === 0)) }); });
        files.unshift({ name: '[Content_Types].xml', data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' + ct.join('') + '</Types>') },
            { name: '_rels/.rels', data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
            { name: 'xl/workbook.xml', data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + NS_R + '"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="15000"/></bookViews><sheets>' + pages.map((p, i) => '<sheet name="' + xe(p.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>') },
            { name: 'xl/_rels/workbook.xml.rels', data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + pages.map((p, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (pages.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>') },
            { name: 'xl/styles.xml', data: enc(STYLES) });
        return zipStore(files);
    }

    // ======================================================================
    // Vorlage und Export
    // ======================================================================
    const rowsOf = (id, arr) => ({ name: SHEET[id].name, kind: 'data', cols: SHEET[id].cols, rows: arr });
    function guide() {
        const L = (c, s, h) => ({ c: Array.isArray(c) ? c : [c], s: s, h: h }), lines = [
            L('Smart-Geräte: Excel-Import', 4, 30), L('Mit dieser Tabelle bringst du Befehle, Hersteller, Erkennungsregeln und Geräte ins System – ohne Programmieren.', 6), L(''),
            L('So geht es', 5), L('1.  Fülle die Blätter aus (nicht alle sind nötig – ein Blatt reicht).', 6), L('2.  Speichere die Datei als .xlsx.', 6), L('3.  Im Editor: Smart-Geräte → „📊 Excel-Import“ → Datei auswählen. Jede Zeile wird geprüft, bevor etwas übernommen wird.', 6), L('4.  Befehle kannst du vor dem Übernehmen mit „▶ Probelauf“ an einem echten Gerät ausprobieren.', 6), L(''),
            L('Wichtige Regeln', 5), L('•  Zeilen, deren ERSTE Zelle mit # beginnt, sind Kommentare. Die Beispiele sind so gekennzeichnet: # am Anfang entfernen, dann werden sie importiert.', 6), L('•  Pflichtspalten haben einen Stern (*).', 6), L('•  IDs bestehen aus Buchstaben, Ziffern, Punkt, Minus und Unterstrich (z. B. beispiel.lampe) und müssen eindeutig sein.', 6), L('•  Eine Spalte „Set-ID“ verweist auf ein Set. Wer zu einem MITGELIEFERTEN Set (z. B. shelly.gen2.switch) neue Befehle ergänzen will, trägt nur die Befehle ein – eine Set-Zeile ist dann nicht nötig.', 6), L('•  Passwörter und Zugriffsschlüssel gehören NICHT in die Datei. Sie werden im Editor eingegeben (Variablen der Art „geheim“).', 6), L(''),
            L('Blätter', 5)].concat(SHEETS.map(s => L([s.icon + '  ' + s.name, s.what, 'Pflicht: ' + s.cols.filter(c => c.req).map(c => c.h).join(', ')], 6, 34))).concat([L(''),
            L('Adresse eines Befehls', 5), L('Beginnt „ab der IP-Adresse“. Beispiel: /rpc/Switch.Set?id={ch}&on=true – das System ergänzt http://<IP des Geräts> selbst. Port und https stehen im Set.', 6),
            L('Platzhalter', 5), L('{ip}  {mac}  {macl} (MAC klein)  {devid}  {name}  sowie jeder Schlüssel aus dem Blatt „Parameter“ und „Variablen“, z. B. {ch}, {pct}, {token}.', 6), L('[? … ?]  Optionaler Block: erscheint nur, wenn alle Platzhalter darin einen Wert haben, z. B. /dim?level={pct}[?&fade={t}?]', 6),
            L('Risiko', 5), L('Lesen = verändert nichts · Ändert etwas = schaltet/ändert (fragt vor dem Senden nach) · Vorsicht = setzt zurück oder löscht (verlangt die Eingabe „JA“).', 6),
            L('Funktion', 5), L('Sagt, WAS ein Befehl bewirkt (Einschalten, Helligkeit setzen …). Das ist die Grundlage für Gruppen, Szenen und die Zustandsanzeige – herstellerübergreifend.', 6)]);
        return { name: 'Anleitung', kind: 'text', lines: lines, widths: [34, 90, 50] };
    }
    function buildTemplate() {
        const ex = {
            hersteller: [['#beispiel', 'Beispiel-Hersteller', '🔧', '#9aa4b2', 'https://example.com', 'Nur ein Muster – # am Anfang entfernen, um es zu importieren.']],
            sets: [['#beispiel.lampe', 'beispiel', 'Beispiel · Lampe', 'http', '80', 'keine', 'prüfen', '', 'Lampe mit einfacher HTTP-Schnittstelle', 'https://example.com/api']],
            befehle: [['#beispiel.lampe', 'an', 'Einschalten', 'Steuern', 'Ändert etwas', 'GET', '/api/power?state=on&key={token}', '', '', 'Einschalten', 'Der Schlüssel steht in „Variablen“.', 'nein'], ['#beispiel.lampe', 'hell', 'Helligkeit setzen', 'Steuern', 'Ändert etwas', 'POST', '/api/dim?key={token}', '{"level":{pct}}', 'JSON', 'Helligkeit setzen', '', 'nein'], ['#beispiel.lampe', 'status', 'Zustand lesen', 'Status lesen', 'Lesen', 'GET', '/api/state?key={token}', '', '', 'Zustand lesen', '', 'nein']],
            parameter: [['#beispiel.lampe', 'hell', 'pct', 'Helligkeit', 'Zahl', '50', '0', '100', '%', 'nein', '', '']],
            variablen: [['#beispiel.lampe', 'token', 'Zugriffsschlüssel', 'geheim', '']],
            regeln: [['#beispiel.regel', 'beispiel', 'Beispiel-Lampen', 'beispiel.lampe', 'automatisch']],
            bedingungen: [['#beispiel.regel', 'Hersteller', 'ist', 'beispiel']],
            geraete: [['#Wohnzimmerlampe', 'beispiel', '192.168.1.80', 'Modell X', KINDS()[2][2], '', 'Nur ein Beispiel.']]
        };
        return buildXlsx([guide()].concat(SHEETS.map(s => rowsOf(s.id, ex[s.id]))));
    }
    /** Bibliothek (eigene Inhalte, optional auch die mitgelieferten) und Geräte als Excel */
    function exportLibrary(o) {
        o = o || {}; const C = CMD(); if (!C) throw new Error('Die Befehlsbibliothek ist nicht geladen.');
        const R = {}; SHEETS.forEach(s => { R[s.id] = []; });
        const yn = v => v ? 'ja' : 'nein', labelOf = (kind, val) => { const M = MAPS[kind]; const k = Object.keys(M).find(x => M[x] === val && x !== ''); return (LISTS[kind] || []).find(l => norm(l) === k) || val; };
        const vendors = C.vendors().filter(v => o.builtIn || !v.builtIn || (C.user.load().vendors || []).some(x => x.id === v.id));
        vendors.forEach(v => R.hersteller.push([v.id, v.name, v.icon || '', v.color || '', v.url || '', v.desc || '']));
        C.sets().forEach(s => {
            const mine = !s.builtIn; if (!o.builtIn && !mine && !s.cmds.some(c => c._user || c._edited)) return;
            if (o.builtIn || mine) R.sets.push([s.id, s.vendor, s.name, (s.proto === 'mqtt') ? 'mqtt' : (s.scheme === 'https' ? 'https' : 'http'), s.port || '', labelOf('auth', s.auth || 'none'), s.tls === 'insecure' ? 'selbstsigniert' : 'prüfen', s.host || '', s.desc || '', s.src || '']);
            (s.vars || []).forEach(v => R.variablen.push([s.id, v.k, v.label || '', v.secret ? 'geheim' : (v.global ? 'für alle Geräte' : 'je Gerät'), v.def || '']));
            s.cmds.forEach(c => {
                if (!o.builtIn && s.builtIn && !(c._user || c._edited)) return; const mq = (c.proto || s.proto) === 'mqtt';
                R.befehle.push([s.id, c.id, c.name, labelOf('cat', c.cat), labelOf('risk', c.risk), mq ? '' : (c.method || 'GET'), mq ? c.topic : c.path, mq ? c.payload : (c.body || ''), c.bodyType ? labelOf('bodyType', c.bodyType) : '', c.fn ? (FN_LABEL[c.fn] || c.fn) : '', c.note || '', yn(c.unv)]);
                (c.params || []).forEach(p => R.parameter.push([s.id, c.id, p.k, p.label || '', labelOf('ptype', p.type), p.type === 'bool' ? yn(p.def) : (p.def === undefined ? '' : p.def), p.min === undefined ? '' : p.min, p.max === undefined ? '' : p.max, p.unit || '', yn(p.opt), (p.options || []).map(x => x[0] + '=' + x[1]).join('; '), p.of || '']));
            });
        });
        C.rules().filter(r => o.builtIn || r.user).forEach(r => { R.regeln.push([r.id, r.vendor, r.name, r.set, labelOf('mode', r.mode || 'auto')]); (r.when || []).forEach(w => R.bedingungen.push([r.id, labelOf('field', w.f), labelOf('op', w.op), w.v])); });
        if (o.devices !== false && SHL()) SHL().devices().forEach(d => R.geraete.push([d.custom || d.name || d.modelName || d.mac, d.vendor || 'shelly', d.ip || '', d.modelName || d.model || '', (KINDS().find(k => k[0] === d.kind) || [0, 0, ''])[2], d.manual ? '' : (d.mac || ''), d.note || '']));
        return buildXlsx([guide()].concat(SHEETS.map(s => rowsOf(s.id, R[s.id]))));
    }

    // ======================================================================
    // Analyse: Blätter lesen, Zeilen prüfen
    // ======================================================================
    function readTable(sheet, schema) {
        const rows = sheet.rows; let hi = -1, map = null;
        for (let i = 0; i < Math.min(rows.length, 12); i++) { const m = {}; let hit = 0; (rows[i] || []).forEach((c, j) => { const n = norm(c); if (!n) return; const k = schema.cols.find(x => colNorm(x).indexOf(n) >= 0 && m[x.k] === undefined); if (k) { m[k.k] = j; hit++; } }); if (hit >= 2 && hit >= (map ? Object.keys(map).length : 0)) { hi = i; map = m; if (hit >= Math.min(3, schema.cols.length)) break; } }
        if (hi < 0) return null;
        const out = []; for (let i = hi + 1; i < rows.length; i++) {
            const r = rows[i] || []; if (!r.some(c => str(c).trim() !== '')) continue; const first = str(r.find(c => str(c).trim() !== '')).trim(); if (first.charAt(0) === '#') continue;
            const cells = {}; schema.cols.forEach(c => { cells[c.k] = map[c.k] === undefined ? '' : str(r[map[c.k]]).trim(); }); out.push({ n: i + 1, cells: cells });
        }
        const missing = schema.cols.filter(c => c.req && map[c.k] === undefined).map(c => c.h);
        return { rows: out, missing: missing, header: hi + 1 };
    }
    function pickSheet(wb, schema) {
        const byName = wb.sheets.find(s => norm(s.name) === norm(schema.name)); if (byName) { const t = readTable(byName, schema); if (t) return { name: byName.name, t: t }; }
        let best = null; wb.sheets.forEach(s => { if (SHEETS.some(x => x !== schema && norm(x.name) === norm(s.name))) return; const t = readTable(s, schema); if (t && t.missing.length === 0 && (!best || t.rows.length > best.t.rows.length)) best = { name: s.name, t: t }; });
        return best;
    }
    const FIELD_TEXT = { vendor: 'Hersteller', gen: 'Generation', model: 'Modellnummer', app: 'App-Name', kind: 'Art', channel: 'Kanal-Typ', hostname: 'Rechnername', name: 'Name' };
    /** Prüft eine Arbeitsmappe. Ergebnis: { sheets:{id:{present,name,missing,rows:[staged]}}, counts, plan } */
    function analyze(wb) {
        const C = CMD(), lib = { vendors: new Map(), sets: new Map(), rules: new Map() };
        if (C) { C.vendors().forEach(v => lib.vendors.set(v.id, v)); C.sets().forEach(s => lib.sets.set(s.id, s)); C.rules().forEach(r => lib.rules.set(r.id, r)); }
        const inv = SHL() ? SHL().devices() : [];
        const M = { sheets: {}, X: { vendors: new Map(), sets: new Map(), cmds: new Map(), rules: new Map() }, warnings: [] };
        const stage = (sid, rw) => { const r = { sheet: sid, n: rw.n, cells: rw.cells, status: 'ok', msgs: [], obj: null, kind: 'neu' }; r.err = m => { r.status = 'err'; r.msgs.push(m); }; r.warn = m => { if (r.status === 'ok') r.status = 'warn'; r.msgs.push(m); }; r.skip = m => { if (r.status !== 'err') r.status = 'skip'; r.msgs.push(m); }; return r; };
        const tables = {}; SHEETS.forEach(s => { const p = pickSheet(wb, s); const entry = { present: !!p, name: p ? p.name : '', missing: p ? p.t.missing : [], rows: [] }; M.sheets[s.id] = entry; if (p) { tables[s.id] = p.t; if (p.t.missing.length) entry.rows = []; else entry.rows = p.t.rows.map(rw => stage(s.id, rw)); } });
        const dup = (map, key, r, what) => { if (map.has(key)) { r.err(what + ' „' + String(key).replace('|', ' › ') + '“ kommt schon in Zeile ' + map.get(key).n + ' vor.'); return true; } return false; };
        // --- Hersteller
        const vSeen = new Map(); M.sheets.hersteller.rows.forEach(r => {
            const c = r.cells; c.id = c.id.toLowerCase(); if (!idOk(c.id)) r.err('Die ID „' + c.id + '“ ist ungültig (Buchstaben, Ziffern, . - _).'); else if (!dup(vSeen, c.id, r, 'Die ID')) vSeen.set(c.id, r); if (!c.name) r.err('Der Name fehlt.');
            if (r.status !== 'err') { if (lib.vendors.has(c.id)) { r.kind = 'ersetzt'; r.warn(lib.vendors.get(c.id).builtIn ? 'Ersetzt den mitgelieferten Hersteller (nur Name/Symbol; die Sets bleiben).' : 'Ersetzt deinen bestehenden Hersteller.'); } r.obj = { id: c.id, name: c.name, icon: c.icon || '🔧', color: /^#[0-9a-f]{3,8}$/i.test(c.color) ? c.color : '#9aa4b2', url: c.url, desc: c.desc }; M.X.vendors.set(c.id, r); }
        });
        const vendorKnown = id => (M.X.vendors.has(id) && M.X.vendors.get(id).status !== 'err') || lib.vendors.has(id) || id === 'generic';
        // --- Sets
        M.sheets.sets.rows.forEach(r => {
            const c = r.cells; c.id = c.id.toLowerCase(); c.vendor = c.vendor.toLowerCase(); if (!idOk(c.id)) r.err('Die Set-ID „' + c.id + '“ ist ungültig.'); else dup(M.X.sets, c.id, r, 'Die Set-ID'); if (!c.name) r.err('Der Name fehlt.');
            if (!vendorKnown(c.vendor)) r.err('Hersteller „' + c.vendor + '“ ist unbekannt (weder im Blatt „Hersteller“ noch in der Bibliothek).'); else if (M.X.vendors.has(c.vendor) && M.X.vendors.get(c.vendor).status === 'err') r.skip('Der Hersteller-Zeile ' + M.X.vendors.get(c.vendor).n + ' fehlt etwas.');
            const proto = mapv('proto', c.proto); if (proto === undefined) r.err('Protokoll „' + c.proto + '“ unbekannt (http, https oder mqtt).');
            const auth = mapv('auth', c.auth); if (auth === undefined) r.err('Anmeldung „' + c.auth + '“ unbekannt (keine, digest, basic, query).');
            const tls = mapv('tls', c.tls); if (tls === undefined) r.err('Zertifikat „' + c.tls + '“ unbekannt (prüfen oder selbstsigniert).');
            if (c.port && !(/^\d+$/.test(c.port) && Number(c.port) >= 1 && Number(c.port) <= 65535)) r.err('Der Port „' + c.port + '“ ist ungültig (1–65535).');
            const ex = lib.sets.get(c.id); if (ex && ex.builtIn) r.err('Die Set-ID gehört zu einem mitgelieferten Set. Entweder eine andere ID verwenden – oder die Set-Zeile weglassen und nur Befehle hinzufügen.'); else if (ex) { r.kind = 'ersetzt'; r.warn('Ersetzt dein bestehendes Set (' + ex.cmds.length + ' Befehle).'); }
            if (r.status !== 'err' && r.status !== 'skip') { const o = { id: c.id, vendor: c.vendor, name: c.name, desc: c.desc, proto: proto === 'mqtt' ? 'mqtt' : 'http', scheme: proto === 'https' ? 'https' : 'http', auth: auth, vars: [], cmds: [] }; if (c.port) o.port = Number(c.port); if (c.host) o.host = c.host; if (tls) o.tls = tls; if (c.src) o.src = c.src; r.obj = o; }
            if (r.status !== 'err') M.X.sets.set(c.id, r);
        });
        const setOf = id => { const r = M.X.sets.get(id); if (r && r.obj) return { src: 'import', obj: r.obj, row: r }; if (r && r.status === 'skip') return { src: 'skip', row: r }; const l = lib.sets.get(id); return l ? { src: l.builtIn ? 'builtin' : 'user', obj: l } : null; };
        // --- Befehle
        M.sheets.befehle.rows.forEach(r => {
            const c = r.cells; c.set = c.set.toLowerCase(); const S = setOf(c.set);
            if (!idOk(c.id)) r.err('Die Befehl-ID „' + c.id + '“ ist ungültig.'); if (!c.name) r.err('Der Name fehlt.');
            if (!S) r.err('Set „' + c.set + '“ ist unbekannt (weder im Blatt „Sets“ noch in der Bibliothek).'); else if (S.src === 'skip') r.skip('Das Set in Zeile ' + S.row.n + ' ist fehlerhaft.');
            const cat = mapv('cat', c.cat), risk = mapv('risk', c.risk), fn = mapv('fn', c.fn), bt = mapv('bodyType', c.bodyType); const method = (c.method || 'GET').toUpperCase();
            if (cat === undefined) r.err('Kategorie „' + c.cat + '“ unbekannt (Steuern, Status lesen, Konfiguration, System & Wartung).'); if (risk === undefined) r.err('Risiko „' + c.risk + '“ unbekannt (Lesen, Ändert etwas, Vorsicht).'); else if (!c.risk) r.warn('Risiko nicht angegeben – behandelt wie „Ändert etwas“ (fragt vor dem Senden nach).');
            if (c.fn && fn === undefined) r.err('Funktion „' + c.fn + '“ unbekannt.'); if (c.bodyType && bt === undefined) r.err('Format „' + c.bodyType + '“ unbekannt (JSON, Formular, Text).');
            const mq = S && S.obj && (S.obj.proto === 'mqtt'); if (!mq && ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].indexOf(method) < 0) r.err('Methode „' + c.method + '“ unbekannt.');
            if (!c.path) r.err(mq ? 'Das MQTT-Thema fehlt.' : 'Die Adresse fehlt.'); else if (!mq && !/^[/{]/.test(c.path)) r.err('Die Adresse muss mit „/“ beginnen (sie gilt ab der IP-Adresse).');
            const key = c.set + '|' + c.id; if (idOk(c.id) && dup(M.X.cmds, key, r, 'Die Befehl-ID')) { /* Fehler gesetzt */ }
            if (S && S.src !== 'skip' && r.status !== 'err') { const base = S.src === 'builtin' ? (S.obj.cmds || []).find(x => x.id === c.id) : null; if (S.src === 'builtin') { if (base) { r.kind = 'angepasst'; r.warn('Überschreibt den mitgelieferten Befehl „' + base.name + '“ (als Anpassung; das Original bleibt erhalten).'); } else r.kind = 'ergänzt'; } else if (S.src === 'user' && (S.obj.cmds || []).some(x => x.id === c.id)) { r.kind = 'ersetzt'; r.warn('Ersetzt deinen bestehenden Befehl.'); } else if (S.src === 'user') r.kind = 'ergänzt'; }
            if (r.status !== 'err') {
                const o = { id: c.id, name: c.name, cat: cat, risk: risk, params: [] }; if (mq) { o.topic = c.path; o.payload = c.body; o.proto = 'mqtt'; } else { o.method = method; o.path = c.path; if (c.body) { o.body = c.body; o.bodyType = bt || 'json'; } } if (fn) o.fn = fn; if (c.note) o.note = c.note; if (yn1(c.unv)) o.unv = true; r.obj = o; r.setId = c.set; M.X.cmds.set(key, r);
            }
        });
        function yn1(v) { return yes(v); }
        // --- Parameter
        const raws = {};
        M.sheets.parameter.rows.forEach(r => {
            const c = r.cells; c.set = c.set.toLowerCase(); const cr = M.X.cmds.get(c.set + '|' + c.cmd);
            if (!cr) { const any = M.sheets.befehle.rows.find(x => x.cells.set === c.set && x.cells.id === c.cmd); r.err(any ? '' : 'Befehl „' + c.cmd + '“ in Set „' + c.set + '“ wurde in diesem Import nicht gefunden.'); if (any) { r.status = 'skip'; r.msgs = ['Der Befehl in Zeile ' + any.n + ' ist fehlerhaft oder übersprungen.']; } return; }
            if (!keyOk(c.k)) r.err('Der Schlüssel „' + c.k + '“ ist ungültig (Buchstaben, Ziffern, _; nicht mit Ziffer beginnen).'); else if (cr.obj.params.some(p => p.k === c.k)) r.err('Der Schlüssel „' + c.k + '“ kommt bei diesem Befehl doppelt vor.');
            const type = mapv('ptype', c.type); if (type === undefined) r.err('Typ „' + c.type + '“ unbekannt (Zahl, Kanal, Ja/Nein, Auswahl, Text, Farbe).');
            const p = { k: c.k, label: c.label || c.k, type: type || 'text' };
            if (c.unit) p.unit = c.unit; if (yes(c.opt)) p.opt = true;
            if (type === 'int') { ['min', 'max'].forEach(f => { if (c[f] !== '') { if (!isFinite(Number(c[f].replace(',', '.')))) r.err('„' + f + '“ ist keine Zahl.'); else p[f] = Number(c[f].replace(',', '.')); } }); if (c.def !== '') { if (!isFinite(Number(c.def.replace(',', '.')))) r.err('Der Standardwert „' + c.def + '“ ist keine Zahl.'); else p.def = Number(c.def.replace(',', '.')); } else p.def = p.opt ? '' : (p.min !== undefined ? p.min : 0); if (p.min !== undefined && p.max !== undefined && p.min > p.max) r.err('Min ist größer als Max.'); if (typeof p.def === 'number' && ((p.min !== undefined && p.def < p.min) || (p.max !== undefined && p.def > p.max))) r.warn('Der Standardwert liegt außerhalb von Min/Max.'); }
            else if (type === 'channel') { p.def = c.def !== '' && isFinite(Number(c.def)) ? Number(c.def) : 0; p.of = c.of || ''; }
            else if (type === 'bool') p.def = yes(c.def);
            else if (type === 'enum') { const opts = c.options.split(';').map(x => x.trim()).filter(Boolean).map(x => { const j = x.indexOf('='); return j > 0 ? [x.slice(0, j).trim(), x.slice(j + 1).trim()] : [x, x]; }); if (!opts.length) r.err('Bei „Auswahl“ fehlen die Werte (Spalte „Auswahl“: wert=Anzeige; wert2=Anzeige2).'); else { p.options = opts; p.def = c.def !== '' ? c.def : opts[0][0]; if (!opts.some(o => o[0] === p.def)) r.warn('Der Standardwert steht nicht in der Auswahl.'); } }
            else if (type === 'color') p.def = c.def || '#ff8800'; else p.def = c.def;
            if (r.status !== 'err') { r.obj = p; r.cmdRow = cr; cr.obj.params.push(p); }
        });
        // --- Variablen
        M.sheets.variablen.rows.forEach(r => {
            const c = r.cells; c.set = c.set.toLowerCase(); const S = M.X.sets.get(c.set);
            if (!S || !S.obj) { const ex = lib.sets.get(c.set); r.err(ex ? 'Variablen lassen sich nur bei Sets aus diesem Import ergänzen (nicht bei vorhandenen Sets).' : 'Set „' + c.set + '“ wurde in diesem Import nicht gefunden.'); return; }
            if (!keyOk(c.k)) r.err('Der Schlüssel „' + c.k + '“ ist ungültig.'); else if (S.obj.vars.some(v => v.k === c.k)) r.err('Der Schlüssel „' + c.k + '“ kommt bei diesem Set doppelt vor.');
            const sc = mapv('scope', c.scope); if (sc === undefined) r.err('Art „' + c.scope + '“ unbekannt (je Gerät, für alle Geräte, geheim).');
            if (r.status !== 'err') { const v = { k: c.k, label: c.label || c.k }; if (sc === 'secret') v.secret = true; else if (sc === 'global') v.global = true; else v.store = true; if (c.def) v.def = c.def; r.obj = v; S.obj.vars.push(v); }
        });
        // --- Befehle fertig verbinden und prüfen
        M.X.cmds.forEach(r => {
            const S = setOf(r.setId); if (!S || S.src === 'skip' || !S.obj || r.status === 'err' || r.status === 'skip') return;
            const dummy = S.src === 'import' ? S.obj : Object.assign({}, S.obj);
            const l = C ? safe(() => C.lintCmd(dummy, r.obj), null) : null;
            if (l) { l.errors.forEach(m => r.err(/^Unbekannter Platzhalter/.test(m) ? m + ' Lege ihn im Blatt „Parameter“ bzw. „Variablen“ an.' : m)); l.warnings.forEach(m => r.warn(m)); }
            if (S.src === 'import' && r.status !== 'err') S.obj.cmds.push(r.obj);
        });
        // abhängige Zeilen überspringen, wenn der Befehl fehlerhaft ist
        M.sheets.parameter.rows.forEach(r => { if (r.cmdRow && r.cmdRow.status === 'err' && r.status !== 'err') { r.status = 'skip'; r.msgs.push('Der Befehl in Zeile ' + r.cmdRow.n + ' ist fehlerhaft.'); } });
        // --- Regeln und Bedingungen
        const rSeen = new Map();
        M.sheets.regeln.rows.forEach(r => {
            const c = r.cells; c.id = c.id.toLowerCase(); c.vendor = c.vendor.toLowerCase(); c.set = c.set.toLowerCase();
            if (!idOk(c.id)) r.err('Die Regel-ID „' + c.id + '“ ist ungültig.'); else if (!dup(rSeen, c.id, r, 'Die Regel-ID')) rSeen.set(c.id, r); if (!c.name) r.err('Der Name fehlt.');
            if (!vendorKnown(c.vendor)) r.err('Hersteller „' + c.vendor + '“ ist unbekannt.'); const S = setOf(c.set); if (!S) r.err('Set „' + c.set + '“ ist unbekannt.'); else if (S.src === 'skip') r.skip('Das Set in Zeile ' + S.row.n + ' ist fehlerhaft.');
            const mode = mapv('mode', c.mode); if (mode === undefined) r.err('Wirkung „' + c.mode + '“ unbekannt (automatisch oder Vorschlag).');
            const ex = lib.rules.get(c.id); if (ex && ex.builtIn) r.err('Die Regel-ID gehört zu einer mitgelieferten Regel.'); else if (ex) { r.kind = 'ersetzt'; r.warn('Ersetzt deine bestehende Regel.'); }
            if (r.status !== 'err') { r.obj = { id: c.id, vendor: c.vendor, name: c.name, set: c.set, mode: mode, when: [] }; M.X.rules.set(c.id, r); }
        });
        M.sheets.bedingungen.rows.forEach(r => {
            const c = r.cells; c.rule = c.rule.toLowerCase(); const R = M.X.rules.get(c.rule);
            if (!R) { const any = M.sheets.regeln.rows.find(x => x.cells.id === c.rule); r.err(any ? '' : 'Regel „' + c.rule + '“ wurde in diesem Import nicht gefunden.'); if (any) { r.status = 'skip'; r.msgs = ['Die Regel in Zeile ' + any.n + ' ist fehlerhaft.']; } return; }
            const f = mapv('field', c.f), op = mapv('op', c.op); if (f === undefined) r.err('Feld „' + c.f + '“ unbekannt (' + LISTS.field.join(', ') + ').'); if (op === undefined) r.err('Operator „' + c.op + '“ unbekannt.'); else if (f && OPS_FOR[f].indexOf(op) < 0) r.err('Der Operator „' + c.op + '“ passt nicht zum Feld „' + c.f + '“.');
            if (f === 'gen' && !isFinite(Number(c.v))) r.err('Bei „Generation“ muss der Wert eine Zahl sein.'); if (f === 'channel' && !/^[a-z|]+$/i.test(c.v)) r.warn('Kanal-Typ: z. B. switch, light, cover, rgb, input, power, temp, hum (mehrere mit |).');
            if (r.status !== 'err') { r.obj = { f: f, op: op, v: c.v }; r.ruleRow = R; R.obj.when.push(r.obj); } else R.err('Eine Bedingung (Zeile ' + r.n + ') ist fehlerhaft.');
        });
        M.sheets.regeln.rows.forEach(r => { if (r.obj && r.status !== 'err' && !r.obj.when.length) r.err('Die Regel hat keine Bedingung (Blatt „Bedingungen“).'); });
        M.sheets.bedingungen.rows.forEach(r => { if (r.ruleRow && r.ruleRow.status === 'err' && r.status !== 'err') { r.status = 'skip'; r.msgs.push('Die Regel in Zeile ' + r.ruleRow.n + ' ist fehlerhaft.'); } });
        // --- Geräte
        const dSeen = new Map(), kindCodes = KINDS();
        M.sheets.geraete.rows.forEach(r => {
            const c = r.cells; c.vendor = c.vendor.toLowerCase(); if (!c.name) r.err('Der Name fehlt.'); if (!vendorKnown(c.vendor)) r.err('Hersteller „' + c.vendor + '“ ist unbekannt.');
            if (!c.ip) r.err('Die IP-Adresse fehlt.'); else if (!hostOk(c.ip)) r.err('„' + c.ip + '“ ist keine gültige IP-Adresse bzw. kein gültiger Rechnername.');
            const k = kindCodes.find(x => norm(x[2]) === norm(c.kind) || norm(x[0]) === norm(c.kind)); if (c.kind && !k) r.warn('Art „' + c.kind + '“ unbekannt – wird als „Sonstiges“ angelegt.');
            const key = c.vendor + '|' + c.ip; if (c.ip && dSeen.has(key)) r.warn('Gleiche IP-Adresse wie in Zeile ' + dSeen.get(key).n + '.'); else dSeen.set(key, r);
            const have = inv.find(d => str(d.ip) === c.ip && (d.vendor || 'shelly') === c.vendor); if (have && r.status !== 'err') r.skip('Im Inventar schon vorhanden („' + (have.custom || have.name || have.id) + '“) – wird übersprungen.');
            if (r.status !== 'err') r.obj = { vendor: c.vendor, name: c.name, ip: c.ip, model: c.model, kind: k ? k[0] : 'sonstiges', mac: c.mac, note: c.note };
        });
        // --- Zählung
        const counts = { total: 0, ok: 0, warn: 0, err: 0, skip: 0, will: 0 };
        SHEETS.forEach(s => M.sheets[s.id].rows.forEach(r => { counts.total++; counts[r.status]++; if (r.status === 'ok' || r.status === 'warn') counts.will++; }));
        M.counts = counts; M.any = SHEETS.some(s => M.sheets[s.id].present);
        M.problems = []; SHEETS.forEach(s => { const e = M.sheets[s.id]; if (e.present && e.missing.length) M.problems.push('Blatt „' + e.name + '“: Pflichtspalte(n) fehlen: ' + e.missing.join(', ') + '.'); });
        return M;
    }

    // ======================================================================
    // Übernehmen und Rückgängig
    // ======================================================================
    const ok = r => r.status === 'ok' || r.status === 'warn';
    let UNDO = null;
    function commit(M) {
        const C = CMD(); if (!C) throw new Error('Die Befehlsbibliothek ist nicht geladen.');
        const snap = JSON.parse(JSON.stringify(C.user.load())), res = { vendors: 0, sets: 0, cmds: 0, rules: 0, devices: 0 }, addedDev = [];
        C.user.mutate(u => {
            M.sheets.hersteller.rows.filter(ok).forEach(r => { const i = u.vendors.findIndex(x => x.id === r.obj.id); if (i >= 0) u.vendors[i] = r.obj; else u.vendors.push(r.obj); res.vendors++; });
            M.sheets.sets.rows.filter(r => ok(r) && r.obj).forEach(r => { const o = JSON.parse(JSON.stringify(r.obj)); const i = u.sets.findIndex(x => x.id === o.id); if (i >= 0) u.sets[i] = o; else u.sets.push(o); res.sets++; res.cmds += o.cmds.length; });
            // Befehle zu bereits vorhandenen Sets
            M.sheets.befehle.rows.filter(ok).forEach(r => {
                if (M.X.sets.has(r.setId) && M.X.sets.get(r.setId).obj) return;                                     // schon im neuen Set enthalten
                const L = C.set(r.setId); if (!L) return; const o = JSON.parse(JSON.stringify(r.obj));
                if (L.builtIn) { const e = u.ext[r.setId] = u.ext[r.setId] || {}; const inBase = safe(() => (global.SmartHomeCommandPacks || []).some(p => (p.sets || []).some(s => s.id === r.setId && (s.cmds || []).some(c => c.id === o.id))), false); if (inBase) { e.edit = e.edit || {}; e.edit[o.id] = o; } else { e.add = (e.add || []).filter(x => x.id !== o.id); e.add.push(o); } }
                else { const s = u.sets.find(x => x.id === r.setId); if (!s) return; const j = s.cmds.findIndex(x => x.id === o.id); if (j >= 0) s.cmds[j] = o; else s.cmds.push(o); }
                res.cmds++;
            });
            M.sheets.regeln.rows.filter(ok).forEach(r => { const o = JSON.parse(JSON.stringify(r.obj)); const i = u.rules.findIndex(x => x.id === o.id); if (i >= 0) u.rules[i] = o; else u.rules.push(o); res.rules++; });
        });
        if (SHL()) M.sheets.geraete.rows.filter(ok).forEach(r => { const d = SHL().addManual({ vendor: r.obj.vendor, name: r.obj.name, ip: r.obj.ip, model: r.obj.model, kind: r.obj.kind, mac: r.obj.mac, note: r.obj.note }); if (d) { addedDev.push(d.id); res.devices++; } });
        UNDO = { snap: snap, devices: addedDev, at: Date.now() }; return res;
    }
    function undo() {
        if (!UNDO) return false; const C = CMD(); C.user.save(UNDO.snap); if (SHL() && SHL().removeDevice) UNDO.devices.forEach(id => SHL().removeDevice(id)); UNDO = null; return true;
    }

    // ======================================================================
    // Oberfläche
    // ======================================================================
    function h(tag, props) {
        const e = doc.createElement(tag);
        if (props) Object.keys(props).forEach(k => { const v = props[k]; if (v === undefined || v === null || v === false) return; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'value') e.value = v; else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v); });
        for (let i = 2; i < arguments.length; i++) { const c = arguments[i]; if (c === null || c === undefined || c === false) continue; e.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c); }
        return e;
    }
    function toast(m) { const o = doc.getElementById('shi-toast'); if (o) o.remove(); const t = h('div', { id: 'shi-toast', class: 'shi-toast', role: 'status', text: m }); doc.body.appendChild(t); setTimeout(() => t.remove(), 5000); }
    function download(bytes, name) { const a = h('a', { href: URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })), download: name }); doc.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800); }
    function injectStyles() {
        if (doc.getElementById('shi-style')) return;
        const st = h('style', { id: 'shi-style' });
        st.textContent = [
            '.shi-ov,.shi-ov *{box-sizing:border-box}',
            '.shi-ov{--r:255,40,40;--acc:#4a90e2;--ok:#3ddc84;--warn:#ffb84d;--bad:#ff6b6b;--mono:Consolas,"Courier New",monospace;--sans:"Segoe UI",system-ui,Roboto,Arial,sans-serif;position:fixed;inset:0;z-index:2147482000;display:flex;align-items:center;justify-content:center;pointer-events:none;font-family:var(--sans);color:#eee;text-align:left}',
            '.shi-box{position:relative;display:flex;flex-direction:column;width:min(1180px,97vw);height:min(90vh,820px);min-width:640px;min-height:440px;resize:both;overflow:hidden;pointer-events:auto;outline:none;background:radial-gradient(1200px 400px at 0 0,rgba(120,0,0,.22),transparent 60%),linear-gradient(180deg,#0d0707,#060404);border:1px solid rgba(var(--r),.34);border-radius:14px;box-shadow:0 0 0 1px rgba(0,0,0,.75),0 32px 100px rgba(0,0,0,.92),0 0 60px rgba(var(--r),.2)}.shi-box.shw-drag{opacity:.97;box-shadow:0 0 0 1px rgba(255,90,90,.6),0 44px 130px rgba(0,0,0,.95),0 0 80px rgba(var(--r),.32)}',
            '.shi-head{display:flex;align-items:center;gap:14px;padding:14px 18px;border-bottom:1px solid rgba(var(--r),.2);background:linear-gradient(180deg,rgba(255,255,255,.03),transparent)}.shi-logo{width:38px;height:38px;border-radius:10px;display:grid;place-items:center;font-size:20px;background:rgba(var(--r),.14);border:1px solid rgba(var(--r),.38);flex:none}.shi-head h2{margin:0;font:700 18px var(--mono);color:#fff;text-shadow:0 0 8px rgba(var(--r),.35)}.shi-head .sub{font-size:12px;opacity:.62;margin-top:2px}.shi-head .grow{flex:1;min-width:0}',
            '.shi-x{border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#fff;width:36px;height:36px;border-radius:10px;font-size:20px;cursor:pointer;padding:0}.shi-x:hover{background:rgba(var(--r),.25)}',
            '.shi-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid rgba(var(--r),.32);background:rgba(40,0,0,.45);color:#e8e8e8;border-radius:8px;padding:9px 15px;cursor:pointer;font:13px/1.2 var(--mono);margin:0;white-space:nowrap;text-decoration:none}.shi-btn:hover{background:rgba(90,0,0,.6);color:#fff}.shi-btn:disabled{opacity:.4;cursor:not-allowed}.shi-btn.pri{background:linear-gradient(180deg,rgba(220,30,30,.55),rgba(150,10,10,.55));border-color:rgba(255,90,90,.75);color:#fff;font-weight:700;box-shadow:0 0 14px rgba(var(--r),.25)}.shi-btn.ghost{background:transparent;border-color:rgba(255,255,255,.18)}.shi-btn.ok{border-color:rgba(61,220,132,.5);color:#b9f5d2;background:rgba(61,220,132,.1)}.shi-btn.sm{padding:5px 10px;font-size:12px}',
            '.shi-box :focus-visible{outline:2px solid var(--acc);outline-offset:2px}',
            '.shi-steps{display:flex;gap:0;padding:12px 18px 0}.shi-step{display:flex;align-items:center;gap:9px;padding:8px 14px 10px;font:13px var(--mono);color:#999;border-bottom:2px solid rgba(255,255,255,.1);flex:1}.shi-step .no{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;border:1px solid rgba(255,255,255,.25);font-weight:700;flex:none}.shi-step.on{color:#fff;border-bottom-color:var(--acc)}.shi-step.on .no{background:rgba(74,144,226,.3);border-color:var(--acc)}.shi-step.done{color:#b9f5d2;border-bottom-color:rgba(61,220,132,.6)}.shi-step.done .no{background:rgba(61,220,132,.25);border-color:rgba(61,220,132,.7)}',
            '.shi-body{flex:1;min-height:0;overflow-y:auto;padding:18px}',
            '.shi-two{display:grid;grid-template-columns:1fr 1fr;gap:16px}.shi-card{border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);border-radius:14px;padding:16px 18px}.shi-card h3{margin:0 0 6px;font:700 13px var(--mono);letter-spacing:.06em;text-transform:uppercase;color:#ddd}.shi-card p{font-size:13px;line-height:1.5;opacity:.82;margin:6px 0}.shi-card .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center}',
            '.shi-drop{border:2px dashed rgba(255,255,255,.25);border-radius:16px;padding:34px 20px;text-align:center;cursor:pointer;background:rgba(255,255,255,.02);transition:border-color .15s,background .15s}.shi-drop:hover,.shi-drop.over{border-color:var(--acc);background:rgba(74,144,226,.1)}.shi-drop .big{font-size:42px}.shi-drop b{display:block;font:700 15px var(--mono);margin:6px 0 3px}.shi-drop small{opacity:.65}',
            '.shi-sheets{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;margin-top:10px}.shi-sheet{border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:8px 10px;font-size:12.5px;background:rgba(255,255,255,.02)}.shi-sheet b{display:block;font:700 12.5px var(--mono);margin-bottom:2px}.shi-sheet span{opacity:.7}',
            '.shi-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:12px}.shi-tile{border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:10px 12px;background:rgba(255,255,255,.03)}.shi-tile .v{font:700 22px var(--mono);color:#fff}.shi-tile .t{font-size:12px;opacity:.7}.shi-tile.ok .v{color:#b9f5d2}.shi-tile.warn .v{color:#ffd59a}.shi-tile.err .v{color:#ffb3b3}.shi-tile.zero{opacity:.5}',
            '.shi-tabs{display:flex;gap:2px;border-bottom:1px solid rgba(255,255,255,.12);overflow-x:auto;margin-bottom:10px}.shi-tab{position:relative;background:transparent;border:0;color:#aaa;padding:9px 13px;font:13px var(--mono);cursor:pointer;white-space:nowrap;margin:0}.shi-tab:hover{color:#fff}.shi-tab[aria-selected="true"]{color:var(--acc);font-weight:700}.shi-tab[aria-selected="true"]:after{content:"";position:absolute;left:6px;right:6px;bottom:-1px;height:2px;background:var(--acc)}.shi-tab .n{margin-left:6px;font-size:11px;opacity:.7}.shi-tab .e{margin-left:4px;color:#ff8a8a}',
            '.shi-tool{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px}.shi-in{background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.18);color:#fff;border-radius:8px;padding:8px 10px;font:13.5px var(--sans);margin:0;min-width:0}.shi-in:focus{outline:none;border-color:var(--acc)}select.shi-in option{background:#140d0d}',
            '.shi-fchip{border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.05);color:#ddd;border-radius:999px;padding:5px 12px;font:12.5px var(--mono);cursor:pointer}.shi-fchip.on{background:rgba(74,144,226,.24);border-color:var(--acc);color:#fff}',
            '.shi-tw{border:1px solid rgba(255,255,255,.1);border-radius:12px;overflow:auto;background:rgba(0,0,0,.25)}.shi-t{border-collapse:collapse;width:100%;font-size:13px}.shi-t th{position:sticky;top:0;background:#140a0a;text-align:left;font:600 11px var(--mono);letter-spacing:.06em;text-transform:uppercase;opacity:.85;padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.14);white-space:nowrap}.shi-t td{padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.06);vertical-align:top;overflow-wrap:anywhere}.shi-t tr.err td{background:rgba(255,60,60,.06)}.shi-t tr.warn td{background:rgba(255,184,77,.05)}.shi-t tr.skip td{opacity:.6}.shi-t td.m{font:12px var(--mono);opacity:.85}',
            '.shi-st{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;font-weight:700;font-size:14px}.shi-st.ok{background:rgba(61,220,132,.2);color:#b9f5d2}.shi-st.warn{background:rgba(255,184,77,.22);color:#ffd59a}.shi-st.err{background:rgba(255,90,90,.24);color:#ffb3b3}.shi-st.skip{background:rgba(255,255,255,.1);color:#bbb}',
            '.shi-kind{display:inline-block;font:600 10.5px var(--mono);padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.09);color:#ccc;margin-left:6px}.shi-msg{margin:0;padding:0;list-style:none;font-size:12.5px}.shi-msg li{margin:0 0 3px}.shi-msg li.e{color:#ffb3b3}.shi-msg li.w{color:#ffd59a}',
            '.shi-pr td{background:rgba(255,255,255,.04)!important}.shi-pr .box{padding:6px 4px}',
            '.shi-foot{display:flex;align-items:center;gap:10px;padding:12px 18px;border-top:1px solid rgba(255,255,255,.1);flex-wrap:wrap}.shi-foot .grow{flex:1;min-width:140px;font-size:13px}',
            '.shi-callout{border-radius:10px;padding:10px 12px;font-size:13px;line-height:1.5;border:1px solid rgba(255,184,77,.4);background:rgba(255,184,77,.07);margin-bottom:12px}.shi-callout.bad{border-color:rgba(255,107,107,.45);background:rgba(255,80,80,.08)}.shi-callout.ok{border-color:rgba(61,220,132,.4);background:rgba(61,220,132,.07)}',
            '.shi-done{text-align:center;padding:30px 10px}.shi-done .big{font-size:56px}.shi-done h3{font:700 20px var(--mono);margin:8px 0}.shi-done .sum{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin:14px 0}',
            '.shi-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483600;background:rgba(14,8,8,.96);color:#fff;border:1px solid rgba(255,60,60,.35);border-radius:10px;padding:10px 16px;font:13px Consolas,monospace;box-shadow:0 8px 30px rgba(0,0,0,.6);max-width:92vw}',
            '@media(max-width:860px){.shi-two{grid-template-columns:1fr}.shi-steps .lbl{display:none}}',
            '@media(max-width:600px){.shi-ov{align-items:stretch}.shi-box{width:100vw;height:100dvh;max-width:100vw;min-width:0;border-radius:0;resize:none}}'
        ].join('\n'); doc.head.appendChild(st);
    }

    const S = { win: null, step: 1, model: null, fileName: '', tab: 'befehle', filter: 'all', q: '', result: null, busy: '', err: '', probes: {}, opts: { builtIn: false, devices: true } };
    const RUNST = { res: {} };
    function open() {
        injectStyles(); if (S.win && S.win.ov.isConnected) { S.win.box.focus(); return; }
        Object.assign(S, { step: 1, model: null, fileName: '', filter: 'all', q: '', result: null, busy: '', err: '', probes: {} });
        const opener = doc.activeElement, ov = h('div', { class: 'shi-ov' }), box = h('div', { class: 'shi-box', role: 'dialog', 'aria-label': 'Excel-Import', tabindex: '-1' });
        const x = h('button', { class: 'shi-x', type: 'button', 'aria-label': 'Schließen', title: 'Schließen (Esc)', text: '×' });
        const head = h('div', { class: 'shi-head' }, h('div', { class: 'shi-logo', 'aria-hidden': 'true', text: '📊' }), h('div', { class: 'grow' }, h('h2', { text: 'Excel-Import' }), h('div', { class: 'sub', text: 'Befehle, Hersteller, Erkennungsregeln und Geräte aus einer Tabelle übernehmen' })), x);
        const main = h('div', { class: 'shi-main', style: 'display:flex;flex-direction:column;flex:1;min-height:0' });
        box.append(head, main); ov.appendChild(box); doc.body.appendChild(ov);
        const win = global.SmartHomeWin ? global.SmartHomeWin.attach(ov, box, head, 'shi.import') : null;
        const close = () => { if (!ov.parentNode) return; ov.remove(); if (win) win.detach(); S.win = null; try { if (opener && opener.isConnected) opener.focus(); } catch (e) { /* ignore */ } };
        box.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !doc.querySelector('.smc-menu')) { ev.stopPropagation(); close(); } });
        x.addEventListener('click', close); S.win = { ov: ov, box: box, main: main, close: close }; render(); setTimeout(() => { try { box.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 0);
    }
    function stepsBar() {
        const L = [['Datei', 1], ['Prüfen', 2], ['Übernehmen', 3]];
        return h('div', { class: 'shi-steps' }, ...L.map(([t, n]) => h('div', { class: 'shi-step' + (S.step === n ? ' on' : (S.step > n ? ' done' : '')), 'aria-current': S.step === n ? 'step' : 'false' }, h('span', { class: 'no', text: S.step > n ? '✓' : String(n) }), h('span', { class: 'lbl', text: t }))));
    }
    function render() {
        const w = S.win; if (!w || !w.ov.isConnected) return; const fk = doc.activeElement && w.main.contains(doc.activeElement) ? doc.activeElement.getAttribute('data-fk') : null;
        w.main.replaceChildren(stepsBar(), S.step === 1 ? viewFile() : (S.step === 2 ? viewCheck() : viewDone()));
        if (fk) { const n = w.main.querySelector('[data-fk="' + fk + '"]'); if (n) { try { n.focus({ preventScroll: true }); if (n.setSelectionRange && n.value !== undefined) n.setSelectionRange(n.value.length, n.value.length); } catch (e) { /* ignore */ } } }
    }
    function viewFile() {
        const body = h('div', { class: 'shi-body' });
        if (S.err) body.append(h('div', { class: 'shi-callout bad', role: 'alert', text: S.err }));
        if (!CMD()) body.append(h('div', { class: 'shi-callout bad', text: 'Die Befehlsbibliothek (smarthome.commands.js) ist nicht geladen – der Import kann nichts übernehmen.' }));
        const dz = h('div', { class: 'shi-drop', tabindex: '0', role: 'button', 'aria-label': 'Excel- oder CSV-Datei auswählen', 'data-fk': 'drop' }, h('div', { class: 'big', text: '📥' }), h('b', { text: S.busy ? S.busy : 'Excel- oder CSV-Datei hierher ziehen' }), h('small', { text: 'oder klicken zum Auswählen (.xlsx, .csv)' }));
        const file = h('input', { type: 'file', accept: '.xlsx,.xlsm,.csv,.txt', style: 'display:none', 'aria-hidden': 'true' });
        const pick = () => file.click(); dz.addEventListener('click', pick); dz.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
        file.addEventListener('change', () => { if (file.files[0]) load(file.files[0]); file.value = ''; });
        ['dragenter', 'dragover'].forEach(n => dz.addEventListener(n, e => { e.preventDefault(); dz.classList.add('over'); })); ['dragleave', 'drop'].forEach(n => dz.addEventListener(n, e => { e.preventDefault(); dz.classList.remove('over'); }));
        dz.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) load(f); });
        const left = h('div', { class: 'shi-card' }, h('h3', { text: '1 · Vorlage' }), h('p', { text: 'Die Vorlage enthält für jede Art von Angabe ein Blatt mit Spalten, Auswahllisten und einem Beispiel. Du musst nicht alle Blätter ausfüllen – ein Blatt genügt.' }),
            h('div', { class: 'row' }, h('button', { class: 'shi-btn pri', type: 'button', 'data-fk': 'tpl', text: '⬇ Vorlage herunterladen (.xlsx)', onclick: () => { try { download(buildTemplate(), 'smarthome-import-vorlage.xlsx'); } catch (e) { S.err = e.message; render(); } } })),
            h('p', { style: 'margin-top:16px', text: 'Oder die vorhandene Bibliothek als Ausgangspunkt exportieren – so siehst du, wie bestehende Sets aufgebaut sind:' }),
            h('label', { class: 'row', style: 'margin-top:4px;font-size:13px;cursor:pointer' }, h('input', { type: 'checkbox', checked: S.opts.builtIn ? true : undefined, onchange: e => { S.opts.builtIn = e.target.checked; } }), 'auch die mitgelieferten Sets (Shelly, Tasmota …)'),
            h('label', { class: 'row', style: 'margin-top:0;font-size:13px;cursor:pointer' }, h('input', { type: 'checkbox', checked: S.opts.devices ? true : undefined, onchange: e => { S.opts.devices = e.target.checked; } }), 'Geräte aus dem Inventar'),
            h('div', { class: 'row' }, h('button', { class: 'shi-btn', type: 'button', 'data-fk': 'exp', disabled: !CMD(), text: '⬇ Bibliothek exportieren (.xlsx)', onclick: () => { try { download(exportLibrary(S.opts), 'smarthome-bibliothek.xlsx'); } catch (e) { S.err = e.message; render(); } } })));
        const right = h('div', { class: 'shi-card' }, h('h3', { text: '2 · Ausgefüllte Datei einlesen' }), dz, file, h('p', { style: 'margin-top:10px', text: 'Nichts wird verändert, bevor du im nächsten Schritt auf „Übernehmen“ klickst.' }));
        body.append(h('div', { class: 'shi-two' }, left, right), h('div', { class: 'shi-card', style: 'margin-top:16px' }, h('h3', { text: 'Was lässt sich importieren?' }), h('div', { class: 'shi-sheets' }, ...SHEETS.map(s => h('div', { class: 'shi-sheet' }, h('b', { text: s.icon + ' ' + s.name }), h('span', { text: s.what })))),
            h('p', { style: 'margin-top:12px', text: 'Tipp: Zeilen, die in der ersten Zelle mit # beginnen, sind Kommentare und werden ignoriert. Passwörter gehören nicht in die Datei.' })));
        return body;
    }
    async function load(file) {
        S.err = ''; S.busy = 'Lese „' + file.name + '“ …'; render();
        try {
            const buf = await file.arrayBuffer(), name = file.name || ''; let wb;
            if (/\.(xlsx|xlsm)$/i.test(name) || (new Uint8Array(buf.slice(0, 2))[0] === 0x50 && new Uint8Array(buf.slice(0, 2))[1] === 0x4B)) wb = await parseXlsx(buf);
            else if (/\.(csv|txt)$/i.test(name)) wb = parseCsv(dec(new Uint8Array(buf)), name.replace(/\.[^.]+$/, ''));
            else throw new Error('Dieses Dateiformat wird nicht unterstützt. Bitte eine .xlsx- oder .csv-Datei wählen.');
            const M = analyze(wb); if (!M.any) throw new Error('In der Datei wurde keine passende Tabelle gefunden. Die Spaltenüberschriften müssen denen der Vorlage entsprechen (z. B. „Set-ID“, „Befehl-ID“, „Name“).');
            S.model = M; S.fileName = name; S.busy = ''; S.step = 2; S.probes = {}; S.tab = (SHEETS.find(s => M.sheets[s.id].rows.length) || SHEETS[2]).id; S.filter = M.counts.err || M.counts.warn ? 'problems' : 'all'; S.q = '';
        } catch (e) { S.busy = ''; S.err = (e && e.message) || 'Die Datei konnte nicht gelesen werden.'; }
        render();
    }
    function cellsFor(sid, r) {
        const c = r.cells; switch (sid) {
            case 'hersteller': return [c.id, c.name, c.icon]; case 'sets': return [c.id, c.vendor, c.name, [c.proto || 'http', c.port, c.auth].filter(Boolean).join(' · ')]; case 'befehle': return [c.set + ' › ' + c.id, c.name, [c.risk || '–', c.method || 'GET'].join(' · '), c.path];
            case 'parameter': return [c.set + ' › ' + c.cmd, c.k, c.label, [c.type || 'Text', c.def !== '' ? '= ' + c.def : ''].filter(Boolean).join(' ')]; case 'variablen': return [c.set, c.k, c.label, c.scope || 'je Gerät']; case 'regeln': return [c.id, c.name, c.set, c.mode || 'automatisch'];
            case 'bedingungen': return [c.rule, c.f, c.op, c.v]; case 'geraete': return [c.name, c.vendor, c.ip, [c.model, c.kind].filter(Boolean).join(' · ')]; default: return [];
        }
    }
    const HEADS = { hersteller: ['ID', 'Name', 'Symbol'], sets: ['Set-ID', 'Hersteller', 'Name', 'Zugang'], befehle: ['Set › Befehl', 'Name', 'Risiko · Methode', 'Adresse / Thema'], parameter: ['Set › Befehl', 'Schlüssel', 'Bezeichnung', 'Typ'], variablen: ['Set', 'Schlüssel', 'Bezeichnung', 'Art'], regeln: ['Regel-ID', 'Name', 'Set', 'Wirkung'], bedingungen: ['Regel', 'Feld', 'Operator', 'Wert'], geraete: ['Name', 'Hersteller', 'IP-Adresse', 'Modell · Art'] };
    function viewCheck() {
        const M = S.model, c = M.counts, wrap = h('div', { style: 'display:flex;flex-direction:column;flex:1;min-height:0' }), body = h('div', { class: 'shi-body' });
        M.problems.forEach(p => body.append(h('div', { class: 'shi-callout bad', role: 'alert', text: p })));
        body.append(h('div', { class: 'shi-tiles' }, ...[['', c.total, 'Zeilen gelesen'], ['ok', c.ok, 'bereit'], ['warn', c.warn, 'mit Hinweis'], ['err', c.err, 'Fehler – nicht übernommen'], ['', c.skip, 'übersprungen']].map(t => h('div', { class: 'shi-tile ' + t[0] + (t[1] ? '' : ' zero') }, h('div', { class: 'v', text: String(t[1]) }), h('div', { class: 't', text: t[2] })))));
        body.append(h('div', { class: 'shi-tabs', role: 'tablist' }, ...SHEETS.filter(s => M.sheets[s.id].present).map(s => { const e = M.sheets[s.id], bad = e.rows.filter(r => r.status === 'err').length; return h('button', { class: 'shi-tab', type: 'button', role: 'tab', 'data-fk': 'tab:' + s.id, 'aria-selected': S.tab === s.id ? 'true' : 'false', onclick: () => { S.tab = s.id; render(); } }, s.icon + ' ' + s.name, h('span', { class: 'n', text: String(e.rows.length) }), bad ? h('span', { class: 'e', text: '● ' + bad }) : null); })));
        const q = h('input', { class: 'shi-in', type: 'search', placeholder: 'Zeilen durchsuchen …', 'aria-label': 'Zeilen durchsuchen', 'data-fk': 'q', value: S.q, style: 'flex:1;min-width:160px' }); let qt = 0; q.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { S.q = q.value; render(); }, 180); });
        body.append(h('div', { class: 'shi-tool' }, h('button', { class: 'shi-fchip' + (S.filter === 'all' ? ' on' : ''), type: 'button', 'aria-pressed': S.filter === 'all' ? 'true' : 'false', text: 'Alle', onclick: () => { S.filter = 'all'; render(); } }), h('button', { class: 'shi-fchip' + (S.filter === 'problems' ? ' on' : ''), type: 'button', 'aria-pressed': S.filter === 'problems' ? 'true' : 'false', text: 'Nur Probleme (' + (c.err + c.warn + c.skip) + ')', onclick: () => { S.filter = 'problems'; render(); } }), q,
            c.err + c.warn + c.skip ? h('button', { class: 'shi-btn sm ghost', type: 'button', text: '📋 Problemliste kopieren', onclick: copyProblems }) : null));
        const e = M.sheets[S.tab]; const q2 = S.q.trim().toLowerCase();
        const rows = e.rows.filter(r => (S.filter === 'all' || r.status !== 'ok') && (!q2 || (Object.values(r.cells).join(' ') + ' ' + r.msgs.join(' ')).toLowerCase().indexOf(q2) >= 0));
        const tw = h('div', { class: 'shi-tw' }), t = h('table', { class: 'shi-t' }), th = h('tr', null, h('th', { text: '' }), h('th', { text: 'Zeile' }), ...(HEADS[S.tab] || []).map(x => h('th', { text: x })), h('th', { text: 'Hinweise' }), S.tab === 'befehle' ? h('th', { text: '' }) : null);
        t.append(h('thead', null, th)); const tb = h('tbody'); t.append(tb);
        if (!rows.length) tb.append(h('tr', null, h('td', { colspan: '9', style: 'text-align:center;opacity:.7;padding:26px', text: e.rows.length ? (S.filter === 'problems' ? 'Hier gibt es keine Probleme. 🎉' : 'Keine Zeile gefunden.') : 'Dieses Blatt enthält keine Zeilen.' })));
        const ICON = { ok: '✓', warn: '⚠', err: '✗', skip: '⏭' }, TITLE = { ok: 'bereit', warn: 'mit Hinweis', err: 'Fehler: wird nicht übernommen', skip: 'übersprungen' };
        rows.forEach(r => {
            const tr = h('tr', { class: r.status }, h('td', null, h('span', { class: 'shi-st ' + r.status, title: TITLE[r.status], role: 'img', 'aria-label': TITLE[r.status], text: ICON[r.status] })), h('td', { class: 'm', text: String(r.n) }),
                ...cellsFor(S.tab, r).map((v, i) => h('td', null, v, i === 0 && r.kind !== 'neu' && ok(r) ? h('span', { class: 'shi-kind', text: r.kind }) : null)),
                h('td', null, h('ul', { class: 'shi-msg' }, ...r.msgs.filter(Boolean).map(m => h('li', { class: r.status === 'err' || r.status === 'skip' ? 'e' : 'w', text: m })))));
            if (S.tab === 'befehle') tr.append(h('td', null, ok(r) && SHL() ? h('button', { class: 'shi-btn sm', type: 'button', text: S.probes[r.n] ? '▾ Probelauf' : '▶ Probelauf', title: 'Diesen Befehl an einem echten Gerät ausprobieren (noch nicht gespeichert)', onclick: () => { S.probes[r.n] = !S.probes[r.n]; render(); } }) : null));
            tb.append(tr); if (S.tab === 'befehle' && S.probes[r.n] && ok(r)) tb.append(probeRow(r));
        });
        tw.append(t); body.append(tw);
        const foot = h('div', { class: 'shi-foot' }, h('button', { class: 'shi-btn ghost', type: 'button', text: '← Andere Datei', onclick: () => { S.step = 1; S.model = null; render(); } }),
            h('div', { class: 'grow' }, h('b', { text: c.will + ' Zeile' + (c.will === 1 ? '' : 'n') + ' werden übernommen' }), c.err ? h('span', { style: 'color:#ffb3b3', text: ' · ' + c.err + ' fehlerhafte nicht' }) : null, ' – aus „' + S.fileName + '“'),
            h('button', { class: 'shi-btn pri', type: 'button', 'data-fk': 'go', disabled: !c.will || !CMD(), text: '✔ ' + c.will + ' übernehmen', onclick: doCommit }));
        wrap.append(body, foot); return wrap;
    }
    function copyProblems() {
        const M = S.model, L = []; SHEETS.forEach(s => M.sheets[s.id].rows.forEach(r => { if (r.status !== 'ok') L.push('[' + s.name + ' · Zeile ' + r.n + '] ' + ({ warn: 'Hinweis', err: 'FEHLER', skip: 'übersprungen' }[r.status]) + ': ' + r.msgs.join(' ')); })); M.problems.forEach(p => L.unshift(p));
        const t = L.join('\n'); try { global.navigator.clipboard.writeText(t).then(() => toast('Problemliste kopiert.'), () => toast('Kopieren nicht möglich.')); } catch (e) { toast('Kopieren nicht möglich.'); }
    }
    /** Probelauf: der noch nicht gespeicherte Befehl wird an einem Gerät ausgeführt (mit allen Sicherheitsabfragen) */
    function probeRow(r) {
        const C = CMD(); const sr = S.model.X.sets.get(r.setId), setObj = sr && sr.obj ? sr.obj : (C && C.set(r.setId)); const tr = h('tr', { class: 'shi-pr' }), td = h('td', { colspan: '9' }), box = h('div', { class: 'box' }); tr.append(td); td.append(box);
        if (!setObj || !C || !C.makeRunner) { box.append(h('div', { class: 'shl-note', text: 'Der Probelauf ist nicht verfügbar.' })); return tr; }
        const vendor = setObj.vendor, devs = SHL().devices().filter(d => !d.hidden), sorted = devs.slice().sort((a, b) => ((b.vendor || 'shelly') === vendor) - ((a.vendor || 'shelly') === vendor));
        const sel = h('select', { class: 'shi-in', 'aria-label': 'Gerät für den Probelauf', style: 'max-width:340px' }, h('option', { value: '', text: '— Gerät wählen —' }), ...sorted.map(d => h('option', { value: d.id, text: (d.custom || d.name || d.modelName || d.id) + ' · ' + (d.ip || '?') + ' (' + (d.vendor || 'shelly') + ')' })));
        const cmdObj = JSON.parse(JSON.stringify(r.obj)); let dev = null, runner = null; const holder = h('span'), rbox = h('div');
        const mk = () => { holder.replaceChildren(); rbox.replaceChildren(); if (!dev) return; const full = Object.assign({}, setObj, { cmds: (setObj.cmds || []).concat([cmdObj]) }); runner = C.makeRunner({ set: () => full, cmd: () => cmdObj, dev: () => dev, vals: () => ({}), key: 'imp:' + r.n, st: RUNST, record: false }); holder.append(runner.btn); rbox.append(runner.box); };
        sel.addEventListener('change', () => { dev = devs.find(d => d.id === sel.value) || null; mk(); });
        box.append(h('div', { class: 'shi-tool', style: 'margin:0' }, h('span', { style: 'font-size:12.5px;opacity:.8', text: 'Probelauf mit:' }), sel, holder, h('span', { style: 'font-size:12px;opacity:.65', text: 'Sendet den Befehl mit den Standardwerten. Gespeichert wird erst beim Übernehmen.' })), rbox); return tr;
    }
    function doCommit() {
        try { const res = commit(S.model); S.result = res; S.step = 3; } catch (e) { S.err = e.message || 'Die Übernahme ist fehlgeschlagen.'; S.step = 1; }
        render();
    }
    function viewDone() {
        const r = S.result || {}, body = h('div', { class: 'shi-body' });
        const part = (n, t) => h('div', { class: 'shi-tile ok' + (n ? '' : ' zero') }, h('div', { class: 'v', text: String(n) }), h('div', { class: 't', text: t }));
        body.append(h('div', { class: 'shi-done' }, h('div', { class: 'big', text: '✅' }), h('h3', { text: 'Übernommen' }), h('p', { style: 'opacity:.75;margin:0', text: 'Alles ist gespeichert und sofort in der Befehlsbibliothek und im Geräteinventar sichtbar.' }), h('div', { class: 'sum' }, part(r.vendors || 0, 'Hersteller'), part(r.sets || 0, 'Sets'), part(r.cmds || 0, 'Befehle'), part(r.rules || 0, 'Regeln'), part(r.devices || 0, 'Geräte'))));
        body.append(h('div', { class: 'shi-callout' + (UNDO ? '' : ' ok'), text: UNDO ? 'Nicht wie gedacht? „Rückgängig“ stellt den Stand von vorhin wieder her (Bibliothek und neu angelegte Geräte).' : 'Rückgängig ist nicht mehr möglich.' }));
        const foot = h('div', { class: 'shi-foot' }, h('button', { class: 'shi-btn', type: 'button', 'data-fk': 'undo', disabled: !UNDO, text: '↶ Rückgängig', onclick: () => { if (undo()) { toast('Zurückgesetzt auf den Stand vor dem Import.'); S.step = 1; S.model = null; S.result = null; render(); } } }), h('div', { class: 'grow' }),
            h('button', { class: 'shi-btn ghost', type: 'button', text: 'Weitere Datei importieren', onclick: () => { S.step = 1; S.model = null; S.result = null; render(); } }), h('button', { class: 'shi-btn pri', type: 'button', text: 'Fertig', onclick: () => S.win && S.win.close() }));
        return h('div', { style: 'display:flex;flex-direction:column;flex:1;min-height:0' }, body, foot);
    }

    global.SmartHomeImport = { version: VERSION, open: open, buildTemplate: buildTemplate, exportLibrary: exportLibrary, parseXlsx: parseXlsx, parseCsv: parseCsv, analyze: analyze, commit: commit, undo: undo, schema: SHEETS, _state: S };
})(window);
