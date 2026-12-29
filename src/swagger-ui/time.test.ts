import {describe, expect, it} from "vitest";
import {timeAgo} from "./time";

describe("timeAgo", () => {
    it("shows an age in its largest unit", () => {
        expect(timeAgo(400)).toBe("00 sec ago");
        expect(timeAgo(5_900)).toBe("05 sec ago");
        expect(timeAgo(60_000)).toBe("01 min ago");
        expect(timeAgo(3 * 3_600_000)).toBe("03 h ago");
        expect(timeAgo(49 * 3_600_000)).toBe("02 d ago");
    });
    it("counts seconds in steps of five", () => {
        expect(timeAgo(4_900)).toBe("00 sec ago");
        expect(timeAgo(9_900)).toBe("05 sec ago");
        expect(timeAgo(10_000)).toBe("10 sec ago");
        expect(timeAgo(59_900)).toBe("55 sec ago");
    });
});
