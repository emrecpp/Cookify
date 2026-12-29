// The last OpenAPI document per docs page: repeat visits render instantly, and the view can open while the server is down.
import {storageGet, storageSet} from "./state";

const CACHE_PREFIX = "cookifySpecCache:";
const CACHE_INDEX = "cookifySpecCacheIndex";
const CACHE_LIMIT = 6;
const CACHE_MAX_CHARS = 4_000_000;

export interface CachedSpec {
    url: string;
    text: string;
    /** When the server last answered with this document. */
    at: number;
}

type Page = Pick<URL, "origin" | "pathname">;

const cacheKey = (page: Page) => CACHE_PREFIX + page.origin + page.pathname;

export async function readSpecCache(page: Page): Promise<CachedSpec | undefined> {
    return storageGet<CachedSpec>(cacheKey(page));
}

export async function writeSpecCache(page: Page, found: { url: string; text: string }) {
    if (found.text.length > CACHE_MAX_CHARS) return;
    const key = cacheKey(page);
    const index = ((await storageGet<string[]>(CACHE_INDEX)) ?? []).filter((k) => k !== key);
    const next = [key, ...index];
    await storageSet({[key]: {url: found.url, text: found.text, at: Date.now()} satisfies CachedSpec, [CACHE_INDEX]: next.slice(0, CACHE_LIMIT)});
    const evicted = next.slice(CACHE_LIMIT);
    if (evicted.length) {
        try {
            await chrome.storage.local.remove(evicted);
        } catch {
            // ignore
        }
    }
}
