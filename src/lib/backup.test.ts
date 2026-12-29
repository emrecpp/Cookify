import {afterEach, describe, expect, it, vi} from "vitest";
import {applyImport, BackupData, buildExport, parseImport} from "./backup";
import {backupGroups, byProject, itemIds, selectBackup} from "./backup-selection";
import {ImportChoices, ItemConflict, itemsToMerge, planImport} from "./import-plan";

describe("parseImport", () => {
    it("reads files of the first export version (popup data only)", () => {
        const file = parseImport(JSON.stringify({name: "cookify", version: 1, cookies: [{alias: "a", name: "sid", value: "1"}], swaggers: [], settings: {applyOnClick: true, projects: ["p"]}}));
        expect(file.snapshot.cookies[0].name).toBe("sid");
        expect(file.snapshot.settings!.applyOnClick).toBe(true);
        expect(file.snapshot.swaggerUi).toBeUndefined();
        expect(file.hasSecrets).toBe(true);
    });

    it("reads Google Drive backups and full exports with the Swagger view data", () => {
        const drive = parseImport(JSON.stringify({name: "cookify", version: 3, snapshot: {cookies: [], swaggers: [], settings: {}, swaggerUi: {states: {"project:r": {favorites: ["x"]}}}}}));
        expect(drive.snapshot.swaggerUi!.states["project:r"].favorites).toEqual(["x"]);
        const plain = parseImport(JSON.stringify({name: "cookify", version: 3, includesSecrets: false, cookies: [], swaggers: [], swaggerUi: {apis: {apis: [{id: "r"}], version: 2}, states: {}}}));
        expect(plain.snapshot.swaggerUi!.apis!.apis).toHaveLength(1);
        expect(plain.hasSecrets).toBe(false);
    });

    it("rejects files that are not Cookify exports", () => {
        expect(() => parseImport("{")).toThrow("not valid JSON");
        expect(() => parseImport(JSON.stringify({cookies: []}))).toThrow("not a Cookify export");
        expect(() => parseImport(JSON.stringify({name: "cookify", version: 9}))).toThrow("newer Cookify");
    });
});

const data = (): BackupData => parseImport(JSON.stringify({
    name: "cookify", version: 3,
    cookies: [{id: "c1", alias: "session", name: "sid", value: "1", project: "Shop"}, {id: "c2", alias: "", name: "lang", value: "tr"}],
    swaggers: [{id: "t1", alias: "admin", bearerToken: "x"}],
    settings: {applyOnClick: true, projects: ["Shop"]},
    swaggerUi: {
        prefs: {theme: "light"},
        apis: {apis: [{id: "a", name: "Shop API", envs: [{name: "Development"}]}, {id: "b", name: "Blog API"}], version: 2},
        states: {"project:a": {favorites: ["x"]}, "project:b": {favorites: ["y"]}, "http://host/openapi.json": {favorites: ["z"]}},
    },
})).snapshot;

describe("selecting what goes in or out", () => {
    it("lists every kind with its items, and everything selected keeps all but the pages that are not saved as an API", () => {
        const groups = backupGroups(data());
        expect(groups.map((g) => [g.id, g.items.map((i) => i.label)])).toEqual([
            ["cookies", ["session", "lang"]],
            ["tokens", ["admin"]],
            ["apis", ["Shop API", "Blog API"]],
            ["settings", ["Settings"]],
        ]);
        const source = data();
        const {"http://host/openapi.json": page, ...states} = source.swaggerUi!.states;
        expect(page).toBeDefined();
        expect(selectBackup(source, new Set(itemIds(groups)))).toEqual({...source, swaggerUi: {...source.swaggerUi, states}});
    });

    it("leaves out what is not selected; an API takes its state along", () => {
        const part = selectBackup(data(), new Set(["cookie:c1", "api:b"]));
        expect(part.cookies.map((c) => c.id)).toEqual(["c1"]);
        expect(part.swaggers).toEqual([]);
        expect(part.settings).toBeUndefined();
        expect(part.swaggerUi).toEqual({prefs: undefined, apis: {apis: [{id: "b", name: "Blog API"}], version: 2}, states: {"project:b": {favorites: ["y"]}}});
        // a partial file offers only what is in it
        expect(backupGroups(parseImport(buildExport(part)).snapshot).map((g) => g.id)).toEqual(["cookies", "apis"]);
    });
});

