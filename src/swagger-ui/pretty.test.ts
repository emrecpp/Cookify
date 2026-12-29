import {describe, expect, it} from "vitest";
import {formatJson} from "./pretty";

describe("formatJson", () => {
    it("indents like JSON.stringify", () => {
        const value = {a: 1, list: [1, {b: null}, []], empty: {}, text: 'a "quoted", {odd}: [text] \\'};
        expect(formatJson(JSON.stringify(value))).toBe(JSON.stringify(value, null, 2));
        expect(formatJson('  "text" ')).toBe('"text"');
    });
    it("keeps values as they were typed", () => {
        expect(formatJson('{"id":12345678901234567890,"price":1.0,"name":"\\u0131"}')).toBe('{\n  "id": 12345678901234567890,\n  "price": 1.0,\n  "name": "\\u0131"\n}');
    });
    it("leaves formatted text alone and rejects invalid JSON", () => {
        const formatted = formatJson('{"a":[1,2]}');
        expect(formatJson(formatted)).toBe(formatted);
        expect(() => formatJson('{"a":}')).toThrow();
    });
});
