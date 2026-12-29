// What an export file or an import holds, listed as groups of items the user can leave out.
import {BackupData, splitStates} from "@/lib/backup";
import {SavedApi} from "@/swagger-ui/apis";
import {tokenInfo} from "@/swagger-ui/request";
import {CookieData, SwaggerData} from "@/types/types";

export interface BackupItem {
    id: string;
    label: string;
    detail?: string;
    project?: string;
}

export interface BackupGroup {
    id: string;
    label: string;
    items: BackupItem[];
    /** One checkbox for the whole group: its only item is not listed. */
    single?: boolean;
}

export const cookieId = (cookie: CookieData) => `cookie:${cookie.id}`;
export const tokenId = (token: SwaggerData) => `token:${token.id}`;
export const apiId = (api: SavedApi) => `api:${api.id}`;
const SETTINGS = "settings";

export const apisOf = (data: Pick<BackupData, "swaggerUi">) => (data.swaggerUi?.apis?.apis ?? []) as SavedApi[];

const details = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" · ") || undefined;

function cookieItem(cookie: CookieData): BackupItem {
    const label = cookie.alias || cookie.name;
    return {id: cookieId(cookie), label, detail: details(cookie.name !== label && cookie.name, cookie.domain || cookie.url), project: cookie.project};
}

function tokenItem(token: SwaggerData): BackupItem {
    const {name, expiry} = tokenInfo(token.bearerToken ?? "", token.alias);
    return {id: tokenId(token), label: token.alias, detail: details(!token.alias.includes(name) && name, expiry), project: token.project};
}

const apiItem = (api: SavedApi): BackupItem => ({id: apiId(api), label: api.name || api.id, detail: details(...(api.envs ?? []).map((env) => env.name))});

export interface ProjectItems {
    /** Undefined: the items without a project. */
    project?: string;
    items: BackupItem[];
}

/**
 * The items of each project under it, both by name; the ones without a project come last.
 * `rank` puts what needs attention first: the items of a project, and the projects that have such an item.
 */
export function byProject(items: BackupItem[], rank: (item: BackupItem) => number = () => 0): ProjectItems[] {
    const projects = new Map<string | undefined, BackupItem[]>();
    for (const item of items) {
        const project = item.project || undefined;
        projects.set(project, [...(projects.get(project) ?? []), item]);
    }
    const byName = (a = "", b = "") => a.localeCompare(b, undefined, {numeric: true});
    return [...projects]
        .map(([project, own]) => ({project, items: own.sort((a, b) => rank(a) - rank(b) || byName(a.label, b.label))}))
        .sort((a, b) => rank(a.items[0]) - rank(b.items[0]) || Number(!a.project) - Number(!b.project) || byName(a.project, b.project));
}

const singleGroup = (id: string, label: string, detail: string): BackupGroup => ({id, label, single: true, items: [{id, label, detail}]});

/** Everything in `data`, grouped by kind; kinds it has nothing of are left out. */
export function backupGroups(data: BackupData): BackupGroup[] {
    const groups: BackupGroup[] = [
        {id: "cookies", label: "Cookies", items: data.cookies.map(cookieItem)},
        {id: "tokens", label: "Tokens", items: data.swaggers.map(tokenItem)},
        {id: "apis", label: "Swagger APIs", items: apisOf(data).map(apiItem)},
    ];
    if (data.settings || data.swaggerUi?.prefs) groups.push(singleGroup(SETTINGS, "Settings", "theme, preferences and project list"));
    return groups.filter((group) => group.items.length > 0);
}

export const itemIds = (groups: BackupGroup[]): string[] => groups.flatMap((group) => group.items.map((item) => item.id));

/**
 * `data` without the items that are not selected. An API takes its favorites, drafts, tokens … along. Pages that
 * are not saved as an API stay out: Cookify sets them up again when they are opened.
 */
export function selectBackup(data: BackupData, selected: ReadonlySet<string>): BackupData {
    const ui = data.swaggerUi;
    const apis = apisOf(data).filter((api) => selected.has(apiId(api)));
    return {
        cookies: data.cookies.filter((cookie) => selected.has(cookieId(cookie))),
        swaggers: data.swaggers.filter((token) => selected.has(tokenId(token))),
        settings: selected.has(SETTINGS) ? data.settings : undefined,
        swaggerUi: ui && {
            prefs: selected.has(SETTINGS) ? ui.prefs : undefined,
            apis: apis.length ? {...ui.apis, apis} : undefined,
            states: splitStates({apis: {apis}, states: ui.states}).apis,
        },
    };
}