describe("importing a selection", () => {
    afterEach(() => vi.unstubAllGlobals());

    const COOKIFY = {
        cookifyData: {cookies: [{id: "mine", alias: "mine", name: "m", value: "1"}], swaggers: [{id: "tm", alias: "my token", bearerToken: "y"}], settings: {applyOnClick: true, projects: ["Own"], activeProject: null}},
        cookifySwaggerPrefs: {theme: "dark"},
        cookifySwaggerApis: {apis: [{id: "own", name: "Own API"}], version: 2},
        "cookifySwaggerApi:project:own": {favorites: ["o"]},
        "cookifySwaggerApi:http://mine/openapi.json": {favorites: ["p"]},
    };

    /** Imports the selected items over COOKIFY and returns what is stored afterwards. */
    async function importOnly(selected: string[], mode: "merge" | "replace") {
        const stored: Record<string, any> = structuredClone(COOKIFY); // eslint-disable-line @typescript-eslint/no-explicit-any
        vi.stubGlobal("chrome", {storage: {local: {
            get: async () => structuredClone(stored),
            set: async (values: object) => void Object.assign(stored, values),
            remove: async (keys: string[]) => keys.forEach((key) => delete stored[key]),
        }}});
        await applyImport(selectBackup(data(), new Set(selected)), mode);
        return stored;
    }

    it("replaces only the kinds something was selected of", async () => {
        const stored = await importOnly(["cookie:c1"], "replace");
        expect(stored.cookifyData.cookies.map((c: { id: string }) => c.id)).toEqual(["c1"]);
        expect(stored.cookifyData.swaggers.map((t: { id: string }) => t.id)).toEqual(["tm"]);
        expect(stored.cookifyData.settings).toMatchObject({applyOnClick: true, projects: ["Own", "Shop"]});
        expect(stored.cookifySwaggerApis).toEqual(COOKIFY.cookifySwaggerApis);
        expect(stored["cookifySwaggerApi:project:own"]).toEqual({favorites: ["o"]});
    });

    it.each(["merge", "replace"] as const)("keeps the pages here and takes none from the file (%s)", async (mode) => {
        const stored = await importOnly(["api:a"], mode);
        expect(stored["cookifySwaggerApi:http://mine/openapi.json"]).toEqual({favorites: ["p"]});
        expect(stored["cookifySwaggerApi:http://host/openapi.json"]).toBeUndefined();
        expect(stored["cookifySwaggerApi:project:a"]).toMatchObject({favorites: ["x"]});
        expect(stored["cookifySwaggerApi:project:own"] !== undefined).toBe(mode === "merge");
    });

    it("merges the selected items and keeps the settings when they are left out", async () => {
        const stored = await importOnly(["token:t1", "api:a"], "merge");
        expect(stored.cookifyData.cookies.map((c: { id: string }) => c.id)).toEqual(["mine"]);
        expect(stored.cookifyData.swaggers.map((t: { id: string }) => t.id)).toEqual(["tm", "t1"]);
        expect(stored.cookifyData.settings.applyOnClick).toBe(true);
        expect(stored.cookifySwaggerPrefs).toEqual({theme: "dark"});
        expect(stored.cookifySwaggerApis.apis.map((a: { id: string }) => a.id).sort()).toEqual(["a", "own"]);
        expect(stored["cookifySwaggerApi:project:b"]).toBeUndefined();
    });

    it("puts the file's version in the place of mine, also when it was renamed", async () => {
        const mine = COOKIFY.cookifyData.cookies[0];
        const stored: Record<string, any> = structuredClone(COOKIFY); // eslint-disable-line @typescript-eslint/no-explicit-any
        vi.stubGlobal("chrome", {storage: {local: {
            get: async () => structuredClone(stored),
            set: async (values: object) => void Object.assign(stored, values),
            remove: async () => undefined,
        }}});
        await applyImport({cookies: [{...mine, id: "other", value: "2"}, {...mine, id: "added", alias: "added"}], swaggers: [{id: "tm", alias: "renamed", bearerToken: "z"}]}, "merge");
        expect(stored.cookifyData.cookies.map((c: { id: string; value: string }) => [c.id, c.value])).toEqual([["mine", "2"], ["added", "1"]]);
        expect(stored.cookifyData.swaggers).toMatchObject([{id: "tm", alias: "renamed", bearerToken: "z"}]);
    });
});

