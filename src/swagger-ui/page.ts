// The docs page the view is for. Normally the page it runs in; while the server of that page is down, the view runs in
// the extension's own offline page (src/offline) and stands in for it, with the same API, tokens, tabs and drafts.
let standIn: URL | null = null;

export function standInFor(docsUrl: string) {
    standIn = new URL(docsUrl);
}

export const isStandIn = () => standIn !== null;

/** Use this instead of `location` for anything that depends on which docs page is shown. */
export const pageLocation = (): URL | Location => standIn ?? location;
