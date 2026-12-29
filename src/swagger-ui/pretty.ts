/** A response or request body for display: JSON is re-indented, anything else is shown as it is. */
export function prettyBody(text: string, contentType: string): { text: string; isJson: boolean } {
    const trimmed = text.trim();
    if (/json/i.test(contentType) || /^[[{]/.test(trimmed)) {
        try {
            return {text: JSON.stringify(JSON.parse(trimmed), null, 2), isJson: true};
        } catch {
            // not json
        }
    }
    return {text, isJson: false};
}

const JSON_TOKENS = /"(?:[^"\\]|\\.)*"|[{}[\],:]|[^\s{}[\],:"]+/g;

/**
 * JSON re-indented with every value as it was typed: a round trip through JSON.parse would change long ids, 1.0 and
 * \u escapes. Throws the error of JSON.parse when the text is not valid JSON.
 */
export function formatJson(text: string): string {
    JSON.parse(text);
    let out = "";
    let depth = 0;
    let previous = "";
    for (const [token] of text.matchAll(JSON_TOKENS)) {
        const closes = token === "}" || token === "]";
        const afterOpening = previous === "{" || previous === "[";
        if (closes) depth--;
        if (closes ? !afterOpening : afterOpening || previous === ",") out += `\n${"  ".repeat(depth)}`;
        out += token === ":" ? ": " : token;
        if (token === "{" || token === "[") depth++;
        previous = token;
    }
    return out;
}
