/* ============================================================================
 * smarthome.commandpacks.js  –  Befehls-Pakete (Daten) für die Befehlsbibliothek (Version 1.0)
 *
 * Einbindung (VOR smarthome.commands.js oder danach – beides geht):   <script src="smarthome.commandpacks.js"></script>
 *
 * Diese Datei enthält nur DATEN: Hersteller, Befehls-Sets und Erkennungsregeln. Sie lässt sich beliebig erweitern; eigene Befehle,
 * Sets und Regeln legt man bequem im Editor an (📚 Befehlsbibliothek) – sie werden im Browser gespeichert und mit dem JSON gesichert.
 *
 * Aufbau
 *   Hersteller  { id, name, icon, color, url, desc }
 *   Set         { id, vendor, name, desc, proto:'http'|'mqtt', scheme, port, host, auth, tls, headers, vars:[…], src, cmds:[…] }
 *   Befehl      { id, name, cat, risk:'read'|'write'|'danger', method, path | topic+payload, body, params:[…], note, unv }
 *   Regel       { id, vendor, name, set, mode:'auto'|'suggest', when:[{f,op,v}] }
 *
 * Platzhalter in Pfad, Body, Topic und Kopfzeilen:  {ip} {mac} {macl} {devid} {name} {host}  sowie Parameter {ch} und Variablen des Sets.
 *   [? … ?]  = optionaler Block: erscheint nur, wenn alle Platzhalter darin einen Wert haben.
 *
 * Quellen: Hersteller-Dokumentation (siehe "src" je Set). Befehle mit unv:true konnten beim Erstellen NICHT in der Dokumentation
 * nachgelesen werden (nach bestem Wissen) und sind in der Oberfläche mit ◔ markiert – bitte einmal ausprobieren.
 * ========================================================================== */
