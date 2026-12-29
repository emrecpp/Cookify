// Offers the Cookify view when a docs page can't be opened because its server is down. Extensions can't draw on
// Chrome's error page, so the tab is taken to the extension's offline page: the same page with one more button.
import {readSpecCache} from "@/swagger-ui/spec-cache";
import {Prefs, PREFS_KEY, storageGet, withDefaultPrefs} from "@/swagger-ui/state";

const OFFLINE_PAGE = "offline.html";
/** Tabs taken to the offline page, with the address that failed (chrome.storage.session). */
const OFFERED_PREFIX = "cookifyOffered:";

/** No server answered. Certificate warnings, blocked pages and cancelled loads are not this: those stay as they are. */
const SERVER_DOWN = /^(net::)?ERR_(CONNECTION_(REFUSED|RESET|CLOSED|FAILED|TIMED_OUT)|TIMED_OUT|EMPTY_RESPONSE|ADDRESS_UNREACHABLE|NAME_NOT_RESOLVED|INTERNET_DISCONNECTED)$/;

export const isServerDown = (error: string) => SERVER_DOWN.test(error);

const offlinePageUrl = (docsUrl: string, error: string) =>
    `${chrome.runtime.getURL(OFFLINE_PAGE)}?${new URLSearchParams({url: docsUrl, error: error.replace(/^net::/, "")})}`;

/** The docs page an offline page address is for; only ever a web page. */
export function docsUrlOf(search: string): string | null {
    const url = new URLSearchParams(search).get("url") ?? "";
    return /^https?:\/\//i.test(url) && URL.canParse(url) ? url : null;
}

/** Chrome's code for what went wrong, from an offline page address. */
export function errorOf(search: string): string {
    const error = new URLSearchParams(search).get("error") ?? "";
    return isServerDown(error) ? error : "ERR_CONNECTION_FAILED";
}

/** The view opened on the live page in this tab: the next failure there is a new one. */
export const forgetOffer = (tabId: number) => chrome.storage.session.remove(OFFERED_PREFIX + tabId);

/** Only for pages the user sees in the Cookify view: with a saved definition, and not kept in the classic one. */
async function canOffer(docsUrl: string): Promise<boolean> {
    const cached = await readSpecCache(new URL(docsUrl));
    if (!cached) return false;
    const prefs = withDefaultPrefs(await storageGet<Partial<Prefs>>(PREFS_KEY));
    return prefs.enabled && !prefs.classic.includes(cached.url);
}

async function offer(tabId: number, docsUrl: string, error: string) {
    if (!(await canOffer(docsUrl))) return;
    // Back from the offline page leads to the failed address again: show Chrome's page then, or there is no way back.
    const key = OFFERED_PREFIX + tabId;
    if ((await chrome.storage.session.get(key))[key] === docsUrl) {
        await chrome.storage.session.remove(key);
        return;
    }
    const tab = await chrome.tabs.get(tabId);
    if ((tab.pendingUrl ?? tab.url) !== docsUrl) return;   // already on the way to another page
    await chrome.storage.session.set({[key]: docsUrl});
    await chrome.tabs.update(tabId, {url: offlinePageUrl(docsUrl, error)});
}

export function offerOfflineView() {
    chrome.webNavigation.onErrorOccurred.addListener((details) => {
        if (details.frameId !== 0 || !isServerDown(details.error)) return;
        // the tab may be closed meanwhile
        offer(details.tabId, details.url, details.error).catch(() => undefined);
    }, {url: [{schemes: ["http", "https"]}]});
}
