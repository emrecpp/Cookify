// What importing a file would do with each of its items: add it, nothing (already here), or a conflict the user decides.
import {API_STATE, findMine, ImportedFile} from "@/lib/backup";
import {apiId, apisOf, cookieId, tokenId} from "@/lib/backup-selection";
import {changeLevel} from "@/lib/cloud-data";
import {cookieSyncKey, swaggerSyncKey} from "@/lib/sync";
import {stableJson} from "@/lib/values";
import {SavedApi} from "@/swagger-ui/apis";
import {tokenInfo} from "@/swagger-ui/request";
import {CookieData, DEFAULT_SETTINGS, SwaggerData, SwaggerUiData, SyncEntity, SyncSnapshot} from "@/types/types";

/** Which version of a conflicting item to keep. */
export type ImportChoice = "mine" | "file";

export interface FieldChange {
    label: string;
    mine: string;
    file: string;
}

export interface ItemConflict {
    status: "conflict";
    changes: FieldChange[];
    /** The version changed last, when both have a date. */
    newer?: ImportChoice;
}

export type ItemPlan = { status: "new" } | { status: "same" } | ItemConflict;
/** By item id (see backup-selection.ts); the single groups (settings …) have no entry. */
export type ImportPlan = Record<string, ItemPlan>;

const EXCERPT = 40;

/** Long values (tokens) mostly differ far from their start: shows the part around the first difference. */
function excerpt(text: string, other: string): string {
    if (text.length <= EXCERPT) return text;
    let same = 0;
    while (same < text.length && text[same] === other[same]) same++;
    const start = Math.max(0, Math.min(same - 8, text.length - EXCERPT));
    return `${start ? "…" : ""}${text.slice(start, start + EXCERPT)}${start + EXCERPT < text.length ? "…" : ""}`;
}

/** The rows whose two values differ. */
const changesOf = (rows: [label: string, mine: string | null | undefined, file: string | null | undefined][]): FieldChange[] => rows
    .filter(([, mine, file]) => (mine ?? "") !== (file ?? ""))
    .map(([label, mine, file]) => ({label, mine: excerpt(mine ?? "", file ?? "") || "—", file: excerpt(file ?? "", mine ?? "") || "—"}));

const cookieChanges = (mine: CookieData, file: CookieData) => changesOf([
    ["Alias", mine.alias, file.alias],
    ["Name", mine.name, file.name],
    ["Value", mine.value, file.value],
    ["Domain", mine.domain, file.domain],
    ["URL", mine.url, file.url],
    ["Project", mine.project, file.project],
]);

function tokenChanges(mine: SwaggerData, file: SwaggerData) {
    const [a, b] = [mine, file].map((token) => tokenInfo(token.bearerToken, token.alias));
    return changesOf([
        ["Alias", mine.alias, file.alias],
        ["Project", mine.project, file.project],
        ["User", a.name, b.name],
        ["Validity", a.expiry, b.expiry],
        ["Token", mine.bearerToken, file.bearerToken],
    ]);
}

const newerOf = (mine?: string | number, file?: string | number): ImportChoice | undefined => {
    const [a, b] = [mine, file].map((date) => new Date(date ?? NaN).getTime());
    return a > b ? "mine" : b > a ? "file" : undefined;
};

function entityPlan<T extends SyncEntity>(mine: T | undefined, file: T, changes: (mine: T, file: T) => FieldChange[]): ItemPlan {
    if (!mine) return {status: "new"};
    const changed = changes(mine, file);
    return changed.length ? {status: "conflict", changes: changed, newer: newerOf(mine.updatedAt, file.updatedAt)} : {status: "same"};
}

/** The parts of an API's state worth naming when they differ. */
const STATE_PARTS: Record<string, string> = {favorites: "favorites", templates: "templates", envs: "tokens and logins", token: "token", login: "login", baseUrl: "server"};

/** An empty list or record says the same as a missing one. */
const withoutEmpty = (state: Record<string, unknown> = {}) => Object.fromEntries(Object.entries(state)
    .filter(([, value]) => typeof value !== "object" || (value !== null && Object.keys(value).length > 0)));

function apiPlan(id: string, mine: SwaggerUiData | undefined, file: SwaggerUiData): ItemPlan {
    const find = (ui?: SwaggerUiData) => apisOf({swaggerUi: ui}).find((api) => api.id === id);
    const [a, b] = [find(mine), find(file)];
    if (!a || !b) return {status: "new"};
    const key = API_STATE + id;
    const [stateA, stateB] = [withoutEmpty(mine?.states[key]), withoutEmpty(file.states[key])];
    // the environment opened last says nothing about the API itself
    const only = (api: SavedApi, state: Record<string, unknown>): SyncSnapshot => (
        {cookies: [], swaggers: [], settings: DEFAULT_SETTINGS, swaggerUi: {apis: {apis: [{...api, lastEnv: undefined}]}, states: {[key]: state}}}
    );
    if (changeLevel(only(a, stateA), only(b, stateB)) !== "important") return {status: "same"};
    const envs = (api: SavedApi) => (api.envs ?? []).map((env) => `${env.name} (${env.docsUrl})`).join(", ");
    const parts = Object.keys(STATE_PARTS).filter((part) => stableJson(stateA[part]) !== stableJson(stateB[part])).map((part) => STATE_PARTS[part]);
    const saved = parts.join(", ") || "saved data";
    const changes = changesOf([["Name", a.name, b.name], ["Environments", envs(a), envs(b)]]);
    return {
        status: "conflict",
        changes: parts.length || !changes.length ? [...changes, {label: "Saved", mine: `my ${saved}`, file: `the file's ${saved}`}] : changes,
        newer: newerOf(stateA.viewAt as number | undefined, stateB.viewAt as number | undefined),
    };
}

/** Compares the items of `file` with the ones on this computer. */
export function planImport(local: SyncSnapshot, {snapshot, hasSecrets}: ImportedFile): ImportPlan {
    const plan: ImportPlan = {};
    for (const cookie of snapshot.cookies) plan[cookieId(cookie)] = entityPlan(findMine(local.cookies, cookie, cookieSyncKey), cookie, cookieChanges);
    for (const token of snapshot.swaggers) plan[tokenId(token)] = entityPlan(findMine(local.swaggers, token, swaggerSyncKey), token, tokenChanges);
    for (const api of apisOf(snapshot)) plan[apiId(api)] = apiPlan(api.id, local.swaggerUi, snapshot.swaggerUi!);
    if (hasSecrets) return plan;
    // A file without tokens and cookie values has nothing better than what is here.
    return Object.fromEntries(Object.entries(plan).map(([id, item]) => [id, item.status === "conflict" ? {status: "same"} : item]));
}

export type ImportChoices = Record<string, ImportChoice>;

/** The selected conflicts, with or without a choice. */
export const selectedConflicts = (plan: ImportPlan, selected: ReadonlySet<string>) => [...selected].filter((id) => plan[id]?.status === "conflict");

/** The selected items a merge takes from the file: new ones, and conflicts decided for the file. */
export function itemsToMerge(plan: ImportPlan, selected: ReadonlySet<string>, choices: ImportChoices): Set<string> {
    return new Set([...selected].filter((id) => {
        const status = plan[id]?.status ?? "new";
        return status === "new" || (status === "conflict" && choices[id] === "file");
    }));
}
