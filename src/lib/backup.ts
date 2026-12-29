// Export / import files. Version 3 holds everything Google Drive sync holds (popup data and the Swagger
// view data); version 1 files (popup data only) and Google Drive backups (version 2 and 3) are read too.
import {mergeSwaggerUi, readLocal, toCloud, writeLocal} from "@/lib/cloud-data";
import {cookieSyncKey, normalizeSnapshot, swaggerSyncKey} from "@/lib/sync";
import {isObject} from "@/lib/values";
import {Settings, SwaggerUiData, SyncEntity, SyncSnapshot} from "@/types/types";

export const EXPORT_VERSION = 3;

/** What a file holds: all of a snapshot, or the part of it the user selected (see backup-selection.ts). */
export type BackupData = Omit<SyncSnapshot, "settings"> & { settings?: Settings };

export type ImportMode = "merge" | "replace";

export interface ImportedFile {
    snapshot: BackupData;
    /** False for files from older versions that were exported without tokens, cookie values and logins. */
    hasSecrets: boolean;
}

/** The data an export can hold, and what an import is compared with: the same as the Google Drive copy, what is useful on another computer. */
export async function readExport(): Promise<SyncSnapshot> {
    return toCloud((await readLocal()).snapshot);
}

export function buildExport(data: BackupData): string {
    return JSON.stringify({name: "cookify", version: EXPORT_VERSION, exportedAt: new Date().toISOString(), ...data});
}

/** Storage key prefix of a saved API's state. */
export const API_STATE = "project:";

/** The states of the Swagger view: those of the saved APIs in `ui`, and those of all other pages. */
export function splitStates(ui: Pick<SwaggerUiData, "apis" | "states"> | undefined): { apis: SwaggerUiData["states"]; pages: SwaggerUiData["states"] } {
    const saved = new Set(((ui?.apis?.apis ?? []) as { id: string }[]).map((api) => API_STATE + api.id));
    const pick = (ofApi: boolean) => Object.fromEntries(Object.entries(ui?.states ?? {}).filter(([key]) => saved.has(key) === ofApi));
    return {apis: pick(true), pages: pick(false)};
}

function readSwaggerUi(value: unknown): SwaggerUiData | undefined {
    if (!isObject(value)) return undefined;
    const states = isObject(value.states)
        ? Object.fromEntries(Object.entries(value.states).filter(([, state]) => isObject(state))) as SwaggerUiData["states"]
        : {};
    return {
        prefs: isObject(value.prefs) ? value.prefs : undefined,
        apis: isObject(value.apis) && Array.isArray(value.apis.apis) ? value.apis as SwaggerUiData["apis"] : undefined,
        states,
    };
}

export function parseImport(text: string): ImportedFile {
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error("The file is not valid JSON.");
    }
    if (!isObject(data) || data.name !== "cookify") throw new Error("This is not a Cookify export file.");
    const version = typeof data.version === "number" ? data.version : 1;
    if (version > EXPORT_VERSION) throw new Error("This file was exported by a newer Cookify version.");
    // Google Drive backups keep the data under `snapshot`.
    const body = isObject(data.snapshot) ? data.snapshot : data;
    const snapshot = normalizeSnapshot({
        cookies: Array.isArray(body.cookies) ? body.cookies : [],
        swaggers: Array.isArray(body.swaggers) ? body.swaggers : [],
        settings: isObject(body.settings) ? body.settings as unknown as Settings : undefined,
    });
    return {
        snapshot: {...snapshot, settings: isObject(body.settings) ? snapshot.settings : undefined, swaggerUi: readSwaggerUi(body.swaggerUi)},
        hasSecrets: data.includesSecrets !== false,
    };
}

function replaceSwaggerUi(local: SwaggerUiData | undefined, imported: SwaggerUiData | undefined): SwaggerUiData | undefined {
    if (!local || !imported) return imported ?? local;
    const mine = splitStates(local);
    const hasApis = !!imported.apis?.apis.length;
    return {
        prefs: imported.prefs ?? local.prefs,
        apis: hasApis ? imported.apis : local.apis,
        states: {...mine.pages, ...(hasApis ? splitStates(imported).apis : mine.apis)},
    };
}

/** Replaces each kind of data (cookies, tokens, APIs, settings …) `imported` has something of; the others stay. */
function replaceData(local: SyncSnapshot, imported: BackupData): SyncSnapshot {
    return {
        cookies: imported.cookies.length ? imported.cookies : local.cookies,
        swaggers: imported.swaggers.length ? imported.swaggers : local.swaggers,
        settings: imported.settings ?? local.settings,
        swaggerUi: replaceSwaggerUi(local.swaggerUi, imported.swaggerUi),
    };
}

/** Lists the projects of all cookies and tokens: they can be imported without the settings that hold the list. */
function withItemProjects(snapshot: SyncSnapshot): SyncSnapshot {
    const used = [...snapshot.cookies, ...snapshot.swaggers].map((item) => item.project).filter((project): project is string => !!project);
    return {...snapshot, settings: {...snapshot.settings, projects: [...new Set([...snapshot.settings.projects, ...used])]}};
}

/** The item on this computer that `item` of a file is a version of: saved for the same thing, or renamed since. */
export function findMine<T extends SyncEntity>(items: T[], item: T, keyOf: (item: T) => string): T | undefined {
    return items.find((mine) => keyOf(mine) === keyOf(item)) ?? items.find((mine) => mine.id === item.id);
}

/** Puts `incoming` over `items`: in the place of the version that is here, new ones at the end. */
function overlay<T extends SyncEntity>(items: T[], incoming: T[], keyOf: (item: T) => string): T[] {
    const result = [...items];
    for (const item of incoming) {
        const mine = findMine(result, item, keyOf);
        if (mine) result[result.indexOf(mine)] = {...item, id: mine.id, order: mine.order};
        else result.push({...item, order: undefined});
    }
    return result;
}

/** Adds the items of `imported`; where one is here too, the imported version wins (see import-plan.ts). */
function mergeData(local: SyncSnapshot, imported: BackupData): SyncSnapshot {
    return {
        cookies: overlay(local.cookies, imported.cookies, cookieSyncKey),
        swaggers: overlay(local.swaggers, imported.swaggers, swaggerSyncKey),
        settings: imported.settings
            ? {...imported.settings, projects: [...new Set([...local.settings.projects, ...imported.settings.projects])], activeProject: local.settings.activeProject}
            : local.settings,
        swaggerUi: mergeSwaggerUi(local.swaggerUi, imported.swaggerUi, undefined, true),
    };
}

/** Writes the selected items of a file. Merge: see mergeData. Replace: see replaceData. */
export async function applyImport(imported: BackupData, mode: ImportMode): Promise<void> {
    const {all, snapshot: local} = await readLocal();
    const next = mode === "replace" ? replaceData(local, imported) : mergeData(local, imported);
    await writeLocal(withItemProjects(next), all);
}
