import {readFileSync} from "node:fs";
import {describe, expect, it} from "vitest";
import {bootColors, isPaletteId, paletteStyle, PALETTES} from "./palettes";

const css = readFileSync(new URL("./styles.css", import.meta.url), "utf8");
/** The dark colors of styles.css: graphite, and what the other palettes don't set. */
const DARK = Object.fromEntries([...css.slice(0, css.indexOf('[data-theme="light"]')).matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map(([, name, color]) => [name, color]));

function luminance(color: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
    const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (light + 0.05) / (dark + 0.05);
}

const SURFACES = ["bg", "surface", "bar", "input"];
const TEXTS = ["text", "strong", "muted", "faint", "accent", "ok", "warn", "err", "err-body", "info", "fav", "choice", "m-patch", "m-other",
    "j-key", "j-str", "j-num", "j-bool", "j-null", "j-punct", "t-class", "t-prim"];
const FILLS = ["accent", "accent-hover", "err", "ok", "warn", "info", "m-patch", "m-other"];

describe("color palettes", () => {
    it("define the same tokens for dark and light, including the error colors", () => {
        for (const palette of PALETTES.filter((p) => p.id !== "graphite")) {
            expect(Object.keys(palette.light).sort()).toEqual(Object.keys(palette.dark).sort());
            for (const tokens of [palette.dark, palette.light]) {
                expect(tokens.err).toMatch(/^#[0-9a-f]{6}$/);
                expect(tokens["err-body"]).toMatch(/^#[0-9a-f]{6}$/);
            }
        }
    });
    it("turns tokens into CSS variables; graphite and unknown ids keep styles.css", () => {
        expect(paletteStyle("ocean", "dark")["--bg"]).toBe("#161b24");
        expect(paletteStyle("graphite", "light")).toEqual({});
        expect(paletteStyle("removed-one", "dark")).toEqual({});
        expect(isPaletteId("plum")).toBe(true);
        expect(isPaletteId("nope")).toBe(false);
    });
    it("gives the startup skeleton the colors of a palette", () => {
        expect(bootColors("graphite", "dark")).toBeUndefined();
        expect(bootColors("forest", "light")).toMatchObject({bg: "#f1f3ee", accent: "#c8e3cf"});
    });
    it.each(PALETTES.map((p) => [p.id, {...DARK, ...p.dark}] as const))("keeps dark %s texts readable (4.5:1)", (_id, colors) => {
        const pairs = [
            ...TEXTS.flatMap((text) => SURFACES.map((surface) => [text, surface])),
            ...["text", "strong", "muted"].map((text) => [text, "hover"]),
            ...FILLS.map((fill) => ["on-fill", fill]),
            ["selected-text", "selected"],
        ];
        expect(pairs.filter(([text, surface]) => contrast(colors[text], colors[surface]) < 4.5)).toEqual([]);
    });
});
