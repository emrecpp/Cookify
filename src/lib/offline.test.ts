import {describe, expect, it} from "vitest";
import {docsUrlOf, errorOf, isServerDown} from "./offline";

describe("isServerDown", () => {
    it("is for servers that don't answer", () => {
        for (const error of ["net::ERR_CONNECTION_REFUSED", "net::ERR_CONNECTION_TIMED_OUT", "net::ERR_NAME_NOT_RESOLVED"]) expect(isServerDown(error)).toBe(true);
    });
    it("leaves every other error page alone", () => {
        for (const error of ["net::ERR_ABORTED", "net::ERR_CERT_AUTHORITY_INVALID", "net::ERR_BLOCKED_BY_CLIENT", "net::ERR_HTTP_RESPONSE_CODE_FAILURE"]) expect(isServerDown(error)).toBe(false);
    });
});

describe("docsUrlOf", () => {
    it("takes web pages only", () => {
        expect(docsUrlOf("?url=http%3A%2F%2Flocalhost%3A8001%2Fdocs")).toBe("http://localhost:8001/docs");
        expect(docsUrlOf("?url=javascript%3Aalert(1)")).toBeNull();
        expect(docsUrlOf("?url=http%3A%2F%2F")).toBeNull();
        expect(docsUrlOf("")).toBeNull();
    });
});

describe("errorOf", () => {
    it("knows Chrome's codes only", () => {
        expect(errorOf("?error=ERR_CONNECTION_REFUSED")).toBe("ERR_CONNECTION_REFUSED");
        expect(errorOf("?error=anything+else")).toBe("ERR_CONNECTION_FAILED");
    });
});