describe("planImport", () => {
    const local = () => ({...data(), settings: data().settings!});
    const file = (change: (snapshot: BackupData) => void, hasSecrets = true) => {
        const snapshot = data();
        change(snapshot);
        return {snapshot, hasSecrets};
    };

    it("tells new items, unchanged ones and conflicts apart", () => {
        const plan = planImport(local(), file((f) => {
            f.cookies[0] = {...f.cookies[0], value: "changed", order: 5, updatedAt: "2100-01-01T00:00:00.000Z"};
            f.cookies[1] = {...f.cookies[1], order: 7};
            f.swaggers.push({id: "t2", alias: "new", bearerToken: "n"});
            f.swaggerUi!.states["project:a"] = {favorites: ["other"], templates: {}};
            f.swaggerUi!.states["project:b"] = {...f.swaggerUi!.states["project:b"], history: [{key: "k", at: 1}]};
        }));
        expect(plan["cookie:c1"]).toEqual({status: "conflict", changes: [{label: "Value", mine: "1", file: "changed"}], newer: "file"});
        expect(plan["cookie:c2"].status).toBe("same"); // only its place in the list differs
        expect([plan["token:t1"].status, plan["token:t2"].status]).toEqual(["same", "new"]);
        expect((plan["api:a"] as ItemConflict).changes).toEqual([{label: "Saved", mine: "my favorites", file: "the file's favorites"}]);
        expect(plan["api:b"].status).toBe("same"); // recent requests are no conflict
    });

    it("shows long values around the first difference", () => {
        const token = (end: string) => "a".repeat(100) + end;
        const mine = local();
        mine.swaggers[0].bearerToken = token("mine");
        const plan = planImport(mine, file((f) => void (f.swaggers[0].bearerToken = token("file"))));
        const [change] = (plan["token:t1"] as ItemConflict).changes;
        expect(change.mine).toMatch(/^…a+mine$/);
        expect(change.file).toMatch(/^…a+file$/);
    });

    it("keeps what is here when the file has no tokens and values", () => {
        expect(planImport(local(), file((f) => void (f.swaggers[0].bearerToken = ""), false))["token:t1"].status).toBe("same");
    });

    it("merges new items and the conflicts decided for the file", () => {
        const plan = planImport(local(), file((f) => {
            f.cookies.forEach((c) => (c.value += "!"));
            f.cookies.push({id: "c3", alias: "c3", name: "n", value: "1"});
        }));
        const choices: ImportChoices = {"cookie:c1": "file", "cookie:c2": "mine"};
        const selected = new Set(["cookie:c1", "cookie:c2", "cookie:c3", "token:t1", "settings"]);
        expect([...itemsToMerge(plan, selected, choices)]).toEqual(["cookie:c1", "cookie:c3", "settings"]);
    });
});

describe("byProject", () => {
    const item = (id: string, project?: string) => ({id, label: id, project});
    const names = (items: ReturnType<typeof item>[], rank?: Parameters<typeof byProject>[1]) => byProject(items, rank).map((p) => [p.project, p.items.map((i) => i.id)]);

    it("sorts projects and their items by name, items without a project last", () => {
        expect(names([item("x"), item("10 b", "Shop"), item("a", "Blog"), item("2 a", "Shop"), item("y", "")]))
            .toEqual([["Blog", ["a"]], ["Shop", ["2 a", "10 b"]], [undefined, ["x", "y"]]]);
    });

    it("puts what needs attention first", () => {
        expect(names([item("a", "Blog"), item("a2", "Shop"), item("z", "Shop")], (i) => (i.id === "z" ? 0 : 1))).toEqual([["Shop", ["z", "a2"]], ["Blog", ["a"]]]);
    });
});
