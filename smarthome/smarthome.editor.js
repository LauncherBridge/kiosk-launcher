migrateProjectsToID(); 
// ------------------------------------------------------------
//  ECHTE Fallback-Variante - JSON sind migriert
//  Create New Project klappt hier endlich.
// ------------------------------------------------------------

// ------------------------------------------------------------
// Globale Projekt-Daten (Persistenz-Grundstruktur)
// ------------------------------------------------------------
const project = {
    meta: {
        version: 1,
        created: Date.now(),
        modified: Date.now()
    },

    objects: {},     // Häuser/Wohnungen (später)
    floors: {},      // Etagen
    rooms: {},       // Räume
    doors: {},       // Türen
    windows: {},     // Fenster
    furniture: {},   // Möbel
    devices: {},     // Smart-Home-Geräte

    names: {}        // Alias-Namen für Titelzeile/Breadcrumb

};


// ------------------------------------------------------------
// Design-Erstellung für neue Türen
// ------------------------------------------------------------
function createDoorDesign(type) {

    // Basis-Defaults für alle Türtypen
    const base = {
        blatt: {
            color: "#ffffff",
            strokeWidth: 4,
            effect: "none",
            effectStrength: 0,
            effectColor: "#ffffff"
        },
        schwelle: {
            color: "#cccccc",
            strokeWidth: 2
        },
        arc: {
            color: "#ffffff",
            strokeWidth: 2
        },
        hinge: {
            color: "#ffffff",
            strokeWidth: 2
        },
        viewModes: {
            room: true,
            floor: true,
            object: true
        },
        scope: "single"
    };

    // Typ-spezifische Developer-Defaults
const typeDefaults = {

    // ✔ Zimmertür (war korrekt)
    zimmertuer: {
        blatt:   { color: "#ffcc00", strokeWidth: 5 },
        schwelle:{ color: "#222222", strokeWidth: 4 },
        arc:     { color: "#222222", strokeWidth: 2 },
        hinge:   { color: "#111111", strokeWidth: 2 }
    },

    // ✔ Haustür → Blatt in Braun
    haustuer: {
        blatt:   { color: "#8b4513", strokeWidth: 5 },
        schwelle:{ color: "#555555", strokeWidth: 3 },
        arc:     { color: "#8b4513", strokeWidth: 3 },
        hinge:   { color: "#8b4513", strokeWidth: 3 }
    },

    // ✔ Terrassentür → Blatt in Braun
    terrassentuer: {
        blatt:   { color: "#a0522d", strokeWidth: 3 },
        schwelle:{ color: "#666666", strokeWidth: 2 },
        arc:     { color: "#a0522d", strokeWidth: 2 },
        hinge:   { color: "#a0522d", strokeWidth: 2 }
    },

    // ✔ Gartentor → Blatt in Grün
    gartentor: {
        blatt:   { color: "#228b22", strokeWidth: 3 },
        schwelle:{ color: "#444444", strokeWidth: 2 },
        arc:     { color: "#228b22", strokeWidth: 2 },
        hinge:   { color: "#228b22", strokeWidth: 2 }
    },

    // ✔ Dachluke → Blatt in Grau
    dachluke: {
        blatt:   { color: "#999999", strokeWidth: 3 },
        schwelle:{ color: "#777777", strokeWidth: 2 },
        arc:     { color: "#999999", strokeWidth: 2 },
        hinge:   { color: "#999999", strokeWidth: 2 }
    },

    // ⭐ Falttür → Blatt in hellerem Gelb
    falttuer: {
        blatt:   { color: "#ffe066", strokeWidth: 3 },
        schwelle:{ color: "#222222", strokeWidth: 2 },
        arc:     { color: "#ffe066", strokeWidth: 2 },
        hinge:   { color: "#ffe066", strokeWidth: 2 }
    },

    // ⭐ Garagentor → Blatt in Braun‑Grün
    garagentor: {
        blatt:   { color: "#556b2f", strokeWidth: 4 },
        schwelle:{ color: "#444444", strokeWidth: 3 },
        arc:     { color: "#556b2f", strokeWidth: 3 },
        hinge:   { color: "#556b2f", strokeWidth: 3 }
    },

    // ⭐ Durchgang → nur Schwelle, Strich auf 7
    durchgang: {
        blatt:   { color: "#00000000", strokeWidth: 0 },   // kein Blatt
        schwelle:{ color: "#222222", strokeWidth: 7 },     // Strich = 7
        arc:     { color: "#00000000", strokeWidth: 0 },
        hinge:   { color: "#00000000", strokeWidth: 0 }
    }
};


    // Merge: Basis + Typ-Defaults
    const merged = structuredClone(base);

    if (typeDefaults[type]) {
        for (const key in typeDefaults[type]) {
            merged[key] = { ...merged[key], ...typeDefaults[type][key] };
        }
    }

    return merged;
}


/* ---------------------------------------------------------
   GLOBAL CONTEXT MENU SYSTEM
--------------------------------------------------------- */

let contextMenuEl = null;
let contextMenuOutsideHandler = null;

// Globale Editor-States (bulletproof)
let activeMode = "editor";
let activeFloorId = null;
let activeRoomId = null;

window.placeMode = null;      // "door", "window", "point", ...
window.placeSubtype = null;   // "terrassentuer", "haustuer", ...

function sanitizeProject(proj) {
    if (!proj || typeof proj !== "object") {
        console.warn("⚠️ Projekt ungültig – neu erzeugt.");
        return { meta:{}, floors:{}, rooms:{}, doors:{}, windows:{}, furniture:{}, devices:{} };
    }

    // Basisfelder sicherstellen
    proj.meta = proj.meta || {};
    proj.floors = proj.floors || {};
    proj.rooms = proj.rooms || {};
    proj.doors = proj.doors || {};
    proj.windows = proj.windows || {};
    proj.furniture = proj.furniture || {};
    proj.devices = proj.devices || {};

    // Etagen absichern (Etagen ohne Räume sind erlaubt!)
    for (const fid in proj.floors) {
        const f = proj.floors[fid];
        if (!f || typeof f !== "object") {
            proj.floors[fid] = { id: fid, name: "Etage", rooms: [] };
            continue;
        }
        f.rooms = Array.isArray(f.rooms) ? f.rooms : [];
    }

    // Räume absichern
for (const rid in proj.rooms) {
    const r = proj.rooms[rid];
    if (!r || typeof r !== "object") {
        delete proj.rooms[rid];
        continue;
    }

    // floorId reparieren (wenn Etagen existieren)
    if (!r.floorId) {
        const floorIds = Object.keys(proj.floors);
        r.floorId = floorIds.length > 0 ? floorIds[0] : null;
    }

    // Punkte/Türen/Fenster absichern
    r.points = Array.isArray(r.points) ? r.points : [];
    r.doors = Array.isArray(r.doors) ? r.doors : [];
    r.windows = Array.isArray(r.windows) ? r.windows : [];

    }
    return proj;
}




function initContextMenuSystem() {
    contextMenuEl = document.getElementById("context-menu");
}





/**
 * Öffnet ein Kontextmenü an Position (x, y)
 * items = [{ label: "Text", action: () => {} }, ...]
 */
function openContextMenu(x, y, items) {
    if (!contextMenuEl) initContextMenuSystem();

    // Vorheriges Menü schließen
    closeContextMenu();

    // Inhalt aufbauen
    contextMenuEl.innerHTML = "";
    for (const item of items) {
        if (item.separator) {
            const sep = document.createElement("div");
            sep.className = "context-menu-separator";
            contextMenuEl.appendChild(sep);
            continue;
        }

        const el = document.createElement("div");
        el.className = "context-menu-item";

        // Zusatzklasse wie "delete" übernehmen
        if (item.class) {
            el.classList.add(item.class);
        }

        el.textContent = item.label;

        el.addEventListener("click", () => {
            closeContextMenu();
            item.action();
        });

        contextMenuEl.appendChild(el);
    }

    // ⭐ 1) Menü leicht versetzt öffnen (nicht direkt unter der Maus)
    const offsetX = 8;
    const offsetY = 8;

    contextMenuEl.style.left = (x + offsetX) + "px";
    contextMenuEl.style.top = (y + offsetY) + "px";

    // Sichtbar machen
    contextMenuEl.classList.add("visible");

    // ⭐ 2) Bildschirmgrenzen prüfen und korrigieren
    const rect = contextMenuEl.getBoundingClientRect();
    const padding = 10;

    // Rechts über den Rand?
    if (rect.right > window.innerWidth) {
        contextMenuEl.style.left = (window.innerWidth - rect.width - padding) + "px";
    }

    // Unten über den Rand?
    if (rect.bottom > window.innerHeight) {
        contextMenuEl.style.top = (window.innerHeight - rect.height - padding) + "px";
    }

    // Klick außerhalb → Menü schließen
    contextMenuOutsideHandler = (ev) => {
        if (!contextMenuEl.contains(ev.target)) {
            closeContextMenu();
        }
    };
    document.addEventListener("mousedown", contextMenuOutsideHandler);
}



/**
 * Schließt das Kontextmenü
 */
function closeContextMenu() {
    if (!contextMenuEl) return;

    contextMenuEl.classList.remove("visible");
    contextMenuEl.innerHTML = "";

    if (contextMenuOutsideHandler) {
        document.removeEventListener("mousedown", contextMenuOutsideHandler);
        contextMenuOutsideHandler = null;
    }
}

function attachFloorCrumbMenu() {
    const icon = document.querySelector(".crumb-floor-icon");
    if (!icon) return;

    icon.addEventListener("click", (ev) => {
        ev.stopPropagation();

        const rect = icon.getBoundingClientRect();
        const x = rect.left;
        const y = rect.bottom + 4;

        openContextMenu(x, y, [
            {
                label: "Neue Etage",
                action: () => editorCreateFloor()
            },
            {
                label: "Etage löschen",
                action: () => editorDeleteFloor(activeFloorId)
            }
        ]);
    });
}


// ------------------------------------------------------------
// Runtime-Generierung von SmartHomeData aus project
// ------------------------------------------------------------
function generateSmartHomeDataFromProject() {
    const data = {
        floors: [],
        rooms: [],
        doors: [],
        windows: [],
        furniture: [],
        devices: []
    };

    // ---------------------------------------------------------
    // 1) Etagen sammeln
    // ---------------------------------------------------------
    for (const fid in project.floors) {
        const f = project.floors[fid];
        if (!f || typeof f !== "object") continue;

        data.floors.push({
            id: f.id,
            name: f.name || "Etage",
            rooms: Array.isArray(f.rooms) ? [...f.rooms] : []
        });
    }

    // ---------------------------------------------------------
    // 2) Räume sammeln
    // ---------------------------------------------------------
    for (const rid in project.rooms) {
        const r = project.rooms[rid];
        if (!r || typeof r !== "object") continue;

        // Räume ohne Etage ignorieren
        if (!r.floorId || !project.floors[r.floorId]) {
            console.warn("[generateSmartHomeData] Raum ohne gültige Etage ignoriert:", rid);
            continue;
        }

        data.rooms.push({
            id: r.id,
            name: r.name || "Raum",
            floorId: r.floorId,
            polygon: Array.isArray(r.points) ? r.points.map(p => ({ x: p.x, y: p.y })) : [],
            doors: Array.isArray(r.doors) ? [...r.doors] : [],
            windows: Array.isArray(r.windows) ? [...r.windows] : []
        });
    }

    // ---------------------------------------------------------
    // 3) Türen sammeln
    // ---------------------------------------------------------
    for (const did in project.doors) {
        const d = project.doors[did];
        if (!d || typeof d !== "object") continue;

        data.doors.push({ ...d });
    }

    // ---------------------------------------------------------
    // 4) Fenster sammeln
    // ---------------------------------------------------------
    for (const wid in project.windows) {
        const w = project.windows[wid];
        if (!w || typeof w !== "object") continue;

        data.windows.push({ ...w });
    }

    // ---------------------------------------------------------
    // 5) Möbel sammeln
    // ---------------------------------------------------------
    for (const fid in project.furniture) {
        const f = project.furniture[fid];
        if (!f || typeof f !== "object") continue;

        data.furniture.push({ ...f });
    }

    // ---------------------------------------------------------
    // 6) Geräte sammeln
    // ---------------------------------------------------------
    for (const did in project.devices) {
        const d = project.devices[did];
        if (!d || typeof d !== "object") continue;

        data.devices.push({ ...d });
    }

    return data;
}



// ======================================================
// Persistenz: Projekt speichern & laden (localStorage)
// ======================================================

const STORAGE_KEY = "smarthome_project_v1";





// ------------------------------------------------------------
// ID-Generator (für Räume, Türen, Fenster, Geräte, etc.)
// ------------------------------------------------------------
function createId(prefix) {
    return prefix + "_" + Math.random().toString(36).substr(2, 9);
}

// ------------------------------------------------------------
// Datenmodelle für persistente Objekte
// ------------------------------------------------------------

// Raum
function createRoomModel(id, name = null, floorId = null) {
    return {
        id,
        name,
        floorId,            // ⭐ jetzt korrekt
        type: "room",
        points: [],
        walls: [],
        doors: [],
        windows: [],
        furniture: [],
        devices: [],
        color: "#AABBCC",
        floorTexture: "default",
        isClosed: false
    };
}


function createFloorModel(id, name = null) {
    return {
        id,        // unveränderbare ID
        name,      // editierbarer Name
        type: "floor",
        rooms: []  // Liste der Raum-IDs, die zu dieser Etage gehören
    };
}



// Tür
function createDoorModel(id, type, x, y, wallIndex, t, width, design, subtype) {
    return {
        id,
        type,
        subtype,        // wichtig für spätere Resets
        x,
        y,
        wallIndex,
        t,
        width,
        hinge: null,
        side: 1,
        connectsToRoom: null,
        customName: null,

        design          // das fertige Design übernehmen
    };
}


// Fenster
function createWindowModel(id, type, x, y, wallIndex, t, width, height = 100) {
    return {
        id,
        type,
        x,
        y,
        wallIndex,
        t,
        width,
        height,
        hasRolladen: false,
        color: "#ffffff",
        customName: null
    };
}

// Möbel
function createFurnitureModel(id, type, x, y, rotation, width, height, depth) {
    return {
        id,
        type,
        x,
        y,
        rotation,
        width,
        height,
        depth,
        color: "#333333",
        customName: null
    };
}

// Smart-Home-Gerät
function createDeviceModel(id, type, model, deviceId, roomId, x, y, rotation) {
    return {
        id,
        type,
        model,
        deviceId,
        roomId,
        x,
        y,
        rotation,
        state: {},
        customName: null
    };
}




function getAllProjects() {
    const list = [];

    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);

        if (key.startsWith("project_")) {
            const json = localStorage.getItem(key);

            try {
                const data = JSON.parse(json);

                // ID aus meta oder aus Key ableiten
                const id = data.meta?.id || key.replace("project_", "");

                // Name aus meta
                const name = data.meta?.name || "(Unbenannt)";

                list.push({ id, name });

            } catch (e) {
                console.warn("⚠️ Ungültiges Projekt im Storage:", key);
            }
        }
    }

    return list;
}


function openProjectMenu(x, y) {
    const items = [];

    // ⭐ Nur im Editor sichtbar
    if (document.body.classList.contains("editor-mode")) {
        items.push({ label: "Projekt umbenennen", action: renameProject });
        items.push({ label: "Projekt kopieren", action: copyProject });
        items.push({ label: "Neue Etage", action: createNewFloor });
        items.push({ label: "Neues Projekt", action: createNewProject });
        items.push({ label: "Projekt löschen", action: deleteProject, class: "delete" });
        items.push({ separator: true });
    }

    // ⭐ Immer sichtbar (SmartHome + Editor)
    items.push({ label: "Projekt wechseln", action: switchProject });

    openContextMenu(x, y, items);
}

function renameProject() {
    startProjectRename();
}

function startProjectRename() {
    const nameEl = document.getElementById("editor-project-name-sidebar");
    if (!nameEl) return;

    const oldName = project.meta?.name || "Projekt";

    const input = document.createElement("input");
    input.type = "text";
    input.value = oldName;
    input.className = "project-rename-input";

    nameEl.replaceWith(input);
    input.focus();
    input.select();

    input.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
            ev.preventDefault();
            finishProjectRename(input.value.trim());
        }
        if (ev.key === "Escape") {
            ev.preventDefault();
            finishProjectRename(oldName);
        }
    });

    input.addEventListener("blur", () => {
        finishProjectRename(input.value.trim());
    });
}


function finishProjectRename(newName) {
    const input = document.querySelector(".project-rename-input");
    if (!input) return; // Falls kein Input existiert

    const finalName = newName || project.meta.name || "Projekt";

    // 1) Projektnamen speichern
    project.meta.name = finalName;

    // 2) Neues <span> erzeugen
    const span = document.createElement("span");
    span.id = "editor-project-name-sidebar";
    span.className = "floor-name";
    span.textContent = finalName;

    // 3) Input durch Span ersetzen
    input.replaceWith(span);

    // 4) Sidebar aktualisieren
    renderEditorProjectSidebar();

    // 5) Titelbar aktualisieren
    updateEditorTitle();

    // 6) Speichern
    saveProject();
}





function copyProject() {
    const original = JSON.parse(JSON.stringify(project));

    const newId = "proj_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);

    const copy = JSON.parse(JSON.stringify(original));

    copy.meta.id = newId;
    copy.meta.name = original.meta.name + " (Kopie)";
    copy.meta.created = Date.now();
    copy.meta.modified = Date.now();

    const floorMap = {};
    const roomMap = {};

    for (const oldFloorId of Object.keys(copy.floors)) {
        const newFloorId = "floor_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
        floorMap[oldFloorId] = newFloorId;

        copy.floors[newFloorId] = copy.floors[oldFloorId];
        copy.floors[newFloorId].id = newFloorId;

        delete copy.floors[oldFloorId];
    }

    for (const oldRoomId of Object.keys(copy.rooms)) {
        const newRoomId = "room_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
        roomMap[oldRoomId] = newRoomId;

        copy.rooms[newRoomId] = copy.rooms[oldRoomId];
        copy.rooms[newRoomId].id = newRoomId;

        delete copy.rooms[oldRoomId];
    }

    for (const floorId of Object.keys(copy.floors)) {
        copy.floors[floorId].rooms = copy.floors[floorId].rooms.map(r => roomMap[r]);
    }

    for (const roomId of Object.keys(copy.rooms)) {
        const room = copy.rooms[roomId];
        room.floorId = floorMap[room.floorId];
        remapDoorLinks(room, roomMap, copy.doors);
        ROOM_OBJECT_LIST_NAMES.forEach(n => (Array.isArray(room[n]) ? room[n] : []).forEach(o => { if (o && typeof o === "object") o.roomId = room.id; }));
    }

    localStorage.setItem("project_" + newId, JSON.stringify(copy));

    Object.keys(project).forEach(k => delete project[k]);
    Object.assign(project, copy);

    localStorage.setItem("last_project", newId);

    updateEditorTitle();
    renderEditorProjectSidebar();

    alert("Projekt wurde kopiert.");
}




function createNewProject() {
    const name = prompt("Name des neuen Projekts:");
    if (!name) return;

    const projectId = "proj_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
    const floorId   = "floor_" + Date.now();
    const roomId    = "room_" + Date.now() + "_main";

    const newProject = {
        meta: {
            id: projectId,
            name: name,
            version: 1,
            created: Date.now(),
            modified: Date.now()
        },
        floors: {
            [floorId]: {
                id: floorId,
                name: "Erdgeschoss",
                rooms: [roomId]
            }
        },
        rooms: {
            [roomId]: {
                id: roomId,
                name: "Raum",
                floorId: floorId,
                points: [],
                isClosed: false,
                doors: [],
                windows: []
            }
        }
    };

    // Projekt speichern
    const key = "project_" + newProject.meta.id;
    localStorage.setItem(key, JSON.stringify(newProject));

    // Globales Projekt ersetzen
    Object.keys(project).forEach(k => delete project[k]);
    Object.assign(project, newProject);

    // Aktive IDs setzen
    activeFloorId = floorId;
    activeRoomId  = roomId;

    // last_project aktualisieren
    localStorage.setItem("last_project", newProject.meta.id);

    // NEUEN Raum laden (Canvas wird dabei geleert)
    if (RoomDesigner && typeof RoomDesigner.loadRoom === "function") {
        RoomDesigner.loadRoom(activeRoomId);
    }

    // Titelzeile & Sidebar aktualisieren
    updateEditorTitle();
    renderEditorProjectSidebar();
}



function createNewFloor() {
    const name = prompt("Name der neuen Etage:");
    if (!name) return;

    const floorId = "floor_" + Date.now();

    // Neue Etage erzeugen (ohne Räume)
    project.floors[floorId] = {
        id: floorId,
        name: name,
        rooms: []   // Etage startet leer
    };

    // Neue Etage aktivieren
 //   activeFloorId = floorId;

    // Raum bleibt wie er ist (activeRoomId NICHT ändern)

    // Speichern
    saveProject();

    // UI aktualisieren
    renderEditorProjectSidebar();
    updateEditorTitle();
}




function deleteProject() {
    if (!confirm("Projekt wirklich löschen?")) return;

    const currentId = project.meta.id;
    const key = "project_" + currentId;

    // 1) Projekt löschen
    localStorage.removeItem(key);

    // 2) Alle verbleibenden Projekte ermitteln
    const all = getAllProjects(); // liefert [{id, name}, ...]

    // 3) Wenn noch Projekte existieren → nächstes laden
    if (all.length > 0) {
        const next = all[0].id; // nimm das erste verbleibende Projekt
        loadProject(next);
        localStorage.setItem("last_project", next);

        importToEditor();
        updateEditorTitle();
        renderEditorProjectSidebar();
        SmartHomeData = generateSmartHomeDataFromProject();
        return;
    }

    // 4) Wenn KEIN Projekt mehr existiert → neues leeres Projekt erzeugen
    const newId = "proj_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);

    Object.keys(project).forEach(k => delete project[k]);
    Object.assign(project, {
        meta: {
            id: newId,
            name: "Neues Projekt",
            version: 1,
            created: Date.now(),
            modified: Date.now()
        },
        floors: {},
        rooms: {}
    });

    saveProject();
    localStorage.setItem("last_project", newId);

    importToEditor();
    updateEditorTitle();
    renderEditorProjectSidebar();
    SmartHomeData = generateSmartHomeDataFromProject();
}




function deleteProjectFromStorage(name) {
    const key = "project_" + name;
    localStorage.removeItem(key);
}



function switchProject() {
    const projects = getAllProjects();

    if (projects.length === 0) {
        alert("Keine weiteren Projekte vorhanden.");
        return;
    }

    const modal = document.getElementById("project-switcher");
    const list = document.getElementById("project-list");
    const loadBtn = document.getElementById("project-load-btn");
    const cancelBtn = document.getElementById("project-cancel-btn");

    // Canvas für Fade-Effekt
    const canvasWrapper = document.getElementById("roomdesigner");

    // Liste füllen
    list.innerHTML = "";
projects.forEach(p => {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.name;

    // ⭐ Aktuelles Projekt markieren
    if (p.id === project.meta.id) {
        opt.classList.add("current-project");
       //  opt.disabled = true; 
    }

    list.appendChild(opt);
});


    modal.classList.remove("hidden");

    loadBtn.onclick = () => {
        const id = list.value;
        if (!id) return;

        const loaded = loadProject(id);
        if (!loaded) {
            alert("Projekt konnte nicht geladen werden.");
            return;
        }

        // ⭐ NICHT sofort schließen – sonst flackert es
        // modal.classList.add("hidden");

        // ⭐ Fade-Out starten
        canvasWrapper.style.opacity = "0";

        // ⭐ Warten bis Fade-Out fertig ist (Canvas ist jetzt dunkel)
        setTimeout(() => {

            // ⭐ Crossfade: Canvas bleibt kurz schwarz
            setTimeout(() => {

                // Jetzt erst Modal schließen
                modal.classList.add("hidden");

                // ⭐ Projektinhalt überschreiben (const!)
                Object.assign(project, loaded);

                // 1) Aktive IDs setzen
                const floorIds = Object.keys(project.floors || {});
                activeFloorId = floorIds[0] || null;

                const roomIds = Object.keys(project.rooms || {});
                activeRoomId = roomIds[0] || null;

                // 2) SmartHome-Daten neu generieren
                SmartHomeData = generateSmartHomeDataFromProject();
                SmartHomeData.structure = {
                    activeFloor: activeFloorId,
                    activeRoom: activeRoomId
                };

                // 3) Raum laden
                if (activeRoomId && project.rooms?.[activeRoomId]) {
                    RoomDesigner.loadRoom(activeRoomId);
                } else {
                    RoomDesigner.clear();
                }

                // 4) Editor-Daten übernehmen
                importToEditor();

                // 5) Sidebar + Titel aktualisieren
                renderEditorProjectSidebar();
                updateEditorTitle();

                // 6) Rendern
                RoomDesigner.render();

                // ⭐ Fade-In
                canvasWrapper.style.opacity = "1";

            }, 80); // ⭐ Crossfade-Delay

        }, 150); // Fade-Out Dauer
    };

    cancelBtn.onclick = () => {
        modal.classList.add("hidden");
    };

    document.onkeydown = (ev) => {
        if (ev.key === "Escape") {
            modal.classList.add("hidden");
            document.onkeydown = null;
        }
    };
}




function switchFloor(floorId) {
    if (!project.floors[floorId]) return;

    // Etage aktiv setzen
    activeFloorId = floorId;

    const floor = project.floors[floorId];
    const rooms = floor.rooms || [];

    // Wenn der aktuell aktive Raum NICHT zu dieser Etage gehört → Raum auf null
    if (!activeRoomId || !rooms.includes(activeRoomId)) {
        activeRoomId = null;

        // Canvas leeren
        RoomDesigner.loadRoom(null);
    }

    // Titel + Sidebar aktualisieren
    updateEditorTitle();
    renderEditorProjectSidebar();
}





// ------------------------------------------------------------
// Projekt speichern & laden
// ------------------------------------------------------------
function saveProject() {
    if (!project?.meta?.id) return;

    project.meta.modified = Date.now();

    const key = "project_" + project.meta.id;
    localStorage.setItem(key, JSON.stringify(project));

    // Undo/Redo: Änderungen gegenüber dem letzten Stand als Schritt merken
    try { if (window.EditorHistory) window.EditorHistory.capture(); } catch (err) { console.warn("[Verlauf]", err); }
}




function saveProjectAs(proj) {
    // ⭐ Neue ID erzeugen
    proj.meta.id = "proj_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
    proj.meta.created = Date.now();
    proj.meta.modified = Date.now();

    // ⭐ Speichern unter ID-Key
    const key = "project_" + proj.meta.id;
    localStorage.setItem(key, JSON.stringify(proj));

    // ⭐ Projekt aktiv machen
    Object.keys(project).forEach(k => delete project[k]);
    Object.assign(project, proj);

    // ⭐ last_project aktualisieren
    localStorage.setItem("last_project", proj.meta.id);

    // ⭐ UI aktualisieren
    updateEditorTitle();
    renderEditorProjectSidebar();

    // ⭐ SmartHomeData neu generieren
    SmartHomeData = generateSmartHomeDataFromProject();
}




function loadProject(id) {
    const key = "project_" + id;
    const json = localStorage.getItem(key);

    if (!json) {
        console.warn("⚠️ Projekt nicht gefunden:", id);
        return false;
    }

    try {
        let data = JSON.parse(json);

        // Projekt ersetzen
        Object.keys(project).forEach(k => delete project[k]);
        Object.assign(project, data);

        // IDs normalisieren (aber NICHT speichern!)
  //      normalizeProjectIds();

        // Aktive Etage setzen
        const floorIds = Object.keys(project.floors);
        activeFloorId = floorIds.length > 0 ? floorIds[0] : null;

        // Aktiven Raum setzen
        if (activeFloorId) {
            const roomIds = project.floors[activeFloorId].rooms;
            activeRoomId = roomIds.length > 0 ? roomIds[0] : null;
        } else {
            activeRoomId = null;
        }

        // last_project aktualisieren
        localStorage.setItem("last_project", project.meta.id);

        console.log("✔ Projekt geladen:", project.meta.name);
        return true;

    } catch (e) {
        console.error("❌ Fehler beim Laden des Projekts:", e);
        return false;
    }
}




function migrateProjectsToID() {
    console.group("🔧 Migration: Name-basierte Keys → ID-basierte Keys");

    const toDelete = [];
    const toCreate = [];

    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);

        if (!key.startsWith("project_")) continue;

        const json = localStorage.getItem(key);
        if (!json) continue;

        try {
            const data = JSON.parse(json);

            // ID aus meta oder aus Key ableiten
            let id = data.meta?.id;

            if (!id) {
                // Neue ID erzeugen
                id = "proj_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
                data.meta.id = id;
                console.warn("⚠️ Projekt ohne ID gefunden – neue ID vergeben:", id);
            }

            const newKey = "project_" + id;

            // Wenn alter Key != neuer Key → Migration nötig
            if (key !== newKey) {
                toCreate.push({ key: newKey, data });
                toDelete.push(key);
            }

        } catch (e) {
            console.error("❌ Fehler beim Migrieren von:", key, e);
        }
    }

    // Neue Keys anlegen
    toCreate.forEach(entry => {
        localStorage.setItem(entry.key, JSON.stringify(entry.data));
        console.log("✔ Neues Projekt gespeichert:", entry.key);
    });

    // Alte Keys löschen
    toDelete.forEach(key => {
        localStorage.removeItem(key);
        console.log("🗑️ Alter Key gelöscht:", key);
    });

    console.groupEnd();
}



// Projekt → Editor
function importToEditor() {
    // Undo/Redo: Stand des Projekts vor dem Laden merken (Normalisierungen beim Laden sind keine Benutzeränderung)
    const __histClean = window.EditorHistory ? window.EditorHistory.isClean() : false;
    try {
        return __importToEditorCore();
    } finally {
        if (window.EditorHistory) window.EditorHistory.afterImport(__histClean);
    }
}

function __importToEditorCore() {
    RoomDesigner._floorCacheDirty = true;
    window.hit = null;   // Auswahl gehört zum vorherigen Raum
    if (RoomDesigner.mode === "setWindowHinge") { RoomDesigner.mode = "points"; RoomDesigner._hingeWindowIndex = null; }   // Fenster-Auswahl gehört zum vorherigen Raum
    if (RoomDesigner.closeDoorLinkPanel) RoomDesigner.closeDoorLinkPanel();
    // Verbundene Türen: unterschiedliche Werte -> die Werte der Primärseite gelten (nur Projektdaten, still)
    try {
        if (typeof RoomDesigner.reconcileLinkedDoors === "function") {
            RoomDesigner.reconcileLinkedDoors(project.rooms?.[activeRoomId]?.floorId ?? activeFloorId, { useEditor: false });
        }
    } catch (err) { console.warn("[Tür-Abgleich]", err); }
    try {
        
        // Designer-Modus sichern
        const wasDesignerMode = RoomDesigner.isDesignerMode;
        const wasDesignerSelection = RoomDesigner.designerSelection;
        
        // 1) Projekt absichern
        if (!project || typeof project !== "object") {
            project = { meta: {}, floors: {}, rooms: {} };
        }
        if (!project.rooms) project.rooms = {};
        if (!project.floors) project.floors = {};

        // ❌ WICHTIG:
        // KEIN automatisches "ersten Raum wählen" mehr!
        // activeRoomId wird von switchFloor / Sidebar gesetzt.

        // 2) Kein aktiver Raum → Etage anzeigen, Raum leer, Canvas leer
        if (!activeRoomId) {

            const projectEl = document.getElementById("editor-project-name");
            if (projectEl) projectEl.textContent = project.meta?.name || "Projekt";

            const floorEl = document.getElementById("editor-floor-name");
            if (floorEl) {
                const floor = activeFloorId ? project.floors[activeFloorId] : null;
                floorEl.textContent = floor?.name || "Etage";
            }

            const roomEl = document.getElementById("editor-room-name");
            if (roomEl) roomEl.textContent = "";

            // Canvas leeren
            RoomDesigner.points = [];
            RoomDesigner.doors = [];
            RoomDesigner.windows = [];
            RoomDesigner.clearRoomObjects();
            RoomDesigner.isClosed = false;
            RoomDesigner.updateWalls();
            RoomDesigner.render();

            renderEditorProjectSidebar();
            return;
        }

        // 3) Raum laden
        const room = project.rooms[activeRoomId];
        if (!room) return;

        // Floor synchronisieren
        activeFloorId = room.floorId;

        // 4) Titel setzen
        const projectEl = document.getElementById("editor-project-name");
        if (projectEl) projectEl.textContent = project.meta?.name || "Projekt";

        const floorEl = document.getElementById("editor-floor-name");
        if (floorEl) {
            const floor = project.floors[room.floorId];
            floorEl.textContent = floor?.name || "Etage";
        }

        const roomEl = document.getElementById("editor-room-name");
        if (roomEl) roomEl.textContent = room.name || room.id;

        // 5) Raumdaten übertragen
        RoomDesigner.points = (room.points || []).map(p => ({ x: p.x, y: p.y }));
        RoomDesigner.isClosed = room.isClosed || false;

        // RoomDesigner.doors = (room.doors || [])
        //    .map(id => project.doors?.[id])
        //    .filter(Boolean)
        //    .map(d => ({ ...d }));
        RoomDesigner.doors = resolveRoomEntries(room.doors, project.doors).map(d => {
            const copy = { ...d };
            ensureDoorDesignStructure(copy);
            return copy;
        });


        // Fenster: eingebettete Objekte ODER ID-Verweise (früher gingen eingebettete Fenster hier verloren)
        RoomDesigner.windows = resolveRoomEntries(room.windows, project.windows).map(w => ({ ...w }));

        RoomDesigner.loadRoomObjects(room);

        RoomDesigner.updateWalls();
        RoomDesigner.centerView();
        RoomDesigner.render();

        // 6) Sidebar aktualisieren
        renderEditorProjectSidebar();

        // Designer-Modus wiederherstellen
        RoomDesigner.isDesignerMode = wasDesignerMode;
        RoomDesigner.designerSelection = wasDesignerSelection;
        
    }
    catch (err) {
        console.error("❌ importToEditor Fehler:", err);
    }
}




// ------------------------------------------------------------
// Manuelles Speichern des aktuellen Editor-Zustands
// ------------------------------------------------------------
function saveCurrentRoom() {
    this.exportFromEditor();
    saveProject();
    console.log("[Persistenz] Projekt gespeichert.");
}

// ------------------------------------------------------------
// Manuelles Laden des aktuellen Projekts
// ------------------------------------------------------------
function loadCurrentRoom() {
    const id = localStorage.getItem("last_project");

    if (!id) {
        console.log("[Persistenz] Kein last_project gefunden.");
        return false;
    }

    const loaded = loadProject(id);

    if (loaded) {
        importToEditor();
        console.log("[Persistenz] Projekt geladen:", id);
        return true;
    } else {
        console.log("[Persistenz] Projekt konnte nicht geladen werden:", id);
        return false;
    }
}


// ------------------------------------------------------------------------------------------------------------------------
// ------------------------------------------------------------------------------------------------------------------------
// ------------------------------------------------------------------------------------------------------------------------
// ------------------------------------------------------------------------------------------------------------------------
// ------------------------------------------------------------------------------------------------------------------------

// ======================================================================
// Platzierbare Raumobjekte: Möbel, Elektrogeräte (inkl. Lampen), Smart-Device-Container, Gartenelemente
// Sie werden wie Türen/Fenster pro Raum gespeichert (eingebettet in project.rooms[id]).
//   furniture -> room.furniture | device -> room.devices (Elektrogeräte)
//   smart -> room.smartContainers | garden -> room.garden
// ======================================================================
const ROOM_OBJECT_CATEGORIES = {
    furniture: { list: "furniture",       idPrefix: "furniture", label: "Möbel" },
    device:    { list: "devices",         idPrefix: "device",    label: "Elektrogerät" },
    smart:     { list: "smartContainers", idPrefix: "smart",     label: "Smart-Device-Container" },
    garden:    { list: "garden",          idPrefix: "garden",    label: "Gartenelement" }
};
const ROOM_OBJECT_HIT_TYPES = new Set(Object.keys(ROOM_OBJECT_CATEGORIES));
const ROOM_OBJECT_DRAW_ORDER = ["garden", "furniture", "device", "smart"];
const ROOM_OBJECT_LIST_NAMES = ROOM_OBJECT_DRAW_ORDER.map(k => ROOM_OBJECT_CATEGORIES[k].list);

// Größen in Editor-Pixeln (40 px = 1 m, wie RoomDesigner.PIXELS_PER_METER)
const ROOM_OBJECT_CATALOG = {
    furniture_sofa: { cat: "furniture", type: "sofa", label: "Sofa", w: 80, h: 36, icon: "🛋️", color: "#8aafc0" },
    furniture_sessel: { cat: "furniture", type: "sessel", label: "Sessel", w: 32, h: 32, icon: "💺", color: "#8aafc0" },
    furniture_couchtisch: { cat: "furniture", type: "couchtisch", label: "Couchtisch", w: 40, h: 24, icon: "☕", color: "#c9a97a" },
    furniture_lowboard: { cat: "furniture", type: "lowboard", label: "TV-Board / Lowboard", w: 56, h: 16, icon: "📺", color: "#b08d6a" },
    furniture_regal: { cat: "furniture", type: "regal", label: "Regal", w: 40, h: 10, icon: "📚", color: "#b08d6a" },
    furniture_sideboard: { cat: "furniture", type: "sideboard", label: "Sideboard", w: 56, h: 18, icon: "🗄️", color: "#b08d6a" },
    furniture_vitrine: { cat: "furniture", type: "vitrine", label: "Vitrine", w: 30, h: 14, icon: "🏺", color: "#b08d6a" },
    furniture_teppich: { cat: "furniture", type: "teppich", label: "Teppich", w: 80, h: 56, icon: "▭", color: "#a08fb0" },
    furniture_tisch: { cat: "furniture", type: "tisch", label: "Tisch", w: 64, h: 36, icon: "🍽️", color: "#c9a97a" },
    furniture_esstisch: { cat: "furniture", type: "esstisch", label: "Esstisch (groß)", w: 80, h: 40, icon: "🍽️", color: "#c9a97a" },
    furniture_rundtisch: { cat: "furniture", type: "rundtisch", label: "Rundtisch", w: 36, h: 36, icon: "⭕", color: "#c9a97a", shape: "circle" },
    furniture_stuhl: { cat: "furniture", type: "stuhl", label: "Stuhl", w: 16, h: 16, icon: "🪑", color: "#c9a97a" },
    furniture_bank: { cat: "furniture", type: "bank", label: "Bank / Eckbank", w: 48, h: 16, icon: "🪑", color: "#c9a97a" },
    furniture_barhocker: { cat: "furniture", type: "barhocker", label: "Barhocker", w: 12, h: 12, icon: "🪑", color: "#c9a97a", shape: "circle" },
    furniture_kuechenmodul: { cat: "furniture", type: "kuechenmodul", label: "Küchenmodul", w: 48, h: 26, icon: "🍳", color: "#9ec2a4" },
    furniture_kuecheninsel: { cat: "furniture", type: "kuecheninsel", label: "Kücheninsel", w: 80, h: 40, icon: "🍳", color: "#9ec2a4" },
    furniture_spuele: { cat: "furniture", type: "spuele", label: "Spüle", w: 32, h: 24, icon: "🚰", color: "#9ec2a4" },
    furniture_bett: { cat: "furniture", type: "bett", label: "Bett", w: 72, h: 80, icon: "🛏️", color: "#a99bd0" },
    furniture_einzelbett: { cat: "furniture", type: "einzelbett", label: "Einzelbett", w: 40, h: 80, icon: "🛏️", color: "#a99bd0" },
    furniture_kinderbett: { cat: "furniture", type: "kinderbett", label: "Kinderbett", w: 32, h: 64, icon: "🛏️", color: "#a99bd0" },
    furniture_nachttisch: { cat: "furniture", type: "nachttisch", label: "Nachttisch", w: 14, h: 14, icon: "🔲", color: "#b08d6a" },
    furniture_schrank: { cat: "furniture", type: "schrank", label: "Schrank", w: 48, h: 24, icon: "🗄️", color: "#b08d6a" },
    furniture_kleiderschrank: { cat: "furniture", type: "kleiderschrank", label: "Kleiderschrank", w: 60, h: 24, icon: "🚪", color: "#b08d6a" },
    furniture_kommode: { cat: "furniture", type: "kommode", label: "Kommode", w: 32, h: 20, icon: "🗄️", color: "#b08d6a" },
    furniture_schreibtisch: { cat: "furniture", type: "schreibtisch", label: "Schreibtisch", w: 56, h: 28, icon: "🖥️", color: "#c9a97a" },
    furniture_buerostuhl: { cat: "furniture", type: "buerostuhl", label: "Bürostuhl", w: 18, h: 18, icon: "💺", color: "#8f9bb3", shape: "circle" },
    furniture_aktenschrank: { cat: "furniture", type: "aktenschrank", label: "Aktenschrank", w: 24, h: 16, icon: "🗄️", color: "#8f9bb3" },
    furniture_garderobe: { cat: "furniture", type: "garderobe", label: "Garderobe", w: 40, h: 12, icon: "🧥", color: "#b08d6a" },
    furniture_schuhschrank: { cat: "furniture", type: "schuhschrank", label: "Schuhschrank", w: 32, h: 14, icon: "👟", color: "#b08d6a" },
    furniture_badewanne: { cat: "furniture", type: "badewanne", label: "Badewanne", w: 68, h: 30, icon: "🛁", color: "#9fd3e6" },
    furniture_dusche: { cat: "furniture", type: "dusche", label: "Dusche", w: 36, h: 36, icon: "🚿", color: "#9fd3e6" },
    furniture_waschbecken: { cat: "furniture", type: "waschbecken", label: "Waschbecken", w: 24, h: 16, icon: "🚰", color: "#9fd3e6" },
    furniture_toilette: { cat: "furniture", type: "toilette", label: "Toilette", w: 16, h: 24, icon: "🚽", color: "#9fd3e6" },
    furniture_treppe: { cat: "furniture", type: "treppe", label: "Treppe", w: 36, h: 96, icon: "🪜", color: "#9a9a9a" },
    furniture_kamin: { cat: "furniture", type: "kamin", label: "Kamin / Ofen", w: 32, h: 20, icon: "🔥", color: "#e59a7a" },
    furniture_klavier: { cat: "furniture", type: "klavier", label: "Klavier", w: 56, h: 24, icon: "🎹", color: "#8f9bb3" },
    device_kuehlschrank: { cat: "device", type: "kuehlschrank", label: "Kühlschrank", w: 26, h: 26, icon: "🧊", color: "#9fd3e6" },
    device_gefrierschrank: { cat: "device", type: "gefrierschrank", label: "Gefrierschrank", w: 26, h: 26, icon: "❄️", color: "#9fd3e6" },
    device_herd: { cat: "device", type: "herd", label: "Herd", w: 26, h: 26, icon: "🔥", color: "#e59a7a" },
    device_backofen: { cat: "device", type: "backofen", label: "Backofen", w: 24, h: 24, icon: "♨️", color: "#e59a7a" },
    device_mikrowelle: { cat: "device", type: "mikrowelle", label: "Mikrowelle", w: 20, h: 14, icon: "🍲", color: "#e59a7a" },
    device_geschirrspueler: { cat: "device", type: "geschirrspueler", label: "Geschirrspüler", w: 24, h: 24, icon: "🍽️", color: "#b8c4e8" },
    device_dunstabzug: { cat: "device", type: "dunstabzug", label: "Dunstabzugshaube", w: 24, h: 16, icon: "💨", color: "#b8c4e8" },
    device_kaffeemaschine: { cat: "device", type: "kaffeemaschine", label: "Kaffeemaschine", w: 10, h: 10, icon: "☕", color: "#c9a97a", shape: "circle" },
    device_wasserkocher: { cat: "device", type: "wasserkocher", label: "Wasserkocher", w: 9, h: 9, icon: "♨️", color: "#c9a97a", shape: "circle" },
    device_waschmaschine: { cat: "device", type: "waschmaschine", label: "Waschmaschine", w: 26, h: 26, icon: "🧺", color: "#b8c4e8" },
    device_trockner: { cat: "device", type: "trockner", label: "Wäschetrockner", w: 26, h: 26, icon: "🌀", color: "#b8c4e8" },
    device_saugroboter: { cat: "device", type: "saugroboter", label: "Saugroboter", w: 14, h: 14, icon: "🤖", color: "#8f9bb3", shape: "circle" },
    device_luftreiniger: { cat: "device", type: "luftreiniger", label: "Luftreiniger", w: 12, h: 12, icon: "🌬️", color: "#9fd3e6", shape: "circle" },
    device_luftentfeuchter: { cat: "device", type: "luftentfeuchter", label: "Luftentfeuchter", w: 14, h: 10, icon: "💧", color: "#9fd3e6" },
    device_ventilator: { cat: "device", type: "ventilator", label: "Ventilator", w: 14, h: 14, icon: "🌀", color: "#9fd3e6", shape: "circle" },
    device_klimaanlage: { cat: "device", type: "klimaanlage", label: "Klimaanlage", w: 36, h: 10, icon: "❄️", color: "#9fd3e6" },
    device_heizkoerper: { cat: "device", type: "heizkoerper", label: "Heizkörper", w: 60, h: 8, icon: "♨️", color: "#e59a7a" },
    device_heizluefter: { cat: "device", type: "heizluefter", label: "Heizlüfter", w: 14, h: 10, icon: "🔥", color: "#e59a7a" },
    device_boiler: { cat: "device", type: "boiler", label: "Warmwasserspeicher", w: 20, h: 20, icon: "🚿", color: "#b8c4e8", shape: "circle" },
    device_fernseher: { cat: "device", type: "fernseher", label: "Fernseher", w: 48, h: 12, icon: "📺", color: "#8f9bb3" },
    device_beamer: { cat: "device", type: "beamer", label: "Beamer", w: 14, h: 12, icon: "📽️", color: "#8f9bb3" },
    device_soundbar: { cat: "device", type: "soundbar", label: "Soundbar", w: 36, h: 6, icon: "🔊", color: "#8f9bb3" },
    device_lautsprecher: { cat: "device", type: "lautsprecher", label: "Lautsprecher", w: 10, h: 10, icon: "🔈", color: "#8f9bb3", shape: "circle" },
    device_spielkonsole: { cat: "device", type: "spielkonsole", label: "Spielkonsole", w: 14, h: 10, icon: "🎮", color: "#8f9bb3" },
    device_pc: { cat: "device", type: "pc", label: "Computer", w: 18, h: 20, icon: "🖥️", color: "#8f9bb3" },
    device_monitor: { cat: "device", type: "monitor", label: "Monitor", w: 24, h: 8, icon: "🖥️", color: "#8f9bb3" },
    device_drucker: { cat: "device", type: "drucker", label: "Drucker", w: 20, h: 16, icon: "🖨️", color: "#8f9bb3" },
    device_router: { cat: "device", type: "router", label: "Router / WLAN", w: 10, h: 8, icon: "📶", color: "#8f9bb3" },
    device_steckdose: { cat: "device", type: "steckdose", label: "Steckdose", w: 8, h: 8, icon: "🔌", color: "#c8c8c8", shape: "circle" },
    device_lichtschalter: { cat: "device", type: "lichtschalter", label: "Lichtschalter", w: 8, h: 8, icon: "🔘", color: "#c8c8c8", shape: "circle" },
    device_thermostat: { cat: "device", type: "thermostat", label: "Thermostat", w: 10, h: 10, icon: "🌡️", color: "#e59a7a", shape: "circle" },
    device_wallbox: { cat: "device", type: "wallbox", label: "Wallbox", w: 12, h: 8, icon: "🔋", color: "#c8c8c8" },
    device_kamera: { cat: "device", type: "kamera", label: "Kamera", w: 10, h: 10, icon: "📷", color: "#8f9bb3", shape: "circle" },
    device_bewegungsmelder: { cat: "device", type: "bewegungsmelder", label: "Bewegungsmelder", w: 10, h: 10, icon: "👁️", color: "#8f9bb3", shape: "circle" },
    device_rauchmelder: { cat: "device", type: "rauchmelder", label: "Rauchmelder", w: 10, h: 10, icon: "🚨", color: "#8f9bb3", shape: "circle" },
    device_tuerklingel: { cat: "device", type: "tuerklingel", label: "Türklingel", w: 8, h: 8, icon: "🔔", color: "#8f9bb3", shape: "circle" },
    device_lampe_decke: { cat: "device", type: "lampe_decke", label: "Deckenleuchte", w: 28, h: 28, icon: "💡", color: "#ffd76a", shape: "circle" },
    device_lampe_pendel: { cat: "device", type: "lampe_pendel", label: "Pendelleuchte", w: 24, h: 24, icon: "🏮", color: "#ffcf7a", shape: "circle" },
    device_lampe_kronleuchter: { cat: "device", type: "lampe_kronleuchter", label: "Kronleuchter", w: 36, h: 36, icon: "🕯️", color: "#ffdf91", shape: "circle" },
    device_lampe_spot: { cat: "device", type: "lampe_spot", label: "Einbaustrahler", w: 12, h: 12, icon: "◉", color: "#fff0a8", shape: "circle" },
    device_lampe_schiene: { cat: "device", type: "lampe_schiene", label: "Schienenstrahler", w: 80, h: 10, icon: "🔦", color: "#ffe08a" },
    device_lampe_steh: { cat: "device", type: "lampe_steh", label: "Stehlampe", w: 16, h: 16, icon: "💡", color: "#ffd76a", shape: "circle" },
    device_lampe_tisch: { cat: "device", type: "lampe_tisch", label: "Tischlampe", w: 14, h: 14, icon: "💡", color: "#ffd76a", shape: "circle" },
    device_lampe_schreibtisch: { cat: "device", type: "lampe_schreibtisch", label: "Schreibtischlampe", w: 14, h: 14, icon: "🔆", color: "#ffe08a", shape: "circle" },
    device_lampe_nachttisch: { cat: "device", type: "lampe_nachttisch", label: "Nachttischlampe", w: 12, h: 12, icon: "💡", color: "#ffcf7a", shape: "circle" },
    device_lampe_wand: { cat: "device", type: "lampe_wand", label: "Wandleuchte", w: 22, h: 8, icon: "🔆", color: "#ffd76a" },
    device_lampe_led: { cat: "device", type: "lampe_led", label: "LED-Streifen", w: 100, h: 5, icon: "▰", color: "#ffe9a0" },
    device_lampe_roehre: { cat: "device", type: "lampe_roehre", label: "Lichtleiste / Röhre", w: 72, h: 8, icon: "▭", color: "#fff3b8" },
    smart_container: { cat: "smart", type: "smartcontainer", label: "SmartDevice‑Container", w: 26, h: 26, icon: "📦", color: "#f0c66e", shape: "circle" },
    smart_box: { cat: "smart", type: "smartbox", label: "SmartDevice‑Box", w: 26, h: 26, icon: "🔲", color: "#f0c66e" },
    smart_platzhalter: { cat: "smart", type: "platzhalter", label: "Virtueller Platzhalter", w: 26, h: 26, icon: "💠", color: "#f0c66e", shape: "circle", dashed: true },
    garden_pflanze: { cat: "garden", type: "pflanze", label: "Pflanze", w: 26, h: 26, icon: "🌿", color: "#83b68a", shape: "circle" },
    garden_markise: { cat: "garden", type: "markise", label: "Markise", w: 120, h: 40, icon: "⛱️", color: "#e8b4b4" },
    garden_gartenmoebel: { cat: "garden", type: "gartenmoebel", label: "Gartenmöbel", w: 64, h: 36, icon: "🪑", color: "#c4b48a" },
    garden_zaun: { cat: "garden", type: "zaun", label: "Zaun", w: 120, h: 8, icon: "▦", color: "#b9a37c" }
};
const ROOM_OBJECT_BY_TYPE = {};
Object.values(ROOM_OBJECT_CATALOG).forEach(d => { ROOM_OBJECT_BY_TYPE[d.type] = d; });

// Fenstertypen. "fenster" bleibt der bisherige Typ (Einfach), damit vorhandene Fenster unverändert bleiben.
const WINDOW_TYPES = {
    fenster:         { label: "Fenster",        width: 80 },
    fenster_doppelt: { label: "Doppelfenster",  width: 120 },
    fenster_kipp:    { label: "Kippfenster",    width: 80 },
    fenster_schiebe: { label: "Schiebefenster", width: 140 },
    fenster_rund:    { label: "Rundes Fenster", width: 36 },
    dachfenster:     { label: "Dachfenster",    width: 100 }
};
// Sidebar-Kennung (index.html: data-type) -> Fenstertyp
const WINDOW_SIDEBAR_KEYS = {
    window_einfach: "fenster",
    window_doppelt: "fenster_doppelt",
    window_kipp: "fenster_kipp",
    window_schiebe: "fenster_schiebe",
    window_rund: "fenster_rund",
    window_dachfenster: "dachfenster"
};
// Namen der Türtypen (Anzeige am ausgewählten Element)
const DOOR_LABELS = {
    zimmertuer: "Zimmertür", haustuer: "Haustür", terrassentuer: "Terrassentür", falttuer: "Falttür", schiebetuer: "Schiebetür",
    garagentor: "Garagentor", gartentor: "Gartentor", dachluke: "Dachluke", durchgang: "Offener Durchgang"
};

// ---------------------------------------------------------------------
// Fenster: Anschlagseite (hinge) und Öffnungsrichtung (side) – gleichartig zu Türen
//   hinge = "start" | "end"  : Ende der Fensteröffnung (in Richtung der Wand), an dem der Flügel angeschlagen ist
//   side  = 1 | -1           : Seite der Wand, auf die sich das Fenster öffnet (gleiche Rechenregel wie bei Türen)
// Je nach Typ bedeuten die Werte:
//   Fenster / Rundes Fenster : Drehflügel, hinge = Anschlag, side = Öffnungsrichtung
//   Doppelfenster            : beide Flügel (je ein Viertelkreis) schwingen zur Seite side (hinge ohne Wirkung)
//   Kippfenster              : kippt zur Seite side (hinge ohne Wirkung)
//   Schiebefenster           : hinge = Ende, zu dem der bewegliche Flügel schiebt; side = Laufschiene des beweglichen Flügels
//   Dachfenster              : Klappe öffnet zur Seite side (hinge ohne Wirkung)
// Fehlen die Werte (ältere Fenster): Anschlag "start", Öffnung zum Rauminneren.
// ---------------------------------------------------------------------
const WINDOW_CAPS = {
    fenster:         { hinge: true,  hint: "Anschlagseite" },
    fenster_doppelt: { hinge: false, hint: "Öffnungsseite der Flügel" },
    fenster_kipp:    { hinge: false, hint: "Kipprichtung" },
    fenster_schiebe: { hinge: true,  hint: "Schieberichtung" },
    fenster_rund:    { hinge: true,  hint: "Anschlagseite" },
    dachfenster:     { hinge: false, hint: "Öffnungsseite" }
};

function windowHint(type) { return (WINDOW_CAPS[type] || WINDOW_CAPS.fenster).hint; }

// tx/ty = Richtung der Wand, nI = Normale zum Rauminneren (optional)
function windowOpening(w, tx, ty, nI) {
    const half = (Number(w.width) || 80) / 2;
    const A = { x: w.x - tx * half, y: w.y - ty * half };
    const B = { x: w.x + tx * half, y: w.y + ty * half };
    const endH = w.hinge === "end";
    const H = endH ? B : A, O = endH ? A : B;
    const n = endH ? { x: -tx, y: -ty } : { x: tx, y: ty };          // von der Anschlagseite zur freien Seite
    const p = { x: -n.y, y: n.x };
    let s = 1;
    if (w.side === 1 || w.side === -1) s = w.side;
    else if (nI && (nI.x * p.x + nI.y * p.y) < 0) s = -1;           // Standard: zum Rauminneren
    return { A, B, H, O, n, p, s, half, L: half * 2, o: { x: p.x * s, y: p.y * s }, hinge: endH ? "end" : "start" };
}

function roomObjectDef(typeOrKey) {
    return ROOM_OBJECT_CATALOG[typeOrKey] || ROOM_OBJECT_BY_TYPE[typeOrKey] || null;
}

// Türen/Fenster liegen je nach Projektalter eingebettet (Objekte) oder als ID-Verweise vor.
function resolveRoomEntries(entries, table) {
    return (Array.isArray(entries) ? entries : [])
        .map(e => (typeof e === "string" || typeof e === "number") ? table?.[e] : e)
        .filter(e => e && typeof e === "object");
}

// ---------------------------------------------------------------------
// Zustände: Türen und Fenster = isOpen (fehlt der Wert: geschlossen), Elektrogeräte = state.on
// (optional state.brightness 0-100). Diese Werte sind der von Hand eingestellte Zustand und stehen im Projekt-JSON.
// Rolladen (Fenster mit hasRolladen): rolladenPos = Schließgrad in % (0 = komplett offen / hochgezogen,
// 100 = komplett geschlossen / heruntergelassen, dazwischen = halb offen). Fehlt der Wert: komplett offen.
// Live-Werte (window.SmartHomeLiveState, definiert in smarthome.view.js; später z. B. von Shelly-Sensoren)
// überlagern die gespeicherten Werte nur bei der Anzeige und werden nicht ins Projekt geschrieben.
// ---------------------------------------------------------------------
function liveStates() { return (typeof window !== "undefined" && window.SmartHomeLiveState) || null; }

function elementIsOpen(o) {
    const l = liveStates();
    if (l && typeof l.isOpen === "function") return !!l.isOpen(o);
    return !!(o && o.isOpen);
}

function deviceIsOn(o) {
    const l = liveStates();
    if (l && typeof l.isOn === "function") return !!l.isOn(o);
    return !!(o && o.state && o.state.on);
}

function deviceBrightness(o) {
    const l = liveStates();
    if (l && typeof l.brightness === "function") return l.brightness(o);
    const b = Number(o && o.state && o.state.brightness);
    return Number.isFinite(b) ? Math.max(0, Math.min(100, b)) : null;
}

// Schließgrad des Rolladens in % (0 = offen, 100 = geschlossen); Live-Wert hat Vorrang vor dem gespeicherten
function rolladenPos(w) {
    const l = liveStates();
    if (l && typeof l.rolladen === "function") {
        const v = Number(l.rolladen(w));
        if (Number.isFinite(v)) return Math.max(0, Math.min(100, v));
    }
    const v = Number(w && w.rolladenPos);
    return Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0;
}

function rolladenLabel(pos) {
    return pos <= 0 ? "offen" : (pos >= 100 ? "geschlossen" : "halb offen (" + Math.round(pos) + " %)");
}

// Von Hand eingestellt: ein früherer Live-Wert gilt dann nicht mehr (keys = nur diese Werte, sonst alle des Elements)
function clearLiveState(id, keys) {
    const l = liveStates();
    if (!l || !id) return;
    if (keys && typeof l.unset === "function") l.unset(id, keys);
    else if (typeof l.clear === "function") l.clear(id);
}

// Kopie einer Tür mit dem aktuell wirksamen Offen-Zustand (nur wenn ein Live-Wert abweicht)
function withLiveOpen(d) {
    if (!d || !d.id) return d;
    const open = elementIsOpen(d);
    return open === !!d.isOpen ? d : Object.assign({}, d, { isOpen: open });
}

// Einschalt-Symbol (SVG, unabhängig von Schriftarten); grün = eingeschaltet
const POWER_SVG = on => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="' + (on ? "#6fe3a0" : "#ffffff") +
    '" stroke-width="2.4" stroke-linecap="round"><path d="M12 3v8"/><path d="M6.4 6.8a8 8 0 1 0 11.2 0"/></svg>';

function createRoomObject(key, x, y, roomId) {
    const def = ROOM_OBJECT_CATALOG[key];
    if (!def) return null;
    const o = {
        id: createId(ROOM_OBJECT_CATEGORIES[def.cat].idPrefix),
        type: def.type,
        x: x,
        y: y,
        rotation: 0,
        width: def.w,
        height: def.h,
        color: def.color,
        customName: null,
        roomId: roomId || null
    };
    if (def.cat === "device") { o.model = null; o.deviceId = null; o.state = {}; }
    if (def.cat === "smart") { o.linkedObjectId = null; o.capabilities = []; o.deviceBindings = []; }
    return o;
}

// Tiefe Kopie der Raumobjekte mit neuen IDs (für Raum-/Etagen-Duplikate).
function cloneRoomObjects(srcRoom, newRoomId) {
    const out = {};
    const idMap = {};
    ROOM_OBJECT_DRAW_ORDER.forEach(hit => {
        const cat = ROOM_OBJECT_CATEGORIES[hit];
        out[cat.list] = (Array.isArray(srcRoom?.[cat.list]) ? srcRoom[cat.list] : [])
            .filter(o => o && typeof o === "object")
            .map(o => {
                const c = JSON.parse(JSON.stringify(o));
                const newId = createId(cat.idPrefix);
                if (c.id) idMap[c.id] = newId;
                c.id = newId;
                if (newRoomId) c.roomId = newRoomId;
                return c;
            });
    });
    (out.smartContainers || []).forEach(c => {
        if (c.linkedObjectId) c.linkedObjectId = idMap[c.linkedObjectId] || null;
    });
    return out;
}

// ---------------------------------------------------------------------
// Etagenansicht: Geometrie-Helfer
// ---------------------------------------------------------------------
const FLOOR_SWAP_KEYS = ["points", "walls", "doors", "windows", "isClosed", "furniture", "devices", "smartContainers", "garden"];

function pointInPolygonXY(x, y, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
        if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-9) + xi)) inside = !inside;
    }
    return inside;
}

// Position des Ankers: Schwerpunkt, ansonsten ein Punkt innerhalb des Raumes.
function roomAnchorPoint(points) {
    const pts = (points || []).filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.y));
    if (pts.length < 3) return null;

    let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const f = pts[j].x * pts[i].y - pts[i].x * pts[j].y;
        a += f; cx += (pts[j].x + pts[i].x) * f; cy += (pts[j].y + pts[i].y) * f;
    }
    a /= 2;
    if (Math.abs(a) < 1e-6) {
        return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
    }
    cx /= (6 * a); cy /= (6 * a);
    if (pointInPolygonXY(cx, cy, pts)) return { x: cx, y: cy };

    // Konkaver Raum: nächster innerer Rasterpunkt zum Schwerpunkt
    const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x));
    const minY = Math.min(...pts.map(p => p.y)), maxY = Math.max(...pts.map(p => p.y));
    let best = null, bestD = Infinity;
    for (let i = 0; i < 20; i++) {
        for (let j = 0; j < 20; j++) {
            const px = minX + (i + 0.5) / 20 * (maxX - minX), py = minY + (j + 0.5) / 20 * (maxY - minY);
            if (!pointInPolygonXY(px, py, pts)) continue;
            const d = Math.hypot(px - cx, py - cy);
            if (d < bestD) { bestD = d; best = { x: px, y: py }; }
        }
    }
    return best || { x: pts[0].x, y: pts[0].y };
}

// Ankersymbol als Vektorgrafik (unabhängig von Schriftarten). size = Gesamtgröße in Welt-Einheiten.
function drawAnchorIcon(ctx, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    const u = size / 24;
    ctx.scale(u, u);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath(); ctx.arc(0, -8.5, 2.6, 0, Math.PI * 2); ctx.stroke();           // Ring
    ctx.beginPath(); ctx.moveTo(0, -5.9); ctx.lineTo(0, 9.5); ctx.stroke();           // Schaft
    ctx.beginPath(); ctx.moveTo(-4.5, -3); ctx.lineTo(4.5, -3); ctx.stroke();         // Stock
    ctx.beginPath();                                                                    // Arme
    ctx.moveTo(-8.5, 3.5);
    ctx.quadraticCurveTo(-7.5, 10.5, 0, 10.5);
    ctx.quadraticCurveTo(7.5, 10.5, 8.5, 3.5);
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8.5, 3.5); ctx.lineTo(-11, 6.2); ctx.moveTo(-8.5, 3.5); ctx.lineTo(-5.6, 5.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8.5, 3.5); ctx.lineTo(11, 6.2); ctx.moveTo(8.5, 3.5); ctx.lineTo(5.6, 5.4); ctx.stroke();
    ctx.restore();
}

// ---------------------------------------------------------------------
// Türverbindungen (alle Türen ausser Dachluke): Daten, Graph, Andocken, Abgleich
//   door.connectsToRoom  = ID des verbundenen Raums (gleiche Etage)
//   door.primaryRoomId   = Raum, der beim Andocken stehen bleibt (leer = automatisch)
// Eine "Verbindung" (Paar) besteht aus zwei Türen, die gegenseitig aufeinander zeigen. Real ist das EINE Tür,
// sie wird nur in beiden Räumen gespeichert. Die Werte der Primärseite gelten für beide Einträge.
// Jeder Raum hat höchstens EINEN Andockraum (Primärraum seiner Tür). So bleibt der Verbund
// ein Baum ohne Zyklen. Weitere Verbindungen (Ringschluss) verschieben nie Räume; liegen ihre Türen aber
// deckungsgleich (merged), werden sie wie verbundene Türen behandelt: nur einmal gezeichnet, Werte abgeglichen.
// ---------------------------------------------------------------------
const LINK_EPS = 0.75;          // Editor-Pixel: darunter gelten zwei Türmittelpunkte als deckungsgleich
const LINK_FMT_M = px => (Math.round(px / 40 * 100) / 100).toFixed(2).replace(".", ",") + " m";

// Die Dachluke hängt an keiner Wand und kann deshalb keine Räume verbinden.
function isLinkableDoor(d) { return !!d && d.type !== "dachluke"; }

function hasLinkValue(v) { return v !== undefined && v !== null && v !== ""; }

// Verschiebt alle Bestandteile eines gespeicherten Raumes (Punkte, Türen, Fenster, Objekte)
function translateRoomData(room, dx, dy) {
    const mv = o => {
        if (!o || typeof o !== "object") return;
        if (Number.isFinite(+o.x)) o.x = +o.x + dx;
        if (Number.isFinite(+o.y)) o.y = +o.y + dy;
    };
    (room.points || []).forEach(mv);
    resolveRoomEntries(room.doors, project.doors).forEach(mv);
    resolveRoomEntries(room.windows, project.windows).forEach(mv);
    ROOM_OBJECT_LIST_NAMES.forEach(n => (Array.isArray(room[n]) ? room[n] : []).forEach(mv));
}

// Wandsegmente wie im Editor (Index = wallIndex; Segmente mit Länge 0 bleiben als Platzhalter erhalten)
function wallSegments(points, closed) {
    const pts = (points || []).filter(p => p && Number.isFinite(+p.x) && Number.isFinite(+p.y)).map(p => ({ x: +p.x, y: +p.y }));
    const n = pts.length, segs = [];
    if (n < 2) return segs;
    const count = (closed && n > 2) ? n : n - 1;
    for (let i = 0; i < count; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
        segs.push({ a: a, b: b, len: len, ux: len ? dx / len : 0, uy: len ? dy / len : 0 });
    }
    return segs;
}

// Nächster Punkt auf den Wänden: { index, t, x, y, dist, seg }
function projectOnSegments(segs, x, y) {
    let best = null;
    segs.forEach((sg, i) => {
        if (!sg.len) return;
        const t = Math.max(0, Math.min(1, ((x - sg.a.x) * sg.ux + (y - sg.a.y) * sg.uy) / sg.len));
        const px = sg.a.x + sg.ux * sg.len * t, py = sg.a.y + sg.uy * sg.len * t;
        const dist = Math.hypot(x - px, y - py);
        if (!best || dist < best.dist) best = { index: i, t: t, x: px, y: py, dist: dist, seg: sg };
    });
    return best;
}

// Abstand der Türmitte zum Wandende, damit die Tür vollständig auf der Wand liegt
function doorMargin(width, len) { return Math.min((Number(width) || 90) / 2, len / 2); }

// Richtung der Wand, auf der die Tür liegt (nächstgelegene Wand zum Türmittelpunkt)
function nearestWallDir(pts, closed, x, y) {
    const pr = projectOnSegments(wallSegments(pts, closed), x, y);
    return pr ? { x: pr.seg.ux, y: pr.seg.uy } : null;
}

// Auf welcher Seite (Richtung n) der Tür liegt das Rauminnere? +1 / -1, 0 = unklar
function doorInteriorSide(pts, closed, door, n) {
    if (!closed || pts.length < 3) return 0;
    const e = 6;
    const a = pointInPolygonXY(door.x + n.x * e, door.y + n.y * e, pts);
    const b = pointInPolygonXY(door.x - n.x * e, door.y - n.y * e, pts);
    return a === b ? 0 : (a ? 1 : -1);
}

// Qualität einer Verbindung: parallel? gleiche Türseite (= Überlappung)? Abstand der Türmittelpunkte
function pairDockQuality(conn, pair) {
    const ps = conn.data[pair.P], ss = conn.data[pair.S];
    const gap = Math.hypot(pair.dP.x - pair.dS.x, pair.dP.y - pair.dS.y);
    const wP = nearestWallDir(ps.points, ps.closed, pair.dP.x, pair.dP.y);
    const wS = nearestWallDir(ss.points, ss.closed, pair.dS.x, pair.dS.y);
    let deviation = 0, parallel = true, sameSide = false;
    if (wP && wS) {
        const cross = wP.x * wS.y - wP.y * wS.x, dot = wP.x * wS.x + wP.y * wS.y;
        const ang = Math.abs(Math.atan2(cross, dot)) * 180 / Math.PI;
        deviation = Math.min(ang, 180 - ang);
        parallel = deviation < 2;
        if (parallel) {
            const nrm = { x: -wP.y, y: wP.x };
            const sP = doorInteriorSide(ps.points, ps.closed, pair.dP, nrm);
            const sS = doorInteriorSide(ss.points, ss.closed, pair.dS, nrm);
            sameSide = sP !== 0 && sP === sS;
        }
    }
    return { gap, parallel, deviation, sameSide };
}

// Laufen die Wände beider Türen in dieselbe Richtung? (bestimmt, ob "start"/"end" des Scharniers getauscht werden muss)
function pairSameDir(conn, pair) {
    const ps = conn.data[pair.P], ss = conn.data[pair.S];
    const wP = nearestWallDir(ps.points, ps.closed, pair.dP.x, pair.dP.y);
    const wS = nearestWallDir(ss.points, ss.closed, pair.dS.x, pair.dS.y);
    return !(wP && wS) || (wP.x * wS.x + wP.y * wS.y) >= 0;
}

// --- Abgleich der beiden Türeinträge -------------------------------------------------
// Raumbezogen (gehören zum jeweiligen Eintrag): Id, Position/Wand, Verbindung, Scharnier/Öffnungsrichtung (gespiegelt).
// Alles andere (Typ, Breite, Zustand isOpen, Design, Name ...) ist gemeinsam.
const DOOR_LOCAL_KEYS = new Set(["id", "x", "y", "wallIndex", "t", "connectsToRoom", "primaryRoomId", "linkedAt", "hinge", "side"]);
const DOOR_PROP_LABELS = { type: "Typ", subtype: "Typ", width: "Breite", height: "Höhe", isOpen: "Zustand", design: "Design", customName: "Name", hingeAngle: "Scharnier" };

function stableJson(v) {
    if (Array.isArray(v)) return "[" + v.map(stableJson).join(",") + "]";
    if (v && typeof v === "object") {
        return "{" + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ":" + stableJson(v[k])).join(",") + "}";
    }
    return JSON.stringify(v === undefined ? null : v);
}

function doorSyncProps(d) {
    const o = {};
    Object.keys(d || {}).forEach(k => { if (!DOOR_LOCAL_KEYS.has(k) && d[k] !== undefined) o[k] = JSON.parse(JSON.stringify(d[k])); });
    return o;
}

// Fingerabdrücke einer Tür zum Erkennen von Änderungen. Werte und Position getrennt: Verschiebt sich ein Raum beim Andocken,
// ändert sich nur die Position der Tür, nicht ihre Werte (sonst würden Werte der Sekundärseite die Primärseite überschreiben).
function doorPropSig(d) {
    return stableJson({ p: doorSyncProps(d), h: d.hinge === undefined ? null : d.hinge, s: d.side === undefined ? null : d.side });
}
function doorPosSig(d) {
    return (Math.round((Number(d.x) || 0) * 1000) / 1000) + "," + (Math.round((Number(d.y) || 0) * 1000) / 1000);
}

// Übernimmt die gemeinsamen Werte von src nach dst. sameDir = Wände laufen gleichgerichtet.
// Scharnier: dieselbe physische Seite -> bei gegenläufigen Wänden wechselt "start" <-> "end"; die Öffnungsrichtung (side) bleibt.
function copyDoorProps(src, dst, sameDir) {
    const sp = doorSyncProps(src);
    Object.keys(dst).forEach(k => { if (!DOOR_LOCAL_KEYS.has(k) && !(k in sp)) delete dst[k]; });
    Object.keys(sp).forEach(k => { dst[k] = sp[k]; });
    if (src.hinge === "start" || src.hinge === "end") dst.hinge = sameDir ? src.hinge : (src.hinge === "start" ? "end" : "start");
    else if (src.hinge === undefined) delete dst.hinge;
    else dst.hinge = src.hinge;
    if (src.side === undefined) delete dst.side; else dst.side = src.side;
}

// Welche Werte würden sich beim Angleichen ändern? (für den Hinweis)
function doorDiffLabels(src, dst, sameDir) {
    const probe = JSON.parse(JSON.stringify(dst));
    copyDoorProps(src, probe, sameDir);
    const labels = [];
    const add = l => { if (!labels.includes(l)) labels.push(l); };
    new Set([...Object.keys(doorSyncProps(dst)), ...Object.keys(doorSyncProps(probe))]).forEach(k => {
        if (stableJson(dst[k]) !== stableJson(probe[k])) add(DOOR_PROP_LABELS[k] || "Eigenschaften");
    });
    if ((dst.hinge === undefined ? null : dst.hinge) !== (probe.hinge === undefined ? null : probe.hinge)) add("Scharnier");
    if ((dst.side === undefined ? null : dst.side) !== (probe.side === undefined ? null : probe.side)) add("Öffnungsrichtung");
    return labels;
}

// Entfernt eine Tür aus den gespeicherten Daten eines Raumes (eingebettet oder per ID-Verweis)
function removeDoorFromRoomData(roomId, doorId) {
    const room = project.rooms?.[roomId];
    if (!room) return;
    room.doors = (Array.isArray(room.doors) ? room.doors : []).filter(e => (e && typeof e === "object" ? e.id : e) !== doorId);
    if (project.doors && project.doors[doorId]) delete project.doors[doorId];
}

// Baut aus den Türen einer Etage die Verbindungen (Paare) und die Andock-Hierarchie.
// useEditor = true: der aktive Raum wird aus dem Editor-Zustand gelesen (aktueller als der gespeicherte).
function buildDoorConnections(floorId, useEditor) {
    const floor = project.floors?.[floorId];
    const ids = (Array.isArray(floor?.rooms) ? floor.rooms : []).map(String).filter(id => project.rooms?.[id]);
    const order = {};
    ids.forEach((id, i) => { order[id] = i; });

    const act = String(activeRoomId);
    const data = {};
    ids.forEach(id => {
        const r = project.rooms[id];
        if (useEditor !== false && id === act && typeof RoomDesigner !== "undefined" && Array.isArray(RoomDesigner.points)) {
            data[id] = { points: RoomDesigner.points, closed: !!RoomDesigner.isClosed, doors: RoomDesigner.doors.filter(isLinkableDoor) };
        } else {
            data[id] = {
                points: (Array.isArray(r.points) ? r.points : []).map(p => ({ x: +p.x, y: +p.y })),
                closed: !!r.isClosed,
                doors: resolveRoomEntries(r.doors, project.doors).filter(isLinkableDoor)
            };
        }
    });

    const pairs = [];
    for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
            const X = ids[i], Y = ids[j];
            const LX = data[X].doors.filter(d => hasLinkValue(d.connectsToRoom) && String(d.connectsToRoom) === Y);
            const LY = data[Y].doors.filter(d => hasLinkValue(d.connectsToRoom) && String(d.connectsToRoom) === X);
            const cnt = Math.min(LX.length, LY.length);
            for (let k = 0; k < cnt; k++) {
                const dx = LX[k], dy = LY[k];
                const pick = v => (hasLinkValue(v) && (String(v) === X || String(v) === Y)) ? String(v) : null;
                const ex = pick(dx.primaryRoomId) || pick(dy.primaryRoomId);
                const P = ex || X;
                const S = P === X ? Y : X;
                const doors = {}; doors[X] = dx; doors[Y] = dy;
                const gap = Math.hypot(dx.x - dy.x, dx.y - dy.y);
                pairs.push({
                    key: X + "|" + Y + "|" + k, rooms: [X, Y], doors: doors,
                    P: P, S: S, dP: doors[P], dS: doors[S],
                    explicit: !!ex, k: k, docked: gap < LINK_EPS, merged: gap < LINK_EPS,
                    at: Math.max(Number(dx.linkedAt) || 0, Number(dy.linkedAt) || 0),   // wann die Verbindung angelegt wurde
                    enforced: false, reason: "", blockedBy: null
                });
            }
        }
    }

    // Andock-Hierarchie: jeder Raum hat höchstens einen Andockraum, keine Zyklen.
    // Vorrang: bereits deckungsgleiche Verbindungen (bestehendes Andocken bleibt erhalten),
    // dann ausdrücklich gesetzte Primärräume, dann ältere vor neueren Verbindungen, dann die Reihenfolge in der Etage.
    const parent = {}, children = {};
    const sorted = pairs.slice().sort((a, b) =>
        (Number(b.docked) - Number(a.docked)) || (Number(b.explicit) - Number(a.explicit)) || (a.at - b.at) ||
        (order[a.P] - order[b.P]) || (order[a.S] - order[b.S]) || (a.k - b.k));
    const reaches = (from, target) => {
        const stack = [from], seen = new Set([from]);
        while (stack.length) {
            const n = stack.pop();
            if (n === target) return true;
            (children[n] || []).forEach(c => { if (!seen.has(c)) { seen.add(c); stack.push(c); } });
        }
        return false;
    };
    sorted.forEach(e => {
        if (parent[e.S]) { e.reason = "second-parent"; e.blockedBy = parent[e.S]; return; }
        if (reaches(e.S, e.P)) { e.reason = "cycle"; return; }
        parent[e.S] = e;
        (children[e.P] = children[e.P] || []).push(e.S);
        e.enforced = true;
    });

    return {
        ids: ids, order: order, data: data, pairs: pairs, parent: parent, children: children,
        descendants(id) {
            const out = [], seen = new Set([String(id)]), stack = [String(id)];
            while (stack.length) {
                const n = stack.pop();
                (children[n] || []).forEach(c => { if (!seen.has(c)) { seen.add(c); out.push(c); stack.push(c); } });
            }
            return out;
        },
        // roomId (optional) macht die Zuordnung eindeutig, falls zwei Räume gleiche Tür-IDs haben
        pairOfDoor(door, roomId) {
            if (!door) return null;
            const rid = roomId === undefined ? null : String(roomId);
            return pairs.find(p => p.rooms.some(r => (rid === null || r === rid) && (p.doors[r] === door || (door.id && p.doors[r].id === door.id)))) || null;
        }
    };
}

// Türverbindungen auf neue Raum-IDs umschreiben (Projekt kopieren, Etage duplizieren).
// Verweise auf Räume ausserhalb der Zuordnung werden gelöscht.
function remapDoorLinks(room, idMap, doorTable) {
    resolveRoomEntries(room.doors, doorTable).forEach(d => {
        d.connectsToRoom = hasLinkValue(d.connectsToRoom) && idMap[String(d.connectsToRoom)] ? idMap[String(d.connectsToRoom)] : null;
        d.primaryRoomId = hasLinkValue(d.primaryRoomId) && idMap[String(d.primaryRoomId)] ? idMap[String(d.primaryRoomId)] : null;
    });
}

const RoomDesigner = {
    canvas: null,
    ctx: null,

    points: [],
    walls: [],
    doors: [],
    windows: [],

    // Platzierbare Raumobjekte (siehe ROOM_OBJECT_CATALOG)
    furniture: [],
    devices: [],
    smartContainers: [],
    garden: [],
    currentObjectKey: null,
    draggingObject: null,

    // Fenster-Platzierung (Typ + optional Rolladen) und Festlegen von Anschlag / Öffnungsrichtung
    currentWindowType: "fenster",
    windowRolladen: false,
    _hingeWindowIndex: null,

    // Etagenansicht
    floorMode: false,
    draggingRoom: null,
    _pendingRoomSwitch: null,
    _keepFloorView: false,
    _zoomBeforeFloor: null,
    _floorCache: {},
    _floorCacheDirty: true,
    _floorCacheKey: "",
    _hoverAnchorId: null,
    _hoverCluster: null,
    _hoverCursor: "move",
    _hiddenDoors: null,
    _renderConn: null,
    _drawRoomId: "",

    // Türverbindungen
    _linkPanelDoorId: null,
    _noticeTimer: null,
    _doorBase: null,

hoverTarget: null,

    
    hover: { x: 0, y: 0 },

    selectedPoint: null,
    selectedDoorIndex: null,
    selectedWindowIndex: null,

    isDragging: false,
    _initialized: false,

    floorColor: "rgba(255,255,255,0.03)",


    // --------------------------------------------------
    // Grid-Konfiguration
    // --------------------------------------------------
    gridSize: 40,          // Standard-Rasterweite in Pixeln
    gridColor: "#444",     // dezentes Grau
    gridAlpha: 0.25,       // normale Sichtbarkeit
    gridAlphaSnap: 0.45,   // deutlicher bei aktivem Snap
    snapEnabled: false,    // Snap zunächst aus

    // --------------------------------------------------
    // Zoom & Pan
    // --------------------------------------------------
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    
    isPanning: false,
    lastPanX: 0,
    lastPanY: 0,

    isPanCandidate: false,
    panStartX: 0,
    panStartY: 0,


    _lastClickTime: 0,
    _pendingNewPoint: null,
    _suppressNextClick: false,
    _justSnapped: false,
    
    // Touch-Zustand für Pinch-Zoom
    touchState: {
        active: false,
        startDistance: 0,
        startZoom: 1,
        lastCenterX: 0,
        lastCenterY: 0
    },

    _closingByButton: false,
    _contextJustClosed: false,

    mode: "points",   // "points" | "doors" | "windows"
    isClosed: false,

    draggingDoorIndex: null,
    draggingWindowIndex: null,

    PIXELS_PER_METER: 40,

    // Kontext-Menü
    contextMenuEl: null,
    contextTarget: null,

    // Delete-Toast
    _toastEl: null,
    _toastConfirmFn: null,

    // --------------------------------------------------
    // NEU: Editor-API-Zustand
    // --------------------------------------------------
    currentTool: "select",          // z.B. "select", "draw", "door", "window"
    currentElement: null,           // z.B. "wall", "door-single", "window-standard"
    smartDeviceAssignments: {},     // { boxId: deviceId }

    scenes: [],                     // Fallback, falls SmartHomeData.scenes nicht existiert
    programs: [],                   // Fallback, falls SmartHomeData.programs nicht existiert
    users: [],                      // Fallback, falls kein User-Store existiert
    debugLog: [],                   // einfache Debug-Sammlung

// --------------------------------------------------
// Initialisierung
// --------------------------------------------------
init() {

    if (this._initialized) return;
    this._initialized = true;

    // ------------------------------------------------------------
    // 1) Letztes Projekt (ID-basiert)
    // ------------------------------------------------------------
    let last = localStorage.getItem("last_project");
    if (!last || last === "undefined") last = null;

    // ------------------------------------------------------------
    // 2) Projekt laden
    // ------------------------------------------------------------
    let loaded = false;
    if (last) {
        loaded = loadProject(last);
    }

    // ------------------------------------------------------------
    // 3) Falls kein Projekt existiert → neues Default-Projekt
    // ------------------------------------------------------------
    if (!loaded) {

        const newId = "proj_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);

        Object.keys(project).forEach(k => delete project[k]);
        Object.assign(project, {
            meta: {
                id: newId,
                name: "Neues Projekt",
                version: 1,
                created: Date.now(),
                modified: Date.now()
            },
            floors: {},
            rooms: {}
        });

        // Etage erzeugen
        const floorId = "floor_1";
        project.floors[floorId] = createFloorModel(floorId, "Erdgeschoss");

        // Raum erzeugen
        activeRoomId = "room_1";
        project.rooms[activeRoomId] = createRoomModel(activeRoomId, "Neuer Raum", floorId);
        project.floors[floorId].rooms = [activeRoomId];

        // Speichern
        saveProject();

        // last_project setzen
        localStorage.setItem("last_project", newId);

        loaded = true;
    }

    // ------------------------------------------------------------
    // 4) Editor laden
    // ------------------------------------------------------------
    importToEditor();
    this.exportFromEditor();
    SmartHomeData = generateSmartHomeDataFromProject();

    // ------------------------------------------------------------
    // 5) Canvas & Events
    // ------------------------------------------------------------
    this.canvas = document.getElementById("roomdesigner");
    this.ctx = this.canvas.getContext("2d");

    // ⭐⭐ Noise einmalig erzeugen (richtiger Ort!)
    this.floorNoiseCanvas = document.createElement("canvas");
    this.floorNoiseCanvas.width = 5000;
    this.floorNoiseCanvas.height = 5000;


    this.generateFloorNoise();
    // ⭐⭐ Ende Noise-Init

    window.addEventListener("resize", () => this.resize());
    this.canvas.addEventListener("mousemove", (e) => this.onMove(e));
    this.canvas.addEventListener("mousedown", (e) => this.onDown(e));
    this.canvas.addEventListener("mouseup", () => this.onUp());
    this.canvas.addEventListener("contextmenu", (e) => this.onRightClick(e));
    this.canvas.addEventListener("wheel", (e) => this.onWheelZoom(e), { passive: false });
    this.canvas.addEventListener("dblclick", (e) => this.onDoubleClickZoom(e));
    this.canvas.addEventListener("touchstart", (e) => this.onTouchStart(e), { passive: false });
    this.canvas.addEventListener("touchmove", (e) => this.onTouchMove(e), { passive: false });
    this.canvas.addEventListener("touchend", (e) => this.onTouchEnd(e));

    this.createContextMenu();
    this.setupGridButton();
    this.setupGridSlider();
    this.setupResetButton();

    const projMenuBtn = document.getElementById("editor-project-menu-btn-sidebar");
    if (projMenuBtn) {
        projMenuBtn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            const rect = ev.target.getBoundingClientRect();
            openProjectMenu(rect.left, rect.bottom + 4);
        });
    }

    this.resize();
    this.centerView();   
    this.render();

    this.setupDesignerButton();
    this.isDesignerMode = false;
    this.designerSelection = null; // später: aktuell ausgewähltes Objekt im Designer


    document.getElementById("designerCloseBtn").onclick = () => {
    RoomDesigner.closeDesignerPanel();
};
    
}
,



setupDesignerButton() {
    const btn = document.getElementById("btnDesignerStart");
    if (!btn) return;

    btn.addEventListener("click", () => {

        if (!RoomDesigner.isDesignerMode) {
            RoomDesigner.isDesignerMode = true;
            RoomDesigner.designerSelection = null;

            console.log("Designer-Modus aktiviert → RoomDesigner.isDesignerMode =", RoomDesigner.isDesignerMode);
            btn.classList.add("active");
            btn.textContent = "Designer beenden";
        } else {
            RoomDesigner.isDesignerMode = false;
            RoomDesigner.designerSelection = null;

            console.log("Designer-Modus deaktiviert → RoomDesigner.isDesignerMode =", RoomDesigner.isDesignerMode);
            btn.classList.remove("active");
            btn.textContent = "Designer starten";
        }
    });
},


startDesignerMode() {
    RoomDesigner.isDesignerMode = true;   // WICHTIG: nicht this, sondern RoomDesigner
    RoomDesigner.designerSelection = null;

    console.log("Designer-Modus aktiviert");
}
,

stopDesignerMode() {
    RoomDesigner.isDesignerMode = false;
    RoomDesigner.designerSelection = null;

    console.log("Designer-Modus deaktiviert");
}
,

    
    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
     //   this.render();
    },

centerView() {
    if (this.floorMode) {
        if (!this._keepFloorView) this.centerViewOnFloor();
        return;
    }
    // Einpassen: Beim ersten Anzeigen eines Raums (Raumwechsel, Editor öffnen) wird der Zoom so gesetzt, dass der Raum die
    // nutzbare Fläche maximal ausfüllt (gleiche Ränder wie centerViewOnFloor). Bleibt der Raum derselbe (z. B. Rückgängig,
    // Neuladen nach Änderungen), bleibt der vom Benutzer gewählte Zoom erhalten.
    const fitKey = String(project?.meta?.id ?? "") + "|" + String(activeRoomId ?? "");
    const needFit = this._fitKey !== fitKey;
    this._fitKey = fitKey;

    if (!this.points || this.points.length === 0) return;

    const canvas = this.canvas;
    if (!canvas) return;

    // Nutzbare Höhe: unter der Kopfleiste (48 px + Rand) und über der unteren Werkzeugleiste (GRID / 3D / 90°)
    const fitTop = 48 + 22;
    const fitH = Math.max(200, canvas.height - 48 - 160);

    // Raum-Mitte
    const xs = this.points.map(p => p.x);
    const ys = this.points.map(p => p.y);

    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const roomCenterX = (minX + maxX) / 2;
    const roomCenterY = (minY + maxY) / 2;

    // Canvas-Mitte im Welt-Raum
    const canvasCenterX = canvas.width / 2;
    const canvasCenterY = canvas.height >= 48 + 160 + 200 ? fitTop + fitH / 2 : canvas.height / 2;   // Mitte der nutzbaren Fläche

    // Sidebar-Breiten
    const leftSidebar  = document.getElementById("editor-sidebar-left");
    const rightSidebar = document.getElementById("editor-sidebar");

    const leftWidth  = leftSidebar  ? leftSidebar.offsetWidth  : 0;
    const rightWidth = rightSidebar ? rightSidebar.offsetWidth : 0;

    if (needFit && this.points.length >= 3 && maxX > minX && maxY > minY) {
        const availW = Math.max(200, canvas.width - leftWidth - rightWidth - 120);
        const z = Math.min(availW / (maxX - minX), fitH / (maxY - minY));
        if (Number.isFinite(z) && z > 0) this.zoom = Math.max(0.2, Math.min(4.0, z));
    }

    // Dynamische Korrektur: Differenz der Sidebars halbieren
    const correctionWorld = (rightWidth - leftWidth) / 2 / this.zoom;

    // Offset setzen
    this.offsetX = (canvasCenterX / this.zoom) - roomCenterX - correctionWorld;
    this.offsetY = (canvasCenterY / this.zoom) - roomCenterY;

    this.render();
},




    // --------------------------------------------------
    // Rechtsklick verhindern
    // --------------------------------------------------
    onRightClick(e) {
        e.preventDefault();
        this.hideContextMenu();
    },

    // --------------------------------------------------
    // Kontext-Menü
    // --------------------------------------------------
    createContextMenu() {
        const el = document.createElement("div");
        el.id = "rd-context-menu";
        el.style.position = "fixed";
        el.style.display = "none";
        el.style.background = "rgba(0,0,0,0.85)";
        el.style.padding = "6px";
        el.style.borderRadius = "6px";
        el.style.zIndex = "20000";
        el.style.gap = "6px";

        document.body.appendChild(el);
        this.contextMenuEl = el;
    },

    hideContextMenu() {
        if (!this.contextMenuEl) return;

        // Nur wenn das Menü wirklich offen ist UND nicht durch Button geschlossen wird
        if (this.contextMenuEl.style.display === "flex" && !this._closingByButton) {
            this._contextJustClosed = true;
        }

        this.contextMenuEl.style.display = "none";
        this.contextTarget = null;
    },
    
showContextMenu(x, y, type, index) {
    const menu = this.contextMenuEl;
    menu.innerHTML = "";
    this.contextTarget = { type, index };

    // ------------------------------------------------------------
    // ⭐ POINT
    // ------------------------------------------------------------
    if (type === "point") {

        this.addContextButton("🗑", () => {

            const prevWall = index - 1;
            const nextWall = index;

            const affectedDoors = this.doors.filter(d => d.wallIndex === prevWall || d.wallIndex === nextWall);
            const affectedWindows = this.windows.filter(w => w.wallIndex === prevWall || w.wallIndex === nextWall);

            const p = this.points[index];
            this.points = this.points.filter(pt => pt !== p);
window.hit = null;
updateEditorTitle();

            if (this.points.length < 3) {
                this.isClosed = false;
            }

            this.updateWalls();

            const newWallIndex = prevWall;

            for (const d of affectedDoors) {
                const w = this.walls[newWallIndex];
                if (!w) continue;
                const proj = this.projectOnWall(d.x, d.y, w);
                d.wallIndex = newWallIndex;
                d.t = proj.t;
                d.x = proj.x;
                d.y = proj.y;
            }

            for (const win of affectedWindows) {
                const w = this.walls[newWallIndex];
                if (!w) continue;
                const proj = this.projectOnWall(win.x, win.y, w);
                win.wallIndex = newWallIndex;
                win.t = proj.t;
                win.x = proj.x;
                win.y = proj.y;
            }

            this.render();

            // ⭐ Autosave
            this.saveRoom(activeRoomId);

        }, true);
    }


    // ------------------------------------------------------------
    // ⭐ DOOR (ALLE Türen inkl. Dachluke)
    // ------------------------------------------------------------
    if (type === "door") {

        const d = this.doors[index];

        // ⭐ DACHLUKE → eigenes Menü + Scharnier neu setzen
        if (d.type === "dachluke") {

            // Zustand ändern (offen/geschlossen)
            this.addContextButton(d.isOpen ? "🔒" : "🔓", () => {
                d.isOpen = !d.isOpen;
                this.render();
                this.saveRoom(activeRoomId);   // ⭐ Autosave
                updateEditorTitle(); 
            }, false);

            // Scharnier neu setzen
            this.addContextButton("⟲", () => {
                this.mode = "setHinge";
                this._hingeDoorIndex = index;
                this.hideContextMenu();
                this.render();
                // ⭐ Autosave (Hinge-Wechsel ist final)
                this.saveRoom(activeRoomId);
            }, true);

            // Breite +
            this.addContextButton("＋", () => {
                d.width += 10;
                this.updateWalls();
                this.render();
                this.saveRoom(activeRoomId);   // ⭐ Autosave
            }, false);

            // Breite –
            this.addContextButton("－", () => {
                d.width = Math.max(20, d.width - 10);
                this.updateWalls();
                this.render();
                this.saveRoom(activeRoomId);   // ⭐ Autosave
            }, false);

            // Löschen
            this.addContextButton("🗑", () => {
                this.doors.splice(index, 1);
                window.hit = null;
                updateEditorTitle();

                this.updateWalls();
                this.render();
                this.saveRoom(activeRoomId);   // ⭐ Autosave
            }, true);
        }

        // ⭐ NORMALE TÜREN
        else {

            if (d.type !== "durchgang") {
                this.addContextButton(elementIsOpen(d) ? "🔒" : "🔓", () => {
                    d.isOpen = !elementIsOpen(d);
                    clearLiveState(d.id, ["isOpen"]);
                    this.render();
                    this.saveRoom(activeRoomId);   // ⭐ Autosave
                    updateEditorTitle(); 
                }, false);
            }

            const hingeSupported = [
                "zimmertuer",
                "haustuer",
                "falttuer",
                "schiebetuer",
                "terrassentuer",
                "garagentor",
                "gartentor"
            ];

            if (hingeSupported.includes(d.type)) {
                this.addContextButton("⟲", () => {
                    this.mode = "setHinge";
                    this._hingeDoorIndex = index;
                    this.hideContextMenu();
                    this.render();
                    this.saveRoom(activeRoomId);   // ⭐ Autosave
                }, true);
            }

            // Tür: Verbindung zu einem anderen Raum der Etage festlegen
            if (isLinkableDoor(d)) {
                this.addContextButton("🔗", () => {
                    const rc = this.canvas.getBoundingClientRect();
                    this.openDoorLinkPanel(index, rc.left + (d.x + this.offsetX) * this.zoom + 24, rc.top + (d.y + this.offsetY) * this.zoom + 24);
                }, true);
            }

            this.addContextButton("＋", () => {
                d.width += 10;
                this.updateWalls();
                this.render();
                this.saveRoom(activeRoomId);   // ⭐ Autosave
            }, false);

            this.addContextButton("－", () => {
                d.width = Math.max(20, d.width - 10);
                this.updateWalls();
                this.render();
                this.saveRoom(activeRoomId);   // ⭐ Autosave
            }, false);

            this.addContextButton("🗑", () => {
                this.doors.splice(index, 1);
                window.hit = null;
                updateEditorTitle();

                this.updateWalls();
                this.render();
                this.saveRoom(activeRoomId);   // ⭐ Autosave
            }, true);
        }
    }

    // ------------------------------------------------------------
    // ⭐ WINDOW
    // ------------------------------------------------------------
    if (type === "window") {

        const w = this.windows[index];

        // Offen / geschlossen (wie bei Türen; später auch per Fenstersensor)
        const stLabel = () => elementIsOpen(w) ? "🔒" : "🔓";
        const stTitle = () => elementIsOpen(w) ? "Fenster schließen" : "Fenster öffnen";
        this.addContextButton(stLabel(), () => {
            w.isOpen = !elementIsOpen(w);
            clearLiveState(w.id, ["isOpen"]);        // von Hand gesetzt: ein früherer Live-Wert gilt nicht mehr
            stBtn.textContent = stLabel();
            stBtn.title = stTitle();
            this.render();
            this.saveRoom(activeRoomId);
            updateEditorTitle();
        }, false);
        const stBtn = this.contextMenuEl.lastElementChild;
        stBtn.title = stTitle();

        // Anschlagseite / Öffnungsrichtung neu festlegen (wie das Scharnier bei Türen)
        this.addContextButton("⟲", () => {
            this.beginWindowHingeSetting(index, false);
        }, true);
        this.contextMenuEl.lastElementChild.title = windowHint(w.type) + " festlegen";

        // Rolladen: ohne Rolladen hinzufügen; mit Rolladen den Zustand wechseln (offen -> halb offen -> geschlossen) oder entfernen
        if (!w.hasRolladen) {
            this.addContextButton("▢", () => {
                w.hasRolladen = true;
                w.rolladenPos = 0;
                this.render();
                this.saveRoom(activeRoomId);
                updateEditorTitle();
            }, true);
            this.contextMenuEl.lastElementChild.title = "Rolladen hinzufügen";
        } else {
            const rGlyph = () => { const p = rolladenPos(w); return p <= 0 ? "▭" : (p >= 100 ? "▦" : "▤"); };
            const rTitle = () => "Rolladen: " + rolladenLabel(rolladenPos(w)) + " – klicken zum Wechseln (offen → halb offen → geschlossen)";
            this.addContextButton(rGlyph(), () => {
                const cur = rolladenPos(w);
                w.rolladenPos = cur <= 0 ? 50 : (cur >= 100 ? 0 : 100);
                clearLiveState(w.id, ["rolladen"]);
                rBtn.textContent = rGlyph();
                rBtn.title = rTitle();
                this.render();
                this.saveRoom(activeRoomId);
                updateEditorTitle();
            }, false);
            const rBtn = this.contextMenuEl.lastElementChild;
            rBtn.title = rTitle();
            this.addContextButton("⊘", () => {
                w.hasRolladen = false;
                delete w.rolladenPos;
                clearLiveState(w.id, ["rolladen"]);
                this.render();
                this.saveRoom(activeRoomId);
                updateEditorTitle();
            }, true);
            this.contextMenuEl.lastElementChild.title = "Rolladen entfernen";
        }

        this.addContextButton("＋", () => {
            w.width += 10;
            this.updateWalls();
            this.render();
            this.saveRoom(activeRoomId);   // ⭐ Autosave
        }, false);

        this.addContextButton("－", () => {
            w.width = Math.max(20, w.width - 10);
            this.updateWalls();
            this.render();
            this.saveRoom(activeRoomId);   // ⭐ Autosave
        }, false);

        this.addContextButton("🗑", () => {
            this.windows.splice(index, 1);
            window.hit = null;
updateEditorTitle();

            this.updateWalls();
            this.render();
            this.saveRoom(activeRoomId);   // ⭐ Autosave
        }, true);
    }

    // ------------------------------------------------------------
    // ⭐ RAUMOBJEKTE (Möbel, Elektrogeräte, Smart-Container, Garten)
    // ------------------------------------------------------------
    if (ROOM_OBJECT_HIT_TYPES.has(type)) {
        const objList = this.getRoomObjectList(type);
        const obj = objList[index];

        if (obj) {
            // Elektrogeräte (inkl. Lampen): ein-/ausschalten
            if (type === "device") {
                const pwrTitle = () => deviceIsOn(obj) ? "Ausschalten" : "Einschalten";
                this.addContextButton("⏻", () => {
                    if (!obj.state || typeof obj.state !== "object") obj.state = {};
                    obj.state.on = !deviceIsOn(obj);
                    clearLiveState(obj.id);              // von Hand gesetzt: ein früherer Live-Wert gilt nicht mehr
                    pwr.innerHTML = POWER_SVG(obj.state.on);
                    pwr.title = pwrTitle();
                    this.render();
                    this.saveRoom(activeRoomId);
                    updateEditorTitle();
                }, false);
                const pwr = this.contextMenuEl.lastElementChild;
                pwr.innerHTML = POWER_SVG(deviceIsOn(obj));
                pwr.title = pwrTitle();
            }

            // Um 90° drehen
            this.addContextButton("⟳", () => {
                obj.rotation = (((obj.rotation || 0) + 90) % 360);
                this.render();
            }, false);

            // Größer / Kleiner
            this.addContextButton("＋", () => this.scaleRoomObject(obj, 1.1), false);
            this.addContextButton("－", () => this.scaleRoomObject(obj, 1 / 1.1), false);

            // Umbenennen
            this.addContextButton("✎", () => {
                const def = roomObjectDef(obj.type);
                const answer = prompt("Name:", obj.customName || def?.label || obj.type);
                if (answer !== null) obj.customName = answer.trim() || null;
                updateEditorTitle();
                this.render();
            }, true);

            // Löschen
            this.addContextButton("🗑", () => {
                const at = objList.indexOf(obj);
                if (at >= 0) objList.splice(at, 1);
                // Smart-Container, die auf das gelöschte Objekt verweisen, lösen
                (this.smartContainers || []).forEach(c => { if (c.linkedObjectId === obj.id) c.linkedObjectId = null; });
                window.hit = null;
                updateEditorTitle();
                this.render();
            }, true);
        }
    }

    // ------------------------------------------------------------
    // ⭐ Menü anzeigen + korrekt positionieren
    // ------------------------------------------------------------
    menu.style.display = "flex";

    const rect = menu.getBoundingClientRect();
    const offset = 20;

    let left = x + offset;
    let top = y + offset;

    if (left + rect.width > window.innerWidth) {
        left = x - rect.width - offset;
    }

    if (top + rect.height > window.innerHeight) {
        top = y - rect.height - offset;
    }

    if (left < 0) {
        left = x + offset;
    }

    if (top < 0) {
        top = y + offset;
    }

    menu.style.left = left + "px";
    menu.style.top = top + "px";

}
,
    

addContextButton(label, fn, closeMenu = false) {
    const btn = document.createElement("button");
    btn.textContent = label;
    btn.style.width = "32px";
    btn.style.height = "32px";
    btn.style.fontSize = "18px";
    btn.style.border = "none";
    btn.style.borderRadius = "4px";
    btn.style.background = "#444";
    btn.style.color = "#fff";
    btn.style.cursor = "pointer";

    btn.addEventListener("click", () => {

        // PLUS / MINUS → Menü bleibt offen
        if (!closeMenu) {
            fn && fn();

            // ⭐ Autosave für alle Änderungen
            this.saveRoom(activeRoomId);

            return;
        }

        // DELETE / HINGE → Menü schließen
        this._closingByButton = true;

        fn && fn();

        // ⭐ Autosave für alle finalen Aktionen
        this.saveRoom(activeRoomId);

        this.hideContextMenu();
        this._closingByButton = false;
    });

    this.contextMenuEl.appendChild(btn);
}
,

    onMove(e) {

    const rect = this.canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const worldX = (mouseX / this.zoom) - this.offsetX;
    const worldY = (mouseY / this.zoom) - this.offsetY;

    // ⭐ Etagenansicht: ganzen Raum am Anker verschieben
    if (this.draggingRoom) {
        this.dragRoomTo(worldX, worldY);
        return;
    }

    // ⭐ Designer-Modus: Pan bewegen
    if (this.isDesignerMode && this.isPanning) {
        const dx = mouseX - this.lastPanX;
        const dy = mouseY - this.lastPanY;

        this.offsetX += dx / this.zoom;
        this.offsetY += dy / this.zoom;

        this.lastPanX = mouseX;
        this.lastPanY = mouseY;

        this.render();
        return;
    }

        // Pan starten
        if (this.isPanCandidate && !this.isPanning) {
            const dx = mouseX - this.panStartX;
            const dy = mouseY - this.panStartY;

            if (Math.hypot(dx, dy) > 6) {
                        console.log("[onMove] PAN START, dx/dy =", dx, dy);
                this.isPanning = true;
                this.lastPanX = mouseX;
                this.lastPanY = mouseY;
                this.isPanCandidate = false;
                this._clickedEmpty = false;
                this._pendingNewPoint = null;
                this._pendingRoomSwitch = null;
            }
        }

        // Pan bewegen
        if (this.isPanning) {
            const dx = mouseX - this.lastPanX;
            const dy = mouseY - this.lastPanY;

            this.offsetX += dx / this.zoom;
            this.offsetY += dy / this.zoom;

            this.lastPanX = mouseX;
            this.lastPanY = mouseY;

            this.render();
            return;
        }

        // Drag starten?
        if (this._pendingContext) {
            const dx = worldX - this._pendingContext.x;
            const dy = worldY - this._pendingContext.y;

            if (Math.hypot(dx, dy) > 3) {
                const c = this._pendingContext;

                if (c.type === "point") this.selectedPoint = this.points[c.index];
                if (c.type === "door") this.draggingDoorIndex = c.index;
                if (c.type === "window") this.draggingWindowIndex = c.index;
                if (ROOM_OBJECT_HIT_TYPES.has(c.type)) {
                    const dragged = this.getRoomObjectList(c.type)[c.index];
                    if (dragged) this.draggingObject = { type: c.type, index: c.index, offX: dragged.x - c.x, offY: dragged.y - c.y };
                }

                this._pendingContext = null;
                this.isDragging = true;
            }
        }

        // Drag bewegen
        if (this.isDragging) {

            if (this.selectedPoint) {

                let px = worldX;
                let py = worldY;

                // Grid-Snap
                if (this.snapEnabled) {
                    px = this.snap(px);
                    py = this.snap(py);
                }

                // MOVE-SNAP nur optisch, nicht verschmelzen
                this._snapCandidate = false;

                if (!this.isClosed && this.points.length > 2) {
                    const first = this.points[0];
                    const lastIndex = this.points.length - 1;
                    const last = this.points[lastIndex];

                    if (this.selectedPoint === last) {
                        const dist = Math.hypot(px - first.x, py - first.y);

                        if (dist < 20) {
                            // Optischer Snap
                            px = first.x;
                            py = first.y;

                            // Merken für onUp
                            this._snapCandidate = true;
                        }
                    }
                }

                // Normales Draggen
                this.selectedPoint.x = px;
                this.selectedPoint.y = py;

                this.updateWalls();
            }

// Raumobjekte bewegen
if (this.draggingObject) {
    this.moveRoomObjectTo(worldX, worldY);
}

// Türen bewegen
if (this.draggingDoorIndex !== null) {
    const d = this.doors[this.draggingDoorIndex];

// ⭐ DACHLUKE → frei bewegen, aber exakt an der Innenkante stoppen
if (d.type === "dachluke") {

    const radius = d.width / 2;

    // 1) Wenn der äußere Rand im Raum bleibt → normal bewegen
    if (this._circleInsideRoom(worldX, worldY, radius)) {
        d.x = worldX;
        d.y = worldY;
        this.render();
        return;
    }

    // 2) Wenn nicht → an Wandkante zurückprojizieren
    let bestProj = null;
    let bestDist = Infinity;

    for (const w of this.walls) {
        const proj = this.projectOnWall(worldX, worldY, w);

        const dx = worldX - proj.x;
        const dy = worldY - proj.y;
        const dist = Math.hypot(dx, dy);

        const diff = Math.abs(dist - radius);

        if (diff < bestDist) {
            bestDist = diff;
            bestProj = proj;
        }
    }

    if (bestProj) {

        // Mittelpunkt so setzen, dass der Rand die Wand berührt
        const dx = worldX - bestProj.x;
        const dy = worldY - bestProj.y;
        const len = Math.hypot(dx, dy) || 1;

        const newX = bestProj.x + (dx / len) * radius;
        const newY = bestProj.y + (dy / len) * radius;

        // ⭐ WICHTIG: Nur akzeptieren, wenn der neue Kreis IM Raum liegt
        if (this._circleInsideRoom(newX, newY, radius)) {
            d.x = newX;
            d.y = newY;
        }
        // sonst: NICHT bewegen
    }

    this.render();
    return;
}





    // ⭐ Normale Türen → wie bisher entlang der Wand verschieben
    const w = this.walls[d.wallIndex];
    if (!w) return; // Sicherheitscheck

    const proj = this.projectOnWall(worldX, worldY, w);
    d.t = proj.t;
    d.x = proj.x;
    d.y = proj.y;

    this.constrainLinkedDoor(d);   // verbundene Tür bleibt auf der Wand beider Räume

    this.render();
    return;
}

            // Fenster bewegen
            if (this.draggingWindowIndex !== null) {
                const wObj = this.windows[this.draggingWindowIndex];
                const w = this.walls[wObj.wallIndex];
                const proj = this.projectOnWall(worldX, worldY, w);
                wObj.t = proj.t;
                wObj.x = proj.x;
                wObj.y = proj.y;
            }

            this.render();
            return;
        }

        // ------------------------------------------------------------
        // ⭐ HOVER-ERKENNUNG + CURSOR-WECHSEL (ohne Leuchten)
        // ------------------------------------------------------------
        if (this.floorMode && !this.isDesignerMode) {
            // 3D: liegt ein Körper (Möbel, Gerät, Tür, Fenster) unter dem Zeiger, zeigt er nicht den Anker darunter an
            const hoverAnchor = this._t3dElementAt(e) ? null : this.getAnchorAt(worldX, worldY);
            if (hoverAnchor !== null) {
                if (this._hoverAnchorId !== hoverAnchor) {
                    this._hoverAnchorId = hoverAnchor;
                    const hc = this.getConnections();
                    this._hoverCluster = hc.descendants(String(hoverAnchor));
                    const sl = this.getSlideConstraint(hoverAnchor, hc);
                    this._hoverCursor = !sl ? "move" : (Math.abs(sl.ux) > 0.99 ? "ew-resize" : (Math.abs(sl.uy) > 0.99 ? "ns-resize" : "move"));
                }
                this.canvas.style.cursor = this._hoverCursor || "move";
                this.hover.x = mouseX;
                this.hover.y = mouseY;
                this.render();
                return;
            }
            this._hoverAnchorId = null;
            this._hoverCluster = null;
        }

        const hit = this.hitTest(mouseX, mouseY);

        if (hit.type !== "empty") {
            this.hoverTarget = hit;

            if (hit.type === "point") {
                this.canvas.style.cursor = "grab";   // Punkt anklickbar
            } 
            else if (hit.type === "door" || hit.type === "window") {
                this.canvas.style.cursor = "grab";      // Tür/Fenster greifbar
            } 
            else {
                this.canvas.style.cursor = "pointer";
            }

        } else {
            this.hoverTarget = null;
            this.canvas.style.cursor = "default";        // nichts getroffen
        }

        // Hover aktualisieren
        this.hover.x = mouseX;
        this.hover.y = mouseY;
        this.render();
    },


    // --------------------------------------------------
    // HIT-DETECTION REIHENFOLGE (wichtig!)
    // --------------------------------------------------
    hitTest(x, y) {
        // x, y kommen im Moment als Screen-Koordinaten rein
        const worldX = (x / this.zoom) - this.offsetX;
        const worldY = (y / this.zoom) - this.offsetY;

        const doorIndex = this.getDoorIndexAt(worldX, worldY);
        if (doorIndex !== null) return { type: "door", index: doorIndex };
        
        const windowIndex = this.getWindowIndexAt(worldX, worldY);
        if (windowIndex !== null) return { type: "window", index: windowIndex };

        const point = this.getPointAt(worldX, worldY);
        if (point) return { type: "point", index: this.points.indexOf(point) };

        const objectHit = this.getRoomObjectAt(worldX, worldY);
        if (objectHit) return objectHit;

        const wall = this.getWallAt(worldX, worldY);
        if (wall) return { type: "wall", data: wall };

        return { type: "empty" };
    },

    getPointAt(x, y) {
        // x, y im Welt-Raum
        return this.points.find(p => Math.hypot(p.x - x, p.y - y) < 10 * this._hitScale());
    },

    getDoorIndexAt(x, y) {
        // x, y im Welt-Raum
        for (let i = 0; i < this.doors.length; i++) {
            const d = this.doors[i];
            if (Math.hypot(d.x - x, d.y - y) < 15 * this._hitScale()) return i;
        }
        return null;
    },

    getWindowIndexAt(x, y) {
        // x, y im Welt-Raum
        for (let i = 0; i < this.windows.length; i++) {
            const w = this.windows[i];
            if (Math.hypot(w.x - x, w.y - y) < 15 * this._hitScale()) return i;
        }
        return null;
    },

saveRoom(roomId) {
    // optional: falls du roomId mal brauchst
    if (roomId && roomId !== activeRoomId) {
        activeRoomId = roomId;
    }

    // Editor → Projekt (inkl. Türen/Fenster/Points/isClosed)
    this.exportFromEditor();

    // Verschmolzene Türen: Änderungen an der Gegenseite nachführen (real ist es dieselbe Tür)
    try { this.syncLinkedDoors(); } catch (err) { console.warn("[Tür-Abgleich]", err); }

    // Projekt persistieren
    saveProject();

    this._floorCacheDirty = true;   // Etagenansicht: Hintergrund-Räume neu aufbauen
    console.log("[RoomDesigner] Autosave für Raum:", activeRoomId);
}
,

// Ab hier kommen die spezifischen Designer Code-Elemente hinein
// ==============================================================
// ==============================================================
    
getScreenPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
    };
},

onSidebarSelect(item) {

    // Wenn wir NICHT im Designer-Modus sind:
    // → Sidebar verhält sich wie immer (Objekte platzieren etc.)
    if (!this.isDesignerMode) {
        // NICHTS tun, normale Sidebar-Logik bleibt aktiv
        return;
    }

    // Ab hier: Designer-Modus ist aktiv
    // → Sidebar-Klick soll Designer-Auswahl erzeugen

    const fullObject = item.data;
    const category = item.category;
    const index = item.index ?? null;

    // Unterkategorie sicher auslesen
    let subCategory = "keine Unterkategorie";

    if (fullObject && typeof fullObject.type === "string") {
        subCategory = fullObject.type;
    }

    // Einheitliche Designer-Auswahl-Struktur
    this.designerSelection = {
        source: "sidebar",
        category: category,
        subCategory: subCategory,
        index: index,
        data: fullObject
    };

    console.log("Designer-Auswahl (Sidebar):", this.designerSelection);
},


getSidebarItem(tool, subtype = null) {

    // Türen
    if (tool === "door") {
        
        // ⭐ NEU: Platziermodus setzen
        window.placeMode = "door";
        window.placeSubtype = subtype || "default";
        updateEditorTitle();
        
        return {
            category: "door",
            index: null, // Hauptkategorie
            data: { type: subtype || "default" }
        };
    }

    // Fenster
    if (tool === "window") {

        window.placeMode = "window";
        window.placeSubtype = subtype || "fenster";
        updateEditorTitle();
        
        return {
            category: "window",
            index: null,
            data: { type: subtype || "fenster" }
        };
    }

    // Dachluke
    if (tool === "dachluke") {

        window.placeMode = "door";
        window.placeSubtype = subtype || "dachluke";
        updateEditorTitle();
        
        return {
            category: "door",
            index: null,
            data: { type: "dachluke" }
        };
    }

    // Weitere Kategorien später:
    // furniture, device, smart, garden, etc.

    return null;
},

    
// ===============================================================
// ===============================================================
// Bis hier kommen die spezifischen Designer Code-Elemente hinein

    
onDown(e) {

    const rect = this.canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    this._downEv = e;              // für die Anker-Entscheidung in der Etagenansicht (3D: Zeiger auf einem Körper? Shift?)

    // ⭐ Designer-Modus: Pan ODER Auswahl
    if (this.isDesignerMode) {

        const hit = this.hitTest(mouseX, mouseY);

        if (hit.type !== "empty") {
            window.hit = hit;
            updateEditorTitle();
        } else {
            window.hit = null;
            updateEditorTitle();
        }

        if (!hit || hit.type === "empty") {
            this.hideContextMenu();
            this._pendingContext = null;

            this.isPanning = true;
            this.lastPanX = mouseX;
            this.lastPanY = mouseY;

            return;
        }

        const alreadySelected =
            this.designerSelection &&
            this.designerSelection.category === hit.type &&
            this.designerSelection.index === hit.index;

        if (alreadySelected) {

            const worldX = (mouseX / this.zoom) - this.offsetX;
            const worldY = (mouseY / this.zoom) - this.offsetY;

            this._pendingContext = {
                x: worldX,
                y: worldY,
                type: hit.type,
                index: hit.index
            };

            return;
        }

        let fullObject = null;

        if (hit.type === "door") fullObject = this.doors[hit.index];
        if (hit.type === "window") fullObject = this.windows[hit.index];
        if (hit.type === "point") fullObject = this.points[hit.index];
        if (hit.type === "wall") fullObject = hit.data;

        if (hit.type === "furniture") fullObject = this.furniture?.[hit.index];
        if (hit.type === "device") fullObject = this.devices?.[hit.index];
        if (hit.type === "smart") fullObject = this.smartContainers?.[hit.index];
        if (hit.type === "garden") fullObject = this.garden?.[hit.index];

        let subType = "keine Unterkategorie";
        if (fullObject && typeof fullObject.type === "string") {
            subType = fullObject.type;
        }

        this.hideContextMenu();
        this._pendingContext = null;

        this.designerSelection = {
            source: "canvas",
            category: hit.type,
            subCategory: subType,
            index: hit.index ?? null,
            data: fullObject
        };

        RoomDesigner.openDesignerPanel(this.designerSelection);
        return;
    }

    const worldX = (mouseX / this.zoom) - this.offsetX;
    const worldY = (mouseY / this.zoom) - this.offsetY;

    this.isPanCandidate = false;
    this.isPanning = false;

    if (e.button === 2) {
        this.hideContextMenu();
        return;
    }

    // ------------------------------------------------------------
    // ⭐ ETAGENANSICHT: Anker (Raum verschieben) / Klick in anderen Raum
    // ------------------------------------------------------------
    if (this.floorMode && this.handleFloorModeDown(worldX, worldY, mouseX, mouseY)) return;

    // ------------------------------------------------------------
    // ⭐ FENSTER: ANSCHLAGSEITE / ÖFFNUNGSRICHTUNG FESTLEGEN
    // Klick neben das Fenster: nächstes Ende = Anschlag (bzw. Schieberichtung), angeklickte Wandseite = Öffnungsrichtung
    // ------------------------------------------------------------
    if (this.mode === "setWindowHinge") {
        const wi = this._hingeWindowIndex;
        const wObj = this.windows[wi];
        this.mode = "points";
        this._hingeWindowIndex = null;
        if (!wObj) { window.hit = null; updateEditorTitle(); return; }

        const wWall = this.walls[wObj.wallIndex];
        if (wWall) this.setWindowHingeFromTap(wObj, worldX, worldY, wWall);

        window.hit = { type: "window", index: wi };
        updateEditorTitle();
        this.render();
        this.saveRoom(activeRoomId);
        return;
    }

    // ------------------------------------------------------------
    // ⭐ SCHARNIER NEU SETZEN
    // ------------------------------------------------------------
    if (this.mode === "setHinge") {

        const d = this.doors[this._hingeDoorIndex];

        if (!d) {
            this.mode = "points";
            this._hingeDoorIndex = null;
            return;
        }

        if (d.type === "dachluke") {

            const dx = worldX - d.x;
            const dy = worldY - d.y;
            d.hingeAngle = Math.atan2(dy, dx);

            this.mode = "points";
            this._hingeDoorIndex = null;
            this.render();
            this.saveRoom(activeRoomId);

            return;
        }

        const w = this.walls[d.wallIndex];
        if (w) {
            this.setDoorHingeFromTap(d, worldX, worldY, w);
        }

        this.mode = "points";
        this._hingeDoorIndex = null;
        this.render();
        this.saveRoom(activeRoomId);

        return;
    }

    // ------------------------------------------------------------
    // ⭐ DACHLUKE
    // ------------------------------------------------------------
// ------------------------------------------------------------
// ⭐ DACHLUKE
// ------------------------------------------------------------
if (this.mode === "dachluke") {

    // ⭐ ERSTER KLICK → Dachluke platzieren
    if (!this._placingDachluke) {

        if (!this.isClosed) {
            alert("Dachluken können nur in einem geschlossenen Raum platziert werden.");
            return;
        }

        if (!this.isPointInsideRoom(worldX, worldY)) {
            alert("Dachluken müssen innerhalb des Raumes platziert werden.");
            return;
        }

        this.doors.push({
            type: "dachluke",
            x: worldX,
            y: worldY,
            width: 60,
            isOpen: true,
            hingeAngle: 0
        });

        this._placingDachluke = true;
        this.render();
        this.saveRoom(activeRoomId);

        // ⭐ Scharnier-Platzierung aktivieren
        window.hit = {
            type: "door",
            index: this.doors.length - 1,
            state: "placingHinge"
        };

        // ⭐ Platziermodus beenden
        window.placeMode = null;
        window.placeSubtype = null;

        updateEditorTitle();
        return;
    }

    // ⭐ ZWEITER KLICK → Scharnier setzen
    const d = this.doors[this.doors.length - 1];

    const dx = worldX - d.x;
    const dy = worldY - d.y;
    d.hingeAngle = Math.atan2(dy, dx);

    this._placingDachluke = false;
    this.mode = "points";
    this.render();
    this.saveRoom(activeRoomId);

    // ⭐ Tür ist fertig → Hit aktualisieren
    window.hit = { type: "door", index: this.doors.length - 1 };
    updateEditorTitle();

    return;
}


    // ------------------------------------------------------------
    // ⭐ HIT-TEST (normaler Modus)
    // ------------------------------------------------------------
    const hit = this.hitTest(mouseX, mouseY);

    if (hit.type !== "empty") {
        window.hit = hit;
        updateEditorTitle();
    } else {
        window.hit = null;
        updateEditorTitle();
    }

    const clickingObject =
        hit.type === "point" ||
        hit.type === "door" ||
        hit.type === "window" ||
        ROOM_OBJECT_HIT_TYPES.has(hit.type);

    const menuWasOpen =
        this.contextMenuEl &&
        this.contextMenuEl.style.display === "flex";

    this.hideContextMenu();

    if (this._contextJustClosed && !clickingObject) {
        this._contextJustClosed = false;
        return;
    }

    if (this._contextJustClosed && clickingObject) {
        this._contextJustClosed = false;
    }

    if (hit.type === "empty") {
        window.hit = null;
        updateEditorTitle();
    }

    // ------------------------------------------------------------
    // ⭐ Raum schließen
    // ------------------------------------------------------------
    if (!this.isClosed && this.points.length >= 2) {
        const first = this.points[0];
        if (Math.hypot(worldX - first.x, worldY - first.y) < 20) {

            this.isClosed = true;

            this.selectedPoint = first;
            this.isDragging = true;

            this.updateWalls();
            this.render();

            this.isDragging = false;
            this.selectedPoint = null;

            this.saveRoom(activeRoomId);

            return;
        }
    }

    // ------------------------------------------------------------
    // ⭐ OBJEKT-MODUS (Möbel, Elektrogeräte, Smart-Container, Garten)
    // ------------------------------------------------------------
    if (this.mode === "objects") {
        this.placeRoomObjectAt(worldX, worldY);
        return;
    }

    // ------------------------------------------------------------
    // ⭐ FENSTER-MODUS
    // ------------------------------------------------------------
    if (this.mode === "windows") {

        if (hit.type === "window") {
            this._pendingContext = { x: worldX, y: worldY, type: "window", index: hit.index };
            return;
        }

        if (hit.type === "wall") {
            const w = hit.data;
            const wType = WINDOW_TYPES[this.currentWindowType] ? this.currentWindowType : "fenster";
            this.windows.push({
                id: createId("window"),
                type: wType,
                wallIndex: w.index,
                t: w.t,
                x: w.x,
                y: w.y,
                width: WINDOW_TYPES[wType].width,
                height: 100,
                hasRolladen: !!this.windowRolladen,
                rolladenPos: 0,
                isOpen: false,
                hinge: "start",
                side: this.defaultWindowSide(w.x, w.y, w.index),   // Standard: öffnet zum Rauminneren
                color: "#ffffff",
                customName: null
            });
            this.updateWalls();
            this.render();
            this.saveRoom(activeRoomId);

            window.hit = { type: "window", index: this.windows.length - 1 };
            updateEditorTitle();

            // ⭐ Platziermodus beenden
            window.placeMode = null;
            window.placeSubtype = null;
            updateEditorTitle();

            // zweiter Schritt (wie bei Türen): Anschlagseite / Öffnungsrichtung per Klick festlegen (Escape = Standard behalten)
            this.beginWindowHingeSetting(this.windows.length - 1, true);
            return;
        }

        // Klick neben die Wand: Platzierung bleibt aktiv (Escape bricht ab); Ziehen verschiebt die Ansicht
        this.isPanCandidate = true;
        this.panStartX = mouseX;
        this.panStartY = mouseY;
        return;
    }

    // ------------------------------------------------------------
    // ⭐ TÜR-MODUS (inkl. zweistufiger Platzierung)
    // ------------------------------------------------------------
    if (this.mode === "doors") {

        const type = this.currentDoorType || "default";

        if (type === "durchgang") {

            if (hit.type !== "wall") return;

            const w = hit.data;
            const defaultWidth = 100;

            const cx = w.x;
            const cy = w.y;

            const dx = w.x2 - w.x1;
            const dy = w.y2 - w.y1;
            const len = Math.hypot(dx, dy) || 1;

            const tx = dx / len;
            const ty = dy / len;

            this.doors.push({
                type: "durchgang",
                wallIndex: w.index,
                t: w.t,
                x: cx,
                y: cy,
                width: defaultWidth,
                hingeAngle: 0,
                side: null
            });

            this.render();
            this.mode = "points";
            this.saveRoom(activeRoomId);

            window.hit = { type: "door", index: this.doors.length - 1 };
            updateEditorTitle();

            // ⭐ Platziermodus beenden
            window.placeMode = null;
            window.placeSubtype = null;
            updateEditorTitle();

            return;
        }

        if (!this._placingDoor) {
            if (hit.type === "wall") {
                const w = hit.data;
                this.doors.push({
                    wallIndex: w.index,
                    t: w.t,
                    x: w.x,
                    y: w.y,
                    width: 36,
                    hinge: null,
                    side: 1,
                    type: type
                });

                this._placingDoor = true;
                this.render();
                this.saveRoom(activeRoomId);

                window.hit = {
                    type: "door",
                    index: this.doors.length - 1,
                    state: "placingHinge"
                };
                window.placeMode = null;
                window.placeSubtype = null;
                updateEditorTitle();
                return;
            }
        }

        if (this._placingDoor) {
            const lastDoor = this.doors[this.doors.length - 1];
            const w = this.walls[lastDoor.wallIndex];
            this.setDoorHingeFromTap(lastDoor, worldX, worldY, w);

            this._placingDoor = false;
            this.mode = "points";
            this.render();
            this.saveRoom(activeRoomId);

            window.hit = { type: "door", index: this.doors.length - 1 };
            updateEditorTitle();

            // ⭐ Platziermodus beenden
            window.placeMode = null;
            window.placeSubtype = null;
            updateEditorTitle();

            return;
        }
    }

    // ------------------------------------------------------------
    // ⭐ Kontextmenü / Verschieben für Raumobjekte
    // ------------------------------------------------------------
    if (ROOM_OBJECT_HIT_TYPES.has(hit.type)) {
        this._pendingContext = { x: worldX, y: worldY, type: hit.type, index: hit.index };
        return;
    }

    // ------------------------------------------------------------
    // ⭐ Kontextmenü für Türen
    // ------------------------------------------------------------
    if (hit.type === "door") {
        this._pendingContext = { x: worldX, y: worldY, type: "door", index: hit.index };
        return;
    }

    // ------------------------------------------------------------
    // ⭐ Kontextmenü für Fenster
    // ------------------------------------------------------------
    if (hit.type === "window") {
        this._pendingContext = { x: worldX, y: worldY, type: "window", index: hit.index };
        return;
    }

    // ------------------------------------------------------------
    // ⭐ Kontextmenü für Punkte
    // ------------------------------------------------------------
    if (hit.type === "point") {
        this.isPanCandidate = false;
        this.isPanning = false;

        this._pendingContext = { x: worldX, y: worldY, type: "point", index: hit.index };
        return;
    }

    // ------------------------------------------------------------
    // ⭐ Punkt auf Wand einfügen
    // ------------------------------------------------------------
    if (hit.type === "wall") {
        const w = hit.data;
        const insertPoint = { x: w.x, y: w.y };

        this.points.splice(w.index + 1, 0, insertPoint);

        this.updateWalls();
        this.render();
        this.saveRoom(activeRoomId);

        return;
    }

    // ------------------------------------------------------------
    // ⭐ Punkt-Kandidat im leeren Raum
    // ------------------------------------------------------------
    if (!this.isClosed && hit.type === "empty") {
        let px = worldX;
        let py = worldY;

        if (this.snapEnabled) {
            px = this.snap(px);
            py = this.snap(py);
        }

        this._pendingNewPoint = { x: px, y: py };
    }

    // ------------------------------------------------------------
    // ⭐ PAN-Kandidat
    // ------------------------------------------------------------
    if (hit.type === "empty" || hit.type === "wall") {
        this.isPanCandidate = true;
        this.panStartX = mouseX;
        this.panStartY = mouseY;
    }
}

,


onUp(e) {

    // ⭐ Etagenansicht: Raum-Verschieben beenden
    if (this.draggingRoom) {
        this.endRoomDrag();
        return;
    }

    if (this.isDesignerMode) {
        this.isPanning = false;
    }

    // Wenn gerade gesnapped wurde → Klick komplett ignorieren
    if (this._justSnapped) {
        this._justSnapped = false;
        this._pendingNewPoint = null;
        return;
    }

    this.isPanCandidate = false;

    // PAN END
    if (this.isPanning) {
        this.isPanning = false;
        return;
    }

    // ⭐ Etagenansicht: einfacher Klick in einen anderen Raum -> dieser Raum wird bearbeitet.
    // Eine begonnene Platzierung (Möbel, Gerät, Fenster, Tür ...) bleibt dabei aktiv und gilt für den neuen Raum.
    if (this._pendingRoomSwitch) {
        const rid = this._pendingRoomSwitch;
        this._pendingRoomSwitch = null;
        this.switchRoomInFloor(rid);
        if (window.placeMode) this.showNotice("„" + (project.rooms[rid]?.name || "Raum") + "“ ist jetzt aktiv – Element jetzt platzieren.");
        return;
    }

    // ------------------------------------------------------------
    // ⭐ DRAG END
    // ------------------------------------------------------------
    if (this.isDragging) {

        // --- SNAP beim Loslassen ---
        if (this._snapCandidate) {
            const first = this.points[0];
            const lastIndex = this.points.length - 1;

            // letzten Punkt entfernen
            this.points.splice(lastIndex, 1);

            // erster Punkt wird der aktive Punkt
            this.selectedPoint = first;

            this.isClosed = true;
            this._snapCandidate = false;

            this.updateWalls();
            this.render();

            this.isDragging = false;

            // ⭐ Autosave: Polygon geschlossen
            this.saveRoom(activeRoomId);

            return;
        }

        // Normaler Drag-Ende
        this.isDragging = false;
        this.selectedPoint = null;
        this.draggingDoorIndex = null;
        this.draggingWindowIndex = null;
        this.draggingObject = null;
        this._pendingContext = null;

        // ⭐ Autosave: Punkt/Tür/Fenster final verschoben
        this.saveRoom(activeRoomId);

        return;
    }

    // ------------------------------------------------------------
    // ⭐ Kontext / Klick auf Elemente
    // ------------------------------------------------------------
    if (this._pendingContext) {
        const c = this._pendingContext;
        this._pendingContext = null;

        // ⭐ Dachluke: NICHT ins Kontextmenü → Zustand toggeln
        if (c.type === "dachluke") {
            const d = this.doors[c.index];
            if (d && d.type === "dachluke") {
                d.isOpen = !d.isOpen;   // Zustand wechseln
                this.render();
                this.saveRoom(activeRoomId);   // ⭐ Autosave

                // ⭐ Autosave: Dachluke toggeln
                this.saveRoom(activeRoomId);

            }
            return;
        }

        // ⭐ Alle anderen Elemente → Kontextmenü wie bisher
        const screenX = (c.x + this.offsetX) * this.zoom;
        const screenY = (c.y + this.offsetY) * this.zoom;

        this.showContextMenu(screenX, screenY, c.type, c.index);
        return;
    }

    // ------------------------------------------------------------
    // ⭐ Doppelklick → Zoom übernimmt
    // ------------------------------------------------------------
    if (this._clickTimer) {
        clearTimeout(this._clickTimer);
        this._clickTimer = null;
        this._pendingNewPoint = null;
        return;
    }

    // ------------------------------------------------------------
    // ⭐ Einfacher Klick → Punkt setzen
    // ------------------------------------------------------------
    this._clickTimer = setTimeout(() => {

        this._clickTimer = null;

        if (!this.isClosed && this._pendingNewPoint) {

            let px = this._pendingNewPoint.x;
            let py = this._pendingNewPoint.y;

            // Snap auf ersten Punkt beim Setzen
            if (this.points.length > 0) {
                const first = this.points[0];
                if (Math.hypot(px - first.x, py - first.y) < 20) {
                    px = first.x;
                    py = first.y;
                }
            }

            this.points.push({ x: px, y: py });
            this._pendingNewPoint = null;
            this.updateWalls();
            this.render();

            // ⭐ Autosave: Punkt final gesetzt
            this.saveRoom(activeRoomId);
        }

        this._pendingNewPoint = null;

    }, 220); // 220ms = Standard-Doppelklick-Fenster
}
,

    // --------------------------------------------------
    // Zoom per Mausrad
    // --------------------------------------------------
    onWheelZoom(e) {

        e.preventDefault();

        const rect = this.canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const worldX = (mouseX / this.zoom) - this.offsetX;
        const worldY = (mouseY / this.zoom) - this.offsetY;

        const zoomFactor = 1.1;
        if (e.deltaY < 0) {
            this.zoom *= zoomFactor;
        } else {
            this.zoom /= zoomFactor;
        }

        this.zoom = Math.max(0.2, Math.min(4.0, this.zoom));

        this.offsetX = (mouseX / this.zoom) - worldX;
        this.offsetY = (mouseY / this.zoom) - worldY;

        this.render();
    },

    // --------------------------------------------------
    // Doppelklick-Zoom (Toggle)
onDoubleClickZoom(e) {
    e.preventDefault();
    e.stopPropagation();

    // verhindert Punkt-Setzen
    this._suppressNextClick = true;

    const rect = this.canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // Weltkoordinaten VOR dem Zoom
    const worldX = (mouseX / this.zoom) - this.offsetX;
    const worldY = (mouseY / this.zoom) - this.offsetY;

    // Zoom-Faktor (Toggle)
    const factor = (this.zoom < 1.5) ? 1.5 : (1 / 1.5);
    this.zoom *= factor;

    // Grenzen
    this.zoom = Math.max(0.2, Math.min(4.0, this.zoom));

    // Offset so anpassen, dass der Mauspunkt stabil bleibt
    this.offsetX = (mouseX / this.zoom) - worldX;
    this.offsetY = (mouseY / this.zoom) - worldY;

    this.render();
}
,

    // --------------------------------------------------
    // TOUCH START
    // --------------------------------------------------
    onTouchStart(e) {
        e.preventDefault();

        const touches = e.touches;

        // Ein Finger → Pan
        if (touches.length === 1) {
            const rect = this.canvas.getBoundingClientRect();
            const x = touches[0].clientX - rect.left;
            const y = touches[0].clientY - rect.top;

            this.isPanning = true;
            this.lastPanX = x;
            this.lastPanY = y;
            this.touchState.active = false;
            return;
        }

        // Zwei Finger → Pinch-Zoom
        if (touches.length === 2) {
            this.touchState.active = true;

            const rect = this.canvas.getBoundingClientRect();

            const x1 = touches[0].clientX - rect.left;
            const y1 = touches[0].clientY - rect.top;
            const x2 = touches[1].clientX - rect.left;
            const y2 = touches[1].clientY - rect.top;

            const dx = x2 - x1;
            const dy = y2 - y1;

            this.touchState.startDistance = Math.hypot(dx, dy);
            this.touchState.startZoom = this.zoom;

            this.touchState.lastCenterX = (x1 + x2) / 2;
            this.touchState.lastCenterY = (y1 + y2) / 2;

            this.isPanning = false;
        }
    },

    // --------------------------------------------------
    // TOUCH MOVE
    // --------------------------------------------------
    onTouchMove(e) {
        e.preventDefault();

        const touches = e.touches;
        const rect = this.canvas.getBoundingClientRect();

        // Ein Finger → Pan
        if (touches.length === 1 && !this.touchState.active) {
            const x = touches[0].clientX - rect.left;
            const y = touches[0].clientY - rect.top;

            const dx = x - this.lastPanX;
            const dy = y - this.lastPanY;

            this.offsetX += dx / this.zoom;
            this.offsetY += dy / this.zoom;

            this.lastPanX = x;
            this.lastPanY = y;

            this.render();
            return;
        }

        // Zwei Finger → Pinch-Zoom
        if (touches.length === 2) {
            const x1 = touches[0].clientX - rect.left;
            const y1 = touches[0].clientY - rect.top;
            const x2 = touches[1].clientX - rect.left;
            const y2 = touches[1].clientY - rect.top;

            const dx = x2 - x1;
            const dy = y2 - y1;

            const newDist = Math.hypot(dx, dy);
            const centerX = (x1 + x2) / 2;
            const centerY = (y1 + y2) / 2;

            const worldX = (centerX / this.zoom) - this.offsetX;
            const worldY = (centerY / this.zoom) - this.offsetY;

            this.zoom = this.touchState.startZoom * (newDist / this.touchState.startDistance);
            this.zoom = Math.max(0.2, Math.min(4.0, this.zoom));

            this.offsetX = (centerX / this.zoom) - worldX;
            this.offsetY = (centerY / this.zoom) - worldY;

            this.render();
        }
    },

    onTouchEnd(e) {

        if (e.touches.length === 0) {
            this.isPanning = false;
            this.touchState.active = false;
        }
    },

    // --------------------------------------------------
    // Hilfsfunktionen
    // --------------------------------------------------
    getPointAt(x, y) {
        return this.points.find(p => Math.hypot(p.x - x, p.y - y) < 10 * this._hitScale());
    },

        getDoorIndexAt(x, y) {
            for (let i = 0; i < this.doors.length; i++) {
                const d = this.doors[i];
                if (Math.hypot(d.x - x, d.y - y) < 15 * this._hitScale()) return i;
            }
            return null;
        },


    getWindowIndexAt(x, y) {
        for (let i = 0; i < this.windows.length; i++) {
            const w = this.windows[i];
            if (Math.hypot(w.x - x, w.y - y) < 15 * this._hitScale()) return i;
        }
        return null;
    },

    // --------------------------------------------------
    // Snap auf Grid
    // --------------------------------------------------
    snap(value) {
        return Math.round(value / this.gridSize) * this.gridSize;
    },

    // --------------------------------------------------
    // Grid-Größe ändern
    // --------------------------------------------------
    setGridSize(size) {
        this.gridSize = Math.max(5, size); // Mindestgröße
        this.render();
    },
   
    getWallAt(x, y) {
        // Wände IMMER prüfen – auch wenn der Raum offen ist

        for (let i = 0; i < this.walls.length; i++) {
            const w = this.walls[i];

            const A = { x: w.x1, y: w.y1 };
            const B = { x: w.x2, y: w.y2 };

            const ABx = B.x - A.x;
            const ABy = B.y - A.y;
            const APx = x - A.x;
            const APy = y - A.y;

            const abLen = Math.hypot(ABx, ABy);
            if (abLen === 0) continue;

            const t = Math.max(0, Math.min(1, (APx * ABx + APy * ABy) / (abLen * abLen)));

            const cx = A.x + t * ABx;
            const cy = A.y + t * ABy;

            if (Math.hypot(x - cx, y - cy) < 10 * this._hitScale()) {
                return { index: i, t, x: cx, y: cy };
            }
        }
        return null;
    },

    isPointInsideRoom(x, y) {
    // Raum muss geschlossen sein
    if (!this.isClosed || this.points.length < 3) return false;

    let inside = false;

    // Raycasting: prüft, ob der Punkt innerhalb des Polygons liegt
    for (let i = 0, j = this.points.length - 1; i < this.points.length; j = i++) {
        const xi = this.points[i].x, yi = this.points[i].y;
        const xj = this.points[j].x, yj = this.points[j].y;

        const intersect =
            ((yi > y) !== (yj > y)) &&
            (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-9) + xi);

        if (intersect) inside = !inside;
    }

    return inside;
    },

    projectOnWall(x, y, w) {
        const A = { x: w.x1, y: w.y1 };
        const B = { x: w.x2, y: w.y2 };

        const ABx = B.x - A.x;
        const ABy = B.y - A.y;
        const APx = x - A.x;
        const APy = y - A.y;

        const abLen2 = ABx * ABx + ABy * ABy;
        if (abLen2 === 0) return { t: 0, x: A.x, y: A.y };

        let t = (APx * ABx + APy * ABy) / abLen2;
        t = Math.max(0, Math.min(1, t));

        return {
            t,
            x: A.x + t * ABx,
            y: A.y + t * ABy
        };
    },

    // --------------------------------------------------
    // Tür-Scharnier (alte Logik, exakt wie früher)
    // --------------------------------------------------
    setDoorHingeFromTap(door, tapX, tapY, wall) {
        const dx = wall.x2 - wall.x1;
        const dy = wall.y2 - wall.y1;
        const len = Math.hypot(dx, dy);
        if (len === 0) return;

        const tx = dx / len;
        const ty = dy / len;

        const cx = door.x;
        const cy = door.y;
        const half = door.width / 2;

        const x1 = cx - tx * half;
        const y1 = cy - ty * half;

        const x2 = cx + tx * half;
        const y2 = cy + ty * half;

        const d1 = Math.hypot(tapX - x1, tapY - y1);
        const d2 = Math.hypot(tapX - x2, tapY - y2);

        let hx, hy, ox, oy;
        if (d1 <= d2) {
            door.hinge = "start";
            hx = x1; hy = y1;
            ox = x2; oy = y2;
        } else {
            door.hinge = "end";
            hx = x2; hy = y2;
            ox = x1; oy = y1;
        }

        const ex = ox - hx;
        const ey = oy - hy;
        const elen = Math.hypot(ex, ey);
        if (elen === 0) return;

        const vx = tapX - hx;
        const vy = tapY - hy;

        const cross = ex * vy - ey * vx;
        door.side = cross >= 0 ? 1 : -1;
    },

    // --------------------------------------------------
    // Wände aktualisieren
    // --------------------------------------------------
    updateWalls() {
      
        this.walls = [];

        if (this.points.length < 2) return;

        // --------------------------------------------------
        // Wände neu aufbauen
        // --------------------------------------------------
        for (let i = 0; i < this.points.length - 1; i++) {
            const a = this.points[i];
            const b = this.points[i + 1];
            this.walls.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
        }

        if (this.isClosed && this.points.length > 2) {
            const last = this.points[this.points.length - 1];
            const first = this.points[0];
            this.walls.push({ x1: last.x, y1: last.y, x2: first.x, y2: first.y });
        }

        // --------------------------------------------------
        // Türen neu zuordnen (robust gegen Punkt-Einfügen)
        // --------------------------------------------------
        for (const d of this.doors) {
        if (d.type === "dachluke") continue; // ⭐ NICHT an Wände binden
            let bestWall = null;
            let bestDist = Infinity;
            let bestT = 0;

            for (let i = 0; i < this.walls.length; i++) {
                const w = this.walls[i];
                const proj = this.projectOnWall(d.x, d.y, w);
                const dist = Math.hypot(d.x - proj.x, d.y - proj.y);

                if (dist < bestDist) {
                    bestDist = dist;
                    bestWall = i;
                    bestT = proj.t;
                }
            }

            if (bestWall !== null) {
                d.wallIndex = bestWall;
                d.t = bestT;

                const w = this.walls[bestWall];
                const A = { x: w.x1, y: w.y1 };
                const B = { x: w.x2, y: w.y2 };
                d.x = A.x + (B.x - A.x) * d.t;
                d.y = A.y + (B.y - A.y) * d.t;
            }
        }

        // --------------------------------------------------
        // Fenster neu zuordnen
        // --------------------------------------------------
        for (const win of this.windows) {
            let bestWall = null;
            let bestDist = Infinity;
            let bestT = 0;

            for (let i = 0; i < this.walls.length; i++) {
                const w = this.walls[i];
                const proj = this.projectOnWall(win.x, win.y, w);
                const dist = Math.hypot(win.x - proj.x, win.y - proj.y);

                if (dist < bestDist) {
                    bestDist = dist;
                    bestWall = i;
                    bestT = proj.t;
                }
            }

            if (bestWall !== null) {
                win.wallIndex = bestWall;
                win.t = bestT;

                const w = this.walls[bestWall];
                const A = { x: w.x1, y: w.y1 };
                const B = { x: w.x2, y: w.y2 };
                win.x = A.x + (B.x - A.x) * win.t;
                win.y = A.y + (B.y - A.y) * win.t;
            }
        }
        // ⭐ Raumzentrum für nächste Bewegung merken
this._roomCenterBeforeMove = this._computeRoomCenter();

    },

  
// ------------------------------------------------------------
// ⭐ Hilfsfunktion: Raumzentrum berechnen
// ------------------------------------------------------------    
    _computeRoomCenter() {
    let sx = 0, sy = 0;
    for (const p of this.points) {
        sx += p.x;
        sy += p.y;
    }
    return {
        x: sx / this.points.length,
        y: sy / this.points.length
    };
},



    // ------------------------------------------------------------
// ⭐ Hilfsfunktion: Dachlukengröße berücksichtigen
// ------------------------------------------------------------   
    _circleInsideRoom(cx, cy, r) {
    // Prüfe 8 Punkte auf dem Kreis
    for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;

        if (!this.isPointInsideRoom(x, y)) return false;
    }
    return true;
},

  
    // --------------------------------------------------
    // Canvas-Transform (für zukünftigen Zoom/Pan vorbereitet)
    // --------------------------------------------------
    applyTransform() {
        const ctx = this.ctx;
        if (!ctx) return;

        // Welt → Screen:
        // screen = (world + offset) * zoom
        ctx.translate(this.offsetX * this.zoom, this.offsetY * this.zoom);
        ctx.scale(this.zoom, this.zoom);
    },
   
    // --------------------------------------------------
    // Rendering
    // --------------------------------------------------
render() {

    const ctx = this.ctx;
    if (!ctx || !this.canvas) return;

    this.drawnLabels = [];
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // ------------------------------------------------------------
    // 1) Welt-Ebene (zoomt mit)
    // ------------------------------------------------------------
    ctx.save();
    this.applyTransform();   // Welt-Transform aktiv

    this.drawGrid();         
    this.prepareFloorRender();
    this.drawFloorContext();
    this._drawRoomId = String(activeRoomId);
    this.drawFloor();
    this.drawPolygon();
    this.drawWalls();
    this.drawWindows();
    this.drawDoors();
    this.drawRoomObjects();
    this.drawSelectedElementLabel();
    this.drawFloorLinks();
    this.drawFloorAnchors();

    // ------------------------------------------------------------
    // 2) Unterstrich für aktives Objekt (Glow)
    // ------------------------------------------------------------
// ⭐ Unterstrich nur bei aktivem Objekt
const isPanning = this.isPanning || this.isPanCandidate;

if (!isPanning) {

    let obj = null;

    // 1) Objekt ist ausgewählt
    if (window.hit) {
        switch (window.hit.type) {
            case "door": obj = this.doors[window.hit.index]; break;
            case "window": obj = this.windows[window.hit.index]; break;
            case "smart": obj = this.smartContainers?.[window.hit.index]; break;
            case "device": obj = this.devices?.[window.hit.index]; break;
            case "furniture": obj = this.furniture?.[window.hit.index]; break;
            case "garden": obj = this.garden?.[window.hit.index]; break;
        }
    }

    // 2) Neues Objekt wird gerade gesetzt
    if (!obj && window.placeMode) {
        switch (window.placeMode) {
            case "door": obj = this.doors.at(-1); break;
            case "window": obj = this.windows.at(-1); break;
            case "smart": obj = this.smartContainers?.at(-1); break;
            case "device": obj = this.devices?.at(-1); break;
            case "furniture": obj = this.furniture?.at(-1); break;
            case "garden": obj = this.garden?.at(-1); break;
        }
    }

    // 3) Objekt wird gerade bewegt (Drag)
    if (!obj) {
        if (this.draggingDoorIndex !== null) obj = this.doors[this.draggingDoorIndex];
        if (this.draggingWindowIndex !== null) obj = this.windows[this.draggingWindowIndex];
    }

    if (obj) this.drawSelectionUnderlineGlow(ctx, obj);
}

    // ------------------------------------------------------------
    // 3) Winkelanzeige beim Drag (Welt-Kontext)
    // ------------------------------------------------------------
    if (this.isDragging && this.selectedPoint) {
        const idx = this.points.indexOf(this.selectedPoint);
        const affected = new Set([idx]);

        if (this.isClosed) {
            affected.add((idx - 1 + this.points.length) % this.points.length);
            affected.add((idx + 1) % this.points.length);
        } else {
            if (idx > 0) affected.add(idx - 1);
            if (idx < this.points.length - 1) affected.add(idx + 1);
        }

        for (const i of affected) {
            const prev = this.isClosed
                ? this.points[(i - 1 + this.points.length) % this.points.length]
                : this.points[i - 1];

            const next = this.isClosed
                ? this.points[(i + 1) % this.points.length]
                : this.points[i + 1];

            if (prev && next) {
                this.drawAngleAtPoint(this.points[i], prev, next);
            }
        }
    }

    this.drawWallLengths();

    ctx.restore();

    // ------------------------------------------------------------
    // 4) Hover-Kreuz (Screen-Space)
    // ------------------------------------------------------------
    this.drawHoverCross();
}
,

drawSelectionUnderlineGlow(ctx, obj) {
    if (!obj) return;

    let w = obj.width || obj.w || obj.length || 80;
    let h = obj.height || obj.h || (obj.thickness ? obj.thickness * 4 : 80);

    const underlineY = obj.y + h / 2 + 10;
    const x1 = obj.x - w / 2;
    const x2 = obj.x + w / 2;

    ctx.save();
    ctx.shadowColor = "rgba(102,170,255,0.9)";
    ctx.shadowBlur = 14;
    ctx.strokeStyle = "rgba(102,170,255,1)";
    ctx.lineWidth = 2.5;

    ctx.beginPath();
    ctx.moveTo(x1, underlineY);
    ctx.lineTo(x2, underlineY);
    ctx.stroke();

    ctx.restore();
}

,
    
drawModalFocus(ctx, obj) {
    if (!obj) return;

    // Maße bestimmen
    let w = obj.width || obj.w || obj.length || 80;
    let h = obj.height || obj.h || (obj.thickness ? obj.thickness * 4 : 80);

    const padding = 40;

    const x = obj.x - w / 2 - padding;
    const y = obj.y - h / 2 - padding;
    const boxW = w + padding * 2;
    const boxH = h + padding * 2;

    // 1) Abdunkeln + Blur über den gesamten Canvas
    ctx.save();
    ctx.filter = "blur(4px)";
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = "black";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();

    // 2) Loch ausschneiden (Cutout)
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";

    ctx.beginPath();
    ctx.rect(x, y, boxW, boxH);
    ctx.fill();

    ctx.restore();

    // 3) leichte Outline um das Objekt
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, boxW, boxH);
    ctx.restore();
}

,



drawSelectionBoxRounded(ctx, obj) { //kann eingentlich raus, wenn modalfocus passt
    if (!obj) return;

    // ⭐ Maße je nach Typ bestimmen
    let w = 80;
    let h = 80;

    if (obj.length && obj.thickness) {
        // Türen / Fenster / Dachluken
        w = obj.length;
        h = obj.thickness * 4;
    }

    if (obj.w && obj.h) {
        // Möbel
        w = obj.w;
        h = obj.h;
    }

    if (obj.width && obj.height) {
        // Smart-Objekte / Geräte
        w = obj.width;
        h = obj.height;
    }

    const padding = 20;

    const x = obj.x - (w / 2) - padding;
    const y = obj.y - (h / 2) - padding;
    const boxW = w + padding * 2;
    const boxH = h + padding * 2;
    const r = Math.min(boxW, boxH) * 0.2;

    ctx.strokeStyle = "#66aaff";
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + boxW - r, y);
    ctx.quadraticCurveTo(x + boxW, y, x + boxW, y + r);
    ctx.lineTo(x + boxW, y + boxH - r);
    ctx.quadraticCurveTo(x + boxW, y + boxH, x + boxW - r, y + boxH);
    ctx.lineTo(x + r, y + boxH);
    ctx.quadraticCurveTo(x, y + boxH, x, y + boxH - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.stroke();
},





    
    checkCollision(a, b) {
        return !(
            a.x + a.w < b.x ||
            a.x > b.x + b.w ||
            a.y + a.h < b.y ||
            a.y > b.y + b.h
        );
    },
    findFreeLabelPosition(x, y, w, h) {
        let box = { x, y, w, h };
    
        // Prüfe gegen alle bereits gezeichneten Labels
        for (const other of this.drawnLabels) {
            if (this.checkCollision(box, other)) {
                // Wenn Kollision → Label leicht nach unten verschieben
                box.y += h + 4;
            }
        }
    
        // Box registrieren, damit spätere Labels sie berücksichtigen
        this.drawnLabels.push(box);
    
        return box;
    },

    drawGrid() {
        const ctx = this.ctx;
        if (!ctx || !this.canvas) return;

        const size = this.gridSize;

        ctx.save();

        ctx.strokeStyle = this.gridColor;
        ctx.globalAlpha = this.snapEnabled ? this.gridAlphaSnap : this.gridAlpha;
        ctx.lineWidth = 1;

        // Sichtbarer Bereich im Welt-Raum
        const widthWorld = this.canvas.width / this.zoom;
        const heightWorld = this.canvas.height / this.zoom;

        const left = -this.offsetX;
        const top = -this.offsetY;
        const right = left + widthWorld;
        const bottom = top + heightWorld;

        const startX = Math.floor(left / size) * size;
        const endX = Math.ceil(right / size) * size;

        const startY = Math.floor(top / size) * size;
        const endY = Math.ceil(bottom / size) * size;

        // Vertikale Linien
        for (let x = startX; x <= endX; x += size) {
            ctx.beginPath();
            ctx.moveTo(x, top);
            ctx.lineTo(x, bottom);
            ctx.stroke();
        }

        // Horizontale Linien
        for (let y = startY; y <= endY; y += size) {
            ctx.beginPath();
            ctx.moveTo(left, y);
            ctx.lineTo(right, y);
            ctx.stroke();
        }

        ctx.restore();
    },
    
    // --------------------------------------------------
    // Boden zeichnen
    // --------------------------------------------------
drawFloor() {
    if (this.points.length < 3) return;

    const ctx = this.ctx;

    // Transparenter Boden
//    ctx.fillStyle = "rgba(0,0,0,0)";
    ctx.fillStyle = "rgba(120, 120, 120, 0.1)";

    ctx.beginPath();
    ctx.moveTo(this.points[0].x, this.points[0].y);

    for (let i = 1; i < this.points.length; i++) {
        ctx.lineTo(this.points[i].x, this.points[i].y);
    }

    if (this.isClosed) ctx.closePath();
    ctx.fill();

    // Noise clippen
    ctx.save();
    
    // Clip auf den Raum (im bereits transformierten Welt-Kontext!)
    ctx.beginPath();
    ctx.moveTo(this.points[0].x, this.points[0].y);
    for (let i = 1; i < this.points.length; i++) {
        ctx.lineTo(this.points[i].x, this.points[i].y);
    }
    if (this.isClosed) ctx.closePath();
    ctx.clip();
    
    // Noise zeichnen – OHNE scale(), OHNE translate()
    ctx.drawImage(this.floorNoiseCanvas, 0, 0);
    
    ctx.restore();
},

generateFloorNoise() {
    const c = this.floorNoiseCanvas;
    const ctx = c.getContext("2d");

    const area = c.width * c.height;

    const countDark = area * 0.0016;
    const countLight = area * 0.0006;
    const countHeavy = area * 0.00032;
    const countScratches = area * 0.000012;

    // Dunkle Punkte
    for (let i = 0; i < countDark; i++) {
        const x = Math.random() * c.width;
        const y = Math.random() * c.height;
        const intensity = Math.random() * 120;
        ctx.fillStyle = `rgba(${intensity}, ${intensity}, ${intensity}, 0.35)`;
        ctx.fillRect(x, y, 1.2, 1.2);
    }

    // Helle Flecken
    for (let i = 0; i < countLight; i++) {
        const x = Math.random() * c.width;
        const y = Math.random() * c.height;
        const intensity = 180 + Math.random() * 50;
        ctx.fillStyle = `rgba(${intensity}, ${intensity}, ${intensity}, 0.15)`;
        ctx.fillRect(x, y, 2.5, 2.5);
    }

    // Dunkle Flecken
    for (let i = 0; i < countHeavy; i++) {
        const x = Math.random() * c.width;
        const y = Math.random() * c.height;
        const intensity = Math.random() * 40;
        ctx.fillStyle = `rgba(${intensity}, ${intensity}, ${intensity}, 0.45)`;
        ctx.fillRect(x, y, 3, 3);
    }

    // Kratzer
    for (let i = 0; i < countScratches; i++) {
        const x = Math.random() * c.width;
        const y = Math.random() * c.height;
        const len = 20 + Math.random() * 40;
        const angle = Math.random() * Math.PI;

        ctx.strokeStyle = "rgba(255,255,255,0.08)";
        ctx.lineWidth = 1;

        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
        ctx.stroke();
    }
}
,



    
    // --------------------------------------------------
    // Polygon zeichnen
    // --------------------------------------------------
    drawPolygon() {
        if (this.points.length === 0) return;

        const ctx = this.ctx;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;

        ctx.beginPath();
        ctx.moveTo(this.points[0].x, this.points[0].y);

        for (let i = 1; i < this.points.length; i++) {
            ctx.lineTo(this.points[i].x, this.points[i].y);
        }

        if (this.isClosed) ctx.closePath();
        ctx.stroke();

        // Punkte zeichnen
        for (const p of this.points) {
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
            ctx.fill();
        }
    },

    // --------------------------------------------------
    // Wände zeichnen
    // --------------------------------------------------
    drawWalls() {
        const ctx = this.ctx;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 4;

        this.walls.forEach((w, wi) => {
            const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
            const len = Math.hypot(dx, dy);
            const gaps = len > 0 ? this.windowWallGaps(wi, w, len) : [];
            let pos = 0;
            const part = (t0, t1) => {
                if (t1 - t0 < 1e-4) return;
                ctx.beginPath();
                ctx.moveTo(w.x1 + dx * t0, w.y1 + dy * t0);
                ctx.lineTo(w.x1 + dx * t1, w.y1 + dy * t1);
                ctx.stroke();
            };
            gaps.forEach(g => { part(pos, g[0]); pos = Math.max(pos, g[1]); });
            part(pos, 1);
        });
    },

    // --------------------------------------------------
    // Wandlängen
    // --------------------------------------------------
drawWallLengths() {
    if (!this.isDragging || !this.selectedPoint) return;

    const ctx = this.ctx;
    ctx.font = `${12 / this.zoom}px Arial`;

    ctx.fillStyle = "white";
    ctx.strokeStyle = "rgba(0,0,0,0.7)";
    ctx.lineWidth = 3;

    for (const w of this.walls) {
        const isEnd =
            (w.x1 === this.selectedPoint.x && w.y1 === this.selectedPoint.y) ||
            (w.x2 === this.selectedPoint.x && w.y2 === this.selectedPoint.y);

        if (!isEnd) continue;

        const dx = w.x2 - w.x1;
        const dy = w.y2 - w.y1;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len === 0) continue;

        const meters = len / this.PIXELS_PER_METER;
        const text = meters.toFixed(2) + " m";

        const mx = (w.x1 + w.x2) / 2;
        const my = (w.y1 + w.y2) / 2;

        // Text messen
        const metrics = ctx.measureText(text);
        const tw = metrics.width;   // ⭐ FIX: nicht "w"
        const h = 14;

        // Kollisionsfreie Position finden
        let box = this.findFreeLabelPosition(mx, my - 10, tw, h);

        // Text zeichnen
        ctx.strokeText(text, box.x, box.y);
        ctx.fillText(text, box.x, box.y);
    }
},


    // --------------------------------------------------
    // Winkelanzeige
    // --------------------------------------------------
drawAngleAtPoint(P, A, B) {
    const ctx = this.ctx;

    const v1x = A.x - P.x;
    const v1y = A.y - P.y;
    const v2x = B.x - P.x;
    const v2y = B.y - P.y;

    const dot = v1x * v2x + v1y * v2y;
    const len1 = Math.sqrt(v1x*v1x + v1y*v1y);
    const len2 = Math.sqrt(v2x*v2x + v2y*v2y);

    if (len1 === 0 || len2 === 0) return;

    const angle = Math.acos(dot / (len1 * len2));
    const deg = (angle * 180 / Math.PI).toFixed(1);

    ctx.font = `${12 / this.zoom}px Arial`;
    ctx.lineWidth = 1 / this.zoom;

    ctx.fillStyle = "white";
    ctx.strokeStyle = "rgba(0,0,0,0.7)";


    const text = deg + "°";
    const metrics = ctx.measureText(text);
    const tw = metrics.width;   // ⭐ konsistent
    const h = 14;

    let box = this.findFreeLabelPosition(P.x + 12, P.y - 12, tw, h);

    ctx.strokeText(text, box.x, box.y);
    ctx.fillText(text, box.x, box.y);
},

    // --------------------------------------------------
    // Türen grundsätzlich zeichnen 
    // --------------------------------------------------
    drawDoors() {
        const DOOR_TYPES_WITH_ARC = new Set([
            "zimmertuer",
            "haustuer",
            "terrassentuer",
            "gartentor"
        ]);

        const ctx = this.ctx;
        for (const d0 of this.doors) {
            const d = withLiveOpen(d0);   // Live-Zustand überlagert den gespeicherten Zustand (nur Anzeige)
            if (this._hiddenDoors && d.id && this._hiddenDoors.has(this._drawRoomId + "|" + d.id)) continue;   // verschmolzene Tür: nur einmal zeichnen
        
            // ⭐ Dachluke: frei im Raum, braucht keine Wandgeometrie
            if (d.type === "dachluke") {
                // drawDoorByType nutzt bei Dachluke nur d.x/d.y, die Geometrie ist egal
                this.drawDoorByType(ctx, d, {});
                continue;
            }
        
            const w = this.walls[d.wallIndex];
            if (!w) continue;
        
            const dx = w.x2 - w.x1;
            const dy = w.y2 - w.y1;
            const len = Math.sqrt(dx * dx + dy * dy);
            if (len === 0) continue;
        
            const tx = dx / len;
            const ty = dy / len;
        
            const cx = d.x;
            const cy = d.y;
        
            const half = d.width / 2;
        
            const x1 = cx - tx * half;
            const y1 = cy - ty * half;
        
            const x2 = cx + tx * half;
            const y2 = cy + ty * half;
        
            // ------------------------------------------------------------
            // ⭐ Tür nach Typ zeichnen
            // ------------------------------------------------------------
            this.drawDoorByType(ctx, d, {
                w, x1, y1, x2, y2, hx: null, hy: null, ox: null, oy: null, px: null, py: null, elen: null
            });
            
            // Wenn kein Scharnier → fertig (z.B. Schiebetür, Durchgang)
            if (!d.hinge) continue;
            
            // ------------------------------------------------------------
            // ⭐ Scharnierberechnung wie bisher
            // ------------------------------------------------------------
            let hx, hy, ox, oy;
            if (d.hinge === "start") {
                hx = x1; hy = y1;
                ox = x2; oy = y2;
            } else {
                hx = x2; hy = y2;
                ox = x1; oy = y1;
            }
            
            const ex = ox - hx;
            const ey = oy - hy;
            const elen = Math.sqrt(ex*ex + ey*ey);
            if (elen === 0) continue;
            
            const px = -ey / elen;
            const py = ex / elen;
            
            const side = d.side || 1;
            
            const sx = hx + px * elen * side;
            const sy = hy + py * elen * side;
            
            // ------------------------------------------------------------
            // ⭐ Scharnier-Strich NUR für klassische Türen
            // ------------------------------------------------------------
            if (!d.isOpen && DOOR_TYPES_WITH_ARC.has(d.type)) {
                ctx.strokeStyle = d.design.hinge.color;
                ctx.lineWidth = d.design.hinge.strokeWidth;

                ctx.beginPath();
                ctx.moveTo(hx, hy);
                ctx.lineTo(sx, sy);
                ctx.stroke();
            }
        
            // Viertelkreis (nur für normale Türen)
            if (DOOR_TYPES_WITH_ARC.has(d.type)) {
                this.drawDoorArc(ctx, d, hx, hy, px, py, elen, side);
            }
        }

    },

drawDoorByType(ctx, d, geo) {
    
    ensureDoorDesignStructure(d);
    const { x1, y1, x2, y2 } = geo;
    
    switch (d.type) {
        // ------------------------------------------------------------
        // ⭐ Zimmertür
        // ------------------------------------------------------------
        case "zimmertuer": {
        
            const hx = (d.hinge === "start") ? x1 : x2;
            const hy = (d.hinge === "start") ? y1 : y2;
        
            const ox = (d.hinge === "start") ? x2 : x1;
            const oy = (d.hinge === "start") ? y2 : y1;
        
            const dx = ox - hx;
            const dy = oy - hy;
            const len = Math.hypot(dx, dy);
            if (!len) return;
        
            const nx = dx / len;
            const ny = dy / len;
            const px = -ny;
            const py = nx;
        
            const side = d.side || 1;
        
            // ------------------------------------------------------------
            // ⭐ 1. SCHWELLE (nur offen)
            // ------------------------------------------------------------
        
        if (d.isOpen) {
        
            const sw  = Number(d.design.schwelle.strokeWidth);
            const col = d.design.schwelle.color;
        
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
        
            ctx.strokeStyle = col;
            ctx.lineWidth   = sw;
        
            ctx.stroke();
            ctx.restore();
        }
        
        
        
        
            // ------------------------------------------------------------
            // ⭐ 2. TÜRBLATT
            // ------------------------------------------------------------
            ctx.save();
        
            const blattStroke      = Number(d.design.blatt.strokeWidth);
            const blattEffStrength = Number(d.design.blatt.effectStrength);
        
            ctx.strokeStyle = d.design.blatt.color;
            ctx.lineWidth   = blattStroke;
        
            // ⭐ Effekt anwenden (nur Türblatt)
            if (d.design.blatt.effect === "glow") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 2.5;
            }
            else if (d.design.blatt.effect === "shadow") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 1.2;
            }
            else if (d.design.blatt.effect === "outline") {
                ctx.shadowColor = d.design.blatt.effectColor;
            
                // ⭐ Outline sichtbar machen – Effektstärke einbeziehen
                const eff = Math.pow(blattEffStrength, 1.3);
            
                // ⭐ Kombination aus Strichstärke + Effektstärke
                ctx.shadowBlur = blattStroke * 1.5 + eff * 2.0;
            }
        
            else if (d.design.blatt.effect === "blur") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 3.0;
            }
            else {
                ctx.shadowColor = "transparent";
                ctx.shadowBlur  = 0;
            }
        
        
            if (d.isOpen) {
                const angle = Math.PI / 2 * side;
                const rx = nx * Math.cos(angle) - ny * Math.sin(angle);
                const ry = nx * Math.sin(angle) + ny * Math.cos(angle);
        
                ctx.beginPath();
                ctx.moveTo(hx, hy);
                ctx.lineTo(hx + rx * len, hy + ry * len);
                ctx.stroke();
        
            } else {
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.stroke();
            }
        
            ctx.restore();
            return;
        }
        
        
        
                // ------------------------------------------------------------
                // ⭐ Haustür
                // ------------------------------------------------------------
        case "haustuer": {
        
            const hx = (d.hinge === "start") ? x1 : x2;
            const hy = (d.hinge === "start") ? y1 : y2;
        
            const ox = (d.hinge === "start") ? x2 : x1;
            const oy = (d.hinge === "start") ? y2 : y1;
        
            const dx = ox - hx;
            const dy = oy - hy;
            const len = Math.hypot(dx, dy);
            if (!len) return;
        
            const nx = dx / len;
            const ny = dy / len;
            const px = -ny;
            const py = nx;
        
            const side = d.side || 1;
        
            // ------------------------------------------------------------
            // ⭐ 1. SCHWELLE (nur offen)
            // ------------------------------------------------------------
            if (d.isOpen) {
        
                const sw  = Number(d.design.schwelle.strokeWidth);
                const col = d.design.schwelle.color;
        
                ctx.save();
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
        
                ctx.strokeStyle = col;
                ctx.lineWidth   = sw;
        
                ctx.stroke();
                ctx.restore();
            }
        
            // ------------------------------------------------------------
            // ⭐ 2. TÜRBLATT
            // ------------------------------------------------------------
            ctx.save();
        
            const blattStroke      = Number(d.design.blatt.strokeWidth);
            const blattEffStrength = Number(d.design.blatt.effectStrength);
        
            ctx.strokeStyle = d.design.blatt.color;
            ctx.lineWidth   = blattStroke;
        
            // ⭐ Effekt anwenden (nur Türblatt)
            const eff = d.design.blatt.effect;
        
            if (eff === "glow") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 2.5;
            }
            else if (eff === "shadow") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 1.2;
            }
            else if (eff === "outline") {
                ctx.shadowColor = d.design.blatt.effectColor;
        
                const e = Math.pow(blattEffStrength, 1.3);
                ctx.shadowBlur = blattStroke * 1.5 + e * 2.0;
            }
            else if (eff === "blur") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 3.0;
            }
            else {
                ctx.shadowColor = "transparent";
                ctx.shadowBlur  = 0;
            }
        
            if (d.isOpen) {
                const angle = Math.PI / 2 * side;
                const rx = nx * Math.cos(angle) - ny * Math.sin(angle);
                const ry = nx * Math.sin(angle) + ny * Math.cos(angle);
        
                ctx.beginPath();
                ctx.moveTo(hx, hy);
                ctx.lineTo(hx + rx * len, hy + ry * len);
                ctx.stroke();
        
            } else {
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.stroke();
            }
        
            ctx.restore();
            return;
        }
        
        
        
        // ------------------------------------------------------------
        // ⭐ Schiebetür → kein Viertelkreis
        // ------------------------------------------------------------
        case "schiebetuer": {
        
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.hypot(dx, dy);
            if (!len) return;
        
            const nx = dx / len;
            const ny = dy / len;
            const px = -ny;
            const py = nx;
        
            // ------------------------------------------------------------
            // ⭐ 1. SCHWELLE (nur offen)
            // ------------------------------------------------------------
            if (d.isOpen) {
        
                const sw  = Number(d.design.schwelle.strokeWidth);
                const col = d.design.schwelle.color;
        
                ctx.save();
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
        
                ctx.strokeStyle = col;
                ctx.lineWidth   = sw;
        
                ctx.stroke();
                ctx.restore();
            }
        
            // ------------------------------------------------------------
            // ⭐ 2. TÜRBLATT (Schiebetür-Logik bleibt!)
            // ------------------------------------------------------------
            let hx, hy, ox, oy;
            if (d.hinge === "start") {
                hx = x1; hy = y1;
                ox = x2; oy = y2;
            } else {
                hx = x2; hy = y2;
                ox = x1; oy = y1;
            }
        
            const dx2 = ox - hx;
            const dy2 = oy - hy;
            const len2 = Math.hypot(dx2, dy2);
            if (!len2) return;
        
            const nx2 = dx2 / len2;
            const ny2 = dy2 / len2;
            const px2 = -ny2;
            const py2 = nx2;
        
            const side   = d.side || 1;
            const offset = 4;
        
            ctx.save();
        
            const blattStroke      = Number(d.design.blatt.strokeWidth);
            const blattEffStrength = Number(d.design.blatt.effectStrength);
        
            ctx.strokeStyle = d.design.blatt.color;
            ctx.lineWidth   = blattStroke;
        
            // ⭐ Effekt anwenden (neue Struktur)
            const eff = d.design.blatt.effect;
        
            if (eff === "glow") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 2.5;
            }
            else if (eff === "shadow") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 1.2;
            }
            else if (eff === "outline") {
                ctx.shadowColor = d.design.blatt.effectColor;
        
                const e = Math.pow(blattEffStrength, 1.3);
                ctx.shadowBlur = blattStroke * 1.5 + e * 2.0;
            }
            else if (eff === "blur") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 3.0;
            }
            else {
                ctx.shadowColor = "transparent";
                ctx.shadowBlur  = 0;
            }
        
            // ⭐ Schiebetür bleibt Schiebetür
            if (d.isOpen) {
        
                const mx = hx + px2 * offset * side;
                const my = hy + py2 * offset * side;
        
                const halfLen = len2 / 2;
        
                const sx = mx - nx2 * halfLen;
                const sy = my - ny2 * halfLen;
                const ex = mx + nx2 * halfLen;
                const ey = my + ny2 * halfLen;
        
                ctx.beginPath();
                ctx.moveTo(sx, sy);
                ctx.lineTo(ex, ey);
                ctx.stroke();
        
            } else {
        
                const bx = hx + px2 * offset * side;
                const by = hy + py2 * offset * side;
        
                ctx.beginPath();
                ctx.moveTo(bx, by);
                ctx.lineTo(bx + nx2 * len2, by + ny2 * len2);
                ctx.stroke();
            }
        
            ctx.restore();
            return;
        }
        
        
                // ------------------------------------------------------------
                // ⭐ Falttür → segmentiert
                // ------------------------------------------------------------
        case "falttuer": {
        
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.hypot(dx, dy);
            if (!len) return;
        
            const nx = dx / len;
            const ny = dy / len;
            const px = -ny;
            const py = nx;
        
            // ------------------------------------------------------------
            // ⭐ 1. SCHWELLE (nur offen)
            // ------------------------------------------------------------
            if (d.isOpen) {
        
                const sw  = Number(d.design.schwelle.strokeWidth);
                const col = d.design.schwelle.color;
        
                ctx.save();
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
        
                ctx.strokeStyle = col;
                ctx.lineWidth   = sw;
        
                ctx.stroke();
                ctx.restore();
            }
        
            // ------------------------------------------------------------
            // ⭐ 2. GESCHLOSSENE FALTTÜR
            // ------------------------------------------------------------
            if (!d.isOpen) {
        
                ctx.save();
        
                const blattStroke      = Number(d.design.blatt.strokeWidth);
                const blattEffStrength = Number(d.design.blatt.effectStrength);
        
                ctx.strokeStyle = d.design.blatt.color;
                ctx.lineWidth   = blattStroke;
        
                // ⭐ Effekte (neue Struktur)
                const eff = d.design.blatt.effect;
        
                if (eff === "glow") {
                    ctx.shadowColor = d.design.blatt.effectColor;
                    ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 2.5;
                }
                else if (eff === "shadow") {
                    ctx.shadowColor = d.design.blatt.effectColor;
                    ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 1.2;
                }
                else if (eff === "outline") {
                    ctx.shadowColor = d.design.blatt.effectColor;
        
                    const e = Math.pow(blattEffStrength, 1.3);
                    ctx.shadowBlur = blattStroke * 1.5 + e * 2.0;
                }
                else if (eff === "blur") {
                    ctx.shadowColor = d.design.blatt.effectColor;
                    ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 3.0;
                }
                else {
                    ctx.shadowColor = "transparent";
                    ctx.shadowBlur  = 0;
                }
        
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.stroke();
        
                ctx.restore();
                return;
            }
        
            // ------------------------------------------------------------
            // ⭐ 3. OFFENE FALTTÜR (Mechanik bleibt!)
            // ------------------------------------------------------------
            let hx, hy, ox, oy;
            if (d.hinge === "start") {
                hx = x1; hy = y1;
                ox = x2; oy = y2;
            } else {
                hx = x2; hy = y2;
                ox = x1; oy = y1;
            }
        
            const dx2 = ox - hx;
            const dy2 = oy - hy;
            const len2 = Math.hypot(dx2, dy2);
            if (!len2) return;
        
            const nx2 = dx2 / len2;
            const ny2 = dy2 / len2;
        
            const step   = 2;
            const height = 4;
            const count  = 8;
        
            ctx.save();
            ctx.translate(hx, hy);
            ctx.rotate(Math.atan2(dy2, dx2));
        
            const blattStroke      = Number(d.design.blatt.strokeWidth);
            const blattEffStrength = Number(d.design.blatt.effectStrength);
        
            ctx.strokeStyle = d.design.blatt.color;
            ctx.lineWidth   = blattStroke;
        
            // ⭐ Effekte (neue Struktur)
            const eff2 = d.design.blatt.effect;
        
            if (eff2 === "glow") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 2.5;
            }
            else if (eff2 === "shadow") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 1.2;
            }
            else if (eff2 === "outline") {
                ctx.shadowColor = d.design.blatt.effectColor;
        
                const e = Math.pow(blattEffStrength, 1.3);
                ctx.shadowBlur = blattStroke * 1.5 + e * 2.0;
            }
            else if (eff2 === "blur") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 3.0;
            }
            else {
                ctx.shadowColor = "transparent";
                ctx.shadowBlur  = 0;
            }
        
            ctx.beginPath();
            ctx.moveTo(0, 0);
        
            for (let i = 1; i <= count; i++) {
                const x = i * step;
                const y = (i % 2 === 0) ? -height : 0;
                ctx.lineTo(x, y);
            }
        
            ctx.stroke();
            ctx.restore();
        
            return;
        }
        
        
                // ------------------------------------------------------------
                // ⭐ Terrassentür → Glas
                // ------------------------------------------------------------
        case "terrassentuer": {
        
            const hx = (d.hinge === "start") ? x1 : x2;
            const hy = (d.hinge === "start") ? y1 : y2;
        
            const ox = (d.hinge === "start") ? x2 : x1;
            const oy = (d.hinge === "start") ? y2 : y1;
        
            const dx = ox - hx;
            const dy = oy - hy;
            const len = Math.hypot(dx, dy);
            if (!len) return;
        
            const nx = dx / len;
            const ny = dy / len;
            const px = -ny;
            const py = nx;
        
            const side = d.side || 1;
        
            // ------------------------------------------------------------
            // ⭐ 1. SCHWELLE (nur offen)
            // ------------------------------------------------------------
            if (d.isOpen) {
        
                const sw  = Number(d.design.schwelle.strokeWidth);
                const col = d.design.schwelle.color;
        
                ctx.save();
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
        
                ctx.strokeStyle = col;
                ctx.lineWidth   = sw;
        
                ctx.stroke();
                ctx.restore();
            }
        
            // ------------------------------------------------------------
            // ⭐ 2. TÜRBLATT
            // ------------------------------------------------------------
            ctx.save();
        
            const blattStroke      = Number(d.design.blatt.strokeWidth);
            const blattEffStrength = Number(d.design.blatt.effectStrength);
        
            ctx.strokeStyle = d.design.blatt.color;
            ctx.lineWidth   = blattStroke;
        
            // ⭐ Effekte (neue Struktur)
            const eff = d.design.blatt.effect;
        
            if (eff === "glow") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 2.5;
            }
            else if (eff === "shadow") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 1.2;
            }
            else if (eff === "outline") {
                ctx.shadowColor = d.design.blatt.effectColor;
        
                const e = Math.pow(blattEffStrength, 1.3);
                ctx.shadowBlur = blattStroke * 1.5 + e * 2.0;
            }
            else if (eff === "blur") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 3.0;
            }
            else {
                ctx.shadowColor = "transparent";
                ctx.shadowBlur  = 0;
            }
        
            if (d.isOpen) {
        
                const angle = Math.PI / 2 * side;
                const rx = nx * Math.cos(angle) - ny * Math.sin(angle);
                const ry = nx * Math.sin(angle) + ny * Math.cos(angle);
        
                const ex = hx + rx * len;
                const ey = hy + ry * len;
        
                ctx.beginPath();
                ctx.moveTo(hx, hy);
                ctx.lineTo(ex, ey);
                ctx.stroke();
        
                // ⭐ Glasfüllung (bleibt unverändert)
                const inset      = blattStroke * 0.3;
                const glassWidth = Math.max(1, blattStroke * 0.5);
        
                ctx.strokeStyle = d.design.blatt.effectColor;
                ctx.lineWidth   = glassWidth;
        
                ctx.beginPath();
                ctx.moveTo(hx + px * inset, hy + py * inset);
                ctx.lineTo(ex + px * inset, ey + py * inset);
                ctx.stroke();
        
            } else {
        
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.stroke();
        
                const inset      = blattStroke * 0.3;
                const glassWidth = Math.max(1, blattStroke * 0.5);
        
                ctx.strokeStyle = d.design.blatt.effectColor;
                ctx.lineWidth   = glassWidth;
        
                ctx.beginPath();
                ctx.moveTo(x1 + px * inset, y1 + py * inset);
                ctx.lineTo(x2 + px * inset, y2 + py * inset);
                ctx.stroke();
            }
        
            ctx.restore();
            return;
        }
        
        
        
        
                // ------------------------------------------------------------
                // ⭐ Garagentor → dicke Linie
                // ------------------------------------------------------------
        case "garagentor": {
        
            // ------------------------------------------------------------
            // 0. Drehpunkt bestimmen (Scharnierseite)
            // ------------------------------------------------------------
            const hx = (d.hinge === "start") ? x1 : x2;
            const hy = (d.hinge === "start") ? y1 : y2;
        
            const ox = (d.hinge === "start") ? x2 : x1;
            const oy = (d.hinge === "start") ? y2 : y1;
        
            const dx = ox - hx;
            const dy = oy - hy;
            const len = Math.hypot(dx, dy);
            if (!len) return;
        
            const nx = dx / len;
            const ny = dy / len;
        
            const px = -ny;
            const py = nx;
        
            const side = d.side || 1;
        
            // ------------------------------------------------------------
            // ⭐ 1. SCHWELLE (nur offen)
            // ------------------------------------------------------------
            if (d.isOpen) {
        
                const sw  = Number(d.design.schwelle.strokeWidth);
                const col = d.design.schwelle.color;
        
                ctx.save();
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
        
                ctx.strokeStyle = col;
                ctx.lineWidth   = sw;
        
                ctx.stroke();
                ctx.restore();
            }
        
            // ------------------------------------------------------------
            // 2. Torblatt (offen = verschoben, geschlossen = normal)
            // ------------------------------------------------------------
            let bx1 = x1;
            let by1 = y1;
            let bx2 = x2;
            let by2 = y2;
        
            if (d.isOpen) {
                const offset = 40 * side;
                bx1 = x1 + px * offset;
                by1 = y1 + py * offset;
                bx2 = x2 + px * offset;
                by2 = y2 + py * offset;
            }
        
            ctx.save();
        
            const blattStroke      = Number(d.design.blatt.strokeWidth);
            const blattEffStrength = Number(d.design.blatt.effectStrength);
        
            // ------------------------------------------------------------
            // ⭐ OFFEN: dickes, transparentes Torblatt
            // ------------------------------------------------------------
            if (d.isOpen) {
        
                ctx.strokeStyle = d.design.blatt.color + "40";   // transparent
                ctx.lineWidth   = blattStroke * 8;
        
                // ⭐ Effekte
                const eff = d.design.blatt.effect;
        
                if (eff === "glow") {
                    ctx.shadowColor = d.design.blatt.effectColor;
                    ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 2.5;
                }
                else if (eff === "shadow") {
                    ctx.shadowColor = d.design.blatt.effectColor;
                    ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 1.2;
                }
                else if (eff === "outline") {
                    ctx.shadowColor = d.design.blatt.effectColor;
        
                    const e = Math.pow(blattEffStrength, 1.3);
                    ctx.shadowBlur = blattStroke * 1.5 + e * 2.0;
                }
                else if (eff === "blur") {
                    ctx.shadowColor = d.design.blatt.effectColor;
                    ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 3.0;
                }
                else {
                    ctx.shadowColor = "transparent";
                    ctx.shadowBlur  = 0;
                }
        
                ctx.beginPath();
                ctx.moveTo(bx1, by1);
                ctx.lineTo(bx2, by2);
                ctx.stroke();
        
                // ⭐ Strukturstreifen
                ctx.strokeStyle = d.design.blatt.color;
                ctx.lineWidth   = blattStroke;
        
                const steps = 3;
                for (let i = 1; i <= steps; i++) {
                    const t = i / (steps + 1);
        
                    const sx = bx1 + (bx2 - bx1) * t;
                    const sy = by1 + (by2 - by1) * t;
        
                    ctx.beginPath();
                    ctx.moveTo(sx, sy);
                    ctx.lineTo(
                        sx + (y1 - y2) * 0.15,
                        sy + (x2 - x1) * 0.15
                    );
                    ctx.stroke();
                }
        
                ctx.restore();
                return;
            }
        
            // ------------------------------------------------------------
            // ⭐ GESCHLOSSEN: dünne Linie + optionaler Rahmen
            // ------------------------------------------------------------
            ctx.strokeStyle = d.design.blatt.color;
            ctx.lineWidth   = blattStroke;
        
            // ⭐ Effekte
            const eff2 = d.design.blatt.effect;
        
            if (eff2 === "glow") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 2.5;
            }
            else if (eff2 === "shadow") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 1.2;
            }
            else if (eff2 === "outline") {
                ctx.shadowColor = d.design.blatt.effectColor;
        
                const e = Math.pow(blattEffStrength, 1.3);
                ctx.shadowBlur = blattStroke * 1.5 + e * 2.0;
            }
            else if (eff2 === "blur") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 3.0;
            }
            else {
                ctx.shadowColor = "transparent";
                ctx.shadowBlur  = 0;
            }
        
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
        
            // ⭐ Rahmen für offene Position
            const offset = 40 * side;
        
            const fx1 = x1 + px * offset;
            const fy1 = y1 + py * offset;
        
            const fx2 = x2 + px * offset;
            const fy2 = y2 + py * offset;
        
            ctx.save();
            ctx.strokeStyle = d.design.blatt.color;
            ctx.lineWidth   = Math.max(1, blattStroke * 0.5);
        
            ctx.beginPath();
            ctx.moveTo(fx1, fy1);
            ctx.lineTo(fx2, fy2);
            ctx.stroke();
            ctx.restore();
        
            ctx.restore();
            return;
        }
        
        
        
                // ------------------------------------------------------------
                // ⭐ Gartentörchen → schmal
                // ------------------------------------------------------------
        case "gartentor": {
        
            const hx = (d.hinge === "start") ? x1 : x2;
            const hy = (d.hinge === "start") ? y1 : y2;
        
            const ox = (d.hinge === "start") ? x2 : x1;
            const oy = (d.hinge === "start") ? y2 : y1;
        
            const dx = ox - hx;
            const dy = oy - hy;
            const len = Math.hypot(dx, dy);
            if (!len) return;
        
            const nx = dx / len;
            const ny = dy / len;
            const px = -ny;
            const py = nx;
        
            const side = d.side || 1;
        
            // ------------------------------------------------------------
            // Rotation für Torblatt UND Normalenvektor
            // ------------------------------------------------------------
            let rx = nx;
            let ry = ny;
            let px2 = px;
            let py2 = py;
        
            if (d.isOpen) {
                const angle = Math.PI / 2 * side;
                const cosA = Math.cos(angle);
                const sinA = Math.sin(angle);
        
                rx  = nx * cosA - ny * sinA;
                ry  = nx * sinA + ny * cosA;
        
                px2 = px * cosA - py * sinA;
                py2 = px * sinA + py * cosA;
            }
        
            // ------------------------------------------------------------
            // ⭐ 1. SCHWELLE (immer sichtbar)
            // ------------------------------------------------------------
            const sw  = Number(d.design.schwelle.strokeWidth);
            const col = d.design.schwelle.color;
        
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
        
            ctx.strokeStyle = col;
            ctx.lineWidth   = sw;
        
            ctx.stroke();
            ctx.restore();
        
            // ------------------------------------------------------------
            // ⭐ 2. TORBLATT
            // ------------------------------------------------------------
            const torBreite = len;
            const torHoehe  = 4;
            const streben   = 6;
        
            ctx.save();
            ctx.lineCap = "round";
        
            const blattStroke      = Number(d.design.blatt.strokeWidth);
            const blattEffStrength = Number(d.design.blatt.effectStrength);
        
            ctx.strokeStyle = d.design.blatt.color;
            ctx.lineWidth   = blattStroke;
        
            // ⭐ Effekte (vereinheitlichte Pipeline)
            const eff = d.design.blatt.effect;
        
            if (eff === "glow") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 2.5;
            }
            else if (eff === "shadow") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 1.2;
            }
            else if (eff === "outline") {
                ctx.shadowColor = d.design.blatt.effectColor;
        
                const e = Math.pow(blattEffStrength, 1.3);
                ctx.shadowBlur = blattStroke * 1.5 + e * 2.0;
            }
            else if (eff === "blur") {
                ctx.shadowColor = d.design.blatt.effectColor;
                ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 3.0;
            }
            else {
                ctx.shadowColor = "transparent";
                ctx.shadowBlur  = 0;
            }
        
            // ⭐ Querlatte oben
            const q1x = hx;
            const q1y = hy;
            const q2x = hx + rx * torBreite;
            const q2y = hy + ry * torBreite;
        
            ctx.beginPath();
            ctx.moveTo(q1x, q1y);
            ctx.lineTo(q2x, q2y);
            ctx.stroke();
        
            // ⭐ Senkrechte Latten
            const lattenSide = -side;
        
            for (let i = 0; i <= streben; i++) {
                const t = i / streben;
        
                const sx = hx + rx * (t * torBreite);
                const sy = hy + ry * (t * torBreite);
        
                const ex = sx + px2 * torHoehe * lattenSide;
                const ey = sy + py2 * torHoehe * lattenSide;
        
                ctx.beginPath();
                ctx.moveTo(sx, sy);
                ctx.lineTo(ex, ey);
                ctx.stroke();
            }
        
            ctx.restore();
            return;
        }
        
        
        
        case "dachluke": {
        
            const r = d.width / 2;
        
            // -------------------------------
            // ⭐ GESCHLOSSEN
            // -------------------------------
            if (!d.isOpen) {
        
                const blattStroke      = Number(d.design.blatt.strokeWidth);
                const blattEffStrength = Number(d.design.blatt.effectStrength);
        
                ctx.save();
                ctx.strokeStyle = d.design.blatt.color;
                ctx.lineWidth   = blattStroke;
        
                // ⭐ Effekte (vereinheitlichte Pipeline)
                const eff = d.design.blatt.effect;
        
                if (eff === "glow") {
                    ctx.shadowColor = d.design.blatt.effectColor;
                    ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 2.5;
                }
                else if (eff === "shadow") {
                    ctx.shadowColor = d.design.blatt.effectColor;
                    ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 1.2;
                }
                else if (eff === "outline") {
                    ctx.shadowColor = d.design.blatt.effectColor;
        
                    const e = Math.pow(blattEffStrength, 1.3);
                    ctx.shadowBlur = blattStroke * 1.5 + e * 2.0;
                }
                else if (eff === "blur") {
                    ctx.shadowColor = d.design.blatt.effectColor;
                    ctx.shadowBlur  = Math.pow(blattEffStrength, 1.3) * 3.0;
                }
                else {
                    ctx.shadowColor = "transparent";
                    ctx.shadowBlur  = 0;
                }
        
                // Kreis (Deckel)
                ctx.beginPath();
                ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
        
                // ⭐ Innenfüllung (Schwelle)
                const half = Number(d.design.schwelle.height);
                const sw   = Number(d.design.schwelle.strokeWidth);
        
                ctx.save();
                ctx.fillStyle   = d.design.schwelle.color;
                ctx.strokeStyle = d.design.schwelle.color;
                ctx.lineWidth   = sw;
        
                ctx.beginPath();
                ctx.arc(d.x, d.y, Math.max(1, half), 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.restore();
        
                // ⭐ Scharnier-Strich
                if (d.hingeAngle !== undefined) {
        
                    const hingeStroke = Number(d.design.hinge.strokeWidth);
        
                    ctx.save();
                    ctx.strokeStyle = d.design.hinge.color;
                    ctx.lineWidth   = hingeStroke;
        
                    const hingeX = d.x + Math.cos(d.hingeAngle) * r;
                    const hingeY = d.y + Math.sin(d.hingeAngle) * r;
        
                    const hingeLen = r * 1.2;
                    const tx = Math.cos(d.hingeAngle + Math.PI / 2);
                    const ty = Math.sin(d.hingeAngle + Math.PI / 2);
        
                    ctx.beginPath();
                    ctx.moveTo(hingeX - tx * hingeLen / 2, hingeY - ty * hingeLen / 2);
                    ctx.lineTo(hingeX + tx * hingeLen / 2, hingeY + ty * hingeLen / 2);
                    ctx.stroke();
                    ctx.restore();
                }
        
                return;
            }
        
            // -------------------------------
            // ⭐ OFFEN
            // -------------------------------
            const hingeStroke      = Number(d.design.hinge.strokeWidth);
            const blattEffStrength = Number(d.design.blatt.effectStrength);
        
            // Hauptkreis (Basis)
            ctx.save();
            ctx.strokeStyle = d.design.hinge.color;
            ctx.lineWidth   = hingeStroke;
        
            ctx.beginPath();
            ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        
            // Ellipse (Deckel)
            const angle = d.hingeAngle || 0;
        
            const rx = r;
            const ry = r * 0.35;
        
            const offsetX = Math.cos(angle) * (r + ry);
            const offsetY = Math.sin(angle) * (r + ry);
        
            ctx.save();
            ctx.translate(d.x + offsetX, d.y + offsetY);
            ctx.rotate(angle + Math.PI / 2);
        
            const sw = Number(d.design.schwelle.strokeWidth);
        
            ctx.fillStyle   = d.design.schwelle.color;
            ctx.strokeStyle = d.design.hinge.color;
            ctx.lineWidth   = hingeStroke;
        
            ctx.beginPath();
            ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        
            ctx.restore();
        
            // ⭐ Scharnier-Strich
            const hingeX = d.x + Math.cos(angle) * r;
            const hingeY = d.y + Math.sin(angle) * r;
        
            const hingeLen = r * 1.2;
            const tx = Math.cos(angle + Math.PI / 2);
            const ty = Math.sin(angle + Math.PI / 2);
        
            ctx.save();
            ctx.strokeStyle = d.design.hinge.color;
            ctx.lineWidth   = hingeStroke;
        
            ctx.beginPath();
            ctx.moveTo(hingeX - tx * hingeLen / 2, hingeY - ty * hingeLen / 2);
            ctx.lineTo(hingeX + tx * hingeLen / 2, hingeY + ty * hingeLen / 2);
            ctx.stroke();
            ctx.restore();
        
            return;
        }
        
        case "durchgang": {
        
            const hx = x1;
            const hy = y1;
        
            const ox = x2;
            const oy = y2;
        
            const dx = ox - hx;
            const dy = oy - hy;
            const len = Math.hypot(dx, dy);
            if (!len) return;
        
            const nx = dx / len;
            const ny = dy / len;
        
            const px = -ny;
            const py = nx;
        
            // ------------------------------------------------------------
            // ⭐ 1. SCHWELLE ALS STRICH (Durchgang hat kein Türblatt)
            // ------------------------------------------------------------
            const sw  = Number(d.design.schwelle.strokeWidth);
            const col = d.design.schwelle.color;
        
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
        
            ctx.strokeStyle = col;
            ctx.lineWidth   = sw;
        
            ctx.stroke();
            ctx.restore();
        
            return;
        }
    }
},


drawDoorArc(ctx, d, hx, hy, px, py, elen, side) {
    const baseVecX = px * elen * side;
    const baseVecY = py * elen * side;

    const steps = 24;
    const design = d.design || {};

    ctx.strokeStyle = d.design.arc.color;
    ctx.lineWidth = d.design.arc.strokeWidth;



    ctx.beginPath();

    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const angle = -side * (Math.PI / 2) * t;

        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);

        const rx = baseVecX * cosA - baseVecY * sinA;
        const ry = baseVecX * sinA + baseVecY * cosA;

        const px2 = hx + rx;
        const py2 = hy + ry;

        if (i === 0) ctx.moveTo(px2, py2);
        else ctx.lineTo(px2, py2);
    }

    ctx.stroke();
},
    
    
    drawWindows() {
        const ctx = this.ctx;

        for (const w of this.windows) {
            const wall = this.walls[w.wallIndex];
            if (!wall) continue;

            const dx = wall.x2 - wall.x1;
            const dy = wall.y2 - wall.y1;
            const len = Math.sqrt(dx * dx + dy * dy);
            if (len === 0) continue;

            this.drawWindowShape(ctx, w, dx / len, dy / len);
        }
    },

    // --------------------------------------------------
    // Hover-Kreuz
    // --------------------------------------------------
    drawHoverCross() {

        const ctx = this.ctx;
        const { x, y } = this.hover;

        ctx.strokeStyle = "rgba(255,255,255,0.3)";
        ctx.lineWidth = 1;

        ctx.beginPath();
        ctx.moveTo(x - 10, y);
        ctx.lineTo(x + 10, y);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x, y - 10);
        ctx.lineTo(x, y + 10);
        ctx.stroke();
    },

    // --------------------------------------------------
    // Buttons (Tür/Fenster EINMALIG)
    // --------------------------------------------------
    setupDoorButton() {
        const btn = document.getElementById("btnDoorMode");
        if (!btn) return;

        btn.addEventListener("click", () => {
            this.hideContextMenu();
            this.mode = "doors";
            this._placingDoor = false;
        });
    },

    setupWindowButton() {
        const btn = document.getElementById("btnWindowMode");
        if (!btn) return;

        btn.addEventListener("click", () => {
            this.hideContextMenu();
            this.mode = "windows";
        });
    },

    // --------------------------------------------------
    // Grid-Size Slider
    // --------------------------------------------------
    setupGridSlider() {
        const slider = document.getElementById("gridSizeSlider");
        if (!slider) return;
    
        slider.addEventListener("input", () => {
            this.setGridSize(parseInt(slider.value));
        });
    },

    // --------------------------------------------------
    // Snap-Toggle
    // --------------------------------------------------
setupGridButton() {
    const btn = document.getElementById("btnCanvasToggle");
    if (!btn) return;

    btn.addEventListener("click", () => {
        this.snapEnabled = !this.snapEnabled;

        btn.classList.toggle("active", this.snapEnabled);
       // btn.style.background = this.snapEnabled ? "#66bb6a" : "#444";

        this.render();
    });
},


    setupResetButton() {
        const btn = document.getElementById("btnResetView");
        if (!btn) return;

        btn.addEventListener("click", () => {
            this.resetView();
        });
    },

    // --------------------------------------------------
    // Delete-Toast
    // --------------------------------------------------
    showDeleteToast(message, onConfirm) {
        this._toastConfirmFn = onConfirm;

        if (!this._toastEl) {
            const el = document.createElement("div");
            el.style.position = "fixed";
            el.style.left = "50%";
            el.style.bottom = "20px";
            el.style.transform = "translateX(-50%)";
            el.style.background = "rgba(0,0,0,0.85)";
            el.style.color = "#fff";
            el.style.padding = "16px 20px";
            el.style.borderRadius = "10px";
            el.style.display = "flex";
            el.style.alignItems = "center";
            el.style.gap = "12px";
            el.style.zIndex = "10000";
            el.style.fontSize = "16px";

            const textSpan = document.createElement("span");
            textSpan.id = "rd-toast-text";

            const btnYes = document.createElement("button");
            btnYes.textContent = "Löschen";
            btnYes.style.padding = "10px 16px";
            btnYes.style.border = "none";
            btnYes.style.borderRadius = "6px";
            btnYes.style.background = "#e74c3c";
            btnYes.style.color = "#fff";
            btnYes.style.fontSize = "16px";

            const btnNo = document.createElement("button");
            btnNo.textContent = "Abbrechen";
            btnNo.style.padding = "10px 16px";
            btnNo.style.border = "none";
            btnNo.style.borderRadius = "6px";
            btnNo.style.background = "#555";
            btnNo.style.color = "#fff";
            btnNo.style.fontSize = "16px";

            btnYes.addEventListener("click", () => {
                if (this._toastConfirmFn) this._toastConfirmFn();
                this._contextJustClosed = false;
                this.hideToast();
            });

            btnNo.addEventListener("click", () => {
                this.hideToast();
            });

            el.appendChild(textSpan);
            el.appendChild(btnYes);
            el.appendChild(btnNo);

            document.body.appendChild(el);
            this._toastEl = el;
        }

        const textSpan = this._toastEl.querySelector("#rd-toast-text");
        if (textSpan) textSpan.textContent = message;

        this._toastEl.style.display = "flex";
    },

    resetView() {
        this.zoom = 1;
        this.offsetX = 0;
        this.offsetY = 0;
        this.render();
    },

    hideToast() {
        if (this._toastEl) {
            this._toastEl.style.display = "none";
        }
        this._toastConfirmFn = null;
    },

    // --------------------------------------------------
    // NEU: Editor-API (Schritt 9)
    // --------------------------------------------------

// Werkzeug setzen (z.B. "select", "draw", "door", "window", "smartdevice")
setTool(tool, subtype = null) {

    // Im Designer-Modus KEINE Tool-Umschaltung / Platzierung
    if (this.isDesignerMode) {
        console.log("[RoomDesigner] setTool IGNORIERT im Designer-Modus →", tool, "subtype:", subtype);
        return;
    }
    
    this.currentTool = tool;

    // ------------------------------------------------------------
    // ⭐ Raumobjekt platzieren (Möbel, Elektrogeräte, Smart-Container, Garten)
    // ------------------------------------------------------------
    if (tool === "object") {
        this.beginRoomObjectPlacement(subtype);
        return;
    }

    // ------------------------------------------------------------
    // ⭐ Dachluke
    // ------------------------------------------------------------    
    if (tool === "dachluke") {
        this.mode = "dachluke";
        this.currentDoorType = "dachluke";
        this._placingDoor = false;

        // Titelzeile für Platzierung
        window.placeMode = "door";
        window.placeSubtype = "dachluke";
        updateEditorTitle();

        return;
    }

    // ------------------------------------------------------------
    // ⭐ Türmodus aktivieren
    // ------------------------------------------------------------
    if (tool === "door") {

        // Türtyp setzen
        this.currentDoorType = subtype || "default";

        // Modus aktivieren
        this.mode = "doors";

        // Platzierungszustand zurücksetzen
        this._placingDoor = false;

        console.log("[RoomDesigner] setTool: DOOR-MODE aktiviert →", subtype);

        // Titelzeile für Platzierung
        window.placeMode = "door";
        window.placeSubtype = subtype || "default";
        updateEditorTitle();

        return;
    }

    // ------------------------------------------------------------
    // ⭐ Fenster-Modus aktivieren
    // ------------------------------------------------------------
    if (tool === "window") {
        this.mode = "windows";
        this._placingWindow = false;
        console.log("[RoomDesigner] setTool: WINDOW-MODE aktiviert");

        this.currentWindowType = WINDOW_TYPES[subtype] ? subtype : "fenster";

        window.placeMode = "window";
        window.placeSubtype = this.currentWindowType;
        updateEditorTitle();

        return;
    }

    // ------------------------------------------------------------
    // ⭐ Standard-Tools
    // ------------------------------------------------------------
    this.mode = "points";
    console.log("[RoomDesigner] setTool:", tool, "subtype:", subtype);

    // Kein Platziermodus → Titelzeile leeren
    window.placeMode = null;
    window.placeSubtype = null;
    updateEditorTitle();
}
,



    // Element-Typ setzen (z.B. "wall", "door-single", "window-standard", "smart-box")
    setElement(elementKey) {
        this.currentElement = elementKey;
        console.log("[RoomDesigner] setElement:", elementKey);
    },

    // SmartDevice einem virtuellen Behälter zuweisen
    assignSmartDevice(deviceId) {
        console.log("[RoomDesigner] assignSmartDevice:", deviceId);
        // Hier später: Zuordnung zu einer Box im Canvas
        // Aktuell nur Debug-Log
        this.debugLog.push({ type: "assignDevice", deviceId, time: Date.now() });
    },

    // Hilfsfunktionen für Szenen/Programme/User-Store
    _getSceneStore() {
        if (window.SmartHomeData && Array.isArray(SmartHomeData.scenes)) {
            return SmartHomeData.scenes;
        }
        return this.scenes;
    },

    _getProgramStore() {
        if (window.SmartHomeData && Array.isArray(SmartHomeData.programs)) {
            return SmartHomeData.programs;
        }
        return this.programs;
    },

    _getUserStore() {
        if (window.SmartHomeData && Array.isArray(SmartHomeData.users)) {
            return SmartHomeData.users;
        }
        return this.users;
    },

    // --------------------------------------------------
    // ⭐ NEU: Türtyp-Logik (Schritt B)
    // --------------------------------------------------
    getDoorProperties(type) {
        switch (type) {
            case "schiebetuer": return { hasArc:false, color:"#fff", width:36, free:false };
            case "falttuer": return { hasArc:false, color:"#fff", width:36, free:false };
            case "terrassentuer": return { hasArc:true, color:"rgba(0,150,255,0.5)", width:36, free:false };
            case "garagentor": return { hasArc:false, color:"#ccc", width:120, free:false };
            case "gartentoerchen": return { hasArc:true, color:"#88cc88", width:28, free:false };
            case "dachluke": return { hasArc:false, color:"#fff", width:36, free:true };
            case "haustuer":
            case "zimmertuer":
            default: return { hasArc:true, color:"#fff", width:36, free:false };
        }
    },

    // --------------------------------------------------
    // Szenen
    // --------------------------------------------------
    addScene() {
        const store = this._getSceneStore();
        const name = prompt("Name der neuen Szene:");
        if (!name) return;

        const id = "scene-" + Date.now();
        store.push({ id, name });

        console.log("[RoomDesigner] Szene hinzugefügt:", id, name);
        this.debugLog.push({ type: "addScene", id, name, time: Date.now() });
    },

    editScene(id) {
        const store = this._getSceneStore();
        const scene = store.find(s => s.id === id);
        if (!scene) {
            alert("Szene nicht gefunden.");
            return;
        }

        const name = prompt("Neuer Name für Szene:", scene.name);
        if (!name) return;

        scene.name = name;
        console.log("[RoomDesigner] Szene bearbeitet:", id, name);
        this.debugLog.push({ type: "editScene", id, name, time: Date.now() });
    },

    deleteScene(id) {
        const store = this._getSceneStore();
        const idx = store.findIndex(s => s.id === id);
        if (idx === -1) {
            alert("Szene nicht gefunden.");
            return;
        }

        if (!confirm("Szene wirklich löschen?")) return;

        const removed = store.splice(idx, 1)[0];
        console.log("[RoomDesigner] Szene gelöscht:", removed);
        this.debugLog.push({ type: "deleteScene", id, time: Date.now() });
    },

    // --------------------------------------------------
    // Zeitprogramme
    // --------------------------------------------------
    addProgram() {
        const store = this._getProgramStore();
        const name = prompt("Name des neuen Zeitprogramms:");
        if (!name) return;

        const id = "program-" + Date.now();
        store.push({ id, name });

        console.log("[RoomDesigner] Zeitprogramm hinzugefügt:", id, name);
        this.debugLog.push({ type: "addProgram", id, name, time: Date.now() });
    },

    editProgram(id) {
        const store = this._getProgramStore();
        const program = store.find(p => p.id === id);
        if (!program) {
            alert("Zeitprogramm nicht gefunden.");
            return;
        }

        const name = prompt("Neuer Name für Zeitprogramm:", program.name);
        if (!name) return;

        program.name = name;
        console.log("[RoomDesigner] Zeitprogramm bearbeitet:", id, name);
        this.debugLog.push({ type: "editProgram", id, name, time: Date.now() });
    },

    deleteProgram(id) {
        const store = this._getProgramStore();
        const idx = store.findIndex(p => p.id === id);
        if (idx === -1) {
            alert("Zeitprogramm nicht gefunden.");
            return;
        }

        if (!confirm("Zeitprogramm wirklich löschen?")) return;

        const removed = store.splice(idx, 1)[0];
        console.log("[RoomDesigner] Zeitprogramm gelöscht:", removed);
        this.debugLog.push({ type: "deleteProgram", id, time: Date.now() });
    },

    // --------------------------------------------------
    // Export / Import
    // --------------------------------------------------
    _exportToClipboard(label, data) {
        const json = JSON.stringify(data, null, 2);
        console.log(`[RoomDesigner] Export ${label}:`, json);

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(json).then(() => {
                alert(label + " wurde in die Zwischenablage kopiert.");
            }).catch(() => {
                alert(label + " konnte nicht in die Zwischenablage kopiert werden. Siehe Konsole.");
            });
        } else {
            alert(label + " siehe Konsole (Clipboard nicht verfügbar).");
        }
    },

    exportObject() {
        const data = {
            points: this.points,
            doors: this.doors,
            windows: this.windows
        };
        this._exportToClipboard("Objekt", data);
    },

    importObject() {
        const json = prompt("JSON für Objekt einfügen:");
        if (!json) return;

        try {
            const data = JSON.parse(json);
            this.points = Array.isArray(data.points) ? data.points : [];
            this.doors = Array.isArray(data.doors) ? data.doors : [];
            this.windows = Array.isArray(data.windows) ? data.windows : [];
            this.updateWalls();
            this.render();
            alert("Objekt importiert.");
        } catch (e) {
            alert("Fehler beim Import: " + e.message);
        }
    },

    exportRoom() {
        // aktuell identisch zu Objekt
        this.exportObject();
    },

    importRoom() {
        // aktuell identisch zu Objekt
        this.importObject();
    },

    exportScenes() {
        const store = this._getSceneStore();
        this._exportToClipboard("Szenen", store);
    },

    importScenes() {
        const json = prompt("JSON für Szenen einfügen:");
        if (!json) return;

        try {
            const data = JSON.parse(json);
            const store = this._getSceneStore();
            if (Array.isArray(data)) {
                store.length = 0;
                data.forEach(s => store.push(s));
                alert("Szenen importiert.");
            } else {
                alert("Ungültiges Format (erwartet Array).");
            }
        } catch (e) {
            alert("Fehler beim Import: " + e.message);
        }
    },

    exportPrograms() {
        const store = this._getProgramStore();
        this._exportToClipboard("Zeitprogramme", store);
    },

    importPrograms() {
        const json = prompt("JSON für Zeitprogramme einfügen:");
        if (!json) return;

        try {
            const data = JSON.parse(json);
            const store = this._getProgramStore();
            if (Array.isArray(data)) {
                store.length = 0;
                data.forEach(p => store.push(p));
                alert("Zeitprogramme importiert.");
            } else {
                alert("Ungültiges Format (erwartet Array).");
            }
        } catch (e) {
            alert("Fehler beim Import: " + e.message);
        }
    },

    // ------------------------------------------------------------
// Editor <-> Projekt Mapping
// ------------------------------------------------------------

// Editor → Projekt
exportFromEditor() {

    if (!activeRoomId) return;

    // Raum erzeugen falls nicht vorhanden
    if (!project.rooms[activeRoomId]) {

        // ⭐ floorId korrekt setzen
        const defaultFloorId = Object.keys(project.floors)[0] || "floor_0";

        project.rooms[activeRoomId] = createRoomModel(
            activeRoomId,
            "Raum",
            defaultFloorId
        );

        // Raum in Etage eintragen
        if (!project.floors[defaultFloorId].rooms.includes(activeRoomId)) {
            project.floors[defaultFloorId].rooms.push(activeRoomId);
        }
    }

    const room = project.rooms[activeRoomId];

    // ⭐ Raumname speichern
    const el = document.getElementById("editor-room-name");
    if (el) {
        room.name = el.textContent.trim();
    }

    // ⭐ Etagenname speichern
    const floorEl = document.getElementById("editor-floor-name");
    if (floorEl) {
        const floor = project.floors?.[room.floorId];
        if (floor) {
            floor.name = floorEl.textContent.trim();
        }
    }

    // Punkte
    room.points = RoomDesigner.points.map(p => ({ x: p.x, y: p.y }));
    room.isClosed = RoomDesigner.isClosed;

 // Türen speichern (korrekt)
room.doors = RoomDesigner.doors.map(d => {
    if (!d.id) d.id = createId("door");
    return { ...d };
});



// Fenster speichern (korrekt)
room.windows = RoomDesigner.windows.map(w => {
    if (!w.id) w.id = createId("window");
    return { ...w };
});

// Möbel, Elektrogeräte, Smart-Container, Gartenelemente speichern
RoomDesigner.saveRoomObjectsTo(room);



    project.meta.modified = Date.now();
},

    // --------------------------------------------------
    // Sync
    // --------------------------------------------------
    syncNow() {
        console.log("[RoomDesigner] syncNow() aufgerufen.");
        alert("Sync angestoßen (Stub).");
        this.debugLog.push({ type: "syncNow", time: Date.now() });
    },

    // --------------------------------------------------
    // Benutzerverwaltung
    // --------------------------------------------------
    addUser() {
        const store = this._getUserStore();
        const name = prompt("Name des neuen Benutzers:");
        if (!name) return;

        const id = "user-" + Date.now();
        store.push({ id, name });

        console.log("[RoomDesigner] Benutzer hinzugefügt:", id, name);
        this.debugLog.push({ type: "addUser", id, name, time: Date.now() });
    },

    editUser() {
        const store = this._getUserStore();
        if (!store.length) {
            alert("Keine Benutzer vorhanden.");
            return;
        }

        const id = prompt("ID des Benutzers zum Bearbeiten:", store[0].id);
        if (!id) return;

        const user = store.find(u => u.id === id);
        if (!user) {
            alert("Benutzer nicht gefunden.");
            return;
        }

        const name = prompt("Neuer Name:", user.name);
        if (!name) return;

        user.name = name;
        console.log("[RoomDesigner] Benutzer bearbeitet:", id, name);
        this.debugLog.push({ type: "editUser", id, name, time: Date.now() });
    },

    deleteUser() {
        const store = this._getUserStore();
        if (!store.length) {
            alert("Keine Benutzer vorhanden.");
            return;
        }

        const id = prompt("ID des Benutzers zum Löschen:", store[0].id);
        if (!id) return;

        const idx = store.findIndex(u => u.id === id);
        if (idx === -1) {
            alert("Benutzer nicht gefunden.");
            return;
        }

        if (!confirm("Benutzer wirklich löschen?")) return;

        const removed = store.splice(idx, 1)[0];
        console.log("[RoomDesigner] Benutzer gelöscht:", removed);
        this.debugLog.push({ type: "deleteUser", id, time: Date.now() });
    },

    setUserPin() {
        const store = this._getUserStore();
        if (!store.length) {
            alert("Keine Benutzer vorhanden.");
            return;
        }

        const id = prompt("ID des Benutzers:", store[0].id);
        if (!id) return;

        const user = store.find(u => u.id === id);
        if (!user) {
            alert("Benutzer nicht gefunden.");
            return;
        }

        const pin = prompt("Neue PIN / Passwort:");
        if (!pin) return;

        user.pin = pin;
        console.log("[RoomDesigner] PIN gesetzt für:", id);
        this.debugLog.push({ type: "setUserPin", id, time: Date.now() });
    },

    // --------------------------------------------------
    // Backup / Restore
    // --------------------------------------------------
    backup() {
        const data = {
            points: this.points,
            doors: this.doors,
            windows: this.windows,
            scenes: this._getSceneStore(),
            programs: this._getProgramStore()
        };
        this._exportToClipboard("Backup", data);
    },

    restore() {
        const json = prompt("Backup-JSON einfügen:");
        if (!json) return;

        try {
            const data = JSON.parse(json);
            if (data.points) this.points = data.points;
            if (data.doors) this.doors = data.doors;
            if (data.windows) this.windows = data.windows;

            const sceneStore = this._getSceneStore();
            if (Array.isArray(data.scenes)) {
                sceneStore.length = 0;
                data.scenes.forEach(s => sceneStore.push(s));
            }

            const programStore = this._getProgramStore();
            if (Array.isArray(data.programs)) {
                programStore.length = 0;
                data.programs.forEach(p => programStore.push(p));
            }

            this.updateWalls();
            this.render();
            alert("Backup wiederhergestellt.");
        } catch (e) {
            alert("Fehler beim Restore: " + e.message);
        }
    },

    // --------------------------------------------------
    // Debug / Tools
    // --------------------------------------------------
    showDebugLog() {
        console.log("[RoomDesigner] DebugLog:", this.debugLog);
        alert("Debug-Log in der Konsole angezeigt.");
    },

    clearDebugLog() {
        this.debugLog = [];
        alert("Debug-Log gelöscht.");
    },

    profilePerformance() {
        console.log("[RoomDesigner] Performance-Profiling (Stub).");
        alert("Performance-Profiling Stub – hier könnte später ein echtes Profiling laufen.");
    },

// DESGINER PANEL BEZOGENE FUNKTIONEN
// DESGINER PANEL BEZOGENE FUNKTIONEN
// DESGINER PANEL BEZOGENE FUNKTIONEN

    openDesignerPanel(selection) {
        this.designerSelection = selection;
        ensureDoorDesignStructure(selection.data);

    
        const panel = document.getElementById("designerPanel");
        const title = document.getElementById("designerTitle");
        const content = document.getElementById("designerContent");
    
        // Titel setzen
        title.textContent = `Designer: ${selection.category}`;
    
        // Inhalt generieren
        content.innerHTML = this.renderDesignerContent(selection);

        // ⭐ Controls initialisieren
        this.initDesignerControls(selection);
        this.initDesignerViewModes(selection);
        this.initDesignerScope(selection);

    
        // Panel anzeigen
        panel.classList.remove("hidden");
        panel.classList.add("visible");
    },
    
    closeDesignerPanel() {
        const panel = document.getElementById("designerPanel");
        panel.classList.remove("visible");
        panel.classList.add("hidden");
    },

renderDesignerContent(selection) {

    const obj = selection.data;

    // Neue Design-Struktur sicherstellen
    ensureDoorDesignStructure(obj);

    // Komponenten ermitteln (z.B. blatt, schwelle, arc, hinge)
    const comps = getDoorComponents(obj);

    let html = "";

    // ------------------------------------------------------------
    // ⭐ Dynamische Design-Sektionen pro Komponente
    // ------------------------------------------------------------
    for (const comp of comps) {

        const dcomp = obj.design[comp];

        html += `
            <div class="designer-section">
                <h3>Design: ${comp}</h3>

                <!-- FARBE -->
                <label class="designer-control">
                    <span>Farbe</span>
                    <input type="color" id="design_${comp}_color" value="${dcomp.color}">
                </label>

                <!-- STRICHSTÄRKE -->
                <label class="designer-control">
                    <span>Strichstärke</span>
                    <input type="range" id="design_${comp}_stroke" min="1" max="20" value="${dcomp.strokeWidth}">
                </label>
        `;

        // ------------------------------------------------------------
        // ⭐ Effekte nur für BLATT
        // ------------------------------------------------------------
        if (comp === "blatt") {
            html += `
                <label class="designer-control">
                    <span>Effekt</span>
                    <select id="design_${comp}_effect">
                        <option value="none">Keiner</option>
                        <option value="shadow">Schatten</option>
                        <option value="glow">Leuchten</option>
                        <option value="outline">Umrandung</option>
                        <option value="blur">Weichzeichnen</option>
                    </select>
                </label>

                <label class="designer-control">
                    <span>Effektstärke</span>
                    <input type="range" id="design_${comp}_effectStrength" min="0" max="100" value="${dcomp.effectStrength}">
                </label>

                <label class="designer-control">
                    <span>Effektfarbe</span>
                    <input type="color" id="design_${comp}_effectColor" value="${dcomp.effectColor}">
                </label>
            `;
        }

        html += `</div>`;
    }

    // ------------------------------------------------------------
    // ⭐ ViewModes
    // ------------------------------------------------------------
    html += `
        <div class="designer-section">
            <h3>Anwendung bei…</h3>

            <label class="designer-check">
                <input type="checkbox" id="applyRoomView" checked>
                Raumansicht
            </label>

            <label class="designer-check">
                <input type="checkbox" id="applyFloorView" checked>
                Etagenansicht
            </label>

            <label class="designer-check">
                <input type="checkbox" id="applyObjectView" checked>
                Objektansicht (3D)
            </label>
        </div>
    `;

    // ------------------------------------------------------------
    // ⭐ Scope
    // ------------------------------------------------------------
    html += `
        <div class="designer-section">
            <h3>Design‑Anwendbarkeit…</h3>

            <label class="designer-check">
                <input type="radio" name="designScope" id="scopeSingle" value="single" checked>
                Nur dieses Objekt
            </label>

            <label class="designer-check">
                <input type="radio" name="designScope" id="scopeRoom" value="room">
                Alle gleichartigen im Raum
            </label>

            <label class="designer-check">
                <input type="radio" name="designScope" id="scopeFloor" value="floor">
                Alle gleichartigen in der Etage
            </label>

            <label class="designer-check">
                <input type="radio" name="designScope" id="scopeProject" value="project">
                Alle gleichartigen im Projekt
            </label>
        </div>
    `;

    // ------------------------------------------------------------
    // ⭐ Allgemein
    // ------------------------------------------------------------
    html += `
        <div class="designer-section">
            <h3>Allgemein</h3>
            <p><strong>Kategorie:</strong> ${selection.category}</p>
            <p><strong>SubType:</strong> ${selection.subCategory}</p>
            <p><strong>Index:</strong> ${selection.index}</p>
        </div>
    `;

    // ------------------------------------------------------------
    // ⭐ Kategorie-spezifisch
    // ------------------------------------------------------------
    if (selection.category === "door") {
        html += `
            <div class="designer-section">
                <h3>Tür-Eigenschaften</h3>
                <p>Breite: ${obj.width}</p>
                <p>Typ: ${obj.type}</p>
                <p>HingeAngle: ${obj.hingeAngle ?? "—"}</p>
            </div>
        `;
    }

    if (selection.category === "window") {
        html += `
            <div class="designer-section">
                <h3>Fenster-Eigenschaften</h3>
                <p>Breite: ${obj.width}</p>
                <p>Position t: ${obj.t}</p>
            </div>
        `;
    }

    if (selection.category === "wall") {
        html += `
            <div class="designer-section">
                <h3>Wand-Eigenschaften</h3>
                <p>Start: (${obj.x1}, ${obj.y1})</p>
                <p>Ende: (${obj.x2}, ${obj.y2})</p>
                <p>Trefferpunkt: (${obj.x}, ${obj.y})</p>
                <p>t: ${obj.t}</p>
            </div>
        `;
    }

    if (selection.category === "furniture") {
        html += `<div class="designer-section"><h3>Möbel</h3><p>Typ: ${obj.type}</p></div>`;
    }

    if (selection.category === "device") {
        html += `<div class="designer-section"><h3>Gerät</h3><p>Typ: ${obj.type}</p></div>`;
    }

    if (selection.category === "smart") {
        html += `<div class="designer-section"><h3>Smart-Container</h3><p>Typ: ${obj.type}</p></div>`;
    }

    if (selection.category === "garden") {
        html += `<div class="designer-section"><h3>Gartenelement</h3><p>Typ: ${obj.type}</p></div>`;
    }

    return html;
}
,




initDesignerControls(selection) {

    const obj = selection.data;

    ensureDoorDesignStructure(obj);

    const comps = getDoorComponents(obj);

    for (const comp of comps) {

        const dcomp = obj.design[comp];

        const colorInput = document.getElementById(`design_${comp}_color`);
        if (colorInput) {
            colorInput.value = dcomp.color;
            colorInput.oninput = () => this.applyDesignChange(obj, comp, "color", colorInput.value);
        }

        const strokeInput = document.getElementById(`design_${comp}_stroke`);
        if (strokeInput) {
            strokeInput.value = dcomp.strokeWidth;
            strokeInput.oninput = () => this.applyDesignChange(obj, comp, "strokeWidth", strokeInput.value);
        }

        if (comp === "blatt") {

            const effectSelect = document.getElementById(`design_${comp}_effect`);
            const strengthInput = document.getElementById(`design_${comp}_effectStrength`);
            const effectColorInput = document.getElementById(`design_${comp}_effectColor`);

            if (effectSelect) {
                effectSelect.value = dcomp.effect;
                effectSelect.onchange = () => this.applyDesignChange(obj, comp, "effect", effectSelect.value);
            }

            if (strengthInput) {
                strengthInput.value = dcomp.effectStrength;
                strengthInput.oninput = () => this.applyDesignChange(obj, comp, "effectStrength", strengthInput.value);
            }

            if (effectColorInput) {
                effectColorInput.value = dcomp.effectColor;
                effectColorInput.oninput = () => this.applyDesignChange(obj, comp, "effectColor", effectColorInput.value);
            }
        }
    }
}

,

initDesignerViewModes(selection) {

    const obj = selection.data;

    // Falls noch nicht vorhanden → anlegen
    if (!obj.design) obj.design = {};
    if (!obj.design.viewModes) {
        obj.design.viewModes = {
            room: true,
            floor: true,
            object: true
        };
    }

    // Checkboxen referenzieren
    const roomCB = document.getElementById("applyRoomView");
    const floorCB = document.getElementById("applyFloorView");
    const objectCB = document.getElementById("applyObjectView");

    // Werte setzen
    roomCB.checked = obj.design.viewModes.room;
    floorCB.checked = obj.design.viewModes.floor;
    objectCB.checked = obj.design.viewModes.object;

    // Listener
    roomCB.onchange = () => obj.design.viewModes.room = roomCB.checked;
    floorCB.onchange = () => obj.design.viewModes.floor = floorCB.checked;
    objectCB.onchange = () => obj.design.viewModes.object = objectCB.checked;
},

    initDesignerScope(selection) {

    const obj = selection.data;

    // Falls noch nicht vorhanden → anlegen
    if (!obj.design) obj.design = {};
    if (!obj.design.scope) {
        obj.design.scope = "single"; // Default
    }

    // Radiobuttons referenzieren
    const scopeSingle = document.getElementById("scopeSingle");
    const scopeRoom = document.getElementById("scopeRoom");
    const scopeFloor = document.getElementById("scopeFloor");
    const scopeProject = document.getElementById("scopeProject");

    // Werte setzen
    scopeSingle.checked = obj.design.scope === "single";
    scopeRoom.checked = obj.design.scope === "room";
    scopeFloor.checked = obj.design.scope === "floor";
    scopeProject.checked = obj.design.scope === "project";

    // Listener
    scopeSingle.onchange = () => obj.design.scope = "single";
    scopeRoom.onchange = () => obj.design.scope = "room";
    scopeFloor.onchange = () => obj.design.scope = "floor";
    scopeProject.onchange = () => obj.design.scope = "project";
},

    
applyDesignChange(obj, comp, key, value) {
    // Numerische Werte validieren
    if (key === "strokeWidth" || key === "effectStrength") {
        value = Number(value);
        if (!Number.isFinite(value)) return;
    }

    const scope = obj.design.scope || "single";
    const applyToList = [];

    // ------------------------------------------------------------
    // ⭐ 1) ALWAYS collect EDITOR objects, NEVER project objects
    // ------------------------------------------------------------
    const collectEditorDoors = (projDoors) => {
        projDoors.forEach(projDoor => {
            const editorDoor = this.doors.find(ed => ed.id === projDoor.id);
            if (editorDoor && editorDoor.type === obj.type) {
                applyToList.push(editorDoor);
            }
        });
    };

    // ------------------------------------------------------------
    // ⭐ Scope: single / room / floor / project
    // ------------------------------------------------------------
    if (scope === "single") {
        applyToList.push(obj);
    } else {
        const currentRoom = project.rooms[activeRoomId];
        if (!currentRoom) {
            obj.design[comp][key] = value;
            this.updateObjectVisual(obj);
            return;
        }

        if (scope === "room") {
            collectEditorDoors(currentRoom.doors);
        }

        if (scope === "floor") {
            const floor = project.floors[currentRoom.floorId];
            if (floor) {
                floor.rooms.forEach(rid => {
                    const r = project.rooms[rid];
                    if (r) collectEditorDoors(r.doors);
                });
            }
        }

        if (scope === "project") {
            Object.values(project.rooms).forEach(r => {
                collectEditorDoors(r.doors);
            });
        }
    }

    // ------------------------------------------------------------
    // ⭐ 2) Update EDITOR objects (live)
    // ------------------------------------------------------------
    applyToList.forEach(editorDoor => {
        ensureDoorDesignStructure(editorDoor);
        editorDoor.design[comp][key] = value;
        this.updateObjectVisual(editorDoor);
    });

    // ------------------------------------------------------------
    // ⭐ 3) Update PROJECT objects (persistent)
    // ------------------------------------------------------------
    Object.values(project.rooms).forEach(room => {
        room.doors.forEach(projDoor => {
            const editorDoor = applyToList.find(ed => ed.id === projDoor.id);
            if (editorDoor) {
                projDoor.design = structuredClone(editorDoor.design);
            }
        });
    });

    // ------------------------------------------------------------
    // ⭐ 4) Save project
    // ------------------------------------------------------------
    saveProject();
}

,


    updateObjectVisual(obj) {
    this.render();
}





   
}; // Ende RoomDesigner

// ------------------------------------------------------------------------------------------------------------------------
// ------------------------------------------------------------------------------------------------------------------------
// ------------------------------------------------------------------------------------------------------------------------
// ------------------------------------------------------------------------------------------------------------------------
// ------------------------------------------------------------------------------------------------------------------------

RoomDesigner.exportProjectJSON = function() {
    const all = {};

    for (const key of Object.keys(localStorage)) {
        all[key] = localStorage.getItem(key);
    }

    const blob = new Blob([JSON.stringify(all, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "smarthome_project_export.json";
    a.click();

    URL.revokeObjectURL(url);

    alert("JSON wurde exportiert.");
};


RoomDesigner.clearProjectJSON = function() {
    if (!confirm("Wirklich ALLE SmartHome‑Daten löschen?")) return;

    localStorage.clear();

    alert("JSON wurde gelöscht. Seite wird neu geladen.");
    location.reload();
};



function getDoorComponents(d) {
    switch (d.type) {
        case "zimmertuer":
        case "haustuer":
        case "terrassentuer":
        case "gartentor":
            return ["blatt", "schwelle", "arc", "hinge"];

        case "garagentor":
            return ["blatt", "schwelle"];

        case "falttuer":
        case "schiebetuer":
            return ["blatt", "schwelle"];

        case "durchgang":
            return ["schwelle"];

        case "dachluke":
            return ["blatt", "hinge"]; // Kreis + Tangente

        default:
            return ["blatt"];
    }
}



function ensureDoorDesignStructure(obj) {

    // ⭐ Wenn kein Design existiert → Developer-Defaults laden
    if (!obj.design) {
        obj.design = createDoorDesign(obj.type);
    }

    const defaults = {
        blatt: {
            color: "#ffffff",
            strokeWidth: 4,
            effect: "none",
            effectStrength: 0,
            effectColor: "#ffffff"
        },
        schwelle: {
            color: "#cccccc",
            strokeWidth: 2
        },
        arc: {
            color: "#ffffff",
            strokeWidth: 2
        },
        hinge: {
            color: "#ffffff",
            strokeWidth: 2
        }
    };

    // ⭐ Fallbacks ergänzen, aber NICHT Developer-Defaults überschreiben
    for (const key in defaults) {
        if (!obj.design[key]) {
            obj.design[key] = { ...defaults[key] };
        } else {
            const d = obj.design[key];

            if (d.strokeWidth != null) {
                const num = Number(d.strokeWidth);
                if (Number.isFinite(num)) d.strokeWidth = num;
            }

            if (d.effectStrength != null) {
                const num = Number(d.effectStrength);
                if (Number.isFinite(num)) d.effectStrength = num;
            }
        }
    }

    if (!obj.design.viewModes) {
        obj.design.viewModes = {
            room: true,
            floor: true,
            object: true
        };
    }

    if (!obj.design.scope) {
        obj.design.scope = "single";
    }
}



RoomDesigner.loadRoom = function(roomId) {
    const room = project.rooms?.[roomId];

    if (!room) {
        console.warn("[RoomDesigner.loadRoom] Raum nicht gefunden:", roomId);

        activeRoomId = null;

        RoomDesigner.points = [];
        RoomDesigner.doors = [];
        RoomDesigner.windows = [];
        RoomDesigner.clearRoomObjects();
        RoomDesigner.isClosed = false;

        RoomDesigner.updateWalls();
        RoomDesigner.centerView();
        RoomDesigner.render();
        return;
    }

    RoomDesigner.points = Array.isArray(room.points)
        ? room.points.map(p => ({ x: p.x, y: p.y }))
        : [];

    RoomDesigner.doors = resolveRoomEntries(room.doors, project.doors).map(d => ({ ...d }));

    RoomDesigner.windows = resolveRoomEntries(room.windows, project.windows).map(w => ({ ...w }));

    RoomDesigner.loadRoomObjects(room);

    RoomDesigner.isClosed = !!room.isClosed;

    RoomDesigner.updateWalls();
    RoomDesigner.render();
};


// --------------------------------------------------
// Editor öffnen
// --------------------------------------------------
function getActiveRoom() {
    if (!activeRoomId) return null;
    return project.rooms?.[activeRoomId] || null;
}


function setActiveRoom(roomId) {
    if (!roomId) return;
    if (!project.rooms[roomId]) return;

    // Wenn der Raum schon aktiv ist → nichts tun
    if (activeRoomId === roomId) return;

    activeRoomId = roomId;

    // Titel aktualisieren
    updateEditorTitle();

    // Canvas neu laden
    RoomDesigner.points = (project.rooms[roomId].points || []).map(p => ({ x: p.x, y: p.y }));
    RoomDesigner.isClosed = project.rooms[roomId].isClosed || false;

    RoomDesigner.updateWalls();
    RoomDesigner.centerView();
    RoomDesigner.render();
}



// Ganz oben in der Datei oder zumindest außerhalb des Click-Handlers:
function updateEditorTitle() {
    const proj = document.getElementById("editor-project-name");
    const floor = document.getElementById("editor-floor-name");
    const room = document.getElementById("editor-room-name");
    const object = document.getElementById("editor-object-name");

    if (proj) proj.textContent = project.meta.name || "Projekt";

    const projSidebar = document.getElementById("editor-project-name-sidebar");
    if (projSidebar) projSidebar.textContent = project.meta.name || "Projekt";

    // Etage
    if (floor) {
        if (activeFloorId && project.floors[activeFloorId]) {
            floor.textContent = project.floors[activeFloorId].name;
        } else {
            floor.textContent = "Etage";
        }
    }

    // Raum
    const roomObj = activeRoomId ? project.rooms[activeRoomId] : null;
    if (room) {
        room.textContent = roomObj ? (roomObj.name || "Raum") : "";
    }

    if (!object) return;

    // ⭐ GLOBAL niceNames
    const niceNames = {
        haustuer: "Haustür",
        zimmertuer: "Zimmertür",
        terrassentuer: "Terrassentür",
        falttuer: "Falttür",
        schiebetuer: "Schiebetür",
        garagentor: "Garagentor",
        gartentor: "Gartentor",
        dachluke: "Dachluke",
        fenster: "Fenster",
        punkt: "Punkt",
        durchgang: "Offener Durchgang"

    };

    const iconMap = {
        zimmertuer: "🚪",
        haustuer: "🚪",
        terrassentuer: "🚪",
        falttuer: "🚪",
        schiebetuer: "🚪",
        garagentor: "🚪",
        gartentor: "🚪",
        dachluke: "🪟",
        fenster: "🪟",
        punkt: "•",
        default: "❖"
    };

    // Raumobjekte (Möbel, Elektrogeräte, Smart-Container, Garten) und Fenstertypen
    Object.values(ROOM_OBJECT_CATALOG).forEach(d => { niceNames[d.type] = d.label; iconMap[d.type] = d.icon; });
    Object.keys(WINDOW_TYPES).forEach(k => { niceNames[k] = WINDOW_TYPES[k].label; iconMap[k] = "\uD83E\uDE9F"; });

    // ⭐ 1) Platziermodus hat Vorrang
    if (window.placeMode) {
        const subtype = window.placeSubtype || "default";
        const nice = niceNames[subtype] || subtype;
        const icon = iconMap[subtype] || iconMap.default;

        object.textContent = `${icon} Neue ${nice} platzieren`;
        return;
    }

    // ⭐ 2) Erst jetzt Hit prüfen
    if (!window.hit) {
        object.textContent = "";
        return;
    }

    const h = window.hit;

    if (h.type === "wall") {
        object.textContent = "";
        return;
    }

    // ⭐ 3b) Fenster: Anschlagseite / Öffnungsrichtung festlegen
    if (h.state === "placingWindowHinge" || h.state === "redefiningWindowHinge") {
        const we = project.rooms[activeRoomId]?.windows?.[h.index];
        const wtype = (we && typeof we === "object" ? we.type : null) || "fenster";
        const nice = niceNames[wtype] || "Fenster";
        const icon = iconMap[wtype] || iconMap.default;
        object.textContent = h.state === "placingWindowHinge"
            ? `${icon} ${nice} hinzugefügt – bitte ${windowHint(wtype)} definieren`
            : `${icon} ${nice}: ${windowHint(wtype)} neu festlegen – bitte neben das Fenster klicken`;
        return;
    }

    // ⭐ 3) Scharnier-Platzierung
    if (h.state === "placingHinge") {

        const roomData = project.rooms[activeRoomId];
        const d = roomData.doors[h.index];
        const subtype = d?.type || "Türe";

        const nice = niceNames[subtype] || subtype;
        const icon = iconMap[subtype] || iconMap.default;

        object.textContent = `${icon} ${nice} hinzugefügt – bitte Scharnierseite definieren`;
        return;
    }

    // ⭐ 4) Normale Objektanzeige
    const roomData = project.rooms[activeRoomId];
    // Veraltete Auswahl (z. B. nach Raumwechsel) darf die Titelzeile nicht zum Absturz bringen
    if (!roomData) { object.textContent = ""; return; }
    let sub = null;
    let objIcon = null;

if (h.type === "door") {
    const d = roomData.doors[h.index];
    let raw = d?.type || "door";

    // schönen Namen holen
    let nice = niceNames[raw] || raw;

    // ⭐ Durchgang hat KEIN Schloss
    if (raw !== "durchgang") {
        const stateIcon = elementIsOpen(d) ? "🔓" : "🔒";
        nice = `${nice} ${stateIcon}`;
    }

    sub = nice;
}


if (h.type === "window") {
    const w = roomData.windows[h.index];
    let raw = w?.type || "window";
    sub = niceNames[raw] || raw;
    if (w && typeof w === "object") sub += " " + (elementIsOpen(w) ? "\uD83D\uDD13" : "\uD83D\uDD12");   // Zustand wie bei Türen
}

if (h.type === "point") {
    sub = niceNames["punkt"];
}

if (ROOM_OBJECT_HIT_TYPES.has(h.type)) {
    const ro = roomData?.[ROOM_OBJECT_CATEGORIES[h.type].list]?.[h.index];
    if (ro) {
        const rd = roomObjectDef(ro.type);
        sub = ro.customName || rd?.label || ro.type;
        if (h.type === "device") sub += deviceIsOn(ro) ? " · an" : " · aus";
        objIcon = rd?.icon || null;
    }
}


    if (!sub) {
        object.textContent = "";
        return;
    }

    const icon = objIcon || iconMap[sub] || iconMap.default;
    const id = h.index !== undefined ? `#${h.index}` : "";

    object.textContent = `${icon} ${sub} ${id}`;
}





// ---------------------------------------------------------
// Neue Etage erstellen
// ---------------------------------------------------------
function editorCreateFloor() {
    const existingIds = Object.keys(project.floors || {})
        .map(id => Number(id))
        .filter(n => Number.isFinite(n) && n > 0);

    const max = existingIds.length > 0 ? Math.max(...existingIds) : 0;
    const newFloorId = max + 1;

    project.floors[newFloorId] = {
        id: newFloorId,
        name: `${newFloorId}. Obergeschoss`,
        rooms: []
    };

    const newRoomId = `raum_${newFloorId}_1`;

    project.rooms[newRoomId] = {
        id: newRoomId,
        name: `Neuer Raum ${newFloorId}`,
        floorId: newFloorId,
        points: [
            { x: 100, y: 100 },
            { x: 300, y: 100 },
            { x: 300, y: 300 },
            { x: 100, y: 300 }
        ],
        doors: [],
        windows: [],
        isClosed: false
    };

    project.floors[newFloorId].rooms.push(newRoomId);
    activeRoomId = newRoomId;

    importToEditor();
    saveProject();

    // ⭐ FIX: SmartHomeData + Sidebar + Titelzeile sofort aktualisieren
    SmartHomeData = generateSmartHomeDataFromProject();
    renderEditorProjectSidebar();
    updateEditorTitle();
}





// ---------------------------------------------------------
// Etage löschen
// ---------------------------------------------------------
function deleteFloor(floorId) {
    floorId = String(floorId);

    const floor = project.floors[floorId];
    if (!floor) return;

    if (!confirm("Diese Etage und alle Räume darauf löschen?")) return;

    // 1) Alle Räume dieser Etage löschen
    floor.rooms.forEach(roomId => {
        const room = project.rooms[roomId];
        if (!room) return;

        // Türen löschen
        if (project.doors) (room.doors || []).forEach(doorId => {
            delete project.doors[doorId];
        });

        // Fenster löschen
        if (project.windows) (room.windows || []).forEach(winId => {
            delete project.windows[winId];
        });

        // Raum löschen
        delete project.rooms[roomId];
    });

    // 2) Etage löschen
    delete project.floors[floorId];

    // 3) Neue aktive Etage bestimmen
    const remainingFloors = Object.values(project.floors);

    if (remainingFloors.length === 0) {
        activeFloorId = null;
        activeRoomId = null;

        RoomDesigner.clearCanvas();
        updateEditorTitle();
        renderEditorProjectSidebar();
        saveProject();
        return;
    }

    // 4) Erste verbleibende Etage aktivieren
    const newFloor = remainingFloors[0];
    activeFloorId = newFloor.id;

    // 5) Ersten Raum der neuen Etage aktivieren
    if (newFloor.rooms.length > 0) {
        activeRoomId = newFloor.rooms[0];
        importToEditor();
    } else {
        activeRoomId = null;
        RoomDesigner.clearCanvas();
    }

    // 6) UI aktualisieren
    renderEditorProjectSidebar();
    updateEditorTitle();
    saveProject();
}





function enableRoomNameEditing() {
    const el = document.getElementById("editor-room-name");
    if (!el) return;

    el.addEventListener("click", () => {
        // Bereits im Edit-Modus?
        if (el.contentEditable === "true") return;

        el.contentEditable = "true";
        el.classList.add("editing");
        el.focus();

        // Cursor ans Ende setzen
        document.execCommand("selectAll", false, null);
        document.getSelection().collapseToEnd();
    });

    el.addEventListener("blur", () => {
        finishRoomNameEdit(el);
    });

    el.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
            ev.preventDefault();
            el.blur();
        }
        if (ev.key === "Escape") {
            ev.preventDefault();
            el.textContent = project.rooms["room_main"].name || "Raum";
            el.blur();
        }
    });
}

function enableFloorNameEditing() {
    const el = document.getElementById("editor-floor-name");
    if (!el) return;

    el.addEventListener("click", () => {
        if (el.contentEditable === "true") return;

        el.contentEditable = "true";
        el.classList.add("editing");
        el.focus();

        document.execCommand("selectAll", false, null);
        document.getSelection().collapseToEnd();
    });

    el.addEventListener("blur", () => {
        finishFloorNameEdit(el);
    });

    el.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
            ev.preventDefault();
            el.blur();
        }
        if (ev.key === "Escape") {
            ev.preventDefault();

            const room = project.rooms[activeRoomId];
            const floor = project.floors[room.floorId];

            el.textContent = floor?.name || "Etage";
            el.blur();
        }
    });
}



function enableProjectNameEditing() {
    const el = document.getElementById("editor-project-name");
    if (!el) return;

    el.addEventListener("click", () => {
        if (el.contentEditable === "true") return;

        el.contentEditable = "true";
        el.classList.add("editing");
        el.focus();

        document.execCommand("selectAll", false, null);
        document.getSelection().collapseToEnd();
    });

    el.addEventListener("blur", () => {
        finishProjectNameEdit(el);
    });

    el.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
            ev.preventDefault();
            el.blur();
        }
        if (ev.key === "Escape") {
            ev.preventDefault();
            el.textContent = project.meta.name || "Projekt";
            el.blur();
        }
    });
}

function renderFloorList() {
    const container = document.getElementById("floor-list");
    if (!container) return;

    container.innerHTML = "";

    if (!SmartHomeData?.floors) return;

    SmartHomeData.floors.forEach(floor => {
        const div = document.createElement("div");
        div.textContent = floor.name;
        div.classList.add("floor-item");

        if (SmartHomeData.structure.activeFloor === floor.id) {
            div.classList.add("active");
        }

        div.addEventListener("click", () => {
            SmartHomeData.structure.activeFloor = floor.id;
            renderFloorList();
            renderRoomList();
            updateEditorTitle();
        });

        container.appendChild(div);
    });
}

function renderRoomList() {
    const container = document.getElementById("room-list");
    if (!container) return;

    container.innerHTML = "";

    const activeFloor = SmartHomeData.structure.activeFloor;
    if (!activeFloor) return;

    const rooms = SmartHomeData.rooms.filter(r => r.floor === activeFloor);

    rooms.forEach(room => {
        const div = document.createElement("div");
        div.textContent = room.name;
        div.classList.add("room-item");

        if (SmartHomeData.structure.activeRoom === room.id) {
            div.classList.add("active");
        }

        div.addEventListener("click", () => {
            SmartHomeData.structure.activeRoom = room.id;
            updateEditorTitle();
            renderRoomList();
        });

        container.appendChild(div);
    });
}




function finishProjectNameEdit(el) {
    el.contentEditable = "false";
    el.classList.remove("editing");

    if (!project.meta) {
        project.meta = {};
    }

    const newName = el.textContent.trim();

    // Leerer Name → alten Namen wiederherstellen
    if (!newName) {
        el.textContent = project.meta.name || "Projekt";
        return;
    }

    // 1) Projektnamen speichern
    project.meta.name = newName;

    // 2) Titelzeile aktualisieren
    updateEditorTitle();

    // 3) Sidebar aktualisieren (falls sie Projektnamen zeigt)
    renderEditorProjectSidebar();

    // 4) Projekt speichern
    saveProject();
}


function finishFloorNameEdit(el) {
    el.contentEditable = "false";
    el.classList.remove("editing");

    // Aktiven Raum bestimmen
    if (!activeRoomId || !project.rooms[activeRoomId]) {
        console.warn("finishFloorNameEdit(): Kein aktiver Raum");
        return;
    }

    const room = project.rooms[activeRoomId];
    const floorId = room.floorId;

    if (!project.floors[floorId]) {
        console.warn("finishFloorNameEdit(): Etage existiert nicht:", floorId);
        return;
    }

    const newName = el.textContent.trim();

    // Leerer Name → alten Namen wiederherstellen
    if (!newName) {
        el.textContent = project.floors[floorId].name || "Etage";
        return;
    }

    // 1) Etagenname im Projekt speichern
    project.floors[floorId].name = newName;

    // 2) Titelzeile aktualisieren
    updateEditorTitle();

    // 3) Sidebar aktualisieren
    renderEditorProjectSidebar();

    // 4) Projekt speichern
    saveProject();
}




function finishRoomNameEdit(el) {
    el.contentEditable = "false";
    el.classList.remove("editing");

    // Aktiven Raum bestimmen
    if (!activeRoomId || !project.rooms[activeRoomId]) {
        console.warn("Kein aktiver Raum für finishRoomNameEdit()");
        return;
    }

    const newName = el.textContent.trim();

    // Leerer Name → alten Namen wiederherstellen
    if (!newName) {
        el.textContent = project.rooms[activeRoomId].name || "Raum";
        return;
    }

    // 1) Namen im Projekt speichern
    project.rooms[activeRoomId].name = newName;

    // 2) Titelzeile aktualisieren
    updateEditorTitle();

    // 3) Sidebar aktualisieren
    renderEditorProjectSidebar();

    // 4) Projekt speichern
    saveProject();
}


function renderEditorProjectSidebar() {
    const container = document.getElementById("editor-location-list");
    if (!container) return;

    container.innerHTML = "";

    // Projektname aktualisieren
    const projectNameEl = document.getElementById("editor-project-name-sidebar");
    if (projectNameEl) {
        projectNameEl.textContent = project.meta?.name || "Projekt";
    }

    // Drei-Punkte-Menü für Projekt
    const projectMenuBtn = document.getElementById("editor-project-menu-btn-sidebar");
    if (projectMenuBtn) {
        projectMenuBtn.onclick = (ev) => {
            ev.stopPropagation();
            openProjectMenu(ev.pageX, ev.pageY);
        };
    }

    // Falls UI-Objekt fehlt
    if (!project.ui) project.ui = {};
    if (!project.ui.floorOpen) project.ui.floorOpen = {};

    const activeFloor = activeFloorId;
    const activeRoom = activeRoomId;

    // Floors sortiert rendern
    Object.values(project.floors).forEach(floor => {

        const group = document.createElement("div");
        group.className = "floor-group";
        group.dataset.floorId = floor.id;

        if (project.ui.floorOpen[floor.id]) {
            group.classList.add("open");
        }

        // Header
        const floorHeader = document.createElement("div");
        floorHeader.className = "floor-header";
        floorHeader.dataset.floorId = floor.id;

        if (floor.id === activeFloor) {
            floorHeader.classList.add("active-floor");
        }

        const leftWrap = document.createElement("div");
        leftWrap.className = "floor-left";

        const arrowEl = document.createElement("span");
        arrowEl.className = "floor-arrow";
        arrowEl.title = "Etage auf-/zuklappen";
        arrowEl.style.cursor = "pointer";
        arrowEl.style.width = "16px";

        const nameEl = document.createElement("span");
        nameEl.className = "floor-name";
        nameEl.textContent = floor.name;
        nameEl.dataset.floorId = floor.id;
        nameEl.title = "Gesamte Etage anzeigen";
        nameEl.style.cursor = "pointer";

        leftWrap.appendChild(arrowEl);
        leftWrap.appendChild(nameEl);

        const menuEl = document.createElement("span");
        menuEl.className = "floor-menu";
        menuEl.textContent = "⋮";
        menuEl.dataset.floorId = floor.id;

        menuEl.addEventListener("click", (ev) => {
            ev.stopPropagation();
            openFloorMenu(floor.id, ev);
        });

        floorHeader.appendChild(leftWrap);
        floorHeader.appendChild(menuEl);

        // Klick auf Floor-Header
        leftWrap.addEventListener("click", (ev) => {
            ev.stopPropagation();

            // Pfeil: Etage auf-/zuklappen (wie bisher)
            if (ev.target && ev.target.closest && ev.target.closest(".floor-arrow")) {
                project.ui.floorOpen[floor.id] = !project.ui.floorOpen[floor.id];
                renderEditorProjectSidebar();
                return;
            }

            // Name: gesamte Etage anzeigen (Etagenansicht)
            project.ui.floorOpen[floor.id] = true;
            RoomDesigner.enterFloorView(floor.id);
        });

        // Room-Liste
        const roomList = document.createElement("div");
        roomList.className = "room-list";

        floor.rooms.forEach(roomId => {
            const room = project.rooms[roomId];
            if (!room) return;

            const roomDiv = document.createElement("div");
            roomDiv.className = "room-entry";
            roomDiv.dataset.roomId = roomId;

            if (roomId === activeRoom) {
                roomDiv.classList.add("active-room");
            }

            // Linker Bereich: Raumname
            const nameEl = document.createElement("span");
            nameEl.className = "room-name";
            nameEl.textContent = room.name;
            nameEl.dataset.roomId = roomId;

            nameEl.addEventListener("click", (ev) => {
                ev.stopPropagation();
                RoomDesigner.exitFloorView({ silent: true });   // Raumname -> Einzelraum-Ansicht
                activeRoomId = roomId;
                importToEditor();
                renderEditorProjectSidebar();
                updateEditorTitle();
            });

            // Rechter Bereich: Drei-Punkte-Menü (EXAKT wie bei Etagen)
            const menuEl = document.createElement("span");
            menuEl.className = "room-menu";
            menuEl.textContent = "⋮";
            menuEl.dataset.roomId = roomId;

            menuEl.addEventListener("click", (ev) => {
                ev.stopPropagation();
                openRoomMenu(roomId, ev);
            });

            roomDiv.appendChild(nameEl);
            roomDiv.appendChild(menuEl);

            roomList.appendChild(roomDiv);
        });

        group.appendChild(floorHeader);
        group.appendChild(roomList);
        container.appendChild(group);
    });

    // Sortiermodus: Griffe an Etagen und Räumen anbringen (siehe "Reihenfolge ändern" ganz unten in dieser Datei)
    try { if (typeof window.__sidebarAfterRender === "function") window.__sidebarAfterRender(container); } catch (err) { console.warn("[Sidebar]", err); }
}




function openFloorMenu(floorId, clickEvent) {
    const menu = document.getElementById("context-menu");
    if (!menu) return;

    // Menüinhalt erzeugen
    menu.innerHTML = `
        <div class="context-menu-item" data-action="rename">Etage umbenennen</div>
        <div class="context-menu-item" data-action="add-room">Raum hinzufügen</div>
        <div class="context-menu-item" data-action="duplicate">Etage duplizieren</div>
        <div class="context-menu-separator"></div>
        <div class="context-menu-item" data-action="delete" style="color:#ff6666;">Etage löschen</div>
    `;

    // ⭐ Position SOFORT beim Klick setzen (kein Hüpfen mehr)
    menu.style.left = (clickEvent.pageX + 4) + "px";
    menu.style.top = (clickEvent.pageY + 4) + "px";

    // Menü anzeigen
    menu.classList.remove("hidden");
    menu.classList.add("visible");

    // Klick-Handler für Menüeinträge
    menu.querySelectorAll(".context-menu-item").forEach(item => {
        item.addEventListener("click", () => {
            const action = item.dataset.action;
            handleFloorMenuAction(floorId, action);
            closeContextMenu();
        });
    });
}


function closeContextMenu() {
    const menu = document.getElementById("context-menu");
    if (!menu) return;

    menu.classList.add("hidden");
    menu.classList.remove("visible");
}

document.addEventListener("click", (ev) => {
    const menu = document.getElementById("context-menu");
    if (!menu) return;

    if (!ev.target.closest("#context-menu")) {
        closeContextMenu();
    }
});


function handleFloorMenuAction(floorId, action) {
    switch (action) {
        case "rename":
            startFloorRename(floorId);
            break;

        case "add-room":
            addRoomToFloor(floorId);
            break;

        case "duplicate":
            duplicateFloor(floorId);
            break;

        case "delete":
            deleteFloor(floorId);
            break;
    }
}

function startFloorRename(floorId) {
    const container = document.getElementById("editor-location-list");
    if (!container) return;

    const group = [...container.querySelectorAll(".floor-group")]
        .find(g => g.querySelector(".floor-name")?.textContent === project.floors[floorId].name);

    if (!group) return;

    const nameEl = group.querySelector(".floor-name");
    if (!nameEl) return;

    const oldName = project.floors[floorId].name;

    const input = document.createElement("input");
    input.type = "text";
    input.value = oldName;
    input.className = "floor-rename-input";

    nameEl.replaceWith(input);
    input.focus();
    input.select();

    input.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
            ev.preventDefault();
            finishFloorRename(floorId, input.value.trim());
        }
        if (ev.key === "Escape") {
            ev.preventDefault();
            finishFloorRename(floorId, oldName);
        }
    });

    input.addEventListener("blur", () => {
        finishFloorRename(floorId, input.value.trim());
    });
}

function finishFloorRename(floorId, newName) {
    if (!newName) {
        renderEditorProjectSidebar();
        return;
    }

    project.floors[floorId].name = newName;

    // Titelbar aktualisieren
    updateEditorTitle();

    // Sidebar neu rendern
    renderEditorProjectSidebar();

    // Projekt speichern
    if (typeof saveProject === "function") {
        saveProject();
    }
}

function addRoomToFloor(floorId) {
    floorId = String(floorId);

    const floor = project.floors[floorId];
    if (!floor) return;

    // Neue Room-ID
    const newRoomId = createId("room");

    // Standard-Raum erzeugen
    project.rooms[newRoomId] = {
        id: newRoomId,
        name: "Neuer Raum",
        floorId: floorId,
        points: [
            { x: 100, y: 100 },
            { x: 300, y: 100 },
            { x: 300, y: 300 },
            { x: 100, y: 300 }
        ],
        doors: [],
        windows: [],
        isClosed: false
    };

    // Raum der Etage hinzufügen
    floor.rooms.push(newRoomId);

    // Aktiven Raum setzen
    activeFloorId = floorId;
    activeRoomId = newRoomId;

    // Editor laden
    importToEditor();

    // UI aktualisieren
    renderEditorProjectSidebar();
    updateEditorTitle();
    saveProject();
}



function duplicateFloor(floorId) {
    const oldFloor = project.floors[floorId];
    if (!oldFloor) return;

    const newFloorId = createId("floor");

    project.floors[newFloorId] = {
        id: newFloorId,
        name: oldFloor.name + " (Kopie)",
        rooms: []
    };

    const __roomIdMap = {};   // alte -> neue Raum-ID (für Türverbindungen)
    oldFloor.rooms.forEach(oldRoomId => {
        const oldRoom = project.rooms[oldRoomId];
        if (!oldRoom) return;

        const newRoomId = createId("room");
        __roomIdMap[oldRoomId] = newRoomId;

        project.rooms[newRoomId] = {
            id: newRoomId,
            name: oldRoom.name + " (Kopie)",
            floorId: newFloorId,
            points: oldRoom.points.map(p => ({ x: p.x, y: p.y })),
            isClosed: oldRoom.isClosed,
            doors: [],
            windows: []
        };

        // Türen/Fenster liegen eingebettet im Raum (früher wurden sie hier nicht kopiert)
        resolveRoomEntries(oldRoom.doors, project.doors).forEach(oldDoor => {
            project.rooms[newRoomId].doors.push({
                ...structuredClone(oldDoor),
                id: createId("door"),
                design: oldDoor.design ? structuredClone(oldDoor.design) : undefined
            });
        });

        resolveRoomEntries(oldRoom.windows, project.windows).forEach(oldWin => {
            project.rooms[newRoomId].windows.push({
                ...structuredClone(oldWin),
                id: createId("window")
            });
        });

        Object.assign(project.rooms[newRoomId], cloneRoomObjects(oldRoom, newRoomId));

        project.floors[newFloorId].rooms.push(newRoomId);
    });

    // Türverbindungen der Kopie auf die neuen Raum-IDs umstellen
    project.floors[newFloorId].rooms.forEach(rid => remapDoorLinks(project.rooms[rid], __roomIdMap, project.doors));

    activeFloorId = newFloorId;

    const firstRoomId = project.floors[newFloorId].rooms[0];
    activeRoomId = firstRoomId;

    importToEditor();
    renderEditorProjectSidebar();
    updateEditorTitle();
    saveProject();
}


function deleteFloor(floorId) {
    floorId = String(floorId);

    const floor = project.floors[floorId];
    if (!floor) return;

    if (!confirm("Diese Etage und alle Räume darauf löschen?")) return;

    // 1) Alle Räume dieser Etage löschen
    floor.rooms.forEach(roomId => {
        const room = project.rooms[roomId];
        if (!room) return;

        // Türen löschen
        if (project.doors) (room.doors || []).forEach(doorId => {
            delete project.doors[doorId];
        });

        // Fenster löschen
        if (project.windows) (room.windows || []).forEach(winId => {
            delete project.windows[winId];
        });

        // Raum löschen
        delete project.rooms[roomId];
    });

    // 2) Etage löschen
    delete project.floors[floorId];

    // 3) Neue aktive Etage bestimmen
    const remainingFloors = Object.values(project.floors);

    if (remainingFloors.length === 0) {
        activeFloorId = null;
        activeRoomId = null;

        RoomDesigner.clearCanvas();
        updateEditorTitle();
        renderEditorProjectSidebar();
        saveProject();
        return;
    }

    // 4) Erste verbleibende Etage aktivieren
    const newFloor = remainingFloors[0];
    activeFloorId = newFloor.id;

    // 5) Ersten Raum der neuen Etage aktivieren
    if (newFloor.rooms.length > 0) {
        activeRoomId = newFloor.rooms[0];
        importToEditor();
    } else {
        activeRoomId = null;
        RoomDesigner.clearCanvas();
    }

    // 6) UI aktualisieren
    renderEditorProjectSidebar();
    updateEditorTitle();
    saveProject();
}

function openRoomMenu(roomId, clickEvent) {
    const menu = document.getElementById("context-menu");
    if (!menu) return;

    menu.innerHTML = `
        <div class="context-menu-item" data-action="rename">Raum umbenennen</div>
        <div class="context-menu-item" data-action="duplicate">Raum duplizieren</div>
        <div class="context-menu-item" data-action="move">Raum verschieben</div>
        <div class="context-menu-separator"></div>
        <div class="context-menu-item" data-action="delete" style="color:#ff6666;">Raum löschen</div>
    `;

    menu.style.left = (clickEvent.pageX + 4) + "px";
    menu.style.top = (clickEvent.pageY + 4) + "px";

    menu.classList.remove("hidden");
    menu.classList.add("visible");

    menu.querySelectorAll(".context-menu-item").forEach(item => {
        item.addEventListener("click", () => {
            const action = item.dataset.action;
            handleRoomMenuAction(roomId, action);
            closeContextMenu();
        });
    });
}

function handleRoomMenuAction(roomId, action) {
    switch (action) {
        case "rename":
            startRoomRename(roomId);
            break;

        case "duplicate":
            duplicateRoom(roomId);
            break;

        case "move":
            moveRoom(roomId);
            break;

        case "delete":
            deleteRoom(roomId);
            break;
    }
}

function startRoomRename(roomId) {
    const container = document.getElementById("editor-location-list");
    if (!container) return;

    const room = project.rooms[roomId];
    if (!room) return;

    // Raum-Element in der Sidebar finden
    const entry = [...container.querySelectorAll(".room-entry")]
        .find(e => e.querySelector(".room-name")?.textContent === room.name);

    if (!entry) return;

    const nameEl = entry.querySelector(".room-name");
    if (!nameEl) return;

    const oldName = room.name;

    // Input erzeugen
    const input = document.createElement("input");
    input.type = "text";
    input.value = oldName;
    input.className = "room-rename-input";

    nameEl.replaceWith(input);
    input.focus();
    input.select();

    input.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
            ev.preventDefault();
            finishRoomRename(roomId, input.value.trim());
        }
        if (ev.key === "Escape") {
            ev.preventDefault();
            finishRoomRename(roomId, oldName);
        }
    });

    input.addEventListener("blur", () => {
        finishRoomRename(roomId, input.value.trim());
    });
}
function finishRoomRename(roomId, newName) {
    if (!newName) {
        renderEditorProjectSidebar();
        return;
    }

    project.rooms[roomId].name = newName;

    updateEditorTitle();
    renderEditorProjectSidebar();

    if (typeof saveProject === "function") {
        saveProject();
    }
}


function deleteRoom(roomId) {
    const room = project.rooms[roomId];
    if (!room) return;

    if (!confirm("Diesen Raum und alle Objekte darin löschen?")) return;

    // Türen anderer Räume, die mit diesem Raum verbunden waren, lösen
    RoomDesigner.unlinkDoorsToRoom(roomId);

    // Türen und Fenster einfach verwerfen (sie liegen im Raum selbst)
    room.doors = [];
    room.windows = [];

    // Raum aus Etage entfernen
    const floor = project.floors[room.floorId];
    if (floor) {
        floor.rooms = floor.rooms.filter(id => id !== roomId);
    }

    // Raum löschen
    delete project.rooms[roomId];

    // Aktiven Raum korrigieren
    if (activeRoomId === roomId) {
        if (floor && floor.rooms.length > 0) {
            activeRoomId = floor.rooms[0];
            importToEditor();
        } else {
            activeRoomId = null;
            RoomDesigner.clearCanvas();
        }
    }

    renderEditorProjectSidebar();
    updateEditorTitle();
    saveProject();
}

function duplicateRoom(roomId) {
    const room = project.rooms[roomId];
    if (!room) return;

    const newId = createId("room");

    const newRoom = {
        id: newId,
        name: room.name + " (Kopie)",
        floorId: room.floorId,
        points: room.points.map(p => ({ x: p.x, y: p.y })),
        isClosed: room.isClosed,
        windows: resolveRoomEntries(room.windows, project.windows).map(w => ({
            ...structuredClone(w),
            id: createId("window")
        })),
        // Eine kopierte Tür darf nicht zum zweiten Partner einer bestehenden Verbindung werden
        doors: resolveRoomEntries(room.doors, project.doors).map(d => ({
            ...structuredClone(d),
            id: createId("door"),
            connectsToRoom: null,
            primaryRoomId: null,
            design: d.design ? structuredClone(d.design) : undefined
        })),
        ...cloneRoomObjects(room, newId)
    };

    project.rooms[newId] = newRoom;

    project.floors[room.floorId].rooms.push(newId);

    activeRoomId = newId;
    importToEditor();

    renderEditorProjectSidebar();
    updateEditorTitle();
    saveProject();
}



function moveRoom(roomId) {
    const room = project.rooms[roomId];
    if (!room) return;

    const popup = document.getElementById("move-room-popup");
    const list = document.getElementById("move-room-floor-list");

    // Titel aktualisieren → Raumname anzeigen
    const title = popup.querySelector("h2");
    if (title) {
        title.textContent = `${room.name} verschieben: `;
    }

    list.innerHTML = "";

    Object.values(project.floors).forEach(floor => {
        const btn = document.createElement("button");
        btn.textContent = floor.name;

        // Aktuelle Etage → deaktivieren
        if (floor.id === room.floorId) {
            btn.classList.add("disabled-floor");
            btn.disabled = true;
        } else {
            btn.onclick = () => {
                applyRoomMove(roomId, floor.id);
                closeMoveRoomPopup();
            };
        }

        list.appendChild(btn);
    });

    popup.classList.remove("hidden");
}



function applyRoomMove(roomId, newFloorId) {
    const room = project.rooms[roomId];
    if (!room) return;

    // Türverbindungen gelten nur innerhalb einer Etage
    RoomDesigner.unlinkAllDoorLinksOf(roomId);

    const oldFloor = project.floors[room.floorId];

    // aus alter Etage entfernen
    oldFloor.rooms = oldFloor.rooms.filter(id => id !== roomId);

    // in neue Etage einfügen
    project.floors[newFloorId].rooms.push(roomId);

    // Raum aktualisieren
    room.floorId = newFloorId;

    // aktive IDs setzen
    activeFloorId = newFloorId;
    activeRoomId = roomId;

    // Editor aktualisieren
    importToEditor();
    renderEditorProjectSidebar();
    updateEditorTitle();
    saveProject();
}
function closeMoveRoomPopup() {
    const popup = document.getElementById("move-room-popup");
    if (popup) {
        popup.classList.add("hidden");
    }
}


function renderLeftSidebar() {
    const sidebar = document.getElementById("left-sidebar");
    if (!sidebar) return;

    sidebar.innerHTML = "";

    const floors = Object.values(project.floors);

    floors.forEach(floor => {
        const floorDiv = document.createElement("div");
        floorDiv.className = "sidebar-floor";
        floorDiv.textContent = floor.name;
        sidebar.appendChild(floorDiv);

        floor.rooms.forEach(roomId => {
            const room = project.rooms[roomId];
            if (!room) return;

            const roomDiv = document.createElement("div");
            roomDiv.className = "sidebar-room";
            roomDiv.textContent = room.name;

            roomDiv.addEventListener("click", () => {
                activeRoomId = roomId;
                importToEditor();
            });

            sidebar.appendChild(roomDiv);
        });
    });
}

function normalizeProjectIds() {

    if (!project || typeof project !== "object") return;
    if (!project.floors || !project.rooms) return;
    if (typeof project.floors !== "object" || typeof project.rooms !== "object") return;

    const newFloors = {};
    Object.values(project.floors).forEach(floor => {
        if (!floor) return;

        const newId = String(floor.id);
        floor.id = newId;
        newFloors[newId] = floor;

        if (!Array.isArray(floor.rooms)) floor.rooms = [];
        floor.rooms = floor.rooms.map(rid => String(rid));
    });
    project.floors = newFloors;

    const newRooms = {};
    Object.values(project.rooms).forEach(room => {
        if (!room) return;

        const newId = String(room.id);
        room.id = newId;
        room.floorId = String(room.floorId);
        newRooms[newId] = room;

        if (!Array.isArray(room.doors)) room.doors = [];
        if (!Array.isArray(room.windows)) room.windows = [];

        room.doors = room.doors.map(d => {
            if (typeof d === "string") return String(d);
            if (d && typeof d === "object") {
                if (!d.id) d.id = createId("door");
                ensureDoorDesignStructure(d);
                return d;
            }
            return d;
        });

        room.windows = room.windows.map(w => {
            if (typeof w === "string") return String(w);
            if (w && typeof w === "object") {
                if (!w.id) w.id = createId("window");
                return w;
            }
            return w;
        });
    });
    project.rooms = newRooms;

    if (project.doors) {
        const newDoors = {};
        Object.values(project.doors).forEach(door => {
            if (!door) return;
            const newId = String(door.id);
            door.id = newId;
            // Nur fehlende Felder ergänzen, NICHT überschreiben
            ensureDoorDesignStructure(door, { preserveExisting: true });
            newDoors[newId] = door;
        });
        project.doors = newDoors;
    }

    if (project.windows) {
        const newWindows = {};
        Object.values(project.windows).forEach(win => {
            if (!win) return;
            const newId = String(win.id);
            win.id = newId;
            newWindows[newId] = win;
        });
        project.windows = newWindows;
    }

    if (activeFloorId != null) activeFloorId = String(activeFloorId);
    if (activeRoomId != null) activeRoomId = String(activeRoomId);

    console.warn("Projekt-IDs wurden normalisiert.");
}





// ------------------------------------------------------------
// Auswahl der SmartHome-Ansicht → Editor
// Liest Projekt, Etage und Einzelraum aus SmartHomeView. Die Ansicht arbeitet mit den gespeicherten Projektdaten des
// Editors; Räume werden daher über ihre Projekt-ID zugeordnet (Fallback: Raumname innerhalb der Etage).
// ------------------------------------------------------------
function readViewSelectionForEditor() {
    const V = window.SmartHomeView;
    if (!V) return null;
    const str = v => (v === null || v === undefined || v === "") ? null : String(typeof v === "object" ? (v.id ?? "") : v) || null;
    const sel = { projectId: str(V.projectId), roomId: str(V.activeRoom), roomName: null, floorId: null, floorRoomIds: [] };
    for (const c of [V.activeFloor, V.activeFloorId, V.floorId, V.currentFloor]) {
        const f = str(c);
        if (f) { sel.floorId = f; break; }
    }
    try {
        const rooms = typeof V._floorRooms === "function" ? (V._floorRooms() || []) : [];
        sel.floorRoomIds = rooms.map(r => r && r.id).filter(id => id !== null && id !== undefined).map(String);
        if (sel.roomId) {
            const r = rooms.find(x => x && String(x.id) === sel.roomId) || (V.model && V.model.byRoom && V.model.byRoom[sel.roomId]);
            if (r && r.name) sel.roomName = String(r.name);
        }
    } catch (err) { console.warn("[Editor öffnen] Auswahl der Ansicht", err); }
    return sel;
}

function applyViewSelectionToEditor(sel) {
    if (!sel || !project || !project.rooms || !project.floors) return null;
    const findKey = (obj, id) => id == null ? null : (Object.keys(obj).find(k => String(k) === String(id) || String(obj[k]?.id) === String(id)) ?? null);

    // Etage der Ansicht (direkt oder über die dort gezeigten Räume)
    let floorKey = findKey(project.floors, sel.floorId);
    if (floorKey == null) {
        for (const rid of sel.floorRoomIds) {
            const rk = findKey(project.rooms, rid);
            const fk = rk != null ? findKey(project.floors, project.rooms[rk].floorId) : null;
            if (fk != null) { floorKey = fk; break; }
        }
    }

    // Einzelraum der Ansicht
    let roomKey = findKey(project.rooms, sel.roomId);
    if (roomKey == null && sel.roomName) {
        roomKey = Object.keys(project.rooms).find(k => {
            const r = project.rooms[k];
            return r && r.name === sel.roomName && (floorKey == null || String(r.floorId) === String(project.floors[floorKey]?.id ?? floorKey));
        }) ?? null;
    }

    if (roomKey != null) {
        activeRoomId = roomKey;
        activeFloorId = project.rooms[roomKey].floorId;
        return { mode: "room", roomId: roomKey, floorId: activeFloorId };
    }
    if (floorKey != null) {
        const floor = project.floors[floorKey];
        activeFloorId = floor?.id ?? floorKey;
        const rooms = Array.isArray(floor?.rooms) ? floor.rooms.filter(r => project.rooms[r]) : [];
        activeRoomId = rooms.length ? rooms[0] : null;
        return { mode: "floor", floorId: activeFloorId };
    }
    return null;
}



window.addEventListener("DOMContentLoaded", () => {
    const openBtn = document.getElementById("btnOpenEditor");
    if (!openBtn) return;

    openBtn.addEventListener("click", () => {

        document.body.classList.add("editor-mode");

        const root = document.getElementById("smarthome-root");
        const header = document.getElementById("sh-group-header");
        const minimap = document.getElementById("smarthome-minimap");
        const floorList = document.getElementById("sh-floor-list");

        if (root) root.style.display = "none";
        if (header) header.style.display = "none";
        if (minimap) minimap.style.display = "none";
        if (floorList) floorList.style.display = "none";

        const layout = document.getElementById("editor-layout");
        if (layout) layout.style.display = "block";

        const canvas = document.getElementById("roomdesigner");
        if (canvas) canvas.style.display = "block";

        const titlebar = document.getElementById("editor-titlebar");
        if (titlebar) titlebar.style.display = "flex";

        const sidebar = document.getElementById("editor-sidebar");
        if (sidebar) sidebar.style.display = "flex";

        // ⭐ Auswahl der SmartHome-Ansicht merken (Projekt, Etage, Raum), bevor der Editor etwas verändert
        const viewSel = readViewSelectionForEditor();

        // ⭐ Editor initialisieren
        RoomDesigner.init();

        // ⭐ Sicherstellen, dass mindestens EIN Projekt existiert
        let projects = getAllProjects();
        let loaded = false;

        if (projects.length > 0) {
            // Zuerst das Projekt, das die Ansicht gerade zeigt
            if (viewSel && viewSel.projectId && localStorage.getItem("project_" + viewSel.projectId) && loadProject(viewSel.projectId)) {
                loaded = true;
            }
            // Versuche last_project zu laden
            const last = localStorage.getItem("last_project");
            if (!loaded && last && loadProject(last)) {
                loaded = true;
            } else if (!loaded) {
                // Fallback: erstes Projekt laden
                if (loadProject(projects[0])) {
                    loaded = true;
                }
            }
        }

        // ⭐ Wenn KEIN Projekt geladen werden konnte → neues Projekt erzeugen
        if (!loaded) {
            console.warn("⚠️ Kein Projekt gefunden – erstelle neues Projekt.");
            createNewProject();
            loadProject(project.meta.id);
        }

        // ⭐ Auswahl der Ansicht übernehmen: Einzelraum → Raum, sonst die gezeigte Etage als Etagenansicht
        const selTarget = applyViewSelectionToEditor(viewSel);
        if (selTarget && selTarget.mode === "room" && RoomDesigner.floorMode && typeof RoomDesigner.exitFloorView === "function") {
            RoomDesigner.exitFloorView({ silent: true });
        }
        RoomDesigner._fitKey = null;   // beim Öffnen immer maximal einpassen

        // ⭐ Jetzt erst importieren (vorher wäre project leer!)
        importToEditor();

        if (selTarget && selTarget.mode === "floor" && typeof RoomDesigner.enterFloorView === "function") {
            RoomDesigner.enterFloorView(selTarget.floorId);
        }

        // ⭐ Titel aktualisieren
        updateEditorTitle();

        // ⭐ Sidebar aufbauen
        renderEditorProjectSidebar();

        // ⭐ Editor-Funktionen aktivieren
        enableRoomNameEditing();
        enableFloorNameEditing();
        enableProjectNameEditing();
        attachFloorCrumbMenu();
        
        // ⭐ Move-Room Cancel Button aktivieren
        const cancelBtn = document.getElementById("move-room-cancel-btn");
        if (cancelBtn) {
            cancelBtn.onclick = closeMoveRoomPopup;
        }

    });
});



// ===============================
// Editor schließen
// ===============================
document.getElementById("editor-close-btn")?.addEventListener("click", () => {

    // Editor-Modus deaktivieren (WICHTIG!)
    document.body.classList.remove("editor-mode");

    // Editor-Layout komplett ausblenden
    const layout = document.getElementById("editor-layout");
    if (layout) layout.style.display = "none";

    // Titelbar ausblenden
    const titlebar = document.getElementById("editor-titlebar");
    if (titlebar) titlebar.style.display = "none";

    // Rechte Sidebar ausblenden
    const sidebar = document.getElementById("editor-sidebar");
    if (sidebar) sidebar.style.display = "none";

    // Editor-Canvas ausblenden
    const canvas = document.getElementById("roomdesigner");
    if (canvas) canvas.style.display = "none";

    // Editor-spezifische Buttons ausblenden
    const doorBtn = document.getElementById("btnDoorMode");
    const winBtn = document.getElementById("btnWindowMode");
    if (doorBtn) doorBtn.style.display = "none";
    if (winBtn) winBtn.style.display = "none";

    // SmartHome-UI wieder einblenden
    const root = document.getElementById("smarthome-root");
    const header = document.getElementById("sh-group-header");
    const minimap = document.getElementById("smarthome-minimap");
    const floorList = document.getElementById("sh-floor-list");

    if (root) root.style.display = "block";
    if (header) header.style.display = "flex";
    if (minimap) minimap.style.display = "block";
    if (floorList) floorList.style.display = "block";
});


    
    // ===============================
    // Sidebar Tabs umschalten
    // ===============================
    document.querySelectorAll("#editor-sidebar-tabs button").forEach(btn => {
        btn.addEventListener("click", () => {
    
            // Aktiven Tab markieren
            document.querySelectorAll("#editor-sidebar-tabs button")
                .forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
    
            const target = btn.getAttribute("data-tab");
    
            // Panels umschalten
            document.querySelectorAll(".sidebar-panel").forEach(panel => {
                if (panel.getAttribute("data-panel") === target) {
                    panel.style.display = "block";
                } else {
                    panel.style.display = "none";
                }
            });
        });
    });

// ------------------------------------------------------------
// ⭐ Dachluke separat behandeln (NICHT als Tür!)
// ------------------------------------------------------------
document.querySelectorAll(".item[data-type='dachluke']").forEach(item => {
    item.addEventListener("click", () => {

        // aktive Markierung setzen
        document.querySelectorAll(".item").forEach(i => i.classList.remove("active"));
        item.classList.add("active");

        // Dachluke aktivieren
        RoomDesigner.setTool("dachluke");
    });
});




    // ===============================
    // Tools aus der Sidebar aktivieren
    // ===============================
document.querySelectorAll(".tool-button").forEach(btn => {
    btn.addEventListener("click", () => {

        console.log("Sidebar-Klick → DesignerMode:", RoomDesigner.isDesignerMode);

        const tool = btn.getAttribute("data-tool");
        const subtype = btn.getAttribute("data-subtype") || null;

        // Designer-Modus → Auswahl, KEIN setTool()
        if (RoomDesigner.isDesignerMode) {

            const item = RoomDesigner.getSidebarItem(tool, subtype);
            console.log("Sidebar-Item für Designer:", item);

            if (item) {
                RoomDesigner.onSidebarSelect(item);
            }

            return; // WICHTIG: Platzierungslogik NICHT ausführen
        }

        // Normaler Modus → Platzierung
        document.querySelectorAll(".tool-button")
            .forEach(b => b.classList.remove("active"));
        btn.classList.add("active");

        if (RoomDesigner && typeof RoomDesigner.setTool === "function") {
            RoomDesigner.setTool(tool, subtype);
        }
    });
});



// ============================================================================
// Raumobjekte, Fenster, Etagenansicht, Türverbindungen: Methoden des RoomDesigner
// ============================================================================
Object.assign(RoomDesigner, {

    // Trefferflächen wachsen beim Herauszoomen (unter Zoom 1), darüber bleiben sie unverändert
    _hitScale() {
        return Math.max(1, 1 / (this.zoom || 1));
    },

    getRoomObjectList(hitType) {
        const name = ROOM_OBJECT_CATEGORIES[hitType]?.list;
        if (!name) return [];
        if (!Array.isArray(this[name])) this[name] = [];
        return this[name];
    },

    clearRoomObjects() {
        ROOM_OBJECT_LIST_NAMES.forEach(name => { this[name] = []; });
        this.draggingObject = null;
    },

    // Raumdaten -> Editor (wird nach dem Laden von Punkten, Türen und Fenstern aufgerufen)
    loadRoomObjects(room) {
        ROOM_OBJECT_DRAW_ORDER.forEach(hit => {
            const cat = ROOM_OBJECT_CATEGORIES[hit];
            const src = Array.isArray(room?.[cat.list]) ? room[cat.list] : [];
            this[cat.list] = src
                .filter(o => o && typeof o === "object")
                .map(o => {
                    const c = JSON.parse(JSON.stringify(o));
                    c.x = Number.isFinite(+c.x) ? +c.x : 0;
                    c.y = Number.isFinite(+c.y) ? +c.y : 0;
                    if (!c.id) c.id = createId(cat.idPrefix);
                    return c;
                });
        });
        this.draggingObject = null;
        this.captureDoorBaseline();   // Ausgangszustand der Türen merken (Änderungen werden an die Gegenseite weitergegeben)
    },

    // Editor -> Raumdaten
    saveRoomObjectsTo(room) {
        ROOM_OBJECT_DRAW_ORDER.forEach(hit => {
            const cat = ROOM_OBJECT_CATEGORIES[hit];
            room[cat.list] = this.getRoomObjectList(hit).map(o => {
                if (!o.id) o.id = createId(cat.idPrefix);
                o.roomId = activeRoomId;
                return JSON.parse(JSON.stringify(o));
            });
        });
    },

    // --- Platzierung ------------------------------------------------------
    beginRoomObjectPlacement(key) {
        const def = ROOM_OBJECT_CATALOG[key];
        if (!def) return;

        this.hideContextMenu();
        this.mode = "objects";
        this.currentObjectKey = key;
        this._placingDoor = false;
        this._placingWindow = false;
        this._pendingContext = null;
        this._pendingNewPoint = null;

        window.hit = null;
        window.placeMode = def.cat;       // "furniture" | "device" | "smart" | "garden"
        window.placeSubtype = def.type;
        updateEditorTitle();
        this.render();
    },

    cancelRoomObjectPlacement() {
        if (this.mode === "objects") this.mode = "points";
        this.currentObjectKey = null;
        window.placeMode = null;
        window.placeSubtype = null;
        document.querySelectorAll(".item.active").forEach(i => i.classList.remove("active"));
        updateEditorTitle();
    },

    // Escape: begonnene Fenster-/Tür-/Dachluken-Platzierung abbrechen (nicht während des zweiten Schritts "Scharnier setzen")
    cancelPlacementModes() {
        if (!["windows", "doors", "dachluke"].includes(this.mode)) return;
        if (this._placingDoor || this._placingDachluke) return;
        this.mode = "points";
        window.placeMode = null;
        window.placeSubtype = null;
        document.querySelectorAll(".item.active").forEach(i => i.classList.remove("active"));
        updateEditorTitle();
        this.render();
    },

    // Alles Flüchtige zurücksetzen, wenn der Editor geschlossen wird (Kontextmenü, Auswahl, Platzierung, Hinweise)
    resetEditorTransient() {
        this._closingByButton = false;
        this.hideContextMenu();
        this._contextJustClosed = false;
        this._pendingContext = null;
        this._pendingNewPoint = null;
        this._pendingRoomSwitch = null;
        this.draggingObject = null;
        this.draggingRoom = null;
        this.isDragging = false;
        this.isPanning = false;
        this.isPanCandidate = false;
        if (typeof closeContextMenu === "function") { try { closeContextMenu(); } catch (err) { /* ignore */ } }
        if (this.mode === "objects") this.cancelRoomObjectPlacement();
        this.cancelPlacementModes();
        window.hit = null;
        const n = document.getElementById("rd-notice");
        if (n) n.style.display = "none";
        if (window.EditorHistory && window.EditorHistory.closeUi) window.EditorHistory.closeUi();   // Rückfrage-Dialog und Hover-Info
    },

    placeRoomObjectAt(wx, wy) {
        const def = ROOM_OBJECT_CATALOG[this.currentObjectKey];
        if (!def || !activeRoomId) {
            this.cancelRoomObjectPlacement();
            return;
        }

        let x = wx, y = wy;
        if (this.snapEnabled) { x = this.snap(x); y = this.snap(y); }

        // Gartenelemente dürfen außerhalb des Hauses stehen, alles andere nur im geschlossenen Raum.
        if (def.cat !== "garden") {
            if (!this.isClosed) {
                alert("Bitte zuerst den Raum schließen, bevor Objekte platziert werden.");
                return;
            }
            if (!this.isPointInsideRoom(x, y)) {
                alert("Objekte müssen innerhalb des Raumes platziert werden.");
                return;
            }
        }

        const obj = createRoomObject(this.currentObjectKey, x, y, activeRoomId);
        const list = this.getRoomObjectList(def.cat);
        list.push(obj);

        this.cancelRoomObjectPlacement();      // wie Türen/Fenster: Platzierung endet nach einem Objekt
        window.hit = { type: def.cat, index: list.length - 1 };

        this.render();
        this.saveRoom(activeRoomId);
        updateEditorTitle();
    },

    // --- Auswahl / Bewegen / Größe -----------------------------------------
    getRoomObjectAt(wx, wy) {
        const scale = this._hitScale();
        for (let k = ROOM_OBJECT_DRAW_ORDER.length - 1; k >= 0; k--) {
            const hit = ROOM_OBJECT_DRAW_ORDER[k];
            const list = this.getRoomObjectList(hit);
            for (let i = list.length - 1; i >= 0; i--) {
                const o = list[i];
                if (!Number.isFinite(o.x) || !Number.isFinite(o.y)) continue;
                const a = -((o.rotation || 0) * Math.PI / 180);
                const dx = wx - o.x, dy = wy - o.y;
                const lx = dx * Math.cos(a) - dy * Math.sin(a);
                const ly = dx * Math.sin(a) + dy * Math.cos(a);
                const hw = Math.max(o.width || 24, 14 * scale) / 2;
                const hh = Math.max(o.height || 24, 14 * scale) / 2;
                if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) return { type: hit, index: i };
            }
        }
        return null;
    },

    moveRoomObjectTo(wx, wy) {
        const d = this.draggingObject;
        if (!d) return;
        const o = this.getRoomObjectList(d.type)[d.index];
        if (!o) return;

        let x = wx + d.offX, y = wy + d.offY;
        if (this.snapEnabled) { x = this.snap(x); y = this.snap(y); }

        // Innerhalb des Raumes bleiben (Garten ausgenommen)
        if (d.type !== "garden" && this.isClosed && !this.isPointInsideRoom(x, y)) return;

        o.x = x;
        o.y = y;
    },

    scaleRoomObject(o, factor) {
        const w = clampRoomObjectSize((o.width || 24) * factor);
        const h = clampRoomObjectSize((o.height || 24) * factor);
        o.width = Math.round(w * 10) / 10;
        o.height = Math.round(h * 10) / 10;
        this.render();
    },

    // --- Name des ausgewählten Elements -------------------------------------------
    // Gemeinsame Darstellung (Möbel, Geräte, Smart-Container, Garten, Türen, Fenster, Dachluken): weißer Text mit dunkler
    // Kontur, bleibt beim Zoomen lesbar. Wird nur für das ausgewählte Element gezeichnet.
    drawSelectionName(ctx, text, x, y) {
        const k = Math.max(0.6, Math.min(1.5, this.zoom || 1));
        ctx.save();
        ctx.font = (12 / k) + "px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.lineWidth = 3 / k;
        ctx.strokeStyle = "rgba(0,0,0,0.78)";
        ctx.fillStyle = "#ffffff";
        ctx.strokeText(text, x, y);
        ctx.fillText(text, x, y);
        ctx.restore();
    },

    // Türen, Fenster und Dachluken: Name (bzw. Typ), Zustand und beim Fenster der Rolladen auf der Raumseite des Elements
    drawSelectedElementLabel() {
        const h = window.hit;
        if (!h || (h.type !== "door" && h.type !== "window") || !this.ctx) return;
        const el = h.type === "door" ? this.doors[h.index] : this.windows[h.index];
        if (!el || !Number.isFinite(el.x) || !Number.isFinite(el.y)) return;

        const base = h.type === "door" ? (DOOR_LABELS[el.type] || el.type || "Tür") : (WINDOW_TYPES[el.type]?.label || "Fenster");
        let text = el.customName || base;
        if (el.type !== "durchgang") text += " · " + (elementIsOpen(el) ? "offen" : "geschlossen");
        if (h.type === "window" && el.hasRolladen) text += " · Rolladen " + rolladenLabel(rolladenPos(el));

        let nx = 0, ny = 1, off = (Number(el.width) || 60) / 2 + 14;          // Dachluke: unterhalb
        if (el.type !== "dachluke") {
            const wl = this.walls[el.wallIndex];
            if (!wl) return;
            const len = Math.hypot(wl.x2 - wl.x1, wl.y2 - wl.y1) || 1;
            nx = -(wl.y2 - wl.y1) / len;
            ny = (wl.x2 - wl.x1) / len;
            if (this.isClosed && this.points.length >= 3 && !this.isPointInsideRoom(el.x + nx * 8, el.y + ny * 8)) { nx = -nx; ny = -ny; }
            off = 26;
        }
        this.drawSelectionName(this.ctx, text, el.x + nx * off, el.y + ny * off);
    },

    // --- Zeichnen: Raumobjekte -------------------------------------------------
    // noSelection = true: Hintergrund-Räume der Etagenansicht (keine Hervorhebung der Auswahl)
    drawRoomObjects(noSelection) {
        const ctx = this.ctx;
        if (!ctx) return;

        const sel = (!noSelection && window.hit && ROOM_OBJECT_HIT_TYPES.has(window.hit.type)) ? window.hit : null;
        const findById = id => {
            for (const hit of ROOM_OBJECT_DRAW_ORDER) {
                const f = this.getRoomObjectList(hit).find(o => o.id === id);
                if (f) return f;
            }
            return null;
        };

        // Leuchtender Schein um eingeschaltete Geräte (Lampen warmgelb, übrige Geräte grün), auf den Raum begrenzt.
        // Die Helligkeit (state.brightness bzw. Live-Wert) skaliert die Stärke.
        const lit = this.getRoomObjectList("device").filter(o => Number.isFinite(o.x) && Number.isFinite(o.y) && deviceIsOn(o));
        if (lit.length) {
            ctx.save();
            if (this.isClosed && this.points.length >= 3) {
                ctx.beginPath();
                this.points.forEach((p, i) => { if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
                ctx.closePath();
                ctx.clip();
            }
            lit.forEach(o => {
                const lamp = String(o.type).indexOf("lampe_") === 0;
                const def = roomObjectDef(o.type);
                const w = o.width || def?.w || 24, h = o.height || def?.h || 24;
                const pad = lamp ? 34 : 24;
                const rx = w / 2 + pad, ry = h / 2 + pad;
                const br = deviceBrightness(o);
                const kk = br === null ? 1 : Math.max(0.2, br / 100);
                const rgb = lamp ? "255,214,102" : "111,227,160";
                ctx.save();
                ctx.translate(o.x, o.y);
                ctx.rotate((o.rotation || 0) * Math.PI / 180);
                ctx.scale(1, ry / rx);
                const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
                g.addColorStop(0, "rgba(" + rgb + "," + (0.6 * kk) + ")");
                g.addColorStop(0.5, "rgba(" + rgb + "," + (0.28 * kk) + ")");
                g.addColorStop(1, "rgba(" + rgb + ",0)");
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(0, 0, rx, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            });
            ctx.restore();
        }

        ROOM_OBJECT_DRAW_ORDER.forEach(hit => {
            this.getRoomObjectList(hit).forEach((o, index) => {
                if (!Number.isFinite(o.x) || !Number.isFinite(o.y)) return;

                const def = roomObjectDef(o.type);
                const w = o.width || def?.w || 24;
                const h = o.height || def?.h || 24;
                const rot = (o.rotation || 0) * Math.PI / 180;
                const selected = !!sel && sel.type === hit && sel.index === index;
                const isLit = hit === "device" && deviceIsOn(o);
                const isLamp = String(o.type).indexOf("lampe_") === 0;

                // Verknüpfung eines Smart-Containers mit einem Raumobjekt
                if (hit === "smart" && o.linkedObjectId) {
                    const target = findById(o.linkedObjectId);
                    if (target) {
                        ctx.save();
                        ctx.setLineDash([4, 4]);
                        ctx.strokeStyle = "rgba(240,198,110,0.9)";
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.moveTo(o.x, o.y);
                        ctx.lineTo(target.x, target.y);
                        ctx.stroke();
                        ctx.restore();
                    }
                }

                // Körper
                ctx.save();
                ctx.translate(o.x, o.y);
                ctx.rotate(rot);
                ctx.beginPath();
                if (def?.shape === "circle") {
                    ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
                } else {
                    const r = Math.min(4, w / 4, h / 4);
                    ctx.moveTo(-w / 2 + r, -h / 2);
                    ctx.arcTo(w / 2, -h / 2, w / 2, h / 2, r);
                    ctx.arcTo(w / 2, h / 2, -w / 2, h / 2, r);
                    ctx.arcTo(-w / 2, h / 2, -w / 2, -h / 2, r);
                    ctx.arcTo(-w / 2, -h / 2, w / 2, -h / 2, r);
                    ctx.closePath();
                }
                ctx.globalAlpha = isLit ? 0.85 : 0.38;
                ctx.fillStyle = isLit ? (isLamp ? "#ffe27a" : "#8ff0b8") : (o.color || def?.color || "#999999");
                ctx.fill();
                ctx.globalAlpha = 1;
                ctx.lineWidth = selected ? 2.5 : 1.5;
                ctx.strokeStyle = selected ? "#66aaff" : "rgba(255,255,255,0.85)";
                if (def?.dashed) ctx.setLineDash([4, 3]);
                ctx.stroke();
                ctx.restore();

                // Symbol (immer aufrecht)
                ctx.save();
                ctx.translate(o.x, o.y);
                const fs = Math.max(10, Math.min(26, Math.min(w, h) * 0.7));
                ctx.font = fs + "px 'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillStyle = "#ffffff";
                ctx.fillText(def?.icon || "❖", 0, 1);
                ctx.restore();

                // Name nur bei Auswahl
                if (selected) this.drawSelectionName(ctx, o.customName || def?.label || o.type || "", o.x, o.y + Math.max(w, h) / 2 + 14);
            });
        });
    },

    // --- Fenster: Anschlagseite / Öffnungsrichtung -------------------------------
    // Standard-Öffnungsrichtung eines neuen Fensters: zum Rauminneren (relativ zum Anschlag "start")
    defaultWindowSide(x, y, wallIndex) {
        const wl = this.walls[wallIndex];
        if (!wl) return 1;
        const len = Math.hypot(wl.x2 - wl.x1, wl.y2 - wl.y1) || 1;
        const px = -(wl.y2 - wl.y1) / len, py = (wl.x2 - wl.x1) / len;
        if (this.isClosed && this.points.length >= 3) {
            if (this.isPointInsideRoom(x + px * 8, y + py * 8)) return 1;
            if (this.isPointInsideRoom(x - px * 8, y - py * 8)) return -1;
        }
        return 1;
    },

    // Wie bei Türen: Klick neben das Fenster. Das nähere Ende wird zum Anschlag (bei Schiebefenstern: Schieberichtung),
    // die angeklickte Wandseite zur Öffnungsrichtung.
    setWindowHingeFromTap(wObj, tapX, tapY, wall) {
        const dx = wall.x2 - wall.x1, dy = wall.y2 - wall.y1;
        const len = Math.hypot(dx, dy);
        if (!len) return;
        const tx = dx / len, ty = dy / len;
        const half = (Number(wObj.width) || 80) / 2;
        const A = { x: wObj.x - tx * half, y: wObj.y - ty * half };
        const B = { x: wObj.x + tx * half, y: wObj.y + ty * half };
        const startNear = Math.hypot(tapX - A.x, tapY - A.y) <= Math.hypot(tapX - B.x, tapY - B.y);
        wObj.hinge = startNear ? "start" : "end";
        const H = startNear ? A : B, O = startNear ? B : A;
        const ex = O.x - H.x, ey = O.y - H.y;
        wObj.side = (ex * (tapY - H.y) - ey * (tapX - H.x)) >= 0 ? 1 : -1;
    },

    // placing = true: direkt nach dem Setzen (Titelzeile: "hinzugefügt – bitte ... definieren"), sonst über das Menü
    beginWindowHingeSetting(index, placing) {
        if (!this.windows[index]) return;
        this.hideContextMenu();
        this.mode = "setWindowHinge";
        this._hingeWindowIndex = index;
        this._pendingContext = null;
        this._pendingNewPoint = null;
        window.placeMode = null;
        window.placeSubtype = null;
        window.hit = { type: "window", index: index, state: placing ? "placingWindowHinge" : "redefiningWindowHinge" };
        updateEditorTitle();
        this.render();
    },

    // Escape: Standard bzw. bisherige Werte behalten
    cancelWindowHingeSetting() {
        if (this.mode !== "setWindowHinge") return;
        const wi = this._hingeWindowIndex;
        this.mode = "points";
        this._hingeWindowIndex = null;
        window.hit = this.windows[wi] ? { type: "window", index: wi } : null;
        updateEditorTitle();
        this.render();
    },

    // Wandabschnitte (als Anteil 0..1 der Wandlänge), die von Fenstern unterbrochen sind. Dachfenster liegen im Dach
    // und unterbrechen die Wand nicht.
    windowWallGaps(wallIndex, wall, len) {
        const gaps = [];
        (this.windows || []).forEach(win => {
            if (win.wallIndex !== wallIndex || win.type === "dachfenster") return;
            const dx = wall.x2 - wall.x1, dy = wall.y2 - wall.y1;
            const t = ((win.x - wall.x1) * dx + (win.y - wall.y1) * dy) / (len * len);
            if (!Number.isFinite(t)) return;
            const half = (Number(win.width) || 80) / 2 / len;
            gaps.push([Math.max(0, t - half), Math.min(1, t + half)]);
        });
        return gaps.sort((a, b) => a[0] - b[0]);
    },

    // --- Zeichnen: Fenster je Typ, Zustand, Anschlag und Öffnungsrichtung ---------
    // Ein Fenster ist eine Lücke in der Wand: Rahmen (zwei Linien in Wandstärke + Abschlüsse) und Glaslinie ersetzen die Wand.
    // Geschlossen = blau (Öffnungsrichtung nur blass angedeutet); offen = orange.
    //   Fenster / Rund: Flügel am Anschlag; Doppelfenster: zwei Flügel mit je einem Viertelkreis; Kippfenster: Kippdreieck;
    //   Schiebefenster: beweglicher Flügel schiebt über den festen (Richtung = hinge, Laufschiene = side); Dachfenster: Klappe
    // Rolladen (außen): offen = blass gestrichelt, geschlossen = durchgehend, halb offen = anteilig durchgehend.
    drawWindowShape(ctx, w, tx, ty) {
        const open = elementIsOpen(w);

        // Normale zum Rauminneren (nur für Standardwerte und Rolladen)
        let nx = -ty, ny = tx;
        if (this.isClosed && this.points.length >= 3 && !this.isPointInsideRoom(w.x + nx * 8, w.y + ny * 8)) {
            nx = -nx; ny = -ny;
        }
        const g = windowOpening(w, tx, ty, { x: nx, y: ny });
        const A = g.A, B = g.B, H = g.H, n = g.n, o = g.o, L = g.L, half = g.half;
        const C = { x: w.x, y: w.y };
        const at = (P, v, d) => ({ x: P.x + v.x * d, y: P.y + v.y * d });

        const COL = open ? "#ffa94d" : "#4aa3ff";
        const seg = (P, Q, lw, color, alpha, dash) => {
            ctx.save();
            ctx.strokeStyle = color || COL;
            ctx.lineWidth = lw;
            ctx.globalAlpha = alpha === undefined ? 1 : alpha;
            if (dash) ctx.setLineDash(dash);
            ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x, Q.y); ctx.stroke();
            ctx.restore();
        };
        const arc = (P, r, from, to, alpha) => {
            const a0 = Math.atan2(from.y, from.x), a1 = Math.atan2(to.y, to.x);
            const dA = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
            ctx.save();
            ctx.strokeStyle = COL; ctx.lineWidth = 1; ctx.globalAlpha = alpha;
            ctx.beginPath(); ctx.arc(P.x, P.y, r, a0, a1, dA < 0); ctx.stroke();
            ctx.restore();
        };
        const dot = P => {
            ctx.save();
            ctx.fillStyle = COL; ctx.globalAlpha = 0.9;
            ctx.beginPath(); ctx.arc(P.x, P.y, 2.6, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        };
        const FAINT = 0.32, DASH = [4, 3];
        const FO = 3.4;                                            // Rahmenlinien: Abstand zur Wandmitte (Wand = 4 px breit)
        const frame = () => {
            const a1 = at(A, g.p, FO), a2 = at(A, g.p, -FO), b1 = at(B, g.p, FO), b2 = at(B, g.p, -FO);
            seg(a1, b1, 1.6); seg(a2, b2, 1.6); seg(a1, a2, 1.6); seg(b1, b2, 1.6);
        };

        ctx.save();
        ctx.lineCap = "butt";

        switch (w.type) {
            case "fenster_doppelt": {
                // zwei Flügel, an den Enden angeschlagen, jeder schwingt als Viertelkreis (Radius = halbe Breite) zur Seite o
                const wing = half;
                const tA = { x: tx, y: ty }, tB = { x: -tx, y: -ty };           // Richtung vom jeweiligen Anschlag zur Mitte
                frame();
                if (open) {
                    seg(A, at(A, o, wing), 2.6);
                    seg(B, at(B, o, wing), 2.6);
                    arc(A, wing, tA, o, 0.5);
                    arc(B, wing, tB, o, 0.5);
                } else {
                    seg(at(A, g.p, 1.1), at(B, g.p, 1.1), 1.2);                    // Doppelverglasung
                    seg(at(A, g.p, -1.1), at(B, g.p, -1.1), 1.2);
                    seg(at(C, g.p, FO), at(C, g.p, -FO), 1.6);                      // Mittelsteg
                    seg(A, at(A, o, wing), 1.2, COL, FAINT, DASH);
                    seg(B, at(B, o, wing), 1.2, COL, FAINT, DASH);
                    arc(A, wing, tA, o, FAINT);
                    arc(B, wing, tB, o, FAINT);
                    dot(A); dot(B);
                }
                break;
            }
            case "fenster_kipp": {
                frame();
                seg(A, B, 1.4);                                                      // Glas
                const apex = at(C, o, open ? 22 : 12);                              // gekippt: Dreieck deutlich größer
                seg(A, apex, open ? 2 : 1.4, COL, open ? 1 : 0.9);
                seg(B, apex, open ? 2 : 1.4, COL, open ? 1 : 0.9);
                break;
            }
            case "fenster_schiebe": {
                // Anschlag (hinge) = Ende, zu dem der bewegliche Flügel schiebt; Laufschiene des beweglichen Flügels = Seite o
                const ov = 0.08 * L;
                const P = s => at(H, n, s);
                const lane = 1.4;
                frame();
                seg(at(P(0), o, -lane), at(P(L / 2 + ov), o, -lane), 2.2);              // fester Flügel (am Anschlag-Ende)
                if (open) {
                    seg(at(P(0), o, lane), at(P(L / 2 + ov), o, lane), 2.2);            // beweglicher Flügel über dem festen
                } else {
                    seg(at(P(L / 2 - ov), o, lane), at(P(L), o, lane), 2.2);            // beweglicher Flügel schließt die freie Hälfte
                    // Pfeil: Schieberichtung (blass)
                    const a0 = at(P(L * 0.78), o, lane + 7), a1 = at(P(L * 0.3), o, lane + 7);
                    seg(a0, a1, 1.2, COL, 0.45);
                    const d = { x: -n.x, y: -n.y };
                    [-1, 1].forEach(sg => {
                        const c = Math.cos(0.5 * sg), s2 = Math.sin(0.5 * sg);
                        seg(a1, { x: a1.x - (d.x * c - d.y * s2) * 5, y: a1.y - (d.x * s2 + d.y * c) * 5 }, 1.2, COL, 0.45);
                    });
                }
                break;
            }
            case "fenster_rund": {
                // Wandenden am Kreis abschließen
                seg(at(A, g.p, FO), at(A, g.p, -FO), 1.6);
                seg(at(B, g.p, FO), at(B, g.p, -FO), 1.6);
                ctx.save();
                ctx.strokeStyle = COL;
                ctx.lineWidth = 3;
                ctx.beginPath(); ctx.arc(C.x, C.y, half, 0, Math.PI * 2); ctx.stroke();
                ctx.lineWidth = 1;
                ctx.globalAlpha = 0.6;
                ctx.beginPath(); ctx.arc(C.x, C.y, Math.max(2, half - 5), 0, Math.PI * 2); ctx.stroke();
                ctx.restore();
                const tip = at(H, o, L);                                                 // Flügel am Anschlag-Ende, Durchmesser
                if (open) seg(H, tip, 2.6);
                else { seg(H, tip, 1.2, COL, FAINT, DASH); dot(H); }
                break;
            }
            case "dachfenster": {
                const dep = 14;
                const P3 = at(B, o, dep), P4 = at(A, o, dep);
                ctx.save();
                ctx.strokeStyle = COL;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(P3.x, P3.y); ctx.lineTo(P4.x, P4.y); ctx.closePath();
                if (open) { ctx.save(); ctx.globalAlpha = 0.28; ctx.fillStyle = COL; ctx.fill(); ctx.restore(); }
                ctx.stroke();
                ctx.lineWidth = 1;
                ctx.globalAlpha = 0.7;
                ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(P3.x, P3.y); ctx.moveTo(B.x, B.y); ctx.lineTo(P4.x, P4.y); ctx.stroke();
                ctx.restore();
                break;
            }
            default: {
                // Drehflügel (Fenster)
                const tip = at(H, o, L);
                frame();
                if (open) {
                    seg(H, tip, 2.8);                                                    // Flügel am Anschlag
                    arc(H, L, n, o, 0.5);
                } else {
                    seg(A, B, 1.4);                                                      // Glas
                    seg(H, tip, 1.2, COL, FAINT, DASH);                                  // Öffnungsrichtung nur angedeutet
                    arc(H, L, n, o, FAINT);
                    dot(H);                                                              // Anschlagseite
                }
            }
        }

        // Rolladen (außen): Schließgrad 0 = komplett offen, 100 = komplett geschlossen, dazwischen halb offen.
        // Beim Schiebefenster immer über die gesamte Länge eines geschlossenen Fensters.
        if (w.hasRolladen) {
            const pos = rolladenPos(w);
            const RC = "#d9a066";
            const R0 = { x: A.x - nx * 8, y: A.y - ny * 8 }, R1 = { x: B.x - nx * 8, y: B.y - ny * 8 };
            if (pos >= 100) {
                seg(R0, R1, 3.2, RC);
            } else if (pos <= 0) {
                seg(R0, R1, 1.4, RC, 0.4, [5, 3]);
            } else {
                const m = { x: R0.x + (R1.x - R0.x) * pos / 100, y: R0.y + (R1.y - R0.y) * pos / 100 };
                seg(R0, m, 3.2, RC);
                seg(m, R1, 1.4, RC, 0.4, [5, 3]);
            }
        }

        ctx.restore();
    },

    // ============================================================================
    // Etagenansicht
    // ============================================================================
    _floorRoomIds() {
        const f = project.floors?.[activeFloorId];
        return Array.isArray(f?.rooms) ? f.rooms.filter(id => project.rooms?.[id]) : [];
    },

    _swapIn(snap) {
        const saved = {};
        FLOOR_SWAP_KEYS.forEach(k => { saved[k] = this[k]; this[k] = snap[k]; });
        return saved;
    },

    _swapOut(saved) {
        FLOOR_SWAP_KEYS.forEach(k => { this[k] = saved[k]; });
    },

    // Kopie eines Raumes samt berechneter Wände (nur zum Zeichnen/Treffen im Hintergrund)
    _buildRoomSnapshot(rid) {
        const room = project.rooms?.[rid];
        if (!room) return null;
        const clone = list => (Array.isArray(list) ? list : []).filter(o => o && typeof o === "object").map(o => JSON.parse(JSON.stringify(o)));
        const snap = {
            id: rid,
            name: room.name || "Raum",
            points: (room.points || []).map(p => ({ x: +p.x, y: +p.y })).filter(p => Number.isFinite(p.x) && Number.isFinite(p.y)),
            isClosed: !!room.isClosed,
            walls: [],
            doors: clone(resolveRoomEntries(room.doors, project.doors)),
            windows: clone(resolveRoomEntries(room.windows, project.windows)),
            furniture: clone(room.furniture),
            devices: clone(room.devices),
            smartContainers: clone(room.smartContainers),
            garden: clone(room.garden)
        };
        const keepCenter = this._roomCenterBeforeMove;
        const saved = this._swapIn(snap);
        try {
            this.updateWalls();
            snap.walls = this.walls;
        } catch (err) {
            console.warn("[Etagenansicht] Raum konnte nicht aufgebaut werden:", rid, err);
            snap.walls = [];
        } finally {
            this._swapOut(saved);
            this._roomCenterBeforeMove = keepCenter;
        }
        return snap;
    },

    _ensureFloorCache() {
        const key = String(activeFloorId) + "|" + String(activeRoomId);
        if (!this._floorCacheDirty && this._floorCacheKey === key) return;
        this._floorCache = {};
        this._floorRoomIds().forEach(rid => {
            if (String(rid) === String(activeRoomId)) return;
            const snap = this._buildRoomSnapshot(rid);
            if (snap) this._floorCache[rid] = snap;
        });
        this._floorCacheKey = key;
        this._floorCacheDirty = false;
    },

    // Verschmolzene Türen: Verbindungen berechnen und festlegen, welche Hälfte nicht gezeichnet wird
    prepareFloorRender() {
        this._hiddenDoors = null;
        this._renderConn = null;
        if (!this.floorMode) return;
        try {
            this._renderConn = buildDoorConnections(activeFloorId, true);
            this._hiddenDoors = this.computeMergedHidden(this._renderConn);
        } catch (err) {
            console.warn("[Etagenansicht] Türverbindungen nicht berechenbar", err);
        }
    },

    // Deckungsgleiche Türen (auch bei Ringschluss) werden nur einmal gezeichnet: sichtbar bleibt die Tür des aktiven
    // Raums, sind beide Räume im Hintergrund, die Tür des Primärraums.
    computeMergedHidden(conn) {
        const set = new Set();
        const act = String(activeRoomId);
        conn.pairs.forEach(p => {
            if (Math.hypot(p.dP.x - p.dS.x, p.dP.y - p.dS.y) >= LINK_EPS) return;
            const show = p.rooms.includes(act) ? act : p.P;
            const hide = p.rooms.find(r => r !== show);
            const hd = p.doors[hide];
            if (hd && hd.id) set.add(hide + "|" + hd.id);
        });
        return set;
    },

    // Hintergrund-Räume (alle anderen Räume der Etage) mit den normalen Zeichenfunktionen zeichnen.
    // EBENENWEISE über alle Hintergrund-Räume: erst alle Böden, dann alle Wände, Fenster, Türen und Objekte.
    // So liegen Türen und Schwellen immer über sämtlichen Wänden. Zeichnete man Raum für Raum, deckte die halbtransparente
    // Wand eines später gezeichneten Nachbarraums die Schwelle einer verschmolzenen Tür (z. B. Durchgang) fast vollständig zu:
    // sichtbar ist von einer verbundenen Tür nur die Hälfte des Primärraums (der in der Etage zuerst steht), und der wird zuerst gezeichnet.
    drawFloorContext() {
        if (!this.floorMode || !this.ctx) return;
        this._ensureFloorCache();
        const ctx = this.ctx;
        const z = this.zoom || 1;
        const moving = new Set(((this.draggingRoom ? this.draggingRoom.cluster : this._hoverCluster) || []).map(String));
        const rooms = [];
        for (const rid of this._floorRoomIds()) {
            const snap = this._floorCache[rid];
            if (snap) rooms.push({ rid: String(rid), snap: snap });
        }
        // Ruft fn für jeden Hintergrund-Raum mit dessen Daten auf (Daten tauschen, Raum merken, halbtransparent zeichnen)
        const each = fn => {
            for (const r of rooms) {
                const saved = this._swapIn(r.snap);
                this._drawRoomId = r.rid;
                ctx.save();
                ctx.globalAlpha = 0.55;
                try {
                    fn(r);
                } catch (err) {
                    console.warn("[Etagenansicht] Zeichnen fehlgeschlagen:", r.rid, err);
                } finally {
                    ctx.restore();
                    this._swapOut(saved);
                }
            }
        };
        each(() => this.drawFloor());
        each(() => this.drawWalls());
        each(() => this.drawWindows());
        each(() => this.drawDoors());
        each(() => this.drawRoomObjects(true));
        // Räume, die mit dem berührten/gezogenen Anker mitwandern, hervorheben (zuoberst)
        if (moving.size) {
            each(r => {
                if (!moving.has(r.rid) || this.points.length < 3) return;
                ctx.globalAlpha = 1;
                ctx.setLineDash([8 / z, 5 / z]);
                ctx.strokeStyle = "#66aaff";
                ctx.lineWidth = 3 / z;
                ctx.beginPath();
                this.points.forEach((p, i) => { if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
                ctx.closePath();
                ctx.stroke();
            });
        }
        this._drawRoomId = String(activeRoomId);
    },

    _floorAnchorList() {
        const out = [];
        this._ensureFloorCache();
        this._floorRoomIds().forEach(rid => {
            const active = String(rid) === String(activeRoomId);
            const pts = active ? this.points : this._floorCache[rid]?.points;
            const pos = roomAnchorPoint(pts);
            if (!pos) return;
            out.push({ id: rid, x: pos.x, y: pos.y, name: project.rooms[rid]?.name || "Raum", active });
        });
        return out;
    },

    // Anker (zum Verschieben ganzer Räume) und Raumnamen
    drawFloorAnchors() {
        if (!this.floorMode || !this.ctx) return;
        const ctx = this.ctx, z = this.zoom || 1;
        const r = 14 / z;
        for (const a of this._floorAnchorList()) {
            const color = a.active ? "#66aaff" : "#ffb86c";
            ctx.save();
            ctx.beginPath();
            ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(15,15,15,0.88)";
            ctx.fill();
            ctx.lineWidth = (a.active ? 2.5 : 1.5) / z;
            ctx.strokeStyle = color;
            ctx.stroke();
            drawAnchorIcon(ctx, a.x, a.y, r * 1.3, color);

            ctx.font = (12 / z) + "px Arial";
            ctx.textAlign = "center";
            ctx.textBaseline = "alphabetic";
            ctx.lineWidth = 3 / z;
            ctx.strokeStyle = "rgba(0,0,0,0.75)";
            ctx.fillStyle = "#ffffff";
            ctx.strokeText(a.name, a.x, a.y + r + 14 / z);
            ctx.fillText(a.name, a.x, a.y + r + 14 / z);
            ctx.restore();
        }
    },

    // 3D-Ansicht: Körper (Objekt, Tür, Fenster) unter dem Zeiger – nutzt die Trefferflächen von smarthome.3d.js (ab 3.7).
    // In 2D (oder ohne 3D-Modul) null. Benötigt die echte Zeigerposition (pageX/pageY bleiben in 3D unverändert).
    _t3dElementAt(e) {
        try {
            const T = window.Smarthome3D, P = T && T._debug && T._debug.picks && T._debug.picks.editor;
            if (!P || !P.length || !e || typeof e.pageX !== "number" || !this.canvas) return null;
            const cv = this.canvas, r = cv.getBoundingClientRect();
            const x = (e.pageX - (window.scrollX || 0) - r.left) * cv.width / (r.width || 1);
            const y = (e.pageY - (window.scrollY || 0) - r.top) * cv.height / (r.height || 1);
            let best = null;
            for (const p of P) {
                const q = p.poly; if (!q || q.length < 3) continue;
                let ins = false;
                for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
                    if (((q[i][1] > y) !== (q[j][1] > y)) && (x < (q[j][0] - q[i][0]) * (y - q[i][1]) / ((q[j][1] - q[i][1]) || 1e-9) + q[i][0])) ins = !ins;
                }
                if (ins && (!best || p.dep < best.dep)) best = p;
            }
            return best;
        } catch (err) { return null; }
    },

    // Anker beim Klicken in der Etagenansicht:
    //  - 3D: Liegt ein Körper unter dem Zeiger, gewinnt der Körper. (Vorher wurde jeder Klick auf den Körper auf seinen
    //    Greifpunkt umgerechnet – lag dort der Anker, wirkte der ganze Körper wie der Anker.) Maßgeblich ist der Boden
    //    direkt unter dem Zeiger (letzte Zeigerposition), nicht der Greifpunkt des Körpers.
    //  - 2D: Der Anker liegt sichtbar obenauf und gewinnt an seiner Stelle wie bisher.
    //  - Shift + Klick: Liegen Anker und Objekt(e) übereinander, gehört der Anker zur Reihe des Durchklickens
    //    (Objekt(e) … Anker … Objekt(e) …).
    _anchorForDown(worldX, worldY, mouseX, mouseY) {
        const e = this._downEv || null, z = this.zoom || 1;
        const el3d = this._t3dElementAt(e);
        let ax = worldX, ay = worldY;
        if (el3d && this.hover && Number.isFinite(this.hover.x)) { ax = this.hover.x / z - this.offsetX; ay = this.hover.y / z - this.offsetY; }
        let anchor = this.getAnchorAt(ax, ay);
        const hit = (anchor !== null || (el3d && e && e.shiftKey)) ? this.hitTest(mouseX, mouseY) : null;
        const objHit = hit && ["furniture", "device", "smart", "garden", "door", "window"].includes(hit.type) ? hit : null;
        if (anchor === null && el3d && e && e.shiftKey && objHit) anchor = this._anchorUnderObject(objHit);   // 3D: vom Körper verdeckter Anker
        if (anchor === null) { this._anchorCyc = null; return null; }
        if (!e || !e.shiftKey) {
            this._anchorCyc = null;
            return el3d ? null : anchor;                                   // 3D: Körper vor Anker · 2D: Anker (liegt obenauf)
        }
        if (!objHit && !el3d) { this._anchorCyc = null; return anchor; }    // nur der Anker an dieser Stelle
        // Shift + Klick über Anker und Objekt(en)
        const key = objHit ? objHit.type + ":" + objHit.index : "";
        const sel = window.hit ? window.hit.type + ":" + window.hit.index : "";
        const S = this._anchorCyc;
        const px = typeof e.pageX === "number" ? e.pageX : mouseX, py = typeof e.pageY === "number" ? e.pageY : mouseY;   // echte Zeigerposition
        const same = S && S.anchor === anchor && Math.hypot(S.x - px, S.y - py) <= 12;
        let take;
        if (!same) { take = !key || key === sel; this._anchorCyc = { anchor: anchor, x: px, y: py, start: take ? null : key }; }
        else if (S.start === null) { take = false; S.start = key; }
        else { take = key === S.start; if (take) S.start = null; }
        if (take) {
            const name = project.rooms[anchor]?.name || "Raum";
            setTimeout(() => { const t = document.getElementById("t3d-cycle"); if (t) t.textContent = "Anker: „" + name + "“ verschieben  ·  Shift + Klick: nächstes"; }, 0);
            return anchor;
        }
        return null;
    },

    // Anker, der unter der Grundfläche eines Objekts liegt (in 3D vom Körper verdeckt)
    _anchorUnderObject(h) {
        if (!h || !ROOM_OBJECT_HIT_TYPES.has(h.type)) return null;
        const o = this.getRoomObjectList(h.type)[h.index];
        if (!o || !Number.isFinite(o.x) || !Number.isFinite(o.y)) return null;
        const a = -((o.rotation || 0) * Math.PI / 180), reach = 18 / (this.zoom || 1);
        const hw = (o.width || 24) / 2 + reach, hh = (o.height || 24) / 2 + reach;
        const list = this._floorAnchorList();
        for (let i = list.length - 1; i >= 0; i--) {
            const dx = list[i].x - o.x, dy = list[i].y - o.y;
            const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
            if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) return list[i].id;
        }
        return null;
    },

    getAnchorAt(wx, wy) {
        const reach = 18 / (this.zoom || 1);
        const list = this._floorAnchorList();
        for (let i = list.length - 1; i >= 0; i--) {
            if (Math.hypot(wx - list[i].x, wy - list[i].y) <= reach) return list[i].id;
        }
        return null;
    },

    // Anderer (nicht aktiver) Raum der Etage unter dem Punkt
    getOtherRoomAt(wx, wy) {
        this._ensureFloorCache();
        const ids = this._floorRoomIds();
        for (let i = ids.length - 1; i >= 0; i--) {
            const snap = this._floorCache[ids[i]];
            if (!snap || !snap.isClosed || snap.points.length < 3) continue;
            if (pointInPolygonXY(wx, wy, snap.points)) return ids[i];
        }
        return null;
    },

    // Verschmolzene Tür zwischen zwei Räumen im Hintergrund unter dem Punkt (sichtbar ist die Tür des Primärraums)
    findMergedDoorAt(wx, wy) {
        const conn = this.getConnections();
        const act = String(activeRoomId);
        const reach = 15 * this._hitScale();
        for (const p of conn.pairs) {
            if (p.rooms.includes(act)) continue;
            if (Math.hypot(p.dP.x - p.dS.x, p.dP.y - p.dS.y) >= LINK_EPS) continue;
            if (Math.hypot(wx - p.dP.x, wy - p.dP.y) <= reach) return { room: p.P, doorId: p.dP.id };
        }
        return null;
    },

    // Liefert true, wenn der Klick in der Etagenansicht behandelt wurde
    handleFloorModeDown(worldX, worldY, mouseX, mouseY) {
        if (this.isDesignerMode) return false;
        if (this.mode === "setHinge" || this.mode === "setWindowHinge" || this._placingDoor || this._placingDachluke) return false;

        // 1) Anker: Raum verschieben (samt den Räumen, die an ihm angedockt sind).
        //    Während einer Platzierung verschieben Anker nichts: der Anker des aktiven Raums wird ignoriert (sonst ließe sich
        //    in der Raummitte nichts platzieren), der Anker eines anderen Raums wechselt nur den Raum.
        const anchorRoom = this._anchorForDown(worldX, worldY, mouseX, mouseY);
        const placingNow = ["objects", "windows", "doors", "dachluke"].includes(this.mode);
        if (anchorRoom !== null && placingNow) {
            if (String(anchorRoom) !== String(activeRoomId)) {
                this.hideContextMenu();
                this._contextJustClosed = false;
                this._pendingRoomSwitch = anchorRoom;
                this._pendingNewPoint = null;
                this.isPanCandidate = true;
                this.panStartX = mouseX;
                this.panStartY = mouseY;
                return true;
            }
        } else if (anchorRoom !== null) {
            this.hideContextMenu();
            this._contextJustClosed = false;
            this._pendingContext = null;
            this._pendingNewPoint = null;
            window.hit = null;
            if (String(anchorRoom) !== String(activeRoomId)) this.switchRoomInFloor(anchorRoom);

            let conn = this.getConnections();
            let constraint = this.getSlideConstraint(anchorRoom, conn);
            // Altbestand mit Lücke: erst sauber andocken, danach gleitet der Raum nur noch an der Wand
            if (constraint && constraint.gap >= LINK_EPS) {
                this.dockPair(conn, constraint.pair);
                conn = this.getConnections();
                constraint = this.getSlideConstraint(anchorRoom, conn);
            }
            const cluster = conn.descendants(String(anchorRoom));
            this.draggingRoom = { roomId: anchorRoom, cluster: cluster, constraint: constraint, hinted: false, startX: worldX, startY: worldY, appliedX: 0, appliedY: 0, moved: false };
            this.canvas.style.cursor = "move";
            return true;
        }

        // 2) Klick in einen anderen Raum -> dieser Raum wird bearbeitet. Das gilt auch während einer begonnenen Platzierung
        //    (Möbel, Gerät, Fenster, Tür, Dachluke): sie bleibt aktiv und gilt anschließend für den neuen Raum.
        if (!["points", "objects", "windows", "doors", "dachluke"].includes(this.mode)) return false;
        if (this.mode === "points" && !this.isClosed && this.points.length > 0) return false;

        // 2a) verschmolzene Tür zwischen zwei Hintergrundräumen: Raum der sichtbaren Tür öffnen und Tür auswählen
        const merged = this.mode === "points" ? this.findMergedDoorAt(worldX, worldY) : null;
        if (merged) {
            this.hideContextMenu();
            this._contextJustClosed = false;
            this.switchRoomInFloor(merged.room);
            const idx = this.doors.findIndex(d => d.id === merged.doorId);
            if (idx >= 0) {
                window.hit = { type: "door", index: idx };
                this._pendingContext = { x: worldX, y: worldY, type: "door", index: idx };
                updateEditorTitle();
            }
            return true;
        }

        const other = this.getOtherRoomAt(worldX, worldY);
        if (other === null) return false;

        // Elemente des aktiven Raums (Punkte, Türen, Fenster, Objekte, Wände) haben Vorrang
        if (this.hitTest(mouseX, mouseY).type !== "empty") return false;
        if (this.isClosed && this.isPointInsideRoom(worldX, worldY)) return false;

        this.hideContextMenu();
        this._contextJustClosed = false;
        this._pendingRoomSwitch = other;
        this._pendingNewPoint = null;
        this.isPanCandidate = true;        // Ziehen = Ansicht verschieben, Loslassen = Raum wechseln
        this.panStartX = mouseX;
        this.panStartY = mouseY;
        return true;
    },

    // Aktiven Raum wechseln, ohne die Ansicht neu zu zentrieren
    switchRoomInFloor(roomId) {
        if (!project.rooms?.[roomId] || String(roomId) === String(activeRoomId)) return;

        this.hideContextMenu();
        this._contextJustClosed = false;
        this._pendingContext = null;
        this._pendingNewPoint = null;
        window.hit = null;

        if (activeRoomId && project.rooms[activeRoomId]) this.saveRoom(activeRoomId);

        activeRoomId = roomId;
        this._floorCacheDirty = true;
        this._keepFloorView = true;
        try {
            importToEditor();
        } finally {
            this._keepFloorView = false;
        }
        renderEditorProjectSidebar();
        updateEditorTitle();
        this.render();
    },

    // Ganzen aktiven Raum (Punkte, Türen, Fenster, Objekte) verschieben.
    // fixedDoorId: Diese Tür bleibt an ihrer Weltposition stehen (verschmolzene Tür des Andockraums); ihr Wert an der Wand
    // (t) wird von updateWalls() neu berechnet und so im Projekt aktualisiert.
    translateActiveRoom(dx, dy, fixedDoorId) {
        const move = o => {
            if (o && Number.isFinite(o.x)) o.x += dx;
            if (o && Number.isFinite(o.y)) o.y += dy;
        };
        this.points.forEach(move);
        this.doors.forEach(d => { if (fixedDoorId && d.id === fixedDoorId) return; move(d); });
        this.windows.forEach(move);
        ROOM_OBJECT_LIST_NAMES.forEach(name => (this[name] || []).forEach(move));
        this.updateWalls();
    },

    // Bewegungsbereich eines angedockten Raums: nur entlang der Wand der gemeinsamen Tür.
    // Rückgabe: null (Raum hat keinen Andockraum -> frei beweglich) oder { ux, uy, smin, smax, ... }.
    // Der Raum wird um s * (ux, uy) verschoben; die Tür bleibt stehen und muss vollständig auf der Wand liegen.
    getSlideConstraint(roomId, conn) {
        conn = conn || this.getConnections();
        const e = conn.parent[String(roomId)];
        if (!e) return null;
        const dS = e.dS;
        const data = conn.data[String(roomId)];
        const pr = projectOnSegments(wallSegments(data.points, data.closed), Number(dS.x), Number(dS.y));
        if (!pr || !pr.seg.len) return null;
        const sg = pr.seg;
        const tau0 = (dS.x - sg.a.x) * sg.ux + (dS.y - sg.a.y) * sg.uy;
        const m = doorMargin(dS.width, sg.len);
        let smin = tau0 - (sg.len - m), smax = tau0 - m;     // Tür liegt nach der Verschiebung bei tau0 - s
        smin = Math.min(smin, 0);
        smax = Math.max(smax, 0);
        return { pair: e, doorId: dS.id, ux: sg.ux, uy: sg.uy, smin: smin, smax: smax, gap: Math.hypot(e.dP.x - e.dS.x, e.dP.y - e.dS.y) };
    },

    dragRoomTo(wx, wy) {
        const d = this.draggingRoom;
        if (!d) return;
        let dx = wx - d.startX, dy = wy - d.startY;
        const c = d.constraint;
        if (c) {
            // Nur entlang der gemeinsamen Wand; senkrecht dazu (= auseinanderziehen) ist gesperrt
            let sv = dx * c.ux + dy * c.uy;
            const perp = Math.abs(-dx * c.uy + dy * c.ux);
            if (!d.hinted && perp > 14) {
                d.hinted = true;
                const nm = id => project.rooms[id]?.name || "Raum";
                this.showNotice("„" + nm(d.roomId) + "“ hängt an „" + nm(c.pair.P) + "“ und lässt sich nur entlang der gemeinsamen Wand verschieben.");
            }
            if (this.snapEnabled) sv = this.snap(sv);
            sv = Math.max(c.smin, Math.min(c.smax, sv));
            dx = c.ux * sv;
            dy = c.uy * sv;
        } else if (this.snapEnabled) {
            dx = this.snap(dx);
            dy = this.snap(dy);
        }
        const stepX = dx - d.appliedX, stepY = dy - d.appliedY;
        if (Math.abs(stepX) < 1e-9 && Math.abs(stepY) < 1e-9) return;
        this.translateActiveRoom(stepX, stepY, c ? c.doorId : null);
        // Mitwandernde (angedockte) Räume direkt in den Projektdaten verschieben
        (d.cluster || []).forEach(id => { if (project.rooms[id]) translateRoomData(project.rooms[id], stepX, stepY); });
        if (d.cluster && d.cluster.length) this._floorCacheDirty = true;
        d.appliedX = dx;
        d.appliedY = dy;
        d.moved = true;
        this.render();
    },

    endRoomDrag() {
        const d = this.draggingRoom;
        if (!d) return;
        this.draggingRoom = null;
        if (this.canvas) this.canvas.style.cursor = "default";
        if (d.moved && activeRoomId) {
            this.captureDoorBaseline();       // Raum-Verschieben ist keine Türänderung: nichts an Gegenseiten weitergeben
            this.saveRoom(activeRoomId);      // speichert auch die mitverschobenen Räume (saveProject)
            if (d.cluster && d.cluster.length) {
                this.showNotice("Mit verschoben: " + d.cluster.map(id => project.rooms[id]?.name || "Raum").join(", ") + ".");
            }
        }
        this.render();
    },

    centerViewOnFloor() {
        const canvas = this.canvas;
        if (!canvas) return;

        const pts = [];
        this._floorRoomIds().forEach(rid => {
            const src = String(rid) === String(activeRoomId) ? this.points : (project.rooms[rid]?.points || []);
            src.forEach(p => { if (p && Number.isFinite(+p.x) && Number.isFinite(+p.y)) pts.push({ x: +p.x, y: +p.y }); });
        });
        if (!pts.length) { this.render(); return; }

        const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x));
        const minY = Math.min(...pts.map(p => p.y)), maxY = Math.max(...pts.map(p => p.y));

        const leftSidebar = document.getElementById("editor-sidebar-left");
        const rightSidebar = document.getElementById("editor-sidebar");
        const leftWidth = leftSidebar ? leftSidebar.offsetWidth : 0;
        const rightWidth = rightSidebar ? rightSidebar.offsetWidth : 0;

        const availW = Math.max(200, canvas.width - leftWidth - rightWidth - 120);
        const availH = Math.max(200, canvas.height - 48 - 140);
        let z = Math.min(availW / Math.max(1, maxX - minX), availH / Math.max(1, maxY - minY));
        z = Math.max(0.2, Math.min(2, z));
        this.zoom = z;

        const correctionWorld = (rightWidth - leftWidth) / 2 / z;
        this.offsetX = (canvas.width / 2 / z) - (minX + maxX) / 2 - correctionWorld;
        this.offsetY = (canvas.height / 2 / z) - (minY + maxY) / 2;
        this.render();
    },

    enterFloorView(floorId) {
        const floor = project.floors?.[floorId];
        if (!floor) return;

        this.hideContextMenu();
        this._contextJustClosed = false;
        this._pendingContext = null;
        this._pendingNewPoint = null;
        this.draggingRoom = null;
        window.hit = null;
        if (this.mode === "objects") this.cancelRoomObjectPlacement();
        this.mode = "points";
        window.placeMode = null;
        window.placeSubtype = null;

        if (activeRoomId && project.rooms[activeRoomId]) this.saveRoom(activeRoomId);

        if (!this.floorMode) this._zoomBeforeFloor = this.zoom;
        this.floorMode = true;
        activeFloorId = floor.id;

        const activeBelongs = activeRoomId && project.rooms[activeRoomId] && String(project.rooms[activeRoomId].floorId) === String(floor.id);
        if (!activeBelongs) {
            activeRoomId = Array.isArray(floor.rooms) && floor.rooms.length ? floor.rooms[0] : null;
            importToEditor();
        }

        this._floorCacheDirty = true;
        this.centerViewOnFloor();
        renderEditorProjectSidebar();
        updateEditorTitle();
        this.updateFloorBadge();
    },

    exitFloorView(opts) {
        if (!this.floorMode) return;
        this.floorMode = false;
        this.draggingRoom = null;
        this._pendingRoomSwitch = null;
        this._hoverCluster = null;
        this._hoverAnchorId = null;
        this._hiddenDoors = null;
        this._renderConn = null;
        if (this._zoomBeforeFloor) { this.zoom = this._zoomBeforeFloor; this._zoomBeforeFloor = null; }
        this.updateFloorBadge();
        if (!opts || !opts.silent) {
            this.centerView();
            this.render();
            renderEditorProjectSidebar();
        }
    },

    updateFloorBadge() {
        const el = ensureFloorBadge();
        el.style.display = this.floorMode ? "flex" : "none";
        try { if (window.EditorHistory) window.EditorHistory.updateButtons(); } catch (err) { /* ignore */ }
    },

    // ============================================================================
    // Türverbindungen: Andocken, Abgleich der beiden Türeinträge, Dialog
    // ============================================================================
    getConnections() {
        return buildDoorConnections(activeFloorId, true);
    },

    // Räume, die mit einem verschobenen Raum mitwandern (an ihn angedockte Räume, rekursiv)
    getMoveCluster(roomId) {
        return this.getConnections().descendants(String(roomId));
    },

    translateRooms(ids, dx, dy) {
        ids.forEach(id => {
            if (String(id) === String(activeRoomId)) this.translateActiveRoom(dx, dy);
            else if (project.rooms[id]) translateRoomData(project.rooms[id], dx, dy);
        });
        this._floorCacheDirty = true;
    },

    // Sekundärraum (samt der an ihm angedockten Räume) so verschieben, dass die Türmittelpunkte zusammenfallen.
    // Der Primärraum bleibt stehen.
    dockPair(conn, pair) {
        if (!pair || !pair.enforced) return { moved: false, rooms: [] };
        const dx = pair.dP.x - pair.dS.x, dy = pair.dP.y - pair.dS.y;
        if (Math.hypot(dx, dy) < LINK_EPS) return { moved: false, rooms: [], dx: 0, dy: 0 };

        const rooms = [pair.S].concat(conn.descendants(pair.S));
        const activeMoves = rooms.includes(String(activeRoomId));
        this.translateRooms(rooms, dx, dy);
        // Einzelraum-Ansicht: Bildschirmposition des aktiven Raums beibehalten
        if (activeMoves && !this.floorMode) { this.offsetX -= dx; this.offsetY -= dy; }
        if (activeRoomId) { this.captureDoorBaseline(); this.saveRoom(activeRoomId); }   // Andocken ist keine Türänderung
        this._floorCacheDirty = true;
        return { moved: true, dx, dy, rooms };
    },

    showNotice(text, level) {
        const el = ensureLinkUi().notice;
        el.textContent = text;
        el.className = level || "";
        el.style.display = "block";
        clearTimeout(this._noticeTimer);
        this._noticeTimer = setTimeout(() => { el.style.display = "none"; }, level === "warn" ? 9000 : 5500);
    },

    // Löscht Verbindungen anderer Räume zu einem gelöschten Raum
    unlinkDoorsToRoom(roomId) {
        const id = String(roomId);
        const clear = d => {
            if (!d) return;
            if (hasLinkValue(d.connectsToRoom) && String(d.connectsToRoom) === id) { d.connectsToRoom = null; d.linkedAt = null; }
            if (hasLinkValue(d.primaryRoomId) && String(d.primaryRoomId) === id) d.primaryRoomId = null;
        };
        Object.values(project.rooms || {}).forEach(r => {
            if (!r || String(r.id) === id) return;
            resolveRoomEntries(r.doors, project.doors).forEach(clear);
        });
        if (String(activeRoomId) !== id) this.doors.forEach(clear);
        this._floorCacheDirty = true;
    },

    // Alle Verbindungen eines Raumes lösen (z. B. beim Verschieben in eine andere Etage)
    unlinkAllDoorLinksOf(roomId) {
        const id = String(roomId);
        this.unlinkDoorsToRoom(id);
        const own = project.rooms?.[id];
        const clearOwn = d => { if (d) { d.connectsToRoom = null; d.primaryRoomId = null; } };
        if (own) resolveRoomEntries(own.doors, project.doors).forEach(clearOwn);
        if (String(activeRoomId) === id) this.doors.forEach(clearOwn);
        this._floorCacheDirty = true;
    },

    // --- Abgleich verschmolzener Türen ------------------------------------------
    // Eine Tür gilt als "verbunden" (Werte und Position werden mit der Gegenseite abgeglichen), wenn ihr Paar angedockt ist
    // (enforced) ODER die Türen deckungsgleich liegen (merged, z. B. Ringschluss). Ringschlüsse ohne Deckung bleiben rein logisch.
    // Merkt sich je Tür des aktiven Raums den Fingerabdruck und die Gegenseite (für Änderungen und Löschen).
    captureDoorBaseline() {
        const base = { roomId: String(activeRoomId), doors: {} };
        try {
            const fid = project.rooms?.[activeRoomId]?.floorId ?? activeFloorId;
            const conn = buildDoorConnections(fid, true);
            this.doors.forEach(d => {
                if (!d.id) return;
                const pair = conn.pairOfDoor(d, base.roomId);
                let partnerRoom = null, partnerDoorId = null;
                if (pair && (pair.enforced || pair.merged)) {
                    partnerRoom = pair.rooms.find(r => r !== base.roomId);
                    partnerDoorId = pair.doors[partnerRoom].id;
                }
                base.doors[d.id] = { psig: doorPropSig(d), xsig: doorPosSig(d), partnerRoom: partnerRoom, partnerDoorId: partnerDoorId };
            });
        } catch (err) {
            console.warn("[Tür-Abgleich] Ausgangszustand nicht erfassbar", err);
        }
        this._doorBase = base;
    },

    // Wird bei jedem Speichern des aktiven Raums aufgerufen:
    //  - geänderte verschmolzene Tür -> Werte (und Position) auf die Gegenseite übertragen
    //  - gelöschte verschmolzene Tür -> Gegenseite ebenfalls entfernen (real ist es dieselbe Tür)
    syncLinkedDoors() {
        const base = this._doorBase;
        const act = String(activeRoomId);
        if (!base || base.roomId !== act || !project.rooms?.[act]) return;
        const conn = buildDoorConnections(project.rooms[act].floorId, true);
        const present = {};
        this.doors.forEach(d => { if (d.id) present[d.id] = d; });
        let touched = false;

        Object.keys(base.doors).forEach(id => {
            if (present[id]) return;
            const b = base.doors[id];
            if (b.partnerRoom && b.partnerDoorId && project.rooms[b.partnerRoom]) {
                removeDoorFromRoomData(b.partnerRoom, b.partnerDoorId);
                touched = true;
            }
            delete base.doors[id];
        });

        this.doors.forEach(d => {
            if (!d.id) return;
            const pair = conn.pairOfDoor(d, act);
            const psig = doorPropSig(d), xsig = doorPosSig(d);
            const prev = base.doors[d.id];
            let partnerRoom = null, partnerDoorId = null, pd = null;
            if (pair) {
                const other = pair.rooms.find(r => r !== act);
                const gap = Math.hypot(pair.dP.x - pair.dS.x, pair.dP.y - pair.dS.y);
                // angedockt, deckungsgleich - oder es war beim Erfassen so (die Tür wurde inzwischen verschoben)
                if (pair.enforced || gap < LINK_EPS || (prev && prev.partnerRoom === other)) {
                    partnerRoom = other;
                    pd = pair.doors[other];
                    partnerDoorId = pd.id;
                }
            }
            if (pd && prev && (prev.psig !== psig || prev.xsig !== xsig)) {
                this.propagateDoor(conn, pair, d, pd, partnerRoom, prev.psig !== psig, prev.xsig !== xsig);
                touched = true;
            }
            base.doors[d.id] = { psig: psig, xsig: xsig, partnerRoom: partnerRoom, partnerDoorId: partnerDoorId };
        });
        if (touched) this._floorCacheDirty = true;
    },

    // Überträgt geänderte Werte und/oder die Weltposition einer Tür auf ihre Gegenseite
    // (Position wird auf der Wand des Partnerraums eingerastet).
    propagateDoor(conn, pair, src, dst, dstRoom, props, pos) {
        if (props) copyDoorProps(src, dst, pairSameDir(conn, pair));
        if (!pos) return;
        const data = conn.data[dstRoom];
        const pr = projectOnSegments(wallSegments(data.points, data.closed), Number(src.x), Number(src.y));
        if (pr && pr.dist < 2) { dst.x = pr.x; dst.y = pr.y; dst.wallIndex = pr.index; dst.t = pr.t; }
    },

    // Sind beide Türen einer verbundenen (angedockten oder deckungsgleichen) Verbindung unterschiedlich definiert,
    // gelten die Werte der Primärseite.
    reconcileLinkedDoors(floorId, opts) {
        const conn = buildDoorConnections(floorId, !(opts && opts.useEditor === false));
        const changes = [];
        conn.pairs.forEach(p => {
            if (!(p.enforced || p.merged)) return;
            const same = pairSameDir(conn, p);
            const labels = doorDiffLabels(p.dP, p.dS, same);
            if (!labels.length) return;
            copyDoorProps(p.dP, p.dS, same);
            changes.push({ room: p.S, primary: p.P, labels: labels });
        });
        if (changes.length) this._floorCacheDirty = true;
        return changes;
    },

    // Verbundene Tür beim Ziehen auf der Wand beider Räume halten (Tür bleibt vollständig auf beiden Wänden)
    constrainLinkedDoor(d) {
        try {
            const act = String(activeRoomId);
            const fid = project.rooms?.[act]?.floorId;
            if (fid === undefined) return;
            const conn = buildDoorConnections(fid, true);
            const pair = conn.pairOfDoor(d, act);
            if (!pair) return;
            const partnerRoom = pair.rooms.find(r => r !== act);
            const b = this._doorBase && this._doorBase.roomId === act ? this._doorBase.doors[d.id] : null;
            if (!(pair.enforced || pair.merged || (b && b.partnerRoom === partnerRoom))) return;

            const sgO = wallSegments(this.points, this.isClosed)[d.wallIndex];
            if (!sgO || !sgO.len) return;
            const u = { x: sgO.ux, y: sgO.uy };
            const tauO = (d.x - sgO.a.x) * u.x + (d.y - sgO.a.y) * u.y;
            const mO = doorMargin(d.width, sgO.len);
            let lo = mO - tauO, hi = sgO.len - mO - tauO;          // erlaubte Verschiebung entlang u

            const data = conn.data[partnerRoom];
            const projP = projectOnSegments(wallSegments(data.points, data.closed), d.x, d.y);
            if (projP && projP.dist < 2) {
                const sgP = projP.seg;
                const sigma = sgP.ux * u.x + sgP.uy * u.y;          // +-1 bei parallelen Wänden
                if (Math.abs(Math.abs(sigma) - 1) < 0.01) {
                    const tauP = (d.x - sgP.a.x) * sgP.ux + (d.y - sgP.a.y) * sgP.uy;
                    const mP = doorMargin(d.width, sgP.len);
                    const a = mP - tauP, bb = sgP.len - mP - tauP;
                    if (sigma > 0) { lo = Math.max(lo, a); hi = Math.min(hi, bb); }
                    else { lo = Math.max(lo, -bb); hi = Math.min(hi, -a); }
                }
            }
            if (lo > hi) return;
            const delta = Math.max(lo, Math.min(hi, 0));
            if (Math.abs(delta) > 1e-9) {
                d.x += u.x * delta;
                d.y += u.y * delta;
                d.t = Math.max(0, Math.min(1, (tauO + delta) / sgO.len));
            }
        } catch (err) {
            console.warn("[Tür] Begrenzung nicht berechenbar", err);
        }
    },

    // --- Dialog ---------------------------------------------------------------
    openDoorLinkPanel(doorIndex, sx, sy) {
        const d = this.doors[doorIndex];
        if (!d || !isLinkableDoor(d)) return;
        if (!d.id) d.id = createId("door");
        this._linkPanelDoorId = d.id;
        const el = ensureLinkUi().panel;
        el.style.display = "block";
        this.renderDoorLinkPanel();
        const w = el.offsetWidth || 340, h = el.offsetHeight || 280;
        el.style.left = Math.max(8, Math.min(sx, window.innerWidth - w - 8)) + "px";
        el.style.top = Math.max(56, Math.min(sy, window.innerHeight - h - 8)) + "px";
    },

    closeDoorLinkPanel() {
        const el = document.getElementById("door-link-panel");
        if (el) el.style.display = "none";
        this._linkPanelDoorId = null;
    },

    _linkPanelDoor() {
        return this._linkPanelDoorId ? (this.doors.find(x => x.id === this._linkPanelDoorId) || null) : null;
    },

    // Beschreibt den Zustand der Verbindung einer Tür (Texte für den Dialog)
    describeDoorLink(d) {
        const out = { lines: [], pair: null, conn: null, canDock: false };
        const nm = id => project.rooms?.[id]?.name || "Raum";
        const act = String(activeRoomId);
        const target = hasLinkValue(d.connectsToRoom) ? String(d.connectsToRoom) : "";
        const add = (text, cls) => out.lines.push({ text, cls: cls || "" });

        if (!target) { add("Keine Verbindung gesetzt."); return out; }
        const conn = this.getConnections();
        out.conn = conn;
        if (target === act || !conn.ids.includes(target)) { add("Der Zielraum liegt nicht auf dieser Etage.", "dlp-warn"); return out; }

        const pair = conn.pairOfDoor(d, act);
        if (!pair) {
            add("Gegenseite fehlt: Im Raum „" + nm(target) + "“ eine Tür setzen und mit „" + nm(act) + "“ verbinden. Dann werden die Räume angedockt.", "dlp-warn");
            return out;
        }
        out.pair = pair;

        if (pair.enforced) {
            out.canDock = true;
            add("„" + nm(pair.P) + "“ bleibt stehen" + (pair.explicit ? "" : " (automatisch)") + ", „" + nm(pair.S) + "“ wird angedockt.");
            add("Typ, Breite, Scharnier und Design der Tür kommen von „" + nm(pair.P) + "“ und gelten für beide Seiten.");
            const moving = conn.descendants(pair.S);
            if (moving.length) add("Wandert mit „" + nm(pair.S) + "“: " + moving.map(nm).join(", ") + ".");
        } else if (pair.reason === "cycle") {
            add("Ringschluss: Diese Verbindung verschiebt keine Räume.", "dlp-warn");
        } else {
            const by = pair.blockedBy;
            add("„" + nm(pair.S) + "“ ist bereits an „" + (by ? nm(by.P) : "einen anderen Raum") + "“ angedockt. Diese Verbindung verschiebt keine Räume (ein Raum hat höchstens einen Andockraum).", "dlp-warn");
        }

        const q = pairDockQuality(conn, pair);
        if (!pair.enforced && q.gap < LINK_EPS) {
            add("Die Türen liegen deckungsgleich und sind verschmolzen: Typ, Breite, Scharnier und Design kommen von „" + nm(pair.P) + "“ und gelten für beide Seiten.", "dlp-ok");
        }
        if (q.gap < LINK_EPS) add("Die Türen liegen deckungsgleich ✓", "dlp-ok");
        else add("Die Türmittelpunkte weichen um " + LINK_FMT_M(q.gap) + " voneinander ab." + (pair.enforced ? "" : " Die Türen sind nicht verschmolzen."), pair.enforced ? "" : "dlp-warn");
        if (!q.parallel) add("Achtung: Die Wände sind nicht parallel (" + q.deviation.toFixed(1).replace(".", ",") + "°). Räume werden nur am Türmittelpunkt angedockt.", "dlp-warn");
        else if (q.sameSide) add("Achtung: Beide Räume liegen auf derselben Seite der Tür und würden sich überlappen. Tür oder Verbindung prüfen.", "dlp-warn");
        return out;
    },

    renderDoorLinkPanel() {
        const el = document.getElementById("door-link-panel");
        if (!el || el.style.display === "none") return;
        const d = this._linkPanelDoor();
        if (!d) { this.closeDoorLinkPanel(); return; }

        const nm = id => project.rooms?.[id]?.name || "Raum";
        const act = String(activeRoomId);
        const others = this._floorRoomIds().map(String).filter(id => id !== act);
        const target = hasLinkValue(d.connectsToRoom) ? String(d.connectsToRoom) : "";
        const targetOk = others.includes(target);

        const mk = (tag, cls, text) => {
            const n = document.createElement(tag);
            if (cls) n.className = cls;
            if (text !== undefined) n.textContent = text;
            return n;
        };

        el.replaceChildren();
        el.appendChild(mk("div", "dlp-title", "Tür in „" + nm(act) + "“"));

        el.appendChild(mk("label", "", "Verbindet mit Raum"));
        const selT = mk("select");
        selT.id = "dlp-target";
        const o0 = mk("option", "", "— keine Verbindung —");
        o0.value = "";
        selT.appendChild(o0);
        others.forEach(id => { const o = mk("option", "", nm(id)); o.value = id; selT.appendChild(o); });
        selT.value = targetOk ? target : "";
        selT.addEventListener("change", () => this.setDoorLink(selT.value));
        el.appendChild(selT);

        el.appendChild(mk("label", "", "Primärraum (bleibt beim Andocken stehen)"));
        const selP = mk("select");
        selP.id = "dlp-primary";
        selP.disabled = !targetOk;
        let defName = nm(act);
        if (targetOk) {
            const order = this.getConnections().order;
            defName = nm((order[target] ?? 1e9) < (order[act] ?? 1e9) ? target : act);
        }
        const oa = mk("option", "", targetOk ? "automatisch („" + defName + "“ bleibt stehen)" : "—");
        oa.value = "";
        selP.appendChild(oa);
        if (targetOk) [act, target].forEach(id => { const o = mk("option", "", nm(id)); o.value = id; selP.appendChild(o); });
        selP.value = (targetOk && hasLinkValue(d.primaryRoomId) && [act, target].includes(String(d.primaryRoomId))) ? String(d.primaryRoomId) : "";
        selP.addEventListener("change", () => this.setDoorPrimary(selP.value));
        el.appendChild(selP);

        const info = this.describeDoorLink(d);
        const status = mk("div", "dlp-status");
        status.id = "dlp-status";
        info.lines.forEach(l => status.appendChild(mk("p", l.cls, l.text)));
        el.appendChild(status);

        const actions = mk("div", "dlp-actions");
        const bDock = mk("button", "", "Jetzt andocken");
        bDock.id = "dlp-dock";
        bDock.type = "button";
        bDock.disabled = !info.canDock;
        bDock.addEventListener("click", () => this.dockCurrentDoor());
        const bClose = mk("button", "", "Schließen");
        bClose.id = "dlp-close";
        bClose.type = "button";
        bClose.addEventListener("click", () => this.closeDoorLinkPanel());
        actions.appendChild(bDock);
        actions.appendChild(bClose);
        el.appendChild(actions);
    },

    setDoorLink(value) {
        const d = this._linkPanelDoor();
        if (!d) return;
        const target = value ? String(value) : "";
        if (target && (!project.rooms[target] || target === String(activeRoomId))) return;

        const prevTarget = hasLinkValue(d.connectsToRoom) ? String(d.connectsToRoom) : "";
        d.connectsToRoom = target || null;
        if (target && target !== prevTarget) d.linkedAt = Date.now();
        if (!target) d.linkedAt = null;
        const valid = [String(activeRoomId), target];
        if (!target || (hasLinkValue(d.primaryRoomId) && !valid.includes(String(d.primaryRoomId)))) d.primaryRoomId = null;

        this.saveRoom(activeRoomId);
        this.afterLinkChange(d, false);
    },

    // Der Primärraum gilt für beide Türen der Verbindung
    setDoorPrimary(value) {
        const d = this._linkPanelDoor();
        if (!d) return;
        const v = value ? String(value) : null;

        const pair = this.getConnections().pairOfDoor(d, activeRoomId);
        d.primaryRoomId = v;
        if (pair) pair.rooms.forEach(r => { const od = pair.doors[r]; if (od !== d && od.id !== d.id) od.primaryRoomId = v; });

        this.saveRoom(activeRoomId);
        this.afterLinkChange(d, false);
    },

    dockCurrentDoor() {
        const d = this._linkPanelDoor();
        if (d) this.afterLinkChange(d, true);
    },

    // Nach jeder Änderung: Verbindung prüfen, ggf. andocken (nur wenn angedockt wird) und die Türwerte der Primärseite
    // übernehmen (bei angedockten und bei deckungsgleichen Türen, auch im Ringschluss)
    afterLinkChange(d, explicit) {
        const nm = id => project.rooms?.[id]?.name || "Raum";
        const act = String(activeRoomId);
        const conn = this.getConnections();
        const pair = conn.pairOfDoor(d, act);
        let note = null, level = "";

        if (pair) {
            if (pair.enforced) {
                const r = this.dockPair(conn, pair);
                const after = this.getConnections();
                const q = pairDockQuality(after, after.pairOfDoor(d, act) || pair);
                if (r.moved) {
                    const extra = r.rooms.slice(1).map(nm);
                    note = "„" + nm(pair.S) + "“" + (extra.length ? " (mit " + extra.join(", ") + ")" : "") +
                        " wurde an „" + nm(pair.P) + "“ angedockt und um " + LINK_FMT_M(Math.hypot(r.dx, r.dy)) + " verschoben.";
                } else if (explicit) {
                    note = "Die Räume sind bereits deckungsgleich angedockt.";
                }
                if (note && !q.parallel) { note += " Achtung: Die Wände sind nicht parallel."; level = "warn"; }
                else if (note && q.sameSide) { note += " Achtung: Die Räume überlappen sich."; level = "warn"; }
            }

            const cur = this.getConnections().pairOfDoor(d, act) || pair;
            const gapNow = Math.hypot(cur.dP.x - cur.dS.x, cur.dP.y - cur.dS.y);
            if (cur.enforced || gapNow < LINK_EPS) {
                const changes = this.reconcileLinkedDoors(project.rooms[act].floorId, { useEditor: true });
                if (changes.length) {
                    const txt = changes.map(c => "Tür in „" + nm(c.room) + "“ an „" + nm(c.primary) + "“ angeglichen (" + c.labels.join(", ") + ")").join("; ") + ".";
                    note = (note ? note + " " : "") + txt;
                }
                this.captureDoorBaseline();
                this.saveRoom(activeRoomId);
            }
        }

        this._floorCacheDirty = true;
        this.render();
        this.renderDoorLinkPanel();
        if (note) this.showNotice(note, level);
    },

    // Lücken zwischen verbundenen Türen in der Etagenansicht (deckungsgleiche Türen sind verschmolzen und brauchen keine
    // Markierung). Angedockte Paare orange, Ringschlüsse grau.
    drawFloorLinks() {
        if (!this.floorMode || !this.ctx) return;
        const conn = this._renderConn || this.getConnections();
        if (!conn.pairs.length) return;
        const ctx = this.ctx, z = this.zoom || 1;
        conn.pairs.forEach(p => {
            const a = p.dP, b = p.dS;
            if (Math.hypot(a.x - b.x, a.y - b.y) < LINK_EPS) return;
            const color = p.enforced ? "#ffb86c" : "#9aa0a6";
            ctx.save();
            ctx.setLineDash([6 / z, 4 / z]);
            ctx.strokeStyle = color;
            ctx.lineWidth = 2 / z;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            ctx.setLineDash([]);
            [a, b].forEach(q => {
                ctx.beginPath();
                ctx.arc(q.x, q.y, 4 / z, 0, Math.PI * 2);
                ctx.fillStyle = color;
                ctx.fill();
            });
            ctx.restore();
        });
    }
});

function clampRoomObjectSize(v) {
    return Math.max(8, Math.min(600, v));
}


// Design-Änderungen (Farbe, Linienstärke ...) im Designer-Panel speichern den aktiven Raum nicht selbst.
// Mit dem Speichern gelangen sie auch an die Gegenseite einer verschmolzenen Tür.
(function () {
    const orig = RoomDesigner.applyDesignChange;
    if (typeof orig !== "function") return;
    RoomDesigner.applyDesignChange = function (...args) {
        const r = orig.apply(this, args);
        try { if (activeRoomId) this.saveRoom(activeRoomId); } catch (err) { console.warn("[Design] Speichern fehlgeschlagen", err); }
        return r;
    };
})();

// Live-Zustände (später z. B. von Shelly-Sensoren, siehe window.SmartHomeLiveState in smarthome.view.js)
// lösen ein Neuzeichnen des Editors aus. Fehlt das Modul, arbeitet der Editor nur mit den gespeicherten Zuständen.
(function () {
    const live = liveStates();
    if (live && typeof live.subscribe === "function") {
        live.subscribe(() => {
            if (!document.body.classList.contains("editor-mode")) return;
            try { RoomDesigner.render(); } catch (err) { console.warn("[Live-Zustand] Neuzeichnen fehlgeschlagen", err); }
        });
    }
})();

// Das Kontextmenü des Editors darf außerhalb des Editors nie sichtbar sein (auch nicht, wenn der Editor mit offenem Menü geschlossen wird);
// deaktivierte Undo/Redo-Knöpfe werden gedämpft dargestellt
(function () {
    const st = document.createElement("style");
    st.textContent = "body:not(.editor-mode) #rd-context-menu{display:none!important}" +
        "#editor-titlebar-right button{position:relative}" +
        "#editor-titlebar-right button.eh-off{opacity:.38;cursor:default}" +
        "#editor-titlebar-right button.eh-other::after{content:\"\";position:absolute;top:3px;right:3px;width:8px;height:8px;border-radius:50%;background:#ffb86c;box-shadow:0 0 6px #ffb86c}";
    document.head.appendChild(st);
})();

// Gemeinsame Oberfläche: Verbindungs-Dialog + Hinweiszeile (werden bei Bedarf einmalig angelegt)
function ensureLinkUi() {
    let panel = document.getElementById("door-link-panel");
    let notice = document.getElementById("rd-notice");
    if (panel && notice) return { panel, notice };

    const style = document.createElement("style");
    style.textContent = [
        "#door-link-panel{position:fixed;z-index:99500;display:none;width:340px;max-width:92vw;box-sizing:border-box;padding:12px 14px;border-radius:10px;background:rgba(14,14,14,.96);color:#fff;border:1px solid rgba(255,255,255,.22);font:13px Arial,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.6)}",
        "#door-link-panel .dlp-title{font-weight:700;font-size:14px;margin-bottom:6px}",
        "#door-link-panel label{display:block;margin:9px 0 3px;opacity:.75}",
        "#door-link-panel select{width:100%;padding:6px;background:#222;color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:6px;font:inherit}",
        "#door-link-panel select:disabled{opacity:.45}",
        "#door-link-panel .dlp-status{margin-top:10px;line-height:1.4}",
        "#door-link-panel .dlp-status p{margin:4px 0}",
        "#door-link-panel .dlp-warn{color:#ffb86c}",
        "#door-link-panel .dlp-ok{color:#6fcf97}",
        "#door-link-panel .dlp-actions{display:flex;gap:8px;margin-top:12px;justify-content:flex-end}",
        "#door-link-panel button{background:#333;color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:6px;padding:6px 11px;cursor:pointer;font:inherit}",
        "#door-link-panel button:disabled{opacity:.4;cursor:default}",
        "#rd-notice{position:fixed;left:50%;top:104px;transform:translateX(-50%);z-index:99600;display:none;max-width:70vw;padding:9px 14px;border-radius:8px;background:rgba(0,0,0,.88);color:#fff;border:1px solid rgba(255,255,255,.25);font:13px Arial,sans-serif;line-height:1.35}",
        "#rd-notice.warn{border-color:#ffb86c}",
        "body:not(.editor-mode) #door-link-panel,body:not(.editor-mode) #rd-notice{display:none!important}"
    ].join("");
    document.head.appendChild(style);

    panel = document.createElement("div");
    panel.id = "door-link-panel";
    document.body.appendChild(panel);

    notice = document.createElement("div");
    notice.id = "rd-notice";
    document.body.appendChild(notice);

    // Klick ausserhalb schließt den Dialog; Escape ebenfalls
    document.addEventListener("mousedown", e => {
        if (panel.style.display !== "none" && !panel.contains(e.target)) RoomDesigner.closeDoorLinkPanel();
    }, true);
    document.addEventListener("keydown", e => {
        if (e.key === "Escape" && panel.style.display !== "none") RoomDesigner.closeDoorLinkPanel();
    });
    return { panel, notice };
}

function ensureFloorBadge() {
    let el = document.getElementById("floor-view-badge");
    if (el) return el;

    const style = document.createElement("style");
    style.textContent =
        "#floor-view-badge{position:fixed;left:262px;top:58px;z-index:99000;display:none;gap:10px;align-items:center;" +
        "padding:6px 10px;border-radius:8px;background:rgba(0,0,0,.65);color:#fff;font:12px Arial,sans-serif;max-width:60vw}" +
        "#floor-view-badge b{font-size:13px}#floor-view-badge small{opacity:.7}" +
        "#floor-view-badge button{background:#333;color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:6px;padding:4px 9px;cursor:pointer;font:inherit}" +
        "body:not(.editor-mode) #floor-view-badge{display:none!important}";
    document.head.appendChild(style);

    el = document.createElement("div");
    el.id = "floor-view-badge";
    el.innerHTML = "<b>Etagenansicht</b><small>Klick auf einen Raum = bearbeiten · Anker ziehen = Raum verschieben (angedockte Räume nur entlang der Wand)</small>";
    const fit = document.createElement("button");
    fit.type = "button";
    fit.textContent = "Einpassen";
    fit.title = "Ganze Etage in den sichtbaren Bereich einpassen";
    fit.addEventListener("click", () => RoomDesigner.centerViewOnFloor());
    el.appendChild(fit);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Nur diesen Raum";
    btn.addEventListener("click", () => RoomDesigner.exitFloorView());
    el.appendChild(btn);
    document.body.appendChild(el);
    return el;
}

// Raum-Verschieben auch beenden, wenn die Maus außerhalb des Canvas losgelassen wird
window.addEventListener("mouseup", () => { if (RoomDesigner.draggingRoom) RoomDesigner.endRoomDrag(); });

// Editor schließen -> Etagenansicht verlassen und alles Flüchtige zurücksetzen (insbesondere das Kontextmenü)
document.getElementById("editor-close-btn")?.addEventListener("click", () => {
    RoomDesigner.exitFloorView({ silent: true });
    RoomDesigner.closeDoorLinkPanel();
    RoomDesigner.cancelWindowHingeSetting();
    RoomDesigner.resetEditorTransient();
});

// Falls diese Methoden im bisherigen Code fehlten (wurden an mehreren Stellen aufgerufen):
if (typeof RoomDesigner.clearCanvas !== "function") {
    RoomDesigner.clearCanvas = function () {
        this.points = [];
        this.walls = [];
        this.doors = [];
        this.windows = [];
        this.clearRoomObjects();
        this.isClosed = false;
        this.selectedPoint = null;
        this.isDragging = false;
        window.hit = null;
        this.render();
    };
}
if (typeof RoomDesigner.clear !== "function") {
    RoomDesigner.clear = function () { this.clearCanvas(); };
}

// ------------------------------------------------------------
// Sidebar "Elemente & Werkzeuge": Möbel, Elektrogeräte/Lampen, Smart-Container, Garten, Fenster
// (data-type="furniture_sofa", "window_doppelt" usw. in index.html)
// ------------------------------------------------------------
document.querySelectorAll(".item[data-type]").forEach(item => {
    const key = item.getAttribute("data-type");

    if (ROOM_OBJECT_CATALOG[key]) {
        item.addEventListener("click", () => {
            document.querySelectorAll(".item").forEach(i => i.classList.remove("active"));
            item.classList.add("active");
            RoomDesigner.setTool("object", key);
        });
    }

    if (WINDOW_SIDEBAR_KEYS[key]) {
        item.addEventListener("click", () => {
            document.querySelectorAll(".item").forEach(i => i.classList.remove("active"));
            item.classList.add("active");
            RoomDesigner.setTool("window", WINDOW_SIDEBAR_KEYS[key]);
        });
    }

    if (key === "window_rolladen") {
        item.addEventListener("click", () => {
            RoomDesigner.windowRolladen = !RoomDesigner.windowRolladen;
            item.textContent = RoomDesigner.windowRolladen ? "Rolladen: an ✓" : "Rolladen (optional)";
            item.style.borderLeft = RoomDesigner.windowRolladen ? "3px solid #ffb86c" : "";
        });
    }
});

// Escape bricht eine begonnene Platzierung ab bzw. behält beim Festlegen des Fenster-Anschlags die bisherigen Werte
document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    if (RoomDesigner.mode === "objects") {
        RoomDesigner.cancelRoomObjectPlacement();
        RoomDesigner.render();
    }
    if (RoomDesigner.mode === "setWindowHinge") RoomDesigner.cancelWindowHingeSetting();
    RoomDesigner.cancelPlacementModes();
});


// ============================================================================
// Undo / Redo
// ----------------------------------------------------------------------------
// Der Verlauf merkt sich ganze Projektstände. Er meldet sich bei JEDEM Speichern des Projekts (saveProject) und prüft
// selbst, ob sich gegenüber dem letzten Stand etwas Sichtbares geändert hat (Zahlen auf 0,01 gerundet, leere Felder
// und null zählen nicht). So werden alle bisherigen und künftigen Bearbeitungen automatisch erfasst.
//  - bis zu 50 Schritte (und höchstens ca. 30 MB), ältere fallen weg
//  - Änderungen, die innerhalb von 250 ms im selben Raum erfolgen, bilden einen Schritt
//  - Undo/Redo betrifft das gesamte Projekt; jeder Schritt merkt sich den Raum, in dem die Änderung stattfand
//  - liegt dieser Raum nicht im AKTIVEN Raum (auch nicht in der Etagenansicht), wird vorher in einem eigenen Dialog gefragt;
//    bei Ja wird zum Raum gesprungen. Der Knopf trägt dann einen orangen Punkt.
//  - Hover über Undo/Redo zeigt, was der nächste Schritt bewirkt (Beschreibung, Raum, Hinweis, Schrittzahl)
// ============================================================================
window.EditorHistory = {
    MAX_STEPS: 50,
    MAX_CHARS: 30000000,
    COALESCE_MS: 250,

    states: [],      // vollständige Projektstände (JSON); states[index] = aktueller Stand
    keys: [],        // Vergleichsschlüssel je Stand (normalisiert)
    rooms: [],       // Raum-IDs je Stand
    metas: [],       // metas[i] beschreibt den Schritt zwischen states[i] und states[i+1]
    index: -1,
    pid: null,
    applying: false,

    _hash(str) {
        let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
        for (let i = 0; i < str.length; i++) {
            const ch = str.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 2654435761);
            h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return 4294967296 * (2097151 & h2) + (h1 >>> 0);
    },

    _norm(k, v) {
        if (k === "roomId") return undefined;                     // wird beim Speichern automatisch ergänzt: keine Benutzeränderung
        if (v === null) return undefined;
        if (Array.isArray(v) && v.length === 0) return undefined;
        if (typeof v === "number") return Math.round(v * 100) / 100;
        return v;
    },

    // Projekt ohne reine Anzeigedaten (ui) und ohne Änderungszeit
    _copy() {
        const c = {};
        Object.keys(project).forEach(k => { if (k !== "ui") c[k] = project[k]; });
        if (project.meta) c.meta = Object.assign({}, project.meta, { modified: 0 });
        return c;
    },

    snapshot() { return JSON.stringify(this._copy()); },

    keyOf() {
        const str = JSON.stringify(this._copy(), (k, v) => this._norm(k, v));
        return this._hash(str) + ":" + str.length;
    },

    roomIds() { return Object.keys(project.rooms || {}).map(String); },

    ensure() {
        if (!project?.meta?.id) return false;
        if (this.pid !== project.meta.id || this.index < 0) this.reset();
        return true;
    },

    reset() {
        const s = this.snapshot();
        this.states = [s];
        this.keys = [this.keyOf()];
        this.rooms = [this.roomIds()];
        this.metas = [];
        this.index = 0;
        this.pid = project?.meta?.id ?? null;
        this.updateButtons();
    },

    isClean() {
        return !!project?.meta?.id && this.pid === project.meta.id && this.index >= 0 && this.keyOf() === this.keys[this.index];
    },

    // Aktuellen Stand als neuen Ausgangspunkt übernehmen (ohne Schritt)
    rebase() {
        if (this.index < 0) return;
        this.states[this.index] = this.snapshot();
        this.keys[this.index] = this.keyOf();
        this.rooms[this.index] = this.roomIds();
    },

    // Wird bei jedem saveProject() aufgerufen
    capture() {
        if (this.applying) return;
        if (!project?.meta?.id) return;
        if (this.pid !== project.meta.id || this.index < 0) { this.reset(); return; }

        const key = this.keyOf();
        if (key === this.keys[this.index]) return;           // nichts Sichtbares geändert (z. B. nur Normalisierung)

        const now = this.snapshot();
        const t = Date.now();
        const prevRooms = this.rooms[this.index], nowRooms = this.roomIds();
        const deleted = prevRooms.find(r => !nowRooms.includes(r));
        const created = nowRooms.find(r => !prevRooms.includes(r));
        const act = activeRoomId ? String(activeRoomId) : null;
        const meta = { roomBefore: deleted || act, roomAfter: created || act, time: t, simple: !deleted && !created };

        // gleiche Aktion in kurzer Folge im selben Raum (z. B. Fenster setzen + Anschlag): ein Schritt
        const last = this.metas[this.index - 1];
        if (this.index > 0 && this.index === this.states.length - 1 && last && last.simple && meta.simple &&
            last.roomAfter === act && (t - last.time) < this.COALESCE_MS) {
            this.states[this.index] = now;
            this.keys[this.index] = key;
            this.rooms[this.index] = nowRooms;
            last.time = t;
            this.updateButtons();
            return;
        }

        this.states.length = this.index + 1;
        this.keys.length = this.index + 1;
        this.rooms.length = this.index + 1;
        this.metas.length = this.index;
        this.states.push(now);
        this.keys.push(key);
        this.rooms.push(nowRooms);
        this.metas.push(meta);
        this.index++;
        this._trim();
        this.updateButtons();
    },

    _trim() {
        const total = () => this.states.reduce((s, x) => s + x.length, 0);
        while (this.states.length > 2 && (this.states.length - 1 > this.MAX_STEPS || total() > this.MAX_CHARS)) {
            this.states.shift(); this.keys.shift(); this.rooms.shift(); this.metas.shift();
            this.index--;
        }
    },

    // Nach jedem Laden eines Raums in den Editor (importToEditor). clean = Projekt war vorher unverändert gegenüber dem
    // letzten Stand: Änderungen durch das Laden (z. B. Abgleich verbundener Türen) sind dann keine Benutzeränderung.
    afterImport(clean) {
        if (this.applying) return;
        if (!project?.meta?.id) return;
        if (this.pid !== project.meta.id || this.index < 0) { this.reset(); return; }
        if (clean) this.rebase();
        this.updateButtons();
    },

    undoSteps() { return this.index > 0 ? this.index : 0; },
    redoSteps() { return this.index >= 0 ? this.states.length - 1 - this.index : 0; },

    // ------------------------------------------------------------------
    // Beschreibung eines Schritts (aus dem Vergleich zweier Projektstände)
    // ------------------------------------------------------------------
    _kind: { doors: "Tür", windows: "Fenster", furniture: "Möbel", devices: "Gerät", smartContainers: "Smart-Container", garden: "Gartenelement" },
    _kinds: { doors: "Türen", windows: "Fenster", furniture: "Möbel", devices: "Geräte", smartContainers: "Smart-Container", garden: "Gartenelemente" },

    _elemName(list, o) {
        if (!o) return "Element";
        if (o.customName) return String(o.customName);
        const t = String(o.type || "");
        if (list === "doors") return (typeof DOOR_LABELS !== "undefined" && DOOR_LABELS[t]) || t || "Tür";
        if (list === "windows") return (typeof WINDOW_TYPES !== "undefined" && WINDOW_TYPES[t] && WINDOW_TYPES[t].label) || "Fenster";
        const d = typeof roomObjectDef === "function" ? roomObjectDef(t) : null;
        return (d && d.label) || t || "Element";
    },

    // Kurztext zu einer Änderung an einem vorhandenen Element
    _changeText(list, A, B, nv) {
        const kind = this._kind[list], name = this._elemName(list, B);
        const diff = k => nv(A[k]) !== nv(B[k]);
        const d = [];
        if (diff("isOpen")) d.push(B.isOpen ? "geöffnet" : "geschlossen");
        if (list === "devices" && diff("state")) {
            const sa = A.state || {}, sb = B.state || {};
            if (!!sa.on !== !!sb.on) d.push(sb.on ? "eingeschaltet" : "ausgeschaltet");
            else if (nv(sa.brightness) !== nv(sb.brightness)) d.push("Helligkeit geändert");
            else d.push("Zustand geändert");
        }
        if (!!A.hasRolladen !== !!B.hasRolladen) d.push(B.hasRolladen ? "Rolladen hinzugefügt" : "Rolladen entfernt");
        else if (diff("rolladenPos")) d.push("Rolladen " + (typeof rolladenLabel === "function" ? rolladenLabel(Number(B.rolladenPos) || 0) : "geändert"));
        if (diff("hinge") || diff("side") || diff("hingeAngle")) d.push(list === "windows" ? "Anschlag/Öffnungsrichtung geändert" : "Scharnier geändert");
        if (diff("width") || (list !== "doors" && list !== "windows" && diff("height"))) d.push(list === "doors" || list === "windows" ? "Breite geändert" : "Größe geändert");
        if (diff("rotation")) d.push("gedreht");
        if (diff("customName")) {
            const oldName = this._elemName(list, A);
            if (d.length === 0 && !diff("x") && !diff("y")) return kind + " umbenannt: „" + oldName + "“ → „" + name + "“";
            d.push("umbenannt");
        }
        if (diff("connectsToRoom") || diff("primaryRoomId")) d.push("Türverbindung geändert");
        if (diff("design")) d.push("Design geändert");
        if (diff("type")) d.push("Typ geändert");
        if (diff("color")) d.push("Farbe geändert");
        if (diff("linkedObjectId") || diff("deviceBindings") || diff("capabilities")) d.push("Zuordnung geändert");
        if (!d.length && (diff("x") || diff("y") || diff("t") || diff("wallIndex"))) d.push("verschoben");
        if (!d.length) d.push("geändert");
        return kind + " „" + name + "“ " + d.join(", ");
    },

    // a = älterer, b = neuerer Stand (geparste Projekte) -> kurzer deutscher Text, was sich geändert hat
    _describe(a, b) {
        const nv = v => stableJson(JSON.parse(JSON.stringify(v === undefined ? null : v, (k, x) => this._norm(k, x)) ?? "null"));
        const R = v => Math.round((Number(v) || 0) * 100) / 100;
        const out = [];
        const add = t => { if (t && !out.includes(t)) out.push(t); };
        const lists = ["doors", "windows", "furniture", "devices", "smartContainers", "garden"];

        if ((a.meta && a.meta.name || "") !== (b.meta && b.meta.name || "")) add("Projekt umbenannt");

        const fa = a.floors || {}, fb = b.floors || {};
        new Set([...Object.keys(fa), ...Object.keys(fb)]).forEach(id => {
            if (!fa[id]) add("Etage „" + (fb[id].name || "Etage") + "“ angelegt");
            else if (!fb[id]) add("Etage „" + (fa[id].name || "Etage") + "“ gelöscht");
            else if ((fa[id].name || "") !== (fb[id].name || "")) add("Etage umbenannt: „" + (fa[id].name || "Etage") + "“ → „" + (fb[id].name || "Etage") + "“");
        });

        // Reihenfolge der Etagen (Schlüsselfolge in project.floors) und der Räume innerhalb einer Etage
        {
            const oa = Object.keys(fa).filter(id => fb[id]), ob = Object.keys(fb).filter(id => fa[id]);
            if (oa.join("|") !== ob.join("|")) add("Etagen neu angeordnet");
            ob.forEach(id => {
                const xa = (fa[id].rooms || []).filter(r => (fb[id].rooms || []).includes(r));
                const xb = (fb[id].rooms || []).filter(r => (fa[id].rooms || []).includes(r));
                if (xa.join("|") !== xb.join("|")) add("Räume in „" + (fb[id].name || "Etage") + "“ neu angeordnet");
            });
        }

        const ra = a.rooms || {}, rb = b.rooms || {};
        const movedRooms = [];
        const posKeys = ["x", "y", "t", "wallIndex"];
        const posOnly = (A, B) => {
            const strip = o => { const c = Object.assign({}, o); posKeys.forEach(k => delete c[k]); return c; };
            return nv(strip(A)) === nv(strip(B));
        };
        new Set([...Object.keys(ra), ...Object.keys(rb)]).forEach(id => {
            const A = ra[id], B = rb[id];
            if (!A && B) { add("Raum „" + (B.name || "Raum") + "“ angelegt"); return; }
            if (A && !B) { add("Raum „" + (A.name || "Raum") + "“ gelöscht"); return; }
            const rn = B.name || "Raum";
            if ((A.name || "") !== (B.name || "")) add("Raum umbenannt: „" + (A.name || "Raum") + "“ → „" + rn + "“");
            if (String(A.floorId) !== String(B.floorId)) add("Raum „" + rn + "“ in eine andere Etage verschoben");
            const pa = Array.isArray(A.points) ? A.points : [], pb = Array.isArray(B.points) ? B.points : [];
            let roomMoved = false;
            if (nv(pa) !== nv(pb)) {
                roomMoved = pa.length === pb.length && pa.length > 0;
                if (roomMoved) {
                    const dx = R(pb[0].x - pa[0].x), dy = R(pb[0].y - pa[0].y);
                    roomMoved = pa.every((p, i) => R(pb[i].x - p.x) === dx && R(pb[i].y - p.y) === dy);
                }
                if (roomMoved) movedRooms.push(rn); else add("Form von Raum „" + rn + "“ geändert");
            }
            if (!!A.isClosed !== !!B.isClosed) add("Raum „" + rn + "“ " + (B.isClosed ? "geschlossen" : "geöffnet"));
            if ((A.color || "") !== (B.color || "")) add("Raumfarbe von „" + rn + "“ geändert");

            lists.forEach(l => {
                const mapOf = room => { const m = {}; (Array.isArray(room[l]) ? room[l] : []).forEach((o, i) => { if (o && typeof o === "object") m[o.id || ("#" + i)] = o; }); return m; };
                const ma = mapOf(A), mb = mapOf(B);
                const added = [], removed = [], changed = [];
                Object.keys(mb).forEach(k => { if (!ma[k]) added.push(mb[k]); else if (nv(ma[k]) !== nv(mb[k])) changed.push([ma[k], mb[k]]); });
                Object.keys(ma).forEach(k => { if (!mb[k]) removed.push(ma[k]); });
                const many = (arr, verb) => arr.length === 1
                    ? this._kind[l] + " „" + this._elemName(l, arr[0]) + "“ " + verb
                    : arr.length + " " + this._kinds[l] + " " + verb;
                if (added.length) add(many(added, "hinzugefügt"));
                if (removed.length) add(many(removed, "entfernt"));
                changed.forEach(c => {
                    if (roomMoved && posOnly(c[0], c[1])) return;          // wandert mit dem Raum: nicht einzeln aufführen
                    add(this._changeText(l, c[0], c[1], nv));
                });
            });
        });

        if (movedRooms.length) {
            out.unshift(movedRooms.length === 1 ? "Raum „" + movedRooms[0] + "“ verschoben" : "Räume " + movedRooms.map(n => "„" + n + "“").join(", ") + " verschoben");
        }
        if (!out.length) add("Änderung am Projekt");
        return out.slice(0, 2).join("; ") + (out.length > 2 ? " … und " + (out.length - 2) + " weitere Änderung" + (out.length - 2 === 1 ? "" : "en") : "");
    },

    // Muss vor diesem Schritt gefragt werden? (Der Schritt betrifft einen anderen als den aktiven Raum.) Ohne Zustand zu parsen.
    _needsAsk(dir) {
        if (this.index < 0 || !activeRoomId) return false;
        const target = this.index + dir;
        if (target < 0 || target >= this.states.length) return false;
        const m = this.metas[dir < 0 ? this.index - 1 : this.index];
        const rid = m ? String((dir < 0 ? m.roomBefore : m.roomAfter) ?? "") : "";
        return !!rid && String(activeRoomId) !== rid && (this.rooms[target] || []).includes(rid);
    },

    // Informationen zum nächsten Schritt (dir = -1 Rückgängig, +1 Wiederholen) oder null
    stepInfo(dir) {
        if (!this.ensure()) return null;
        const target = this.index + dir;
        if (target < 0 || target >= this.states.length) return null;
        const older = dir < 0 ? this.index - 1 : this.index;
        const meta = this.metas[older];
        let from, to;
        try { from = JSON.parse(this.states[older]); to = JSON.parse(this.states[older + 1]); } catch (err) { return null; }
        const after = dir < 0 ? from : to;                         // so sieht das Projekt nach dem Klick aus
        const roomId = String((dir < 0 ? meta.roomBefore : meta.roomAfter) ?? "");
        const tRoom = roomId && after.rooms ? after.rooms[roomId] : null;
        const floor = tRoom ? after.floors && after.floors[tRoom.floorId] : null;
        return {
            dir: dir, target: target, desc: this._describe(from, to),
            roomId: tRoom ? roomId : null, roomName: tRoom ? (tRoom.name || "Raum") : null, floorName: floor ? floor.name : null,
            other: !!tRoom && !!activeRoomId && String(activeRoomId) !== roomId
        };
    },

    // ------------------------------------------------------------------
    // Knöpfe, Hover-Info und Rückfrage-Dialog
    // ------------------------------------------------------------------
    updateButtons() {
        const set = (id, n, dir) => {
            const b = document.getElementById(id);
            if (!b) return;
            const off = n === 0;
            b.classList.toggle("eh-off", off);
            b.setAttribute("aria-disabled", off ? "true" : "false");
            b.classList.toggle("eh-other", !off && this._needsAsk(dir));
            b.removeAttribute("title");                                  // die Hover-Info übernimmt die eigene Anzeige
            b.setAttribute("aria-label", dir < 0 ? "Rückgängig" : "Wiederholen");
        };
        set("editor-undo-btn", this.undoSteps(), -1);
        set("editor-redo-btn", this.redoSteps(), 1);
        if (this._tipFor) this.showTip(this._tipFor);                    // geöffnete Hover-Info aktualisieren
    },

    ensureUi() {
        if (this._ui) return this._ui;
        const st = document.createElement("style");
        st.textContent = [
            "#eh-tip{position:fixed;z-index:2147483000;display:none;max-width:340px;box-sizing:border-box;padding:9px 12px;border-radius:8px;background:rgba(10,10,10,.96);color:#fff;border:1px solid rgba(255,255,255,.22);font:12.5px/1.4 Arial,sans-serif;box-shadow:0 6px 22px rgba(0,0,0,.6);pointer-events:none}",
            "#eh-tip .eh-t{font-weight:700;margin-bottom:2px}#eh-tip .eh-d{margin:2px 0 4px}#eh-tip .eh-r{opacity:.8}",
            "#eh-tip .eh-w{margin-top:5px;color:#ffb86c}#eh-tip .eh-k{margin-top:6px;font-size:11px;opacity:.6}",
            "#eh-modal{position:fixed;inset:0;z-index:2147483001;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.55)}",
            "#eh-modal .eh-card{width:430px;max-width:92vw;box-sizing:border-box;padding:18px 20px;border-radius:12px;background:#151515;color:#fff;border:1px solid rgba(255,184,108,.55);font:14px/1.45 Arial,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.7)}",
            "#eh-modal h3{margin:0 0 10px;font-size:16px;color:#ffb86c}#eh-modal p{margin:6px 0}#eh-modal .eh-desc{padding:7px 10px;border-radius:6px;background:rgba(255,255,255,.08)}",
            "#eh-modal .eh-actions{display:flex;gap:10px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap}",
            "#eh-modal button{background:#2b2b2b;color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:7px;padding:8px 14px;cursor:pointer;font:inherit}",
            "#eh-modal button.eh-yes{background:#ffb86c;color:#1b1b1b;border-color:#ffb86c;font-weight:700}",
            "body:not(.editor-mode) #eh-tip,body:not(.editor-mode) #eh-modal{display:none!important}"
        ].join("");
        document.head.appendChild(st);

        const tip = document.createElement("div");
        tip.id = "eh-tip";
        tip.setAttribute("role", "tooltip");
        document.body.appendChild(tip);

        const modal = document.createElement("div");
        modal.id = "eh-modal";
        modal.setAttribute("role", "dialog");
        modal.setAttribute("aria-modal", "true");
        const card = document.createElement("div");
        card.className = "eh-card";
        modal.appendChild(card);
        document.body.appendChild(modal);

        // Tastatur: Enter = Ja, Escape = Abbrechen (solange der Dialog offen ist, gelten keine anderen Kürzel)
        document.addEventListener("keydown", e => {
            if (!this._modalOpen) return;
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.closeModal(); }
            else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); this._modalAnswer(true); }
            else if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) { e.preventDefault(); e.stopPropagation(); }
        }, true);
        modal.addEventListener("mousedown", e => { if (e.target === modal) this.closeModal(); });

        this._ui = { tip, modal, card };
        return this._ui;
    },

    showTip(dir) {
        const ui = this.ensureUi();
        const btn = document.getElementById(dir < 0 ? "editor-undo-btn" : "editor-redo-btn");
        if (!btn || !document.body.classList.contains("editor-mode")) return;
        this._tipFor = dir;
        const n = dir < 0 ? this.undoSteps() : this.redoSteps();
        const tip = ui.tip;
        tip.replaceChildren();
        const line = (cls, text) => { const d = document.createElement("div"); d.className = cls; d.textContent = text; tip.appendChild(d); };
        if (!n) {
            line("eh-t", dir < 0 ? "Nichts zum Rückgängigmachen" : "Nichts zum Wiederholen");
        } else {
            const info = this.stepInfo(dir);
            line("eh-t", dir < 0 ? "Rückgängig machen:" : "Wiederholen:");
            line("eh-d", info ? info.desc : "Letzte Änderung");
            if (info && info.roomName) line("eh-r", "Raum: " + info.roomName + (info.floorName ? " (" + info.floorName + ")" : ""));
            if (info && info.other) {
                const cur = project.rooms && project.rooms[activeRoomId] ? project.rooms[activeRoomId].name : null;
                line("eh-w", "⚠ Betrifft nicht den aktiven Raum" + (cur ? " „" + cur + "“" : "") + " – es wird vorher nachgefragt.");
            }
            line("eh-k", (dir < 0 ? "Strg+Z" : "Strg+Y") + " · " + n + (n === 1 ? " Schritt" : " Schritte") + " möglich");
        }
        tip.style.display = "block";
        const r = btn.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
        tip.style.left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) + "px";
        tip.style.top = Math.min(r.bottom + 8, window.innerHeight - h - 8) + "px";
    },

    hideTip() {
        this._tipFor = null;
        if (this._ui) this._ui.tip.style.display = "none";
    },

    // Rückfrage-Dialog (eigene Oberfläche statt confirm): opts = { title, lines[], desc, yes }
    ask(opts, onYes) {
        const ui = this.ensureUi();
        const card = ui.card;
        card.replaceChildren();
        const h = document.createElement("h3"); h.textContent = opts.title; card.appendChild(h);
        (opts.lines || []).forEach(t => { const p = document.createElement("p"); p.textContent = t; card.appendChild(p); });
        if (opts.desc) { const p = document.createElement("p"); p.className = "eh-desc"; p.textContent = opts.desc; card.appendChild(p); }
        const q = document.createElement("p"); q.textContent = opts.question; card.appendChild(q);
        const act = document.createElement("div"); act.className = "eh-actions";
        const no = document.createElement("button"); no.type = "button"; no.id = "eh-no"; no.textContent = "Abbrechen";
        const yes = document.createElement("button"); yes.type = "button"; yes.id = "eh-yes"; yes.className = "eh-yes"; yes.textContent = opts.yes;
        no.addEventListener("click", () => this.closeModal());
        yes.addEventListener("click", () => this._modalAnswer(true));
        act.appendChild(no); act.appendChild(yes); card.appendChild(act);
        this.hideTip();
        this._modalYes = onYes;
        this._modalOpen = true;
        ui.modal.style.display = "flex";
        yes.focus();
    },

    _modalAnswer(yes) {
        const fn = this._modalYes;
        this.closeModal();
        if (yes && typeof fn === "function") fn();
    },

    closeModal() {
        this._modalOpen = false;
        this._modalYes = null;
        if (this._ui) this._ui.modal.style.display = "none";
    },

    closeUi() {
        this._hover = null;
        this.hideTip();
        this.closeModal();
    },

    undo() { this._step(-1); },
    redo() { this._step(1); },

    _step(dir) {
        if (this._modalOpen) return;
        if (!this.ensure()) return;

        // Noch nicht gespeicherte Änderungen des angezeigten Raums zuerst sichern; sie bilden dann den obersten Schritt
        if (activeRoomId && project.rooms?.[activeRoomId]) {
            try { RoomDesigner.saveRoom(activeRoomId); } catch (err) { console.warn("[Verlauf] Sichern fehlgeschlagen", err); }
        }

        const target = this.index + dir;
        if (target < 0 || target >= this.states.length) {
            RoomDesigner.showNotice(dir < 0 ? "Nichts zum Rückgängigmachen." : "Nichts zum Wiederholen.");
            this.updateButtons();
            return;
        }

        const info = this.stepInfo(dir);
        if (!info) { console.warn("[Verlauf] Stand nicht lesbar"); return; }

        // Betrifft der Schritt einen anderen als den aktiven Raum (auch in der Etagenansicht): vorher in einem Dialog fragen
        if (info.other) {
            const undo = dir < 0;
            const cur = project.rooms?.[activeRoomId]?.name;
            const lines = [
                "Der Schritt, der " + (undo ? "rückgängig gemacht" : "wiederholt") + " werden soll, wurde im Raum „" + info.roomName + "“" +
                    (info.floorName ? " (" + info.floorName + ")" : "") + " vorgenommen" + (cur ? ", aktiv ist aber „" + cur + "“" : "") + "."
            ];
            if (RoomDesigner.floorMode && project.rooms?.[info.roomId] && String(project.rooms[info.roomId].floorId) === String(activeFloorId)) {
                lines.push("Der Raum ist in der Etagenansicht sichtbar, aber nicht aktiv.");
            }
            const idx0 = this.index, pid0 = this.pid;
            this.ask({
                title: "Änderung in einem anderen Raum",
                lines: lines,
                desc: "Änderung: " + info.desc,
                question: "Zu „" + info.roomName + "“ wechseln und die Änderung dort " + (undo ? "rückgängig machen" : "wiederholen") + "?",
                yes: "Wechseln und " + (undo ? "rückgängig machen" : "wiederholen")
            }, () => {
                if (this.index !== idx0 || this.pid !== pid0 || !project?.meta?.id) {
                    RoomDesigner.showNotice("Der Verlauf hat sich inzwischen geändert – bitte erneut versuchen.");
                    this.updateButtons();
                    return;
                }
                this._apply(target, info.roomId, dir);
            });
            return;
        }

        this._apply(target, info.roomId, dir);
    },

    _apply(target, roomId, dir) {
        this.applying = true;
        let shown = null;
        const hov = this._hover;                                  // Maus liegt evtl. noch auf dem Knopf
        try {
            RoomDesigner.resetEditorTransient();                      // Menü, Auswahl und begonnene Platzierungen verwerfen

            // Projektdaten an Ort und Stelle zurücksetzen (die Anzeige-Einstellungen "ui" bleiben)
            const data = JSON.parse(this.states[target]);
            const keepUi = project.ui;
            Object.keys(project).forEach(k => { if (k !== "ui") delete project[k]; });
            Object.assign(project, data);
            if (keepUi) project.ui = keepUi;
            if (project.meta) project.meta.modified = Date.now();

            // Anzuzeigender Raum: der der Änderung, sonst der aktuelle, sonst irgendein Raum der Etage
            let rid = roomId && project.rooms?.[roomId] ? roomId : null;
            if (!rid && activeRoomId && project.rooms?.[activeRoomId]) rid = String(activeRoomId);
            if (!rid) {
                const fl = project.floors?.[activeFloorId] || Object.values(project.floors || {})[0];
                rid = (fl?.rooms || []).map(String).find(r => project.rooms?.[r]) || Object.keys(project.rooms || {})[0] || null;
            }
            shown = rid ? project.rooms[rid] : null;

            RoomDesigner._floorCacheDirty = true;
            if (shown) {
                const floorChanged = String(shown.floorId) !== String(activeFloorId);
                activeFloorId = shown.floorId;
                activeRoomId = rid;
                if (RoomDesigner.floorMode) RoomDesigner._keepFloorView = !floorChanged;
                try { importToEditor(); } finally { RoomDesigner._keepFloorView = false; }
                if (RoomDesigner.floorMode && floorChanged) RoomDesigner.centerViewOnFloor();
            } else {
                activeRoomId = null;
                importToEditor();
            }

            renderEditorProjectSidebar();
            updateEditorTitle();
            RoomDesigner.render();
            saveProject();                                            // persistieren (ohne neuen Schritt)

            this.index = target;
            this.rebase();                                            // Normalisierungen beim Laden gehören zum Stand
        } finally {
            this.applying = false;
        }
        this._hover = hov;
        this.updateButtons();
        if (hov) this.showTip(hov);                                // Hover-Info zeigt jetzt den nächsten Schritt
        RoomDesigner.showNotice((dir < 0 ? "Rückgängig gemacht" : "Wiederholt") + (shown ? " – Raum „" + (shown.name || "Raum") + "“" : "") + ".");
    }
};

// Undo-/Redo-Knöpfe in der Titelleiste + Tastenkürzel (Strg+Z / Strg+Y bzw. Strg+Umschalt+Z)
(function () {
    const H = window.EditorHistory;
    const u = document.getElementById("editor-undo-btn"), r = document.getElementById("editor-redo-btn");
    const wire = (btn, dir) => {
        if (!btn) return;
        btn.addEventListener("click", () => {
            if (btn.classList.contains("eh-off")) return;                 // nichts zu tun (Knopf ist gedämpft)
            if (dir < 0) H.undo(); else H.redo();
        });
        btn.addEventListener("mouseenter", () => { H._hover = dir; H.showTip(dir); });   // Hover: was würde passieren?
        btn.addEventListener("focus", () => { H._hover = dir; H.showTip(dir); });
        btn.addEventListener("mouseleave", () => { H._hover = null; H.hideTip(); });
        btn.addEventListener("blur", () => { H._hover = null; H.hideTip(); });
    };
    wire(u, -1);
    wire(r, 1);
    H.updateButtons();

    document.addEventListener("keydown", e => {
        if (H._modalOpen) return;
        if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
        if (!document.body.classList.contains("editor-mode")) return;
        const el = document.activeElement;
        if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
        const k = String(e.key).toLowerCase();
        if (k === "z" && !e.shiftKey) { e.preventDefault(); H.undo(); }
        else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); H.redo(); }
    });
})();



// ============================================================================
// Linke Sidebar: Reihenfolge von Etagen und Räumen per Drag & Drop ändern
// ----------------------------------------------------------------------------
// Knopf ganz unten in der linken Sidebar ("Reihenfolge ändern"). Im Sortiermodus zeigt jede Etage und jeder Raum einen Griff (≡):
//   - Etage ziehen: verschiebt die ganze Etage samt Räumen (beim Ziehen klappt sie zu einer Zeile zusammen)
//   - Raum ziehen: ändert die Reihenfolge innerhalb seiner Etage (eine andere Etage ist kein Ziel; dafür gibt es "Raum verschieben")
// Gespeichert wird im Projekt: Reihenfolge der Etagen = Reihenfolge der Einträge in project.floors,
//                              Reihenfolge der Räume  = project.floors[id].rooms.
// Beides läuft mit dem Projekt durch saveProject() (Undo/Redo, JSON-Export, Projektwechsel, Neuladen) und gilt auch in der Ansicht.
// ============================================================================
(function () {
    "use strict";
    const state = { on: false, drag: null, raf: 0, scrollV: 0 };
    const listEl = () => document.getElementById("editor-location-list");
    const kindSel = kind => (kind === "room" ? ".room-entry" : ".floor-group");
    const idOf = (el, kind) => (kind === "room" ? el.dataset.roomId : el.dataset.floorId);

    function injectStyles() {
        if (document.getElementById("reorder-style")) return;
        const st = document.createElement("style");
        st.id = "reorder-style";
        st.textContent = [
            "body.editor-mode #editor-sidebar-left{display:flex;flex-direction:column;height:calc(100vh - 72px)}",      /* 100vh - 48px Kopfleiste - 24px Innenpolster: sonst ragt die Sidebar unten über das Fenster und der untere Knopf wäre abgeschnitten */
            "#editor-sidebar-left #editor-location-list{flex:1 1 auto;min-height:0;overflow-y:auto}",
            "#editor-left-footer{flex:none;margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,.12)}",
            "#btn-reorder{width:100%;box-sizing:border-box;padding:10px 12px;background:rgba(255,255,255,.08);color:#eee;border:1px solid rgba(255,255,255,.22);border-radius:6px;cursor:pointer;font:inherit;font-size:14px;letter-spacing:.3px;text-align:center}",
            "#btn-reorder:hover{background:rgba(255,255,255,.16)}",
            "#btn-reorder.active{background:rgba(74,144,226,.35);border-color:#4a90e2;color:#fff}",
            "#editor-left-hint{display:none;margin:0 0 8px;font-size:12px;line-height:1.35;opacity:.75;color:#ddd}",
            "#editor-sidebar-left.reorder-mode #editor-left-hint{display:block}",
            ".reorder-grip{display:none;flex:none;width:28px;height:28px;line-height:28px;margin-right:6px;text-align:center;border-radius:5px;background:rgba(255,255,255,.14);color:#e8e8e8;cursor:grab;touch-action:none;-webkit-user-select:none;user-select:none;font-size:17px}",
            "#editor-sidebar-left.reorder-mode .reorder-grip{display:inline-block}",
            "#editor-sidebar-left.reorder-mode .floor-menu,#editor-sidebar-left.reorder-mode .room-menu{display:none!important}",
            "#editor-sidebar-left.reorder-mode .floor-group .room-list{display:block}",
            ".reorder-dragging{outline:2px solid #4a90e2;outline-offset:1px;background:rgba(74,144,226,.2)!important;box-shadow:0 6px 18px rgba(0,0,0,.5)}",
            "#editor-sidebar-left .reorder-dragging .room-list{display:none!important}",
            "body.reorder-active{cursor:grabbing!important;-webkit-user-select:none;user-select:none}"
        ].join("\n");
        document.head.appendChild(st);
    }

    function makeGrip(kind) {
        const g = document.createElement("span");
        g.className = "reorder-grip";
        g.dataset.kind = kind;
        g.textContent = "≡";
        g.title = kind === "floor" ? "Etage mit allen Räumen verschieben" : "Raum innerhalb der Etage verschieben";
        g.setAttribute("aria-label", g.title);
        return g;
    }

    function decorate() {
        const list = listEl();
        if (!list) return;
        list.querySelectorAll(".floor-header .floor-left").forEach(left => { if (!left.querySelector(".reorder-grip")) left.insertBefore(makeGrip("floor"), left.firstChild); });
        list.querySelectorAll(".room-entry").forEach(entry => { if (!entry.querySelector(".reorder-grip")) entry.insertBefore(makeGrip("room"), entry.firstChild); });
    }
    window.__sidebarAfterRender = decorate;

    function orderOf(parent, kind) {
        return Array.from(parent.children).filter(c => c.matches(kindSel(kind))).map(c => idOf(c, kind));
    }

    function reposition(y) {
        const d = state.drag;
        if (!d) return;
        const sibs = Array.from(d.parent.children).filter(c => c !== d.el && c.matches(kindSel(d.kind)));
        let before = null;
        for (const sb of sibs) {
            const r = sb.getBoundingClientRect();
            if (y < r.top + r.height / 2) { before = sb; break; }
        }
        if (before) { if (before.previousElementSibling !== d.el) d.parent.insertBefore(d.el, before); }
        else if (d.parent.lastElementChild !== d.el) d.parent.appendChild(d.el);
    }

    function tick() {
        state.raf = 0;
        const d = state.drag;
        if (!d || !state.scrollV) return;
        listEl().scrollTop += state.scrollV;
        reposition(d.lastY);
        state.raf = requestAnimationFrame(tick);
    }
    function autoScroll(y) {
        const r = listEl().getBoundingClientRect(), edge = 36;
        state.scrollV = y < r.top + edge ? -Math.ceil((r.top + edge - y) / 4) : (y > r.bottom - edge ? Math.ceil((y - (r.bottom - edge)) / 4) : 0);
        if (state.scrollV && !state.raf) state.raf = requestAnimationFrame(tick);
    }

    function onDown(e) {
        if (!state.on || state.drag) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        const grip = e.target && e.target.closest ? e.target.closest(".reorder-grip") : null;
        if (!grip) return;
        const entry = grip.closest(".room-entry"), group = grip.closest(".floor-group");
        const kind = entry ? "room" : "floor", el = entry || group;
        if (!el) return;
        e.preventDefault();
        const parent = kind === "room" ? el.parentElement : listEl();
        state.drag = { kind: kind, el: el, parent: parent, pointerId: e.pointerId, startY: e.clientY, lastY: e.clientY, started: false, before: orderOf(parent, kind) };
    }
    function onMove(e) {
        const d = state.drag;
        if (!d || e.pointerId !== d.pointerId) return;
        d.lastY = e.clientY;
        if (!d.started) {
            if (Math.abs(e.clientY - d.startY) < 4) return;
            d.started = true;
            d.el.classList.add("reorder-dragging");
            document.body.classList.add("reorder-active");
        }
        e.preventDefault();
        reposition(e.clientY);
        autoScroll(e.clientY);
    }
    function onUp(e) {
        const d = state.drag;
        if (!d || e.pointerId !== d.pointerId) return;
        finish(e.type !== "pointercancel");
    }

    function finish(commit) {
        const d = state.drag;
        state.drag = null;
        state.scrollV = 0;
        if (state.raf) { cancelAnimationFrame(state.raf); state.raf = 0; }
        document.body.classList.remove("reorder-active");
        if (!d) return;
        d.el.classList.remove("reorder-dragging");
        if (!d.started) return;
        const after = orderOf(d.parent, d.kind);
        if (!commit || after.join("|") === d.before.join("|")) { renderEditorProjectSidebar(); return; }   // nichts geändert / abgebrochen: DOM zurücksetzen
        applyOrder(d.kind, d.parent, after);
    }

    function applyOrder(kind, parent, ids) {
        if (kind === "floor") {
            const old = project.floors || {}, keys = Object.keys(old);
            const order = ids.filter(id => old[id]).concat(keys.filter(k => !ids.includes(k)));
            const next = {};
            order.forEach(k => { next[k] = old[k]; });
            project.floors = next;                                   // Reihenfolge der Etagen = Reihenfolge der Einträge
        } else {
            const grp = parent.closest(".floor-group"), fl = grp && project.floors ? project.floors[grp.dataset.floorId] : null;
            if (!fl) { renderEditorProjectSidebar(); return; }
            const cur = Array.isArray(fl.rooms) ? fl.rooms : [];
            fl.rooms = ids.filter(id => cur.includes(id)).concat(cur.filter(id => !ids.includes(id)));
        }
        try { if (typeof RoomDesigner !== "undefined") RoomDesigner._floorCacheDirty = true; } catch (err) { /* ignore */ }
        saveProject();                                                // persistiert; Undo/Redo merkt sich den Schritt
        renderEditorProjectSidebar();
        try { if (typeof RoomDesigner !== "undefined") RoomDesigner.render(); } catch (err) { /* ignore */ }
    }

    function setMode(on) {
        state.on = !!on;
        const sb = document.getElementById("editor-sidebar-left");
        if (sb) sb.classList.toggle("reorder-mode", state.on);
        const btn = document.getElementById("btn-reorder");
        if (btn) { btn.classList.toggle("active", state.on); btn.textContent = state.on ? "✓ Fertig" : "⇅ Reihenfolge ändern"; btn.setAttribute("aria-pressed", state.on ? "true" : "false"); }
        if (state.on) decorate(); else finish(false);
    }

    function ensureUi() {
        injectStyles();
        const sb = document.getElementById("editor-sidebar-left");
        if (!sb || document.getElementById("editor-left-footer")) return;
        const f = document.createElement("div");
        f.id = "editor-left-footer";
        const hint = document.createElement("div");
        hint.id = "editor-left-hint";
        hint.textContent = "Mit dem Griff ≡ ziehen: Etagen (samt Räumen) oder Räume innerhalb ihrer Etage neu anordnen.";
        const b = document.createElement("button");
        b.type = "button"; b.id = "btn-reorder"; b.textContent = "⇅ Reihenfolge ändern";
        b.title = "Etagen und Räume per Drag & Drop neu anordnen";
        b.addEventListener("click", () => setMode(!state.on));
        f.appendChild(hint); f.appendChild(b); sb.appendChild(f);
    }

    function init() {
        ensureUi();
        if (init.done) return;
        init.done = true;
        document.addEventListener("pointerdown", onDown, true);
        document.addEventListener("pointermove", onMove, { passive: false });
        document.addEventListener("pointerup", onUp, true);
        document.addEventListener("pointercancel", onUp, true);
        // Im Sortiermodus lösen Klicks auf Zeilen nichts aus (kein Raumwechsel, kein Auf-/Zuklappen)
        document.addEventListener("click", e => {
            if (!state.on) return;
            const l = listEl();
            if (l && l.contains(e.target) && !e.target.closest(".reorder-grip")) { e.stopPropagation(); e.preventDefault(); }
        }, true);
        document.addEventListener("keydown", e => { if (e.key === "Escape" && state.drag) finish(false); });
        document.getElementById("editor-close-btn")?.addEventListener("click", () => setMode(false));
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
    window.EditorReorder = { setMode: setMode, isOn: () => state.on };
})();


// ============================================================================
// Rechte Sidebar: Hauptkategorien und Unterkategorien bleiben oben stehen, der Inhalt scrollt darunter
// ----------------------------------------------------------------------------
//   - Hauptkategorien STAPELN sich: Jede Hauptkategorie bleibt beim Erreichen des oberen Randes stehen und scrollt nicht hinaus.
//     Stößt die nächste Hauptkategorie an, bleibt sie direkt UNTER der vorherigen stehen (die vorherige bleibt oben).
//   - Die Unterkategorie (z. B. "Wohnen") bleibt direkt unter dem Stapel stehen, bis die nächste Unterkategorie sie ablöst.
//   - Klick auf eine Unterkategorie springt zu deren erstem Eintrag.
//   - Klick auf eine Hauptkategorie: geschlossen -> öffnen und zum ersten Eintrag springen; offen und oben festgeklebt ->
//     zum ersten Eintrag springen; offen und nicht festgeklebt -> wie bisher einklappen.
// Technik: Reines CSS "position: sticky" (flüssig auch auf Tablets). Dafür sind Kopf und Inhalt Geschwister im Scrollbereich
// ("display: contents" an .category); JS berechnet nur die Stapelhöhe je Kategorie (--stack) und setzt Sprungziele.
// ============================================================================
(function () {
    "use strict";
    const CONT = "editor-sidebar-content";
    const SEL = "#" + CONT;
    const contEl = () => document.getElementById(CONT);

    function injectStyles() {
        if (document.getElementById("sticky-cat-style")) return;
        const st = document.createElement("style");
        st.id = "sticky-cat-style";
        st.textContent = [
            SEL + " .category{display:contents}",
            SEL + " .cat-anchor{height:0;margin:0;padding:0;border:0;pointer-events:none}",                       /* Marke an der natürlichen Position des Kopfes */
            SEL + " .cat-gap{height:14px}",                                                                          /* Abstand zwischen den Kategorien (vorher margin-bottom von .category) */
            SEL + " .category > .category-header{position:sticky;top:calc(var(--stack,0px) - var(--cat-pad,16px));z-index:6;background:#1c0606!important}",
            SEL + " .item-group{position:relative}",
            SEL + " .item-subhead{position:sticky;top:calc(var(--stack2,42px) - var(--cat-pad,16px));z-index:5;margin:0 0 4px!important;padding:7px 10px!important;background:#120404;border-bottom:1px solid rgba(255,0,0,.2);border-radius:4px;pointer-events:auto!important;cursor:pointer;opacity:1!important;color:#f0c8c8}",
            SEL + " .item-subhead:hover{color:#fff;background:#210808}"
        ].join("\n");
        document.head.appendChild(st);
    }

    // Einmalig: Marke vor jeden Kopf, Abstand hinter jede Kategorie, Unterkategorie + Einträge zu einem Block fassen
    function prepare() {
        document.querySelectorAll(SEL + " .category").forEach(cat => {
            if (cat.dataset.prepared) return;
            cat.dataset.prepared = "1";
            const head = cat.querySelector(":scope > .category-header"), content = cat.querySelector(":scope > .category-content");
            if (!head) return;
            const a = document.createElement("div"); a.className = "cat-anchor"; cat.insertBefore(a, head);
            const g = document.createElement("div"); g.className = "cat-gap"; cat.appendChild(g);
            if (!content) return;
            let group = null;
            Array.from(content.children).forEach(k => {
                if (k.classList.contains("item-subhead")) { group = document.createElement("div"); group.className = "item-group"; content.insertBefore(group, k); group.appendChild(k); }
                else if (group) group.appendChild(k);
            });
        });
    }

    // Stapelhöhen: Hauptkategorie i klebt bei der Summe der Köpfe davor; ihre Unterkategorie direkt darunter
    function layout() {
        const c = contEl();
        if (!c) return;
        c.style.setProperty("--cat-pad", (parseFloat(getComputedStyle(c).paddingTop) || 0) + "px");    // Sticky misst ab dem Innenrand: Versatz ausgleichen
        c.querySelectorAll(".sidebar-panel").forEach(panel => {
            let acc = 0;
            Array.from(panel.children).filter(k => k.classList.contains("category")).forEach(cat => {
                const head = cat.querySelector(":scope > .category-header"), hh = head ? head.getBoundingClientRect().height : 0;       // gebrochene Höhen (z. B. 42,4 px) nicht runden: sonst überlappen sich die gestapelten Köpfe
                if (!hh) return;                                          // Panel ausgeblendet (anderer Tab): wird beim Umschalten neu berechnet
                cat.style.setProperty("--stack", acc + "px");
                cat.style.setProperty("--stack2", (acc + hh) + "px");
                acc += hh;
            });
        });
    }

    function geom(cat) {
        const c = contEl(), head = cat.querySelector(":scope > .category-header"), anc = cat.querySelector(":scope > .cat-anchor");
        return { ct: c.getBoundingClientRect().top, stack: parseFloat(cat.style.getPropertyValue("--stack")) || 0, h: head ? head.getBoundingClientRect().height : 0,
                 natural: (anc || head).getBoundingClientRect().top };
    }
    function scrollBy(delta) {
        const c = contEl();
        if (!c || Math.abs(delta) < 1) return;
        c.scrollTo({ top: c.scrollTop + delta, behavior: "smooth" });
    }
    function toCategory(cat) {                                            // Kopf an seine Stapelposition: erster Eintrag direkt darunter
        layout();
        const g = geom(cat);
        scrollBy(g.natural - (g.ct + g.stack));
    }
    function toGroup(sub) {                                               // Unterkategorie direkt unter den Stapel: erster Eintrag darunter
        const cat = sub.closest(".category");
        if (!cat) return;
        layout();
        const g = geom(cat), group = sub.closest(".item-group") || sub;
        scrollBy(group.getBoundingClientRect().top - (g.ct + g.stack + g.h));
    }

    function onClick(e) {
        const sub = e.target.closest && e.target.closest(".item-subhead");
        if (sub) { e.preventDefault(); e.stopPropagation(); toGroup(sub); return; }
        const head = e.target.closest && e.target.closest(".category-header");
        if (!head || !head.parentElement || !head.parentElement.classList.contains("category")) return;
        e.preventDefault(); e.stopPropagation();                         // verhindert das Umschalten in smarthome.data.js
        const cat = head.parentElement;
        layout();
        if (!cat.classList.contains("open")) { cat.classList.add("open"); toCategory(cat); return; }
        const g = geom(cat), stuck = g.natural <= g.ct + g.stack + 1;
        if (stuck) toCategory(cat); else cat.classList.remove("open");
    }

    function init() {
        injectStyles();
        prepare();
        layout();
        const c = contEl();
        if (!c || init.done) return;
        init.done = true;
        c.addEventListener("click", onClick, true);
        window.addEventListener("resize", layout);
        if (window.ResizeObserver) new ResizeObserver(layout).observe(c);        // auch wenn der Editor erst später eingeblendet wird
        document.querySelectorAll("#editor-sidebar-tabs button").forEach(b => b.addEventListener("click", () => setTimeout(layout, 0)));
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
// ============================================================================
// Versionsmarke: Die Hilfe ("Hilfe & Version" > Version) liest sie, um den Stand dieser Datei zu erkennen.
// 2.1 = Sidebars mit gestapelten Kategorien (rechts) und Sortiermodus (links), dazu Undo/Redo (EditorHistory).
// Beim nächsten funktionalen Ausbau der Sidebars die Nummer hier UND in smarthome.help.js ("expected") gemeinsam erhöhen.
// ============================================================================
window.EditorSidebar = { version: "2.1" };