(function (global) {
    'use strict';
    const PACK_VERSION = '1.0';

    // ---------------------------------------------------------------- Bausteine
    const L = (id, name, cat, risk, method, path, params, o) => Object.assign({ id: id, name: name, cat: cat, risk: risk, method: method || 'GET', path: path, params: params || [] }, o || {});
    const M = (id, name, cat, risk, topic, payload, params, o) => Object.assign({ id: id, name: name, cat: cat, risk: risk, proto: 'mqtt', topic: topic, payload: payload === undefined ? '' : payload, params: params || [] }, o || {});
    const ch = (of, label) => ({ k: 'ch', label: label || 'Kanal', type: 'channel', of: of, def: 0 });
    const num = (k, label, min, max, def, unit, o) => Object.assign({ k: k, label: label, type: 'int', min: min, max: max, def: def, unit: unit || '' }, o || {});
    const opt = (k, label, min, max, unit) => ({ k: k, label: label, type: 'int', min: min, max: max, def: '', unit: unit || '', opt: true });
    const bool = (k, label, def) => ({ k: k, label: label, type: 'bool', def: !!def });
    const txt = (k, label, def, hint) => ({ k: k, label: label, type: 'text', def: def || '', hint: hint || '' });
    const sel = (k, label, options, def) => ({ k: k, label: label, type: 'enum', options: options, def: def === undefined ? options[0][0] : def });
    const col = (k, label, def) => ({ k: k, label: label, type: 'color', def: def || '#ff8800' });
    const R = (id, vendor, name, set, when, mode) => ({ id: id, vendor: vendor, name: name, set: set, when: when, mode: mode || 'auto' });
    const w = (f, op, v) => ({ f: f, op: op, v: v });
    const SH = w('vendor', 'is', 'shelly');

    // ================================================================ SHELLY
    const G2 = 'https://shelly-api-docs.shelly.cloud/gen2/ComponentsAndServices/';
    const G1 = 'https://shelly-api-docs.shelly.cloud/gen1/';
    const sw = '/rpc/Switch.', li = '/rpc/Light.', co = '/rpc/Cover.', rg = '/rpc/RGB.';
    const dimOpts = [['', 'Standard']];

    const shellySets = [
        // ---------------- Gen2+ ----------------
        { id: 'shelly.gen2.switch', vendor: 'shelly', name: 'Gen2+ · Schalter / Relais', desc: 'Komponente „Switch“: Relais-Ausgänge von Plus, Pro, Gen3 und Gen4 (1/1PM/2PM, Plug S, Mini …). Bei Geräten mit Messung liefert Switch.GetStatus auch Leistung und Energie.', src: G2 + 'Switch', auth: 'digest', cmds: [
            L('on', 'Einschalten', 'steuern', 'write', 'GET', sw + 'Set?id={ch}&on=true[?&toggle_after={t}?]', [ch('switch'), opt('t', 'Danach zurückschalten nach', 1, 86400, 'Sek.')], { note: 'Mit „toggle_after“ schaltet das Gerät nach der Zeit selbst wieder zurück.' }),
            L('off', 'Ausschalten', 'steuern', 'write', 'GET', sw + 'Set?id={ch}&on=false[?&toggle_after={t}?]', [ch('switch'), opt('t', 'Danach zurückschalten nach', 1, 86400, 'Sek.')]),
            L('toggle', 'Umschalten', 'steuern', 'write', 'GET', sw + 'Toggle?id={ch}', [ch('switch')]),
            L('set', 'Ein-/Ausschalten (wählbar)', 'steuern', 'write', 'GET', sw + 'Set?id={ch}&on={on}', [ch('switch'), bool('on', 'Ein', true)]),
            L('all_on', 'Alle Kanäle einschalten', 'steuern', 'write', 'GET', sw + 'SetAll?on=true', [], { unv: true, note: 'Nur bei Geräten mit mehreren Schaltern.' }),
            L('all_off', 'Alle Kanäle ausschalten', 'steuern', 'write', 'GET', sw + 'SetAll?on=false', [], { unv: true }),
            L('status', 'Status lesen (an/aus, Leistung, Energie)', 'status', 'read', 'GET', sw + 'GetStatus?id={ch}', [ch('switch')]),
            L('config', 'Einstellungen lesen', 'status', 'read', 'GET', sw + 'GetConfig?id={ch}', [ch('switch')]),
            L('rename', 'Kanal umbenennen', 'konfig', 'write', 'GET', sw + 'SetConfig?id={ch}&config.name={n}', [ch('switch'), txt('n', 'Neuer Name', '', 'z. B. Stehlampe')]),
            L('init', 'Zustand nach Netz-Rückkehr festlegen', 'konfig', 'write', 'GET', sw + 'SetConfig?id={ch}&config.initial_state={v}', [ch('switch'), sel('v', 'Zustand', [['off', 'aus'], ['on', 'an'], ['restore_last', 'wie zuletzt'], ['match_input', 'wie Eingang']])], { unv: true }),
            L('inmode', 'Eingangs-Modus (Taster/Schalter)', 'konfig', 'write', 'GET', sw + 'SetConfig?id={ch}&config.in_mode={m}', [ch('switch'), sel('m', 'Modus', [['momentary', 'Taster'], ['follow', 'Schalter folgen'], ['flip', 'Schalter umlegen'], ['detached', 'abgekoppelt']])], { unv: true }),
            L('autooff', 'Automatisch ausschalten nach …', 'konfig', 'write', 'GET', sw + 'SetConfig?id={ch}&config.auto_off=true&config.auto_off_delay={s}', [ch('switch'), num('s', 'Verzögerung', 1, 86400, 60, 'Sek.')], { unv: true }),
            L('reset', 'Energiezähler zurücksetzen', 'system', 'write', 'GET', sw + 'ResetCounters?id={ch}', [ch('switch')])] },
        { id: 'shelly.gen2.light', vendor: 'shelly', name: 'Gen2+ · Dimmer / Licht', desc: 'Komponente „Light“: dimmbare Ausgänge (Wall Dimmer, 0-10V Dimmer, Dimmer Gen3, RGBW PM im Weißlicht-Modus …).', src: G2 + 'Light', auth: 'digest', cmds: [
            L('on', 'Einschalten', 'steuern', 'write', 'GET', li + 'Set?id={ch}&on=true[?&brightness={b}?][?&transition_duration={d}?]', [ch('light'), opt('b', 'Helligkeit', 0, 100, '%'), opt('d', 'Übergang', 0, 60, 'Sek.')]),
            L('off', 'Ausschalten', 'steuern', 'write', 'GET', li + 'Set?id={ch}&on=false[?&transition_duration={d}?]', [ch('light'), opt('d', 'Übergang', 0, 60, 'Sek.')]),
            L('toggle', 'Umschalten', 'steuern', 'write', 'GET', li + 'Toggle?id={ch}', [ch('light')]),
            L('bright', 'Helligkeit setzen', 'steuern', 'write', 'GET', li + 'Set?id={ch}&brightness={b}[?&transition_duration={d}?]', [ch('light'), num('b', 'Helligkeit', 0, 100, 50, '%'), opt('d', 'Übergang', 0, 60, 'Sek.')]),
            L('offset', 'Heller / dunkler (relativ)', 'steuern', 'write', 'GET', li + 'Set?id={ch}&offset={o}', [ch('light'), num('o', 'Änderung', -100, 100, 10, '%')]),
            L('dimup', 'Heller dimmen (Start)', 'steuern', 'write', 'GET', li + 'DimUp?id={ch}[?&fade_rate={f}?]', [ch('light'), opt('f', 'Geschwindigkeit', 1, 5)]),
            L('dimdown', 'Dunkler dimmen (Start)', 'steuern', 'write', 'GET', li + 'DimDown?id={ch}[?&fade_rate={f}?]', [ch('light'), opt('f', 'Geschwindigkeit', 1, 5)]),
            L('dimstop', 'Dimmen stoppen', 'steuern', 'write', 'GET', li + 'DimStop?id={ch}', [ch('light')]),
            L('status', 'Status lesen', 'status', 'read', 'GET', li + 'GetStatus?id={ch}', [ch('light')]),
            L('config', 'Einstellungen lesen', 'status', 'read', 'GET', li + 'GetConfig?id={ch}', [ch('light')]),
            L('rename', 'Kanal umbenennen', 'konfig', 'write', 'GET', li + 'SetConfig?id={ch}&config.name={n}', [ch('light'), txt('n', 'Neuer Name')]),
            L('reset', 'Energiezähler zurücksetzen', 'system', 'write', 'GET', li + 'ResetCounters?id={ch}', [ch('light')])] },
        { id: 'shelly.gen2.cover', vendor: 'shelly', name: 'Gen2+ · Rollladen / Jalousie', desc: 'Komponente „Cover“: Rollläden, Jalousien, Garagentore (Plus/Pro 2PM im Cover-Profil).', src: G2 + 'Cover', auth: 'digest', cmds: [
            L('open', 'Öffnen', 'steuern', 'write', 'GET', co + 'Open?id={ch}[?&duration={d}?]', [ch('cover'), opt('d', 'Nur für', 1, 300, 'Sek.')], { unv: true }),
            L('close', 'Schließen', 'steuern', 'write', 'GET', co + 'Close?id={ch}[?&duration={d}?]', [ch('cover'), opt('d', 'Nur für', 1, 300, 'Sek.')], { unv: true }),
            L('stop', 'Stopp', 'steuern', 'write', 'GET', co + 'Stop?id={ch}', [ch('cover')]),
            L('pos', 'Auf Position fahren', 'steuern', 'write', 'GET', co + 'GoToPosition?id={ch}&pos={p}', [ch('cover'), num('p', 'Position', 0, 100, 50, '%')], { note: '0 % = geschlossen, 100 % = offen (nach Kalibrierung).' }),
            L('status', 'Status lesen (Position, Bewegung, Leistung)', 'status', 'read', 'GET', co + 'GetStatus?id={ch}', [ch('cover')]),
            L('config', 'Einstellungen lesen', 'status', 'read', 'GET', co + 'GetConfig?id={ch}', [ch('cover')]),
            L('calib', 'Kalibrieren (fährt ganz auf und zu)', 'konfig', 'write', 'GET', co + 'Calibrate?id={ch}', [ch('cover')], { note: 'Der Rollladen fährt dabei komplett auf und zu.' }),
            L('maxopen', 'Maximale Öffnungszeit setzen', 'konfig', 'write', 'GET', co + 'SetConfig?id={ch}&config.maxtime_open={s}', [ch('cover'), num('s', 'Zeit', 1, 300, 60, 'Sek.')]),
            L('maxclose', 'Maximale Schließzeit setzen', 'konfig', 'write', 'GET', co + 'SetConfig?id={ch}&config.maxtime_close={s}', [ch('cover'), num('s', 'Zeit', 1, 300, 60, 'Sek.')]),
            L('reset', 'Energiezähler zurücksetzen', 'system', 'write', 'GET', co + 'ResetCounters?id={ch}', [ch('cover')])] },
        { id: 'shelly.gen2.rgb', vendor: 'shelly', name: 'Gen2+ · Farblicht (RGB)', desc: 'Komponente „RGB“: Farb-LED-Ausgänge (z. B. Plus RGBW PM im Farb-Modus).', src: G2 + 'RGB', auth: 'digest', cmds: [
            L('on', 'Einschalten', 'steuern', 'write', 'GET', rg + 'Set?id={ch}&on=true', [ch('rgb')]),
            L('off', 'Ausschalten', 'steuern', 'write', 'GET', rg + 'Set?id={ch}&on=false', [ch('rgb')]),
            L('toggle', 'Umschalten', 'steuern', 'write', 'GET', rg + 'Toggle?id={ch}', [ch('rgb')]),
            L('color', 'Farbe setzen', 'steuern', 'write', 'GET', rg + 'Set?id={ch}&on=true&rgb=%5B{color.r},{color.g},{color.b}%5D[?&brightness={b}?]', [ch('rgb'), col('color', 'Farbe'), opt('b', 'Helligkeit', 0, 100, '%')]),
            L('bright', 'Helligkeit setzen', 'steuern', 'write', 'GET', rg + 'Set?id={ch}&brightness={b}', [ch('rgb'), num('b', 'Helligkeit', 0, 100, 50, '%')]),
            L('dimup', 'Heller dimmen (Start)', 'steuern', 'write', 'GET', rg + 'DimUp?id={ch}', [ch('rgb')]),
            L('dimdown', 'Dunkler dimmen (Start)', 'steuern', 'write', 'GET', rg + 'DimDown?id={ch}', [ch('rgb')]),
            L('dimstop', 'Dimmen stoppen', 'steuern', 'write', 'GET', rg + 'DimStop?id={ch}', [ch('rgb')]),
            L('status', 'Status lesen', 'status', 'read', 'GET', rg + 'GetStatus?id={ch}', [ch('rgb')]),
            L('config', 'Einstellungen lesen', 'status', 'read', 'GET', rg + 'GetConfig?id={ch}', [ch('rgb')])] },
        { id: 'shelly.gen2.input', vendor: 'shelly', name: 'Gen2+ · Eingänge / Taster', desc: 'Komponente „Input“: Taster- und Schalter-Eingänge (auch i4).', src: G2 + 'Input', auth: 'digest', cmds: [
            L('status', 'Eingang lesen', 'status', 'read', 'GET', '/rpc/Input.GetStatus?id={ch}', [ch('input')]),
            L('config', 'Einstellungen lesen', 'status', 'read', 'GET', '/rpc/Input.GetConfig?id={ch}', [ch('input')]),
            L('type', 'Eingangstyp setzen', 'konfig', 'write', 'GET', '/rpc/Input.SetConfig?id={ch}&config.type={t}', [ch('input'), sel('t', 'Typ', [['button', 'Taster'], ['switch', 'Schalter']])], { unv: true }),
            L('trigger', 'Ereignis auslösen (nur i4)', 'steuern', 'write', 'GET', '/rpc/Input.Trigger?id={ch}&event_type={e}', [ch('input'), sel('e', 'Ereignis', [['single_push', 'Einfachklick'], ['double_push', 'Doppelklick'], ['long_push', 'Langer Druck']])], { unv: true, note: 'Nur bei i4 / i4 DC (Typ „Taster“).' }),
            L('reset', 'Zähler zurücksetzen', 'system', 'write', 'GET', '/rpc/Input.ResetCounters?id={ch}', [ch('input')])] },
        { id: 'shelly.gen2.pm', vendor: 'shelly', name: 'Gen2+ · Leistungsmessung (PM Mini)', desc: 'Komponente „PM1“: reine Messgeräte wie Plus PM Mini und PM Mini Gen3.', src: G2 + 'PM1', auth: 'digest', cmds: [
            L('status', 'Messwerte lesen (Leistung, Spannung, Strom, Energie)', 'status', 'read', 'GET', '/rpc/PM1.GetStatus?id={ch}', [ch('power')]),
            L('config', 'Einstellungen lesen', 'status', 'read', 'GET', '/rpc/PM1.GetConfig?id={ch}', [ch('power')]),
            L('rename', 'Messkanal umbenennen', 'konfig', 'write', 'GET', '/rpc/PM1.SetConfig?id={ch}&config.name={n}', [ch('power'), txt('n', 'Neuer Name')]),
            L('reverse', 'Messrichtung umkehren', 'konfig', 'write', 'GET', '/rpc/PM1.SetConfig?id={ch}&config.reverse={r}', [ch('power'), bool('r', 'Umgekehrt', true)], { note: 'Nach der Änderung ist ein Neustart nötig.' }),
            L('reset', 'Energiezähler zurücksetzen', 'system', 'write', 'GET', '/rpc/PM1.ResetCounters?id={ch}', [ch('power')])] },
        { id: 'shelly.gen2.em', vendor: 'shelly', name: 'Gen2+ · Energiezähler (EM / 3EM)', desc: 'Komponenten „EM“ und „EM1“: Pro 3EM, Pro EM-50, EM Gen3, Plus EM.', src: G2 + 'EM', auth: 'digest', cmds: [
            L('status', 'Messwerte lesen (3-phasig)', 'status', 'read', 'GET', '/rpc/EM.GetStatus?id={ch}', [num('ch', 'Zähler-ID', 0, 3, 0)]),
            L('status1', 'Messwerte lesen (einphasig, EM1)', 'status', 'read', 'GET', '/rpc/EM1.GetStatus?id={ch}', [num('ch', 'Zähler-ID', 0, 3, 0)], { unv: true }),
            L('config', 'Einstellungen lesen', 'status', 'read', 'GET', '/rpc/EM.GetConfig?id={ch}', [num('ch', 'Zähler-ID', 0, 3, 0)]),
            L('cttypes', 'Unterstützte Stromwandler-Typen', 'status', 'read', 'GET', '/rpc/EM.GetCTTypes?id={ch}', [num('ch', 'Zähler-ID', 0, 3, 0)]),
            L('rename', 'Zähler umbenennen', 'konfig', 'write', 'GET', '/rpc/EM.SetConfig?id={ch}&config.name={n}', [num('ch', 'Zähler-ID', 0, 3, 0), txt('n', 'Neuer Name')])] },
        { id: 'shelly.gen2.sensor', vendor: 'shelly', name: 'Gen2+ · Sensoren (Temperatur / Feuchte)', desc: 'Komponenten „Temperature“ und „Humidity“ (Plus H&T, H&T Gen3, Add-on-Sensoren).', src: G2 + 'Temperature', auth: 'digest', cmds: [
            L('temp', 'Temperatur lesen', 'status', 'read', 'GET', '/rpc/Temperature.GetStatus?id={ch}', [ch('temp', 'Sensor')]),
            L('hum', 'Luftfeuchte lesen', 'status', 'read', 'GET', '/rpc/Humidity.GetStatus?id={ch}', [ch('hum', 'Sensor')], { unv: true }),
            L('tempcfg', 'Temperatur-Einstellungen lesen', 'status', 'read', 'GET', '/rpc/Temperature.GetConfig?id={ch}', [ch('temp', 'Sensor')]),
            L('offset', 'Temperatur-Korrektur setzen', 'konfig', 'write', 'GET', '/rpc/Temperature.SetConfig?id={ch}&config.offset_C={o}', [ch('temp', 'Sensor'), num('o', 'Korrektur', -50, 50, 0, '°C', { step: 0.1 })]),
            L('thr', 'Meldeschwelle setzen', 'konfig', 'write', 'GET', '/rpc/Temperature.SetConfig?id={ch}&config.report_thr_C={t}', [ch('temp', 'Sensor'), num('t', 'Schwelle', 0.5, 5, 1, '°C', { step: 0.1 })]),
            L('battery', 'Batterie lesen', 'status', 'read', 'GET', '/rpc/DevicePower.GetStatus?id=0', [], { unv: true })] },
        { id: 'shelly.gen2.system', vendor: 'shelly', name: 'Gen2+ · Gerät & System', desc: 'Allgemeine Befehle, die jedes Gen2+-Gerät kennt: Info, Status, Name, Updates, Neustart.', src: G2 + 'Shelly', auth: 'digest', cmds: [
            L('info', 'Geräteinfo lesen (Modell, Firmware, MAC)', 'status', 'read', 'GET', '/rpc/Shelly.GetDeviceInfo'),
            L('status', 'Gesamtstatus aller Komponenten', 'status', 'read', 'GET', '/rpc/Shelly.GetStatus'),
            L('config', 'Gesamtkonfiguration', 'status', 'read', 'GET', '/rpc/Shelly.GetConfig'),
            L('methods', 'Verfügbare Befehle des Geräts auflisten', 'status', 'read', 'GET', '/rpc/Shelly.ListMethods'),
            L('components', 'Komponenten und Kanäle auflisten', 'status', 'read', 'GET', '/rpc/Shelly.GetComponents', [], { unv: true }),
            L('sys', 'System-Status (Laufzeit, Speicher, Zeit)', 'status', 'read', 'GET', '/rpc/Sys.GetStatus'),
            L('sysconf', 'System-Einstellungen', 'status', 'read', 'GET', '/rpc/Sys.GetConfig'),
            L('rename', 'Gerät umbenennen', 'konfig', 'write', 'GET', '/rpc/Sys.SetConfig?config.device.name={n}', [txt('n', 'Neuer Name', '', 'z. B. Flur Decke')]),
            L('eco', 'Eco-Modus (Strom sparen)', 'konfig', 'write', 'GET', '/rpc/Sys.SetConfig?config.device.eco_mode={b}', [bool('b', 'Eco-Modus an', true)], { unv: true }),
            L('checkupdate', 'Nach Firmware-Update suchen', 'system', 'read', 'GET', '/rpc/Shelly.CheckForUpdate', [], { unv: true }),
            L('update', 'Firmware aktualisieren', 'system', 'write', 'GET', '/rpc/Shelly.Update?stage={s}', [sel('s', 'Kanal', [['stable', 'stabil'], ['beta', 'Beta']])], { unv: true, note: 'Das Gerät startet während des Updates neu.' }),
            L('reboot', 'Neu starten', 'system', 'write', 'GET', '/rpc/Shelly.Reboot', [], { unv: true }),
            L('resetwifi', 'WLAN-Einstellungen zurücksetzen', 'system', 'danger', 'GET', '/rpc/Shelly.ResetWiFiConfig', [], { unv: true, note: 'Das Gerät ist danach nur noch über sein eigenes WLAN erreichbar.' }),
            L('factory', 'Werkseinstellungen', 'system', 'danger', 'GET', '/rpc/Shelly.FactoryReset', [], { unv: true, note: 'Löscht alle Einstellungen des Geräts.' })] },
        { id: 'shelly.gen2.network', vendor: 'shelly', name: 'Gen2+ · WLAN, Cloud & MQTT', desc: 'Netzwerk-Komponenten: WLAN, Cloud-Anbindung und MQTT-Verbindung des Geräts.', src: G2 + 'WiFi', auth: 'digest', cmds: [
            L('wifi', 'WLAN-Status (Signal, IP)', 'status', 'read', 'GET', '/rpc/Wifi.GetStatus'),
            L('wificfg', 'WLAN-Einstellungen', 'status', 'read', 'GET', '/rpc/Wifi.GetConfig'),
            L('scan', 'WLAN-Netze suchen', 'status', 'read', 'GET', '/rpc/Wifi.Scan'),
            L('apclients', 'Geräte am eigenen Zugangspunkt', 'status', 'read', 'GET', '/rpc/Wifi.ListAPClients'),
            L('eth', 'Ethernet-Status (Pro-Geräte)', 'status', 'read', 'GET', '/rpc/Eth.GetStatus', [], { unv: true }),
            L('cloud', 'Cloud-Verbindung prüfen', 'status', 'read', 'GET', '/rpc/Cloud.GetStatus'),
            L('cloudcfg', 'Cloud-Einstellungen', 'status', 'read', 'GET', '/rpc/Cloud.GetConfig'),
            L('cloudset', 'Cloud ein-/ausschalten', 'konfig', 'write', 'GET', '/rpc/Cloud.SetConfig?config.enable={b}', [bool('b', 'Cloud an', true)]),
            L('mqtt', 'MQTT-Status', 'status', 'read', 'GET', '/rpc/MQTT.GetStatus'),
            L('mqttcfg', 'MQTT-Einstellungen', 'status', 'read', 'GET', '/rpc/MQTT.GetConfig'),
            L('mqttset', 'MQTT-Server setzen', 'konfig', 'write', 'GET', '/rpc/MQTT.SetConfig?config.enable=true&config.server={s}', [txt('s', 'Server (Adresse:Port)', '', 'z. B. 192.168.1.10:1883')], { note: 'Aktiviert MQTT und trägt den Server ein.' })] },
        { id: 'shelly.gen2.script', vendor: 'shelly', name: 'Gen2+ · Skripte auf dem Gerät', desc: 'Komponente „Script“: eigene JavaScript-Skripte, die direkt auf dem Shelly laufen.', src: G2 + 'Script', auth: 'digest', cmds: [
            L('list', 'Skripte auflisten', 'status', 'read', 'GET', '/rpc/Script.List'),
            L('status', 'Skript-Status', 'status', 'read', 'GET', '/rpc/Script.GetStatus?id={id}', [num('id', 'Skript-ID', 1, 10, 1)]),
            L('code', 'Skript-Code lesen', 'status', 'read', 'GET', '/rpc/Script.GetCode?id={id}', [num('id', 'Skript-ID', 1, 10, 1)]),
            L('start', 'Skript starten', 'steuern', 'write', 'GET', '/rpc/Script.Start?id={id}', [num('id', 'Skript-ID', 1, 10, 1)]),
            L('stop', 'Skript stoppen', 'steuern', 'write', 'GET', '/rpc/Script.Stop?id={id}', [num('id', 'Skript-ID', 1, 10, 1)]),
            L('delete', 'Skript löschen', 'system', 'danger', 'GET', '/rpc/Script.Delete?id={id}', [num('id', 'Skript-ID', 1, 10, 1)])] },
        { id: 'shelly.gen2.auto', vendor: 'shelly', name: 'Gen2+ · Webhooks & Zeitpläne', desc: 'Komponenten „Webhook“ und „Schedule“: das Gerät ruft bei Ereignissen URLs auf bzw. führt Befehle zu Zeiten aus.', src: G2 + 'Webhook', auth: 'digest', cmds: [
            L('whlist', 'Webhooks auflisten', 'status', 'read', 'GET', '/rpc/Webhook.List'),
            L('whsupported', 'Mögliche Ereignisse auflisten', 'status', 'read', 'GET', '/rpc/Webhook.ListSupported'),
            L('whcreate', 'Webhook anlegen', 'konfig', 'write', 'GET', '/rpc/Webhook.Create?cid={ch}&enable=true&event={e}&urls=%5B%22{u}%22%5D', [num('ch', 'Komponenten-ID', 0, 10, 0), txt('e', 'Ereignis', 'switch.on', 'z. B. switch.on'), txt('u', 'Aufzurufende URL', '', 'http://…')], { unv: true }),
            L('whdelete', 'Webhook löschen', 'konfig', 'danger', 'GET', '/rpc/Webhook.Delete?id={id}', [num('id', 'Webhook-ID', 1, 50, 1)]),
            L('whdeleteall', 'Alle Webhooks löschen', 'konfig', 'danger', 'GET', '/rpc/Webhook.DeleteAll'),
            L('sclist', 'Zeitpläne auflisten', 'status', 'read', 'GET', '/rpc/Schedule.List'),
            L('scdelete', 'Zeitplan löschen', 'konfig', 'danger', 'GET', '/rpc/Schedule.Delete?id={id}', [num('id', 'Zeitplan-ID', 1, 50, 1)]),
            L('scdeleteall', 'Alle Zeitpläne löschen', 'konfig', 'danger', 'GET', '/rpc/Schedule.DeleteAll')] },
        { id: 'shelly.gen2.rpcpost', vendor: 'shelly', name: 'Gen2+ · Beliebiger Befehl (POST /rpc)', desc: 'Für Befehle, die hier nicht vorgesehen sind: der Befehlsname und seine Parameter werden als JSON gesendet.', src: 'https://shelly-api-docs.shelly.cloud/gen2/General/RPCChannels', auth: 'digest', cmds: [
            L('post', 'RPC-Befehl senden', 'steuern', 'write', 'POST', '/rpc', [txt('m', 'Methode', 'Switch.Set', 'z. B. Switch.Set'), txt('p', 'Parameter (JSON)', '{"id":0,"on":true}', 'JSON-Objekt')], { bodyType: 'json', body: '{"id":1,"method":"{m}","params":{p}}', raw: ['p'], note: 'Die Parameter werden unverändert als JSON eingesetzt.' })] },
        { id: 'shelly.gen2.mqtt', vendor: 'shelly', name: 'Gen2+ · MQTT-Befehle', desc: 'Wenn das Gerät an einen MQTT-Broker angebunden ist. Das Thema beginnt mit der Geräte-ID (Standard) oder dem eingestellten Präfix.', proto: 'mqtt', src: G2 + 'Mqtt', vars: [{ k: 'broker', label: 'MQTT-Broker (Adresse)', global: true, def: '' }, { k: 'prefix', label: 'Themen-Präfix (leer = Geräte-ID)', store: true, def: '{devid}' }], cmds: [
            M('on', 'Einschalten', 'steuern', 'write', '{prefix}/command/switch:{ch}', 'on', [num('ch', 'Kanal', 0, 3, 0)]),
            M('off', 'Ausschalten', 'steuern', 'write', '{prefix}/command/switch:{ch}', 'off', [num('ch', 'Kanal', 0, 3, 0)]),
            M('toggle', 'Umschalten', 'steuern', 'write', '{prefix}/command/switch:{ch}', 'toggle', [num('ch', 'Kanal', 0, 3, 0)], { unv: true }),
            M('rpc', 'RPC-Befehl (JSON)', 'steuern', 'write', '{prefix}/rpc', '{"id":1,"src":"kiosk","method":"{m}","params":{p}}', [txt('m', 'Methode', 'Switch.Set'), txt('p', 'Parameter (JSON)', '{"id":0,"on":true}')], { raw: ['p'], note: '„src“ ist die Antwort-Adresse: Die Antwort kommt unter dem Thema „kiosk/rpc“.' }),
            M('status', 'Status abonnieren (lesen)', 'status', 'read', '{prefix}/status/switch:{ch}', '', [num('ch', 'Kanal', 0, 3, 0)], { sub: true, note: 'Abonnieren: mosquitto_sub -t …' })] },
        // ---------------- Gen1 ----------------
        { id: 'shelly.gen1.core', vendor: 'shelly', name: 'Gen1 · Gerät & System', desc: 'Allgemeine HTTP-Befehle jedes Gen1-Geräts (Shelly 1, 2.5, Plug S, Dimmer, H&T …).', src: G1, auth: 'basic', cmds: [
            L('info', 'Geräteinfo lesen', 'status', 'read', 'GET', '/shelly'),
            L('settings', 'Einstellungen lesen', 'status', 'read', 'GET', '/settings'),
            L('status', 'Status lesen', 'status', 'read', 'GET', '/status'),
            L('wifiscan', 'WLAN-Netze suchen', 'status', 'read', 'GET', '/wifiscan'),
            L('rename', 'Gerät umbenennen', 'konfig', 'write', 'GET', '/settings?name={n}', [txt('n', 'Neuer Name')], { unv: true }),
            L('cloud', 'Cloud ein-/ausschalten', 'konfig', 'write', 'GET', '/settings/cloud?enabled={b}', [bool('b', 'Cloud an', true)], { unv: true }),
            L('otacheck', 'Nach Firmware-Update suchen', 'system', 'read', 'GET', '/ota/check'),
            L('ota', 'Update-Status lesen', 'system', 'read', 'GET', '/ota'),
            L('otaupdate', 'Firmware aktualisieren', 'system', 'write', 'GET', '/ota?update=true', [], { unv: true }),
            L('reboot', 'Neu starten', 'system', 'write', 'GET', '/reboot'),
            L('factory', 'Werkseinstellungen', 'system', 'danger', 'GET', '/settings?reset=true', [], { unv: true, note: 'Löscht alle Einstellungen des Geräts.' })] },
        { id: 'shelly.gen1.relay', vendor: 'shelly', name: 'Gen1 · Relais (Shelly 1/1PM/2/2.5/4Pro)', desc: 'Relais-Ausgänge im Relais-Modus. Messwerte stehen in /status unter „meters“ bzw. unter /meter/{Kanal}.', src: G1, auth: 'basic', cmds: [
            L('on', 'Einschalten', 'steuern', 'write', 'GET', '/relay/{ch}?turn=on[?&timer={t}?]', [ch('switch'), opt('t', 'Danach ausschalten nach', 1, 86400, 'Sek.')]),
            L('off', 'Ausschalten', 'steuern', 'write', 'GET', '/relay/{ch}?turn=off[?&timer={t}?]', [ch('switch'), opt('t', 'Danach einschalten nach', 1, 86400, 'Sek.')]),
            L('toggle', 'Umschalten', 'steuern', 'write', 'GET', '/relay/{ch}?turn=toggle', [ch('switch')]),
            L('status', 'Relais-Status lesen', 'status', 'read', 'GET', '/relay/{ch}', [ch('switch')]),
            L('meter', 'Leistung lesen', 'status', 'read', 'GET', '/meter/{ch}', [ch('switch')]),
            L('rename', 'Relais umbenennen', 'konfig', 'write', 'GET', '/settings/relay/{ch}?name={n}', [ch('switch'), txt('n', 'Neuer Name')], { unv: true }),
            L('default', 'Zustand nach Netz-Rückkehr', 'konfig', 'write', 'GET', '/settings/relay/{ch}?default_state={v}', [ch('switch'), sel('v', 'Zustand', [['off', 'aus'], ['on', 'an'], ['last', 'wie zuletzt'], ['switch', 'wie Schalter']])], { unv: true }),
            L('autooff', 'Automatisch ausschalten nach …', 'konfig', 'write', 'GET', '/settings/relay/{ch}?auto_off={s}', [ch('switch'), num('s', 'Verzögerung', 0, 86400, 60, 'Sek.', { note: '0 = aus' })], { unv: true }),
            L('btn', 'Schaltertyp', 'konfig', 'write', 'GET', '/settings/relay/{ch}?btn_type={t}', [ch('switch'), sel('t', 'Typ', [['momentary', 'Taster'], ['toggle', 'Schalter'], ['edge', 'Flankenschalter'], ['detached', 'abgekoppelt']])], { unv: true })] },
        { id: 'shelly.gen1.roller', vendor: 'shelly', name: 'Gen1 · Rollladen (Shelly 2/2.5)', desc: 'Rollladen-Modus der Shelly 2 / 2.5 (/roller/{Kanal}).', src: G1, auth: 'basic', cmds: [
            L('open', 'Öffnen', 'steuern', 'write', 'GET', '/roller/{ch}?go=open[?&duration={d}?]', [ch('cover'), opt('d', 'Nur für', 1, 300, 'Sek.')]),
            L('close', 'Schließen', 'steuern', 'write', 'GET', '/roller/{ch}?go=close[?&duration={d}?]', [ch('cover'), opt('d', 'Nur für', 1, 300, 'Sek.')]),
            L('stop', 'Stopp', 'steuern', 'write', 'GET', '/roller/{ch}?go=stop', [ch('cover')]),
            L('pos', 'Auf Position fahren', 'steuern', 'write', 'GET', '/roller/{ch}?go=to_pos&roller_pos={p}', [ch('cover'), num('p', 'Position', 0, 100, 50, '%')], { note: '100 % = offen, 0 % = geschlossen (nach Kalibrierung).' }),
            L('status', 'Status lesen', 'status', 'read', 'GET', '/roller/{ch}', [ch('cover')]),
            L('calib', 'Kalibrieren', 'konfig', 'write', 'GET', '/roller/{ch}/calibrate', [ch('cover')]),
            L('maxtime', 'Maximale Fahrzeit setzen', 'konfig', 'write', 'GET', '/settings/roller/{ch}?maxtime={s}', [ch('cover'), num('s', 'Zeit', 1, 300, 60, 'Sek.')], { unv: true }),
            L('mode', 'Betriebsart (Relais ↔ Rollladen)', 'konfig', 'write', 'GET', '/settings?mode={m}', [sel('m', 'Modus', [['relay', 'Relais'], ['roller', 'Rollladen']])], { unv: true, note: 'Das Gerät startet nach der Umstellung neu.' })] },
        { id: 'shelly.gen1.light', vendor: 'shelly', name: 'Gen1 · Dimmer & Weißlicht', desc: 'Dimmer, Dimmer 2, Duo, Vintage und Weißlicht-Modus von Bulb/RGBW2 (/light/{Kanal}).', src: G1, auth: 'basic', cmds: [
            L('on', 'Einschalten', 'steuern', 'write', 'GET', '/light/{ch}?turn=on[?&brightness={b}?][?&transition={d}?]', [ch('light'), opt('b', 'Helligkeit', 1, 100, '%'), opt('d', 'Übergang', 0, 5000, 'ms')]),
            L('off', 'Ausschalten', 'steuern', 'write', 'GET', '/light/{ch}?turn=off[?&transition={d}?]', [ch('light'), opt('d', 'Übergang', 0, 5000, 'ms')]),
            L('toggle', 'Umschalten', 'steuern', 'write', 'GET', '/light/{ch}?turn=toggle', [ch('light')]),
            L('bright', 'Helligkeit setzen', 'steuern', 'write', 'GET', '/light/{ch}?turn=on&brightness={b}', [ch('light'), num('b', 'Helligkeit', 1, 100, 50, '%')]),
            L('temp', 'Farbtemperatur setzen (Duo, Vintage)', 'steuern', 'write', 'GET', '/light/{ch}?turn=on&temp={k}', [ch('light'), num('k', 'Temperatur', 2700, 6500, 3000, 'K')], { unv: true }),
            L('status', 'Status lesen', 'status', 'read', 'GET', '/light/{ch}', [ch('light')]),
            L('default', 'Zustand nach Netz-Rückkehr', 'konfig', 'write', 'GET', '/settings/light/{ch}?default_state={v}', [ch('light'), sel('v', 'Zustand', [['off', 'aus'], ['on', 'an'], ['last', 'wie zuletzt']])], { unv: true })] },
        { id: 'shelly.gen1.color', vendor: 'shelly', name: 'Gen1 · Farblicht (RGBW2 / Bulb)', desc: 'Farb-Modus (/color/{Kanal}) und Weißlicht-Kanäle (/white/{Kanal}).', src: G1, auth: 'basic', cmds: [
            L('on', 'Einschalten', 'steuern', 'write', 'GET', '/color/{ch}?turn=on', [ch('rgb')]),
            L('off', 'Ausschalten', 'steuern', 'write', 'GET', '/color/{ch}?turn=off', [ch('rgb')]),
            L('color', 'Farbe setzen', 'steuern', 'write', 'GET', '/color/{ch}?turn=on&red={color.r}&green={color.g}&blue={color.b}[?&white={w}?][?&gain={g}?]', [ch('rgb'), col('color', 'Farbe'), opt('w', 'Weißanteil', 0, 255), opt('g', 'Helligkeit (gain)', 0, 100, '%')]),
            L('effect', 'Effekt wählen', 'steuern', 'write', 'GET', '/color/{ch}?turn=on&effect={e}', [ch('rgb'), num('e', 'Effekt', 0, 6, 0)], { unv: true, note: '0 = aus.' }),
            L('white', 'Weißlicht-Kanal schalten', 'steuern', 'write', 'GET', '/white/{ch}?turn=on&brightness={b}', [num('ch', 'Weiß-Kanal', 0, 3, 0), num('b', 'Helligkeit', 0, 100, 50, '%')], { unv: true }),
            L('status', 'Status lesen', 'status', 'read', 'GET', '/color/{ch}', [ch('rgb')]),
            L('mode', 'Modus wechseln (Farbe ↔ Weiß)', 'konfig', 'write', 'GET', '/settings?mode={m}', [sel('m', 'Modus', [['color', 'Farbe'], ['white', 'Weiß']])], { unv: true })] },
        { id: 'shelly.gen1.emeter', vendor: 'shelly', name: 'Gen1 · Energiezähler (EM / 3EM)', desc: 'Messgeräte Shelly EM und 3EM (/emeter/{Phase}).', src: G1, auth: 'basic', cmds: [
            L('status', 'Alle Messwerte (Status)', 'status', 'read', 'GET', '/status'),
            L('emeter', 'Messwerte einer Phase', 'status', 'read', 'GET', '/emeter/{ch}', [num('ch', 'Phase', 0, 2, 0)]),
            L('relay', 'Relais schalten (falls vorhanden)', 'steuern', 'write', 'GET', '/relay/0?turn={t}', [sel('t', 'Zustand', [['on', 'an'], ['off', 'aus'], ['toggle', 'umschalten']])]),
            L('resetdata', 'Gespeicherte Messdaten löschen', 'system', 'danger', 'GET', '/reset_data', [], { unv: true })] },
        { id: 'shelly.gen1.plug', vendor: 'shelly', name: 'Gen1 · Plug-Besonderheiten', desc: 'Zusätzliche Einstellungen der Shelly Plug / Plug S (LED-Ring).', src: G1, auth: 'basic', cmds: [
            L('led_status', 'Status-LED ein-/ausschalten', 'konfig', 'write', 'GET', '/settings?led_status_disable={b}', [bool('b', 'LED aus', false)], { unv: true }),
            L('led_power', 'Leistungs-LED ein-/ausschalten', 'konfig', 'write', 'GET', '/settings?led_power_disable={b}', [bool('b', 'LED aus', false)], { unv: true })] },
        { id: 'shelly.gen1.sensor', vendor: 'shelly', name: 'Gen1 · Sensoren (H&T, Tür/Fenster, Rauch …)', desc: 'Batteriegeräte antworten nur, wenn sie wach sind (kurz nach einem Tastendruck oder einer Messung).', src: G1, auth: 'basic', cmds: [
            L('status', 'Messwerte lesen (Temperatur, Feuchte, Batterie)', 'status', 'read', 'GET', '/status'),
            L('settings', 'Einstellungen lesen', 'status', 'read', 'GET', '/settings'),
            L('offset', 'Temperatur-Korrektur', 'konfig', 'write', 'GET', '/settings?temp_offset={o}', [num('o', 'Korrektur', -10, 10, 0, '°C', { step: 0.1 })], { unv: true })] },
        { id: 'shelly.gen1.trv', vendor: 'shelly', name: 'Gen1 · Heizkörperventil (TRV)', desc: 'Shelly TRV: Solltemperatur und Fensterfunktion (/thermostats/0).', src: G1, auth: 'basic', cmds: [
            L('status', 'Thermostat lesen', 'status', 'read', 'GET', '/thermostats/0'),
            L('target', 'Solltemperatur setzen', 'steuern', 'write', 'GET', '/thermostats/0?target_t_enabled=1&target_t={t}', [num('t', 'Temperatur', 4, 31, 21, '°C', { step: 0.5 })], { unv: true }),
            L('window', 'Fenster offen melden', 'steuern', 'write', 'GET', '/window?open={b}', [bool('b', 'Fenster offen', true)], { unv: true })] },
        { id: 'shelly.gen1.mqtt', vendor: 'shelly', name: 'Gen1 · MQTT-Befehle', desc: 'Gen1-Geräte mit aktiviertem MQTT. Das Thema beginnt standardmäßig mit „shellies/<Geräte-ID>“.', proto: 'mqtt', src: G1, vars: [{ k: 'broker', label: 'MQTT-Broker (Adresse)', global: true, def: '' }, { k: 'prefix', label: 'Themen-Präfix (leer = shellies/<ID>)', store: true, def: 'shellies/{devid}' }], cmds: [
            M('on', 'Relais einschalten', 'steuern', 'write', '{prefix}/relay/{ch}/command', 'on', [num('ch', 'Kanal', 0, 3, 0)]),
            M('off', 'Relais ausschalten', 'steuern', 'write', '{prefix}/relay/{ch}/command', 'off', [num('ch', 'Kanal', 0, 3, 0)]),
            M('toggle', 'Relais umschalten', 'steuern', 'write', '{prefix}/relay/{ch}/command', 'toggle', [num('ch', 'Kanal', 0, 3, 0)], { unv: true }),
            M('roller', 'Rollladen steuern', 'steuern', 'write', '{prefix}/roller/0/command', '{c}', [sel('c', 'Befehl', [['open', 'öffnen'], ['close', 'schließen'], ['stop', 'Stopp']])], { unv: true }),
            M('rollerpos', 'Rollladen auf Position', 'steuern', 'write', '{prefix}/roller/0/command/pos', '{p}', [num('p', 'Position', 0, 100, 50, '%')], { unv: true }),
            M('announce', 'Geräte melden sich (announce)', 'status', 'read', 'shellies/command', 'announce', [], { unv: true })] },
        // ---------------- Cloud ----------------
        { id: 'shelly.cloud.v2', vendor: 'shelly', name: 'Shelly-Cloud · Control API v2', desc: 'Steuern über die Shelly-Cloud (Internet nötig). Auth-Schlüssel und Server findest du in der Shelly-App unter Benutzereinstellungen → Autorisierungsschlüssel. Höchstens 1 Aufruf pro Sekunde.', scheme: 'https', host: '{server}', src: 'https://shelly-api-docs.shelly.cloud/cloud-control-api/communication-v2/', vars: [{ k: 'server', label: 'Cloud-Server', global: true, def: '', hint: 'z. B. shelly-19-eu.shelly.cloud' }, { k: 'auth_key', label: 'Autorisierungsschlüssel', secret: true }], cmds: [
            L('status', 'Status lesen', 'status', 'read', 'POST', '/v2/devices/api/get?auth_key={auth_key}', [], { bodyType: 'json', body: '{"ids":["{macl}"],"select":["status"]}', note: 'Die Geräte-ID ist die MAC-Adresse in Kleinbuchstaben.' }),
            L('settings', 'Einstellungen lesen', 'status', 'read', 'POST', '/v2/devices/api/get?auth_key={auth_key}', [], { bodyType: 'json', body: '{"ids":["{macl}"],"select":["settings"]}' }),
            L('on', 'Schalter einschalten', 'steuern', 'write', 'POST', '/v2/devices/api/set/switch', [num('ch', 'Kanal', 0, 3, 0)], { bodyType: 'json', body: '{"id":"{macl}","channel":{ch},"on":true,"auth_key":"{auth_key}"}' }),
            L('off', 'Schalter ausschalten', 'steuern', 'write', 'POST', '/v2/devices/api/set/switch', [num('ch', 'Kanal', 0, 3, 0)], { bodyType: 'json', body: '{"id":"{macl}","channel":{ch},"on":false,"auth_key":"{auth_key}"}' }),
            L('light', 'Licht setzen', 'steuern', 'write', 'POST', '/v2/devices/api/set/light', [num('ch', 'Kanal', 0, 3, 0), bool('on', 'Ein', true), num('b', 'Helligkeit', 1, 100, 50, '%')], { bodyType: 'json', body: '{"id":"{macl}","channel":{ch},"on":{on},"brightness":{b},"auth_key":"{auth_key}"}', unv: true }),
            L('cover', 'Rollladen auf Position', 'steuern', 'write', 'POST', '/v2/devices/api/set/cover', [num('ch', 'Kanal', 0, 3, 0), num('p', 'Position', 0, 100, 50, '%')], { bodyType: 'json', body: '{"id":"{macl}","channel":{ch},"position":{p},"auth_key":"{auth_key}"}', unv: true })] },
        { id: 'shelly.cloud.v1', vendor: 'shelly', name: 'Shelly-Cloud · Control API v1 (älter)', desc: 'Ältere Cloud-Schnittstelle (Formular-Parameter). Läuft weiter, für neue Geräte wird v2 empfohlen.', scheme: 'https', host: '{server}', src: 'https://shelly-api-docs.shelly.cloud/cloud-control-api/', vars: [{ k: 'server', label: 'Cloud-Server', global: true, def: '' }, { k: 'auth_key', label: 'Autorisierungsschlüssel', secret: true }], cmds: [
            L('status', 'Status lesen', 'status', 'read', 'POST', '/device/status', [], { bodyType: 'form', body: 'id={macl}&auth_key={auth_key}' }),
            L('on', 'Relais einschalten', 'steuern', 'write', 'POST', '/device/relay/control', [num('ch', 'Kanal', 0, 3, 0)], { bodyType: 'form', body: 'id={macl}&auth_key={auth_key}&channel={ch}&turn=on' }),
            L('off', 'Relais ausschalten', 'steuern', 'write', 'POST', '/device/relay/control', [num('ch', 'Kanal', 0, 3, 0)], { bodyType: 'form', body: 'id={macl}&auth_key={auth_key}&channel={ch}&turn=off' }),
            L('roller', 'Rollladen steuern', 'steuern', 'write', 'POST', '/device/relay/roller/control', [sel('d', 'Richtung', [['open', 'öffnen'], ['close', 'schließen'], ['stop', 'Stopp']])], { bodyType: 'form', body: 'id={macl}&auth_key={auth_key}&direction={d}' })] }
    ];

    const shellyRules = [
        R('r.shelly.g2.switch', 'shelly', 'Gen2+ mit Schalter-Kanal', 'shelly.gen2.switch', [SH, w('gen', 'gte', 2), w('channel', 'has', 'switch')]),
        R('r.shelly.g2.light', 'shelly', 'Gen2+ mit Licht-/Dimmer-Kanal', 'shelly.gen2.light', [SH, w('gen', 'gte', 2), w('channel', 'has', 'light')]),
        R('r.shelly.g2.cover', 'shelly', 'Gen2+ mit Rollladen-Kanal', 'shelly.gen2.cover', [SH, w('gen', 'gte', 2), w('channel', 'has', 'cover')]),
        R('r.shelly.g2.rgb', 'shelly', 'Gen2+ mit Farblicht-Kanal', 'shelly.gen2.rgb', [SH, w('gen', 'gte', 2), w('channel', 'has', 'rgb')]),
        R('r.shelly.g2.input', 'shelly', 'Gen2+ mit Eingängen', 'shelly.gen2.input', [SH, w('gen', 'gte', 2), w('channel', 'has', 'input')]),
        R('r.shelly.g2.pm', 'shelly', 'PM Mini (Plus und Gen3)', 'shelly.gen2.pm', [SH, w('model', 'like', 'SNPM-*|S3PM-*|S4PM-*')]),
        R('r.shelly.g2.em', 'shelly', 'Energiezähler (Pro EM, 3EM, EM Gen3)', 'shelly.gen2.em', [SH, w('model', 'like', 'SPEM-*|S3EM-*|SNEM-*|S4EM-*')]),
        R('r.shelly.g2.sensor', 'shelly', 'Gen2+ mit Temperatur-/Feuchte-Sensor', 'shelly.gen2.sensor', [SH, w('gen', 'gte', 2), w('channel', 'has', 'temp|hum')]),
        R('r.shelly.g2.system', 'shelly', 'Gen2+-Geräte: Gerät & System', 'shelly.gen2.system', [SH, w('gen', 'gte', 2)]),
        R('r.shelly.g2.network', 'shelly', 'Gen2+-Geräte: WLAN, Cloud & MQTT', 'shelly.gen2.network', [SH, w('gen', 'gte', 2)]),
        R('r.shelly.g2.script', 'shelly', 'Gen2+: Skripte (Vorschlag)', 'shelly.gen2.script', [SH, w('gen', 'gte', 2)], 'suggest'),
        R('r.shelly.g2.auto', 'shelly', 'Gen2+: Webhooks & Zeitpläne (Vorschlag)', 'shelly.gen2.auto', [SH, w('gen', 'gte', 2)], 'suggest'),
        R('r.shelly.g2.rpc', 'shelly', 'Gen2+: Beliebiger RPC-Befehl (Vorschlag)', 'shelly.gen2.rpcpost', [SH, w('gen', 'gte', 2)], 'suggest'),
        R('r.shelly.g2.mqtt', 'shelly', 'Gen2+: MQTT (Vorschlag)', 'shelly.gen2.mqtt', [SH, w('gen', 'gte', 2)], 'suggest'),
        R('r.shelly.g1.relay', 'shelly', 'Gen1 mit Relais', 'shelly.gen1.relay', [SH, w('gen', 'is', 1), w('channel', 'has', 'switch')]),
        R('r.shelly.g1.roller', 'shelly', 'Gen1 im Rollladen-Modus', 'shelly.gen1.roller', [SH, w('gen', 'is', 1), w('channel', 'has', 'cover')]),
        R('r.shelly.g1.light', 'shelly', 'Gen1 mit Licht-/Dimmer-Kanal', 'shelly.gen1.light', [SH, w('gen', 'is', 1), w('channel', 'has', 'light')]),
        R('r.shelly.g1.color', 'shelly', 'Gen1 mit Farblicht', 'shelly.gen1.color', [SH, w('gen', 'is', 1), w('channel', 'has', 'rgb')]),
        R('r.shelly.g1.emeter', 'shelly', 'Gen1 Energiezähler (EM, 3EM)', 'shelly.gen1.emeter', [SH, w('model', 'like', 'SHEM*')]),
        R('r.shelly.g1.plug', 'shelly', 'Gen1 Plug / Plug S', 'shelly.gen1.plug', [SH, w('model', 'like', 'SHPLG*')]),
        R('r.shelly.g1.sensor', 'shelly', 'Gen1 Sensoren', 'shelly.gen1.sensor', [SH, w('model', 'like', 'SHHT*|SHDW*|SHSM*|SHGS*|SHWT*|SHMOS*|SHBTN*')]),
        R('r.shelly.g1.trv', 'shelly', 'Gen1 Heizkörperventil', 'shelly.gen1.trv', [SH, w('model', 'like', 'SHTRV*')]),
        R('r.shelly.g1.core', 'shelly', 'Gen1-Geräte: Gerät & System', 'shelly.gen1.core', [SH, w('gen', 'is', 1)]),
        R('r.shelly.g1.mqtt', 'shelly', 'Gen1: MQTT (Vorschlag)', 'shelly.gen1.mqtt', [SH, w('gen', 'is', 1)], 'suggest'),
        R('r.shelly.cloud2', 'shelly', 'Shelly-Cloud API v2 (Vorschlag)', 'shelly.cloud.v2', [SH], 'suggest'),
        R('r.shelly.cloud1', 'shelly', 'Shelly-Cloud API v1 (Vorschlag)', 'shelly.cloud.v1', [SH, w('gen', 'is', 1)], 'suggest')
    ];

    // ================================================================ TASMOTA
    const TB = 'https://tasmota.github.io/docs/Commands/';
    const tc = (id, name, cat, risk, cmnd, params, o) => L(id, name, cat, risk, 'GET', '/cm?[?user={user}&password={password}&?]cmnd=' + cmnd, params || [], o);
    const tasmotaSets = [{ id: 'tasmota.core', vendor: 'tasmota', name: 'Tasmota · Standardbefehle', desc: 'Befehle über die Web-Schnittstelle /cm?cmnd=… (Leerzeichen als %20). Ist ein Web-Passwort gesetzt, kommen Benutzer und Passwort als Parameter dazu.', src: TB, auth: 'query', vars: [{ k: 'user', label: 'Web-Benutzer (meist admin)', store: true, def: 'admin' }, { k: 'password', label: 'Web-Passwort (leer = keins)', secret: true }], cmds: [
        tc('on', 'Einschalten', 'steuern', 'write', 'Power{n}%20On', [opt('n', 'Relais-Nr.', 1, 8)]),
        tc('off', 'Ausschalten', 'steuern', 'write', 'Power{n}%20Off', [opt('n', 'Relais-Nr.', 1, 8)]),
        tc('toggle', 'Umschalten', 'steuern', 'write', 'Power{n}%20Toggle', [opt('n', 'Relais-Nr.', 1, 8)]),
        tc('power', 'Zustand lesen', 'status', 'read', 'Power{n}', [opt('n', 'Relais-Nr.', 1, 8)]),
        tc('dimmer', 'Helligkeit setzen', 'steuern', 'write', 'Dimmer%20{b}', [num('b', 'Helligkeit', 0, 100, 50, '%')]),
        tc('color', 'Farbe setzen', 'steuern', 'write', 'Color%20{color.r}%2C{color.g}%2C{color.b}', [col('color', 'Farbe')], { unv: true }),
        tc('ct', 'Farbtemperatur setzen', 'steuern', 'write', 'CT%20{k}', [num('k', 'Wert', 153, 500, 300, 'mired')], { note: '153 = kaltweiß, 500 = warmweiß.' }),
        tc('pulse', 'Impuls-Zeit (Auto-Aus)', 'konfig', 'write', 'PulseTime{n}%20{t}', [opt('n', 'Relais-Nr.', 1, 8), num('t', 'Zeit', 0, 64900, 0, '×0,1 Sek.')], { unv: true, note: '0 = deaktiviert, 1–111 = 0,1-Sek.-Schritte, ab 112 = Sekunden + 100.' }),
        tc('status0', 'Gesamtstatus (Status 0)', 'status', 'read', 'Status%200'),
        tc('status8', 'Sensor-Werte (Status 8)', 'status', 'read', 'Status%208'),
        tc('status11', 'Kurzstatus (Status 11)', 'status', 'read', 'Status%2011'),
        tc('rename', 'Anzeigename setzen', 'konfig', 'write', 'FriendlyName1%20{n}', [txt('n', 'Neuer Name')]),
        tc('upgrade', 'Firmware aktualisieren', 'system', 'write', 'Upgrade%201'),
        tc('restart', 'Neu starten', 'system', 'write', 'Restart%201'),
        tc('reset', 'Auf Werkseinstellungen zurücksetzen', 'system', 'danger', 'Reset%201', [], { note: 'Löscht alle Einstellungen des Geräts.' }),
        tc('any', 'Beliebiger Tasmota-Befehl', 'steuern', 'write', '{c}', [txt('c', 'Befehl', 'Status 0', 'z. B. Power1 On')], { note: 'Der Befehl wird automatisch kodiert (Leerzeichen → %20).' })] },
        { id: 'tasmota.mqtt', vendor: 'tasmota', name: 'Tasmota · MQTT-Befehle', desc: 'Themen „cmnd/<topic>/…“; <topic> ist das in Tasmota eingestellte Thema.', proto: 'mqtt', src: TB, vars: [{ k: 'broker', label: 'MQTT-Broker (Adresse)', global: true, def: '' }, { k: 'topic', label: 'Tasmota-Thema', store: true, def: '' }], cmds: [
            M('on', 'Einschalten', 'steuern', 'write', 'cmnd/{topic}/POWER', 'ON'), M('off', 'Ausschalten', 'steuern', 'write', 'cmnd/{topic}/POWER', 'OFF'), M('toggle', 'Umschalten', 'steuern', 'write', 'cmnd/{topic}/POWER', 'TOGGLE'),
            M('dimmer', 'Helligkeit setzen', 'steuern', 'write', 'cmnd/{topic}/Dimmer', '{b}', [num('b', 'Helligkeit', 0, 100, 50, '%')]),
            M('status', 'Status abfragen', 'status', 'read', 'cmnd/{topic}/Status', '0')] }];
    const tasmotaRules = [R('r.tasmota', 'tasmota', 'Tasmota-Geräte', 'tasmota.core', [w('vendor', 'is', 'tasmota')]), R('r.tasmota.mqtt', 'tasmota', 'Tasmota: MQTT (Vorschlag)', 'tasmota.mqtt', [w('vendor', 'is', 'tasmota')], 'suggest')];

    // ================================================================ WLED
    const WB = 'https://kno.wled.ge/interfaces/json-api/';
    const wledSets = [{ id: 'wled.json', vendor: 'wled', name: 'WLED · JSON-API', desc: 'LED-Streifen mit WLED: GET liest, POST /json/state ändert (nur die gesendeten Felder).', src: WB, cmds: [
        L('state', 'Zustand lesen', 'status', 'read', 'GET', '/json/state'), L('info', 'Geräteinfo lesen', 'status', 'read', 'GET', '/json/info'), L('all', 'Alles lesen (Zustand, Info, Effekte)', 'status', 'read', 'GET', '/json'), L('effects', 'Effekt-Liste', 'status', 'read', 'GET', '/json/eff'), L('palettes', 'Paletten-Liste', 'status', 'read', 'GET', '/json/pal'),
        L('on', 'Einschalten', 'steuern', 'write', 'POST', '/json/state', [], { bodyType: 'json', body: '{"on":true}' }),
        L('off', 'Ausschalten', 'steuern', 'write', 'POST', '/json/state', [], { bodyType: 'json', body: '{"on":false}' }),
        L('toggle', 'Umschalten', 'steuern', 'write', 'POST', '/json/state', [], { bodyType: 'json', body: '{"on":"t"}' }),
        L('bri', 'Helligkeit setzen', 'steuern', 'write', 'POST', '/json/state', [num('b', 'Helligkeit', 0, 255, 128)], { bodyType: 'json', body: '{"on":true,"bri":{b}}' }),
        L('color', 'Farbe setzen', 'steuern', 'write', 'POST', '/json/state', [col('color', 'Farbe')], { bodyType: 'json', body: '{"on":true,"seg":[{"col":[[{color.r},{color.g},{color.b}]]}]}' }),
        L('fx', 'Effekt wählen', 'steuern', 'write', 'POST', '/json/state', [num('fx', 'Effekt-Nr.', 0, 200, 0), opt('sx', 'Geschwindigkeit', 0, 255), opt('ix', 'Intensität', 0, 255)], { bodyType: 'json', body: '{"on":true,"seg":[{"fx":{fx}[?,"sx":{sx}?][?,"ix":{ix}?]}]}', note: 'Die Nummern der Effekte stehen in der Effekt-Liste (GET /json/eff).' }),
        L('preset', 'Preset aufrufen', 'steuern', 'write', 'POST', '/json/state', [num('ps', 'Preset-Nr.', 1, 250, 1)], { bodyType: 'json', body: '{"ps":{ps}}' }),
        L('nightlight', 'Nachtlicht (langsam ausblenden)', 'steuern', 'write', 'POST', '/json/state', [num('m', 'Dauer', 1, 255, 60, 'Min.')], { bodyType: 'json', body: '{"nl":{"on":true,"dur":{m},"mode":1,"tbri":0}}', unv: true }),
        L('transition', 'Übergangszeit setzen', 'konfig', 'write', 'POST', '/json/state', [num('t', 'Zeit', 0, 65535, 7, '×100 ms')], { bodyType: 'json', body: '{"transition":{t}}' })] }];
    const wledRules = [R('r.wled', 'wled', 'WLED-Geräte', 'wled.json', [w('vendor', 'is', 'wled')])];

    // ================================================================ ESPHOME
    const ESP = 'https://esphome.io/web-api/';
    const espSets = [{ id: 'esphome.rest', vendor: 'esphome', name: 'ESPHome · Web-Server REST-API', desc: 'Nur mit eingeschalteter Komponente „web_server“. Schema /<Bereich>/<Name>[/<Methode>?<Parameter>]. Ist ein Passwort gesetzt, verlangt das Gerät Basic- oder Digest-Anmeldung.', src: ESP, auth: 'basic', vars: [{ k: 'eid', label: 'Name der Entität', store: true, def: '', hint: 'wie in ESPHome (z. B. Wohnzimmer_Lampe)' }], cmds: [
        L('sw_on', 'Schalter einschalten', 'steuern', 'write', 'POST', '/switch/{eid}/turn_on'), L('sw_off', 'Schalter ausschalten', 'steuern', 'write', 'POST', '/switch/{eid}/turn_off'), L('sw_toggle', 'Schalter umschalten', 'steuern', 'write', 'POST', '/switch/{eid}/toggle'), L('sw_state', 'Schalter lesen', 'status', 'read', 'GET', '/switch/{eid}'),
        L('li_on', 'Licht einschalten', 'steuern', 'write', 'POST', '/light/{eid}/turn_on[??brightness={b}?]', [opt('b', 'Helligkeit', 0, 255)]),
        L('li_off', 'Licht ausschalten', 'steuern', 'write', 'POST', '/light/{eid}/turn_off'), L('li_color', 'Lichtfarbe setzen', 'steuern', 'write', 'POST', '/light/{eid}/turn_on?r={color.r}&g={color.g}&b={color.b}', [col('color', 'Farbe')], { unv: true }), L('li_state', 'Licht lesen', 'status', 'read', 'GET', '/light/{eid}'),
        L('co_open', 'Rollladen öffnen', 'steuern', 'write', 'POST', '/cover/{eid}/open'), L('co_close', 'Rollladen schließen', 'steuern', 'write', 'POST', '/cover/{eid}/close'), L('co_stop', 'Rollladen stoppen', 'steuern', 'write', 'POST', '/cover/{eid}/stop'),
        L('co_pos', 'Rollladen auf Position', 'steuern', 'write', 'POST', '/cover/{eid}/set?position={p}', [num('p', 'Position', 0, 1, 0.5, '', { step: 0.05 })], { unv: true, note: '0 = geschlossen, 1 = offen.' }), L('co_state', 'Rollladen lesen', 'status', 'read', 'GET', '/cover/{eid}'),
        L('fan_on', 'Ventilator einschalten', 'steuern', 'write', 'POST', '/fan/{eid}/turn_on', [], { unv: true }), L('fan_off', 'Ventilator ausschalten', 'steuern', 'write', 'POST', '/fan/{eid}/turn_off', [], { unv: true }),
        L('btn', 'Taste drücken', 'steuern', 'write', 'POST', '/button/{eid}/press', [], { unv: true }), L('num_set', 'Zahlenwert setzen', 'steuern', 'write', 'POST', '/number/{eid}/set?value={v}', [num('v', 'Wert', -100000, 100000, 0, '', { step: 0.1 })], { unv: true }),
        L('sensor', 'Sensor lesen', 'status', 'read', 'GET', '/sensor/{eid}'), L('bsensor', 'Binärsensor lesen', 'status', 'read', 'GET', '/binary_sensor/{eid}'), L('metrics', 'Alle Messwerte (Prometheus)', 'status', 'read', 'GET', '/metrics', [], { unv: true })] }];
    const espRules = [R('r.esphome', 'esphome', 'ESPHome-Geräte', 'esphome.rest', [w('vendor', 'is', 'esphome')])];

    // ================================================================ PHILIPS HUE
    const HUE = 'https://developers.meethue.com/';
    const hueSets = [{ id: 'hue.v2', vendor: 'hue', name: 'Philips Hue · Bridge-API v2 (CLIP)', desc: 'Läuft über die Hue Bridge (HTTPS). Die IP-Adresse des „Geräts“ ist die Adresse der Bridge. Den Application-Key erzeugst du einmalig (Taste an der Bridge drücken, dann POST /api mit {"devicetype":"kiosk","generateclientkey":true}). Das Zertifikat der Bridge ist selbstsigniert (curl: -k).', scheme: 'https', tls: 'insecure', src: HUE, headers: { 'hue-application-key': '{key}' }, vars: [{ k: 'key', label: 'Application-Key', secret: true }, { k: 'rid', label: 'ID der Lampe / Gruppe (UUID)', store: true, def: '' }], cmds: [
        L('lights', 'Alle Lampen auflisten', 'status', 'read', 'GET', '/clip/v2/resource/light'), L('light', 'Lampe lesen', 'status', 'read', 'GET', '/clip/v2/resource/light/{rid}'), L('rooms', 'Räume auflisten', 'status', 'read', 'GET', '/clip/v2/resource/room'), L('scenes', 'Szenen auflisten', 'status', 'read', 'GET', '/clip/v2/resource/scene'), L('devices', 'Geräte auflisten', 'status', 'read', 'GET', '/clip/v2/resource/device'),
        L('on', 'Lampe einschalten', 'steuern', 'write', 'PUT', '/clip/v2/resource/light/{rid}', [], { bodyType: 'json', body: '{"on":{"on":true}}' }),
        L('off', 'Lampe ausschalten', 'steuern', 'write', 'PUT', '/clip/v2/resource/light/{rid}', [], { bodyType: 'json', body: '{"on":{"on":false}}' }),
        L('dim', 'Helligkeit setzen', 'steuern', 'write', 'PUT', '/clip/v2/resource/light/{rid}', [num('b', 'Helligkeit', 0, 100, 50, '%')], { bodyType: 'json', body: '{"on":{"on":true},"dimming":{"brightness":{b}}}' }),
        L('ct', 'Farbtemperatur setzen', 'steuern', 'write', 'PUT', '/clip/v2/resource/light/{rid}', [num('m', 'Wert', 153, 500, 300, 'mirek')], { bodyType: 'json', body: '{"color_temperature":{"mirek":{m}}}', unv: true }),
        L('xy', 'Farbe setzen (CIE-xy)', 'steuern', 'write', 'PUT', '/clip/v2/resource/light/{rid}', [num('x', 'x', 0, 1, 0.675, '', { step: 0.001 }), num('y', 'y', 0, 1, 0.322, '', { step: 0.001 })], { bodyType: 'json', body: '{"on":{"on":true},"color":{"xy":{"x":{x},"y":{y}}}}' }),
        L('group_on', 'Raum-Gruppe einschalten (grouped_light)', 'steuern', 'write', 'PUT', '/clip/v2/resource/grouped_light/{rid}', [num('b', 'Helligkeit', 0, 100, 80, '%')], { bodyType: 'json', body: '{"on":{"on":true},"dimming":{"brightness":{b}}}', note: 'Hier die ID der „grouped_light“-Ressource des Raums eintragen.' }),
        L('group_off', 'Raum-Gruppe ausschalten (grouped_light)', 'steuern', 'write', 'PUT', '/clip/v2/resource/grouped_light/{rid}', [], { bodyType: 'json', body: '{"on":{"on":false}}' }),
        L('scene', 'Szene aufrufen', 'steuern', 'write', 'PUT', '/clip/v2/resource/scene/{rid}', [], { bodyType: 'json', body: '{"recall":{"action":"active"}}', unv: true, note: 'Hier die ID der Szene eintragen.' })] }];
    const hueRules = [R('r.hue', 'hue', 'Philips-Hue-Geräte', 'hue.v2', [w('vendor', 'is', 'hue')])];

    // ================================================================ HOME ASSISTANT
    const HA = 'https://contributors.home-assistant.io/core/internals/rest-api/';
    const haSets = [{ id: 'homeassistant.rest', vendor: 'homeassistant', name: 'Home Assistant · REST-API', desc: 'Dienste über /api/services/<Bereich>/<Dienst>. Anmeldung mit einem langlebigen Zugriffstoken (Profil → Sicherheit). Standard-Anschluss 8123.', port: 8123, src: HA, headers: { Authorization: 'Bearer {token}' }, vars: [{ k: 'token', label: 'Zugriffstoken', secret: true }, { k: 'entity', label: 'Entität (z. B. light.wohnzimmer)', store: true, def: '' }], cmds: [
        L('ping', 'Verbindung prüfen', 'status', 'read', 'GET', '/api/'), L('state', 'Zustand der Entität lesen', 'status', 'read', 'GET', '/api/states/{entity}'), L('states', 'Alle Zustände lesen', 'status', 'read', 'GET', '/api/states'), L('config', 'Konfiguration lesen', 'status', 'read', 'GET', '/api/config'),
        L('light_on', 'Licht einschalten', 'steuern', 'write', 'POST', '/api/services/light/turn_on', [opt('b', 'Helligkeit', 0, 100, '%')], { bodyType: 'json', body: '{"entity_id":"{entity}"[?,"brightness_pct":{b}?]}' }),
        L('light_off', 'Licht ausschalten', 'steuern', 'write', 'POST', '/api/services/light/turn_off', [], { bodyType: 'json', body: '{"entity_id":"{entity}"}' }),
        L('light_toggle', 'Licht umschalten', 'steuern', 'write', 'POST', '/api/services/light/toggle', [], { bodyType: 'json', body: '{"entity_id":"{entity}"}' }),
        L('sw_on', 'Schalter einschalten', 'steuern', 'write', 'POST', '/api/services/switch/turn_on', [], { bodyType: 'json', body: '{"entity_id":"{entity}"}' }),
        L('sw_off', 'Schalter ausschalten', 'steuern', 'write', 'POST', '/api/services/switch/turn_off', [], { bodyType: 'json', body: '{"entity_id":"{entity}"}' }),
        L('cover_open', 'Rollladen öffnen', 'steuern', 'write', 'POST', '/api/services/cover/open_cover', [], { bodyType: 'json', body: '{"entity_id":"{entity}"}', unv: true }),
        L('cover_close', 'Rollladen schließen', 'steuern', 'write', 'POST', '/api/services/cover/close_cover', [], { bodyType: 'json', body: '{"entity_id":"{entity}"}', unv: true }),
        L('scene', 'Szene aktivieren', 'steuern', 'write', 'POST', '/api/services/scene/turn_on', [], { bodyType: 'json', body: '{"entity_id":"{entity}"}', unv: true }),
        L('script', 'Skript ausführen', 'steuern', 'write', 'POST', '/api/services/script/turn_on', [], { bodyType: 'json', body: '{"entity_id":"{entity}"}', unv: true })] }];
    const haRules = [R('r.ha', 'homeassistant', 'Home-Assistant-Entitäten', 'homeassistant.rest', [w('vendor', 'is', 'homeassistant')])];

    // ================================================================ ZIGBEE2MQTT
    const Z2M = 'https://www.zigbee2mqtt.io/guide/usage/mqtt_topics_and_messages.html';
    const z2mSets = [{ id: 'zigbee2mqtt.mqtt', vendor: 'zigbee2mqtt', name: 'Zigbee2MQTT · MQTT-Befehle', desc: 'Thema zigbee2mqtt/<Name>/set mit JSON. Was ein Gerät kann, steht in seiner „Exposes“-Liste.', proto: 'mqtt', src: Z2M, vars: [{ k: 'broker', label: 'MQTT-Broker (Adresse)', global: true, def: '' }, { k: 'base', label: 'Basis-Thema', global: true, def: 'zigbee2mqtt' }, { k: 'friendly', label: 'Name des Geräts (friendly_name)', store: true, def: '' }], cmds: [
        M('on', 'Einschalten', 'steuern', 'write', '{base}/{friendly}/set', '{"state":"ON"}'), M('off', 'Ausschalten', 'steuern', 'write', '{base}/{friendly}/set', '{"state":"OFF"}'), M('toggle', 'Umschalten', 'steuern', 'write', '{base}/{friendly}/set', '{"state":"TOGGLE"}'),
        M('bri', 'Helligkeit setzen', 'steuern', 'write', '{base}/{friendly}/set', '{"state":"ON","brightness":{b}}', [num('b', 'Helligkeit', 0, 255, 128)]),
        M('ct', 'Farbtemperatur setzen', 'steuern', 'write', '{base}/{friendly}/set', '{"color_temp":{k}}', [num('k', 'Wert', 153, 500, 300, 'mired')], { unv: true }),
        M('xy', 'Farbe setzen (xy)', 'steuern', 'write', '{base}/{friendly}/set', '{"color":{"x":{x},"y":{y}}}', [num('x', 'x', 0, 1, 0.3, '', { step: 0.001 }), num('y', 'y', 0, 1, 0.3, '', { step: 0.001 })]),
        M('get', 'Zustand anfordern', 'status', 'read', '{base}/{friendly}/get', '{"state":""}', [], { unv: true }), M('state', 'Zustand abonnieren (lesen)', 'status', 'read', '{base}/{friendly}', '', [], { sub: true })] }];
    const z2mRules = [R('r.z2m', 'zigbee2mqtt', 'Zigbee2MQTT-Geräte', 'zigbee2mqtt.mqtt', [w('vendor', 'is', 'zigbee2mqtt')])];

    // ================================================================ SONOFF DIY
    const SON = 'https://github.com/itead/Sonoff_Devices_DIY_Tools/blob/master/SONOFF%20DIY%20MODE%20Protocol%20Doc%20v1.4.md';
    const sonoffSets = [{ id: 'sonoff.diy', vendor: 'sonoff', name: 'Sonoff · DIY-Modus (LAN-API)', desc: 'Nur im DIY-Modus (Basic R3, RFR3, Mini, D1). Anschluss 8081, POST mit JSON. Die „deviceid“ steht in der eWeLink-App bzw. im mDNS-Namen.', port: 8081, src: SON, vars: [{ k: 'deviceid', label: 'Geräte-ID', store: true, def: '' }], cmds: [
        L('on', 'Einschalten', 'steuern', 'write', 'POST', '/zeroconf/switch', [], { bodyType: 'json', body: '{"deviceid":"{deviceid}","data":{"switch":"on"}}' }),
        L('off', 'Ausschalten', 'steuern', 'write', 'POST', '/zeroconf/switch', [], { bodyType: 'json', body: '{"deviceid":"{deviceid}","data":{"switch":"off"}}' }),
        L('pulse', 'Impuls (Inching)', 'steuern', 'write', 'POST', '/zeroconf/pulse', [num('ms', 'Breite', 500, 36000000, 2000, 'ms')], { bodyType: 'json', body: '{"deviceid":"{deviceid}","data":{"pulse":"on","pulseWidth":{ms}}}' }),
        L('startup', 'Zustand nach Netz-Rückkehr', 'konfig', 'write', 'POST', '/zeroconf/startup', [sel('s', 'Zustand', [['on', 'an'], ['off', 'aus'], ['stay', 'wie zuletzt']])], { bodyType: 'json', body: '{"deviceid":"{deviceid}","data":{"startup":"{s}"}}', unv: true }),
        L('info', 'Geräteinfo lesen', 'status', 'read', 'POST', '/zeroconf/info', [], { bodyType: 'json', body: '{"deviceid":"{deviceid}","data":{}}', unv: true }),
        L('signal', 'Signalstärke lesen', 'status', 'read', 'POST', '/zeroconf/signal_strength', [], { bodyType: 'json', body: '{"deviceid":"{deviceid}","data":{}}', unv: true })] }];
    const sonoffRules = [R('r.sonoff', 'sonoff', 'Sonoff-Geräte (DIY-Modus)', 'sonoff.diy', [w('vendor', 'is', 'sonoff')])];

    // ================================================================ AVM FRITZ!DECT
    const AVM = 'https://fritz.support/resources/AHA-HTTP-Interface.pdf';
    const aha = (id, name, cat, risk, cmd, params, o) => L(id, name, cat, risk, 'GET', '/webservices/homeautoswitch.lua?ain={ain}&switchcmd=' + cmd + '&sid={sid}', params || [], o);
    const avmSets = [{ id: 'avm.aha', vendor: 'avm', name: 'AVM FRITZ! · Smart-Home (AHA-HTTP)', desc: 'Läuft über die FRITZ!Box (die IP-Adresse des „Geräts“ ist die der FRITZ!Box). Seit FRITZ!OS 6.50 ist immer eine Sitzungs-ID („sid“) nötig: Anmelden über /login_sid.lua, die ID gilt etwa 20 Minuten.', src: AVM, vars: [{ k: 'sid', label: 'Sitzungs-ID (sid)', secret: true }, { k: 'ain', label: 'AIN des Geräts (ohne Leerzeichen)', store: true, def: '' }], cmds: [
        aha('on', 'Steckdose einschalten', 'steuern', 'write', 'setswitchon'), aha('off', 'Steckdose ausschalten', 'steuern', 'write', 'setswitchoff'), aha('toggle', 'Steckdose umschalten', 'steuern', 'write', 'setswitchtoggle', [], { unv: true }),
        aha('state', 'Schaltzustand lesen', 'status', 'read', 'getswitchstate'), aha('power', 'Aktuelle Leistung lesen', 'status', 'read', 'getswitchpower'), aha('energy', 'Energiezähler lesen', 'status', 'read', 'getswitchenergy'), aha('temp', 'Temperatur lesen', 'status', 'read', 'gettemperature'),
        L('list', 'Alle Geräte auflisten (XML)', 'status', 'read', 'GET', '/webservices/homeautoswitch.lua?switchcmd=getdevicelistinfos&sid={sid}'),
        aha('level', 'Helligkeit setzen (Lampe)', 'steuern', 'write', 'setlevelpercentage&level={l}', [num('l', 'Helligkeit', 0, 100, 50, '%')], { unv: true }),
        aha('hkr', 'Soll-Temperatur setzen (Heizkörperregler)', 'steuern', 'write', 'sethkrtsoll&param={p}', [num('p', 'Wert', 16, 56, 42, '', { note: 'in 0,5 °C-Schritten: 16 = 8 °C, 56 = 28 °C, 253 = AUS' })], { unv: true })] }];
    const avmRules = [R('r.avm', 'avm', 'AVM-FRITZ!-Geräte', 'avm.aha', [w('vendor', 'is', 'avm')])];

    // ================================================================ EIGENE / ALLGEMEIN
    const genericSets = [{ id: 'generic.http', vendor: 'generic', name: 'Allgemein · eigene HTTP-Befehle', desc: 'Ein Startpunkt für Geräte ohne eigenes Set: Passe die Beispiele an oder lege eigene Befehle an (✏️ Bearbeiten).', src: '', cmds: [
        L('get', 'GET-Aufruf (Beispiel)', 'status', 'read', 'GET', '/', [txt('p', 'Pfad', '/status', 'beginnt mit /')], { path: '{p}', raw: ['p'], note: 'Der Pfad wird hinter die IP-Adresse gesetzt.' }),
        L('post', 'POST mit JSON (Beispiel)', 'steuern', 'write', 'POST', '/api', [txt('j', 'JSON', '{"on":true}')], { bodyType: 'json', body: '{j}', raw: ['j'] })] }];
    const genericRules = [R('r.generic', 'generic', 'Allgemeine Geräte', 'generic.http', [w('vendor', 'is', 'generic')])];

    // ---------------------------------------------------------------- Prüfstatus (ehrlich)
    // Nachgelesen wurden: Shelly Gen2+ (Komponenten-Seiten), Gen1 (nur die Liste der Endpunkte), Tasmota (Aufbau /cm?cmnd=, Anmeldung, Power),
    // WLED (JSON-API), ESPHome (Schema der REST-API), Hue (CLIP v2: ein/aus, Helligkeit, xy, Gruppen), Home Assistant (REST), Zigbee2MQTT,
    // Sonoff DIY, AVM (Änderungsliste), Shelly-Cloud (v1, v2). Parameter, die dort NICHT zu sehen waren, werden mit ◔ (unv) markiert.
    shellySets.forEach(s => { if (/^shelly\.gen1\.(relay|roller|light|color|emeter|plug|sensor|trv)$/.test(s.id)) s.cmds.forEach(c => { if (/\?/.test(c.path || '')) c.unv = true; }); });
    tasmotaSets.forEach(s => { if (s.id === 'tasmota.core') s.cmds.forEach(c => { if (['on', 'off', 'toggle', 'power', 'any'].indexOf(c.id) < 0) c.unv = true; }); });
    espSets.forEach(s => s.cmds.forEach(c => { if (['sw_on', 'sw_off', 'sw_state', 'li_state', 'sensor'].indexOf(c.id) < 0) c.unv = true; }));
    avmSets.forEach(s => s.cmds.forEach(c => { if (['state', 'power', 'energy', 'temp'].indexOf(c.id) >= 0) c.unv = true; }));

    // MQTT-Sets: Zugangsdaten des Brokers (optional) – das Passwort wird nie gespeichert
    [shellySets, tasmotaSets, z2mSets].forEach(list => list.forEach(s => { if (s.proto === 'mqtt') { s.vars = s.vars || []; if (!s.vars.some(v => v.k === 'mqttuser')) s.vars.push({ k: 'mqttuser', label: 'MQTT-Benutzer (optional)', global: true, def: '' }, { k: 'mqttpass', label: 'MQTT-Passwort (optional)', secret: true }); } }));

    // ---------------------------------------------------------------- Pakete
    const packs = [
        { id: 'shelly', version: PACK_VERSION, vendor: { id: 'shelly', name: 'Shelly', icon: '🟠', color: '#f4a340', url: 'https://shelly-api-docs.shelly.cloud/', order: 1, desc: 'Allterco Shelly: Gen1 (HTTP), Gen2+/Plus/Pro/Gen3/Gen4 (RPC), MQTT und Cloud.' }, sets: shellySets, rules: shellyRules },
        { id: 'tasmota', version: PACK_VERSION, vendor: { id: 'tasmota', name: 'Tasmota', icon: '🟢', color: '#3fb950', url: 'https://tasmota.github.io/docs/', order: 2, desc: 'Offene Firmware für ESP-Geräte (Sonoff, Gosund, …).' }, sets: tasmotaSets, rules: tasmotaRules },
        { id: 'esphome', version: PACK_VERSION, vendor: { id: 'esphome', name: 'ESPHome', icon: '🏠', color: '#5db0e6', url: 'https://esphome.io/', order: 3, desc: 'Selbstgebaute ESP-Geräte mit ESPHome.' }, sets: espSets, rules: espRules },
        { id: 'wled', version: PACK_VERSION, vendor: { id: 'wled', name: 'WLED', icon: '🌈', color: '#c06af5', url: 'https://kno.wled.ge/', order: 4, desc: 'LED-Streifen und Matrizen.' }, sets: wledSets, rules: wledRules },
        { id: 'hue', version: PACK_VERSION, vendor: { id: 'hue', name: 'Philips Hue', icon: '💡', color: '#4aa8ff', url: 'https://developers.meethue.com/', order: 5, desc: 'Hue Bridge und Lampen (lokale CLIP-API v2).' }, sets: hueSets, rules: hueRules },
        { id: 'homeassistant', version: PACK_VERSION, vendor: { id: 'homeassistant', name: 'Home Assistant', icon: '🏡', color: '#41bdf5', url: 'https://www.home-assistant.io/', order: 6, desc: 'Entitäten über die REST-API einer Home-Assistant-Zentrale.' }, sets: haSets, rules: haRules },
        { id: 'zigbee2mqtt', version: PACK_VERSION, vendor: { id: 'zigbee2mqtt', name: 'Zigbee2MQTT', icon: '🐝', color: '#f5c542', url: 'https://www.zigbee2mqtt.io/', order: 7, desc: 'Zigbee-Geräte über MQTT.' }, sets: z2mSets, rules: z2mRules },
        { id: 'sonoff', version: PACK_VERSION, vendor: { id: 'sonoff', name: 'Sonoff (eWeLink DIY)', icon: '🔌', color: '#2fa4ff', url: 'https://sonoff.tech/', order: 8, desc: 'Sonoff-Geräte im lokalen DIY-Modus.' }, sets: sonoffSets, rules: sonoffRules },
        { id: 'avm', version: PACK_VERSION, vendor: { id: 'avm', name: 'AVM FRITZ!', icon: '📦', color: '#e0007a', url: 'https://fritz.support/', order: 9, desc: 'FRITZ!DECT und FRITZ!Smart über die FRITZ!Box.' }, sets: avmSets, rules: avmRules },
        { id: 'generic', version: PACK_VERSION, vendor: { id: 'generic', name: 'Allgemein / Sonstige', icon: '🧩', color: '#9aa4b2', url: '', order: 99, desc: 'Alles, was zu keinem Hersteller passt – mit eigenen Befehlen.' }, sets: genericSets, rules: genericRules }
    ];

    global.SmartHomeCommandPacks = global.SmartHomeCommandPacks || [];
    packs.forEach(p => { if (global.SmartHomeCommands && typeof global.SmartHomeCommands.registerPack === 'function') global.SmartHomeCommands.registerPack(p); else global.SmartHomeCommandPacks.push(p); });
    global.SmartHomeCommandPacksVersion = PACK_VERSION;
})(window);
